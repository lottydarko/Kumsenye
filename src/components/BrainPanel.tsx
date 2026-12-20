import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  searchInternetArchive,
  DEFAULT_CRAWL_KEYWORDS,
} from '../lib/archiveClient';
import {
  computeBrainBenchmark,
  loadBrainBenchmarkState,
  saveBrainBenchmarkState,
} from '../lib/brainMetrics';
import { loadDarkoNetSlotState } from '../lib/converterSlot';
import { listSavedDances, listTrainingLogs } from '../lib/danceBrainStore';
import { FRAME_LAB_THRESHOLDS } from '../lib/frameLabEngine';
import { describeTurnWindow } from '../lib/facingSolver';
import { BEHAVIOR_CATEGORIES } from '../data/behaviorCategories';
import type {
  ArchiveSearchResult,
  AutoPickCandidateVerdict,
  BehaviorCategoryId,
  BrainBenchmarkState,
  DarkoNetModelMeta,
  SavedDanceEntry,
  TrainingRoundLog,
} from '../types/danceBrain';

interface BrainPanelProps {
  onJumpToFrameLab: (entryId: string, frameIndex: number) => void;
  onQueueAutoPick: (candidates: AutoPickCandidateVerdict[]) => void;
  onNotify: (msg: string) => void;
}

const AUTOPICK_LOG_KEY = 'kumsenye_autopick_log_v1';

function buildSvgPolyline(
  values: number[],
  width: number,
  height: number,
  maxVal: number,
  pad = 10
): string {
  if (values.length === 0) return '';
  const denomX = Math.max(1, values.length - 1);
  const safeMax = Math.max(0.001, maxVal);
  return values
    .map((v, i) => {
      const x = pad + (i / denomX) * (width - pad * 2);
      const y = height - pad - (Math.min(safeMax, Math.max(0, v)) / safeMax) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function loadAutoPickLog(): AutoPickCandidateVerdict[] {
  try {
    const raw = localStorage.getItem(AUTOPICK_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AutoPickCandidateVerdict[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAutoPickLog(entries: AutoPickCandidateVerdict[]): void {
  try {
    localStorage.setItem(AUTOPICK_LOG_KEY, JSON.stringify(entries.slice(0, 60)));
  } catch {
    // ignore quota issues
  }
}

export function BrainPanel({
  onJumpToFrameLab,
  onQueueAutoPick,
  onNotify,
}: BrainPanelProps) {
  const [library, setLibrary] = useState<SavedDanceEntry[]>([]);
  const [logs, setLogs] = useState<TrainingRoundLog[]>([]);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<BrainBenchmarkState | null>(() =>
    loadBrainBenchmarkState()
  );
  const [darkoNetSlot, setDarkoNetSlot] = useState<{
    activeConverter: 'bend-rule' | 'darkonet';
    model: DarkoNetModelMeta | null;
  }>(() => loadDarkoNetSlotState());
  const [runningBenchmark, setRunningBenchmark] = useState(false);
  const [runningShuffle, setRunningShuffle] = useState(false);

  // Video Review + AUTO-PICK (Section 7g)
  const [reviewQuery, setReviewQuery] = useState(DEFAULT_CRAWL_KEYWORDS);
  const [reviewCategory, setReviewCategory] = useState<BehaviorCategoryId>('dance');
  const [crawlResults, setCrawlResults] = useState<ArchiveSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [autoPickEnabled, setAutoPickEnabled] = useState(false);
  const [autoPickLog, setAutoPickLog] = useState<AutoPickCandidateVerdict[]>(() =>
    loadAutoPickLog()
  );
  const [reviewError, setReviewError] = useState<string | null>(null);

  const refreshStores = useCallback(async () => {
    const [dances, trainingLogs] = await Promise.all([
      listSavedDances(),
      listTrainingLogs(),
    ]);
    setLibrary(dances);
    setLogs(trainingLogs);
    setDarkoNetSlot(loadDarkoNetSlotState());
    setSelectedEntryId((prev) => {
      if (prev && dances.some((d) => d.id === prev)) return prev;
      const aero = dances.find((d) => /aerobics|1986/i.test(`${d.name} ${d.sourceTitle}`));
      return aero?.id ?? dances[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    void refreshStores();
  }, [refreshStores]);

  const selectedEntry = useMemo(
    () => library.find((d) => d.id === selectedEntryId) ?? null,
    [library, selectedEntryId]
  );

  // Entry rounds for calibration chart (fallback to matching log entries)
  const calibrationRounds = useMemo(() => {
    if (!selectedEntry) return [];
    if (selectedEntry.rounds && selectedEntry.rounds.length > 0) {
      return [...selectedEntry.rounds].sort((a, b) => a.round - b.round);
    }
    return logs
      .filter((l) => l.danceName === selectedEntry.name)
      .sort((a, b) => a.round - b.round);
  }, [selectedEntry, logs]);

  // Audit reason counts for selected entry
  const reasonCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const audit = selectedEntry?.audit;
    if (!audit) return counts;
    for (const list of audit.frameReasons) {
      for (const r of list) {
        counts[r] = (counts[r] ?? 0) + 1;
      }
    }
    return counts;
  }, [selectedEntry]);

  // Verdict computation (Section 7a + 7f)
  const verdict = useMemo(() => {
    if (!benchmark) {
      return {
        label: 'NO EXAM YET' as const,
        reason: 'Run benchmark to score the active converter against the no-op mean-pose baseline.',
        tone: 'neutral' as const,
      };
    }
    if (benchmark.shuffleFailed) {
      return {
        label: 'NOT CORRECTING' as const,
        reason: 'shuffle control failed — label-shuffled score matched or beat real converter error.',
        tone: 'bad' as const,
      };
    }
    if (benchmark.converterError < benchmark.baselineError) {
      return {
        label: 'CORRECTING' as const,
        reason: `Active converter (${benchmark.converterKind}) beats no-op mean-pose baseline on ${benchmark.clipName}.`,
        tone: 'ok' as const,
      };
    }
    return {
      label: 'NOT CORRECTING' as const,
      reason: `Active converter error (${benchmark.converterError.toFixed(2)} ${benchmark.unit}) did not beat baseline (${benchmark.baselineError.toFixed(2)} ${benchmark.unit}).`,
      tone: 'bad' as const,
    };
  }, [benchmark]);

  const handleRunBenchmark = () => {
    if (!selectedEntry) {
      onNotify('No library clip stored yet — convert or seed a clip in Behavior Brain first.');
      return;
    }
    setRunningBenchmark(true);
    try {
      const next = computeBrainBenchmark(selectedEntry, darkoNetSlot.activeConverter, {
        priorShuffleError: benchmark?.clipId === selectedEntry.id ? benchmark.shuffleError : null,
      });
      setBenchmark(next);
      saveBrainBenchmarkState(next);
      onNotify(
        `Benchmark complete on "${selectedEntry.name}": ${next.converterError.toFixed(2)}° vs baseline ${next.baselineError.toFixed(2)}°.`
      );
    } finally {
      setRunningBenchmark(false);
    }
  };

  const handleRunShuffleControl = () => {
    if (!selectedEntry) {
      onNotify('Select a stored clip first before running the shuffle control.');
      return;
    }
    setRunningShuffle(true);
    try {
      const real =
        benchmark && benchmark.clipId === selectedEntry.id
          ? benchmark
          : computeBrainBenchmark(selectedEntry, darkoNetSlot.activeConverter);
      const shuffled = computeBrainBenchmark(selectedEntry, darkoNetSlot.activeConverter, {
        shuffleSeed: 4219,
      });
      const shuffleFailed = shuffled.converterError <= real.converterError * 1.05;
      const merged: BrainBenchmarkState = {
        ...real,
        shuffleError: shuffled.converterError,
        shuffleFailed,
        computedAt: Date.now(),
      };
      setBenchmark(merged);
      saveBrainBenchmarkState(merged);
      onNotify(
        shuffleFailed
          ? `Shuffle control FAILED (${shuffled.converterError.toFixed(2)}° ≤ real ${real.converterError.toFixed(2)}°) — verdict flipped to NOT CORRECTING.`
          : `Shuffle control passed: shuffled ${shuffled.converterError.toFixed(2)}° vs real ${real.converterError.toFixed(2)}°.`
      );
    } finally {
      setRunningShuffle(false);
    }
  };

  // Video Review scoring over live Archive crawl + matching library telemetry
  const reviewVerdicts = useMemo<AutoPickCandidateVerdict[]>(() => {
    return crawlResults.map((item) => {
      const match = library.find((d) => d.sourceIdentifier === item.identifier);
      const dur = item.durationSec ?? 0;
      const winLen = Math.max(10, Math.min(20, dur > 0 ? Math.min(20, dur) : 15));
      const winStart = dur > 30 ? Math.round(dur * 0.25) : 0;

      // License filter ALWAYS applies FIRST — auto-pick never overrides license rejection
      if (item.licenseClass !== 'open') {
        return {
          identifier: item.identifier,
          title: item.title,
          category: reviewCategory,
          licenseClass: item.licenseClass,
          detectionPct: match?.detectionPct ?? null,
          meanVisibility: null,
          legVisibility: null,
          pelvisTravelM: match?.pelvisTravelMeters ?? null,
          actionLabel: match?.poseBrain?.recognition?.subLabel ?? null,
          actionConfidence: match?.poseBrain?.recognition?.confidence ?? null,
          actionEvidence: match?.poseBrain?.recognition?.evidence ?? [],
          windowStartSec: winStart,
          windowLengthSec: winLen,
          verdict: 'REJECTED',
          reason: `License gate: ${item.licenseNote} (never auto-picked)`,
          score: 0,
        };
      }

      if (match) {
        const det = match.detectionPct;
        const travel = match.pelvisTravelMeters ?? null;
        const unrec = match.audit?.unrecoverablePct ?? 0;
        const hasRec = Boolean(match.poseBrain?.recognition?.evidence?.length);
        const isPartial =
          unrec > 0 ||
          (match.bestScore !== null && match.bestScore > FRAME_LAB_THRESHOLDS.REFERENCE_ONLY_MAX_SW);
        const verdictVal: 'FEED' | 'FEED-PARTIAL' | 'REJECTED' =
          det < 70 || unrec > FRAME_LAB_THRESHOLDS.UNRECOVERABLE_MAX_PCT
            ? 'REJECTED'
            : isPartial
              ? 'FEED-PARTIAL'
              : 'FEED';
        const reason =
          verdictVal === 'REJECTED'
            ? `Detection ${det.toFixed(0)}% / unrecoverable ${unrec.toFixed(1)}% failed gate.`
            : verdictVal === 'FEED-PARTIAL'
              ? `Usable window ${winStart}–${winStart + winLen}s (${unrec.toFixed(1)}% unrecoverable${match.bestScore !== null ? `, ${match.bestScore.toFixed(3)} SW` : ''}).`
              : `Clean tracked clip (${det.toFixed(0)}% det, ${travel !== null ? `${travel.toFixed(2)}m travel` : 'waist-up'}).`;
        const numericScore = Math.max(
          0,
          det - unrec * 2 + (travel ? Math.min(20, travel * 10) : 0)
        );
        return {
          identifier: item.identifier,
          title: item.title,
          category: reviewCategory,
          licenseClass: item.licenseClass,
          detectionPct: det,
          meanVisibility: null,
          legVisibility: null,
          pelvisTravelM: travel,
          actionLabel: hasRec ? match.poseBrain!.recognition!.subLabel : null,
          actionConfidence: hasRec ? match.poseBrain!.recognition!.confidence : null,
          actionEvidence: hasRec ? match.poseBrain!.recognition!.evidence : [],
          windowStartSec: winStart,
          windowLengthSec: winLen,
          verdict: verdictVal,
          reason,
          score: Math.round(numericScore),
        };
      }

      // Open-licensed but not yet tracked locally
      const hasUsableDuration = dur === 0 || dur >= 10;
      return {
        identifier: item.identifier,
        title: item.title,
        category: reviewCategory,
        licenseClass: item.licenseClass,
        detectionPct: null,
        meanVisibility: null,
        legVisibility: null,
        pelvisTravelM: null,
        actionLabel: null,
        actionConfidence: null,
        actionEvidence: [],
        windowStartSec: winStart,
        windowLengthSec: winLen,
        verdict: hasUsableDuration ? 'FEED-PARTIAL' : 'REJECTED',
        reason: hasUsableDuration
          ? `Licensed (${item.licenseNote}); not yet tracked — candidate window ${winStart}–${winStart + winLen}s.`
          : `Duration ${dur.toFixed(0)}s shorter than 10s minimum window.`,
        score: hasUsableDuration ? 50 : 0,
      };
    });
  }, [crawlResults, library, reviewCategory]);

  const handleSearchReview = async () => {
    setSearching(true);
    setReviewError(null);
    try {
      const results = await searchInternetArchive(reviewQuery, 18, undefined, reviewCategory);
      setCrawlResults(results);
      if (autoPickEnabled) {
        const eligible = results
          .filter((r) => r.licenseClass === 'open')
          .slice(0, 3)
          .map<AutoPickCandidateVerdict>((r) => {
            const dur = r.durationSec ?? 0;
            const winLen = Math.max(10, Math.min(20, dur > 0 ? Math.min(20, dur) : 15));
            const winStart = dur > 30 ? Math.round(dur * 0.25) : 0;
            return {
              identifier: r.identifier,
              title: r.title,
              category: reviewCategory,
              licenseClass: r.licenseClass,
              detectionPct: null,
              meanVisibility: null,
              legVisibility: null,
              pelvisTravelM: null,
              actionLabel: null,
              actionConfidence: null,
              actionEvidence: [],
              windowStartSec: winStart,
              windowLengthSec: winLen,
              verdict: 'FEED-PARTIAL',
              reason: `Auto-picked (${r.licenseNote}) window ${winStart}–${winStart + winLen}s`,
              score: 50,
              queuedAt: Date.now(),
            };
          });
        if (eligible.length > 0) {
          const nextLog = [...eligible, ...autoPickLog].slice(0, 60);
          setAutoPickLog(nextLog);
          saveAutoPickLog(nextLog);
          onQueueAutoPick(eligible);
          onNotify(`AUTO-PICK logged ${eligible.length} licensed window(s) for ${reviewCategory}.`);
        }
      }
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Archive search failed.');
    } finally {
      setSearching(false);
    }
  };

  // Chart calculations
  const frameChartMax = useMemo(() => {
    if (!benchmark || benchmark.perFrame.length === 0) return 40;
    return Math.max(
      1,
      ...benchmark.perFrame.map((f) => Math.max(f.converterErr, f.baselineErr))
    );
  }, [benchmark]);

  const worstFramePoint = useMemo(() => {
    if (!benchmark || benchmark.perFrame.length === 0) return null;
    const idx = Math.max(
      0,
      Math.min(benchmark.perFrame.length - 1, benchmark.worstFrameIndex)
    );
    const val = benchmark.perFrame[idx]?.converterErr ?? 0;
    const w = 520;
    const h = 150;
    const pad = 12;
    const x = pad + (idx / Math.max(1, benchmark.perFrame.length - 1)) * (w - pad * 2);
    const y = h - pad - (val / Math.max(0.001, frameChartMax)) * (h - pad * 2);
    return { idx, val, x, y };
  }, [benchmark, frameChartMax]);

  const calScores = calibrationRounds.map((r) => r.scoreAfter);
  const calMax = calScores.length > 0 ? Math.max(0.05, ...calScores) : 0.2;

  const refOnlyTrigger = useMemo(() => {
    if (!selectedEntry || selectedEntry.status !== 'reference-only') return null;
    const triggers: string[] = [];
    if (selectedEntry.audit?.exceedsTenPctGate) {
      triggers.push(`unrecoverable ${selectedEntry.audit.unrecoverablePct.toFixed(1)}% > 10%`);
    }
    if (
      selectedEntry.bestScore !== null &&
      selectedEntry.bestScore > FRAME_LAB_THRESHOLDS.REFERENCE_ONLY_MAX_SW
    ) {
      triggers.push(`error ${selectedEntry.bestScore.toFixed(3)} SW > 0.12 SW`);
    }
    return triggers.length > 0 ? triggers.join(' · ') : selectedEntry.learnedReason ?? 'no round improved ≥ 0.5%';
  }, [selectedEntry]);

  return (
    <div className="mx-auto w-full max-w-[1380px] px-6 py-5 space-y-4">
      {/* (a) VERDICT LINE */}
      <section className="rounded-xl border border-white/10 bg-[#181a1e] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            {verdict.tone === 'ok' ? (
              <CheckCircle2 className="h-5 w-5 text-[#6ec382]" />
            ) : verdict.tone === 'bad' ? (
              <ShieldAlert className="h-5 w-5 text-[#d46262]" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-[#e09f3e]" />
            )}
            <span
              className={`font-display text-xl font-semibold tracking-tight ${
                verdict.tone === 'ok'
                  ? 'text-[#6ec382]'
                  : verdict.tone === 'bad'
                    ? 'text-[#f4b0b0]'
                    : 'text-[#e09f3e]'
              }`}
            >
              {verdict.label}
            </span>
          </div>
          <p className="text-xs text-[#a1a7b3]">{verdict.reason}</p>
          <div className="flex flex-wrap items-center gap-4 pt-1 font-mono-tabular text-[11px] text-[#eceef0]">
            <span>
              Converter:{' '}
              {benchmark
                ? `${benchmark.converterError.toFixed(2)} ${benchmark.unit}`
                : 'not measured yet'}
            </span>
            <span className="text-[#707784]">vs</span>
            <span>
              Baseline (mean pose):{' '}
              {benchmark
                ? `${benchmark.baselineError.toFixed(2)} ${benchmark.unit}`
                : 'not measured yet'}
            </span>
            <span className="text-[#707784]">·</span>
            <span>
              Shuffle control:{' '}
              {benchmark?.shuffleError !== null && benchmark?.shuffleError !== undefined
                ? `${benchmark.shuffleError.toFixed(2)} ${benchmark.unit}${benchmark.shuffleFailed ? ' (FAILED)' : ''}`
                : 'not measured yet'}
            </span>
          </div>
        </div>

        {/* Entry Picker + Refresh + (f) Proof Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEntryId ?? ''}
            onChange={(e) => setSelectedEntryId(e.target.value || null)}
            className="rounded-md border border-white/12 bg-[#111214] px-2.5 py-1.5 text-xs text-[#eceef0]"
          >
            {library.length === 0 && <option value="">No stored clips yet</option>}
            {library.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.rig.frames.length}f)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void refreshStores()}
            className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#eceef0] hover:bg-white/[0.09] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedEntry || runningBenchmark}
            onClick={handleRunBenchmark}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {runningBenchmark ? 'Running…' : 'Run benchmark'}
          </button>
          <button
            type="button"
            disabled={!selectedEntry || runningShuffle}
            onClick={handleRunShuffleControl}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.1] disabled:opacity-40 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" />
            {runningShuffle ? 'Shuffling…' : 'Shuffle control'}
          </button>
        </div>
      </section>

      {/* (b) & (d) TWO CHARTS SIDE BY SIDE */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Per-frame error chart */}
        <div className="rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
              Per-frame error (converter vs baseline)
            </h3>
            {worstFramePoint && selectedEntry && (
              <button
                type="button"
                onClick={() => onJumpToFrameLab(selectedEntry.id, worstFramePoint.idx)}
                className="font-mono-tabular text-[10px] text-[#e09f3e] hover:underline cursor-pointer"
              >
                Worst: f{worstFramePoint.idx} ({worstFramePoint.val.toFixed(2)} {benchmark?.unit}) → Jump to Frame Lab
              </button>
            )}
          </div>
          {benchmark && benchmark.perFrame.length > 0 ? (
            <svg viewBox="0 0 520 150" className="w-full h-36 rounded bg-[#111214] border border-white/6">
              <polyline
                fill="none"
                stroke="#707784"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                points={buildSvgPolyline(
                  benchmark.perFrame.map((f) => f.baselineErr),
                  520,
                  150,
                  frameChartMax
                )}
              />
              <polyline
                fill="none"
                stroke="#e09f3e"
                strokeWidth="2"
                points={buildSvgPolyline(
                  benchmark.perFrame.map((f) => f.converterErr),
                  520,
                  150,
                  frameChartMax
                )}
              />
              {worstFramePoint && selectedEntry && (
                <circle
                  cx={worstFramePoint.x}
                  cy={worstFramePoint.y}
                  r="5"
                  fill="#d46262"
                  stroke="#eceef0"
                  strokeWidth="1.5"
                  className="cursor-pointer"
                  onClick={() => onJumpToFrameLab(selectedEntry.id, worstFramePoint.idx)}
                />
              )}
            </svg>
          ) : (
            <div className="flex h-36 items-center justify-center rounded bg-[#111214] border border-white/6 text-xs text-[#707784]">
              not measured yet — click &ldquo;Run benchmark&rdquo;
            </div>
          )}
          <div className="flex items-center gap-4 text-[10px] font-mono-tabular text-[#707784]">
            <span className="text-[#e09f3e]">— converter</span>
            <span className="text-[#a1a7b3]">--- baseline (mean pose)</span>
            <span className="text-[#d46262]">● worst frame (click to inspect)</span>
          </div>
        </div>

        {/* Calibration chart + Gains */}
        <div className="rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
              Calibration rounds (SW) &amp; gains [0.5–2.0]
            </h3>
            <span className="font-mono-tabular text-[10px] text-[#707784]">
              {calibrationRounds.length} logged round(s)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div className="sm:col-span-3">
              {calScores.length > 0 ? (
                <svg viewBox="0 0 320 150" className="w-full h-36 rounded bg-[#111214] border border-white/6">
                  <polyline
                    fill="none"
                    stroke="#6ec382"
                    strokeWidth="2"
                    points={buildSvgPolyline(calScores, 320, 150, calMax)}
                  />
                </svg>
              ) : (
                <div className="flex h-36 items-center justify-center rounded bg-[#111214] border border-white/6 text-xs text-[#707784]">
                  not measured yet
                </div>
              )}
            </div>
            <div className="sm:col-span-2 max-h-36 overflow-y-auto rounded bg-[#111214] border border-white/6 p-2 space-y-1">
              {selectedEntry && Object.keys(selectedEntry.gains).length > 0 ? (
                Object.entries(selectedEntry.gains).map(([k, v]) => (
                  <div key={k} className="flex justify-between font-mono-tabular text-[10px]">
                    <span className="text-[#a1a7b3] truncate pr-1">{k}</span>
                    <span className="text-[#eceef0]">{Number(v).toFixed(3)}</span>
                  </div>
                ))
              ) : (
                <div className="text-[10px] text-[#707784]">no gains saved yet</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* (c) PER-BONE TABLE + (f) DARKONET SLOT STATUS */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
              Per-bone comparison
            </h3>
            <span className="font-mono-tabular text-[10px] text-[#707784]">
              {benchmark
                ? `${benchmark.perBone.filter((b) => b.correcting).length}/${benchmark.perBone.length} bones correcting`
                : 'not measured yet'}
            </span>
          </div>
          {benchmark && benchmark.perBone.length > 0 ? (
            <div className="max-h-52 overflow-y-auto rounded border border-white/6 bg-[#111214]">
              <table className="w-full text-left font-mono-tabular text-[11px]">
                <thead className="sticky top-0 bg-[#181a1e] text-[#707784] border-b border-white/6">
                  <tr>
                    <th className="px-3 py-1.5 font-normal">Bone</th>
                    <th className="px-3 py-1.5 font-normal">Converter ({benchmark.unit})</th>
                    <th className="px-3 py-1.5 font-normal">Baseline ({benchmark.unit})</th>
                    <th className="px-3 py-1.5 font-normal text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {benchmark.perBone.map((row) => (
                    <tr key={row.bone} className="border-b border-white/5 last:border-0">
                      <td className="px-3 py-1 text-[#eceef0]">{row.bone}</td>
                      <td className="px-3 py-1 text-[#e09f3e]">{row.converterErr.toFixed(2)}</td>
                      <td className="px-3 py-1 text-[#a1a7b3]">{row.baselineErr.toFixed(2)}</td>
                      <td className="px-3 py-1 text-right">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] uppercase ${
                            row.correcting
                              ? 'bg-[#6ec382]/15 text-[#6ec382]'
                              : 'bg-[#e09f3e]/15 text-[#f0cfa0]'
                          }`}
                        >
                          {row.correcting ? 'CORRECTING' : 'NOT YET'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center rounded bg-[#111214] border border-white/6 text-xs text-[#707784]">
              not measured yet
            </div>
          )}
        </div>

        {/* DarkoNet Slot Status */}
        <div className="rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
            <Cpu className="h-3.5 w-3.5 text-[#e09f3e]" />
            DarkoNet Slot Status
          </div>
          <div className="rounded bg-[#111214] border border-white/6 p-3 space-y-1.5 text-[11px] font-mono-tabular">
            <div className="flex justify-between">
              <span className="text-[#707784]">Active converter</span>
              <span className="text-[#eceef0]">{darkoNetSlot.activeConverter}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#707784]">Model file</span>
              <span className="text-[#eceef0] truncate max-w-[160px]">
                {darkoNetSlot.model?.fileName ?? 'none loaded'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#707784]">Version / size</span>
              <span className="text-[#eceef0]">
                {darkoNetSlot.model
                  ? `${darkoNetSlot.model.version} · ${(darkoNetSlot.model.byteLength / (1024 * 1024)).toFixed(2)} MB`
                  : 'not measured yet'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#707784]">Shadow score</span>
              <span className="text-[#e09f3e]">
                {darkoNetSlot.model?.candidateBenchmarkScore !== null &&
                darkoNetSlot.model?.candidateBenchmarkScore !== undefined
                  ? `${darkoNetSlot.model.candidateBenchmarkScore.toFixed(3)} SW`
                  : 'not measured yet'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#707784]">Hand-written score</span>
              <span className="text-[#a1a7b3]">
                {darkoNetSlot.model?.baselineBenchmarkScore !== null &&
                darkoNetSlot.model?.baselineBenchmarkScore !== undefined
                  ? `${darkoNetSlot.model.baselineBenchmarkScore.toFixed(3)} SW`
                  : 'not measured yet'}
              </span>
            </div>
          </div>
          {darkoNetSlot.model?.statusNote && (
            <p className="text-[10px] text-[#707784] leading-relaxed">
              {darkoNetSlot.model.statusNote}
            </p>
          )}
        </div>
      </section>

      {/* (e) AUDIT STRIP + (8e) FACING ROW */}
      <section className="rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
            Audit Strip &amp; Facing Row
          </h3>
          {selectedEntry?.status === 'reference-only' && (
            <span className="rounded border border-[#d46262]/45 bg-[#d46262]/15 px-2 py-0.5 font-mono-tabular text-[10px] text-[#f4b0b0]">
              REFERENCE-ONLY: {refOnlyTrigger}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono-tabular">
          <div className="rounded bg-[#111214] border border-white/6 p-3 space-y-1.5">
            {selectedEntry?.audit ? (
              <>
                <div className="text-[#eceef0]">
                  {selectedEntry.audit.cleanPct.toFixed(1)}% clean ·{' '}
                  {selectedEntry.audit.repairedPct.toFixed(1)}% repaired ·{' '}
                  {selectedEntry.audit.unrecoverablePct.toFixed(1)}% unrecoverable
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] text-[#a1a7b3]">
                  {Object.keys(reasonCounts).length > 0 ? (
                    Object.entries(reasonCounts).map(([code, cnt]) => (
                      <span key={code} className="rounded border border-white/10 px-1.5 py-0.5">
                        {code}: {cnt}
                      </span>
                    ))
                  ) : (
                    <span>0 questionable flags</span>
                  )}
                </div>
                {selectedEntry.elbowCheck && (
                  <div className="text-[10px] text-[#f0cfa0]">
                    Elbow flips:{' '}
                    {[
                      ...selectedEntry.elbowCheck.left.flipRanges,
                      ...selectedEntry.elbowCheck.right.flipRanges,
                    ].length > 0
                      ? [
                          ...selectedEntry.elbowCheck.left.flipRanges.map(
                            (r) => `L f${r.startFrame}–f${r.endFrame}`
                          ),
                          ...selectedEntry.elbowCheck.right.flipRanges.map(
                            (r) => `R f${r.startFrame}–f${r.endFrame}`
                          ),
                        ].join(' · ')
                      : 'none'}
                  </div>
                )}
              </>
            ) : (
              <div className="text-[#707784]">Audit: not measured yet</div>
            )}
          </div>

          {/* Section 8e — FACING ROW */}
          <div className="rounded bg-[#111214] border border-white/6 p-3 space-y-1.5">
            <div className="text-[10px] text-[#707784] uppercase">FACING (chest − pelvis coupled solver)</div>
            {selectedEntry?.facing ? (
              <>
                <div className="text-[#eceef0]">
                  Twist range: {selectedEntry.facing.twistMinDeg}°..{selectedEntry.facing.twistMaxDeg}° (med step {selectedEntry.facing.twistMedianStepDeg}°/f)
                </div>
                <div
                  className={
                    selectedEntry.facing.facingExceedsTenPct
                      ? 'text-[#f4b0b0]'
                      : 'text-[#a1a7b3]'
                  }
                >
                  Flip-repaired: {selectedEntry.facing.facingFlipRepairedPct.toFixed(1)}%
                  {selectedEntry.facing.facingExceedsTenPct ? ' (>10% FACING_FLIP_REPAIRED)' : ''}
                  {selectedEntry.facing.contestedFacingPct > 0
                    ? ` · contested ${selectedEntry.facing.contestedFacingPct.toFixed(1)}%`
                    : ''}
                </div>
                <div className="text-[10px] text-[#e09f3e]">
                  Turns:{' '}
                  {selectedEntry.facing.turns.length > 0
                    ? selectedEntry.facing.turns.map(describeTurnWindow).join(' · ')
                    : 'none detected'}
                </div>
              </>
            ) : (
              <div className="text-[#707784]">Facing: not measured yet</div>
            )}
          </div>
        </div>
      </section>

      {/* (g) VIDEO REVIEW + AUTO-PICK */}
      <section className="rounded-xl border border-white/10 bg-[#181a1e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#a1a7b3]">
              Video Review &amp; Auto-Pick
            </h3>
            <p className="text-[11px] text-[#707784]">
              License filter always runs first — auto-pick never overrides a license rejection.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#eceef0] cursor-pointer">
            <input
              type="checkbox"
              checked={autoPickEnabled}
              onChange={(e) => setAutoPickEnabled(e.target.checked)}
              className="accent-[#e09f3e]"
            />
            <Sparkles className="h-3.5 w-3.5 text-[#e09f3e]" />
            AUTO-PICK (10–20s windows)
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={reviewCategory}
            onChange={(e) => setReviewCategory(e.target.value as BehaviorCategoryId)}
            className="rounded-md border border-white/12 bg-[#111214] px-2.5 py-1.5 text-xs text-[#eceef0]"
          >
            {BEHAVIOR_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={reviewQuery}
            onChange={(e) => setReviewQuery(e.target.value)}
            className="flex-1 min-w-[200px] rounded-md border border-white/12 bg-[#111214] px-3 py-1.5 text-xs text-[#eceef0]"
            placeholder="Archive crawl keywords…"
          />
          <button
            type="button"
            disabled={searching}
            onClick={() => void handleSearchReview()}
            className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.14] disabled:opacity-40 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Reviewing…' : 'Review Candidates'}
          </button>
        </div>

        {reviewError && <div className="text-xs text-[#f4b0b0]">{reviewError}</div>}

        {reviewVerdicts.length > 0 && (
          <div className="max-h-56 overflow-y-auto rounded border border-white/6 bg-[#111214]">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-[#181a1e] text-[#707784] font-mono-tabular border-b border-white/6">
                <tr>
                  <th className="px-3 py-1.5 font-normal">Candidate</th>
                  <th className="px-3 py-1.5 font-normal">Det / Travel</th>
                  <th className="px-3 py-1.5 font-normal">Recognized</th>
                  <th className="px-3 py-1.5 font-normal">Verdict</th>
                  <th className="px-3 py-1.5 font-normal">Measured Reason</th>
                </tr>
              </thead>
              <tbody>
                {reviewVerdicts.map((v) => (
                  <tr key={v.identifier} className="border-b border-white/5 last:border-0">
                    <td className="px-3 py-1.5 text-[#eceef0] max-w-[220px] truncate">{v.title}</td>
                    <td className="px-3 py-1.5 font-mono-tabular text-[#a1a7b3]">
                      {v.detectionPct !== null ? `${v.detectionPct.toFixed(0)}%` : '—'} /{' '}
                      {v.pelvisTravelM !== null ? `${v.pelvisTravelM.toFixed(2)}m` : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-[#a1a7b3]">
                      {v.actionLabel
                        ? `${v.actionLabel} (${Math.round((v.actionConfidence ?? 0) * 100)}%)`
                        : '—'}
                    </td>
                    <td className="px-3 py-1.5 font-mono-tabular">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] ${
                          v.verdict === 'FEED'
                            ? 'bg-[#6ec382]/15 text-[#6ec382]'
                            : v.verdict === 'FEED-PARTIAL'
                              ? 'bg-[#e09f3e]/15 text-[#f0cfa0]'
                              : 'bg-[#d46262]/15 text-[#f4b0b0]'
                        }`}
                      >
                        {v.verdict}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-[#707784]">{v.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {autoPickLog.length > 0 && (
          <div className="text-[10px] font-mono-tabular text-[#707784]">
            Auto-pick audit log: {autoPickLog.length} licensed window(s) recorded (latest:{' '}
            {autoPickLog[0].title} {autoPickLog[0].windowStartSec}–
            {autoPickLog[0].windowStartSec + autoPickLog[0].windowLengthSec}s).
          </div>
        )}
      </section>
    </div>
  );
}
