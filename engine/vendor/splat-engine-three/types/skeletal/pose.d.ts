import { Quat, Vec3 } from '../math';
/**
 * Per-bone local TRS for a whole rig. The seam between
 * {@link AnimationPlayer} (which writes pose values) and
 * {@link Skeleton} (which composes them into world transforms).
 *
 * Three parallel arrays of length `numBones`. Values live in armature-local
 * bone space - absolute, not rest-relative. Allocation happens once;
 * AnimationPlayer mutates entries in place each frame.
 *
 * @group Characters & Animation
 */
export declare class Pose {
    readonly positions: Vec3[];
    readonly rotations: Quat[];
    readonly scales: Vec3[];
    constructor(numBones: number);
    get numBones(): number;
    /** Copy every bone from `other` into this pose. */
    copyFrom(other: Pose): void;
    /**
     * Reset every bone to the bind-pose values held in `bindT` (flat
     * `[x,y,z]*numBones`) and `bindR` (flat `[x,y,z,w]*numBones`). Scales reset
     * to unit.
     */
    setToBind(bindT: Float32Array, bindR: Float32Array): void;
}
