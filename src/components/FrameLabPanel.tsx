import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { POSE_OVERLAY_EDGES, type PoseLandmarkLike } from '../lib/poseTracker';
import { FRAME_LAB_THRESHOLDS } from '../lib/frameLabEngine';
import type {
  ActiveConverterKind,
  AuditReport,
  CompareReport,
  DarkoNetModelMeta,
  ElbowValidationReport,
  GraftBenchmarkResult,
  PoseBrainInterpretation,
  PostureAnalysisReport,
  SourceTrackFrame,
} from '../types/danceBrain';
import { KUMSENYE_FPS } from '../types/kumsenye';

interface FrameLabPanelProps {
  sourceFrames: SourceTrackFrame[];
  renderLandmarks: (PoseLandmarkLike[] | null)[];
  sourceVideoUrl: string | null;
  segmentStartSec: number;
  renderCanvases: HTMLCanvasElement[];
  frameIndex: number;
  onSeekFrame: (idx: number) => void;
  compareReport: CompareReport | null;
  posture: PostureAnalysisReport | null;
  elbowCheck: ElbowValidationReport | null;
  audit: AuditReport | null;
  poseBrain: PoseBrainInterpretation | null;
  activeConverter: ActiveConverterKind;
  darkoNetModel: DarkoNetModelMeta | null;
  onUploadDarkoNet: (file: File) => void;
  onSelectConverter: (kind: ActiveConverterKind) => void;
  onScoreDarkoNetBenchmark?: () => void;
  graftBenchmark?: GraftBenchmarkResult | null;
  onRunGraftTest?: () => void;
  onRunAutoCalibrate: () => void;
  calibrating: boolean;
  calibrationNote: string | null;
  canCalibrate: boolean;
  learnedStatus: 'draft' | 'scored' | 'learned' | 'reference-only';
  learnedReason: string | null;
}

function heatColor(val: number): string {
  if (val <= 0.04) return '#274c35';
  if (val <= 0.08) return '#3f6e4b';
  if (val <= 0.14) return '#9d7c2e';
  if (val <= 0.24) return '#c86f2c';
  return '#b83c3c';
}

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  lms: PoseLandmarkLike[] | null,
  w: number,
  h: number,
  color: string
) {
  if (!lms || lms.length < 33) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  for (const [a, b] of POSE_OVERLAY_EDGES) {
    const pA = lms[a];
    const pB = lms[b];
    if (!pA || !pB || (pA.visibility ?? 1) < 0.3 || (pB.visibility ?? 1) < 0.3) continue;
    ctx.beginPath();
    ctx.moveTo(pA.x * w, pA.y * h);
    ctx.lineTo(pB.x * w, pB.y * h);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  for (const idx of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = lms[idx];
    if (!p || (p.visibility ?? 1) < 0.3) continue;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function FrameLabPanel({
  sourceFrames,
  renderLandmarks,
  sourceVideoUrl,
  segmentStartSec,
  renderCanvases,
  frameIndex,
  onSeekFrame,
  compareReport,
  posture,
  elbowCheck,
  audit,
  poseBrain,
  activeConverter,
  darkoNetModel,
  onUploadDarkoNet,
  onSelectConverter,
  onScoreDarkoNetBenchmark,
  graftBenchmark,
  onRunGraftTest,
  onRunAutoCalibrate,
  calibrating,
  calibrationNote,
  canCalibrate,
  learnedStatus,
  learnedReason,
}: FrameLabPanelProps) {
  const srcVideoRef = useRef<HTMLVideoElement>(null);
  const srcOverlayRef = useRef<HTMLCanvasElement>(null);
  const renCanvasRef = useRef<HTMLCanvasElement>(null);
  const onnxInputRef = useRef<HTMLInputElement>(null);

  const totalFrames = Math.max(sourceFrames.length, renderCanvases.length, compareReport?.perFrame.length ?? 0);
  const clamped = Math.max(0, Math.min(Math.max(0, totalFrames - 1), frameIndex));

  // Sync source video element to frame-locked timestamp
  useEffect(() => {
    const v = srcVideoRef.current;
    if (!v || !sourceVideoUrl) return;
    const t = segmentStartSec + clamped / KUMSENYE_FPS;
    if (Math.abs(v.currentTime - t) > 0.02) {
      try {
        v.currentTime = t;
      } catch {
        // ignore before metadata
      }
    }
  }, [clamped, segmentStartSec, sourceVideoUrl]);

  // Draw source skeleton overlay
  useEffect(() => {
    const canvas = srcOverlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const lms = sourceFrames[clamped]?.landmarks ?? null;
    drawSkeleton(ctx, lms, canvas.width, canvas.height, '#5eb8e0');
  }, [clamped, sourceFrames]);

  // Draw render frame + render skeleton overlay
  useEffect(() => {
    const canvas = renCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0e0f12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const src = renderCanvases[clamped];
    if (src) {
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    }
    const rLms = renderLandmarks[clamped] ?? null;
    drawSkeleton(ctx, rLms, canvas.width, canvas.height, '#e09f3e');
  }, [clamped, renderCanvases, renderLandmarks]);

  const curFrameErr = compareReport?.perFrame.find((f) => f.frameIndex === clamped)?.meanError ?? null;
  const curPosture = posture?.samples[clamped] ?? null;
  const curAuditStatus = audit?.frameStatuses[clamped] ?? null;
  const curAuditReasons = audit?.frameReasons[clamped] ?? [];
  const onnxRef = darkoNetModel;

  const stride = Math.max(1, Math.ceil(totalFrames / 64));
  const sampledIndices: number[] = [];
  for (let i = 0; i < totalFrames; i += stride) sampledIndices.push(i);

  return (
    <div className="rounded-xl border border-white/10 bg-[#14161a] p-4 space-y-4">
      {/* Header + Auto-Calibrate CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#eceef0]">
            Frame Lab · Audit · Accuracy Stack
          </h3>
          <p className="text-[11px] text-[#707784]">
            Frame-locked 24 fps source vs render compare, posture analysis, arm-bend validation, auto-calibration (max 6 rounds), and DarkoNet slot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {compareReport?.overallError !== null && compareReport?.overallError !== undefined && (
            <span className="rounded border border-white/10 bg-[#111214] px-2.5 py-1 font-mono-tabular text-xs text-[#eceef0]">
              {compareReport.overallError.toFixed(3)} SW
            </span>
          )}
          <span
            className={`rounded border px-2 py-1 font-mono-tabular text-[10px] uppercase ${
              learnedStatus === 'learned'
                ? 'border-[#6ec382]/40 bg-[#6ec382]/12 text-[#6ec382]'
                : learnedStatus === 'reference-only'
                  ? 'border-[#d46262]/45 bg-[#d46262]/12 text-[#f4b0b0]'
                  : 'border-[#e09f3e]/35 bg-[#e09f3e]/12 text-[#f0cfa0]'
            }`}
          >
            {learnedStatus}
          </span>
          <button
            type="button"
            disabled={!canCalibrate || calibrating}
            onClick={onRunAutoCalibrate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {calibrating ? 'Calibrating…' : 'Calibrate (up to 6r)'}
          </button>
        </div>
      </div>

      {/* Honesty anchor for blocked statuses */}
      {(learnedReason || calibrationNote) && (
        <div className="flex items-start gap-2 rounded-md border border-white/10 bg-[#181a1e] px-3 py-2 text-[11px] text-[#d4d8df]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
          <span>{calibrationNote || learnedReason}</span>
        </div>
      )}

      {/* (a) Side-by-side frame-locked views with skeleton overlays */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-black">
          {sourceVideoUrl ? (
            <video
              ref={srcVideoRef}
              src={sourceVideoUrl}
              muted
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-[11px] text-[#707784]">
              Source video unavailable (rig-only entry)
            </div>
          )}
          <canvas
            ref={srcOverlayRef}
            width={480}
            height={270}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 font-mono-tabular text-[10px] text-[#5eb8e0]">
            SOURCE f{clamped}
          </span>
        </div>

        <div className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-black">
          <canvas
            ref={renCanvasRef}
            width={480}
            height={270}
            className="h-full w-full object-contain"
          />
          <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 font-mono-tabular text-[10px] text-[#e09f3e]">
            RENDER f{clamped}
          </span>
          {curFrameErr !== null && (
            <span className="absolute top-2 right-2 rounded bg-black/70 px-2 py-0.5 font-mono-tabular text-[10px] text-[#eceef0]">
              {curFrameErr.toFixed(3)} SW
            </span>
          )}
        </div>
      </div>

      {/* Frame Scrubber */}
      {totalFrames > 0 && (
        <div className="flex items-center gap-3">
          <span className="font-mono-tabular text-[10px] text-[#a1a7b3] w-20">
            f{clamped} / {Math.max(0, totalFrames - 1)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, totalFrames - 1)}
            value={clamped}
            onChange={(e) => onSeekFrame(Number(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className="font-mono-tabular text-[10px] text-[#707784] w-14 text-right">
            {(clamped / KUMSENYE_FPS).toFixed(2)}s
          </span>
        </div>
      )}

      {/* Clickable Top-5 Worst Frames */}
      {compareReport && compareReport.worstFrames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular">
          <span className="text-[#707784]">Worst frames:</span>
          {compareReport.worstFrames.map((wf) => (
            <button
              key={wf.frameIndex}
              type="button"
              onClick={() => onSeekFrame(wf.frameIndex)}
              className={`rounded border px-2 py-0.5 cursor-pointer ${
                wf.frameIndex === clamped
                  ? 'border-[#e09f3e] bg-[#e09f3e]/20 text-[#eceef0]'
                  : 'border-white/10 bg-[#181a1e] text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
            >
              f{wf.frameIndex} ({wf.meanError.toFixed(3)} SW)
            </button>
          ))}
        </div>
      )}

      {/* (a.5) Per-Joint Error Heat Strip + Hand Band + Audit Row */}
      {compareReport && compareReport.perJoint.length > 0 && sampledIndices.length > 0 && (
        <div className="space-y-1 rounded-lg border border-white/8 bg-[#111214] p-2.5 overflow-x-auto">
          <div className="flex items-center justify-between text-[10px] text-[#707784] mb-1">
            <span>Per-joint error heat strip (SW) · click cell to jump</span>
            <span className="font-mono-tabular">green ≤0.04 · amber ≤0.14 · red &gt;0.24</span>
          </div>

          {compareReport.perJoint.slice(0, 8).map((je) => (
            <div key={je.jointName} className="flex items-center gap-1.5 text-[9px] font-mono-tabular">
              <span className="w-20 shrink-0 truncate text-[#a1a7b3]">{je.jointName}</span>
              <div className="flex flex-1 gap-[1px] min-w-[240px]">
                {sampledIndices.map((fi) => {
                  const err = compareReport.perFrameJointErrors?.[fi]?.[je.landmarkIndex] ?? 0;
                  return (
                    <button
                      key={fi}
                      type="button"
                      onClick={() => onSeekFrame(fi)}
                      title={`${je.jointName} @ f${fi}: ${err.toFixed(3)} SW`}
                      className={`h-2.5 flex-1 cursor-pointer ${fi === clamped ? 'ring-1 ring-white' : ''}`}
                      style={{ backgroundColor: heatColor(err) }}
                    />
                  );
                })}
              </div>
            </div>
          ))}

          {/* Hand row band (e.4) */}
          <div className="flex items-center gap-1.5 text-[9px] font-mono-tabular pt-1 border-t border-white/6">
            <span className="w-20 shrink-0 text-[#5eb8e0]">hands (e.4)</span>
            <div className="flex flex-1 gap-[1px] min-w-[240px]">
              {sampledIndices.map((fi) => {
                const hMap = compareReport.handPerFrameJointErrors?.[fi];
                const vals = hMap ? Object.values(hMap) : [];
                const mean = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : -1;
                return (
                  <button
                    key={fi}
                    type="button"
                    onClick={() => onSeekFrame(fi)}
                    title={mean >= 0 ? `Hands @ f${fi}: ${mean.toFixed(3)} SW` : `Hands @ f${fi}: pose-only`}
                    className="h-2.5 flex-1 cursor-pointer"
                    style={{ backgroundColor: mean >= 0 ? heatColor(mean) : '#262930' }}
                  />
                );
              })}
            </div>
          </div>

          {/* Audit row (h.3) */}
          {audit && (
            <div className="flex items-center gap-1.5 text-[9px] font-mono-tabular pt-1 border-t border-white/6">
              <span className="w-20 shrink-0 text-[#f0cfa0]">audit (h.3)</span>
              <div className="flex flex-1 gap-[1px] min-w-[240px]">
                {sampledIndices.map((fi) => {
                  const st = audit.frameStatuses[fi] ?? 'clean';
                  const bg =
                    st === 'clean'
                      ? '#2e5e3f'
                      : st === 'repaired' || st === 're-solved'
                        ? '#b3842d'
                        : st === 'predicted-tail'
                          ? '#4c6fa8'
                          : '#b83c3c';
                  return (
                    <button
                      key={fi}
                      type="button"
                      onClick={() => onSeekFrame(fi)}
                      title={`Audit @ f${fi}: ${st}`}
                      className="h-2.5 flex-1 cursor-pointer"
                      style={{ backgroundColor: bg }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* (b) Posture, (g) Elbow, (h) Audit Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
        <div className="rounded-lg border border-white/8 bg-[#181a1e] p-3 space-y-1.5">
          <div className="font-mono-tabular text-[10px] text-[#707784]">POSTURE &amp; FLOOR (b / f.3)</div>
          {curPosture ? (
            <div className="space-y-1 text-[#d4d8df]">
              <div className="font-mono-tabular text-[10px]">
                Pelvis: {curPosture.pelvisHeightM.toFixed(2)} m · travel {curPosture.pelvisTravelM.toFixed(2)} m
              </div>
              <div className="font-mono-tabular text-[10px]">
                Spine shares: 10/15/20/25/30% ({curPosture.spineLeanDeg.toFixed(0)}°)
              </div>
              <div className={`font-mono-tabular text-[10px] ${curPosture.twistLowConfidence ? 'text-[#e09f3e]' : 'text-[#6ec382]'}`}>
                Twist (chest − pelvis) {curPosture.twistDeg.toFixed(0)}° (jitter {curPosture.twistJitterDegPerFrame.toFixed(1)}°/f)
                {curPosture.twistLowConfidence ? ' — twist: low confidence' : ''}
              </div>
              {posture?.facing && (
                <div className={`font-mono-tabular text-[10px] ${posture.facing.perFrame[clamped]?.contested || posture.facing.facingExceedsTenPct ? 'text-[#e09f3e]' : 'text-[#a1a7b3]'}`}>
                  Facing: {posture.facing.perFrame[clamped]?.facingDeg.toFixed(0) ?? 0}°
                  {posture.facing.perFrame[clamped]?.contested ? ' · facing: contested (feet win)' : ''}
                  {posture.facing.facingFlipRepairedPct > 0 ? ` · ${posture.facing.facingFlipRepairedPct}% flip-repaired` : ''}
                  {posture.facing.turns.length > 0 ? ` · ${posture.facing.turns.length} turn(s)` : ''}
                </div>
              )}
              <div className="font-mono-tabular text-[10px] text-[#a1a7b3]">
                {posture?.handsNote}
              </div>
              <div className="font-mono-tabular text-[10px] text-[#a1a7b3]">
                Skate {posture?.footSkateSw.toFixed(3)} SW · Pen {posture?.floorPenetrationSw.toFixed(3)} SW · Bone var {posture?.boneLengthVariancePct.toFixed(2)}%
              </div>
              {curPosture.occlusionSuspectedJoints.length > 0 && (
                <div className="text-[10px] text-[#e09f3e]">
                  occlusion suspected (lm {curPosture.occlusionSuspectedJoints.join(', ')})
                </div>
              )}
              {curPosture.contestedJoints.length > 0 && (
                <div className="text-[10px] text-[#e09f3e]">
                  contested (ensemble &gt; {FRAME_LAB_THRESHOLDS.ENSEMBLE_AGREE_SW} SW)
                </div>
              )}
            </div>
          ) : (
            <div className="text-[#707784]">Convert a clip to inspect posture &amp; floor metrics.</div>
          )}
        </div>

        <div className="rounded-lg border border-white/8 bg-[#181a1e] p-3 space-y-1.5">
          <div className="font-mono-tabular text-[10px] text-[#707784]">ARM BEND FIX (g) &amp; AUDIT (h)</div>
          {elbowCheck ? (
            <div className="text-[10px] text-[#d4d8df] space-y-1">
              <div>{elbowCheck.summary}</div>
              {[...elbowCheck.left.flipRanges, ...elbowCheck.right.flipRanges].map((fr, idx) => (
                <div key={idx} className="text-[#e09f3e]">
                  f{fr.startFrame}–{fr.endFrame}: {fr.reason}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[#707784]">No elbow check yet.</div>
          )}
          {audit && (
            <div className="border-t border-white/8 pt-1.5 text-[10px] space-y-1">
              <div className={audit.exceedsTenPctGate ? 'text-[#f4b0b0]' : 'text-[#b7ecc3]'}>
                {audit.summary}
              </div>
              {curAuditStatus && (
                <div className="font-mono-tabular text-[#a1a7b3]">
                  f{clamped}: {curAuditStatus}
                  {curAuditReasons.length > 0 ? ` (${curAuditReasons.join(', ')})` : ''}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 5 & Section 6: DarkoNet Slot + Pose Brain */}
        <div className="rounded-lg border border-white/8 bg-[#181a1e] p-3 space-y-2.5">
          <div>
            <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784] mb-1">
              <span className="inline-flex items-center gap-1">
                <Cpu className="h-3 w-3" /> DARKONET SLOT (5)
              </span>
              <button
                type="button"
                onClick={() => onnxInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[#e09f3e] hover:underline cursor-pointer"
              >
                <Upload className="h-2.5 w-2.5" />
                Load ONNX
              </button>
              <input
                ref={onnxInputRef}
                type="file"
                accept=".onnx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadDarkoNet(f);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => onSelectConverter('bend-rule')}
                className={`rounded border px-2 py-0.5 cursor-pointer ${
                  activeConverter === 'bend-rule'
                    ? 'border-[#6ec382]/50 bg-[#6ec382]/15 text-[#eceef0]'
                    : 'border-white/10 text-[#a1a7b3]'
                }`}
              >
                Bend Rule (default)
              </button>
              <button
                type="button"
                disabled={!onnxRef?.beatsBaseline}
                onClick={() => onSelectConverter('darkonet')}
                className={`rounded border px-2 py-0.5 cursor-pointer disabled:opacity-40 ${
                  activeConverter === 'darkonet'
                    ? 'border-[#e09f3e]/50 bg-[#e09f3e]/15 text-[#eceef0]'
                    : 'border-white/10 text-[#a1a7b3]'
                }`}
              >
                DarkoNet {onnxRef ? onnxRef.version : '(none)'}
              </button>
            </div>
            {onnxRef && (
              <div className="mt-1 space-y-1 font-mono-tabular text-[9px] text-[#707784]">
                <div>
                  {onnxRef.fileName} · candidate{' '}
                  {onnxRef.candidateBenchmarkScore !== null
                    ? `${onnxRef.candidateBenchmarkScore.toFixed(3)} SW`
                    : 'pending'}{' '}
                  vs base{' '}
                  {onnxRef.baselineBenchmarkScore !== null
                    ? `${onnxRef.baselineBenchmarkScore.toFixed(3)} SW`
                    : 'pending'}
                </div>
                {onScoreDarkoNetBenchmark && (
                  <button
                    type="button"
                    onClick={onScoreDarkoNetBenchmark}
                    className="rounded border border-white/12 px-2 py-0.5 text-[9px] text-[#cfd4dc] hover:border-[#e09f3e]/60 cursor-pointer"
                  >
                    Run Shadow ONNX Exam
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-white/8 pt-2">
            <div className="font-mono-tabular text-[10px] text-[#707784] inline-flex items-center gap-1 mb-1">
              <Brain className="h-3 w-3" /> POSE BRAIN (6)
            </div>
            {poseBrain?.recognition && poseBrain.recognition.evidence.length > 0 ? (
              <div className="text-[10px] text-[#d4d8df] space-y-0.5">
                <div>
                  <span className="text-[#e09f3e] uppercase">{poseBrain.recognition.category}</span> ·{' '}
                  {poseBrain.recognition.subLabel} ({Math.round(poseBrain.recognition.confidence * 100)}%)
                </div>
                <div className="text-[#707784]">
                  Evidence: {poseBrain.recognition.evidence.join(' · ')}
                </div>
                {poseBrain.predictedTailFrames.length > 0 && (
                  <div className="text-[#7aa6e0]">
                    Predicted tail frames (marked prior): {poseBrain.predictedTailFrames.join(', ')}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[10px] text-[#707784]">
                Awaiting audit-passed rig with fired evidence.
              </div>
            )}
          </div>

          {/* §9 The Graft: 3-Way Transition Competition */}
          {onRunGraftTest && (
            <div className="border-t border-white/8 pt-2 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784]">
                <span>THE GRAFT (§9)</span>
                <button
                  type="button"
                  onClick={onRunGraftTest}
                  className="text-[#e09f3e] hover:underline cursor-pointer"
                >
                  Run 3-Way Test
                </button>
              </div>
              {graftBenchmark ? (
                <div className="font-mono-tabular text-[9px] text-[#c7cbd3] space-y-0.5">
                  <div>
                    winner: <strong className="text-[#6ec382]">{graftBenchmark.winner}</strong> ({graftBenchmark.maskEndFrame - graftBenchmark.maskStartFrame + 1}f mask)
                  </div>
                  <div className="text-[#7f8694]">
                    interp {graftBenchmark.interpolationErrSw.toFixed(4)} · prior{' '}
                    {graftBenchmark.poseBrainErrSw.toFixed(4)} · blend{' '}
                    {graftBenchmark.ensembleErrSw.toFixed(4)} SW
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-[#707784]">
                  Competes linear interp vs Pose Brain prior vs 50/50 blend.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Standing Benchmark Honesty Anchor (f.6) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#707784] border-t border-white/8 pt-2">
        <span className="inline-flex items-center gap-1">
          {audit?.exceedsTenPctGate ? (
            <ShieldAlert className="h-3 w-3 text-[#d46262]" />
          ) : (
            <CheckCircle2 className="h-3 w-3 text-[#6ec382]" />
          )}
          Standing benchmark: 1986 aerobics segment (479/480 detected ref) · scores reported in shoulder-widths (SW), never mm claims (RADiCAL ref: 98 mm).
        </span>
        <span className="font-mono-tabular">
          Keep ≥0.5% · Stop &lt;1% or 6r · Ref-only &gt;0.12 SW or &gt;10% unrecoverable
        </span>
      </div>
    </div>
  );
}
