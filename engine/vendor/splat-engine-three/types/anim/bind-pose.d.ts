import { Mat4 } from '../math';
/**
 * Walk the rig's rest pose to produce world-space bind-pose matrices, one per
 * bone. Parents are expected to come before their children in index order (the
 * skeleton library's bone arrays satisfy this).
 *
 * Returns `null` if any of the three arrays is missing - the armature's
 * `armatureData` carries them as optional fields.
 */
export declare function computeBindPoseTransforms(numBones: number, restTranslations: Float32Array, restRotations: Float32Array, parents: Int32Array): Mat4[];
/**
 * Compute the inverse of each matrix in `bindPose`. Returns a new array; the
 * input is left untouched.
 */
export declare function invertBindPose(bindPose: Mat4[]): Mat4[];
