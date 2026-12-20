import {
  BROW_FULL_SCALE_MM,
  DRIVER_GAIN,
  JAW_HARD_CAP_DEG,
  JAW_WORKING_MAX_DEG,
  KUMSENYE_FPS,
  type BoneDriveRow,
  type DriverEvaluation,
  type FaceFrame,
  type FaceRigFile,
} from '../types/kumsenye';

/**
 * Canonical subset of armature.rigBoneNames verified on all six
 * Pinoc VIGGCHAR vsplats (441 total bones, 355 facial).
 * Indices are always resolved from rigBoneNames — never boneNames.
 */
export const RIG_BONE_NAMES: readonly string[] = [
  'FACIAL_C_Jaw',
  'FACIAL_C_LowerLipRotation',
  'FACIAL_C_LipUpper',
  'FACIAL_C_LipLower',
  'FACIAL_L_LipCorner',
  'FACIAL_R_LipCorner',
  'FACIAL_L_ForeheadIn',
  'FACIAL_L_ForeheadMid',
  'FACIAL_L_ForeheadOut',
  'FACIAL_R_ForeheadIn',
  'FACIAL_R_ForeheadMid',
  'FACIAL_R_ForeheadOut',
  'FACIAL_L_EyelidUpperA',
  'FACIAL_R_EyelidUpperA',
  'FACIAL_L_EyelidUpperB',
  'FACIAL_R_EyelidUpperB',
] as const;

/** Real rigBoneNames lookup. Returns -1 when missing so checks can fail cleanly. */
export function resolveRigBoneIndex(
  armatureRigBoneNames: readonly string[],
  targetBoneName: string
): number {
  return armatureRigBoneNames.indexOf(targetBoneName);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Evaluates a single { jawOpen, mouthWide, browRaise, blink } sample through
 * the frozen Kumsenye driver math:
 * - GAIN = 2.0 default
 * - Jaw pair (FACIAL_C_Jaw + FACIAL_C_LowerLipRotation) driven identically,
 *   local Z negative opens, 0–12° working range, -15° hard cap
 * - Brow groups (ForeheadIn/Mid/Out) local -X = up, 8 mm full scale
 */
export function evaluateFaceDriver(
  sample: FaceFrame,
  gain: number = DRIVER_GAIN,
  armatureRigBoneNames: readonly string[] = RIG_BONE_NAMES
): DriverEvaluation {
  const safeJawInput = Math.max(0, Number.isFinite(sample.jawOpen) ? sample.jawOpen : 0);
  const safeWide = clamp01(sample.mouthWide);
  const safeBrow = clamp01(sample.browRaise);
  const safeBlink = clamp01(sample.blink);

  // Exact measured contract: local Z negative opens, -(jawOpen * 12° * GAIN), hard-capped at -15°
  const jawRawAngleDeg = round2(-(safeJawInput * JAW_WORKING_MAX_DEG * gain));
  const jawAngleDeg = round2(Math.max(JAW_HARD_CAP_DEG, Math.min(0, jawRawAngleDeg)));
  const jawHardCapHit = jawRawAngleDeg < JAW_HARD_CAP_DEG;

  // Jaw and lower-lip bones ALWAYS receive the identical rotation.
  const lowerLipAngleDeg = jawAngleDeg;

  // Parting and corners scaled gently with GAIN ratio (corners ∓7 mm full scale)
  const gainScale = gain / DRIVER_GAIN;
  const mouthPartMm = round2(Math.min(14, safeJawInput * 9.5 * gainScale));
  const cornerSpreadMm = round2(Math.min(7, safeWide * 7.0 * gainScale));

  // Measured brow map: ForeheadIn/Mid/Out local -X = up, 8 mm full scale
  const browRaiseMm = round2(-Math.min(BROW_FULL_SCALE_MM, safeBrow * BROW_FULL_SCALE_MM * gainScale));

  const blinkWeight = round2(Math.min(1, safeBlink));

  const makeRow = (
    boneName: string,
    axis: string,
    value: number,
    unit: 'deg' | 'mm',
    rawValue: number,
    clamped: boolean,
    note: string
  ): BoneDriveRow => ({
    boneName,
    rigBoneIndex: resolveRigBoneIndex(armatureRigBoneNames, boneName),
    axis,
    value,
    unit,
    rawValue,
    clamped,
    note,
  });

  const bones: BoneDriveRow[] = [
    makeRow(
      'FACIAL_C_Jaw',
      'Local Z',
      jawAngleDeg,
      'deg',
      jawRawAngleDeg,
      jawHardCapHit,
      jawHardCapHit ? 'Clamped at −15° hard cap' : 'Negative opens (0 to −12° working)'
    ),
    makeRow(
      'FACIAL_C_LowerLipRotation',
      'Local Z',
      lowerLipAngleDeg,
      'deg',
      jawRawAngleDeg,
      jawHardCapHit,
      'Locked parity with FACIAL_C_Jaw'
    ),
    makeRow(
      'FACIAL_C_LipUpper',
      'Local Y',
      round2(mouthPartMm * 0.35),
      'mm',
      round2(safeJawInput * 3.325 * gainScale),
      mouthPartMm >= 14,
      'Upper parting'
    ),
    makeRow(
      'FACIAL_C_LipLower',
      'Local Y',
      round2(-mouthPartMm * 0.65),
      'mm',
      round2(-safeJawInput * 6.175 * gainScale),
      mouthPartMm >= 14,
      'Lower parting'
    ),
    makeRow(
      'FACIAL_L_LipCorner',
      'Local X',
      round2(-cornerSpreadMm),
      'mm',
      round2(-safeWide * 7.0 * gainScale),
      safeWide * 7.0 * gainScale > 7,
      'Left corner pull (−7 mm full)'
    ),
    makeRow(
      'FACIAL_R_LipCorner',
      'Local X',
      cornerSpreadMm,
      'mm',
      round2(safeWide * 7.0 * gainScale),
      safeWide * 7.0 * gainScale > 7,
      'Right corner pull (+7 mm full)'
    ),
    makeRow(
      'FACIAL_L_ForeheadIn',
      'Local −X',
      browRaiseMm,
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * gainScale),
      safeBrow * gainScale > 1,
      'Measured brow map (8 mm full)'
    ),
    makeRow(
      'FACIAL_L_ForeheadMid',
      'Local −X',
      browRaiseMm,
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * gainScale),
      safeBrow * gainScale > 1,
      'Measured brow map (8 mm full)'
    ),
    makeRow(
      'FACIAL_L_ForeheadOut',
      'Local −X',
      round2(browRaiseMm * 0.72),
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * 0.72 * gainScale),
      safeBrow * gainScale > 1,
      'Outer arch falloff'
    ),
    makeRow(
      'FACIAL_R_ForeheadIn',
      'Local −X',
      browRaiseMm,
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * gainScale),
      safeBrow * gainScale > 1,
      'Measured brow map (8 mm full)'
    ),
    makeRow(
      'FACIAL_R_ForeheadMid',
      'Local −X',
      browRaiseMm,
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * gainScale),
      safeBrow * gainScale > 1,
      'Measured brow map (8 mm full)'
    ),
    makeRow(
      'FACIAL_R_ForeheadOut',
      'Local −X',
      round2(browRaiseMm * 0.72),
      'mm',
      round2(-safeBrow * BROW_FULL_SCALE_MM * 0.72 * gainScale),
      safeBrow * gainScale > 1,
      'Outer arch falloff'
    ),
    makeRow(
      'FACIAL_L_EyelidUpperA',
      'Local Z',
      round2(blinkWeight * 18),
      'deg',
      round2(safeBlink * 18),
      false,
      'Upper eyelid segment A'
    ),
    makeRow(
      'FACIAL_R_EyelidUpperA',
      'Local Z',
      round2(blinkWeight * 18),
      'deg',
      round2(safeBlink * 18),
      false,
      'Upper eyelid segment A'
    ),
    makeRow(
      'FACIAL_L_EyelidUpperB',
      'Local Z',
      round2(blinkWeight * 18),
      'deg',
      round2(safeBlink * 18),
      false,
      'Upper eyelid segment B'
    ),
    makeRow(
      'FACIAL_R_EyelidUpperB',
      'Local Z',
      round2(blinkWeight * 18),
      'deg',
      round2(safeBlink * 18),
      false,
      'Upper eyelid segment B'
    ),
  ];

  return {
    input: {
      jawOpen: round2(safeJawInput),
      mouthWide: round2(safeWide),
      browRaise: round2(safeBrow),
      blink: round2(safeBlink),
    },
    gain,
    jawAngleDeg,
    jawRawAngleDeg,
    jawHardCapHit,
    jawParityLocked: jawAngleDeg === lowerLipAngleDeg,
    lowerLipAngleDeg,
    mouthPartMm,
    cornerSpreadMm,
    browRaiseMm,
    blinkWeight,
    bones,
  };
}

export interface RigValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  normalized?: FaceRigFile;
}

/** Validates an imported JSON payload against the frozen kumsenye-face contract. */
export function validateFaceRigFile(raw: unknown): RigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Payload must be a JSON object.'], warnings };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'kumsenye-face') {
    errors.push(`Expected app "kumsenye-face", received ${JSON.stringify(obj.app)}.`);
  }
  if (obj.version !== 1) {
    errors.push(`Expected version 1, received ${JSON.stringify(obj.version)}.`);
  }
  if (obj.fps !== KUMSENYE_FPS) {
    errors.push(`Expected fps ${KUMSENYE_FPS}, received ${JSON.stringify(obj.fps)}.`);
  }
  if (!Array.isArray(obj.frames) || obj.frames.length === 0) {
    errors.push('frames must be a non-empty array of { jawOpen, mouthWide, browRaise, blink }.');
    return { ok: false, errors, warnings };
  }

  const frames: FaceFrame[] = [];
  let overshootFrames = 0;

  for (let i = 0; i < obj.frames.length; i += 1) {
    const f = obj.frames[i] as Record<string, unknown>;
    if (!f || typeof f !== 'object') {
      errors.push(`Frame ${i} is not an object.`);
      break;
    }
    const keys: (keyof FaceFrame)[] = ['jawOpen', 'mouthWide', 'browRaise', 'blink'];
    for (const k of keys) {
      if (typeof f[k] !== 'number' || !Number.isFinite(f[k] as number)) {
        errors.push(`Frame ${i} missing finite numeric channel "${k}".`);
        break;
      }
    }
    if (errors.length > 0) break;

    const jawOpen = Number(f.jawOpen);
    if (jawOpen * JAW_WORKING_MAX_DEG > Math.abs(JAW_HARD_CAP_DEG)) {
      overshootFrames += 1;
    }
    frames.push({
      jawOpen: round2(Math.max(0, jawOpen)),
      mouthWide: round2(clamp01(Number(f.mouthWide))),
      browRaise: round2(clamp01(Number(f.browRaise))),
      blink: round2(clamp01(Number(f.blink))),
    });
  }

  if (overshootFrames > 0) {
    warnings.push(
      `${overshootFrames} frame(s) exceed −15° jaw hard cap before clamping.`
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  return {
    ok: true,
    errors,
    warnings,
    normalized: {
      app: 'kumsenye-face',
      version: 1,
      fps: 24,
      frames,
    },
  };
}

export interface PerformanceValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  faceRig?: FaceRigFile;
  performanceRig?: import('../types/kumsenye').PerformanceRigFile;
}

/**
 * Validates either a combined kumsenye-performance v1 file OR a legacy kumsenye-face v1 file.
 * Existing face-only rig files continue to load seamlessly.
 */
export function validatePerformanceOrFaceRig(raw: unknown): PerformanceValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Payload must be a JSON object.'], warnings: [] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app === 'kumsenye-face') {
    const faceRes = validateFaceRigFile(raw);
    return {
      ok: faceRes.ok,
      errors: faceRes.errors,
      warnings: faceRes.warnings,
      faceRig: faceRes.normalized,
    };
  }
  if (obj.app === 'kumsenye-mocap') {
    const errors: string[] = [];
    const warnings: string[] = [];
    if (obj.version !== 1) errors.push(`Expected version 1, got ${String(obj.version)}.`);
    if (obj.fps !== KUMSENYE_FPS) warnings.push(`Expected fps ${KUMSENYE_FPS}; got ${String(obj.fps)}.`);
    if (!Array.isArray(obj.frames) || obj.frames.length === 0) {
      errors.push('frames must be a non-empty array.');
      return { ok: false, errors, warnings };
    }
    const faceFrames: FaceFrame[] = [];
    const perfFrames: import('../types/kumsenye').PerformanceFrame[] = [];
    for (let i = 0; i < obj.frames.length; i += 1) {
      const f = obj.frames[i] as Record<string, unknown>;
      const bodyOut: import('../types/kumsenye').BodyBoneEulerMap = {};
      if (f && typeof f === 'object' && f.body && typeof f.body === 'object') {
        for (const [k, v] of Object.entries(f.body as Record<string, unknown>)) {
          if (
            Array.isArray(v) &&
            v.length === 3 &&
            v.every((n) => typeof n === 'number' && Number.isFinite(n))
          ) {
            bodyOut[k as import('../types/kumsenye').BodyBoneName] = [
              Number(v[0]),
              Number(v[1]),
              Number(v[2]),
            ];
          }
        }
      }
      const neutralFace: FaceFrame = { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 };
      faceFrames.push(neutralFace);
      perfFrames.push({ face: neutralFace, body: bodyOut, audio: null });
    }
    if (errors.length > 0) return { ok: false, errors, warnings };
    return {
      ok: true,
      errors,
      warnings,
      faceRig: { app: 'kumsenye-face', version: 1, fps: 24, frames: faceFrames },
      performanceRig: { app: 'kumsenye-performance', version: 1, fps: 24, frames: perfFrames },
    };
  }
  const errors: string[] = [];
  const warnings: string[] = [];
  if (obj.app !== 'kumsenye-performance') {
    errors.push(
      `Expected app "kumsenye-performance", "kumsenye-mocap", or "kumsenye-face", received ${JSON.stringify(obj.app)}.`
    );
  }
  if (obj.version !== 1) {
    errors.push(`Expected version 1, received ${JSON.stringify(obj.version)}.`);
  }
  if (obj.fps !== KUMSENYE_FPS) {
    errors.push(`Expected fps ${KUMSENYE_FPS}, received ${JSON.stringify(obj.fps)}.`);
  }
  if (!Array.isArray(obj.frames) || obj.frames.length === 0) {
    errors.push('frames must be a non-empty array of { face, body, audio }.');
    return { ok: false, errors, warnings };
  }

  const faceFrames: FaceFrame[] = [];
  const perfFrames: import('../types/kumsenye').PerformanceFrame[] = [];
  for (let i = 0; i < obj.frames.length; i += 1) {
    const f = obj.frames[i] as Record<string, unknown>;
    if (!f || typeof f !== 'object' || !f.face || typeof f.face !== 'object') {
      errors.push(`Frame ${i} missing face object.`);
      break;
    }
    const fc = f.face as Record<string, unknown>;
    const jawOpen = Number(fc.jawOpen);
    const mouthWide = Number(fc.mouthWide);
    const browRaise = Number(fc.browRaise);
    const blink = Number(fc.blink);
    if (![jawOpen, mouthWide, browRaise, blink].every((v) => Number.isFinite(v))) {
      errors.push(`Frame ${i} has non-finite face channel.`);
      break;
    }
    const face: FaceFrame = {
      jawOpen: round2(Math.max(0, jawOpen)),
      mouthWide: round2(clamp01(mouthWide)),
      browRaise: round2(clamp01(browRaise)),
      blink: round2(clamp01(blink)),
    };
    const bodyOut: import('../types/kumsenye').BodyBoneEulerMap = {};
    if (f.body && typeof f.body === 'object') {
      for (const [k, v] of Object.entries(f.body as Record<string, unknown>)) {
        if (
          Array.isArray(v) &&
          v.length === 3 &&
          v.every((n) => typeof n === 'number' && Number.isFinite(n))
        ) {
          bodyOut[k as import('../types/kumsenye').BodyBoneName] = [
            Number(v[0]),
            Number(v[1]),
            Number(v[2]),
          ];
        }
      }
    }
    faceFrames.push(face);
    perfFrames.push({
      face,
      body: bodyOut,
      audio: typeof f.audio === 'string' ? f.audio : f.audio === null ? null : undefined,
    });
  }

  if (errors.length > 0) return { ok: false, errors, warnings };
  return {
    ok: true,
    errors,
    warnings,
    faceRig: {
      app: 'kumsenye-face',
      version: 1,
      fps: 24,
      frames: faceFrames,
    },
    performanceRig: {
      app: 'kumsenye-performance',
      version: 1,
      fps: 24,
      frames: perfFrames,
    },
  };
}


/** Deterministic speech-envelope builder for authoring kumsenye-face rig JSON clips. */
export function buildSpeechEnvelopeRig(opts: {
  durationFrames: number;
  phrasePeakJaw: number;
  syllableCount: number;
  browAccentFrame?: number;
  blinkFrame?: number;
  mouthSmileBase?: number;
  seedOffset?: number;
}): FaceRigFile {
  const {
    durationFrames,
    phrasePeakJaw,
    syllableCount,
    browAccentFrame,
    blinkFrame,
    mouthSmileBase = 0.14,
    seedOffset = 0,
  } = opts;

  const safeLen = Math.max(12, Math.round(durationFrames));
  const frames: FaceFrame[] = [];

  for (let i = 0; i < safeLen; i += 1) {
    const t = i / Math.max(1, safeLen - 1);
    // Natural start/end attack-release envelope
    const attack = Math.min(1, i / 5);
    const release = Math.min(1, (safeLen - 1 - i) / 7);
    const windowEnv = Math.sin(Math.min(1, Math.min(attack, release)) * (Math.PI / 2));

    // Syllable modulation
    const phase = t * syllableCount * Math.PI * 2 + seedOffset;
    const rawWave = 0.5 + 0.5 * Math.sin(phase);
    const secondHarmonic = 0.5 + 0.5 * Math.sin(phase * 0.47 + 1.1 + seedOffset);
    const syllabic = rawWave * 0.72 + secondHarmonic * 0.28;

    const jawOpen = round2(Math.min(1.05, Math.max(0, windowEnv * syllabic * phrasePeakJaw)));
    const mouthWide = round2(
      clamp01(mouthSmileBase + windowEnv * (0.28 * Math.sin(t * syllableCount * Math.PI + seedOffset * 0.5) + 0.22))
    );

    // Optional brow lift emphasis centered on an accent frame
    let browRaise = 0.06 * windowEnv;
    if (typeof browAccentFrame === 'number') {
      const dist = (i - browAccentFrame) / 9;
      browRaise += 0.62 * Math.exp(-(dist * dist));
    }
    browRaise = round2(clamp01(browRaise));

    // Short deterministic blink (~5 frames)
    let blink = 0;
    if (typeof blinkFrame === 'number') {
      const d = Math.abs(i - blinkFrame);
      if (d <= 2) {
        blink = round2(Math.cos((d / 2.6) * (Math.PI / 2)));
      }
    }

    frames.push({ jawOpen, mouthWide, browRaise, blink });
  }

  return {
    app: 'kumsenye-face',
    version: 1,
    fps: 24,
    frames,
  };
}
