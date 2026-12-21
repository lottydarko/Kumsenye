import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Quat,
  SplatClip,
  SplatClipLoader,
  SplatEngine,
  SplatQuality,
  VSplatLoader,
  type Armature,
  type Pose,
  type SplatCharacter,
} from '@viggle/splat-engine-three';
import { AlertTriangle, FileBox, Film, Upload } from 'lucide-react';
import {
  BODY_TRACKED_BONES,
  DRIVER_GAIN,
  JAW_HARD_CAP_DEG,
  JAW_WORKING_MAX_DEG,
} from '../types/kumsenye';
import type {
  BodyBoneEulerMap,
  BodyBoneName,
  CastHead,
  FaceFrame,
} from '../types/kumsenye';
import { buildRigRestSnapshot, type RigRestSnapshot } from '../lib/poseTracker';
import {
  DEFAULT_LIGHTING_CONFIG,
  type LightAngleConfig,
  type LightingRigConfig,
} from './LightingControlPanel';
import {
  CANON_LOTTY_SEAT_Z_MM,
  freezeLottyCanonTeeth,
  getCastOralProfile,
  loadOralRig,
  ORAL_RIG_EVENT,
  ORAL_RIG_STORAGE_KEY,
  saveCastContainmentVerdict,
  type CastContainmentVerdict,
  type OralRigConfig,
} from '../types/oralRig';
import {
  buildAnatomicalFaceBasis,
  buildOralRigHandle,
  measureUpperIncisorFrontZMm,
  modulateTongueForExpression,
  verifyOralThreeAngleContainment,
  type OralRigHandle,
} from '../lib/oralGeometry';

export type StageCameraMode = 'body' | 'face';
export type EyeMode = 'original' | '3d-eye' | 'locked';

export interface MuscleMapConfig {
  eyeYawGain: number;
  eyePitchGain: number;
  blinkGain: number;
  lowerLidGain: number;
  invertEyeX: boolean;
  invertEyeY: boolean;
  invertBlink: boolean;
  eyeAxisMode: 'yz' | 'xz' | 'yx';
  lidAxisMode: 'z' | 'x' | 'y';
  eyeMode: EyeMode;
  eyeDomeScale: number;
  eyeOffsetY: number;
  eyeOffsetZ: number;
  eyeSkinHex: string;
}

export const DEFAULT_MUSCLE_MAP: MuscleMapConfig = {
  eyeYawGain: 1.0,
  eyePitchGain: 1.0,
  blinkGain: 1.0,
  lowerLidGain: 1.0,
  invertEyeX: false,
  invertEyeY: false,
  invertBlink: false,
  eyeAxisMode: 'yz',
  lidAxisMode: 'z',
  eyeMode: 'original',
  eyeDomeScale: 1.0,
  eyeOffsetY: 0,
  eyeOffsetZ: 0.4,
  eyeSkinHex: '#8d644d',
};

export interface VSplatAssetReport {
  loaded: boolean;
  sourceLabel: string | null;
  totalBones: number;
  facialBones: number;
  facialBoneNames: string[];
  matchedDriverBones: number;
  missingDriverBones: string[];
  idleLoaded: boolean;
  idleLabel: string | null;
  idleFrames: number;
  idleBones: number;
  idleChannels: number;
  error: string | null;
}

export interface RigCheckBoneResult {
  bone: BodyBoneName;
  mapped: boolean;
  displacementM: number;
  moved: boolean;
}

export interface RigCheckVerdict {
  castId: string;
  castName: string;
  status: 'ok' | 'fail' | 'not-loaded';
  totalRigBones: number;
  matchedContractBones: number;
  contractTotal: number;
  unmappedBones: BodyBoneName[];
  unmovedBones: BodyBoneName[];
  measuredHandLM: number;
  measuredHandRM: number;
  measuredFootLM: number;
  maxDisplacementM: number;
  summary: string;
  details: RigCheckBoneResult[];
  checkedAt: number;
}

export const EMPTY_VSPLAT_REPORT: VSplatAssetReport = {
  loaded: false,
  sourceLabel: null,
  totalBones: 0,
  facialBones: 0,
  facialBoneNames: [],
  matchedDriverBones: 0,
  missingDriverBones: [],
  idleLoaded: false,
  idleLabel: null,
  idleFrames: 0,
  idleBones: 0,
  idleChannels: 0,
  error: null,
};

interface ResolvedDriverIndices {
  jaw: number;
  lowerLipRot: number;
  cornerL: number;
  cornerR: number;
  browsInMid: number[];
  browsOut: number[];
  eyelidLA: number;
  eyelidRA: number;
  eyelidLB: number;
  eyelidRB: number;
  // Optional composite smile / lip contortion bones (resolved if present in rigBoneNames, never warned if absent)
  lipUpper: number;
  lipLower: number;
  lipUpperOuterL: number;
  lipUpperOuterR: number;
  lipLowerOuterL: number;
  lipLowerOuterR: number;
  cheekLift: number[];
  // Full facial muscle & eye tracking bone groups (parent-aware, resolved strictly via rigBoneNames)
  eyeL: number;
  eyeR: number;
  eyeGroupL: number[]; // top-most non-descendant eye/parallel/pupil bones (never double-rotated)
  eyeGroupR: number[];
  eyelidUpperRootsL: number[]; // top-most non-descendant upper lid/lash bones
  eyelidUpperRootsR: number[];
  eyelidLowerL: number[];
  eyelidLowerR: number[];
  browsInMidL: number[];
  browsInMidR: number[];
  browsOutL: number;
  browsOutR: number;
  cheekLiftL: number[];
  cheekLiftR: number[];
  cheekPuffL: number[];
  cheekPuffR: number[];
  noseMuscles: number[];
  chin: number;
  matchedCount: number;
  missingNames: string[];
  facialBoneNames: string[];
}

const REQUIRED_BONES = [
  'FACIAL_C_Jaw',
  'FACIAL_C_LowerLipRotation',
  'FACIAL_L_LipCorner',
  'FACIAL_R_LipCorner',
  'FACIAL_L_ForeheadIn',
  'FACIAL_L_ForeheadMid',
  'FACIAL_L_ForeheadOut',
  'FACIAL_R_ForeheadIn',
  'FACIAL_R_ForeheadMid',
  'FACIAL_R_ForeheadOut',
  'FACIAL_L_EyelidUpperA',
  'FACIAL_R_EyelidUpperA',
  'FACIAL_L_EyelidUpperB',
  'FACIAL_R_EyelidUpperB',
] as const;

/**
 * Resolves all facial driver indices strictly from armature.rigBoneNames (never boneNames),
 * using armature.skeleton.parents dynamically so child bones are NEVER double-rotated
 * and sibling eye/pupil/lid bones move strictly together.
 */
function resolveFacialDriverIndices(armature: Armature): ResolvedDriverIndices {
  const names = armature.rigBoneNames;
  const idx = (name: string) => names.indexOf(name);
  const parents = armature.skeleton?.parents;

  const isDescendant = (childIdx: number, ancestorIdx: number): boolean => {
    if (!parents || childIdx < 0 || ancestorIdx < 0 || childIdx === ancestorIdx) return false;
    let cur = parents[childIdx];
    let guard = 0;
    while (cur >= 0 && cur < parents.length && guard < 128) {
      if (cur === ancestorIdx) return true;
      cur = parents[cur];
      guard += 1;
    }
    return false;
  };

  /** Keeps only the top-most bones in a candidate list (drops any bone descended from another in the list). */
  const keepRoots = (candidates: number[]): number[] => {
    const unique = Array.from(new Set(candidates.filter((i) => i >= 0)));
    return unique.filter((c) => !unique.some((other) => other !== c && isDescendant(c, other)));
  };

  const jaw = idx('FACIAL_C_Jaw');
  const lowerLipRot = idx('FACIAL_C_LowerLipRotation');
  const cornerL = idx('FACIAL_L_LipCorner');
  const cornerR = idx('FACIAL_R_LipCorner');
  const bLIn = idx('FACIAL_L_ForeheadIn');
  const bLMid = idx('FACIAL_L_ForeheadMid');
  const bLOut = idx('FACIAL_L_ForeheadOut');
  const bRIn = idx('FACIAL_R_ForeheadIn');
  const bRMid = idx('FACIAL_R_ForeheadMid');
  const bROut = idx('FACIAL_R_ForeheadOut');
  const eyelidLA = idx('FACIAL_L_EyelidUpperA');
  const eyelidRA = idx('FACIAL_R_EyelidUpperA');
  const eyelidLB = idx('FACIAL_L_EyelidUpperB');
  const eyelidRB = idx('FACIAL_R_EyelidUpperB');

  const lipUpper = idx('FACIAL_C_LipUpper');
  const lipLower = idx('FACIAL_C_LipLower');
  const lipUpperOuterL = idx('FACIAL_L_LipUpperOuter');
  const lipUpperOuterR = idx('FACIAL_R_LipUpperOuter');
  const lipLowerOuterL = idx('FACIAL_L_LipLowerOuter');
  const lipLowerOuterR = idx('FACIAL_R_LipLowerOuter');

  const cheekNamesL = [
    'FACIAL_L_CheekOuter',
    'FACIAL_L_CheekInner',
    'FACIAL_L_CheekLower',
    'FACIAL_L_NasolabialBulge',
    'FACIAL_L_LipCornerPuller',
  ];
  const cheekNamesR = [
    'FACIAL_R_CheekOuter',
    'FACIAL_R_CheekInner',
    'FACIAL_R_CheekLower',
    'FACIAL_R_NasolabialBulge',
    'FACIAL_R_LipCornerPuller',
  ];
  const cheekLiftL = cheekNamesL.map(idx).filter((i) => i >= 0);
  const cheekLiftR = cheekNamesR.map(idx).filter((i) => i >= 0);
  const cheekLift = [...cheekLiftL, ...cheekLiftR];
  const cheekPuffL = ['FACIAL_L_CheekOuter', 'FACIAL_L_CheekLower'].map(idx).filter((i) => i >= 0);
  const cheekPuffR = ['FACIAL_R_CheekOuter', 'FACIAL_R_CheekLower'].map(idx).filter((i) => i >= 0);

  const eyeL = idx('FACIAL_L_Eye');
  const eyeR = idx('FACIAL_R_Eye');
  const eyeGroupL = keepRoots([
    eyeL,
    idx('FACIAL_L_EyeParallel'),
    idx('FACIAL_L_Pupil'),
  ]);
  const eyeGroupR = keepRoots([
    eyeR,
    idx('FACIAL_R_EyeParallel'),
    idx('FACIAL_R_Pupil'),
  ]);

  const eyelidUpperRootsL = keepRoots([
    eyelidLA,
    eyelidLB,
    idx('FACIAL_L_EyelidUpper'),
    idx('FACIAL_L_EyelidUpperA1'),
    idx('FACIAL_L_EyelidUpperA2'),
    idx('FACIAL_L_EyelidUpperA3'),
    idx('FACIAL_L_EyelidUpperB1'),
    idx('FACIAL_L_EyelidUpperB2'),
    idx('FACIAL_L_EyelidUpperB3'),
    idx('FACIAL_L_EyelashesUpperA1'),
    idx('FACIAL_L_EyelashesUpperA2'),
    idx('FACIAL_L_EyelashesUpperA3'),
  ]);
  const eyelidUpperRootsR = keepRoots([
    eyelidRA,
    eyelidRB,
    idx('FACIAL_R_EyelidUpper'),
    idx('FACIAL_R_EyelidUpperA1'),
    idx('FACIAL_R_EyelidUpperA2'),
    idx('FACIAL_R_EyelidUpperA3'),
    idx('FACIAL_R_EyelidUpperB1'),
    idx('FACIAL_R_EyelidUpperB2'),
    idx('FACIAL_R_EyelidUpperB3'),
    idx('FACIAL_R_EyelashesUpperA1'),
    idx('FACIAL_R_EyelashesUpperA2'),
    idx('FACIAL_R_EyelashesUpperA3'),
  ]);
  const eyelidLowerL = keepRoots([
    idx('FACIAL_L_EyelidLowerA'),
    idx('FACIAL_L_EyelidLowerB'),
    idx('FACIAL_L_EyelidLower'),
    idx('FACIAL_L_EyelidLowerA1'),
    idx('FACIAL_L_EyelidLowerA2'),
    idx('FACIAL_L_EyelidLowerA3'),
  ]);
  const eyelidLowerR = keepRoots([
    idx('FACIAL_R_EyelidLowerA'),
    idx('FACIAL_R_EyelidLowerB'),
    idx('FACIAL_R_EyelidLower'),
    idx('FACIAL_R_EyelidLowerA1'),
    idx('FACIAL_R_EyelidLowerA2'),
    idx('FACIAL_R_EyelidLowerA3'),
  ]);
  const noseMuscles = [
    'FACIAL_L_Nostril',
    'FACIAL_R_Nostril',
    'FACIAL_L_NoseWrinkler',
    'FACIAL_R_NoseWrinkler',
    'FACIAL_C_Nose',
  ]
    .map(idx)
    .filter((i) => i >= 0);
  const chin = idx('FACIAL_C_Chin');

  const missingNames = REQUIRED_BONES.filter((n) => idx(n) < 0);
  const facialBoneNames = names.filter((n) => n.startsWith('FACIAL_'));

  return {
    jaw,
    lowerLipRot,
    cornerL,
    cornerR,
    browsInMid: [bLIn, bLMid, bRIn, bRMid].filter((i) => i >= 0),
    browsOut: [bLOut, bROut].filter((i) => i >= 0),
    eyelidLA,
    eyelidRA,
    eyelidLB,
    eyelidRB,
    lipUpper,
    lipLower,
    lipUpperOuterL,
    lipUpperOuterR,
    lipLowerOuterL,
    lipLowerOuterR,
    cheekLift,
    eyeL,
    eyeR,
    eyeGroupL,
    eyeGroupR,
    eyelidUpperRootsL,
    eyelidUpperRootsR,
    eyelidLowerL,
    eyelidLowerR,
    browsInMidL: [bLIn, bLMid].filter((i) => i >= 0),
    browsInMidR: [bRIn, bRMid].filter((i) => i >= 0),
    browsOutL: bLOut,
    browsOutR: bROut,
    cheekLiftL,
    cheekLiftR,
    cheekPuffL,
    cheekPuffR,
    noseMuscles,
    chin,
    matchedCount: REQUIRED_BONES.length - missingNames.length,
    missingNames,
    facialBoneNames,
  };
}

// Reusable scratch math helpers (zero per-frame allocations inside poseModifier or animate)
const _qJaw = new Quat();
const _qBlink = new Quat();
const _qEye = new Quat();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vCL = new THREE.Vector3();
const _vCR = new THREE.Vector3();
const _vUC = new THREE.Vector3();
const _vLC = new THREE.Vector3();
const _vUL = new THREE.Vector3();
const _vUR = new THREE.Vector3();
const _vLL = new THREE.Vector3();
const _vLR = new THREE.Vector3();
const _vAxisR = new THREE.Vector3();
const _vAxisU = new THREE.Vector3();
const _vAxisF = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vPt = new THREE.Vector3();
const _vPt2 = new THREE.Vector3();
const _vHeadTop = new THREE.Vector3();
const _vHeadBot = new THREE.Vector3();
const _mOral = new THREE.Matrix4();
const _mEye = new THREE.Matrix4();
const _mHeadNow = new THREE.Matrix4();
const _mHeadInv = new THREE.Matrix4();
const _mCharInv = new THREE.Matrix4();
const _mOralWorld = new THREE.Matrix4();
const _mOralInChar = new THREE.Matrix4();
const _mUserOffset = new THREE.Matrix4();
const _qOralRot = new THREE.Quaternion();
const _qOralPitch = new THREE.Quaternion();
const _vEulerX = new THREE.Vector3(1, 0, 0);
const _vOralPos = new THREE.Vector3();
const _vOralScale = new THREE.Vector3();
const _vUserPos = new THREE.Vector3();
const _vUserScale = new THREE.Vector3();
const _vLightFwd = new THREE.Vector3();
const _vLightRight = new THREE.Vector3();
const _vLightTarget = new THREE.Vector3();

/** Real anatomical mouth & facial bone-mesh edge pairs filtered dynamically by rigBoneNames */
const RIG_BONE_MESH_EDGES: readonly (readonly [string, string])[] = [
  // Primary jaw & lip-parity hinge
  ['FACIAL_C_Jaw', 'FACIAL_C_LowerLipRotation'],
  ['FACIAL_C_LowerLipRotation', 'FACIAL_C_LipLower'],
  ['FACIAL_C_Jaw', 'FACIAL_C_Chin'],
  ['FACIAL_C_LipLower', 'FACIAL_C_Chin'],
  // Outer vermilion lip loop
  ['FACIAL_L_LipCorner', 'FACIAL_L_LipUpperOuter'],
  ['FACIAL_L_LipUpperOuter', 'FACIAL_C_LipUpper'],
  ['FACIAL_C_LipUpper', 'FACIAL_R_LipUpperOuter'],
  ['FACIAL_R_LipUpperOuter', 'FACIAL_R_LipCorner'],
  ['FACIAL_R_LipCorner', 'FACIAL_R_LipLowerOuter'],
  ['FACIAL_R_LipLowerOuter', 'FACIAL_C_LipLower'],
  ['FACIAL_C_LipLower', 'FACIAL_L_LipLowerOuter'],
  ['FACIAL_L_LipLowerOuter', 'FACIAL_L_LipCorner'],
  // Direct fallback lip loop when outer bones are absent
  ['FACIAL_L_LipCorner', 'FACIAL_C_LipUpper'],
  ['FACIAL_C_LipUpper', 'FACIAL_R_LipCorner'],
  ['FACIAL_R_LipCorner', 'FACIAL_C_LipLower'],
  ['FACIAL_C_LipLower', 'FACIAL_L_LipCorner'],
  // Mandibular jaw strut & corner suspension
  ['FACIAL_C_Jaw', 'FACIAL_L_LipCorner'],
  ['FACIAL_C_Jaw', 'FACIAL_R_LipCorner'],
  ['FACIAL_C_Jaw', 'FACIAL_L_Jawline'],
  ['FACIAL_C_Jaw', 'FACIAL_R_Jawline'],
  ['FACIAL_L_LipCorner', 'FACIAL_L_LipCornerPuller'],
  ['FACIAL_R_LipCorner', 'FACIAL_R_LipCornerPuller'],
  ['FACIAL_L_LipCorner', 'FACIAL_L_CheekOuter'],
  ['FACIAL_R_LipCorner', 'FACIAL_R_CheekOuter'],
  ['FACIAL_L_LipCorner', 'FACIAL_L_CheekLower'],
  ['FACIAL_R_LipCorner', 'FACIAL_R_CheekLower'],
  ['FACIAL_L_LipUpperOuter', 'FACIAL_L_NasolabialBulge'],
  ['FACIAL_R_LipUpperOuter', 'FACIAL_R_NasolabialBulge'],
  ['FACIAL_L_NasolabialBulge', 'FACIAL_L_CheekInner'],
  ['FACIAL_R_NasolabialBulge', 'FACIAL_R_CheekInner'],
  // Upper facial brow ridge reference arch
  ['FACIAL_L_ForeheadOut', 'FACIAL_L_ForeheadMid'],
  ['FACIAL_L_ForeheadMid', 'FACIAL_L_ForeheadIn'],
  ['FACIAL_L_ForeheadIn', 'FACIAL_R_ForeheadIn'],
  ['FACIAL_R_ForeheadIn', 'FACIAL_R_ForeheadMid'],
  ['FACIAL_R_ForeheadMid', 'FACIAL_R_ForeheadOut'],
  // Orbital eye muscle rings & lid suspension
  ['FACIAL_L_EyelidUpperA', 'FACIAL_L_EyelidUpperB'],
  ['FACIAL_R_EyelidUpperA', 'FACIAL_R_EyelidUpperB'],
  ['FACIAL_L_EyelidLowerA', 'FACIAL_L_EyelidLowerB'],
  ['FACIAL_R_EyelidLowerA', 'FACIAL_R_EyelidLowerB'],
  ['FACIAL_L_Eye', 'FACIAL_L_EyelidUpperA'],
  ['FACIAL_R_Eye', 'FACIAL_R_EyelidUpperA'],
  ['FACIAL_L_EyelidLowerA', 'FACIAL_L_CheekInner'],
  ['FACIAL_R_EyelidLowerA', 'FACIAL_R_CheekInner'],
  // Nasal bridge & levator labii muscle struts
  ['FACIAL_C_Nose', 'FACIAL_L_Nostril'],
  ['FACIAL_C_Nose', 'FACIAL_R_Nostril'],
  ['FACIAL_L_Nostril', 'FACIAL_L_NasolabialBulge'],
  ['FACIAL_R_Nostril', 'FACIAL_R_NasolabialBulge'],
  ['FACIAL_L_NoseWrinkler', 'FACIAL_L_ForeheadIn'],
  ['FACIAL_R_NoseWrinkler', 'FACIAL_R_ForeheadIn'],
];

const LIP_RIBBON_COLS = 16; // 17 vertices across upper & lower Catmull-Rom lip splines
const LIP_RIBBON_ROWS = 2; // inner edge + outer vermilion border

function buildLipMeshIndices(): Uint16Array {
  const idx: number[] = [];
  const stride = LIP_RIBBON_COLS + 1;
  // Upper ribbon: vertices [0 .. stride-1] (outer) and [stride .. 2*stride-1] (inner)
  for (let c = 0; c < LIP_RIBBON_COLS; c += 1) {
    const o0 = c;
    const o1 = c + 1;
    const i0 = stride + c;
    const i1 = stride + c + 1;
    idx.push(o0, o1, i1, o0, i1, i0);
  }
  // Lower ribbon: vertices [2*stride .. 3*stride-1] (inner) and [3*stride .. 4*stride-1] (outer)
  const base = stride * LIP_RIBBON_ROWS;
  for (let c = 0; c < LIP_RIBBON_COLS; c += 1) {
    const i0 = base + c;
    const i1 = base + c + 1;
    const o0 = base + stride + c;
    const o1 = base + stride + c + 1;
    idx.push(i0, i1, o1, i0, o1, o0);
  }
  return new Uint16Array(idx);
}

function buildLipWireIndices(): Uint16Array {
  const idx: number[] = [];
  const stride = LIP_RIBBON_COLS + 1;
  const pushStrip = (r0: number, r1: number) => {
    for (let c = 0; c < LIP_RIBBON_COLS; c += 1) {
      idx.push(r0 + c, r0 + c + 1);
      idx.push(r1 + c, r1 + c + 1);
      idx.push(r0 + c, r1 + c);
      if (c === LIP_RIBBON_COLS - 1) idx.push(r0 + c + 1, r1 + c + 1);
    }
  };
  pushStrip(0, stride);
  pushStrip(stride * 2, stride * 3);
  return new Uint16Array(idx);
}

/**
 * Zero-allocation 5-point Catmull-Rom spline evaluator across
 * [p0=cornerL, p1=outerL, p2=center, p3=outerR, p4=cornerR].
 */
function evalCatmullRom5(
  t: number,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  p4: THREE.Vector3,
  out: THREE.Vector3
): THREE.Vector3 {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * 4;
  const seg = Math.min(3, Math.floor(scaled));
  const u = scaled - seg;
  const u2 = u * u;
  const u3 = u2 * u;

  let a: THREE.Vector3;
  let b: THREE.Vector3;
  let c: THREE.Vector3;
  let d: THREE.Vector3;
  if (seg === 0) {
    a = p0; b = p0; c = p1; d = p2;
  } else if (seg === 1) {
    a = p0; b = p1; c = p2; d = p3;
  } else if (seg === 2) {
    a = p1; b = p2; c = p3; d = p4;
  } else {
    a = p2; b = p3; c = p4; d = p4;
  }

  out.set(
    0.5 * ((2 * b.x) + (-a.x + c.x) * u + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * u2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * u3),
    0.5 * ((2 * b.y) + (-a.y + c.y) * u + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * u2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * u3),
    0.5 * ((2 * b.z) + (-a.z + c.z) * u + (2 * a.z - 5 * b.z + 4 * c.z - d.z) * u2 + (-a.z + 3 * b.z - 3 * c.z + d.z) * u3)
  );
  return out;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Exact Kumsenye facial driving contract applied via armature.poseModifier ONLY:
 * - Jaw pair (FACIAL_C_Jaw + FACIAL_C_LowerLipRotation): identical local Z rotation,
 *   -(jawOpen * 12° * gain) hard-capped at -15° (gain defaults to 2.0)
 * - Lip corners (FACIAL_L/R_LipCorner): ∓7 mm full scale
 * - Brows (ForeheadIn/Mid/Out): local -X, 8 mm full scale (0.72 outer arch falloff)
 * - Blink (FACIAL_L/R_EyelidUpperA/B): wired on local Z from rigBoneNames
 */
function applyKumsenyeFacePose(
  pose: Pose,
  indices: ResolvedDriverIndices,
  sample: FaceFrame,
  gain: number,
  unitScale: number,
  extras?: {
    blinkLeft?: number;
    blinkRight?: number;
    pucker?: number;
    browDown?: number;
    eyeWide?: number;
    smile?: number;
    cheekRaise?: number;
    lipLiftLeft?: number;
    lipLiftRight?: number;
    lipTwist?: number;
    lipProtrusion?: number;
    upperBow?: number;
    lipOffsetY?: number;
    lipOffsetZ?: number;
    gazeX?: number;
    gazeY?: number;
    browRaiseLeft?: number;
    browRaiseRight?: number;
    cheekSquintLeft?: number;
    cheekSquintRight?: number;
    noseSneer?: number;
    jawShift?: number;
    mouthFunnel?: number;
    mouthPress?: number;
    mouthRoll?: number;
    mouthRollUpper?: number;
    mouthRollLower?: number;
    mouthShrugUpper?: number;
    mouthShrugLower?: number;
    mouthUpperUp?: number;
    mouthLowerDown?: number;
    mouthStretchLeft?: number;
    mouthStretchRight?: number;
    tongueOut?: number;
    cheekPuff?: number;
    jawForward?: number;
    muscleMap?: MuscleMapConfig;
  }
): void {
  const jawOpen = Math.max(0, Number.isFinite(sample.jawOpen) ? sample.jawOpen : 0);
  const mouthWide = clamp(Number.isFinite(sample.mouthWide) ? sample.mouthWide : 0, 0, 1);
  const browRaise = clamp(Number.isFinite(sample.browRaise) ? sample.browRaise : 0, 0, 1);
  const blinkL = clamp(
    Number.isFinite(extras?.blinkLeft) ? (extras!.blinkLeft as number) : sample.blink,
    0,
    1
  );
  const blinkR = clamp(
    Number.isFinite(extras?.blinkRight) ? (extras!.blinkRight as number) : sample.blink,
    0,
    1
  );
  const pucker = clamp(extras?.pucker ?? 0, 0, 1);
  const browDown = clamp(extras?.browDown ?? 0, 0, 1);
  const eyeWide = clamp(extras?.eyeWide ?? 0, 0, 1);
  const smile = clamp(extras?.smile ?? mouthWide, 0, 1);
  const cheekRaise = clamp(extras?.cheekRaise ?? smile * 0.65, 0, 1);
  const liftL = clamp(extras?.lipLiftLeft ?? smile, -1, 1);
  const liftR = clamp(extras?.lipLiftRight ?? smile, -1, 1);
  const lipTwist = clamp(extras?.lipTwist ?? 0, -1, 1);
  const lipProtrusion = clamp(extras?.lipProtrusion ?? pucker * 0.6, 0, 1);
  const upperBow = clamp(extras?.upperBow ?? 0, -1, 1);
  const gazeX = clamp(extras?.gazeX ?? 0, -1, 1);
  const gazeY = clamp(extras?.gazeY ?? 0, -1, 1);
  const browRaiseL = clamp(extras?.browRaiseLeft ?? browRaise, 0, 1);
  const browRaiseR = clamp(extras?.browRaiseRight ?? browRaise, 0, 1);
  const cheekSquintL = clamp(extras?.cheekSquintLeft ?? cheekRaise, 0, 1);
  const cheekSquintR = clamp(extras?.cheekSquintRight ?? cheekRaise, 0, 1);
  const noseSneer = clamp(extras?.noseSneer ?? 0, 0, 1);
  const jawShift = clamp(extras?.jawShift ?? 0, -1, 1);
  const mouthFunnel = clamp(extras?.mouthFunnel ?? 0, 0, 1);
  const mouthPress = clamp(extras?.mouthPress ?? 0, 0, 1);
  const mouthRoll = clamp(extras?.mouthRoll ?? 0, 0, 1);
  const mouthRollUpper = clamp(extras?.mouthRollUpper ?? mouthRoll, 0, 1);
  const mouthRollLower = clamp(extras?.mouthRollLower ?? mouthRoll, 0, 1);
  const mouthShrugUpper = clamp(extras?.mouthShrugUpper ?? 0, 0, 1);
  const mouthShrugLower = clamp(extras?.mouthShrugLower ?? 0, 0, 1);
  const mouthUpperUp = clamp(extras?.mouthUpperUp ?? 0, 0, 1);
  const mouthLowerDown = clamp(extras?.mouthLowerDown ?? 0, 0, 1);
  const stretchL = clamp(extras?.mouthStretchLeft ?? 0, 0, 1);
  const stretchR = clamp(extras?.mouthStretchRight ?? 0, 0, 1);
  const cheekPuff = clamp(extras?.cheekPuff ?? 0, 0, 1);
  const jawForward = clamp(extras?.jawForward ?? 0, 0, 1);
  const offY = clamp(extras?.lipOffsetY ?? 0, -6, 6) * 0.001 * unitScale;
  const offZ = clamp(extras?.lipOffsetZ ?? 0, -6, 6) * 0.001 * unitScale;

  // 1. Jaw + LowerLipRotation parity, local Z negative opens, -(jawOpen * 12° * gain), capped at -15°
  const jawDeg = Math.max(JAW_HARD_CAP_DEG, Math.min(0, -(jawOpen * JAW_WORKING_MAX_DEG * gain)));
  if (Math.abs(jawDeg) > 0.001 || Math.abs(jawShift) > 0.01) {
    _qJaw.setFromEulerAngles(0, 0, jawDeg);
    if (indices.jaw >= 0) {
      pose.rotations[indices.jaw].mul(_qJaw).normalize();
      if (Math.abs(jawShift) > 0.01) {
        _qEye.setFromEulerAngles(0, jawShift * 6.5, 0);
        pose.rotations[indices.jaw].mul(_qEye).normalize();
      }
    }
    if (indices.lowerLipRot >= 0) pose.rotations[indices.lowerLipRot].mul(_qJaw).normalize();
  }
  if (jawForward > 0.01 && indices.jaw >= 0) {
    const fwdShift = jawForward * 0.0046 * unitScale;
    pose.positions[indices.jaw].z += fwdShift;
    if (indices.chin >= 0) pose.positions[indices.chin].z += fwdShift * 0.85;
  }

  // 2. Lip corners ∓7 mm (unitScale handles m vs cm rigs) + stretch / pucker / funnel / press
  const gainScale = gain / DRIVER_GAIN;
  const roundNarrow = Math.max(pucker * 0.65, mouthFunnel * 0.58) + mouthPress * 0.14;
  const baseWideL = clamp(
    mouthWide + stretchL * 0.35 + Math.max(0, liftL) * 0.24 - roundNarrow - lipTwist * 0.25,
    -1,
    1
  );
  const baseWideR = clamp(
    mouthWide + stretchR * 0.35 + Math.max(0, liftR) * 0.24 - roundNarrow + lipTwist * 0.25,
    -1,
    1
  );
  const cornerDeltaL = clamp(baseWideL * 0.007 * gainScale, -0.007, 0.007) * unitScale;
  const cornerDeltaR = clamp(baseWideR * 0.007 * gainScale, -0.007, 0.007) * unitScale;
  if (indices.cornerL >= 0 && (Math.abs(cornerDeltaL) > 0.00001 * unitScale || Math.abs(offY) > 1e-6 || Math.abs(offZ) > 1e-6)) {
    pose.positions[indices.cornerL].x -= cornerDeltaL;
    pose.positions[indices.cornerL].y += liftL * 0.005 * unitScale + offY;
    pose.positions[indices.cornerL].z += (mouthFunnel * 0.0018 - mouthRoll * 0.0015) * unitScale + offZ;
  }
  if (indices.cornerR >= 0 && (Math.abs(cornerDeltaR) > 0.00001 * unitScale || Math.abs(offY) > 1e-6 || Math.abs(offZ) > 1e-6)) {
    pose.positions[indices.cornerR].x += cornerDeltaR;
    pose.positions[indices.cornerR].y += liftR * 0.005 * unitScale + offY;
    pose.positions[indices.cornerR].z += (mouthFunnel * 0.0018 - mouthRoll * 0.0015) * unitScale + offZ;
  }

  // Exact upper/lower lip parting, shrug/pout, upperUp/lowerDown teeth reveal, roll-in (F/V & double tuck)
  const upperOutZ = (lipProtrusion * 0.0056 + pucker * 0.0022 + mouthFunnel * 0.0036 + mouthPress * 0.0014 + mouthShrugUpper * 0.0024 - mouthRollUpper * 0.0044) * unitScale + offZ;
  const lowerOutZ = (lipProtrusion * 0.0056 + pucker * 0.0022 + mouthFunnel * 0.0036 + mouthPress * 0.0014 + mouthShrugLower * 0.0024 - mouthRollLower * 0.0048) * unitScale + offZ;
  const pressSquish = mouthPress * 0.0026 * unitScale;
  const lipActive =
    jawOpen > 0.005 ||
    lipProtrusion > 0.005 ||
    pucker > 0.005 ||
    mouthFunnel > 0.005 ||
    mouthPress > 0.005 ||
    mouthRoll > 0.005 ||
    mouthShrugUpper > 0.005 ||
    mouthShrugLower > 0.005 ||
    mouthUpperUp > 0.005 ||
    mouthLowerDown > 0.005 ||
    Math.abs(upperBow) > 0.005 ||
    Math.abs(lipTwist) > 0.005 ||
    Math.abs(offY) > 1e-6 ||
    Math.abs(offZ) > 1e-6;

  if (indices.lipUpper >= 0 && lipActive) {
    pose.positions[indices.lipUpper].x -=
      (jawOpen * 0.0044 * gainScale +
        mouthUpperUp * 0.0042 +
        mouthShrugUpper * 0.0026 +
        Math.max(0, upperBow) * 0.0032 +
        mouthFunnel * 0.0028 +
        pucker * 0.0014 +
        noseSneer * 0.0024 -
        mouthRollUpper * 0.0022) *
        unitScale -
      pressSquish +
      offY;
    pose.positions[indices.lipUpper].y += lipTwist * 0.0042 * unitScale;
    pose.positions[indices.lipUpper].z += upperOutZ;
  }
  if (indices.lipLower >= 0 && lipActive) {
    pose.positions[indices.lipLower].x +=
      (jawOpen * 0.0064 * gainScale +
        mouthLowerDown * 0.0046 +
        mouthFunnel * 0.0032 +
        pucker * 0.0012 -
        mouthShrugLower * 0.0036 -
        mouthRollLower * 0.0028) *
        unitScale -
      pressSquish -
      offY;
    pose.positions[indices.lipLower].y += lipTwist * 0.0042 * unitScale;
    pose.positions[indices.lipLower].z += lowerOutZ;
  }
  const outerOutZUpper = (lipProtrusion * 0.0044 + pucker * 0.0018 + mouthFunnel * 0.0028 + mouthShrugUpper * 0.0018 - mouthRollUpper * 0.0032) * unitScale + offZ;
  const outerOutZLower = (lipProtrusion * 0.0044 + pucker * 0.0018 + mouthFunnel * 0.0028 + mouthShrugLower * 0.0018 - mouthRollLower * 0.0036) * unitScale + offZ;
  const outerNarrowY = (pucker * 0.0022 + mouthFunnel * 0.0024) * unitScale;
  if (indices.lipUpperOuterL >= 0 && (Math.abs(liftL) > 0.005 || lipActive)) {
    pose.positions[indices.lipUpperOuterL].x -= (Math.max(0, liftL) * 0.0046 + jawOpen * 0.0024 * gainScale + mouthUpperUp * 0.0026 + Math.max(0, upperBow) * 0.0016 + mouthFunnel * 0.0014 + noseSneer * 0.0018) * unitScale - pressSquish * 0.65 + offY;
    pose.positions[indices.lipUpperOuterL].y += outerNarrowY + lipTwist * 0.0022 * unitScale;
    pose.positions[indices.lipUpperOuterL].z += outerOutZUpper;
  }
  if (indices.lipUpperOuterR >= 0 && (Math.abs(liftR) > 0.005 || lipActive)) {
    pose.positions[indices.lipUpperOuterR].x -= (Math.max(0, liftR) * 0.0046 + jawOpen * 0.0024 * gainScale + mouthUpperUp * 0.0026 + Math.max(0, upperBow) * 0.0016 + mouthFunnel * 0.0014 + noseSneer * 0.0018) * unitScale - pressSquish * 0.65 + offY;
    pose.positions[indices.lipUpperOuterR].y += -outerNarrowY + lipTwist * 0.0022 * unitScale;
    pose.positions[indices.lipUpperOuterR].z += outerOutZUpper;
  }
  if (indices.lipLowerOuterL >= 0 && (Math.abs(liftL) > 0.005 || lipActive)) {
    pose.positions[indices.lipLowerOuterL].x -= (liftL * 0.0032 - jawOpen * 0.0036 * gainScale - mouthLowerDown * 0.0028 - mouthFunnel * 0.0016 + mouthShrugLower * 0.0022) * unitScale + pressSquish * 0.65 + offY;
    pose.positions[indices.lipLowerOuterL].y += outerNarrowY + lipTwist * 0.0022 * unitScale;
    pose.positions[indices.lipLowerOuterL].z += outerOutZLower;
  }
  if (indices.lipLowerOuterR >= 0 && (Math.abs(liftR) > 0.005 || lipActive)) {
    pose.positions[indices.lipLowerOuterR].x -= (liftR * 0.0032 - jawOpen * 0.0036 * gainScale - mouthLowerDown * 0.0028 - mouthFunnel * 0.0016 + mouthShrugLower * 0.0022) * unitScale + pressSquish * 0.65 + offY;
    pose.positions[indices.lipLowerOuterR].y += -outerNarrowY + lipTwist * 0.0022 * unitScale;
    pose.positions[indices.lipLowerOuterR].z += outerOutZLower;
  }

  // Independent L/R Duchenne cheek / nasolabial / zygomaticus lift + cheek puff inflation
  const cheekLiftDeltaL = clamp((Math.max(0, liftL) * 0.5 + cheekSquintL * 0.5 + noseSneer * 0.25) * 0.0054 * gainScale, 0, 0.0062) * unitScale;
  const cheekLiftDeltaR = clamp((Math.max(0, liftR) * 0.5 + cheekSquintR * 0.5 + noseSneer * 0.25) * 0.0054 * gainScale, 0, 0.0062) * unitScale;
  if (cheekLiftDeltaL > 0.00001 * unitScale) {
    for (const ci of indices.cheekLiftL) pose.positions[ci].x -= cheekLiftDeltaL;
  }
  if (cheekLiftDeltaR > 0.00001 * unitScale) {
    for (const ci of indices.cheekLiftR) pose.positions[ci].x -= cheekLiftDeltaR;
  }
  if (cheekPuff > 0.01) {
    const puffOut = cheekPuff * 0.0065 * unitScale;
    for (const ci of indices.cheekPuffL) {
      pose.positions[ci].y += puffOut * 0.45;
      pose.positions[ci].z += puffOut;
    }
    for (const ci of indices.cheekPuffR) {
      pose.positions[ci].y -= puffOut * 0.45;
      pose.positions[ci].z += puffOut;
    }
  }

  // Levator labii / nose wrinkler & mentalis chin lift
  if (noseSneer > 0.01 && indices.noseMuscles.length > 0) {
    const sneerDelta = noseSneer * 0.0038 * gainScale * unitScale;
    for (const ni of indices.noseMuscles) pose.positions[ni].x -= sneerDelta;
  }
  if (indices.chin >= 0 && (pucker > 0.01 || mouthPress > 0.01 || lipProtrusion > 0.01 || mouthShrugLower > 0.01)) {
    pose.positions[indices.chin].x -=
      (pucker * 0.002 + mouthPress * 0.0026 + lipProtrusion * 0.0014 + mouthShrugLower * 0.0032) * unitScale;
  }

  // 3. Independent L/R forehead brows local -X = up, 8 mm full scale (0.72 outer arch falloff)
  const browDeltaL = clamp((browRaiseL - browDown * 0.55) * 0.008 * gainScale, -0.005, 0.008) * unitScale;
  const browDeltaR = clamp((browRaiseR - browDown * 0.55) * 0.008 * gainScale, -0.005, 0.008) * unitScale;
  if (Math.abs(browDeltaL) > 0.00001 * unitScale) {
    for (const bi of indices.browsInMidL) pose.positions[bi].x -= browDeltaL;
    if (indices.browsOutL >= 0) pose.positions[indices.browsOutL].x -= browDeltaL * 0.72;
  }
  if (Math.abs(browDeltaR) > 0.00001 * unitScale) {
    for (const bi of indices.browsInMidR) pose.positions[bi].x -= browDeltaR;
    if (indices.browsOutR >= 0) pose.positions[indices.browsOutR].x -= browDeltaR * 0.72;
  }

  // 4. SINGLE-PUPIL EYE GAZE:
  //    - 'original': move parent-aware eyeGroupL/R together, gently clamped so splats don't tear away
  //      from static baked iris rims (preventing double-pupil ghosting).
  //    - 'locked' / '3d-eye': keep original eye bones locked at 0 (in '3d-eye', one opaque 3D eyeball
  //      replaces the static baked pupil cleanly inside animate()).
  const mm = extras?.muscleMap ?? DEFAULT_MUSCLE_MAP;
  const gXSign = mm.invertEyeX ? -1 : 1;
  const gYSign = mm.invertEyeY ? -1 : 1;
  const lidSign = mm.invertBlink ? -1 : 1;

  if (mm.eyeMode === 'original') {
    const eyeYawDeg = clamp(gazeX * 15 * mm.eyeYawGain * gXSign, -18, 18);
    const eyePitchDeg = clamp(gazeY * 11 * mm.eyePitchGain * gYSign, -14, 14);
    if (Math.abs(eyeYawDeg) > 0.08 || Math.abs(eyePitchDeg) > 0.08) {
      if (mm.eyeAxisMode === 'xz') {
        _qEye.setFromEulerAngles(eyeYawDeg, 0, -eyePitchDeg);
      } else if (mm.eyeAxisMode === 'yx') {
        _qEye.setFromEulerAngles(-eyePitchDeg, eyeYawDeg, 0);
      } else {
        _qEye.setFromEulerAngles(0, eyeYawDeg, -eyePitchDeg);
      }
      for (const ei of indices.eyeGroupL) pose.rotations[ei].mul(_qEye).normalize();
      for (const ei of indices.eyeGroupR) pose.rotations[ei].mul(_qEye).normalize();
    }
  }

  // 5. BLINKING FIX (verified against engine/src/lotty-face-driver.md):
  //    FACIAL_L/R_EyelidUpperA/B local Z NEGATIVE (−25°..−36°) closes upper lids downward (−7.1 mm).
  //    Combined with local +X downward translation (+0.0068 * blink * unitScale, since local -X = UP).
  const setLidQuat = (deg: number) => {
    const signed = deg * lidSign;
    if (mm.lidAxisMode === 'x') _qBlink.setFromEulerAngles(signed, 0, 0);
    else if (mm.lidAxisMode === 'y') _qBlink.setFromEulerAngles(0, signed, 0);
    else _qBlink.setFromEulerAngles(0, 0, signed);
  };
  const gazeLidFollow = gazeY * 5.0; // looking up lifts lid (+Z), looking down lowers lid (-Z)
  const lidDegL =
    blinkL > 0.01 ? -(blinkL * 32 * mm.blinkGain) : eyeWide * 10 + gazeLidFollow;
  const lidDegR =
    blinkR > 0.01 ? -(blinkR * 32 * mm.blinkGain) : eyeWide * 10 + gazeLidFollow;
  const lidShiftXL = (blinkL > 0.01 ? blinkL * 0.0068 * mm.blinkGain : -eyeWide * 0.0018) * lidSign * unitScale;
  const lidShiftXR = (blinkR > 0.01 ? blinkR * 0.0068 * mm.blinkGain : -eyeWide * 0.0018) * lidSign * unitScale;

  if (Math.abs(lidDegL) > 0.08 || Math.abs(lidShiftXL) > 1e-6) {
    setLidQuat(lidDegL);
    for (const ui of indices.eyelidUpperRootsL) {
      pose.rotations[ui].mul(_qBlink).normalize();
      pose.positions[ui].x += lidShiftXL;
    }
  }
  if (Math.abs(lidDegR) > 0.08 || Math.abs(lidShiftXR) > 1e-6) {
    setLidQuat(lidDegR);
    for (const ui of indices.eyelidUpperRootsR) {
      pose.rotations[ui].mul(_qBlink).normalize();
      pose.positions[ui].x += lidShiftXR;
    }
  }

  // Coordinated lower eyelid rise (positive local Z + negative local X upward translation)
  const lowerLidDegL = cheekSquintL * 7 + blinkL * 12 * mm.lowerLidGain + Math.max(0, gazeY) * 2.5;
  const lowerLidDegR = cheekSquintR * 7 + blinkR * 12 * mm.lowerLidGain + Math.max(0, gazeY) * 2.5;
  const lowerShiftXL = -(cheekSquintL * 0.0015 + blinkL * 0.0028 * mm.lowerLidGain) * lidSign * unitScale;
  const lowerShiftXR = -(cheekSquintR * 0.0015 + blinkR * 0.0028 * mm.lowerLidGain) * lidSign * unitScale;
  if ((Math.abs(lowerLidDegL) > 0.1 || Math.abs(lowerShiftXL) > 1e-6) && indices.eyelidLowerL.length > 0) {
    setLidQuat(lowerLidDegL);
    for (const li of indices.eyelidLowerL) {
      pose.rotations[li].mul(_qBlink).normalize();
      pose.positions[li].x += lowerShiftXL;
    }
  }
  if ((Math.abs(lowerLidDegR) > 0.1 || Math.abs(lowerShiftXR) > 1e-6) && indices.eyelidLowerR.length > 0) {
    setLidQuat(lowerLidDegR);
    for (const li of indices.eyelidLowerR) {
      pose.rotations[li].mul(_qBlink).normalize();
      pose.positions[li].x += lowerShiftXR;
    }
  }
}

function getCandidateVSplatUrls(head: CastHead): string[] {
  const slugDash = head.id.toLowerCase().replace(/_/g, '-');
  const slugUnder = head.id.toLowerCase().replace(/-/g, '_');
  const variants = Array.from(new Set([slugDash, slugUnder]));
  const urls: string[] = [];
  for (const v of variants) {
    urls.push(`/assets/vsplats/${v}.vsplat`);
    urls.push(`/assets/${v}.vsplat`);
    urls.push(`/vsplats/${v}.vsplat`);
    urls.push(`/${v}.vsplat`);
  }
  return urls;
}

const STANDING_IDLE_URLS = [
  '/assets/standing-idle.glb',
  '/assets/clips/standing-idle.glb',
  '/standing-idle.glb',
];

const BODY_CAMERA_POS = new THREE.Vector3(-0.35, 1.38, -3.55);
const BODY_TARGET = new THREE.Vector3(0, 0.96, 0);
const FACE_CAMERA_POS = new THREE.Vector3(0, 1.54, -1.08);
const FACE_TARGET = new THREE.Vector3(0, 1.5, 0);

/**
 * Builds a 1-frame rest-pose SplatClip from the armature skeleton's bind pose so
 * armature.poseModifier runs LIVE immediately even before standing-idle.glb is attached.
 */
function buildRestPoseClip(armature: Armature): SplatClip {
  const skel = armature.skeleton;
  const n = skel.numBones;
  const data = new Float32Array(n * 16);
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < n; i += 1) {
    pos.set(skel.bindT[i * 3], skel.bindT[i * 3 + 1], skel.bindT[i * 3 + 2]);
    quat.set(
      skel.bindR[i * 4],
      skel.bindR[i * 4 + 1],
      skel.bindR[i * 4 + 2],
      skel.bindR[i * 4 + 3]
    );
    m.compose(pos, quat, one);
    data.set(m.elements, i * 16);
  }
  const clip = new SplatClip(data, 1, n);
  clip.name = 'rest-hold';
  clip.translationMask = new Uint8Array(n); // preserve exact armature bone lengths
  return clip;
}

/**
 * Resolves a bone world position strictly by trying exact names in rigBoneNames.
 */
function getBonePos(ch: SplatCharacter, candidates: string[]): THREE.Vector3 | null {
  const names = ch.armature.rigBoneNames;
  for (const name of candidates) {
    if (names.indexOf(name) >= 0) {
      const mat = ch.getBoneWorldMatrix(name);
      if (mat) return new THREE.Vector3().setFromMatrixPosition(mat);
    }
  }
  return null;
}

/**
 * Computes the TRUE outward face-forward unit vector from actual bone world matrices
 * (skull/head center → jaw/lip/nose), guaranteeing Focus Face & Full Body ALWAYS look
 * at the front of the character instead of the back of the head.
 */
function computeFaceView(ch: SplatCharacter): {
  faceCenter: THREE.Vector3;
  bodyCenter: THREE.Vector3;
  forward: THREE.Vector3;
  charHeight: number;
  faceHeight: number;
  unitScale: number;
} {
  ch.updateMatrixWorld(true);
  const jawPos = getBonePos(ch, [
    'FACIAL_C_Jaw',
    'FACIAL_C_LowerLipRotation',
    'FACIAL_C_LipUpper',
    'FACIAL_C_NoseTip',
  ]);
  const browPos = getBonePos(ch, [
    'FACIAL_C_ForeheadMid',
    'FACIAL_L_ForeheadMid',
    'FACIAL_R_ForeheadMid',
  ]);
  const eyeL = getBonePos(ch, ['FACIAL_L_Eye', 'FACIAL_L_EyelidUpperA']);
  const eyeR = getBonePos(ch, ['FACIAL_R_Eye', 'FACIAL_R_EyelidUpperA']);
  const skullPos = getBonePos(ch, ['head', 'Head', 'neck_01', 'FACIAL_C_Neck1', 'neck']);
  const pelvis = getBonePos(ch, ['pelvis', 'Pelvis', 'Hips', 'hips']);
  const foot = getBonePos(ch, ['foot_l', 'foot_r', 'LeftFoot', 'RightFoot', 'ball_l']);

  const charHeight = Math.max(
    0.5,
    browPos && foot
      ? Math.abs(browPos.y - foot.y) * 1.1
      : pelvis
        ? Math.abs(pelvis.y) * 1.9
        : 1.75
  );
  // Automatically match meters (1.0) vs centimeters (100.0) rig scale
  const unitScale = charHeight > 20 ? 100 : 1;

  const faceCenter = new THREE.Vector3(0, charHeight * 0.88, 0);
  if (jawPos && browPos) {
    faceCenter.copy(jawPos).lerp(browPos, 0.52);
  } else if (eyeL && eyeR && jawPos) {
    const eyeMid = eyeL.clone().lerp(eyeR, 0.5);
    faceCenter.copy(jawPos).lerp(eyeMid, 0.5);
  } else if (jawPos) {
    faceCenter.copy(jawPos).add(new THREE.Vector3(0, 0.05 * unitScale, 0));
  } else if (skullPos) {
    faceCenter.copy(skullPos).add(new THREE.Vector3(0, 0.04 * unitScale, 0));
  }

  const faceHeight =
    eyeL && eyeR
      ? Math.max(0.14 * unitScale, eyeL.distanceTo(eyeR) * 3.1)
      : charHeight * 0.14;

  // Outward horizontal forward vector computed strictly from skull -> face bones
  const forward = new THREE.Vector3(0, 0, -1);
  if (jawPos && skullPos) {
    const dir = new THREE.Vector3(jawPos.x - skullPos.x, 0, jawPos.z - skullPos.z);
    if (dir.lengthSq() > 1e-6) {
      forward.copy(dir.normalize());
    } else if (eyeL && eyeR) {
      const right = new THREE.Vector3(eyeR.x - eyeL.x, 0, eyeR.z - eyeL.z).normalize();
      forward.set(-right.z, 0, right.x).normalize();
    }
  } else if (eyeL && eyeR) {
    const right = new THREE.Vector3(eyeR.x - eyeL.x, 0, eyeR.z - eyeL.z).normalize();
    forward.set(-right.z, 0, right.x).normalize();
  }

  const bodyCenter = new THREE.Vector3(
    faceCenter.x,
    pelvis ? (pelvis.y + faceCenter.y) * 0.55 : charHeight * 0.54,
    faceCenter.z
  );

  return { faceCenter, bodyCenter, forward, charHeight, faceHeight, unitScale };
}

interface VSplatStageProps {
  head: CastHead;
  sample: FaceFrame;
  blinkLeft?: number;
  blinkRight?: number;
  pucker?: number;
  browDown?: number;
  eyeWide?: number;
  smile?: number;
  cheekRaise?: number;
  lipLiftLeft?: number;
  lipLiftRight?: number;
  lipTwist?: number;
  lipProtrusion?: number;
  upperBow?: number;
  showBoneMesh?: boolean;
  showLipMesh?: boolean;
  showOralRig?: boolean;
  /** Temporary X-Ray Check view mode (Amendment 16 Part 3) — inspects closed-mouth arch seating inside the head volume. */
  xrayViewMode?: boolean;
  lipOffsetY?: number;
  lipOffsetZ?: number;
  gazeX?: number;
  gazeY?: number;
  browRaiseLeft?: number;
  browRaiseRight?: number;
  cheekSquintLeft?: number;
  cheekSquintRight?: number;
  noseSneer?: number;
  jawShift?: number;
  mouthFunnel?: number;
  mouthPress?: number;
  mouthRoll?: number;
  mouthRollUpper?: number;
  mouthRollLower?: number;
  mouthShrugUpper?: number;
  mouthShrugLower?: number;
  mouthUpperUp?: number;
  mouthLowerDown?: number;
  mouthStretchLeft?: number;
  mouthStretchRight?: number;
  tongueOut?: number;
  cheekPuff?: number;
  jawForward?: number;
  muscleMap?: MuscleMapConfig;
  bodyPose?: BodyBoneEulerMap | null;
  pelvisSway?: [number, number, number] | null;
  /** Absolute local pelvis position (`__pelvisT`: bindPos + smoothedPath - path[start]). */
  pelvisT?: [number, number, number] | null;
  gain?: number;
  vsplatFile: { name: string; buffer: ArrayBuffer } | null;
  idleFile: { name: string; buffer: ArrayBuffer } | null;
  cameraMode?: StageCameraMode;
  resetSignal?: number;
  onDropFiles?: (files: File[]) => void;
  onPickVSplat?: () => void;
  onPickIdle?: () => void;
  onReport?: (report: VSplatAssetReport) => void;
  onRigRestReady?: (snapshot: RigRestSnapshot | null) => void;
  onRigCheck?: (verdict: RigCheckVerdict) => void;
  onContainmentCheck?: (verdict: CastContainmentVerdict) => void;
  /** Amendment 23 Proof #3 — optional deliberate mount offset in mm (e.g. +10) to prove render-space catches failures. */
  debugOralOffsetZMm?: number;
  /** Amendment 21 Part 2 — natural effort-coupled additive Breath layer (default true). */
  enableBreath?: boolean;
  /** §12 / Am 21 — Whisper phrase break cue triggers pre-phrase inhale gently. */
  nearWhisperBreak?: boolean;
  /** Am 25 / §10 — brief bone highlight markers for live Frame Lab / Confidence Voice feedback. */
  highlightBones?: BodyBoneName[];
  /** Optional Viewer 3-point lighting rig configuration (key / fill / rim angles & intensities). */
  lightingConfig?: LightingRigConfig;
  onStageApi?: (api: VSplatStageApi | null) => void;
}

export interface VSplatStageApi {
  /** Synchronously applies bodyPose + pelvisSway/pelvisT, refreshes the armature, renders, and copies pixels to targetCanvas. */
  captureFrameWithPose: (
    pose: BodyBoneEulerMap | null,
    sway: [number, number, number] | null,
    targetCanvas: HTMLCanvasElement,
    pelvisT?: [number, number, number] | null
  ) => boolean;
  hasCharacter: () => boolean;
  getCanvasSize: () => { width: number; height: number };
}

const _bodyEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _bodyQDelta = new THREE.Quaternion();
const _bodyQFinal = new THREE.Quaternion();
const DEG_TO_RAD = Math.PI / 180;

/** Resolves body bone indices strictly from armature.rigBoneNames (NEVER boneNames). */
function resolveBodyDriverIndices(armature: Armature): Map<BodyBoneName, number> {
  const rigNames = armature.rigBoneNames;
  const map = new Map<BodyBoneName, number>();
  for (const boneName of BODY_TRACKED_BONES) {
    const idx = rigNames.indexOf(boneName);
    if (idx >= 0) map.set(boneName, idx);
  }
  return map;
}

/**
 * Applies tracked body bone rotations (rest-relative Euler XYZ degrees) inside poseModifier.
 * Any bone omitted from bodyPose (such as leg bones & pelvis during waist-up framing)
 * stays strictly untouched so the idle clip drives it naturally.
 */
function applyKumsenyeBodyPose(
  pose: Pose,
  bodyIndices: Map<BodyBoneName, number>,
  restSnapshot: RigRestSnapshot,
  bodyPose: BodyBoneEulerMap | null | undefined,
  pelvisSway: [number, number, number] | null | undefined,
  unitScale: number,
  pelvisT?: [number, number, number] | null
): void {
  if (!bodyPose && !pelvisT) return;

  if (bodyPose) {
    for (const boneName of BODY_TRACKED_BONES) {
      const deg = bodyPose[boneName];
      if (!deg) continue;
      const idx = bodyIndices.get(boneName);
      const restQ = restSnapshot.restLocalQuat.get(boneName);
      if (idx === undefined || !restQ || idx >= pose.rotations.length) continue;

      _bodyEuler.set(deg[0] * DEG_TO_RAD, deg[1] * DEG_TO_RAD, deg[2] * DEG_TO_RAD, 'XYZ');
      _bodyQDelta.setFromEuler(_bodyEuler);
      _bodyQFinal.copy(restQ).multiply(_bodyQDelta).normalize();
      pose.rotations[idx].set(_bodyQFinal.x, _bodyQFinal.y, _bodyQFinal.z, _bodyQFinal.w);
    }
  }

  // THE HIPS RULE: absolute local pelvis position (`__pelvisT` = bindPos + smoothedPath - path[start])
  if (pelvisT) {
    const pIdx = bodyIndices.get('pelvis');
    if (pIdx !== undefined && pIdx < pose.positions.length) {
      pose.positions[pIdx].set(pelvisT[0], pelvisT[1], pelvisT[2]);
    }
  } else if (pelvisSway) {
    // Stage-anchored horizontal/vertical pelvis sway (ONLY when full-body framing provides it)
    const pIdx = bodyIndices.get('pelvis');
    if (pIdx !== undefined && pIdx < pose.positions.length) {
      pose.positions[pIdx].x += pelvisSway[0] * unitScale;
      pose.positions[pIdx].y += pelvisSway[1] * unitScale;
      pose.positions[pIdx].z += pelvisSway[2] * unitScale;
    }
  }
}

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Real Pinoc VIGGCHAR vsplat stage powered by @viggle/splat-engine-three.
 * Loads .vsplat characters via VSplatLoader and standing-idle.glb via SplatClipLoader.
 * Drives facial bones exclusively via armature.poseModifier with rigBoneNames lookup.
 * Never fails silently — missing files and loader errors print directly on stage.
 */
export function VSplatStage({
  head,
  sample,
  blinkLeft,
  blinkRight,
  pucker,
  browDown,
  eyeWide,
  smile,
  cheekRaise,
  lipLiftLeft,
  lipLiftRight,
  lipTwist,
  lipProtrusion,
  upperBow,
  showBoneMesh = false,
  showLipMesh = true,
  showOralRig = false,
  xrayViewMode = false,
  lipOffsetY = 0,
  lipOffsetZ = 0,
  gazeX,
  gazeY,
  browRaiseLeft,
  browRaiseRight,
  cheekSquintLeft,
  cheekSquintRight,
  noseSneer,
  jawShift,
  mouthFunnel,
  mouthPress,
  mouthRoll,
  mouthRollUpper,
  mouthRollLower,
  mouthShrugUpper,
  mouthShrugLower,
  mouthUpperUp,
  mouthLowerDown,
  mouthStretchLeft,
  mouthStretchRight,
  tongueOut,
  cheekPuff,
  jawForward,
  muscleMap,
  bodyPose = null,
  pelvisSway = null,
  pelvisT = null,
  gain = DRIVER_GAIN,
  vsplatFile,
  idleFile,
  cameraMode = 'face',
  resetSignal = 0,
  onDropFiles,
  onPickVSplat,
  onPickIdle,
  onReport,
  onRigRestReady,
  onRigCheck,
  onContainmentCheck,
  debugOralOffsetZMm = 0,
  enableBreath = true,
  nearWhisperBreak = false,
  highlightBones,
  lightingConfig,
  onStageApi,
}: VSplatStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingText, setLoadingText] = useState<string | null>(null);
  const [report, setReport] = useState<VSplatAssetReport>(EMPTY_VSPLAT_REPORT);

  const sampleRef = useRef<FaceFrame>(sample);
  sampleRef.current = sample;
  const extrasRef = useRef({
    blinkLeft,
    blinkRight,
    pucker,
    browDown,
    eyeWide,
    smile,
    cheekRaise,
    lipLiftLeft,
    lipLiftRight,
    lipTwist,
    lipProtrusion,
    upperBow,
    lipOffsetY,
    lipOffsetZ,
    gazeX,
    gazeY,
    browRaiseLeft,
    browRaiseRight,
    cheekSquintLeft,
    cheekSquintRight,
    noseSneer,
    jawShift,
    mouthFunnel,
    mouthPress,
    mouthRoll,
    mouthRollUpper,
    mouthRollLower,
    mouthShrugUpper,
    mouthShrugLower,
    mouthUpperUp,
    mouthLowerDown,
    mouthStretchLeft,
    mouthStretchRight,
    tongueOut,
    cheekPuff,
    jawForward,
    muscleMap,
  });
  extrasRef.current = {
    blinkLeft,
    blinkRight,
    pucker,
    browDown,
    eyeWide,
    smile,
    cheekRaise,
    lipLiftLeft,
    lipLiftRight,
    lipTwist,
    lipProtrusion,
    upperBow,
    lipOffsetY,
    lipOffsetZ,
    gazeX,
    gazeY,
    browRaiseLeft,
    browRaiseRight,
    cheekSquintLeft,
    cheekSquintRight,
    noseSneer,
    jawShift,
    mouthFunnel,
    mouthPress,
    mouthRoll,
    mouthRollUpper,
    mouthRollLower,
    mouthShrugUpper,
    mouthShrugLower,
    mouthUpperUp,
    mouthLowerDown,
    mouthStretchLeft,
    mouthStretchRight,
    tongueOut,
    cheekPuff,
    jawForward,
    muscleMap,
  };
  const showBoneMeshRef = useRef(showBoneMesh);
  showBoneMeshRef.current = showBoneMesh;
  const showLipMeshRef = useRef(showLipMesh);
  showLipMeshRef.current = showLipMesh;
  const showOralRigRef = useRef(showOralRig);
  showOralRigRef.current = showOralRig;
  const xrayViewModeRef = useRef(xrayViewMode);
  xrayViewModeRef.current = xrayViewMode;
  const headIdRef = useRef(head.id);
  headIdRef.current = head.id;
  const headNameRef = useRef(head.name);
  headNameRef.current = head.name;
  const oralRigRef = useRef<OralRigConfig>(loadOralRig());
  const oralHandleRef = useRef<OralRigHandle | null>(null);
  const oralMountCacheRef = useRef<{
    castId: string;
    charRef: SplatCharacter;
    headBoneName: string;
    localInHead: THREE.Matrix4;
    restArchScale: number;
    restArchWidthMm: number;
    seatSource: 'lip-landmarks' | 'profile-fallback';
    incisorFrontZMm: number | null;
  } | null>(null);
  const debugOralOffsetZRef = useRef<number>(debugOralOffsetZMm);
  debugOralOffsetZRef.current = debugOralOffsetZMm;
  const onContainmentCheckRef = useRef(onContainmentCheck);
  onContainmentCheckRef.current = onContainmentCheck;
  const renderCheckTickRef = useRef<number>(0);
  const lastContainmentEmitRef = useRef<string>('');
  const unitScaleRef = useRef<number>(1);
  const faceForwardRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const enableBreathRef = useRef<boolean>(enableBreath);
  enableBreathRef.current = enableBreath;
  const nearWhisperBreakRef = useRef<boolean>(nearWhisperBreak);
  nearWhisperBreakRef.current = nearWhisperBreak;
  const highlightBonesRef = useRef<BodyBoneName[] | undefined>(highlightBones);
  highlightBonesRef.current = highlightBones;
  const lightingConfigRef = useRef<LightingRigConfig>(lightingConfig ?? DEFAULT_LIGHTING_CONFIG);
  lightingConfigRef.current = lightingConfig ?? DEFAULT_LIGHTING_CONFIG;
  const breathClockRef = useRef<{ phase: number; effortEma: number; lastPose?: BodyBoneEulerMap | null }>({
    phase: 0,
    effortEma: 0,
    lastPose: null,
  });

  // Live sync oral rig edits from OralStudio via custom window event + cross-tab storage
  useEffect(() => {
    const syncOral = () => {
      oralRigRef.current = loadOralRig();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ORAL_RIG_STORAGE_KEY) syncOral();
    };
    window.addEventListener(ORAL_RIG_EVENT, syncOral);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ORAL_RIG_EVENT, syncOral);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const gainRef = useRef<number>(gain);
  gainRef.current = gain;
  const bodyPoseRef = useRef<BodyBoneEulerMap | null>(bodyPose);
  bodyPoseRef.current = bodyPose;
  const pelvisSwayRef = useRef<[number, number, number] | null>(pelvisSway);
  pelvisSwayRef.current = pelvisSway;
  const pelvisTRef = useRef<[number, number, number] | null>(pelvisT);
  pelvisTRef.current = pelvisT;
  const onRigRestReadyRef = useRef(onRigRestReady);
  onRigRestReadyRef.current = onRigRestReady;
  const onRigCheckRef = useRef(onRigCheck);
  onRigCheckRef.current = onRigCheck;
  const onStageApiRef = useRef(onStageApi);
  onStageApiRef.current = onStageApi;
  const cameraModeRef = useRef<StageCameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const onReportRef = useRef(onReport);
  onReportRef.current = onReport;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const engineRef = useRef<SplatEngine | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const activeCharRef = useRef<SplatCharacter | null>(null);
  const activeClipRef = useRef<SplatClip | null>(null);
  const activeFacialNamesRef = useRef<string[]>([]);
  const activeBoneEdgesRef = useRef<[string, string][]>([]);
  const bonePointsRef = useRef<THREE.Points | null>(null);
  const idleSourceLabelRef = useRef<string | null>(null);

  // Notify parent after render commit — never inside a setState updater
  useEffect(() => {
    onReportRef.current?.(report);
  }, [report]);

  const pushReport = (next: VSplatAssetReport) => {
    setReport(next);
  };

  const applyCameraPreset = (mode: StageCameraMode) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const ch = activeCharRef.current;
    if (ch) {
      const { faceCenter, bodyCenter, forward, charHeight, faceHeight, unitScale } = computeFaceView(ch);
      unitScaleRef.current = unitScale;
      faceForwardRef.current.copy(forward);
      ctrl.minDistance = faceHeight * 1.9;
      ctrl.maxDistance = charHeight * 5.0;

      if (mode === 'face') {
        // FACE FIT (AM 15): fixed test camera — whole head + neck + top of shoulders centered
        // with clear margin on all four sides (no auto-zoom, no drift, no reframing mid-cycle).
        ctrl.target.copy(faceCenter);
        ctrl.target.y -= faceHeight * 0.14;
        const faceDist = faceHeight * 3.95;
        cam.position.copy(ctrl.target).addScaledVector(forward, faceDist);
        cam.position.y += faceHeight * 0.08;
        ctrl.update();
        return;
      }
      ctrl.target.copy(bodyCenter);
      cam.position.copy(bodyCenter).addScaledVector(forward, charHeight * 1.9);
      cam.position.y += charHeight * 0.16;
      ctrl.update();
      return;
    }

    cam.position.copy(mode === 'face' ? FACE_CAMERA_POS : BODY_CAMERA_POS);
    ctrl.target.copy(mode === 'face' ? FACE_TARGET : BODY_TARGET);
    ctrl.update();
  };

  // Boot Three.js + SplatEngine + open compass floor ONCE
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x111214, 1);

    const rect = container.getBoundingClientRect();
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)), false);
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111214);
    scene.fog = new THREE.FogExp2(0x111214, 0.075);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, rect.width) / Math.max(1, rect.height),
      0.05,
      50
    );
    camera.position.copy(BODY_CAMERA_POS);
    cameraRef.current = camera;

    const engine = new SplatEngine({ scene, camera });
    // Enable depth-only pre-pass on solid facial splats so real lips & cheeks occlude the 3D oral rig
    SplatQuality.depthOcclusion = true;
    SplatQuality.depthWriteAlpha = 0.22;
    engineRef.current = engine;

    // Open turntable compass ring at y = 0 (infinite horizon, zero enclosing box)
    const ringGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 0.975, 96),
      new THREE.MeshBasicMaterial({
        color: 0xe09f3e,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.002;
    ringGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.532, 96),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.002;
    ringGroup.add(innerRing);

    const tickGeo = new THREE.PlaneGeometry(0.01, 0.07);
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xa1a7b3,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 6 === 0 ? 1.04 : 1.01;
      dummy.position.set(Math.cos(a) * r, 0.003, Math.sin(a) * r);
      dummy.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
      dummy.scale.set(i % 6 === 0 ? 1.5 : 0.85, i % 6 === 0 ? 1.5 : 0.72, 1);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    ringGroup.add(ticks);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 64),
      new THREE.MeshBasicMaterial({
        color: 0x16181c,
        transparent: true,
        opacity: 0.8,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    ringGroup.add(disc);
    scene.add(ringGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(BODY_TARGET);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 0.5;
    controls.maxDistance = 8.5;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI * 0.58;
    controls.update();
    controlsRef.current = controls;

    // Live 3D Mouth & Facial Bone Mesh overlay (color-coded joints + anatomical bone edges)
    const bonePtsGeo = new THREE.BufferGeometry();
    const bonePtsMat = new THREE.PointsMaterial({
      vertexColors: true,
      size: 0.006,
      sizeAttenuation: true,
      depthTest: false,
      transparent: true,
      opacity: 0.92,
    });
    const bonePts = new THREE.Points(bonePtsGeo, bonePtsMat);
    bonePts.renderOrder = 22;
    bonePts.visible = false;
    bonePts.frustumCulled = false;
    scene.add(bonePts);
    bonePointsRef.current = bonePts;

    const boneLinesGeo = new THREE.BufferGeometry();
    const boneLinesMat = new THREE.LineBasicMaterial({
      color: 0x5eb8e0,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const boneLines = new THREE.LineSegments(boneLinesGeo, boneLinesMat);
    boneLines.renderOrder = 21;
    boneLines.visible = false;
    boneLines.frustumCulled = false;
    scene.add(boneLines);

    // Live 3D Eye Gaze Rays extending from FACIAL_L_Eye & FACIAL_R_Eye
    const gazeLinesGeo = new THREE.BufferGeometry();
    gazeLinesGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    const gazeLinesMat = new THREE.LineBasicMaterial({
      color: 0x5eb8e0,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const gazeLines = new THREE.LineSegments(gazeLinesGeo, gazeLinesMat);
    gazeLines.renderOrder = 25;
    gazeLines.visible = false;
    gazeLines.frustumCulled = false;
    scene.add(gazeLines);

    // Live 3D Parametric Vermilion Lip Mesh surface + wireframe (built from live lip/jaw bones)
    const lipVertCount = (LIP_RIBBON_COLS + 1) * 4;
    const lipPosArr = new Float32Array(lipVertCount * 3);
    const lipGeo = new THREE.BufferGeometry();
    lipGeo.setAttribute('position', new THREE.BufferAttribute(lipPosArr, 3));
    lipGeo.setIndex(new THREE.BufferAttribute(buildLipMeshIndices(), 1));
    const lipMat = new THREE.MeshBasicMaterial({
      color: 0xe09f3e,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const lipSurface = new THREE.Mesh(lipGeo, lipMat);
    lipSurface.renderOrder = 23;
    lipSurface.visible = false;
    lipSurface.frustumCulled = false;
    scene.add(lipSurface);

    const lipWireGeo = new THREE.BufferGeometry();
    lipWireGeo.setAttribute('position', lipGeo.getAttribute('position'));
    lipWireGeo.setIndex(new THREE.BufferAttribute(buildLipWireIndices(), 1));
    const lipWireMat = new THREE.LineBasicMaterial({
      color: 0xf4b74a,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const lipWire = new THREE.LineSegments(lipWireGeo, lipWireMat);
    lipWire.renderOrder = 24;
    lipWire.visible = false;
    lipWire.frustumCulled = false;
    scene.add(lipWire);

    // 8 spline anchor node markers along the live lip control bones (corners + outer + center)
    const lipNodesGeo = new THREE.BufferGeometry();
    const lipNodesPos = new Float32Array(8 * 3);
    const lipNodesCol = new Float32Array([
      0.96, 0.72, 0.29, // Corner L (amber)
      0.96, 0.72, 0.29, // Corner R (amber)
      0.37, 0.72, 0.88, // Upper Outer L (cyan)
      0.94, 0.65, 0.74, // Upper Center / Cupid's bow (coral)
      0.37, 0.72, 0.88, // Upper Outer R (cyan)
      0.37, 0.72, 0.88, // Lower Outer L (cyan)
      0.94, 0.65, 0.74, // Lower Center (coral)
      0.37, 0.72, 0.88, // Lower Outer R (cyan)
    ]);
    lipNodesGeo.setAttribute('position', new THREE.BufferAttribute(lipNodesPos, 3));
    lipNodesGeo.setAttribute('color', new THREE.BufferAttribute(lipNodesCol, 3));
    const lipNodesMat = new THREE.PointsMaterial({
      vertexColors: true,
      size: 0.007,
      sizeAttenuation: true,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    const lipNodes = new THREE.Points(lipNodesGeo, lipNodesMat);
    lipNodes.renderOrder = 25;
    lipNodes.visible = false;
    lipNodes.frustumCulled = false;
    scene.add(lipNodes);

    // Key, fill, and rim lights illuminate the head relative to outward face forward
    // so presets and angle sliders rotate cleanly around any cast member.
    const stageKeyLight = new THREE.DirectionalLight(0xfff4e4, 2.2);
    stageKeyLight.position.set(0.8, 2.2, -2.4);
    scene.add(stageKeyLight);
    scene.add(stageKeyLight.target);
    const stageFillLight = new THREE.HemisphereLight(0xd8e8f8, 0x3b2c26, 1.05);
    scene.add(stageFillLight);
    const oralFrontFill = new THREE.DirectionalLight(0xf6eee4, 0.9);
    oralFrontFill.position.set(-1.1, 1.5, -1.8);
    scene.add(oralFrontFill);
    scene.add(oralFrontFill.target);
    const stageRimLight = new THREE.DirectionalLight(0xcfe0ff, 1.25);
    stageRimLight.position.set(1.4, 2.1, 2.0);
    scene.add(stageRimLight);
    scene.add(stageRimLight.target);

    // Reusable procedural 3D Oral Rig (28 sculpted teeth + scalloped gums + articulated tongue).
    // Parented directly to the active SplatCharacter when mounted so head + oral assembly share one transform.
    const oralHandle = buildOralRigHandle({
      enablePicking: false,
      xrayMode: false,
    });
    oralHandle.root.visible = false;
    scene.add(oralHandle.root);
    oralHandleRef.current = oralHandle;

    // Single-pupil opaque 3D Eye assemblies (used ONLY in Eye Mode = '3d-eye')
    const makeSingleEye = () => {
      const root = new THREE.Group();
      root.visible = false;
      const globe = new THREE.Group();
      root.add(globe);

      const scleraGeo = new THREE.SphereGeometry(0.012, 20, 16);
      const scleraMat = new THREE.MeshStandardMaterial({
        color: 0xeae5dc,
        roughness: 0.14,
        metalness: 0.0,
      });
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.renderOrder = 14;
      globe.add(sclera);

      const irisGeo = new THREE.CircleGeometry(0.0058, 20);
      const irisMat = new THREE.MeshStandardMaterial({
        color: 0x3b2a1e,
        roughness: 0.25,
      });
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, 0.0121);
      iris.renderOrder = 15;
      globe.add(iris);

      const pupilGeo = new THREE.CircleGeometry(0.0029, 18);
      const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0b0c });
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.0122);
      pupil.renderOrder = 16;
      globe.add(pupil);

      const glintGeo = new THREE.CircleGeometry(0.001, 12);
      const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(0.0017, 0.0021, 0.0123);
      glint.renderOrder = 17;
      globe.add(glint);

      const lidMat = new THREE.MeshStandardMaterial({
        color: 0x8d644d,
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      // Upper hemisphere eyelid curtain pivots around X to sweep down cleanly over the pupil
      const upperLidGeo = new THREE.SphereGeometry(
        0.0129,
        20,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.56
      );
      const upperLid = new THREE.Mesh(upperLidGeo, lidMat);
      upperLid.renderOrder = 18;
      root.add(upperLid);

      // Lower hemisphere eyelid curtain sweeps up gently for full watertight blinks
      const lowerLidGeo = new THREE.SphereGeometry(
        0.01285,
        20,
        10,
        0,
        Math.PI * 2,
        Math.PI * 0.48,
        Math.PI * 0.52
      );
      const lowerLid = new THREE.Mesh(lowerLidGeo, lidMat);
      lowerLid.renderOrder = 18;
      root.add(lowerLid);

      const disposeEye = () => {
        scleraGeo.dispose();
        scleraMat.dispose();
        irisGeo.dispose();
        irisMat.dispose();
        pupilGeo.dispose();
        pupilMat.dispose();
        glintGeo.dispose();
        glintMat.dispose();
        upperLidGeo.dispose();
        lowerLidGeo.dispose();
        lidMat.dispose();
      };

      return { root, globe, upperLid, lowerLid, lidMat, disposeEye };
    };
    const eye3DL = makeSingleEye();
    const eye3DR = makeSingleEye();
    scene.add(eye3DL.root);
    scene.add(eye3DR.root);

    // Am 21 Generalized Socket Wireframes (visible ONLY in xrayViewMode) + Am 25 highlight markers
    const socketCages = new THREE.Group();
    socketCages.visible = false;
    const makeSocketCage = (radius: number, colorHex: number) =>
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(radius, 1),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          wireframe: true,
          transparent: true,
          opacity: 0.45,
          depthTest: false,
        })
      );
    const eyeSocketL = makeSocketCage(0.017, 0x5eb8e0);
    const eyeSocketR = makeSocketCage(0.017, 0x5eb8e0);
    const shoulderSocketL = makeSocketCage(0.055, 0x6ec382);
    const shoulderSocketR = makeSocketCage(0.055, 0x6ec382);
    const elbowSocketL = makeSocketCage(0.042, 0x6ec382);
    const elbowSocketR = makeSocketCage(0.042, 0x6ec382);
    socketCages.add(eyeSocketL, eyeSocketR, shoulderSocketL, shoulderSocketR, elbowSocketL, elbowSocketR);
    scene.add(socketCages);

    const highlightRingMat = new THREE.MeshBasicMaterial({
      color: 0xe09f3e,
      wireframe: true,
      transparent: true,
      opacity: 0.88,
      depthTest: false,
    });
    const highlightGeo = new THREE.SphereGeometry(0.052, 10, 8);
    const highlightMeshes = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(highlightGeo, highlightRingMat);
      m.visible = false;
      m.renderOrder = 30;
      scene.add(m);
      return m;
    });

    const clock = new THREE.Clock();
    const stride = LIP_RIBBON_COLS + 1;
    let rafId = 0;
    let disposed = false;

    const readBone = (ch: SplatCharacter, name: string, out: THREE.Vector3): boolean => {
      const mat = ch.getBoneWorldMatrix(name);
      if (!mat) return false;
      out.setFromMatrixPosition(mat);
      return true;
    };

    const animate = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      controls.update();
      const ch = activeCharRef.current;
      if (ch) {
        // Update character armature & world matrices FIRST so bone-locked oral/lip overlays
        // and splat skinning ALWAYS read the exact same frame pose (zero 1-frame lag).
        ch.update(dt);
        ch.updateMatrixWorld(true);
        const showBones = showBoneMeshRef.current && activeFacialNamesRef.current.length > 0;
        bonePts.visible = showBones;
        boneLines.visible = showBones;
        gazeLines.visible = showBones;
        if (showBones) {
          const names = activeFacialNamesRef.current;
          const s = sampleRef.current;
          const ex = extrasRef.current;
          let posAttr = bonePtsGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
          let colAttr = bonePtsGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
          if (!posAttr || posAttr.count !== names.length) {
            posAttr = new THREE.BufferAttribute(new Float32Array(names.length * 3), 3);
            colAttr = new THREE.BufferAttribute(new Float32Array(names.length * 3), 3);
            bonePtsGeo.setAttribute('position', posAttr);
            bonePtsGeo.setAttribute('color', colAttr);
          }
          // Real-time muscle heat-map coloring per FACIAL_* bone
          const eyeAct = Math.min(1, Math.hypot(ex.gazeX ?? 0, ex.gazeY ?? 0));
          const blL = ex.blinkLeft ?? s.blink;
          const blR = ex.blinkRight ?? s.blink;
          const sqL = ex.cheekSquintLeft ?? ex.cheekRaise ?? 0;
          const sqR = ex.cheekSquintRight ?? ex.cheekRaise ?? 0;
          const brL = ex.browRaiseLeft ?? s.browRaise;
          const brR = ex.browRaiseRight ?? s.browRaise;
          const lipAct = Math.min(
            1,
            Math.max(
              s.jawOpen,
              ex.smile ?? 0,
              ex.pucker ?? 0,
              ex.mouthFunnel ?? 0,
              ex.mouthPress ?? 0,
              ex.mouthRoll ?? 0
            )
          );
          for (let i = 0; i < names.length; i += 1) {
            const nm = names[i];
            if (readBone(ch, nm, _vA)) {
              posAttr.setXYZ(i, _vA.x, _vA.y, _vA.z);
            }
            let act = 0;
            if (nm.includes('_Eye') && !nm.includes('Eyelid')) act = eyeAct;
            else if (nm.includes('EyelidUpper')) act = nm.includes('_L_') ? blL : blR;
            else if (nm.includes('EyelidLower')) act = nm.includes('_L_') ? Math.max(blL * 0.8, sqL) : Math.max(blR * 0.8, sqR);
            else if (nm.includes('Forehead')) act = Math.max(nm.includes('_L_') ? brL : brR, ex.browDown ?? 0);
            else if (nm.includes('Cheek') || nm.includes('Nasolabial') || nm.includes('Puller'))
              act = nm.includes('_L_') ? Math.max(sqL, Math.abs(ex.lipLiftLeft ?? 0)) : Math.max(sqR, Math.abs(ex.lipLiftRight ?? 0));
            else if (nm.includes('Nose') || nm.includes('Nostril')) act = ex.noseSneer ?? 0;
            else if (nm === 'FACIAL_C_Jaw' || nm === 'FACIAL_C_LowerLipRotation') act = Math.max(s.jawOpen, Math.abs(ex.jawShift ?? 0));
            else if (nm.includes('Lip') || nm.includes('Mouth') || nm.includes('Chin')) act = lipAct;
            // Cool slate-cyan when resting -> bright amber -> coral/magenta under full muscle load
            const a = clamp(act, 0, 1);
            if (colAttr) {
              if (a < 0.5) {
                const t = a * 2;
                colAttr.setXYZ(i, 0.34 + t * 0.62, 0.68 + t * 0.08, 0.86 - t * 0.56);
              } else {
                const t = (a - 0.5) * 2;
                colAttr.setXYZ(i, 0.96 - t * 0.04, 0.76 - t * 0.32, 0.30 + t * 0.36);
              }
            }
          }
          posAttr.needsUpdate = true;
          if (colAttr) colAttr.needsUpdate = true;
          bonePtsMat.size = Math.max(0.0042, 0.0072 * unitScaleRef.current);

          const edges = activeBoneEdgesRef.current;
          if (edges.length > 0) {
            let lineAttr = boneLinesGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
            if (!lineAttr || lineAttr.count !== edges.length * 2) {
              lineAttr = new THREE.BufferAttribute(new Float32Array(edges.length * 6), 3);
              boneLinesGeo.setAttribute('position', lineAttr);
            }
            for (let e = 0; e < edges.length; e += 1) {
              if (readBone(ch, edges[e][0], _vA) && readBone(ch, edges[e][1], _vB)) {
                lineAttr.setXYZ(e * 2, _vA.x, _vA.y, _vA.z);
                lineAttr.setXYZ(e * 2 + 1, _vB.x, _vB.y, _vB.z);
              }
            }
            lineAttr.needsUpdate = true;
          }

          // Update live 3D gaze direction rays projecting from each eye bone (or upper eyelid fallback)
          const hasEyeL =
            readBone(ch, 'FACIAL_L_Eye', _vA) || readBone(ch, 'FACIAL_L_EyelidUpperA', _vA);
          const hasEyeR =
            readBone(ch, 'FACIAL_R_Eye', _vB) || readBone(ch, 'FACIAL_R_EyelidUpperA', _vB);
          const gAttr = gazeLinesGeo.getAttribute('position') as THREE.BufferAttribute;
          if (hasEyeL && hasEyeR) {
            const us = unitScaleRef.current;
            const rayLen = 0.095 * us;
            _vAxisR.subVectors(_vB, _vA).normalize();
            const hasTop =
              readBone(ch, 'FACIAL_C_ForeheadMid', _vHeadTop) ||
              readBone(ch, 'FACIAL_L_ForeheadMid', _vHeadTop);
            const hasBot = readBone(ch, 'FACIAL_C_Jaw', _vHeadBot);
            if (hasTop && hasBot) {
              _vAxisU.subVectors(_vHeadTop, _vHeadBot).normalize();
            } else {
              _vAxisU.set(0, 1, 0);
            }
            _vAxisF.crossVectors(_vAxisU, _vAxisR).normalize();
            if (readBone(ch, 'head', _vMid) || readBone(ch, 'neck_01', _vMid)) {
              const eyeMid = _vPt.copy(_vA).lerp(_vB, 0.5);
              if (_vAxisF.dot(eyeMid.sub(_vMid)) < 0) _vAxisF.negate();
            }
            const gx = (ex.gazeX ?? 0) * 0.45;
            const gy = (ex.gazeY ?? 0) * 0.34;
            _vPt2.copy(_vAxisF).addScaledVector(_vAxisR, gx).addScaledVector(_vAxisU, gy).normalize();
            gAttr.setXYZ(0, _vA.x, _vA.y, _vA.z);
            gAttr.setXYZ(1, _vA.x + _vPt2.x * rayLen, _vA.y + _vPt2.y * rayLen, _vA.z + _vPt2.z * rayLen);
            gAttr.setXYZ(2, _vB.x, _vB.y, _vB.z);
            gAttr.setXYZ(3, _vB.x + _vPt2.x * rayLen, _vB.y + _vPt2.y * rayLen, _vB.z + _vPt2.z * rayLen);
            gAttr.needsUpdate = true;
          } else {
            gazeLines.visible = false;
          }
        }

        // Update real-time 8-bone Catmull-Rom 3D Lip Spline Mesh from actual rig bone positions
        const wantLips =
          showLipMeshRef.current &&
          readBone(ch, 'FACIAL_L_LipCorner', _vCL) &&
          readBone(ch, 'FACIAL_R_LipCorner', _vCR);
        lipSurface.visible = wantLips;
        lipWire.visible = wantLips;
        lipNodes.visible = wantLips;
        if (wantLips) {
          const us = unitScaleRef.current;
          const s = sampleRef.current;
          const ex = extrasRef.current;
          const hasUC = readBone(ch, 'FACIAL_C_LipUpper', _vUC);
          const hasLC = readBone(ch, 'FACIAL_C_LipLower', _vLC);
          _vMid.copy(_vCL).lerp(_vCR, 0.5);
          _vAxisR.subVectors(_vCR, _vCL);
          const mouthW = Math.max(0.025 * us, _vAxisR.length());
          _vAxisR.normalize();

          // Align UP axis to actual head orientation (brow -> jaw) so lip thickness tracks idle head tilts
          const hasTop =
            readBone(ch, 'FACIAL_C_ForeheadMid', _vHeadTop) ||
            readBone(ch, 'FACIAL_L_ForeheadMid', _vHeadTop);
          const hasBot = readBone(ch, 'FACIAL_C_Jaw', _vHeadBot);
          if (hasTop && hasBot) {
            _vAxisU.subVectors(_vHeadTop, _vHeadBot);
            const dotR = _vAxisU.dot(_vAxisR);
            _vAxisU.addScaledVector(_vAxisR, -dotR).normalize();
          } else {
            _vAxisU.set(0, 1, 0);
          }
          _vAxisF.crossVectors(_vAxisU, _vAxisR).normalize();
          if (hasBot) {
            _vPt.subVectors(_vMid, _vHeadBot);
            if (_vAxisF.dot(_vPt) < 0) _vAxisF.negate();
          }

          const lipThick = Math.max(0.004 * us, mouthW * 0.145);
          const openGap = (0.0015 + s.jawOpen * 0.017) * us;
          const puckerAmt = ex.pucker ?? 0;
          const protAmt = ex.lipProtrusion ?? puckerAmt * 0.6;
          const bowAmt = ex.upperBow ?? 0;
          const twistAmt = ex.lipTwist ?? 0;

          if (!hasUC) {
            _vUC
              .copy(_vMid)
              .addScaledVector(_vAxisR, twistAmt * 0.003 * us)
              .addScaledVector(_vAxisU, lipThick * 0.42 + openGap * 0.36 + bowAmt * 0.0025 * us)
              .addScaledVector(_vAxisF, lipThick * 0.38 + protAmt * 0.0045 * us);
          }
          if (!hasLC) {
            _vLC
              .copy(_vMid)
              .addScaledVector(_vAxisR, twistAmt * 0.003 * us)
              .addScaledVector(_vAxisU, -(lipThick * 0.42 + openGap * 0.64))
              .addScaledVector(_vAxisF, lipThick * 0.34 + protAmt * 0.0045 * us);
          }
          if (!readBone(ch, 'FACIAL_L_LipUpperOuter', _vUL)) {
            _vUL
              .copy(_vCL)
              .lerp(_vUC, 0.5)
              .addScaledVector(_vAxisU, lipThick * 0.18 + openGap * 0.12)
              .addScaledVector(_vAxisF, lipThick * 0.16 + protAmt * 0.0028 * us);
          }
          if (!readBone(ch, 'FACIAL_R_LipUpperOuter', _vUR)) {
            _vUR
              .copy(_vCR)
              .lerp(_vUC, 0.5)
              .addScaledVector(_vAxisU, lipThick * 0.18 + openGap * 0.12)
              .addScaledVector(_vAxisF, lipThick * 0.16 + protAmt * 0.0028 * us);
          }
          if (!readBone(ch, 'FACIAL_L_LipLowerOuter', _vLL)) {
            _vLL
              .copy(_vCL)
              .lerp(_vLC, 0.5)
              .addScaledVector(_vAxisU, -(lipThick * 0.16 + openGap * 0.22))
              .addScaledVector(_vAxisF, lipThick * 0.14 + protAmt * 0.0028 * us);
          }
          if (!readBone(ch, 'FACIAL_R_LipLowerOuter', _vLR)) {
            _vLR
              .copy(_vCR)
              .lerp(_vLC, 0.5)
              .addScaledVector(_vAxisU, -(lipThick * 0.16 + openGap * 0.22))
              .addScaledVector(_vAxisF, lipThick * 0.14 + protAmt * 0.0028 * us);
          }

          // Update 8 spline anchor node dots
          const nAttr = lipNodesGeo.getAttribute('position') as THREE.BufferAttribute;
          nAttr.setXYZ(0, _vCL.x, _vCL.y, _vCL.z);
          nAttr.setXYZ(1, _vCR.x, _vCR.y, _vCR.z);
          nAttr.setXYZ(2, _vUL.x, _vUL.y, _vUL.z);
          nAttr.setXYZ(3, _vUC.x, _vUC.y, _vUC.z);
          nAttr.setXYZ(4, _vUR.x, _vUR.y, _vUR.z);
          nAttr.setXYZ(5, _vLL.x, _vLL.y, _vLL.z);
          nAttr.setXYZ(6, _vLC.x, _vLC.y, _vLC.z);
          nAttr.setXYZ(7, _vLR.x, _vLR.y, _vLR.z);
          nAttr.needsUpdate = true;
          lipNodesMat.size = Math.max(0.004, 0.007 * us);

          const pAttr = lipGeo.getAttribute('position') as THREE.BufferAttribute;
          const smileVal = ex.smile ?? 0;
          const openVal = s.jawOpen;
          if (openVal > 0.15) {
            lipMat.color.setHex(0xe09f3e);
            lipWireMat.color.setHex(0xf4b74a);
            lipMat.opacity = 0.34;
          } else if (smileVal > 0.3) {
            lipMat.color.setHex(0x5eb8e0);
            lipWireMat.color.setHex(0x88cef0);
            lipMat.opacity = 0.29;
          } else {
            lipMat.color.setHex(0xe07a9b);
            lipWireMat.color.setHex(0xf0a6bd);
            lipMat.opacity = 0.25;
          }

          const funnelAmt = ex.mouthFunnel ?? 0;
          const pressAmt = ex.mouthPress ?? 0;
          const rollU = ex.mouthRollUpper ?? ex.mouthRoll ?? 0;
          const rollL = ex.mouthRollLower ?? ex.mouthRoll ?? 0;
          const shrugU = ex.mouthShrugUpper ?? 0;
          const shrugL = ex.mouthShrugLower ?? 0;
          const upReveal = ex.mouthUpperUp ?? 0;
          const dnReveal = ex.mouthLowerDown ?? 0;

          for (let c = 0; c <= LIP_RIBBON_COLS; c += 1) {
            const t = c / LIP_RIBBON_COLS;
            const arch = Math.sin(t * Math.PI);
            // Precise vermilion shaping: Cupid's bow, funnel O rounding, press compression & separate U/L roll-in
            const bowDip = Math.exp(-Math.pow((t - 0.5) / 0.08, 2)) * 0.16;
            const bowPeaks =
              (Math.exp(-Math.pow((t - 0.38) / 0.07, 2)) +
                Math.exp(-Math.pow((t - 0.62) / 0.07, 2))) *
              (0.14 + Math.max(0, bowAmt) * 0.18);
            const upperThin = Math.max(0.36, 1 - pressAmt * 0.34 - rollU * 0.54);
            const lowerThin = Math.max(0.36, 1 - pressAmt * 0.34 - rollL * 0.54);
            const upperScale = Math.max(
              0.12,
              arch * (1 + bowPeaks - bowDip + funnelAmt * 0.16 + shrugU * 0.14 + upReveal * 0.12) * upperThin
            );
            const lowerScale = Math.max(
              0.12,
              arch * (1.12 + puckerAmt * 0.18 + funnelAmt * 0.22 + shrugL * 0.16 + dnReveal * 0.12) * lowerThin
            );
            const outZU = (0.28 + protAmt * 0.22 + funnelAmt * 0.18 + shrugU * 0.16 - rollU * 0.30) * arch;
            const outZL = (0.30 + protAmt * 0.22 + funnelAmt * 0.18 + shrugL * 0.18 - rollL * 0.32) * arch;

            // Upper 5-bone Catmull-Rom spline (inner -> outer vermilion border)
            evalCatmullRom5(t, _vCL, _vUL, _vUC, _vUR, _vCR, _vPt);
            pAttr.setXYZ(stride + c, _vPt.x, _vPt.y, _vPt.z);
            _vPt2.copy(_vPt)
              .addScaledVector(_vAxisU, lipThick * upperScale)
              .addScaledVector(_vAxisF, lipThick * outZU);
            pAttr.setXYZ(c, _vPt2.x, _vPt2.y, _vPt2.z);

            // Lower 5-bone Catmull-Rom spline (inner -> outer vermilion border)
            evalCatmullRom5(t, _vCL, _vLL, _vLC, _vLR, _vCR, _vPt);
            const base = stride * 2;
            pAttr.setXYZ(base + c, _vPt.x, _vPt.y, _vPt.z);
            _vPt2.copy(_vPt)
              .addScaledVector(_vAxisU, -lipThick * lowerScale)
              .addScaledVector(_vAxisF, lipThick * outZL);
            pAttr.setXYZ(base + stride + c, _vPt2.x, _vPt2.y, _vPt2.z);
          }
          pAttr.needsUpdate = true;
        }

        // Update live mounted 3D Oral Rig (teeth + scalloped gums + articulated tongue)
        // Rigidly locked to the active head bone inside the character's own transform hierarchy.
        const oralCfg = oralRigRef.current;
        const sNow = sampleRef.current;
        const liveJawDeg = Math.min(
          15,
          Math.max(0, sNow.jawOpen * JAW_WORKING_MAX_DEG * gainRef.current)
        );
        // Never display teeth or tongue when the mouth is closed in normal render.
        // In explicit X-Ray Check view mode, keep the full arch visible inside the head volume for seating verification.
        const mouthOpenEnough = sNow.jawOpen > 0.06 || liveJawDeg > 1.0;
        const showOral = (showOralRigRef.current && mouthOpenEnough) || xrayViewModeRef.current;

        // Keep key, fill, and rim lights aligned with the outward face direction & active preset angles.
        _vLightFwd.copy(faceForwardRef.current);
        if (_vLightFwd.lengthSq() < 1e-6) _vLightFwd.set(0, 0, -1);
        _vLightFwd.normalize();
        _vLightRight.set(-_vLightFwd.z, 0, _vLightFwd.x).normalize();
        _vLightTarget.copy(controls.target);

        const applyLightAngles = (
          light: THREE.DirectionalLight,
          cfg: LightAngleConfig,
          dist: number
        ) => {
          const az = cfg.azimuthDeg * DEG_TO_RAD;
          const el = cfg.elevationDeg * DEG_TO_RAD;
          const cosEl = Math.cos(el);
          const fwdAmt = Math.cos(az) * cosEl * dist;
          const rightAmt = Math.sin(az) * cosEl * dist;
          const upAmt = Math.sin(el) * dist;
          light.target.position.copy(_vLightTarget);
          light.target.updateMatrixWorld();
          light.position
            .copy(_vLightTarget)
            .addScaledVector(_vLightFwd, fwdAmt)
            .addScaledVector(_vLightRight, rightAmt);
          light.position.y += upAmt;
          light.intensity = cfg.intensity;
          light.color.set(cfg.color);
        };

        const activeLights = lightingConfigRef.current;
        stageFillLight.intensity = activeLights.hemiIntensity;
        applyLightAngles(stageKeyLight, activeLights.key, 2.55);
        applyLightAngles(oralFrontFill, activeLights.fill, 2.15);
        applyLightAngles(stageRimLight, activeLights.rim, 2.65);

        // Ensure oralHandle.root stays parented to the active character so both share one transform.
        if (oralHandle.root.parent !== ch) {
          ch.add(oralHandle.root);
        }

        // Cache the rest-pose oral-to-head transform PER CAST MEMBER & CHARACTER INSTANCE
        // using the skull-stable anatomical face basis (LipCorner L/R + Eye L/R) — NEVER
        // head-bone origin, which caused Bradley's cheek-floating drift at 3/4 turn & −15° jaw.
        const activeCastIdNow = headIdRef.current;
        const castProfile = getCastOralProfile(activeCastIdNow, headNameRef.current);
        let mountCache = oralMountCacheRef.current;
        if (mountCache && (mountCache.castId !== activeCastIdNow || mountCache.charRef !== ch)) {
          mountCache = null;
          oralMountCacheRef.current = null;
        }
        if (
          !mountCache &&
          sNow.jawOpen <= 0.04 &&
          sNow.mouthWide <= 0.04 &&
          (extrasRef.current.pucker ?? 0) <= 0.04 &&
          (extrasRef.current.mouthFunnel ?? 0) <= 0.04 &&
          readBone(ch, 'FACIAL_L_LipCorner', _vCL) &&
          readBone(ch, 'FACIAL_R_LipCorner', _vCR)
        ) {
          const headBoneName = ch.getBoneWorldMatrix('head')
            ? 'head'
            : ch.getBoneWorldMatrix('Head')
              ? 'Head'
              : 'neck_01';
          const headMat = ch.getBoneWorldMatrix(headBoneName);
          if (headMat) {
            const us = unitScaleRef.current;
            const hasEyeL = readBone(ch, 'FACIAL_L_Eye', _vA);
            const hasEyeR = readBone(ch, 'FACIAL_R_Eye', _vB);
            const hasLipUpper = readBone(ch, 'FACIAL_C_LipUpper', _vUC);
            const hasLipLower = readBone(ch, 'FACIAL_C_LipLower', _vLC);
            const seatSource: 'lip-landmarks' | 'profile-fallback' =
              hasLipUpper && hasLipLower ? 'lip-landmarks' : 'profile-fallback';
            const basis = buildAnatomicalFaceBasis(
              _vCL,
              _vCR,
              hasEyeL ? _vA : null,
              hasEyeR ? _vB : null,
              hasLipUpper ? _vUC : null,
              faceForwardRef.current,
              us,
              hasLipLower ? _vLC : null
            );
            if (basis) {
              _mOral.makeBasis(basis.axisR, basis.axisU, basis.axisF);
              _qOralRot.setFromRotationMatrix(_mOral);
              const targetArchW = basis.lipSpanWorld * castProfile.archFillRatio;
              const restArchWidthMm = Math.max(30, oralCfg.teeth.archWidthMm);
              const restArchScale = targetArchW / restArchWidthMm;
              _vOralScale.set(restArchScale, restArchScale, restArchScale);
              _mOralWorld.compose(basis.origin, _qOralRot, _vOralScale);

              _mHeadNow.copy(headMat);
              _mHeadInv.copy(_mHeadNow).invert();
              const localInHead = new THREE.Matrix4().multiplyMatrices(_mHeadInv, _mOralWorld);
              mountCache = {
                castId: activeCastIdNow,
                charRef: ch,
                headBoneName,
                localInHead,
                restArchScale,
                restArchWidthMm,
                seatSource,
                incisorFrontZMm: null,
              };
              oralMountCacheRef.current = mountCache;
            }
          }
        }

        const headMatLive = mountCache ? ch.getBoneWorldMatrix(mountCache.headBoneName) : null;
        const hasMouthFrame = Boolean(showOral && mountCache && headMatLive);
        oralHandle.root.visible = hasMouthFrame;
        if (hasMouthFrame && mountCache && headMatLive) {
          const ex = extrasRef.current;
          // Amendment 16 (Lotty canon freeze) + Amendment 23 (per-cast mount) + Amendment 28 (lip-line re-seat)
          const isLotty = activeCastIdNow === 'lotty';
          const baseOralCfg = freezeLottyCanonTeeth(oralCfg);
          const faultOffsetZ = debugOralOffsetZRef.current || 0;
          const mountScale = clamp(castProfile.scale, 0.5, 1.4);
          // Derive seat Z from actual mounted upper central incisors so they sit 4.0 mm behind
          // the closed lip line (target band: 3–5 mm) without touching frozen tooth geometry.
          const measuredIncisorZ =
            mountCache.incisorFrontZMm ?? measureUpperIncisorFrontZMm(oralHandle);
          const derivedSeatZ =
            mountCache.seatSource === 'lip-landmarks'
              ? clamp(-(4.0 + measuredIncisorZ) * mountScale, -14, -5)
              : isLotty
                ? CANON_LOTTY_SEAT_Z_MM
                : castProfile.seatZMm;
          const seatZ = derivedSeatZ + faultOffsetZ;
          _vUserPos.set(castProfile.offsetXMm, castProfile.offsetYMm, seatZ);
          _qOralPitch.setFromAxisAngle(_vEulerX, (castProfile.pitchDeg * Math.PI) / 180);
          _vUserScale.set(mountScale, mountScale, mountScale);
          _mUserOffset.compose(_vUserPos, _qOralPitch, _vUserScale);

          _mOralWorld
            .copy(headMatLive)
            .multiply(mountCache.localInHead)
            .multiply(_mUserOffset);

          // Convert world matrix into character-local space so parented oral rig tracks ch seamlessly.
          _mCharInv.copy(ch.matrixWorld).invert();
          _mOralInChar.multiplyMatrices(_mCharInv, _mOralWorld);
          _mOralInChar.decompose(
            oralHandle.root.position,
            oralHandle.root.quaternion,
            oralHandle.root.scale
          );
          oralHandle.root.updateMatrixWorld(true);

          const liveTongue = modulateTongueForExpression(baseOralCfg.tongue, {
            jawOpen: sNow.jawOpen,
            mouthWide: sNow.mouthWide,
            smile: ex.smile ?? 0,
            mouthFunnel: ex.mouthFunnel ?? 0,
            pucker: ex.pucker ?? 0,
            jawShift: ex.jawShift ?? 0,
          });
          // Drive tongueOut request into update() where the hard pose-space clamp stops it at incisors.
          const tOut = clamp(ex.tongueOut ?? 0, 0, 1);
          if (tOut > 0.04) {
            liveTongue.tipZ = clamp(liveTongue.tipZ + tOut * 0.8, -1, 1);
            liveTongue.tipY = clamp(liveTongue.tipY - tOut * 0.2, -1, 1);
          }
          // Normal render ALWAYS uses depth-tested occlusion so teeth never poke through lips/cheeks.
          // Explicit X-Ray Check view mode lets the user verify closed-mouth arch seating inside the head volume.
          const stageOralCfg: OralRigConfig = {
            ...baseOralCfg,
            mount: { ...baseOralCfg.mount, offsetZMm: seatZ, xrayMode: Boolean(xrayViewModeRef.current) },
          };
          oralHandle.update(stageOralCfg, liveJawDeg, liveTongue, null);
          if (mountCache.incisorFrontZMm === null) {
            mountCache.incisorFrontZMm = measureUpperIncisorFrontZMm(oralHandle);
          }
          // Never draw Oral Studio helper domes or amber lip rings over a real character face
          oralHandle.palateGuide.visible = false;
          oralHandle.lipGuide.visible = false;

          // Amendment 23 + Amendment 28 Rule 1 — Strict three-camera (FRONT / PROFILE / 3/4)
          // RENDER-SPACE containment check at both jaw 0° and jaw −15°.
          renderCheckTickRef.current += 1;
          const isExtremeJaw = liveJawDeg >= 10 || liveJawDeg <= 0.5;
          const hasFault = Math.abs(faultOffsetZ) > 0.1;
          const shouldSampleRender =
            isExtremeJaw || hasFault || renderCheckTickRef.current % 6 === 0;

          if (
            shouldSampleRender &&
            readBone(ch, 'FACIAL_L_LipCorner', _vCL) &&
            readBone(ch, 'FACIAL_R_LipCorner', _vCR)
          ) {
            const hasEyeL = readBone(ch, 'FACIAL_L_Eye', _vA);
            const hasEyeR = readBone(ch, 'FACIAL_R_Eye', _vB);
            const hasLipUpper = readBone(ch, 'FACIAL_C_LipUpper', _vUC);
            const hasLipLower = readBone(ch, 'FACIAL_C_LipLower', _vLC);
            const liveBasis = buildAnatomicalFaceBasis(
              _vCL,
              _vCR,
              hasEyeL ? _vA : null,
              hasEyeR ? _vB : null,
              hasLipUpper ? _vUC : null,
              faceForwardRef.current,
              unitScaleRef.current,
              hasLipLower ? _vLC : null
            );
            if (liveBasis) {
              const camDir = _vPt.subVectors(camera.position, liveBasis.origin);
              camDir.y = 0;
              const fHoriz = _vPt2.set(liveBasis.axisF.x, 0, liveBasis.axisF.z);
              let headYawDeg = 0;
              if (camDir.lengthSq() > 1e-6 && fHoriz.lengthSq() > 1e-6) {
                camDir.normalize();
                fHoriz.normalize();
                const dot = clamp(camDir.dot(fHoriz), -1, 1);
                const crossY = camDir.x * fHoriz.z - camDir.z * fHoriz.x;
                headYawDeg = Math.round(((Math.atan2(crossY, dot) * 180) / Math.PI));
              }

              const check = verifyOralThreeAngleContainment(oralHandle, liveBasis, {
                teethConfig: baseOralCfg.teeth,
                expectedSeatZMm: derivedSeatZ / mountScale,
                expectedOffsetXMm: castProfile.offsetXMm / mountScale,
                expectedOffsetYMm: castProfile.offsetYMm / mountScale,
              });

              const fOk = check.angles.front.ok;
              const pOk = check.angles.profile.ok;
              const tqOk = check.angles.threeQuarter.ok;
              const allContained = fOk && pOk && tqOk && check.renderSpaceOk;
              const verdictKey = `${activeCastIdNow}|${check.poseSpaceOk}|${fOk}|${pOk}|${tqOk}|${Math.round(check.maxDeviationMm)}|${hasFault}|${Math.round(liveJawDeg)}`;
              if (verdictKey !== lastContainmentEmitRef.current) {
                lastContainmentEmitRef.current = verdictKey;
                const verdict: CastContainmentVerdict = {
                  castId: activeCastIdNow,
                  castName: headNameRef.current,
                  poseSpaceOk: check.poseSpaceOk,
                  poseEscapedCount: check.poseEscapedCount,
                  poseNote: check.poseSpaceOk
                    ? '0 escaped in pose-space'
                    : `${check.poseEscapedCount} escaped in pose-space`,
                  renderSpaceOk: allContained,
                  renderEscapedCount: check.renderEscapedCount,
                  renderNote: allContained
                    ? `contained · FRONT ✓ · PROFILE ✓ · 3/4 ✓ (incisors ${check.incisorBehindLipMm.toFixed(1)} mm behind lip)`
                    : `FAIL (${check.reason ?? 'outside pocket'}) @ jaw -${liveJawDeg.toFixed(1)}°, yaw ${headYawDeg}°`,
                  contained: allContained,
                  maxDeviationMm: check.maxDeviationMm,
                  worstJawDeg: -Math.round(liveJawDeg * 10) / 10,
                  worstHeadYawDeg: headYawDeg,
                  worstReason: allContained ? null : check.reason,
                  samplesChecked: renderCheckTickRef.current,
                  faultInjected: hasFault,
                  testedAt: Date.now(),
                  angles: check.angles,
                  incisorBehindLipMm: check.incisorBehindLipMm,
                  seatSource: mountCache.seatSource,
                };
                if (!hasFault) saveCastContainmentVerdict(verdict);
                onContainmentCheckRef.current?.(verdict);
              }

              // Rule 2 Gate: hide oral assembly in normal render if ANY of the 3 angles failed (body only, mouth closed).
              if (!allContained && !xrayViewModeRef.current && !hasFault) {
                oralHandle.root.visible = false;
              }
            }
          }
        }

        // Update single-pupil opaque 3D Eye assemblies when Eye Mode === '3d-eye'
        const mmNow = extrasRef.current.muscleMap ?? DEFAULT_MUSCLE_MAP;
        const use3DEye =
          mmNow.eyeMode === '3d-eye' &&
          readBone(ch, 'FACIAL_L_Eye', _vA) &&
          readBone(ch, 'FACIAL_R_Eye', _vB);
        eye3DL.root.visible = use3DEye;
        eye3DR.root.visible = use3DEye;
        if (use3DEye) {
          const us = unitScaleRef.current;
          const s = sampleRef.current;
          const ex = extrasRef.current;
          const blL = clamp(ex.blinkLeft ?? s.blink, 0, 1);
          const blR = clamp(ex.blinkRight ?? s.blink, 0, 1);
          const gX = clamp(ex.gazeX ?? 0, -1, 1) * (mmNow.invertEyeX ? -1 : 1);
          const gY = clamp(ex.gazeY ?? 0, -1, 1) * (mmNow.invertEyeY ? -1 : 1);
          const eyeYawRad = (clamp(gX * 26 * mmNow.eyeYawGain, -32, 32) * Math.PI) / 180;
          const eyePitchRad = (clamp(gY * 18 * mmNow.eyePitchGain, -24, 24) * Math.PI) / 180;

          _vAxisR.subVectors(_vB, _vA).normalize();
          const hasTop =
            readBone(ch, 'FACIAL_C_ForeheadMid', _vHeadTop) ||
            readBone(ch, 'FACIAL_L_ForeheadMid', _vHeadTop);
          const hasBot = readBone(ch, 'FACIAL_C_Jaw', _vHeadBot);
          if (hasTop && hasBot) {
            _vAxisU.subVectors(_vHeadTop, _vHeadBot);
            _vAxisU.addScaledVector(_vAxisR, -_vAxisU.dot(_vAxisR)).normalize();
          } else {
            _vAxisU.set(0, 1, 0);
          }
          _vAxisF.crossVectors(_vAxisU, _vAxisR).normalize();
          if (readBone(ch, 'head', _vMid) || readBone(ch, 'neck_01', _vMid)) {
            _vPt.copy(_vA).lerp(_vB, 0.5).sub(_vMid);
            if (_vAxisF.dot(_vPt) < 0) _vAxisF.negate();
          }
          _mEye.makeBasis(_vAxisR, _vAxisU, _vAxisF);

          const eScale = us * clamp(mmNow.eyeDomeScale ?? 1, 0.55, 1.8);
          const eOffY = (mmNow.eyeOffsetY ?? 0) * 0.001 * us;
          const eOffZ = (mmNow.eyeOffsetZ ?? 0.4) * 0.001 * us;
          const skinColor = mmNow.eyeSkinHex || '#8d644d';

          const placeEye = (
            rig: typeof eye3DL,
            anchor: THREE.Vector3,
            blinkAmt: number
          ) => {
            rig.root.quaternion.setFromRotationMatrix(_mEye);
            rig.root.position
              .copy(anchor)
              .addScaledVector(_vAxisU, eOffY)
              .addScaledVector(_vAxisF, eOffZ);
            rig.root.scale.set(eScale, eScale, eScale);
            rig.globe.rotation.set(-eyePitchRad, eyeYawRad, 0);
            rig.lidMat.color.set(skinColor);
            // Open resting angle (-62° back behind equator) -> closed (+10° covering pupil)
            rig.upperLid.rotation.x = (-62 + blinkAmt * 72 * mmNow.blinkGain) * (Math.PI / 180);
            rig.lowerLid.rotation.x = (46 - blinkAmt * 42 * mmNow.lowerLidGain) * (Math.PI / 180);
          };
          placeEye(eye3DL, _vA, blL);
          placeEye(eye3DR, _vB, blR);
        }

        // Am 21 Eye & Joint Socket Cages (strictly shown in xrayViewMode)
        const showSockets = Boolean(xrayViewModeRef.current);
        socketCages.visible = showSockets;
        if (showSockets) {
          const us = unitScaleRef.current;
          const placeSocket = (mesh: THREE.Mesh, boneName: string, scale = 1) => {
            if (readBone(ch, boneName, _vPt)) {
              mesh.visible = true;
              mesh.position.copy(_vPt);
              mesh.scale.setScalar(us * scale);
            } else {
              mesh.visible = false;
            }
          };
          placeSocket(eyeSocketL, 'FACIAL_L_Eye', 1);
          placeSocket(eyeSocketR, 'FACIAL_R_Eye', 1);
          placeSocket(shoulderSocketL, 'upperarm_l', 1);
          placeSocket(shoulderSocketR, 'upperarm_r', 1);
          placeSocket(elbowSocketL, 'lowerarm_l', 1);
          placeSocket(elbowSocketR, 'lowerarm_r', 1);
        }

        // Am 25 & §10 Live Highlight Halos (fades naturally via caller's <1s highlight list)
        const hl = highlightBonesRef.current ?? [];
        for (let hi = 0; hi < highlightMeshes.length; hi += 1) {
          const mesh = highlightMeshes[hi];
          const bName = hl[hi];
          if (bName && readBone(ch, bName, _vPt)) {
            mesh.visible = true;
            mesh.position.copy(_vPt);
            mesh.scale.setScalar(unitScaleRef.current);
          } else {
            mesh.visible = false;
          }
        }
      } else {
        bonePts.visible = false;
        boneLines.visible = false;
        gazeLines.visible = false;
        lipSurface.visible = false;
        lipWire.visible = false;
        lipNodes.visible = false;
        oralHandle.root.visible = false;
        eye3DL.root.visible = false;
        eye3DR.root.visible = false;
        socketCages.visible = false;
        for (const m of highlightMeshes) m.visible = false;
      }
      engine.camera = camera;
      engine.update(dt);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    onStageApiRef.current?.({
      captureFrameWithPose(nextBodyPose, nextSway, targetCanvas, nextPelvisT = null) {
        const ch = activeCharRef.current;
        if (!ch || disposed) return false;
        bodyPoseRef.current = nextBodyPose;
        pelvisSwayRef.current = nextSway;
        pelvisTRef.current = nextPelvisT;
        ch.armature.forcePoseRefresh();
        ch.update(1 / 24);
        engine.camera = camera;
        engine.update(0);
        renderer.render(scene, camera);

        const src = renderer.domElement;
        if (src.width < 2 || src.height < 2) return false;
        const ctx = targetCanvas.getContext('2d');
        if (!ctx) return false;
        ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
        ctx.drawImage(src, 0, 0, targetCanvas.width, targetCanvas.height);
        return true;
      },
      hasCharacter() {
        return Boolean(activeCharRef.current);
      },
      getCanvasSize() {
        return { width: renderer.domElement.width, height: renderer.domElement.height };
      },
    });

    const onDblClick = () => applyCameraPreset('body');
    renderer.domElement.addEventListener('dblclick', onDblClick);

    let resizeRaf = 0;
    let lastW = 0;
    let lastH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    ro.observe(container);

    return () => {
      disposed = true;
      onStageApiRef.current?.(null);
      cancelAnimationFrame(rafId);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      controls.dispose();
      bonePtsGeo.dispose();
      bonePtsMat.dispose();
      boneLinesGeo.dispose();
      boneLinesMat.dispose();
      gazeLinesGeo.dispose();
      gazeLinesMat.dispose();
      lipGeo.dispose();
      lipMat.dispose();
      lipWireGeo.dispose();
      lipWireMat.dispose();
      lipNodesGeo.dispose();
      lipNodesMat.dispose();
      for (const m of socketCages.children) {
        if (m instanceof THREE.Mesh) {
          m.geometry.dispose();
          if (m.material instanceof THREE.Material) m.material.dispose();
        }
      }
      highlightGeo.dispose();
      highlightRingMat.dispose();
      if (oralHandle.root.parent && oralHandle.root.parent !== scene) {
        scene.add(oralHandle.root);
      }
      oralHandle.dispose();
      oralHandleRef.current = null;
      SplatQuality.depthWriteAlpha = 0;
      eye3DL.disposeEye();
      eye3DR.disposeEye();
      if (activeCharRef.current) {
        activeCharRef.current.dispose();
        scene.remove(activeCharRef.current);
        activeCharRef.current = null;
      }
      engine.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Camera framing updates
  useEffect(() => {
    applyCameraPreset(cameraMode);
  }, [cameraMode, resetSignal]);

  // Load standing-idle.glb via SplatClipLoader (from user-attached file OR auto-probed URL)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    let cancelled = false;

    const attachIdleToActive = (clip: SplatClip, label: string) => {
      activeClipRef.current = clip;
      idleSourceLabelRef.current = label;
      const ch = activeCharRef.current;
      if (ch) {
        ch.play(clip, { loop: true });
        ch.armature.forcePoseRefresh();
        applyCameraPreset(cameraModeRef.current);
      }
      const channels = clip.numBones * 2;
      setReport((prev) => ({
        ...prev,
        idleLoaded: true,
        idleLabel: label,
        idleFrames: clip.numFrames,
        idleBones: clip.numBones,
        idleChannels: channels,
      }));
    };

    const loadIdle = async () => {
      const loader = new SplatClipLoader().setEngine(engine);

      if (idleFile) {
        try {
          setLoadingText(`Decoding ${idleFile.name}...`);
          const clip = await loader.parseAsync(idleFile.buffer.slice(0), idleFile.name);
          if (!cancelled) attachIdleToActive(clip, idleFile.name);
        } catch (err) {
          if (!cancelled) {
            const msg = `Failed to load clip ${idleFile.name}: ${
              err instanceof Error ? err.message : String(err)
            }`;
            setReport((prev) => ({ ...prev, idleLoaded: false, error: msg }));
          }
        } finally {
          if (!cancelled) setLoadingText(null);
        }
        return;
      }

      // Probe standard local paths if the file is placed under /public
      for (const url of STANDING_IDLE_URLS) {
        try {
          const res = await fetch(url, { method: 'HEAD' });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const clip = await loader.loadAsync(url);
          if (!cancelled) attachIdleToActive(clip, url);
          return;
        } catch {
          // Try next path
        }
      }
    };

    loadIdle();
    return () => {
      cancelled = true;
    };
  }, [idleFile]);

  // Load selected Pinoc .vsplat via VSplatLoader & install exact poseModifier contract
  useEffect(() => {
    const engine = engineRef.current;
    const scene = sceneRef.current;
    if (!engine || !scene) return;
    let cancelled = false;

    const clearCurrentChar = () => {
      oralMountCacheRef.current = null;
      const oral = oralHandleRef.current;
      if (oral && oral.root.parent && oral.root.parent !== scene) {
        oral.root.visible = false;
        scene.add(oral.root);
      }
      if (activeCharRef.current) {
        activeCharRef.current.armature.poseModifier = null;
        scene.remove(activeCharRef.current);
        activeCharRef.current.dispose();
        activeCharRef.current = null;
        onRigRestReadyRef.current?.(null);
      }
    };

    const mountCharacter = (character: SplatCharacter, sourceLabel: string) => {
      if (cancelled) {
        character.dispose();
        return;
      }
      clearCurrentChar();

      const armature = character.armature;
      const rigNames = armature.rigBoneNames;
      const facialCount = rigNames.filter((n) => n.startsWith('FACIAL_')).length;
      const indices = resolveFacialDriverIndices(armature);
      const bodyIndices = resolveBodyDriverIndices(armature);
      const restSnapshot = buildRigRestSnapshot(
        rigNames,
        armature.skeleton.parents,
        armature.skeleton.bindT,
        armature.skeleton.bindR,
        armature.skeleton.restPose?.positions,
        armature.skeleton.restPose?.rotations
      );
      onRigRestReadyRef.current?.(restSnapshot);
      activeFacialNamesRef.current = indices.facialBoneNames;
      const rigSet = new Set(rigNames);
      activeBoneEdgesRef.current = RIG_BONE_MESH_EDGES.filter(
        ([a, b]) => rigSet.has(a) && rigSet.has(b)
      ).map(([a, b]) => [a, b]);

      // Install EXACT Kumsenye poseModifier using rigBoneNames indices ONLY.
      // Body runs FIRST (idle fills untracked bones), additive Breath runs SECOND (Am 21),
      // and face runs THIRD so head-pose never fights jaw.
      armature.poseModifier = (pose, _arm, dt) => {
        applyKumsenyeBodyPose(
          pose,
          bodyIndices,
          restSnapshot,
          bodyPoseRef.current,
          pelvisSwayRef.current,
          unitScaleRef.current,
          pelvisTRef.current
        );

        // Amendment 21 Part 2 — Additive Effort-Coupled Breath Layer (12-16 bpm)
        // Yields when active limb angular velocity is high so it never overwrites strong choreography.
        if (enableBreathRef.current) {
          const bState = breathClockRef.current;
          const stepDt = clamp(dt || 1 / 24, 0.001, 0.08);
          let frameMotion = 0;
          if (bodyPoseRef.current && bState.lastPose) {
            const pA = bState.lastPose.upperarm_l ?? [0, 0, 0];
            const pB = bodyPoseRef.current.upperarm_l ?? [0, 0, 0];
            frameMotion = Math.hypot(pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]);
          }
          bState.lastPose = bodyPoseRef.current;
          const instantEffort = clamp(frameMotion / 8, 0, 1);
          bState.effortEma = bState.effortEma * 0.94 + instantEffort * 0.06;

          // Resting 13.5 bpm (0.225 Hz) -> rises gently up to ~17 bpm after exertion
          const bpm = 13.5 + bState.effortEma * 3.5 + Math.sin(bState.phase * 0.17) * 0.6;
          bState.phase += stepDt * (bpm / 60) * Math.PI * 2;
          const whisperBoost = nearWhisperBreakRef.current ? 0.35 : 0;
          const yieldFactor = 1 - Math.min(0.65, instantEffort * 0.7);
          const breathWave = (Math.sin(bState.phase) * 0.5 + 0.5) * yieldFactor;
          const chestPitchDeg = -(breathWave * (0.95 + bState.effortEma * 0.85 + whisperBoost));
          const clavLiftDeg = breathWave * (0.65 + bState.effortEma * 0.7);

          const addRot = (boneName: BodyBoneName, rx: number, ry: number, rz: number) => {
            const bi = bodyIndices.get(boneName);
            if (bi === undefined || bi >= pose.rotations.length) return;
            _bodyEuler.set(rx * DEG_TO_RAD, ry * DEG_TO_RAD, rz * DEG_TO_RAD, 'XYZ');
            _bodyQDelta.setFromEuler(_bodyEuler);
            _bodyQFinal.set(pose.rotations[bi].x, pose.rotations[bi].y, pose.rotations[bi].z, pose.rotations[bi].w);
            _bodyQFinal.multiply(_bodyQDelta).normalize();
            pose.rotations[bi].set(_bodyQFinal.x, _bodyQFinal.y, _bodyQFinal.z, _bodyQFinal.w);
          };
          addRot('spine_02', chestPitchDeg * 0.4, 0, 0);
          addRot('spine_03', chestPitchDeg * 0.65, 0, 0);
          addRot('clavicle_l', 0, 0, clavLiftDeg);
          addRot('clavicle_r', 0, 0, -clavLiftDeg);
        }

        applyKumsenyeFacePose(
          pose,
          indices,
          sampleRef.current,
          gainRef.current,
          unitScaleRef.current,
          extrasRef.current
        );
      };

      scene.add(character);
      activeCharRef.current = character;

      if (activeClipRef.current) {
        character.play(activeClipRef.current, { loop: true });
      } else {
        // Synthesize 1-frame rest-pose clip so poseModifier drives facial bones live immediately
        try {
          const restClip = buildRestPoseClip(armature);
          character.play(restClip, { loop: true });
        } catch {
          // Leave rest pose if clip construction fails
        }
      }
      armature.forcePoseRefresh();

      const clip = activeClipRef.current;
      pushReport({
        loaded: true,
        sourceLabel,
        totalBones: rigNames.length,
        facialBones: facialCount,
        facialBoneNames: indices.facialBoneNames,
        matchedDriverBones: indices.matchedCount,
        missingDriverBones: indices.missingNames,
        idleLoaded: Boolean(clip),
        idleLabel: idleSourceLabelRef.current,
        idleFrames: clip?.numFrames ?? 0,
        idleBones: clip?.numBones ?? 0,
        idleChannels: clip ? clip.numBones * 2 : 0,
        error:
          indices.missingNames.length > 0
            ? `Missing driver bones in rigBoneNames: ${indices.missingNames.join(', ')}`
            : null,
      });

      applyCameraPreset(cameraMode);

      // Amendment 17 Part 4 — Auto Rig Check immediately on every character load.
      // (a) Verify every contract bone against rigBoneNames; (b) apply a real test pose
      // (both arms raise, left knee bends) and measure actual world-space displacement.
      try {
        const unmappedBones: BodyBoneName[] = BODY_TRACKED_BONES.filter((b) => !bodyIndices.has(b));
        const prevPose = bodyPoseRef.current;
        const prevSway = pelvisSwayRef.current;
        const prevPelvisT = pelvisTRef.current;

        const readWorld = (bone: BodyBoneName): THREE.Vector3 | null => {
          const mat = character.getBoneWorldMatrix(bone);
          return mat ? new THREE.Vector3().setFromMatrixPosition(mat) : null;
        };

        // Measure rest baseline
        bodyPoseRef.current = {};
        pelvisSwayRef.current = null;
        pelvisTRef.current = null;
        armature.forcePoseRefresh();
        character.update(0.016);
        character.updateMatrixWorld(true);
        const handL0 = readWorld('hand_l');
        const handR0 = readWorld('hand_r');
        const footL0 = readWorld('foot_l');

        // Apply 1-second test pose: both arms raise + left knee bends
        bodyPoseRef.current = {
          upperarm_l: [0, 0, 70],
          upperarm_r: [0, 0, -70],
          calf_l: [60, 0, 0],
        };
        armature.forcePoseRefresh();
        character.update(0.016);
        character.updateMatrixWorld(true);
        const handL1 = readWorld('hand_l');
        const handR1 = readWorld('hand_r');
        const footL1 = readWorld('foot_l');

        // Restore live pose immediately
        bodyPoseRef.current = prevPose;
        pelvisSwayRef.current = prevSway;
        pelvisTRef.current = prevPelvisT;
        armature.forcePoseRefresh();
        character.update(0);
        character.updateMatrixWorld(true);

        const us = Math.max(1e-4, unitScaleRef.current);
        const dHandL = handL0 && handL1 ? handL0.distanceTo(handL1) / us : 0;
        const dHandR = handR0 && handR1 ? handR0.distanceTo(handR1) / us : 0;
        const dFootL = footL0 && footL1 ? footL0.distanceTo(footL1) / us : 0;
        const minMoveM = 0.015;
        const unmovedBones: BodyBoneName[] = [];
        if (dHandL < minMoveM) unmovedBones.push('upperarm_l');
        if (dHandR < minMoveM) unmovedBones.push('upperarm_r');
        if (dFootL < minMoveM) unmovedBones.push('calf_l');

        const details: RigCheckBoneResult[] = BODY_TRACKED_BONES.map((b) => {
          const mapped = bodyIndices.has(b);
          const disp =
            b === 'upperarm_l' || b === 'hand_l'
              ? dHandL
              : b === 'upperarm_r' || b === 'hand_r'
                ? dHandR
                : b === 'calf_l' || b === 'foot_l'
                  ? dFootL
                  : 0;
          const moved = mapped && !unmovedBones.includes(b);
          return { bone: b, mapped, displacementM: Math.round(disp * 1000) / 1000, moved };
        });

        const maxDisplacementM = Math.round(Math.max(dHandL, dHandR, dFootL) * 1000) / 1000;
        const passed = unmappedBones.length === 0 && unmovedBones.length === 0;
        const failParts: string[] = [];
        if (unmappedBones.length > 0) failParts.push(`unmapped: ${unmappedBones.join(', ')}`);
        if (unmovedBones.length > 0) failParts.push(`did not move: ${unmovedBones.join(', ')}`);

        onRigCheckRef.current?.({
          castId: headIdRef.current,
          castName: headNameRef.current,
          status: passed ? 'ok' : 'fail',
          totalRigBones: rigNames.length,
          matchedContractBones: BODY_TRACKED_BONES.length - unmappedBones.length,
          contractTotal: BODY_TRACKED_BONES.length,
          unmappedBones,
          unmovedBones,
          measuredHandLM: Math.round(dHandL * 1000) / 1000,
          measuredHandRM: Math.round(dHandR * 1000) / 1000,
          measuredFootLM: Math.round(dFootL * 1000) / 1000,
          maxDisplacementM,
          summary: passed
            ? `RIG OK · ${BODY_TRACKED_BONES.length}/${BODY_TRACKED_BONES.length} bones · moved ${maxDisplacementM.toFixed(2)} m`
            : `RIG FAIL · ${failParts.join(' · ')}`,
          details,
          checkedAt: Date.now(),
        });
      } catch (err) {
        onRigCheckRef.current?.({
          castId: headIdRef.current,
          castName: headNameRef.current,
          status: 'fail',
          totalRigBones: rigNames.length,
          matchedContractBones: bodyIndices.size,
          contractTotal: BODY_TRACKED_BONES.length,
          unmappedBones: [],
          unmovedBones: [],
          measuredHandLM: 0,
          measuredHandRM: 0,
          measuredFootLM: 0,
          maxDisplacementM: 0,
          summary: `RIG FAIL · check threw: ${err instanceof Error ? err.message : String(err)}`,
          details: [],
          checkedAt: Date.now(),
        });
      }
    };

    const loadChar = async () => {
      const loader = new VSplatLoader().setEngine(engine);

      if (vsplatFile) {
        try {
          setLoadingText(`Loading ${vsplatFile.name} via VSplatLoader...`);
          const character = await loader.parseAsync(vsplatFile.buffer.slice(0), vsplatFile.name);
          mountCharacter(character, vsplatFile.name);
        } catch (err) {
          clearCurrentChar();
          pushReport({
            ...EMPTY_VSPLAT_REPORT,
            idleLoaded: Boolean(activeClipRef.current),
            idleLabel: idleSourceLabelRef.current,
            idleFrames: activeClipRef.current?.numFrames ?? 0,
            idleBones: activeClipRef.current?.numBones ?? 0,
            idleChannels: activeClipRef.current ? activeClipRef.current.numBones * 2 : 0,
            error: `VSplatLoader failed for ${vsplatFile.name}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          });
        } finally {
          if (!cancelled) setLoadingText(null);
        }
        return;
      }

      // Probe standard local asset paths so placed binaries load automatically
      const candidates = getCandidateVSplatUrls(head);
      setLoadingText(`Checking local vsplat paths for ${head.name}...`);
      for (const url of candidates) {
        try {
          const res = await fetch(url, { method: 'HEAD' });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const character = await loader.loadAsync(url);
          if (!cancelled) mountCharacter(character, url);
          setLoadingText(null);
          return;
        } catch {
          // Try next candidate path
        }
      }

      if (!cancelled) {
        clearCurrentChar();
        setLoadingText(null);
        const clip = activeClipRef.current;
        pushReport({
          ...EMPTY_VSPLAT_REPORT,
          idleLoaded: Boolean(clip),
          idleLabel: idleSourceLabelRef.current,
          idleFrames: clip?.numFrames ?? 0,
          idleBones: clip?.numBones ?? 0,
          idleChannels: clip ? clip.numBones * 2 : 0,
          error: `No .vsplat attached for ${head.name}. Expected ${head.id}.vsplat (tried ${candidates[0]}).`,
        });
      }
    };

    loadChar();
    return () => {
      cancelled = true;
    };
  }, [head.id, vsplatFile]);

  // Force immediate pose refresh on every expression or gain update
  useEffect(() => {
    const ch = activeCharRef.current;
    if (ch) {
      ch.armature.forcePoseRefresh();
    }
  }, [
    sample.jawOpen,
    sample.mouthWide,
    sample.browRaise,
    sample.blink,
    blinkLeft,
    blinkRight,
    pucker,
    browDown,
    eyeWide,
    smile,
    cheekRaise,
    lipLiftLeft,
    lipLiftRight,
    lipTwist,
    lipProtrusion,
    upperBow,
    gazeX,
    gazeY,
    browRaiseLeft,
    browRaiseRight,
    cheekSquintLeft,
    cheekSquintRight,
    noseSneer,
    jawShift,
    mouthFunnel,
    mouthPress,
    mouthRoll,
    mouthRollUpper,
    mouthRollLower,
    mouthShrugUpper,
    mouthShrugLower,
    mouthUpperUp,
    mouthLowerDown,
    mouthStretchLeft,
    mouthStretchRight,
    tongueOut,
    cheekPuff,
    jawForward,
    muscleMap,
    showOralRig,
    lipOffsetY,
    lipOffsetZ,
    gain,
  ]);

  return (
    <div
      className={`relative h-full w-full ${
        dragOver ? 'ring-2 ring-inset ring-[#e09f3e]/70' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files ?? []).filter((f) =>
          /\.(vsplat|glb)$/i.test(f.name)
        );
        if (files.length > 0 && onDropFiles) {
          onDropFiles(files);
        }
      }}
    >
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
        aria-label="Pinoc vsplat 360 degree stage"
      />

      {/* Printed on-stage status/errors — NEVER a silent blank */}
      {(loadingText || !report.loaded || report.error) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
          <div className="pointer-events-auto max-w-md rounded-xl border border-white/12 bg-[#14161a]/92 backdrop-blur-md p-6 text-left space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`h-5 w-5 shrink-0 mt-0.5 ${
                  loadingText ? 'text-[#e09f3e]' : 'text-[#d96b67]'
                }`}
              />
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[#eceef0]">
                  {loadingText
                    ? loadingText
                    : report.loaded
                      ? `${head.name} loaded with warnings`
                      : `${head.name}.vsplat not attached`}
                </h2>
                <p className="text-xs text-[#a1a7b3] leading-relaxed">
                  {report.error ??
                    'Attach the real Pinoc .vsplat binaries and standing-idle.glb below, or drag and drop all files directly onto this stage.'}
                </p>
              </div>
            </div>

            {!loadingText && (
              <>
                <div className="rounded-lg border border-white/8 bg-[#111214] p-3 text-[11px] font-mono-tabular text-[#a1a7b3] space-y-1">
                  <div className="flex justify-between gap-4">
                    <span>Engine</span>
                    <span className="text-[#eceef0]">@viggle/splat-engine-three</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>Active cast</span>
                    <span className={report.loaded ? 'text-[#6E9B7B]' : 'text-[#f0a09d]'}>
                      {report.loaded
                        ? `${report.totalBones} bones (${report.facialBones} facial)`
                        : 'Missing .vsplat'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>Idle clip</span>
                    <span className={report.idleLoaded ? 'text-[#6E9B7B]' : 'text-[#e09f3e]'}>
                      {report.idleLoaded
                        ? `${report.idleLabel} (${report.idleChannels} ch)`
                        : 'standing-idle.glb not attached'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>Driver</span>
                    <span className="text-[#eceef0]">
                      poseModifier · rigBoneNames · {gain.toFixed(1)}×
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onPickVSplat}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3.5 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer"
                  >
                    <FileBox className="h-3.5 w-3.5" />
                    Attach .vsplat
                  </button>
                  <button
                    type="button"
                    onClick={onPickIdle}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/14 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-[#eceef0] hover:bg-white/[0.1] cursor-pointer"
                  >
                    <Film className="h-3.5 w-3.5" />
                    Attach standing-idle.glb
                  </button>
                </div>

                <p className="text-[11px] text-[#707784] flex items-center gap-1.5">
                  <Upload className="h-3 w-3 shrink-0" />
                  Tip: drop all 6 .vsplat files + standing-idle.glb together to auto-bind.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
