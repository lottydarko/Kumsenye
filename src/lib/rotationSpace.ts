import * as THREE from 'three';
import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';
import type {
  FlipAuditBoneSummary,
  FlipAuditEvent,
  FlipAuditReport,
} from '../types/danceBrain';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const _qIdent = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'XYZ');

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Converts rest-relative Euler XYZ degrees to a normalized quaternion. */
export function eulerDegToQuat(
  e: readonly [number, number, number] | undefined,
  out: THREE.Quaternion = new THREE.Quaternion()
): THREE.Quaternion {
  if (!e) return out.identity();
  _eulerTmp.set(e[0] * DEG_TO_RAD, e[1] * DEG_TO_RAD, e[2] * DEG_TO_RAD, 'XYZ');
  return out.setFromEuler(_eulerTmp).normalize();
}

/**
 * Converts a quaternion to Euler XYZ degrees with optional hemisphere sign alignment
 * against `prevQ` to avoid ±180°/360° antipodal jumps.
 */
export function quatToEulerDeg(
  q: THREE.Quaternion,
  prevQ?: THREE.Quaternion | null
): [number, number, number] {
  const n = q.clone().normalize();
  if (prevQ && prevQ.dot(n) < 0) {
    n.set(-n.x, -n.y, -n.z, -n.w);
  }
  _eulerTmp.setFromQuaternion(n, 'XYZ');
  return [
    round1(_eulerTmp.x * RAD_TO_DEG),
    round1(_eulerTmp.y * RAD_TO_DEG),
    round1(_eulerTmp.z * RAD_TO_DEG),
  ];
}

/** Shortest geodesic rotation angle between two unit quaternions in degrees [0, 180]. */
export function geodesicAngleDeg(qA: THREE.Quaternion, qB: THREE.Quaternion): number {
  const d = clamp(Math.abs(qA.dot(qB)), 0, 1);
  return 2 * Math.acos(d) * RAD_TO_DEG;
}

/** Shortest geodesic rotation angle between two Euler XYZ degree poses in degrees [0, 180]. */
export function eulerGeodesicAngleDeg(
  a: readonly [number, number, number] | undefined,
  b: readonly [number, number, number] | undefined
): number {
  if (!a && !b) return 0;
  return geodesicAngleDeg(eulerDegToQuat(a), eulerDegToQuat(b));
}

/** Interpolates between two Euler XYZ degree rotations strictly via quaternion SLERP. */
export function slerpEulerDeg(
  a: readonly [number, number, number] | undefined,
  b: readonly [number, number, number] | undefined,
  t: number
): [number, number, number] {
  const qA = eulerDegToQuat(a);
  const qB = eulerDegToQuat(b);
  if (qA.dot(qB) < 0) qB.set(-qB.x, -qB.y, -qB.z, -qB.w);
  const out = new THREE.Quaternion().slerpQuaternions(qA, qB, clamp(t, 0, 1)).normalize();
  return quatToEulerDeg(out, qA);
}

/**
 * Scales a rest-relative rotation strictly in rotation space (angle around its rotation axis),
 * never multiplying raw Euler XYZ components independently.
 */
export function scaleRotationDeg(
  e: readonly [number, number, number] | undefined,
  factor: number,
  maxAngleDeg = 165
): [number, number, number] {
  if (!e) return [0, 0, 0];
  const q = eulerDegToQuat(e);
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const sinHalf = Math.hypot(q.x, q.y, q.z);
  if (sinHalf < 1e-6) return [0, 0, 0];
  const angleRad = 2 * Math.atan2(sinHalf, q.w);
  const targetRad = clamp(angleRad * factor, 0, maxAngleDeg * DEG_TO_RAD);
  const ax = q.x / sinHalf;
  const ay = q.y / sinHalf;
  const az = q.z / sinHalf;
  const scaled = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(ax, ay, az),
    targetRad
  );
  return quatToEulerDeg(scaled);
}

/** Clamps the total geodesic magnitude of a rest-relative rotation strictly in rotation space. */
export function clampRotationAngleDeg(
  e: readonly [number, number, number] | undefined,
  maxAngleDeg: number
): [number, number, number] {
  if (!e) return [0, 0, 0];
  const q = eulerDegToQuat(e);
  const angleDeg = geodesicAngleDeg(_qIdent, q);
  if (angleDeg <= maxAngleDeg || angleDeg < 1e-4) {
    return quatToEulerDeg(q);
  }
  const t = maxAngleDeg / angleDeg;
  const clamped = new THREE.Quaternion().slerpQuaternions(_qIdent, q, t).normalize();
  return quatToEulerDeg(clamped);
}

export interface FlipAuditOptions {
  /** Minimum geodesic jump in and out of frame `i` to flag a single-frame flip (deg). */
  thresholdDeg?: number;
  /** Neighbor distance ratio ceiling (`d(i-1,i+1) < ratio * min(dPrev, dNext)`). */
  neighborRatio?: number;
  /** When true, repairs flagged single-frame flips via quaternion SLERP midpoint. */
  repair?: boolean;
}

/**
 * Rotation-space single-frame flip audit (Amendment 33).
 * Detects true single-frame spikes in quaternion geodesic space (ignoring harmless Euler wraps),
 * optionally repairs them via quaternion SLERP midpoint WITHOUT smoothing normal frames,
 * and returns exact per-bone and total flip counts so flips are never shipped silently.
 */
export function auditAndRepairSingleFrameFlips<
  T extends { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }
>(
  inputFrames: T[],
  opts: FlipAuditOptions = {}
): { frames: T[]; report: FlipAuditReport } {
  const thresholdDeg = opts.thresholdDeg ?? 35;
  const neighborRatio = opts.neighborRatio ?? 0.65;
  const doRepair = opts.repair ?? true;

  const frames: T[] = inputFrames.map((f) => ({
    ...f,
    body: { ...f.body },
  }));
  const n = frames.length;
  if (n < 3) {
    return {
      frames,
      report: {
        checkedFrames: n,
        thresholdDeg,
        totalFlipsFound: 0,
        totalFlipsRepaired: 0,
        eulerWindingArtifacts: 0,
        byBone: [],
        events: [],
        summary: `Flip audit: 0 flips found / 0 repaired across ${n} frame(s).`,
      },
    };
  }

  // Collect all bones present across the clip
  const boneSet = new Set<BodyBoneName>();
  for (const f of frames) {
    for (const k of Object.keys(f.body) as BodyBoneName[]) {
      if (f.body[k]) boneSet.add(k);
    }
  }

  const byBone: FlipAuditBoneSummary[] = [];
  const events: FlipAuditEvent[] = [];
  let totalFlipsFound = 0;
  let totalFlipsRepaired = 0;
  let eulerWindingArtifacts = 0;

  for (const bone of boneSet) {
    const qs: (THREE.Quaternion | null)[] = frames.map((f) => {
      const e = f.body[bone];
      return e ? eulerDegToQuat(e) : null;
    });
    const es: ([number, number, number] | null)[] = frames.map((f) => f.body[bone] ?? null);

    let boneMaxStep = 0;
    let boneWraps = 0;
    for (let i = 1; i < n; i += 1) {
      const qA = qs[i - 1];
      const qB = qs[i];
      const eA = es[i - 1];
      const eB = es[i];
      if (!qA || !qB || !eA || !eB) continue;
      const dq = geodesicAngleDeg(qA, qB);
      if (dq > boneMaxStep) boneMaxStep = dq;
      const de = Math.max(
        Math.abs(eB[0] - eA[0]),
        Math.abs(eB[1] - eA[1]),
        Math.abs(eB[2] - eA[2])
      );
      if (de > 90 && dq < 45) {
        boneWraps += 1;
        eulerWindingArtifacts += 1;
      }
    }

    let boneFound = 0;
    let boneRepaired = 0;
    // Detect from original unmodified quaternions so every real spike is counted once.
    const toRepair: { idx: number; dPrev: number; dNext: number; dNeigh: number }[] = [];
    for (let i = 1; i < n - 1; i += 1) {
      const qPrev = qs[i - 1];
      const qCur = qs[i];
      const qNext = qs[i + 1];
      if (!qPrev || !qCur || !qNext) continue;

      const dPrev = geodesicAngleDeg(qPrev, qCur);
      const dNext = geodesicAngleDeg(qCur, qNext);
      const dNeigh = geodesicAngleDeg(qPrev, qNext);

      if (
        dPrev > thresholdDeg &&
        dNext > thresholdDeg &&
        dNeigh < neighborRatio * Math.min(dPrev, dNext)
      ) {
        boneFound += 1;
        totalFlipsFound += 1;
        toRepair.push({ idx: i, dPrev, dNext, dNeigh });
      }
    }

    if (doRepair) {
      for (const hit of toRepair) {
        const qPrev = qs[hit.idx - 1]!;
        const qNext = qs[hit.idx + 1]!.clone();
        if (qPrev.dot(qNext) < 0) qNext.set(-qNext.x, -qNext.y, -qNext.z, -qNext.w);
        const midQ = new THREE.Quaternion().slerpQuaternions(qPrev, qNext, 0.5).normalize();
        frames[hit.idx].body[bone] = quatToEulerDeg(midQ, qPrev);
        boneRepaired += 1;
        totalFlipsRepaired += 1;
        events.push({
          bone,
          frame: hit.idx,
          dPrevDeg: round1(hit.dPrev),
          dNextDeg: round1(hit.dNext),
          dNeighborDeg: round1(hit.dNeigh),
          repaired: true,
        });
      }
    } else {
      for (const hit of toRepair) {
        events.push({
          bone,
          frame: hit.idx,
          dPrevDeg: round1(hit.dPrev),
          dNextDeg: round1(hit.dNext),
          dNeighborDeg: round1(hit.dNeigh),
          repaired: false,
        });
      }
    }

    byBone.push({
      bone,
      flipsFound: boneFound,
      flipsRepaired: boneRepaired,
      maxStepDeg: round1(boneMaxStep),
      eulerWindingArtifacts: boneWraps,
    });
  }

  byBone.sort((a, b) => b.flipsFound - a.flipsFound || b.maxStepDeg - a.maxStepDeg);

  const summary = doRepair
    ? `Flip audit: ${totalFlipsFound} found / ${totalFlipsRepaired} repaired (${eulerWindingArtifacts} Euler-winding artifact${eulerWindingArtifacts === 1 ? '' : 's'} ignored in rotation space).`
    : `Flip audit: ${totalFlipsFound} found / 0 repaired (read-only; ${eulerWindingArtifacts} Euler-winding artifact${eulerWindingArtifacts === 1 ? '' : 's'}).`;

  return {
    frames,
    report: {
      checkedFrames: n,
      thresholdDeg,
      totalFlipsFound,
      totalFlipsRepaired,
      eulerWindingArtifacts,
      byBone,
      events,
      summary,
    },
  };
}
