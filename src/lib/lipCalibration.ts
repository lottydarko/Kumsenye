import {
  DEFAULT_BASELINE,
  type GeometricBaseline,
  type RawLipSample,
} from './faceTracker';
import type { FaceFrame } from '../types/kumsenye';

export type TruthLabel = 'open' | 'half' | 'closed' | null;

export interface CalibrationPassRecord {
  pass: number;
  timestamp: number;
  accuracyPct: number;
  falseOpen: number;
  falseClosed: number;
  flaps: number;
  labeledCount: number;
}

export interface ComparisonStats {
  totalFrames: number;
  labeledCount: number;
  openLabeledCount: number;
  halfLabeledCount: number;
  closedLabeledCount: number;
  correctCount: number;
  accuracyPct: number | null;
  falseOpenFrames: number[]; // output opened, user says SHOULD be closed
  falseClosedFrames: number[]; // output closed, user says SHOULD be open/half
  underOpenFrames: number[]; // user says open, output barely opened (< 0.25)
  overOpenHalfFrames: number[]; // user says half/parted, output flew too wide (> 0.72) or shut (< 0.08)
  flapFrames: number[]; // rapid Open<->Closed chatter flips (<= 5 frames apart)
  predictedOpenCount: number;
  predictedClosedCount: number;
  errorFrames: number[]; // sorted union of falseOpen + falseClosed + half mismatches
}

export interface SimulatedSeries {
  jawOpen: number[];
  lipGapNorm: number[];
  rawJawNorm: number[];
  isOpen: boolean[];
  openGapNormThreshold: number;
  closeGapNormThreshold: number;
}

export interface CalibrationSolveResult {
  nextBaseline: GeometricBaseline;
  beforeStats: ComparisonStats;
  afterStats: ComparisonStats;
  simulated: SimulatedSeries;
  note: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clamp((sorted.length - 1) * p, 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Simulates the exact continuous proportional jaw/lip tracker (with restGapFloor,
 * jawGain, holdSnap deadband, and asymmetric open/close debounce) across raw lip samples.
 */
export function simulateLipSeries(
  rawSamples: (RawLipSample | null)[],
  baseline: GeometricBaseline,
  sensitivity: number = 1.0
): SimulatedSeries {
  const restGap = baseline.lipsCalibrated
    ? baseline.lipGapRatio
    : Math.min(0.052, baseline.lipGapRatio);
  const lipSpan = Math.max(0.065, baseline.openLipGapRatio - restGap);
  const restArea = baseline.lipsCalibrated
    ? baseline.lipAreaRatio
    : Math.min(0.025, baseline.lipAreaRatio);
  const areaSpan = Math.max(0.028, baseline.openLipAreaRatio - restArea);
  const jawSpan = Math.max(0.24, baseline.openRawJaw - 0.05);

  const jawGain = clamp(baseline.jawGain ?? 0.92, 0.3, 2.2);
  const restGapFloor = clamp(baseline.restGapFloor ?? 0.08, 0, 0.42);
  const holdSnap = clamp(baseline.holdSnap ?? 0.045, 0.008, 0.14);

  const openGapFrac = clamp(baseline.openGapFrac ?? 0.2, 0.06, 0.65);
  const closeGapFrac = clamp(baseline.closeGapFrac ?? 0.08, 0.01, Math.max(0.03, openGapFrac - 0.04));
  const openAreaFrac = clamp(baseline.openAreaFrac ?? 0.22, 0.06, 0.65);
  const closeAreaFrac = clamp(baseline.closeAreaFrac ?? 0.09, 0.01, Math.max(0.03, openAreaFrac - 0.04));
  const openRawJawGate = clamp(baseline.openRawJawGate ?? 0.22, 0.08, 0.65);
  const closeRawJawGate = clamp(baseline.closeRawJawGate ?? 0.09, 0.02, Math.max(0.04, openRawJawGate - 0.04));

  const openGapThreshold = baseline.lipsCalibrated ? lipSpan * openGapFrac : 0.028;
  const closeGapThreshold = baseline.lipsCalibrated ? lipSpan * closeGapFrac : 0.011;
  const openAreaThreshold = baseline.lipsCalibrated ? areaSpan * openAreaFrac : 0.014;
  const closeAreaThreshold = baseline.lipsCalibrated ? areaSpan * closeAreaFrac : 0.005;

  const jawOpen: number[] = [];
  const lipGapNorm: number[] = [];
  const rawJawNorm: number[] = [];
  const isOpen: boolean[] = [];

  let latchedOpen = false;
  let openStreak = 0;
  let closeStreak = 0;
  let heldJawValue = 0;
  let smoothedJaw = 0;

  for (let i = 0; i < rawSamples.length; i += 1) {
    const s = rawSamples[i];
    if (!s) {
      jawOpen.push(round2(smoothedJaw));
      lipGapNorm.push(0);
      rawJawNorm.push(0);
      isOpen.push(latchedOpen);
      continue;
    }

    const gapDelta = Math.max(0, s.lipGapRatio - restGap);
    const areaDelta = Math.max(0, s.lipAreaRatio - restArea);
    const gNorm = clamp01(Math.max(gapDelta / lipSpan, (areaDelta / areaSpan) * 0.92));
    const rNorm = clamp01(s.rawJaw / Math.max(0.25, baseline.openRawJaw));

    const softFloor = baseline.lipsCalibrated ? restGapFloor * 0.75 : Math.max(0.11, restGapFloor);
    const gProportional = clamp01((gNorm - softFloor) / Math.max(0.2, 1 - softFloor));
    const nProportional = s.rawJaw < 0.06 ? 0 : clamp01((s.rawJaw - 0.06) / jawSpan);
    const rawCombined = clamp01(gProportional * 0.74 + nProportional * 0.26);
    const scaledOpen = clamp01(rawCombined * jawGain);

    let nextState = latchedOpen;
    if (!latchedOpen) {
      if (
        gapDelta > openGapThreshold ||
        areaDelta > openAreaThreshold ||
        scaledOpen > Math.max(0.12, restGapFloor + 0.06) ||
        (s.rawJaw > openRawJawGate && (gapDelta > closeGapThreshold || areaDelta > closeAreaThreshold))
      ) {
        nextState = true;
      }
    } else {
      const lipsSealed = gapDelta < closeGapThreshold && areaDelta < closeAreaThreshold;
      if (lipsSealed && s.rawJaw < closeRawJawGate && scaledOpen < 0.05) {
        nextState = false;
      } else if (s.mouthClose > 0.5 && lipsSealed && scaledOpen < 0.08) {
        nextState = false;
      }
    }

    if (nextState) {
      closeStreak = 0;
      if (!latchedOpen) {
        openStreak += 1;
        if (openStreak >= 2 || gNorm > 0.35) {
          latchedOpen = true;
          openStreak = 0;
        }
      }
    } else if (latchedOpen) {
      openStreak = 0;
      closeStreak += 1;
      if (closeStreak >= 3) {
        latchedOpen = false;
        closeStreak = 0;
      }
    } else {
      openStreak = 0;
      closeStreak = 0;
    }

    const rawTarget = clamp01((scaledOpen < 0.035 && !nextState ? 0 : scaledOpen) * sensitivity);
    if (Math.abs(rawTarget - heldJawValue) >= holdSnap || rawTarget === 0) {
      heldJawValue = rawTarget;
    }
    const targetJaw = latchedOpen || heldJawValue > 0.04 ? heldJawValue : 0;

    const alpha = Math.abs(targetJaw - smoothedJaw) < 0.04 ? 0.32 : targetJaw > smoothedJaw ? 0.68 : 0.52;
    smoothedJaw = smoothedJaw + (targetJaw - smoothedJaw) * alpha;
    if (!latchedOpen && smoothedJaw < 0.035) smoothedJaw = 0;

    jawOpen.push(round2(clamp01(smoothedJaw)));
    lipGapNorm.push(round2(gNorm));
    rawJawNorm.push(round2(rNorm));
    isOpen.push(latchedOpen);
  }

  return {
    jawOpen,
    lipGapNorm,
    rawJawNorm,
    isOpen,
    openGapNormThreshold: clamp01(openGapThreshold / lipSpan),
    closeGapNormThreshold: clamp01(closeGapThreshold / lipSpan),
  };
}

/**
 * Compares model open/parted/closed output against user ground-truth labels and detects rapid
 * open<->closed chatter flips so you can spot exactly where stillness or hold broke.
 */
export function computeComparisonStats(
  frames: FaceFrame[],
  truthLabels: TruthLabel[],
  openThreshold: number = 0.055
): ComparisonStats {
  const falseOpenFrames: number[] = [];
  const falseClosedFrames: number[] = [];
  const underOpenFrames: number[] = [];
  const overOpenHalfFrames: number[] = [];
  const flapFrames: number[] = [];
  let labeledCount = 0;
  let openLabeledCount = 0;
  let halfLabeledCount = 0;
  let closedLabeledCount = 0;
  let correctCount = 0;
  let predictedOpenCount = 0;
  let predictedClosedCount = 0;

  let prevState: boolean | null = null;
  let lastFlipIdx = -999;

  for (let i = 0; i < frames.length; i += 1) {
    const val = frames[i]?.jawOpen ?? 0;
    const predOpen = val >= openThreshold;
    if (predOpen) predictedOpenCount += 1;
    else predictedClosedCount += 1;

    if (prevState !== null && predOpen !== prevState) {
      if (i - lastFlipIdx <= 5) {
        flapFrames.push(i);
      }
      lastFlipIdx = i;
    }
    prevState = predOpen;

    const truth = truthLabels[i] ?? null;
    if (!truth) continue;
    labeledCount += 1;
    if (truth === 'open') {
      openLabeledCount += 1;
      if (predOpen) {
        correctCount += 1;
        if (val < 0.25) underOpenFrames.push(i);
      } else {
        falseClosedFrames.push(i);
      }
    } else if (truth === 'half') {
      halfLabeledCount += 1;
      if (val >= 0.08 && val <= 0.72) {
        correctCount += 1;
      } else {
        overOpenHalfFrames.push(i);
        if (val < 0.08) falseClosedFrames.push(i);
      }
    } else {
      closedLabeledCount += 1;
      if (!predOpen) {
        correctCount += 1;
      } else {
        falseOpenFrames.push(i);
      }
    }
  }

  const errorFrames = Array.from(
    new Set([...falseOpenFrames, ...falseClosedFrames, ...overOpenHalfFrames])
  ).sort((a, b) => a - b);

  return {
    totalFrames: frames.length,
    labeledCount,
    openLabeledCount,
    halfLabeledCount,
    closedLabeledCount,
    correctCount,
    accuracyPct: labeledCount > 0 ? Math.round((correctCount / labeledCount) * 100) : null,
    falseOpenFrames,
    falseClosedFrames,
    underOpenFrames,
    overOpenHalfFrames,
    flapFrames,
    predictedOpenCount,
    predictedClosedCount,
    errorFrames,
  };
}

/**
 * Calibrates baseline + proportional jawGain + restGapFloor + holdSnap directly from
 * labeled Closed / Parted (Half) / Open frames in a recorded video.
 */
export function solveCalibrationFromLabels(
  currentBaseline: GeometricBaseline,
  currentFrames: FaceFrame[],
  rawSamples: (RawLipSample | null)[],
  truthLabels: TruthLabel[],
  sensitivity: number = 1.0
): CalibrationSolveResult | null {
  const closedSamples: RawLipSample[] = [];
  const halfSamples: RawLipSample[] = [];
  const openSamples: RawLipSample[] = [];

  for (let i = 0; i < rawSamples.length; i += 1) {
    const s = rawSamples[i];
    const t = truthLabels[i];
    if (!s || !t) continue;
    if (t === 'closed') closedSamples.push(s);
    else if (t === 'half') halfSamples.push(s);
    else if (t === 'open') openSamples.push(s);
  }

  if (closedSamples.length < 2 && halfSamples.length < 2 && openSamples.length < 2) {
    return null;
  }

  const base: GeometricBaseline = { ...DEFAULT_BASELINE, ...currentBaseline };
  const beforeStats = computeComparisonStats(currentFrames, truthLabels);

  let lipGapRatio = base.lipGapRatio;
  let lipAreaRatio = base.lipAreaRatio;
  let mouthRatio = base.mouthRatio;
  let cornerLift = base.cornerLift;
  let liftLeft = base.liftLeft;
  let liftRight = base.liftRight;
  let lipTwist = base.lipTwist;
  let lipProtrusion = base.lipProtrusion;
  let cheekCornerRatio = base.cheekCornerRatio;
  let openLipGapRatio = base.openLipGapRatio;
  let openLipAreaRatio = base.openLipAreaRatio;
  let openRawJaw = base.openRawJaw;

  if (closedSamples.length >= 2) {
    lipGapRatio = round3(percentile(closedSamples.map((s) => s.lipGapRatio), 0.8));
    lipAreaRatio = round3(percentile(closedSamples.map((s) => s.lipAreaRatio), 0.8));
    mouthRatio = round3(percentile(closedSamples.map((s) => s.mouthRatio), 0.5));
    cornerLift = round3(percentile(closedSamples.map((s) => s.cornerLift), 0.5));
    liftLeft = round3(percentile(closedSamples.map((s) => s.liftLeft), 0.5));
    liftRight = round3(percentile(closedSamples.map((s) => s.liftRight), 0.5));
    lipTwist = round3(percentile(closedSamples.map((s) => s.lipTwist), 0.5));
    lipProtrusion = round3(percentile(closedSamples.map((s) => s.lipProtrusion), 0.5));
    cheekCornerRatio = round3(percentile(closedSamples.map((s) => s.cheekCornerRatio), 0.5));
  }

  if (openSamples.length >= 2) {
    const p85Gap = percentile(openSamples.map((s) => s.lipGapRatio), 0.85);
    const p85Area = percentile(openSamples.map((s) => s.lipAreaRatio), 0.85);
    const p85Jaw = percentile(openSamples.map((s) => s.rawJaw), 0.85);
    openLipGapRatio = round3(Math.max(lipGapRatio + 0.065, p85Gap));
    openLipAreaRatio = round3(Math.max(lipAreaRatio + 0.028, p85Area));
    openRawJaw = round3(Math.max(0.28, p85Jaw));
  } else {
    openLipGapRatio = round3(Math.max(lipGapRatio + 0.085, base.openLipGapRatio));
    openLipAreaRatio = round3(Math.max(lipAreaRatio + 0.036, base.openLipAreaRatio));
  }

  // Sweep floor + gain + holdSnap to flatten closed frames, keep parted frames in 0.12..0.68, and hold open steady
  const floorCandidates = [0.06, 0.12, 0.18, 0.24, 0.32];
  const gainCandidates = halfSamples.length > 0 || openSamples.length > 0
    ? [0.65, 0.8, 0.95, 1.15, 1.35]
    : [base.jawGain ?? 0.92];
  const holdCandidates = [0.045, 0.07];

  let bestScore = -Infinity;
  let bestBaseline: GeometricBaseline = {
    ...base,
    lipGapRatio,
    lipAreaRatio,
    mouthRatio,
    cornerLift,
    liftLeft,
    liftRight,
    lipTwist,
    lipProtrusion,
    cheekCornerRatio,
    openLipGapRatio,
    openLipAreaRatio,
    openRawJaw,
    lipsCalibrated: true,
    calibrationRevision: (base.calibrationRevision ?? 0) + 1,
  };
  let bestSim = simulateLipSeries(rawSamples, bestBaseline, sensitivity);
  let bestAfterStats = computeComparisonStats(
    bestSim.jawOpen.map((j) => ({ jawOpen: j, mouthWide: 0, browRaise: 0, blink: 0 })),
    truthLabels
  );

  for (const floor of floorCandidates) {
    const openG = round2(Math.min(0.55, Math.max(0.14, floor + 0.08)));
    const closeG = round2(Math.max(0.05, openG * 0.42));
    for (const gain of gainCandidates) {
      for (const hold of holdCandidates) {
        const candidate: GeometricBaseline = {
          ...bestBaseline,
          restGapFloor: floor,
          jawGain: gain,
          holdSnap: hold,
          openGapFrac: openG,
          closeGapFrac: closeG,
          openAreaFrac: round2(Math.min(0.58, openG + 0.03)),
          closeAreaFrac: round2(Math.max(0.05, (openG + 0.03) * 0.42)),
          openRawJawGate: round2(Math.min(0.45, Math.max(0.18, floor + 0.12))),
          closeRawJawGate: round2(Math.max(0.06, (floor + 0.12) * 0.42)),
        };
        const sim = simulateLipSeries(rawSamples, candidate, sensitivity);
        const simFrames: FaceFrame[] = sim.jawOpen.map((j) => ({
          jawOpen: j,
          mouthWide: 0,
          browRaise: 0,
          blink: 0,
        }));
        const stats = computeComparisonStats(simFrames, truthLabels);

        // Reward matching closed/parted/open accurately AND penalize false opens & chatter flaps
        let halfCenterBonus = 0;
        if (halfSamples.length > 0) {
          let errSum = 0;
          let cnt = 0;
          for (let i = 0; i < truthLabels.length; i += 1) {
            if (truthLabels[i] === 'half') {
              errSum += Math.abs(sim.jawOpen[i] - 0.4);
              cnt += 1;
            }
          }
          if (cnt > 0) halfCenterBonus = -(errSum / cnt) * 18;
        }

        const score =
          stats.correctCount * 10 -
          stats.falseOpenFrames.length * 4 -
          stats.flapFrames.length * 2.5 -
          stats.overOpenHalfFrames.length * 2 +
          halfCenterBonus +
          (closedSamples.length > 0 && openSamples.length === 0 && halfSamples.length === 0
            ? -stats.predictedOpenCount * 0.4
            : 0);

        if (score > bestScore) {
          bestScore = score;
          bestBaseline = candidate;
          bestSim = sim;
          bestAfterStats = stats;
        }
      }
    }
  }

  const parts: string[] = [];
  if (closedSamples.length >= 2) parts.push(`${closedSamples.length} closed`);
  if (halfSamples.length >= 2) parts.push(`${halfSamples.length} parted`);
  if (openSamples.length >= 2) parts.push(`${openSamples.length} open`);
  const beforeAcc = beforeStats.accuracyPct ?? 0;
  const afterAcc = bestAfterStats.accuracyPct ?? 0;
  const note = `Calibrated (${parts.join(' · ')}): ${beforeAcc}% → ${afterAcc}% · openness ${(bestBaseline.jawGain ?? 0.92).toFixed(2)}× · floor ${Math.round((bestBaseline.restGapFloor ?? 0.08) * 100)}%`;

  return {
    nextBaseline: bestBaseline,
    beforeStats,
    afterStats: bestAfterStats,
    simulated: bestSim,
    note,
  };
}
