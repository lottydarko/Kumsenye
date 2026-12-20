import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { CastHead, HeadKind } from '../types/kumsenye';
import { HeadPortrait } from './HeadPortrait';
import { FaceCastPanel } from './FaceCastPanel';
import { FaceLibraryPanel } from './FaceLibraryPanel';
import { computeCastSegmentMasses, PERSON_ANCHOR_HEIGHT_M } from '../lib/rapierPhysics';

interface HeadsLibraryProps {
  cast: CastHead[];
  focusedHeadId: string | null;
  selectedDialogueLabel: string | null;
  onFocusHead: (headId: string) => void;
  onAssignToSelectedDialogue: (castId: string) => void;
}

type FilterKey = 'all' | HeadKind;

export function HeadsLibrary({
  cast,
  focusedHeadId,
  selectedDialogueLabel,
  onFocusHead,
  onAssignToSelectedDialogue,
}: HeadsLibraryProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(
    () => ({
      all: cast.length,
      vsplat: cast.filter((c) => c.kind === 'vsplat').length,
      'morph-statue': cast.filter((c) => c.kind === 'morph-statue').length,
      'queued-portrait': cast.filter((c) => c.kind === 'queued-portrait').length,
    }),
    [cast]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cast.filter((head) => {
      if (filter !== 'all' && head.kind !== filter) return false;
      if (!q) return true;
      return (
        head.name.toLowerCase().includes(q) ||
        head.sourceFormat.toLowerCase().includes(q) ||
        head.role.toLowerCase().includes(q)
      );
    });
  }, [cast, filter, query]);

  const activeHead =
    cast.find((c) => c.id === focusedHeadId) ?? visible[0] ?? cast[0];

  const tabs: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All Heads', count: counts.all },
    { key: 'vsplat', label: 'Bone-Rigged', count: counts.vsplat },
    { key: 'morph-statue', label: 'Morph Statues', count: counts['morph-statue'] },
    { key: 'queued-portrait', label: 'Queued', count: counts['queued-portrait'] },
  ];

  return (
    <div className="space-y-5">
      {/* Header + department rule */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-semibold text-[#eceef0] tracking-tight">
            Heads Library
          </h1>
          <p className="text-sm text-[#a1a7b3] mt-1">
            Premade heads only — no procedurally built primitive faces. Once measured, each head stays in the library and performs through the shared 4-channel contract at 24 fps.
          </p>
        </div>
        <div className="font-mono-tabular text-xs text-[#707784] whitespace-nowrap">
          {counts.vsplat} vsplats · {counts['morph-statue']} morph · {counts['queued-portrait']} queued
        </div>
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/8 bg-[#181a1e] p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                filter === t.key
                  ? 'bg-[#252830] text-[#eceef0]'
                  : 'text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
            >
              {t.label}{' '}
              <span className="font-mono-tabular text-[#707784] ml-1">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#707784]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or format..."
            className="w-full rounded-md border border-white/10 bg-[#181a1e] pl-8 pr-3 py-1.5 text-xs text-[#eceef0] placeholder:text-[#707784] focus:border-[#e09f3e] focus:outline-none"
          />
        </div>
      </div>

      {/* Shelf + Selected Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {visible.map((head) => {
            const isSelected = activeHead?.id === head.id;
            return (
              <button
                key={head.id}
                type="button"
                onClick={() => onFocusHead(head.id)}
                className={`group flex flex-col text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#e09f3e]/65 bg-[#1e2026]'
                    : 'border-white/8 bg-[#181a1e] hover:border-white/16 hover:bg-[#1c1e24]'
                }`}
              >
                <HeadPortrait head={head} className="aspect-square w-full rounded-md mb-2.5" />
                <div className="text-sm font-medium text-[#eceef0] truncate">{head.name}</div>
                <div className="text-[11px] text-[#707784] truncate mt-0.5">
                  {head.kind === 'vsplat'
                    ? `${head.totalBones} bones · ${head.facialBones} facial`
                    : head.kind === 'morph-statue'
                      ? 'GLB morph · numeric OK'
                      : 'Queued · Hunyuan3D'}
                </div>
              </button>
            );
          })}
          {visible.length === 0 && (
            <div className="col-span-full rounded-lg border border-dashed border-white/10 bg-[#181a1e] px-6 py-10 text-center text-sm text-[#707784]">
              No heads match “{query}”.
            </div>
          )}
        </div>

        {/* Detail Inspector */}
        {activeHead && (
          <aside className="rounded-lg border border-white/8 bg-[#181a1e] p-4 space-y-4 lg:sticky lg:top-6">
            <HeadPortrait head={activeHead} className="aspect-square w-full rounded-md" size="lg" />

            <div className="space-y-1">
              <div className="text-xs text-[#707784]">{activeHead.role}</div>
              <h2 className="font-display text-lg font-semibold text-[#eceef0]">
                {activeHead.name}
              </h2>
              <p className="text-xs text-[#a1a7b3]">{activeHead.sourceFormat}</p>
            </div>

            <div className="space-y-1.5 border-t border-white/8 pt-3 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#707784]">Rig state</span>
                <span className="text-[#eceef0] text-right">{activeHead.rigStatus}</span>
              </div>
              {activeHead.totalBones && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#707784]">Bone count</span>
                  <span className="font-mono-tabular text-[#eceef0]">
                    {activeHead.totalBones} total / {activeHead.facialBones} facial
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#707784]">Proof gate</span>
                <span
                  className={
                    activeHead.proofStatus === 'verified-rig'
                      ? 'text-[#6e9b7b]'
                      : activeHead.proofStatus === 'deform-numeric'
                        ? 'text-[#e09f3e]'
                        : 'text-[#a1a7b3]'
                  }
                >
                  {activeHead.proofStatus === 'verified-rig'
                    ? 'Rig harness verified (binary external)'
                    : activeHead.proofStatus === 'deform-numeric'
                      ? 'Deform numeric only (tuning owed)'
                      : 'Queued for conversion'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#707784]">Rapier anchor</span>
                <span className="font-mono-tabular text-[#eceef0]">
                  {PERSON_ANCHOR_HEIGHT_M.toFixed(2)} m · {computeCastSegmentMasses(PERSON_ANCHOR_HEIGHT_M).totalMassKg.toFixed(1)} kg
                </span>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-white/8 pt-3">
              <div className="text-xs font-medium text-[#eceef0]">Measurement note</div>
              <p className="text-xs text-[#a1a7b3] leading-relaxed">
                {activeHead.measurementNote}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-white/8 pt-3">
              <div className="text-xs font-medium text-[#eceef0]">Known limits</div>
              <ul className="space-y-1 text-xs text-[#a1a7b3]">
                {activeHead.knownLimits.map((lim) => (
                  <li key={lim} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 rounded-full bg-[#707784] shrink-0" />
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            </div>

            {activeHead.canBindDialogue ? (
              <button
                type="button"
                onClick={() => onAssignToSelectedDialogue(activeHead.id)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#e09f3e] px-3 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer transition-colors"
              >
                {selectedDialogueLabel
                  ? `Assign to “${selectedDialogueLabel}”`
                  : 'Use in New Dialogue Line'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <div className="rounded-md border border-white/10 bg-[#121316] px-3 py-2 text-xs text-[#707784]">
                Binding locked until Hunyuan3D GLB conversion and morph transplant complete.
              </div>
            )}
          </aside>
        )}
      </div>
      {/* Section 3: Explicit Face Cast Panel */}
      {activeHead && <FaceCastPanel key={activeHead.id} bodyHead={activeHead} allHeads={cast} />}
      {/* Section 4: Per-Person Face Fidelity & Bounded Emotion Dial (Amendment 22) */}
      {activeHead && <FaceLibraryPanel key={`fl-${activeHead.id}`} head={activeHead} />}
    </div>
  );
}
