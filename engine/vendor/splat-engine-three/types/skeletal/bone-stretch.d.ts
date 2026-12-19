import { Mat4 } from '../math';
import type { Skeleton } from './skeleton';
/**
 * Per-axis scale for a single bone, in a frame aligned to the bone:
 *  - `along`     - scale down the bone's own axis (lengthen / shorten),
 *  - `width` / `thickness` - scale across the bone (the two cross-section axes;
 *    their world orientation is bone-dependent, so treat them as "the two
 *    perpendicular directions" rather than a fixed front/side).
 *
 * Each defaults to `1`. A bare `number` is shorthand for a uniform scale on all
 * three axes.
 *
 * @group Characters & Animation
 */
export interface BoneScale {
    along: number;
    width: number;
    thickness: number;
}
/** A bone scale, or a number meaning uniform scale on all three axes. */
export type BoneScaleInput = Partial<BoneScale> | number;
/**
 * Per-bone data that realizes a set of bone scales. Produced by
 * {@link computeBoneStretch}, consumed by {@link Skeleton} (lengthening) and
 * {@link SplatSkinning} (flesh/covariance stretch).
 *
 * @group Characters & Animation
 */
export interface BoneStretch {
    /**
     * Per-bone multiplier on the local rest translation. A bone's local
     * translation is its offset from its parent (the parent segment's vector),
     * so scaling it lengthens that segment by the parent's `along` factor.
     * Translation-only → never inflates covariance, never compounds down a
     * chain. Indexed by bone; `1` = unchanged.
     */
    lengthScale: Float32Array;
    /**
     * Per-bone local stretch matrix (`F·diag(along,width,thickness)·Fᵀ` in the
     * bone-aligned frame `F`), folded into the skinning palette so the bone's
     * Gaussians scale on all three axes and their covariances follow. Identity
     * for unscaled bones. Indexed by bone.
     */
    covStretch: Mat4[];
    /** True when at least one bone is actually scaled. */
    any: boolean;
}
/**
 * Translate a map of per-bone scales into the {@link BoneStretch} arrays.
 * `factors[boneName]` scales that bone's flesh + segment (e.g.
 * `{ thigh_l: { along: 1.3 }, calf_l: { along: 1.3 } }` → a 1.3× longer left
 * leg; `{ upperarm_l: { width: 1.4, thickness: 1.4 } }` → a beefier arm).
 * Bones not listed stay at `1`.
 *
 * Correct for arbitrary bone sets (limbs, spine, …) with no boundary
 * compensation: lengthening lives in per-segment translations (no cumulative
 * scale), and the flesh scale is per-bone in the palette (non-propagating).
 * Each bone scales in ITS OWN frame, so bones at any orientation scale
 * correctly.
 *
 * @param skeleton  Rig to read the rest pose / hierarchy from.
 * @param boneNames Bone names in index order (from the armature).
 * @param factors   Per-bone scales keyed by bone name.
 */
export declare function computeBoneStretch(skeleton: Skeleton, boneNames: readonly string[], factors: Record<string, BoneScaleInput>): BoneStretch;
