import type { FaceFrame } from '../types/kumsenye';
import type { FaceMuscleConfidence, LiveExpression } from './faceTracker';

export interface CapturedFaceSnapshot {
  id: string;
  castId: string;
  label: string;
  /** Normalized valence (-1 negative/tense .. +1 warm/smile) inferred from captured data */
  valence: number;
  /** Normalized arousal (0 calm .. 1 wide/active) inferred from captured data */
  arousal: number;
  frame: FaceFrame;
  extras: {
    smile: number;
    cheekRaise: number;
    pucker: number;
    browDown: number;
    lipLiftLeft: number;
    lipLiftRight: number;
    browRaiseLeft: number;
    browRaiseRight: number;
    cheekSquintLeft: number;
    cheekSquintRight: number;
    noseSneer: number;
    blinkLeft: number;
    blinkRight: number;
  };
  muscleConfidence: FaceMuscleConfidence | null;
  capturedAt: number;
}

export interface BoundedEmotionDialResult {
  castId: string;
  sampleCount: number;
  frame: FaceFrame;
  extras: CapturedFaceSnapshot['extras'];
  /** True when the dial target falls outside the min/max convex span of THIS person's captures */
  outOfCapturedRange: boolean;
  /** Exact clamped valence & arousal actually evaluated inside the person's data */
  clampedValence: number;
  clampedArousal: number;
  rangeNote: string;
  nearestLabels: string[];
  valenceBounds: [number, number] | null;
  arousalBounds: [number, number] | null;
}

export const FACE_LIBRARY_STORAGE_KEY = 'kumsenye_face_library_v1';

const NEUTRAL_EXTRAS: CapturedFaceSnapshot['extras'] = {
  smile: 0,
  cheekRaise: 0,
  pucker: 0,
  browDown: 0,
  lipLiftLeft: 0,
  lipLiftRight: 0,
  browRaiseLeft: 0,
  browRaiseRight: 0,
  cheekSquintLeft: 0,
  cheekSquintRight: 0,
  noseSneer: 0,
  blinkLeft: 0,
  blinkRight: 0,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function readStore(): Record<string, CapturedFaceSnapshot[]> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(FACE_LIBRARY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CapturedFaceSnapshot[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(data: Record<string, CapturedFaceSnapshot[]>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FACE_LIBRARY_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function listPersonFaceCaptures(castId: string): CapturedFaceSnapshot[] {
  const store = readStore();
  return Array.isArray(store[castId]) ? store[castId] : [];
}

export function clearPersonFaceCaptures(castId: string): void {
  const store = readStore();
  delete store[castId];
  writeStore(store);
}

/**
 * Infers real captured valence & arousal directly from THIS person's measured facial muscle channels
 * (never injects generic stock presets).
 */
export function inferValenceArousalFromExpression(expr: LiveExpression): {
  valence: number;
  arousal: number;
} {
  const positivePull = expr.smile * 0.72 + expr.cheekRaise * 0.28 + Math.max(0, (expr.lipLiftLeft + expr.lipLiftRight) * 0.5) * 0.35;
  const negativePull = expr.browDown * 0.65 + expr.noseSneer * 0.45 + expr.mouthPress * 0.25 + expr.weirdFace * 0.25;
  const valence = round3(clamp(positivePull - negativePull, -1, 1));
  const arousal = round3(
    clamp01(
      expr.frame.jawOpen * 0.55 +
        expr.frame.browRaise * 0.35 +
        expr.eyeWide * 0.3 +
        Math.abs(expr.smile) * 0.2 +
        expr.pucker * 0.2
    )
  );
  return { valence, arousal };
}

/**
 * Captures a real measured expression snapshot strictly keyed to ONE cast person (`castId`).
 * Overwrites duplicate labels if `replaceSameLabel` is false only keeps newest up to 24 per person.
 */
export function savePersonFaceCapture(
  castId: string,
  label: string,
  expr: LiveExpression,
  muscleConfidence: FaceMuscleConfidence | null = null
): CapturedFaceSnapshot {
  const cleanLabel = label.trim() || 'Captured Expression';
  const { valence, arousal } = inferValenceArousalFromExpression(expr);
  const snap: CapturedFaceSnapshot = {
    id: `fcap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    castId,
    label: cleanLabel,
    valence,
    arousal,
    frame: { ...expr.frame },
    extras: {
      smile: expr.smile,
      cheekRaise: expr.cheekRaise,
      pucker: expr.pucker,
      browDown: expr.browDown,
      lipLiftLeft: expr.lipLiftLeft,
      lipLiftRight: expr.lipLiftRight,
      browRaiseLeft: expr.browRaiseLeft,
      browRaiseRight: expr.browRaiseRight,
      cheekSquintLeft: expr.cheekSquintLeft,
      cheekSquintRight: expr.cheekSquintRight,
      noseSneer: expr.noseSneer,
      blinkLeft: expr.blinkLeft,
      blinkRight: expr.blinkRight,
    },
    muscleConfidence,
    capturedAt: Date.now(),
  };

  const store = readStore();
  const existing = Array.isArray(store[castId]) ? store[castId] : [];
  store[castId] = [snap, ...existing].slice(0, 24);
  writeStore(store);
  return snap;
}

/**
 * Pure helper taking an explicit capture array for deterministic unit tests and UI preview.
 * Strictly blends ONLY between captured expressions belonging to this single person.
 */
export function evaluateBoundedEmotionDialFromCaptures(
  castId: string,
  captures: CapturedFaceSnapshot[],
  targetValence: number,
  targetArousal: number
): BoundedEmotionDialResult {
  const ownCaptures = captures.filter((c) => c.castId === castId);
  if (ownCaptures.length === 0) {
    return {
      castId,
      sampleCount: 0,
      frame: { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 },
      extras: { ...NEUTRAL_EXTRAS },
      outOfCapturedRange: true,
      clampedValence: 0,
      clampedArousal: 0,
      rangeNote: 'OUT OF CAPTURED RANGE — 0 captured expressions for this person yet (dial refuses to invent a face)',
      nearestLabels: [],
      valenceBounds: null,
      arousalBounds: null,
    };
  }

  let minV = Infinity;
  let maxV = -Infinity;
  let minA = Infinity;
  let maxA = -Infinity;
  for (const c of ownCaptures) {
    if (c.valence < minV) minV = c.valence;
    if (c.valence > maxV) maxV = c.valence;
    if (c.arousal < minA) minA = c.arousal;
    if (c.arousal > maxA) maxA = c.arousal;
  }

  const outOfV = targetValence < minV - 0.02 || targetValence > maxV + 0.02;
  const outOfA = targetArousal < minA - 0.02 || targetArousal > maxA + 0.02;
  const clampedValence = round3(clamp(targetValence, minV, maxV));
  const clampedArousal = round3(clamp(targetArousal, minA, maxA));

  // If only 1 capture exists, clamp directly to that single capture without extrapolating
  if (ownCaptures.length === 1) {
    const only = ownCaptures[0];
    const out = Math.abs(targetValence - only.valence) > 0.03 || Math.abs(targetArousal - only.arousal) > 0.03;
    return {
      castId,
      sampleCount: 1,
      frame: { ...only.frame },
      extras: { ...only.extras },
      outOfCapturedRange: out,
      clampedValence: only.valence,
      clampedArousal: only.arousal,
      rangeNote: out
        ? `OUT OF CAPTURED RANGE — locked at "${only.label}" (need >= 2 expressions captured for ${castId})`
        : `At captured "${only.label}" (${castId})`,
      nearestLabels: [only.label],
      valenceBounds: [minV, maxV],
      arousalBounds: [minA, maxA],
    };
  }

  // Inverse-distance convex combination inside the captured cloud (strictly normalized weights sum to 1 -> pure interpolation)
  const scored = ownCaptures
    .map((c) => {
      const dist = Math.hypot(c.valence - clampedValence, c.arousal - clampedArousal);
      return { cap: c, dist };
    })
    .sort((a, b) => a.dist - b.dist);

  if (scored[0].dist < 0.015) {
    const exact = scored[0].cap;
    const out = outOfV || outOfA;
    return {
      castId,
      sampleCount: ownCaptures.length,
      frame: { ...exact.frame },
      extras: { ...exact.extras },
      outOfCapturedRange: out,
      clampedValence,
      clampedArousal,
      rangeNote: out
        ? `OUT OF CAPTURED RANGE — stopped at edge "${exact.label}"`
        : `Captured match: ${exact.label}`,
      nearestLabels: [exact.label],
      valenceBounds: [minV, maxV],
      arousalBounds: [minA, maxA],
    };
  }

  const kNearest = scored.slice(0, Math.min(4, scored.length));
  const rawWeights = kNearest.map((s) => 1 / (s.dist * s.dist + 0.002));
  const weightSum = rawWeights.reduce((a, b) => a + b, 0);

  const frame: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };
  const extras: CapturedFaceSnapshot['extras'] = { ...NEUTRAL_EXTRAS };

  kNearest.forEach((item, idx) => {
    const w = rawWeights[idx] / weightSum;
    frame.jawOpen += item.cap.frame.jawOpen * w;
    frame.mouthWide += item.cap.frame.mouthWide * w;
    frame.browRaise += item.cap.frame.browRaise * w;
    frame.blink += item.cap.frame.blink * w;

    (Object.keys(extras) as (keyof CapturedFaceSnapshot['extras'])[]).forEach((k) => {
      extras[k] += item.cap.extras[k] * w;
    });
  });

  frame.jawOpen = round3(clamp01(frame.jawOpen));
  frame.mouthWide = round3(clamp01(frame.mouthWide));
  frame.browRaise = round3(clamp01(frame.browRaise));
  frame.blink = round3(clamp01(frame.blink));
  (Object.keys(extras) as (keyof CapturedFaceSnapshot['extras'])[]).forEach((k) => {
    extras[k] = round3(extras[k]);
  });

  const nearestLabels = kNearest.slice(0, 2).map((s) => s.cap.label);
  const out = outOfV || outOfA;
  return {
    castId,
    sampleCount: ownCaptures.length,
    frame,
    extras,
    outOfCapturedRange: out,
    clampedValence,
    clampedArousal,
    rangeNote: out
      ? `OUT OF CAPTURED RANGE — clamped to ${castId}'s real span (nearest: ${nearestLabels.join(' ↔ ')})`
      : `Blending ${castId}'s own captures: ${nearestLabels.join(' ↔ ')}`,
    nearestLabels,
    valenceBounds: [minV, maxV],
    arousalBounds: [minA, maxA],
  };
}

/** Storage-backed convenience wrapper keyed strictly to `castId`. */
export function evaluateBoundedEmotionDial(
  castId: string,
  targetValence: number,
  targetArousal: number
): BoundedEmotionDialResult {
  const captures = listPersonFaceCaptures(castId);
  return evaluateBoundedEmotionDialFromCaptures(castId, captures, targetValence, targetArousal);
}

/** Formats Amendment 22 muscle detection line for caption/inspector readouts. */
export function computeFaceImitationScore(muscles: FaceMuscleConfidence | null | undefined): {
  pct: number;
  line: string;
} {
  if (!muscles) {
    return {
      pct: 0,
      line: 'FACE — unmeasured',
    };
  }
  return {
    pct: Math.round(muscles.overallConfidence * 100),
    line: muscles.summaryLine,
  };
}
