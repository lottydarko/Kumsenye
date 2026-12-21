import * as THREE from 'three';
import { BODY_TRACKED_BONES, type BodyBoneEulerMap, type BodyBoneName } from '../types/kumsenye';
import type {
  AnatomyBoneSummary,
  AnatomyGateReport,
  AnatomyViolation,
  AnatomyViolationType,
} from '../types/danceBrain';
import { eulerDegToQuat, geodesicAngleDeg } from './rotationSpace';

const RAD_TO_DEG = 180 / Math.PI;
const _qIdent = new THREE.Quaternion();

export type AnatomicalJointKind = 'hinge' | 'ball' | 'spine' | 'root';

export interface AnatomicalBoneLimit {
  bone: BodyBoneName;
  jointKind: AnatomicalJointKind;
  /** Primary hinge axis in rest-local space (hinges only). */
  hingeAxis?: readonly [number, number, number];
  /** Bone longitudinal twist axis in rest-local space. */
  twistAxis: readonly [number, number, number];
  /** Valid minimum flexion angle in degrees (hinges: 0° = straight, negative = backward bend). */
  minFlexDeg?: number;
  /** Valid maximum flexion angle in degrees (hinges only). */
  maxFlexDeg?: number;
  /** Tolerance before backward bend triggers a range violation (hinges only). */
  backwardToleranceDeg?: number;
  /** Max allowed off-axis / lateral bend in degrees (hinges only). */
  maxOffAxisDeg?: number;
  /** Max allowed geodesic swing / flexion+abduction angle in degrees (ball/spine/root). */
  maxRangeDeg: number;
  /** Max allowed axial twist angle around twistAxis in degrees. */
  maxTwistDeg: number;
  /** Max realistic angular velocity in real captured motion (deg/sec). */
  maxDegPerSec: number;
  /** Plain-language anatomical note. */
  note: string;
}

/**
 * Amendment 34 — Canonical per-bone anatomical limits for the 24-bone contract.
 * Checked strictly in rotation space (quaternion geodesic & swing-twist decomposition),
 * never raw Euler XYZ components.
 *
 * Limits are grounded in human biomechanics & captured-motion speed ceilings:
 *  - Knees (calf_l/r) & Elbows (lowerarm_l/r): 1-axis hinges (no lateral bend, no backward bend).
 *  - Shoulders (upperarm_l/r) & Hips (thigh_l/r): ball joints with flexion/abduction & twist caps.
 *  - Spine (spine_01..05), Neck (neck_01..02), Head: distributed spinal range & twist caps.
 *  - Velocity caps scale linearly to the clip's own fps: maxStepDeg = maxDegPerSec / fps.
 */
export const ANATOMICAL_LIMITS_24: Readonly<Record<BodyBoneName, AnatomicalBoneLimit>> = {
  root: {
    bone: 'root',
    jointKind: 'root',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 180,
    maxTwistDeg: 180,
    maxDegPerSec: 360,
    note: 'Stage root orientation',
  },
  pelvis: {
    bone: 'pelvis',
    jointKind: 'root',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 90,
    maxTwistDeg: 75,
    maxDegPerSec: 360,
    note: 'Pelvis tilt & heading turn',
  },
  spine_01: {
    bone: 'spine_01',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 45,
    maxTwistDeg: 35,
    maxDegPerSec: 300,
    note: 'Lumbar segment flexion/twist (also carries full trunk bend on single-spine imports)',
  },
  spine_02: {
    bone: 'spine_02',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 35,
    maxTwistDeg: 25,
    maxDegPerSec: 260,
    note: 'Lower thoracic segment',
  },
  spine_03: {
    bone: 'spine_03',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 35,
    maxTwistDeg: 25,
    maxDegPerSec: 260,
    note: 'Mid thoracic segment',
  },
  spine_04: {
    bone: 'spine_04',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 30,
    maxTwistDeg: 25,
    maxDegPerSec: 260,
    note: 'Upper thoracic segment',
  },
  spine_05: {
    bone: 'spine_05',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 30,
    maxTwistDeg: 25,
    maxDegPerSec: 260,
    note: 'Thoracic-cervical base',
  },
  neck_01: {
    bone: 'neck_01',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 45,
    maxTwistDeg: 45,
    maxDegPerSec: 360,
    note: 'Lower cervical spine',
  },
  neck_02: {
    bone: 'neck_02',
    jointKind: 'spine',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 45,
    maxTwistDeg: 45,
    maxDegPerSec: 360,
    note: 'Upper cervical spine',
  },
  head: {
    bone: 'head',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 85,
    maxTwistDeg: 80,
    maxDegPerSec: 420,
    note: 'Cranium relative to neck',
  },
  clavicle_l: {
    bone: 'clavicle_l',
    jointKind: 'ball',
    twistAxis: [1, 0, 0],
    maxRangeDeg: 40,
    maxTwistDeg: 25,
    maxDegPerSec: 320,
    note: 'Left shoulder girdle elevation/protraction',
  },
  upperarm_l: {
    bone: 'upperarm_l',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 165,
    maxTwistDeg: 110,
    maxDegPerSec: 720,
    note: 'Left glenohumeral ball joint',
  },
  lowerarm_l: {
    bone: 'lowerarm_l',
    jointKind: 'hinge',
    hingeAxis: [-1, 0, 0],
    twistAxis: [0, 1, 0],
    minFlexDeg: 0,
    maxFlexDeg: 150,
    backwardToleranceDeg: 5,
    maxOffAxisDeg: 12,
    maxRangeDeg: 150,
    maxTwistDeg: 12,
    maxDegPerSec: 650,
    note: 'Left elbow hinge (0..150° flexion, no lateral or backward bend)',
  },
  hand_l: {
    bone: 'hand_l',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 85,
    maxTwistDeg: 45,
    maxDegPerSec: 600,
    note: 'Left wrist joint',
  },
  clavicle_r: {
    bone: 'clavicle_r',
    jointKind: 'ball',
    twistAxis: [-1, 0, 0],
    maxRangeDeg: 40,
    maxTwistDeg: 25,
    maxDegPerSec: 320,
    note: 'Right shoulder girdle elevation/protraction',
  },
  upperarm_r: {
    bone: 'upperarm_r',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 165,
    maxTwistDeg: 110,
    maxDegPerSec: 720,
    note: 'Right glenohumeral ball joint',
  },
  lowerarm_r: {
    bone: 'lowerarm_r',
    jointKind: 'hinge',
    hingeAxis: [1, 0, 0],
    twistAxis: [0, 1, 0],
    minFlexDeg: 0,
    maxFlexDeg: 150,
    backwardToleranceDeg: 5,
    maxOffAxisDeg: 12,
    maxRangeDeg: 150,
    maxTwistDeg: 12,
    maxDegPerSec: 650,
    note: 'Right elbow hinge (0..150° flexion, no lateral or backward bend)',
  },
  hand_r: {
    bone: 'hand_r',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 85,
    maxTwistDeg: 45,
    maxDegPerSec: 600,
    note: 'Right wrist joint',
  },
  thigh_l: {
    bone: 'thigh_l',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 125,
    maxTwistDeg: 50,
    maxDegPerSec: 540,
    note: 'Left hip ball joint',
  },
  calf_l: {
    bone: 'calf_l',
    jointKind: 'hinge',
    hingeAxis: [1, 0, 0],
    twistAxis: [0, 1, 0],
    minFlexDeg: 0,
    maxFlexDeg: 145,
    backwardToleranceDeg: 5,
    maxOffAxisDeg: 10,
    maxRangeDeg: 145,
    maxTwistDeg: 10,
    maxDegPerSec: 600,
    note: 'Left knee hinge (0..145° flexion, no lateral or backward bend)',
  },
  foot_l: {
    bone: 'foot_l',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 55,
    maxTwistDeg: 30,
    maxDegPerSec: 480,
    note: 'Left ankle joint',
  },
  thigh_r: {
    bone: 'thigh_r',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 125,
    maxTwistDeg: 50,
    maxDegPerSec: 540,
    note: 'Right hip ball joint',
  },
  calf_r: {
    bone: 'calf_r',
    jointKind: 'hinge',
    hingeAxis: [-1, 0, 0],
    twistAxis: [0, 1, 0],
    minFlexDeg: 0,
    maxFlexDeg: 145,
    backwardToleranceDeg: 5,
    maxOffAxisDeg: 10,
    maxRangeDeg: 145,
    maxTwistDeg: 10,
    maxDegPerSec: 600,
    note: 'Right knee hinge (0..145° flexion, no lateral or backward bend)',
  },
  foot_r: {
    bone: 'foot_r',
    jointKind: 'ball',
    twistAxis: [0, 1, 0],
    maxRangeDeg: 55,
    maxTwistDeg: 30,
    maxDegPerSec: 480,
    note: 'Right ankle joint',
  },
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Exact quaternion swing-twist decomposition around a unit axis `u`:
 *   q = swing * twist
 * Returns the twist quaternion, swing quaternion, and signed twist angle in degrees (-180, 180].
 */
function decomposeSwingTwist(
  q: THREE.Quaternion,
  axisTuple: readonly [number, number, number]
): { swing: THREE.Quaternion; twist: THREE.Quaternion; twistAngleDeg: number } {
  const u = new THREE.Vector3(axisTuple[0], axisTuple[1], axisTuple[2]).normalize();
  // Ensure shortest-arc hemisphere so signed angles never wrap ambiguously
  const qn = q.clone().normalize();
  if (qn.w < 0) qn.set(-qn.x, -qn.y, -qn.z, -qn.w);

  const vDotU = qn.x * u.x + qn.y * u.y + qn.z * u.z;
  const twist = new THREE.Quaternion(u.x * vDotU, u.y * vDotU, u.z * vDotU, qn.w);
  const tLen = twist.length();
  if (tLen < 1e-8) {
    twist.identity();
  } else {
    twist.set(twist.x / tLen, twist.y / tLen, twist.z / tLen, twist.w / tLen);
  }
  const swing = qn.clone().multiply(twist.clone().invert()).normalize();
  const sinHalf = twist.x * u.x + twist.y * u.y + twist.z * u.z;
  const twistAngleDeg = 2 * Math.atan2(sinHalf, twist.w) * RAD_TO_DEG;
  return { swing, twist, twistAngleDeg };
}

export interface AnatomyGateOptions {
  /** Frame rate of the clip (used to convert maxDegPerSec into per-frame velocity caps). */
  fps?: number;
  /** Optional cap on stored per-violation entries to avoid massive arrays on corrupted clips. */
  maxViolationRecords?: number;
}

/**
 * Amendment 34 — Read-only, rotation-space Anatomy Gate.
 * Flags and counts every violation per bone and type ('range' | 'hinge-axis' | 'twist' | 'velocity').
 * NEVER modifies, repairs, or clamps any frame.
 */
export function evaluateAnatomyGate(
  frames: readonly { t?: number; body?: BodyBoneEulerMap }[],
  opts: AnatomyGateOptions = {}
): AnatomyGateReport {
  const fps = opts.fps && opts.fps > 0 ? opts.fps : 24;
  const maxViolationRecords = opts.maxViolationRecords ?? 2000;

  const byType: Record<AnatomyViolationType, number> = {
    range: 0,
    'hinge-axis': 0,
    twist: 0,
    velocity: 0,
  };
  const violations: AnatomyViolation[] = [];
  const flaggedFrameSet = new Set<number>();

  const boneMap = new Map<
    BodyBoneName,
    {
      summary: AnatomyBoneSummary;
      flagged: Set<number>;
      prevQ: THREE.Quaternion | null;
      prevIdx: number;
    }
  >();

  for (const bone of BODY_TRACKED_BONES) {
    const lim = ANATOMICAL_LIMITS_24[bone];
    boneMap.set(bone, {
      summary: {
        bone,
        jointKind: lim.jointKind,
        total: 0,
        range: 0,
        hingeAxis: 0,
        twist: 0,
        velocity: 0,
        maxMeasuredDeg: 0,
        maxVelocityDegPerSec: 0,
        flaggedFrames: [],
      },
      flagged: new Set<number>(),
      prevQ: null,
      prevIdx: -1,
    });
  }

  const record = (
    bone: BodyBoneName,
    frame: number,
    type: AnatomyViolationType,
    measuredDeg: number,
    limitDeg: number,
    detail: string
  ) => {
    const rec = boneMap.get(bone)!;
    rec.summary.total += 1;
    if (type === 'range') rec.summary.range += 1;
    else if (type === 'hinge-axis') rec.summary.hingeAxis += 1;
    else if (type === 'twist') rec.summary.twist += 1;
    else rec.summary.velocity += 1;

    byType[type] += 1;
    rec.flagged.add(frame);
    flaggedFrameSet.add(frame);

    if (violations.length < maxViolationRecords) {
      violations.push({
        bone,
        frame,
        type,
        measuredDeg: round1(measuredDeg),
        limitDeg: round1(limitDeg),
        detail,
      });
    }
  };

  for (let i = 0; i < frames.length; i += 1) {
    const frameBody = frames[i]?.body;
    if (!frameBody) continue;

    for (const bone of BODY_TRACKED_BONES) {
      const euler = frameBody[bone];
      if (!euler) continue;
      // Skip exact zero rest poses so uncarried bones never distort stats
      const q = eulerDegToQuat(euler);
      const rec = boneMap.get(bone)!;
      const lim = ANATOMICAL_LIMITS_24[bone];

      const totalAngleDeg = geodesicAngleDeg(_qIdent, q);
      if (totalAngleDeg > rec.summary.maxMeasuredDeg) {
        rec.summary.maxMeasuredDeg = round1(totalAngleDeg);
      }

      if (lim.jointKind === 'hinge' && lim.hingeAxis) {
        // Decompose around canonical hinge axis first: q = residual * hinge
        const hingeSplit = decomposeSwingTwist(q, lim.hingeAxis);
        const flexDeg = hingeSplit.twistAngleDeg;
        const minFlex = (lim.minFlexDeg ?? 0) - (lim.backwardToleranceDeg ?? 5);
        const maxFlex = lim.maxFlexDeg ?? lim.maxRangeDeg;

        // 1. Hinge range (hyperextension / backward bend or over-flexion)
        if (flexDeg < minFlex) {
          record(
            bone,
            i,
            'range',
            flexDeg,
            lim.minFlexDeg ?? 0,
            `backward bend ${round1(flexDeg)}° < ${lim.minFlexDeg ?? 0}°`
          );
        } else if (flexDeg > maxFlex) {
          record(
            bone,
            i,
            'range',
            flexDeg,
            maxFlex,
            `over-flexion ${round1(flexDeg)}° > ${maxFlex}°`
          );
        }

        // Decompose off-hinge residual into axial twist vs lateral/off-axis swing
        const residSplit = decomposeSwingTwist(hingeSplit.swing, lim.twistAxis);
        const twistAbsDeg = Math.abs(residSplit.twistAngleDeg);
        const offAxisDeg = geodesicAngleDeg(_qIdent, residSplit.swing);

        // 2. Off-axis / lateral bend violation
        const maxOff = lim.maxOffAxisDeg ?? 12;
        if (offAxisDeg > maxOff) {
          record(
            bone,
            i,
            'hinge-axis',
            offAxisDeg,
            maxOff,
            `off-axis bend ${round1(offAxisDeg)}° > ${maxOff}°`
          );
        }

        // 3. Axial twist violation on hinge
        if (twistAbsDeg > lim.maxTwistDeg) {
          record(
            bone,
            i,
            'twist',
            twistAbsDeg,
            lim.maxTwistDeg,
            `hinge twist ${round1(twistAbsDeg)}° > ${lim.maxTwistDeg}°`
          );
        }
      } else {
        // Ball / spine / root joints: swing-twist around longitudinal axis
        const split = decomposeSwingTwist(q, lim.twistAxis);
        const swingDeg = geodesicAngleDeg(_qIdent, split.swing);
        const twistAbsDeg = Math.abs(split.twistAngleDeg);

        if (swingDeg > lim.maxRangeDeg) {
          record(
            bone,
            i,
            'range',
            swingDeg,
            lim.maxRangeDeg,
            `swing ${round1(swingDeg)}° > ${lim.maxRangeDeg}°`
          );
        }
        if (twistAbsDeg > lim.maxTwistDeg) {
          record(
            bone,
            i,
            'twist',
            twistAbsDeg,
            lim.maxTwistDeg,
            `twist ${round1(twistAbsDeg)}° > ${lim.maxTwistDeg}°`
          );
        }
      }

      // 4. Geodesic angular velocity limit scaled to clip fps
      if (rec.prevQ !== null && rec.prevIdx >= 0) {
        const dtFrames = Math.max(1, i - rec.prevIdx);
        const stepDeg = geodesicAngleDeg(rec.prevQ, q);
        const velDegPerSec = (stepDeg / dtFrames) * fps;
        if (velDegPerSec > rec.summary.maxVelocityDegPerSec) {
          rec.summary.maxVelocityDegPerSec = round1(velDegPerSec);
        }
        const maxStepDeg = (lim.maxDegPerSec / fps) * dtFrames;
        if (stepDeg > maxStepDeg) {
          record(
            bone,
            i,
            'velocity',
            velDegPerSec,
            lim.maxDegPerSec,
            `${round1(stepDeg)}° step (${round1(velDegPerSec)}°/s > ${lim.maxDegPerSec}°/s @ ${fps} fps)`
          );
        }
      }

      rec.prevQ = q;
      rec.prevIdx = i;
    }
  }

  const byBone: AnatomyBoneSummary[] = [];
  for (const [, rec] of boneMap) {
    rec.summary.flaggedFrames = Array.from(rec.flagged).sort((a, b) => a - b);
    byBone.push(rec.summary);
  }
  byBone.sort((a, b) => b.total - a.total || a.bone.localeCompare(b.bone));

  const flaggedFrames = Array.from(flaggedFrameSet).sort((a, b) => a - b);
  const totalViolations =
    byType.range + byType['hinge-axis'] + byType.twist + byType.velocity;
  const status: AnatomyGateReport['status'] =
    totalViolations === 0 ? 'CLEAN' : 'ANATOMY FAIL';

  const summary =
    status === 'CLEAN'
      ? `CLEAN (${frames.length}f @ ${fps} fps)`
      : `ANATOMY FAIL — ${totalViolations} violation${totalViolations === 1 ? '' : 's'} across ${flaggedFrames.length}/${frames.length}f (range ${byType.range}, hinge-axis ${byType['hinge-axis']}, twist ${byType.twist}, velocity ${byType.velocity})`;

  return {
    status,
    fps,
    checkedFrames: frames.length,
    flaggedFrameCount: flaggedFrames.length,
    flaggedFrames,
    totalViolations,
    byType,
    byBone,
    violations,
    summary,
    readOnly: true,
    evaluatedAt: Date.now(),
  };
}

/** Compact single-line formatter for the Brain strip and Viewer. */
export function formatAnatomyGateLine(report: AnatomyGateReport | null | undefined): string {
  if (!report) return 'UNCHECKED';
  if (report.status === 'CLEAN') return 'CLEAN';
  return `ANATOMY FAIL — ${report.totalViolations} (range ${report.byType.range} · hinge ${report.byType['hinge-axis']} · twist ${report.byType.twist} · vel ${report.byType.velocity})`;
}
