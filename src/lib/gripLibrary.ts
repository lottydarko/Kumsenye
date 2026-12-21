import type { FingerCurlState, GripPreset } from '../types/actionSequence';

export const PINOC_LEFT_FINGER_BONES = [
  'thumb_01_l',
  'thumb_02_l',
  'thumb_03_l',
  'index_metacarpal_l',
  'index_01_l',
  'index_02_l',
  'index_03_l',
  'middle_metacarpal_l',
  'middle_01_l',
  'middle_02_l',
  'middle_03_l',
  'ring_metacarpal_l',
  'ring_01_l',
  'ring_02_l',
  'ring_03_l',
  'pinky_metacarpal_l',
  'pinky_01_l',
  'pinky_02_l',
  'pinky_03_l',
] as const;

export const PINOC_RIGHT_FINGER_BONES = [
  'thumb_01_r',
  'thumb_02_r',
  'thumb_03_r',
  'index_metacarpal_r',
  'index_01_r',
  'index_02_r',
  'index_03_r',
  'middle_metacarpal_r',
  'middle_01_r',
  'middle_02_r',
  'middle_03_r',
  'ring_metacarpal_r',
  'ring_01_r',
  'ring_02_r',
  'ring_03_r',
  'pinky_metacarpal_r',
  'pinky_01_r',
  'pinky_02_r',
  'pinky_03_r',
] as const;

export const RELAXED_FINGERS: FingerCurlState = {
  thumbCurl: 0.18,
  thumbOppose: 0.2,
  indexCurl: 0.22,
  middleCurl: 0.26,
  ringCurl: 0.3,
  pinkyCurl: 0.34,
  spread: 0.18,
};

export const GRIP_LIBRARY: GripPreset[] = [
  {
    id: 'grip-relaxed',
    name: 'Open / Relaxed',
    styleTag: 'Natural Ready',
    description: 'Loose natural cadence — fingers slightly curved off hip before draw or move.',
    left: { ...RELAXED_FINGERS },
    right: { ...RELAXED_FINGERS },
  },
  {
    id: 'grip-pistol',
    name: 'Pistol Grip',
    styleTag: 'Denzel Lock',
    description: 'Middle, ring, pinky locked around grip; index arched on frame/trigger; thumb high across tang.',
    left: {
      thumbCurl: 0.32,
      thumbOppose: 0.55,
      indexCurl: 0.58,
      middleCurl: 0.72,
      ringCurl: 0.78,
      pinkyCurl: 0.82,
      spread: 0.05,
    },
    right: {
      thumbCurl: 0.24,
      thumbOppose: 0.72,
      indexCurl: 0.42,
      middleCurl: 0.92,
      ringCurl: 0.95,
      pinkyCurl: 0.96,
      spread: -0.05,
    },
  },
  {
    id: 'grip-trigger-ready',
    name: 'Trigger Finger Ready',
    styleTag: 'Quick-Draw',
    description: 'Index finger indexed straight along slide/holster rail while lower three fingers curl to draw.',
    left: { ...RELAXED_FINGERS, spread: 0.35 },
    right: {
      thumbCurl: 0.35,
      thumbOppose: 0.65,
      indexCurl: 0.08,
      middleCurl: 0.84,
      ringCurl: 0.88,
      pinkyCurl: 0.9,
      spread: 0.08,
    },
  },
  {
    id: 'grip-closed-fist',
    name: 'Closed Fist',
    styleTag: 'Boxing Impact',
    description: 'All four fingers packed tight into palm with thumb clamped across middle phalanges.',
    left: {
      thumbCurl: 0.85,
      thumbOppose: 0.92,
      indexCurl: 0.98,
      middleCurl: 1.0,
      ringCurl: 1.0,
      pinkyCurl: 1.0,
      spread: -0.18,
    },
    right: {
      thumbCurl: 0.85,
      thumbOppose: 0.92,
      indexCurl: 0.98,
      middleCurl: 1.0,
      ringCurl: 1.0,
      pinkyCurl: 1.0,
      spread: -0.18,
    },
  },
  {
    id: 'grip-open-parry',
    name: 'Open Palm Parry',
    styleTag: 'Deflect / Cover',
    description: 'Rigid extended palm with fingers taut and slightly splayed to check or deflect an incoming arm.',
    left: {
      thumbCurl: 0.08,
      thumbOppose: 0.25,
      indexCurl: 0.04,
      middleCurl: 0.04,
      ringCurl: 0.06,
      pinkyCurl: 0.08,
      spread: 0.45,
    },
    right: {
      thumbCurl: 0.08,
      thumbOppose: 0.25,
      indexCurl: 0.04,
      middleCurl: 0.04,
      ringCurl: 0.06,
      pinkyCurl: 0.08,
      spread: 0.45,
    },
  },
  {
    id: 'grip-clinch-hook',
    name: 'Clinch / Collar Grab',
    styleTag: 'C-Clamp Hook',
    description: 'Strong hooked phalanges with thumb abducted to trap wrist, forearm, or jacket lapel.',
    left: {
      thumbCurl: 0.55,
      thumbOppose: 0.82,
      indexCurl: 0.72,
      middleCurl: 0.76,
      ringCurl: 0.8,
      pinkyCurl: 0.82,
      spread: 0.15,
    },
    right: {
      thumbCurl: 0.55,
      thumbOppose: 0.82,
      indexCurl: 0.72,
      middleCurl: 0.76,
      ringCurl: 0.8,
      pinkyCurl: 0.82,
      spread: 0.15,
    },
  },
  {
    id: 'grip-knife-chop',
    name: 'Knife-Hand / Ridge Strike',
    styleTag: 'Close-Quarters Edge',
    description: 'Flat extended blade fingers locked tight together, thumb tucked into palm.',
    left: {
      thumbCurl: 0.62,
      thumbOppose: 0.78,
      indexCurl: 0.02,
      middleCurl: 0.02,
      ringCurl: 0.03,
      pinkyCurl: 0.04,
      spread: -0.22,
    },
    right: {
      thumbCurl: 0.62,
      thumbOppose: 0.78,
      indexCurl: 0.02,
      middleCurl: 0.02,
      ringCurl: 0.03,
      pinkyCurl: 0.04,
      spread: -0.22,
    },
  },
  {
    id: 'grip-bayonet-forend',
    name: 'Bayonet / Rifle Forend',
    styleTag: 'Two-Handed Drill',
    description: 'Left palm cradling under forend; right firing hand locked with indexed trigger finger.',
    left: {
      thumbCurl: 0.42,
      thumbOppose: 0.6,
      indexCurl: 0.58,
      middleCurl: 0.62,
      ringCurl: 0.65,
      pinkyCurl: 0.68,
      spread: 0.12,
    },
    right: {
      thumbCurl: 0.34,
      thumbOppose: 0.74,
      indexCurl: 0.28,
      middleCurl: 0.88,
      ringCurl: 0.92,
      pinkyCurl: 0.94,
      spread: 0.0,
    },
  },
];

export function getGripPreset(id: string | undefined): GripPreset {
  return GRIP_LIBRARY.find((g) => g.id === id) ?? GRIP_LIBRARY[0];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Converts Left & Right FingerCurlState values into exact rest-relative Euler XYZ degrees
 * for all 38 Pinoc finger/metacarpal bones (thumb_01..pinky_03 L/R).
 */
export function fingerStatesToPinocBoneMap(
  left: FingerCurlState,
  right: FingerCurlState
): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};

  const applySide = (state: FingerCurlState, side: 'l' | 'r') => {
    const mirror = side === 'l' ? 1 : -1;
    const spread = clamp(state.spread, -0.3, 1.0);

    // Thumb chain: opposition rotates across Y/X, curl flexes distal joints
    const tCurl = clamp(state.thumbCurl, 0, 1);
    const tOpp = clamp(state.thumbOppose, -0.5, 1);
    out[`thumb_01_${side}`] = [round1(tCurl * 26), round1(mirror * tOpp * 38), round1(tOpp * 24)];
    out[`thumb_02_${side}`] = [round1(tCurl * 42), 0, round1(tOpp * 10)];
    out[`thumb_03_${side}`] = [round1(tCurl * 55), 0, 0];

    const chains: Array<{ name: 'index' | 'middle' | 'ring' | 'pinky'; curl: number; splayWeight: number }> = [
      { name: 'index', curl: clamp(state.indexCurl, 0, 1), splayWeight: 1.0 },
      { name: 'middle', curl: clamp(state.middleCurl, 0, 1), splayWeight: 0.15 },
      { name: 'ring', curl: clamp(state.ringCurl, 0, 1), splayWeight: -0.6 },
      { name: 'pinky', curl: clamp(state.pinkyCurl, 0, 1), splayWeight: -1.15 },
    ];

    for (const ch of chains) {
      const splayDeg = round1(mirror * spread * 14 * ch.splayWeight);
      out[`${ch.name}_metacarpal_${side}`] = [round1(ch.curl * 8), 0, round1(splayDeg * 0.25)];
      out[`${ch.name}_01_${side}`] = [round1(ch.curl * 68), 0, splayDeg];
      out[`${ch.name}_02_${side}`] = [round1(ch.curl * 88), 0, 0];
      out[`${ch.name}_03_${side}`] = [round1(ch.curl * 64), 0, 0];
    }
  };

  applySide(left, 'l');
  applySide(right, 'r');
  return out;
}

export function lerpFingerState(a: FingerCurlState, b: FingerCurlState, t: number): FingerCurlState {
  const k = clamp(t, 0, 1);
  const lerp = (x: number, y: number) => x + (y - x) * k;
  return {
    thumbCurl: lerp(a.thumbCurl, b.thumbCurl),
    thumbOppose: lerp(a.thumbOppose, b.thumbOppose),
    indexCurl: lerp(a.indexCurl, b.indexCurl),
    middleCurl: lerp(a.middleCurl, b.middleCurl),
    ringCurl: lerp(a.ringCurl, b.ringCurl),
    pinkyCurl: lerp(a.pinkyCurl, b.pinkyCurl),
    spread: lerp(a.spread, b.spread),
  };
}
