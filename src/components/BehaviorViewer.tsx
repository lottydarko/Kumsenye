import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bone,
  CheckCircle2,
  Columns2,
  Eye,
  Pause,
  Play,
  Repeat,
  ShieldAlert,
} from 'lucide-react';
import { BEHAVIOR_CATEGORIES, getBehaviorCategory } from '../data/behaviorCategories';
import {
  evaluateClipAutoCheck,
  getEntrySeconds,
  loadRigChecks,
  saveRigChecks,
  type AutoCheckVerdict,
} from '../lib/autoLearningEngine';
import { loadDarkoNetSlotState } from '../lib/converterSlot';
import { listSavedDances } from '../lib/danceBrainStore';
import { decodeCompactLandmarks, drawTrackedSkeletonOverlay } from '../lib/poseTracker';
import {
  BRAIN_PURPOSE_LINE,
  computePreservationReportWithLiveRapier,
  formatEntryPreservationLine,
} from '../lib/preservationEngine';
import { RAPIER_OFFLINE_EVENT } from '../lib/rapierPhysics';
import type { BinaryAsset } from '../lib/stageAssetStore';
import type { SavedDanceEntry } from '../types/danceBrain';
import type { CastHead, FaceFrame, WorkspaceTab } from '../types/kumsenye';
import {
  CAST_CONTAINMENT_EVENT,
  loadCastContainmentVerdicts,
  type CastContainmentVerdict,
} from '../types/oralRig';
import { LiveSideBySide } from './LiveSideBySide';
import { VSplatStage, type RigCheckVerdict } from './VSplatStage';

interface BehaviorViewerProps {
  cast: CastHead[];
  sharedVsplats: Record<string, BinaryAsset>;
  sharedIdle: BinaryAsset | null;
  onIngestStageFiles: (files: File[]) => void;
  onOpenRoom: (tab: WorkspaceTab) => void;
}

const NEUTRAL_FACE: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };
const VIEWER_FPS = 24;

function formatTime(frames: number): string {
  const sec = Math.max(0, frames / VIEWER_FPS);
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BehaviorViewer({
  cast,
  sharedVsplats,
  sharedIdle,
  onIngestStageFiles,
  onOpenRoom,
}: BehaviorViewerProps) {
  const [entries, setEntries] = useState<SavedDanceEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeCastId, setActiveCastId] = useState<string>(() => {
    const lotty = cast.find((c) => c.id === 'lotty' && sharedVsplats[c.id]);
    return lotty?.id ?? cast.find((c) => sharedVsplats[c.id])?.id ?? cast[0]?.id ?? 'lotty';
  });
  const [rigChecks, setRigChecks] = useState<Record<string, RigCheckVerdict>>(() => loadRigChecks());
  const [containmentVerdicts, setContainmentVerdicts] = useState<Record<string, CastContainmentVerdict>>(
    () => loadCastContainmentVerdicts()
  );

  // Playback & Inspection Controls
  const [isPlaying, setIsPlaying] = useState(true);
  const [loopClip, setLoopClip] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [xrayViewMode, setXrayViewMode] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [showReferenceShelf, setShowReferenceShelf] = useState(false);
  const [playheadFrame, setPlayheadFrame] = useState(0);

  const stageSkeletonRef = useRef<HTMLCanvasElement | null>(null);
  const evidenceSkeletonRef = useRef<HTMLCanvasElement | null>(null);

  const slotState = useMemo(() => loadDarkoNetSlotState(), []);

  useEffect(() => {
    let alive = true;
    listSavedDances().then((rows) => {
      if (alive) setEntries(rows);
    });
    const onCont = () => setContainmentVerdicts(loadCastContainmentVerdicts());
    window.addEventListener(CAST_CONTAINMENT_EVENT, onCont);
    return () => {
      alive = false;
      window.removeEventListener(CAST_CONTAINMENT_EVENT, onCont);
    };
  }, []);

  const activeHead = useMemo(
    () => cast.find((c) => c.id === activeCastId) ?? cast[0],
    [cast, activeCastId]
  );
  const activeVsplat = sharedVsplats[activeHead?.id ?? ''] ?? null;
  const activeRigCheck = activeHead ? rigChecks[activeHead.id] ?? null : null;

  const verdicts = useMemo(() => {
    const map: Record<string, AutoCheckVerdict> = {};
    for (const e of entries) {
      map[e.id] = evaluateClipAutoCheck(e, activeRigCheck);
    }
    return map;
  }, [entries, activeRigCheck]);

  // Sort helper: measured scores first, UNMEASURED last (Amendment 24)
  const sortEntries = useCallback((list: SavedDanceEntry[]) => {
    return [...list].sort((a, b) => {
      const aMeasured = a.preservation !== undefined || a.bestScore !== null;
      const bMeasured = b.preservation !== undefined || b.bestScore !== null;
      if (aMeasured !== bMeasured) return aMeasured ? -1 : 1;
      const aRet = a.preservation?.energyRetainedPct ?? (a.bestScore !== null ? 100 - a.bestScore * 100 : -1);
      const bRet = b.preservation?.energyRetainedPct ?? (b.bestScore !== null ? 100 - b.bestScore * 100 : -1);
      if (aRet !== bRet) return bRet - aRet;
      return b.updatedAt - a.updatedAt;
    });
  }, []);

  const { learnedByCategory, orderedLearned, referenceOnlyList } = useMemo(() => {
    const learned: SavedDanceEntry[] = [];
    const refOnly: SavedDanceEntry[] = [];
    for (const e of entries) {
      if (verdicts[e.id]?.status === 'PASS') learned.push(e);
      else refOnly.push(e);
    }
    const grouped: Record<string, SavedDanceEntry[]> = {};
    for (const cat of BEHAVIOR_CATEGORIES) {
      grouped[cat.id] = sortEntries(learned.filter((e) => (e.category ?? 'dance') === cat.id));
    }
    const flatOrdered = BEHAVIOR_CATEGORIES.flatMap((cat) => grouped[cat.id]);
    return {
      learnedByCategory: grouped,
      orderedLearned: flatOrdered,
      referenceOnlyList: sortEntries(refOnly),
    };
  }, [entries, verdicts, sortEntries]);

  // Auto-open directly onto the first learned behavior (Amendment 24: max 2 clicks to watch)
  useEffect(() => {
    if (selectedId && entries.some((e) => e.id === selectedId)) return;
    const first = orderedLearned[0] ?? referenceOnlyList[0] ?? null;
    if (first) {
      setSelectedId(first.id);
      setPlayheadFrame(0);
    }
  }, [selectedId, entries, orderedLearned, referenceOnlyList]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? orderedLearned[0] ?? null,
    [entries, selectedId, orderedLearned]
  );

  const totalFrames = activeEntry?.rig?.frames?.length ?? 0;

  // Deterministic 24 fps loop clock for selected behavior
  useEffect(() => {
    if (!isPlaying || totalFrames <= 0) return;
    const frameMs = 1000 / VIEWER_FPS;
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      acc += now - last;
      last = now;
      if (acc >= frameMs) {
        const step = Math.floor(acc / frameMs);
        acc -= step * frameMs;
        setPlayheadFrame((prev) => {
          const next = prev + step;
          if (next >= totalFrames) {
            if (loopClip) return next % totalFrames;
            setIsPlaying(false);
            return totalFrames - 1;
          }
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, totalFrames, loopClip]);

  // Keyboard Up / Down arrow clip navigation (Amendment 24)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const list = orderedLearned.length > 0 ? orderedLearned : entries;
      if (list.length === 0) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const curIdx = list.findIndex((item) => item.id === activeEntry?.id);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (curIdx + 1) % list.length
            : (curIdx - 1 + list.length) % list.length;
        setSelectedId(list[nextIdx].id);
        setPlayheadFrame(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orderedLearned, entries, activeEntry?.id]);

  const currentFrameData = useMemo(() => {
    if (!activeEntry || totalFrames === 0) return null;
    const idx = Math.min(totalFrames - 1, Math.max(0, playheadFrame));
    const frame = activeEntry.rig.frames[idx];
    const pelvisT = (frame as unknown as { __pelvisT?: [number, number, number] })?.__pelvisT ?? null;
    const compact = activeEntry.previewLandmarks?.[idx] ?? null;
    return { idx, bodyPose: frame?.body ?? null, pelvisT, compact };
  }, [activeEntry, totalFrames, playheadFrame]);

  // Frame-locked source skeleton render on right evidence panel + stage overlay
  useEffect(() => {
    const decoded = decodeCompactLandmarks(currentFrameData?.compact ?? null);
    const drawOn = (canvas: HTMLCanvasElement | null, enabled: boolean) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (!enabled) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      drawTrackedSkeletonOverlay(
        ctx,
        canvas.width,
        canvas.height,
        decoded,
        activeEntry?.framing ?? 'full',
        false
      );
    };
    drawOn(evidenceSkeletonRef.current, Boolean(activeEntry));
    drawOn(stageSkeletonRef.current, showSkeleton && !compareMode && Boolean(activeEntry));
  }, [currentFrameData?.compact, activeEntry, showSkeleton, compareMode]);

  const [livePreservation, setLivePreservation] = useState<SavedDanceEntry['preservation'] | null>(null);
  const [rapierToggleTick, setRapierToggleTick] = useState(0);

  useEffect(() => {
    const onOfflineToggle = () => setRapierToggleTick((n) => n + 1);
    window.addEventListener(RAPIER_OFFLINE_EVENT, onOfflineToggle);
    return () => window.removeEventListener(RAPIER_OFFLINE_EVENT, onOfflineToggle);
  }, []);

  useEffect(() => {
    if (!activeEntry) {
      setLivePreservation(null);
      return;
    }
    if (
      activeEntry.preservation?.physicsSource === 'rapier-live' ||
      activeEntry.preservation?.physicsSource === 'physics-offline'
    ) {
      setLivePreservation(activeEntry.preservation);
      if (rapierToggleTick === 0) return;
    }
    let cancelled = false;
    void computePreservationReportWithLiveRapier({
      rigFrames: activeEntry.rig.frames,
      movementErrorSw: activeEntry.bestScore ?? activeEntry.accuracy?.overallErrorSw ?? null,
      facingErrorDeg: activeEntry.facing?.twistMedianStepDeg ?? 0,
      breathSynced: true,
      category: activeEntry.category,
    }).then((rep) => {
      if (!cancelled) setLivePreservation(rep);
    });
    return () => {
      cancelled = true;
    };
  }, [activeEntry, rapierToggleTick]);

  const preservation = livePreservation ?? activeEntry?.preservation ?? null;

  const handleRigCheck = useCallback((verdict: RigCheckVerdict) => {
    setRigChecks((prev) => {
      const existing = prev[verdict.castId];
      if (existing && existing.status === verdict.status && existing.matchedContractBones === verdict.matchedContractBones) {
        return prev;
      }
      const next = { ...prev, [verdict.castId]: verdict };
      saveRigChecks(next);
      return next;
    });
  }, []);

  const activeVerdict = activeEntry ? verdicts[activeEntry.id] : null;
  const activeCatDef = activeEntry ? getBehaviorCategory(activeEntry.category ?? 'dance') : null;

  return (
    <div className="h-[calc(100vh-61px)] w-full overflow-hidden bg-[#111214] text-[#eceef0] flex flex-col">
      {/* Main 3-column Viewer Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT RAIL: All 7 Behavior Categories + Reference-only Shelf */}
        <aside className="w-64 shrink-0 border-r border-white/6 flex flex-col overflow-y-auto px-3 py-4 space-y-4">
          <div className="flex items-center justify-between px-2">
            <div>
              <h1 className="font-display text-sm font-semibold text-[#eceef0]">Behavior Viewer</h1>
              <p className="text-[10px] text-[#7f8694]">Up / Down keys step clips</p>
            </div>
            <span className="font-mono-tabular text-[11px] text-[#6ec382]">
              {orderedLearned.length} learned
            </span>
          </div>

          {orderedLearned.length === 0 && referenceOnlyList.length === 0 && (
            <div className="rounded-md border border-white/8 bg-[#181a1e] p-3 text-xs text-[#989fab] space-y-2">
              <p>No learned behaviors saved yet.</p>
              <button
                type="button"
                onClick={() => onOpenRoom('home')}
                className="text-xs font-medium text-[#e09f3e] hover:underline cursor-pointer"
              >
                Open Home String to capture →
              </button>
            </div>
          )}

          <div className="space-y-4">
            {BEHAVIOR_CATEGORIES.map((cat) => {
              const clips = learnedByCategory[cat.id] ?? [];
              if (clips.length === 0) return null;
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="px-2 flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
                    <span>{cat.shortLabel}</span>
                    <span className="font-mono-tabular">{clips.length}</span>
                  </div>
                  <div className="space-y-1">
                    {clips.map((entry) => {
                      const active = entry.id === activeEntry?.id;
                      const pres = entry.preservation;
                      const unmeasured = !pres && entry.bestScore === null;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(entry.id);
                            setPlayheadFrame(0);
                          }}
                          className={`w-full text-left rounded-md px-2.5 py-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#e09f3e]/16 border border-[#e09f3e]/45 text-[#eceef0]'
                              : 'border border-transparent hover:bg-white/[0.04] text-[#b5bbc6]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-medium">{entry.name}</span>
                            <span className="font-mono-tabular text-[10px] text-[#7f8694] shrink-0">
                              {getEntrySeconds(entry).toFixed(1)}s
                            </span>
                          </div>
                          <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[#7f8694]">
                            {unmeasured
                              ? 'UNMEASURED'
                              : pres
                                ? `${pres.energyRetainedPct}% energy · ${pres.movementErrorSw.toFixed(3)} SW`
                                : `${entry.bestScore?.toFixed(3)} SW · ${entry.detectionPct.toFixed(0)}% det`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Separate Reference-only Shelf */}
          {referenceOnlyList.length > 0 && (
            <div className="border-t border-white/8 pt-3 space-y-1.5">
              <button
                type="button"
                onClick={() => setShowReferenceShelf((v) => !v)}
                className="w-full px-2 flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#e09f3e] cursor-pointer"
              >
                <span>Reference-only ({referenceOnlyList.length})</span>
                <span>{showReferenceShelf ? 'Hide' : 'Show'}</span>
              </button>
              {showReferenceShelf && (
                <div className="space-y-1">
                  {referenceOnlyList.map((entry) => {
                    const active = entry.id === activeEntry?.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(entry.id);
                          setPlayheadFrame(0);
                        }}
                        className={`w-full text-left rounded-md px-2.5 py-1.5 text-[11px] cursor-pointer ${
                          active
                            ? 'bg-[#d46262]/15 border border-[#d46262]/45 text-[#ffb0b0]'
                            : 'text-[#8d94a0] hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="truncate font-medium">{entry.name}</div>
                        <div className="truncate text-[10px] text-[#a17878]">
                          {verdicts[entry.id]?.reason ?? 'Reference-only'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* CENTER DOMINANT STAGE / COMPARE */}
        <main className="flex-1 min-w-0 flex flex-col p-4 gap-3 bg-[#0e0f12]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#8d94a0]">
                <span>{activeCatDef?.label ?? 'Behavior'}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate font-medium text-[#eceef0]">
                  {activeEntry?.name ?? 'Select a behavior'}
                </span>
              </div>
              {activeEntry && (
                <div className="font-mono-tabular text-[11px] text-[#989fab] truncate">
                  {formatEntryPreservationLine(activeEntry)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setLoopClip((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                  loopClip ? 'bg-[#e09f3e]/20 text-[#f3cb89]' : 'text-[#8d94a0] hover:bg-white/[0.06]'
                }`}
              >
                <Repeat className="h-3 w-3" />
                Loop
              </button>
              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                  showSkeleton ? 'bg-[#6ec382]/20 text-[#9be8ac]' : 'text-[#8d94a0] hover:bg-white/[0.06]'
                }`}
              >
                <Bone className="h-3 w-3" />
                Skeleton
              </button>
              <button
                type="button"
                onClick={() => setXrayViewMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                  xrayViewMode ? 'bg-[#5ea3d9]/20 text-[#9ed0f5]' : 'text-[#8d94a0] hover:bg-white/[0.06]'
                }`}
              >
                <Eye className="h-3 w-3" />
                X-Ray Check
              </button>
              <button
                type="button"
                onClick={() => setCompareMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                  compareMode ? 'bg-[#e09f3e] text-[#111214] font-semibold' : 'border border-white/12 text-[#cfd4dc] hover:bg-white/[0.06]'
                }`}
              >
                <Columns2 className="h-3 w-3" />
                Compare
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative rounded-lg overflow-hidden bg-[#0c0d0f]">
            {compareMode && activeHead ? (
              <LiveSideBySide
                castHead={activeHead}
                vsplatFile={activeVsplat}
                idleFile={sharedIdle}
                playbackEntry={activeEntry}
                playbackFrame={playheadFrame}
                xrayViewMode={xrayViewMode}
              />
            ) : (
              activeHead && (
                <div className="relative w-full h-full">
                  <VSplatStage
                    head={activeHead}
                    sample={NEUTRAL_FACE}
                    bodyPose={currentFrameData?.bodyPose ?? null}
                    pelvisT={currentFrameData?.pelvisT ?? null}
                    gain={2.0}
                    vsplatFile={activeVsplat}
                    idleFile={sharedIdle}
                    cameraMode={xrayViewMode ? 'face' : 'body'}
                    showOralRig={true}
                    xrayViewMode={xrayViewMode}
                    onDropFiles={onIngestStageFiles}
                    onRigCheck={handleRigCheck}
                  />
                  <canvas
                    ref={stageSkeletonRef}
                    width={960}
                    height={640}
                    className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                      showSkeleton ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>
              )
            )}
          </div>
        </main>

        {/* RIGHT EVIDENCE PANEL: Source Video/Skeleton + Audit + Preservation + Cast Switcher */}
        <aside className="w-72 lg:w-80 shrink-0 border-l border-white/6 px-4 py-4 overflow-y-auto space-y-4 bg-[#14161a]">
          <div className="text-[11px] text-[#cfd4dc] leading-snug border-b border-white/8 pb-3">
            {BRAIN_PURPOSE_LINE}
          </div>

          {/* Frame-locked source skeleton preview */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              <span>Source Track</span>
              <span className="font-mono-tabular text-[#8d94a0]">
                {activeEntry ? `${activeEntry.detectionPct.toFixed(1)}% det` : '—'}
              </span>
            </div>
            <div className="aspect-video w-full rounded border border-white/10 bg-[#090a0c] overflow-hidden relative">
              <canvas
                ref={evidenceSkeletonRef}
                width={320}
                height={180}
                className="w-full h-full object-contain"
              />
              {!currentFrameData?.compact && (
                <div className="absolute inset-0 flex items-center justify-center text-[10px] text-[#686f7c]">
                  No preview landmarks saved
                </div>
              )}
            </div>
          </section>

          {/* Audit & Converter Evidence */}
          {activeEntry && (
            <section className="space-y-1.5 border-t border-white/8 pt-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#7f8694]">Audit</span>
                <span
                  className={`inline-flex items-center gap-1 font-mono-tabular font-semibold ${
                    activeVerdict?.status === 'PASS' ? 'text-[#6ec382]' : 'text-[#f08080]'
                  }`}
                >
                  {activeVerdict?.status === 'PASS' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <ShieldAlert className="h-3 w-3" />
                  )}
                  {activeVerdict?.status ?? 'UNMEASURED'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#7f8694]">Converter</span>
                <span className="font-mono-tabular text-[#eceef0]">{slotState.activeConverter}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#7f8694]">Framing / Travel</span>
                <span className="font-mono-tabular text-[#eceef0]">
                  {activeEntry.framing} ·{' '}
                  {typeof activeEntry.pelvisTravelMeters === 'number'
                    ? `${activeEntry.pelvisTravelMeters.toFixed(2)}m`
                    : 'n/a'}
                </span>
              </div>
              {activeEntry.poseBrain?.recognition && (
                <div className="rounded bg-white/[0.04] p-2 space-y-1 text-[10px]">
                  <div className="font-medium text-[#e09f3e]">
                    Pose Brain: {activeEntry.poseBrain.recognition.subLabel} (
                    {Math.round(activeEntry.poseBrain.recognition.confidence * 100)}%)
                  </div>
                  <div className="text-[#989fab]">
                    {activeEntry.poseBrain.recognition.evidence.slice(0, 2).join(' · ')}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Preservation & Rapier Physics Breakdown (Amendments 21 & 27) */}
          {preservation && (
            <section className="space-y-1.5 border-t border-white/8 pt-3 text-[11px]">
              <div className="text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
                Preservation &amp; Rapier
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
                <div className="rounded bg-[#111214] px-2 py-1">
                  <div className="text-[#707784]">Energy / Peak</div>
                  <div className={preservation.peakRetentionPct < 70 ? 'text-[#f08080]' : 'text-[#6ec382]'}>
                    {preservation.energyRetainedPct}% / {preservation.peakRetentionPct}%
                  </div>
                </div>
                <div className="rounded bg-[#111214] px-2 py-1">
                  <div className="text-[#707784]">Movement</div>
                  <div className="text-[#eceef0]">{preservation.movementErrorSw.toFixed(3)} SW</div>
                </div>
                <div className="rounded bg-[#111214] px-2 py-1">
                  <div className="text-[#707784]">Timing Drift</div>
                  <div className={Math.abs(preservation.timingDriftMs) > 150 ? 'text-[#f08080]' : 'text-[#eceef0]'}>
                    {preservation.timingDriftMs >= 0 ? '+' : ''}
                    {preservation.timingDriftMs} ms
                  </div>
                </div>
                <div className="rounded bg-[#111214] px-2 py-1">
                  <div className="text-[#707784]">Presentation</div>
                  <div className="text-[#eceef0]">
                    {preservation.presentationDeltaDeg >= 0 ? '+' : ''}
                    {preservation.presentationDeltaDeg}°
                  </div>
                </div>
              </div>
              <div className="text-[10px] font-mono-tabular text-[#8d94a0]">
                Breath {preservation.breathSynced ? 'synced' : 'off'} · {preservation.balanceNote ?? 'Balance: unmeasured'}
              </div>
              {preservation.footSkateBeforeMm !== undefined && (
                <div className="text-[10px] font-mono-tabular text-[#9be8ac]">
                  Foot-skate {preservation.footSkateBeforeMm} mm → {preservation.footSkateAfterMm ?? 0} mm · Guard {preservation.physicsOverrideStatus ?? 'PASS'}
                </div>
              )}
              {preservation.weakFlag && preservation.weakReasons.length > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] text-[#f5cb84]">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{preservation.weakReasons.join(' · ')}</span>
                </div>
              )}
            </section>
          )}

          {/* Cast Switcher with RIG FAIL / RENDER-SPACE FAIL gates */}
          <section className="space-y-1.5 border-t border-white/8 pt-3">
            <div className="text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
              Cast Switcher
            </div>
            <div className="space-y-1">
              {cast.slice(0, 6).map((c) => {
                const selected = c.id === activeHead?.id;
                const rc = rigChecks[c.id];
                const cv = containmentVerdicts[c.id];
                const rigFail = rc?.status === 'fail';
                const hasAngles = Boolean(cv?.angles);
                const allAnglesOk = Boolean(
                  cv?.contained &&
                    cv?.angles?.front.ok &&
                    cv?.angles?.profile.ok &&
                    cv?.angles?.threeQuarter.ok
                );
                const renderFail = cv && hasAngles ? !allAnglesOk : false;
                const unavailable = rigFail || renderFail || !sharedVsplats[c.id];
                const reason = !sharedVsplats[c.id]
                  ? 'no .vsplat'
                  : rigFail
                    ? 'RIG FAIL'
                    : renderFail
                      ? 'RENDER-SPACE FAIL'
                      : cv && !hasAngles
                        ? 're-check 3-angle'
                        : 'ready';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCastId(c.id)}
                    className={`w-full flex items-center justify-between rounded px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#e09f3e]/18 text-[#f3cb89]'
                        : unavailable
                          ? 'text-[#5e6572] hover:bg-white/[0.03]'
                          : 'text-[#b5bbc6] hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{c.name}</span>
                    <span
                      className={`font-mono-tabular text-[10px] ${
                        rigFail || renderFail
                          ? 'text-[#f08080]'
                          : !sharedVsplats[c.id]
                            ? 'text-[#5e6572]'
                            : 'text-[#6ec382]'
                      }`}
                    >
                      {reason}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {/* UNIFIED BOTTOM SCRUBBER (24 fps) */}
      <footer className="shrink-0 h-12 px-5 border-t border-white/6 bg-[#111214] flex items-center gap-4">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          disabled={totalFrames <= 0}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-[#eceef0] hover:bg-white/[0.15] disabled:opacity-40 cursor-pointer shrink-0"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
        </button>

        <span className="font-mono-tabular text-[11px] text-[#a1a7b3] w-24 shrink-0">
          {formatTime(playheadFrame)} / {formatTime(totalFrames)}
        </span>

        <input
          type="range"
          min={0}
          max={Math.max(1, totalFrames - 1)}
          value={Math.min(playheadFrame, Math.max(0, totalFrames - 1))}
          disabled={totalFrames <= 0}
          onChange={(e) => setPlayheadFrame(Number(e.target.value))}
          className="flex-1 accent-[#e09f3e] cursor-pointer disabled:opacity-40"
        />

        <span className="font-mono-tabular text-[11px] text-[#707784] shrink-0">
          f {playheadFrame}/{Math.max(0, totalFrames - 1)}
        </span>
      </footer>
    </div>
  );
}
