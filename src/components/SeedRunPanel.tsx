import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useRef, useState, type DragEvent, type RefObject } from 'react';
import { BEHAVIOR_CATEGORIES, getBehaviorCategory } from '../data/behaviorCategories';
import { formatBytes } from '../lib/archiveClient';
import type { KeepAliveStatus } from '../lib/seedKeepAlive';
import type {
  BehaviorCategoryId,
  ScanHudState,
  SeedLogEntry,
  SeedStage,
} from '../types/danceBrain';
import { StreamScanPlayer } from './StreamScanPlayer';

interface SeedRunPanelProps {
  running: boolean;
  stopping: boolean;
  activeRunKind?: 'seed' | 'local' | null;
  cap: number;
  onCapChange: (next: number) => void;
  onStart: () => void;
  onStop: () => void;
  onExportLibrary: () => void;
  stageReady: boolean;
  currentCategory: BehaviorCategoryId | null;
  currentItemTitle: string | null;
  currentItemId: string | null;
  currentStage: SeedStage;
  statusDetail: string | null;
  attemptedCount: number;
  seededCount: number;
  rejectedCount: number;
  failedCount: number;
  logs: SeedLogEntry[];
  keepAlive: KeepAliveStatus;
  runSummary: string | null;
  liveVideoRef?: RefObject<HTMLVideoElement | null>;
  liveOverlayRef?: RefObject<HTMLCanvasElement | null>;
  scanHud?: ScanHudState | null;
  localCategory: BehaviorCategoryId;
  onLocalCategoryChange: (next: BehaviorCategoryId) => void;
  localStartSec: number;
  onLocalStartSecChange: (next: number) => void;
  localLengthSec: number;
  onLocalLengthSecChange: (next: number) => void;
  localQueue: File[];
  onAddLocalFiles: (files: File[]) => void;
  onRemoveLocalFile: (index: number) => void;
  onClearLocalQueue: () => void;
  onTrainLocalQueue: () => void;
  onInspectLocalFile?: (file: File) => void;
}

const STAGE_LABEL: Record<SeedStage, string> = {
  idle: 'Idle',
  crawl: 'Crawl',
  license: 'License check',
  grab: 'Grab',
  track: 'Track (24 fps)',
  convert: 'Convert (hips + bend)',
  audit: 'Audit (internal)',
  render: 'Perform + Render',
  compare: 'Compare',
  correct: 'Correction round',
  store: 'Store rig',
  pause: 'Politeness pause',
  backoff: 'Archive backoff',
  stopping: 'Stopping cleanly…',
  done: 'Complete',
};

export function SeedRunPanel({
  running,
  stopping,
  activeRunKind = null,
  cap,
  onCapChange,
  onStart,
  onStop,
  onExportLibrary,
  stageReady,
  currentCategory,
  currentItemTitle,
  currentItemId,
  currentStage,
  statusDetail,
  attemptedCount,
  seededCount,
  rejectedCount,
  failedCount,
  logs,
  keepAlive,
  runSummary,
  liveVideoRef,
  liveOverlayRef,
  scanHud = null,
  localCategory,
  onLocalCategoryChange,
  localStartSec,
  onLocalStartSecChange,
  localLengthSec,
  onLocalLengthSecChange,
  localQueue,
  onAddLocalFiles,
  onRemoveLocalFile,
  onClearLocalQueue,
  onTrainLocalQueue,
  onInspectLocalFile,
}: SeedRunPanelProps) {
  const [dragActive, setDragActive] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const keepAliveBothOn = keepAlive.wakeLockActive && keepAlive.audioActive;
  const keepAlivePartial = !keepAliveBothOn && (keepAlive.wakeLockActive || keepAlive.audioActive);
  const catMeta = currentCategory ? getBehaviorCategory(currentCategory) : null;
  const totalItemsTarget = activeRunKind === 'local' ? Math.max(attemptedCount, localQueue.length) : cap;

  const handleDragEnter = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      onAddLocalFiles(files);
    }
  };

  return (
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-xl border overflow-hidden transition-colors ${
        dragActive
          ? 'border-[#e09f3e] bg-[#e09f3e]/[0.06] ring-1 ring-[#e09f3e]/50'
          : 'border-white/10 bg-[#181a1e]'
      }`}
    >
      {/* Top control bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/8">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {!running ? (
            <button
              type="button"
              onClick={onStart}
              disabled={!stageReady}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3.5 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-45 cursor-pointer"
              title={
                stageReady
                  ? 'Run crawl → grab → track → convert → render → compare → correct hands-free across categories'
                  : 'Attach a Pinoc .vsplat on the stage first'
              }
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Seed the Library
            </button>
          ) : (
            <button
              type="button"
              onClick={onStop}
              disabled={stopping}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#d46262]/50 bg-[#d46262]/15 px-3.5 py-1.5 text-xs font-semibold text-[#f4b0b0] hover:bg-[#d46262]/25 disabled:opacity-50 cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
              {stopping ? 'Stopping…' : 'Stop'}
            </button>
          )}

          <label className="flex items-center gap-1.5 text-[11px] text-[#a1a7b3]">
            Cap
            <input
              type="number"
              min={1}
              max={50}
              disabled={running}
              value={cap}
              onChange={(e) => onCapChange(Math.max(1, Math.min(50, Number(e.target.value) || 10)))}
              className="w-14 rounded border border-white/10 bg-[#111214] px-2 py-1 font-mono-tabular text-xs text-[#eceef0] disabled:opacity-50"
            />
            <span className="text-[#707784]">items/run</span>
          </label>

          {running && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono-tabular text-[10px] font-medium ${
                keepAliveBothOn
                  ? 'border-[#6ec382]/40 bg-[#6ec382]/12 text-[#6ec382]'
                  : keepAlivePartial
                    ? 'border-[#e09f3e]/40 bg-[#e09f3e]/12 text-[#e09f3e]'
                    : 'border-white/10 bg-[#111214] text-[#707784]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  keepAliveBothOn
                    ? 'bg-[#6ec382] animate-pulse'
                    : keepAlivePartial
                      ? 'bg-[#e09f3e] animate-pulse'
                      : 'bg-white/25'
                }`}
              />
              {keepAliveBothOn
                ? 'keep-alive: ON'
                : keepAlivePartial
                  ? `keep-alive: partial (${keepAlive.audioActive ? 'audio' : 'wake'})`
                  : 'keep-alive: OFF'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono-tabular text-[#707784]">
            <span className="text-[#6ec382]">{seededCount} trained</span>
            <span>·</span>
            <span className="text-[#e09f3e]">{rejectedCount} rejected</span>
            <span>·</span>
            <span className="text-[#d46262]">{failedCount} failed</span>
          </div>
          <button
            type="button"
            onClick={onExportLibrary}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Library
          </button>
        </div>
      </div>

      {/* Drag-and-Drop Local Video Training Bar */}
      <div className="px-4 py-3 border-b border-white/8 bg-[#15171b] space-y-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*,.mp4,.webm,.mov,.m4v,.ogv,.mkv"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length > 0) onAddLocalFiles(files);
            e.target.value = '';
          }}
        />
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!running) fileInputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !running) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors ${
            running ? 'cursor-default opacity-70' : 'cursor-pointer'
          } ${
            dragActive
              ? 'border-[#e09f3e] bg-[#e09f3e]/12'
              : 'border-white/15 bg-[#111214] hover:border-[#e09f3e]/45 hover:bg-white/[0.02]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#e09f3e]/12 text-[#e09f3e]">
              <Upload className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#eceef0]">
                {dragActive
                  ? 'Drop video files to queue for Behavior Brain training'
                  : 'Drag & drop video files to train (MP4, WebM, MOV)'}
              </div>
              <div className="text-[11px] text-[#707784]">
                Runs locally in browser — Track 24 fps → Convert → Facing → Audit → Pose Brain → Render Compare → Auto-Calibrate. Video is never stored.
              </div>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#eceef0]">
            <Film className="h-3.5 w-3.5 text-[#e09f3e]" />
            Browse Videos
          </span>
        </div>

        {localQueue.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-1.5 text-[11px] text-[#a1a7b3]">
                  Category
                  <select
                    disabled={running}
                    value={localCategory}
                    onChange={(e) => onLocalCategoryChange(e.target.value as BehaviorCategoryId)}
                    className="rounded border border-white/12 bg-[#111214] px-2 py-1 text-[11px] text-[#eceef0] disabled:opacity-50"
                  >
                    {BEHAVIOR_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.shortLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[11px] text-[#a1a7b3]">
                  Start
                  <input
                    type="number"
                    min={0}
                    max={600}
                    disabled={running}
                    value={localStartSec}
                    onChange={(e) => onLocalStartSecChange(Math.max(0, Number(e.target.value) || 0))}
                    className="w-14 rounded border border-white/12 bg-[#111214] px-2 py-1 font-mono-tabular text-[11px] text-[#eceef0] disabled:opacity-50"
                  />
                  <span className="text-[#707784]">s</span>
                </label>

                <label className="flex items-center gap-1 text-[11px] text-[#a1a7b3]">
                  Length
                  <input
                    type="number"
                    min={2}
                    max={60}
                    disabled={running}
                    value={localLengthSec}
                    onChange={(e) =>
                      onLocalLengthSecChange(Math.max(2, Math.min(60, Number(e.target.value) || 20)))
                    }
                    className="w-14 rounded border border-white/12 bg-[#111214] px-2 py-1 font-mono-tabular text-[11px] text-[#eceef0] disabled:opacity-50"
                  />
                  <span className="text-[#707784]">s</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                {!running && (
                  <button
                    type="button"
                    onClick={onClearLocalQueue}
                    className="text-[11px] text-[#707784] hover:text-[#eceef0] cursor-pointer"
                  >
                    Clear queue
                  </button>
                )}
                <button
                  type="button"
                  disabled={running || !stageReady}
                  onClick={onTrainLocalQueue}
                  title={
                    stageReady
                      ? 'Train Behavior Brain on queued local videos with full auto-calibration'
                      : 'Attach a Pinoc .vsplat on the stage first'
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#6ec382] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#82d194] disabled:opacity-45 cursor-pointer"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Train {localQueue.length} {localQueue.length === 1 ? 'Video' : 'Videos'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {localQueue.map((file, idx) => (
                <div
                  key={`${file.name}-${file.size}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#111214] px-2.5 py-1 text-[11px] text-[#eceef0] max-w-full"
                >
                  <Film className="h-3 w-3 shrink-0 text-[#e09f3e]" />
                  <span className="truncate max-w-[220px]" title={file.name}>
                    {file.name}
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#707784] shrink-0">
                    {formatBytes(file.size)}
                  </span>
                  {onInspectLocalFile && !running && (
                    <button
                      type="button"
                      onClick={() => onInspectLocalFile(file)}
                      className="text-[10px] text-[#a1a7b3] hover:text-[#e09f3e] underline-offset-2 hover:underline cursor-pointer shrink-0"
                      title="Open in Grab workbench to scrub or trim"
                    >
                      Trim
                    </button>
                  )}
                  {!running && (
                    <button
                      type="button"
                      onClick={() => onRemoveLocalFile(idx)}
                      className="text-[#707784] hover:text-[#d46262] cursor-pointer shrink-0"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Expand details while running, when a run finished, or when warning/logs/scanHud exist */}
      {(running || logs.length > 0 || runSummary || !stageReady || scanHud) && (
        <div className="px-4 py-3 space-y-2.5 bg-[#131519]">
          {!stageReady && !running && (
            <div className="flex items-start gap-2 text-[11px] text-[#f0cfa0]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
              <span>
                Attach a Pinoc <span className="font-mono-tabular">.vsplat</span> (e.g. Sevan) on the
                right stage before seeding or training — the runner needs the real rig rest-pose to
                convert and render-compare each video.
              </span>
            </div>
          )}

          {running && keepAlive.warning && (
            <div className="flex items-start gap-2 rounded-md border border-[#e09f3e]/35 bg-[#e09f3e]/10 px-3 py-1.5 text-[11px] text-[#f0cfa0]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
              <span>{keepAlive.warning}</span>
            </div>
          )}

          {running && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#e09f3e] shrink-0" />
                {catMeta && (
                  <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#181a1e] px-2 py-0.5 text-[10px] text-[#eceef0]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: catMeta.accentHex }}
                    />
                    {catMeta.shortLabel}
                  </span>
                )}
                <span className="font-mono-tabular text-[11px] text-[#e09f3e]">
                  {activeRunKind === 'local' && currentStage === 'grab'
                    ? 'Loading local video'
                    : STAGE_LABEL[currentStage]}
                </span>
                {currentItemTitle && (
                  <span className="truncate max-w-[360px] text-[#eceef0]" title={currentItemId ?? ''}>
                    {currentItemTitle}
                  </span>
                )}
              </div>
              <span className="font-mono-tabular text-[10px] text-[#707784]">
                {attemptedCount} / {totalItemsTarget}{' '}
                {activeRunKind === 'local' ? 'processed' : 'attempted'}
              </span>
            </div>
          )}

          {statusDetail && (
            <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">{statusDetail}</div>
          )}

          {/* Live Stream & Scan Player — visible during scan AND kept with verdict badge after scan finishes */}
          {(running || Boolean(scanHud)) && liveVideoRef && liveOverlayRef && (
            <div className="max-w-[560px]">
              <StreamScanPlayer
                videoRef={liveVideoRef}
                overlayRef={liveOverlayRef}
                hud={scanHud}
                maxHeightClass="max-h-[320px]"
              />
            </div>
          )}

          {runSummary && !running && (
            <div className="text-[11px] text-[#b7ecc3] flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#6ec382] shrink-0" />
              <span>{runSummary}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#707784]">
            <span>
              The tab must stay <strong className="text-[#a1a7b3]">OPEN</strong> (not closed) — it
              can sit behind other tabs and other work.
            </span>
            <span className="font-mono-tabular">
              1 download at a time · deduped by identifier + segment · backoff on Archive 429/5xx
            </span>
          </div>

          {/* Running tally log */}
          {logs.length > 0 && (
            <div className="max-h-[168px] overflow-y-auto divide-y divide-white/6 rounded-lg border border-white/8 bg-[#111214]">
              {logs.map((entry) => {
                const c = getBehaviorCategory(entry.category);
                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 px-3 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {entry.outcome === 'seeded' ? (
                          <CheckCircle2 className="h-3 w-3 text-[#6ec382] shrink-0" />
                        ) : entry.outcome === 'rejected' ? (
                          <AlertTriangle className="h-3 w-3 text-[#e09f3e] shrink-0" />
                        ) : (
                          <XCircle className="h-3 w-3 text-[#d46262] shrink-0" />
                        )}
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.accentHex }}
                        />
                        <span className="truncate text-[#eceef0]">{entry.title}</span>
                      </div>
                      <div className="pl-4 text-[10px] text-[#707784] truncate">
                        {c.shortLabel} · {entry.identifier} · {entry.reason}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span
                        className={`font-mono-tabular text-[10px] uppercase ${
                          entry.outcome === 'seeded'
                            ? 'text-[#6ec382]'
                            : entry.outcome === 'rejected'
                              ? 'text-[#e09f3e]'
                              : 'text-[#d46262]'
                        }`}
                      >
                        {entry.outcome}
                        {entry.score !== undefined && entry.score !== null
                          ? ` ${entry.score.toFixed(2)}`
                          : ''}
                      </span>
                      {entry.verdictBadge && (
                        <span
                          className={`max-w-[210px] truncate rounded border px-1.5 py-0.5 font-mono-tabular text-[9px] ${
                            entry.outcome === 'seeded'
                              ? 'border-[#6ec382]/35 bg-[#6ec382]/10 text-[#9be0ab]'
                              : entry.outcome === 'rejected'
                                ? 'border-[#e09f3e]/35 bg-[#e09f3e]/10 text-[#f3cb89]'
                                : 'border-[#d46262]/35 bg-[#d46262]/10 text-[#f4b0b0]'
                          }`}
                          title={entry.verdictBadge}
                        >
                          {entry.verdictBadge}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
