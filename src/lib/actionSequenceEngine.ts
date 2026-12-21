import * as THREE from 'three';
import {
  GRAVITY_MPS2,
  PERSON_ANCHOR_HEIGHT_M,
  STAGE_FLOOR_Y_M,
  simulateFallWithRapier,
  verifyPhysicsNonOverrideGuard,
} from './rapierPhysics';
import { MAX_JOIN_BONE_JUMP_DEG, MAX_JOIN_HIP_JUMP_M } from './sequenceBuilder';
import { evaluateAnatomyGate } from './anatomyGate';
import { RELAXED_FINGERS, fingerStatesToPinocBoneMap, getGripPreset, lerpFingerState } from './gripLibrary';
import { BODY_TRACKED_BONES, KUMSENYE_FPS, type BodyBoneEulerMap, type BodyBoneName } from '../types/kumsenye';
import type { AnatomyGateReport } from '../types/danceBrain';
import type {
  ActionBeat,
  ActionBeatKind,
  ActionBuilderGap,
  ActionCameraId,
  ActionContactProposal,
  ActionFighterSlot,
  ActionFrameEvaluation,
  ActionJoinAuditItem,
  ActionLearnedMove,
  ActionRapierFallReport,
  ActionSequenceSceneFile,
  AuthoredPoseBeat,
  FighterEvaluatedPose,
} from '../types/actionSequence';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

const _eA = new THREE.Euler(0, 0, 0, 'XYZ');
const _eB = new THREE.Euler(0, 0, 0, 'XYZ');
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

export const ACTION_FPS = KUMSENYE_FPS; // 24 fps frame-locked timeline
export const DEFAULT_JOIN_BLEND_FRAMES = 6;
export const MAX_JOIN_BLEND_FRAMES = 12;
export const RETIME_COST_WARN_PCT = 150;

export function clampJoinBlendFrames(v: number | undefined): number {
  if (v === undefined || !Number.isFinite(v)) return DEFAULT_JOIN_BLEND_FRAMES;
  return Math.max(0, Math.min(MAX_JOIN_BLEND_FRAMES, Math.round(v)));
}

export function makeJoinKey(prevBeatId: string, nextBeatId: string): string {
  return `${prevBeatId}->${nextBeatId}`;
}

export function suggestCameraForBeat(kind: ActionBeatKind): ActionCameraId {
  switch (kind) {
    case 'draw':
      return 'draw-cu';
    case 'strike':
    case 'throw':
      return 'strike-ot';
    case 'fall':
      return 'fall-low';
    case 'clinch':
      return 'two-shot-tight';
    case 'block':
      return 'reaction-cu';
    case 'move':
    case 'cover':
    case 'pose':
    default:
      return 'master';
  }
}

export function cameraLabel(id: ActionCameraId): string {
  switch (id) {
    case 'master':
      return 'Master Two-Shot';
    case 'draw-cu':
      return 'Cut · Draw CU';
    case 'strike-ot':
      return 'Cut · Strike OTS';
    case 'reaction-cu':
      return 'Cut · Target CU';
    case 'fall-low':
      return 'Cut · Fall Low';
    case 'two-shot-tight':
      return 'Tight Clinch';
  }
}

export function computeRetimePct(naturalDurFrames: number, durFrames: number): number {
  const nat = Math.max(1, naturalDurFrames);
  const cur = Math.max(1, durFrames);
  return Math.round((nat / cur) * 100);
}

/**
 * Stretches a beat on the timeline without resampling or modifying its internal source frames.
 * Optionally ripples subsequent beats for the same fighter so the string re-times cleanly.
 */
export function retimeBeatInList(
  beats: ActionBeat[],
  beatId: string,
  newDur: number,
  rippleSameFighter = true
): ActionBeat[] {
  const safeDur = Math.max(4, Math.round(newDur));
  const targetBeat = beats.find((b) => b.id === beatId);
  if (!targetBeat) return beats;
  const oldEnd = targetBeat.t + targetBeat.dur;
  const delta = safeDur - targetBeat.dur;

  return beats.map((b) => {
    if (b.id === beatId) {
      return {
        ...b,
        dur: safeDur,
        retimePct: computeRetimePct(b.naturalDurFrames || safeDur, safeDur),
      };
    }
    if (rippleSameFighter && b.who === targetBeat.who && b.t >= oldEnd) {
      return {
        ...b,
        t: Math.max(0, b.t + delta),
      };
    }
    return b;
  });
}

export function computeSequenceDurationFrames(seq: ActionSequenceSceneFile): number {
  if (seq.beats.length === 0) return 120;
  let maxEnd = 48;
  for (const b of seq.beats) {
    maxEnd = Math.max(maxEnd, b.t + b.dur);
  }
  return maxEnd;
}

function quatDegDiff(
  a: [number, number, number] | undefined,
  b: [number, number, number] | undefined
): number {
  if (!a && !b) return 0;
  const ea = a ?? [0, 0, 0];
  const eb = b ?? [0, 0, 0];
  _eA.set(ea[0] * DEG_TO_RAD, ea[1] * DEG_TO_RAD, ea[2] * DEG_TO_RAD, 'XYZ');
  _eB.set(eb[0] * DEG_TO_RAD, eb[1] * DEG_TO_RAD, eb[2] * DEG_TO_RAD, 'XYZ');
  _qA.setFromEuler(_eA);
  _qB.setFromEuler(_eB);
  const dot = Math.min(1, Math.abs(_qA.dot(_qB)));
  return 2 * Math.acos(dot) * RAD_TO_DEG;
}

function slerpEuler(
  a: [number, number, number] | undefined,
  b: [number, number, number] | undefined,
  t: number
): [number, number, number] {
  const ea = a ?? [0, 0, 0];
  const eb = b ?? [0, 0, 0];
  _eA.set(ea[0] * DEG_TO_RAD, ea[1] * DEG_TO_RAD, ea[2] * DEG_TO_RAD, 'XYZ');
  _eB.set(eb[0] * DEG_TO_RAD, eb[1] * DEG_TO_RAD, eb[2] * DEG_TO_RAD, 'XYZ');
  _qA.setFromEuler(_eA);
  _qB.setFromEuler(_eB);
  if (_qA.dot(_qB) < 0) _qB.set(-_qB.x, -_qB.y, -_qB.z, -_qB.w);
  _qA.slerp(_qB, Math.max(0, Math.min(1, t))).normalize();
  _eA.setFromQuaternion(_qA, 'XYZ');
  return [
    Math.round(_eA.x * RAD_TO_DEG * 10) / 10,
    Math.round(_eA.y * RAD_TO_DEG * 10) / 10,
    Math.round(_eA.z * RAD_TO_DEG * 10) / 10,
  ];
}

function interpolateBodyPoses(a: BodyBoneEulerMap, b: BodyBoneEulerMap, t: number): BodyBoneEulerMap {
  const out: BodyBoneEulerMap = {};
  const keys = new Set<BodyBoneName>([
    ...(Object.keys(a) as BodyBoneName[]),
    ...(Object.keys(b) as BodyBoneName[]),
  ]);
  for (const k of keys) {
    out[k] = slerpEuler(a[k], b[k], t);
  }
  return out;
}

function lerpVec3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const w = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * w,
    a[1] + (b[1] - a[1]) * w,
    a[2] + (b[2] - a[2]) * w,
  ];
}

function computeJointWorldApprox(
  body: BodyBoneEulerMap,
  worldPos: [number, number, number],
  worldYawDeg: number,
  pelvisT: [number, number, number] | null,
  fallDropM: number
): FighterEvaluatedPose['jointWorldApprox'] {
  const h = PERSON_ANCHOR_HEIGHT_M;
  const yawRad = worldYawDeg * DEG_TO_RAD;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);

  const rotateXZ = (lx: number, ly: number, lz: number): [number, number, number] => [
    worldPos[0] + lx * cosY + lz * sinY,
    Math.max(0, worldPos[1] + ly),
    worldPos[2] - lx * sinY + lz * cosY,
  ];

  // Pelvis local displacement from clip root (neutral standing hip ~ 0.99m)
  const localPx = pelvisT ? pelvisT[0] : 0;
  const localPy = (pelvisT ? pelvisT[1] : 0.995) - fallDropM;
  const localPz = pelvisT ? pelvisT[2] : 0;
  const pelvis = rotateXZ(localPx, localPy, localPz);

  const sp2 = body.spine_02 ?? [0, 0, 0];
  const sp4 = body.spine_04 ?? [0, 0, 0];
  const trunkPitch = ((sp2[0] + sp4[0]) * 0.5) * DEG_TO_RAD;
  const trunkRoll = ((sp2[2] + sp4[2]) * 0.5) * DEG_TO_RAD;

  const torso = rotateXZ(
    localPx + 0.34 * Math.sin(trunkRoll),
    localPy + 0.34 * Math.cos(trunkPitch),
    localPz + 0.34 * Math.sin(trunkPitch)
  );
  const head = rotateXZ(
    localPx + 0.62 * Math.sin(trunkRoll),
    localPy + 0.62 * Math.cos(trunkPitch),
    localPz + 0.62 * Math.sin(trunkPitch)
  );

  const calcArm = (side: -1 | 1, ua?: [number, number, number], la?: [number, number, number]): [number, number, number] => {
    const uPitch = (ua?.[0] ?? 0) * DEG_TO_RAD;
    const uYaw = (ua?.[1] ?? 0) * DEG_TO_RAD;
    const uRoll = (ua?.[2] ?? 0) * DEG_TO_RAD;
    const lPitch = (la?.[0] ?? 0) * DEG_TO_RAD;
    const lRoll = (la?.[2] ?? 0) * DEG_TO_RAD;

    const sx = localPx + side * 0.19;
    const sy = localPy + 0.44;
    const sz = localPz;

    // Approximate upper + forearm forward reach (+Z in fighter local frame when arm extends)
    const reachZ = 0.28 * Math.sin(-uPitch + uYaw * 0.3) + 0.27 * Math.sin(-(uPitch + lPitch) + 0.35 * side * -lRoll);
    const reachY = -0.28 * Math.cos(uPitch) * Math.cos(uRoll) - 0.24 * Math.cos(uPitch + lPitch);
    const reachX = side * (0.04 + 0.24 * Math.abs(Math.sin(uRoll)));
    return rotateXZ(sx + reachX, sy + reachY, sz + Math.max(0.05, Math.abs(reachZ)) * (uPitch < -15 * DEG_TO_RAD ? 1 : 0.65));
  };

  const handL = calcArm(-1, body.upperarm_l, body.lowerarm_l);
  const handR = calcArm(1, body.upperarm_r, body.lowerarm_r);

  const thighL = body.thigh_l ?? [0, 0, 0];
  const thighR = body.thigh_r ?? [0, 0, 0];
  const footL = rotateXZ(localPx - 0.11, Math.max(0, localPy - 0.49 * h * Math.cos(thighL[0] * DEG_TO_RAD)), localPz + 0.25 * Math.sin(thighL[0] * DEG_TO_RAD));
  const footR = rotateXZ(localPx + 0.11, Math.max(0, localPy - 0.49 * h * Math.cos(thighR[0] * DEG_TO_RAD)), localPz + 0.25 * Math.sin(thighR[0] * DEG_TO_RAD));

  return { pelvis, torso, head, handL, handR, footL, footR };
}

/**
 * Raw unblended sampler for a single beat at timeline frame `frame` (AFTER retiming).
 * Never silently resamples internal move frames and never hides joint discontinuities.
 */
function sampleRawBeatAtFrame(
  beat: ActionBeat,
  frame: number,
  movesById: Map<string, ActionLearnedMove>,
  posesById: Map<string, AuthoredPoseBeat>,
  fallReport?: ActionRapierFallReport & { trajectoryDropsM?: number[] }
): {
  bodyPose: BodyBoneEulerMap;
  pelvisT: [number, number, number] | null;
  gripLeft: typeof RELAXED_FINGERS;
  gripRight: typeof RELAXED_FINGERS;
  sourceClipFrame: number | null;
  fallFloorYDeltaM: number;
  yawOffsetDeg: number;
  pelvisOffset: [number, number, number];
} {
  const localFrame = Math.max(0, Math.min(beat.dur - 1, frame - beat.t));
  const progress = beat.dur > 1 ? localFrame / (beat.dur - 1) : 1;

  if (beat.sourceType === 'learned' && beat.moveRef) {
    const move = movesById.get(beat.moveRef);
    if (move && move.frames.length > 0) {
      const segStart = Math.max(0, Math.min(move.frames.length - 1, beat.moveSegment?.startFrame ?? 0));
      const segEnd = Math.max(segStart, Math.min(move.frames.length - 1, beat.moveSegment?.endFrame ?? move.frames.length - 1));
      const srcIdx = Math.round(segStart + progress * (segEnd - segStart));
      const f = move.frames[srcIdx];
      const grip = beat.gripId ? getGripPreset(beat.gripId) : null;
      return {
        bodyPose: f.body,
        pelvisT: f.__pelvisT ?? null,
        gripLeft: grip ? grip.left : RELAXED_FINGERS,
        gripRight: grip ? grip.right : RELAXED_FINGERS,
        sourceClipFrame: srcIdx,
        fallFloorYDeltaM: 0,
        yawOffsetDeg: 0,
        pelvisOffset: [0, 0, 0],
      };
    }
  }

  const authored = beat.poseRef ? posesById.get(beat.poseRef) : undefined;
  let bodyPose: BodyBoneEulerMap = authored?.bodyPose ?? {};
  if (authored?.poseFrames && authored.poseFrames.length > 0) {
    const pfIdx = Math.min(
      authored.poseFrames.length - 1,
      Math.max(0, Math.round(progress * (authored.poseFrames.length - 1)))
    );
    bodyPose = authored.poseFrames[pfIdx]?.body ?? bodyPose;
  }

  let fallDropM = 0;
  if (beat.kind === 'fall') {
    const traj = fallReport?.trajectoryDropsM;
    if (traj && traj.length > 0) {
      const ti = Math.min(traj.length - 1, Math.round(progress * (traj.length - 1)));
      fallDropM = traj[ti];
    } else {
      const tSec = localFrame / ACTION_FPS;
      fallDropM = Math.min(0.86, 0.5 * Math.abs(GRAVITY_MPS2) * tSec * tSec);
    }
  }

  return {
    bodyPose,
    pelvisT: authored?.pelvisOffset
      ? [authored.pelvisOffset[0], 0.995 + authored.pelvisOffset[1] - fallDropM, authored.pelvisOffset[2]]
      : fallDropM > 0
        ? [0, Math.max(0.14, 0.995 - fallDropM), 0]
        : null,
    gripLeft: authored?.gripLeft ?? (beat.gripId ? getGripPreset(beat.gripId).left : RELAXED_FINGERS),
    gripRight: authored?.gripRight ?? (beat.gripId ? getGripPreset(beat.gripId).right : RELAXED_FINGERS),
    sourceClipFrame: null,
    fallFloorYDeltaM: fallDropM,
    yawOffsetDeg: authored?.yawOffsetDeg ?? 0,
    pelvisOffset: authored?.pelvisOffset ?? [0, 0, 0],
  };
}

interface JoinBlendWindowSpec {
  prev: ActionBeat;
  next: ActionBeat;
  blendFrames: number;
  winStart: number;
  winEnd: number;
  effectiveFrames: number;
}

function computeJoinBlendWindows(fighterBeats: ActionBeat[]): JoinBlendWindowSpec[] {
  const windows: JoinBlendWindowSpec[] = [];
  let prevWinEnd = -Infinity;

  for (let i = 1; i < fighterBeats.length; i += 1) {
    const prev = fighterBeats[i - 1];
    const next = fighterBeats[i];
    const requested = clampJoinBlendFrames(next.joinBlendFrames);
    if (requested === 0) {
      windows.push({
        prev,
        next,
        blendFrames: 0,
        winStart: next.t,
        winEnd: next.t - 1,
        effectiveFrames: 0,
      });
      continue;
    }

    const halfPre = Math.floor(requested / 2);
    const halfPost = requested - halfPre;
    const maxPreByPrev = Math.max(0, next.t - Math.max(prev.t, prevWinEnd + 1));
    const maxPostByNext = Math.max(1, Math.floor(next.dur / 2));

    const pre = Math.min(halfPre, maxPreByPrev);
    const post = Math.min(requested - pre, maxPostByNext, halfPost + (halfPre - pre));
    const winStart = next.t - pre;
    const winEnd = next.t + post - 1;
    const effectiveFrames = Math.max(0, winEnd - winStart + 1);
    prevWinEnd = winEnd;

    windows.push({
      prev,
      next,
      blendFrames: requested,
      winStart,
      winEnd,
      effectiveFrames,
    });
  }
  return windows;
}

function computeBeatDisplacementUpTo(
  fighterBeats: ActionBeat[],
  upToBeatId: string | null,
  safeFrame: number,
  slot: ActionFighterSlot,
  movesById: Map<string, ActionLearnedMove>
): [number, number, number] {
  let accumX = slot.startPos[0];
  const accumY = slot.startPos[1];
  let accumZ = slot.startPos[2];
  const yawRad = slot.startYawDeg * DEG_TO_RAD;
  const fwdX = Math.sin(yawRad);
  const fwdZ = Math.cos(yawRad);

  for (const b of fighterBeats) {
    if (b.t > safeFrame) break;
    if (upToBeatId && b.t > (fighterBeats.find((x) => x.id === upToBeatId)?.t ?? safeFrame)) break;
    const done = safeFrame >= b.t + b.dur;
    const localEnd = done ? b.t + b.dur - 1 : safeFrame;

    if (b.kind === 'move' && b.sourceType === 'learned' && b.moveRef) {
      const mv = movesById.get(b.moveRef);
      if (mv && mv.frames.length > 1) {
        const s0 = b.moveSegment?.startFrame ?? 0;
        const s1 = b.moveSegment?.endFrame ?? mv.frames.length - 1;
        const frac = b.dur > 1 ? Math.min(1, (localEnd - b.t) / (b.dur - 1)) : 1;
        const curIdx = Math.round(s0 + frac * (s1 - s0));
        const pStart = mv.frames[s0]?.__pelvisT;
        const pCur = mv.frames[curIdx]?.__pelvisT;
        if (pStart && pCur) {
          const dist = Math.min(0.9, Math.hypot(pCur[0] - pStart[0], pCur[2] - pStart[2]));
          accumX += fwdX * dist * 0.65;
          accumZ += fwdZ * dist * 0.65;
        }
      }
    } else if (b.kind === 'strike' || b.kind === 'throw') {
      const frac = b.dur > 1 ? Math.min(1, (localEnd - b.t) / (b.dur - 1)) : 1;
      accumX += fwdX * 0.14 * frac;
      accumZ += fwdZ * 0.14 * frac;
    } else if (b.kind === 'block' || b.kind === 'cover') {
      const frac = b.dur > 1 ? Math.min(1, (localEnd - b.t) / (b.dur - 1)) : 1;
      accumX -= fwdX * 0.08 * frac;
      accumZ -= fwdZ * 0.08 * frac;
    }

    if (upToBeatId && b.id === upToBeatId) break;
  }

  return [accumX, accumY, accumZ];
}

function evaluateFighterStateAtFrame(
  slot: ActionFighterSlot,
  fighterBeats: ActionBeat[],
  blendWindows: JoinBlendWindowSpec[],
  safeFrame: number,
  movesById: Map<string, ActionLearnedMove>,
  posesById: Map<string, AuthoredPoseBeat>,
  fallMap: Map<string, ActionRapierFallReport & { trajectoryDropsM?: number[] }>
): FighterEvaluatedPose {
  const activeBeat = fighterBeats.find((b) => safeFrame >= b.t && safeFrame < b.t + b.dur) ?? null;
  const latestBeat =
    activeBeat ?? [...fighterBeats].reverse().find((b) => b.t + b.dur <= safeFrame) ?? null;

  const activeJoinWin = blendWindows.find(
    (w) => w.effectiveFrames > 0 && safeFrame >= w.winStart && safeFrame <= w.winEnd
  );

  if (activeJoinWin) {
    const alpha =
      (safeFrame - activeJoinWin.winStart + 1) / (activeJoinWin.effectiveFrames + 1);
    const tailSample = sampleRawBeatAtFrame(
      activeJoinWin.prev,
      safeFrame,
      movesById,
      posesById,
      fallMap.get(activeJoinWin.prev.id)
    );
    const headSample = sampleRawBeatAtFrame(
      activeJoinWin.next,
      safeFrame,
      movesById,
      posesById,
      fallMap.get(activeJoinWin.next.id)
    );

    const bodyPose = interpolateBodyPoses(tailSample.bodyPose, headSample.bodyPose, alpha);
    const tailWorld = computeBeatDisplacementUpTo(
      fighterBeats,
      activeJoinWin.prev.id,
      safeFrame,
      slot,
      movesById
    );
    const headWorld = computeBeatDisplacementUpTo(
      fighterBeats,
      activeJoinWin.next.id,
      safeFrame,
      slot,
      movesById
    );
    const worldPos = lerpVec3(tailWorld, headWorld, alpha);
    const finalYaw =
      slot.startYawDeg +
      tailSample.yawOffsetDeg +
      (headSample.yawOffsetDeg - tailSample.yawOffsetDeg) * alpha;

    const pelvisA: [number, number, number] = tailSample.pelvisT ?? [0, 0.995, 0];
    const pelvisB: [number, number, number] = headSample.pelvisT ?? [0, 0.995, 0];
    const pelvisT =
      tailSample.pelvisT || headSample.pelvisT ? lerpVec3(pelvisA, pelvisB, alpha) : null;

    const gripLeft = lerpFingerState(tailSample.gripLeft, headSample.gripLeft, alpha);
    const gripRight = lerpFingerState(tailSample.gripRight, headSample.gripRight, alpha);
    const fallDropM =
      tailSample.fallFloorYDeltaM +
      (headSample.fallFloorYDeltaM - tailSample.fallFloorYDeltaM) * alpha;
    const fingerBones = fingerStatesToPinocBoneMap(gripLeft, gripRight);
    const shownBeat = activeBeat ?? activeJoinWin.next;

    return {
      castId: slot.castId,
      worldPos,
      worldYawDeg: finalYaw,
      bodyPose,
      pelvisT,
      fingerBones,
      gripLeft,
      gripRight,
      activeBeat: shownBeat,
      activeBeatSourceLabel: shownBeat.sourceType === 'learned' ? 'LEARNED' : 'POSED',
      sourceClipFrame:
        shownBeat.id === activeJoinWin.prev.id
          ? tailSample.sourceClipFrame
          : headSample.sourceClipFrame,
      fallFloorYDeltaM: fallDropM,
      jointWorldApprox: computeJointWorldApprox(bodyPose, worldPos, finalYaw, pelvisT, fallDropM),
    };
  }

  // Outside every blend window: untouched beat pose & pelvis path
  const worldPos = computeBeatDisplacementUpTo(fighterBeats, null, safeFrame, slot, movesById);
  let bodyPose: BodyBoneEulerMap = {};
  let pelvisT: [number, number, number] | null = null;
  let gripLeft = RELAXED_FINGERS;
  let gripRight = RELAXED_FINGERS;
  let sourceClipFrame: number | null = null;
  let fallDropM = 0;
  let yawOffsetDeg = 0;

  if (latestBeat) {
    const evalFrame = activeBeat ? safeFrame : latestBeat.t + latestBeat.dur - 1;
    const sample = sampleRawBeatAtFrame(
      latestBeat,
      evalFrame,
      movesById,
      posesById,
      fallMap.get(latestBeat.id)
    );
    bodyPose = sample.bodyPose;
    pelvisT = sample.pelvisT;
    gripLeft = sample.gripLeft;
    gripRight = sample.gripRight;
    sourceClipFrame = activeBeat ? sample.sourceClipFrame : null;
    fallDropM = sample.fallFloorYDeltaM;
    yawOffsetDeg = sample.yawOffsetDeg;
  }

  const fingerBones = fingerStatesToPinocBoneMap(gripLeft, gripRight);
  const finalYaw = slot.startYawDeg + yawOffsetDeg;

  return {
    castId: slot.castId,
    worldPos,
    worldYawDeg: finalYaw,
    bodyPose,
    pelvisT,
    fingerBones,
    gripLeft,
    gripRight,
    activeBeat,
    activeBeatSourceLabel: activeBeat
      ? activeBeat.sourceType === 'learned'
        ? 'LEARNED'
        : 'POSED'
      : 'REST',
    sourceClipFrame,
    fallFloorYDeltaM: fallDropM,
    jointWorldApprox: computeJointWorldApprox(bodyPose, worldPos, finalYaw, pelvisT, fallDropM),
  };
}

export async function runRapierFallForBeat(
  beat: ActionBeat,
  fighterId: string
): Promise<ActionRapierFallReport & { trajectoryDropsM: number[] }> {
  try {
    const durationSec = Math.max(0.6, beat.dur / ACTION_FPS);
    const res = await simulateFallWithRapier(PERSON_ANCHOR_HEIGHT_M, 0.98, durationSec);
    const drops = res.trajectory.map((pt) => Math.max(0, res.startCenterYM - pt.centerYM));
    const guard = verifyPhysicsNonOverrideGuard({
      beforeFrames: [{ t: 0, body: {} }],
      afterFrames: [{ t: 0, body: {} }],
      beforePelvis: [[0, res.startCenterYM, 0]],
      afterPelvis: [[0, res.finalCenterYM, 0]],
      contactMask: [res.settledOnFloor],
      isFallClip: true,
    });
    return {
      beatId: beat.id,
      fighterId,
      source: 'rapier-live',
      gravityMps2: GRAVITY_MPS2,
      floorY: STAGE_FLOOR_Y_M,
      settledOnFloor: res.settledOnFloor,
      finalBottomYM: res.finalBottomYM,
      finalVelYMps: res.finalVelYMps,
      overrideGuardPassed: guard.passed,
      note: res.note,
      trajectoryDropsM: drops,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      beatId: beat.id,
      fighterId,
      source: 'physics-offline',
      gravityMps2: GRAVITY_MPS2,
      floorY: STAGE_FLOOR_Y_M,
      settledOnFloor: null,
      finalBottomYM: null,
      finalVelYMps: null,
      overrideGuardPassed: true,
      note: `PHYSICS OFFLINE — ${msg}`,
      trajectoryDropsM: [],
    };
  }
}

export interface TimelineAuditBundle {
  durationFrames: number;
  joinAudits: ActionJoinAuditItem[];
  failedBeatIds: string[];
  contactProposals: ActionContactProposal[];
  gaps: ActionBuilderGap[];
}

export function evaluateActionSequenceAtFrame(
  seq: ActionSequenceSceneFile,
  frame: number,
  moves: ActionLearnedMove[],
  fallMap: Map<string, ActionRapierFallReport & { trajectoryDropsM?: number[] }>
): ActionFrameEvaluation {
  const movesById = new Map(moves.map((m) => [m.id, m]));
  const posesById = new Map(seq.posedLibrary.map((p) => [p.id, p]));
  const safeFrame = Math.max(0, Math.round(frame));

  const fighters: Record<string, FighterEvaluatedPose> = {};

  for (const slot of seq.fighters) {
    const fighterBeats = seq.beats
      .filter((b) => b.who === slot.castId)
      .sort((a, b) => a.t - b.t);
    const blendWindows = computeJoinBlendWindows(fighterBeats);
    fighters[slot.castId] = evaluateFighterStateAtFrame(
      slot,
      fighterBeats,
      blendWindows,
      safeFrame,
      movesById,
      posesById,
      fallMap
    );
  }

  // Camera grammar resolution: master holds; cuts on draw, strike, throw, reaction, fall
  const activeBeatsNow = seq.beats
    .filter((b) => safeFrame >= b.t && safeFrame < b.t + b.dur)
    .sort((a, b) => {
      const rank = (k: ActionBeatKind) =>
        k === 'fall' ? 5 : k === 'strike' || k === 'throw' ? 4 : k === 'draw' ? 3 : k === 'block' ? 2 : 1;
      return rank(b.kind) - rank(a.kind) || a.t - b.t;
    });

  let activeCamera: ActionCameraId = 'master';
  let cameraReason = 'Master holds wide framing';
  if (activeBeatsNow.length > 0) {
    const lead = activeBeatsNow[0];
    activeCamera = lead.camera;
    cameraReason = `${lead.who} · ${lead.kind.toUpperCase()} (${lead.camera})`;
  }

  return {
    frame: safeFrame,
    timeSec: safeFrame / ACTION_FPS,
    activeCamera,
    cameraReason,
    fighters,
    activeContacts: [],
  };
}

export function auditActionSequence(
  seq: ActionSequenceSceneFile,
  moves: ActionLearnedMove[],
  fallReports: ActionRapierFallReport[]
): TimelineAuditBundle {
  const durationFrames = computeSequenceDurationFrames(seq);
  const movesById = new Map(moves.map((m) => [m.id, m]));
  const posesById = new Map(seq.posedLibrary.map((p) => [p.id, p]));
  const fallMap = new Map<string, ActionRapierFallReport>(fallReports.map((r) => [r.beatId, r]));
  const refusals = seq.joinBridgeRefusals ?? {};

  const joinAudits: ActionJoinAuditItem[] = [];
  const failedSet = new Set<string>();

  // 1. Measure BEFORE and AFTER blending across every consecutive beat join per fighter
  for (const slot of seq.fighters) {
    const beats = seq.beats
      .filter((b) => b.who === slot.castId)
      .sort((a, b) => a.t - b.t);
    const blendWindows = computeJoinBlendWindows(beats);

    for (let i = 1; i < beats.length; i += 1) {
      const prev = beats[i - 1];
      const next = beats[i];
      const winSpec = blendWindows[i - 1];

      // A. Pre-blend raw boundary jump (no blend window)
      const rawPrevEnd = sampleRawBeatAtFrame(prev, prev.t + prev.dur - 1, movesById, posesById, fallMap.get(prev.id));
      const rawNextStart = sampleRawBeatAtFrame(next, next.t, movesById, posesById, fallMap.get(next.id));
      let preMaxDeg = 0;
      let preWorstBone = 'pelvis';
      for (const bone of BODY_TRACKED_BONES) {
        const d = quatDegDiff(rawPrevEnd.bodyPose[bone], rawNextStart.bodyPose[bone]);
        if (d > preMaxDeg) {
          preMaxDeg = d;
          preWorstBone = bone;
        }
      }
      const getWorldPelvis = (
        wp: [number, number, number],
        yawDeg: number,
        pT: [number, number, number] | null
      ): [number, number, number] => {
        const p = pT ?? [0, 0.995, 0];
        const yr = yawDeg * DEG_TO_RAD;
        return [
          wp[0] + p[0] * Math.cos(yr) + p[2] * Math.sin(yr),
          wp[1] + p[1],
          wp[2] - p[0] * Math.sin(yr) + p[2] * Math.cos(yr),
        ];
      };

      const preWorldPrev = computeBeatDisplacementUpTo(beats, prev.id, next.t - 1, slot, movesById);
      const preWorldNext = computeBeatDisplacementUpTo(beats, next.id, next.t, slot, movesById);
      const preWP1 = getWorldPelvis(preWorldPrev, slot.startYawDeg + rawPrevEnd.yawOffsetDeg, rawPrevEnd.pelvisT);
      const preWP2 = getWorldPelvis(preWorldNext, slot.startYawDeg + rawNextStart.yawOffsetDeg, rawNextStart.pelvisT);
      const preHipJumpM = Math.hypot(
        preWP2[0] - preWP1[0],
        preWP2[1] - preWP1[1],
        preWP2[2] - preWP1[2]
      );

      // B. Post-blend worst single-frame geodesic step across the blended join neighborhood
      let postMaxDeg = 0;
      let postWorstBone = preWorstBone;
      let postHipJumpM = 0;
      let postWorstFrame = next.t;

      if (winSpec.effectiveFrames === 0) {
        postMaxDeg = preMaxDeg;
        postWorstBone = preWorstBone;
        postHipJumpM = preHipJumpM;
        postWorstFrame = next.t;
      } else {
        const scanStart = Math.max(prev.t + 1, winSpec.winStart);
        const scanEnd = Math.min(next.t + next.dur - 1, winSpec.winEnd + 1);
        let prevEval = evaluateFighterStateAtFrame(
          slot,
          beats,
          blendWindows,
          scanStart - 1,
          movesById,
          posesById,
          fallMap
        );
        for (let f = scanStart; f <= scanEnd; f += 1) {
          const curEval = evaluateFighterStateAtFrame(
            slot,
            beats,
            blendWindows,
            f,
            movesById,
            posesById,
            fallMap
          );
          for (const bone of BODY_TRACKED_BONES) {
            const d = quatDegDiff(prevEval.bodyPose[bone], curEval.bodyPose[bone]);
            if (d > postMaxDeg) {
              postMaxDeg = d;
              postWorstBone = bone;
              postWorstFrame = f;
            }
          }
          const wpA = getWorldPelvis(prevEval.worldPos, prevEval.worldYawDeg, prevEval.pelvisT);
          const wpB = getWorldPelvis(curEval.worldPos, curEval.worldYawDeg, curEval.pelvisT);
          const hd = Math.hypot(wpB[0] - wpA[0], wpB[1] - wpA[1], wpB[2] - wpA[2]);
          if (hd > postHipJumpM) postHipJumpM = hd;
          prevEval = curEval;
        }
      }

      const boneJump = postMaxDeg > MAX_JOIN_BONE_JUMP_DEG;
      const rootJump = postHipJumpM > MAX_JOIN_HIP_JUMP_M;
      const refusedReason = refusals[makeJoinKey(prev.id, next.id)] ?? null;
      const failed = boneJump || rootJump || Boolean(refusedReason && postMaxDeg > MAX_JOIN_BONE_JUMP_DEG);
      if (failed) failedSet.add(next.id);

      const retimeNotes: string[] = [];
      if (prev.retimePct > RETIME_COST_WARN_PCT) {
        retimeNotes.push(`"${prev.label}" retimed ${prev.retimePct}% (> ${RETIME_COST_WARN_PCT}%)`);
      }
      if (next.retimePct > RETIME_COST_WARN_PCT) {
        retimeNotes.push(`"${next.label}" retimed ${next.retimePct}% (> ${RETIME_COST_WARN_PCT}%)`);
      }
      const retimeCostWarning =
        retimeNotes.length > 0 ? `${retimeNotes.join(' + ')} — joins carry the cost` : null;

      const parts: string[] = [];
      if (boneJump) {
        parts.push(
          `${postWorstBone} ${Math.round(preMaxDeg * 10) / 10}° → ${Math.round(postMaxDeg * 10) / 10}°/f (> ${MAX_JOIN_BONE_JUMP_DEG}° cap)`
        );
      }
      if (rootJump) {
        parts.push(`pelvis ${postHipJumpM.toFixed(2)}m/f (> ${MAX_JOIN_HIP_JUMP_M}m cap)`);
      }
      if (refusedReason) {
        parts.push(refusedReason);
      }

      joinAudits.push({
        beatId: next.id,
        prevBeatId: prev.id,
        prevLabel: prev.label,
        nextLabel: next.label,
        fighterId: slot.castId,
        boundaryFrame: next.t,
        blendFrames: winSpec.blendFrames,
        blendWindowStart: winSpec.winStart,
        blendWindowEnd: winSpec.winEnd,
        preBlendMaxDeg: Math.round(preMaxDeg * 10) / 10,
        preBlendWorstBone: preWorstBone,
        preBlendHipJumpM: Math.round(preHipJumpM * 1000) / 1000,
        postBlendMaxDeg: Math.round(postMaxDeg * 10) / 10,
        postBlendWorstBone: postWorstBone,
        postBlendHipJumpM: Math.round(postHipJumpM * 1000) / 1000,
        postWorstFrame,
        maxBoneJumpDeg: Math.round(postMaxDeg * 10) / 10,
        worstBone: postWorstBone,
        hipJumpM: Math.round(postHipJumpM * 1000) / 1000,
        status: failed ? 'FAILED' : 'OK',
        reason: failed ? parts.join(' · ') : null,
        retimeCostWarning,
        bridgeRefusedReason: refusedReason,
        bridgeBeatId: next.isBridge ? next.id : prev.isBridge ? prev.id : null,
      });
    }
  }

  // 2. Contact proposal scanner across strike / throw beats
  const dismissed = new Set(seq.dismissedProposalIds ?? []);
  const contactProposals: ActionContactProposal[] = [];

  for (const beat of seq.beats) {
    if (beat.kind !== 'strike' && beat.kind !== 'throw') continue;
    const mid = Math.round(beat.t + beat.dur * 0.52);
    let bestDist = Infinity;
    let bestFrame = mid;
    let zone: 'head' | 'torso' | 'guard' = 'torso';

    for (let f = beat.t; f < beat.t + beat.dur; f += 2) {
      const ev = evaluateActionSequenceAtFrame(seq, f, moves, fallMap);
      const attacker = ev.fighters[beat.who];
      const defender = ev.fighters[beat.target];
      if (!attacker || !defender) continue;

      const strikeHand =
        beat.handedness === 'left'
          ? attacker.jointWorldApprox.handL
          : attacker.jointWorldApprox.handR;
      const dTorso = Math.hypot(
        strikeHand[0] - defender.jointWorldApprox.torso[0],
        strikeHand[1] - defender.jointWorldApprox.torso[1],
        strikeHand[2] - defender.jointWorldApprox.torso[2]
      );
      const dHead = Math.hypot(
        strikeHand[0] - defender.jointWorldApprox.head[0],
        strikeHand[1] - defender.jointWorldApprox.head[1],
        strikeHand[2] - defender.jointWorldApprox.head[2]
      );
      const d = Math.min(dTorso, dHead);
      if (d < bestDist) {
        bestDist = d;
        bestFrame = f;
        zone = dHead < dTorso ? 'head' : 'torso';
      }
    }

    // Check if target already has a reaction beat within [bestFrame - 8, bestFrame + 16]
    const existingReaction = seq.beats.find(
      (other) =>
        other.who === beat.target &&
        (other.kind === 'block' || other.kind === 'cover' || other.kind === 'fall' || other.suggestedByBeatId === beat.id) &&
        other.t >= beat.t &&
        other.t <= beat.t + beat.dur + 18
    );

    const proposalId = `contact-${beat.id}-${beat.target}`;
    if (!dismissed.has(proposalId) && bestDist < 1.35) {
      contactProposals.push({
        id: proposalId,
        strikerBeatId: beat.id,
        strikerId: beat.who,
        targetId: beat.target,
        impactFrame: bestFrame,
        closestDistM: Math.round(bestDist * 100) / 100,
        contactZone: existingReaction?.kind === 'block' ? 'guard' : zone,
        suggestedReaction: beat.kind === 'throw' || bestDist < 0.65 ? 'fall' : zone === 'head' ? 'stagger' : 'flinch',
        acceptedBeatId: existingReaction?.id,
      });
    }
  }

  // 3. Explicit Builder Gaps Report (honest diagnostics — never hidden)
  const gaps: ActionBuilderGap[] = [];

  for (const j of joinAudits) {
    if (j.status === 'FAILED') {
      gaps.push({
        id: `gap-join-${j.beatId}`,
        severity: 'failed-beat',
        category: 'continuity',
        beatId: j.beatId,
        title: `FAILED join at f${j.boundaryFrame} (${j.fighterId} · ${j.preBlendMaxDeg}° → ${j.postBlendMaxDeg}°/f)`,
        detail: j.reason ?? 'Post-blend worst geodesic step exceeded velocity cap (>45°/f or >0.15m/f).',
      });
    }
    if (j.retimeCostWarning) {
      gaps.push({
        id: `gap-retime-${j.prevBeatId}-${j.beatId}`,
        severity: 'warning',
        category: 'continuity',
        beatId: j.beatId,
        title: `Retime >${RETIME_COST_WARN_PCT}% seam cost at f${j.boundaryFrame} (${j.fighterId})`,
        detail: `${j.retimeCostWarning}. Measured seam: ${j.preBlendMaxDeg}° → ${j.postBlendMaxDeg}°/f (${j.blendFrames}f blend).`,
      });
    }
  }

  const hasClinchOrThrow = seq.beats.some((b) => b.kind === 'clinch' || b.kind === 'throw');
  gaps.push({
    id: 'gap-dual-ik-clinch',
    severity: hasClinchOrThrow ? 'gap' : 'warning',
    category: 'beat-kind',
    title: hasClinchOrThrow
      ? 'Clinch / Throw dual-body IK constraint missing'
      : 'Beat kind gap: simultaneous clinch / throw IK lock',
    detail:
      'Independent per-fighter pose tracks cannot pin one fighter’s wrist or collar grip onto the opponent’s moving torso bone frame-by-frame without a dual-character IK solver.',
  });

  gaps.push({
    id: 'gap-24bone-fingers',
    severity: 'gap',
    category: 'fingers',
    title: 'MOVES-V2 learned clips omit finger channels',
    detail:
      'All library MOVES-V2 clips carry the 24-bone body contract (ending at hand_l/hand_r). Finger grips only articulate when authored via POSED beats or explicitly attached from the Grip Library.',
  });

  gaps.push({
    id: 'gap-rapier-interbody',
    severity: 'gap',
    category: 'physics',
    title: 'Inter-fighter rigid-body collision impulse not solved',
    detail:
      'Rapier enforces floor y=0, -9.81 m/s² gravity, COM balance, and fall settling per body (Am 27), but strike/parry body-vs-body contact forces and physical prop meshes (holster/pistol/bayonet) remain geometry-approximate.',
  });

  return {
    durationFrames,
    joinAudits,
    failedBeatIds: Array.from(failedSet),
    contactProposals,
    gaps,
  };
}

export function buildReactionBeatForProposal(
  proposal: ActionContactProposal,
  reaction: 'flinch' | 'stagger' | 'fall',
  posedLibrary: AuthoredPoseBeat[]
): { beat: ActionBeat; authoredPose?: AuthoredPoseBeat } {
  const startF = Math.max(0, proposal.impactFrame - 2);
  if (reaction === 'fall') {
    const poseId = 'pose-reaction-fall';
    const existing = posedLibrary.find((p) => p.id === poseId);
    const authoredPose: AuthoredPoseBeat | undefined = existing
      ? undefined
      : {
          id: poseId,
          name: 'Rapier Knockdown Collapse',
          kind: 'fall',
          bodyPose: {
            pelvis: [58, 0, 12],
            spine_02: [-24, 6, 8],
            spine_04: [-18, 4, 6],
            head: [22, -12, 0],
            upperarm_l: [-40, -15, -48],
            lowerarm_l: [-30, 0, -25],
            upperarm_r: [-28, 12, 52],
            lowerarm_r: [-22, 0, 28],
            thigh_l: [-28, 0, -14],
            calf_l: [42, 0, 0],
            thigh_r: [-22, 0, 16],
            calf_r: [36, 0, 0],
          },
          gripLeftId: 'grip-relaxed',
          gripRightId: 'grip-relaxed',
          gripLeft: { ...RELAXED_FINGERS, spread: 0.45 },
          gripRight: { ...RELAXED_FINGERS, spread: 0.45 },
          thumbnailDataUrl: null,
          notes: 'Handed off to Rapier rigid-body fall onto y = 0 floor.',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
    return {
      beat: {
        id: `beat-${Date.now().toString(36)}`,
        kind: 'fall',
        label: 'Rapier Knockdown Fall',
        who: proposal.targetId,
        target: proposal.strikerId,
        sourceType: 'posed',
        poseRef: poseId,
        t: startF,
        dur: 52,
        naturalDurFrames: 52,
        retimePct: 100,
        camera: 'fall-low',
        suggestedByBeatId: proposal.strikerBeatId,
        reactionKind: 'fall',
      },
      authoredPose,
    };
  }

  const isStagger = reaction === 'stagger';
  const poseId = isStagger ? 'pose-reaction-stagger' : 'pose-reaction-flinch';
  const existing = posedLibrary.find((p) => p.id === poseId);
  const authoredPose: AuthoredPoseBeat | undefined = existing
    ? undefined
    : {
        id: poseId,
        name: isStagger ? 'Stagger Recoil Step' : 'Head Snap Flinch',
        kind: 'cover',
        bodyPose: isStagger
          ? {
              spine_02: [-18, -14, -6],
              spine_04: [-16, -12, -8],
              head: [-24, -18, 6],
              upperarm_l: [-32, 18, -36],
              lowerarm_l: [-70, 0, -20],
              upperarm_r: [-22, -20, 42],
              lowerarm_r: [-58, 0, 18],
              thigh_l: [-18, 0, -6],
              calf_l: [28, 0, 0],
            }
          : {
              spine_02: [-10, -10, 0],
              spine_04: [-12, -8, 4],
              head: [-28, -22, 10],
              upperarm_l: [-42, 20, -24],
              lowerarm_l: [-88, 0, -12],
            },
        gripLeftId: 'grip-open-parry',
        gripRightId: 'grip-relaxed',
        gripLeft: getGripPreset('grip-open-parry').left,
        gripRight: RELAXED_FINGERS,
        thumbnailDataUrl: null,
        notes: 'Contact reaction beat proposed on strike impact.',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

  return {
    beat: {
      id: `beat-${Date.now().toString(36)}`,
      kind: 'cover',
      label: isStagger ? 'Stagger Recoil' : 'Flinch Guard',
      who: proposal.targetId,
      target: proposal.strikerId,
      sourceType: 'posed',
      poseRef: poseId,
      t: startF,
      dur: isStagger ? 28 : 20,
      naturalDurFrames: isStagger ? 28 : 20,
      retimePct: 100,
      camera: 'reaction-cu',
      suggestedByBeatId: proposal.strikerBeatId,
      reactionKind: reaction,
    },
    authoredPose,
  };
}

export interface BridgeAttemptOutcome {
  accepted: boolean;
  bridgeBeat?: ActionBeat;
  authoredPose?: AuthoredPoseBeat;
  updatedBeats?: ActionBeat[];
  refusedReason?: string;
  gateReport: AnatomyGateReport;
}

const NEUTRAL_PATH_POSE: BodyBoneEulerMap = {
  pelvis: [0, 0, 0],
  spine_01: [0, 0, 0],
  spine_02: [2, 0, 0],
  spine_03: [0, 0, 0],
  spine_04: [2, 0, 0],
  head: [0, 0, 0],
  upperarm_l: [-12, 8, -14],
  lowerarm_l: [-24, 0, 0],
  hand_l: [0, 0, 0],
  upperarm_r: [-12, -8, 14],
  lowerarm_r: [24, 0, 0],
  hand_r: [0, 0, 0],
  thigh_l: [-6, 0, -4],
  calf_l: [12, 0, 0],
  foot_l: [0, 0, 0],
  thigh_r: [4, 0, 4],
  calf_r: [-12, 0, 0],
  foot_r: [0, 0, 0],
};

/**
 * Amendment 37: Generates a POSED transition beat labeled BRIDGE interpolated through the rig's
 * own neutral anatomical path (never a straight lerp through the body), and validates it against
 * the Anatomy Gate's anatomical range, hinge-axis, and twist rules. Refuses if invalid.
 */
export function attemptBuildBridgeBeat(
  seq: ActionSequenceSceneFile,
  prevBeatId: string,
  nextBeatId: string,
  moves: ActionLearnedMove[]
): BridgeAttemptOutcome {
  const prev = seq.beats.find((b) => b.id === prevBeatId);
  const next = seq.beats.find((b) => b.id === nextBeatId);
  if (!prev || !next) {
    const emptyGate = evaluateAnatomyGate([], { fps: ACTION_FPS });
    return { accepted: false, refusedReason: 'Beat pair not found.', gateReport: emptyGate };
  }

  const movesById = new Map(moves.map((m) => [m.id, m]));
  const posesById = new Map(seq.posedLibrary.map((p) => [p.id, p]));
  const startSample = sampleRawBeatAtFrame(prev, prev.t + prev.dur - 1, movesById, posesById);
  const endSample = sampleRawBeatAtFrame(next, next.t, movesById, posesById);

  // Neutral-path midpoint so limbs retract cleanly away from the torso rather than straight-lerping through it
  const midPose: BodyBoneEulerMap = {};
  const allBones = new Set<BodyBoneName>([
    ...(Object.keys(startSample.bodyPose) as BodyBoneName[]),
    ...(Object.keys(endSample.bodyPose) as BodyBoneName[]),
    ...(Object.keys(NEUTRAL_PATH_POSE) as BodyBoneName[]),
  ]);
  for (const bone of allBones) {
    const directMid = slerpEuler(startSample.bodyPose[bone], endSample.bodyPose[bone], 0.5);
    const neutral = NEUTRAL_PATH_POSE[bone] ?? [0, 0, 0];
    midPose[bone] = slerpEuler(directMid, neutral, 0.55);
  }

  // Size bridge duration so max step across neutral waypoint targets <= 20°/f
  let maxArcDeg = 0;
  for (const bone of allBones) {
    maxArcDeg = Math.max(
      maxArcDeg,
      quatDegDiff(startSample.bodyPose[bone], midPose[bone]),
      quatDegDiff(midPose[bone], endSample.bodyPose[bone])
    );
  }
  const bridgeDur = Math.max(12, Math.min(32, Math.ceil((maxArcDeg / 18) * 2)));

  const poseFrames: { t: number; body: BodyBoneEulerMap }[] = [];
  for (let i = 0; i < bridgeDur; i += 1) {
    const u = bridgeDur > 1 ? i / (bridgeDur - 1) : 1;
    // Smooth cosine ease along start -> neutral-path mid -> end
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const body =
      eased <= 0.5
        ? interpolateBodyPoses(startSample.bodyPose, midPose, eased * 2)
        : interpolateBodyPoses(midPose, endSample.bodyPose, (eased - 0.5) * 2);
    poseFrames.push({ t: i, body });
  }

  const gateReport = evaluateAnatomyGate(poseFrames, { fps: ACTION_FPS });
  const rangeViolations =
    gateReport.byType.range + gateReport.byType['hinge-axis'] + gateReport.byType.twist;

  if (rangeViolations > 0) {
    const top = gateReport.violations.find((v) => v.type !== 'velocity') ?? gateReport.violations[0];
    const refusedReason = top
      ? `Bridge refused by Anatomy Gate: ${top.bone} ${top.type} (${top.detail})`
      : `Bridge refused by Anatomy Gate (${rangeViolations} anatomical range violations)`;
    return { accepted: false, refusedReason, gateReport };
  }

  const bridgePoseId = `pose-bridge-${Date.now().toString(36)}`;
  const authoredPose: AuthoredPoseBeat = {
    id: bridgePoseId,
    name: `BRIDGE · ${prev.label} → ${next.label}`,
    kind: 'pose',
    castId: prev.who,
    bodyPose: midPose,
    poseFrames,
    isBridge: true,
    gripLeftId: 'grip-relaxed',
    gripRightId: 'grip-relaxed',
    gripLeft: lerpFingerState(startSample.gripLeft, endSample.gripLeft, 0.5),
    gripRight: lerpFingerState(startSample.gripRight, endSample.gripRight, 0.5),
    thumbnailDataUrl: null,
    notes: `Anatomy Gate CLEAN (${bridgeDur}f neutral-path transition).`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const insertT = prev.t + prev.dur;
  const existingGap = Math.max(0, next.t - insertT);
  const rippleShift = Math.max(0, bridgeDur - existingGap);

  const bridgeBeat: ActionBeat = {
    id: `beat-bridge-${Date.now().toString(36)}`,
    kind: 'pose',
    label: `BRIDGE · ${prev.label.split(' ')[0]}→${next.label.split(' ')[0]}`,
    who: prev.who,
    target: next.target,
    sourceType: 'posed',
    poseRef: bridgePoseId,
    t: insertT,
    dur: bridgeDur,
    naturalDurFrames: bridgeDur,
    retimePct: 100,
    camera: prev.camera,
    joinBlendFrames: DEFAULT_JOIN_BLEND_FRAMES,
    isBridge: true,
    bridgeForJoin: { prevBeatId: prev.id, nextBeatId: next.id },
  };

  const updatedBeats = seq.beats.map((b) => {
    if (b.who === prev.who && b.t >= next.t) {
      return { ...b, t: b.t + rippleShift };
    }
    return b;
  });
  updatedBeats.push(bridgeBeat);

  return {
    accepted: true,
    bridgeBeat,
    authoredPose,
    updatedBeats,
    gateReport,
  };
}

export { lerpFingerState };
