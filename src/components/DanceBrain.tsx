import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { BEHAVIOR_CATEGORIES, getBehaviorCategory } from '../data/behaviorCategories';
import {
  ArchiveHttpError,
  DEFAULT_CRAWL_KEYWORDS,
  downloadArchiveMp4Single,
  formatBytes,
  formatDuration,
  pickSmallestAdequateMp4,
  searchInternetArchive,
} from '../lib/archiveClient';
import { convertFramesWithBendRule } from '../lib/bendSolver';
import {
  appendTrainingLog,
  clearWorkingSegment,
  deleteDanceEntry,
  deleteSequenceEntry,
  exportLibraryBundle,
  listSavedDances,
  listSavedSequences,
  listTrainingLogs,
  loadWorkingSegment,
  saveDanceEntry,
  saveSequenceEntry,
  saveWorkingSegment,
} from '../lib/danceBrainStore';
import {
  applyGainsToMocapRig,
  buildCleanDanceName,
  buildDefaultGains,
  collectPresentBones,
  compareSourceAndRenderTracks,
  computeFusedPelvisPath,
  computeNextGains,
  gradeSourceTrack,
  MIN_FULL_BODY_PELVIS_TRAVEL_M,
  MIN_TRACK_DETECTION_PCT,
} from '../lib/danceCompare';
import {
  createPoseTracker,
  drawPoseFramingOverlay,
  type MediaPipePoseTracker,
  type PoseLandmarkLike,
  type RigRestSnapshot,
} from '../lib/poseTracker';
import {
  SeedKeepAliveManager,
  yieldToEventLoop,
  type KeepAliveStatus,
} from '../lib/seedKeepAlive';
import type { BinaryAsset } from '../lib/stageAssetStore';
import type {
  ActionSequenceEntry,
  ArchiveSearchResult,
  BehaviorCategoryId,
  CompareReport,
  KumsenyeMocapRigFile,
  SavedDanceEntry,
  SeedLogEntry,
  SeedStage,
  SourceTrackFrame,
  StationKey,
  StationStatus,
  TrackGrade,
  TrainingRoundLog,
  WorkingSegmentMeta,
} from '../types/danceBrain';
import {
  KUMSENYE_FPS,
  type BodyBoneName,
  type CastHead,
  type FaceFrame,
} from '../types/kumsenye';
import { BehaviorDatabasePanel } from './BehaviorDatabasePanel';
import { SeedRunPanel } from './SeedRunPanel';
import { VSplatStage, type VSplatStageApi } from './VSplatStage';

interface DanceBrainProps {
  cast: CastHead[];
  vsplatFiles: Record<string, BinaryAsset>;
  idleFile: BinaryAsset | null;
  onIngestStageFiles: (files: File[]) => Promise<void>;
  onSendDanceToTimeline: (rig: KumsenyeMocapRigFile, score: number | null) => void;
  onNotify: (msg: string) => void;
}

const NEUTRAL_FACE: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };

const STATION_META: { key: StationKey; num: string; label: string }[] = [
  { key: 'crawl', num: '01', label: 'Crawl' },
  { key: 'grab', num: '02', label: 'Grab' },
  { key: 'track', num: '03', label: 'Track' },
  { key: 'convert', num: '04', label: 'Convert' },
  { key: 'render', num: '05', label: 'Perform + Render' },
  { key: 'compare', num: '06', label: 'Compare + Train' },
];

function downloadJsonFile(payload: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dance';
}

function statusDotClass(status: StationStatus): string {
  switch (status) {
    case 'done':
      return 'bg-[#6ec382]';
    case 'working':
      return 'bg-[#e09f3e] animate-pulse';
    case 'rejected':
    case 'error':
      return 'bg-[#d46262]';
    default:
      return 'bg-white/20';
  }
}

export function DanceBrain({
  cast,
  vsplatFiles,
  idleFile,
  onIngestStageFiles,
  onSendDanceToTimeline,
  onNotify,
}: DanceBrainProps) {
  const vsplatCast = useMemo(() => cast.filter((c) => c.kind === 'vsplat'), [cast]);
  const [activeCastId, setActiveCastId] = useState<string>(
    vsplatCast.find((c) => c.id === 'sevan')?.id ?? vsplatCast[0]?.id ?? 'lotty'
  );
  const activeHead = useMemo(
    () => vsplatCast.find((c) => c.id === activeCastId) ?? vsplatCast[0],
    [vsplatCast, activeCastId]
  );

  // Station navigation
  const [activeStation, setActiveStation] = useState<StationKey>('crawl');

  // Station 1: Crawl
  const [keywords, setKeywords] = useState(DEFAULT_CRAWL_KEYWORDS);
  const [crawlLoading, setCrawlLoading] = useState(false);
  const [crawlError, setCrawlError] = useState<string | null>(null);
  const [crawlResults, setCrawlResults] = useState<ArchiveSearchResult[]>([]);

  // Station 2: Grab (single-download mutex, working segment slot only)
  const [grabbingId, setGrabbingId] = useState<string | null>(null);
  const [grabProgress, setGrabProgress] = useState<{ loaded: number; total: number; file: string } | null>(null);
  const [grabError, setGrabError] = useState<string | null>(null);
  const [segmentMeta, setSegmentMeta] = useState<WorkingSegmentMeta | null>(null);
  const [segmentUrl, setSegmentUrl] = useState<string | null>(null);
  const [segmentStartSec, setSegmentStartSec] = useState(0);
  const [segmentLengthSec, setSegmentLengthSec] = useState(20);
  const grabAbortRef = useRef<AbortController | null>(null);
  const segmentVideoRef = useRef<HTMLVideoElement | null>(null);
  const segmentOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);

  // Station 3: Track
  const [tracking, setTracking] = useState(false);
  const [trackProgress, setTrackProgress] = useState<{ cur: number; total: number } | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [sourceFrames, setSourceFrames] = useState<SourceTrackFrame[]>([]);
  const [trackGrade, setTrackGrade] = useState<TrackGrade | null>(null);
  const trackCancelRef = useRef(false);

  // Station 4: Convert
  const [baseRig, setBaseRig] = useState<KumsenyeMocapRigFile | null>(null);
  const [activeRig, setActiveRig] = useState<KumsenyeMocapRigFile | null>(null);
  const [activeGains, setActiveGains] = useState<Partial<Record<BodyBoneName, number>>>({});
  const [convertError, setConvertError] = useState<string | null>(null);

  // Station 5: Perform + Render
  const [stageResetSignal, setStageResetSignal] = useState(0);
  const [stageLoaded, setStageLoaded] = useState(false);
  const [isPlayingDance, setIsPlayingDance] = useState(false);
  const [playFrameIdx, setPlayFrameIdx] = useState(0);
  const [renderingFrames, setRenderingFrames] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{ cur: number; total: number } | null>(null);
  const [renderThumbUrls, setRenderThumbUrls] = useState<{ frame: number; url: string }[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const capturedCanvasesRef = useRef<HTMLCanvasElement[]>([]);
  const stageApiRef = useRef<VSplatStageApi | null>(null);
  const rigRestRef = useRef<RigRestSnapshot | null>(null);
  const vsplatInputRef = useRef<HTMLInputElement | null>(null);
  const idleInputRef = useRef<HTMLInputElement | null>(null);

  // Station 6: Compare + Train
  const [comparing, setComparing] = useState(false);
  const [compareProgress, setCompareProgress] = useState<{ cur: number; total: number } | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareReport, setCompareReport] = useState<CompareReport | null>(null);
  const [bestScore, setBestScore] = useState<number | null>(null);
  const [bestGains, setBestGains] = useState<Partial<Record<BodyBoneName, number>>>({});
  const [activeDanceId, setActiveDanceId] = useState<string | null>(null);
  const [activeRounds, setActiveRounds] = useState<TrainingRoundLog[]>([]);
  const [learnedStatus, setLearnedStatus] = useState<'draft' | 'scored' | 'learned'>('draft');
  const [learnedReason, setLearnedReason] = useState<string | null>(null);
  const [trainingBusy, setTrainingBusy] = useState(false);

  // Library + categories + sequences + logs (persisted rigs/scores/logs only — NO video library)
  const [activeCategory, setActiveCategory] = useState<BehaviorCategoryId>('dance');
  const [categoryFilter, setCategoryFilter] = useState<BehaviorCategoryId | 'all'>('all');
  const [library, setLibrary] = useState<SavedDanceEntry[]>([]);
  const [sequences, setSequences] = useState<ActionSequenceEntry[]>([]);
  const [allLogs, setAllLogs] = useState<TrainingRoundLog[]>([]);
  const poseTrackerRef = useRef<MediaPipePoseTracker | null>(null);

  // Autonomous Seed runner + background keep-alive
  const [seedCap, setSeedCap] = useState(10);
  const [seedRunning, setSeedRunning] = useState(false);
  const [seedStopping, setSeedStopping] = useState(false);
  const [seedCategory, setSeedCategory] = useState<BehaviorCategoryId | null>(null);
  const [seedItemTitle, setSeedItemTitle] = useState<string | null>(null);
  const [seedItemId, setSeedItemId] = useState<string | null>(null);
  const [seedStage, setSeedStage] = useState<SeedStage>('idle');
  const [seedStatusDetail, setSeedStatusDetail] = useState<string | null>(null);
  const [seedAttempted, setSeedAttempted] = useState(0);
  const [seedLogs, setSeedLogs] = useState<SeedLogEntry[]>([]);
  const [seedRunSummary, setSeedRunSummary] = useState<string | null>(null);
  const [keepAliveStatus, setKeepAliveStatus] = useState<KeepAliveStatus>({
    wakeLockActive: false,
    audioActive: false,
    wakeLockDenied: false,
    wakeLockUnsupported: false,
    warning: null,
  });
  const seedStopRef = useRef(false);
  const keepAliveRef = useRef<SeedKeepAliveManager | null>(null);

  const ensurePoseTracker = useCallback(async (numPoses = 4): Promise<MediaPipePoseTracker> => {
    if (poseTrackerRef.current) return poseTrackerRef.current;
    const t = await createPoseTracker({ numPoses });
    poseTrackerRef.current = t;
    return t;
  }, []);

  // Load persisted library, sequences, logs, and any existing working segment on boot
  useEffect(() => {
    let alive = true;
    (async () => {
      const [dances, seqs, logs, seg] = await Promise.all([
        listSavedDances(),
        listSavedSequences(),
        listTrainingLogs(),
        loadWorkingSegment(),
      ]);
      if (!alive) return;
      setLibrary(dances);
      setSequences(seqs);
      setAllLogs(logs);
      if (seg) {
        setSegmentMeta(seg.meta);
        setSegmentStartSec(seg.meta.startSec);
        setSegmentLengthSec(seg.meta.lengthSec);
        setSegmentUrl(URL.createObjectURL(seg.blob));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Clean up blob URLs and tracker on unmount
  const segUrlRef = useRef<string | null>(null);
  segUrlRef.current = segmentUrl;
  useEffect(() => {
    return () => {
      seedStopRef.current = true;
      void keepAliveRef.current?.stop();
      grabAbortRef.current?.abort();
      if (segUrlRef.current) URL.revokeObjectURL(segUrlRef.current);
      poseTrackerRef.current?.close();
      poseTrackerRef.current = null;
    };
  }, []);

  // Live 24 fps stage playback clock for the active dance rig
  useEffect(() => {
    if (!isPlayingDance || !activeRig || activeRig.frames.length === 0) return;
    let rafId = 0;
    let lastMs = performance.now();
    let acc = 0;
    const stepMs = 1000 / KUMSENYE_FPS;
    const len = activeRig.frames.length;

    const tick = (now: number) => {
      acc += now - lastMs;
      lastMs = now;
      if (acc >= stepMs) {
        const steps = Math.floor(acc / stepMs);
        acc -= steps * stepMs;
        setPlayFrameIdx((prev) => (prev + steps) % len);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingDance, activeRig]);

  const currentStagePose = activeRig?.frames[playFrameIdx]?.body ?? null;
  const currentStagePelvisT = activeRig?.frames[playFrameIdx]?.__pelvisT ?? null;

  // Compute live status per station
  const stationStatuses = useMemo<Record<StationKey, StationStatus>>(() => {
    return {
      crawl: crawlLoading
        ? 'working'
        : crawlError
          ? 'error'
          : crawlResults.length > 0
            ? 'done'
            : 'idle',
      grab: grabbingId
        ? 'working'
        : grabError
          ? 'error'
          : segmentMeta
            ? 'done'
            : 'idle',
      track: tracking
        ? 'working'
        : trackError
          ? 'error'
          : trackGrade
            ? trackGrade.accepted
              ? 'done'
              : 'rejected'
            : 'idle',
      convert: convertError
        ? 'error'
        : activeRig?.source.pelvisPathBroken
          ? 'rejected'
          : activeRig
            ? 'done'
            : 'idle',
      render: renderingFrames
        ? 'working'
        : renderError
          ? 'error'
          : capturedCanvasesRef.current.length > 0
            ? 'done'
            : 'idle',
      compare:
        comparing || trainingBusy
          ? 'working'
          : compareError
            ? 'error'
            : compareReport?.status === 'render-untrackable'
              ? 'rejected'
              : compareReport?.status === 'ok'
                ? 'done'
                : 'idle',
    };
  }, [
    crawlLoading,
    crawlError,
    crawlResults.length,
    grabbingId,
    grabError,
    segmentMeta,
    tracking,
    trackError,
    trackGrade,
    convertError,
    activeRig,
    renderingFrames,
    renderError,
    renderThumbUrls.length,
    comparing,
    trainingBusy,
    compareError,
    compareReport,
  ]);

  const stationBadges = useMemo<Record<StationKey, string>>(() => {
    const openCount = crawlResults.filter((r) => r.licenseClass === 'open').length;
    return {
      crawl: crawlResults.length > 0 ? `${openCount} open` : 'Search',
      grab: grabbingId
        ? 'Grabbing…'
        : segmentMeta
          ? `${segmentLengthSec}s seg`
          : 'No video',
      track: trackGrade
        ? trackGrade.accepted
          ? `${trackGrade.detectionPct.toFixed(0)}%`
          : `REJ ${trackGrade.detectionPct.toFixed(0)}%`
        : '—',
      convert: activeRig
        ? activeRig.source.pelvisPathBroken
          ? `BROKEN ${(activeRig.source.pelvisTravelMeters ?? 0).toFixed(2)}m`
          : activeRig.source.framing === 'full'
            ? `${(activeRig.source.pelvisTravelMeters ?? 0).toFixed(2)}m · ${activeRig.bones.length}b`
            : `WU · ${activeRig.bones.length}b`
        : '—',
      render:
        capturedCanvasesRef.current.length > 0
          ? `${capturedCanvasesRef.current.length}f`
          : stageLoaded
            ? 'Ready'
            : 'No splat',
      compare:
        compareReport?.status === 'render-untrackable'
          ? 'Untrackable'
          : bestScore !== null
            ? `${bestScore.toFixed(2)} SW${learnedStatus === 'learned' ? ' · Learned' : ''}`
            : '—',
    };
  }, [
    crawlResults,
    grabbingId,
    segmentMeta,
    segmentLengthSec,
    trackGrade,
    activeRig,
    stageLoaded,
    compareReport,
    bestScore,
    learnedStatus,
    renderThumbUrls.length,
  ]);

  // --- Station 1: Crawl ---
  const handleCrawl = async (e?: React.FormEvent, overrideKeywords?: string, overrideCategory?: BehaviorCategoryId) => {
    e?.preventDefault();
    const q = overrideKeywords ?? keywords;
    const cat = overrideCategory ?? activeCategory;
    setCrawlLoading(true);
    setCrawlError(null);
    try {
      const items = await searchInternetArchive(q, 30, undefined, cat);
      setCrawlResults(items);
      if (items.length === 0) {
        setCrawlError('No Internet Archive movies matched those keywords.');
      }
    } catch (err) {
      setCrawlError(
        err instanceof Error ? err.message : 'Internet Archive search failed. Check network access.'
      );
    } finally {
      setCrawlLoading(false);
    }
  };

  // --- Station 2: Grab (single-download mutex) ---
  const handleGrabArchiveItem = async (item: ArchiveSearchResult) => {
    if (item.licenseClass !== 'open') return;
    if (grabbingId) {
      onNotify('Wait for the current download to finish or cancel it first.');
      return;
    }

    setActiveStation('grab');
    setGrabError(null);
    setGrabbingId(item.identifier);
    setGrabProgress({ loaded: 0, total: 0, file: 'Looking up smallest .ia.mp4…' });
    const ac = new AbortController();
    grabAbortRef.current = ac;

    try {
      const choice = await pickSmallestAdequateMp4(item.identifier, ac.signal);
      setGrabProgress({ loaded: 0, total: choice.sizeBytes, file: choice.name });
      const blob = await downloadArchiveMp4Single(
        choice,
        (loaded, total) => setGrabProgress({ loaded, total, file: choice.name }),
        ac.signal
      );

      // Clear prior downstream tracks/renders cleanly for the new tape
      setSourceFrames([]);
      setTrackGrade(null);
      setBaseRig(null);
      setActiveRig(null);
      setCompareReport(null);
      setBestScore(null);
      setActiveRounds([]);
      setLearnedStatus('draft');
      setLearnedReason(null);
      capturedCanvasesRef.current = [];
      setRenderThumbUrls([]);

      if (segmentUrl) URL.revokeObjectURL(segmentUrl);
      const nextUrl = URL.createObjectURL(blob);
      const meta: WorkingSegmentMeta = {
        identifier: item.identifier,
        title: item.title,
        sourceUrl: item.archiveUrl,
        fileName: choice.name,
        fileSizeBytes: blob.size,
        durationSec: item.durationSec ?? 0,
        startSec: 0,
        lengthSec: 20,
        downloadedAt: Date.now(),
      };
      setSegmentStartSec(0);
      setSegmentLengthSec(20);
      setSegmentMeta(meta);
      setSegmentUrl(nextUrl);
      await saveWorkingSegment(meta, blob);
      onNotify(`Grabbed ${choice.name} (${formatBytes(blob.size)}) into working storage.`);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setGrabError('Download cancelled.');
      } else {
        setGrabError(
          `${err instanceof Error ? err.message : 'Download failed.'} Some Archive mirrors block direct browser downloads — you can also drop a local MP4 below.`
        );
      }
    } finally {
      grabAbortRef.current = null;
      setGrabbingId(null);
    }
  };

  const handleLoadLocalVideo = async (file: File) => {
    setGrabError(null);
    setSourceFrames([]);
    setTrackGrade(null);
    setBaseRig(null);
    setActiveRig(null);
    setCompareReport(null);
    setBestScore(null);
    setActiveRounds([]);
    setLearnedStatus('draft');
    setLearnedReason(null);
    capturedCanvasesRef.current = [];
    setRenderThumbUrls([]);

    if (segmentUrl) URL.revokeObjectURL(segmentUrl);
    const nextUrl = URL.createObjectURL(file);
    const meta: WorkingSegmentMeta = {
      identifier: `local-${toSlug(file.name)}`,
      title: file.name.replace(/\.[^.]+$/, ''),
      sourceUrl: 'local-upload',
      fileName: file.name,
      fileSizeBytes: file.size,
      durationSec: 0,
      startSec: 0,
      lengthSec: 20,
      downloadedAt: Date.now(),
      isLocalUpload: true,
    };
    setSegmentStartSec(0);
    setSegmentLengthSec(20);
    setSegmentMeta(meta);
    setSegmentUrl(nextUrl);
    await saveWorkingSegment(meta, file);
    setActiveStation('grab');
    onNotify(`Loaded working video ${file.name} (${formatBytes(file.size)}).`);
  };

  const handleClearSegment = async () => {
    grabAbortRef.current?.abort();
    if (segmentUrl) URL.revokeObjectURL(segmentUrl);
    setSegmentUrl(null);
    setSegmentMeta(null);
    setGrabProgress(null);
    setGrabError(null);
    setSourceFrames([]);
    setTrackGrade(null);
    setTrackError(null);
    await clearWorkingSegment();
    onNotify('Working video segment discarded from browser storage.');
  };

  // --- Station 3: Track at 24 fps with 80% rejection gate ---
  const handleRunTrack = async () => {
    const video = segmentVideoRef.current;
    if (!video || !segmentUrl || !segmentMeta) {
      setTrackError('Grab or load a video segment first.');
      return;
    }

    setActiveStation('track');
    setTrackError(null);
    setTracking(true);
    trackCancelRef.current = false;
    setSourceFrames([]);
    setTrackGrade(null);
    setBaseRig(null);
    setActiveRig(null);
    setCompareReport(null);
    setBestScore(null);
    setLearnedStatus('draft');
    setLearnedReason(null);
    capturedCanvasesRef.current = [];
    setRenderThumbUrls([]);

    try {
      if (video.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          const onMeta = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Could not decode video metadata.'));
          };
          const cleanup = () => {
            video.removeEventListener('loadedmetadata', onMeta);
            video.removeEventListener('error', onErr);
          };
          video.addEventListener('loadedmetadata', onMeta);
          video.addEventListener('error', onErr);
        });
      }

      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : segmentLengthSec;
      const safeStart = Math.max(0, Math.min(Math.max(0, dur - 0.5), segmentStartSec));
      const safeLen = Math.max(1, Math.min(dur - safeStart, segmentLengthSec, 60));
      const totalFrames = Math.max(2, Math.floor(safeLen * KUMSENYE_FPS));

      const updatedMeta = { ...segmentMeta, durationSec: dur, startSec: safeStart, lengthSec: safeLen };
      setSegmentMeta(updatedMeta);

      const tracker = await ensurePoseTracker(4);
      tracker.resetTargetLock();
      const baseTs = performance.now();
      const out: SourceTrackFrame[] = [];

      video.pause();
      for (let i = 0; i < totalFrames; i += 1) {
        if (trackCancelRef.current) break;
        const targetSec = safeStart + i / KUMSENYE_FPS;
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = Math.min(dur - 0.01, targetSec);
        });

        const pose = tracker.detectVideoFrame(video, baseTs + i * (1000 / KUMSENYE_FPS), null, false);
        const lms = pose.landmarks && pose.landmarks.length >= 33 ? pose.landmarks : null;
        const wlms = pose.worldLandmarks && pose.worldLandmarks.length >= 33 ? pose.worldLandmarks : null;
        let visMean = 0;
        if (lms) {
          for (const p of lms) visMean += p.visibility ?? 0;
          visMean /= lms.length;
        }

        out.push({
          frameIndex: i,
          timeSec: i / KUMSENYE_FPS,
          detected: Boolean(lms && wlms && pose.framing !== 'none'),
          peopleCount: pose.peopleCount ?? 0,
          framing: pose.framing,
          meanVisibility: visMean,
          legVisibility: pose.legVisibility,
          landmarks: lms,
          worldLandmarks: wlms,
        });

        // Draw live overlay preview
        const ov = segmentOverlayRef.current;
        if (ov && video.videoWidth > 0 && video.videoHeight > 0) {
          if (ov.width !== video.videoWidth || ov.height !== video.videoHeight) {
            ov.width = video.videoWidth;
            ov.height = video.videoHeight;
          }
          const ctx = ov.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, ov.width, ov.height);
            drawPoseFramingOverlay(ctx, ov.width, ov.height, pose, false);
          }
        }

        if (i % 4 === 0 || i === totalFrames - 1) {
          setTrackProgress({ cur: i + 1, total: totalFrames });
        }
      }

      if (trackCancelRef.current) {
        setTrackError('Tracking cancelled.');
        return;
      }

      const grade = gradeSourceTrack(out);
      setSourceFrames(out);
      setTrackGrade(grade);
      if (grade.accepted) {
        onNotify(`Track accepted: ${grade.detectionPct.toFixed(1)}% detected (${grade.framing}).`);
      } else {
        onNotify(grade.rejectReason ?? 'Track rejected below 80% detection.');
      }
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Pose Landmarker tracking failed.');
    } finally {
      setTracking(false);
      setTrackProgress(null);
    }
  };

  // --- Station 4: Convert landmarks -> kumsenye-mocap rig ---
  const handleConvert = () => {
    setConvertError(null);
    if (!trackGrade || !trackGrade.accepted || sourceFrames.length === 0 || !segmentMeta) {
      setConvertError('Only accepted tracks (≥ 80% detection) can be converted.');
      return;
    }
    const rest = rigRestRef.current;
    if (!rest) {
      setConvertError(
        'Attach a Pinoc .vsplat (e.g. Sevan) on the stage first so rotations are solved in its exact rest-pose space.'
      );
      return;
    }

    const isWaistUpSource = trackGrade.framing !== 'full';

    // THE BEND RULE: fixed bind-pose 1-axis hinges [0°,150°], separated ball swing+twist,
    // 10/15/20/25/30% spine distribution, and automatic axis-flip self-check before export.
    const bendRes = convertFramesWithBendRule(sourceFrames, rest, trackGrade.framing);

    // THE HIPS RULE: fuse IMAGE-landmark hip midpoint + torso-scale depth (5-frame smoothed)
    // into absolute pelvis positions (`__pelvisT` = bindPos + path - path[start]).
    const pelvisPath = computeFusedPelvisPath(sourceFrames, rest, trackGrade.framing);

    const frames = bendRes.frames.map((bf, idx) => {
      const body = { ...bf.body };
      if (isWaistUpSource) {
        delete body.pelvis;
        delete body.thigh_l;
        delete body.calf_l;
        delete body.foot_l;
        delete body.thigh_r;
        delete body.calf_r;
        delete body.foot_r;
      }
      const pT = !isWaistUpSource ? pelvisPath.pelvisPositions[idx] : undefined;
      return {
        t: bf.t,
        body,
        ...(pT ? { __pelvisT: pT } : {}),
      };
    });

    const bones = collectPresentBones(frames);
    const gains = buildDefaultGains(bones);
    const danceName = buildCleanDanceName(segmentMeta.title, segmentMeta.startSec, segmentMeta.lengthSec);

    const rig: KumsenyeMocapRigFile = {
      app: 'kumsenye-mocap',
      version: 1,
      fps: 24,
      name: danceName,
      source: {
        identifier: segmentMeta.identifier,
        title: segmentMeta.title,
        archiveUrl: segmentMeta.sourceUrl,
        segmentStartSec: segmentMeta.startSec,
        segmentLengthSec: segmentMeta.lengthSec,
        framing: trackGrade.framing,
        detectionPct: Math.round(trackGrade.detectionPct * 10) / 10,
        leadPerformerMode: trackGrade.maxPeopleSeen > 1,
        category: activeCategory,
        pelvisTravelMeters: pelvisPath.pelvisTravelMeters,
        peakPelvisDisplacementMeters: pelvisPath.peakDisplacementMeters,
        pelvisPathBroken: pelvisPath.pelvisPathBroken,
        bendCheck: bendRes.bendCheck,
      },
      bones,
      gains,
      frames,
    };

    setBaseRig(rig);
    setActiveRig(rig);
    setActiveGains(gains);
    setBestGains(gains);
    setBestScore(null);
    setCompareReport(null);
    setActiveRounds([]);
    setLearnedStatus('draft');
    setLearnedReason(null);
    setActiveDanceId(`dance-${Date.now().toString(36)}`);
    setPlayFrameIdx(0);
    if (pelvisPath.pelvisPathBroken) {
      setConvertError(
        `BROKEN CONVERSION: pelvis travel is ${pelvisPath.pelvisTravelMeters.toFixed(2)} m (< ${MIN_FULL_BODY_PELVIS_TRAVEL_M.toFixed(2)} m on full-body source) — no root momentum fused.`
      );
      onNotify(`Converted with warning: pelvis travel only ${pelvisPath.pelvisTravelMeters.toFixed(2)} m (< 0.10 m).`);
    } else {
      setActiveStation('render');
      const travelMsg =
        trackGrade.framing === 'full'
          ? ` · pelvis travel ${pelvisPath.pelvisTravelMeters.toFixed(2)} m`
          : ' · waist-up (legs omitted)';
      onNotify(`Converted "${danceName}" — ${bones.length} bones${travelMsg}.`);
    }
  };

  // --- Helper: synchronously render & capture every frame of a rig on the VSplat stage ---
  const renderRigFramesToCanvases = async (rig: KumsenyeMocapRigFile): Promise<HTMLCanvasElement[]> => {
    const api = stageApiRef.current;
    if (!api || !api.hasCharacter()) {
      throw new Error('No Pinoc .vsplat loaded on the stage yet. Attach Sevan (or any cast .vsplat) first.');
    }
    const { width, height } = api.getCanvasSize();
    const outW = Math.min(640, Math.max(320, width || 480));
    const outH = Math.round(outW * ((height || 480) / Math.max(1, width || 480)));
    const canvases: HTMLCanvasElement[] = [];
    const thumbs: { frame: number; url: string }[] = [];
    const total = rig.frames.length;
    const thumbStep = Math.max(1, Math.floor(total / 8));

    setIsPlayingDance(false);
    for (let i = 0; i < total; i += 1) {
      const c = document.createElement('canvas');
      c.width = outW;
      c.height = outH;
      const ok = api.captureFrameWithPose(
        rig.frames[i].body,
        null,
        c,
        rig.frames[i].__pelvisT ?? null
      );
      if (!ok) {
        throw new Error(`Stage frame capture failed at frame ${i}.`);
      }
      canvases.push(c);
      if (i % thumbStep === 0 || i === total - 1) {
        thumbs.push({ frame: i, url: c.toDataURL('image/jpeg', 0.65) });
      }
      if (i % 6 === 0 || i === total - 1) {
        setRenderProgress({ cur: i + 1, total });
        // Yield a tick so the progress bar stays responsive
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
      }
    }
    capturedCanvasesRef.current = canvases;
    setRenderThumbUrls(thumbs);
    return canvases;
  };

  // --- Helper: run the SAME Pose Landmarker over captured rendered frames & diff against source ---
  const compareCanvasesAgainstSource = async (
    canvases: HTMLCanvasElement[],
    framing: 'none' | 'waist-up' | 'full'
  ): Promise<CompareReport> => {
    const tracker = await ensurePoseTracker(4);
    tracker.resetTargetLock();
    const renderLms: (PoseLandmarkLike[] | null)[] = [];
    const baseTs = performance.now() + 1000;
    const total = canvases.length;

    for (let i = 0; i < total; i += 1) {
      const res = tracker.detectCanvasFrame(canvases[i], baseTs + i * (1000 / KUMSENYE_FPS));
      renderLms.push(res.landmarks);
      if (i % 6 === 0 || i === total - 1) {
        setCompareProgress({ cur: i + 1, total });
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
      }
    }
    return compareSourceAndRenderTracks(
      sourceFrames.map((f) => f.landmarks),
      renderLms,
      framing
    );
  };

  const persistDanceState = async (params: {
    id: string;
    rig: KumsenyeMocapRigFile;
    gains: Partial<Record<BodyBoneName, number>>;
    score: number | null;
    status: 'draft' | 'scored' | 'learned';
    reason: string | null;
    rounds: TrainingRoundLog[];
  }) => {
    const entry: SavedDanceEntry = {
      id: params.id,
      name: params.rig.name,
      sourceIdentifier: params.rig.source.identifier,
      sourceTitle: params.rig.source.title,
      archiveUrl: params.rig.source.archiveUrl,
      castId: activeCastId,
      category: params.rig.source.category ?? activeCategory,
      framing: params.rig.source.framing,
      detectionPct: params.rig.source.detectionPct,
      pelvisTravelMeters: params.rig.source.pelvisTravelMeters ?? 0,
      pelvisPathBroken: Boolean(params.rig.source.pelvisPathBroken),
      bendCheck: params.rig.source.bendCheck,
      bestScore: params.score,
      status: params.status,
      learnedReason: params.reason,
      gains: params.gains,
      rig: params.rig,
      rounds: params.rounds,
      createdAt: library.find((d) => d.id === params.id)?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await saveDanceEntry(entry);
    setLibrary(await listSavedDances());
  };

  // --- Station 5: Render & Capture 24 fps ---
  const handleRenderCapture = async () => {
    if (!activeRig) {
      setRenderError('Convert a track first.');
      return;
    }
    setRenderError(null);
    setRenderingFrames(true);
    setRenderProgress({ cur: 0, total: activeRig.frames.length });
    try {
      const canvases = await renderRigFramesToCanvases(activeRig);
      onNotify(`Captured ${canvases.length} rendered frames at 24 fps from ${activeHead?.name ?? activeCastId}.`);
      setActiveStation('compare');
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Render capture failed.');
    } finally {
      setRenderingFrames(false);
      setRenderProgress(null);
    }
  };

  // --- Station 6: Compare Render vs Source ---
  const handleCompareOnly = async () => {
    if (!activeRig || sourceFrames.length === 0) {
      setCompareError('Need both a tracked source and a converted rig to compare.');
      return;
    }
    if (capturedCanvasesRef.current.length === 0) {
      setCompareError('Render and capture the stage frames first (Station 5).');
      return;
    }
    setCompareError(null);
    setComparing(true);
    setCompareProgress({ cur: 0, total: capturedCanvasesRef.current.length });
    try {
      const rep = await compareCanvasesAgainstSource(
        capturedCanvasesRef.current,
        activeRig.source.framing
      );
      setCompareReport(rep);
      if (rep.status === 'render-untrackable' || rep.overallError === null) {
        onNotify('Compare reported: render not trackable.');
        return;
      }
      const nextBest = bestScore === null ? rep.overallError : Math.min(bestScore, rep.overallError);
      setBestScore(nextBest);
      setBestGains(activeGains);
      setLearnedStatus('scored');
      setLearnedReason(null);
      const id = activeDanceId ?? `dance-${Date.now().toString(36)}`;
      setActiveDanceId(id);
      await persistDanceState({
        id,
        rig: activeRig,
        gains: activeGains,
        score: nextBest,
        status: 'scored',
        reason: null,
        rounds: activeRounds,
      });
      onNotify(`Baseline compare: ${rep.overallError.toFixed(3)} shoulder-widths.`);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Compare failed.');
    } finally {
      setComparing(false);
      setCompareProgress(null);
    }
  };

  // --- Station 6: ONE Correction Round (gain 0.5–2.0, re-render, re-compare, keep better) ---
  const handleRunCorrectionRound = async () => {
    if (!baseRig || !compareReport || compareReport.status !== 'ok' || compareReport.overallError === null) {
      setCompareError('Run a trackable baseline compare first.');
      return;
    }
    setCompareError(null);
    setTrainingBusy(true);
    const roundNum = activeRounds.length + 1;
    const scoreBefore = bestScore ?? compareReport.overallError;

    try {
      const candidateGains = computeNextGains(bestGains, baseRig.bones, compareReport, roundNum);
      const candidateRig = applyGainsToMocapRig(baseRig, candidateGains);

      setRenderingFrames(true);
      const canvases = await renderRigFramesToCanvases(candidateRig);
      setRenderingFrames(false);
      setRenderProgress(null);

      setComparing(true);
      const afterReport = await compareCanvasesAgainstSource(canvases, baseRig.source.framing);
      setComparing(false);
      setCompareProgress(null);

      if (afterReport.status === 'render-untrackable' || afterReport.overallError === null) {
        setCompareReport(afterReport);
        onNotify('Correction round aborted: render not trackable.');
        return;
      }

      const scoreAfter = afterReport.overallError;
      const delta = scoreAfter - scoreBefore;
      const improved = scoreAfter < scoreBefore - 0.0005;
      const isRegression = scoreAfter > scoreBefore + 0.0005;

      const logEntry: TrainingRoundLog = {
        round: roundNum,
        timestamp: Date.now(),
        danceName: baseRig.name,
        sourceTitle: baseRig.source.title,
        castId: activeCastId,
        scoreBefore,
        scoreAfter,
        delta,
        kept: improved,
        isRegression,
        note: improved
          ? `Improved ${(scoreBefore - scoreAfter).toFixed(3)} SW — kept new gains.`
          : isRegression
            ? `REGRESSION (+${(scoreAfter - scoreBefore).toFixed(3)} SW) — reverted to previous gains.`
            : `No improvement (${scoreAfter.toFixed(3)} SW vs ${scoreBefore.toFixed(3)} SW) — dance learned.`,
        gains: candidateGains,
        worstJoints: afterReport.worstJoints.map((j) => ({
          jointName: j.jointName,
          meanError: j.meanError,
        })),
      };

      const nextRounds = [...activeRounds, logEntry];
      setActiveRounds(nextRounds);
      await appendTrainingLog(logEntry);
      setAllLogs(await listTrainingLogs());

      const id = activeDanceId ?? `dance-${Date.now().toString(36)}`;
      setActiveDanceId(id);

      if (improved) {
        setActiveGains(candidateGains);
        setBestGains(candidateGains);
        setActiveRig(candidateRig);
        setBestScore(scoreAfter);
        setCompareReport(afterReport);
        setLearnedStatus('scored');
        setLearnedReason(null);
        await persistDanceState({
          id,
          rig: candidateRig,
          gains: candidateGains,
          score: scoreAfter,
          status: 'scored',
          reason: null,
          rounds: nextRounds,
        });
        onNotify(`Round ${roundNum}: ${scoreBefore.toFixed(3)} → ${scoreAfter.toFixed(3)} SW (kept).`);
      } else {
        // Keep the better previous gains & rig, mark Learned because score stopped improving
        const reason = isRegression
          ? `Learned at ${scoreBefore.toFixed(3)} SW — round ${roundNum} regressed to ${scoreAfter.toFixed(3)} SW, kept previous gains.`
          : `Learned at ${scoreBefore.toFixed(3)} SW — round ${roundNum} stopped improving (${scoreAfter.toFixed(3)} SW).`;
        setCompareReport(afterReport);
        setLearnedStatus('learned');
        setLearnedReason(reason);
        const keptRig = applyGainsToMocapRig(baseRig, bestGains);
        setActiveRig(keptRig);
        await persistDanceState({
          id,
          rig: keptRig,
          gains: bestGains,
          score: scoreBefore,
          status: 'learned',
          reason,
          rounds: nextRounds,
        });
        onNotify(reason);
      }
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Correction round failed.');
    } finally {
      setRenderingFrames(false);
      setComparing(false);
      setRenderProgress(null);
      setCompareProgress(null);
      setTrainingBusy(false);
    }
  };

  const handleLoadLibraryDance = (entry: SavedDanceEntry) => {
    setBaseRig(entry.rig);
    setActiveRig(entry.rig);
    setActiveGains(entry.gains);
    setBestGains(entry.gains);
    setBestScore(entry.bestScore);
    setActiveDanceId(entry.id);
    setActiveRounds(entry.rounds);
    setLearnedStatus(entry.status);
    setLearnedReason(entry.learnedReason);
    if (vsplatCast.some((c) => c.id === entry.castId)) setActiveCastId(entry.castId);
    setPlayFrameIdx(0);
    setIsPlayingDance(true);
    setActiveStation('render');
    onNotify(`Loaded "${entry.name}" (${entry.bestScore !== null ? `${entry.bestScore.toFixed(3)} SW` : 'unscored'}).`);
  };

  const handleDeleteLibraryDance = async (id: string) => {
    await deleteDanceEntry(id);
    setLibrary(await listSavedDances());
    if (activeDanceId === id) setActiveDanceId(null);
    onNotify('Removed dance rig from library.');
  };

  // --- Export entire Behavior Brain database (rigs, sequences, scores, logs — NO videos) ---
  const handleExportLibrary = async () => {
    const bundle = await exportLibraryBundle();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(bundle, `kumsenye-behavior-library-${stamp}.json`);
    onNotify(
      `Exported ${bundle.dances.length} rigs, ${bundle.sequences.length} sequences, and ${bundle.logs.length} log entries.`
    );
  };

  // --- Autonomous Seed the Library Runner ---
  const interruptibleWait = async (ms: number, label: string) => {
    const step = 250;
    let remaining = ms;
    while (remaining > 0 && !seedStopRef.current) {
      setSeedStatusDetail(`${label} (${Math.ceil(remaining / 1000)}s)`);
      await yieldToEventLoop(Math.min(step, remaining));
      remaining -= step;
    }
  };

  const trackBlobOffscreen = async (
    blob: Blob,
    startSec: number,
    lengthSec: number,
    tracker: MediaPipePoseTracker
  ): Promise<{ frames: SourceTrackFrame[]; durationSec: number; startSec: number; lengthSec: number }> => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          cleanup();
          reject(new Error('Timed out loading video metadata.'));
        }, 15_000);
        const onMeta = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('Browser could not decode this MP4 video.'));
        };
        const cleanup = () => {
          window.clearTimeout(timer);
          video.removeEventListener('loadedmetadata', onMeta);
          video.removeEventListener('error', onErr);
        };
        video.addEventListener('loadedmetadata', onMeta);
        video.addEventListener('error', onErr);
      });

      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : lengthSec;
      const safeStart = Math.max(0, Math.min(Math.max(0, dur - 0.5), startSec));
      const safeLen = Math.max(1, Math.min(dur - safeStart, lengthSec, 60));
      const totalFrames = Math.max(2, Math.floor(safeLen * KUMSENYE_FPS));
      const out: SourceTrackFrame[] = [];
      const baseTs = performance.now();
      tracker.resetTargetLock();

      for (let i = 0; i < totalFrames; i += 1) {
        const targetSec = safeStart + i / KUMSENYE_FPS;
        await new Promise<void>((resolve) => {
          const t = window.setTimeout(() => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          }, 2500);
          const onSeeked = () => {
            window.clearTimeout(t);
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = Math.min(dur - 0.01, targetSec);
        });

        const pose = tracker.detectVideoFrame(video, baseTs + i * (1000 / KUMSENYE_FPS), null, false);
        const lms = pose.landmarks && pose.landmarks.length >= 33 ? pose.landmarks : null;
        const wlms = pose.worldLandmarks && pose.worldLandmarks.length >= 33 ? pose.worldLandmarks : null;
        let visMean = 0;
        if (lms) {
          for (const p of lms) visMean += p.visibility ?? 0;
          visMean /= lms.length;
        }
        out.push({
          frameIndex: i,
          timeSec: i / KUMSENYE_FPS,
          detected: Boolean(lms && wlms && pose.framing !== 'none'),
          peopleCount: pose.peopleCount ?? 0,
          framing: pose.framing,
          meanVisibility: visMean,
          legVisibility: pose.legVisibility,
          landmarks: lms,
          worldLandmarks: wlms,
        });

        if (i % 6 === 0) {
          setSeedStatusDetail(`Tracking frame ${i + 1} / ${totalFrames} at 24 fps…`);
          await yieldToEventLoop(0);
        }
      }
      return { frames: out, durationSec: dur, startSec: safeStart, lengthSec: safeLen };
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  };

  const renderAndCompareForSeed = async (
    rig: KumsenyeMocapRigFile,
    srcFrames: SourceTrackFrame[],
    tracker: MediaPipePoseTracker,
    stageLabel: string
  ): Promise<CompareReport> => {
    const api = stageApiRef.current;
    if (!api || !api.hasCharacter()) {
      throw new Error('Stage character unloaded during seed run.');
    }
    const { width, height } = api.getCanvasSize();
    const outW = Math.min(480, Math.max(320, width || 480));
    const outH = Math.round(outW * ((height || 480) / Math.max(1, width || 480)));
    const total = rig.frames.length;
    const renderLms: (PoseLandmarkLike[] | null)[] = [];
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const baseTs = performance.now() + 2000;
    tracker.resetTargetLock();

    for (let i = 0; i < total; i += 1) {
      const ok = api.captureFrameWithPose(
        rig.frames[i].body,
        null,
        canvas,
        rig.frames[i].__pelvisT ?? null
      );
      if (!ok) {
        throw new Error(`Stage render failed at frame ${i}.`);
      }
      const res = tracker.detectCanvasFrame(canvas, baseTs + i * (1000 / KUMSENYE_FPS));
      renderLms.push(res.landmarks);
      if (i % 6 === 0) {
        setSeedStatusDetail(`${stageLabel} frame ${i + 1} / ${total}…`);
        await yieldToEventLoop(0);
      }
    }

    return compareSourceAndRenderTracks(
      srcFrames.map((f) => f.landmarks),
      renderLms,
      rig.source.framing
    );
  };

  const handleStopSeed = () => {
    seedStopRef.current = true;
    setSeedStopping(true);
    setSeedStage('stopping');
    setSeedStatusDetail('Stop requested — finishing current item cleanly…');
  };

  const handleStartSeed = async () => {
    if (seedRunning) return;
    const rest = rigRestRef.current;
    const api = stageApiRef.current;
    if (!stageLoaded || !rest || !api || !api.hasCharacter()) {
      onNotify('Attach a Pinoc .vsplat (e.g. Sevan) on the stage before starting a Seed run.');
      return;
    }

    const cap = Math.max(1, Math.min(50, seedCap));
    const segStart = 0;
    const segLength = 20;

    seedStopRef.current = false;
    setSeedRunning(true);
    setSeedStopping(false);
    setSeedRunSummary(null);
    setSeedAttempted(0);
    setSeedLogs([]);
    setSeedStatusDetail('Starting keep-alive and loading existing library index…');
    setSeedStage('crawl');

    const keepAlive = new SeedKeepAliveManager((st) => setKeepAliveStatus(st));
    keepAliveRef.current = keepAlive;
    await keepAlive.start();

    let attempted = 0;
    let seeded = 0;
    let rejected = 0;
    let failed = 0;
    const runLogs: SeedLogEntry[] = [];
    const seenThisRun = new Set<string>();

    const pushLog = (entry: Omit<SeedLogEntry, 'id' | 'timestamp'>) => {
      const full: SeedLogEntry = {
        ...entry,
        id: `seed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
      };
      runLogs.unshift(full);
      setSeedLogs([...runLogs]);
      if (entry.outcome === 'seeded') seeded += 1;
      else if (entry.outcome === 'rejected') rejected += 1;
      else failed += 1;
    };

    try {
      const existingDances = await listSavedDances();
      const existingKeys = new Set(
        existingDances.map(
          (d) =>
            `${d.sourceIdentifier}@${d.rig.source.segmentStartSec}+${d.rig.source.segmentLengthSec}`
        )
      );
      const tracker = await ensurePoseTracker(4);

      for (const cat of BEHAVIOR_CATEGORIES) {
        if (seedStopRef.current || attempted >= cap) break;
        setSeedCategory(cat.id);
        setSeedItemTitle(null);
        setSeedItemId(null);
        setSeedStage('crawl');
        setSeedStatusDetail(`Searching Internet Archive for ${cat.label}…`);

        let results: ArchiveSearchResult[] = [];
        try {
          results = await searchInternetArchive(cat.keywords, 20, undefined, cat.id);
        } catch (err) {
          const isThrottle = err instanceof ArchiveHttpError && err.isThrottle;
          const waitMs = isThrottle ? 15_000 : 6_000;
          setSeedStage('backoff');
          pushLog({
            category: cat.id,
            identifier: `query:${cat.id}`,
            title: `${cat.shortLabel} crawl`,
            segmentStartSec: segStart,
            segmentLengthSec: segLength,
            outcome: 'failed',
            reason: isThrottle
              ? `Archive throttled (${(err as ArchiveHttpError).status}) — backed off ${waitMs / 1000}s.`
              : `Crawl failed: ${err instanceof Error ? err.message : 'network error'}`,
          });
          await interruptibleWait(waitMs, isThrottle ? 'Archive throttled — backing off' : 'Archive error — pausing');
          continue;
        }

        for (const item of results) {
          if (seedStopRef.current || attempted >= cap) break;

          const dedupeKey = `${item.identifier}@${segStart}+${segLength}`;
          if (existingKeys.has(dedupeKey) || seenThisRun.has(dedupeKey)) {
            continue;
          }
          seenThisRun.add(dedupeKey);

          setSeedItemTitle(item.title);
          setSeedItemId(item.identifier);

          // Strict license gate before downloading anything
          setSeedStage('license');
          if (item.licenseClass !== 'open') {
            pushLog({
              category: cat.id,
              identifier: item.identifier,
              title: item.title,
              segmentStartSec: segStart,
              segmentLengthSec: segLength,
              outcome: 'rejected',
              reason: `Skipped: ${item.licenseNote}`,
            });
            await yieldToEventLoop(0);
            continue;
          }

          attempted += 1;
          setSeedAttempted(attempted);

          try {
            // 1. Grab smallest .ia.mp4 (one download at a time)
            setSeedStage('grab');
            setSeedStatusDetail('Looking up smallest .ia.mp4 derivative…');
            const choice = await pickSmallestAdequateMp4(item.identifier);
            const blob = await downloadArchiveMp4Single(choice, (loaded, total) => {
              const pct = total > 0 ? ` (${Math.round((loaded / total) * 100)}%)` : '';
              setSeedStatusDetail(`Downloading ${choice.name}: ${formatBytes(loaded)}${pct}`);
            });

            // 2. Track at 24 fps using offscreen video (lead performer mode)
            setSeedStage('track');
            const tracked = await trackBlobOffscreen(blob, segStart, segLength, tracker);
            const grade = gradeSourceTrack(tracked.frames);
            if (!grade.accepted) {
              pushLog({
                category: cat.id,
                identifier: item.identifier,
                title: item.title,
                segmentStartSec: tracked.startSec,
                segmentLengthSec: tracked.lengthSec,
                outcome: 'rejected',
                reason: grade.rejectReason ?? `Detection ${grade.detectionPct.toFixed(0)}% < 80% gate.`,
              });
              await interruptibleWait(2_500, 'Politeness pause before next item');
              continue;
            }

            // 3. Convert (THE HIPS RULE + THE BEND RULE + self-check)
            setSeedStage('convert');
            setSeedStatusDetail('Converting with Bend Rule + fused pelvis path…');
            await yieldToEventLoop(0);

            const isWaistUp = grade.framing !== 'full';
            const bendRes = convertFramesWithBendRule(tracked.frames, rest, grade.framing);
            const pelvisPath = computeFusedPelvisPath(tracked.frames, rest, grade.framing);

            if (pelvisPath.pelvisPathBroken) {
              pushLog({
                category: cat.id,
                identifier: item.identifier,
                title: item.title,
                segmentStartSec: tracked.startSec,
                segmentLengthSec: tracked.lengthSec,
                outcome: 'rejected',
                reason: `Broken root path: ${pelvisPath.pelvisTravelMeters.toFixed(2)} m < ${MIN_FULL_BODY_PELVIS_TRAVEL_M.toFixed(2)} m.`,
                pelvisTravelMeters: pelvisPath.pelvisTravelMeters,
              });
              await interruptibleWait(2_500, 'Politeness pause before next item');
              continue;
            }

            const frames = bendRes.frames.map((bf, idx) => {
              const body = { ...bf.body };
              if (isWaistUp) {
                delete body.pelvis;
                delete body.thigh_l;
                delete body.calf_l;
                delete body.foot_l;
                delete body.thigh_r;
                delete body.calf_r;
                delete body.foot_r;
              }
              const pT = !isWaistUp ? pelvisPath.pelvisPositions[idx] : undefined;
              return { t: bf.t, body, ...(pT ? { __pelvisT: pT } : {}) };
            });

            const bones = collectPresentBones(frames);
            const initGains = buildDefaultGains(bones);
            const danceName = buildCleanDanceName(item.title, tracked.startSec, tracked.lengthSec);

            const baseSeedRig: KumsenyeMocapRigFile = {
              app: 'kumsenye-mocap',
              version: 1,
              fps: 24,
              name: danceName,
              source: {
                identifier: item.identifier,
                title: item.title,
                archiveUrl: item.archiveUrl,
                segmentStartSec: tracked.startSec,
                segmentLengthSec: tracked.lengthSec,
                framing: grade.framing,
                detectionPct: Math.round(grade.detectionPct * 10) / 10,
                leadPerformerMode: grade.maxPeopleSeen > 1,
                category: cat.id,
                pelvisTravelMeters: pelvisPath.pelvisTravelMeters,
                peakPelvisDisplacementMeters: pelvisPath.peakDisplacementMeters,
                pelvisPathBroken: false,
                bendCheck: bendRes.bendCheck,
              },
              bones,
              gains: initGains,
              frames,
            };

            // 4. Perform + Render + Compare baseline
            setSeedStage('render');
            const baseCompare = await renderAndCompareForSeed(
              baseSeedRig,
              tracked.frames,
              tracker,
              'Render + compare baseline'
            );

            if (baseCompare.status === 'render-untrackable' || baseCompare.overallError === null) {
              pushLog({
                category: cat.id,
                identifier: item.identifier,
                title: item.title,
                segmentStartSec: tracked.startSec,
                segmentLengthSec: tracked.lengthSec,
                outcome: 'rejected',
                reason: baseCompare.reason ?? 'render not trackable',
              });
              await interruptibleWait(2_500, 'Politeness pause before next item');
              continue;
            }

            // 5. ONE Correction Round (0.5–2.0 gain, keep better, never hide regression)
            setSeedStage('correct');
            const scoreBefore = baseCompare.overallError;
            const candidateGains = computeNextGains(initGains, bones, baseCompare, 1);
            const candidateRig = applyGainsToMocapRig(baseSeedRig, candidateGains);
            const afterCompare = await renderAndCompareForSeed(
              candidateRig,
              tracked.frames,
              tracker,
              'Correction round render + compare'
            );

            let finalRig = baseSeedRig;
            let finalGains = initGains;
            let finalScore = scoreBefore;
            let finalStatus: 'scored' | 'learned' = 'scored';
            let learnedReason: string | null = null;
            const rounds: TrainingRoundLog[] = [];

            if (afterCompare.status === 'ok' && afterCompare.overallError !== null) {
              const scoreAfter = afterCompare.overallError;
              const delta = scoreAfter - scoreBefore;
              const improved = scoreAfter < scoreBefore - 0.0005;
              const isRegression = scoreAfter > scoreBefore + 0.0005;
              const roundLog: TrainingRoundLog = {
                round: 1,
                timestamp: Date.now(),
                danceName,
                sourceTitle: item.title,
                castId: activeCastId,
                scoreBefore,
                scoreAfter,
                delta,
                kept: improved,
                isRegression,
                note: improved
                  ? `Seed round improved ${(scoreBefore - scoreAfter).toFixed(3)} SW — kept new gains.`
                  : isRegression
                    ? `Seed round REGRESSION (+${(scoreAfter - scoreBefore).toFixed(3)} SW) — reverted to baseline.`
                    : `Seed round plateaued (${scoreAfter.toFixed(3)} SW vs ${scoreBefore.toFixed(3)} SW) — learned.`,
                gains: candidateGains,
                worstJoints: afterCompare.worstJoints.map((j) => ({
                  jointName: j.jointName,
                  meanError: j.meanError,
                })),
              };
              rounds.push(roundLog);
              await appendTrainingLog(roundLog);

              if (improved) {
                finalRig = candidateRig;
                finalGains = candidateGains;
                finalScore = scoreAfter;
                finalStatus = 'scored';
              } else {
                finalStatus = 'learned';
                learnedReason = isRegression
                  ? `Learned at ${scoreBefore.toFixed(3)} SW — correction regressed to ${scoreAfter.toFixed(3)} SW, kept baseline.`
                  : `Learned at ${scoreBefore.toFixed(3)} SW — stopped improving (${scoreAfter.toFixed(3)} SW).`;
              }
            }

            // 6. Store rig + category + scores + gains in IndexedDB (NO video kept)
            setSeedStage('store');
            const now = Date.now();
            const entry: SavedDanceEntry = {
              id: `seed-${now.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
              name: danceName,
              sourceIdentifier: item.identifier,
              sourceTitle: item.title,
              archiveUrl: item.archiveUrl,
              castId: activeCastId,
              category: cat.id,
              framing: grade.framing,
              detectionPct: Math.round(grade.detectionPct * 10) / 10,
              pelvisTravelMeters: pelvisPath.pelvisTravelMeters,
              pelvisPathBroken: false,
              bendCheck: bendRes.bendCheck,
              bestScore: finalScore,
              status: finalStatus,
              learnedReason,
              gains: finalGains,
              rig: finalRig,
              rounds,
              createdAt: now,
              updatedAt: now,
            };
            await saveDanceEntry(entry);
            existingKeys.add(dedupeKey);

            setLibrary(await listSavedDances());
            setAllLogs(await listTrainingLogs());

            pushLog({
              category: cat.id,
              identifier: item.identifier,
              title: item.title,
              segmentStartSec: tracked.startSec,
              segmentLengthSec: tracked.lengthSec,
              outcome: 'seeded',
              reason: `${grade.framing} · ${pelvisPath.pelvisTravelMeters.toFixed(2)}m travel · ${finalStatus === 'learned' ? 'learned' : 'scored'}`,
              score: finalScore,
              pelvisTravelMeters: pelvisPath.pelvisTravelMeters,
            });
          } catch (err) {
            const isThrottle = err instanceof ArchiveHttpError && err.isThrottle;
            const msg = err instanceof Error ? err.message : 'Unexpected seed error.';
            pushLog({
              category: cat.id,
              identifier: item.identifier,
              title: item.title,
              segmentStartSec: segStart,
              segmentLengthSec: segLength,
              outcome: 'failed',
              reason: isThrottle ? `Archive throttled (${msg}) — backing off 15s.` : msg,
            });
            if (isThrottle) {
              setSeedStage('backoff');
              await interruptibleWait(15_000, 'Archive throttled — backing off');
              continue;
            }
          }

          if (!seedStopRef.current && attempted < cap) {
            setSeedStage('pause');
            await interruptibleWait(2_500, 'Politeness pause before next item');
          }
        }
      }

      const stopMsg = seedStopRef.current
        ? `Seed stopped cleanly — ${seeded} seeded, ${rejected} rejected, ${failed} failed.`
        : attempted >= cap
          ? `Seed reached cap (${cap} items) — ${seeded} seeded, ${rejected} rejected, ${failed} failed.`
          : `Seed finished all category queries — ${seeded} seeded, ${rejected} rejected, ${failed} failed.`;
      setSeedStage('done');
      setSeedStatusDetail(null);
      setSeedRunSummary(stopMsg);
      onNotify(stopMsg);
    } catch (err) {
      const msg = `Seed run halted: ${err instanceof Error ? err.message : 'unknown error'}`;
      setSeedRunSummary(msg);
      setSeedStage('done');
      onNotify(msg);
    } finally {
      await keepAlive.stop();
      keepAliveRef.current = null;
      setSeedRunning(false);
      setSeedStopping(false);
      seedStopRef.current = false;
    }
  };

  const seedSeededCount = seedLogs.filter((l) => l.outcome === 'seeded').length;
  const seedRejectedCount = seedLogs.filter((l) => l.outcome === 'rejected').length;
  const seedFailedCount = seedLogs.filter((l) => l.outcome === 'failed').length;

  const openResultCount = crawlResults.filter((r) => r.licenseClass === 'open').length;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-5 space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#eceef0]">
            Behavior Brain
          </h1>
          <p className="mt-0.5 text-xs text-[#a1a7b3]">
            Learns dance, locomotion, falls, action reference, weapons handling, gestures, and sport
            into <span className="font-mono-tabular text-[#eceef0]">kumsenye-mocap</span> rigs with
            fused pelvis paths, 1-axis hinges, category rollups, and chained action sequences.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#707784]">
          <span>{library.filter((d) => d.status === 'learned').length} learned</span>
          <span>·</span>
          <span>{library.length} clips</span>
          <span>·</span>
          <span>{sequences.length} sequences</span>
          <span>·</span>
          <span>{allLogs.length} rounds</span>
        </div>
      </div>

      {/* Autonomous Seed Runner + Export Library */}
      <SeedRunPanel
        running={seedRunning}
        stopping={seedStopping}
        cap={seedCap}
        onCapChange={setSeedCap}
        onStart={() => void handleStartSeed()}
        onStop={handleStopSeed}
        onExportLibrary={() => void handleExportLibrary()}
        stageReady={stageLoaded}
        currentCategory={seedCategory}
        currentItemTitle={seedItemTitle}
        currentItemId={seedItemId}
        currentStage={seedStage}
        statusDetail={seedStatusDetail}
        attemptedCount={seedAttempted}
        seededCount={seedSeededCount}
        rejectedCount={seedRejectedCount}
        failedCount={seedFailedCount}
        logs={seedLogs}
        keepAlive={keepAliveStatus}
        runSummary={seedRunSummary}
      />

      {/* Six-Station Loop Rail (status per station) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {STATION_META.map((s) => {
          const st = stationStatuses[s.key];
          const isCurrent = activeStation === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setActiveStation(s.key)}
              className={`group flex flex-col gap-1.5 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-[#e09f3e]/60 bg-[#1e2026]'
                  : 'border-white/8 bg-[#181a1e] hover:border-white/18 hover:bg-[#1e2026]/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[10px] text-[#707784]">{s.num}</span>
                <span className={`h-2 w-2 rounded-full ${statusDotClass(st)}`} />
              </div>
              <div className="text-xs font-medium text-[#eceef0] truncate">{s.label}</div>
              <div
                className={`font-mono-tabular text-[10px] truncate ${
                  st === 'rejected' || st === 'error'
                    ? 'text-[#d46262]'
                    : st === 'done'
                      ? 'text-[#6ec382]'
                      : st === 'working'
                        ? 'text-[#e09f3e]'
                        : 'text-[#707784]'
                }`}
              >
                {stationBadges[s.key]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Left Station Workbench + Right Live Round Stage & Library */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_440px] gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-4 min-w-0">
          {/* STATION 1: CRAWL */}
          {activeStation === 'crawl' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    01 · Crawl Internet Archive
                  </h2>
                  <p className="text-xs text-[#707784]">
                    Searches <span className="font-mono-tabular">archive.org/advancedsearch.php</span>{' '}
                    (<span className="font-mono-tabular">mediatype:movies</span>). Only public-domain
                    and openly licensed items expose a Grab button.
                  </p>
                </div>
                {crawlResults.length > 0 && (
                  <span className="font-mono-tabular text-[11px] text-[#6ec382]">
                    {openResultCount} / {crawlResults.length} open
                  </span>
                )}
              </div>

              {/* Behavior category presets */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {BEHAVIOR_CATEGORIES.map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.id);
                          setKeywords(cat.keywords);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#e09f3e]/60 bg-[#e09f3e]/14 text-[#eceef0]'
                            : 'border-white/10 bg-[#111214] text-[#a1a7b3] hover:text-[#eceef0]'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: cat.accentHex }}
                        />
                        {cat.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#707784]">
                  {getBehaviorCategory(activeCategory).label}:{' '}
                  {getBehaviorCategory(activeCategory).sourceNote}
                </p>
              </div>

              <form onSubmit={(e) => handleCrawl(e)} className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#707784]" />
                  <input
                    type="text"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder={DEFAULT_CRAWL_KEYWORDS}
                    className="w-full rounded-md border border-white/10 bg-[#111214] pl-9 pr-3 py-2 text-xs text-[#eceef0] placeholder-[#707784] focus:border-[#e09f3e]/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={crawlLoading}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-50 cursor-pointer"
                >
                  {crawlLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  {crawlLoading ? 'Searching…' : 'Search Archive'}
                </button>
              </form>

              {crawlError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{crawlError}</span>
                </div>
              )}

              {crawlResults.length > 0 && (
                <div className="max-h-[470px] overflow-y-auto divide-y divide-white/6 rounded-lg border border-white/8 bg-[#111214]">
                  {crawlResults.map((item) => {
                    const isOpen = item.licenseClass === 'open';
                    const isThisGrabbing = grabbingId === item.identifier;
                    return (
                      <div
                        key={item.identifier}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.02]"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium text-[#eceef0]">
                              {item.title}
                            </span>
                            <a
                              href={item.archiveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#707784] hover:text-[#eceef0] shrink-0"
                              title="Open on archive.org"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-[#707784]">
                            <span>{getBehaviorCategory(item.category ?? activeCategory).shortLabel}</span>
                            <span>·</span>
                            <span>{item.year ?? 'Year —'}</span>
                            <span>·</span>
                            <span>{formatDuration(item.durationSec)}</span>
                            <span>·</span>
                            <span
                              className={
                                isOpen
                                  ? 'text-[#6ec382]'
                                  : item.licenseClass === 'restricted'
                                    ? 'text-[#d46262]'
                                    : 'text-[#e09f3e]'
                              }
                            >
                              {item.licenseNote}
                            </span>
                          </div>
                        </div>

                        {isOpen ? (
                          <button
                            type="button"
                            disabled={Boolean(grabbingId)}
                            onClick={() => handleGrabArchiveItem(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#6ec382]/40 bg-[#6ec382]/12 px-3 py-1.5 text-[11px] font-medium text-[#9be0ab] hover:bg-[#6ec382]/22 disabled:opacity-45 cursor-pointer shrink-0"
                          >
                            <Download className="h-3 w-3" />
                            {isThisGrabbing ? 'Grabbing…' : 'Grab'}
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono-tabular text-[#707784] shrink-0">
                            No Grab
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* STATION 2: GRAB */}
          {activeStation === 'grab' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    02 · Grab Working Segment
                  </h2>
                  <p className="text-xs text-[#707784]">
                    Downloads one tape at a time (smallest <span className="font-mono-tabular">.ia.mp4</span>{' '}
                    derivative). Working video is temporary and discarded when cleared.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={localVideoInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLoadLocalVideo(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => localVideoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    Use Local Video
                  </button>
                  {segmentMeta && (
                    <button
                      type="button"
                      onClick={handleClearSegment}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-[11px] text-[#a1a7b3] hover:text-[#d46262] hover:border-[#d46262]/40 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear Segment
                    </button>
                  )}
                </div>
              </div>

              {grabbingId && grabProgress && (
                <div className="rounded-lg border border-[#e09f3e]/35 bg-[#e09f3e]/8 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#eceef0]">
                      Downloading {grabProgress.file}
                    </span>
                    <button
                      type="button"
                      onClick={() => grabAbortRef.current?.abort()}
                      className="text-[11px] font-medium text-[#e09f3e] hover:underline cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#e09f3e] transition-all"
                      style={{
                        width:
                          grabProgress.total > 0
                            ? `${Math.min(100, (grabProgress.loaded / grabProgress.total) * 100)}%`
                            : '18%',
                      }}
                    />
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">
                    {formatBytes(grabProgress.loaded)}
                    {grabProgress.total > 0 ? ` / ${formatBytes(grabProgress.total)}` : ''} · Single
                    stream lock active
                  </div>
                </div>
              )}

              {grabError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{grabError}</span>
                </div>
              )}

              {!segmentMeta && !grabbingId && (
                <div className="rounded-lg border border-dashed border-white/12 bg-[#111214] px-4 py-8 text-center text-xs text-[#707784]">
                  Search and grab an open tape in Station 01, or drop/pick a local MP4 above.
                </div>
              )}

              {segmentMeta && segmentUrl && (
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black aspect-video">
                    <video
                      ref={segmentVideoRef}
                      src={segmentUrl}
                      controls
                      muted
                      playsInline
                      crossOrigin="anonymous"
                      className="h-full w-full object-contain"
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 0) {
                          setSegmentMeta((prev) => (prev ? { ...prev, durationSec: d } : prev));
                        }
                      }}
                    />
                    <canvas
                      ref={segmentOverlayRef}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#111214] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#eceef0]">
                        {segmentMeta.title}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-[#707784]">
                        {segmentMeta.fileName} · {formatBytes(segmentMeta.fileSizeBytes)} · Duration{' '}
                        {formatDuration(segmentMeta.durationSec || null)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-[11px] text-[#a1a7b3]">
                        Start (s)
                        <input
                          type="number"
                          min={0}
                          max={Math.max(0, Math.floor((segmentMeta.durationSec || 600) - 1))}
                          value={segmentStartSec}
                          onChange={(e) => setSegmentStartSec(Math.max(0, Number(e.target.value) || 0))}
                          className="w-16 rounded border border-white/12 bg-[#181a1e] px-2 py-1 font-mono-tabular text-xs text-[#eceef0]"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-[#a1a7b3]">
                        Length (s)
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={segmentLengthSec}
                          onChange={(e) =>
                            setSegmentLengthSec(Math.max(2, Math.min(60, Number(e.target.value) || 20)))
                          }
                          className="w-16 rounded border border-white/12 bg-[#181a1e] px-2 py-1 font-mono-tabular text-xs text-[#eceef0]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveStation('track')}
                        className="inline-flex items-center gap-1 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] cursor-pointer"
                      >
                        Go to Track
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* STATION 3: TRACK */}
          {activeStation === 'track' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    03 · Track Pose (24 fps)
                  </h2>
                  <p className="text-xs text-[#707784]">
                    MediaPipe Pose Landmarker (33 landmarks + world landmarks). Below{' '}
                    <span className="font-mono-tabular">{MIN_TRACK_DETECTION_PCT}%</span> detection is
                    rejected automatically.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {tracking ? (
                    <button
                      type="button"
                      onClick={() => {
                        trackCancelRef.current = true;
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#d46262]/50 bg-[#d46262]/15 px-3 py-1.5 text-xs font-medium text-[#f0a5a5] cursor-pointer"
                    >
                      <Square className="h-3 w-3" />
                      Stop ({trackProgress ? `${trackProgress.cur}/${trackProgress.total}` : '…'})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!segmentUrl}
                      onClick={handleRunTrack}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Run 24 fps Track
                    </button>
                  )}
                </div>
              </div>

              {/* Keep video element mounted offscreen when not on Grab tab so seeking still works */}
              {segmentUrl && (
                <div className="relative overflow-hidden rounded-lg border border-white/8 bg-black aspect-video max-h-[280px] mx-auto">
                  <video
                    ref={segmentVideoRef}
                    src={segmentUrl}
                    muted
                    playsInline
                    crossOrigin="anonymous"
                    className="h-full w-full object-contain"
                  />
                  <canvas
                    ref={segmentOverlayRef}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                </div>
              )}

              {tracking && trackProgress && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#e09f3e] transition-all"
                      style={{
                        width: `${Math.min(100, (trackProgress.cur / Math.max(1, trackProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">
                    Tracking frame {trackProgress.cur} / {trackProgress.total} @ 24 fps
                  </div>
                </div>
              )}

              {trackError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{trackError}</span>
                </div>
              )}

              {trackGrade && (
                <div className="space-y-3">
                  {/* Acceptance / Rejection Banner */}
                  <div
                    className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs ${
                      trackGrade.accepted
                        ? 'border-[#6ec382]/35 bg-[#6ec382]/10 text-[#b7ecc3]'
                        : 'border-[#d46262]/45 bg-[#d46262]/12 text-[#f4b0b0]'
                    }`}
                  >
                    {trackGrade.accepted ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#6ec382]" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#d46262]" />
                    )}
                    <div className="space-y-0.5">
                      <div className="font-semibold">
                        {trackGrade.accepted
                          ? `ACCEPTED · ${trackGrade.detectionPct.toFixed(1)}% detected (${trackGrade.detectedFrames}/${trackGrade.totalFrames} frames)`
                          : trackGrade.rejectReason}
                      </div>
                      <div className="text-[11px] opacity-85">
                        Framing: <strong className="uppercase">{trackGrade.framing}</strong> · Mean
                        visibility {(trackGrade.meanVisibility * 100).toFixed(0)}%
                        {trackGrade.maxPeopleSeen > 1
                          ? ` · Multi-person clip (${trackGrade.maxPeopleSeen} people) — tracked as lead performer (largest/centered pose)`
                          : ' · Single performer'}
                      </div>
                    </div>
                  </div>

                  {/* Leg Visibility Profile */}
                  <div className="rounded-lg border border-white/8 bg-[#111214] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#eceef0]">Leg-Visibility Profile</span>
                      <span
                        className={`font-mono-tabular ${
                          trackGrade.framing === 'full' ? 'text-[#6ec382]' : 'text-[#e09f3e]'
                        }`}
                      >
                        {trackGrade.framing === 'full'
                          ? 'Full body — legs included'
                          : 'Waist-up — legs omitted (never invented)'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {(
                        [
                          ['Hip L', trackGrade.legProfile.hipL],
                          ['Hip R', trackGrade.legProfile.hipR],
                          ['Knee L', trackGrade.legProfile.kneeL],
                          ['Knee R', trackGrade.legProfile.kneeR],
                          ['Ankle L', trackGrade.legProfile.ankleL],
                          ['Ankle R', trackGrade.legProfile.ankleR],
                        ] as const
                      ).map(([label, v]) => (
                        <div key={label} className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono-tabular text-[#a1a7b3]">
                            <span>{label}</span>
                            <span>{Math.round(v * 100)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full ${v >= 0.52 ? 'bg-[#6ec382]' : 'bg-[#e09f3e]'}`}
                              style={{ width: `${Math.round(v * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {trackGrade.accepted && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActiveStation('convert')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] cursor-pointer"
                      >
                        Proceed to Convert
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* STATION 4: CONVERT */}
          {activeStation === 'convert' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    04 · Convert to kumsenye-mocap
                  </h2>
                  <p className="text-xs text-[#707784]">
                    Fuses <span className="font-mono-tabular">WORLD</span> limb directions with a
                    5-frame smoothed <span className="font-mono-tabular">IMAGE</span> pelvis path
                    (depth from torso scale) into <span className="font-mono-tabular">__pelvisT</span>{' '}
                    using <span className="font-mono-tabular">rigBoneNames</span> indices.
                    Full-body sources under <span className="font-mono-tabular">0.10 m</span> travel
                    are flagged broken.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!trackGrade?.accepted}
                    onClick={handleConvert}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Convert Rig (24 fps)
                  </button>
                </div>
              </div>

              {!stageLoaded && (
                <div className="rounded-md border border-[#e09f3e]/35 bg-[#e09f3e]/10 px-3 py-2 text-xs text-[#f0cfa0]">
                  Attach a Pinoc <span className="font-mono-tabular">.vsplat</span> (e.g. Sevan) on the
                  right stage so bone directions solve in the real rig rest-pose space.
                </div>
              )}

              {convertError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{convertError}</span>
                </div>
              )}

              {activeRig && (
                <div className="space-y-3 rounded-lg border border-white/8 bg-[#111214] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-[#eceef0]">{activeRig.name}</div>
                      <div className="font-mono-tabular text-[11px] text-[#707784] flex flex-wrap items-center gap-1.5">
                        <span>
                          {activeRig.app} v{activeRig.version} · {activeRig.fps} fps ·{' '}
                          {activeRig.frames.length} frames · {activeRig.bones.length} tracked bones (
                          {activeRig.source.framing})
                        </span>
                        <span>·</span>
                        <span
                          className={
                            activeRig.source.pelvisPathBroken
                              ? 'text-[#d46262] font-semibold'
                              : activeRig.source.framing === 'full'
                                ? 'text-[#6ec382]'
                                : 'text-[#e09f3e]'
                          }
                        >
                          Pelvis travel: {(activeRig.source.pelvisTravelMeters ?? 0).toFixed(2)} m
                          {activeRig.source.pelvisPathBroken ? ' (BROKEN < 0.10 m)' : ''}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadJsonFile(activeRig, `${toSlug(activeRig.name)}.kumsenye-mocap.json`)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveStation('render')}
                        className="inline-flex items-center gap-1 rounded-md bg-[#e09f3e] px-3 py-1.5 text-[11px] font-semibold text-[#111214] hover:bg-[#e9b057] cursor-pointer"
                      >
                        Perform + Render
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {activeRig.source.bendCheck && (
                    <div className="rounded-md border border-white/8 bg-[#181a1e] px-3 py-2 text-[11px] space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-[#eceef0]">
                          Bend Rule Axis Self-Check
                        </span>
                        <span
                          className={`font-mono-tabular text-[10px] ${
                            activeRig.source.bendCheck.flippedBones.length > 0
                              ? 'text-[#e09f3e]'
                              : 'text-[#6ec382]'
                          }`}
                        >
                          {activeRig.source.bendCheck.summary}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 font-mono-tabular text-[10px] text-[#707784]">
                        {activeRig.source.bendCheck.joints.map((j) => (
                          <span key={j.bone}>
                            {j.bone}: {j.errorBefore.toFixed(2)}
                            {j.flipped ? ` → ${j.errorAfter.toFixed(2)} (flipped)` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeRig.bones.map((b) => (
                      <span
                        key={b}
                        className="rounded border border-white/10 bg-[#181a1e] px-2 py-0.5 font-mono-tabular text-[10px] text-[#a1a7b3]"
                      >
                        {b}
                      </span>
                    ))}
                  </div>

                  {activeRig.source.framing === 'waist-up' && (
                    <div className="text-[11px] text-[#e09f3e]">
                      Waist-up source: leg and pelvis bones are strictly omitted from this rig file.
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* STATION 5: PERFORM + RENDER */}
          {activeStation === 'render' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    05 · Perform + Render (24 fps Capture)
                  </h2>
                  <p className="text-xs text-[#707784]">
                    Plays the converted rig on the round stage via{' '}
                    <span className="font-mono-tabular">armature.poseModifier</span> (post-multiply) and
                    captures rendered canvas frames at 24 fps for comparison.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeRig || renderingFrames}
                    onClick={() => setIsPlayingDance((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                  >
                    {isPlayingDance ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isPlayingDance ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    disabled={!activeRig || !stageLoaded || renderingFrames}
                    onClick={handleRenderCapture}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
                  >
                    {renderingFrames ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {renderingFrames ? 'Capturing…' : 'Render & Capture 24 fps'}
                  </button>
                </div>
              </div>

              {activeRig && (
                <div className="flex items-center gap-3 rounded-lg border border-white/8 bg-[#111214] px-3.5 py-2.5">
                  <span className="font-mono-tabular text-[11px] text-[#a1a7b3] w-20 shrink-0">
                    {playFrameIdx} / {activeRig.frames.length - 1}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, activeRig.frames.length - 1)}
                    value={playFrameIdx}
                    onChange={(e) => {
                      setIsPlayingDance(false);
                      setPlayFrameIdx(Number(e.target.value));
                    }}
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono-tabular text-[11px] text-[#707784] shrink-0">
                    {(playFrameIdx / KUMSENYE_FPS).toFixed(2)}s
                  </span>
                </div>
              )}

              {renderingFrames && renderProgress && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#e09f3e] transition-all"
                      style={{
                        width: `${Math.min(100, (renderProgress.cur / Math.max(1, renderProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">
                    Rendering frame {renderProgress.cur} / {renderProgress.total} on{' '}
                    {activeHead?.name ?? activeCastId}…
                  </div>
                </div>
              )}

              {renderError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{renderError}</span>
                </div>
              )}

              {renderThumbUrls.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#a1a7b3]">
                      Captured {capturedCanvasesRef.current.length} rendered frames at 24 fps
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveStation('compare')}
                      className="inline-flex items-center gap-1 text-[#e09f3e] hover:underline cursor-pointer"
                    >
                      Open Compare
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {renderThumbUrls.map((t) => (
                      <div
                        key={t.frame}
                        className="relative overflow-hidden rounded border border-white/10 bg-black aspect-square"
                      >
                        <img src={t.url} alt={`Frame ${t.frame}`} className="h-full w-full object-cover" />
                        <span className="absolute bottom-0.5 right-1 font-mono-tabular text-[9px] text-white/80 bg-black/60 px-1 rounded">
                          {t.frame}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* STATION 6: COMPARE + TRAIN */}
          {activeStation === 'compare' && (
            <section className="rounded-xl border border-white/8 bg-[#181a1e] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#eceef0]">
                    06 · Compare + Train
                  </h2>
                  <p className="text-xs text-[#707784]">
                    Runs the same Pose Landmarker over the rendered frames, normalizes both tracks
                    (pelvis-rooted, shoulder-width-scaled), and applies one bounded gain pass (0.5–2.0).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={comparing || trainingBusy || capturedCanvasesRef.current.length === 0}
                    onClick={handleCompareOnly}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#eceef0] hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${comparing ? 'animate-spin' : ''}`} />
                    Compare Render
                  </button>
                  <button
                    type="button"
                    disabled={
                      trainingBusy ||
                      comparing ||
                      !compareReport ||
                      compareReport.status !== 'ok' ||
                      !baseRig
                    }
                    onClick={handleRunCorrectionRound}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {trainingBusy ? 'Correcting…' : 'Run Correction Round'}
                  </button>
                </div>
              </div>

              {(comparing || compareProgress) && compareProgress && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#5e92b8] transition-all"
                      style={{
                        width: `${Math.min(100, (compareProgress.cur / Math.max(1, compareProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">
                    Tracking rendered frame {compareProgress.cur} / {compareProgress.total}…
                  </div>
                </div>
              )}

              {compareError && (
                <div className="flex items-start gap-2 rounded-md border border-[#d46262]/30 bg-[#d46262]/10 px-3 py-2 text-xs text-[#f0a5a5]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{compareError}</span>
                </div>
              )}

              {/* Learned banner when score stopped improving */}
              {learnedStatus === 'learned' && learnedReason && (
                <div className="flex items-start gap-2.5 rounded-lg border border-[#6ec382]/40 bg-[#6ec382]/10 px-3.5 py-2.5 text-xs text-[#b7ecc3]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#6ec382]" />
                  <span>{learnedReason}</span>
                </div>
              )}

              {compareReport?.status === 'render-untrackable' && (
                <div className="flex items-start gap-2.5 rounded-lg border border-[#d46262]/45 bg-[#d46262]/12 px-3.5 py-3 text-xs text-[#f4b0b0]">
                  <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#d46262]" />
                  <div>{compareReport.reason}</div>
                </div>
              )}

              {compareReport?.status === 'ok' && compareReport.overallError !== null && (
                <div className="space-y-4">
                  {/* Headline Score */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#707784]">
                        Latest Error
                      </div>
                      <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[#eceef0]">
                        {compareReport.overallError.toFixed(3)}
                        <span className="ml-1 text-xs font-normal text-[#707784]">SW</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#707784]">
                        Best Kept
                      </div>
                      <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[#6ec382]">
                        {(bestScore ?? compareReport.overallError).toFixed(3)}
                        <span className="ml-1 text-xs font-normal text-[#707784]">SW</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#707784]">
                        Render Tracked
                      </div>
                      <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#eceef0]">
                        {compareReport.renderDetectionPct.toFixed(0)}%
                      </div>
                      <div className="text-[10px] text-[#707784]">
                        {compareReport.comparedFrames} frames compared
                      </div>
                    </div>
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#707784]">
                        Root Anchor
                      </div>
                      <div className="mt-1 font-mono-tabular text-base font-medium text-[#eceef0]">
                        {compareReport.rootMode}
                      </div>
                      <div className="text-[10px] text-[#707784]">shoulder-width scaled</div>
                    </div>
                  </div>

                  {/* Worst 3 Joints + Worst 5 Frames */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3.5 space-y-2">
                      <div className="text-[11px] font-medium text-[#eceef0]">Worst 3 Joints</div>
                      {compareReport.worstJoints.map((j) => (
                        <div
                          key={j.jointName}
                          className="flex items-center justify-between gap-2 text-xs font-mono-tabular"
                        >
                          <span className="text-[#a1a7b3]">{j.jointName}</span>
                          <span className="text-[#e09f3e]">{j.meanError.toFixed(3)} SW</span>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3.5 space-y-2">
                      <div className="text-[11px] font-medium text-[#eceef0]">Worst 5 Frames</div>
                      {compareReport.worstFrames.map((f) => (
                        <div
                          key={f.frameIndex}
                          className="flex items-center justify-between gap-2 text-xs font-mono-tabular"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setIsPlayingDance(false);
                              setPlayFrameIdx(f.frameIndex);
                            }}
                            className="text-[#5e92b8] hover:underline cursor-pointer"
                          >
                            f{f.frameIndex} ({f.timeSec.toFixed(2)}s)
                          </button>
                          <span className="text-[#e09f3e]">{f.meanError.toFixed(3)} SW</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Active Gains */}
                  {Object.keys(bestGains).length > 0 && (
                    <div className="rounded-lg border border-white/8 bg-[#111214] p-3.5 space-y-2">
                      <div className="text-[11px] font-medium text-[#eceef0]">
                        Kept Per-Joint Gains (bounded 0.50–2.00)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(bestGains).map(([bone, g]) => (
                          <span
                            key={bone}
                            className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] ${
                              Math.abs((g ?? 1) - 1) > 0.01
                                ? 'border-[#e09f3e]/40 bg-[#e09f3e]/10 text-[#f0cfa0]'
                                : 'border-white/10 bg-[#181a1e] text-[#707784]'
                            }`}
                          >
                            {bone}: {(g ?? 1).toFixed(2)}×
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Training Round Log (never hides regressions) */}
              {(activeRounds.length > 0 || allLogs.length > 0) && (
                <div className="rounded-lg border border-white/8 bg-[#111214] overflow-hidden">
                  <div className="border-b border-white/8 px-3.5 py-2 text-[11px] font-medium text-[#eceef0]">
                    Training Round Log (regressions shown openly)
                  </div>
                  <div className="max-h-[200px] overflow-y-auto divide-y divide-white/6">
                    {(activeRounds.length > 0 ? [...activeRounds].reverse() : allLogs.slice(0, 12)).map(
                      (log, idx) => (
                        <div
                          key={`${log.timestamp}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono-tabular text-[#707784]">R{log.round}</span>{' '}
                            <span className="text-[#eceef0]">{log.danceName}</span>
                            <div className="text-[10px] text-[#707784] truncate">{log.note}</div>
                          </div>
                          <div className="font-mono-tabular text-[11px] shrink-0 flex items-center gap-2">
                            <span className="text-[#a1a7b3]">
                              {log.scoreBefore !== null ? log.scoreBefore.toFixed(3) : '—'} →{' '}
                              {log.scoreAfter.toFixed(3)} SW
                            </span>
                            <span
                              className={
                                log.kept
                                  ? 'text-[#6ec382]'
                                  : log.isRegression
                                    ? 'text-[#d46262]'
                                    : 'text-[#e09f3e]'
                              }
                            >
                              {log.kept ? 'KEPT' : log.isRegression ? 'REVERTED' : 'LEARNED'}
                            </span>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: LIVE ROUND STAGE + LEARNED DANCE LIBRARY */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-white/8 bg-[#181a1e] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-white/8 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {vsplatCast.map((c) => {
                  const hasAsset = Boolean(vsplatFiles[c.id]);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveCastId(c.id)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        activeCastId === c.id
                          ? 'bg-[#e09f3e] text-[#111214]'
                          : 'text-[#a1a7b3] hover:bg-white/[0.06] hover:text-[#eceef0]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          hasAsset ? 'bg-[#6ec382]' : 'bg-white/25'
                        }`}
                      />
                      {c.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setStageResetSignal((n) => n + 1)}
                className="text-[10px] text-[#707784] hover:text-[#eceef0] shrink-0 cursor-pointer"
              >
                Reset View
              </button>
            </div>

            <div className="relative h-[380px] bg-[#111214]">
              {activeHead && (
                <VSplatStage
                  head={activeHead}
                  sample={NEUTRAL_FACE}
                  bodyPose={currentStagePose}
                  pelvisSway={null}
                  pelvisT={currentStagePelvisT}
                  showOralRig={false}
                  showLipMesh={false}
                  vsplatFile={vsplatFiles[activeHead.id] ?? null}
                  idleFile={idleFile}
                  cameraMode="body"
                  resetSignal={stageResetSignal}
                  onDropFiles={onIngestStageFiles}
                  onPickVSplat={() => vsplatInputRef.current?.click()}
                  onPickIdle={() => idleInputRef.current?.click()}
                  onReport={(rep) => setStageLoaded(rep.loaded)}
                  onRigRestReady={(snap) => {
                    rigRestRef.current = snap;
                  }}
                  onStageApi={(api) => {
                    stageApiRef.current = api;
                  }}
                />
              )}
              <input
                ref={vsplatInputRef}
                type="file"
                multiple
                accept=".vsplat,.glb"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length > 0) onIngestStageFiles(files);
                  e.target.value = '';
                }}
              />
              <input
                ref={idleInputRef}
                type="file"
                accept=".glb"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length > 0) onIngestStageFiles(files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex items-center justify-between border-t border-white/8 px-3.5 py-2 text-[10px] font-mono-tabular text-[#707784]">
              <span>
                {activeHead?.name} · {stageLoaded ? 'Stage ready' : 'Attach .vsplat to render'}
              </span>
              <span>{idleFile ? idleFile.name : 'No idle .glb'}</span>
            </div>
          </div>

          {/* Learned Behavior Library (rigs, scores, and logs only — NO videos) */}
          <div className="rounded-xl border border-white/8 bg-[#181a1e] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/8 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-[#eceef0]">
                Behavior Library
                {categoryFilter !== 'all' && (
                  <span className="ml-1.5 text-[10px] font-normal text-[#e09f3e]">
                    · {getBehaviorCategory(categoryFilter).shortLabel}
                  </span>
                )}
              </div>
              <span className="font-mono-tabular text-[10px] text-[#707784]">
                rigs & scores only
              </span>
            </div>

            {library.filter((e) => categoryFilter === 'all' || (e.category ?? 'dance') === categoryFilter)
              .length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#707784]">
                No scored entries in this view yet. Complete a Track → Convert → Compare cycle.
              </div>
            ) : (
              <div className="max-h-[300px] overflow-y-auto divide-y divide-white/6">
                {library
                  .filter((e) => categoryFilter === 'all' || (e.category ?? 'dance') === categoryFilter)
                  .map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: getBehaviorCategory(entry.category).accentHex }}
                          />
                          <div className="truncate text-xs font-medium text-[#eceef0]">
                            {entry.name}
                          </div>
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[#707784] truncate">
                          {entry.framing} ·{' '}
                          <span
                            className={
                              entry.pelvisPathBroken ||
                              (entry.framing === 'full' &&
                                (entry.pelvisTravelMeters ?? entry.rig.source.pelvisTravelMeters ?? 0) <
                                  MIN_FULL_BODY_PELVIS_TRAVEL_M)
                                ? 'text-[#d46262]'
                                : entry.framing === 'full'
                                  ? 'text-[#6ec382]'
                                  : 'text-[#a1a7b3]'
                            }
                          >
                            {(
                              entry.pelvisTravelMeters ??
                              entry.rig.source.pelvisTravelMeters ??
                              0
                            ).toFixed(2)}
                            m travel
                            {entry.pelvisPathBroken ||
                            (entry.framing === 'full' &&
                              (entry.pelvisTravelMeters ?? entry.rig.source.pelvisTravelMeters ?? 0) <
                                MIN_FULL_BODY_PELVIS_TRAVEL_M)
                              ? ' BROKEN'
                              : ''}
                          </span>{' '}
                          · {entry.rounds.length}r ·{' '}
                          {entry.bestScore !== null ? `${entry.bestScore.toFixed(3)} SW` : 'unscored'}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono-tabular text-[10px] ${
                          entry.status === 'learned' ? 'text-[#6ec382]' : 'text-[#e09f3e]'
                        }`}
                      >
                        {entry.status === 'learned' ? 'Learned' : 'Scored'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadLibraryDance(entry)}
                        className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
                      >
                        <FolderOpen className="h-2.5 w-2.5" />
                        Stage
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendDanceToTimeline(entry.rig, entry.bestScore)}
                        className="inline-flex items-center gap-1 rounded border border-[#e09f3e]/35 bg-[#e09f3e]/10 px-2 py-1 text-[10px] text-[#f0cfa0] hover:bg-[#e09f3e]/20 cursor-pointer"
                      >
                        <ArrowRight className="h-2.5 w-2.5" />
                        Timeline
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadJsonFile(entry.rig, `${toSlug(entry.name)}.kumsenye-mocap.json`)
                        }
                        className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[10px] text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
                      >
                        <Download className="h-2.5 w-2.5" />
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLibraryDance(entry.id)}
                        className="ml-auto inline-flex items-center rounded p-1 text-[#707784] hover:text-[#d46262] cursor-pointer"
                        title="Delete dance"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Category Score Rollup + Top-Level Action Sequence Assembler */}
      <BehaviorDatabasePanel
        library={library}
        sequences={sequences}
        selectedCategoryFilter={categoryFilter}
        onFilterCategory={setCategoryFilter}
        onSaveSequence={async (seq) => {
          await saveSequenceEntry(seq);
          setSequences(await listSavedSequences());
          onNotify(
            seq.flagged
              ? `Sequence flagged — ${seq.flagReason}`
              : `Assembled sequence "${seq.name}" (${seq.totalFrames}f, ${seq.pelvisTravelMeters.toFixed(2)} m).`
          );
        }}
        onDeleteSequence={async (id) => {
          await deleteSequenceEntry(id);
          setSequences(await listSavedSequences());
          onNotify('Removed sequence.');
        }}
        onLoadSequenceOnStage={(seq) => {
          setBaseRig(seq.rig);
          setActiveRig(seq.rig);
          setActiveGains(seq.rig.gains);
          setBestGains(seq.rig.gains);
          setBestScore(seq.bestScore);
          setActiveRounds([]);
          setLearnedStatus('draft');
          setLearnedReason(null);
          setPlayFrameIdx(0);
          setIsPlayingDance(true);
          setActiveStation('render');
          onNotify(
            seq.flagged
              ? `Previewing flagged sequence "${seq.name}" — resolve joins before shipping.`
              : `Loaded sequence "${seq.name}" on stage (${seq.totalFrames}f).`
          );
        }}
        onSendRigToTimeline={onSendDanceToTimeline}
        onExportRig={(rig) =>
          downloadJsonFile(rig, `${toSlug(rig.name)}.kumsenye-mocap.json`)
        }
      />
    </div>
  );
}
