export const KUMSENYE_FPS = 24 as const;
export const DRIVER_GAIN = 2.0 as const;
export const JAW_WORKING_MAX_DEG = 12;
export const JAW_HARD_CAP_DEG = -15; // local Z negative opens
export const BROW_FULL_SCALE_MM = 8; // ForeheadIn/Mid/Out local -X = up

export type HeadKind = 'vsplat' | 'morph-statue' | 'queued-portrait';

export type ProofStatus = 'verified-rig' | 'deform-numeric' | 'queued' | 'unproven';

export interface FaceFrame {
  jawOpen: number;
  mouthWide: number;
  browRaise: number;
  blink: number;
}

/** Exact frozen contract shape written by the Kumsenye face rigger. */
export interface FaceRigFile {
  app: 'kumsenye-face';
  version: 1;
  fps: 24;
  frames: FaceFrame[];
}

/** Optional extended v2 full-lip frame capturing rich lip-shape & emotion nuance alongside the frozen 4 channels. */
export interface FullLipFrame extends FaceFrame {
  smile: number;
  cheekRaise: number;
  pucker: number;
  browDown: number;
  lipLiftLeft: number;
  lipLiftRight: number;
  lipTwist: number;
  lipProtrusion: number;
  upperBow: number;
  lipContortion: number;
  weirdFace: number;
  blinkLeft: number;
  blinkRight: number;
  eyeWide: number;
  lipInnerGap: number;
  jawLockedOpen: boolean;
  // Optional eye gaze & facial muscle channels (v2 extended)
  gazeX?: number;
  gazeY?: number;
  browRaiseLeft?: number;
  browRaiseRight?: number;
  cheekSquintLeft?: number;
  cheekSquintRight?: number;
  noseSneer?: number;
  jawShift?: number;
  // Optional precise mouth-shape viseme channels (v2 extended)
  mouthFunnel?: number;
  mouthPress?: number;
  mouthRoll?: number;
  mouthRollUpper?: number;
  mouthRollLower?: number;
  mouthShrugUpper?: number;
  mouthShrugLower?: number;
  mouthUpperUp?: number;
  mouthLowerDown?: number;
  mouthStretchLeft?: number;
  mouthStretchRight?: number;
  tongueOut?: number;
  cheekPuff?: number;
  jawForward?: number;
  isRestingFace?: boolean;
  restConfidence?: number;
  mouthShape?: string;
}

export interface FullLipRigFile {
  app: 'kumsenye-face-full';
  version: 2;
  fps: 24;
  frames: FullLipFrame[];
}

/** Exact body bone names verified against Pinoc VIGGCHAR rigBoneNames (fingers/toes left to idle clip). */
export const BODY_TRACKED_BONES = [
  'root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'spine_04',
  'spine_05',
  'neck_01',
  'neck_02',
  'head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'thigh_r',
  'calf_r',
  'foot_r',
] as const;

export type BodyBoneName = (typeof BODY_TRACKED_BONES)[number];

/** Rest-relative local Euler XYZ degrees per tracked body bone (only bones tracked that frame are present). */
export type BodyBoneEulerMap = Partial<Record<BodyBoneName, [number, number, number]>>;

export type BodyFraming = 'none' | 'waist-up' | 'full';

/** Single 24 fps frame of a combined face + body performance rig. */
export interface PerformanceFrame {
  face: FaceFrame;
  body: BodyBoneEulerMap;
  audio?: string | null;
}

/** Combined performance rig format: one camera take = face + body + audio, one file. */
export interface PerformanceRigFile {
  app: 'kumsenye-performance';
  version: 1;
  fps: 24;
  frames: PerformanceFrame[];
}

export interface HeadLandmarks {
  leftEye: { x: number; y: number }; // normalized 0..1 on 1:1 portrait plate
  rightEye: { x: number; y: number };
  browY: number;
  mouthCenter: { x: number; y: number };
  mouthHalfWidth: number;
  chinY: number;
  jawHalfWidth: number;
  mouthAngleRad?: number; // subtle tilt matching 3/4 head pose
}

export interface RigLibraryEntry {
  id: string;
  label: string;
  source:
    | 'studio-sample'
    | 'imported-json'
    | 'authored-envelope'
    | 'live-recorded'
    | 'webcam-mocap'
    | 'audio-lipsync'
    | 'dance-brain';
  note: string;
  data: FaceRigFile;
}

export interface CastHead {
  id: string;
  name: string;
  role: string;
  kind: HeadKind;
  portraitUrl?: string;
  landmarks?: HeadLandmarks;
  sourceFormat: string;
  totalBones?: number;
  facialBones?: number;
  rigStatus: string;
  proofStatus: ProofStatus;
  canBindDialogue: boolean;
  knownLimits: string[];
  measurementNote: string;
}

export type TrackKind = 'dialogue' | 'sfx' | 'music';

export interface BaseClip {
  id: string;
  trackId: string;
  kind: TrackKind;
  label: string;
  startFrame: number; // inclusive, 0-based at 24 fps
  durationFrames: number; // >= 1
  gainDb: number; // -24 .. +6
  muted?: boolean;
  audioFileName?: string;
  audioObjectUrl?: string;
}

export interface DialogueClip extends BaseClip {
  kind: 'dialogue';
  castId: string;
  rigId: string | null;
  transcript: string;
  trimInFrame: number; // offset inside bound rig frames
}

export type SfxCategory = 'Door' | 'Footstep' | 'Foley' | 'Impact' | 'Cloth' | 'Room Tone' | 'Chime';

export interface SfxClip extends BaseClip {
  kind: 'sfx';
  category: SfxCategory;
  note: string;
}

export interface MusicClip extends BaseClip {
  kind: 'music';
  cueNote: string;
  fadeInFrames: number;
  fadeOutFrames: number;
}

export type TimelineClip = DialogueClip | SfxClip | MusicClip;

export interface TimelineTrack {
  id: string;
  name: string;
  kind: TrackKind;
  muted: boolean;
  solo: boolean;
}

export interface TimelineScene {
  id: string;
  title: string;
  description: string;
  durationFrames: number;
  inFrame: number;
  outFrame: number;
  fps: 24;
  driverGain: 2.0;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
}

export interface KumsenyeProjectFile {
  app: 'kumsenye-project';
  version: 1;
  fps: 24;
  driverGain: 2.0;
  exportedAt: string;
  scene: {
    id: string;
    title: string;
    description: string;
    durationFrames: number;
    inFrame: number;
    outFrame: number;
  };
  tracks: {
    id: string;
    name: string;
    kind: TrackKind;
    muted: boolean;
    solo: boolean;
  }[];
  events: {
    dialogue: {
      id: string;
      trackId: string;
      label: string;
      transcript: string;
      castId: string;
      rigId: string | null;
      rigFileRef: string | null;
      startFrame: number;
      durationFrames: number;
      trimInFrame: number;
      gainDb: number;
      audioFileName: string | null;
    }[];
    sfx: {
      id: string;
      trackId: string;
      label: string;
      category: SfxCategory;
      note: string;
      startFrame: number;
      durationFrames: number;
      gainDb: number;
      audioFileName: string | null;
    }[];
    music: {
      id: string;
      trackId: string;
      label: string;
      cueNote: string;
      startFrame: number;
      durationFrames: number;
      fadeInFrames: number;
      fadeOutFrames: number;
      gainDb: number;
      audioFileName: string | null;
    }[];
  };
  rigs: {
    id: string;
    label: string;
    source: RigLibraryEntry['source'];
    frameCount: number;
    data: FaceRigFile;
  }[];
  castManifest: {
    id: string;
    name: string;
    kind: HeadKind;
    sourceFormat: string;
    totalBones: number | null;
    facialBones: number | null;
    proofStatus: ProofStatus;
  }[];
  knownLimits: string[];
}

export interface BoneDriveRow {
  boneName: string;
  rigBoneIndex: number;
  axis: string;
  value: number;
  unit: 'deg' | 'mm';
  rawValue: number;
  clamped: boolean;
  note: string;
}

export interface DriverEvaluation {
  input: FaceFrame;
  gain: number;
  jawAngleDeg: number; // local Z, negative opens, clamped >= -15
  jawRawAngleDeg: number;
  jawHardCapHit: boolean;
  jawParityLocked: boolean;
  lowerLipAngleDeg: number;
  mouthPartMm: number;
  cornerSpreadMm: number;
  browRaiseMm: number; // local -X = up, max 8mm
  blinkWeight: number;
  bones: BoneDriveRow[];
}

export interface CheckResult {
  id: string;
  label: string;
  category: 'contract' | 'driver' | 'timeline' | 'assets';
  status: 'PASS' | 'FAIL' | 'WARN';
  detail: string;
  evidence: string;
}

export type StudioLightingPreset = 'THE COLD' | 'THE ROOM' | 'THE SIGNAL';
export type StudioSetId = 'terrarium-dome' | 'koalas' | 'tunnel' | 'city-kit';

export interface StageCameraShot {
  id: string;
  name: string;
  framing: string;
  startFrame: number;
  durationFrames: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  lighting: StudioLightingPreset;
  setId: StudioSetId;
}

export type StudioAssetCategory = 'characters' | 'props' | 'sets' | 'city';

export interface FaceExpressionState {
  jawOpen: number;
  smile: number;
  frown: number;
  browRaise: number;
  browFurrow: number;
  blink: number;
  squint: number;
  cheekPuff: number;
  headPitch?: number;
  headYaw?: number;
  headRoll?: number;
}

export interface UploadedModelRecord {
  id: string;
  name: string;
  originalFileName: string;
  category: StudioAssetCategory;
  format: 'glb' | 'gltf' | 'fbx';
  sizeBytes: number;
  uploadedAt: string;
  thumbnailDataUrl?: string | null;
  boneCount?: number;
  morphCount?: number;
  animationNames?: string[];
  notes?: string;
  hasMissingTextures?: boolean;
  hasServerCopy?: boolean;
  /** Optional embedded auxiliary files (textures/.bin) for unzipped .gltf uploads */
  extraFilesCount?: number;
}

export interface StudioAssetItem {
  id: string;
  name: string;
  category: StudioAssetCategory;
  format: 'glb' | 'gltf' | 'fbx' | 'vsplat' | 'procedural';
  url?: string;
  downloadUrl?: string;
  sizeBytes?: number;
  relPath?: string;
  hasMissingTextures?: boolean;
  sourceNote: string;
  proceduralSetId?: StudioSetId;
  localFile?: File;
  uploadedId?: string;
  thumbnailDataUrl?: string | null;
}

export type WorkspaceTab =
  | 'gallery'
  | 'rigging'
  | 'face'
  | 'mocap'
  | 'stage'
  | 'timeline'
  | 'oral'
  | 'heads';

