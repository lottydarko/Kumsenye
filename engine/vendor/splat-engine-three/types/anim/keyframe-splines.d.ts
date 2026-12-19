import type { SkeletalKeyframeEntry } from '../animation';
import type { RestPose } from './rest-relative';
import { CubicSpline } from './spline';
/**
 * Per-bone curve as {@link buildArmatureKeyframes} emits it. Flat, not per-key
 * objects: at 441 bones x 495 keys that allocation dominates the build.
 */
export interface ArmatureKeyframeEntry {
    /** Frame time per key, ascending. `length` is the key count. */
    frames: Float32Array;
    /** `[x,y,z]` per key. */
    positions: Float32Array;
    /** `[x,y,z,w]` per key, in the hemisphere the clip authored. */
    rotations: Float32Array;
    /** `[x,y,z]` per key. */
    scales: Float32Array;
    /** Null below two keys, or when the bone is dense enough not to need one. */
    spline: CubicSpline | null;
}
/**
 * Build the per-bone keyframe array an armature samples from at playback time.
 *
 * For each bone in `libraryKeyframes` whose index is below `numBones`:
 *  1. convert every pose into the bone's rest-relative space (so playback can
 *     blend a delta on top of the rest pose), and
 *  2. build the cubic spline that interpolates them, unless the bone is keyed
 *     densely enough not to need one.
 *
 * Result is a sparse array of length `numBones`; bones not referenced by the
 * source map stay `null` and fall back to rest pose at evaluation time.
 *
 * If `restPose.positions` is empty (rig has no rest data), keys are emitted
 * unchanged - the rest-relative conversion no-ops.
 */
export declare function buildArmatureKeyframes(libraryKeyframes: Map<number, SkeletalKeyframeEntry>, numFrames: number, numBones: number, restPose: RestPose, looping: boolean, translationMask?: Uint8Array, bones?: ArrayLike<number> | null): Array<ArmatureKeyframeEntry | null>;
