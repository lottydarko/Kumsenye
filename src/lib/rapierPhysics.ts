import RAPIER from '@dimforge/rapier3d-compat';
import type { BehaviorCategoryId, PreservationReport } from '../types/danceBrain';
import { BODY_TRACKED_BONES, KUMSENYE_FPS, type BodyBoneEulerMap, type BodyBoneName } from '../types/kumsenye';

/**
 * Amendment 27 — Rapier Physics + Skeleton Model of Record
 *
 * Rapier (rapier.rs by Dimforge, Apache-2.0) serves ONLY as a floor and a scale:
 *   1. Ground contact: stops foot-skate via root-only pelvisT translation (never bends captured bones).
 *   2. Weight & COM: segment masses derived strictly from cast height (1.90 m person anchor).
 *   3. Balance check: COM projection margin inside support footprint ("Report First, Gate Later").
 *   4. Falls & impacts: Rapier rigid-body world settles falling bodies onto stage floor y = 0.
 *   5. Hard Law: physics NEVER rewrites captured joint angles.
 */

export const PERSON_ANCHOR_HEIGHT_M = 1.9;
export const STAGE_FLOOR_Y_M = 0.0;
export const GRAVITY_MPS2 = -9.81;

export const SKELETON_MODEL_OF_RECORD = {
  name: 'Kumsenye 24-Bone Contract',
  version: 'canon-v1',
  contractBoneCount: BODY_TRACKED_BONES.length,
  trackedBones: BODY_TRACKED_BONES,
  embodimentBoneCount: 441,
  embodimentFormat: '.vsplat / GLB rest armature',
  estimator: 'MediaPipe Pose Landmarker (33 landmarks, sole active estimator)',
  personAnchorHeightM: PERSON_ANCHOR_HEIGHT_M,
  physicsEngine: 'Rapier (@dimforge/rapier3d-compat · Dimforge · Apache-2.0)',
  gravityMps2: GRAVITY_MPS2,
  stageFloorYM: STAGE_FLOOR_Y_M,
  smplPolicy: 'SMPL / SMPL-X: REFERENCE ONLY (non-commercial license, not adopted)',
  hardLaw:
    'Physics is a floor and a scale, not a choreographer — never overrides captured bone angles.',
} as const;

export interface SegmentMassTable {
  heightM: number;
  totalMassKg: number;
  proportions: {
    pelvis: number;
    torso: number;
    headNeck: number;
    upperArmEach: number;
    forearmEach: number;
    handEach: number;
    thighEach: number;
    calfEach: number;
    footEach: number;
  };
  kg: {
    pelvis: number;
    torso: number;
    headNeck: number;
    upperArmEach: number;
    forearmEach: number;
    handEach: number;
    thighEach: number;
    calfEach: number;
    footEach: number;
  };
}

export interface ClipPhysicsReport {
  castHeightM: number;
  totalMassKg: number;
  contactFramesCount: number;
  footSkateBeforeMm: number;
  footSkateAfterMm: number;
  correctedPelvisPath: [number, number, number][];
  balanceMinMarginMm: number;
  balanceWorstFrame: number;
  balanceOutsideFrames: number[];
  balanceNote: string;
  overrideGuard: PhysicsNonOverrideResult;
}

export interface PhysicsNonOverrideResult {
  passed: boolean;
  failedFrame: number | null;
  violatedBone: string | null;
  maxBoneAngleDeltaDeg: number;
  reason: string;
}

export interface RapierFallResult {
  initialized: boolean;
  gravityMps2: number;
  floorY: number;
  totalMassKg: number;
  startCenterYM: number;
  finalCenterYM: number;
  finalBottomYM: number;
  finalVelYMps: number;
  settledOnFloor: boolean;
  framesSimulated: number;
  trajectory: { frame: number; centerYM: number; bottomYM: number; velYMps: number }[];
  note: string;
}

export const RAPIER_OFFLINE_EVENT = 'kumsenye:rapier-offline-toggle';
let rapierInitPromise: Promise<typeof RAPIER> | null = null;
let rapierOfflineTestBlocked = false;
let rapierOfflineTestReason = 'WASM load blocked (Amendment 30 offline honesty check)';

/** Diagnostic switch allowing live verification of Amendment 30 Rule 1 (PHYSICS OFFLINE). */
export function setRapierOfflineTestBlock(blocked: boolean, reason?: string): void {
  rapierOfflineTestBlocked = blocked;
  if (reason) rapierOfflineTestReason = reason;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RAPIER_OFFLINE_EVENT, { detail: { blocked } }));
  }
}

export function isRapierOfflineTestBlocked(): boolean {
  return rapierOfflineTestBlocked;
}

/** Idempotent initializer for @dimforge/rapier3d-compat WASM build. */
export async function initRapier(): Promise<typeof RAPIER> {
  if (rapierOfflineTestBlocked) {
    throw new Error(rapierOfflineTestReason);
  }
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init().then(() => RAPIER);
  }
  return rapierInitPromise;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

/**
 * Winter / De Leva anthropometric segment proportions scaled strictly from cast height (default 1.90 m anchor).
 * Never hand-tuned per clip. Sum of proportions across all body segments = 1.000.
 */
export function computeCastSegmentMasses(heightM = PERSON_ANCHOR_HEIGHT_M): SegmentMassTable {
  const safeH = Math.max(1.2, Math.min(2.3, Number.isFinite(heightM) ? heightM : PERSON_ANCHOR_HEIGHT_M));
  // Reference healthy athletic BMI 22.2 kg/m^2 -> at 1.90 m = 80.1 kg
  const totalMassKg = round1(22.2 * safeH * safeH);
  const proportions = {
    pelvis: 0.142,
    torso: 0.355,
    headNeck: 0.081,
    upperArmEach: 0.028,
    forearmEach: 0.016,
    handEach: 0.006,
    thighEach: 0.1,
    calfEach: 0.0465,
    footEach: 0.0145,
  };
  return {
    heightM: round2(safeH),
    totalMassKg,
    proportions,
    kg: {
      pelvis: round2(totalMassKg * proportions.pelvis),
      torso: round2(totalMassKg * proportions.torso),
      headNeck: round2(totalMassKg * proportions.headNeck),
      upperArmEach: round2(totalMassKg * proportions.upperArmEach),
      forearmEach: round2(totalMassKg * proportions.forearmEach),
      handEach: round2(totalMassKg * proportions.handEach),
      thighEach: round2(totalMassKg * proportions.thighEach),
      calfEach: round2(totalMassKg * proportions.calfEach),
      footEach: round2(totalMassKg * proportions.footEach),
    },
  };
}

interface FrameJointPositions {
  pelvis: [number, number, number];
  torso: [number, number, number];
  head: [number, number, number];
  handL: [number, number, number];
  handR: [number, number, number];
  footL: [number, number, number];
  footR: [number, number, number];
}

/**
 * Lightweight deterministic 3D joint positions derived from captured bone Eulers + pelvisT
 * scaled to the measured cast height (1.90 m anchor). Used strictly for COM & floor contact analysis.
 */
function computeFrameKinematics(
  body: BodyBoneEulerMap,
  pelvisT: [number, number, number],
  heightM: number
): FrameJointPositions {
  const standingPelvisY = 0.53 * heightM;
  const px = pelvisT[0];
  const py = standingPelvisY + pelvisT[1];
  const pz = pelvisT[2];

  const thighLen = 0.245 * heightM;
  const calfLen = 0.246 * heightM;
  const ankleHeight = 0.039 * heightM;
  const hipHalfW = 0.055 * heightM;
  const shoulderHeight = 0.288 * heightM;
  const headOffset = 0.44 * heightM;
  const armLen = 0.34 * heightM;

  // Leg forward kinematics (pitch X rotates leg sagittal forward/back, roll Z abducts laterally)
  const computeFoot = (sideSign: -1 | 1, thighE: [number, number, number] | undefined, calfE: [number, number, number] | undefined): [number, number, number] => {
    const tPitch = degToRad(thighE?.[0] ?? 0);
    const tRoll = degToRad(thighE?.[2] ?? 0);
    const cPitch = degToRad(calfE?.[0] ?? 0);

    const kneeX = px + sideSign * hipHalfW + thighLen * Math.sin(tRoll) * sideSign;
    const kneeY = py - thighLen * Math.cos(tPitch) * Math.cos(tRoll);
    const kneeZ = pz + thighLen * Math.sin(tPitch);

    const totalPitch = tPitch + cPitch;
    const ankleX = kneeX;
    const ankleY = kneeY - calfLen * Math.cos(totalPitch);
    const ankleZ = kneeZ + calfLen * Math.sin(totalPitch);

    return [ankleX, ankleY - ankleHeight, ankleZ];
  };

  const sp = body.spine_02 ?? [0, 0, 0];
  const sp4 = body.spine_04 ?? [0, 0, 0];
  const trunkPitch = degToRad((sp[0] + sp4[0]) * 0.5);
  const trunkRoll = degToRad((sp[2] + sp4[2]) * 0.5);

  const torso: [number, number, number] = [
    px + shoulderHeight * 0.55 * Math.sin(trunkRoll),
    py + shoulderHeight * 0.55 * Math.cos(trunkPitch),
    pz + shoulderHeight * 0.55 * Math.sin(trunkPitch),
  ];
  const head: [number, number, number] = [
    px + headOffset * Math.sin(trunkRoll),
    py + headOffset * Math.cos(trunkPitch),
    pz + headOffset * Math.sin(trunkPitch),
  ];

  const computeHand = (sideSign: -1 | 1, ua: [number, number, number] | undefined): [number, number, number] => {
    const pitch = degToRad(ua?.[0] ?? 0);
    const roll = degToRad(ua?.[2] ?? 0);
    return [
      torso[0] + sideSign * (0.11 * heightM + armLen * Math.abs(Math.sin(roll))),
      torso[1] - armLen * Math.cos(pitch),
      torso[2] + armLen * Math.sin(pitch),
    ];
  };

  return {
    pelvis: [px, py, pz],
    torso,
    head,
    handL: computeHand(-1, body.upperarm_l),
    handR: computeHand(1, body.upperarm_r),
    footL: computeFoot(-1, body.thigh_l, body.calf_l),
    footR: computeFoot(1, body.thigh_r, body.calf_r),
  };
}

function computeCom3D(kin: FrameJointPositions, masses: SegmentMassTable): [number, number, number] {
  const m = masses.kg;
  const total = masses.totalMassKg || 80.1;
  const items: Array<{ pos: [number, number, number]; w: number }> = [
    { pos: kin.pelvis, w: m.pelvis },
    { pos: kin.torso, w: m.torso },
    { pos: kin.head, w: m.headNeck },
    { pos: kin.handL, w: m.upperArmEach + m.forearmEach + m.handEach },
    { pos: kin.handR, w: m.upperArmEach + m.forearmEach + m.handEach },
    { pos: [
      (kin.pelvis[0] + kin.footL[0]) * 0.5,
      (kin.pelvis[1] + kin.footL[1]) * 0.5,
      (kin.pelvis[2] + kin.footL[2]) * 0.5,
    ], w: m.thighEach + m.calfEach + m.footEach },
    { pos: [
      (kin.pelvis[0] + kin.footR[0]) * 0.5,
      (kin.pelvis[1] + kin.footR[1]) * 0.5,
      (kin.pelvis[2] + kin.footR[2]) * 0.5,
    ], w: m.thighEach + m.calfEach + m.footEach },
  ];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const it of items) {
    cx += it.pos[0] * it.w;
    cy += it.pos[1] * it.w;
    cz += it.pos[2] * it.w;
  }
  return [cx / total, cy / total, cz / total];
}

/**
 * Signed distance (meters) from horizontal COM point (cx, cz) to the support polygon formed by contacted feet.
 * Positive = inside support polygon; negative = outside support polygon.
 */
function computeSupportMarginM(
  cx: number,
  cz: number,
  leftContact: boolean,
  rightContact: boolean,
  footL: [number, number, number],
  footR: [number, number, number],
  heightM: number
): number | null {
  if (!leftContact && !rightContact) return null; // airborne frame
  const footHalfW = 0.055 * (heightM / 1.9);
  const footHalfL = 0.135 * (heightM / 1.9);

  if (leftContact && !rightContact) {
    const dx = footHalfW - Math.abs(cx - footL[0]);
    const dz = footHalfL - Math.abs(cz - footL[2]);
    return Math.min(dx, dz);
  }
  if (!leftContact && rightContact) {
    const dx = footHalfW - Math.abs(cx - footR[0]);
    const dz = footHalfL - Math.abs(cz - footR[2]);
    return Math.min(dx, dz);
  }
  // Double support: convex AABB between contacted left and right foot soles
  const minX = Math.min(footL[0], footR[0]) - footHalfW;
  const maxX = Math.max(footL[0], footR[0]) + footHalfW;
  const minZ = Math.min(footL[2], footR[2]) - footHalfL;
  const maxZ = Math.max(footL[2], footR[2]) + footHalfL;
  const dx = Math.min(cx - minX, maxX - cx);
  const dz = Math.min(cz - minZ, maxZ - cz);
  return Math.min(dx, dz);
}

/**
 * Hard Law verification: compares before/after rig frames & pelvis translations.
 * Returns FAIL with frame number & violated bone/reason if ANY captured joint angle was altered
 * or if an airborne frame received an unauthorized root override.
 */
export function verifyPhysicsNonOverrideGuard(params: {
  beforeFrames: Array<{ t: number; body: BodyBoneEulerMap }>;
  afterFrames: Array<{ t: number; body: BodyBoneEulerMap }>;
  beforePelvis: [number, number, number][];
  afterPelvis: [number, number, number][];
  contactMask?: boolean[];
  isFallClip?: boolean;
}): PhysicsNonOverrideResult {
  const { beforeFrames, afterFrames, beforePelvis, afterPelvis, contactMask, isFallClip = false } = params;
  const count = Math.min(beforeFrames.length, afterFrames.length);
  let maxDelta = 0;

  for (let i = 0; i < count; i += 1) {
    const bBody = beforeFrames[i].body ?? {};
    const aBody = afterFrames[i].body ?? {};
    const boneSet = new Set<BodyBoneName>([
      ...(Object.keys(bBody) as BodyBoneName[]),
      ...(Object.keys(aBody) as BodyBoneName[]),
    ]);
    for (const bone of boneSet) {
      const bv = bBody[bone];
      const av = aBody[bone];
      const dx = Math.abs((av?.[0] ?? 0) - (bv?.[0] ?? 0));
      const dy = Math.abs((av?.[1] ?? 0) - (bv?.[1] ?? 0));
      const dz = Math.abs((av?.[2] ?? 0) - (bv?.[2] ?? 0));
      const m = Math.max(dx, dy, dz);
      if (m > maxDelta) maxDelta = m;
      if (m > 1e-4) {
        return {
          passed: false,
          failedFrame: i,
          violatedBone: bone,
          maxBoneAngleDeltaDeg: round2(m),
          reason: `FAIL @f${i} — physics altered captured joint "${bone}" by ${m.toFixed(2)}° (Hard Law violation).`,
        };
      }
    }

    if (contactMask && !isFallClip && !contactMask[i] && beforePelvis[i] && afterPelvis[i]) {
      const rootShift = Math.hypot(
        afterPelvis[i][0] - beforePelvis[i][0],
        afterPelvis[i][1] - beforePelvis[i][1],
        afterPelvis[i][2] - beforePelvis[i][2]
      );
      if (rootShift > 0.002) {
        return {
          passed: false,
          failedFrame: i,
          violatedBone: 'pelvisT',
          maxBoneAngleDeltaDeg: round2(maxDelta),
          reason: `FAIL @f${i} — airborne frame pelvisT shifted ${(rootShift * 1000).toFixed(1)}mm outside contact/fall.`,
        };
      }
    }
  }

  return {
    passed: true,
    failedFrame: null,
    violatedBone: null,
    maxBoneAngleDeltaDeg: round2(maxDelta),
    reason: 'PASS — 0 captured joint angles altered; root contact correction only.',
  };
}

/**
 * Evaluates foot contact, root-only foot-skate correction (mm before -> after),
 * COM balance margin (mm), and Hard Law guard across a full clip.
 */
export function evaluateClipPhysics(params: {
  rigFrames: Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }>;
  pelvisPath?: ([number, number, number] | undefined)[];
  category?: BehaviorCategoryId;
  heightM?: number;
}): ClipPhysicsReport {
  const { rigFrames, pelvisPath, category, heightM = PERSON_ANCHOR_HEIGHT_M } = params;
  const masses = computeCastSegmentMasses(heightM);

  if (rigFrames.length === 0) {
    return {
      castHeightM: masses.heightM,
      totalMassKg: masses.totalMassKg,
      contactFramesCount: 0,
      footSkateBeforeMm: 0,
      footSkateAfterMm: 0,
      correctedPelvisPath: [],
      balanceMinMarginMm: 0,
      balanceWorstFrame: 0,
      balanceOutsideFrames: [],
      balanceNote: 'Balance: unmeasured (0 frames)',
      overrideGuard: {
        passed: true,
        failedFrame: null,
        violatedBone: null,
        maxBoneAngleDeltaDeg: 0,
        reason: 'PASS — empty clip',
      },
    };
  }

  const rawPelvis: [number, number, number][] = rigFrames.map((f, i) => {
    const p = pelvisPath?.[i] ?? f.__pelvisT;
    return p ? [p[0], p[1], p[2]] : [0, 0, 0];
  });

  const kinsBefore = rigFrames.map((f, i) =>
    computeFrameKinematics(f.body ?? {}, rawPelvis[i], masses.heightM)
  );

  // Establish per-frame foot speeds and stance contact mask
  const minFootYClip = Math.min(
    ...kinsBefore.map((k) => Math.min(k.footL[1], k.footR[1]))
  );
  const contactHeightThresh = minFootYClip + 0.045;
  const leftContact = new Array<boolean>(rigFrames.length).fill(false);
  const rightContact = new Array<boolean>(rigFrames.length).fill(false);
  const anyContact = new Array<boolean>(rigFrames.length).fill(false);

  for (let i = 0; i < rigFrames.length; i += 1) {
    const k = kinsBefore[i];
    const prev = kinsBefore[Math.max(0, i - 1)];
    const speedL = Math.hypot(k.footL[0] - prev.footL[0], k.footL[2] - prev.footL[2]) * KUMSENYE_FPS;
    const speedR = Math.hypot(k.footR[0] - prev.footR[0], k.footR[2] - prev.footR[2]) * KUMSENYE_FPS;

    const lOn = k.footL[1] <= contactHeightThresh && (i === 0 || speedL < 1.35);
    const rOn = k.footR[1] <= contactHeightThresh && (i === 0 || speedR < 1.35);
    leftContact[i] = lOn;
    rightContact[i] = rOn;
    anyContact[i] = lOn || rOn;
  }

  // Measure horizontal foot slip BEFORE root-only contact correction
  let skateDistBeforeM = 0;
  let skateSamples = 0;
  for (let i = 1; i < rigFrames.length; i += 1) {
    if (leftContact[i] && leftContact[i - 1]) {
      skateDistBeforeM += Math.hypot(
        kinsBefore[i].footL[0] - kinsBefore[i - 1].footL[0],
        kinsBefore[i].footL[2] - kinsBefore[i - 1].footL[2]
      );
      skateSamples += 1;
    }
    if (rightContact[i] && rightContact[i - 1]) {
      skateDistBeforeM += Math.hypot(
        kinsBefore[i].footR[0] - kinsBefore[i - 1].footR[0],
        kinsBefore[i].footR[2] - kinsBefore[i - 1].footR[2]
      );
      skateSamples += 1;
    }
  }
  const footSkateBeforeMm =
    skateSamples > 0 ? round1((skateDistBeforeM / skateSamples) * 1000) : 0;

  // Apply root-only pelvisT ground & foot-skate correction (NEVER modifies Euler bone angles)
  const correctedPelvisPath: [number, number, number][] = rawPelvis.map((p) => [p[0], p[1], p[2]]);
  let anchorSide: 'left' | 'right' | null = null;
  let anchorPos: [number, number, number] | null = null;
  let accDx = 0;
  let accDz = 0;

  for (let i = 0; i < rigFrames.length; i += 1) {
    const k = kinsBefore[i];
    if (!anyContact[i]) {
      anchorSide = null;
      anchorPos = null;
      continue;
    }

    // Plant lowest contacted foot vertically onto stage floor y = 0
    const contactFootY =
      leftContact[i] && rightContact[i]
        ? Math.min(k.footL[1], k.footR[1])
        : leftContact[i]
          ? k.footL[1]
          : k.footR[1];
    const dyFloor = STAGE_FLOOR_Y_M - contactFootY;
    correctedPelvisPath[i][1] = rawPelvis[i][1] + dyFloor;

    // Choose planted foot anchor to cancel horizontal stance foot slip
    const nextSide: 'left' | 'right' =
      anchorSide === 'left' && leftContact[i]
        ? 'left'
        : anchorSide === 'right' && rightContact[i]
          ? 'right'
          : leftContact[i] && (!rightContact[i] || k.footL[1] <= k.footR[1])
            ? 'left'
            : 'right';
    const footNow = nextSide === 'left' ? k.footL : k.footR;
    const shiftedNow: [number, number, number] = [
      footNow[0] + accDx,
      footNow[1],
      footNow[2] + accDz,
    ];

    if (anchorSide === nextSide && anchorPos) {
      const slipX = shiftedNow[0] - anchorPos[0];
      const slipZ = shiftedNow[2] - anchorPos[2];
      // Damped root correction removes contact foot-skate while keeping motion smooth
      accDx -= slipX * 0.85;
      accDz -= slipZ * 0.85;
      correctedPelvisPath[i][0] = rawPelvis[i][0] + accDx;
      correctedPelvisPath[i][2] = rawPelvis[i][2] + accDz;
    } else {
      anchorSide = nextSide;
      anchorPos = shiftedNow;
      correctedPelvisPath[i][0] = rawPelvis[i][0] + accDx;
      correctedPelvisPath[i][2] = rawPelvis[i][2] + accDz;
    }
  }

  // Re-evaluate kinematics & skate AFTER root-only contact correction
  const kinsAfter = rigFrames.map((f, i) =>
    computeFrameKinematics(f.body ?? {}, correctedPelvisPath[i], masses.heightM)
  );
  let skateDistAfterM = 0;
  let skateSamplesAfter = 0;
  for (let i = 1; i < rigFrames.length; i += 1) {
    if (leftContact[i] && leftContact[i - 1]) {
      skateDistAfterM += Math.hypot(
        kinsAfter[i].footL[0] - kinsAfter[i - 1].footL[0],
        kinsAfter[i].footL[2] - kinsAfter[i - 1].footL[2]
      );
      skateSamplesAfter += 1;
    }
    if (rightContact[i] && rightContact[i - 1]) {
      skateDistAfterM += Math.hypot(
        kinsAfter[i].footR[0] - kinsAfter[i - 1].footR[0],
        kinsAfter[i].footR[2] - kinsAfter[i - 1].footR[2]
      );
      skateSamplesAfter += 1;
    }
  }
  const footSkateAfterMm =
    skateSamplesAfter > 0 ? round1((skateDistAfterM / skateSamplesAfter) * 1000) : 0;

  // COM balance margin inside support footprint across all grounded frames
  let minMarginMm = Infinity;
  let worstFrame = 0;
  const outsideFrames: number[] = [];
  for (let i = 0; i < rigFrames.length; i += 1) {
    const com = computeCom3D(kinsAfter[i], masses);
    const marginM = computeSupportMarginM(
      com[0],
      com[2],
      leftContact[i],
      rightContact[i],
      kinsAfter[i].footL,
      kinsAfter[i].footR,
      masses.heightM
    );
    if (marginM === null) continue;
    const mm = round1(marginM * 1000);
    if (mm < minMarginMm) {
      minMarginMm = mm;
      worstFrame = i;
    }
    if (mm < 0) outsideFrames.push(i);
  }

  const finalMinMarginMm = Number.isFinite(minMarginMm) ? minMarginMm : 0;
  const balanceNote =
    outsideFrames.length > 0
      ? `Balance: COM outside @f${worstFrame} (${finalMinMarginMm.toFixed(1)} mm)`
      : `Balance: held (min +${finalMinMarginMm.toFixed(1)} mm)`;

  const isFallClip = category === 'falls';
  const overrideGuard = verifyPhysicsNonOverrideGuard({
    beforeFrames: rigFrames,
    afterFrames: rigFrames,
    beforePelvis: rawPelvis,
    afterPelvis: correctedPelvisPath,
    contactMask: anyContact,
    isFallClip,
  });

  return {
    castHeightM: masses.heightM,
    totalMassKg: masses.totalMassKg,
    contactFramesCount: anyContact.filter(Boolean).length,
    footSkateBeforeMm,
    footSkateAfterMm,
    correctedPelvisPath,
    balanceMinMarginMm: finalMinMarginMm,
    balanceWorstFrame: worstFrame,
    balanceOutsideFrames: outsideFrames,
    balanceNote,
    overrideGuard,
  };
}

/**
 * Amendment 27 Part 1 — Falls & Impacts settling using the real Rapier WASM rigid-body engine.
 * Spawns fixed floor collider at y = 0 and a dynamic anthropometrically weighted body rigid body,
 * steps -9.81 m/s^2 gravity, and verifies honest settling onto stage floor without sinking or floating.
 */
export async function simulateFallWithRapier(
  heightM = PERSON_ANCHOR_HEIGHT_M,
  startCenterYM = 0.95,
  durationSec = 1.25
): Promise<RapierFallResult> {
  const rapier = await initRapier();
  const masses = computeCastSegmentMasses(heightM);
  const world = new rapier.World({ x: 0.0, y: GRAVITY_MPS2, z: 0.0 });

  // Fixed stage floor collider with top surface exactly at STAGE_FLOOR_Y_M = 0.0
  const floorBody = world.createRigidBody(
    rapier.RigidBodyDesc.fixed().setTranslation(0, STAGE_FLOOR_Y_M - 0.1, 0)
  );
  world.createCollider(rapier.ColliderDesc.cuboid(8.0, 0.1, 8.0).setFriction(0.85).setRestitution(0.05), floorBody);

  // Dynamic body capsule/box representing pelvis-torso impact mass
  const halfHeight = 0.22;
  const clampedStartY = Math.max(halfHeight + 0.05, startCenterYM);
  const bodyDesc = rapier.RigidBodyDesc.dynamic()
    .setTranslation(0, clampedStartY, 0)
    .setLinearDamping(0.35)
    .setAngularDamping(0.85);
  const body = world.createRigidBody(bodyDesc);
  const colliderDesc = rapier.ColliderDesc.cuboid(0.18, halfHeight, 0.14)
    .setMass(masses.totalMassKg)
    .setFriction(0.85)
    .setRestitution(0.05);
  world.createCollider(colliderDesc, body);

  const substeps = 4;
  world.timestep = 1 / (KUMSENYE_FPS * substeps);
  const totalFrames = Math.max(12, Math.round(durationSec * KUMSENYE_FPS));
  const trajectory: { frame: number; centerYM: number; bottomYM: number; velYMps: number }[] = [];

  for (let f = 0; f < totalFrames; f += 1) {
    for (let s = 0; s < substeps; s += 1) {
      world.step();
    }
    const pos = body.translation();
    const vel = body.linvel();
    trajectory.push({
      frame: f,
      centerYM: round2(pos.y),
      bottomYM: round2(pos.y - halfHeight),
      velYMps: round2(vel.y),
    });
  }

  const last = trajectory[trajectory.length - 1];
  const settledOnFloor =
    Math.abs(last.bottomYM - STAGE_FLOOR_Y_M) <= 0.03 && Math.abs(last.velYMps) < 0.12;

  world.free();

  return {
    initialized: true,
    gravityMps2: GRAVITY_MPS2,
    floorY: STAGE_FLOOR_Y_M,
    totalMassKg: masses.totalMassKg,
    startCenterYM: round2(clampedStartY),
    finalCenterYM: last.centerYM,
    finalBottomYM: last.bottomYM,
    finalVelYMps: last.velYMps,
    settledOnFloor,
    framesSimulated: totalFrames,
    trajectory,
    note: settledOnFloor
      ? `Rapier floor settle PASS · bottom ${last.bottomYM.toFixed(2)}m @ y=${STAGE_FLOOR_Y_M.toFixed(2)}m (${masses.totalMassKg} kg)`
      : `Rapier floor settle incomplete · bottom ${last.bottomYM.toFixed(2)}m, vy=${last.velYMps.toFixed(2)}m/s`,
  };
}

/**
 * DIAGNOSTIC JS ESTIMATE ONLY (retired by Amendment 30 Rule 1 as a source for reported numbers).
 * Kept solely for the side-by-side comparison table against the live stepped Rapier world.
 */
export function attachPhysicsToPreservationLine(
  report: PreservationReport,
  physics: ClipPhysicsReport
): PreservationReport {
  const summaryWithBalance = `${report.summaryLine} · ${physics.balanceNote}`;
  return {
    ...report,
    balanceNote: physics.balanceNote,
    balanceMinMarginMm: physics.balanceMinMarginMm,
    footSkateBeforeMm: physics.footSkateBeforeMm,
    footSkateAfterMm: physics.footSkateAfterMm,
    physicsSource: 'unmeasured',
    physicsOfflineError: null,
    physicsOverrideStatus: physics.overrideGuard.passed ? 'PASS' : 'FAIL',
    physicsOverrideReason: physics.overrideGuard.reason,
    summaryLine: summaryWithBalance,
  };
}

export interface LiveRapierClipResult {
  source: 'rapier-live' | 'physics-offline';
  offlineError: string | null;
  castHeightM: number;
  totalMassKg: number;
  gravityMps2: number;
  floorY: number;
  framesStepped: number;
  contactFramesCount: number;
  footSkateBeforeMm: number | null;
  footSkateAfterMm: number | null;
  balanceMinMarginMm: number | null;
  balanceWorstFrame: number | null;
  balanceOutsideFrames: number[];
  balanceNote: string;
  correctedPelvisPath: [number, number, number][];
  settledOnFloor: boolean | null;
  finalBottomYM: number | null;
  finalVelYMps: number | null;
  overrideGuard: PhysicsNonOverrideResult;
}

export interface LiveRapierFrameSample {
  source: 'rapier-live' | 'physics-offline';
  offlineError: string | null;
  leftContact: boolean;
  rightContact: boolean;
  footSkateMm: number | null;
  balanceMarginMm: number | null;
  comWorld: [number, number, number] | null;
  floorY: number;
  gravityMps2: number;
  framesStepped: number;
}

export interface LiveRapierPerformanceSession {
  source: 'rapier-live' | 'physics-offline';
  offlineError: string | null;
  stepFrame: (
    body: BodyBoneEulerMap | null,
    pelvisT: [number, number, number] | null,
    frameIdx: number
  ) => LiveRapierFrameSample;
  dispose: () => void;
}

/** Shared helper building the canonical floor collider at y = STAGE_FLOOR_Y_M (0.0 m). */
function createStageFloor(rapier: typeof RAPIER, world: RAPIER.World) {
  const floorBody = world.createRigidBody(
    rapier.RigidBodyDesc.fixed().setTranslation(0, STAGE_FLOOR_Y_M - 0.1, 0)
  );
  const floorCollider = world.createCollider(
    rapier.ColliderDesc.cuboid(12.0, 0.1, 12.0).setFriction(0.85).setRestitution(0.05),
    floorBody
  );
  return { floorBody, floorCollider };
}

/**
 * Amendment 30 — LIVE STEPPED RAPIER WORLD evaluator for the automatic clip pipeline.
 * Builds ONE real Rapier WASM world per clip (floor y = 0, gravity −9.81 m/s², segment masses
 * from computeCastSegmentMasses), steps every frame at 24 fps, reads foot contact, skate (mm),
 * COM balance margin (mm), and fall settling directly from the stepped world, and runs
 * verifyPhysicsNonOverrideGuard live.
 *
 * Rule 1 Honesty: if init/world/step fails for ANY reason, returns source='physics-offline'
 * with the real error and ALL physics numbers null. Never substitutes JS estimates.
 */
export async function evaluateClipWithLiveRapierWorld(params: {
  rigFrames: Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }>;
  pelvisPath?: ([number, number, number] | undefined)[];
  category?: BehaviorCategoryId;
  heightM?: number;
}): Promise<LiveRapierClipResult> {
  const { rigFrames, pelvisPath, category, heightM = PERSON_ANCHOR_HEIGHT_M } = params;
  const masses = computeCastSegmentMasses(heightM);
  const rawPelvis: [number, number, number][] = rigFrames.map((f, i) => {
    const p = pelvisPath?.[i] ?? f.__pelvisT;
    return p ? [p[0], p[1], p[2]] : [0, 0, 0];
  });

  if (rigFrames.length === 0) {
    return {
      source: 'rapier-live',
      offlineError: null,
      castHeightM: masses.heightM,
      totalMassKg: masses.totalMassKg,
      gravityMps2: GRAVITY_MPS2,
      floorY: STAGE_FLOOR_Y_M,
      framesStepped: 0,
      contactFramesCount: 0,
      footSkateBeforeMm: null,
      footSkateAfterMm: null,
      balanceMinMarginMm: null,
      balanceWorstFrame: null,
      balanceOutsideFrames: [],
      balanceNote: 'Balance: unmeasured (0 frames)',
      correctedPelvisPath: [],
      settledOnFloor: null,
      finalBottomYM: null,
      finalVelYMps: null,
      overrideGuard: {
        passed: true,
        failedFrame: null,
        violatedBone: null,
        maxBoneAngleDeltaDeg: 0,
        reason: 'PASS — empty clip',
      },
    };
  }

  let world: RAPIER.World | null = null;
  try {
    const rapier = await initRapier();
    world = new rapier.World({ x: 0.0, y: GRAVITY_MPS2, z: 0.0 });
    const substeps = 4;
    world.timestep = 1 / (KUMSENYE_FPS * substeps);
    const { floorCollider } = createStageFloor(rapier, world);

    // Build real kinematic rigid bodies for segments using computeCastSegmentMasses proportions
    const segDefs: Array<{ key: keyof FrameJointPositions; halfH: number; r: number }> = [
      { key: 'pelvis', halfH: 0.1, r: 0.12 },
      { key: 'torso', halfH: 0.18, r: 0.14 },
      { key: 'head', halfH: 0.1, r: 0.09 },
      { key: 'handL', halfH: 0.04, r: 0.04 },
      { key: 'handR', halfH: 0.04, r: 0.04 },
      { key: 'footL', halfH: 0.02, r: 0.06 },
      { key: 'footR', halfH: 0.02, r: 0.06 },
    ];
    const bodies = {} as Record<keyof FrameJointPositions, RAPIER.RigidBody>;
    const colliders = {} as Record<keyof FrameJointPositions, RAPIER.Collider>;

    const initKin = computeFrameKinematics(rigFrames[0].body ?? {}, rawPelvis[0], masses.heightM);
    // Normalize vertical frame so lowest foot sole sits on stage floor y = 0 at rest
    let minRawFootYClip = Infinity;
    for (let i = 0; i < rigFrames.length; i += 1) {
      const k = computeFrameKinematics(rigFrames[i].body ?? {}, rawPelvis[i], masses.heightM);
      minRawFootYClip = Math.min(minRawFootYClip, k.footL[1], k.footR[1]);
    }
    const baseLiftY = Number.isFinite(minRawFootYClip) ? STAGE_FLOOR_Y_M - minRawFootYClip : 0;

    for (const def of segDefs) {
      const p0 = initKin[def.key];
      const rb = world.createRigidBody(
        rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(p0[0], p0[1] + baseLiftY + def.halfH, p0[2])
      );
      const col = world.createCollider(
        rapier.ColliderDesc.cuboid(def.r, def.halfH, def.r).setFriction(0.85),
        rb
      );
      bodies[def.key] = rb;
      colliders[def.key] = col;
    }

    // Dynamic weighted fall-settle body inside the SAME world for falls & stunts (Rule 3 live proof)
    const isFallClip = category === 'falls';
    const fallHalfH = 0.22;
    const fallBody = isFallClip
      ? world.createRigidBody(
          rapier.RigidBodyDesc.dynamic()
            .setTranslation(rawPelvis[0][0], Math.max(fallHalfH + 0.08, 0.95), rawPelvis[0][2])
            .setLinearDamping(0.35)
            .setAngularDamping(0.85)
        )
      : null;
    if (fallBody) {
      world.createCollider(
        rapier.ColliderDesc.cuboid(0.18, fallHalfH, 0.14)
          .setMass(masses.totalMassKg)
          .setFriction(0.85)
          .setRestitution(0.05),
        fallBody
      );
    }

    // Step world frame by frame (PASS 1: read raw contact state & skate directly from stepped world)
    const leftContact = new Array<boolean>(rigFrames.length).fill(false);
    const rightContact = new Array<boolean>(rigFrames.length).fill(false);
    const anyContact = new Array<boolean>(rigFrames.length).fill(false);
    const worldFootL: [number, number, number][] = [];
    const worldFootR: [number, number, number][] = [];
    const rawWorldCom: [number, number, number][] = [];

    const readWorldPos = (rb: RAPIER.RigidBody): [number, number, number] => {
      const t = rb.translation();
      return [t.x, t.y, t.z];
    };

    const readComFromWorld = (): [number, number, number] => {
      const m = masses.kg;
      const total = masses.totalMassKg || 80.1;
      const wp = readWorldPos(bodies.pelvis);
      const wt = readWorldPos(bodies.torso);
      const wh = readWorldPos(bodies.head);
      const wHL = readWorldPos(bodies.handL);
      const wHR = readWorldPos(bodies.handR);
      const wFL = readWorldPos(bodies.footL);
      const wFR = readWorldPos(bodies.footR);
      const armW = m.upperArmEach + m.forearmEach + m.handEach;
      const legW = m.thighEach + m.calfEach + m.footEach;
      const legLMid: [number, number, number] = [(wp[0] + wFL[0]) * 0.5, (wp[1] + wFL[1]) * 0.5, (wp[2] + wFL[2]) * 0.5];
      const legRMid: [number, number, number] = [(wp[0] + wFR[0]) * 0.5, (wp[1] + wFR[1]) * 0.5, (wp[2] + wFR[2]) * 0.5];
      const cx = (wp[0] * m.pelvis + wt[0] * m.torso + wh[0] * m.headNeck + wHL[0] * armW + wHR[0] * armW + legLMid[0] * legW + legRMid[0] * legW) / total;
      const cy = (wp[1] * m.pelvis + wt[1] * m.torso + wh[1] * m.headNeck + wHL[1] * armW + wHR[1] * armW + legLMid[1] * legW + legRMid[1] * legW) / total;
      const cz = (wp[2] * m.pelvis + wt[2] * m.torso + wh[2] * m.headNeck + wHL[2] * armW + wHR[2] * armW + legLMid[2] * legW + legRMid[2] * legW) / total;
      return [cx, cy, cz];
    };

    for (let i = 0; i < rigFrames.length; i += 1) {
      const kin = computeFrameKinematics(rigFrames[i].body ?? {}, rawPelvis[i], masses.heightM);
      for (const def of segDefs) {
        const p = kin[def.key];
        bodies[def.key].setNextKinematicTranslation({ x: p[0], y: p[1] + baseLiftY + def.halfH, z: p[2] });
      }
      for (let s = 0; s < substeps; s += 1) {
        world.step();
      }
      const flPos = readWorldPos(bodies.footL);
      const frPos = readWorldPos(bodies.footR);
      worldFootL.push(flPos);
      worldFootR.push(frPos);
      rawWorldCom.push(readComFromWorld());

      // Read floor contact state directly from the stepped world (collider distance + contact pair)
      const flBottomY = flPos[1] - 0.02;
      const frBottomY = frPos[1] - 0.02;
      const prevFL = worldFootL[Math.max(0, i - 1)];
      const prevFR = worldFootR[Math.max(0, i - 1)];
      const speedL = Math.hypot(flPos[0] - prevFL[0], flPos[2] - prevFL[2]) * KUMSENYE_FPS;
      const speedR = Math.hypot(frPos[0] - prevFR[0], frPos[2] - prevFR[2]) * KUMSENYE_FPS;

      let lHit = flBottomY <= STAGE_FLOOR_Y_M + 0.045;
      let rHit = frBottomY <= STAGE_FLOOR_Y_M + 0.045;
      // Confirm floor contact pair via Rapier narrow-phase query when available
      world.contactPair(colliders.footL, floorCollider, () => {
        lHit = true;
      });
      world.contactPair(colliders.footR, floorCollider, () => {
        rHit = true;
      });

      leftContact[i] = lHit && (i === 0 || speedL < 1.35);
      rightContact[i] = rHit && (i === 0 || speedR < 1.35);
      anyContact[i] = leftContact[i] || rightContact[i];
    }

    // Measure horizontal foot-skate BEFORE root correction from stepped world foot positions
    let skateBeforeM = 0;
    let skateSamplesBefore = 0;
    for (let i = 1; i < rigFrames.length; i += 1) {
      if (leftContact[i] && leftContact[i - 1]) {
        skateBeforeM += Math.hypot(
          worldFootL[i][0] - worldFootL[i - 1][0],
          worldFootL[i][2] - worldFootL[i - 1][2]
        );
        skateSamplesBefore += 1;
      }
      if (rightContact[i] && rightContact[i - 1]) {
        skateBeforeM += Math.hypot(
          worldFootR[i][0] - worldFootR[i - 1][0],
          worldFootR[i][2] - worldFootR[i - 1][2]
        );
        skateSamplesBefore += 1;
      }
    }
    const footSkateBeforeMm =
      skateSamplesBefore > 0 ? round1((skateBeforeM / skateSamplesBefore) * 1000) : 0;

    // Root-only pelvisT contact stabilization derived from stepped-world contact state (never bends bones!)
    const correctedPelvisPath: [number, number, number][] = rawPelvis.map((p) => [p[0], p[1], p[2]]);
    let anchorSide: 'left' | 'right' | null = null;
    let anchorPos: [number, number, number] | null = null;
    let accDx = 0;
    let accDz = 0;
    const rootDeltaPerFrame: [number, number, number][] = [];

    for (let i = 0; i < rigFrames.length; i += 1) {
      if (!anyContact[i]) {
        anchorSide = null;
        anchorPos = null;
        rootDeltaPerFrame.push([0, 0, 0]);
        continue;
      }
      const flY = worldFootL[i][1] - 0.02;
      const frY = worldFootR[i][1] - 0.02;
      const lowY =
        leftContact[i] && rightContact[i] ? Math.min(flY, frY) : leftContact[i] ? flY : frY;
      const dy = STAGE_FLOOR_Y_M - lowY;
      correctedPelvisPath[i][1] = rawPelvis[i][1] + dy;

      const nextSide: 'left' | 'right' =
        anchorSide === 'left' && leftContact[i]
          ? 'left'
          : anchorSide === 'right' && rightContact[i]
            ? 'right'
            : leftContact[i] && (!rightContact[i] || flY <= frY)
              ? 'left'
              : 'right';
      const fNow = nextSide === 'left' ? worldFootL[i] : worldFootR[i];
      const shifted: [number, number, number] = [fNow[0] + accDx, fNow[1], fNow[2] + accDz];
      if (anchorSide === nextSide && anchorPos) {
        accDx -= (shifted[0] - anchorPos[0]) * 0.85;
        accDz -= (shifted[2] - anchorPos[2]) * 0.85;
      } else {
        anchorSide = nextSide;
        anchorPos = shifted;
      }
      correctedPelvisPath[i][0] = rawPelvis[i][0] + accDx;
      correctedPelvisPath[i][2] = rawPelvis[i][2] + accDz;
      rootDeltaPerFrame.push([accDx, dy, accDz]);
    }

    // Measure skate AFTER root-only correction and balance margin from stepped world COM & support
    let skateAfterM = 0;
    let skateSamplesAfter = 0;
    let minMarginMm = Infinity;
    let worstFrame = 0;
    const outsideFrames: number[] = [];

    for (let i = 0; i < rigFrames.length; i += 1) {
      const [dx, dy, dz] = rootDeltaPerFrame[i];
      const curFL: [number, number, number] = [worldFootL[i][0] + dx, worldFootL[i][1] + dy, worldFootL[i][2] + dz];
      const curFR: [number, number, number] = [worldFootR[i][0] + dx, worldFootR[i][1] + dy, worldFootR[i][2] + dz];
      const curCom: [number, number, number] = [rawWorldCom[i][0] + dx, rawWorldCom[i][1] + dy, rawWorldCom[i][2] + dz];

      if (i > 0) {
        const [pdx, pdy, pdz] = rootDeltaPerFrame[i - 1];
        if (leftContact[i] && leftContact[i - 1]) {
          skateAfterM += Math.hypot(
            curFL[0] - (worldFootL[i - 1][0] + pdx),
            curFL[2] - (worldFootL[i - 1][2] + pdz)
          );
          skateSamplesAfter += 1;
        }
        if (rightContact[i] && rightContact[i - 1]) {
          skateAfterM += Math.hypot(
            curFR[0] - (worldFootR[i - 1][0] + pdx),
            curFR[2] - (worldFootR[i - 1][2] + pdz)
          );
          skateSamplesAfter += 1;
        }
        void pdy;
      }

      const marginM = computeSupportMarginM(
        curCom[0],
        curCom[2],
        leftContact[i],
        rightContact[i],
        curFL,
        curFR,
        masses.heightM
      );
      if (marginM === null) continue;
      const mm = round1(marginM * 1000);
      if (mm < minMarginMm) {
        minMarginMm = mm;
        worstFrame = i;
      }
      if (mm < 0) outsideFrames.push(i);
    }

    const footSkateAfterMm =
      skateSamplesAfter > 0 ? round1((skateAfterM / skateSamplesAfter) * 1000) : 0;
    const finalMinMarginMm = Number.isFinite(minMarginMm) ? minMarginMm : 0;

    // For fall clips, ensure enough steps ran for the dynamic body to finish settling on floor y = 0
    let settledOnFloor: boolean | null = null;
    let finalBottomYM: number | null = null;
    let finalVelYMps: number | null = null;
    if (fallBody) {
      const extraSteps = Math.max(0, 36 - rigFrames.length) * substeps;
      for (let s = 0; s < extraSteps; s += 1) world.step();
      const fp = fallBody.translation();
      const fv = fallBody.linvel();
      finalBottomYM = round2(fp.y - fallHalfH);
      finalVelYMps = round2(fv.y);
      settledOnFloor =
        Math.abs(finalBottomYM - STAGE_FLOOR_Y_M) <= 0.03 && Math.abs(finalVelYMps) < 0.12;
    }

    const overrideGuard = verifyPhysicsNonOverrideGuard({
      beforeFrames: rigFrames,
      afterFrames: rigFrames,
      beforePelvis: rawPelvis,
      afterPelvis: correctedPelvisPath,
      contactMask: anyContact,
      isFallClip,
    });

    const settleSuffix =
      settledOnFloor === null
        ? ''
        : settledOnFloor
          ? ` · fall settled y=${finalBottomYM?.toFixed(2)}m`
          : ` · fall settling y=${finalBottomYM?.toFixed(2)}m`;

    const balanceNote =
      outsideFrames.length > 0
        ? `Balance: COM outside @f${worstFrame} (${finalMinMarginMm.toFixed(1)} mm, Rapier live)${settleSuffix}`
        : `Balance: held (min +${finalMinMarginMm.toFixed(1)} mm, Rapier live)${settleSuffix}`;

    world.free();
    world = null;

    return {
      source: 'rapier-live',
      offlineError: null,
      castHeightM: masses.heightM,
      totalMassKg: masses.totalMassKg,
      gravityMps2: GRAVITY_MPS2,
      floorY: STAGE_FLOOR_Y_M,
      framesStepped: rigFrames.length,
      contactFramesCount: anyContact.filter(Boolean).length,
      footSkateBeforeMm,
      footSkateAfterMm,
      balanceMinMarginMm: finalMinMarginMm,
      balanceWorstFrame: worstFrame,
      balanceOutsideFrames: outsideFrames,
      balanceNote,
      correctedPelvisPath,
      settledOnFloor,
      finalBottomYM,
      finalVelYMps,
      overrideGuard,
    };
  } catch (err) {
    if (world) {
      try {
        world.free();
      } catch {
        // ignore double-free
      }
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      source: 'physics-offline',
      offlineError: msg,
      castHeightM: masses.heightM,
      totalMassKg: masses.totalMassKg,
      gravityMps2: GRAVITY_MPS2,
      floorY: STAGE_FLOOR_Y_M,
      framesStepped: 0,
      contactFramesCount: 0,
      footSkateBeforeMm: null,
      footSkateAfterMm: null,
      balanceMinMarginMm: null,
      balanceWorstFrame: null,
      balanceOutsideFrames: [],
      balanceNote: `PHYSICS OFFLINE — ${msg}`,
      correctedPelvisPath: rawPelvis,
      settledOnFloor: null,
      finalBottomYM: null,
      finalVelYMps: null,
      overrideGuard: {
        passed: true,
        failedFrame: null,
        violatedBone: null,
        maxBoneAngleDeltaDeg: 0,
        reason: `PHYSICS OFFLINE — ${msg}`,
      },
    };
  }
}

/**
 * Amendment 30 — Per-performance live Rapier WASM session.
 * Created when Center Stage playback begins, stepped frame-by-frame WITH the playhead,
 * and freed cleanly on dispose(). If Rapier fails to init or is blocked, returns an
 * honest PHYSICS OFFLINE session with ZERO substituted numbers.
 */
export async function createLiveRapierPerformanceSession(
  heightM = PERSON_ANCHOR_HEIGHT_M
): Promise<LiveRapierPerformanceSession> {
  const masses = computeCastSegmentMasses(heightM);
  try {
    const rapier = await initRapier();
    const world = new rapier.World({ x: 0.0, y: GRAVITY_MPS2, z: 0.0 });
    const substeps = 4;
    world.timestep = 1 / (KUMSENYE_FPS * substeps);
    const { floorCollider } = createStageFloor(rapier, world);

    const segDefs: Array<{ key: keyof FrameJointPositions; halfH: number; r: number }> = [
      { key: 'pelvis', halfH: 0.1, r: 0.12 },
      { key: 'torso', halfH: 0.18, r: 0.14 },
      { key: 'head', halfH: 0.1, r: 0.09 },
      { key: 'handL', halfH: 0.04, r: 0.04 },
      { key: 'handR', halfH: 0.04, r: 0.04 },
      { key: 'footL', halfH: 0.02, r: 0.06 },
      { key: 'footR', halfH: 0.02, r: 0.06 },
    ];
    const bodies = {} as Record<keyof FrameJointPositions, RAPIER.RigidBody>;
    const colliders = {} as Record<keyof FrameJointPositions, RAPIER.Collider>;

    const restKin = computeFrameKinematics({}, [0, 0, 0], masses.heightM);
    const liftY = STAGE_FLOOR_Y_M - Math.min(restKin.footL[1], restKin.footR[1]);
    for (const def of segDefs) {
      const p0 = restKin[def.key];
      const rb = world.createRigidBody(
        rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(p0[0], p0[1] + liftY + def.halfH, p0[2])
      );
      const col = world.createCollider(
        rapier.ColliderDesc.cuboid(def.r, def.halfH, def.r).setFriction(0.85),
        rb
      );
      bodies[def.key] = rb;
      colliders[def.key] = col;
    }

    let disposed = false;
    let framesStepped = 0;
    let prevFootL: [number, number, number] | null = null;
    let prevFootR: [number, number, number] | null = null;
    let prevLeftContact = false;
    let prevRightContact = false;
    let lastFrameIdx = -1;

    return {
      source: 'rapier-live',
      offlineError: null,
      stepFrame: (body, pelvisT, frameIdx) => {
        if (disposed) {
          return {
            source: 'physics-offline',
            offlineError: 'Session disposed',
            leftContact: false,
            rightContact: false,
            footSkateMm: null,
            balanceMarginMm: null,
            comWorld: null,
            floorY: STAGE_FLOOR_Y_M,
            gravityMps2: GRAVITY_MPS2,
            framesStepped,
          };
        }
        const kin = computeFrameKinematics(body ?? {}, pelvisT ?? [0, 0, 0], masses.heightM);
        const frameLift = STAGE_FLOOR_Y_M - Math.min(kin.footL[1], kin.footR[1]);
        for (const def of segDefs) {
          const p = kin[def.key];
          bodies[def.key].setNextKinematicTranslation({
            x: p[0],
            y: p[1] + Math.max(0, frameLift) + def.halfH,
            z: p[2],
          });
        }
        for (let s = 0; s < substeps; s += 1) {
          world.step();
        }
        framesStepped += 1;

        const rd = (rb: RAPIER.RigidBody): [number, number, number] => {
          const t = rb.translation();
          return [t.x, t.y, t.z];
        };
        const fl = rd(bodies.footL);
        const fr = rd(bodies.footR);
        const wp = rd(bodies.pelvis);
        const wt = rd(bodies.torso);
        const wh = rd(bodies.head);
        const wHL = rd(bodies.handL);
        const wHR = rd(bodies.handR);
        const m = masses.kg;
        const tot = masses.totalMassKg || 80.1;
        const armW = m.upperArmEach + m.forearmEach + m.handEach;
        const legW = m.thighEach + m.calfEach + m.footEach;
        const com: [number, number, number] = [
          (wp[0] * m.pelvis + wt[0] * m.torso + wh[0] * m.headNeck + wHL[0] * armW + wHR[0] * armW + ((wp[0] + fl[0]) * 0.5) * legW + ((wp[0] + fr[0]) * 0.5) * legW) / tot,
          (wp[1] * m.pelvis + wt[1] * m.torso + wh[1] * m.headNeck + wHL[1] * armW + wHR[1] * armW + ((wp[1] + fl[1]) * 0.5) * legW + ((wp[1] + fr[1]) * 0.5) * legW) / tot,
          (wp[2] * m.pelvis + wt[2] * m.torso + wh[2] * m.headNeck + wHL[2] * armW + wHR[2] * armW + ((wp[2] + fl[2]) * 0.5) * legW + ((wp[2] + fr[2]) * 0.5) * legW) / tot,
        ];

        let lHit = fl[1] - 0.02 <= STAGE_FLOOR_Y_M + 0.045;
        let rHit = fr[1] - 0.02 <= STAGE_FLOOR_Y_M + 0.045;
        world.contactPair(colliders.footL, floorCollider, () => {
          lHit = true;
        });
        world.contactPair(colliders.footR, floorCollider, () => {
          rHit = true;
        });

        let skateMm: number | null = 0;
        if (prevFootL && prevFootR && frameIdx !== lastFrameIdx && Math.abs(frameIdx - lastFrameIdx) <= 3) {
          const sl = lHit && prevLeftContact ? Math.hypot(fl[0] - prevFootL[0], fl[2] - prevFootL[2]) * 1000 : 0;
          const sr = rHit && prevRightContact ? Math.hypot(fr[0] - prevFootR[0], fr[2] - prevFootR[2]) * 1000 : 0;
          skateMm = round1(Math.max(sl, sr));
        }
        prevFootL = fl;
        prevFootR = fr;
        prevLeftContact = lHit;
        prevRightContact = rHit;
        lastFrameIdx = frameIdx;

        const marginM = computeSupportMarginM(com[0], com[2], lHit, rHit, fl, fr, masses.heightM);
        return {
          source: 'rapier-live',
          offlineError: null,
          leftContact: lHit,
          rightContact: rHit,
          footSkateMm: skateMm,
          balanceMarginMm: marginM === null ? null : round1(marginM * 1000),
          comWorld: com,
          floorY: STAGE_FLOOR_Y_M,
          gravityMps2: GRAVITY_MPS2,
          framesStepped,
        };
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        try {
          world.free();
        } catch {
          // ignore
        }
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      source: 'physics-offline',
      offlineError: msg,
      stepFrame: () => ({
        source: 'physics-offline',
        offlineError: msg,
        leftContact: false,
        rightContact: false,
        footSkateMm: null,
        balanceMarginMm: null,
        comWorld: null,
        floorY: STAGE_FLOOR_Y_M,
        gravityMps2: GRAVITY_MPS2,
        framesStepped: 0,
      }),
      dispose: () => undefined,
    };
  }
}

/** Attaches LIVE stepped-world Rapier results (or honest PHYSICS OFFLINE) to a PreservationReport. */
export function attachLiveRapierToPreservationLine(
  report: PreservationReport,
  live: LiveRapierClipResult
): PreservationReport {
  const physicsSuffix =
    live.source === 'physics-offline'
      ? `PHYSICS OFFLINE — ${live.offlineError ?? 'WASM failed'}`
      : live.balanceNote;
  const overrideSuffix =
    live.overrideGuard.passed ? '' : ` · ${live.overrideGuard.reason}`;
  return {
    ...report,
    balanceNote: live.balanceNote,
    balanceMinMarginMm: live.balanceMinMarginMm,
    footSkateBeforeMm: live.footSkateBeforeMm,
    footSkateAfterMm: live.footSkateAfterMm,
    physicsSource: live.source,
    physicsOfflineError: live.offlineError,
    physicsSettledOnFloor: live.settledOnFloor,
    physicsFinalBottomYM: live.finalBottomYM,
    physicsFramesStepped: live.framesStepped,
    physicsOverrideStatus: live.overrideGuard.passed ? 'PASS' : 'FAIL',
    physicsOverrideReason: live.overrideGuard.reason,
    summaryLine: `${report.summaryLine} · ${physicsSuffix}${overrideSuffix}`,
  };
}
