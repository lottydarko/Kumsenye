import type { BodyBoneEulerMap, BodyBoneName, BodyFraming } from './kumsenye';
import type { PoseLandmarkLike } from '../lib/poseTracker';

export type StationKey = 'crawl' | 'grab' | 'track' | 'convert' | 'render' | 'compare';

export type StationStatus = 'idle' | 'working' | 'done' | 'rejected' | 'error';

export type LicenseClass = 'open' | 'unclear' | 'restricted';

export type BehaviorCategoryId =
  | 'dance'
  | 'locomotion'
  | 'falls'
  | 'action'
  | 'weapons'
  | 'gestures'
  | 'sport';

export interface BendSelfCheckJoint {
  bone: BodyBoneName;
  errorBefore: number;
  errorAfter: number;
  neighborMeanError: number;
  flipped: boolean;
}

export interface BendSelfCheckReport {
  checkedFrames: number;
  flippedBones: BodyBoneName[];
  joints: BendSelfCheckJoint[];
  passed: boolean;
  summary: string;
}

export interface ArchiveSearchResult {
  identifier: string;
  title: string;
  year: string | null;
  durationSec: number | null;
  licenseRaw: string | null;
  licenseClass: LicenseClass;
  licenseNote: string;
  collections: string[];
  creator: string | null;
  description: string | null;
  archiveUrl: string;
  category?: BehaviorCategoryId;
}

export interface ArchiveMp4Choice {
  name: string;
  url: string;
  sizeBytes: number;
  format: string;
  isIaMp4: boolean;
}

export interface WorkingSegmentMeta {
  identifier: string;
  title: string;
  sourceUrl: string;
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  startSec: number;
  lengthSec: number;
  downloadedAt: number;
  isLocalUpload?: boolean;
}

export interface SourceTrackFrame {
  frameIndex: number;
  timeSec: number;
  detected: boolean;
  peopleCount: number;
  framing: BodyFraming;
  meanVisibility: number;
  legVisibility: number;
  landmarks: PoseLandmarkLike[] | null;
  worldLandmarks: PoseLandmarkLike[] | null;
}

export interface LegVisibilityProfile {
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  ankleL: number;
  ankleR: number;
  mean: number;
}

export interface TrackGrade {
  totalFrames: number;
  detectedFrames: number;
  detectionPct: number;
  meanVisibility: number;
  framing: BodyFraming;
  fullBodyFramePct: number;
  waistUpFramePct: number;
  maxPeopleSeen: number;
  legProfile: LegVisibilityProfile;
  accepted: boolean;
  rejectReason: string | null;
}

/** Exact output format requested for converted dance rigs. */
export interface KumsenyeMocapRigFile {
  app: 'kumsenye-mocap';
  version: 1;
  fps: 24;
  name: string;
  source: {
    identifier: string;
    title: string;
    archiveUrl: string;
    segmentStartSec: number;
    segmentLengthSec: number;
    framing: BodyFraming;
    detectionPct: number;
    leadPerformerMode: boolean;
    category?: BehaviorCategoryId;
    /** Total 3D pelvis path travel in meters computed from fused image-landmark root motion. */
    pelvisTravelMeters?: number;
    /** Peak displacement from frame-0 pelvis anchor in meters. */
    peakPelvisDisplacementMeters?: number;
    /** True when a full-body source yields < 0.10 m pelvis travel (failed/missing root momentum). */
    pelvisPathBroken?: boolean;
    /** Axis-discipline self-check report from THE BEND RULE converter. */
    bendCheck?: BendSelfCheckReport;
  };
  bones: BodyBoneName[];
  gains: Partial<Record<BodyBoneName, number>>;
  frames: {
    t: number; // frame index at 24 fps
    body: BodyBoneEulerMap;
    /** Absolute local position on the pelvis bone: bindPos + smoothedPath - path[start]. */
    __pelvisT?: [number, number, number];
  }[];
}

export interface JointErrorEntry {
  jointName: string;
  landmarkIndex: number;
  boneName: BodyBoneName | null;
  meanError: number; // in shoulder-widths
  signedScaleBias: number; // >0 render undershoots source, <0 overshoots
  sampleCount: number;
}

export interface FrameErrorEntry {
  frameIndex: number;
  timeSec: number;
  meanError: number; // in shoulder-widths
}

export interface CompareReport {
  status: 'ok' | 'render-untrackable';
  reason: string | null;
  sourceDetectedFrames: number;
  renderDetectedFrames: number;
  renderDetectionPct: number;
  comparedFrames: number;
  rootMode: 'pelvis' | 'shoulder-mid';
  overallError: number | null; // mean joint distance in shoulder-widths
  worstJoints: JointErrorEntry[]; // top 3
  worstFrames: FrameErrorEntry[]; // top 5
  perJoint: JointErrorEntry[];
  perFrame: FrameErrorEntry[];
  computedAt: number;
}

export interface TrainingRoundLog {
  round: number;
  timestamp: number;
  danceName: string;
  sourceTitle: string;
  castId: string;
  scoreBefore: number | null;
  scoreAfter: number;
  delta: number | null;
  kept: boolean;
  isRegression: boolean;
  note: string;
  gains: Partial<Record<BodyBoneName, number>>;
  worstJoints: { jointName: string; meanError: number }[];
}

export type DanceLearnStatus = 'draft' | 'scored' | 'learned';

export interface SavedDanceEntry {
  id: string;
  name: string;
  sourceIdentifier: string;
  sourceTitle: string;
  archiveUrl: string;
  castId: string;
  category?: BehaviorCategoryId;
  framing: BodyFraming;
  detectionPct: number;
  pelvisTravelMeters?: number;
  pelvisPathBroken?: boolean;
  bendCheck?: BendSelfCheckReport;
  bestScore: number | null;
  status: DanceLearnStatus;
  learnedReason: string | null;
  gains: Partial<Record<BodyBoneName, number>>;
  rig: KumsenyeMocapRigFile;
  rounds: TrainingRoundLog[];
  createdAt: number;
  updatedAt: number;
}

export interface SequenceJoinIssue {
  joinIndex: number;
  frameIndex: number;
  fromName: string;
  toName: string;
  maxBoneJumpDeg: number;
  hipJumpMeters: number;
  flagged: boolean;
  reason: string | null;
}

export interface ActionSequenceEntry {
  id: string;
  name: string;
  clipIds: string[];
  clipNames: string[];
  crossfadeFrames: number;
  totalFrames: number;
  pelvisTravelMeters: number;
  joins: SequenceJoinIssue[];
  flagged: boolean;
  flagReason: string | null;
  rig: KumsenyeMocapRigFile;
  bestScore: number | null;
  createdAt: number;
  updatedAt: number;
}

export type SeedOutcome = 'seeded' | 'rejected' | 'failed';

export type SeedStage =
  | 'idle'
  | 'crawl'
  | 'license'
  | 'grab'
  | 'track'
  | 'convert'
  | 'render'
  | 'compare'
  | 'correct'
  | 'store'
  | 'pause'
  | 'backoff'
  | 'stopping'
  | 'done';

export interface SeedLogEntry {
  id: string;
  timestamp: number;
  category: BehaviorCategoryId;
  identifier: string;
  title: string;
  segmentStartSec: number;
  segmentLengthSec: number;
  outcome: SeedOutcome;
  reason: string;
  score?: number | null;
  pelvisTravelMeters?: number;
}

export interface BehaviorLibraryExportFile {
  app: 'kumsenye-behavior-library';
  version: 1;
  exportedAt: number;
  dances: SavedDanceEntry[];
  sequences: ActionSequenceEntry[];
  logs: TrainingRoundLog[];
}

