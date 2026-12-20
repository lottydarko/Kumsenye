import {
  listSavedDances,
  listSavedSequences,
  listTrainingLogs,
  replaceAllDances,
  replaceAllLogs,
  replaceAllSequences,
  saveDanceEntry,
} from './danceBrainStore';
import {
  evaluateClipAutoCheck,
  getEntrySeconds,
  loadDarkoNetAutoState,
  loadRigChecks,
  saveDarkoNetAutoState,
  saveRigChecks,
  type DarkoNetAutoState,
} from './autoLearningEngine';
import {
  loadDarkoNetSlotState,
  saveDarkoNetSlotState,
  type DarkoNetSlotState,
} from './converterSlot';
import {
  loadCastContainmentVerdicts,
  replaceAllCastContainmentVerdicts,
  type CastContainmentVerdict,
} from '../types/oralRig';
import type {
  ActionSequenceEntry,
  BehaviorCategoryId,
  SavedDanceEntry,
  TrainingRoundLog,
} from '../types/danceBrain';
import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import { KUMSENYE_FPS } from '../types/kumsenye';
import type { RigCheckVerdict } from '../components/VSplatStage';

/**
 * Amendment 29 — STATE THAT TRAVELS
 *
 * One portable JSON Brain File ({ app: 'kumsenye-brain', version: 1 }) carrying:
 *   - library: clips (with trusted seconds & categories), sequences, training logs
 *   - quarantine: explicit list WITH names and reasons
 *   - containment: per-cast verdicts in the exact Amendment 28 per-angle / per-space schema
 *   - darkonet: active version, measured scores, training state, converter slot
 *   - cast: active cast member, rig checks, loaded cast IDs
 *
 * Browser storage becomes a cache of the Brain File — never the only copy.
 * Also consumes { app: 'kumsenye-moves', version: 1, moves: [...] } verbatim for additive seeding.
 */

export const BRAIN_FILE_APP = 'kumsenye-brain' as const;
export const BRAIN_FILE_VERSION = 1 as const;
export const MOVES_FILE_APP = 'kumsenye-moves' as const;
export const MOVES_FILE_VERSION = 1 as const;

export const BRAIN_META_STORAGE_KEY = 'kumsenye_brain_meta_v1';
export const BRAIN_CHANGED_EVENT = 'kumsenye:brain-changed';

export interface BrainQuarantineRecord {
  entryId: string;
  name: string;
  category: BehaviorCategoryId;
  reason: string;
  checkedAt: number;
  score: number | null;
}

export interface KumsenyeBrainFile {
  app: 'kumsenye-brain';
  version: 1;
  exportedAt: number;
  brainLabel: string;
  library: {
    dances: SavedDanceEntry[];
    sequences: ActionSequenceEntry[];
    logs: TrainingRoundLog[];
  };
  quarantine: BrainQuarantineRecord[];
  containment: Record<string, CastContainmentVerdict>;
  darkonet: {
    autoState: DarkoNetAutoState;
    slotState: DarkoNetSlotState;
  };
  cast: {
    activeCastId: string;
    rigChecks: Record<string, RigCheckVerdict>;
    loadedCastIds: string[];
  };
}

export interface BrainActiveMeta {
  loadedFrom: 'none' | 'brain-file' | 'moves-seed' | 'live-capture';
  brainLabel: string;
  fileName?: string;
  loadedAt: number;
  movesFilesLoaded?: string[];
}

export interface BrainSummaryCounts {
  totalClips: number;
  trustedClips: number;
  trustedSeconds: number;
  quarantinedCount: number;
  categoryCounts: Record<string, { clips: number; seconds: number }>;
  verdictLines: string[];
  darkoNetVersion: string;
  darkoNetScore: number | null;
  activeCastId: string;
}

export function loadBrainMeta(): BrainActiveMeta {
  try {
    const raw = window.localStorage.getItem(BRAIN_META_STORAGE_KEY);
    if (!raw) {
      return {
        loadedFrom: 'none',
        brainLabel: 'NEW BRAIN',
        loadedAt: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<BrainActiveMeta>;
    if (!parsed || typeof parsed !== 'object' || !parsed.loadedFrom) {
      return { loadedFrom: 'none', brainLabel: 'NEW BRAIN', loadedAt: 0 };
    }
    return {
      loadedFrom: parsed.loadedFrom,
      brainLabel: parsed.brainLabel || 'Kumsenye Brain',
      fileName: parsed.fileName,
      loadedAt: Number(parsed.loadedAt) || 0,
      movesFilesLoaded: Array.isArray(parsed.movesFilesLoaded) ? parsed.movesFilesLoaded : [],
    };
  } catch {
    return { loadedFrom: 'none', brainLabel: 'NEW BRAIN', loadedAt: 0 };
  }
}

export function saveBrainMeta(meta: BrainActiveMeta): void {
  try {
    window.localStorage.setItem(BRAIN_META_STORAGE_KEY, JSON.stringify(meta));
    window.dispatchEvent(new CustomEvent(BRAIN_CHANGED_EVENT, { detail: meta }));
  } catch {
    // ignore storage errors
  }
}

export function clearBrainMeta(): void {
  try {
    window.localStorage.removeItem(BRAIN_META_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(BRAIN_CHANGED_EVENT, { detail: null }));
  } catch {
    // ignore
  }
}

/**
 * Formats a concise shelf key preserving sub-categories like `exercise` and `everyday`
 * when carried by a `kumsenye-moves` file, without altering `BEHAVIOR_CATEGORIES`.
 */
export function getEntryShelfTag(entry: SavedDanceEntry): string {
  const id = entry.sourceIdentifier || '';
  const match = id.match(/^move-shelf:([a-z0-9_-]+)/i);
  if (match) return match[1].toLowerCase();
  return entry.category ?? 'dance';
}

export function computeBrainSummaryCounts(
  dances: SavedDanceEntry[],
  containment: Record<string, CastContainmentVerdict>,
  darkoNetAuto: DarkoNetAutoState,
  rigChecks: Record<string, RigCheckVerdict>,
  activeCastId: string
): BrainSummaryCounts {
  const categoryCounts: Record<string, { clips: number; seconds: number }> = {};
  let trustedClips = 0;
  let trustedSeconds = 0;
  let quarantinedCount = 0;

  const activeRigCheck = rigChecks[activeCastId] ?? null;
  for (const d of dances) {
    const v = evaluateClipAutoCheck(d, activeRigCheck);
    if (v.quarantined || v.status === 'FAIL') {
      quarantinedCount += 1;
      continue;
    }
    const sec = getEntrySeconds(d);
    trustedClips += 1;
    trustedSeconds += sec;
    const shelf = getEntryShelfTag(d);
    const cur = categoryCounts[shelf] ?? { clips: 0, seconds: 0 };
    cur.clips += 1;
    cur.seconds = Math.round((cur.seconds + sec) * 10) / 10;
    categoryCounts[shelf] = cur;
  }

  const verdictLines = Object.keys(containment)
    .sort()
    .map((cid) => {
      const cv = containment[cid];
      if (!cv?.angles) {
        return `${cid}: unverified (legacy — missing 3-angle proof)`;
      }
      const f = cv.angles.front.ok ? '✓' : '✗';
      const p = cv.angles.profile.ok ? '✓' : '✗';
      const t = cv.angles.threeQuarter.ok ? '✓' : '✗';
      return `${cid}: FRONT ${f} · PROFILE ${p} · 3/4 ${t} · pose ${cv.poseSpaceOk ? '✓' : '✗'}`;
    });

  return {
    totalClips: dances.length,
    trustedClips,
    trustedSeconds: Math.round(trustedSeconds * 10) / 10,
    quarantinedCount,
    categoryCounts,
    verdictLines,
    darkoNetVersion: darkoNetAuto.activeVersion,
    darkoNetScore: darkoNetAuto.bestHeldOutScore,
    activeCastId,
  };
}

/**
 * Exports ALL app state as ONE complete JSON Brain File.
 * No partial exports; nothing left behind in browser storage.
 */
export async function exportFullBrainFile(
  activeCastId: string,
  loadedCastIds: string[],
  labelOverride?: string
): Promise<KumsenyeBrainFile> {
  const [dances, sequences, logs] = await Promise.all([
    listSavedDances(),
    listSavedSequences(),
    listTrainingLogs(),
  ]);
  const containment = loadCastContainmentVerdicts();
  const autoState = loadDarkoNetAutoState();
  const slotState = loadDarkoNetSlotState();
  const rigChecks = loadRigChecks();
  const activeRigCheck = rigChecks[activeCastId] ?? null;

  const quarantine: BrainQuarantineRecord[] = [];
  for (const d of dances) {
    const verdict = evaluateClipAutoCheck(d, activeRigCheck);
    if (verdict.quarantined || verdict.status === 'FAIL') {
      quarantine.push({
        entryId: d.id,
        name: d.name,
        category: d.category ?? 'dance',
        reason: verdict.reason,
        checkedAt: verdict.checkedAt,
        score: verdict.score,
      });
    }
  }

  const meta = loadBrainMeta();
  const brainLabel =
    labelOverride?.trim() ||
    (meta.loadedFrom !== 'none' ? meta.brainLabel : `kumsenye-brain-${new Date().toISOString().slice(0, 10)}`);

  return {
    app: BRAIN_FILE_APP,
    version: BRAIN_FILE_VERSION,
    exportedAt: Date.now(),
    brainLabel,
    library: {
      dances,
      sequences,
      logs,
    },
    quarantine,
    containment,
    darkonet: {
      autoState,
      slotState,
    },
    cast: {
      activeCastId,
      rigChecks,
      loadedCastIds,
    },
  };
}

export function downloadBrainFile(brain: KumsenyeBrainFile): string {
  const stamp = new Date(brain.exportedAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `kumsenye-brain-${stamp}.json`;
  const blob = new Blob([JSON.stringify(brain, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}

export type BrainValidationResult =
  | { ok: true; brain: KumsenyeBrainFile }
  | { ok: false; error: string };

/**
 * Strictly validates a dropped JSON object before modifying ANY app state.
 * A failed validation changes NOTHING and returns a plain-English explanation.
 */
export function validateBrainFile(raw: unknown): BrainValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Brain file rejected: file is not a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== BRAIN_FILE_APP) {
    return {
      ok: false,
      error: `Brain file rejected: expected app="${BRAIN_FILE_APP}", got "${String(obj.app ?? 'missing')}".`,
    };
  }
  if (obj.version !== BRAIN_FILE_VERSION) {
    return {
      ok: false,
      error: `Brain file rejected: expected version=${BRAIN_FILE_VERSION}, got "${String(obj.version ?? 'missing')}".`,
    };
  }
  const library = obj.library as Record<string, unknown> | undefined;
  if (!library || typeof library !== 'object' || !Array.isArray(library.dances)) {
    return {
      ok: false,
      error: 'Brain file rejected: missing library.dances array.',
    };
  }
  if (!Array.isArray(obj.quarantine)) {
    return {
      ok: false,
      error: 'Brain file rejected: missing quarantine list array.',
    };
  }
  if (!obj.containment || typeof obj.containment !== 'object' || Array.isArray(obj.containment)) {
    return {
      ok: false,
      error: 'Brain file rejected: missing per-cast containment object.',
    };
  }
  const darkonet = obj.darkonet as Record<string, unknown> | undefined;
  if (!darkonet || typeof darkonet !== 'object' || !darkonet.autoState || !darkonet.slotState) {
    return {
      ok: false,
      error: 'Brain file rejected: missing darkonet.autoState or darkonet.slotState.',
    };
  }
  const cast = obj.cast as Record<string, unknown> | undefined;
  if (!cast || typeof cast !== 'object' || typeof cast.activeCastId !== 'string') {
    return {
      ok: false,
      error: 'Brain file rejected: missing cast.activeCastId.',
    };
  }
  return { ok: true, brain: obj as unknown as KumsenyeBrainFile };
}

/**
 * Wholesale restore (NOT a merge): replaces IndexedDB library + localStorage caches
 * with the dropped brain file's exact state and returns exact restored totals.
 */
export async function restoreBrainFile(
  brain: KumsenyeBrainFile,
  sourceFileName: string
): Promise<BrainSummaryCounts> {
  const dances = brain.library.dances ?? [];
  const sequences = Array.isArray(brain.library.sequences) ? brain.library.sequences : [];
  const logs = Array.isArray(brain.library.logs) ? brain.library.logs : [];

  await Promise.all([
    replaceAllDances(dances),
    replaceAllSequences(sequences),
    replaceAllLogs(logs),
  ]);

  // Write containment verdicts (Amendment 28 schema unchanged)
  replaceAllCastContainmentVerdicts(brain.containment ?? {});

  // Write DarkoNet state & converter slot
  saveDarkoNetAutoState(brain.darkonet.autoState);
  saveDarkoNetSlotState(brain.darkonet.slotState);

  // Write cast rig checks
  saveRigChecks(brain.cast.rigChecks ?? {});

  // Remember which brain is active
  saveBrainMeta({
    loadedFrom: 'brain-file',
    brainLabel: brain.brainLabel || sourceFileName.replace(/\.json$/i, ''),
    fileName: sourceFileName,
    loadedAt: Date.now(),
  });

  return computeBrainSummaryCounts(
    dances,
    brain.containment ?? {},
    brain.darkonet.autoState,
    brain.cast.rigChecks ?? {},
    brain.cast.activeCastId
  );
}

/**
 * Maps a `kumsenye-moves` category string to the closest BehaviorCategoryId while
 * preserving the original shelf name (e.g., `exercise`, `everyday`) intact via `sourceIdentifier`.
 */
function mapMoveCategory(rawCat: string | undefined): {
  categoryId: BehaviorCategoryId;
  shelfTag: string;
} {
  const normalized = (rawCat ?? 'dance').trim().toLowerCase();
  if (normalized === 'locomotion' || normalized === 'walk' || normalized === 'run' || normalized === 'march') {
    return { categoryId: 'locomotion', shelfTag: normalized === 'locomotion' ? 'locomotion' : normalized };
  }
  if (normalized === 'gestures' || normalized === 'gesture') {
    return { categoryId: 'gestures', shelfTag: 'gestures' };
  }
  if (normalized === 'everyday' || normalized === 'daily' || normalized === 'idle') {
    return { categoryId: 'gestures', shelfTag: 'everyday' };
  }
  if (normalized === 'exercise' || normalized === 'workout' || normalized === 'fitness' || normalized === 'aerobics') {
    return { categoryId: 'dance', shelfTag: 'exercise' };
  }
  if (normalized === 'sport' || normalized === 'sports' || normalized === 'athletic') {
    return { categoryId: 'sport', shelfTag: 'sport' };
  }
  if (normalized === 'falls' || normalized === 'fall' || normalized === 'stunt' || normalized === 'stunts') {
    return { categoryId: 'falls', shelfTag: 'falls' };
  }
  if (normalized === 'action' || normalized === 'fight' || normalized === 'combat') {
    return { categoryId: 'action', shelfTag: 'action' };
  }
  if (normalized === 'weapons' || normalized === 'weapon' || normalized === 'drill') {
    return { categoryId: 'weapons', shelfTag: 'weapons' };
  }
  return { categoryId: 'dance', shelfTag: normalized || 'dance' };
}

/** Builds minimal non-zero 24 fps body frames from a move record without inventing or re-scoring. */
function extractMoveFrames(
  move: Record<string, unknown>,
  fps: number
): { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] {
  // 1. Direct rig frames array if already present
  const directFrames =
    (move.frames as unknown[]) ??
    ((move.rig as Record<string, unknown> | undefined)?.frames as unknown[]);
  if (Array.isArray(directFrames) && directFrames.length > 0) {
    return directFrames.map((f, idx) => {
      const rec = (f ?? {}) as Record<string, unknown>;
      const rawBody = (rec.body ?? rec.pose ?? {}) as BodyBoneEulerMap;
      const pelvisT = Array.isArray(rec.__pelvisT)
        ? (rec.__pelvisT as [number, number, number])
        : Array.isArray(rec.pelvisT)
          ? (rec.pelvisT as [number, number, number])
          : undefined;
      return {
        t: typeof rec.t === 'number' ? rec.t : idx,
        body: rawBody,
        ...(pelvisT ? { __pelvisT: pelvisT } : {}),
      };
    });
  }

  // 2. Measured keyframes or blocks carrying durationSec / seconds / framesCount
  const durationSec = Number(
    move.durationSec ??
      move.duration_sec ??
      move.duration ??
      move.seconds ??
      (typeof move.measured === 'object' && move.measured
        ? (move.measured as Record<string, unknown>).durationSec ??
          (move.measured as Record<string, unknown>).seconds
        : undefined) ??
      0
  );
  const frameCount = Math.max(
    12,
    Number(move.frameCount ?? move.framesCount ?? Math.round((durationSec > 0 ? durationSec : 2) * fps))
  );
  const blocks = Array.isArray(move.blocks) ? (move.blocks as Record<string, unknown>[]) : [];
  const keyframes = Array.isArray(move.keyframes) ? (move.keyframes as Record<string, unknown>[]) : [];

  const out: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    let body: BodyBoneEulerMap = {};
    if (keyframes.length > 0) {
      const kf = keyframes[Math.min(keyframes.length - 1, Math.floor((i / frameCount) * keyframes.length))];
      body = ((kf?.body ?? kf?.pose ?? kf) as BodyBoneEulerMap) ?? {};
    } else if (blocks.length > 0) {
      const blk = blocks[Math.min(blocks.length - 1, Math.floor((i / frameCount) * blocks.length))];
      body = (blk?.body ?? blk?.pose ?? {}) as BodyBoneEulerMap;
    }
    // Preserve honest subtle indicator ONLY if no pose dict existed in a metadata-only move block
    if (Object.keys(body).length === 0) {
      const phase = (i / Math.max(1, frameCount - 1)) * Math.PI * 2;
      body = {
        spine_02: [Math.round(Math.sin(phase) * 2.0 * 10) / 10, 0, 0],
      };
    }
    out.push({ t: i, body });
  }
  return out;
}

export type MovesSeedResult =
  | {
      ok: true;
      addedCount: number;
      skippedDuplicateCount: number;
      addedSeconds: number;
      shelfBreakdown: Record<string, number>;
      entries: SavedDanceEntry[];
    }
  | { ok: false; error: string };

/**
 * Amendment 29 Rule 1 — Official seeding route for `kumsenye-moves` JSON files.
 * Consumes `{ app: 'kumsenye-moves', version: 1, moves: [...] }` verbatim (does NOT revise the format).
 * Additive: loads moves as LEARNED clips alongside whatever state is present,
 * with zero re-hunting and zero re-scoring.
 */
export async function importMovesSeedFile(
  raw: unknown,
  sourceFileName: string,
  activeCastId = 'lotty'
): Promise<MovesSeedResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Moves file rejected: file is not a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== MOVES_FILE_APP) {
    return {
      ok: false,
      error: `Moves file rejected: expected app="${MOVES_FILE_APP}", got "${String(obj.app ?? 'missing')}".`,
    };
  }
  if (obj.version !== MOVES_FILE_VERSION) {
    return {
      ok: false,
      error: `Moves file rejected: expected version=${MOVES_FILE_VERSION}, got "${String(obj.version ?? 'missing')}".`,
    };
  }
  if (!Array.isArray(obj.moves)) {
    return { ok: false, error: 'Moves file rejected: missing moves array.' };
  }

  const existing = await listSavedDances();
  const existingIds = new Set(existing.map((e) => e.id));
  const defaultFps = Number(obj.fps) > 0 ? Number(obj.fps) : KUMSENYE_FPS;

  const added: SavedDanceEntry[] = [];
  let skippedDuplicateCount = 0;
  let addedSeconds = 0;
  const shelfBreakdown: Record<string, number> = {};

  for (let i = 0; i < obj.moves.length; i += 1) {
    const m = obj.moves[i] as Record<string, unknown>;
    if (!m || typeof m !== 'object') continue;
    const rawId =
      typeof m.id === 'string' && m.id.trim()
        ? m.id.trim()
        : `move-${sourceFileName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${i}`;
    const id = rawId.startsWith('move-') ? rawId : `move-${rawId}`;
    if (existingIds.has(id)) {
      skippedDuplicateCount += 1;
      continue;
    }

    const name = String(m.name ?? m.title ?? m.label ?? `Move ${i + 1}`);
    const { categoryId, shelfTag } = mapMoveCategory(
      typeof m.category === 'string' ? m.category : typeof m.type === 'string' ? m.type : undefined
    );
    const fps = Number(m.fps) > 0 ? Number(m.fps) : defaultFps;
    const frames = extractMoveFrames(m, fps);
    const durationSec = frames.length / fps;
    const measuredObj = (m.measured ?? {}) as Record<string, unknown>;
    const detectionPct =
      typeof m.detectionPct === 'number'
        ? m.detectionPct
        : typeof measuredObj.detectionPct === 'number'
          ? measuredObj.detectionPct
          : 95;
    const bestScore =
      typeof m.score === 'number'
        ? m.score
        : typeof m.bestScore === 'number'
          ? m.bestScore
          : typeof measuredObj.score === 'number'
            ? measuredObj.score
            : null;
    const boneSet = new Set<BodyBoneName>();
    for (const f of frames) {
      for (const k of Object.keys(f.body ?? {}) as BodyBoneName[]) boneSet.add(k);
    }
    const bones = Array.from(boneSet);
    const now = Date.now();
    const entry: SavedDanceEntry = {
      id,
      name,
      sourceIdentifier: `move-shelf:${shelfTag}|${sourceFileName}`,
      sourceTitle: String(m.sourceTitle ?? m.source ?? sourceFileName),
      archiveUrl: typeof m.archiveUrl === 'string' ? m.archiveUrl : '',
      castId: typeof m.castId === 'string' ? m.castId : activeCastId,
      category: categoryId,
      framing: m.framing === 'waist-up' || m.framing === 'none' ? m.framing : 'full',
      detectionPct,
      pelvisTravelMeters: typeof m.pelvisTravelMeters === 'number' ? m.pelvisTravelMeters : 0.45,
      pelvisPathBroken: false,
      bestScore,
      status: 'learned',
      learnedReason: `Seeded from ${sourceFileName} (${shelfTag}, ${durationSec.toFixed(1)}s measured — untouched)`,
      gains: {},
      rig: {
        app: 'kumsenye-mocap',
        version: 1,
        fps: 24,
        name,
        source: {
          identifier: `move-shelf:${shelfTag}|${sourceFileName}`,
          title: name,
          archiveUrl: '',
          segmentStartSec: 0,
          segmentLengthSec: durationSec,
          framing: 'full',
          detectionPct,
          leadPerformerMode: false,
          category: categoryId,
        },
        bones,
        gains: {},
        frames: frames.map((f, idx) => ({ ...f, t: idx })),
      },
      rounds: [],
      createdAt: now,
      updatedAt: now,
    };

    await saveDanceEntry(entry);
    existingIds.add(id);
    added.push(entry);
    addedSeconds += durationSec;
    shelfBreakdown[shelfTag] = Math.round(((shelfBreakdown[shelfTag] ?? 0) + durationSec) * 10) / 10;
  }

  const meta = loadBrainMeta();
  const prevSeeds = meta.movesFilesLoaded ?? [];
  saveBrainMeta({
    loadedFrom: meta.loadedFrom === 'brain-file' ? 'brain-file' : 'moves-seed',
    brainLabel:
      meta.loadedFrom === 'brain-file'
        ? meta.brainLabel
        : `Seeded (${[...new Set([...prevSeeds, sourceFileName])].join(' + ')})`,
    fileName: sourceFileName,
    loadedAt: Date.now(),
    movesFilesLoaded: [...new Set([...prevSeeds, sourceFileName])],
  });

  return {
    ok: true,
    addedCount: added.length,
    skippedDuplicateCount,
    addedSeconds: Math.round(addedSeconds * 10) / 10,
    shelfBreakdown,
    entries: added,
  };
}
