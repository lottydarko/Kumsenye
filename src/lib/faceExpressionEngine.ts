import * as THREE from 'three';
import type { FaceExpressionState, FaceFrame } from '../types/kumsenye';

export const ZERO_FACE_EXPR: FaceExpressionState = {
  jawOpen: 0,
  smile: 0,
  frown: 0,
  browRaise: 0,
  browFurrow: 0,
  blink: 0,
  squint: 0,
  cheekPuff: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
};

export interface FaceActingPreset {
  id: string;
  label: string;
  expr: FaceExpressionState;
  /** Optional deterministic micro-motion params (pure math, zero AI) */
  liveOsc?: {
    jawAmp?: number;
    browAmp?: number;
    yawAmp?: number;
    pitchAmp?: number;
    speedHz?: number;
  };
}

export const FACE_ACTING_PRESETS: FaceActingPreset[] = [
  {
    id: 'neutral',
    label: 'Neutral',
    expr: { ...ZERO_FACE_EXPR },
  },
  {
    id: 'ranting',
    label: 'Ranting',
    expr: {
      ...ZERO_FACE_EXPR,
      jawOpen: 0.58,
      frown: 0.55,
      browFurrow: 0.85,
      squint: 0.4,
      headPitch: 5,
      headYaw: -6,
      headRoll: 3,
    },
    liveOsc: { jawAmp: 0.34, browAmp: 0.16, yawAmp: 9, pitchAmp: 4, speedHz: 3.4 },
  },
  {
    id: 'tired',
    label: 'Tired',
    expr: {
      ...ZERO_FACE_EXPR,
      jawOpen: 0.14,
      frown: 0.42,
      browRaise: 0.12,
      blink: 0.48,
      squint: 0.32,
      headPitch: 11,
      headRoll: -4,
    },
    liveOsc: { jawAmp: 0.06, pitchAmp: 2.5, speedHz: 0.35 },
  },
  {
    id: 'scared',
    label: 'Scared',
    expr: {
      ...ZERO_FACE_EXPR,
      jawOpen: 0.66,
      frown: 0.45,
      browRaise: 0.95,
      squint: 0,
      headPitch: -7,
      headYaw: 4,
    },
    liveOsc: { jawAmp: 0.08, yawAmp: 4.5, browAmp: 0.08, speedHz: 4.8 },
  },
  {
    id: 'deadpan',
    label: 'Deadpan',
    expr: {
      ...ZERO_FACE_EXPR,
      frown: 0.22,
      blink: 0.26,
      squint: 0.18,
      headPitch: 2,
      headRoll: -2,
    },
  },
  {
    id: 'yelling',
    label: 'Yelling',
    expr: {
      ...ZERO_FACE_EXPR,
      jawOpen: 0.96,
      frown: 0.72,
      browFurrow: 0.95,
      squint: 0.65,
      cheekPuff: 0.25,
      headPitch: -8,
    },
    liveOsc: { jawAmp: 0.14, pitchAmp: 3.5, yawAmp: 5, speedHz: 5.2 },
  },
];

export type FaceChannelKey =
  | 'jawOpen'
  | 'smile'
  | 'frown'
  | 'browRaise'
  | 'browFurrow'
  | 'blink'
  | 'squint'
  | 'cheekPuff';

export const FACE_CHANNEL_LABELS: Record<FaceChannelKey, string> = {
  jawOpen: 'Jaw Talk',
  smile: 'Smile',
  frown: 'Frown',
  browRaise: 'Brow Raise',
  browFurrow: 'Brow Furrow',
  blink: 'Blink',
  squint: 'Squint',
  cheekPuff: 'Cheek Puff',
};

const MORPH_PATTERNS: Record<FaceChannelKey, RegExp[]> = {
  jawOpen: [/jawopen/i, /mouthopen/i, /^jaw$/i, /viseme_aa/i, /open_mouth/i],
  smile: [/mouthsmile/i, /^smile/i, /happy/i],
  frown: [/mouthfrown/i, /^frown/i, /sad/i, /mouthdepress/i],
  browRaise: [/browinnerup/i, /browouterup/i, /browup/i, /browraise/i, /surprise/i],
  browFurrow: [/browdown/i, /furrow/i, /angry/i, /browlower/i],
  blink: [/eyeblink/i, /^blink/i, /eyeclose/i, /eyesclosed/i],
  squint: [/eyesquint/i, /cheeksquint/i, /squint/i],
  cheekPuff: [/cheekpuff/i, /puff/i],
};

export interface ChannelBindingMap {
  jawOpen: 'morph' | 'bone' | 'missing';
  smile: 'morph' | 'missing';
  frown: 'morph' | 'missing';
  browRaise: 'morph' | 'missing';
  browFurrow: 'morph' | 'missing';
  blink: 'morph' | 'bone' | 'missing';
  squint: 'morph' | 'missing';
  cheekPuff: 'morph' | 'missing';
  head: 'bone' | 'missing';
}

export function detectFaceChannelBindings(
  morphNames: string[],
  bones: THREE.Bone[]
): ChannelBindingMap {
  const hasMorph = (k: FaceChannelKey) =>
    morphNames.some((n) => MORPH_PATTERNS[k].some((re) => re.test(n)));
  const hasJawBone = bones.some((b) => /jaw/i.test(b.name));
  const hasLidBone = bones.some((b) => /eyelid|upperlid/i.test(b.name));
  const hasHeadBone = bones.some((b) => /(^|[_:.])head($|[_:.]|_0?1)/i.test(b.name));

  return {
    jawOpen: hasMorph('jawOpen') ? 'morph' : hasJawBone ? 'bone' : 'missing',
    smile: hasMorph('smile') ? 'morph' : 'missing',
    frown: hasMorph('frown') ? 'morph' : 'missing',
    browRaise: hasMorph('browRaise') ? 'morph' : 'missing',
    browFurrow: hasMorph('browFurrow') ? 'morph' : 'missing',
    blink: hasMorph('blink') ? 'morph' : hasLidBone ? 'bone' : 'missing',
    squint: hasMorph('squint') ? 'morph' : 'missing',
    cheekPuff: hasMorph('cheekPuff') ? 'morph' : 'missing',
    head: hasHeadBone ? 'bone' : 'missing',
  };
}

export function applyFaceExpressionToModel(
  morphMeshes: THREE.Mesh[],
  bones: THREE.Bone[],
  restQuats: Map<string, THREE.Quaternion>,
  expr: FaceExpressionState
): void {
  const channels = Object.keys(FACE_CHANNEL_LABELS) as FaceChannelKey[];

  // Apply morph target weights cleanly
  for (const mesh of morphMeshes) {
    const dict = mesh.morphTargetDictionary;
    const inf = mesh.morphTargetInfluences;
    if (!dict || !inf) continue;
    for (const key of channels) {
      const val = Math.max(0, Math.min(1, expr[key] ?? 0));
      const pats = MORPH_PATTERNS[key];
      for (const [mName, idx] of Object.entries(dict)) {
        if (pats.some((re) => re.test(mName))) {
          inf[idx] = val;
        }
      }
    }
  }

  // Check whether any mesh already has a working jawOpen morph so bone adds subtle hinge without double-opening
  let hasJawMorph = false;
  for (const mesh of morphMeshes) {
    const dict = mesh.morphTargetDictionary;
    if (dict && Object.keys(dict).some((n) => MORPH_PATTERNS.jawOpen.some((re) => re.test(n)))) {
      hasJawMorph = true;
      break;
    }
  }

  // Bone fallbacks & head pose (always rest-relative!)
  const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const tmpQuat = new THREE.Quaternion();
  const deg = Math.PI / 180;

  for (const bone of bones) {
    const rest = restQuats.get(bone.uuid);
    if (!rest) continue;
    const lower = bone.name.toLowerCase();

    if (/jaw/i.test(lower)) {
      if (bone.parent?.userData?.useFaceOverlay) {
        bone.quaternion.copy(rest);
        continue;
      }
      const maxDeg = hasJawMorph ? 3 : 18;
      const jawDeg = (expr.jawOpen ?? 0) * maxDeg;
      tmpEuler.set(jawDeg * deg, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    } else if (/eyelid|upperlid/i.test(lower)) {
      if (bone.parent?.userData?.useFaceOverlay) {
        bone.quaternion.copy(rest);
        continue;
      }
      const blinkDeg = (expr.blink ?? 0) * 28;
      tmpEuler.set(blinkDeg * deg, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    } else if (/eye.*([_.]?[lr]$|left|right)|^(left|right).*eye/i.test(lower)) {
      if (bone.parent?.userData?.useFaceOverlay) {
        bone.quaternion.copy(rest);
        continue;
      }
      const pitchDeg = (expr.headPitch ?? 0) * -0.18 + (expr.blink ?? 0) * 8;
      tmpEuler.set(pitchDeg * deg, 0, 0, 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    } else if (/(^|[_:.])head($|[_:.]|_0?1)/i.test(lower)) {
      const oralGroup = bone.getObjectByName('ProceduralOralCavity');
      if (oralGroup) {
        // Legacy BoxGeometry oral cavity is permanently hidden when face overlay is active
        oralGroup.visible = false;
      }
      tmpEuler.set(
        (expr.headPitch ?? 0) * deg,
        (expr.headYaw ?? 0) * deg,
        (expr.headRoll ?? 0) * deg,
        'XYZ'
      );
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    } else if (/(^|[_:.])neck($|[_:.]|_0?1)/i.test(lower)) {
      tmpEuler.set(
        (expr.headPitch ?? 0) * 0.35 * deg,
        (expr.headYaw ?? 0) * 0.35 * deg,
        (expr.headRoll ?? 0) * 0.3 * deg,
        'XYZ'
      );
      tmpQuat.setFromEuler(tmpEuler);
      bone.quaternion.copy(rest).multiply(tmpQuat);
    }
  }
}

/**
 * Computes exact peak vertex displacement (in millimeters) caused by the current active morph weights.
 */
export function measureActiveMorphDeltaMm(morphMeshes: THREE.Mesh[]): {
  activeChannels: number;
  movedVerts: number;
  maxDeltaMm: number;
} {
  let activeChannels = 0;
  let movedVerts = 0;
  let maxDeltaM = 0;

  for (const mesh of morphMeshes) {
    const inf = mesh.morphTargetInfluences;
    const morphPos = mesh.geometry.morphAttributes.position;
    const pos = mesh.geometry.getAttribute('position');
    if (!inf || !morphPos || !pos) continue;
    const isRel = Boolean(mesh.geometry.morphTargetsRelative);
    const activeIdx: number[] = [];
    for (let k = 0; k < inf.length; k += 1) {
      if ((inf[k] ?? 0) > 0.005 && morphPos[k]) {
        activeIdx.push(k);
        activeChannels += 1;
      }
    }
    if (activeIdx.length === 0) continue;

    const s = new THREE.Vector3();
    mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    const worldScale = (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3;

    for (let i = 0; i < pos.count; i += 1) {
      let dx = 0;
      let dy = 0;
      let dz = 0;
      for (const k of activeIdx) {
        const w = inf[k] ?? 0;
        const attr = morphPos[k];
        dx += (isRel ? attr.getX(i) : attr.getX(i) - pos.getX(i)) * w;
        dy += (isRel ? attr.getY(i) : attr.getY(i) - pos.getY(i)) * w;
        dz += (isRel ? attr.getZ(i) : attr.getZ(i) - pos.getZ(i)) * w;
      }
      const d = Math.hypot(dx, dy, dz) * worldScale;
      if (d > 0.0005) {
        movedVerts += 1;
        if (d > maxDeltaM) maxDeltaM = d;
      }
    }
  }

  return {
    activeChannels,
    movedVerts,
    maxDeltaMm: Math.round(maxDeltaM * 10000) / 10,
  };
}

/**
 * Deterministic phonetic rule-based text-to-viseme lip-sync generator (zero AI/LLM).
 * Produces 12 fps (on-twos) or 24 fps face frames.
 */
export function textToVisemeFrames(text: string, fps: 12 | 24 = 12): FaceFrame[] {
  const clean = text.trim();
  if (!clean) return [];
  const frames: FaceFrame[] = [];
  const framesPerChar = fps === 24 ? 2 : 1;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i].toLowerCase();
    let jawOpen = 0;
    let mouthWide = 0;
    let browRaise = 0;

    if ('ao'.includes(ch)) {
      jawOpen = 0.85;
      mouthWide = 0.2;
    } else if ('ei'.includes(ch)) {
      jawOpen = 0.48;
      mouthWide = 0.72;
    } else if ('uy'.includes(ch)) {
      jawOpen = 0.42;
      mouthWide = 0.1;
    } else if ('mbp'.includes(ch)) {
      jawOpen = 0.04;
      mouthWide = 0.08;
    } else if ('fv'.includes(ch)) {
      jawOpen = 0.22;
      mouthWide = 0.32;
    } else if ('tdnszlrk'.includes(ch)) {
      jawOpen = 0.32;
      mouthWide = 0.42;
    } else if (ch === '!' || ch === '?') {
      jawOpen = 0.18;
      mouthWide = 0.3;
      browRaise = 0.65;
    } else if (ch === ',' || ch === '.' || ch === ' ') {
      jawOpen = 0.0;
      mouthWide = 0.05;
    }

    for (let k = 0; k < framesPerChar; k += 1) {
      const fIdx = frames.length;
      const blinkCycle = fIdx % (fps * 3);
      const blink = blinkCycle === 18 ? 0.9 : blinkCycle === 17 || blinkCycle === 19 ? 0.4 : 0;
      frames.push({ jawOpen, mouthWide, browRaise, blink });
    }
  }

  // Smooth trailing close
  frames.push({ jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 });
  return frames;
}

/**
 * Generates a lightweight thumbnail snapshot from an active WebGL canvas.
 */
export function captureCanvasThumbnail(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  maxWidth = 320
): string | null {
  try {
    renderer.render(scene, camera);
    const src = renderer.domElement;
    if (!src.width || !src.height) return null;
    const scale = Math.min(1, maxWidth / src.width);
    const w = Math.max(1, Math.round(src.width * scale));
    const h = Math.max(1, Math.round(src.height * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#14110e';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    return off.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}
