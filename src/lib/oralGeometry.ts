import * as THREE from 'three';
import {
  ENAMEL_PALETTES,
  GUM_PALETTES,
  LOWER_SLOTS,
  UPPER_SLOTS,
  type AngleContainmentResult,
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

// Shared TMJ condyle hinge coordinates (must match lowerPivot in buildOralRigHandle).
const TMJ_PIVOT_Y = 14;
const TMJ_PIVOT_Z = -46;

/** Forward transform: lower-jaw local mm -> oral root mm at jawOpenDeg. */
function lowerLocalToRoot(
  lx: number,
  ly: number,
  lz: number,
  cosR: number,
  sinR: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const dy = ly - TMJ_PIVOT_Y;
  const dz = lz - TMJ_PIVOT_Z;
  out.set(lx, TMJ_PIVOT_Y + dy * cosR - dz * sinR, TMJ_PIVOT_Z + dy * sinR + dz * cosR);
  return out;
}

/** Inverse transform: oral root mm -> lower-jaw local mm at jawOpenDeg. */
function rootToLowerLocal(
  rx: number,
  ry: number,
  rz: number,
  cosR: number,
  sinR: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const dy = ry - TMJ_PIVOT_Y;
  const dz = rz - TMJ_PIVOT_Z;
  out.set(rx, TMJ_PIVOT_Y + dy * cosR + dz * sinR, TMJ_PIVOT_Z - dy * sinR + dz * cosR);
  return out;
}

/** Returns conservative inner (lingual) half-width & rear-surface Z curve of the lower dental arch. */
function lowerLingualBounds(teeth: TeethConfig) {
  const lowerArchHalfW = (teeth.archWidthMm - teeth.overjetMm * 1.1) * 0.5;
  const lowerArchDepth = Math.max(26, teeth.archDepthMm - teeth.overjetMm * 0.95);
  // Central/lateral lower incisors have labial-lingual thickness ~5.4 * enamelThickness (~2.7 mm half-depth)
  // Add a strict clearance margin behind the lingual tooth surface so the tongue never pierces enamel.
  const lingualBackMargin = 3.2 * teeth.enamelThickness + 1.4;
  // Lateral molars sit wider than incisors; keep tongue inside inner lingual molar faces.
  const molarLingualPad = 5.4 * teeth.enamelThickness + 1.0;
  const innerHalfW = Math.max(10, lowerArchHalfW - molarLingualPad);
  // Floor-of-mouth resting line seated inside the lower gingival trough, below lower incisal edges.
  const floorLocalY = -teeth.toothHeightMm * 0.88;
  // Lower incisal biting plane in lower-jaw local space (used to verify clearance).
  const lowerIncisalLocalY = 0;
  return {
    lowerArchHalfW,
    lowerArchDepth,
    lingualBackMargin,
    innerHalfW,
    floorLocalY,
    lowerIncisalLocalY,
  };
}

export interface PocketBounds {
  halfW: number;
  backZ: number;
  frontRimZ: number;
  ceilingPeakY: number;
  ceilingFrontY: number;
  ceilingBackY: number;
  floorLocalY: number;
  floorFrontRimY: number;
}

/**
 * Amendment 20 — Single source of truth for the enclosed Mouth Pocket volume,
 * sized cleanly AROUND the frozen Amendment 16 tooth arch (never modifying the teeth).
 */
export function getMouthPocketBounds(teeth: TeethConfig): PocketBounds {
  const halfW = teeth.archWidthMm * 0.5 + 7.2;
  const backZ = -(Math.max(34, teeth.archDepthMm) + 12.5);
  // Placed ahead of the upper incisor labial face (~+4.3 mm) so the pocket
  // rim seals cleanly against the inside of the closed lips (-3.0 mm behind lip line on Lotty).
  const frontRimZ = 5.5;
  const vaultH = Math.max(12, teeth.toothHeightMm * 1.45);
  return {
    halfW,
    backZ,
    frontRimZ,
    ceilingPeakY: teeth.toothHeightMm * 0.85 + vaultH * 0.92 + 2.0,
    ceilingFrontY: teeth.toothHeightMm * 0.85 + 3.2,
    ceilingBackY: teeth.toothHeightMm * 0.85 + 4.8,
    floorLocalY: -teeth.toothHeightMm * 1.15 - 2.4,
    floorFrontRimY: -teeth.toothHeightMm * 0.88 - 1.5,
  };
}

/** Evaluates the anatomical pocket ceiling height (hard palate front -> soft palate back). */
function evalPocketCeilingY(z: number, x: number, bounds: PocketBounds): number {
  const span = Math.max(10, bounds.frontRimZ - bounds.backZ);
  const u = clamp((z - bounds.backZ) / span, 0, 1); // 0 = throat back, 1 = front rim
  const archProfile = Math.sin(Math.pow(u, 0.78) * Math.PI * 0.94);
  const ridge = u > 0.74 ? Math.sin(((u - 0.74) / 0.26) * Math.PI) * 1.8 : 0;
  const midY =
    bounds.ceilingBackY * (1 - u) +
    bounds.ceilingFrontY * u +
    (bounds.ceilingPeakY - Math.max(bounds.ceilingBackY, bounds.ceilingFrontY)) * archProfile +
    ridge;
  const latNorm = Math.min(1, Math.abs(x) / Math.max(12, bounds.halfW));
  const lateralDrop = Math.pow(latNorm, 2.0) * 6.5;
  return midY - lateralDrop;
}

/**
 * Hard pose-space cavity + Mouth Pocket containment clamp applied AFTER all drive values
 * and BEFORE render, every frame:
 * (a) Tongue rides rotated lower-jaw frame & floor;
 * (b) Tongue tip/anterior body stays strictly behind lower incisors;
 * (c) Tongue body stays above floor and below upper teeth/palate ceiling;
 * (d) Hard Mouth Pocket wall wins over every pose/preset — nothing escapes the pocket.
 */
function clampPointToOralCavity(
  pt: THREE.Vector3,
  bounds: ReturnType<typeof lowerLingualBounds>,
  pocket: PocketBounds,
  teeth: TeethConfig,
  cosR: number,
  sinR: number,
  tmpLocal: THREE.Vector3,
  jawOpenDeg: number
): void {
  // Step (a) + (b) + floor: transform into the rotated lower-jaw coordinate frame.
  rootToLowerLocal(pt.x, pt.y, pt.z, cosR, sinR, tmpLocal);

  // Stay strictly inside the inner lingual molar-to-molar width (also well inside inner cheeks).
  const safeHalfW = Math.min(bounds.innerHalfW, pocket.halfW - 1.5);
  tmpLocal.x = clamp(tmpLocal.x, -safeHalfW, safeHalfW);

  // Lingual surface Z boundary of the lower parabolic arch at this lateral X.
  const tNorm = Math.min(1, Math.abs(tmpLocal.x) / Math.max(12, bounds.lowerArchHalfW));
  const lowerInnerArchZ = -Math.pow(tNorm, 1.72) * bounds.lowerArchDepth - bounds.lingualBackMargin;
  if (tmpLocal.z > lowerInnerArchZ) {
    tmpLocal.z = lowerInnerArchZ;
  }
  // Never pierce the closed posterior throat wall.
  if (tmpLocal.z < pocket.backZ + 1.2) {
    tmpLocal.z = pocket.backZ + 1.2;
  }

  // Stay above the lowered floor-of-mouth plane (rides DOWN with TMJ rotation).
  if (tmpLocal.y < bounds.floorLocalY) {
    tmpLocal.y = bounds.floorLocalY;
  }

  // Convert back to oral root space.
  lowerLocalToRoot(tmpLocal.x, tmpLocal.y, tmpLocal.z, cosR, sinR, pt);

  // Step (c): upper teeth / hard palate ceiling in static upper-arch space.
  const upperArchDepth = Math.max(28, teeth.archDepthMm);
  const uFromBack = clamp((pt.z + upperArchDepth * 1.12) / (upperArchDepth * 1.12), 0, 1);
  const vaultH = Math.max(11, teeth.toothHeightMm * 1.35);
  const palateCeiling =
    teeth.toothHeightMm * 0.8 + vaultH * Math.sin(Math.pow(uFromBack, 0.72) * Math.PI * 0.9) - 1.4;
  const pocketCeil = evalPocketCeilingY(pt.z, pt.x, pocket) - 0.8;
  // Near anterior upper teeth (behind incisors down to biting edge), stay strictly below upper crowns.
  const upperIncisalEdgeY = -1.2;
  const anteriorBlend = uFromBack > 0.72 ? clamp((uFromBack - 0.72) / 0.22, 0, 1) : 0;
  let ceilingY = Math.min(
    pocketCeil,
    palateCeiling * (1 - anteriorBlend) + upperIncisalEdgeY * anteriorBlend
  );
  // Near closed neutral jaw, keep the tongue body comfortably low inside the lower floor trough.
  if (jawOpenDeg < 2.0) {
    const restMaxY = -1.4;
    ceilingY = Math.min(ceilingY, restMaxY + 1.8 * (jawOpenDeg / 2.0));
  }
  if (pt.y > ceilingY) {
    pt.y = ceilingY;
  }

  // Step (d): strict Mouth Pocket outer rim/cheek/throat containment.
  pt.x = clamp(pt.x, -pocket.halfW + 0.8, pocket.halfW - 0.8);
  pt.z = clamp(pt.z, pocket.backZ + 0.8, pocket.frontRimZ - 0.6);
}

/**
 * Builds the skull-rigid upper Mouth Pocket cavity shell (hard/soft palate ceiling,
 * left & right inner cheek walls, and closed posterior throat wall).
 * Normals face INWARD with FrontSide culling so from outside the head the pocket is
 * naturally invisible (zero z-fighting / zero show-through at any angle).
 */
function buildUpperPocketShellGeometry(bounds: PocketBounds): THREE.BufferGeometry {
  const segsZ = 20; // backZ -> frontRimZ
  const segsArc = 24; // left lower wall -> ceiling -> right lower wall
  const positions: number[] = [];
  const indices: number[] = [];
  const bottomY = -6.0;

  for (let i = 0; i <= segsZ; i += 1) {
    const u = i / segsZ; // 0 = throat back, 1 = front lip rim
    const z = bounds.backZ + u * (bounds.frontRimZ - bounds.backZ);
    // Taper smoothly toward the lip opening at the front rim and slightly toward throat back
    const frontPinch = u > 0.78 ? 1 - Math.pow((u - 0.78) / 0.22, 1.8) * 0.26 : 1;
    const backPinch = u < 0.18 ? 1 - Math.pow((0.18 - u) / 0.18, 1.4) * 0.18 : 1;
    const wHere = bounds.halfW * frontPinch * backPinch;

    for (let j = 0; j <= segsArc; j += 1) {
      const a = (j / segsArc) * Math.PI; // 0 = right cheek, PI/2 = ceiling apex, PI = left cheek
      const x = Math.cos(a) * wHere;
      const roof = evalPocketCeilingY(z, x, bounds);
      const y = bottomY + Math.pow(Math.sin(a), 0.72) * (roof - bottomY);
      positions.push(x, y, z);
    }
  }

  const stride = segsArc + 1;
  // Wind triangles so normals point INWARD toward the oral cavity center.
  for (let i = 0; i < segsZ; i += 1) {
    for (let j = 0; j < segsArc; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Closed posterior throat cap sealing the back of the pocket (normal facing +Z inward).
  const backCenterIdx = positions.length / 3;
  const backMidY = (bottomY + evalPocketCeilingY(bounds.backZ, 0, bounds)) * 0.5;
  positions.push(0, backMidY, bounds.backZ);
  for (let j = 0; j < segsArc; j += 1) {
    indices.push(backCenterIdx, j, j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the jaw-rigid lower Mouth Pocket floor trough + lower inner cheek skirts +
 * anterior inner chin-lip wall. Travels as ONE rigid unit with the lower arch on the TMJ arc.
 */
function buildLowerPocketFloorGeometry(bounds: PocketBounds): THREE.BufferGeometry {
  const segsZ = 18;
  const segsArc = 20;
  const positions: number[] = [];
  const indices: number[] = [];
  const rimTopY = 2.8;

  for (let i = 0; i <= segsZ; i += 1) {
    const u = i / segsZ;
    const z = bounds.backZ + u * (bounds.frontRimZ - bounds.backZ);
    const frontPinch = u > 0.78 ? 1 - Math.pow((u - 0.78) / 0.22, 1.8) * 0.26 : 1;
    const backPinch = u < 0.18 ? 1 - Math.pow((0.18 - u) / 0.18, 1.4) * 0.18 : 1;
    const wHere = (bounds.halfW - 0.3) * frontPinch * backPinch;
    const floorMidY = bounds.floorLocalY * (1 - u) + bounds.floorFrontRimY * u - 1.2;

    for (let j = 0; j <= segsArc; j += 1) {
      const a = (j / segsArc) * Math.PI; // 0 = right rim, PI/2 = deepest floor center, PI = left rim
      const x = Math.cos(a) * wHere;
      const y = rimTopY - Math.pow(Math.sin(a), 0.78) * (rimTopY - floorMidY);
      positions.push(x, y, z);
    }
  }

  const stride = segsArc + 1;
  // Wind triangles so normals point UP/INWARD into the oral cavity.
  for (let i = 0; i < segsZ; i += 1) {
    for (let j = 0; j < segsArc; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  // Close anterior inner chin wall right behind the lower incisors/lip rim (normal facing -Z inward).
  const frontRow = segsZ * stride;
  const frontCenterIdx = positions.length / 3;
  positions.push(0, -3.5, bounds.frontRimZ - 0.1);
  for (let j = 0; j < segsArc; j += 1) {
    indices.push(frontCenterIdx, frontRow + j, frontRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the X-Ray Check pocket outline wireframe (sagittal profile loop + coronal arch loops +
 * throat wall seal loop) so Amendment 20 seating ("arch inside pocket, pocket inside head") is
 * instantly inspectable without showing anything in normal render.
 */
function buildPocketOutlineGeometries(bounds: PocketBounds): {
  sagittalGeo: THREE.BufferGeometry;
  coronalGeo: THREE.BufferGeometry;
  throatGeo: THREE.BufferGeometry;
  midZGeo: THREE.BufferGeometry;
} {
  // Sagittal centerline profile (roof -> front rim -> floor -> throat back)
  const sagPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i += 1) {
    const u = i / 20;
    const z = bounds.backZ + u * (bounds.frontRimZ - bounds.backZ);
    sagPts.push(new THREE.Vector3(0, evalPocketCeilingY(z, 0, bounds), z));
  }
  sagPts.push(new THREE.Vector3(0, bounds.floorFrontRimY - 1.0, bounds.frontRimZ));
  sagPts.push(new THREE.Vector3(0, bounds.floorLocalY - 1.0, bounds.backZ));

  // Horizontal outer cheek outline at occlusal midline
  const corPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i += 1) {
    const u = i / 16;
    const z = bounds.backZ + u * (bounds.frontRimZ - bounds.backZ);
    const frontPinch = u > 0.78 ? 1 - Math.pow((u - 0.78) / 0.22, 1.8) * 0.26 : 1;
    corPts.push(new THREE.Vector3(bounds.halfW * frontPinch, 0, z));
  }
  for (let i = 16; i >= 0; i -= 1) {
    const u = i / 16;
    const z = bounds.backZ + u * (bounds.frontRimZ - bounds.backZ);
    const frontPinch = u > 0.78 ? 1 - Math.pow((u - 0.78) / 0.22, 1.8) * 0.26 : 1;
    corPts.push(new THREE.Vector3(-bounds.halfW * frontPinch, 0, z));
  }

  const buildCrossSection = (z: number) => {
    const pts: THREE.Vector3[] = [];
    const u = clamp((z - bounds.backZ) / Math.max(10, bounds.frontRimZ - bounds.backZ), 0, 1);
    const backPinch = u < 0.18 ? 1 - Math.pow((0.18 - u) / 0.18, 1.4) * 0.18 : 1;
    const wHere = bounds.halfW * backPinch;
    const floorY = bounds.floorLocalY * (1 - u) + bounds.floorFrontRimY * u - 1.0;
    for (let i = 0; i <= 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const x = Math.cos(a) * wHere;
      const roof = evalPocketCeilingY(z, x, bounds);
      const y = Math.sin(a) >= 0 ? Math.sin(a) * roof : Math.sin(a) * Math.abs(floorY);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  };

  return {
    sagittalGeo: new THREE.BufferGeometry().setFromPoints(sagPts),
    coronalGeo: new THREE.BufferGeometry().setFromPoints(corPts),
    throatGeo: buildCrossSection(bounds.backZ),
    midZGeo: buildCrossSection((bounds.backZ + bounds.frontRimZ) * 0.5),
  };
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

  const clampedJawDeg = clamp(jawOpenDeg, 0, 18);
  const rotX = degToRad(clampedJawDeg);
  const cosR = Math.cos(rotX);
  const sinR = Math.sin(rotX);
  const bounds = lowerLingualBounds(teeth);
  const pocket = getMouthPocketBounds(teeth);

  // Neutral-floor rest parameters scaled cleanly to fit inside the lower arch without touching teeth.
  const baseWidth = clamp(bounds.innerHalfW * 0.76 * posture.width, 9, bounds.innerHalfW * 0.92);
  const baseThick = clamp(6.6 * posture.thickness, 3.6, 10.5);
  const maxRestLen = Math.max(24, bounds.lowerArchDepth - bounds.lingualBackMargin - 2.0);
  const baseLen = clamp(maxRestLen * 0.88 * posture.length, 24, maxRestLen * 1.04);

  // Build spine control points directly in LOWER-JAW LOCAL space so the tongue base
  // follows the exact TMJ pivot arc downward as the jaw opens (never floating high).
  const zBackLocal = -bounds.lowerArchDepth * 0.98;
  // At rest (tipZ <= -0.1, length <= 1), tip stops well behind lower front incisors.
  const tipReachLocal = zBackLocal + baseLen + posture.tipZ * 10.5;
  const tipXLocal = posture.tipX * (bounds.innerHalfW * 0.72);
  const restFloorMidY = bounds.floorLocalY + baseThick * 0.52;
  const liftScale = clamp(clampedJawDeg / 12, 0.08, 1.0);

  const p0Local = new THREE.Vector3(0, bounds.floorLocalY + baseThick * 0.42 + posture.rootLift * 7.5 * liftScale, zBackLocal);
  const p1Local = new THREE.Vector3(
    tipXLocal * 0.14,
    restFloorMidY + 1.2 + posture.dorsumLift * 10.5 * liftScale + posture.rootLift * 2.5 * liftScale,
    zBackLocal + baseLen * 0.34
  );
  const p2Local = new THREE.Vector3(
    tipXLocal * 0.48,
    restFloorMidY + 0.8 + posture.bladeLift * 9.5 * liftScale + posture.dorsumLift * 2.8 * liftScale - posture.curl * 1.4 * liftScale,
    zBackLocal + baseLen * 0.7 + posture.tipZ * 4.5
  );
  const p3Local = new THREE.Vector3(
    tipXLocal,
    restFloorMidY + 0.4 + Math.max(-0.5, posture.tipY) * 10.2 * liftScale + posture.curl * 3.0 * liftScale,
    tipReachLocal
  );

  // Transform spine anchors from lower-jaw frame -> oral root frame & clamp spine itself first.
  const tmpLocal = new THREE.Vector3();
  const p0 = lowerLocalToRoot(p0Local.x, p0Local.y, p0Local.z, cosR, sinR, new THREE.Vector3());
  const p1 = lowerLocalToRoot(p1Local.x, p1Local.y, p1Local.z, cosR, sinR, new THREE.Vector3());
  const p2 = lowerLocalToRoot(p2Local.x, p2Local.y, p2Local.z, cosR, sinR, new THREE.Vector3());
  const p3 = lowerLocalToRoot(p3Local.x, p3Local.y, p3Local.z, cosR, sinR, new THREE.Vector3());

  // Apply hard pose-space + Mouth Pocket clamp to the control points (post-drive, pre-mesh-build).
  clampPointToOralCavity(p0, bounds, pocket, teeth, cosR, sinR, tmpLocal, clampedJawDeg);
  clampPointToOralCavity(p1, bounds, pocket, teeth, cosR, sinR, tmpLocal, clampedJawDeg);
  clampPointToOralCavity(p2, bounds, pocket, teeth, cosR, sinR, tmpLocal, clampedJawDeg);
  clampPointToOralCavity(p3, bounds, pocket, teeth, cosR, sinR, tmpLocal, clampedJawDeg);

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
  const vPt = new THREE.Vector3();

  for (let i = 0; i <= TONGUE_SEGS_U; i += 1) {
    const u = i / TONGUE_SEGS_U;
    evalSpine(u, center);
    evalSpine(Math.min(1, u + 0.02), nextPt);
    tang.subVectors(nextPt, center);
    if (tang.lengthSq() < 1e-6) tang.set(0, 0, 1);
    tang.normalize();
    right.crossVectors(upRef, tang).normalize();
    up.crossVectors(tang, right).normalize();

    // Smooth anatomical taper: broad root -> rounded apex tip (closes cleanly at u=1)
    const tipClose = u > 0.7 ? Math.sqrt(Math.max(0.002, 1 - Math.pow((u - 0.7) / 0.3, 2))) : 1;
    const rootClose = u < 0.08 ? 0.8 + (u / 0.08) * 0.2 : 1;
    const wHere = baseWidth * (0.96 - Math.pow(u, 1.6) * 0.24) * tipClose * rootClose;
    const hHere = baseThick * (1.05 - Math.pow(u, 1.15) * 0.58) * tipClose * rootClose;

    for (let j = 0; j <= TONGUE_SEGS_V; j += 1) {
      const ang = (j / TONGUE_SEGS_V) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      const lx = ca * wHere;
      let ly = sa * hHere;

      // Flattened anatomical dorsal surface + gentle median sulcus groove
      if (sa > 0) {
        const sulcus = Math.exp(-Math.pow(ca * 3.4, 2)) * (0.16 + posture.cup * 0.38) * Math.sin(u * Math.PI);
        const edgeCup = Math.pow(Math.abs(ca), 1.8) * posture.cup * 0.48 * Math.pow(u, 0.7);
        ly = ly * 0.72 + (edgeCup - sulcus) * hHere;
      } else {
        // Subtle ventral lingual frenulum fold beneath mid-blade
        const frenulum = Math.exp(-Math.pow(ca * 5.0, 2)) * Math.sin(Math.max(0, (u - 0.35) / 0.5) * Math.PI);
        ly = ly * 0.74 - frenulum * hHere * 0.22;
      }

      vPt.set(
        center.x + right.x * lx + up.x * ly,
        center.y + right.y * lx + up.y * ly,
        center.z + right.z * lx + up.z * ly
      );

      // HARD RULE per vertex: teeth & pocket wall always win — clamp AFTER drive values, BEFORE render.
      clampPointToOralCavity(vPt, bounds, pocket, teeth, cosR, sinR, tmpLocal, clampedJawDeg);

      const idx = (i * rows + j) * 3;
      arr[idx] = vPt.x;
      arr[idx + 1] = vPt.y;
      arr[idx + 2] = vPt.z;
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

/** Real-time geometric contact estimator between clamped tongue posture and dental arch / palate. */
export function evaluateTongueContact(
  posture: TonguePosture,
  teeth: TeethConfig,
  jawOpenDeg: number
): TongueContactReport {
  const probeGeo = createTongueGeometry();
  const sample = updateTongueGeometry(probeGeo, posture, teeth, jawOpenDeg);
  probeGeo.dispose();

  const bounds = lowerLingualBounds(teeth);
  const rotX = degToRad(clamp(jawOpenDeg, 0, 18));
  const lowerIncisorBackWorld = lowerLocalToRoot(
    0,
    bounds.lowerIncisalLocalY,
    -bounds.lingualBackMargin,
    Math.cos(rotX),
    Math.sin(rotX),
    new THREE.Vector3()
  );
  // Negative = strictly behind the inner surface of the lower incisors (safe clearance).
  const protrusionMm = Math.round((sample.tipWorld.z - lowerIncisorBackWorld.z) * 10) / 10;
  const palateCeilingY = teeth.toothHeightMm * 0.85 + 9.2;
  const alveolarY = teeth.toothHeightMm * 0.72 + 4.8;
  const tipClearanceMm = Math.round((alveolarY - sample.tipWorld.y) * 10) / 10;
  const palateSealMm = Math.round((palateCeilingY - sample.dorsumWorld.y) * 10) / 10;

  let zone = 'Neutral Floor';
  let note = 'Resting on the lowered floor behind lower incisors with clear margin.';
  if (protrusionMm >= -0.25 && jawOpenDeg >= 2.5) {
    zone = 'Clamped at Incisors';
    note = 'Hard pose-space clamp stopped the tongue at the inner tooth face — teeth win.';
  } else if (posture.rootLift > 0.72 && sample.tipWorld.y < 1.5) {
    zone = 'Velar /K/ /G/';
    note = 'Posterior root approaches soft palate / velum inside the dental arch.';
  } else if (tipClearanceMm <= 2.6 && posture.curl > 0.45) {
    zone = 'Retroflex /R/';
    note = 'Tip curled toward postalveolar ridge behind the incisors.';
  } else if (tipClearanceMm <= 2.6 && jawOpenDeg >= 2.0) {
    zone = 'Alveolar Spot';
    note = 'Tip lifted cleanly behind upper incisors.';
  } else if (palateSealMm <= 3.2 && jawOpenDeg >= 2.0) {
    zone = 'Hard Palate';
    note = 'Mid-dorsum vaulted toward palatal arch.';
  } else if (posture.cup > 0.6 && jawOpenDeg >= 1.5) {
    zone = 'Sibilant Groove';
    note = 'Raised margins form tight central /S/ airflow channel behind teeth.';
  }

  return { zone, tipClearanceMm, palateSealMm, protrusionMm, note };
}

/**
 * Live expression blend for VSplatStage: keeps the tongue resting cleanly on the lowered
 * jaw floor as jawOpen increases, and returns to the rest pose when jaw closes.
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
  // At neutral (no active jaw opening), return exact floor-rest posture with zero forward drift.
  if (open <= 0.03) {
    return {
      ...base,
      tipX: 0,
      tipY: Math.min(base.tipY, -0.78),
      tipZ: Math.min(base.tipZ, -0.45),
      bladeLift: Math.min(base.bladeLift, 0.08),
      dorsumLift: Math.min(base.dorsumLift, 0.14),
      rootLift: Math.min(base.rootLift, 0.18),
      curl: 0,
    };
  }
  const wide = clamp(Math.max(expr.mouthWide, expr.smile), 0, 1);
  const round = clamp(Math.max(expr.mouthFunnel, expr.pucker), 0, 1);
  return {
    ...base,
    tipX: clamp(base.tipX + expr.jawShift * 0.35, -0.75, 0.75),
    tipY: clamp(base.tipY - open * 0.35 + wide * 0.08, -1, 0.4),
    // Retract slightly as jaw opens or rounds — never push forward into incisors.
    tipZ: clamp(Math.min(base.tipZ, -0.32) - round * 0.25, -1, -0.25),
    bladeLift: clamp(base.bladeLift * (1 - open * 0.45) + wide * 0.08, 0, 0.55),
    dorsumLift: clamp(base.dorsumLift * (1 - open * 0.35) + round * 0.18, 0, 0.6),
    rootLift: clamp(base.rootLift + round * 0.22, 0, 0.75),
  };
}

export interface PocketContainmentReport {
  escapedTongueVertices: number;
  escapedToothMeshes: number;
  maxFrontZMm: number;
  pocketFrontRimZMm: number;
  pocketBackZMm: number;
  pocketHalfWMm: number;
  contained: boolean;
}

export interface OralRigHandle {
  root: THREE.Group;
  upperGroup: THREE.Group;
  lowerGroup: THREE.Group; // pivoted at anatomical TMJ hinge
  tongueMesh: THREE.Mesh;
  pocketShellUpper: THREE.Mesh;
  pocketShellLower: THREE.Mesh;
  pocketOutline: THREE.Group;
  palateGuide: THREE.Mesh;
  lipGuide: THREE.LineLoop;
  toothMeshes: Map<string, THREE.Mesh>;
  getContainmentReport: () => PocketContainmentReport;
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

  // Amendment 20 — Dark interior cavity material for the enclosed Mouth Pocket.
  // Inward-facing FrontSide ensures zero show-through / zero z-fighting from outside the head.
  const pocketInteriorMat = new THREE.MeshStandardMaterial({
    color: '#1b0c0e',
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  // Dedicated X-Ray Check outline material so seating ("arch inside pocket, pocket inside head") is instant to inspect.
  const pocketOutlineMat = new THREE.LineBasicMaterial({
    color: 0x5ea3d9,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false,
  });

  const pocketRimMat = new THREE.LineBasicMaterial({
    color: 0xe09f3e,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });

  const pocketShellUpper = new THREE.Mesh(new THREE.BufferGeometry(), pocketInteriorMat);
  pocketShellUpper.name = 'mouth-pocket-upper-shell';
  upperGroup.add(pocketShellUpper);

  const pocketShellLower = new THREE.Mesh(new THREE.BufferGeometry(), pocketInteriorMat);
  pocketShellLower.name = 'mouth-pocket-lower-floor';
  lowerGroup.add(pocketShellLower);

  const pocketOutline = new THREE.Group();
  pocketOutline.name = 'mouth-pocket-xray-outline';
  pocketOutline.visible = false;
  const pocketSagLine = new THREE.LineLoop(new THREE.BufferGeometry(), pocketOutlineMat);
  const pocketCorLine = new THREE.LineLoop(new THREE.BufferGeometry(), pocketOutlineMat);
  const pocketThroatLine = new THREE.LineLoop(new THREE.BufferGeometry(), pocketOutlineMat);
  const pocketMidLine = new THREE.LineLoop(new THREE.BufferGeometry(), pocketOutlineMat);
  const rimPtsInit: THREE.Vector3[] = [];
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    rimPtsInit.push(new THREE.Vector3(Math.cos(a) * 25, Math.sin(a) * 2.5, 5.4));
  }
  const pocketRimLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rimPtsInit), pocketRimMat);
  pocketRimLine.name = 'mouth-pocket-lip-rim';
  pocketOutline.add(pocketSagLine, pocketCorLine, pocketThroatLine, pocketMidLine, pocketRimLine);
  root.add(pocketOutline);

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

  let latestContainment: PocketContainmentReport = {
    escapedTongueVertices: 0,
    escapedToothMeshes: 0,
    maxFrontZMm: 0,
    pocketFrontRimZMm: 5.4,
    pocketBackZMm: -54.0,
    pocketHalfWMm: 35.0,
    contained: true,
  };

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
    // Pocket interior renders right behind teeth/tongue (order 4) with depthTest+depthWrite
    // and FrontSide inward normals so normal view reads rich cavity depth with zero exterior leak.
    pocketInteriorMat.depthTest = !xray;
    pocketInteriorMat.depthWrite = !xray;
    pocketInteriorMat.transparent = xray || liveSplatMount;
    pocketInteriorMat.opacity = xray ? 0.22 : 1.0;
    pocketInteriorMat.needsUpdate = true;

    const order = xray ? 18 : liveSplatMount ? 5 : 0;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        if (obj === pocketShellUpper || obj === pocketShellLower) {
          obj.renderOrder = xray ? 16 : liveSplatMount ? 4 : 0;
        } else if (
          obj === pocketSagLine ||
          obj === pocketCorLine ||
          obj === pocketThroatLine ||
          obj === pocketMidLine ||
          obj === pocketRimLine
        ) {
          obj.renderOrder = 26;
        } else {
          obj.renderOrder = order;
        }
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

    // Seat both arches cleanly at the occlusal midline so rest bite meets with zero vertical gap
    // (without touching any sculpted tooth geometry, dimensions, or finish).
    const halfBite = teeth.overbiteMm * 0.5;
    upperGroup.position.y = -halfBite;
    lowerGroup.position.y = -TMJ_PIVOT_Y + halfBite;

    // Update mandibular hinge angle (positive X rotation swings +Z teeth downward & back on TMJ arc)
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

      const pocketBoundsRebuild = getMouthPocketBounds(teeth);
      pocketShellUpper.geometry.dispose();
      pocketShellUpper.geometry = buildUpperPocketShellGeometry(pocketBoundsRebuild);
      pocketShellLower.geometry.dispose();
      pocketShellLower.geometry = buildLowerPocketFloorGeometry(pocketBoundsRebuild);

      const outlines = buildPocketOutlineGeometries(pocketBoundsRebuild);
      pocketSagLine.geometry.dispose();
      pocketSagLine.geometry = outlines.sagittalGeo;
      pocketCorLine.geometry.dispose();
      pocketCorLine.geometry = outlines.coronalGeo;
      pocketThroatLine.geometry.dispose();
      pocketThroatLine.geometry = outlines.throatGeo;
      pocketMidLine.geometry.dispose();
      pocketMidLine.geometry = outlines.midZGeo;
    }

    const pocketBounds = getMouthPocketBounds(teeth);
    // Keep the Mouth Pocket outline visible ONLY in explicit X-Ray Check mode.
    pocketOutline.visible = Boolean(cfg.mount.xrayMode);
    if (pocketOutline.visible) {
      const rAttr = pocketRimLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const rx = pocketBounds.halfW * 0.74;
      const ry = Math.max(1.4, 2.2 + jawOpenDeg * 0.68);
      for (let i = 0; i < 48; i += 1) {
        const a = (i / 48) * Math.PI * 2;
        rAttr.setXYZ(
          i,
          Math.cos(a) * rx,
          Math.sin(a) * ry - jawOpenDeg * 0.14,
          pocketBounds.frontRimZ
        );
      }
      rAttr.needsUpdate = true;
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

    // Post-drive Mouth Pocket containment audit & safety clamp check (oral-root local mm space).
    let escapedTongueVertices = 0;
    let maxFrontZMm = -999;
    const tAttr = tongueGeo.getAttribute('position') as THREE.BufferAttribute;
    const tArr = tAttr.array as Float32Array;
    for (let i = 0; i < tAttr.count; i += 1) {
      const tx = tArr[i * 3];
      const tz = tArr[i * 3 + 2];
      if (tz > maxFrontZMm) maxFrontZMm = tz;
      if (
        Math.abs(tx) > pocketBounds.halfW + 0.05 ||
        tz < pocketBounds.backZ - 0.05 ||
        tz > pocketBounds.frontRimZ + 0.05
      ) {
        escapedTongueVertices += 1;
        tArr[i * 3] = clamp(tx, -pocketBounds.halfW + 0.4, pocketBounds.halfW - 0.4);
        tArr[i * 3 + 2] = clamp(tz, pocketBounds.backZ + 0.4, pocketBounds.frontRimZ - 0.4);
      }
    }
    if (escapedTongueVertices > 0) tAttr.needsUpdate = true;

    let escapedToothMeshes = 0;
    root.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const localToRoot = new THREE.Matrix4();
    const box = new THREE.Box3();
    for (const mesh of toothMeshes.values()) {
      if (!mesh.visible) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      localToRoot.multiplyMatrices(invRoot, mesh.matrixWorld);
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(localToRoot);
      if (box.max.z > maxFrontZMm) maxFrontZMm = box.max.z;
      const outX =
        box.min.x < -pocketBounds.halfW - 0.5
          ? -pocketBounds.halfW + 0.1 - box.min.x
          : box.max.x > pocketBounds.halfW + 0.5
            ? pocketBounds.halfW - 0.1 - box.max.x
            : 0;
      const outZ =
        box.min.z < pocketBounds.backZ - 0.5
          ? pocketBounds.backZ + 0.1 - box.min.z
          : box.max.z > pocketBounds.frontRimZ + 0.5
            ? pocketBounds.frontRimZ - 0.1 - box.max.z
            : 0;
      if (outX !== 0 || outZ !== 0) {
        // Hard pocket wall wins over aggressive custom tooth overrides.
        mesh.position.x += outX;
        mesh.position.z += outZ;
        mesh.updateMatrixWorld(true);
        escapedToothMeshes += 1;
      }
    }

    // Clamp gum vertices back inside the pocket volume if an extreme custom arch preset exceeds the walls.
    for (const gum of [upperGumMesh, lowerGumMesh]) {
      const gAttr = gum.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!gAttr) continue;
      const gArr = gAttr.array as Float32Array;
      let changed = false;
      for (let i = 0; i < gAttr.count; i += 1) {
        const gx = gArr[i * 3];
        const gz = gArr[i * 3 + 2];
        const cx = clamp(gx, -pocketBounds.halfW + 0.15, pocketBounds.halfW - 0.15);
        const cz = clamp(gz, pocketBounds.backZ + 0.15, pocketBounds.frontRimZ - 0.15);
        if (cx !== gx || cz !== gz) {
          gArr[i * 3] = cx;
          gArr[i * 3 + 2] = cz;
          changed = true;
        }
      }
      if (changed) gAttr.needsUpdate = true;
    }

    latestContainment = {
      escapedTongueVertices,
      escapedToothMeshes,
      maxFrontZMm: Math.round(maxFrontZMm * 100) / 100,
      pocketFrontRimZMm: pocketBounds.frontRimZ,
      pocketBackZMm: pocketBounds.backZ,
      pocketHalfWMm: pocketBounds.halfW,
      contained: escapedTongueVertices === 0 && escapedToothMeshes === 0,
    };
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
    pocketShellUpper.geometry.dispose();
    pocketShellLower.geometry.dispose();
    pocketInteriorMat.dispose();
    pocketSagLine.geometry.dispose();
    pocketCorLine.geometry.dispose();
    pocketThroatLine.geometry.dispose();
    pocketMidLine.geometry.dispose();
    pocketRimLine.geometry.dispose();
    pocketOutlineMat.dispose();
    pocketRimMat.dispose();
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
    pocketShellUpper,
    pocketShellLower,
    pocketOutline,
    palateGuide,
    lipGuide,
    toothMeshes,
    getContainmentReport: () => latestContainment,
    update,
    dispose,
  };
}

export interface AnatomicalFaceBasis {
  origin: THREE.Vector3;
  axisR: THREE.Vector3; // anatomical left (+X in viewer-facing front frame)
  axisU: THREE.Vector3; // anatomical up (+Y)
  axisF: THREE.Vector3; // outward face forward (+Z = R × U, det = +1)
  lipSpanWorld: number;
}

/**
 * Builds a skull-stable right-handed face orthonormal basis strictly from facial landmarks
 * (never from the neck/head bone origin, which varies across Pinoc cast members like Bradley).
 */
export function buildAnatomicalFaceBasis(
  lipL: THREE.Vector3,
  lipR: THREE.Vector3,
  eyeL: THREE.Vector3 | null,
  eyeR: THREE.Vector3 | null,
  lipUpper: THREE.Vector3 | null,
  fallbackForward: THREE.Vector3,
  unitScale = 1,
  lipLower: THREE.Vector3 | null = null
): AnatomicalFaceBasis | null {
  const lipSpanWorld = lipL.distanceTo(lipR);
  if (!Number.isFinite(lipSpanWorld) || lipSpanWorld < 0.015 * unitScale) return null;

  const mouthMid = lipL.clone().lerp(lipR, 0.5);
  const axisR = lipL.clone().sub(lipR);
  if (axisR.lengthSq() < 1e-10) return null;
  axisR.normalize();

  const axisU = new THREE.Vector3(0, 1, 0);
  if (eyeL && eyeR) {
    const eyeMid = eyeL.clone().lerp(eyeR, 0.5);
    axisU.subVectors(eyeMid, mouthMid);
  }
  axisU.addScaledVector(axisR, -axisU.dot(axisR));
  if (axisU.lengthSq() < 1e-10) axisU.set(0, 1, 0);
  axisU.normalize();

  // Right-handed outward face normal: +X (char left / viewer right) × +Y (up) = +Z (toward viewer).
  const axisF = new THREE.Vector3().crossVectors(axisR, axisU);
  if (axisF.lengthSq() < 1e-10) {
    axisF.copy(fallbackForward);
  }
  axisF.normalize();

  // Sanity guard: if fallback forward disagrees wildly with landmark cross product, re-orthogonalize.
  if (eyeL && eyeR) {
    // Re-ensure U is strictly orthogonal to F and R (det = +1).
    axisU.crossVectors(axisF, axisR).normalize();
  } else if (axisF.dot(fallbackForward) < 0) {
    axisF.negate();
    axisU.negate();
  }

  // Amendment 28 — Re-seat anchor from the cast member's OWN closed lip-line landmarks
  // (midpoint of upper + lower lip line along both vertical U and fore/aft F axes).
  // Never push the seat forward to the outermost skin of upper lip alone.
  const origin = mouthMid.clone();
  if (lipUpper && lipLower) {
    const lipLineCenter = lipUpper.clone().lerp(lipLower, 0.5);
    const diff = lipLineCenter.sub(mouthMid);
    const deltaU = diff.dot(axisU);
    const deltaF = diff.dot(axisF);
    if (Math.abs(deltaU) < 0.025 * unitScale) {
      origin.addScaledVector(axisU, deltaU);
    }
    if (Math.abs(deltaF) < 0.025 * unitScale) {
      // Anchor at the inner lip-line plane (clamped backward bias prevents forward overhang in profile).
      origin.addScaledVector(axisF, Math.min(0.002 * unitScale, deltaF));
    }
  } else if (lipUpper) {
    const deltaF = lipUpper.clone().sub(mouthMid).dot(axisF);
    if (Math.abs(deltaF) < 0.025 * unitScale) {
      origin.addScaledVector(axisF, Math.min(0, deltaF));
    }
  }

  return { origin, axisR, axisU, axisF, lipSpanWorld };
}

/**
 * Amendment 28 — Measures the actual upper central incisor labial front face Z (mm)
 * in `oralHandle.root` local space without touching any sculpted tooth geometry.
 */
export function measureUpperIncisorFrontZMm(handle: OralRigHandle): number {
  handle.root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(handle.root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const pt = new THREE.Vector3();
  let maxZ = -Infinity;
  for (const [key, mesh] of handle.toothMeshes.entries()) {
    if (!mesh.visible || !/^U-?[LR][12]$/.test(key)) continue;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const lb = mesh.geometry.boundingBox!;
    relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
    for (const bx of [lb.min.x, lb.max.x]) {
      for (const by of [lb.min.y, lb.max.y]) {
        for (const bz of [lb.min.z, lb.max.z]) {
          pt.set(bx, by, bz).applyMatrix4(relMat);
          if (pt.z > maxZ) maxZ = pt.z;
        }
      }
    }
  }
  return Number.isFinite(maxZ) ? maxZ : 4.3;
}

export interface RenderSpaceCheckResult {
  poseSpaceOk: boolean;
  poseEscapedCount: number;
  renderSpaceOk: boolean;
  renderEscapedCount: number;
  contained: boolean; // ONLY true when renderSpaceOk === true (Amendment 23 Rule 1)
  maxDeviationMm: number;
  rootDriftXMm: number;
  rootDriftYMm: number;
  rootDriftZMm: number;
  maxFrontLipZMm: number;
  reason: string | null;
}

/**
 * Amendment 23 Rule 1 — True RENDER-SPACE containment verification.
 * Runs AFTER the full transform chain (`ch.matrixWorld`, `headMat`, `localInHead`, per-cast mount
 * offset, `oralHandle.root.matrixWorld`, `lowerPivot.rotation.x`). Projects rendered world-space
 * tooth bounding corners and tongue vertices into the INDEPENDENT live anatomical face frame.
 * Never calls `invRoot` (which would hide a detached/floating mount).
 */
export function verifyOralRenderSpaceContainment(
  handle: OralRigHandle,
  faceBasis: AnatomicalFaceBasis,
  opts: {
    jawOpenDeg: number;
    expectedSeatZMm: number;
    expectedOffsetXMm?: number;
    expectedOffsetYMm?: number;
  }
): RenderSpaceCheckResult {
  handle.root.updateMatrixWorld(true);
  const pose = handle.getContainmentReport();
  const poseEscapedCount = pose.escapedTongueVertices + pose.escapedToothMeshes;
  const poseSpaceOk = pose.contained && poseEscapedCount === 0;

  const worldScaleVec = new THREE.Vector3();
  const rootPosW = new THREE.Vector3();
  handle.root.getWorldPosition(rootPosW);
  handle.root.getWorldScale(worldScaleVec);
  const worldScale = Math.max(1e-7, (Math.abs(worldScaleVec.x) + Math.abs(worldScaleVec.y) + Math.abs(worldScaleVec.z)) / 3);
  const mmPerWorld = 1 / worldScale;

  const toFaceMm = (worldPt: THREE.Vector3, out: THREE.Vector3) => {
    const dx = worldPt.x - faceBasis.origin.x;
    const dy = worldPt.y - faceBasis.origin.y;
    const dz = worldPt.z - faceBasis.origin.z;
    out.set(
      (dx * faceBasis.axisR.x + dy * faceBasis.axisR.y + dz * faceBasis.axisR.z) * mmPerWorld,
      (dx * faceBasis.axisU.x + dy * faceBasis.axisU.y + dz * faceBasis.axisU.z) * mmPerWorld,
      (dx * faceBasis.axisF.x + dy * faceBasis.axisF.y + dz * faceBasis.axisF.z) * mmPerWorld
    );
    return out;
  };

  const rootFaceMm = toFaceMm(rootPosW, new THREE.Vector3());
  const rootDriftXMm = Math.round(Math.abs(rootFaceMm.x - (opts.expectedOffsetXMm ?? 0)) * 100) / 100;
  const rootDriftYMm = Math.round(Math.abs(rootFaceMm.y - (opts.expectedOffsetYMm ?? 0)) * 100) / 100;
  const rootDriftZMm = Math.round(Math.abs(rootFaceMm.z - opts.expectedSeatZMm) * 100) / 100;

  const lipHalfSpanMm = (faceBasis.lipSpanWorld * 0.5) * mmPerWorld;
  const maxCheekXMm = Math.max(30, lipHalfSpanMm * 1.24 + 4.0);
  // Amendment 28 — Strict head-silhouette lip plane at BOTH closed (0°) and open (−15°) jaw:
  // nothing oral may protrude ahead of the closed lip silhouette in profile (never +2.5 mm overhang).
  const maxAllowedFrontZMm = opts.jawOpenDeg <= 1.0 ? -0.5 : 0.0;
  const maxTopYMm = 22.0;
  const minBottomYMm = -(22.0 + opts.jawOpenDeg * 1.6);

  let renderEscapedCount = 0;
  let maxDeviationMm = Math.max(rootDriftXMm, rootDriftYMm, rootDriftZMm);
  let maxFrontLipZMm = -999;
  const reasons: string[] = [];

  if (rootDriftXMm > 3.5) {
    renderEscapedCount += 1;
    reasons.push(`mount drifted ${rootDriftXMm.toFixed(1)}mm laterally`);
  }
  if (rootDriftYMm > 4.0) {
    renderEscapedCount += 1;
    reasons.push(`mount drifted ${rootDriftYMm.toFixed(1)}mm vertically`);
  }
  if (rootDriftZMm > 3.5) {
    renderEscapedCount += 1;
    reasons.push(`mount drifted ${rootDriftZMm.toFixed(1)}mm fore/aft`);
  }

  const tmpW = new THREE.Vector3();
  const tmpF = new THREE.Vector3();
  let toothOutCount = 0;

  for (const mesh of handle.toothMeshes.values()) {
    if (!mesh.visible) continue;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const lb = mesh.geometry.boundingBox!;
    const xs = [lb.min.x, lb.max.x];
    const ys = [lb.min.y, lb.max.y];
    const zs = [lb.min.z, lb.max.z];
    let meshFailed = false;
    for (const bx of xs) {
      for (const by of ys) {
        for (const bz of zs) {
          tmpW.set(bx, by, bz).applyMatrix4(mesh.matrixWorld);
          toFaceMm(tmpW, tmpF);
          if (tmpF.z > maxFrontLipZMm) maxFrontLipZMm = tmpF.z;
          const overX = Math.max(0, Math.abs(tmpF.x) - maxCheekXMm);
          const overZ = Math.max(0, tmpF.z - maxAllowedFrontZMm);
          const overY = Math.max(0, tmpF.y - maxTopYMm, minBottomYMm - tmpF.y);
          const dev = Math.max(overX, overZ, overY);
          if (dev > 0.25) {
            meshFailed = true;
            if (dev > maxDeviationMm) maxDeviationMm = dev;
          }
        }
      }
    }
    if (meshFailed) toothOutCount += 1;
  }

  if (toothOutCount > 0) {
    renderEscapedCount += toothOutCount;
    reasons.push(`${toothOutCount} tooth mesh(es) outside render-space pocket`);
  }

  // Sample actual rendered tongue vertices in world space
  let tongueOutCount = 0;
  const tAttr = handle.tongueMesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (tAttr) {
    handle.tongueMesh.updateMatrixWorld(true);
    const matW = handle.tongueMesh.matrixWorld;
    for (let i = 0; i < tAttr.count; i += 2) {
      tmpW.fromBufferAttribute(tAttr, i).applyMatrix4(matW);
      toFaceMm(tmpW, tmpF);
      if (tmpF.z > maxFrontLipZMm) maxFrontLipZMm = tmpF.z;
      const overX = Math.max(0, Math.abs(tmpF.x) - maxCheekXMm);
      const overZ = Math.max(0, tmpF.z - maxAllowedFrontZMm);
      const overY = Math.max(0, tmpF.y - maxTopYMm, minBottomYMm - tmpF.y);
      const dev = Math.max(overX, overZ, overY);
      if (dev > 0.25) {
        tongueOutCount += 1;
        if (dev > maxDeviationMm) maxDeviationMm = dev;
      }
    }
  }
  if (tongueOutCount > 0) {
    renderEscapedCount += tongueOutCount;
    reasons.push(`${tongueOutCount} tongue vertex sample(s) outside render-space pocket`);
  }

  const renderSpaceOk = renderEscapedCount === 0;
  return {
    poseSpaceOk,
    poseEscapedCount,
    renderSpaceOk,
    renderEscapedCount,
    contained: renderSpaceOk,
    maxDeviationMm: Math.round(maxDeviationMm * 100) / 100,
    rootDriftXMm,
    rootDriftYMm,
    rootDriftZMm,
    maxFrontLipZMm: Math.round((maxFrontLipZMm === -999 ? 0 : maxFrontLipZMm) * 100) / 100,
    reason: reasons.length > 0 ? reasons.join(' · ') : null,
  };
}

export interface ThreeAngleContainmentResult extends RenderSpaceCheckResult {
  angles: {
    front: AngleContainmentResult;
    profile: AngleContainmentResult;
    threeQuarter: AngleContainmentResult;
  };
  incisorBehindLipMm: number;
}

/**
 * Amendment 28 Rule 1 — Three-camera render-space containment check.
 * Samples FRONT (0°), PROFILE (+90° side on the head's own axis), and 3/4 (~37°)
 * at BOTH jaw 0° (closed) and jaw −15° (full open cap) WITHOUT mutating the live visible rig.
 * A PASS requires ALL THREE angles at BOTH jaw extremes.
 */
export function verifyOralThreeAngleContainment(
  handle: OralRigHandle,
  faceBasis: AnatomicalFaceBasis,
  opts: {
    teethConfig: TeethConfig;
    expectedSeatZMm: number;
    expectedOffsetXMm?: number;
    expectedOffsetYMm?: number;
  }
): ThreeAngleContainmentResult {
  handle.root.updateMatrixWorld(true);
  const pose = handle.getContainmentReport();
  const poseEscapedCount = pose.escapedTongueVertices + pose.escapedToothMeshes;
  const poseSpaceOk = pose.contained && poseEscapedCount === 0;

  const worldScaleVec = new THREE.Vector3();
  const rootPosW = new THREE.Vector3();
  handle.root.getWorldPosition(rootPosW);
  handle.root.getWorldScale(worldScaleVec);
  const worldScale = Math.max(
    1e-7,
    (Math.abs(worldScaleVec.x) + Math.abs(worldScaleVec.y) + Math.abs(worldScaleVec.z)) / 3
  );
  const mmPerWorld = 1 / worldScale;

  const toFaceMm = (worldPt: THREE.Vector3, out: THREE.Vector3) => {
    const dx = worldPt.x - faceBasis.origin.x;
    const dy = worldPt.y - faceBasis.origin.y;
    const dz = worldPt.z - faceBasis.origin.z;
    out.set(
      (dx * faceBasis.axisR.x + dy * faceBasis.axisR.y + dz * faceBasis.axisR.z) * mmPerWorld,
      (dx * faceBasis.axisU.x + dy * faceBasis.axisU.y + dz * faceBasis.axisU.z) * mmPerWorld,
      (dx * faceBasis.axisF.x + dy * faceBasis.axisF.y + dz * faceBasis.axisF.z) * mmPerWorld
    );
    return out;
  };

  const rootFaceMm = toFaceMm(rootPosW, new THREE.Vector3());
  const rootDriftXMm = Math.round(Math.abs(rootFaceMm.x - (opts.expectedOffsetXMm ?? 0)) * 100) / 100;
  const rootDriftYMm = Math.round(Math.abs(rootFaceMm.y - (opts.expectedOffsetYMm ?? 0)) * 100) / 100;
  const rootDriftZMm = Math.round(Math.abs(rootFaceMm.z - opts.expectedSeatZMm) * 100) / 100;

  // Measure actual upper central incisor distance behind closed lip plane (target 3–5 mm)
  let maxUpperIncisorZMm = -999;
  const tmpW = new THREE.Vector3();
  const tmpF = new THREE.Vector3();
  for (const [key, mesh] of handle.toothMeshes.entries()) {
    if (!mesh.visible || !/^U-?[LR][12]$/.test(key)) continue;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const lb = mesh.geometry.boundingBox!;
    for (const bx of [lb.min.x, lb.max.x]) {
      for (const by of [lb.min.y, lb.max.y]) {
        for (const bz of [lb.min.z, lb.max.z]) {
          tmpW.set(bx, by, bz).applyMatrix4(mesh.matrixWorld);
          toFaceMm(tmpW, tmpF);
          if (tmpF.z > maxUpperIncisorZMm) maxUpperIncisorZMm = tmpF.z;
        }
      }
    }
  }
  const incisorBehindLipMm =
    maxUpperIncisorZMm === -999 ? 0 : Math.round(-maxUpperIncisorZMm * 100) / 100;

  // Temporarily sample jaw 0° and jaw 15° around TMJ pivot using analytical matrices (zero mesh rebuild).
  const lowerPivot = handle.root.getObjectByName('tmj-jaw-pivot') as THREE.Group | null;
  const savedPivotRotX = lowerPivot ? lowerPivot.rotation.x : 0;
  const pocketBounds = getMouthPocketBounds(opts.teethConfig);
  const lipHalfSpanMm = faceBasis.lipSpanWorld * 0.5 * mmPerWorld;
  const maxCheekXMm = Math.max(30, lipHalfSpanMm * 1.24 + 4.0);

  const sampleJawPoints = (jawDeg: number) => {
    if (lowerPivot) {
      lowerPivot.rotation.x = degToRad(jawDeg);
      handle.root.updateMatrixWorld(true);
    }
    const maxAllowedFrontZMm = jawDeg <= 0.5 ? -0.5 : 0.0;
    const maxTopYMm = 22.0;
    const minBottomYMm = -(22.0 + jawDeg * 1.6);

    let frontEsc = 0;
    let profileEsc = 0;
    let tqEsc = 0;
    let maxDev = 0;
    let maxFrontZ = -999;
    const fReasons: string[] = [];
    const pReasons: string[] = [];
    const tqReasons: string[] = [];

    const checkPoint = (ptF: THREE.Vector3) => {
      if (ptF.z > maxFrontZ) maxFrontZ = ptF.z;
      const overX = Math.max(0, Math.abs(ptF.x) - maxCheekXMm);
      const overZ = Math.max(0, ptF.z - maxAllowedFrontZMm);
      const overY = Math.max(0, ptF.y - maxTopYMm, minBottomYMm - ptF.y);
      // 3/4 view combines lateral & forward silhouette projection (sin(37°)=0.60, cos(37°)=0.80)
      const projTQ = ptF.z * 0.8 + Math.abs(ptF.x) * 0.6;
      const maxTQ = maxAllowedFrontZMm * 0.8 + maxCheekXMm * 0.6;
      const overTQ = Math.max(0, projTQ - maxTQ);
      const dev = Math.max(overX, overZ, overY, overTQ);
      if (dev > maxDev) maxDev = dev;
      return {
        frontFail: overX > 0.25 || overY > 0.25,
        profileFail: overZ > 0.25 || overY > 0.25,
        tqFail: overTQ > 0.25 || overZ > 0.25 || overY > 0.25,
      };
    };

    // Check every visible tooth bounding box corner
    let toothProfileOut = 0;
    let toothFrontOut = 0;
    let toothTqOut = 0;
    for (const mesh of handle.toothMeshes.values()) {
      if (!mesh.visible) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const lb = mesh.geometry.boundingBox!;
      let fF = false;
      let pF = false;
      let tF = false;
      for (const bx of [lb.min.x, lb.max.x]) {
        for (const by of [lb.min.y, lb.max.y]) {
          for (const bz of [lb.min.z, lb.max.z]) {
            tmpW.set(bx, by, bz).applyMatrix4(mesh.matrixWorld);
            toFaceMm(tmpW, tmpF);
            const r = checkPoint(tmpF);
            if (r.frontFail) fF = true;
            if (r.profileFail) pF = true;
            if (r.tqFail) tF = true;
          }
        }
      }
      if (fF) toothFrontOut += 1;
      if (pF) toothProfileOut += 1;
      if (tF) toothTqOut += 1;
    }

    // Check pocket front rim inside head silhouette (catches wireframe hanging forward in profile!)
    const rimCorners: [number, number, number][] = [
      [-pocketBounds.halfW * 0.72, pocketBounds.ceilingFrontY * 0.35, pocketBounds.frontRimZ],
      [pocketBounds.halfW * 0.72, pocketBounds.ceilingFrontY * 0.35, pocketBounds.frontRimZ],
      [0, pocketBounds.floorFrontRimY * 0.55, pocketBounds.frontRimZ],
    ];
    let rimProfileOut = 0;
    for (const [rx, ry, rz] of rimCorners) {
      tmpW.set(rx, ry, rz).applyMatrix4(handle.root.matrixWorld);
      toFaceMm(tmpW, tmpF);
      // Pocket rim is an inner-lip housing — allow up to +0.5 mm inside lip vermilion thickness
      if (tmpF.z > maxAllowedFrontZMm + 0.5) {
        rimProfileOut += 1;
        const dev = tmpF.z - (maxAllowedFrontZMm + 0.5);
        if (dev > maxDev) maxDev = dev;
        if (tmpF.z > maxFrontZ) maxFrontZ = tmpF.z;
      }
    }

    // Check sampled rendered tongue vertices
    let tongueFrontOut = 0;
    let tongueProfileOut = 0;
    let tongueTqOut = 0;
    const tAttr = handle.tongueMesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (tAttr) {
      const matW = handle.tongueMesh.matrixWorld;
      for (let i = 0; i < tAttr.count; i += 4) {
        tmpW.fromBufferAttribute(tAttr, i).applyMatrix4(matW);
        toFaceMm(tmpW, tmpF);
        const r = checkPoint(tmpF);
        if (r.frontFail) tongueFrontOut += 1;
        if (r.profileFail) tongueProfileOut += 1;
        if (r.tqFail) tongueTqOut += 1;
      }
    }

    frontEsc = toothFrontOut + tongueFrontOut + (rootDriftXMm > 3.5 || rootDriftYMm > 4.0 ? 1 : 0);
    profileEsc = toothProfileOut + tongueProfileOut + rimProfileOut + (rootDriftZMm > 3.5 || rootDriftYMm > 4.0 ? 1 : 0);
    tqEsc = toothTqOut + tongueTqOut + (rootDriftXMm > 3.5 || rootDriftZMm > 3.5 ? 1 : 0);

    if (toothFrontOut > 0) fReasons.push(`${toothFrontOut} tooth outside cheek/vert`);
    if (tongueFrontOut > 0) fReasons.push(`${tongueFrontOut} tongue pts out`);
    if (rootDriftXMm > 3.5) fReasons.push(`drift X ${rootDriftXMm.toFixed(1)}mm`);
    if (toothProfileOut > 0) pReasons.push(`${toothProfileOut} tooth past lip plane`);
    if (rimProfileOut > 0) pReasons.push(`pocket rim +${(maxFrontZ).toFixed(1)}mm ahead of lip`);
    if (tongueProfileOut > 0) pReasons.push(`${tongueProfileOut} tongue pts past lip`);
    if (rootDriftZMm > 3.5) pReasons.push(`drift Z ${rootDriftZMm.toFixed(1)}mm`);
    if (toothTqOut > 0) tqReasons.push(`${toothTqOut} tooth outside 3/4 silhouette`);
    if (tongueTqOut > 0) tqReasons.push(`${tongueTqOut} tongue pts out in 3/4`);

    return {
      frontEsc,
      profileEsc,
      tqEsc,
      maxFrontZ: maxFrontZ === -999 ? 0 : maxFrontZ,
      maxDev,
      fReason: fReasons[0] ?? null,
      pReason: pReasons[0] ?? null,
      tqReason: tqReasons[0] ?? null,
    };
  };

  const s0 = sampleJawPoints(0);
  const sCap = sampleJawPoints(15);

  if (lowerPivot) {
    lowerPivot.rotation.x = savedPivotRotX;
    handle.root.updateMatrixWorld(true);
  }

  const frontRes: AngleContainmentResult = {
    angle: 'front',
    label: 'FRONT',
    ok: s0.frontEsc === 0 && sCap.frontEsc === 0,
    jaw0Ok: s0.frontEsc === 0,
    jawCapOk: sCap.frontEsc === 0,
    escapedCount: s0.frontEsc + sCap.frontEsc,
    maxFrontZMm: Math.round(Math.max(s0.maxFrontZ, sCap.maxFrontZ) * 100) / 100,
    maxDeviationMm: Math.round(Math.max(s0.maxDev, sCap.maxDev) * 100) / 100,
    reason: sCap.fReason ?? s0.fReason ?? null,
  };
  const profileRes: AngleContainmentResult = {
    angle: 'profile',
    label: 'PROFILE',
    ok: s0.profileEsc === 0 && sCap.profileEsc === 0,
    jaw0Ok: s0.profileEsc === 0,
    jawCapOk: sCap.profileEsc === 0,
    escapedCount: s0.profileEsc + sCap.profileEsc,
    maxFrontZMm: Math.round(Math.max(s0.maxFrontZ, sCap.maxFrontZ) * 100) / 100,
    maxDeviationMm: Math.round(Math.max(s0.maxDev, sCap.maxDev) * 100) / 100,
    reason: sCap.pReason ?? s0.pReason ?? null,
  };
  const tqRes: AngleContainmentResult = {
    angle: 'threeQuarter',
    label: '3/4',
    ok: s0.tqEsc === 0 && sCap.tqEsc === 0,
    jaw0Ok: s0.tqEsc === 0,
    jawCapOk: sCap.tqEsc === 0,
    escapedCount: s0.tqEsc + sCap.tqEsc,
    maxFrontZMm: Math.round(Math.max(s0.maxFrontZ, sCap.maxFrontZ) * 100) / 100,
    maxDeviationMm: Math.round(Math.max(s0.maxDev, sCap.maxDev) * 100) / 100,
    reason: sCap.tqReason ?? s0.tqReason ?? null,
  };

  const renderSpaceOk = frontRes.ok && profileRes.ok && tqRes.ok;
  const failingAngles: string[] = [];
  if (!frontRes.ok) failingAngles.push(`FRONT (${frontRes.reason ?? 'out'})`);
  if (!profileRes.ok) failingAngles.push(`PROFILE (${profileRes.reason ?? 'out'})`);
  if (!tqRes.ok) failingAngles.push(`3/4 (${tqRes.reason ?? 'out'})`);

  return {
    poseSpaceOk,
    poseEscapedCount,
    renderSpaceOk,
    renderEscapedCount: frontRes.escapedCount + profileRes.escapedCount + tqRes.escapedCount,
    contained: renderSpaceOk,
    maxDeviationMm: Math.round(Math.max(rootDriftXMm, rootDriftYMm, rootDriftZMm, s0.maxDev, sCap.maxDev) * 100) / 100,
    rootDriftXMm,
    rootDriftYMm,
    rootDriftZMm,
    maxFrontLipZMm: Math.round(Math.max(s0.maxFrontZ, sCap.maxFrontZ) * 100) / 100,
    incisorBehindLipMm,
    reason: failingAngles.length > 0 ? failingAngles.join(' · ') : null,
    angles: {
      front: frontRes,
      profile: profileRes,
      threeQuarter: tqRes,
    },
  };
}


