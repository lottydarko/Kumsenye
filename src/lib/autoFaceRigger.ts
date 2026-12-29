import * as THREE from 'three';
import type { LoadedModelInfo } from './studioSceneHelpers';

export type CanonicalFaceMorphName =
  | 'jawOpen'
  | 'mouthSmile'
  | 'mouthFrown'
  | 'browRaise'
  | 'browFurrow'
  | 'eyeBlink'
  | 'eyeSquint'
  | 'cheekPuff';

export const CANONICAL_FACE_MORPHS: CanonicalFaceMorphName[] = [
  'jawOpen',
  'mouthSmile',
  'mouthFrown',
  'browRaise',
  'browFurrow',
  'eyeBlink',
  'eyeSquint',
  'cheekPuff',
];

const EXISTING_MORPH_MATCHERS: Record<CanonicalFaceMorphName, RegExp[]> = {
  jawOpen: [/jawopen/i, /mouthopen/i, /^jaw$/i, /viseme_aa/i, /open_mouth/i],
  mouthSmile: [/mouthsmile/i, /^smile/i, /happy/i],
  mouthFrown: [/mouthfrown/i, /^frown/i, /sad/i, /mouthdepress/i],
  browRaise: [/browinnerup/i, /browouterup/i, /browup/i, /browraise/i, /surprise/i],
  browFurrow: [/browdown/i, /furrow/i, /angry/i, /browlower/i],
  eyeBlink: [/eyeblink/i, /^blink/i, /eyeclose/i, /eyesclosed/i],
  eyeSquint: [/eyesquint/i, /cheeksquint/i, /squint/i],
  cheekPuff: [/cheekpuff/i, /puff/i],
};

export interface DetectedHeadRegion {
  isHeadOnly: boolean;
  faceForwardSign: 1 | -1; // +1 = +Z front, -1 = -Z front
  neckY: number;
  headMinY: number;
  headMaxY: number;
  headHeight: number;
  headWidth: number;
  headDepth: number;
  centerX: number;
  centerZ: number;
  surfaceFrontZ: number;
  noseY: number;
  jawPivot: THREE.Vector3;
  mouthCenter: THREE.Vector3;
  mouthHalfW: number;
  eyeY: number;
  eyeOffsetX: number;
  browY: number;
  cheekY: number;
  cheekOffsetX: number;
  headRadius: number;
  headVertexCount: number;
}

export interface AutoFaceRigReport {
  didAutoRig: boolean;
  addedBones: string[];
  addedMorphs: CanonicalFaceMorphName[];
  existingMorphsKept: string[];
  headVerticesAffected: number;
  skinnedVerticesWeighted: number;
  faceForwardSign: 1 | -1;
  headBoundsY: [number, number];
  maxMorphDeltaM: number;
  summary: string;
}

interface TaggedVertex {
  mesh: THREE.Mesh;
  index: number;
  wx: number;
  wy: number;
  wz: number;
  armWeight: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gaussian(dist: number, sigma: number): number {
  const r = dist / Math.max(1e-6, sigma);
  return Math.exp(-r * r);
}

function gaussianEllipsoid(
  dx: number,
  dy: number,
  dz: number,
  sx: number,
  sy: number,
  sz: number
): number {
  const nx = dx / Math.max(1e-6, sx);
  const ny = dy / Math.max(1e-6, sy);
  const nz = dz / Math.max(1e-6, sz);
  return Math.exp(-(nx * nx + ny * ny + nz * nz));
}

function isArmOrLegBoneName(name: string): boolean {
  return /(upperarm|lowerarm|forearm|hand|thumb|index|middle|ring|pinky|little|finger|upperleg|lowerleg|thigh|calf|shin|knee|foot|toe|ankle)/i.test(
    name
  );
}

function isHeadBoneName(name: string): boolean {
  return /(^|[_:.])head($|[_:.]|_0?1)/i.test(name);
}

function isNeckBoneName(name: string): boolean {
  return /(^|[_:.])neck($|[_:.]|_0?1)/i.test(name);
}

function isJawBoneName(name: string): boolean {
  return /jaw/i.test(name);
}

function isEyeBoneName(name: string, side: 'l' | 'r'): boolean {
  if (side === 'l') return /eye.*([_.]?l$|left)|left.*eye/i.test(name);
  return /eye.*([_.]?r$|right)|right.*eye/i.test(name);
}

function computeArmLegWeight(sm: THREE.SkinnedMesh, vertIdx: number): number {
  const si = sm.geometry.getAttribute('skinIndex');
  const sw = sm.geometry.getAttribute('skinWeight');
  const skelBones = sm.skeleton?.bones;
  if (!si || !sw || !skelBones) return 0;
  let total = 0;
  const idxArr = [si.getX(vertIdx), si.getY(vertIdx), si.getZ(vertIdx), si.getW(vertIdx)];
  const wArr = [sw.getX(vertIdx), sw.getY(vertIdx), sw.getZ(vertIdx), sw.getW(vertIdx)];
  for (let k = 0; k < 4; k += 1) {
    const w = wArr[k];
    if (w <= 0.001) continue;
    const bone = skelBones[idxArr[k]];
    if (bone && isArmOrLegBoneName(bone.name)) {
      total += w;
    }
  }
  return total;
}

function getAllMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry?.getAttribute('position')) {
        meshes.push(m);
      }
    }
  });
  return meshes;
}

function getExistingMorphMaxDelta(mesh: THREE.Mesh, morphIndex: number): number {
  const posAttr = mesh.geometry.getAttribute('position');
  const morphList = mesh.geometry.morphAttributes.position;
  if (!posAttr || !morphList || !morphList[morphIndex]) return 0;
  const target = morphList[morphIndex];
  const isRel = Boolean(mesh.geometry.morphTargetsRelative);
  const step = Math.max(1, Math.floor(posAttr.count / 1200));
  let maxD = 0;
  for (let i = 0; i < posAttr.count; i += step) {
    const dx = isRel ? target.getX(i) : target.getX(i) - posAttr.getX(i);
    const dy = isRel ? target.getY(i) : target.getY(i) - posAttr.getY(i);
    const dz = isRel ? target.getZ(i) : target.getZ(i) - posAttr.getZ(i);
    const d = Math.hypot(dx, dy, dz);
    if (Number.isFinite(d) && d > maxD) maxD = d;
  }
  return maxD;
}

/**
 * Detects the head & facial landmark region in world space for any uploaded character or head mesh.
 * Handles rigged humanoids (with or without Head/Neck bones), unrigged meshes, long-haired characters,
 * and head-only busts.
 */
export function detectHeadRegion(
  root: THREE.Object3D,
  meshes: THREE.Mesh[],
  bones: THREE.Bone[]
): DetectedHeadRegion | null {
  root.updateMatrixWorld(true);
  const fullBox = new THREE.Box3().setFromObject(root);
  if (fullBox.isEmpty()) return null;

  const fullSize = fullBox.getSize(new THREE.Vector3());
  const fullCenter = fullBox.getCenter(new THREE.Vector3());
  const H = fullSize.y;
  if (!Number.isFinite(H) || H <= 1e-4) return null;

  const isHeadOnly = H / Math.max(1e-4, Math.max(fullSize.x, fullSize.z)) < 1.32 && bones.length <= 6;

  // Gather upper-region vertices in world space (avoid scanning lower body when full body)
  const sampleCutoffY = isHeadOnly ? fullBox.min.y : fullBox.min.y + 0.66 * H;
  const upperVerts: TaggedVertex[] = [];
  const tmpV = new THREE.Vector3();

  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute('position');
    const isSkinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh);
    const sm = mesh as THREE.SkinnedMesh;
    const stride = pos.count > 45000 ? 3 : pos.count > 22000 ? 2 : 1;
    for (let i = 0; i < pos.count; i += stride) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      if (tmpV.y < sampleCutoffY) continue;
      const armWeight = isSkinned ? computeArmLegWeight(sm, i) : 0;
      upperVerts.push({
        mesh,
        index: i,
        wx: tmpV.x,
        wy: tmpV.y,
        wz: tmpV.z,
        armWeight,
      });
    }
  }

  if (upperVerts.length < 16) return null;

  // Determine neckY
  let neckY = isHeadOnly ? fullBox.min.y + 0.08 * H : fullBox.min.y + 0.80 * H;
  const existingHeadBone = bones.find((b) => isHeadBoneName(b.name));
  const existingNeckBone = bones.find((b) => isNeckBoneName(b.name));
  const existingChestBone = bones.find((b) => /chest|spine[_.]?0?3|spine2/i.test(b.name));

  if (existingHeadBone) {
    const hp = new THREE.Vector3();
    existingHeadBone.getWorldPosition(hp);
    if (hp.y > fullBox.min.y + 0.55 * H && hp.y < fullBox.max.y - 0.04 * H) {
      neckY = hp.y - 0.03 * H;
    }
  } else if (existingNeckBone) {
    const np = new THREE.Vector3();
    existingNeckBone.getWorldPosition(np);
    if (np.y > fullBox.min.y + 0.62 * H && np.y < fullBox.max.y - 0.06 * H) {
      neckY = np.y;
    }
  } else if (!isHeadOnly) {
    let chestFloor = fullBox.min.y + 0.72 * H;
    if (existingChestBone) {
      const cp = new THREE.Vector3();
      existingChestBone.getWorldPosition(cp);
      if (cp.y > fullBox.min.y + 0.55 * H && cp.y < fullBox.min.y + 0.82 * H) {
        chestFloor = Math.max(chestFloor, cp.y + 0.08 * H);
      }
    }

    // Search silhouette neck constriction in [chestFloor, 0.855 * H]
    const searchMin = Math.max(chestFloor, fullBox.min.y + 0.77 * H);
    const searchMax = fullBox.min.y + 0.855 * H;
    const bands = 20;
    let bestWidth = Infinity;
    let bestNeckY = neckY;
    for (let b = 0; b < bands; b += 1) {
      const y0 = searchMin + (b / bands) * (searchMax - searchMin);
      const y1 = y0 + (searchMax - searchMin) / bands;
      let xmin = Infinity;
      let xmax = -Infinity;
      let cnt = 0;
      for (const v of upperVerts) {
        if (v.wy < y0 || v.wy >= y1) continue;
        if (v.armWeight > 0.35) continue;
        if (Math.abs(v.wx - fullCenter.x) > 0.22 * H) continue;
        if (v.wx < xmin) xmin = v.wx;
        if (v.wx > xmax) xmax = v.wx;
        cnt += 1;
      }
      if (cnt < 8) continue;
      const w = xmax - xmin;
      if (w < bestWidth && w > 0.04 * H) {
        bestWidth = w;
        bestNeckY = (y0 + y1) * 0.5;
      }
    }
    // If hair/collar obscures the neck (wide band > 0.18H), clamp cleanly at 0.805H
    if (bestWidth < 0.18 * H && Number.isFinite(bestWidth)) {
      neckY = Math.max(fullBox.min.y + 0.78 * H, bestNeckY);
    } else {
      neckY = fullBox.min.y + 0.805 * H;
    }
  }

  // Filter head vertices (non-arm, above neckY, reasonably centered)
  const headVerts = upperVerts.filter(
    (v) =>
      v.wy >= neckY &&
      v.armWeight < 0.38 &&
      (isHeadOnly || Math.abs(v.wx - fullCenter.x) < 0.24 * H)
  );
  if (headVerts.length < 16) return null;

  let hxMin = Infinity;
  let hxMax = -Infinity;
  let hyMin = Infinity;
  let hyMax = -Infinity;
  let hzMin = Infinity;
  let hzMax = -Infinity;
  let sumX = 0;
  let sumZ = 0;

  for (const v of headVerts) {
    if (v.wx < hxMin) hxMin = v.wx;
    if (v.wx > hxMax) hxMax = v.wx;
    if (v.wy < hyMin) hyMin = v.wy;
    if (v.wy > hyMax) hyMax = v.wy;
    if (v.wz < hzMin) hzMin = v.wz;
    if (v.wz > hzMax) hzMax = v.wz;
    sumX += v.wx;
    sumZ += v.wz;
  }

  const headWidth = Math.max(0.05 * H, hxMax - hxMin);
  const headHeight = Math.max(0.08 * H, hyMax - hyMin);
  const headDepth = Math.max(0.05 * H, hzMax - hzMin);
  const centerX = isHeadOnly ? (hxMin + hxMax) * 0.5 : sumX / headVerts.length;
  const centerZ = (hzMin + hzMax) * 0.5;
  const headRadius = Math.max(headWidth, headDepth, headHeight) * 0.5;

  // Detect forward face direction (+Z vs -Z).
  // For full-body characters, foot/toe protrusion is immune to long hair, ponytails, hoods, and backpacks.
  let faceForwardSign: 1 | -1 = 1;
  let footDecided = false;
  if (!isHeadOnly) {
    let footMinZ = Infinity;
    let footMaxZ = -Infinity;
    let footCenterSumZ = 0;
    let footCnt = 0;
    const footTopY = fullBox.min.y + 0.09 * H;
    const ankleMidY = fullBox.min.y + 0.14 * H;
    let ankleSumZ = 0;
    let ankleCnt = 0;
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute('position');
      const stride = pos.count > 40000 ? 3 : 1;
      for (let i = 0; i < pos.count; i += stride) {
        tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
        if (tmpV.y <= footTopY) {
          if (tmpV.z < footMinZ) footMinZ = tmpV.z;
          if (tmpV.z > footMaxZ) footMaxZ = tmpV.z;
          footCenterSumZ += tmpV.z;
          footCnt += 1;
        } else if (tmpV.y <= ankleMidY) {
          ankleSumZ += tmpV.z;
          ankleCnt += 1;
        }
      }
    }
    if (footCnt >= 10 && Number.isFinite(footMinZ) && Number.isFinite(footMaxZ)) {
      const refZ = ankleCnt >= 6 ? ankleSumZ / ankleCnt : footCenterSumZ / footCnt;
      const toePlus = footMaxZ - refZ;
      const toeMinus = refZ - footMinZ;
      if (Math.abs(toePlus - toeMinus) > 0.008 * H) {
        faceForwardSign = toePlus >= toeMinus ? 1 : -1;
        footDecided = true;
      }
    }
  }

  // Compute nose-band protrusion on the centerline (always used for noseY, and for head-only facing sign)
  const bandLow = hyMin + headHeight * 0.18;
  const bandHigh = hyMin + headHeight * 0.68;
  const midStripHalfX = Math.max(0.02 * H, headWidth * 0.16);
  let maxPlusZ = -Infinity;
  let maxMinusZ = Infinity;
  let nosePlusY = hyMin + headHeight * 0.36;
  let noseMinusY = hyMin + headHeight * 0.36;
  for (const v of headVerts) {
    if (v.wy < bandLow || v.wy > bandHigh) continue;
    if (Math.abs(v.wx - centerX) > midStripHalfX) continue;
    if (v.wz > maxPlusZ) {
      maxPlusZ = v.wz;
      nosePlusY = v.wy;
    }
    if (v.wz < maxMinusZ) {
      maxMinusZ = v.wz;
      noseMinusY = v.wy;
    }
  }
  if (!footDecided) {
    const plusExtent = Number.isFinite(maxPlusZ) ? maxPlusZ - centerZ : 0;
    const minusExtent = Number.isFinite(maxMinusZ) ? centerZ - maxMinusZ : 0;
    faceForwardSign = plusExtent + 0.004 * H >= minusExtent ? 1 : -1;
  }
  const surfaceFrontZ = faceForwardSign === 1 ? (Number.isFinite(maxPlusZ) ? maxPlusZ : hzMax) : (Number.isFinite(maxMinusZ) ? maxMinusZ : hzMin);

  // Clamp detected nose Y safely inside [0.24..0.58] of head height so hats/beards never skew landmarks
  const rawNoseY = faceForwardSign === 1 ? nosePlusY : noseMinusY;
  const noseY = THREE.MathUtils.clamp(
    rawNoseY,
    hyMin + headHeight * 0.24,
    hyMin + headHeight * 0.58
  );

  // Estimate facial landmarks relative to nose & head bounds
  const mouthY = Math.max(hyMin + headHeight * 0.10, noseY - headHeight * 0.13);
  const eyeY = Math.min(hyMax - headHeight * 0.24, noseY + headHeight * 0.15);
  const browY = Math.min(hyMax - headHeight * 0.12, eyeY + headHeight * 0.115);
  const cheekY = mouthY * 0.45 + eyeY * 0.55;

  const mouthHalfW = Math.min(headWidth * 0.26, headHeight * 0.22);
  const eyeOffsetX = Math.min(headWidth * 0.23, headHeight * 0.19);
  const cheekOffsetX = Math.min(headWidth * 0.34, headHeight * 0.29);

  // Compute front surface Z at mouth height
  let mouthFrontZ = surfaceFrontZ;
  let mouthZBest = -Infinity;
  for (const v of headVerts) {
    if (Math.abs(v.wy - mouthY) > headHeight * 0.08) continue;
    if (Math.abs(v.wx - centerX) > mouthHalfW * 0.9) continue;
    const fz = v.wz * faceForwardSign;
    if (fz > mouthZBest) {
      mouthZBest = fz;
      mouthFrontZ = v.wz;
    }
  }

  const jawPivot = new THREE.Vector3(
    centerX,
    Math.min(hyMax - headHeight * 0.35, mouthY + headHeight * 0.22),
    centerZ - faceForwardSign * headDepth * 0.12
  );
  const mouthCenter = new THREE.Vector3(centerX, mouthY, mouthFrontZ);

  return {
    isHeadOnly,
    faceForwardSign,
    neckY,
    headMinY: hyMin,
    headMaxY: hyMax,
    headHeight,
    headWidth,
    headDepth,
    centerX,
    centerZ,
    surfaceFrontZ,
    noseY,
    jawPivot,
    mouthCenter,
    mouthHalfW,
    eyeY,
    eyeOffsetX,
    browY,
    cheekY,
    cheekOffsetX,
    headRadius,
    headVertexCount: headVerts.length,
  };
}

function addBoneAtWorldPos(
  name: string,
  parent: THREE.Object3D,
  worldPos: THREE.Vector3
): THREE.Bone {
  parent.updateMatrixWorld(true);
  const bone = new THREE.Bone();
  bone.name = name;
  const localPos = worldPos.clone();
  parent.worldToLocal(localPos);
  bone.position.copy(localPos);
  bone.quaternion.identity();
  bone.scale.set(1, 1, 1);
  parent.add(bone);
  bone.updateMatrixWorld(true);
  return bone;
}

interface MeshMouthSeam {
  upperSeam: Set<number>;
  lowerSeam: Set<number>;
  upperOnly: Set<number>;
  lowerOnly: Set<number>;
  originalVertCount: number;
}

/**
 * Splits a closed welded front-face mesh strictly along the horizontal mouth seam
 * so `jawOpen = 0` is 100% watertight/invisible and `jawOpen > 0` parts a real 3D
 * opening between upper lip/mustache and lower lip/chin.
 */
function slitMeshMouthSeams(
  meshes: THREE.Mesh[],
  region: DetectedHeadRegion
): Map<string, MeshMouthSeam> {
  const seamMap = new Map<string, MeshMouthSeam>();
  const f = region.faceForwardSign;
  const hH = region.headHeight;
  const hD = region.headDepth;
  const cx = region.centerX;
  const cz = region.centerZ;
  const mouthY = region.mouthCenter.y;
  const slitHalfW = region.mouthHalfW * 1.02;

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();

  for (const mesh of meshes) {
    if (mesh.userData.mouthSlitApplied) continue;
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    const idxAttr = geom.getIndex();
    if (!pos || !idxAttr || pos.count === 0) continue;

    mesh.updateMatrixWorld(true);

    // Cache world-space coordinates for fast classification
    const wxArr = new Float32Array(pos.count);
    const wyArr = new Float32Array(pos.count);
    const fzArr = new Float32Array(pos.count);
    let overlapsMouth = false;
    for (let i = 0; i < pos.count; i += 1) {
      va.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      wxArr[i] = va.x;
      wyArr[i] = va.y;
      const fz = (va.z - cz) * f;
      fzArr[i] = fz;
      if (
        !overlapsMouth &&
        Math.abs(va.y - mouthY) < hH * 0.14 &&
        Math.abs(va.x - cx) < slitHalfW &&
        fz > hD * 0.08
      ) {
        overlapsMouth = true;
      }
    }
    if (!overlapsMouth) continue;

    const triCount = Math.floor(idxAttr.count / 3);
    const triIsLower = new Uint8Array(triCount);
    const triInFrontBand = new Uint8Array(triCount);
    const hasUpperTri = new Uint8Array(pos.count);
    const hasLowerTri = new Uint8Array(pos.count);

    for (let t = 0; t < triCount; t += 1) {
      const a = idxAttr.getX(t * 3);
      const b = idxAttr.getX(t * 3 + 1);
      const c = idxAttr.getX(t * 3 + 2);
      const avgX = (wxArr[a] + wxArr[b] + wxArr[c]) / 3;
      const avgY = (wyArr[a] + wyArr[b] + wyArr[c]) / 3;
      const avgFz = (fzArr[a] + fzArr[b] + fzArr[c]) / 3;

      // Classify front-face triangles near the mouth band by centroid Y
      if (
        avgFz > hD * 0.06 &&
        Math.abs(avgX - cx) < slitHalfW * 1.35 &&
        avgY >= region.headMinY - hH * 0.06 &&
        avgY <= mouthY + hH * 0.25
      ) {
        triInFrontBand[t] = 1;
        if (avgY < mouthY) {
          triIsLower[t] = 1;
          hasLowerTri[a] = 1;
          hasLowerTri[b] = 1;
          hasLowerTri[c] = 1;
        } else {
          hasUpperTri[a] = 1;
          hasUpperTri[b] = 1;
          hasUpperTri[c] = 1;
        }
      }
    }

    // Clone vertices strictly inside the mouth slit shared by both UPPER and LOWER triangles
    const origToClone = new Map<number, number>();
    const upperSeam = new Set<number>();
    const lowerSeam = new Set<number>();
    const upperOnly = new Set<number>();
    const lowerOnly = new Set<number>();

    for (let i = 0; i < pos.count; i += 1) {
      if (hasUpperTri[i] && hasLowerTri[i]) {
        if (Math.abs(wxArr[i] - cx) <= slitHalfW && fzArr[i] > hD * 0.06) {
          const cloneIdx = pos.count + origToClone.size;
          origToClone.set(i, cloneIdx);
          upperSeam.add(i);
          lowerSeam.add(cloneIdx);
        } else {
          upperOnly.add(i);
        }
      } else if (hasUpperTri[i]) {
        upperOnly.add(i);
      } else if (hasLowerTri[i]) {
        lowerOnly.add(i);
      }
    }

    if (origToClone.size < 2) {
      continue;
    }

    const oldCount = pos.count;
    const newCount = oldCount + origToClone.size;
    const clonesOrdered: Array<[number, number]> = Array.from(origToClone.entries()).sort(
      (a, b) => a[1] - b[1]
    );

    // Clone EVERY buffer attribute cleanly (preserving typed array constructors)
    for (const [attrName, rawAttr] of Object.entries(geom.attributes)) {
      if (!rawAttr) continue;
      const itemSize = rawAttr.itemSize;
      const srcArr =
        'array' in rawAttr && !(rawAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute
          ? (rawAttr as THREE.BufferAttribute).array
          : null;
      const TypedCtor =
        srcArr && srcArr.constructor
          ? (srcArr.constructor as new (len: number) => THREE.TypedArray)
          : Float32Array;
      const nextArr = new TypedCtor(newCount * itemSize);
      for (let i = 0; i < oldCount; i += 1) {
        for (let k = 0; k < itemSize; k += 1) {
          nextArr[i * itemSize + k] =
            k === 0
              ? rawAttr.getX(i)
              : k === 1
                ? rawAttr.getY(i)
                : k === 2
                  ? rawAttr.getZ(i)
                  : rawAttr.getW(i);
        }
      }
      for (const [origIdx, cloneIdx] of clonesOrdered) {
        for (let k = 0; k < itemSize; k += 1) {
          nextArr[cloneIdx * itemSize + k] = nextArr[origIdx * itemSize + k];
        }
      }
      const nextAttr = new THREE.BufferAttribute(nextArr, itemSize, rawAttr.normalized);
      geom.setAttribute(attrName, nextAttr);
    }

    // Clone any existing morph attributes so native morphs keep matching vertex count
    if (geom.morphAttributes.position) {
      geom.morphAttributes.position = geom.morphAttributes.position.map((mAttr) => {
        const nextArr = new Float32Array(newCount * 3);
        for (let i = 0; i < oldCount; i += 1) {
          nextArr[i * 3] = mAttr.getX(i);
          nextArr[i * 3 + 1] = mAttr.getY(i);
          nextArr[i * 3 + 2] = mAttr.getZ(i);
        }
        for (const [origIdx, cloneIdx] of clonesOrdered) {
          nextArr[cloneIdx * 3] = mAttr.getX(origIdx);
          nextArr[cloneIdx * 3 + 1] = mAttr.getY(origIdx);
          nextArr[cloneIdx * 3 + 2] = mAttr.getZ(origIdx);
        }
        const out = new THREE.Float32BufferAttribute(nextArr, 3);
        out.name = mAttr.name;
        return out;
      });
    }

    // Rewire LOWER triangles along the mouth seam to use cloned lower-lip vertices
    const nextIdxArr =
      newCount > 65535 ? new Uint32Array(idxAttr.count) : new Uint16Array(idxAttr.count);
    for (let t = 0; t < triCount; t += 1) {
      let a = idxAttr.getX(t * 3);
      let b = idxAttr.getX(t * 3 + 1);
      let c = idxAttr.getX(t * 3 + 2);
      if (triInFrontBand[t] && triIsLower[t]) {
        a = origToClone.get(a) ?? a;
        b = origToClone.get(b) ?? b;
        c = origToClone.get(c) ?? c;
      }
      nextIdxArr[t * 3] = a;
      nextIdxArr[t * 3 + 1] = b;
      nextIdxArr[t * 3 + 2] = c;
    }
    geom.setIndex(new THREE.BufferAttribute(nextIdxArr, 1));
    mesh.userData.mouthSlitApplied = true;

    // Also include void unused vars cleanly
    vb.set(0, 0, 0);
    vc.set(0, 0, 0);

    seamMap.set(mesh.uuid, {
      upperSeam,
      lowerSeam,
      upperOnly,
      lowerOnly,
      originalVertCount: oldCount,
    });
  }

  return seamMap;
}

/**
 * Attaches a recessed 3D oral cavity (dark throat lining, upper teeth, lower teeth, clay tongue)
 * strictly inside the head bone behind the mouth seam so opening the jaw reveals an authentic
 * mouth interior rather than stretched skin or empty background.
 */
function attachProceduralOralCavity(headBone: THREE.Bone, region: DetectedHeadRegion): void {
  if (headBone.getObjectByName('ProceduralOralCavity')) return;

  headBone.updateMatrixWorld(true);
  const f = region.faceForwardSign;
  const hH = region.headHeight;
  const hD = region.headDepth;
  const mW = region.mouthHalfW;

  const headWorldScaleVec = new THREE.Vector3();
  headBone.getWorldScale(headWorldScaleVec);
  const headScale = Math.max(
    1e-4,
    (Math.abs(headWorldScaleVec.x) + Math.abs(headWorldScaleVec.y) + Math.abs(headWorldScaleVec.z)) / 3
  );

  const cavityWorldPos = new THREE.Vector3(
    region.centerX,
    region.mouthCenter.y,
    region.mouthCenter.z - f * Math.max(hH * 0.032, hD * 0.045)
  );
  const cavityLocalPos = headBone.worldToLocal(cavityWorldPos.clone());

  const oralGroup = new THREE.Group();
  oralGroup.name = 'ProceduralOralCavity';
  oralGroup.position.copy(cavityLocalPos);
  if (f < 0) oralGroup.rotation.y = Math.PI;
  oralGroup.visible = false; // 100% hidden when mouth is closed

  const invS = 1 / headScale;
  const mouthInnerW = mW * 1.92 * invS;
  const cavityH = hH * 0.145 * invS;
  const cavityD = Math.max(hH * 0.24, hD * 0.36) * invS;

  // 1. Deep dark matte interior throat pocket (open box / capsule recessed behind the lips)
  const throatMat = new THREE.MeshBasicMaterial({
    color: 0x120608,
    side: THREE.DoubleSide,
  });
  const throatGeo = new THREE.BoxGeometry(mouthInnerW, cavityH, cavityD);
  const throatMesh = new THREE.Mesh(throatGeo, throatMat);
  throatMesh.name = 'OralThroatLining';
  throatMesh.position.set(0, -cavityH * 0.26, -cavityD * 0.44);
  oralGroup.add(throatMesh);

  // Dark oval back-plate right behind the seam so teeth pop cleanly against dark throat
  const backDisc = new THREE.Mesh(
    new THREE.CircleGeometry(mouthInnerW * 0.52, 20),
    throatMat
  );
  backDisc.name = 'OralBackPlate';
  backDisc.scale.set(1.0, 0.72, 1);
  backDisc.position.set(0, -cavityH * 0.24, -cavityD * 0.18);
  oralGroup.add(backDisc);

  // 2. Upper teeth row (matte clay ivory, tucked just behind upper lip)
  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc7,
    roughness: 0.48,
    metalness: 0.02,
  });
  const upperTeeth = new THREE.Mesh(
    new THREE.BoxGeometry(mouthInnerW * 0.78, cavityH * 0.20, cavityD * 0.14),
    teethMat
  );
  upperTeeth.name = 'OralUpperTeeth';
  upperTeeth.position.set(0, cavityH * 0.08, -cavityD * 0.08);
  oralGroup.add(upperTeeth);

  // 3. Lower teeth row (drops smoothly down with jawOpen)
  const lowerTeeth = new THREE.Mesh(
    new THREE.BoxGeometry(mouthInnerW * 0.72, cavityH * 0.17, cavityD * 0.14),
    teethMat
  );
  lowerTeeth.name = 'OralLowerTeeth';
  const lowerTeethRestY = -cavityH * 0.12;
  lowerTeeth.position.set(0, lowerTeethRestY, -cavityD * 0.10);
  lowerTeeth.userData.oralPart = 'lowerTeeth';
  lowerTeeth.userData.restY = lowerTeethRestY;
  oralGroup.add(lowerTeeth);

  // 4. Warm clay tongue pad riding on lower jaw floor
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xa94a50,
    roughness: 0.62,
    metalness: 0.0,
  });
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(mouthInnerW * 0.28, 16, 10),
    tongueMat
  );
  tongue.name = 'OralTongue';
  tongue.scale.set(1.0, 0.34, 1.15);
  const tongueRestY = -cavityH * 0.24;
  tongue.position.set(0, tongueRestY, -cavityD * 0.20);
  tongue.userData.oralPart = 'tongue';
  tongue.userData.restY = tongueRestY;
  oralGroup.add(tongue);

  oralGroup.userData.jawDropLocal = (hH * 0.078) * invS;
  headBone.add(oralGroup);
  headBone.updateMatrixWorld(true);
}

/**
 * Adds missing Neck, Head, Jaw, Eye_L, and Eye_R bones cleanly into the skeleton hierarchy,
 * and paints smooth normalized skin weights for Neck/Head/Jaw onto head vertices on SkinnedMeshes.
 */
function ensureHeadAndFaceBones(
  root: THREE.Object3D,
  meshes: THREE.Mesh[],
  bones: THREE.Bone[],
  region: DetectedHeadRegion,
  seamMap: Map<string, MeshMouthSeam>
): {
  addedBones: string[];
  allBones: THREE.Bone[];
  skinnedVerticesWeighted: number;
} {
  const addedBones: string[] = [];
  const workingBones = [...bones];

  let neckBone = workingBones.find((b) => isNeckBoneName(b.name)) ?? null;
  let headBone = workingBones.find((b) => isHeadBoneName(b.name)) ?? null;
  let jawBone = workingBones.find((b) => isJawBoneName(b.name)) ?? null;
  let eyeLBone = workingBones.find((b) => isEyeBoneName(b.name, 'l')) ?? null;
  let eyeRBone = workingBones.find((b) => isEyeBoneName(b.name, 'r')) ?? null;

  const spineParent =
    workingBones.find((b) => /^chest$/i.test(b.name) || /upper[_]?chest/i.test(b.name)) ||
    workingBones.find((b) => /spine[_.]?0?3|spine2/i.test(b.name)) ||
    workingBones.find((b) => /^spine$/i.test(b.name) || /spine[_.]?0?1/i.test(b.name)) ||
    workingBones.find((b) => /hips|pelvis/i.test(b.name)) ||
    null;

  const baseParent: THREE.Object3D = spineParent ?? root;

  const neckWorldPos = new THREE.Vector3(
    region.centerX,
    region.neckY - region.headHeight * 0.14,
    region.centerZ
  );
  const headWorldPos = new THREE.Vector3(
    region.centerX,
    region.neckY + region.headHeight * 0.06,
    region.centerZ
  );
  const eyeWorldZ = region.centerZ + region.faceForwardSign * region.headDepth * 0.28;

  if (!neckBone && !region.isHeadOnly) {
    neckBone = addBoneAtWorldPos('Neck', baseParent, neckWorldPos);
    workingBones.push(neckBone);
    addedBones.push('Neck');
  }

  if (!headBone) {
    headBone = addBoneAtWorldPos('Head', neckBone ?? baseParent, headWorldPos);
    workingBones.push(headBone);
    addedBones.push('Head');
  }

  if (!jawBone) {
    jawBone = addBoneAtWorldPos('Jaw', headBone, region.jawPivot);
    workingBones.push(jawBone);
    addedBones.push('Jaw');
  }

  if (!eyeLBone) {
    eyeLBone = addBoneAtWorldPos(
      'Eye_L',
      headBone,
      new THREE.Vector3(region.centerX + region.eyeOffsetX, region.eyeY, eyeWorldZ)
    );
    workingBones.push(eyeLBone);
    addedBones.push('Eye_L');
  }

  if (!eyeRBone) {
    eyeRBone = addBoneAtWorldPos(
      'Eye_R',
      headBone,
      new THREE.Vector3(region.centerX - region.eyeOffsetX, region.eyeY, eyeWorldZ)
    );
    workingBones.push(eyeRBone);
    addedBones.push('Eye_R');
  }

  let skinnedVerticesWeighted = 0;

  if (addedBones.length > 0) {
    root.updateMatrixWorld(true);
    const newlyAddedSet = new Set(addedBones);
    const boneObjsToAppend = [neckBone, headBone, jawBone, eyeLBone, eyeRBone].filter(
      (b): b is THREE.Bone => Boolean(b && newlyAddedSet.has(b.name))
    );

    const tmpV = new THREE.Vector3();

    for (const mesh of meshes) {
      if (!(mesh as THREE.SkinnedMesh).isSkinnedMesh) continue;
      const sm = mesh as THREE.SkinnedMesh;
      const skel = sm.skeleton;
      const geom = sm.geometry;
      const posAttr = geom.getAttribute('position');
      const siAttr = geom.getAttribute('skinIndex');
      const swAttr = geom.getAttribute('skinWeight');
      if (!skel || !posAttr || !siAttr || !swAttr) continue;

      const existingBoneSet = new Set(skel.bones);
      const toAppend = boneObjsToAppend.filter((b) => !existingBoneSet.has(b));
      if (toAppend.length === 0) continue;

      // Compute exact inverse bind matrix matching existing GLTF bones:
      // For AttachedBindMode (GLTF default) oldBone.matrixWorld * oldBoneInverse == sm.matrixWorld.
      const existingRefBoneMat =
        skel.bones.length > 0 && skel.boneInverses.length > 0
          ? skel.bones[0].matrixWorld.clone().multiply(skel.boneInverses[0])
          : sm.matrixWorld.clone();

      const nextBones = [...skel.bones, ...toAppend];
      const nextInverses = [
        ...skel.boneInverses.map((m) => m.clone()),
        ...toAppend.map((b) => {
          b.updateMatrixWorld(true);
          return b.matrixWorld.clone().invert().multiply(existingRefBoneMat);
        }),
      ];

      const neckIdx = neckBone ? nextBones.indexOf(neckBone) : -1;
      const headIdx = headBone ? nextBones.indexOf(headBone) : -1;
      const jawIdx = jawBone ? nextBones.indexOf(jawBone) : -1;

      const canUseUint16 = nextBones.length > 255;
      let writableIndex: THREE.BufferAttribute | THREE.InterleavedBufferAttribute = siAttr;
      let writableWeight: THREE.BufferAttribute | THREE.InterleavedBufferAttribute = swAttr;

      // Ensure non-interleaved writable typed arrays
      if ((siAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || canUseUint16) {
        const arr = canUseUint16
          ? new Uint16Array(posAttr.count * 4)
          : new Uint8Array(posAttr.count * 4);
        for (let i = 0; i < posAttr.count; i += 1) {
          arr[i * 4] = siAttr.getX(i);
          arr[i * 4 + 1] = siAttr.getY(i);
          arr[i * 4 + 2] = siAttr.getZ(i);
          arr[i * 4 + 3] = siAttr.getW(i);
        }
        writableIndex = new THREE.BufferAttribute(arr, 4);
        geom.setAttribute('skinIndex', writableIndex);
      }
      if ((swAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        const arr = new Float32Array(posAttr.count * 4);
        for (let i = 0; i < posAttr.count; i += 1) {
          arr[i * 4] = swAttr.getX(i);
          arr[i * 4 + 1] = swAttr.getY(i);
          arr[i * 4 + 2] = swAttr.getZ(i);
          arr[i * 4 + 3] = swAttr.getW(i);
        }
        writableWeight = new THREE.BufferAttribute(arr, 4);
        geom.setAttribute('skinWeight', writableWeight);
      }

      // Paint smooth Neck / Head / Jaw skin weights ONLY onto head/neck region vertices
      // while preserving arm/hand/finger/leg weights completely!
      const neckStart = region.neckY - region.headHeight * 0.22;
      const headSolidY = region.neckY + region.headHeight * 0.08;
      let meshWeighted = 0;

      for (let i = 0; i < posAttr.count; i += 1) {
        tmpV.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(sm.matrixWorld);
        if (tmpV.y < neckStart) continue;
        if (!region.isHeadOnly && Math.abs(tmpV.x - region.centerX) > region.headWidth * 1.45) {
          continue;
        }

        const armLegW = computeArmLegWeight(sm, i);
        if (armLegW > 0.32) continue;

        const wHeadRaw = smoothstep(neckStart, headSolidY, tmpV.y);
        const wNeckRaw =
          neckIdx >= 0
            ? smoothstep(neckStart - region.headHeight * 0.08, region.neckY, tmpV.y) *
              (1 - wHeadRaw * 0.75)
            : 0;

        // Keep face mesh 100% intact for the talking animation overlay (zero Jaw bone pulling on lips/mustache/eyes)
        const wJawRaw = 0;

        const totalNew = wHeadRaw + wNeckRaw + wJawRaw;
        if (totalNew < 0.05) continue;

        // Blend smoothly with existing torso weight while preserving exact normalization = 1.0
        const blendFactor = clamp01(smoothstep(neckStart, region.neckY + region.headHeight * 0.02, tmpV.y) * (1 - armLegW));
        if (blendFactor < 0.05) continue;

        const oldIndices = [
          writableIndex.getX(i),
          writableIndex.getY(i),
          writableIndex.getZ(i),
          writableIndex.getW(i),
        ];
        const oldWeights = [
          writableWeight.getX(i),
          writableWeight.getY(i),
          writableWeight.getZ(i),
          writableWeight.getW(i),
        ];

        // Accumulate bone weights cleanly in a map and take top 4
        const weightMap = new Map<number, number>();
        const addW = (bIdx: number, w: number) => {
          if (bIdx < 0 || w <= 1e-4) return;
          weightMap.set(bIdx, (weightMap.get(bIdx) ?? 0) + w);
        };

        for (let k = 0; k < 4; k += 1) {
          addW(oldIndices[k], oldWeights[k] * (1 - blendFactor));
        }
        const headShare = Math.max(0, wHeadRaw - wJawRaw * 0.65);
        const normDiv = Math.max(1e-5, headShare + wNeckRaw + wJawRaw);
        if (headIdx >= 0) addW(headIdx, (headShare / normDiv) * blendFactor);
        if (neckIdx >= 0) addW(neckIdx, (wNeckRaw / normDiv) * blendFactor);
        if (jawIdx >= 0) addW(jawIdx, (wJawRaw / normDiv) * blendFactor);

        const sorted = Array.from(weightMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4);
        let sum = 0;
        for (const [, w] of sorted) sum += w;
        if (sum <= 1e-5 || !Number.isFinite(sum)) continue;

        const finalIdx = [0, 0, 0, 0];
        const finalW = [0, 0, 0, 0];
        for (let k = 0; k < sorted.length; k += 1) {
          finalIdx[k] = sorted[k][0];
          finalW[k] = sorted[k][1] / sum;
        }

        writableIndex.setXYZW(i, finalIdx[0], finalIdx[1], finalIdx[2], finalIdx[3]);
        writableWeight.setXYZW(i, finalW[0], finalW[1], finalW[2], finalW[3]);
        meshWeighted += 1;
      }

      (writableIndex as THREE.BufferAttribute).needsUpdate = true;
      (writableWeight as THREE.BufferAttribute).needsUpdate = true;

      const newSkeleton = new THREE.Skeleton(nextBones, nextInverses);
      sm.bind(newSkeleton, sm.bindMatrix.clone());
      sm.frustumCulled = false;
      skinnedVerticesWeighted += meshWeighted;
    }
  }

  // Remove any legacy protruding BoxGeometry oral cavity and mark headBone for surface-conforming overlay
  if (headBone) {
    headBone.userData.useFaceOverlay = true;
    const legacyOral = headBone.getObjectByName('ProceduralOralCavity');
    if (legacyOral) {
      headBone.remove(legacyOral);
    }
  }

  return {
    addedBones,
    allBones: workingBones,
    skinnedVerticesWeighted,
  };
}

/**
 * Generates strong, smooth, anatomically placed relative morph targets directly on every mesh
 * that overlaps the detected head region.
 */
function synthesizeProceduralMorphTargets(
  meshes: THREE.Mesh[],
  region: DetectedHeadRegion,
  seamMap: Map<string, MeshMouthSeam>
): {
  addedMorphs: CanonicalFaceMorphName[];
  existingMorphsKept: string[];
  morphMeshes: THREE.Mesh[];
  morphNames: string[];
  headVerticesAffected: number;
  maxMorphDeltaM: number;
} {
  const addedSet = new Set<CanonicalFaceMorphName>();
  const keptSet = new Set<string>();
  const morphMeshes: THREE.Mesh[] = [];
  const morphNameSet = new Set<string>();
  const affectedVertSet = new Set<string>();
  let globalMaxDelta = 0;

  const tmpV = new THREE.Vector3();
  const invWorld3 = new THREE.Matrix3();
  const dWorld = new THREE.Vector3();

  const f = region.faceForwardSign;
  const hH = region.headHeight;
  const hW = region.headWidth;
  const hD = region.headDepth;
  const cx = region.centerX;
  const cz = region.centerZ;

  // Facial anatomical anchors
  const mouthY = region.mouthCenter.y;
  const mouthHalfW = region.mouthHalfW;
  const cornerL = new THREE.Vector3(cx + mouthHalfW, mouthY, region.mouthCenter.z);
  const cornerR = new THREE.Vector3(cx - mouthHalfW, mouthY, region.mouthCenter.z);

  const eyeY = region.eyeY;
  const eyeX = region.eyeOffsetX;
  const browY = region.browY;
  const cheekY = region.cheekY;
  const cheekX = region.cheekOffsetX;

  for (const mesh of meshes) {
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    if (!pos || pos.count === 0) continue;

    mesh.updateMatrixWorld(true);
    // Quick bounds check: does this mesh even overlap the head region?
    let hasHeadVerts = false;
    const stepCheck = Math.max(1, Math.floor(pos.count / 1000));
    for (let i = 0; i < pos.count; i += stepCheck) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      if (tmpV.y >= region.headMinY - hH * 0.08 && tmpV.y <= region.headMaxY + hH * 0.05) {
        hasHeadVerts = true;
        break;
      }
    }
    if (!hasHeadVerts) {
      if (mesh.morphTargetDictionary && Object.keys(mesh.morphTargetDictionary).length > 0) {
        morphMeshes.push(mesh);
        Object.keys(mesh.morphTargetDictionary).forEach((n) => morphNameSet.add(n));
      }
      continue;
    }

    // Preserve any existing working morph targets (converted to relative deltas if needed!)
    const prevMorphPos = geom.morphAttributes.position ?? [];
    const prevDict = mesh.morphTargetDictionary ?? {};
    const prevIsRelative = Boolean(geom.morphTargetsRelative);

    const newMorphList: THREE.BufferAttribute[] = [];
    const newNameList: string[] = [];
    const workingChannelExists = new Set<CanonicalFaceMorphName>();

    // Copy existing valid morph targets into relative format
    const prevEntries = Object.entries(prevDict).sort((a, b) => a[1] - b[1]);
    for (const [mName, idx] of prevEntries) {
      const existingAttr = prevMorphPos[idx];
      if (!existingAttr) continue;
      const maxD = getExistingMorphMaxDelta(mesh, idx);
      if (maxD <= 1e-4) continue; // skip empty/dead morphs so procedural fills them

      if (prevIsRelative) {
        existingAttr.name = mName;
        newMorphList.push(existingAttr as THREE.BufferAttribute);
      } else {
        const relArr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i += 1) {
          relArr[i * 3] = existingAttr.getX(i) - pos.getX(i);
          relArr[i * 3 + 1] = existingAttr.getY(i) - pos.getY(i);
          relArr[i * 3 + 2] = existingAttr.getZ(i) - pos.getZ(i);
        }
        const relAttr = new THREE.Float32BufferAttribute(relArr, 3);
        relAttr.name = mName;
        newMorphList.push(relAttr);
      }
      newNameList.push(mName);
      keptSet.add(mName);
      for (const canon of CANONICAL_FACE_MORPHS) {
        if (EXISTING_MORPH_MATCHERS[canon].some((re) => re.test(mName))) {
          workingChannelExists.add(canon);
        }
      }
    }

    // Which canonical channels do we need to synthesize?
    const toGenerate = CANONICAL_FACE_MORPHS.filter((c) => !workingChannelExists.has(c));
    if (toGenerate.length === 0) {
      if (newMorphList.length > 0) {
        morphMeshes.push(mesh);
        newNameList.forEach((n) => morphNameSet.add(n));
      }
      continue;
    }

    // Inverse upper-3x3 matrix converts world deltas cleanly into mesh local space
    const invWorldMat4 = mesh.matrixWorld.clone().invert();
    invWorld3.setFromMatrix4(invWorldMat4);

    // Precompute delta Float32Arrays for all channels we're generating
    const buffers = new Map<CanonicalFaceMorphName, Float32Array>();
    for (const c of toGenerate) {
      buffers.set(c, new Float32Array(pos.count * 3));
    }

    const isSkinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh);
    const sm = mesh as THREE.SkinnedMesh;

    for (let i = 0; i < pos.count; i += 1) {
      tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
      const wx = tmpV.x;
      const wy = tmpV.y;
      const wz = tmpV.z;

      // Hard bounding cull: strictly protect torso, shoulders, and hands
      if (wy < region.headMinY - hH * 0.08 || wy > region.headMaxY + hH * 0.04) continue;
      if (!region.isHeadOnly && Math.abs(wx - cx) > hW * 1.15) continue;
      if (isSkinned && computeArmLegWeight(sm, i) > 0.32) continue;

      const fz = (wz - cz) * f; // positive = front of face
      // Front-face gating prevents warping the back of the skull/hair
      const frontMask = smoothstep(-hD * 0.08, hD * 0.16, fz);
      if (frontMask <= 0.005) continue;

      const dxCenter = wx - cx;
      const absDx = Math.abs(dxCenter);
      const signX = dxCenter >= 0 ? 1 : -1;

      const applyDelta = (ch: CanonicalFaceMorphName, dxW: number, dyW: number, dzW: number) => {
        const arr = buffers.get(ch);
        if (!arr) return;
        const mag = Math.hypot(dxW, dyW, dzW);
        if (mag < 1e-6 || !Number.isFinite(mag)) return;
        if (mag > globalMaxDelta) globalMaxDelta = mag;
        dWorld.set(dxW, dyW, dzW).applyMatrix3(invWorld3);
        arr[i * 3] += dWorld.x;
        arr[i * 3 + 1] += dWorld.y;
        arr[i * 3 + 2] += dWorld.z;
        affectedVertSet.add(`${mesh.uuid}:${i}`);
      };

      // 1. JAW OPEN — localized slit parting: upper lip lifts gently, lower lip/jaw opens cleanly without reshaping cheeks
      if (buffers.has('jawOpen')) {
        const meshSeam = seamMap.get(mesh.uuid);
        const isUpperSeam = Boolean(meshSeam?.upperSeam.has(i));
        const isLowerSeam = Boolean(meshSeam?.lowerSeam.has(i));
        const isUpperOnly = Boolean(meshSeam?.upperOnly.has(i));

        // Tight rounded mouth arch across X (1.0 at center, 0 at mouth corners)
        const xNorm = clamp01(absDx / Math.max(1e-5, mouthHalfW * 0.98));
        const arch = Math.pow(Math.cos(xNorm * Math.PI * 0.5), 0.8);

        if (isLowerSeam) {
          applyDelta('jawOpen', 0, -hH * 0.088 * arch, -f * hH * 0.016 * arch);
        } else if (isUpperSeam) {
          applyDelta('jawOpen', 0, hH * 0.022 * arch, f * hH * 0.008 * arch);
        } else if (!isUpperOnly && wy < mouthY) {
          // Tight local chin/lower-lip follow — leaves jaw sides and cheeks completely untouched
          const belowBand = 1 - smoothstep(mouthY - hH * 0.095, mouthY, wy);
          const nearLipBoost = smoothstep(mouthY - hH * 0.05, mouthY, wy);
          const chinYMask = smoothstep(region.headMinY - hH * 0.02, region.headMinY + hH * 0.05, wy);
          const jawWidthMask = gaussian(absDx, mouthHalfW * 0.86);
          const lowerMask = Math.max(nearLipBoost * 0.88, belowBand * 0.52) * chinYMask * jawWidthMask * frontMask;

          if (lowerMask > 0.008) {
            const drop = -hH * (0.062 + 0.02 * nearLipBoost) * lowerMask;
            applyDelta('jawOpen', 0, drop, -f * hH * 0.012 * lowerMask);
          }
        } else if (wy >= mouthY) {
          // Tiny local upper-lip lift only — zero cheek or mustache distortion
          const upperLipMask =
            gaussianEllipsoid(dxCenter, wy - (mouthY + hH * 0.022), fz - hD * 0.36, mouthHalfW * 0.82, hH * 0.032, hD * 0.32) *
            frontMask;
          if (upperLipMask > 0.04) {
            applyDelta('jawOpen', 0, hH * 0.016 * upperLipMask, f * hH * 0.006 * upperLipMask);
          }
        }
      }

      // 2. SMILE — tight mouth corners only (no cheek/face-shape warping)
      if (buffers.has('mouthSmile')) {
        const wL = gaussianEllipsoid(wx - cornerL.x, wy - cornerL.y, fz - (cornerL.z - cz) * f, mouthHalfW * 0.44, hH * 0.065, hD * 0.30);
        const wR = gaussianEllipsoid(wx - cornerR.x, wy - cornerR.y, fz - (cornerR.z - cz) * f, mouthHalfW * 0.44, hH * 0.065, hD * 0.30);
        const wCorner = Math.max(wL, wR) * frontMask;
        if (wCorner > 0.02) {
          applyDelta(
            'mouthSmile',
            signX * hH * 0.028 * wCorner,
            hH * 0.042 * wCorner,
            f * hH * 0.008 * wCorner
          );
        }
      }

      // 3. FROWN — tight mouth corners dip slightly (no chin/jaw warping)
      if (buffers.has('mouthFrown')) {
        const wL = gaussianEllipsoid(wx - cornerL.x, wy - cornerL.y, fz - (cornerL.z - cz) * f, mouthHalfW * 0.44, hH * 0.065, hD * 0.30);
        const wR = gaussianEllipsoid(wx - cornerR.x, wy - cornerR.y, fz - (cornerR.z - cz) * f, mouthHalfW * 0.44, hH * 0.065, hD * 0.30);
        const wCorner = Math.max(wL, wR) * frontMask;
        if (wCorner > 0.02) {
          applyDelta(
            'mouthFrown',
            -signX * hH * 0.012 * wCorner,
            -hH * 0.038 * wCorner,
            f * hH * 0.006 * wCorner
          );
        }
      }

      // 4. BROW RAISE — tight bilateral brow ridge lift (no forehead warping)
      if (buffers.has('browRaise')) {
        const wBrow =
          gaussianEllipsoid(absDx - eyeX * 0.85, wy - browY, fz - hD * 0.32, eyeX * 0.72, hH * 0.052, hD * 0.30) *
          frontMask;
        const wGlabella =
          gaussianEllipsoid(dxCenter, wy - browY, fz - hD * 0.34, eyeX * 0.56, hH * 0.046, hD * 0.28) *
          frontMask;
        const w = Math.max(wBrow, wGlabella * 0.75);
        if (w > 0.02) {
          applyDelta('browRaise', signX * hH * 0.006 * w, hH * 0.046 * w, f * hH * 0.008 * w);
        }
      }

      // 5. BROW FURROW — tight inner brow pinch & dip (no nose/eye socket warping)
      if (buffers.has('browFurrow')) {
        const wInner =
          gaussianEllipsoid(absDx - eyeX * 0.58, wy - (browY - hH * 0.006), fz - hD * 0.33, eyeX * 0.58, hH * 0.052, hD * 0.30) *
          frontMask;
        if (wInner > 0.02) {
          applyDelta(
            'browFurrow',
            -signX * hH * 0.024 * wInner,
            -hH * 0.036 * wInner,
            f * hH * 0.010 * wInner
          );
        }
      }

      // 6. EYE BLINK — tight eyelid closure without pulling brows or cheeks
      if (buffers.has('eyeBlink')) {
        const wUpper =
          gaussianEllipsoid(absDx - eyeX, wy - (eyeY + hH * 0.036), fz - hD * 0.32, eyeX * 0.62, hH * 0.045, hD * 0.30) *
          frontMask;
        const wLower =
          gaussianEllipsoid(absDx - eyeX, wy - (eyeY - hH * 0.034), fz - hD * 0.32, eyeX * 0.58, hH * 0.034, hD * 0.28) *
          frontMask;
        const dy = -hH * 0.056 * wUpper + hH * 0.014 * wLower;
        const dz = f * hH * 0.008 * Math.max(wUpper, wLower);
        if (Math.abs(dy) > 1e-5) {
          applyDelta('eyeBlink', 0, dy, dz);
        }
      }

      // 7. EYE SQUINT — tight lower/upper lid micro-squint (no cheek drag)
      if (buffers.has('eyeSquint')) {
        const wLowLid =
          gaussianEllipsoid(absDx - eyeX, wy - (eyeY - hH * 0.036), fz - hD * 0.33, eyeX * 0.62, hH * 0.038, hD * 0.28) *
          frontMask;
        const wUpperLid =
          gaussianEllipsoid(absDx - eyeX, wy - (eyeY + hH * 0.034), fz - hD * 0.32, eyeX * 0.58, hH * 0.034, hD * 0.28) *
          frontMask;
        const dy = hH * 0.026 * wLowLid - hH * 0.014 * wUpperLid;
        const dx = -signX * hH * 0.006 * wLowLid;
        if (Math.hypot(dx, dy) > 1e-5) {
          applyDelta('eyeSquint', dx, dy, f * hH * 0.008 * wLowLid);
        }
      }

      // 8. CHEEK PUFF — subtle localized cheek puff without ballooning skull silhouette
      if (buffers.has('cheekPuff')) {
        const wCheek =
          gaussianEllipsoid(absDx - cheekX * 0.9, wy - cheekY, fz - hD * 0.26, hW * 0.14, hH * 0.085, hD * 0.30) *
          frontMask;
        if (wCheek > 0.02) {
          applyDelta(
            'cheekPuff',
            signX * hH * 0.038 * wCheek,
            -hH * 0.004 * wCheek,
            f * hH * 0.028 * wCheek
          );
        }
      }
    }

    // Attach all generated morph targets cleanly
    for (const c of toGenerate) {
      const arr = buffers.get(c)!;
      let maxMag = 0;
      for (let i = 0; i < arr.length; i += 3) {
        const m = Math.hypot(arr[i], arr[i + 1], arr[i + 2]);
        if (m > maxMag) maxMag = m;
      }
      if (maxMag > 1e-5) {
        const attr = new THREE.Float32BufferAttribute(arr, 3);
        attr.name = c;
        newMorphList.push(attr);
        newNameList.push(c);
        addedSet.add(c);
      }
    }

    if (newMorphList.length > 0) {
      geom.morphTargetsRelative = true;
      geom.morphAttributes.position = newMorphList;

      // Update morph dictionary & influences cleanly while preserving canonical names
      mesh.updateMorphTargets();
      const customDict: Record<string, number> = {};
      newNameList.forEach((n, idx) => {
        customDict[n] = idx;
      });
      mesh.morphTargetDictionary = customDict;
      if (!mesh.morphTargetInfluences || mesh.morphTargetInfluences.length !== newNameList.length) {
        mesh.morphTargetInfluences = new Array(newNameList.length).fill(0);
      }
      mesh.frustumCulled = false;

      // Ensure material compiles with morphTargets enabled
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m) m.needsUpdate = true;
      });

      morphMeshes.push(mesh);
      newNameList.forEach((n) => morphNameSet.add(n));
    }
  }

  return {
    addedMorphs: Array.from(addedSet),
    existingMorphsKept: Array.from(keptSet),
    morphMeshes,
    morphNames: Array.from(morphNameSet),
    headVerticesAffected: affectedVertSet.size,
    maxMorphDeltaM: globalMaxDelta,
  };
}

/**
 * Checks whether an uploaded model is missing head/neck/jaw/eye bones or any of the 8 canonical
 * face expression morphs, and procedurally rigs it in-place when needed.
 */
export function autoRigFaceIfNeeded(info: LoadedModelInfo): AutoFaceRigReport {
  const meshes = getAllMeshes(info.root);
  const hasJaw = info.bones.some((b) => isJawBoneName(b.name));
  const hasHead = info.bones.some((b) => isHeadBoneName(b.name));
  const hasNeck = info.bones.some((b) => isNeckBoneName(b.name));
  const hasEyeL = info.bones.some((b) => isEyeBoneName(b.name, 'l'));
  const hasEyeR = info.bones.some((b) => isEyeBoneName(b.name, 'r'));

  const missingMorphs = CANONICAL_FACE_MORPHS.filter(
    (canon) => !info.morphNames.some((n) => EXISTING_MORPH_MATCHERS[canon].some((re) => re.test(n)))
  );

  // Quick exit only if ALL facial bones + ALL 8 working morphs already exist
  if (hasJaw && hasHead && hasNeck && hasEyeL && hasEyeR && missingMorphs.length === 0) {
    let allNonZero = true;
    for (const m of info.morphMeshes) {
      const len = m.geometry.morphAttributes.position?.length ?? 0;
      for (let i = 0; i < len; i += 1) {
        if (getExistingMorphMaxDelta(m, i) <= 1e-4) {
          allNonZero = false;
          break;
        }
      }
      if (!allNonZero) break;
    }
    if (allNonZero) {
      return {
        didAutoRig: false,
        addedBones: [],
        addedMorphs: [],
        existingMorphsKept: [...info.morphNames],
        headVerticesAffected: 0,
        skinnedVerticesWeighted: 0,
        faceForwardSign: 1,
        headBoundsY: [0, info.heightM],
        maxMorphDeltaM: 0,
        summary: `Native rig complete (${info.morphNames.length} morphs · ${info.bones.length} bones).`,
      };
    }
  }

  const region = detectHeadRegion(info.root, meshes, info.bones);
  if (!region) {
    return {
      didAutoRig: false,
      addedBones: [],
      addedMorphs: [],
      existingMorphsKept: [...info.morphNames],
      headVerticesAffected: 0,
      skinnedVerticesWeighted: 0,
      faceForwardSign: 1,
      headBoundsY: [0, info.heightM],
      maxMorphDeltaM: 0,
      summary: 'No head geometry detected for auto-rigging.',
    };
  }

  // 0. Keep the character mesh 100% watertight & un-torn — talking mouth & blinking eyelids run on the curved cel-shaded clay overlay!
  const seamMap = new Map<string, MeshMouthSeam>();

  // 1. Add missing Neck / Head / Jaw / Eye_L / Eye_R bones + smooth Head/Neck weights only
  const boneRes = ensureHeadAndFaceBones(info.root, meshes, info.bones, region, seamMap);
  info.bones = boneRes.allBones;

  // 2. Preserve any native GLB morphs as-is, and keep sculpted clay mesh vertices 100% untouched
  // (no procedural vertex morphs pulling noses, eyes, or mustaches — the Claymation Cel-Shaded overlay owns talking & blinking).
  const hasNativeMorphs = info.morphMeshes.some(
    (m) => (m.morphTargetDictionary ? Object.keys(m.morphTargetDictionary).length : 0) > 0
  );
  if (!hasNativeMorphs) {
    info.morphMeshes = [];
    info.morphNames = [];
  }

  // Store detected region metadata on root userData so the overlay system can anchor & refine it
  info.root.userData.faceForwardSign = region.faceForwardSign;
  info.root.userData.autoFaceRigged = boneRes.addedBones.length > 0;
  info.root.userData.headBoundsY = [region.headMinY, region.headMaxY];
  info.root.userData.detectedHeadRegion = region;
  info.root.userData.useFaceOverlay = true;

  const didAutoRig = boneRes.addedBones.length > 0;
  const parts: string[] = ['overlay ready'];
  if (boneRes.addedBones.length > 0) parts.push(`+${boneRes.addedBones.length} bones (${boneRes.addedBones.join(', ')})`);

  return {
    didAutoRig,
    addedBones: boneRes.addedBones,
    addedMorphs: [],
    existingMorphsKept: [...info.morphNames],
    headVerticesAffected: 0,
    skinnedVerticesWeighted: boneRes.skinnedVerticesWeighted,
    faceForwardSign: region.faceForwardSign,
    headBoundsY: [region.headMinY, region.headMaxY],
    maxMorphDeltaM: 0,
    summary: `Face overlay rigged (${parts.join(' · ')})`,
  };
}
