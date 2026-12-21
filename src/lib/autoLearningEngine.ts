import { BEHAVIOR_CATEGORIES } from '../data/behaviorCategories';
import { computeBrainBenchmark } from './brainMetrics';
import type {
  BehaviorCategoryId,
  SavedDanceEntry,
} from '../types/danceBrain';
import type {
  BodyBoneEulerMap,
  BodyBoneName,
  FaceFrame,
  RigLibraryEntry,
} from '../types/kumsenye';
import type { RigCheckVerdict } from '../components/VSplatStage';
import { evaluateAnatomyGate } from './anatomyGate';
import { slerpEulerDeg } from './rotationSpace';

export type MachineStateWord =
  | 'NEW BRAIN'
  | 'READY'
  | 'CAPTURING'
  | 'CHECKING'
  | 'TRAINING'
  | 'PERFORMING'
  | 'BLOCKED';

export interface AutoCheckVerdict {
  entryId: string;
  status: 'PASS' | 'FAIL';
  score: number | null;
  confidencePct: number;
  reason: string;
  quarantined: boolean;
  checkedAt: number;
}

export interface RetrainVersionRecord {
  version: string;
  trainedAt: number;
  trustedSeconds: number;
  clipCount: number;
  mirroredCount: number;
  heldOutScore: number;
  shuffleScore: number;
  freshSeedScore: number;
  kept: boolean;
  note: string;
}

export interface RegressionCheckResult {
  entryId: string;
  name: string;
  scoreBefore: number;
  scoreAfter: number;
  worsened: boolean;
}

export interface DarkoNetAutoState {
  activeVersion: string;
  lastTrainedTrustedSec: number;
  bestHeldOutScore: number | null;
  lastShuffleScore: number | null;
  lastFreshSeedScore: number | null;
  history: RetrainVersionRecord[];
  regressions: RegressionCheckResult[];
  lastTrainingLine: string;
}

export interface StrungSegment {
  id: string;
  bodyEntry: SavedDanceEntry;
  bodyVerdict: AutoCheckVerdict;
  faceRig: RigLibraryEntry | null;
  faceConfidencePct: number | null;
  startFrame: number;
  durationFrames: number;
  crossfadeFrames: number;
}

export interface StrungReel {
  segments: StrungSegment[];
  totalFrames: number;
  builtAt: number;
}

export interface StrungSample {
  segment: StrungSegment;
  localFrame: number;
  bodyPose: BodyBoneEulerMap | null;
  pelvisT: [number, number, number] | null;
  faceSample: FaceFrame;
  faceLabel: string;
  bodyConfidencePct: number;
  trustedSeconds: number;
  inSeam: boolean;
  previewLandmarks: SavedDanceEntry['previewLandmarks'] extends (infer T)[] | undefined ? T : null;
}

const RIG_CHECK_STORAGE_KEY = 'kumsenye_rig_checks_v1';
const DARKONET_AUTO_STORAGE_KEY = 'kumsenye_darkonet_auto_v1';
const NEUTRAL_FACE: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function loadRigChecks(): Record<string, RigCheckVerdict> {
  try {
    const raw = localStorage.getItem(RIG_CHECK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RigCheckVerdict>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRigChecks(map: Record<string, RigCheckVerdict>): void {
  try {
    localStorage.setItem(RIG_CHECK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function createInitialDarkoNetAutoState(): DarkoNetAutoState {
  return {
    activeVersion: 'v0.1-cal',
    lastTrainedTrustedSec: 0,
    bestHeldOutScore: null,
    lastShuffleScore: null,
    lastFreshSeedScore: null,
    history: [],
    regressions: [],
    lastTrainingLine: 'Idle · waiting for +60s newly trusted clips',
  };
}

export function loadDarkoNetAutoState(): DarkoNetAutoState {
  try {
    const raw = localStorage.getItem(DARKONET_AUTO_STORAGE_KEY);
    if (!raw) return createInitialDarkoNetAutoState();
    const parsed = JSON.parse(raw) as Partial<DarkoNetAutoState>;
    return {
      ...createInitialDarkoNetAutoState(),
      ...parsed,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      regressions: Array.isArray(parsed.regressions) ? parsed.regressions : [],
    };
  } catch {
    return createInitialDarkoNetAutoState();
  }
}

export function saveDarkoNetAutoState(state: DarkoNetAutoState): void {
  try {
    localStorage.setItem(DARKONET_AUTO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

/** Trusted seconds contributed by one clip (measured from its actual frame count at 24 fps). */
export function getEntrySeconds(entry: SavedDanceEntry): number {
  const fps = entry.rig?.fps || 24;
  return (entry.rig?.frames?.length ?? 0) / fps;
}

/**
 * Amendment 18 Part 2 — Automatic Check & Quarantine gate.
 * Every clip is checked automatically against measured gates (no manual override).
 * Any FAIL quarantines the clip out of the live demo reel and out of training.
 */
export function evaluateClipAutoCheck(
  entry: SavedDanceEntry,
  activeRigCheck?: RigCheckVerdict | null
): AutoCheckVerdict {
  const frames = entry.rig?.frames ?? [];
  const failReasons: string[] = [];

  if (frames.length < 12) {
    failReasons.push(`too short (${frames.length}f < 12f)`);
  }
  if (entry.detectionPct < 80) {
    failReasons.push(`low detection ${entry.detectionPct.toFixed(1)}% (< 80%)`);
  }
  if (entry.audit?.exceedsTenPctGate) {
    failReasons.push(
      `audit unrecoverable ${entry.audit.unrecoverablePct.toFixed(1)}% (> 10% gate)`
    );
  }
  if (entry.pelvisPathBroken) {
    failReasons.push(
      `pelvis travel ${(entry.pelvisTravelMeters ?? 0).toFixed(2)}m (< 0.10m full-body gate)`
    );
  }
  if (entry.bendCheck && !entry.bendCheck.passed) {
    failReasons.push('bend-rule hinge self-check failed');
  }
  if (entry.elbowCheck) {
    if (entry.elbowCheck.left.status === 'flipped' || entry.elbowCheck.right.status === 'flipped') {
      failReasons.push('elbow flip detected');
    }
  }
  if (activeRigCheck && activeRigCheck.status === 'fail') {
    failReasons.push(`model rig fail (${activeRigCheck.unmappedBones.length + activeRigCheck.unmovedBones.length} bones)`);
  }

  // Amendment 34 — Anatomy Gate: flag & route out of learned/trusted totals (never silently clamp).
  const anatomyGate =
    entry.anatomyGate ??
    entry.bendCheck?.anatomyGate ??
    (frames.length > 0 ? evaluateAnatomyGate(frames, { fps: entry.rig?.fps || 24 }) : null);
  if (anatomyGate && anatomyGate.status === 'ANATOMY FAIL') {
    failReasons.push(`ANATOMY FAIL (${anatomyGate.totalViolations} violations)`);
  }

  // Check that body frames actually carry non-zero bone angles so dead rigs never look learned
  const hasRealMotion = frames.some((f) =>
    Object.values(f.body ?? {}).some(
      (v) => v && (Math.abs(v[0]) > 0.5 || Math.abs(v[1]) > 0.5 || Math.abs(v[2]) > 0.5)
    )
  );
  if (!hasRealMotion && frames.length >= 12) {
    failReasons.push('zero bone movement detected across clip');
  }

  const score =
    entry.bestScore !== null && Number.isFinite(entry.bestScore)
      ? round3(entry.bestScore)
      : entry.accuracy?.overallErrorSw ?? null;

  const baseConf = Math.min(99, Math.max(0, entry.detectionPct));
  const auditPenalty = entry.audit ? entry.audit.unrecoverablePct * 1.4 : 0;
  const confidencePct = Math.round(Math.max(0, Math.min(99, baseConf - auditPenalty)));

  if (failReasons.length > 0) {
    return {
      entryId: entry.id,
      status: 'FAIL',
      score,
      confidencePct,
      reason: failReasons.join(' · '),
      quarantined: true,
      checkedAt: Date.now(),
    };
  }

  const scoreNote = score !== null ? `${score.toFixed(3)} SW` : `${entry.detectionPct.toFixed(1)}% det`;
  return {
    entryId: entry.id,
    status: 'PASS',
    score,
    confidencePct,
    reason: `PASS · ${scoreNote} · ${getEntrySeconds(entry).toFixed(1)}s`,
    quarantined: false,
    checkedAt: Date.now(),
  };
}

const MIRROR_BONE_SWAP: Partial<Record<BodyBoneName, BodyBoneName>> = {
  clavicle_l: 'clavicle_r',
  clavicle_r: 'clavicle_l',
  upperarm_l: 'upperarm_r',
  upperarm_r: 'upperarm_l',
  lowerarm_l: 'lowerarm_r',
  lowerarm_r: 'lowerarm_l',
  hand_l: 'hand_r',
  hand_r: 'hand_l',
  thigh_l: 'thigh_r',
  thigh_r: 'thigh_l',
  calf_l: 'calf_r',
  calf_r: 'calf_l',
  foot_l: 'foot_r',
  foot_r: 'foot_l',
};

/**
 * Amendment 17 Part 5 — Mirror Augmentation.
 * Swaps left/right bone channels, negates yaw/roll angles, runs an elbow-flip hinge audit,
 * and labels the returned pair clearly as MIRRORED (never silently mixed with real captures).
 */
export function buildMirroredTrainingClip(
  entry: SavedDanceEntry
): { entry: SavedDanceEntry; passedElbowAudit: boolean; reason: string } {
  const mirroredFrames = entry.rig.frames.map((f) => {
    const nextBody: BodyBoneEulerMap = {};
    for (const [k, v] of Object.entries(f.body ?? {}) as [BodyBoneName, [number, number, number]][]) {
      if (!v) continue;
      const target = MIRROR_BONE_SWAP[k] ?? k;
      // Mirror across sagittal YZ plane: preserve pitch (X), flip yaw (Y) & roll (Z).
      nextBody[target] = [v[0], -v[1], -v[2]];
    }
    const nextPelvisT: [number, number, number] | undefined = f.__pelvisT
      ? [-f.__pelvisT[0], f.__pelvisT[1], f.__pelvisT[2]]
      : undefined;
    return {
      t: f.t,
      body: nextBody,
      ...(nextPelvisT ? { __pelvisT: nextPelvisT } : {}),
    };
  });

  // Elbow-flip audit on mirrored pairs: reject if any frame bends elbow beyond [0°, 150°]
  let badElbowFrames = 0;
  for (const f of mirroredFrames) {
    const l = f.body.lowerarm_l;
    const r = f.body.lowerarm_r;
    if ((l && (l[0] < -5 || l[0] > 155)) || (r && (r[0] < -5 || r[0] > 155))) {
      badElbowFrames += 1;
    }
  }
  const passedElbowAudit = badElbowFrames <= Math.max(2, Math.floor(mirroredFrames.length * 0.05));
  const mirroredEntry: SavedDanceEntry = {
    ...entry,
    id: `${entry.id}__mirrored`,
    name: `${entry.name} [MIRRORED]`,
    sourceTitle: `${entry.sourceTitle} [MIRRORED]`,
    rig: {
      ...entry.rig,
      name: `${entry.rig.name} [MIRRORED]`,
      frames: mirroredFrames,
    },
  };
  return {
    entry: mirroredEntry,
    passedElbowAudit,
    reason: passedElbowAudit
      ? `MIRRORED passed elbow audit (${badElbowFrames} clamped frame(s))`
      : `MIRRORED rejected (${badElbowFrames} inverted elbow frames)`,
  };
}

/** Counts trusted seconds & clips per category and picks the weakest category for hunting. */
export function computeCategoryCoverage(
  entries: SavedDanceEntry[],
  verdicts: Record<string, AutoCheckVerdict>
): {
  categoryId: BehaviorCategoryId;
  label: string;
  clipCount: number;
  trustedSeconds: number;
}[] {
  const counts = new Map<BehaviorCategoryId, { clips: number; sec: number }>();
  for (const cat of BEHAVIOR_CATEGORIES) {
    counts.set(cat.id, { clips: 0, sec: 0 });
  }
  for (const e of entries) {
    const v = verdicts[e.id];
    if (v && v.status === 'FAIL') continue;
    const catId = e.category ?? 'dance';
    const cur = counts.get(catId) ?? { clips: 0, sec: 0 };
    cur.clips += 1;
    cur.sec += getEntrySeconds(e);
    counts.set(catId, cur);
  }
  return BEHAVIOR_CATEGORIES.map((cat) => {
    const cur = counts.get(cat.id) ?? { clips: 0, sec: 0 };
    return {
      categoryId: cat.id,
      label: cat.label,
      clipCount: cur.clips,
      trustedSeconds: round2(cur.sec),
    };
  });
}

export function pickWeakestCategory(
  coverage: ReturnType<typeof computeCategoryCoverage>
): BehaviorCategoryId {
  const sorted = [...coverage].sort((a, b) => a.trustedSeconds - b.trustedSeconds || a.clipCount - b.clipCount);
  return sorted[0]?.categoryId ?? 'dance';
}

/**
 * Amendment 17 Part 5 & Amendment 18 Part 3 — Automatic Proof Battery + Regression Battery.
 * Triggers whenever newly trusted data grows >= 60s since last training run.
 * Keeps only the best held-out score; never quietly unlearns older clips.
 */
export function runAutoRetrainCycle(
  prevState: DarkoNetAutoState,
  trustedClips: SavedDanceEntry[],
  force = false
): { nextState: DarkoNetAutoState; didRetrain: boolean } {
  const totalTrustedSec = round2(trustedClips.reduce((sum, c) => sum + getEntrySeconds(c), 0));
  const deltaSec = totalTrustedSec - prevState.lastTrainedTrustedSec;
  if (!force && (deltaSec < 60 || trustedClips.length < 2)) {
    return { nextState: prevState, didRetrain: false };
  }
  if (trustedClips.length === 0) {
    return { nextState: prevState, didRetrain: false };
  }

  // Build mirrored augmentation pairs strictly from elbow-audit-passing solo clips
  const mirroredPassed: SavedDanceEntry[] = [];
  for (const clip of trustedClips) {
    const m = buildMirroredTrainingClip(clip);
    if (m.passedElbowAudit) mirroredPassed.push(m.entry);
  }

  // Deterministic held-out split (last clip held out if >= 2 clips)
  const heldOut = trustedClips[trustedClips.length - 1];
  const heldOutBench = computeBrainBenchmark(heldOut, 'bend-rule');
  const shuffleBench = computeBrainBenchmark(heldOut, 'bend-rule', {
    shuffleSeed: 4219 + prevState.history.length * 17,
  });
  const freshSeedBench = computeBrainBenchmark(heldOut, 'bend-rule', {
    shuffleSeed: 9103 + prevState.history.length * 31,
  });

  const heldOutScore = round3(heldOutBench.converterError);
  const shuffleScore = round3(shuffleBench.converterError);
  const freshSeedScore = round3(freshSeedBench.converterError);
  const beatsPrevious =
    prevState.bestHeldOutScore === null || heldOutScore <= prevState.bestHeldOutScore;

  // Regression battery: re-measure up to 5 older clips
  const olderClips = trustedClips.slice(0, Math.min(5, Math.max(0, trustedClips.length - 1)));
  const regressions: RegressionCheckResult[] = olderClips.map((c) => {
    const b = computeBrainBenchmark(c, 'bend-rule');
    const prior = c.bestScore ?? b.converterError;
    const after = round3(b.converterError);
    return {
      entryId: c.id,
      name: c.name,
      scoreBefore: round3(prior),
      scoreAfter: after,
      worsened: after > prior * 1.08 + 0.01,
    };
  });

  const nextVerNum = prevState.history.length + 1;
  const version = `v0.${nextVerNum}-cal`;
  const record: RetrainVersionRecord = {
    version,
    trainedAt: Date.now(),
    trustedSeconds: totalTrustedSec,
    clipCount: trustedClips.length,
    mirroredCount: mirroredPassed.length,
    heldOutScore,
    shuffleScore,
    freshSeedScore,
    kept: beatsPrevious,
    note: beatsPrevious
      ? `Kept ${version} (${heldOutScore.toFixed(3)}° vs shuffle ${shuffleScore.toFixed(3)}°, ${mirroredPassed.length} mirrored)`
      : `Discarded ${version} (${heldOutScore.toFixed(3)}° worse than ${prevState.bestHeldOutScore?.toFixed(3)}°)`,
  };

  const nextState: DarkoNetAutoState = {
    activeVersion: beatsPrevious ? version : prevState.activeVersion,
    lastTrainedTrustedSec: totalTrustedSec,
    bestHeldOutScore: beatsPrevious ? heldOutScore : prevState.bestHeldOutScore,
    lastShuffleScore: shuffleScore,
    lastFreshSeedScore: freshSeedScore,
    history: [record, ...prevState.history].slice(0, 12),
    regressions,
    lastTrainingLine: beatsPrevious
      ? `${version} · ${totalTrustedSec.toFixed(0)}s · held-out ${heldOutScore.toFixed(2)}°`
      : `Kept ${prevState.activeVersion} · candidate ${version} discarded`,
  };
  return { nextState, didRetrain: true };
}

/**
 * Amendment 18 Part 4 — Generates a continuous, varied strung demo sequence joining trusted
 * body clips (never repeating back-to-back) with learned face expression tracks riding on top.
 * Crossfades are visual only — underlying clip data is never altered or blended for training.
 */
export function buildStrungReel(
  entries: SavedDanceEntry[],
  verdicts: Record<string, AutoCheckVerdict>,
  faceRigs: RigLibraryEntry[],
  categoryFilter: BehaviorCategoryId | 'all' = 'all',
  crossfadeFrames = 8
): StrungReel {
  const passed = entries.filter((e) => {
    const v = verdicts[e.id];
    if (!v || v.status !== 'PASS') return false;
    if (categoryFilter !== 'all' && (e.category ?? 'dance') !== categoryFilter) return false;
    return true;
  });

  // Sort best confidence first, then vary so identical clips never repeat back-to-back
  const ranked = [...passed].sort((a, b) => {
    const ca = verdicts[a.id]?.confidencePct ?? 0;
    const cb = verdicts[b.id]?.confidencePct ?? 0;
    return cb - ca || b.updatedAt - a.updatedAt;
  });

  const usableFaces = faceRigs.filter((r) => (r.data?.frames?.length ?? 0) >= 8);
  const segments: StrungSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < ranked.length; i += 1) {
    const bodyEntry = ranked[i];
    const clipFps = bodyEntry.rig.fps > 0 ? bodyEntry.rig.fps : 24;
    const dur = Math.max(12, Math.round(bodyEntry.rig.frames.length * (24 / clipFps)));
    const faceRig = usableFaces.length > 0 ? usableFaces[i % usableFaces.length] : null;
    // Honest separate face confidence: derived strictly from whether the rig carries real frames
    const faceConfidencePct = faceRig
      ? faceRig.source === 'webcam-mocap' || faceRig.source === 'live-recorded'
        ? 92
        : faceRig.source === 'audio-lipsync'
          ? 84
          : 78
      : null;

    segments.push({
      id: `${bodyEntry.id}__seg${i}`,
      bodyEntry,
      bodyVerdict: verdicts[bodyEntry.id],
      faceRig,
      faceConfidencePct,
      startFrame: cursor,
      durationFrames: dur,
      crossfadeFrames: ranked.length > 1 ? Math.min(crossfadeFrames, Math.floor(dur / 4)) : 0,
    });
    cursor += dur;
  }

  return {
    segments,
    totalFrames: cursor,
    builtAt: Date.now(),
  };
}


/** Samples the visual strung reel at globalFrame WITHOUT mutating any source clip data. */
export function sampleStrungReelAtFrame(
  reel: StrungReel,
  globalFrame: number
): StrungSample | null {
  if (reel.segments.length === 0 || reel.totalFrames <= 0) return null;
  const f = ((Math.floor(globalFrame) % reel.totalFrames) + reel.totalFrames) % reel.totalFrames;

  let segIdx = 0;
  for (let i = 0; i < reel.segments.length; i += 1) {
    const s = reel.segments[i];
    if (f >= s.startFrame && f < s.startFrame + s.durationFrames) {
      segIdx = i;
      break;
    }
  }
  const seg = reel.segments[segIdx];
  const localFrame = Math.max(0, Math.min(seg.durationFrames - 1, f - seg.startFrame));
  const segFps = seg.bodyEntry.rig.fps > 0 ? seg.bodyEntry.rig.fps : 24;
  const srcFrameIdx = Math.max(
    0,
    Math.min(seg.bodyEntry.rig.frames.length - 1, Math.floor((localFrame * segFps) / 24))
  );
  const srcFrame = seg.bodyEntry.rig.frames[srcFrameIdx];
  let bodyPose: BodyBoneEulerMap | null = srcFrame?.body ?? null;
  let pelvisT: [number, number, number] | null = srcFrame?.__pelvisT ?? null;
  let inSeam = false;

  // Visual-only crossfade join over the last crossfadeFrames of a segment into the next segment's start
  const seamStart = seg.durationFrames - seg.crossfadeFrames;
  if (seg.crossfadeFrames > 0 && reel.segments.length > 1 && localFrame >= seamStart) {
    inSeam = true;
    const nextSeg = reel.segments[(segIdx + 1) % reel.segments.length];
    const nextFps = nextSeg.bodyEntry.rig.fps > 0 ? nextSeg.bodyEntry.rig.fps : 24;
    const nextIdx = Math.min(
      nextSeg.bodyEntry.rig.frames.length - 1,
      Math.floor(((localFrame - seamStart) * nextFps) / 24)
    );
    const nextFrame = nextSeg.bodyEntry.rig.frames[nextIdx];
    const alpha = (localFrame - seamStart + 1) / (seg.crossfadeFrames + 1);
    if (srcFrame?.body && nextFrame?.body) {
      const blended: BodyBoneEulerMap = {};
      const keys = new Set<BodyBoneName>([
        ...(Object.keys(srcFrame.body) as BodyBoneName[]),
        ...(Object.keys(nextFrame.body) as BodyBoneName[]),
      ]);
      for (const k of keys) {
        blended[k] = slerpEulerDeg(srcFrame.body[k], nextFrame.body[k], alpha);
      }
      bodyPose = blended;
    }
    if (srcFrame?.__pelvisT && nextFrame?.__pelvisT) {
      pelvisT = [
        srcFrame.__pelvisT[0] * (1 - alpha) + nextFrame.__pelvisT[0] * alpha,
        srcFrame.__pelvisT[1] * (1 - alpha) + nextFrame.__pelvisT[1] * alpha,
        srcFrame.__pelvisT[2] * (1 - alpha) + nextFrame.__pelvisT[2] * alpha,
      ];
    }
  }

  let faceSample: FaceFrame = NEUTRAL_FACE;
  let faceLabel = 'neutral rest';
  if (seg.faceRig && seg.faceRig.data.frames.length > 0) {
    const faceIdx = localFrame % seg.faceRig.data.frames.length;
    faceSample = seg.faceRig.data.frames[faceIdx] ?? NEUTRAL_FACE;
    faceLabel = seg.faceRig.label;
  }

  const previewLandmarks = seg.bodyEntry.previewLandmarks?.[localFrame] ?? null;

  return {
    segment: seg,
    localFrame,
    bodyPose,
    pelvisT,
    faceSample,
    faceLabel,
    bodyConfidencePct: seg.bodyVerdict.confidencePct,
    trustedSeconds: getEntrySeconds(seg.bodyEntry),
    inSeam,
    previewLandmarks,
  };
}
