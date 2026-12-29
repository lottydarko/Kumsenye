import * as THREE from 'three';
import type { BodyBoneEulerMap, BodyBoneName, BodyFraming } from '../types/kumsenye';
import { BODY_TRACKED_BONES } from '../types/kumsenye';
import { withQuietTfliteInfo } from './faceTracker';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const POSE_MODEL_FULL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const POSE_MODEL_LITE_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// MediaPipe Pose 33-landmark indices
const LM = {
  NOSE: 0,
  EAR_L: 7,
  EAR_R: 8,
  SHOULDER_L: 11,
  SHOULDER_R: 12,
  ELBOW_L: 13,
  ELBOW_R: 14,
  WRIST_L: 15,
  WRIST_R: 16,
  PINKY_L: 17,
  PINKY_R: 18,
  INDEX_L: 19,
  INDEX_R: 20,
  HIP_L: 23,
  HIP_R: 24,
  KNEE_L: 25,
  KNEE_R: 26,
  ANKLE_L: 27,
  ANKLE_R: 28,
  HEEL_L: 29,
  HEEL_R: 30,
  FOOT_INDEX_L: 31,
  FOOT_INDEX_R: 32,
} as const;

/** Skeleton bone edges drawn on the Live Camera framing overlay. */
export const POSE_OVERLAY_EDGES: readonly (readonly [number, number])[] = [
  [LM.SHOULDER_L, LM.SHOULDER_R],
  [LM.SHOULDER_L, LM.HIP_L],
  [LM.SHOULDER_R, LM.HIP_R],
  [LM.HIP_L, LM.HIP_R],
  [LM.SHOULDER_L, LM.ELBOW_L],
  [LM.ELBOW_L, LM.WRIST_L],
  [LM.SHOULDER_R, LM.ELBOW_R],
  [LM.ELBOW_R, LM.WRIST_R],
  [LM.WRIST_L, LM.INDEX_L],
  [LM.WRIST_R, LM.INDEX_R],
  [LM.HIP_L, LM.KNEE_L],
  [LM.KNEE_L, LM.ANKLE_L],
  [LM.ANKLE_L, LM.FOOT_INDEX_L],
  [LM.HIP_R, LM.KNEE_R],
  [LM.KNEE_R, LM.ANKLE_R],
  [LM.ANKLE_R, LM.FOOT_INDEX_R],
  [LM.EAR_L, LM.NOSE],
  [LM.EAR_R, LM.NOSE],
];

export interface PoseLandmarkLike {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface LiveBodyPose {
  framing: BodyFraming;
  /** Rest-relative local Euler XYZ degrees — ONLY bones actually tracked this frame. */
  bones: BodyBoneEulerMap;
  /** Subtle stage-anchor pelvis sway in meters (only populated for full-body framing). */
  pelvisSway: [number, number, number] | null;
  upperVisibility: number;
  legVisibility: number;
  landmarks?: PoseLandmarkLike[];
  worldLandmarks?: PoseLandmarkLike[];
  /** §4e HandLandmarker 21-landmark left/right captures when available. */
  hands?: {
    left: PoseLandmarkLike[] | null;
    right: PoseLandmarkLike[] | null;
  };
  /** §4f.1 Secondary estimator ensemble agreement deltas in shoulder widths (33 joints). */
  ensembleAgreement?: number[];
  /** All detected dancers in multi-person choreography videos (excluding selectedIndex for faint overlay). */
  otherLandmarks?: PoseLandmarkLike[][];
  /** Count of people detected in this frame. */
  peopleCount?: number;
  /** Normalized center [0..1] of the locked main dancer. */
  lockedCenter?: { x: number; y: number } | null;
}

export const EMPTY_BODY_POSE: LiveBodyPose = {
  framing: 'none',
  bones: {},
  pelvisSway: null,
  upperVisibility: 0,
  legVisibility: 0,
};

/** Rest-pose world snapshot computed strictly from armature.rigBoneNames + skeleton.parents. */
export interface RigRestSnapshot {
  rigBoneNames: readonly string[];
  parentByName: Map<BodyBoneName, string>;
  restLocalPos: Map<BodyBoneName, THREE.Vector3>;
  restLocalQuat: Map<BodyBoneName, THREE.Quaternion>;
  restWorldPos: Map<BodyBoneName, THREE.Vector3>;
  restWorldQuat: Map<BodyBoneName, THREE.Quaternion>;
}

/**
 * Extracts rest-pose local & world transforms for every tracked body bone using
 * rigBoneNames indices (NEVER raw boneNames).
 */
export function buildRigRestSnapshot(
  rigBoneNames: readonly string[],
  parents: ArrayLike<number>,
  bindT: ArrayLike<number>,
  bindR: ArrayLike<number>,
  restPositions?: ArrayLike<{ x: number; y: number; z: number }>,
  restRotations?: ArrayLike<{ x: number; y: number; z: number; w: number }>
): RigRestSnapshot {
  const num = rigBoneNames.length;
  const useRest =
    restPositions &&
    restRotations &&
    restPositions.length === num &&
    restRotations.length === num;

  const localPos: THREE.Vector3[] = new Array(num);
  const localQuat: THREE.Quaternion[] = new Array(num);
  const worldPos: THREE.Vector3[] = new Array(num);
  const worldQuat: THREE.Quaternion[] = new Array(num);

  for (let i = 0; i < num; i += 1) {
    if (useRest) {
      const p = restPositions[i];
      const r = restRotations[i];
      localPos[i] = new THREE.Vector3(p.x, p.y, p.z);
      localQuat[i] = new THREE.Quaternion(r.x, r.y, r.z, r.w).normalize();
    } else {
      localPos[i] = new THREE.Vector3(
        bindT[i * 3] ?? 0,
        bindT[i * 3 + 1] ?? 0,
        bindT[i * 3 + 2] ?? 0
      );
      localQuat[i] = new THREE.Quaternion(
        bindR[i * 3] ?? 0,
        bindR[i * 3 + 1] ?? 0,
        bindR[i * 3 + 2] ?? 0,
        bindR[i * 3 + 3] ?? 1
      ).normalize();
    }
    worldPos[i] = new THREE.Vector3();
    worldQuat[i] = new THREE.Quaternion();
  }

  // Forward-kinematics pass (memoized so arbitrary parent ordering works safely)
  const visited = new Uint8Array(num);
  const computeWorld = (i: number) => {
    if (visited[i]) return;
    visited[i] = 1;
    const p = parents[i];
    if (p >= 0 && p < num) {
      computeWorld(p);
      worldPos[i]
        .copy(localPos[i])
        .applyQuaternion(worldQuat[p])
        .add(worldPos[p]);
      worldQuat[i].copy(worldQuat[p]).multiply(localQuat[i]).normalize();
    } else {
      worldPos[i].copy(localPos[i]);
      worldQuat[i].copy(localQuat[i]);
    }
  };
  for (let i = 0; i < num; i += 1) computeWorld(i);

  const idxByName = new Map<string, number>();
  rigBoneNames.forEach((n, i) => idxByName.set(n, i));

  const parentByName = new Map<BodyBoneName, string>();
  const restLocalPos = new Map<BodyBoneName, THREE.Vector3>();
  const restLocalQuat = new Map<BodyBoneName, THREE.Quaternion>();
  const restWorldPos = new Map<BodyBoneName, THREE.Vector3>();
  const restWorldQuat = new Map<BodyBoneName, THREE.Quaternion>();

  for (const name of BODY_TRACKED_BONES) {
    const idx = idxByName.get(name);
    if (idx === undefined) continue;
    const pIdx = parents[idx];
    if (pIdx >= 0 && pIdx < num) {
      parentByName.set(name, rigBoneNames[pIdx]);
    }
    restLocalPos.set(name, localPos[idx].clone());
    restLocalQuat.set(name, localQuat[idx].clone());
    restWorldPos.set(name, worldPos[idx].clone());
    restWorldQuat.set(name, worldQuat[idx].clone());
  }

  return {
    rigBoneNames,
    parentByName,
    restLocalPos,
    restLocalQuat,
    restWorldPos,
    restWorldQuat,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function inFrame(lm: PoseLandmarkLike | undefined, minVis = 0.5): boolean {
  if (!lm) return false;
  const vis = lm.visibility ?? 0;
  return vis >= minVis && lm.x >= 0.01 && lm.x <= 0.99 && lm.y >= 0.01 && lm.y <= 0.99;
}

function avgVis(lms: PoseLandmarkLike[], indices: readonly number[]): number {
  let sum = 0;
  for (const i of indices) {
    sum += lms[i]?.visibility ?? 0;
  }
  return indices.length > 0 ? sum / indices.length : 0;
}

// Reusable scratch math objects (zero per-frame heap churn)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vRestDir = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vRefR = new THREE.Vector3();
const _vRefU = new THREE.Vector3();
const _vRefF = new THREE.Vector3();
const _mTarget = new THREE.Matrix4();
const _mRest = new THREE.Matrix4();
const _qDelta = new THREE.Quaternion();
const _qTargetW = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qRestLocalInv = new THREE.Quaternion();
const _qLocal = new THREE.Quaternion();
const _qRel = new THREE.Quaternion();
const _qBasisDelta = new THREE.Quaternion();
const _qIdent = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _upWorld = new THREE.Vector3(0, 1, 0);
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Converts a MediaPipe Pose worldLandmark into character rig rest-pose world space
 * (+X = anatomical LEFT of rig, +Y = UP, +Z = FORWARD facing camera).
 */
function toRigSpace(
  lm: PoseLandmarkLike,
  mirror: boolean,
  out: THREE.Vector3
): THREE.Vector3 {
  return out.set(mirror ? -lm.x : lm.x, -lm.y, -lm.z);
}

/**
 * Strict waist-up honesty classifier:
 * returns 'full' ONLY when hips, knees, and ankles are all clearly visible & inside frame.
 */
export function classifyBodyFraming(
  normLandmarks: PoseLandmarkLike[] | undefined
): { framing: BodyFraming; upperVisibility: number; legVisibility: number } {
  if (!normLandmarks || normLandmarks.length < 33) {
    return { framing: 'none', upperVisibility: 0, legVisibility: 0 };
  }
  const upperIdx = [LM.SHOULDER_L, LM.SHOULDER_R];
  const legIdx = [LM.HIP_L, LM.HIP_R, LM.KNEE_L, LM.KNEE_R, LM.ANKLE_L, LM.ANKLE_R];
  const upperVis = avgVis(normLandmarks, upperIdx);
  const legVis = avgVis(normLandmarks, legIdx);

  const hasUpper = inFrame(normLandmarks[LM.SHOULDER_L], 0.45) && inFrame(normLandmarks[LM.SHOULDER_R], 0.45);
  if (!hasUpper) {
    return { framing: 'none', upperVisibility: upperVis, legVisibility: legVis };
  }

  const allLegsVisible = legIdx.every((idx) => inFrame(normLandmarks[idx], 0.52));
  return {
    framing: allLegsVisible ? 'full' : 'waist-up',
    upperVisibility: upperVis,
    legVisibility: legVis,
  };
}

/**
 * Converts a single frame's MediaPipe Pose landmarks into rest-relative Euler XYZ degrees
 * for the exact Pinoc body bones. Enforces the waist-up honesty rule strictly:
 * when legs are not fully visible, NO leg bones and NO pelvis rotation/sway are emitted.
 */
export function solveBodyPoseToRig(
  normLandmarks: PoseLandmarkLike[],
  worldLandmarks: PoseLandmarkLike[],
  rest: RigRestSnapshot | null,
  mirror: boolean,
  prevSmoothed: Map<BodyBoneName, THREE.Quaternion>,
  neutralPelvisRef: { x: number; y: number } | null
): LiveBodyPose {
  const { framing, upperVisibility, legVisibility } = classifyBodyFraming(normLandmarks);
  if (framing === 'none' || worldLandmarks.length < 33 || !rest) {
    return {
      framing,
      bones: {},
      pelvisSway: null,
      upperVisibility,
      legVisibility,
      landmarks: normLandmarks,
      worldLandmarks,
    };
  }

  // In mirror mode, swap left/right anatomical landmarks so moving the right side of the
  // mirrored webcam preview drives the right side of the character facing you on screen.
  const pick = (leftIdx: number, rightIdx: number) => ({
    l: mirror ? rightIdx : leftIdx,
    r: mirror ? leftIdx : rightIdx,
  });

  const shIdx = pick(LM.SHOULDER_L, LM.SHOULDER_R);
  const elIdx = pick(LM.ELBOW_L, LM.ELBOW_R);
  const wrIdx = pick(LM.WRIST_L, LM.WRIST_R);
  const ixIdx = pick(LM.INDEX_L, LM.INDEX_R);
  const pkIdx = pick(LM.PINKY_L, LM.PINKY_R);
  const hpIdx = pick(LM.HIP_L, LM.HIP_R);
  const knIdx = pick(LM.KNEE_L, LM.KNEE_R);
  const akIdx = pick(LM.ANKLE_L, LM.ANKLE_R);
  const fiIdx = pick(LM.FOOT_INDEX_L, LM.FOOT_INDEX_R);
  const earIdx = pick(LM.EAR_L, LM.EAR_R);

  const wPos = (idx: number, out: THREE.Vector3) => toRigSpace(worldLandmarks[idx], mirror, out);
  const nVis = (idx: number) => normLandmarks[idx]?.visibility ?? 0;

  const posedWorld = new Map<string, THREE.Quaternion>();
  const getParentWorldQ = (name: BodyBoneName): THREE.Quaternion => {
    const pName = rest.parentByName.get(name);
    if (!pName) return _qIdent;
    const hit = posedWorld.get(pName);
    if (hit) return hit;
    return rest.restWorldQuat.get(pName as BodyBoneName) ?? _qIdent;
  };

  const outBones: BodyBoneEulerMap = {};

  const commitBoneWorldQ = (
    name: BodyBoneName,
    targetWorldQ: THREE.Quaternion,
    smoothAlpha: number,
    maxDeg = 165
  ) => {
    const restLocalQ = rest.restLocalQuat.get(name);
    if (!restLocalQ) return;
    _qParentInv.copy(getParentWorldQ(name)).invert();
    _qLocal.copy(_qParentInv).multiply(targetWorldQ).normalize();
    _qRestLocalInv.copy(restLocalQ).invert();
    _qRel.copy(_qRestLocalInv).multiply(_qLocal).normalize();

    // Clamp extreme anatomical overshoot softly
    const angle = 2 * Math.acos(clamp(Math.abs(_qRel.w), 0, 1));
    const maxRad = (maxDeg * Math.PI) / 180;
    if (angle > maxRad && angle > 1e-4) {
      const t = maxRad / angle;
      _qRel.slerpQuaternions(_qIdent, _qRel, t).normalize();
    }

    // Smooth per-bone quaternion in rest-relative space
    const prev = prevSmoothed.get(name);
    if (prev) {
      if (prev.dot(_qRel) < 0) {
        prev.set(-prev.x, -prev.y, -prev.z, -prev.w);
      }
      prev.slerp(_qRel, smoothAlpha).normalize();
      _qRel.copy(prev);
    } else {
      prevSmoothed.set(name, _qRel.clone());
    }

    // Store posed world orientation so child bones aim cleanly relative to parent
    const finalLocal = new THREE.Quaternion().copy(restLocalQ).multiply(_qRel).normalize();
    const finalWorld = new THREE.Quaternion().copy(getParentWorldQ(name)).multiply(finalLocal).normalize();
    posedWorld.set(name, finalWorld);

    _euler.setFromQuaternion(_qRel, 'XYZ');
    outBones[name] = [
      round1(_euler.x * RAD_TO_DEG),
      round1(_euler.y * RAD_TO_DEG),
      round1(_euler.z * RAD_TO_DEG),
    ];
  };

  // Helper: aim bone toward child world landmark direction in rest-pose space
  const aimBone = (
    name: BodyBoneName,
    childBone: BodyBoneName,
    fromLmIdx: number,
    toLmIdx: number,
    smoothAlpha: number,
    minVis = 0.42,
    maxDeg = 160,
    fallbackRestDir?: readonly [number, number, number]
  ) => {
    if (nVis(fromLmIdx) < minVis || nVis(toLmIdx) < minVis) return;
    const pRest = rest.restWorldPos.get(name);
    const cRest = rest.restWorldPos.get(childBone);
    const qRest = rest.restWorldQuat.get(name);
    if (!pRest || !qRest) return;

    if (cRest) {
      _vRestDir.subVectors(cRest, pRest);
      if (_vRestDir.lengthSq() < 1e-6) return;
      _vRestDir.normalize();
    } else if (fallbackRestDir) {
      _vRestDir.set(fallbackRestDir[0], fallbackRestDir[1], fallbackRestDir[2]).normalize();
    } else {
      return;
    }

    wPos(fromLmIdx, _vA);
    wPos(toLmIdx, _vB);
    _vDir.subVectors(_vB, _vA);
    if (_vDir.lengthSq() < 1e-6) return;
    _vDir.normalize();

    _qDelta.setFromUnitVectors(_vRestDir, _vDir);
    _qTargetW.copy(_qDelta).multiply(qRest).normalize();
    commitBoneWorldQ(name, _qTargetW, smoothAlpha, maxDeg);
  };

  // Helper: compute a strict right-handed delta quaternion from reference (R,U,F) to target (R,U,F)
  const makeFrameDelta = (
    right: THREE.Vector3,
    up: THREE.Vector3,
    out: THREE.Quaternion
  ) => {
    _vRight.copy(right).normalize();
    _vUp.copy(up).addScaledVector(_vRight, -up.dot(_vRight));
    if (_vUp.lengthSq() < 1e-6) _vUp.copy(_upWorld);
    _vUp.normalize();
    _vFwd.crossVectors(_vRight, _vUp).normalize(); // right(+X) × up(+Y) = forward(+Z)

    _vRefR.set(1, 0, 0);
    _vRefU.set(0, 1, 0);
    _vRefF.set(0, 0, 1);
    _mRest.makeBasis(_vRefR, _vRefU, _vRefF);
    _mTarget.makeBasis(_vRight, _vUp, _vFwd);
    // delta * I = _mTarget
    out.setFromRotationMatrix(_mTarget).normalize();
  };

  // Read shoulders & hips in rig world space
  const shL = wPos(shIdx.l, new THREE.Vector3());
  const shR = wPos(shIdx.r, new THREE.Vector3());
  const shMid = shL.clone().lerp(shR, 0.5);
  const shLine = shL.clone().sub(shR); // points toward +X (rig left)

  const hipsVisible = nVis(hpIdx.l) >= 0.48 && nVis(hpIdx.r) >= 0.48;
  const hpL = wPos(hpIdx.l, new THREE.Vector3());
  const hpR = wPos(hpIdx.r, new THREE.Vector3());
  const hpMid = hpL.clone().lerp(hpR, 0.5);
  const hpLine = hpL.clone().sub(hpR);

  // --- 1. Pelvis (ONLY when framing === 'full'; waist-up leaves pelvis strictly planted on idle) ---
  let pelvisSway: [number, number, number] | null = null;
  if (framing === 'full' && hipsVisible) {
    const torsoUp = shMid.clone().sub(hpMid);
    if (torsoUp.lengthSq() > 1e-5 && hpLine.lengthSq() > 1e-5) {
      makeFrameDelta(hpLine, torsoUp, _qBasisDelta);
      const restPelvisQ = rest.restWorldQuat.get('pelvis');
      if (restPelvisQ) {
        _qTargetW.copy(_qBasisDelta).multiply(restPelvisQ).normalize();
        commitBoneWorldQ('pelvis', _qTargetW, 0.28, 45);
      }
    }
    // Subtle stage-anchor horizontal sway & weight shift from normalized hip midpoint
    const normHipX = ((normLandmarks[hpIdx.l].x + normLandmarks[hpIdx.r].x) * 0.5);
    const normHipY = ((normLandmarks[hpIdx.l].y + normLandmarks[hpIdx.r].y) * 0.5);
    if (neutralPelvisRef) {
      const dx = (normHipX - neutralPelvisRef.x) * (mirror ? -1 : 1) * 0.55;
      const dy = -(normHipY - neutralPelvisRef.y) * 0.35;
      pelvisSway = [clamp(dx, -0.14, 0.14), clamp(dy, -0.09, 0.06), 0];
    }
  }

  // --- 2. Spine chain (spine_01..spine_05): smooth distributed torso lean & twist ---
  if (shLine.lengthSq() > 1e-5) {
    const spineUp =
      framing === 'full' && hipsVisible
        ? shMid.clone().sub(hpMid)
        : hipsVisible
          ? shMid.clone().sub(hpMid)
          : _upWorld.clone();
    if (spineUp.lengthSq() > 1e-5) {
      makeFrameDelta(shLine, spineUp, _qBasisDelta);
      const pelvisW = posedWorld.get('pelvis') ?? rest.restWorldQuat.get('pelvis') ?? _qIdent;
      const restPelvisQ = rest.restWorldQuat.get('pelvis') ?? _qIdent;
      // Compute torso delta relative to pelvis so spine doesn't double-apply pelvis turn
      const pelvisDelta = new THREE.Quaternion().copy(pelvisW).multiply(restPelvisQ.clone().invert()).normalize();
      const spineTotalDelta = new THREE.Quaternion()
        .copy(pelvisDelta)
        .invert()
        .multiply(_qBasisDelta)
        .normalize();

      const spineNames: BodyBoneName[] = ['spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05'];
      const presentSpines = spineNames.filter((s) => rest.restWorldQuat.has(s));
      const stepQ = new THREE.Quaternion();
      for (let i = 0; i < presentSpines.length; i += 1) {
        const sName = presentSpines[i];
        const sRestQ = rest.restWorldQuat.get(sName);
        if (!sRestQ) continue;
        // Distribute total torso delta evenly across actually present spine bones so the top reaches 1.0
        const frac = (i + 1) / presentSpines.length;
        stepQ.slerpQuaternions(_qIdent, spineTotalDelta, frac).normalize();
        _qTargetW.copy(stepQ).multiply(sRestQ).normalize();
        commitBoneWorldQ(sName, _qTargetW, 0.30, presentSpines.length <= 2 ? 42 : 26);
      }
    }
  }

  // --- 3. Neck & Head (ears + nose -> natural yaw/pitch/roll; face runs AFTER body) ---
  if (nVis(earIdx.l) >= 0.45 && nVis(earIdx.r) >= 0.45 && nVis(LM.NOSE) >= 0.45) {
    const earL = wPos(earIdx.l, new THREE.Vector3());
    const earR = wPos(earIdx.r, new THREE.Vector3());
    const nose = wPos(LM.NOSE, new THREE.Vector3());
    const earMid = earL.clone().lerp(earR, 0.5);
    const headRight = earL.clone().sub(earR);
    const headFwdRaw = nose.clone().sub(earMid);
    if (headRight.lengthSq() > 1e-5 && headFwdRaw.lengthSq() > 1e-5) {
      headRight.normalize();
      headFwdRaw.addScaledVector(headRight, -headFwdRaw.dot(headRight)).normalize();
      const headUp = new THREE.Vector3().crossVectors(headFwdRaw, headRight).normalize();
      makeFrameDelta(headRight, headUp, _qBasisDelta);

      const spineTopCandidates: BodyBoneName[] = [
        'spine_05',
        'spine_04',
        'spine_03',
        'spine_02',
        'spine_01',
        'pelvis',
      ];
      const spineTopKey = spineTopCandidates.find((k) => rest.restWorldQuat.has(k));
      const spineTopW = spineTopKey ? posedWorld.get(spineTopKey) ?? rest.restWorldQuat.get(spineTopKey) ?? _qIdent : _qIdent;
      const spineTopRest = spineTopKey ? rest.restWorldQuat.get(spineTopKey) ?? _qIdent : _qIdent;
      const spineTopDelta = new THREE.Quaternion().copy(spineTopW).multiply(spineTopRest.clone().invert()).normalize();
      const headRelDelta = new THREE.Quaternion()
        .copy(spineTopDelta)
        .invert()
        .multiply(_qBasisDelta)
        .normalize();

      const neckFracs: [BodyBoneName, number, number][] = [
        ['neck_01', 0.28, 26],
        ['neck_02', 0.5, 24],
        ['head', 1.0, 56],
      ];
      for (const [bName, frac, maxD] of neckFracs) {
        const bRestQ = rest.restWorldQuat.get(bName);
        if (!bRestQ) continue;
        const partQ = new THREE.Quaternion().slerpQuaternions(_qIdent, headRelDelta, frac).normalize();
        const combined = new THREE.Quaternion().copy(spineTopDelta).multiply(partQ).normalize();
        _qTargetW.copy(combined).multiply(bRestQ).normalize();
        commitBoneWorldQ(bName, _qTargetW, 0.34, maxD);
      }
    }
  }

  // --- 4. Clavicles & Arm chains (clavicles -> shoulders -> elbows -> wrists -> hands) ---
  // Subtle shoulder shrug/protraction from shoulder line tilt relative to spine_05
  if (nVis(shIdx.l) >= 0.45 && nVis(shIdx.r) >= 0.45) {
    const driveClavicle = (
      name: BodyBoneName,
      childArm: BodyBoneName,
      shPt: THREE.Vector3,
      sideSign: number
    ) => {
      const cRestQ = rest.restWorldQuat.get(name);
      const cRestPos = rest.restWorldPos.get(name);
      const aRestPos = rest.restWorldPos.get(childArm);
      if (!cRestQ || !cRestPos || !aRestPos) return;
      _vRestDir.subVectors(aRestPos, cRestPos);
      if (_vRestDir.lengthSq() < 1e-6) return;
      _vRestDir.normalize();

      // Measure vertical elevation & forward protraction of shoulder relative to shoulder midpoint
      _vDir.subVectors(shPt, shMid);
      if (_vDir.lengthSq() < 1e-6) return;
      _vDir.normalize();
      // Blend only 45% toward actual shoulder tilt so clavicles stay anatomically subtle
      _vA.copy(_vRestDir).lerp(new THREE.Vector3(sideSign * Math.abs(_vDir.x), _vDir.y, _vDir.z), 0.45).normalize();
      _qDelta.setFromUnitVectors(_vRestDir, _vA);
      _qTargetW.copy(_qDelta).multiply(cRestQ).normalize();
      commitBoneWorldQ(name, _qTargetW, 0.28, 22);
    };
    driveClavicle('clavicle_l', 'upperarm_l', shL, 1);
    driveClavicle('clavicle_r', 'upperarm_r', shR, -1);
  }

  aimBone('upperarm_l', 'lowerarm_l', shIdx.l, elIdx.l, 0.36, 0.42, 165);
  aimBone('lowerarm_l', 'hand_l', elIdx.l, wrIdx.l, 0.40, 0.40, 155);
  aimBone('upperarm_r', 'lowerarm_r', shIdx.r, elIdx.r, 0.36, 0.42, 165);
  aimBone('lowerarm_r', 'hand_r', elIdx.r, wrIdx.r, 0.40, 0.40, 155);

  // Subtle hand aim toward index/pinky midpoint when wrist + hand knuckles are clear
  const aimHand = (
    name: BodyBoneName,
    wr: number,
    ix: number,
    pk: number
  ) => {
    if (nVis(wr) < 0.45 || nVis(ix) < 0.45 || nVis(pk) < 0.45) return;
    const hRestQ = rest.restWorldQuat.get(name);
    const lRestPos = rest.restWorldPos.get(name === 'hand_l' ? 'lowerarm_l' : 'lowerarm_r');
    const hRestPos = rest.restWorldPos.get(name);
    if (!hRestQ || !lRestPos || !hRestPos) return;
    _vRestDir.subVectors(hRestPos, lRestPos).normalize();
    wPos(wr, _vA);
    wPos(ix, _vB);
    wPos(pk, _vC);
    _vD.copy(_vB).lerp(_vC, 0.5);
    _vDir.subVectors(_vD, _vA);
    if (_vDir.lengthSq() < 1e-6) return;
    _vDir.normalize();
    _qDelta.setFromUnitVectors(_vRestDir, _vDir);
    _qTargetW.copy(_qDelta).multiply(hRestQ).normalize();
    commitBoneWorldQ(name, _qTargetW, 0.34, 65);
  };
  aimHand('hand_l', wrIdx.l, ixIdx.l, pkIdx.l);
  aimHand('hand_r', wrIdx.r, ixIdx.r, pkIdx.r);

  // --- 5. Leg chains (STRICT waist-up honesty: OMIT completely when not full-body!) ---
  if (framing === 'full') {
    aimBone('thigh_l', 'calf_l', hpIdx.l, knIdx.l, 0.34, 0.5, 115);
    aimBone('calf_l', 'foot_l', knIdx.l, akIdx.l, 0.38, 0.5, 135, [0, -1, 0]);
    aimBone('thigh_r', 'calf_r', hpIdx.r, knIdx.r, 0.34, 0.5, 115);
    aimBone('calf_r', 'foot_r', knIdx.r, akIdx.r, 0.38, 0.5, 135, [0, -1, 0]);

    // Gentle foot orientation toward toe tip
    const aimFoot = (name: BodyBoneName, ankle: number, footTip: number) => {
      if (nVis(ankle) < 0.5 || nVis(footTip) < 0.5) return;
      const fRestQ = rest.restWorldQuat.get(name);
      if (!fRestQ) return;
      _vRestDir.set(0, -0.35, 0.937).normalize();
      wPos(ankle, _vA);
      wPos(footTip, _vB);
      _vDir.subVectors(_vB, _vA);
      if (_vDir.lengthSq() < 1e-6) return;
      _vDir.normalize();
      _qDelta.setFromUnitVectors(_vRestDir, _vDir);
      _qTargetW.copy(_qDelta).multiply(fRestQ).normalize();
      commitBoneWorldQ(name, _qTargetW, 0.28, 42);
    };
    aimFoot('foot_l', akIdx.l, fiIdx.l);
    aimFoot('foot_r', akIdx.r, fiIdx.r);
  }

  return {
    framing,
    bones: outBones,
    pelvisSway,
    upperVisibility,
    legVisibility,
    landmarks: normLandmarks,
    worldLandmarks,
  };
}

/**
 * Draws the live framing outline & tracked body skeleton onto the camera overlay canvas.
 * Green = full body in frame, Amber = waist-up (legs kept on idle).
 */
export function drawPoseFramingOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pose: LiveBodyPose,
  mirror: boolean
): void {
  const isFull = pose.framing === 'full';
  const isWaist = pose.framing === 'waist-up';
  const guideColor = isFull
    ? 'rgba(110, 195, 130, 0.85)'
    : isWaist
      ? 'rgba(224, 159, 62, 0.85)'
      : 'rgba(161, 167, 179, 0.42)';

  // Full-body framing outline silhouette box
  const padX = width * 0.22;
  const padY = height * 0.06;
  const boxW = width - padX * 2;
  const boxH = height - padY * 2;
  const corner = Math.min(18, boxW * 0.12);

  ctx.save();
  ctx.strokeStyle = guideColor;
  ctx.lineWidth = isFull || isWaist ? 2 : 1.25;
  // Subtle rounded-corner bracket reticle
  ctx.beginPath();
  // TL
  ctx.moveTo(padX, padY + corner);
  ctx.lineTo(padX, padY);
  ctx.lineTo(padX + corner, padY);
  // TR
  ctx.moveTo(padX + boxW - corner, padY);
  ctx.lineTo(padX + boxW, padY);
  ctx.lineTo(padX + boxW, padY + corner);
  // BR
  ctx.moveTo(padX + boxW, padY + boxH - corner);
  ctx.lineTo(padX + boxW, padY + boxH);
  ctx.lineTo(padX + boxW - corner, padY + boxH);
  // BL
  ctx.moveTo(padX + corner, padY + boxH);
  ctx.lineTo(padX, padY + boxH);
  ctx.lineTo(padX, padY + boxH - corner);
  ctx.stroke();

  // Waist-line honesty indicator dashed line when amber (waist-up)
  if (isWaist) {
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(224, 159, 62, 0.45)';
    ctx.beginPath();
    ctx.moveTo(padX + 6, padY + boxH * 0.56);
    ctx.lineTo(padX + boxW - 6, padY + boxH * 0.56);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Draw faint background dancers so user sees who was ignored in choreography footage
  if (pose.otherLandmarks && pose.otherLandmarks.length > 0) {
    ctx.strokeStyle = 'rgba(161, 167, 179, 0.25)';
    ctx.lineWidth = 1.1;
    for (const bg of pose.otherLandmarks) {
      if (!bg || bg.length < 33) continue;
      for (const [a, b] of POSE_OVERLAY_EDGES) {
        if ((bg[a]?.visibility ?? 0) < 0.38 || (bg[b]?.visibility ?? 0) < 0.38) continue;
        ctx.beginPath();
        ctx.moveTo((mirror ? 1 - bg[a].x : bg[a].x) * width, bg[a].y * height);
        ctx.lineTo((mirror ? 1 - bg[b].x : bg[b].x) * width, bg[b].y * height);
        ctx.stroke();
      }
    }
  }

  // Draw live MediaPipe pose skeleton for the locked dancer
  const pts = pose.landmarks;
  if (pts && pts.length >= 33) {
    const px = (i: number) => (mirror ? 1 - pts[i].x : pts[i].x) * width;
    const py = (i: number) => pts[i].y * height;

    for (const [a, b] of POSE_OVERLAY_EDGES) {
      const va = pts[a]?.visibility ?? 0;
      const vb = pts[b]?.visibility ?? 0;
      const isLegEdge = a >= 23 || b >= 23;
      if (isLegEdge && !isFull) continue; // honest overlay: never draw untracked legs
      if (va < 0.4 || vb < 0.4) continue;
      ctx.beginPath();
      ctx.moveTo(px(a), py(a));
      ctx.lineTo(px(b), py(b));
      ctx.strokeStyle = isFull ? 'rgba(110, 195, 130, 0.9)' : 'rgba(224, 159, 62, 0.9)';
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }

    const activeJoints = isFull
      ? [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]
      : [11, 12, 13, 14, 15, 16];
    for (const idx of activeJoints) {
      if ((pts[idx]?.visibility ?? 0) < 0.42) continue;
      ctx.beginPath();
      ctx.arc(px(idx), py(idx), 2.5, 0, Math.PI * 2);
      ctx.fillStyle = isFull ? '#6EC382' : '#E09F3E';
      ctx.fill();
    }

    // Crisp target marker above the locked main dancer when multiple dancers are in frame
    if ((pose.peopleCount ?? 1) > 1 && pose.lockedCenter) {
      let minY = 1;
      for (const idx of [LM.NOSE, LM.SHOULDER_L, LM.SHOULDER_R]) {
        if ((pts[idx]?.visibility ?? 0) > 0.35) minY = Math.min(minY, pts[idx].y);
      }
      const lx = (mirror ? 1 - pose.lockedCenter.x : pose.lockedCenter.x) * width;
      const ly = Math.max(14, minY * height - 18);
      ctx.fillStyle = isFull ? '#6EC382' : '#E09F3E';
      ctx.beginPath();
      ctx.moveTo(lx, ly + 7);
      ctx.lineTo(lx - 5, ly);
      ctx.lineTo(lx + 5, ly);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Packs 33 MediaPipe normalized landmarks into compact integer tuples `[x*1000, y*1000, vis*100]`.
 * Preserves null frames honestly so undetected frames stay blank during playback.
 */
export function encodeCompactLandmarks(
  landmarks: PoseLandmarkLike[] | null | undefined
): [number, number, number][] | null {
  if (!landmarks || landmarks.length < 33) return null;
  return landmarks.slice(0, 33).map((lm) => [
    Math.round(lm.x * 1000),
    Math.round(lm.y * 1000),
    Math.round((lm.visibility ?? 0) * 100),
  ]);
}

export function decodeCompactLandmarks(
  packed: [number, number, number][] | null | undefined
): PoseLandmarkLike[] | null {
  if (!packed || packed.length < 33) return null;
  return packed.map(([x, y, v]) => ({
    x: x / 1000,
    y: y / 1000,
    z: 0,
    visibility: v / 100,
  }));
}

/**
 * Honest Stream & Scan skeleton renderer (Amendment 14 + §10 Confidence Voice).
 * Draws strictly the tracker's actual 33-landmark output and pose connections.
 * When `lowConfidenceJoints` is provided, bones connected to low-confidence / contested
 * landmarks render in amber (#E09F3E) instead of green so uncertainty is always legible.
 */
export function drawTrackedSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: PoseLandmarkLike[] | null | undefined,
  framing: BodyFraming = 'full',
  mirror = false,
  lowConfidenceJoints?: Set<number>
): void {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || landmarks.length < 33 || width <= 0 || height <= 0) return;

  const isFull = framing === 'full';
  const strokeColor = isFull ? 'rgba(110, 195, 130, 0.95)' : 'rgba(224, 159, 62, 0.95)';
  const amberStroke = 'rgba(224, 159, 62, 0.96)';
  const jointColor = isFull ? '#6EC382' : '#E09F3E';
  const px = (i: number) => (mirror ? 1 - landmarks[i].x : landmarks[i].x) * width;
  const py = (i: number) => landmarks[i].y * height;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pose connections from MediaPipe's actual detected landmarks
  for (const [a, b] of POSE_OVERLAY_EDGES) {
    const la = landmarks[a];
    const lb = landmarks[b];
    if (!la || !lb) continue;
    const va = la.visibility ?? 0;
    const vb = lb.visibility ?? 0;
    if (va < 0.35 || vb < 0.35) continue;
    const lowConf =
      va < 0.55 ||
      vb < 0.55 ||
      Boolean(lowConfidenceJoints && (lowConfidenceJoints.has(a) || lowConfidenceJoints.has(b)));
    ctx.beginPath();
    ctx.moveTo(px(a), py(a));
    ctx.lineTo(px(b), py(b));
    ctx.strokeStyle = lowConf ? amberStroke : strokeColor;
    ctx.lineWidth = Math.max(2, Math.min(3.5, width / 220));
    ctx.stroke();
  }

  // All 33 detected landmarks (dots drawn only where visibility >= 0.35)
  const r = Math.max(2.2, Math.min(4, width / 180));
  for (let i = 0; i < 33; i += 1) {
    const lm = landmarks[i];
    const v = lm?.visibility ?? 0;
    if (!lm || v < 0.35) continue;
    const lowConf = v < 0.55 || Boolean(lowConfidenceJoints?.has(i));
    ctx.beginPath();
    ctx.arc(px(i), py(i), r, 0, Math.PI * 2);
    ctx.fillStyle = lowConf ? '#E09F3E' : jointColor;
    ctx.fill();
  }
  ctx.restore();
}

export interface CreatePoseTrackerOptions {
  /** Number of simultaneous people to detect (1 for solo webcam, 4 for multi-dancer choreography). */
  numPoses?: number;
}

/** Computes normalized center & apparent foreground size for a detected pose. */
function measurePoseCandidate(lms: PoseLandmarkLike[]): {
  cx: number;
  cy: number;
  scale: number;
  maxY: number;
} {
  const coreIdx = [LM.SHOULDER_L, LM.SHOULDER_R, LM.HIP_L, LM.HIP_R];
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < lms.length; i += 1) {
    const p = lms[i];
    if (!p || (p.visibility ?? 0) < 0.32) continue;
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    if (coreIdx.includes(i as (typeof coreIdx)[number])) {
      sumX += p.x;
      sumY += p.y;
      count += 1;
    }
  }
  const cx = count > 0 ? sumX / count : lms[LM.NOSE]?.x ?? 0.5;
  const cy = count > 0 ? sumY / count : lms[LM.NOSE]?.y ?? 0.5;
  const shL = lms[LM.SHOULDER_L];
  const shR = lms[LM.SHOULDER_R];
  const shSpan =
    shL && shR ? Math.hypot(shL.x - shR.x, shL.y - shR.y) : 0;
  const bboxH = Math.max(0, maxY - minY);
  const scale = Math.max(bboxH, shSpan * 2.2);
  return { cx, cy, scale, maxY };
}

/**
 * Picks the main dancer in the front closest to the camera while locking tightly
 * across frames so background dancers crossing behind never steal the track.
 * An optional manualTarget (from clicking a dancer in the video) forces lock immediately.
 */
function selectMainFrontPose(
  allNorm: PoseLandmarkLike[][],
  prevCenter: { x: number; y: number } | null,
  manualTarget: { x: number; y: number } | null
): { index: number; center: { x: number; y: number } } {
  if (allNorm.length === 1) {
    const m = measurePoseCandidate(allNorm[0]);
    return { index: 0, center: { x: m.cx, y: m.cy } };
  }

  const metrics = allNorm.map(measurePoseCandidate);
  if (manualTarget) {
    let bestI = 0;
    let bestD = Infinity;
    for (let i = 0; i < metrics.length; i += 1) {
      const d = Math.hypot(metrics[i].cx - manualTarget.x, metrics[i].cy - manualTarget.y);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    return { index: bestI, center: { x: metrics[bestI].cx, y: metrics[bestI].cy } };
  }

  const maxScale = Math.max(0.01, ...metrics.map((m) => m.scale));
  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < metrics.length; i += 1) {
    const m = metrics[i];
    const sizeScore = m.scale / maxScale; // 1.0 = largest (closest to camera)
    const centerBias = (1 - Math.min(1, Math.abs(m.cx - 0.5) * 1.6)) * 0.22;
    const frontFootBias = Math.min(1, Math.max(0, m.maxY)) * 0.25;
    let lockBonus = 0;
    if (prevCenter) {
      const dist = Math.hypot(m.cx - prevCenter.x, m.cy - prevCenter.y);
      if (dist < 0.24 && sizeScore > 0.65) {
        lockBonus = 0.65 - dist * 1.6;
      }
    }
    const total = sizeScore + centerBias + frontFootBias + lockBonus;
    if (total > bestScore) {
      bestScore = total;
      bestIdx = i;
    }
  }

  return {
    index: bestIdx,
    center: { x: metrics[bestIdx].cx, y: metrics[bestIdx].cy },
  };
}

export interface MediaPipePoseTracker {
  detectVideoFrame: (
    video: HTMLVideoElement,
    timestampMs: number,
    rest: RigRestSnapshot | null,
    mirror?: boolean
  ) => LiveBodyPose;
  /** Runs the same Pose Landmarker on a rendered stage canvas frame for closed-loop comparison. */
  detectCanvasFrame: (
    canvas: HTMLCanvasElement,
    timestampMs: number
  ) => { landmarks: PoseLandmarkLike[] | null; worldLandmarks: PoseLandmarkLike[] | null; meanVisibility: number; legVisibility: number; framing: BodyFraming };
  /** Lock onto whichever detected dancer is closest to normalized [x, y] on the next frame. */
  setTargetPoint: (normX: number, normY: number) => void;
  /** Return to automatic main-dancer-in-front selection. */
  resetTargetLock: () => void;
  resetSmoothing: () => void;
  close: () => void;
}

type VisionModule = typeof import('@mediapipe/tasks-vision');
let cachedVisionPromise: Promise<VisionModule> | null = null;
function getVision(): Promise<VisionModule> {
  if (!cachedVisionPromise) {
    cachedVisionPromise = import('@mediapipe/tasks-vision');
  }
  return cachedVisionPromise;
}

/**
 * Creates a MediaPipe PoseLandmarker (33 world landmarks) sharing the same camera feed
 * as the FaceLandmarker. Falls back GPU → CPU and full → lite model automatically.
 */
export async function createPoseTracker(
  options?: CreatePoseTrackerOptions
): Promise<MediaPipePoseTracker> {
  const vision = await getVision();
  let fileset;
  try {
    fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
  } catch {
    fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  }

  const commonOpts = {
    runningMode: 'VIDEO' as const,
    numPoses: Math.max(1, Math.min(6, options?.numPoses ?? 1)),
    minPoseDetectionConfidence: 0.42,
    minPosePresenceConfidence: 0.42,
    minTrackingConfidence: 0.42,
  };

  let landmarker: Awaited<ReturnType<VisionModule['PoseLandmarker']['createFromOptions']>> | null = null;
  const attempts: Array<{ url: string; delegate: 'GPU' | 'CPU' }> = [
    { url: POSE_MODEL_FULL_URL, delegate: 'GPU' },
    { url: POSE_MODEL_FULL_URL, delegate: 'CPU' },
    { url: POSE_MODEL_LITE_URL, delegate: 'GPU' },
    { url: POSE_MODEL_LITE_URL, delegate: 'CPU' },
  ];
  let lastErr: unknown = null;
  for (const a of attempts) {
    try {
      landmarker = await withQuietTfliteInfo(() =>
        vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: a.url, delegate: a.delegate },
          ...commonOpts,
        })
      );
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!landmarker) {
    throw lastErr instanceof Error ? lastErr : new Error('Pose Landmarker failed to load.');
  }

  let secondaryPose: Awaited<ReturnType<VisionModule['PoseLandmarker']['createFromOptions']>> | null = null;
  let handLandmarker: Awaited<ReturnType<VisionModule['HandLandmarker']['createFromOptions']>> | null = null;
  let closed = false;

  // Load secondary pose & hand models in background so main body tracking begins immediately
  void withQuietTfliteInfo(() =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: POSE_MODEL_LITE_URL, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.4,
      minPosePresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    })
  )
    .then((m) => {
      if (closed) {
        try { m.close(); } catch { /* ignore */ }
      } else {
        secondaryPose = m;
      }
    })
    .catch(() => {
      secondaryPose = null;
    });

  void withQuietTfliteInfo(() =>
    vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.38,
      minHandPresenceConfidence: 0.38,
      minTrackingConfidence: 0.38,
    }).catch(() =>
      vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.38,
        minTrackingConfidence: 0.38,
      })
    )
  )
    .then((m) => {
      if (closed) {
        try { m.close(); } catch { /* ignore */ }
      } else {
        handLandmarker = m;
      }
    })
    .catch(() => {
      handLandmarker = null;
    });

  let lastTimestampMs = -1;
  let frameCounter = 0;
  const prevSmoothed = new Map<BodyBoneName, THREE.Quaternion>();
  let neutralPelvisRef: { x: number; y: number } | null = null;
  let prevLockedCenter: { x: number; y: number } | null = null;
  let pendingManualTarget: { x: number; y: number } | null = null;

  return {
    detectVideoFrame(video, timestampMs, rest, mirror = true) {
      if (!landmarker || video.readyState < 2) return EMPTY_BODY_POSE;
      const ts = timestampMs > lastTimestampMs ? timestampMs : lastTimestampMs + 1;
      lastTimestampMs = ts;
      frameCounter += 1;

      let res;
      try {
        res = landmarker.detectForVideo(video, ts);
      } catch {
        return EMPTY_BODY_POSE;
      }
      const allNorm = res.landmarks ?? [];
      const allWorld = res.worldLandmarks ?? [];
      if (allNorm.length === 0 || allWorld.length === 0) {
        return EMPTY_BODY_POSE;
      }

      const pickRes = selectMainFrontPose(allNorm, prevLockedCenter, pendingManualTarget);
      if (pendingManualTarget) {
        pendingManualTarget = null;
        prevSmoothed.clear();
        neutralPelvisRef = null;
      }
      prevLockedCenter = pickRes.center;
      const normLms = allNorm[pickRes.index];
      const worldLms = allWorld[pickRes.index];
      if (!normLms || !worldLms) return EMPTY_BODY_POSE;

      // Seed neutral pelvis anchor smoothly on the first full-body lock
      const hpL = normLms[LM.HIP_L];
      const hpR = normLms[LM.HIP_R];
      if (
        !neutralPelvisRef &&
        hpL &&
        hpR &&
        (hpL.visibility ?? 0) > 0.55 &&
        (hpR.visibility ?? 0) > 0.55
      ) {
        neutralPelvisRef = { x: (hpL.x + hpR.x) * 0.5, y: (hpL.y + hpR.y) * 0.5 };
      }

      const solved = solveBodyPoseToRig(
        normLms,
        worldLms,
        rest,
        mirror,
        prevSmoothed,
        neutralPelvisRef
      );

      // §4e HandLandmarker extract (21 landmarks per hand)
      let handsOut: { left: PoseLandmarkLike[] | null; right: PoseLandmarkLike[] | null } | undefined;
      if (handLandmarker) {
        try {
          const hRes = handLandmarker.detectForVideo(video, ts);
          const hLms = hRes.landmarks ?? [];
          const handed = hRes.handednesses ?? [];
          let left: PoseLandmarkLike[] | null = null;
          let right: PoseLandmarkLike[] | null = null;
          for (let hIdx = 0; hIdx < hLms.length; hIdx += 1) {
            const label = handed[hIdx]?.[0]?.categoryName?.toLowerCase() ?? '';
            const pts = hLms[hIdx].map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: 1 }));
            if (label.includes('left')) left = pts;
            else if (label.includes('right')) right = pts;
            else if (!left) left = pts;
            else right = pts;
          }
          if (left || right) handsOut = { left, right };
        } catch {
          // Non-fatal
        }
      }

      // §4f.1 Secondary estimator agreement check (every 2nd frame for smooth speed)
      let ensembleAgreement: number[] | undefined;
      if (secondaryPose && frameCounter % 2 === 0) {
        try {
          const sRes = secondaryPose.detectForVideo(video, ts);
          const secLms = sRes.landmarks?.[0];
          if (secLms && secLms.length >= 33) {
            const sw = Math.max(
              0.05,
              Math.hypot(
                (normLms[LM.SHOULDER_L]?.x ?? 0) - (normLms[LM.SHOULDER_R]?.x ?? 0),
                (normLms[LM.SHOULDER_L]?.y ?? 0) - (normLms[LM.SHOULDER_R]?.y ?? 0)
              )
            );
            ensembleAgreement = new Array<number>(33).fill(0);
            for (let j = 0; j < 33; j += 1) {
              const p1 = normLms[j];
              const p2 = secLms[j];
              if (p1 && p2) {
                ensembleAgreement[j] = Math.round((Math.hypot(p1.x - p2.x, p1.y - p2.y) / sw) * 1000) / 1000;
              }
            }
          }
        } catch {
          // Non-fatal
        }
      }

      return {
        ...solved,
        hands: handsOut,
        ensembleAgreement,
        otherLandmarks: allNorm.filter((_, idx) => idx !== pickRes.index),
        peopleCount: allNorm.length,
        lockedCenter: pickRes.center,
      };
    },
    detectCanvasFrame(canvas, timestampMs) {
      if (!landmarker) {
        return { landmarks: null, worldLandmarks: null, meanVisibility: 0, legVisibility: 0, framing: 'none' };
      }
      const ts = timestampMs > lastTimestampMs ? timestampMs : lastTimestampMs + 1;
      lastTimestampMs = ts;
      let res;
      try {
        res = landmarker.detectForVideo(canvas, ts);
      } catch {
        return { landmarks: null, worldLandmarks: null, meanVisibility: 0, legVisibility: 0, framing: 'none' };
      }
      const allNorm = res.landmarks ?? [];
      const allWorld = res.worldLandmarks ?? [];
      if (allNorm.length === 0 || allWorld.length === 0) {
        return { landmarks: null, worldLandmarks: null, meanVisibility: 0, legVisibility: 0, framing: 'none' };
      }
      const pickRes = selectMainFrontPose(allNorm, prevLockedCenter, null);
      prevLockedCenter = pickRes.center;
      const normLms = allNorm[pickRes.index];
      const worldLms = allWorld[pickRes.index];
      if (!normLms || !worldLms) {
        return { landmarks: null, worldLandmarks: null, meanVisibility: 0, legVisibility: 0, framing: 'none' };
      }
      const cls = classifyBodyFraming(normLms);
      let visSum = 0;
      for (const p of normLms) visSum += p.visibility ?? 0;
      return {
        landmarks: normLms,
        worldLandmarks: worldLms,
        meanVisibility: normLms.length > 0 ? visSum / normLms.length : 0,
        legVisibility: cls.legVisibility,
        framing: cls.framing,
      };
    },
    setTargetPoint(normX, normY) {
      pendingManualTarget = { x: clamp(normX, 0, 1), y: clamp(normY, 0, 1) };
    },
    resetTargetLock() {
      pendingManualTarget = null;
      prevLockedCenter = null;
      prevSmoothed.clear();
      neutralPelvisRef = null;
    },
    resetSmoothing() {
      prevSmoothed.clear();
      neutralPelvisRef = null;
    },
    close() {
      closed = true;
      try {
        landmarker?.close();
        secondaryPose?.close();
        handLandmarker?.close();
      } catch {
        // ignore close errors
      }
      landmarker = null;
      secondaryPose = null;
      handLandmarker = null;
    },
  };
}
