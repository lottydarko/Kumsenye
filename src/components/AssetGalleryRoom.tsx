import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  FolderArchive,
  Pause,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { autoRigFaceIfNeeded } from '../lib/autoFaceRigger';
import {
  applyFaceExpressionToModel,
  captureCanvasThumbnail,
  FACE_ACTING_PRESETS,
  ZERO_FACE_EXPR,
} from '../lib/faceExpressionEngine';
import {
  downloadUploadedModel,
  getStoredModelBinary,
} from '../lib/projectModelStore';
import {
  applyLightingPresetImmediate,
  createContactShadowDisc,
  createStudioLightRig,
  createStudioRenderer,
  formatBytes,
  LIGHTING_PRESETS,
  loadStudioModel,
  type LoadedModelInfo,
  type StudioLightRig,
} from '../lib/studioSceneHelpers';
import type {
  FaceExpressionState,
  StudioAssetCategory,
  StudioLightingPreset,
  UploadedModelRecord,
} from '../types/kumsenye';

interface AssetGalleryRoomProps {
  uploads: UploadedModelRecord[];
  uploading: boolean;
  onUploadFiles: (files: File[]) => Promise<UploadedModelRecord[]>;
  onUpdateUploadMeta: (id: string, patch: Partial<UploadedModelRecord>) => Promise<void>;
  onDeleteUpload: (id: string) => Promise<void>;
  onExportProjectZip: () => void;
  onImportProjectZip: (file: File) => void;
  onOpenInRigging: (record: UploadedModelRecord) => void;
  onOpenInFaceControl: (record: UploadedModelRecord) => void;
  onOpenInMocap: (record: UploadedModelRecord) => void;
  onPlaceOnStage: (record: UploadedModelRecord) => void;
  onNotify: (msg: string) => void;
}

interface SlotHandle {
  info: LoadedModelInfo;
  restQuats: Map<string, THREE.Quaternion>;
  mixer: THREE.AnimationMixer | null;
}

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m?.dispose());
    }
  });
}

function snapshotRestQuats(bones: THREE.Bone[]): Map<string, THREE.Quaternion> {
  const m = new Map<string, THREE.Quaternion>();
  for (const b of bones) m.set(b.uuid, b.quaternion.clone());
  return m;
}

export function AssetGalleryRoom({
  uploads,
  uploading,
  onUploadFiles,
  onUpdateUploadMeta,
  onDeleteUpload,
  onExportProjectZip,
  onImportProjectZip,
  onOpenInRigging,
  onOpenInFaceControl,
  onOpenInMocap,
  onPlaceOnStage,
  onNotify,
}: AssetGalleryRoomProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | StudioAssetCategory>('all');
  const [search, setSearch] = useState('');
  // Lazy load: NEVER auto-fetch a GLB until user taps it
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [lighting, setLighting] = useState<StudioLightingPreset>('THE ROOM');
  const [wireframe, setWireframe] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);

  // Expression & animation state preserved across instant model switching
  const [exprPresetId, setExprPresetId] = useState('neutral');
  const [expr, setExpr] = useState<FaceExpressionState>(ZERO_FACE_EXPR);
  const [animPlaying, setAnimPlaying] = useState(true);
  const [animSpeed, setAnimSpeed] = useState(1);
  const [activeClipIdx, setActiveClipIdx] = useState(0);

  const [loadingPrimary, setLoadingPrimary] = useState(false);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [primaryInfo, setPrimaryInfo] = useState<{
    meshes: number;
    tris: number;
    bones: number;
    morphs: number;
    heightM: number;
    clips: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipImportRef = useRef<HTMLInputElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<StudioLightRig | null>(null);
  const primarySlotRef = useRef<SlotHandle | null>(null);
  const compareSlotRef = useRef<SlotHandle | null>(null);
  const primaryShadowRef = useRef<THREE.Mesh | null>(null);
  const compareShadowRef = useRef<THREE.Mesh | null>(null);

  const animPlayingRef = useRef(animPlaying);
  const animSpeedRef = useRef(animSpeed);
  const exprRef = useRef(expr);
  const compareModeRef = useRef(compareMode);
  const requestRenderRef = useRef<() => void>(() => {});

  animPlayingRef.current = animPlaying;
  animSpeedRef.current = animSpeed;
  exprRef.current = expr;
  compareModeRef.current = compareMode;

  const filteredUploads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uploads.filter((u) => {
      if (categoryFilter !== 'all' && u.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.originalFileName.toLowerCase().includes(q) ||
        u.format.toLowerCase().includes(q) ||
        u.category.toLowerCase().includes(q)
      );
    });
  }, [uploads, categoryFilter, search]);

  const selectedRecord = useMemo(
    () => uploads.find((u) => u.id === selectedId) ?? null,
    [uploads, selectedId]
  );

  const compareRecord = useMemo(
    () => uploads.find((u) => u.id === compareId) ?? null,
    [uploads, compareId]
  );

  // Initialize isolated WebGL viewport once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container, { clearColor: 0x13100d });
    const { renderer, scene, isSoftwareGl } = bundle;
    rendererRef.current = renderer;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      120
    );
    camera.position.set(2.6, 1.8, 3.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = false;
    controls.minDistance = 0.5;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    const lights = createStudioLightRig(scene, 7);
    lightsRef.current = lights;
    applyLightingPresetImmediate(scene, renderer, lights, 'THE ROOM');

    const grid = new THREE.GridHelper(16, 32, 0x3b352d, 0x24201c);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.4;
    scene.add(grid);

    const shadowA = createContactShadowDisc(1.5, 0.48);
    const shadowB = createContactShadowDisc(1.5, 0.48);
    shadowB.visible = false;
    scene.add(shadowA);
    scene.add(shadowB);
    primaryShadowRef.current = shadowA;
    compareShadowRef.current = shadowB;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 75);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(clock.getDelta(), 0.05);

        const slots = [primarySlotRef.current, compareSlotRef.current];
        let anyAnimating = false;
        for (const s of slots) {
          if (!s) continue;
          if (s.mixer && animPlayingRef.current) {
            s.mixer.update(dt * animSpeedRef.current);
            anyAnimating = true;
          }
        }
        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || anyAnimating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const onLost = (ev: Event) => {
      ev.preventDefault();
      setLoadError('WebGL context lost. Resize or reopen tab to restore viewport.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      bundle.dispose();
    };
  }, []);

  // Lighting mood
  useEffect(() => {
    if (!sceneRef.current || !rendererRef.current || !lightsRef.current) return;
    applyLightingPresetImmediate(sceneRef.current, rendererRef.current, lightsRef.current, lighting);
    requestRenderRef.current();
  }, [lighting]);

  // Reposition slots cleanly for single vs side-by-side compare mode
  const layoutSlots = useCallback(() => {
    const p = primarySlotRef.current;
    const c = compareSlotRef.current;
    const sp = primaryShadowRef.current;
    const sc = compareShadowRef.current;
    if (compareModeRef.current && c) {
      if (p) p.info.root.position.x = -1.05;
      if (sp) {
        sp.position.x = -1.05;
        sp.visible = Boolean(p);
      }
      c.info.root.position.x = 1.05;
      if (sc) {
        sc.position.x = 1.05;
        sc.visible = true;
      }
    } else {
      if (p) p.info.root.position.x = 0;
      if (sp) {
        sp.position.x = 0;
        sp.visible = Boolean(p);
      }
      if (sc) sc.visible = false;
    }
    requestRenderRef.current();
  }, []);

  // Apply wireframe toggle across loaded slots
  useEffect(() => {
    for (const s of [primarySlotRef.current, compareSlotRef.current]) {
      if (!s) continue;
      s.info.root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mats = Array.isArray((child as THREE.Mesh).material)
            ? ((child as THREE.Mesh).material as THREE.Material[])
            : [(child as THREE.Mesh).material as THREE.Material];
          for (const m of mats) {
            if (m && 'wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        }
      });
    }
    requestRenderRef.current();
  }, [wireframe]);

  // Apply shared expression state instantly across BOTH loaded models!
  useEffect(() => {
    for (const s of [primarySlotRef.current, compareSlotRef.current]) {
      if (!s) continue;
      applyFaceExpressionToModel(s.info.morphMeshes, s.info.bones, s.restQuats, expr);
    }
    requestRenderRef.current();
  }, [expr]);

  // Keep animation loop awake when playing clips
  useEffect(() => {
    if (animPlaying) requestRenderRef.current();
  }, [animPlaying, activeClipIdx]);

  // Load PRIMARY uploaded model strictly on tap (lazy!)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    setLoadError(null);

    if (primarySlotRef.current) {
      primarySlotRef.current.mixer?.stopAllAction();
      scene.remove(primarySlotRef.current.info.root);
      disposeObjectTree(primarySlotRef.current.info.root);
      primarySlotRef.current = null;
    }
    setPrimaryInfo(null);

    if (!selectedRecord) {
      layoutSlots();
      requestRenderRef.current();
      return;
    }

    setLoadingPrimary(true);
    const targetH = selectedRecord.category === 'characters' ? 1.9 : 1.45;
    getStoredModelBinary(selectedRecord.id)
      .then((bin) => {
        if (!bin) throw new Error('Model binary not found in project storage.');
        return loadStudioModel(
          {
            buffer: bin.buffer,
            extras: bin.extras,
            format: selectedRecord.format,
            hasMissingTextures: selectedRecord.hasMissingTextures && bin.extras.length === 0,
          },
          { targetHeightM: targetH }
        );
      })
      .then((info) => {
        if (cancelled) {
          disposeObjectTree(info.root);
          return;
        }
        if (selectedRecord.category === 'characters') {
          autoRigFaceIfNeeded(info);
        }
        const restQuats = snapshotRestQuats(info.bones);
        let mixer: THREE.AnimationMixer | null = null;
        if (info.animations.length > 0) {
          mixer = new THREE.AnimationMixer(info.root);
          const safeIdx = Math.min(activeClipIdx, info.animations.length - 1);
          mixer.clipAction(info.animations[safeIdx]).play();
        }
        // Preserve current expression on model switch!
        applyFaceExpressionToModel(info.morphMeshes, info.bones, restQuats, exprRef.current);

        info.root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mats = Array.isArray((child as THREE.Mesh).material)
              ? ((child as THREE.Mesh).material as THREE.Material[])
              : [(child as THREE.Mesh).material as THREE.Material];
            for (const m of mats) {
              if (m && 'wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
            }
          }
        });

        scene.add(info.root);
        primarySlotRef.current = { info, restQuats, mixer };
        layoutSlots();

        if (cameraRef.current && controlsRef.current) {
          const dist = Math.max(2.2, info.heightM * (compareModeRef.current ? 2.4 : 1.85));
          cameraRef.current.position.set(
            compareModeRef.current ? 0 : dist * 0.55,
            info.heightM * 0.78,
            dist
          );
          controlsRef.current.target.set(0, info.heightM * 0.5, 0);
          controlsRef.current.update();
        }

        const clipNames = info.animations.map((c, i) => c.name || `Clip ${i + 1}`);
        setPrimaryInfo({
          meshes: info.meshCount,
          tris: info.triangleCount,
          bones: info.bones.length,
          morphs: info.morphNames.length,
          heightM: info.heightM,
          clips: clipNames,
        });

        // Capture & permanently store lazy thumbnail once on first load!
        if (!selectedRecord.thumbnailDataUrl && rendererRef.current && cameraRef.current) {
          const thumb = captureCanvasThumbnail(rendererRef.current, scene, cameraRef.current, 280);
          void onUpdateUploadMeta(selectedRecord.id, {
            thumbnailDataUrl: thumb ?? undefined,
            boneCount: info.bones.length,
            morphCount: info.morphNames.length,
            animationNames: clipNames,
          });
        } else if (
          selectedRecord.boneCount !== info.bones.length ||
          selectedRecord.morphCount !== info.morphNames.length
        ) {
          void onUpdateUploadMeta(selectedRecord.id, {
            boneCount: info.bones.length,
            morphCount: info.morphNames.length,
            animationNames: clipNames,
          });
        }

        requestRenderRef.current();
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(`Could not load "${selectedRecord.name}": ${err instanceof Error ? err.message : String(err)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPrimary(false);
      });

    return () => {
      cancelled = true;
    };
    // Intentionally preserve activeClipIdx, expr, wireframe across swaps without re-fetching unless selectedRecord changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRecord?.id]);

  // Load COMPARE uploaded model strictly when Compare mode is enabled and selected
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    if (compareSlotRef.current) {
      compareSlotRef.current.mixer?.stopAllAction();
      scene.remove(compareSlotRef.current.info.root);
      disposeObjectTree(compareSlotRef.current.info.root);
      compareSlotRef.current = null;
    }

    if (!compareMode || !compareRecord) {
      layoutSlots();
      requestRenderRef.current();
      return;
    }

    setLoadingCompare(true);
    const targetH = compareRecord.category === 'characters' ? 1.9 : 1.45;
    getStoredModelBinary(compareRecord.id)
      .then((bin) => {
        if (!bin) throw new Error('Compare model binary missing.');
        return loadStudioModel(
          {
            buffer: bin.buffer,
            extras: bin.extras,
            format: compareRecord.format,
            hasMissingTextures: compareRecord.hasMissingTextures && bin.extras.length === 0,
          },
          { targetHeightM: targetH }
        );
      })
      .then((info) => {
        if (cancelled) {
          disposeObjectTree(info.root);
          return;
        }
        if (compareRecord.category === 'characters') {
          autoRigFaceIfNeeded(info);
        }
        const restQuats = snapshotRestQuats(info.bones);
        let mixer: THREE.AnimationMixer | null = null;
        if (info.animations.length > 0) {
          mixer = new THREE.AnimationMixer(info.root);
          mixer.clipAction(info.animations[Math.min(activeClipIdx, info.animations.length - 1)]).play();
        }
        applyFaceExpressionToModel(info.morphMeshes, info.bones, restQuats, exprRef.current);
        scene.add(info.root);
        compareSlotRef.current = { info, restQuats, mixer };
        layoutSlots();
        if (cameraRef.current && controlsRef.current) {
          cameraRef.current.position.set(0, 1.55, 4.4);
          controlsRef.current.target.set(0, 0.95, 0);
          controlsRef.current.update();
        }
        requestRenderRef.current();
      })
      .catch((err) => {
        if (!cancelled) onNotify(`Compare load failed: ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => {
        if (!cancelled) setLoadingCompare(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareMode, compareRecord?.id]);

  const handleSelectClip = (idx: number) => {
    setActiveClipIdx(idx);
    for (const s of [primarySlotRef.current, compareSlotRef.current]) {
      if (!s || !s.mixer || !s.info.animations.length) continue;
      s.mixer.stopAllAction();
      s.mixer.clipAction(s.info.animations[Math.min(idx, s.info.animations.length - 1)]).play();
    }
    setAnimPlaying(true);
    requestRenderRef.current();
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = FACE_ACTING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setExprPresetId(presetId);
    setExpr({ ...preset.expr });
  };

  const handleResetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    const h = primaryInfo?.heightM ?? 1.9;
    cameraRef.current.position.set(compareMode ? 0 : h * 1.1, h * 0.8, compareMode ? 4.4 : h * 1.9);
    controlsRef.current.target.set(0, h * 0.5, 0);
    controlsRef.current.update();
    requestRenderRef.current();
  };

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const added = await onUploadFiles(files);
    if (added.length > 0 && !selectedId) {
      setSelectedId(added[0].id);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    void handleFilesSelected(Array.from(e.dataTransfer.files));
  };

  const handleToggleCompare = () => {
    const next = !compareMode;
    setCompareMode(next);
    if (next && !compareId) {
      const alt = uploads.find((u) => u.id !== selectedId);
      if (alt) setCompareId(alt.id);
    }
  };

  return (
    <div
      className="flex h-[calc(100vh-52px)] w-full overflow-hidden bg-[#11100f]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,.fbx,.zip"
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          void handleFilesSelected(list);
          e.target.value = '';
        }}
      />
      <input
        ref={zipImportRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportProjectZip(f);
          e.target.value = '';
        }}
      />

      {/* Left Browser Rail — Lazy Thumbnails Only */}
      <aside className="flex w-80 shrink-0 flex-col border-r border-white/8 bg-[#151311]">
        <div className="space-y-3 border-b border-white/8 p-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-base font-semibold tracking-tight text-[#f0ebe3]">
              Gallery
            </h1>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-2.5 py-1.5 text-[11px] font-semibold text-[#14100d] hover:bg-[#eab259] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Saving...' : 'Upload'}
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7a736a]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded models..."
              className="w-full rounded-md border border-white/10 bg-[#100f0e] py-2 pl-8 pr-3 text-xs text-[#f0ebe3] placeholder:text-[#736d64] focus:border-[#e09f3e]/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-5 gap-1 rounded-md bg-[#100f0e] p-1">
            {(['all', 'characters', 'props', 'sets', 'city'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded px-1 py-1 text-[10px] font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#2a2520] text-[#f0ebe3]'
                    : 'text-[#8c8478] hover:text-[#ece6dc]'
                }`}
              >
                {cat === 'characters' ? 'Chars' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Lazy Thumbnail Grid */}
        <div className="flex-1 overflow-y-auto p-3">
          {uploads.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-white/12 bg-[#11100f] p-5 text-center">
              <Box className="mb-2.5 h-7 w-7 text-[#6b645a]" />
              <div className="text-xs font-medium text-[#d8d0c4]">Gallery is empty</div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#847c71]">
                Upload GLB, GLTF, FBX, or ZIP archives. Files are stored permanently in project storage and load only when tapped.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#e09f3e]/40 bg-[#e09f3e]/12 px-3 py-1.5 text-[11px] font-medium text-[#f4d08c] hover:bg-[#e09f3e]/22 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Models
              </button>
            </div>
          ) : filteredUploads.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#857d72]">
              No uploads match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredUploads.map((asset) => {
                const isPrimary = selectedId === asset.id;
                const isCompare = compareMode && compareId === asset.id;
                return (
                  <div
                    key={asset.id}
                    className={`group overflow-hidden rounded-md border transition-colors ${
                      isPrimary
                        ? 'border-[#e09f3e]/70 bg-[#231f1a]'
                        : isCompare
                          ? 'border-[#7fa7c4]/70 bg-[#182026]'
                          : 'border-white/8 bg-[#12100f] hover:border-white/18'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (compareMode && selectedId && selectedId !== asset.id && isCompare === false && !isPrimary) {
                          setCompareId(asset.id);
                        } else {
                          setSelectedId(asset.id);
                        }
                      }}
                      className="block w-full text-left cursor-pointer"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1a1714] flex items-center justify-center">
                        {asset.thumbnailDataUrl ? (
                          <img
                            src={asset.thumbnailDataUrl}
                            alt={asset.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-[#6e665c]">
                            <Box className="h-5 w-5" />
                            <span className="font-mono-tabular text-[9px] uppercase tracking-wider">
                              {asset.format} · tap
                            </span>
                          </div>
                        )}
                        {(isPrimary || isCompare) && (
                          <span
                            className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                              isPrimary ? 'bg-[#e09f3e] text-[#14100d]' : 'bg-[#7fa7c4] text-[#0e1318]'
                            }`}
                          >
                            {isPrimary ? 'A' : 'B'}
                          </span>
                        )}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="truncate text-[11px] font-medium text-[#ece6dc]">
                          {asset.name}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[9px] text-[#837b70] tabular-nums">
                          <span className="capitalize">{asset.category}</span>
                          <span>{formatBytes(asset.sizeBytes)}</span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Project ZIP Export / Import */}
        <div className="flex items-center justify-between gap-2 border-t border-white/8 px-3 py-2.5 text-[11px]">
          <span className="text-[#837b70] tabular-nums">
            {uploads.length} saved
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => zipImportRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#1c1916] px-2 py-1 text-[10px] text-[#d5cdc1] hover:bg-[#27221d] cursor-pointer"
              title="Import Project ZIP"
            >
              <FolderArchive className="h-3 w-3" />
              Import ZIP
            </button>
            <button
              type="button"
              disabled={uploads.length === 0}
              onClick={onExportProjectZip}
              className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#1c1916] px-2 py-1 text-[10px] text-[#d5cdc1] hover:bg-[#27221d] disabled:opacity-40 cursor-pointer"
              title="Export Project ZIP"
            >
              <Download className="h-3 w-3" />
              Export ZIP
            </button>
          </div>
        </div>
      </aside>

      {/* Main 3D Viewport */}
      <section className="relative flex-1 min-w-0 bg-[#11100f]">
        <div ref={mountRef} className="absolute inset-0" />

        {/* Empty 3D Viewport Guide */}
        {!selectedRecord && !loadingPrimary && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
            <div className="pointer-events-auto max-w-md rounded-lg border border-white/10 bg-[#161412] p-6 text-center shadow-xl">
              <h2 className="font-display text-lg font-semibold text-[#f2ece2]">
                {uploads.length === 0 ? 'Drop GLB, FBX, or ZIP to start' : 'Select a model to preview'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9b9286]">
                {uploads.length === 0
                  ? 'No stock models are loaded. Uploaded files persist permanently across reloads and can be exported anytime as a Project ZIP.'
                  : 'Models stay unloaded until tapped so the gallery stays fast. Click any card on the left to orbit, animate, and compare.'}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#14100d] hover:bg-[#eab259] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload GLB / FBX / ZIP
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Metadata & Inline Category Tagging */}
        {selectedRecord && (
          <div className="absolute left-5 top-5 z-10 max-w-md space-y-1.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[#f4efe7]">
                {compareMode && compareRecord
                  ? `${selectedRecord.name}  vs  ${compareRecord.name}`
                  : selectedRecord.name}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9c9488] tabular-nums">
              <select
                value={selectedRecord.category}
                onChange={(e) =>
                  void onUpdateUploadMeta(selectedRecord.id, {
                    category: e.target.value as StudioAssetCategory,
                  })
                }
                className="rounded border border-white/10 bg-[#181512] px-1.5 py-0.5 text-[11px] text-[#e5ddd1] capitalize"
                aria-label="Asset category"
              >
                <option value="characters">characters</option>
                <option value="props">props</option>
                <option value="sets">sets</option>
                <option value="city">city</option>
              </select>
              <span>{selectedRecord.format.toUpperCase()}</span>
              {primaryInfo && (
                <span>
                  · {primaryInfo.tris.toLocaleString()} tris · {primaryInfo.bones} bones · {primaryInfo.morphs} morphs
                </span>
              )}
            </div>
          </div>
        )}

        {/* Top-Right Actions */}
        {selectedRecord && (
          <div className="absolute right-5 top-5 z-10 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={uploads.length < 2}
              onClick={handleToggleCompare}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                compareMode
                  ? 'border-[#7fa7c4]/60 bg-[#1b242b] text-[#cce2f2]'
                  : 'border-white/12 bg-[#1a1714] text-[#ece6dc] hover:bg-[#27221d]'
              }`}
              title="Side-by-side compare two uploaded models"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare
            </button>
            <button
              type="button"
              onClick={() => onOpenInFaceControl(selectedRecord)}
              className="rounded-md border border-white/12 bg-[#1a1714] px-2.5 py-1.5 text-xs font-medium text-[#ece6dc] hover:bg-[#27221d] whitespace-nowrap cursor-pointer"
            >
              Face Control
            </button>
            <button
              type="button"
              onClick={() => onOpenInMocap(selectedRecord)}
              className="rounded-md border border-white/12 bg-[#1a1714] px-2.5 py-1.5 text-xs font-medium text-[#ece6dc] hover:bg-[#27221d] whitespace-nowrap cursor-pointer"
            >
              Mocap
            </button>
            <button
              type="button"
              onClick={() => onOpenInRigging(selectedRecord)}
              className="rounded-md border border-white/12 bg-[#1a1714] px-2.5 py-1.5 text-xs font-medium text-[#ece6dc] hover:bg-[#27221d] whitespace-nowrap cursor-pointer"
            >
              Rigging
            </button>
            <button
              type="button"
              onClick={() => onPlaceOnStage(selectedRecord)}
              className="rounded-md border border-white/12 bg-[#1a1714] px-2.5 py-1.5 text-xs font-medium text-[#ece6dc] hover:bg-[#27221d] whitespace-nowrap cursor-pointer"
            >
              Stage
            </button>
            <button
              type="button"
              onClick={() =>
                downloadUploadedModel(selectedRecord)
                  .then(() => onNotify(`Downloaded ${selectedRecord.originalFileName}.`))
                  .catch((err) => onNotify(err instanceof Error ? err.message : 'Download failed.'))
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#eab259] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            {confirmDeleteId === selectedRecord.id ? (
              <div className="flex items-center gap-1 rounded-md border border-[#d46262]/50 bg-[#2a1515] px-2 py-1">
                <button
                  type="button"
                  onClick={async () => {
                    const id = selectedRecord.id;
                    setConfirmDeleteId(null);
                    setSelectedId(null);
                    if (compareId === id) setCompareId(null);
                    await onDeleteUpload(id);
                  }}
                  className="text-[11px] font-semibold text-[#ffb3b3] hover:text-white cursor-pointer"
                >
                  Confirm
                </button>
                <span className="text-white/20">|</span>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="text-[11px] text-[#c7b3b3] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(selectedRecord.id)}
                className="rounded-md border border-white/10 bg-[#1a1714] p-1.5 text-[#91877b] hover:border-[#d46262]/50 hover:text-[#ef9f9f] cursor-pointer"
                aria-label="Delete uploaded model"
                title="Delete uploaded model"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Loading / Error Banner */}
        {(loadingPrimary || loadingCompare || loadError) && (
          <div className="pointer-events-none absolute inset-x-0 top-20 z-10 flex justify-center">
            <div className="rounded-md border border-white/12 bg-[#181512] px-4 py-2 text-xs text-[#e8e1d7]">
              {loadError || (loadingCompare ? 'Loading comparison model...' : 'Loading 3D model...')}
            </div>
          </div>
        )}

        {/* Collapsible Unified Bottom Control Dock */}
        {selectedRecord && (
          <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#181512] px-2.5 py-1 text-[10px] font-medium text-[#a39a8e] hover:text-[#f0ebe3] cursor-pointer"
            >
              {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              {dockOpen ? 'Hide Controls' : 'Show Controls'}
            </button>

            {dockOpen && (
              <div className="flex max-w-[92vw] flex-wrap items-center justify-center gap-2.5 rounded-lg border border-white/10 bg-[#181512] px-3.5 py-2 text-xs text-[#d6cec2]">
                {/* Lighting */}
                <div className="flex items-center gap-1">
                  {(Object.keys(LIGHTING_PRESETS) as StudioLightingPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLighting(preset)}
                      className={`rounded px-2 py-1 text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                        lighting === preset
                          ? 'bg-[#e09f3e] text-[#14100d]'
                          : 'bg-[#100f0e] text-[#9b9286] hover:text-[#f0ebe3]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <span className="h-4 w-px bg-white/10" aria-hidden="true" />

                {/* Expression (preserved across model swaps & compare!) */}
                <select
                  value={exprPresetId}
                  onChange={(e) => handleApplyPreset(e.target.value)}
                  className="rounded border border-white/10 bg-[#100f0e] px-2 py-1 text-[11px] text-[#ece6dc]"
                  title="Held expression preset when switching models"
                >
                  {FACE_ACTING_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      Expr: {p.label}
                    </option>
                  ))}
                </select>

                <span className="h-4 w-px bg-white/10" aria-hidden="true" />

                {/* Animation playback */}
                {primaryInfo && primaryInfo.clips.length > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAnimPlaying((p) => !p)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#27221d] text-[#f0ebe3] hover:bg-[#352e27] cursor-pointer"
                      aria-label={animPlaying ? 'Pause animation' : 'Play animation'}
                    >
                      {animPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <select
                      value={activeClipIdx}
                      onChange={(e) => handleSelectClip(Number(e.target.value))}
                      className="max-w-[140px] rounded border border-white/10 bg-[#100f0e] px-2 py-1 text-[11px] text-[#ece6dc]"
                    >
                      {primaryInfo.clips.map((name, i) => (
                        <option key={name + i} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={animSpeed}
                      onChange={(e) => setAnimSpeed(Number(e.target.value))}
                      className="rounded border border-white/10 bg-[#100f0e] px-1.5 py-1 text-[11px] text-[#ece6dc] tabular-nums"
                    >
                      <option value={0.5}>0.5x</option>
                      <option value={1}>1x</option>
                      <option value={2}>2x</option>
                    </select>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#7c7469]">No clips</span>
                )}

                <span className="h-4 w-px bg-white/10" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setWireframe((v) => !v)}
                  className={`rounded px-2 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                    wireframe ? 'bg-[#2e2923] text-[#f3cb89]' : 'text-[#9b9286] hover:text-[#f0ebe3]'
                  }`}
                >
                  Wire
                </button>
                <button
                  type="button"
                  onClick={handleResetCamera}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#9b9286] hover:text-[#f0ebe3] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
