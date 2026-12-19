import { useState } from 'react';
import { Columns2, Crosshair, Square } from 'lucide-react';
import { evaluateFaceDriver } from '../lib/driver';
import { formatTimecode } from '../lib/timecode';
import type {
  CastHead,
  DialogueClip,
  FaceFrame,
  HeadLandmarks,
  RigLibraryEntry,
} from '../types/kumsenye';
import { RigCurveScope } from './RigCurveScope';
import { TalkingHeadCanvas } from './TalkingHeadCanvas';

interface PerformanceMonitorProps {
  playheadFrame: number;
  activeDialogue: DialogueClip | null;
  selectedDialogue: DialogueClip | null;
  cast: CastHead[];
  rigs: RigLibraryEntry[];
  landmarkOverrides: Record<string, HeadLandmarks>;
  onUpdateLandmarks: (castId: string, next: HeadLandmarks) => void;
  onSeekFrame: (frame: number) => void;
}

const NEUTRAL_FRAME: FaceFrame = {
  jawOpen: 0,
  mouthWide: 0,
  browRaise: 0,
  blink: 0,
};

export function PerformanceMonitor({
  playheadFrame,
  activeDialogue,
  selectedDialogue,
  cast,
  rigs,
  landmarkOverrides,
  onUpdateLandmarks,
  onSeekFrame,
}: PerformanceMonitorProps) {
  const [compareMode, setCompareMode] = useState(false);
  const [calibrateMode, setCalibrateMode] = useState(false);
  const [secondaryCastId, setSecondaryCastId] = useState('sevan');

  // Show active speaker at playhead; otherwise fall back to currently selected dialogue clip for inspection
  const targetClip = activeDialogue ?? selectedDialogue;
  const castMap = new Map(cast.map((c) => [c.id, c]));
  const rigMap = new Map(rigs.map((r) => [r.id, r]));

  const primaryHead = targetClip ? castMap.get(targetClip.castId) : cast[0];
  const secondaryHead = castMap.get(
    secondaryCastId === primaryHead?.id
      ? cast.find((c) => c.canBindDialogue && c.id !== primaryHead?.id)?.id ?? secondaryCastId
      : secondaryCastId
  );

  const boundRig = targetClip?.rigId ? rigMap.get(targetClip.rigId) : undefined;
  const isAtPlayhead = Boolean(activeDialogue);

  let localRigFrame = 0;
  let sample: FaceFrame = NEUTRAL_FRAME;
  if (targetClip && boundRig) {
    const offset = isAtPlayhead
      ? playheadFrame - targetClip.startFrame + targetClip.trimInFrame
      : targetClip.trimInFrame;
    localRigFrame = Math.max(0, Math.min(boundRig.data.frames.length - 1, offset));
    sample = boundRig.data.frames[localRigFrame] ?? NEUTRAL_FRAME;
  }

  const evaluation = evaluateFaceDriver(sample);
  const riggableCast = cast.filter((c) => c.canBindDialogue);

  const meters: { key: keyof FaceFrame; label: string; value: number; readout: string; color: string }[] = [
    {
      key: 'jawOpen',
      label: 'jawOpen',
      value: Math.min(1, evaluation.input.jawOpen),
      readout: `${evaluation.jawAngleDeg.toFixed(1)}° Z`,
      color: '#E09F3E',
    },
    {
      key: 'mouthWide',
      label: 'mouthWide',
      value: evaluation.input.mouthWide,
      readout: `±${evaluation.cornerSpreadMm.toFixed(1)} mm`,
      color: '#5E92B8',
    },
    {
      key: 'browRaise',
      label: 'browRaise',
      value: evaluation.input.browRaise,
      readout: `${evaluation.browRaiseMm.toFixed(1)} mm −X`,
      color: '#6E9B7B',
    },
    {
      key: 'blink',
      label: 'blink',
      value: evaluation.input.blink,
      readout: `${Math.round(evaluation.blinkWeight * 100)}%`,
      color: '#C57B7B',
    },
  ];

  return (
    <section className="flex flex-col rounded-lg border border-white/8 bg-[#181a1e] p-4 gap-4 min-w-0">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-[#eceef0] truncate">
            {targetClip ? targetClip.label : 'Stage Monitor'}
          </h2>
          <p className="text-xs text-[#707784] truncate">
            {isAtPlayhead ? 'Active at playhead' : 'Selected preview'}
            {' · '}
            <span className="font-mono-tabular">{formatTimecode(playheadFrame)}</span>
            {' · '}
            Live premade plate warp (no vsplat binary)
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setCalibrateMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              calibrateMode
                ? 'border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]'
                : 'border-white/10 bg-[#1e2026] text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
            title="Adjust facial warp landmarks on this portrait"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {calibrateMode ? 'Done' : 'Calibrate'}
          </button>
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              compareMode
                ? 'border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]'
                : 'border-white/10 bg-[#1e2026] text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
            title="Compare two cast members driven by the same rig file"
          >
            {compareMode ? <Square className="h-3.5 w-3.5" /> : <Columns2 className="h-3.5 w-3.5" />}
            {compareMode ? 'Single View' : 'Dual Cast'}
          </button>
        </div>
      </div>

      {/* Main split: live animated premade portrait plate(s) + contract readouts */}
      <div className={`grid gap-4 items-start ${compareMode ? 'grid-cols-1 lg:grid-cols-[1fr_1fr]' : 'grid-cols-1 sm:grid-cols-[206px_1fr]'}`}>
        {compareMode && primaryHead && secondaryHead ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <TalkingHeadCanvas
                head={primaryHead}
                sample={sample}
                landmarksOverride={landmarkOverrides[primaryHead.id]}
                calibrateMode={calibrateMode}
                onUpdateLandmarks={(next) => onUpdateLandmarks(primaryHead.id, next)}
                className="aspect-square w-full rounded-md"
              />
              <div className="text-xs text-[#a1a7b3] truncate">
                <span className="font-medium text-[#eceef0]">{primaryHead.name}</span>
                {' · '}
                {primaryHead.totalBones ?? 'morph'}
              </div>
            </div>
            <div className="space-y-1.5">
              <TalkingHeadCanvas
                head={secondaryHead}
                sample={sample}
                landmarksOverride={landmarkOverrides[secondaryHead.id]}
                calibrateMode={calibrateMode}
                onUpdateLandmarks={(next) => onUpdateLandmarks(secondaryHead.id, next)}
                className="aspect-square w-full rounded-md"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Second cast member for comparison"
                  value={secondaryHead.id}
                  onChange={(e) => setSecondaryCastId(e.target.value)}
                  className="w-full rounded border border-white/10 bg-[#121316] px-2 py-1 text-xs text-[#eceef0] focus:outline-none focus:border-[#e09f3e]"
                >
                  {riggableCast
                    .filter((c) => c.id !== primaryHead.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.kind === 'vsplat' ? 'vsplat' : 'morph'})
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>
        ) : (
          primaryHead && (
            <div className="space-y-2">
              <TalkingHeadCanvas
                head={primaryHead}
                sample={sample}
                landmarksOverride={landmarkOverrides[primaryHead.id]}
                calibrateMode={calibrateMode}
                onUpdateLandmarks={(next) => onUpdateLandmarks(primaryHead.id, next)}
                className="aspect-square w-full rounded-md"
              />
              <div className="text-xs text-[#a1a7b3] flex items-center justify-between gap-2">
                <span className="font-medium text-[#eceef0] truncate">{primaryHead.name}</span>
                <span className="font-mono-tabular text-[11px] text-[#707784] shrink-0">
                  {primaryHead.facialBones ? `${primaryHead.facialBones} facial` : 'morph GLB'}
                </span>
              </div>
            </div>
          )
        )}

        {/* Channel meters & frozen bone math */}
        <div className="space-y-3 min-w-0">
          {targetClip && (
            <p className="text-sm text-[#d4d8df] leading-snug border-b border-white/8 pb-2.5">
              “{targetClip.transcript}”
            </p>
          )}

          <div className="space-y-2">
            {meters.map((m) => (
              <div key={m.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-tabular text-[#a1a7b3]">{m.label}</span>
                  <span className="font-mono-tabular text-[#eceef0]">
                    {evaluation.input[m.key].toFixed(2)}
                    <span className="text-[#707784]"> · {m.readout}</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#121316] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${Math.max(0, Math.min(100, m.value * 100))}%`,
                      backgroundColor: m.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-2 border-t border-white/8 text-[11px] font-mono-tabular">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#707784]">GAIN</span>
              <span className="text-[#eceef0]">{evaluation.gain.toFixed(1)} (frozen)</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#707784]">Jaw parity</span>
              <span className={evaluation.jawParityLocked ? 'text-[#6e9b7b]' : 'text-[#d9534f]'}>
                {evaluation.jawAngleDeg.toFixed(1)}° / {evaluation.lowerLipAngleDeg.toFixed(1)}°
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#707784]">Jaw cap</span>
              <span className={evaluation.jawHardCapHit ? 'text-[#e09f3e]' : 'text-[#a1a7b3]'}>
                {evaluation.jawHardCapHit ? 'Clamped −15°' : '−15.0° limit'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#707784]">Rig index</span>
              <span className="text-[#a1a7b3] truncate">
                {boundRig ? `${boundRig.label} [${localRigFrame}]` : 'Unbound'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Curve oscilloscope */}
      {boundRig ? (
        <RigCurveScope
          frames={boundRig.data.frames}
          activeFrameIndex={targetClip ? localRigFrame : null}
          height={88}
          onSeekLocalFrame={(local) => {
            if (!targetClip) return;
            const target = targetClip.startFrame + Math.max(0, local - targetClip.trimInFrame);
            onSeekFrame(target);
          }}
        />
      ) : (
        <div className="flex items-center justify-center rounded-md border border-dashed border-white/10 bg-[#121316] px-4 py-6 text-xs text-[#707784]">
          No kumsenye-face rig bound to this selection. Bind a rig file in the inspector to inspect curves.
        </div>
      )}
    </section>
  );
}
