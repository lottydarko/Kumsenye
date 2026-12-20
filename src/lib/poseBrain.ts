import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import { BODY_TRACKED_BONES } from '../types/kumsenye';
import type {
  AuditReport,
  BehaviorCategoryId,
  KumsenyeMocapRigFile,
  PoseBrainInterpretation,
  PoseSegmentEntry,
} from '../types/danceBrain';

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * Section 6.3 — Predictor as prior (MARKED).
 * Measured result: blind interpolation still wins wherever a future clean frame exists,
 * so this predictor is used ONLY for clip-tail gaps (no future clean frame) and lookahead.
 */
export function predictTailFramesPrior(
  cleanHistory: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[],
  count: number
): { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] {
  const n = cleanHistory.length;
  if (n === 0 || count <= 0) return [];
  const last = cleanHistory[n - 1];
  const prev = n >= 2 ? cleanHistory[n - 2] : last;

  const out: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[] = [];
  for (let step = 1; step <= count; step += 1) {
    // Damped constant-velocity prior so tail predictions never explode
    const damp = Math.pow(0.78, step);
    const body: BodyBoneEulerMap = {};
    for (const b of BODY_TRACKED_BONES) {
      const a = prev.body[b];
      const c = last.body[b];
      if (!c) continue;
      if (!a) {
        body[b] = [...c];
        continue;
      }
      body[b] = [
        round1(c[0] + (c[0] - a[0]) * damp),
        round1(c[1] + (c[1] - a[1]) * damp),
        round1(c[2] + (c[2] - a[2]) * damp),
      ];
    }

    let __pelvisT: [number, number, number] | undefined;
    if (last.__pelvisT && prev.__pelvisT) {
      __pelvisT = [
        round4(last.__pelvisT[0] + (last.__pelvisT[0] - prev.__pelvisT[0]) * damp),
        round4(last.__pelvisT[1] + (last.__pelvisT[1] - prev.__pelvisT[1]) * damp),
        round4(last.__pelvisT[2] + (last.__pelvisT[2] - prev.__pelvisT[2]) * damp),
      ];
    } else if (last.__pelvisT) {
      __pelvisT = [...last.__pelvisT];
    }

    out.push({ t: last.t + step, body, ...(__pelvisT ? { __pelvisT } : {}) });
  }
  return out;
}

function classifyPosePrototype(
  frame: { body: BodyBoneEulerMap },
  prevFrame: { body: BodyBoneEulerMap } | null
): { prototype: string; energy: number } {
  const b = frame.body;
  const armL = Math.abs(b.upperarm_l?.[0] ?? 0) + Math.abs(b.upperarm_l?.[2] ?? 0);
  const armR = Math.abs(b.upperarm_r?.[0] ?? 0) + Math.abs(b.upperarm_r?.[2] ?? 0);
  const kneeL = Math.abs(b.calf_l?.[0] ?? 0);
  const kneeR = Math.abs(b.calf_r?.[0] ?? 0);
  const spineLean = Math.abs(b.spine_05?.[0] ?? 0);

  let vel = 0;
  if (prevFrame) {
    const bones: BodyBoneName[] = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'spine_05'];
    for (const k of bones) {
      const a = prevFrame.body[k];
      const c = b[k];
      if (!a || !c) continue;
      vel += Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]) + Math.abs(c[2] - a[2]);
    }
  }
  const energy = round3(vel / 40);

  if (spineLean > 32) return { prototype: 'hinged-bend', energy };
  if (kneeL > 55 && kneeR > 55) return { prototype: 'crouch-load', energy };
  if (armL > 95 && armR > 95) return { prototype: 'overhead-reach', energy };
  if (Math.abs(armL - armR) > 55) return { prototype: 'asymmetric-arm-drive', energy };
  if (kneeL > 30 || kneeR > 30) return { prototype: 'step-stride', energy };
  if (energy > 1.2) return { prototype: 'transition-burst', energy };
  return { prototype: 'neutral-stance', energy };
}

/**
 * Section 6.1 & 6.2 — Pose Brain Interpretation & Recognition.
 * Runs strictly over an AUDIT-PASSED rig (never over a raw track).
 * A recognition with zero fired evidence features returns null and is never displayed.
 */
export function interpretAuditPassedRig(
  rig: KumsenyeMocapRigFile,
  audit: AuditReport,
  predictedTailFrames: number[] = [],
  turnSegments?: PoseBrainInterpretation['turnSegments']
): PoseBrainInterpretation {
  const n = rig.frames.length;
  const segments: PoseSegmentEntry[] = [];
  const prototypeSet = new Set<string>();

  let curProto = '';
  let segStart = 0;
  let energySum = 0;
  let segCount = 0;

  let maxArmElev = 0;
  let maxKneeBend = 0;
  let maxSpineLean = 0;
  let energyTotal = 0;
  let armAsymSum = 0;
  let validCount = 0;

  for (let i = 0; i < n; i += 1) {
    // Skip unrecoverable frames during interpretation
    if (audit.frameStatuses[i] === 'unrecoverable') continue;
    const prev = i > 0 ? rig.frames[i - 1] : null;
    const { prototype, energy } = classifyPosePrototype(rig.frames[i], prev);
    prototypeSet.add(prototype);

    const b = rig.frames[i].body;
    const armL = Math.abs(b.upperarm_l?.[0] ?? 0) + Math.abs(b.upperarm_l?.[2] ?? 0);
    const armR = Math.abs(b.upperarm_r?.[0] ?? 0) + Math.abs(b.upperarm_r?.[2] ?? 0);
    const knee = Math.max(Math.abs(b.calf_l?.[0] ?? 0), Math.abs(b.calf_r?.[0] ?? 0));
    const lean = Math.abs(b.spine_05?.[0] ?? 0);
    if (Math.max(armL, armR) > maxArmElev) maxArmElev = Math.max(armL, armR);
    if (knee > maxKneeBend) maxKneeBend = knee;
    if (lean > maxSpineLean) maxSpineLean = lean;
    armAsymSum += Math.abs(armL - armR);
    energyTotal += energy;
    validCount += 1;

    if (!curProto) {
      curProto = prototype;
      segStart = i;
      energySum = energy;
      segCount = 1;
    } else if (prototype !== curProto) {
      segments.push({
        prototype: curProto,
        startFrame: segStart,
        endFrame: i - 1,
        meanEnergy: round3(energySum / Math.max(1, segCount)),
      });
      curProto = prototype;
      segStart = i;
      energySum = energy;
      segCount = 1;
    } else {
      energySum += energy;
      segCount += 1;
    }
  }
  if (curProto && segCount > 0) {
    segments.push({
      prototype: curProto,
      startFrame: segStart,
      endFrame: n - 1,
      meanEnergy: round3(energySum / segCount),
    });
  }

  const meanEnergy = validCount > 0 ? energyTotal / validCount : 0;
  const meanArmAsym = validCount > 0 ? armAsymSum / validCount : 0;
  const travel = rig.source.pelvisTravelMeters ?? 0;

  // Map fired descriptor evidence onto the existing 7 behavior categories
  const evidence: string[] = [];
  let category: BehaviorCategoryId = rig.source.category ?? 'dance';
  let subLabel = 'general movement';
  let confidence = 0;

  if (maxSpineLean > 35 && travel > 0.25) {
    category = 'falls';
    subLabel = 'drop / deep hinge';
    evidence.push(`spine lean ${maxSpineLean.toFixed(0)}°`, `pelvis travel ${travel.toFixed(2)}m`);
    confidence = 0.72;
  } else if (travel >= 0.45 && maxKneeBend >= 35 && meanEnergy < 2.2) {
    category = 'locomotion';
    subLabel = 'stride / travel';
    evidence.push(`pelvis travel ${travel.toFixed(2)}m`, `knee bend ${maxKneeBend.toFixed(0)}°`);
    confidence = 0.78;
  } else if (maxArmElev >= 110 && meanEnergy >= 1.1) {
    category = 'dance';
    subLabel = 'expressive arm groove';
    evidence.push(`arm elevation ${maxArmElev.toFixed(0)}°`, `mean energy ${meanEnergy.toFixed(2)}`);
    confidence = 0.8;
  } else if (meanArmAsym >= 48 && travel < 0.3) {
    category = 'gestures';
    subLabel = 'one-sided gesture';
    evidence.push(`arm asymmetry ${meanArmAsym.toFixed(0)}°`, `low travel ${travel.toFixed(2)}m`);
    confidence = 0.74;
  } else if (meanEnergy >= 2.0 && maxKneeBend >= 45) {
    category = 'sport';
    subLabel = 'athletic burst';
    evidence.push(`high energy ${meanEnergy.toFixed(2)}`, `knee load ${maxKneeBend.toFixed(0)}°`);
    confidence = 0.7;
  } else if (maxArmElev >= 70 && meanArmAsym >= 30) {
    category = 'action';
    subLabel = 'reach / guard';
    evidence.push(`arm reach ${maxArmElev.toFixed(0)}°`, `asymmetry ${meanArmAsym.toFixed(0)}°`);
    confidence = 0.66;
  } else if (prototypeSet.size >= 2 && validCount > 0) {
    category = rig.source.category ?? 'dance';
    subLabel = 'mixed stance';
    evidence.push(`${prototypeSet.size} prototypes`, `${segments.length} state runs`);
    confidence = 0.54;
  }

  // Hard rule Section 6.2: a recognition with no evidence does not display.
  return {
    source: 'audit-passed-rig',
    prototypes: [...prototypeSet],
    segments,
    turnSegments,
    recognition:
      evidence.length > 0
        ? {
            category,
            subLabel,
            confidence: round3(Math.min(0.95, confidence)),
            evidence,
          }
        : null,
    predictedTailFrames,
    computedAt: Date.now(),
  };
}
