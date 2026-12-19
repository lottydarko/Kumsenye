/**
 * Real in-browser emotion calibration & online learning model.
 *
 * Uses L2-regularized multivariate ridge regression solved cleanly via Gaussian
 * elimination with partial pivoting over an 18-dimensional composite feature vector
 * (MediaPipe ARKit-52 blendshapes + head-aligned 3D Euclidean mesh geometry).
 *
 * Zero external API calls, zero latency, trains continuously for as long as the
 * actor chooses to record samples, and persists to localStorage per workspace.
 */

export type EmotionLabel =
  | 'neutral'
  | 'smile'
  | 'jawOpen'
  | 'weirdFace'
  | 'browRaise'
  | 'browDown'
  | 'pucker'
  | 'blink';

export const EMOTION_LABELS: readonly EmotionLabel[] = [
  'neutral',
  'smile',
  'jawOpen',
  'weirdFace',
  'browRaise',
  'browDown',
  'pucker',
  'blink',
] as const;

export const EMOTION_META: Record<EmotionLabel, { label: string; color: string; hint: string }> = {
  neutral: { label: 'Neutral', color: '#a1a7b3', hint: 'Relaxed resting face' },
  smile: { label: 'Smile', color: '#5E92B8', hint: 'Grin, smirk, or full smile' },
  jawOpen: { label: 'Talking', color: '#E09F3E', hint: 'Normal speech / jaw open' },
  weirdFace: { label: 'Weird Face', color: '#E07A9B', hint: 'Grimace, twist, non-speech face' },
  browRaise: { label: 'Brow Up', color: '#6E9B7B', hint: 'Lift both eyebrows' },
  browDown: { label: 'Furrow', color: '#8F7EB8', hint: 'Pinch or lower brows' },
  pucker: { label: 'Pucker', color: '#D08B6C', hint: 'Kiss / "oo" lips' },
  blink: { label: 'Blink', color: '#C57B7B', hint: 'Close eyelids' },
};

/** 18 compact composite features blending neural ARKit scores + 3D mesh ratios */
export const FEATURE_DIM = 18;

export interface TrainingSample {
  label: EmotionLabel;
  x: number[]; // length === FEATURE_DIM
  t: number;
}

export interface TrainedEmotionModel {
  version: 1;
  featureDim: number;
  mean: number[];
  std: number[];
  /** Weight matrix: for each emotion label, bias + FEATURE_DIM weights */
  weights: Partial<Record<EmotionLabel, number[]>>;
  counts: Record<EmotionLabel, number>;
  /** Real in-sample accuracy across trained labels (0..1) */
  fitScore: number;
  totalSamples: number;
  updatedAt: number;
}

export type EmotionPrediction = Record<EmotionLabel, number>;

export const EMPTY_COUNTS: Record<EmotionLabel, number> = {
  neutral: 0,
  smile: 0,
  jawOpen: 0,
  weirdFace: 0,
  browRaise: 0,
  browDown: 0,
  pucker: 0,
  blink: 0,
};

export const EMPTY_PREDICTION: EmotionPrediction = {
  neutral: 0,
  smile: 0,
  jawOpen: 0,
  weirdFace: 0,
  browRaise: 0,
  browDown: 0,
  pucker: 0,
  blink: 0,
};

const STORAGE_KEY = 'kumsenye_emotion_calibration_v1';
const MAX_SAMPLES_PER_LABEL = 600; // generous long-session cap while keeping storage fast

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Solves A * w = b for w using Gaussian elimination with partial pivoting.
 * Mutates copies internally; returns null if singular.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col += 1) {
    // Partial pivot for numerical stability
    let pivotRow = col;
    let pivotAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const val = Math.abs(M[r][col]);
      if (val > pivotAbs) {
        pivotAbs = val;
        pivotRow = r;
      }
    }
    if (pivotAbs < 1e-10) return null;

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j += 1) {
      M[col][j] /= pivot;
    }
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = col; j <= n; j += 1) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Trims per-label sample buffers while keeping an even representation of early,
 * middle, and recent frames if the actor records for a very long time.
 */
export function appendTrainingSample(
  existing: TrainingSample[],
  label: EmotionLabel,
  features: number[]
): TrainingSample[] {
  if (features.length !== FEATURE_DIM) return existing;
  const nextSample: TrainingSample = {
    label,
    x: features.map((v) => (Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0)),
    t: Date.now(),
  };

  const labelItems: TrainingSample[] = [];
  const otherItems: TrainingSample[] = [];
  for (const s of existing) {
    if (s.label === label) labelItems.push(s);
    else otherItems.push(s);
  }
  labelItems.push(nextSample);

  if (labelItems.length > MAX_SAMPLES_PER_LABEL) {
    // Stride-downsample oldest half slightly so long sessions retain full variety
    const kept: TrainingSample[] = [];
    const recentStart = Math.max(0, labelItems.length - 300);
    for (let i = 0; i < recentStart; i += 2) kept.push(labelItems[i]);
    for (let i = recentStart; i < labelItems.length; i += 1) kept.push(labelItems[i]);
    return [...otherItems, ...kept];
  }

  return [...otherItems, ...labelItems];
}

export function getSampleCounts(samples: TrainingSample[]): Record<EmotionLabel, number> {
  const counts: Record<EmotionLabel, number> = { ...EMPTY_COUNTS };
  for (const s of samples) {
    counts[s.label] = (counts[s.label] ?? 0) + 1;
  }
  return counts;
}

/**
 * Fits a regularized Ridge Regression classifier (1-vs-rest) across all emotions
 * that have at least 3 samples (plus any contrasting label / neutral).
 */
export function trainEmotionModel(samples: TrainingSample[]): TrainedEmotionModel | null {
  const counts = getSampleCounts(samples);
  const activeLabels = EMOTION_LABELS.filter((lbl) => counts[lbl] >= 3);
  if (activeLabels.length < 2 || samples.length < 6) {
    return null;
  }

  const N = samples.length;
  const D = FEATURE_DIM;

  // Compute global feature mean & std (with floor to prevent divide-by-zero)
  const mean = new Array<number>(D).fill(0);
  for (const s of samples) {
    for (let j = 0; j < D; j += 1) mean[j] += s.x[j];
  }
  for (let j = 0; j < D; j += 1) mean[j] /= N;

  const std = new Array<number>(D).fill(0);
  for (const s of samples) {
    for (let j = 0; j < D; j += 1) {
      const diff = s.x[j] - mean[j];
      std[j] += diff * diff;
    }
  }
  for (let j = 0; j < D; j += 1) {
    std[j] = Math.max(0.015, Math.sqrt(std[j] / N));
  }

  // Standardized design matrix with bias term at index 0: P = D + 1
  const P = D + 1;
  const XtX: number[][] = Array.from({ length: P }, () => new Array<number>(P).fill(0));
  const labelXtY: Record<EmotionLabel, number[]> = {
    neutral: new Array<number>(P).fill(0),
    smile: new Array<number>(P).fill(0),
    jawOpen: new Array<number>(P).fill(0),
    weirdFace: new Array<number>(P).fill(0),
    browRaise: new Array<number>(P).fill(0),
    browDown: new Array<number>(P).fill(0),
    pucker: new Array<number>(P).fill(0),
    blink: new Array<number>(P).fill(0),
  };

  // Class-balanced weighting so 200 Neutral frames don't drown out 20 Smile frames
  const avgCount = N / activeLabels.length;
  const classWeights: Record<EmotionLabel, number> = { ...EMPTY_COUNTS };
  for (const lbl of activeLabels) {
    classWeights[lbl] = Math.max(0.25, Math.min(4.0, avgCount / Math.max(1, counts[lbl])));
  }

  const z = new Array<number>(P);
  for (const s of samples) {
    if (counts[s.label] < 3) continue;
    const sw = classWeights[s.label];
    z[0] = 1;
    for (let j = 0; j < D; j += 1) {
      z[j + 1] = Math.max(-6, Math.min(6, (s.x[j] - mean[j]) / std[j]));
    }
    for (let r = 0; r < P; r += 1) {
      const wr = sw * z[r];
      labelXtY[s.label][r] += wr;
      for (let c = r; c < P; c += 1) {
        XtX[r][c] += wr * z[c];
      }
    }
  }

  // Symmetrize & add L2 ridge penalty (skip bias term at 0)
  const lambda = Math.max(1.2, N * 0.035);
  for (let r = 0; r < P; r += 1) {
    for (let c = 0; c < r; c += 1) {
      XtX[r][c] = XtX[c][r];
    }
    if (r > 0) XtX[r][r] += lambda;
    else XtX[r][r] += 1e-4;
  }

  const weights: Partial<Record<EmotionLabel, number[]>> = {};
  for (const lbl of activeLabels) {
    const w = solveLinearSystem(XtX, labelXtY[lbl]);
    if (w) weights[lbl] = w;
  }

  // Compute genuine in-sample top-1 classification accuracy across active labels
  let correct = 0;
  let evaluated = 0;
  for (const s of samples) {
    if (counts[s.label] < 3) continue;
    evaluated += 1;
    let bestLbl: EmotionLabel = activeLabels[0];
    let bestScore = -Infinity;
    for (const lbl of activeLabels) {
      const w = weights[lbl];
      if (!w) continue;
      let y = w[0];
      for (let j = 0; j < D; j += 1) {
        y += w[j + 1] * Math.max(-6, Math.min(6, (s.x[j] - mean[j]) / std[j]));
      }
      if (y > bestScore) {
        bestScore = y;
        bestLbl = lbl;
      }
    }
    if (bestLbl === s.label) correct += 1;
  }

  return {
    version: 1,
    featureDim: D,
    mean,
    std,
    weights,
    counts,
    fitScore: evaluated > 0 ? Math.round((correct / evaluated) * 100) / 100 : 0,
    totalSamples: N,
    updatedAt: Date.now(),
  };
}

/** Runs real-time inference (< 0.02 ms) on a single 18-dim feature vector. */
export function predictEmotions(
  model: TrainedEmotionModel | null,
  features: number[] | undefined
): EmotionPrediction | null {
  if (!model || !features || features.length !== model.featureDim) return null;

  const out: EmotionPrediction = { ...EMPTY_PREDICTION };
  for (const lbl of EMOTION_LABELS) {
    const w = model.weights[lbl];
    if (!w) continue;
    let raw = w[0];
    for (let j = 0; j < model.featureDim; j += 1) {
      const z = Math.max(-6, Math.min(6, (features[j] - model.mean[j]) / model.std[j]));
      raw += w[j + 1] * z;
    }
    // Gentle noise floor so resting states stay crisp at 0 while trained cues reach 1.0
    const scaled = raw <= 0.12 ? 0 : (raw - 0.12) / 0.82;
    out[lbl] = Math.round(clamp01(scaled) * 1000) / 1000;
  }
  return out;
}

/** Returns blend authority (0..0.78) based on how many samples exist for a label + neutral. */
export function getLabelBlendWeight(
  model: TrainedEmotionModel | null,
  label: EmotionLabel
): number {
  if (!model || !model.weights[label]) return 0;
  const labelCount = model.counts[label] ?? 0;
  const totalOther = model.totalSamples - labelCount;
  if (labelCount < 3 || totalOther < 3) return 0;
  const maturity = clamp01(Math.min(labelCount, totalOther) / 24);
  return 0.35 + maturity * 0.43; // ramps 0.35 → 0.78 as actor trains longer
}

export interface PersistedCalibration {
  version: 1;
  samples: TrainingSample[];
  updatedAt: number;
}

export function loadSavedCalibration(): TrainingSample[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<PersistedCalibration>;
    if (parsed.version !== 1 || !Array.isArray(parsed.samples)) return [];
    return parsed.samples.filter(
      (s): s is TrainingSample =>
        Boolean(s) &&
        EMOTION_LABELS.includes(s.label as EmotionLabel) &&
        Array.isArray(s.x) &&
        s.x.length === FEATURE_DIM
    );
  } catch {
    return [];
  }
}

export function saveCalibration(samples: TrainingSample[]): void {
  try {
    const payload: PersistedCalibration = {
      version: 1,
      samples,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TrainingSuggestion {
  label: EmotionLabel;
  reason: string;
}

/**
 * Real active-learning coach: inspects sample counts, standardized class recall,
 * and confusion pairs (e.g. Talking vs Weird Face) to tell the actor exactly what
 * to train next.
 */
export function suggestNextTrainingTarget(
  samples: TrainingSample[],
  model: TrainedEmotionModel | null
): TrainingSuggestion {
  const counts = getSampleCounts(samples);
  const coreOrder: EmotionLabel[] = ['neutral', 'smile', 'jawOpen', 'weirdFace', 'browRaise', 'pucker'];

  for (const lbl of coreOrder) {
    if (counts[lbl] < 8) {
      if (lbl === 'neutral') {
        return { label: lbl, reason: 'Record a relaxed resting baseline first.' };
      }
      if (lbl === 'smile') {
        return { label: lbl, reason: 'Add smile frames (smirk + full grin) so smiles lock cleanly.' };
      }
      if (lbl === 'jawOpen') {
        return { label: lbl, reason: 'Add normal talking / jaw-open frames.' };
      }
      if (lbl === 'weirdFace') {
        return { label: lbl, reason: 'Train non-speech weird faces so grimaces never read as talking.' };
      }
      return {
        label: lbl,
        reason: `Needs ${Math.max(1, 8 - counts[lbl])} more ${EMOTION_META[lbl].label.toLowerCase()} frames.`,
      };
    }
  }

  if (model) {
    // Check real per-label recall to surface the weakest or most confused expression
    const perCorrect: Record<EmotionLabel, number> = { ...EMPTY_COUNTS };
    const perTotal: Record<EmotionLabel, number> = { ...EMPTY_COUNTS };
    const confusedWith: Partial<Record<EmotionLabel, Partial<Record<EmotionLabel, number>>>> = {};

    for (const s of samples) {
      if (!model.weights[s.label]) continue;
      perTotal[s.label] += 1;
      let bestLbl: EmotionLabel = s.label;
      let bestScore = -Infinity;
      for (const lbl of EMOTION_LABELS) {
        const w = model.weights[lbl];
        if (!w) continue;
        let y = w[0];
        for (let j = 0; j < model.featureDim; j += 1) {
          y += w[j + 1] * Math.max(-6, Math.min(6, (s.x[j] - model.mean[j]) / model.std[j]));
        }
        if (y > bestScore) {
          bestScore = y;
          bestLbl = lbl;
        }
      }
      if (bestLbl === s.label) {
        perCorrect[s.label] += 1;
      } else {
        if (!confusedWith[s.label]) confusedWith[s.label] = {};
        confusedWith[s.label]![bestLbl] = (confusedWith[s.label]![bestLbl] ?? 0) + 1;
      }
    }

    let worstLbl: EmotionLabel | null = null;
    let worstRecall = 1.01;
    let worstRival: EmotionLabel | null = null;

    for (const lbl of EMOTION_LABELS) {
      if (perTotal[lbl] < 3) continue;
      const recall = perCorrect[lbl] / perTotal[lbl];
      if (recall < worstRecall) {
        worstRecall = recall;
        worstLbl = lbl;
        const rivals = confusedWith[lbl];
        if (rivals) {
          let topRival: EmotionLabel | null = null;
          let topCount = 0;
          for (const [rk, rv] of Object.entries(rivals) as [EmotionLabel, number][]) {
            if (rv > topCount) {
              topCount = rv;
              topRival = rk;
            }
          }
          worstRival = topRival;
        } else {
          worstRival = null;
        }
      }
    }

    if (worstLbl && worstRecall < 0.9) {
      const pct = Math.round(worstRecall * 100);
      return {
        label: worstLbl,
        reason: worstRival
          ? `${EMOTION_META[worstLbl].label} (${pct}%) overlaps with ${EMOTION_META[worstRival].label} — add more variety.`
          : `${EMOTION_META[worstLbl].label} fit is ${pct}% — record a few more angles.`,
      };
    }
  }

  // Otherwise suggest whichever label has the fewest samples for balanced long-session learning
  let smallestLbl: EmotionLabel = 'weirdFace';
  let smallestCount = Infinity;
  for (const lbl of EMOTION_LABELS) {
    if (counts[lbl] < smallestCount) {
      smallestCount = counts[lbl];
      smallestLbl = lbl;
    }
  }
  return {
    label: smallestLbl,
    reason: `Strong fit (${Math.round((model?.fitScore ?? 0) * 100)}%) — add more ${EMOTION_META[smallestLbl].label.toLowerCase()} samples anytime.`,
  };
}

export function clearSavedCalibration(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
