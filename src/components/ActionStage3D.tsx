import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  SplatClip,
  SplatClipLoader,
  SplatEngine,
  VSplatLoader,
  type Armature,
  type Pose,
  type SplatCharacter,
} from '@viggle/splat-engine-three';
import { PINOC_LEFT_FINGER_BONES, PINOC_RIGHT_FINGER_BONES } from '../lib/gripLibrary';
import type { BinaryAsset } from '../lib/stageAssetStore';
import {
  BODY_TRACKED_BONES,
  type BodyBoneEulerMap,
  type BodyBoneName,
  type CastHead,
} from '../types/kumsenye';
import type {
  ActionCameraId,
  ActionFrameEvaluation,
  FighterEvaluatedPose,
  FingerCurlState,
} from '../types/actionSequence';

export interface ActionStage3DHandle {
  captureThumbnail: () => string | null;
}

interface ActionStage3DProps {
  evaluation: ActionFrameEvaluation | null;
  cast: CastHead[];
  sharedVsplats: Record<string, BinaryAsset>;
  sharedIdle: BinaryAsset | null;
  cameraOverride: ActionCameraId | 'auto';
  freeOrbitLock?: boolean;
  showContactMarkers?: boolean;
  onDropFiles?: (files: File[]) => void;
}

const DEG_TO_RAD = Math.PI / 180;
const _e = new THREE.Euler(0, 0, 0, 'XYZ');
const _qDelta = new THREE.Quaternion();
const _qFinal = new THREE.Quaternion();
const _restQuatCache = new WeakMap<Armature, Map<string, THREE.Quaternion>>();

function getRestQuatMap(armature: Armature): Map<string, THREE.Quaternion> {
  const cached = _restQuatCache.get(armature);
  if (cached) return cached;
  const map = new Map<string, THREE.Quaternion>();
  const names = armature.rigBoneNames;
  const bindR = armature.skeleton?.bindR;
  if (bindR) {
    for (let i = 0; i < names.length; i += 1) {
      map.set(
        names[i],
        new THREE.Quaternion(bindR[i * 4], bindR[i * 4 + 1], bindR[i * 4 + 2], bindR[i * 4 + 3])
      );
    }
  }
  _restQuatCache.set(armature, map);
  return map;
}

function buildRestClip(armature: Armature): SplatClip {
  const skel = armature.skeleton;
  const n = skel.numBones;
  const data = new Float32Array(n * 16);
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i += 1) {
    pos.set(skel.bindT[i * 3], skel.bindT[i * 3 + 1], skel.bindT[i * 3 + 2]);
    quat.set(skel.bindR[i * 4], skel.bindR[i * 4 + 1], skel.bindR[i * 4 + 2], skel.bindR[i * 4 + 3]);
    m.compose(pos, quat, one);
    data.set(m.elements, i * 16);
  }
  const clip = new SplatClip(data, 1, n);
  clip.name = 'action-rest-hold';
  clip.translationMask = new Uint8Array(n);
  return clip;
}

function applyFighterPoseToSplatPose(
  pose: Pose,
  armature: Armature,
  fighterPose: FighterEvaluatedPose
): void {
  const rigNames = armature.rigBoneNames;
  const restMap = getRestQuatMap(armature);

  // 1. Apply 24 tracked body bones
  for (const boneName of BODY_TRACKED_BONES) {
    const deg = fighterPose.bodyPose[boneName];
    if (!deg) continue;
    const idx = rigNames.indexOf(boneName);
    const restQ = restMap.get(boneName);
    if (idx < 0 || !restQ || idx >= pose.rotations.length) continue;
    _e.set(deg[0] * DEG_TO_RAD, deg[1] * DEG_TO_RAD, deg[2] * DEG_TO_RAD, 'XYZ');
    _qDelta.setFromEuler(_e);
    _qFinal.copy(restQ).multiply(_qDelta).normalize();
    pose.rotations[idx].set(_qFinal.x, _qFinal.y, _qFinal.z, _qFinal.w);
  }

  // 2. Apply all 38 Pinoc finger bones from Grip Library / finger sliders
  for (const fname of [...PINOC_LEFT_FINGER_BONES, ...PINOC_RIGHT_FINGER_BONES]) {
    const deg = fighterPose.fingerBones[fname];
    if (!deg) continue;
    const idx = rigNames.indexOf(fname);
    const restQ = restMap.get(fname);
    if (idx < 0 || !restQ || idx >= pose.rotations.length) continue;
    _e.set(deg[0] * DEG_TO_RAD, deg[1] * DEG_TO_RAD, deg[2] * DEG_TO_RAD, 'XYZ');
    _qDelta.setFromEuler(_e);
    _qFinal.copy(restQ).multiply(_qDelta).normalize();
    pose.rotations[idx].set(_qFinal.x, _qFinal.y, _qFinal.z, _qFinal.w);
  }

  // 3. Root pelvis translation (__pelvisT + Rapier fall drop delta)
  if (fighterPose.pelvisT) {
    const pIdx = rigNames.indexOf('pelvis');
    if (pIdx >= 0 && pIdx < pose.positions.length) {
      pose.positions[pIdx].set(
        fighterPose.pelvisT[0],
        fighterPose.pelvisT[1],
        fighterPose.pelvisT[2]
      );
    }
  }
}

interface FingerRigHandles {
  root: THREE.Group;
  prox: THREE.Group;
  dist: THREE.Group;
  isThumb: boolean;
  splayWeight: number;
}

interface ArticulatedFighterRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  clavicleL: THREE.Group;
  upperarmL: THREE.Group;
  lowerarmL: THREE.Group;
  handL: THREE.Group;
  clavicleR: THREE.Group;
  upperarmR: THREE.Group;
  lowerarmR: THREE.Group;
  handR: THREE.Group;
  thighL: THREE.Group;
  calfL: THREE.Group;
  footL: THREE.Group;
  thighR: THREE.Group;
  calfR: THREE.Group;
  footR: THREE.Group;
  fingersL: FingerRigHandles[];
  fingersR: FingerRigHandles[];
  floorRing: THREE.Mesh;
}

function buildArticulatedMannequin(accentHex: string, bodyHex: string): ArticulatedFighterRig {
  const root = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyHex),
    roughness: 0.62,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.45,
    metalness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c89c80'),
    roughness: 0.55,
    metalness: 0.05,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d2026'),
    roughness: 0.5,
    metalness: 0.18,
  });

  // Floor marker ring
  const ringGeo = new THREE.RingGeometry(0.28, 0.34, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const floorRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.45 })
  );
  floorRing.position.y = 0.004;
  root.add(floorRing);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.99, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.18), suitMat);
  pelvis.add(pelvisMesh);

  // Torso & Chest
  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  pelvis.add(torso);

  const abdomenMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.22, 12), suitMat);
  abdomenMesh.position.y = 0.11;
  torso.add(abdomenMesh);

  const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.21), accentMat);
  chestMesh.position.y = 0.33;
  torso.add(chestMesh);

  // Head + Forward nose/brow bridge so facing direction is unmistakable
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0);
  torso.add(head);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.1, 10), skinMat);
  neckMesh.position.y = 0.03;
  head.add(neckMesh);

  const skullMesh = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), skinMat);
  skullMesh.scale.set(0.92, 1.12, 1.0);
  skullMesh.position.y = 0.17;
  head.add(skullMesh);

  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.045), gloveMat);
  visorMesh.position.set(0, 0.19, 0.095);
  head.add(visorMesh);

  const buildFinger = (
    x: number,
    y: number,
    z: number,
    len: number,
    isThumb: boolean,
    splayWeight: number,
    side: -1 | 1
  ): FingerRigHandles => {
    const fRoot = new THREE.Group();
    fRoot.position.set(x, y, z);
    if (isThumb) {
      fRoot.rotation.set(0, side * 0.4, side * -0.5);
    }
    const prox = new THREE.Group();
    fRoot.add(prox);
    const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.015, len * 0.55, 0.015), skinMat);
    pMesh.position.y = -len * 0.275;
    prox.add(pMesh);

    const dist = new THREE.Group();
    dist.position.y = -len * 0.55;
    prox.add(dist);
    const dMesh = new THREE.Mesh(new THREE.BoxGeometry(0.013, len * 0.48, 0.013), skinMat);
    dMesh.position.y = -len * 0.24;
    dist.add(dMesh);

    return { root: fRoot, prox, dist, isThumb, splayWeight };
  };

  const buildArm = (side: -1 | 1) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(side * 0.07, 0.42, 0);
    torso.add(clavicle);

    const upperarm = new THREE.Group();
    upperarm.position.set(side * 0.14, -0.02, 0);
    clavicle.add(upperarm);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), accentMat);
    upperarm.add(shoulderCap);
    const uaMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.28, 10), suitMat);
    uaMesh.position.y = -0.14;
    upperarm.add(uaMesh);

    const lowerarm = new THREE.Group();
    lowerarm.position.set(0, -0.28, 0);
    upperarm.add(lowerarm);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    lowerarm.add(elbowCap);
    const laMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.25, 10), skinMat);
    laMesh.position.y = -0.125;
    lowerarm.add(laMesh);

    const hand = new THREE.Group();
    hand.position.set(0, -0.255, 0);
    lowerarm.add(hand);

    const palmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.085, 0.078), skinMat);
    palmMesh.position.y = -0.042;
    hand.add(palmMesh);

    const fingers: FingerRigHandles[] = [
      buildFinger(0, -0.03, 0.044, 0.058, true, 1.2, side),
      buildFinger(0, -0.085, 0.03, 0.075, false, 1.0, side),
      buildFinger(0, -0.085, 0.01, 0.082, false, 0.2, side),
      buildFinger(0, -0.085, -0.01, 0.076, false, -0.6, side),
      buildFinger(0, -0.085, -0.03, 0.064, false, -1.1, side),
    ];
    for (const f of fingers) hand.add(f.root);

    return { clavicle, upperarm, lowerarm, hand, fingers };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  const buildLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.1, -0.05, 0);
    pelvis.add(thigh);

    const thighMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.43, 10), suitMat);
    thighMesh.position.y = -0.215;
    thigh.add(thighMesh);

    const calf = new THREE.Group();
    calf.position.set(0, -0.43, 0);
    thigh.add(calf);

    const calfMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.04, 0.42, 10), suitMat);
    calfMesh.position.y = -0.21;
    calf.add(calfMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -0.43, 0);
    calf.add(foot);

    const bootMesh = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.22), gloveMat);
    bootMesh.position.set(0, -0.035, 0.05);
    foot.add(bootMesh);

    return { thigh, calf, foot };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  return {
    root,
    pelvis,
    torso,
    head,
    clavicleL: armL.clavicle,
    upperarmL: armL.upperarm,
    lowerarmL: armL.lowerarm,
    handL: armL.hand,
    fingersL: armL.fingers,
    clavicleR: armR.clavicle,
    upperarmR: armR.upperarm,
    lowerarmR: armR.lowerarm,
    handR: armR.hand,
    fingersR: armR.fingers,
    thighL: legL.thigh,
    calfL: legL.calf,
    footL: legL.foot,
    thighR: legR.thigh,
    calfR: legR.calf,
    footR: legR.foot,
    floorRing,
  };
}

function setGroupEuler(g: THREE.Group, deg: [number, number, number] | undefined, fallback = [0, 0, 0]): void {
  const v = deg ?? fallback;
  g.rotation.set(v[0] * DEG_TO_RAD, v[1] * DEG_TO_RAD, v[2] * DEG_TO_RAD, 'XYZ');
}

function applyFingersToMannequin(
  handles: FingerRigHandles[],
  state: FingerCurlState,
  side: -1 | 1
): void {
  const curls = [state.thumbCurl, state.indexCurl, state.middleCurl, state.ringCurl, state.pinkyCurl];
  handles.forEach((f, idx) => {
    const c = curls[idx] ?? 0.2;
    if (f.isThumb) {
      f.prox.rotation.set(0, side * state.thumbOppose * 0.75, -side * c * 0.65);
      f.dist.rotation.set(0, 0, -side * c * 0.85);
    } else {
      const splay = state.spread * 0.22 * f.splayWeight;
      f.prox.rotation.set(splay, 0, -side * c * 1.15);
      f.dist.rotation.set(0, 0, -side * c * 1.35);
    }
  });
}

function updateArticulatedMannequin(rig: ArticulatedFighterRig, pose: FighterEvaluatedPose): void {
  const b: BodyBoneEulerMap = pose.bodyPose;

  rig.root.position.set(pose.worldPos[0], pose.worldPos[1], pose.worldPos[2]);
  rig.root.rotation.y = pose.worldYawDeg * DEG_TO_RAD;

  const pY = pose.pelvisT ? Math.max(0.14, pose.pelvisT[1]) : Math.max(0.14, 0.99 - pose.fallFloorYDeltaM);
  rig.pelvis.position.set(pose.pelvisT ? pose.pelvisT[0] * 0.35 : 0, pY, pose.pelvisT ? pose.pelvisT[2] * 0.35 : 0);

  setGroupEuler(rig.pelvis, b.pelvis);
  // Combine spine_02 + spine_04 into torso visual posture
  const s2 = b.spine_02 ?? [0, 0, 0];
  const s4 = b.spine_04 ?? [0, 0, 0];
  setGroupEuler(rig.torso, [(s2[0] + s4[0]) * 0.65, (s2[1] + s4[1]) * 0.65, (s2[2] + s4[2]) * 0.65]);
  setGroupEuler(rig.head, b.head);

  // Left arm (+X/+Y/+Z mapped cleanly so -pitch lifts arm forward, roll abducts)
  setGroupEuler(rig.clavicleL, b.clavicle_l);
  const uL = b.upperarm_l ?? [0, 0, 0];
  rig.upperarmL.rotation.set(uL[0] * DEG_TO_RAD, uL[1] * DEG_TO_RAD, uL[2] * DEG_TO_RAD, 'XYZ');
  const lL = b.lowerarm_l ?? [0, 0, 0];
  rig.lowerarmL.rotation.set(lL[0] * DEG_TO_RAD, lL[1] * DEG_TO_RAD, lL[2] * DEG_TO_RAD, 'XYZ');
  setGroupEuler(rig.handL, b.hand_l);

  // Right arm
  setGroupEuler(rig.clavicleR, b.clavicle_r);
  const uR = b.upperarm_r ?? [0, 0, 0];
  rig.upperarmR.rotation.set(uR[0] * DEG_TO_RAD, uR[1] * DEG_TO_RAD, uR[2] * DEG_TO_RAD, 'XYZ');
  const lR = b.lowerarm_r ?? [0, 0, 0];
  rig.lowerarmR.rotation.set(-lR[0] * DEG_TO_RAD, lR[1] * DEG_TO_RAD, lR[2] * DEG_TO_RAD, 'XYZ');
  setGroupEuler(rig.handR, b.hand_r);

  // Fingers
  applyFingersToMannequin(rig.fingersL, pose.gripLeft, -1);
  applyFingersToMannequin(rig.fingersR, pose.gripRight, 1);

  // Legs
  setGroupEuler(rig.thighL, b.thigh_l);
  setGroupEuler(rig.calfL, b.calf_l);
  setGroupEuler(rig.footL, b.foot_l);
  setGroupEuler(rig.thighR, b.thigh_r);
  const cR = b.calf_r ?? [0, 0, 0];
  rig.calfR.rotation.set(-cR[0] * DEG_TO_RAD, cR[1] * DEG_TO_RAD, cR[2] * DEG_TO_RAD, 'XYZ');
  setGroupEuler(rig.footR, b.foot_r);
}

function computeCameraTargetAndPos(
  camId: ActionCameraId,
  evaluation: ActionFrameEvaluation
): { pos: THREE.Vector3; target: THREE.Vector3; fov: number } {
  const list = Object.values(evaluation.fighters);
  const a = list[0];
  const b = list[1] ?? a;
  if (!a) {
    return {
      pos: new THREE.Vector3(0, 1.55, 3.8),
      target: new THREE.Vector3(0, 0.95, 0),
      fov: 40,
    };
  }

  const midX = (a.worldPos[0] + b.worldPos[0]) * 0.5;
  const midZ = (a.worldPos[2] + b.worldPos[2]) * 0.5;
  const span = Math.max(1.8, Math.hypot(a.worldPos[0] - b.worldPos[0], a.worldPos[2] - b.worldPos[2]));

  // Find fighter driving draw / strike / fall if applicable
  const activeWithBeat = list.find((f) => f.activeBeat?.camera === camId) ?? a;
  const opponent = list.find((f) => f.castId !== activeWithBeat.castId) ?? b;

  switch (camId) {
    case 'draw-cu': {
      const hip = activeWithBeat.jointWorldApprox.pelvis;
      const yawRad = activeWithBeat.worldYawDeg * DEG_TO_RAD;
      const sideSign = activeWithBeat.castId === a.castId ? 1 : -1;
      return {
        pos: new THREE.Vector3(
          hip[0] + Math.sin(yawRad) * 0.72 + Math.cos(yawRad) * 0.88 * sideSign,
          hip[1] + 0.22,
          hip[2] + Math.cos(yawRad) * 0.72 - Math.sin(yawRad) * 0.88 * sideSign
        ),
        target: new THREE.Vector3(hip[0], hip[1] + 0.1, hip[2]),
        fov: 32,
      };
    }
    case 'strike-ot': {
      const att = activeWithBeat.jointWorldApprox.head;
      const def = opponent.jointWorldApprox.torso;
      const dir = new THREE.Vector3(def[0] - att[0], 0, def[2] - att[2]).normalize();
      return {
        pos: new THREE.Vector3(att[0] - dir.x * 1.15 + dir.z * 0.55, att[1] + 0.22, att[2] - dir.z * 1.15 - dir.x * 0.55),
        target: new THREE.Vector3((att[0] + def[0]) * 0.5, def[1] + 0.12, (att[2] + def[2]) * 0.5),
        fov: 36,
      };
    }
    case 'reaction-cu': {
      const trg = activeWithBeat.jointWorldApprox.torso;
      return {
        pos: new THREE.Vector3(trg[0] + 0.35, trg[1] + 0.35, trg[2] + 1.35),
        target: new THREE.Vector3(trg[0], trg[1] + 0.18, trg[2]),
        fov: 30,
      };
    }
    case 'fall-low': {
      const fallPos = activeWithBeat.jointWorldApprox.pelvis;
      return {
        pos: new THREE.Vector3(fallPos[0] + 0.4, 0.32, fallPos[2] + 2.05),
        target: new THREE.Vector3(midX, 0.48, midZ),
        fov: 42,
      };
    }
    case 'two-shot-tight':
      return {
        pos: new THREE.Vector3(midX, 1.32, midZ + 2.45),
        target: new THREE.Vector3(midX, 1.05, midZ),
        fov: 36,
      };
    case 'master':
    default:
      return {
        pos: new THREE.Vector3(midX, 1.52, midZ + Math.max(3.55, span * 1.65)),
        target: new THREE.Vector3(midX, 0.96, midZ),
        fov: 40,
      };
  }
}

export const ActionStage3D = forwardRef<ActionStage3DHandle, ActionStage3DProps>(function ActionStage3D(
  {
    evaluation,
    cast,
    sharedVsplats,
    sharedIdle,
    cameraOverride,
    freeOrbitLock = false,
    showContactMarkers = true,
    onDropFiles,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const evalRef = useRef<ActionFrameEvaluation | null>(evaluation);
  evalRef.current = evaluation;

  const cameraOverrideRef = useRef(cameraOverride);
  cameraOverrideRef.current = cameraOverride;
  const freeOrbitLockRef = useRef(freeOrbitLock);
  freeOrbitLockRef.current = freeOrbitLock;
  const showContactMarkersRef = useRef(showContactMarkers);
  showContactMarkersRef.current = showContactMarkers;

  const [contextLost, setContextLost] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [splatCountLoaded, setSplatCountLoaded] = useState(0);

  const splatEngineRef = useRef<SplatEngine | null>(null);
  const splatCharsRef = useRef<Map<string, SplatCharacter>>(new Map());
  const mannequinsRef = useRef<Map<string, ArticulatedFighterRig>>(new Map());
  const contactHaloRef = useRef<THREE.Mesh | null>(null);
  const lastAppliedCameraRef = useRef<ActionCameraId | null>(null);

  useImperativeHandle(ref, () => ({
    captureThumbnail: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const cam = cameraRef.current;
      if (!renderer || !scene || !cam) return null;
      renderer.render(scene, cam);
      try {
        const src = renderer.domElement;
        const thumb = document.createElement('canvas');
        thumb.width = 160;
        thumb.height = 100;
        const ctx = thumb.getContext('2d');
        if (!ctx) return src.toDataURL('image/jpeg', 0.72);
        ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 160, 100);
        return thumb.toDataURL('image/jpeg', 0.75);
      } catch {
        return null;
      }
    },
  }));

  // 1. Initialize Three.js WebGL scene + OrbitControls + Studio lighting + SplatEngine
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 480);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0d10');
    scene.fog = new THREE.FogExp2('#0c0d10', 0.045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 480),
      0.08,
      80
    );
    camera.position.set(0, 1.52, 3.7);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.8;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    // Three-point studio lighting + floor stage
    const fillLight = new THREE.HemisphereLight('#bfd3eb', '#181a1f', 0.72);
    scene.add(fillLight);

    const keyLight = new THREE.DirectionalLight('#ffdfb8', 1.85);
    keyLight.position.set(3.2, 5.2, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7db0e8', 1.15);
    rimLight.position.set(-3.4, 3.8, -3.2);
    scene.add(rimLight);

    // Stage floor y = 0.00 (Rapier floor contract)
    const floorGeo = new THREE.CircleGeometry(7.5, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#13151a',
      roughness: 0.88,
      metalness: 0.05,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.002;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(10, 20, '#2a2f3a', '#1c2028');
    scene.add(grid);

    // Contact strike sphere marker
    const haloGeo = new THREE.SphereGeometry(0.11, 16, 12);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.82,
      wireframe: true,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.visible = false;
    scene.add(halo);
    contactHaloRef.current = halo;

    // Shared SplatEngine attached to this Three scene
    const splatEngine = new SplatEngine({ scene, camera });
    splatEngineRef.current = splatEngine;

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let raf = 0;

    const renderLoop = () => {
      const dt = Math.min(0.05, clock.getDelta());
      const curEval = evalRef.current;

      if (curEval) {
        const fighterIds = Object.keys(curEval.fighters);
        // Ensure mannequin fallback rigs exist for any fighter without loaded .vsplat
        for (let i = 0; i < fighterIds.length; i += 1) {
          const fId = fighterIds[i];
          const fPose = curEval.fighters[fId];
          const hasSplat = splatCharsRef.current.has(fId);

          let mRig = mannequinsRef.current.get(fId);
          if (!mRig) {
            const accent =
              fId === 'lotty'
                ? '#e09f3e'
                : fId === 'bradley'
                  ? '#5ea3d9'
                  : i === 0
                    ? '#e09f3e'
                    : '#5ea3d9';
            const body = i === 0 ? '#2a2d36' : '#242934';
            mRig = buildArticulatedMannequin(accent, body);
            mannequinsRef.current.set(fId, mRig);
            scene.add(mRig.root);
          }

          mRig.root.visible = !hasSplat;
          if (!hasSplat) {
            updateArticulatedMannequin(mRig, fPose);
          }

          const sChar = splatCharsRef.current.get(fId);
          if (sChar) {
            sChar.position.set(fPose.worldPos[0], fPose.worldPos[1], fPose.worldPos[2]);
            sChar.rotation.set(0, fPose.worldYawDeg * DEG_TO_RAD, 0);
          }
        }

        // Contact flash marker on active strike beat mid-swing
        if (halo) {
          const strikingFighter = Object.values(curEval.fighters).find(
            (f) => f.activeBeat && (f.activeBeat.kind === 'strike' || f.activeBeat.kind === 'throw')
          );
          if (strikingFighter && showContactMarkersRef.current) {
            const hand =
              strikingFighter.activeBeat?.handedness === 'left'
                ? strikingFighter.jointWorldApprox.handL
                : strikingFighter.jointWorldApprox.handR;
            halo.position.set(hand[0], hand[1], hand[2]);
            halo.visible = true;
          } else {
            halo.visible = false;
          }
        }

        // Camera grammar evaluation (cuts on camera ID transitions unless user holds orbit)
        if (!freeOrbitLockRef.current) {
          const desiredCam =
            cameraOverrideRef.current === 'auto' ? curEval.activeCamera : cameraOverrideRef.current;
          if (lastAppliedCameraRef.current !== desiredCam) {
            const { pos, target, fov } = computeCameraTargetAndPos(desiredCam, curEval);
            camera.position.copy(pos);
            controls.target.copy(target);
            camera.fov = fov;
            camera.updateProjectionMatrix();
            lastAppliedCameraRef.current = desiredCam;
          }
        }
      }

      controls.update();
      splatEngine.update(dt, camera);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderLoop);
    };
    raf = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      for (const ch of splatCharsRef.current.values()) {
        try {
          ch.dispose();
        } catch {
          // ignore
        }
      }
      splatCharsRef.current.clear();
      splatEngine.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [cast]);

  // 2. Mount/sync .vsplat SplatCharacters dynamically when sharedVsplats + sharedIdle are available
  const fighterSignature = evaluation ? Object.keys(evaluation.fighters).sort().join(',') : '';
  useEffect(() => {
    const engine = splatEngineRef.current;
    const scene = sceneRef.current;
    if (!engine || !scene || !fighterSignature) return;
    let cancelled = false;

    const loadAllFighters = async () => {
      const fighterIds = fighterSignature.split(',').filter(Boolean);
      const idleBuf = sharedIdle?.buffer;
      let loadedIdleClip: SplatClip | null = null;
      if (idleBuf) {
        try {
          const clipLoader = new SplatClipLoader().setEngine(engine);
          loadedIdleClip = await clipLoader.parseAsync(idleBuf.slice(0), sharedIdle?.name ?? 'standing-idle.glb');
        } catch {
          loadedIdleClip = null;
        }
      }

      const charLoader = new VSplatLoader().setEngine(engine);
      for (const fId of fighterIds) {
        if (cancelled) return;
        const asset = sharedVsplats[fId];
        const existing = splatCharsRef.current.get(fId);
        if (!asset) {
          if (existing) {
            scene.remove(existing);
            existing.dispose();
            splatCharsRef.current.delete(fId);
          }
          continue;
        }
        if (existing) continue;

        try {
          const ch = await charLoader.parseAsync(asset.buffer.slice(0), asset.name);
          if (cancelled) {
            ch.dispose();
            return;
          }
          scene.add(ch);
          const clipToPlay = loadedIdleClip ?? buildRestClip(ch.armature);
          ch.play(clipToPlay, { loop: true });
          ch.armature.poseModifier = (pose: Pose, armature: Armature) => {
            const latest = evalRef.current?.fighters[fId];
            if (!latest) return;
            applyFighterPoseToSplatPose(pose, armature, latest);
          };
          splatCharsRef.current.set(fId, ch);
        } catch {
          // Fallback mannequin remains visible cleanly if a .vsplat fails
        }
      }
      if (!cancelled) {
        setSplatCountLoaded(splatCharsRef.current.size);
      }
    };

    void loadAllFighters();
    return () => {
      cancelled = true;
    };
  }, [fighterSignature, sharedVsplats, sharedIdle]);

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!onDropFiles) return;
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) onDropFiles(files);
      }}
      className="relative h-full w-full overflow-hidden rounded-lg bg-[#0c0d10]"
    >
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 text-xs text-[#f08080]">
          WebGL context lost — waiting to restore…
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#e09f3e]/15 text-xs font-medium text-[#f3cb89]">
          Drop .vsplat / standing-idle.glb files to upgrade fighters from mannequin to Pinoc splats
        </div>
      )}

      {/* Subtle semantic DOM stage readout */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 rounded bg-black/55 px-2.5 py-1 backdrop-blur-sm border border-white/10 font-mono-tabular text-[10px] text-[#cfd4dc]">
        <span>
          {cameraOverride === 'auto'
            ? `CAM: ${evaluation?.activeCamera ?? 'master'}`
            : `CAM LOCK: ${cameraOverride}`}
        </span>
        <span className="text-[#5e6572]">·</span>
        <span className="text-[#8d94a0]">
          {splatCountLoaded > 0
            ? `${splatCountLoaded} .vsplat live`
            : '3D articulated rigs + 5-finger hands (drop .vsplat to bind splats)'}
        </span>
      </div>
    </div>
  );
});
