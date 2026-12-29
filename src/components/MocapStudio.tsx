import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  CameraOff,
  Crosshair,
  Download,
  FileAudio,
  FileBox,
  Film,
  Link2,
  Play,
  RotateCcw,
  ScanFace,
  Sparkles,
  Square,
  Upload,
  User,
} from 'lucide-react';
import { extractLipSyncRigFromAudioFile } from '../lib/audioLipSync';
import {
  deleteCompareSession,
  listCompareSessions,
  saveCompareSession,
  type CompareSession,
} from '../lib/compareStore';
import { evaluateFaceDriver, validatePerformanceOrFaceRig } from '../lib/driver';
import {
  appendTrainingSample,
  clearSavedCalibration,
  EMOTION_LABELS,
  EMOTION_META,
  getSampleCounts,
  loadSavedCalibration,
  saveCalibration,
  suggestNextTrainingTarget,
  trainEmotionModel,
  type EmotionLabel,
  type EmotionPrediction,
  type TrainedEmotionModel,
  type TrainingSample,
} from '../lib/emotionTrainer';
import {
  BONE_STRUCTURE_LOOPS,
  createFaceTracker,
  DEFAULT_BASELINE,
  FACE_MESH_CONTOURS,
  getFrameIntervalMs,
  LIP_MESH_TRIANGLES,
  LIP_MESH_VERTICAL_PAIRS,
  loadSavedLipBaseline,
  MOUTH_BONE_MESH_EDGES,
  NEUTRAL_EXPRESSION,
  saveLipBaseline,
  type FaceMuscleConfidence,
  type GeometricBaseline,
  type LiveExpression,
  type MediaPipeFaceTracker,
  type RawLipSample,
} from '../lib/faceTracker';
import {
  clearFaceOverlayConfig,
  DEFAULT_FACE_OVERLAY_CONFIG,
  loadFaceOverlayConfig,
  saveFaceOverlayConfig,
  type FaceOverlayConfig,
  type FaceOverlayStyle,
} from '../lib/faceOverlaySystem';
import { savePersonFaceCapture } from '../lib/faceLibrary';
import { evaluateMirrorSymmetry } from '../lib/graftEngine';
import { computeComparisonStats } from '../lib/lipCalibration';
import {
  createPoseTracker,
  drawPoseFramingOverlay,
  EMPTY_BODY_POSE,
  type LiveBodyPose,
  type MediaPipePoseTracker,
  type RigRestSnapshot,
} from '../lib/poseTracker';
import { parseWhisperTranscriptJson, sampleWhisperAtTime } from '../lib/whisperSlot';
import type { MirrorTakeComparison, WhisperTranscript } from '../types/danceBrain';
import {
  DRIVER_GAIN,
  KUMSENYE_FPS,
  type BodyBoneEulerMap,
  type BodyFraming,
  type CastHead,
  type FaceFrame,
  type FullLipFrame,
  type FullLipRigFile,
  type HeadLandmarks,
  type PerformanceFrame,
  type PerformanceRigFile,
  type RigLibraryEntry,
} from '../types/kumsenye';
import { CompareLab } from './CompareLab';
import { RigCurveScope } from './RigCurveScope';
import {
  DEFAULT_MUSCLE_MAP,
  EMPTY_VSPLAT_REPORT,
  VSplatStage,
  type MuscleMapConfig,
  type StageCameraMode,
  type VSplatAssetReport,
} from './VSplatStage';
import {
  UploadedMocapStage,
  type UploadedHeadPose,
  type UploadedStageStats,
} from './UploadedMocapStage';
import type { StudioLightingPreset, UploadedModelRecord } from '../types/kumsenye';

const MUSCLE_MAP_KEY = 'kumsenye_muscle_map_v1';

function loadMuscleMap(): MuscleMapConfig {
  try {
    const raw = window.localStorage.getItem(MUSCLE_MAP_KEY);
    if (!raw) return DEFAULT_MUSCLE_MAP;
    const parsed = JSON.parse(raw) as Partial<MuscleMapConfig>;
    return { ...DEFAULT_MUSCLE_MAP, ...parsed };
  } catch {
    return DEFAULT_MUSCLE_MAP;
  }
}

function saveMuscleMap(cfg: MuscleMapConfig): void {
  try {
    window.localStorage.setItem(MUSCLE_MAP_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota errors
  }
}

function getMuscleLabel(name: string): { group: string; side: string } {
  const side = name.includes('_L_') ? 'L' : name.includes('_R_') ? 'R' : 'C';
  if (name.includes('_Eye') && !name.includes('Eyelid')) return { group: 'Eye Gaze', side };
  if (name.includes('EyelidUpper')) return { group: 'Upper Lid', side };
  if (name.includes('EyelidLower')) return { group: 'Lower Lid', side };
  if (name.includes('Forehead')) return { group: 'Brow', side };
  if (name.includes('Cheek') || name.includes('Nasolabial') || name.includes('Puller')) return { group: 'Cheek', side };
  if (name.includes('Nose') || name.includes('Nostril')) return { group: 'Nose', side };
  if (name === 'FACIAL_C_Jaw' || name === 'FACIAL_C_LowerLipRotation') return { group: 'Jaw Hinge', side };
  if (name.includes('Lip') || name.includes('Mouth') || name.includes('Chin')) return { group: 'Mouth', side };
  return { group: 'Facial', side };
}

function getBoneLiveActivation(name: string, expr: LiveExpression): number {
  if (name.includes('_Eye') && !name.includes('Eyelid'))
    return Math.min(1, Math.hypot(expr.gazeX, expr.gazeY));
  if (name.includes('EyelidUpper')) return name.includes('_L_') ? expr.blinkLeft : expr.blinkRight;
  if (name.includes('EyelidLower'))
    return name.includes('_L_')
      ? Math.max(expr.blinkLeft * 0.85, expr.cheekSquintLeft)
      : Math.max(expr.blinkRight * 0.85, expr.cheekSquintRight);
  if (name.includes('Forehead'))
    return Math.max(name.includes('_L_') ? expr.browRaiseLeft : expr.browRaiseRight, expr.browDown);
  if (name.includes('Cheek') || name.includes('Nasolabial') || name.includes('Puller'))
    return name.includes('_L_')
      ? Math.max(expr.cheekSquintLeft, Math.abs(expr.lipLiftLeft))
      : Math.max(expr.cheekSquintRight, Math.abs(expr.lipLiftRight));
  if (name.includes('Nose') || name.includes('Nostril')) return expr.noseSneer;
  if (name === 'FACIAL_C_Jaw' || name === 'FACIAL_C_LowerLipRotation')
    return Math.max(expr.frame.jawOpen, Math.abs(expr.jawShift));
  if (name.includes('Lip') || name.includes('Mouth') || name.includes('Chin'))
    return Math.min(
      1,
      Math.max(
        expr.frame.jawOpen,
        expr.smile,
        expr.pucker,
        expr.mouthFunnel,
        expr.mouthPress,
        expr.mouthRoll
      )
    );
  return 0;
}

function mouthShapeColor(shape: string): string {
  if (shape.startsWith('Open · Smile') || shape.startsWith('Open · Laugh')) return 'text-[#6E9B7B]';
  if (shape.startsWith('Open')) return 'text-[#E09F3E]';
  if (shape.includes('Smile') || shape.includes('Smirk')) return 'text-[#5EB8E0]';
  if (shape.includes('Press') || shape.includes('Tuck') || shape.includes('Twist') || shape.includes('Frown'))
    return 'text-[#E07A9B]';
  return 'text-[#a1a7b3]';
}

interface MocapStudioProps {
  cast: CastHead[];
  selectedDialogueLabel: string | null;
  landmarkOverrides?: Record<string, HeadLandmarks>;
  onUpdateLandmarks?: (castId: string, next: HeadLandmarks | null) => void;
  sharedVsplatFiles?: Record<string, BinaryAsset>;
  sharedIdleFile?: BinaryAsset | null;
  onIngestStageFiles?: (files: File[]) => Promise<void>;
  uploads?: UploadedModelRecord[];
  activeUploadId?: string | null;
  onSelectUpload?: (id: string | null) => void;
  onUploadFiles?: (files: File[]) => Promise<UploadedModelRecord[]>;
  onSaveRigToLibrary: (
    entry: RigLibraryEntry,
    bindToSelected: boolean,
    audio?: { name: string; url: string }
  ) => void;
}

type InputMode = 'test' | 'camera' | 'video' | 'audio';
type CameraTab = 'track' | 'lips' | 'eyes' | 'train';

function toFullLipFrame(expr: LiveExpression): FullLipFrame {
  return {
    ...expr.frame,
    smile: expr.smile,
    cheekRaise: expr.cheekRaise,
    pucker: expr.pucker,
    browDown: expr.browDown,
    lipLiftLeft: expr.lipLiftLeft,
    lipLiftRight: expr.lipLiftRight,
    lipTwist: expr.lipTwist,
    lipProtrusion: expr.lipProtrusion,
    upperBow: expr.upperBow,
    lipContortion: expr.lipContortion,
    weirdFace: expr.weirdFace,
    blinkLeft: expr.blinkLeft,
    blinkRight: expr.blinkRight,
    eyeWide: expr.eyeWide,
    lipInnerGap: expr.lipInnerGap,
    jawLockedOpen: expr.jawLockedOpen,
    gazeX: expr.gazeX,
    gazeY: expr.gazeY,
    browRaiseLeft: expr.browRaiseLeft,
    browRaiseRight: expr.browRaiseRight,
    cheekSquintLeft: expr.cheekSquintLeft,
    cheekSquintRight: expr.cheekSquintRight,
    noseSneer: expr.noseSneer,
    jawShift: expr.jawShift,
    mouthFunnel: expr.mouthFunnel,
    mouthPress: expr.mouthPress,
    mouthRoll: expr.mouthRoll,
    mouthRollUpper: expr.mouthRollUpper,
    mouthRollLower: expr.mouthRollLower,
    mouthShrugUpper: expr.mouthShrugUpper,
    mouthShrugLower: expr.mouthShrugLower,
    mouthUpperUp: expr.mouthUpperUp,
    mouthLowerDown: expr.mouthLowerDown,
    mouthStretchLeft: expr.mouthStretchLeft,
    mouthStretchRight: expr.mouthStretchRight,
    tongueOut: expr.tongueOut,
    cheekPuff: expr.cheekPuff,
    jawForward: expr.jawForward,
    isRestingFace: expr.isRestingFace,
    restConfidence: expr.restConfidence,
    mouthShape: expr.mouthShape,
  };
}

function fullLipToLiveExpr(f: FullLipFrame): LiveExpression {
  return {
    frame: {
      jawOpen: f.jawOpen,
      mouthWide: f.mouthWide,
      browRaise: f.browRaise,
      blink: f.blink,
    },
    smile: f.smile,
    cheekRaise: f.cheekRaise,
    pucker: f.pucker,
    browDown: f.browDown,
    lipLiftLeft: f.lipLiftLeft,
    lipLiftRight: f.lipLiftRight,
    lipTwist: f.lipTwist,
    lipProtrusion: f.lipProtrusion,
    upperBow: f.upperBow,
    lipContortion: f.lipContortion,
    weirdFace: f.weirdFace,
    blinkLeft: f.blinkLeft,
    blinkRight: f.blinkRight,
    eyeWide: f.eyeWide,
    lipInnerGap: f.lipInnerGap,
    jawLockedOpen: f.jawLockedOpen,
    gazeX: f.gazeX ?? 0,
    gazeY: f.gazeY ?? 0,
    browRaiseLeft: f.browRaiseLeft ?? f.browRaise,
    browRaiseRight: f.browRaiseRight ?? f.browRaise,
    cheekSquintLeft: f.cheekSquintLeft ?? f.cheekRaise,
    cheekSquintRight: f.cheekSquintRight ?? f.cheekRaise,
    noseSneer: f.noseSneer ?? 0,
    jawShift: f.jawShift ?? 0,
    mouthFunnel: f.mouthFunnel ?? 0,
    mouthPress: f.mouthPress ?? 0,
    mouthRoll: f.mouthRoll ?? 0,
    mouthRollUpper: f.mouthRollUpper ?? f.mouthRoll ?? 0,
    mouthRollLower: f.mouthRollLower ?? f.mouthRoll ?? 0,
    mouthShrugUpper: f.mouthShrugUpper ?? 0,
    mouthShrugLower: f.mouthShrugLower ?? 0,
    mouthUpperUp: f.mouthUpperUp ?? 0,
    mouthLowerDown: f.mouthLowerDown ?? 0,
    mouthStretchLeft: f.mouthStretchLeft ?? 0,
    mouthStretchRight: f.mouthStretchRight ?? 0,
    tongueOut: f.tongueOut ?? 0,
    cheekPuff: f.cheekPuff ?? 0,
    jawForward: f.jawForward ?? 0,
    isRestingFace: f.isRestingFace ?? false,
    restConfidence: f.restConfidence ?? 1,
    mouthShape: f.mouthShape ?? 'Rest · Neutral',
  };
}

interface BinaryAsset {
  name: string;
  buffer: ArrayBuffer;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function smoothExpression(
  _prev: LiveExpression,
  raw: LiveExpression,
  neutral: LiveExpression,
  sensitivity: number
): LiveExpression {
  const apply = (val: number, base: number, mult = sensitivity) =>
    round2(clamp01((val - base) * mult));
  const applySigned = (val: number, base: number, mult = sensitivity) =>
    round2(Math.max(-1, Math.min(1, (val - base) * mult)));

  // Low-latency pass-through: faceTracker already runs a tuned OneEuroFilter + holdSnap lock,
  // so applying sensitivity directly avoids double-smoothing lag (~80-160 ms faster response).
  const rawTargetJaw = apply(raw.frame.jawOpen, neutral.frame.jawOpen, sensitivity);
  const jawOpen = rawTargetJaw < 0.055 ? 0 : rawTargetJaw;
  const blinkMult = Math.max(1, sensitivity * 1.05);
  const gazeMult = Math.max(1, Math.min(1.45, 0.85 + sensitivity * 0.25));

  return {
    frame: {
      jawOpen,
      mouthWide: apply(raw.frame.mouthWide, neutral.frame.mouthWide, sensitivity),
      browRaise: apply(raw.frame.browRaise, neutral.frame.browRaise, sensitivity),
      blink: apply(raw.frame.blink, neutral.frame.blink, blinkMult),
    },
    pucker: apply(raw.pucker, neutral.pucker, sensitivity),
    browDown: apply(raw.browDown, neutral.browDown, sensitivity),
    smile: apply(raw.smile, neutral.smile, sensitivity),
    cheekRaise: apply(raw.cheekRaise, neutral.cheekRaise, sensitivity),
    lipLiftLeft: applySigned(raw.lipLiftLeft, neutral.lipLiftLeft, sensitivity),
    lipLiftRight: applySigned(raw.lipLiftRight, neutral.lipLiftRight, sensitivity),
    lipTwist: applySigned(raw.lipTwist, neutral.lipTwist, sensitivity),
    lipProtrusion: apply(raw.lipProtrusion, neutral.lipProtrusion, sensitivity),
    lipContortion: apply(raw.lipContortion, neutral.lipContortion, sensitivity),
    upperBow: applySigned(raw.upperBow, neutral.upperBow, sensitivity),
    weirdFace: apply(raw.weirdFace, neutral.weirdFace, sensitivity),
    blinkLeft: apply(raw.blinkLeft, neutral.blinkLeft, blinkMult),
    blinkRight: apply(raw.blinkRight, neutral.blinkRight, blinkMult),
    eyeWide: apply(raw.eyeWide, neutral.eyeWide, Math.max(1, sensitivity)),
    jawLockedOpen: raw.jawLockedOpen,
    lipInnerGap: raw.lipInnerGap,
    gazeX: applySigned(raw.gazeX, neutral.gazeX, gazeMult),
    gazeY: applySigned(raw.gazeY, neutral.gazeY, gazeMult),
    browRaiseLeft: apply(raw.browRaiseLeft, neutral.browRaiseLeft, sensitivity),
    browRaiseRight: apply(raw.browRaiseRight, neutral.browRaiseRight, sensitivity),
    cheekSquintLeft: apply(raw.cheekSquintLeft, neutral.cheekSquintLeft, sensitivity),
    cheekSquintRight: apply(raw.cheekSquintRight, neutral.cheekSquintRight, sensitivity),
    noseSneer: apply(raw.noseSneer, neutral.noseSneer, sensitivity),
    jawShift: applySigned(raw.jawShift, neutral.jawShift, sensitivity),
    mouthFunnel: apply(raw.mouthFunnel, neutral.mouthFunnel, sensitivity),
    mouthPress: apply(raw.mouthPress, neutral.mouthPress, sensitivity),
    mouthRoll: apply(raw.mouthRoll, neutral.mouthRoll, sensitivity),
    mouthRollUpper: apply(raw.mouthRollUpper, neutral.mouthRollUpper, sensitivity),
    mouthRollLower: apply(raw.mouthRollLower, neutral.mouthRollLower, sensitivity),
    mouthShrugUpper: apply(raw.mouthShrugUpper, neutral.mouthShrugUpper, sensitivity),
    mouthShrugLower: apply(raw.mouthShrugLower, neutral.mouthShrugLower, sensitivity),
    mouthUpperUp: apply(raw.mouthUpperUp, neutral.mouthUpperUp, sensitivity),
    mouthLowerDown: apply(raw.mouthLowerDown, neutral.mouthLowerDown, sensitivity),
    mouthStretchLeft: apply(raw.mouthStretchLeft, neutral.mouthStretchLeft, sensitivity),
    mouthStretchRight: apply(raw.mouthStretchRight, neutral.mouthStretchRight, sensitivity),
    tongueOut: apply(raw.tongueOut, neutral.tongueOut, sensitivity),
    cheekPuff: apply(raw.cheekPuff, neutral.cheekPuff, sensitivity),
    jawForward: apply(raw.jawForward, neutral.jawForward, sensitivity),
    isRestingFace: raw.isRestingFace,
    restConfidence: raw.restConfidence,
    mouthShape: raw.mouthShape,
  };
}

function matchCastIdFromFilename(fileName: string, vsplatCast: CastHead[]): string | null {
  const lower = fileName.toLowerCase();
  for (const head of vsplatCast) {
    const idTokens = [
      head.id.toLowerCase(),
      head.id.toLowerCase().replace(/_/g, '-'),
      head.id.toLowerCase().replace(/-/g, '_'),
      head.name.toLowerCase(),
    ];
    if (idTokens.some((tok) => lower.includes(tok))) return head.id;
  }
  if (lower.includes('teller') || lower.includes('bank')) {
    return vsplatCast.find((h) => h.id.includes('teller') || h.id.includes('bank'))?.id ?? null;
  }
  return null;
}

export function MocapStudio({
  cast,
  selectedDialogueLabel,
  sharedVsplatFiles,
  sharedIdleFile,
  onIngestStageFiles,
  uploads = [],
  activeUploadId,
  onSelectUpload,
  onUploadFiles,
  onSaveRigToLibrary,
}: MocapStudioProps) {
  const vsplatCast = cast.filter((c) => c.kind === 'vsplat');
  const [targetCastId, setTargetCastId] = useState(vsplatCast[0]?.id ?? 'lotty');
  const [stageKind, setStageKind] = useState<'uploaded' | 'vsplat'>('uploaded');
  const [localUploadId, setLocalUploadId] = useState<string | null>(activeUploadId ?? null);
  const [stageLighting, setStageLighting] = useState<StudioLightingPreset>('THE ROOM');
  const [showUploadSkel, setShowUploadSkel] = useState(true);
  const [uploadedStats, setUploadedStats] = useState<UploadedStageStats>({
    loaded: false,
    name: '',
    totalBones: 0,
    mappedContractBones: 0,
    morphCount: 0,
    heightM: 1.9,
  });
  const fileUploadModelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeUploadId !== undefined) setLocalUploadId(activeUploadId);
  }, [activeUploadId]);

  const effectiveUploadId = activeUploadId !== undefined ? activeUploadId : localUploadId;
  const activeUploadRecord = uploads.find((u) => u.id === effectiveUploadId) ?? null;

  const chooseUpload = (id: string | null) => {
    setLocalUploadId(id);
    onSelectUpload?.(id);
  };

  const overlayModelKey = activeUploadRecord?.id ?? 'default';
  const [overlayConfig, setOverlayConfig] = useState<FaceOverlayConfig>(() =>
    loadFaceOverlayConfig(overlayModelKey)
  );
  const [overlayPanelOpen, setOverlayPanelOpen] = useState(false);
  const [overlaySource, setOverlaySource] = useState<'detecting' | 'mediapipe' | 'pixel' | 'geometry' | 'off'>('off');
  const [redetectSignal, setRedetectSignal] = useState(0);

  useEffect(() => {
    setOverlayConfig(loadFaceOverlayConfig(overlayModelKey));
  }, [overlayModelKey]);

  const updateOverlayCfg = (patch: Partial<FaceOverlayConfig>) => {
    setOverlayConfig((prev) => {
      const next = { ...prev, ...patch };
      saveFaceOverlayConfig(overlayModelKey, next);
      return next;
    });
  };

  const [mode, setMode] = useState<InputMode>('test');
  const [sensitivity, setSensitivity] = useState(1.0);
  const [neutralExpr, setNeutralExpr] = useState<LiveExpression>(NEUTRAL_EXPRESSION);
  const [cameraMode, setCameraMode] = useState<StageCameraMode>('face');
  const [resetSignal, setResetSignal] = useState(0);
  const [lowLight, setLowLight] = useState(false);
  const [testingFace, setTestingFace] = useState(true);
  const [showBoneMesh, setShowBoneMesh] = useState(false);
  const [showLipMesh, setShowLipMesh] = useState(false);
  const [showOralRig, setShowOralRig] = useState<boolean>(() => {
    try {
      const v = window.localStorage.getItem('kumsenye_show_oral_rig');
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });
  const [xrayViewMode, setXrayViewMode] = useState<boolean>(false);
  const [lipOffsetY, setLipOffsetY] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('kumsenye_lip_offset_y') ?? '0');
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  });
  const [lipOffsetZ, setLipOffsetZ] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('kumsenye_lip_offset_z') ?? '0');
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  });
  const [showTrainer, setShowTrainer] = useState(false);
  const [cameraTab, setCameraTab] = useState<CameraTab>('track');
  const [lipsCalibrated, setLipsCalibrated] = useState<boolean>(() => {
    const saved = loadSavedLipBaseline();
    return Boolean(saved?.lipsCalibrated);
  });
  const [eyesCalibrated, setEyesCalibrated] = useState<boolean>(() => {
    const saved = loadSavedLipBaseline();
    return Boolean(saved?.eyesCalibrated);
  });
  const [muscleMap, setMuscleMap] = useState<MuscleMapConfig>(() => loadMuscleMap());
  const [showMapperBones, setShowMapperBones] = useState(false);
  const updateMuscleMap = (patch: Partial<MuscleMapConfig>) => {
    setMuscleMap((prev) => {
      const next = { ...prev, ...patch };
      saveMuscleMap(next);
      return next;
    });
  };
  const [lipGain, setLipGain] = useState<number>(() => {
    const saved = loadSavedLipBaseline();
    return typeof saved?.jawGain === 'number' ? saved.jawGain : 0.92;
  });
  const [restFloor, setRestFloor] = useState<number>(() => {
    const saved = loadSavedLipBaseline();
    return typeof saved?.restGapFloor === 'number' ? saved.restGapFloor : 0.08;
  });
  const [holdLock, setHoldLock] = useState<number>(() => {
    const saved = loadSavedLipBaseline();
    return typeof saved?.holdSnap === 'number' ? saved.holdSnap : 0.045;
  });
  const [trainSamples, setTrainSamples] = useState<TrainingSample[]>(() => loadSavedCalibration());
  const [trainedModel, setTrainedModel] = useState<TrainedEmotionModel | null>(() => {
    const saved = loadSavedCalibration();
    return saved.length >= 6 ? trainEmotionModel(saved) : null;
  });
  const [activeTrainLabel, setActiveTrainLabel] = useState<EmotionLabel>('smile');
  const [isTrainingCapture, setIsTrainingCapture] = useState(false);
  const [trainElapsedSec, setTrainElapsedSec] = useState(0);
  const [aiPred, setAiPred] = useState<EmotionPrediction | null>(null);
  const [analyzingProgress, setAnalyzingProgress] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Real Pinoc .vsplat binaries + shared standing-idle.glb clip
  const [localVsplatFiles, setLocalVsplatFiles] = useState<Record<string, BinaryAsset>>({});
  const [localIdleFile, setLocalIdleFile] = useState<BinaryAsset | null>(null);
  const vsplatFiles = sharedVsplatFiles ?? localVsplatFiles;
  const idleFile = sharedIdleFile !== undefined ? sharedIdleFile : localIdleFile;
  const setVsplatFiles = setLocalVsplatFiles;
  const setIdleFile = setLocalIdleFile;
  const [stageReport, setStageReport] = useState<VSplatAssetReport>(EMPTY_VSPLAT_REPORT);

  // Source states
  const [camState, setCamState] = useState<'idle' | 'loading' | 'active'>('idle');
  const [faceLocked, setFaceLocked] = useState(false);
  const [videoInfo, setVideoInfo] = useState<{ name: string; url: string } | null>(null);
  const [videoTrackerReady, setVideoTrackerReady] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [audioInfo, setAudioInfo] = useState<{ name: string; url: string } | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);

  // Expression, body pose & combined recording state
  const [liveExpr, setLiveExpr] = useState<LiveExpression>(NEUTRAL_EXPRESSION);
  const [liveHeadPose, setLiveHeadPose] = useState<UploadedHeadPose | null>(null);
  const [liveBodyPose, setLiveBodyPose] = useState<BodyBoneEulerMap | null>(null);
  const [livePelvisSway, setLivePelvisSway] = useState<[number, number, number] | null>(null);
  const [bodyFraming, setBodyFraming] = useState<BodyFraming>('none');
  const [poseStatus, setPoseStatus] = useState<'idle' | 'loading' | 'active' | 'error'>('idle');
  const [poseError, setPoseError] = useState<string | null>(null);
  const [videoMirror, setVideoMirror] = useState(false);
  const [videoPeopleCount, setVideoPeopleCount] = useState(0);
  const [customDancerLocked, setCustomDancerLocked] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recCount, setRecCount] = useState(0);
  const [recordedFrames, setRecordedFrames] = useState<FaceFrame[]>([]);
  const [fullLipFrames, setFullLipFrames] = useState<FullLipFrame[]>([]);
  const [recordedBodyFrames, setRecordedBodyFrames] = useState<BodyBoneEulerMap[]>([]);
  const [recordedPelvisSway, setRecordedPelvisSway] = useState<([number, number, number] | null)[]>([]);
  const [recordedAudioRef, setRecordedAudioRef] = useState<{ name: string; url: string } | null>(null);
  const [takeName, setTakeName] = useState('mocap_take_01');
  const [playingTake, setPlayingTake] = useState(false);
  const [playbackIdx, setPlaybackIdx] = useState(0);
  const [liveMuscleConf, setLiveMuscleConf] = useState<FaceMuscleConfidence | null>(null);
  const [mirrorTakeA, setMirrorTakeA] = useState<{ label: string; frames: BodyBoneEulerMap[] } | null>(null);
  const [mirrorReport, setMirrorReport] = useState<MirrorTakeComparison | null>(null);
  const [whisperTx, setWhisperTx] = useState<WhisperTranscript | null>(null);
  const [nearWhisperBreak, setNearWhisperBreak] = useState(false);
  const fileWhisperInputRef = useRef<HTMLInputElement>(null);

  // Side-by-side Video Compare & Calibration Lab (persisted locally in IndexedDB)
  const [compareSessions, setCompareSessions] = useState<CompareSession[]>([]);
  const [activeCompareId, setActiveCompareId] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [reanalyzingCompare, setReanalyzingCompare] = useState(false);
  const [reanalyzeProgress, setReanalyzeProgress] = useState<string | null>(null);

  // Refs
  const camVideoRef = useRef<HTMLVideoElement>(null);
  const camOverlayRef = useRef<HTMLCanvasElement>(null);
  const mediaVideoRef = useRef<HTMLVideoElement>(null);
  const mediaOverlayRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<MediaPipeFaceTracker | null>(null);
  const poseTrackerRef = useRef<MediaPipePoseTracker | null>(null);
  const rigRestSnapshotRef = useRef<RigRestSnapshot | null>(null);
  const latestBodyPoseRef = useRef<LiveBodyPose>(EMPTY_BODY_POSE);
  const fileVideoInputRef = useRef<HTMLInputElement>(null);
  const fileAudioInputRef = useRef<HTMLInputElement>(null);
  const fileVSplatInputRef = useRef<HTMLInputElement>(null);
  const fileIdleInputRef = useRef<HTMLInputElement>(null);
  const fileRigImportRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<File | null>(null);
  const videoFallbackRigRef = useRef<FaceFrame[]>([]);
  const recBufferRef = useRef<FaceFrame[]>([]);
  const fullLipBufferRef = useRef<FullLipFrame[]>([]);
  const recBodyBufferRef = useRef<BodyBoneEulerMap[]>([]);
  const recSwayBufferRef = useRef<([number, number, number] | null)[]>([]);
  const rawSampleBufferRef = useRef<(RawLipSample | null)[]>([]);
  const cancelAnalyzeRef = useRef(false);
  const videoMirrorRef = useRef(videoMirror);
  videoMirrorRef.current = videoMirror;
  const latestRawSampleRef = useRef<RawLipSample | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordedMimeRef = useRef<string>('video/webm');
  const isRecordingRef = useRef(false);

  const latestRawRef = useRef<LiveExpression>(NEUTRAL_EXPRESSION);
  const latestExprRef = useRef<LiveExpression>(NEUTRAL_EXPRESSION);
  const neutralRef = useRef<LiveExpression>(NEUTRAL_EXPRESSION);
  const sensitivityRef = useRef(sensitivity);
  const trainedModelRef = useRef<TrainedEmotionModel | null>(trainedModel);
  const trainSamplesRef = useRef<TrainingSample[]>(trainSamples);
  const isTrainingCaptureRef = useRef(isTrainingCapture);
  const activeTrainLabelRef = useRef<EmotionLabel>(activeTrainLabel);
  const lastTrainSampleMsRef = useRef(0);
  const lastTrainRefitCountRef = useRef(trainSamples.length);

  latestExprRef.current = liveExpr;
  neutralRef.current = neutralExpr;
  sensitivityRef.current = sensitivity;
  isRecordingRef.current = isRecording;
  trainedModelRef.current = trainedModel;
  trainSamplesRef.current = trainSamples;
  isTrainingCaptureRef.current = isTrainingCapture;
  activeTrainLabelRef.current = activeTrainLabel;

  const activeHead = vsplatCast.find((h) => h.id === targetCastId) ?? vsplatCast[0];
  const driverEval = evaluateFaceDriver(liveExpr.frame, DRIVER_GAIN);
  const trainCounts = getSampleCounts(trainSamples);
  const trainSuggestion = suggestNextTrainingTarget(trainSamples, trainedModel);

  const stopTrackerAndCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (trackerRef.current) {
      trackerRef.current.close();
      trackerRef.current = null;
    }
    if (poseTrackerRef.current) {
      poseTrackerRef.current.close();
      poseTrackerRef.current = null;
    }
    latestBodyPoseRef.current = EMPTY_BODY_POSE;
    setLiveHeadPose(null);
    setLiveBodyPose(null);
    setLivePelvisSway(null);
    setBodyFraming('none');
    setPoseStatus('idle');
    setPoseError(null);
    if (camVideoRef.current) {
      camVideoRef.current.srcObject = null;
    }
    setCamState('idle');
    setVideoTrackerReady(false);
    setFaceLocked(false);
    setIsTrainingCapture(false);
    isTrainingCaptureRef.current = false;
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      setIsRecording(false);
      setRecordedFrames(recBufferRef.current.slice());
      setRecordedBodyFrames(recBodyBufferRef.current.slice());
    }
  }, []);

  const stopAllPlayback = useCallback(() => {
    setPlayingTake(false);
    setVideoPlaying(false);
    if (mediaVideoRef.current) mediaVideoRef.current.pause();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
  }, []);

  const activeCompareSession =
    compareSessions.find((s) => s.id === activeCompareId) ?? compareSessions[0] ?? null;

  // Load saved comparison sessions from IndexedDB on boot so the user can continue iterating
  useEffect(() => {
    let cancelled = false;
    listCompareSessions().then((rows) => {
      if (cancelled || rows.length === 0) return;
      setCompareSessions(rows);
      setActiveCompareId((prev) => prev ?? rows[0].id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      stopTrackerAndCamera();
      stopAllPlayback();
    };
  }, [stopTrackerAndCamera, stopAllPlayback]);

  // Attach one or more .vsplat and/or standing-idle.glb files (picker or drag-and-drop)
  const ingestStageFiles = useCallback(
    async (files: File[]) => {
      setErrorMessage(null);
      const nextVSplats: Record<string, BinaryAsset> = {};
      let attachedNames: string[] = [];
      let nextIdle: BinaryAsset | null = null;

      for (const file of files) {
        if (/\.vsplat$/i.test(file.name)) {
          const buffer = await file.arrayBuffer();
          const matchedId =
            matchCastIdFromFilename(file.name, vsplatCast) ??
            (files.length === 1 ? activeHead?.id ?? 'lotty' : null);
          if (matchedId) {
            nextVSplats[matchedId] = { name: file.name, buffer };
            attachedNames.push(`${file.name} → ${matchedId}`);
          } else if (activeHead) {
            nextVSplats[activeHead.id] = { name: file.name, buffer };
            attachedNames.push(`${file.name} → ${activeHead.id}`);
          }
        } else if (/\.glb$/i.test(file.name)) {
          const buffer = await file.arrayBuffer();
          nextIdle = { name: file.name, buffer };
          attachedNames.push(`${file.name} (idle clip)`);
        }
      }

      if (Object.keys(nextVSplats).length > 0) {
        if (onIngestStageFiles) {
          await onIngestStageFiles(files);
        } else {
          setVsplatFiles((prev) => ({ ...prev, ...nextVSplats }));
        }
        const matchedKeys = Object.keys(nextVSplats);
        if (!matchedKeys.includes(targetCastId)) {
          setTargetCastId(matchedKeys[0]);
        }
      } else if (nextIdle && onIngestStageFiles) {
        await onIngestStageFiles(files);
      }
      if (nextIdle && !onIngestStageFiles) {
        setIdleFile(nextIdle);
      }
      if (attachedNames.length > 0) {
        setStatusMessage(`Attached ${attachedNames.join(', ')}`);
      }
    },
    [activeHead, targetCastId, vsplatCast, onIngestStageFiles]
  );

  const switchMode = (next: InputMode) => {
    if (next === mode) return;
    stopTrackerAndCamera();
    stopAllPlayback();
    setErrorMessage(null);
    setStatusMessage(null);
    setLiveExpr(NEUTRAL_EXPRESSION);
    setNeutralExpr(NEUTRAL_EXPRESSION);
    setTestingFace(next === 'test');
    setMode(next);
  };

  // Open-ended training elapsed timer + final refit/save on stop
  useEffect(() => {
    if (!isTrainingCapture) {
      if (trainSamplesRef.current.length >= 6) {
        const fitted = trainEmotionModel(trainSamplesRef.current);
        setTrainedModel(fitted);
        saveCalibration(trainSamplesRef.current);
      }
      return;
    }
    const startMs = Date.now();
    setTrainElapsedSec(0);
    const id = window.setInterval(() => {
      setTrainElapsedSec(Math.floor((Date.now() - startMs) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isTrainingCapture]);

  const recordTrainingFeature = (features: number[] | undefined, nowMs: number) => {
    if (!isTrainingCaptureRef.current || !features || nowMs - lastTrainSampleMsRef.current < 100) {
      return;
    }
    lastTrainSampleMsRef.current = nowMs;
    const nextSamples = appendTrainingSample(
      trainSamplesRef.current,
      activeTrainLabelRef.current,
      features
    );
    trainSamplesRef.current = nextSamples;
    setTrainSamples(nextSamples);

    // Live incremental re-fit every 6 samples so actor sees model improve in real time
    if (nextSamples.length >= 6 && nextSamples.length - lastTrainRefitCountRef.current >= 6) {
      lastTrainRefitCountRef.current = nextSamples.length;
      const fitted = trainEmotionModel(nextSamples);
      trainedModelRef.current = fitted;
      setTrainedModel(fitted);
      saveCalibration(nextSamples);
    }
  };

  const handleResetTrainer = () => {
    setIsTrainingCapture(false);
    isTrainingCaptureRef.current = false;
    trainSamplesRef.current = [];
    trainedModelRef.current = null;
    lastTrainRefitCountRef.current = 0;
    setTrainSamples([]);
    setTrainedModel(null);
    setAiPred(null);
    setTrainElapsedSec(0);
    clearSavedCalibration();
    setStatusMessage('Cleared trained emotion calibration.');
  };

  const handleExportCalibration = () => {
    if (trainSamples.length === 0) return;
    const payload = { version: 1, samples: trainSamples, model: trainedModel };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kumsenye-emotion-calibration.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const drawDots = (
    canvas: HTMLCanvasElement | null,
    video: HTMLVideoElement,
    pts: { x: number; y: number }[] | undefined,
    mirror: boolean,
    expr?: LiveExpression
  ) => {
    if (!canvas) return;
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!pts || pts.length < 400) return;

    const px = (i: number) => (mirror ? 1 - pts[i].x : pts[i].x) * canvas.width;
    const py = (i: number) => pts[i].y * canvas.height;

    const drawLoop = (indices: readonly number[], color: string, width: number) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      indices.forEach((idx, k) => {
        if (k === 0) ctx.moveTo(px(idx), py(idx));
        else ctx.lineTo(px(idx), py(idx));
      });
      ctx.stroke();
    };

    // Perioral & mandibular mouth bone mesh (philtrum, levators, risorius, mentalis, TMJ struts)
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(94, 184, 224, 0.42)';
    ctx.lineWidth = 0.85;
    for (const [a, b] of MOUTH_BONE_MESH_EDGES) {
      ctx.moveTo(px(a), py(a));
      ctx.lineTo(px(b), py(b));
    }
    ctx.stroke();

    // Underlying craniofacial bone structure (mandible, zygomatic arches, brow ridge, midline)
    drawLoop(BONE_STRUCTURE_LOOPS.mandible, 'rgba(94, 184, 224, 0.34)', 1.2);
    drawLoop(BONE_STRUCTURE_LOOPS.zygomaL, 'rgba(94, 184, 224, 0.32)', 1.1);
    drawLoop(BONE_STRUCTURE_LOOPS.zygomaR, 'rgba(94, 184, 224, 0.32)', 1.1);
    drawLoop(BONE_STRUCTURE_LOOPS.browRidge, 'rgba(110, 155, 123, 0.35)', 1.0);
    drawLoop(BONE_STRUCTURE_LOOPS.midline, 'rgba(255, 255, 255, 0.2)', 0.9);

    // Zygomaticus major smile muscle pull vectors glow with composite smile strength
    const smileAlpha = Math.min(0.95, 0.2 + (expr?.smile ?? 0) * 0.75);
    drawLoop(BONE_STRUCTURE_LOOPS.zygomaticusL, `rgba(94, 146, 184, ${smileAlpha})`, 1.2);
    drawLoop(BONE_STRUCTURE_LOOPS.zygomaticusR, `rgba(94, 146, 184, ${smileAlpha})`, 1.2);

    // Cheek squint & nose wrinkler / levator labii muscle tension lines
    const sqL = expr?.cheekSquintLeft ?? 0;
    const sqR = expr?.cheekSquintRight ?? 0;
    const sneer = expr?.noseSneer ?? 0;
    if (sqL > 0.08 || sqR > 0.08) {
      drawLoop([205, 50, 123], `rgba(110, 155, 123, ${Math.min(0.9, 0.2 + (mirror ? sqR : sqL) * 0.75)})`, 1.25);
      drawLoop([425, 280, 352], `rgba(110, 155, 123, ${Math.min(0.9, 0.2 + (mirror ? sqL : sqR) * 0.75)})`, 1.25);
    }
    if (sneer > 0.08) {
      const snColor = `rgba(224, 122, 155, ${Math.min(0.95, 0.2 + sneer * 0.75)})`;
      drawLoop([198, 129, 203], snColor, 1.25);
      drawLoop([420, 358, 423], snColor, 1.25);
    }

    // High-contrast facial contour loops (eye loops flare amber during blinks/winks)
    const blL = mirror ? (expr?.blinkRight ?? 0) : (expr?.blinkLeft ?? 0);
    const blR = mirror ? (expr?.blinkLeft ?? 0) : (expr?.blinkRight ?? 0);
    drawLoop(FACE_MESH_CONTOURS.leftBrow, 'rgba(110, 155, 123, 0.92)', 1.5);
    drawLoop(FACE_MESH_CONTOURS.rightBrow, 'rgba(110, 155, 123, 0.92)', 1.5);
    drawLoop(
      FACE_MESH_CONTOURS.leftEye,
      blL > 0.35 ? 'rgba(244, 183, 74, 0.98)' : 'rgba(197, 123, 123, 0.95)',
      blL > 0.35 ? 2.1 : 1.4
    );
    drawLoop(
      FACE_MESH_CONTOURS.rightEye,
      blR > 0.35 ? 'rgba(244, 183, 74, 0.98)' : 'rgba(197, 123, 123, 0.95)',
      blR > 0.35 ? 2.1 : 1.4
    );

    // Iris tracking circles & live gaze direction vectors (landmarks 468 & 473)
    if (pts.length >= 478) {
      const gx = (expr?.gazeX ?? 0) * (mirror ? 1 : -1);
      const gy = expr?.gazeY ?? 0;
      const drawIris = (centerIdx: number, edgeIdx: number) => {
        const cx = px(centerIdx);
        const cy = py(centerIdx);
        const rx = Math.max(3, Math.hypot(px(edgeIdx) - cx, py(edgeIdx) - cy));
        ctx.beginPath();
        ctx.arc(cx, cy, rx, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(94, 184, 224, 0.92)';
        ctx.lineWidth = 1.15;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 1.6, 0, Math.PI * 2);
        ctx.fillStyle = '#5EB8E0';
        ctx.fill();
        if (Math.hypot(gx, gy) > 0.08) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + gx * rx * 2.2, cy - gy * rx * 1.8);
          ctx.strokeStyle = 'rgba(94, 184, 224, 0.95)';
          ctx.lineWidth = 1.35;
          ctx.stroke();
        }
      };
      drawIris(468, 469);
      drawIris(473, 474);
    }

    // Triangulated vermilion lip mesh surface + wireframe
    const isOpen = Boolean(expr?.jawLockedOpen);
    const lipFill =
      (expr?.weirdFace ?? 0) > 0.55
        ? 'rgba(224, 122, 155, 0.24)'
        : isOpen
          ? 'rgba(224, 159, 62, 0.24)'
          : (expr?.smile ?? 0) > 0.35
            ? 'rgba(94, 184, 224, 0.20)'
            : 'rgba(224, 159, 62, 0.14)';
    const lipStroke =
      (expr?.weirdFace ?? 0) > 0.55
        ? 'rgba(224, 122, 155, 0.95)'
        : isOpen
          ? 'rgba(244, 183, 74, 0.98)'
          : (expr?.smile ?? 0) > 0.35
            ? 'rgba(94, 184, 224, 0.95)'
            : 'rgba(224, 159, 62, 0.9)';

    ctx.beginPath();
    for (const [a, b, c] of LIP_MESH_TRIANGLES) {
      ctx.moveTo(px(a), py(a));
      ctx.lineTo(px(b), py(b));
      ctx.lineTo(px(c), py(c));
      ctx.closePath();
    }
    ctx.fillStyle = lipFill;
    ctx.fill();
    ctx.strokeStyle = isOpen ? 'rgba(244, 183, 74, 0.5)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Outer & inner vermilion border contours
    drawLoop(FACE_MESH_CONTOURS.lipsOuter, lipStroke, 1.5);
    drawLoop(FACE_MESH_CONTOURS.lipsInner, isOpen ? 'rgba(255, 240, 200, 0.95)' : 'rgba(255, 255, 255, 0.7)', 1.15);

    // 5-pair inner-lip opening caliper bars (visualize exact jaw/lip separation across mouth)
    ctx.beginPath();
    ctx.strokeStyle = isOpen ? 'rgba(244, 183, 74, 0.85)' : 'rgba(110, 155, 123, 0.55)';
    ctx.lineWidth = isOpen ? 1.2 : 0.8;
    for (const [u, l] of LIP_MESH_VERTICAL_PAIRS) {
      ctx.moveTo(px(u), py(u));
      ctx.lineTo(px(l), py(l));
    }
    ctx.stroke();

    // Precision placement anchor dots: Cupid's bow (0), inner parting (13/14), lower outer (17)
    for (const idx of [0, 13, 14, 17]) {
      ctx.beginPath();
      ctx.arc(px(idx), py(idx), 1.9, 0, Math.PI * 2);
      ctx.fillStyle = idx === 13 || idx === 14 ? '#FFFFFF' : '#E09F3E';
      ctx.fill();
    }

    // Live lip-corner lift markers + precision crosshairs
    const liftL = expr?.lipLiftLeft ?? 0;
    const liftR = expr?.lipLiftRight ?? 0;
    const drawCornerVec = (idx: number, lift: number) => {
      const cx = px(idx);
      const cy = py(idx);
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy);
      ctx.lineTo(cx + 4, cy);
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx, cy + 4);
      ctx.strokeStyle = lift > 0.15 ? '#5EB8E0' : '#E09F3E';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = lift > 0.15 ? '#5EB8E0' : '#E09F3E';
      ctx.fill();
      if (Math.abs(lift) > 0.12) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - lift * 18);
        ctx.strokeStyle = lift > 0 ? 'rgba(94, 184, 224, 0.95)' : 'rgba(224, 122, 155, 0.95)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    };
    drawCornerVec(61, mirror ? liftR : liftL);
    drawCornerVec(291, mirror ? liftL : liftR);
  };

  // --- Mode 1: Live Camera ---
  const startCamera = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setTestingFace(false);
    setCamState('loading');
    stopAllPlayback();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('idle');
      setErrorMessage('Camera unavailable. Switch to Video + Audio or Audio Only.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        // Capture microphone audio alongside video for one-take face + body + audio recording
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 60 },
            facingMode: 'user',
          },
          audio: true,
        });
      } catch {
        // Fall back cleanly to video-only if mic is denied or absent
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 60 },
            facingMode: 'user',
          },
          audio: false,
        });
      }
      streamRef.current = stream;
      if (camVideoRef.current) {
        camVideoRef.current.srcObject = stream;
        await camVideoRef.current.play();
      }
      trackerRef.current = await createFaceTracker('VIDEO', true);
      setCamState('active');
      // Load MediaPipe Pose Landmarker alongside Face Landmarker on the same feed.
      // If Pose fails to load, surface the error clearly and keep Face mocap + Record working alone.
      setPoseStatus('loading');
      setPoseError(null);
      createPoseTracker()
        .then((pt) => {
          if (!streamRef.current) {
            pt.close();
            return;
          }
          poseTrackerRef.current = pt;
          setPoseStatus('active');
          setPoseError(null);
        })
        .catch((err) => {
          if (!streamRef.current) return;
          setPoseStatus('error');
          setPoseError(
            err instanceof Error
              ? `Pose Landmarker failed: ${err.message} — face mocap continues alone.`
              : 'Pose Landmarker failed to load — face mocap continues alone.'
          );
        });
    } catch (err) {
      stopTrackerAndCamera();
      setErrorMessage(
        err instanceof Error
          ? `${err.message} — try Video + Audio or Audio Only.`
          : 'Could not start camera.'
      );
    }
  };

  useEffect(() => {
    if (mode !== 'camera' || camState !== 'active') return;
    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: (now: number) => void) => number;
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    let cancelled = false;
    let rafId = 0;
    let rvfcId = 0;
    let lastVideoTime = -1;
    let lastRecMs = performance.now();
    const recInterval = getFrameIntervalMs();
    let localFaceLocked = false;
    let missHoldFrames = 0;
    let lastLowLight = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const vid = camVideoRef.current as VideoWithRVFC | null;
      if (vid && typeof vid.requestVideoFrameCallback === 'function') {
        rvfcId = vid.requestVideoFrameCallback(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      if (cancelled) return;
      const video = camVideoRef.current;
      const tracker = trackerRef.current;
      if (video && tracker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        let expression: LiveExpression | undefined;
        let avgLuma: number | undefined;
        try {
          const fRes = tracker.detectVideoFrame(video, now, true, trainedModelRef.current);
          const { landmarks, muscleConfidence, features, aiPrediction, rawSample, structure } = fRes;
          expression = fRes.expression;
          avgLuma = fRes.avgLuma;
          if (muscleConfidence) setLiveMuscleConf(muscleConfidence);

          if (expression) {
            missHoldFrames = 0;
            drawDots(camOverlayRef.current, video, landmarks, true, expression);
            if (!localFaceLocked) {
              localFaceLocked = true;
              setFaceLocked(true);
            }
            if (structure) {
              setLiveHeadPose({
                pitch: Math.max(-38, Math.min(38, structure.headPitchDeg * 0.75)),
                yaw: Math.max(-52, Math.min(52, -structure.headYawDeg * 0.85)),
                roll: Math.max(-32, Math.min(32, structure.headRollDeg * 0.7)),
              });
            }
            latestRawRef.current = expression;
            latestRawSampleRef.current = rawSample ?? null;
            recordTrainingFeature(features, now);
            if (aiPrediction) setAiPred(aiPrediction);
            const next = smoothExpression(
              latestExprRef.current,
              expression,
              neutralRef.current,
              sensitivityRef.current
            );
            latestExprRef.current = next;
            setLiveExpr(next);
          } else {
            // Hold last face lock briefly across momentary dim-room or fast-motion misses
            missHoldFrames += 1;
            if (missHoldFrames > 10) {
              drawDots(camOverlayRef.current, video, undefined, true);
              if (localFaceLocked) {
                localFaceLocked = false;
                setFaceLocked(false);
              }
            }
          }
        } catch (err) {
          console.warn('[mocap] face frame skipped:', err);
        }

        // Run Pose Landmarker (33 world landmarks) on the exact same camera frame
        const poseTracker = poseTrackerRef.current;
        if (poseTracker) {
          try {
            const bPose = poseTracker.detectVideoFrame(
              video,
              now,
              rigRestSnapshotRef.current,
              true
            );
            latestBodyPoseRef.current = bPose;
            setBodyFraming((prev) => (prev === bPose.framing ? prev : bPose.framing));
            setLiveBodyPose(Object.keys(bPose.bones).length > 0 ? bPose.bones : null);
            setLivePelvisSway(bPose.framing === 'full' ? bPose.pelvisSway : null);

            // Draw framing outline (green = full, amber = waist-up) + tracked skeleton on top of overlay
            const ov = camOverlayRef.current;
            if (ov) {
              if (ov.width !== video.videoWidth || ov.height !== video.videoHeight) {
                ov.width = video.videoWidth;
                ov.height = video.videoHeight;
              }
              const oCtx = ov.getContext('2d');
              if (oCtx) {
                if (!expression) {
                  oCtx.clearRect(0, 0, ov.width, ov.height);
                }
                drawPoseFramingOverlay(oCtx, ov.width, ov.height, bPose, true);
              }
            }
          } catch (err) {
            console.warn('[mocap] pose frame skipped:', err);
          }
        }

        if (typeof avgLuma === 'number') {
          const isDark = avgLuma < 58;
          if (isDark !== lastLowLight) {
            lastLowLight = isDark;
            setLowLight(isDark);
          }
        }
      }

      if (isRecordingRef.current && now - lastRecMs >= recInterval) {
        lastRecMs = now;
        recBufferRef.current.push({ ...latestExprRef.current.frame });
        fullLipBufferRef.current.push(toFullLipFrame(latestExprRef.current));
        // Only record body bones actually tracked on this frame (waist-up omits legs & pelvis)
        recBodyBufferRef.current.push({ ...latestBodyPoseRef.current.bones });
        recSwayBufferRef.current.push(
          latestBodyPoseRef.current.framing === 'full' && latestBodyPoseRef.current.pelvisSway
            ? [...latestBodyPoseRef.current.pelvisSway]
            : null
        );
        rawSampleBufferRef.current.push(
          latestRawSampleRef.current ? { ...latestRawSampleRef.current } : null
        );
        if (recBufferRef.current.length % 4 === 0) {
          setRecCount(recBufferRef.current.length);
        }
      }

      scheduleNext();
    };

    scheduleNext();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      const vid = camVideoRef.current as VideoWithRVFC | null;
      if (vid && rvfcId && typeof vid.cancelVideoFrameCallback === 'function') {
        vid.cancelVideoFrameCallback(rvfcId);
      }
    };
  }, [mode, camState]);

  // --- Mode 2: Video + Audio ---
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMessage(null);
    setStatusMessage('Loading video...');
    setMediaBusy(true);
    stopTrackerAndCamera();
    stopAllPlayback();

    const url = URL.createObjectURL(file);
    videoFileRef.current = file;
    const slug = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    setTakeName(slug || 'video_mocap');
    setVideoInfo({ name: file.name, url });
    setAudioInfo(null);
    setRecordedFrames([]);
    setFullLipFrames([]);
    setRecordedBodyFrames([]);
    setRecordedPelvisSway([]);
    setVideoPeopleCount(0);
    setCustomDancerLocked(false);
    recBufferRef.current = [];
    fullLipBufferRef.current = [];
    recBodyBufferRef.current = [];
    recSwayBufferRef.current = [];
    rawSampleBufferRef.current = [];
    setRecCount(0);

    try {
      const { rig } = await extractLipSyncRigFromAudioFile(file);
      videoFallbackRigRef.current = rig.frames;
    } catch {
      videoFallbackRigRef.current = [];
    }

    let faceOk = false;
    try {
      trackerRef.current = await createFaceTracker('VIDEO', false);
      setVideoTrackerReady(true);
      faceOk = true;
    } catch (err) {
      setVideoTrackerReady(false);
      setErrorMessage(
        err instanceof Error
          ? `Face tracker failed: ${err.message} — body/audio fallback active.`
          : 'Face tracker failed to load — body/audio fallback active.'
      );
    }

    // Load multi-dancer Pose Landmarker (tracks up to 4 people, locks onto main dancer in front)
    setPoseStatus('loading');
    setPoseError(null);
    let poseOk = false;
    try {
      poseTrackerRef.current = await createPoseTracker({ numPoses: 4 });
      setPoseStatus('active');
      poseOk = true;
    } catch (err) {
      setPoseStatus('error');
      setPoseError(
        err instanceof Error
          ? `Pose Landmarker failed: ${err.message} — face/audio still active.`
          : 'Pose Landmarker failed to load — face/audio still active.'
      );
    }

    if (poseOk) {
      setCameraMode('body');
      setStatusMessage(
        faceOk
          ? 'Ready — click Copy Main Dancer to extract full choreography, or Play Video.'
          : 'Body tracker ready — click Copy Main Dancer to copy the front dancer.'
      );
    } else if (faceOk) {
      setStatusMessage('Face tracker ready — press Play Video.');
    } else {
      setStatusMessage('Using audio lip-sync fallback for this video.');
    }
    setMediaBusy(false);
  };

  useEffect(() => {
    if (mode !== 'video' || !videoPlaying) return;
    let rafId = 0;
    let lastTime = -1;
    let lastRecMs = performance.now();
    const recInterval = getFrameIntervalMs();
    let localFaceLocked = false;

    const tick = (now: number) => {
      const video = mediaVideoRef.current;
      if (!video || video.paused || video.ended) {
        setVideoPlaying(false);
        return;
      }

      if (video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        let nextExpr: LiveExpression | undefined;
        let drewFace = false;
        const mMirror = videoMirrorRef.current;

        if (trackerRef.current && videoTrackerReady) {
          try {
            const { landmarks, expression, muscleConfidence, features, aiPrediction, rawSample, structure } =
              trackerRef.current.detectVideoFrame(video, now, true, trainedModelRef.current);
            if (muscleConfidence) setLiveMuscleConf(muscleConfidence);
            drawDots(mediaOverlayRef.current, video, landmarks, mMirror, expression);
            drewFace = Boolean(expression);
            const found = Boolean(expression);
            if (found !== localFaceLocked) {
              localFaceLocked = found;
              setFaceLocked(found);
            }
            if (expression) {
              if (structure) {
                setLiveHeadPose({
                  pitch: Math.max(-38, Math.min(38, structure.headPitchDeg * 0.75)),
                  yaw: Math.max(-52, Math.min(52, (mMirror ? -1 : 1) * structure.headYawDeg * 0.85)),
                  roll: Math.max(-32, Math.min(32, (mMirror ? 1 : -1) * structure.headRollDeg * 0.7)),
                });
              }
              latestRawRef.current = expression;
              latestRawSampleRef.current = rawSample ?? null;
              recordTrainingFeature(features, now);
              if (aiPrediction) setAiPred(aiPrediction);
              nextExpr = smoothExpression(
                latestExprRef.current,
                expression,
                neutralRef.current,
                sensitivityRef.current
              );
            }
          } catch (err) {
            console.warn('[mocap] video face frame skipped:', err);
          }
        }
        if (whisperTx) {
          const wSample = sampleWhisperAtTime(whisperTx, video.currentTime);
          setNearWhisperBreak(wSample.nearPhraseBreak);
        }

        // Run multi-dancer Pose Landmarker locking onto the main dancer in the front
        const poseTracker = poseTrackerRef.current;
        if (poseTracker) {
          try {
            const bPose = poseTracker.detectVideoFrame(
              video,
              now,
              rigRestSnapshotRef.current,
              mMirror
            );
            latestBodyPoseRef.current = bPose;
            setBodyFraming((prev) => (prev === bPose.framing ? prev : bPose.framing));
            setVideoPeopleCount((prev) =>
              prev === (bPose.peopleCount ?? 0) ? prev : (bPose.peopleCount ?? 0)
            );
            setLiveBodyPose(Object.keys(bPose.bones).length > 0 ? bPose.bones : null);
            setLivePelvisSway(bPose.framing === 'full' ? bPose.pelvisSway : null);

            const ov = mediaOverlayRef.current;
            if (ov) {
              if (ov.width !== video.videoWidth || ov.height !== video.videoHeight) {
                ov.width = video.videoWidth;
                ov.height = video.videoHeight;
              }
              const oCtx = ov.getContext('2d');
              if (oCtx) {
                if (!drewFace) {
                  oCtx.clearRect(0, 0, ov.width, ov.height);
                }
                drawPoseFramingOverlay(oCtx, ov.width, ov.height, bPose, mMirror);
              }
            }
          } catch (err) {
            console.warn('[mocap] video pose frame skipped:', err);
          }
        }

        if (!nextExpr && videoFallbackRigRef.current.length > 0) {
          const fIdx = Math.min(
            videoFallbackRigRef.current.length - 1,
            Math.max(0, Math.floor(video.currentTime * KUMSENYE_FPS))
          );
          const frame = videoFallbackRigRef.current[fIdx];
          nextExpr = {
            ...NEUTRAL_EXPRESSION,
            frame,
            blinkLeft: frame.blink,
            blinkRight: frame.blink,
          };
        }

        if (nextExpr) {
          latestExprRef.current = nextExpr;
          setLiveExpr(nextExpr);
        }
      }

      if (isRecordingRef.current && now - lastRecMs >= recInterval) {
        lastRecMs = now;
        recBufferRef.current.push({ ...latestExprRef.current.frame });
        fullLipBufferRef.current.push(toFullLipFrame(latestExprRef.current));
        recBodyBufferRef.current.push({ ...latestBodyPoseRef.current.bones });
        recSwayBufferRef.current.push(
          latestBodyPoseRef.current.framing === 'full' && latestBodyPoseRef.current.pelvisSway
            ? [...latestBodyPoseRef.current.pelvisSway]
            : null
        );
        rawSampleBufferRef.current.push(
          latestRawSampleRef.current ? { ...latestRawSampleRef.current } : null
        );
        if (recBufferRef.current.length % 4 === 0) {
          setRecCount(recBufferRef.current.length);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, videoPlaying, videoTrackerReady]);

  // --- Mode 3: Audio Only ---
  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMessage(null);
    setStatusMessage('Analyzing audio...');
    setMediaBusy(true);
    stopTrackerAndCamera();
    stopAllPlayback();

    try {
      const { rig, objectUrl, durationSec } = await extractLipSyncRigFromAudioFile(file);
      const slug = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
      setTakeName(slug || 'audio_take');
      setAudioInfo({ name: file.name, url: objectUrl });
      setRecordedFrames(rig.frames);
      setFullLipFrames([]);
      setPlaybackIdx(0);
      setStatusMessage(`${rig.frames.length}f (${durationSec.toFixed(1)}s @ 24 fps)`);
      setPlayingTake(true);
    } catch {
      setErrorMessage('Could not decode audio file.');
      setStatusMessage(null);
    } finally {
      setMediaBusy(false);
    }
  };

  useEffect(() => {
    if (!playingTake || recordedFrames.length === 0) return;

    const audioSrc =
      mode === 'audio' ? audioInfo?.url : recordedAudioRef?.url ?? undefined;
    if (audioSrc) {
      const el = new Audio(audioSrc);
      el.currentTime = 0;
      el.play().catch(() => {});
      audioElRef.current = el;
    }

    const applyPlaybackFrame = (frameIdx: number) => {
      const bFrame = recordedBodyFrames[frameIdx];
      setLiveBodyPose(bFrame && Object.keys(bFrame).length > 0 ? bFrame : null);
      setLivePelvisSway(recordedPelvisSway[frameIdx] ?? null);

      const rich = fullLipFrames[frameIdx];
      if (rich) {
        setLiveExpr(fullLipToLiveExpr(rich));
        return;
      }
      const cur = recordedFrames[frameIdx];
      setLiveExpr({
        ...NEUTRAL_EXPRESSION,
        frame: cur,
        blinkLeft: cur.blink,
        blinkRight: cur.blink,
      });
    };

    let idx = 0;
    setPlaybackIdx(0);
    applyPlaybackFrame(0);

    const timer = window.setInterval(() => {
      idx += 1;
      if (idx >= recordedFrames.length) {
        window.clearInterval(timer);
        setPlayingTake(false);
        setPlaybackIdx(0);
        setLiveExpr(NEUTRAL_EXPRESSION);
        setLiveBodyPose(null);
        setLivePelvisSway(null);
        if (audioElRef.current) {
          audioElRef.current.pause();
          audioElRef.current = null;
        }
        return;
      }
      setPlaybackIdx(idx);
      applyPlaybackFrame(idx);
    }, getFrameIntervalMs());

    return () => {
      window.clearInterval(timer);
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
    };
  }, [playingTake, recordedFrames, fullLipFrames, recordedBodyFrames, recordedPelvisSway, recordedAudioRef, mode, audioInfo]);

  // Deterministic 1-click Test Face loop so users can verify vsplat bone motion independently of webcam lighting
  useEffect(() => {
    if (!testingFace) return;
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const t = step / KUMSENYE_FPS;
      const phase = t % 4.0;
      const pulse = (start: number, end: number) =>
        phase >= start && phase < end
          ? Math.sin(((phase - start) / (end - start)) * Math.PI)
          : 0;
      const jawOpen = round2(pulse(0.0, 1.1) * 0.95);
      const mouthWide = round2(pulse(1.1, 2.0) * 1.0);
      const browRaise = round2(pulse(2.0, 2.9) * 1.0);
      const blink = round2(pulse(2.9, 3.6) * 1.0);
      setLiveExpr({
        ...NEUTRAL_EXPRESSION,
        frame: { jawOpen, mouthWide, browRaise, blink },
        blinkLeft: blink,
        blinkRight: blink,
        smile: mouthWide,
      });
    }, getFrameIntervalMs());
    return () => {
      window.clearInterval(timer);
      setLiveExpr(NEUTRAL_EXPRESSION);
    };
  }, [testingFace]);

  const persistNewCompareSession = useCallback(
    async (
      frames: FaceFrame[],
      full: FullLipFrame[],
      rawSamples: (RawLipSample | null)[],
      videoBlob: Blob | null,
      mimeType: string,
      source: 'camera' | 'video'
    ) => {
      if (frames.length === 0) return;
      const cleanName = takeName.trim() || `take_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`;
      const session: CompareSession = {
        id: `cmp-${Date.now().toString(36)}`,
        name: cleanName,
        createdAt: Date.now(),
        fps: KUMSENYE_FPS,
        durationSec: frames.length / KUMSENYE_FPS,
        source,
        mimeType,
        videoBlob,
        frames,
        fullLipFrames: full,
        rawSamples,
        truthLabels: Array(frames.length).fill(null),
        prevFrames: null,
        prevFullLipFrames: null,
        accuracyHistory: [],
        calibrationRevision: 0,
      };
      setCompareSessions((prev) => [session, ...prev]);
      setActiveCompareId(session.id);
      await saveCompareSession(session);
    },
    [takeName]
  );

  const finishRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    const snapshot = recBufferRef.current.slice();
    const fullSnapshot = fullLipBufferRef.current.slice();
    const bodySnapshot = recBodyBufferRef.current.slice();
    const swaySnapshot = recSwayBufferRef.current.slice();
    const rawSnapshot = rawSampleBufferRef.current.slice();
    setRecCount(snapshot.length);
    setRecordedFrames(snapshot);
    setFullLipFrames(fullSnapshot);
    setRecordedBodyFrames(bodySnapshot);
    setRecordedPelvisSway(swaySnapshot);

    const recSource: 'camera' | 'video' = mode === 'video' ? 'video' : 'camera';
    if (mode === 'video' && mediaVideoRef.current) {
      mediaVideoRef.current.pause();
      setVideoPlaying(false);
    }

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const mime = recordedMimeRef.current || recorder.mimeType || 'video/webm';
        const blob =
          recordedChunksRef.current.length > 0
            ? new Blob(recordedChunksRef.current, { type: mime })
            : null;
        recordedChunksRef.current = [];
        if (blob) {
          const clean = takeName.trim().replace(/\s+/g, '_').toLowerCase() || 'mocap_take';
          const ext = mime.includes('mp4') ? 'mp4' : 'webm';
          setRecordedAudioRef((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return { name: `${clean}.${ext}`, url: URL.createObjectURL(blob) };
          });
        }
        void persistNewCompareSession(snapshot, fullSnapshot, rawSnapshot, blob, mime, recSource);
        setStatusMessage(
          `Recorded ${snapshot.length}f (${(snapshot.length / KUMSENYE_FPS).toFixed(2)}s) — face + body + audio/video.`
        );
      };
      try {
        recorder.stop();
      } catch {
        void persistNewCompareSession(snapshot, fullSnapshot, rawSnapshot, null, 'video/webm', recSource);
      }
    } else if (snapshot.length > 0) {
      const uploadedBlob = recSource === 'video' ? videoFileRef.current : null;
      void persistNewCompareSession(
        snapshot,
        fullSnapshot,
        rawSnapshot,
        uploadedBlob,
        uploadedBlob?.type || 'video/mp4',
        recSource
      );
      setStatusMessage(
        `Recorded ${snapshot.length}f (${(snapshot.length / KUMSENYE_FPS).toFixed(2)}s) — open Compare Lips.`
      );
    }
  };

  const handleRecordToggle = () => {
    if (isRecording) {
      finishRecording();
      return;
    }
    setPlayingTake(false);
    setCompareOpen(false);
    setRecordedFrames([]);
    setFullLipFrames([]);
    setRecordedBodyFrames([]);
    setRecordedPelvisSway([]);
    setRecordedAudioRef((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    recBufferRef.current = [];
    fullLipBufferRef.current = [];
    recBodyBufferRef.current = [];
    recSwayBufferRef.current = [];
    rawSampleBufferRef.current = [];
    recordedChunksRef.current = [];
    setRecCount(0);

    // Start synced MediaRecorder for Live Camera so we can play back & compare your actual video
    if (mode === 'camera' && streamRef.current && typeof MediaRecorder !== 'undefined') {
      const candidates = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ];
      const chosen = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      recordedMimeRef.current = chosen || 'video/webm';
      try {
        const mr = chosen
          ? new MediaRecorder(streamRef.current, { mimeType: chosen, videoBitsPerSecond: 1_500_000 })
          : new MediaRecorder(streamRef.current);
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
          }
        };
        mr.start(200);
        mediaRecorderRef.current = mr;
      } catch {
        mediaRecorderRef.current = null;
      }
    }

    isRecordingRef.current = true;
    setIsRecording(true);
    setStatusMessage('Recording 24 fps + video...');
    if (mode === 'video' && mediaVideoRef.current) {
      mediaVideoRef.current.currentTime = 0;
      mediaVideoRef.current.play().catch(() => {});
      setVideoPlaying(true);
    }
  };

  const handlePrimaryPlayVideo = async () => {
    const video = mediaVideoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      setTestingFace(false);
      if (video.ended) video.currentTime = 0;
      await video.play().catch(() => {});
      setVideoPlaying(true);
    } else {
      video.pause();
      setVideoPlaying(false);
    }
  };

  /**
   * Offline deterministic 24 fps choreography extractor: steps through the uploaded
   * video via seeked events (zero dropped frames), locks onto the MAIN dancer in the front,
   * and writes a combined kumsenye-performance take (face + body + pelvis sway + original audio).
   */
  const handleAnalyzeVideoOffline = async () => {
    const video = mediaVideoRef.current;
    const hasFace = Boolean(trackerRef.current && videoTrackerReady);
    const hasPose = Boolean(poseTrackerRef.current);
    if (!video || !videoInfo || (!hasFace && !hasPose)) {
      if (videoFallbackRigRef.current.length > 0) {
        setRecordedFrames(videoFallbackRigRef.current);
        setStatusMessage(`Loaded ${videoFallbackRigRef.current.length}f audio lip-sync fallback.`);
      }
      return;
    }

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      setErrorMessage('Video metadata not ready yet — try playing briefly first.');
      return;
    }

    cancelAnalyzeRef.current = false;
    setTestingFace(false);
    setVideoPlaying(false);
    setPlayingTake(false);
    video.pause();
    setMediaBusy(true);
    setErrorMessage(null);
    if (hasPose) setCameraMode('body');

    const totalFrames = Math.max(1, Math.min(24 * 180, Math.floor(duration * KUMSENYE_FPS)));
    const outFrames: FaceFrame[] = [];
    const outFullFrames: FullLipFrame[] = [];
    const outBodyFrames: BodyBoneEulerMap[] = [];
    const outSwayFrames: ([number, number, number] | null)[] = [];
    const outRawSamples: (RawLipSample | null)[] = [];
    let prev = NEUTRAL_EXPRESSION;
    let bodyTrackedCount = 0;
    let fullBodyCount = 0;
    const baseTime = performance.now();
    const mMirror = videoMirrorRef.current;

    try {
      for (let i = 0; i < totalFrames; i += 1) {
        if (cancelAnalyzeRef.current) break;
        const targetSec = Math.min(duration - 0.001, i / KUMSENYE_FPS);
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = targetSec;
        });

        const tsMs = baseTime + i * (1000 / KUMSENYE_FPS);
        let expression: LiveExpression | undefined;
        let landmarks: { x: number; y: number }[] | undefined;
        let rawSample: RawLipSample | null = null;

        if (hasFace && trackerRef.current) {
          const fRes = trackerRef.current.detectVideoFrame(
            video,
            tsMs,
            true,
            trainedModelRef.current
          );
          landmarks = fRes.landmarks;
          expression = fRes.expression;
          rawSample = fRes.rawSample ?? null;
          drawDots(mediaOverlayRef.current, video, landmarks, mMirror, expression);
        }
        outRawSamples.push(rawSample);

        if (expression) {
          prev = smoothExpression(prev, expression, neutralRef.current, sensitivityRef.current);
          outFrames.push({ ...prev.frame });
          outFullFrames.push(toFullLipFrame(prev));
        } else if (videoFallbackRigRef.current[i]) {
          const fb = videoFallbackRigRef.current[i];
          outFrames.push({ ...fb });
          outFullFrames.push(
            toFullLipFrame({
              ...NEUTRAL_EXPRESSION,
              frame: fb,
              blinkLeft: fb.blink,
              blinkRight: fb.blink,
            })
          );
        } else {
          outFrames.push({ jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 });
          outFullFrames.push(toFullLipFrame(NEUTRAL_EXPRESSION));
        }

        if (hasPose && poseTrackerRef.current) {
          const bPose = poseTrackerRef.current.detectVideoFrame(
            video,
            tsMs,
            rigRestSnapshotRef.current,
            mMirror
          );
          const hasBones = Object.keys(bPose.bones).length > 0;
          if (hasBones) bodyTrackedCount += 1;
          if (bPose.framing === 'full') fullBodyCount += 1;
          outBodyFrames.push({ ...bPose.bones });
          outSwayFrames.push(
            bPose.framing === 'full' && bPose.pelvisSway ? [...bPose.pelvisSway] : null
          );
          setBodyFraming(bPose.framing);
          setVideoPeopleCount(bPose.peopleCount ?? 0);
          setLiveBodyPose(hasBones ? bPose.bones : null);
          setLivePelvisSway(bPose.framing === 'full' ? bPose.pelvisSway : null);

          const ov = mediaOverlayRef.current;
          if (ov) {
            if (ov.width !== video.videoWidth || ov.height !== video.videoHeight) {
              ov.width = video.videoWidth;
              ov.height = video.videoHeight;
            }
            const oCtx = ov.getContext('2d');
            if (oCtx) {
              if (!expression) oCtx.clearRect(0, 0, ov.width, ov.height);
              drawPoseFramingOverlay(oCtx, ov.width, ov.height, bPose, mMirror);
            }
          }
        } else {
          outBodyFrames.push({});
          outSwayFrames.push(null);
        }

        if (i % 4 === 0 || i === totalFrames - 1) {
          setAnalyzingProgress(`${i + 1}/${totalFrames}f`);
        }
      }

      setRecordedFrames(outFrames);
      setFullLipFrames(outFullFrames);
      setRecordedBodyFrames(outBodyFrames);
      setRecordedPelvisSway(outSwayFrames);
      setRecCount(outFrames.length);
      setPlaybackIdx(0);
      if (videoInfo) {
        setRecordedAudioRef({ name: videoInfo.name, url: videoInfo.url });
      }
      if (videoFileRef.current) {
        void persistNewCompareSession(
          outFrames,
          outFullFrames,
          outRawSamples,
          videoFileRef.current,
          videoFileRef.current.type || 'video/mp4',
          'video'
        );
      }
      const modeNote =
        bodyTrackedCount > 0
          ? `${fullBodyCount}/${outFrames.length}f full-body`
          : 'face/audio only';
      setStatusMessage(
        cancelAnalyzeRef.current
          ? `Stopped at ${outFrames.length}f (${modeNote}). Press Play to preview.`
          : `Copied main dancer: ${outFrames.length}f @ 24 fps (${modeNote}). Press Play or Export Rig.`
      );
      if (bodyTrackedCount > 0 && !cancelAnalyzeRef.current) {
        setPlayingTake(true);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Choreography extraction failed.');
    } finally {
      setAnalyzingProgress(null);
      setMediaBusy(false);
    }
  };

  /** Lets the user click directly on any dancer in the uploaded video to lock onto them. */
  const handleSelectDancerClick = (e: React.MouseEvent<HTMLVideoElement>) => {
    const poseTracker = poseTrackerRef.current;
    const video = mediaVideoRef.current;
    if (!poseTracker || !video || !video.videoWidth || !video.videoHeight) return;
    const rect = video.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Account for object-contain letterboxing inside the preview box
    const vidAspect = video.videoWidth / video.videoHeight;
    const boxAspect = rect.width / rect.height;
    let drawW = rect.width;
    let drawH = rect.height;
    let offX = 0;
    let offY = 0;
    if (vidAspect > boxAspect) {
      drawH = rect.width / vidAspect;
      offY = (rect.height - drawH) * 0.5;
    } else {
      drawW = rect.height * vidAspect;
      offX = (rect.width - drawW) * 0.5;
    }
    const nx = Math.max(0, Math.min(1, (clickX - offX) / drawW));
    const ny = Math.max(0, Math.min(1, (clickY - offY) / drawH));
    const rawX = videoMirrorRef.current ? 1 - nx : nx;
    poseTracker.setTargetPoint(rawX, ny);
    setCustomDancerLocked(true);
    setStatusMessage('Dancer target locked — next frame follows the person you clicked.');
  };

  const handleUpdateCompareSession = useCallback((next: CompareSession) => {
    setCompareSessions((prev) => prev.map((s) => (s.id === next.id ? next : s)));
    void saveCompareSession(next);
  }, []);

  const handleDeleteCompareSession = useCallback(
    (id: string) => {
      setCompareSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (activeCompareId === id) {
          setActiveCompareId(remaining[0]?.id ?? null);
          if (remaining.length === 0) setCompareOpen(false);
        }
        return remaining;
      });
      void deleteCompareSession(id);
    },
    [activeCompareId]
  );

  const handleSeekCompareFrame = useCallback(
    (idx: number) => {
      const ses = compareSessions.find((s) => s.id === activeCompareId) ?? compareSessions[0];
      if (!ses || ses.frames.length === 0) return;
      const clamped = Math.max(0, Math.min(ses.frames.length - 1, idx));
      setTestingFace(false);
      setPlaybackIdx(clamped);
      const rich = ses.fullLipFrames[clamped];
      if (rich) {
        setLiveExpr(fullLipToLiveExpr(rich));
        return;
      }
      const cur = ses.frames[clamped];
      setLiveExpr({
        ...NEUTRAL_EXPRESSION,
        frame: cur,
        blinkLeft: cur.blink,
        blinkRight: cur.blink,
      });
    },
    [compareSessions, activeCompareId]
  );

  const handleReanalyzeCompareSession = useCallback(
    async (session: CompareSession) => {
      if (!session.videoBlob) return;
      setReanalyzingCompare(true);
      setReanalyzeProgress('Init...');
      setErrorMessage(null);

      const url = URL.createObjectURL(session.videoBlob);
      const offVideo = document.createElement('video');
      offVideo.src = url;
      offVideo.muted = true;
      offVideo.playsInline = true;
      offVideo.preload = 'auto';

      let tempTracker: MediaPipeFaceTracker | null = null;
      try {
        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            offVideo.removeEventListener('loadedmetadata', onLoaded);
            offVideo.removeEventListener('error', onErr);
            resolve();
          };
          const onErr = () => {
            offVideo.removeEventListener('loadedmetadata', onLoaded);
            offVideo.removeEventListener('error', onErr);
            reject(new Error('Could not decode saved video blob.'));
          };
          offVideo.addEventListener('loadedmetadata', onLoaded);
          offVideo.addEventListener('error', onErr);
        });

        tempTracker = await createFaceTracker('VIDEO', session.source === 'camera');
        const duration = Number.isFinite(offVideo.duration) && offVideo.duration > 0
          ? offVideo.duration
          : session.durationSec;
        const totalFrames = Math.max(1, Math.min(session.frames.length, Math.floor(duration * KUMSENYE_FPS)));
        const outFrames: FaceFrame[] = [];
        const outFullFrames: FullLipFrame[] = [];
        const outRawSamples: (RawLipSample | null)[] = [];
        let prev = NEUTRAL_EXPRESSION;
        const baseTime = performance.now();

        for (let i = 0; i < totalFrames; i += 1) {
          const targetSec = Math.min(Math.max(0, duration - 0.002), i / KUMSENYE_FPS);
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              offVideo.removeEventListener('seeked', finish);
              resolve();
            };
            offVideo.addEventListener('seeked', finish);
            offVideo.currentTime = targetSec;
            window.setTimeout(finish, 400);
          });

          const { expression, rawSample } = tempTracker.detectVideoFrame(
            offVideo,
            baseTime + i * (1000 / KUMSENYE_FPS),
            true,
            trainedModelRef.current
          );
          outRawSamples.push(rawSample ?? session.rawSamples[i] ?? null);
          if (expression) {
            prev = smoothExpression(prev, expression, neutralRef.current, sensitivityRef.current);
            outFrames.push({ ...prev.frame });
            outFullFrames.push(toFullLipFrame(prev));
          } else {
            outFrames.push({ ...(session.frames[i] ?? { jawOpen: 0, mouthWide: 0, browRaise: 0, blink: 0 }) });
            outFullFrames.push(session.fullLipFrames[i] ?? toFullLipFrame(NEUTRAL_EXPRESSION));
          }
          if (i % 5 === 0 || i === totalFrames - 1) {
            setReanalyzeProgress(`${i + 1}/${totalFrames}f`);
          }
        }

        const nextStats = computeComparisonStats(outFrames, session.truthLabels);
        const passNum = session.accuracyHistory.length + 1;
        const updated: CompareSession = {
          ...session,
          prevFrames: session.frames,
          prevFullLipFrames: session.fullLipFrames,
          frames: outFrames,
          fullLipFrames: outFullFrames,
          rawSamples: outRawSamples,
          accuracyHistory:
            nextStats.labeledCount > 0
              ? [
                  ...session.accuracyHistory,
                  {
                    pass: passNum,
                    timestamp: Date.now(),
                    accuracyPct: nextStats.accuracyPct ?? 0,
                    falseOpen: nextStats.falseOpenFrames.length,
                    falseClosed: nextStats.falseClosedFrames.length,
                    flaps: nextStats.flapFrames.length,
                    labeledCount: nextStats.labeledCount,
                  },
                ]
              : session.accuracyHistory,
          calibrationRevision: session.calibrationRevision + 1,
        };

        handleUpdateCompareSession(updated);
        setRecordedFrames(outFrames);
        setFullLipFrames(outFullFrames);
        setPlaybackIdx(0);
        setStatusMessage(
          `Re-ran ${outFrames.length}f with updated calibration (${nextStats.flapFrames.length} flaps).`
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Re-analysis failed.');
      } finally {
        tempTracker?.close();
        URL.revokeObjectURL(url);
        setReanalyzingCompare(false);
        setReanalyzeProgress(null);
      }
    },
    [handleUpdateCompareSession]
  );

  const buildRigEntry = (): RigLibraryEntry => {
    const clean = takeName.trim().replace(/\s+/g, '_').toLowerCase() || 'mocap_take';
    return {
      id: `rig-${clean}-${Date.now().toString(36)}`,
      label: clean,
      source: mode === 'audio' ? 'audio-lipsync' : 'webcam-mocap',
      note:
        mode === 'audio' && audioInfo
          ? `Audio lip-sync from ${audioInfo.name} (${recordedFrames.length}f @ 24 fps).`
          : mode === 'video' && videoInfo
            ? `Video+audio mocap from ${videoInfo.name} (${recordedFrames.length}f @ 24 fps).`
            : `Live webcam capture (${recordedFrames.length}f @ 24 fps).`,
      data: {
        app: 'kumsenye-face',
        version: 1,
        fps: 24,
        frames: recordedFrames,
      },
    };
  };

  const handleExportRigJson = () => {
    if (recordedFrames.length === 0) return;
    const clean = takeName.trim().replace(/\s+/g, '_').toLowerCase() || 'mocap_take';
    const hasBody = recordedBodyFrames.some((b) => Object.keys(b).length > 0);
    if (hasBody) {
      const audioRef = recordedAudioRef?.name ?? audioInfo?.name ?? videoInfo?.name ?? null;
      const frames: PerformanceFrame[] = recordedFrames.map((face, i) => ({
        face,
        body: recordedBodyFrames[i] ?? {},
        audio: audioRef,
      }));
      const payload: PerformanceRigFile = {
        app: 'kumsenye-performance',
        version: 1,
        fps: 24,
        frames,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${clean}.kumsenye-performance.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Exported ${frames.length}f combined face + body performance JSON.`);
      return;
    }
    const entry = buildRigEntry();
    const blob = new Blob([JSON.stringify(entry.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${entry.label}.kumsenye-face.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPerformanceRig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const parsed = JSON.parse(await file.text());
      const res = validatePerformanceOrFaceRig(parsed);
      if (!res.ok || !res.faceRig) {
        setErrorMessage(`Invalid rig file: ${res.errors[0]}`);
        return;
      }
      stopAllPlayback();
      setTestingFace(false);
      setRecordedFrames(res.faceRig.frames);
      setFullLipFrames([]);
      setRecordedBodyFrames(
        res.performanceRig ? res.performanceRig.frames.map((f) => f.body) : []
      );
      setTakeName(file.name.replace(/\.kumsenye-(performance|face)\.json$|\.json$/i, '') || 'imported_take');
      setRecCount(res.faceRig.frames.length);
      setErrorMessage(null);
      setStatusMessage(
        res.performanceRig
          ? `Loaded ${res.faceRig.frames.length}f combined performance (face + body). Press Play to replay on ${activeHead?.name ?? 'cast'}.`
          : `Loaded ${res.faceRig.frames.length}f legacy face-only rig.`
      );
    } catch {
      setErrorMessage('Could not parse rig JSON file.');
    }
  };

  const handleExportFullLipJson = () => {
    if (fullLipFrames.length === 0) return;
    const clean = takeName.trim().replace(/\s+/g, '_').toLowerCase() || 'mocap_take';
    const payload: FullLipRigFile = {
      app: 'kumsenye-face-full',
      version: 2,
      fps: 24,
      frames: fullLipFrames,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clean}.kumsenye-face-full.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${fullLipFrames.length}f full-lip v2 JSON.`);
  };

  const metrics: { label: string; value: number; unit: string; color: string }[] = [
    {
      label: 'Jaw / Lip',
      value: Math.min(1, Math.abs(driverEval.jawAngleDeg) / 15),
      unit: `${driverEval.jawAngleDeg.toFixed(1)}°`,
      color: '#E09F3E',
    },
    {
      label: 'Corners',
      value: liveExpr.frame.mouthWide,
      unit: `∓${driverEval.cornerSpreadMm.toFixed(1)}`,
      color: '#5E92B8',
    },
    {
      label: 'Brows −X',
      value: liveExpr.frame.browRaise,
      unit: `${driverEval.browRaiseMm.toFixed(1)}`,
      color: '#6E9B7B',
    },
    {
      label: 'Blink',
      value: liveExpr.frame.blink,
      unit: `${Math.round(liveExpr.frame.blink * 100)}%`,
      color: '#C57B7B',
    },
  ];

  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[600px] w-full overflow-hidden bg-[#11100f]">
      {/* Hidden file input synced to permanent project upload storage */}
      <input
        ref={fileUploadModelRef}
        type="file"
        accept=".glb,.gltf,.fbx,.zip"
        multiple
        className="hidden"
        onChange={async (e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (list.length > 0 && onUploadFiles) {
            const added = await onUploadFiles(list);
            if (added.length > 0) {
              setStageKind('uploaded');
              chooseUpload(added[0].id);
            }
          }
        }}
      />
      {/* Hidden file inputs for legacy .vsplat assets */}
      <input
        ref={fileVSplatInputRef}
        type="file"
        accept=".vsplat"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) ingestStageFiles(list);
          e.target.value = '';
        }}
      />
      <input
        ref={fileIdleInputRef}
        type="file"
        accept=".glb"
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length > 0) ingestStageFiles(list);
          e.target.value = '';
        }}
      />

      {/* 3D MOCAP STAGE — Uploaded GLB/FBX (default, synced with Gallery) or optional .vsplat */}
      <div
        className={`absolute inset-y-0 right-0 transition-[left] duration-200 ${
          compareOpen && activeCompareSession ? 'left-[min(576px,55vw)]' : 'left-0'
        }`}
      >
        {stageKind === 'uploaded' ? (
          <UploadedMocapStage
            record={activeUploadRecord}
            liveExpr={liveExpr}
            headPose={liveHeadPose}
            bodyPose={liveBodyPose}
            pelvisSway={livePelvisSway}
            lighting={stageLighting}
            showSkeleton={showUploadSkel}
            cameraMode={cameraMode === 'face' ? 'head' : 'full'}
            resetSignal={resetSignal}
            overlayConfig={overlayConfig}
            redetectSignal={redetectSignal}
            onUploadClick={() => fileUploadModelRef.current?.click()}
            onStats={setUploadedStats}
            onOverlaySourceChange={setOverlaySource}
            onRigRestReady={(snap) => {
              rigRestSnapshotRef.current = snap;
            }}
          />
        ) : (
        activeHead && (
          <VSplatStage
            head={activeHead}
            sample={liveExpr.frame}
            blinkLeft={liveExpr.blinkLeft}
            blinkRight={liveExpr.blinkRight}
            pucker={liveExpr.pucker}
            browDown={liveExpr.browDown}
            eyeWide={liveExpr.eyeWide}
            smile={liveExpr.smile}
            cheekRaise={liveExpr.cheekRaise}
            lipLiftLeft={liveExpr.lipLiftLeft}
            lipLiftRight={liveExpr.lipLiftRight}
            lipTwist={liveExpr.lipTwist}
            lipProtrusion={liveExpr.lipProtrusion}
            upperBow={liveExpr.upperBow}
            gazeX={liveExpr.gazeX}
            gazeY={liveExpr.gazeY}
            browRaiseLeft={liveExpr.browRaiseLeft}
            browRaiseRight={liveExpr.browRaiseRight}
            cheekSquintLeft={liveExpr.cheekSquintLeft}
            cheekSquintRight={liveExpr.cheekSquintRight}
            noseSneer={liveExpr.noseSneer}
            jawShift={liveExpr.jawShift}
            mouthFunnel={liveExpr.mouthFunnel}
            mouthPress={liveExpr.mouthPress}
            mouthRoll={liveExpr.mouthRoll}
            mouthRollUpper={liveExpr.mouthRollUpper}
            mouthRollLower={liveExpr.mouthRollLower}
            mouthShrugUpper={liveExpr.mouthShrugUpper}
            mouthShrugLower={liveExpr.mouthShrugLower}
            mouthUpperUp={liveExpr.mouthUpperUp}
            mouthLowerDown={liveExpr.mouthLowerDown}
            mouthStretchLeft={liveExpr.mouthStretchLeft}
            mouthStretchRight={liveExpr.mouthStretchRight}
            tongueOut={liveExpr.tongueOut}
            cheekPuff={liveExpr.cheekPuff}
            jawForward={liveExpr.jawForward}
            muscleMap={muscleMap}
            bodyPose={liveBodyPose}
            pelvisSway={livePelvisSway}
            nearWhisperBreak={nearWhisperBreak}
            showBoneMesh={showBoneMesh}
            showLipMesh={showLipMesh}
            showOralRig={showOralRig}
            xrayViewMode={xrayViewMode}
            lipOffsetY={lipOffsetY}
            lipOffsetZ={lipOffsetZ}
            gain={DRIVER_GAIN}
            vsplatFile={vsplatFiles[activeHead.id] ?? null}
            idleFile={idleFile}
            cameraMode={cameraMode}
            resetSignal={resetSignal}
            onDropFiles={ingestStageFiles}
            onPickVSplat={() => fileVSplatInputRef.current?.click()}
            onPickIdle={() => fileIdleInputRef.current?.click()}
            onReport={setStageReport}
            onRigRestReady={(snap) => {
              rigRestSnapshotRef.current = snap;
            }}
          />
        )
        )}
      </div>

      {/* Subtle gradient vignettes for crisp floating typography */}
      {!(compareOpen && activeCompareSession) && (
        <div className="pointer-events-none absolute inset-y-0 left-0 w-72 bg-gradient-to-r from-[#111214]/75 to-transparent" />
      )}
      {!(compareOpen && activeCompareSession) && (
        <div className="pointer-events-none absolute inset-y-0 right-0 w-96 bg-gradient-to-l from-[#111214]/88 via-[#111214]/55 to-transparent" />
      )}

      {/* SIDE-BY-SIDE VIDEO COMPARE & LIP GRAPH CALIBRATION LAB */}
      {compareOpen && activeCompareSession && (
        <CompareLab
          session={activeCompareSession}
          allSessions={compareSessions}
          frameIdx={playbackIdx}
          sensitivity={sensitivity}
          busyReanalyzing={reanalyzingCompare}
          reanalyzeProgress={reanalyzeProgress}
          onSelectSession={(id) => {
            setActiveCompareId(id);
            setPlaybackIdx(0);
          }}
          onDeleteSession={handleDeleteCompareSession}
          onUpdateSession={handleUpdateCompareSession}
          onSeekFrame={handleSeekCompareFrame}
          onCalibrationApplied={(nextFrames, note) => {
            trackerRef.current?.reloadBaseline();
            const latest = loadSavedLipBaseline();
            setLipsCalibrated(Boolean(latest?.lipsCalibrated ?? true));
            if (typeof latest?.jawGain === 'number') setLipGain(latest.jawGain);
            if (typeof latest?.restGapFloor === 'number') setRestFloor(latest.restGapFloor);
            if (typeof latest?.holdSnap === 'number') setHoldLock(latest.holdSnap);
            setRecordedFrames(nextFrames);
            setFullLipFrames((prev) =>
              prev.length === nextFrames.length
                ? prev.map((f, i) => ({
                    ...f,
                    jawOpen: nextFrames[i].jawOpen,
                    jawLockedOpen: nextFrames[i].jawOpen >= 0.055,
                  }))
                : prev
            );
            setStatusMessage(note);
          }}
          onReanalyzeVideo={(ses) => {
            void handleReanalyzeCompareSession(ses);
          }}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* TOP-LEFT FLOATING UPLOADED MODEL SWITCHER & STAGE CONTROLS */}
      {!(compareOpen && activeCompareSession) && (
      <div className="pointer-events-none absolute top-6 left-6 flex flex-col gap-2.5 max-w-md z-10">
        <div className="pointer-events-auto">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#f4efe7] leading-none">
            {stageKind === 'uploaded'
              ? activeUploadRecord?.name ?? 'Mocap'
              : activeHead?.name ?? 'Splat Stage'}
          </h1>
          <p className="text-xs text-[#91887c] mt-1.5 tabular-nums">
            {stageKind === 'uploaded'
              ? uploadedStats.loaded
                ? `${uploadedStats.mappedContractBones}/24 contract bones · ${uploadedStats.totalBones} total · ${uploadedStats.morphCount} morphs`
                : 'Synced with Gallery uploads · pick or upload GLB/FBX'
              : stageReport.loaded
                ? `${stageReport.totalBones} bones (${stageReport.facialBones} facial) · ${stageReport.idleLoaded ? `${stageReport.idleChannels}ch idle` : 'no idle clip'}`
                : 'Optional .vsplat stage · attach binary to render'}
          </p>
          {(camState === 'active' || videoPlaying || testingFace) && (
            <p className="text-[10px] text-[#d9b87a] mt-1 tabular-nums">
              Face J{Math.round(liveExpr.frame.jawOpen * 100)}% · Sm{Math.round(liveExpr.smile * 100)}% · Br{Math.round(liveExpr.frame.browRaise * 100)}% · Bl{Math.round(liveExpr.frame.blink * 100)}%
              {' · '}
              Body {liveBodyPose ? `${Object.keys(liveBodyPose).length} bones` : poseStatus === 'loading' ? 'loading' : poseStatus === 'error' ? 'error' : 'idle'}
              {stageKind === 'uploaded' && overlayConfig.enabled ? ` · Overlay ${overlaySource}` : ''}
            </p>
          )}
        </div>

        {/* Stage Source Toggle (Uploaded 3D synced with Gallery vs optional .vsplat) */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-white/10 bg-[#171512] p-0.5 text-[10px] font-medium">
            <button
              type="button"
              onClick={() => setStageKind('uploaded')}
              className={`rounded px-2.5 py-1 cursor-pointer ${
                stageKind === 'uploaded' ? 'bg-[#e09f3e] text-[#14100d]' : 'text-[#9a9185] hover:text-[#f0ebe3]'
              }`}
            >
              Uploaded ({uploads.length})
            </button>
            <button
              type="button"
              onClick={() => setStageKind('vsplat')}
              className={`rounded px-2.5 py-1 cursor-pointer ${
                stageKind === 'vsplat' ? 'bg-[#2a2520] text-[#f4ede0]' : 'text-[#857d72] hover:text-[#ece6dc]'
              }`}
            >
              .vsplat
            </button>
          </div>
          {stageKind === 'uploaded' && (
            <>
              <button
                type="button"
                onClick={() => fileUploadModelRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-[#e09f3e]/40 bg-[#e09f3e]/12 px-2.5 py-1 text-[11px] font-medium text-[#f4d08c] hover:bg-[#e09f3e]/22 cursor-pointer"
              >
                <Upload className="h-3 w-3" />
                Upload
              </button>
              <button
                type="button"
                onClick={() => setShowUploadSkel((v) => !v)}
                className={`rounded-md border px-2 py-1 text-[10px] cursor-pointer ${
                  showUploadSkel
                    ? 'border-[#e09f3e]/45 bg-[#2a2219] text-[#f3cb89]'
                    : 'border-white/10 bg-[#171512] text-[#9b9286]'
                }`}
              >
                Bones
              </button>
              <button
                type="button"
                onClick={() => setOverlayPanelOpen((v) => !v)}
                className={`rounded-md border px-2 py-1 text-[10px] cursor-pointer ${
                  overlayPanelOpen || overlayConfig.showGuides
                    ? 'border-[#e09f3e]/55 bg-[#2a2219] text-[#f3cb89]'
                    : 'border-white/10 bg-[#171512] text-[#c7beb2] hover:text-[#f0ebe3]'
                }`}
              >
                Overlay
              </button>
              <select
                value={stageLighting}
                onChange={(e) => setStageLighting(e.target.value as StudioLightingPreset)}
                className="rounded-md border border-white/10 bg-[#171512] px-2 py-1 text-[10px] text-[#e4dcd0]"
                aria-label="Mocap lighting"
              >
                <option value="THE ROOM">THE ROOM</option>
                <option value="THE COLD">THE COLD</option>
                <option value="THE SIGNAL">THE SIGNAL</option>
              </select>
            </>
          )}
        </div>

        {stageKind === 'uploaded' && overlayPanelOpen && activeUploadRecord && (
          <div className="pointer-events-auto w-72 rounded-md border border-white/12 bg-[#161411] p-3 text-[10px] text-[#d9d1c5] shadow-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#f2ece2]">
                Talking Overlay · {overlaySource}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateOverlayCfg({ enabled: !overlayConfig.enabled })}
                  className={`rounded border px-1.5 py-0.5 cursor-pointer ${
                    overlayConfig.enabled
                      ? 'border-[#e09f3e]/50 bg-[#2a2219] text-[#f3cb89]'
                      : 'border-white/10 bg-[#1e1b18] text-[#8d857a]'
                  }`}
                >
                  {overlayConfig.enabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => updateOverlayCfg({ showGuides: !overlayConfig.showGuides })}
                  className={`rounded border px-1.5 py-0.5 cursor-pointer ${
                    overlayConfig.showGuides
                      ? 'border-[#5eb8e0]/60 bg-[#162229] text-[#9bd6ef]'
                      : 'border-white/10 bg-[#1e1b18] text-[#8d857a]'
                  }`}
                >
                  Guides
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'clay-cel', label: 'Clay Cel' },
                  { id: 'ink-cutout', label: 'Ink Cut' },
                  { id: 'subtle-clay', label: 'Subtle' },
                ] as { id: FaceOverlayStyle; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => updateOverlayCfg({ style: s.id })}
                  className={`rounded border py-1 cursor-pointer ${
                    overlayConfig.style === s.id
                      ? 'border-[#e09f3e] bg-[#2a2219] text-[#f4d08c] font-medium'
                      : 'border-white/10 bg-[#1b1815] text-[#9b9286] hover:text-[#e8e0d5]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-0.5">
              {(
                [
                  { key: 'mouthOffsetY', label: 'Mouth Y', min: -0.35, max: 0.35, step: 0.01 },
                  { key: 'mouthOffsetX', label: 'Mouth X', min: -0.25, max: 0.25, step: 0.01 },
                  { key: 'mouthScale', label: 'Mouth W', min: 0.55, max: 1.75, step: 0.02 },
                  { key: 'mouthHeightScale', label: 'Mouth H', min: 0.6, max: 1.6, step: 0.02 },
                  { key: 'maskStrength', label: 'Skin Mask', min: 0, max: 1, step: 0.05 },
                  { key: 'eyeOffsetY', label: 'Eye Y', min: -0.25, max: 0.25, step: 0.01 },
                  { key: 'eyeSpread', label: 'Eye Span', min: 0.65, max: 1.45, step: 0.02 },
                  { key: 'eyeScale', label: 'Eye Size', min: 0.6, max: 1.6, step: 0.02 },
                ] as const
              ).map((row) => (
                <label key={row.key} className="grid grid-cols-[62px_1fr_34px] items-center gap-2">
                  <span className="text-[#9e9589]">{row.label}</span>
                  <input
                    type="range"
                    min={row.min}
                    max={row.max}
                    step={row.step}
                    value={overlayConfig[row.key]}
                    onChange={(e) => updateOverlayCfg({ [row.key]: Number(e.target.value) })}
                    className="h-1 accent-[#e09f3e] cursor-pointer"
                  />
                  <span className="text-right tabular-nums text-[#bdb4a7]">
                    {overlayConfig[row.key].toFixed(2)}
                  </span>
                </label>
              ))}
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/8">
              <button
                type="button"
                onClick={() => updateOverlayCfg({ blinkEnabled: !overlayConfig.blinkEnabled })}
                className={`rounded border px-2 py-1 cursor-pointer ${
                  overlayConfig.blinkEnabled
                    ? 'border-[#6e9b7b]/50 bg-[#18221b] text-[#a7cfb1]'
                    : 'border-white/10 bg-[#1b1815] text-[#8d857a]'
                }`}
              >
                Lids {overlayConfig.blinkEnabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => setRedetectSignal((n) => n + 1)}
                className="rounded border border-[#e09f3e]/40 bg-[#2a2219] px-2 py-1 text-[#f3cb89] hover:bg-[#362b1f] cursor-pointer"
              >
                Re-detect
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFaceOverlayConfig(overlayModelKey);
                  setOverlayConfig({ ...DEFAULT_FACE_OVERLAY_CONFIG });
                }}
                className="rounded border border-white/10 bg-[#1b1815] px-2 py-1 text-[#9b9286] hover:text-[#ece6dc] cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {stageKind === 'uploaded' ? (
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 pt-0.5 max-h-24 overflow-y-auto">
            {uploads.length === 0 ? (
              <span className="text-[11px] text-[#7c7469]">
                Gallery is empty — upload a GLB/FBX/ZIP above.
              </span>
            ) : (
              uploads.map((u) => {
                const active = u.id === activeUploadRecord?.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => chooseUpload(u.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#e09f3e]/70 bg-[#2a2219] text-[#f5efe6] font-medium'
                        : 'border-white/10 bg-[#171512] text-[#a79e92] hover:text-[#f0ebe3]'
                    }`}
                  >
                    {u.name}
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <>
            <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
              {vsplatCast.map((head) => {
                const active = head.id === activeHead?.id;
                const attached = Boolean(vsplatFiles[head.id]);
                return (
                  <button
                    key={head.id}
                    type="button"
                    onClick={() => setTargetCastId(head.id)}
                    className={`inline-flex items-center gap-1.5 text-xs pb-0.5 transition-colors cursor-pointer whitespace-nowrap border-b ${
                      active
                        ? 'border-[#e09f3e] text-[#eceef0] font-medium'
                        : 'border-transparent text-[#707784] hover:text-[#d4d8df]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        attached ? 'bg-[#6E9B7B]' : 'bg-white/20'
                      }`}
                    />
                    {head.name}
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => fileVSplatInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-[#eceef0] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] cursor-pointer"
              >
                <FileBox className="h-3 w-3" />
                {vsplatFiles[activeHead?.id ?? ''] ? 'Swap .vsplat' : 'Attach .vsplat'}
              </button>
              <button
                type="button"
                onClick={() => fileIdleInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-[#eceef0] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] cursor-pointer"
              >
                <Film className="h-3 w-3" />
                {idleFile ? 'Swap Idle .glb' : 'standing-idle.glb'}
              </button>
            </div>
          </>
        )}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
          {compareSessions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTestingFace(false);
                setPlayingTake(false);
                setCompareOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#5EB8E0]/45 bg-[#5EB8E0]/12 px-2.5 py-1 text-xs font-medium text-[#88cef0] hover:bg-[#5EB8E0]/20 cursor-pointer"
            >
              <Activity className="h-3 w-3" />
              Compare Lips ({compareSessions.length})
            </button>
          )}
        </div>
      </div>
      )}

      {/* BOTTOM-LEFT CONTRACT METERS & CAMERA CONTROLS */}
      {!(compareOpen && activeCompareSession) && (
      <div className="pointer-events-none absolute bottom-7 left-7 flex flex-col gap-3.5 w-80 sm:w-96">
        <div className="grid grid-cols-4 gap-3">
          {metrics.map((m) => (
            <div key={m.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-1 text-[10px]">
                <span className="text-[#707784] truncate">{m.label}</span>
                <span className="font-mono-tabular text-[#eceef0]">{m.unit}</span>
              </div>
              <div className="h-[3px] w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, m.value * 100))}%`,
                    backgroundColor: m.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-4 text-xs text-[#a1a7b3]">
          <button
            type="button"
            onClick={() => setCameraMode(cameraMode === 'body' ? 'face' : 'body')}
            className="inline-flex items-center gap-1 text-[#eceef0] hover:text-[#e09f3e] cursor-pointer"
          >
            {cameraMode === 'body' ? (
              <>
                <ScanFace className="h-3.5 w-3.5" />
                Focus Face
              </>
            ) : (
              <>
                <User className="h-3.5 w-3.5" />
                Full Body
              </>
            )}
          </button>
          {cameraMode === 'face' && (
            <span className="font-mono-tabular text-[10px] tracking-wide text-[#98a0ad]">
              FACE FIT (AM 15) · head + neck + shoulders
            </span>
          )}
          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            className="inline-flex items-center gap-1 hover:text-[#eceef0] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
          <button
            type="button"
            onClick={() => setShowBoneMesh((v) => !v)}
            className={`inline-flex items-center gap-1 cursor-pointer ${
              showBoneMesh ? 'text-[#5EB8E0]' : 'hover:text-[#5EB8E0]'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            {showBoneMesh ? 'Hide Bones' : 'Mouth Bones'}
          </button>
          <button
            type="button"
            onClick={() => setShowLipMesh((v) => !v)}
            className={`inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              showLipMesh ? 'text-[#E09F3E]' : 'hover:text-[#E09F3E]'
            }`}
          >
            <ScanFace className="h-3 w-3" />
            {showLipMesh ? 'Hide Lips' : 'Lip Mesh'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowOralRig((v) => {
                const next = !v;
                try {
                  window.localStorage.setItem('kumsenye_show_oral_rig', String(next));
                } catch {}
                return next;
              });
            }}
            className={`inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              showOralRig ? 'text-[#6E9B7B]' : 'hover:text-[#6E9B7B]'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            {showOralRig ? 'Hide Oral' : 'Teeth / Tongue'}
          </button>
          <button
            type="button"
            onClick={() => setXrayViewMode((x) => !x)}
            title="Temporary X-Ray view to check closed-mouth arch seating inside the head volume"
            className={`inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              xrayViewMode ? 'text-[#e09f3e]' : 'hover:text-[#e09f3e]'
            }`}
          >
            {xrayViewMode ? 'Exit X-Ray' : 'X-Ray Check'}
          </button>
          <button
            type="button"
            onClick={() => setTestingFace((t) => !t)}
            className={`inline-flex items-center gap-1 cursor-pointer ${
              testingFace ? 'text-[#e09f3e]' : 'hover:text-[#e09f3e]'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {testingFace ? 'Stop Test' : 'Test Face'}
          </button>
          <span className="text-[11px] font-mono-tabular text-[#707784]">
            GAIN {DRIVER_GAIN.toFixed(1)} · cap −15°
          </span>
        </div>
      </div>
      )}

      {/* RIGHT-EDGE FLOATING MOCAP & RECORDING RAIL */}
      {!(compareOpen && activeCompareSession) && (
      <aside className="pointer-events-auto absolute top-7 right-7 bottom-7 w-[272px] flex flex-col justify-between gap-5 overflow-y-auto pr-0.5">
        <div className="space-y-5">
          <div className="flex flex-col gap-1 border-b border-white/8 pb-4">
            {(
              [
                { id: 'test', label: 'Test Face', icon: Sparkles },
                { id: 'camera', label: 'Live Camera', icon: Camera },
                { id: 'video', label: 'Video + Audio', icon: Film },
                { id: 'audio', label: 'Audio Only', icon: FileAudio },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchMode(item.id)}
                  className={`flex items-center gap-2.5 px-2 py-1.5 text-sm text-left transition-colors cursor-pointer rounded-md ${
                    active
                      ? 'text-[#eceef0] font-medium bg-white/[0.06]'
                      : 'text-[#707784] hover:text-[#d4d8df]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#e09f3e]' : ''}`} />
                  {item.label}
                </button>
              );
            })}
          </div>

          {mode === 'test' && (
            <div className="space-y-3">
              <p className="text-xs text-[#a1a7b3] leading-relaxed">
                Cycles jaw/lower-lip parity, lip corners (∓7 mm), brows (−X 8 mm), and EyelidUpperA/B blink at 24 fps.
              </p>
              <button
                type="button"
                onClick={() => setTestingFace((t) => !t)}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  testingFace
                    ? 'bg-[#e09f3e] text-[#111214] hover:bg-[#eab056]'
                    : 'border border-white/14 bg-white/[0.05] text-[#eceef0] hover:bg-white/[0.1]'
                }`}
              >
                {testingFace ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {testingFace ? 'Pause Cycle' : 'Resume Cycle'}
              </button>
            </div>
          )}

          {mode === 'camera' && (
            <div className="space-y-3">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#181a1e]/80 border border-white/8 flex items-center justify-center">
                <video
                  ref={camVideoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover -scale-x-100 ${
                    camState === 'idle' ? 'hidden' : 'block'
                  }`}
                />
                <canvas
                  ref={camOverlayRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
                {camState === 'idle' && (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 rounded-md bg-[#e09f3e] px-3.5 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Start Camera
                  </button>
                )}
                {camState === 'loading' && (
                  <span className="text-xs text-[#a1a7b3]">Starting tracker...</span>
                )}
              </div>

              {camState === 'active' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={stopTrackerAndCamera}
                      className="inline-flex items-center gap-1 text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
                    >
                      <CameraOff className="h-3.5 w-3.5" />
                      Stop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        trackerRef.current?.calibrateNeutral();
                        setNeutralExpr(NEUTRAL_EXPRESSION);
                        setStatusMessage('Face baseline zeroed.');
                      }}
                      className="inline-flex items-center gap-1 text-[#a1a7b3] hover:text-[#e09f3e] cursor-pointer"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      Zero
                    </button>
                    <span
                      className={`ml-auto text-[11px] font-mono-tabular ${
                        faceLocked ? 'text-[#6E9B7B]' : 'text-[#707784]'
                      }`}
                    >
                      {faceLocked ? 'Locked' : 'No face'}
                    </span>
                  </div>

                  {/* Waist-up honesty readout & framing indicator */}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular border-b border-white/8 pb-2">
                    <span
                      className={
                        bodyFraming === 'full'
                          ? 'text-[#6EC382]'
                          : bodyFraming === 'waist-up'
                            ? 'text-[#E09F3E]'
                            : poseStatus === 'error'
                              ? 'text-[#f0a09d]'
                              : 'text-[#707784]'
                      }
                    >
                      {poseStatus === 'loading'
                        ? 'Body: loading pose...'
                        : poseStatus === 'error'
                          ? 'Body: unavailable (face only)'
                          : bodyFraming === 'full'
                            ? 'Body: full'
                            : bodyFraming === 'waist-up'
                              ? 'Body: waist-up — legs on idle'
                              : 'Body: step back for body'}
                    </span>
                    <button
                      type="button"
                      onClick={() => poseTrackerRef.current?.resetSmoothing()}
                      className="text-[10px] text-[#707784] hover:text-[#eceef0] cursor-pointer shrink-0"
                      title="Re-center pelvis stage anchor"
                    >
                      Anchor
                    </button>
                  </div>
                  {poseError && (
                    <p className="text-[10px] text-[#f0a09d] leading-snug">{poseError}</p>
                  )}

                  {/* Clean tabbed camera controls so the stage stays wide open */}
                  <div className="grid grid-cols-4 rounded-md border border-white/10 bg-white/[0.03] p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'track', label: 'Track' },
                        { id: 'lips', label: 'Lips' },
                        { id: 'eyes', label: 'Eyes' },
                        { id: 'train', label: 'Train' },
                      ] as const
                    ).map((t) => {
                      const active = cameraTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setCameraTab(t.id);
                            setShowTrainer(t.id === 'train');
                          }}
                          className={`rounded px-1.5 py-1 font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/[0.1] text-[#eceef0]'
                              : 'text-[#707784] hover:text-[#d4d8df]'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {cameraTab === 'track' && (
                    <div className="space-y-2.5 pt-0.5">
                      {faceLocked && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[10px] font-mono-tabular gap-2">
                            <span className="text-[#707784] shrink-0">
                              {liveExpr.isRestingFace ? 'REST' : 'Posture'}
                            </span>
                            <span className={`${mouthShapeColor(liveExpr.mouthShape || 'Rest · Neutral')} font-medium truncate`}>
                              {liveExpr.mouthShape || 'Rest · Neutral'}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[9.5px] font-mono-tabular text-[#707784]">
                              <span>Rest Face Match</span>
                              <span className={liveExpr.restConfidence >= 0.85 ? 'text-[#6E9B7B]' : 'text-[#E09F3E]'}>
                                {Math.round(liveExpr.restConfidence * 100)}%
                              </span>
                            </div>
                            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full transition-all duration-150"
                                style={{
                                  width: `${Math.round(liveExpr.restConfidence * 100)}%`,
                                  backgroundColor: liveExpr.restConfidence >= 0.85 ? '#6E9B7B' : '#E09F3E',
                                }}
                              />
                            </div>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  trackerRef.current?.calibrateNeutral();
                                  setNeutralExpr(NEUTRAL_EXPRESSION);
                                  setStatusMessage('Rest face locked as personal neutral.');
                                }}
                                className="flex-1 rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-[#d4d8df] hover:border-[#6E9B7B]/70 hover:text-[#6E9B7B] whitespace-nowrap cursor-pointer"
                              >
                                Capture Rest Face
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  trackerRef.current?.resetBaseline();
                                  setNeutralExpr(NEUTRAL_EXPRESSION);
                                  setLipsCalibrated(false);
                                  setEyesCalibrated(false);
                                  setStatusMessage('Rest face reset — re-learning automatically.');
                                }}
                                className="rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-[#a1a7b3] hover:text-[#eceef0] whitespace-nowrap cursor-pointer"
                              >
                                Reset Rest
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-x-2 gap-y-1 text-[10px] font-mono-tabular text-[#a1a7b3]">
                            <span className={liveExpr.jawLockedOpen ? 'text-[#E09F3E]' : 'text-[#a1a7b3]'}>
                              J {Math.round(liveExpr.frame.jawOpen * 100)}% {liveExpr.jawLockedOpen ? 'OPEN' : 'SHUT'}
                            </span>
                            <span className="text-[#5EB8E0]">Sm {Math.round(liveExpr.smile * 100)}%</span>
                            <span>Gap {Math.round(liveExpr.lipInnerGap * 100)}%</span>
                            <span>Br {Math.round(liveExpr.frame.browRaise * 100)}%</span>
                            <span>Bl {Math.round(liveExpr.frame.blink * 100)}%</span>
                            <span className={liveExpr.tongueOut > 0.25 ? 'text-[#E07A9B]' : 'text-[#707784]'}>
                              Tng {Math.round(liveExpr.tongueOut * 100)}%
                            </span>
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-[#707784]">Sensitivity</span>
                        <input
                          type="range"
                          min={0.6}
                          max={2.5}
                          step={0.05}
                          value={sensitivity}
                          onChange={(e) => setSensitivity(Number(e.target.value))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                          {sensitivity.toFixed(1)}×
                        </span>
                      </div>
                      {lowLight && (
                        <p className="text-[11px] text-[#e09f3e]/85 leading-snug">
                          Low light detected — contrast boost active; face a light for cleaner tracking.
                        </p>
                      )}
                    </div>
                  )}

                  {cameraTab === 'lips' && (
                    <div className="space-y-2.5 pt-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#a1a7b3]">2-Point Range</span>
                        <span className={lipsCalibrated ? 'text-[#6E9B7B]' : 'text-[#707784]'}>
                          {lipsCalibrated ? 'Calibrated' : 'Default'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (trackerRef.current?.calibrateClosedLips()) {
                              setNeutralExpr(NEUTRAL_EXPRESSION);
                              setLipsCalibrated(true);
                              setStatusMessage('Closed lip baseline saved.');
                            }
                          }}
                          className="flex-1 rounded border border-white/12 bg-white/[0.04] px-2 py-1.5 text-[10px] font-medium text-[#d4d8df] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] cursor-pointer"
                        >
                          Lip Closed
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (trackerRef.current?.calibrateOpenLips()) {
                              setLipsCalibrated(true);
                              setStatusMessage('Open lip max saved — range calibrated.');
                            }
                          }}
                          className="flex-1 rounded border border-white/12 bg-white/[0.04] px-2 py-1.5 text-[10px] font-medium text-[#d4d8df] hover:border-[#e09f3e]/60 hover:text-[#e09f3e] cursor-pointer"
                        >
                          Lip Open
                        </button>
                      </div>

                      <div className="space-y-1.5 pt-1 border-t border-white/6">
                        <div className="flex items-center gap-2 text-[10px] text-[#707784]">
                          <span className="w-14 shrink-0">Openness</span>
                          <input
                            type="range"
                            min={0.35}
                            max={2.0}
                            step={0.05}
                            value={lipGain}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setLipGain(v);
                              const cur = loadSavedLipBaseline();
                              const next: GeometricBaseline = {
                                ...DEFAULT_BASELINE,
                                ...cur,
                                jawGain: v,
                              };
                              saveLipBaseline(next);
                              trackerRef.current?.reloadBaseline();
                            }}
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                            {lipGain.toFixed(2)}×
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#707784]">
                          <span className="w-14 shrink-0">Floor</span>
                          <input
                            type="range"
                            min={0}
                            max={0.38}
                            step={0.01}
                            value={restFloor}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setRestFloor(v);
                              const cur = loadSavedLipBaseline();
                              const next: GeometricBaseline = {
                                ...DEFAULT_BASELINE,
                                ...cur,
                                restGapFloor: v,
                              };
                              saveLipBaseline(next);
                              trackerRef.current?.reloadBaseline();
                            }}
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                            {Math.round(restFloor * 100)}%
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#707784]">
                          <span className="w-14 shrink-0">Hold</span>
                          <input
                            type="range"
                            min={0.01}
                            max={0.12}
                            step={0.005}
                            value={holdLock}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setHoldLock(v);
                              const cur = loadSavedLipBaseline();
                              const next: GeometricBaseline = {
                                ...DEFAULT_BASELINE,
                                ...cur,
                                holdSnap: v,
                              };
                              saveLipBaseline(next);
                              trackerRef.current?.reloadBaseline();
                            }}
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                            {Math.round(holdLock * 100)}%
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-white/6">
                        <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                          <span className="text-[#707784]">Expression</span>
                          <span className={`${mouthShapeColor(liveExpr.mouthShape || 'Closed · Neutral')} font-medium`}>
                            {liveExpr.mouthShape || 'Closed · Neutral'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-x-2 gap-y-0.5 text-[10px] font-mono-tabular text-[#a1a7b3]">
                          <span>Fun {Math.round(liveExpr.mouthFunnel * 100)}%</span>
                          <span>Prs {Math.round(liveExpr.mouthPress * 100)}%</span>
                          <span>RllU {Math.round(liveExpr.mouthRollUpper * 100)}%</span>
                          <span>RllL {Math.round(liveExpr.mouthRollLower * 100)}%</span>
                          <span>ShrL {Math.round(liveExpr.mouthShrugLower * 100)}%</span>
                          <span>UpLip {Math.round(liveExpr.mouthUpperUp * 100)}%</span>
                          <span>DnLip {Math.round(liveExpr.mouthLowerDown * 100)}%</span>
                          <span>StrL {Math.round(liveExpr.mouthStretchLeft * 100)}%</span>
                          <span>StrR {Math.round(liveExpr.mouthStretchRight * 100)}%</span>
                          <span className={liveExpr.tongueOut > 0.2 ? 'text-[#E07A9B]' : ''}>Tng {Math.round(liveExpr.tongueOut * 100)}%</span>
                          <span>Puff {Math.round(liveExpr.cheekPuff * 100)}%</span>
                          <span>JawF {Math.round(liveExpr.jawForward * 100)}%</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1 border-t border-white/6">
                        <div className="flex items-center gap-2 text-[10px] text-[#707784]">
                          <span className="w-10 shrink-0">Lip Y</span>
                          <input
                            type="range"
                            min={-6}
                            max={6}
                            step={0.2}
                            value={lipOffsetY}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setLipOffsetY(v);
                              try {
                                window.localStorage.setItem('kumsenye_lip_offset_y', String(v));
                              } catch {}
                            }}
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                            {lipOffsetY > 0 ? `+${lipOffsetY.toFixed(1)}` : lipOffsetY.toFixed(1)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#707784]">
                          <span className="w-10 shrink-0">Lip Z</span>
                          <input
                            type="range"
                            min={-6}
                            max={6}
                            step={0.2}
                            value={lipOffsetZ}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setLipOffsetZ(v);
                              try {
                                window.localStorage.setItem('kumsenye_lip_offset_z', String(v));
                              } catch {}
                            }}
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                            {lipOffsetZ > 0 ? `+${lipOffsetZ.toFixed(1)}` : lipOffsetZ.toFixed(1)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setShowLipMesh((v) => !v)}
                            className={`cursor-pointer ${showLipMesh ? 'text-[#E09F3E]' : 'text-[#707784] hover:text-[#d4d8df]'}`}
                          >
                            {showLipMesh ? 'Spline Lips On' : 'Spline Lips Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLipOffsetY(0);
                              setLipOffsetZ(0);
                              try {
                                window.localStorage.setItem('kumsenye_lip_offset_y', '0');
                                window.localStorage.setItem('kumsenye_lip_offset_z', '0');
                              } catch {}
                            }}
                            className="text-[#707784] hover:text-[#eceef0] cursor-pointer"
                          >
                            Reset Y/Z
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {cameraTab === 'eyes' && (
                    <div className="space-y-2.5 pt-0.5">
                      <div className="flex items-center gap-3">
                        <div className="relative h-16 w-24 shrink-0 rounded border border-white/12 bg-black/45">
                          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/10" />
                          <div className="absolute top-1/2 left-0 right-0 h-px bg-white/10" />
                          <div
                            className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5EB8E0] shadow-[0_0_8px_rgba(94,184,224,0.8)]"
                            style={{
                              left: `${Math.max(10, Math.min(90, 50 + liveExpr.gazeX * 38))}%`,
                              top: `${Math.max(12, Math.min(88, 50 - liveExpr.gazeY * 36))}%`,
                            }}
                          />
                        </div>
                        <div className="flex-1 space-y-1 text-[10px] font-mono-tabular text-[#a1a7b3]">
                          <div className="flex justify-between">
                            <span className="text-[#707784]">Gaze X</span>
                            <span className="text-[#5EB8E0]">
                              {liveExpr.gazeX >= 0 ? `+${Math.round(liveExpr.gazeX * 100)}` : Math.round(liveExpr.gazeX * 100)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#707784]">Gaze Y</span>
                            <span className="text-[#5EB8E0]">
                              {liveExpr.gazeY >= 0 ? `+${Math.round(liveExpr.gazeY * 100)}` : Math.round(liveExpr.gazeY * 100)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#707784]">Blink L/R</span>
                            <span>
                              {Math.round(liveExpr.blinkLeft * 100)}/{Math.round(liveExpr.blinkRight * 100)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 border-t border-white/6 text-[10px] font-mono-tabular text-[#a1a7b3]">
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Brow L</span>
                          <span>{Math.round(liveExpr.browRaiseLeft * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Brow R</span>
                          <span>{Math.round(liveExpr.browRaiseRight * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Cheek L</span>
                          <span className="text-[#6E9B7B]">{Math.round(liveExpr.cheekSquintLeft * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Cheek R</span>
                          <span className="text-[#6E9B7B]">{Math.round(liveExpr.cheekSquintRight * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Sneer</span>
                          <span className={liveExpr.noseSneer > 0.25 ? 'text-[#E07A9B]' : 'text-[#a1a7b3]'}>
                            {Math.round(liveExpr.noseSneer * 100)}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Jaw X</span>
                          <span>
                            {liveExpr.jawShift >= 0 ? `+${Math.round(liveExpr.jawShift * 100)}` : Math.round(liveExpr.jawShift * 100)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Eye Wide</span>
                          <span>{Math.round(liveExpr.eyeWide * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#707784]">Brow Dn</span>
                          <span>{Math.round(liveExpr.browDown * 100)}%</span>
                        </div>
                      </div>

                      {/* Eye Center Calibration & 3D Heat-Map Controls */}
                      <div className="flex items-center gap-1.5 pt-1.5 border-t border-white/6">
                        <button
                          type="button"
                          onClick={() => {
                            if (trackerRef.current?.calibrateEyesCenter()) {
                              setEyesCalibrated(true);
                              setStatusMessage('Eye center & blink baseline saved.');
                            }
                          }}
                          className="flex-1 rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-[#d4d8df] hover:border-[#5EB8E0]/60 hover:text-[#5EB8E0] cursor-pointer"
                        >
                          {eyesCalibrated ? 'Re-Center Eyes' : 'Center Eyes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowBoneMesh((v) => !v)}
                          className={`flex-1 rounded border px-2 py-1 text-[10px] font-medium cursor-pointer ${
                            showBoneMesh
                              ? 'border-[#5EB8E0]/70 bg-[#5EB8E0]/15 text-[#5EB8E0]'
                              : 'border-white/12 bg-white/[0.04] text-[#a1a7b3] hover:text-[#eceef0]'
                          }`}
                        >
                          {showBoneMesh ? 'Heat Map On' : '3D Heat Map'}
                        </button>
                      </div>

                      {/* Interactive Eye & Eyelid Muscle Mapper */}
                      <div className="space-y-1.5 pt-1.5 border-t border-white/6">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[#a1a7b3] font-medium">Muscle Mapper</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setShowMapperBones((v) => !v)}
                              className="text-[#5EB8E0] hover:underline cursor-pointer"
                            >
                              {showMapperBones ? 'Hide Bones' : `Bones (${stageReport.facialBoneNames.length})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMuscleMap(DEFAULT_MUSCLE_MAP);
                                saveMuscleMap(DEFAULT_MUSCLE_MAP);
                              }}
                              className="text-[#707784] hover:text-[#eceef0] cursor-pointer"
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        {/* Single-Pupil Eye Mode Switcher */}
                        <div className="space-y-1.5 pt-0.5 pb-1 border-b border-white/6">
                          <div className="flex items-center justify-between text-[9.5px] text-[#707784]">
                            <span>Eye Mode</span>
                            <span className="text-[#a1a7b3]">
                              {muscleMap.eyeMode === 'original'
                                ? 'Original Pupil'
                                : muscleMap.eyeMode === '3d-eye'
                                  ? 'Single 3D Eye'
                                  : 'Locked Gaze'}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 rounded border border-white/10 bg-white/[0.03] p-0.5 text-[9.5px]">
                            {(
                              [
                                { id: 'original', label: 'Original' },
                                { id: '3d-eye', label: '3D Eye' },
                                { id: 'locked', label: 'Locked' },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => updateMuscleMap({ eyeMode: m.id })}
                                className={`rounded px-1.5 py-0.5 font-medium whitespace-nowrap cursor-pointer ${
                                  muscleMap.eyeMode === m.id
                                    ? 'bg-[#5EB8E0]/20 text-[#5EB8E0]'
                                    : 'text-[#707784] hover:text-[#eceef0]'
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                          {muscleMap.eyeMode === '3d-eye' && (
                            <div className="space-y-1 pt-0.5 text-[9.5px] text-[#707784]">
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Scale</span>
                                <input
                                  type="range"
                                  min={0.6}
                                  max={1.6}
                                  step={0.05}
                                  value={muscleMap.eyeDomeScale ?? 1}
                                  onChange={(e) => updateMuscleMap({ eyeDomeScale: Number(e.target.value) })}
                                  className="studio-slider flex-1"
                                />
                                <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                                  {(muscleMap.eyeDomeScale ?? 1).toFixed(2)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Offset Y</span>
                                <input
                                  type="range"
                                  min={-6}
                                  max={6}
                                  step={0.2}
                                  value={muscleMap.eyeOffsetY ?? 0}
                                  onChange={(e) => updateMuscleMap({ eyeOffsetY: Number(e.target.value) })}
                                  className="studio-slider flex-1"
                                />
                                <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                                  {(muscleMap.eyeOffsetY ?? 0).toFixed(1)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-12 shrink-0">Offset Z</span>
                                <input
                                  type="range"
                                  min={-4}
                                  max={8}
                                  step={0.2}
                                  value={muscleMap.eyeOffsetZ ?? 0.4}
                                  onChange={(e) => updateMuscleMap({ eyeOffsetZ: Number(e.target.value) })}
                                  className="studio-slider flex-1"
                                />
                                <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                                  {(muscleMap.eyeOffsetZ ?? 0.4).toFixed(1)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between pt-0.5">
                                <span>Lid Tone</span>
                                <input
                                  type="color"
                                  value={muscleMap.eyeSkinHex || '#8d644d'}
                                  onChange={(e) => updateMuscleMap({ eyeSkinHex: e.target.value })}
                                  className="h-4 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[9.5px] font-mono-tabular">
                          <div className="flex items-center justify-between rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5">
                            <span className="text-[#707784]">Eye Ax</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateMuscleMap({
                                  eyeAxisMode:
                                    muscleMap.eyeAxisMode === 'yz'
                                      ? 'xz'
                                      : muscleMap.eyeAxisMode === 'xz'
                                        ? 'yx'
                                        : 'yz',
                                })
                              }
                              className="text-[#5EB8E0] uppercase cursor-pointer"
                            >
                              {muscleMap.eyeAxisMode}
                            </button>
                          </div>
                          <div className="flex items-center justify-between rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5">
                            <span className="text-[#707784]">Lid Ax</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateMuscleMap({
                                  lidAxisMode:
                                    muscleMap.lidAxisMode === 'z'
                                      ? 'x'
                                      : muscleMap.lidAxisMode === 'x'
                                        ? 'y'
                                        : 'z',
                                })
                              }
                              className="text-[#E09F3E] uppercase cursor-pointer"
                            >
                              {muscleMap.lidAxisMode}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1 text-[9.5px]">
                          {(
                            [
                              { key: 'invertEyeX', label: 'Flip X' },
                              { key: 'invertEyeY', label: 'Flip Y' },
                              { key: 'invertBlink', label: 'Flip Lid' },
                            ] as const
                          ).map((item) => {
                            const on = muscleMap[item.key];
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => updateMuscleMap({ [item.key]: !on })}
                                className={`rounded border px-1.5 py-0.5 font-medium cursor-pointer ${
                                  on
                                    ? 'border-[#E09F3E]/70 bg-[#E09F3E]/15 text-[#E09F3E]'
                                    : 'border-white/10 bg-white/[0.02] text-[#707784] hover:text-[#d4d8df]'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="space-y-1 text-[9.5px] text-[#707784]">
                          <div className="flex items-center gap-2">
                            <span className="w-12 shrink-0">Eye Yaw</span>
                            <input
                              type="range"
                              min={0.3}
                              max={2.0}
                              step={0.05}
                              value={muscleMap.eyeYawGain}
                              onChange={(e) => updateMuscleMap({ eyeYawGain: Number(e.target.value) })}
                              className="studio-slider flex-1"
                            />
                            <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                              {muscleMap.eyeYawGain.toFixed(1)}×
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-12 shrink-0">Eye Pitch</span>
                            <input
                              type="range"
                              min={0.3}
                              max={2.0}
                              step={0.05}
                              value={muscleMap.eyePitchGain}
                              onChange={(e) => updateMuscleMap({ eyePitchGain: Number(e.target.value) })}
                              className="studio-slider flex-1"
                            />
                            <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                              {muscleMap.eyePitchGain.toFixed(1)}×
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-12 shrink-0">Blink</span>
                            <input
                              type="range"
                              min={0.5}
                              max={2.0}
                              step={0.05}
                              value={muscleMap.blinkGain}
                              onChange={(e) => updateMuscleMap({ blinkGain: Number(e.target.value) })}
                              className="studio-slider flex-1"
                            />
                            <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                              {muscleMap.blinkGain.toFixed(1)}×
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-12 shrink-0">Low Lid</span>
                            <input
                              type="range"
                              min={0}
                              max={2.0}
                              step={0.05}
                              value={muscleMap.lowerLidGain}
                              onChange={(e) => updateMuscleMap({ lowerLidGain: Number(e.target.value) })}
                              className="studio-slider flex-1"
                            />
                            <span className="font-mono-tabular text-[#a1a7b3] w-8 text-right">
                              {muscleMap.lowerLidGain.toFixed(1)}×
                            </span>
                          </div>
                        </div>

                        {showMapperBones && (
                          <div className="max-h-36 overflow-y-auto rounded border border-white/10 bg-black/45 p-1.5 space-y-1">
                            {stageReport.facialBoneNames.length === 0 ? (
                              <p className="text-[9.5px] text-[#707784]">Load a character rig to inspect bones.</p>
                            ) : (
                              stageReport.facialBoneNames
                                .filter(
                                  (nm) =>
                                    nm.includes('Eye') ||
                                    nm.includes('Forehead') ||
                                    nm.includes('Cheek') ||
                                    nm.includes('Nasolabial') ||
                                    nm.includes('Nose') ||
                                    nm.includes('Jaw') ||
                                    nm.includes('Lip')
                                )
                                .map((nm) => {
                                  const meta = getMuscleLabel(nm);
                                  const act = getBoneLiveActivation(nm, liveExpr);
                                  return (
                                    <div key={nm} className="flex items-center gap-1.5 text-[9px] font-mono-tabular">
                                      <span className="w-14 shrink-0 text-[#707784] truncate">
                                        {meta.group} {meta.side}
                                      </span>
                                      <div className="flex-1 h-1.5 rounded bg-white/[0.06] overflow-hidden">
                                        <div
                                          className="h-full transition-all duration-75"
                                          style={{
                                            width: `${Math.round(act * 100)}%`,
                                            backgroundColor:
                                              act > 0.6
                                                ? '#E07A9B'
                                                : act > 0.25
                                                  ? '#E09F3E'
                                                  : '#5EB8E0',
                                          }}
                                        />
                                      </div>
                                      <span className="w-20 shrink-0 text-right text-[#a1a7b3] truncate" title={nm}>
                                        {nm.replace('FACIAL_', '')}
                                      </span>
                                    </div>
                                  );
                                })
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'video' && (
            <div className="space-y-3">
              <input
                ref={fileVideoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleVideoUpload}
              />
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#181a1e]/80 border border-white/8 flex items-center justify-center">
                {videoInfo ? (
                  <>
                    <video
                      ref={mediaVideoRef}
                      src={videoInfo.url}
                      playsInline
                      onClick={handleSelectDancerClick}
                      onEnded={() => {
                        setVideoPlaying(false);
                        if (isRecordingRef.current) finishRecording();
                      }}
                      title="Click any dancer to lock tracking onto them"
                      className={`h-full w-full object-contain bg-black cursor-crosshair ${
                        videoMirror ? '-scale-x-100' : ''
                      }`}
                    />
                    <canvas
                      ref={mediaOverlayRef}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileVideoInputRef.current?.click()}
                    disabled={mediaBusy}
                    className="inline-flex items-center gap-2 rounded-md bg-[#e09f3e] px-3.5 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Video
                  </button>
                )}
              </div>
              {videoInfo && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular border-b border-white/8 pb-1.5">
                    <span
                      className={
                        bodyFraming === 'full'
                          ? 'text-[#6EC382]'
                          : bodyFraming === 'waist-up'
                            ? 'text-[#E09F3E]'
                            : poseStatus === 'error'
                              ? 'text-[#f0a09d]'
                              : 'text-[#707784]'
                      }
                    >
                      {poseStatus === 'loading'
                        ? 'Body: loading pose...'
                        : poseStatus === 'error'
                          ? 'Body: unavailable'
                          : bodyFraming === 'full'
                            ? `Body: full${videoPeopleCount > 1 ? ` · front of ${videoPeopleCount}` : ''}`
                            : bodyFraming === 'waist-up'
                              ? 'Body: waist-up — legs on idle'
                              : videoPeopleCount > 0
                                ? `Detected ${videoPeopleCount}`
                                : 'Click dancer or auto-front'}
                    </span>
                    {customDancerLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          poseTrackerRef.current?.resetTargetLock();
                          setCustomDancerLocked(false);
                        }}
                        className="text-[10px] text-[#e09f3e] hover:underline cursor-pointer shrink-0"
                      >
                        Auto Front
                      </button>
                    )}
                  </div>
                  {poseError && (
                    <p className="text-[10px] text-[#f0a09d] leading-snug">{poseError}</p>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handlePrimaryPlayVideo}
                      disabled={mediaBusy}
                      className="inline-flex items-center gap-1 text-[#eceef0] hover:text-[#e09f3e] cursor-pointer disabled:opacity-40"
                    >
                      {videoPlaying ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {videoPlaying ? 'Pause' : 'Play Video'}
                    </button>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setVideoMirror((m) => !m)}
                        className={`text-[11px] cursor-pointer ${
                          videoMirror ? 'text-[#e09f3e]' : 'text-[#707784] hover:text-[#eceef0]'
                        }`}
                        title="Flip left/right to mirror-copy instead of matching dancer's true left/right"
                      >
                        {videoMirror ? 'Mirror On' : 'Mirror'}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileVideoInputRef.current?.click()}
                        disabled={mediaBusy}
                        className="text-[#707784] hover:text-[#eceef0] cursor-pointer disabled:opacity-40"
                      >
                        Replace
                      </button>
                    </div>
                  </div>
                  {analyzingProgress ? (
                    <button
                      type="button"
                      onClick={() => {
                        cancelAnalyzeRef.current = true;
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#d9534f]/60 bg-[#d9534f]/20 px-3 py-1.5 text-xs font-medium text-[#f0a09d] hover:bg-[#d9534f]/30 cursor-pointer"
                    >
                      <Square className="h-3 w-3" />
                      Stop Copying ({analyzingProgress})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAnalyzeVideoOffline}
                      disabled={mediaBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      Copy Main Dancer (24 fps)
                    </button>
                  )}
                  <p className="text-[10px] text-[#707784] leading-snug">
                    Tracks up to 4 people and locks onto the largest dancer in front. Click any dancer in the frame to retarget.
                  </p>
                </div>
              )}
            </div>
          )}

          {mode === 'audio' && (
            <div className="space-y-3">
              <input
                ref={fileAudioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleAudioUpload}
              />
              <button
                type="button"
                onClick={() => fileAudioInputRef.current?.click()}
                disabled={mediaBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#e09f3e] px-3.5 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {mediaBusy ? 'Analyzing...' : audioInfo ? 'Replace Audio' : 'Upload Audio'}
              </button>
              <p className="text-[11px] text-[#707784] leading-relaxed">
                WAV, MP3, or M4A → 24 fps amplitude lip-sync driving {activeHead?.name}.
              </p>
            </div>
          )}

          {mode === 'video' && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="text-[#707784]">Sensitivity</span>
                <input
                  type="range"
                  min={0.6}
                  max={2.5}
                  step={0.05}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="studio-slider flex-1"
                />
                <span className="font-mono-tabular text-[#a1a7b3] w-9 text-right">
                  {sensitivity.toFixed(1)}×
                </span>
              </div>

              {videoInfo && (
                <button
                  type="button"
                  onClick={() => setShowTrainer((v) => !v)}
                  className="text-xs text-[#5EB8E0] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  {showTrainer ? 'Hide Emotion Trainer' : 'Train AI from Video'}
                </button>
              )}
            </div>
          )}

          {((mode === 'camera' && camState === 'active' && cameraTab === 'train') ||
            (mode === 'video' && showTrainer)) && (
            <div className="rounded-lg border border-white/10 bg-[#14161a]/95 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#eceef0]">Emotion Trainer</span>
                <span className="font-mono-tabular text-[#707784]">
                  {trainedModel
                    ? `${Math.round(trainedModel.fitScore * 100)}% fit · ${trainedModel.totalSamples}f`
                    : `${trainSamples.length}f`}
                </span>
              </div>

              <div className="rounded-md bg-white/[0.04] px-2.5 py-2 space-y-1">
                <p className="text-[11px] text-[#a1a7b3] leading-snug">
                  {trainSuggestion.reason}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTrainLabel(trainSuggestion.label)}
                  className="text-[10px] font-medium text-[#5EB8E0] hover:underline cursor-pointer"
                >
                  Select {EMOTION_META[trainSuggestion.label].label}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {EMOTION_LABELS.map((lbl) => {
                  const meta = EMOTION_META[lbl];
                  const active = activeTrainLabel === lbl;
                  const cnt = trainCounts[lbl];
                  const score = aiPred ? Math.round(aiPred[lbl] * 100) : null;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setActiveTrainLabel(lbl)}
                      className={`rounded-md px-2 py-1 text-left text-[10px] border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#5EB8E0]/70 bg-[#5EB8E0]/12 text-[#eceef0]'
                          : 'border-white/8 bg-white/[0.02] text-[#a1a7b3] hover:text-[#eceef0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-medium">{meta.label}</span>
                        <span className="font-mono-tabular text-[#707784]">{cnt}</span>
                      </div>
                      {score !== null && trainedModel?.weights[lbl] && (
                        <div className="mt-1 h-[2px] w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${score}%`, backgroundColor: meta.color }}
                          />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsTrainingCapture((v) => !v)}
                disabled={mode === 'camera' ? camState !== 'active' : !videoPlaying}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                  isTrainingCapture
                    ? 'bg-[#d9534f] text-white'
                    : 'bg-[#5EB8E0] text-[#111214] hover:bg-[#75c6e8]'
                }`}
              >
                {isTrainingCapture ? (
                  <>
                    <Square className="h-3 w-3" />
                    Stop {EMOTION_META[activeTrainLabel].label} ({trainElapsedSec}s)
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    Train {EMOTION_META[activeTrainLabel].label}
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-[10px] text-[#707784]">
                <button
                  type="button"
                  onClick={handleExportCalibration}
                  disabled={trainSamples.length === 0}
                  className="hover:text-[#eceef0] cursor-pointer disabled:opacity-40"
                >
                  Export AI
                </button>
                <button
                  type="button"
                  onClick={handleResetTrainer}
                  disabled={trainSamples.length === 0}
                  className="hover:text-[#f0a09d] cursor-pointer disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {errorMessage && <p className="text-[11px] text-[#f0a09d] leading-snug">{errorMessage}</p>}
          {statusMessage && !errorMessage && (
            <p className="text-[11px] text-[#a1a7b3] leading-snug">{statusMessage}</p>
          )}
        </div>

        {/* Bottom Actions + Curve Scope */}
        <div className="space-y-4 border-t border-white/8 pt-4">
          {recordedFrames.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784]">
                <input
                  type="text"
                  value={takeName}
                  onChange={(e) => setTakeName(e.target.value)}
                  className="bg-transparent text-[#eceef0] w-36 focus:outline-none border-b border-transparent focus:border-[#e09f3e]"
                />
                <span>{recordedFrames.length}f</span>
              </div>
              <RigCurveScope
                frames={recordedFrames}
                activeFrameIndex={playingTake ? playbackIdx : recordedFrames.length - 1}
                height={56}
                onSeekLocalFrame={(f) => {
                  setPlaybackIdx(f);
                  const bFrame = recordedBodyFrames[f];
                  setLiveBodyPose(bFrame && Object.keys(bFrame).length > 0 ? bFrame : null);
                  setLivePelvisSway(null);
                  const rich = fullLipFrames[f];
                  if (rich) {
                    setLiveExpr(fullLipToLiveExpr(rich));
                    return;
                  }
                  const cur = recordedFrames[f];
                  setLiveExpr({
                    ...NEUTRAL_EXPRESSION,
                    frame: cur,
                    blinkLeft: cur.blink,
                    blinkRight: cur.blink,
                  });
                }}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {(mode === 'camera' || mode === 'video') && (
              <button
                type="button"
                onClick={handleRecordToggle}
                disabled={mode === 'camera' ? camState !== 'active' : !videoInfo}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  isRecording
                    ? 'bg-[#d9534f] text-white'
                    : 'bg-[#e09f3e] text-[#111214] hover:bg-[#eab056]'
                }`}
              >
                {isRecording ? <Square className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full bg-[#111214]" />}
                {isRecording ? `Stop (${recCount}f)` : 'Record'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTestingFace(false);
                setPlayingTake((p) => {
                  if (p && camState !== 'active') {
                    setLiveBodyPose(null);
                    setLivePelvisSway(null);
                  }
                  return !p;
                });
              }}
              disabled={recordedFrames.length === 0 || isRecording}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#eceef0] hover:bg-white/[0.09] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              {playingTake ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {playingTake ? 'Stop' : 'Play'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportRigJson}
                disabled={recordedFrames.length === 0 || isRecording}
                className="inline-flex items-center gap-1 text-[#a1a7b3] hover:text-[#eceef0] disabled:opacity-35 cursor-pointer"
                title={
                  recordedBodyFrames.some((b) => Object.keys(b).length > 0)
                    ? 'Export combined kumsenye-performance v1 JSON (face + body + audio ref)'
                    : 'Export frozen kumsenye-face v1 JSON'
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export Rig
              </button>
              <button
                type="button"
                onClick={() => fileRigImportRef.current?.click()}
                disabled={isRecording}
                className="inline-flex items-center gap-1 text-[#a1a7b3] hover:text-[#eceef0] disabled:opacity-35 cursor-pointer"
                title="Import kumsenye-performance or legacy kumsenye-face JSON"
              >
                <Upload className="h-3.5 w-3.5" />
                Load Rig
              </button>
              <input
                ref={fileRigImportRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportPerformanceRig}
                className="hidden"
              />
              {fullLipFrames.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportFullLipJson}
                  disabled={isRecording}
                  className="inline-flex items-center gap-1 text-[#5EB8E0] hover:text-[#88cef0] disabled:opacity-35 cursor-pointer"
                  title="Export optional v2 full-lip JSON with pucker, smirk, twist & Cupid's bow"
                >
                  Full Lip
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (recordedFrames.length === 0) return;
                onSaveRigToLibrary(buildRigEntry(), true, audioInfo ?? videoInfo ?? undefined);
              }}
              disabled={recordedFrames.length === 0 || isRecording}
              className="inline-flex items-center gap-1 text-[#e09f3e] hover:underline disabled:opacity-35 cursor-pointer truncate max-w-[160px]"
            >
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {selectedDialogueLabel ? `Bind ${selectedDialogueLabel}` : 'Send to Timeline'}
              </span>
            </button>
          </div>
          {compareSessions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTestingFace(false);
                setPlayingTake(false);
                setCompareOpen(true);
              }}
              disabled={isRecording}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#5EB8E0]/40 bg-[#5EB8E0]/10 px-3 py-1.5 text-xs font-medium text-[#88cef0] hover:bg-[#5EB8E0]/20 disabled:opacity-35 cursor-pointer"
            >
              <Activity className="h-3.5 w-3.5" />
              Compare Lips &amp; Calibrate ({compareSessions.length})
            </button>
          )}

          {/* Amendment 22 Face Capture + §11 Mirror Mode + §12 Whisper Slot */}
          <div className="space-y-2 border-t border-white/8 pt-3 text-[11px]">
            {liveMuscleConf && (
              <div className="space-y-1">
                <div className="font-mono-tabular text-[10px] text-[#8d94a0]">
                  {liveMuscleConf.summaryLine}
                </div>
                {liveMuscleConf.weakMuscles.length > 0 && (
                  <div className="text-[10px] text-[#e09f3e]">
                    {liveMuscleConf.weakMuscles.join(' · ')}
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {activeHead && (
                <button
                  type="button"
                  onClick={() => {
                    savePersonFaceCapture(
                      activeHead.id,
                      liveExpr.mouthShape || 'Captured',
                      liveExpr,
                      liveMuscleConf
                    );
                    setStatusMessage(`Captured expression for ${activeHead.name}'s personal Face Library.`);
                  }}
                  className="rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] text-[#eceef0] hover:border-[#e09f3e]/60 cursor-pointer"
                >
                  Save Expr ({activeHead.name.split(' ')[0]})
                </button>
              )}
              <input
                ref={fileWhisperInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const tx = parseWhisperTranscriptJson(await file.text());
                    setWhisperTx(tx);
                    setStatusMessage(`Loaded Whisper alignment (${tx.words.length} words, ${tx.phraseBreaksSec.length} breath pauses).`);
                  } catch (err) {
                    setErrorMessage(err instanceof Error ? err.message : 'Invalid Whisper JSON.');
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileWhisperInputRef.current?.click()}
                className="rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
              >
                {whisperTx ? `Whisper (${whisperTx.words.length}w)` : 'Whisper JSON'}
              </button>
              {recordedBodyFrames.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!mirrorTakeA) {
                      setMirrorTakeA({ label: takeName, frames: recordedBodyFrames });
                      setStatusMessage(`Stored Take A (${recordedBodyFrames.length}f) — record Take B mirrored and click Compare.`);
                    } else {
                      const rep = evaluateMirrorSymmetry(
                        mirrorTakeA.label,
                        mirrorTakeA.frames.map((body) => ({ body })),
                        takeName,
                        recordedBodyFrames.map((body) => ({ body }))
                      );
                      setMirrorReport({
                        takeAName: mirrorTakeA.label,
                        takeBName: takeName,
                        ...rep,
                        measuredAt: Date.now(),
                      });
                      setMirrorTakeA(null);
                    }
                  }}
                  className="rounded border border-white/12 bg-white/[0.04] px-2 py-1 text-[10px] text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
                >
                  {mirrorTakeA ? 'Compare Symmetry vs Take A' : 'Mirror Take A'}
                </button>
              )}
            </div>
            {mirrorReport && (
              <div
                className={`rounded border px-2 py-1 font-mono-tabular text-[10px] ${
                  mirrorReport.symmetryVerdict === 'symmetric'
                    ? 'border-[#6ec382]/35 bg-[#6ec382]/10 text-[#9be8ac]'
                    : 'border-[#e09f3e]/40 bg-[#e09f3e]/10 text-[#f5cb84]'
                }`}
              >
                {mirrorReport.summary}
              </div>
            )}
          </div>
        </div>
      </aside>
      )}
    </div>
  );
}
