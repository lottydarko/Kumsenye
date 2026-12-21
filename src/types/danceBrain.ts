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
  | 'exercise'
  | 'everyday'
  | 'sport';

export interface BendSelfCheckJoint {
  bone: BodyBoneName;
  errorBefore: number;
  errorAfter: number;
  neighborMeanError: number;
  flipped: boolean;
}

export interface FlipAuditBoneSummary {
  bone: BodyBoneName;
  flipsFound: number;
  flipsRepaired: number;
  maxStepDeg: number;
  eulerWindingArtifacts: number;
}

export interface FlipAuditEvent {
  bone: BodyBoneName;
  frame: number;
  dPrevDeg: number;
  dNextDeg: number;
  dNeighborDeg: number;
  repaired: boolean;
}

export interface FlipAuditReport {
  checkedFrames: number;
  thresholdDeg: number;
  totalFlipsFound: number;
  totalFlipsRepaired: number;
  eulerWindingArtifacts: number;
  byBone: FlipAuditBoneSummary[];
  events: FlipAuditEvent[];
  summary: string;
}

export type AnatomyViolationType = 'range' | 'hinge-axis' | 'twist' | 'velocity';

export interface AnatomyViolation {
  bone: BodyBoneName;
  frame: number;
  type: AnatomyViolationType;
  measuredDeg: number;
  limitDeg: number;
  detail: string;
}

export interface AnatomyBoneSummary {
  bone: BodyBoneName;
  jointKind: 'hinge' | 'ball' | 'spine' | 'root';
  total: number;
  range: number;
  hingeAxis: number;
  twist: number;
  velocity: number;
  maxMeasuredDeg: number;
  maxVelocityDegPerSec: number;
  flaggedFrames: number[];
}

export interface AnatomyGateReport {
  status: 'CLEAN' | 'ANATOMY FAIL';
  fps: number;
  checkedFrames: number;
  flaggedFrameCount: number;
  flaggedFrames: number[];
  totalViolations: number;
  byType: Record<AnatomyViolationType, number>;
  byBone: AnatomyBoneSummary[];
  violations: AnatomyViolation[];
  summary: string;
  readOnly: true;
  evaluatedAt: number;
}

export interface BendSelfCheckReport {
  checkedFrames: number;
  flippedBones: BodyBoneName[];
  joints: BendSelfCheckJoint[];
  flipAudit?: FlipAuditReport;
  anatomyGate?: AnatomyGateReport;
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
  identifier?: string;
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
  /** Optional 21-landmark hand detections per side when hand landmarker is loaded. */
  hands?: {
    left: PoseLandmarkLike[] | null;
    right: PoseLandmarkLike[] | null;
  } | null;
  /** Optional secondary-tracker ensemble agreement per landmark index. */
  ensembleAgreement?: Record<number, { agreed: boolean; deltaSw: number }>;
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
  fps: number;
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

export type HandGainKey = 'hand_scale_l' | 'hand_scale_r' | 'finger_curl_l' | 'finger_curl_r';

export type CalibrationGainKey = BodyBoneName | HandGainKey;

export interface HandLandmarkPair {
  left: PoseLandmarkLike[] | null;
  right: PoseLandmarkLike[] | null;
}

export interface ElbowSideCheck {
  side: 'left' | 'right';
  bone: 'lowerarm_l' | 'lowerarm_r';
  status: 'pass' | 'flipped' | 'suspect';
  disagreementPct: number;
  suspectFrames: number[];
  hyperextensionClampedFrames: number[];
  flipRanges: { startFrame: number; endFrame: number; reason: string }[];
}

export interface ElbowValidationReport {
  left: ElbowSideCheck;
  right: ElbowSideCheck;
  suspectFrameMap: Record<number, ('left' | 'right')[]>;
  summary: string;
}

export type AuditFrameStatus = 'clean' | 're-solved' | 'repaired' | 'predicted-tail' | 'unrecoverable';

export type AuditReasonCode =
  | 'low-visibility'
  | 'ensemble-disagreement'
  | 'elbow-suspect'
  | 'twist-low-confidence'
  | 'floor-penetration'
  | 'foot-skate'
  | 'bone-length-deviation'
  | 'accel-exceeded'
  | 'FACING_FLIP_REPAIRED';

export interface AuditRangeEntry {
  startFrame: number;
  endFrame: number;
  action: 're-solved' | 'repaired-by-interpolation' | 'predicted-tail-prior' | 'unrecoverable';
  reasons: AuditReasonCode[];
}

export interface AuditReport {
  totalFrames: number;
  cleanFrames: number;
  repairedFrames: number;
  predictedFrames: number;
  unrecoverableFrames: number;
  cleanPct: number;
  repairedPct: number;
  unrecoverablePct: number;
  frameStatuses: AuditFrameStatus[];
  frameReasons: AuditReasonCode[][];
  ranges: AuditRangeEntry[];
  unrecoverableGaps: { startFrame: number; endFrame: number }[];
  exceedsTenPctGate: boolean;
  summary: string;
}

export interface FramePostureSample {
  frameIndex: number;
  pelvisHeightM: number;
  pelvisTravelM: number;
  spineShares: [number, number, number, number, number];
  spineLeanDeg: number;
  twistDeg: number;
  twistJitterDegPerFrame: number;
  twistLowConfidence: boolean;
  occlusionSuspectedJoints: number[];
  contestedJoints: number[];
  elbowSuspectSides: ('left' | 'right')[];
  handPoseOnlyLeft: boolean;
  handPoseOnlyRight: boolean;
  footContactLeft: boolean;
  footContactRight: boolean;
  footSkateSw: number;
  floorPenetrationSw: number;
}

export interface PostureAnalysisReport {
  samples: FramePostureSample[];
  twistLowConfidenceFrames: number[];
  occlusionSuspectedMap: Record<number, number[]>;
  contestedFramePct: number;
  handCoverageLeftPct: number;
  handCoverageRightPct: number;
  handsPoseOnlySegment: boolean;
  handsNote: string;
  floorYSw: number;
  footSkateSw: number;
  floorPenetrationSw: number;
  boneLengthVariancePct: number;
  velocityCapSwPerS: number;
  accelCapSwPerS2: number;
  facing?: FacingSolverReport;
}

export interface TurnSegmentEntry {
  direction: 'turn-left' | 'turn-right';
  startFrame: number;
  endFrame: number;
  midpointFrame: number;
  startFacingDeg: number;
  endFacingDeg: number;
  deltaDeg: number;
}

export interface FacingFrameSample {
  frameIndex: number;
  facingDeg: number;
  twistDeg: number;
  chestYawRawDeg: number;
  pelvisYawRawDeg: number;
  pelvisYawSmoothedDeg: number;
  footYawDeg: number | null;
  contested: boolean;
  flipRepaired: boolean;
  clampedStep: boolean;
}

export interface FacingSolverReport {
  twistMinDeg: number;
  twistMaxDeg: number;
  twistMedianStepDeg: number;
  facingFlipRepairedFrames: number[];
  facingFlipRepairedPct: number;
  facingFlipRanges: { startFrame: number; endFrame: number; offsetDeg: number }[];
  facingExceedsTenPct: boolean;
  contestedFacingFrames: number[];
  contestedFacingPct: number;
  turns: TurnSegmentEntry[];
  perFrame: FacingFrameSample[];
  summary: string;
}

export interface BrainBenchmarkPerBone {
  bone: string;
  label: string;
  converterErr: number;
  baselineErr: number;
  correcting: boolean;
}

export interface BrainBenchmarkState {
  clipId: string;
  clipName: string;
  unit: 'deg' | 'SW';
  computedAt: number;
  converterKind: ActiveConverterKind;
  converterError: number;
  baselineError: number;
  shuffleError: number | null;
  shuffleFailed: boolean;
  perFrame: { frameIndex: number; converterErr: number; baselineErr: number }[];
  perBone: BrainBenchmarkPerBone[];
  worstFrameIndex: number;
}

export interface AutoPickCandidateVerdict {
  identifier: string;
  title: string;
  category: BehaviorCategoryId;
  licenseClass: LicenseClass;
  detectionPct: number | null;
  meanVisibility: number | null;
  legVisibility: number | null;
  pelvisTravelM: number | null;
  actionLabel: string | null;
  actionConfidence: number | null;
  actionEvidence: string[];
  windowStartSec: number;
  windowLengthSec: number;
  verdict: 'FEED' | 'FEED-PARTIAL' | 'REJECTED';
  reason: string;
  score: number;
  queuedAt?: number;
}

export interface AccuracyReport {
  overallErrorSw: number | null;
  footSkateSw: number;
  floorPenetrationSw: number;
  boneLengthVariancePct: number;
  contestedFramePct: number;
  auditSummary: string;
  handsStatus: string;
  benchmarkLabel?: string;
}

export interface PoseSegmentEntry {
  prototype: string;
  startFrame: number;
  endFrame: number;
  meanEnergy: number;
}

export interface PoseBrainInterpretation {
  source: 'audit-passed-rig';
  prototypes: string[];
  segments: PoseSegmentEntry[];
  turnSegments?: TurnSegmentEntry[];
  recognition: {
    category: BehaviorCategoryId;
    subLabel: string;
    confidence: number;
    evidence: string[];
  } | null;
  predictedTailFrames: number[];
  computedAt: number;
}

export interface DarkoNetModelMeta {
  id: string;
  name: string;
  version: string;
  fileName: string;
  byteLength: number;
  uploadedAt: number;
  candidateBenchmarkScore: number | null;
  baselineBenchmarkScore: number | null;
  beatsBaseline: boolean;
  statusNote: string;
}

export type ActiveConverterKind = 'bend-rule' | 'darkonet';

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
  /** Per-frame per-landmark error map in SW for heat strip visualization (frameIdx -> lmIdx -> error). */
  perFrameJointErrors?: Record<number, Record<number, number>>;
  /** Dedicated hand comparison rows (landmarks 0,4,8,12,16,20 per side). */
  handPerJoint?: JointErrorEntry[];
  handPerFrameJointErrors?: Record<number, Record<string, number>>;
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
  gains: Partial<Record<CalibrationGainKey, number>>;
  worstJoints: { jointName: string; meanError: number }[];
}

export type DanceLearnStatus = 'draft' | 'scored' | 'learned' | 'reference-only';

export type CompactLandmarkTuple = [number, number, number];

export type ScanStatus =
  | 'idle'
  | 'streaming'
  | 'fallback'
  | 'tracking'
  | 'kept'
  | 'rejected'
  | 'error';

export interface ScanHudState {
  title: string;
  identifier: string;
  status: ScanStatus;
  currentTimeSec: number;
  frameIndex: number;
  totalFrames: number;
  pctScanned: number;
  detectionPct: number;
  detectedFrames: number;
  scannedFrames: number;
  statusMessage: string;
  verdictBadge: string | null;
  errorMessage: string | null;
}

export interface PreservationReport {
  energyRetainedPct: number;
  peakRetentionPct: number;
  movementErrorSw: number;
  timingDriftMs: number;
  presentationDeltaDeg: number;
  chestOpennessDeltaPct: number;
  headHeightDeltaSw: number;
  breathSynced: boolean;
  weakFlag: boolean;
  weakReasons: string[];
  balanceNote?: string;
  balanceMinMarginMm?: number | null;
  footSkateBeforeMm?: number | null;
  footSkateAfterMm?: number | null;
  physicsSource?: 'rapier-live' | 'physics-offline' | 'unmeasured';
  physicsOfflineError?: string | null;
  physicsSettledOnFloor?: boolean | null;
  physicsFinalBottomYM?: number | null;
  physicsFramesStepped?: number;
  physicsOverrideStatus?: 'PASS' | 'FAIL';
  physicsOverrideReason?: string | null;
  unmeasured?: boolean;
  unmeasuredReason?: string | null;
  energySource?: 'rotation-space' | 'unmeasured';
  flipAudit?: FlipAuditReport;
  summaryLine: string;
  faceImitationLine?: string;
  measuredAt: number;
}

export interface WhisperWord {
  w: string;
  t0: number;
  t1: number;
}

export interface WhisperTranscript {
  words: WhisperWord[];
  durationSec: number;
  phraseBreaksSec: number[];
  sourceName?: string;
}

export interface GraftBenchmarkResult {
  clipName: string;
  maskStartFrame: number;
  maskEndFrame: number;
  interpolationErrSw: number;
  poseBrainErrSw: number;
  ensembleErrSw: number;
  winner: 'interpolation' | 'pose-brain' | 'ensemble';
  note: string;
  measuredAt: number;
}

export interface MirrorTakeComparison {
  takeAName: string;
  takeBName: string;
  framesCompared: number;
  leftVsRightDeltaDeg: number;
  symmetryVerdict: 'symmetric' | 'asymmetry-flagged';
  summary: string;
  measuredAt: number;
}

export interface LongVideoChunkRecord {
  clipId: string;
  chunkIndex: number;
  totalChunks: number;
  startFrame: number;
  endFrame: number;
  overlapFrames: number;
  detectionPct: number;
  frames: KumsenyeMocapRigFile['frames'];
  createdAt: number;
}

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
  anatomyGate?: AnatomyGateReport;
  elbowCheck?: ElbowValidationReport;
  audit?: AuditReport;
  facing?: FacingSolverReport;
  accuracy?: AccuracyReport;
  poseBrain?: PoseBrainInterpretation;
  preservation?: PreservationReport;
  graftBenchmark?: GraftBenchmarkResult;
  whisperTranscript?: WhisperTranscript;
  converterUsed?: ActiveConverterKind;
  converterModelVersion?: string;
  bestScore: number | null;
  status: DanceLearnStatus;
  learnedReason: string | null;
  gains: Partial<Record<CalibrationGainKey, number>>;
  rig: KumsenyeMocapRigFile;
  rounds: TrainingRoundLog[];
  /** Compact quantized 33-landmark pose per frame (null = undetected) for honest Library skeleton playback. */
  previewLandmarks?: (CompactLandmarkTuple[] | null)[];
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
  isCutPoint?: boolean;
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
  | 'audit'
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
  verdictBadge?: string;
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

