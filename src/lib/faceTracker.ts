import {
  KUMSENYE_FPS,
  type FaceFrame,
  type HeadLandmarks,
} from '../types/kumsenye';
import {
  FEATURE_DIM,
  getLabelBlendWeight,
  predictEmotions,
  type EmotionPrediction,
  type TrainedEmotionModel,
} from './emotionTrainer';

/** Detailed lip geometry & contortion readout computed from the 3D face mesh */
export interface LipStructure {
  width: number; // corner-to-corner width / cheekbone width
  openness: number; // inner lip gap / eye span
  liftLeft: number; // viewer-left corner lift along head-UP axis (normalized)
  liftRight: number; // viewer-right corner lift along head-UP axis (normalized)
  asymmetry: number; // liftLeft - liftRight (smirk / sneer / wry mouth)
  twist: number; // horizontal shift of mouth center off philtrum axis
  protrusion: number; // forward lip depth relative to corners (pout / funnel)
  rollDeg: number; // lip line roll angle relative to eye line
  upperBow: number; // Cupid's bow height along head-UP axis
  contortion: number; // 0..1 overall composite lip deformation index
}

export interface FacialStructureMetrics {
  eyeSpan: number;
  cheekWidth: number;
  jawWidth: number;
  faceHeight: number;
  headYawDeg: number;
  headPitchDeg: number;
  headRollDeg: number;
  lips: LipStructure;
}

/**
 * High-precision real-time expression channels driven strictly inside the face rig.
 * Exported kumsenye-face v1 JSON stays frozen to { jawOpen, mouthWide, browRaise, blink }.
 */
export interface LiveExpression {
  frame: FaceFrame; // frozen 4-channel contract
  pucker: number; // 0..1 mouthPucker + mouthFunnel + narrow lip width
  browDown: number; // 0..1 brow furrow / inner brow pinch
  smile: number; // 0..1 composite smile lift (neural + 3D mesh + trained model)
  cheekRaise: number; // 0..1 Duchenne cheek lift (cheekSquint + nasolabial lift)
  lipLiftLeft: number; // -1..1 independent left corner lift (smirk / smile asymmetry)
  lipLiftRight: number; // -1..1 independent right corner lift
  lipTwist: number; // -1..1 horizontal mouth shift / contortion
  lipProtrusion: number; // 0..1 forward lip pout / funnel projection
  lipContortion: number; // 0..1 composite lip deformation strength
  upperBow: number; // -1..1 Cupid's bow lip arch elevation
  weirdFace: number; // 0..1 non-speech grimace / contortion likelihood
  blinkLeft: number; // 0..1 viewer-left eye lid closure
  blinkRight: number; // 0..1 viewer-right eye lid closure
  eyeWide: number; // 0..1 upper lid wide opening
  jawLockedOpen: boolean; // Schmitt-trigger latch state so actor sees open/closed lock live
  lipInnerGap: number; // 0..1 calibrated inner-lip opening (multi-point head-UP integral)
  // Real-time iris eye tracking & facial muscle rigging channels
  gazeX: number; // -1..1 horizontal gaze (negative = viewer left, positive = viewer right)
  gazeY: number; // -1..1 vertical gaze (negative = down, positive = up)
  browRaiseLeft: number; // 0..1 independent left brow raise
  browRaiseRight: number; // 0..1 independent right brow raise
  cheekSquintLeft: number; // 0..1 left orbicularis/zygomaticus cheek squint
  cheekSquintRight: number; // 0..1 right orbicularis/zygomaticus cheek squint
  noseSneer: number; // 0..1 levator labii / nose wrinkler tension
  jawShift: number; // -1..1 lateral mandible shift
  // Precise mouth-shape articulation channels
  mouthFunnel: number; // 0..1 round "O" / "AW" lip funnel
  mouthPress: number; // 0..1 pressed "M" / "B" / "P" lip compression
  mouthRoll: number; // 0..1 combined inward "F" / "V" lip roll
  mouthRollUpper: number; // 0..1 upper lip roll-in
  mouthRollLower: number; // 0..1 lower lip roll-in / F-V tuck
  mouthShrugUpper: number; // 0..1 upper lip shrug / pout
  mouthShrugLower: number; // 0..1 lower lip shrug / chin push
  mouthUpperUp: number; // 0..1 upper lip raise (teeth show / snarl)
  mouthLowerDown: number; // 0..1 lower lip depress (bottom teeth show)
  mouthStretchLeft: number; // 0..1 viewer-left horizontal corner stretch
  mouthStretchRight: number; // 0..1 viewer-right horizontal corner stretch
  tongueOut: number; // 0..1 tongue protrusion
  cheekPuff: number; // 0..1 inflated cheeks
  jawForward: number; // 0..1 protruded mandible (underbite/thrust)
  // Rest-face recognition state
  isRestingFace: boolean; // true when user is relaxed at their learned rest baseline
  restConfidence: number; // 0..1 confidence in learned personal resting face
  mouthShape: string; // concise live viseme / mouth shape classification
}

export const NEUTRAL_EXPRESSION: LiveExpression = {
  frame: { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 },
  pucker: 0,
  browDown: 0,
  smile: 0,
  cheekRaise: 0,
  lipLiftLeft: 0,
  lipLiftRight: 0,
  lipTwist: 0,
  lipProtrusion: 0,
  lipContortion: 0,
  upperBow: 0,
  weirdFace: 0,
  blinkLeft: 0,
  blinkRight: 0,
  eyeWide: 0,
  jawLockedOpen: false,
  lipInnerGap: 0,
  gazeX: 0,
  gazeY: 0,
  browRaiseLeft: 0,
  browRaiseRight: 0,
  cheekSquintLeft: 0,
  cheekSquintRight: 0,
  noseSneer: 0,
  jawShift: 0,
  mouthFunnel: 0,
  mouthPress: 0,
  mouthRoll: 0,
  mouthRollUpper: 0,
  mouthRollLower: 0,
  mouthShrugUpper: 0,
  mouthShrugLower: 0,
  mouthUpperUp: 0,
  mouthLowerDown: 0,
  mouthStretchLeft: 0,
  mouthStretchRight: 0,
  tongueOut: 0,
  cheekPuff: 0,
  jawForward: 0,
  isRestingFace: true,
  restConfidence: 0,
  mouthShape: 'Rest · Neutral',
};

/** Self-calibrating geometric baseline learned from the actor's resting face */
export interface GeometricBaseline {
  mouthRatio: number;
  cornerLift: number;
  liftLeft: number;
  liftRight: number;
  lipTwist: number;
  lipProtrusion: number;
  cheekCornerRatio: number;
  lipGapRatio: number;
  lipAreaRatio: number;
  openLipGapRatio: number; // actor's calibrated wide-open inner lip gap
  openLipAreaRatio: number; // actor's calibrated wide-open inner lip area ratio
  openRawJaw: number; // actor's calibrated wide-open ARKit jawOpen score
  chinDropRatio: number;
  browGapRatio: number;
  browPinchRatio: number;
  ear: number;
  calibrated: boolean;
  lipsCalibrated: boolean;
  // Optional video-calibrated Schmitt-trigger hysteresis thresholds & openness shaping
  openGapFrac?: number;
  closeGapFrac?: number;
  openAreaFrac?: number;
  closeAreaFrac?: number;
  openRawJawGate?: number;
  closeRawJawGate?: number;
  jawGain?: number; // scales proportional openness amount (0.35..2.2, default 1.0)
  restGapFloor?: number; // quiet floor below which closed lips stay flat at 0 (0..0.4, default 0.08)
  holdSnap?: number; // deadband freezing tiny frame jitter at ANY held pose (0.01..0.14, default 0.045)
  calibrationRevision?: number;
  // Independent eye & iris gaze calibration
  earL?: number;
  earR?: number;
  eyeGazeX0?: number;
  eyeGazeY0?: number;
  eyesCalibrated?: boolean;
}

/** Per-frame raw un-calibrated lip/jaw measurements captured during recording for iterative calibration & comparison. */
export interface RawLipSample {
  lipGapRatio: number;
  lipAreaRatio: number;
  rawJaw: number;
  mouthClose: number;
  mouthRatio: number;
  cornerLift: number;
  liftLeft: number;
  liftRight: number;
  lipTwist: number;
  lipProtrusion: number;
  cheekCornerRatio: number;
  earAvg: number;
  browGapRatio: number;
  browPinchRatio: number;
  chinDropRatio: number;
}

export const DEFAULT_BASELINE: GeometricBaseline = {
  mouthRatio: 0.365,
  cornerLift: -0.015,
  liftLeft: -0.015,
  liftRight: -0.015,
  lipTwist: 0,
  lipProtrusion: 0.04,
  cheekCornerRatio: 0.72,
  lipGapRatio: 0.032,
  lipAreaRatio: 0.012,
  openLipGapRatio: 0.175,
  openLipAreaRatio: 0.078,
  openRawJaw: 0.56,
  chinDropRatio: 1.16,
  browGapRatio: 0.255,
  browPinchRatio: 0.36,
  ear: 0.265,
  calibrated: false,
  lipsCalibrated: false,
  openGapFrac: 0.2,
  closeGapFrac: 0.08,
  openAreaFrac: 0.22,
  closeAreaFrac: 0.09,
  openRawJawGate: 0.22,
  closeRawJawGate: 0.09,
  jawGain: 0.92,
  restGapFloor: 0.08,
  holdSnap: 0.045,
  calibrationRevision: 0,
  earL: 0.265,
  earR: 0.265,
  eyeGazeX0: 0,
  eyeGazeY0: 0,
  eyesCalibrated: false,
};

export const LIP_CALIBRATION_KEY = 'kumsenye_lip_calibration_v1';

export function loadSavedLipBaseline(): Partial<GeometricBaseline> | null {
  try {
    const raw = window.localStorage.getItem(LIP_CALIBRATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeometricBaseline>;
    return typeof parsed.lipGapRatio === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLipBaseline(b: GeometricBaseline): void {
  try {
    window.localStorage.setItem(LIP_CALIBRATION_KEY, JSON.stringify(b));
  } catch {
    // ignore quota errors
  }
}

export function clearSavedLipBaseline(): void {
  try {
    window.localStorage.removeItem(LIP_CALIBRATION_KEY);
  } catch {
    // ignore
  }
}

export type FaceMuscleGroupKey =
  | 'brow'
  | 'eyelids'
  | 'cheeks'
  | 'nose'
  | 'lipCorners'
  | 'lips'
  | 'jaw'
  | 'chin';

export interface FaceMuscleConfidence {
  /** 0..1 tracking clarity & occlusion-adjusted sensitivity per anatomical group */
  scores: Record<FaceMuscleGroupKey, number>;
  /** 0..1 overall composite muscle tracking clarity */
  overallConfidence: number;
  /** Left vs right directional pull differences (-1..1, positive = left stronger) */
  asymmetries: {
    brow: number;
    eyelids: number;
    cheeks: number;
    lipCorners: number;
  };
  /** Human-readable weak/occluded muscle group notices */
  weakMuscles: string[];
  /** Compact caption summary formatted for stage/viewer */
  summaryLine: string;
}

export interface DetectionFrameResult {
  landmarks?: { x: number; y: number; z: number }[];
  expression?: LiveExpression;
  structure?: FacialStructureMetrics | null;
  muscleConfidence?: FaceMuscleConfidence | null;
  features?: number[]; // 18-dim composite feature vector for online training
  aiPrediction?: EmotionPrediction | null;
  rawSample?: RawLipSample | null;
  avgLuma?: number;
}

export interface MediaPipeFaceTracker {
  detectVideoFrame: (
    video: HTMLVideoElement,
    timestampMs: number,
    boostLowLight?: boolean,
    trainedModel?: TrainedEmotionModel | null
  ) => DetectionFrameResult;
  detectImageLandmarks: (img: HTMLImageElement) => HeadLandmarks | null;
  calibrateNeutral: () => void;
  calibrateClosedLips: () => boolean;
  calibrateOpenLips: () => boolean;
  calibrateEyesCenter: () => boolean;
  resetBaseline: () => void;
  reloadBaseline: () => void;
  isLipsCalibrated: () => boolean;
  isEyesCalibrated: () => boolean;
  close: () => void;
}

/** Canonical MediaPipe 478-point contour loops for crisp wireframe mesh overlay */
export const FACE_MESH_CONTOURS = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
  leftEye: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 33],
  rightEye: [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382, 362],
  leftBrow: [70, 63, 105, 66, 107],
  rightBrow: [336, 296, 334, 293, 300],
  noseBridge: [168, 6, 197, 195, 5, 4, 1],
  lipsOuter: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61],
  lipsInner: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78],
} as const;

/** Underlying craniofacial bone & lip muscle rigging vectors projected on the mesh */
export const BONE_STRUCTURE_LOOPS = {
  // Mandible & TMJ jawline strut
  mandible: [234, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 454],
  // Supraorbital brow ridge
  browRidge: [70, 63, 105, 66, 107, 9, 336, 296, 334, 293, 300],
  // Left & right zygomatic cheekbones to nasal root
  zygomaL: [234, 116, 117, 118, 119, 120, 47, 126, 197],
  zygomaR: [454, 345, 346, 347, 348, 349, 277, 355, 197],
  // Midline cranial-philtrum axis
  midline: [10, 151, 9, 168, 6, 197, 195, 5, 4, 1, 2, 164, 0, 17, 199, 152],
  // Muscle pull lines: zygomaticus major (smile), depressor anguli (frown)
  zygomaticusL: [61, 205, 116, 234],
  zygomaticusR: [291, 425, 345, 454],
  depressorL: [61, 210, 148, 152],
  depressorR: [291, 430, 377, 152],
} as const;

/**
 * 5 vertical inner-lip measurement pairs spanning across the mouth opening
 * (immune to single-point noise, tilted heads, and asymmetric vowels).
 */
export const LIP_MESH_VERTICAL_PAIRS: readonly (readonly [number, number])[] = [
  [81, 178],
  [82, 87],
  [13, 14],
  [312, 317],
  [311, 402],
];

/**
 * Full triangulated vermilion lip mesh connecting outer lip ring <-> inner lip ring.
 * Ordered cleanly from viewer-left corner (61/78) across upper lip to right corner (291/308)
 * and back along lower lip — zero pinched edges or missing Cupid's bow quads.
 */
export const LIP_MESH_TRIANGLES: readonly (readonly [number, number, number])[] = (() => {
  const outerUpper = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291];
  const innerUpper = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308];
  const outerLower = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];
  const innerLower = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
  const tris: [number, number, number][] = [];
  for (let i = 0; i < outerUpper.length - 1; i += 1) {
    const o0 = outerUpper[i];
    const o1 = outerUpper[i + 1];
    const i0 = innerUpper[i];
    const i1 = innerUpper[i + 1];
    tris.push([o0, o1, i1], [o0, i1, i0]);
  }
  for (let i = 0; i < outerLower.length - 1; i += 1) {
    const o0 = outerLower[i];
    const o1 = outerLower[i + 1];
    const i0 = innerLower[i];
    const i1 = innerLower[i + 1];
    tris.push([o0, i1, o1], [o0, i0, i1]);
  }
  return tris;
})();

/**
 * Perioral & mandibular mouth bone mesh edges for precision mouth placement
 * (philtrum struts, levators, orbicularis oris cross-ties, mentalis chin support, risorius).
 */
export const MOUTH_BONE_MESH_EDGES: readonly (readonly [number, number])[] = [
  // Philtrum & upper lip suspension (maxilla -> Cupid's bow & flanking peaks)
  [2, 164],
  [164, 0],
  [164, 37],
  [164, 267],
  [98, 39],
  [327, 269],
  [98, 40],
  [327, 270],
  // Levator labii & cheek-to-mouth anchors
  [205, 185],
  [425, 409],
  [205, 61],
  [425, 291],
  [212, 61],
  [432, 291],
  [57, 61],
  [287, 291],
  // Risorius horizontal lateral anchors (jaw ramus -> lip corners)
  [172, 57],
  [397, 287],
  [136, 212],
  [365, 432],
  // Lower lip mentalis & depressor labii anchors (mandible/chin -> lower vermilion)
  [17, 18],
  [18, 200],
  [200, 199],
  [199, 175],
  [175, 152],
  [84, 200],
  [314, 200],
  [181, 204],
  [405, 424],
  [91, 211],
  [321, 431],
  [146, 210],
  [375, 430],
  // Cross-corner jaw hinge struts (TMJ condyle -> chin/mouth corner)
  [58, 61],
  [288, 291],
  [148, 84],
  [377, 314],
];

interface RawGeometricMetrics {
  mouthRatio: number;
  cornerLift: number;
  liftLeft: number;
  liftRight: number;
  lipTwist: number;
  lipProtrusion: number;
  lipRollDeg: number;
  upperBow: number;
  cheekCornerRatio: number;
  lipGapRatio: number;
  lipAreaRatio: number;
  chinDropRatio: number;
  browGapRatio: number;
  browPinchRatio: number;
  earL: number;
  earR: number;
  earAvg: number;
  gazeX: number;
  gazeY: number;
  browGapL: number;
  browGapR: number;
  upperLipCurve: number;
  structure: FacialStructureMetrics;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

/**
 * Industry-standard One-Euro adaptive low-pass filter (used in ARKit / VR mocap).
 * Locks rock-solid steady when holding a pose (closed OR wide open mouth) and
 * accelerates instantaneously on fast transitions (speech, blinks, smiles).
 */
class OneEuroFilter {
  private prevX: number | null = null;
  private prevDx = 0;
  private prevTs: number | null = null;

  constructor(
    private minCutoff: number = 1.2,
    private beta: number = 3.0,
    private dCutoff: number = 1.0
  ) {}

  private alpha(cutoff: number, dt: number): number {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }

  filter(x: number, timestampMs: number): number {
    if (this.prevX === null || this.prevTs === null) {
      this.prevX = x;
      this.prevTs = timestampMs;
      this.prevDx = 0;
      return x;
    }
    const dt = Math.max(1 / 120, Math.min(0.25, (timestampMs - this.prevTs) / 1000));
    this.prevTs = timestampMs;

    const dx = (x - this.prevX) / dt;
    const edx = this.prevDx + this.alpha(this.dCutoff, dt) * (dx - this.prevDx);
    this.prevDx = edx;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.prevX + this.alpha(cutoff, dt) * (x - this.prevX);
    this.prevX = out;
    return out;
  }

  reset(): void {
    this.prevX = null;
    this.prevDx = 0;
    this.prevTs = null;
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function blendCurve(v: number, deadzone: number, gamma: number, gain: number): number {
  if (v <= deadzone) return 0;
  return clamp01(Math.pow((v - deadzone) / Math.max(0.05, 1 - deadzone), gamma) * gain);
}

let quietTfliteDepth = 0;
let savedConsoleError: typeof console.error | null = null;

/**
 * Routes MediaPipe/TFLite's benign startup INFO notices out of console.error
 * so genuine errors still surface untouched. Ref-counted for concurrent loads.
 */
export async function withQuietTfliteInfo<T>(fn: () => Promise<T>): Promise<T> {
  if (quietTfliteDepth === 0) {
    savedConsoleError = console.error;
    const orig = savedConsoleError;
    console.error = (...args: unknown[]) => {
      const first = typeof args[0] === 'string' ? args[0] : '';
      if (
        first.startsWith('INFO: Created TensorFlow Lite') ||
        first.startsWith('I0000 ') ||
        first.includes('XNNPACK delegate for CPU')
      ) {
        console.info(...args);
        return;
      }
      orig(...args);
    };
  }
  quietTfliteDepth += 1;
  try {
    return await fn();
  } finally {
    quietTfliteDepth = Math.max(0, quietTfliteDepth - 1);
    if (quietTfliteDepth === 0 && savedConsoleError) {
      console.error = savedConsoleError;
      savedConsoleError = null;
    }
  }
}

/**
 * Computes the underlying rigid bone proportions, orthonormal head frame
 * (right / up / forward), and full 3D lip structure & contortion geometry.
 */
function computeHeadAlignedGeometry(
  landmarks: { x: number; y: number; z: number }[]
): RawGeometricMetrics {
  const d3 = (a: number, b: number) => {
    const pa = landmarks[a];
    const pb = landmarks[b];
    return Math.hypot(pa.x - pb.x, pa.y - pb.y, (pa.z - pb.z) * 0.65);
  };

  // Rigid cranial RIGHT vector (outer eye corner to outer eye corner)
  let rX = landmarks[263].x - landmarks[33].x;
  let rY = landmarks[263].y - landmarks[33].y;
  let rZ = (landmarks[263].z - landmarks[33].z) * 0.65;
  const rLen = Math.max(1e-4, Math.hypot(rX, rY, rZ));
  rX /= rLen;
  rY /= rLen;
  rZ /= rLen;

  // Orthonormal head-UP vector (chin -> eye midpoint, orthogonalized against right)
  const eyeMidX = (landmarks[33].x + landmarks[263].x) * 0.5;
  const eyeMidY = (landmarks[33].y + landmarks[263].y) * 0.5;
  const eyeMidZ = (landmarks[33].z + landmarks[263].z) * 0.5;
  let uX = eyeMidX - landmarks[152].x;
  let uY = eyeMidY - landmarks[152].y;
  let uZ = (eyeMidZ - landmarks[152].z) * 0.65;
  const uDotR = uX * rX + uY * rY + uZ * rZ;
  uX -= uDotR * rX;
  uY -= uDotR * rY;
  uZ -= uDotR * rZ;
  const uLen = Math.max(1e-4, Math.hypot(uX, uY, uZ));
  uX /= uLen;
  uY /= uLen;
  uZ /= uLen;

  const projRight = (px: number, py: number, pz: number) => px * rX + py * rY + pz * 0.65 * rZ;
  const projUp = (px: number, py: number, pz: number) => px * uX + py * uY + pz * 0.65 * uZ;

  // Cranial proportions
  const eyeSpan = Math.max(0.04, d3(33, 263));
  const cheekWidth = Math.max(0.08, d3(234, 454));
  const jawWidth = Math.max(0.06, d3(172, 397));
  const faceHeight = Math.max(0.08, d3(10, 152));

  // Rigid head orientation angles (for structure diagnostics only — never rotates full body)
  const headRollDeg = (Math.atan2(landmarks[263].y - landmarks[33].y, landmarks[263].x - landmarks[33].x) * 180) / Math.PI;
  const noseOffsetR = projRight(landmarks[1].x - eyeMidX, landmarks[1].y - eyeMidY, landmarks[1].z - eyeMidZ) / eyeSpan;
  const headYawDeg = clamp(noseOffsetR * 85, -75, 75);
  const noseMidY = (landmarks[1].y - eyeMidY) / Math.max(0.04, landmarks[152].y - eyeMidY);
  const headPitchDeg = clamp((noseMidY - 0.44) * 90, -55, 55);

  // Lip centers & corners
  const lipCenterX = (landmarks[13].x + landmarks[14].x) * 0.5;
  const lipCenterY = (landmarks[13].y + landmarks[14].y) * 0.5;
  const lipCenterZ = (landmarks[13].z + landmarks[14].z) * 0.5;

  const liftLeft =
    projUp(
      landmarks[61].x - lipCenterX,
      landmarks[61].y - lipCenterY,
      landmarks[61].z - lipCenterZ
    ) / eyeSpan;
  const liftRight =
    projUp(
      landmarks[291].x - lipCenterX,
      landmarks[291].y - lipCenterY,
      landmarks[291].z - lipCenterZ
    ) / eyeSpan;
  const cornerLift = (liftLeft + liftRight) * 0.5;

  // Lip line roll relative to head horizontal axis
  const cDx = projRight(
    landmarks[291].x - landmarks[61].x,
    landmarks[291].y - landmarks[61].y,
    landmarks[291].z - landmarks[61].z
  );
  const cDy = projUp(
    landmarks[291].x - landmarks[61].x,
    landmarks[291].y - landmarks[61].y,
    landmarks[291].z - landmarks[61].z
  );
  const lipRollDeg = (Math.atan2(cDy, Math.max(1e-4, Math.abs(cDx))) * 180) / Math.PI;

  // Horizontal mouth twist / shift relative to rigid philtrum axis (nasion 168 -> nose tip 1)
  const cornerMidX = (landmarks[61].x + landmarks[291].x) * 0.5;
  const cornerMidY = (landmarks[61].y + landmarks[291].y) * 0.5;
  const cornerMidZ = (landmarks[61].z + landmarks[291].z) * 0.5;
  const philtrumX = (landmarks[1].x + landmarks[164].x) * 0.5;
  const philtrumY = (landmarks[1].y + landmarks[164].y) * 0.5;
  const philtrumZ = (landmarks[1].z + landmarks[164].z) * 0.5;
  const lipTwist = projRight(cornerMidX - philtrumX, cornerMidY - philtrumY, cornerMidZ - philtrumZ) / eyeSpan;

  // Forward lip protrusion (negative Z in MediaPipe is closer to camera)
  const lipMidZ = (landmarks[0].z + landmarks[17].z + landmarks[13].z + landmarks[14].z) * 0.25;
  const cornerAvgZ = (landmarks[61].z + landmarks[291].z) * 0.5;
  const lipProtrusion = (cornerAvgZ - lipMidZ) / eyeSpan;

  // Cupid's bow height relative to flanking upper vermilion landmarks (37, 267)
  const bowFlankX = (landmarks[37].x + landmarks[267].x) * 0.5;
  const bowFlankY = (landmarks[37].y + landmarks[267].y) * 0.5;
  const bowFlankZ = (landmarks[37].z + landmarks[267].z) * 0.5;
  const upperBow =
    projUp(landmarks[0].x - bowFlankX, landmarks[0].y - bowFlankY, landmarks[0].z - bowFlankZ) /
    eyeSpan;

  const upperLipCurve =
    projUp(cornerMidX - landmarks[0].x, cornerMidY - landmarks[0].y, cornerMidZ - landmarks[0].z) /
    eyeSpan;

  // Cheek-to-corner distance & mouth width ratio
  const cheekCornerRatio = (d3(61, 33) + d3(291, 263)) / (2 * eyeSpan);
  const mouthRatio = d3(61, 291) / cheekWidth;

  // Multi-point inner lip opening projected along the orthonormal head-UP axis
  // (immune to head pitch/tilt, lip asymmetry, and single-point landmark jitter)
  const pairGapSum = LIP_MESH_VERTICAL_PAIRS.reduce((sum, [u, l]) => {
    const g = projUp(
      landmarks[u].x - landmarks[l].x,
      landmarks[u].y - landmarks[l].y,
      landmarks[u].z - landmarks[l].z
    );
    return sum + Math.max(0, g);
  }, 0);
  const multiPairGap = pairGapSum / LIP_MESH_VERTICAL_PAIRS.length / eyeSpan;
  const centerPairGap = d3(13, 14) / eyeSpan;
  // Blend multi-pair mean with center pair instead of raw max so 1-point landmark flicker cannot trigger false opens
  const lipGapRatio = multiPairGap * 0.72 + centerPairGap * 0.28;
  const innerMouthWidth = d3(78, 308) / eyeSpan;
  const lipAreaRatio = lipGapRatio * Math.max(0.25, innerMouthWidth);
  const chinDropRatio = d3(1, 152) / eyeSpan;

  // Multi-point 3D Eye Aspect Ratio (3 vertical lid pairs per eye)
  const earL =
    (d3(159, 145) + d3(160, 144) + d3(158, 153)) / (3 * Math.max(0.01, d3(33, 133)));
  const earR =
    (d3(386, 374) + d3(385, 380) + d3(387, 373)) / (3 * Math.max(0.01, d3(362, 263)));

  // Per-segment brow-to-eye gap normalized by eye span (independent L/R arches)
  const browL = (d3(159, 105) + d3(158, 107) + d3(160, 63)) / (3 * eyeSpan);
  const browR = (d3(386, 334) + d3(385, 336) + d3(387, 293)) / (3 * eyeSpan);
  const browGapRatio = (browL + browR) * 0.5;
  const browPinchRatio = d3(107, 336) / eyeSpan;

  // Real-time 3D Iris Eye Gaze Tracking using MediaPipe landmarks 468 (L) & 473 (R)
  // Uses rigid corner-line reference for vertical gaze so downward blinks/droops don't crush eyeY
  let gazeX = 0;
  let gazeY = 0;
  if (landmarks.length > 473) {
    const computeEyeGaze = (irisIdx: number, outerIdx: number, innerIdx: number, topIdx: number, botIdx: number) => {
      const iris = landmarks[irisIdx];
      const cx = (landmarks[outerIdx].x + landmarks[innerIdx].x) * 0.5;
      const cy = (landmarks[outerIdx].y + landmarks[innerIdx].y) * 0.5;
      const cz = (landmarks[outerIdx].z + landmarks[innerIdx].z) * 0.5;
      const eyeW = Math.max(0.008, d3(outerIdx, innerIdx));
      const lidMidY = (landmarks[topIdx].y + landmarks[botIdx].y) * 0.5;
      const eyeH = Math.max(0.004, d3(topIdx, botIdx));
      // Blend corner-midline (stable during downward glance) with lid-midline (stable on tilt)
      const refY = cy * 0.65 + lidMidY * 0.35;
      const gx = clamp((projRight(iris.x - cx, iris.y - cy, iris.z - cz) / eyeW) * 4.6, -1, 1);
      const gy = clamp((projUp(iris.x - cx, iris.y - refY, iris.z - cz) / Math.max(eyeW * 0.21, eyeH * 0.85)) * 2.95, -1, 1);
      return { gx, gy };
    };
    const lG = computeEyeGaze(468, 33, 133, 159, 145);
    const rG = computeEyeGaze(473, 263, 362, 386, 374);
    // Weight toward the wider-open eye so winks never snap gaze off-center
    const wL = earL > 0.13 ? earL : 0.005;
    const wR = earR > 0.13 ? earR : 0.005;
    const wSum = wL + wR;
    gazeX = clamp((lG.gx * wL + rG.gx * wR) / wSum, -1, 1);
    gazeY = clamp((lG.gy * wL + rG.gy * wR) / wSum, -1, 1);
  }

  const asymmetry = liftLeft - liftRight;
  // Symmetric wide-open mouth is talking/yawning, NOT a weird face contortion
  const rawContortion = clamp01(
    Math.abs(asymmetry) * 9.5 +
      Math.abs(lipTwist) * 3.8 +
      Math.max(0, Math.abs(lipRollDeg) - 3.5) / 14 +
      Math.max(0, lipProtrusion - 0.16) * 3.2
  );

  return {
    mouthRatio,
    cornerLift,
    liftLeft,
    liftRight,
    lipTwist,
    lipProtrusion,
    lipRollDeg,
    upperBow,
    cheekCornerRatio,
    lipGapRatio,
    lipAreaRatio,
    chinDropRatio,
    browGapRatio,
    browPinchRatio,
    earL,
    earR,
    earAvg: (earL + earR) * 0.5,
    gazeX,
    gazeY,
    browGapL: browL,
    browGapR: browR,
    upperLipCurve,
    structure: {
      eyeSpan: round3(eyeSpan),
      cheekWidth: round3(cheekWidth),
      jawWidth: round3(jawWidth),
      faceHeight: round3(faceHeight),
      headYawDeg: round2(headYawDeg),
      headPitchDeg: round2(headPitchDeg),
      headRollDeg: round2(headRollDeg),
      lips: {
        width: round3(mouthRatio),
        openness: round3(lipGapRatio),
        liftLeft: round3(liftLeft),
        liftRight: round3(liftRight),
        asymmetry: round3(asymmetry),
        twist: round3(lipTwist),
        protrusion: round3(lipProtrusion),
        rollDeg: round2(lipRollDeg),
        upperBow: round3(upperBow),
        contortion: round2(rawContortion),
      },
    },
  };
}

/**
 * Computes Amendment 22 Face Fidelity confidence & asymmetry across the 8 anatomical
 * facial muscle groups using head yaw/profile occlusion, landmark spread, and L/R deltas.
 */
export function computeFaceMuscleConfidence(
  landmarks: { x: number; y: number; z: number }[] | undefined,
  expression: LiveExpression,
  structure: FacialStructureMetrics | null | undefined,
  avgLuma = 128
): FaceMuscleConfidence {
  const yawAbs = Math.abs(structure?.headYawDeg ?? 0);
  const yawSigned = structure?.headYawDeg ?? 0; // positive = turned right (exposes left cheek less or more depending on mirror)
  const pitchAbs = Math.abs(structure?.headPitchDeg ?? 0);
  const eyeSpan = structure?.eyeSpan ?? 0.14;

  // Base clarity drops smoothly on extreme turn (> 32 deg), tiny scale, or very dim luminance
  const scaleQ = clamp01((eyeSpan - 0.035) / 0.09);
  const lightQ = clamp01((avgLuma - 22) / 55);
  const baseQ = clamp01((landmarks && landmarks.length >= 468 ? 0.96 : 0.45) * (0.45 + 0.35 * scaleQ + 0.2 * lightQ));

  // Side-specific yaw occlusion factor (turns > 25 deg attenuate the far cheek/brow/lid)
  const farSideOcclusion = clamp01((yawAbs - 22) / 48);
  const leftOcclusion = yawSigned < -20 ? farSideOcclusion : farSideOcclusion * 0.25;
  const rightOcclusion = yawSigned > 20 ? farSideOcclusion : farSideOcclusion * 0.25;

  const browQ = round2(clamp01(baseQ * (1 - farSideOcclusion * 0.35)));
  const eyelidsQ = round2(clamp01(baseQ * (1 - farSideOcclusion * 0.45) * (landmarks && landmarks.length >= 473 ? 1 : 0.8)));
  const cheekLQ = clamp01(baseQ * (1 - leftOcclusion * 0.72));
  const cheekRQ = clamp01(baseQ * (1 - rightOcclusion * 0.72));
  const cheeksQ = round2((cheekLQ + cheekRQ) * 0.5);
  const noseQ = round2(clamp01(baseQ * (1 - Math.max(0, yawAbs - 45) / 60)));
  const lipCornersQ = round2(clamp01(baseQ * (1 - farSideOcclusion * 0.55)));
  const lipsQ = round2(clamp01(baseQ * (1 - Math.max(0, pitchAbs - 30) / 50)));
  const jawQ = round2(clamp01(baseQ * (1 - farSideOcclusion * 0.25)));
  const chinQ = round2(clamp01(baseQ * (1 - Math.max(0, pitchAbs - 25) / 55)));

  const scores: Record<FaceMuscleGroupKey, number> = {
    brow: browQ,
    eyelids: eyelidsQ,
    cheeks: cheeksQ,
    nose: noseQ,
    lipCorners: lipCornersQ,
    lips: lipsQ,
    jaw: jawQ,
    chin: chinQ,
  };

  const asymmetries = {
    brow: round2(expression.browRaiseLeft - expression.browRaiseRight),
    eyelids: round2(expression.blinkLeft - expression.blinkRight),
    cheeks: round2(expression.cheekSquintLeft - expression.cheekSquintRight),
    lipCorners: round2(expression.lipLiftLeft - expression.lipLiftRight),
  };

  const weakMuscles: string[] = [];
  if (browQ < 0.65) weakMuscles.push('brow weak');
  if (eyelidsQ < 0.65) weakMuscles.push('eyelids occluded');
  if (cheekLQ < 0.62) weakMuscles.push('left cheek weak');
  if (cheekRQ < 0.62) weakMuscles.push('right cheek weak');
  if (lipCornersQ < 0.65) weakMuscles.push('lip corners weak');
  if (lipsQ < 0.65) weakMuscles.push('lips weak');
  if (jawQ < 0.65) weakMuscles.push('jaw occluded');

  const overallConfidence = round2(
    (browQ + eyelidsQ + cheeksQ + noseQ + lipCornersQ + lipsQ + jawQ + chinQ) / 8
  );

  const summaryLine = `FACE — brow ${browQ.toFixed(2)} · cheeks ${cheeksQ.toFixed(2)} · corners ${lipCornersQ.toFixed(2)} · jaw ${jawQ.toFixed(2)}`;

  return {
    scores,
    overallConfidence,
    asymmetries,
    weakMuscles,
    summaryLine,
  };
}

/**
 * Builds the 18-dimensional composite feature vector fed into the online actor trainer.
 * Combines 10 key neural ARKit blendshapes + 8 rotation-invariant 3D mesh ratios.
 */
function buildCompositeFeatureVector(
  score: (name: string) => number,
  geo: RawGeometricMetrics | null
): number[] {
  const smileL = score('mouthSmileLeft');
  const smileR = score('mouthSmileRight');
  const cheekSquint = (score('cheekSquintLeft') + score('cheekSquintRight')) * 0.5;
  const stretch = (score('mouthStretchLeft') + score('mouthStretchRight')) * 0.5;
  const dimple = (score('mouthDimpleLeft') + score('mouthDimpleRight')) * 0.5;
  const upperUp = (score('mouthUpperUpLeft') + score('mouthUpperUpRight')) * 0.5;
  const pucker = Math.max(score('mouthPucker'), score('mouthFunnel') * 0.9);
  const jawOpen = Math.max(0, score('jawOpen') - score('mouthClose') * 0.3);
  const browRaise = Math.max(
    score('browInnerUp'),
    (score('browOuterUpLeft') + score('browOuterUpRight')) * 0.5
  );
  const browDown = (score('browDownLeft') + score('browDownRight')) * 0.5;
  const blink = (score('eyeBlinkLeft') + score('eyeBlinkRight')) * 0.5;
  const eyeWide = (score('eyeWideLeft') + score('eyeWideRight')) * 0.5;

  const vec = [
    jawOpen,
    (smileL + smileR) * 0.5,
    Math.max(smileL, smileR),
    cheekSquint,
    stretch,
    dimple + upperUp * 0.5,
    pucker,
    browRaise,
    browDown,
    blink,
    geo ? geo.mouthRatio : 0.365,
    geo ? geo.cornerLift : -0.015,
    geo ? geo.cheekCornerRatio : 0.72,
    geo ? geo.lipProtrusion : 0.04,
    geo ? geo.lipGapRatio : 0.032,
    geo ? geo.browGapRatio : 0.255,
    geo ? geo.browPinchRatio : 0.36,
    geo ? geo.earAvg : 0.265 - blink * 0.14 + eyeWide * 0.06,
  ];
  return vec.length === FEATURE_DIM ? vec : vec.slice(0, FEATURE_DIM);
}

/**
 * High-sensitivity Composite Blending expression extractor combining:
 * 1. MediaPipe's 52 ARKit neural blendshapes (Duchenne cheekSquint, dimple, stretch, smile)
 * 2. Head-aligned 3D Euclidean geometry & lip contortion relative to actor baseline
 * 3. Optional online-trained personal Ridge Regression classifier for the current actor
 */
export function extractExpressionFromResult(
  categories: { categoryName: string; score: number }[],
  landmarks?: { x: number; y: number; z: number }[],
  mirrorEyes: boolean = true,
  baseline: GeometricBaseline = DEFAULT_BASELINE,
  trainedModel?: TrainedEmotionModel | null,
  jawHysteresisOpen: boolean = false
): {
  expression: LiveExpression;
  features: number[];
  aiPrediction: EmotionPrediction | null;
  geo: RawGeometricMetrics | null;
  nextJawOpenState: boolean;
} {
  const catMap = new Map<string, number>();
  for (const c of categories) {
    catMap.set(c.categoryName, c.score);
  }
  const score = (name: string) => catMap.get(name) ?? 0;

  const geo = landmarks && landmarks.length > 454 ? computeHeadAlignedGeometry(landmarks) : null;
  const features = buildCompositeFeatureVector(score, geo);

  let geoJaw = 0;
  let geoSmile = 0;
  let geoWide = 0;
  let geoPucker = 0;
  let geoBlinkL = 0;
  let geoBlinkR = 0;
  let geoEyeWide = 0;
  let geoBrow = 0;
  let geoBrowDown = 0;
  let lipLiftLeft = 0;
  let lipLiftRight = 0;
  let lipTwist = 0;
  let lipProtrusion = 0;
  let lipContortion = 0;

  if (geo) {
    // Auto-seeded baseline stays <= 0.052 unless actor explicitly calibrated fuller lips via Lip Closed.
    const restLipGap = baseline.lipsCalibrated
      ? baseline.lipGapRatio
      : Math.min(0.052, baseline.lipGapRatio);
    const lipSpan = Math.max(0.065, baseline.openLipGapRatio - restLipGap);
    const lipGapDelta = Math.max(0, geo.lipGapRatio - restLipGap);
    const restArea = baseline.lipsCalibrated
      ? baseline.lipAreaRatio
      : Math.min(0.025, baseline.lipAreaRatio);
    const areaSpan = Math.max(0.028, baseline.openLipAreaRatio - restArea);
    const areaOpen = clamp01((geo.lipAreaRatio - restArea - areaSpan * 0.08) / areaSpan);
    const gapOpen = clamp01((lipGapDelta - lipSpan * 0.08) / lipSpan);
    geoJaw = Math.max(gapOpen, areaOpen * 0.92);

    // Composite geometric smile gated by REAL corner lift so vertical jaw opening never fakes a smile
    const widthDelta = clamp01((geo.mouthRatio - baseline.mouthRatio - 0.012) / 0.085);
    const liftDelta = clamp01((geo.cornerLift - baseline.cornerLift - 0.01) / 0.072);
    const cheekPullDelta = clamp01((baseline.cheekCornerRatio - geo.cheekCornerRatio - 0.012) / 0.068);
    const mar = geo.lipGapRatio / Math.max(0.18, geo.mouthRatio);
    const tallOpenMouth = mar > 0.34 && liftDelta < 0.22;
    const smileCornerGate = tallOpenMouth ? 0.15 : liftDelta < 0.08 ? 0.35 : 1.0;
    geoWide = widthDelta;
    geoSmile = clamp01((liftDelta * 0.52 + widthDelta * 0.30 + cheekPullDelta * 0.28) * smileCornerGate);

    // Independent left/right lip corner lift (catches smirks, sneers, unilateral contortions)
    const rawLiftL = clamp((geo.liftLeft - baseline.liftLeft) / 0.075, -1, 1);
    const rawLiftR = clamp((geo.liftRight - baseline.liftRight) / 0.075, -1, 1);
    lipLiftLeft = mirrorEyes ? rawLiftR : rawLiftL;
    lipLiftRight = mirrorEyes ? rawLiftL : rawLiftR;

    // Horizontal lip twist / shift relative to philtrum midline
    const rawTwist = clamp((geo.lipTwist - baseline.lipTwist) / 0.14, -1, 1);
    lipTwist = mirrorEyes ? -rawTwist : rawTwist;

    // Forward lip protrusion delta
    lipProtrusion = clamp01((geo.lipProtrusion - baseline.lipProtrusion - 0.01) / 0.12);

    geoPucker = clamp01(
      Math.max((baseline.mouthRatio - geo.mouthRatio - 0.012) / 0.085, lipProtrusion * 0.85)
    );

    const restEarL = Math.max(0.16, baseline.eyesCalibrated && baseline.earL ? baseline.earL : baseline.ear);
    const restEarR = Math.max(0.16, baseline.eyesCalibrated && baseline.earR ? baseline.earR : baseline.ear);
    const restEar = (restEarL + restEarR) * 0.5;
    const earToBlink = (ear: number, rest: number) =>
      clamp01((rest * 0.89 - ear) / (rest * 0.39));
    const rawGeoL = earToBlink(geo.earL, restEarL);
    const rawGeoR = earToBlink(geo.earR, restEarR);
    geoBlinkL = mirrorEyes ? rawGeoR : rawGeoL;
    geoBlinkR = mirrorEyes ? rawGeoL : rawGeoR;
    geoEyeWide = clamp01((geo.earAvg - restEar * 1.12) / 0.095);

    geoBrow = clamp01((geo.browGapRatio - baseline.browGapRatio - 0.01) / 0.095);
    geoBrowDown = clamp01((baseline.browPinchRatio - geo.browPinchRatio - 0.01) / 0.085);

    lipContortion = clamp01(
      Math.max(
        geo.structure.lips.contortion,
        Math.abs(lipLiftLeft - lipLiftRight) * 0.9 + Math.abs(lipTwist) * 0.75 + lipProtrusion * 0.4
      )
    );
  }

  // --- Neural ARKit-52 composite signals ---
  // Moderate mouthClose weight so held open vowels ("OO", "OH", "AH") never collapse the jaw
  const rawJaw = Math.max(0, score('jawOpen') - score('mouthClose') * 0.36);
  const neuralJaw = rawJaw < 0.07 ? 0 : clamp01(Math.pow((rawJaw - 0.07) / 0.48, 0.85));

  const smileL = score('mouthSmileLeft');
  const smileR = score('mouthSmileRight');
  const smileBase = Math.max(smileL, smileR) * 0.62 + ((smileL + smileR) * 0.5) * 0.38;
  const cheekSquint = (score('cheekSquintLeft') + score('cheekSquintRight')) * 0.5;
  const dimple = (score('mouthDimpleLeft') + score('mouthDimpleRight')) * 0.5;
  const upperUp = (score('mouthUpperUpLeft') + score('mouthUpperUpRight')) * 0.5;
  const stretch = (score('mouthStretchLeft') + score('mouthStretchRight')) * 0.5;
  const frown = (score('mouthFrownLeft') + score('mouthFrownRight')) * 0.5;

  const rawNeuralSmile = Math.max(
    0,
    smileBase * 1.5 + cheekSquint * 0.55 + dimple * 0.4 + upperUp * 0.16 - frown * 0.55
  );
  const neuralSmile = blendCurve(rawNeuralSmile, 0.03, 0.72, 1.18);
  const neuralStretch = blendCurve(stretch, 0.035, 0.75, 1.5);

  const neuralLiftL = clamp((mirrorEyes ? smileR : smileL) * 1.45 - frown * 0.7, -1, 1);
  const neuralLiftR = clamp((mirrorEyes ? smileL : smileR) * 1.45 - frown * 0.7, -1, 1);
  lipLiftLeft = clamp(lipLiftLeft * 0.45 + neuralLiftL * 0.55, -1, 1);
  lipLiftRight = clamp(lipLiftRight * 0.45 + neuralLiftR * 0.55, -1, 1);

  const neuralTwist = clamp(
    (score('mouthRight') - score('mouthLeft')) * (mirrorEyes ? -1.4 : 1.4),
    -1,
    1
  );
  if (Math.abs(neuralTwist) > Math.abs(lipTwist)) lipTwist = neuralTwist;

  const rawPucker = Math.max(score('mouthPucker'), score('mouthFunnel') * 0.92);
  const neuralPucker = blendCurve(rawPucker, 0.04, 0.78, 1.48);

  const rawBrowRaise = Math.max(
    score('browInnerUp'),
    (score('browOuterUpLeft') + score('browOuterUpRight')) * 0.5
  );
  const neuralBrow = blendCurve(rawBrowRaise, 0.03, 0.76, 1.9);

  const rawBrowDown = (score('browDownLeft') + score('browDownRight')) * 0.5;
  const neuralBrowDown = blendCurve(rawBrowDown, 0.04, 0.78, 1.75);

  // Crisp blink curve: resting open eyes stay clean at 0%, rapid 30fps blinks reach full 100% closure
  const mapBlink = (v: number) =>
    clamp01(v < 0.075 ? 0 : Math.pow((v - 0.075) / 0.29, 0.86));
  const shapeL = mapBlink(score('eyeBlinkLeft'));
  const shapeR = mapBlink(score('eyeBlinkRight'));
  const neuralWide = clamp01(
    ((score('eyeWideLeft') + score('eyeWideRight')) * 0.5 - 0.06) / 0.36
  );

  // --- Composite Blending: continuous proportional jaw/lip openness ---
  // Smoothly maps resting-closed (0), slightly-parted/halfway (0.15..0.65), and wide-open (0.7..1.0)
  // without binary snapping so intermediate poses hold naturally and accurately.
  let nextJawOpenState = jawHysteresisOpen;
  let jawOpen = 0;
  let lipInnerGap = 0;
  const jawGain = clamp(baseline.jawGain ?? 0.92, 0.3, 2.2);
  const restGapFloor = clamp(baseline.restGapFloor ?? 0.08, 0, 0.42);
  if (geo) {
    const restLipGap = baseline.lipsCalibrated
      ? baseline.lipGapRatio
      : Math.min(0.052, baseline.lipGapRatio);
    const lipSpan = Math.max(0.065, baseline.openLipGapRatio - restLipGap);
    const jawSpan = Math.max(0.24, baseline.openRawJaw - 0.05);
    const lipGapDelta = Math.max(0, geo.lipGapRatio - restLipGap);
    const restArea = baseline.lipsCalibrated
      ? baseline.lipAreaRatio
      : Math.min(0.025, baseline.lipAreaRatio);
    const areaSpan = Math.max(0.028, baseline.openLipAreaRatio - restArea);
    const areaDelta = Math.max(0, geo.lipAreaRatio - restArea);

    lipInnerGap = clamp01(Math.max(lipGapDelta / lipSpan, (areaDelta / areaSpan) * 0.92));

    // Proportional continuous curve starting smoothly above restGapFloor
    const softFloor = baseline.lipsCalibrated ? restGapFloor * 0.75 : Math.max(0.11, restGapFloor);
    const gProportional = clamp01(
      (lipInnerGap - softFloor) / Math.max(0.2, 1 - softFloor)
    );
    const nProportional = rawJaw < 0.06 ? 0 : clamp01((rawJaw - 0.06) / jawSpan);
    // Physical inner-lip separation leads (immune to ARKit overshoot), blended lightly with neural jaw
    const rawCombined = clamp01(gProportional * 0.74 + nProportional * 0.26);
    const scaledOpen = clamp01(rawCombined * jawGain);

    // Wide hysteresis band ONLY drives the open/closed status flag & soft zero gate
    const openGapFrac = clamp(baseline.openGapFrac ?? 0.2, 0.06, 0.65);
    const closeGapFrac = clamp(baseline.closeGapFrac ?? 0.08, 0.01, Math.max(0.03, openGapFrac - 0.04));
    const openAreaFrac = clamp(baseline.openAreaFrac ?? 0.22, 0.06, 0.65);
    const closeAreaFrac = clamp(baseline.closeAreaFrac ?? 0.09, 0.01, Math.max(0.03, openAreaFrac - 0.04));
    const openRawJawGate = clamp(baseline.openRawJawGate ?? 0.22, 0.08, 0.65);
    const closeRawJawGate = clamp(baseline.closeRawJawGate ?? 0.09, 0.02, Math.max(0.04, openRawJawGate - 0.04));

    const openGapThreshold = baseline.lipsCalibrated ? lipSpan * openGapFrac : 0.028;
    const closeGapThreshold = baseline.lipsCalibrated ? lipSpan * closeGapFrac : 0.011;
    const openAreaThreshold = baseline.lipsCalibrated ? areaSpan * openAreaFrac : 0.014;
    const closeAreaThreshold = baseline.lipsCalibrated ? areaSpan * closeAreaFrac : 0.005;

    if (!jawHysteresisOpen) {
      if (
        lipGapDelta > openGapThreshold ||
        areaDelta > openAreaThreshold ||
        scaledOpen > Math.max(0.12, restGapFloor + 0.06) ||
        (rawJaw > openRawJawGate && (lipGapDelta > closeGapThreshold || areaDelta > closeAreaThreshold))
      ) {
        nextJawOpenState = true;
      }
    } else {
      const lipsSealed = lipGapDelta < closeGapThreshold && areaDelta < closeAreaThreshold;
      if (lipsSealed && rawJaw < closeRawJawGate && scaledOpen < 0.05) {
        nextJawOpenState = false;
      } else if (score('mouthClose') > 0.5 && lipsSealed && scaledOpen < 0.08) {
        nextJawOpenState = false;
      }
    }

    jawOpen = scaledOpen < 0.035 && !nextJawOpenState ? 0 : scaledOpen;
  } else {
    nextJawOpenState = jawHysteresisOpen ? rawJaw > 0.08 : rawJaw > 0.2;
    jawOpen = clamp01(neuralJaw * jawGain);
    lipInnerGap = jawOpen;
  }

  let pucker = clamp01(neuralPucker * 0.62 + geoPucker * 0.38 + Math.max(neuralPucker, geoPucker) * 0.2);

  // Separate Closed Smile vs. Mouth Open orthogonally using Mouth Aspect Ratio (MAR)
  const marLive = geo ? geo.lipGapRatio / Math.max(0.18, geo.mouthRatio) : jawOpen * 0.7;
  const neuralSmileGate =
    jawOpen > 0.32 && marLive > 0.36 && smileBase < 0.22 ? 0.35 : 1.0;
  const smileBlend = neuralSmile * neuralSmileGate * 0.62 + geoSmile * 0.38;
  let smile = clamp01(
    Math.max(smileBlend, neuralSmile * neuralSmileGate * 0.92, geoSmile * 0.88) - pucker * 0.32
  );
  // Closed-mouth smile damping: horizontal grin with sealed/flat lips never flaps the jaw open
  if (smile > 0.28 && marLive < 0.20 && rawJaw < 0.16 && lipInnerGap < 0.26) {
    jawOpen = 0;
    nextJawOpenState = false;
  } else if (smile > 0.32 && marLive < 0.24 && rawJaw < 0.22) {
    jawOpen *= 0.42;
  }
  const cheekRaise = clamp01(Math.max(cheekSquint * 1.65, smile * 0.72));

  let browRaise = clamp01(Math.max(neuralBrow * 0.6 + geoBrow * 0.4, neuralBrow * 0.9, geoBrow * 0.85));
  let browDown = clamp01(
    Math.max(neuralBrowDown * 0.6 + geoBrowDown * 0.4, neuralBrowDown * 0.9, neuralBrowDown * 0.82)
  );

  let blinkLeft = clamp01(Math.max(mirrorEyes ? shapeR : shapeL, geoBlinkL));
  let blinkRight = clamp01(Math.max(mirrorEyes ? shapeL : shapeR, geoBlinkR));
  let blink = clamp01(
    Math.max((blinkLeft + blinkRight) * 0.5, Math.max(blinkLeft, blinkRight) * 0.82)
  );
  const eyeWide = clamp01(Math.max(neuralWide, geoEyeWide));

  // --- Blend in the actor's personalized online-trained AI calibration model ---
  const upperBow = geo ? clamp(geo.structure.lips.upperBow * 8, -1, 1) : 0;
  let weirdFace = clamp01(
    Math.max(
      lipContortion * 0.85,
      Math.abs(lipLiftLeft - lipLiftRight) * 0.9 + Math.abs(lipTwist) * 0.75 + browDown * 0.25 - smile * 0.4
    )
  );

  const aiPrediction = predictEmotions(trainedModel ?? null, features);
  if (aiPrediction && trainedModel) {
    const fuse = (baseVal: number, label: keyof EmotionPrediction) => {
      const w = getLabelBlendWeight(trainedModel, label);
      if (w <= 0) return baseVal;
      return clamp01(baseVal * (1 - w) + aiPrediction[label] * w);
    };

    // Preserve true proportional openness — never pull down a parted mouth to 0 or inflate halfway holds
    const physicallyOpen = lipInnerGap > 0.24 || geoJaw > 0.24;
    const neutralSuppression =
      !physicallyOpen && getLabelBlendWeight(trainedModel, 'neutral') > 0 && aiPrediction.neutral > 0.78
        ? 1 - (aiPrediction.neutral - 0.78) * 1.2
        : 1;

    smile = clamp01(fuse(smile, 'smile') * neutralSuppression);
    weirdFace = clamp01(fuse(weirdFace, 'weirdFace') * neutralSuppression);
    jawOpen = clamp01(
      (nextJawOpenState || jawOpen > 0.05)
        ? fuse(jawOpen, 'jawOpen') * neutralSuppression
        : 0
    );
    browRaise = clamp01(fuse(browRaise, 'browRaise') * neutralSuppression);
    browDown = clamp01(fuse(browDown, 'browDown') * neutralSuppression);
    pucker = clamp01(fuse(pucker, 'pucker') * neutralSuppression);

    // Speech vs. Weird-Face gate: ONLY damp jaw when the actor explicitly trained Weird Face
    // AND the mouth is not physically held open.
    const wWeird = getLabelBlendWeight(trainedModel, 'weirdFace');
    if (
      wWeird > 0 &&
      aiPrediction.weirdFace > 0.65 &&
      aiPrediction.weirdFace > aiPrediction.jawOpen + 0.18 &&
      lipInnerGap < 0.32 &&
      geoJaw < 0.32
    ) {
      const damp = clamp01(1 - (aiPrediction.weirdFace - 0.65) * 1.3);
      jawOpen = clamp01(jawOpen * Math.max(0.25, damp));
    }

    const wBlink = getLabelBlendWeight(trainedModel, 'blink');
    if (wBlink > 0) {
      const aiBlink = aiPrediction.blink;
      blink = clamp01(blink * (1 - wBlink) + aiBlink * wBlink);
      blinkLeft = clamp01(Math.max(blinkLeft * (1 - wBlink * 0.5), aiBlink * wBlink));
      blinkRight = clamp01(Math.max(blinkRight * (1 - wBlink * 0.5), aiBlink * wBlink));
    }
  }

  const mouthWide = clamp01(Math.max(smile, neuralStretch * 0.9, geoWide * 0.85));

  // --- Iris Eye Gaze + Facial Muscle Channels (independent brows, cheek squint, nose sneer, jaw shift) ---
  const neuralGazeRight =
    (score('eyeLookOutRight') + score('eyeLookInLeft')) * 0.5;
  const neuralGazeLeft =
    (score('eyeLookOutLeft') + score('eyeLookInRight')) * 0.5;
  const neuralGazeX = clamp((neuralGazeRight - neuralGazeLeft) * 1.45, -1, 1);
  const neuralGazeUp = (score('eyeLookUpLeft') + score('eyeLookUpRight')) * 0.5;
  const neuralGazeDown = (score('eyeLookDownLeft') + score('eyeLookDownRight')) * 0.5;
  const neuralGazeY = clamp((neuralGazeUp - neuralGazeDown) * 1.55, -1, 1);

  const rawGeoGazeX = geo ? (mirrorEyes ? -geo.gazeX : geo.gazeX) : 0;
  const rawGeoGazeY = geo ? geo.gazeY : 0;
  // Blend iris landmarks (0.66) with ARKit eyeLook (0.34), subtract calibrated center offset
  const lidOpenFactor = clamp01(1 - Math.max(blinkLeft, blinkRight) * 1.35);
  const rawBlendedX = (geo ? rawGeoGazeX * 0.66 + neuralGazeX * 0.34 : neuralGazeX) - (baseline.eyeGazeX0 ?? 0);
  const rawBlendedY = (geo ? rawGeoGazeY * 0.62 + neuralGazeY * 0.38 : neuralGazeY) - (baseline.eyeGazeY0 ?? 0);
  const deadGaze = (v: number) => (Math.abs(v) < 0.03 ? 0 : v);
  const gazeX = clamp(
    deadGaze(rawBlendedX) * (0.28 + lidOpenFactor * 0.72),
    -1,
    1
  );
  const gazeY = clamp(
    deadGaze(rawBlendedY) * lidOpenFactor,
    -1,
    1
  );

  const rawBrowL = clamp01(
    Math.max(
      blendCurve(Math.max(score('browInnerUp') * 0.85, score('browOuterUpLeft')), 0.03, 0.78, 1.85),
      geo ? clamp01((geo.browGapL - baseline.browGapRatio - 0.01) / 0.095) : 0
    )
  );
  const rawBrowR = clamp01(
    Math.max(
      blendCurve(Math.max(score('browInnerUp') * 0.85, score('browOuterUpRight')), 0.03, 0.78, 1.85),
      geo ? clamp01((geo.browGapR - baseline.browGapRatio - 0.01) / 0.095) : 0
    )
  );
  const browRaiseLeft = mirrorEyes ? rawBrowR : rawBrowL;
  const browRaiseRight = mirrorEyes ? rawBrowL : rawBrowR;

  const sqL = blendCurve(score('cheekSquintLeft'), 0.04, 0.78, 1.45);
  const sqR = blendCurve(score('cheekSquintRight'), 0.04, 0.78, 1.45);
  const cheekSquintLeft = mirrorEyes ? sqR : sqL;
  const cheekSquintRight = mirrorEyes ? sqL : sqR;

  const noseSneer = blendCurve(
    Math.max(score('noseSneerLeft'), score('noseSneerRight')),
    0.04,
    0.8,
    1.55
  );
  const jawShift = clamp(
    (score('jawRight') - score('jawLeft')) * (mirrorEyes ? -1.4 : 1.4),
    -1,
    1
  );

  // Precise ARKit lip posture, tongue, cheek & jaw channels
  const mouthFunnel = blendCurve(score('mouthFunnel'), 0.04, 0.78, 1.5);
  const mouthPress = blendCurve(
    (score('mouthPressLeft') + score('mouthPressRight')) * 0.5,
    0.04,
    0.78,
    1.55
  );
  const mouthRollUpper = blendCurve(score('mouthRollUpper'), 0.04, 0.78, 1.65);
  const mouthRollLower = blendCurve(score('mouthRollLower'), 0.04, 0.78, 1.65);
  const mouthRoll = Math.max(mouthRollLower, mouthRollUpper * 0.92);
  const mouthShrugUpper = blendCurve(score('mouthShrugUpper'), 0.04, 0.78, 1.55);
  const mouthShrugLower = blendCurve(score('mouthShrugLower'), 0.04, 0.78, 1.55);
  const upperUpL = blendCurve(score('mouthUpperUpLeft'), 0.04, 0.78, 1.6);
  const upperUpR = blendCurve(score('mouthUpperUpRight'), 0.04, 0.78, 1.6);
  const mouthUpperUp = clamp01((upperUpL + upperUpR) * 0.5);
  const lowerDnL = blendCurve(score('mouthLowerDownLeft'), 0.04, 0.78, 1.6);
  const lowerDnR = blendCurve(score('mouthLowerDownRight'), 0.04, 0.78, 1.6);
  const mouthLowerDown = clamp01((lowerDnL + lowerDnR) * 0.5);
  const rawStrL = blendCurve(score('mouthStretchLeft'), 0.035, 0.76, 1.55);
  const rawStrR = blendCurve(score('mouthStretchRight'), 0.035, 0.76, 1.55);
  const mouthStretchLeft = mirrorEyes ? rawStrR : rawStrL;
  const mouthStretchRight = mirrorEyes ? rawStrL : rawStrR;
  const tongueOut = blendCurve(score('tongueOut'), 0.05, 0.8, 1.65);
  const cheekPuff = blendCurve(score('cheekPuff'), 0.05, 0.8, 1.55);
  const jawForward = blendCurve(score('jawForward'), 0.05, 0.82, 1.55);
  const sneerL = blendCurve(score('noseSneerLeft'), 0.04, 0.8, 1.55);
  const sneerR = blendCurve(score('noseSneerRight'), 0.04, 0.8, 1.55);
  const sneerViewL = mirrorEyes ? sneerR : sneerL;
  const sneerViewR = mirrorEyes ? sneerL : sneerR;

  // Compute rest-face recognition directly against the user's learned baseline
  const maxLipActivity = Math.max(
    jawOpen,
    smile,
    pucker,
    mouthFunnel,
    mouthPress,
    mouthRoll,
    mouthShrugUpper,
    mouthShrugLower,
    mouthUpperUp,
    mouthLowerDown,
    mouthStretchLeft,
    mouthStretchRight,
    tongueOut,
    cheekPuff,
    jawForward,
    Math.abs(lipTwist),
    Math.abs(jawShift),
    Math.abs(lipLiftLeft) * 0.8,
    Math.abs(lipLiftRight) * 0.8
  );
  const maxUpperActivity = Math.max(browRaise, browDown, eyeWide, noseSneer);
  const isRestingFace = maxLipActivity < 0.14 && maxUpperActivity < 0.18;

  // Classify 25+ distinct CLOSED-mouth, OPEN-mouth, and REST postures accurately
  const smirkDiff = lipLiftLeft - lipLiftRight;
  const snarlDiff = (sneerViewL + (mirrorEyes ? upperUpR : upperUpL)) - (sneerViewR + (mirrorEyes ? upperUpL : upperUpR));
  const isOpen = jawOpen >= 0.14 || (nextJawOpenState && jawOpen >= 0.08);
  let mouthShape = isOpen ? 'Open · Parted' : isRestingFace ? 'Rest · Neutral' : 'Closed · Neutral';
  if (isOpen) {
    if (tongueOut > 0.28) {
      mouthShape = 'Open · Tongue Out';
    } else if (Math.abs(lipTwist) > 0.30) {
      mouthShape = 'Open · Twist';
    } else if (smile > 0.36 && cheekSquint > 0.28 && jawOpen > 0.32) {
      mouthShape = 'Open · Laugh';
    } else if (jawOpen > 0.58 && (browRaise > 0.28 || eyeWide > 0.26)) {
      mouthShape = 'Open · Gasp / Shock';
    } else if (noseSneer > 0.32 && mouthUpperUp > 0.28) {
      mouthShape = 'Open · Snarl';
    } else if (smile > 0.36 && (mouthUpperUp > 0.26 || mouthLowerDown > 0.24) && marLive < 0.45) {
      mouthShape = 'Open · Toothy Grin';
    } else if (smile > 0.28 && marLive < 0.44) {
      mouthShape = 'Open · Smile';
    } else if (mouthFunnel > 0.36 && jawOpen > 0.28) {
      mouthShape = 'Open · Funnel AW';
    } else if (mouthFunnel > 0.26 || (pucker > 0.30 && jawOpen > 0.18)) {
      mouthShape = 'Open · Round O';
    } else if (mouthWide > 0.30 && smile < 0.34 && marLive < 0.42) {
      mouthShape = 'Open · Wide EE';
    } else if (jawForward > 0.34) {
      mouthShape = 'Open · Jaw Forward';
    } else if (jawOpen > 0.44) {
      mouthShape = 'Open · AH';
    } else if (lipProtrusion > 0.32 || mouthShrugUpper > 0.38) {
      mouthShape = 'Open · Pout';
    } else {
      mouthShape = 'Open · Parted';
    }
  } else {
    if (tongueOut > 0.28) {
      mouthShape = 'Closed · Tongue Out';
    } else if (cheekPuff > 0.28) {
      mouthShape = 'Closed · Cheek Puff';
    } else if (mouthRollUpper > 0.32 && mouthRollLower > 0.32) {
      mouthShape = 'Closed · Double Tuck';
    } else if (mouthRollUpper > 0.34) {
      mouthShape = 'Closed · Upper Tuck';
    } else if (mouthRollLower > 0.30) {
      mouthShape = 'Closed · Tuck FV';
    } else if (mouthPress > 0.32) {
      mouthShape = 'Closed · Press MBP';
    } else if (Math.abs(lipTwist) > 0.30) {
      mouthShape = 'Closed · Twist';
    } else if (jawForward > 0.34) {
      mouthShape = 'Closed · Jaw Forward';
    } else if (pucker > 0.36) {
      mouthShape = 'Closed · Kiss OO';
    } else if (mouthShrugLower > 0.34 || (mouthShrugUpper > 0.34 && lipProtrusion > 0.22)) {
      mouthShape = 'Closed · Pout / Shrug';
    } else if (Math.abs(snarlDiff) > 0.45 && noseSneer > 0.26) {
      mouthShape = snarlDiff > 0 ? 'Closed · Snarl L' : 'Closed · Snarl R';
    } else if (Math.abs(smirkDiff) > 0.24 && Math.max(lipLiftLeft, lipLiftRight) > 0.20) {
      mouthShape = smirkDiff > 0 ? 'Closed · Smirk L' : 'Closed · Smirk R';
    } else if (smile > 0.55 && mouthWide > 0.45) {
      mouthShape = 'Closed · Wide Grin';
    } else if (smile > 0.24) {
      mouthShape = 'Closed · Smile';
    } else if (lipProtrusion > 0.30) {
      mouthShape = 'Closed · Pout';
    } else if (lipLiftLeft < -0.20 && lipLiftRight < -0.20) {
      mouthShape = 'Closed · Frown';
    } else if (isRestingFace) {
      mouthShape = 'Rest · Neutral';
    } else {
      mouthShape = 'Closed · Neutral';
    }
  }

  return {
    expression: {
      frame: {
        jawOpen: round2(jawOpen),
        mouthWide: round2(mouthWide),
        browRaise: round2(browRaise),
        blink: round2(blink),
      },
      pucker: round2(pucker),
      browDown: round2(browDown),
      smile: round2(smile),
      cheekRaise: round2(cheekRaise),
      lipLiftLeft: round2(lipLiftLeft),
      lipLiftRight: round2(lipLiftRight),
      lipTwist: round2(lipTwist),
      lipProtrusion: round2(lipProtrusion),
      lipContortion: round2(lipContortion),
      upperBow: round2(upperBow),
      weirdFace: round2(weirdFace),
      blinkLeft: round2(blinkLeft),
      blinkRight: round2(blinkRight),
      eyeWide: round2(eyeWide),
      jawLockedOpen: nextJawOpenState,
      lipInnerGap: round2(lipInnerGap),
      gazeX: round2(gazeX),
      gazeY: round2(gazeY),
      browRaiseLeft: round2(browRaiseLeft),
      browRaiseRight: round2(browRaiseRight),
      cheekSquintLeft: round2(cheekSquintLeft),
      cheekSquintRight: round2(cheekSquintRight),
      noseSneer: round2(noseSneer),
      jawShift: round2(jawShift),
      mouthFunnel: round2(mouthFunnel),
      mouthPress: round2(mouthPress),
      mouthRoll: round2(mouthRoll),
      mouthRollUpper: round2(mouthRollUpper),
      mouthRollLower: round2(mouthRollLower),
      mouthShrugUpper: round2(mouthShrugUpper),
      mouthShrugLower: round2(mouthShrugLower),
      mouthUpperUp: round2(mouthUpperUp),
      mouthLowerDown: round2(mouthLowerDown),
      mouthStretchLeft: round2(mouthStretchLeft),
      mouthStretchRight: round2(mouthStretchRight),
      tongueOut: round2(tongueOut),
      cheekPuff: round2(cheekPuff),
      jawForward: round2(jawForward),
      isRestingFace,
      restConfidence: baseline.calibrated || baseline.lipsCalibrated ? 1 : 0,
      mouthShape,
    },
    features,
    aiPrediction,
    geo,
    nextJawOpenState,
  };
}

/** Converts MediaPipe's 478 normalized face landmarks into Kumsenye's HeadLandmarks format. */
function mapLandmarksToHeadPreset(
  pts: { x: number; y: number; z: number }[]
): HeadLandmarks | null {
  if (pts.length < 400) return null;

  const avg = (indices: number[]) => {
    let sx = 0;
    let sy = 0;
    for (const i of indices) {
      sx += pts[i].x;
      sy += pts[i].y;
    }
    return { x: round3(sx / indices.length), y: round3(sy / indices.length) };
  };

  const leftEye = avg([33, 133, 159, 145]);
  const rightEye = avg([362, 263, 386, 374]);
  const leftBrow = avg([70, 63, 105, 66, 107]);
  const rightBrow = avg([336, 296, 334, 293, 300]);
  const mouthLeft = pts[61];
  const mouthRight = pts[291];
  const lipUpper = pts[13];
  const lipLower = pts[14];
  const chin = pts[152];
  const jawLeft = pts[172];
  const jawRight = pts[397];

  const mouthCenter = {
    x: round3((mouthLeft.x + mouthRight.x + lipUpper.x + lipLower.x) / 4),
    y: round3((lipUpper.y + lipLower.y) / 2),
  };
  const mouthHalfWidth = round3(
    Math.max(0.035, Math.hypot(mouthRight.x - mouthLeft.x, mouthRight.y - mouthLeft.y) * 0.5)
  );
  const mouthAngleRad = round3(
    Math.atan2(mouthRight.y - mouthLeft.y, mouthRight.x - mouthLeft.x)
  );
  const jawHalfWidth = round3(
    Math.max(0.08, Math.abs(jawRight.x - jawLeft.x) * 0.52)
  );

  return {
    leftEye,
    rightEye,
    browY: round3((leftBrow.y + rightBrow.y) / 2),
    mouthCenter,
    mouthHalfWidth,
    chinY: round3(chin.y),
    jawHalfWidth,
    mouthAngleRad,
  };
}

let cachedVisionPromise: Promise<typeof import('@mediapipe/tasks-vision')> | null = null;

async function getVision() {
  if (!cachedVisionPromise) {
    cachedVisionPromise = import('@mediapipe/tasks-vision');
  }
  return cachedVisionPromise;
}

const WASM_URL_LOCAL = '/mediapipe/wasm';
const WASM_URL_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/**
 * Fast histogram-stretch pre-pass for dim webcam rooms (zero external libraries).
 * Stretches the 3rd→97th percentile luminance range across 0..255 so lip corners,
 * teeth, and eyelids remain crisp for MediaPipe in shadow.
 */
function enhanceLowLightFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  tw: number,
  th: number
): void {
  ctx.drawImage(video, 0, 0, tw, th);
  const img = ctx.getImageData(0, 0, tw, th);
  const d = img.data;
  const hist = new Uint32Array(256);

  // Sample ONLY the center 60% where the actor's face sits (ignores bright ceiling lamps/windows)
  const x0 = Math.floor(tw * 0.2);
  const x1 = Math.ceil(tw * 0.8);
  const y0 = Math.floor(th * 0.15);
  const y1 = Math.ceil(th * 0.85);
  let sampleTotal = 0;
  for (let y = y0; y < y1; y += 2) {
    const row = y * tw * 4;
    for (let x = x0; x < x1; x += 2) {
      const i = row + x * 4;
      const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      hist[lum] += 1;
      sampleTotal += 1;
    }
  }
  if (sampleTotal < 16) {
    ctx.putImageData(img, 0, 0);
    return;
  }

  const lowTarget = sampleTotal * 0.04;
  const highTarget = sampleTotal * 0.96;
  let acc = 0;
  let pLow = 0;
  let pHigh = 255;
  for (let i = 0; i < 256; i += 1) {
    acc += hist[i];
    if (acc >= lowTarget) {
      pLow = i;
      break;
    }
  }
  acc = 0;
  for (let i = 255; i >= 0; i -= 1) {
    acc += hist[i];
    if (acc >= sampleTotal - highTarget) {
      pHigh = i;
      break;
    }
  }

  const span = Math.max(48, pHigh - pLow);
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const norm = clamp01((i - pLow) / span);
    lut[i] = Math.round(clamp(Math.pow(norm, 0.72) * 248, 0, 255));
  }
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Creates a high-sensitivity MediaPipe FaceLandmarker with dual-pass dim-light
 * recovery, monotonic timestamp enforcement, low confidence gates (0.12),
 * composite ARKit-52 + 3D bone/lip geometry, and safe baseline auto-seeding.
 */
export async function createFaceTracker(
  mode: 'VIDEO' | 'IMAGE' = 'VIDEO',
  mirrorEyes: boolean = true
): Promise<MediaPipeFaceTracker> {
  const vision = await getVision();
  let fileset;
  try {
    fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL_LOCAL);
  } catch {
    fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL_CDN);
  }

  const commonOpts = {
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false, // computed faster from landmarks — cuts per-frame allocation latency
    runningMode: mode,
    numFaces: 1,
    minFaceDetectionConfidence: 0.14,
    minFacePresenceConfidence: 0.14,
    minTrackingConfidence: 0.14,
  };

  const landmarker = await withQuietTfliteInfo(async () => {
    try {
      return await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        ...commonOpts,
      });
    } catch {
      return await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        ...commonOpts,
      });
    }
  });

  const enhanceCanvas = document.createElement('canvas');
  const enhanceCtx = enhanceCanvas.getContext('2d', { willReadFrequently: true });
  const lumaCanvas = document.createElement('canvas');
  lumaCanvas.width = 24;
  lumaCanvas.height = 18;
  const lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });

  let frameTick = 0;
  let lastAvgLuma = 128;
  let lastTimestampMs = -1;
  const savedLips = loadSavedLipBaseline();
  let baseline: GeometricBaseline = savedLips
    ? { ...DEFAULT_BASELINE, ...savedLips }
    : { ...DEFAULT_BASELINE };
  let lastGeo: RawGeometricMetrics | null = null;
  let lastRawJaw = 0;
  let warmupFrames = 0;
  let preferEnhanced = false;
  let missStreak = 0;
  let jawHysteresisOpen = false;
  let openStreak = 0;
  let closeStreak = 0;
  let heldJawValue = 0;

  let prevBlinkPeakL = 0;
  let prevBlinkPeakR = 0;
  let lastRawGazeX = 0;
  let lastRawGazeY = 0;
  let calmFrameCount = baseline.calibrated || baseline.lipsCalibrated ? 24 : 0;
  let prevCalmGeo: RawGeometricMetrics | null = null;

  // Snappy low-latency One-Euro adaptive filter bank (flat when still, near-instant on motion)
  const filters = {
    jawOpen: new OneEuroFilter(1.4, 5.2),
    mouthWide: new OneEuroFilter(1.8, 5.5),
    browRaise: new OneEuroFilter(1.4, 4.2),
    browRaiseLeft: new OneEuroFilter(1.4, 4.2),
    browRaiseRight: new OneEuroFilter(1.4, 4.2),
    blink: new OneEuroFilter(3.2, 11.0),
    blinkLeft: new OneEuroFilter(3.2, 11.0),
    blinkRight: new OneEuroFilter(3.2, 11.0),
    eyeWide: new OneEuroFilter(2.0, 5.8),
    gazeX: new OneEuroFilter(2.6, 9.5),
    gazeY: new OneEuroFilter(2.5, 9.0),
    smile: new OneEuroFilter(1.9, 5.5),
    cheekRaise: new OneEuroFilter(1.6, 4.5),
    cheekSquintLeft: new OneEuroFilter(1.6, 4.5),
    cheekSquintRight: new OneEuroFilter(1.6, 4.5),
    noseSneer: new OneEuroFilter(1.6, 4.5),
    jawShift: new OneEuroFilter(1.7, 5.0),
    mouthFunnel: new OneEuroFilter(1.8, 5.2),
    mouthPress: new OneEuroFilter(1.8, 5.2),
    mouthRoll: new OneEuroFilter(1.8, 5.2),
    mouthRollUpper: new OneEuroFilter(1.8, 5.2),
    mouthRollLower: new OneEuroFilter(1.8, 5.2),
    mouthShrugUpper: new OneEuroFilter(1.7, 5.0),
    mouthShrugLower: new OneEuroFilter(1.7, 5.0),
    mouthUpperUp: new OneEuroFilter(1.8, 5.2),
    mouthLowerDown: new OneEuroFilter(1.8, 5.2),
    mouthStretchLeft: new OneEuroFilter(1.8, 5.2),
    mouthStretchRight: new OneEuroFilter(1.8, 5.2),
    tongueOut: new OneEuroFilter(2.0, 6.0),
    cheekPuff: new OneEuroFilter(1.5, 4.4),
    jawForward: new OneEuroFilter(1.6, 4.8),
    pucker: new OneEuroFilter(1.8, 5.2),
    browDown: new OneEuroFilter(1.5, 4.0),
    lipLiftLeft: new OneEuroFilter(1.9, 5.5),
    lipLiftRight: new OneEuroFilter(1.9, 5.5),
    lipTwist: new OneEuroFilter(1.8, 5.2),
    lipProtrusion: new OneEuroFilter(1.6, 4.5),
    lipContortion: new OneEuroFilter(1.6, 4.5),
    upperBow: new OneEuroFilter(1.6, 4.5),
    weirdFace: new OneEuroFilter(1.5, 4.0),
    lipInnerGap: new OneEuroFilter(1.4, 5.0),
  };

  return {
    detectVideoFrame(video, timestampMs, boostLowLight = true, trainedModel = null) {
      frameTick += 1;
      if (lumaCtx && frameTick % 24 === 1) {
        lumaCtx.drawImage(video, 0, 0, 24, 18);
        const px = lumaCtx.getImageData(0, 0, 24, 18).data;
        let sum = 0;
        let cnt = 0;
        for (let y = 3; y < 15; y += 1) {
          for (let x = 5; x < 19; x += 1) {
            const i = (y * 24 + x) * 4;
            sum += px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
            cnt += 1;
          }
        }
        lastAvgLuma = cnt > 0 ? sum / cnt : 128;
        preferEnhanced = boostLowLight && lastAvgLuma < 72;
      }

      const drawEnhanced = () => {
        if (!enhanceCtx || video.videoWidth <= 0) return null;
        // 320px width = 4x fewer pixels in JS histogram pass -> drastically lower latency in dim rooms
        const tw = Math.min(320, video.videoWidth);
        const th = Math.max(1, Math.round((tw / video.videoWidth) * video.videoHeight));
        if (enhanceCanvas.width !== tw || enhanceCanvas.height !== th) {
          enhanceCanvas.width = tw;
          enhanceCanvas.height = th;
        }
        enhanceLowLightFrame(enhanceCtx, video, tw, th);
        return enhanceCanvas;
      };

      const nextTs = (candidate: number) => {
        const ts = candidate <= lastTimestampMs ? lastTimestampMs + 1 : candidate;
        lastTimestampMs = ts;
        return ts;
      };

      let primary: HTMLVideoElement | HTMLCanvasElement = video;
      if (preferEnhanced) {
        primary = drawEnhanced() ?? video;
      }

      let result = landmarker.detectForVideo(primary, nextTs(timestampMs));
      let landmarks = result.faceLandmarks?.[0];
      let cats = result.faceBlendshapes?.[0]?.categories ?? [];

      if (!landmarks && cats.length === 0 && boostLowLight) {
        const fallback = primary === video ? drawEnhanced() : video;
        if (fallback) {
          result = landmarker.detectForVideo(fallback, nextTs(timestampMs + 1));
          landmarks = result.faceLandmarks?.[0];
          cats = result.faceBlendshapes?.[0]?.categories ?? [];
          if (landmarks || cats.length > 0) {
            preferEnhanced = fallback !== video;
          }
        }
      }

      if (!landmarks && cats.length === 0) {
        missStreak += 1;
        return { landmarks: undefined, avgLuma: lastAvgLuma };
      }
      missStreak = 0;

      lastRawJaw = Math.max(
        0,
        (cats.find((c) => c.categoryName === 'jawOpen')?.score ?? 0) -
          (cats.find((c) => c.categoryName === 'mouthClose')?.score ?? 0) * 0.36
      );

      const extracted = extractExpressionFromResult(
        cats,
        landmarks,
        mirrorEyes,
        baseline,
        trainedModel,
        jawHysteresisOpen
      );

      // Asymmetric open/close debounce: blocks 1-frame resting noise spikes AND prevents mid-hold shut-offs
      const strongPhysicalOpen = extracted.expression.lipInnerGap > 0.35;
      if (extracted.nextJawOpenState) {
        closeStreak = 0;
        if (!jawHysteresisOpen) {
          openStreak += 1;
          if (openStreak >= 2 || strongPhysicalOpen) {
            jawHysteresisOpen = true;
            openStreak = 0;
          }
        }
      } else if (jawHysteresisOpen) {
        openStreak = 0;
        closeStreak += 1;
        if (closeStreak >= 3) {
          jawHysteresisOpen = false;
          closeStreak = 0;
        }
      } else {
        openStreak = 0;
        closeStreak = 0;
      }

      // Single-call adaptive One-Euro filter with pose hold-lock deadband
      // so the mouth holds STEADY at ANY position (closed, slightly parted, halfway, or wide open)
      const tsNow = lastTimestampMs;
      const e = extracted.expression;
      const rawTargetJaw = e.frame.jawOpen;
      const holdSnap = clamp(baseline.holdSnap ?? 0.045, 0.008, 0.14);
      if (Math.abs(rawTargetJaw - heldJawValue) >= holdSnap || rawTargetJaw === 0) {
        // Snap smoothly when moving deliberately, freeze tiny jitter when holding still
        heldJawValue = rawTargetJaw;
      }
      const targetJawVal = jawHysteresisOpen || heldJawValue > 0.04 ? heldJawValue : 0;
      // Track un-offset gaze for eye-center calibration + 1-frame micro-blink peak hold
      lastRawGazeX = e.gazeX + (baseline.eyeGazeX0 ?? 0);
      lastRawGazeY = e.gazeY + (baseline.eyeGazeY0 ?? 0);
      const heldBlinkL = Math.max(e.blinkLeft, prevBlinkPeakL * 0.65);
      const heldBlinkR = Math.max(e.blinkRight, prevBlinkPeakR * 0.65);
      prevBlinkPeakL = e.blinkLeft > 0.42 ? e.blinkLeft : 0;
      prevBlinkPeakR = e.blinkRight > 0.42 ? e.blinkRight : 0;
      const heldBlink = Math.max(e.frame.blink, Math.max(heldBlinkL, heldBlinkR) * 0.85);

      const rawFJaw = filters.jawOpen.filter(targetJawVal, tsNow);
      const fJaw = !jawHysteresisOpen && rawFJaw < 0.035 ? 0 : round2(clamp01(rawFJaw));
      const fInnerGap = round2(clamp01(filters.lipInnerGap.filter(e.lipInnerGap, tsNow)));
      const filteredExpression: LiveExpression = {
        frame: {
          jawOpen: fJaw,
          mouthWide: round2(clamp01(filters.mouthWide.filter(e.frame.mouthWide, tsNow))),
          browRaise: round2(clamp01(filters.browRaise.filter(e.frame.browRaise, tsNow))),
          blink: round2(clamp01(filters.blink.filter(heldBlink, tsNow))),
        },
        pucker: round2(clamp01(filters.pucker.filter(e.pucker, tsNow))),
        browDown: round2(clamp01(filters.browDown.filter(e.browDown, tsNow))),
        smile: round2(clamp01(filters.smile.filter(e.smile, tsNow))),
        cheekRaise: round2(clamp01(filters.cheekRaise.filter(e.cheekRaise, tsNow))),
        lipLiftLeft: round2(clamp(filters.lipLiftLeft.filter(e.lipLiftLeft, tsNow), -1, 1)),
        lipLiftRight: round2(clamp(filters.lipLiftRight.filter(e.lipLiftRight, tsNow), -1, 1)),
        lipTwist: round2(clamp(filters.lipTwist.filter(e.lipTwist, tsNow), -1, 1)),
        lipProtrusion: round2(clamp01(filters.lipProtrusion.filter(e.lipProtrusion, tsNow))),
        lipContortion: round2(clamp01(filters.lipContortion.filter(e.lipContortion, tsNow))),
        upperBow: round2(clamp(filters.upperBow.filter(e.upperBow, tsNow), -1, 1)),
        weirdFace: round2(clamp01(filters.weirdFace.filter(e.weirdFace, tsNow))),
        blinkLeft: round2(clamp01(filters.blinkLeft.filter(heldBlinkL, tsNow))),
        blinkRight: round2(clamp01(filters.blinkRight.filter(heldBlinkR, tsNow))),
        eyeWide: round2(clamp01(filters.eyeWide.filter(e.eyeWide, tsNow))),
        jawLockedOpen: jawHysteresisOpen,
        lipInnerGap: fInnerGap,
        gazeX: round2(clamp(filters.gazeX.filter(e.gazeX, tsNow), -1, 1)),
        gazeY: round2(clamp(filters.gazeY.filter(e.gazeY, tsNow), -1, 1)),
        browRaiseLeft: round2(clamp01(filters.browRaiseLeft.filter(e.browRaiseLeft, tsNow))),
        browRaiseRight: round2(clamp01(filters.browRaiseRight.filter(e.browRaiseRight, tsNow))),
        cheekSquintLeft: round2(clamp01(filters.cheekSquintLeft.filter(e.cheekSquintLeft, tsNow))),
        cheekSquintRight: round2(clamp01(filters.cheekSquintRight.filter(e.cheekSquintRight, tsNow))),
        noseSneer: round2(clamp01(filters.noseSneer.filter(e.noseSneer, tsNow))),
        jawShift: round2(clamp(filters.jawShift.filter(e.jawShift, tsNow), -1, 1)),
        mouthFunnel: round2(clamp01(filters.mouthFunnel.filter(e.mouthFunnel, tsNow))),
        mouthPress: round2(clamp01(filters.mouthPress.filter(e.mouthPress, tsNow))),
        mouthRoll: round2(clamp01(filters.mouthRoll.filter(e.mouthRoll, tsNow))),
        mouthRollUpper: round2(clamp01(filters.mouthRollUpper.filter(e.mouthRollUpper, tsNow))),
        mouthRollLower: round2(clamp01(filters.mouthRollLower.filter(e.mouthRollLower, tsNow))),
        mouthShrugUpper: round2(clamp01(filters.mouthShrugUpper.filter(e.mouthShrugUpper, tsNow))),
        mouthShrugLower: round2(clamp01(filters.mouthShrugLower.filter(e.mouthShrugLower, tsNow))),
        mouthUpperUp: round2(clamp01(filters.mouthUpperUp.filter(e.mouthUpperUp, tsNow))),
        mouthLowerDown: round2(clamp01(filters.mouthLowerDown.filter(e.mouthLowerDown, tsNow))),
        mouthStretchLeft: round2(clamp01(filters.mouthStretchLeft.filter(e.mouthStretchLeft, tsNow))),
        mouthStretchRight: round2(clamp01(filters.mouthStretchRight.filter(e.mouthStretchRight, tsNow))),
        tongueOut: round2(clamp01(filters.tongueOut.filter(e.tongueOut, tsNow))),
        cheekPuff: round2(clamp01(filters.cheekPuff.filter(e.cheekPuff, tsNow))),
        jawForward: round2(clamp01(filters.jawForward.filter(e.jawForward, tsNow))),
        isRestingFace: e.isRestingFace,
        restConfidence: round2(
          baseline.calibrated || baseline.lipsCalibrated
            ? 1
            : clamp01(calmFrameCount / 20)
        ),
        mouthShape: e.mouthShape,
      };

      if (extracted.geo) {
        lastGeo = extracted.geo;
        const scoreOf = (name: string) => cats.find((c) => c.categoryName === name)?.score ?? 0;
        const rawJawScore = scoreOf('jawOpen');
        const rawSmileScore = Math.max(scoreOf('mouthSmileLeft'), scoreOf('mouthSmileRight'));
        const rawPuckerScore = Math.max(scoreOf('mouthPucker'), scoreOf('mouthFunnel'));
        const rawPressRollScore = Math.max(
          scoreOf('mouthPressLeft'),
          scoreOf('mouthPressRight'),
          scoreOf('mouthRollLower'),
          scoreOf('mouthRollUpper')
        );
        const rawTongueScore = scoreOf('tongueOut');
        const rawPuffScore = scoreOf('cheekPuff');
        const motionDelta = prevCalmGeo
          ? Math.abs(extracted.geo.mouthRatio - prevCalmGeo.mouthRatio) +
            Math.abs(extracted.geo.lipGapRatio - prevCalmGeo.lipGapRatio) * 1.6 +
            Math.abs(extracted.geo.cornerLift - prevCalmGeo.cornerLift) * 1.4
          : 0;
        prevCalmGeo = extracted.geo;

        const isCalmFrame =
          rawJawScore < 0.08 &&
          rawSmileScore < 0.12 &&
          rawPuckerScore < 0.12 &&
          rawPressRollScore < 0.14 &&
          rawTongueScore < 0.1 &&
          rawPuffScore < 0.1 &&
          motionDelta < 0.025 &&
          extracted.geo.lipGapRatio < 0.056 &&
          extracted.geo.chinDropRatio < 1.24;

        if (isCalmFrame) {
          calmFrameCount = Math.min(60, calmFrameCount + 1);
        }

        // Fast initial warmup (first 10 calm frames) PLUS gentle continuous EMA rest-face drift
        // adaptation when the user hasn't explicitly locked calibration via Capture Rest Face.
        if (!baseline.calibrated && isCalmFrame) {
          const isWarmup = !baseline.lipsCalibrated && warmupFrames < 10;
          if (isWarmup) warmupFrames += 1;
          const a = isWarmup ? (warmupFrames === 1 ? 1.0 : 0.24) : 0.025;
          baseline = {
            ...baseline,
            mouthRatio: baseline.mouthRatio + (extracted.geo.mouthRatio - baseline.mouthRatio) * a,
            cornerLift: baseline.cornerLift + (extracted.geo.cornerLift - baseline.cornerLift) * a,
            liftLeft: baseline.liftLeft + (extracted.geo.liftLeft - baseline.liftLeft) * a,
            liftRight: baseline.liftRight + (extracted.geo.liftRight - baseline.liftRight) * a,
            lipTwist: baseline.lipTwist + (extracted.geo.lipTwist - baseline.lipTwist) * a,
            lipProtrusion:
              baseline.lipProtrusion + (extracted.geo.lipProtrusion - baseline.lipProtrusion) * a,
            cheekCornerRatio:
              baseline.cheekCornerRatio +
              (extracted.geo.cheekCornerRatio - baseline.cheekCornerRatio) * a,
            lipGapRatio: baseline.lipsCalibrated
              ? baseline.lipGapRatio
              : Math.min(
                  0.052,
                  baseline.lipGapRatio + (extracted.geo.lipGapRatio - baseline.lipGapRatio) * a
                ),
            lipAreaRatio: baseline.lipsCalibrated
              ? baseline.lipAreaRatio
              : Math.min(
                  0.025,
                  baseline.lipAreaRatio + (extracted.geo.lipAreaRatio - baseline.lipAreaRatio) * a
                ),
            chinDropRatio: Math.min(
              1.22,
              baseline.chinDropRatio + (extracted.geo.chinDropRatio - baseline.chinDropRatio) * a
            ),
            browGapRatio:
              baseline.browGapRatio + (extracted.geo.browGapRatio - baseline.browGapRatio) * a,
            browPinchRatio:
              baseline.browPinchRatio +
              (extracted.geo.browPinchRatio - baseline.browPinchRatio) * a,
            ear: baseline.eyesCalibrated
              ? baseline.ear
              : baseline.ear + (extracted.geo.earAvg - baseline.ear) * a,
            calibrated: false,
          };
        }
      }

      void missStreak;

      const mouthCloseScore = cats.find((c) => c.categoryName === 'mouthClose')?.score ?? 0;
      const rawSample: RawLipSample | null = extracted.geo
        ? {
            lipGapRatio: round3(extracted.geo.lipGapRatio),
            lipAreaRatio: round3(extracted.geo.lipAreaRatio),
            rawJaw: round3(lastRawJaw),
            mouthClose: round3(mouthCloseScore),
            mouthRatio: round3(extracted.geo.mouthRatio),
            cornerLift: round3(extracted.geo.cornerLift),
            liftLeft: round3(extracted.geo.liftLeft),
            liftRight: round3(extracted.geo.liftRight),
            lipTwist: round3(extracted.geo.lipTwist),
            lipProtrusion: round3(extracted.geo.lipProtrusion),
            cheekCornerRatio: round3(extracted.geo.cheekCornerRatio),
            earAvg: round3(extracted.geo.earAvg),
            browGapRatio: round3(extracted.geo.browGapRatio),
            browPinchRatio: round3(extracted.geo.browPinchRatio),
            chinDropRatio: round3(extracted.geo.chinDropRatio),
          }
        : null;

      const muscleConfidence = computeFaceMuscleConfidence(
        landmarks,
        filteredExpression,
        extracted.geo?.structure ?? null,
        lastAvgLuma
      );

      return {
        landmarks,
        avgLuma: lastAvgLuma,
        expression: filteredExpression,
        structure: extracted.geo?.structure ?? null,
        muscleConfidence,
        features: extracted.features,
        aiPrediction: extracted.aiPrediction,
        rawSample,
      };
    },
    calibrateNeutral() {
      if (!lastGeo) return;
      jawHysteresisOpen = false;
      openStreak = 0;
      closeStreak = 0;
      Object.values(filters).forEach((f) => f.reset());
      baseline = {
        ...baseline,
        mouthRatio: lastGeo.mouthRatio,
        cornerLift: lastGeo.cornerLift,
        liftLeft: lastGeo.liftLeft,
        liftRight: lastGeo.liftRight,
        lipTwist: lastGeo.lipTwist,
        lipProtrusion: lastGeo.lipProtrusion,
        cheekCornerRatio: lastGeo.cheekCornerRatio,
        lipGapRatio: Math.min(0.06, lastGeo.lipGapRatio),
        lipAreaRatio: Math.min(0.028, lastGeo.lipAreaRatio),
        chinDropRatio: Math.min(1.24, lastGeo.chinDropRatio),
        browGapRatio: lastGeo.browGapRatio,
        browPinchRatio: lastGeo.browPinchRatio,
        ear: Math.max(0.18, lastGeo.earAvg),
        calibrated: true,
      };
      calmFrameCount = 24;
      saveLipBaseline(baseline);
    },
    resetBaseline() {
      clearSavedLipBaseline();
      baseline = { ...DEFAULT_BASELINE };
      warmupFrames = 0;
      calmFrameCount = 0;
      prevCalmGeo = null;
      jawHysteresisOpen = false;
      openStreak = 0;
      closeStreak = 0;
      heldJawValue = 0;
      Object.values(filters).forEach((f) => f.reset());
    },
    calibrateClosedLips() {
      if (!lastGeo) return false;
      jawHysteresisOpen = false;
      openStreak = 0;
      closeStreak = 0;
      filters.jawOpen.reset();
      filters.lipInnerGap.reset();
      baseline = {
        ...baseline,
        lipGapRatio: lastGeo.lipGapRatio,
        lipAreaRatio: lastGeo.lipAreaRatio,
        mouthRatio: lastGeo.mouthRatio,
        cornerLift: lastGeo.cornerLift,
        liftLeft: lastGeo.liftLeft,
        liftRight: lastGeo.liftRight,
        lipTwist: lastGeo.lipTwist,
        lipProtrusion: lastGeo.lipProtrusion,
        openLipGapRatio: Math.max(lastGeo.lipGapRatio + 0.075, baseline.openLipGapRatio),
        openLipAreaRatio: Math.max(lastGeo.lipAreaRatio + 0.032, baseline.openLipAreaRatio),
        lipsCalibrated: true,
      };
      saveLipBaseline(baseline);
      return true;
    },
    calibrateOpenLips() {
      if (!lastGeo) return false;
      baseline = {
        ...baseline,
        openLipGapRatio: Math.max(baseline.lipGapRatio + 0.065, lastGeo.lipGapRatio),
        openLipAreaRatio: Math.max(baseline.lipAreaRatio + 0.028, lastGeo.lipAreaRatio),
        openRawJaw: Math.max(0.22, lastRawJaw),
        lipsCalibrated: true,
      };
      saveLipBaseline(baseline);
      return true;
    },
    calibrateEyesCenter() {
      if (!lastGeo) return false;
      filters.gazeX.reset();
      filters.gazeY.reset();
      filters.blink.reset();
      filters.blinkLeft.reset();
      filters.blinkRight.reset();
      prevBlinkPeakL = 0;
      prevBlinkPeakR = 0;
      baseline = {
        ...baseline,
        ear: Math.max(0.18, lastGeo.earAvg),
        earL: Math.max(0.16, lastGeo.earL),
        earR: Math.max(0.16, lastGeo.earR),
        eyeGazeX0: round3(clamp(lastRawGazeX, -0.65, 0.65)),
        eyeGazeY0: round3(clamp(lastRawGazeY, -0.65, 0.65)),
        eyesCalibrated: true,
      };
      saveLipBaseline(baseline);
      return true;
    },
    reloadBaseline() {
      const latest = loadSavedLipBaseline();
      baseline = latest ? { ...DEFAULT_BASELINE, ...latest } : { ...DEFAULT_BASELINE };
      jawHysteresisOpen = false;
      openStreak = 0;
      closeStreak = 0;
      heldJawValue = 0;
      filters.jawOpen.reset();
      filters.lipInnerGap.reset();
    },
    isLipsCalibrated() {
      return baseline.lipsCalibrated;
    },
    isEyesCalibrated() {
      return Boolean(baseline.eyesCalibrated);
    },
    detectImageLandmarks(img) {
      const result = landmarker.detect(img);
      const landmarks = result.faceLandmarks?.[0];
      if (!landmarks) return null;
      return mapLandmarksToHeadPreset(landmarks);
    },
    close() {
      try {
        landmarker.close();
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

export async function autoDetectHeadLandmarks(imageUrl: string): Promise<HeadLandmarks | null> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not load portrait image.'));
    img.src = imageUrl;
  });

  const tracker = await createFaceTracker('IMAGE');
  try {
    return tracker.detectImageLandmarks(img);
  } finally {
    tracker.close();
  }
}

export function getFrameIntervalMs(): number {
  return 1000 / KUMSENYE_FPS;
}
