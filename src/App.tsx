import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Layers } from 'lucide-react';
import { ActionSequenceBuilder } from './components/ActionSequenceBuilder';
import { BehaviorViewer } from './components/BehaviorViewer';
import { BlueprintsDrawer } from './components/BlueprintsDrawer';
import { BrainPanel } from './components/BrainPanel';
import { CenterStageHome } from './components/CenterStageHome';
import { DanceBrain } from './components/DanceBrain';
import { HeadsLibrary } from './components/HeadsLibrary';
import { MocapStudio } from './components/MocapStudio';
import { OralStudio } from './components/OralStudio';
import { TimelineRoom } from './components/TimelineRoom';
import { SEED_CAST, SEED_RIGS, SEED_SCENE } from './data/seedProject';
import { playUploadedAudioUrl, triggerCueAtPlayhead } from './lib/audioEngine';
import { buildKumsenyeProjectJson } from './lib/checker';
import { validatePerformanceOrFaceRig } from './lib/driver';
import {
  importMovesSeedFile,
  restoreBrainFile,
  validateBrainFile,
} from './lib/brainFile';
import {
  loadAllStageAssets,
  saveStageIdle,
  saveStageVSplat,
  type BinaryAsset,
} from './lib/stageAssetStore';
import type { BehaviorLibraryExportFile, KumsenyeMocapRigFile } from './types/danceBrain';
import type {
  DialogueClip,
  HeadLandmarks,
  KumsenyeProjectFile,
  MusicClip,
  RigLibraryEntry,
  SfxClip,
  TimelineClip,
  TimelineScene,
  TrackKind,
  WorkspaceTab,
} from './types/kumsenye';

const STORAGE_KEY = 'kumsenye-studio-v2';

interface PersistedState {
  scene: TimelineScene;
  rigs: RigLibraryEntry[];
  landmarkOverrides?: Record<string, HeadLandmarks>;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { scene: SEED_SCENE, rigs: SEED_RIGS, landmarkOverrides: {} };
    const parsed = JSON.parse(raw) as PersistedState;
    if (
      parsed &&
      parsed.scene &&
      Array.isArray(parsed.scene.clips) &&
      Array.isArray(parsed.scene.tracks) &&
      Array.isArray(parsed.rigs)
    ) {
      return {
        ...parsed,
        landmarkOverrides: parsed.landmarkOverrides ?? {},
      };
    }
  } catch {
    // Fallback to verified seed scene
  }
  return { scene: SEED_SCENE, rigs: SEED_RIGS, landmarkOverrides: {} };
}

export default function App() {
  const initial = loadInitialState();
  const [tab, setTab] = useState<WorkspaceTab>('home');
  const [scene, setScene] = useState<TimelineScene>(initial.scene);
  const [rigs, setRigs] = useState<RigLibraryEntry[]>(initial.rigs);
  const [landmarkOverrides, setLandmarkOverrides] = useState<Record<string, HeadLandmarks>>(
    initial.landmarkOverrides ?? {}
  );
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    initial.scene.clips[0]?.id ?? null
  );
  const [focusedHeadId, setFocusedHeadId] = useState<string | null>('lotty');
  const [playheadFrame, setPlayheadFrame] = useState(112); // mid-Lotty line on boot
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [audioMuted, setAudioMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharedVsplats, setSharedVsplats] = useState<Record<string, BinaryAsset>>({});
  const [sharedIdle, setSharedIdle] = useState<BinaryAsset | null>(null);
  const [brainJump, setBrainJump] = useState<{ entryId: string; frameIndex: number; nonce: number } | null>(null);
  const [viewerActionSeqId, setViewerActionSeqId] = useState<string | null>(null);
  const [blueprintsOpen, setBlueprintsOpen] = useState(false);

  const lastTriggeredFrameRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);
  const installerBridgeProbedRef = useRef(false);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist scene & rig library locally (strip ephemeral blob URLs)
  useEffect(() => {
    try {
      const sanitizedScene: TimelineScene = {
        ...scene,
        clips: scene.clips.map(({ audioObjectUrl: _drop, ...rest }) => rest as TimelineClip),
      };
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ scene: sanitizedScene, rigs, landmarkOverrides })
      );
    } catch {
      // Ignore quota issues silently
    }
  }, [scene, rigs, landmarkOverrides]);

  // Load persisted Pinoc .vsplat binaries & standing-idle.glb shared across Mocap + Dance Brain,
  // then probe local Installer Bridge (http://127.0.0.1:8077/assets/<file>) once for any missing files.
  useEffect(() => {
    let alive = true;
    loadAllStageAssets().then(async ({ vsplats, idle }) => {
      if (!alive) return;
      if (Object.keys(vsplats).length > 0) setSharedVsplats(vsplats);
      if (idle) setSharedIdle(idle);

      const vsplatCast = SEED_CAST.filter((c) => c.kind === 'vsplat');
      const missingCast = vsplatCast.filter((c) => !vsplats[c.id]);
      const missingIdle = !idle;

      if ((missingCast.length === 0 && !missingIdle) || installerBridgeProbedRef.current) {
        return;
      }
      installerBridgeProbedRef.current = true;

      const BRIDGE_BASE = 'http://127.0.0.1:8077/assets/';
      const arrivedVSplats: Record<string, BinaryAsset> = {};
      let arrivedIdle: BinaryAsset | null = null;
      const arrivedNames: string[] = [];
      let debugLogged = false;

      for (const member of missingCast) {
        const fileName = `${member.id}.vsplat`;
        try {
          const res = await fetch(`${BRIDGE_BASE}${fileName}`);
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const buffer = await res.arrayBuffer();
          if (!buffer || buffer.byteLength === 0) continue;
          const asset: BinaryAsset = { name: fileName, buffer };
          arrivedVSplats[member.id] = asset;
          arrivedNames.push(`${fileName} → ${member.id}`);
          await saveStageVSplat(member.id, asset);
        } catch (err) {
          if (!debugLogged) {
            debugLogged = true;
            console.debug('[installer-bridge] probe skipped/offline:', err);
          }
          return;
        }
      }

      if (missingIdle) {
        const fileName = 'standing-idle.glb';
        try {
          const res = await fetch(`${BRIDGE_BASE}${fileName}`);
          if (res.ok) {
            const ct = res.headers.get('content-type') ?? '';
            if (!ct.includes('text/html')) {
              const buffer = await res.arrayBuffer();
              if (buffer && buffer.byteLength > 0) {
                arrivedIdle = { name: fileName, buffer };
                arrivedNames.push(fileName);
                await saveStageIdle(arrivedIdle);
              }
            }
          }
        } catch (err) {
          if (!debugLogged) {
            debugLogged = true;
            console.debug('[installer-bridge] idle probe offline:', err);
          }
        }
      }

      if (!alive) return;
      if (Object.keys(arrivedVSplats).length > 0) {
        setSharedVsplats((prev) => ({ ...prev, ...arrivedVSplats }));
      }
      if (arrivedIdle) {
        setSharedIdle(arrivedIdle);
      }
      if (arrivedNames.length > 0) {
        notify(`Saved stage assets: ${arrivedNames.join(', ')}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [notify]);

  const handleIngestStageFiles = useCallback(
    async (files: File[]) => {
      const vsplatCast = SEED_CAST.filter((c) => c.kind === 'vsplat');
      const nextVSplats: Record<string, BinaryAsset> = {};
      let nextIdle: BinaryAsset | null = null;
      const names: string[] = [];

      for (const file of files) {
        if (/\.vsplat$/i.test(file.name)) {
          const buffer = await file.arrayBuffer();
          const lower = file.name.toLowerCase();
          const matched =
            vsplatCast.find((c) => {
              const idDash = c.id.toLowerCase();
              const idUnder = idDash.replace(/-/g, '_');
              return lower.includes(idDash) || lower.includes(idUnder);
            })?.id ?? (files.length === 1 ? 'sevan' : null);
          if (matched) {
            const asset = { name: file.name, buffer };
            nextVSplats[matched] = asset;
            names.push(`${file.name} → ${matched}`);
            void saveStageVSplat(matched, asset);
          }
        } else if (/\.glb$/i.test(file.name)) {
          const buffer = await file.arrayBuffer();
          nextIdle = { name: file.name, buffer };
          names.push(file.name);
          void saveStageIdle(nextIdle);
        }
      }

      if (Object.keys(nextVSplats).length > 0) {
        setSharedVsplats((prev) => ({ ...prev, ...nextVSplats }));
      }
      if (nextIdle) {
        setSharedIdle(nextIdle);
      }
      if (names.length > 0) {
        notify(`Saved stage assets: ${names.join(', ')}`);
      }
    },
    [notify]
  );

  const handleSendDanceToTimeline = useCallback(
    (rig: KumsenyeMocapRigFile, score: number | null) => {
      const id = `rig-dance-${Date.now().toString(36)}`;
      const entry: RigLibraryEntry = {
        id,
        label: rig.name,
        source: 'dance-brain',
        note: `Dance Brain (${rig.source.framing}, ${rig.frames.length}f @ 24 fps${score !== null ? `, ${score.toFixed(3)} SW` : ''})`,
        data: {
          app: 'kumsenye-face',
          version: 1,
          fps: 24,
          frames: rig.frames.map(() => ({ jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 })),
        },
      };
      setRigs((prev) => [entry, ...prev]);
      const targetTrack = scene.tracks.find((t) => t.kind === 'dialogue') ?? scene.tracks[0];
      const clipId = `dance-${Date.now().toString(36)}`;
      const clip: DialogueClip = {
        id: clipId,
        trackId: targetTrack.id,
        kind: 'dialogue',
        label: `Dance · ${rig.name}`,
        transcript: `Dance Brain rig (${rig.bones.length} bones, ${rig.source.framing}${score !== null ? `, ${score.toFixed(3)} SW` : ''}).`,
        castId: 'sevan',
        rigId: id,
        startFrame: Math.max(0, Math.min(scene.durationFrames - 24, playheadFrame)),
        durationFrames: Math.min(scene.durationFrames, Math.max(24, rig.frames.length)),
        trimInFrame: 0,
        gainDb: 0,
      };
      setScene((prev) => ({
        ...prev,
        durationFrames: Math.max(prev.durationFrames, clip.startFrame + clip.durationFrames),
        clips: [...prev.clips, clip],
      }));
      setSelectedClipId(clipId);
      setPlayheadFrame(clip.startFrame);
      setTab('timeline');
      notify(`Loaded "${rig.name}" into Timeline Room.`);
    },
    [notify, playheadFrame, scene.durationFrames, scene.tracks]
  );

  const handleUpdateLandmarks = useCallback((castId: string, next: HeadLandmarks | null) => {
    setLandmarkOverrides((prev) => {
      if (!next) {
        const copy = { ...prev };
        delete copy[castId];
        return copy;
      }
      return { ...prev, [castId]: next };
    });
  }, []);

  // Trigger cues cleanly when playhead crosses clip startFrame during playback
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const mutedRef = useRef(audioMuted);
  mutedRef.current = audioMuted;

  const fireCuesAtFrame = useCallback((frame: number) => {
    if (mutedRef.current || lastTriggeredFrameRef.current === frame) return;
    lastTriggeredFrameRef.current = frame;
    const current = sceneRef.current;
    const anySolo = current.tracks.some((t) => t.solo);
    for (const clip of current.clips) {
      if (clip.startFrame !== frame) continue;
      const track = current.tracks.find((t) => t.id === clip.trackId);
      if (track?.muted || (anySolo && !track?.solo)) continue;
      if (clip.kind === 'dialogue') {
        if (clip.audioObjectUrl) playUploadedAudioUrl(clip.audioObjectUrl, clip.gainDb);
      } else {
        triggerCueAtPlayhead(clip);
      }
    }
  }, []);

  // Deterministic 24 fps playback clock
  useEffect(() => {
    if (!isPlaying) {
      lastTriggeredFrameRef.current = -1;
      return;
    }
    const frameDurationMs = 1000 / 24;
    let accumulator = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      accumulator += now - lastTime;
      lastTime = now;
      if (accumulator >= frameDurationMs) {
        const step = Math.floor(accumulator / frameDurationMs);
        accumulator -= step * frameDurationMs;
        setPlayheadFrame((prev) => {
          let next = prev + step;
          const dur = sceneRef.current.durationFrames;
          if (next >= dur) {
            if (loopEnabled) {
              next = 0;
            } else {
              setIsPlaying(false);
              return dur - 1;
            }
          }
          fireCuesAtFrame(next);
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, loopEnabled, fireCuesAtFrame]);

  // Global keyboard shortcuts (disabled while typing in inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlayheadFrame((f) => Math.max(0, f - (e.shiftKey ? 12 : 1)));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlayheadFrame((f) => Math.min(sceneRef.current.durationFrames - 1, f + (e.shiftKey ? 12 : 1)));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlayheadFrame(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlayheadFrame(sceneRef.current.durationFrames - 1);
      } else if (e.key === 'k' || e.key === 'K') {
        setIsPlaying(false);
      } else if (e.key === 'l' || e.key === 'L') {
        setIsPlaying(true);
      } else if (e.key === 'j' || e.key === 'J') {
        setIsPlaying(false);
        setPlayheadFrame((f) => Math.max(0, f - 12));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId && tab === 'timeline') {
        e.preventDefault();
        setScene((prev) => ({
          ...prev,
          clips: prev.clips.filter((c) => c.id !== selectedClipId),
        }));
        setSelectedClipId(null);
        notify('Deleted selected event.');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedClipId, tab, notify]);

  const handleUpdateClip = useCallback((clipId: string, patch: Partial<TimelineClip>) => {
    setScene((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === clipId ? ({ ...c, ...patch } as TimelineClip) : c)),
    }));
  }, []);

  const handleUpdateScene = useCallback((patch: Partial<TimelineScene>) => {
    setScene((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddClip = useCallback(
    (kind: TrackKind, startFrame?: number, trackId?: string) => {
      const targetTrack =
        (trackId ? scene.tracks.find((t) => t.id === trackId) : undefined) ??
        scene.tracks.find((t) => t.kind === kind) ??
        scene.tracks[0];
      const safeStart = Math.max(
        0,
        Math.min(scene.durationFrames - 24, startFrame ?? playheadFrame)
      );
      const id = `${kind}-${Date.now().toString(36)}`;

      let clip: TimelineClip;
      if (kind === 'dialogue') {
        const defaultHead = SEED_CAST.find((c) => c.canBindDialogue) ?? SEED_CAST[0];
        clip = {
          id,
          trackId: targetTrack.id,
          kind: 'dialogue',
          label: 'New Dialogue Line',
          transcript: 'Enter spoken line here.',
          castId: defaultHead.id,
          rigId: rigs[0]?.id ?? null,
          startFrame: safeStart,
          durationFrames: Math.min(48, scene.durationFrames - safeStart),
          trimInFrame: 0,
          gainDb: 0,
        } satisfies DialogueClip;
      } else if (kind === 'sfx') {
        clip = {
          id,
          trackId: targetTrack.id,
          kind: 'sfx',
          label: 'New SFX Hit',
          category: 'Foley',
          note: 'Short foley accent.',
          startFrame: safeStart,
          durationFrames: 12,
          gainDb: -4,
        } satisfies SfxClip;
      } else {
        clip = {
          id,
          trackId: targetTrack.id,
          kind: 'music',
          label: 'New Music Bit',
          cueNote: 'Sparse undertone cue.',
          startFrame: safeStart,
          durationFrames: Math.min(48, scene.durationFrames - safeStart),
          fadeInFrames: 8,
          fadeOutFrames: 16,
          gainDb: -10,
        } satisfies MusicClip;
      }

      setScene((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
      setSelectedClipId(id);
      notify(`Added ${clip.label} at frame ${safeStart}.`);
    },
    [scene, playheadFrame, rigs, notify]
  );

  const handleDuplicateClip = useCallback(
    (clipId: string) => {
      const orig = scene.clips.find((c) => c.id === clipId);
      if (!orig) return;
      const id = `${orig.kind}-${Date.now().toString(36)}`;
      const copy: TimelineClip = {
        ...orig,
        id,
        label: `${orig.label} (Copy)`,
        startFrame: Math.min(
          scene.durationFrames - orig.durationFrames,
          orig.startFrame + orig.durationFrames + 6
        ),
      };
      setScene((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
      setSelectedClipId(id);
      notify(`Duplicated ${orig.label}.`);
    },
    [scene, notify]
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      setScene((prev) => ({
        ...prev,
        clips: prev.clips.filter((c) => c.id !== clipId),
      }));
      setSelectedClipId((curr) => (curr === clipId ? null : curr));
      notify('Removed event from timeline.');
    },
    [notify]
  );

  const handleToggleTrackMute = useCallback((trackId: string) => {
    setScene((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
    }));
  }, []);

  const handleToggleTrackSolo = useCallback((trackId: string) => {
    setScene((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, solo: !t.solo } : t)),
    }));
  }, []);

  const importRigJson = useCallback(
    async (file: File, bindToClipId?: string) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const validation = validatePerformanceOrFaceRig(parsed);
        if (!validation.ok || !validation.faceRig) {
          notify(`Invalid rig JSON: ${validation.errors[0]}`);
          return;
        }
        const cleanLabel =
          file.name.replace(/\.kumsenye-(performance|face)\.json$|\.json$/i, '') || 'imported_rig';
        const id = `rig-imp-${Date.now().toString(36)}`;
        const entry: RigLibraryEntry = {
          id,
          label: cleanLabel,
          source: 'imported-json',
          note: validation.performanceRig
            ? `Imported combined performance (${validation.faceRig.frames.length}f @ 24 fps).`
            : validation.warnings.length > 0
              ? `Imported (${validation.warnings[0]})`
              : `Imported ${validation.faceRig.frames.length}f @ 24 fps.`,
          data: validation.faceRig,
        };
        setRigs((prev) => [entry, ...prev]);
        if (bindToClipId) {
          handleUpdateClip(bindToClipId, { rigId: id });
          notify(`Imported and bound ${cleanLabel} (${entry.data.frames.length}f).`);
        } else {
          notify(`Imported rig file ${cleanLabel} (${entry.data.frames.length}f).`);
        }
      } catch {
        notify('Could not parse JSON file.');
      }
    },
    [handleUpdateClip, notify]
  );

  const handleImportJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (
          parsed.app === 'kumsenye-face' ||
          parsed.app === 'kumsenye-performance' ||
          parsed.app === 'kumsenye-mocap'
        ) {
          await importRigJson(file);
          return;
        }
        if (parsed.app === 'kumsenye-behavior-library') {
          const bundle = parsed as unknown as BehaviorLibraryExportFile;
          const imported: RigLibraryEntry[] = [];
          for (const d of bundle.dances ?? []) {
            const rigFile = d.rig;
            if (!rigFile || !Array.isArray(rigFile.frames)) continue;
            imported.push({
              id: `rig-lib-${d.id}`,
              label: d.name,
              source: 'dance-brain',
              note: `Behavior Brain (${d.category ?? 'dance'}, ${d.framing}, ${rigFile.frames.length}f @ 24 fps${d.bestScore !== null ? `, ${d.bestScore.toFixed(3)} SW` : ''})`,
              data: {
                app: 'kumsenye-face',
                version: 1,
                fps: 24,
                frames: rigFile.frames.map(() => ({ jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 })),
              },
            });
          }
          for (const s of bundle.sequences ?? []) {
            if (s.flagged || !s.rig || !Array.isArray(s.rig.frames)) continue;
            imported.push({
              id: `rig-seq-${s.id}`,
              label: `Seq · ${s.name}`,
              source: 'dance-brain',
              note: `Action Sequence (${s.clipNames.length} clips, ${s.totalFrames}f @ 24 fps, ${s.pelvisTravelMeters.toFixed(2)}m travel)`,
              data: {
                app: 'kumsenye-face',
                version: 1,
                fps: 24,
                frames: s.rig.frames.map(() => ({ jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 })),
              },
            });
          }
          if (imported.length === 0) {
            notify('Library bundle contained no clean rigs to import.');
            return;
          }
          setRigs((prev) => {
            const existingIds = new Set(prev.map((r) => r.id));
            const fresh = imported.filter((r) => !existingIds.has(r.id));
            return [...fresh, ...prev];
          });
          notify(`Imported ${imported.length} rig(s) from Behavior Brain library into Timeline Room.`);
          return;
        }
        if (parsed.app === 'kumsenye-project') {
          const proj = parsed as unknown as KumsenyeProjectFile;
          const loadedRigs: RigLibraryEntry[] = (proj.rigs ?? []).map((r) => ({
            id: r.id,
            label: r.label,
            source: r.source ?? 'imported-json',
            note: `Loaded from ${file.name}`,
            data: r.data,
          }));
          const loadedClips: TimelineClip[] = [
            ...(proj.events?.dialogue ?? []).map((d) => ({
              id: d.id,
              trackId: d.trackId,
              kind: 'dialogue' as const,
              label: d.label,
              transcript: d.transcript,
              castId: d.castId,
              rigId: d.rigId,
              startFrame: d.startFrame,
              durationFrames: d.durationFrames,
              trimInFrame: d.trimInFrame,
              gainDb: d.gainDb,
              audioFileName: d.audioFileName ?? undefined,
            })),
            ...(proj.events?.sfx ?? []).map((s) => ({
              id: s.id,
              trackId: s.trackId,
              kind: 'sfx' as const,
              label: s.label,
              category: s.category,
              note: s.note,
              startFrame: s.startFrame,
              durationFrames: s.durationFrames,
              gainDb: s.gainDb,
              audioFileName: s.audioFileName ?? undefined,
            })),
            ...(proj.events?.music ?? []).map((m) => ({
              id: m.id,
              trackId: m.trackId,
              kind: 'music' as const,
              label: m.label,
              cueNote: m.cueNote,
              startFrame: m.startFrame,
              durationFrames: m.durationFrames,
              fadeInFrames: m.fadeInFrames,
              fadeOutFrames: m.fadeOutFrames,
              gainDb: m.gainDb,
              audioFileName: m.audioFileName ?? undefined,
            })),
          ];
          setScene({
            id: proj.scene.id,
            title: proj.scene.title,
            description: proj.scene.description,
            durationFrames: proj.scene.durationFrames,
            inFrame: proj.scene.inFrame,
            outFrame: proj.scene.outFrame,
            fps: 24,
            driverGain: 2.0,
            tracks: proj.tracks,
            clips: loadedClips,
          });
          if (loadedRigs.length > 0) setRigs(loadedRigs);
          setSelectedClipId(loadedClips[0]?.id ?? null);
          setPlayheadFrame(0);
          notify(`Loaded project “${proj.scene.title}”.`);
          return;
        }
        if (parsed.app === 'kumsenye-brain') {
          const check = validateBrainFile(parsed);
          if (!check.ok) {
            notify(check.error);
            return;
          }
          const counts = await restoreBrainFile(check.brain, file.name);
          notify(
            `Restored brain "${check.brain.brainLabel}" — ${counts.trustedSeconds.toFixed(1)}s trusted (${counts.trustedClips} clips, ${counts.quarantinedCount} quarantined, DarkoNet ${counts.darkoNetVersion}).`
          );
          return;
        }
        if (parsed.app === 'kumsenye-moves') {
          const res = await importMovesSeedFile(parsed, file.name);
          if (!res.ok) {
            notify(res.error);
            return;
          }
          const shelves = Object.entries(res.shelfBreakdown)
            .map(([k, v]) => `${k} ${v.toFixed(0)}s`)
            .join(' · ');
          const failNote =
            res.failed.length > 0
              ? ` · ${res.failed.length} failed (${res.failed.map((f) => `${f.id}: ${f.reason}`).join('; ')})`
              : '';
          notify(
            `Seeded ${res.addedCount} move(s) (+${res.addedSeconds.toFixed(1)}s)${shelves ? ` — ${shelves}` : ''}${res.skippedDuplicateCount > 0 ? ` (${res.skippedDuplicateCount} duplicate skipped)` : ''}${failNote}.`
          );
          return;
        }
        notify('Unrecognized JSON schema. Expected kumsenye-brain, kumsenye-moves, kumsenye-project, kumsenye-behavior-library, kumsenye-mocap, kumsenye-performance, or kumsenye-face.');
      } catch {
        notify('Could not read JSON file.');
      }
    },
    [importRigJson, notify]
  );

  const handleExportProject = useCallback(() => {
    const payload = buildKumsenyeProjectJson(scene, rigs, SEED_CAST);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = scene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
    a.href = url;
    a.download = `${slug}.kumsenye-project.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${slug}.kumsenye-project.json`);
  }, [scene, rigs, notify]);

  const selectedClip = scene.clips.find((c) => c.id === selectedClipId) ?? null;
  const selectedDialogue = selectedClip?.kind === 'dialogue' ? selectedClip : null;

  const navItems: { key: WorkspaceTab; label: string }[] = [
    { key: 'action', label: 'Action Builder' },
    { key: 'mocap', label: 'Mocap' },
    { key: 'brain', label: 'Behavior Brain' },
    { key: 'viewer', label: 'Viewer' },
    { key: 'brain-panel', label: 'Brain' },
    { key: 'oral', label: 'Oral' },
    { key: 'timeline', label: 'Timeline' },
    { key: 'heads', label: 'Heads' },
  ];

  if (tab === 'home') {
    return (
      <>
        <CenterStageHome
          cast={SEED_CAST}
          faceRigs={rigs}
          sharedVsplats={sharedVsplats}
          sharedIdle={sharedIdle}
          onIngestStageFiles={handleIngestStageFiles}
          onOpenRoom={setTab}
          onNotify={notify}
        />
        {toast && (
          <div
            role="status"
            className="fixed bottom-16 right-5 z-50 rounded-md border border-white/15 bg-[#1e2026] px-4 py-2.5 text-xs font-medium text-[#eceef0] shadow-lg"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#111214] text-[#eceef0] flex flex-col">
      {/* Clean 3-Zone Top Bar (specialist rooms) */}
      <header className="sticky top-0 z-30 border-b border-white/6 bg-[#111214]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-8 px-6 py-4">
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setTab('home')}
              className="font-display text-lg font-semibold tracking-tight text-[#eceef0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kumsenye
            </button>
            <button
              type="button"
              onClick={() => setTab('home')}
              className="text-xs font-medium text-[#8d94a0] hover:text-[#eceef0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ← Stage
            </button>
          </div>

          <nav className="flex items-center gap-7">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer border-b ${
                  tab === item.key
                    ? 'border-[#e09f3e] text-[#eceef0]'
                    : 'border-transparent text-[#707784] hover:text-[#eceef0]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBlueprintsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-[#e09f3e]" />
              Blueprints
            </button>
            <a
              href="/cast-loader.html"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
            >
              Load Cast
            </a>
            <button
              type="button"
              onClick={handleExportProject}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export Project
            </button>
          </div>
        </div>
      </header>

      {/* Main Open Workspace */}
      <main
        className={
          tab === 'action' || tab === 'mocap' || tab === 'oral' || tab === 'brain' || tab === 'brain-panel' || tab === 'viewer'
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-[1380px] flex-1 px-6 py-6'
        }
      >
        {tab === 'timeline' && (
          <TimelineRoom
            scene={scene}
            cast={SEED_CAST}
            rigs={rigs}
            playheadFrame={playheadFrame}
            isPlaying={isPlaying}
            loopEnabled={loopEnabled}
            audioMuted={audioMuted}
            selectedClipId={selectedClipId}
            onSetPlayhead={setPlayheadFrame}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onToggleLoop={() => setLoopEnabled((l) => !l)}
            onToggleMute={() => setAudioMuted((m) => !m)}
            onSelectClip={setSelectedClipId}
            onUpdateClip={handleUpdateClip}
            onUpdateScene={handleUpdateScene}
            onAddClip={handleAddClip}
            onDuplicateClip={handleDuplicateClip}
            onDeleteClip={handleDeleteClip}
            onToggleTrackMute={handleToggleTrackMute}
            onToggleTrackSolo={handleToggleTrackSolo}
            onImportJsonFile={handleImportJsonFile}
            onUploadRigForClip={(clipId, file) => importRigJson(file, clipId)}
            onJumpToHead={(castId) => {
              setFocusedHeadId(castId);
              setTab('heads');
            }}
            landmarkOverrides={landmarkOverrides}
            onUpdateLandmarks={handleUpdateLandmarks}
          />
        )}

        {tab === 'mocap' && (
          <MocapStudio
            cast={SEED_CAST}
            selectedDialogueLabel={selectedDialogue?.label ?? null}
            landmarkOverrides={landmarkOverrides}
            onUpdateLandmarks={handleUpdateLandmarks}
            sharedVsplatFiles={sharedVsplats}
            sharedIdleFile={sharedIdle}
            onIngestStageFiles={handleIngestStageFiles}
            onSaveRigToLibrary={(entry, bindToSelected, audio) => {
              setRigs((prev) => [entry, ...prev]);
              if (bindToSelected && selectedDialogue) {
                handleUpdateClip(selectedDialogue.id, {
                  rigId: entry.id,
                  durationFrames: Math.min(
                    scene.durationFrames - selectedDialogue.startFrame,
                    Math.max(12, entry.data.frames.length)
                  ),
                  trimInFrame: 0,
                  ...(audio ? { audioFileName: audio.name, audioObjectUrl: audio.url } : {}),
                });
                notify(`Saved ${entry.label} (${entry.data.frames.length}f) and bound to “${selectedDialogue.label}”.`);
                setPlayheadFrame(selectedDialogue.startFrame);
                setTab('timeline');
              } else {
                notify(`Saved ${entry.label} (${entry.data.frames.length}f) to Rig Studio.`);
              }
            }}
          />
        )}

        {tab === 'brain' && (
          <DanceBrain
            cast={SEED_CAST}
            vsplatFiles={sharedVsplats}
            idleFile={sharedIdle}
            onIngestStageFiles={handleIngestStageFiles}
            onSendDanceToTimeline={handleSendDanceToTimeline}
            onNotify={notify}
            initialJump={brainJump}
          />
        )}

        {tab === 'action' && (
          <ActionSequenceBuilder
            cast={SEED_CAST}
            sharedVsplats={sharedVsplats}
            sharedIdle={sharedIdle}
            onIngestStageFiles={handleIngestStageFiles}
            onOpenInViewer={(seqId) => {
              setViewerActionSeqId(seqId);
              setTab('viewer');
            }}
            onNotify={notify}
          />
        )}

        {tab === 'viewer' && (
          <BehaviorViewer
            cast={SEED_CAST}
            sharedVsplats={sharedVsplats}
            sharedIdle={sharedIdle}
            onIngestStageFiles={handleIngestStageFiles}
            onOpenRoom={setTab}
            initialActionSequenceId={viewerActionSeqId}
          />
        )}

        {tab === 'brain-panel' && (
          <BrainPanel
            onJumpToFrameLab={(entryId, frameIndex) => {
              setBrainJump({ entryId, frameIndex, nonce: Date.now() });
              setTab('brain');
            }}
            onQueueAutoPick={(candidates) => {
              notify(`Queued ${candidates.length} licensed auto-pick window(s) for Seed review.`);
            }}
            onNotify={notify}
          />
        )}

        {tab === 'oral' && <OralStudio onNotify={notify} />}

        {tab === 'heads' && (
          <HeadsLibrary
            cast={SEED_CAST}
            focusedHeadId={focusedHeadId}
            selectedDialogueLabel={selectedDialogue?.label ?? null}
            onFocusHead={setFocusedHeadId}
            onAssignToSelectedDialogue={(castId) => {
              if (selectedDialogue) {
                handleUpdateClip(selectedDialogue.id, { castId });
                const head = SEED_CAST.find((h) => h.id === castId);
                notify(`Assigned ${head?.name ?? castId} to “${selectedDialogue.label}”.`);
                setTab('timeline');
              } else {
                const targetTrack = scene.tracks.find((t) => t.kind === 'dialogue') ?? scene.tracks[0];
                const id = `dialogue-${Date.now().toString(36)}`;
                const head = SEED_CAST.find((h) => h.id === castId);
                const newClip: DialogueClip = {
                  id,
                  trackId: targetTrack.id,
                  kind: 'dialogue',
                  label: `${head?.name ?? 'Cast'} — New Line`,
                  transcript: 'Enter spoken line here.',
                  castId,
                  rigId: rigs[0]?.id ?? null,
                  startFrame: playheadFrame,
                  durationFrames: Math.min(48, scene.durationFrames - playheadFrame),
                  trimInFrame: 0,
                  gainDb: 0,
                };
                setScene((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
                setSelectedClipId(id);
                notify(`Created line for ${head?.name ?? castId}.`);
                setTab('timeline');
              }
            }}
          />
        )}
      </main>

      {/* Collapsible Blueprints Drawer (Amendment 19) */}
      <BlueprintsDrawer open={blueprintsOpen} onClose={() => setBlueprintsOpen(false)} />

      {/* Non-intrusive toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-md border border-white/15 bg-[#1e2026] px-4 py-2.5 text-xs font-medium text-[#eceef0] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
