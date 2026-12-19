import type { Frustum } from 'three';
import { Mat4 } from '../math';
import type { Splat } from '../splat/splat';
import type { SkeletonLibrary } from '../types';
import type { Skeleton } from './skeleton';
/**
 * Per-character splat skinning coordinator. Owns the set of {@link Splat}s
 * driven by an armature, their palette-slot maps, and the GPU push that
 * uploads bone matrices each frame.
 *
 * Also owns the frustum-visibility gate: the armature can skip the expensive
 * pose-eval + skinning path when no linked splat is on-screen.
 *
 * @group Characters & Animation
 */
export declare class SplatSkinning {
    /** Splats currently driven by this skinning unit. */
    readonly linkedSplats: Set<Splat>;
    /**
     * Optional per-bone local stretch matrices (the covariance half of
     * bone-length scaling - see {@link computeBoneStretch}). When set, each
     * bone's palette entry gets this stretch folded in, the per-bone scale is
     * NOT normalized out of the palette, and linked splats render with the
     * `USE_NONRIGID_COV` shader path so Gaussian covariances follow the stretch.
     * `null` = rigid skinning (the normal path). Set via {@link setCovStretch}.
     */
    covStretch: Mat4[] | null;
    private readonly _skeleton;
    private readonly _skeletonLibrary;
    private readonly _bonePaletteFirstIdx;
    private readonly _boneIndexLists;
    private readonly _finalBoneTransforms;
    private readonly _armatureWorldToLocal;
    constructor(skeleton: Skeleton, skeletonLibrary: SkeletonLibrary | undefined);
    link(splat: Splat): void;
    unlink(splat: Splat): void;
    /**
     * Set (or clear with `null`) the per-bone covariance-stretch matrices for
     * bone-length scaling. Also flips the `USE_NONRIGID_COV` shader path on every
     * linked splat so covariances follow the stretch. Pass `null` to return to
     * rigid skinning.
     */
    setCovStretch(mats: Mat4[] | null): void;
    /**
     * Returns `true` when at least one linked splat's bounding sphere intersects
     * the camera frustum. Used by the armature to short-circuit the per-frame
     * skinning math for off-screen characters.
     *
     * When `frustum` is missing (e.g. before the first `engine.update()`) returns `true` -
     * the conservative choice is to do the extra work rather than freeze a
     * character's pose.
     */
    anyVisible(frustum: Frustum | undefined): boolean;
    /**
     * Compose `worldTransforms` (one per bone) with the pivot's inverse world
     * transform and the inverse-bind pose, then upload the resulting palette to
     * every linked splat. `worldTransforms[i]` is the i-th bone's matrix in
     * world space, as produced by {@link Skeleton.applyLocal}.
     *
     * Strips scale from the per-bone linear part before composing with the
     * inverse bind. Without this, any net scale (from `splat.object3D` world scale
     * or animated bone scale) inflates Gaussian sigmas on the GPU via the
     * palette's column lengths - visible as radial streaks on hands/fists, and
     * desyncs CPU-computed centers from GPU-rendered positions.
     */
    pushTransforms(worldTransforms: Mat4[], entityWorldTransform: Mat4, skipPositions?: boolean): void;
    /** Request a re-sort on every linked splat (e.g. after a transform change). */
    requestSortAll(): void;
}
