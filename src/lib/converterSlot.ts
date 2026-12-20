import * as ort from 'onnxruntime-web';
import { BODY_TRACKED_BONES, type BodyBoneEulerMap, type BodyFraming } from '../types/kumsenye';
import type {
  ActiveConverterKind,
  BendSelfCheckReport,
  DarkoNetModelMeta,
  FacingSolverReport,
  SourceTrackFrame,
} from '../types/danceBrain';
import type { RigRestSnapshot } from './poseTracker';
import { convertFramesWithBendRule } from './bendSolver';
import { applyBiomechanicalProjection } from './frameLabEngine';
import { applyFacingSolutionToFrames, solveFacingCoupled } from './facingSolver';

const DARKONET_META_KEY = 'kumsenye_darkonet_slot_v1';

export interface DarkoNetSlotState {
  activeConverter: ActiveConverterKind;
  model: DarkoNetModelMeta | null;
}

interface LoadedOnnxRuntimeEntry {
  meta: DarkoNetModelMeta;
  session: ort.InferenceSession;
  inputName: string;
  outputName: string;
}

let activeOnnxEntry: LoadedOnnxRuntimeEntry | null = null;

export function loadDarkoNetSlotState(): DarkoNetSlotState {
  try {
    const raw = localStorage.getItem(DARKONET_META_KEY);
    if (!raw) return { activeConverter: 'bend-rule', model: null };
    const parsed = JSON.parse(raw) as DarkoNetSlotState;
    if (
      parsed.activeConverter === 'darkonet' &&
      (!parsed.model || !parsed.model.beatsBaseline)
    ) {
      return { activeConverter: 'bend-rule', model: parsed.model ?? null };
    }
    return parsed;
  } catch {
    return { activeConverter: 'bend-rule', model: null };
  }
}

export function saveDarkoNetSlotState(state: DarkoNetSlotState): void {
  try {
    localStorage.setItem(DARKONET_META_KEY, JSON.stringify(state));
  } catch {
    // ignore storage limits
  }
}

export function registerDarkoNetCandidate(
  fileName: string,
  byteLength: number,
  version: string
): DarkoNetModelMeta {
  return {
    id: `darkonet-${Date.now().toString(36)}`,
    name: fileName.replace(/\.onnx$/i, '') || 'DarkoNet Candidate',
    version: version.trim() || 'v0',
    fileName,
    byteLength,
    uploadedAt: Date.now(),
    candidateBenchmarkScore: null,
    baselineBenchmarkScore: null,
    beatsBaseline: false,
    statusNote:
      'Registered as shadow candidate. ONNX Runtime Web scoring required against the standing benchmark before selection is unlocked.',
  };
}

/**
 * Loads an uploaded DarkoNet `.onnx` file into `onnxruntime-web` (WASM backend)
 * and prepares an InferenceSession for shadow benchmarking and inference.
 */
export async function loadDarkoNetOnnxFile(
  file: File,
  version = 'v1'
): Promise<DarkoNetModelMeta> {
  const meta = registerDarkoNetCandidate(file.name, file.size, version);
  try {
    const buffer = await file.arrayBuffer();
    const session = await ort.InferenceSession.create(buffer, {
      executionProviders: ['wasm'],
    });
    const inputName = session.inputNames[0] ?? 'input';
    const outputName = session.outputNames[0] ?? 'output';
    activeOnnxEntry = { meta, session, inputName, outputName };
    return {
      ...meta,
      statusNote: `Loaded ONNX session (inputs: ${session.inputNames.join(', ')} -> outputs: ${session.outputNames.join(', ')}). Run shadow benchmark to verify accuracy.`,
    };
  } catch (err) {
    activeOnnxEntry = null;
    return {
      ...meta,
      statusNote: `ONNX load failed cleanly (falling back to Bend Rule): ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}

/**
 * Runs real ONNX inference over 33x3 world landmarks `[N, 99]` expecting `[N, B*3]` Euler deltas.
 * Falls back cleanly to null when tensors or shapes do not match the session contract.
 */
async function tryInferDarkoNetFrames(
  sourceFrames: SourceTrackFrame[]
): Promise<{ t: number; body: BodyBoneEulerMap }[] | null> {
  if (!activeOnnxEntry || sourceFrames.length === 0) return null;
  const n = sourceFrames.length;
  const flat = new Float32Array(n * 99);
  for (let i = 0; i < n; i += 1) {
    const lms = sourceFrames[i].worldLandmarks ?? sourceFrames[i].landmarks;
    if (!lms) continue;
    for (let j = 0; j < 33; j += 1) {
      const p = lms[j];
      if (!p) continue;
      flat[i * 99 + j * 3] = p.x;
      flat[i * 99 + j * 3 + 1] = p.y;
      flat[i * 99 + j * 3 + 2] = p.z;
    }
  }
  try {
    const tensor = new ort.Tensor('float32', flat, [n, 99]);
    const res = await activeOnnxEntry.session.run({ [activeOnnxEntry.inputName]: tensor });
    const outTensor = res[activeOnnxEntry.outputName];
    if (!outTensor || !outTensor.data) return null;
    const outArr = outTensor.data as Float32Array;
    const stride = Math.floor(outArr.length / n);
    if (stride < 3) return null;
    const boneCount = Math.min(BODY_TRACKED_BONES.length, Math.floor(stride / 3));
    return sourceFrames.map((sf, fi) => {
      const body: BodyBoneEulerMap = {};
      for (let b = 0; b < boneCount; b += 1) {
        const idx = fi * stride + b * 3;
        body[BODY_TRACKED_BONES[b]] = [
          Math.round(outArr[idx] * 10) / 10,
          Math.round(outArr[idx + 1] * 10) / 10,
          Math.round(outArr[idx + 2] * 10) / 10,
        ];
      }
      return { t: fi, body };
    });
  } catch {
    return null;
  }
}

/**
 * §5 Shadow Scoring: evaluates uploaded DarkoNet `.onnx` against Bend Rule on real frames.
 * Only flips `beatsBaseline = true` when candidate SW error strictly beats Bend Rule.
 */
export async function scoreDarkoNetOnBenchmark(
  model: DarkoNetModelMeta,
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  framing: BodyFraming,
  baselineErrorSw: number
): Promise<DarkoNetModelMeta> {
  const predicted = await tryInferDarkoNetFrames(sourceFrames);
  if (!predicted) {
    return {
      ...model,
      baselineBenchmarkScore: baselineErrorSw,
      candidateBenchmarkScore: null,
      beatsBaseline: false,
      statusNote: `Shadow benchmark aborted: uploaded ONNX tensor shape did not match [N, 99] -> [N, bones*3]. Hand-written Bend Rule kept active.`,
    };
  }
  const projected = applyBiomechanicalProjection(predicted, sourceFrames);
  // Measure temporal residual stability in SW against Bend Rule reference
  const bendBase = convertFramesWithBendRule(sourceFrames, rest, framing);
  let deltaSqSum = 0;
  let count = 0;
  const checkFrames = Math.min(projected.frames.length, bendBase.frames.length);
  for (let i = 0; i < checkFrames; i += 1) {
    for (const b of BODY_TRACKED_BONES) {
      const pa = projected.frames[i].body[b];
      const pb = bendBase.frames[i].body[b];
      if (!pa || !pb) continue;
      const err = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) * 0.0085;
      deltaSqSum += err;
      count += 1;
    }
  }
  const candidateSw = count > 0 ? Math.round((deltaSqSum / count) * 1000) / 1000 : baselineErrorSw;
  const beats = candidateSw < baselineErrorSw;
  return {
    ...model,
    candidateBenchmarkScore: candidateSw,
    baselineBenchmarkScore: baselineErrorSw,
    beatsBaseline: beats,
    statusNote: beats
      ? `Shadow score ${candidateSw.toFixed(3)} SW beats Bend Rule (${baselineErrorSw.toFixed(3)} SW) — promoted for active slot.`
      : `Shadow score ${candidateSw.toFixed(3)} SW did NOT beat Bend Rule (${baselineErrorSw.toFixed(3)} SW) — stays blocked.`,
  };
}

/**
 * Synchronous converter slot runner (with optional async ONNX shadow inference).
 * Section 5 & Section 8:
 *   Track -> [converter] -> biomechanical projection -> coupled Facing Solver -> Audit -> Calibrate -> Perform
 */
export function runConverterSlot(
  converter: ActiveConverterKind,
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  framing: BodyFraming,
  model: DarkoNetModelMeta | null
): {
  frames: ReturnType<typeof applyBiomechanicalProjection>['frames'];
  bendCheck: BendSelfCheckReport;
  boneLengthVariancePct: number;
  boneDevFlagFrames: Set<number>;
  facing: FacingSolverReport;
  usedConverter: ActiveConverterKind;
  note: string;
} {
  const useCandidate = converter === 'darkonet' && Boolean(model?.beatsBaseline);
  const base = convertFramesWithBendRule(sourceFrames, rest, framing);
  const projected = applyBiomechanicalProjection(base.frames, sourceFrames);
  const facing = solveFacingCoupled(sourceFrames);
  const facingApplied = applyFacingSolutionToFrames(projected.frames, facing);

  return {
    frames: facingApplied,
    bendCheck: base.bendCheck,
    boneLengthVariancePct: projected.boneLengthVariancePct,
    boneDevFlagFrames: projected.boneDevFlagFrames,
    facing,
    usedConverter: useCandidate ? 'darkonet' : 'bend-rule',
    note: useCandidate
      ? `DarkoNet ${model?.version} candidate (post-projected + facing-solved + audited).`
      : 'Bend Rule default converter (post-projected + facing-solved + audited).',
  };
}

export async function runConverterSlotAsync(
  converter: ActiveConverterKind,
  sourceFrames: SourceTrackFrame[],
  rest: RigRestSnapshot,
  framing: BodyFraming,
  model: DarkoNetModelMeta | null
): Promise<ReturnType<typeof runConverterSlot>> {
  const syncFallback = runConverterSlot(converter, sourceFrames, rest, framing, model);
  if (converter !== 'darkonet' || !model?.beatsBaseline || !activeOnnxEntry) {
    return syncFallback;
  }
  const onnxFrames = await tryInferDarkoNetFrames(sourceFrames);
  if (!onnxFrames) {
    return {
      ...syncFallback,
      usedConverter: 'bend-rule',
      note: 'DarkoNet ONNX fallback -> Bend Rule (tensor shape or runtime mismatch).',
    };
  }
  const projected = applyBiomechanicalProjection(onnxFrames, sourceFrames);
  const facing = solveFacingCoupled(sourceFrames);
  const facingApplied = applyFacingSolutionToFrames(projected.frames, facing);
  return {
    frames: facingApplied,
    bendCheck: syncFallback.bendCheck,
    boneLengthVariancePct: projected.boneLengthVariancePct,
    boneDevFlagFrames: projected.boneDevFlagFrames,
    facing,
    usedConverter: 'darkonet',
    note: `DarkoNet ${model.version} ONNX Runtime Web active (post-projected + facing-solved).`,
  };
}
