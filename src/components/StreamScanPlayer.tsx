import { AlertTriangle, CheckCircle2, Radio, RefreshCw, XCircle } from 'lucide-react';
import type { RefObject } from 'react';
import type { ScanHudState, ScanStatus } from '../types/danceBrain';

interface StreamScanPlayerProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  overlayRef: RefObject<HTMLCanvasElement | null>;
  hud: ScanHudState | null;
  src?: string | null;
  crossOrigin?: '' | 'anonymous' | 'use-credentials';
  controls?: boolean;
  maxHeightClass?: string;
  onLoadedMetadata?: (durationSec: number) => void;
  onVideoError?: (message: string) => void;
}

function formatScanClock(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

const STATUS_META: Record<ScanStatus, { label: string; badgeClass: string }> = {
  idle: {
    label: 'IDLE',
    badgeClass: 'border-white/15 bg-black/70 text-[#a1a7b3]',
  },
  streaming: {
    label: 'STREAMING',
    badgeClass: 'border-[#5ea3d9]/50 bg-[#0d2233]/85 text-[#9ed0f5]',
  },
  fallback: {
    label: 'FALLBACK BLOB',
    badgeClass: 'border-[#e09f3e]/50 bg-[#2c210e]/85 text-[#f3cb89]',
  },
  tracking: {
    label: 'TRACKING',
    badgeClass: 'border-[#e09f3e]/60 bg-[#2a1f0c]/85 text-[#f5c775]',
  },
  kept: {
    label: 'KEPT',
    badgeClass: 'border-[#6ec382]/60 bg-[#102917]/90 text-[#8ee3a2]',
  },
  rejected: {
    label: 'REJECTED',
    badgeClass: 'border-[#d46262]/60 bg-[#2e1212]/90 text-[#f5a4a4]',
  },
  error: {
    label: 'STREAM ERROR',
    badgeClass: 'border-[#d46262]/65 bg-[#341111]/90 text-[#ffb0b0]',
  },
};

export function StreamScanPlayer({
  videoRef,
  overlayRef,
  hud,
  src,
  crossOrigin,
  controls = false,
  maxHeightClass = 'max-h-[340px]',
  onLoadedMetadata,
  onVideoError,
}: StreamScanPlayerProps) {
  const status: ScanStatus = hud?.status ?? 'idle';
  const meta = STATUS_META[status];
  const pctScanned = Math.max(0, Math.min(100, hud?.pctScanned ?? 0));
  const detPct = Math.max(0, Math.min(100, hud?.detectionPct ?? 0));
  const hasVerdict = Boolean(hud?.verdictBadge);
  const showErrorOverlay = Boolean(hud?.errorMessage) && (status === 'error' || status === 'fallback');

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-white/12 bg-black aspect-video w-full ${maxHeightClass}`}
    >
      <video
        ref={videoRef}
        src={src ?? undefined}
        crossOrigin={crossOrigin}
        controls={controls}
        muted
        playsInline
        preload="auto"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (onLoadedMetadata && Number.isFinite(d) && d > 0) onLoadedMetadata(d);
        }}
        onError={() => {
          if (!onVideoError) return;
          const code = videoRef.current?.error?.code;
          onVideoError(`Stream could not start (${code ? `media error ${code}` : 'network/decode error'}).`);
        }}
        className="h-full w-full object-contain"
      />
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
      />

      {/* Top HUD: item title + live status pill */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/85 via-black/50 to-transparent px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-[#f4f5f7]" title={hud.identifier}>
              {hud.title}
            </div>
            <div className="truncate font-mono-tabular text-[10px] text-[#c7cbd3]">
              {hud.statusMessage}
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold tracking-wide ${meta.badgeClass}`}
          >
            {status === 'streaming' && <Radio className="h-3 w-3 animate-pulse" />}
            {(status === 'tracking' || status === 'fallback') && (
              <RefreshCw className="h-2.5 w-2.5 animate-spin" />
            )}
            {status === 'kept' && <CheckCircle2 className="h-3 w-3" />}
            {(status === 'rejected' || status === 'error') && <XCircle className="h-3 w-3" />}
            {meta.label}
          </span>
        </div>
      )}

      {/* Verdict Badge directly on the player when scan finishes */}
      {hasVerdict && hud?.verdictBadge && (
        <div className="pointer-events-none absolute top-11 left-3 right-3 flex justify-start">
          <div
            className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold shadow-lg backdrop-blur-sm ${
              status === 'kept'
                ? 'border-[#6ec382]/70 bg-[#0d2714]/92 text-[#9bf0af]'
                : 'border-[#d46262]/70 bg-[#321010]/92 text-[#ffb3b3]'
            }`}
          >
            {status === 'kept' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <XCircle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{hud.verdictBadge}</span>
          </div>
        </div>
      )}

      {/* Explicit relay error banner (never silent/blank) */}
      {showErrorOverlay && hud?.errorMessage && (
        <div className="pointer-events-none absolute inset-x-3 bottom-14 rounded-md border border-[#d46262]/55 bg-[#2a0f0f]/92 px-3 py-2 text-[11px] text-[#ffcccc] backdrop-blur-sm">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#f08080]" />
            <div className="min-w-0">
              <div className="font-semibold">
                {status === 'fallback'
                  ? 'Direct stream failed — downloading fallback file…'
                  : 'Stream could not start'}
              </div>
              <div className="font-mono-tabular text-[10px] break-words opacity-90">
                {hud.errorMessage}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom HUD: time / frame number, % scanned, live detection %, progress bar */}
      {hud && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-3 pt-4 ${
            controls ? 'pb-10' : 'pb-2'
          } space-y-1`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[10px] text-[#e6e8ec]">
            <span>
              {formatScanClock(hud.currentTimeSec)} · f {hud.frameIndex} / {hud.totalFrames}
            </span>
            <span className="flex items-center gap-2.5">
              <span>{pctScanned.toFixed(0)}% scanned</span>
              <span
                className={
                  hud.scannedFrames === 0
                    ? 'text-[#a1a7b3]'
                    : detPct >= 80
                      ? 'text-[#6ec382]'
                      : detPct >= 50
                        ? 'text-[#e09f3e]'
                        : 'text-[#f08080]'
                }
              >
                {detPct.toFixed(1)}% det ({hud.detectedFrames}/{hud.scannedFrames})
              </span>
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full transition-all duration-100 ${
                status === 'kept'
                  ? 'bg-[#6ec382]'
                  : status === 'rejected' || status === 'error'
                    ? 'bg-[#d46262]'
                    : 'bg-[#e09f3e]'
              }`}
              style={{ width: `${pctScanned}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
