import { Quat } from '../math';
import type { Vec3 } from '../math';
/**
 * Rest pose for a rig, stored as parallel arrays indexed by bone. An empty
 * `positions` array marks an uninitialized rest pose - the rest-relative
 * conversion functions pass poses through unchanged in that case.
 */
export interface RestPose {
    positions: Vec3[];
    rotations: Quat[];
    scales: Vec3[];
}
/** A bone-space transform: position, rotation (as quaternion), and scale. */
export interface BonePose {
    position: Vec3;
    rotation: Quat;
    scale: Vec3;
}
/**
 * Express `pose` relative to the bone's rest transform. Writes the result
 * into `out`. Safe to call with `out === pose` (in-place).
 *
 * If `boneIndex` is out of range or `rest` is uninitialized, `pose` is copied
 * to `out` unchanged.
 */
export declare function toRestRelative(boneIndex: number, pose: BonePose, rest: RestPose, out: BonePose): void;
/**
 * Inverse of {@link toRestRelative}: compose a rest-relative `delta` back into
 * an absolute bone pose. Writes the result into `out`. Safe to call with
 * `out === delta` (in-place).
 */
export declare function fromRestRelative(boneIndex: number, delta: BonePose, rest: RestPose, out: BonePose): void;
