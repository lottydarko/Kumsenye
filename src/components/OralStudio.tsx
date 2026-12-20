import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Download,
  Eye,
  EyeOff,
  Play,
  RotateCcw,
  Scissors,
  Square,
  Upload,
} from 'lucide-react';
import {
  buildOralRigHandle,
  evaluateTongueContact,
  type OralRigHandle,
} from '../lib/oralGeometry';
import {
  DEFAULT_ORAL_RIG,
  ENAMEL_PALETTES,
  GUM_PALETTES,
  LOWER_SLOTS,
  TEETH_PRESETS,
  TONGUE_PRESETS,
  UPPER_SLOTS,
  loadOralRig,
  saveOralRig,
  validateOralRigImport,
  type EnamelFinish,
  type GumShade,
  type OralRigConfig,
  type TonguePosture,
  type ToothOverride,
} from '../types/oralRig';

type OralPanelTab = 'teeth' | 'tongue' | 'mount';
type CameraPresetKey = 'front' | 'three-quarter' | 'sagittal' | 'upper' | 'lower' | 'occlusal';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number]; cutaway?: boolean }
> = {
  front: { label: 'Front', pos: [0, 4, 108], target: [0, -2, -12], cutaway: false },
  'three-quarter': { label: '3/4', pos: [74, 24, 82], target: [0, -2, -16], cutaway: false },
  sagittal: { label: 'Side Cut', pos: [-112, 6, -18], target: [0, -1, -18], cutaway: true },
  upper: { label: 'Upper', pos: [0, -88, 12], target: [0, 4, -20], cutaway: false },
  lower: { label: 'Lower', pos: [0, 88, 22], target: [0, -8, -18], cutaway: false },
  occlusal: { label: 'Top', pos: [0, 108, 4], target: [0, 0, -20], cutaway: false },
};

const TONGUE_SWATCHES = [
  { label: 'Natural Rose', hex: '#b85c62' },
  { label: 'Deep Velvet', hex: '#943f48' },
  { label: 'Pale Coral', hex: '#cf7d80' },
  { label: 'Muted Film', hex: '#8c4b50' },
];

const SPEECH_SEQUENCE: { label: string; jawDeg: number; posture: Partial<TonguePosture> }[] = [
  { label: 'Rest /M/', jawDeg: 0.0, posture: { tipX: 0, tipY: -0.78, tipZ: -0.45, bladeLift: 0.08, dorsumLift: 0.14, rootLift: 0.18, curl: 0.0, cup: 0.08 } },
  { label: '/ɑ/ "ah"', jawDeg: 11.5, posture: { tipX: 0, tipY: -0.62, tipZ: -0.15, bladeLift: 0.06, dorsumLift: 0.12, rootLift: 0.28, curl: -0.12, cup: 0.28 } },
  { label: '/l/ "la"', jawDeg: 7.5, posture: { tipX: 0, tipY: 0.94, tipZ: 0.05, bladeLift: 0.42, dorsumLift: 0.2, rootLift: 0.3, curl: 0.35, cup: 0.0 } },
  { label: '/i/ "ee"', jawDeg: 3.4, posture: { tipX: 0, tipY: 0.12, tipZ: -0.05, bladeLift: 0.72, dorsumLift: 0.78, rootLift: 0.32, curl: -0.08, cup: 0.22 } },
  { label: '/θ/ "th"', jawDeg: 4.5, posture: { tipX: 0, tipY: 0.18, tipZ: 0.64, bladeLift: 0.4, dorsumLift: 0.22, rootLift: 0.12, curl: 0.0, cup: 0.05 } },
  { label: '/s/ "ss"', jawDeg: 2.4, posture: { tipX: 0, tipY: 0.54, tipZ: 0.12, bladeLift: 0.78, dorsumLift: 0.44, rootLift: 0.2, curl: 0.04, cup: 0.9 } },
  { label: '/u/ "oo"', jawDeg: 4.8, posture: { tipX: 0, tipY: -0.25, tipZ: -0.45, bladeLift: 0.18, dorsumLift: 0.62, rootLift: 0.78, curl: -0.18, cup: 0.15 } },
  { label: '/k/ "ka"', jawDeg: 6.2, posture: { tipX: 0, tipY: -0.45, tipZ: -0.48, bladeLift: 0.1, dorsumLift: 0.58, rootLift: 0.96, curl: -0.25, cup: 0.1 } },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  signed?: boolean;
  decimals?: number;
  onChange: (v: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  signed = false,
  decimals = 1,
  onChange,
}: SliderRowProps) {
  const formatted = `${signed && value > 0 ? '+' : ''}${value.toFixed(decimals)}${unit}`;
  return (
    <div className="flex items-center gap-2.5 text-[11px]">
      <span className="w-[82px] shrink-0 text-[#a1a7b3] truncate">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider flex-1"
      />
      <span className="w-12 shrink-0 text-right font-mono-tabular text-[#eceef0]">{formatted}</span>
    </div>
  );
}

interface OralStudioProps {
  onNotify?: (msg: string) => void;
}

export function OralStudio({ onNotify }: OralStudioProps) {
  const [rig, setRig] = useState<OralRigConfig>(() => loadOralRig());
  const [panelTab, setPanelTab] = useState<OralPanelTab>('teeth');
  const [selectedToothKey, setSelectedToothKey] = useState<string | null>(null);
  const [jawPreviewDeg, setJawPreviewDeg] = useState(5.5);
  const [speechPlaying, setSpeechPlaying] = useState(false);
  const [activePhonemeLabel, setActivePhonemeLabel] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<OralRigConfig>(rig);
  const jawRef = useRef<number>(jawPreviewDeg);
  const selectedKeyRef = useRef<string | null>(selectedToothKey);
  const speechPlayingRef = useRef<boolean>(speechPlaying);
  const animTongueRef = useRef<TonguePosture>(rig.tongue);
  const animJawRef = useRef<number>(jawPreviewDeg);
  const handleRef = useRef<OralRigHandle | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const lastPhonemeRef = useRef<string | null>(null);

  rigRef.current = rig;
  jawRef.current = jawPreviewDeg;
  selectedKeyRef.current = selectedToothKey;
  speechPlayingRef.current = speechPlaying;

  // Persist every edit immediately so MocapStudio's VSplatStage stays live in sync
  const updateRig = useCallback((updater: (prev: OralRigConfig) => OralRigConfig) => {
    setRig((prev) => {
      const next = updater(prev);
      saveOralRig(next);
      return next;
    });
  }, []);

  const updateTeeth = useCallback(
    (patch: Partial<OralRigConfig['teeth']>) => {
      updateRig((prev) => ({
        ...prev,
        teeth: { ...prev.teeth, ...patch },
      }));
    },
    [updateRig]
  );

  const updateTongue = useCallback(
    (patch: Partial<TonguePosture>) => {
      updateRig((prev) => ({
        ...prev,
        tongue: { ...prev.tongue, ...patch },
      }));
    },
    [updateRig]
  );

  const updateMount = useCallback(
    (patch: Partial<OralRigConfig['mount']>) => {
      updateRig((prev) => ({
        ...prev,
        mount: { ...prev.mount, ...patch },
      }));
    },
    [updateRig]
  );

  const updateToothOverride = useCallback(
    (key: string, patch: Partial<ToothOverride>) => {
      const isUpper = key.startsWith('U-');
      updateRig((prev) => {
        const bucket = isUpper ? 'upperOverrides' : 'lowerOverrides';
        const cur = prev.teeth[bucket][key] ?? {};
        return {
          ...prev,
          teeth: {
            ...prev.teeth,
            [bucket]: {
              ...prev.teeth[bucket],
              [key]: { ...cur, ...patch },
            },
          },
        };
      });
    },
    [updateRig]
  );

  const resetToothOverride = useCallback(
    (key: string) => {
      const isUpper = key.startsWith('U-');
      updateRig((prev) => {
        const bucket = isUpper ? 'upperOverrides' : 'lowerOverrides';
        const copy = { ...prev.teeth[bucket] };
        delete copy[key];
        return {
          ...prev,
          teeth: {
            ...prev.teeth,
            [bucket]: copy,
          },
        };
      });
    },
    [updateRig]
  );

  const applyCameraPreset = useCallback(
    (key: CameraPresetKey) => {
      const p = CAMERA_PRESETS[key];
      targetCamPosRef.current = new THREE.Vector3(...p.pos);
      targetLookAtRef.current = new THREE.Vector3(...p.target);
      if (typeof p.cutaway === 'boolean') {
        updateRig((prev) => ({ ...prev, cutawayMode: Boolean(p.cutaway) }));
      }
    },
    [updateRig]
  );

  // Initialize Three.js Studio Viewport
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#111214');
    scene.fog = new THREE.FogExp2('#111214', 0.0028);

    const camera = new THREE.PerspectiveCamera(34, width / height, 1, 600);
    camera.position.set(74, 24, 82);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, -2, -16);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 42;
    controls.maxDistance = 240;
    controls.update();
    controlsRef.current = controls;

    // Cancel preset lerp on manual orbit drag
    const cancelLerp = () => {
      targetCamPosRef.current = null;
      targetLookAtRef.current = null;
    };
    controls.addEventListener('start', cancelLerp);

    // Three-point studio lighting (warm key + cool fill + sharp rim)
    const hemi = new THREE.HemisphereLight('#dce7f5', '#2a1d1c', 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2dc', 2.45);
    keyLight.position.set(60, 85, 95);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 260;
    const d = 55;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#9bc4ea', 0.95);
    fillLight.position.set(-75, 18, 65);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#e8b878', 1.15);
    rimLight.position.set(-15, 45, -105);
    scene.add(rimLight);

    // Subtle dark oral cavity reference grid + occlusal plane ring
    const floorGrid = new THREE.PolarGridHelper(54, 12, 6, 48, 0x262932, 0x1d2027);
    floorGrid.position.set(0, -34, -18);
    scene.add(floorGrid);

    const midlineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -28, 12),
      new THREE.Vector3(0, 28, 12),
    ]);
    const midline = new THREE.Line(
      midlineGeo,
      new THREE.LineBasicMaterial({ color: 0x5eb8e0, transparent: true, opacity: 0.22 })
    );
    scene.add(midline);

    // Build shared procedural teeth + gum + tongue handle
    const handle = buildOralRigHandle({ enablePicking: true, xrayMode: false });
    scene.add(handle.root);
    handleRef.current = handle;
    handle.update(rigRef.current, jawRef.current, rigRef.current.tongue, selectedKeyRef.current);

    // Click raycaster for individual tooth selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meshes = Array.from(handle.toothMeshes.values()).filter((m) => m.visible);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const key = hits[0].object.userData?.toothKey as string | undefined;
        if (key) {
          setSelectedToothKey((prev) => (prev === key ? null : key));
          setPanelTab('teeth');
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const clock = new THREE.Clock();
    let speechElapsed = 0;
    let rafId = 0;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);

      if (targetCamPosRef.current && targetLookAtRef.current) {
        camera.position.lerp(targetCamPosRef.current, Math.min(1, dt * 7.5));
        controls.target.lerp(targetLookAtRef.current, Math.min(1, dt * 7.5));
        if (
          camera.position.distanceTo(targetCamPosRef.current) < 0.25 &&
          controls.target.distanceTo(targetLookAtRef.current) < 0.25
        ) {
          targetCamPosRef.current = null;
          targetLookAtRef.current = null;
        }
      }
      controls.update();

      const curRig = rigRef.current;
      let targetJaw = jawRef.current;
      let targetTongue = curRig.tongue;

      if (speechPlayingRef.current) {
        speechElapsed += dt;
        const stepDur = 0.85;
        const idx = Math.floor(speechElapsed / stepDur) % SPEECH_SEQUENCE.length;
        const seq = SPEECH_SEQUENCE[idx];
        targetJaw = seq.jawDeg;
        targetTongue = { ...curRig.tongue, ...seq.posture };
        if (lastPhonemeRef.current !== seq.label) {
          lastPhonemeRef.current = seq.label;
          setActivePhonemeLabel(seq.label);
        }
      } else if (lastPhonemeRef.current !== null) {
        lastPhonemeRef.current = null;
        setActivePhonemeLabel(null);
      }

      // Smoothly interpolate animated tongue & jaw transitions
      const k = Math.min(1, dt * 10);
      animJawRef.current = lerp(animJawRef.current, targetJaw, k);
      const prevT = animTongueRef.current;
      animTongueRef.current = {
        ...targetTongue,
        tipX: lerp(prevT.tipX, targetTongue.tipX, k),
        tipY: lerp(prevT.tipY, targetTongue.tipY, k),
        tipZ: lerp(prevT.tipZ, targetTongue.tipZ, k),
        bladeLift: lerp(prevT.bladeLift, targetTongue.bladeLift, k),
        dorsumLift: lerp(prevT.dorsumLift, targetTongue.dorsumLift, k),
        rootLift: lerp(prevT.rootLift, targetTongue.rootLift, k),
        curl: lerp(prevT.curl, targetTongue.curl, k),
        cup: lerp(prevT.cup, targetTongue.cup, k),
        width: lerp(prevT.width, targetTongue.width, k),
        thickness: lerp(prevT.thickness, targetTongue.thickness, k),
        length: lerp(prevT.length, targetTongue.length, k),
      };

      handle.update(curRig, animJawRef.current, animTongueRef.current, selectedKeyRef.current);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    let resizeRaf = 0;
    let lastW = 0;
    let lastH = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      controls.removeEventListener('start', cancelLerp);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      handle.dispose();
      midlineGeo.dispose();
      (midline.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const contactReport = useMemo(
    () => evaluateTongueContact(rig.tongue, rig.teeth, jawPreviewDeg),
    [rig.tongue, rig.teeth, jawPreviewDeg]
  );

  const selectedSlot = useMemo(
    () => [...UPPER_SLOTS, ...LOWER_SLOTS].find((s) => s.key === selectedToothKey) ?? null,
    [selectedToothKey]
  );

  const selectedOverride: ToothOverride = useMemo(() => {
    if (!selectedSlot) return {};
    const bucket = selectedSlot.arch === 'upper' ? rig.teeth.upperOverrides : rig.teeth.lowerOverrides;
    return bucket[selectedSlot.key] ?? {};
  }, [rig.teeth.lowerOverrides, rig.teeth.upperOverrides, selectedSlot]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(rig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kumsenye-oral-${rig.teeth.presetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Exported kumsenye-oral-${rig.teeth.presetId}.json`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const parsed = JSON.parse(await file.text());
      const validated = validateOralRigImport(parsed);
      if (!validated) {
        onNotify?.('Invalid oral rig JSON. Expected app: "kumsenye-oral".');
        return;
      }
      setRig(validated);
      saveOralRig(validated);
      onNotify?.(`Loaded oral rig from ${file.name}.`);
    } catch {
      onNotify?.('Could not parse JSON file.');
    }
  };

  const handleResetAll = () => {
    setRig(DEFAULT_ORAL_RIG);
    saveOralRig(DEFAULT_ORAL_RIG);
    setSelectedToothKey(null);
    setJawPreviewDeg(5.5);
    setSpeechPlaying(false);
    applyCameraPreset('three-quarter');
    onNotify?.('Reset teeth and tongue rig to natural defaults.');
  };

  return (
    <div className="relative h-[calc(100vh-57px)] w-full overflow-hidden bg-[#111214]">
      <input
        ref={importInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImportJson}
      />

      {/* Full-viewport 3D Oral Cavity Canvas */}
      <div ref={mountRef} className="absolute inset-0 right-0 lg:right-[316px]" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#111214]/90 text-sm text-[#a1a7b3]">
          WebGL context lost — restoring oral viewport…
        </div>
      )}

      {/* Subtle framing scrims */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-72 bg-gradient-to-r from-[#111214]/70 to-transparent" />

      {/* Top-Left Title & Live Posture Readout */}
      <div className="pointer-events-none absolute top-6 left-7 max-w-sm space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#eceef0] leading-none">
          Oral Builder
        </h1>
        <p className="text-xs text-[#a1a7b3]">
          28 sculpted teeth · articulated tongue · live sync to Mocap stage
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-[#707784] pt-0.5">
          <span className="text-[#e09f3e]">
            {activePhonemeLabel ?? contactReport.zone}
          </span>
          <span aria-hidden="true">·</span>
          <span>Jaw {jawPreviewDeg.toFixed(1)}°</span>
          <span aria-hidden="true">·</span>
          <span>Tip {contactReport.protrusionMm > 0 ? `+${contactReport.protrusionMm}` : contactReport.protrusionMm} mm</span>
        </div>
      </div>

      {/* Bottom-Left Camera Presets, Jaw Slider & Reference Toggles */}
      <div className="pointer-events-auto absolute bottom-6 left-7 right-7 lg:right-[344px] flex flex-col gap-3 max-w-2xl">
        <div className="flex items-center gap-3 max-w-md text-xs">
          <button
            type="button"
            onClick={() => setSpeechPlaying((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              speechPlaying
                ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                : 'border-white/12 bg-black/40 backdrop-blur-sm text-[#eceef0] hover:border-[#e09f3e]/50'
            }`}
          >
            {speechPlaying ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {speechPlaying ? 'Stop Speech' : 'Test Speech'}
          </button>

          <span className="text-[#a1a7b3] whitespace-nowrap shrink-0">Jaw Open</span>
          <input
            type="range"
            min={0}
            max={15}
            step={0.1}
            value={jawPreviewDeg}
            onChange={(e) => {
              setSpeechPlaying(false);
              setJawPreviewDeg(Number(e.target.value));
            }}
            className="studio-slider flex-1"
          />
          <span
            className={`font-mono-tabular w-12 text-right whitespace-nowrap shrink-0 ${
              jawPreviewDeg > 12 ? 'text-[#e09f3e]' : 'text-[#eceef0]'
            }`}
          >
            {jawPreviewDeg.toFixed(1)}°
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center rounded-md border border-white/10 bg-black/40 backdrop-blur-sm p-0.5">
            {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyCameraPreset(key)}
                className="rounded px-2.5 py-1 text-[11px] font-medium text-[#a1a7b3] hover:bg-white/[0.08] hover:text-[#eceef0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {CAMERA_PRESETS[key].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => updateRig((p) => ({ ...p, cutawayMode: !p.cutawayMode }))}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              rig.cutawayMode
                ? 'border-[#5EB8E0]/60 bg-[#5EB8E0]/15 text-[#5EB8E0]'
                : 'border-white/10 bg-black/40 text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
          >
            <Scissors className="h-3 w-3" />
            Cutaway
          </button>

          <button
            type="button"
            onClick={() => updateRig((p) => ({ ...p, showPalateGuide: !p.showPalateGuide }))}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              rig.showPalateGuide
                ? 'border-[#5EB8E0]/60 bg-[#5EB8E0]/15 text-[#5EB8E0]'
                : 'border-white/10 bg-black/40 text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
          >
            Palate
          </button>

          <button
            type="button"
            onClick={() => updateRig((p) => ({ ...p, showLipGuide: !p.showLipGuide }))}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              rig.showLipGuide
                ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#e09f3e]'
                : 'border-white/10 bg-black/40 text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
          >
            Lip Ring
          </button>

          <span className="text-[11px] text-[#707784] ml-1 hidden sm:inline">
            Click any tooth in 3D to sculpt
          </span>
        </div>
      </div>

      {/* Right Studio Sculpting Rail */}
      <aside className="absolute top-0 right-0 bottom-0 w-full max-w-[316px] border-l border-white/8 bg-[#15171b]/95 backdrop-blur-md flex flex-col">
        {/* Segmented Mode Tabs */}
        <div className="p-3.5 border-b border-white/8 space-y-3">
          <div className="grid grid-cols-3 rounded-md border border-white/10 bg-white/[0.03] p-0.5 text-xs">
            {(
              [
                { id: 'teeth', label: 'Teeth' },
                { id: 'tongue', label: 'Tongue' },
                { id: 'mount', label: 'Mount' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPanelTab(t.id)}
                className={`rounded py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  panelTab === t.id
                    ? 'bg-white/[0.1] text-[#eceef0]'
                    : 'text-[#707784] hover:text-[#eceef0]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Inspector Controls */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {panelTab === 'teeth' && (
            <>
              {/* Arch Presets */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#eceef0]">Arch Presets</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TEETH_PRESETS.map((preset) => {
                    const active = rig.teeth.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.note}
                        onClick={() => {
                          setSelectedToothKey(null);
                          updateTeeth({ presetId: preset.id, ...preset.patch });
                        }}
                        className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'border-[#e09f3e]/65 bg-[#e09f3e]/12 text-[#e09f3e]'
                            : 'border-white/10 bg-white/[0.02] text-[#a1a7b3] hover:text-[#eceef0] hover:border-white/20'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Finish & Gum Shade */}
              <div className="space-y-2.5 pt-3 border-t border-white/8">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#eceef0]">Enamel Finish</span>
                  <span className="text-[11px] text-[#707784]">
                    {ENAMEL_PALETTES[rig.teeth.enamelFinish].label}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {(Object.keys(ENAMEL_PALETTES) as EnamelFinish[]).map((fin) => {
                    const active = rig.teeth.enamelFinish === fin;
                    return (
                      <button
                        key={fin}
                        type="button"
                        title={ENAMEL_PALETTES[fin].label}
                        onClick={() => updateTeeth({ enamelFinish: fin })}
                        className={`h-7 flex-1 rounded border transition-transform cursor-pointer ${
                          active ? 'border-[#e09f3e] scale-[1.04]' : 'border-white/15 hover:border-white/35'
                        }`}
                        style={{ backgroundColor: ENAMEL_PALETTES[fin].color }}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-[#eceef0]">Gum Shade</span>
                  <span className="text-[11px] text-[#707784]">
                    {GUM_PALETTES[rig.teeth.gumShade].label}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {(Object.keys(GUM_PALETTES) as GumShade[]).map((g) => {
                    const active = rig.teeth.gumShade === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        title={GUM_PALETTES[g].label}
                        onClick={() => updateTeeth({ gumShade: g })}
                        className={`h-6 flex-1 rounded border transition-transform cursor-pointer ${
                          active ? 'border-[#e09f3e] scale-[1.04]' : 'border-white/15 hover:border-white/35'
                        }`}
                        style={{ backgroundColor: GUM_PALETTES[g].color }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Arch Geometry & Bite */}
              <div className="space-y-2.5 pt-3 border-t border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Arch &amp; Bite</div>
                <SliderRow label="Arch Width" value={rig.teeth.archWidthMm} min={50} max={72} step={0.5} unit=" mm" onChange={(v) => updateTeeth({ archWidthMm: v })} />
                <SliderRow label="Arch Depth" value={rig.teeth.archDepthMm} min={34} max={54} step={0.5} unit=" mm" onChange={(v) => updateTeeth({ archDepthMm: v })} />
                <SliderRow label="Smile Curve" value={rig.teeth.curveOfSpeeMm} min={-3} max={5} step={0.1} unit=" mm" signed onChange={(v) => updateTeeth({ curveOfSpeeMm: v })} />
                <SliderRow label="Overbite" value={rig.teeth.overbiteMm} min={0} max={6} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ overbiteMm: v })} />
                <SliderRow label="Overjet" value={rig.teeth.overjetMm} min={0} max={7} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ overjetMm: v })} />
                <SliderRow label="Tooth Height" value={rig.teeth.toothHeightMm} min={6.5} max={13.5} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ toothHeightMm: v })} />
                <SliderRow label="Tooth Width" value={rig.teeth.toothWidthScale} min={0.78} max={1.22} step={0.01} unit="×" decimals={2} onChange={(v) => updateTeeth({ toothWidthScale: v })} />
                <SliderRow label="Thickness" value={rig.teeth.enamelThickness} min={0.75} max={1.35} step={0.01} unit="×" decimals={2} onChange={(v) => updateTeeth({ enamelThickness: v })} />
                <SliderRow label="Gum Show" value={rig.teeth.gumShowMm} min={2.5} max={9.0} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ gumShowMm: v })} />
                <SliderRow label="Midline Gap" value={rig.teeth.diastemaMm} min={0} max={4.5} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ diastemaMm: v })} />
                <SliderRow label="Canine Length" value={rig.teeth.canineLengthMm} min={0} max={5.5} step={0.1} unit=" mm" onChange={(v) => updateTeeth({ canineLengthMm: v })} />
                <SliderRow label="Lateral Step" value={rig.teeth.lateralStepMm} min={-1.5} max={2.0} step={0.05} unit=" mm" signed decimals={2} onChange={(v) => updateTeeth({ lateralStepMm: v })} />
                <SliderRow label="Irregularity" value={rig.teeth.irregularity} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTeeth({ irregularity: v })} />
              </div>

              {/* 28-Tooth Individual Picker */}
              <div className="space-y-2 pt-3 border-t border-white/8">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#eceef0]">Individual Tooth</span>
                  {selectedSlot && (
                    <button
                      type="button"
                      onClick={() => setSelectedToothKey(null)}
                      className="text-[11px] text-[#707784] hover:text-[#eceef0] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-14 gap-0.5">
                    {UPPER_SLOTS.map((slot) => {
                      const ov = rig.teeth.upperOverrides[slot.key];
                      const active = selectedToothKey === slot.key;
                      const hidden = ov?.visible === false;
                      return (
                        <button
                          key={slot.key}
                          type="button"
                          title={slot.label}
                          onClick={() => setSelectedToothKey(active ? null : slot.key)}
                          className={`h-6 rounded-sm text-[8px] font-mono-tabular cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#e09f3e] text-[#111214] font-semibold'
                              : hidden
                                ? 'bg-white/[0.03] text-[#555a64] line-through'
                                : ov && Object.keys(ov).length > 0
                                  ? 'bg-[#5EB8E0]/25 text-[#88cef0]'
                                  : 'bg-white/[0.08] text-[#a1a7b3] hover:bg-white/[0.16]'
                          }`}
                        >
                          {slot.position}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-14 gap-0.5">
                    {LOWER_SLOTS.map((slot) => {
                      const ov = rig.teeth.lowerOverrides[slot.key];
                      const active = selectedToothKey === slot.key;
                      const hidden = ov?.visible === false;
                      return (
                        <button
                          key={slot.key}
                          type="button"
                          title={slot.label}
                          onClick={() => setSelectedToothKey(active ? null : slot.key)}
                          className={`h-6 rounded-sm text-[8px] font-mono-tabular cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#e09f3e] text-[#111214] font-semibold'
                              : hidden
                                ? 'bg-white/[0.03] text-[#555a64] line-through'
                                : ov && Object.keys(ov).length > 0
                                  ? 'bg-[#5EB8E0]/25 text-[#88cef0]'
                                  : 'bg-white/[0.08] text-[#a1a7b3] hover:bg-white/[0.16]'
                          }`}
                        >
                          {slot.position}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono-tabular text-[#707784] pt-0.5">
                    <span>Right</span>
                    <span>Upper / Lower</span>
                    <span>Left</span>
                  </div>
                </div>

                {selectedSlot && (
                  <div className="space-y-2.5 pt-2.5 border-t border-white/6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#e09f3e] truncate">
                        {selectedSlot.label}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateToothOverride(selectedSlot.key, {
                              visible: selectedOverride.visible === false,
                            })
                          }
                          title={selectedOverride.visible === false ? 'Show tooth' : 'Hide (missing tooth)'}
                          className="text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
                        >
                          {selectedOverride.visible === false ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => resetToothOverride(selectedSlot.key)}
                          className="text-[10px] text-[#707784] hover:text-[#eceef0] cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>

                    <SliderRow label="Height" value={selectedOverride.heightScale ?? 1} min={0.6} max={1.5} step={0.02} unit="×" decimals={2} onChange={(v) => updateToothOverride(selectedSlot.key, { heightScale: v })} />
                    <SliderRow label="Width" value={selectedOverride.widthScale ?? 1} min={0.6} max={1.4} step={0.02} unit="×" decimals={2} onChange={(v) => updateToothOverride(selectedSlot.key, { widthScale: v })} />
                    <SliderRow label="Vertical" value={selectedOverride.offsetY ?? 0} min={-3} max={3} step={0.1} unit=" mm" signed onChange={(v) => updateToothOverride(selectedSlot.key, { offsetY: v })} />
                    <SliderRow label="Out / In" value={selectedOverride.offsetZ ?? 0} min={-3} max={3} step={0.1} unit=" mm" signed onChange={(v) => updateToothOverride(selectedSlot.key, { offsetZ: v })} />
                    <SliderRow label="Tilt" value={selectedOverride.tiltDeg ?? 0} min={-25} max={25} step={1} unit="°" signed decimals={0} onChange={(v) => updateToothOverride(selectedSlot.key, { tiltDeg: v })} />
                    <SliderRow label="Twist" value={selectedOverride.yawDeg ?? 0} min={-35} max={35} step={1} unit="°" signed decimals={0} onChange={(v) => updateToothOverride(selectedSlot.key, { yawDeg: v })} />

                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-[#707784] mr-1">Cap</span>
                      <button
                        type="button"
                        onClick={() => updateToothOverride(selectedSlot.key, { finishOverride: null })}
                        className={`rounded border px-2 py-0.5 text-[10px] cursor-pointer ${
                          !selectedOverride.finishOverride
                            ? 'border-[#e09f3e]/60 text-[#e09f3e]'
                            : 'border-white/10 text-[#707784]'
                        }`}
                      >
                        Match
                      </button>
                      {(['porcelain', 'gold', 'warm-aged'] as EnamelFinish[]).map((fin) => (
                        <button
                          key={fin}
                          type="button"
                          onClick={() => updateToothOverride(selectedSlot.key, { finishOverride: fin })}
                          className={`h-5 w-6 rounded border cursor-pointer ${
                            selectedOverride.finishOverride === fin
                              ? 'border-[#e09f3e]'
                              : 'border-white/15'
                          }`}
                          title={ENAMEL_PALETTES[fin].label}
                          style={{ backgroundColor: ENAMEL_PALETTES[fin].color }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {panelTab === 'tongue' && (
            <>
              {/* Live Contact & Posture Summary */}
              <div className="space-y-1.5 border-b border-white/8 pb-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#eceef0]">{contactReport.zone}</span>
                  <span className="text-[10px] font-mono-tabular text-[#5EB8E0]">
                    Ridge {contactReport.tipClearanceMm > 0 ? `${contactReport.tipClearanceMm}` : '0.0'} mm
                  </span>
                </div>
                <p className="text-[11px] text-[#707784] leading-snug">{contactReport.note}</p>
                <div className="flex items-center gap-3 text-[10px] font-mono-tabular text-[#a1a7b3] pt-0.5">
                  <span>Palate {contactReport.palateSealMm > 0 ? `${contactReport.palateSealMm}` : '0.0'} mm</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Incisor {contactReport.protrusionMm > 0 ? `+${contactReport.protrusionMm}` : contactReport.protrusionMm} mm
                  </span>
                </div>
              </div>

              {/* Phoneme & Resting Posture Presets */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#eceef0]">Posture Presets</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TONGUE_PRESETS.map((p) => {
                    const active = rig.tongue.presetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        title={p.note}
                        onClick={() => {
                          setSpeechPlaying(false);
                          setJawPreviewDeg(p.jawPreviewDeg);
                          updateTongue({ presetId: p.id, ...p.posture });
                        }}
                        className={`rounded-md border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#e09f3e]/65 bg-[#e09f3e]/12 text-[#e09f3e]'
                            : 'border-white/10 bg-white/[0.02] text-[#a1a7b3] hover:text-[#eceef0] hover:border-white/20'
                        }`}
                      >
                        <div className="text-[11px] font-medium truncate">{p.label}</div>
                        <div className="text-[10px] text-[#707784] font-mono-tabular truncate">{p.phoneme}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Placement Sliders */}
              <div className="space-y-2.5 pt-3 border-t border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Tip Placement</div>
                <SliderRow label="Tip Left/Right" value={rig.tongue.tipX} min={-1} max={1} step={0.02} signed decimals={2} onChange={(v) => updateTongue({ tipX: v })} />
                <SliderRow label="Tip Height" value={rig.tongue.tipY} min={-1} max={1} step={0.02} signed decimals={2} onChange={(v) => updateTongue({ tipY: v })} />
                <SliderRow label="Retract / Out" value={rig.tongue.tipZ} min={-1} max={1} step={0.02} signed decimals={2} onChange={(v) => updateTongue({ tipZ: v })} />
                <SliderRow label="Tip Curl" value={rig.tongue.curl} min={-1} max={1} step={0.02} signed decimals={2} onChange={(v) => updateTongue({ curl: v })} />
              </div>

              {/* Arch & Shape */}
              <div className="space-y-2.5 pt-3 border-t border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Arch &amp; Contour</div>
                <SliderRow label="Blade Lift" value={rig.tongue.bladeLift} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTongue({ bladeLift: v })} />
                <SliderRow label="Dorsum Arch" value={rig.tongue.dorsumLift} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTongue({ dorsumLift: v })} />
                <SliderRow label="Root / Velar" value={rig.tongue.rootLift} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTongue({ rootLift: v })} />
                <SliderRow label="Cup / Groove" value={rig.tongue.cup} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTongue({ cup: v })} />
                <SliderRow label="Width" value={rig.tongue.width} min={0.65} max={1.35} step={0.01} unit="×" decimals={2} onChange={(v) => updateTongue({ width: v })} />
                <SliderRow label="Thickness" value={rig.tongue.thickness} min={0.65} max={1.35} step={0.01} unit="×" decimals={2} onChange={(v) => updateTongue({ thickness: v })} />
                <SliderRow label="Length" value={rig.tongue.length} min={0.75} max={1.35} step={0.01} unit="×" decimals={2} onChange={(v) => updateTongue({ length: v })} />
                <SliderRow label="Wet Sheen" value={rig.tongue.wetness} min={0} max={1} step={0.02} decimals={2} onChange={(v) => updateTongue({ wetness: v })} />
              </div>

              {/* Surface Tint */}
              <div className="space-y-2 pt-3 border-t border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Tissue Shade</div>
                <div className="flex items-center gap-2">
                  {TONGUE_SWATCHES.map((sw) => {
                    const active = rig.tongue.colorHex.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        onClick={() => updateTongue({ colorHex: sw.hex })}
                        className={`h-6 flex-1 rounded border cursor-pointer transition-transform ${
                          active ? 'border-[#e09f3e] scale-[1.04]' : 'border-white/15 hover:border-white/35'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {panelTab === 'mount' && (
            <>
              <div className="space-y-1.5 pb-3 border-b border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Stage Mounting</div>
                <p className="text-[11px] text-[#707784] leading-snug">
                  Changes sync live to the Mocap 3D stage. Align the upper incisal plane behind the character&apos;s lip corners.
                </p>
              </div>

              <div className="space-y-2.5">
                <SliderRow label="Offset X" value={rig.mount.offsetXMm} min={-12} max={12} step={0.2} unit=" mm" signed onChange={(v) => updateMount({ offsetXMm: v })} />
                <SliderRow label="Offset Y" value={rig.mount.offsetYMm} min={-18} max={18} step={0.2} unit=" mm" signed onChange={(v) => updateMount({ offsetYMm: v })} />
                <SliderRow label="Offset Z" value={rig.mount.offsetZMm} min={-35} max={12} step={0.5} unit=" mm" signed onChange={(v) => updateMount({ offsetZMm: v })} />
                <SliderRow label="Pitch Tilt" value={rig.mount.pitchDeg} min={-20} max={20} step={0.5} unit="°" signed onChange={(v) => updateMount({ pitchDeg: v })} />
                <SliderRow label="Overall Scale" value={rig.mount.scale} min={0.65} max={1.35} step={0.01} unit="×" decimals={2} onChange={(v) => updateMount({ scale: v })} />
              </div>

              <div className="space-y-2 pt-3 border-t border-white/8">
                <div className="text-xs font-medium text-[#eceef0]">Mocap Visibility Mode</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateMount({ xrayMode: false })}
                    className={`rounded-md border px-2.5 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                      !rig.mount.xrayMode
                        ? 'border-[#e09f3e]/65 bg-[#e09f3e]/12 text-[#e09f3e]'
                        : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
                    }`}
                  >
                    Inside Mouth
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMount({ xrayMode: true })}
                    className={`rounded-md border px-2.5 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                      rig.mount.xrayMode
                        ? 'border-[#5EB8E0]/65 bg-[#5EB8E0]/12 text-[#5EB8E0]'
                        : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
                    }`}
                  >
                    X-Ray Overlay
                  </button>
                </div>
                <p className="text-[10px] text-[#707784] leading-snug">
                  Use X-Ray Overlay when aligning against a captured vsplat head, then switch to Inside Mouth or lower opacity for playback.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="border-t border-white/8 px-4 py-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-[#eceef0] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] transition-colors cursor-pointer"
          >
            <Download className="h-3 w-3" />
            Export Oral
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-white/12 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-[#a1a7b3] hover:text-[#eceef0] transition-colors cursor-pointer"
            title="Import kumsenye-oral JSON"
          >
            <Upload className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center justify-center rounded-md border border-white/12 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-[#a1a7b3] hover:text-[#eceef0] transition-colors cursor-pointer"
            title="Reset oral rig to defaults"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </aside>
    </div>
  );
}
