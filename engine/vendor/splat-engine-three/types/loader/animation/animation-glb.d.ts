import type { SkeletalKeyframeEntry } from '../../animation';
/**
 * Decoded contents of an *armature GLB* - a glTF 2.0 binary carrying a bone
 * hierarchy, a skin, and one animation clip. Produced by the offline MetaHuman
 * GLB exporter, and readable back after a Blender round-trip.
 *
 * @internal
 */
export interface ArmatureGlbAnimation {
    /** Per-bone keys, every bone keyed on every frame. The frames array is shared. */
    keyframes: Map<number, SkeletalKeyframeEntry>;
    numFrames: number;
    numBones: number;
    /** Bone names in bone-index order (canonical rig order when recognised). */
    boneNames: string[];
    /**
     * Per bone: `1` if the clip drives that bone's translation, `0` if the bone
     * must inherit the armature's rest translation. `undefined` when every bone
     * is driven - which is what a `.anim` file means, since that format cannot
     * say anything else.
     *
     * Derived from the DATA, not from which channels exist: a translation
     * channel whose keys are all equal declares a rest pose, and a channel that
     * varies is motion. See {@link parseArmatureGlbAnimation}.
     */
    translationMask?: Uint8Array;
    /** Source frame rate derived from the main timestamp accessor. */
    frameRate: number;
    /** Clip name as stored in the GLB. */
    animationName: string;
}
/**
 * How far a translation channel may wander and still count as a declaration of
 * rest rather than motion: 10 µm.
 *
 * The distinction cannot be drawn from channel *presence*, because a
 * conformant writer emits a channel for every bone and Blender re-exports
 * dense channels for everything it imports. It is drawn from the values, which
 * survive that round trip: a constant track stays constant however densely it
 * is written.
 *
 * The bound is empirical and has room on both sides. Below it: a Blender
 * 4.2.18 import→export of our own files re-derives every bone through its own
 * matrix pipeline and perturbs a constant translation by at most 7.96e-7 m,
 * 12x under this. Above it: the smallest genuinely moving channel in the same
 * files drifts 3.06e-4 m, 30x over. The writer's own collapse threshold
 * (the exporter's own `TRANSLATION_EPS`, 1e-6 m) sits inside
 * that gap too, so everything it calls constant still reads as constant here,
 * before and after a round trip.
 *
 * Shared with the `.anim` reader ({@link Animation.parse}), which asks the same
 * question of the same quantity, so one number keeps the two formats from ever
 * disagreeing about what "constant" means. It has even more room there: a v3
 * `.anim` stores float16, whose decode is deterministic, so a constant track
 * comes back bit-identical (deviation exactly 0) while the smallest moving bone
 * across `test_full` / `test_stripped` / `test_blend_*` drifts 2.69e-4 m. Motion
 * finer than this bound is not representable at bone-offset magnitudes in
 * float16 anyway (one ulp at 0.4 m is 2.4e-4 m), so it has already been
 * quantized flat before the test sees it.
 *
 * @internal
 */
export declare const CONSTANT_TRANSLATION_EPS = 0.00001;
/**
 * Parse an armature GLB into the per-bone keys {@link Animation} plays from.
 *
 * **Bones are resolved by NAME, never by node index.** The joint set comes from
 * `skins[0].joints` when a skin is present (files we write, and anything
 * Blender exports), falling back to "every node is a bone" for older files
 * that carried no skin. If the joint names match one of the engine's known rigs the bones are
 * re-ordered into that rig's canonical order; otherwise the file's joint order
 * stands. Nodes that are not joints - the armature parent, mesh nodes, cameras,
 * anything a DCC tool adds - are ignored, and so are channels targeting them.
 *
 * What it accepts:
 *
 *  - `translation`, `rotation` and `scale` channels; `weights` is ignored,
 *    there being no morph targets on an armature.
 *  - Rotations as FLOAT or `normalized: true` SHORT (dequantized + renormalized).
 *  - `LINEAR`, `STEP` and `CUBICSPLINE` samplers. Other modes throw by name.
 *  - Per-channel timelines: each sampler rides either the main timeline - the
 *    longest, so frame `f` is the same instant for every bone - or a one-key
 *    timeline of its own, meaning a constant channel held for the whole clip.
 *  - Accessors sharing one bufferView via `byteOffset`, and absent `min`/`max`.
 *
 * What it requires: exactly one rotation channel per bone, timestamps on a
 * uniform grid (the engine indexes animations by frame, so key `i` must be
 * frame `i`), and no duplicate channels.
 *
 * **Constant translation is a rest declaration, not motion.** A translation
 * channel whose keys are all equal (within {@link CONSTANT_TRANSLATION_EPS})
 * states the rig's own bone length; a channel that varies is real motion -
 * root motion at the pelvis, and the face, which is translation-driven. The
 * former is reported through {@link ArmatureGlbAnimation.translationMask} as a
 * `0`, so playback keeps the TARGET character's rest translation and its limbs
 * do not resize mid-clip. On our own clips that lands on 85 of 441 bones
 * without a single bone name being mentioned anywhere.
 *
 * The test reads the data rather than the channel list on purpose. Absence
 * could carry the same message, but only in a file nobody has touched: a
 * conformant reader is entitled to use `nodes[b].translation` when a channel
 * is missing, and Blender re-exports dense channels for every bone, which
 * erases the distinction. Constancy survives both. Files that genuinely omit
 * the channel - everything written before 2026-08 - are still read the old
 * way, as `0`.
 *
 * Scale gets the same treatment, and resolves at parse time: a constant scale
 * is a rest declaration, and every rig this engine builds rests at scale
 * `1,1,1`, so a constant channel simply resolves to identity here and needs no
 * mask of its own. A varying scale is honoured. Our writers emit no scale
 * channels at all, so this only ever fires for a bone somebody scaled by hand
 * in a DCC tool.
 *
 * @throws If the container, the layout, or an accessor is invalid.
 * @internal
 */
export declare function parseArmatureGlbAnimation(buffer: ArrayBuffer, animationName?: string): ArmatureGlbAnimation;
