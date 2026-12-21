import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Sparkles } from 'lucide-react';
import type { BinaryAsset } from '../lib/stageAssetStore';
import { decodeCompactLandmarks, drawTrackedSkeletonOverlay } from '../lib/poseTracker';
import {
  auditAndRepairSingleFrameFlips,
  eulerGeodesicAngleDeg,
  scaleRotationDeg,
} from '../lib/rotationSpace';
import type { AnatomyGateReport, SavedDanceEntry, ScanHudState } from '../types/danceBrain';
import type { BodyBoneEulerMap, BodyBoneName, CastHead, FaceFrame } from '../types/kumsenye';
import type { LightingRigConfig } from './LightingControlPanel';
import { StreamScanPlayer } from './StreamScanPlayer';
import { VSplatStage } from './VSplatStage';

interface LiveSideBySideProps {
  castHead: CastHead;
  vsplatFile: BinaryAsset | null;
  idleFile: BinaryAsset | null;
  /** Optional live StreamScanPlayer refs & HUD (during active capture/scan) */
  scanVideoRef?: RefObject<HTMLVideoElement | null>;
  scanOverlayRef?: RefObject<HTMLCanvasElement | null>;
  scanHud?: ScanHudState | null;
  scanSrc?: string | null;
  scanCrossOrigin?: '' | 'anonymous' | 'use-credentials';
  onVideoError?: (msg: string) => void;
  /** Live body pose & pelvis translation during streaming */
  liveBodyPose?: BodyBoneEulerMap | null;
  livePelvisT?: [number, number, number] | null;
  liveFaceSample?: FaceFrame;
  /** Playback mode when inspecting a stored clip in Compare view */
  playbackEntry?: SavedDanceEntry | null;
  playbackFrame?: number;
  /** Optional bone highlight pulse triggered during live audit/correction */
  highlightBones?: BodyBoneName[];
  /** Live SW error telemetry if measured */
  liveErrorSw?: number | null;
  xrayViewMode?: boolean;
  lightingConfig?: LightingRigConfig;
  anatomyGate?: AnatomyGateReport | null;
  proofVideoUrl?: string | null;
  onCloseScan?: () => void;
}

const NEUTRAL_FACE: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };

export function LiveSideBySide({
  castHead,
  vsplatFile,
  idleFile,
  scanVideoRef,
  scanOverlayRef,
  scanHud,
  scanSrc,
  scanCrossOrigin,
  onVideoError,
  liveBodyPose,
  livePelvisT,
  liveFaceSample = NEUTRAL_FACE,
  playbackEntry,
  playbackFrame = 0,
  highlightBones = [],
  liveErrorSw = null,
  xrayViewMode = false,
  lightingConfig,
  anatomyGate = null,
  proofVideoUrl = null,
  onCloseScan,
}: LiveSideBySideProps) {
  const [showFirstPassGhost, setShowFirstPassGhost] = useState(false);
  const [measuredLagMs, setMeasuredLagMs] = useState(0);
  const [measuredFps, setMeasuredFps] = useState(24);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const proofVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastFrameStampRef = useRef<number>(performance.now());
  const fpsAccumRef = useRef<{ frames: number; t0: number }>({ frames: 0, t0: performance.now() });

  const isLiveScan = Boolean(scanVideoRef && scanOverlayRef);

  // Measure honest FPS & source-to-rig frame lag
  useEffect(() => {
    const now = performance.now();
    const dt = now - lastFrameStampRef.current;
    lastFrameStampRef.current = now;

    if (scanVideoRef?.current && scanHud) {
      const vidMs = scanVideoRef.current.currentTime * 1000;
      const rigMs = (scanHud.frameIndex / 24) * 1000;
      setMeasuredLagMs(Math.round(Math.abs(vidMs - rigMs)));
    } else if (dt > 0 && dt < 250) {
      setMeasuredLagMs(Math.round(Math.max(0, dt - 41.6)));
    }

    fpsAccumRef.current.frames += 1;
    const elapsed = now - fpsAccumRef.current.t0;
    if (elapsed >= 800) {
      setMeasuredFps(Math.round((fpsAccumRef.current.frames * 1000) / elapsed));
      fpsAccumRef.current = { frames: 0, t0: now };
    }
  }, [scanHud?.frameIndex, playbackFrame, liveBodyPose, scanVideoRef, scanHud]);

  // Keep optional proof source video frame-locked to playbackFrame / clip fps
  useEffect(() => {
    if (isLiveScan || !proofVideoUrl) return;
    const vid = proofVideoRef.current;
    if (!vid) return;
    const clipFps = playbackEntry?.rig?.fps && playbackEntry.rig.fps > 0 ? playbackEntry.rig.fps : 24;
    const targetSec = Math.max(0, playbackFrame / clipFps);
    if (Math.abs(vid.currentTime - targetSec) > 0.04) {
      vid.currentTime = targetSec;
    }
  }, [isLiveScan, proofVideoUrl, playbackEntry?.rig?.fps, playbackFrame]);

  // Draw stored 33-landmark source skeleton on Left pane when in playbackEntry compare mode
  const playbackCompact = useMemo(() => {
    if (!playbackEntry?.previewLandmarks || playbackEntry.previewLandmarks.length === 0) return null;
    const idx = Math.min(playbackEntry.previewLandmarks.length - 1, Math.max(0, playbackFrame));
    return playbackEntry.previewLandmarks[idx] ?? null;
  }, [playbackEntry, playbackFrame]);

  useEffect(() => {
    if (isLiveScan) return;
    const canvas = sourceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const decoded = decodeCompactLandmarks(playbackCompact);
    const lowConfidence = new Set<number>();
    if (decoded) {
      decoded.forEach((pt, idx) => {
        if ((pt.visibility ?? 1) < 0.55) lowConfidence.add(idx);
      });
    }
    drawTrackedSkeletonOverlay(
      ctx,
      canvas.width,
      canvas.height,
      decoded,
      playbackEntry?.framing ?? 'full',
      false,
      lowConfidence.size > 0 ? lowConfidence : undefined
    );
  }, [isLiveScan, playbackCompact, playbackEntry?.framing]);

  // Active right-pane character pose (supports optional "First Pass" ghost comparison)
  const rightPose = useMemo((): {
    bodyPose: BodyBoneEulerMap | null;
    pelvisT: [number, number, number] | null;
    roundDeltaDeg: number | null;
  } => {
    if (isLiveScan) {
      return {
        bodyPose: liveBodyPose ?? null,
        pelvisT: livePelvisT ?? null,
        roundDeltaDeg: null,
      };
    }
    if (!playbackEntry || playbackEntry.rig.frames.length === 0) {
      return { bodyPose: null, pelvisT: null, roundDeltaDeg: null };
    }
    const idx = Math.min(playbackEntry.rig.frames.length - 1, Math.max(0, playbackFrame));
    const finalFrame = playbackEntry.rig.frames[idx];
    const finalPose = finalFrame?.body ?? null;
    const pelvisT =
      (finalFrame as unknown as { __pelvisT?: [number, number, number] })?.__pelvisT ?? null;

    // Optional First Pass ghost comparison in rotation space if rounds exist with distinct per-bone gains
    if (showFirstPassGhost && playbackEntry.rounds.length > 1 && finalPose) {
      const r1Gains = playbackEntry.rounds[0].gains ?? {};
      const finalGains = playbackEntry.gains ?? {};
      const ghostPose: BodyBoneEulerMap = {};
      for (const bone of Object.keys(finalPose) as BodyBoneName[]) {
        const e = finalPose[bone];
        if (!e) continue;
        const gFinal = Math.max(0.25, finalGains[bone] ?? 1);
        const gFirst = r1Gains[bone] ?? 1;
        ghostPose[bone] = scaleRotationDeg(e, gFirst / gFinal, 165);
      }
      let sumDeg = 0;
      let cnt = 0;
      for (const bone of Object.keys(finalPose) as BodyBoneName[]) {
        const g = ghostPose[bone];
        const f = finalPose[bone];
        if (!g || !f) continue;
        sumDeg += eulerGeodesicAngleDeg(g, f);
        cnt += 1;
      }
      return { bodyPose: ghostPose, pelvisT, roundDeltaDeg: cnt > 0 ? sumDeg / cnt : 0 };
    }

    return { bodyPose: finalPose, pelvisT, roundDeltaDeg: null };
  }, [isLiveScan, liveBodyPose, livePelvisT, playbackEntry, playbackFrame, showFirstPassGhost]);

  const effectiveErrSw = liveErrorSw ?? playbackEntry?.bestScore ?? null;
  const flipAudit = useMemo(() => {
    if (playbackEntry?.bendCheck?.flipAudit) return playbackEntry.bendCheck.flipAudit;
    if (playbackEntry?.preservation?.flipAudit) return playbackEntry.preservation.flipAudit;
    if (!playbackEntry?.rig?.frames || playbackEntry.rig.frames.length < 3) return null;
    // Read-only audit so imported MOVES clips never hide single-frame flips
    return auditAndRepairSingleFrameFlips(playbackEntry.rig.frames, { repair: false }).report;
  }, [playbackEntry]);

  return (
    <div className="w-full h-full flex flex-col gap-2.5">
      {/* Split viewport: Left Source + Skeleton · Right Character Performing */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
        {/* LEFT PANE: Source Video + 33-Landmark Skeleton */}
        <div className="relative rounded-lg border border-white/10 bg-[#090a0c] overflow-hidden flex flex-col justify-center min-h-[260px]">
          {isLiveScan && scanVideoRef && scanOverlayRef ? (
            <StreamScanPlayer
              videoRef={scanVideoRef}
              overlayRef={scanOverlayRef}
              hud={scanHud ?? null}
              src={scanSrc}
              crossOrigin={scanCrossOrigin}
              maxHeightClass="h-full max-h-full"
              onVideoError={onVideoError}
            />
          ) : (
            <div className="relative w-full h-full flex items-center justify-center bg-[#090a0c]">
              {proofVideoUrl && (
                <video
                  ref={proofVideoRef}
                  src={proofVideoUrl}
                  muted
                  playsInline
                  preload="auto"
                  className="absolute inset-0 w-full h-full object-contain"
                />
              )}
              <canvas
                ref={sourceCanvasRef}
                width={640}
                height={480}
                className="relative z-10 w-full h-full object-contain pointer-events-none"
              />
              {!playbackCompact && !proofVideoUrl && (
                <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-[#707784]">
                  No source video or 33-landmark track stored for this clip — drop the source .mp4 to measure live mimicry
                </div>
              )}
            </div>
          )}
          <div className="pointer-events-none absolute top-2.5 left-3 z-20 text-[10px] font-mono-tabular text-[#cfd4dc] bg-black/65 px-2 py-0.5 rounded">
            {proofVideoUrl ? 'SOURCE VIDEO · FRAME-LOCKED' : 'SOURCE · 33 LANDMARKS'}
          </div>
        </div>

        {/* RIGHT PANE: Character Performing in Real Time + Bone Correction Halos */}
        <div className="relative rounded-lg border border-white/10 bg-[#0c0d0f] overflow-hidden min-h-[260px]">
          <VSplatStage
            head={castHead}
            sample={liveFaceSample}
            bodyPose={rightPose.bodyPose}
            pelvisT={rightPose.pelvisT}
            gain={2.0}
            vsplatFile={vsplatFile}
            idleFile={idleFile}
            cameraMode={xrayViewMode ? 'face' : 'body'}
            showOralRig={true}
            xrayViewMode={xrayViewMode}
            highlightBones={highlightBones}
            lightingConfig={lightingConfig}
          />
          <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2">
            <span className="text-[10px] font-mono-tabular text-[#eceef0] bg-black/65 px-2 py-0.5 rounded">
              {castHead.name.toUpperCase()} · {showFirstPassGhost ? 'FIRST PASS GHOST' : 'PERFORMING'}
            </span>
            {anatomyGate?.flaggedFrames.includes(playbackFrame) && (
              <span className="text-[10px] font-mono-tabular font-semibold text-[#ffb0b0] bg-[#4a1616]/90 border border-[#f08080]/50 px-2 py-0.5 rounded">
                ANATOMY FAIL · f{playbackFrame}
              </span>
            )}
            {highlightBones.length > 0 && (
              <span className="text-[10px] font-mono-tabular text-[#f5cb84] bg-[#2a1f0c]/85 px-2 py-0.5 rounded">
                correcting {highlightBones.slice(0, 3).join(', ')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Honest Frame-Locked Telemetry Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/8 bg-[#15171b] px-3.5 py-2 text-[11px] font-mono-tabular text-[#a1a7b3]">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            LAG <strong className="text-[#eceef0]">+{measuredLagMs} ms</strong>
          </span>
          <span>
            RATE <strong className="text-[#eceef0]">{measuredFps} fps</strong>
          </span>
          <span>
            SW ERROR{' '}
            <strong className={effectiveErrSw !== null && effectiveErrSw <= 0.14 ? 'text-[#6ec382]' : 'text-[#e09f3e]'}>
              {effectiveErrSw !== null ? `${effectiveErrSw.toFixed(3)} SW` : 'UNMEASURED'}
            </strong>
          </span>
          {flipAudit && (
            <span>
              FLIPS{' '}
              <strong className={flipAudit.totalFlipsFound === flipAudit.totalFlipsRepaired ? 'text-[#6ec382]' : 'text-[#f08080]'}>
                {flipAudit.totalFlipsFound} found / {flipAudit.totalFlipsRepaired} repaired
              </strong>
            </span>
          )}
          {anatomyGate && (
            <span>
              ANATOMY{' '}
              <strong className={anatomyGate.status === 'CLEAN' ? 'text-[#6ec382]' : 'text-[#f08080]'}>
                {anatomyGate.status === 'CLEAN' ? 'CLEAN' : `FAIL (${anatomyGate.totalViolations})`}
              </strong>
            </span>
          )}
          {rightPose.roundDeltaDeg !== null && (
            <span className="text-[#f5cb84]">
              Pass-1 delta {rightPose.roundDeltaDeg.toFixed(1)}°
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {playbackEntry && playbackEntry.rounds.length > 1 && (
            <button
              type="button"
              onClick={() => setShowFirstPassGhost((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-medium cursor-pointer transition-colors ${
                showFirstPassGhost
                  ? 'bg-[#e09f3e] text-[#111214]'
                  : 'border border-white/12 text-[#cfd4dc] hover:bg-white/[0.06]'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {showFirstPassGhost ? 'Showing First Pass' : 'First Pass Ghost'}
            </button>
          )}
          {onCloseScan && (
            <button
              type="button"
              onClick={onCloseScan}
              className="rounded border border-white/12 px-2.5 py-1 text-[10px] text-[#c7cbd3] hover:bg-white/[0.08] cursor-pointer"
            >
              Close Scan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
