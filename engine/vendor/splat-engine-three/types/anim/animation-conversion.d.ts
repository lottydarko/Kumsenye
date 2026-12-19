import { Animation } from '../animation';
import type { SkeletonLibrary } from '../types';
/**
 * Walk the raw 4×4 bone matrices stored in `animationData.data` and produce
 * the per-bone keys used at playback time.
 *
 * Idempotent - subsequent calls on the same `Animation` are no-ops (guarded
 * by `Animation.skeletalConverted`). {@link Animation.register} calls this
 * for you.
 *
 * Side effect: clears `animationData.data` once converted, since the raw
 * matrices are no longer needed and would otherwise hold ~16 floats per bone
 * per frame in memory for the lifetime of the animation.
 */
export declare function convertSkeletalAnimation(animationData: Animation, skeletonLibrary?: SkeletonLibrary): void;
/**
 * Return a view of `animationData` remapped to the target armature's bone
 * count, handling rig mismatches (e.g. a 1185-bone source animation played on
 * an 86-bone body rig). Target bones with no matching source bone stay at
 * rest pose during playback.
 *
 * Result is cached on the input via `Animation.filteredForBones`, so repeated
 * calls for the same target bone count reuse the filtered copy.
 */
export declare function filterAnimationForArmature(animationData: Animation, targetBoneCount: number, skeletonLibrary: SkeletonLibrary): Animation;
