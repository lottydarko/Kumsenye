/**
 * The math kernel of the skeletal core: PlayCanvas's `Vec3` / `Quat` / `Mat4`.
 *
 * The rig, animation and skinning code is shared with the PlayCanvas build of
 * this engine and was written against that engine's `Vec3` / `Quat` / `Mat4`.
 * These classes keep the same method names, argument orders and formulas, so
 * the shared files compile unchanged and the bone matrices they produce match
 * the PlayCanvas build to float precision - which is what the A/B suite checks.
 *
 * Deliberately NOT `THREE.Vector3` and friends: the conventions differ in ways
 * that silently change results (`lerp(a, b, t)` vs `lerp(v, t)`, a two-argument
 * `cross`, a `Float32Array`-backed matrix, angles in degrees), and a port that
 * swapped them by hand would be a port nobody could diff against the original.
 *
 * Exported because `Pose`, `Armature.getBoneWorldMatrix` and the rest of the
 * rig hand these out, and game code ported from the PlayCanvas build calls
 * PlayCanvas methods on them. Each class carries the whole of PlayCanvas
 * 2.23's API for that class (`Vec4` arguments take any `{x, y, z, w}`), with
 * its formulas, so such code can import them in place of `pc.Vec3` and
 * friends. `Mat4.data` has the layout of `THREE.Matrix4.elements`:
 * `new Matrix4().fromArray(m.data)` crosses over.
 *
 * @module
 * @group Math
 */
/**
 * PlayCanvas's `Vec3`.
 *
 * @group Math
 */
export declare class Vec3 {
    x: number;
    y: number;
    z: number;
    /** Three numbers, or one array-like of three. */
    constructor(x?: number | ArrayLike<number>, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(rhs: {
        x: number;
        y: number;
        z: number;
    }): this;
    clone(): Vec3;
    add(rhs: Vec3): this;
    add2(lhs: Vec3, rhs: Vec3): this;
    sub(rhs: Vec3): this;
    sub2(lhs: Vec3, rhs: Vec3): this;
    mulScalar(scalar: number): this;
    dot(rhs: Vec3): number;
    cross(lhs: Vec3, rhs: Vec3): this;
    length(): number;
    /** Normalize `src` (default: this) into this. A zero vector is left as it was. */
    normalize(src?: Vec3): this;
    lerp(lhs: Vec3, rhs: Vec3, alpha: number): this;
    addScalar(scalar: number): this;
    /** `this += rhs * scalar`. */
    addScaled(rhs: Vec3, scalar: number): this;
    subScalar(scalar: number): this;
    /** Component-wise. */
    mul(rhs: Vec3): this;
    /** Component-wise. */
    mul2(lhs: Vec3, rhs: Vec3): this;
    /** {@link mulScalar}. */
    scale(scalar: number): this;
    /** Component-wise. */
    div(rhs: Vec3): this;
    /** Component-wise. */
    div2(lhs: Vec3, rhs: Vec3): this;
    divScalar(scalar: number): this;
    distance(rhs: Vec3): number;
    distanceSq(rhs: Vec3): number;
    lengthSq(): number;
    equals(rhs: Vec3): boolean;
    equalsApprox(rhs: Vec3, epsilon?: number): boolean;
    floor(src?: Vec3): this;
    ceil(src?: Vec3): this;
    round(src?: Vec3): this;
    /** Component-wise minimum with `rhs`. */
    min(rhs: Vec3): this;
    /** Component-wise maximum with `rhs`. */
    max(rhs: Vec3): this;
    /** Project this onto `rhs`. */
    project(rhs: Vec3): this;
    /** Read three numbers from `arr` at `offset`; missing ones keep their value. */
    fromArray(arr: ArrayLike<number>, offset?: number): this;
    toArray<T extends {
        [i: number]: number;
    } = number[]>(arr?: T, offset?: number): T;
    toString(): string;
    static readonly ZERO: Readonly<Vec3>;
    static readonly HALF: Readonly<Vec3>;
    static readonly ONE: Readonly<Vec3>;
    static readonly UP: Readonly<Vec3>;
    static readonly DOWN: Readonly<Vec3>;
    static readonly RIGHT: Readonly<Vec3>;
    static readonly LEFT: Readonly<Vec3>;
    static readonly FORWARD: Readonly<Vec3>;
    static readonly BACK: Readonly<Vec3>;
}
/**
 * PlayCanvas's `Quat`. Angles in and out are in degrees.
 *
 * @group Math
 */
export declare class Quat {
    x: number;
    y: number;
    z: number;
    w: number;
    /** Four numbers, or one array-like of four. */
    constructor(x?: number | ArrayLike<number>, y?: number, z?: number, w?: number);
    set(x: number, y: number, z: number, w: number): this;
    copy(rhs: {
        x: number;
        y: number;
        z: number;
        w: number;
    }): this;
    clone(): Quat;
    /** Conjugate `src` (default: this) into this. */
    conjugate(src?: Quat): this;
    dot(other: Quat): number;
    length(): number;
    /** `this = src * scalar`, `src` defaulting to this. */
    mulScalar(scalar: number, src?: Quat): this;
    /** Normalize `src` (default: this) into this; a zero quaternion becomes the identity. */
    normalize(src?: Quat): this;
    /** `this = lhs * rhs`. Safe when `this` aliases either operand. */
    mul2(lhs: Quat, rhs: Quat): this;
    mul(rhs: Quat): this;
    slerp(lhs: Quat, rhs: Quat, alpha: number): this;
    /** Rotate `vec` by this quaternion. */
    transformVector(vec: {
        x: number;
        y: number;
        z: number;
    }, res?: Vec3): Vec3;
    /** Rotation of the upper 3x3 of `m`, with any scale (and a mirror) divided out. */
    setFromMat4(m: Mat4): this;
    lengthSq(): number;
    /** The inverse of `src` (default: this), into this. */
    invert(src?: Quat): this;
    /** Normalized linear blend from `lhs` to `rhs`, taking the short way round. */
    lerp(lhs: Quat, rhs: Quat, alpha: number): this;
    equals(rhs: Quat): boolean;
    equalsApprox(rhs: Quat, epsilon?: number): boolean;
    /** A rotation of `angle` degrees about the unit vector `axis`. */
    setFromAxisAngle(axis: {
        x: number;
        y: number;
        z: number;
    }, angle: number): this;
    /**
     * Write this rotation's axis into `axis` and return its angle in degrees.
     * The axis is flipped to have no negative component where it can be, the
     * angle with it.
     */
    getAxisAngle(axis: {
        x: number;
        y: number;
        z: number;
    }): number;
    /** From Euler angles in degrees, applied X, then Y, then Z (as PlayCanvas). */
    setFromEulerAngles(ex: number | Vec3, ey?: number, ez?: number): this;
    /** This rotation as Euler angles in degrees (see {@link setFromEulerAngles}). */
    getEulerAngles(eulers?: Vec3): Vec3;
    /** The shortest rotation taking unit vector `from` to unit vector `to`. */
    setFromDirections(from: Vec3, to: Vec3): this;
    /** Read four numbers from `arr` at `offset`; missing ones keep their value. */
    fromArray(arr: ArrayLike<number>, offset?: number): this;
    toArray<T extends {
        [i: number]: number;
    } = number[]>(arr?: T, offset?: number): T;
    toString(): string;
    static readonly IDENTITY: Readonly<Quat>;
    static readonly ZERO: Readonly<Quat>;
}
type XYZW = {
    x: number;
    y: number;
    z: number;
    w: number;
};
/**
 * PlayCanvas's `Mat4`: column-major 4x4, `Float32Array`-backed, the same
 * element layout as `THREE.Matrix4.elements`. Angles in and out are in
 * degrees.
 *
 * @group Math
 */
export declare class Mat4 {
    data: Float32Array;
    constructor();
    copy(rhs: Mat4): this;
    clone(): Mat4;
    setIdentity(): this;
    /** Copy from any 16-element column-major source (e.g. `THREE.Matrix4.elements`). */
    setFromArray(src: ArrayLike<number>): this;
    setTRS(t: Vec3, r: Quat, s: Vec3): this;
    /** `this = lhs * rhs`. Safe when `this` aliases either operand. */
    mul2(lhs: Mat4, rhs: Mat4): this;
    mul(rhs: Mat4): this;
    /** The inverse of `src` (default: this), into this. A singular matrix gives the identity. */
    invert(src?: Mat4): this;
    getTranslation(t?: Vec3): Vec3;
    getScale(scale?: Vec3): Vec3;
    /** Copy 16 column-major numbers in; {@link setFromArray} under PlayCanvas's name. */
    set(src: ArrayLike<number>): this;
    add2(lhs: Mat4, rhs: Mat4): this;
    add(rhs: Mat4): this;
    equals(rhs: Mat4): boolean;
    isIdentity(): boolean;
    /** `this = lhs * rhs` for affine matrices (the bottom rows taken as 0 0 0 1). */
    mulAffine2(lhs: Mat4, rhs: Mat4): this;
    /** `vec` as a point (w = 1) through this matrix. */
    transformPoint(vec: {
        x: number;
        y: number;
        z: number;
    }, res?: Vec3): Vec3;
    /** `vec` as a direction (w = 0) through this matrix. */
    transformVector(vec: {
        x: number;
        y: number;
        z: number;
    }, res?: Vec3): Vec3;
    transformVec4<T extends XYZW = XYZW>(vec: XYZW, res?: T): T;
    /** A transform at `position` whose -Z looks at `target`, with `up` as near up as it can be. */
    setLookAt(position: Vec3, target: Vec3, up: Vec3): this;
    setFrustum(left: number, right: number, bottom: number, top: number, znear: number, zfar: number): this;
    /** `fov` in degrees: vertical, or horizontal when `fovIsHorizontal`. */
    setPerspective(fov: number, aspect: number, znear: number, zfar: number, fovIsHorizontal?: boolean): this;
    setOrtho(left: number, right: number, bottom: number, top: number, near: number, far: number): this;
    /** A rotation of `angle` degrees about the unit vector `axis`. */
    setFromAxisAngle(axis: {
        x: number;
        y: number;
        z: number;
    }, angle: number): this;
    setTranslate(x: number, y: number, z: number): this;
    setScale(x: number, y: number, z: number): this;
    setViewport(x: number, y: number, width: number, height: number): this;
    /** Reflection about the plane `normal · p = distance`. */
    setReflection(normal: {
        x: number;
        y: number;
        z: number;
    }, distance: number): this;
    /** The transpose of `src` (default: this), into this. */
    transpose(src?: Mat4): this;
    /** The X axis (first column). */
    getX(x?: Vec3): Vec3;
    /** The Y axis (second column). */
    getY(y?: Vec3): Vec3;
    /** The Z axis (third column). */
    getZ(z?: Vec3): Vec3;
    /** `-1` when the axes are mirrored, else `1`. */
    get scaleSign(): number;
    /** A rotation from Euler angles in degrees (see {@link Quat.setFromEulerAngles}). */
    setFromEulerAngles(ex: number, ey: number, ez: number): this;
    /** The rotation as Euler angles in degrees, with any scale divided out. */
    getEulerAngles(eulers?: Vec3): Vec3;
    toString(): string;
    static readonly IDENTITY: Readonly<Mat4>;
    static readonly ZERO: Readonly<Mat4>;
}
export {};
