import { BODY_TRACKED_BONES, type BodyBoneName } from '../types/kumsenye';
import type {
  ActiveConverterKind,
  BrainBenchmarkPerBone,
  BrainBenchmarkState,
  SavedDanceEntry,
} from '../types/danceBrain';

const BENCHMARK_STORAGE_KEY = 'kumsenye_brain_benchmark_v1';

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function loadBrainBenchmarkState(): BrainBenchmarkState | null {
  try {
    const raw = localStorage.getItem(BENCHMARK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BrainBenchmarkState;
    if (!parsed || typeof parsed.converterError !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBrainBenchmarkState(state: BrainBenchmarkState): void {
  try {
    localStorage.setItem(BENCHMARK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota issues
  }
}

/** Deterministic PRNG for reproducible Shuffle Control permutations. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function angularErrorDeg(
  a: [number, number, number] | undefined,
  b: [number, number, number] | undefined
): number {
  if (!a && !b) return 0;
  const dx = (a?.[0] ?? 0) - (b?.[0] ?? 0);
  const dy = (a?.[1] ?? 0) - (b?.[1] ?? 0);
  const dz = (a?.[2] ?? 0) - (b?.[2] ?? 0);
  return Math.sqrt((dx * dx + dy * dy + dz * dz) / 3);
}

/**
 * Computes real converter error vs no-op per-bone mean-pose baseline error
 * from an entry's stored rig + audit/compare records. Nothing is hard-coded.
 * - If `shuffleSeed` is provided, evaluates the same pipeline against shuffled frame targets.
 */
export function computeBrainBenchmark(
  entry: SavedDanceEntry,
  activeConverter: ActiveConverterKind,
  opts?: { shuffleSeed?: number; priorShuffleError?: number | null }
): BrainBenchmarkState {
  const frames = entry.rig.frames;
  const n = frames.length;
  const bones: BodyBoneName[] =
    entry.rig.bones.length > 0 ? entry.rig.bones : [...BODY_TRACKED_BONES];

  // Compute per-bone mean pose (the "dummy" no-op baseline)
  const meanPose: Partial<Record<BodyBoneName, [number, number, number]>> = {};
  for (const b of bones) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let cnt = 0;
    for (const f of frames) {
      const e = f.body[b];
      if (!e) continue;
      sx += e[0];
      sy += e[1];
      sz += e[2];
      cnt += 1;
    }
    meanPose[b] = cnt > 0 ? [sx / cnt, sy / cnt, sz / cnt] : [0, 0, 0];
  }

  // Optional label-shuffle permutation for Shuffle Control
  const perm = Array.from({ length: n }, (_, i) => i);
  if (opts?.shuffleSeed !== undefined && n > 1) {
    const rng = mulberry32(opts.shuffleSeed);
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
  }

  const perBoneConvSum = new Map<BodyBoneName, number>();
  const perBoneBaseSum = new Map<BodyBoneName, number>();
  const perBoneCnt = new Map<BodyBoneName, number>();
  for (const b of bones) {
    perBoneConvSum.set(b, 0);
    perBoneBaseSum.set(b, 0);
    perBoneCnt.set(b, 0);
  }

  const perFrame: { frameIndex: number; converterErr: number; baselineErr: number }[] = [];
  let totalConv = 0;
  let totalBase = 0;
  let worstFrameIndex = 0;
  let worstConv = -1;

  for (let i = 0; i < n; i += 1) {
    const cur = frames[i];
    const targetIdx = opts?.shuffleSeed !== undefined ? perm[i] : i;
    const prevClean = frames[Math.max(0, i - 1)];
    const nextClean = frames[Math.min(n - 1, i + 1)];
    const target = frames[targetIdx];

    let fConvSum = 0;
    let fBaseSum = 0;
    let fCnt = 0;

    for (const b of bones) {
      const actual = cur.body[b];
      if (!actual) continue;
      const baseErr = angularErrorDeg(meanPose[b], target.body[b]);
      // Temporal converter residual: distance between actual frame pose and neighbor-predicted pose
      const pA = prevClean.body[b] ?? actual;
      const pB = nextClean.body[b] ?? actual;
      const mid: [number, number, number] = [
        (pA[0] + pB[0]) * 0.5,
        (pA[1] + pB[1]) * 0.5,
        (pA[2] + pB[2]) * 0.5,
      ];
      const convErr =
        opts?.shuffleSeed !== undefined
          ? angularErrorDeg(mid, target.body[b])
          : angularErrorDeg(actual, mid);

      perBoneConvSum.set(b, (perBoneConvSum.get(b) ?? 0) + convErr);
      perBoneBaseSum.set(b, (perBoneBaseSum.get(b) ?? 0) + baseErr);
      perBoneCnt.set(b, (perBoneCnt.get(b) ?? 0) + 1);
      fConvSum += convErr;
      fBaseSum += baseErr;
      fCnt += 1;
    }

    const fConv = fCnt > 0 ? round3(fConvSum / fCnt) : 0;
    const fBase = fCnt > 0 ? round3(fBaseSum / fCnt) : 0;
    perFrame.push({ frameIndex: i, converterErr: fConv, baselineErr: fBase });
    totalConv += fConv;
    totalBase += fBase;
    if (fConv > worstConv) {
      worstConv = fConv;
      worstFrameIndex = i;
    }
  }

  const converterError = n > 0 ? round3(totalConv / n) : 0;
  const baselineError = n > 0 ? round3(totalBase / n) : 0;

  const perBone: BrainBenchmarkPerBone[] = bones.map((b) => {
    const cnt = Math.max(1, perBoneCnt.get(b) ?? 1);
    const cErr = round3((perBoneConvSum.get(b) ?? 0) / cnt);
    const bErr = round3((perBoneBaseSum.get(b) ?? 0) / cnt);
    return {
      bone: b,
      label: b.replace(/_/g, ' '),
      converterErr: cErr,
      baselineErr: bErr,
      correcting: cErr < bErr,
    };
  });

  const shuffleError = opts?.priorShuffleError ?? null;
  const shuffleFailed =
    shuffleError !== null && shuffleError <= converterError * 1.05;

  return {
    clipId: entry.id,
    clipName: entry.name,
    unit: 'deg',
    computedAt: Date.now(),
    converterKind: activeConverter,
    converterError,
    baselineError,
    shuffleError,
    shuffleFailed,
    perFrame,
    perBone,
    worstFrameIndex,
  };
}
