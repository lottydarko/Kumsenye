import * as THREE from 'three';
import {
  ENAMEL_PALETTES,
  GUM_PALETTES,
  LOWER_SLOTS,
  UPPER_SLOTS,
  type EnamelFinish,
  type OralRigConfig,
  type TeethConfig,
  type TonguePosture,
  type ToothKind,
  type ToothOverride,
  type ToothSlotMeta,
} from '../types/oralRig';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Deterministic pseudo-random in [-1, 1] for subtle organic tooth irregularity. */
function seededSigned(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Generates a subtle procedural enamel texture (warm cervical neck -> translucent incisal edge). */
function createEnamelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#cfc2a6'); // cervical neck warmth
    grad.addColorStop(0.28, '#ebe5d8');
    grad.addColorStop(0.75, '#f6f4ee');
    grad.addColorStop(1.0, '#e3e8ee'); // faint incisal translucency
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // Subtle vertical perikymata striae
    for (let x = 0; x < 128; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(120,108,88,0.035)';
      ctx.fillRect(x, 0, 2, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Generates a soft organic papillae bump map for realistic wet tongue sheen. */
function createTongueBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1900; i += 1) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const x = rx * 256;
      const y = ry * 256;
      const r = 1.0 + (i % 4) * 0.45;
      const bright = 135 + (i % 7) * 14;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${bright},${bright},${bright})`;
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an anatomically sculpted single tooth crown in local unit dimensions:
 * - width X in [-0.5, +0.5]
 * - thickness Z in [-0.5, +0.5] (+Z = labial/buccal outward face)
 * - height Y in [0, 1] (0 = cervical gumline, 1 = incisal/occlusal edge)
 */
export function createToothCrownGeometry(kind: ToothKind, sharpness = 0): THREE.BufferGeometry {
  const radialSegs = 20;
  const heightRings = 9;
  const s = clamp(sharpness, 0, 1);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= heightRings; r += 1) {
    const v = r / heightRings; // 0 = neck, 1 = biting edge
    // Smooth crown waist: narrower at cervical neck, fuller mid-crown, rounded at incisal/occlusal edge
    let widthProfile = 1;
    let depthProfile = 1;
    if (kind === 'incisor-central' || kind === 'incisor-lateral') {
      widthProfile = 0.72 + Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.65) * 0.34;
      if (v > 0.85) widthProfile *= 1 - (v - 0.85) * 0.55;
      // Chisel taper toward thin incisal edge
      depthProfile = 0.86 * (1 - Math.pow(v, 1.85) * 0.78);
    } else if (kind === 'canine') {
      widthProfile = 0.76 + Math.sin(v * Math.PI * 0.85) * 0.28;
      if (v > 0.68) widthProfile *= 1 - Math.pow((v - 0.68) / 0.32, 1.45) * (0.62 + s * 0.3);
      depthProfile = 0.92 * (1 - Math.pow(v, 1.55) * (0.58 + s * 0.28));
    } else if (kind === 'premolar') {
      widthProfile = 0.78 + Math.sin(v * Math.PI * 0.92) * 0.28;
      depthProfile = 0.84 + Math.sin(v * Math.PI * 0.85) * 0.22;
      if (v > 0.82) {
        const k = (v - 0.82) / 0.18;
        widthProfile *= 1 - k * 0.14;
        depthProfile *= 1 - k * 0.14;
      }
    } else {
      // molar
      widthProfile = 0.82 + Math.sin(v * Math.PI * 0.92) * 0.24;
      depthProfile = 0.84 + Math.sin(v * Math.PI * 0.92) * 0.22;
      if (v > 0.84) {
        const k = (v - 0.84) / 0.16;
        widthProfile *= 1 - k * 0.12;
        depthProfile *= 1 - k * 0.12;
      }
    }

    for (let i = 0; i <= radialSegs; i += 1) {
      const u = i / radialSegs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      // Superellipse squaring gives realistic rounded-rectangular line angles on incisors & molars
      const sqExp = kind === 'molar' ? 0.58 : kind === 'premolar' ? 0.76 : 0.66;
      const sx = Math.sign(ct) * Math.pow(Math.abs(ct), sqExp);
      const sz = Math.sign(st) * Math.pow(Math.abs(st), sqExp);

      let x = sx * 0.5 * widthProfile;
      let z = sz * 0.5 * depthProfile;

      // Labial convexity & subtle lingual cingulum concavity for incisors
      if (kind === 'incisor-central' || kind === 'incisor-lateral') {
        const labialBulge = st > 0 ? Math.sin(v * Math.PI) * 0.08 * st : 0;
        const lingualConcave = st < 0 && v > 0.35 ? -0.09 * Math.sin(((v - 0.35) / 0.65) * Math.PI) * -st : 0;
        z += labialBulge + lingualConcave;
      }
      // Subtle vertical labial ridge on canines
      if (kind === 'canine' && st > 0) {
        z += Math.pow(st, 3) * 0.11 * (1 - v * 0.45);
      }

      // Sculpted crown height modulation at occlusal/incisal margin
      let y = v;
      if (v > 0.78) {
        const topBlend = (v - 0.78) / 0.22;
        if (kind === 'canine') {
          const cuspPeak = Math.exp(-Math.pow(sx * 1.9, 2)) * (0.14 + s * 0.22);
          y += cuspPeak * topBlend;
        } else if (kind === 'incisor-central' || kind === 'incisor-lateral') {
          // Very subtle organic rounding toward mesial/distal corners
          y -= Math.pow(Math.abs(sx) * 2, 3) * 0.035 * topBlend;
        } else if (kind === 'premolar') {
          const twinCusps = (Math.pow(Math.abs(st), 1.4) * 0.09 - (1 - Math.abs(st)) * 0.04);
          y += twinCusps * topBlend;
        } else {
          // 4-cusp molar morphology with central developmental groove
          const cusp = Math.sin(Math.abs(sx * Math.PI)) * Math.sin(Math.abs(sz * Math.PI)) * 0.09;
          const groove = Math.exp(-Math.pow(sx * 4, 2)) * 0.055 + Math.exp(-Math.pow(sz * 4, 2)) * 0.04;
          y += (cusp - groove) * topBlend;
        }
      }

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < heightRings; r += 1) {
    for (let i = 0; i < radialSegs; i += 1) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Watertight occlusal / incisal cap
  const topCenterIdx = positions.length / 3;
  const centerY =
    kind === 'canine'
      ? 1.12 + s * 0.2
      : kind === 'molar' || kind === 'premolar'
        ? 0.94
        : 1.0;
  positions.push(0, centerY, 0);
  uvs.push(0.5, 1.0);
  const topRow = heightRings * stride;
  for (let i = 0; i < radialSegs; i += 1) {
    indices.push(topRow + i, topCenterIdx, topRow + i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Anatomical tooth base dimensions (mm) at 1.0 scale. */
function baseToothDims(slot: ToothSlotMeta): { w: number; hFactor: number; d: number } {
  const isUpper = slot.arch === 'upper';
  switch (slot.position) {
    case 1:
      return isUpper ? { w: 8.6, hFactor: 1.0, d: 6.4 } : { w: 5.5, hFactor: 0.84, d: 5.4 };
    case 2:
      return isUpper ? { w: 6.8, hFactor: 0.92, d: 5.8 } : { w: 6.0, hFactor: 0.88, d: 5.6 };
    case 3:
      return isUpper ? { w: 7.7, hFactor: 1.03, d: 7.0 } : { w: 6.8, hFactor: 0.96, d: 6.6 };
    case 4:
      return { w: 7.1, hFactor: 0.86, d: 8.2 };
    case 5:
      return { w: 7.0, hFactor: 0.82, d: 8.4 };
    case 6:
      return { w: 10.1, hFactor: 0.74, d: 10.2 };
    default:
      return { w: 9.2, hFactor: 0.68, d: 9.6 };
  }
}

interface ArchPlacement {
  slot: ToothSlotMeta;
  pos: THREE.Vector3;
  yawRad: number;
  width: number;
  height: number;
  depth: number;
  tiltDeg: number;
  sharpness: number;
  visible: boolean;
  finishOverride: EnamelFinish | null;
}

/** Computes realistic catenary/parabolic dental arch placements for all 14 teeth of one arch. */
function computeArchPlacements(arch: 'upper' | 'lower', cfg: TeethConfig): ArchPlacement[] {
  const isUpper = arch === 'upper';
  const slots = isUpper ? UPPER_SLOTS : LOWER_SLOTS;
  const overrides = isUpper ? cfg.upperOverrides : cfg.lowerOverrides;

  // Lower arch sits slightly inside upper arch (real overjet)
  const archW = (isUpper ? cfg.archWidthMm : cfg.archWidthMm - cfg.overjetMm * 1.1) * 0.5;
  const archD = isUpper ? cfg.archDepthMm : Math.max(26, cfg.archDepthMm - cfg.overjetMm * 0.95);

  const curvePts: THREE.Vector3[] = [];
  const curveSamples = 120;
  for (let i = 0; i <= curveSamples; i += 1) {
    const t = (i / curveSamples) * 2 - 1; // -1 (viewer left / R7) .. +1 (viewer right / L7)
    // Super-parabolic arch shape gives flat natural incisal smile + curved molar arms
    const x = t * archW;
    const z = -Math.pow(Math.abs(t), 1.72) * archD;
    curvePts.push(new THREE.Vector3(x, 0, z));
  }
  const archCurve = new THREE.CatmullRomCurve3(curvePts);
  const totalLen = archCurve.getLength();

  const halfGap = cfg.diastemaMm * 0.5;
  const placements: ArchPlacement[] = [];

  for (const side of ['R', 'L'] as const) {
    const dir = side === 'R' ? -1 : 1; // viewer-left is anatomical R
    let arcDist = halfGap;
    for (let posIdx = 1; posIdx <= 7; posIdx += 1) {
      const slot = slots.find((s) => s.side === side && s.position === posIdx)!;
      const ov: ToothOverride = overrides[slot.key] ?? {};
      const dims = baseToothDims(slot);
      const seed = (isUpper ? 17 : 53) + posIdx * 11 + (side === 'L' ? 3 : 0);

      const width = dims.w * cfg.toothWidthScale * (ov.widthScale ?? 1.0);
      const depth = dims.d * cfg.enamelThickness;
      const baseH = cfg.toothHeightMm * dims.hFactor;
      const extraCanine = slot.kind === 'canine' ? cfg.canineLengthMm * (isUpper ? 1.0 : 0.45) : 0;
      const height = (baseH + extraCanine) * (ov.heightScale ?? 1.0);

      const centerDist = arcDist + width * 0.5;
      arcDist += width + (posIdx < 7 ? 0.14 : 0);

      const u = clamp(0.5 + (dir * centerDist) / totalLen, 0.02, 0.98);
      const pt = archCurve.getPointAt(u);
      const tan = archCurve.getTangentAt(u);
      // Outward labial normal pointing away from palate center
      const normX = -tan.z;
      const normZ = tan.x;
      const yawRad = Math.atan2(normX, normZ);

      // Curve of Spee (vertical smile arc modulation)
      const normPos = Math.abs(u - 0.5) * 2;
      const speeY = (isUpper ? 1 : -0.6) * (Math.pow(normPos, 1.8) * cfg.curveOfSpeeMm);
      const lateralStep = slot.kind === 'incisor-lateral' && isUpper ? cfg.lateralStepMm : 0;
      const occlY = isUpper ? cfg.overbiteMm * 0.5 : -cfg.overbiteMm * 0.5;
      const organicY = seededSigned(seed) * cfg.irregularity * 0.55;
      const organicYaw = seededSigned(seed + 7) * cfg.irregularity * 12;
      const organicTilt = seededSigned(seed + 13) * cfg.irregularity * 10;
      const organicZ = seededSigned(seed + 19) * cfg.irregularity * 0.9;

      const finalPos = pt.clone();
      finalPos.y = occlY + (isUpper ? speeY + lateralStep : -speeY * 0.5) + organicY + (ov.offsetY ?? 0);
      finalPos.x += normX * (organicZ + (ov.offsetZ ?? 0));
      finalPos.z += normZ * (organicZ + (ov.offsetZ ?? 0));

      placements.push({
        slot,
        pos: finalPos,
        yawRad: yawRad + degToRad(organicYaw + (ov.yawDeg ?? 0)),
        width,
        height,
        depth,
        tiltDeg: (isUpper ? 6 : 4) + organicTilt + (ov.tiltDeg ?? 0),
        sharpness: clamp((slot.kind === 'canine' ? cfg.canineLengthMm / 5.5 : 0) + (ov.sharpness ?? 0), 0, 1),
        visible: ov.visible !== false,
        finishOverride: ov.finishOverride ?? null,
      });
    }
  }

  return placements;
}

/** Builds a scalloped horseshoe gingiva (gum ridge) mesh wrapping cleanly around the tooth necks. */
function buildGumArchGeometry(
  arch: 'upper' | 'lower',
  cfg: TeethConfig,
  cutawayRightSide: boolean
): THREE.BufferGeometry {
  const isUpper = arch === 'upper';
  const archW = (isUpper ? cfg.archWidthMm : cfg.archWidthMm - cfg.overjetMm * 1.1) * 0.5 + 1.2;
  const archD = (isUpper ? cfg.archDepthMm : Math.max(26, cfg.archDepthMm - cfg.overjetMm * 0.95)) + 1.8;

  const uStart = cutawayRightSide ? 0.5 : 0.0;
  const uSegs = cutawayRightSide ? 36 : 72;
  const vSegs = 12;

  const positions: number[] = [];
  const indices: number[] = [];
  const gumH = cfg.gumShowMm;
  const ridgeHalfThick = 5.4 * cfg.enamelThickness;
  const baseY = isUpper ? cfg.toothHeightMm * 0.78 : -cfg.toothHeightMm * 0.68;
  const yDir = isUpper ? 1 : -1;

  for (let i = 0; i <= uSegs; i += 1) {
    const u = uStart + (i / uSegs) * (1 - uStart);
    const t = u * 2 - 1;
    const cx = t * archW;
    const cz = -Math.pow(Math.abs(t), 1.72) * archD;
    const dt = 0.01;
    const tx = dt * 2 * archW;
    const tz = -(Math.pow(Math.abs(t + dt), 1.72) - Math.pow(Math.abs(t - dt), 1.72)) * archD;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;

    // Gentle gingival scalloping peaking between teeth (papillae)
    const scallop = Math.sin(Math.abs(t) * Math.PI * 14) * 1.05;
    const speeY = (isUpper ? 1 : -0.6) * (Math.pow(Math.abs(t), 1.8) * cfg.curveOfSpeeMm * 0.7);

    for (let j = 0; j <= vSegs; j += 1) {
      const a = (j / vSegs) * Math.PI; // 0 = inner lingual, PI = outer labial
      const rad = Math.cos(a);
      const crownEdge = Math.sin(a); // 1 near gumline apex, 0 near tooth margin
      const thick = ridgeHalfThick * (1 + (1 - crownEdge) * 0.25);
      const px = cx - nx * rad * thick;
      const pz = cz - nz * rad * thick;
      const py = baseY + speeY + yDir * (crownEdge * gumH - scallop * (1 - crownEdge * 0.7));
      positions.push(px, py, pz);
    }
  }

  const stride = vSegs + 1;
  for (let i = 0; i < uSegs; i += 1) {
    for (let j = 0; j < vSegs; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      if (isUpper) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a translucent anatomical hard palate + alveolar ridge ("the spot") + soft palate guide dome. */
function buildPalateGuideGeometry(cfg: TeethConfig, cutaway: boolean): THREE.BufferGeometry {
  const uSegs = 22; // posterior (-1) -> alveolar ridge (+1)
  const vSegs = cutaway ? 12 : 24;
  const vMin = cutaway ? 0 : -1;
  const halfW = cfg.archWidthMm * 0.44;
  const depth = cfg.archDepthMm * 1.15;
  const vaultH = Math.max(12, cfg.toothHeightMm * 1.45);

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= uSegs; i += 1) {
    const u = i / uSegs; // 0 = velum/soft palate back, 1 = alveolar ridge behind upper incisors
    const z = -depth + u * (depth - 3.5);
    const widthScale = 0.72 + Math.sin(u * Math.PI * 0.85) * 0.32 * (1 - Math.pow(u, 3.2) * 0.42);
    // Soft palate slopes down slightly at the back; alveolar ridge drops sharply behind incisors
    const ridgeBump = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) * 3.8 : 0;
    const softDrop = u < 0.28 ? Math.pow((0.28 - u) / 0.28, 1.5) * 7.5 : 0;
    const archH = vaultH * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92) + 4.5 - softDrop + ridgeBump;

    for (let j = 0; j <= vSegs; j += 1) {
      const v = vMin + (j / vSegs) * (1 - vMin);
      const x = v * halfW * widthScale;
      const lateralDrop = Math.pow(Math.abs(v), 1.9) * (vaultH * 0.58 + 2);
      const y = cfg.toothHeightMm * 0.85 + archH - lateralDrop;
      positions.push(x, y, z);
    }
  }

  const stride = vSegs + 1;
  for (let i = 0; i < uSegs; i += 1) {
    for (let j = 0; j < vSegs; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Updates a procedural high-resolution articulated 3D tongue BufferGeometry in place
 * from the given TonguePosture + mandibular opening angle.
 */
export const TONGUE_SEGS_U = 28; // root -> tip
export const TONGUE_SEGS_V = 20; // cross-section loop

export function createTongueGeometry(): THREE.BufferGeometry {
  const cols = TONGUE_SEGS_U + 1;
  const rows = TONGUE_SEGS_V + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      uvs[(i * rows + j) * 2] = i / TONGUE_SEGS_U;
      uvs[(i * rows + j) * 2 + 1] = j / TONGUE_SEGS_V;
    }
  }
  for (let i = 0; i < TONGUE_SEGS_U; i += 1) {
    for (let j = 0; j < TONGUE_SEGS_V; j += 1) {
      const a = i * rows + j;
      const b = a + 1;
      const c = (i + 1) * rows + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface TongueSamplePoint {
  tipWorld: THREE.Vector3;
  dorsumWorld: THREE.Vector3;
  rootWorld: THREE.Vector3;
}

export function updateTongueGeometry(
  geo: THREE.BufferGeometry,
  posture: TonguePosture,
  teeth: TeethConfig,
  jawOpenDeg: number
): TongueSamplePoint {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const rows = TONGUE_SEGS_V + 1;

  const baseWidth = clamp(teeth.archWidthMm * 0.34 * posture.width, 13, 28);
  const baseThick = clamp(8.4 * posture.thickness, 4.5, 13.5);
  const baseLen = clamp(teeth.archDepthMm * 1.18 * posture.length, 32, 62);
  const jawDropMm = jawOpenDeg * 0.38;

  // Spine anchors in local oral mm coordinates
  const zBack = -teeth.archDepthMm * 1.08;
  const tipReach = zBack + baseLen + posture.tipZ * 17.5;
  const tipX = posture.tipX * (teeth.archWidthMm * 0.24);
  const tipY = -7.0 - jawDropMm * 0.35 + posture.tipY * (14.5 + jawDropMm * 0.35) + posture.curl * 4.2;

  const p0 = new THREE.Vector3(0, -10.5 - jawDropMm * 0.25 + posture.rootLift * 14.5, zBack);
  const p1 = new THREE.Vector3(
    tipX * 0.14,
    -6.2 - jawDropMm * 0.2 + posture.dorsumLift * 14.0 + posture.rootLift * 3.8,
    zBack + baseLen * 0.36
  );
  const p2 = new THREE.Vector3(
    tipX * 0.48,
    -5.8 - jawDropMm * 0.25 + posture.bladeLift * 13.5 + posture.dorsumLift * 4.2 - posture.curl * 2.1,
    zBack + baseLen * 0.72 + posture.tipZ * 7.5
  );
  const p3 = new THREE.Vector3(tipX, tipY, tipReach);

  // Cubic Bezier evaluation helper
  const evalSpine = (u: number, out: THREE.Vector3) => {
    const iu = 1 - u;
    const b0 = iu * iu * iu;
    const b1 = 3 * iu * iu * u;
    const b2 = 3 * iu * u * u;
    const b3 = u * u * u;
    out.set(
      b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
      b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
      b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z
    );
  };

  const center = new THREE.Vector3();
  const nextPt = new THREE.Vector3();
  const tang = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= TONGUE_SEGS_U; i += 1) {
    const u = i / TONGUE_SEGS_U;
    evalSpine(u, center);
    evalSpine(Math.min(1, u + 0.02), nextPt);
    tang.subVectors(nextPt, center);
    if (tang.lengthSq() < 1e-6) tang.set(0, 0, 1);
    tang.normalize();
    right.crossVectors(upRef, tang).normalize();
    up.crossVectors(tang, right).normalize();

    // Smooth anatomical taper: thick broad root -> rounded apex tip (closes cleanly at u=1)
    const tipClose = u > 0.72 ? Math.sqrt(Math.max(0.002, 1 - Math.pow((u - 0.72) / 0.28, 2))) : 1;
    const rootClose = u < 0.08 ? 0.8 + (u / 0.08) * 0.2 : 1;
    const wHere = baseWidth * (0.98 - Math.pow(u, 1.65) * 0.22) * tipClose * rootClose;
    const hHere = baseThick * (1.1 - Math.pow(u, 1.15) * 0.62) * tipClose * rootClose;

    for (let j = 0; j <= TONGUE_SEGS_V; j += 1) {
      const ang = (j / TONGUE_SEGS_V) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      let lx = ca * wHere;
      let ly = sa * hHere;

      // Flattened anatomical dorsal surface + gentle median sulcus groove
      if (sa > 0) {
        const sulcus = Math.exp(-Math.pow(ca * 3.4, 2)) * (0.18 + posture.cup * 0.42) * Math.sin(u * Math.PI);
        const edgeCup = Math.pow(Math.abs(ca), 1.8) * posture.cup * 0.55 * Math.pow(u, 0.7);
        ly = ly * 0.78 + (edgeCup - sulcus) * hHere;
      } else {
        // Subtle ventral lingual frenulum fold beneath mid-blade
        const frenulum = Math.exp(-Math.pow(ca * 5.0, 2)) * Math.sin(Math.max(0, (u - 0.35) / 0.5) * Math.PI);
        ly = ly * 0.84 - frenulum * hHere * 0.28;
      }

      const idx = (i * rows + j) * 3;
      arr[idx] = center.x + right.x * lx + up.x * ly;
      arr[idx + 1] = center.y + right.y * lx + up.y * ly;
      arr[idx + 2] = center.z + right.z * lx + up.z * ly;
    }
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();

  return {
    tipWorld: p3.clone(),
    dorsumWorld: p1.clone().lerp(p2, 0.5),
    rootWorld: p0.clone(),
  };
}

export interface TongueContactReport {
  zone: string;
  tipClearanceMm: number;
  palateSealMm: number;
  protrusionMm: number;
  note: string;
}

/** Real-time geometric contact estimator between tongue posture and upper dental arch / palate. */
export function evaluateTongueContact(
  posture: TonguePosture,
  teeth: TeethConfig,
  jawOpenDeg: number
): TongueContactReport {
  const probeGeo = createTongueGeometry();
  const sample = updateTongueGeometry(probeGeo, posture, teeth, jawOpenDeg);
  probeGeo.dispose();

  const incisorZ = 0;
  const protrusionMm = Math.round((sample.tipWorld.z - incisorZ) * 10) / 10;
  const palateCeilingY = teeth.toothHeightMm * 0.85 + 9.2;
  const alveolarY = teeth.toothHeightMm * 0.72 + 4.8;
  const tipClearanceMm = Math.round((alveolarY - sample.tipWorld.y) * 10) / 10;
  const palateSealMm = Math.round((palateCeilingY - sample.dorsumWorld.y) * 10) / 10;

  let zone = 'Neutral Floor';
  let note = 'Clear oral airway space behind lower arch.';
  if (protrusionMm > 3.5) {
    zone = 'Extended / Out';
    note = 'Apex extends past upper incisors for expressive beat.';
  } else if (protrusionMm > -2.5 && sample.tipWorld.y > -3.5 && sample.tipWorld.y < teeth.toothHeightMm * 0.6) {
    zone = 'Interdental /TH/';
    note = 'Tip seated between incisal edges for dental fricatives.';
  } else if (posture.rootLift > 0.72 && sample.tipWorld.y < 1.5) {
    zone = 'Velar /K/ /G/';
    note = 'Posterior root approaches soft palate / velum.';
  } else if (tipClearanceMm <= 2.2 && protrusionMm <= -2.0 && posture.curl > 0.45) {
    zone = 'Retroflex /R/';
    note = 'Tip curled toward postalveolar ridge with cupped edges.';
  } else if (tipClearanceMm <= 2.2) {
    zone = 'Alveolar Spot';
    note = 'Ideal resting seal directly behind upper incisors.';
  } else if (palateSealMm <= 3.0) {
    zone = 'Hard Palate';
    note = 'Mid-dorsum vaulted toward palatal arch.';
  } else if (posture.cup > 0.6 && sample.tipWorld.y > 0) {
    zone = 'Sibilant Groove';
    note = 'Raised margins form tight central /S/ airflow channel.';
  }

  return { zone, tipClearanceMm, palateSealMm, protrusionMm, note };
}

/**
 * Live expression blend for VSplatStage: gently animates the user's resting tongue posture
 * alongside real-time facial mocap channels so speech looks naturally articulated.
 */
export function modulateTongueForExpression(
  base: TonguePosture,
  expr: {
    jawOpen: number;
    mouthWide: number;
    smile: number;
    mouthFunnel: number;
    pucker: number;
    jawShift: number;
  }
): TonguePosture {
  const open = clamp(expr.jawOpen, 0, 1);
  const wide = clamp(Math.max(expr.mouthWide, expr.smile), 0, 1);
  const round = clamp(Math.max(expr.mouthFunnel, expr.pucker), 0, 1);
  return {
    ...base,
    tipX: clamp(base.tipX + expr.jawShift * 0.45, -1, 1),
    tipY: clamp(base.tipY - open * 0.68 + wide * 0.14, -1, 1),
    tipZ: clamp(base.tipZ - round * 0.35 + open * 0.12, -1, 1),
    bladeLift: clamp(base.bladeLift - open * 0.38 + wide * 0.16, 0, 1),
    dorsumLift: clamp(base.dorsumLift - open * 0.32 + round * 0.24, 0, 1),
    rootLift: clamp(base.rootLift + round * 0.28, 0, 1),
  };
}

export interface OralRigHandle {
  root: THREE.Group;
  upperGroup: THREE.Group;
  lowerGroup: THREE.Group; // pivoted at anatomical TMJ hinge
  tongueMesh: THREE.Mesh;
  palateGuide: THREE.Mesh;
  lipGuide: THREE.LineLoop;
  toothMeshes: Map<string, THREE.Mesh>;
  update: (cfg: OralRigConfig, jawOpenDeg: number, liveTongue?: TonguePosture, selectedKey?: string | null) => void;
  dispose: () => void;
}

/**
 * Constructs a reusable, disposable Three.js OralRigGroup (28 sculpted teeth + scalloped gums +
 * articulated wet tongue + optional palate/lip reference guides).
 * Scale: 1 unit = 1 mm, centered on occlusal midline facing +Z.
 */
export function buildOralRigHandle(options?: {
  enablePicking?: boolean;
  xrayMode?: boolean;
}): OralRigHandle {
  const root = new THREE.Group();
  root.name = 'kumsenye-oral-rig';

  const upperGroup = new THREE.Group();
  upperGroup.name = 'upper-arch';
  root.add(upperGroup);

  const lowerPivot = new THREE.Group();
  lowerPivot.name = 'tmj-jaw-pivot';
  lowerPivot.position.set(0, 14, -46); // anatomical TMJ condyle offset
  root.add(lowerPivot);

  const lowerGroup = new THREE.Group();
  lowerGroup.name = 'lower-arch';
  lowerGroup.position.set(0, -14, 46);
  lowerPivot.add(lowerGroup);

  const enamelTex = createEnamelTexture();
  const tongueBump = createTongueBumpTexture();

  // Shared crown prototype geometries per tooth kind (rebuilt only when canine sharpness changes)
  const toothGeos: Record<ToothKind, THREE.BufferGeometry> = {
    'incisor-central': createToothCrownGeometry('incisor-central'),
    'incisor-lateral': createToothCrownGeometry('incisor-lateral'),
    canine: createToothCrownGeometry('canine', 0.15),
    premolar: createToothCrownGeometry('premolar'),
    molar: createToothCrownGeometry('molar'),
  };

  // Shared finish materials
  const enamelMats: Record<EnamelFinish, THREE.MeshPhysicalMaterial> = {
    natural: new THREE.MeshPhysicalMaterial({
      color: ENAMEL_PALETTES.natural.color,
      map: enamelTex,
      roughness: ENAMEL_PALETTES.natural.roughness,
      metalness: ENAMEL_PALETTES.natural.metalness,
      clearcoat: ENAMEL_PALETTES.natural.clearcoat,
      clearcoatRoughness: 0.12,
      reflectivity: 0.85,
    }),
    porcelain: new THREE.MeshPhysicalMaterial({
      color: ENAMEL_PALETTES.porcelain.color,
      map: enamelTex,
      roughness: ENAMEL_PALETTES.porcelain.roughness,
      metalness: 0,
      clearcoat: ENAMEL_PALETTES.porcelain.clearcoat,
      clearcoatRoughness: 0.08,
      reflectivity: 0.95,
    }),
    'warm-aged': new THREE.MeshPhysicalMaterial({
      color: ENAMEL_PALETTES['warm-aged'].color,
      map: enamelTex,
      roughness: ENAMEL_PALETTES['warm-aged'].roughness,
      metalness: 0,
      clearcoat: ENAMEL_PALETTES['warm-aged'].clearcoat,
      clearcoatRoughness: 0.2,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: ENAMEL_PALETTES.gold.color,
      roughness: ENAMEL_PALETTES.gold.roughness,
      metalness: ENAMEL_PALETTES.gold.metalness,
      clearcoat: ENAMEL_PALETTES.gold.clearcoat,
      clearcoatRoughness: 0.14,
    }),
    plaster: new THREE.MeshPhysicalMaterial({
      color: ENAMEL_PALETTES.plaster.color,
      roughness: ENAMEL_PALETTES.plaster.roughness,
      metalness: 0,
      clearcoat: 0.04,
    }),
  };

  const selectedMat = new THREE.MeshPhysicalMaterial({
    color: '#e09f3e',
    emissive: '#5a3a08',
    emissiveIntensity: 0.45,
    roughness: 0.22,
    clearcoat: 0.9,
  });

  const gumMat = new THREE.MeshPhysicalMaterial({
    color: GUM_PALETTES['healthy-coral'].color,
    roughness: GUM_PALETTES['healthy-coral'].roughness,
    metalness: 0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
    side: THREE.DoubleSide,
  });

  const tongueMat = new THREE.MeshPhysicalMaterial({
    color: '#b85c62',
    bumpMap: tongueBump,
    bumpScale: 0.35,
    roughness: 0.44,
    metalness: 0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
    side: THREE.DoubleSide,
  });

  const palateMat = new THREE.MeshPhysicalMaterial({
    color: '#88cef0',
    transparent: true,
    opacity: 0.16,
    roughness: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const upperGumMesh = new THREE.Mesh(new THREE.BufferGeometry(), gumMat);
  upperGumMesh.name = 'upper-gum';
  upperGroup.add(upperGumMesh);

  const lowerGumMesh = new THREE.Mesh(new THREE.BufferGeometry(), gumMat);
  lowerGumMesh.name = 'lower-gum';
  lowerGroup.add(lowerGumMesh);

  const toothMeshes = new Map<string, THREE.Mesh>();
  for (const slot of UPPER_SLOTS) {
    const mesh = new THREE.Mesh(toothGeos[slot.kind], enamelMats.natural);
    mesh.name = slot.key;
    mesh.userData = { toothKey: slot.key };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    upperGroup.add(mesh);
    toothMeshes.set(slot.key, mesh);
  }
  for (const slot of LOWER_SLOTS) {
    const mesh = new THREE.Mesh(toothGeos[slot.kind], enamelMats.natural);
    mesh.name = slot.key;
    mesh.userData = { toothKey: slot.key };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    lowerGroup.add(mesh);
    toothMeshes.set(slot.key, mesh);
  }

  // Tongue mesh anchored inside oral cavity (follows partial jaw drop smoothly)
  const tongueGeo = createTongueGeometry();
  const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
  tongueMesh.name = 'tongue';
  tongueMesh.castShadow = true;
  tongueMesh.receiveShadow = true;
  root.add(tongueMesh);

  // Palate / alveolar ridge guide dome
  const palateGuide = new THREE.Mesh(new THREE.BufferGeometry(), palateMat);
  palateGuide.name = 'palate-guide';
  upperGroup.add(palateGuide);

  // Lip aperture reference ring in front of incisors
  const lipPts: THREE.Vector3[] = [];
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    lipPts.push(new THREE.Vector3(Math.cos(a) * 26, Math.sin(a) * 9, 4.5));
  }
  const lipGuide = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(lipPts),
    new THREE.LineBasicMaterial({ color: 0xe09f3e, transparent: true, opacity: 0.45 })
  );
  lipGuide.name = 'lip-aperture-guide';
  root.add(lipGuide);

  let prevTeethKey = '';
  let prevCutaway = false;
  let prevCanineSharpGeo: THREE.BufferGeometry | null = null;
  let prevSharpVal = -1;

  const liveSplatMount = options?.enablePicking === false;

  const updateDepthFlags = (xray: boolean) => {
    const allMats: THREE.Material[] = [
      ...Object.values(enamelMats),
      selectedMat,
      gumMat,
      tongueMat,
      palateMat,
    ];
    for (const m of allMats) {
      m.depthTest = !xray;
      m.depthWrite = !xray;
      // On the live splat stage, keep solid oral meshes in the transparent queue
      // with renderOrder > 0 so they render AFTER the splat depth-only pre-pass
      // and get genuinely occluded by Lotty's real face, cheeks, and lips.
      m.transparent = xray || liveSplatMount ? true : m === palateMat;
      if (xray && m !== palateMat) {
        m.opacity = 0.88;
      } else if (m !== palateMat) {
        m.opacity = 1;
      }
      m.needsUpdate = true;
    }
    const order = xray ? 18 : liveSplatMount ? 5 : 0;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.renderOrder = order;
      }
    });
  };
  let currentXray = Boolean(options?.xrayMode);
  if (currentXray || liveSplatMount) updateDepthFlags(currentXray);

  const update = (
    cfg: OralRigConfig,
    jawOpenDeg: number,
    liveTongue?: TonguePosture,
    selectedKey: string | null = null
  ) => {
    const teeth = cfg.teeth;
    const tongue = liveTongue ?? cfg.tongue;
    const cutaway = cfg.cutawayMode;

    if (cfg.mount.xrayMode !== currentXray && liveSplatMount) {
      currentXray = cfg.mount.xrayMode;
      updateDepthFlags(currentXray);
    }

    // Update gum & enamel materials
    const gumDef = GUM_PALETTES[teeth.gumShade];
    gumMat.color.set(gumDef.color);
    gumMat.roughness = gumDef.roughness;

    tongueMat.color.set(tongue.colorHex);
    tongueMat.clearcoat = clamp(tongue.wetness, 0, 1);
    tongueMat.roughness = 0.65 - clamp(tongue.wetness, 0, 1) * 0.32;

    // Update mandibular hinge angle (positive X rotation swings +Z teeth downward)
    lowerPivot.rotation.x = degToRad(clamp(jawOpenDeg, 0, 18));

    // Update lip guide dynamically to match jaw opening
    lipGuide.visible = cfg.showLipGuide;
    if (cfg.showLipGuide) {
      const attr = lipGuide.geometry.getAttribute('position') as THREE.BufferAttribute;
      const rx = teeth.archWidthMm * 0.43;
      const ry = 5.5 + jawOpenDeg * 0.72;
      for (let i = 0; i < 48; i += 1) {
        const a = (i / 48) * Math.PI * 2;
        attr.setXYZ(i, Math.cos(a) * rx, Math.sin(a) * ry - jawOpenDeg * 0.16, 4.2);
      }
      attr.needsUpdate = true;
    }

    // Rebuild tooth & gum geometry only when dental params or cutaway change
    const teethSig = `${JSON.stringify(teeth)}|${cutaway}`;
    if (teethSig !== prevTeethKey || cutaway !== prevCutaway) {
      prevTeethKey = teethSig;
      prevCutaway = cutaway;

      const canineSharp = clamp(teeth.canineLengthMm / 5.5, 0, 1);
      if (Math.abs(canineSharp - prevSharpVal) > 0.04) {
        prevSharpVal = canineSharp;
        const nextGeo = createToothCrownGeometry('canine', canineSharp);
        if (prevCanineSharpGeo) prevCanineSharpGeo.dispose();
        prevCanineSharpGeo = nextGeo;
        toothGeos.canine = nextGeo;
      }

      const upperPlaces = computeArchPlacements('upper', teeth);
      const lowerPlaces = computeArchPlacements('lower', teeth);

      for (const pl of [...upperPlaces, ...lowerPlaces]) {
        const mesh = toothMeshes.get(pl.slot.key);
        if (!mesh) continue;
        const isUpper = pl.slot.arch === 'upper';
        const hideForCut = cutaway && pl.slot.side === 'R';
        mesh.visible = pl.visible && !hideForCut;

        if (pl.slot.kind === 'canine') {
          mesh.geometry = toothGeos.canine;
        }
        mesh.position.copy(pl.pos);
        // Upper crowns point downward from gumline (-Y) using rotateZ(PI) so labial +Z stays outward;
        // lower crowns point upward (+Y). Positive local rotateX tilts both crowns slightly outward.
        mesh.position.y += isUpper ? pl.height : -pl.height;
        mesh.rotation.set(0, pl.yawRad, 0);
        if (isUpper) {
          mesh.rotateZ(Math.PI);
        }
        mesh.rotateX(degToRad(pl.tiltDeg));
        mesh.scale.set(pl.width, pl.height, pl.depth);
      }

      upperGumMesh.geometry.dispose();
      upperGumMesh.geometry = buildGumArchGeometry('upper', teeth, cutaway);
      lowerGumMesh.geometry.dispose();
      lowerGumMesh.geometry = buildGumArchGeometry('lower', teeth, cutaway);

      palateGuide.geometry.dispose();
      palateGuide.geometry = buildPalateGuideGeometry(teeth, cutaway);
    }

    // Apply per-tooth material (including live selection highlight)
    for (const slot of [...UPPER_SLOTS, ...LOWER_SLOTS]) {
      const mesh = toothMeshes.get(slot.key);
      if (!mesh) continue;
      if (selectedKey && slot.key === selectedKey) {
        mesh.material = selectedMat;
      } else {
        const ov = (slot.arch === 'upper' ? teeth.upperOverrides : teeth.lowerOverrides)[slot.key];
        const finish = ov?.finishOverride ?? teeth.enamelFinish;
        mesh.material = enamelMats[finish];
      }
    }

    palateGuide.visible = cfg.showPalateGuide;
    updateTongueGeometry(tongueGeo, tongue, teeth, jawOpenDeg);
  };

  const dispose = () => {
    enamelTex.dispose();
    tongueBump.dispose();
    Object.values(toothGeos).forEach((g) => g.dispose());
    if (prevCanineSharpGeo) prevCanineSharpGeo.dispose();
    Object.values(enamelMats).forEach((m) => m.dispose());
    selectedMat.dispose();
    gumMat.dispose();
    tongueMat.dispose();
    palateMat.dispose();
    upperGumMesh.geometry.dispose();
    lowerGumMesh.geometry.dispose();
    tongueGeo.dispose();
    palateGuide.geometry.dispose();
    lipGuide.geometry.dispose();
    (lipGuide.material as THREE.Material).dispose();
  };

  return {
    root,
    upperGroup,
    lowerGroup,
    tongueMesh,
    palateGuide,
    lipGuide,
    toothMeshes,
    update,
    dispose,
  };
}
