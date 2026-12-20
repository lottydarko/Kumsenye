import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FolderOpen,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { BEHAVIOR_CATEGORIES, getBehaviorCategory } from '../data/behaviorCategories';
import {
  buildActionSequence,
  MAX_JOIN_BONE_JUMP_DEG,
  MAX_JOIN_HIP_JUMP_M,
} from '../lib/sequenceBuilder';
import type {
  ActionSequenceEntry,
  BehaviorCategoryId,
  KumsenyeMocapRigFile,
  SavedDanceEntry,
} from '../types/danceBrain';

interface BehaviorDatabasePanelProps {
  library: SavedDanceEntry[];
  sequences: ActionSequenceEntry[];
  onSaveSequence: (seq: ActionSequenceEntry) => Promise<void>;
  onDeleteSequence: (id: string) => Promise<void>;
  onLoadSequenceOnStage: (seq: ActionSequenceEntry) => void;
  onSendRigToTimeline: (rig: KumsenyeMocapRigFile, score: number | null) => void;
  onFilterCategory: (cat: BehaviorCategoryId | 'all') => void;
  selectedCategoryFilter: BehaviorCategoryId | 'all';
  onExportRig: (rig: KumsenyeMocapRigFile) => void;
}

export function BehaviorDatabasePanel({
  library,
  sequences,
  onSaveSequence,
  onDeleteSequence,
  onLoadSequenceOnStage,
  onSendRigToTimeline,
  onFilterCategory,
  selectedCategoryFilter,
  onExportRig,
}: BehaviorDatabasePanelProps) {
  const [seqName, setSeqName] = useState('');
  const [crossfadeFrames, setCrossfadeFrames] = useState(8);
  const [chainIds, setChainIds] = useState<string[]>([]);
  const [previewSeq, setPreviewSeq] = useState<ActionSequenceEntry | null>(null);

  // Per-category compare score rollup
  const rollup = useMemo(() => {
    return BEHAVIOR_CATEGORIES.map((cat) => {
      const items = library.filter((e) => (e.category ?? 'dance') === cat.id);
      const scored = items.filter((e) => e.bestScore !== null);
      const learnedCount = items.filter((e) => e.status === 'learned').length;
      const meanErr =
        scored.length > 0
          ? scored.reduce((sum, e) => sum + (e.bestScore ?? 0), 0) / scored.length
          : null;
      const bestErr =
        scored.length > 0
          ? Math.min(...scored.map((e) => e.bestScore ?? Infinity))
          : null;
      return {
        cat,
        count: items.length,
        learnedCount,
        scoredCount: scored.length,
        meanErr,
        bestErr,
      };
    });
  }, [library]);

  const chainClips = useMemo(
    () =>
      chainIds
        .map((id) => library.find((e) => e.id === id))
        .filter((e): e is SavedDanceEntry => Boolean(e)),
    [chainIds, library]
  );

  const handleAddToChain = (id: string) => {
    setChainIds((prev) => [...prev, id]);
    setPreviewSeq(null);
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    setChainIds((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setPreviewSeq(null);
  };

  const handleBuildSequence = async () => {
    if (chainClips.length < 2) return;
    const built = buildActionSequence(seqName, chainClips, crossfadeFrames);
    setPreviewSeq(built);
    await onSaveSequence(built);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
      {/* Per-Category Score Rollup */}
      <section className="rounded-xl border border-white/8 bg-[#181a1e] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#eceef0]">
              Behavior Category Rollup
            </h2>
            <p className="text-[11px] text-[#707784]">
              Compare errors rolled up per family — click a category to filter the library.
            </p>
          </div>
          {selectedCategoryFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterCategory('all')}
              className="text-[11px] text-[#e09f3e] hover:underline cursor-pointer"
            >
              Show all
            </button>
          )}
        </div>

        <div className="divide-y divide-white/6">
          {rollup.map((row) => {
            const isSelected = selectedCategoryFilter === row.cat.id;
            return (
              <button
                key={row.cat.id}
                type="button"
                onClick={() =>
                  onFilterCategory(isSelected ? 'all' : row.cat.id)
                }
                className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#e09f3e]/10' : 'hover:bg-white/[0.025]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.cat.accentHex }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#eceef0]">
                      {row.cat.shortLabel}
                      <span className="ml-1.5 text-[10px] font-normal text-[#707784]">
                        {row.count} {row.count === 1 ? 'clip' : 'clips'}
                        {row.learnedCount > 0 ? ` · ${row.learnedCount} learned` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="font-mono-tabular text-[11px] shrink-0 text-right">
                  {row.meanErr !== null ? (
                    <span
                      className={
                        row.meanErr <= 0.2
                          ? 'text-[#6ec382]'
                          : row.meanErr <= 0.35
                            ? 'text-[#e09f3e]'
                            : 'text-[#d46262]'
                      }
                    >
                      avg {row.meanErr.toFixed(3)} SW
                      {row.bestErr !== null && row.scoredCount > 1
                        ? ` (best ${row.bestErr.toFixed(3)})`
                        : ''}
                    </span>
                  ) : (
                    <span className="text-[#707784]">
                      {row.count > 0 ? 'unscored' : 'no coverage'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Action Sequence Assembler (top-level chained behaviors) */}
      <section className="rounded-xl border border-white/8 bg-[#181a1e] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#eceef0] flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-[#e09f3e]" />
              Action Sequences
            </h2>
            <p className="text-[11px] text-[#707784]">
              Chain behaviors with crossfades and continuous pelvis path. Flags bone pops &gt;{' '}
              {MAX_JOIN_BONE_JUMP_DEG}°/f or hip jumps &gt; {MAX_JOIN_HIP_JUMP_M} m.
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Controls */}
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={seqName}
              onChange={(e) => setSeqName(e.target.value)}
              placeholder="Sequence name (e.g. Cross → Draw → Fall)"
              className="flex-1 min-w-[180px] rounded-md border border-white/10 bg-[#111214] px-3 py-1.5 text-xs text-[#eceef0] placeholder-[#707784] focus:border-[#e09f3e]/60 focus:outline-none"
            />
            <label className="flex items-center gap-1.5 text-[11px] text-[#a1a7b3]">
              Fade (f)
              <input
                type="number"
                min={0}
                max={24}
                value={crossfadeFrames}
                onChange={(e) => setCrossfadeFrames(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                className="w-12 rounded border border-white/10 bg-[#111214] px-2 py-1 font-mono-tabular text-xs text-[#eceef0]"
              />
            </label>
            <button
              type="button"
              disabled={chainClips.length < 2}
              onClick={handleBuildSequence}
              className="inline-flex items-center gap-1 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Assemble
            </button>
          </div>

          {/* Quick-add pills from library */}
          {library.length === 0 ? (
            <div className="text-[11px] text-[#707784]">
              Save at least two behavior clips in the library to assemble a sequence.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-[68px] overflow-y-auto">
              {library.map((clip) => {
                const cat = getBehaviorCategory(clip.category);
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => handleAddToChain(clip.id)}
                    className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#111214] px-2 py-0.5 text-[10px] text-[#a1a7b3] hover:text-[#eceef0] hover:border-white/25 cursor-pointer"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: cat.accentHex }}
                    />
                    <span className="truncate max-w-[140px]">{clip.name}</span>
                    <Plus className="h-2.5 w-2.5 text-[#707784]" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Chain */}
          {chainClips.length > 0 && (
            <div className="rounded-lg border border-white/8 bg-[#111214] divide-y divide-white/6">
              {chainClips.map((c, idx) => (
                <div key={`${c.id}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-[10px] text-[#707784]">{idx + 1}.</span>
                    <span className="truncate text-[#eceef0]">{c.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[#707784]">
                      {c.rig.frames.length}f
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, idx > 0 ? -1 : 1)}
                      className="p-0.5 text-[#707784] hover:text-[#eceef0] cursor-pointer"
                      title="Reorder"
                    >
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setChainIds((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-0.5 text-[#707784] hover:text-[#d46262] cursor-pointer"
                      title="Remove from chain"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Latest Join Audit */}
          {previewSeq && (
            <div
              className={`rounded-md border px-3 py-2 text-[11px] flex items-start gap-2 ${
                previewSeq.flagged
                  ? 'border-[#d46262]/45 bg-[#d46262]/12 text-[#f4b0b0]'
                  : 'border-[#6ec382]/35 bg-[#6ec382]/10 text-[#b7ecc3]'
              }`}
            >
              {previewSeq.flagged ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#d46262]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#6ec382]" />
              )}
              <div className="space-y-0.5">
                <div className="font-medium">
                  {previewSeq.flagged
                    ? previewSeq.flagReason
                    : `Clean joins · ${previewSeq.totalFrames}f · ${previewSeq.pelvisTravelMeters.toFixed(2)}m continuous hip travel`}
                </div>
                <div className="font-mono-tabular text-[10px] opacity-80">
                  {previewSeq.joins
                    .map(
                      (j) =>
                        `J${j.joinIndex}: ${j.maxBoneJumpDeg.toFixed(0)}°/f, ${j.hipJumpMeters.toFixed(2)}m`
                    )
                    .join(' · ')}
                </div>
              </div>
            </div>
          )}

          {/* Saved Sequences */}
          {sequences.length > 0 && (
            <div className="divide-y divide-white/6 rounded-lg border border-white/8 bg-[#111214] max-h-[160px] overflow-y-auto">
              {sequences.map((seq) => (
                <div key={seq.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#eceef0]">{seq.name}</div>
                    <div className="font-mono-tabular text-[10px] text-[#707784] truncate">
                      {seq.clipNames.length} clips · {seq.totalFrames}f ·{' '}
                      {seq.pelvisTravelMeters.toFixed(2)}m ·{' '}
                      <span className={seq.flagged ? 'text-[#d46262]' : 'text-[#6ec382]'}>
                        {seq.flagged ? 'FLAGGED' : 'CLEAN'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadSequenceOnStage(seq)}
                      className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-[#eceef0] hover:bg-white/[0.08] cursor-pointer"
                    >
                      <FolderOpen className="h-2.5 w-2.5 inline mr-1" />
                      Stage
                    </button>
                    {!seq.flagged && (
                      <button
                        type="button"
                        onClick={() => onSendRigToTimeline(seq.rig, seq.bestScore)}
                        className="rounded border border-[#e09f3e]/35 bg-[#e09f3e]/10 px-2 py-0.5 text-[10px] text-[#f0cfa0] hover:bg-[#e09f3e]/20 cursor-pointer"
                      >
                        <ArrowRight className="h-2.5 w-2.5 inline mr-1" />
                        Timeline
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onExportRig(seq.rig)}
                      className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
                      title="Export sequence JSON"
                    >
                      <Download className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSequence(seq.id)}
                      className="p-0.5 text-[#707784] hover:text-[#d46262] cursor-pointer"
                      title="Delete sequence"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
