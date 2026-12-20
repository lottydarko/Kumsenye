import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import { KUMSENYE_FPS } from '../types/kumsenye';
import type {
  FacingFrameSample,
  FacingSolverReport,
  SourceTrackFrame,
  TurnSegmentEntry,
} from '../types/danceBrain';

/** Exact load-bearing thresholds from Addendum 2 — Section 8 Facing Solver. */
export const FACING_THRESHOLDS = {
  PELVIS_SMOOTH_WINDOW: 25,
  FOOT_VIS_MIN: 0.5,
  FOOT_CONTEST_DEG: 45,
  LINE_FLIP_STEP_DEG: 45,
  TURN_MIN_DELTA_DEG: 60,
  TURN_WINDOW_FRAMES: 48, // 2 s at 24 fps
  TWIST_CLAMP_DEG: 50, // [-50, +50] deg
  FACING_STEP_CAP_DEG: 12, // 288 deg/s at 24 fps
  FLIP_EXCESS_PCT: 10,
} as const;

const SPINE_BONES: readonly BodyBoneName[] = [
  'spine_01',
  'spine_02',
  'spine_03',
  'spine_04',
  'spine_05',
];
const SPINE_SHARES: readonly number[] = [0.1, 0.15, 0.2, 0.25, 0.3];

const RAD_TO_DEG = 180 / Math.PI;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function wrapDeg(a: number): number {
  let d = a;
  while (d > 180) d -= 360;
  while (d <= -180) d += 360;
  return d;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
}

function yawFromPair(
  a: { x: number; y: number; z: number } | undefined,
  b: { x: number; y: number; z: number } | undefined
): number {
  if (!a || !b) return 0;
  // Horizontal heading perpendicular to the left->right shoulder/hip axis in world space
  return Math.atan2(-(b.z - a.z), b.x - a.x) * RAD_TO_DEG;
}

function footYawFromLandmarks(
  lms: { x: number; y: number; z: number; visibility?: number }[] | null
): number | null {
  if (!lms || lms.length < 33) return null;
  const dirs: number[] = [];
  // Left ankle (27) -> left foot index (31)
  if (
    (lms[27]?.visibility ?? 0) >= FACING_THRESHOLDS.FOOT_VIS_MIN &&
    (lms[31]?.visibility ?? 0) >= FACING_THRESHOLDS.FOOT_VIS_MIN
  ) {
    const dx = lms[31].x - lms[27].x;
    const dz = lms[31].z - lms[27].z;
    if (Math.hypot(dx, dz) > 0.01) dirs.push(Math.atan2(dx, -dz) * RAD_TO_DEG);
  }
  // Right ankle (28) -> right foot index (32)
  if (
    (lms[28]?.visibility ?? 0) >= FACING_THRESHOLDS.FOOT_VIS_MIN &&
    (lms[32]?.visibility ?? 0) >= FACING_THRESHOLDS.FOOT_VIS_MIN
  ) {
    const dx = lms[32].x - lms[28].x;
    const dz = lms[32].z - lms[28].z;
    if (Math.hypot(dx, dz) > 0.01) dirs.push(Math.atan2(dx, -dz) * RAD_TO_DEG);
  }
  if (dirs.length === 0) return null;
  if (dirs.length === 1) return dirs[0];
  return dirs[0] + wrapDeg(dirs[1] - dirs[0]) * 0.5;
}

/**
 * Addendum 2 (Section 8) — Coupled Facing Solver:
 * Solves chest rotation, pelvis rotation, and turning as ONE coupled problem BEFORE conversion.
 * - Torso twist = chest yaw − pelvis yaw (common-mode noise cancels).
 * - Unwraps pelvis yaw; any single-frame step > 45° is re-anchored (±180°) and logged as FACING_FLIP_REPAIRED.
 * - Smooths pelvis yaw over a 25-frame window; feet (ankle→toe, vis ≥ 0.5) win when disagreeing > 45°.
 * - Hard caps: twist ∈ [−50°, +50°], facing step ≤ 12°/frame (288°/s @ 24 fps).
 * - Detects turn segments: cumulative smoothed pelvis yaw ≥ 60° within 2 s while twist stays in bounds.
 */
export function solveFacingCoupled(sourceFrames: SourceTrackFrame[]): FacingSolverReport {
  const n = sourceFrames.length;
  if (n === 0) {
    return {
      twistMinDeg: 0,
      twistMaxDeg: 0,
      twistMedianStepDeg: 0,
      facingFlipRepairedFrames: [],
      facingFlipRepairedPct: 0,
      facingFlipRanges: [],
      facingExceedsTenPct: false,
      contestedFacingFrames: [],
      contestedFacingPct: 0,
      turns: [],
      perFrame: [],
      summary: 'Facing: no frames.',
    };
  }

  const rawChest = new Array<number>(n).fill(0);
  const rawPelvis = new Array<number>(n).fill(0);
  const rawTwist = new Array<number>(n).fill(0);
  const footYaws = new Array<number | null>(n).fill(null);

  for (let i = 0; i < n; i += 1) {
    const wl = sourceFrames[i].worldLandmarks ?? sourceFrames[i].landmarks;
    const im = sourceFrames[i].landmarks;
    if (wl && wl.length >= 25) {
      rawChest[i] = yawFromPair(wl[11], wl[12]);
      rawPelvis[i] = yawFromPair(wl[23], wl[24]);
      rawTwist[i] = wrapDeg(rawChest[i] - rawPelvis[i]);
    }
    footYaws[i] = footYawFromLandmarks(im);
  }

  // (8b) Unwrap pelvis yaw & repair ±180° line-flip artifacts when step > 45°
  const unwrappedPelvis = new Array<number>(n).fill(0);
  const flipRepairedFlags = new Array<boolean>(n).fill(false);
  const flipOffsets = new Array<number>(n).fill(0);
  unwrappedPelvis[0] = rawPelvis[0];

  for (let i = 1; i < n; i += 1) {
    const prev = unwrappedPelvis[i - 1];
    let cur = rawPelvis[i];
    // Continuous unwrap toward previous
    let delta = wrapDeg(cur - prev);
    let offset = 0;
    if (Math.abs(delta) > FACING_THRESHOLDS.LINE_FLIP_STEP_DEG) {
      // Check ±180° line-flip re-anchor to minimize travel
      const flipPlus = wrapDeg(cur + 180 - prev);
      const flipMinus = wrapDeg(cur - 180 - prev);
      const bestFlip = Math.abs(flipPlus) <= Math.abs(flipMinus) ? flipPlus : flipMinus;
      if (Math.abs(bestFlip) < Math.abs(delta)) {
        delta = bestFlip;
        offset = flipPlus === bestFlip ? 180 : -180;
        flipRepairedFlags[i] = true;
        flipOffsets[i] = offset;
      }
    }
    unwrappedPelvis[i] = prev + delta;
  }

  // (8a) 25-frame centered moving average on unwrapped pelvis yaw
  const halfWin = Math.floor(FACING_THRESHOLDS.PELVIS_SMOOTH_WINDOW / 2);
  const smoothedPelvis = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    const lo = Math.max(0, i - halfWin);
    const hi = Math.min(n - 1, i + halfWin);
    let sum = 0;
    let cnt = 0;
    for (let k = lo; k <= hi; k += 1) {
      sum += unwrappedPelvis[k];
      cnt += 1;
    }
    smoothedPelvis[i] = cnt > 0 ? sum / cnt : unwrappedPelvis[i];
  }

  // Anchor facing against feet (>45° disagreement -> flagged "facing: contested", feet win)
  // + Apply hard caps: twist ∈ [-50°, +50°], facing step ≤ 12°/frame
  const perFrame: FacingFrameSample[] = [];
  const facingFlipRepairedFrames: number[] = [];
  const contestedFacingFrames: number[] = [];
  const twistSteps: number[] = [];
  let twistMin = Infinity;
  let twistMax = -Infinity;

  let prevFacing = smoothedPelvis[0];

  for (let i = 0; i < n; i += 1) {
    const footYaw = footYaws[i];
    let targetFacing = smoothedPelvis[i];
    let contested = false;

    if (footYaw !== null) {
      const diff = wrapDeg(footYaw - smoothedPelvis[i]);
      if (Math.abs(diff) > FACING_THRESHOLDS.FOOT_CONTEST_DEG) {
        contested = true;
        contestedFacingFrames.push(i);
        // Feet win when pelvis line and feet disagree by > 45°
        targetFacing = smoothedPelvis[i] + diff;
      }
    }

    let clampedStep = false;
    let facingDeg = targetFacing;
    if (i > 0) {
      const step = targetFacing - prevFacing;
      if (Math.abs(step) > FACING_THRESHOLDS.FACING_STEP_CAP_DEG) {
        facingDeg = prevFacing + Math.sign(step) * FACING_THRESHOLDS.FACING_STEP_CAP_DEG;
        clampedStep = true;
      }
    }
    prevFacing = facingDeg;

    const twistDeg = clamp(rawTwist[i], -FACING_THRESHOLDS.TWIST_CLAMP_DEG, FACING_THRESHOLDS.TWIST_CLAMP_DEG);
    if (twistDeg < twistMin) twistMin = twistDeg;
    if (twistDeg > twistMax) twistMax = twistDeg;
    if (i > 0) twistSteps.push(Math.abs(twistDeg - perFrame[i - 1].twistDeg));
    if (flipRepairedFlags[i]) facingFlipRepairedFrames.push(i);

    perFrame.push({
      frameIndex: i,
      facingDeg: round1(facingDeg),
      twistDeg: round1(twistDeg),
      chestYawRawDeg: round1(rawChest[i]),
      pelvisYawRawDeg: round1(rawPelvis[i]),
      pelvisYawSmoothedDeg: round1(smoothedPelvis[i]),
      footYawDeg: footYaw !== null ? round1(footYaw) : null,
      contested,
      flipRepaired: flipRepairedFlags[i],
      clampedStep,
    });
  }

  // Collapse flip-repaired frame indices into contiguous ranges
  const facingFlipRanges: { startFrame: number; endFrame: number; offsetDeg: number }[] = [];
  let rIdx = 0;
  while (rIdx < facingFlipRepairedFrames.length) {
    const start = facingFlipRepairedFrames[rIdx];
    let end = start;
    const offsetDeg = flipOffsets[start] || 180;
    while (
      rIdx + 1 < facingFlipRepairedFrames.length &&
      facingFlipRepairedFrames[rIdx + 1] <= end + 2
    ) {
      rIdx += 1;
      end = facingFlipRepairedFrames[rIdx];
    }
    facingFlipRanges.push({ startFrame: start, endFrame: end, offsetDeg });
    rIdx += 1;
  }

  // (8c) Detect TURN segments: cumulative smoothed pelvis yaw >= 60° within 2 s (48 frames)
  const turns: TurnSegmentEntry[] = [];
  const win = FACING_THRESHOLDS.TURN_WINDOW_FRAMES;
  let tIdx = 0;
  while (tIdx < n - 6) {
    const endCheck = Math.min(n - 1, tIdx + win);
    let maxAbsDelta = 0;
    let bestEnd = tIdx;
    let bestDelta = 0;
    for (let k = tIdx + 6; k <= endCheck; k += 1) {
      const d = smoothedPelvis[k] - smoothedPelvis[tIdx];
      // Verify twist stayed inside anatomical bounds across candidate turn
      const twistOk =
        Math.abs(perFrame[k].twistDeg) <= FACING_THRESHOLDS.TWIST_CLAMP_DEG &&
        Math.abs(perFrame[tIdx].twistDeg) <= FACING_THRESHOLDS.TWIST_CLAMP_DEG;
      if (twistOk && Math.abs(d) > maxAbsDelta) {
        maxAbsDelta = Math.abs(d);
        bestEnd = k;
        bestDelta = d;
      }
    }
    if (maxAbsDelta >= FACING_THRESHOLDS.TURN_MIN_DELTA_DEG) {
      // Midpoint = fastest instantaneous rotation point inside the turn
      let fastestFrame = Math.floor((tIdx + bestEnd) / 2);
      let maxSpeed = -1;
      for (let k = tIdx + 1; k <= bestEnd; k += 1) {
        const spd = Math.abs(smoothedPelvis[k] - smoothedPelvis[k - 1]);
        if (spd > maxSpeed) {
          maxSpeed = spd;
          fastestFrame = k;
        }
      }
      turns.push({
        direction: bestDelta >= 0 ? 'turn-left' : 'turn-right',
        startFrame: tIdx,
        endFrame: bestEnd,
        midpointFrame: fastestFrame,
        startFacingDeg: round1(smoothedPelvis[tIdx]),
        endFacingDeg: round1(smoothedPelvis[bestEnd]),
        deltaDeg: round1(bestDelta),
      });
      tIdx = bestEnd + 1;
    } else {
      tIdx += 1;
    }
  }

  const denom = Math.max(1, n);
  const flipPct = round1((facingFlipRepairedFrames.length / denom) * 100);
  const contestedPct = round1((contestedFacingFrames.length / denom) * 100);
  const exceedsTen = flipPct > FACING_THRESHOLDS.FLIP_EXCESS_PCT;
  const tMin = Number.isFinite(twistMin) ? round1(twistMin) : 0;
  const tMax = Number.isFinite(twistMax) ? round1(twistMax) : 0;
  const medStep = round1(median(twistSteps));

  const summary = `Facing: twist ${tMin}°..${tMax}° (med step ${medStep}°/f) · ${flipPct}% flip-repaired${exceedsTen ? ' (>10%)' : ''} · ${turns.length} turn(s)${contestedPct > 0 ? ` · ${contestedPct}% contested` : ''}.`;

  return {
    twistMinDeg: tMin,
    twistMaxDeg: tMax,
    twistMedianStepDeg: medStep,
    facingFlipRepairedFrames,
    facingFlipRepairedPct: flipPct,
    facingFlipRanges,
    facingExceedsTenPct: exceedsTen,
    contestedFacingFrames,
    contestedFacingPct: contestedPct,
    turns,
    perFrame,
    summary,
  };
}

/**
 * Section 8d — Structural rig application:
 * Chest and pelvis yaw are NEVER written independently.
 * Rig gets pelvis facing + distributed torso twist via exact Bend Rule spine shares (10/15/20/25/30%).
 */
export function applyFacingSolutionToFrames(
  frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[],
  facing: FacingSolverReport
): { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] {
  return frames.map((fr, idx) => {
    const fSample = facing.perFrame[idx];
    if (!fSample) return fr;
    const nextBody: BodyBoneEulerMap = { ...fr.body };
    const p = nextBody.pelvis ?? [0, 0, 0];
    // Anchor pelvis yaw solely from coupled facing solver
    nextBody.pelvis = [p[0], fSample.facingDeg, p[2]];
    // Distribute clamped twist through spine_01..05 (chest inherits facing through spine chain)
    let cum = 0;
    SPINE_BONES.forEach((b, sIdx) => {
      cum += SPINE_SHARES[sIdx];
      const existing = nextBody[b] ?? [0, 0, 0];
      nextBody[b] = [existing[0], round1(fSample.twistDeg * cum), existing[2]];
    });
    return {
      ...fr,
      body: nextBody,
    };
  });
}

export function describeTurnWindow(turn: TurnSegmentEntry): string {
  const dur = ((turn.endFrame - turn.startFrame + 1) / KUMSENYE_FPS).toFixed(2);
  return `${turn.direction} f${turn.startFrame}–f${turn.endFrame} (mid f${turn.midpointFrame}, ${turn.deltaDeg > 0 ? '+' : ''}${turn.deltaDeg}°, ${dur}s)`;
}
