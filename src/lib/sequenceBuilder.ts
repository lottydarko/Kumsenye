import * as THREE from 'three';
import { BODY_TRACKED_BONES, type BodyBoneEulerMap, type BodyBoneName } from '../types/kumsenye';
import type {
  ActionSequenceEntry,
  KumsenyeMocapRigFile,
  SavedDanceEntry,
  SequenceJoinIssue,
} from '../types/danceBrain';
import { buildDefaultGains, collectPresentBones } from './danceCompare';

export const MAX_JOIN_BONE_JUMP_DEG = 45;
export const MAX_JOIN_HIP_JUMP_M = 0.15;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const _eA = new THREE.Euler(0, 0, 0, 'XYZ');
const _eB = new THREE.Euler(0, 0, 0, 'XYZ');
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function eulerToQuat(deg: [number, number, number] | undefined, out: THREE.Quaternion, e: THREE.Euler): THREE.Quaternion {
  if (!deg) return out.identity();
  e.set(deg[0] * DEG_TO_RAD, deg[1] * DEG_TO_RAD, deg[2] * DEG_TO_RAD, 'XYZ');
  return out.setFromEuler(e);
}

function quatDegDiff(a: [number, number, number] | undefined, b: [number, number, number] | undefined): number {
  if (!a && !b) return 0;
  eulerToQuat(a, _qA, _eA);
  eulerToQuat(b, _qB, _eB);
  const dot = Math.min(1, Math.abs(_qA.dot(_qB)));
  return 2 * Math.acos(dot) * RAD_TO_DEG;
}

function slerpEuler(
  a: [number, number, number] | undefined,
  b: [number, number, number] | undefined,
  t: number
): [number, number, number] {
  eulerToQuat(a, _qA, _eA);
  eulerToQuat(b, _qB, _eB);
  if (_qA.dot(_qB) < 0) _qB.set(-_qB.x, -_qB.y, -_qB.z, -_qB.w);
  _qA.slerp(_qB, t).normalize();
  _eA.setFromQuaternion(_qA, 'XYZ');
  return [round1(_eA.x * RAD_TO_DEG), round1(_eA.y * RAD_TO_DEG), round1(_eA.z * RAD_TO_DEG)];
}

/**
 * Assembles an ordered chain of behavior clips into ONE continuous Action Sequence:
 * - Crossfades bone rotations via quaternion slerp across `crossfadeFrames` at every join
 * - Chains pelvis path continuously (each next clip's __pelvisT starts where the last one's hips ended)
 * - Checks every join for bone pops (> 45°/frame) or hip jumps (> 0.15 m/frame) and flags issues honestly.
 */
export function buildActionSequence(
  name: string,
  clips: SavedDanceEntry[],
  crossfadeFrames = 8
): ActionSequenceEntry {
  const safeName = name.trim() || clips.map((c) => c.name.split(' ')[0]).join(' → ') || 'Sequence';
  const fade = Math.max(0, Math.min(24, Math.round(crossfadeFrames)));

  type OutFrame = { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] };
  const frames: OutFrame[] = [];
  const joins: SequenceJoinIssue[] = [];

  // Running pelvis offset in meters relative to clip 0's frame-0 anchor
  let lastPelvisPos: [number, number, number] | null = null;
  let totalTravel = 0;

  for (let cIdx = 0; cIdx < clips.length; cIdx += 1) {
    const clip = clips[cIdx];
    const srcFrames = clip.rig.frames;
    if (srcFrames.length === 0) continue;

    // Anchor this clip's starting __pelvisT to the previous clip's ending pelvis position (no teleporting!)
    const firstSrcP = srcFrames[0].__pelvisT;
    let pOffset: [number, number, number] = [0, 0, 0];
    if (firstSrcP && lastPelvisPos) {
      pOffset = [
        lastPelvisPos[0] - firstSrcP[0],
        lastPelvisPos[1] - firstSrcP[1],
        lastPelvisPos[2] - firstSrcP[2],
      ];
    }

    const mapped: OutFrame[] = srcFrames.map((f) => {
      const pT: [number, number, number] | undefined = f.__pelvisT
        ? [
            round4(f.__pelvisT[0] + pOffset[0]),
            round4(f.__pelvisT[1] + pOffset[1]),
            round4(f.__pelvisT[2] + pOffset[2]),
          ]
        : lastPelvisPos
          ? [...lastPelvisPos]
          : undefined;
      return {
        t: 0,
        body: { ...f.body },
        ...(pT ? { __pelvisT: pT } : {}),
      };
    });

    if (frames.length === 0) {
      frames.push(...mapped);
    } else {
      const overlap = Math.min(fade, Math.floor(frames.length / 2), Math.floor(mapped.length / 2));
      const joinStartIdx = frames.length - overlap;
      const fromClip = clips[cIdx - 1];
      const fromHasTailGap = Boolean(
        fromClip.audit?.unrecoverableGaps.some((g) => g.endFrame >= fromClip.rig.frames.length - Math.max(1, fade))
      );
      const toHasHeadGap = Boolean(
        clip.audit?.unrecoverableGaps.some((g) => g.startFrame <= Math.max(1, fade))
      );
      const fromTailTurn = fromClip.facing?.turns.find(
        (tr) => tr.endFrame >= fromClip.rig.frames.length - Math.max(1, fade)
      );
      const toHeadTurn = clip.facing?.turns.find((tr) => tr.startFrame <= Math.max(1, fade));
      const isTurnBoundary = Boolean(fromTailTurn || toHeadTurn);
      const isCutPoint = fromHasTailGap || toHasHeadGap || isTurnBoundary;
      const effectiveOverlap = isCutPoint ? 0 : overlap;
      const effectiveJoinStart = frames.length - effectiveOverlap;

      // Smooth quaternion slerp crossfade across the overlap window (never blend across unrecoverable gaps)
      for (let k = 0; k < effectiveOverlap; k += 1) {
        const t = (k + 1) / (effectiveOverlap + 1);
        const targetFrame = frames[effectiveJoinStart + k];
        const nextFrame = mapped[k];
        const keys = new Set<BodyBoneName>([
          ...(Object.keys(targetFrame.body) as BodyBoneName[]),
          ...(Object.keys(nextFrame.body) as BodyBoneName[]),
        ]);
        const blended: BodyBoneEulerMap = {};
        for (const b of keys) {
          blended[b] = slerpEuler(targetFrame.body[b], nextFrame.body[b], t);
        }
        targetFrame.body = blended;
        if (targetFrame.__pelvisT && nextFrame.__pelvisT) {
          targetFrame.__pelvisT = [
            round4(targetFrame.__pelvisT[0] * (1 - t) + nextFrame.__pelvisT[0] * t),
            round4(targetFrame.__pelvisT[1] * (1 - t) + nextFrame.__pelvisT[1] * t),
            round4(targetFrame.__pelvisT[2] * (1 - t) + nextFrame.__pelvisT[2] * t),
          ];
        }
      }

      // Push remainder of next clip
      const tail = mapped.slice(effectiveOverlap);
      frames.push(...tail);

      // Audit join stability across the join region (max single-frame bone pop & hip jump)
      const checkStart = Math.max(1, effectiveJoinStart);
      const checkEnd = Math.min(frames.length - 1, effectiveJoinStart + Math.max(1, effectiveOverlap) + 1);
      let maxBoneJump = 0;
      let maxHipJump = 0;
      let worstFrameIdx = checkStart;

      for (let fi = checkStart; fi <= checkEnd; fi += 1) {
        const prevF = frames[fi - 1];
        const curF = frames[fi];
        let fMaxDeg = 0;
        for (const b of BODY_TRACKED_BONES) {
          const d = quatDegDiff(prevF.body[b], curF.body[b]);
          if (d > fMaxDeg) fMaxDeg = d;
        }
        if (fMaxDeg > maxBoneJump) {
          maxBoneJump = fMaxDeg;
          worstFrameIdx = fi;
        }
        if (prevF.__pelvisT && curF.__pelvisT) {
          const hd = Math.hypot(
            curF.__pelvisT[0] - prevF.__pelvisT[0],
            curF.__pelvisT[1] - prevF.__pelvisT[1],
            curF.__pelvisT[2] - prevF.__pelvisT[2]
          );
          if (hd > maxHipJump) maxHipJump = hd;
        }
      }

      const bonePop = !isCutPoint && maxBoneJump > MAX_JOIN_BONE_JUMP_DEG;
      const hipPop = !isCutPoint && maxHipJump > MAX_JOIN_HIP_JUMP_M;
      const flagged = bonePop || hipPop;
      const parts: string[] = [];
      if (fromHasTailGap || toHasHeadGap) parts.push('hard cut point (unrecoverable audit gap — no blend)');
      if (isTurnBoundary) {
        const refTurn = fromTailTurn ?? toHeadTurn;
        parts.push(
          `turn boundary cut at ${refTurn?.direction ?? 'turn'} midpoint f${refTurn?.midpointFrame ?? 0} (no blend across turn)`
        );
      }
      if (bonePop) parts.push(`bone pop ${maxBoneJump.toFixed(0)}°/f (> ${MAX_JOIN_BONE_JUMP_DEG}°)`);
      if (hipPop) parts.push(`hip jump ${maxHipJump.toFixed(2)} m (> ${MAX_JOIN_HIP_JUMP_M} m)`);

      joins.push({
        joinIndex: joins.length + 1,
        frameIndex: worstFrameIdx,
        fromName: fromClip.name,
        toName: clip.name,
        maxBoneJumpDeg: round1(maxBoneJump),
        hipJumpMeters: round3(maxHipJump),
        flagged,
        isCutPoint,
        reason: parts.length > 0 ? `Join ${joins.length + 1}: ${parts.join(', ')}` : null,
      });
    }

    const tailP = frames[frames.length - 1]?.__pelvisT;
    if (tailP) lastPelvisPos = [...tailP];
  }

  // Re-index frames sequentially and compute total continuous pelvis travel
  for (let i = 0; i < frames.length; i += 1) {
    frames[i].t = i;
    if (i > 0 && frames[i - 1].__pelvisT && frames[i].__pelvisT) {
      const a = frames[i - 1].__pelvisT!;
      const b = frames[i].__pelvisT!;
      totalTravel += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
  }

  const bones = collectPresentBones(frames);
  const flaggedJoins = joins.filter((j) => j.flagged);
  const anyFull = clips.some((c) => c.framing === 'full');
  const rig: KumsenyeMocapRigFile = {
    app: 'kumsenye-mocap',
    version: 1,
    fps: 24,
    name: safeName,
    source: {
      identifier: `sequence-${Date.now().toString(36)}`,
      title: `Sequence (${clips.map((c) => c.name).join(' → ')})`,
      archiveUrl: 'local-sequence',
      segmentStartSec: 0,
      segmentLengthSec: round3(frames.length / 24),
      framing: anyFull ? 'full' : 'waist-up',
      detectionPct: 100,
      leadPerformerMode: false,
      pelvisTravelMeters: round3(totalTravel),
      pelvisPathBroken: anyFull && totalTravel < 0.1,
    },
    bones,
    gains: buildDefaultGains(bones),
    frames,
  };

  return {
    id: `seq-${Date.now().toString(36)}`,
    name: safeName,
    clipIds: clips.map((c) => c.id),
    clipNames: clips.map((c) => c.name),
    crossfadeFrames: fade,
    totalFrames: frames.length,
    pelvisTravelMeters: round3(totalTravel),
    joins,
    flagged: flaggedJoins.length > 0,
    flagReason:
      flaggedJoins.length > 0
        ? `Flagged (not shipped): ${flaggedJoins.map((j) => j.reason).join(' · ')}`
        : null,
    rig,
    bestScore: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
