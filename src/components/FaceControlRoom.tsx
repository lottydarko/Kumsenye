import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import {
  Bone,
  Camera,
  CameraOff,
  Download,
  FileAudio,
  Film,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
} from 'lucide-react';
import { extractLipSyncRigFromAudioFile } from '../lib/audioLipSync';
import { autoRigFaceIfNeeded, detectHeadRegion, type AutoFaceRigReport, type DetectedHeadRegion } from '../lib/autoFaceRigger';
import {
  applyFaceExpressionToModel,
  detectFaceChannelBindings,
  FACE_ACTING_PRESETS,
  FACE_CHANNEL_LABELS,
  measureActiveMorphDeltaMm,
  textToVisemeFrames,
  ZERO_FACE_EXPR,
  type ChannelBindingMap,
  type FaceChannelKey,
} from '../lib/faceExpressionEngine';
import {
  detectFaceAnchorsFromModel,
  FaceOverlayController,
  faceExprStateToOverlayParams,
  loadFaceOverlayConfig,
} from '../lib/faceOverlaySystem';
import { withQuietTfliteInfo } from '../lib/faceTracker';
import { getStoredModelBinary } from '../lib/projectModelStore';
import {
  applyLightingPresetImmediate,
  createContactShadowDisc,
  createStudioLightRig,
  createStudioRenderer,
  LIGHTING_PRESETS,
  loadStudioModel,
  type StudioLightRig,
} from '../lib/studioSceneHelpers';
import type {
  FaceExpressionState,
  FaceFrame,
  StudioLightingPreset,
  UploadedModelRecord,
} from '../types/kumsenye';

interface FaceControlRoomProps {
  uploads: UploadedModelRecord[];
  initialUploadId?: string | null;
  onUploadFiles: (files: File[]) => Promise<UploadedModelRecord[]>;
  onUpdateUploadMeta?: (id: string, patch: Partial<UploadedModelRecord>) => Promise<void>;
  onNotify: (msg: string) => void;
}

const CHANNEL_KEYS: FaceChannelKey[] = [
  'jawOpen',
  'smile',
  'frown',
  'browRaise',
  'browFurrow',
  'blink',
  'squint',
  'cheekPuff',
];

function disposeTree(obj: THREE.Object3D) {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => mat?.dispose());
    }
  });
}

function explainMediaError(err: unknown): { name: string; detail: string; hint: string } {
  const e = err as { name?: string; message?: string } | null;
  const name = e?.name || 'Error';
  const raw = e?.message || String(err);
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    return {
      name,
      detail: raw || 'Camera permission denied.',
      hint: inIframe
        ? 'Camera access is blocked by browser permission or iframe Permissions-Policy. Open the app in its own tab, allow Camera in site settings, or use Video File Tracking below.'
        : 'Allow Camera access in your browser site settings and try again, or use Video File Tracking below.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      name,
      detail: raw || 'No camera hardware found.',
      hint: 'Connect a webcam or upload a video file below to track expressions.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      name,
      detail: raw || 'Camera is busy or unreadable.',
      hint: 'Close other apps using the camera (Zoom, OBS, Meet) and retry.',
    };
  }
  if (name === 'OverconstrainedError') {
    return {
      name,
      detail: raw || 'Requested camera resolution/facing mode unavailable.',
      hint: 'Try again (fallback constraints enabled) or pick a video file below.',
    };
  }
  if (name === 'SecurityError') {
    return {
      name,
      detail: raw || 'Insecure origin blocked camera access.',
      hint: 'Camera requires HTTPS or localhost. Use Video File Tracking below on HTTP origins.',
    };
  }
  return {
    name,
    detail: raw,
    hint: 'Check camera permissions and retry, or track expressions from an uploaded video file below.',
  };
}

export function FaceControlRoom({
  uploads,
  initialUploadId,
  onUploadFiles,
  onUpdateUploadMeta,
  onNotify,
}: FaceControlRoomProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialUploadId ?? null);
  const [lighting, setLighting] = useState<StudioLightingPreset>('THE ROOM');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bindings, setBindings] = useState<ChannelBindingMap | null>(null);
  const [modelStats, setModelStats] = useState<{ bones: number; morphs: number; heightM: number } | null>(null);
  const [rigReport, setRigReport] = useState<AutoFaceRigReport | null>(null);
  const [deformStats, setDeformStats] = useState<{ activeChannels: number; movedVerts: number; maxDeltaMm: number }>({
    activeChannels: 0,
    movedVerts: 0,
    maxDeltaMm: 0,
  });
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);

  const [expr, setExpr] = useState<FaceExpressionState>({ ...ZERO_FACE_EXPR });
  const [activePresetId, setActivePresetId] = useState('neutral');
  const [liveMotion, setLiveMotion] = useState(false);
  const [autoBlink, setAutoBlink] = useState(false);

  // Right panel tabs: controls | lipsync | mocap
  const [rightTab, setRightTab] = useState<'controls' | 'lipsync' | 'mocap'>('controls');

  // Audio + Text lip-sync state
  const [lipText, setLipText] = useState('Listen, the rent went up again and the lights stay humming all night.');
  const [lipFps, setLipFps] = useState<12 | 24>(12);
  const [textPlaying, setTextPlaying] = useState(false);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [audioFrames, setAudioFrames] = useState<FaceFrame[]>([]);
  const [audioObjectUrl, setAudioObjectUrl] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);

  // Webcam + Video-file MediaPipe face tracking state
  const [camActive, setCamActive] = useState(false);
  const [camLoading, setCamLoading] = useState(false);
  const [camError, setCamError] = useState<{ title: string; detail: string; hint: string } | null>(null);
  const [mpStatus, setMpStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpSourceUsed, setMpSourceUsed] = useState<string | null>(null);
  const [permState, setPermState] = useState<string | null>(null);
  const [trackVideoName, setTrackVideoName] = useState<string | null>(null);
  const [trackVideoUrl, setTrackVideoUrl] = useState<string | null>(null);
  const [trackVideoActive, setTrackVideoActive] = useState(false);
  const [trackVideoPlaying, setTrackVideoPlaying] = useState(false);
  const [recordingTake, setRecordingTake] = useState(false);
  const [recordedFrames, setRecordedFrames] = useState<FaceFrame[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoTrackInputRef = useRef<HTMLInputElement>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<StudioLightRig | null>(null);
  const modelRootRef = useRef<THREE.Object3D | null>(null);
  const skelHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const overlayRef = useRef<FaceOverlayController | null>(null);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const bonesRef = useRef<THREE.Bone[]>([]);
  const restQuatsRef = useRef<Map<string, THREE.Quaternion>>(new Map());
  const requestRenderRef = useRef<() => void>(() => {});
  const exprRef = useRef<FaceExpressionState>(expr);
  exprRef.current = expr;

  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackingRafRef = useRef<number>(0);
  const trackingModeRef = useRef<'none' | 'webcam' | 'video'>('none');
  const recordingRef = useRef(false);
  const lastRecordMsRef = useRef(0);
  recordingRef.current = recordingTake;

  useEffect(() => {
    if (initialUploadId) setSelectedId(initialUploadId);
  }, [initialUploadId]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => {
          setPermState(res.state);
          res.onchange = () => setPermState(res.state);
        })
        .catch(() => {
          setPermState('unavailable');
        });
    }
  }, []);

  const selectedRecord = uploads.find((u) => u.id === selectedId) ?? null;

  // Initialize isolated 3D WebGL viewport
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container, { clearColor: 0x13100d });
    const { renderer, scene, isSoftwareGl } = bundle;
    rendererRef.current = renderer;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      100
    );
    camera.position.set(0.32, 1.58, 1.25);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.52, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 12;
    controls.update();
    controlsRef.current = controls;

    const lights = createStudioLightRig(scene, 5);
    lightsRef.current = lights;
    applyLightingPresetImmediate(scene, renderer, lights, 'THE ROOM');

    const grid = new THREE.GridHelper(10, 20, 0x3b352d, 0x24201c);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    scene.add(grid);

    const shadow = createContactShadowDisc(1.2, 0.45);
    scene.add(shadow);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 60);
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
          frameId = window.setTimeout(cb, 60);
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
      if (!container || disposed) return;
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
      overlayRef.current?.dispose();
      overlayRef.current = null;
      bundle.dispose();
    };
  }, []);

  // Lighting mood
  useEffect(() => {
    if (!sceneRef.current || !rendererRef.current || !lightsRef.current) return;
    applyLightingPresetImmediate(sceneRef.current, rendererRef.current, lightsRef.current, lighting);
    requestRenderRef.current();
  }, [lighting]);

  // Frame close-up on head/face
  const focusFaceCamera = useCallback((mode: 'face' | 'full') => {
    if (!cameraRef.current || !controlsRef.current) return;
    const h = modelStats?.heightM ?? 1.9;
    if (mode === 'face') {
      cameraRef.current.position.set(0.24, h * 0.87, h * 0.56);
      controlsRef.current.target.set(0, h * 0.84, 0);
    } else {
      cameraRef.current.position.set(0.95, h * 0.72, h * 1.65);
      controlsRef.current.target.set(0, h * 0.52, 0);
    }
    controlsRef.current.update();
    requestRenderRef.current();
  }, [modelStats?.heightM]);

  // Load selected uploaded model (lazy — strictly when user picks a model) and auto-rig face
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    setLoadError(null);
    setBindings(null);
    setModelStats(null);
    setRigReport(null);

    if (overlayRef.current) {
      overlayRef.current.dispose();
      overlayRef.current = null;
    }
    if (skelHelperRef.current) {
      scene.remove(skelHelperRef.current);
      skelHelperRef.current.dispose();
      skelHelperRef.current = null;
    }
    if (modelRootRef.current) {
      scene.remove(modelRootRef.current);
      disposeTree(modelRootRef.current);
      modelRootRef.current = null;
      morphMeshesRef.current = [];
      bonesRef.current = [];
      restQuatsRef.current.clear();
    }

    if (!selectedRecord) {
      requestRenderRef.current();
      return;
    }

    setLoading(true);
    getStoredModelBinary(selectedRecord.id)
      .then((bin) => {
        if (!bin) throw new Error('Binary missing from project storage.');
        return loadStudioModel(
          {
            buffer: bin.buffer,
            extras: bin.extras,
            format: selectedRecord.format,
            hasMissingTextures: selectedRecord.hasMissingTextures && bin.extras.length === 0,
          },
          { targetHeightM: selectedRecord.category === 'characters' ? 1.9 : 1.1 }
        );
      })
      .then((info) => {
        if (cancelled) {
          disposeTree(info.root);
          return;
        }

        // Procedurally detect head region, add missing Neck/Head/Jaw/Eye bones + skin weights, and synthesize all 8 morphs
        const report = autoRigFaceIfNeeded(info);
        setRigReport(report);
        if (report.didAutoRig) {
          onNotify(report.summary);
        }

        const rests = new Map<string, THREE.Quaternion>();
        for (const b of info.bones) rests.set(b.uuid, b.quaternion.clone());

        scene.add(info.root);
        modelRootRef.current = info.root;
        morphMeshesRef.current = info.morphMeshes;
        bonesRef.current = info.bones;
        restQuatsRef.current = rests;

        if (info.bones.length > 0) {
          const helper = new THREE.SkeletonHelper(info.root);
          helper.visible = showSkeleton;
          scene.add(helper);
          skelHelperRef.current = helper;
        }

        setBindings(detectFaceChannelBindings(info.morphNames, info.bones));
        setModelStats({
          bones: info.bones.length,
          morphs: info.morphNames.length,
          heightM: info.heightM,
        });

        // Update persisted upload readout so left sidebar reflects rigged morph/bone counts honestly
        if (
          onUpdateUploadMeta &&
          (selectedRecord.morphCount !== info.morphNames.length ||
            selectedRecord.boneCount !== info.bones.length)
        ) {
          void onUpdateUploadMeta(selectedRecord.id, {
            morphCount: info.morphNames.length,
            boneCount: info.bones.length,
          });
        }

        const meshes: THREE.Mesh[] = [];
        info.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        const region =
          (info.root.userData.detectedHeadRegion as DetectedHeadRegion | undefined) ??
          detectHeadRegion(info.root, meshes, info.bones);
        if (region && rendererRef.current) {
          const cfg = loadFaceOverlayConfig(selectedRecord.id);
          const initAnchors = {
            source: 'geometry' as const,
            mouthCenter: region.mouthCenter.clone(),
            mouthNormal: new THREE.Vector3(0, 0, region.faceForwardSign),
            mouthWidth: region.mouthHalfW * 1.9,
            eyeLCenter: new THREE.Vector3(region.centerX + region.eyeOffsetX, region.eyeY, region.mouthCenter.z),
            eyeRCenter: new THREE.Vector3(region.centerX - region.eyeOffsetX, region.eyeY, region.mouthCenter.z),
            eyeWidth: region.eyeOffsetX * 0.85,
            eyeHeight: region.eyeOffsetX * 0.5,
            skinColorRgb: [204, 158, 128] as [number, number, number],
            lidColorRgb: [194, 147, 118] as [number, number, number],
            lipTintRgb: [152, 82, 76] as [number, number, number],
            hasFacialHairAroundMouth: false,
            faceForwardSign: region.faceForwardSign,
          };
          const ov = new FaceOverlayController(info.root, info.bones, region, initAnchors, cfg);
          overlayRef.current = ov;
          ov.update(faceExprStateToOverlayParams(exprRef.current));
          const rend = rendererRef.current;
          void detectFaceAnchorsFromModel(rend, info.root, info.bones, region).then((anchors) => {
            if (!cancelled && overlayRef.current === ov) {
              ov.setAnchors(anchors);
              ov.update(faceExprStateToOverlayParams(exprRef.current));
              requestRenderRef.current();
            }
          });
        }

        applyFaceExpressionToModel(info.morphMeshes, info.bones, rests, exprRef.current);
        setDeformStats(measureActiveMorphDeltaMm(info.morphMeshes));

        if (cameraRef.current && controlsRef.current) {
          const bounds = info.root.userData.headBoundsY as [number, number] | undefined;
          const isHeadOnly = info.heightM < 1.25;
          const targetY = bounds
            ? (bounds[0] + bounds[1]) * 0.5
            : isHeadOnly
              ? info.heightM * 0.52
              : info.heightM * 0.85;
          const faceH = bounds ? Math.max(0.18, bounds[1] - bounds[0]) : info.heightM * 0.25;
          const dist = isHeadOnly ? info.heightM * 1.65 : Math.max(0.65, faceH * 2.55);
          const forwardSign = (info.root.userData.faceForwardSign as 1 | -1) || 1;
          cameraRef.current.position.set(dist * 0.16, targetY + dist * 0.04, dist * forwardSign);
          controlsRef.current.target.set(0, targetY, 0);
          controlsRef.current.update();
        }
        requestRenderRef.current();
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(`Load failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRecord?.id]);

  // SkeletonHelper toggle
  useEffect(() => {
    if (skelHelperRef.current) {
      skelHelperRef.current.visible = showSkeleton;
      requestRenderRef.current();
    }
  }, [showSkeleton]);

  // Drive live expression onto loaded model & Claymation Cel-Shaded overlay whenever sliders/presets/mocap change
  useEffect(() => {
    applyFaceExpressionToModel(
      morphMeshesRef.current,
      bonesRef.current,
      restQuatsRef.current,
      expr
    );
    overlayRef.current?.update(faceExprStateToOverlayParams(expr));
    setDeformStats(measureActiveMorphDeltaMm(morphMeshesRef.current));
    requestRenderRef.current();
  }, [expr]);

  // Deterministic live micro-motion & auto-blink loop (pure math, zero AI)
  useEffect(() => {
    if (!liveMotion && !autoBlink) return;
    let raf = 0;
    const start = performance.now();
    const preset = FACE_ACTING_PRESETS.find((p) => p.id === activePresetId);
    const osc = preset?.liveOsc;

    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const base = preset?.expr ?? exprRef.current;
      const next: FaceExpressionState = { ...base };
      if (liveMotion && osc) {
        const w = t * (osc.speedHz ?? 2) * Math.PI * 2;
        const env = 0.5 + 0.5 * Math.sin(w * 0.37);
        next.jawOpen = Math.max(0, Math.min(1, base.jawOpen + (osc.jawAmp ?? 0) * Math.sin(w) * env));
        next.browFurrow = Math.max(0, Math.min(1, base.browFurrow + (osc.browAmp ?? 0) * Math.sin(w * 0.7)));
        next.headYaw = (base.headYaw ?? 0) + (osc.yawAmp ?? 0) * Math.sin(w * 0.28);
        next.headPitch = (base.headPitch ?? 0) + (osc.pitchAmp ?? 0) * Math.cos(w * 0.41);
      }
      if (autoBlink) {
        const cyc = t % 3.4;
        next.blink = cyc > 3.22 ? Math.sin(((cyc - 3.22) / 0.18) * Math.PI) : base.blink;
      }
      applyFaceExpressionToModel(morphMeshesRef.current, bonesRef.current, restQuatsRef.current, next);
      requestRenderRef.current();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [liveMotion, autoBlink, activePresetId]);

  // Draw waveform when audio lip-sync loads
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || audioFrames.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0f0d0c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e09f3e';
    const step = w / audioFrames.length;
    audioFrames.forEach((f, i) => {
      const barH = Math.max(2, f.jawOpen * (h - 10));
      ctx.fillRect(i * step, (h - barH) / 2, Math.max(1, step - 0.5), barH);
    });
  }, [audioFrames]);

  // Audio playback driving live jaw/lip channels
  useEffect(() => {
    if (!audioPlaying || audioFrames.length === 0) return;
    let raf = 0;
    const tick = () => {
      const el = audioElRef.current;
      if (!el || el.paused || el.ended) {
        setAudioPlaying(false);
        return;
      }
      const idx = Math.min(audioFrames.length - 1, Math.floor(el.currentTime * 24));
      const f = audioFrames[idx];
      if (f) {
        setExpr((prev) => ({
          ...prev,
          jawOpen: f.jawOpen,
          smile: f.mouthWide * 0.45,
          browRaise: Math.max(prev.browRaise * 0.5, f.browRaise * 0.7),
          blink: f.blink,
        }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audioPlaying, audioFrames]);

  // Text-to-viseme deterministic playback
  useEffect(() => {
    if (!textPlaying) return;
    const frames = textToVisemeFrames(lipText, lipFps);
    if (frames.length === 0) {
      setTextPlaying(false);
      return;
    }
    let idx = 0;
    const interval = window.setInterval(() => {
      if (idx >= frames.length) {
        setTextPlaying(false);
        window.clearInterval(interval);
        return;
      }
      const f = frames[idx];
      idx += 1;
      setExpr((prev) => ({
        ...prev,
        jawOpen: f.jawOpen,
        smile: f.mouthWide * 0.55,
        browRaise: f.browRaise,
        blink: f.blink,
      }));
    }, Math.round(1000 / lipFps));
    return () => window.clearInterval(interval);
  }, [textPlaying, lipText, lipFps]);

  const stopAllTracking = useCallback(() => {
    if (trackingRafRef.current) cancelAnimationFrame(trackingRafRef.current);
    trackingRafRef.current = 0;
    trackingModeRef.current = 'none';
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
      vid.srcObject = null;
    }
    setCamActive(false);
    setTrackVideoActive(false);
    setTrackVideoPlaying(false);
    setRecordingTake(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAllTracking();
      landmarkerRef.current?.close();
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      if (trackVideoUrl) URL.revokeObjectURL(trackVideoUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureFaceLandmarker = useCallback(async (forceRetry = false): Promise<FaceLandmarker> => {
    if (landmarkerRef.current && !forceRetry) return landmarkerRef.current;
    if (forceRetry && landmarkerRef.current) {
      landmarkerRef.current.close();
      landmarkerRef.current = null;
    }

    setMpStatus('loading');
    setMpError(null);

    const wasmCandidates = [
      { label: 'local /mediapipe/wasm', url: '/mediapipe/wasm' },
      { label: 'CDN @mediapipe/tasks-vision@1.5.0', url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm' },
    ];
    const modelUrl =
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

    let lastErr: unknown = null;
    for (const candidate of wasmCandidates) {
      try {
        const vision = await FilesetResolver.forVisionTasks(candidate.url);
        const lm = await withQuietTfliteInfo(async () => {
          try {
            return await FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
              runningMode: 'VIDEO',
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: true,
            });
          } catch {
            // Fallback to CPU delegate when GPU WebGL delegate is unavailable
            return await FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: true,
            });
          }
        });
        landmarkerRef.current = lm;
        setMpSourceUsed(candidate.label);
        setMpStatus('ready');
        return lm;
      } catch (err) {
        lastErr = err;
      }
    }

    const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
    setMpStatus('error');
    setMpError(`MediaPipe load failed (${msg}). Check internet access for the face_landmarker.task model and click Retry.`);
    throw new Error(msg);
  }, []);

  const applyLandmarkerFrame = useCallback((lm: FaceLandmarker, vid: HTMLVideoElement, nowMs: number) => {
    const res = lm.detectForVideo(vid, nowMs);
    const bs = res.faceBlendshapes?.[0]?.categories;
    if (!bs || bs.length === 0) return;

    const get = (name: string) => bs.find((c) => c.categoryName === name)?.score ?? 0;
    const jawOpen = Math.min(1, get('jawOpen') * 1.15);
    const smile = Math.min(1, (get('mouthSmileLeft') + get('mouthSmileRight')) * 0.55);
    const frown = Math.min(1, (get('mouthFrownLeft') + get('mouthFrownRight')) * 0.65);
    const browRaise = Math.min(
      1,
      (get('browInnerUp') + get('browOuterUpLeft') + get('browOuterUpRight')) / 2.2
    );
    const browFurrow = Math.min(1, (get('browDownLeft') + get('browDownRight')) * 0.6);
    const blink = Math.min(1, (get('eyeBlinkLeft') + get('eyeBlinkRight')) * 0.55);
    const squint = Math.min(1, (get('eyeSquintLeft') + get('eyeSquintRight')) * 0.6);
    const cheekPuff = Math.min(1, get('cheekPuff'));

    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;
    const mat = res.facialTransformationMatrixes?.[0]?.data;
    if (mat && mat.length >= 16) {
      const m = new THREE.Matrix4().fromArray(mat);
      const euler = new THREE.Euler().setFromRotationMatrix(m, 'YXZ');
      headPitch = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(euler.x), -35, 35);
      headYaw = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(euler.y), -45, 45);
      headRoll = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(euler.z), -30, 30);
    }

    setExpr({
      jawOpen,
      smile,
      frown,
      browRaise,
      browFurrow,
      blink,
      squint,
      cheekPuff,
      headPitch,
      headYaw,
      headRoll,
    });

    if (recordingRef.current && nowMs - lastRecordMsRef.current >= 83) {
      lastRecordMsRef.current = nowMs;
      setRecordedFrames((prev) => [
        ...prev,
        {
          jawOpen: Number(jawOpen.toFixed(3)),
          mouthWide: Number(Math.max(0, smile - frown * 0.4).toFixed(3)),
          browRaise: Number(browRaise.toFixed(3)),
          blink: Number(blink.toFixed(3)),
        },
      ]);
    }
  }, []);

  const startTrackingLoop = useCallback((mode: 'webcam' | 'video') => {
    if (trackingRafRef.current) cancelAnimationFrame(trackingRafRef.current);
    trackingModeRef.current = mode;
    lastRecordMsRef.current = 0;

    const loop = () => {
      const vid = videoRef.current;
      const lm = landmarkerRef.current;
      if (!vid || !lm || trackingModeRef.current !== mode) return;
      if (mode === 'webcam' && !streamRef.current) return;
      if (vid.readyState >= 2 && !vid.paused) {
        try {
          applyLandmarkerFrame(lm, vid, performance.now());
        } catch {
          // Skip transient frame timestamp errors
        }
      }
      trackingRafRef.current = requestAnimationFrame(loop);
    };
    trackingRafRef.current = requestAnimationFrame(loop);
  }, [applyLandmarkerFrame]);

  const startWebcamTracking = async () => {
    stopAllTracking();
    setCamError(null);
    setCamLoading(true);
    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        throw Object.assign(new Error('Camera requires HTTPS or localhost origin.'), { name: 'SecurityError' });
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        throw Object.assign(
          new Error('navigator.mediaDevices.getUserMedia is unavailable in this browser/context.'),
          { name: 'NotSupportedError' }
        );
      }

      // Check permissions API proactively if supported
      if (navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({ name: 'camera' as PermissionName });
          setPermState(perm.state);
        } catch {
          // ignore browsers rejecting 'camera' permission query
        }
      }

      // Constraint fallback chain: ideal 640x480 user-facing → generic video: true
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        });
      } catch (firstErr) {
        const fname = (firstErr as { name?: string })?.name;
        if (fname === 'NotAllowedError' || fname === 'PermissionDeniedError' || fname === 'SecurityError') {
          throw firstErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.src = '';
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      await ensureFaceLandmarker();
      setCamActive(true);
      startTrackingLoop('webcam');
    } catch (err) {
      const info = explainMediaError(err);
      setCamError({ title: info.name, detail: info.detail, hint: info.hint });
      stopAllTracking();
    } finally {
      setCamLoading(false);
    }
  };

  const handleVideoFileUpload = async (file: File) => {
    stopAllTracking();
    setCamError(null);
    setCamLoading(true);
    try {
      if (trackVideoUrl) URL.revokeObjectURL(trackVideoUrl);
      const url = URL.createObjectURL(file);
      setTrackVideoUrl(url);
      setTrackVideoName(file.name);

      await ensureFaceLandmarker();

      const vid = videoRef.current;
      if (vid) {
        vid.srcObject = null;
        vid.src = url;
        vid.loop = true;
        vid.muted = true;
        await vid.play();
      }
      setTrackVideoActive(true);
      setTrackVideoPlaying(true);
      startTrackingLoop('video');
      onNotify(`Tracking face from video: ${file.name}`);
    } catch (err) {
      const info = explainMediaError(err);
      setCamError({ title: `Video track (${info.name})`, detail: info.detail, hint: info.hint });
      stopAllTracking();
    } finally {
      setCamLoading(false);
    }
  };

  const handleExportRiggedGlb = () => {
    const root = modelRootRef.current;
    if (!root) return;
    setExportingGlb(true);
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result)], { type: 'model/gltf+json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const slug = (selectedRecord?.name || 'character').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        a.href = url;
        a.download = `${slug}.face-rigged.glb`;
        a.click();
        URL.revokeObjectURL(url);
        setExportingGlb(false);
        onNotify(`Exported rigged GLB: ${slug}.face-rigged.glb`);
      },
      (err) => {
        setExportingGlb(false);
        onNotify(`GLB export failed: ${err instanceof Error ? err.message : String(err)}`);
      },
      { binary: true }
    );
  };

  const handleExportTakeJson = () => {
    if (recordedFrames.length === 0) return;
    const payload = {
      app: 'kumsenye-face',
      version: 1,
      fps: 12,
      frames: recordedFrames,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (selectedRecord?.name || 'face-take').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${slug}.kumsenye-face.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${recordedFrames.length} face frames @ 12 fps.`);
  };

  const handleAudioUpload = async (file: File) => {
    try {
      const { rig, durationSec, objectUrl } = await extractLipSyncRigFromAudioFile(file);
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      setAudioFileName(file.name);
      setAudioFrames(rig.frames);
      setAudioObjectUrl(objectUrl);
      setAudioPlaying(false);
      onNotify(`Analyzed ${file.name} (${durationSec.toFixed(1)}s, ${rig.frames.length}f).`);
    } catch (err) {
      onNotify(`Audio analysis failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleApplyPreset = (presetId: string) => {
    const p = FACE_ACTING_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setActivePresetId(presetId);
    setExpr({ ...p.expr });
    setLiveMotion(false);
  };

  const handleUploadLocal = async (files: File[]) => {
    const added = await onUploadFiles(files);
    if (added.length > 0) setSelectedId(added[0].id);
  };

  return (
    <div className="flex h-[calc(100vh-52px)] w-full overflow-hidden bg-[#11100f]">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".glb,.gltf,.fbx,.zip"
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) void handleUploadLocal(list);
          e.target.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleAudioUpload(f);
          e.target.value = '';
        }}
      />
      <input
        ref={videoTrackInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleVideoFileUpload(f);
          e.target.value = '';
        }}
      />

      {/* Left Uploaded Faces Picker */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-white/8 bg-[#151311]">
        <div className="space-y-2.5 border-b border-white/8 p-4">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-base font-semibold text-[#f0ebe3]">Face Control</h1>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded bg-[#e09f3e] px-2 py-1 text-[10px] font-semibold text-[#14100d] hover:bg-[#eab259] cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              Upload
            </button>
          </div>
          <p className="text-[11px] leading-snug text-[#8b8378]">
            Control any uploaded face live via morphs, jaw/head bones, lip-sync, or webcam tracking.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {uploads.length === 0 ? (
            <div className="rounded border border-dashed border-white/10 p-4 text-center text-[11px] text-[#7f786d]">
              No models uploaded yet. Drop a GLB, FBX, or ZIP to begin.
            </div>
          ) : (
            uploads.map((u) => {
              const active = u.id === selectedId;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedId(u.id)}
                  className={`flex w-full items-center gap-2 rounded-md p-2 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#2a241e] text-[#f4eee4]' : 'text-[#b6aea2] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded bg-[#1b1815] flex items-center justify-center text-[9px] uppercase text-[#756e64]">
                    {u.thumbnailDataUrl ? (
                      <img src={u.thumbnailDataUrl} alt={u.name} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      u.format
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{u.name}</div>
                    <div className="text-[10px] text-[#837b70] tabular-nums">
                      {u.morphCount ?? '?'} morphs · {u.boneCount ?? '?'} bones
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Center 3D Face Viewport */}
      <section className="relative flex-1 min-w-0 bg-[#11100f]">
        <div ref={mountRef} className="absolute inset-0" />

        {!selectedRecord && !loading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
            <div className="pointer-events-auto max-w-sm rounded-lg border border-white/10 bg-[#161412] p-6 text-center">
              <h2 className="font-display text-base font-semibold text-[#f2ece2]">
                Select or upload a face model
              </h2>
              <p className="mt-1.5 text-xs text-[#958c80]">
                No stock faces are bundled. Pick an uploaded character on the left or upload a new GLB/FBX/ZIP.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3.5 py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#eab259] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Face GLB / FBX
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Lighting + Framing */}
        <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#181512] p-1">
            {(Object.keys(LIGHTING_PRESETS) as StudioLightingPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLighting(preset)}
                className={`rounded px-2 py-1 text-[10px] font-medium cursor-pointer ${
                  lighting === preset ? 'bg-[#e09f3e] text-[#14100d]' : 'text-[#9a9185] hover:text-[#f0ebe3]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          {selectedRecord && (
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#181512] p-1">
              <button
                type="button"
                onClick={() => focusFaceCamera('face')}
                className="rounded px-2 py-1 text-[10px] text-[#d5cdc1] hover:bg-[#2a2520] cursor-pointer"
              >
                Face
              </button>
              <button
                type="button"
                onClick={() => focusFaceCamera('full')}
                className="rounded px-2 py-1 text-[10px] text-[#d5cdc1] hover:bg-[#2a2520] cursor-pointer"
              >
                Full
              </button>
              <button
                type="button"
                onClick={() => setShowSkeleton((s) => !s)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] cursor-pointer ${
                  showSkeleton ? 'bg-[#e09f3e] text-[#14100d] font-semibold' : 'text-[#d5cdc1] hover:bg-[#2a2520]'
                }`}
              >
                <Bone className="h-3 w-3" />
                Bones
              </button>
            </div>
          )}
          {selectedRecord && rigReport && (
            <div className="rounded-md border border-white/10 bg-[#181512] px-2.5 py-1 text-[10px] text-[#c7bfb4] tabular-nums">
              {rigReport.didAutoRig
                ? `Auto-rigged · ${modelStats?.morphs ?? 0} morphs · ${modelStats?.bones ?? 0} bones`
                : `${modelStats?.morphs ?? 0} morphs · ${modelStats?.bones ?? 0} bones`}
              {deformStats.movedVerts > 0 ? ` · Δ${deformStats.maxDeltaMm.toFixed(1)}mm (${deformStats.movedVerts}v)` : ''}
            </div>
          )}
        </div>

        {/* Small Webcam / Video-Track Preview Inset */}
        <video
          ref={videoRef}
          muted
          playsInline
          className={`absolute bottom-20 left-4 z-10 h-28 w-36 rounded-md border border-white/15 object-cover ${
            camActive ? '-scale-x-100 block' : trackVideoActive ? 'block' : 'hidden'
          }`}
        />

        {(loading || loadError) && (
          <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center">
            <div className="rounded-md border border-white/12 bg-[#181512] px-4 py-2 text-xs text-[#ece5da]">
              {loadError || 'Loading face model...'}
            </div>
          </div>
        )}

        {/* Bottom Acting Preset Strip */}
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#181512] px-3 py-2">
          {FACE_ACTING_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleApplyPreset(p.id)}
              className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                activePresetId === p.id
                  ? 'bg-[#e09f3e] text-[#14100d]'
                  : 'bg-[#100f0e] text-[#a79e92] hover:text-[#f0ebe3]'
              }`}
            >
              {p.label}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setLiveMotion((v) => !v)}
            className={`rounded px-2 py-1 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
              liveMotion ? 'bg-[#2f2920] text-[#f3cb89]' : 'text-[#8c8478] hover:text-[#ece6dc]'
            }`}
          >
            Live Hold
          </button>
          <button
            type="button"
            onClick={() => setAutoBlink((v) => !v)}
            className={`rounded px-2 py-1 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
              autoBlink ? 'bg-[#2f2920] text-[#f3cb89]' : 'text-[#8c8478] hover:text-[#ece6dc]'
            }`}
          >
            Auto-Blink
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePresetId('neutral');
              setLiveMotion(false);
              setExpr({ ...ZERO_FACE_EXPR });
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] text-[#8c8478] hover:text-[#ece6dc] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Zero
          </button>
        </div>
      </section>

      {/* Right Control Inspector */}
      <aside className="flex w-80 shrink-0 flex-col border-l border-white/8 bg-[#151311]">
        <div className="grid grid-cols-3 border-b border-white/8 bg-[#11100f]">
          {([
            ['controls', 'Sliders'],
            ['lipsync', 'Lip-Sync'],
            ['mocap', 'Webcam'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRightTab(key)}
              className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                rightTab === key
                  ? 'border-[#e09f3e] text-[#f4ede0]'
                  : 'border-transparent text-[#857d72] hover:text-[#ece6dc]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {rightTab === 'controls' && (
            <>
              <div className="space-y-3">
                {CHANNEL_KEYS.map((key) => {
                  const status = bindings ? bindings[key] : null;
                  return (
                    <label key={key} className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#e2dad0]">{FACE_CHANNEL_LABELS[key]}</span>
                        <span className="flex items-center gap-2 tabular-nums">
                          {status && (
                            <span
                              className={`text-[9px] uppercase ${
                                status === 'morph'
                                  ? 'text-[#7fd196]'
                                  : status === 'bone'
                                    ? 'text-[#e09f3e]'
                                    : 'text-[#6a6359]'
                              }`}
                            >
                              {status}
                            </span>
                          )}
                          <span className="text-[#91887c]">{Math.round((expr[key] ?? 0) * 100)}%</span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={expr[key] ?? 0}
                        onChange={(e) => {
                          setLiveMotion(false);
                          setExpr((prev) => ({ ...prev, [key]: Number(e.target.value) }));
                        }}
                        className="w-full accent-[#e09f3e]"
                      />
                    </label>
                  );
                })}
              </div>

              <div className="border-t border-white/8 pt-3 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8d8478]">
                  <span>Head Pose</span>
                  <span>{bindings?.head === 'bone' ? 'bone live' : 'no head bone'}</span>
                </div>
                {([
                  ['headPitch', 'Pitch', -35, 35],
                  ['headYaw', 'Yaw', -45, 45],
                  ['headRoll', 'Roll', -30, 30],
                ] as const).map(([key, label, min, max]) => (
                  <label key={key} className="block space-y-1">
                    <div className="flex justify-between text-[11px] tabular-nums">
                      <span className="text-[#cfc7bb]">{label}</span>
                      <span className="text-[#8d8478]">{Math.round(expr[key] ?? 0)}°</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={1}
                      value={expr[key] ?? 0}
                      onChange={(e) => setExpr((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="w-full accent-[#7fa7c4]"
                    />
                  </label>
                ))}
              </div>
              {rigReport && selectedRecord && (
                <div className="border-t border-white/8 pt-3 space-y-2">
                  <div className="text-[10px] leading-snug text-[#968e82]">
                    {rigReport.summary}
                    {deformStats.movedVerts > 0
                      ? ` · Live displacement: ${deformStats.maxDeltaMm.toFixed(1)}mm across ${deformStats.movedVerts} face vertices.`
                      : ''}
                  </div>
                  <button
                    type="button"
                    disabled={exportingGlb}
                    onClick={handleExportRiggedGlb}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-white/12 bg-[#1e1b17] py-1.5 text-[11px] font-medium text-[#ece6dc] hover:bg-[#2a2520] disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[#e09f3e]" />
                    {exportingGlb ? 'Exporting GLB...' : 'Export Rigged GLB'}
                  </button>
                </div>
              )}
            </>
          )}

          {rightTab === 'lipsync' && (
            <div className="space-y-5">
              {/* Audio Waveform Lip-Sync */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold text-[#ece6dc]">Audio Waveform Lip-Sync</div>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-white/12 bg-[#1e1b17] py-2 text-xs font-medium text-[#ece6dc] hover:bg-[#2a2520] cursor-pointer"
                >
                  <FileAudio className="h-3.5 w-3.5 text-[#e09f3e]" />
                  {audioFileName ? audioFileName : 'Upload Audio (.wav / .mp3)'}
                </button>

                {audioFrames.length > 0 && (
                  <>
                    <canvas
                      ref={waveformCanvasRef}
                      width={280}
                      height={56}
                      className="w-full rounded border border-white/8"
                    />
                    <audio
                      ref={audioElRef}
                      src={audioObjectUrl ?? undefined}
                      onEnded={() => setAudioPlaying(false)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const el = audioElRef.current;
                        if (!el) return;
                        if (audioPlaying) {
                          el.pause();
                          setAudioPlaying(false);
                        } else {
                          el.currentTime = 0;
                          void el.play();
                          setAudioPlaying(true);
                        }
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#e09f3e] py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#eab259] cursor-pointer"
                    >
                      {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {audioPlaying ? 'Pause Audio Sync' : 'Play Audio Sync'}
                    </button>
                  </>
                )}
              </div>

              {/* Deterministic Text Viseme Lip-Sync */}
              <div className="space-y-2.5 border-t border-white/8 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#ece6dc]">Text-to-Viseme Test</span>
                  <select
                    value={lipFps}
                    onChange={(e) => setLipFps(Number(e.target.value) === 24 ? 24 : 12)}
                    className="rounded border border-white/10 bg-[#100f0e] px-1.5 py-0.5 text-[10px] text-[#e4dcd0]"
                  >
                    <option value={12}>12 fps</option>
                    <option value={24}>24 fps</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={lipText}
                  onChange={(e) => setLipText(e.target.value)}
                  className="w-full rounded-md border border-white/10 bg-[#100f0e] p-2.5 text-xs text-[#f0ebe3] focus:border-[#e09f3e]/60 focus:outline-none"
                  placeholder="Type a line to test jaw/mouth timing..."
                />
                <button
                  type="button"
                  onClick={() => setTextPlaying((p) => !p)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#e09f3e]/40 bg-[#e09f3e]/14 py-1.5 text-xs font-medium text-[#f4d08c] hover:bg-[#e09f3e]/24 cursor-pointer"
                >
                  {textPlaying ? <Square className="h-3 w-3" /> : <Play className="h-3.5 w-3.5" />}
                  {textPlaying ? 'Stop Text Sync' : 'Play Text Sync'}
                </button>
                <p className="text-[10px] text-[#7c7469]">
                  Deterministic phonetic mapping (no AI). Swap in real recorded VO audio above anytime.
                </p>
              </div>
            </div>
          )}

          {rightTab === 'mocap' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#ece6dc]">Live Face Tracking</div>
                <p className="text-[11px] leading-relaxed text-[#8d8478]">
                  Uses MediaPipe FaceLandmarker (1.5.0) to drive all 8 face morphs + head pose from a webcam or uploaded video file.
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#837b70]">
                  <span>Permission: <strong className="text-[#c9c1b6]">{permState ?? 'unknown'}</strong></span>
                  <span>Model: <strong className={mpStatus === 'ready' ? 'text-[#7fd196]' : mpStatus === 'error' ? 'text-[#e58c8c]' : 'text-[#c9c1b6]'}>{mpStatus}</strong></span>
                </div>
                {mpSourceUsed && (
                  <div className="text-[10px] text-[#756e64]">WASM: {mpSourceUsed}</div>
                )}
              </div>

              {camError && (
                <div className="rounded border border-[#d46262]/40 bg-[#2a1515] p-2.5 space-y-1 text-[11px] text-[#f4b6b6]">
                  <div className="font-semibold text-[#ffd0d0]">{camError.title}</div>
                  <div className="leading-snug">{camError.detail}</div>
                  <div className="text-[10px] leading-snug text-[#dca3a3]">{camError.hint}</div>
                </div>
              )}

              {mpError && (
                <div className="rounded border border-[#e09f3e]/40 bg-[#291e11] p-2.5 space-y-2 text-[11px] text-[#f2cf96]">
                  <div>{mpError}</div>
                  <button
                    type="button"
                    onClick={() => void ensureFaceLandmarker(true).catch(() => {})}
                    className="inline-flex items-center gap-1 rounded bg-[#e09f3e] px-2.5 py-1 text-[10px] font-semibold text-[#14100d] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry MediaPipe Load
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={camLoading}
                  onClick={() => (camActive ? stopAllTracking() : void startWebcamTracking())}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    camActive
                      ? 'bg-[#2a1b1b] border border-[#d46262]/45 text-[#f4b6b6]'
                      : 'bg-[#e09f3e] text-[#14100d] hover:bg-[#eab259]'
                  }`}
                >
                  {camActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                  {camLoading ? 'Starting MediaPipe...' : camActive ? 'Stop Webcam Tracking' : 'Start Webcam Tracking'}
                </button>

                <button
                  type="button"
                  disabled={camLoading}
                  onClick={() => videoTrackInputRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-white/12 bg-[#1e1b17] py-2 text-xs font-medium text-[#ece6dc] hover:bg-[#2a2520] disabled:opacity-50 cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5 text-[#7fa7c4]" />
                  {trackVideoName ? `Video: ${trackVideoName}` : 'Track from Video File (.mp4/.webm)'}
                </button>

                {trackVideoActive && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const vid = videoRef.current;
                        if (!vid) return;
                        if (vid.paused) {
                          void vid.play();
                          setTrackVideoPlaying(true);
                        } else {
                          vid.pause();
                          setTrackVideoPlaying(false);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-white/12 bg-[#1e1b17] py-1.5 text-[11px] text-[#ece6dc] cursor-pointer"
                    >
                      {trackVideoPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {trackVideoPlaying ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={stopAllTracking}
                      className="rounded border border-white/12 bg-[#1e1b17] px-3 py-1.5 text-[11px] text-[#f4b6b6] cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-white/8 pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-[#d6cec2]">On-Twos Take (12 fps)</span>
                  <span className="text-[#8d8478]">{recordedFrames.length}f</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!camActive && !trackVideoActive}
                    onClick={() => {
                      if (!recordingTake) setRecordedFrames([]);
                      setRecordingTake((r) => !r);
                    }}
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40 ${
                      recordingTake
                        ? 'bg-[#992d2d] text-white'
                        : 'border border-white/12 bg-[#1e1b17] text-[#ece6dc] hover:bg-[#2a2520]'
                    }`}
                  >
                    {recordingTake ? 'Stop Rec' : 'Record'}
                  </button>
                  <button
                    type="button"
                    disabled={recordedFrames.length === 0}
                    onClick={handleExportTakeJson}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-white/12 bg-[#1e1b17] px-3 py-1.5 text-xs text-[#ece6dc] hover:bg-[#2a2520] disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
