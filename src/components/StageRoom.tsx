import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { initRapier } from '../lib/rapierPhysics';
import {
  applyLightingPresetImmediate,
  buildProceduralStudioSet,
  createStudioLightRig,
  createStudioRenderer,
  LIGHTING_PRESETS,
  loadStudioModel,
  type StudioLightRig,
} from '../lib/studioSceneHelpers';
import { getStoredModelBinary } from '../lib/projectModelStore';
import type {
  StageCameraShot,
  StudioLightingPreset,
  StudioSetId,
  UploadedModelRecord,
} from '../types/kumsenye';

interface StageRoomProps {
  activeSet: StudioSetId;
  activeLighting: StudioLightingPreset;
  shots: StageCameraShot[];
  activeShotId: string | null;
  uploads?: UploadedModelRecord[];
  initialCastUploadId?: string | null;
  onChangeSet: (setId: StudioSetId) => void;
  onChangeLighting: (lighting: StudioLightingPreset) => void;
  onSelectShot: (shotId: string) => void;
  onAddShot: (shot: StageCameraShot) => void;
  onDeleteShot: (shotId: string) => void;
  onNotify: (msg: string) => void;
}

const SET_LABELS: { id: StudioSetId; label: string }[] = [
  { id: 'terrarium-dome', label: 'Terrarium + House' },
  { id: 'koalas', label: "Koala's Counter" },
  { id: 'tunnel', label: 'Transit Tunnel' },
  { id: 'city-kit', label: 'City Street Kit' },
];

type PropKind = 'crate' | 'barrier' | 'barrel' | 'block';

interface PhysicsPropEntry {
  id: number;
  kind: PropKind;
  mesh: THREE.Mesh;
  body: RAPIER_NS.RigidBody;
}

export function StageRoom({
  activeSet,
  activeLighting,
  shots,
  activeShotId,
  uploads = [],
  initialCastUploadId,
  onChangeSet,
  onChangeLighting,
  onSelectShot,
  onAddShot,
  onDeleteShot,
  onNotify,
}: StageRoomProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const [physicsReady, setPhysicsReady] = useState(false);
  const [physicsError, setPhysicsError] = useState<string | null>(null);
  const [propCount, setPropCount] = useState(0);
  const [castLoading, setCastLoading] = useState(false);
  const [castLabel, setCastLabel] = useState<string | null>(null);
  const [shotNameDraft, setShotNameDraft] = useState('');

  const mountRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<StudioLightRig | null>(null);
  const isSoftwareGlRef = useRef(true);
  const setGroupRef = useRef<THREE.Group | null>(null);
  const castGroupRef = useRef<THREE.Group | null>(null);
  const rapierModRef = useRef<typeof RAPIER_NS | null>(null);
  const worldRef = useRef<RAPIER_NS.World | null>(null);
  const propsRef = useRef<PhysicsPropEntry[]>([]);
  const nextPropIdRef = useRef(1);
  const camGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
    active: boolean;
  }>({
    pos: new THREE.Vector3(3.4, 4.4, 10.6),
    target: new THREE.Vector3(1.0, 1.3, 0),
    fov: 42,
    active: false,
  });

  // Init Three.js + Rapier WASM stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container, { clearColor: 0x14100d });
    const { renderer, scene, isSoftwareGl } = bundle;
    sceneRef.current = scene;
    rendererRef.current = renderer;
    isSoftwareGlRef.current = isSoftwareGl;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      140
    );
    camera.position.set(3.4, 4.4, 10.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(1.0, 1.3, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    controlsRef.current = controls;

    // Cancel camera preset glide the moment user drags/zooms manually
    const onControlStart = () => {
      camGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    const lights = createStudioLightRig(scene, 11);
    lightsRef.current = lights;
    applyLightingPresetImmediate(scene, renderer, lights, activeLighting);

    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    void initRapier()
      .then((RAPIER) => {
        if (disposed) return;
        rapierModRef.current = RAPIER;
        const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
        const groundDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.1, 0);
        const groundBody = world.createRigidBody(groundDesc);
        world.createCollider(RAPIER.ColliderDesc.cuboid(25, 0.1, 25), groundBody);
        worldRef.current = world;
        setPhysicsReady(true);
      })
      .catch((err) => {
        if (disposed) return;
        setPhysicsError(err instanceof Error ? err.message : String(err));
      });

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);

      // Step live Rapier physics world
      const world = worldRef.current;
      if (world && propsRef.current.length > 0) {
        world.timestep = Math.max(1 / 120, Math.min(dt, 1 / 30));
        world.step();
        for (const p of propsRef.current) {
          const t = p.body.translation();
          const r = p.body.rotation();
          p.mesh.position.set(t.x, t.y, t.z);
          p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        }
      }

      // Smooth damped camera transition to active shot
      const goal = camGoalRef.current;
      if (goal.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, 5.5, dt);
        if (Math.abs(camera.fov - goal.fov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, goal.fov, 5.5, dt);
          camera.updateProjectionMatrix();
        }
        if (
          camera.position.distanceTo(goal.pos) < 0.03 &&
          controls.target.distanceTo(goal.target) < 0.03
        ) {
          goal.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      propsRef.current = [];
      try {
        worldRef.current?.free();
      } catch {
        // ignore free error on teardown
      }
      worldRef.current = null;
      bundle.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild active set when switched
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (setGroupRef.current) {
      scene.remove(setGroupRef.current);
      setGroupRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry?.dispose();
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose();
        }
      });
    }
    const next = buildProceduralStudioSet(
      activeSet,
      rendererRef.current ?? undefined,
      isSoftwareGlRef.current
    );
    scene.add(next);
    setGroupRef.current = next;
  }, [activeSet]);

  // Apply lighting mood changes
  useEffect(() => {
    if (!sceneRef.current || !rendererRef.current || !lightsRef.current) return;
    applyLightingPresetImmediate(
      sceneRef.current,
      rendererRef.current,
      lightsRef.current,
      activeLighting
    );
  }, [activeLighting]);

  // Glide to shot when selected
  useEffect(() => {
    if (!activeShotId) return;
    const shot = shots.find((s) => s.id === activeShotId);
    if (!shot) return;
    camGoalRef.current = {
      pos: new THREE.Vector3(...shot.position),
      target: new THREE.Vector3(...shot.target),
      fov: shot.fov,
      active: true,
    };
  }, [activeShotId, shots]);

  // Spawn real Rapier physics prop above stage floor
  const spawnPhysicsProp = useCallback(
    (kind: PropKind) => {
      const RAPIER = rapierModRef.current;
      const world = worldRef.current;
      const scene = sceneRef.current;
      if (!RAPIER || !world || !scene) {
        onNotify('Rapier physics world is still initializing.');
        return;
      }
      const id = nextPropIdRef.current++;
      const jitterX = ((id * 37) % 100) / 100 * 2.2 - 1.1;
      const jitterZ = ((id * 53) % 100) / 100 * 1.6 - 0.6;
      const startY = 2.6 + ((id % 3) * 0.65);

      let mesh: THREE.Mesh;
      let colliderDesc: RAPIER_NS.ColliderDesc;
      if (kind === 'crate') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.68, 0.68),
          new THREE.MeshStandardMaterial({ color: 0x7b5b3e, roughness: 0.85, metalness: 0.05 })
        );
        colliderDesc = RAPIER.ColliderDesc.cuboid(0.34, 0.34, 0.34).setRestitution(0.18).setFriction(0.75);
      } else if (kind === 'barrier') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.35, 0.62, 0.38),
          new THREE.MeshStandardMaterial({ color: 0x7b7870, roughness: 0.92, metalness: 0.04 })
        );
        colliderDesc = RAPIER.ColliderDesc.cuboid(0.675, 0.31, 0.19).setRestitution(0.08).setFriction(0.9);
      } else if (kind === 'barrel') {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.84, 16),
          new THREE.MeshStandardMaterial({ color: 0x45585c, roughness: 0.45, metalness: 0.72 })
        );
        colliderDesc = RAPIER.ColliderDesc.cylinder(0.42, 0.28).setRestitution(0.24).setFriction(0.6);
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.46, 0.46),
          new THREE.MeshStandardMaterial({ color: 0xb87648, roughness: 0.88, metalness: 0.02 })
        );
        colliderDesc = RAPIER.ColliderDesc.cuboid(0.23, 0.23, 0.23).setRestitution(0.32).setFriction(0.65);
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(jitterX, startY, jitterZ);
      scene.add(mesh);

      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(jitterX, startY, jitterZ)
        .setRotation({ x: 0.15, y: (id * 0.4) % 1, z: 0.08, w: 0.98 });
      const body = world.createRigidBody(bodyDesc);
      world.createCollider(colliderDesc, body);

      propsRef.current.push({ id, kind, mesh, body });
      setPropCount(propsRef.current.length);
    },
    [onNotify]
  );

  const nudgeProps = () => {
    for (const p of propsRef.current) {
      p.body.applyImpulse({ x: (Math.random() - 0.5) * 2.4, y: 2.2, z: (Math.random() - 0.5) * 2.4 }, true);
    }
  };

  const clearProps = () => {
    const world = worldRef.current;
    const scene = sceneRef.current;
    for (const p of propsRef.current) {
      if (scene) {
        scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
      if (world) {
        world.removeRigidBody(p.body);
      }
    }
    propsRef.current = [];
    setPropCount(0);
  };

  const loadCastOnStage = async (source: {
    label: string;
    uploadedId?: string;
    file?: File;
    format?: string;
    hasMissingTextures?: boolean;
  }) => {
    const scene = sceneRef.current;
    if (!scene) return;
    setCastLoading(true);
    try {
      const info = source.uploadedId
        ? await getStoredModelBinary(source.uploadedId).then((bin) => {
            if (!bin) throw new Error('Uploaded binary missing from project storage.');
            return loadStudioModel(
              {
                buffer: bin.buffer,
                extras: bin.extras,
                format: source.format,
                hasMissingTextures: source.hasMissingTextures && bin.extras.length === 0,
              },
              { targetHeightM: 1.9 }
            );
          })
        : await loadStudioModel({ file: source.file, format: source.format }, { targetHeightM: 1.9 });
      if (castGroupRef.current) {
        scene.remove(castGroupRef.current);
      }
      info.root.position.set(0.8, 0, 0.35);
      scene.add(info.root);
      castGroupRef.current = info.root;
      setCastLabel(source.label);
      onNotify(`Placed ${source.label} on stage (1.90 m anchor).`);
    } catch (err) {
      onNotify(`Could not place cast model: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setCastLoading(false);
    }
  };

  useEffect(() => {
    if (!initialCastUploadId) return;
    const hit = uploads.find((u) => u.id === initialCastUploadId);
    if (hit) {
      void loadCastOnStage({
        label: hit.name,
        uploadedId: hit.id,
        format: hit.format,
        hasMissingTextures: hit.hasMissingTextures,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCastUploadId]);

  const handleSaveCurrentShot = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const name = shotNameDraft.trim() || `Shot ${shots.length + 1}`;
    const lastEnd = shots.reduce((m, s) => Math.max(m, s.startFrame + s.durationFrames), 0);
    const shot: StageCameraShot = {
      id: `shot-${Date.now().toString(36)}`,
      name,
      framing: 'Custom',
      startFrame: lastEnd,
      durationFrames: 72,
      position: [
        +cam.position.x.toFixed(2),
        +cam.position.y.toFixed(2),
        +cam.position.z.toFixed(2),
      ],
      target: [
        +ctrl.target.x.toFixed(2),
        +ctrl.target.y.toFixed(2),
        +ctrl.target.z.toFixed(2),
      ],
      fov: Math.round(cam.fov),
      lighting: activeLighting,
      setId: activeSet,
    };
    onAddShot(shot);
    setShotNameDraft('');
    onNotify(`Saved shot "${name}" (${activeSet} · ${activeLighting}).`);
  };

  return (
    <div className="flex h-[calc(100vh-52px)] w-full overflow-hidden bg-[#11100f]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,.fbx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void loadCastOnStage({
              label: f.name,
              file: f,
              format: f.name.split('.').pop(),
            });
          }
          e.target.value = '';
        }}
      />

      {/* Main 3D Stage Viewport */}
      <section className="relative flex-1 min-w-0 bg-[#14100d]">
        <div ref={mountRef} className="absolute inset-0" />

        <div className="pointer-events-none absolute left-5 top-5 z-10 space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#f4efe7]">
            {SET_LABELS.find((s) => s.id === activeSet)?.label ?? 'Stage'}
          </h1>
          <p className="text-xs text-[#9c9488] tabular-nums">
            {activeLighting} · {physicsReady ? `Rapier live (-9.81 m/s²)` : physicsError ? 'Physics offline' : 'Loading Rapier...'} · {propCount} prop{propCount === 1 ? '' : 's'}
            {castLabel ? ` · Cast: ${castLabel}` : ''}
          </p>
        </div>

        {/* Collapsible Unified Bottom Control Dock */}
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
            <div className="flex max-w-[92vw] flex-wrap items-center gap-2.5 rounded-lg border border-white/10 bg-[#181512] px-4 py-2.5 text-xs">
              {/* Sets */}
              <div className="flex items-center gap-1">
                {SET_LABELS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeSet(s.id)}
                    className={`rounded px-2.5 py-1 text-[11px] whitespace-nowrap cursor-pointer ${
                      activeSet === s.id
                        ? 'bg-[#2e2923] text-[#f5efe6] font-medium'
                        : 'text-[#9b9286] hover:text-[#f0ebe3]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <span className="h-4 w-px bg-white/10" aria-hidden="true" />

              {/* Lighting Presets */}
              <div className="flex items-center gap-1">
                {(Object.keys(LIGHTING_PRESETS) as StudioLightingPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeLighting(preset)}
                    className={`rounded px-2.5 py-1 text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                      activeLighting === preset
                        ? 'bg-[#e09f3e] text-[#14100d]'
                        : 'bg-[#100f0e] text-[#9b9286] hover:text-[#f0ebe3]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <span className="h-4 w-px bg-white/10" aria-hidden="true" />

              {/* Place Uploaded Cast */}
              {uploads.length > 0 && (
                <select
                  value=""
                  disabled={castLoading}
                  onChange={(e) => {
                    const hit = uploads.find((u) => u.id === e.target.value);
                    if (hit) {
                      void loadCastOnStage({
                        label: hit.name,
                        uploadedId: hit.id,
                        format: hit.format,
                        hasMissingTextures: hit.hasMissingTextures,
                      });
                    }
                  }}
                  className="max-w-[140px] rounded border border-white/10 bg-[#100f0e] px-2 py-1 text-[11px] text-[#f0ebe3]"
                  aria-label="Place uploaded model"
                >
                  <option value="">Place Upload...</option>
                  {uploads.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded bg-[#27221d] px-2.5 py-1 text-[11px] text-[#f0ebe3] hover:bg-[#352e27] cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3 w-3 text-[#e09f3e]" />
                GLB Cast
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right Rail: Shot List & Rapier Physics Props */}
      <aside className="flex w-72 shrink-0 flex-col border-l border-white/8 bg-[#161412] overflow-y-auto">
        <div className="border-b border-white/8 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#f0ebe3]">Camera Shots</h2>
            <span className="text-[10px] text-[#837b70] tabular-nums">{shots.length} shots</span>
          </div>

          <div className="space-y-1">
            {shots.map((s) => {
              const active = s.id === activeShotId;
              return (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 transition-colors ${
                    active ? 'bg-[#2a241e] text-[#f4efe7]' : 'text-[#b5ada2] hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSet(s.setId);
                      onChangeLighting(s.lighting);
                      onSelectShot(s.id);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="truncate text-xs font-medium">{s.name}</div>
                    <div className="mt-0.5 text-[10px] text-[#837b70] tabular-nums truncate">
                      {s.framing} · {s.lighting} · {s.durationFrames}f
                    </div>
                  </button>
                  {shots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteShot(s.id)}
                      className="rounded p-1 text-[#787066] hover:bg-white/[0.08] hover:text-[#e68a8a] cursor-pointer"
                      aria-label={`Delete ${s.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex gap-1.5 pt-1">
            <input
              type="text"
              value={shotNameDraft}
              onChange={(e) => setShotNameDraft(e.target.value)}
              placeholder="New shot name..."
              className="min-w-0 flex-1 rounded border border-white/10 bg-[#100f0e] px-2.5 py-1.5 text-xs text-[#f0ebe3] placeholder:text-[#6f6960] focus:border-[#e09f3e]/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveCurrentShot}
              className="inline-flex items-center gap-1 rounded bg-[#e09f3e] px-2.5 py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#e9ad53] cursor-pointer shrink-0"
              title="Save current camera angle as shot"
            >
              <Camera className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#f0ebe3]">Physics Props</h2>
            <span className="text-[10px] text-[#837b70]">Rapier 3D</span>
          </div>
          <p className="text-[11px] leading-relaxed text-[#948c80]">
            Drop rigid-body props onto the stage floor (y = 0) with gravity −9.81 m/s².
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              ['crate', 'Drop Crate'],
              ['barrier', 'Drop Barrier'],
              ['barrel', 'Drop Barrel'],
              ['block', 'Drop Block'],
            ] as const).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                disabled={!physicsReady}
                onClick={() => spawnPhysicsProp(kind)}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-white/10 bg-[#1e1b18] px-2.5 py-2 text-[11px] text-[#ece6dc] hover:bg-[#2a2520] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3 w-3 text-[#e09f3e]" />
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={propCount === 0}
              onClick={nudgeProps}
              className="flex-1 rounded-md border border-white/10 bg-[#1a1714] px-2.5 py-1.5 text-[11px] text-[#d6cec2] hover:bg-[#27221d] disabled:opacity-40 cursor-pointer"
            >
              Impulse Nudge
            </button>
            <button
              type="button"
              disabled={propCount === 0}
              onClick={clearProps}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#1a1714] px-2.5 py-1.5 text-[11px] text-[#d6cec2] hover:bg-[#27221d] disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
