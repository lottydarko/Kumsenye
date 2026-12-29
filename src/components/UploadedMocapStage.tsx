import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Upload } from 'lucide-react';
import { autoRigFaceIfNeeded, detectHeadRegion, type DetectedHeadRegion } from '../lib/autoFaceRigger';
import {
  applyFaceExpressionToModel,
  ZERO_FACE_EXPR,
} from '../lib/faceExpressionEngine';
import {
  DEFAULT_FACE_OVERLAY_CONFIG,
  detectFaceAnchorsFromModel,
  FaceOverlayController,
  liveExprToOverlayParams,
  type FaceOverlayConfig,
} from '../lib/faceOverlaySystem';
import type { LiveExpression } from '../lib/faceTracker';
import type { RigRestSnapshot } from '../lib/poseTracker';
import { getStoredModelBinary } from '../lib/projectModelStore';
import {
  applyLightingPresetImmediate,
  autoMapBonesToContract,
  createContactShadowDisc,
  createStudioLightRig,
  createStudioRenderer,
  loadStudioModel,
  type StudioLightRig,
} from '../lib/studioSceneHelpers';
import type {
  BodyBoneEulerMap,
  BodyBoneName,
  FaceExpressionState,
  StudioLightingPreset,
  UploadedModelRecord,
} from '../types/kumsenye';

export interface UploadedStageStats {
  loaded: boolean;
  name: string;
  totalBones: number;
  mappedContractBones: number;
  morphCount: number;
  heightM: number;
  overlaySource?: 'detecting' | 'mediapipe' | 'pixel' | 'geometry' | 'off';
}

export interface UploadedHeadPose {
  pitch: number;
  yaw: number;
  roll: number;
}

interface UploadedMocapStageProps {
  record: UploadedModelRecord | null;
  liveExpr: LiveExpression;
  headPose?: UploadedHeadPose | null;
  bodyPose: BodyBoneEulerMap | null;
  pelvisSway: [number, number, number] | null;
  lighting: StudioLightingPreset;
  showSkeleton: boolean;
  cameraMode: 'full' | 'head' | 'waist' | 'profile';
  resetSignal: number;
  overlayConfig?: FaceOverlayConfig;
  redetectSignal?: number;
  onUploadClick: () => void;
  onStats?: (stats: UploadedStageStats) => void;
  onRigRestReady?: (snap: RigRestSnapshot | null) => void;
  onOverlaySourceChange?: (src: 'detecting' | 'mediapipe' | 'pixel' | 'geometry' | 'off') => void;
}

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

function toMicroExpression(raw: number, deadzone: number, ceiling: number): number {
  if (raw <= deadzone) return 0;
  const norm = Math.max(0, Math.min(1, (raw - deadzone) / Math.max(0.05, 1 - deadzone)));
  return Math.round(Math.min(ceiling, norm * ceiling) * 1000) / 1000;
}

function liveExprToState(
  e: LiveExpression,
  headPose: UploadedHeadPose | null | undefined,
  useHeadFallback: boolean,
  overlayEnabled: boolean
): FaceExpressionState {
  // When Claymation Cel-Shaded overlay is active, keep head mesh sculpted rest shape untouched
  // and only rotate Head/Neck bones (zero destructive vertex pulling on nose/mustache/eyes!).
  if (overlayEnabled) {
    return {
      ...ZERO_FACE_EXPR,
      headPitch: useHeadFallback && headPose ? headPose.pitch : 0,
      headYaw: useHeadFallback && headPose ? headPose.yaw : 0,
      headRoll: useHeadFallback && headPose ? headPose.roll : 0,
    };
  }
  const cornerDrop = Math.max(0, -((e.lipLiftLeft ?? 0) + (e.lipLiftRight ?? 0)) * 0.5);
  const rawFrown = Math.max((e.mouthPress ?? 0) * 0.55, cornerDrop * 0.85);
  const rawSquint = ((e.cheekSquintLeft ?? 0) + (e.cheekSquintRight ?? 0)) * 0.5;

  return {
    ...ZERO_FACE_EXPR,
    jawOpen: toMicroExpression(e.frame.jawOpen ?? 0, 0.06, 0.95),
    smile: toMicroExpression(e.smile ?? 0, 0.14, 0.72),
    frown: toMicroExpression(rawFrown, 0.16, 0.68),
    browRaise: toMicroExpression(e.frame.browRaise ?? 0, 0.14, 0.72),
    browFurrow: toMicroExpression(e.browDown ?? 0, 0.16, 0.68),
    blink: toMicroExpression(e.frame.blink ?? 0, 0.1, 1.0),
    squint: toMicroExpression(rawSquint, 0.22, 0.55),
    cheekPuff: toMicroExpression(e.cheekPuff ?? 0, 0.28, 0.5),
    headPitch: useHeadFallback && headPose ? headPose.pitch : 0,
    headYaw: useHeadFallback && headPose ? headPose.yaw : 0,
    headRoll: useHeadFallback && headPose ? headPose.roll : 0,
  };
}

/**
 * Builds an exact RigRestSnapshot from a loaded Three.js character hierarchy (handling
 * scaled/rotated Armature roots and skipped intermediate bones) so poseTracker.ts outputs
 * rest-relative deltas that hit target world orientations precisely.
 */
function buildUploadedRigRestSnapshot(
  root: THREE.Object3D,
  byName: Map<string, THREE.Bone>,
  mapped: Partial<Record<BodyBoneName, string>>
): RigRestSnapshot | null {
  const entries = Object.entries(mapped) as [BodyBoneName, string][];
  if (entries.length < 3) return null;

  root.updateMatrixWorld(true);

  const contractByUuid = new Map<string, BodyBoneName>();
  for (const [cName, rigName] of entries) {
    const b = byName.get(rigName);
    if (b) contractByUuid.set(b.uuid, cName);
  }

  const rigBoneNames: string[] = [];
  const parentByName = new Map<BodyBoneName, string>();
  const restLocalPos = new Map<BodyBoneName, THREE.Vector3>();
  const restLocalQuat = new Map<BodyBoneName, THREE.Quaternion>();
  const restWorldPos = new Map<BodyBoneName, THREE.Vector3>();
  const restWorldQuat = new Map<BodyBoneName, THREE.Quaternion>();

  for (const [cName, rigName] of entries) {
    const b = byName.get(rigName);
    if (!b) continue;
    rigBoneNames.push(cName);
    restWorldPos.set(cName, b.getWorldPosition(new THREE.Vector3()));
    restWorldQuat.set(cName, b.getWorldQuaternion(new THREE.Quaternion()).normalize());
  }

  for (const [cName, rigName] of entries) {
    const b = byName.get(rigName);
    if (!b) continue;
    let p = b.parent;
    let parentContract: BodyBoneName | undefined;
    while (p) {
      const hit = contractByUuid.get(p.uuid);
      if (hit) {
        parentContract = hit;
        break;
      }
      p = p.parent;
    }
    const worldQ = restWorldQuat.get(cName)!;
    const worldP = restWorldPos.get(cName)!;
    if (parentContract && restWorldQuat.has(parentContract)) {
      parentByName.set(cName, parentContract);
      const pWorldQ = restWorldQuat.get(parentContract)!;
      const pWorldP = restWorldPos.get(parentContract)!;
      const relQ = pWorldQ.clone().invert().multiply(worldQ).normalize();
      const relP = worldP.clone().sub(pWorldP).applyQuaternion(pWorldQ.clone().invert());
      restLocalQuat.set(cName, relQ);
      restLocalPos.set(cName, relP);
    } else {
      restLocalQuat.set(cName, worldQ.clone());
      restLocalPos.set(cName, worldP.clone());
    }
  }

  return {
    rigBoneNames,
    parentByName,
    restLocalPos,
    restLocalQuat,
    restWorldPos,
    restWorldQuat,
  };
}

export function UploadedMocapStage({
  record,
  liveExpr,
  headPose,
  bodyPose,
  pelvisSway,
  lighting,
  showSkeleton,
  cameraMode,
  resetSignal,
  overlayConfig,
  redetectSignal = 0,
  onUploadClick,
  onStats,
  onRigRestReady,
  onOverlaySourceChange,
}: UploadedMocapStageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const lightsRef = useRef<StudioLightRig | null>(null);

  const rootRef = useRef<THREE.Object3D | null>(null);
  const skelHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const overlayRef = useRef<FaceOverlayController | null>(null);
  const regionRef = useRef<DetectedHeadRegion | null>(null);
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const bonesRef = useRef<THREE.Bone[]>([]);
  const boneByNameRef = useRef<Map<string, THREE.Bone>>(new Map());
  const contractMapRef = useRef<Partial<Record<BodyBoneName, string>>>({});
  const restQuatsRef = useRef<Map<string, THREE.Quaternion>>(new Map());
  const restPelvisPosRef = useRef<THREE.Vector3 | null>(null);
  const modelHeightRef = useRef<number>(1.9);
  const requestRenderRef = useRef<() => void>(() => {});
  const detectRunIdRef = useRef<number>(0);

  const effectiveCfg = overlayConfig ?? DEFAULT_FACE_OVERLAY_CONFIG;
  const effectiveCfgRef = useRef<FaceOverlayConfig>(effectiveCfg);
  effectiveCfgRef.current = effectiveCfg;

  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;
  const onRigRestReadyRef = useRef(onRigRestReady);
  onRigRestReadyRef.current = onRigRestReady;
  const onOverlaySourceRef = useRef(onOverlaySourceChange);
  onOverlaySourceRef.current = onOverlaySourceChange;

  const latestPoseInputsRef = useRef<{
    liveExpr: LiveExpression;
    headPose: UploadedHeadPose | null | undefined;
    bodyPose: BodyBoneEulerMap | null;
    pelvisSway: [number, number, number] | null;
  }>({ liveExpr, headPose, bodyPose, pelvisSway });
  latestPoseInputsRef.current = { liveExpr, headPose, bodyPose, pelvisSway };

  const applyLatestPose = () => {
    const bones = bonesRef.current;
    if (bones.length === 0 && morphMeshesRef.current.length === 0 && !overlayRef.current) return;
    const { liveExpr: expr, headPose: hp, bodyPose: bp, pelvisSway: sway } =
      latestPoseInputsRef.current;

    const hasOverlay = Boolean(overlayRef.current && effectiveCfgRef.current.enabled);
    const hasBodyHead = Boolean(bp && (bp.head || bp.neck_01 || bp.neck_02));
    const exprState = liveExprToState(expr, hp, !hasBodyHead, hasOverlay);
    applyFaceExpressionToModel(morphMeshesRef.current, bones, restQuatsRef.current, exprState);

    // Drive Claymation + Cel-Shaded + Telltale talking mouth & blinking eyelid overlay
    if (overlayRef.current && effectiveCfgRef.current.enabled) {
      overlayRef.current.update(liveExprToOverlayParams(expr));
    }

    // 24-bone body retargeting (rest-relative Euler XYZ degrees from MediaPipe Pose)
    if (bp) {
      const deg = Math.PI / 180;
      const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
      const tmpQuat = new THREE.Quaternion();
      const map = contractMapRef.current;
      const byName = boneByNameRef.current;
      const rests = restQuatsRef.current;

      for (const [contractBone, rot] of Object.entries(bp) as [BodyBoneName, [number, number, number]][]) {
        const rigBoneName = map[contractBone];
        if (!rigBoneName || !rot) continue;
        const bone = byName.get(rigBoneName);
        const rest = bone ? rests.get(bone.uuid) : undefined;
        if (!bone || !rest) continue;
        tmpEuler.set(rot[0] * deg, rot[1] * deg, rot[2] * deg, 'XYZ');
        tmpQuat.setFromEuler(tmpEuler);
        bone.quaternion.copy(rest).multiply(tmpQuat);
      }

      if (sway && map.pelvis && restPelvisPosRef.current) {
        const pb = byName.get(map.pelvis);
        if (pb) {
          pb.position.set(
            restPelvisPosRef.current.x + sway[0] * 0.4,
            restPelvisPosRef.current.y + sway[1] * 0.4,
            restPelvisPosRef.current.z + sway[2] * 0.4
          );
        }
      }
    }

    requestRenderRef.current();
  };

  const runVisualFaceDetection = (root: THREE.Object3D, bones: THREE.Bone[], region: DetectedHeadRegion) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const runId = ++detectRunIdRef.current;
    onOverlaySourceRef.current?.('detecting');

    void detectFaceAnchorsFromModel(renderer, root, bones, region)
      .then((anchors) => {
        if (runId !== detectRunIdRef.current) return;
        if (!overlayRef.current || rootRef.current !== root) return;
        overlayRef.current.setAnchors(anchors);
        onOverlaySourceRef.current?.(anchors.source);
        applyLatestPose();
      })
      .catch(() => {
        if (runId === detectRunIdRef.current) {
          onOverlaySourceRef.current?.('geometry');
        }
      });
  };

  // Init isolated Three.js canvas once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioRenderer(container, { clearColor: 0x12100e });
    const { renderer, scene, isSoftwareGl } = bundle;
    rendererRef.current = renderer;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      100
    );
    camera.position.set(0, 1.35, 3.1);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    const lights = createStudioLightRig(scene, 7);
    lightsRef.current = lights;
    applyLightingPresetImmediate(scene, renderer, lights, lighting);

    const grid = new THREE.GridHelper(14, 28, 0x3b352d, 0x24201c);
    grid.position.y = 0.002;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.4;
    scene.add(grid);

    const shadow = createContactShadowDisc(1.5, 0.48);
    scene.add(shadow);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 65);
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
          frameId = window.setTimeout(cb, 65);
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
      detectRunIdRef.current += 1;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      overlayRef.current?.dispose();
      overlayRef.current = null;
      onRigRestReadyRef.current?.(null);
      bundle.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lighting mood
  useEffect(() => {
    if (!sceneRef.current || !rendererRef.current || !lightsRef.current) return;
    applyLightingPresetImmediate(sceneRef.current, rendererRef.current, lightsRef.current, lighting);
    requestRenderRef.current();
  }, [lighting]);

  // SkeletonHelper toggle
  useEffect(() => {
    if (skelHelperRef.current) {
      skelHelperRef.current.visible = showSkeleton;
      requestRenderRef.current();
    }
  }, [showSkeleton]);

  // Sync live overlay config updates (style, offsets, guides, mask strength)
  useEffect(() => {
    if (overlayRef.current) {
      overlayRef.current.setConfig(effectiveCfg);
      applyLatestPose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    effectiveCfg.enabled,
    effectiveCfg.showGuides,
    effectiveCfg.style,
    effectiveCfg.mouthOffsetX,
    effectiveCfg.mouthOffsetY,
    effectiveCfg.mouthScale,
    effectiveCfg.mouthHeightScale,
    effectiveCfg.maskStrength,
    effectiveCfg.eyeOffsetY,
    effectiveCfg.eyeSpread,
    effectiveCfg.eyeScale,
    effectiveCfg.blinkEnabled,
  ]);

  // Trigger manual face re-detection when user clicks Re-detect
  useEffect(() => {
    if (redetectSignal > 0 && rootRef.current && regionRef.current) {
      runVisualFaceDetection(rootRef.current, bonesRef.current, regionRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redetectSignal]);

  // Camera framing
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const h = modelHeightRef.current || 1.9;
    if (cameraMode === 'head') {
      cam.position.set(0.18, h * 0.87, h * 0.56);
      ctrl.target.set(0, h * 0.84, 0);
    } else if (cameraMode === 'waist') {
      cam.position.set(0.25, h * 0.72, h * 1.15);
      ctrl.target.set(0, h * 0.65, 0);
    } else if (cameraMode === 'profile') {
      cam.position.set(h * 1.35, h * 0.62, 0.2);
      ctrl.target.set(0, h * 0.54, 0);
    } else {
      cam.position.set(0.6, h * 0.72, h * 1.85);
      ctrl.target.set(0, h * 0.5, 0);
    }
    ctrl.update();
    requestRenderRef.current();
  }, [cameraMode, resetSignal]);

  // Load selected uploaded GLB / GLTF / FBX lazily
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    detectRunIdRef.current += 1;
    setLoadError(null);

    if (overlayRef.current) {
      overlayRef.current.dispose();
      overlayRef.current = null;
    }
    regionRef.current = null;

    if (skelHelperRef.current) {
      scene.remove(skelHelperRef.current);
      skelHelperRef.current.dispose();
      skelHelperRef.current = null;
    }
    if (rootRef.current) {
      scene.remove(rootRef.current);
      disposeTree(rootRef.current);
      rootRef.current = null;
    }
    morphMeshesRef.current = [];
    bonesRef.current = [];
    boneByNameRef.current.clear();
    contractMapRef.current = {};
    restQuatsRef.current.clear();
    restPelvisPosRef.current = null;

    if (!record) {
      setLoading(false);
      onRigRestReadyRef.current?.(null);
      onOverlaySourceRef.current?.('off');
      onStatsRef.current?.({
        loaded: false,
        name: '',
        totalBones: 0,
        mappedContractBones: 0,
        morphCount: 0,
        heightM: 1.9,
      });
      requestRenderRef.current();
      return;
    }

    setLoading(true);
    const targetH = 1.9;
    getStoredModelBinary(record.id)
      .then((bin) => {
        if (!bin) throw new Error('Model binary not found in project storage.');
        return loadStudioModel(
          {
            buffer: bin.buffer,
            extras: bin.extras,
            format: record.format,
            hasMissingTextures: record.hasMissingTextures && bin.extras.length === 0,
          },
          { targetHeightM: targetH }
        );
      })
      .then((info) => {
        if (cancelled) {
          disposeTree(info.root);
          return;
        }
        if (record.category === 'characters' || info.bones.length >= 6) {
          autoRigFaceIfNeeded(info);
        }
        const byName = new Map<string, THREE.Bone>();
        const rests = new Map<string, THREE.Quaternion>();
        for (const b of info.bones) {
          byName.set(b.name, b);
          rests.set(b.uuid, b.quaternion.clone());
        }
        const mapped = autoMapBonesToContract(info.bones);
        const pelvisName = mapped.pelvis;
        if (pelvisName) {
          const pb = byName.get(pelvisName);
          if (pb) restPelvisPosRef.current = pb.position.clone();
        }

        scene.add(info.root);
        rootRef.current = info.root;
        morphMeshesRef.current = info.morphMeshes;
        bonesRef.current = info.bones;
        boneByNameRef.current = byName;
        contractMapRef.current = mapped;
        restQuatsRef.current = rests;
        modelHeightRef.current = info.heightM;

        // Build curved Claymation Cel-Shaded Talking Mouth & Blinking Eyelid Overlay
        const meshes: THREE.Mesh[] = [];
        info.root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        const region =
          (info.root.userData.detectedHeadRegion as DetectedHeadRegion | undefined) ??
          detectHeadRegion(info.root, meshes, info.bones);
        regionRef.current = region;

        if (region) {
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
          overlayRef.current = new FaceOverlayController(
            info.root,
            info.bones,
            region,
            initAnchors,
            effectiveCfgRef.current
          );
          // Immediately refine exact eye & lip anchors using MediaPipe + pixel detection on the rendered head!
          runVisualFaceDetection(info.root, info.bones, region);
        }

        // Publish exact RigRestSnapshot so MediaPipe Pose emits deltas for uploaded GLBs
        onRigRestReadyRef.current?.(buildUploadedRigRestSnapshot(info.root, byName, mapped));

        if (info.bones.length > 0) {
          const helper = new THREE.SkeletonHelper(info.root);
          helper.visible = showSkeleton;
          scene.add(helper);
          skelHelperRef.current = helper;
        }

        onStatsRef.current?.({
          loaded: true,
          name: record.name,
          totalBones: info.bones.length,
          mappedContractBones: Object.keys(mapped).length,
          morphCount: info.morphNames.length,
          heightM: info.heightM,
        });

        if (cameraRef.current && controlsRef.current) {
          const h = info.heightM || 1.9;
          cameraRef.current.position.set(0.6, h * 0.72, h * 1.85);
          controlsRef.current.target.set(0, h * 0.5, 0);
          controlsRef.current.update();
        }
        applyLatestPose();
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load uploaded model.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.id]);

  // Apply live face expression, overlay animation, & 24-bone MediaPipe body pose retargeting
  useEffect(() => {
    applyLatestPose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveExpr, headPose, bodyPose, pelvisSway]);

  return (
    <div className="relative h-full w-full bg-[#12100e]">
      <div ref={mountRef} className="absolute inset-0" />

      {!record && !loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm rounded-lg border border-white/10 bg-[#171513] p-6 text-center shadow-xl">
            <h2 className="font-display text-base font-semibold text-[#f2ece2]">
              No uploaded model selected
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#958c80]">
              Mocap is synced with your Gallery uploads. Upload a GLB, FBX, or ZIP character to retarget live body and face tracking onto it.
            </p>
            <button
              type="button"
              onClick={onUploadClick}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-4 py-2 text-xs font-semibold text-[#14100d] hover:bg-[#eab259] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Character GLB / FBX
            </button>
          </div>
        </div>
      )}

      {(loading || loadError) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center">
          <div className="rounded-md border border-white/12 bg-[#181512] px-4 py-2 text-xs text-[#ece5da]">
            {loadError ? `Load error: ${loadError}` : 'Loading uploaded model for mocap...'}
          </div>
        </div>
      )}
    </div>
  );
}
