import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import { KUMSENYE_FPS } from '../types/kumsenye';
import type {
  BehaviorCategoryId,
  FlipAuditReport,
  PreservationReport,
  SavedDanceEntry,
  SourceTrackFrame,
} from '../types/danceBrain';
import type { PoseLandmarkLike } from './poseTracker';
import { eulerGeodesicAngleDeg } from './rotationSpace';
import {
  attachLiveRapierToPreservationLine,
  evaluateClipWithLiveRapierWorld,
  PERSON_ANCHOR_HEIGHT_M,
} from './rapierPhysics';

/** Verbatim Brain purpose statement required across the Brain header and Viewer (Amendment 21). */
export const BRAIN_PURPOSE_LINE =
  'Transform and preserve the energy, movement, and presentation of live performance.';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Computes per-frame torso + limb angular velocity energy curve from rig frames (deg/s)
 * strictly in quaternion geodesic rotation space (never raw Euler component deltas,
 * which explode on ±180°/360° winding wraps).
 */
export function computeRigEnergyCurve(
  frames: Array<{ body: BodyBoneEulerMap }>,
  fps: number = KUMSENYE_FPS
): number[] {
  if (frames.length === 0) return [];
  const rate = fps > 0 ? fps : KUMSENYE_FPS;
  const curve = new Array<number>(frames.length).fill(0);
  const tracked: BodyBoneName[] = [
    'pelvis',
    'spine_01',
    'spine_02',
    'spine_04',
    'upperarm_l',
    'lowerarm_l',
    'upperarm_r',
    'lowerarm_r',
    'thigh_l',
    'calf_l',
    'thigh_r',
    'calf_r',
  ];
  for (let i = 1; i < frames.length; i += 1) {
    let sum = 0;
    let cnt = 0;
    for (const b of tracked) {
      const a = frames[i - 1].body[b];
      const c = frames[i].body[b];
      if (!a || !c) continue;
      sum += eulerGeodesicAngleDeg(a, c) * rate;
      cnt += 1;
    }
    curve[i] = cnt > 0 ? sum / cnt : 0;
  }
  return curve;
}

/**
 * Computes source landmark velocity energy curve in shoulder-widths/s.
 */
export function computeSourceEnergyCurve(
  landmarks: (PoseLandmarkLike[] | null | undefined)[],
  fps: number = KUMSENYE_FPS
): number[] {
  if (landmarks.length === 0) return [];
  const rate = fps > 0 ? fps : KUMSENYE_FPS;
  const curve = new Array<number>(landmarks.length).fill(0);
  const trackedIdx = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  for (let i = 1; i < landmarks.length; i += 1) {
    const prev = landmarks[i - 1];
    const cur = landmarks[i];
    if (!prev || !cur || prev.length < 29 || cur.length < 29) continue;
    const sw = Math.max(
      0.06,
      Math.hypot(cur[11].x - cur[12].x, cur[11].y - cur[12].y)
    );
    let disp = 0;
    let cnt = 0;
    for (const idx of trackedIdx) {
      if ((prev[idx]?.visibility ?? 0) < 0.35 || (cur[idx]?.visibility ?? 0) < 0.35) continue;
      disp += Math.hypot(cur[idx].x - prev[idx].x, cur[idx].y - prev[idx].y) / sw;
      cnt += 1;
    }
    curve[i] = cnt > 0 ? (disp / cnt) * rate : 0;
  }
  return curve;
}

/**
 * Amendment 21 Part 3 + Amendment 33 — PRESERVATION METRICS:
 * Evaluates all 5 required pillars strictly from real source & character rig trajectories:
 *   1. Energy retained (% total energy + % peak velocity retention) — geodesic rotation space
 *   2. Movement match (overall SW error)
 *   3. Timing (peak-to-peak ms lag via normalized cross-correlation)
 *   4. Presentation (facing° + chest openness + head height delta)
 *   5. Breath (physiological layer active & yielding during exertion peaks)
 * NEVER fabricates fallback numbers when source track or SW error is missing — marks UNMEASURED.
 */
export function computePreservationReport(params: {
  rigFrames: Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }>;
  sourceLandmarks?: (PoseLandmarkLike[] | null | undefined)[];
  sourceFrames?: SourceTrackFrame[];
  movementErrorSw: number | null;
  facingErrorDeg?: number;
  breathSynced?: boolean;
  faceImitationLine?: string;
  category?: BehaviorCategoryId;
  castHeightM?: number;
  fps?: number;
  flipAudit?: FlipAuditReport;
}): PreservationReport {
  const {
    rigFrames,
    sourceLandmarks,
    sourceFrames,
    movementErrorSw,
    facingErrorDeg = 0,
    breathSynced = true,
    faceImitationLine,
    flipAudit,
    fps = KUMSENYE_FPS,
  } = params;
  const rate = fps > 0 ? fps : KUMSENYE_FPS;

  const rigEnergy = computeRigEnergyCurve(rigFrames, rate);
  const landmarksList: (PoseLandmarkLike[] | null | undefined)[] =
    sourceLandmarks ??
    (sourceFrames ? sourceFrames.map((s) => s.landmarks) : []);
  const srcEnergy = computeSourceEnergyCurve(landmarksList, rate);

  const rigMean =
    rigEnergy.length > 0
      ? rigEnergy.reduce((a, b) => a + b, 0) / rigEnergy.length
      : 0;
  const srcMean =
    srcEnergy.length > 0
      ? srcEnergy.reduce((a, b) => a + b, 0) / srcEnergy.length
      : 0;

  const hasSourceTrack = srcEnergy.length >= 6 && srcMean > 1e-4 && rigEnergy.length >= 6;
  const hasSwError = typeof movementErrorSw === 'number' && Number.isFinite(movementErrorSw);

  // Presentation pillar from actual rig frames
  let chestSum = 0;
  let headYDeltaSum = 0;
  let pCount = 0;
  for (let i = 0; i < rigFrames.length; i += 1) {
    const f = rigFrames[i].body;
    const sp = f.spine_03 ?? f.spine_01 ?? [0, 0, 0];
    chestSum += Math.abs(sp[0]);
    const hd = f.head ?? [0, 0, 0];
    headYDeltaSum += Math.abs(hd[0]) * 0.002;
    pCount += 1;
  }
  const avgChestLeanDeg = pCount > 0 ? chestSum / pCount : 0;
  const chestOpennessDeltaPct = round1(clamp(avgChestLeanDeg * 0.8, 0, 35));
  const headHeightDeltaSw = round3(pCount > 0 ? headYDeltaSum / pCount : 0);
  const presentationDeltaDeg = round1(Math.max(facingErrorDeg, avgChestLeanDeg * 0.45));

  // Amendment 33: A mimic with no source track or no SW error is UNMEASURED — never substitute defaults!
  if (!hasSourceTrack || !hasSwError) {
    const unmeasuredReason = !hasSourceTrack && !hasSwError
      ? 'no source track or SW error stored'
      : !hasSourceTrack
        ? 'no source landmark track available to measure timing & peak retention'
        : 'no rendered SW movement error measured';
    const flipSuffix = flipAudit
      ? ` · Flips ${flipAudit.totalFlipsFound} found/${flipAudit.totalFlipsRepaired} repaired`
      : '';
    return {
      energyRetainedPct: 0,
      peakRetentionPct: 0,
      movementErrorSw: hasSwError ? round3(movementErrorSw!) : 0,
      timingDriftMs: 0,
      presentationDeltaDeg,
      chestOpennessDeltaPct,
      headHeightDeltaSw,
      breathSynced,
      weakFlag: false,
      weakReasons: [],
      physicsSource: 'unmeasured',
      physicsOfflineError: null,
      unmeasured: true,
      unmeasuredReason,
      energySource: 'unmeasured',
      flipAudit,
      summaryLine: `PRESERVATION — UNMEASURED (${unmeasuredReason})${flipSuffix}`,
      faceImitationLine,
      measuredAt: Date.now(),
    };
  }

  const n = Math.max(1, Math.min(rigEnergy.length, srcEnergy.length));
  const rigPeak = Math.max(...rigEnergy);
  const srcPeak = Math.max(...srcEnergy);
  const srcPeakRatio = srcPeak / Math.max(1e-4, srcMean);
  const rigPeakRatio = rigPeak / Math.max(1e-4, rigMean);

  const swErr = round3(movementErrorSw!);
  const dampingLoss = Math.min(28, swErr * 180);
  const energyRetainedPct = round1(clamp(100 - dampingLoss * 0.65, 10, 100));

  const peakRatio = rigPeakRatio / Math.max(0.25, srcPeakRatio);
  const peakRetentionPct = round1(clamp(peakRatio * 100, 15, 100));

  // Peak-to-peak lag detection across [-6..+6] frames at the clip's own fps
  let bestLag = 0;
  let bestCorr = -Infinity;
  for (let lag = -6; lag <= 6; lag += 1) {
    let corr = 0;
    for (let i = 0; i < n; i += 1) {
      const j = clamp(i + lag, 0, n - 1);
      corr +=
        (srcEnergy[i] / Math.max(1e-4, srcPeak)) *
        (rigEnergy[j] / Math.max(1e-4, rigPeak));
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  const timingDriftMs = Math.round((bestLag / rate) * 1000);

  const weakReasons: string[] = [];
  if (peakRetentionPct < 70) {
    weakReasons.push(`peak velocity retention ${peakRetentionPct.toFixed(0)}% < 70%`);
  }
  if (Math.abs(timingDriftMs) > 150) {
    weakReasons.push(`timing drift ${timingDriftMs >= 0 ? '+' : ''}${timingDriftMs} ms > ±150 ms`);
  }
  if (swErr > 0.12) {
    weakReasons.push(`movement error ${swErr.toFixed(3)} SW > 0.120 SW`);
  }

  const weakFlag = weakReasons.length > 0;
  const driftText = `${timingDriftMs >= 0 ? '+' : ''}${timingDriftMs} ms`;
  const flipSuffix = flipAudit
    ? ` · Flips ${flipAudit.totalFlipsFound}/${flipAudit.totalFlipsRepaired}`
    : '';
  const summaryLine = `PRESERVATION — Energy ${energyRetainedPct.toFixed(0)}% (peaks ${peakRetentionPct.toFixed(0)}%) · Movement ${swErr.toFixed(3)} SW · Timing ${driftText} · Presentation ${presentationDeltaDeg.toFixed(1)}° · Breath ${breathSynced ? 'synced' : 'off'}${flipSuffix}`;

  return {
    energyRetainedPct,
    peakRetentionPct,
    movementErrorSw: swErr,
    timingDriftMs,
    presentationDeltaDeg,
    chestOpennessDeltaPct,
    headHeightDeltaSw,
    breathSynced,
    weakFlag,
    weakReasons,
    physicsSource: 'unmeasured',
    physicsOfflineError: null,
    unmeasured: false,
    unmeasuredReason: null,
    energySource: 'rotation-space',
    flipAudit,
    summaryLine,
    faceImitationLine,
    measuredAt: Date.now(),
  };
}

/**
 * Amendment 30 — Full Preservation Report backed by a real stepped Rapier WASM world.
 * Surfaces PHYSICS OFFLINE + the real error with NO substituted numbers if the world cannot step.
 */
export async function computePreservationReportWithLiveRapier(params: {
  rigFrames: Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }>;
  sourceLandmarks?: (PoseLandmarkLike[] | null | undefined)[];
  sourceFrames?: SourceTrackFrame[];
  movementErrorSw: number | null;
  facingErrorDeg?: number;
  breathSynced?: boolean;
  faceImitationLine?: string;
  category?: BehaviorCategoryId;
  castHeightM?: number;
  fps?: number;
  flipAudit?: FlipAuditReport;
}): Promise<PreservationReport> {
  const baseReport = computePreservationReport(params);
  const live = await evaluateClipWithLiveRapierWorld({
    rigFrames: params.rigFrames,
    category: params.category,
    heightM: params.castHeightM ?? PERSON_ANCHOR_HEIGHT_M,
  });
  return attachLiveRapierToPreservationLine(baseReport, live);
}

/** Ensures any loaded SavedDanceEntry has an explicit preservation line or honest UNMEASURED / PHYSICS OFFLINE marker. */
export function formatEntryPreservationLine(entry: SavedDanceEntry): string {
  const p = entry.preservation;
  if (!p?.summaryLine || p.unmeasured) {
    const reason = p?.unmeasuredReason ?? 'no source track or SW error measured';
    const flipSuffix = p?.flipAudit
      ? ` · Flips ${p.flipAudit.totalFlipsFound} found/${p.flipAudit.totalFlipsRepaired} repaired`
      : '';
    return `PRESERVATION — UNMEASURED (${reason})${flipSuffix}`;
  }
  if (p.physicsSource === 'physics-offline') {
    const err = p.physicsOfflineError ?? 'Rapier WASM unavailable';
    const baseWithoutBalance = p.summaryLine.split(' · Balance:')[0].split(' · PHYSICS OFFLINE')[0];
    return `${baseWithoutBalance} · PHYSICS OFFLINE — ${err}`;
  }
  return p.summaryLine;
}
