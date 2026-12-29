import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { BODY_TRACKED_BONES, type BodyBoneName, type StudioLightingPreset, type StudioSetId } from '../types/kumsenye';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  isSoftwareGl: boolean;
  pmrem: THREE.PMREMGenerator;
  envTexture: THREE.Texture;
  dispose: () => void;
}

export function createStudioRenderer(
  container: HTMLElement,
  opts?: { clearColor?: number }
): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const clearHex = opts?.clearColor ?? 0x11100f;
  scene.background = new THREE.Color(clearHex);
  scene.fog = new THREE.FogExp2(clearHex, 0.032);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;

  return {
    renderer,
    scene,
    isSoftwareGl,
    pmrem,
    envTexture,
    dispose: () => {
      envTexture.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}

export interface StudioLightRig {
  key: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
  rim: THREE.DirectionalLight;
  practical: THREE.PointLight;
}

export function createStudioLightRig(scene: THREE.Scene, shadowRadius = 8): StudioLightRig {
  const key = new THREE.DirectionalLight(0xffdca8, 2.2);
  key.position.set(5, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 28;
  key.shadow.camera.left = -shadowRadius;
  key.shadow.camera.right = shadowRadius;
  key.shadow.camera.top = shadowRadius;
  key.shadow.camera.bottom = -shadowRadius;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.025;
  scene.add(key);

  const fill = new THREE.HemisphereLight(0x8899aa, 0x2a231c, 0.9);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0x9fb8c9, 1.0);
  rim.position.set(-5, 4, -5);
  scene.add(rim);

  const practical = new THREE.PointLight(0xffb56b, 1.8, 12, 2);
  practical.position.set(0, 2.8, 1.5);
  scene.add(practical);

  return { key, fill, rim, practical };
}

export interface LightingSpec {
  bg: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  practicalColor: number;
  practicalIntensity: number;
  practicalPos: [number, number, number];
  exposure: number;
  accentHex: string;
  label: string;
  note: string;
}

export const LIGHTING_PRESETS: Record<StudioLightingPreset, LightingSpec> = {
  'THE COLD': {
    bg: 0x0e1318,
    fogDensity: 0.042,
    keyColor: 0xc2d4e4,
    keyIntensity: 2.0,
    keyPos: [4.5, 7.5, 4.0],
    hemiSky: 0x6f8fa8,
    hemiGround: 0x1a1e22,
    hemiIntensity: 1.0,
    rimColor: 0x8eb0cc,
    rimIntensity: 1.35,
    practicalColor: 0x99bdd6,
    practicalIntensity: 1.2,
    practicalPos: [-2.0, 2.9, 1.2],
    exposure: 1.05,
    accentHex: '#7fa7c4',
    label: 'THE COLD',
    note: 'Flat overcast fluorescent key with cool slate shadow bed.',
  },
  'THE ROOM': {
    bg: 0x14100d,
    fogDensity: 0.036,
    keyColor: 0xffd093,
    keyIntensity: 2.45,
    keyPos: [4.2, 6.0, 4.8],
    hemiSky: 0x9f8b75,
    hemiGround: 0x261c14,
    hemiIntensity: 0.85,
    rimColor: 0xcfa072,
    rimIntensity: 0.95,
    practicalColor: 0xffab5e,
    practicalIntensity: 3.2,
    practicalPos: [0.8, 2.6, 1.6],
    exposure: 1.12,
    accentHex: '#e09f3e',
    label: 'THE ROOM',
    note: 'Cozy late-night tungsten practicals over deep walnut shade.',
  },
  'THE SIGNAL': {
    bg: 0x0d1210,
    fogDensity: 0.048,
    keyColor: 0x9fc2a5,
    keyIntensity: 1.55,
    keyPos: [-3.5, 5.2, 5.0],
    hemiSky: 0x5c7d66,
    hemiGround: 0x1e1913,
    hemiIntensity: 0.78,
    rimColor: 0xe39e4c,
    rimIntensity: 1.6,
    practicalColor: 0x7cb585,
    practicalIntensity: 3.0,
    practicalPos: [0.0, 1.9, 2.2],
    exposure: 1.08,
    accentHex: '#73a87e',
    label: 'THE SIGNAL',
    note: 'Phosphor CRT bounce with warm amber edge rim.',
  },
};

export function applyLightingPresetImmediate(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  lights: StudioLightRig,
  preset: StudioLightingPreset
): void {
  const s = LIGHTING_PRESETS[preset];
  scene.background = new THREE.Color(s.bg);
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.setHex(s.bg);
    scene.fog.density = s.fogDensity;
  }
  lights.key.color.setHex(s.keyColor);
  lights.key.intensity = s.keyIntensity;
  lights.key.position.set(...s.keyPos);
  lights.fill.color.setHex(s.hemiSky);
  lights.fill.groundColor.setHex(s.hemiGround);
  lights.fill.intensity = s.hemiIntensity;
  lights.rim.color.setHex(s.rimColor);
  lights.rim.intensity = s.rimIntensity;
  lights.practical.color.setHex(s.practicalColor);
  lights.practical.intensity = s.practicalIntensity;
  lights.practical.position.set(...s.practicalPos);
  renderer.toneMappingExposure = s.exposure;
}

/** Procedural tactile puppet-clay / matte plaster texture (SRGBColorSpace, zero 404s). */
export function createClayCanvasTexture(
  baseHex: string,
  grainAlpha = 0.08,
  repeat = 2,
  renderer?: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let seed = baseHex.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 13);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.2;
    const light = rand() > 0.5;
    ctx.fillStyle = light
      ? `rgba(255,244,225,${(rand() * grainAlpha).toFixed(3)})`
      : `rgba(18,14,10,${(rand() * grainAlpha * 1.15).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (renderer) {
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  return tex;
}

export function createCheckerTexture(
  aHex: string,
  bHex: string,
  cells = 8,
  repeat = 4,
  renderer?: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cell = size / cells;
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? aHex : bHex;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (renderer) {
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }
  return tex;
}

export function createContactShadowDisc(radius = 1.6, opacity = 0.45): THREE.Mesh {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
  grad.addColorStop(0.55, `rgba(0,0,0,${opacity * 0.45})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.008;
  return mesh;
}

// 1x1 neutral warm clay PNG for missing external GLTF textures (zero 404 console spam)
const NEUTRAL_CLAY_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8+fPnfQAI+gOAnK74XQAAAABJRU5ErkJggg==';

export interface LoadedModelInfo {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  bones: THREE.Bone[];
  morphNames: string[];
  morphMeshes: THREE.Mesh[];
  meshCount: number;
  vertexCount: number;
  triangleCount: number;
  heightM: number;
  sourceScaleApplied: number;
}

export async function loadStudioModel(
  source: {
    url?: string;
    file?: File;
    buffer?: ArrayBuffer;
    extras?: { relPath: string; mimeType: string; buffer: ArrayBuffer }[];
    format?: string;
    hasMissingTextures?: boolean;
  },
  opts?: { targetHeightM?: number; fallbackTintHex?: number }
): Promise<LoadedModelInfo> {
  const manager = new THREE.LoadingManager();
  const tempUrls: string[] = [];
  const extrasMap = new Map<string, string>();

  if (source.extras && source.extras.length > 0) {
    for (const ex of source.extras) {
      const b = new Blob([ex.buffer], { type: ex.mimeType });
      const u = URL.createObjectURL(b);
      tempUrls.push(u);
      const norm = ex.relPath.replace(/\\/g, '/').replace(/^\.\//, '');
      extrasMap.set(norm.toLowerCase(), u);
      const base = norm.split('/').pop();
      if (base) extrasMap.set(base.toLowerCase(), u);
    }
  }

  manager.setURLModifier((u) => {
    if (extrasMap.size > 0 && !u.startsWith('blob:') && !u.startsWith('data:')) {
      const cleaned = u.replace(/\\/g, '/').replace(/^.*?\//, '').replace(/^\.\//, '').toLowerCase();
      const hitExact = extrasMap.get(cleaned);
      if (hitExact) return hitExact;
      const base = u.split('/').pop()?.split('?')[0]?.toLowerCase() || '';
      const hitBase = extrasMap.get(base);
      if (hitBase) return hitBase;
    }
    if (source.hasMissingTextures) {
      if (/\/textures\/[^/]+\.(jpg|jpeg|png|webp)$/i.test(u) || /^textures\//i.test(u)) {
        return NEUTRAL_CLAY_DATA_URL;
      }
    }
    return u;
  });

  let ext = (source.format || '').toLowerCase();
  let url = source.url || '';

  if (source.file) {
    const objectUrl = URL.createObjectURL(source.file);
    tempUrls.push(objectUrl);
    url = objectUrl;
    const match = source.file.name.match(/\.([a-z0-9]+)$/i);
    if (match) ext = match[1].toLowerCase();
  } else if (source.buffer) {
    const mime =
      ext === 'gltf'
        ? 'model/gltf+json'
        : ext === 'glb'
          ? 'model/gltf-binary'
          : 'application/octet-stream';
    const objectUrl = URL.createObjectURL(new Blob([source.buffer], { type: mime }));
    tempUrls.push(objectUrl);
    url = objectUrl;
  } else if (!ext) {
    const match = url.match(/\.([a-z0-9]+)(?:\?|$)/i);
    if (match) ext = match[1].toLowerCase();
  }

  try {
    let rawRoot: THREE.Object3D;
    let animations: THREE.AnimationClip[] = [];

    if (ext === 'fbx') {
      const fbxLoader = new FBXLoader(manager);
      const group = await fbxLoader.loadAsync(url);
      rawRoot = group;
      animations = group.animations ?? [];
    } else {
      const gltfLoader = new GLTFLoader(manager);
      const gltf = await gltfLoader.loadAsync(url);
      rawRoot = gltf.scene;
      animations = gltf.animations ?? [];
    }

    const wrapper = new THREE.Group();
    wrapper.name = 'StudioModelRoot';
    wrapper.add(rawRoot);

    const boneSet = new Set<THREE.Bone>();
    const morphNameSet = new Set<string>();
    const morphMeshes: THREE.Mesh[] = [];
    let meshCount = 0;
    let vertexCount = 0;
    let triangleCount = 0;

    rawRoot.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        boneSet.add(child as THREE.Bone);
      }
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        meshCount += 1;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const pos = mesh.geometry?.getAttribute('position');
        if (pos) vertexCount += pos.count;
        const idx = mesh.geometry?.getIndex();
        if (idx) triangleCount += Math.floor(idx.count / 3);
        else if (pos) triangleCount += Math.floor(pos.count / 3);

        if (source.hasMissingTextures && extrasMap.size === 0) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: opts?.fallbackTintHex ?? 0x8e8378,
            roughness: 0.84,
            metalness: 0.08,
          });
        }
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          const names = Object.keys(mesh.morphTargetDictionary);
          if (names.length > 0) {
            morphMeshes.push(mesh);
            names.forEach((n) => morphNameSet.add(n));
          }
        }
      }
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = child as THREE.SkinnedMesh;
        sm.skeleton?.bones.forEach((b) => boneSet.add(b));
      }
    });

    // Normalize scale & ground bottom-center at y = 0
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawRoot);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    let scaleApplied = 1;
    const targetH = opts?.targetHeightM ?? 1.9;
    if (Number.isFinite(size.y) && size.y > 0.0001) {
      scaleApplied = targetH / size.y;
      rawRoot.scale.multiplyScalar(scaleApplied);
    }

    wrapper.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(rawRoot);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    rawRoot.position.x -= scaledCenter.x;
    rawRoot.position.z -= scaledCenter.z;
    rawRoot.position.y -= scaledBox.min.y;
    wrapper.updateMatrixWorld(true);

    const finalBox = new THREE.Box3().setFromObject(wrapper);
    const finalHeight = finalBox.getSize(new THREE.Vector3()).y || size.y || targetH;

    void center;

    return {
      root: wrapper,
      animations,
      bones: Array.from(boneSet),
      morphNames: Array.from(morphNameSet),
      morphMeshes,
      meshCount,
      vertexCount,
      triangleCount,
      heightM: finalHeight,
      sourceScaleApplied: scaleApplied,
    };
  } finally {
    for (const u of tempUrls) URL.revokeObjectURL(u);
  }
}

export function autoMapBonesToContract(
  bones: THREE.Bone[]
): Partial<Record<BodyBoneName, string>> {
  const candidates: Record<BodyBoneName, RegExp[]> = {
    root: [/^root$/i, /armature/i, /hips_root/i],
    pelvis: [/pelvis/i, /hips$/i, /hip$/i, /root_hips/i],
    spine_01: [/spine[_.]?0?1$/i, /^spine$/i, /lower[_]?spine/i],
    spine_02: [/spine[_.]?0?2$/i, /spine1/i, /mid[_]?spine/i],
    spine_03: [/spine[_.]?0?3$/i, /spine2/i, /chest$/i],
    spine_04: [/spine[_.]?0?4$/i, /upper[_]?chest/i],
    spine_05: [/spine[_.]?0?5$/i, /torso[_]?top/i],
    neck_01: [/neck[_.]?0?1$/i, /^neck$/i, /neck_base/i],
    neck_02: [/neck[_.]?0?2$/i, /neck1/i, /upper[_]?neck/i],
    head: [/^head$/i, /head_01/i, /mixamorig:?head$/i, /bip01.*head$/i],
    clavicle_l: [/clavicle[_.]?l/i, /leftshoulder/i, /shoulder[_.]?l/i, /l[_]?clavicle/i],
    upperarm_l: [/upperarm[_.]?l/i, /leftarm$/i, /arm[_.]?l$/i, /l[_]?upperarm/i],
    lowerarm_l: [/lowerarm[_.]?l/i, /leftforearm/i, /forearm[_.]?l/i, /elbow[_.]?l/i],
    hand_l: [/hand[_.]?l$/i, /lefthand$/i, /wrist[_.]?l/i, /l[_]?hand$/i],
    clavicle_r: [/clavicle[_.]?r/i, /rightshoulder/i, /shoulder[_.]?r/i, /r[_]?clavicle/i],
    upperarm_r: [/upperarm[_.]?r/i, /rightarm$/i, /arm[_.]?r$/i, /r[_]?upperarm/i],
    lowerarm_r: [/lowerarm[_.]?r/i, /rightforearm/i, /forearm[_.]?r/i, /elbow[_.]?r/i],
    hand_r: [/hand[_.]?r$/i, /righthand$/i, /wrist[_.]?r/i, /r[_]?hand$/i],
    thigh_l: [/thigh[_.]?l/i, /upper[_.]?leg[_.]?l/i, /leftupleg/i, /upleg[_.]?l/i, /l[_]?thigh/i],
    calf_l: [/calf[_.]?l/i, /lower[_.]?leg[_.]?l/i, /leftleg$/i, /shin[_.]?l/i, /knee[_.]?l/i, /l[_]?calf/i],
    foot_l: [/foot[_.]?l$/i, /leftfoot$/i, /ankle[_.]?l/i, /l[_]?foot/i],
    thigh_r: [/thigh[_.]?r/i, /upper[_.]?leg[_.]?r/i, /rightupleg/i, /upleg[_.]?r/i, /r[_]?thigh/i],
    calf_r: [/calf[_.]?r/i, /lower[_.]?leg[_.]?r/i, /rightleg$/i, /shin[_.]?r/i, /knee[_.]?r/i, /r[_]?calf/i],
    foot_r: [/foot[_.]?r$/i, /rightfoot$/i, /ankle[_.]?r/i, /r[_]?foot/i],
  };

  const out: Partial<Record<BodyBoneName, string>> = {};
  const used = new Set<string>();
  for (const contractBone of BODY_TRACKED_BONES) {
    const exact = bones.find((b) => b.name.toLowerCase() === contractBone.toLowerCase());
    if (exact && !used.has(exact.name)) {
      out[contractBone] = exact.name;
      used.add(exact.name);
      continue;
    }
    const rules = candidates[contractBone] ?? [];
    for (const re of rules) {
      const hit = bones.find((b) => !used.has(b.name) && re.test(b.name));
      if (hit) {
        out[contractBone] = hit.name;
        used.add(hit.name);
        break;
      }
    }
  }
  return out;
}

/**
 * Builds composite 3–12+ part architectural studio sets matching the Update Blueprint:
 * - terrarium-dome: Round dark retrofuturism terrarium dome connected to a 2001 house
 * - koalas: Late-night moody counter & vinyl booth interior
 * - tunnel: Arched concrete transit tunnel with ribs and bulkhead lamps
 * - city-kit: Compact 2001 overcast city street corner kit
 */
export function buildProceduralStudioSet(
  setId: StudioSetId,
  renderer?: THREE.WebGLRenderer,
  isSoftwareGl = false
): THREE.Group {
  const group = new THREE.Group();
  group.name = `Set_${setId}`;

  const concreteTex = createClayCanvasTexture('#4c4b47', 0.11, 4, renderer);
  const darkPlasterTex = createClayCanvasTexture('#36322d', 0.1, 3, renderer);
  const mossTex = createClayCanvasTexture('#3d4e38', 0.12, 3, renderer);
  const asphaltTex = createClayCanvasTexture('#2b2c2e', 0.09, 5, renderer);
  const tileTex = createCheckerTexture('#35312c', '#564e44', 8, 5, renderer);

  const concreteMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.88, metalness: 0.06 });
  const darkWallMat = new THREE.MeshStandardMaterial({ map: darkPlasterTex, roughness: 0.86, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.36, metalness: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9c7b4d, roughness: 0.34, metalness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c412d, roughness: 0.72, metalness: 0.05 });
  const vinylMat = new THREE.MeshStandardMaterial({ color: 0x7a342a, roughness: 0.42, metalness: 0.08 });
  const mossMat = new THREE.MeshStandardMaterial({ map: mossTex, roughness: 0.94, metalness: 0.02 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd196,
    emissive: 0xd98e3b,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ea8a6,
    roughness: 0.16,
    metalness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  if (setId === 'terrarium-dome') {
    // 1. Extended dark ground disc
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 0.12, 48), concreteMat);
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    group.add(ground);

    // 2. Concrete dome plinth + inner moss bed
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.6, 0.45, 36), concreteMat);
    plinth.position.set(-2.0, 0.225, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    group.add(plinth);

    const soilBed = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.18, 32), mossMat);
    soilBed.position.set(-2.0, 0.48, 0);
    soilBed.receiveShadow = true;
    group.add(soilBed);

    // 3. Geodesic glass dome shell
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(4.05, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
      glassMat
    );
    dome.position.set(-2.0, 0.44, 0);
    dome.renderOrder = 4;
    group.add(dome);

    // 4. Steel structural ribs around dome
    for (let i = 0; i < 8; i += 1) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(4.06, 0.055, 8, 32, Math.PI),
        steelMat
      );
      rib.position.set(-2.0, 0.44, 0);
      rib.rotation.y = (i / 8) * Math.PI;
      rib.castShadow = true;
      group.add(rib);
    }
    const ringMid = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.05, 8, 40), steelMat);
    ringMid.rotation.x = Math.PI / 2;
    ringMid.position.set(-2.0, 2.45, 0);
    group.add(ringMid);

    // 5. Inner terrarium mounds & curved fern pillars
    const rockCoords: [number, number, number, number][] = [
      [-3.1, 0.65, -1.2, 0.65],
      [-0.8, 0.6, -1.6, 0.5],
      [-2.9, 0.58, 1.5, 0.48],
      [-1.4, 0.72, 0.2, 0.35],
    ];
    for (const [rx, ry, rz, rr] of rockCoords) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 1), darkWallMat);
      rock.scale.set(1.2, 0.75, 1.0);
      rock.position.set(rx, ry, rz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    // 6. Connected glazed airlock corridor
    const corridorFloor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 1.85), concreteMat);
    corridorFloor.position.set(2.55, 0.14, 0);
    corridorFloor.receiveShadow = true;
    group.add(corridorFloor);

    const corridorRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.9), steelMat);
    corridorRoof.position.set(2.55, 2.38, 0);
    corridorRoof.castShadow = true;
    group.add(corridorRoof);

    for (const zSide of [-0.88, 0.88]) {
      const frameGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 0.06), glassMat);
      frameGlass.position.set(2.55, 1.32, zSide);
      group.add(frameGlass);
    }

    // 7. Connected cozy 2001 split-level house
    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.85, 4.2), darkWallMat);
    houseBody.position.set(5.9, 1.425, 0);
    houseBody.castShadow = true;
    houseBody.receiveShadow = true;
    group.add(houseBody);

    const houseRoof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.24, 4.85), steelMat);
    houseRoof.position.set(5.9, 2.97, 0);
    houseRoof.rotation.z = -0.05;
    houseRoof.castShadow = true;
    group.add(houseRoof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), concreteMat);
    chimney.position.set(7.1, 3.45, -1.1);
    chimney.castShadow = true;
    group.add(chimney);

    const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 0.08), windowGlowMat);
    winFront.position.set(5.9, 1.58, 2.11);
    group.add(winFront);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.35), woodMat);
    deck.position.set(5.9, 0.08, 2.75);
    deck.receiveShadow = true;
    group.add(deck);
  } else if (setId === 'koalas') {
    // Late-night counter & vinyl booth interior
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 12),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.55, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(13.5, 4.2, 0.25), darkWallMat);
    backWall.position.set(0, 2.1, -4.2);
    backWall.receiveShadow = true;
    group.add(backWall);

    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 10.5), concreteMat);
    sideWall.position.set(-6.6, 2.1, 0.8);
    sideWall.receiveShadow = true;
    group.add(sideWall);

    // Service counter + stainless top
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 0.82), woodMat);
    counterBase.position.set(0.4, 0.525, -1.15);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    group.add(counterBase);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.08, 0.96), steelMat);
    counterTop.position.set(0.4, 1.09, -1.15);
    counterTop.castShadow = true;
    group.add(counterTop);

    // Menu lightbox strip
    const menuBox = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 0.14), windowGlowMat);
    menuBox.position.set(0.4, 3.05, -4.02);
    group.add(menuBox);

    // Stainless fryer hood behind counter
    const hood = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.1), steelMat);
    hood.position.set(0.4, 2.55, -3.55);
    hood.castShadow = true;
    group.add(hood);

    // Booth seating pairs + laminate table
    const boothPositions = [-3.9, 4.2];
    for (const bx of boothPositions) {
      const seatA = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.65), vinylMat);
      seatA.position.set(bx, 0.26, 1.45);
      seatA.castShadow = true;
      group.add(seatA);
      const backA = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 0.18), vinylMat);
      backA.position.set(bx, 0.68, 1.78);
      backA.castShadow = true;
      group.add(backA);
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.85), concreteMat);
      table.position.set(bx, 0.76, 0.45);
      table.castShadow = true;
      group.add(table);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.74, 12), steelMat);
      ped.position.set(bx, 0.37, 0.45);
      group.add(ped);
    }

    // Hanging globe pendants
    for (const px of [-2.0, 0.4, 2.8]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 8), steelMat);
      cord.position.set(px, 3.48, -1.15);
      group.add(cord);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), windowGlowMat);
      globe.position.set(px, 2.75, -1.15);
      group.add(globe);
    }
  } else if (setId === 'tunnel') {
    // Arched concrete transit tunnel
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 20), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.85, metalness: 0.05 }));
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    group.add(floor);

    for (const sx of [-2.85, 2.85]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 20), concreteMat);
      curb.position.set(sx, 0.14, 0);
      curb.receiveShadow = true;
      group.add(curb);
    }

    // Ribbed concrete arch rings
    for (let z = -9; z <= 9; z += 2.25) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.2, 8, 28, Math.PI), concreteMat);
      rib.position.set(0, 0.2, z);
      rib.castShadow = true;
      rib.receiveShadow = true;
      group.add(rib);

      // Bulkhead lamps alternating sides
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.46), windowGlowMat);
      lamp.position.set(z % 4.5 === 0 ? -2.95 : 2.95, 2.55, z);
      group.add(lamp);
    }

    // Overhead conduit pipes
    for (const px of [-1.2, -0.9, 1.1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 20, 10), steelMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 3.35, 0);
      group.add(pipe);
    }
    const brassPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 20, 10), brassMat);
    brassPipe.rotation.x = Math.PI / 2;
    brassPipe.position.set(1.38, 3.25, 0);
    group.add(brassPipe);
  } else {
    // city-kit: 2001 overcast street block
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.78, metalness: 0.12 })
    );
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    group.add(road);

    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.18, 6.2), concreteMat);
    sidewalk.position.set(0, 0.09, -4.4);
    sidewalk.receiveShadow = true;
    group.add(sidewalk);

    // Crosswalk stripes
    for (let i = -3; i <= 3; i += 1) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 2.4),
        new THREE.MeshStandardMaterial({ color: 0xbcb8ae, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(i * 0.95, 0.015, 1.6);
      group.add(stripe);
    }

    // Storefront buildings with varied heights & recessed windows
    const buildings: [number, number, number, number][] = [
      [-4.6, 3.6, 5.2, 3.8],
      [0.2, 4.4, 4.8, 4.2],
      [4.9, 3.8, 4.2, 3.5],
    ];
    for (const [bx, bw, bh, bd] of buildings) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), darkWallMat);
      bldg.position.set(bx, 0.18 + bh / 2, -6.2);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      group.add(bldg);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.85, 0.14, 0.95), vinylMat);
      awning.position.set(bx, 2.35, -4.1);
      awning.rotation.x = 0.25;
      awning.castShadow = true;
      group.add(awning);

      const shopWin = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 1.45, 0.08), windowGlowMat);
      shopWin.position.set(bx, 1.32, -6.2 + bd / 2 + 0.02);
      group.add(shopWin);
    }

    // Streetlamps along curb
    for (const lx of [-5.2, 5.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.2, 10), steelMat);
      pole.position.set(lx, 2.1, -1.65);
      pole.castShadow = true;
      group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), windowGlowMat);
      head.position.set(lx, 4.18, -1.52);
      group.add(head);
    }

    // Corner jersey barrier prop
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 0.45), concreteMat);
    barrier.position.set(-2.6, 0.39, -0.5);
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    group.add(barrier);
  }

  return group;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
