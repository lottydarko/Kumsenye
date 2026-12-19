/**
 * The reveal's per-splat bake: a continuous feet-to-head coordinate along the
 * skeleton, so the front of {@link Splat.setReveal} walks up the body rather
 * than sweeping a flat plane. Pure, so it runs without a GPU.
 */
/** Skeleton distances shared by every splat of one character. */
export interface RevealSkeleton {
    /** Bind-pose bone positions, `numBones * 3`. */
    pos: Float32Array;
    /** Distance from the nearest foot; `-1` = off the body graph. */
    chain: Float32Array;
    /** Parents, with deformation helpers flattened out. */
    parents: Int32Array;
}
/**
 * Distances along the body graph, measured from the nearest foot. Pelvis is
 * `pelvisHint` when given, else from the rig's bone names; failing both, the
 * bone nearest `centre`.
 */
export declare function buildRevealSkeleton(pos: Float32Array, parents: ArrayLike<number>, names: readonly string[], centre: {
    x: number;
    y: number;
    z: number;
}, pelvisHint?: number): RevealSkeleton | null;
/** A splat cloud's rest positions and its `k` bone influences per splat. */
export interface RevealSplats {
    x: ArrayLike<number>;
    y: ArrayLike<number>;
    z: ArrayLike<number>;
    indices: ArrayLike<number>;
    weights: ArrayLike<number>;
    numSplats: number;
}
/**
 * Write each splat's normalized distance, 0 at the feet and 1 at the far end
 * of the body, into `out`: its position projected onto the nearest bone
 * segment of its influences, interpolated along {@link RevealSkeleton.chain}.
 * Returns false, leaving `out` untouched, when the skeleton has no length.
 *
 * @param boneRemap - Splat bone index to skeleton bone, `-1` when unmapped,
 * or `null` when they already agree.
 */
export declare function bakeRevealDistances(out: Float32Array, splats: RevealSplats, skeleton: RevealSkeleton, boneRemap: ArrayLike<number> | null): boolean;
