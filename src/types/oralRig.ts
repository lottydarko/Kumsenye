export type ToothKind = 'incisor-central' | 'incisor-lateral' | 'canine' | 'premolar' | 'molar';

export type EnamelFinish = 'natural' | 'porcelain' | 'warm-aged' | 'gold' | 'plaster';
export type GumShade = 'healthy-coral' | 'deep-rose' | 'pale-pink' | 'cinema-muted';

export interface ToothOverride {
  visible?: boolean;
  heightScale?: number; // 0.6 .. 1.5
  widthScale?: number; // 0.6 .. 1.4
  offsetY?: number; // mm vertical shift (-3 .. +3)
  offsetZ?: number; // mm labial/lingual shift (-3 .. +3)
  tiltDeg?: number; // labial-lingual torque (-25 .. +25)
  yawDeg?: number; // rotation around tooth axis (-35 .. +35)
  sharpness?: number; // 0 .. 1 cusp/fang sharpness boost
  finishOverride?: EnamelFinish | null;
}

export interface TeethConfig {
  presetId: string;
  archWidthMm: number; // 50 .. 72 (inter-molar width)
  archDepthMm: number; // 34 .. 54 (anterior-posterior depth)
  curveOfSpeeMm: number; // -3 .. +5 (sagittal smile curve)
  overbiteMm: number; // 0 .. 6 (vertical overlap)
  overjetMm: number; // 0 .. 7 (anterior projection of upper arch)
  toothHeightMm: number; // 6.5 .. 13.5 (upper central incisor crown height)
  toothWidthScale: number; // 0.78 .. 1.22
  enamelThickness: number; // 0.75 .. 1.35 (labial-lingual depth scale)
  gumShowMm: number; // 2.5 .. 9.0 (visible gingival cuff height)
  diastemaMm: number; // 0 .. 4.5 (central incisor midline gap)
  canineLengthMm: number; // 0 .. 5.5 (extra cusp length on canines)
  lateralStepMm: number; // -1.5 .. 2.0 (step up of lateral incisors relative to centrals)
  irregularity: number; // 0 .. 1 (organic twist/tilt variation)
  enamelFinish: EnamelFinish;
  gumShade: GumShade;
  upperOverrides: Record<string, ToothOverride>;
  lowerOverrides: Record<string, ToothOverride>;
}

export interface TonguePosture {
  presetId: string;
  tipX: number; // -1 (left) .. +1 (right)
  tipY: number; // -1 (floor) .. +1 (hard palate / alveolar ridge)
  tipZ: number; // -1 (retracted) .. +1 (protruded past incisors)
  bladeLift: number; // 0 .. 1 (mid-anterior tongue lift toward alveolar ridge)
  dorsumLift: number; // 0 .. 1 (mid-body arch toward hard palate)
  rootLift: number; // 0 .. 1 (posterior arch toward soft palate / velum)
  curl: number; // -1 (downward curve) .. +1 (upward retroflex tip curl)
  cup: number; // 0 .. 1 (raised lateral margins / median groove depth)
  width: number; // 0.65 .. 1.35
  thickness: number; // 0.65 .. 1.35
  length: number; // 0.75 .. 1.35
  wetness: number; // 0 .. 1 (clearcoat & sheen)
  colorHex: string;
}

export interface OralMountConfig {
  offsetXMm: number; // -12 .. +12
  offsetYMm: number; // -18 .. +18
  offsetZMm: number; // -35 .. +12 (negative sits deeper inside skull)
  pitchDeg: number; // -20 .. +20
  scale: number; // 0.65 .. 1.35
  xrayMode: boolean; // true = render cleanly over vsplat capture, false = depth-tested
}

export interface OralRigConfig {
  app: 'kumsenye-oral';
  version: 1;
  teeth: TeethConfig;
  tongue: TonguePosture;
  mount: OralMountConfig;
  showPalateGuide: boolean;
  showLipGuide: boolean;
  cutawayMode: boolean;
}

export interface ToothSlotMeta {
  key: string; // e.g. 'U-L1', 'U-R3', 'L-L7'
  arch: 'upper' | 'lower';
  side: 'L' | 'R';
  position: number; // 1 = central incisor .. 7 = second molar
  kind: ToothKind;
  label: string;
  shortLabel: string;
}

/** Builds metadata for 14 adult teeth per arch (28 total), ordered left-to-right when viewed from the front. */
export function buildArchSlots(arch: 'upper' | 'lower'): ToothSlotMeta[] {
  const prefix = arch === 'upper' ? 'U' : 'L';
  const kindFor = (pos: number): ToothKind => {
    if (pos === 1) return 'incisor-central';
    if (pos === 2) return 'incisor-lateral';
    if (pos === 3) return 'canine';
    if (pos === 4 || pos === 5) return 'premolar';
    return 'molar';
  };
  const nameFor = (pos: number): string => {
    if (pos === 1) return 'Central Incisor';
    if (pos === 2) return 'Lateral Incisor';
    if (pos === 3) return 'Canine';
    if (pos === 4) return 'First Premolar';
    if (pos === 5) return 'Second Premolar';
    if (pos === 6) return 'First Molar';
    return 'Second Molar';
  };
  const slots: ToothSlotMeta[] = [];
  // Viewer-left is anatomical right (R7..R1), viewer-right is anatomical left (L1..L7)
  for (let p = 7; p >= 1; p -= 1) {
    slots.push({
      key: `${prefix}-R${p}`,
      arch,
      side: 'R',
      position: p,
      kind: kindFor(p),
      label: `${arch === 'upper' ? 'Upper' : 'Lower'} Right ${nameFor(p)}`,
      shortLabel: `R${p}`,
    });
  }
  for (let p = 1; p <= 7; p += 1) {
    slots.push({
      key: `${prefix}-L${p}`,
      arch,
      side: 'L',
      position: p,
      kind: kindFor(p),
      label: `${arch === 'upper' ? 'Upper' : 'Lower'} Left ${nameFor(p)}`,
      shortLabel: `L${p}`,
    });
  }
  return slots;
}

export const UPPER_SLOTS = buildArchSlots('upper');
export const LOWER_SLOTS = buildArchSlots('lower');

export const ENAMEL_PALETTES: Record<
  EnamelFinish,
  { label: string; color: string; roughness: number; metalness: number; clearcoat: number; transmission: number }
> = {
  natural: {
    label: 'Natural Ivory',
    color: '#e8e0cf',
    roughness: 0.19,
    metalness: 0.0,
    clearcoat: 0.85,
    transmission: 0.04,
  },
  porcelain: {
    label: 'Porcelain Bright',
    color: '#f4f2ec',
    roughness: 0.13,
    metalness: 0.0,
    clearcoat: 0.96,
    transmission: 0.06,
  },
  'warm-aged': {
    label: 'Aged Warm',
    color: '#cfc09e',
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.62,
    transmission: 0.02,
  },
  gold: {
    label: 'Gold Cap',
    color: '#d4a644',
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.55,
    transmission: 0.0,
  },
  plaster: {
    label: 'Sculpt Plaster',
    color: '#d8d4cc',
    roughness: 0.68,
    metalness: 0.0,
    clearcoat: 0.05,
    transmission: 0.0,
  },
};

export const GUM_PALETTES: Record<GumShade, { label: string; color: string; roughness: number }> = {
  'healthy-coral': { label: 'Healthy Coral', color: '#be6b6f', roughness: 0.34 },
  'deep-rose': { label: 'Deep Rose', color: '#9e4d57', roughness: 0.32 },
  'pale-pink': { label: 'Pale Pink', color: '#cf8b8e', roughness: 0.38 },
  'cinema-muted': { label: 'Muted Cinema', color: '#7f4448', roughness: 0.42 },
};

export interface TeethPreset {
  id: string;
  label: string;
  note: string;
  patch: Partial<TeethConfig>;
}

export const TEETH_PRESETS: TeethPreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    note: 'Balanced adult arch with subtle lateral step',
    patch: {
      archWidthMm: 58,
      archDepthMm: 42,
      curveOfSpeeMm: 1.4,
      overbiteMm: 2.2,
      overjetMm: 2.0,
      toothHeightMm: 10.2,
      toothWidthScale: 1.0,
      enamelThickness: 1.0,
      gumShowMm: 5.5,
      diastemaMm: 0.0,
      canineLengthMm: 0.3,
      lateralStepMm: 0.6,
      irregularity: 0.08,
      enamelFinish: 'natural',
      gumShade: 'healthy-coral',
      upperOverrides: {},
      lowerOverrides: {},
    },
  },
  {
    id: 'hollywood',
    label: 'Bright Even',
    note: 'Broad porcelain smile arc, zero gap',
    patch: {
      archWidthMm: 62,
      archDepthMm: 43,
      curveOfSpeeMm: 2.2,
      overbiteMm: 1.8,
      overjetMm: 1.6,
      toothHeightMm: 11.2,
      toothWidthScale: 1.06,
      enamelThickness: 1.04,
      gumShowMm: 4.8,
      diastemaMm: 0.0,
      canineLengthMm: 0.0,
      lateralStepMm: 0.25,
      irregularity: 0.0,
      enamelFinish: 'porcelain',
      gumShade: 'healthy-coral',
      upperOverrides: {},
      lowerOverrides: {},
    },
  },
  {
    id: 'diastema',
    label: 'Gap Smile',
    note: 'Distinct midline diastema between centrals',
    patch: {
      archWidthMm: 59,
      archDepthMm: 42,
      curveOfSpeeMm: 1.6,
      overbiteMm: 2.0,
      overjetMm: 2.1,
      toothHeightMm: 10.4,
      toothWidthScale: 0.96,
      enamelThickness: 1.0,
      gumShowMm: 5.8,
      diastemaMm: 2.2,
      canineLengthMm: 0.4,
      lateralStepMm: 0.5,
      irregularity: 0.12,
      enamelFinish: 'natural',
      gumShade: 'healthy-coral',
      upperOverrides: {},
      lowerOverrides: {},
    },
  },
  {
    id: 'canines',
    label: 'Sharp Canines',
    note: 'Elongated cusps for dramatic character silhouette',
    patch: {
      archWidthMm: 57,
      archDepthMm: 44,
      curveOfSpeeMm: 1.8,
      overbiteMm: 2.6,
      overjetMm: 2.4,
      toothHeightMm: 10.6,
      toothWidthScale: 0.98,
      enamelThickness: 1.02,
      gumShowMm: 5.6,
      diastemaMm: 0.2,
      canineLengthMm: 4.2,
      lateralStepMm: 0.8,
      irregularity: 0.1,
      enamelFinish: 'porcelain',
      gumShade: 'deep-rose',
      upperOverrides: {
        'U-L3': { sharpness: 1, heightScale: 1.12 },
        'U-R3': { sharpness: 1, heightScale: 1.12 },
      },
      lowerOverrides: {},
    },
  },
  {
    id: 'character',
    label: 'Character',
    note: 'Organic asymmetry, aged enamel, gold accent tooth',
    patch: {
      archWidthMm: 56,
      archDepthMm: 43,
      curveOfSpeeMm: 0.8,
      overbiteMm: 2.8,
      overjetMm: 2.8,
      toothHeightMm: 9.8,
      toothWidthScale: 0.95,
      enamelThickness: 1.06,
      gumShowMm: 6.2,
      diastemaMm: 0.6,
      canineLengthMm: 0.9,
      lateralStepMm: 1.0,
      irregularity: 0.58,
      enamelFinish: 'warm-aged',
      gumShade: 'cinema-muted',
      upperOverrides: {
        'U-L2': { finishOverride: 'gold', tiltDeg: 6 },
        'U-R1': { yawDeg: -8 },
      },
      lowerOverrides: {
        'L-R2': { visible: true, offsetZ: -0.9, yawDeg: 10 },
      },
    },
  },
  {
    id: 'broad',
    label: 'Broad Square',
    note: 'Wider flatter anterior curve, sturdy crowns',
    patch: {
      archWidthMm: 65,
      archDepthMm: 39,
      curveOfSpeeMm: 0.5,
      overbiteMm: 1.6,
      overjetMm: 1.5,
      toothHeightMm: 9.4,
      toothWidthScale: 1.1,
      enamelThickness: 1.12,
      gumShowMm: 5.2,
      diastemaMm: 0.0,
      canineLengthMm: 0.1,
      lateralStepMm: 0.15,
      irregularity: 0.04,
      enamelFinish: 'natural',
      gumShade: 'pale-pink',
      upperOverrides: {},
      lowerOverrides: {},
    },
  },
];

export interface TonguePreset {
  id: string;
  label: string;
  phoneme: string;
  note: string;
  jawPreviewDeg: number;
  posture: Partial<TonguePosture>;
}

export const TONGUE_PRESETS: TonguePreset[] = [
  {
    id: 'rest-palatal',
    label: 'Rest · Palate',
    phoneme: 'M / N rest',
    note: 'Tip rests lightly at the alveolar ridge ("the spot"), dorsum gently vaulted against palate.',
    jawPreviewDeg: 1.5,
    posture: { tipX: 0, tipY: 0.62, tipZ: -0.1, bladeLift: 0.58, dorsumLift: 0.65, rootLift: 0.3, curl: 0.08, cup: 0.1 },
  },
  {
    id: 'low-open',
    label: 'Low · Open',
    phoneme: '/ɑ/ "ah"',
    note: 'Relaxed low posture seated cleanly behind lower incisors for open vowels.',
    jawPreviewDeg: 11.0,
    posture: { tipX: 0, tipY: -0.58, tipZ: -0.15, bladeLift: 0.08, dorsumLift: 0.12, rootLift: 0.25, curl: -0.12, cup: 0.25 },
  },
  {
    id: 'alveolar',
    label: 'Alveolar',
    phoneme: '/t/ /d/ /n/',
    note: 'Tip seals tightly against the upper alveolar ridge behind incisors.',
    jawPreviewDeg: 4.5,
    posture: { tipX: 0, tipY: 0.92, tipZ: 0.02, bladeLift: 0.72, dorsumLift: 0.35, rootLift: 0.15, curl: 0.22, cup: 0.15 },
  },
  {
    id: 'lateral-l',
    label: 'Lateral /L/',
    phoneme: '/l/ "la"',
    note: 'Tip lifted high to the ridge while lateral edges narrow and relax downward.',
    jawPreviewDeg: 7.5,
    posture: { tipX: 0, tipY: 0.94, tipZ: 0.05, bladeLift: 0.42, dorsumLift: 0.22, rootLift: 0.32, curl: 0.35, cup: 0.0, width: 0.84 },
  },
  {
    id: 'interdental',
    label: 'Interdental',
    phoneme: '/θ/ /ð/ "th"',
    note: 'Flattened tip projects just between upper and lower incisors.',
    jawPreviewDeg: 4.2,
    posture: { tipX: 0, tipY: 0.18, tipZ: 0.62, bladeLift: 0.38, dorsumLift: 0.22, rootLift: 0.12, curl: 0.0, cup: 0.05, width: 1.08, thickness: 0.84 },
  },
  {
    id: 'retroflex-r',
    label: 'Retroflex /R/',
    phoneme: '/ɹ/ "ra"',
    note: 'Tip curls back slightly toward the postalveolar palate with cupped sides.',
    jawPreviewDeg: 5.5,
    posture: { tipX: 0, tipY: 0.56, tipZ: -0.58, bladeLift: 0.3, dorsumLift: 0.52, rootLift: 0.38, curl: 0.76, cup: 0.62, width: 0.96 },
  },
  {
    id: 'velar',
    label: 'Velar /K/ /G/',
    phoneme: '/k/ /g/ /ŋ/',
    note: 'Posterior dorsum and root vault upward to meet the soft palate.',
    jawPreviewDeg: 6.0,
    posture: { tipX: 0, tipY: -0.45, tipZ: -0.48, bladeLift: 0.1, dorsumLift: 0.58, rootLift: 0.96, curl: -0.25, cup: 0.1 },
  },
  {
    id: 'sibilant-s',
    label: 'Sibilant /S/',
    phoneme: '/s/ /z/',
    note: 'Cupped central groove channels airflow sharply behind closed incisors.',
    jawPreviewDeg: 2.4,
    posture: { tipX: 0, tipY: 0.52, tipZ: 0.12, bladeLift: 0.78, dorsumLift: 0.44, rootLift: 0.2, curl: 0.04, cup: 0.88, width: 1.04 },
  },
  {
    id: 'protrude',
    label: 'Extended',
    phoneme: 'Tongue out',
    note: 'Full forward extension past lips for expressive beats.',
    jawPreviewDeg: 9.5,
    posture: { tipX: 0, tipY: -0.08, tipZ: 0.98, bladeLift: 0.18, dorsumLift: 0.18, rootLift: 0.1, curl: -0.18, cup: 0.18, width: 0.92, length: 1.18 },
  },
  {
    id: 'lateral-roll',
    label: 'Side Tuck',
    phoneme: 'Character',
    note: 'Asymmetric lateral cheek-side placement.',
    jawPreviewDeg: 6.5,
    posture: { tipX: 0.68, tipY: 0.24, tipZ: 0.18, bladeLift: 0.28, dorsumLift: 0.34, rootLift: 0.22, curl: 0.25, cup: 0.35 },
  },
];

export const DEFAULT_ORAL_RIG: OralRigConfig = {
  app: 'kumsenye-oral',
  version: 1,
  teeth: {
    presetId: 'natural',
    archWidthMm: 58,
    archDepthMm: 42,
    curveOfSpeeMm: 1.4,
    overbiteMm: 2.2,
    overjetMm: 2.0,
    toothHeightMm: 10.2,
    toothWidthScale: 1.0,
    enamelThickness: 1.0,
    gumShowMm: 5.5,
    diastemaMm: 0.0,
    canineLengthMm: 0.3,
    lateralStepMm: 0.6,
    irregularity: 0.08,
    enamelFinish: 'natural',
    gumShade: 'healthy-coral',
    upperOverrides: {},
    lowerOverrides: {},
  },
  tongue: {
    presetId: 'rest-palatal',
    tipX: 0,
    tipY: 0.62,
    tipZ: -0.1,
    bladeLift: 0.58,
    dorsumLift: 0.65,
    rootLift: 0.3,
    curl: 0.08,
    cup: 0.1,
    width: 1.0,
    thickness: 1.0,
    length: 1.0,
    wetness: 0.72,
    colorHex: '#b85c62',
  },
  mount: {
    offsetXMm: 0,
    offsetYMm: 0,
    offsetZMm: -9.5,
    pitchDeg: 0,
    scale: 0.96,
    xrayMode: false,
  },
  showPalateGuide: true,
  showLipGuide: true,
  cutawayMode: false,
};

export const ORAL_RIG_STORAGE_KEY = 'kumsenye_oral_rig_v1';
export const ORAL_RIG_EVENT = 'kumsenye:oral-rig-changed';

export function loadOralRig(): OralRigConfig {
  try {
    const raw = window.localStorage.getItem(ORAL_RIG_STORAGE_KEY);
    if (!raw) return DEFAULT_ORAL_RIG;
    const parsed = JSON.parse(raw) as Partial<OralRigConfig>;
    return {
      ...DEFAULT_ORAL_RIG,
      ...parsed,
      teeth: {
        ...DEFAULT_ORAL_RIG.teeth,
        ...(parsed.teeth ?? {}),
        upperOverrides: parsed.teeth?.upperOverrides ?? {},
        lowerOverrides: parsed.teeth?.lowerOverrides ?? {},
      },
      tongue: {
        ...DEFAULT_ORAL_RIG.tongue,
        ...(parsed.tongue ?? {}),
      },
      mount: {
        ...DEFAULT_ORAL_RIG.mount,
        ...(parsed.mount ?? {}),
      },
    };
  } catch {
    return DEFAULT_ORAL_RIG;
  }
}

export function saveOralRig(cfg: OralRigConfig): void {
  try {
    window.localStorage.setItem(ORAL_RIG_STORAGE_KEY, JSON.stringify(cfg));
    window.dispatchEvent(new CustomEvent(ORAL_RIG_EVENT, { detail: cfg }));
  } catch {
    // ignore quota errors
  }
}

export function validateOralRigImport(input: unknown): OralRigConfig | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Partial<OralRigConfig>;
  if (obj.app !== 'kumsenye-oral' || !obj.teeth || !obj.tongue) return null;
  return {
    ...DEFAULT_ORAL_RIG,
    ...obj,
    app: 'kumsenye-oral',
    version: 1,
    teeth: {
      ...DEFAULT_ORAL_RIG.teeth,
      ...obj.teeth,
      upperOverrides: obj.teeth.upperOverrides ?? {},
      lowerOverrides: obj.teeth.lowerOverrides ?? {},
    },
    tongue: {
      ...DEFAULT_ORAL_RIG.tongue,
      ...obj.tongue,
    },
    mount: {
      ...DEFAULT_ORAL_RIG.mount,
      ...(obj.mount ?? {}),
    },
  };
}
