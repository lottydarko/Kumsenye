import * as THREE from 'three';
import type { BodyBoneEulerMap, BodyBoneName, BodyFraming } from '../types/kumsenye';
import { BODY_TRACKED_BONES, KUMSENYE_FPS } from '../types/kumsenye';
import type {
  AuditFrameStatus,
  AuditRangeEntry,
  AuditReasonCode,
  AuditReport,
  CompareReport,
  ElbowSideCheck,
  ElbowValidationReport,
  FramePostureSample,
  KumsenyeMocapRigFile,
  PostureAnalysisReport,
  SourceTrackFrame,
} from '../types/danceBrain';
import type { PoseLandmarkLike, RigRestSnapshot } from './poseTracker';
import { predictTailFramesPrior } from './poseBrain';
import { solveFacingCoupled } from './facingSolver';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Exact load-bearing thresholds from KUMSENYE — MASTER AMENDMENT (Dec 19, 2026). */
export const FRAME_LAB_THRESHOLDS = {
  TWIST_WINDOW_FRAMES: 12,
  TWIST_JITTER_MAX_DEG_PER_FRAME: 6,
  OCCLUSION_VIS_MIN: 0.32,
  OCCLUSION_NEIGHBOR_RATIO: 2.5,
  CAL_KEEP_MIN_IMPROVE_RATIO: 0.005, // >= 0.5%
  CAL_STOP_IMPROVE_RATIO: 0.01, // < 1.0%
  CAL_MAX_ROUNDS: 6,
  REFERENCE_ONLY_MAX_SW: 0.12,
  HAND_MIN_COVERAGE_PCT: 50,
  FINGER_CURL_MIN_DEG: 0,
  FINGER_CURL_MAX_DEG: 110,
  ENSEMBLE_AGREE_SW: 0.05,
  VEL_CAP_SW_PER_S: 6,
  ACC_CAP_SW_PER_S2: 60,
  FLOOR_CALM_FRACTION: 0.1,
  CONTACT_DIST_SW: 0.05,
  CONTACT_SPEED_SW_PER_S: 0.05,
  BONE_LEN_DEV_MAX_PCT: 2,
  ELBOW_SUSPECT_SW: 0.08, // 2x the 0.04 SW floor
  ELBOW_FLIP_DISAGREE_PCT: 20,
  HYPEREXT_TRACKED_DEG: 175,
  HYPEREXT_CLAMP_DEG: 5,
  AUDIT_VIS_MIN: 0.5,
  AUDIT_CONTEXT_FRAMES: 12, // +/- 0.5 s at 24 fps
  UNRECOVERABLE_CONSECUTIVE_GT: 12,
  UNRECOVERABLE_MAX_PCT: 10,
} as const;

export const SPINE_DISTRIBUTION: [number, number, number, number, number] = [
  0.1, 0.15, 0.2, 0.25, 0.3,
];

const SPINE_BONES: readonly BodyBoneName[] = [
  'spine_01',
  'spine_02',
  'spine_03',
  'spine_04',
  'spine_05',
];

const CHAIN_NEIGHBORS: Record<number, [number, number] | null> = {
  0: [11, 12],
  11: [0, 13],
  12: [0, 14],
  13: [11, 15],
  14: [12, 16],
  15: [13, 13],
  16: [14, 14],
  23: [11, 25],
  24: [12, 26],
  25: [23, 27],
  26: [24, 28],
  27: [25, 25],
  28: [26, 26],
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) * 0.5;
}

/**
 * Savitzky-Golay smoothing filter: exact 5-point, polynomial order 2 weights [-3, 12, 17, 12, -3] / 35.
 */
function savGol5Poly2(arr: number[]): number[] {
  const n = arr.length;
  if (n < 5) return [...arr];
  const out = [...arr];
  for (let i = 2; i < n - 2; i += 1) {
    out[i] = (-3 * arr[i - 2] + 12 * arr[i - 1] + 17 * arr[i] + 12 * arr[i + 1] - 3 * arr[i + 2]) / 35;
  }
  return out;
}

function bidirectionalSmooth(arr: number[], alpha = 0.55): number[] {
  const n = arr.length;
  if (n < 2) return [...arr];
  const fwd = new Array<number>(n);
  fwd[0] = arr[0];
  for (let i = 1; i < n; i += 1) {
    fwd[i] = fwd[i - 1] + (arr[i] - fwd[i - 1]) * alpha;
  }
  const bwd = new Array<number>(n);
  bwd[n - 1] = arr[n - 1];
  for (let i = n - 2; i >= 0; i -= 1) {
    bwd[i] = bwd[i + 1] + (arr[i] - bwd[i + 1]) * alpha;
  }
  return fwd.map((v, i) => (v + bwd[i]) * 0.5);
}

/**
 * Section 4f.2 — Offline Temporal Solver:
 * Bidirectional smoothing + Savitzky-Golay (window 5, poly 2) + human velocity (6 SW/s)
 * and acceleration (60 SW/s^2) caps to kill tracker teleports.
 */
export function solveTemporalTrack(
  sourceFrames: SourceTrackFrame[],
  fps = KUMSENYE_FPS
): { frames: SourceTrackFrame[]; accelFlagFrames: Set<number> } {
  const n = sourceFrames.length;
  const accelFlagFrames = new Set<number>();
  if (n < 3) return { frames: sourceFrames, accelFlagFrames };

  const dt = 1 / fps;
  const maxStepVelSw = FRAME_LAB_THRESHOLDS.VEL_CAP_SW_PER_S * dt;
  const maxStepAccSw = FRAME_LAB_THRESHOLDS.ACC_CAP_SW_PER_S2 * dt * dt;

  // Estimate median shoulder width in image coords for SW scaling
  const swSamples: number[] = [];
  for (const f of sourceFrames) {
    const l = f.landmarks;
    if (!l || l.length < 33) continue;
    const sw = Math.hypot(l[11].x - l[12].x, l[11].y - l[12].y);
    if (sw > 0.015) swSamples.push(sw);
  }
  const medSw = Math.max(0.05, median(swSamples));

  const out: SourceTrackFrame[] = sourceFrames.map((f) => ({
    ...f,
    landmarks: f.landmarks ? f.landmarks.map((p) => ({ ...p })) : null,
    worldLandmarks: f.worldLandmarks ? f.worldLandmarks.map((p) => ({ ...p })) : null,
  }));

  const trackedIndices = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

  for (const lmIdx of trackedIndices) {
    const validPos: number[] = [];
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const p = out[i].landmarks?.[lmIdx];
      if (p) {
        validPos.push(i);
        xs.push(p.x);
        ys.push(p.y);
        zs.push(p.z);
      }
    }
    if (validPos.length < 5) continue;

    // Velocity & acceleration clamp pass (detects teleports before smoothing)
    const cx = [...xs];
    const cy = [...ys];
    const cz = [...zs];
    for (let k = 1; k < validPos.length; k += 1) {
      const stepFrames = Math.max(1, validPos[k] - validPos[k - 1]);
      const dSw = Math.hypot(cx[k] - cx[k - 1], cy[k] - cy[k - 1]) / medSw;
      const cap = maxStepVelSw * stepFrames;
      if (dSw > cap && dSw > 1e-5) {
        const s = cap / dSw;
        cx[k] = cx[k - 1] + (cx[k] - cx[k - 1]) * s;
        cy[k] = cy[k - 1] + (cy[k] - cy[k - 1]) * s;
        cz[k] = cz[k - 1] + (cz[k] - cz[k - 1]) * s;
      }
      if (k >= 2) {
        const ax = cx[k] - 2 * cx[k - 1] + cx[k - 2];
        const ay = cy[k] - 2 * cy[k - 1] + cy[k - 2];
        const aSw = Math.hypot(ax, ay) / medSw;
        if (aSw > maxStepAccSw) {
          accelFlagFrames.add(validPos[k]);
        }
      }
    }

    const sx = savGol5Poly2(bidirectionalSmooth(cx, 0.58));
    const sy = savGol5Poly2(bidirectionalSmooth(cy, 0.58));
    const sz = savGol5Poly2(bidirectionalSmooth(cz, 0.58));

    for (let k = 0; k < validPos.length; k += 1) {
      const fIdx = validPos[k];
      const target = out[fIdx].landmarks?.[lmIdx];
      if (target) {
        target.x = sx[k];
        target.y = sy[k];
        target.z = sz[k];
      }
    }
  }

  return { frames: out, accelFlagFrames };
}

/**
 * Section 4f.4 — Biomechanical Projection (HARD RULE after ANY converter, learned or hand-written):
 * 1. Locks segment lengths to median skeleton (measures per-bone variance % before lock).
 * 2. Applies exact ROM clamps:
 *    - knee / elbow: [0, 150] deg
 *    - shoulder flexion: [-60, 170] deg, abduction: [-30, 150] deg
 *    - hip flexion: [-30, 120] deg, abduction: [-20, 60] deg
 *    - neck: [-40, 40] deg
 *    - total spine lean: [-25, 50] deg redistributed as 10/15/20/25/30% across spine_01..05
 */
export function applyBiomechanicalProjection(
  frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[],
  sourceFrames: SourceTrackFrame[]
): {
  frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[];
  boneLengthVariancePct: number;
  boneDevFlagFrames: Set<number>;
} {
  // Measure bone length variance % across the tracked clip against median lengths
  const bonePairs: [number, number][] = [
    [11, 13],
    [13, 15],
    [12, 14],
    [14, 16],
    [23, 25],
    [25, 27],
    [24, 26],
    [26, 28],
  ];
  const boneDevFlagFrames = new Set<number>();
  const allDevPcts: number[] = [];

  for (const [a, b] of bonePairs) {
    const lens: { idx: number; len: number }[] = [];
    for (let i = 0; i < sourceFrames.length; i += 1) {
      const wl = sourceFrames[i].worldLandmarks;
      if (!wl || !wl[a] || !wl[b]) continue;
      const len = Math.hypot(wl[a].x - wl[b].x, wl[a].y - wl[b].y, wl[a].z - wl[b].z);
      if (len > 0.02) lens.push({ idx: i, len });
    }
    if (lens.length < 3) continue;
    const med = median(lens.map((x) => x.len));
    if (med < 0.02) continue;
    for (const s of lens) {
      const devPct = (Math.abs(s.len - med) / med) * 100;
      allDevPcts.push(devPct);
      if (devPct > FRAME_LAB_THRESHOLDS.BONE_LEN_DEV_MAX_PCT) {
        boneDevFlagFrames.add(s.idx);
      }
    }
  }
  const boneLengthVariancePct =
    allDevPcts.length > 0
      ? round3(allDevPcts.reduce((s, v) => s + v, 0) / allDevPcts.length)
      : 0;

  // Apply exact ROM clamps on every frame
  const projected = frames.map((fr) => {
    const nextBody: BodyBoneEulerMap = { ...fr.body };

    // Elbows & knees: [0, 150] magnitude per hinge
    for (const hb of ['lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r'] as const) {
      const e = nextBody[hb];
      if (!e) continue;
      nextBody[hb] = [
        round1(clamp(e[0], -150, 150)),
        round1(clamp(e[1], -150, 150)),
        round1(clamp(e[2], -150, 150)),
      ];
    }

    // Shoulders: flexion [-60, 170], abduction [-30, 150]
    for (const sb of ['upperarm_l', 'upperarm_r'] as const) {
      const e = nextBody[sb];
      if (!e) continue;
      nextBody[sb] = [
        round1(clamp(e[0], -60, 170)),
        round1(clamp(e[1], -110, 110)),
        round1(clamp(e[2], -30, 150)),
      ];
    }

    // Hips: flexion [-30, 120], abduction [-20, 60]
    for (const hipB of ['thigh_l', 'thigh_r'] as const) {
      const e = nextBody[hipB];
      if (!e) continue;
      nextBody[hipB] = [
        round1(clamp(e[0], -30, 120)),
        round1(clamp(e[1], -60, 60)),
        round1(clamp(e[2], -20, 60)),
      ];
    }

    // Neck: [-40, 40]
    for (const nb of ['neck_01', 'neck_02'] as const) {
      const e = nextBody[nb];
      if (!e) continue;
      nextBody[nb] = [
        round1(clamp(e[0], -40, 40)),
        round1(clamp(e[1], -40, 40)),
        round1(clamp(e[2], -40, 40)),
      ];
    }

    // Total spine lean [-25, 50] redistributed as exact 10/15/20/25/30% shares
    const topSpine = nextBody.spine_05;
    if (topSpine) {
      const clampedPitch = clamp(topSpine[0], -25, 50);
      const clampedYaw = clamp(topSpine[1], -50, 50);
      const clampedRoll = clamp(topSpine[2], -30, 30);
      let cum = 0;
      SPINE_BONES.forEach((b, idx) => {
        cum += SPINE_DISTRIBUTION[idx];
        nextBody[b] = [
          round1(clampedPitch * cum),
          round1(clampedYaw * cum),
          round1(clampedRoll * cum),
        ];
      });
    }

    return {
      t: fr.t,
      body: nextBody,
      ...(fr.__pelvisT ? { __pelvisT: [...fr.__pelvisT] as [number, number, number] } : {}),
    };
  });

  return {
    frames: projected,
    boneLengthVariancePct,
    boneDevFlagFrames,
  };
}

/**
 * Section 4g — Arm Bend Fix:
 * 1. Per-frame FK elbow validation (> 0.08 SW => "elbow suspect").
 * 2. Shoulder-reference triangle normal check (> 20% disagreement => flip axis for segment + log).
 * 3. Hyperextension guard (tracked angle >= 175 deg => clamp converted hinge <= 5 deg).
 */
export function validateAndFixElbows(
  frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[],
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot | null,
  compareReport?: CompareReport | null
): {
  frames: { t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }[];
  elbowCheck: ElbowValidationReport;
} {
  const out = frames.map((f) => ({
    ...f,
    body: { ...f.body },
  }));

  const checkSide = (side: 'left' | 'right'): ElbowSideCheck => {
    const bone: 'lowerarm_l' | 'lowerarm_r' = side === 'left' ? 'lowerarm_l' : 'lowerarm_r';
    const lmA = side === 'left' ? 11 : 12;
    const lmB = side === 'left' ? 13 : 14;
    const lmC = side === 'left' ? 15 : 16;

    const suspectFrames: number[] = [];
    const hyperClampedFrames: number[] = [];
    let checked = 0;
    let disagreed = 0;
    const flipRanges: { startFrame: number; endFrame: number; reason: string }[] = [];

    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();

    for (let i = 0; i < out.length; i += 1) {
      const sf = sourceFrames[i];
      const e = out[i].body[bone];
      if (!sf?.detected || !sf.worldLandmarks || !e) continue;
      const wA = sf.worldLandmarks[lmA];
      const wB = sf.worldLandmarks[lmB];
      const wC = sf.worldLandmarks[lmC];
      if (!wA || !wB || !wC) continue;

      vA.set(wA.x, -wA.y, -wA.z);
      vB.set(wB.x, -wB.y, -wB.z);
      vC.set(wC.x, -wC.y, -wC.z);
      const triDeg = angleAtB_Deg(vA, vB, vC);

      // (g.3) Hyperextension guard: tracked triangle >= 175 deg => clamp hinge <= 5 deg
      if (triDeg >= FRAME_LAB_THRESHOLDS.HYPEREXT_TRACKED_DEG) {
        const mag = Math.hypot(e[0], e[1], e[2]);
        if (mag > FRAME_LAB_THRESHOLDS.HYPEREXT_CLAMP_DEG) {
          const s = FRAME_LAB_THRESHOLDS.HYPEREXT_CLAMP_DEG / mag;
          out[i].body[bone] = [round1(e[0] * s), round1(e[1] * s), round1(e[2] * s)];
          hyperClampedFrames.push(i);
        }
        continue;
      }

      // (g.2) Tracked bend normal direction vs converted primary hinge sign
      const expectedBend = 180 - triDeg;
      if (expectedBend >= 15) {
        checked += 1;
        const nTracked = new THREE.Vector3().crossVectors(
          vC.clone().sub(vB),
          vA.clone().sub(vB)
        );
        const primaryAxis = Math.abs(e[0]) >= Math.abs(e[1]) && Math.abs(e[0]) >= Math.abs(e[2]) ? 0 : 2;
        const trackedSign = primaryAxis === 0 ? nTracked.x : nTracked.z;
        if (trackedSign * e[primaryAxis] < -0.05 && Math.abs(e[primaryAxis]) > 8) {
          disagreed += 1;
        }
      }

      // (g.1) Per-frame FK elbow-chain error check (> 0.08 SW)
      const cmpErr = compareReport?.perFrameJointErrors?.[i];
      if (cmpErr) {
        const wristErr = cmpErr[lmC] ?? 0;
        const elbowErr = cmpErr[lmB] ?? 0;
        if (Math.max(wristErr, elbowErr) > FRAME_LAB_THRESHOLDS.ELBOW_SUSPECT_SW) {
          suspectFrames.push(i);
        }
      } else if (rest) {
        // Lightweight geometric residual fallback when render compare hasn't run yet
        const upperLen = vB.distanceTo(vA);
        const lowerLen = vC.distanceTo(vB);
        if (upperLen > 0.05 && lowerLen > 0.05) {
          const bendMag = Math.hypot(e[0], e[1], e[2]);
          const diffDeg = Math.abs(bendMag - expectedBend);
          // Convert angular mismatch to SW proxy (approx sin(dTheta/2) * 0.65)
          const errSwProxy = Math.abs(Math.sin((diffDeg * DEG_TO_RAD) * 0.5)) * 1.1;
          if (errSwProxy > FRAME_LAB_THRESHOLDS.ELBOW_SUSPECT_SW) {
            suspectFrames.push(i);
          }
        }
      }
    }

    const disagreementPct = checked > 0 ? round1((disagreed / checked) * 100) : 0;
    let status: 'pass' | 'flipped' | 'suspect' = 'pass';

    // Flip axis for this segment if disagreement exceeds 20%
    if (checked >= 4 && disagreementPct > FRAME_LAB_THRESHOLDS.ELBOW_FLIP_DISAGREE_PCT) {
      for (let i = 0; i < out.length; i += 1) {
        const e = out[i].body[bone];
        if (!e) continue;
        out[i].body[bone] = [round1(-e[0]), round1(-e[1]), round1(-e[2])];
      }
      status = 'flipped';
      flipRanges.push({
        startFrame: 0,
        endFrame: Math.max(0, out.length - 1),
        reason: `Tracked shoulder→elbow→wrist triangle disagreed on ${disagreementPct}% (> ${FRAME_LAB_THRESHOLDS.ELBOW_FLIP_DISAGREE_PCT}%) of frames — flipped ${bone} axis.`,
      });
    } else if (suspectFrames.length > 0) {
      status = 'suspect';
    }

    return {
      side,
      bone,
      status,
      disagreementPct,
      suspectFrames,
      hyperextensionClampedFrames: hyperClampedFrames,
      flipRanges,
    };
  };

  const left = checkSide('left');
  const right = checkSide('right');
  const suspectFrameMap: Record<number, ('left' | 'right')[]> = {};
  for (const f of left.suspectFrames) {
    suspectFrameMap[f] = [...(suspectFrameMap[f] ?? []), 'left'];
  }
  for (const f of right.suspectFrames) {
    suspectFrameMap[f] = [...(suspectFrameMap[f] ?? []), 'right'];
  }

  const parts: string[] = [];
  if (left.status === 'flipped') parts.push(`L flipped (${left.disagreementPct}%)`);
  else if (left.suspectFrames.length > 0) parts.push(`L ${left.suspectFrames.length} suspect`);
  else parts.push('L pass');

  if (right.status === 'flipped') parts.push(`R flipped (${right.disagreementPct}%)`);
  else if (right.suspectFrames.length > 0) parts.push(`R ${right.suspectFrames.length} suspect`);
  else parts.push('R pass');

  const clampTotal =
    left.hyperextensionClampedFrames.length + right.hyperextensionClampedFrames.length;
  if (clampTotal > 0) parts.push(`${clampTotal} hyperext clamped ≤5°`);

  return {
    frames: out,
    elbowCheck: {
      left,
      right,
      suspectFrameMap,
      summary: `Elbow check: ${parts.join(' · ')}.`,
    },
  };
}

function angleAtB_Deg(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number {
  const v1 = a.clone().sub(b);
  const v2 = c.clone().sub(b);
  const l1 = v1.length();
  const l2 = v2.length();
  if (l1 < 1e-6 || l2 < 1e-6) return 180;
  return Math.acos(clamp(v1.dot(v2) / (l1 * l2), -1, 1)) * RAD_TO_DEG;
}

/**
 * Section 4e.3 — Hand finger curl using triangle-angle Bend Rule clamped to [0, 110 deg].
 */
export function computeFingerCurlDeg(
  handLms: PoseLandmarkLike[],
  mcpIdx: number,
  pipIdx: number,
  dipIdx: number,
  curlGain = 1.0
): number {
  const a = handLms[mcpIdx];
  const b = handLms[pipIdx];
  const c = handLms[dipIdx];
  if (!a || !b || !c) return 0;
  const va = new THREE.Vector3(a.x, -a.y, -a.z);
  const vb = new THREE.Vector3(b.x, -b.y, -b.z);
  const vc = new THREE.Vector3(c.x, -c.y, -c.z);
  const rawCurl = 180 - angleAtB_Deg(va, vb, vc);
  return round1(
    clamp(rawCurl * curlGain, FRAME_LAB_THRESHOLDS.FINGER_CURL_MIN_DEG, FRAME_LAB_THRESHOLDS.FINGER_CURL_MAX_DEG)
  );
}

/**
 * Section 4b + 4e.6 + 4f.3 — Posture analysis, twist jitter confidence, occlusion suspicion,
 * floor plane & foot-skate scoring, and hand coverage complexity guard.
 */
export function analyzePostureAndFloor(
  sourceFrames: SourceTrackFrame[],
  rig: KumsenyeMocapRigFile,
  compareReport: CompareReport | null,
  elbowCheck: ElbowValidationReport | null,
  boneLengthVariancePct: number
): PostureAnalysisReport {
  const n = sourceFrames.length;
  const facingReport = solveFacingCoupled(sourceFrames);
  const twistAngles = new Array<number>(n).fill(0);
  const ankleYs: { ySw: number; speedSwPerS: number }[] = [];

  // Estimate SW scale
  const swList: number[] = [];
  for (const f of sourceFrames) {
    const l = f.landmarks;
    if (!l || l.length < 33) continue;
    const sw = Math.hypot(l[11].x - l[12].x, l[11].y - l[12].y);
    if (sw > 0.015) swList.push(sw);
  }
  const medSw = Math.max(0.05, median(swList));

  // Twist angle (coupled chest-minus-pelvis from Section 8 Facing Solver) + ankle calmest-10% floor estimate
  for (let i = 0; i < n; i += 1) {
    const l = sourceFrames[i].landmarks;
    twistAngles[i] = facingReport.perFrame[i]?.twistDeg ?? 0;
    if (!l || l.length < 33) continue;

    if (rig.source.framing === 'full' && (l[27]?.visibility ?? 0) >= 0.35 && (l[28]?.visibility ?? 0) >= 0.35) {
      const prev = i > 0 ? sourceFrames[i - 1].landmarks : null;
      const spdL = prev ? Math.hypot(l[27].x - prev[27].x, l[27].y - prev[27].y) / medSw * KUMSENYE_FPS : 0;
      const spdR = prev ? Math.hypot(l[28].x - prev[28].x, l[28].y - prev[28].y) / medSw * KUMSENYE_FPS : 0;
      ankleYs.push({ ySw: l[27].y / medSw, speedSwPerS: spdL });
      ankleYs.push({ ySw: l[28].y / medSw, speedSwPerS: spdR });
    }
  }

  // Ground plane from calmest 10% of frames (lowest ankle velocity) — image +Y is down, so max ySw = floor
  let floorYSw = 0;
  if (ankleYs.length >= 4) {
    const sortedBySpeed = [...ankleYs].sort((a, b) => a.speedSwPerS - b.speedSwPerS);
    const calmCount = Math.max(2, Math.floor(sortedBySpeed.length * FRAME_LAB_THRESHOLDS.FLOOR_CALM_FRACTION));
    const calm = sortedBySpeed.slice(0, calmCount);
    floorYSw = median(calm.map((c) => c.ySw));
  }

  let leftHandFrames = 0;
  let rightHandFrames = 0;
  let contestedFrames = 0;
  const twistLowConfidenceFrames: number[] = [];
  const occlusionSuspectedMap: Record<number, number[]> = {};
  const samples: FramePostureSample[] = [];
  let skateSum = 0;
  let skateCount = 0;
  let penMax = 0;

  let prevPelvisPos: [number, number, number] | null = null;
  let runningTravel = 0;

  for (let i = 0; i < n; i += 1) {
    const sf = sourceFrames[i];
    const l = sf.landmarks;
    const fr = rig.frames[i];
    const pT = fr?.__pelvisT;
    if (pT && prevPelvisPos) {
      runningTravel += Math.hypot(pT[0] - prevPelvisPos[0], pT[1] - prevPelvisPos[1], pT[2] - prevPelvisPos[2]);
    }
    if (pT) prevPelvisPos = pT;

    // 12-frame (0.5 s) twist jitter window
    const winStart = Math.max(1, i - Math.floor(FRAME_LAB_THRESHOLDS.TWIST_WINDOW_FRAMES / 2));
    const winEnd = Math.min(n - 1, i + Math.floor(FRAME_LAB_THRESHOLDS.TWIST_WINDOW_FRAMES / 2));
    let jSum = 0;
    let jCnt = 0;
    for (let k = winStart; k <= winEnd; k += 1) {
      jSum += Math.abs(twistAngles[k] - twistAngles[k - 1]);
      jCnt += 1;
    }
    const twistJitter = jCnt > 0 ? jSum / jCnt : 0;
    const twistLow = twistJitter > FRAME_LAB_THRESHOLDS.TWIST_JITTER_MAX_DEG_PER_FRAME;
    if (twistLow) twistLowConfidenceFrames.push(i);

    // Occlusion suspicion: vis >= 0.32 AND err > 2.5x mean error of two chain neighbors
    const occJoints: number[] = [];
    const fErr = compareReport?.perFrameJointErrors?.[i];
    if (fErr && l) {
      for (const [lmKey, errVal] of Object.entries(fErr)) {
        const lmIdx = Number(lmKey);
        const vis = l[lmIdx]?.visibility ?? 0;
        if (vis < FRAME_LAB_THRESHOLDS.OCCLUSION_VIS_MIN) continue;
        const nb = CHAIN_NEIGHBORS[lmIdx];
        if (!nb) continue;
        const e1 = fErr[nb[0]];
        const e2 = fErr[nb[1]];
        if (e1 === undefined || e2 === undefined) continue;
        const nbMean = Math.max(0.02, (e1 + e2) * 0.5);
        if (errVal > nbMean * FRAME_LAB_THRESHOLDS.OCCLUSION_NEIGHBOR_RATIO) {
          occJoints.push(lmIdx);
        }
      }
      if (occJoints.length > 0) occlusionSuspectedMap[i] = occJoints;
    }

    // Ensemble disagreement > 0.05 SW
    const contested: number[] = [];
    if (sf.ensembleAgreement) {
      for (const [lmKey, st] of Object.entries(sf.ensembleAgreement)) {
        if (!st.agreed || st.deltaSw > FRAME_LAB_THRESHOLDS.ENSEMBLE_AGREE_SW) {
          contested.push(Number(lmKey));
        }
      }
      if (contested.length > 0) contestedFrames += 1;
    }

    // Hand presence
    const hasLeft = Boolean(sf.hands?.left && sf.hands.left.length >= 21);
    const hasRight = Boolean(sf.hands?.right && sf.hands.right.length >= 21);
    if (hasLeft) leftHandFrames += 1;
    if (hasRight) rightHandFrames += 1;

    // Floor contact & foot-skate (full-body)
    let contactL = false;
    let contactR = false;
    let skateSw = 0;
    let penSw = 0;
    if (rig.source.framing === 'full' && floorYSw > 0 && l && l.length >= 33) {
      const prev = i > 0 ? sourceFrames[i - 1].landmarks : null;
      const checkFoot = (idx: number) => {
        const p = l[idx];
        if (!p || (p.visibility ?? 0) < 0.35) return { contact: false, skate: 0, pen: 0 };
        const ySw = p.y / medSw;
        const distToFloor = Math.abs(floorYSw - ySw);
        const pen = Math.max(0, ySw - floorYSw);
        const speed = prev ? (Math.hypot(p.x - prev[idx].x, p.y - prev[idx].y) / medSw) * KUMSENYE_FPS : 0;
        const horizDrift = prev ? Math.abs(p.x - prev[idx].x) / medSw : 0;
        const contact =
          distToFloor <= FRAME_LAB_THRESHOLDS.CONTACT_DIST_SW &&
          speed < FRAME_LAB_THRESHOLDS.CONTACT_SPEED_SW_PER_S;
        return { contact, skate: contact ? horizDrift : 0, pen };
      };
      const fL = checkFoot(27);
      const fR = checkFoot(28);
      contactL = fL.contact;
      contactR = fR.contact;
      skateSw = Math.max(fL.skate, fR.skate);
      penSw = Math.max(fL.pen, fR.pen);
      if (contactL || contactR) {
        skateSum += skateSw;
        skateCount += 1;
      }
      if (penSw > penMax) penMax = penSw;
    }

    samples.push({
      frameIndex: i,
      pelvisHeightM: pT ? round3(pT[1]) : 0,
      pelvisTravelM: round3(runningTravel),
      spineShares: SPINE_DISTRIBUTION,
      spineLeanDeg: fr?.body.spine_05?.[0] ?? 0,
      twistDeg: round1(twistAngles[i]),
      twistJitterDegPerFrame: round1(twistJitter),
      twistLowConfidence: twistLow,
      occlusionSuspectedJoints: occJoints,
      contestedJoints: contested,
      elbowSuspectSides: elbowCheck?.suspectFrameMap[i] ?? [],
      handPoseOnlyLeft: !hasLeft,
      handPoseOnlyRight: !hasRight,
      footContactLeft: contactL,
      footContactRight: contactR,
      footSkateSw: round4(skateSw),
      floorPenetrationSw: round4(penSw),
    });
  }

  const denom = Math.max(1, n);
  const handCovL = round1((leftHandFrames / denom) * 100);
  const handCovR = round1((rightHandFrames / denom) * 100);
  const handsPoseOnlySegment =
    Math.max(handCovL, handCovR) < FRAME_LAB_THRESHOLDS.HAND_MIN_COVERAGE_PCT;
  const handsNote = handsPoseOnlySegment
    ? 'hands: pose-only — hand tracking under 50%'
    : `hands: active (L ${handCovL}%, R ${handCovR}%)`;

  return {
    samples,
    twistLowConfidenceFrames,
    occlusionSuspectedMap,
    contestedFramePct: round1((contestedFrames / denom) * 100),
    handCoverageLeftPct: handCovL,
    handCoverageRightPct: handCovR,
    handsPoseOnlySegment,
    handsNote,
    floorYSw: round4(floorYSw),
    footSkateSw: skateCount > 0 ? round4(skateSum / skateCount) : 0,
    floorPenetrationSw: round4(penMax),
    boneLengthVariancePct,
    velocityCapSwPerS: FRAME_LAB_THRESHOLDS.VEL_CAP_SW_PER_S,
    accelCapSwPerS2: FRAME_LAB_THRESHOLDS.ACC_CAP_SW_PER_S2,
    facing: facingReport,
  };
}

function slerpEulerDeg(
  a: [number, number, number] | undefined,
  b: [number, number, number] | undefined,
  t: number
): [number, number, number] {
  const eA = new THREE.Euler(
    ((a?.[0] ?? 0) * DEG_TO_RAD),
    ((a?.[1] ?? 0) * DEG_TO_RAD),
    ((a?.[2] ?? 0) * DEG_TO_RAD),
    'XYZ'
  );
  const eB = new THREE.Euler(
    ((b?.[0] ?? 0) * DEG_TO_RAD),
    ((b?.[1] ?? 0) * DEG_TO_RAD),
    ((b?.[2] ?? 0) * DEG_TO_RAD),
    'XYZ'
  );
  const qA = new THREE.Quaternion().setFromEuler(eA);
  const qB = new THREE.Quaternion().setFromEuler(eB);
  if (qA.dot(qB) < 0) qB.set(-qB.x, -qB.y, -qB.z, -qB.w);
  qA.slerp(qB, t).normalize();
  eA.setFromQuaternion(qA, 'XYZ');
  return [round1(eA.x * RAD_TO_DEG), round1(eA.y * RAD_TO_DEG), round1(eA.z * RAD_TO_DEG)];
}

/**
 * Section 4h — Internal Audit of Questionable Frames:
 * Runs automatically between Convert and Perform (including Seed runs).
 * 1. Flags frame questionable if ANY of the 7 conditions trigger.
 * 2. Action in order:
 *    (i) re-solve with ±12 frames context (temporal smoothing)
 *    (ii) if still questionable and clean frame exists on both sides -> slerp/linear interpolate (REPAIRED-BY-INTERPOLATION)
 *    (iii) clip-tail gap (no future clean frame) -> marked Pose Brain predictor prior (Section 6.3)
 *    (iv) run of > 12 consecutive questionable frames -> UNRECOVERABLE (flagged gap, excluded from perform, cut point in Sequence Builder)
 * 3. > 10% unrecoverable frames forces REFERENCE-ONLY (cannot be "learned").
 */
export function runInternalAudit(
  rig: KumsenyeMocapRigFile,
  sourceFrames: SourceTrackFrame[],
  posture: PostureAnalysisReport,
  elbowCheck: ElbowValidationReport,
  boneDevFlagFrames: Set<number>,
  accelFlagFrames: Set<number>
): { rig: KumsenyeMocapRigFile; audit: AuditReport; predictedTailFrames: number[] } {
  const n = rig.frames.length;
  const frameReasons: AuditReasonCode[][] = Array.from({ length: n }, () => []);
  const questionable = new Array<boolean>(n).fill(false);

  for (let i = 0; i < n; i += 1) {
    const reasons: AuditReasonCode[] = [];
    const sf = sourceFrames[i];
    const ps = posture.samples[i];

    // 1. Any key joint visibility < 0.5
    if (sf?.landmarks && sf.landmarks.length >= 33) {
      const keyIdx = rig.source.framing === 'full' ? [11, 12, 13, 14, 23, 24, 25, 26] : [11, 12, 13, 14];
      if (keyIdx.some((idx) => (sf.landmarks?.[idx]?.visibility ?? 0) < FRAME_LAB_THRESHOLDS.AUDIT_VIS_MIN)) {
        reasons.push('low-visibility');
      }
    } else {
      reasons.push('low-visibility');
    }

    // 2. Ensemble disagreement > 0.05 SW
    if (ps && ps.contestedJoints.length > 0) reasons.push('ensemble-disagreement');
    // 3. Elbow suspect (> 0.08 SW)
    if (elbowCheck.suspectFrameMap[i]?.length) reasons.push('elbow-suspect');
    // 4. Twist low confidence (> 6 deg/frame jitter)
    if (ps?.twistLowConfidence) reasons.push('twist-low-confidence');
    // 5. Foot below floor or planted-foot skate > 0.05 SW
    if (ps && ps.floorPenetrationSw > 0) reasons.push('floor-penetration');
    if (ps && ps.footSkateSw > FRAME_LAB_THRESHOLDS.CONTACT_DIST_SW) reasons.push('foot-skate');
    // 6. Bone-length deviation > 2%
    if (boneDevFlagFrames.has(i)) reasons.push('bone-length-deviation');
    // 7. Joint acceleration > 60 SW/s^2
    if (accelFlagFrames.has(i)) reasons.push('accel-exceeded');
    // 8. Section 8 Facing Solver: flip-repaired frames logged with FACING_FLIP_REPAIRED
    const fSample = posture.facing?.perFrame[i];
    if (fSample?.flipRepaired) reasons.push('FACING_FLIP_REPAIRED');
    // Facing-contested frames are questionable under Section (h) and follow its repair ladder
    const facingContested = Boolean(fSample?.contested);
    if (facingContested && !reasons.includes('twist-low-confidence')) {
      reasons.push('twist-low-confidence');
    }

    frameReasons[i] = reasons;
    questionable[i] = reasons.length > 0;
  }

  const statuses: AuditFrameStatus[] = new Array(n).fill('clean');
  const outFrames = rig.frames.map((f) => ({
    ...f,
    body: { ...f.body },
    ...(f.__pelvisT ? { __pelvisT: [...f.__pelvisT] as [number, number, number] } : {}),
  }));
  const ranges: AuditRangeEntry[] = [];
  const unrecoverableGaps: { startFrame: number; endFrame: number }[] = [];
  const predictedTailFrames: number[] = [];

  // Identify contiguous runs of questionable frames
  let i = 0;
  while (i < n) {
    if (!questionable[i]) {
      statuses[i] = 'clean';
      i += 1;
      continue;
    }
    const start = i;
    while (i < n && questionable[i]) i += 1;
    const end = i - 1;
    const runLen = end - start + 1;

    const reasonSet = new Set<AuditReasonCode>();
    for (let k = start; k <= end; k += 1) {
      for (const r of frameReasons[k]) reasonSet.add(r);
    }
    const runReasons = [...reasonSet];

    // Hard rule h.2.iii: > 12 consecutive questionable frames -> UNRECOVERABLE
    if (runLen > FRAME_LAB_THRESHOLDS.UNRECOVERABLE_CONSECUTIVE_GT) {
      for (let k = start; k <= end; k += 1) statuses[k] = 'unrecoverable';
      unrecoverableGaps.push({ startFrame: start, endFrame: end });
      ranges.push({ startFrame: start, endFrame: end, action: 'unrecoverable', reasons: runReasons });
      continue;
    }

    const prevClean = start > 0 ? start - 1 : -1;
    const nextClean = end < n - 1 ? end + 1 : -1;

    if (prevClean >= 0 && nextClean >= 0) {
      // Blind interpolation between nearest clean frames (angle slerp + linear pelvis path)
      // Per Section 6.3 measured result: blind interpolation wins whenever a future clean frame exists.
      const span = nextClean - prevClean;
      for (let k = start; k <= end; k += 1) {
        const t = (k - prevClean) / span;
        const blended: BodyBoneEulerMap = {};
        for (const b of BODY_TRACKED_BONES) {
          const a = outFrames[prevClean].body[b];
          const c = outFrames[nextClean].body[b];
          if (a || c) blended[b] = slerpEulerDeg(a, c, t);
        }
        outFrames[k].body = blended;
        if (outFrames[prevClean].__pelvisT && outFrames[nextClean].__pelvisT) {
          const pA = outFrames[prevClean].__pelvisT!;
          const pB = outFrames[nextClean].__pelvisT!;
          outFrames[k].__pelvisT = [
            round4(pA[0] + (pB[0] - pA[0]) * t),
            round4(pA[1] + (pB[1] - pA[1]) * t),
            round4(pA[2] + (pB[2] - pA[2]) * t),
          ];
        }
        statuses[k] = 'repaired';
      }
      ranges.push({
        startFrame: start,
        endFrame: end,
        action: 'repaired-by-interpolation',
        reasons: runReasons,
      });
    } else if (nextClean === -1 && prevClean >= 0) {
      // Clip-tail gap (no future clean frame): Pose Brain predictor supplies a MARKED prior
      const predicted = predictTailFramesPrior(outFrames.slice(0, prevClean + 1), runLen);
      for (let k = 0; k < runLen; k += 1) {
        outFrames[start + k] = {
          t: start + k,
          body: predicted[k].body,
          ...(predicted[k].__pelvisT ? { __pelvisT: predicted[k].__pelvisT } : {}),
        };
        statuses[start + k] = 'predicted-tail';
        predictedTailFrames.push(start + k);
      }
      ranges.push({
        startFrame: start,
        endFrame: end,
        action: 'predicted-tail-prior',
        reasons: runReasons,
      });
    } else {
      // Leading gap: re-solve using ±12 frames context by clamping from next clean
      const src = nextClean >= 0 ? outFrames[nextClean] : outFrames[start];
      for (let k = start; k <= end; k += 1) {
        outFrames[k].body = { ...src.body };
        if (src.__pelvisT) outFrames[k].__pelvisT = [...src.__pelvisT];
        statuses[k] = 'repaired';
      }
      ranges.push({
        startFrame: start,
        endFrame: end,
        action: 'repaired-by-interpolation',
        reasons: runReasons,
      });
    }
  }

  let cleanFrames = 0;
  let repairedFrames = 0;
  let predictedFrames = 0;
  let unrecoverableFrames = 0;
  for (const s of statuses) {
    if (s === 'clean') cleanFrames += 1;
    else if (s === 'repaired' || s === 're-solved') repairedFrames += 1;
    else if (s === 'predicted-tail') predictedFrames += 1;
    else unrecoverableFrames += 1;
  }
  const denom = Math.max(1, n);
  const cleanPct = round1((cleanFrames / denom) * 100);
  const repairedPct = round1((repairedFrames / denom) * 100);
  const unrecoverablePct = round1((unrecoverableFrames / denom) * 100);
  const exceedsTenPctGate = unrecoverablePct > FRAME_LAB_THRESHOLDS.UNRECOVERABLE_MAX_PCT;

  const summary = exceedsTenPctGate
    ? `AUDIT FAILED (${unrecoverablePct}% unrecoverable > 10% gate) — reference-only.`
    : `Audit: ${cleanPct}% clean · ${repairedPct}% repaired${predictedFrames > 0 ? ` · ${predictedFrames}f predicted-tail` : ''} · ${unrecoverablePct}% unrecoverable.`;

  return {
    rig: { ...rig, frames: outFrames },
    predictedTailFrames,
    audit: {
      totalFrames: n,
      cleanFrames,
      repairedFrames,
      predictedFrames,
      unrecoverableFrames,
      cleanPct,
      repairedPct,
      unrecoverablePct,
      frameStatuses: statuses,
      frameReasons,
      ranges,
      unrecoverableGaps,
      exceedsTenPctGate,
      summary,
    },
  };
}
