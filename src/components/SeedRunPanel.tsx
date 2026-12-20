import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  XCircle,
} from 'lucide-react';
import { getBehaviorCategory } from '../data/behaviorCategories';
import type { KeepAliveStatus } from '../lib/seedKeepAlive';
import type { BehaviorCategoryId, SeedLogEntry, SeedStage } from '../types/danceBrain';

interface SeedRunPanelProps {
  running: boolean;
  stopping: boolean;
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
}

const STAGE_LABEL: Record<SeedStage, string> = {
  idle: 'Idle',
  crawl: 'Crawl',
  license: 'License check',
  grab: 'Grab',
  track: 'Track (24 fps)',
  convert: 'Convert (hips + bend)',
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
}: SeedRunPanelProps) {
  const keepAliveBothOn = keepAlive.wakeLockActive && keepAlive.audioActive;
  const keepAlivePartial = !keepAliveBothOn && (keepAlive.wakeLockActive || keepAlive.audioActive);
  const catMeta = currentCategory ? getBehaviorCategory(currentCategory) : null;

  return (
    <section className="rounded-xl border border-white/10 bg-[#181a1e] overflow-hidden">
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
            <span className="text-[#6ec382]">{seededCount} seeded</span>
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

      {/* Expand details while running, when a run finished, or when warning/logs exist */}
      {(running || logs.length > 0 || runSummary || !stageReady) && (
        <div className="px-4 py-3 space-y-2.5 bg-[#131519]">
          {!stageReady && !running && (
            <div className="flex items-start gap-2 text-[11px] text-[#f0cfa0]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
              <span>
                Attach a Pinoc <span className="font-mono-tabular">.vsplat</span> (e.g. Sevan) on the
                right stage before seeding — the runner needs the real rig rest-pose to convert and
                render-compare each video.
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
                  {STAGE_LABEL[currentStage]}
                </span>
                {currentItemTitle && (
                  <span className="truncate max-w-[360px] text-[#eceef0]" title={currentItemId ?? ''}>
                    {currentItemTitle}
                  </span>
                )}
              </div>
              <span className="font-mono-tabular text-[10px] text-[#707784]">
                {attemptedCount} / {cap} attempted
              </span>
            </div>
          )}

          {statusDetail && (
            <div className="font-mono-tabular text-[11px] text-[#a1a7b3]">{statusDetail}</div>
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
                    <span
                      className={`shrink-0 font-mono-tabular text-[10px] uppercase ${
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
