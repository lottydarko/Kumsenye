import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearSavedLipBaseline,
  DEFAULT_BASELINE,
  loadSavedLipBaseline,
  saveLipBaseline,
  type GeometricBaseline,
} from '../lib/faceTracker';
import type { CompareSession } from '../lib/compareStore';
import {
  computeComparisonStats,
  simulateLipSeries,
  solveCalibrationFromLabels,
  type TruthLabel,
} from '../lib/lipCalibration';
import { KUMSENYE_FPS, type FaceFrame } from '../types/kumsenye';

interface CompareLabProps {
  session: CompareSession;
  allSessions: CompareSession[];
  frameIdx: number;
  sensitivity: number;
  busyReanalyzing: boolean;
  reanalyzeProgress: string | null;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onUpdateSession: (next: CompareSession) => void;
  onSeekFrame: (idx: number) => void;
  onCalibrationApplied: (nextFrames: FaceFrame[], note: string) => void;
  onReanalyzeVideo: (session: CompareSession) => void;
  onClose: () => void;
}

const GRAPH_W = 640;
const GRAPH_H = 128;
const PAD_X = 6;
const PAD_Y = 10;

export function CompareLab({
  session,
  allSessions,
  frameIdx,
  sensitivity,
  busyReanalyzing,
  reanalyzeProgress,
  onSelectSession,
  onDeleteSession,
  onUpdateSession,
  onSeekFrame,
  onCalibrationApplied,
  onReanalyzeVideo,
  onClose,
}: CompareLabProps) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.25 | 0.5 | 1>(0.5);
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [rangeEnd, setRangeEnd] = useState<number | null>(null);
  const [lastNote, setLastNote] = useState<string | null>(null);
  const [showRawGap, setShowRawGap] = useState(true);
  const [showRawJaw, setShowRawJaw] = useState(true);
  const [showPrevPass, setShowPrevPass] = useState(true);
  const [isDraggingGraph, setIsDraggingGraph] = useState(false);
  const [tuningTick, setTuningTick] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const totalFrames = session.frames.length;
  const clampedIdx = Math.max(0, Math.min(Math.max(0, totalFrames - 1), frameIdx));

  // Create object URL for the persisted video blob
  useEffect(() => {
    if (!session.videoBlob) {
      setVideoUrl(null);
      return;
    }
    const url = URL.createObjectURL(session.videoBlob);
    setVideoUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [session.id, session.videoBlob]);

  // Reset transient state when switching sessions
  useEffect(() => {
    setPlaying(false);
    setRangeStart(null);
    setRangeEnd(null);
    setLastNote(null);
  }, [session.id]);

  // Active baseline simulation for raw gap / threshold lines & live tuning
  const activeBaseline = useMemo<GeometricBaseline>(() => {
    const saved = loadSavedLipBaseline();
    return saved ? { ...DEFAULT_BASELINE, ...saved } : { ...DEFAULT_BASELINE };
  }, [session.calibrationRevision, lastNote, tuningTick]);

  const applyTuningPatch = (patch: Partial<GeometricBaseline>) => {
    const nextBase: GeometricBaseline = {
      ...activeBaseline,
      ...patch,
      calibrationRevision: (activeBaseline.calibrationRevision ?? 0) + 1,
    };
    saveLipBaseline(nextBase);
    setTuningTick((t) => t + 1);
    const sim = simulateLipSeries(session.rawSamples, nextBase, sensitivity);
    const nextFrames: FaceFrame[] = session.frames.map((f, idx) => ({
      ...f,
      jawOpen: sim.jawOpen[idx] ?? f.jawOpen,
    }));
    const nextFull = session.fullLipFrames.map((f, idx) => ({
      ...f,
      jawOpen: sim.jawOpen[idx] ?? f.jawOpen,
      jawLockedOpen: sim.isOpen[idx] ?? f.jawLockedOpen,
    }));
    onUpdateSession({
      ...session,
      frames: nextFrames,
      fullLipFrames: nextFull,
      calibrationRevision: nextBase.calibrationRevision ?? session.calibrationRevision + 1,
    });
    onCalibrationApplied(
      nextFrames,
      `Openness ${(nextBase.jawGain ?? 0.92).toFixed(2)}× · Floor ${Math.round((nextBase.restGapFloor ?? 0.08) * 100)}% · Hold ${Math.round((nextBase.holdSnap ?? 0.045) * 100)}%`
    );
  };

  const rawOverlay = useMemo(
    () => simulateLipSeries(session.rawSamples, activeBaseline, sensitivity),
    [session.rawSamples, activeBaseline, sensitivity]
  );

  const stats = useMemo(
    () => computeComparisonStats(session.frames, session.truthLabels),
    [session.frames, session.truthLabels]
  );

  // Sync video currentTime accurately to frameIdx when paused/scrubbing
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoUrl || playing) return;
    const targetSec = clampedIdx / (session.fps || KUMSENYE_FPS);
    if (Math.abs(v.currentTime - targetSec) > 0.015) {
      try {
        v.currentTime = targetSec;
      } catch {
        // ignore seek errors before metadata loads
      }
    }
  }, [clampedIdx, videoUrl, playing, session.fps]);

  // Synchronized playback loop driving BOTH recorded video and live 3D avatar
  useEffect(() => {
    if (!playing || totalFrames === 0) return;
    const fps = session.fps || KUMSENYE_FPS;
    const v = videoRef.current;

    if (v && videoUrl) {
      v.playbackRate = speed;
      const targetSec = clampedIdx / fps;
      if (Math.abs(v.currentTime - targetSec) > 0.08) {
        v.currentTime = targetSec;
      }
      v.play().catch(() => {});
    }

    let rafId = 0;
    let startWall = performance.now();
    const startFrame = clampedIdx >= totalFrames - 1 ? 0 : clampedIdx;

    const tick = (now: number) => {
      let nextIdx: number;
      if (v && videoUrl && !v.paused && !v.ended) {
        nextIdx = Math.min(totalFrames - 1, Math.max(0, Math.round(v.currentTime * fps)));
      } else {
        const elapsedSec = ((now - startWall) / 1000) * speed;
        nextIdx = Math.min(totalFrames - 1, startFrame + Math.floor(elapsedSec * fps));
      }

      onSeekFrame(nextIdx);
      if (nextIdx >= totalFrames - 1 || (v && v.ended)) {
        setPlaying(false);
        if (v) v.pause();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (v) v.pause();
    };
  }, [playing, speed, videoUrl, totalFrames, session.fps]);

  const setLabelAt = (idx: number, label: TruthLabel) => {
    if (idx < 0 || idx >= totalFrames) return;
    const next = session.truthLabels.slice();
    while (next.length < totalFrames) next.push(null);
    next[idx] = label;
    onUpdateSession({ ...session, truthLabels: next });
  };

  const setLabelRange = (a: number, b: number, label: TruthLabel) => {
    const lo = Math.max(0, Math.min(a, b));
    const hi = Math.min(totalFrames - 1, Math.max(a, b));
    const next = session.truthLabels.slice();
    while (next.length < totalFrames) next.push(null);
    for (let i = lo; i <= hi; i += 1) next[i] = label;
    onUpdateSession({ ...session, truthLabels: next });
    setLastNote(
      label
        ? `Marked ${hi - lo + 1}f (${lo}–${hi}) as ${label.toUpperCase()}.`
        : `Cleared ${hi - lo + 1}f (${lo}–${hi}).`
    );
  };

  const jumpRelativeError = (dir: -1 | 1) => {
    const targets =
      stats.errorFrames.length > 0 ? stats.errorFrames : stats.flapFrames;
    if (targets.length === 0) return;
    setPlaying(false);
    if (dir === 1) {
      const next = targets.find((idx) => idx > clampedIdx) ?? targets[0];
      onSeekFrame(next);
    } else {
      const rev = [...targets].reverse().find((idx) => idx < clampedIdx) ?? targets[targets.length - 1];
      onSeekFrame(rev);
    }
  };

  // Keyboard shortcuts scoped to Compare Lab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        setLabelAt(clampedIdx, 'open');
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setLabelAt(clampedIdx, 'half');
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setLabelAt(clampedIdx, 'closed');
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        setLabelAt(clampedIdx, null);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        onSeekFrame(Math.max(0, clampedIdx - (e.shiftKey ? 6 : 1)));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        onSeekFrame(Math.min(totalFrames - 1, clampedIdx + (e.shiftKey ? 6 : 1)));
      } else if (e.key === '[') {
        setRangeStart(clampedIdx);
        setLastNote(`In set at frame ${clampedIdx}.`);
      } else if (e.key === ']') {
        setRangeEnd(clampedIdx);
        setLastNote(`Out set at frame ${clampedIdx}.`);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clampedIdx, totalFrames, session, onSeekFrame, onClose]);

  const handleCalibrate = () => {
    const currentBase = loadSavedLipBaseline();
    const base: GeometricBaseline = currentBase
      ? { ...DEFAULT_BASELINE, ...currentBase }
      : { ...DEFAULT_BASELINE };
    const result = solveCalibrationFromLabels(
      base,
      session.frames,
      session.rawSamples,
      session.truthLabels,
      sensitivity
    );
    if (!result) {
      setLastNote('Mark at least 2 Closed or 2 Open frames first.');
      return;
    }

    saveLipBaseline(result.nextBaseline);

    // Apply calibrated curve immediately while keeping the prior curve as a ghost comparison pass
    const nextFrames: FaceFrame[] = session.frames.map((f, idx) => ({
      ...f,
      jawOpen: result.simulated.jawOpen[idx] ?? f.jawOpen,
    }));
    const nextFull = session.fullLipFrames.map((f, idx) => ({
      ...f,
      jawOpen: result.simulated.jawOpen[idx] ?? f.jawOpen,
      jawLockedOpen: result.simulated.isOpen[idx] ?? f.jawLockedOpen,
    }));
    const passNum = session.accuracyHistory.length + 1;
    const nextHistory = [
      ...session.accuracyHistory,
      {
        pass: passNum,
        timestamp: Date.now(),
        accuracyPct: result.afterStats.accuracyPct ?? 0,
        falseOpen: result.afterStats.falseOpenFrames.length,
        falseClosed: result.afterStats.falseClosedFrames.length,
        flaps: result.afterStats.flapFrames.length,
        labeledCount: result.afterStats.labeledCount,
      },
    ];

    const updated: CompareSession = {
      ...session,
      prevFrames: session.frames,
      prevFullLipFrames: session.fullLipFrames,
      frames: nextFrames,
      fullLipFrames: nextFull,
      accuracyHistory: nextHistory,
      calibrationRevision: result.nextBaseline.calibrationRevision ?? session.calibrationRevision + 1,
    };

    onUpdateSession(updated);
    onCalibrationApplied(nextFrames, result.note);
    setLastNote(result.note);
    setShowPrevPass(true);
  };

  const handleResetCal = () => {
    clearSavedLipBaseline();
    const freshSim = simulateLipSeries(session.rawSamples, DEFAULT_BASELINE, sensitivity);
    const nextFrames: FaceFrame[] = session.frames.map((f, idx) => ({
      ...f,
      jawOpen: freshSim.jawOpen[idx] ?? f.jawOpen,
    }));
    onUpdateSession({
      ...session,
      prevFrames: session.frames,
      frames: nextFrames,
      calibrationRevision: session.calibrationRevision + 1,
    });
    onCalibrationApplied(nextFrames, 'Reset lip calibration to defaults.');
    setLastNote('Reset lip calibration to defaults.');
  };

  const innerW = GRAPH_W - PAD_X * 2;
  const innerH = GRAPH_H - PAD_Y * 2;
  const xFor = (i: number) =>
    PAD_X + (totalFrames <= 1 ? 0 : (i / (totalFrames - 1)) * innerW);
  const yFor = (v: number) => PAD_Y + innerH - Math.max(0, Math.min(1, v)) * innerH;

  const buildPath = (values: number[]) =>
    values
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`)
      .join(' ');

  const scrubFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || totalFrames <= 1) return;
    const rect = svg.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(rel * (totalFrames - 1));
    setPlaying(false);
    onSeekFrame(idx);
  };

  const curFrame = session.frames[clampedIdx];
  const curTruth = session.truthLabels[clampedIdx] ?? null;
  const curRaw = session.rawSamples[clampedIdx] ?? null;
  const curPredOpen = (curFrame?.jawOpen ?? 0) >= 0.055;
  const curMismatch =
    curTruth !== null &&
    ((curTruth === 'closed' && curPredOpen) ||
      (curTruth === 'open' && !curPredOpen) ||
      (curTruth === 'half' && ((curFrame?.jawOpen ?? 0) < 0.08 || (curFrame?.jawOpen ?? 0) > 0.72)));

  const flapSet = useMemo(() => new Set(stats.flapFrames), [stats.flapFrames]);
  const bandStepW = totalFrames > 1 ? innerW / totalFrames : innerW;
  const prevJawPath =
    showPrevPass && session.prevFrames && session.prevFrames.length === totalFrames
      ? buildPath(session.prevFrames.map((f) => f.jawOpen))
      : '';

  return (
    <div className="pointer-events-auto absolute inset-y-4 left-4 w-[min(560px,54vw)] z-20 flex flex-col rounded-xl border border-white/12 bg-[#121316]/95 overflow-hidden shadow-2xl">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/8 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#eceef0] whitespace-nowrap">
            Lip Compare
          </span>
          <select
            value={session.id}
            onChange={(e) => onSelectSession(e.target.value)}
            className="min-w-0 max-w-[180px] rounded border border-white/10 bg-[#1a1c21] px-2 py-0.5 text-[11px] text-[#d4d8df] focus:outline-none focus:border-[#e09f3e]"
          >
            {allSessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.frames.length}f)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onDeleteSession(session.id)}
            title="Delete saved comparison take"
            className="text-[#707784] hover:text-[#f0a09d] cursor-pointer p-1"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#a1a7b3] hover:text-[#eceef0] hover:bg-white/[0.06] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
          Close
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Recorded Source Video (paired live with 3D avatar on the right) */}
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-white/10 bg-black flex items-center justify-center">
          {videoUrl ? (
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted
              className={`h-full w-full object-contain ${
                session.source === 'camera' ? '-scale-x-100' : ''
              }`}
            />
          ) : (
            <p className="text-xs text-[#707784] px-4 text-center">
              No video clip stored for this take — lip graph comparison is still active below.
            </p>
          )}
          <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-mono-tabular text-[#eceef0]">
            f{clampedIdx}/{Math.max(0, totalFrames - 1)} · {(clampedIdx / (session.fps || KUMSENYE_FPS)).toFixed(2)}s
          </div>
          <div
            className={`pointer-events-none absolute top-2 right-2 rounded px-2 py-0.5 text-[10px] font-semibold font-mono-tabular ${
              curMismatch
                ? 'bg-[#d9534f]/90 text-white'
                : curPredOpen
                  ? 'bg-[#e09f3e]/90 text-[#111214]'
                  : 'bg-[#262a33]/90 text-[#d4d8df]'
            }`}
          >
            OUT {curPredOpen ? 'OPEN' : 'SHUT'} ({Math.round((curFrame?.jawOpen ?? 0) * 100)}%)
            {curTruth ? ` · TRUTH ${curTruth.toUpperCase()}` : ''}
          </div>
        </div>

        {/* Transport & Frame Step */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                onSeekFrame(Math.max(0, clampedIdx - 1));
              }}
              className="rounded border border-white/10 bg-white/[0.04] p-1 text-[#d4d8df] hover:border-[#e09f3e]/60 cursor-pointer"
              title="Previous frame (←)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1 rounded bg-[#e09f3e] px-2.5 py-1 text-[11px] font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer"
            >
              {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                onSeekFrame(Math.min(totalFrames - 1, clampedIdx + 1));
              }}
              className="rounded border border-white/10 bg-white/[0.04] p-1 text-[#d4d8df] hover:border-[#e09f3e]/60 cursor-pointer"
              title="Next frame (→)"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center rounded border border-white/10 bg-white/[0.03] p-0.5 text-[10px] font-mono-tabular ml-1">
              {([0.25, 0.5, 1] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`rounded px-1.5 py-0.5 cursor-pointer ${
                    speed === s ? 'bg-white/[0.12] text-[#eceef0]' : 'text-[#707784] hover:text-[#d4d8df]'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => jumpRelativeError(-1)}
              disabled={stats.errorFrames.length === 0 && stats.flapFrames.length === 0}
              className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#a1a7b3] hover:text-[#f0a09d] disabled:opacity-35 cursor-pointer"
            >
              Prev Issue
            </button>
            <button
              type="button"
              onClick={() => jumpRelativeError(1)}
              disabled={stats.errorFrames.length === 0 && stats.flapFrames.length === 0}
              className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#a1a7b3] hover:text-[#f0a09d] disabled:opacity-35 cursor-pointer"
            >
              Next Issue
            </button>
          </div>
        </div>

        {/* Live Diagnostic Summary Strip */}
        <div className="grid grid-cols-4 gap-2 text-[10px] font-mono-tabular">
          <div className="rounded-md border border-white/8 bg-white/[0.03] px-2 py-1.5">
            <div className="text-[#707784]">Accuracy</div>
            <div className="text-sm font-semibold text-[#eceef0]">
              {stats.accuracyPct !== null ? `${stats.accuracyPct}%` : '—'}
            </div>
          </div>
          <div className="rounded-md border border-white/8 bg-white/[0.03] px-2 py-1.5">
            <div className="text-[#707784]">False Open</div>
            <div className={`text-sm font-semibold ${stats.falseOpenFrames.length > 0 ? 'text-[#f0807b]' : 'text-[#6E9B7B]'}`}>
              {stats.falseOpenFrames.length}
            </div>
          </div>
          <div className="rounded-md border border-white/8 bg-white/[0.03] px-2 py-1.5">
            <div className="text-[#707784]">False Shut</div>
            <div className={`text-sm font-semibold ${stats.falseClosedFrames.length > 0 ? 'text-[#e09f3e]' : 'text-[#6E9B7B]'}`}>
              {stats.falseClosedFrames.length}
            </div>
          </div>
          <div className="rounded-md border border-white/8 bg-white/[0.03] px-2 py-1.5">
            <div className="text-[#707784]">Lip Flaps</div>
            <div className={`text-sm font-semibold ${stats.flapFrames.length > 0 ? 'text-[#f0807b]' : 'text-[#6E9B7B]'}`}>
              {stats.flapFrames.length}
            </div>
          </div>
        </div>

        {/* Lip Comparison Graph + Dual Open/Closed State Bands */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1 text-[#eceef0]">
                <span className="h-[2px] w-3 bg-[#E09F3E]" /> Output
              </span>
              <button
                type="button"
                onClick={() => setShowRawGap((v) => !v)}
                className={`inline-flex items-center gap-1 cursor-pointer ${showRawGap ? 'text-[#5EB8E0]' : 'text-[#707784]'}`}
              >
                <span className="h-[2px] w-3 bg-[#5EB8E0]" /> Raw Lip Gap
              </button>
              <button
                type="button"
                onClick={() => setShowRawJaw((v) => !v)}
                className={`inline-flex items-center gap-1 cursor-pointer ${showRawJaw ? 'text-[#A78BFA]' : 'text-[#707784]'}`}
              >
                <span className="h-[2px] w-3 bg-[#A78BFA]" /> ARKit Jaw
              </button>
              {prevJawPath && (
                <button
                  type="button"
                  onClick={() => setShowPrevPass((v) => !v)}
                  className={`inline-flex items-center gap-1 cursor-pointer ${showPrevPass ? 'text-[#a1a7b3]' : 'text-[#707784]'}`}
                >
                  <span className="h-[2px] w-3 border-t border-dashed border-[#a1a7b3]" /> Before
                </button>
              )}
            </div>
            <span className="font-mono-tabular text-[#707784]">
              {stats.labeledCount}/{totalFrames} labeled
            </span>
          </div>

          <div className="rounded-md border border-white/10 bg-[#0d0e11] overflow-hidden select-none">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
              className="w-full block cursor-crosshair"
              style={{ height: GRAPH_H }}
              preserveAspectRatio="none"
              onPointerDown={(e) => {
                setIsDraggingGraph(true);
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                scrubFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (isDraggingGraph) scrubFromClientX(e.clientX);
              }}
              onPointerUp={() => setIsDraggingGraph(false)}
              onPointerCancel={() => setIsDraggingGraph(false)}
            >
              {/* Grid lines */}
              {[0.25, 0.5, 0.75].map((g) => (
                <line
                  key={g}
                  x1={0}
                  x2={GRAPH_W}
                  y1={yFor(g)}
                  y2={yFor(g)}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 4"
                />
              ))}

              {/* Active Open/Close gate threshold lines */}
              <line
                x1={PAD_X}
                x2={GRAPH_W - PAD_X}
                y1={yFor(rawOverlay.openGapNormThreshold)}
                y2={yFor(rawOverlay.openGapNormThreshold)}
                stroke="rgba(110,155,123,0.45)"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={PAD_X}
                x2={GRAPH_W - PAD_X}
                y1={yFor(rawOverlay.closeGapNormThreshold)}
                y2={yFor(rawOverlay.closeGapNormThreshold)}
                stroke="rgba(112,119,132,0.4)"
                strokeDasharray="2 4"
                vectorEffect="non-scaling-stroke"
              />

              {/* Highlight marked range selection */}
              {rangeStart !== null && rangeEnd !== null && (
                <rect
                  x={xFor(Math.min(rangeStart, rangeEnd))}
                  y={0}
                  width={Math.max(2, Math.abs(xFor(rangeEnd) - xFor(rangeStart)))}
                  height={GRAPH_H}
                  fill="rgba(94,184,224,0.1)"
                />
              )}

              {/* Chatter flap highlight ticks */}
              {stats.flapFrames.map((idx) => (
                <line
                  key={`flap-${idx}`}
                  x1={xFor(idx)}
                  x2={xFor(idx)}
                  y1={0}
                  y2={GRAPH_H}
                  stroke="rgba(240,128,123,0.32)"
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              {/* Previous pass ghost curve */}
              {prevJawPath && (
                <path
                  d={prevJawPath}
                  fill="none"
                  stroke="#a1a7b3"
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                  strokeOpacity={0.65}
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {/* Raw ARKit jawOpen */}
              {showRawJaw && (
                <path
                  d={buildPath(rawOverlay.rawJawNorm)}
                  fill="none"
                  stroke="#A78BFA"
                  strokeWidth={1.2}
                  strokeOpacity={0.65}
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {/* Raw 5-pair inner lip gap */}
              {showRawGap && (
                <path
                  d={buildPath(rawOverlay.lipGapNorm)}
                  fill="none"
                  stroke="#5EB8E0"
                  strokeWidth={1.4}
                  strokeOpacity={0.82}
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {/* Output jawOpen curve */}
              <path
                d={buildPath(session.frames.map((f) => f.jawOpen))}
                fill="none"
                stroke="#E09F3E"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />

              {/* Playhead */}
              <line
                x1={xFor(clampedIdx)}
                x2={xFor(clampedIdx)}
                y1={0}
                y2={GRAPH_H}
                stroke="#ECEEF0"
                strokeWidth={1.4}
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Dual State Strips: Output vs Should Be vs Mismatch */}
            <div className="border-t border-white/8 px-1.5 py-1.5 space-y-1 text-[9px] font-mono-tabular text-[#707784]">
              <div className="flex items-center gap-1.5">
                <span className="w-11 shrink-0">Output</span>
                <svg viewBox={`0 0 ${GRAPH_W} 6`} className="flex-1 h-[6px]" preserveAspectRatio="none">
                  {session.frames.map((f, i) => {
                    const isOpen = f.jawOpen >= 0.055;
                    return (
                      <rect
                        key={i}
                        x={xFor(i) - bandStepW * 0.5}
                        y={0}
                        width={Math.max(1, bandStepW + 0.5)}
                        height={6}
                        fill={flapSet.has(i) ? '#f0807b' : isOpen ? '#E09F3E' : '#1f232b'}
                      />
                    );
                  })}
                </svg>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-11 shrink-0">Truth</span>
                <svg viewBox={`0 0 ${GRAPH_W} 6`} className="flex-1 h-[6px]" preserveAspectRatio="none">
                  {session.frames.map((_, i) => {
                    const t = session.truthLabels[i] ?? null;
                    if (!t) return null;
                    return (
                      <rect
                        key={i}
                        x={xFor(i) - bandStepW * 0.5}
                        y={0}
                        width={Math.max(1, bandStepW + 0.5)}
                        height={6}
                        fill={t === 'open' ? '#6E9B7B' : t === 'half' ? '#A78BFA' : '#5E92B8'}
                      />
                    );
                  })}
                </svg>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-11 shrink-0">Error</span>
                <svg viewBox={`0 0 ${GRAPH_W} 5`} className="flex-1 h-[5px]" preserveAspectRatio="none">
                  {stats.falseOpenFrames.map((i) => (
                    <rect
                      key={`fo-${i}`}
                      x={xFor(i) - bandStepW * 0.5}
                      y={0}
                      width={Math.max(1.5, bandStepW + 0.5)}
                      height={5}
                      fill="#f0807b"
                    />
                  ))}
                  {stats.falseClosedFrames.map((i) => (
                    <rect
                      key={`fc-${i}`}
                      x={xFor(i) - bandStepW * 0.5}
                      y={0}
                      width={Math.max(1.5, bandStepW + 0.5)}
                      height={5}
                      fill="#E09F3E"
                    />
                  ))}
                </svg>
              </div>
            </div>
          </div>

          {curRaw && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#707784]">
              <span>gap {curRaw.lipGapRatio.toFixed(3)} · area {curRaw.lipAreaRatio.toFixed(3)}</span>
              <span>ARKit jaw {curRaw.rawJaw.toFixed(2)} · close {curRaw.mouthClose.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Live Openness, Rest Floor & Hold Lock Tuning */}
        <div className="rounded-lg border border-white/8 bg-white/[0.025] p-2.5 space-y-2 text-[10px]">
          <div className="flex items-center gap-2 text-[#a1a7b3]">
            <span className="w-16 shrink-0">Openness</span>
            <input
              type="range"
              min={0.35}
              max={2.0}
              step={0.05}
              value={activeBaseline.jawGain ?? 0.92}
              onChange={(e) => applyTuningPatch({ jawGain: Number(e.target.value) })}
              className="studio-slider flex-1"
            />
            <span className="font-mono-tabular w-9 text-right text-[#eceef0]">
              {(activeBaseline.jawGain ?? 0.92).toFixed(2)}×
            </span>
          </div>
          <div className="flex items-center gap-2 text-[#a1a7b3]">
            <span className="w-16 shrink-0">Closed Floor</span>
            <input
              type="range"
              min={0}
              max={0.38}
              step={0.01}
              value={activeBaseline.restGapFloor ?? 0.08}
              onChange={(e) => applyTuningPatch({ restGapFloor: Number(e.target.value) })}
              className="studio-slider flex-1"
            />
            <span className="font-mono-tabular w-9 text-right text-[#eceef0]">
              {Math.round((activeBaseline.restGapFloor ?? 0.08) * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-2 text-[#a1a7b3]">
            <span className="w-16 shrink-0">Hold Lock</span>
            <input
              type="range"
              min={0.01}
              max={0.12}
              step={0.005}
              value={activeBaseline.holdSnap ?? 0.045}
              onChange={(e) => applyTuningPatch({ holdSnap: Number(e.target.value) })}
              className="studio-slider flex-1"
            />
            <span className="font-mono-tabular w-9 text-right text-[#eceef0]">
              {Math.round((activeBaseline.holdSnap ?? 0.045) * 100)}%
            </span>
          </div>
        </div>

        {/* Fast Ground-Truth Labeling Controls */}
        <div className="rounded-lg border border-white/8 bg-white/[0.025] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-[#a1a7b3]">
            <span>Mark what your mouth actually did</span>
            <span className="font-mono-tabular text-[#707784]">C / H / O / [ ]</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => setLabelAt(clampedIdx, 'closed')}
              className={`rounded border px-1.5 py-1 font-medium cursor-pointer ${
                curTruth === 'closed'
                  ? 'border-[#5E92B8] bg-[#5E92B8]/25 text-[#eceef0]'
                  : 'border-white/10 bg-white/[0.03] text-[#d4d8df] hover:border-[#5E92B8]/60'
              }`}
            >
              Closed (C)
            </button>
            <button
              type="button"
              onClick={() => setLabelAt(clampedIdx, 'half')}
              className={`rounded border px-1.5 py-1 font-medium cursor-pointer ${
                curTruth === 'half'
                  ? 'border-[#A78BFA] bg-[#A78BFA]/25 text-[#eceef0]'
                  : 'border-white/10 bg-white/[0.03] text-[#d4d8df] hover:border-[#A78BFA]/60'
              }`}
            >
              Parted (H)
            </button>
            <button
              type="button"
              onClick={() => setLabelAt(clampedIdx, 'open')}
              className={`rounded border px-1.5 py-1 font-medium cursor-pointer ${
                curTruth === 'open'
                  ? 'border-[#6E9B7B] bg-[#6E9B7B]/25 text-[#eceef0]'
                  : 'border-white/10 bg-white/[0.03] text-[#d4d8df] hover:border-[#6E9B7B]/60'
              }`}
            >
              Open (O)
            </button>
            <button
              type="button"
              onClick={() => setLabelAt(clampedIdx, null)}
              className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-1 text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
            >
              Clear (U)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => setRangeStart(clampedIdx)}
              className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
            >
              In {rangeStart !== null ? `f${rangeStart}` : '([)'}
            </button>
            <button
              type="button"
              onClick={() => setRangeEnd(clampedIdx)}
              className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
            >
              Out {rangeEnd !== null ? `f${rangeEnd}` : '(])'}
            </button>
            {rangeStart !== null && rangeEnd !== null && (
              <>
                <button
                  type="button"
                  onClick={() => setLabelRange(rangeStart, rangeEnd, 'closed')}
                  className="rounded bg-[#5E92B8]/25 border border-[#5E92B8]/50 px-2 py-1 text-[#d4d8df] hover:bg-[#5E92B8]/35 cursor-pointer"
                >
                  Span Shut
                </button>
                <button
                  type="button"
                  onClick={() => setLabelRange(rangeStart, rangeEnd, 'half')}
                  className="rounded bg-[#A78BFA]/25 border border-[#A78BFA]/50 px-2 py-1 text-[#d4d8df] hover:bg-[#A78BFA]/35 cursor-pointer"
                >
                  Span Parted
                </button>
                <button
                  type="button"
                  onClick={() => setLabelRange(rangeStart, rangeEnd, 'open')}
                  className="rounded bg-[#6E9B7B]/25 border border-[#6E9B7B]/50 px-2 py-1 text-[#d4d8df] hover:bg-[#6E9B7B]/35 cursor-pointer"
                >
                  Span Open
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setLabelRange(0, totalFrames - 1, 'closed')}
              className="ml-auto rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#5E92B8] hover:border-[#5E92B8]/60 cursor-pointer"
              title="Use when you kept your mouth completely still/closed for the entire clip"
            >
              All Closed
            </button>
            <button
              type="button"
              onClick={() => setLabelRange(0, totalFrames - 1, null)}
              className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[#707784] hover:text-[#f0a09d] cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </div>

        {/* Calibration Pass History */}
        {session.accuracyHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono-tabular text-[#a1a7b3]">
            <span className="text-[#707784]">Passes:</span>
            {session.accuracyHistory.map((p, idx) => (
              <span key={p.timestamp} className="inline-flex items-center gap-1">
                {idx > 0 && <span className="text-[#707784]">→</span>}
                <span className={idx === session.accuracyHistory.length - 1 ? 'text-[#6E9B7B] font-semibold' : ''}>
                  #{p.pass} {p.accuracyPct}% ({p.flaps}f)
                </span>
              </span>
            ))}
          </div>
        )}

        {lastNote && (
          <p className="text-[11px] text-[#e09f3e] leading-snug">{lastNote}</p>
        )}
      </div>

      {/* Action Footer */}
      <div className="border-t border-white/8 px-3.5 py-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={handleCalibrate}
          disabled={stats.labeledCount < 2 || busyReanalyzing}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] disabled:opacity-40 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Calibrate from Labels
        </button>
        <button
          type="button"
          onClick={() => onReanalyzeVideo(session)}
          disabled={!session.videoBlob || busyReanalyzing}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] disabled:opacity-35 cursor-pointer whitespace-nowrap"
          title="Re-run real MediaPipe tracking over this video with the updated calibration"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busyReanalyzing ? 'animate-spin' : ''}`} />
          {reanalyzeProgress ? reanalyzeProgress : 'Re-Run'}
        </button>
        <button
          type="button"
          onClick={handleResetCal}
          disabled={busyReanalyzing}
          className="rounded-md border border-white/10 bg-white/[0.03] p-2 text-[#707784] hover:text-[#eceef0] cursor-pointer"
          title="Reset lip calibration to defaults"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
