import * as THREE from 'three';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import type { DetectedHeadRegion } from './autoFaceRigger';
import { withQuietTfliteInfo, type LiveExpression } from './faceTracker';
import type { FaceExpressionState } from '../types/kumsenye';

export type FaceOverlayStyle = 'clay-cel' | 'ink-cutout' | 'subtle-clay';

export interface FaceOverlayConfig {
  enabled: boolean;
  showGuides: boolean;
  style: FaceOverlayStyle;
  mouthOffsetX: number; // fraction of head width (-0.35..0.35)
  mouthOffsetY: number; // fraction of head height (-0.35..0.35)
  mouthScale: number; // 0.55..1.8
  mouthHeightScale: number; // 0.6..1.6
  maskStrength: number; // 0..1 (0 = transparent surround, ideal over mustaches/beards)
  eyeOffsetY: number; // fraction of head height (-0.25..0.25)
  eyeSpread: number; // 0.65..1.45
  eyeScale: number; // 0.6..1.6
  blinkEnabled: boolean;
}

export const DEFAULT_FACE_OVERLAY_CONFIG: FaceOverlayConfig = {
  enabled: true,
  showGuides: false,
  style: 'clay-cel',
  mouthOffsetX: 0,
  mouthOffsetY: 0,
  mouthScale: 1.0,
  mouthHeightScale: 1.0,
  maskStrength: 0.92,
  eyeOffsetY: 0,
  eyeSpread: 1.0,
  eyeScale: 1.0,
  blinkEnabled: true,
};

export interface FaceOverlayAnchors {
  source: 'mediapipe' | 'pixel' | 'geometry';
  mouthCenter: THREE.Vector3;
  mouthNormal: THREE.Vector3;
  mouthWidth: number;
  eyeLCenter: THREE.Vector3; // viewer-right / character-left (+X when facing +Z)
  eyeRCenter: THREE.Vector3; // viewer-left / character-right (-X when facing +Z)
  eyeWidth: number;
  eyeHeight: number;
  skinColorRgb: [number, number, number];
  lidColorRgb: [number, number, number];
  lipTintRgb: [number, number, number];
  hasFacialHairAroundMouth: boolean;
  faceForwardSign: 1 | -1;
}

const STORAGE_KEY = 'kumsenye_face_overlay_cfg_v1';
const WASM_URL_LOCAL = '/mediapipe/wasm';
const WASM_URL_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export function loadFaceOverlayConfig(modelKey: string): FaceOverlayConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FACE_OVERLAY_CONFIG };
    const map = JSON.parse(raw) as Record<string, Partial<FaceOverlayConfig>>;
    const saved = map[modelKey];
    if (!saved) return { ...DEFAULT_FACE_OVERLAY_CONFIG };
    return { ...DEFAULT_FACE_OVERLAY_CONFIG, ...saved };
  } catch {
    return { ...DEFAULT_FACE_OVERLAY_CONFIG };
  }
}

export function saveFaceOverlayConfig(modelKey: string, cfg: FaceOverlayConfig): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, Partial<FaceOverlayConfig>>) : {};
    map[modelKey] = cfg;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function clearFaceOverlayConfig(modelKey: string): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, Partial<FaceOverlayConfig>>;
    delete map[modelKey];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function rgbStr(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`
    : `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha.toFixed(3)})`;
}

function shadeRgb(rgb: [number, number, number], mult: number, warmShift = 0): [number, number, number] {
  return [
    clamp(rgb[0] * mult + warmShift, 0, 255),
    clamp(rgb[1] * mult + warmShift * 0.35, 0, 255),
    clamp(rgb[2] * mult - warmShift * 0.45, 0, 255),
  ];
}

function lumaRgb(rgb: [number, number, number]): number {
  return rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
}

// Lazy singleton IMAGE-mode FaceLandmarker for one-shot detection on rendered 3D character heads
let imageLandmarkerPromise: Promise<FaceLandmarker | null> | null = null;

async function getImageFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (imageLandmarkerPromise) return imageLandmarkerPromise;
  imageLandmarkerPromise = (async () => {
    const candidates = [WASM_URL_LOCAL, WASM_URL_CDN];
    for (const wasmUrl of candidates) {
      try {
        const vision = await withQuietTfliteInfo(() => FilesetResolver.forVisionTasks(wasmUrl));
        try {
          return await withQuietTfliteInfo(() =>
            FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
              runningMode: 'IMAGE',
              numFaces: 1,
              minFaceDetectionConfidence: 0.12,
              minFacePresenceConfidence: 0.12,
              minTrackingConfidence: 0.12,
            })
          );
        } catch {
          // try next wasm candidate
        }
      } catch {
        // try next wasm candidate
      }
    }
    return null;
  })();
  return imageLandmarkerPromise;
}

// Baked subtle organic claymation surface grain pattern (created once per session)
let clayGrainPatternCanvas: HTMLCanvasElement | null = null;
function getClayGrainCanvas(): HTMLCanvasElement {
  if (clayGrainPatternCanvas) return clayGrainPatternCanvas;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 650; i += 1) {
      const x = rand() * 96;
      const y = rand() * 96;
      const r = 0.6 + rand() * 1.9;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,228,0.055)' : 'rgba(22,14,12,0.065)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  clayGrainPatternCanvas = c;
  return c;
}

function getAllMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.isFaceOverlay) {
      list.push(o as THREE.Mesh);
    }
  });
  return list;
}

function findHeadBone(bones: THREE.Bone[]): THREE.Bone | null {
  return (
    bones.find((b) => /(^|[_:.])head($|[_:.]|_0?1)/i.test(b.name)) ??
    bones.find((b) => /head/i.test(b.name)) ??
    bones.find((b) => /(^|[_:.])neck($|[_:.]|_0?1)/i.test(b.name)) ??
    null
  );
}

/**
 * Sample average RGB color inside a small circle on a 2D ImageData portrait.
 */
function sampleRegionRgb(
  imgData: ImageData,
  nx: number,
  ny: number,
  radiusPx = 4
): [number, number, number] {
  const { width, height, data } = imgData;
  const cx = clamp(Math.round(nx * width), 0, width - 1);
  const cy = clamp(Math.round(ny * height), 0, height - 1);
  let r = 0;
  let g = 0;
  let b = 0;
  let cnt = 0;
  for (let dy = -radiusPx; dy <= radiusPx; dy += 1) {
    for (let dx = -radiusPx; dx <= radiusPx; dx += 1) {
      if (dx * dx + dy * dy > radiusPx * radiusPx) continue;
      const x = clamp(cx + dx, 0, width - 1);
      const y = clamp(cy + dy, 0, height - 1);
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 200) continue;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      cnt += 1;
    }
  }
  if (cnt === 0) return [198, 154, 126];
  return [r / cnt, g / cnt, b / cnt];
}

function isSkinLike(rgb: [number, number, number]): boolean {
  const [r, g, b] = rgb;
  const lum = lumaRgb(rgb);
  if (lum < 48 || lum > 242) return false;
  return r >= g * 0.92 && r >= b * 1.02;
}

/**
 * Deterministic pixel-based fallback detector on the rendered front portrait canvas
 * when a hyper-stylized clay puppet does not trigger MediaPipe FaceLandmarker.
 */
function detectFaceFromPortraitPixels(imgData: ImageData): {
  eyeL: [number, number];
  eyeR: [number, number];
  mouth: [number, number];
  mouthW: number;
  eyeW: number;
  eyeH: number;
} | null {
  const { width, height, data } = imgData;

  // Find horizontal and vertical bounds of non-background face pixels in upper-mid portrait
  const colHas = new Float32Array(width);
  const rowHas = new Float32Array(height);
  for (let y = Math.floor(height * 0.08); y < Math.floor(height * 0.92); y += 2) {
    for (let x = Math.floor(width * 0.14); x < Math.floor(width * 0.86); x += 2) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 180) continue;
      const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      if (lum > 18) {
        colHas[x] += 1;
        rowHas[y] += 1;
      }
    }
  }

  // Locate bright sclera/high-contrast symmetric eye pair inside central face box [y: 0.30..0.62]
  let bestEyeY = 0.46;
  let bestEyeDx = 0.115;
  let bestScore = -1;

  for (let ny = 0.30; ny <= 0.62; ny += 0.018) {
    const y = Math.floor(ny * height);
    for (let dx = 0.065; dx <= 0.165; dx += 0.015) {
      const xL = Math.floor((0.5 + dx) * width);
      const xR = Math.floor((0.5 - dx) * width);
      const xMid = Math.floor(0.5 * width);
      const lumAt = (px: number, py: number) => {
        const i = (clamp(py, 0, height - 1) * width + clamp(px, 0, width - 1)) * 4;
        return data[i + 3] < 180 ? -1 : data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      };
      const lC = lumAt(xL, y);
      const rC = lumAt(xR, y);
      const lUp = lumAt(xL, y - 9);
      const rUp = lumAt(xR, y - 9);
      const mid = lumAt(xMid, y);
      if (lC < 0 || rC < 0 || lUp < 0 || rUp < 0 || mid < 0) continue;

      // Eyes are either dark pupil surrounded by skin/white OR bright sclera contrast vs lid
      const sym = 1 - Math.abs(lC - rC) / 140;
      const contrastL = Math.abs(mid - lC) + Math.abs(lUp - lC);
      const contrastR = Math.abs(mid - rC) + Math.abs(rUp - rC);
      // Slight natural prior near ny=0.45, dx=0.11
      const prior = Math.exp(-Math.pow((ny - 0.45) / 0.14, 2)) * Math.exp(-Math.pow((dx - 0.11) / 0.06, 2));
      const score = (contrastL + contrastR) * Math.max(0.25, sym) * (0.65 + 0.35 * prior);
      if (score > bestScore) {
        bestScore = score;
        bestEyeY = ny;
        bestEyeDx = dx;
      }
    }
  }

  // Locate horizontal lip crease strictly below the eyes [eyeY + 0.15 .. eyeY + 0.36]
  let bestMouthY = clamp(bestEyeY + 0.23, 0.55, 0.84);
  let bestLipScore = -1;
  const lipHalfPx = Math.floor(bestEyeDx * 0.82 * width);
  for (let ny = bestEyeY + 0.14; ny <= Math.min(0.86, bestEyeY + 0.36); ny += 0.012) {
    const y = Math.floor(ny * height);
    let edgeSum = 0;
    let redSum = 0;
    let cnt = 0;
    for (let x = Math.floor(width * 0.5) - lipHalfPx; x <= Math.floor(width * 0.5) + lipHalfPx; x += 2) {
      const idx = (y * width + clamp(x, 0, width - 1)) * 4;
      const idxUp = (clamp(y - 4, 0, height - 1) * width + clamp(x, 0, width - 1)) * 4;
      const idxDn = (clamp(y + 4, 0, height - 1) * width + clamp(x, 0, width - 1)) * 4;
      if (data[idx + 3] < 180) continue;
      const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      const lumUp = data[idxUp] * 0.299 + data[idxUp + 1] * 0.587 + data[idxUp + 2] * 0.114;
      const lumDn = data[idxDn] * 0.299 + data[idxDn + 1] * 0.587 + data[idxDn + 2] * 0.114;
      const valley = Math.max(0, (lumUp + lumDn) * 0.5 - lum);
      const redness = Math.max(0, data[idx] - (data[idx + 1] + data[idx + 2]) * 0.5);
      edgeSum += valley;
      redSum += redness;
      cnt += 1;
    }
    if (cnt === 0) continue;
    const prior = Math.exp(-Math.pow((ny - (bestEyeY + 0.23)) / 0.09, 2));
    const score = (edgeSum / cnt + (redSum / cnt) * 0.35) * (0.65 + 0.35 * prior);
    if (score > bestLipScore) {
      bestLipScore = score;
      bestMouthY = ny;
    }
  }

  void colHas;
  void rowHas;

  return {
    eyeL: [0.5 + bestEyeDx, bestEyeY],
    eyeR: [0.5 - bestEyeDx, bestEyeY],
    mouth: [0.5, bestMouthY],
    mouthW: bestEyeDx * 1.48,
    eyeW: bestEyeDx * 0.72,
    eyeH: bestEyeDx * 0.42,
  };
}

/**
 * Renders an isolated flat-lit orthographic front portrait of the character's head,
 * runs MediaPipe FaceLandmarker (or pixel fallback), samples real clay skin colors,
 * and raycasts every detected eye & lip anchor directly onto the 3D mesh surface.
 */
export async function detectFaceAnchorsFromModel(
  renderer: THREE.WebGLRenderer,
  root: THREE.Object3D,
  bones: THREE.Bone[],
  region: DetectedHeadRegion
): Promise<FaceOverlayAnchors> {
  const f = region.faceForwardSign;
  const hH = region.headHeight;
  const hW = region.headWidth;

  // Safe geometry fallback anchors
  const fallback: FaceOverlayAnchors = {
    source: 'geometry',
    mouthCenter: region.mouthCenter.clone(),
    mouthNormal: new THREE.Vector3(0, 0, f),
    mouthWidth: region.mouthHalfW * 1.9,
    eyeLCenter: new THREE.Vector3(region.centerX + region.eyeOffsetX, region.eyeY, region.mouthCenter.z),
    eyeRCenter: new THREE.Vector3(region.centerX - region.eyeOffsetX, region.eyeY, region.mouthCenter.z),
    eyeWidth: region.eyeOffsetX * 0.85,
    eyeHeight: region.eyeOffsetX * 0.5,
    skinColorRgb: [204, 158, 128],
    lidColorRgb: [194, 147, 118],
    lipTintRgb: [152, 82, 76],
    hasFacialHairAroundMouth: false,
    faceForwardSign: f,
  };

  // Compute tight orthographic head framing box
  const frameHalf = Math.max(hH * 0.62, hW * 0.66);
  const frameCenterY = (region.headMinY + region.headMaxY) * 0.5;
  const frameCenterX = region.centerX;
  const camZ = region.centerZ + f * Math.max(1.2, region.headDepth * 3.0);

  const orthoCam = new THREE.OrthographicCamera(
    -frameHalf,
    frameHalf,
    frameHalf,
    -frameHalf,
    0.05,
    10
  );
  orthoCam.position.set(frameCenterX, frameCenterY, camZ);
  orthoCam.lookAt(frameCenterX, frameCenterY, region.centerZ);
  orthoCam.updateMatrixWorld(true);
  orthoCam.updateProjectionMatrix();

  // Temporarily isolate the character root into a clean flat-lit mini-scene
  const tempScene = new THREE.Scene();
  tempScene.background = new THREE.Color(0x242424);
  const flatAmb = new THREE.AmbientLight(0xffffff, 1.9);
  const frontDir = new THREE.DirectionalLight(0xffffff, 0.9);
  frontDir.position.set(frameCenterX + frameHalf * 0.3, frameCenterY + frameHalf * 0.4, camZ);
  tempScene.add(flatAmb, frontDir);

  const meshes = getAllMeshes(root);
  const overlayHidden: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.isFaceOverlay && o.visible) {
      o.visible = false;
      overlayHidden.push(o);
    }
  });

  // Save original parent & transform so the live scene isn't disrupted
  const origParent = root.parent;
  const rtSize = 384;
  const rt = new THREE.WebGLRenderTarget(rtSize, rtSize, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
  });

  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = rtSize;
  portraitCanvas.height = rtSize;
  const pCtx = portraitCanvas.getContext('2d');
  let imgData: ImageData | null = null;

  const prevRt = renderer.getRenderTarget();
  try {
    tempScene.add(root);
    root.updateMatrixWorld(true);
    renderer.setRenderTarget(rt);
    renderer.render(tempScene, orthoCam);

    const rawPixels = new Uint8Array(rtSize * rtSize * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, rtSize, rtSize, rawPixels);

    if (pCtx) {
      imgData = pCtx.createImageData(rtSize, rtSize);
      const dst = imgData.data;
      // Flip Y and apply sRGB gamma so MediaPipe sees accurate natural tones
      for (let y = 0; y < rtSize; y += 1) {
        const srcRow = (rtSize - 1 - y) * rtSize * 4;
        const dstRow = y * rtSize * 4;
        for (let x = 0; x < rtSize; x += 1) {
          const si = srcRow + x * 4;
          const di = dstRow + x * 4;
          dst[di] = Math.round(Math.pow(rawPixels[si] / 255, 1 / 2.1) * 255);
          dst[di + 1] = Math.round(Math.pow(rawPixels[si + 1] / 255, 1 / 2.1) * 255);
          dst[di + 2] = Math.round(Math.pow(rawPixels[si + 2] / 255, 1 / 2.1) * 255);
          dst[di + 3] = rawPixels[si + 3];
        }
      }
      pCtx.putImageData(imgData, 0, 0);
    }
  } catch {
    // ignore readback errors on constrained contexts
  } finally {
    renderer.setRenderTarget(prevRt);
    if (origParent) origParent.add(root);
    else tempScene.remove(root);
    root.updateMatrixWorld(true);
    overlayHidden.forEach((o) => {
      o.visible = true;
    });
    rt.dispose();
  }

  void bones;

  // Raycast helper converting portrait normalized (nx, ny) -> exact 3D mesh hit
  const raycaster = new THREE.Raycaster();
  const rayDir = new THREE.Vector3(0, 0, -f);
  const hitWorld = (nx: number, ny: number): { pos: THREE.Vector3; normal: THREE.Vector3 } | null => {
    const worldX = frameCenterX + (nx * 2 - 1) * frameHalf * (f > 0 ? 1 : -1);
    const worldY = frameCenterY + (1 - ny * 2) * frameHalf;
    raycaster.set(new THREE.Vector3(worldX, worldY, camZ), rayDir);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const h = hits[0];
    const n = h.face?.normal
      ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize()
      : new THREE.Vector3(0, 0, f);
    if (n.z * f < 0) n.negate();
    return { pos: h.point.clone(), normal: n };
  };

  // Sample fallback raycast heights onto real mesh surface
  const fbMouthHit = hitWorld(0.5, 0.5 - ((region.mouthCenter.y - frameCenterY) / (2 * frameHalf)));
  if (fbMouthHit) {
    fallback.mouthCenter.copy(fbMouthHit.pos);
    fallback.mouthNormal.copy(fbMouthHit.normal);
  }

  if (!imgData) return fallback;

  // Helper to sample clean skin tone avoiding dark mustache/beard/hair/eyes
  const sampleSkinSafe = (pts: [number, number][]): [number, number, number] => {
    const good: [number, number, number][] = [];
    for (const [nx, ny] of pts) {
      const c = sampleRegionRgb(imgData!, nx, ny, 5);
      if (isSkinLike(c)) good.push(c);
    }
    if (good.length === 0) {
      // Fallback: sample forehead & nose bridge
      const alt = sampleRegionRgb(imgData!, 0.5, 0.34, 8);
      return lumaRgb(alt) > 40 ? alt : [204, 158, 128];
    }
    const r = good.reduce((a, c) => a + c[0], 0) / good.length;
    const g = good.reduce((a, c) => a + c[1], 0) / good.length;
    const b = good.reduce((a, c) => a + c[2], 0) / good.length;
    return [r, g, b];
  };

  // Stage 1: Real MediaPipe FaceLandmarker detection on the rendered 3D character portrait!
  try {
    const landmarker = await getImageFaceLandmarker();
    if (landmarker) {
      const res = landmarker.detect(portraitCanvas);
      const lm = res.faceLandmarks?.[0];
      if (lm && lm.length >= 468) {
        const lEyeX = (lm[33].x + lm[133].x) * 0.5;
        const lEyeY = (lm[159].y + lm[145].y) * 0.5;
        const lEyeW = Math.hypot(lm[133].x - lm[33].x, lm[133].y - lm[33].y);
        const lEyeH = Math.max(lEyeW * 0.38, Math.hypot(lm[159].x - lm[145].x, lm[159].y - lm[145].y) * 1.45);

        const rEyeX = (lm[362].x + lm[263].x) * 0.5;
        const rEyeY = (lm[386].y + lm[374].y) * 0.5;
        const rEyeW = Math.hypot(lm[263].x - lm[362].x, lm[263].y - lm[362].y);
        const rEyeH = Math.max(rEyeW * 0.38, Math.hypot(lm[386].x - lm[374].x, lm[386].y - lm[374].y) * 1.45);

        const mouthCx = (lm[61].x + lm[291].x + lm[13].x + lm[14].x) * 0.25;
        const mouthCy = (lm[13].y + lm[14].y + lm[0].y + lm[17].y) * 0.25;
        const mouthWn = Math.hypot(lm[291].x - lm[61].x, lm[291].y - lm[61].y);

        const mHit = hitWorld(mouthCx, mouthCy);
        const eLHit = hitWorld(lEyeX, lEyeY);
        const eRHit = hitWorld(rEyeX, rEyeY);

        if (mHit && eLHit && eRHit) {
          const skinRgb = sampleSkinSafe([
            [lm[234].x * 0.4 + lm[1].x * 0.6, (lm[1].y + mouthCy) * 0.5],
            [lm[454].x * 0.4 + lm[1].x * 0.6, (lm[1].y + mouthCy) * 0.5],
            [lm[10].x, lm[10].y * 0.6 + lm[168].y * 0.4],
          ]);
          const lidRgb = sampleSkinSafe([
            [lEyeX, lEyeY - lEyeH * 1.05],
            [rEyeX, rEyeY - rEyeH * 1.05],
            [lm[168].x, lm[168].y],
          ]);
          const mouthSurroundLuma = lumaRgb(sampleRegionRgb(imgData, mouthCx, mouthCy - mouthWn * 0.28, 6));
          const cheekLuma = lumaRgb(skinRgb);
          const hasFacialHair = mouthSurroundLuma < cheekLuma * 0.62;
          const lipRaw = sampleRegionRgb(imgData, mouthCx, mouthCy, 4);
          const lipTint: [number, number, number] =
            lumaRgb(lipRaw) > 45 ? lipRaw : shadeRgb(skinRgb, 0.72, 18);

          // Order eyeLCenter as +X side, eyeRCenter as -X side in world space
          const orderedL = eLHit.pos.x >= eRHit.pos.x ? eLHit.pos : eRHit.pos;
          const orderedR = eLHit.pos.x >= eRHit.pos.x ? eRHit.pos : eLHit.pos;

          return {
            source: 'mediapipe',
            mouthCenter: mHit.pos,
            mouthNormal: mHit.normal,
            mouthWidth: Math.max(hW * 0.22, mouthWn * frameHalf * 2.0 * 1.15),
            eyeLCenter: orderedL,
            eyeRCenter: orderedR,
            eyeWidth: Math.max(hW * 0.11, ((lEyeW + rEyeW) * 0.5) * frameHalf * 2.0 * 1.28),
            eyeHeight: Math.max(hH * 0.06, ((lEyeH + rEyeH) * 0.5) * frameHalf * 2.0 * 1.28),
            skinColorRgb: skinRgb,
            lidColorRgb: lidRgb,
            lipTintRgb: lipTint,
            hasFacialHairAroundMouth: hasFacialHair,
            faceForwardSign: f,
          };
        }
      }
    }
  } catch {
    // fall through to pixel detector
  }

  // Stage 2: Pixel-aware symmetric eye + lip crease fallback
  const px = detectFaceFromPortraitPixels(imgData);
  if (px) {
    const mHit = hitWorld(px.mouth[0], px.mouth[1]);
    const eLHit = hitWorld(px.eyeL[0], px.eyeL[1]);
    const eRHit = hitWorld(px.eyeR[0], px.eyeR[1]);
    if (mHit && eLHit && eRHit) {
      const skinRgb = sampleSkinSafe([
        [0.5, (px.eyeL[1] + px.mouth[1]) * 0.5],
        [0.36, (px.eyeL[1] + px.mouth[1]) * 0.52],
        [0.64, (px.eyeL[1] + px.mouth[1]) * 0.52],
      ]);
      const lidRgb = sampleSkinSafe([
        [px.eyeL[0], px.eyeL[1] - 0.065],
        [px.eyeR[0], px.eyeR[1] - 0.065],
      ]);
      const mouthSurroundLuma = lumaRgb(sampleRegionRgb(imgData, px.mouth[0], px.mouth[1] - 0.045, 6));
      const hasFacialHair = mouthSurroundLuma < lumaRgb(skinRgb) * 0.62;
      const orderedL = eLHit.pos.x >= eRHit.pos.x ? eLHit.pos : eRHit.pos;
      const orderedR = eLHit.pos.x >= eRHit.pos.x ? eRHit.pos : eLHit.pos;

      return {
        source: 'pixel',
        mouthCenter: mHit.pos,
        mouthNormal: mHit.normal,
        mouthWidth: Math.max(hW * 0.24, px.mouthW * frameHalf * 2.0),
        eyeLCenter: orderedL,
        eyeRCenter: orderedR,
        eyeWidth: Math.max(hW * 0.12, px.eyeW * frameHalf * 2.0 * 1.2),
        eyeHeight: Math.max(hH * 0.065, px.eyeH * frameHalf * 2.0 * 1.2),
        skinColorRgb: skinRgb,
        lidColorRgb: lidRgb,
        lipTintRgb: shadeRgb(skinRgb, 0.72, 18),
        hasFacialHairAroundMouth: hasFacialHair,
        faceForwardSign: f,
      };
    }
  }

  return fallback;
}

/**
 * Projects a curved rectangular decal patch directly onto the real 3D mesh surface around `centerWorld`
 * and transforms its vertices cleanly into `parentObj` local space (so it stays 100% locked to Head bone).
 */
function buildCurvedFacePatchGeometry(
  parentObj: THREE.Object3D,
  meshes: THREE.Mesh[],
  centerWorld: THREE.Vector3,
  widthWorld: number,
  heightWorld: number,
  forwardSign: 1 | -1,
  liftOffset: number,
  segX = 14,
  segY = 8
): THREE.BufferGeometry {
  parentObj.updateMatrixWorld(true);
  const invParent = parentObj.matrixWorld.clone().invert();
  const raycaster = new THREE.Raycaster();
  const rayDir = new THREE.Vector3(0, 0, -forwardSign);

  // Measure center hit depth so edge rays never snap onto ears, hair, or background!
  const startZ = centerWorld.z + forwardSign * 0.9;
  let refZ = centerWorld.z;
  raycaster.set(new THREE.Vector3(centerWorld.x, centerWorld.y, startZ), rayDir);
  const cHits = raycaster.intersectObjects(meshes, false);
  if (cHits.length > 0) refZ = cHits[0].point.z;

  const maxDepthDelta = Math.max(0.03, widthWorld * 0.48);
  const verts = new Float32Array((segX + 1) * (segY + 1) * 3);
  const uvs = new Float32Array((segX + 1) * (segY + 1) * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3(0, 0, forwardSign);

  let vi = 0;
  let ui = 0;
  for (let iy = 0; iy <= segY; iy += 1) {
    const v = iy / segY;
    const ny = v * 2 - 1; // -1 bottom .. +1 top
    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX;
      const nx = u * 2 - 1; // -1 left .. +1 right (in world viewer plane)
      const wx = centerWorld.x + nx * widthWorld * 0.5 * (forwardSign > 0 ? 1 : -1);
      const wy = centerWorld.y + ny * heightWorld * 0.5;

      raycaster.set(new THREE.Vector3(wx, wy, startZ), rayDir);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0 && Math.abs(hits[0].point.z - refZ) <= maxDepthDelta) {
        pt.copy(hits[0].point);
        if (hits[0].face?.normal) {
          nrm.copy(hits[0].face.normal).transformDirection(hits[0].object.matrixWorld).normalize();
          if (nrm.z * forwardSign < 0) nrm.negate();
        } else {
          nrm.set(0, 0, forwardSign);
        }
        // Slight safe lift biased mostly forward so curved cheeks never eat into the decal
        pt.x += nrm.x * liftOffset * 0.45;
        pt.y += nrm.y * liftOffset * 0.25;
        pt.z += forwardSign * liftOffset;
      } else {
        // Gentle cylindrical wrap fallback if ray misses near the very silhouette
        const curveDrop = (nx * nx) * widthWorld * 0.14;
        pt.set(wx, wy, refZ - forwardSign * curveDrop + forwardSign * liftOffset);
      }

      pt.applyMatrix4(invParent);
      verts[vi++] = pt.x;
      verts[vi++] = pt.y;
      verts[vi++] = pt.z;
      uvs[ui++] = u;
      uvs[ui++] = v;
    }
  }

  for (let iy = 0; iy < segY; iy += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (segX + 1) + ix;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface OverlayRenderParams {
  jawOpen: number;
  smile: number;
  frown: number;
  mouthWide: number;
  pucker: number;
  mouthFunnel: number;
  lipLiftLeft: number;
  lipLiftRight: number;
  lipTwist: number;
  mouthPress: number;
  mouthUpperUp: number;
  mouthLowerDown: number;
  tongueOut: number;
  blinkLeft: number;
  blinkRight: number;
  squint: number;
  browFurrow: number;
  browRaise: number;
}

export function liveExprToOverlayParams(e: LiveExpression): OverlayRenderParams {
  const cornerDrop = Math.max(0, -((e.lipLiftLeft ?? 0) + (e.lipLiftRight ?? 0)) * 0.5);
  return {
    jawOpen: clamp01(e.frame.jawOpen ?? 0),
    smile: clamp01(e.smile ?? 0),
    frown: clamp01(Math.max(cornerDrop * 0.9, (e.mouthPress ?? 0) * 0.4)),
    mouthWide: clamp01(e.frame.mouthWide ?? 0),
    pucker: clamp01(e.pucker ?? 0),
    mouthFunnel: clamp01(e.mouthFunnel ?? 0),
    lipLiftLeft: clamp(e.lipLiftLeft ?? 0, -1, 1),
    lipLiftRight: clamp(e.lipLiftRight ?? 0, -1, 1),
    lipTwist: clamp(e.lipTwist ?? 0, -1, 1),
    mouthPress: clamp01(e.mouthPress ?? 0),
    mouthUpperUp: clamp01(e.mouthUpperUp ?? 0),
    mouthLowerDown: clamp01(e.mouthLowerDown ?? 0),
    tongueOut: clamp01(e.tongueOut ?? 0),
    blinkLeft: clamp01(e.blinkLeft ?? e.frame.blink ?? 0),
    blinkRight: clamp01(e.blinkRight ?? e.frame.blink ?? 0),
    squint: clamp01(((e.cheekSquintLeft ?? 0) + (e.cheekSquintRight ?? 0)) * 0.5),
    browFurrow: clamp01(e.browDown ?? 0),
    browRaise: clamp01(e.frame.browRaise ?? 0),
  };
}

export function faceExprStateToOverlayParams(e: FaceExpressionState): OverlayRenderParams {
  return {
    jawOpen: clamp01(e.jawOpen ?? 0),
    smile: clamp01(e.smile ?? 0),
    frown: clamp01(e.frown ?? 0),
    mouthWide: clamp01(e.smile * 0.72),
    pucker: 0,
    mouthFunnel: 0,
    lipLiftLeft: clamp(e.smile * 0.75 - e.frown * 0.75, -1, 1),
    lipLiftRight: clamp(e.smile * 0.75 - e.frown * 0.75, -1, 1),
    lipTwist: 0,
    mouthPress: clamp01(e.frown * 0.35),
    mouthUpperUp: clamp01(e.jawOpen * 0.35),
    mouthLowerDown: clamp01(e.jawOpen * 0.45),
    tongueOut: 0,
    blinkLeft: clamp01(e.blink ?? 0),
    blinkRight: clamp01(e.blink ?? 0),
    squint: clamp01(e.squint ?? 0),
    browFurrow: clamp01(e.browFurrow ?? 0),
    browRaise: clamp01(e.browRaise ?? 0),
  };
}

/**
 * Draws a Claymation + Cel-Shaded + Telltale Graphic-Novel talking mouth onto a 512x320 canvas.
 */
function renderMouthOverlayCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: OverlayRenderParams,
  anchors: FaceOverlayAnchors,
  cfg: FaceOverlayConfig
): void {
  ctx.clearRect(0, 0, w, h);

  const openAmt = clamp01(Math.max(p.jawOpen, p.mouthLowerDown * 0.42 + p.mouthUpperUp * 0.35));
  const roundAmt = clamp01(Math.max(p.pucker, p.mouthFunnel * 0.92));
  const smileAmt = clamp01(p.smile);
  const frownAmt = clamp01(p.frown);
  const isNeutralRest =
    openAmt < 0.035 &&
    smileAmt < 0.09 &&
    frownAmt < 0.09 &&
    roundAmt < 0.14 &&
    p.mouthPress < 0.16 &&
    p.tongueOut < 0.15;

  const isInkOnly = cfg.style === 'ink-cutout';
  const isSubtle = cfg.style === 'subtle-clay';
  const inkWeight = isSubtle ? 0.65 : isInkOnly ? 1.18 : 1.0;

  // Center & dynamic pose offsets
  const cx = w * 0.5 + p.lipTwist * w * 0.08;
  const cy = h * 0.48;

  // Base geometry controlled by live expression channels
  const widthSpread =
    1.0 + smileAmt * 0.28 + p.mouthWide * 0.09 - roundAmt * 0.36 - frownAmt * 0.08;
  const halfW = w * 0.30 * clamp(widthSpread, 0.54, 1.38);

  const openH =
    openAmt < 0.035
      ? 0
      : h * (0.045 + Math.pow(openAmt, 0.88) * (roundAmt > 0.45 ? 0.31 : 0.285));

  // Asymmetric left/right corner elevation (character's mouth reacts to smirk / rant / talking)
  const liftAvg = (p.lipLiftLeft + p.lipLiftRight) * 0.5;
  const asymTilt = (p.lipLiftRight - p.lipLiftLeft) * 0.5;
  const baseCornerY = cy - smileAmt * h * 0.075 + frownAmt * h * 0.08 - liftAvg * h * 0.045;
  const leftCornerY = baseCornerY - asymTilt * h * 0.065;
  const rightCornerY = baseCornerY + asymTilt * h * 0.065;

  // Upper & lower arch curves
  const upperLift =
    openH * (0.32 + p.mouthUpperUp * 0.22) + (p.mouthPress > 0.3 ? -h * 0.01 : 0);
  const lowerDrop = openH * (0.68 + p.mouthLowerDown * 0.14);
  const midUpperY = cy - upperLift - roundAmt * h * 0.02 + smileAmt * h * 0.01;
  const midLowerY = cy + lowerDrop + roundAmt * h * 0.02 + frownAmt * h * 0.015;

  // If completely neutral rest, show only a whisper-subtle inked lip seam (or nothing in ink-cutout)
  if (isNeutralRest && !cfg.showGuides) {
    if (isInkOnly) return;
    ctx.save();
    ctx.globalAlpha = isSubtle ? 0.22 : 0.38;
    ctx.strokeStyle = '#1b1210';
    ctx.lineWidth = 4.2 * inkWeight;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.86, leftCornerY);
    ctx.quadraticCurveTo(cx, cy + 3, cx + halfW * 0.86, rightCornerY);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const effectiveMask =
    isInkOnly || anchors.hasFacialHairAroundMouth ? cfg.maskStrength * 0.22 : cfg.maskStrength;
  const skin = anchors.skinColorRgb;
  const skinShadow = shadeRgb(skin, 0.80, -4);
  const skinHighlight = shadeRgb(skin, 1.12, 6);
  const lipColor = shadeRgb(anchors.lipTintRgb, 0.96, 8);
  const lipDark = shadeRgb(anchors.lipTintRgb, 0.64, -2);
  const lipHi = shadeRgb(anchors.lipTintRgb, 1.24, 14);
  const inkColor = '#16100e';

  // 1. Feathered claymation skin patch hiding the static closed painted lip underneath
  if (effectiveMask > 0.06 && (!isNeutralRest || effectiveMask > 0.4)) {
    const patchRx = halfW * (1.28 + roundAmt * 0.16);
    const patchRy = Math.max(h * 0.22, openH * 1.18 + h * 0.17);
    const patchCy = (midUpperY + midLowerY) * 0.5;
    const strength = isNeutralRest ? effectiveMask * 0.2 : clamp01(effectiveMask * (0.48 + openAmt * 0.52 + smileAmt * 0.4 + frownAmt * 0.35));

    ctx.save();
    const g = ctx.createRadialGradient(cx, patchCy, Math.min(patchRx, patchRy) * 0.52, cx, patchCy, Math.max(patchRx, patchRy) * 1.05);
    g.addColorStop(0, rgbStr(skin, strength));
    g.addColorStop(0.68, rgbStr(skin, strength * 0.92));
    g.addColorStop(1, rgbStr(skin, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, patchCy, patchRx, patchRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle organic clay grain stipple inside the patch
    const pat = ctx.createPattern(getClayGrainCanvas(), 'repeat');
    if (pat) {
      ctx.globalAlpha = strength * 0.55;
      ctx.fillStyle = pat;
      ctx.beginPath();
      ctx.ellipse(cx, patchCy, patchRx * 0.85, patchRy * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Helper to build the clean outer lip contour path
  const traceMouthPath = (pad = 0) => {
    const hw = halfW + pad;
    const lx = cx - hw;
    const rx = cx + hw;
    const uY = midUpperY - pad * 0.8;
    const lY = midLowerY + pad * 0.9;
    const lcY = leftCornerY;
    const rcY = rightCornerY;
    ctx.beginPath();
    ctx.moveTo(lx, lcY);
    ctx.bezierCurveTo(
      cx - hw * 0.52,
      uY - pad * 0.15,
      cx + hw * 0.52,
      uY - pad * 0.15,
      rx,
      rcY
    );
    ctx.bezierCurveTo(
      cx + hw * 0.58,
      lY + pad * 0.12,
      cx - hw * 0.58,
      lY + pad * 0.12,
      lx,
      lcY
    );
    ctx.closePath();
  };

  // Closed-mouth smile / frown / pressed line
  if (openAmt < 0.045) {
    // Cel-shaded subtle upper/lower lip thickness
    if (!isInkOnly) {
      ctx.save();
      ctx.fillStyle = rgbStr(skinShadow, 0.45);
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.62, midLowerY + 12);
      ctx.quadraticCurveTo(cx, midLowerY + 26, cx + halfW * 0.62, midLowerY + 12);
      ctx.quadraticCurveTo(cx, midLowerY + 19, cx - halfW * 0.62, midLowerY + 12);
      ctx.fill();
      ctx.restore();
    }

    // Subtle lip color pill
    ctx.save();
    ctx.fillStyle = rgbStr(lipColor, isSubtle ? 0.5 : 0.82);
    ctx.beginPath();
    ctx.moveTo(cx - halfW, leftCornerY);
    ctx.quadraticCurveTo(cx, midUpperY - 8 - frownAmt * 6, cx + halfW, rightCornerY);
    ctx.quadraticCurveTo(cx, midLowerY + 14 + p.mouthPress * 2, cx - halfW, leftCornerY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Telltale variable-weight espresso-ink lip seam
    ctx.save();
    ctx.strokeStyle = inkColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (7.2 + p.mouthPress * 2.5) * inkWeight;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, leftCornerY);
    ctx.bezierCurveTo(
      cx - halfW * 0.45,
      (midUpperY + midLowerY) * 0.5 - frownAmt * 5 + smileAmt * 6,
      cx + halfW * 0.45,
      (midUpperY + midLowerY) * 0.5 - frownAmt * 5 + smileAmt * 6,
      cx + halfW,
      rightCornerY
    );
    ctx.stroke();

    // Telltale graphic-novel corner crease brackets
    ctx.lineWidth = 4.2 * inkWeight;
    const cornerAlpha = clamp01(0.35 + smileAmt * 0.65 + frownAmt * 0.65 + p.mouthPress * 0.4);
    ctx.globalAlpha = cornerAlpha;
    ctx.beginPath();
    ctx.moveTo(cx - halfW - 10, leftCornerY - (smileAmt > frownAmt ? 14 : -14));
    ctx.quadraticCurveTo(cx - halfW - 16, leftCornerY, cx - halfW - 6, leftCornerY + (smileAmt > frownAmt ? 12 : -12));
    ctx.moveTo(cx + halfW + 10, rightCornerY - (smileAmt > frownAmt ? 14 : -14));
    ctx.quadraticCurveTo(cx + halfW + 16, rightCornerY, cx + halfW + 6, rightCornerY + (smileAmt > frownAmt ? 12 : -12));
    ctx.stroke();
    ctx.restore();
  } else {
    // 2. Sculpted outer clay lip ring (cel-shaded bevel behind opening)
    const lipThick = (11 + roundAmt * 8 + openAmt * 3) * (isSubtle ? 0.72 : 1.0);
    ctx.save();
    traceMouthPath(lipThick);
    ctx.fillStyle = rgbStr(lipColor, isSubtle ? 0.78 : 0.94);
    ctx.fill();

    // Stepped cel shadow band across upper lip
    ctx.clip();
    ctx.fillStyle = rgbStr(lipDark, 0.78);
    ctx.fillRect(cx - halfW - lipThick - 10, midUpperY - lipThick - 12, (halfW + lipThick + 10) * 2, (cy - (midUpperY - lipThick)) + 6);

    // Warm clay highlight ridge along lower lip shelf
    ctx.strokeStyle = rgbStr(lipHi, 0.75);
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.48, midLowerY + lipThick * 0.52);
    ctx.quadraticCurveTo(cx, midLowerY + lipThick * 0.68, cx + halfW * 0.48, midLowerY + lipThick * 0.52);
    ctx.stroke();
    ctx.restore();

    // Crisp dark Telltale outer lip rim stroke
    if (!isSubtle) {
      ctx.save();
      traceMouthPath(lipThick);
      ctx.strokeStyle = 'rgba(22,16,14,0.62)';
      ctx.lineWidth = 3.2 * inkWeight;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Oral cavity interior clipped tightly to mouth opening
    ctx.save();
    traceMouthPath(0);
    ctx.clip();

    // Base deep espresso-burgundy throat shadow
    ctx.fillStyle = '#18090c';
    ctx.fillRect(0, 0, w, h);

    // Stepped cel-shaded mid-tone interior band
    ctx.fillStyle = '#3a161b';
    ctx.beginPath();
    ctx.ellipse(cx, midLowerY - openH * 0.08, halfW * 0.88, Math.max(12, openH * 0.72), 0, 0, Math.PI * 2);
    ctx.fill();

    // Deeper recessed upper throat arc
    ctx.fillStyle = '#140608';
    ctx.beginPath();
    ctx.ellipse(cx, midUpperY + openH * 0.25, halfW * 0.65, Math.max(10, openH * 0.46), 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Warm claymation tongue dome with stepped cel shading
    const tongueLift = p.tongueOut * 22;
    const tW = halfW * (0.58 + p.tongueOut * 0.08);
    const tH = Math.max(16, openH * (0.48 + p.tongueOut * 0.24));
    const tCy = midLowerY - tH * 0.16 - tongueLift * 0.35;

    ctx.fillStyle = '#752d34'; // stepped cel shadow
    ctx.beginPath();
    ctx.ellipse(cx, tCy, tW, tH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b14f56'; // lit clay midtone
    ctx.beginPath();
    ctx.ellipse(cx, tCy - 5, tW * 0.88, tH * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft highlight crescent on tongue
    ctx.fillStyle = 'rgba(232,148,150,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - tW * 0.14, tCy - tH * 0.32, tW * 0.38, Math.max(5, tH * 0.2), -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Subtle graphic-novel tongue center crease
    ctx.strokeStyle = 'rgba(42,12,16,0.52)';
    ctx.lineWidth = 3.0 * inkWeight;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, tCy - tH * 0.55);
    ctx.quadraticCurveTo(cx + 2, tCy - tH * 0.1, cx, tCy + tH * 0.25);
    ctx.stroke();

    // 5. Sculpted cel-shaded ivory upper teeth row
    const upperTeethH = clamp(openH * 0.34, 10, 38) * (1 - roundAmt * 0.35);
    if (upperTeethH > 8) {
      const teethW = halfW * (0.86 - roundAmt * 0.16);
      const tTop = midUpperY - 6;
      const tBot = tTop + upperTeethH;

      // Shadowed gum edge & cel-shaded ivory teeth
      ctx.fillStyle = '#cfc5b0';
      ctx.beginPath();
      ctx.moveTo(cx - teethW, tTop);
      ctx.lineTo(cx + teethW, tTop);
      ctx.quadraticCurveTo(cx + teethW * 0.88, tBot, cx, tBot + 3);
      ctx.quadraticCurveTo(cx - teethW * 0.88, tBot, cx - teethW, tTop);
      ctx.closePath();
      ctx.fill();

      // Lit ivory face of upper teeth
      ctx.fillStyle = '#f0e8d6';
      ctx.beginPath();
      ctx.moveTo(cx - teethW * 0.94, tTop + 8);
      ctx.lineTo(cx + teethW * 0.94, tTop + 8);
      ctx.quadraticCurveTo(cx + teethW * 0.84, tBot - 2, cx, tBot);
      ctx.quadraticCurveTo(cx - teethW * 0.84, tBot - 2, cx - teethW * 0.94, tTop + 8);
      ctx.closePath();
      ctx.fill();

      // Fine graphic-novel tooth divider ticks (subtle Telltale ink)
      ctx.strokeStyle = 'rgba(54,42,36,0.48)';
      ctx.lineWidth = 2.0 * inkWeight;
      const toothCount = 6;
      for (let i = 1; i < toothCount; i += 1) {
        const tx = cx - teethW * 0.82 + (i / toothCount) * teethW * 1.64;
        ctx.beginPath();
        ctx.moveTo(tx, tTop + 5);
        ctx.lineTo(tx, tBot - 1);
        ctx.stroke();
      }
      // Ink bottom edge of upper teeth
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 2.6 * inkWeight;
      ctx.beginPath();
      ctx.moveTo(cx - teethW * 0.9, tBot - 1);
      ctx.quadraticCurveTo(cx, tBot + 3, cx + teethW * 0.9, tBot - 1);
      ctx.stroke();
    }

    // 6. Lower teeth peek when wide open
    if (openAmt > 0.34 && roundAmt < 0.72) {
      const ltH = clamp((openAmt - 0.32) * 32, 6, 20);
      const ltW = halfW * 0.66;
      const ltBot = midLowerY + 4;
      ctx.fillStyle = '#ded4bf';
      ctx.beginPath();
      ctx.moveTo(cx - ltW, ltBot);
      ctx.quadraticCurveTo(cx, ltBot - ltH, cx + ltW, ltBot);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,30,24,0.45)';
      ctx.lineWidth = 2.0 * inkWeight;
      ctx.stroke();
    }

    // 7. Telltale corner cross-hatch shadow ticks inside oral corners
    ctx.strokeStyle = 'rgba(18,10,10,0.65)';
    ctx.lineWidth = 2.6 * inkWeight;
    for (let i = 0; i < 3; i += 1) {
      const off = i * 7;
      ctx.beginPath();
      ctx.moveTo(cx - halfW + 6 + off, leftCornerY - 12);
      ctx.lineTo(cx - halfW + 1 + off, leftCornerY + 12);
      ctx.moveTo(cx + halfW - 6 - off, rightCornerY - 12);
      ctx.lineTo(cx + halfW - 1 - off, rightCornerY + 12);
      ctx.stroke();
    }

    // Inner ambient shadow under upper lip
    ctx.strokeStyle = 'rgba(14,6,8,0.65)';
    ctx.lineWidth = 10;
    traceMouthPath(0);
    ctx.stroke();
    ctx.restore();

    // 8. Bold graphic-novel Telltale dip-pen ink outline around mouth opening
    ctx.save();
    traceMouthPath(0);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 7.0 * inkWeight;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Stepped chin-drop cel shadow + Telltale cross-hatch ticks beneath lower lip
    if (openAmt > 0.14 && !isSubtle) {
      const shY = midLowerY + lipThick + 9;
      ctx.fillStyle = rgbStr(skinShadow, isInkOnly ? 0.25 : 0.65);
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.45, shY);
      ctx.quadraticCurveTo(cx, shY + 18, cx + halfW * 0.45, shY);
      ctx.quadraticCurveTo(cx, shY + 6, cx - halfW * 0.45, shY);
      ctx.fill();

      ctx.strokeStyle = 'rgba(22,16,14,0.72)';
      ctx.lineWidth = 3.0 * inkWeight;
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.28, shY + 4);
      ctx.quadraticCurveTo(cx, shY + 10, cx + halfW * 0.28, shY + 4);
      ctx.stroke();
      // Comic chin hatch marks
      for (const hx of [-20, -6, 8, 22]) {
        ctx.beginPath();
        ctx.moveTo(cx + hx, shY + 8);
        ctx.lineTo(cx + hx - 3, shY + 17);
        ctx.stroke();
      }
    }

    // Subtle upper-lip cheek smile/rant crease brackets
    ctx.strokeStyle = 'rgba(22,16,14,0.62)';
    ctx.lineWidth = 3.8 * inkWeight;
    ctx.beginPath();
    ctx.moveTo(cx - halfW - lipThick - 5, leftCornerY - 12);
    ctx.quadraticCurveTo(cx - halfW - lipThick - 13, leftCornerY, cx - halfW - lipThick - 3, leftCornerY + 13);
    ctx.moveTo(cx + halfW + lipThick + 5, rightCornerY - 12);
    ctx.quadraticCurveTo(cx + halfW + lipThick + 13, rightCornerY, cx + halfW + lipThick + 3, rightCornerY + 13);
    ctx.stroke();
    ctx.restore();

    // Optional protruding tongue tip extending cleanly below lower lip when tongueOut > 0.35
    if (p.tongueOut > 0.35) {
      const ext = (p.tongueOut - 0.35) * 42;
      ctx.save();
      ctx.fillStyle = '#b14f56';
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 5.5 * inkWeight;
      ctx.beginPath();
      ctx.ellipse(cx, midLowerY + ext * 0.45, halfW * 0.34, 18 + ext * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Optional crisp alignment guides
  if (cfg.showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 159, 62, 0.92)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(cx - halfW, leftCornerY);
    ctx.lineTo(cx + halfW, rightCornerY);
    ctx.stroke();
    ctx.fillStyle = '#e09f3e';
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  void skinHighlight;
}

/**
 * Draws a Claymation + Cel-Shaded + Telltale Graphic-Novel blinking eyelid onto a 256x192 canvas.
 * Completely transparent when eyes are open (`blink < 0.03 && squint < 0.06`).
 */
function renderEyeOverlayCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  side: 'left' | 'right',
  blink: number,
  squint: number,
  browFurrow: number,
  anchors: FaceOverlayAnchors,
  cfg: FaceOverlayConfig
): void {
  ctx.clearRect(0, 0, w, h);

  const b = cfg.blinkEnabled ? clamp01(blink) : 0;
  const sq = cfg.blinkEnabled ? clamp01(squint) : 0;

  if (b < 0.03 && sq < 0.06 && !cfg.showGuides) return;

  const isInkOnly = cfg.style === 'ink-cutout';
  const isSubtle = cfg.style === 'subtle-clay';
  const inkWeight = isSubtle ? 0.65 : isInkOnly ? 1.15 : 1.0;

  const cx = w * 0.5;
  const cy = h * 0.52;
  const rx = w * 0.37;
  const ry = h * 0.31;

  // Slightly slant closed lid on angry furrow
  const tilt = (side === 'left' ? 1 : -1) * browFurrow * 0.14;
  const lidBase = anchors.lidColorRgb;
  const lidShadow = shadeRgb(lidBase, 0.78, -4);
  const lidCrease = shadeRgb(lidBase, 0.56, -6);
  const lidHi = shadeRgb(lidBase, 1.12, 8);
  const inkColor = '#16100e';

  if (b >= 0.03 || sq >= 0.06) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // Clip to a softly rounded eye socket shape so eyelids never bleed into nose/hair
    const traceSocket = () => {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    };
    traceSocket();
    ctx.clip();

    // Smooth upper lid sweep down (meets lower lid cleanly around y = +0.52 * ry at b=1 with zero gap)
    const upperClose = clamp01(b * 0.98 + sq * 0.28);
    const upperEdgeY = -ry + upperClose * (ry * 1.62);

    // Lower lid sweep up (slight overlap at full blink seals eye 100%)
    const lowerClose = clamp01(b * 0.42 + sq * 0.48);
    const lowerEdgeY = ry - lowerClose * (ry * 1.18);

    // 1. Upper eyelid dome with 2-band stepped cel shading
    if (upperClose > 0.02) {
      ctx.fillStyle = rgbStr(lidBase, isInkOnly ? 0.92 : 0.99);
      ctx.beginPath();
      ctx.rect(-rx - 8, -ry - 12, (rx + 8) * 2, upperEdgeY + ry + 14);
      ctx.fill();

      // Stepped cel-shadow lower bevel band across lid
      ctx.fillStyle = rgbStr(lidShadow, 0.72);
      ctx.beginPath();
      ctx.moveTo(-rx - 4, upperEdgeY - ry * 0.36);
      ctx.quadraticCurveTo(0, upperEdgeY - ry * 0.14, rx + 4, upperEdgeY - ry * 0.36);
      ctx.lineTo(rx + 4, upperEdgeY + 8);
      ctx.lineTo(-rx - 4, upperEdgeY + 8);
      ctx.closePath();
      ctx.fill();

      // Clay highlight ridge across upper dome
      ctx.strokeStyle = rgbStr(lidHi, 0.55);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.55, upperEdgeY - ry * 0.44);
      ctx.quadraticCurveTo(0, upperEdgeY - ry * 0.62, rx * 0.55, upperEdgeY - ry * 0.44);
      ctx.stroke();

      // Graphic-novel upper lid crease arc
      if (!isSubtle && upperClose > 0.32) {
        ctx.strokeStyle = rgbStr(lidCrease, 0.78);
        ctx.lineWidth = 3.2 * inkWeight;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.72, upperEdgeY - ry * 0.22);
        ctx.quadraticCurveTo(0, upperEdgeY - ry * 0.38, rx * 0.72, upperEdgeY - ry * 0.22);
        ctx.stroke();
      }

      // Bold tapered Telltale ink upper lash stroke riding the closing edge
      const arcDip = b > 0.75 ? ry * 0.16 : -ry * 0.18;
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = (7.5 + b * 2.5) * inkWeight;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.96, upperEdgeY + (b > 0.75 ? -6 : 8));
      ctx.quadraticCurveTo(0, upperEdgeY + arcDip, rx * 0.96, upperEdgeY + (b > 0.75 ? -6 : 8));
      ctx.stroke();
    }

    // 2. Lower eyelid lift for squint & full blink
    if (lowerClose > 0.03) {
      ctx.fillStyle = rgbStr(lidShadow, isInkOnly ? 0.9 : 0.97);
      ctx.beginPath();
      ctx.rect(-rx - 8, lowerEdgeY - 4, (rx + 8) * 2, ry - lowerEdgeY + 20);
      ctx.fill();

      ctx.strokeStyle = 'rgba(22,16,14,0.68)';
      ctx.lineWidth = 3.5 * inkWeight;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.85, lowerEdgeY + 4);
      ctx.quadraticCurveTo(0, lowerEdgeY - 8, rx * 0.85, lowerEdgeY + 4);
      ctx.stroke();

      // Subtle under-eye Telltale ink hatch ticks when squinting hard
      if (sq > 0.22 && !isSubtle) {
        ctx.lineWidth = 2.4 * inkWeight;
        for (const hx of [-22, 0, 22]) {
          ctx.beginPath();
          ctx.moveTo(hx, lowerEdgeY + 12);
          ctx.lineTo(hx - 4, lowerEdgeY + 22);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  // Optional crisp eye-alignment guide ring
  if (cfg.showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 184, 224, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#5eb8e0';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Manages the curved 3D Claymation Cel-Shaded Talking Mouth & Blinking Eyelid overlay meshes
 * mounted cleanly onto an uploaded character's `Head` bone.
 */
export class FaceOverlayController {
  private group: THREE.Group;
  private parentObj: THREE.Object3D;
  private meshes: THREE.Mesh[];
  private region: DetectedHeadRegion;
  private anchors: FaceOverlayAnchors;
  private cfg: FaceOverlayConfig;

  private mouthCanvas: HTMLCanvasElement;
  private mouthCtx: CanvasRenderingContext2D;
  private mouthTex: THREE.CanvasTexture;
  private mouthMesh: THREE.Mesh;

  private eyeLCanvas: HTMLCanvasElement;
  private eyeLCtx: CanvasRenderingContext2D;
  private eyeLTex: THREE.CanvasTexture;
  private eyeLMesh: THREE.Mesh;

  private eyeRCanvas: HTMLCanvasElement;
  private eyeRCtx: CanvasRenderingContext2D;
  private eyeRTex: THREE.CanvasTexture;
  private eyeRMesh: THREE.Mesh;

  private lastSignature = '';
  private lastParams: OverlayRenderParams = {
    jawOpen: 0,
    smile: 0,
    frown: 0,
    mouthWide: 0,
    pucker: 0,
    mouthFunnel: 0,
    lipLiftLeft: 0,
    lipLiftRight: 0,
    lipTwist: 0,
    mouthPress: 0,
    mouthUpperUp: 0,
    mouthLowerDown: 0,
    tongueOut: 0,
    blinkLeft: 0,
    blinkRight: 0,
    squint: 0,
    browFurrow: 0,
    browRaise: 0,
  };

  constructor(
    root: THREE.Object3D,
    bones: THREE.Bone[],
    region: DetectedHeadRegion,
    initialAnchors: FaceOverlayAnchors,
    cfg: FaceOverlayConfig
  ) {
    this.parentObj = findHeadBone(bones) ?? root;
    this.parentObj.userData.useFaceOverlay = true;
    this.meshes = getAllMeshes(root);
    this.region = region;
    this.anchors = initialAnchors;
    this.cfg = { ...cfg };

    this.group = new THREE.Group();
    this.group.name = 'FaceOverlayGroup';
    this.group.userData.isFaceOverlay = true;
    this.parentObj.add(this.group);

    this.mouthCanvas = document.createElement('canvas');
    this.mouthCanvas.width = 512;
    this.mouthCanvas.height = 320;
    this.mouthCtx = this.mouthCanvas.getContext('2d')!;
    this.mouthTex = new THREE.CanvasTexture(this.mouthCanvas);
    this.mouthTex.colorSpace = THREE.SRGBColorSpace;
    this.mouthTex.needsUpdate = true;

    const mouthMat = new THREE.MeshBasicMaterial({
      map: this.mouthTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    });
    this.mouthMesh = new THREE.Mesh(new THREE.BufferGeometry(), mouthMat);
    this.mouthMesh.name = 'FaceOverlay_Mouth';
    this.mouthMesh.userData.isFaceOverlay = true;
    this.mouthMesh.renderOrder = 8;
    this.group.add(this.mouthMesh);

    const makeEye = (name: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 192;
      const ctx = c.getContext('2d')!;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      mesh.name = name;
      mesh.userData.isFaceOverlay = true;
      mesh.renderOrder = 9;
      this.group.add(mesh);
      return { c, ctx, tex, mesh };
    };

    const eL = makeEye('FaceOverlay_EyeL');
    this.eyeLCanvas = eL.c;
    this.eyeLCtx = eL.ctx;
    this.eyeLTex = eL.tex;
    this.eyeLMesh = eL.mesh;

    const eR = makeEye('FaceOverlay_EyeR');
    this.eyeRCanvas = eR.c;
    this.eyeRCtx = eR.ctx;
    this.eyeRTex = eR.tex;
    this.eyeRMesh = eR.mesh;

    this.rebuildGeometry();
    this.redraw(true);
  }

  public getAnchors(): FaceOverlayAnchors {
    return this.anchors;
  }

  public setAnchors(anchors: FaceOverlayAnchors): void {
    this.anchors = anchors;
    this.rebuildGeometry();
    this.redraw(true);
  }

  public setConfig(cfg: FaceOverlayConfig): void {
    const geomChanged =
      cfg.mouthOffsetX !== this.cfg.mouthOffsetX ||
      cfg.mouthOffsetY !== this.cfg.mouthOffsetY ||
      cfg.mouthScale !== this.cfg.mouthScale ||
      cfg.mouthHeightScale !== this.cfg.mouthHeightScale ||
      cfg.eyeOffsetY !== this.cfg.eyeOffsetY ||
      cfg.eyeSpread !== this.cfg.eyeSpread ||
      cfg.eyeScale !== this.cfg.eyeScale;
    this.cfg = { ...cfg };
    this.group.visible = cfg.enabled;
    if (geomChanged) this.rebuildGeometry();
    this.redraw(true);
  }

  public rebuildGeometry(): void {
    const hH = this.region.headHeight;
    const hW = this.region.headWidth;
    const f = this.anchors.faceForwardSign;
    const liftMouth = Math.max(0.0028, hH * 0.011);
    const liftEye = Math.max(0.0024, hH * 0.0095);

    const mCenter = this.anchors.mouthCenter.clone();
    mCenter.x += this.cfg.mouthOffsetX * hW;
    mCenter.y += this.cfg.mouthOffsetY * hH;
    const mW = this.anchors.mouthWidth * 1.48 * this.cfg.mouthScale;
    const mH = this.anchors.mouthWidth * 0.96 * this.cfg.mouthScale * this.cfg.mouthHeightScale;

    this.mouthMesh.geometry?.dispose();
    this.mouthMesh.geometry = buildCurvedFacePatchGeometry(
      this.parentObj,
      this.meshes,
      mCenter,
      mW,
      mH,
      f,
      liftMouth,
      14,
      8
    );

    const midEyeX = (this.anchors.eyeLCenter.x + this.anchors.eyeRCenter.x) * 0.5;
    const halfSpan = Math.max(
      hW * 0.08,
      Math.abs(this.anchors.eyeLCenter.x - this.anchors.eyeRCenter.x) * 0.5 * this.cfg.eyeSpread
    );
    const eyeW = this.anchors.eyeWidth * 1.52 * this.cfg.eyeScale;
    const eyeH = this.anchors.eyeHeight * 1.62 * this.cfg.eyeScale;

    const eLPos = this.anchors.eyeLCenter.clone();
    eLPos.x = midEyeX + halfSpan;
    eLPos.y += this.cfg.eyeOffsetY * hH;

    const eRPos = this.anchors.eyeRCenter.clone();
    eRPos.x = midEyeX - halfSpan;
    eRPos.y += this.cfg.eyeOffsetY * hH;

    this.eyeLMesh.geometry?.dispose();
    this.eyeLMesh.geometry = buildCurvedFacePatchGeometry(
      this.parentObj,
      this.meshes,
      eLPos,
      eyeW,
      eyeH,
      f,
      liftEye,
      10,
      8
    );

    this.eyeRMesh.geometry?.dispose();
    this.eyeRMesh.geometry = buildCurvedFacePatchGeometry(
      this.parentObj,
      this.meshes,
      eRPos,
      eyeW,
      eyeH,
      f,
      liftEye,
      10,
      8
    );

    this.group.visible = this.cfg.enabled;
  }

  public update(params: OverlayRenderParams): void {
    this.lastParams = params;
    this.redraw(false);
  }

  private redraw(force: boolean): void {
    if (!this.cfg.enabled) return;
    const p = this.lastParams;
    const sig = [
      p.jawOpen.toFixed(2),
      p.smile.toFixed(2),
      p.frown.toFixed(2),
      p.pucker.toFixed(2),
      p.mouthFunnel.toFixed(2),
      p.lipLiftLeft.toFixed(2),
      p.lipLiftRight.toFixed(2),
      p.lipTwist.toFixed(2),
      p.mouthPress.toFixed(2),
      p.tongueOut.toFixed(2),
      p.blinkLeft.toFixed(2),
      p.blinkRight.toFixed(2),
      p.squint.toFixed(2),
      p.browFurrow.toFixed(2),
      this.cfg.style,
      this.cfg.showGuides ? '1' : '0',
      this.cfg.maskStrength.toFixed(2),
      this.cfg.blinkEnabled ? '1' : '0',
    ].join('|');

    if (!force && sig === this.lastSignature) return;
    this.lastSignature = sig;

    renderMouthOverlayCanvas(
      this.mouthCtx,
      this.mouthCanvas.width,
      this.mouthCanvas.height,
      p,
      this.anchors,
      this.cfg
    );
    this.mouthTex.needsUpdate = true;

    renderEyeOverlayCanvas(
      this.eyeLCtx,
      this.eyeLCanvas.width,
      this.eyeLCanvas.height,
      'left',
      p.blinkLeft,
      p.squint,
      p.browFurrow,
      this.anchors,
      this.cfg
    );
    this.eyeLTex.needsUpdate = true;

    renderEyeOverlayCanvas(
      this.eyeRCtx,
      this.eyeRCanvas.width,
      this.eyeRCanvas.height,
      'right',
      p.blinkRight,
      p.squint,
      p.browFurrow,
      this.anchors,
      this.cfg
    );
    this.eyeRTex.needsUpdate = true;
  }

  public dispose(): void {
    this.group.parent?.remove(this.group);
    [this.mouthMesh, this.eyeLMesh, this.eyeRMesh].forEach((m) => {
      m.geometry?.dispose();
      (m.material as THREE.Material)?.dispose();
    });
    this.mouthTex.dispose();
    this.eyeLTex.dispose();
    this.eyeRTex.dispose();
  }
}
