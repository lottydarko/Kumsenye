import type { BodyBoneEulerMap } from './kumsenye';

export type ActionBeatKind =
  | 'strike'
  | 'block'
  | 'draw'
  | 'cover'
  | 'clinch'
  | 'throw'
  | 'fall'
  | 'move'
  | 'pose';

export type ActionBeatSourceType = 'learned' | 'posed';

export type ActionCameraId =
  | 'master'
  | 'draw-cu'
  | 'strike-ot'
  | 'reaction-cu'
  | 'fall-low'
  | 'two-shot-tight';

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export interface FingerCurlState {
  thumbCurl: number;   // 0 (straight) .. 1 (curled)
  thumbOppose: number; // -0.5 .. 1.0 (opposition across palm)
  indexCurl: number;
  middleCurl: number;
  ringCurl: number;
  pinkyCurl: number;
  spread: number;      // -0.3 .. 1.0 finger splay
}

export interface GripPreset {
  id: string;
  name: string;
  styleTag: string;
  description: string;
  left: FingerCurlState;
  right: FingerCurlState;
}

export interface AuthoredPoseBeat {
  id: string;
  name: string;
  kind: ActionBeatKind;
  castId?: string;
  bodyPose: BodyBoneEulerMap;
  /** Optional multi-frame neutral-path trajectory for POSED BRIDGE beats. */
  poseFrames?: { t: number; body: BodyBoneEulerMap }[];
  isBridge?: boolean;
  pelvisOffset?: [number, number, number];
  yawOffsetDeg?: number;
  gripLeftId: string;
  gripRightId: string;
  gripLeft: FingerCurlState;
  gripRight: FingerCurlState;
  thumbnailDataUrl: string | null;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ActionMoveSegmentSpec {
  startFrame: number;
  endFrame: number;
  naturalFps: number;
}

export interface ActionBeat {
  id: string;
  kind: ActionBeatKind;
  label: string;
  who: string;
  target: string;
  sourceType: ActionBeatSourceType;
  moveRef?: string;
  poseRef?: string;
  moveSegment?: ActionMoveSegmentSpec;
  t: number;
  dur: number;
  naturalDurFrames: number;
  retimePct: number;
  camera: ActionCameraId;
  cameraOverride?: boolean;
  gripId?: string;
  handedness?: 'left' | 'right' | 'both';
  suggestedByBeatId?: string;
  reactionKind?: 'flinch' | 'stagger' | 'fall';
  /** Amendment 37: per-join blend window (0–12 frames at 24 fps, default 6). */
  joinBlendFrames?: number;
  /** Amendment 37: true when this POSED beat is a generated neutral-path BRIDGE beat. */
  isBridge?: boolean;
  bridgeForJoin?: { prevBeatId: string; nextBeatId: string };
}

export interface ActionFighterSlot {
  castId: string;
  role: 'fighter-a' | 'fighter-b' | 'extra';
  startPos: [number, number, number];
  startYawDeg: number;
}

export interface ActionJoinAuditItem {
  beatId: string;
  prevBeatId: string;
  prevLabel: string;
  nextLabel: string;
  fighterId: string;
  boundaryFrame: number;
  blendFrames: number;
  blendWindowStart: number;
  blendWindowEnd: number;
  preBlendMaxDeg: number;
  preBlendWorstBone: string;
  preBlendHipJumpM: number;
  postBlendMaxDeg: number;
  postBlendWorstBone: string;
  postBlendHipJumpM: number;
  postWorstFrame: number;
  maxBoneJumpDeg: number;
  worstBone: string;
  hipJumpM: number;
  status: 'OK' | 'FAILED';
  reason: string | null;
  retimeCostWarning: string | null;
  bridgeRefusedReason: string | null;
  bridgeBeatId: string | null;
}

export interface ActionContactProposal {
  id: string;
  strikerBeatId: string;
  strikerId: string;
  targetId: string;
  impactFrame: number;
  closestDistM: number;
  contactZone: 'head' | 'torso' | 'guard';
  suggestedReaction: 'flinch' | 'stagger' | 'fall';
  dismissed?: boolean;
  acceptedBeatId?: string;
}

export interface ActionRapierFallReport {
  beatId: string;
  fighterId: string;
  source: 'rapier-live' | 'physics-offline';
  gravityMps2: number;
  floorY: number;
  settledOnFloor: boolean | null;
  finalBottomYM: number | null;
  finalVelYMps: number | null;
  overrideGuardPassed: boolean;
  note: string;
}

export interface ActionBuilderGap {
  id: string;
  severity: 'gap' | 'failed-beat' | 'warning';
  category: 'contact' | 'continuity' | 'fingers' | 'prop' | 'physics' | 'beat-kind';
  title: string;
  detail: string;
  beatId?: string;
}

export interface ActionSequenceSceneFile {
  app: 'kumsenye-scene';
  version: 1;
  archetype: 'action';
  id: string;
  title: string;
  fps: 24;
  fighters: ActionFighterSlot[];
  beats: ActionBeat[];
  posedLibrary: AuthoredPoseBeat[];
  dismissedProposalIds?: string[];
  /** Amendment 37: Anatomy Gate refusal reasons recorded per join key `${prevBeatId}->${nextBeatId}`. */
  joinBridgeRefusals?: Record<string, string>;
  networkSyncTarget: 'am36-library-pending' | 'local-only';
  createdAt: number;
  updatedAt: number;
}

export interface LearnedMoveSegmentPreset {
  id: string;
  label: string;
  startFrame: number;
  endFrame: number;
  recommendedKind: ActionBeatKind;
}

export interface ActionLearnedMove {
  id: string;
  name: string;
  sourcePack: string;
  category: string;
  fps: number;
  detectionPct: number;
  pelvisTravelM: number;
  frames: {
    t: number;
    body: BodyBoneEulerMap;
    __pelvisT?: [number, number, number];
  }[];
  segments: LearnedMoveSegmentPreset[];
}

export interface FighterEvaluatedPose {
  castId: string;
  worldPos: [number, number, number];
  worldYawDeg: number;
  bodyPose: BodyBoneEulerMap;
  pelvisT: [number, number, number] | null;
  fingerBones: Record<string, [number, number, number]>;
  gripLeft: FingerCurlState;
  gripRight: FingerCurlState;
  activeBeat: ActionBeat | null;
  activeBeatSourceLabel: 'LEARNED' | 'POSED' | 'REST';
  sourceClipFrame: number | null;
  fallFloorYDeltaM: number;
  jointWorldApprox: {
    pelvis: [number, number, number];
    torso: [number, number, number];
    head: [number, number, number];
    handL: [number, number, number];
    handR: [number, number, number];
    footL: [number, number, number];
    footR: [number, number, number];
  };
}

export interface ActionFrameEvaluation {
  frame: number;
  timeSec: number;
  activeCamera: ActionCameraId;
  cameraReason: string;
  fighters: Record<string, FighterEvaluatedPose>;
  activeContacts: ActionContactProposal[];
}
