/**
 * Coarse body-part segmentation used by the damage / variant system.
 *
 * Each bone in the skeleton is classified into one of {@link BodyPart}.
 * A {@link Splat} stores the dominant-bone group per gaussian; at runtime
 * the variant-mask uniform decides per-group whether to render the splat
 * from the "normal" cloud or the "damaged" cloud. The `DamageVariant`
 * preset (`presets/character/damage-variant.ts`) is the system built on
 * this: `DamageVariant.create` / `setBodyPartDamaged`.
 *
 * The enum values are stable group IDs used directly as texture coords on
 * the variant-mask texture - do not renumber without updating shaders.
 *
 * @group Characters & Animation
 */
export declare const BodyPart: {
    readonly Torso: 0;
    readonly Head: 1;
    readonly LeftUpperArm: 2;
    readonly LeftLowerArm: 3;
    readonly LeftHand: 4;
    readonly RightUpperArm: 5;
    readonly RightLowerArm: 6;
    readonly RightHand: 7;
    readonly LeftUpperLeg: 8;
    readonly LeftLowerLeg: 9;
    readonly LeftFoot: 10;
    readonly RightUpperLeg: 11;
    readonly RightLowerLeg: 12;
    readonly RightFoot: 13;
};
/** One of the {@link BodyPart} group IDs. */
export type BodyPart = (typeof BodyPart)[keyof typeof BodyPart];
/** Width of the per-character variant-mask texture (= max group ID + 1). */
export declare const NUM_BODY_PARTS = 14;
/**
 * Classify a single bone name into a {@link BodyPart}. Pattern-based so it
 * tolerates both the 86-bone std-male rig (clavicle_l, upperarm_l, ...) and
 * the 441-bone rig (FACIAL_* in addition).
 *
 * Returns {@link BodyPart.Torso} for anything we can't confidently bucket
 * (root, unknown auxiliary bones) - Torso is the safest fallback because the
 * spine controls the largest contiguous splat region.
 */
export declare function classifyBone(boneName: string): BodyPart;
/**
 * Build a Uint8Array of length `boneNames.length` where entry `i` is the
 * group ID for bone `i`. Cheap (single pass, regex-based) - call once per
 * armature/splat-asset combination.
 */
export declare function buildBoneToGroup(boneNames: readonly string[]): Uint8Array;
/** Human-readable label for a body part (debug overlays, UI). */
export declare function bodyPartLabel(p: BodyPart): string;
/** Iteration helper - all defined body parts in stable order. */
export declare const ALL_BODY_PARTS: readonly BodyPart[];
