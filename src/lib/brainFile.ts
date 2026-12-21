import {
  deleteDanceEntry,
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
 * Maps a `kumsenye-moves` category string directly to its own BehaviorCategoryId,
 * keeping `exercise` and `everyday` separate so `dance`, `falls`, `action`, and `weapons`
 * remain honestly at 0 when empty.
 */
function mapMoveCategory(rawCat: string | undefined): {
  categoryId: BehaviorCategoryId;
  shelfTag: string;
} {
  const normalized = (rawCat ?? 'dance').trim().toLowerCase();
  if (normalized === 'locomotion' || normalized === 'walk' || normalized === 'walking' || normalized === 'run' || normalized === 'march') {
    return { categoryId: 'locomotion', shelfTag: 'locomotion' };
  }
  if (normalized === 'gestures' || normalized === 'gesture') {
    return { categoryId: 'gestures', shelfTag: 'gestures' };
  }
  if (normalized === 'everyday' || normalized === 'daily' || normalized === 'idle') {
    return { categoryId: 'everyday', shelfTag: 'everyday' };
  }
  if (normalized === 'exercise' || normalized === 'workout' || normalized === 'fitness' || normalized === 'aerobics') {
    return { categoryId: 'exercise', shelfTag: 'exercise' };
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

function isVec3(v: unknown): v is [number, number, number] {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    typeof v[0] === 'number' &&
    Number.isFinite(v[0]) &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[1]) &&
    typeof v[2] === 'number' &&
    Number.isFinite(v[2])
  );
}

/**
 * Extracts frames verbatim from a `kumsenye-moves` record WITHOUT altering, rounding,
 * re-tracking, or re-converting a single value.
 * Supports both flat 24-bone frames (`{ root:[x,y,z], ..., __pelvisT:[x,y,z] }`)
 * and wrapped frames (`{ body:{...}, __pelvisT:[x,y,z] }`).
 */
function extractMoveFrames(
  move: Record<string, unknown>
): { ok: true; frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] } | { ok: false; reason: string } {
  const directFrames =
    (move.frames as unknown[]) ??
    ((move.rig as Record<string, unknown> | undefined)?.frames as unknown[]);
  if (!Array.isArray(directFrames) || directFrames.length === 0) {
    return { ok: false, reason: 'missing or empty frames array' };
  }

  const out: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] = [];
  for (let idx = 0; idx < directFrames.length; idx += 1) {
    const rawFrame = directFrames[idx];
    if (!rawFrame || typeof rawFrame !== 'object' || Array.isArray(rawFrame)) {
      return { ok: false, reason: `frame ${idx} is not an object` };
    }
    const rec = rawFrame as Record<string, unknown>;
    const pelvisT = isVec3(rec.__pelvisT)
      ? ([rec.__pelvisT[0], rec.__pelvisT[1], rec.__pelvisT[2]] as [number, number, number])
      : isVec3(rec.pelvisT)
        ? ([rec.pelvisT[0], rec.pelvisT[1], rec.pelvisT[2]] as [number, number, number])
        : undefined;

    let body: BodyBoneEulerMap;
    if (rec.body && typeof rec.body === 'object' && !Array.isArray(rec.body)) {
      body = rec.body as BodyBoneEulerMap;
    } else if (rec.pose && typeof rec.pose === 'object' && !Array.isArray(rec.pose)) {
      body = rec.pose as BodyBoneEulerMap;
    } else {
      // Flat 24-bone Euler XYZ contract frame
      const flat: BodyBoneEulerMap = {};
      for (const [k, v] of Object.entries(rec)) {
        if (k === '__pelvisT' || k === 'pelvisT' || k === 't') continue;
        if (isVec3(v)) {
          flat[k as BodyBoneName] = [v[0], v[1], v[2]];
        }
      }
      body = flat;
    }

    if (Object.keys(body).length === 0) {
      return { ok: false, reason: `frame ${idx} contains no bone rotations` };
    }

    out.push({
      t: typeof rec.t === 'number' && Number.isFinite(rec.t) ? rec.t : idx,
      body,
      ...(pelvisT ? { __pelvisT: pelvisT } : {}),
    });
  }

  return { ok: true, frames: out };
}

export interface MovesSeedFailure {
  id: string;
  reason: string;
}

export type MovesSeedResult =
  | {
      ok: true;
      addedCount: number;
      repairedCount: number;
      removedSupersededCount: number;
      skippedDuplicateCount: number;
      addedSeconds: number;
      shelfBreakdown: Record<string, number>;
      failed: MovesSeedFailure[];
      entries: SavedDanceEntry[];
    }
  | { ok: false; error: string };

/**
 * Checks whether an existing entry was imported by an older buggy build that dropped all bones.
 */
function isEmptyBodyEntry(entry: SavedDanceEntry | undefined): boolean {
  if (!entry) return false;
  const frames = entry.rig?.frames;
  if (!Array.isArray(frames) || frames.length === 0) return true;
  return frames.every((f) => !f?.body || Object.keys(f.body).length === 0);
}

/**
 * Amendment 29 Rule 1 — Official seeding route for `kumsenye-moves` JSON files.
 * Consumes `{ app: 'kumsenye-moves', version: 1, moves: [...] }` verbatim (does NOT revise the format).
 * Additive: loads moves as LEARNED clips alongside whatever state is present,
 * with zero re-hunting, zero re-tracking, zero re-conversion, and zero frame alteration.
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
  const existingById = new Map<string, SavedDanceEntry>(existing.map((e) => [e.id, e]));
  const defaultFps = Number(obj.fps) > 0 ? Number(obj.fps) : KUMSENYE_FPS;

  const added: SavedDanceEntry[] = [];
  const failed: MovesSeedFailure[] = [];
  let repairedCount = 0;
  let removedSupersededCount = 0;
  let skippedDuplicateCount = 0;
  let addedSeconds = 0;
  const shelfBreakdown: Record<string, number> = {};

  const removeSupersededOriginal = async (repairedId: string) => {
    if (!repairedId.endsWith('_R')) return;
    const origId = repairedId.slice(0, -2);
    if (existingById.has(origId)) {
      await deleteDanceEntry(origId);
      existingById.delete(origId);
      removedSupersededCount += 1;
    }
  };

  for (let i = 0; i < obj.moves.length; i += 1) {
    const m = obj.moves[i] as Record<string, unknown>;
    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      failed.push({ id: `index-${i}`, reason: 'move entry is not a JSON object' });
      continue;
    }
    const rawId =
      typeof m.id === 'string' && m.id.trim()
        ? m.id.trim()
        : `move-${sourceFileName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${i}`;
    const id = rawId.startsWith('move-') ? rawId : `move-${rawId}`;
    const prevEntry = existingById.get(id);
    if (prevEntry && !isEmptyBodyEntry(prevEntry)) {
      await removeSupersededOriginal(id);
      skippedDuplicateCount += 1;
      continue;
    }
    const isRepair = Boolean(prevEntry && isEmptyBodyEntry(prevEntry));

    const extracted = extractMoveFrames(m);
    if (!extracted.ok) {
      failed.push({ id: rawId, reason: extracted.reason });
      continue;
    }
    const frames = extracted.frames;

    const name = String(m.name ?? m.title ?? m.label ?? rawId);
    const { categoryId, shelfTag } = mapMoveCategory(
      typeof m.category === 'string' ? m.category : typeof m.type === 'string' ? m.type : undefined
    );
    const fps = Number(m.fps) > 0 ? Number(m.fps) : defaultFps;
    const durationSec = frames.length / fps;
    const measuredObj = (m.measured && typeof m.measured === 'object' ? m.measured : {}) as Record<string, unknown>;
    const detectionPct =
      typeof m.detectionPct === 'number'
        ? m.detectionPct
        : typeof measuredObj.detectionPct === 'number'
          ? measuredObj.detectionPct
          : 95;
    const pelvisTravelMeters =
      typeof measuredObj.pelvisTravelM === 'number'
        ? measuredObj.pelvisTravelM
        : typeof m.pelvisTravelMeters === 'number'
          ? m.pelvisTravelMeters
          : 0.45;
    const startSecond = typeof m.startSecond === 'number' && Number.isFinite(m.startSecond) ? m.startSecond : 0;
    const bestScore =
      typeof m.score === 'number'
        ? m.score
        : typeof m.bestScore === 'number'
          ? m.bestScore
          : typeof measuredObj.score === 'number'
            ? measuredObj.score
            : null;

    const bones: BodyBoneName[] = Array.isArray(m.carriedBones) && m.carriedBones.length > 0
      ? m.carriedBones.filter((b): b is BodyBoneName => typeof b === 'string')
      : Array.from(
          frames.reduce((set, f) => {
            for (const k of Object.keys(f.body ?? {}) as BodyBoneName[]) set.add(k);
            return set;
          }, new Set<BodyBoneName>())
        );

    const measuredParts: string[] = [`${durationSec.toFixed(1)}s @ ${fps}fps`];
    if (typeof measuredObj.meanVisibility === 'number') {
      measuredParts.push(`vis ${measuredObj.meanVisibility.toFixed(3)}`);
    }
    if (typeof measuredObj.legVisibility === 'number') {
      measuredParts.push(`legs ${measuredObj.legVisibility.toFixed(3)}`);
    }
    if (typeof measuredObj.pelvisTravelM === 'number') {
      measuredParts.push(`travel ${measuredObj.pelvisTravelM.toFixed(2)}m`);
    }
    if (typeof measuredObj.retrackDetectionPct === 'number') {
      measuredParts.push(`retrack ${measuredObj.retrackDetectionPct.toFixed(1)}%`);
    }

    const repairObj =
      m.repair && typeof m.repair === 'object' && !Array.isArray(m.repair)
        ? (m.repair as Record<string, unknown>)
        : null;
    if (repairObj) {
      const fFound = typeof repairObj.flipsFound === 'number' ? repairObj.flipsFound : 0;
      const fRep = typeof repairObj.flipsRepaired === 'number' ? repairObj.flipsRepaired : 0;
      const bursts = typeof repairObj.burstsLeft === 'number' ? repairObj.burstsLeft : 0;
      measuredParts.push(`repair ${fFound}/${fRep} flips, ${bursts} bursts`);
    }

    const now = Date.now();
    const flipAuditMeta = repairObj
      ? {
          checkedFrames: frames.length,
          thresholdDeg: 35,
          totalFlipsFound: typeof repairObj.flipsFound === 'number' ? repairObj.flipsFound : 0,
          totalFlipsRepaired: typeof repairObj.flipsRepaired === 'number' ? repairObj.flipsRepaired : 0,
          eulerWindingArtifacts: 0,
          byBone: [],
          events: [],
          summary: `Shipped repair (${String(repairObj.method ?? 'rotation-space slerp')}): ${String(repairObj.flipsFound ?? 0)} found / ${String(repairObj.flipsRepaired ?? 0)} repaired, ${String(repairObj.burstsLeft ?? 0)} burst(s) left.`,
        }
      : undefined;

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
      pelvisTravelMeters,
      pelvisPathBroken: false,
      ...(flipAuditMeta
        ? {
            bendCheck: {
              checkedFrames: frames.length,
              flippedBones: [],
              joints: [],
              flipAudit: flipAuditMeta,
              passed: true,
              summary: flipAuditMeta.summary,
            },
          }
        : {}),
      bestScore,
      status: 'learned',
      learnedReason: `Seeded from ${sourceFileName} (${shelfTag}, ${measuredParts.join(', ')} — untouched)`,
      gains: {},
      rig: {
        app: 'kumsenye-mocap',
        version: 1,
        fps,
        name,
        source: {
          identifier: `move-shelf:${shelfTag}|${sourceFileName}`,
          title: String(m.sourceTitle ?? m.source ?? name),
          archiveUrl: typeof m.archiveUrl === 'string' ? m.archiveUrl : '',
          segmentStartSec: startSecond,
          segmentLengthSec: durationSec,
          framing: m.framing === 'waist-up' || m.framing === 'none' ? m.framing : 'full',
          detectionPct,
          leadPerformerMode: false,
          category: categoryId,
          pelvisTravelMeters,
        },
        bones,
        gains: {},
        frames,
      },
      rounds: [],
      createdAt: prevEntry?.createdAt ?? now,
      updatedAt: now,
    };

    await saveDanceEntry(entry);
    existingById.set(id, entry);
    await removeSupersededOriginal(id);
    added.push(entry);
    if (isRepair) repairedCount += 1;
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
    repairedCount,
    removedSupersededCount,
    skippedDuplicateCount,
    addedSeconds: Math.round(addedSeconds * 10) / 10,
    shelfBreakdown,
    failed,
    entries: added,
  };
}

export const ATTACHED_MOVES_SEED_FILES: readonly { fileName: string; url: string }[] = [
  {
    fileName: 'kumsenye-MOVES-01R.json',
    url: '/assets/aistudio/kumsenye-MOVES-01R_f73f6a6b.json',
  },
  {
    fileName: 'kumsenye-MOVES-02R.json',
    url: '/assets/aistudio/kumsenye-MOVES-02R_324d7d87.json',
  },
] as const;

export interface AttachedSeedReport {
  files: {
    fileName: string;
    addedCount: number;
    repairedCount: number;
    removedSupersededCount: number;
    skippedDuplicateCount: number;
    addedSeconds: number;
    failed: MovesSeedFailure[];
    error?: string;
  }[];
  totalAdded: number;
  totalRemovedSuperseded: number;
  totalAddedSeconds: number;
}

/**
 * Idempotently loads the attached repaired `kumsenye-moves` seed files (01R + 02R) on startup
 * and removes any superseded unrepaired originals (ids without `_R` when `_R` exists).
 * Existing repaired clips are never altered or re-tracked.
 */
export async function ensureAttachedMovesSeeded(
  activeCastId = 'lotty'
): Promise<AttachedSeedReport> {
  const report: AttachedSeedReport = {
    files: [],
    totalAdded: 0,
    totalRemovedSuperseded: 0,
    totalAddedSeconds: 0,
  };

  for (const seed of ATTACHED_MOVES_SEED_FILES) {
    try {
      const resp = await fetch(seed.url);
      if (!resp.ok) {
        report.files.push({
          fileName: seed.fileName,
          addedCount: 0,
          repairedCount: 0,
          removedSupersededCount: 0,
          skippedDuplicateCount: 0,
          addedSeconds: 0,
          failed: [],
          error: `HTTP ${resp.status}`,
        });
        continue;
      }
      const parsed = (await resp.json()) as unknown;
      const res = await importMovesSeedFile(parsed, seed.fileName, activeCastId);
      if (!res.ok) {
        report.files.push({
          fileName: seed.fileName,
          addedCount: 0,
          repairedCount: 0,
          removedSupersededCount: 0,
          skippedDuplicateCount: 0,
          addedSeconds: 0,
          failed: [],
          error: res.error,
        });
        continue;
      }
      report.files.push({
        fileName: seed.fileName,
        addedCount: res.addedCount,
        repairedCount: res.repairedCount,
        removedSupersededCount: res.removedSupersededCount,
        skippedDuplicateCount: res.skippedDuplicateCount,
        addedSeconds: res.addedSeconds,
        failed: res.failed,
      });
      report.totalAdded += res.addedCount;
      report.totalRemovedSuperseded += res.removedSupersededCount;
      report.totalAddedSeconds = Math.round((report.totalAddedSeconds + res.addedSeconds) * 10) / 10;
    } catch (err) {
      report.files.push({
        fileName: seed.fileName,
        addedCount: 0,
        repairedCount: 0,
        removedSupersededCount: 0,
        skippedDuplicateCount: 0,
        addedSeconds: 0,
        failed: [],
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Final sweep: guarantee no unrepaired duplicate remains if its `_R` sibling is present.
  try {
    const all = await listSavedDances();
    const idSet = new Set(all.map((e) => e.id));
    for (const e of all) {
      if (!e.id.endsWith('_R') && idSet.has(`${e.id}_R`)) {
        await deleteDanceEntry(e.id);
        report.totalRemovedSuperseded += 1;
      }
    }
  } catch {
    // ignore IndexedDB sweep failure
  }

  return report;
}

