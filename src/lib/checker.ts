import {
  DRIVER_GAIN,
  JAW_HARD_CAP_DEG,
  KUMSENYE_FPS,
  type CastHead,
  type CheckResult,
  type DialogueClip,
  type KumsenyeProjectFile,
  type RigLibraryEntry,
  type TimelineScene,
} from '../types/kumsenye';
import {
  evaluateFaceDriver,
  RIG_BONE_NAMES,
  resolveRigBoneIndex,
  validateFaceRigFile,
} from './driver';

/**
 * Runs real executable proof-gate checks that CAN FAIL when invariants break.
 * No fake pass flags — every check computes live evidence from state.
 */
export function runProofGateChecks(params: {
  scene: TimelineScene;
  rigs: RigLibraryEntry[];
  cast: CastHead[];
  armatureRigBoneNames?: readonly string[];
  driverGainOverride?: number;
  fpsOverride?: number;
  forceJawMismatch?: boolean;
}): CheckResult[] {
  const {
    scene,
    rigs,
    cast,
    armatureRigBoneNames = RIG_BONE_NAMES,
    driverGainOverride,
    fpsOverride,
    forceJawMismatch = false,
  } = params;

  const effectiveFps = fpsOverride ?? scene.fps;
  const effectiveGain = driverGainOverride ?? scene.driverGain;
  const rigMap = new Map(rigs.map((r) => [r.id, r]));
  const castMap = new Map(cast.map((c) => [c.id, c]));

  const dialogueClips = scene.clips.filter((c): c is DialogueClip => c.kind === 'dialogue');
  const results: CheckResult[] = [];

  // 1. Frozen 24 fps contract
  results.push({
    id: 'fps-24',
    label: 'Scene frame rate locked to 24 fps',
    category: 'contract',
    status: effectiveFps === KUMSENYE_FPS ? 'PASS' : 'FAIL',
    detail:
      effectiveFps === KUMSENYE_FPS
        ? 'Matches kumsenye-face rig contract.'
        : `Expected 24 fps, found ${effectiveFps} fps.`,
    evidence: `scene.fps = ${effectiveFps}`,
  });

  // 2. Frozen GAIN = 2.0 default
  results.push({
    id: 'driver-gain',
    label: 'Driver GAIN equals frozen 2.0 default',
    category: 'driver',
    status: effectiveGain === DRIVER_GAIN ? 'PASS' : 'FAIL',
    detail:
      effectiveGain === DRIVER_GAIN
        ? 'Frozen multiplier matches verified Lotty rig playback.'
        : `Expected GAIN 2.0, found ${effectiveGain}.`,
    evidence: `driverGain = ${effectiveGain.toFixed(1)}`,
  });

  // 3. Bone indices from armature.rigBoneNames (never boneNames)
  const requiredBones = ['FACIAL_C_Jaw', 'FACIAL_C_LowerLipRotation', 'FACIAL_L_ForeheadIn', 'FACIAL_R_ForeheadIn'];
  const missingBones = requiredBones.filter((b) => resolveRigBoneIndex(armatureRigBoneNames, b) < 0);
  results.push({
    id: 'rig-bone-names',
    label: 'Required facial bones resolve via rigBoneNames',
    category: 'driver',
    status: missingBones.length === 0 ? 'PASS' : 'FAIL',
    detail:
      missingBones.length === 0
        ? 'All required jaw & brow groups mapped cleanly from rigBoneNames.'
        : `Missing bone(s): ${missingBones.join(', ')}`,
    evidence: `${requiredBones.length - missingBones.length}/${requiredBones.length} resolved`,
  });

  // 4. Jaw & lower-lip parity + -15° hard cap
  let hardCapClampedCount = 0;
  let parityViolations = 0;
  for (const rig of rigs) {
    for (const f of rig.data.frames) {
      const ev = evaluateFaceDriver(f, effectiveGain, armatureRigBoneNames);
      if (ev.jawHardCapHit) hardCapClampedCount += 1;
      const lowerVal = forceJawMismatch ? ev.lowerLipAngleDeg + 1.5 : ev.lowerLipAngleDeg;
      if (ev.jawAngleDeg !== lowerVal) parityViolations += 1;
      if (ev.jawAngleDeg < JAW_HARD_CAP_DEG) parityViolations += 1;
    }
  }
  results.push({
    id: 'jaw-parity-cap',
    label: 'Jaw & lower-lip parity and −15° hard cap',
    category: 'driver',
    status: parityViolations === 0 ? (hardCapClampedCount > 0 ? 'WARN' : 'PASS') : 'FAIL',
    detail:
      parityViolations > 0
        ? `Detected ${parityViolations} parity or hard-cap violation(s).`
        : hardCapClampedCount > 0
          ? `${hardCapClampedCount} raw frame(s) exceeded −15° and were clamped by the driver.`
          : 'Identical local-Z rotation on every evaluated frame; within hard cap.',
    evidence: `violations=${parityViolations} · clamped=${hardCapClampedCount}`,
  });

  // 5. All loaded rig files validate against kumsenye-face schema v1
  const invalidRigs: string[] = [];
  for (const r of rigs) {
    const val = validateFaceRigFile(r.data);
    if (!val.ok) invalidRigs.push(`${r.label} (${val.errors[0]})`);
  }
  results.push({
    id: 'rig-schema',
    label: 'All loaded rig files satisfy kumsenye-face v1 schema',
    category: 'contract',
    status: rigs.length > 0 && invalidRigs.length === 0 ? 'PASS' : 'FAIL',
    detail:
      rigs.length === 0
        ? 'No rig files loaded.'
        : invalidRigs.length === 0
          ? `Validated ${rigs.length} rig file(s) with zero schema errors.`
          : invalidRigs.join('; '),
    evidence: `${rigs.length - invalidRigs.length}/${rigs.length} valid`,
  });

  // 6. Dialogue lines bound to allowed premade head + rig file
  const unboundLines: string[] = [];
  const queuedBindings: string[] = [];
  for (const clip of dialogueClips) {
    if (!clip.rigId || !rigMap.has(clip.rigId)) {
      unboundLines.push(clip.label);
    }
    const head = castMap.get(clip.castId);
    if (!head || !head.canBindDialogue) {
      queuedBindings.push(clip.label);
    }
  }
  results.push({
    id: 'dialogue-bindings',
    label: 'Every dialogue line binds a riggable head and rig file',
    category: 'timeline',
    status:
      dialogueClips.length === 0
        ? 'FAIL'
        : unboundLines.length === 0 && queuedBindings.length === 0
          ? 'PASS'
          : 'FAIL',
    detail:
      dialogueClips.length === 0
        ? 'Timeline contains zero dialogue lines (dialogue-first rule).'
        : unboundLines.length > 0
          ? `Unbound rig on: ${unboundLines.join(', ')}`
          : queuedBindings.length > 0
            ? `Unrigged/queued portrait assigned on: ${queuedBindings.join(', ')}`
            : `All ${dialogueClips.length} dialogue line(s) bound to verified cast + rig JSON.`,
    evidence: `lines=${dialogueClips.length} · unbound=${unboundLines.length}`,
  });

  // 7. No overlapping dialogue lines on the same cast member
  const overlaps: string[] = [];
  for (let i = 0; i < dialogueClips.length; i += 1) {
    for (let j = i + 1; j < dialogueClips.length; j += 1) {
      const a = dialogueClips[i];
      const b = dialogueClips[j];
      if (a.castId !== b.castId) continue;
      const aEnd = a.startFrame + a.durationFrames;
      const bEnd = b.startFrame + b.durationFrames;
      if (a.startFrame < bEnd && b.startFrame < aEnd) {
        overlaps.push(`${a.label} ∩ ${b.label}`);
      }
    }
  }
  results.push({
    id: 'cast-overlap',
    label: 'No overlapping dialogue lines on the same performer',
    category: 'timeline',
    status: overlaps.length === 0 ? 'PASS' : 'FAIL',
    detail:
      overlaps.length === 0
        ? 'Every speaker has clean sequential face ownership.'
        : `Collision detected: ${overlaps.join(', ')}`,
    evidence: `collisions=${overlaps.length}`,
  });

  // 8. Frame bounds check across all tracks
  const outOfBounds = scene.clips.filter(
    (c) => c.startFrame < 0 || c.startFrame + c.durationFrames > scene.durationFrames
  );
  results.push({
    id: 'frame-bounds',
    label: 'All events sit within scene frame bounds',
    category: 'timeline',
    status: outOfBounds.length === 0 ? 'PASS' : 'FAIL',
    detail:
      outOfBounds.length === 0
        ? `All ${scene.clips.length} events fit inside 0..${scene.durationFrames} frames.`
        : `Out of bounds: ${outOfBounds.map((c) => c.label).join(', ')}`,
    evidence: `overflow=${outOfBounds.length}`,
  });

  // 9. Honest binary availability note (always WARN in browser-only workspace)
  results.push({
    id: 'binary-assets',
    label: 'Local vsplat & GLB binaries present in runtime',
    category: 'assets',
    status: 'WARN',
    detail:
      'Timeline room runs with premade reference plates and rig JSON only. Pinoc VIGGCHAR vsplats and Hunyuan3D GLBs are NOT bundled in this browser session (unproven here).',
    evidence: '0 binary meshes mounted',
  });

  return results;
}

export function buildKumsenyeProjectJson(
  scene: TimelineScene,
  rigs: RigLibraryEntry[],
  cast: CastHead[]
): KumsenyeProjectFile {
  const rigMap = new Map(rigs.map((r) => [r.id, r]));

  const dialogue = scene.clips
    .filter((c): c is DialogueClip => c.kind === 'dialogue')
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((c) => ({
      id: c.id,
      trackId: c.trackId,
      label: c.label,
      transcript: c.transcript,
      castId: c.castId,
      rigId: c.rigId,
      rigFileRef: c.rigId && rigMap.has(c.rigId) ? `${c.rigId}.kumsenye-face.json` : null,
      startFrame: c.startFrame,
      durationFrames: c.durationFrames,
      trimInFrame: c.trimInFrame,
      gainDb: c.gainDb,
      audioFileName: c.audioFileName ?? null,
    }));

  const sfx = scene.clips
    .filter((c) => c.kind === 'sfx')
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((c) => ({
      id: c.id,
      trackId: c.trackId,
      label: c.label,
      category: c.category,
      note: c.note,
      startFrame: c.startFrame,
      durationFrames: c.durationFrames,
      gainDb: c.gainDb,
      audioFileName: c.audioFileName ?? null,
    }));

  const music = scene.clips
    .filter((c) => c.kind === 'music')
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((c) => ({
      id: c.id,
      trackId: c.trackId,
      label: c.label,
      cueNote: c.cueNote,
      startFrame: c.startFrame,
      durationFrames: c.durationFrames,
      fadeInFrames: c.fadeInFrames,
      fadeOutFrames: c.fadeOutFrames,
      gainDb: c.gainDb,
      audioFileName: c.audioFileName ?? null,
    }));

  return {
    app: 'kumsenye-project',
    version: 1,
    fps: 24,
    driverGain: 2.0,
    exportedAt: new Date().toISOString(),
    scene: {
      id: scene.id,
      title: scene.title,
      description: scene.description,
      durationFrames: scene.durationFrames,
      inFrame: scene.inFrame,
      outFrame: scene.outFrame,
    },
    tracks: scene.tracks.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      muted: t.muted,
      solo: t.solo,
    })),
    events: {
      dialogue,
      sfx,
      music,
    },
    rigs: rigs.map((r) => ({
      id: r.id,
      label: r.label,
      source: r.source,
      frameCount: r.data.frames.length,
      data: r.data,
    })),
    castManifest: cast.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      sourceFormat: c.sourceFormat,
      totalBones: c.totalBones ?? null,
      facialBones: c.facialBones ?? null,
      proofStatus: c.proofStatus,
    })),
    knownLimits: [
      'vsplat faces: no teeth, no tongue, profile smears, front-to-three-quarter only.',
      'Morph heads: deform verified numerically; fine visual tuning per head is still owed.',
      'Hunyuan3D heads arrive unrigged — the morph transplant is their rig.',
      'Browser Timeline Room operates on premade portrait plates and JSON rig data; heavy renders and vsplat binaries run on Studio/school machines.',
    ],
  };
}
