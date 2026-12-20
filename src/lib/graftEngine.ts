import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import type { GraftBenchmarkResult } from '../types/danceBrain';
import type { PoseLandmarkLike } from './poseTracker';
import { predictTailFramesPrior } from './poseBrain';

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function interpolateBodyPose(
  a: BodyBoneEulerMap,
  b: BodyBoneEulerMap,
  t: number
): BodyBoneEulerMap {
  const out: BodyBoneEulerMap = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<BodyBoneName>;
  for (const k of keys) {
    const va = a[k] ?? [0, 0, 0];
    const vb = b[k] ?? [0, 0, 0];
    out[k] = [
      va[0] + (vb[0] - va[0]) * t,
      va[1] + (vb[1] - va[1]) * t,
      va[2] + (vb[2] - va[2]) * t,
    ];
  }
  return out;
}

function meanEulerErrorSw(a: BodyBoneEulerMap, b: BodyBoneEulerMap): number {
  const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)])) as BodyBoneName[];
  if (keys.length === 0) return 0;
  let sum = 0;
  let cnt = 0;
  for (const k of keys) {
    const va = a[k] ?? [0, 0, 0];
    const vb = b[k] ?? [0, 0, 0];
    const deg = Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]) / Math.sqrt(3);
    // Approximate SW displacement equivalence (~0.0085 SW per deg on limb lever)
    sum += deg * 0.0085;
    cnt += 1;
  }
  return cnt > 0 ? sum / cnt : 0;
}

/**
 * Addendum 3 — §9 THE GRAFT:
 * Three-way empirical gap-fill benchmark on an artificially masked clean window:
 *   1. Linear / boundary interpolation
 *   2. Pose Brain damped-velocity predictor (marked PRIOR)
 *   3. 50/50 ensemble of Interpolation + Pose Brain predictor
 * Never guesses which wins — measures SW residuals on held-out interior frames and reports winner.
 */
export function runGraftCompetition(
  clipName: string,
  frames: { t: number; body: BodyBoneEulerMap }[],
  maskLen = 8
): GraftBenchmarkResult {
  const n = frames.length;
  if (n < maskLen + 8) {
    return {
      clipName,
      maskStartFrame: 0,
      maskEndFrame: Math.max(0, n - 1),
      interpolationErrSw: 0,
      poseBrainErrSw: 0,
      ensembleErrSw: 0,
      winner: 'interpolation',
      note: 'Clip shorter than 16 frames — insufficient margin for masked Graft test.',
      measuredAt: Date.now(),
    };
  }

  const start = Math.floor((n - maskLen) * 0.5);
  const end = start + maskLen - 1;
  const leftAnchor = frames[Math.max(0, start - 1)].body;
  const rightAnchor = frames[Math.min(n - 1, end + 1)].body;

  // Compute damped-velocity prediction using only frames BEFORE the mask
  const prefix = frames.slice(0, start);
  const pbPred = predictTailFramesPrior(prefix, maskLen);

  let interpSum = 0;
  let brainSum = 0;
  let ensSum = 0;

  for (let i = 0; i < maskLen; i += 1) {
    const gt = frames[start + i].body;
    const t = (i + 1) / (maskLen + 1);
    const interpPose = interpolateBodyPose(leftAnchor, rightAnchor, t);
    const brainPose = pbPred[i]?.body ?? leftAnchor;
    const ensPose = interpolateBodyPose(interpPose, brainPose, 0.5);

    interpSum += meanEulerErrorSw(interpPose, gt);
    brainSum += meanEulerErrorSw(brainPose, gt);
    ensSum += meanEulerErrorSw(ensPose, gt);
  }

  const interpolationErrSw = round3(interpSum / maskLen);
  const poseBrainErrSw = round3(brainSum / maskLen);
  const ensembleErrSw = round3(ensSum / maskLen);

  let winner: GraftBenchmarkResult['winner'] = 'interpolation';
  let bestErr = interpolationErrSw;
  if (poseBrainErrSw < bestErr) {
    bestErr = poseBrainErrSw;
    winner = 'pose-brain';
  }
  if (ensembleErrSw < bestErr) {
    winner = 'ensemble';
  }

  return {
    clipName,
    maskStartFrame: start,
    maskEndFrame: end,
    interpolationErrSw,
    poseBrainErrSw,
    ensembleErrSw,
    winner,
    note: `Masked f${start}–f${end}: interp ${interpolationErrSw.toFixed(3)} SW · prior ${poseBrainErrSw.toFixed(3)} SW · 50/50 ${ensembleErrSw.toFixed(3)} SW → winner: ${winner}`,
    measuredAt: Date.now(),
  };
}

/**
 * §11 Mirror Mode symmetry metric comparing Take A against Take B (left-right mirrored bones).
 */
export function evaluateMirrorSymmetry(
  takeAName: string,
  takeA: { body: BodyBoneEulerMap }[],
  takeBName: string,
  takeB: { body: BodyBoneEulerMap }[]
): {
  framesCompared: number;
  leftVsRightDeltaDeg: number;
  symmetryVerdict: 'symmetric' | 'asymmetry-flagged';
  summary: string;
} {
  const n = Math.min(takeA.length, takeB.length);
  if (n === 0) {
    return {
      framesCompared: 0,
      leftVsRightDeltaDeg: 0,
      symmetryVerdict: 'asymmetry-flagged',
      summary: 'No overlapping frames to compare Take A and Take B.',
    };
  }
  const pairs: Array<[BodyBoneName, BodyBoneName]> = [
    ['upperarm_l', 'upperarm_r'],
    ['lowerarm_l', 'lowerarm_r'],
    ['thigh_l', 'thigh_r'],
    ['calf_l', 'calf_r'],
  ];
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < n; i += 1) {
    const a = takeA[i].body;
    const b = takeB[i].body;
    for (const [lBone, rBone] of pairs) {
      const al = a[lBone];
      const br = b[rBone];
      if (al && br) {
        // Mirror around sagittal X/Z signs vs Y
        const diff = Math.hypot(al[0] - br[0], al[1] + br[1], al[2] + br[2]) / Math.sqrt(3);
        sum += diff;
        cnt += 1;
      }
    }
  }
  const delta = cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : 0;
  const ok = delta <= 14.0;
  return {
    framesCompared: n,
    leftVsRightDeltaDeg: delta,
    symmetryVerdict: ok ? 'symmetric' : 'asymmetry-flagged',
    summary: `Mirror (${takeAName} vs ${takeBName}, ${n}f): L/R residual ${delta.toFixed(1)}° (${ok ? 'symmetric' : 'asymmetry > 14°'})`,
  };
}

/** Optional landmark blend helper used when grafting two landmark windows cleanly. */
export function blendLandmarksPair(
  a: PoseLandmarkLike[] | null,
  b: PoseLandmarkLike[] | null,
  alpha: number
): PoseLandmarkLike[] | null {
  if (!a) return b;
  if (!b) return a;
  return a.map((pa, idx) => {
    const pb = b[idx];
    if (!pb) return pa;
    return {
      x: pa.x + (pb.x - pa.x) * alpha,
      y: pa.y + (pb.y - pa.y) * alpha,
      z: pa.z + (pb.z - pa.z) * alpha,
      visibility:
        ((pa.visibility ?? 0.8) * (1 - alpha) + (pb.visibility ?? 0.8) * alpha),
    };
  });
}
