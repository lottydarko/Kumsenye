import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Film,
  Hand,
  Pause,
  Play,
  Plus,
  Repeat,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { loadActionMovesCatalog } from '../lib/actionMovesCatalog';
import { buildProofActionSequence, PROOF_SEQUENCE_ID } from '../lib/actionProofSequence';
import {
  ACTION_FPS,
  attemptBuildBridgeBeat,
  auditActionSequence,
  buildReactionBeatForProposal,
  cameraLabel,
  computeRetimePct,
  computeSequenceDurationFrames,
  DEFAULT_JOIN_BLEND_FRAMES,
  evaluateActionSequenceAtFrame,
  makeJoinKey,
  MAX_JOIN_BLEND_FRAMES,
  RETIME_COST_WARN_PCT,
  retimeBeatInList,
  runRapierFallForBeat,
  suggestCameraForBeat,
} from '../lib/actionSequenceEngine';
import {
  downloadActionSceneJson,
  listActionSequences,
  listSavedPosedBeats,
  saveActionSequence,
  savePosedBeat,
} from '../lib/actionSequenceStore';
import { GRIP_LIBRARY, RELAXED_FINGERS, getGripPreset } from '../lib/gripLibrary';
import type { BinaryAsset } from '../lib/stageAssetStore';
import type {
  ActionBeat,
  ActionBeatKind,
  ActionCameraId,
  ActionContactProposal,
  ActionLearnedMove,
  ActionRapierFallReport,
  ActionSequenceSceneFile,
  AuthoredPoseBeat,
  FingerCurlState,
} from '../types/actionSequence';
import type { BodyBoneEulerMap, BodyBoneName, CastHead } from '../types/kumsenye';
import { ActionStage3D, type ActionStage3DHandle } from './ActionStage3D';

interface ActionSequenceBuilderProps {
  cast: CastHead[];
  sharedVsplats: Record<string, BinaryAsset>;
  sharedIdle: BinaryAsset | null;
  onIngestStageFiles: (files: File[]) => void;
  onOpenInViewer: (sequenceId: string) => void;
  onNotify: (msg: string) => void;
}

const BEAT_KINDS: ActionBeatKind[] = [
  'draw',
  'strike',
  'block',
  'cover',
  'clinch',
  'throw',
  'fall',
  'move',
  'pose',
];

const CAMERA_OPTIONS: { id: ActionCameraId; label: string }[] = [
  { id: 'master', label: 'Master Two-Shot' },
  { id: 'draw-cu', label: 'Cut · Draw CU' },
  { id: 'strike-ot', label: 'Cut · Strike OTS' },
  { id: 'reaction-cu', label: 'Cut · Target CU' },
  { id: 'fall-low', label: 'Cut · Fall Low' },
  { id: 'two-shot-tight', label: 'Tight Clinch' },
];

type InspectorTab = 'beat' | 'pose-grip' | 'contacts-gaps';

interface DragBeatState {
  mode: 'move' | 'retime' | 'scrub';
  beatId?: string;
  startX: number;
  origT?: number;
  origDur?: number;
}

function formatTimecode24(frame: number): string {
  const safe = Math.max(0, Math.round(frame));
  const sec = Math.floor(safe / ACTION_FPS);
  const rem = safe % ACTION_FPS;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ActionSequenceBuilder({
  cast,
  sharedVsplats,
  sharedIdle,
  onIngestStageFiles,
  onOpenInViewer,
  onNotify,
}: ActionSequenceBuilderProps) {
  const stageRef = useRef<ActionStage3DHandle | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [moves, setMoves] = useState<ActionLearnedMove[]>([]);
  const [sequences, setSequences] = useState<ActionSequenceSceneFile[]>([]);
  const [activeSeq, setActiveSeq] = useState<ActionSequenceSceneFile>(() => buildProofActionSequence());
  const [savedPoses, setSavedPoses] = useState<AuthoredPoseBeat[]>([]);
  const [selectedBeatId, setSelectedBeatId] = useState<string | null>('proof-b4-lotty-quickdraw');

  const [playheadFrame, setPlayheadFrame] = useState(38);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [rippleOnRetime, setRippleOnRetime] = useState(true);
  const [cameraOverride, setCameraOverride] = useState<ActionCameraId | 'auto'>('auto');
  const [freeOrbitLock, setFreeOrbitLock] = useState(false);
  const [pxPerFrame, setPxPerFrame] = useState(4.2);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('beat');
  const [activeGripSide, setActiveGripSide] = useState<'right' | 'left'>('right');
  const [poseSaveName, setPoseSaveName] = useState('');
  const [dragState, setDragState] = useState<DragBeatState | null>(null);
  const [fallReports, setFallReports] = useState<
    Map<string, ActionRapierFallReport & { trajectoryDropsM?: number[] }>
  >(new Map());

  // 1. Load V2 MOVES catalog + saved sequences + saved POSED library
  useEffect(() => {
    let alive = true;
    void loadActionMovesCatalog().then((cat) => {
      if (alive) setMoves(cat);
    });
    void listActionSequences().then((seqs) => {
      if (!alive || seqs.length === 0) return;
      setSequences(seqs);
      const proof = seqs.find((s) => s.id === PROOF_SEQUENCE_ID) ?? seqs[0];
      setActiveSeq(proof);
      setSelectedBeatId(proof.beats[3]?.id ?? proof.beats[0]?.id ?? null);
    });
    void listSavedPosedBeats().then((poses) => {
      if (alive) setSavedPoses(poses);
    });
    return () => {
      alive = false;
    };
  }, []);

  // 2. Step Rapier WASM rigid-body falls whenever `fall` beats exist or change duration
  const fallBeatSignature = useMemo(
    () =>
      activeSeq.beats
        .filter((b) => b.kind === 'fall')
        .map((b) => `${b.id}:${b.who}:${b.dur}`)
        .join('|'),
    [activeSeq.beats]
  );

  useEffect(() => {
    let cancelled = false;
    const fallBeats = activeSeq.beats.filter((b) => b.kind === 'fall');
    if (fallBeats.length === 0) {
      setFallReports(new Map());
      return;
    }
    void Promise.all(fallBeats.map((b) => runRapierFallForBeat(b, b.who))).then((results) => {
      if (cancelled) return;
      const next = new Map<string, ActionRapierFallReport & { trajectoryDropsM?: number[] }>();
      for (const r of results) next.set(r.beatId, r);
      setFallReports(next);
    });
    return () => {
      cancelled = true;
    };
  }, [fallBeatSignature, activeSeq.beats]);

  const totalFrames = useMemo(() => computeSequenceDurationFrames(activeSeq), [activeSeq]);

  // 3. Audit joins, strike contacts, and gaps continuously
  const auditBundle = useMemo(
    () => auditActionSequence(activeSeq, moves, Array.from(fallReports.values())),
    [activeSeq, moves, fallReports]
  );

  const failedBeatSet = useMemo(() => new Set(auditBundle.failedBeatIds), [auditBundle.failedBeatIds]);

  // 4. Deterministic 24 fps playback loop
  useEffect(() => {
    if (!isPlaying || totalFrames <= 1) return;
    const frameMs = 1000 / ACTION_FPS;
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      acc += now - last;
      last = now;
      if (acc >= frameMs) {
        const steps = Math.floor(acc / frameMs);
        acc -= steps * frameMs;
        setPlayheadFrame((prev) => {
          const next = prev + steps;
          if (next >= totalFrames) {
            if (loopEnabled) return next % totalFrames;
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
  }, [isPlaying, totalFrames, loopEnabled]);

  const evaluation = useMemo(
    () => evaluateActionSequenceAtFrame(activeSeq, playheadFrame, moves, fallReports),
    [activeSeq, playheadFrame, moves, fallReports]
  );

  const fighterA = activeSeq.fighters[0];
  const fighterB = activeSeq.fighters[1] ?? activeSeq.fighters[0];

  const selectedBeat = useMemo(
    () => activeSeq.beats.find((b) => b.id === selectedBeatId) ?? null,
    [activeSeq.beats, selectedBeatId]
  );

  const activePoseForInspector = useMemo(() => {
    if (!selectedBeat?.poseRef) return activeSeq.posedLibrary[0] ?? null;
    return (
      activeSeq.posedLibrary.find((p) => p.id === selectedBeat.poseRef) ??
      savedPoses.find((p) => p.id === selectedBeat.poseRef) ??
      null
    );
  }, [selectedBeat, activeSeq.posedLibrary, savedPoses]);

  const updateSequence = useCallback((updater: (prev: ActionSequenceSceneFile) => ActionSequenceSceneFile) => {
    setActiveSeq((prev) => updater({ ...prev, updatedAt: Date.now() }));
  }, []);

  const updateBeat = useCallback(
    (beatId: string, patch: Partial<ActionBeat>) => {
      updateSequence((prev) => ({
        ...prev,
        beats: prev.beats.map((b) => {
          if (b.id !== beatId) return b;
          const next = { ...b, ...patch };
          if (patch.kind && !patch.camera && !next.cameraOverride) {
            next.camera = suggestCameraForBeat(patch.kind);
          }
          next.retimePct = computeRetimePct(next.naturalDurFrames || next.dur, next.dur);
          return next;
        }),
      }));
    },
    [updateSequence]
  );

  // Timeline pointer drag (move t / retime dur / scrub playhead)
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startX;
      const dFrames = Math.round(dx / pxPerFrame);

      if (dragState.mode === 'scrub') {
        const el = scrollerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = e.clientX - rect.left + el.scrollLeft - 140;
        const f = Math.max(0, Math.min(totalFrames - 1, Math.round(x / pxPerFrame)));
        setPlayheadFrame(f);
        return;
      }

      if (!dragState.beatId) return;
      if (dragState.mode === 'move' && dragState.origT !== undefined) {
        const nextT = Math.max(0, dragState.origT + dFrames);
        updateBeat(dragState.beatId, { t: nextT });
      } else if (dragState.mode === 'retime' && dragState.origDur !== undefined) {
        const nextDur = Math.max(6, dragState.origDur + dFrames);
        updateSequence((prev) => ({
          ...prev,
          beats: retimeBeatInList(prev.beats, dragState.beatId!, nextDur, rippleOnRetime),
        }));
      }
    };
    const onUp = () => setDragState(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, pxPerFrame, totalFrames, updateBeat, updateSequence, rippleOnRetime]);

  const handleSaveToLibrary = useCallback(async () => {
    const saved = await saveActionSequence(activeSeq);
    setActiveSeq(saved);
    const all = await listActionSequences();
    setSequences(all);
    onNotify(`Saved “${saved.title}” (${saved.beats.length} beats, archetype: action) to Library.`);
  }, [activeSeq, onNotify]);

  const handleOpenInViewer = useCallback(async () => {
    const saved = await saveActionSequence(activeSeq);
    setActiveSeq(saved);
    onOpenInViewer(saved.id);
  }, [activeSeq, onOpenInViewer]);

  const handleAddBeat = useCallback(
    (whoCastId: string, sourceType: 'learned' | 'posed') => {
      const targetCastId = whoCastId === fighterA.castId ? fighterB.castId : fighterA.castId;
      const fighterBeats = activeSeq.beats.filter((b) => b.who === whoCastId);
      const tailFrame = fighterBeats.reduce((mx, b) => Math.max(mx, b.t + b.dur), 0);

      if (sourceType === 'learned') {
        const defaultMove =
          moves.find((m) => m.id.includes('ShootingForSurvival')) ?? moves[0];
        const seg = defaultMove?.segments[0];
        const srcLen = seg ? seg.endFrame - seg.startFrame + 1 : (defaultMove?.frames.length ?? 24);
        const nat24 = Math.max(8, Math.round((srcLen / (defaultMove?.fps || 12)) * ACTION_FPS));
        const newBeat: ActionBeat = {
          id: `beat-${Date.now().toString(36)}`,
          kind: seg?.recommendedKind ?? 'draw',
          label: seg?.label ?? defaultMove?.name ?? 'Learned Move',
          who: whoCastId,
          target: targetCastId,
          sourceType: 'learned',
          moveRef: defaultMove?.id,
          moveSegment: seg
            ? { startFrame: seg.startFrame, endFrame: seg.endFrame, naturalFps: defaultMove.fps }
            : defaultMove
              ? { startFrame: 0, endFrame: defaultMove.frames.length - 1, naturalFps: defaultMove.fps }
              : undefined,
          t: tailFrame,
          dur: Math.min(48, nat24),
          naturalDurFrames: nat24,
          retimePct: computeRetimePct(nat24, Math.min(48, nat24)),
          camera: suggestCameraForBeat(seg?.recommendedKind ?? 'draw'),
        };
        updateSequence((prev) => ({ ...prev, beats: [...prev.beats, newBeat] }));
        setSelectedBeatId(newBeat.id);
        setPlayheadFrame(newBeat.t);
        setInspectorTab('beat');
        return;
      }

      // New POSED beat
      const poseId = `pose-${Date.now().toString(36)}`;
      const presetGrip = getGripPreset('grip-closed-fist');
      const newPose: AuthoredPoseBeat = {
        id: poseId,
        name: `Custom Pose ${activeSeq.posedLibrary.length + 1}`,
        kind: 'strike',
        castId: whoCastId,
        bodyPose: {
          spine_02: [8, 16, 0],
          upperarm_r: [-58, -14, 18],
          lowerarm_r: [-68, 0, 12],
        },
        gripLeftId: 'grip-relaxed',
        gripRightId: presetGrip.id,
        gripLeft: { ...RELAXED_FINGERS },
        gripRight: { ...presetGrip.right },
        thumbnailDataUrl: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const newBeat: ActionBeat = {
        id: `beat-${Date.now().toString(36)}`,
        kind: 'strike',
        label: newPose.name,
        who: whoCastId,
        target: targetCastId,
        sourceType: 'posed',
        poseRef: poseId,
        t: tailFrame,
        dur: 28,
        naturalDurFrames: 28,
        retimePct: 100,
        camera: 'strike-ot',
        gripId: presetGrip.id,
      };
      updateSequence((prev) => ({
        ...prev,
        posedLibrary: [...prev.posedLibrary, newPose],
        beats: [...prev.beats, newBeat],
      }));
      setSelectedBeatId(newBeat.id);
      setPlayheadFrame(newBeat.t);
      setInspectorTab('pose-grip');
    },
    [activeSeq.beats, activeSeq.posedLibrary.length, fighterA.castId, fighterB.castId, moves, updateSequence]
  );

  const updateAuthoredPose = useCallback(
    (poseId: string, updater: (prev: AuthoredPoseBeat) => AuthoredPoseBeat) => {
      updateSequence((prev) => ({
        ...prev,
        posedLibrary: prev.posedLibrary.map((p) => (p.id === poseId ? updater(p) : p)),
      }));
    },
    [updateSequence]
  );

  const setPoseBoneAngle = useCallback(
    (poseId: string, bone: BodyBoneName, axisIdx: 0 | 1 | 2, degValue: number) => {
      updateAuthoredPose(poseId, (prev) => {
        const cur = prev.bodyPose[bone] ? [...prev.bodyPose[bone]!] : [0, 0, 0];
        cur[axisIdx] = degValue;
        const nextBody: BodyBoneEulerMap = {
          ...prev.bodyPose,
          [bone]: [cur[0], cur[1], cur[2]],
        };
        return { ...prev, bodyPose: nextBody, updatedAt: Date.now() };
      });
    },
    [updateAuthoredPose]
  );

  const setPoseFingerValue = useCallback(
    (poseId: string, side: 'left' | 'right', key: keyof FingerCurlState, val: number) => {
      updateAuthoredPose(poseId, (prev) => {
        const curSide = side === 'left' ? prev.gripLeft : prev.gripRight;
        const nextSide: FingerCurlState = { ...curSide, [key]: val };
        return {
          ...prev,
          ...(side === 'left'
            ? { gripLeft: nextSide, gripLeftId: 'custom' }
            : { gripRight: nextSide, gripRightId: 'custom' }),
          updatedAt: Date.now(),
        };
      });
    },
    [updateAuthoredPose]
  );

  const handleSaveNamedPoseWithThumb = useCallback(async () => {
    if (!activePoseForInspector) return;
    const thumb = stageRef.current?.captureThumbnail() ?? null;
    const name = poseSaveName.trim() || activePoseForInspector.name;
    const newId = `pose-${Date.now().toString(36)}`;
    const clone: AuthoredPoseBeat = {
      ...activePoseForInspector,
      id: newId,
      name,
      thumbnailDataUrl: thumb,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await savePosedBeat(clone);
    const allPoses = await listSavedPosedBeats();
    setSavedPoses(allPoses);
    updateSequence((prev) => ({
      ...prev,
      posedLibrary: [clone, ...prev.posedLibrary.filter((p) => p.id !== clone.id)],
      beats: prev.beats.map((b) =>
        b.id === selectedBeat?.id && b.sourceType === 'posed'
          ? { ...b, poseRef: clone.id, label: clone.name }
          : b
      ),
    }));
    setPoseSaveName('');
    onNotify(`Saved posed beat “${clone.name}” with thumbnail to Grip/Pose Library.`);
  }, [activePoseForInspector, poseSaveName, selectedBeat, updateSequence, onNotify]);

  const handleAcceptProposal = useCallback(
    (proposal: ActionContactProposal, reaction: 'flinch' | 'stagger' | 'fall') => {
      const { beat, authoredPose } = buildReactionBeatForProposal(
        proposal,
        reaction,
        activeSeq.posedLibrary
      );
      updateSequence((prev) => ({
        ...prev,
        posedLibrary: authoredPose ? [...prev.posedLibrary, authoredPose] : prev.posedLibrary,
        beats: [...prev.beats, beat],
      }));
      setSelectedBeatId(beat.id);
      setPlayheadFrame(beat.t);
      onNotify(`Added ${reaction.toUpperCase()} reaction beat for ${proposal.targetId} at f${beat.t}.`);
    },
    [activeSeq.posedLibrary, updateSequence, onNotify]
  );

  const handleDismissProposal = useCallback(
    (proposalId: string) => {
      updateSequence((prev) => ({
        ...prev,
        dismissedProposalIds: [...(prev.dismissedProposalIds ?? []), proposalId],
      }));
    },
    [updateSequence]
  );

  const handleAttemptBridge = useCallback(
    (prevBeatId: string, nextBeatId: string) => {
      const outcome = attemptBuildBridgeBeat(activeSeq, prevBeatId, nextBeatId, moves);
      const joinKey = makeJoinKey(prevBeatId, nextBeatId);
      if (!outcome.accepted || !outcome.bridgeBeat || !outcome.authoredPose || !outcome.updatedBeats) {
        const msg = outcome.refusedReason ?? 'Bridge refused by Anatomy Gate.';
        updateSequence((prev) => ({
          ...prev,
          joinBridgeRefusals: { ...(prev.joinBridgeRefusals ?? {}), [joinKey]: msg },
        }));
        onNotify(msg);
        return;
      }

      updateSequence((prev) => {
        const nextRefusals = { ...(prev.joinBridgeRefusals ?? {}) };
        delete nextRefusals[joinKey];
        return {
          ...prev,
          posedLibrary: [...prev.posedLibrary, outcome.authoredPose!],
          beats: outcome.updatedBeats!,
          joinBridgeRefusals: nextRefusals,
        };
      });
      setSelectedBeatId(outcome.bridgeBeat.id);
      setPlayheadFrame(outcome.bridgeBeat.t);
      onNotify(
        `Inserted POSED · BRIDGE beat (${outcome.bridgeBeat.dur}f, Anatomy Gate CLEAN).`
      );
    },
    [activeSeq, moves, updateSequence, onNotify]
  );

  const handleImportSceneFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as ActionSequenceSceneFile;
        if (parsed.app !== 'kumsenye-scene' || parsed.archetype !== 'action' || !Array.isArray(parsed.beats)) {
          onNotify('Expected kumsenye-scene JSON with archetype: "action".');
          return;
        }
        const saved = await saveActionSequence(parsed);
        const all = await listActionSequences();
        setSequences(all);
        setActiveSeq(saved);
        setSelectedBeatId(saved.beats[0]?.id ?? null);
        setPlayheadFrame(0);
        onNotify(`Loaded action scene “${saved.title}” (${saved.beats.length} beats).`);
      } catch {
        onNotify('Could not parse action scene JSON.');
      }
    },
    [onNotify]
  );

  const timelineWidth = Math.max(760, Math.ceil((totalFrames + 24) * pxPerFrame) + 160);
  const unresolvedProposals = auditBundle.contactProposals.filter((p) => !p.acceptedBeatId);

  return (
    <div className="h-[calc(100vh-61px)] w-full overflow-hidden bg-[#111214] text-[#eceef0] flex flex-col">
      <input
        ref={importInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportSceneFile(f);
          e.target.value = '';
        }}
      />

      {/* TOP STUDIO CONTROL BAR */}
      <div className="shrink-0 border-b border-white/6 bg-[#15171b] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-sm font-semibold tracking-tight text-[#eceef0] whitespace-nowrap shrink-0">
            Action Sequence Builder
          </span>
          <select
            value={activeSeq.id}
            onChange={(e) => {
              const found = sequences.find((s) => s.id === e.target.value);
              if (found) {
                setActiveSeq(found);
                setSelectedBeatId(found.beats[0]?.id ?? null);
                setPlayheadFrame(0);
                setIsPlaying(false);
              }
            }}
            className="rounded border border-white/12 bg-[#0e0f12] px-2.5 py-1 text-xs text-[#eceef0] max-w-[260px]"
          >
            {sequences.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const blank: ActionSequenceSceneFile = {
                ...buildProofActionSequence(),
                id: `seq-${Date.now().toString(36)}`,
                title: `Fight Scene ${sequences.length + 1}`,
                beats: [],
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              setActiveSeq(blank);
              setSelectedBeatId(null);
              setPlayheadFrame(0);
              onNotify('Created empty Action Sequence.');
            }}
            className="inline-flex items-center gap-1 rounded border border-white/12 px-2.5 py-1 text-[11px] text-[#cfd4dc] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            New
          </button>

          <button
            type="button"
            onClick={() => {
              const proof = buildProofActionSequence();
              setActiveSeq(proof);
              setSelectedBeatId(proof.beats[3]?.id ?? null);
              setPlayheadFrame(36);
              onNotify('Loaded Lotty vs Bradley Quick-Draw Proof Sequence.');
            }}
            className="rounded border border-white/12 px-2.5 py-1 text-[11px] text-[#cfd4dc] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Proof
          </button>

          <button
            type="button"
            onClick={() => setInspectorTab('contacts-gaps')}
            title="Inspect pre/post seam blend measurements and FAILED joins"
            className={`rounded border px-2 py-1 font-mono-tabular text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              auditBundle.failedBeatIds.length > 0
                ? 'border-[#f08080]/60 bg-[#3a1618] text-[#ffb8b8] hover:bg-[#4a1c1f]'
                : 'border-[#6ec382]/45 bg-[#13261a] text-[#9be8ac] hover:bg-[#193323]'
            }`}
          >
            {auditBundle.failedBeatIds.length} FAILED JOIN{auditBundle.failedBeatIds.length === 1 ? '' : 'S'}
          </button>
        </div>

        {/* Cast Selection (Fighter A vs Fighter B) */}
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-[#8d94a0]">
            <span className="whitespace-nowrap">Fighter A</span>
            <select
              value={fighterA.castId}
              onChange={(e) => {
                const nextId = e.target.value;
                const oldId = fighterA.castId;
                updateSequence((prev) => ({
                  ...prev,
                  fighters: prev.fighters.map((f, idx) => (idx === 0 ? { ...f, castId: nextId } : f)),
                  beats: prev.beats.map((b) => ({
                    ...b,
                    who: b.who === oldId ? nextId : b.who,
                    target: b.target === oldId ? nextId : b.target,
                  })),
                }));
              }}
              className="rounded border border-white/12 bg-[#0e0f12] px-2 py-1 text-xs text-[#e09f3e]"
            >
              {cast.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name.split(' ')[0]}
                </option>
              ))}
            </select>
          </label>
          <span className="text-[#5e6572]">vs</span>
          <label className="flex items-center gap-1.5 text-[#8d94a0]">
            <span className="whitespace-nowrap">Fighter B</span>
            <select
              value={fighterB.castId}
              onChange={(e) => {
                const nextId = e.target.value;
                const oldId = fighterB.castId;
                updateSequence((prev) => ({
                  ...prev,
                  fighters: prev.fighters.map((f, idx) => (idx === 1 ? { ...f, castId: nextId } : f)),
                  beats: prev.beats.map((b) => ({
                    ...b,
                    who: b.who === oldId ? nextId : b.who,
                    target: b.target === oldId ? nextId : b.target,
                  })),
                }));
              }}
              className="rounded border border-white/12 bg-[#0e0f12] px-2 py-1 text-xs text-[#5ea3d9]"
            >
              {cast.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name.split(' ')[0]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Save, Export & Viewer Proof Launch */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleSaveToLibrary()}
            className="inline-flex items-center gap-1 rounded bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#eceef0] hover:bg-white/[0.14] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Save Scene
          </button>
          <button
            type="button"
            onClick={() => downloadActionSceneJson(activeSeq)}
            className="inline-flex items-center gap-1 rounded border border-white/12 px-2.5 py-1 text-[11px] text-[#cfd4dc] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-white/12 px-2.5 py-1 text-[11px] text-[#cfd4dc] hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={() => void handleOpenInViewer()}
            className="inline-flex items-center gap-1.5 rounded bg-[#e09f3e] px-3 py-1 text-[11px] font-semibold text-[#111214] hover:bg-[#eab159] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            Play in Viewer
          </button>
        </div>
      </div>

      {/* MAIN BODY: Left (Stage + Timeline) | Right (Beat / Pose & Grip / Gaps Dock) */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* 3D DUAL-FIGHTER STAGE */}
          <div className="flex-1 min-h-[260px] relative p-3 pb-1.5 flex flex-col gap-2">
            <div className="flex-1 min-h-0 relative">
              <ActionStage3D
                ref={stageRef}
                evaluation={evaluation}
                cast={cast}
                sharedVsplats={sharedVsplats}
                sharedIdle={sharedIdle}
                cameraOverride={cameraOverride}
                freeOrbitLock={freeOrbitLock}
                onDropFiles={onIngestStageFiles}
              />

              {/* Top-Right Compact Scene Telemetry */}
              <div className="pointer-events-none absolute top-3 right-3 z-10 flex items-center gap-2 rounded bg-black/60 px-2.5 py-1 backdrop-blur-sm border border-white/10 font-mono-tabular text-[11px]">
                <span className="text-[#e09f3e]">{formatTimecode24(playheadFrame)}</span>
                <span className="text-[#5e6572]">/</span>
                <span className="text-[#8d94a0]">f{playheadFrame} of {totalFrames}</span>
                {auditBundle.failedBeatIds.length > 0 && (
                  <span className="ml-1 font-semibold text-[#f08080]">
                    · {auditBundle.failedBeatIds.length} FAILED JOIN
                  </span>
                )}
              </div>

              {/* Contact Proposal Floating Action Bar when a Strike Needs Disposal */}
              {unresolvedProposals.length > 0 && (
                <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center justify-between gap-2 rounded border border-[#e09f3e]/45 bg-[#191612]/92 px-3 py-2 backdrop-blur-sm text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#e09f3e] shrink-0" />
                    <span className="truncate text-[#f3cb89]">
                      Contact @ f{unresolvedProposals[0].impactFrame}: {unresolvedProposals[0].strikerId} →{' '}
                      {unresolvedProposals[0].targetId} ({unresolvedProposals[0].closestDistM.toFixed(2)}m{' '}
                      {unresolvedProposals[0].contactZone}) — propose target reaction:
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(['flinch', 'stagger', 'fall'] as const).map((rx) => (
                      <button
                        key={rx}
                        type="button"
                        onClick={() => handleAcceptProposal(unresolvedProposals[0], rx)}
                        className="rounded bg-[#e09f3e]/20 border border-[#e09f3e]/45 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#f3cb89] hover:bg-[#e09f3e]/35 cursor-pointer"
                      >
                        + {rx}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleDismissProposal(unresolvedProposals[0].id)}
                      className="rounded px-2 py-0.5 text-[10px] text-[#8d94a0] hover:text-[#eceef0] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* TRANSPORT & CAMERA GRAMMAR BAR */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded border border-white/8 bg-[#15171b] px-3 py-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlayheadFrame((f) => Math.max(0, f - 1))}
                  className="rounded p-1 text-[#cfd4dc] hover:bg-white/[0.08] cursor-pointer"
                  aria-label="Previous frame"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#e09f3e] text-[#111214] hover:bg-[#eab159] cursor-pointer"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayheadFrame((f) => Math.min(totalFrames - 1, f + 1))}
                  className="rounded p-1 text-[#cfd4dc] hover:bg-white/[0.08] cursor-pointer"
                  aria-label="Next frame"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLoopEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] cursor-pointer ${
                    loopEnabled ? 'bg-[#e09f3e]/20 text-[#f3cb89]' : 'text-[#8d94a0] hover:bg-white/[0.06]'
                  }`}
                >
                  <Repeat className="h-3 w-3" />
                  Loop
                </button>
                <span className="font-mono-tabular text-[11px] text-[#8d94a0] ml-1">
                  {ACTION_FPS} fps · {formatTimecode24(playheadFrame)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 text-[11px] text-[#8d94a0]">
                  <Camera className="h-3.5 w-3.5" />
                  <select
                    value={cameraOverride}
                    onChange={(e) => setCameraOverride(e.target.value as ActionCameraId | 'auto')}
                    className="rounded border border-white/12 bg-[#0e0f12] px-2 py-0.5 text-[11px] text-[#eceef0]"
                  >
                    <option value="auto">Auto (Beat Cuts)</option>
                    {CAMERA_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        Force: {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setFreeOrbitLock((v) => !v)}
                  className={`rounded px-2 py-0.5 text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                    freeOrbitLock
                      ? 'bg-[#5ea3d9]/20 text-[#9ed0f5] border border-[#5ea3d9]/40'
                      : 'border border-white/10 text-[#8d94a0] hover:bg-white/[0.06]'
                  }`}
                >
                  {freeOrbitLock ? 'Free Orbit Held' : 'Hold Orbit'}
                </button>
                <label className="flex items-center gap-1 text-[10px] text-[#8d94a0]">
                  Zoom
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={0.5}
                    value={pxPerFrame}
                    onChange={(e) => setPxPerFrame(Number(e.target.value))}
                    className="w-16 accent-[#e09f3e]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* MULTI-CAST BEAT TIMELINE */}
          <div className="h-[250px] shrink-0 border-t border-white/8 bg-[#121317] flex flex-col">
            <div
              ref={scrollerRef}
              className="flex-1 overflow-x-auto overflow-y-auto relative select-none"
            >
              <div style={{ width: timelineWidth }} className="min-h-full relative">
                {/* Frame Ruler */}
                <div
                  onPointerDown={(e) =>
                    setDragState({ mode: 'scrub', startX: e.clientX })
                  }
                  className="sticky top-0 z-20 h-7 bg-[#181a20] border-b border-white/8 flex items-center cursor-ew-resize"
                >
                  <div className="w-[140px] shrink-0 px-3 text-[10px] font-mono-tabular uppercase tracking-wider text-[#686f7c] border-r border-white/8 h-full flex items-center justify-between">
                    <span>Timeline</span>
                    <span>f{playheadFrame}</span>
                  </div>
                  <div className="relative flex-1 h-full">
                    {Array.from({ length: Math.ceil((totalFrames + 24) / 12) + 1 }, (_, i) => i * 12).map(
                      (fMark) => (
                        <div
                          key={fMark}
                          style={{ left: fMark * pxPerFrame }}
                          className="absolute top-0 bottom-0 border-l border-white/10 pl-1 text-[9px] font-mono-tabular text-[#7f8694] flex items-center"
                        >
                          {fMark % 24 === 0 ? `${fMark / 24}s · f${fMark}` : `f${fMark}`}
                        </div>
                      )
                    )}
                  </div>
                </div>

                {/* Playhead Line */}
                <div
                  style={{ left: 140 + playheadFrame * pxPerFrame }}
                  className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-[#e09f3e]"
                />

                {/* Track per Fighter */}
                {[fighterA, fighterB].map((slot, slotIdx) => {
                  const fighterBeats = activeSeq.beats
                    .filter((b) => b.who === slot.castId)
                    .sort((a, b) => a.t - b.t);
                  const castName = cast.find((c) => c.id === slot.castId)?.name.split(' ')[0] ?? slot.castId;
                  const trackAccent = slotIdx === 0 ? '#e09f3e' : '#5ea3d9';

                  return (
                    <div
                      key={`${slot.role}-${slot.castId}`}
                      className="h-[74px] border-b border-white/6 flex items-stretch"
                    >
                      <div className="w-[140px] shrink-0 px-3 py-2 border-r border-white/8 bg-[#15171c] flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold" style={{ color: trackAccent }}>
                            {castName}
                          </span>
                          <span className="font-mono-tabular text-[9px] text-[#707784]">
                            {fighterBeats.length}b
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleAddBeat(slot.castId, 'learned')}
                            className="rounded bg-[#6ec382]/14 border border-[#6ec382]/35 px-1.5 py-0.5 text-[9px] font-medium text-[#9be8ac] hover:bg-[#6ec382]/25 cursor-pointer"
                          >
                            + Learned
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddBeat(slot.castId, 'posed')}
                            className="rounded bg-[#e09f3e]/14 border border-[#e09f3e]/35 px-1.5 py-0.5 text-[9px] font-medium text-[#f3cb89] hover:bg-[#e09f3e]/25 cursor-pointer"
                          >
                            + Posed
                          </button>
                        </div>
                      </div>

                      <div className="relative flex-1 bg-[#101216]">
                        {fighterBeats.map((beat) => {
                          const isSelected = beat.id === selectedBeatId;
                          const joinAudit = auditBundle.joinAudits.find((j) => j.beatId === beat.id);
                          const isFailed = failedBeatSet.has(beat.id);
                          const isLearned = beat.sourceType === 'learned';
                          const isOverRetimed = beat.retimePct > RETIME_COST_WARN_PCT;
                          const leftPx = beat.t * pxPerFrame;
                          const widthPx = Math.max(58, beat.dur * pxPerFrame);

                          return (
                            <div
                              key={beat.id}
                              style={{ left: leftPx, width: widthPx }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setSelectedBeatId(beat.id);
                                setPlayheadFrame(beat.t);
                                setDragState({
                                  mode: 'move',
                                  beatId: beat.id,
                                  startX: e.clientX,
                                  origT: beat.t,
                                });
                              }}
                              className={`absolute top-2 bottom-2 rounded border px-2 py-1 flex flex-col justify-between cursor-grab active:cursor-grabbing overflow-hidden ${
                                isFailed
                                  ? 'bg-[#361618] border-[#f08080] text-[#ffd4d4]'
                                  : beat.isBridge
                                    ? 'bg-[#1a222b] border-[#5ea3d9]/75 text-[#d7ebfa]'
                                    : isSelected
                                      ? 'bg-[#23262e] border-[#e09f3e] text-[#eceef0]'
                                      : 'bg-[#1a1d24] border-white/15 text-[#cfd4dc] hover:border-white/30'
                              }`}
                            >
                              {/* Row 1: MANDATORY LEARNED / POSED (+ BRIDGE) label + Kind + FAILED/Retime% */}
                              <div className="flex items-center justify-between gap-1 text-[9px] font-mono-tabular leading-none">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span
                                    className={`px-1 py-0.5 rounded font-semibold shrink-0 ${
                                      isLearned
                                        ? 'bg-[#6ec382]/20 text-[#9be8ac]'
                                        : 'bg-[#e09f3e]/22 text-[#f3cb89]'
                                    }`}
                                  >
                                    {isLearned ? 'LEARNED' : 'POSED'}
                                  </span>
                                  {beat.isBridge && (
                                    <span className="px-1 py-0.5 rounded bg-[#5ea3d9]/25 text-[#9ed0f5] font-semibold shrink-0">
                                      BRIDGE
                                    </span>
                                  )}
                                  <span className="uppercase text-[#9ea5b1] truncate">
                                    {beat.kind}
                                  </span>
                                </div>
                                {isFailed ? (
                                  <span className="text-[#f08080] font-bold shrink-0">
                                    FAILED {joinAudit ? `${joinAudit.postBlendMaxDeg}°` : ''}
                                  </span>
                                ) : (
                                  <span
                                    title={
                                      isOverRetimed
                                        ? `Retimed ${beat.retimePct}% (> ${RETIME_COST_WARN_PCT}%) — joins carry the cost`
                                        : undefined
                                    }
                                    className={`shrink-0 font-semibold ${
                                      isOverRetimed
                                        ? 'text-[#f3cb89]'
                                        : beat.retimePct !== 100
                                          ? 'text-[#cfd4dc]'
                                          : 'text-[#7f8694]'
                                    }`}
                                  >
                                    {beat.retimePct}%{isOverRetimed ? '!' : ''}
                                  </span>
                                )}
                              </div>

                              {/* Row 2: Label + Seam/Camera tag */}
                              <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
                                <span className="truncate font-medium">{beat.label}</span>
                                <span className="font-mono-tabular text-[9px] text-[#7f8694] shrink-0">
                                  {joinAudit
                                    ? `${joinAudit.blendFrames}f · ${joinAudit.preBlendMaxDeg}°→${joinAudit.postBlendMaxDeg}°`
                                    : beat.camera}
                                </span>
                              </div>

                              {/* Right Edge Retime Handle */}
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setSelectedBeatId(beat.id);
                                  setDragState({
                                    mode: 'retime',
                                    beatId: beat.id,
                                    startX: e.clientX,
                                    origDur: beat.dur,
                                  });
                                }}
                                title="Drag to retime beat duration (frames stay unresampled; % updates)"
                                className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/10 hover:bg-[#e09f3e]/70"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Camera Grammar Readout Track */}
                <div className="h-[46px] border-b border-white/6 flex items-stretch">
                  <div className="w-[140px] shrink-0 px-3 py-1 border-r border-white/8 bg-[#15171c] flex items-center text-[10px] font-medium uppercase tracking-wider text-[#7f8694]">
                    Camera Cuts
                  </div>
                  <div className="relative flex-1 bg-[#0e1013]">
                    {activeSeq.beats.map((b) => (
                      <div
                        key={`cam-${b.id}`}
                        style={{
                          left: b.t * pxPerFrame,
                          width: Math.max(40, b.dur * pxPerFrame),
                        }}
                        onClick={() => {
                          setSelectedBeatId(b.id);
                          setPlayheadFrame(b.t);
                        }}
                        className="absolute top-1.5 bottom-1.5 rounded border border-white/10 bg-white/[0.04] px-1.5 flex items-center justify-between text-[9px] font-mono-tabular text-[#9ea5b1] cursor-pointer hover:border-[#e09f3e]/50"
                      >
                        <span className="truncate">{b.camera}</span>
                        <span>f{b.t}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT CHOREOGRAPHY & GRIP INSPECTOR */}
        <aside className="w-[340px] lg:w-[370px] shrink-0 border-l border-white/8 bg-[#15171b] flex flex-col overflow-hidden">
          <div className="shrink-0 grid grid-cols-3 border-b border-white/8 text-xs font-medium">
            <button
              type="button"
              onClick={() => setInspectorTab('beat')}
              className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                inspectorTab === 'beat'
                  ? 'border-[#e09f3e] text-[#f3cb89]'
                  : 'border-transparent text-[#8d94a0] hover:text-[#eceef0]'
              }`}
            >
              Beat
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('pose-grip')}
              className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                inspectorTab === 'pose-grip'
                  ? 'border-[#e09f3e] text-[#f3cb89]'
                  : 'border-transparent text-[#8d94a0] hover:text-[#eceef0]'
              }`}
            >
              Pose &amp; Grip
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('contacts-gaps')}
              className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                inspectorTab === 'contacts-gaps'
                  ? 'border-[#e09f3e] text-[#f3cb89]'
                  : 'border-transparent text-[#8d94a0] hover:text-[#eceef0]'
              }`}
            >
              Audit ({auditBundle.failedBeatIds.length + auditBundle.gaps.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* TAB 1: BEAT INSPECTOR */}
            {inspectorTab === 'beat' && (
              <>
                {!selectedBeat ? (
                  <div className="rounded border border-white/10 bg-[#111214] p-4 text-[#8d94a0]">
                    Select a beat chip on the timeline to inspect, swap moves, retime, or assign cameras.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                            selectedBeat.sourceType === 'learned'
                              ? 'bg-[#6ec382]/20 text-[#9be8ac]'
                              : 'bg-[#e09f3e]/20 text-[#f3cb89]'
                          }`}
                        >
                          {selectedBeat.sourceType === 'learned' ? 'LEARNED' : 'POSED'}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#8d94a0]">
                          {selectedBeat.who} → {selectedBeat.target}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const dup: ActionBeat = {
                              ...selectedBeat,
                              id: `beat-${Date.now().toString(36)}`,
                              t: selectedBeat.t + selectedBeat.dur,
                              label: `${selectedBeat.label} (Copy)`,
                            };
                            updateSequence((prev) => ({ ...prev, beats: [...prev.beats, dup] }));
                            setSelectedBeatId(dup.id);
                          }}
                          className="rounded p-1 text-[#8d94a0] hover:bg-white/[0.08] hover:text-[#eceef0] cursor-pointer"
                          title="Duplicate beat"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const id = selectedBeat.id;
                            updateSequence((prev) => ({
                              ...prev,
                              beats: prev.beats.filter((b) => b.id !== id),
                            }));
                            setSelectedBeatId(null);
                          }}
                          className="rounded p-1 text-[#8d94a0] hover:bg-[#3a1618] hover:text-[#f08080] cursor-pointer"
                          title="Delete beat"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Label & Kind */}
                    <div className="space-y-2">
                      <label className="block space-y-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">Beat Label</span>
                        <input
                          type="text"
                          value={selectedBeat.label}
                          onChange={(e) => updateBeat(selectedBeat.id, { label: e.target.value })}
                          className="w-full rounded border border-white/12 bg-[#0e0f12] px-2.5 py-1.5 text-xs text-[#eceef0]"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">Beat Kind</span>
                          <select
                            value={selectedBeat.kind}
                            onChange={(e) => updateBeat(selectedBeat.id, { kind: e.target.value as ActionBeatKind })}
                            className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1.5 text-xs text-[#eceef0]"
                          >
                            {BEAT_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">Camera</span>
                          <select
                            value={selectedBeat.camera}
                            onChange={(e) =>
                              updateBeat(selectedBeat.id, {
                                camera: e.target.value as ActionCameraId,
                                cameraOverride: true,
                              })
                            }
                            className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1.5 text-xs text-[#eceef0]"
                          >
                            {CAMERA_OPTIONS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>

                    {/* Source Mode Switch: LEARNED vs POSED */}
                    <div className="space-y-2 border-t border-white/8 pt-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                        Performance Source
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const mv = moves[0];
                            if (!mv) return;
                            const seg = mv.segments[0];
                            const nat = Math.max(
                              8,
                              Math.round((((seg?.endFrame ?? mv.frames.length - 1) - (seg?.startFrame ?? 0) + 1) / mv.fps) * ACTION_FPS)
                            );
                            updateBeat(selectedBeat.id, {
                              sourceType: 'learned',
                              moveRef: mv.id,
                              moveSegment: seg
                                ? { startFrame: seg.startFrame, endFrame: seg.endFrame, naturalFps: mv.fps }
                                : { startFrame: 0, endFrame: mv.frames.length - 1, naturalFps: mv.fps },
                              naturalDurFrames: nat,
                            });
                          }}
                          className={`rounded py-1.5 text-[11px] font-medium cursor-pointer ${
                            selectedBeat.sourceType === 'learned'
                              ? 'bg-[#6ec382]/22 border border-[#6ec382]/50 text-[#9be8ac]'
                              : 'border border-white/10 text-[#8d94a0] hover:bg-white/[0.04]'
                          }`}
                        >
                          LEARNED (Library)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const pose = activeSeq.posedLibrary[0];
                            updateBeat(selectedBeat.id, {
                              sourceType: 'posed',
                              poseRef: pose?.id,
                            });
                          }}
                          className={`rounded py-1.5 text-[11px] font-medium cursor-pointer ${
                            selectedBeat.sourceType === 'posed'
                              ? 'bg-[#e09f3e]/22 border border-[#e09f3e]/50 text-[#f3cb89]'
                              : 'border border-white/10 text-[#8d94a0] hover:bg-white/[0.04]'
                          }`}
                        >
                          POSED (Authored)
                        </button>
                      </div>

                      {selectedBeat.sourceType === 'learned' ? (
                        <div className="space-y-2 pt-1">
                          <label className="block space-y-1">
                            <span className="text-[10px] text-[#7f8694]">Learned Move (MOVES-V2 / Brain)</span>
                            <select
                              value={selectedBeat.moveRef ?? ''}
                              onChange={(e) => {
                                const mv = moves.find((m) => m.id === e.target.value);
                                if (!mv) return;
                                const seg = mv.segments[0];
                                const s0 = seg?.startFrame ?? 0;
                                const s1 = seg?.endFrame ?? mv.frames.length - 1;
                                const nat = Math.max(8, Math.round(((s1 - s0 + 1) / mv.fps) * ACTION_FPS));
                                updateBeat(selectedBeat.id, {
                                  moveRef: mv.id,
                                  label: seg?.label ?? mv.name,
                                  moveSegment: { startFrame: s0, endFrame: s1, naturalFps: mv.fps },
                                  naturalDurFrames: nat,
                                });
                              }}
                              className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1.5 text-[11px] text-[#eceef0]"
                            >
                              {moves.map((m) => (
                                <option key={m.id} value={m.id}>
                                  [{m.sourcePack}] {m.name} ({m.frames.length}f @ {m.fps}fps)
                                </option>
                              ))}
                            </select>
                          </label>

                          {(() => {
                            const curMove = moves.find((m) => m.id === selectedBeat.moveRef);
                            if (!curMove) return null;
                            return (
                              <div className="space-y-2">
                                <div className="flex flex-wrap gap-1">
                                  {curMove.segments.map((seg) => {
                                    const activeSeg =
                                      selectedBeat.moveSegment?.startFrame === seg.startFrame &&
                                      selectedBeat.moveSegment?.endFrame === seg.endFrame;
                                    return (
                                      <button
                                        key={seg.id}
                                        type="button"
                                        onClick={() => {
                                          const nat = Math.max(
                                            8,
                                            Math.round(((seg.endFrame - seg.startFrame + 1) / curMove.fps) * ACTION_FPS)
                                          );
                                          updateBeat(selectedBeat.id, {
                                            label: seg.label,
                                            moveSegment: {
                                              startFrame: seg.startFrame,
                                              endFrame: seg.endFrame,
                                              naturalFps: curMove.fps,
                                            },
                                            naturalDurFrames: nat,
                                          });
                                        }}
                                        className={`rounded px-2 py-1 text-[10px] cursor-pointer ${
                                          activeSeg
                                            ? 'bg-[#6ec382]/22 border border-[#6ec382]/50 text-[#9be8ac]'
                                            : 'border border-white/10 text-[#9ea5b1] hover:bg-white/[0.05]'
                                        }`}
                                      >
                                        {seg.label}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <label className="block space-y-1">
                                    <span className="text-[10px] text-[#7f8694]">Clip Start f</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={curMove.frames.length - 1}
                                      value={selectedBeat.moveSegment?.startFrame ?? 0}
                                      onChange={(e) => {
                                        const s0 = Math.max(0, Math.min(curMove.frames.length - 1, Number(e.target.value)));
                                        const s1 = Math.max(s0, selectedBeat.moveSegment?.endFrame ?? curMove.frames.length - 1);
                                        const nat = Math.max(8, Math.round(((s1 - s0 + 1) / curMove.fps) * ACTION_FPS));
                                        updateBeat(selectedBeat.id, {
                                          moveSegment: { startFrame: s0, endFrame: s1, naturalFps: curMove.fps },
                                          naturalDurFrames: nat,
                                        });
                                      }}
                                      className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1 font-mono-tabular text-xs"
                                    />
                                  </label>
                                  <label className="block space-y-1">
                                    <span className="text-[10px] text-[#7f8694]">Clip End f</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={curMove.frames.length - 1}
                                      value={selectedBeat.moveSegment?.endFrame ?? curMove.frames.length - 1}
                                      onChange={(e) => {
                                        const s0 = selectedBeat.moveSegment?.startFrame ?? 0;
                                        const s1 = Math.max(s0, Math.min(curMove.frames.length - 1, Number(e.target.value)));
                                        const nat = Math.max(8, Math.round(((s1 - s0 + 1) / curMove.fps) * ACTION_FPS));
                                        updateBeat(selectedBeat.id, {
                                          moveSegment: { startFrame: s0, endFrame: s1, naturalFps: curMove.fps },
                                          naturalDurFrames: nat,
                                        });
                                      }}
                                      className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1 font-mono-tabular text-xs"
                                    />
                                  </label>
                                </div>
                              </div>
                            );
                          })()}

                          <label className="block space-y-1">
                            <span className="text-[10px] text-[#7f8694]">
                              Grip Override (since 24-bone MOCAP leaves fingers at idle)
                            </span>
                            <select
                              value={selectedBeat.gripId ?? ''}
                              onChange={(e) =>
                                updateBeat(selectedBeat.id, { gripId: e.target.value || undefined })
                              }
                              className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1 text-[11px] text-[#eceef0]"
                            >
                              <option value="">None (Idle Fingers)</option>
                              {GRIP_LIBRARY.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name} ({g.styleTag})
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <label className="block space-y-1">
                            <span className="text-[10px] text-[#7f8694]">Authored Pose Beat</span>
                            <select
                              value={selectedBeat.poseRef ?? ''}
                              onChange={(e) => {
                                const pose =
                                  activeSeq.posedLibrary.find((p) => p.id === e.target.value) ??
                                  savedPoses.find((p) => p.id === e.target.value);
                                if (!pose) return;
                                updateSequence((prev) => ({
                                  ...prev,
                                  posedLibrary: prev.posedLibrary.some((p) => p.id === pose.id)
                                    ? prev.posedLibrary
                                    : [...prev.posedLibrary, pose],
                                  beats: prev.beats.map((b) =>
                                    b.id === selectedBeat.id
                                      ? { ...b, poseRef: pose.id, label: pose.name, gripId: pose.gripRightId }
                                      : b
                                  ),
                                }));
                              }}
                              className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1.5 text-[11px]"
                            >
                              {[
                                ...activeSeq.posedLibrary,
                                ...savedPoses.filter(
                                  (sp) => !activeSeq.posedLibrary.some((ap) => ap.id === sp.id)
                                ),
                              ].map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.gripRightId.replace('grip-', '')})
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            onClick={() => setInspectorTab('pose-grip')}
                            className="w-full rounded border border-[#e09f3e]/40 bg-[#e09f3e]/12 py-1.5 text-[11px] font-medium text-[#f3cb89] hover:bg-[#e09f3e]/22 cursor-pointer"
                          >
                            Edit Rig &amp; Fingers in Pose &amp; Grip Poser →
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Timing & Non-Resampling Retime Controls */}
                    <div className="space-y-2 border-t border-white/8 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                          Frame Timing &amp; Retime (No Resampling)
                        </span>
                        <span
                          className={`font-mono-tabular text-xs font-semibold ${
                            selectedBeat.retimePct !== 100 ? 'text-[#f3cb89]' : 'text-[#6ec382]'
                          }`}
                        >
                          {selectedBeat.retimePct}% speed
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[10px] text-[#7f8694]">Start t (frames @24fps)</span>
                          <input
                            type="number"
                            min={0}
                            value={selectedBeat.t}
                            onChange={(e) =>
                              updateBeat(selectedBeat.id, { t: Math.max(0, Math.round(Number(e.target.value))) })
                            }
                            className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1 font-mono-tabular text-xs"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[10px] text-[#7f8694]">Duration dur (frames)</span>
                          <input
                            type="number"
                            min={4}
                            value={selectedBeat.dur}
                            onChange={(e) => {
                              const nextDur = Math.max(4, Math.round(Number(e.target.value)));
                              updateSequence((prev) => ({
                                ...prev,
                                beats: retimeBeatInList(prev.beats, selectedBeat.id, nextDur, rippleOnRetime),
                              }));
                            }}
                            className="w-full rounded border border-white/12 bg-[#0e0f12] px-2 py-1 font-mono-tabular text-xs"
                          />
                        </label>
                      </div>

                      <label className="flex items-center gap-2 text-[11px] text-[#9ea5b1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rippleOnRetime}
                          onChange={(e) => setRippleOnRetime(e.target.checked)}
                          className="accent-[#e09f3e]"
                        />
                        Ripple later beats on {selectedBeat.who}’s string when stretching
                      </label>

                      {selectedBeat.retimePct > RETIME_COST_WARN_PCT && (
                        <div className="rounded border border-[#e09f3e]/45 bg-[#241b0f] px-2.5 py-2 text-[11px] text-[#f3cb89] flex items-start gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
                          <span>
                            Retimed to <strong>{selectedBeat.retimePct}%</strong> (&gt; {RETIME_COST_WARN_PCT}%) —
                            blending runs after retiming on compressed frames, so incoming &amp; outgoing joins carry
                            the velocity cost.
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Amendment 37: Incoming Seam Blend & Neutral-Path Bridge */}
                    {(() => {
                      const incomingJoin = auditBundle.joinAudits.find((j) => j.beatId === selectedBeat.id);
                      if (!incomingJoin) return null;
                      return (
                        <div
                          className={`rounded border p-2.5 space-y-2 text-[11px] ${
                            incomingJoin.status === 'FAILED'
                              ? 'border-[#d46262]/55 bg-[#291416]'
                              : 'border-white/12 bg-[#101216]'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono-tabular text-[10px]">
                            <span className="uppercase tracking-wider text-[#9ea5b1]">
                              Seam Blend @ f{incomingJoin.boundaryFrame}
                            </span>
                            <span
                              className={`font-bold ${
                                incomingJoin.status === 'FAILED' ? 'text-[#f08080]' : 'text-[#6ec382]'
                              }`}
                            >
                              {incomingJoin.status} · {incomingJoin.preBlendMaxDeg}° → {incomingJoin.postBlendMaxDeg}°/f
                            </span>
                          </div>

                          <div className="font-mono-tabular text-[10px] text-[#9ea5b1] space-y-0.5">
                            <div>
                              Worst bone: {incomingJoin.postBlendWorstBone} (@ f{incomingJoin.postWorstFrame})
                            </div>
                            <div>
                              Pelvis path: {incomingJoin.preBlendHipJumpM.toFixed(2)}m →{' '}
                              {incomingJoin.postBlendHipJumpM.toFixed(2)}m/f
                            </div>
                          </div>

                          <label className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#cfd4dc] shrink-0">Blend Window</span>
                            <input
                              type="range"
                              min={0}
                              max={MAX_JOIN_BLEND_FRAMES}
                              step={1}
                              value={selectedBeat.joinBlendFrames ?? DEFAULT_JOIN_BLEND_FRAMES}
                              onChange={(e) =>
                                updateBeat(selectedBeat.id, { joinBlendFrames: Number(e.target.value) })
                              }
                              className="flex-1 accent-[#e09f3e]"
                            />
                            <span className="font-mono-tabular text-[10px] text-[#f3cb89] w-8 text-right">
                              {selectedBeat.joinBlendFrames ?? DEFAULT_JOIN_BLEND_FRAMES}f
                            </span>
                          </label>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleAttemptBridge(incomingJoin.prevBeatId, incomingJoin.beatId)}
                              className="rounded border border-[#5ea3d9]/50 bg-[#142230] px-2.5 py-1 text-[10px] font-medium text-[#9ed0f5] hover:bg-[#1a2d40] cursor-pointer"
                            >
                              Generate BRIDGE (Neutral Path)
                            </button>
                            <span className="text-[9px] text-[#7f8694]">Anatomy Gate checked</span>
                          </div>

                          {incomingJoin.bridgeRefusedReason && (
                            <div className="rounded bg-[#3a1618] border border-[#f08080]/40 px-2 py-1 text-[10px] text-[#ffb8b8]">
                              {incomingJoin.bridgeRefusedReason}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Rapier Fall Handoff Status for fall beats */}
                    {selectedBeat.kind === 'fall' && (
                      <div className="rounded border border-[#5ea3d9]/35 bg-[#121a22] p-2.5 space-y-1 text-[11px]">
                        <div className="font-semibold text-[#9ed0f5]">
                          Rapier Fall Handoff (Am 27 · y = 0 floor)
                        </div>
                        {fallReports.get(selectedBeat.id) ? (
                          <div className="font-mono-tabular text-[10px] text-[#cfd4dc] space-y-0.5">
                            <div>{fallReports.get(selectedBeat.id)!.note}</div>
                            <div className="text-[#6ec382]">
                              gravity {fallReports.get(selectedBeat.id)!.gravityMps2} m/s² · guard{' '}
                              {fallReports.get(selectedBeat.id)!.overrideGuardPassed ? 'PASS' : 'FAIL'}
                            </div>
                          </div>
                        ) : (
                          <div className="text-[10px] text-[#8d94a0]">Stepping Rapier WASM fall world…</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: POSE & FINGER GRIP AUTHORING */}
            {inspectorTab === 'pose-grip' && (
              <div className="space-y-4">
                {!activePoseForInspector ? (
                  <div className="text-[#8d94a0]">
                    Select a POSED beat or add a POSED beat to author rig angles and finger grips.
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-24 shrink-0 rounded border border-white/12 bg-[#0b0c0f] overflow-hidden flex items-center justify-center">
                        {activePoseForInspector.thumbnailDataUrl ? (
                          <img
                            src={activePoseForInspector.thumbnailDataUrl}
                            alt={activePoseForInspector.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Hand className="h-5 w-5 text-[#5e6572]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="font-medium text-[#eceef0] truncate">
                          {activePoseForInspector.name}
                        </div>
                        <div className="text-[10px] text-[#8d94a0]">
                          L: {activePoseForInspector.gripLeftId.replace('grip-', '')} · R:{' '}
                          {activePoseForInspector.gripRightId.replace('grip-', '')}
                        </div>
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            placeholder="New pose name…"
                            value={poseSaveName}
                            onChange={(e) => setPoseSaveName(e.target.value)}
                            className="flex-1 min-w-0 rounded border border-white/12 bg-[#0e0f12] px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveNamedPoseWithThumb()}
                            className="rounded bg-[#e09f3e] px-2.5 py-1 text-[10px] font-semibold text-[#111214] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Save Pose + Thumb
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Grip Library Presets */}
                    <div className="space-y-2 border-t border-white/8 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                          Grip Library (Denzel-Style)
                        </span>
                        <div className="flex rounded border border-white/12 overflow-hidden text-[10px]">
                          <button
                            type="button"
                            onClick={() => setActiveGripSide('right')}
                            className={`px-2 py-0.5 cursor-pointer ${
                              activeGripSide === 'right'
                                ? 'bg-[#e09f3e]/25 text-[#f3cb89]'
                                : 'text-[#8d94a0]'
                            }`}
                          >
                            Right Hand
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveGripSide('left')}
                            className={`px-2 py-0.5 cursor-pointer ${
                              activeGripSide === 'left'
                                ? 'bg-[#e09f3e]/25 text-[#f3cb89]'
                                : 'text-[#8d94a0]'
                            }`}
                          >
                            Left Hand
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {GRIP_LIBRARY.map((preset) => {
                          const currentId =
                            activeGripSide === 'right'
                              ? activePoseForInspector.gripRightId
                              : activePoseForInspector.gripLeftId;
                          const active = currentId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                updateAuthoredPose(activePoseForInspector.id, (prev) => ({
                                  ...prev,
                                  ...(activeGripSide === 'right'
                                    ? { gripRightId: preset.id, gripRight: { ...preset.right } }
                                    : { gripLeftId: preset.id, gripLeft: { ...preset.left } }),
                                  updatedAt: Date.now(),
                                }))
                              }
                              className={`text-left rounded border px-2 py-1.5 transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#e09f3e] bg-[#e09f3e]/16 text-[#f3cb89]'
                                  : 'border-white/10 bg-[#101215] text-[#cfd4dc] hover:border-white/25'
                              }`}
                            >
                              <div className="text-[11px] font-medium truncate">{preset.name}</div>
                              <div className="text-[9px] text-[#7f8694] truncate">{preset.styleTag}</div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Finger-by-Finger Sliders */}
                      {(() => {
                        const fState =
                          activeGripSide === 'right'
                            ? activePoseForInspector.gripRight
                            : activePoseForInspector.gripLeft;
                        const sliders: {
                          key: keyof FingerCurlState;
                          label: string;
                          min: number;
                          max: number;
                        }[] = [
                          { key: 'thumbCurl', label: 'Thumb Curl', min: 0, max: 1 },
                          { key: 'thumbOppose', label: 'Thumb Oppose', min: -0.5, max: 1 },
                          { key: 'indexCurl', label: 'Index Finger', min: 0, max: 1 },
                          { key: 'middleCurl', label: 'Middle Finger', min: 0, max: 1 },
                          { key: 'ringCurl', label: 'Ring Finger', min: 0, max: 1 },
                          { key: 'pinkyCurl', label: 'Pinky Finger', min: 0, max: 1 },
                          { key: 'spread', label: 'Finger Spread', min: -0.3, max: 1 },
                        ];
                        return (
                          <div className="space-y-1.5 pt-1">
                            {sliders.map((s) => (
                              <label key={s.key} className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-[#9ea5b1] w-24 shrink-0">{s.label}</span>
                                <input
                                  type="range"
                                  min={s.min}
                                  max={s.max}
                                  step={0.02}
                                  value={fState[s.key]}
                                  onChange={(e) =>
                                    setPoseFingerValue(
                                      activePoseForInspector.id,
                                      activeGripSide,
                                      s.key,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="flex-1 accent-[#e09f3e]"
                                />
                                <span className="font-mono-tabular text-[10px] text-[#7f8694] w-9 text-right">
                                  {Math.round(fState[s.key] * 100)}%
                                </span>
                              </label>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Key Body Articulation Sliders */}
                    <div className="space-y-2 border-t border-white/8 pt-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                        Body Rig Articulation (deg)
                      </div>
                      {(
                        [
                          { bone: 'spine_02', axis: 1, label: 'Torso Twist', min: -60, max: 60 },
                          { bone: 'spine_02', axis: 0, label: 'Torso Lean', min: -45, max: 45 },
                          { bone: 'head', axis: 1, label: 'Head Yaw', min: -60, max: 60 },
                          { bone: 'upperarm_r', axis: 0, label: 'R Shoulder Pitch', min: -120, max: 60 },
                          { bone: 'upperarm_r', axis: 2, label: 'R Shoulder Abduct', min: -60, max: 90 },
                          { bone: 'lowerarm_r', axis: 0, label: 'R Elbow Bend', min: -135, max: 10 },
                          { bone: 'upperarm_l', axis: 0, label: 'L Shoulder Pitch', min: -120, max: 60 },
                          { bone: 'upperarm_l', axis: 2, label: 'L Shoulder Abduct', min: -90, max: 60 },
                          { bone: 'lowerarm_l', axis: 0, label: 'L Elbow Bend', min: -135, max: 10 },
                        ] as { bone: BodyBoneName; axis: 0 | 1 | 2; label: string; min: number; max: number }[]
                      ).map((ctrl) => {
                        const val = activePoseForInspector.bodyPose[ctrl.bone]?.[ctrl.axis] ?? 0;
                        return (
                          <label key={`${ctrl.bone}-${ctrl.axis}`} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#9ea5b1] w-28 shrink-0">{ctrl.label}</span>
                            <input
                              type="range"
                              min={ctrl.min}
                              max={ctrl.max}
                              step={1}
                              value={val}
                              onChange={(e) =>
                                setPoseBoneAngle(
                                  activePoseForInspector.id,
                                  ctrl.bone,
                                  ctrl.axis,
                                  Number(e.target.value)
                                )
                              }
                              className="flex-1 accent-[#5ea3d9]"
                            />
                            <span className="font-mono-tabular text-[10px] text-[#7f8694] w-9 text-right">
                              {Math.round(val)}°
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {/* Saved Posed Library Grid (with thumbnails) */}
                    <div className="space-y-2 border-t border-white/8 pt-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                        Posed Library ({activeSeq.posedLibrary.length})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {activeSeq.posedLibrary.map((pose) => (
                          <button
                            key={pose.id}
                            type="button"
                            onClick={() => {
                              if (selectedBeat) {
                                updateBeat(selectedBeat.id, {
                                  sourceType: 'posed',
                                  poseRef: pose.id,
                                  label: pose.name,
                                  gripId: pose.gripRightId,
                                });
                              }
                            }}
                            className={`rounded border p-1.5 text-left cursor-pointer ${
                              selectedBeat?.poseRef === pose.id
                                ? 'border-[#e09f3e] bg-[#e09f3e]/12'
                                : 'border-white/10 bg-[#101215] hover:border-white/25'
                            }`}
                          >
                            <div className="h-12 w-full rounded bg-[#0a0b0d] overflow-hidden mb-1 flex items-center justify-center">
                              {pose.thumbnailDataUrl ? (
                                <img
                                  src={pose.thumbnailDataUrl}
                                  alt={pose.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Film className="h-4 w-4 text-[#4a505c]" />
                              )}
                            </div>
                            <div className="text-[10px] font-medium truncate">{pose.name}</div>
                            <div className="text-[9px] text-[#7f8694] truncate">
                              R: {pose.gripRightId.replace('grip-', '')}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: CONTACTS, JOIN AUDIT & HONEST GAPS */}
            {inspectorTab === 'contacts-gaps' && (
              <div className="space-y-4">
                <section className="space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                    Strike Contact Proposals ({auditBundle.contactProposals.length})
                  </div>
                  {auditBundle.contactProposals.length === 0 ? (
                    <div className="rounded border border-white/8 bg-[#101215] p-2.5 text-[11px] text-[#7f8694]">
                      No strike contacts within range on current beat placement.
                    </div>
                  ) : (
                    auditBundle.contactProposals.map((prop) => (
                      <div
                        key={prop.id}
                        className="rounded border border-white/10 bg-[#101215] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[#eceef0]">
                            {prop.strikerId} → {prop.targetId} @ f{prop.impactFrame}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-[#e09f3e]">
                            {prop.closestDistM.toFixed(2)}m · {prop.contactZone}
                          </span>
                        </div>
                        {prop.acceptedBeatId ? (
                          <div className="text-[10px] text-[#6ec382] flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Reaction beat scheduled on {prop.targetId}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            {(['flinch', 'stagger', 'fall'] as const).map((rx) => (
                              <button
                                key={rx}
                                type="button"
                                onClick={() => handleAcceptProposal(prop, rx)}
                                className="rounded bg-[#e09f3e]/18 border border-[#e09f3e]/40 px-2 py-0.5 text-[10px] text-[#f3cb89] hover:bg-[#e09f3e]/30 cursor-pointer"
                              >
                                Propose {rx}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>

                <section className="space-y-2 border-t border-white/8 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                      Seam Blending &amp; Join Continuity (Am 37)
                    </span>
                    <span
                      className={`font-mono-tabular text-[10px] font-bold ${
                        auditBundle.failedBeatIds.length > 0 ? 'text-[#f08080]' : 'text-[#6ec382]'
                      }`}
                    >
                      {auditBundle.failedBeatIds.length} FAILED
                    </span>
                  </div>
                  <div className="space-y-2">
                    {auditBundle.joinAudits.map((j) => (
                      <div
                        key={`${j.prevBeatId}-${j.beatId}`}
                        className={`rounded border p-2.5 text-[11px] space-y-1.5 ${
                          j.status === 'FAILED'
                            ? 'border-[#d46262]/60 bg-[#2e1416] text-[#ffb8b8]'
                            : 'border-white/10 bg-[#101215] text-[#cfd4dc]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBeatId(j.beatId);
                            setPlayheadFrame(j.boundaryFrame);
                          }}
                          className="w-full text-left cursor-pointer space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-mono-tabular text-[10px]">
                            <span>
                              {j.fighterId} @ f{j.boundaryFrame} ({j.blendFrames}f blend)
                            </span>
                            <span className={j.status === 'FAILED' ? 'text-[#f08080] font-bold' : 'text-[#6ec382] font-semibold'}>
                              {j.status} · {j.preBlendMaxDeg}° → {j.postBlendMaxDeg}°/f
                            </span>
                          </div>
                          <div className="text-[10px] text-[#9ea5b1] truncate">
                            {j.prevLabel} → {j.nextLabel}
                          </div>
                          <div className="font-mono-tabular text-[10px] text-[#8d94a0]">
                            Worst: {j.postBlendWorstBone} (@ f{j.postWorstFrame}) · Pelvis:{' '}
                            {j.preBlendHipJumpM.toFixed(2)}m → {j.postBlendHipJumpM.toFixed(2)}m/f
                          </div>
                        </button>

                        <div className="flex items-center gap-2 pt-1 border-t border-white/8">
                          <span className="text-[10px] text-[#9ea5b1] shrink-0">Blend</span>
                          <input
                            type="range"
                            min={0}
                            max={MAX_JOIN_BLEND_FRAMES}
                            step={1}
                            value={j.blendFrames}
                            onChange={(e) =>
                              updateBeat(j.beatId, { joinBlendFrames: Number(e.target.value) })
                            }
                            className="flex-1 accent-[#e09f3e]"
                          />
                          <span className="font-mono-tabular text-[10px] w-7 text-right text-[#f3cb89]">
                            {j.blendFrames}f
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAttemptBridge(j.prevBeatId, j.beatId)}
                            className="rounded border border-[#5ea3d9]/45 bg-[#142230] px-2 py-0.5 text-[10px] text-[#9ed0f5] hover:bg-[#1a2d40] shrink-0 cursor-pointer"
                          >
                            Bridge
                          </button>
                        </div>

                        {j.retimeCostWarning && (
                          <div className="text-[10px] text-[#f3cb89]">{j.retimeCostWarning}</div>
                        )}
                        {j.reason && <div className="text-[10px] text-[#f09c9c]">{j.reason}</div>}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2 border-t border-white/8 pt-3">
                  <div className="text-[10px] uppercase tracking-wider text-[#7f8694]">
                    Builder Gaps Report ({auditBundle.gaps.length})
                  </div>
                  <div className="space-y-1.5">
                    {auditBundle.gaps.map((g) => (
                      <div
                        key={g.id}
                        className={`rounded border p-2.5 space-y-0.5 ${
                          g.severity === 'failed-beat'
                            ? 'border-[#d46262]/55 bg-[#2a1416]'
                            : 'border-[#e09f3e]/35 bg-[#1b1710]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#eceef0]">
                          <ShieldAlert
                            className={`h-3.5 w-3.5 shrink-0 ${
                              g.severity === 'failed-beat' ? 'text-[#f08080]' : 'text-[#e09f3e]'
                            }`}
                          />
                          <span>{g.title}</span>
                        </div>
                        <p className="text-[10px] leading-snug text-[#9ea5b1]">{g.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
