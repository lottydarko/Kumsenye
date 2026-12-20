import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Film, Pause, Play, X, XCircle } from 'lucide-react';
import { getBehaviorCategory } from '../data/behaviorCategories';
import { buildArchiveStreamUrl, pickSmallestAdequateMp4 } from '../lib/archiveClient';
import { decodeCompactLandmarks, drawTrackedSkeletonOverlay } from '../lib/poseTracker';
import { KUMSENYE_FPS } from '../types/kumsenye';
import type { SavedDanceEntry } from '../types/danceBrain';

interface LibrarySkeletonModalProps {
  entry: SavedDanceEntry;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export function LibrarySkeletonModal({ entry, onClose }: LibrarySkeletonModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoStatus, setVideoStatus] = useState<string>('Preparing source stream…');
  const [videoError, setVideoError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const [frameIdx, setFrameIdx] = useState(0);

  const isLocalSource =
    entry.archiveUrl === 'local-upload' || entry.sourceIdentifier.startsWith('local-');
  const isSequence = entry.archiveUrl === 'local-sequence';
  const startSec = entry.rig.source.segmentStartSec ?? 0;
  const totalFrames = Math.max(
    1,
    entry.previewLandmarks?.length ?? entry.rig.frames.length
  );
  const hasSavedSkeleton = Boolean(entry.previewLandmarks && entry.previewLandmarks.length > 0);
  const cat = getBehaviorCategory(entry.category);

  const decodedFrames = useMemo(
    () => (entry.previewLandmarks ?? []).map((f) => decodeCompactLandmarks(f)),
    [entry.previewLandmarks]
  );

  const currentLandmarks = decodedFrames[frameIdx] ?? null;
  const detectedCount = useMemo(
    () => decodedFrames.filter((f) => Boolean(f)).length,
    [decodedFrames]
  );

  // Resolve Archive stream URL if this entry came from Archive.org
  useEffect(() => {
    let alive = true;
    let createdBlob: string | null = null;
    if (isLocalSource) {
      setVideoStatus('Local clip — select the original video file to overlay, or scrub the stored skeleton below.');
      return () => {
        if (createdBlob) URL.revokeObjectURL(createdBlob);
      };
    }
    if (isSequence) {
      setVideoStatus('Assembled sequence — no single source video.');
      return () => {};
    }

    (async () => {
      try {
        setVideoStatus('Resolving Archive.org stream URL…');
        const choice = await pickSmallestAdequateMp4(entry.sourceIdentifier);
        if (!alive) return;
        const url = buildArchiveStreamUrl(choice);
        setVideoUrl(url);
        setVideoError(null);
        setVideoStatus(`STREAMING · ${choice.name}`);
      } catch (err) {
        if (!alive) return;
        setVideoError(
          err instanceof Error ? err.message : 'Could not resolve Archive stream for playback.'
        );
        setVideoStatus('Video stream unavailable — showing stored skeleton track only.');
      }
    })();

    return () => {
      alive = false;
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [entry.sourceIdentifier, isLocalSource, isSequence]);

  // Revoke any user-selected local blob URL on unmount
  const urlRef = useRef<string | null>(null);
  urlRef.current = videoUrl;
  useEffect(() => {
    return () => {
      if (urlRef.current?.startsWith('blob:')) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  // Playback clock locked at 24 fps
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastMs = performance.now();
    let acc = 0;
    const stepMs = 1000 / KUMSENYE_FPS;

    const tick = (now: number) => {
      acc += now - lastMs;
      lastMs = now;
      if (acc >= stepMs) {
        const steps = Math.floor(acc / stepMs);
        acc -= steps * stepMs;
        setFrameIdx((prev) => (prev + steps) % totalFrames);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, totalFrames]);

  // Sync video element to frameIdx
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl || video.readyState < 1) return;
    const target = Math.max(0, Math.min(Math.max(0, video.duration - 0.05), startSec + frameIdx / KUMSENYE_FPS));
    if (Math.abs(video.currentTime - target) > 0.045) {
      video.currentTime = target;
    }
  }, [frameIdx, startSec, videoUrl]);

  // Paint the honest stored 33-landmark skeleton for the active frame
  useEffect(() => {
    const ov = overlayRef.current;
    if (!ov) return;
    const video = videoRef.current;
    const w = video && video.videoWidth > 0 ? video.videoWidth : 640;
    const h = video && video.videoHeight > 0 ? video.videoHeight : 360;
    if (ov.width !== w || ov.height !== h) {
      ov.width = w;
      ov.height = h;
    }
    const ctx = ov.getContext('2d');
    if (!ctx) return;
    drawTrackedSkeletonOverlay(ctx, w, h, currentLandmarks, entry.framing, false);
  }, [currentLandmarks, entry.framing, frameIdx, videoUrl]);

  const verdictIsKept = entry.status === 'learned' || entry.status === 'scored';
  const verdictLabel = `${verdictIsKept ? 'KEPT' : 'REFERENCE'} — ${(totalFrames / KUMSENYE_FPS).toFixed(1)}s ${cat.shortLabel.toLowerCase()}, ${entry.detectionPct.toFixed(1)}% det`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Playback with skeleton for ${entry.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-white/12 bg-[#14161a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: cat.accentHex }}
              />
              <h3 className="truncate font-display text-sm font-semibold text-[#eceef0]">
                {entry.name}
              </h3>
            </div>
            <div className="truncate font-mono-tabular text-[10px] text-[#707784]">
              {entry.sourceTitle} · {entry.framing} · {videoStatus}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#a1a7b3] hover:bg-white/10 hover:text-[#eceef0] cursor-pointer"
            aria-label="Close playback"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Video + Skeleton viewport */}
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          {videoUrl && (
            <video
              ref={videoRef}
              src={videoUrl}
              muted
              playsInline
              preload="auto"
              onError={() => {
                const code = videoRef.current?.error?.code;
                setVideoError(
                  `Source video could not decode/stream (media error${code ? ` ${code}` : ''}). Showing stored skeleton only.`
                );
              }}
              className="h-full w-full object-contain"
            />
          )}
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />

          {/* Verdict Badge */}
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold backdrop-blur-sm ${
                verdictIsKept
                  ? 'border-[#6ec382]/65 bg-[#0d2714]/90 text-[#9bf0af]'
                  : 'border-[#e09f3e]/65 bg-[#2d1f0a]/90 text-[#f6d18a]'
              }`}
            >
              {verdictIsKept ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              {verdictLabel}
            </span>
          </div>

          {/* Honest no-detection / legacy notice */}
          {!hasSavedSkeleton && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
              <div className="rounded-md border border-white/15 bg-black/80 px-3 py-2 text-center text-xs text-[#a1a7b3]">
                This clip was saved before per-frame skeleton storage was added. Re-scan it to store its 33-landmark overlay.
              </div>
            </div>
          )}

          {hasSavedSkeleton && !currentLandmarks && (
            <div className="pointer-events-none absolute top-3 right-3 rounded border border-[#d46262]/60 bg-[#311010]/90 px-2 py-0.5 font-mono-tabular text-[10px] text-[#ffb3b3]">
              NO DETECTION ON FRAME {frameIdx}
            </div>
          )}

          {videoError && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-md border border-[#e09f3e]/45 bg-[#261a08]/90 px-3 py-1.5 text-[11px] text-[#f5d59c] flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{videoError}</span>
            </div>
          )}
        </div>

        {/* Transport & Scrubber */}
        <div className="space-y-2.5 border-t border-white/8 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] cursor-pointer"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <span className="font-mono-tabular text-[11px] text-[#eceef0]">
                {formatClock(startSec + frameIdx / KUMSENYE_FPS)} · f {frameIdx + 1} / {totalFrames}
              </span>
              {hasSavedSkeleton && (
                <span className="font-mono-tabular text-[10px] text-[#707784]">
                  ({detectedCount}/{totalFrames} detected)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mp4,.webm,.mov"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (videoUrl?.startsWith('blob:')) URL.revokeObjectURL(videoUrl);
                    setVideoUrl(URL.createObjectURL(f));
                    setVideoError(null);
                    setVideoStatus(`LOCAL FILE · ${f.name}`);
                  }
                  e.target.value = '';
                }}
              />
              {isLocalSource && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
                >
                  <Film className="h-3 w-3 text-[#e09f3e]" />
                  {videoUrl ? 'Change Video' : 'Attach Source Video'}
                </button>
              )}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={frameIdx}
            onChange={(e) => {
              setPlaying(false);
              setFrameIdx(Number(e.target.value) || 0);
            }}
            className="w-full accent-[#e09f3e] cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
}
