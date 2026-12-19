import { Mat4 } from '../math';
import type { RestPose } from '../anim/rest-relative';
import type { ArmatureData } from '../types';
import type { Pose } from './pose';
/**
 * Rig data and skeletal math for one character. Owns the bone hierarchy, the
 * rest pose, and the (lazy) inverse-bind pose. Composes per-bone local
 * transforms into world-space matrices.
 *
 * Pure data + math - no three.js object, no `SplatEngine`, no `Splat`. Safe to
 * construct in tests with a fixture rig.
 *
 * @group Characters & Animation
 */
export declare class Skeleton {
    readonly numBones: number;
    /** Parent bone index per bone. `-1` for root bones. */
    readonly parents: Int32Array;
    /** Flat bind-pose translations: `[x,y,z]*numBones`. */
    readonly bindT: Float32Array;
    /** Flat bind-pose rotations (quaternions): `[x,y,z,w]*numBones`. */
    readonly bindR: Float32Array;
    /** Rest pose as parallel `Vec3`/`Quat` arrays. */
    readonly restPose: RestPose;
    /**
     * Optional per-bone multiplier on the local rest translation, applied during
     * FK. A bone's local translation is its offset from its parent, so scaling
     * it lengthens that segment - this is the lengthening half of bone-length
     * scaling (see {@link computeBoneStretch}). It deliberately affects only the
     * translation, not the bone's orientation/scale, so it never inflates
     * Gaussian covariance and never compounds down a chain. `null` = unscaled
     * (the normal path). The bind/inverse-bind are intentionally NOT rescaled,
     * so the palette carries the standard→stretched delta.
     */
    lengthScale: Float32Array | null;
    private readonly _children;
    private readonly _rootBones;
    private _inverseBindPose;
    private readonly _tmpLocalMat;
    private readonly _tmpPos;
    private readonly _kfStack;
    constructor(armatureData: ArmatureData);
    /**
     * World-space inverse-bind pose, one matrix per bone. Lazy - bind pose is
     * only needed once splat skinning starts pushing transforms.
     */
    get inverseBindPose(): Mat4[];
    /**
     * Compose local-space `pose` into world-space matrices, prefixed by
     * `entityWorldTransform`. Walks the hierarchy parent-first so child world
     * transforms read the freshly-written parent.
     *
     * `out` is reused - entries are created lazily if missing, but the caller
     * owns the buffer (no per-frame allocation). Given `bones` (from
     * {@link subsetOrder}), only those entries are written.
     */
    applyLocal(pose: Pose, entityWorldTransform: Mat4, out: Mat4[], bones?: Int32Array | null): void;
    /**
     * `bones` and all their ancestors, parents first: the order
     * {@link applyLocal} composes a subset in.
     */
    subsetOrder(bones: Iterable<number>): Int32Array;
    private _composeBone;
}
