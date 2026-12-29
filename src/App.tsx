import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Layers } from 'lucide-react';
import { AssetGalleryRoom } from './components/AssetGalleryRoom';
import { BlueprintsDrawer } from './components/BlueprintsDrawer';
import { FaceControlRoom } from './components/FaceControlRoom';
import { HeadsLibrary } from './components/HeadsLibrary';
import { MocapStudio } from './components/MocapStudio';
import { OralStudio } from './components/OralStudio';
import { RiggingRoom } from './components/RiggingRoom';
import { StageRoom } from './components/StageRoom';
import { TimelineRoom } from './components/TimelineRoom';
import { SEED_CAST, SEED_RIGS, SEED_SCENE } from './data/seedProject';
import { playUploadedAudioUrl, triggerCueAtPlayhead } from './lib/audioEngine';
import { validatePerformanceOrFaceRig } from './lib/driver';
import {
  deleteUploadedModel,
  exportProjectZip,
  importProjectZip,
  ingestUploadedFiles,
  listUploadedModels,
  updateUploadedModelMeta,
} from './lib/projectModelStore';
import {
  loadAllStageAssets,
  saveStageIdle,
  saveStageVSplat,
  type BinaryAsset,
} from './lib/stageAssetStore';
import type {
  DialogueClip,
  HeadLandmarks,
  KumsenyeProjectFile,
  MusicClip,
  RigLibraryEntry,
  SfxClip,
  StageCameraShot,
  StudioLightingPreset,
  StudioSetId,
  TimelineClip,
  TimelineScene,
  TrackKind,
  UploadedModelRecord,
  WorkspaceTab,
} from './types/kumsenye';

const STORAGE_KEY = 'kumsenye-studio-v4';

const DEFAULT_SHOTS: StageCameraShot[] = [
  {
    id: 'shot-01',
    name: 'SH01 · Terrarium Establishing',
    framing: 'Wide',
    startFrame: 0,
    durationFrames: 96,
    position: [8.8, 3.8, 9.6],
    target: [0, 1.4, -0.4],
    fov: 40,
    lighting: 'THE ROOM',
    setId: 'terrarium-dome',
  },
  {
    id: 'shot-02',
    name: 'SH02 · Dome Corridor Approach',
    framing: 'Medium Wide',
    startFrame: 96,
    durationFrames: 96,
    position: [4.2, 2.1, 4.9],
    target: [0.6, 1.5, -1.8],
    fov: 38,
    lighting: 'THE ROOM',
    setId: 'terrarium-dome',
  },
  {
    id: 'shot-03',
    name: "SH03 · Koala's Service Counter",
    framing: 'Medium Two-Shot',
    startFrame: 192,
    durationFrames: 96,
    position: [3.2, 1.85, 5.2],
    target: [-0.4, 1.35, -1.2],
    fov: 42,
    lighting: 'THE SIGNAL',
    setId: 'koalas',
  },
  {
    id: 'shot-04',
    name: 'SH04 · Transit Tunnel Drift',
    framing: 'Low Wide',
    startFrame: 288,
    durationFrames: 96,
    position: [1.6, 1.5, 7.6],
    target: [0, 1.4, -6.0],
    fov: 46,
    lighting: 'THE COLD',
    setId: 'tunnel',
  },
  {
    id: 'shot-05',
    name: 'SH05 · City Street Exterior',
    framing: 'Wide',
    startFrame: 384,
    durationFrames: 96,
    position: [9.2, 3.4, 8.8],
    target: [0, 1.4, -1.5],
    fov: 42,
    lighting: 'THE COLD',
    setId: 'city-kit',
  },
];

interface PersistedState {
  scene: TimelineScene;
  rigs: RigLibraryEntry[];
  landmarkOverrides?: Record<string, HeadLandmarks>;
  shots?: StageCameraShot[];
  activeSet?: StudioSetId;
  activeLighting?: StudioLightingPreset;
}

function loadInitialState(): PersistedState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem('kumsenye-studio-v3') ??
      localStorage.getItem('kumsenye-studio-v2');
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (
        parsed &&
        parsed.scene &&
        Array.isArray(parsed.scene.clips) &&
        Array.isArray(parsed.scene.tracks) &&
        Array.isArray(parsed.rigs)
      ) {
        return {
          scene: parsed.scene,
          rigs: parsed.rigs,
          landmarkOverrides: parsed.landmarkOverrides ?? {},
          shots: Array.isArray(parsed.shots) && parsed.shots.length > 0 ? parsed.shots : DEFAULT_SHOTS,
          activeSet: parsed.activeSet ?? 'terrarium-dome',
          activeLighting: parsed.activeLighting ?? 'THE ROOM',
        };
      }
    }
  } catch {
    // Fallback to clean starter scene
  }
  return {
    scene: SEED_SCENE,
    rigs: SEED_RIGS,
    landmarkOverrides: {},
    shots: DEFAULT_SHOTS,
    activeSet: 'terrarium-dome',
    activeLighting: 'THE ROOM',
  };
}

export default function App() {
  const initial = loadInitialState();
  // Default landing room is Gallery (3D preview default, empty until user uploads)
  const [tab, setTab] = useState<WorkspaceTab>('gallery');
  const [scene, setScene] = useState<TimelineScene>(initial.scene);
  const [rigs, setRigs] = useState<RigLibraryEntry[]>(initial.rigs);
  const [landmarkOverrides, setLandmarkOverrides] = useState<Record<string, HeadLandmarks>>(
    initial.landmarkOverrides ?? {}
  );
  const [shots, setShots] = useState<StageCameraShot[]>(initial.shots ?? DEFAULT_SHOTS);
  const [activeShotId, setActiveShotId] = useState<string | null>(
    (initial.shots ?? DEFAULT_SHOTS)[0]?.id ?? null
  );
  const [activeSet, setActiveSet] = useState<StudioSetId>(initial.activeSet ?? 'terrarium-dome');
  const [activeLighting, setActiveLighting] = useState<StudioLightingPreset>(
    initial.activeLighting ?? 'THE ROOM'
  );

  // Permanently persisted user uploads (metadata + thumbnails loaded lazily; GLB loaded only on tap)
  const [uploads, setUploads] = useState<UploadedModelRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [activeUploadId, setActiveUploadId] = useState<string | null>(null);
  const [riggingUploadId, setRiggingUploadId] = useState<string | null>(null);
  const [faceUploadId, setFaceUploadId] = useState<string | null>(null);
  const [stageCastUploadId, setStageCastUploadId] = useState<string | null>(null);

  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    initial.scene.clips[0]?.id ?? null
  );
  const [focusedHeadId, setFocusedHeadId] = useState<string | null>(null);
  const [playheadFrame, setPlayheadFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [audioMuted, setAudioMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharedVsplats, setSharedVsplats] = useState<Record<string, BinaryAsset>>({});
  const [sharedIdle, setSharedIdle] = useState<BinaryAsset | null>(null);
  const [blueprintsOpen, setBlueprintsOpen] = useState(false);

  const lastTriggeredFrameRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  // Load ONLY lightweight upload metadata + thumbnails on boot (never downloads GLBs!)
  useEffect(() => {
    let alive = true;
    listUploadedModels().then((list) => {
      if (alive) setUploads(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Load any previously uploaded stage binaries from IndexedDB (NO auto-probe for stock files)
  useEffect(() => {
    let alive = true;
    loadAllStageAssets().then(({ vsplats, idle }) => {
      if (!alive) return;
      if (Object.keys(vsplats).length > 0) setSharedVsplats(vsplats);
      if (idle) setSharedIdle(idle);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Persist scene, rigs, landmarks, shots, set, lighting locally
  useEffect(() => {
    try {
      const sanitizedScene: TimelineScene = {
        ...scene,
        clips: scene.clips.map(({ audioObjectUrl: _drop, ...rest }) => rest as TimelineClip),
      };
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          scene: sanitizedScene,
          rigs,
          landmarkOverrides,
          shots,
          activeSet,
          activeLighting,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [scene, rigs, landmarkOverrides, shots, activeSet, activeLighting]);

  const handleUploadFiles = useCallback(
    async (files: File[]): Promise<UploadedModelRecord[]> => {
      if (files.length === 0) return [];
      setUploading(true);
      try {
        const { added, skipped } = await ingestUploadedFiles(files);
        if (added.length > 0) {
          setUploads((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const a of added) byId.set(a.id, a);
            return Array.from(byId.values()).sort((x, y) =>
              (y.uploadedAt || '').localeCompare(x.uploadedAt || '')
            );
          });
          notify(
            `Saved ${added.length} model${added.length === 1 ? '' : 's'} permanently${
              skipped.length > 0 ? ` (${skipped.length} skipped)` : ''
            }.`
          );
        } else if (skipped.length > 0) {
          notify(`Skipped: ${skipped[0]}`);
        }
        return added;
      } catch (err) {
        notify(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
        return [];
      } finally {
        setUploading(false);
      }
    },
    [notify]
  );

  const handleUpdateUploadMeta = useCallback(
    async (id: string, patch: Partial<UploadedModelRecord>) => {
      setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
      await updateUploadedModelMeta(id, patch);
    },
    []
  );

  const handleDeleteUpload = useCallback(
    async (id: string) => {
      await deleteUploadedModel(id);
      setUploads((prev) => prev.filter((u) => u.id !== id));
      if (activeUploadId === id) setActiveUploadId(null);
      if (riggingUploadId === id) setRiggingUploadId(null);
      if (faceUploadId === id) setFaceUploadId(null);
      if (stageCastUploadId === id) setStageCastUploadId(null);
      notify('Deleted model from project storage.');
    },
    [activeUploadId, faceUploadId, notify, riggingUploadId, stageCastUploadId]
  );

  const handleExportProjectZip = useCallback(async () => {
    try {
      notify('Packaging project ZIP...');
      const sanitizedScene: TimelineScene = {
        ...scene,
        clips: scene.clips.map(({ audioObjectUrl: _drop, ...rest }) => rest as TimelineClip),
      };
      const { fileName, modelCount } = await exportProjectZip(uploads, {
        scene: sanitizedScene,
        rigs,
        shots,
        activeSet,
        activeLighting,
        landmarkOverrides,
      });
      notify(`Exported ${fileName} (${modelCount} model${modelCount === 1 ? '' : 's'}).`);
    } catch (err) {
      notify(`ZIP export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [activeLighting, activeSet, landmarkOverrides, notify, rigs, scene, shots, uploads]);

  const handleImportProjectZip = useCallback(
    async (file: File) => {
      setUploading(true);
      try {
        const { modelsRestored, state } = await importProjectZip(file);
        if (modelsRestored.length > 0) {
          setUploads((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const m of modelsRestored) byId.set(m.id, m);
            return Array.from(byId.values()).sort((x, y) =>
              (y.uploadedAt || '').localeCompare(x.uploadedAt || '')
            );
          });
        }
        if (state) {
          if (state.scene) setScene(state.scene);
          if (Array.isArray(state.rigs)) setRigs(state.rigs);
          if (Array.isArray(state.shots) && state.shots.length > 0) setShots(state.shots);
          if (state.activeSet) setActiveSet(state.activeSet);
          if (state.activeLighting) setActiveLighting(state.activeLighting);
          if (state.landmarkOverrides) {
            setLandmarkOverrides(state.landmarkOverrides as Record<string, HeadLandmarks>);
          }
        }
        notify(
          `Restored ${modelsRestored.length} model${modelsRestored.length === 1 ? '' : 's'} from ${file.name}.`
        );
      } catch (err) {
        notify(`ZIP import failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setUploading(false);
      }
    },
    [notify]
  );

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
            })?.id ?? null;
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
      if (nextIdle) setSharedIdle(nextIdle);
      if (names.length > 0) notify(`Saved stage assets: ${names.join(', ')}`);
    },
    [notify]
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

  const handleSelectShot = useCallback(
    (shotId: string) => {
      setActiveShotId(shotId);
      const found = shots.find((s) => s.id === shotId);
      if (found) {
        setActiveSet(found.setId);
        setActiveLighting(found.lighting);
        setPlayheadFrame(found.startFrame);
      }
    },
    [shots]
  );

  const handleAddShot = useCallback(
    (shot: StageCameraShot) => {
      setShots((prev) => [...prev, shot]);
      setActiveShotId(shot.id);
      notify(`Saved shot "${shot.name}".`);
    },
    [notify]
  );

  const handleDeleteShot = useCallback(
    (shotId: string) => {
      setShots((prev) => prev.filter((s) => s.id !== shotId));
      setActiveShotId((curr) => (curr === shotId ? null : curr));
      notify('Deleted shot.');
    },
    [notify]
  );

  // Audio cue firing during Timeline playback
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
            if (loopEnabled) next = 0;
            else {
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

  // Global keyboard shortcuts (Timeline only)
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
      if (tab !== 'timeline') return;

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
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId) {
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
      const safeStart = Math.max(0, Math.min(scene.durationFrames - 24, startFrame ?? playheadFrame));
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
      setScene((prev) => ({ ...prev, clips: prev.clips.filter((c) => c.id !== clipId) }));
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
          note: `Imported ${validation.faceRig.frames.length}f @ ${validation.faceRig.fps} fps.`,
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
      if (/\.zip$/i.test(file.name)) {
        await handleImportProjectZip(file);
        return;
      }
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
        notify('Expected .zip project archive, kumsenye-project, kumsenye-performance, or kumsenye-face JSON.');
      } catch {
        notify('Could not read file.');
      }
    },
    [handleImportProjectZip, importRigJson, notify]
  );

  const selectedClip = scene.clips.find((c) => c.id === selectedClipId) ?? null;
  const selectedDialogue = selectedClip?.kind === 'dialogue' ? selectedClip : null;

  const navRooms: { key: WorkspaceTab; label: string }[] = [
    { key: 'gallery', label: 'Gallery' },
    { key: 'rigging', label: 'Rigging' },
    { key: 'face', label: 'Face Control' },
    { key: 'mocap', label: 'Mocap' },
    { key: 'stage', label: 'Stage' },
    { key: 'timeline', label: 'Timeline' },
    { key: 'oral', label: 'Oral' },
    { key: 'heads', label: 'Heads' },
  ];

  const isFullBleed =
    tab === 'gallery' ||
    tab === 'rigging' ||
    tab === 'face' ||
    tab === 'mocap' ||
    tab === 'stage' ||
    tab === 'oral';

  return (
    <div className="min-h-screen bg-[#11100f] text-[#ece9e2] flex flex-col">
      {/* Clean 3-Zone Single-Line Top Bar — 8 Studio Rooms */}
      <header className="sticky top-0 z-30 h-[52px] border-b border-white/8 bg-[#11100f] shrink-0">
        <div className="mx-auto flex h-full max-w-[1680px] items-center justify-between gap-4 px-5">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => setTab('gallery')}
            className="font-display text-base font-semibold tracking-tight text-[#ece9e2] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#f2d08e] transition-colors"
          >
            Kumsenye
          </button>

          {/* Zone 2: All 8 Studio Rooms */}
          <nav className="flex items-center gap-4 overflow-x-auto" aria-label="Studio rooms">
            {navRooms.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`text-[12.5px] font-medium whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer border-b-2 ${
                  tab === item.key
                    ? 'border-[#e09f3e] text-[#f4ede0]'
                    : 'border-transparent text-[#857f75] hover:text-[#ece9e2]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Specs + Export Project ZIP */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setBlueprintsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#857f75] hover:text-[#ece9e2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Engineering Blueprints"
            >
              <Layers className="h-3.5 w-3.5 text-[#e09f3e]" />
              Specs
            </button>
            <button
              type="button"
              onClick={() => void handleExportProjectZip()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#e09f3e]/40 bg-[#e09f3e]/12 px-3 py-1.5 text-xs font-medium text-[#f4d08c] hover:bg-[#e09f3e]/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Export project + all uploaded models as ZIP"
            >
              <Download className="h-3.5 w-3.5" />
              Export ZIP
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        className={
          isFullBleed
            ? 'w-full flex-1 flex flex-col min-h-0'
            : 'mx-auto w-full max-w-[1380px] flex-1 px-6 py-6'
        }
      >
        {tab === 'gallery' && (
          <AssetGalleryRoom
            uploads={uploads}
            uploading={uploading}
            onUploadFiles={handleUploadFiles}
            onUpdateUploadMeta={handleUpdateUploadMeta}
            onDeleteUpload={handleDeleteUpload}
            onExportProjectZip={() => void handleExportProjectZip()}
            onImportProjectZip={(f) => void handleImportProjectZip(f)}
            onOpenInRigging={(rec) => {
              setActiveUploadId(rec.id);
              setRiggingUploadId(rec.id);
              setTab('rigging');
            }}
            onOpenInFaceControl={(rec) => {
              setActiveUploadId(rec.id);
              setFaceUploadId(rec.id);
              setTab('face');
            }}
            onOpenInMocap={(rec) => {
              setActiveUploadId(rec.id);
              setTab('mocap');
            }}
            onPlaceOnStage={(rec) => {
              setActiveUploadId(rec.id);
              setStageCastUploadId(rec.id);
              setTab('stage');
            }}
            onNotify={notify}
          />
        )}

        {tab === 'rigging' && (
          <RiggingRoom
            uploads={uploads}
            initialUploadId={riggingUploadId}
            onUploadFiles={handleUploadFiles}
            onNotify={notify}
          />
        )}

        {tab === 'face' && (
          <FaceControlRoom
            uploads={uploads}
            initialUploadId={faceUploadId}
            onUploadFiles={handleUploadFiles}
            onUpdateUploadMeta={handleUpdateUploadMeta}
            onNotify={notify}
          />
        )}

        {tab === 'stage' && (
          <StageRoom
            activeSet={activeSet}
            activeLighting={activeLighting}
            shots={shots}
            activeShotId={activeShotId}
            uploads={uploads}
            initialCastUploadId={stageCastUploadId}
            onChangeSet={setActiveSet}
            onChangeLighting={setActiveLighting}
            onSelectShot={handleSelectShot}
            onAddShot={handleAddShot}
            onDeleteShot={handleDeleteShot}
            onNotify={notify}
          />
        )}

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
            shots={shots}
            onSelectShot={handleSelectShot}
            onNotify={notify}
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
            uploads={uploads}
            activeUploadId={activeUploadId}
            onSelectUpload={(id) => {
              setActiveUploadId(id);
              if (id) {
                setRiggingUploadId(id);
                setFaceUploadId(id);
              }
            }}
            onUploadFiles={handleUploadFiles}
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
                notify(`Saved ${entry.label} (${entry.data.frames.length}f) to Rig Library.`);
              }
            }}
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

      <BlueprintsDrawer open={blueprintsOpen} onClose={() => setBlueprintsOpen(false)} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-md border border-white/15 bg-[#1b1917] px-4 py-2.5 text-xs font-medium text-[#ece9e2] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
