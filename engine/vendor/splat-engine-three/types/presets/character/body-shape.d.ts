import type { Character } from '../../character';
import type { BoneScaleInput } from '../../skeletal/bone-stretch';
import { ALL_BODY_PARTS, BodyPart } from '../../skeletal/body-parts';
/**
 * A body-proportion preset, parameterized over the rig's humanoid bones.
 * `along` lengthens a segment; girth (width + thickness) fattens it.
 * Spine girth tapers linearly from `torsoGirthBase` (hips, spine_01) to
 * `torsoGirthTop` (chest, spine_05) so the silhouette can be pyramid-shaped.
 * Every value is a multiplier (1 = unchanged).
 *
 * @group Characters & Animation
 */
export interface ProportionSpec {
    /** Uniform scale for the head bone + every FACIAL_* bone. */
    head: number;
    /** Lengthen the spine segments. */
    torsoAlong: number;
    /** Spine cross-section at the hips (spine_01). Default 1. */
    torsoGirthBase?: number;
    /** Spine cross-section at the chest (spine_05). Default = torsoGirthBase. */
    torsoGirthTop?: number;
    /** Lengthen the neck. Default = torsoAlong. */
    neckAlong?: number;
    /** Base length for arms + legs. */
    limbAlong: number;
    /** Base cross-section for arms + legs. Default 1. */
    limbGirth?: number;
    /** Override arm length / cross-section. Default = limb*. */
    armAlong?: number;
    armGirth?: number;
    /** Override leg length / cross-section. Default = limb*. */
    legAlong?: number;
    legGirth?: number;
    /** Uniform scale on hand_l/r. Default 1 (unchanged). */
    hands?: number;
    /** Uniform scale on foot_l/r + ball_l/r. Default 1 (unchanged). */
    feet?: number;
    /**
     * Degrees to swing the upper arms out from the torso each frame. Fattening
     * the belly doesn't move the shoulders, so heavy builds need this to keep
     * the arms from sinking into the gut. NOT applied by buildStretch (it's an
     * animation-layer concern, not a bone scale); stored on the spec so presets
     * round-trip it. Default 0.
     */
    armOutDeg?: number;
}
/**
 * Expand a {@link ProportionSpec} into the `{ boneName: scale }` map
 * {@link Armature.setBoneStretch} consumes. Encodes the spine-girth taper and
 * all the per-limb defaults, so the compact spec is meaningless without it.
 * `boneNames` = the loaded rig's actual bones (use `armature.rigBoneNames` so
 * the 441-bone facial rig resolves correctly); optional extremities
 * (hands/feet/FACIAL_*) are only written when present.
 *
 * @group Characters & Animation
 */
export declare function buildStretch(boneNames: readonly string[], spec: ProportionSpec): Record<string, BoneScaleInput>;
/**
 * Stable string keys for {@link BodyPart} - the wire vocabulary of the legacy
 * flat `{part → multiplier}` shape. Prefer {@link ProportionSpec} presets.
 *
 * @group Characters & Animation
 */
export declare const BODY_PART_SLUGS: readonly (readonly [string, BodyPart])[];
/**
 * Body-shape preview driver for one {@link Character}: expands a
 * {@link ProportionSpec} (or a legacy flat per-part map) and applies it via
 * {@link Armature.setBoneStretch}. Cheap enough for live slider dragging.
 *
 * @example
 * ```ts
 * const shape = BodyShapeVariant.create(character);
 * shape.setSpec({ head: 1.6, torsoAlong: 0.7, limbAlong: 0.5, torsoGirthBase: 1.35 });
 * shape.reset();
 * shape.destroy();
 * ```
 *
 * @group Characters & Animation
 */
export declare class BodyShapeVariant {
    private readonly _character;
    private readonly _boneNames;
    /** Bone names per body part (legacy flat-map path), `[BodyPart] → names`. */
    private readonly _partBoneNames;
    private constructor();
    /**
     * Bind to the host character's rig. Synchronous - the armature must already
     * be attached to an engine, whose skeleton library names its bones
     * (441-bone facial rigs resolve through `armature.rigBoneNames`).
     */
    static create(character: Character): BodyShapeVariant;
    /**
     * Apply a {@link ProportionSpec}. Takes effect on the next armature update.
     * `armOutDeg` is carried on the spec but not previewed (animation-layer
     * concern).
     */
    setSpec(spec: ProportionSpec): void;
    /**
     * Legacy flat shape: uniform multiplier per body part, keyed by
     * {@link BODY_PART_SLUGS} (`'torso'`, `'left_upper_arm'`, …). Unknown keys
     * and non-finite values are ignored. Prefer {@link setSpec}.
     */
    setScalesByName(scales: Record<string, number>): void;
    /** Return the character to its unstretched proportions. */
    reset(): void;
    /** Alias of {@link reset} - detach the stretch entirely. */
    destroy(): void;
}
export { ALL_BODY_PARTS };
