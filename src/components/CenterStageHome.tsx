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
  BRAIN_PURPOSE_LINE,
  computePreservationReport,
  formatEntryPreservationLine,
} from '../lib/preservationEngine';
import {
  evaluateClipPhysics,
  PERSON_ANCHOR_HEIGHT_M,
  SKELETON_MODEL_OF_RECORD,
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
  const aliveRef = useRef(true);
  const seenHuntIdsRef = useRef<Set<string>>(new Set());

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
    void reloadLibrary();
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
  }, [reloadLibrary]);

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

  // One large glanceable state word (Amendment 18 Part 5)
  const machineState = useMemo((): { word: MachineStateWord; reason: string } => {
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
      reason: trustedEntries.length > 0 ? 'Paused · press Play or TEACH' : 'Drop a video or press TEACH to start learning',
    };
  }, [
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

        const converted = convertFramesWithBendRule(sourceFrames, rest, grade.framing);
        const pelvis = computeFusedPelvisPath(sourceFrames, rest, grade.framing);
        const rawFrames = converted.frames.map((f, idx) => ({
          t: f.t,
          body: f.body,
          ...(pelvis.pelvisPositions[idx] ? { __pelvisT: pelvis.pelvisPositions[idx] } : {}),
        }));

        // Amendment 27: Root-only foot-contact stabilization + COM balance & Hard Law guard
        const physics = evaluateClipPhysics({
          rigFrames: rawFrames,
          pelvisPath: pelvis.pelvisPositions,
          category: opts.category,
          heightM: PERSON_ANCHOR_HEIGHT_M,
        });
        const frames = rawFrames.map((f, idx) => ({
          ...f,
          ...(physics.correctedPelvisPath[idx] ? { __pelvisT: physics.correctedPelvisPath[idx] } : {}),
        }));

        const preservation = computePreservationReport({
          rigFrames: frames,
          sourceFrames,
          movementErrorSw: null,
          breathSynced: true,
          category: opts.category,
          castHeightM: PERSON_ANCHOR_HEIGHT_M,
        });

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
          preservation,
          bestScore: null,
          status:
            pelvis.pelvisPathBroken || !converted.bendCheck.passed || !physics.overrideGuard.passed
              ? 'reference-only'
              : 'learned',
          learnedReason: pelvis.pelvisPathBroken
            ? 'Pelvis travel below full-body gate'
            : !converted.bendCheck.passed
              ? 'Bend-rule self-check failed'
              : !physics.overrideGuard.passed
                ? physics.overrideGuard.reason
                : `Auto-learned (${grade.detectionPct.toFixed(1)}% det, ${durationSec.toFixed(1)}s, skate ${physics.footSkateBeforeMm}→${physics.footSkateAfterMm}mm)`,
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

  // Amendment 26 (HOME IS THE STRING): if app opens with zero trusted clips and cast+idle are ready,
  // automatically begin capturing from Archive.org so the dashboard is never stagnant or fake.
  useEffect(() => {
    if (
      !entriesLoaded ||
      autoStartedEmptyRef.current ||
      userPausedAuto ||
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
    trustedEntries.length,
    activeVsplat,
    sharedIdle,
    isCapturing,
    isChecking,
    handleHuntForMe,
  ]);

  const handleStageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setStageDragOver(false);
    const files = Array.from(e.dataTransfer.files);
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
                      <span className="font-mono-tabular text-[11px] text-[#707784] shrink-0">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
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
                  const mark = !cv ? '·' : cv.renderSpaceOk ? '✓' : '✗';
                  const markCls = !cv
                    ? 'text-[#5e6572]'
                    : cv.renderSpaceOk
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
                      !containmentVerdicts[activeHead.id].renderSpaceOk &&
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

          {/* Amendment 23 — Dual POSE-SPACE / RENDER-SPACE containment per cast member */}
          <section className="space-y-2 border-t border-white/6 pt-4">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>Containment</span>
              <span className="font-mono-tabular text-[#989fab]">{activeHead?.name?.split(' ')[0]}</span>
            </div>
            {(() => {
              const cv = activeHead ? containmentVerdicts[activeHead.id] : undefined;
              const poseOk = cv?.poseSpaceOk ?? null;
              const renderOk = cv?.renderSpaceOk ?? null;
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
                    <span className={renderOk === null ? 'text-[#5e6572]' : renderOk ? 'text-[#6ec382]' : 'text-[#f08080]'}>
                      {renderOk === null ? 'untested' : renderOk ? '✓ contained' : '✗ FAIL'}
                    </span>
                  </div>
                  {cv && !cv.renderSpaceOk && (
                    <div className="text-[10px] text-[#e6a4a4] leading-snug">
                      {cv.worstReason} · jaw {cv.worstJawDeg.toFixed(1)}°, yaw {cv.worstHeadYawDeg}°
                    </div>
                  )}
                  {cv?.faultInjected && (
                    <div className="text-[10px] text-[#f3cb89]">+10mm fault test active</div>
                  )}
                </div>
              );
            })()}
            {/* All 6 cast members listed individually */}
            <div className="pt-1 flex flex-wrap gap-x-2 gap-y-0.5 font-mono-tabular text-[9px]">
              {CAST_ORAL_IDS.map((cid) => {
                const cv = containmentVerdicts[cid];
                const label = cid === 'bank-teller' ? 'Teller' : cid[0].toUpperCase() + cid.slice(1);
                return (
                  <span
                    key={cid}
                    className={!cv ? 'text-[#5e6572]' : cv.renderSpaceOk ? 'text-[#6ec382]' : 'text-[#f08080]'}
                  >
                    {label} {!cv ? '·' : cv.renderSpaceOk ? '✓' : '✗'}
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
