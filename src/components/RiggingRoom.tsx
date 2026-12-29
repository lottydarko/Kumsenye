import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  Check,
  Download,
  FileAudio,
  Pause,
  Play,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { extractLipSyncRigFromAudioFile } from '../lib/audioLipSync';
import { autoRigFaceIfNeeded } from '../lib/autoFaceRigger';
import {
  applyLightingPresetImmediate,
  autoMapBonesToContract,
  createContactShadowDisc,
  createStudioLightRig,
  createStudioRenderer,
  loadStudioModel,
  type StudioLightRig,
} from '../lib/studioSceneHelpers';
import { getStoredModelBinary } from '../lib/projectModelStore';
import {
  BODY_TRACKED_BONES,
  KUMSENYE_FPS,
  type BodyBoneName,
  type FaceFrame,
  type UploadedModelRecord,
} from '../types/kumsenye';

interface RiggingRoomProps {
  uploads?: UploadedModelRecord[];
  initialUploadId?: string | null;
  onUploadFiles?: (files: File[]) => Promise<UploadedModelRecord[]>;
  onNotify: (msg: string) => void;
}

const ROSTER_SLOTS = [
  'Joe / Character1',
  'Mary Sue',
  'Precilia',
  'Beggar',
  'Cashier',
  'Effel',
  'Andelise',
  'Salem',
  'Kids',
  'Woman + Child',
] as const;

interface ExpressionState {
  jawOpen: number;
  smile: number;
  frown: number;
  browUp: number;
  browFurrow: number;
  blink: number;
  cheekPuff: number;
}

const ZERO_EXPR: ExpressionState = {
  jawOpen: 0,
  smile: 0,
  frown: 0,
  browUp: 0,
  browFurrow: 0,
  blink: 0,
  cheekPuff: 0,
};

interface ActingPreset {
  id: string;
  label: string;
  expr: ExpressionState;
  boneEulerDeg: Partial<Record<BodyBoneName, [number, number, number]>>;
}

const ACTING_PRESETS: ActingPreset[] = [
  { id: 'neutral', label: 'Neutral', expr: ZERO_EXPR, boneEulerDeg: {} },
  {
    id: 'talk-a',
    label: 'Talk A',
    expr: { ...ZERO_EXPR, jawOpen: 0.65, smile: 0.2, browUp: 0.25 },
    boneEulerDeg: { head: [4, -5, 2], neck_01: [2, -2, 0] },
  },
  {
    id: 'deadpan',
    label: 'Deadpan',
    expr: { ...ZERO_EXPR, frown: 0.2, blink: 0.28 },
    boneEulerDeg: { head: [3, 0, -2], spine_02: [4, 0, 0] },
  },
  {
    id: 'skeptical',
    label: 'Skeptical',
    expr: { ...ZERO_EXPR, browFurrow: 0.55, frown: 0.35, smile: 0.1 },
    boneEulerDeg: { head: [-4, 14, -7], neck_01: [0, 6, 0], clavicle_l: [0, 0, 6] },
  },
  {
    id: 'startled',
    label: 'Startled',
    expr: { ...ZERO_EXPR, jawOpen: 0.78, browUp: 0.9 },
    boneEulerDeg: { head: [-8, 0, 0], spine_02: [-6, 0, 0], upperarm_l: [0, 0, 12], upperarm_r: [0, 0, -12] },
  },
  {
    id: 'nod',
    label: 'Nod',
    expr: { ...ZERO_EXPR, smile: 0.25, blink: 0.15 },
    boneEulerDeg: { head: [16, 0, 0], neck_01: [8, 0, 0] },
  },
  {
    id: 'shrug',
    label: 'Shrug',
    expr: { ...ZERO_EXPR, browUp: 0.55, frown: 0.25 },
    boneEulerDeg: { clavicle_l: [0, 0, 14], clavicle_r: [0, 0, -14], head: [0, 8, 9] },
  },
  {
    id: 'lean-in',
    label: 'Lean In',
    expr: { ...ZERO_EXPR, browFurrow: 0.35, jawOpen: 0.18 },
    boneEulerDeg: { spine_01: [10, 0, 0], spine_02: [8, 0, 0], head: [-10, 0, 0] },
  },
  {
    id: 'look-aside',
    label: 'Look Aside',
    expr: { ...ZERO_EXPR, browUp: 0.2, smile: 0.12 },
    boneEulerDeg: { head: [2, -26, 3], neck_01: [0, -10, 0] },
  },
];

// Stock models intentionally omitted — Rigging loads only user-uploaded models.

const MORPH_CHANNEL_PATTERNS: Record<keyof ExpressionState, RegExp[]> = {
  jawOpen: [/jawopen/i, /mouthopen/i, /^jaw$/i],
  smile: [/mouthsmile/i, /^smile/i],
  frown: [/mouthfrown/i, /^frown/i],
  browUp: [/browinnerup/i, /browouterup/i, /browup/i, /browraise/i],
  browFurrow: [/browdown/i, /furrow/i],
  blink: [/eyeblink/i, /^blink/i],
  cheekPuff: [/cheekpuff/i, /cheeksquint/i],
};

function checkWeightsIntegrity(root: THREE.Object3D): {
  skinnedCount: number;
  clean: boolean;
  note: string;
} {
  let skinnedCount = 0;
  let badVerts = 0;
  let totalChecked = 0;
  root.traverse((obj) => {
    if (!(obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    skinnedCount += 1;
    const geom = (obj as THREE.SkinnedMesh).geometry;
    const weights = geom.getAttribute('skinWeight');
    if (!weights) return;
    const step = Math.max(1, Math.floor(weights.count / 400));
    for (let i = 0; i < weights.count; i += step) {
      const sum =
        weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      totalChecked += 1;
      if (sum < 0.85 || sum > 1.15 || !Number.isFinite(sum)) badVerts += 1;
    }
  });
  if (skinnedCount === 0) {
    return { skinnedCount: 0, clean: false, note: 'No SkinnedMesh detected (static statue).' };
  }
  const clean = badVerts === 0;
  return {
    skinnedCount,
    clean,
    note: clean
      ? `${skinnedCount} skinned mesh(es) · weights normalized (${totalChecked} sampled).`
      : `${badVerts}/${totalChecked} sampled verts unnormalized.`,
  };
}

export function RiggingRoom({
  uploads = [],
  initialUploadId,
  onUploadFiles,
  onNotify,
}: RiggingRoomProps) {
  const [activeSource, setActiveSource] = useState<{
    label: string;
    uploadedId?: string;
    file?: File;
    format?: string;
    hasMissingTextures?: boolean;
  } | null>(() => {
    if (!initialUploadId) return null;
    const hit = uploads.find((u) => u.id === initialUploadId);
    if (!hit) return null;
    return {
      label: hit.name,
      uploadedId: hit.id,
      format: hit.format,
      hasMissingTextures: hit.hasMissingTextures,
    };
  });
  useEffect(() => {
    if (!initialUploadId) return;
    const hit = uploads.find((u) => u.id === initialUploadId);
    if (hit) {
      setActiveSource({
        label: hit.name,
        uploadedId: hit.id,
        format: hit.format,
        hasMissingTextures: hit.hasMissingTextures,
      });
    }
  }, [initialUploadId, uploads]);
  const [rosterFiles, setRosterFiles] = useState<Record<string, File>>({});
  const [rightTab, setRightTab] = useState<'checklist' | 'bones' | 'face'>('checklist');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [targetHeightM, setTargetHeightM] = useState(1.9);
  const [bones, setBones] = useState<string[]>([]);
  const [boneMap, setBoneMap] = useState<Partial<Record<BodyBoneName, string>>>({});
  const [morphNames, setMorphNames] = useState<string[]>([]);
  const [modelStats, setModelStats] = useState<{
    meshes: number;
    tris: number;
    heightM: number;
    scaleApplied: number;
    eyeBones: string[];
    fingerBones: string[];
    jawBone: string | null;
    weights: { skinnedCount: number; clean: boolean; note: string };
  } | null>(null);
  const [expr, setExpr] = useState<ExpressionState>(ZERO_EXPR);
  const [activePreset, setActivePreset] = useState<string>('neutral');
  const [exporting, setExporting] = useState(false);

  // Audio waveform lip-sync state
  const [lipAudioName, setLipAudioName] = useState<string | null>(null);
  const [lipFrames, setLipFrames] = useState<FaceFrame[] | null>(null);
  const [lipPlaying, setLipPlaying] = useState(false);
  const [lipProgress, setLipProgress] = useState(0);
  const lipAudioRef = useRef<HTMLAudioElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  // Three.js refs
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<StudioLightRig | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const skelHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const boneObjectsRef = useRef<Map<string, THREE.Bone>>(new Map());
  const restQuatsRef = useRef<Map<string, THREE.Quaternion>>(new Map());
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const requestRenderRef = useRef<() => void>(() => {});

  // Init isolated Three.js viewport
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container, { clearColor: 0x131110 });
    const { renderer, scene, isSoftwareGl } = bundle;
    sceneRef.current = scene;
    rendererRef.current = renderer;

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      80
    );
    camera.position.set(1.9, 1.55, 3.0);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.4;
    controls.maxDistance = 12;
    controls.update();
    controlsRef.current = controls;

    const lights = createStudioLightRig(scene, 5);
    lightsRef.current = lights;
    applyLightingPresetImmediate(scene, renderer, lights, 'THE ROOM');

    const grid = new THREE.GridHelper(10, 20, 0x3b352d, 0x24201c);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    scene.add(grid);
    scene.add(createContactShadowDisc(1.2, 0.45));

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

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
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      bundle.dispose();
    };
  }, []);

  // Load selected character model into rigging stage (strictly user-uploaded models)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;
    setLoadError(null);

    if (skelHelperRef.current) {
      scene.remove(skelHelperRef.current);
      skelHelperRef.current.dispose();
      skelHelperRef.current = null;
    }
    if (rootRef.current) {
      scene.remove(rootRef.current);
      rootRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry?.dispose();
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose();
        }
      });
      rootRef.current = null;
    }
    boneObjectsRef.current.clear();
    restQuatsRef.current.clear();
    morphMeshesRef.current = [];
    setBones([]);
    setBoneMap({});
    setMorphNames([]);
    setModelStats(null);

    if (!activeSource) {
      setLoading(false);
      requestRenderRef.current();
      return;
    }

    setLoading(true);
    const loadPromise = activeSource.uploadedId
      ? getStoredModelBinary(activeSource.uploadedId).then((bin) => {
          if (!bin) throw new Error('Uploaded model binary missing from storage.');
          return loadStudioModel(
            {
              buffer: bin.buffer,
              extras: bin.extras,
              format: activeSource.format,
              hasMissingTextures: activeSource.hasMissingTextures && bin.extras.length === 0,
            },
            { targetHeightM }
          );
        })
      : loadStudioModel(
          {
            file: activeSource.file,
            format: activeSource.format,
            hasMissingTextures: activeSource.hasMissingTextures,
          },
          { targetHeightM }
        );

    loadPromise
      .then((info) => {
        if (cancelled) return;
        const rigReport = autoRigFaceIfNeeded(info);
        if (rigReport.didAutoRig) {
          onNotify(rigReport.summary);
        }
        scene.add(info.root);
        rootRef.current = info.root;
        morphMeshesRef.current = info.morphMeshes;

        const mapByName = new Map<string, THREE.Bone>();
        const restMap = new Map<string, THREE.Quaternion>();
        info.bones.forEach((b) => {
          mapByName.set(b.name, b);
          restMap.set(b.name, b.quaternion.clone());
        });
        boneObjectsRef.current = mapByName;
        restQuatsRef.current = restMap;

        const mapped = autoMapBonesToContract(info.bones);
        setBones(info.bones.map((b) => b.name).sort());
        setBoneMap(mapped);
        setMorphNames(info.morphNames.sort());

        const eyeBones = info.bones.filter((b) => /eye/i.test(b.name)).map((b) => b.name);
        const fingerBones = info.bones
          .filter((b) => /(thumb|index|middle|ring|pinky|finger)/i.test(b.name))
          .map((b) => b.name);
        const jawBone = info.bones.find((b) => /jaw/i.test(b.name))?.name ?? null;
        const weights = checkWeightsIntegrity(info.root);

        setModelStats({
          meshes: info.meshCount,
          tris: info.triangleCount,
          heightM: info.heightM,
          scaleApplied: info.sourceScaleApplied,
          eyeBones,
          fingerBones,
          jawBone,
          weights,
        });

        if (info.bones.length > 0) {
          const helper = new THREE.SkeletonHelper(info.root);
          helper.visible = showSkeleton;
          scene.add(helper);
          skelHelperRef.current = helper;
        }

        if (cameraRef.current && controlsRef.current) {
          const h = info.heightM || 1.9;
          cameraRef.current.position.set(h * 0.9, h * 0.78, h * 1.6);
          controlsRef.current.target.set(0, h * 0.52, 0);
          controlsRef.current.update();
        }
        setExpr(ZERO_EXPR);
        setActivePreset('neutral');
        requestRenderRef.current();
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSource, targetHeightM]);

  useEffect(() => {
    if (skelHelperRef.current) {
      skelHelperRef.current.visible = showSkeleton;
      requestRenderRef.current();
    }
  }, [showSkeleton]);

  // Apply expressions + acting preset to real morphs and/or bones
  const applyRigPose = useCallback(
    (nextExpr: ExpressionState, boneEulerDeg: Partial<Record<BodyBoneName, [number, number, number]>>) => {
      // Reset bones to rest first
      for (const [name, bone] of boneObjectsRef.current.entries()) {
        const rest = restQuatsRef.current.get(name);
        if (rest) bone.quaternion.copy(rest);
      }

      // Apply preset bone Euler offsets in degrees
      const tmpEuler = new THREE.Euler();
      const tmpQuat = new THREE.Quaternion();
      for (const [contractBone, deg] of Object.entries(boneEulerDeg) as [
        BodyBoneName,
        [number, number, number],
      ][]) {
        const actualName = boneMap[contractBone];
        if (!actualName) continue;
        const bone = boneObjectsRef.current.get(actualName);
        if (!bone) continue;
        tmpEuler.set(
          THREE.MathUtils.degToRad(deg[0]),
          THREE.MathUtils.degToRad(deg[1]),
          THREE.MathUtils.degToRad(deg[2]),
          'XYZ'
        );
        tmpQuat.setFromEuler(tmpEuler);
        bone.quaternion.multiply(tmpQuat);
      }

      // Apply real morph targets where matching names exist
      let droveJawMorph = false;
      for (const mesh of morphMeshesRef.current) {
        const dict = mesh.morphTargetDictionary;
        const inf = mesh.morphTargetInfluences;
        if (!dict || !inf) continue;
        for (const key of Object.keys(MORPH_CHANNEL_PATTERNS) as (keyof ExpressionState)[]) {
          const val = nextExpr[key];
          const patterns = MORPH_CHANNEL_PATTERNS[key];
          for (const [mName, idx] of Object.entries(dict)) {
            if (patterns.some((re) => re.test(mName))) {
              inf[idx] = val;
              if (key === 'jawOpen' && val > 0) droveJawMorph = true;
            }
          }
        }
      }

      // Fallback: drive jaw bone directly when jaw morph is absent
      if (!droveJawMorph && modelStats?.jawBone) {
        const jaw = boneObjectsRef.current.get(modelStats.jawBone);
        if (jaw) {
          tmpEuler.set(0, 0, THREE.MathUtils.degToRad(-15 * nextExpr.jawOpen));
          tmpQuat.setFromEuler(tmpEuler);
          jaw.quaternion.multiply(tmpQuat);
        }
      }

      requestRenderRef.current();
    },
    [boneMap, modelStats?.jawBone]
  );

  useEffect(() => {
    const preset = ACTING_PRESETS.find((p) => p.id === activePreset);
    applyRigPose(expr, preset?.boneEulerDeg ?? {});
  }, [expr, activePreset, applyRigPose]);

  const handleSelectPreset = (preset: ActingPreset) => {
    setActivePreset(preset.id);
    setExpr({ ...preset.expr });
  };

  // Morph coverage summary
  const morphChecklist = useMemo(() => {
    const items: { key: keyof ExpressionState; label: string; matched: string[] }[] = [
      { key: 'jawOpen', label: 'Jaw Open', matched: [] },
      { key: 'smile', label: 'Smile', matched: [] },
      { key: 'frown', label: 'Frown', matched: [] },
      { key: 'browUp', label: 'Brow', matched: [] },
      { key: 'blink', label: 'Blink', matched: [] },
      { key: 'cheekPuff', label: 'Cheek', matched: [] },
    ];
    for (const item of items) {
      item.matched = morphNames.filter((m) =>
        MORPH_CHANNEL_PATTERNS[item.key].some((re) => re.test(m))
      );
    }
    return items;
  }, [morphNames]);

  const mappedBoneCount = Object.keys(boneMap).length;
  const hasHeadBone = Boolean(boneMap.head);
  const hasNeckBone = Boolean(boneMap.neck_01 || boneMap.neck_02);
  const hasJawOrMorph = Boolean(modelStats?.jawBone || morphChecklist[0].matched.length > 0);

  // Audio waveform lip-sync loader
  const handleAudioUpload = async (file: File) => {
    try {
      const { rig, objectUrl, durationSec } = await extractLipSyncRigFromAudioFile(file);
      if (lipAudioRef.current) {
        lipAudioRef.current.pause();
        URL.revokeObjectURL(lipAudioRef.current.src);
      }
      const audio = new Audio(objectUrl);
      lipAudioRef.current = audio;
      setLipAudioName(`${file.name} (${durationSec.toFixed(1)}s)`);
      setLipFrames(rig.frames);
      setLipProgress(0);
      setLipPlaying(false);
      onNotify(`Extracted ${rig.frames.length} lip-sync frames from ${file.name}.`);
    } catch (err) {
      onNotify(`Could not decode audio: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Draw waveform canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#100f0e';
    ctx.fillRect(0, 0, w, h);
    if (!lipFrames || lipFrames.length === 0) {
      ctx.fillStyle = '#6c655c';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload WAV/MP3 voice track for waveform lip-sync', w / 2, h / 2 + 4);
      return;
    }
    const barW = Math.max(1, w / lipFrames.length);
    for (let i = 0; i < lipFrames.length; i += 1) {
      const v = lipFrames[i].jawOpen;
      const barH = Math.max(2, v * (h - 10));
      const x = (i / lipFrames.length) * w;
      const past = i / lipFrames.length <= lipProgress;
      ctx.fillStyle = past ? '#e09f3e' : '#574f45';
      ctx.fillRect(x, (h - barH) / 2, Math.max(1, barW - 0.5), barH);
    }
  }, [lipFrames, lipProgress]);

  // Playhead sync loop for audio lip-sync
  useEffect(() => {
    if (!lipPlaying || !lipFrames || !lipAudioRef.current) return;
    const audio = lipAudioRef.current;
    let raf = 0;
    const tick = () => {
      if (audio.ended || audio.paused) {
        setLipPlaying(false);
        return;
      }
      const dur = Math.max(0.01, audio.duration || lipFrames.length / KUMSENYE_FPS);
      const frac = Math.min(1, audio.currentTime / dur);
      setLipProgress(frac);
      const frameIdx = Math.min(lipFrames.length - 1, Math.floor(audio.currentTime * KUMSENYE_FPS));
      const f = lipFrames[frameIdx];
      if (f) {
        setExpr((prev) => ({
          ...prev,
          jawOpen: f.jawOpen,
          smile: f.mouthWide * 0.6,
          browUp: f.browRaise,
          blink: f.blink,
        }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lipPlaying, lipFrames]);

  const toggleLipPlay = () => {
    const audio = lipAudioRef.current;
    if (!audio || !lipFrames) return;
    if (lipPlaying) {
      audio.pause();
      setLipPlaying(false);
    } else {
      if (audio.ended) audio.currentTime = 0;
      void audio.play();
      setLipPlaying(true);
    }
  };

  // Export validated GLB with embedded contract bone mapping
  const handleExportValidatedGlb = () => {
    const root = rootRef.current;
    if (!root) {
      onNotify('Load a character model before exporting.');
      return;
    }
    setExporting(true);
    root.userData.kumsenyeContract = {
      skeletonRecord: '24-bone-canon-v1',
      targetHeightM,
      mappedBones: boneMap,
      mappedCount: mappedBoneCount,
      morphCount: morphNames.length,
      checklistPassed: Boolean(hasHeadBone && hasNeckBone && mappedBoneCount >= 16),
      exportedAt: new Date().toISOString(),
    };

    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        setExporting(false);
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        const ext = result instanceof ArrayBuffer ? 'glb' : 'gltf';
        const slug = (activeSource?.label || 'character').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'character';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-validated.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
        onNotify(`Exported ${slug}-validated.${ext} (${mappedBoneCount}/24 bones mapped).`);
      },
      (err) => {
        setExporting(false);
        onNotify(`GLB export failed: ${err instanceof Error ? err.message : String(err)}`);
      },
      { binary: true }
    );
  };

  const handleLoadLocalFile = (file: File, rosterSlot?: string) => {
    if (rosterSlot) {
      setRosterFiles((prev) => ({ ...prev, [rosterSlot]: file }));
    }
    const ext = file.name.split('.').pop()?.toLowerCase();
    setActiveSource({
      label: rosterSlot ? `${rosterSlot} (${file.name})` : file.name,
      file,
      format: ext || 'glb',
    });
    onNotify(`Loaded ${file.name} into Rigging Studio.`);
  };

  return (
    <div className="flex h-[calc(100vh-61px)] w-full overflow-hidden bg-[#11100f]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,.fbx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadLocalFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.ogg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleAudioUpload(f);
          e.target.value = '';
        }}
      />

      {/* Left Cast & Roster Rail */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-white/8 bg-[#161412] overflow-y-auto">
        <div className="border-b border-white/8 p-4 space-y-2.5">
          <h1 className="font-display text-base font-semibold text-[#f0ebe3]">Rigging Room</h1>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-2 text-xs font-semibold text-[#14100d] hover:bg-[#eab159] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Character GLB / FBX
          </button>
        </div>

        <div className="border-b border-white/8 p-3 space-y-1">
          <div className="px-2 pb-1 text-[10px] font-medium text-[#7e766b]">
            Uploaded Rigs ({uploads.length})
          </div>
          {uploads.length === 0 ? (
            <div className="px-2 py-3 text-[11px] text-[#7c7469]">
              No models uploaded yet. Upload a GLB/FBX above or in Gallery.
            </div>
          ) : (
            uploads.map((u) => {
              const active = activeSource?.uploadedId === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setActiveSource({
                      label: u.name,
                      uploadedId: u.id,
                      format: u.format,
                      hasMissingTextures: u.hasMissingTextures,
                    });
                    if (onUploadFiles) void 0;
                  }}
                  className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#27221d] text-[#f4efe7] font-medium'
                      : 'text-[#aba398] hover:bg-white/[0.04] hover:text-[#f0ebe3]'
                  }`}
                >
                  <div className="truncate">{u.name}</div>
                  <div className="text-[10px] text-[#7f776c] capitalize">{u.category} · {u.format}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="p-3 space-y-1">
          <div className="px-2 pb-1 text-[10px] font-medium text-[#7e766b]">
            Import Roster Slots
          </div>
          {ROSTER_SLOTS.map((slot) => {
            const file = rosterFiles[slot];
            return (
              <div
                key={slot}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = Array.from(e.dataTransfer.files).find((x) =>
                    /\.(glb|gltf|fbx)$/i.test(x.name)
                  );
                  if (f) handleLoadLocalFile(f, slot);
                }}
                onClick={() => {
                  if (file) handleLoadLocalFile(file, slot);
                }}
                className={`flex items-center justify-between rounded-md border border-dashed px-2.5 py-1.5 text-[11px] transition-colors ${
                  file
                    ? 'border-[#73a87e]/45 bg-[#1b241d] text-[#cfe8d3] cursor-pointer'
                    : 'border-white/10 text-[#857d72]'
                }`}
              >
                <span className="truncate">{slot}</span>
                <span className="text-[10px] shrink-0 ml-2">
                  {file ? 'loaded' : 'drop'}
                </span>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center Viewport */}
      <section className="relative flex-1 min-w-0 bg-[#131110]">
        <div ref={mountRef} className="absolute inset-0" />

        <div className="pointer-events-none absolute left-5 top-5 z-10 space-y-1">
          <div className="font-display text-lg font-semibold text-[#f4efe7]">
            {activeSource ? activeSource.label : 'No character loaded'}
          </div>
          <div className="text-xs text-[#9c9488] tabular-nums">
            {activeSource
              ? `${mappedBoneCount}/24 contract bones · ${bones.length} total bones · ${morphNames.length} morphs${modelStats ? ` · ${modelStats.heightM.toFixed(2)} m tall` : ''}`
              : 'Import a GLB/FBX or pick one of your uploaded models on the left.'}
          </div>
        </div>

        <div className="absolute right-5 top-5 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSkeleton((v) => !v)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
              showSkeleton
                ? 'border-[#e09f3e]/50 bg-[#2a2219] text-[#f3cb89]'
                : 'border-white/12 bg-[#1a1714] text-[#d6cec2]'
            }`}
          >
            Skeleton
          </button>
          <button
            type="button"
            onClick={() => {
              if (!cameraRef.current || !controlsRef.current) return;
              cameraRef.current.position.set(1.7, 1.48, 2.9);
              controlsRef.current.target.set(0, 1.0, 0);
              controlsRef.current.update();
              requestRenderRef.current();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-[#1a1714] px-2.5 py-1.5 text-xs text-[#d6cec2] hover:bg-[#27221d] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={exporting || loading}
            onClick={handleExportValidatedGlb}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3.5 py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#e9ad53] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : 'Export Validated GLB'}
          </button>
        </div>

        {(loading || loadError) && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="max-w-sm rounded-md border border-white/12 bg-[#181512] px-4 py-3 text-xs text-[#f0ebe3]">
              {loading ? 'Loading character rig...' : `Load error: ${loadError}`}
            </div>
          </div>
        )}

        {/* Bottom Manual Acting Presets Bar */}
        <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-white/10 bg-[#181512] px-3 py-2 max-w-[94%]">
          <span className="pr-1.5 text-[10px] font-medium text-[#8a8277] whitespace-nowrap">
            Acting
          </span>
          {ACTING_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p)}
              className={`rounded px-2.5 py-1 text-[11px] whitespace-nowrap cursor-pointer transition-colors ${
                activePreset === p.id
                  ? 'bg-[#e09f3e] font-semibold text-[#14100d]'
                  : 'bg-[#100f0e] text-[#c2b9ad] hover:text-[#f5efe6]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      {/* Right Inspector: Checklist / 24-Bone Map / Expressions + Waveform Lip-Sync */}
      <aside className="flex w-80 shrink-0 flex-col border-l border-white/8 bg-[#161412]">
        <div className="grid grid-cols-3 border-b border-white/8 bg-[#11100f] p-1 gap-1">
          {([
            ['checklist', 'Checklist'],
            ['bones', '24 Bones'],
            ['face', 'Face & VO'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRightTab(key)}
              className={`rounded py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                rightTab === key
                  ? 'bg-[#27221d] text-[#f4efe7]'
                  : 'text-[#8c8478] hover:text-[#f0ebe3]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {rightTab === 'checklist' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-[#9b9286]">
                <span>Anchor Height</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step={0.05}
                    min={0.6}
                    max={2.4}
                    value={targetHeightM}
                    onChange={(e) => setTargetHeightM(Math.max(0.6, Math.min(2.4, Number(e.target.value) || 1.9)))}
                    className="w-16 rounded border border-white/10 bg-[#100f0e] px-2 py-0.5 text-right text-xs text-[#f0ebe3] tabular-nums"
                  />
                  <span>m</span>
                </div>
              </div>

              <div className="divide-y divide-white/6 border-t border-b border-white/8">
                {[
                  {
                    ok: Boolean(modelStats && Math.abs(modelStats.heightM - targetHeightM) < 0.08),
                    label: 'Normalize scale & origin (y = 0)',
                    detail: modelStats ? `Scale ×${modelStats.scaleApplied.toFixed(3)} → ${modelStats.heightM.toFixed(2)} m` : 'Pending',
                  },
                  {
                    ok: mappedBoneCount >= 16,
                    label: '24-bone naming map',
                    detail: `${mappedBoneCount} / 24 contract bones mapped`,
                  },
                  {
                    ok: Boolean(modelStats?.weights.clean),
                    label: 'Skin weights clean',
                    detail: modelStats?.weights.note ?? 'Pending',
                  },
                  {
                    ok: hasHeadBone && hasNeckBone && hasJawOrMorph,
                    label: 'Head / Neck / Jaw bones',
                    detail: `head ${hasHeadBone ? 'yes' : 'MISSING'} · neck ${hasNeckBone ? 'yes' : 'MISSING'} · jaw ${hasJawOrMorph ? 'yes' : 'MISSING'}`,
                  },
                  {
                    ok: (modelStats?.eyeBones.length ?? 0) > 0,
                    label: 'Eye bones',
                    detail: modelStats?.eyeBones.length ? `${modelStats.eyeBones.length} found` : 'None found',
                  },
                  {
                    ok: (modelStats?.fingerBones.length ?? 0) > 0,
                    label: 'Finger bones preserved',
                    detail: modelStats?.fingerBones.length ? `${modelStats.fingerBones.length} preserved` : 'None found',
                  },
                  {
                    ok: morphChecklist.every((m) => m.matched.length > 0),
                    label: 'Morphs (jaw/smile/frown/brow/blink/cheek)',
                    detail: `${morphChecklist.filter((m) => m.matched.length > 0).length} / 6 groups present`,
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-start gap-2.5 py-2.5">
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                        item.ok
                          ? 'bg-[#223326] text-[#83c490]'
                          : 'bg-[#33221d] text-[#e09f3e]'
                      }`}
                    >
                      {item.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-[#ede7dd]">{item.label}</div>
                      <div className="mt-0.5 text-[10px] text-[#8b8378] tabular-nums">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'bones' && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9b9286] pb-1">
                Contract bones mapped to imported armature ({mappedBoneCount}/24).
              </div>
              {BODY_TRACKED_BONES.map((cb) => (
                <div key={cb} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="font-mono-tabular text-[10px] text-[#e6dfd4] shrink-0 w-24 truncate">
                    {cb}
                  </span>
                  <select
                    value={boneMap[cb] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBoneMap((prev) => {
                        const next = { ...prev };
                        if (!val) delete next[cb];
                        else next[cb] = val;
                        return next;
                      });
                    }}
                    className="min-w-0 flex-1 rounded border border-white/10 bg-[#100f0e] px-2 py-1 text-[10px] text-[#d6cec2]"
                  >
                    <option value="">Unmapped</option>
                    {bones.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {rightTab === 'face' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#e8e1d7]">Expression Sliders</span>
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(ACTING_PRESETS[0])}
                    className="text-[10px] text-[#e09f3e] hover:underline cursor-pointer"
                  >
                    Zero all
                  </button>
                </div>
                {([
                  ['jawOpen', 'Jaw Open'],
                  ['smile', 'Smile'],
                  ['frown', 'Frown'],
                  ['browUp', 'Brow Raise'],
                  ['browFurrow', 'Brow Furrow'],
                  ['blink', 'Blink'],
                  ['cheekPuff', 'Cheek Puff'],
                ] as const).map(([key, label]) => {
                  const hasMorph = morphNames.some((m) =>
                    MORPH_CHANNEL_PATTERNS[key].some((re) => re.test(m))
                  );
                  const driverNote = hasMorph
                    ? 'morph'
                    : key === 'jawOpen' && modelStats?.jawBone
                      ? 'bone'
                      : 'missing';
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#d6cec2]">{label}</span>
                        <span className="font-mono-tabular text-[10px] text-[#8d857a]">
                          {driverNote} · {expr[key].toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={expr[key]}
                        onChange={(e) =>
                          setExpr((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-white/8 pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#e8e1d7]">
                    Audio Waveform Lip-Sync
                  </span>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded border border-white/12 bg-[#1e1b18] px-2 py-1 text-[10px] text-[#ece6dc] hover:bg-[#2a2520] cursor-pointer"
                  >
                    <FileAudio className="h-3 w-3 text-[#e09f3e]" />
                    Load Audio
                  </button>
                </div>
                <canvas
                  ref={waveformCanvasRef}
                  width={260}
                  height={56}
                  className="w-full rounded border border-white/10 bg-[#100f0e]"
                />
                {lipAudioName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-[#9b9286]">{lipAudioName}</span>
                    <button
                      type="button"
                      onClick={toggleLipPlay}
                      className="inline-flex items-center gap-1 rounded bg-[#e09f3e] px-2.5 py-1 text-[10px] font-semibold text-[#14100d] cursor-pointer"
                    >
                      {lipPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {lipPlaying ? 'Pause' : 'Test Talk'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
