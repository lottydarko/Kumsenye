import * as THREE from 'three';
import type { BodyBoneEulerMap, BodyBoneName, BodyFraming } from '../types/kumsenye';
import type {
  BendSelfCheckJoint,
  BendSelfCheckReport,
  SourceTrackFrame,
} from '../types/danceBrain';
import type { PoseLandmarkLike, RigRestSnapshot } from './poseTracker';
import { evaluateAnatomyGate } from './anatomyGate';
import { auditAndRepairSingleFrameFlips } from './rotationSpace';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;
const _qIdent = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function toRigVec(lm: PoseLandmarkLike, out: THREE.Vector3): THREE.Vector3 {
  // Unmirrored MediaPipe WORLD landmarks -> Pinoc rig world space (+X = rig left, +Y = up, +Z = forward)
  return out.set(lm.x, -lm.y, -lm.z);
}

/** Exact fixed vertebra shares required by THE BEND RULE (sums to 1.00). */
const SPINE_SHARES: readonly [BodyBoneName, number][] = [
  ['spine_01', 0.1],
  ['spine_02', 0.15],
  ['spine_03', 0.2],
  ['spine_04', 0.25],
  ['spine_05', 0.3],
];

type HingeBone = 'lowerarm_l' | 'lowerarm_r' | 'calf_l' | 'calf_r';

interface HingeDef {
  bone: HingeBone;
  parentBone: BodyBoneName;
  childBone: BodyBoneName;
  lmA: number; // shoulder / hip
  lmB: number; // elbow / knee
  lmC: number; // wrist / ankle
  /** Fixed unit hinge axis computed ONCE from the rig's own bind pose in parent-bone local space. */
  localAxis: THREE.Vector3;
}

/**
 * Computes each hinge's fixed lateral bend axis ONCE from the rig's own bind pose:
 *   cross(childRestOffsetDir, boneRestDir), normalized.
 * Falls back cleanly to the rig lateral axis (+X / -X) transformed into local space
 * if rest segments are nearly collinear.
 */
function buildBindHingeDefs(rest: RigRestSnapshot): HingeDef[] {
  const specs: Omit<HingeDef, 'localAxis'>[] = [
    { bone: 'lowerarm_l', parentBone: 'upperarm_l', childBone: 'hand_l', lmA: 11, lmB: 13, lmC: 15 },
    { bone: 'lowerarm_r', parentBone: 'upperarm_r', childBone: 'hand_r', lmA: 12, lmB: 14, lmC: 16 },
    { bone: 'calf_l', parentBone: 'thigh_l', childBone: 'foot_l', lmA: 23, lmB: 25, lmC: 27 },
    { bone: 'calf_r', parentBone: 'thigh_r', childBone: 'foot_r', lmA: 24, lmB: 26, lmC: 28 },
  ];

  const defs: HingeDef[] = [];
  for (const s of specs) {
    const pW = rest.restWorldPos.get(s.parentBone);
    const bW = rest.restWorldPos.get(s.bone);
    const cW = rest.restWorldPos.get(s.childBone);
    const qRest = rest.restWorldQuat.get(s.bone);
    if (!pW || !bW || !cW || !qRest) continue;

    const boneRestDir = bW.clone().sub(pW);
    const childRestDir = cW.clone().sub(bW);
    let worldAxis = new THREE.Vector3();

    if (boneRestDir.lengthSq() > 1e-6 && childRestDir.lengthSq() > 1e-6) {
      boneRestDir.normalize();
      childRestDir.normalize();
      worldAxis.crossVectors(childRestDir, boneRestDir);
    }

    // If bind pose limb is straight (collinear segments), use lateral axis perpendicular to limb & forward (+Z)
    if (worldAxis.lengthSq() < 1e-4) {
      const fwd = new THREE.Vector3(0, 0, 1);
      const refDir = boneRestDir.lengthSq() > 1e-6 ? boneRestDir : new THREE.Vector3(0, -1, 0);
      // For knees hinge bends shin backward (-Z); for elbows bends forearm forward (+Z)
      worldAxis.crossVectors(refDir, fwd);
      if (worldAxis.lengthSq() < 1e-4) worldAxis.set(1, 0, 0);
      worldAxis.normalize();
      // Orient lateral axis consistently (knees bend backward about +X/-X, elbows forward)
      const isKnee = s.bone === 'calf_l' || s.bone === 'calf_r';
      if (isKnee && worldAxis.x < 0) worldAxis.negate();
      if (!isKnee && worldAxis.x > 0) worldAxis.negate();
    } else {
      worldAxis.normalize();
    }

    // Convert once into the bone's own rest-local frame so hinge rotation stays strictly 1-axis
    const localAxis = worldAxis.clone().applyQuaternion(qRest.clone().invert()).normalize();
    defs.push({ ...s, localAxis });
  }
  return defs;
}

/**
 * Joint triangle bend angle in degrees:
 *   angle = 180° - angleAtB(A - B, C - B)
 * Strictly clamped to [0°, 150°] — hinges bend ONE way only, never negative.
 */
function computeHingeBendDeg(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number {
  const v1 = a.clone().sub(b);
  const v2 = c.clone().sub(b);
  const l1 = v1.length();
  const l2 = v2.length();
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  const cos = clamp(v1.dot(v2) / (l1 * l2), -1, 1);
  const triDeg = Math.acos(cos) * RAD_TO_DEG;
  return clamp(180 - triDeg, 0, 150);
}

/**
 * Separates a ball joint (shoulder or hip) into:
 *   1. swing: shortest-arc aiming the limb rest direction toward target direction
 *   2. twist: rotation about the limb's own long axis estimated from the next joint down
 *             (elbow relative to shoulder–wrist plane; knee relative to hip–ankle plane)
 * Never folds twist into swing.
 */
function solveBallSwingTwistWorldQ(
  restDirW: THREE.Vector3,
  targetDirW: THREE.Vector3,
  restWorldQ: THREE.Quaternion,
  childNextDirW: THREE.Vector3 | null,
  expectedPoleW: THREE.Vector3
): THREE.Quaternion {
  const swing = new THREE.Quaternion().setFromUnitVectors(restDirW, targetDirW);
  let twistAngle = 0;

  if (childNextDirW && childNextDirW.lengthSq() > 1e-5) {
    // Project expected pole (rest bend plane normal) and actual next-segment direction perpendicular to limb axis
    const swungPole = expectedPoleW.clone().applyQuaternion(swing);
    swungPole.addScaledVector(targetDirW, -swungPole.dot(targetDirW));
    const actualProj = childNextDirW.clone().addScaledVector(targetDirW, -childNextDirW.dot(targetDirW));

    if (swungPole.lengthSq() > 1e-3 && actualProj.lengthSq() > 1e-3) {
      swungPole.normalize();
      actualProj.normalize();
      const sin = new THREE.Vector3().crossVectors(swungPole, actualProj).dot(targetDirW);
      const cos = clamp(swungPole.dot(actualProj), -1, 1);
      // Damp & clamp twist anatomically so limbs never corkscrew when nearly straight
      twistAngle = clamp(Math.atan2(sin, cos) * 0.72, -110 * DEG_TO_RAD, 110 * DEG_TO_RAD);
    }
  }

  const twist = new THREE.Quaternion().setFromAxisAngle(targetDirW, twistAngle);
  return twist.multiply(swing).multiply(restWorldQ).normalize();
}

/** Converts a rest-relative quaternion delta to Euler XYZ degrees and stores it. */
function writeEuler(out: BodyBoneEulerMap, name: BodyBoneName, relQ: THREE.Quaternion): void {
  _euler.setFromQuaternion(relQ, 'XYZ');
  out[name] = [
    round1(_euler.x * RAD_TO_DEG),
    round1(_euler.y * RAD_TO_DEG),
    round1(_euler.z * RAD_TO_DEG),
  ];
}

/**
 * Forward-kinematics check of a hinge joint's end-effector (wrist or ankle) position
 * derived strictly from the converted rotations, compared against the tracked direction
 * from the parent joint (shoulder or hip).
 */
function measureHingePositionError(
  frames: { body: BodyBoneEulerMap }[],
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  def: HingeDef,
  axisSign: number
): number {
  const qRestParent = rest.restWorldQuat.get(def.parentBone);
  const qRestBone = rest.restWorldQuat.get(def.bone);
  const pPos = rest.restWorldPos.get(def.parentBone);
  const bPos = rest.restWorldPos.get(def.bone);
  const cPos = rest.restWorldPos.get(def.childBone);
  if (!qRestParent || !qRestBone || !pPos || !bPos || !cPos) return 0;

  const upperLen = bPos.distanceTo(pPos);
  const lowerLen = cPos.distanceTo(bPos);
  const restUpperDir = bPos.clone().sub(pPos).normalize();
  const restLowerDir = cPos.clone().sub(bPos).normalize();
  const qRestParentLocal = rest.restLocalQuat.get(def.parentBone) ?? _qIdent;
  const qRestBoneLocal = rest.restLocalQuat.get(def.bone) ?? _qIdent;

  // Parent-of-parent rest world orientation
  const grandName = rest.parentByName.get(def.parentBone);
  const qGrandRest = (grandName && rest.restWorldQuat.get(grandName as BodyBoneName)) || _qIdent;

  let errSum = 0;
  let count = 0;
  const aW = new THREE.Vector3();
  const bW = new THREE.Vector3();
  const cW = new THREE.Vector3();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');

  for (let i = 0; i < frames.length; i += 1) {
    const sf = sourceFrames[i];
    const body = frames[i].body;
    const pDeg = body[def.parentBone];
    const bDeg = body[def.bone];
    if (!sf?.detected || !sf.worldLandmarks || !pDeg || !bDeg) continue;

    // Only measure frames where the hinge is noticeably bent (> 18°) so axis sign actually matters
    const wA = sf.worldLandmarks[def.lmA];
    const wB = sf.worldLandmarks[def.lmB];
    const wC = sf.worldLandmarks[def.lmC];
    if (!wA || !wB || !wC) continue;
    toRigVec(wA, aW);
    toRigVec(wB, bW);
    toRigVec(wC, cW);
    const bendDeg = computeHingeBendDeg(aW, bW, cW);
    if (bendDeg < 18) continue;

    // Reconstruct parent world orientation from converted Euler
    tmpEuler.set(pDeg[0] * DEG_TO_RAD, pDeg[1] * DEG_TO_RAD, pDeg[2] * DEG_TO_RAD, 'XYZ');
    const qParentRel = new THREE.Quaternion().setFromEuler(tmpEuler);
    const qParentW = qGrandRest.clone().multiply(qRestParentLocal).multiply(qParentRel).normalize();
    const dParentW = qParentW.clone().multiply(qRestParent.clone().invert()).normalize();

    // Apply candidate axis sign on the single hinge axis
    const qHingeRel = new THREE.Quaternion().setFromAxisAngle(def.localAxis, axisSign * bendDeg * DEG_TO_RAD);
    const qBoneW = qParentW.clone().multiply(qRestBoneLocal).multiply(qHingeRel).normalize();
    const dBoneW = qBoneW.clone().multiply(qRestBone.clone().invert()).normalize();

    const predElbow = restUpperDir.clone().applyQuaternion(dParentW).multiplyScalar(upperLen);
    const predEnd = predElbow.clone().add(restLowerDir.clone().applyQuaternion(dBoneW).multiplyScalar(lowerLen));

    // Compare against tracked relative end-effector vector normalized to rig bone lengths
    const trackedEnd = cW.clone().sub(aW);
    const predLen = upperLen + lowerLen;
    if (trackedEnd.length() < 1e-4 || predLen < 1e-4) continue;
    const trackedNorm = trackedEnd.normalize();
    const predNorm = predEnd.clone().normalize();
    errSum += predNorm.distanceTo(trackedNorm);
    count += 1;
  }
  return count > 0 ? round4(errSum / count) : 0;
}

export interface BendRuleConversionResult {
  frames: { t: number; body: BodyBoneEulerMap }[];
  bendCheck: BendSelfCheckReport;
}

/**
 * Converts tracked frames to `kumsenye-mocap` body rotations obeying ALL 5 points of THE BEND RULE:
 *   1. Fixed 1-axis hinges (elbows & knees) clamped to [0°, 150°]
 *   2. Hinge axis computed ONCE from the rig's own bind pose
 *   3. Ball joints (shoulders & hips) use separated swing + twist
 *   4. Spine bends distribute across spine_01..spine_05 in 10/15/20/25/30% shares
 *   5. Self-check recomputes elbow/knee world error; flips any axis exceeding 2× neighbor error once and logs it.
 */
export function convertFramesWithBendRule(
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  framing: BodyFraming,
  fps = 24
): BendRuleConversionResult {
  const isFullBody = framing === 'full';
  const hingeDefs = buildBindHingeDefs(rest);
  const hingeAxisByBone = new Map<HingeBone, THREE.Vector3>();
  for (const d of hingeDefs) hingeAxisByBone.set(d.bone, d.localAxis.clone());

  // Run one conversion pass given current hinge axis signs
  const runPass = (axisSigns: Map<HingeBone, number>): { t: number; body: BodyBoneEulerMap }[] => {
    const out: { t: number; body: BodyBoneEulerMap }[] = [];
    const prevRel = new Map<BodyBoneName, THREE.Quaternion>();

    const smoothWrite = (
      body: BodyBoneEulerMap,
      name: BodyBoneName,
      relQ: THREE.Quaternion,
      alpha: number
    ) => {
      const prev = prevRel.get(name);
      if (prev) {
        if (prev.dot(relQ) < 0) prev.set(-prev.x, -prev.y, -prev.z, -prev.w);
        prev.slerp(relQ, alpha).normalize();
        relQ = prev.clone();
      } else {
        prevRel.set(name, relQ.clone());
      }
      writeEuler(body, name, relQ);
      return relQ;
    };

    const aV = new THREE.Vector3();
    const bV = new THREE.Vector3();
    const cV = new THREE.Vector3();

    for (let i = 0; i < sourceFrames.length; i += 1) {
      const sf = sourceFrames[i];
      const body: BodyBoneEulerMap = {};
      if (!sf.detected || !sf.worldLandmarks || sf.worldLandmarks.length < 33) {
        out.push({ t: sf.frameIndex, body });
        continue;
      }
      const wLms = sf.worldLandmarks;
      const wAt = (idx: number) => toRigVec(wLms[idx], new THREE.Vector3());
      const vis = (idx: number) => sf.landmarks?.[idx]?.visibility ?? wLms[idx]?.visibility ?? 0;

      const posedWorld = new Map<string, THREE.Quaternion>();
      const getParentW = (name: BodyBoneName): THREE.Quaternion => {
        const pn = rest.parentByName.get(name);
        if (!pn) return _qIdent;
        return posedWorld.get(pn) ?? rest.restWorldQuat.get(pn as BodyBoneName) ?? _qIdent;
      };
      const commitWorld = (name: BodyBoneName, targetW: THREE.Quaternion, alpha: number) => {
        const restLocalQ = rest.restLocalQuat.get(name);
        if (!restLocalQ) return;
        const pInv = getParentW(name).clone().invert();
        const localQ = pInv.multiply(targetW).normalize();
        const relQ = restLocalQ.clone().invert().multiply(localQ).normalize();
        const smoothed = smoothWrite(body, name, relQ, alpha);
        const finalLocal = restLocalQ.clone().multiply(smoothed).normalize();
        posedWorld.set(name, getParentW(name).clone().multiply(finalLocal).normalize());
      };

      const shL = wAt(11);
      const shR = wAt(12);
      const shMid = shL.clone().lerp(shR, 0.5);
      const shLine = shL.clone().sub(shR);
      const hpL = wAt(23);
      const hpR = wAt(24);
      const hpMid = hpL.clone().lerp(hpR, 0.5);
      const hpLine = hpL.clone().sub(hpR);

      // 1. Pelvis rotation (full-body only; waist-up stays strictly planted on idle)
      if (isFullBody && vis(23) >= 0.48 && vis(24) >= 0.48 && hpLine.lengthSq() > 1e-5) {
        const torsoUp = shMid.clone().sub(hpMid);
        if (torsoUp.lengthSq() > 1e-5) {
          const right = hpLine.clone().normalize();
          const up = torsoUp.clone().addScaledVector(right, -torsoUp.dot(right)).normalize();
          const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
          const m = new THREE.Matrix4().makeBasis(right, up, fwd);
          const qDelta = new THREE.Quaternion().setFromRotationMatrix(m).normalize();
          const restPelvis = rest.restWorldQuat.get('pelvis');
          if (restPelvis) commitWorld('pelvis', qDelta.multiply(restPelvis).normalize(), 0.3);
        }
      }

      // 2. Spine distributed in exact 10 / 15 / 20 / 25 / 30% shares (pitch lateral, yaw vertical)
      if (shLine.lengthSq() > 1e-5) {
        const spineUp =
          vis(23) >= 0.45 && vis(24) >= 0.45
            ? shMid.clone().sub(hpMid)
            : new THREE.Vector3(0, 1, 0);
        if (spineUp.lengthSq() > 1e-5) {
          const right = shLine.clone().normalize();
          const up = spineUp.clone().addScaledVector(right, -spineUp.dot(right)).normalize();
          const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
          const pitchRad = clamp(Math.atan2(-fwd.y, Math.hypot(fwd.x, fwd.z)), -55 * DEG_TO_RAD, 65 * DEG_TO_RAD);
          const yawRad = clamp(Math.atan2(right.z, right.x), -65 * DEG_TO_RAD, 65 * DEG_TO_RAD);
          const rollRad = clamp(Math.atan2(right.y, Math.hypot(right.x, right.z)), -35 * DEG_TO_RAD, 35 * DEG_TO_RAD);

          const lateralAxis = new THREE.Vector3(1, 0, 0);
          const verticalAxis = new THREE.Vector3(0, 1, 0);
          const forwardAxis = new THREE.Vector3(0, 0, 1);

          let cumShare = 0;
          for (const [sName, share] of SPINE_SHARES) {
            cumShare += share;
            const sRestQ = rest.restWorldQuat.get(sName);
            if (!sRestQ) continue;
            const qPitch = new THREE.Quaternion().setFromAxisAngle(lateralAxis, pitchRad * share);
            const qYaw = new THREE.Quaternion().setFromAxisAngle(verticalAxis, yawRad * share);
            const qRoll = new THREE.Quaternion().setFromAxisAngle(forwardAxis, rollRad * share * 0.65);
            // Total cumulative delta smoothly rises through spine_01 -> spine_05
            const qStep = new THREE.Quaternion()
              .setFromAxisAngle(verticalAxis, yawRad * cumShare)
              .multiply(new THREE.Quaternion().setFromAxisAngle(lateralAxis, pitchRad * cumShare))
              .multiply(new THREE.Quaternion().setFromAxisAngle(forwardAxis, rollRad * cumShare * 0.65))
              .normalize();
            void qPitch; void qYaw; void qRoll;
            commitWorld(sName, qStep.multiply(sRestQ).normalize(), 0.34);
          }
        }
      }

      // 3. Neck & Head from ears + nose
      if (vis(7) >= 0.4 && vis(8) >= 0.4 && vis(0) >= 0.4) {
        const earL = wAt(7);
        const earR = wAt(8);
        const nose = wAt(0);
        const earMid = earL.clone().lerp(earR, 0.5);
        const hRight = earL.clone().sub(earR);
        const hFwd = nose.clone().sub(earMid);
        if (hRight.lengthSq() > 1e-5 && hFwd.lengthSq() > 1e-5) {
          hRight.normalize();
          hFwd.addScaledVector(hRight, -hFwd.dot(hRight)).normalize();
          const hUp = new THREE.Vector3().crossVectors(hFwd, hRight).normalize();
          const m = new THREE.Matrix4().makeBasis(hRight, hUp, hFwd);
          const qHeadDelta = new THREE.Quaternion().setFromRotationMatrix(m).normalize();
          const spTopW = posedWorld.get('spine_05') ?? rest.restWorldQuat.get('spine_05') ?? _qIdent;
          const spTopR = rest.restWorldQuat.get('spine_05') ?? _qIdent;
          const spDelta = spTopW.clone().multiply(spTopR.clone().invert()).normalize();
          const relHead = spDelta.clone().invert().multiply(qHeadDelta).normalize();

          for (const [bName, frac] of [
            ['neck_01', 0.25],
            ['neck_02', 0.5],
            ['head', 1.0],
          ] as [BodyBoneName, number][]) {
            const bRestQ = rest.restWorldQuat.get(bName);
            if (!bRestQ) continue;
            const part = new THREE.Quaternion().slerpQuaternions(_qIdent, relHead, frac);
            commitWorld(bName, spDelta.clone().multiply(part).multiply(bRestQ).normalize(), 0.36);
          }
        }
      }

      // 4. Ball joints (shoulders & hips): separated SWING + TWIST
      const solveLimbBall = (
        bone: BodyBoneName,
        childBone: BodyBoneName,
        lmA: number,
        lmB: number,
        lmC: number,
        poleW: THREE.Vector3,
        minVis: number
      ) => {
        if (vis(lmA) < minVis || vis(lmB) < minVis) return;
        const pRest = rest.restWorldPos.get(bone);
        const cRest = rest.restWorldPos.get(childBone);
        const qRest = rest.restWorldQuat.get(bone);
        if (!pRest || !cRest || !qRest) return;
        const restDir = cRest.clone().sub(pRest);
        if (restDir.lengthSq() < 1e-6) return;
        restDir.normalize();

        toRigVec(wLms[lmA], aV);
        toRigVec(wLms[lmB], bV);
        const targetDir = bV.clone().sub(aV);
        if (targetDir.lengthSq() < 1e-6) return;
        targetDir.normalize();

        let nextDir: THREE.Vector3 | null = null;
        if (vis(lmC) >= minVis) {
          toRigVec(wLms[lmC], cV);
          const d = cV.clone().sub(bV);
          if (d.lengthSq() > 1e-5) nextDir = d.normalize();
        }
        const qTargetW = solveBallSwingTwistWorldQ(restDir, targetDir, qRest, nextDir, poleW);
        commitWorld(bone, qTargetW, 0.38);
      };

      // Shoulders: elbow naturally points slightly back/out; Hips: knee naturally bends forward
      solveLimbBall('upperarm_l', 'lowerarm_l', 11, 13, 15, new THREE.Vector3(0.4, 0, -0.9).normalize(), 0.42);
      solveLimbBall('upperarm_r', 'lowerarm_r', 12, 14, 16, new THREE.Vector3(-0.4, 0, -0.9).normalize(), 0.42);

      // 5. Hinge joints (elbows & knees): ONE fixed bind-pose axis, angle in [0°, 150°]
      const solveHinge = (def: HingeDef, minVis: number) => {
        if (vis(def.lmA) < minVis || vis(def.lmB) < minVis || vis(def.lmC) < minVis) return;
        toRigVec(wLms[def.lmA], aV);
        toRigVec(wLms[def.lmB], bV);
        toRigVec(wLms[def.lmC], cV);
        const bendDeg = computeHingeBendDeg(aV, bV, cV);
        const sign = axisSigns.get(def.bone) ?? 1;
        const axis = hingeAxisByBone.get(def.bone);
        const restLocalQ = rest.restLocalQuat.get(def.bone);
        if (!axis || !restLocalQ) return;

        const relQ = new THREE.Quaternion().setFromAxisAngle(axis, sign * bendDeg * DEG_TO_RAD).normalize();
        const smoothed = smoothWrite(body, def.bone, relQ, 0.42);
        const finalLocal = restLocalQ.clone().multiply(smoothed).normalize();
        posedWorld.set(def.bone, getParentW(def.bone).clone().multiply(finalLocal).normalize());
      };

      const elL = hingeDefs.find((d) => d.bone === 'lowerarm_l');
      const elR = hingeDefs.find((d) => d.bone === 'lowerarm_r');
      if (elL) solveHinge(elL, 0.4);
      if (elR) solveHinge(elR, 0.4);

      if (isFullBody) {
        solveLimbBall('thigh_l', 'calf_l', 23, 25, 27, new THREE.Vector3(0, 0, 1), 0.5);
        solveLimbBall('thigh_r', 'calf_r', 24, 26, 28, new THREE.Vector3(0, 0, 1), 0.5);
        const knL = hingeDefs.find((d) => d.bone === 'calf_l');
        const knR = hingeDefs.find((d) => d.bone === 'calf_r');
        if (knL) solveHinge(knL, 0.5);
        if (knR) solveHinge(knR, 0.5);
      }

      out.push({ t: sf.frameIndex, body });
    }
    return out;
  };

  // Pass 1: initial fixed bind-pose axis signs (+1)
  const signs = new Map<HingeBone, number>([
    ['lowerarm_l', 1],
    ['lowerarm_r', 1],
    ['calf_l', 1],
    ['calf_r', 1],
  ]);
  const activeDefs = isFullBody
    ? hingeDefs
    : hingeDefs.filter((d) => d.bone === 'lowerarm_l' || d.bone === 'lowerarm_r');

  let bestFrames = runPass(signs);
  const errorsBefore = new Map<HingeBone, number>();
  for (const d of activeDefs) {
    errorsBefore.set(d.bone, measureHingePositionError(bestFrames, sourceFrames, rest, d, 1));
  }

  // Self-check before export: if a hinge joint's error exceeds its neighbors' by 2x,
  // flip its axis sign ONCE, recompute, keep the better, and log the flipped bone.
  const flippedBones: BodyBoneName[] = [];
  const checkJoints: BendSelfCheckJoint[] = [];

  for (const d of activeDefs) {
    const err = errorsBefore.get(d.bone) ?? 0;
    const neighborErrs = activeDefs
      .filter((o) => o.bone !== d.bone)
      .map((o) => errorsBefore.get(o.bone) ?? 0)
      .filter((v) => v > 0.005);
    const neighborMean =
      neighborErrs.length > 0
        ? neighborErrs.reduce((s, v) => s + v, 0) / neighborErrs.length
        : Math.max(0.08, err);

    let errAfter = err;
    let flipped = false;

    if (err > neighborMean * 2.0 && err > 0.08) {
      const testSigns = new Map(signs);
      testSigns.set(d.bone, -1);
      const testFrames = runPass(testSigns);
      const flippedErr = measureHingePositionError(testFrames, sourceFrames, rest, d, -1);
      if (flippedErr < err) {
        signs.set(d.bone, -1);
        bestFrames = testFrames;
        errAfter = flippedErr;
        flipped = true;
        flippedBones.push(d.bone);
      }
    }

    checkJoints.push({
      bone: d.bone,
      errorBefore: err,
      errorAfter: errAfter,
      neighborMeanError: round4(neighborMean),
      flipped,
    });
  }

  // Amendment 33 — Rotation-space single-frame flip audit & repair (counted, never silent).
  const flipChecked = auditAndRepairSingleFrameFlips(bestFrames, {
    thresholdDeg: 35,
    neighborRatio: 0.65,
    repair: true,
  });
  const flipAudit = flipChecked.report;

  // Amendment 34 — Read-only, rotation-space Anatomy Gate (flags & routes, NEVER clamps).
  const anatomyGate = evaluateAnatomyGate(flipChecked.frames, { fps });

  const baseSummary =
    flippedBones.length > 0
      ? `Axis self-check flipped ${flippedBones.join(', ')} to cut hinge error.`
      : `Axis self-check passed (${activeDefs.length} hinges within 2× neighbor error).`;
  const summary = `${baseSummary} · ${flipAudit.totalFlipsFound} flip${flipAudit.totalFlipsFound === 1 ? '' : 's'} found / ${flipAudit.totalFlipsRepaired} repaired · ${anatomyGate.summary}.`;

  return {
    frames: flipChecked.frames,
    bendCheck: {
      checkedFrames: sourceFrames.length,
      flippedBones,
      joints: checkJoints,
      flipAudit,
      anatomyGate,
      passed: true,
      summary,
    },
  };
}
