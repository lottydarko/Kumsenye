import * as THREE from 'three';
import type { BodyBoneEulerMap, BodyBoneName, BodyFraming } from '../types/kumsenye';
import { BODY_TRACKED_BONES, KUMSENYE_FPS } from '../types/kumsenye';
import type {
  CompareReport,
  FrameErrorEntry,
  JointErrorEntry,
  KumsenyeMocapRigFile,
  SourceTrackFrame,
  TrackGrade,
} from '../types/danceBrain';
import type { PoseLandmarkLike, RigRestSnapshot } from './poseTracker';

export const MIN_TRACK_DETECTION_PCT = 80;
export const MIN_RENDER_TRACKABLE_PCT = 50;
export const MIN_FULL_BODY_PELVIS_TRAVEL_M = 0.1;
export const MIN_GAIN = 0.5;
export const MAX_GAIN = 2.0;

/** Key pose joints evaluated in the pelvis-rooted, shoulder-width-normalized 2D compare. */
const COMPARE_JOINTS: {
  name: string;
  lm: number;
  bone: BodyBoneName | null;
  parentLm: number | null;
  isLeg: boolean;
}[] = [
  { name: 'nose', lm: 0, bone: 'head', parentLm: 11, isLeg: false },
  { name: 'shoulder_l', lm: 11, bone: 'clavicle_l', parentLm: null, isLeg: false },
  { name: 'shoulder_r', lm: 12, bone: 'clavicle_r', parentLm: null, isLeg: false },
  { name: 'elbow_l', lm: 13, bone: 'upperarm_l', parentLm: 11, isLeg: false },
  { name: 'elbow_r', lm: 14, bone: 'upperarm_r', parentLm: 12, isLeg: false },
  { name: 'wrist_l', lm: 15, bone: 'lowerarm_l', parentLm: 13, isLeg: false },
  { name: 'wrist_r', lm: 16, bone: 'lowerarm_r', parentLm: 14, isLeg: false },
  { name: 'hip_l', lm: 23, bone: 'pelvis', parentLm: null, isLeg: true },
  { name: 'hip_r', lm: 24, bone: 'pelvis', parentLm: null, isLeg: true },
  { name: 'knee_l', lm: 25, bone: 'thigh_l', parentLm: 23, isLeg: true },
  { name: 'knee_r', lm: 26, bone: 'thigh_r', parentLm: 24, isLeg: true },
  { name: 'ankle_l', lm: 27, bone: 'calf_l', parentLm: 25, isLeg: true },
  { name: 'ankle_r', lm: 28, bone: 'calf_r', parentLm: 26, isLeg: true },
];

const BONE_CHAIN_MAP: Record<BodyBoneName, number[]> = {
  root: [],
  pelvis: [23, 24],
  spine_01: [11, 12],
  spine_02: [11, 12],
  spine_03: [11, 12],
  spine_04: [11, 12],
  spine_05: [11, 12],
  neck_01: [0],
  neck_02: [0],
  head: [0],
  clavicle_l: [11],
  upperarm_l: [13],
  lowerarm_l: [15],
  hand_l: [15],
  clavicle_r: [12],
  upperarm_r: [14],
  lowerarm_r: [16],
  hand_r: [16],
  thigh_l: [25],
  calf_l: [27],
  foot_l: [27],
  thigh_r: [26],
  calf_r: [28],
  foot_r: [28],
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function buildDefaultGains(bones: readonly BodyBoneName[]): Partial<Record<BodyBoneName, number>> {
  const g: Partial<Record<BodyBoneName, number>> = {};
  for (const b of bones) g[b] = 1.0;
  return g;
}

/** Computes immediate tracking grade and enforces the 80% detection rejection gate. */
export function gradeSourceTrack(frames: SourceTrackFrame[]): TrackGrade {
  const totalFrames = frames.length;
  if (totalFrames === 0) {
    return {
      totalFrames: 0,
      detectedFrames: 0,
      detectionPct: 0,
      meanVisibility: 0,
      framing: 'none',
      fullBodyFramePct: 0,
      waistUpFramePct: 0,
      maxPeopleSeen: 0,
      legProfile: { hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, ankleL: 0, ankleR: 0, mean: 0 },
      accepted: false,
      rejectReason: 'Rejected: 0 frames captured from video segment.',
    };
  }

  let detectedFrames = 0;
  let fullFrames = 0;
  let waistFrames = 0;
  let visSum = 0;
  let maxPeopleSeen = 0;
  let hipL = 0;
  let hipR = 0;
  let kneeL = 0;
  let kneeR = 0;
  let ankleL = 0;
  let ankleR = 0;

  for (const f of frames) {
    if (f.peopleCount > maxPeopleSeen) maxPeopleSeen = f.peopleCount;
    if (!f.detected || !f.landmarks) continue;
    detectedFrames += 1;
    visSum += f.meanVisibility;
    if (f.framing === 'full') fullFrames += 1;
    else if (f.framing === 'waist-up') waistFrames += 1;

    hipL += f.landmarks[23]?.visibility ?? 0;
    hipR += f.landmarks[24]?.visibility ?? 0;
    kneeL += f.landmarks[25]?.visibility ?? 0;
    kneeR += f.landmarks[26]?.visibility ?? 0;
    ankleL += f.landmarks[27]?.visibility ?? 0;
    ankleR += f.landmarks[28]?.visibility ?? 0;
  }

  const d = Math.max(1, detectedFrames);
  const legProfile = {
    hipL: detectedFrames ? hipL / d : 0,
    hipR: detectedFrames ? hipR / d : 0,
    kneeL: detectedFrames ? kneeL / d : 0,
    kneeR: detectedFrames ? kneeR / d : 0,
    ankleL: detectedFrames ? ankleL / d : 0,
    ankleR: detectedFrames ? ankleR / d : 0,
    mean: detectedFrames ? (hipL + hipR + kneeL + kneeR + ankleL + ankleR) / (6 * d) : 0,
  };

  const detectionPct = (detectedFrames / totalFrames) * 100;
  const fullBodyFramePct = (fullFrames / totalFrames) * 100;
  const waistUpFramePct = (waistFrames / totalFrames) * 100;
  const framing: BodyFraming =
    detectedFrames === 0
      ? 'none'
      : fullFrames / d >= 0.5 && legProfile.mean >= 0.52
        ? 'full'
        : 'waist-up';

  const accepted = detectionPct >= MIN_TRACK_DETECTION_PCT;
  const rejectReason = accepted
    ? null
    : `Rejected: ${detectionPct.toFixed(1)}% detected (< ${MIN_TRACK_DETECTION_PCT}% required) — the brain does not learn from dirty tracks.`;

  return {
    totalFrames,
    detectedFrames,
    detectionPct,
    meanVisibility: detectedFrames ? visSum / d : 0,
    framing,
    fullBodyFramePct,
    waistUpFramePct,
    maxPeopleSeen,
    legProfile,
    accepted,
    rejectReason,
  };
}

/**
 * Applies per-joint gains (0.5–2.0) to a base kumsenye-mocap rig so the rendered character
 * and the exported rig always reflect the exact winning gains.
 */
export function applyGainsToMocapRig(
  baseRig: KumsenyeMocapRigFile,
  gains: Partial<Record<BodyBoneName, number>>
): KumsenyeMocapRigFile {
  const clampedGains: Partial<Record<BodyBoneName, number>> = {};
  for (const b of baseRig.bones) {
    clampedGains[b] = round3(clamp(gains[b] ?? 1.0, MIN_GAIN, MAX_GAIN));
  }

  const frames = baseRig.frames.map((fr) => {
    const body: BodyBoneEulerMap = {};
    for (const [k, euler] of Object.entries(fr.body) as [BodyBoneName, [number, number, number]][]) {
      if (!euler) continue;
      const g = clampedGains[k] ?? 1.0;
      body[k] = [
        round1(clamp(euler[0] * g, -165, 165)),
        round1(clamp(euler[1] * g, -165, 165)),
        round1(clamp(euler[2] * g, -165, 165)),
      ];
    }
    return {
      t: fr.t,
      body,
      ...(fr.__pelvisT ? { __pelvisT: [...fr.__pelvisT] as [number, number, number] } : {}),
    };
  });

  return {
    ...baseRig,
    gains: clampedGains,
    frames,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) * 0.5;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

export interface FusedPelvisPathResult {
  /** Absolute local pelvis position per frame (`bindPos + smoothedPath - path[start]`). */
  pelvisPositions: ([number, number, number] | undefined)[];
  /** Cumulative 3D pelvis travel in meters across the segment. */
  pelvisTravelMeters: number;
  /** Peak Euclidean distance from frame 0 in meters. */
  peakDisplacementMeters: number;
  /** True when a full-body source produces < 0.1 m travel (failed root motion). */
  pelvisPathBroken: boolean;
}

/**
 * THE HIPS RULE (momentum fix):
 * MediaPipe WORLD landmarks are hip-centered (0.00 m root travel).
 * This fuses IMAGE-landmark hip midpoints (X/Y weight shift, bounce, travel)
 * with depth estimated from frame-to-frame torso length vs its median (Z),
 * applies a 5-frame moving average to kill tracker jitter while keeping smooth momentum,
 * and outputs absolute pelvis bone positions: `bindPos + path[i] - path[start]`.
 */
export function computeFusedPelvisPath(
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  framing: BodyFraming
): FusedPelvisPathResult {
  const n = sourceFrames.length;
  if (n === 0 || framing !== 'full') {
    return {
      pelvisPositions: new Array(n).fill(undefined),
      pelvisTravelMeters: 0,
      peakDisplacementMeters: 0,
      pelvisPathBroken: false,
    };
  }

  const bindPos = rest.restLocalPos.get('pelvis');
  if (!bindPos) {
    return {
      pelvisPositions: new Array(n).fill(undefined),
      pelvisTravelMeters: 0,
      peakDisplacementMeters: 0,
      pelvisPathBroken: true,
    };
  }

  // Estimate real-world torso height from the actual Pinoc rest skeleton (meters)
  const pelvisW = rest.restWorldPos.get('pelvis');
  const shLW = rest.restWorldPos.get('upperarm_l');
  const shRW = rest.restWorldPos.get('upperarm_r');
  let restTorsoMeters = 0.52;
  if (pelvisW && shLW && shRW) {
    const shMidW = shLW.clone().lerp(shRW, 0.5);
    const d = shMidW.distanceTo(pelvisW);
    if (Number.isFinite(d) && d > 0.15 && d < 1.2) {
      restTorsoMeters = d;
    }
  }

  // Inverse parent world rotation so rig-world root delta lands strictly in pelvis local space
  const parentName = rest.parentByName.get('pelvis');
  const parentWorldQInv =
    parentName && rest.restWorldQuat.get(parentName as BodyBoneName)
      ? rest.restWorldQuat.get(parentName as BodyBoneName)!.clone().invert()
      : new THREE.Quaternion();

  // Pass 1: gather raw image-space hip midpoint & torso length per frame
  const rawHipX: (number | null)[] = new Array(n).fill(null);
  const rawHipY: (number | null)[] = new Array(n).fill(null);
  const rawTorsoLen: (number | null)[] = new Array(n).fill(null);
  const torsoSamples: number[] = [];

  for (let i = 0; i < n; i += 1) {
    const lms = sourceFrames[i].landmarks;
    if (!lms || lms.length < 33) continue;
    const shL = lms[11];
    const shR = lms[12];
    const hpL = lms[23];
    const hpR = lms[24];
    if (!hpL || !hpR || !shL || !shR) continue;
    if ((hpL.visibility ?? 0) < 0.32 || (hpR.visibility ?? 0) < 0.32) continue;

    const hx = (hpL.x + hpR.x) * 0.5;
    const hy = (hpL.y + hpR.y) * 0.5;
    const sx = (shL.x + shR.x) * 0.5;
    const sy = (shL.y + shR.y) * 0.5;
    const tLen = Math.hypot(sx - hx, sy - hy);
    if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(tLen) || tLen < 0.02) {
      continue;
    }
    rawHipX[i] = hx;
    rawHipY[i] = hy;
    rawTorsoLen[i] = tLen;
    torsoSamples.push(tLen);
  }

  const medianTorso = median(torsoSamples);
  if (torsoSamples.length === 0 || medianTorso < 0.02) {
    return {
      pelvisPositions: new Array(n).fill(undefined),
      pelvisTravelMeters: 0,
      peakDisplacementMeters: 0,
      pelvisPathBroken: true,
    };
  }

  // Convert normalized image-frame coordinates to meters using real torso height vs median image torso
  const metersPerImgUnit = restTorsoMeters / medianTorso;
  const depthScaleMeters = restTorsoMeters * 1.6; // body-scale depth cue (larger torso = closer)

  const worldPath: THREE.Vector3[] = new Array(n);
  const validMask: boolean[] = new Array(n).fill(false);

  for (let i = 0; i < n; i += 1) {
    const hx = rawHipX[i];
    const hy = rawHipY[i];
    const tLen = rawTorsoLen[i];
    if (hx === null || hy === null || tLen === null) continue;
    const scaleRatio = clamp(tLen / medianTorso, 0.55, 1.65);
    // Rig space (+X = rig left / image right when unmirrored, +Y = up, +Z = toward camera)
    worldPath[i] = new THREE.Vector3(
      hx * metersPerImgUnit,
      -hy * metersPerImgUnit,
      (scaleRatio - 1) * depthScaleMeters
    );
    validMask[i] = true;
  }

  // Linearly interpolate across any brief missed frames so pelvis path never snaps to zero
  let firstValid = -1;
  let lastValid = -1;
  for (let i = 0; i < n; i += 1) {
    if (validMask[i]) {
      if (firstValid === -1) firstValid = i;
      lastValid = i;
    }
  }
  if (firstValid === -1) {
    return {
      pelvisPositions: new Array(n).fill(undefined),
      pelvisTravelMeters: 0,
      peakDisplacementMeters: 0,
      pelvisPathBroken: true,
    };
  }
  for (let i = 0; i < firstValid; i += 1) {
    worldPath[i] = worldPath[firstValid].clone();
  }
  for (let i = lastValid + 1; i < n; i += 1) {
    worldPath[i] = worldPath[lastValid].clone();
  }
  let prevV = firstValid;
  for (let i = firstValid + 1; i <= lastValid; i += 1) {
    if (validMask[i]) {
      const gap = i - prevV;
      if (gap > 1) {
        for (let k = 1; k < gap; k += 1) {
          worldPath[prevV + k] = worldPath[prevV].clone().lerp(worldPath[i], k / gap);
        }
      }
      prevV = i;
    }
  }

  // Pass 2: 5-frame moving average (smooth momentum, kill tracker jitter)
  const smoothed: THREE.Vector3[] = new Array(n);
  for (let i = 0; i < n; i += 1) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let cnt = 0;
    for (let k = -2; k <= 2; k += 1) {
      const idx = clamp(i + k, 0, n - 1);
      sx += worldPath[idx].x;
      sy += worldPath[idx].y;
      sz += worldPath[idx].z;
      cnt += 1;
    }
    smoothed[i] = new THREE.Vector3(sx / cnt, sy / cnt, sz / cnt);
  }

  // Anchor at path[start] so frame 0 sits cleanly at bindPos: bindPos + path[i] - path[start]
  const startPt = smoothed[0];
  let cumulativeTravel = 0;
  let peakDisp = 0;
  const pelvisPositions: ([number, number, number] | undefined)[] = new Array(n);
  const deltaLocal = new THREE.Vector3();

  for (let i = 0; i < n; i += 1) {
    if (i > 0) {
      cumulativeTravel += smoothed[i].distanceTo(smoothed[i - 1]);
    }
    deltaLocal.subVectors(smoothed[i], startPt);
    const disp = deltaLocal.length();
    if (disp > peakDisp) peakDisp = disp;
    deltaLocal.applyQuaternion(parentWorldQInv);
    pelvisPositions[i] = [
      round4(bindPos.x + deltaLocal.x),
      round4(bindPos.y + deltaLocal.y),
      round4(bindPos.z + deltaLocal.z),
    ];
  }

  return {
    pelvisPositions,
    pelvisTravelMeters: round3(cumulativeTravel),
    peakDisplacementMeters: round3(peakDisp),
    pelvisPathBroken: cumulativeTravel < MIN_FULL_BODY_PELVIS_TRAVEL_M,
  };
}

/**
 * Collects the exact set of tracked bone names present across converted frames.
 * Waist-up sources naturally omit leg & pelvis bones — never invented.
 */
export function collectPresentBones(frames: { body: BodyBoneEulerMap }[]): BodyBoneName[] {
  const seen = new Set<BodyBoneName>();
  for (const f of frames) {
    for (const k of Object.keys(f.body) as BodyBoneName[]) {
      if (f.body[k]) seen.add(k);
    }
  }
  return BODY_TRACKED_BONES.filter((b) => seen.has(b));
}

/**
 * Normalizes a 2D pose into root-relative, shoulder-width-scaled coordinates.
 * Roots at pelvis (hip midpoint) when visible, falling back to shoulder midpoint for waist-up.
 */
function normalize2DPose(
  lms: PoseLandmarkLike[],
  rootMode: 'pelvis' | 'shoulder-mid'
): { points: Map<number, { x: number; y: number }>; shoulderWidth: number } | null {
  const shL = lms[11];
  const shR = lms[12];
  if (!shL || !shR) return null;
  if ((shL.visibility ?? 0) < 0.35 || (shR.visibility ?? 0) < 0.35) return null;

  const sw = Math.hypot(shL.x - shR.x, shL.y - shR.y);
  if (sw < 0.015) return null;

  let rootX = (shL.x + shR.x) * 0.5;
  let rootY = (shL.y + shR.y) * 0.5;
  if (rootMode === 'pelvis') {
    const hpL = lms[23];
    const hpR = lms[24];
    if (!hpL || !hpR || (hpL.visibility ?? 0) < 0.3 || (hpR.visibility ?? 0) < 0.3) {
      return null;
    }
    rootX = (hpL.x + hpR.x) * 0.5;
    rootY = (hpL.y + hpR.y) * 0.5;
  }

  const points = new Map<number, { x: number; y: number }>();
  for (const j of COMPARE_JOINTS) {
    const p = lms[j.lm];
    if (!p || (p.visibility ?? 0) < 0.32) continue;
    points.set(j.lm, {
      x: (p.x - rootX) / sw,
      y: (p.y - rootY) / sw,
    });
  }
  return { points, shoulderWidth: sw };
}

/**
 * Compares the source video Pose landmarks against the rendered Pinoc character Pose landmarks.
 * All errors are expressed honestly in shoulder-widths (SW).
 * If the renderer wasn't trackable (< 50% detected), returns status: 'render-untrackable'.
 */
export interface CompareOptions {
  /** Optional per-frame hand landmarks from MediaPipe Hand Landmarker (21 points per hand). */
  sourceHands?: ({ left: PoseLandmarkLike[] | null; right: PoseLandmarkLike[] | null } | null)[];
  renderHands?: ({ left: PoseLandmarkLike[] | null; right: PoseLandmarkLike[] | null } | null)[];
}

const HAND_COMPARE_INDICES = [
  { lm: 0, label: 'wrist' },
  { lm: 4, label: 'thumb_tip' },
  { lm: 8, label: 'index_tip' },
  { lm: 12, label: 'middle_tip' },
  { lm: 16, label: 'ring_tip' },
  { lm: 20, label: 'pinky_tip' },
] as const;

export function compareSourceAndRenderTracks(
  sourceLandmarks: (PoseLandmarkLike[] | null)[],
  renderLandmarks: (PoseLandmarkLike[] | null)[],
  framing: BodyFraming,
  options?: CompareOptions
): CompareReport {
  const total = Math.min(sourceLandmarks.length, renderLandmarks.length);
  const srcDetected = sourceLandmarks.filter((l) => l && l.length >= 33).length;
  const renDetected = renderLandmarks.filter((l) => l && l.length >= 33).length;
  const renderDetectionPct = total > 0 ? (renDetected / total) * 100 : 0;

  if (total === 0 || renderDetectionPct < MIN_RENDER_TRACKABLE_PCT) {
    return {
      status: 'render-untrackable',
      reason: `render not trackable — Pose Landmarker detected the rendered character in only ${renDetected}/${total} frames (${renderDetectionPct.toFixed(1)}%, min ${MIN_RENDER_TRACKABLE_PCT}%). Check splat visibility, lighting/scale, and framing.`,
      sourceDetectedFrames: srcDetected,
      renderDetectedFrames: renDetected,
      renderDetectionPct,
      comparedFrames: 0,
      rootMode: framing === 'full' ? 'pelvis' : 'shoulder-mid',
      overallError: null,
      worstJoints: [],
      worstFrames: [],
      perJoint: [],
      perFrame: [],
      perFrameJointErrors: {},
      handPerJoint: [],
      handPerFrameJointErrors: {},
      computedAt: Date.now(),
    };
  }

  const rootMode: 'pelvis' | 'shoulder-mid' = framing === 'full' ? 'pelvis' : 'shoulder-mid';
  const activeJoints = COMPARE_JOINTS.filter((j) => framing === 'full' || !j.isLeg);

  const jointSums = new Map<number, { err: number; bias: number; n: number }>();
  for (const j of activeJoints) jointSums.set(j.lm, { err: 0, bias: 0, n: 0 });

  const perFrame: FrameErrorEntry[] = [];
  const perFrameJointErrors: Record<number, Record<number, number>> = {};
  const handPerFrameJointErrors: Record<number, Record<string, number>> = {};
  const handSums = new Map<string, { lm: number; bone: BodyBoneName; err: number; bias: number; n: number }>();

  let totalErrSum = 0;
  let totalJointSamples = 0;

  for (let i = 0; i < total; i += 1) {
    const sLm = sourceLandmarks[i];
    const rLm = renderLandmarks[i];
    if (!sLm || !rLm) continue;

    const sN = normalize2DPose(sLm, rootMode);
    const rN = normalize2DPose(rLm, rootMode);
    if (!sN || !rN) continue;

    let frameSum = 0;
    let frameN = 0;
    const fMap: Record<number, number> = {};

    for (const j of activeJoints) {
      const sp = sN.points.get(j.lm);
      const rp = rN.points.get(j.lm);
      if (!sp || !rp) continue;

      const d = Math.hypot(sp.x - rp.x, sp.y - rp.y);
      fMap[j.lm] = d;
      frameSum += d;
      frameN += 1;
      totalErrSum += d;
      totalJointSamples += 1;

      // Signed amplitude bias relative to parent joint (positive => render is smaller/undershooting)
      let biasDelta = 0;
      if (j.parentLm !== null) {
        const sPar = sN.points.get(j.parentLm);
        const rPar = rN.points.get(j.parentLm);
        if (sPar && rPar) {
          const svx = sp.x - sPar.x;
          const svy = sp.y - sPar.y;
          const rvx = rp.x - rPar.x;
          const rvy = rp.y - rPar.y;
          const sLen = Math.hypot(svx, svy);
          const rLen = Math.hypot(rvx, rvy);
          if (sLen > 0.08 && rLen > 0.08) {
            const dot = (svx * rvx + svy * rvy) / (sLen * rLen);
            if (dot > 0.25) {
              biasDelta = sLen - rLen;
            } else {
              biasDelta = (Math.abs(sp.x) - Math.abs(rp.x)) * 0.65 + (Math.abs(sp.y) - Math.abs(rp.y)) * 0.35;
            }
          }
        }
      }

      const acc = jointSums.get(j.lm)!;
      acc.err += d;
      acc.bias += biasDelta;
      acc.n += 1;
    }

    // Optional dedicated hand comparison (wrist + 5 fingertips in same pelvis/shoulder-width-normalized space)
    const sHand = options?.sourceHands?.[i];
    const rHand = options?.renderHands?.[i];
    if (sHand && rHand) {
      const sShL = sLm[11];
      const sShR = sLm[12];
      const rShL = rLm[11];
      const rShR = rLm[12];
      const sRootX =
        rootMode === 'pelvis' && sLm[23] && sLm[24]
          ? (sLm[23].x + sLm[24].x) * 0.5
          : (sShL.x + sShR.x) * 0.5;
      const sRootY =
        rootMode === 'pelvis' && sLm[23] && sLm[24]
          ? (sLm[23].y + sLm[24].y) * 0.5
          : (sShL.y + sShR.y) * 0.5;
      const rRootX =
        rootMode === 'pelvis' && rLm[23] && rLm[24]
          ? (rLm[23].x + rLm[24].x) * 0.5
          : (rShL.x + rShR.x) * 0.5;
      const rRootY =
        rootMode === 'pelvis' && rLm[23] && rLm[24]
          ? (rLm[23].y + rLm[24].y) * 0.5
          : (rShL.y + rShR.y) * 0.5;

      const hFrameMap: Record<string, number> = {};
      for (const side of ['left', 'right'] as const) {
        const sh = sHand[side];
        const rh = rHand[side];
        if (!sh || !rh || sh.length < 21 || rh.length < 21) continue;
        const boneName: BodyBoneName = side === 'left' ? 'hand_l' : 'hand_r';
        for (const hj of HAND_COMPARE_INDICES) {
          const sp = sh[hj.lm];
          const rp = rh[hj.lm];
          if (!sp || !rp) continue;
          const sx = (sp.x - sRootX) / sN.shoulderWidth;
          const sy = (sp.y - sRootY) / sN.shoulderWidth;
          const rx = (rp.x - rRootX) / rN.shoulderWidth;
          const ry = (rp.y - rRootY) / rN.shoulderWidth;
          const d = Math.hypot(sx - rx, sy - ry);
          const key = `hand_${side === 'left' ? 'l' : 'r'}_${hj.label}`;
          hFrameMap[key] = d;
          const existing = handSums.get(key) ?? { lm: hj.lm, bone: boneName, err: 0, bias: 0, n: 0 };
          existing.err += d;
          existing.bias += Math.hypot(sx, sy) - Math.hypot(rx, ry);
          existing.n += 1;
          handSums.set(key, existing);
        }
      }
      if (Object.keys(hFrameMap).length > 0) {
        handPerFrameJointErrors[i] = hFrameMap;
      }
    }

    if (frameN > 0) {
      perFrameJointErrors[i] = fMap;
      perFrame.push({
        frameIndex: i,
        timeSec: i / KUMSENYE_FPS,
        meanError: frameSum / frameN,
      });
    }
  }

  if (perFrame.length === 0 || totalJointSamples === 0) {
    return {
      status: 'render-untrackable',
      reason: 'render not trackable — insufficient overlapping shoulders/hips to normalize pose.',
      sourceDetectedFrames: srcDetected,
      renderDetectedFrames: renDetected,
      renderDetectionPct,
      comparedFrames: 0,
      rootMode,
      overallError: null,
      worstJoints: [],
      worstFrames: [],
      perJoint: [],
      perFrame: [],
      perFrameJointErrors: {},
      handPerJoint: [],
      handPerFrameJointErrors: {},
      computedAt: Date.now(),
    };
  }

  const perJoint: JointErrorEntry[] = activeJoints
    .map((j) => {
      const acc = jointSums.get(j.lm)!;
      return {
        jointName: j.name,
        landmarkIndex: j.lm,
        boneName: j.bone,
        meanError: acc.n > 0 ? acc.err / acc.n : 0,
        signedScaleBias: acc.n > 0 ? acc.bias / acc.n : 0,
        sampleCount: acc.n,
      };
    })
    .filter((e) => e.sampleCount > 0)
    .sort((a, b) => b.meanError - a.meanError);

  const handPerJoint: JointErrorEntry[] = [...handSums.entries()]
    .map(([name, acc]) => ({
      jointName: name,
      landmarkIndex: acc.lm,
      boneName: acc.bone,
      meanError: acc.n > 0 ? acc.err / acc.n : 0,
      signedScaleBias: acc.n > 0 ? acc.bias / acc.n : 0,
      sampleCount: acc.n,
    }))
    .sort((a, b) => b.meanError - a.meanError);

  const worstJoints = [...perJoint, ...handPerJoint]
    .sort((a, b) => b.meanError - a.meanError)
    .slice(0, 3);
  const worstFrames = [...perFrame].sort((a, b) => b.meanError - a.meanError).slice(0, 5);

  return {
    status: 'ok',
    reason: null,
    sourceDetectedFrames: srcDetected,
    renderDetectedFrames: renDetected,
    renderDetectionPct,
    comparedFrames: perFrame.length,
    rootMode,
    overallError: totalErrSum / totalJointSamples,
    worstJoints,
    worstFrames,
    perJoint,
    perFrame,
    perFrameJointErrors,
    handPerJoint,
    handPerFrameJointErrors,
    computedAt: Date.now(),
  };
}

export interface GainExclusions {
  /** Frame indices where twist jitter > 6 deg/frame (excluded from spine/twist steering). */
  twistLowConfidenceFrames?: Set<number>;
  /** Map of frameIndex -> landmark indices flagged as occlusion suspected. */
  occlusionSuspectedMap?: Record<number, number[]>;
  /** Map of frameIndex -> sides flagged as elbow suspect (> 0.08 SW). */
  elbowSuspectMap?: Record<number, ('left' | 'right')[]>;
}

const TWIST_BONES = new Set<BodyBoneName>([
  'spine_01',
  'spine_02',
  'spine_03',
  'spine_04',
  'spine_05',
  'pelvis',
]);

/**
 * Computes ONE bounded correction pass for per-joint gains (0.5–2.0).
 * Respects Frame Lab exclusions: low-confidence twist frames never steer spine/pelvis,
 * occlusion-suspected samples and elbow-suspect samples are excluded from joint stats.
 * Also supports reserved hand gain keys: hand_scale_l/r, finger_curl_l/r.
 */
export function computeNextGains(
  currentGains: Partial<Record<BodyBoneName | 'hand_scale_l' | 'hand_scale_r' | 'finger_curl_l' | 'finger_curl_r', number>>,
  bones: readonly BodyBoneName[],
  report: CompareReport,
  roundNumber: number,
  exclusions?: GainExclusions
): Partial<Record<BodyBoneName | 'hand_scale_l' | 'hand_scale_r' | 'finger_curl_l' | 'finger_curl_r', number>> {
  const errByLm = new Map<number, JointErrorEntry>();
  for (const je of report.perJoint) {
    errByLm.set(je.landmarkIndex, je);
  }

  // If frame-level error map & exclusions exist, recompute filtered mean error per landmark
  const filteredErrByLm = new Map<number, number>();
  if (report.perFrameJointErrors && exclusions) {
    const sums = new Map<number, { err: number; n: number }>();
    for (const [fKey, map] of Object.entries(report.perFrameJointErrors)) {
      const fIdx = Number(fKey);
      const occ = exclusions.occlusionSuspectedMap?.[fIdx];
      const occSet = occ ? new Set(occ) : null;
      const elb = exclusions.elbowSuspectMap?.[fIdx];
      for (const [lmKey, val] of Object.entries(map)) {
        const lm = Number(lmKey);
        if (occSet?.has(lm)) continue;
        if (elb?.includes('left') && (lm === 13 || lm === 15)) continue;
        if (elb?.includes('right') && (lm === 14 || lm === 16)) continue;
        const cur = sums.get(lm) ?? { err: 0, n: 0 };
        cur.err += val;
        cur.n += 1;
        sums.set(lm, cur);
      }
    }
    for (const [lm, acc] of sums.entries()) {
      if (acc.n > 0) filteredErrByLm.set(lm, acc.err / acc.n);
    }
  }

  const totalCompared = Math.max(1, report.comparedFrames);
  const twistLowRatio = (exclusions?.twistLowConfidenceFrames?.size ?? 0) / totalCompared;

  const stepScale = Math.max(0.18, 0.42 / Math.sqrt(Math.max(1, roundNumber)));
  const next: Partial<
    Record<BodyBoneName | 'hand_scale_l' | 'hand_scale_r' | 'finger_curl_l' | 'finger_curl_r', number>
  > = {};

  for (const bone of bones) {
    const cur = clamp(currentGains[bone] ?? 1.0, MIN_GAIN, MAX_GAIN);
    // Low-confidence twist never steers gains on spine/pelvis when majority of segment is noisy
    if (TWIST_BONES.has(bone) && twistLowRatio > 0.5) {
      next[bone] = round3(cur);
      continue;
    }

    const lms = BONE_CHAIN_MAP[bone] ?? [];
    if (lms.length === 0) {
      next[bone] = cur;
      continue;
    }

    let errSum = 0;
    let biasSum = 0;
    let count = 0;
    for (const lm of lms) {
      const entry = errByLm.get(lm);
      if (!entry) continue;
      errSum += filteredErrByLm.get(lm) ?? entry.meanError;
      biasSum += entry.signedScaleBias;
      count += 1;
    }
    if (count === 0) {
      next[bone] = cur;
      continue;
    }

    const meanErr = errSum / count;
    const meanBias = biasSum / count;
    if (meanErr < 0.04) {
      next[bone] = round3(cur);
      continue;
    }

    let delta = 0;
    if (Math.abs(meanBias) > 0.015) {
      delta = Math.sign(meanBias) * Math.min(0.22, meanErr * stepScale);
    } else {
      const dir = roundNumber % 2 === 1 ? -1 : 1;
      delta = dir * Math.min(0.1, meanErr * stepScale * 0.45);
    }

    next[bone] = round3(clamp(cur + delta, MIN_GAIN, MAX_GAIN));
  }

  // Reserved hand gain keys (Section 4e.5): bounded [0.5, 2.0]
  const handEntries = report.handPerJoint ?? [];
  for (const side of ['l', 'r'] as const) {
    const sideHand = handEntries.filter((h) => h.jointName.startsWith(`hand_${side}_`));
    const scaleKey = side === 'l' ? 'hand_scale_l' : 'hand_scale_r';
    const curlKey = side === 'l' ? 'finger_curl_l' : 'finger_curl_r';
    const curScale = clamp(currentGains[scaleKey] ?? 1.0, MIN_GAIN, MAX_GAIN);
    const curCurl = clamp(currentGains[curlKey] ?? 1.0, MIN_GAIN, MAX_GAIN);

    if (sideHand.length === 0) {
      next[scaleKey] = round3(curScale);
      next[curlKey] = round3(curCurl);
      continue;
    }
    const meanHandErr = sideHand.reduce((s, h) => s + h.meanError, 0) / sideHand.length;
    const meanHandBias = sideHand.reduce((s, h) => s + h.signedScaleBias, 0) / sideHand.length;
    if (meanHandErr >= 0.04) {
      const dScale =
        Math.abs(meanHandBias) > 0.015
          ? Math.sign(meanHandBias) * Math.min(0.18, meanHandErr * stepScale * 0.7)
          : 0;
      const dCurl = (roundNumber % 2 === 1 ? 1 : -1) * Math.min(0.12, meanHandErr * stepScale * 0.35);
      next[scaleKey] = round3(clamp(curScale + dScale, MIN_GAIN, MAX_GAIN));
      next[curlKey] = round3(clamp(curCurl + dCurl, MIN_GAIN, MAX_GAIN));
    } else {
      next[scaleKey] = round3(curScale);
      next[curlKey] = round3(curCurl);
    }
  }

  return next;
}

export function buildCleanDanceName(title: string, startSec: number, lengthSec: number): string {
  const clean = title
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-zA-Z0-9\s\-']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 42);
  const segTag = `${Math.round(startSec)}-${Math.round(startSec + lengthSec)}s`;
  return clean ? `${clean} (${segTag})` : `Archive Dance (${segTag})`;
}
