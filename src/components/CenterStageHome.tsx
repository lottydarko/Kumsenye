import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  AlertTriangle,
  Bone,
  CheckCircle2,
  Download,
  Eye,
  Layers,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { BEHAVIOR_CATEGORIES, getBehaviorCategory } from '../data/behaviorCategories';
import {
  buildArchiveStreamUrl,
  downloadArchiveMp4Single,
  pickSmallestAdequateMp4,
  searchInternetArchive,
} from '../lib/archiveClient';
import {
  buildStrungReel,
  computeCategoryCoverage,
  evaluateClipAutoCheck,
  getEntrySeconds,
  loadDarkoNetAutoState,
  loadRigChecks,
  pickWeakestCategory,
  runAutoRetrainCycle,
  sampleStrungReelAtFrame,
  saveDarkoNetAutoState,
  saveRigChecks,
  type AutoCheckVerdict,
  type DarkoNetAutoState,
  type MachineStateWord,
} from '../lib/autoLearningEngine';
import { evaluateAnatomyGate, formatAnatomyGateLine } from '../lib/anatomyGate';
import { convertFramesWithBendRule } from '../lib/bendSolver';
import { listSavedDances, saveDanceEntry } from '../lib/danceBrainStore';
import {
  buildCleanDanceName,
  buildDefaultGains,
  collectPresentBones,
  computeFusedPelvisPath,
  gradeSourceTrack,
  MIN_TRACK_DETECTION_PCT,
} from '../lib/danceCompare';
import {
  createPoseTracker,
  decodeCompactLandmarks,
  drawTrackedSkeletonOverlay,
  encodeCompactLandmarks,
  type MediaPipePoseTracker,
  type RigRestSnapshot,
} from '../lib/poseTracker';
import {
  BRAIN_CHANGED_EVENT,
  downloadBrainFile,
  ensureAttachedMovesSeeded,
  exportFullBrainFile,
  getEntryShelfTag,
  importMovesSeedFile,
  loadBrainMeta,
  restoreBrainFile,
  saveBrainMeta,
  validateBrainFile,
  type BrainActiveMeta,
} from '../lib/brainFile';
import {
  BRAIN_PURPOSE_LINE,
  computePreservationReport,
  formatEntryPreservationLine,
} from '../lib/preservationEngine';
import {
  attachLiveRapierToPreservationLine,
  createLiveRapierPerformanceSession,
  evaluateClipWithLiveRapierWorld,
  isRapierOfflineTestBlocked,
  PERSON_ANCHOR_HEIGHT_M,
  RAPIER_OFFLINE_EVENT,
  setRapierOfflineTestBlock,
  SKELETON_MODEL_OF_RECORD,
  type LiveRapierFrameSample,
  type LiveRapierPerformanceSession,
} from '../lib/rapierPhysics';
import type { BinaryAsset } from '../lib/stageAssetStore';
import type {
  BehaviorCategoryId,
  SavedDanceEntry,
  ScanHudState,
  SourceTrackFrame,
} from '../types/danceBrain';
import type { BodyBoneEulerMap, CastHead, FaceFrame, RigLibraryEntry, WorkspaceTab } from '../types/kumsenye';
import {
  CAST_ORAL_IDS,
  CAST_CONTAINMENT_EVENT,
  loadCastContainmentVerdicts,
  type CastContainmentVerdict,
} from '../types/oralRig';
import { BlueprintsDrawer } from './BlueprintsDrawer';
import { LiveSideBySide } from './LiveSideBySide';
import { VSplatStage, type RigCheckVerdict } from './VSplatStage';

interface CenterStageHomeProps {
  cast: CastHead[];
  faceRigs: RigLibraryEntry[];
  sharedVsplats: Record<string, BinaryAsset>;
  sharedIdle: BinaryAsset | null;
  onIngestStageFiles: (files: File[]) => void;
  onOpenRoom: (tab: WorkspaceTab) => void;
  onNotify: (msg: string) => void;
}

const NEUTRAL_FACE: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };
const TRACK_FPS = 24;
const TRACK_CHUNK_FRAMES = 12;
const MAX_TEACH_SCAN_SEC = 20;

function extractArchiveId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const detailsMatch = trimmed.match(/archive\.org\/(?:details|download|embed)\/([A-Za-z0-9._-]+)/i);
  if (detailsMatch) return detailsMatch[1];
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{2,120}$/.test(trimmed) && !trimmed.includes('.mp4')) {
    return trimmed;
  }
  return null;
}

function isDirectVideoUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && /\.(mp4|webm|mov)(\?|$)/i.test(u.pathname + u.search);
  } catch {
    return false;
  }
}

function formatClock(frames: number): string {
  const sec = Math.max(0, frames / TRACK_FPS);
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CenterStageHome({
  cast,
  faceRigs,
  sharedVsplats,
  sharedIdle,
  onIngestStageFiles,
  onOpenRoom,
  onNotify,
}: CenterStageHomeProps) {
  const defaultCast = useMemo(
    () => cast.find((c) => c.id === 'lotty' && sharedVsplats[c.id]) ?? cast.find((c) => sharedVsplats[c.id]) ?? cast[0],
    [cast, sharedVsplats]
  );

  const [activeCastId, setActiveCastId] = useState<string>(defaultCast?.id ?? 'lotty');
  const [categoryFilter, setCategoryFilter] = useState<BehaviorCategoryId | 'all'>('all');
  const [entries, setEntries] = useState<SavedDanceEntry[]>([]);
  const [rigChecks, setRigChecks] = useState<Record<string, RigCheckVerdict>>(() => loadRigChecks());
  const [containmentVerdicts, setContainmentVerdicts] = useState<Record<string, CastContainmentVerdict>>(
    () => loadCastContainmentVerdicts()
  );
  const [faultTestActive, setFaultTestActive] = useState(false);
  const [darkoNetState, setDarkoNetState] = useState<DarkoNetAutoState>(() => loadDarkoNetAutoState());
  const [brainMeta, setBrainMeta] = useState<BrainActiveMeta>(() => loadBrainMeta());
  const [brainImportError, setBrainImportError] = useState<string | null>(null);
  const [rapierOfflineBlocked, setRapierOfflineBlocked] = useState<boolean>(() =>
    isRapierOfflineTestBlocked()
  );
  const [liveRapierSample, setLiveRapierSample] = useState<LiveRapierFrameSample | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playheadFrame, setPlayheadFrame] = useState(0);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [xrayViewMode, setXrayViewMode] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  // Sync cross-stage containment verdicts (e.g. from MocapStudio Test Face)
  useEffect(() => {
    const onCont = () => setContainmentVerdicts(loadCastContainmentVerdicts());
    window.addEventListener(CAST_CONTAINMENT_EVENT, onCont);
    return () => window.removeEventListener(CAST_CONTAINMENT_EVENT, onCont);
  }, []);

  // Sync cross-tab / App-level Brain file restores & Rapier offline diagnostic toggle
  useEffect(() => {
    const onBrain = () => {
      setBrainMeta(loadBrainMeta());
      setContainmentVerdicts(loadCastContainmentVerdicts());
      setDarkoNetState(loadDarkoNetAutoState());
      setRigChecks(loadRigChecks());
      void listSavedDances().then((list) => {
        if (aliveRef.current) setEntries(list);
      });
    };
    const onRapierToggle = () => {
      setRapierOfflineBlocked(isRapierOfflineTestBlocked());
    };
    window.addEventListener(BRAIN_CHANGED_EVENT, onBrain);
    window.addEventListener(RAPIER_OFFLINE_EVENT, onRapierToggle);
    return () => {
      window.removeEventListener(BRAIN_CHANGED_EVENT, onBrain);
      window.removeEventListener(RAPIER_OFFLINE_EVENT, onRapierToggle);
    };
  }, []);

  // TEACH drawer & automatic capture/scan/hunt pipeline (Amendment 26)
  const [teachOpen, setTeachOpen] = useState(false);
  const [blueprintsOpen, setBlueprintsOpen] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [entriesLoaded, setEntriesLoaded] = useState(false);
  const [autoHuntEnabled, setAutoHuntEnabled] = useState(false);
  const [userPausedAuto, setUserPausedAuto] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgressText, setTrainingProgressText] = useState<string | null>(null);
  const [stageDragOver, setStageDragOver] = useState(false);

  // Stream & Scan + Side-by-Side live pose feed (Amendments 14 & 25)
  const [scanActive, setScanActive] = useState(false);
  const [scanSrc, setScanSrc] = useState<string | null>(null);
  const [scanCrossOrigin, setScanCrossOrigin] = useState<'anonymous' | undefined>(undefined);
  const [scanHud, setScanHud] = useState<ScanHudState | null>(null);
  const [liveScanBodyPose, setLiveScanBodyPose] = useState<BodyBoneEulerMap | null>(null);
  const [liveScanPelvisT, setLiveScanPelvisT] = useState<[number, number, number] | null>(null);
  const [lastPipelineError, setLastPipelineError] = useState<string | null>(null);

  const scanVideoRef = useRef<HTMLVideoElement | null>(null);
  const scanOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const stageSkeletonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigRestRef = useRef<RigRestSnapshot | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const trackerRef = useRef<MediaPipePoseTracker | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const autoHuntTimerRef = useRef<number | null>(null);
  const autoStartedEmptyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brainInputRef = useRef<HTMLInputElement | null>(null);
  const rapierSessionRef = useRef<LiveRapierPerformanceSession | null>(null);
  const aliveRef = useRef(true);
  const seenHuntIdsRef = useRef<Set<string>>(new Set());
  const attachedSeedProbedRef = useRef(false);

  const activeHead = useMemo(
    () => cast.find((c) => c.id === activeCastId) ?? cast[0],
    [cast, activeCastId]
  );
  const activeVsplat = sharedVsplats[activeHead?.id ?? ''] ?? null;
  const activeRigCheck = activeHead ? rigChecks[activeHead.id] ?? null : null;

  // Prefer Lotty automatically once stage assets finish async load if initial cast had none
  useEffect(() => {
    if (!sharedVsplats[activeCastId] && defaultCast && sharedVsplats[defaultCast.id]) {
      setActiveCastId(defaultCast.id);
    }
  }, [activeCastId, defaultCast, sharedVsplats]);

  // Load saved library clips on open
  const reloadLibrary = useCallback(async () => {
    try {
      const list = await listSavedDances();
      if (aliveRef.current) {
        setEntries(list);
        setEntriesLoaded(true);
      }
    } catch {
      if (aliveRef.current) setEntriesLoaded(true);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    const init = async () => {
      if (!attachedSeedProbedRef.current) {
        attachedSeedProbedRef.current = true;
        const seedReport = await ensureAttachedMovesSeeded(defaultCast?.id ?? 'lotty');
        if (!aliveRef.current) return;
        if (seedReport.totalAdded > 0) {
          setBrainMeta(loadBrainMeta());
        }
      }
      await reloadLibrary();
    };
    void init();
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
      trackerRef.current?.close();
      trackerRef.current = null;
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
      if (autoHuntTimerRef.current) {
        window.clearTimeout(autoHuntTimerRef.current);
      }
    };
  }, [reloadLibrary, defaultCast?.id]);

  // Amendment 18 Part 2 — Automatic check on every clip whenever entries or rig verdict changes
  const verdicts = useMemo(() => {
    const map: Record<string, AutoCheckVerdict> = {};
    for (const e of entries) {
      map[e.id] = evaluateClipAutoCheck(e, activeRigCheck);
    }
    return map;
  }, [entries, activeRigCheck]);

  const trustedEntries = useMemo(
    () => entries.filter((e) => verdicts[e.id]?.status === 'PASS'),
    [entries, verdicts]
  );

  const quarantinedEntries = useMemo(
    () => entries.filter((e) => verdicts[e.id]?.quarantined),
    [entries, verdicts]
  );

  // Amendment 34 — Read-only Anatomy Gate reports per clip (computed once per library change).
  const anatomyReports = useMemo(() => {
    const map: Record<string, ReturnType<typeof evaluateAnatomyGate>> = {};
    for (const e of entries) {
      map[e.id] =
        e.anatomyGate ??
        e.bendCheck?.anatomyGate ??
        evaluateAnatomyGate(e.rig?.frames ?? [], { fps: e.rig?.fps || 24 });
    }
    return map;
  }, [entries]);

  const anatomySummary = useMemo(() => {
    let clean = 0;
    let failed = 0;
    let totalViolations = 0;
    const byType = { range: 0, 'hinge-axis': 0, twist: 0, velocity: 0 };
    for (const e of entries) {
      const rep = anatomyReports[e.id];
      if (!rep) continue;
      if (rep.status === 'CLEAN') clean += 1;
      else failed += 1;
      totalViolations += rep.totalViolations;
      byType.range += rep.byType.range;
      byType['hinge-axis'] += rep.byType['hinge-axis'];
      byType.twist += rep.byType.twist;
      byType.velocity += rep.byType.velocity;
    }
    return { clean, failed, totalViolations, byType };
  }, [entries, anatomyReports]);

  const totalTrustedSeconds = useMemo(
    () => trustedEntries.reduce((sum, e) => sum + getEntrySeconds(e), 0),
    [trustedEntries]
  );

  const coverage = useMemo(
    () => computeCategoryCoverage(entries, verdicts),
    [entries, verdicts]
  );

  const weakestCategoryId = useMemo(
    () => pickWeakestCategory(coverage),
    [coverage]
  );
  const weakestCategory = getBehaviorCategory(weakestCategoryId);

  // Amendment 18 Part 4 — Continuous varied strung reel (body clips + learned face tracks)
  const strungReel = useMemo(
    () => buildStrungReel(entries, verdicts, faceRigs, categoryFilter, 8),
    [entries, verdicts, faceRigs, categoryFilter]
  );

  const currentSample = useMemo(
    () => sampleStrungReelAtFrame(strungReel, playheadFrame),
    [strungReel, playheadFrame]
  );

  // Exact shelf-tag seconds breakdown (preserves exercise / everyday from kumsenye-moves verbatim)
  const shelfTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const e of trustedEntries) {
      const shelf = getEntryShelfTag(e);
      totals[shelf] = Math.round(((totals[shelf] ?? 0) + getEntrySeconds(e)) * 10) / 10;
    }
    return totals;
  }, [trustedEntries]);

  // Amendment 30 — Live stepped Rapier WASM world created per performance & released on end/unmount
  useEffect(() => {
    let cancelled = false;
    void createLiveRapierPerformanceSession(PERSON_ANCHOR_HEIGHT_M).then((session) => {
      if (cancelled) {
        session.dispose();
        return;
      }
      rapierSessionRef.current?.dispose();
      rapierSessionRef.current = session;
      if (session.source === 'physics-offline') {
        setLiveRapierSample({
          source: 'physics-offline',
          offlineError: session.offlineError,
          leftContact: false,
          rightContact: false,
          footSkateMm: null,
          balanceMarginMm: null,
          comWorld: null,
          floorY: 0,
          gravityMps2: -9.81,
          framesStepped: 0,
        });
      }
    });
    return () => {
      cancelled = true;
      rapierSessionRef.current?.dispose();
      rapierSessionRef.current = null;
    };
  }, [activeHead?.id, rapierOfflineBlocked]);

  // Step the live Rapier world WITH the active performance frame
  useEffect(() => {
    const session = rapierSessionRef.current;
    if (!session || !currentSample || scanActive) return;
    const sample = session.stepFrame(currentSample.bodyPose, currentSample.pelvisT, playheadFrame);
    setLiveRapierSample(sample);
  }, [currentSample, playheadFrame, scanActive]);

  // Clamp playhead when reel length changes
  useEffect(() => {
    if (strungReel.totalFrames <= 0) {
      setPlayheadFrame(0);
    } else if (playheadFrame >= strungReel.totalFrames) {
      setPlayheadFrame(0);
    }
  }, [strungReel.totalFrames, playheadFrame]);

  // Amendment 17 Part 5 & Amendment 18 Part 3 — Auto-retrain whenever newly trusted data grows >= +60s
  useEffect(() => {
    const deltaSec = totalTrustedSeconds - darkoNetState.lastTrainedTrustedSec;
    if (isTraining || trustedEntries.length < 2 || deltaSec < 60) return;

    setIsTraining(true);
    setTrainingProgressText(`+ ${deltaSec.toFixed(0)}s new data · running proof battery…`);
    const timer = window.setTimeout(() => {
      try {
        const { nextState, didRetrain } = runAutoRetrainCycle(darkoNetState, trustedEntries, false);
        if (didRetrain && aliveRef.current) {
          setDarkoNetState(nextState);
          saveDarkoNetAutoState(nextState);
          onNotify(`Auto-trained ${nextState.lastTrainingLine}`);
        }
      } finally {
        if (aliveRef.current) {
          setIsTraining(false);
          setTrainingProgressText(null);
        }
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [totalTrustedSeconds, trustedEntries, darkoNetState, isTraining, onNotify]);

  // Live 24 fps reel playback clock
  useEffect(() => {
    if (!isPlaying || scanActive || strungReel.totalFrames <= 0) return;
    if (activeRigCheck?.status === 'fail') return;

    const frameMs = 1000 / TRACK_FPS;
    let acc = 0;
    let last = performance.now();
    let raf = 0;

    const step = (now: number) => {
      acc += now - last;
      last = now;
      if (acc >= frameMs) {
        const adv = Math.floor(acc / frameMs);
        acc -= adv * frameMs;
        setPlayheadFrame((prev) => (prev + adv) % strungReel.totalFrames);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, scanActive, strungReel.totalFrames, activeRigCheck?.status]);

  // Draw synchronized skeleton overlay over stage when enabled (uses stored real 33 landmarks)
  useEffect(() => {
    const canvas = stageSkeletonCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!showSkeleton || scanActive || !currentSample?.previewLandmarks) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const decoded = decodeCompactLandmarks(currentSample.previewLandmarks);
    drawTrackedSkeletonOverlay(
      ctx,
      canvas.width,
      canvas.height,
      decoded,
      currentSample.segment.bodyEntry.framing,
      false
    );
  }, [showSkeleton, scanActive, currentSample]);

  // Receive real Rig Check verdict from VSplatStage (Amendment 17 Part 4)
  const handleRigCheck = useCallback(
    (verdict: RigCheckVerdict) => {
      setRigChecks((prev) => {
        const existing = prev[verdict.castId];
        if (
          existing &&
          existing.status === verdict.status &&
          existing.matchedContractBones === verdict.matchedContractBones &&
          Math.abs(existing.maxDisplacementM - verdict.maxDisplacementM) < 0.001
        ) {
          return prev;
        }
        const next = { ...prev, [verdict.castId]: verdict };
        saveRigChecks(next);
        return next;
      });
    },
    []
  );

  // One large glanceable state word (Amendment 18 Part 5 + Amendment 29 Rule 3)
  const machineState = useMemo((): { word: MachineStateWord; reason: string } => {
    if (entriesLoaded && entries.length === 0 && brainMeta.loadedFrom === 'none' && !isCapturing && !isChecking) {
      return {
        word: 'NEW BRAIN',
        reason: 'no state loaded — drop a kumsenye-brain or kumsenye-moves file, or click TEACH',
      };
    }
    if (!activeVsplat || !sharedIdle) {
      const missing: string[] = [];
      if (!activeVsplat) missing.push(`${activeHead?.id ?? 'cast'}.vsplat`);
      if (!sharedIdle) missing.push('standing-idle.glb');
      return { word: 'BLOCKED', reason: `Missing ${missing.join(' + ')} — click Load Cast` };
    }
    if (activeRigCheck?.status === 'fail') {
      const bad = [...activeRigCheck.unmappedBones, ...activeRigCheck.unmovedBones].slice(0, 4).join(', ');
      return { word: 'BLOCKED', reason: `RIG FAIL — ${bad || 'contract check failed'}` };
    }
    if (isCapturing) {
      return { word: 'CAPTURING', reason: scanHud?.statusMessage ?? 'Streaming & tracking video…' };
    }
    if (isChecking) {
      return { word: 'CHECKING', reason: 'Running gates, bend check, and quarantine check…' };
    }
    if (isTraining) {
      return { word: 'TRAINING', reason: trainingProgressText ?? 'Running proof & regression battery…' };
    }
    if (currentSample && isPlaying && strungReel.segments.length > 0) {
      return { word: 'PERFORMING', reason: `${currentSample.segment.bodyEntry.name}` };
    }
    if (lastPipelineError) {
      return { word: 'READY', reason: lastPipelineError };
    }
    return {
      word: 'READY',
      reason:
        trustedEntries.length > 0
          ? `${brainMeta.brainLabel} · ${totalTrustedSeconds.toFixed(1)}s trusted · paused`
          : 'Drop a video or press TEACH to start learning',
    };
  }, [
    entriesLoaded,
    entries.length,
    brainMeta.loadedFrom,
    brainMeta.brainLabel,
    totalTrustedSeconds,
    activeVsplat,
    sharedIdle,
    activeHead?.id,
    activeRigCheck,
    isCapturing,
    isChecking,
    isTraining,
    trainingProgressText,
    scanHud?.statusMessage,
    currentSample,
    isPlaying,
    strungReel.segments.length,
    lastPipelineError,
    trustedEntries.length,
  ]);

  const setNewObjectUrl = (blob: Blob): string => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
    }
    const url = URL.createObjectURL(blob);
    activeObjectUrlRef.current = url;
    return url;
  };

  const ensureTracker = async (): Promise<MediaPipePoseTracker> => {
    if (!trackerRef.current) {
      trackerRef.current = await createPoseTracker({ numPoses: 1 });
    }
    return trackerRef.current;
  };

  const waitVideoReady = (video: HTMLVideoElement, signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      if (video.readyState >= 1 && video.videoWidth > 0) {
        resolve();
        return;
      }
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error(`Video stream could not load (media error ${video.error?.code ?? 'unknown'}).`));
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onErr);
        signal.removeEventListener('abort', onAbort);
      };
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onErr, { once: true });
      signal.addEventListener('abort', onAbort, { once: true });
    });

  const seekVideoTo = (video: HTMLVideoElement, timeSec: number, signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const onSeeked = () => {
        cleanup();
        resolve();
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 2500);
      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('seeked', onSeeked);
        signal.removeEventListener('abort', onAbort);
      };
      video.addEventListener('seeked', onSeeked, { once: true });
      signal.addEventListener('abort', onAbort, { once: true });
      video.currentTime = Math.max(0, timeSec);
    });

  /** Core Amendment 14 + 17 + 18 Capture -> Track (chunked 12f) -> Audit -> Save -> Perform pipeline. */
  const runStreamAndLearn = useCallback(
    async (opts: {
      title: string;
      identifier: string;
      sourceUrl: string;
      category: BehaviorCategoryId;
      streamUrl: string;
      crossOrigin?: 'anonymous';
      fallbackDownload?: () => Promise<Blob>;
    }) => {
      if (isCapturing || isChecking) return;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLastPipelineError(null);
      setIsCapturing(true);
      setScanActive(true);
      setScanCrossOrigin(opts.crossOrigin);
      setScanSrc(opts.streamUrl);
      setScanHud({
        title: opts.title,
        identifier: opts.identifier,
        status: 'streaming',
        currentTimeSec: 0,
        frameIndex: 0,
        totalFrames: Math.round(TRACK_FPS * 10),
        pctScanned: 0,
        detectionPct: 0,
        detectedFrames: 0,
        scannedFrames: 0,
        statusMessage: 'Connecting stream…',
        verdictBadge: null,
        errorMessage: null,
      });

      try {
        // Yield once so React mounts <StreamScanPlayer> & binds videoRef
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const video = scanVideoRef.current;
        if (!video) throw new Error('Player element failed to mount.');

        try {
          await waitVideoReady(video, ctrl.signal);
        } catch (streamErr) {
          if (ctrl.signal.aborted) throw streamErr;
          const msg = streamErr instanceof Error ? streamErr.message : String(streamErr);
          if (!opts.fallbackDownload) throw streamErr;

          setScanHud((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'fallback',
                  statusMessage: 'Stream failed — downloading local fallback…',
                  errorMessage: msg,
                }
              : prev
          );
          const blob = await opts.fallbackDownload();
          if (ctrl.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const blobUrl = setNewObjectUrl(blob);
          setScanCrossOrigin(undefined);
          setScanSrc(blobUrl);
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          await waitVideoReady(video, ctrl.signal);
        }

        const durationSec = Math.min(
          MAX_TEACH_SCAN_SEC,
          Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10
        );
        const totalFrames = Math.max(12, Math.floor(durationSec * TRACK_FPS));
        const tracker = await ensureTracker();
        tracker.resetSmoothing();

        const rest = rigRestRef.current;
        const overlay = scanOverlayRef.current;
        if (overlay) {
          overlay.width = Math.max(320, video.videoWidth || 640);
          overlay.height = Math.max(180, video.videoHeight || 360);
        }
        const ctx = overlay?.getContext('2d') ?? null;

        const sourceFrames: SourceTrackFrame[] = [];
        let detectedFrames = 0;

        // Chunked 12-frame scan loop so video + skeleton visibly repaint live (Amendment 14!)
        for (let i = 0; i < totalFrames; i += 1) {
          if (ctrl.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const tSec = i / TRACK_FPS;
          await seekVideoTo(video, tSec, ctrl.signal);

          const pose = tracker.detectVideoFrame(video, tSec * 1000 + 1, rest, false);
          const hasPose = Boolean(pose.landmarks && pose.landmarks.length >= 33);
          if (hasPose) detectedFrames += 1;

          const frameSample: SourceTrackFrame = {
            frameIndex: i,
            timeSec: tSec,
            detected: hasPose,
            peopleCount: pose.peopleCount ?? (hasPose ? 1 : 0),
            framing: pose.framing,
            meanVisibility: (pose.upperVisibility + pose.legVisibility) * 0.5,
            legVisibility: pose.legVisibility,
            landmarks: pose.landmarks ?? null,
            worldLandmarks: pose.worldLandmarks ?? null,
          };
          sourceFrames.push(frameSample);

          if (hasPose && rest) {
            const liveStep = convertFramesWithBendRule([frameSample], rest, pose.framing);
            if (liveStep.frames[0]?.body) {
              setLiveScanBodyPose(liveStep.frames[0].body);
              setLiveScanPelvisT(null);
            }
          }

          if (ctx && overlay) {
            drawTrackedSkeletonOverlay(ctx, overlay.width, overlay.height, pose.landmarks ?? null, pose.framing, false);
          }

          if ((i + 1) % TRACK_CHUNK_FRAMES === 0 || i === totalFrames - 1) {
            const scanned = i + 1;
            const detPct = (detectedFrames / scanned) * 100;
            setScanHud((prev) =>
              prev
                ? {
                    ...prev,
                    status: 'tracking',
                    currentTimeSec: tSec,
                    frameIndex: scanned,
                    totalFrames,
                    pctScanned: (scanned / totalFrames) * 100,
                    detectionPct: detPct,
                    detectedFrames,
                    scannedFrames: scanned,
                    statusMessage: `Scanning chunk · ${scanned}/${totalFrames}f`,
                  }
                : prev
            );
            await new Promise((r) => requestAnimationFrame(() => r(undefined)));
          }
        }

        // Amendment 18 Part 2 — Automatic Check & Quarantine
        setIsCapturing(false);
        setIsChecking(true);
        const grade = gradeSourceTrack(sourceFrames);
        const isPass = grade.detectionPct >= MIN_TRACK_DETECTION_PCT && sourceFrames.length >= 12;

        if (!isPass) {
          const reason = `REJECTED — ${grade.detectionPct.toFixed(1)}% det (< ${MIN_TRACK_DETECTION_PCT}% gate)`;
          setScanHud((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'rejected',
                  verdictBadge: reason,
                  statusMessage: reason,
                }
              : prev
          );
          setLastPipelineError(reason);
          onNotify(reason);
          return;
        }

        if (!rest) {
          const msg = 'Load cast .vsplat + standing-idle.glb first to convert tracked pose.';
          setScanHud((prev) =>
            prev ? { ...prev, status: 'error', verdictBadge: msg, errorMessage: msg } : prev
          );
          setLastPipelineError(msg);
          return;
        }

        const converted = convertFramesWithBendRule(sourceFrames, rest, grade.framing, TRACK_FPS);
        const pelvis = computeFusedPelvisPath(sourceFrames, rest, grade.framing);
        const rawFrames = converted.frames.map((f, idx) => ({
          t: f.t,
          body: f.body,
          ...(pelvis.pelvisPositions[idx] ? { __pelvisT: pelvis.pelvisPositions[idx] } : {}),
        }));

        // Amendment 27 + Amendment 30: LIVE stepped Rapier WASM world per clip (never retired JS estimates!)
        const livePhysics = await evaluateClipWithLiveRapierWorld({
          rigFrames: rawFrames,
          pelvisPath: pelvis.pelvisPositions,
          category: opts.category,
          heightM: PERSON_ANCHOR_HEIGHT_M,
        });
        const frames = rawFrames.map((f, idx) => ({
          ...f,
          ...(livePhysics.correctedPelvisPath[idx] ? { __pelvisT: livePhysics.correctedPelvisPath[idx] } : {}),
        }));

        const basePreservation = computePreservationReport({
          rigFrames: frames,
          sourceFrames,
          movementErrorSw: null,
          breathSynced: true,
          category: opts.category,
          castHeightM: PERSON_ANCHOR_HEIGHT_M,
          fps: TRACK_FPS,
          flipAudit: converted.bendCheck.flipAudit,
        });
        const preservation = attachLiveRapierToPreservationLine(basePreservation, livePhysics);

        const bones = collectPresentBones(frames);
        const cleanName = buildCleanDanceName(opts.title, 0, durationSec);
        const entryId = `teach-${Date.now().toString(36)}`;
        const entry: SavedDanceEntry = {
          id: entryId,
          name: cleanName,
          sourceIdentifier: opts.identifier,
          sourceTitle: opts.title,
          archiveUrl: opts.sourceUrl,
          castId: activeHead?.id ?? 'lotty',
          category: opts.category,
          framing: grade.framing,
          detectionPct: grade.detectionPct,
          pelvisTravelMeters: pelvis.pelvisTravelMeters,
          pelvisPathBroken: pelvis.pelvisPathBroken,
          bendCheck: converted.bendCheck,
          anatomyGate: converted.bendCheck.anatomyGate,
          preservation,
          bestScore: null,
          status:
            pelvis.pelvisPathBroken ||
            !converted.bendCheck.passed ||
            converted.bendCheck.anatomyGate?.status === 'ANATOMY FAIL' ||
            !livePhysics.overrideGuard.passed
              ? 'reference-only'
              : 'learned',
          learnedReason: pelvis.pelvisPathBroken
            ? 'Pelvis travel below full-body gate'
            : !converted.bendCheck.passed
              ? 'Bend-rule self-check failed'
              : converted.bendCheck.anatomyGate?.status === 'ANATOMY FAIL'
                ? converted.bendCheck.anatomyGate.summary
                : !livePhysics.overrideGuard.passed
                  ? livePhysics.overrideGuard.reason
                  : livePhysics.source === 'physics-offline'
                    ? `Auto-learned (${grade.detectionPct.toFixed(1)}% det, ${durationSec.toFixed(1)}s, PHYSICS OFFLINE — ${livePhysics.offlineError})`
                    : `Auto-learned (${grade.detectionPct.toFixed(1)}% det, ${durationSec.toFixed(1)}s, skate ${livePhysics.footSkateBeforeMm}→${livePhysics.footSkateAfterMm}mm Rapier live)`,
          gains: buildDefaultGains(bones),
          rig: {
            app: 'kumsenye-mocap',
            version: 1,
            name: cleanName,
            fps: TRACK_FPS,
            source: {
              identifier: opts.identifier,
              title: opts.title,
              archiveUrl: opts.sourceUrl,
              segmentStartSec: 0,
              segmentLengthSec: durationSec,
              framing: grade.framing,
              detectionPct: grade.detectionPct,
              leadPerformerMode: false,
              category: opts.category,
              pelvisTravelMeters: pelvis.pelvisTravelMeters,
              peakPelvisDisplacementMeters: pelvis.peakDisplacementMeters,
              bendCheck: converted.bendCheck,
            },
            bones,
            gains: buildDefaultGains(bones),
            frames,
          },
          rounds: [],
          previewLandmarks: sourceFrames.map((sf) => encodeCompactLandmarks(sf.landmarks)),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        const autoCheck = evaluateClipAutoCheck(entry, activeRigCheck);
        await saveDanceEntry(entry);
        if (loadBrainMeta().loadedFrom === 'none') {
          saveBrainMeta({
            loadedFrom: 'live-capture',
            brainLabel: 'Live Capture Brain',
            loadedAt: Date.now(),
          });
        }
        await reloadLibrary();

        const verdictText =
          autoCheck.status === 'PASS'
            ? `KEPT — ${durationSec.toFixed(1)}s ${getBehaviorCategory(opts.category).shortLabel}, ${grade.detectionPct.toFixed(1)}% det`
            : `REJECTED — ${autoCheck.reason}`;

        setScanHud((prev) =>
          prev
            ? {
                ...prev,
                status: autoCheck.status === 'PASS' ? 'kept' : 'rejected',
                verdictBadge: verdictText,
                statusMessage: verdictText,
              }
            : prev
        );
        onNotify(verdictText);

        // Land on the center stage performing the new clip automatically
        window.setTimeout(() => {
          if (!aliveRef.current) return;
          setScanActive(false);
          setTeachOpen(false);
          if (autoCheck.status === 'PASS') {
            setCategoryFilter('all');
            setPlayheadFrame(0);
            setIsPlaying(true);
          }
        }, 1100);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || ctrl.signal.aborted) {
          setScanActive(false);
          return;
        }
        const msg = err instanceof Error ? err.message : String(err);
        setLastPipelineError(msg);
        setScanHud((prev) =>
          prev
            ? { ...prev, status: 'error', errorMessage: msg, verdictBadge: 'STREAM ERROR', statusMessage: msg }
            : prev
        );
      } finally {
        if (aliveRef.current) {
          setIsCapturing(false);
          setIsChecking(false);
        }
      }
    },
    [isCapturing, isChecking, activeHead?.id, activeRigCheck, reloadLibrary, onNotify]
  );

  // Drop or select local video file -> starts Capture immediately (Amendment 18 Part 1)
  const handleLocalVideoFile = useCallback(
    (file: File) => {
      const cat = categoryFilter === 'all' ? weakestCategoryId : categoryFilter;
      const url = setNewObjectUrl(file);
      setTeachOpen(false);
      void runStreamAndLearn({
        title: file.name.replace(/\.[^.]+$/, ''),
        identifier: `local-${Date.now().toString(36)}`,
        sourceUrl: `local://${file.name}`,
        category: cat,
        streamUrl: url,
      });
    },
    [categoryFilter, weakestCategoryId, runStreamAndLearn]
  );

  // Paste Archive.org link / ID or direct MP4 URL
  const handleSubmitLink = useCallback(async () => {
    const raw = linkInput.trim();
    if (!raw) return;
    const cat = categoryFilter === 'all' ? weakestCategoryId : categoryFilter;
    const archiveId = extractArchiveId(raw);
    if (archiveId) {
      setTeachOpen(false);
      try {
        setLastPipelineError(null);
        setIsCapturing(true);
        const choice = await pickSmallestAdequateMp4(archiveId);
        const streamUrl = buildArchiveStreamUrl(choice);
        setIsCapturing(false);
        setLinkInput('');
        void runStreamAndLearn({
          title: archiveId,
          identifier: archiveId,
          sourceUrl: `https://archive.org/details/${archiveId}`,
          category: cat,
          streamUrl,
          crossOrigin: 'anonymous',
          fallbackDownload: () => downloadArchiveMp4Single(choice, () => undefined),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setIsCapturing(false);
        setLastPipelineError(msg);
        onNotify(`Could not grab ${archiveId}: ${msg}`);
      }
      return;
    }
    if (isDirectVideoUrl(raw)) {
      setTeachOpen(false);
      setLinkInput('');
      void runStreamAndLearn({
        title: raw.split('/').pop()?.split('?')[0] ?? 'Direct Video',
        identifier: raw.slice(0, 64),
        sourceUrl: raw,
        category: cat,
        streamUrl: `/api/ia-media?url=${encodeURIComponent(raw)}`,
        crossOrigin: 'anonymous',
      });
      return;
    }
    onNotify('Paste an Archive.org link/identifier or a direct .mp4/.webm URL.');
  }, [linkInput, categoryFilter, weakestCategoryId, runStreamAndLearn, onNotify]);

  // Amendment 17 Part 3 — "Hunt for me" (strict open-license Archive.org crawl targeting weakest category first)
  const handleHuntForMe = useCallback(async () => {
    if (isCapturing || isChecking) return;
    const cat = getBehaviorCategory(weakestCategoryId);
    setTeachOpen(false);
    setLastPipelineError(null);
    setIsCapturing(true);
    try {
      const results = await searchInternetArchive(cat.keywords, 20, undefined, cat.id);
      const openUnseen = results.filter(
        (r) => r.licenseClass === 'open' && !seenHuntIdsRef.current.has(r.identifier)
      );
      const picked = openUnseen[0] ?? results.find((r) => r.licenseClass === 'open');
      if (!picked) {
        const msg = `No open-license Archive.org items found for ${cat.shortLabel}.`;
        setLastPipelineError(msg);
        onNotify(msg);
        setIsCapturing(false);
        return;
      }
      seenHuntIdsRef.current.add(picked.identifier);
      const choice = await pickSmallestAdequateMp4(picked.identifier);
      const streamUrl = buildArchiveStreamUrl(choice);
      setIsCapturing(false);
      void runStreamAndLearn({
        title: picked.title || picked.identifier,
        identifier: picked.identifier,
        sourceUrl: picked.archiveUrl,
        category: cat.id,
        streamUrl,
        crossOrigin: 'anonymous',
        fallbackDownload: () => downloadArchiveMp4Single(choice, () => undefined),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setIsCapturing(false);
      setLastPipelineError(msg);
      onNotify(`Hunt failed: ${msg}`);
    }
  }, [isCapturing, isChecking, weakestCategoryId, runStreamAndLearn, onNotify]);

  // Optional polite single-item Auto-Hunt loop while tab remains open
  useEffect(() => {
    if (!autoHuntEnabled || userPausedAuto || isCapturing || isChecking || isTraining) return;
    autoHuntTimerRef.current = window.setTimeout(() => {
      void handleHuntForMe();
    }, 3500);
    return () => {
      if (autoHuntTimerRef.current) window.clearTimeout(autoHuntTimerRef.current);
    };
  }, [autoHuntEnabled, userPausedAuto, isCapturing, isChecking, isTraining, handleHuntForMe]);

  // Amendment 29 Rule 3: Never auto-hunt silently over a NEW BRAIN — let the empty state announce itself.
  useEffect(() => {
    if (
      !entriesLoaded ||
      autoStartedEmptyRef.current ||
      userPausedAuto ||
      !autoHuntEnabled ||
      trustedEntries.length > 0 ||
      !activeVsplat ||
      !sharedIdle ||
      isCapturing ||
      isChecking
    ) {
      return;
    }
    autoStartedEmptyRef.current = true;
    const t = window.setTimeout(() => {
      void handleHuntForMe();
    }, 800);
    return () => window.clearTimeout(t);
  }, [
    entriesLoaded,
    userPausedAuto,
    autoHuntEnabled,
    trustedEntries.length,
    activeVsplat,
    sharedIdle,
    isCapturing,
    isChecking,
    handleHuntForMe,
  ]);

  // Amendment 29 — One-button Export of the entire Brain File
  const handleExportBrain = useCallback(async () => {
    try {
      const loadedCastIds = cast.filter((c) => Boolean(sharedVsplats[c.id])).map((c) => c.id);
      const brain = await exportFullBrainFile(activeHead?.id ?? 'lotty', loadedCastIds);
      const fileName = downloadBrainFile(brain);
      onNotify(
        `Exported ${fileName} — ${totalTrustedSeconds.toFixed(1)}s trusted, ${brain.quarantine.length} quarantined, ${Object.keys(brain.containment).length} cast verdict(s), DarkoNet ${brain.darkonet.autoState.activeVersion}.`
      );
    } catch (err) {
      onNotify(`Brain export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [cast, sharedVsplats, activeHead?.id, totalTrustedSeconds, onNotify]);

  // Amendment 29 — Drop or pick a kumsenye-brain (wholesale restore) or kumsenye-moves (additive seed)
  const handleImportBrainOrMovesFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (parsed?.app === 'kumsenye-moves') {
          const res = await importMovesSeedFile(parsed, file.name, activeHead?.id ?? 'lotty');
          if (!res.ok) {
            setBrainImportError(res.error);
            onNotify(res.error);
            return;
          }
          setBrainImportError(null);
          await reloadLibrary();
          setBrainMeta(loadBrainMeta());
          const shelves = Object.entries(res.shelfBreakdown)
            .map(([k, v]) => `${k} ${v.toFixed(0)}s`)
            .join(' · ');
          const failNote =
            res.failed.length > 0
              ? ` · ${res.failed.length} failed (${res.failed.map((f) => `${f.id}: ${f.reason}`).join('; ')})`
              : '';
          onNotify(
            `Seeded ${res.addedCount} move(s) (+${res.addedSeconds.toFixed(1)}s)${shelves ? ` — ${shelves}` : ''}${res.skippedDuplicateCount > 0 ? ` (${res.skippedDuplicateCount} duplicate skipped)` : ''}${failNote}.`
          );
          return;
        }
        const check = validateBrainFile(parsed);
        if (!check.ok) {
          setBrainImportError(check.error);
          onNotify(check.error);
          return;
        }
        const counts = await restoreBrainFile(check.brain, file.name);
        setBrainImportError(null);
        await reloadLibrary();
        setContainmentVerdicts(loadCastContainmentVerdicts());
        setDarkoNetState(loadDarkoNetAutoState());
        setRigChecks(loadRigChecks());
        setBrainMeta(loadBrainMeta());
        if (counts.activeCastId) setActiveCastId(counts.activeCastId);
        onNotify(
          `Restored "${check.brain.brainLabel}" — ${counts.trustedSeconds.toFixed(1)}s trusted, ${counts.trustedClips} clips, ${counts.quarantinedCount} quarantined, DarkoNet ${counts.darkoNetVersion}.`
        );
      } catch (err) {
        const msg = `Could not read JSON file: ${err instanceof Error ? err.message : String(err)}`;
        setBrainImportError(msg);
        onNotify(msg);
      }
    },
    [activeHead?.id, reloadLibrary, onNotify]
  );

  const handleStageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setStageDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    const jsonFile = files.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
    if (jsonFile) {
      void handleImportBrainOrMovesFile(jsonFile);
      return;
    }
    const videoFile = files.find((f) => f.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(f.name));
    if (videoFile) {
      handleLocalVideoFile(videoFile);
      return;
    }
    const stageFiles = files.filter((f) => /\.(vsplat|glb)$/i.test(f.name));
    if (stageFiles.length > 0) {
      onIngestStageFiles(stageFiles);
    }
  };

  const stateWordColor: Record<MachineStateWord, string> = {
    'NEW BRAIN': 'text-[#e09f3e]',
    PERFORMING: 'text-[#6ec382]',
    CAPTURING: 'text-[#5ea3d9]',
    CHECKING: 'text-[#e09f3e]',
    TRAINING: 'text-[#e09f3e]',
    BLOCKED: 'text-[#f08080]',
    READY: 'text-[#a1a7b3]',
  };

  const activeCategoryDef = currentSample
    ? getBehaviorCategory(currentSample.segment.bodyEntry.category)
    : null;

  const specialistRooms: { tab: WorkspaceTab; label: string }[] = [
    { tab: 'action', label: 'Action Builder' },
    { tab: 'mocap', label: 'Mocap' },
    { tab: 'oral', label: 'Oral' },
    { tab: 'brain', label: 'Behavior Brain' },
    { tab: 'viewer', label: 'Viewer' },
    { tab: 'brain-panel', label: 'Brain' },
    { tab: 'timeline', label: 'Timeline' },
    { tab: 'heads', label: 'Heads' },
  ];

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#111214] text-[#eceef0] flex flex-col">
      {/* Hidden input for video drop/pick inside TEACH drawer */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLocalVideoFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={brainInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportBrainOrMovesFile(f);
          e.target.value = '';
        }}
      />

      {/* TOP BAR — Wordmark left · ONE large state word center · Blueprints + TEACH right */}
      <header className="shrink-0 h-14 px-6 border-b border-white/6 flex items-center justify-between gap-4 bg-[#111214]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-lg font-semibold tracking-tight text-[#eceef0]">
            Kumsenye
          </span>
          <span className="hidden md:inline font-mono-tabular text-[10px] text-[#707784]">
            {SKELETON_MODEL_OF_RECORD.contractBoneCount}-Bone Record · Rapier {SKELETON_MODEL_OF_RECORD.gravityMps2} m/s²
          </span>
        </div>

        <div className="flex flex-col items-center justify-center min-w-0">
          <span
            className={`font-display text-lg font-semibold tracking-[0.14em] leading-none ${stateWordColor[machineState.word]}`}
          >
            {machineState.word}
          </span>
          <span className="mt-1 truncate max-w-[460px] text-[11px] text-[#8d94a0]">
            {machineState.reason}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(autoHuntEnabled || isCapturing) && (
            <button
              type="button"
              onClick={() => {
                setUserPausedAuto((v) => !v);
                if (!userPausedAuto) {
                  abortRef.current?.abort();
                  setScanActive(false);
                  setIsCapturing(false);
                  setIsChecking(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#cfd4dc] hover:bg-white/[0.1] cursor-pointer"
            >
              {userPausedAuto ? 'Resume Auto' : 'Pause Auto'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setBlueprintsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] transition-colors cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 text-[#e09f3e]" />
            Blueprints
          </button>
          <button
            type="button"
            onClick={() => setTeachOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#111214] hover:bg-[#eab159] transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            TEACH
          </button>
        </div>
      </header>

      {/* MIDDLE 3-COLUMN GALLERY — Left slim rail · Center dominant body · Right slim Brain strip */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT SLIM LIBRARY RAIL */}
        <aside className="w-48 lg:w-52 shrink-0 border-r border-white/6 flex flex-col justify-between px-3 py-4 overflow-y-auto">
          <div className="space-y-4">
            <div>
              <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
                Library
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-white/[0.08] text-[#eceef0] font-medium'
                      : 'text-[#8c93a0] hover:bg-white/[0.04] hover:text-[#eceef0]'
                  }`}
                >
                  <span>All Trusted</span>
                  <span className="font-mono-tabular text-[11px] text-[#707784]">
                    {trustedEntries.length}
                  </span>
                </button>
                {BEHAVIOR_CATEGORIES.map((cat) => {
                  const cov = coverage.find((c) => c.categoryId === cat.id);
                  const count = cov?.clipCount ?? 0;
                  const sec = cov?.trustedSeconds ?? 0;
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.08] text-[#eceef0] font-medium'
                          : 'text-[#8c93a0] hover:bg-white/[0.04] hover:text-[#eceef0]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.accentHex }}
                        />
                        <span className="truncate">{cat.shortLabel}</span>
                      </span>
                      <span className="font-mono-tabular text-[10px] text-[#707784] shrink-0">
                        {sec > 0 ? `${count} · ${sec.toFixed(0)}s` : count}
                      </span>
                    </button>
                  );
                })}
              </div>
              {Object.keys(shelfTotals).length > 0 && (
                <div className="mt-2 px-2 pt-2 border-t border-white/6 flex flex-wrap gap-x-2 gap-y-0.5 font-mono-tabular text-[9px] text-[#8d94a0]">
                  {Object.entries(shelfTotals)
                    .sort((a, b) => b[1] - a[1])
                    .map(([shelf, sec]) => (
                      <span key={shelf}>
                        {shelf} {sec.toFixed(0)}s
                      </span>
                    ))}
                </div>
              )}
            </div>

            {/* Compact Cast selector with per-cast RENDER-SPACE ✓/✗ (Amendment 23 Rule 2) */}
            <div>
              <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
                Cast
              </div>
              <div className="flex flex-wrap gap-1 px-1">
                {cast.slice(0, 6).map((c) => {
                  const hasAsset = Boolean(sharedVsplats[c.id]);
                  const selected = c.id === activeHead?.id;
                  const cv = containmentVerdicts[c.id];
                  const hasAngles = Boolean(cv?.angles);
                  const allOk =
                    Boolean(
                      cv?.contained &&
                        cv?.angles?.front.ok &&
                        cv?.angles?.profile.ok &&
                        cv?.angles?.threeQuarter.ok
                    );
                  const mark = !cv || !hasAngles ? '·' : allOk ? '✓' : '✗';
                  const markCls =
                    !cv || !hasAngles
                      ? 'text-[#5e6572]'
                      : allOk
                        ? 'text-[#6ec382]'
                        : 'text-[#f08080]';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveCastId(c.id)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#e09f3e]/20 text-[#f3cb89]'
                          : hasAsset
                            ? 'text-[#9ea5b1] hover:bg-white/[0.06]'
                            : 'text-[#555b66] hover:text-[#888f9c]'
                      }`}
                    >
                      <span>{c.name.split(' ')[0]}</span>
                      <span className={`font-mono-tabular text-[10px] ${markCls}`}>{mark}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Subtle edge links to specialist rooms (none deleted) */}
          <div className="pt-4 border-t border-white/6 space-y-1">
            <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              Rooms
            </div>
            <div className="flex flex-wrap gap-1 px-1">
              {specialistRooms.map((r) => (
                <button
                  key={r.tab}
                  type="button"
                  onClick={() => onOpenRoom(r.tab)}
                  className="rounded px-2 py-1 text-[11px] text-[#7f8694] hover:bg-white/[0.06] hover:text-[#eceef0] transition-colors cursor-pointer"
                >
                  {r.label}
                </button>
              ))}
              <a
                href="/cast-loader.html"
                className="rounded px-2 py-1 text-[11px] text-[#7f8694] hover:bg-white/[0.06] hover:text-[#eceef0] transition-colors"
              >
                Load Cast
              </a>
            </div>
          </div>
        </aside>

        {/* CENTER DOMINANT STAGE */}
        <main
          onDragOver={(e) => {
            e.preventDefault();
            setStageDragOver(true);
          }}
          onDragLeave={() => setStageDragOver(false)}
          onDrop={handleStageDrop}
          className={`flex-1 min-w-0 relative flex flex-col items-center justify-center px-6 py-4 transition-colors ${
            stageDragOver ? 'bg-[#e09f3e]/8' : ''
          }`}
        >
          {/* Live Side-by-Side (Am 25) replaces center stage while capturing/scanning (Am 14) */}
          {scanActive && activeHead ? (
            <div className="w-full h-full max-w-[1060px] max-h-[calc(100vh-146px)]">
              <LiveSideBySide
                castHead={activeHead}
                vsplatFile={activeVsplat}
                idleFile={sharedIdle}
                scanVideoRef={scanVideoRef}
                scanOverlayRef={scanOverlayRef}
                scanHud={scanHud}
                scanSrc={scanSrc}
                scanCrossOrigin={scanCrossOrigin}
                liveBodyPose={liveScanBodyPose}
                livePelvisT={liveScanPelvisT}
                xrayViewMode={xrayViewMode}
                onVideoError={(msg) => {
                  setScanHud((prev) =>
                    prev && prev.status !== 'fallback'
                      ? { ...prev, status: 'error', errorMessage: msg, statusMessage: msg }
                      : prev
                  );
                }}
                onCloseScan={() => {
                  abortRef.current?.abort();
                  setScanActive(false);
                  setIsCapturing(false);
                  setIsChecking(false);
                }}
              />
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <div className="relative w-full h-full max-w-[960px] max-h-[calc(100vh-146px)] rounded-lg overflow-hidden bg-[#0c0d0f]">
                {activeHead && (
                  <VSplatStage
                    head={activeHead}
                    sample={
                      containmentVerdicts[activeHead.id] &&
                      !(
                        containmentVerdicts[activeHead.id].contained &&
                        containmentVerdicts[activeHead.id].angles?.front.ok &&
                        containmentVerdicts[activeHead.id].angles?.profile.ok &&
                        containmentVerdicts[activeHead.id].angles?.threeQuarter.ok
                      ) &&
                      !faultTestActive &&
                      !xrayViewMode
                        ? NEUTRAL_FACE
                        : (currentSample?.faceSample ?? NEUTRAL_FACE)
                    }
                    bodyPose={currentSample?.bodyPose ?? null}
                    pelvisT={currentSample?.pelvisT ?? null}
                    gain={2.0}
                    vsplatFile={activeVsplat}
                    idleFile={sharedIdle}
                    cameraMode={xrayViewMode ? 'face' : 'body'}
                    showOralRig={true}
                    xrayViewMode={xrayViewMode}
                    debugOralOffsetZMm={faultTestActive ? 10 : 0}
                    resetSignal={resetSignal}
                    onDropFiles={onIngestStageFiles}
                    onRigRestReady={(snap) => {
                      rigRestRef.current = snap;
                    }}
                    onRigCheck={handleRigCheck}
                    onContainmentCheck={(v) => {
                      setContainmentVerdicts((prev) => ({ ...prev, [v.castId]: v }));
                    }}
                  />
                )}

                {/* Synchronized skeleton overlay drawn from stored real per-frame 33 landmarks */}
                <canvas
                  ref={stageSkeletonCanvasRef}
                  width={960}
                  height={640}
                  className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                    showSkeleton ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* ONE calm on-stage verdict badge (Amendment 18 Part 2 & 5) */}
                <div className="pointer-events-none absolute top-3 left-3">
                  {activeRigCheck?.status === 'fail' ? (
                    <span className="inline-flex items-center gap-1.5 rounded border border-[#d46262]/60 bg-[#2e1212]/90 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-[#ffb0b0]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      RIG FAIL · {activeRigCheck.matchedContractBones}/{activeRigCheck.contractTotal}
                    </span>
                  ) : currentSample ? (
                    <span className="inline-flex items-center gap-1.5 rounded border border-[#6ec382]/50 bg-[#0e2315]/85 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-[#9be8ac]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {currentSample.segment.bodyVerdict.status} · {currentSample.bodyConfidencePct}% body
                    </span>
                  ) : quarantinedEntries.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded border border-[#e09f3e]/50 bg-[#291e0d]/85 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-[#f5cb84]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {quarantinedEntries.length} quarantined
                    </span>
                  ) : null}
                </div>

                {/* Drop overlay hint */}
                {stageDragOver && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 text-sm font-medium text-[#f5cb84]">
                    Drop video to auto-capture &amp; learn · or drop .vsplat / .glb cast file
                  </div>
                )}

                {/* Calm empty-reel prompt inside open stage when no trusted clips exist */}
                {!currentSample && activeVsplat && sharedIdle && activeRigCheck?.status !== 'fail' && (
                  <div className="pointer-events-none absolute bottom-4 inset-x-0 flex justify-center">
                    <span className="rounded bg-black/65 px-3 py-1 text-xs text-[#c7cbd3]">
                      No trusted clips in this view yet — drop a video here or click TEACH
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Caption + Preservation & Rapier Balance Line (Amendments 18, 21, 27) */}
          {!scanActive && (
            <div className="mt-1.5 flex flex-col items-center justify-center text-[11px] font-mono-tabular max-w-[920px]">
              {currentSample ? (
                <>
                  <span className="truncate text-[#b8beca]">
                    {activeCategoryDef?.shortLabel ?? 'Motion'} · {currentSample.segment.bodyEntry.name}
                    {' · '}face {currentSample.faceLabel}
                    {' · '}{currentSample.segment.bodyEntry.sourceIdentifier}
                    {' · '}body {currentSample.bodyConfidencePct}%
                    {' · '}face {currentSample.segment.faceConfidencePct !== null ? `${currentSample.segment.faceConfidencePct}%` : '—'}
                    {' · '}{currentSample.trustedSeconds.toFixed(1)}s
                    {currentSample.inSeam ? ' · crossfade' : ''}
                  </span>
                  <span className="truncate text-[10px] text-[#7f8694]">
                    {formatEntryPreservationLine(currentSample.segment.bodyEntry)}
                  </span>
                </>
              ) : (
                <span className="text-[#9299a6]">
                  {activeHead?.name ?? 'Lotty'} · {totalTrustedSeconds.toFixed(1)}s trusted · solo motion only · 24-Bone Contract
                </span>
              )}
              {liveRapierSample && (
                <span
                  className={`text-[10px] ${
                    liveRapierSample.source === 'physics-offline'
                      ? 'text-[#f08080]'
                      : 'text-[#6ec382]'
                  }`}
                >
                  {liveRapierSample.source === 'physics-offline'
                    ? `PHYSICS OFFLINE — ${liveRapierSample.offlineError ?? 'WASM failed'}`
                    : `Rapier LIVE · skate ${liveRapierSample.footSkateMm?.toFixed(1) ?? '—'} mm · balance ${
                        liveRapierSample.balanceMarginMm !== null
                          ? `${liveRapierSample.balanceMarginMm >= 0 ? '+' : ''}${liveRapierSample.balanceMarginMm.toFixed(1)} mm`
                          : 'airborne'
                      } · floor y=${liveRapierSample.floorY.toFixed(1)} · ${liveRapierSample.gravityMps2} m/s²`}
                </span>
              )}
            </div>
          )}
        </main>

        {/* RIGHT SLIM BRAIN STRIP */}
        <aside className="w-56 lg:w-60 shrink-0 border-l border-white/6 px-4 py-4 overflow-y-auto space-y-5">
          {/* Verbatim Brain Purpose + Trusted totals (Amendment 21) */}
          <section className="space-y-1.5">
            <div className="text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              Brain
            </div>
            <p className="text-[10px] leading-snug text-[#aeb4c0]">
              {BRAIN_PURPOSE_LINE}
            </p>
            <div className="flex items-baseline gap-2 pt-0.5">
              <span className="font-mono-tabular text-2xl font-semibold text-[#eceef0]">
                {totalTrustedSeconds.toFixed(1)}s
              </span>
              <span className="text-xs text-[#707784]">trusted</span>
            </div>
            <div className="text-[11px] text-[#8d94a0]">
              {trustedEntries.length} clip{trustedEntries.length === 1 ? '' : 's'} · {quarantinedEntries.length} quarantined
            </div>
            <div className="font-mono-tabular text-[9px] text-[#7f8694] truncate">
              {brainMeta.loadedFrom === 'none'
                ? 'NEW BRAIN — no state loaded'
                : `${brainMeta.brainLabel} · ${totalTrustedSeconds.toFixed(1)}s`}
            </div>
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => void handleExportBrain()}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-[#cfd4dc] hover:bg-white/[0.12] cursor-pointer"
              >
                <Download className="h-3 w-3" />
                Export Brain
              </button>
              <button
                type="button"
                onClick={() => brainInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#e09f3e]/40 bg-[#e09f3e]/12 px-2 py-1 text-[10px] font-medium text-[#f3cb89] hover:bg-[#e09f3e]/22 cursor-pointer"
              >
                <Upload className="h-3 w-3" />
                Import
              </button>
            </div>
            {brainImportError && (
              <div className="rounded border border-[#d46262]/40 bg-[#2e1212]/70 px-2 py-1 text-[10px] text-[#ffb0b0] leading-snug">
                {brainImportError}
              </div>
            )}
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono-tabular text-[9px] text-[#707784]">
                {rapierOfflineBlocked ? 'Rapier: BLOCKED' : 'Rapier: LIVE'}
              </span>
              <button
                type="button"
                onClick={() => setRapierOfflineTestBlock(!rapierOfflineBlocked)}
                className={`rounded px-1.5 py-0.5 text-[9px] font-medium cursor-pointer ${
                  rapierOfflineBlocked
                    ? 'bg-[#d46262]/25 text-[#ffb0b0] border border-[#d46262]/50'
                    : 'bg-white/[0.05] text-[#989fab] hover:bg-white/[0.1]'
                }`}
              >
                {rapierOfflineBlocked ? 'Restore WASM' : 'Offline Proof'}
              </button>
            </div>
          </section>

          {/* DarkoNet status line (Amendment 18 Part 3) */}
          <section className="space-y-1 border-t border-white/6 pt-4">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>DarkoNet</span>
              <span className="font-mono-tabular text-[#e09f3e]">{darkoNetState.activeVersion}</span>
            </div>
            <div className="font-mono-tabular text-[11px] text-[#cfd4dc] leading-snug">
              {isTraining
                ? `TRAINING — ${trainingProgressText ?? 'running…'}`
                : darkoNetState.lastTrainingLine}
            </div>
            {darkoNetState.bestHeldOutScore !== null && (
              <div className="font-mono-tabular text-[10px] text-[#7f8694]">
                held-out {darkoNetState.bestHeldOutScore.toFixed(2)}° · next retrain at {(darkoNetState.lastTrainedTrustedSec + 60).toFixed(0)}s
              </div>
            )}
            {darkoNetState.regressions.some((r) => r.worsened) && (
              <div className="text-[10px] text-[#f08080]">
                {darkoNetState.regressions.filter((r) => r.worsened).length} older clip regression(s) flagged
              </div>
            )}
          </section>

          {/* Cast Rig Check verdict (Amendment 17 Part 4) */}
          <section className="space-y-1 border-t border-white/6 pt-4">
            <div className="text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              Rig Check
            </div>
            {!activeRigCheck || activeRigCheck.status === 'not-loaded' ? (
              <div className="text-[11px] text-[#7f8694]">Waiting for cast model…</div>
            ) : activeRigCheck.status === 'ok' ? (
              <>
                <div className="font-mono-tabular text-xs font-semibold text-[#6ec382]">
                  RIG OK · {activeRigCheck.matchedContractBones}/{activeRigCheck.contractTotal}
                </div>
                <div className="font-mono-tabular text-[10px] text-[#8d94a0]">
                  L {activeRigCheck.measuredHandLM.toFixed(2)}m · R {activeRigCheck.measuredHandRM.toFixed(2)}m · F {activeRigCheck.measuredFootLM.toFixed(2)}m
                </div>
              </>
            ) : (
              <>
                <div className="font-mono-tabular text-xs font-semibold text-[#f08080]">
                  RIG FAIL · {activeRigCheck.matchedContractBones}/{activeRigCheck.contractTotal}
                </div>
                <div className="text-[10px] text-[#e6a4a4] leading-snug">
                  {activeRigCheck.summary}
                </div>
              </>
            )}
          </section>

          {/* Amendment 34 — Anatomy Gate per clip & library summary (never substitutes for Preservation) */}
          <section className="space-y-1 border-t border-white/6 pt-4">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>Anatomy</span>
              <span className="font-mono-tabular text-[#8d94a0]">
                {anatomySummary.clean} clean · {anatomySummary.failed} fail
              </span>
            </div>
            {(() => {
              const activeClipId = currentSample?.segment?.bodyEntry?.id ?? entries[0]?.id ?? null;
              const activeRep = activeClipId ? anatomyReports[activeClipId] : null;
              if (!activeRep) {
                return <div className="text-[11px] text-[#7f8694]">No clips checked yet</div>;
              }
              return (
                <>
                  <div
                    className={`font-mono-tabular text-[11px] font-semibold leading-snug ${
                      activeRep.status === 'CLEAN' ? 'text-[#6ec382]' : 'text-[#f08080]'
                    }`}
                  >
                    {formatAnatomyGateLine(activeRep)}
                  </div>
                  <div className="font-mono-tabular text-[9px] text-[#7f8694] truncate">
                    {activeRep.status === 'CLEAN'
                      ? `${currentSample?.segment?.bodyEntry?.name ?? entries[0]?.name}`
                      : `${activeRep.flaggedFrameCount}/${activeRep.checkedFrames}f flagged · ${anatomySummary.totalViolations} total`}
                  </div>
                </>
              );
            })()}
          </section>

          {/* Amendment 23 + 28 — Dual POSE-SPACE / 3-angle RENDER-SPACE containment per cast member */}
          <section className="space-y-2 border-t border-white/6 pt-4">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>Containment</span>
              <span className="font-mono-tabular text-[#989fab]">{activeHead?.name?.split(' ')[0]}</span>
            </div>
            {(() => {
              const cv = activeHead ? containmentVerdicts[activeHead.id] : undefined;
              const poseOk = cv?.poseSpaceOk ?? null;
              const angles = cv?.angles;
              const allContained = Boolean(
                cv?.contained &&
                  angles?.front.ok &&
                  angles?.profile.ok &&
                  angles?.threeQuarter.ok
              );
              const renderState: 'untested' | 'pass' | 'fail' =
                !cv || !angles ? 'untested' : allContained ? 'pass' : 'fail';
              const aMark = (ok?: boolean) => (ok === undefined ? '·' : ok ? '✓' : '✗');
              const aCls = (ok?: boolean) =>
                ok === undefined ? 'text-[#5e6572]' : ok ? 'text-[#6ec382]' : 'text-[#f08080]';
              return (
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono-tabular text-[10px]">
                    <span className="text-[#8d94a0]">POSE-SPACE</span>
                    <span className={poseOk === null ? 'text-[#5e6572]' : poseOk ? 'text-[#6ec382]' : 'text-[#f08080]'}>
                      {poseOk === null ? 'untested' : poseOk ? '✓ pass' : `✗ ${cv?.poseEscapedCount} out`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-tabular text-[10px]">
                    <span className="text-[#8d94a0]">RENDER-SPACE</span>
                    <span
                      className={
                        renderState === 'untested'
                          ? 'text-[#5e6572]'
                          : renderState === 'pass'
                            ? 'text-[#6ec382]'
                            : 'text-[#f08080]'
                      }
                    >
                      {renderState === 'untested'
                        ? 're-check needed'
                        : renderState === 'pass'
                          ? '✓ contained'
                          : '✗ FAIL'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-tabular text-[9px] pt-0.5 text-[#8d94a0]">
                    <span className={aCls(angles?.front.ok)}>FRONT {aMark(angles?.front.ok)}</span>
                    <span className="text-[#454b56]">·</span>
                    <span className={aCls(angles?.profile.ok)}>PROFILE {aMark(angles?.profile.ok)}</span>
                    <span className="text-[#454b56]">·</span>
                    <span className={aCls(angles?.threeQuarter.ok)}>3/4 {aMark(angles?.threeQuarter.ok)}</span>
                  </div>
                  {cv?.incisorBehindLipMm != null && (
                    <div className="font-mono-tabular text-[9px] text-[#7a8291]">
                      incisors {cv.incisorBehindLipMm.toFixed(1)} mm behind lip
                      {cv.seatSource === 'profile-fallback' ? ' (fallback seat)' : ''}
                    </div>
                  )}
                  {cv && renderState === 'fail' && (
                    <div className="text-[10px] text-[#e6a4a4] leading-snug">
                      {cv.worstReason} · jaw {cv.worstJawDeg.toFixed(1)}°
                    </div>
                  )}
                  {cv?.faultInjected && (
                    <div className="text-[10px] text-[#f3cb89]">+10mm fault test active</div>
                  )}
                </div>
              );
            })()}
            {/* All 6 cast members listed individually — never propagate one cast member's proof */}
            <div className="pt-1 flex flex-wrap gap-x-2 gap-y-0.5 font-mono-tabular text-[9px]">
              {CAST_ORAL_IDS.map((cid) => {
                const cv = containmentVerdicts[cid];
                const hasAngles = Boolean(cv?.angles);
                const ok = Boolean(
                  cv?.contained &&
                    cv?.angles?.front.ok &&
                    cv?.angles?.profile.ok &&
                    cv?.angles?.threeQuarter.ok
                );
                const label = cid === 'bank-teller' ? 'Teller' : cid[0].toUpperCase() + cid.slice(1);
                return (
                  <span
                    key={cid}
                    className={!cv || !hasAngles ? 'text-[#5e6572]' : ok ? 'text-[#6ec382]' : 'text-[#f08080]'}
                  >
                    {label} {!cv || !hasAngles ? '·' : ok ? '✓' : '✗'}
                  </span>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setFaultTestActive((v) => !v)}
              className={`w-full rounded px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                faultTestActive
                  ? 'bg-[#d46262]/25 text-[#ffb0b0] border border-[#d46262]/50'
                  : 'bg-white/[0.05] text-[#989fab] hover:bg-white/[0.1]'
              }`}
            >
              {faultTestActive ? 'Clear +10mm Fault Test' : 'Test +10mm Mount Fault'}
            </button>
          </section>

          {/* Weakest category target */}
          <section className="space-y-2 border-t border-white/6 pt-4">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>Next Hunt</span>
              <span className="text-[#e09f3e]">{weakestCategory.shortLabel}</span>
            </div>
            <div className="space-y-1">
              {coverage.map((c) => {
                const maxSec = Math.max(10, ...coverage.map((x) => x.trustedSeconds));
                const pct = Math.min(100, (c.trustedSeconds / maxSec) * 100);
                const def = getBehaviorCategory(c.categoryId);
                return (
                  <div key={c.categoryId} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] text-[#989fab]">
                      <span className="truncate">{def.shortLabel}</span>
                      <span className="font-mono-tabular">{c.trustedSeconds.toFixed(0)}s</span>
                    </div>
                    <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: def.accentHex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* BOTTOM SLIM TIMELINE SCRUBBER */}
      <footer className="shrink-0 h-12 px-5 border-t border-white/6 bg-[#111214] flex items-center gap-4">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          disabled={strungReel.totalFrames <= 0 || scanActive}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-[#eceef0] hover:bg-white/[0.15] disabled:opacity-40 cursor-pointer shrink-0"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
        </button>

        <span className="font-mono-tabular text-[11px] text-[#a1a7b3] w-20 shrink-0">
          {formatClock(playheadFrame)} / {formatClock(strungReel.totalFrames)}
        </span>

        <input
          type="range"
          min={0}
          max={Math.max(1, strungReel.totalFrames - 1)}
          value={Math.min(playheadFrame, Math.max(0, strungReel.totalFrames - 1))}
          disabled={strungReel.totalFrames <= 0 || scanActive}
          onChange={(e) => setPlayheadFrame(Number(e.target.value))}
          className="flex-1 accent-[#e09f3e] cursor-pointer disabled:opacity-40"
        />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSkeleton((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
              showSkeleton
                ? 'bg-[#6ec382]/20 text-[#9be8ac]'
                : 'text-[#8c93a0] hover:bg-white/[0.06] hover:text-[#eceef0]'
            }`}
          >
            <Bone className="h-3 w-3" />
            Skeleton
          </button>
          <button
            type="button"
            onClick={() => setXrayViewMode((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
              xrayViewMode
                ? 'bg-[#5ea3d9]/20 text-[#9ed0f5]'
                : 'text-[#8c93a0] hover:bg-white/[0.06] hover:text-[#eceef0]'
            }`}
          >
            <Eye className="h-3 w-3" />
            {xrayViewMode ? 'Exit X-Ray' : 'X-Ray Check'}
          </button>
          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#8c93a0] hover:bg-white/[0.06] hover:text-[#eceef0] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </footer>

      {/* TEACH SLIDE-OVER DRAWER (Amendment 17 Part 3 + Amendment 18 Part 1/2) */}
      {teachOpen && (
        <div className="fixed inset-y-0 right-0 z-40 w-80 max-w-[92vw] border-l border-white/10 bg-[#15171b] shadow-2xl flex flex-col">
          <div className="h-14 px-5 border-b border-white/8 flex items-center justify-between">
            <span className="font-display text-sm font-semibold tracking-wide text-[#eceef0]">
              Teach Kumsenye
            </span>
            <button
              type="button"
              onClick={() => setTeachOpen(false)}
              className="rounded p-1 text-[#8d94a0] hover:bg-white/[0.08] hover:text-[#eceef0] cursor-pointer"
              aria-label="Close TEACH drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* 1. Drop local video (auto-starts capture immediately) */}
            <section className="space-y-2">
              <div className="text-[11px] font-medium text-[#cfd4dc]">Drop or pick a video</div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-4 py-5 flex flex-col items-center gap-1.5 text-xs text-[#b5bbc6] hover:border-[#e09f3e]/60 hover:bg-[#e09f3e]/6 transition-colors cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#e09f3e]" />
                <span>Select MP4 / WebM / MOV</span>
                <span className="text-[10px] text-[#707784]">Capture starts immediately</span>
              </button>
            </section>

            {/* 2. Paste Archive.org ID/link or direct MP4 URL */}
            <section className="space-y-2">
              <label className="block text-[11px] font-medium text-[#cfd4dc]">
                Paste link or Archive.org ID
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSubmitLink();
                  }}
                  placeholder="Exercise1949 or https://..."
                  className="flex-1 min-w-0 rounded-md border border-white/12 bg-black/40 px-2.5 py-1.5 text-xs text-[#eceef0] placeholder-[#5e6572] focus:border-[#e09f3e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSubmitLink()}
                  disabled={!linkInput.trim() || isCapturing}
                  className="rounded-md bg-white/[0.1] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.18] disabled:opacity-40 cursor-pointer"
                >
                  Learn
                </button>
              </div>
            </section>

            {/* 3. Hunt for me (weakest category first, strict open-license filter) */}
            <section className="space-y-2 border-t border-white/8 pt-5">
              <div className="text-[11px] font-medium text-[#cfd4dc]">Automatic Hunt</div>
              <p className="text-[11px] text-[#7f8694] leading-relaxed">
                Searches open-license Archive.org footage targeting weakest category:{' '}
                <span className="text-[#e09f3e]">{weakestCategory.shortLabel}</span>.
              </p>
              <button
                type="button"
                onClick={() => void handleHuntForMe()}
                disabled={isCapturing || isChecking}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#e09f3e] px-3 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab159] disabled:opacity-40 cursor-pointer"
              >
                <Radar className="h-3.5 w-3.5" />
                Hunt for me
              </button>
              <label className="flex items-center justify-between pt-1 text-[11px] text-[#989fab] cursor-pointer">
                <span>Keep hunting while tab stays open</span>
                <input
                  type="checkbox"
                  checked={autoHuntEnabled}
                  onChange={(e) => setAutoHuntEnabled(e.target.checked)}
                  className="accent-[#e09f3e]"
                />
              </label>
            </section>

            {/* 4. Read-only Quarantine list (zero manual override button per Amendment 18 Part 2) */}
            <section className="space-y-2 border-t border-white/8 pt-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#cfd4dc]">Auto-Quarantined</span>
                <span className="font-mono-tabular text-[11px] text-[#f08080]">
                  {quarantinedEntries.length}
                </span>
              </div>
              {quarantinedEntries.length === 0 ? (
                <div className="text-[11px] text-[#6d7482]">No failed clips quarantined.</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {quarantinedEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded border border-[#d46262]/30 bg-[#2b1212]/45 px-2.5 py-1.5"
                    >
                      <div className="truncate text-[11px] font-medium text-[#f2b5b5]">
                        {entry.name}
                      </div>
                      <div className="text-[10px] text-[#c78f8f] leading-snug">
                        {verdicts[entry.id]?.reason}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Collapsible Blueprints & Info Deck Drawer (Amendments 19 & 27) */}
      <BlueprintsDrawer open={blueprintsOpen} onClose={() => setBlueprintsOpen(false)} />
    </div>
  );
}
