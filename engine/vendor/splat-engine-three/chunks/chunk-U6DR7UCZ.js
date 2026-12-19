// src/three/splat-character.ts
import { Color, Matrix3, Matrix4 as Matrix43, Object3D, SRGBColorSpace, Vector3 as Vector36 } from "three";

// src/character.ts
import { Euler, MathUtils, Vector3 as Vector35 } from "three";

// src/math.ts
var DEG_TO_RAD = Math.PI / 180;
var RAD_TO_DEG = 180 / Math.PI;
var Vec3 = class _Vec3 {
  x;
  y;
  z;
  /** Three numbers, or one array-like of three. */
  constructor(x = 0, y = 0, z = 0) {
    if (typeof x !== "number" && x.length === 3) {
      this.x = x[0];
      this.y = x[1];
      this.z = x[2];
    } else {
      this.x = x;
      this.y = y;
      this.z = z;
    }
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(rhs) {
    this.x = rhs.x;
    this.y = rhs.y;
    this.z = rhs.z;
    return this;
  }
  clone() {
    return new _Vec3(this.x, this.y, this.z);
  }
  add(rhs) {
    this.x += rhs.x;
    this.y += rhs.y;
    this.z += rhs.z;
    return this;
  }
  add2(lhs, rhs) {
    this.x = lhs.x + rhs.x;
    this.y = lhs.y + rhs.y;
    this.z = lhs.z + rhs.z;
    return this;
  }
  sub(rhs) {
    this.x -= rhs.x;
    this.y -= rhs.y;
    this.z -= rhs.z;
    return this;
  }
  sub2(lhs, rhs) {
    this.x = lhs.x - rhs.x;
    this.y = lhs.y - rhs.y;
    this.z = lhs.z - rhs.z;
    return this;
  }
  mulScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    return this;
  }
  dot(rhs) {
    return this.x * rhs.x + this.y * rhs.y + this.z * rhs.z;
  }
  cross(lhs, rhs) {
    const lx = lhs.x, ly = lhs.y, lz = lhs.z;
    const rx = rhs.x, ry = rhs.y, rz = rhs.z;
    this.x = ly * rz - ry * lz;
    this.y = lz * rx - rz * lx;
    this.z = lx * ry - rx * ly;
    return this;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }
  /** Normalize `src` (default: this) into this. A zero vector is left as it was. */
  normalize(src = this) {
    const lengthSq = src.x * src.x + src.y * src.y + src.z * src.z;
    if (lengthSq > 0) {
      const invLength = 1 / Math.sqrt(lengthSq);
      this.x = src.x * invLength;
      this.y = src.y * invLength;
      this.z = src.z * invLength;
    }
    return this;
  }
  lerp(lhs, rhs, alpha) {
    this.x = lhs.x + alpha * (rhs.x - lhs.x);
    this.y = lhs.y + alpha * (rhs.y - lhs.y);
    this.z = lhs.z + alpha * (rhs.z - lhs.z);
    return this;
  }
  // The rest of PlayCanvas's Vec3, which the rig does not use.
  addScalar(scalar) {
    this.x += scalar;
    this.y += scalar;
    this.z += scalar;
    return this;
  }
  /** `this += rhs * scalar`. */
  addScaled(rhs, scalar) {
    this.x += rhs.x * scalar;
    this.y += rhs.y * scalar;
    this.z += rhs.z * scalar;
    return this;
  }
  subScalar(scalar) {
    this.x -= scalar;
    this.y -= scalar;
    this.z -= scalar;
    return this;
  }
  /** Component-wise. */
  mul(rhs) {
    this.x *= rhs.x;
    this.y *= rhs.y;
    this.z *= rhs.z;
    return this;
  }
  /** Component-wise. */
  mul2(lhs, rhs) {
    this.x = lhs.x * rhs.x;
    this.y = lhs.y * rhs.y;
    this.z = lhs.z * rhs.z;
    return this;
  }
  /** {@link mulScalar}. */
  scale(scalar) {
    return this.mulScalar(scalar);
  }
  /** Component-wise. */
  div(rhs) {
    this.x /= rhs.x;
    this.y /= rhs.y;
    this.z /= rhs.z;
    return this;
  }
  /** Component-wise. */
  div2(lhs, rhs) {
    this.x = lhs.x / rhs.x;
    this.y = lhs.y / rhs.y;
    this.z = lhs.z / rhs.z;
    return this;
  }
  divScalar(scalar) {
    this.x /= scalar;
    this.y /= scalar;
    this.z /= scalar;
    return this;
  }
  distance(rhs) {
    const x = this.x - rhs.x;
    const y = this.y - rhs.y;
    const z = this.z - rhs.z;
    return Math.sqrt(x * x + y * y + z * z);
  }
  distanceSq(rhs) {
    const x = this.x - rhs.x;
    const y = this.y - rhs.y;
    const z = this.z - rhs.z;
    return x * x + y * y + z * z;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  equals(rhs) {
    return this.x === rhs.x && this.y === rhs.y && this.z === rhs.z;
  }
  equalsApprox(rhs, epsilon = 1e-6) {
    return Math.abs(this.x - rhs.x) < epsilon && Math.abs(this.y - rhs.y) < epsilon && Math.abs(this.z - rhs.z) < epsilon;
  }
  floor(src = this) {
    this.x = Math.floor(src.x);
    this.y = Math.floor(src.y);
    this.z = Math.floor(src.z);
    return this;
  }
  ceil(src = this) {
    this.x = Math.ceil(src.x);
    this.y = Math.ceil(src.y);
    this.z = Math.ceil(src.z);
    return this;
  }
  round(src = this) {
    this.x = Math.round(src.x);
    this.y = Math.round(src.y);
    this.z = Math.round(src.z);
    return this;
  }
  /** Component-wise minimum with `rhs`. */
  min(rhs) {
    if (rhs.x < this.x) this.x = rhs.x;
    if (rhs.y < this.y) this.y = rhs.y;
    if (rhs.z < this.z) this.z = rhs.z;
    return this;
  }
  /** Component-wise maximum with `rhs`. */
  max(rhs) {
    if (rhs.x > this.x) this.x = rhs.x;
    if (rhs.y > this.y) this.y = rhs.y;
    if (rhs.z > this.z) this.z = rhs.z;
    return this;
  }
  /** Project this onto `rhs`. */
  project(rhs) {
    const aDotB = this.x * rhs.x + this.y * rhs.y + this.z * rhs.z;
    const bDotB = rhs.x * rhs.x + rhs.y * rhs.y + rhs.z * rhs.z;
    const s = aDotB / bDotB;
    this.x = rhs.x * s;
    this.y = rhs.y * s;
    this.z = rhs.z * s;
    return this;
  }
  /** Read three numbers from `arr` at `offset`; missing ones keep their value. */
  fromArray(arr, offset = 0) {
    this.x = arr[offset] ?? this.x;
    this.y = arr[offset + 1] ?? this.y;
    this.z = arr[offset + 2] ?? this.z;
    return this;
  }
  toArray(arr = [], offset = 0) {
    arr[offset] = this.x;
    arr[offset + 1] = this.y;
    arr[offset + 2] = this.z;
    return arr;
  }
  toString() {
    return `[${this.x}, ${this.y}, ${this.z}]`;
  }
  static ZERO = Object.freeze(new _Vec3(0, 0, 0));
  static HALF = Object.freeze(new _Vec3(0.5, 0.5, 0.5));
  static ONE = Object.freeze(new _Vec3(1, 1, 1));
  static UP = Object.freeze(new _Vec3(0, 1, 0));
  static DOWN = Object.freeze(new _Vec3(0, -1, 0));
  static RIGHT = Object.freeze(new _Vec3(1, 0, 0));
  static LEFT = Object.freeze(new _Vec3(-1, 0, 0));
  static FORWARD = Object.freeze(new _Vec3(0, 0, -1));
  static BACK = Object.freeze(new _Vec3(0, 0, 1));
};
var Quat = class _Quat {
  x;
  y;
  z;
  w;
  /** Four numbers, or one array-like of four. */
  constructor(x = 0, y = 0, z = 0, w = 1) {
    if (typeof x !== "number" && x.length === 4) {
      this.x = x[0];
      this.y = x[1];
      this.z = x[2];
      this.w = x[3];
    } else {
      this.x = x;
      this.y = y;
      this.z = z;
      this.w = w;
    }
  }
  set(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }
  copy(rhs) {
    this.x = rhs.x;
    this.y = rhs.y;
    this.z = rhs.z;
    this.w = rhs.w;
    return this;
  }
  clone() {
    return new _Quat(this.x, this.y, this.z, this.w);
  }
  /** Conjugate `src` (default: this) into this. */
  conjugate(src = this) {
    this.x = src.x * -1;
    this.y = src.y * -1;
    this.z = src.z * -1;
    this.w = src.w;
    return this;
  }
  dot(other) {
    return this.x * other.x + this.y * other.y + this.z * other.z + this.w * other.w;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
  }
  /** `this = src * scalar`, `src` defaulting to this. */
  mulScalar(scalar, src = this) {
    this.x = src.x * scalar;
    this.y = src.y * scalar;
    this.z = src.z * scalar;
    this.w = src.w * scalar;
    return this;
  }
  /** Normalize `src` (default: this) into this; a zero quaternion becomes the identity. */
  normalize(src = this) {
    let len = src.length();
    if (len === 0) {
      this.x = this.y = this.z = 0;
      this.w = 1;
    } else {
      len = 1 / len;
      this.x = src.x * len;
      this.y = src.y * len;
      this.z = src.z * len;
      this.w = src.w * len;
    }
    return this;
  }
  /** `this = lhs * rhs`. Safe when `this` aliases either operand. */
  mul2(lhs, rhs) {
    const q1x = lhs.x, q1y = lhs.y, q1z = lhs.z, q1w = lhs.w;
    const q2x = rhs.x, q2y = rhs.y, q2z = rhs.z, q2w = rhs.w;
    this.x = q1w * q2x + q1x * q2w + q1y * q2z - q1z * q2y;
    this.y = q1w * q2y + q1y * q2w + q1z * q2x - q1x * q2z;
    this.z = q1w * q2z + q1z * q2w + q1x * q2y - q1y * q2x;
    this.w = q1w * q2w - q1x * q2x - q1y * q2y - q1z * q2z;
    return this;
  }
  mul(rhs) {
    return this.mul2(this, rhs);
  }
  slerp(lhs, rhs, alpha) {
    const lx = lhs.x, ly = lhs.y, lz = lhs.z, lw = lhs.w;
    let rx = rhs.x, ry = rhs.y, rz = rhs.z, rw = rhs.w;
    let cosHalfTheta = lw * rw + lx * rx + ly * ry + lz * rz;
    if (cosHalfTheta < 0) {
      rw = -rw;
      rx = -rx;
      ry = -ry;
      rz = -rz;
      cosHalfTheta = -cosHalfTheta;
    }
    if (Math.abs(cosHalfTheta) >= 1) {
      this.w = lw;
      this.x = lx;
      this.y = ly;
      this.z = lz;
      return this;
    }
    const halfTheta = Math.acos(cosHalfTheta);
    const sinHalfTheta = Math.sqrt(1 - cosHalfTheta * cosHalfTheta);
    if (Math.abs(sinHalfTheta) < 1e-3) {
      this.w = lw * 0.5 + rw * 0.5;
      this.x = lx * 0.5 + rx * 0.5;
      this.y = ly * 0.5 + ry * 0.5;
      this.z = lz * 0.5 + rz * 0.5;
      return this;
    }
    const ratioA = Math.sin((1 - alpha) * halfTheta) / sinHalfTheta;
    const ratioB = Math.sin(alpha * halfTheta) / sinHalfTheta;
    this.w = lw * ratioA + rw * ratioB;
    this.x = lx * ratioA + rx * ratioB;
    this.y = ly * ratioA + ry * ratioB;
    this.z = lz * ratioA + rz * ratioB;
    return this;
  }
  /** Rotate `vec` by this quaternion. */
  transformVector(vec, res = new Vec3()) {
    const x = vec.x, y = vec.y, z = vec.z;
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    res.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    res.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    res.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return res;
  }
  /** Rotation of the upper 3x3 of `m`, with any scale (and a mirror) divided out. */
  setFromMat4(m) {
    const d = m.data;
    let m00 = d[0], m01 = d[1], m02 = d[2];
    let m10 = d[4], m11 = d[5], m12 = d[6];
    let m20 = d[8], m21 = d[9], m22 = d[10];
    const det = m00 * (m11 * m22 - m12 * m21) - m01 * (m10 * m22 - m12 * m20) + m02 * (m10 * m21 - m11 * m20);
    if (det < 0) {
      m00 = -m00;
      m01 = -m01;
      m02 = -m02;
    }
    let l;
    l = m00 * m00 + m01 * m01 + m02 * m02;
    if (l === 0) return this.set(0, 0, 0, 1);
    l = 1 / Math.sqrt(l);
    m00 *= l;
    m01 *= l;
    m02 *= l;
    l = m10 * m10 + m11 * m11 + m12 * m12;
    if (l === 0) return this.set(0, 0, 0, 1);
    l = 1 / Math.sqrt(l);
    m10 *= l;
    m11 *= l;
    m12 *= l;
    l = m20 * m20 + m21 * m21 + m22 * m22;
    if (l === 0) return this.set(0, 0, 0, 1);
    l = 1 / Math.sqrt(l);
    m20 *= l;
    m21 *= l;
    m22 *= l;
    if (m22 < 0) {
      if (m00 > m11) {
        this.set(1 + m00 - m11 - m22, m01 + m10, m20 + m02, m12 - m21);
      } else {
        this.set(m01 + m10, 1 - m00 + m11 - m22, m12 + m21, m20 - m02);
      }
    } else {
      if (m00 < -m11) {
        this.set(m20 + m02, m12 + m21, 1 - m00 - m11 + m22, m01 - m10);
      } else {
        this.set(m12 - m21, m20 - m02, m01 - m10, 1 + m00 + m11 + m22);
      }
    }
    return this.mulScalar(1 / this.length());
  }
  // The rest of PlayCanvas's Quat, which the rig does not use.
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }
  /** The inverse of `src` (default: this), into this. */
  invert(src = this) {
    return this.conjugate(src).normalize();
  }
  /** Normalized linear blend from `lhs` to `rhs`, taking the short way round. */
  lerp(lhs, rhs, alpha) {
    const omt = (1 - alpha) * (lhs.dot(rhs) < 0 ? -1 : 1);
    this.x = lhs.x * omt + rhs.x * alpha;
    this.y = lhs.y * omt + rhs.y * alpha;
    this.z = lhs.z * omt + rhs.z * alpha;
    this.w = lhs.w * omt + rhs.w * alpha;
    return this.normalize();
  }
  equals(rhs) {
    return this.x === rhs.x && this.y === rhs.y && this.z === rhs.z && this.w === rhs.w;
  }
  equalsApprox(rhs, epsilon = 1e-6) {
    return Math.abs(this.x - rhs.x) < epsilon && Math.abs(this.y - rhs.y) < epsilon && Math.abs(this.z - rhs.z) < epsilon && Math.abs(this.w - rhs.w) < epsilon;
  }
  /** A rotation of `angle` degrees about the unit vector `axis`. */
  setFromAxisAngle(axis, angle) {
    angle *= 0.5 * DEG_TO_RAD;
    const sa = Math.sin(angle);
    const ca = Math.cos(angle);
    this.x = sa * axis.x;
    this.y = sa * axis.y;
    this.z = sa * axis.z;
    this.w = ca;
    return this;
  }
  /**
   * Write this rotation's axis into `axis` and return its angle in degrees.
   * The axis is flipped to have no negative component where it can be, the
   * angle with it.
   */
  getAxisAngle(axis) {
    let rad = Math.acos(this.w) * 2;
    const s = Math.sin(rad / 2);
    if (s !== 0) {
      axis.x = this.x / s;
      axis.y = this.y / s;
      axis.z = this.z / s;
      if (axis.x < 0 || axis.y < 0 || axis.z < 0) {
        axis.x *= -1;
        axis.y *= -1;
        axis.z *= -1;
        rad *= -1;
      }
    } else {
      axis.x = 1;
      axis.y = 0;
      axis.z = 0;
    }
    return rad * RAD_TO_DEG;
  }
  /** From Euler angles in degrees, applied X, then Y, then Z (as PlayCanvas). */
  setFromEulerAngles(ex, ey = 0, ez = 0) {
    if (ex instanceof Vec3) {
      ey = ex.y;
      ez = ex.z;
      ex = ex.x;
    }
    const halfToRad = 0.5 * DEG_TO_RAD;
    ex *= halfToRad;
    ey *= halfToRad;
    ez *= halfToRad;
    const sx = Math.sin(ex);
    const cx = Math.cos(ex);
    const sy = Math.sin(ey);
    const cy = Math.cos(ey);
    const sz = Math.sin(ez);
    const cz = Math.cos(ez);
    this.x = sx * cy * cz - cx * sy * sz;
    this.y = cx * sy * cz + sx * cy * sz;
    this.z = cx * cy * sz - sx * sy * cz;
    this.w = cx * cy * cz + sx * sy * sz;
    return this;
  }
  /** This rotation as Euler angles in degrees (see {@link setFromEulerAngles}). */
  getEulerAngles(eulers = new Vec3()) {
    let x, y, z;
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    const a2 = 2 * (qw * qy - qx * qz);
    if (a2 <= -0.99999) {
      x = 2 * Math.atan2(qx, qw);
      y = -Math.PI / 2;
      z = 0;
    } else if (a2 >= 0.99999) {
      x = 2 * Math.atan2(qx, qw);
      y = Math.PI / 2;
      z = 0;
    } else {
      x = Math.atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qx * qx + qy * qy));
      y = Math.asin(a2);
      z = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
    }
    return eulers.set(x, y, z).mulScalar(RAD_TO_DEG);
  }
  /** The shortest rotation taking unit vector `from` to unit vector `to`. */
  setFromDirections(from, to) {
    const dotProduct = 1 + from.dot(to);
    if (dotProduct < Number.EPSILON) {
      if (Math.abs(from.x) > Math.abs(from.y)) {
        this.x = -from.z;
        this.y = 0;
        this.z = from.x;
        this.w = 0;
      } else {
        this.x = 0;
        this.y = -from.z;
        this.z = from.y;
        this.w = 0;
      }
    } else {
      this.x = from.y * to.z - from.z * to.y;
      this.y = from.z * to.x - from.x * to.z;
      this.z = from.x * to.y - from.y * to.x;
      this.w = dotProduct;
    }
    return this.normalize();
  }
  /** Read four numbers from `arr` at `offset`; missing ones keep their value. */
  fromArray(arr, offset = 0) {
    this.x = arr[offset] ?? this.x;
    this.y = arr[offset + 1] ?? this.y;
    this.z = arr[offset + 2] ?? this.z;
    this.w = arr[offset + 3] ?? this.w;
    return this;
  }
  toArray(arr = [], offset = 0) {
    arr[offset] = this.x;
    arr[offset + 1] = this.y;
    arr[offset + 2] = this.z;
    arr[offset + 3] = this.w;
    return arr;
  }
  toString() {
    return `[${this.x}, ${this.y}, ${this.z}, ${this.w}]`;
  }
  static IDENTITY = Object.freeze(new _Quat(0, 0, 0, 1));
  static ZERO = Object.freeze(new _Quat(0, 0, 0, 0));
};
var _x = new Vec3();
var _y = new Vec3();
var _z = new Vec3();
var _scale = new Vec3();
var Mat4 = class _Mat4 {
  data;
  constructor() {
    const data = new Float32Array(16);
    data[0] = data[5] = data[10] = data[15] = 1;
    this.data = data;
  }
  copy(rhs) {
    this.data.set(rhs.data);
    return this;
  }
  clone() {
    return new _Mat4().copy(this);
  }
  setIdentity() {
    const m = this.data;
    m.fill(0);
    m[0] = m[5] = m[10] = m[15] = 1;
    return this;
  }
  /** Copy from any 16-element column-major source (e.g. `THREE.Matrix4.elements`). */
  setFromArray(src) {
    const m = this.data;
    for (let i = 0; i < 16; i++) m[i] = src[i];
    return this;
  }
  setTRS(t, r, s) {
    const qx = r.x, qy = r.y, qz = r.z, qw = r.w;
    const sx = s.x, sy = s.y, sz = s.z;
    const x2 = qx + qx;
    const y2 = qy + qy;
    const z2 = qz + qz;
    const xx = qx * x2;
    const xy = qx * y2;
    const xz = qx * z2;
    const yy = qy * y2;
    const yz = qy * z2;
    const zz = qz * z2;
    const wx = qw * x2;
    const wy = qw * y2;
    const wz = qw * z2;
    const m = this.data;
    m[0] = (1 - (yy + zz)) * sx;
    m[1] = (xy + wz) * sx;
    m[2] = (xz - wy) * sx;
    m[3] = 0;
    m[4] = (xy - wz) * sy;
    m[5] = (1 - (xx + zz)) * sy;
    m[6] = (yz + wx) * sy;
    m[7] = 0;
    m[8] = (xz + wy) * sz;
    m[9] = (yz - wx) * sz;
    m[10] = (1 - (xx + yy)) * sz;
    m[11] = 0;
    m[12] = t.x;
    m[13] = t.y;
    m[14] = t.z;
    m[15] = 1;
    return this;
  }
  /** `this = lhs * rhs`. Safe when `this` aliases either operand. */
  mul2(lhs, rhs) {
    const a = lhs.data;
    const b = rhs.data;
    const r = this.data;
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    let b0, b1, b2, b3;
    b0 = b[0];
    b1 = b[1];
    b2 = b[2];
    b3 = b[3];
    r[0] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    r[1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    r[2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    r[3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    b0 = b[4];
    b1 = b[5];
    b2 = b[6];
    b3 = b[7];
    r[4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    r[5] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    r[6] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    r[7] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    b0 = b[8];
    b1 = b[9];
    b2 = b[10];
    b3 = b[11];
    r[8] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    r[9] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    r[10] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    r[11] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    b0 = b[12];
    b1 = b[13];
    b2 = b[14];
    b3 = b[15];
    r[12] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    r[13] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    r[14] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    r[15] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
    return this;
  }
  mul(rhs) {
    return this.mul2(this, rhs);
  }
  /** The inverse of `src` (default: this), into this. A singular matrix gives the identity. */
  invert(src = this) {
    const s = src.data;
    const a00 = s[0], a01 = s[1], a02 = s[2], a03 = s[3];
    const a10 = s[4], a11 = s[5], a12 = s[6], a13 = s[7];
    const a20 = s[8], a21 = s[9], a22 = s[10], a23 = s[11];
    const a30 = s[12], a31 = s[13], a32 = s[14], a33 = s[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (det === 0) {
      this.setIdentity();
    } else {
      const invDet = 1 / det;
      const t = this.data;
      t[0] = (a11 * b11 - a12 * b10 + a13 * b09) * invDet;
      t[1] = (-a01 * b11 + a02 * b10 - a03 * b09) * invDet;
      t[2] = (a31 * b05 - a32 * b04 + a33 * b03) * invDet;
      t[3] = (-a21 * b05 + a22 * b04 - a23 * b03) * invDet;
      t[4] = (-a10 * b11 + a12 * b08 - a13 * b07) * invDet;
      t[5] = (a00 * b11 - a02 * b08 + a03 * b07) * invDet;
      t[6] = (-a30 * b05 + a32 * b02 - a33 * b01) * invDet;
      t[7] = (a20 * b05 - a22 * b02 + a23 * b01) * invDet;
      t[8] = (a10 * b10 - a11 * b08 + a13 * b06) * invDet;
      t[9] = (-a00 * b10 + a01 * b08 - a03 * b06) * invDet;
      t[10] = (a30 * b04 - a31 * b02 + a33 * b00) * invDet;
      t[11] = (-a20 * b04 + a21 * b02 - a23 * b00) * invDet;
      t[12] = (-a10 * b09 + a11 * b07 - a12 * b06) * invDet;
      t[13] = (a00 * b09 - a01 * b07 + a02 * b06) * invDet;
      t[14] = (-a30 * b03 + a31 * b01 - a32 * b00) * invDet;
      t[15] = (a20 * b03 - a21 * b01 + a22 * b00) * invDet;
    }
    return this;
  }
  getTranslation(t = new Vec3()) {
    return t.set(this.data[12], this.data[13], this.data[14]);
  }
  getScale(scale = new Vec3()) {
    const d = this.data;
    return scale.set(
      Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]),
      Math.sqrt(d[4] * d[4] + d[5] * d[5] + d[6] * d[6]),
      Math.sqrt(d[8] * d[8] + d[9] * d[9] + d[10] * d[10])
    );
  }
  // The rest of PlayCanvas's Mat4, which the rig does not use.
  /** Copy 16 column-major numbers in; {@link setFromArray} under PlayCanvas's name. */
  set(src) {
    return this.setFromArray(src);
  }
  add2(lhs, rhs) {
    const a = lhs.data, b = rhs.data, r = this.data;
    for (let i = 0; i < 16; i++) r[i] = a[i] + b[i];
    return this;
  }
  add(rhs) {
    return this.add2(this, rhs);
  }
  equals(rhs) {
    const l = this.data, r = rhs.data;
    for (let i = 0; i < 16; i++) if (l[i] !== r[i]) return false;
    return true;
  }
  isIdentity() {
    const m = this.data;
    return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 0 && m[4] === 0 && m[5] === 1 && m[6] === 0 && m[7] === 0 && m[8] === 0 && m[9] === 0 && m[10] === 1 && m[11] === 0 && m[12] === 0 && m[13] === 0 && m[14] === 0 && m[15] === 1;
  }
  /** `this = lhs * rhs` for affine matrices (the bottom rows taken as 0 0 0 1). */
  mulAffine2(lhs, rhs) {
    const a = lhs.data, b = rhs.data, r = this.data;
    const a00 = a[0], a01 = a[1], a02 = a[2];
    const a10 = a[4], a11 = a[5], a12 = a[6];
    const a20 = a[8], a21 = a[9], a22 = a[10];
    const a30 = a[12], a31 = a[13], a32 = a[14];
    let b0, b1, b2;
    b0 = b[0];
    b1 = b[1];
    b2 = b[2];
    r[0] = a00 * b0 + a10 * b1 + a20 * b2;
    r[1] = a01 * b0 + a11 * b1 + a21 * b2;
    r[2] = a02 * b0 + a12 * b1 + a22 * b2;
    r[3] = 0;
    b0 = b[4];
    b1 = b[5];
    b2 = b[6];
    r[4] = a00 * b0 + a10 * b1 + a20 * b2;
    r[5] = a01 * b0 + a11 * b1 + a21 * b2;
    r[6] = a02 * b0 + a12 * b1 + a22 * b2;
    r[7] = 0;
    b0 = b[8];
    b1 = b[9];
    b2 = b[10];
    r[8] = a00 * b0 + a10 * b1 + a20 * b2;
    r[9] = a01 * b0 + a11 * b1 + a21 * b2;
    r[10] = a02 * b0 + a12 * b1 + a22 * b2;
    r[11] = 0;
    b0 = b[12];
    b1 = b[13];
    b2 = b[14];
    r[12] = a00 * b0 + a10 * b1 + a20 * b2 + a30;
    r[13] = a01 * b0 + a11 * b1 + a21 * b2 + a31;
    r[14] = a02 * b0 + a12 * b1 + a22 * b2 + a32;
    r[15] = 1;
    return this;
  }
  /** `vec` as a point (w = 1) through this matrix. */
  transformPoint(vec, res = new Vec3()) {
    const m = this.data;
    const { x, y, z } = vec;
    res.x = x * m[0] + y * m[4] + z * m[8] + m[12];
    res.y = x * m[1] + y * m[5] + z * m[9] + m[13];
    res.z = x * m[2] + y * m[6] + z * m[10] + m[14];
    return res;
  }
  /** `vec` as a direction (w = 0) through this matrix. */
  transformVector(vec, res = new Vec3()) {
    const m = this.data;
    const { x, y, z } = vec;
    res.x = x * m[0] + y * m[4] + z * m[8];
    res.y = x * m[1] + y * m[5] + z * m[9];
    res.z = x * m[2] + y * m[6] + z * m[10];
    return res;
  }
  transformVec4(vec, res = { x: 0, y: 0, z: 0, w: 0 }) {
    const m = this.data;
    const { x, y, z, w } = vec;
    res.x = x * m[0] + y * m[4] + z * m[8] + w * m[12];
    res.y = x * m[1] + y * m[5] + z * m[9] + w * m[13];
    res.z = x * m[2] + y * m[6] + z * m[10] + w * m[14];
    res.w = x * m[3] + y * m[7] + z * m[11] + w * m[15];
    return res;
  }
  /** A transform at `position` whose -Z looks at `target`, with `up` as near up as it can be. */
  setLookAt(position, target, up) {
    _z.sub2(position, target).normalize();
    _y.copy(up).normalize();
    _x.cross(_y, _z).normalize();
    _y.cross(_z, _x);
    const r = this.data;
    r[0] = _x.x;
    r[1] = _x.y;
    r[2] = _x.z;
    r[3] = 0;
    r[4] = _y.x;
    r[5] = _y.y;
    r[6] = _y.z;
    r[7] = 0;
    r[8] = _z.x;
    r[9] = _z.y;
    r[10] = _z.z;
    r[11] = 0;
    r[12] = position.x;
    r[13] = position.y;
    r[14] = position.z;
    r[15] = 1;
    return this;
  }
  setFrustum(left, right, bottom, top, znear, zfar) {
    const temp1 = 2 * znear;
    const temp2 = right - left;
    const temp3 = top - bottom;
    const temp4 = zfar - znear;
    const r = this.data;
    r[0] = temp1 / temp2;
    r[1] = 0;
    r[2] = 0;
    r[3] = 0;
    r[4] = 0;
    r[5] = temp1 / temp3;
    r[6] = 0;
    r[7] = 0;
    r[8] = (right + left) / temp2;
    r[9] = (top + bottom) / temp3;
    r[10] = (-zfar - znear) / temp4;
    r[11] = -1;
    r[12] = 0;
    r[13] = 0;
    r[14] = -temp1 * zfar / temp4;
    r[15] = 0;
    return this;
  }
  /** `fov` in degrees: vertical, or horizontal when `fovIsHorizontal`. */
  setPerspective(fov, aspect, znear, zfar, fovIsHorizontal = false) {
    let halfX, halfY;
    if (fovIsHorizontal) {
      halfX = znear * Math.tan(fov * Math.PI / 360);
      halfY = halfX / aspect;
    } else {
      halfY = znear * Math.tan(fov * Math.PI / 360);
      halfX = halfY * aspect;
    }
    return this.setFrustum(-halfX, halfX, -halfY, halfY, znear, zfar);
  }
  setOrtho(left, right, bottom, top, near, far) {
    const r = this.data;
    r[0] = 2 / (right - left);
    r[1] = 0;
    r[2] = 0;
    r[3] = 0;
    r[4] = 0;
    r[5] = 2 / (top - bottom);
    r[6] = 0;
    r[7] = 0;
    r[8] = 0;
    r[9] = 0;
    r[10] = -2 / (far - near);
    r[11] = 0;
    r[12] = -(right + left) / (right - left);
    r[13] = -(top + bottom) / (top - bottom);
    r[14] = -(far + near) / (far - near);
    r[15] = 1;
    return this;
  }
  /** A rotation of `angle` degrees about the unit vector `axis`. */
  setFromAxisAngle(axis, angle) {
    angle *= DEG_TO_RAD;
    const { x, y, z } = axis;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    const tx = t * x;
    const ty = t * y;
    const m = this.data;
    m[0] = tx * x + c;
    m[1] = tx * y + s * z;
    m[2] = tx * z - s * y;
    m[3] = 0;
    m[4] = tx * y - s * z;
    m[5] = ty * y + c;
    m[6] = ty * z + s * x;
    m[7] = 0;
    m[8] = tx * z + s * y;
    m[9] = ty * z - x * s;
    m[10] = t * z * z + c;
    m[11] = 0;
    m[12] = 0;
    m[13] = 0;
    m[14] = 0;
    m[15] = 1;
    return this;
  }
  setTranslate(x, y, z) {
    const m = this.data;
    m[0] = 1;
    m[1] = 0;
    m[2] = 0;
    m[3] = 0;
    m[4] = 0;
    m[5] = 1;
    m[6] = 0;
    m[7] = 0;
    m[8] = 0;
    m[9] = 0;
    m[10] = 1;
    m[11] = 0;
    m[12] = x;
    m[13] = y;
    m[14] = z;
    m[15] = 1;
    return this;
  }
  setScale(x, y, z) {
    const m = this.data;
    m[0] = x;
    m[1] = 0;
    m[2] = 0;
    m[3] = 0;
    m[4] = 0;
    m[5] = y;
    m[6] = 0;
    m[7] = 0;
    m[8] = 0;
    m[9] = 0;
    m[10] = z;
    m[11] = 0;
    m[12] = 0;
    m[13] = 0;
    m[14] = 0;
    m[15] = 1;
    return this;
  }
  setViewport(x, y, width2, height) {
    const m = this.data;
    m[0] = width2 * 0.5;
    m[1] = 0;
    m[2] = 0;
    m[3] = 0;
    m[4] = 0;
    m[5] = height * 0.5;
    m[6] = 0;
    m[7] = 0;
    m[8] = 0;
    m[9] = 0;
    m[10] = 0.5;
    m[11] = 0;
    m[12] = x + width2 * 0.5;
    m[13] = y + height * 0.5;
    m[14] = 0.5;
    m[15] = 1;
    return this;
  }
  /** Reflection about the plane `normal · p = distance`. */
  setReflection(normal, distance) {
    const a = normal.x, b = normal.y, c = normal.z;
    const m = this.data;
    m[0] = 1 - 2 * a * a;
    m[1] = -2 * a * b;
    m[2] = -2 * a * c;
    m[3] = 0;
    m[4] = -2 * a * b;
    m[5] = 1 - 2 * b * b;
    m[6] = -2 * b * c;
    m[7] = 0;
    m[8] = -2 * a * c;
    m[9] = -2 * b * c;
    m[10] = 1 - 2 * c * c;
    m[11] = 0;
    m[12] = -2 * a * distance;
    m[13] = -2 * b * distance;
    m[14] = -2 * c * distance;
    m[15] = 1;
    return this;
  }
  /** The transpose of `src` (default: this), into this. */
  transpose(src = this) {
    const s = src.data;
    const t = this.data;
    if (s === t) {
      let tmp;
      tmp = s[1];
      t[1] = s[4];
      t[4] = tmp;
      tmp = s[2];
      t[2] = s[8];
      t[8] = tmp;
      tmp = s[3];
      t[3] = s[12];
      t[12] = tmp;
      tmp = s[6];
      t[6] = s[9];
      t[9] = tmp;
      tmp = s[7];
      t[7] = s[13];
      t[13] = tmp;
      tmp = s[11];
      t[11] = s[14];
      t[14] = tmp;
    } else {
      t[0] = s[0];
      t[1] = s[4];
      t[2] = s[8];
      t[3] = s[12];
      t[4] = s[1];
      t[5] = s[5];
      t[6] = s[9];
      t[7] = s[13];
      t[8] = s[2];
      t[9] = s[6];
      t[10] = s[10];
      t[11] = s[14];
      t[12] = s[3];
      t[13] = s[7];
      t[14] = s[11];
      t[15] = s[15];
    }
    return this;
  }
  /** The X axis (first column). */
  getX(x = new Vec3()) {
    return x.set(this.data[0], this.data[1], this.data[2]);
  }
  /** The Y axis (second column). */
  getY(y = new Vec3()) {
    return y.set(this.data[4], this.data[5], this.data[6]);
  }
  /** The Z axis (third column). */
  getZ(z = new Vec3()) {
    return z.set(this.data[8], this.data[9], this.data[10]);
  }
  /** `-1` when the axes are mirrored, else `1`. */
  get scaleSign() {
    this.getX(_x);
    this.getY(_y);
    this.getZ(_z);
    _x.cross(_x, _y);
    return _x.dot(_z) < 0 ? -1 : 1;
  }
  /** A rotation from Euler angles in degrees (see {@link Quat.setFromEulerAngles}). */
  setFromEulerAngles(ex, ey, ez) {
    ex *= DEG_TO_RAD;
    ey *= DEG_TO_RAD;
    ez *= DEG_TO_RAD;
    const s1 = Math.sin(-ex);
    const c1 = Math.cos(-ex);
    const s2 = Math.sin(-ey);
    const c2 = Math.cos(-ey);
    const s3 = Math.sin(-ez);
    const c3 = Math.cos(-ez);
    const m = this.data;
    m[0] = c2 * c3;
    m[1] = -c2 * s3;
    m[2] = s2;
    m[3] = 0;
    m[4] = c1 * s3 + c3 * s1 * s2;
    m[5] = c1 * c3 - s1 * s2 * s3;
    m[6] = -c2 * s1;
    m[7] = 0;
    m[8] = s1 * s3 - c1 * c3 * s2;
    m[9] = c3 * s1 + c1 * s2 * s3;
    m[10] = c1 * c2;
    m[11] = 0;
    m[12] = 0;
    m[13] = 0;
    m[14] = 0;
    m[15] = 1;
    return this;
  }
  /** The rotation as Euler angles in degrees, with any scale divided out. */
  getEulerAngles(eulers = new Vec3()) {
    this.getScale(_scale);
    const sx = _scale.x, sy = _scale.y, sz = _scale.z;
    if (sx === 0 || sy === 0 || sz === 0) return eulers.set(0, 0, 0);
    const m = this.data;
    const y = Math.asin(-m[2] / sx);
    const halfPi = Math.PI * 0.5;
    let x, z;
    if (y < halfPi) {
      if (y > -halfPi) {
        x = Math.atan2(m[6] / sy, m[10] / sz);
        z = Math.atan2(m[1] / sx, m[0] / sx);
      } else {
        z = 0;
        x = -Math.atan2(m[4] / sy, m[5] / sy);
      }
    } else {
      z = 0;
      x = Math.atan2(m[4] / sy, m[5] / sy);
    }
    return eulers.set(x, y, z).mulScalar(RAD_TO_DEG);
  }
  toString() {
    return `[${this.data.join(", ")}]`;
  }
  static IDENTITY = Object.freeze(new _Mat4());
  static ZERO = Object.freeze(new _Mat4().set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
};

// src/loader/skeleton/skeleton-data.ts
var BONE_NAMES = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "spine_04", "spine_05", "neck_01", "neck_02", "head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "pinky_metacarpal_l", "pinky_01_l", "pinky_02_l", "pinky_03_l", "ring_metacarpal_l", "ring_01_l", "ring_02_l", "ring_03_l", "thumb_01_l", "thumb_02_l", "thumb_03_l", "middle_metacarpal_l", "middle_01_l", "middle_02_l", "middle_03_l", "index_metacarpal_l", "index_01_l", "index_02_l", "index_03_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "pinky_metacarpal_r", "pinky_01_r", "pinky_02_r", "pinky_03_r", "ring_metacarpal_r", "ring_01_r", "ring_02_r", "ring_03_r", "thumb_01_r", "thumb_02_r", "thumb_03_r", "middle_metacarpal_r", "middle_01_r", "middle_02_r", "middle_03_r", "index_metacarpal_r", "index_01_r", "index_02_r", "index_03_r", "thigh_r", "calf_r", "foot_r", "ball_r", "littletoe_01_r", "littletoe_02_r", "ringtoe_01_r", "ringtoe_02_r", "middletoe_01_r", "middletoe_02_r", "bigtoe_01_r", "bigtoe_02_r", "indextoe_01_r", "indextoe_02_r", "calf_twist_01_r", "thigh_l", "calf_l", "foot_l", "ball_l", "indextoe_01_l", "indextoe_02_l", "bigtoe_01_l", "bigtoe_02_l", "littletoe_01_l", "littletoe_02_l", "middletoe_01_l", "middletoe_02_l", "ringtoe_01_l", "ringtoe_02_l", "calf_twist_01_l"];
var SKELETON_1185_NAMES = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "spine_04", "spine_05", "neck_01", "neck_02", "head", "clavicle_l", "upperarm_l", "upperarm_correctiveRoot_l", "upperarm_bck_l", "upperarm_fwd_l", "upperarm_in_l", "upperarm_out_l", "lowerarm_l", "hand_l", "pinky_metacarpal_l", "pinky_01_l", "pinky_02_l", "pinky_03_l", "pinky_03_bulge_l", "pinky_03_half_l", "pinky_03_in_l", "pinky_02_dip_l", "pinky_02_bulge_l", "pinky_02_side_out_l", "pinky_02_side_inn_l", "pinky_02_half_l", "pinky_02_in_l", "pinky_02_pip_l", "pinky_01_palmMid_l", "pinky_01_bulge_l", "pinky_01_side_out_l", "pinky_01_side_inn_l", "pinky_01_half_l", "pinky_01_mcp_l", "pinky_01_palm_l", "pinky_metacarpal_slide_l", "ring_metacarpal_l", "ring_01_l", "ring_02_l", "ring_03_l", "ring_03_bulge_l", "ring_03_half_l", "ring_02_dip_l", "ring_03_in_l", "ring_02_bulge_l", "ring_02_side_out_l", "ring_02_side_inn_l", "ring_02_half_l", "ring_02_in_l", "ring_02_pip_l", "ring_01_palmMid_l", "ring_01_bulge_l", "ring_01_side_out_l", "ring_01_side_inn_l", "ring_01_half_l", "ring_01_mcp_l", "ring_01_palm_l", "ring_metacarpal_slide_l", "thumb_01_l", "thumb_02_l", "thumb_03_l", "thumb_03_bulge_l", "thumb_03_side_out_l", "thumb_03_side_inn_l", "thumb_03_half_l", "thumb_03_pip_l", "thumb_03_in_l", "thumb_02_bulge_l", "thumb_02_side_out_l", "thumb_02_side_inn_l", "thumb_02_half_l", "thumb_02_in_l", "thumb_02_mcp_l", "thumb_01_side_out_l", "thumb_01_side_inn_l", "middle_metacarpal_l", "middle_01_l", "middle_02_l", "middle_03_l", "middle_03_bulge_l", "middle_03_half_l", "middle_03_in_l", "middle_02_dip_l", "middle_02_bulge_l", "middle_02_side_out_l", "middle_02_side_inn_l", "middle_02_half_l", "middle_02_pip_l", "middle_02_in_l", "middle_01_palmMid_l", "middle_01_bulge_l", "middle_01_side_out_l", "middle_01_side_inn_l", "middle_01_half_l", "middle_01_mcp_l", "middle_01_palm_l", "middle_metacarpal_slide_l", "index_metacarpal_l", "index_01_l", "index_02_l", "index_03_l", "index_03_bulge_l", "index_03_half_l", "index_02_dip_l", "index_03_in_l", "index_02_bulge_l", "index_02_side_out_l", "index_02_side_inn_l", "index_02_half_l", "index_02_in_l", "index_02_pip_l", "index_01_palmMid_l", "index_01_bulge_l", "index_01_side_out_l", "index_01_side_inn_l", "index_01_half_l", "index_01_mcp_l", "index_01_palm_l", "index_metacarpal_slide_l", "wrist_inner_l", "wrist_outer_l", "lowerarm_twist_02_l", "lowerarm_twist_01_l", "lowerarm_correctiveRoot_l", "lowerarm_in_l", "lowerarm_out_l", "lowerarm_fwd_l", "lowerarm_bck_l", "upperarm_twist_01_l", "upperarm_twistCor_01_l", "upperarm_twist_02_l", "upperarm_tricep_l", "upperarm_bicep_l", "upperarm_twistCor_02_l", "clavicle_out_l", "clavicle_scap_l", "clavicle_r", "upperarm_r", "upperarm_correctiveRoot_r", "upperarm_bck_r", "upperarm_in_r", "upperarm_fwd_r", "upperarm_out_r", "lowerarm_r", "hand_r", "pinky_metacarpal_r", "pinky_01_r", "pinky_02_r", "pinky_03_r", "pinky_03_bulge_r", "pinky_03_half_r", "pinky_03_in_r", "pinky_02_dip_r", "pinky_02_bulge_r", "pinky_02_side_out_r", "pinky_02_side_inn_r", "pinky_02_half_r", "pinky_02_in_r", "pinky_02_pip_r", "pinky_01_palmMid_r", "pinky_01_bulge_r", "pinky_01_side_out_r", "pinky_01_side_inn_r", "pinky_01_half_r", "pinky_01_mcp_r", "pinky_01_palm_r", "pinky_metacarpal_slide_r", "ring_metacarpal_r", "ring_01_r", "ring_02_r", "ring_03_r", "ring_03_bulge_r", "ring_03_half_r", "ring_02_dip_r", "ring_03_in_r", "ring_02_bulge_r", "ring_02_side_out_r", "ring_02_side_inn_r", "ring_02_half_r", "ring_02_in_r", "ring_02_pip_r", "ring_01_palmMid_r", "ring_01_bulge_r", "ring_01_side_out_r", "ring_01_side_inn_r", "ring_01_half_r", "ring_01_mcp_r", "ring_01_palm_r", "ring_metacarpal_slide_r", "thumb_01_r", "thumb_02_r", "thumb_03_r", "thumb_03_bulge_r", "thumb_03_side_out_r", "thumb_03_side_inn_r", "thumb_03_half_r", "thumb_03_pip_r", "thumb_03_in_r", "thumb_02_bulge_r", "thumb_02_side_out_r", "thumb_02_side_inn_r", "thumb_02_half_r", "thumb_02_in_r", "thumb_02_mcp_r", "thumb_01_side_out_r", "thumb_01_side_inn_r", "middle_metacarpal_r", "middle_01_r", "middle_02_r", "middle_03_r", "middle_03_bulge_r", "middle_03_half_r", "middle_03_in_r", "middle_02_dip_r", "middle_02_bulge_r", "middle_02_side_out_r", "middle_02_side_inn_r", "middle_02_half_r", "middle_02_pip_r", "middle_02_in_r", "middle_01_palmMid_r", "middle_01_bulge_r", "middle_01_side_out_r", "middle_01_side_inn_r", "middle_01_half_r", "middle_01_mcp_r", "middle_01_palm_r", "middle_metacarpal_slide_r", "index_metacarpal_r", "index_01_r", "index_02_r", "index_03_r", "index_03_bulge_r", "index_03_half_r", "index_02_dip_r", "index_03_in_r", "index_02_bulge_r", "index_02_side_out_r", "index_02_side_inn_r", "index_02_half_r", "index_02_in_r", "index_02_pip_r", "index_01_palmMid_r", "index_01_bulge_r", "index_01_side_out_r", "index_01_side_inn_r", "index_01_half_r", "index_01_mcp_r", "index_01_palm_r", "index_metacarpal_slide_r", "wrist_inner_r", "wrist_outer_r", "lowerarm_twist_02_r", "lowerarm_twist_01_r", "lowerarm_correctiveRoot_r", "lowerarm_out_r", "lowerarm_in_r", "lowerarm_fwd_r", "lowerarm_bck_r", "upperarm_twist_01_r", "upperarm_twistCor_01_r", "upperarm_twist_02_r", "upperarm_tricep_r", "upperarm_bicep_r", "upperarm_twistCor_02_r", "clavicle_out_r", "clavicle_scap_r", "clavicle_pec_r", "spine_04_latissimus_l", "spine_04_latissimus_r", "clavicle_pec_l", "thigh_r", "calf_r", "foot_r", "ball_r", "littletoe_01_r", "littletoe_02_r", "ringtoe_01_r", "ringtoe_02_r", "middletoe_01_r", "middletoe_02_r", "bigtoe_01_r", "bigtoe_02_r", "indextoe_01_r", "indextoe_02_r", "ankle_bck_r", "ankle_fwd_r", "calf_twist_02_r", "calf_twistCor_02_r", "calf_twist_01_r", "calf_correctiveRoot_r", "calf_kneeBack_r", "calf_knee_r", "thigh_twist_01_r", "thigh_twistCor_01_r", "thigh_twist_02_r", "thigh_twistCor_02_r", "thigh_correctiveRoot_r", "thigh_fwd_r", "thigh_bck_r", "thigh_out_r", "thigh_in_r", "thigh_bck_lwr_r", "thigh_fwd_lwr_r", "thigh_l", "calf_l", "foot_l", "ball_l", "indextoe_01_l", "indextoe_02_l", "bigtoe_01_l", "bigtoe_02_l", "littletoe_01_l", "littletoe_02_l", "middletoe_01_l", "middletoe_02_l", "ringtoe_01_l", "ringtoe_02_l", "ankle_bck_l", "ankle_fwd_l", "calf_twist_02_l", "calf_twistCor_02_l", "calf_twist_01_l", "calf_correctiveRoot_l", "calf_kneeBack_l", "calf_knee_l", "thigh_twist_01_l", "thigh_twistCor_01_l", "thigh_twist_02_l", "thigh_twistCor_02_l", "thigh_correctiveRoot_l", "thigh_bck_l", "thigh_fwd_l", "thigh_out_l", "thigh_bck_lwr_l", "thigh_in_l", "thigh_fwd_lwr_l", "FACIAL_C_Neck1Root", "FACIAL_C_NeckB", "FACIAL_L_NeckB1", "FACIAL_R_NeckB1", "FACIAL_L_NeckB2", "FACIAL_R_NeckB2", "FACIAL_C_12IPV_NeckB1", "FACIAL_C_12IPV_NeckB2", "FACIAL_L_12IPV_NeckB3", "FACIAL_R_12IPV_NeckB3", "FACIAL_L_12IPV_NeckB4", "FACIAL_R_12IPV_NeckB4", "FACIAL_L_12IPV_NeckB5", "FACIAL_R_12IPV_NeckB5", "FACIAL_L_12IPV_NeckB6", "FACIAL_R_12IPV_NeckB6", "FACIAL_L_12IPV_NeckB7", "FACIAL_R_12IPV_NeckB7", "FACIAL_C_NeckBackB", "FACIAL_L_NeckBackB", "FACIAL_R_NeckBackB", "FACIAL_C_12IPV_NeckBackB1", "FACIAL_C_12IPV_NeckBackB2", "FACIAL_L_12IPV_NeckBackB1", "FACIAL_R_12IPV_NeckBackB1", "FACIAL_L_12IPV_NeckBackB2", "FACIAL_R_12IPV_NeckBackB2", "FACIAL_C_Neck2Root", "FACIAL_C_AdamsApple", "FACIAL_C_12IPV_AdamsA1", "FACIAL_C_12IPV_AdamsA2", "FACIAL_L_NeckA1", "FACIAL_R_NeckA1", "FACIAL_L_NeckA2", "FACIAL_R_NeckA2", "FACIAL_L_NeckA3", "FACIAL_R_NeckA3", "FACIAL_L_12IPV_NeckA1", "FACIAL_R_12IPV_NeckA1", "FACIAL_L_12IPV_NeckA2", "FACIAL_R_12IPV_NeckA2", "FACIAL_L_12IPV_NeckA3", "FACIAL_R_12IPV_NeckA3", "FACIAL_L_12IPV_NeckA4", "FACIAL_R_12IPV_NeckA4", "FACIAL_L_12IPV_NeckA5", "FACIAL_R_12IPV_NeckA5", "FACIAL_L_12IPV_NeckA6", "FACIAL_R_12IPV_NeckA6", "FACIAL_C_NeckBackA", "FACIAL_L_NeckBackA", "FACIAL_R_NeckBackA", "FACIAL_C_12IPV_NeckBackA1", "FACIAL_C_12IPV_NeckBackA2", "FACIAL_L_12IPV_NeckBackA1", "FACIAL_R_12IPV_NeckBackA1", "FACIAL_L_12IPV_NeckBackA2", "FACIAL_R_12IPV_NeckBackA2", "FACIAL_C_FacialRoot", "FACIAL_C_Hair1", "FACIAL_L_12IPV_Hair1", "FACIAL_R_12IPV_Hair1", "FACIAL_C_Hair2", "FACIAL_C_Hair3", "FACIAL_C_Hair4", "FACIAL_C_Hair5", "FACIAL_C_Hair6", "FACIAL_L_HairA1", "FACIAL_R_HairA1", "FACIAL_L_HairA2", "FACIAL_R_HairA2", "FACIAL_L_HairA3", "FACIAL_R_HairA3", "FACIAL_L_HairA4", "FACIAL_R_HairA4", "FACIAL_L_HairA5", "FACIAL_R_HairA5", "FACIAL_L_HairA6", "FACIAL_R_HairA6", "FACIAL_L_HairB1", "FACIAL_R_HairB1", "FACIAL_L_HairB2", "FACIAL_R_HairB2", "FACIAL_L_HairB3", "FACIAL_R_HairB3", "FACIAL_L_HairB4", "FACIAL_R_HairB4", "FACIAL_L_HairB5", "FACIAL_R_HairB5", "FACIAL_L_Temple", "FACIAL_R_Temple", "FACIAL_L_12IPV_Temple1", "FACIAL_R_12IPV_Temple1", "FACIAL_L_12IPV_Temple2", "FACIAL_R_12IPV_Temple2", "FACIAL_L_12IPV_Temple3", "FACIAL_R_12IPV_Temple3", "FACIAL_L_12IPV_Temple4", "FACIAL_R_12IPV_Temple4", "FACIAL_L_HairC1", "FACIAL_R_HairC1", "FACIAL_L_HairC2", "FACIAL_R_HairC2", "FACIAL_L_HairC3", "FACIAL_R_HairC3", "FACIAL_L_HairC4", "FACIAL_R_HairC4", "FACIAL_L_Sideburn1", "FACIAL_R_Sideburn1", "FACIAL_L_Sideburn2", "FACIAL_R_Sideburn2", "FACIAL_L_Sideburn3", "FACIAL_R_Sideburn3", "FACIAL_L_Sideburn4", "FACIAL_R_Sideburn4", "FACIAL_L_Sideburn5", "FACIAL_R_Sideburn5", "FACIAL_L_Sideburn6", "FACIAL_R_Sideburn6", "FACIAL_C_ForeheadSkin", "FACIAL_L_ForeheadInSkin", "FACIAL_R_ForeheadInSkin", "FACIAL_L_12IPV_ForeheadSkin1", "FACIAL_R_12IPV_ForeheadSkin1", "FACIAL_L_12IPV_ForeheadSkin2", "FACIAL_R_12IPV_ForeheadSkin2", "FACIAL_L_12IPV_ForeheadSkin3", "FACIAL_R_12IPV_ForeheadSkin3", "FACIAL_L_12IPV_ForeheadSkin4", "FACIAL_R_12IPV_ForeheadSkin4", "FACIAL_L_12IPV_ForeheadSkin5", "FACIAL_R_12IPV_ForeheadSkin5", "FACIAL_L_12IPV_ForeheadSkin6", "FACIAL_R_12IPV_ForeheadSkin6", "FACIAL_L_ForeheadMidSkin", "FACIAL_R_ForeheadMidSkin", "FACIAL_L_ForeheadOutSkin", "FACIAL_R_ForeheadOutSkin", "FACIAL_C_Skull", "FACIAL_C_Forehead", "FACIAL_C_Forehead1", "FACIAL_L_Forehead1", "FACIAL_R_Forehead1", "FACIAL_C_Forehead2", "FACIAL_L_Forehead2", "FACIAL_R_Forehead2", "FACIAL_C_Forehead3", "FACIAL_L_Forehead3", "FACIAL_R_Forehead3", "FACIAL_C_12IPV_Forehead1", "FACIAL_L_12IPV_Forehead1", "FACIAL_R_12IPV_Forehead1", "FACIAL_C_12IPV_Forehead2", "FACIAL_L_12IPV_Forehead2", "FACIAL_R_12IPV_Forehead2", "FACIAL_C_12IPV_Forehead3", "FACIAL_L_12IPV_Forehead3", "FACIAL_R_12IPV_Forehead3", "FACIAL_C_12IPV_Forehead4", "FACIAL_L_12IPV_Forehead4", "FACIAL_R_12IPV_Forehead4", "FACIAL_C_12IPV_Forehead5", "FACIAL_L_12IPV_Forehead5", "FACIAL_R_12IPV_Forehead5", "FACIAL_C_12IPV_Forehead6", "FACIAL_L_12IPV_Forehead6", "FACIAL_R_12IPV_Forehead6", "FACIAL_L_ForeheadIn", "FACIAL_L_ForeheadInA1", "FACIAL_L_ForeheadInA2", "FACIAL_L_ForeheadInA3", "FACIAL_L_ForeheadInB1", "FACIAL_L_ForeheadInB2", "FACIAL_L_12IPV_ForeheadIn1", "FACIAL_L_12IPV_ForeheadIn2", "FACIAL_L_12IPV_ForeheadIn3", "FACIAL_L_12IPV_ForeheadIn4", "FACIAL_L_12IPV_ForeheadIn5", "FACIAL_L_12IPV_ForeheadIn6", "FACIAL_L_12IPV_ForeheadIn7", "FACIAL_L_12IPV_ForeheadIn8", "FACIAL_L_12IPV_ForeheadIn9", "FACIAL_L_12IPV_ForeheadIn10", "FACIAL_L_12IPV_ForeheadIn11", "FACIAL_L_12IPV_ForeheadIn12", "FACIAL_L_12IPV_ForeheadIn13", "FACIAL_L_12IPV_ForeheadIn14", "FACIAL_R_ForeheadIn", "FACIAL_R_ForeheadInA1", "FACIAL_R_ForeheadInA2", "FACIAL_R_ForeheadInA3", "FACIAL_R_ForeheadInB1", "FACIAL_R_ForeheadInB2", "FACIAL_R_12IPV_ForeheadIn1", "FACIAL_R_12IPV_ForeheadIn2", "FACIAL_R_12IPV_ForeheadIn3", "FACIAL_R_12IPV_ForeheadIn5", "FACIAL_R_12IPV_ForeheadIn4", "FACIAL_R_12IPV_ForeheadIn6", "FACIAL_R_12IPV_ForeheadIn7", "FACIAL_R_12IPV_ForeheadIn8", "FACIAL_R_12IPV_ForeheadIn9", "FACIAL_R_12IPV_ForeheadIn10", "FACIAL_R_12IPV_ForeheadIn12", "FACIAL_R_12IPV_ForeheadIn11", "FACIAL_R_12IPV_ForeheadIn13", "FACIAL_R_12IPV_ForeheadIn14", "FACIAL_L_ForeheadMid", "FACIAL_L_ForeheadMid1", "FACIAL_L_ForeheadMid2", "FACIAL_L_12IPV_ForeheadMid15", "FACIAL_L_12IPV_ForeheadMid16", "FACIAL_L_12IPV_ForeheadMid17", "FACIAL_L_12IPV_ForeheadMid18", "FACIAL_L_12IPV_ForeheadMid19", "FACIAL_L_12IPV_ForeheadMid20", "FACIAL_L_12IPV_ForeheadMid21", "FACIAL_L_12IPV_ForeheadMid22", "FACIAL_R_ForeheadMid", "FACIAL_R_ForeheadMid1", "FACIAL_R_ForeheadMid2", "FACIAL_R_12IPV_ForeheadMid15", "FACIAL_R_12IPV_ForeheadMid16", "FACIAL_R_12IPV_ForeheadMid17", "FACIAL_R_12IPV_ForeheadMid18", "FACIAL_R_12IPV_ForeheadMid19", "FACIAL_R_12IPV_ForeheadMid20", "FACIAL_R_12IPV_ForeheadMid21", "FACIAL_R_12IPV_ForeheadMid22", "FACIAL_L_ForeheadOut", "FACIAL_L_ForeheadOutA1", "FACIAL_L_ForeheadOutA2", "FACIAL_L_ForeheadOutB1", "FACIAL_L_ForeheadOutB2", "FACIAL_L_12IPV_ForeheadOut23", "FACIAL_L_12IPV_ForeheadOut24", "FACIAL_L_12IPV_ForeheadOut25", "FACIAL_L_12IPV_ForeheadOut26", "FACIAL_L_12IPV_ForeheadOut27", "FACIAL_L_12IPV_ForeheadOut28", "FACIAL_L_12IPV_ForeheadOut29", "FACIAL_L_12IPV_ForeheadOut30", "FACIAL_L_12IPV_ForeheadOut31", "FACIAL_L_12IPV_ForeheadOut32", "FACIAL_R_ForeheadOut", "FACIAL_R_ForeheadOutA1", "FACIAL_R_ForeheadOutA2", "FACIAL_R_ForeheadOutB1", "FACIAL_R_ForeheadOutB2", "FACIAL_R_12IPV_ForeheadOut23", "FACIAL_R_12IPV_ForeheadOut24", "FACIAL_R_12IPV_ForeheadOut25", "FACIAL_R_12IPV_ForeheadOut26", "FACIAL_R_12IPV_ForeheadOut27", "FACIAL_R_12IPV_ForeheadOut28", "FACIAL_R_12IPV_ForeheadOut29", "FACIAL_R_12IPV_ForeheadOut30", "FACIAL_R_12IPV_ForeheadOut31", "FACIAL_R_12IPV_ForeheadOut32", "FACIAL_L_12IPV_EyesackU0", "FACIAL_R_12IPV_EyesackU0", "FACIAL_L_EyesackUpper", "FACIAL_L_EyesackUpper1", "FACIAL_L_EyesackUpper2", "FACIAL_L_EyesackUpper3", "FACIAL_R_EyesackUpper", "FACIAL_R_EyesackUpper1", "FACIAL_R_EyesackUpper2", "FACIAL_R_EyesackUpper3", "FACIAL_L_EyesackUpper4", "FACIAL_R_EyesackUpper4", "FACIAL_L_EyelidUpperFurrow", "FACIAL_L_EyelidUpperFurrow1", "FACIAL_L_EyelidUpperFurrow2", "FACIAL_L_EyelidUpperFurrow3", "FACIAL_R_EyelidUpperFurrow", "FACIAL_R_EyelidUpperFurrow1", "FACIAL_R_EyelidUpperFurrow2", "FACIAL_R_EyelidUpperFurrow3", "FACIAL_L_EyelidUpperB", "FACIAL_L_EyelidUpperB1", "FACIAL_L_EyelidUpperB2", "FACIAL_L_EyelidUpperB3", "FACIAL_R_EyelidUpperB", "FACIAL_R_EyelidUpperB1", "FACIAL_R_EyelidUpperB2", "FACIAL_R_EyelidUpperB3", "FACIAL_L_EyelidUpperA", "FACIAL_L_EyelidUpperA1", "FACIAL_L_EyelashesUpperA1", "FACIAL_L_EyelidUpperA2", "FACIAL_L_EyelashesUpperA2", "FACIAL_L_EyelidUpperA3", "FACIAL_L_EyelashesUpperA3", "FACIAL_R_EyelidUpperA", "FACIAL_R_EyelidUpperA1", "FACIAL_R_EyelashesUpperA1", "FACIAL_R_EyelidUpperA2", "FACIAL_R_EyelashesUpperA2", "FACIAL_R_EyelidUpperA3", "FACIAL_R_EyelashesUpperA3", "FACIAL_L_Eye", "FACIAL_L_EyeParallel", "FACIAL_L_Pupil", "FACIAL_R_Eye", "FACIAL_R_EyeParallel", "FACIAL_R_Pupil", "FACIAL_L_EyelidLowerA", "FACIAL_L_EyelidLowerA1", "FACIAL_L_EyelidLowerA2", "FACIAL_L_EyelidLowerA3", "FACIAL_R_EyelidLowerA", "FACIAL_R_EyelidLowerA1", "FACIAL_R_EyelidLowerA2", "FACIAL_R_EyelidLowerA3", "FACIAL_L_EyelidLowerB", "FACIAL_L_EyelidLowerB1", "FACIAL_L_EyelidLowerB2", "FACIAL_L_EyelidLowerB3", "FACIAL_R_EyelidLowerB", "FACIAL_R_EyelidLowerB1", "FACIAL_R_EyelidLowerB2", "FACIAL_R_EyelidLowerB3", "FACIAL_L_EyeCornerInner", "FACIAL_L_EyeCornerInner1", "FACIAL_L_EyeCornerInner2", "FACIAL_R_EyeCornerInner", "FACIAL_R_EyeCornerInner1", "FACIAL_R_EyeCornerInner2", "FACIAL_L_EyeCornerOuter", "FACIAL_L_EyeCornerOuter1", "FACIAL_L_EyelashesCornerOuter1", "FACIAL_L_EyeCornerOuter2", "FACIAL_R_EyeCornerOuter", "FACIAL_R_EyeCornerOuter1", "FACIAL_R_EyelashesCornerOuter1", "FACIAL_R_EyeCornerOuter2", "FACIAL_L_12IPV_EyeCornerO1", "FACIAL_R_12IPV_EyeCornerO1", "FACIAL_L_12IPV_EyeCornerO2", "FACIAL_R_12IPV_EyeCornerO2", "FACIAL_L_EyesackLower", "FACIAL_L_EyesackLower1", "FACIAL_L_EyesackLower2", "FACIAL_L_12IPV_EyesackL1", "FACIAL_L_12IPV_EyesackL2", "FACIAL_L_12IPV_EyesackL3", "FACIAL_L_12IPV_EyesackL4", "FACIAL_L_12IPV_EyesackL5", "FACIAL_L_12IPV_EyesackL6", "FACIAL_L_12IPV_EyesackL7", "FACIAL_L_12IPV_EyesackL8", "FACIAL_R_EyesackLower", "FACIAL_R_EyesackLower1", "FACIAL_R_EyesackLower2", "FACIAL_R_12IPV_EyesackL1", "FACIAL_R_12IPV_EyesackL2", "FACIAL_R_12IPV_EyesackL3", "FACIAL_R_12IPV_EyesackL4", "FACIAL_R_12IPV_EyesackL5", "FACIAL_R_12IPV_EyesackL6", "FACIAL_R_12IPV_EyesackL7", "FACIAL_R_12IPV_EyesackL8", "FACIAL_L_CheekInner", "FACIAL_L_CheekInner1", "FACIAL_L_CheekInner2", "FACIAL_L_CheekInner3", "FACIAL_L_CheekInner4", "FACIAL_R_CheekInner", "FACIAL_R_CheekInner1", "FACIAL_R_CheekInner2", "FACIAL_R_CheekInner3", "FACIAL_R_CheekInner4", "FACIAL_L_CheekOuter", "FACIAL_L_CheekOuter1", "FACIAL_L_CheekOuter2", "FACIAL_L_CheekOuter3", "FACIAL_R_CheekOuter", "FACIAL_R_CheekOuter1", "FACIAL_R_CheekOuter2", "FACIAL_R_CheekOuter3", "FACIAL_L_CheekOuter4", "FACIAL_R_CheekOuter4", "FACIAL_L_12IPV_CheekOuter1", "FACIAL_R_12IPV_CheekOuter1", "FACIAL_L_12IPV_CheekOuter2", "FACIAL_R_12IPV_CheekOuter2", "FACIAL_L_12IPV_CheekOuter3", "FACIAL_R_12IPV_CheekOuter3", "FACIAL_L_12IPV_CheekOuter4", "FACIAL_R_12IPV_CheekOuter4", "FACIAL_C_NoseBridge", "FACIAL_C_12IPV_NoseBridge1", "FACIAL_L_12IPV_NoseBridge1", "FACIAL_R_12IPV_NoseBridge1", "FACIAL_C_12IPV_NoseBridge2", "FACIAL_L_12IPV_NoseBridge2", "FACIAL_R_12IPV_NoseBridge2", "FACIAL_L_NoseBridge", "FACIAL_R_NoseBridge", "FACIAL_C_NoseUpper", "FACIAL_L_NoseUpper", "FACIAL_R_NoseUpper", "FACIAL_C_12IPV_NoseUpper1", "FACIAL_C_12IPV_NoseUpper2", "FACIAL_L_12IPV_NoseUpper1", "FACIAL_R_12IPV_NoseUpper1", "FACIAL_L_12IPV_NoseUpper2", "FACIAL_R_12IPV_NoseUpper2", "FACIAL_L_12IPV_NoseUpper3", "FACIAL_R_12IPV_NoseUpper3", "FACIAL_L_12IPV_NoseUpper4", "FACIAL_R_12IPV_NoseUpper4", "FACIAL_L_12IPV_NoseUpper5", "FACIAL_R_12IPV_NoseUpper5", "FACIAL_L_12IPV_NoseUpper6", "FACIAL_R_12IPV_NoseUpper6", "FACIAL_L_NasolabialBulge1", "FACIAL_R_NasolabialBulge1", "FACIAL_L_12IPV_NasolabialB13", "FACIAL_R_12IPV_NasolabialB13", "FACIAL_L_12IPV_NasolabialB14", "FACIAL_R_12IPV_NasolabialB14", "FACIAL_L_12IPV_NasolabialB15", "FACIAL_R_12IPV_NasolabialB15", "FACIAL_L_NasolabialBulge", "FACIAL_L_NasolabialBulge2", "FACIAL_L_NasolabialBulge3", "FACIAL_L_12IPV_NasolabialB1", "FACIAL_L_12IPV_NasolabialB2", "FACIAL_L_12IPV_NasolabialB3", "FACIAL_L_12IPV_NasolabialB4", "FACIAL_L_12IPV_NasolabialB5", "FACIAL_L_12IPV_NasolabialB6", "FACIAL_L_12IPV_NasolabialB7", "FACIAL_L_12IPV_NasolabialB8", "FACIAL_L_12IPV_NasolabialB9", "FACIAL_L_12IPV_NasolabialB10", "FACIAL_L_12IPV_NasolabialB11", "FACIAL_L_12IPV_NasolabialB12", "FACIAL_R_NasolabialBulge", "FACIAL_R_NasolabialBulge2", "FACIAL_R_NasolabialBulge3", "FACIAL_R_12IPV_NasolabialB1", "FACIAL_R_12IPV_NasolabialB2", "FACIAL_R_12IPV_NasolabialB3", "FACIAL_R_12IPV_NasolabialB4", "FACIAL_R_12IPV_NasolabialB5", "FACIAL_R_12IPV_NasolabialB6", "FACIAL_R_12IPV_NasolabialB7", "FACIAL_R_12IPV_NasolabialB8", "FACIAL_R_12IPV_NasolabialB9", "FACIAL_R_12IPV_NasolabialB10", "FACIAL_R_12IPV_NasolabialB11", "FACIAL_R_12IPV_NasolabialB12", "FACIAL_L_NasolabialFurrow", "FACIAL_R_NasolabialFurrow", "FACIAL_L_12IPV_NasolabialF1", "FACIAL_R_12IPV_NasolabialF1", "FACIAL_L_12IPV_NasolabialF2", "FACIAL_R_12IPV_NasolabialF2", "FACIAL_L_12IPV_NasolabialF3", "FACIAL_R_12IPV_NasolabialF3", "FACIAL_L_12IPV_NasolabialF4", "FACIAL_R_12IPV_NasolabialF4", "FACIAL_L_12IPV_NasolabialF5", "FACIAL_R_12IPV_NasolabialF5", "FACIAL_L_12IPV_NasolabialF6", "FACIAL_R_12IPV_NasolabialF6", "FACIAL_L_12IPV_NasolabialF7", "FACIAL_R_12IPV_NasolabialF7", "FACIAL_L_12IPV_NasolabialF8", "FACIAL_R_12IPV_NasolabialF8", "FACIAL_L_12IPV_NasolabialF9", "FACIAL_R_12IPV_NasolabialF9", "FACIAL_L_CheekLower", "FACIAL_L_CheekLower1", "FACIAL_L_CheekLower2", "FACIAL_L_12IPV_CheekL1", "FACIAL_L_12IPV_CheekL2", "FACIAL_L_12IPV_CheekL3", "FACIAL_L_12IPV_CheekL4", "FACIAL_R_CheekLower", "FACIAL_R_CheekLower1", "FACIAL_R_CheekLower2", "FACIAL_R_12IPV_CheekL1", "FACIAL_R_12IPV_CheekL2", "FACIAL_R_12IPV_CheekL3", "FACIAL_R_12IPV_CheekL4", "FACIAL_L_Ear", "FACIAL_L_Ear1", "FACIAL_L_Ear2", "FACIAL_L_Ear3", "FACIAL_L_Ear4", "FACIAL_R_Ear", "FACIAL_R_Ear1", "FACIAL_R_Ear2", "FACIAL_R_Ear3", "FACIAL_R_Ear4", "FACIAL_C_Nose", "FACIAL_C_NoseLower", "FACIAL_L_NostrilThickness3", "FACIAL_R_NostrilThickness3", "FACIAL_C_12IPV_NoseL1", "FACIAL_C_12IPV_NoseL2", "FACIAL_C_NoseTip", "FACIAL_C_12IPV_NoseTip1", "FACIAL_C_12IPV_NoseTip2", "FACIAL_C_12IPV_NoseTip3", "FACIAL_L_12IPV_NoseTip1", "FACIAL_R_12IPV_NoseTip1", "FACIAL_L_12IPV_NoseTip2", "FACIAL_R_12IPV_NoseTip2", "FACIAL_L_12IPV_NoseTip3", "FACIAL_R_12IPV_NoseTip3", "FACIAL_L_Nostril", "FACIAL_L_NostrilThickness1", "FACIAL_L_NostrilThickness2", "FACIAL_L_12IPV_Nostril1", "FACIAL_L_12IPV_Nostril2", "FACIAL_L_12IPV_Nostril3", "FACIAL_L_12IPV_Nostril4", "FACIAL_L_12IPV_Nostril5", "FACIAL_L_12IPV_Nostril6", "FACIAL_L_12IPV_Nostril7", "FACIAL_L_12IPV_Nostril8", "FACIAL_L_12IPV_Nostril9", "FACIAL_L_12IPV_Nostril10", "FACIAL_L_12IPV_Nostril11", "FACIAL_L_12IPV_Nostril12", "FACIAL_L_12IPV_Nostril13", "FACIAL_L_12IPV_Nostril14", "FACIAL_R_Nostril", "FACIAL_R_NostrilThickness1", "FACIAL_R_NostrilThickness2", "FACIAL_R_12IPV_Nostril1", "FACIAL_R_12IPV_Nostril2", "FACIAL_R_12IPV_Nostril3", "FACIAL_R_12IPV_Nostril4", "FACIAL_R_12IPV_Nostril5", "FACIAL_R_12IPV_Nostril6", "FACIAL_R_12IPV_Nostril7", "FACIAL_R_12IPV_Nostril8", "FACIAL_R_12IPV_Nostril9", "FACIAL_R_12IPV_Nostril10", "FACIAL_R_12IPV_Nostril11", "FACIAL_R_12IPV_Nostril12", "FACIAL_R_12IPV_Nostril13", "FACIAL_R_12IPV_Nostril14", "FACIAL_C_LipUpperSkin", "FACIAL_L_LipUpperSkin", "FACIAL_R_LipUpperSkin", "FACIAL_L_LipUpperOuterSkin", "FACIAL_R_LipUpperOuterSkin", "FACIAL_C_12IPV_LipUpperSkin1", "FACIAL_C_12IPV_LipUpperSkin2", "FACIAL_L_12IPV_LipUpperSkin", "FACIAL_R_12IPV_LipUpperSkin", "FACIAL_L_12IPV_LipUpperOuterSkin1", "FACIAL_R_12IPV_LipUpperOuterSkin1", "FACIAL_L_12IPV_LipUpperOuterSkin2", "FACIAL_R_12IPV_LipUpperOuterSkin2", "FACIAL_L_12IPV_MouthInteriorUpper1", "FACIAL_R_12IPV_MouthInteriorUpper1", "FACIAL_L_12IPV_MouthInteriorUpper2", "FACIAL_R_12IPV_MouthInteriorUpper2", "FACIAL_C_MouthUpper", "FACIAL_C_LipUpper", "FACIAL_C_LipUpper1", "FACIAL_C_LipUpper2", "FACIAL_C_LipUpper3", "FACIAL_L_12IPV_LipUpper1", "FACIAL_R_12IPV_LipUpper1", "FACIAL_L_12IPV_LipUpper2", "FACIAL_R_12IPV_LipUpper2", "FACIAL_L_12IPV_LipUpper3", "FACIAL_R_12IPV_LipUpper3", "FACIAL_L_12IPV_LipUpper4", "FACIAL_R_12IPV_LipUpper4", "FACIAL_L_12IPV_LipUpper5", "FACIAL_R_12IPV_LipUpper5", "FACIAL_L_LipUpper", "FACIAL_L_LipUpper1", "FACIAL_L_LipUpper2", "FACIAL_L_LipUpper3", "FACIAL_L_12IPV_LipUpper6", "FACIAL_L_12IPV_LipUpper7", "FACIAL_L_12IPV_LipUpper8", "FACIAL_L_12IPV_LipUpper9", "FACIAL_L_12IPV_LipUpper10", "FACIAL_L_12IPV_LipUpper11", "FACIAL_L_12IPV_LipUpper12", "FACIAL_L_12IPV_LipUpper13", "FACIAL_L_12IPV_LipUpper14", "FACIAL_L_12IPV_LipUpper15", "FACIAL_R_LipUpper", "FACIAL_R_LipUpper1", "FACIAL_R_LipUpper2", "FACIAL_R_LipUpper3", "FACIAL_R_12IPV_LipUpper6", "FACIAL_R_12IPV_LipUpper7", "FACIAL_R_12IPV_LipUpper8", "FACIAL_R_12IPV_LipUpper9", "FACIAL_R_12IPV_LipUpper10", "FACIAL_R_12IPV_LipUpper11", "FACIAL_R_12IPV_LipUpper12", "FACIAL_R_12IPV_LipUpper13", "FACIAL_R_12IPV_LipUpper14", "FACIAL_R_12IPV_LipUpper15", "FACIAL_L_LipUpperOuter", "FACIAL_L_LipUpperOuter1", "FACIAL_L_LipUpperOuter2", "FACIAL_L_LipUpperOuter3", "FACIAL_L_12IPV_LipUpper16", "FACIAL_L_12IPV_LipUpper17", "FACIAL_L_12IPV_LipUpper18", "FACIAL_L_12IPV_LipUpper19", "FACIAL_L_12IPV_LipUpper20", "FACIAL_L_12IPV_LipUpper21", "FACIAL_L_12IPV_LipUpper22", "FACIAL_L_12IPV_LipUpper23", "FACIAL_L_12IPV_LipUpper24", "FACIAL_R_LipUpperOuter", "FACIAL_R_LipUpperOuter1", "FACIAL_R_LipUpperOuter2", "FACIAL_R_LipUpperOuter3", "FACIAL_R_12IPV_LipUpper16", "FACIAL_R_12IPV_LipUpper17", "FACIAL_R_12IPV_LipUpper18", "FACIAL_R_12IPV_LipUpper19", "FACIAL_R_12IPV_LipUpper20", "FACIAL_R_12IPV_LipUpper21", "FACIAL_R_12IPV_LipUpper22", "FACIAL_R_12IPV_LipUpper23", "FACIAL_R_12IPV_LipUpper24", "FACIAL_L_LipCorner", "FACIAL_L_LipCorner1", "FACIAL_L_LipCorner2", "FACIAL_L_LipCorner3", "FACIAL_L_12IPV_LipCorner1", "FACIAL_L_12IPV_LipCorner2", "FACIAL_L_12IPV_LipCorner3", "FACIAL_R_LipCorner", "FACIAL_R_LipCorner1", "FACIAL_R_LipCorner2", "FACIAL_R_LipCorner3", "FACIAL_R_12IPV_LipCorner1", "FACIAL_R_12IPV_LipCorner2", "FACIAL_R_12IPV_LipCorner3", "FACIAL_L_JawBulge", "FACIAL_R_JawBulge", "FACIAL_L_JawRecess", "FACIAL_R_JawRecess", "FACIAL_L_Masseter", "FACIAL_R_Masseter", "FACIAL_C_UnderChin", "FACIAL_L_12IPV_UnderChin1", "FACIAL_R_12IPV_UnderChin1", "FACIAL_L_12IPV_UnderChin2", "FACIAL_R_12IPV_UnderChin2", "FACIAL_L_UnderChin", "FACIAL_R_UnderChin", "FACIAL_L_12IPV_UnderChin3", "FACIAL_R_12IPV_UnderChin3", "FACIAL_L_12IPV_UnderChin4", "FACIAL_R_12IPV_UnderChin4", "FACIAL_L_12IPV_UnderChin5", "FACIAL_R_12IPV_UnderChin5", "FACIAL_L_12IPV_UnderChin6", "FACIAL_R_12IPV_UnderChin6", "FACIAL_C_TeethUpper", "FACIAL_C_LowerLipRotation", "FACIAL_C_LipLowerSkin", "FACIAL_L_LipLowerSkin", "FACIAL_R_LipLowerSkin", "FACIAL_L_LipLowerOuterSkin", "FACIAL_R_LipLowerOuterSkin", "FACIAL_C_12IPV_LipLowerSkin1", "FACIAL_C_12IPV_LipLowerSkin2", "FACIAL_L_12IPV_LipLowerSkin", "FACIAL_R_12IPV_LipLowerSkin", "FACIAL_L_12IPV_LipLowerOuterSkin1", "FACIAL_R_12IPV_LipLowerOuterSkin1", "FACIAL_L_12IPV_LipLowerOuterSkin2", "FACIAL_R_12IPV_LipLowerOuterSkin2", "FACIAL_L_12IPV_LipLowerOuterSkin3", "FACIAL_R_12IPV_LipLowerOuterSkin3", "FACIAL_L_12IPV_MouthInteriorLower1", "FACIAL_R_12IPV_MouthInteriorLower1", "FACIAL_L_12IPV_MouthInteriorLower2", "FACIAL_R_12IPV_MouthInteriorLower2", "FACIAL_C_MouthLower", "FACIAL_C_LipLower", "FACIAL_C_LipLower1", "FACIAL_C_LipLower2", "FACIAL_C_LipLower3", "FACIAL_L_12IPV_LipLower1", "FACIAL_R_12IPV_LipLower1", "FACIAL_L_12IPV_LipLower2", "FACIAL_R_12IPV_LipLower2", "FACIAL_L_12IPV_LipLower3", "FACIAL_R_12IPV_LipLower3", "FACIAL_L_12IPV_LipLower4", "FACIAL_R_12IPV_LipLower4", "FACIAL_L_12IPV_LipLower5", "FACIAL_R_12IPV_LipLower5", "FACIAL_L_LipLower", "FACIAL_L_LipLower1", "FACIAL_L_LipLower2", "FACIAL_L_LipLower3", "FACIAL_L_12IPV_LipLower6", "FACIAL_L_12IPV_LipLower7", "FACIAL_L_12IPV_LipLower8", "FACIAL_L_12IPV_LipLower9", "FACIAL_L_12IPV_LipLower10", "FACIAL_L_12IPV_LipLower11", "FACIAL_L_12IPV_LipLower12", "FACIAL_L_12IPV_LipLower13", "FACIAL_L_12IPV_LipLower14", "FACIAL_L_12IPV_LipLower15", "FACIAL_R_LipLower", "FACIAL_R_LipLower1", "FACIAL_R_LipLower2", "FACIAL_R_LipLower3", "FACIAL_R_12IPV_LipLower6", "FACIAL_R_12IPV_LipLower7", "FACIAL_R_12IPV_LipLower8", "FACIAL_R_12IPV_LipLower9", "FACIAL_R_12IPV_LipLower10", "FACIAL_R_12IPV_LipLower11", "FACIAL_R_12IPV_LipLower12", "FACIAL_R_12IPV_LipLower13", "FACIAL_R_12IPV_LipLower14", "FACIAL_R_12IPV_LipLower15", "FACIAL_L_LipLowerOuter", "FACIAL_L_LipLowerOuter1", "FACIAL_L_LipLowerOuter2", "FACIAL_L_LipLowerOuter3", "FACIAL_L_12IPV_LipLower16", "FACIAL_L_12IPV_LipLower17", "FACIAL_L_12IPV_LipLower18", "FACIAL_L_12IPV_LipLower19", "FACIAL_L_12IPV_LipLower20", "FACIAL_L_12IPV_LipLower21", "FACIAL_L_12IPV_LipLower22", "FACIAL_L_12IPV_LipLower23", "FACIAL_L_12IPV_LipLower24", "FACIAL_R_LipLowerOuter", "FACIAL_R_LipLowerOuter1", "FACIAL_R_LipLowerOuter2", "FACIAL_R_LipLowerOuter3", "FACIAL_R_12IPV_LipLower16", "FACIAL_R_12IPV_LipLower17", "FACIAL_R_12IPV_LipLower18", "FACIAL_R_12IPV_LipLower19", "FACIAL_R_12IPV_LipLower20", "FACIAL_R_12IPV_LipLower21", "FACIAL_R_12IPV_LipLower22", "FACIAL_R_12IPV_LipLower23", "FACIAL_R_12IPV_LipLower24", "FACIAL_C_TeethLower", "FACIAL_C_Tongue1", "FACIAL_C_TongueUpper1", "FACIAL_L_TongueSide1", "FACIAL_R_TongueSide1", "FACIAL_C_Tongue2", "FACIAL_C_TongueUpper2", "FACIAL_L_TongueSide2", "FACIAL_R_TongueSide2", "FACIAL_C_Tongue3", "FACIAL_C_TongueUpper3", "FACIAL_C_TongueLower3", "FACIAL_L_TongueSide3", "FACIAL_R_TongueSide3", "FACIAL_C_Tongue4", "FACIAL_L_TongueSide4", "FACIAL_R_TongueSide4", "FACIAL_C_Jaw", "FACIAL_C_Jawline", "FACIAL_L_12IPV_Jawline1", "FACIAL_R_12IPV_Jawline1", "FACIAL_L_12IPV_Jawline2", "FACIAL_R_12IPV_Jawline2", "FACIAL_L_Jawline", "FACIAL_L_Jawline1", "FACIAL_L_Jawline2", "FACIAL_L_12IPV_Jawline3", "FACIAL_L_12IPV_Jawline4", "FACIAL_L_12IPV_Jawline5", "FACIAL_L_12IPV_Jawline6", "FACIAL_R_Jawline", "FACIAL_R_Jawline1", "FACIAL_R_Jawline2", "FACIAL_R_12IPV_Jawline3", "FACIAL_R_12IPV_Jawline4", "FACIAL_R_12IPV_Jawline5", "FACIAL_R_12IPV_Jawline6", "FACIAL_L_ChinSide", "FACIAL_R_ChinSide", "FACIAL_L_12IPV_ChinS1", "FACIAL_R_12IPV_ChinS1", "FACIAL_L_12IPV_ChinS2", "FACIAL_R_12IPV_ChinS2", "FACIAL_L_12IPV_ChinS3", "FACIAL_R_12IPV_ChinS3", "FACIAL_L_12IPV_ChinS4", "FACIAL_R_12IPV_ChinS4", "FACIAL_C_Chin1", "FACIAL_L_Chin1", "FACIAL_R_Chin1", "FACIAL_C_Chin2", "FACIAL_L_Chin2", "FACIAL_R_Chin2", "FACIAL_C_Chin3", "FACIAL_L_Chin3", "FACIAL_R_Chin3", "FACIAL_L_12IPV_Chin1", "FACIAL_R_12IPV_Chin1", "FACIAL_L_12IPV_Chin2", "FACIAL_R_12IPV_Chin2", "FACIAL_C_12IPV_Chin3", "FACIAL_C_12IPV_Chin4", "FACIAL_L_12IPV_Chin5", "FACIAL_R_12IPV_Chin5", "FACIAL_L_12IPV_Chin6", "FACIAL_R_12IPV_Chin6", "FACIAL_L_12IPV_Chin7", "FACIAL_R_12IPV_Chin7", "FACIAL_L_12IPV_Chin8", "FACIAL_R_12IPV_Chin8", "FACIAL_L_12IPV_Chin9", "FACIAL_R_12IPV_Chin9", "FACIAL_L_12IPV_Chin10", "FACIAL_R_12IPV_Chin10", "FACIAL_L_12IPV_Chin11", "FACIAL_R_12IPV_Chin11", "FACIAL_L_12IPV_Chin12", "FACIAL_R_12IPV_Chin12", "FACIAL_L_12IPV_Chin13", "FACIAL_R_12IPV_Chin13", "FACIAL_L_12IPV_Chin14", "FACIAL_R_12IPV_Chin14", "FACIAL_C_Chin"];
var REST_TRANSLATIONS = [0, 0, 0, 0.0233437, 0.9007828, 0, -15207e-7, 0, -0.0356119, 0, 2e-7, -0.063712, 0, 3e-7, -0.0712212, 0, 9e-7, -0.0904171, 0, 12e-7, -0.1286658, 57265e-7, 15e-7, -0.1590279, 0, 5e-7, -0.052265, -358e-7, 5e-7, -0.0541058, -93304e-7, -0.0114715, -0.1015913, 12e-7, -12262e-7, -0.1655814, 2e-7, 0, -0.2716819, 1e-7, -3e-7, -0.2593559, -44057e-7, 0.0185658, -0.0276724, 1e-7, 0, -0.0463796, 0, 0, -0.0292089, 0, 0, -0.0187035, -25285e-7, 69261e-7, -0.0286998, -1e-7, 0, -0.0493868, 0, 0, -0.0407549, 0, 0, -0.0313077, -0.0135881, -0.0229554, -0.0166282, 0, -1e-7, -0.04589, 0, 0, -0.0280468, -13554e-7, -3889e-6, -0.0289802, 0, 0, -0.054799, -1e-7, -1e-7, -0.0465886, -1e-7, -1e-7, -0.0294016, -21233e-7, -0.0205175, -0.0314949, 0, 0, -0.0518244, 0, 0, -0.042275, 0, 0, -0.0229874, -93304e-7, 0.0114733, -0.101591, 13e-7, 12213e-7, 0.1655815, 3e-7, 0, 0.271682, 3e-7, -2e-7, 0.2593558, 44056e-7, -0.0185658, 0.0276723, 0, 0, 0.0463795, 0, 0, 0.0292088, 0, 0, 0.0187035, 25285e-7, -69261e-7, 0.0286997, 0, 0, 0.0493868, 0, 0, 0.040755, 0, 0, 0.0313077, 0.013588, 0.0229554, 0.0166282, 0, -2e-7, 0.04589, 0, 0, 0.0280468, 13553e-7, 3889e-6, 0.0289802, 0, 0, 0.054799, 1e-7, 0, 0.0465887, 0, 1e-7, 0.0294016, 21231e-7, 0.0205174, 0.0314949, -2e-7, 0, 0.0518244, 0, 0, 0.042275, -1e-7, 0, 0.0229876, 18911e-7, 0.0949354, 0.0108068, 13e-7, 0, -0.4183219, -1e-7, 0, -0.392278, -0.1390173, 29359e-7, -0.0656343, 5855e-6, 0.0473655, -0.0110311, 16728e-7, 6973e-7, 0.0154311, 0.0110356, 0.0320973, -11842e-7, 3611e-7, 39117e-7, 0.0209273, 0.0133392, 0.0163956, 58485e-7, -10228e-7, 35978e-7, 0.0242602, 0.0118184, -0.0286874, 98808e-7, -15024e-7, 7765e-7, 0.0313131, 0.0150648, -248e-5, 74855e-7, -16026e-7, 29361e-7, 0.0303304, -21e-7, -7e-7, -0.2618881, 18912e-7, -0.0949353, 0.0108068, -13e-7, 0, 0.4183218, 1e-7, 0, 0.392278, 0.1390174, -29358e-7, 0.0656343, -0.0150648, 248e-5, -74855e-7, 16026e-7, -29361e-7, -0.0303304, -0.0118184, 0.0286874, -98808e-7, 15024e-7, -7765e-7, -0.0313131, -5855e-6, -0.0473656, 0.0110311, -16728e-7, -6973e-7, -0.0154311, -0.0133392, -0.0163956, -58485e-7, 10228e-7, -35978e-7, -0.0242602, -0.0110356, -0.0320974, 11842e-7, -3611e-7, -39117e-7, -0.0209273, 21e-7, 7e-7, 0.261888];
var REST_ROTATIONS = [0, 0, 0, -1, -0.7069933, 0.012667, 0.0126671, -0.7069933, 19e-7, 0.0954121, 4e-7, -0.9954379, 0, -0.0638428, 0, -0.99796, 31e-7, -0.0828618, -3e-7, -0.9965611, 0, -0.0743946, 0, -0.9972289, -1e-7, 0.0133748, 2e-7, -0.9999105, -1e-7, 0.2006889, -1e-7, -0.979655, 0, -78937e-7, 0, -0.9999688, 0, -0.099543, 0, -0.9950333, 0.7475424, 0.0537591, 0.078301, -0.6573883, 0.3846423, 0.0111753, -0.0260349, -0.9226308, 2e-7, 0.3143818, -1e-7, -0.9492966, 1e-7, -1e-7, -0.7071068, -0.7071068, -0.1810116, -0.0874972, -0.0672794, -0.9772679, 0, -0.1045285, 0, -0.9945219, 0, -0.1736482, 0, -0.9848077, 0, -0.0348995, 0, -0.9993908, -0.1045125, 18243e-7, -0.0173568, -0.9943704, 0, -0.1564345, 0, -0.9876884, 0, -0.2164396, 0, -0.976296, 0, -0.0436194, 0, -0.9990482, 0.3371452, 0.0446987, 0.5606716, -0.7549719, 0, -0.1736482, 0, -0.9848077, 0, -0.0871558, 0, -0.9961947, -90226e-7, 0.0435558, 65938e-7, -0.9989885, 0, -0.2079117, 0, -0.9781476, 0, -0.1736482, 0, -0.9848077, 0, -0.0348995, 0, -0.9993908, 0.0522085, 36507e-7, 0.0696609, -0.9961969, 0, -0.1736481, 0, -0.9848078, 0, -0.1045285, 0, -0.9945219, 0, -0.0348995, 0, -0.9993908, 0.0782987, -0.6573692, -0.7475592, -0.0537623, 0.3846281, 0.0111704, -0.0260382, -0.9226367, -2e-7, 0.3143817, 2e-7, -0.9492967, -1e-7, 0, -0.7071068, -0.7071068, -0.1810116, -0.0874972, -0.0672793, -0.9772679, 0, -0.1045284, 0, -0.9945219, 0, -0.1736482, 0, -0.9848077, 0, -0.0348995, 0, -0.9993908, -0.1045125, 18243e-7, -0.0173568, -0.9943704, 0, -0.1564345, 0, -0.9876884, 0, -0.2164396, 0, -0.976296, 0, -0.0436194, 0, -0.9990482, 0.3371452, 0.0446988, 0.5606716, -0.7549718, 0, -0.1736482, 0, -0.9848077, 0, -0.0871557, 0, -0.9961947, -90226e-7, 0.0435558, 6594e-6, -0.9989885, 0, -0.2079117, 0, -0.9781476, 0, -0.1736482, 0, -0.9848077, 0, -0.0348995, 0, -0.9993908, 0.0522085, 36508e-7, 0.069661, -0.9961969, 0, -0.1736482, 0, -0.9848077, 0, -0.1045285, 0, -0.9945219, 0, -0.0348995, 0, -0.9993908, -0.0740464, 0.9969521, -0.0227449, -92877e-7, 1e-7, 90163e-7, 2e-7, -0.9999593, 0.0246332, 0, 2e-7, -0.9996966, 0, 0.7071068, -2e-7, -0.7071068, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 0.0372693, 0.0284231, -22392e-7, -0.9988984, 0, 0, 0, -1, 0.0319268, 0.0741281, -43309e-7, -0.9967281, -1e-7, 0.1045285, -1e-7, -0.9945219, 0, 0, 0, -1, -0.0227449, -92877e-7, 0.0740464, -0.9969521, 1e-7, 90163e-7, 2e-7, -0.9999593, 0.0246332, 0, 3e-7, -0.9996966, 0, 0.7071068, -2e-7, -0.7071068, 0.0319268, 0.0741281, -43309e-7, -0.9967281, -1e-7, 0.1045285, -1e-7, -0.9945219, 0.0372693, 0.0284231, -22392e-7, -0.9988984, 0, 0, 0, -1, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 67881e-7, 0.11322, -0.03924, -0.9927716, 1e-7, 0.0871557, 2e-7, -0.9961947, 0, 0, 0, -1];
var PARENTS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 6, 10, 11, 12, 13, 14, 15, 16, 13, 18, 19, 20, 13, 22, 23, 13, 25, 26, 27, 13, 29, 30, 31, 6, 33, 34, 35, 36, 37, 38, 39, 36, 41, 42, 43, 36, 45, 46, 36, 48, 49, 50, 36, 52, 53, 54, 1, 56, 57, 58, 59, 60, 59, 62, 59, 64, 59, 66, 59, 68, 57, 1, 71, 72, 73, 74, 75, 74, 77, 74, 79, 74, 81, 74, 83, 72];

// src/loader/skeleton/skeleton-data-441.ts
var BONE_NAMES_441 = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "spine_04", "spine_05", "neck_01", "neck_02", "head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "pinky_metacarpal_l", "pinky_01_l", "pinky_02_l", "pinky_03_l", "ring_metacarpal_l", "ring_01_l", "ring_02_l", "ring_03_l", "thumb_01_l", "thumb_02_l", "thumb_03_l", "middle_metacarpal_l", "middle_01_l", "middle_02_l", "middle_03_l", "index_metacarpal_l", "index_01_l", "index_02_l", "index_03_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "pinky_metacarpal_r", "pinky_01_r", "pinky_02_r", "pinky_03_r", "ring_metacarpal_r", "ring_01_r", "ring_02_r", "ring_03_r", "thumb_01_r", "thumb_02_r", "thumb_03_r", "middle_metacarpal_r", "middle_01_r", "middle_02_r", "middle_03_r", "index_metacarpal_r", "index_01_r", "index_02_r", "index_03_r", "thigh_r", "calf_r", "foot_r", "ball_r", "littletoe_01_r", "littletoe_02_r", "ringtoe_01_r", "ringtoe_02_r", "middletoe_01_r", "middletoe_02_r", "bigtoe_01_r", "bigtoe_02_r", "indextoe_01_r", "indextoe_02_r", "calf_twist_01_r", "thigh_l", "calf_l", "foot_l", "ball_l", "indextoe_01_l", "indextoe_02_l", "bigtoe_01_l", "bigtoe_02_l", "littletoe_01_l", "littletoe_02_l", "middletoe_01_l", "middletoe_02_l", "ringtoe_01_l", "ringtoe_02_l", "calf_twist_01_l", "FACIAL_C_Neck2Root", "FACIAL_L_12IPV_NeckA1", "FACIAL_R_12IPV_NeckA1", "FACIAL_L_12IPV_NeckA3", "FACIAL_R_12IPV_NeckA3", "FACIAL_C_FacialRoot", "FACIAL_C_Hair3", "FACIAL_C_Hair4", "FACIAL_C_Hair5", "FACIAL_C_Hair6", "FACIAL_L_12IPV_Temple1", "FACIAL_R_12IPV_Temple1", "FACIAL_L_12IPV_Temple2", "FACIAL_R_12IPV_Temple2", "FACIAL_L_HairC1", "FACIAL_R_HairC1", "FACIAL_L_Sideburn2", "FACIAL_R_Sideburn2", "FACIAL_L_Sideburn3", "FACIAL_R_Sideburn3", "FACIAL_L_Sideburn4", "FACIAL_R_Sideburn4", "FACIAL_L_Sideburn5", "FACIAL_R_Sideburn5", "FACIAL_L_Sideburn6", "FACIAL_R_Sideburn6", "FACIAL_C_Forehead", "FACIAL_L_12IPV_Forehead4", "FACIAL_R_12IPV_Forehead4", "FACIAL_L_12IPV_Forehead5", "FACIAL_R_12IPV_Forehead5", "FACIAL_L_12IPV_Forehead6", "FACIAL_R_12IPV_Forehead6", "FACIAL_L_ForeheadIn", "FACIAL_L_12IPV_ForeheadIn2", "FACIAL_L_12IPV_ForeheadIn3", "FACIAL_L_12IPV_ForeheadIn4", "FACIAL_L_12IPV_ForeheadIn6", "FACIAL_L_12IPV_ForeheadIn7", "FACIAL_L_12IPV_ForeheadIn8", "FACIAL_L_12IPV_ForeheadIn10", "FACIAL_L_12IPV_ForeheadIn11", "FACIAL_L_12IPV_ForeheadIn12", "FACIAL_L_12IPV_ForeheadIn13", "FACIAL_L_12IPV_ForeheadIn14", "FACIAL_R_ForeheadIn", "FACIAL_R_12IPV_ForeheadIn2", "FACIAL_R_12IPV_ForeheadIn3", "FACIAL_R_12IPV_ForeheadIn4", "FACIAL_R_12IPV_ForeheadIn6", "FACIAL_R_12IPV_ForeheadIn7", "FACIAL_R_12IPV_ForeheadIn8", "FACIAL_R_12IPV_ForeheadIn10", "FACIAL_R_12IPV_ForeheadIn12", "FACIAL_R_12IPV_ForeheadIn11", "FACIAL_R_12IPV_ForeheadIn13", "FACIAL_R_12IPV_ForeheadIn14", "FACIAL_L_ForeheadMid", "FACIAL_L_12IPV_ForeheadMid16", "FACIAL_L_12IPV_ForeheadMid17", "FACIAL_L_12IPV_ForeheadMid18", "FACIAL_L_12IPV_ForeheadMid20", "FACIAL_L_12IPV_ForeheadMid21", "FACIAL_L_12IPV_ForeheadMid22", "FACIAL_R_ForeheadMid", "FACIAL_R_12IPV_ForeheadMid16", "FACIAL_R_12IPV_ForeheadMid17", "FACIAL_R_12IPV_ForeheadMid18", "FACIAL_R_12IPV_ForeheadMid20", "FACIAL_R_12IPV_ForeheadMid21", "FACIAL_R_12IPV_ForeheadMid22", "FACIAL_L_ForeheadOut", "FACIAL_L_12IPV_ForeheadOut23", "FACIAL_L_12IPV_ForeheadOut24", "FACIAL_L_12IPV_ForeheadOut25", "FACIAL_L_12IPV_ForeheadOut28", "FACIAL_L_12IPV_ForeheadOut29", "FACIAL_L_12IPV_ForeheadOut31", "FACIAL_R_ForeheadOut", "FACIAL_R_12IPV_ForeheadOut23", "FACIAL_R_12IPV_ForeheadOut24", "FACIAL_R_12IPV_ForeheadOut25", "FACIAL_R_12IPV_ForeheadOut28", "FACIAL_R_12IPV_ForeheadOut29", "FACIAL_R_12IPV_ForeheadOut31", "FACIAL_L_12IPV_EyesackU0", "FACIAL_R_12IPV_EyesackU0", "FACIAL_L_EyesackUpper", "FACIAL_L_EyesackUpper1", "FACIAL_L_EyesackUpper2", "FACIAL_L_EyesackUpper3", "FACIAL_R_EyesackUpper", "FACIAL_R_EyesackUpper1", "FACIAL_R_EyesackUpper2", "FACIAL_R_EyesackUpper3", "FACIAL_L_EyelidUpperFurrow", "FACIAL_L_EyelidUpperFurrow2", "FACIAL_L_EyelidUpperFurrow3", "FACIAL_R_EyelidUpperFurrow", "FACIAL_R_EyelidUpperFurrow3", "FACIAL_L_EyelidUpperB", "FACIAL_L_EyelidUpperB2", "FACIAL_L_EyelidUpperB3", "FACIAL_R_EyelidUpperB", "FACIAL_R_EyelidUpperB3", "FACIAL_L_EyelidUpperA", "FACIAL_L_EyelidUpperA1", "FACIAL_L_EyelidUpperA2", "FACIAL_L_EyelidUpperA3", "FACIAL_R_EyelidUpperA", "FACIAL_R_EyelidUpperA1", "FACIAL_R_EyelidUpperA2", "FACIAL_R_EyelidUpperA3", "FACIAL_L_Eye", "FACIAL_L_EyeParallel", "FACIAL_L_Pupil", "FACIAL_R_Eye", "FACIAL_R_EyeParallel", "FACIAL_R_Pupil", "FACIAL_L_EyelidLowerA", "FACIAL_L_EyelidLowerA1", "FACIAL_L_EyelidLowerA2", "FACIAL_L_EyelidLowerA3", "FACIAL_R_EyelidLowerA", "FACIAL_R_EyelidLowerA1", "FACIAL_R_EyelidLowerA2", "FACIAL_R_EyelidLowerA3", "FACIAL_L_EyelidLowerB", "FACIAL_L_EyelidLowerB3", "FACIAL_R_EyelidLowerB", "FACIAL_R_EyelidLowerB1", "FACIAL_R_EyelidLowerB2", "FACIAL_L_EyeCornerInner", "FACIAL_L_EyeCornerInner1", "FACIAL_L_EyeCornerInner2", "FACIAL_R_EyeCornerInner", "FACIAL_R_EyeCornerInner1", "FACIAL_R_EyeCornerInner2", "FACIAL_L_EyeCornerOuter", "FACIAL_L_EyeCornerOuter1", "FACIAL_L_EyeCornerOuter2", "FACIAL_R_EyeCornerOuter", "FACIAL_R_EyeCornerOuter1", "FACIAL_R_EyeCornerOuter2", "FACIAL_L_12IPV_EyeCornerO1", "FACIAL_R_12IPV_EyeCornerO1", "FACIAL_L_EyesackLower", "FACIAL_L_12IPV_EyesackL5", "FACIAL_L_12IPV_CheekOuter3", "FACIAL_R_12IPV_CheekOuter3", "FACIAL_L_12IPV_NoseBridge1", "FACIAL_R_12IPV_NoseBridge1", "FACIAL_C_12IPV_NoseBridge2", "FACIAL_L_12IPV_NoseBridge2", "FACIAL_R_12IPV_NoseBridge2", "FACIAL_L_NoseBridge", "FACIAL_R_NoseBridge", "FACIAL_C_12IPV_NoseUpper1", "FACIAL_C_12IPV_NoseUpper2", "FACIAL_L_12IPV_NoseUpper1", "FACIAL_R_12IPV_NoseUpper1", "FACIAL_L_12IPV_NoseUpper2", "FACIAL_R_12IPV_NoseUpper2", "FACIAL_L_12IPV_NoseUpper3", "FACIAL_R_12IPV_NoseUpper3", "FACIAL_L_12IPV_NoseUpper4", "FACIAL_R_12IPV_NoseUpper4", "FACIAL_L_NasolabialBulge", "FACIAL_L_12IPV_NasolabialB6", "FACIAL_L_12IPV_NasolabialB9", "FACIAL_L_12IPV_NasolabialB10", "FACIAL_R_NasolabialBulge", "FACIAL_R_12IPV_NasolabialB6", "FACIAL_R_12IPV_NasolabialB9", "FACIAL_R_12IPV_NasolabialB10", "FACIAL_L_12IPV_NasolabialF3", "FACIAL_R_12IPV_NasolabialF3", "FACIAL_L_CheekLower", "FACIAL_L_12IPV_CheekL2", "FACIAL_L_12IPV_CheekL4", "FACIAL_R_CheekLower", "FACIAL_R_12IPV_CheekL2", "FACIAL_R_12IPV_CheekL4", "FACIAL_L_Ear", "FACIAL_L_Ear1", "FACIAL_L_Ear4", "FACIAL_R_Ear", "FACIAL_R_Ear1", "FACIAL_R_Ear4", "FACIAL_C_Nose", "FACIAL_C_NoseLower", "FACIAL_L_NostrilThickness3", "FACIAL_R_NostrilThickness3", "FACIAL_C_12IPV_NoseL1", "FACIAL_C_12IPV_NoseL2", "FACIAL_C_NoseTip", "FACIAL_C_12IPV_NoseTip1", "FACIAL_C_12IPV_NoseTip2", "FACIAL_C_12IPV_NoseTip3", "FACIAL_R_12IPV_NoseTip1", "FACIAL_R_12IPV_NoseTip2", "FACIAL_R_12IPV_NoseTip3", "FACIAL_L_Nostril", "FACIAL_L_12IPV_Nostril8", "FACIAL_L_12IPV_Nostril10", "FACIAL_L_12IPV_Nostril11", "FACIAL_L_12IPV_Nostril12", "FACIAL_L_12IPV_Nostril14", "FACIAL_R_Nostril", "FACIAL_R_12IPV_Nostril4", "FACIAL_R_12IPV_Nostril6", "FACIAL_R_12IPV_Nostril8", "FACIAL_R_12IPV_Nostril10", "FACIAL_R_12IPV_Nostril11", "FACIAL_R_12IPV_Nostril12", "FACIAL_R_12IPV_Nostril14", "FACIAL_C_12IPV_LipUpperSkin1", "FACIAL_C_12IPV_LipUpperSkin2", "FACIAL_L_12IPV_LipUpperSkin", "FACIAL_R_12IPV_LipUpperSkin", "FACIAL_C_MouthUpper", "FACIAL_C_LipUpper", "FACIAL_L_12IPV_LipUpper1", "FACIAL_R_12IPV_LipUpper1", "FACIAL_L_12IPV_LipUpper2", "FACIAL_R_12IPV_LipUpper2", "FACIAL_L_12IPV_LipUpper3", "FACIAL_R_12IPV_LipUpper3", "FACIAL_L_12IPV_LipUpper4", "FACIAL_R_12IPV_LipUpper4", "FACIAL_L_LipUpper", "FACIAL_L_12IPV_LipUpper6", "FACIAL_L_12IPV_LipUpper7", "FACIAL_L_12IPV_LipUpper8", "FACIAL_L_12IPV_LipUpper9", "FACIAL_L_12IPV_LipUpper10", "FACIAL_L_12IPV_LipUpper11", "FACIAL_L_12IPV_LipUpper12", "FACIAL_L_12IPV_LipUpper14", "FACIAL_R_LipUpper", "FACIAL_R_12IPV_LipUpper6", "FACIAL_R_12IPV_LipUpper7", "FACIAL_R_12IPV_LipUpper8", "FACIAL_R_12IPV_LipUpper9", "FACIAL_R_12IPV_LipUpper10", "FACIAL_R_12IPV_LipUpper11", "FACIAL_R_12IPV_LipUpper12", "FACIAL_R_12IPV_LipUpper14", "FACIAL_L_LipUpperOuter", "FACIAL_L_12IPV_LipUpper16", "FACIAL_L_12IPV_LipUpper17", "FACIAL_L_12IPV_LipUpper18", "FACIAL_L_12IPV_LipUpper19", "FACIAL_L_12IPV_LipUpper20", "FACIAL_R_LipUpperOuter", "FACIAL_R_12IPV_LipUpper16", "FACIAL_R_12IPV_LipUpper17", "FACIAL_R_12IPV_LipUpper18", "FACIAL_R_12IPV_LipUpper19", "FACIAL_R_12IPV_LipUpper20", "FACIAL_L_LipCorner", "FACIAL_L_LipCorner1", "FACIAL_L_LipCorner2", "FACIAL_L_LipCorner3", "FACIAL_L_12IPV_LipCorner1", "FACIAL_L_12IPV_LipCorner2", "FACIAL_L_12IPV_LipCorner3", "FACIAL_R_LipCorner", "FACIAL_R_LipCorner1", "FACIAL_R_LipCorner2", "FACIAL_R_LipCorner3", "FACIAL_R_12IPV_LipCorner1", "FACIAL_R_12IPV_LipCorner2", "FACIAL_R_12IPV_LipCorner3", "FACIAL_L_JawBulge", "FACIAL_R_JawBulge", "FACIAL_L_JawRecess", "FACIAL_R_JawRecess", "FACIAL_L_Masseter", "FACIAL_R_Masseter", "FACIAL_L_12IPV_UnderChin3", "FACIAL_R_12IPV_UnderChin3", "FACIAL_L_12IPV_UnderChin5", "FACIAL_R_12IPV_UnderChin5", "FACIAL_L_12IPV_UnderChin6", "FACIAL_R_12IPV_UnderChin6", "FACIAL_C_LowerLipRotation", "FACIAL_C_12IPV_LipLowerSkin1", "FACIAL_L_12IPV_LipLowerSkin", "FACIAL_R_12IPV_LipLowerSkin", "FACIAL_L_12IPV_LipLowerOuterSkin1", "FACIAL_R_12IPV_LipLowerOuterSkin1", "FACIAL_C_MouthLower", "FACIAL_C_LipLower", "FACIAL_L_12IPV_LipLower1", "FACIAL_R_12IPV_LipLower1", "FACIAL_L_12IPV_LipLower2", "FACIAL_R_12IPV_LipLower2", "FACIAL_L_12IPV_LipLower3", "FACIAL_R_12IPV_LipLower3", "FACIAL_L_12IPV_LipLower4", "FACIAL_R_12IPV_LipLower4", "FACIAL_L_LipLower", "FACIAL_L_12IPV_LipLower6", "FACIAL_L_12IPV_LipLower7", "FACIAL_L_12IPV_LipLower8", "FACIAL_L_12IPV_LipLower9", "FACIAL_L_12IPV_LipLower10", "FACIAL_L_12IPV_LipLower11", "FACIAL_L_12IPV_LipLower12", "FACIAL_R_LipLower", "FACIAL_R_12IPV_LipLower6", "FACIAL_R_12IPV_LipLower7", "FACIAL_R_12IPV_LipLower8", "FACIAL_R_12IPV_LipLower9", "FACIAL_R_12IPV_LipLower10", "FACIAL_R_12IPV_LipLower11", "FACIAL_R_12IPV_LipLower12", "FACIAL_L_LipLowerOuter", "FACIAL_L_12IPV_LipLower16", "FACIAL_L_12IPV_LipLower17", "FACIAL_L_12IPV_LipLower18", "FACIAL_L_12IPV_LipLower19", "FACIAL_L_12IPV_LipLower20", "FACIAL_R_LipLowerOuter", "FACIAL_R_12IPV_LipLower16", "FACIAL_R_12IPV_LipLower17", "FACIAL_R_12IPV_LipLower18", "FACIAL_R_12IPV_LipLower19", "FACIAL_R_12IPV_LipLower20", "FACIAL_C_Jaw", "FACIAL_L_12IPV_Jawline1", "FACIAL_R_12IPV_Jawline1", "FACIAL_L_12IPV_Jawline2", "FACIAL_R_12IPV_Jawline2", "FACIAL_L_Jawline", "FACIAL_L_12IPV_Jawline3", "FACIAL_L_12IPV_Jawline4", "FACIAL_L_12IPV_Jawline5", "FACIAL_L_12IPV_Jawline6", "FACIAL_R_Jawline", "FACIAL_R_12IPV_Jawline3", "FACIAL_R_12IPV_Jawline4", "FACIAL_R_12IPV_Jawline5", "FACIAL_R_12IPV_Jawline6", "FACIAL_L_12IPV_ChinS4", "FACIAL_R_12IPV_ChinS4", "FACIAL_L_12IPV_Chin2", "FACIAL_R_12IPV_Chin2", "FACIAL_C_12IPV_Chin3", "FACIAL_C_12IPV_Chin4", "FACIAL_L_12IPV_Chin8", "FACIAL_L_12IPV_Chin13", "FACIAL_L_12IPV_Chin14", "FACIAL_R_12IPV_Chin14"];
var PARENTS_441 = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 6, 10, 11, 12, 13, 14, 15, 16, 13, 18, 19, 20, 13, 22, 23, 13, 25, 26, 27, 13, 29, 30, 31, 6, 33, 34, 35, 36, 37, 38, 39, 36, 41, 42, 43, 36, 45, 46, 36, 48, 49, 50, 36, 52, 53, 54, 1, 56, 57, 58, 59, 60, 59, 62, 59, 64, 59, 66, 59, 68, 57, 1, 71, 72, 73, 74, 75, 74, 77, 74, 79, 74, 81, 74, 83, 72, 8, 86, 86, 86, 86, 9, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 112, 112, 112, 112, 112, 112, 91, 119, 119, 119, 119, 119, 119, 119, 119, 119, 119, 119, 91, 131, 131, 131, 131, 131, 131, 131, 131, 131, 131, 131, 91, 143, 143, 143, 143, 143, 143, 91, 150, 150, 150, 150, 150, 150, 91, 157, 157, 157, 157, 157, 157, 91, 164, 164, 164, 164, 164, 164, 91, 91, 91, 173, 173, 173, 91, 177, 177, 177, 91, 181, 181, 91, 184, 91, 186, 186, 91, 189, 91, 191, 191, 191, 91, 195, 195, 195, 91, 199, 200, 91, 202, 203, 91, 205, 205, 205, 91, 209, 209, 209, 91, 213, 91, 215, 215, 91, 218, 218, 91, 221, 221, 91, 224, 224, 91, 227, 227, 91, 91, 91, 232, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 253, 253, 253, 91, 257, 257, 257, 91, 91, 91, 263, 263, 91, 266, 266, 91, 269, 269, 91, 272, 272, 91, 275, 276, 276, 276, 276, 275, 281, 281, 281, 281, 281, 281, 275, 288, 288, 288, 288, 288, 275, 294, 294, 294, 294, 294, 294, 294, 91, 91, 91, 91, 91, 306, 307, 307, 307, 307, 307, 307, 307, 307, 306, 316, 316, 316, 316, 316, 316, 316, 316, 306, 325, 325, 325, 325, 325, 325, 325, 325, 306, 334, 334, 334, 334, 334, 306, 340, 340, 340, 340, 340, 306, 346, 346, 346, 346, 346, 346, 306, 353, 353, 353, 353, 353, 353, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 372, 372, 372, 372, 372, 372, 378, 379, 379, 379, 379, 379, 379, 379, 379, 378, 388, 388, 388, 388, 388, 388, 388, 378, 396, 396, 396, 396, 396, 396, 396, 378, 404, 404, 404, 404, 404, 378, 410, 410, 410, 410, 410, 91, 416, 416, 416, 416, 416, 421, 421, 421, 421, 416, 426, 426, 426, 426, 416, 416, 416, 416, 416, 416, 416, 416, 416, 416];
var REST_TRANSLATIONS_441 = [0, -0, -0, 0.023344, 0.900783, -0, -1521e-6, -0, -0.035612, -0, 0, -0.063712, -0, 0, -0.071221, -0, 1e-6, -0.090417, -0, 1e-6, -0.128666, 5727e-6, 1e-6, -0.159028, 0, 1e-6, -0.052265, -36e-6, 1e-6, -0.054106, -933e-5, -0.011471, -0.101591, 1e-6, -1226e-6, -0.165581, 0, 0, -0.271682, 0, -0, -0.259356, -4406e-6, 0.018566, -0.027672, 0, -0, -0.04638, 0, 0, -0.029209, 0, 0, -0.018704, -2529e-6, 6926e-6, -0.0287, -0, -0, -0.049387, -0, -0, -0.040755, -0, -0, -0.031308, -0.013588, -0.022955, -0.016628, 0, -0, -0.04589, 0, 0, -0.028047, -1355e-6, -3889e-6, -0.02898, 0, -0, -0.054799, -0, -0, -0.046589, -0, -0, -0.029402, -2123e-6, -0.020517, -0.031495, -0, -0, -0.051824, 0, -0, -0.042275, 0, 0, -0.022987, -933e-5, 0.011473, -0.101591, 1e-6, 1221e-6, 0.165582, 0, 0, 0.271682, 0, -0, 0.259356, 4406e-6, -0.018566, 0.027672, 0, -0, 0.04638, -0, 0, 0.029209, -0, 0, 0.018704, 2529e-6, -6926e-6, 0.0287, -0, -0, 0.049387, 0, -0, 0.040755, -0, 0, 0.031308, 0.013588, 0.022955, 0.016628, -0, -0, 0.04589, 0, 0, 0.028047, 1355e-6, 3889e-6, 0.02898, 0, -0, 0.054799, 0, 0, 0.046589, -0, 0, 0.029402, 2123e-6, 0.020517, 0.031495, -0, 0, 0.051824, -0, -0, 0.042275, -0, -0, 0.022988, 1891e-6, 0.094935, 0.010807, 1e-6, -0, -0.418322, -0, -0, -0.392278, -0.139017, 2936e-6, -0.065634, 5855e-6, 0.047366, -0.011031, 1673e-6, 697e-6, 0.015431, 0.011036, 0.032097, -1184e-6, 361e-6, 3912e-6, 0.020927, 0.013339, 0.016396, 5849e-6, -1023e-6, 3598e-6, 0.02426, 0.011818, -0.028687, 9881e-6, -1502e-6, 777e-6, 0.031313, 0.015065, -248e-5, 7485e-6, -1603e-6, 2936e-6, 0.03033, -2e-6, -1e-6, -0.261888, 1891e-6, -0.094935, 0.010807, -1e-6, -0, 0.418322, 0, 0, 0.392278, 0.139017, -2936e-6, 0.065634, -0.015065, 248e-5, -7485e-6, 1603e-6, -2936e-6, -0.03033, -0.011818, 0.028687, -9881e-6, 1502e-6, -776e-6, -0.031313, -5855e-6, -0.047366, 0.011031, -1673e-6, -697e-6, -0.015431, -0.013339, -0.016396, -5849e-6, 1023e-6, -3598e-6, -0.02426, -0.011036, -0.032097, 1184e-6, -361e-6, -3912e-6, -0.020927, 2e-6, 1e-6, 0.261888, 0.026874, 4e-6, -2962e-6, 6313e-6, 0.03091, -0.025065, 6275e-6, 0.030867, 0.025048, -0.011196, 0.011833, -0.048657, -0.011328, 0.011698, 0.048782, -9899e-6, 5e-6, -0.040012, -0.11661, 0.077932, -59e-6, -0.128862, 0.048206, -13e-6, -0.133137, 8422e-6, 21e-6, -0.121244, -0.034068, 46e-6, -0.044079, 0.083333, -0.061966, -0.044096, 0.083246, 0.061837, -0.036218, 0.074804, -0.066002, -0.036234, 0.074759, 0.065998, -0.051973, 0.051465, -0.073208, -0.051888, 0.051468, 0.073015, -0.027945, 0.046024, -0.073847, -0.027937, 0.046006, 0.073747, -0.027355, 0.025024, -0.076776, -0.027373, 0.025055, 0.076999, -4736e-6, 0.066318, -0.071697, -474e-5, 0.066323, 0.071715, -5354e-6, 0.049423, -0.074053, -5383e-6, 0.049457, 0.073901, -5335e-6, 0.032464, -0.073732, -5363e-6, 0.032514, 0.073961, -0.043356, 0.110559, 237e-6, 4231e-6, 0.010024, -6377e-6, 4226e-6, 0.010127, 5855e-6, 675e-5, 9423e-6, -6186e-6, 674e-5, 9518e-6, 5672e-6, 0.013076, 7203e-6, -5153e-6, 0.013151, 7556e-6, 4735e-6, -0.044192, 0.108085, -0.017441, -3452e-6, 0.011842, 0.010352, -266e-6, 0.01179, 0.010523, 8139e-6, 9798e-6, 0.010885, -3851e-6, 0.012237, 3465e-6, -716e-6, 0.012148, 3706e-6, 8262e-6, 0.010239, 3889e-6, -4805e-6, 0.011573, -5662e-6, -1797e-6, 0.011831, -5203e-6, 6271e-6, 0.010252, -4264e-6, 0.014911, 4617e-6, 637e-5, 9354e-6, 7038e-6, -3791e-6, -0.04397, 0.108374, 0.016549, -3713e-6, 0.011772, -9511e-6, -514e-6, 0.011736, -9667e-6, 7859e-6, 9628e-6, -0.010002, -4119e-6, 0.012189, -2592e-6, -955e-6, 0.012082, -2827e-6, 7851e-6, 9851e-6, -3011e-6, -5058e-6, 0.011504, 6596e-6, 5891e-6, 0.010106, 5131e-6, -2037e-6, 0.011622, 6109e-6, 0.014837, 4686e-6, -5407e-6, 9275e-6, 7089e-6, 4746e-6, -0.048965, 0.10091, -0.032655, 251e-6, 0.012773, 4337e-6, 309e-5, 0.013531, 4935e-6, 0.010382, 0.012194, 5993e-6, 96e-6, 0.010819, -5956e-6, 2537e-6, 0.011894, -5308e-6, 9384e-6, 0.012217, -3328e-6, -0.048747, 0.100187, 0.031474, 171e-6, 0.013687, -3488e-6, 2985e-6, 0.014316, -4104e-6, 0.010257, 0.013387, -5181e-6, 104e-6, 0.011533, 6665e-6, 246e-5, 0.012713, 6078e-6, 9311e-6, 0.01343, 419e-5, -0.044651, 0.092698, -0.046338, -5197e-6, 9368e-6, 158e-5, 2266e-6, 0.01155, 3174e-6, 4541e-6, 0.012468, 3594e-6, 4306e-6, 6555e-6, -914e-5, 7815e-6, 9752e-6, -4401e-6, 0.010869, 2709e-6, -0.015058, -0.04404, 0.092692, 0.045906, -5769e-6, 9416e-6, -1444e-6, 1665e-6, 0.011667, -3034e-6, 3866e-6, 0.012614, -3427e-6, 3689e-6, 6894e-6, 9322e-6, 7206e-6, 0.010271, 4653e-6, 0.010248, 2999e-6, 0.015227, -0.027106, 0.110394, -0.016668, -0.027101, 0.110471, 0.016676, -0.034431, 0.110252, -0.034322, 3868e-6, 686e-6, 0.010512, 958e-6, 1653e-6, -62e-6, 2419e-6, -1088e-6, -0.012043, -0.034395, 0.110258, 0.03446, 3862e-6, 688e-6, -0.010731, 904e-6, 1637e-6, -88e-6, 2359e-6, -1079e-6, 0.011928, -0.031782, 0.108184, -0.033039, 439e-6, 866e-6, 219e-6, 1221e-6, -103e-6, -0.011184, -0.031718, 0.108238, 0.033032, 1105e-6, -86e-6, 0.011223, -0.022654, 0.095825, -0.031836, 4e-4, 0.016401, -1299e-6, 704e-6, 0.012668, -0.010221, -0.022663, 0.095706, 0.031881, 747e-6, 0.012799, 0.010162, -0.022663, 0.095822, -0.03184, 1837e-6, 0.01395, 6634e-6, 557e-6, 0.01641, -1307e-6, 1427e-6, 0.012514, -97e-4, -0.022665, 0.095704, 0.031888, 1905e-6, 0.013957, -6721e-6, 589e-6, 0.016487, 1178e-6, 1377e-6, 0.012651, 9637e-6, -0.022666, 0.095837, -0.031841, 2e-6, 7e-6, -3e-6, 437e-6, 0.012141, -701e-6, -0.022654, 0.095745, 0.031905, -0, 0, -0, 388e-6, 0.012188, 712e-6, -0.022656, 0.095826, -0.031846, -1933e-6, 0.013811, 6137e-6, -1165e-6, 0.015033, -1647e-6, -441e-6, 0.011692, -9329e-6, -0.022665, 0.095704, 0.031888, -1924e-6, 0.013866, -6169e-6, -1165e-6, 0.015101, 1601e-6, -481e-6, 0.011823, 9337e-6, -0.022666, 0.095821, -0.031839, 2146e-6, 0.013233, -0.010271, -0.022671, 0.095709, 0.031884, -661e-6, 0.015993, -5946e-6, 59e-5, 0.016511, 2057e-6, -0.018861, 0.106402, -0.018159, -2238e-6, 348e-6, -1337e-6, 1457e-6, 548e-6, -246e-5, -0.018642, 0.10623, 0.018044, -2387e-6, 508e-6, 1454e-6, 1282e-6, 665e-6, 2586e-6, -0.020522, 0.100477, -0.045451, -1583e-6, 183e-5, 1373e-6, 1202e-6, 479e-6, 282e-6, -0.020661, 0.099826, 0.045568, -1567e-6, 2217e-6, -1886e-6, 1299e-6, 947e-6, -752e-6, -0.020172, 0.098095, -0.048848, -0.020234, 0.098049, 0.048835, -8836e-6, 0.1028, -0.035528, -1019e-6, 386e-5, -2949e-6, -0.02807, 0.08347, -0.062583, -0.028069, 0.083439, 0.062601, -0.032975, 0.119318, -5309e-6, -0.032931, 0.119656, 5339e-6, -0.024691, 0.120183, -49e-6, -0.024071, 0.119121, -4049e-6, -0.024084, 0.119358, 4075e-6, -0.020829, 0.109562, -0.012152, -0.020936, 0.109426, 0.012017, -0.019389, 0.122187, -49e-6, -7826e-6, 0.129767, -82e-6, -0.018297, 0.120549, -516e-5, -0.018311, 0.120608, 511e-5, -7032e-6, 0.128249, -5421e-6, -7051e-6, 0.128274, 5305e-6, -0.015172, 0.116382, -9218e-6, -0.015198, 0.116425, 9224e-6, -4615e-6, 0.12374, -9834e-6, -4617e-6, 0.123792, 9808e-6, 0.049129, 0.096631, -0.03713, -1243e-6, 73e-4, 0.014302, 3829e-6, 5895e-6, 0.013934, 0.018528, 491e-5, 115e-5, 0.050119, 0.097303, 0.036212, -2115e-6, 7359e-6, -0.01315, 2932e-6, 5914e-6, -0.012756, 0.017608, 4995e-6, -8e-6, 0.026135, 0.114987, -0.02213, 0.026266, 0.115159, 0.021986, 0.043391, 0.082007, -0.048853, 0.015543, 5661e-6, 6178e-6, 0.013463, 3991e-6, -9665e-6, 0.04574, 0.083647, 0.047902, 0.013434, 5413e-6, -4009e-6, 0.011294, 3505e-6, 0.011859, 4762e-6, 9472e-6, -0.071052, 0, -0, -0, 0.021144, 0.011921, -7121e-6, 4829e-6, 9528e-6, 0.071128, 0, -0, -0, 0.021066, 0.011921, 7004e-6, -5446e-6, 0.120997, -19e-6, 0.031558, -2201e-6, 108e-6, -3152e-6, -407e-6, -5733e-6, -3213e-6, -45e-5, 5652e-6, -1177e-6, 6603e-6, -23e-6, 4874e-6, -493e-6, -61e-6, 0.022215, 7442e-6, 502e-6, -0.010205, 4842e-6, -501e-6, -2376e-6, 8496e-6, -482e-6, 5429e-6, 7026e-6, -443e-6, -0.010055, 288e-6, 7985e-6, -2922e-6, 2642e-6, 9997e-6, 312e-5, 1051e-6, 0.010678, 0.022921, -2186e-6, -0.014186, -107e-6, -0.010578, -2407e-6, 3769e-6, 219e-6, -3097e-6, 5797e-6, -8801e-6, 77e-6, 8395e-6, -2484e-6, 4991e-6, 0.013831, -5613e-6, 1558e-6, 0.022617, -1818e-6, 0.013771, -9532e-6, 7031e-6, -416e-6, -2937e-6, 9141e-6, 1418e-6, 283e-6, -0.010902, 2779e-6, 3949e-6, -336e-6, 3508e-6, 6058e-6, -9189e-6, 396e-6, 8584e-6, -3016e-6, -4644e-6, 0.014072, -6087e-6, -1283e-6, 0.032767, 0.126467, 36e-6, 0.03778, 0.127802, 17e-6, 0.034508, 0.123885, -0.013513, 0.034433, 0.123875, 0.013516, 0.048252, 0.093357, 94e-6, -5301e-6, 0.030169, -94e-6, -6138e-6, 5803e-6, -4074e-6, -6183e-6, 5836e-6, 4095e-6, 2511e-6, 5655e-6, -4223e-6, 2502e-6, 5664e-6, 4211e-6, 6877e-6, 84e-6, -3463e-6, 685e-5, 71e-6, 3445e-6, 3084e-6, -5263e-6, -2925e-6, 3081e-6, -5258e-6, 2973e-6, -4195e-6, 0.026608, -0.012188, -6598e-6, 6588e-6, 5386e-6, 1817e-6, 6497e-6, 4839e-6, -5083e-6, 5141e-6, -4678e-6, 3424e-6, 4013e-6, -3428e-6, 621e-5, 123e-5, 45e-4, 592e-5, -336e-6, -2252e-6, 2751e-6, -3917e-6, 4196e-6, 228e-5, -4713e-6, -1789e-6, -4668e-6, 0.027018, 0.011648, -6267e-6, 6279e-6, -4874e-6, 2183e-6, 6117e-6, -4352e-6, -4711e-6, 4705e-6, 5106e-6, 3772e-6, 3623e-6, 3893e-6, 6519e-6, 851e-6, -401e-5, 623e-5, -693e-6, 2734e-6, 3119e-6, -4207e-6, -3643e-6, 2614e-6, -5007e-6, 231e-5, -2163e-6, 0.021478, -0.019756, -3344e-6, 596e-5, -2601e-6, 3905e-6, 3813e-6, 1287e-6, 3988e-6, 731e-6, -3433e-6, 5359e-6, -105e-6, 2383e-6, 4522e-6, -226e-5, -1601e-6, -2783e-6, 0.021683, 0.019446, -2681e-6, 5692e-6, 2794e-6, 4446e-6, 3559e-6, -962e-6, 4601e-6, 476e-6, 3796e-6, 5858e-6, -341e-6, -2057e-6, 509e-5, -2497e-6, 1951e-6, 2965e-6, 0.014554, -0.025806, -47e-6, 5676e-6, -3435e-6, -3501e-6, -7577e-6, -567e-6, 4246e-6, -7402e-6, 1802e-6, 253e-6, 2557e-6, 2701e-6, -1198e-6, 6051e-6, 126e-6, 3126e-6, 4012e-6, 4e-6, 3103e-6, 0.014129, 0.02575, -138e-6, 5992e-6, 3102e-6, -3694e-6, -7314e-6, 207e-6, 4052e-6, -7102e-6, -2161e-6, 274e-6, 2886e-6, -2942e-6, -1253e-6, 6279e-6, -463e-6, 3095e-6, 4334e-6, -224e-6, 0.037145, 0.045724, -0.068915, 0.037196, 0.045755, 0.068858, 945e-5, 0.036355, -0.073302, 9485e-6, 0.036511, 0.073432, 0.015698, 0.057461, -0.07068, 0.015661, 0.057466, 0.070567, 0.093906, 0.076728, -0.024185, 0.094238, 0.076679, 0.024255, 0.077759, 0.067926, -0.048138, 0.077681, 0.06788, 0.048149, 0.081184, 0.047982, -0.04592, 0.081197, 0.047893, 0.046068, 0.022711, 0.035839, 937e-6, -0.022568, 0.092507, -899e-6, -0.018216, 0.091304, -0.015145, -0.018222, 0.091469, 0.013357, -0.021996, 0.086003, -0.022726, -0.021872, 0.086086, 0.020952, -0.016141, 0.061257, -92e-5, 7685e-6, 0.027902, -215e-6, 724e-5, 1064e-6, -4565e-6, 7285e-6, 1074e-6, 5022e-6, -1345e-6, 64e-4, -4536e-6, -1377e-6, 644e-5, 5003e-6, -7508e-6, 1178e-6, -344e-5, -7551e-6, 1175e-6, 3879e-6, -4332e-6, -5021e-6, -2724e-6, -4355e-6, -5042e-6, 3195e-6, 6884e-6, 0.025082, -9973e-6, 7759e-6, 3419e-6, 4e-5, -1495e-6, 7266e-6, 1074e-6, 7003e-6, 3011e-6, -6975e-6, -1828e-6, 4741e-6, -5203e-6, -7355e-6, 228e-5, 1951e-6, -6548e-6, 798e-6, -3499e-6, -3938e-6, -3661e-6, 2166e-6, 6949e-6, 0.025205, 0.01041, 7776e-6, 3108e-6, -422e-6, -1621e-6, 7127e-6, -1481e-6, 7071e-6, 2688e-6, 6611e-6, -1908e-6, 4557e-6, 473e-5, -7454e-6, 2042e-6, -2372e-6, -6633e-6, 548e-6, 3046e-6, -4044e-6, -3945e-6, -2523e-6, 5915e-6, 0.021084, -0.017959, 4628e-6, 3873e-6, -3218e-6, -2172e-6, 4193e-6, 784e-6, -2806e-6, 152e-5, -4243e-6, -5573e-6, 1325e-6, 1984e-6, -4517e-6, -888e-6, -2442e-6, 6402e-6, 0.020331, 0.018205, 412e-5, 4362e-6, 2758e-6, -2794e-6, 468e-5, -1365e-6, -3378e-6, 198e-5, 3679e-6, -619e-5, 1779e-6, -256e-5, -5099e-6, -441e-6, 1884e-6, 0.022711, 0.035839, 937e-6, 9503e-6, 0.099572, -0.015498, 9578e-6, 0.0997, 0.013607, 0.023235, 0.08711, -0.0176, 0.023355, 0.087235, 0.015672, 8208e-6, 0.050305, -0.053218, -1654e-6, 7963e-6, -5192e-6, 0.011921, 0.012655, -82e-6, -597e-5, -0.020915, -7104e-6, 0.012227, -0.018867, -1766e-6, 867e-5, 0.050943, 0.049277, -2363e-6, 6762e-6, 6923e-6, 0.011216, 0.011498, 1889e-6, -6728e-6, -0.022019, 8591e-6, 0.011292, -0.020094, 3079e-6, 5563e-6, 0.091083, -0.029372, 5616e-6, 0.091094, 0.027552, -8111e-6, 0.102913, -7436e-6, -8178e-6, 0.103057, 5551e-6, -2789e-6, 0.104789, -974e-6, 472e-5, 0.104023, -986e-6, -4408e-6, 0.103616, -0.010336, -2448e-6, 0.103151, -0.013064, 528e-5, 0.101868, -0.014763, 5266e-6, 0.101768, 0.012807];
var REST_ROTATIONS_441 = [0, -0, -0, -1, -0.706993, 0.012667, 0.012667, -0.706993, 2e-6, 0.095412, 0, -0.995438, 0, -0.063843, 0, -0.99796, 3e-6, -0.082862, -0, -0.996561, 0, -0.074395, 0, -0.997229, -0, 0.013375, 0, -0.999911, -0, 0.200689, -0, -0.979655, -0, -7894e-6, -0, -0.999969, 0, -0.099543, -0, -0.995033, 0.747542, 0.053759, 0.078301, -0.657388, 0.384642, 0.011175, -0.026035, -0.922631, 0, 0.314382, -0, -0.949297, 0, -0, -0.707107, -0.707107, -0.181012, -0.087497, -0.067279, -0.977268, -0, -0.104528, 0, -0.994522, 0, -0.173648, -0, -0.984808, -0, -0.034899, 0, -0.999391, -0.104513, 1824e-6, -0.017357, -0.99437, 0, -0.156434, -0, -0.987688, -0, -0.21644, -0, -0.976296, -0, -0.043619, -0, -0.999048, 0.337145, 0.044699, 0.560672, -0.754972, 0, -0.173648, -0, -0.984808, 0, -0.087156, 0, -0.996195, -9023e-6, 0.043556, 6594e-6, -0.998989, -0, -0.207912, 0, -0.978148, -0, -0.173648, 0, -0.984808, -0, -0.034899, -0, -0.999391, 0.052208, 3651e-6, 0.069661, -0.996197, 0, -0.173648, 0, -0.984808, 0, -0.104528, -0, -0.994522, -0, -0.034899, -0, -0.999391, 0.078299, -0.657369, -0.747559, -0.053762, 0.384628, 0.01117, -0.026038, -0.922637, -0, 0.314382, 0, -0.949297, -0, 0, -0.707107, -0.707107, -0.181012, -0.087497, -0.067279, -0.977268, 0, -0.104528, 0, -0.994522, -0, -0.173648, 0, -0.984808, 0, -0.034899, 0, -0.999391, -0.104513, 1824e-6, -0.017357, -0.99437, 0, -0.156434, -0, -0.987688, -0, -0.21644, -0, -0.976296, 0, -0.043619, -0, -0.999048, 0.337145, 0.044699, 0.560672, -0.754972, -0, -0.173648, 0, -0.984808, 0, -0.087156, -0, -0.996195, -9023e-6, 0.043556, 6594e-6, -0.998989, 0, -0.207912, -0, -0.978148, 0, -0.173648, -0, -0.984808, 0, -0.034899, 0, -0.999391, 0.052209, 3651e-6, 0.069661, -0.996197, 0, -0.173648, 0, -0.984808, -0, -0.104528, 0, -0.994522, 0, -0.034899, -0, -0.999391, -0.074046, 0.996952, -0.022745, -9288e-6, 0, 9016e-6, 0, -0.999959, 0.024633, 0, 0, -0.999697, 0, 0.707107, -0, -0.707107, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 0.037269, 0.028423, -2239e-6, -0.998898, 0, -0, -0, -1, 0.031927, 0.074128, -4331e-6, -0.996728, -0, 0.104528, -0, -0.994522, 0, -0, -0, -1, -0.022745, -9288e-6, 0.074046, -0.996952, 0, 9016e-6, 0, -0.999959, 0.024633, 0, 0, -0.999697, 0, 0.707107, -0, -0.707107, 0.031927, 0.074128, -4331e-6, -0.996728, -0, 0.104528, -0, -0.994522, 0.037269, 0.028423, -2239e-6, -0.998898, -0, -0, 0, -1, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 6788e-6, 0.11322, -0.03924, -0.992772, 0, 0.087156, 0, -0.996195, 0, -0, 0, -1, 0.547286, 0.447743, 0.447747, -0.547291, 0.242088, -0.09698, 0.128375, -0.956822, -0.242088, 0.09698, 0.128375, -0.956822, 0.40361, -0.117599, 0.128959, -0.898131, -0.40361, 0.117599, 0.128959, -0.898131, 0.499997, 0.499998, 0.500002, -0.500003, 0, -0, 0.382683, -0.92388, 0, -0, 0.258819, -0.965926, 0, -0, 0.087156, -0.996195, -0, -0, -0.087156, -0.996195, -0.086551, -0.072775, 0.303122, -0.946219, 0.086551, 0.072775, 0.303122, -0.946219, -0.094233, -0.062509, 0.194059, -0.974451, 0.094233, 0.062509, 0.194059, -0.974451, -0.094233, -0.062509, 0.194059, -0.974451, 0.094233, 0.062509, 0.194059, -0.974451, -0.079983, 7709e-6, 0.120116, -0.989503, 0.079983, -7709e-6, 0.120116, -0.989503, -0.034866, -1522e-6, 0.043593, -0.99844, 0.034866, 1522e-6, 0.043593, -0.99844, -0.087126, -2281e-6, 0.026077, -0.995853, 0.087126, 2281e-6, 0.026077, -0.995853, 0, -0, 0.026177, -0.999657, 0, -0, 0.026177, -0.999657, 0, -0, 0.043619, -0.999048, 0, -0, 0.043619, -0.999048, -0, -0, -0.043619, -0.999048, -0, -0, 0.043619, -0.999048, -0, -0, 0.043619, -0.999048, 0, -0, 0.087156, -0.996195, 0, -0, 0.087156, -0.996195, 0, -0, 0.087156, -0.996195, 0, -0, 0.087156, -0.996195, 0.069626, -4259e-6, -0.0609, -0.995703, -0, -0, 0.026177, -0.999657, -0.036644, 0.01338, 0.112512, -0.992884, -0.036644, 0.01338, 0.112512, -0.992884, -0, -0, 0.026177, -0.999657, -0.036644, 0.01338, 0.112512, -0.992884, -0.036644, 0.01338, 0.112512, -0.992884, 0.121753, 5316e-6, 0.043294, -0.991601, 0, -0, 0.052336, -0.99863, 0, 0, 0.207912, -0.978148, -0.081275, -0.266854, 0.266854, -0.922482, -0.033411, -0.073002, 0.277817, -0.957273, -0.069626, 4259e-6, -0.0609, -0.995703, 0, 0, 0.026177, -0.999657, 0.036644, -0.01338, 0.112512, -0.992884, 0.036644, -0.01338, 0.112512, -0.992884, 0, 0, 0.026177, -0.999657, 0.036644, -0.01338, 0.112512, -0.992884, 0.036644, -0.01338, 0.112512, -0.992884, -0.121753, -5316e-6, 0.043294, -0.991601, 0, -0, 0.207912, -0.978148, -0, -0, 0.052336, -0.99863, 0.081275, 0.266854, 0.266854, -0.922482, 0.033411, 0.073002, 0.277818, -0.957273, 0.175704, 0.020647, -0.071179, -0.981649, 0.061368, 0.043004, -6039e-6, -0.99717, 0.061368, 0.043004, -6039e-6, -0.99717, 0.050121, 0.055707, 0.21843, -0.972971, 0.061368, 0.043004, -6039e-6, -0.99717, 0.061368, 0.043004, -6039e-6, -0.99717, 0.050121, 0.055707, 0.21843, -0.972971, -0.175704, -0.020647, -0.071179, -0.981649, -0.061368, -0.043004, -6039e-6, -0.99717, -0.061368, -0.043004, -6039e-6, -0.99717, -0.050121, -0.055707, 0.21843, -0.972971, -0.061368, -0.043004, -6039e-6, -0.99717, -0.061368, -0.043004, -6039e-6, -0.99717, -0.050121, -0.055707, 0.21843, -0.972971, 0.255661, 0.079231, -0.121536, -0.955818, 0.04564, 0.03214, -0.059434, -0.99667, 0.04564, 0.03214, -0.059434, -0.99667, 0.102602, 0.0264, 0.088483, -0.990428, 0.091963, 0.081362, -0.053003, -0.991017, 0.09618, 0.095424, 0.095424, -0.986173, 0.09618, 0.095424, 0.095424, -0.986173, -0.255661, -0.079231, -0.121536, -0.955819, -0.04564, -0.03214, -0.059434, -0.99667, -0.04564, -0.03214, -0.059434, -0.99667, -0.102602, -0.0264, 0.088482, -0.990428, -0.091963, -0.081362, -0.053003, -0.991017, -0.09618, -0.095424, 0.095424, -0.986173, -0.09618, -0.095424, 0.095424, -0.986173, -8996e-6, -0.14974, 0.115766, -0.981884, 8996e-6, 0.14974, 0.115766, -0.981884, 0.084258, 0.064553, 0.048688, -0.993158, -0.078936, -0.103521, -451e-6, -0.99149, -0, -0, 0, -1, 0.086993, 0.060816, 5321e-6, -0.994337, -0.084258, -0.064553, 0.048688, -0.993158, 0.078936, 0.103521, -451e-6, -0.99149, -0, 0, -0, -1, -0.086993, -0.060816, 5321e-6, -0.994337, 0.150867, 0.079694, -0.030106, -0.984877, -0.087488, -412e-5, -0.051375, -0.994831, 0.071004, 0.022428, -0.050367, -0.995951, -0.150867, -0.079694, -0.030106, -0.984877, -0.071004, -0.022428, -0.050367, -0.995951, -0, -0, -0.224951, -0.97437, -0, -0, -0, -1, 0.165697, 0.048734, -8553e-6, -0.984935, -0, -0, -0.224951, -0.97437, -0.165697, -0.048734, -8553e-6, -0.984935, -0, -0, -0.147809, -0.989016, -0.121406, -0.086506, 0.010622, -0.988769, 0, -0, -0, -1, 0.165697, 0.048734, -8553e-6, -0.984935, -0, -0, -0.147809, -0.989016, 0.121406, 0.086506, 0.010622, -0.988769, 0, -0, -0, -1, -0.165697, -0.048734, -8553e-6, -0.984935, 0, -0, -0, -1, 0, -0, -0, -1, -0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, -0, -0, -0, -1, 0, -0, 0.284015, -0.95882, -0.078459, -0, 0, -0.996917, 0, -0, 0, -1, 0.182236, 0, 0, -0.983255, 0, -0, 0.284015, -0.95882, 0.078459, -0, -0, -0.996917, 0, -0, 0, -1, -0.182236, 0, -0, -0.983255, 0, -0, 0.317305, -0.948324, 0.182236, 0, 0, -0.983255, 0, -0, 0.317305, -0.948324, 0.078459, 0, 0, -0.996917, -0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.382683, -0, -0, -0.92388, 0, -0, -0, -1, 0, -0, -0, -1, -0.382683, -0, -0, -0.92388, 0, -0, -0, -1, 0, -0, -0, -1, 0.252684, 0.209065, 0.056019, -0.94303, -0.252684, -0.209065, 0.056019, -0.94303, 0.139756, 0.022271, -0.022271, -0.989685, 0.088482, -0.102602, 8182e-6, -0.990746, -0.215028, -0.035072, 0.263565, -0.939716, 0.215028, 0.035072, 0.263565, -0.939716, 0, -0, 0.043619, -0.999048, 0, -0, 0.043619, -0.999048, 0, -0, 0.043619, -0.999048, 0, -0, 0.043619, -0.999048, 0, -0, 0.043619, -0.999048, 0.293995, 0.122907, 7616e-6, -0.947841, -0.293995, -0.122906, 7616e-6, -0.947841, -0, -0, -0.21644, -0.976296, -0, -0, -0.21644, -0.976296, 0.300095, 0.066686, -0.206707, -0.928853, -0.300095, -0.066686, -0.206707, -0.928853, 0.300095, 0.066686, -0.206707, -0.928853, -0.300095, -0.066686, -0.206707, -0.928853, 0.311524, 0.099017, -0.217569, -0.91968, -0.311524, -0.099017, -0.217569, -0.91968, 0.311524, 0.099017, -0.217569, -0.91968, -0.311524, -0.099017, -0.217569, -0.91968, 0.377418, -0.0238, 0.057877, -0.923926, -0.041021, -0.057036, -0.102151, -0.992285, -0.017217, 0.113333, -9179e-6, -0.993365, -0.016801, 0.069895, -9921e-6, -0.997364, -0.377418, 0.0238, 0.057876, -0.923926, 0.041021, 0.057036, -0.102151, -0.992285, 0.017217, -0.113333, -9179e-6, -0.993365, 0.016801, -0.069895, -9921e-6, -0.997364, 0.125849, 0.363802, -0.033311, -0.922334, -0.125849, -0.363802, -0.033311, -0.922334, 0.42696, -0.057743, 0.03455, -0.901763, -0.087156, -0, 0, -0.996195, 0.087156, -0, -0, -0.996195, -0.42696, 0.057743, 0.03455, -0.901763, 0.087156, -0, -0, -0.996195, -0.087156, 0, -0, -0.996195, 685e-6, 0.026168, -0.026168, -0.999315, -0, -0, -0, -1, -0, -0, -0, -1, -685e-6, -0.026168, -0.026168, -0.999315, 0, -0, -0, -1, 0, -0, -0, -1, -0, -0, -0.130526, -0.991445, 0, -0, 0.130526, -0.991445, -0.172987, 0.015134, -0.085832, -0.98106, 0.172987, -0.015134, -0.085832, -0.98106, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, 0.087156, -0.996195, 0, -0, -0.173648, -0.984808, 0, -0, -0, -1, -0, 0, 0.173648, -0.984808, -0.292801, -0.053279, -0.16461, -0.94039, -0.367254, -0.038092, 0.037577, -0.92858, -0.361912, -0.073116, 0.126405, -0.920704, -0.130506, -2278e-6, 0.017303, -0.991294, 0.156381, 4095e-6, 0.025855, -0.98735, 0.094592, -0.062428, -0.02319, -0.993286, 0.29633, -0.082024, 0.027557, -0.951158, 0.29633, -0.082024, 0.027557, -0.951158, 0.29633, -0.082024, 0.027557, -0.951158, 0.130506, 2278e-6, 0.017303, -0.991294, 0.069661, -3651e-6, -0.052208, -0.996197, 0.069661, -3651e-6, -0.052208, -0.996197, -0.156381, -4095e-6, 0.025855, -0.98735, -0.094592, 0.062428, -0.02319, -0.993286, -0.29633, 0.082024, 0.027557, -0.951158, -0.29633, 0.082024, 0.027557, -0.951158, -0.29633, 0.082024, 0.027557, -0.951158, -0, -0, -0.043619, -0.999048, -0, -0, -0.043619, -0.999048, 0.117487, 0.061262, -0.061262, -0.989288, -0.117487, -0.061262, -0.061262, -0.989288, 0, -0, -0, -1, 0, -0, -0.087156, -0.996195, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.160131, 0.037879, -0.077809, -0.983295, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, -0.160131, -0.037879, -0.077809, -0.983295, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, -0, -0, -0, -1, 0.229385, 0.098333, -0.098333, -0.96335, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, -0.229385, -0.098333, -0.098333, -0.96335, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.207912, -0, 0, -0.978148, -0.087156, -0, -0, -0.996195, -0.258819, 0, -0, -0.965926, -0.258819, 0, -0, -0.965926, -0.258819, 0, -0, -0.965926, -0.258819, 0, -0, -0.965926, -0.258819, 0, -0, -0.965926, -0.207912, -0, -0, -0.978148, 0.087156, 0, 0, -0.996195, 0.258819, -0, -0, -0.965926, 0.258819, -0, -0, -0.965926, 0.258819, -0, -0, -0.965926, 0.258819, -0, -0, -0.965926, 0.258819, -0, -0, -0.965926, -0.086824, -7596e-6, 0.086824, -0.992404, 0.086824, 7596e-6, 0.086824, -0.992404, 0.017442, 0.034894, 609e-6, -0.999239, -0.017442, -0.034894, 609e-6, -0.999239, -0.112927, -7897e-6, 0.069308, -0.991152, 0.112928, 7897e-6, 0.069308, -0.991152, 0.256508, -0.029158, 0.417475, -0.871245, -0.256508, 0.029158, 0.417474, -0.871245, 0.354972, -0.082338, 0.402471, -0.839781, -0.354972, 0.082338, 0.402471, -0.839781, 0.354972, -0.082338, 0.402471, -0.839781, -0.354972, 0.082338, 0.402471, -0.839781, 0, -0, 0.34202, -0.939693, 0, -0, -0.21644, -0.976296, 0.134957, -34e-5, -0.252048, -0.958258, -0.134957, 34e-5, -0.252048, -0.958258, 0.252897, -2125e-6, -0.280862, -0.925827, -0.252897, 2125e-6, -0.280862, -0.925827, -0, -0, -0.34202, -0.939693, 0, -0, 0.087156, -0.996195, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.129488, -0.027254, 0.092741, -0.986858, -0, -0, 0, -1, -0, -0, 0, -1, -0, -0, 0, -1, -0, -0, 0, -1, -0, -0, 0, -1, -0, -0, 0, -1, -0, -0, 0, -1, -0.129488, 0.027254, 0.092741, -0.986858, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.232208, -0.03184, 0.091272, -0.967851, -0, 0, -0, -1, -0, 0, -0, -1, -0, 0, -0, -1, -0, 0, -0, -1, -0, 0, -0, -1, -0.232208, 0.03184, 0.091272, -0.967851, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, 0.34202, -0.939693, 0.095352, -0.019437, 0.253917, -0.962318, -0.095353, 0.019437, 0.253917, -0.962318, 0.056937, -0.023584, 0.380197, -0.92285, -0.056937, 0.023584, 0.380197, -0.92285, -0.166979, -2604e-6, -0.132939, -0.976954, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0, -0, -0, -1, 0.166979, 2604e-6, -0.132939, -0.976954, -0, 0, -0, -1, -0, 0, -0, -1, -0, 0, -0, -1, -0, 0, -0, -1, 0.373906, -0.049951, -0.220707, -0.899438, -0.373905, 0.049951, -0.220707, -0.899438, -0, -0, -0.300706, -0.953717, -0, -0, -0.300706, -0.953717, -0, -0, 0.043619, -0.999048, -0, -0, 0.043619, -0.999048, 0.15634, 4979e-6, -0.289618, -0.944275, 0.145646, 0.04954, 0.04954, -0.986853, 0.145646, 0.04954, 0.04954, -0.986853, -0.145646, -0.04954, 0.04954, -0.986853];

// src/loader/skeleton/index.ts
var FACIAL_PREFIX = "FACIAL_";
function getStripped1185Names(library) {
  if (!library.skeleton1185Names) return void 0;
  if (!library.skeleton1185StrippedNames) {
    library.skeleton1185StrippedNames = library.skeleton1185Names.filter(
      (n) => !n.startsWith(FACIAL_PREFIX)
    );
  }
  return library.skeleton1185StrippedNames;
}
function loadSkeletonLibrary() {
  return {
    boneNames: BONE_NAMES,
    skeleton1185Names: SKELETON_1185_NAMES,
    stdMaleRestTranslations: new Float32Array(REST_TRANSLATIONS),
    stdMaleRestRotations: new Float32Array(REST_ROTATIONS),
    stdMaleParents: new Int32Array(PARENTS),
    boneNames441: BONE_NAMES_441,
    restTranslations441: new Float32Array(REST_TRANSLATIONS_441),
    restRotations441: new Float32Array(REST_ROTATIONS_441),
    parents441: new Int32Array(PARENTS_441)
  };
}

// src/anim/animation-conversion.ts
var _mat = new Mat4();
var _pos = new Vec3();
var _rot = new Quat();
var _scale2 = new Vec3();
var _delta = new Quat();
function sourceFrames(animationData) {
  const numFrames = animationData.numFrames;
  if (!animationData.keyframeFrames?.length) {
    const frames = new Float32Array(numFrames);
    for (let f = 0; f < numFrames; f++) frames[f] = f;
    return frames;
  }
  return Float32Array.from(animationData.keyframeFrames.filter((f) => f >= 0 && f < numFrames)).sort();
}
function decomposeBone(data, numBones, bone, frames, extract2 = extractBonePose, reference = null) {
  const n = frames.length;
  const positions = new Float32Array(n * 3);
  const rotations = new Float32Array(n * 4);
  const scales = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const offset = (frames[k] * numBones + bone) * 16;
    for (let i = 0; i < 16; i++) _mat.data[i] = data[offset + i];
    extract2(_mat, _pos, _rot, _scale2);
    if (reference) {
      _pos.sub(reference.position).add(reference.targetPosition);
      _delta.mul2(reference.inverseRotation, _rot);
      _rot.mul2(reference.targetRotation, _delta);
      _rot.normalize();
    }
    positions[k * 3] = _pos.x;
    positions[k * 3 + 1] = _pos.y;
    positions[k * 3 + 2] = _pos.z;
    rotations[k * 4] = _rot.x;
    rotations[k * 4 + 1] = _rot.y;
    rotations[k * 4 + 2] = _rot.z;
    rotations[k * 4 + 3] = _rot.w;
    scales[k * 3] = _scale2.x;
    scales[k * 3 + 1] = _scale2.y;
    scales[k * 3 + 2] = _scale2.z;
  }
  return { frames, positions, rotations, scales };
}
var BASIS_EPSILON = 1e-8;
function normalizeVector(x, y, z) {
  const len = Math.hypot(x, y, z);
  if (len <= BASIS_EPSILON) return [0, 0, 0];
  return [x / len, y / len, z / len];
}
function fallbackOrthogonalAxis(x, y, z) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax <= ay && ax <= az) return [1, 0, 0];
  if (ay <= az) return [0, 1, 0];
  return [0, 0, 1];
}
function orthonormalizeBasis(mat) {
  const d = mat.data;
  let [x0, x1, x2] = normalizeVector(d[0], d[1], d[2]);
  if (x0 === 0 && x1 === 0 && x2 === 0) x0 = 1;
  let y0 = d[4];
  let y1 = d[5];
  let y2 = d[6];
  const xy = x0 * y0 + x1 * y1 + x2 * y2;
  y0 -= xy * x0;
  y1 -= xy * x1;
  y2 -= xy * x2;
  let [ny0, ny1, ny2] = normalizeVector(y0, y1, y2);
  if (ny0 === 0 && ny1 === 0 && ny2 === 0) {
    const [a0, a1, a2] = fallbackOrthogonalAxis(x0, x1, x2);
    const dot = x0 * a0 + x1 * a1 + x2 * a2;
    [ny0, ny1, ny2] = normalizeVector(a0 - dot * x0, a1 - dot * x1, a2 - dot * x2);
  }
  const z0 = x1 * ny2 - x2 * ny1;
  const z1 = x2 * ny0 - x0 * ny2;
  const z2 = x0 * ny1 - x1 * ny0;
  d[0] = x0;
  d[1] = x1;
  d[2] = x2;
  d[4] = ny0;
  d[5] = ny1;
  d[6] = ny2;
  d[8] = z0;
  d[9] = z1;
  d[10] = z2;
}
function wantsRigidBones(animationData) {
  return animationData.rigidBones === true || animationData.referenceFrameMode === "first-frame";
}
function extractBonePose(mat, position, rotation, scale) {
  mat.getTranslation(position);
  mat.getScale(scale);
  rotation.setFromMat4(mat);
  rotation.normalize();
}
function extractRigidBonePose(mat, position, rotation, scale) {
  mat.getTranslation(position);
  orthonormalizeBasis(mat);
  rotation.setFromMat4(mat);
  rotation.normalize();
  scale.set(1, 1, 1);
}
function restPoseArraysForAnimation(animationData, skeletonLibrary) {
  if (animationData.numBones === skeletonLibrary.boneNames?.length && skeletonLibrary.stdMaleRestTranslations && skeletonLibrary.stdMaleRestRotations) {
    return {
      translations: skeletonLibrary.stdMaleRestTranslations,
      rotations: skeletonLibrary.stdMaleRestRotations,
      baseAnimation: animationData.referenceBaseAnimation?.numBones === animationData.numBones ? animationData.referenceBaseAnimation : void 0
    };
  }
  if (animationData.numBones === skeletonLibrary.boneNames441?.length && skeletonLibrary.restTranslations441 && skeletonLibrary.restRotations441) {
    return {
      translations: skeletonLibrary.restTranslations441,
      rotations: skeletonLibrary.restRotations441,
      baseAnimation: animationData.referenceBaseAnimation?.numBones === animationData.numBones ? animationData.referenceBaseAnimation : void 0
    };
  }
  return null;
}
function setReferenceTargetPose(referenceRest, boneIdx, position, rotation) {
  const basePose = referenceRest.baseAnimation?.skeletalStore?.keyframes.get(boneIdx);
  if (basePose?.frames.length) {
    const p = basePose.positions;
    const r = basePose.rotations;
    position.set(p[0], p[1], p[2]);
    rotation.set(r[0], r[1], r[2], r[3]);
    return;
  }
  const restTranslationOffset = boneIdx * 3;
  position.set(
    referenceRest.translations[restTranslationOffset],
    referenceRest.translations[restTranslationOffset + 1],
    referenceRest.translations[restTranslationOffset + 2]
  );
  const restRotationOffset = boneIdx * 4;
  rotation.set(
    referenceRest.rotations[restRotationOffset],
    referenceRest.rotations[restRotationOffset + 1],
    referenceRest.rotations[restRotationOffset + 2],
    referenceRest.rotations[restRotationOffset + 3]
  );
}
function extractorFor(animationData) {
  return wantsRigidBones(animationData) ? extractRigidBonePose : extractBonePose;
}
function boneReference(data, bone, referenceRest) {
  const reference = {
    position: new Vec3(),
    inverseRotation: new Quat(),
    targetPosition: new Vec3(),
    targetRotation: new Quat()
  };
  for (let i = 0; i < 16; i++) _mat.data[i] = data[bone * 16 + i];
  extractRigidBonePose(_mat, reference.position, reference.inverseRotation, _scale2);
  reference.inverseRotation.conjugate();
  setReferenceTargetPose(referenceRest, bone, reference.targetPosition, reference.targetRotation);
  return reference;
}
function convertSkeletalAnimation(animationData, skeletonLibrary) {
  if (animationData.skeletalConverted) return;
  if (animationData.numBones === 0 || animationData.numFrames === 0 || animationData.data.length === 0) {
    animationData.skeletalConverted = true;
    animationData.data = new Float32Array(0);
    return;
  }
  const store = animationData.skeletalStore ?? {
    keyframes: /* @__PURE__ */ new Map(),
    manualBones: /* @__PURE__ */ new Set(),
    source: "imported"
  };
  animationData.skeletalStore = store;
  store.keyframes.clear();
  const numBones = animationData.numBones;
  const frames = sourceFrames(animationData);
  const extract2 = extractorFor(animationData);
  const referenceRest = animationData.referenceFrameMode === "first-frame" && skeletonLibrary ? restPoseArraysForAnimation(animationData, skeletonLibrary) : null;
  for (let boneIdx = 0; boneIdx < numBones; boneIdx++) {
    const reference = referenceRest ? boneReference(animationData.data, boneIdx, referenceRest) : null;
    store.keyframes.set(boneIdx, decomposeBone(animationData.data, numBones, boneIdx, frames, extract2, reference));
  }
  animationData.skeletalConverted = true;
  animationData.data = new Float32Array(0);
}
function filterAnimationForArmature(animationData, targetBoneCount, skeletonLibrary) {
  const cacheMap = animationData.filteredForBones;
  const cached = cacheMap?.get(targetBoneCount);
  if (cached) return cached;
  let targetNames;
  if (targetBoneCount === skeletonLibrary?.boneNames?.length) {
    targetNames = skeletonLibrary.boneNames;
  } else if (targetBoneCount === skeletonLibrary?.boneNames441?.length) {
    targetNames = skeletonLibrary.boneNames441;
  }
  if (!targetNames) return animationData;
  let sourceNames;
  const fullNames = skeletonLibrary.skeleton1185Names;
  if (fullNames && animationData.numBones === fullNames.length) {
    sourceNames = fullNames;
  } else if (animationData.numBones === skeletonLibrary.boneNames441?.length) {
    sourceNames = skeletonLibrary.boneNames441;
  } else if (animationData.numBones === skeletonLibrary.boneNames?.length) {
    sourceNames = skeletonLibrary.boneNames;
  } else {
    const stripped = getStripped1185Names(skeletonLibrary);
    if (stripped && stripped.length === animationData.numBones) sourceNames = stripped;
  }
  if (!sourceNames) return animationData;
  const sourceByName = /* @__PURE__ */ new Map();
  sourceNames.forEach((n, i) => sourceByName.set(n, i));
  const mapIndices = new Int32Array(targetBoneCount);
  let identity = targetBoneCount === sourceNames.length;
  for (let i = 0; i < targetBoneCount; i++) {
    const s = sourceByName.get(targetNames[i]);
    mapIndices[i] = s === void 0 ? -1 : s;
    if (identity && mapIndices[i] !== i) identity = false;
  }
  if (identity) {
    const cache2 = cacheMap ?? /* @__PURE__ */ new Map();
    cache2.set(targetBoneCount, animationData);
    animationData.filteredForBones = cache2;
    return animationData;
  }
  const numFrames = animationData.numFrames;
  const filtered = new Animation(new Float32Array(0), numFrames, targetBoneCount);
  const keyframes = /* @__PURE__ */ new Map();
  if (animationData.translationMask) {
    const sourceMask = animationData.translationMask;
    const targetMask = new Uint8Array(targetBoneCount);
    for (let i = 0; i < targetBoneCount; i++) {
      const srcIdx = mapIndices[i];
      if (srcIdx >= 0) targetMask[i] = sourceMask[srcIdx];
    }
    filtered.translationMask = targetMask;
  }
  if (animationData.data.length === 0) {
    const sourceStore = animationData.skeletalStore;
    if (sourceStore?.keyframes) {
      for (let i = 0; i < targetBoneCount; i++) {
        const srcIdx = mapIndices[i];
        if (srcIdx < 0) continue;
        const entry = sourceStore.keyframes.get(srcIdx);
        if (entry?.frames.length) keyframes.set(i, entry);
      }
    }
  } else {
    const frames = sourceFrames(animationData);
    const extract2 = extractorFor(animationData);
    for (let i = 0; i < targetBoneCount; i++) {
      const srcIdx = mapIndices[i];
      if (srcIdx < 0) continue;
      keyframes.set(i, decomposeBone(animationData.data, animationData.numBones, srcIdx, frames, extract2));
    }
  }
  filtered.skeletalConverted = true;
  filtered.skeletalStore = { keyframes, manualBones: /* @__PURE__ */ new Set(), source: "imported" };
  const cache = cacheMap ?? /* @__PURE__ */ new Map();
  cache.set(targetBoneCount, filtered);
  animationData.filteredForBones = cache;
  return filtered;
}

// src/loader/animation/animation-glb.ts
var GLB_MAGIC = 1179937895;
var CHUNK_JSON = 1313821514;
var CHUNK_BIN = 5130562;
var COMPONENT_FLOAT = 5126;
var COMPONENT_SHORT = 5122;
var COMPONENTS_PER_TYPE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
var SHORT_SCALE = 32767;
function splitGlb(buffer) {
  if (buffer.byteLength < 20) throw new Error("Not a GLB: file is too short");
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error("Not a GLB: bad magic");
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`Unsupported GLB version ${version} (expected 2)`);
  let json = null;
  let binOffset = -1;
  let binLength = 0;
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (dataStart + chunkLength > buffer.byteLength) throw new Error("Corrupt GLB: chunk overruns file");
    if (chunkType === CHUNK_JSON) {
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, dataStart, chunkLength)));
    } else if (chunkType === CHUNK_BIN) {
      binOffset = dataStart;
      binLength = chunkLength;
    }
    offset = dataStart + chunkLength;
  }
  if (!json) throw new Error("Corrupt GLB: no JSON chunk");
  if (binOffset < 0) throw new Error("GLB has no BIN chunk - external buffers are not supported");
  return { json, binOffset, binLength };
}
function readFloatAccessor(json, buffer, binOffset, index, expectedType) {
  const accessor = json.accessors?.[index];
  if (!accessor) throw new Error(`GLB accessor ${index} is missing`);
  if (accessor.type !== expectedType) {
    throw new Error(`GLB accessor ${index} must be ${expectedType} (got ${accessor.type})`);
  }
  if (accessor.bufferView === void 0) {
    throw new Error(`GLB accessor ${index} has no bufferView - sparse accessors are not supported`);
  }
  const bufferView = json.bufferViews?.[accessor.bufferView];
  if (!bufferView) throw new Error(`GLB bufferView ${accessor.bufferView} is missing`);
  if (bufferView.byteStride !== void 0 && bufferView.byteStride !== 0) {
    throw new Error("Interleaved (byteStride) animation accessors are not supported");
  }
  const components = COMPONENTS_PER_TYPE[expectedType];
  const count = accessor.count ?? 0;
  const length = count * components;
  const start = binOffset + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  if (accessor.componentType === COMPONENT_SHORT) {
    if (!accessor.normalized) {
      throw new Error(`GLB accessor ${index} is SHORT but not normalized - refusing to guess a scale`);
    }
    if (start + length * 2 > buffer.byteLength) {
      throw new Error(`GLB accessor ${index} overruns the BIN chunk`);
    }
    const raw = (start & 1) === 0 ? new Int16Array(buffer, start, length) : new Int16Array(buffer.slice(start, start + length * 2));
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) out[i] = Math.max(raw[i] / SHORT_SCALE, -1);
    return out;
  }
  if (accessor.componentType !== COMPONENT_FLOAT) {
    throw new Error(
      `GLB accessor ${index} must be FLOAT or normalized SHORT (got componentType ${accessor.componentType})`
    );
  }
  if (start + length * 4 > buffer.byteLength) {
    throw new Error(`GLB accessor ${index} overruns the BIN chunk`);
  }
  if ((start & 3) === 0) return new Float32Array(buffer, start, length);
  return new Float32Array(buffer.slice(start, start + length * 4));
}
var KNOWN_RIGS = [BONE_NAMES, BONE_NAMES_441, SKELETON_1185_NAMES];
function canonicalBoneOrder(jointNames) {
  const indexByName = /* @__PURE__ */ new Map();
  for (let i = 0; i < jointNames.length; i++) indexByName.set(jointNames[i], i);
  if (indexByName.size !== jointNames.length) return null;
  for (const table of KNOWN_RIGS) {
    if (table.length !== jointNames.length) continue;
    const order = [];
    for (const name of table) {
      const i = indexByName.get(name);
      if (i === void 0) break;
      order.push(i);
    }
    if (order.length === table.length) return order;
  }
  return null;
}
function samplerLayout(interpolation, label) {
  switch (interpolation ?? "LINEAR") {
    case "LINEAR":
      return { stride: 1, offset: 0, step: false };
    case "STEP":
      return { stride: 1, offset: 0, step: true };
    case "CUBICSPLINE":
      return { stride: 3, offset: 1, step: false };
    default:
      throw new Error(`${label} uses unsupported interpolation "${interpolation}"`);
  }
}
function keyValue(ch, k, c) {
  return ch.values[(k * ch.stride + ch.offset) * ch.comps + c];
}
var CONSTANT_TRANSLATION_EPS = 1e-5;
var CONSTANT_SCALE_EPS = 1e-4;
function isConstantChannel(ch, eps) {
  for (let c = 0; c < ch.comps; c++) {
    const first = keyValue(ch, 0, c);
    for (let k = 1; k < ch.keys; k++) {
      if (Math.abs(keyValue(ch, k, c) - first) > eps) return false;
    }
  }
  if (ch.stride === 3) {
    for (let k = 0; k < ch.keys; k++) {
      for (let c = 0; c < ch.comps; c++) {
        if (Math.abs(ch.values[k * 3 * ch.comps + c]) > eps) return false;
        if (Math.abs(ch.values[(k * 3 + 2) * ch.comps + c]) > eps) return false;
      }
    }
  }
  return true;
}
function evalChannel(ch, t, out) {
  const n = ch.keys;
  if (n === 1 || t <= ch.times[0]) {
    for (let c = 0; c < ch.comps; c++) out[c] = keyValue(ch, 0, c);
    return;
  }
  if (t >= ch.times[n - 1]) {
    for (let c = 0; c < ch.comps; c++) out[c] = keyValue(ch, n - 1, c);
    return;
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = lo + hi >> 1;
    if (ch.times[mid] <= t) lo = mid;
    else hi = mid;
  }
  const t0 = ch.times[lo];
  const t1 = ch.times[lo + 1];
  const dt = t1 - t0;
  const u = dt > 0 ? (t - t0) / dt : 0;
  if (ch.stride === 3) {
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    for (let c = 0; c < ch.comps; c++) {
      const p0 = ch.values[(lo * 3 + 1) * ch.comps + c];
      const m0 = ch.values[(lo * 3 + 2) * ch.comps + c] * dt;
      const p1 = ch.values[((lo + 1) * 3 + 1) * ch.comps + c];
      const m1 = ch.values[(lo + 1) * 3 * ch.comps + c] * dt;
      out[c] = h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
    }
    return;
  }
  if (ch.step) {
    for (let c = 0; c < ch.comps; c++) out[c] = keyValue(ch, lo, c);
    return;
  }
  let sign = 1;
  if (ch.comps === 4) {
    let dot = 0;
    for (let c = 0; c < 4; c++) dot += keyValue(ch, lo, c) * keyValue(ch, lo + 1, c);
    if (dot < 0) sign = -1;
  }
  for (let c = 0; c < ch.comps; c++) {
    const a = keyValue(ch, lo, c);
    const b = keyValue(ch, lo + 1, c) * sign;
    out[c] = a + (b - a) * u;
  }
}
function decodeChannel(json, buffer, binOffset, sampler, type, label, mainInput, numFrames) {
  const { stride, offset, step } = samplerLayout(sampler.interpolation, label);
  const comps = COMPONENTS_PER_TYPE[type];
  const values = readFloatAccessor(json, buffer, binOffset, sampler.output, type);
  const times = readFloatAccessor(json, buffer, binOffset, sampler.input, "SCALAR");
  const keys = values.length / comps / stride;
  if (!Number.isInteger(keys) || keys !== times.length) {
    throw new Error(
      `${label} has ${values.length / comps} output elements for ${times.length} timestamps (interpolation ${sampler.interpolation ?? "LINEAR"})`
    );
  }
  if (keys === 0) throw new Error(`${label} has no keyframes`);
  const aligned = sampler.input === mainInput && keys === numFrames;
  return { values, times, keys, stride, offset, comps, step, aligned };
}
function parseArmatureGlbAnimation(buffer, animationName) {
  const { json, binOffset } = splitGlb(buffer);
  const declaredVersion = json.asset?.version;
  if (declaredVersion !== void 0 && !declaredVersion.startsWith("2")) {
    throw new Error(`Unsupported glTF asset version "${declaredVersion}"`);
  }
  const nodes = json.nodes ?? [];
  if (nodes.length === 0) throw new Error("Armature GLB has no nodes");
  const skin = json.skins?.[0];
  let jointNodes = skin?.joints;
  if (jointNodes === void 0) {
    jointNodes = Array.from({ length: nodes.length }, (_, i) => i);
  }
  if (jointNodes.length === 0) throw new Error("Armature GLB skin has no joints");
  for (const node of jointNodes) {
    if (node < 0 || node >= nodes.length) throw new Error(`Skin references node ${node}, out of range`);
  }
  const jointNames = jointNodes.map((node, i) => nodes[node].name ?? `#${i}`);
  const order = canonicalBoneOrder(jointNames);
  const boneToNode = order ? order.map((jointIdx) => jointNodes[jointIdx]) : jointNodes.slice();
  const numBones = boneToNode.length;
  const boneNames = boneToNode.map((node, i) => nodes[node].name ?? `#${i}`);
  const nodeToBone = /* @__PURE__ */ new Map();
  boneToNode.forEach((node, bone) => nodeToBone.set(node, bone));
  const animations = json.animations ?? [];
  if (animations.length === 0) throw new Error("Armature GLB has no animations");
  const animation = animationName === void 0 ? animations[0] : animations.find((a) => a.name === animationName);
  if (!animation) {
    const available = animations.map((a) => a.name ?? "<unnamed>").join(", ");
    throw new Error(`Animation "${animationName}" not found in GLB (have: ${available})`);
  }
  const translationOf = new Int32Array(numBones).fill(-1);
  const rotationOf = new Int32Array(numBones).fill(-1);
  const scaleOf = new Int32Array(numBones).fill(-1);
  for (const channel of animation.channels) {
    const node = channel.target.node;
    if (node === void 0) continue;
    const bone = nodeToBone.get(node);
    if (bone === void 0) continue;
    const sampler = animation.samplers[channel.sampler];
    if (!sampler) throw new Error(`Animation channel references missing sampler ${channel.sampler}`);
    const slot = channel.target.path === "translation" ? translationOf : channel.target.path === "rotation" ? rotationOf : channel.target.path === "scale" ? scaleOf : null;
    if (slot === null) continue;
    if (slot[bone] >= 0) {
      throw new Error(`Bone ${bone} ("${boneNames[bone]}") has two ${channel.target.path} channels`);
    }
    slot[bone] = channel.sampler;
  }
  const translationMask = new Uint8Array(numBones);
  let restBones = 0;
  for (let bone = 0; bone < numBones; bone++) {
    if (rotationOf[bone] < 0) {
      throw new Error(`Bone ${bone} ("${boneNames[bone]}") is missing a rotation channel`);
    }
  }
  let timeAccessor = -1;
  let numFrames = 0;
  for (const sampler of animation.samplers) {
    const count = json.accessors?.[sampler.input]?.count ?? 0;
    if (count > numFrames) {
      numFrames = count;
      timeAccessor = sampler.input;
    }
  }
  if (timeAccessor < 0 || numFrames === 0) throw new Error("Animation has no keyframes");
  const times = readFloatAccessor(json, buffer, binOffset, timeAccessor, "SCALAR");
  const span = numFrames > 1 ? times[numFrames - 1] - times[0] : 0;
  const frameRate = span > 0 ? (numFrames - 1) / span : 30;
  if (numFrames > 2 && span > 0) {
    const step = span / (numFrames - 1);
    let worst = 0;
    for (let i = 0; i < numFrames; i++) {
      worst = Math.max(worst, Math.abs(times[i] - (times[0] + i * step)));
    }
    if (worst > step * 0.5) {
      throw new Error(
        `Animation timestamps are not on a uniform grid (off by up to ${worst.toFixed(4)}s against a ${step.toFixed(4)}s step); resampling is not supported`
      );
    }
  }
  const frames = new Float32Array(numFrames);
  for (let frame = 0; frame < numFrames; frame++) frames[frame] = frame;
  const keyframes = /* @__PURE__ */ new Map();
  const scratch = new Float32Array(4);
  for (let bone = 0; bone < numBones; bone++) {
    const name = boneNames[bone];
    const rot = decodeChannel(
      json,
      buffer,
      binOffset,
      animation.samplers[rotationOf[bone]],
      "VEC4",
      `Bone ${bone} ("${name}") rotation`,
      timeAccessor,
      numFrames
    );
    const trans = translationOf[bone] >= 0 ? decodeChannel(
      json,
      buffer,
      binOffset,
      animation.samplers[translationOf[bone]],
      "VEC3",
      `Bone ${bone} ("${name}") translation`,
      timeAccessor,
      numFrames
    ) : null;
    let scaleCh = scaleOf[bone] >= 0 ? decodeChannel(
      json,
      buffer,
      binOffset,
      animation.samplers[scaleOf[bone]],
      "VEC3",
      `Bone ${bone} ("${name}") scale`,
      timeAccessor,
      numFrames
    ) : null;
    if (trans !== null && !isConstantChannel(trans, CONSTANT_TRANSLATION_EPS)) {
      translationMask[bone] = 1;
    } else {
      restBones++;
    }
    if (scaleCh !== null && isConstantChannel(scaleCh, CONSTANT_SCALE_EPS)) scaleCh = null;
    const rest = nodes[boneToNode[bone]].translation;
    const restX = rest?.[0] ?? 0;
    const restY = rest?.[1] ?? 0;
    const restZ = rest?.[2] ?? 0;
    const positions = new Float32Array(numFrames * 3);
    const rotations = new Float32Array(numFrames * 4);
    const scales = new Float32Array(numFrames * 3).fill(1);
    for (let frame = 0; frame < numFrames; frame++) {
      const t = times[frame];
      const o3 = frame * 3;
      if (!trans) {
        positions[o3] = restX;
        positions[o3 + 1] = restY;
        positions[o3 + 2] = restZ;
      } else if (trans.aligned) {
        const i = (frame * trans.stride + trans.offset) * trans.comps;
        positions[o3] = trans.values[i];
        positions[o3 + 1] = trans.values[i + 1];
        positions[o3 + 2] = trans.values[i + 2];
      } else {
        evalChannel(trans, t, scratch);
        positions[o3] = scratch[0];
        positions[o3 + 1] = scratch[1];
        positions[o3 + 2] = scratch[2];
      }
      if (scaleCh?.aligned) {
        const i = (frame * scaleCh.stride + scaleCh.offset) * scaleCh.comps;
        scales[o3] = scaleCh.values[i];
        scales[o3 + 1] = scaleCh.values[i + 1];
        scales[o3 + 2] = scaleCh.values[i + 2];
      } else if (scaleCh) {
        evalChannel(scaleCh, t, scratch);
        scales[o3] = scratch[0];
        scales[o3 + 1] = scratch[1];
        scales[o3 + 2] = scratch[2];
      }
      let x, y, z, w;
      if (rot.aligned) {
        const j = (frame * rot.stride + rot.offset) * rot.comps;
        x = rot.values[j];
        y = rot.values[j + 1];
        z = rot.values[j + 2];
        w = rot.values[j + 3];
      } else {
        evalChannel(rot, t, scratch);
        x = scratch[0];
        y = scratch[1];
        z = scratch[2];
        w = scratch[3];
      }
      const len = Math.sqrt(x * x + y * y + z * z + w * w);
      const o4 = frame * 4;
      if (len === 0) {
        rotations[o4 + 3] = 1;
      } else {
        rotations[o4] = x / len;
        rotations[o4 + 1] = y / len;
        rotations[o4 + 2] = z / len;
        rotations[o4 + 3] = w / len;
      }
    }
    keyframes.set(bone, { frames, positions, rotations, scales });
  }
  return {
    keyframes,
    numFrames,
    numBones,
    boneNames,
    // Every bone genuinely translates: say nothing, which is what `.anim` means
    // and what every consumer already treats as "drive them all".
    translationMask: restBones === 0 ? void 0 : translationMask,
    frameRate,
    animationName: animation.name ?? "<unnamed>"
  };
}

// src/loader/shared/asset-fetch.ts
var pageFetch = null;
var transport = (url, init) => (pageFetch ?? globalThis.fetch)(url, init);
function setAssetFetch(fetcher) {
  transport = fetcher;
}
function setPageFetch(fetcher) {
  pageFetch = fetcher;
}
function fetchAsset(url, init) {
  return transport(url, init);
}

// src/loader/shared/bin-cache.ts
var CACHE_NAME = "viggle-asset-cache";
var _hostFetch = null;
var MAX_TTL_MS = 60 * 60 * 1e3;
var EXPIRES_HEADER = "X-Viggle-Cache-Expires";
var NO_STORE_EXTENSIONS = /* @__PURE__ */ new Set([]);
var PATH_NORMALIZED_EXTENSIONS = /* @__PURE__ */ new Set([
  ".anim",
  ".bin",
  ".glb",
  ".gltf",
  ".jpg",
  ".jpeg",
  ".mp3",
  ".ogg",
  ".opus",
  ".ply",
  ".png",
  ".spz",
  // VIGGCHAR v1 character bundles. Without this a signed `.vsplat` URL is
  // keyed on its rotating token, so the Cache API never hits AND (see the
  // store gate below) the bytes are never persisted at all - every reload
  // re-downloads a multi-MB character.
  ".vsplat",
  ".webp"
]);
var cachePromise = null;
var cacheIndex = null;
var buildingIndex = null;
function indexKey(key) {
  try {
    return new URL(key, globalThis.location?.href).href;
  } catch {
    return key;
  }
}
function noteStored(key, expiry) {
  cacheIndex?.set(indexKey(key), expiry);
  buildingIndex?.set(indexKey(key), expiry);
}
function noteDeleted(key) {
  cacheIndex?.delete(indexKey(key));
  buildingIndex?.delete(indexKey(key));
}
function knownUncached(key) {
  if (!cacheIndex) return false;
  const expiry = cacheIndex.get(indexKey(key));
  return !expiry || Date.now() >= expiry;
}
function getCache() {
  if (!cachePromise) {
    cachePromise = typeof caches !== "undefined" ? caches.open(CACHE_NAME).catch(() => null) : Promise.resolve(null);
  }
  return cachePromise;
}
function getPathname(url) {
  return (() => {
    try {
      return new URL(url, globalThis.location?.href).pathname;
    } catch {
      return url.split(/[?#]/, 1)[0] ?? url;
    }
  })().toLowerCase();
}
function hasExtension(url, extensions) {
  const pathname = getPathname(url);
  for (const ext of extensions) {
    if (pathname.endsWith(ext)) return true;
  }
  return false;
}
function isNoStoreAsset(url) {
  return hasExtension(url, NO_STORE_EXTENSIONS);
}
function hasSignedQueryParams(url) {
  const q = url.indexOf("?");
  if (q === -1) return false;
  const query = url.slice(q + 1).toLowerCase();
  return query.includes("verify=") || query.includes("x-amz-") || query.includes("keyname=") && query.includes("signature=");
}
function cacheKeyFor(url) {
  const pathname = getPathname(url);
  const isSignedUrl = hasSignedQueryParams(url);
  const normalize2 = isSignedUrl && hasExtension(pathname, PATH_NORMALIZED_EXTENSIONS);
  if (normalize2 && typeof globalThis.location !== "undefined") {
    return new URL(`/__viggle_asset_cache__${pathname}`, globalThis.location.href).href;
  }
  return url;
}
function stripCacheControlHeaders(init) {
  const headers = new Headers(init?.headers);
  headers.delete("If-None-Match");
  headers.delete("If-Modified-Since");
  headers.set("Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  return headers;
}
function computeExpiryMs(res) {
  const cc = res.headers.get("cache-control") ?? "";
  const lower = cc.toLowerCase();
  if (lower.includes("no-store")) return 0;
  const maxAgeMatch = /(?:^|,)\s*max-age\s*=\s*(\d+)/i.exec(cc);
  if (maxAgeMatch) {
    const ageMs = Number(maxAgeMatch[1]) * 1e3;
    if (ageMs > 0) return Date.now() + Math.min(ageMs, MAX_TTL_MS);
  }
  const expires = res.headers.get("expires");
  if (expires) {
    const t = Date.parse(expires);
    if (Number.isFinite(t)) {
      const ttl = t - Date.now();
      if (ttl <= 0) return 0;
      return Date.now() + Math.min(ttl, MAX_TTL_MS);
    }
  }
  return Date.now() + MAX_TTL_MS;
}
async function stampWithExpiry(res, expiry) {
  const headers = new Headers(res.headers);
  headers.set(EXPIRES_HEADER, String(expiry));
  const body = await res.arrayBuffer();
  return () => new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}
var inflight = /* @__PURE__ */ new Map();
function shareDownload(cacheKey, started) {
  const buffering = started.then(async (res) => {
    const expiry = res.ok ? computeExpiryMs(res) : 0;
    if (expiry <= 0) throw new Error("[bin-cache] response is not storable");
    return { reissue: await stampWithExpiry(res.clone(), expiry), expiry };
  });
  inflight.set(cacheKey, buffering);
  buffering.catch(() => forgetShared(cacheKey, buffering));
  return started;
}
var looking = /* @__PURE__ */ new Map();
function forgetShared(cacheKey, entry) {
  if (inflight.get(cacheKey) === entry) inflight.delete(cacheKey);
}
function storeShared(cache, cacheKey) {
  const entry = inflight.get(cacheKey);
  if (!entry) return;
  if (!cache) {
    forgetShared(cacheKey, entry);
    return;
  }
  entry.then(({ reissue, expiry }) => cache.put(cacheKey, reissue()).then(() => noteStored(cacheKey, expiry))).catch(() => {
  }).finally(() => forgetShared(cacheKey, entry));
}
function expiryOf(cached) {
  return Number(cached.headers.get(EXPIRES_HEADER) ?? 0);
}
function isExpired(cached) {
  const stamp = expiryOf(cached);
  if (!stamp) return true;
  return Date.now() >= stamp;
}
async function engineCachedFetch(url, init) {
  if (isNoStoreAsset(url)) {
    return fetchAsset(url, {
      ...init,
      cache: "no-store",
      headers: stripCacheControlHeaders(init)
    });
  }
  if (!hasExtension(url, PATH_NORMALIZED_EXTENSIONS)) {
    return fetchAsset(url, init);
  }
  const cacheKey = cacheKeyFor(url);
  const joined = inflight.get(cacheKey);
  if (joined) {
    try {
      return (await joined).reissue();
    } catch {
    }
  }
  const early = knownUncached(cacheKey) ? shareDownload(cacheKey, fetchAsset(url, init)) : null;
  const cache = await getCache();
  if (!cache) {
    if (early) storeShared(null, cacheKey);
    return early ?? fetchAsset(url, init);
  }
  let cached;
  let release = () => {
  };
  if (!early) {
    const lookup = looking.get(cacheKey);
    if (lookup) {
      await lookup;
      return cachedFetch(url, init);
    }
    let done;
    const settled = new Promise((resolve) => {
      done = resolve;
    });
    looking.set(cacheKey, settled);
    release = () => {
      if (looking.get(cacheKey) === settled) looking.delete(cacheKey);
      done();
    };
    try {
      cached = await cache.match(cacheKey);
    } catch (err) {
      release();
      throw err;
    }
  }
  if (cached && !isExpired(cached)) {
    release();
    return cached;
  }
  let res;
  try {
    const download = early ?? shareDownload(cacheKey, fetchAsset(url, init));
    release();
    res = await download;
  } catch (err) {
    const stale = cached ?? await cache.match(cacheKey);
    if (stale) return stale;
    throw err;
  }
  if (res.ok) {
    if (computeExpiryMs(res) > 0) {
      storeShared(cache, cacheKey);
    } else if (cached) {
      cache.delete(cacheKey).catch(() => {
      });
      noteDeleted(cacheKey);
    }
  }
  return res;
}
var indexing = null;
function indexAssetCache() {
  if (!indexing) {
    indexing = (async () => {
      const cache = await getCache();
      if (!cache) return 0;
      const index = /* @__PURE__ */ new Map();
      buildingIndex = index;
      let removed = 0;
      try {
        await Promise.all((await cache.keys()).map(async (req) => {
          const res = await cache.match(req);
          if (!res) return;
          if (isExpired(res)) {
            if (await cache.delete(req)) removed++;
          } else if (!index.has(req.url)) {
            index.set(req.url, expiryOf(res));
          }
        }));
        cacheIndex = index;
      } finally {
        buildingIndex = null;
      }
      return removed;
    })().catch(() => 0);
  }
  return indexing;
}
function cachedFetch(url, init) {
  return _hostFetch && !init ? _hostFetch(url) : engineCachedFetch(url, init);
}
function setBinFetch(fetchImpl) {
  _hostFetch = fetchImpl;
}
function installFetchInterceptor() {
  installFetchHook();
  installXHRHook();
}
function uninstallFetchInterceptor() {
  _uninstallFetch?.();
  _uninstallFetch = null;
  _uninstallXHR?.();
  _uninstallXHR = null;
}
var _uninstallFetch = null;
var _uninstallXHR = null;
function requestInitOf(request, init) {
  return {
    headers: request.headers,
    credentials: request.credentials,
    cache: request.cache,
    redirect: request.redirect,
    referrer: request.referrer,
    referrerPolicy: request.referrerPolicy,
    integrity: request.integrity,
    signal: request.signal,
    ...init
  };
}
function abortable(start, signal) {
  if (!signal) return start();
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
  const response = start();
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    response.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}
function installFetchHook() {
  const current = globalThis.fetch;
  if (!current || current.__viggleCached) return;
  const realFetch = current.bind(globalThis);
  setPageFetch(realFetch);
  let active = true;
  const intercepted = ((input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (active && method === "GET" && hasExtension(url, PATH_NORMALIZED_EXTENSIONS) && !isNoStoreAsset(url)) {
      const options = input instanceof Request ? requestInitOf(input, init) : init;
      return abortable(() => engineCachedFetch(url, options), options?.signal);
    }
    return realFetch(input, init);
  });
  intercepted.__viggleCached = true;
  globalThis.fetch = intercepted;
  _uninstallFetch = () => {
    active = false;
    if (globalThis.fetch === intercepted) globalThis.fetch = current;
    setPageFetch(null);
  };
}
function installXHRHook() {
  const XHR = globalThis.XMLHttpRequest;
  if (!XHR || XHR.__viggleCached) return;
  let active = true;
  const SHADOWED = ["readyState", "status", "statusText", "response", "responseText"];
  const shadow = (xhr, prop, value) => Object.defineProperty(xhr, prop, { get: () => value, configurable: true });
  const unshadow = (xhr) => {
    for (const prop of SHADOWED) delete xhr[prop];
  };
  const proto = XHR.prototype;
  const origOpen = proto.open;
  const origSend = proto.send;
  const origSetRequestHeader = proto.setRequestHeader;
  const origAbort = proto.abort;
  const open = function(method, url, ...rest) {
    unshadow(this);
    this.__viggleUrl = typeof url === "string" ? url : url.toString();
    this.__viggleMethod = method;
    this.__viggleHeaders = [];
    this.__viggleAborted = false;
    this.__vigglePending = false;
    return origOpen.apply(this, [method, url, ...rest]);
  };
  proto.open = open;
  const setRequestHeader = function(name, value) {
    this.__viggleHeaders?.push([name, value]);
    return origSetRequestHeader.call(this, name, value);
  };
  proto.setRequestHeader = setRequestHeader;
  const abort = function() {
    this.__viggleAborted = true;
    if (!this.__vigglePending) return origAbort.call(this);
    this.__vigglePending = false;
    origAbort.call(this);
    shadow(this, "readyState", 4);
    shadow(this, "status", 0);
    shadow(this, "statusText", "");
    shadow(this, "response", this.responseType === "" || this.responseType === "text" ? "" : null);
    this.dispatchEvent(new Event("readystatechange"));
    this.dispatchEvent(new ProgressEvent("abort"));
    this.dispatchEvent(new ProgressEvent("loadend"));
    shadow(this, "readyState", 0);
  };
  proto.abort = abort;
  const send = function(body) {
    const url = this.__viggleUrl ?? "";
    const method = (this.__viggleMethod ?? "GET").toUpperCase();
    if (!active || method !== "GET" || !hasExtension(url, PATH_NORMALIZED_EXTENSIONS) || isNoStoreAsset(url)) {
      return origSend.call(this, body);
    }
    const xhr = this;
    const responseType = xhr.responseType;
    xhr.__vigglePending = true;
    xhr.dispatchEvent(new ProgressEvent("loadstart"));
    engineCachedFetch(url, {
      headers: xhr.__viggleHeaders,
      credentials: xhr.withCredentials ? "include" : "same-origin"
    }).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    }).then((buf) => {
      if (xhr.__viggleAborted) return;
      xhr.__vigglePending = false;
      const def = (prop, value) => shadow(xhr, prop, value);
      def("readyState", 4);
      def("status", 200);
      def("statusText", "OK");
      def(
        "response",
        responseType === "blob" ? new Blob([buf]) : responseType === "text" || responseType === "" ? new TextDecoder().decode(buf) : responseType === "json" ? JSON.parse(new TextDecoder().decode(buf)) : buf
      );
      if (responseType === "text" || responseType === "") def("responseText", new TextDecoder().decode(buf));
      const size = buf.byteLength;
      xhr.dispatchEvent(new Event("readystatechange"));
      xhr.dispatchEvent(new ProgressEvent("load", { loaded: size, total: size, lengthComputable: true }));
      xhr.dispatchEvent(new ProgressEvent("loadend", { loaded: size, total: size, lengthComputable: true }));
    }).catch(() => {
      if (xhr.__viggleAborted) return;
      xhr.__vigglePending = false;
      origSend.call(xhr, body);
    });
  };
  proto.send = send;
  XHR.__viggleCached = true;
  _uninstallXHR = () => {
    active = false;
    if (proto.open === open) proto.open = origOpen;
    if (proto.send === send) proto.send = origSend;
    if (proto.setRequestHeader === setRequestHeader) proto.setRequestHeader = origSetRequestHeader;
    if (proto.abort === abort) proto.abort = origAbort;
    XHR.__viggleCached = false;
  };
}
async function isCached(url) {
  if (isNoStoreAsset(url) || !hasExtension(url, PATH_NORMALIZED_EXTENSIONS)) return false;
  const cache = await getCache();
  if (!cache) return false;
  const cached = await cache.match(cacheKeyFor(url));
  return cached !== void 0 && !isExpired(cached);
}
var evictExpired = indexAssetCache;

// src/animation.ts
function hasConversionOptions(options) {
  return !!(options.referenceFrameMode || options.referenceBaseAnimation || options.rigidBones);
}
function float16ToFloat32(u16) {
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) {
    const h = u16[i];
    const sign = h >>> 15 & 1;
    const exp = h >>> 10 & 31;
    const mant = h & 1023;
    let val;
    if (exp === 0) {
      val = mant === 0 ? 0 : 5960464477539063e-23 * mant;
    } else if (exp === 31) {
      val = mant === 0 ? Infinity : NaN;
    } else {
      val = Math.pow(2, exp - 15) * (1 + mant / 1024);
    }
    out[i] = sign ? -val : val;
  }
  return out;
}
function clearAnimRootRotation(data, numFrames, numBones) {
  if (numBones === 0 || data.length < numFrames * numBones * 16) return;
  for (let f = 0; f < numFrames; f++) {
    const o = f * numBones * 16;
    data[o] = 1;
    data[o + 1] = 0;
    data[o + 2] = 0;
    data[o + 4] = 0;
    data[o + 5] = 1;
    data[o + 6] = 0;
    data[o + 8] = 0;
    data[o + 9] = 0;
    data[o + 10] = 1;
  }
}
var MATRIX_TRANSLATION = 12;
function deriveTranslationMask(data, numFrames, numBones, keyframeFrames) {
  const frames = keyframeFrames?.length ? keyframeFrames.filter((f) => f >= 0 && f < numFrames) : Array.from({ length: numFrames }, (_, i) => i);
  if (numBones === 0 || frames.length === 0) return void 0;
  if (data.length === 0) return void 0;
  const mask = new Uint8Array(numBones);
  let restBones = 0;
  for (let bone = 0; bone < numBones; bone++) {
    const first = (frames[0] * numBones + bone) * 16 + MATRIX_TRANSLATION;
    const x = data[first];
    const y = data[first + 1];
    const z = data[first + 2];
    let varies = false;
    for (let i = 1; i < frames.length; i++) {
      const o = (frames[i] * numBones + bone) * 16 + MATRIX_TRANSLATION;
      if (Math.abs(data[o] - x) > CONSTANT_TRANSLATION_EPS || Math.abs(data[o + 1] - y) > CONSTANT_TRANSLATION_EPS || Math.abs(data[o + 2] - z) > CONSTANT_TRANSLATION_EPS) {
        varies = true;
        break;
      }
    }
    if (varies) mask[bone] = 1;
    else restBones++;
  }
  return restBones === 0 ? void 0 : mask;
}
var Animation = class _Animation {
  /** Column-major bone matrices (translation at `[12..14]`, the layout
   *  `THREE.Matrix4.elements` uses), length `numFrames * numBones * 16`.
   *  Empty for a GLB clip and once registered. */
  data;
  /** Number of animation frames. */
  numFrames;
  /** Number of bones per frame. */
  numBones;
  /** Optional sparse keyframe indices. If present, frames between keyframes are interpolated. */
  keyframeFrames;
  /**
   * Per bone: `1` if this clip drives the bone's translation, `0` if the bone
   * must keep the armature's own rest translation.
   *
   * A constant translation track is not motion - it is the source rig's bone
   * length. Applied to a character whose skeleton differs, it silently replaces
   * that character's bone lengths mid-clip while the bind pose keeps the
   * originals, which compresses the skin. Both readers are built with that in
   * mind and set a `0` for every bone whose translation holds still, judged from
   * the decoded data: {@link Animation.fromGlb} per channel, {@link Animation.parse}
   * across the per-frame matrices. `undefined` means every bone genuinely
   * translates, and every bone drives its own translation.
   *
   * Set once, at parse time, and never mutated afterwards. Playback caches
   * keyframes per `Animation` object, so a mask that could change would go stale
   * inside them. `filterAnimationForArmature` remaps rather than edits, onto a
   * new `Animation` that is its own cache key.
   *
   * Consumed by `buildArmatureKeyframes`, which zeroes the position delta for
   * masked bones so `fromRestRelative` yields `pose.position = restPosition`.
   */
  translationMask;
  /**
   * Frame-aligned events fired as `animTime` advances. Set by
   * {@link Animation.parse} from the `.anim` header's optional `events` array,
   * or assigned directly by game code before {@link Animation.register}.
   */
  events;
  /**
   * Treat frame 0 as an import reference pose and apply only each bone's
   * motion delta from it on top of the target rig's rest pose. Set from the
   * `.anim` header's `referenceFrameMode`, or by {@link Animation.load}'s
   * options; must be set before {@link Animation#register}.
   */
  referenceFrameMode;
  /** The target neutral pose used when `referenceFrameMode` is set (its frame 0 per bone). */
  referenceBaseAnimation;
  /** Strip shear/scale from bone matrices on conversion (see {@link AnimationLoadOptions}). */
  rigidBones;
  /** The clip's own name, where its file gave one. Not the name it is registered under. */
  name = "";
  /** Frames per second the clip was authored at. `30` unless the file says otherwise. */
  frameRate = 30;
  /** The name of the most recent {@link Animation.register}, if any. */
  registeredName;
  _registeredIn = null;
  /** Length in seconds at the authored frame rate. */
  get duration() {
    return this.frameRate > 0 ? this.numFrames / this.frameRate : 0;
  }
  /** @internal Set by convertSkeletalAnimation on first registration. */
  skeletalConverted = false;
  /** @internal Per-bone keyframe cache produced by convertSkeletalAnimation. */
  skeletalStore;
  /** @internal Per-target-bone-count cache of `filterAnimationForArmature` outputs. */
  filteredForBones;
  constructor(data, numFrames, numBones, keyframeFrames) {
    this.data = data;
    this.numFrames = numFrames;
    this.numBones = numBones;
    this.keyframeFrames = keyframeFrames;
    this.translationMask = deriveTranslationMask(data, numFrames, numBones, keyframeFrames);
  }
  /**
   * Parse an in-memory `.anim` buffer.
   *
   * Accepts both v2 (float32) and v3 (float16) data encodings. Use this when
   * fetching through a custom pipeline; pair with {@link Animation#register}
   * to make the result playable. Otherwise prefer {@link Animation.load}, the
   * fetching wrapper around this one. For a MetaHuman GLB, the current
   * container, the pair is {@link Animation.fromGlb} / {@link Animation.loadGlb}.
   *
   * Also derives {@link Animation#translationMask} from the decoded matrices, so
   * bones whose translation never moves keep the *target* character's bone
   * lengths instead of the source rig's.
   *
   * @throws If the header is missing, malformed, or not of type `skeletal_animation`.
   */
  static parse(buffer) {
    const view = new DataView(buffer);
    const headerLength = view.getUint32(0, true);
    if (headerLength > 1e4 || headerLength > buffer.byteLength - 4) {
      throw new Error(`Invalid animation file: header length ${headerLength} out of range`);
    }
    const headerBytes = new Uint8Array(buffer, 4, headerLength);
    const headerJson = new TextDecoder().decode(headerBytes);
    let header;
    try {
      header = JSON.parse(headerJson);
    } catch {
      throw new Error("Invalid animation file: header is not valid JSON");
    }
    if (header.type !== "skeletal_animation") {
      throw new Error(`Invalid animation type: '${header.type}'`);
    }
    const dataOffset = 4 + headerLength;
    const dataLength = buffer.byteLength - dataOffset;
    if (dataLength <= 0) throw new Error("Animation file has no data");
    const dataBytes = new Uint8Array(buffer, dataOffset, dataLength);
    const alignedBuffer = new ArrayBuffer(dataLength);
    new Uint8Array(alignedBuffer).set(dataBytes);
    let animData;
    if (header.dataType === "float16") {
      animData = float16ToFloat32(new Uint16Array(alignedBuffer));
    } else {
      animData = new Float32Array(alignedBuffer);
    }
    clearAnimRootRotation(animData, header.numFrames, header.numBones);
    const anim = new _Animation(animData, header.numFrames, header.numBones, header.keyframeFrames);
    if (header.referenceFrameMode === "first-frame") anim.referenceFrameMode = "first-frame";
    if (Array.isArray(header.events) && header.events.length > 0) {
      anim.events = header.events;
    }
    return anim;
  }
  /**
   * Parse an in-memory *MetaHuman GLB* - a glTF 2.0 binary holding a bone
   * hierarchy and one animation clip, carrying no real geometry (as produced
   * by the offline MetaHuman GLB exporter).
   *
   * Reads the clip's parent-local TRS into the same per-bone keys a `.anim`
   * is converted to, so both play identically. `data` stays empty.
   *
   * `animationName` selects a clip by name when the GLB holds more than one;
   * omitted, the first clip is used. Pair with {@link Animation#register} to
   * make the result playable, or use {@link Animation.loadGlb}.
   *
   * @throws If the container is not GLB 2.0, or the clip does not supply a
   * translation and a rotation channel for every bone on one shared timeline.
   */
  static fromGlb(buffer, animationName) {
    const animation = _Animation.parseGlb(buffer, animationName);
    if (Math.abs(animation.frameRate - 30) > 0.5) {
      console.warn(
        `[Animation] GLB "${animation.name}" is authored at ${animation.frameRate.toFixed(2)} fps; playback is frame-indexed and defaults to 30 - set \`armature.frameRate\` to match.`
      );
    }
    return animation;
  }
  /**
   * {@link Animation.fromGlb} without the frame-rate warning: the clip's own
   * rate is recorded on {@link Animation.frameRate} for a caller that applies it.
   * @internal
   */
  static parseGlb(buffer, animationName) {
    const parsed = parseArmatureGlbAnimation(buffer, animationName);
    const animation = new _Animation(new Float32Array(0), parsed.numFrames, parsed.numBones);
    animation.translationMask = parsed.translationMask;
    animation.skeletalStore = { keyframes: parsed.keyframes, manualBones: /* @__PURE__ */ new Set(), source: "imported" };
    animation.skeletalConverted = true;
    const whole = Math.round(parsed.frameRate);
    animation.frameRate = Math.abs(parsed.frameRate - whole) < 0.01 ? whole : parsed.frameRate;
    animation.name = parsed.animationName;
    return animation;
  }
  /**
   * Fetch, parse, and register a `.anim` file on the engine under `name`.
   * Loaded keys are shared read-only; metadata and registration
   * are local to the returned Animation. Use `parse` for editable source poses.
   *
   * After this resolves, characters can play it via
   * `character.playAnimation(name)` / `character.crossfadeTo(name)`.
   *
   * @throws If the network request fails or the file is not a valid animation.
   * @example
   * ```ts
   * await Animation.load(engine, '/assets/idle.anim', 'idle');
   * character.playAnimation('idle', { loop: true });
   * ```
   * `options` reads a clip converted from FBX (see {@link AnimationLoadOptions}).
   */
  static async load(engine, url, name, options = {}) {
    const animation = hasConversionOptions(options) ? _Animation._withConversionOptions(_Animation.parse(await _Animation._fetchBuffer(url)), options) : await _Animation._loadConverted(url, "anim");
    animation.register(engine, name);
    return animation;
  }
  /**
   * A clip loaded with {@link AnimationLoadOptions} gets its own unconverted
   * copy: `register` converts it against the engine's rig, which a reference
   * pose needs, and its keys differ from the shared plain conversion.
   */
  static _withConversionOptions(animation, options) {
    if (options.referenceFrameMode) animation.referenceFrameMode = options.referenceFrameMode;
    if (options.referenceBaseAnimation) animation.referenceBaseAnimation = options.referenceBaseAnimation;
    if (options.rigidBones) animation.rigidBones = true;
    return animation;
  }
  /**
   * Fetch, parse, and register a MetaHuman GLB on the engine under `name`.
   * The GLB counterpart of {@link Animation.load}.
   * Like `load`, returns a local wrapper over shared read-only keys.
   * Use `fromGlb` directly when an unshared copy is needed.
   *
   * `animationName` selects a clip inside the GLB by name; omitted, the first
   * clip is used. After this resolves, characters can play it via
   * `character.playAnimation(name)` / `character.crossfadeTo(name)` - the
   * source format is invisible from that point on.
   *
   * @throws If the network request fails or the GLB is not a valid armature clip.
   * @example
   * ```ts
   * await Animation.loadGlb(engine, '/assets/metahuman_full.glb', 'walk');
   * character.playAnimation('walk', { loop: true });
   * ```
   */
  static async loadGlb(engine, url, name, animationName) {
    const animation = await _Animation._loadConverted(url, "glb", animationName);
    animation.register(engine, name);
    return animation;
  }
  /** Start downloading now; a later `load` of the same URL reuses the bytes. */
  static prefetch(url) {
    _Animation._fetchBuffer(url).catch(() => {
    });
  }
  static _convertedLimit = 8;
  static _convertedCache = /* @__PURE__ */ new Map();
  static _convertedLoading = /* @__PURE__ */ new Map();
  static async _loadConverted(url, format, animationName) {
    const key = JSON.stringify([format, url.split("?")[0], animationName ?? null]);
    let source = _Animation._convertedCache.get(key);
    if (source) {
      _Animation._convertedCache.delete(key);
      _Animation._convertedCache.set(key, source);
    } else {
      let pending2 = _Animation._convertedLoading.get(key);
      if (!pending2) {
        pending2 = (async () => {
          const buffer = await _Animation._fetchBuffer(url);
          const parsed = format === "glb" ? _Animation.fromGlb(buffer, animationName) : _Animation.parse(buffer);
          if (parsed.referenceFrameMode) return null;
          convertSkeletalAnimation(parsed);
          for (const entry of parsed.skeletalStore?.keyframes.values() ?? []) Object.freeze(entry);
          const converted2 = {
            numFrames: parsed.numFrames,
            numBones: parsed.numBones,
            keyframeFrames: parsed.keyframeFrames,
            translationMask: parsed.translationMask,
            events: parsed.events,
            skeletalStore: parsed.skeletalStore,
            name: parsed.name,
            frameRate: parsed.frameRate
          };
          _Animation._convertedCache.set(key, converted2);
          if (_Animation._convertedCache.size > _Animation._convertedLimit) {
            const oldest = _Animation._convertedCache.keys().next().value;
            _Animation._convertedCache.delete(oldest);
          }
          return converted2;
        })().finally(() => _Animation._convertedLoading.delete(key));
        _Animation._convertedLoading.set(key, pending2);
      }
      const converted = await pending2;
      if (!converted) return _Animation.parse(await _Animation._fetchBuffer(url));
      source = converted;
    }
    const animation = new _Animation(new Float32Array(0), source.numFrames, source.numBones);
    animation.keyframeFrames = source.keyframeFrames?.slice();
    animation.translationMask = source.translationMask?.slice();
    animation.events = source.events ? structuredClone(source.events) : void 0;
    animation.skeletalConverted = true;
    animation.name = source.name;
    animation.frameRate = source.frameRate;
    if (source.skeletalStore) {
      animation.skeletalStore = {
        keyframes: new Map(source.skeletalStore.keyframes),
        manualBones: new Set(source.skeletalStore.manualBones),
        source: source.skeletalStore.source
      };
    }
    return animation;
  }
  /**
   * Process-wide ArrayBuffer cache for .anim URLs. Each `SplatEngine` still
   * gets its own `Animation` wrapper; converted source data is shared by the
   * bounded cache above. Avoids re-downloading the same
   * idle/walk clips every time the app swaps one engine for another.
   */
  static _bufferCache = /* @__PURE__ */ new Map();
  static _bufferLoading = /* @__PURE__ */ new Map();
  static async _fetchBuffer(url) {
    const key = url.indexOf("?") === -1 ? url : url.slice(0, url.indexOf("?"));
    const cached = _Animation._bufferCache.get(key);
    if (cached) return cached;
    const inflight2 = _Animation._bufferLoading.get(key);
    if (inflight2) return inflight2;
    const promise = cachedFetch(url).then(async (res) => {
      if (!res.ok) throw new Error(`Failed to fetch animation: ${res.statusText}`);
      const buf = await res.arrayBuffer();
      _Animation._bufferCache.set(key, buf);
      return buf;
    }).finally(() => {
      _Animation._bufferLoading.delete(key);
    });
    _Animation._bufferLoading.set(key, promise);
    return promise;
  }
  /**
   * Convert the animation data against the engine's skeleton library and
   * register it under `name` so characters can play it.
   *
   * Must be called before {@link Character.playAnimation} / {@link Character.crossfadeTo}
   * reference this animation.
   */
  register(engine, name) {
    convertSkeletalAnimation(this, engine.skeletonLibrary);
    engine.skeletalAnimationLibrary.set(name, this);
    this.registeredName = name;
    this._registeredIn = engine;
  }
  /**
   * Remove the clip from the engine it is registered with, so it can be
   * garbage-collected once nothing is playing it. A character already playing
   * the clip keeps playing; starting it again registers it afresh.
   */
  dispose() {
    if (this._registeredIn && this.registeredName !== void 0) {
      this._registeredIn.skeletalAnimationLibrary.delete(this.registeredName);
    }
    this._registeredIn = null;
    this.registeredName = void 0;
  }
};

// src/armature.ts
import { Group, Matrix4, Quaternion, Vector3 } from "three";

// src/anim/bind-pose.ts
function computeBindPoseTransforms(numBones, restTranslations, restRotations, parents) {
  const wt = Array.from({ length: numBones }, () => new Mat4());
  const tmpPos = new Vec3();
  const tmpRot = new Quat();
  const tmpScale = new Vec3(1, 1, 1);
  const tmpLocal = new Mat4();
  for (let i = 0; i < numBones; i++) {
    tmpPos.set(restTranslations[i * 3], restTranslations[i * 3 + 1], restTranslations[i * 3 + 2]);
    tmpRot.set(restRotations[i * 4], restRotations[i * 4 + 1], restRotations[i * 4 + 2], restRotations[i * 4 + 3]);
    tmpLocal.setTRS(tmpPos, tmpRot, tmpScale);
    const pi = parents[i];
    if (pi >= 0 && pi < numBones) {
      wt[i].mul2(wt[pi], tmpLocal);
    } else {
      wt[i].copy(tmpLocal);
    }
  }
  return wt;
}
function invertBindPose(bindPose) {
  return bindPose.map((m) => {
    const inv = new Mat4();
    inv.copy(m);
    inv.invert();
    return inv;
  });
}

// src/anim/rest-relative.ts
var _conjScratch = new Quat();
function toRestRelative(boneIndex, pose, rest, out) {
  if (boneIndex < 0 || boneIndex >= rest.positions.length) {
    if (out !== pose) {
      out.position.copy(pose.position);
      out.rotation.copy(pose.rotation);
      out.scale.copy(pose.scale);
    }
    return;
  }
  const restPos = rest.positions[boneIndex];
  const restRot = rest.rotations[boneIndex];
  const restScale = rest.scales[boneIndex];
  out.position.sub2(pose.position, restPos);
  _conjScratch.copy(restRot).conjugate();
  out.rotation.mul2(_conjScratch, pose.rotation);
  out.scale.set(
    restScale.x !== 0 ? pose.scale.x / restScale.x : pose.scale.x,
    restScale.y !== 0 ? pose.scale.y / restScale.y : pose.scale.y,
    restScale.z !== 0 ? pose.scale.z / restScale.z : pose.scale.z
  );
}
function fromRestRelative(boneIndex, delta, rest, out) {
  if (boneIndex < 0 || boneIndex >= rest.positions.length) {
    if (out !== delta) {
      out.position.copy(delta.position);
      out.rotation.copy(delta.rotation);
      out.scale.copy(delta.scale);
    }
    return;
  }
  const restPos = rest.positions[boneIndex];
  const restRot = rest.rotations[boneIndex];
  const restScale = rest.scales[boneIndex];
  out.position.add2(restPos, delta.position);
  out.rotation.mul2(restRot, delta.rotation);
  out.scale.set(
    restScale.x * delta.scale.x,
    restScale.y * delta.scale.y,
    restScale.z * delta.scale.z
  );
}

// src/anim/spline.ts
var CubicSpline = class _CubicSpline {
  // control times
  times;
  // control data: in-tangent, point, out-tangent
  knots;
  // dimension of the knot points
  dim;
  // For looping splines built via fromPointsLooping, the original keyframe at
  // index i lives at spline segment i+2 (due to two ghost entries prepended).
  // Pass this offset to evaluateSegment when you already know the keyframe index.
  keyframeOffset;
  constructor(times, knots, keyframeOffset = 0) {
    this.times = times;
    this.knots = knots;
    this.dim = knots.length / times.length / 3;
    this.keyframeOffset = keyframeOffset;
  }
  evaluate(time, result) {
    const { times } = this;
    const last = times.length - 1;
    if (time <= times[0]) {
      this.getKnot(0, result);
    } else if (time >= times[last]) {
      this.getKnot(last, result);
    } else {
      let lo = 0, hi = last - 1;
      while (lo < hi) {
        const mid = lo + hi + 1 >> 1;
        if (time >= times[mid]) lo = mid;
        else hi = mid - 1;
      }
      this.evaluateSegment(
        lo,
        (time - times[lo]) / (times[lo + 1] - times[lo]),
        result
      );
    }
  }
  getKnot(index, result) {
    const { knots, dim } = this;
    const idx2 = index * 3 * dim;
    for (let i = 0; i < dim; ++i) {
      result[i] = knots[idx2 + i * 3 + 1];
    }
  }
  evaluateSegment(segment, t, result) {
    const { knots, dim } = this;
    const t2 = t * t;
    const twot = t + t;
    const omt = 1 - t;
    const omt2 = omt * omt;
    let idx2 = segment * dim * 3;
    for (let i = 0; i < dim; ++i) {
      const p0 = knots[idx2 + 1];
      const m0 = knots[idx2 + 2];
      const m1 = knots[idx2 + dim * 3];
      const p1 = knots[idx2 + dim * 3 + 1];
      idx2 += 3;
      result[i] = p0 * ((1 + twot) * omt2) + m0 * (t * omt2) + p1 * (t2 * (3 - twot)) + m1 * (t2 * (t - 1));
    }
  }
  static calcKnots(times, points, smoothness) {
    const n = times.length;
    const dim = points.length / n;
    const knots = Array.from({ length: n * dim * 3 });
    for (let i = 0; i < n; i++) {
      const t = times[i];
      for (let j = 0; j < dim; j++) {
        const idx2 = i * dim + j;
        const p = points[idx2];
        let tangent;
        if (i === 0) {
          tangent = (points[idx2 + dim] - p) / (times[i + 1] - t);
        } else if (i === n - 1) {
          tangent = (p - points[idx2 - dim]) / (t - times[i - 1]);
        } else {
          tangent = (points[idx2 + dim] - points[idx2 - dim]) / (times[i + 1] - times[i - 1]);
        }
        const inScale = i > 0 ? times[i] - times[i - 1] : times[1] - times[0];
        const outScale = i < n - 1 ? times[i + 1] - times[i] : times[i] - times[i - 1];
        knots[idx2 * 3] = tangent * inScale * smoothness;
        knots[idx2 * 3 + 1] = p;
        knots[idx2 * 3 + 2] = tangent * outScale * smoothness;
      }
    }
    return knots;
  }
  static fromPoints(times, points, smoothness = 1) {
    return new _CubicSpline(
      times,
      _CubicSpline.calcKnots(times, points, smoothness),
      0
    );
  }
  static fromPointsLooping(length, times, points, smoothness = 1) {
    if (times.length < 2) {
      return _CubicSpline.fromPoints(times, points);
    }
    const dim = points.length / times.length;
    const newTimes = times.slice();
    const newPoints = points.slice();
    newTimes.push(length + times[0], length + times[1]);
    newPoints.push(...points.slice(0, dim * 2));
    newTimes.splice(
      0,
      0,
      times[times.length - 2] - length,
      times[times.length - 1] - length
    );
    newPoints.splice(0, 0, ...points.slice(points.length - dim * 2));
    return new _CubicSpline(
      newTimes,
      _CubicSpline.calcKnots(newTimes, newPoints, smoothness),
      2
    );
  }
};

// src/anim/keyframe-splines.ts
function isDenselyKeyed(frames) {
  for (let k = 1; k < frames.length; k++) {
    if (frames[k] - frames[k - 1] > 1.0001) return false;
  }
  return true;
}
function buildArmatureKeyframes(libraryKeyframes, numFrames, numBones, restPose, looping, translationMask, bones) {
  const out = Array.from({ length: numBones }, () => null);
  let only = null;
  if (bones) {
    only = new Uint8Array(numBones);
    for (let k = 0; k < bones.length; k++) only[bones[k]] = 1;
  }
  const key = { position: new Vec3(), rotation: new Quat(), scale: new Vec3() };
  const scratch = { position: new Vec3(), rotation: new Quat(), scale: new Vec3() };
  libraryKeyframes.forEach((entry, boneIdx) => {
    if (boneIdx >= numBones || only && !only[boneIdx]) return;
    const inheritsRestPosition = translationMask !== void 0 && translationMask[boneIdx] === 0 && boneIdx < restPose.positions.length;
    const { frames } = entry;
    const n = frames.length;
    const wantsSpline = n > 1 && !isDenselyKeyed(frames);
    const positions = new Float32Array(n * 3);
    const rotations = new Float32Array(n * 4);
    const scales = new Float32Array(n * 3);
    const times = wantsSpline ? new Array(n) : [];
    const points = wantsSpline ? new Array(n * 10) : [];
    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    let prevW = 0;
    for (let k = 0; k < n; k++) {
      const i3 = k * 3;
      const i4 = k * 4;
      key.position.set(entry.positions[i3], entry.positions[i3 + 1], entry.positions[i3 + 2]);
      key.rotation.set(entry.rotations[i4], entry.rotations[i4 + 1], entry.rotations[i4 + 2], entry.rotations[i4 + 3]);
      key.scale.set(entry.scales[i3], entry.scales[i3 + 1], entry.scales[i3 + 2]);
      toRestRelative(boneIdx, key, restPose, scratch);
      if (inheritsRestPosition) scratch.position.set(0, 0, 0);
      const { position: sp, rotation: sr, scale: ss } = scratch;
      positions[i3] = sp.x;
      positions[i3 + 1] = sp.y;
      positions[i3 + 2] = sp.z;
      rotations[i4] = sr.x;
      rotations[i4 + 1] = sr.y;
      rotations[i4 + 2] = sr.z;
      rotations[i4 + 3] = sr.w;
      scales[i3] = ss.x;
      scales[i3 + 1] = ss.y;
      scales[i3 + 2] = ss.z;
      if (wantsSpline) {
        times[k] = frames[k];
        const flip = k > 0 && prevX * sr.x + prevY * sr.y + prevZ * sr.z + prevW * sr.w < 0;
        const o = k * 10;
        points[o] = sp.x;
        points[o + 1] = sp.y;
        points[o + 2] = sp.z;
        points[o + 3] = flip ? -sr.x : sr.x;
        points[o + 4] = flip ? -sr.y : sr.y;
        points[o + 5] = flip ? -sr.z : sr.z;
        points[o + 6] = flip ? -sr.w : sr.w;
        points[o + 7] = ss.x;
        points[o + 8] = ss.y;
        points[o + 9] = ss.z;
        prevX = sr.x;
        prevY = sr.y;
        prevZ = sr.z;
        prevW = sr.w;
      }
    }
    let spline = null;
    if (wantsSpline) {
      spline = looping ? CubicSpline.fromPointsLooping(numFrames, times, points, 1) : CubicSpline.fromPoints(times, points, 1);
    }
    out[boneIdx] = { frames, positions, rotations, scales, spline };
  });
  return out;
}

// src/skeletal/pose.ts
var Pose = class {
  positions;
  rotations;
  scales;
  constructor(numBones) {
    this.positions = Array.from({ length: numBones }, () => new Vec3());
    this.rotations = Array.from({ length: numBones }, () => new Quat());
    this.scales = Array.from({ length: numBones }, () => new Vec3(1, 1, 1));
  }
  get numBones() {
    return this.positions.length;
  }
  /** Copy every bone from `other` into this pose. */
  copyFrom(other) {
    const n = this.positions.length;
    for (let i = 0; i < n; i++) {
      this.positions[i].copy(other.positions[i]);
      this.rotations[i].copy(other.rotations[i]);
      this.scales[i].copy(other.scales[i]);
    }
  }
  /**
   * Reset every bone to the bind-pose values held in `bindT` (flat
   * `[x,y,z]*numBones`) and `bindR` (flat `[x,y,z,w]*numBones`). Scales reset
   * to unit.
   */
  setToBind(bindT, bindR) {
    const n = this.positions.length;
    for (let i = 0; i < n; i++) {
      this.positions[i].set(bindT[i * 3], bindT[i * 3 + 1], bindT[i * 3 + 2]);
      this.rotations[i].set(bindR[i * 4], bindR[i * 4 + 1], bindR[i * 4 + 2], bindR[i * 4 + 3]);
      this.scales[i].set(1, 1, 1);
    }
  }
};

// src/skeletal/animation-player.ts
var _sharedKeyframeCache = /* @__PURE__ */ new WeakMap();
var _nextObjectId = 0;
var _objectIds = /* @__PURE__ */ new WeakMap();
function objectId(obj) {
  if (!obj) return -1;
  let id = _objectIds.get(obj);
  if (id === void 0) {
    id = _nextObjectId++;
    _objectIds.set(obj, id);
  }
  return id;
}
var AnimationPlayer = class _AnimationPlayer {
  /** Default crossfade duration when {@link CrossfadeOptions.duration} is omitted. */
  defaultCrossfadeDuration = 0.08;
  /** Frame rate used to convert `dt` (seconds) to frame time. Default `30`. */
  frameRate = 30;
  /**
   * Playback-speed multiplier applied to `dt` in {@link tick}. `1` = author
   * speed, `2` = double speed, `0.5` = half. Unlike {@link frameRate} this
   * scales only how fast time advances - the clip's authored frame rate (and
   * thus event-frame mapping) is unchanged. Lets a game tie a locomotion
   * clip's speed to the pivot's actual movement speed. Crossfade blending is
   * deliberately NOT sped up (it runs on real `dt`), so style swaps stay
   * smooth regardless of playback speed.
   */
  playbackSpeed = 1;
  _skeleton;
  _provider;
  _active = false;
  _animName = null;
  _animData = null;
  _keyframes = [];
  _keyframesReady = false;
  _animTime = 0;
  _loop = true;
  _paused = false;
  _blendToRest = false;
  _crossfadeTime = 0;
  _crossfadeDuration = 0;
  _snapshot;
  _outgoing = null;
  _easing = "linear";
  _evalResult = { blendToRestComplete: false };
  _lastTickFrame = -1;
  _eventListeners = /* @__PURE__ */ new Set();
  // Per-instance cache removed - keyframes are now shared globally via
  // _sharedKeyframeCache; see _prepareKeyframes.
  // Scratch
  _tmpPos = new Vec3();
  _tmpRot = new Quat();
  _tmpScale = new Vec3();
  _tmpSlerpRot = new Quat();
  // The key on the low side of the current segment, boxed for `Quat.slerp`.
  _tmpKeyRot = new Quat();
  _tmpToRot = new Quat();
  _restIn = { position: new Vec3(), rotation: new Quat(), scale: new Vec3() };
  _restOut = { position: new Vec3(), rotation: new Quat(), scale: new Vec3() };
  _splineValues = [];
  _bones = null;
  constructor(opts) {
    this._skeleton = opts.skeleton;
    this._provider = opts.animationProvider;
    this._snapshot = opts.snapshotPose;
  }
  // ── State accessors ───────────────────────────────────────────────
  /**
   * The bones {@link evaluate} writes, or `null` (the default) for all. Clips
   * convert keyframes for these bones only; the rest keep their last pose.
   */
  set bones(v) {
    this._bones = v;
    if (this._active && !this._blendToRest && this._animName) {
      const kf = this._prepareKeyframes(this._animName, this._loop);
      if (kf) this._keyframes = kf;
    }
  }
  get isPlaying() {
    return this._active;
  }
  get isFinished() {
    if (!this._active || !this._animData || this._loop || this._blendToRest) return false;
    const nf = this._animData.numFrames;
    return nf > 0 && this._animTime >= nf - 0.01;
  }
  get paused() {
    return this._paused;
  }
  set paused(v) {
    this._paused = v;
  }
  get animationTime() {
    return this._animTime;
  }
  set animationTime(v) {
    this._animTime = v;
    if (this._animData) {
      const nf = this._animData.numFrames;
      if (nf > 0) {
        if (this._loop) {
          while (this._animTime >= nf) this._animTime -= nf;
          while (this._animTime < 0) this._animTime += nf;
        } else {
          this._animTime = Math.max(0, Math.min(this._animTime, nf - 1e-3));
        }
      }
    }
  }
  get animationDuration() {
    return this._animData?.numFrames ?? 0;
  }
  /**
   * Crossfade alpha in `[0, 1]`. `0` when no crossfade is active or one just
   * started; `1` when the in-progress crossfade has reached its terminal
   * blend. Useful for games that want to gate logic on "the rig has fully
   * committed to the new pose" without reaching into player internals.
   */
  get crossfadeProgress() {
    if (this._crossfadeDuration <= 0) return 0;
    return Math.min(1, this._crossfadeTime / this._crossfadeDuration);
  }
  /**
   * Name of the currently-playing animation, or `null` if no animation is
   * active (after {@link AnimationPlayer.stop} with `fadeDuration: 0`, or
   * before the first {@link AnimationPlayer.play}).
   */
  get currentAnimationName() {
    return this._animName;
  }
  // ── Event dispatch ────────────────────────────────────────────────
  /**
   * Subscribe to frame-aligned {@link AnimationEvent}s on the currently-
   * playing animation. The callback fires once per crossed frame, after the
   * `tick` advances `animTime`.
   *
   * @returns an unsubscribe handle.
   */
  onAnimEvent(cb) {
    this._eventListeners.add(cb);
    return () => {
      this._eventListeners.delete(cb);
    };
  }
  _dispatchEventsForFrameTransition(prevFrame, curFrame, wrapped, nf) {
    if (this._eventListeners.size === 0) return;
    const events = this._animData?.events;
    if (!events || events.length === 0) return;
    if (curFrame === prevFrame) return;
    if (wrapped) {
      for (const e of events) if (e.frame > prevFrame && e.frame < nf) this._fireEvent(e);
      for (const e of events) if (e.frame >= 0 && e.frame <= curFrame) this._fireEvent(e);
    } else if (curFrame > prevFrame) {
      for (const e of events) if (e.frame > prevFrame && e.frame <= curFrame) this._fireEvent(e);
    }
  }
  _fireEvent(e) {
    for (const cb of this._eventListeners) {
      try {
        cb(e);
      } catch (err) {
        console.error("[AnimationPlayer] event listener threw:", err);
      }
    }
  }
  // ── Playback verbs ────────────────────────────────────────────────
  /**
   * Start an animation immediately (no crossfade). Restarts from frame 0.
   * Returns `false` if `name` isn't resolvable through the provider.
   */
  play(name, opts) {
    const loop = opts?.loop ?? true;
    if (this._active && !this._blendToRest && this._animName === name && this._loop === loop) {
      return true;
    }
    const kf = this._prepareKeyframes(name, loop);
    if (!kf) return false;
    this._outgoing = null;
    this._activate(name, kf, loop, 0);
    this._crossfadeTime = 0;
    this._crossfadeDuration = 0;
    return true;
  }
  /**
   * Crossfade from `currentPose` to `name` over `opts.duration` seconds. The
   * current pose is captured into the internal snapshot - caller can keep
   * mutating `currentPose` after the call returns.
   */
  crossfadeTo(name, currentPose, opts) {
    const duration = opts?.duration ?? this.defaultCrossfadeDuration;
    const loop = opts?.loop ?? true;
    const preserveTime = opts?.preserveTime ?? false;
    if (this._active && !this._blendToRest && this._animName === name && this._loop === loop) {
      return true;
    }
    const kf = this._prepareKeyframes(name, loop);
    if (!kf) return false;
    let startTime = 0;
    if (preserveTime && this._active && !this._blendToRest && this._animData && this._loop) {
      const prevNf = this._animData.numFrames;
      const newAnim = this._provider(name);
      if (prevNf > 0 && newAnim && newAnim.numFrames > 0) {
        const phase = this._animTime % prevNf / prevNf;
        startTime = phase * newAnim.numFrames;
      }
    }
    const source = opts?.continueSource && this._active && !this._blendToRest && this._animName && this._crossfadeTime >= this._crossfadeDuration ? new _AnimationPlayer({
      skeleton: this._skeleton,
      animationProvider: this._provider,
      snapshotPose: new Pose(this._skeleton.numBones)
    }) : null;
    if (source && this._animName) {
      source._activate(this._animName, this._keyframes, this._loop, this._animTime);
      source.frameRate = this.frameRate;
      source.playbackSpeed = this.playbackSpeed;
      source.paused = this.paused;
      source._bones = this._bones;
    }
    this._outgoing = source;
    this._easing = opts?.easing ?? "linear";
    this._snapshot.copyFrom(currentPose);
    this._crossfadeTime = 0;
    this._crossfadeDuration = duration;
    this._activate(name, kf, loop, startTime);
    return true;
  }
  /**
   * Evaluate the active animation at an explicit `frameTime` into `outPose`,
   * with no crossfade blending, and leave every scrap of playback state exactly
   * as it was - current time, crossfade window, loop flag, event cursor.
   *
   * This is the read-only probe a caller needs to sweep a clip for precompute
   * (foot heights, root paths, a loop-start pose) while it keeps playing.
   * {@link AnimationPlayer.evaluate} cannot serve: it reads the live time and
   * folds in whatever blend is in flight.
   *
   * Returns `false` when nothing is active or keyframes are not ready.
   */
  evaluateAt(frameTime, outPose) {
    if (!this._active || this._blendToRest || !this._keyframesReady) return false;
    const savedTime = this._animTime;
    this._animTime = frameTime;
    const numBones = this._skeleton.numBones;
    const bindT = this._skeleton.bindT;
    const bindR = this._skeleton.bindR;
    const lp = outPose.positions;
    const lr = outPose.rotations;
    const ls = outPose.scales;
    for (let bi = 0; bi < numBones; bi++) {
      this._evalTargetPose(bi, bindT, bindR, lp[bi], lr[bi], ls[bi]);
    }
    this._animTime = savedTime;
    return true;
  }
  /**
   * Snap any active crossfade to its terminal state (alpha = 1, target pose
   * fully applied) on the next {@link AnimationPlayer.evaluate}. No-op if no
   * crossfade is active. Useful when a game scrubs through animation frames
   * for precompute and wants per-frame poses without the blend artefacts of
   * a still-in-progress crossfade.
   */
  endCrossfade() {
    if (this._crossfadeDuration > 0) {
      this._crossfadeTime = this._crossfadeDuration;
    }
  }
  /**
   * Stop playback. With `fadeDuration > 0`, snapshots `currentPose` and
   * crossfades back to bind over `fadeDuration` seconds. With `0`, deactivates
   * immediately (the caller is expected to reset the pose to bind).
   */
  stop(currentPose, fadeDuration = 0) {
    this._outgoing = null;
    this._easing = "linear";
    if (fadeDuration > 0 && this._active) {
      this._snapshot.copyFrom(currentPose);
      this._crossfadeTime = 0;
      this._crossfadeDuration = fadeDuration;
      this._blendToRest = true;
      return;
    }
    this._deactivate();
  }
  // ── Per-frame update ──────────────────────────────────────────────
  /**
   * Advance animation time by `dt` seconds. Always cheap - call every frame
   * even for off-screen characters so they resume at the correct frame when
   * the camera pans back. Does **not** write to any `Pose`.
   *
   * Returns `wrapped: true` if `animTime` rolled past the end of a looping
   * animation on this tick. The facade uses that signal to suppress the
   * end-to-start pelvis discontinuity when extracting root motion.
   */
  tick(dt) {
    let wrapped = false;
    if (this._active && !this._paused && !this._blendToRest && this._animData && this._keyframesReady) {
      const prevFrame = this._lastTickFrame;
      this._animTime += dt * this.frameRate * this.playbackSpeed;
      const nf = this._animData.numFrames;
      if (nf > 0) {
        if (this._loop) {
          while (this._animTime >= nf) {
            this._animTime -= nf;
            wrapped = true;
          }
        } else if (this._animTime >= nf) {
          this._animTime = nf - 1e-3;
        }
      }
      const curFrame = Math.floor(this._animTime);
      this._dispatchEventsForFrameTransition(prevFrame, curFrame, wrapped, nf);
      this._lastTickFrame = curFrame;
    }
    this._outgoing?.tick(dt);
    this._crossfadeTime += dt;
    return { wrapped };
  }
  /**
   * Evaluate the current pose at the current `animTime` into `outPose`,
   * applying the crossfade blend with the internal snapshot if one is active.
   *
   * Returns `blendToRestComplete: true` once on the tick a previously-
   * scheduled `stop(_, fade > 0)` reaches alpha 1 - the facade uses that to
   * snap pose to bind and reset rootMotion baseline. The result object is
   * reused by the next call; read it before evaluating again.
   *
   * Skip this call when the character is off-screen; `tick` keeps time
   * advancing in the meantime, so the next on-screen frame evaluates straight
   * to the correct pose with no visible pop. Only {@link bones} are written.
   */
  evaluate(outPose) {
    const progress = this._crossfadeDuration > 0 ? Math.min(1, this._crossfadeTime / this._crossfadeDuration) : 1;
    const alpha = this._easing === "smoothstep" ? progress * progress * (3 - 2 * progress) : progress;
    const inCrossfade = progress < 1;
    if (inCrossfade) this._outgoing?.evaluate(this._snapshot);
    else this._outgoing = null;
    const numBones = this._skeleton.numBones;
    const bindT = this._skeleton.bindT;
    const bindR = this._skeleton.bindR;
    const lp = outPose.positions;
    const lr = outPose.rotations;
    const ls = outPose.scales;
    const fp = this._snapshot.positions;
    const fr = this._snapshot.rotations;
    const fs = this._snapshot.scales;
    const tPos = this._tmpPos;
    const tRot = this._tmpRot;
    const tScale = this._tmpScale;
    const toRot = this._tmpToRot;
    const bones = this._bones;
    const count = bones ? bones.length : numBones;
    if (inCrossfade) {
      for (let k = 0; k < count; k++) {
        const bi = bones ? bones[k] : k;
        this._evalTargetPose(bi, bindT, bindR, tPos, tRot, tScale);
        lp[bi].lerp(fp[bi], tPos, alpha);
        toRot.copy(tRot);
        if (fr[bi].dot(toRot) < 0) toRot.mulScalar(-1);
        lr[bi].slerp(fr[bi], toRot, alpha);
        ls[bi].lerp(fs[bi], tScale, alpha);
      }
    } else {
      for (let k = 0; k < count; k++) {
        const bi = bones ? bones[k] : k;
        this._evalTargetPose(bi, bindT, bindR, lp[bi], lr[bi], ls[bi]);
      }
    }
    const blendToRestComplete = this._blendToRest && alpha >= 1;
    if (blendToRestComplete) this._deactivate();
    this._evalResult.blendToRestComplete = blendToRestComplete;
    return this._evalResult;
  }
  // ── Internals ────────────────────────────────────────────────────
  _activate(name, kf, loop, startTime = 0) {
    this._active = true;
    this._blendToRest = false;
    this._animName = name;
    this._animData = this._provider(name);
    this._keyframes = kf;
    this._keyframesReady = true;
    this._animTime = startTime;
    this._loop = loop;
    this._lastTickFrame = Math.floor(startTime);
  }
  _deactivate() {
    this._outgoing = null;
    this._active = false;
    this._blendToRest = false;
    this._animName = null;
    this._animData = null;
    this._keyframesReady = false;
    this._animTime = 0;
    this._lastTickFrame = -1;
  }
  _prepareKeyframes(name, loop) {
    const animData = this._provider(name);
    if (!animData) {
      console.warn(`[AnimationPlayer] Animation "${name}" not found`);
      return null;
    }
    const store = animData.skeletalStore;
    if (!store) {
      console.warn(`[AnimationPlayer] Animation "${name}" has no keyframes`);
      return null;
    }
    const bonesKey = this._bones ? `:${objectId(this._bones)}` : "";
    const innerKey = `${this._skeleton.numBones}:${loop ? 1 : 0}:${objectId(this._skeleton.restPose)}${bonesKey}`;
    let perAnim = _sharedKeyframeCache.get(animData);
    if (!perAnim) {
      perAnim = /* @__PURE__ */ new Map();
      _sharedKeyframeCache.set(animData, perAnim);
    }
    let kf = perAnim.get(innerKey);
    if (!kf) {
      kf = buildArmatureKeyframes(
        store.keyframes,
        animData.numFrames,
        this._skeleton.numBones,
        this._skeleton.restPose,
        loop,
        animData.translationMask,
        this._bones
      );
      perAnim.set(innerKey, kf);
    }
    return kf;
  }
  _evalTargetPose(boneIdx, bindT, bindR, outPos, outRot, outScale) {
    if (!this._active || !this._keyframesReady || this._blendToRest) {
      outPos.set(bindT[boneIdx * 3], bindT[boneIdx * 3 + 1], bindT[boneIdx * 3 + 2]);
      outRot.set(bindR[boneIdx * 4], bindR[boneIdx * 4 + 1], bindR[boneIdx * 4 + 2], bindR[boneIdx * 4 + 3]);
      outScale.set(1, 1, 1);
      return;
    }
    const entry = this._keyframes[boneIdx];
    const numKeys = entry ? entry.frames.length : 0;
    if (entry && numKeys > 1) {
      this._evaluateSpline(entry, this._animTime, outPos, outRot, outScale);
      this._applyFromRest(boneIdx, outPos, outRot, outScale, outPos, outRot, outScale);
    } else if (entry && numKeys === 1) {
      outPos.set(entry.positions[0], entry.positions[1], entry.positions[2]);
      outRot.set(entry.rotations[0], entry.rotations[1], entry.rotations[2], entry.rotations[3]);
      outScale.set(entry.scales[0], entry.scales[1], entry.scales[2]);
      this._applyFromRest(boneIdx, outPos, outRot, outScale, outPos, outRot, outScale);
    } else {
      outPos.set(bindT[boneIdx * 3], bindT[boneIdx * 3 + 1], bindT[boneIdx * 3 + 2]);
      outRot.set(bindR[boneIdx * 4], bindR[boneIdx * 4 + 1], bindR[boneIdx * 4 + 2], bindR[boneIdx * 4 + 3]);
      outScale.set(1, 1, 1);
    }
  }
  _evaluateSpline(entry, frameTime, outPos, outRot, outScale) {
    const { frames, positions, rotations, scales } = entry;
    let low = 0;
    let high = frames.length - 1;
    while (low <= high) {
      const mid = low + high >> 1;
      if (frames[mid] === frameTime) {
        const m3 = mid * 3;
        const m4 = mid * 4;
        outPos.set(positions[m3], positions[m3 + 1], positions[m3 + 2]);
        outRot.set(rotations[m4], rotations[m4 + 1], rotations[m4 + 2], rotations[m4 + 3]);
        outScale.set(scales[m3], scales[m3 + 1], scales[m3 + 2]);
        return;
      }
      if (frames[mid] < frameTime) low = mid + 1;
      else high = mid - 1;
    }
    const i1 = Math.min(Math.max(low, 1), frames.length - 1);
    const i0 = i1 - 1;
    const a3 = i0 * 3;
    const a4 = i0 * 4;
    const b3 = i1 * 3;
    const b4 = i1 * 4;
    const span = Math.max(1e-5, frames[i1] - frames[i0]);
    const t = Math.min(Math.max((frameTime - frames[i0]) / span, 0), 1);
    const q0 = this._tmpKeyRot;
    q0.set(rotations[a4], rotations[a4 + 1], rotations[a4 + 2], rotations[a4 + 3]);
    const sr = this._tmpSlerpRot;
    sr.set(rotations[b4], rotations[b4 + 1], rotations[b4 + 2], rotations[b4 + 3]);
    if (q0.dot(sr) < 0) sr.mulScalar(-1);
    outRot.slerp(q0, sr, t);
    if (entry.spline) {
      entry.spline.evaluateSegment(i0 + entry.spline.keyframeOffset, t, this._splineValues);
      const v = this._splineValues;
      const cl = (val, a, b) => Math.min(Math.max(val, Math.min(a, b)), Math.max(a, b));
      outPos.set(
        cl(v[0], positions[a3], positions[b3]),
        cl(v[1], positions[a3 + 1], positions[b3 + 1]),
        cl(v[2], positions[a3 + 2], positions[b3 + 2])
      );
      outScale.set(
        cl(v[7], scales[a3], scales[b3]),
        cl(v[8], scales[a3 + 1], scales[b3 + 1]),
        cl(v[9], scales[a3 + 2], scales[b3 + 2])
      );
      return;
    }
    outPos.set(
      positions[a3] + (positions[b3] - positions[a3]) * t,
      positions[a3 + 1] + (positions[b3 + 1] - positions[a3 + 1]) * t,
      positions[a3 + 2] + (positions[b3 + 2] - positions[a3 + 2]) * t
    );
    outScale.set(
      scales[a3] + (scales[b3] - scales[a3]) * t,
      scales[a3 + 1] + (scales[b3 + 1] - scales[a3 + 1]) * t,
      scales[a3 + 2] + (scales[b3 + 2] - scales[a3 + 2]) * t
    );
  }
  _applyFromRest(boneIdx, srcPos, srcRot, srcScale, outPos, outRot, outScale) {
    this._restIn.position = srcPos;
    this._restIn.rotation = srcRot;
    this._restIn.scale = srcScale;
    this._restOut.position = outPos;
    this._restOut.rotation = outRot;
    this._restOut.scale = outScale;
    fromRestRelative(boneIdx, this._restIn, this._skeleton.restPose, this._restOut);
  }
};

// src/skeletal/bone-stretch.ts
var IDENT = { along: 1, width: 1, thickness: 1 };
function normalize(v) {
  if (typeof v === "number") return { along: v, width: v, thickness: v };
  return {
    along: v.along ?? 1,
    width: v.width ?? 1,
    thickness: v.thickness ?? 1
  };
}
function isIdentity(s) {
  return s.along === 1 && s.width === 1 && s.thickness === 1;
}
function computeBoneStretch(skeleton, boneNames, factors) {
  const n = skeleton.numBones;
  const parents = skeleton.parents;
  const restT = skeleton.restPose.positions;
  const scaleOf = Array.from({ length: n }, () => IDENT);
  let any = false;
  for (const name in factors) {
    const s = normalize(factors[name]);
    if (isIdentity(s)) continue;
    const idx2 = boneNames.indexOf(name);
    if (idx2 >= 0) {
      scaleOf[idx2] = s;
      any = true;
    }
  }
  const children = buildChildren(parents, n);
  const lengthScale = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    const p = parents[i];
    if (p >= 0 && p < n) lengthScale[i] = scaleOf[p].along;
  }
  const covStretch = Array.from({ length: n }, () => new Mat4());
  const e0 = new Vec3();
  const e1 = new Vec3();
  const e2 = new Vec3();
  for (let b = 0; b < n; b++) {
    const s = scaleOf[b];
    if (isIdentity(s)) continue;
    if (!boneAxis(b, children, scaleOf, restT, e0)) continue;
    perpendicularFrame(e0, e1, e2);
    setFrameScale(covStretch[b], e0, e1, e2, s);
  }
  return { lengthScale, covStretch, any };
}
function buildChildren(parents, n) {
  const children = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const p = parents[i];
    if (p >= 0 && p < n) children[p].push(i);
  }
  return children;
}
function boneAxis(b, children, scaleOf, restT, out) {
  const child = primaryChild(b, children, scaleOf, restT);
  const off = child >= 0 ? restT[child] : restT[b];
  out.set(off.x, off.y, off.z);
  if (out.length() < 1e-6) return false;
  out.normalize();
  return true;
}
function primaryChild(b, children, scaleOf, restT) {
  const kids = children[b];
  if (kids.length === 0) return -1;
  if (kids.length === 1) return kids[0];
  let best = -1;
  let bestLen = -1;
  for (const c of kids) {
    if (!isIdentity(scaleOf[c])) return c;
    const o = restT[c];
    const len = o.x * o.x + o.y * o.y + o.z * o.z;
    if (len > bestLen) {
      bestLen = len;
      best = c;
    }
  }
  return best;
}
function perpendicularFrame(e0, e1, e2) {
  if (Math.abs(e0.x) <= Math.abs(e0.y) && Math.abs(e0.x) <= Math.abs(e0.z)) {
    e1.set(1, 0, 0);
  } else if (Math.abs(e0.y) <= Math.abs(e0.z)) {
    e1.set(0, 1, 0);
  } else {
    e1.set(0, 0, 1);
  }
  const d = e1.dot(e0);
  e1.set(e1.x - d * e0.x, e1.y - d * e0.y, e1.z - d * e0.z).normalize();
  e2.cross(e0, e1);
}
function setFrameScale(m, e0, e1, e2, s) {
  const { along: a, width: w, thickness: t } = s;
  const d = m.data;
  for (let i = 0; i < 3; i++) {
    const c0 = i === 0 ? e0.x : i === 1 ? e0.y : e0.z;
    const c1 = i === 0 ? e1.x : i === 1 ? e1.y : e1.z;
    const c2 = i === 0 ? e2.x : i === 1 ? e2.y : e2.z;
    for (let j = 0; j < 3; j++) {
      const r0 = j === 0 ? e0.x : j === 1 ? e0.y : e0.z;
      const r1 = j === 0 ? e1.x : j === 1 ? e1.y : e1.z;
      const r2 = j === 0 ? e2.x : j === 1 ? e2.y : e2.z;
      d[i * 4 + j] = a * c0 * r0 + w * c1 * r1 + t * c2 * r2;
    }
  }
}

// src/skeletal/skeleton.ts
var Skeleton = class {
  numBones;
  /** Parent bone index per bone. `-1` for root bones. */
  parents;
  /** Flat bind-pose translations: `[x,y,z]*numBones`. */
  bindT;
  /** Flat bind-pose rotations (quaternions): `[x,y,z,w]*numBones`. */
  bindR;
  /** Rest pose as parallel `Vec3`/`Quat` arrays. */
  restPose;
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
  lengthScale = null;
  _children;
  _rootBones;
  _inverseBindPose = null;
  _tmpLocalMat = new Mat4();
  _tmpPos = new Vec3();
  _kfStack = [];
  constructor(armatureData) {
    const { stdMaleRestTranslations: bt, stdMaleRestRotations: br, stdMaleParents: parents } = armatureData;
    if (!bt || !br || !parents) {
      throw new Error("Skeleton requires stdMaleRestTranslations/Rotations/Parents on ArmatureData");
    }
    this.numBones = armatureData.numBones;
    this.bindT = bt;
    this.bindR = br;
    this.parents = parents;
    const children = Array.from({ length: this.numBones }, () => []);
    const roots = [];
    for (let i = 0; i < this.numBones; i++) {
      const pi = parents[i];
      if (pi >= 0 && pi < this.numBones) {
        children[pi].push(i);
      } else {
        roots.push(i);
      }
    }
    if (roots.length === 0) roots.push(0);
    this._children = children;
    this._rootBones = roots;
    const positions = [];
    const rotations = [];
    const scales = [];
    for (let i = 0; i < this.numBones; i++) {
      positions.push(new Vec3(bt[i * 3], bt[i * 3 + 1], bt[i * 3 + 2]));
      rotations.push(new Quat(br[i * 4], br[i * 4 + 1], br[i * 4 + 2], br[i * 4 + 3]));
      scales.push(new Vec3(1, 1, 1));
    }
    this.restPose = { positions, rotations, scales };
  }
  /**
   * World-space inverse-bind pose, one matrix per bone. Lazy - bind pose is
   * only needed once splat skinning starts pushing transforms.
   */
  get inverseBindPose() {
    if (!this._inverseBindPose) {
      const bindPose = computeBindPoseTransforms(this.numBones, this.bindT, this.bindR, this.parents);
      this._inverseBindPose = invertBindPose(bindPose);
    }
    return this._inverseBindPose;
  }
  /**
   * Compose local-space `pose` into world-space matrices, prefixed by
   * `entityWorldTransform`. Walks the hierarchy parent-first so child world
   * transforms read the freshly-written parent.
   *
   * `out` is reused - entries are created lazily if missing, but the caller
   * owns the buffer (no per-frame allocation). Given `bones` (from
   * {@link subsetOrder}), only those entries are written.
   */
  applyLocal(pose, entityWorldTransform, out, bones) {
    const numBones = this.numBones;
    for (let i = out.length; i < numBones; i++) out[i] = new Mat4();
    if (bones) {
      for (let k = 0; k < bones.length; k++) this._composeBone(bones[k], pose, entityWorldTransform, out);
      return;
    }
    const stack = this._kfStack;
    for (const rootIdx of this._rootBones) {
      stack.length = 0;
      stack.push(rootIdx);
      while (stack.length > 0) {
        const bi = stack.pop();
        this._composeBone(bi, pose, entityWorldTransform, out);
        const kids = this._children[bi];
        for (let ci = 0; ci < kids.length; ci++) stack.push(kids[ci]);
      }
    }
  }
  /**
   * `bones` and all their ancestors, parents first: the order
   * {@link applyLocal} composes a subset in.
   */
  subsetOrder(bones) {
    const keep = new Uint8Array(this.numBones);
    for (let b of bones) {
      while (b >= 0 && b < this.numBones && !keep[b]) {
        keep[b] = 1;
        b = this.parents[b];
      }
    }
    const order = [];
    const stack = this._kfStack;
    for (const rootIdx of this._rootBones) {
      stack.length = 0;
      stack.push(rootIdx);
      while (stack.length > 0) {
        const bi = stack.pop();
        if (!keep[bi]) continue;
        order.push(bi);
        const kids = this._children[bi];
        for (let ci = 0; ci < kids.length; ci++) stack.push(kids[ci]);
      }
    }
    return Int32Array.from(order);
  }
  _composeBone(bi, pose, entityWorldTransform, out) {
    const localMat = this._tmpLocalMat;
    const ls = this.lengthScale;
    if (ls && ls[bi] !== 1) {
      const p = pose.positions[bi];
      const f = ls[bi];
      this._tmpPos.set(p.x * f, p.y * f, p.z * f);
      localMat.setTRS(this._tmpPos, pose.rotations[bi], pose.scales[bi]);
    } else {
      localMat.setTRS(pose.positions[bi], pose.rotations[bi], pose.scales[bi]);
    }
    const pi = this.parents[bi];
    if (pi < 0 || pi >= this.numBones) {
      out[bi].mul2(entityWorldTransform, localMat);
    } else {
      out[bi].mul2(out[pi], localMat);
    }
  }
};

// src/splat/bone-binding.ts
function buildSourceBoneRemap(splat, numBones, skeletonLibrary) {
  const sourceCount = splat.sourceBoneCount;
  if (!sourceCount || sourceCount === numBones) return null;
  if (!skeletonLibrary) return null;
  if (sourceCount === 119 && numBones === 86) {
    const head = skeletonLibrary.boneNames?.indexOf("head") ?? -1;
    if (head < 0) return null;
    const remap2 = new Int32Array(sourceCount);
    for (let i = 0; i < 86; i++) remap2[i] = i;
    remap2.fill(head, 86);
    return remap2;
  }
  let targetNames;
  if (skeletonLibrary.boneNames?.length === numBones) targetNames = skeletonLibrary.boneNames;
  else if (skeletonLibrary.boneNames441?.length === numBones) targetNames = skeletonLibrary.boneNames441;
  if (!targetNames) return null;
  let sourceNames;
  const fullNames = skeletonLibrary.skeleton1185Names;
  if (fullNames && sourceCount === fullNames.length) {
    sourceNames = fullNames;
  } else if (fullNames && sourceCount === fullNames.length - 1 && fullNames[0] === "joints_grp") {
    sourceNames = fullNames.slice(1);
  } else if (sourceCount === skeletonLibrary.boneNames441?.length) {
    sourceNames = skeletonLibrary.boneNames441;
  } else if (sourceCount === skeletonLibrary.boneNames?.length) {
    sourceNames = skeletonLibrary.boneNames;
  } else {
    const stripped = getStripped1185Names(skeletonLibrary);
    if (stripped && stripped.length === sourceCount) sourceNames = stripped;
  }
  if (!sourceNames) return null;
  const targetByName = /* @__PURE__ */ new Map();
  targetNames.forEach((n, i) => targetByName.set(n, i));
  const facialFallback = targetByName.get("head") ?? -1;
  const remap = new Int32Array(sourceCount);
  for (let i = 0; i < sourceCount; i++) {
    const name = sourceNames[i];
    const t = targetByName.get(name);
    if (t !== void 0) {
      remap[i] = t;
    } else if (name.startsWith("FACIAL_")) {
      remap[i] = facialFallback;
    } else {
      remap[i] = -1;
    }
  }
  return remap;
}
function initializeSplatBoneMapping(splat, numBones, skeletonLibrary) {
  const weights = splat.splatWeights;
  if (!weights) throw new Error("No weights data");
  const boneIndices = weights.indices;
  const boneWeights = weights.weights;
  const numSplats = boneIndices.length / 4;
  const palette = splat.transformPalette;
  const firstIdx = palette.alloc(numBones);
  const srcToTarget = buildSourceBoneRemap(splat, numBones, skeletonLibrary);
  const indicesData = splat.boneIndicesData;
  const weightsData = splat.boneWeightsData;
  if (!indicesData || !weightsData) {
    throw new Error("Bone textures not initialized");
  }
  for (let s = 0; s < numSplats; s++) {
    for (let j = 0; j < 4; j++) {
      const rawIdx = boneIndices[s * 4 + j];
      const targetIdx = srcToTarget ? srcToTarget[rawIdx] ?? -1 : rawIdx;
      if (targetIdx < 0 || targetIdx >= numBones) {
        indicesData[s * 4 + j] = firstIdx;
        weightsData[s * 4 + j] = 0;
      } else {
        indicesData[s * 4 + j] = firstIdx + targetIdx;
        weightsData[s * 4 + j] = boneWeights[s * 4 + j];
      }
    }
  }
  splat.syncMappedCpuInfluences(firstIdx);
  splat.markBoneTexturesDirty();
  splat.rememberBoneMapping(firstIdx, numBones, srcToTarget);
  return firstIdx;
}
function buildSplatBoneIndexList(splat, numBones, firstPaletteIdx) {
  const weights = splat.splatWeights;
  if (!weights) return new Int32Array(0);
  const used = new Uint8Array(numBones);
  const indices = splat.boneIndicesData;
  const mappedWeights = splat.boneWeightsData;
  if (!indices || !mappedWeights) return new Int32Array(0);
  for (let i = 0; i < weights.indices.length; i++) {
    if (mappedWeights[i] <= 1e-3) continue;
    const idx2 = indices[i] - firstPaletteIdx | 0;
    if (idx2 >= 0 && idx2 < numBones) used[idx2] = 1;
  }
  let count = 0;
  for (let i = 0; i < numBones; i++) if (used[i]) count++;
  const list = new Int32Array(count);
  let j = 0;
  for (let i = 0; i < numBones; i++) if (used[i]) list[j++] = i;
  return list;
}

// src/skeletal/splat-skinning.ts
var SplatSkinning = class {
  /** Splats currently driven by this skinning unit. */
  linkedSplats = /* @__PURE__ */ new Set();
  /**
   * Optional per-bone local stretch matrices (the covariance half of
   * bone-length scaling - see {@link computeBoneStretch}). When set, each
   * bone's palette entry gets this stretch folded in, the per-bone scale is
   * NOT normalized out of the palette, and linked splats render with the
   * `USE_NONRIGID_COV` shader path so Gaussian covariances follow the stretch.
   * `null` = rigid skinning (the normal path). Set via {@link setCovStretch}.
   */
  covStretch = null;
  _skeleton;
  _skeletonLibrary;
  // firstPaletteIdx[splat] - palette slot for bone i is firstIdx + i (linear, no Map lookup needed)
  _bonePaletteFirstIdx = /* @__PURE__ */ new Map();
  _boneIndexLists = /* @__PURE__ */ new Map();
  _finalBoneTransforms;
  _armatureWorldToLocal = new Mat4();
  constructor(skeleton, skeletonLibrary) {
    this._skeleton = skeleton;
    this._skeletonLibrary = skeletonLibrary;
    const n = skeleton.numBones;
    this._finalBoneTransforms = Array.from({ length: n }, () => new Mat4());
  }
  link(splat) {
    this.linkedSplats.add(splat);
  }
  unlink(splat) {
    this.linkedSplats.delete(splat);
    this._bonePaletteFirstIdx.delete(splat);
    this._boneIndexLists.delete(splat);
  }
  /**
   * Set (or clear with `null`) the per-bone covariance-stretch matrices for
   * bone-length scaling. Also flips the `USE_NONRIGID_COV` shader path on every
   * linked splat so covariances follow the stretch. Pass `null` to return to
   * rigid skinning.
   */
  setCovStretch(mats) {
    this.covStretch = mats;
    for (const splat of this.linkedSplats) splat.setNonRigidCovariance(!!mats);
  }
  /**
   * Returns `true` when at least one linked splat's bounding sphere intersects
   * the camera frustum. Used by the armature to short-circuit the per-frame
   * skinning math for off-screen characters.
   *
   * When `frustum` is missing (e.g. before the first `engine.update()`) returns `true` -
   * the conservative choice is to do the extra work rather than freeze a
   * character's pose.
   */
  anyVisible(frustum) {
    if (this.linkedSplats.size === 0) return false;
    if (!frustum) return true;
    for (const splat of this.linkedSplats) {
      if (splat.isInFrustum(frustum)) return true;
    }
    return false;
  }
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
  pushTransforms(worldTransforms, entityWorldTransform, skipPositions = false) {
    if (this.linkedSplats.size === 0) return;
    const inverseBindPose = this._skeleton.inverseBindPose;
    if (inverseBindPose.length === 0) return;
    const armatureWorldToLocal = this._armatureWorldToLocal;
    {
      const ed = entityWorldTransform.data;
      const ad = armatureWorldToLocal.data;
      const sx2 = 1 / Math.max(ed[0] * ed[0] + ed[1] * ed[1] + ed[2] * ed[2], 1e-16);
      const sy2 = 1 / Math.max(ed[4] * ed[4] + ed[5] * ed[5] + ed[6] * ed[6], 1e-16);
      const sz2 = 1 / Math.max(ed[8] * ed[8] + ed[9] * ed[9] + ed[10] * ed[10], 1e-16);
      ad[0] = ed[0] * sx2;
      ad[1] = ed[4] * sy2;
      ad[2] = ed[8] * sz2;
      ad[3] = 0;
      ad[4] = ed[1] * sx2;
      ad[5] = ed[5] * sy2;
      ad[6] = ed[9] * sz2;
      ad[7] = 0;
      ad[8] = ed[2] * sx2;
      ad[9] = ed[6] * sy2;
      ad[10] = ed[10] * sz2;
      ad[11] = 0;
      const tx = ed[12], ty = ed[13], tz = ed[14];
      ad[12] = -(ad[0] * tx + ad[4] * ty + ad[8] * tz);
      ad[13] = -(ad[1] * tx + ad[5] * ty + ad[9] * tz);
      ad[14] = -(ad[2] * tx + ad[6] * ty + ad[10] * tz);
      ad[15] = 1;
    }
    const numBones = this._skeleton.numBones;
    const finalBoneTransforms = this._finalBoneTransforms;
    for (let boneIdx = 0; boneIdx < numBones; boneIdx++) {
      const ft = finalBoneTransforms[boneIdx];
      ft.mul2(armatureWorldToLocal, worldTransforms[boneIdx]);
      const ld = ft.data;
      if (!this.covStretch) {
        const l0 = ld[0] * ld[0] + ld[1] * ld[1] + ld[2] * ld[2];
        const l1 = ld[4] * ld[4] + ld[5] * ld[5] + ld[6] * ld[6];
        const l2 = ld[8] * ld[8] + ld[9] * ld[9] + ld[10] * ld[10];
        const il0 = 1 / Math.max(Math.sqrt(l0), 1e-8);
        const il1 = 1 / Math.max(Math.sqrt(l1), 1e-8);
        const il2 = 1 / Math.max(Math.sqrt(l2), 1e-8);
        ld[0] *= il0;
        ld[1] *= il0;
        ld[2] *= il0;
        ld[4] *= il1;
        ld[5] *= il1;
        ld[6] *= il1;
        ld[8] *= il2;
        ld[9] *= il2;
        ld[10] *= il2;
      }
      if (this.covStretch) ft.mul(this.covStretch[boneIdx]);
      ft.mul(inverseBindPose[boneIdx]);
    }
    for (const splat of this.linkedSplats) {
      if (!splat.splatWeights) continue;
      if (!splat.renderingEnabled) continue;
      let firstPaletteIdx = this._bonePaletteFirstIdx.get(splat);
      if (firstPaletteIdx === void 0) {
        firstPaletteIdx = initializeSplatBoneMapping(splat, numBones, this._skeletonLibrary);
        this._bonePaletteFirstIdx.set(splat, firstPaletteIdx);
      }
      let boneIndexList = this._boneIndexLists.get(splat);
      if (!boneIndexList) {
        boneIndexList = buildSplatBoneIndexList(splat, numBones, firstPaletteIdx);
        this._boneIndexLists.set(splat, boneIndexList);
      }
      const palette = splat.transformPalette;
      if (boneIndexList.length > 0) {
        for (let j = 0; j < boneIndexList.length; j++) {
          const boneIdx = boneIndexList[j];
          palette.setTransform(firstPaletteIdx + boneIdx, finalBoneTransforms[boneIdx]);
        }
      } else {
        for (let boneIdx = 0; boneIdx < numBones; boneIdx++) {
          palette.setTransform(firstPaletteIdx + boneIdx, finalBoneTransforms[boneIdx]);
        }
      }
      const uploaded = palette.upload();
      if (uploaded) {
        if (!skipPositions) {
          splat.updatePositions(this._finalBoneTransforms);
        }
      }
    }
  }
  /** Request a re-sort on every linked splat (e.g. after a transform change). */
  requestSortAll() {
    for (const splat of this.linkedSplats) splat.requestSort();
  }
};

// src/splat/reveal-bake.ts
function buildRevealSkeleton(pos, parents, names, centre, pelvisHint = -1) {
  const n = parents.length;
  if (n === 0) return null;
  let pelvis = pelvisHint >= 0 && pelvisHint < n ? pelvisHint : -1;
  const isRevealHelper = (index) => {
    const name = names[index]?.toLowerCase() ?? "";
    return name.includes("twist") || name === "facial_c_facialroot";
  };
  for (let i = 0; pelvis < 0 && i < n && i < names.length; i++) {
    if (names[i]?.toLowerCase().includes("pelvis")) pelvis = i;
  }
  if (pelvis < 0) {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 3] - centre.x;
      const dy = pos[i * 3 + 1] - centre.y;
      const dz = pos[i * 3 + 2] - centre.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        pelvis = i;
      }
    }
  }
  const revealParents = Int32Array.from(parents);
  for (let i = 0; i < n; i++) {
    let p = revealParents[i];
    while (p >= 0 && p < n && isRevealHelper(p)) p = revealParents[p];
    revealParents[i] = p;
  }
  const children = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    if (isRevealHelper(i)) continue;
    const p = revealParents[i];
    if (p >= 0 && p < n) children[p].push(i);
  }
  const body = new Uint8Array(n);
  body[pelvis] = 1;
  const queue = [pelvis];
  for (let q = 0; q < queue.length; q++) {
    const a = queue[q];
    for (const b of children[a]) {
      if (body[b]) continue;
      body[b] = 1;
      queue.push(b);
    }
  }
  const chain = new Float32Array(n).fill(-1);
  const sources = [];
  for (let i = 0; i < n && i < names.length; i++) {
    const nm = names[i]?.toLowerCase() ?? "";
    if (body[i] && nm.includes("foot") && !nm.includes("ik")) sources.push(i);
  }
  if (sources.length === 0) {
    let low = -1;
    let lowY = Infinity;
    for (let i = 0; i < n; i++) {
      if (body[i] && pos[i * 3 + 1] < lowY) {
        lowY = pos[i * 3 + 1];
        low = i;
      }
    }
    if (low >= 0) sources.push(low);
  }
  if (sources.length > 0) {
    const dist = new Float64Array(n).fill(Infinity);
    const settled = new Uint8Array(n);
    for (const src of sources) dist[src] = 0;
    const relax2 = (a, b) => {
      if (!body[b] || settled[b]) return;
      const dx = pos[a * 3] - pos[b * 3];
      const dy = pos[a * 3 + 1] - pos[b * 3 + 1];
      const dz = pos[a * 3 + 2] - pos[b * 3 + 2];
      const nd = dist[a] + Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (nd < dist[b]) dist[b] = nd;
    };
    for (; ; ) {
      let a = -1;
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        if (!settled[i] && dist[i] < best) {
          best = dist[i];
          a = i;
        }
      }
      if (a < 0) break;
      settled[a] = 1;
      const p = revealParents[a];
      if (p >= 0 && p < n) relax2(a, p);
      for (const b of children[a]) relax2(a, b);
    }
    for (let i = 0; i < n; i++) {
      chain[i] = settled[i] ? dist[i] : -1;
    }
  }
  for (let i = 0; i < n && i < names.length; i++) {
    if (isRevealHelper(i)) chain[i] = -1;
  }
  return { pos, chain, parents: revealParents };
}
function bakeRevealDistances(out, splats, skeleton, boneRemap) {
  const { pos: bindPositions, chain: chainDistance, parents } = skeleton;
  const n = chainDistance.length;
  if (n === 0 || bindPositions.length < n * 3 || parents.length < n) return false;
  let maxChain = 0;
  for (let i = 0; i < n; i++) if (chainDistance[i] > maxChain) maxChain = chainDistance[i];
  if (!(maxChain > 0)) return false;
  const { x: rx, y: ry, z: rz, indices, weights, numSplats } = splats;
  const k = Math.floor(indices.length / numSplats);
  const incidentEdges = Array.from({ length: n }, () => []);
  const revealBone = (index) => {
    let bone = boneRemap ? boneRemap[index] ?? -1 : index;
    while (bone >= 0 && bone < n && chainDistance[bone] < 0) bone = parents[bone];
    return bone;
  };
  for (let b = 0; b < n; b++) {
    const p = parents[b];
    if (p < 0 || p >= n || chainDistance[p] < 0 || chainDistance[b] < 0) continue;
    incidentEdges[p].push(p, b);
    incidentEdges[b].push(p, b);
  }
  for (let si = 0; si < numSplats; si++) {
    let bestDistanceSq = Infinity;
    let bestPathDistance = maxChain;
    let fallbackPathDistance = maxChain;
    for (let j = 0; j < k; j++) {
      const slot = si * k + j;
      if (weights[slot] <= 1e-3) continue;
      const b = revealBone(indices[slot]);
      if (b < 0 || b >= n || chainDistance[b] < 0) continue;
      fallbackPathDistance = Math.min(fallbackPathDistance, chainDistance[b]);
      const edges = incidentEdges[b];
      for (let e = 0; e < edges.length; e += 2) {
        const a = edges[e];
        const c = edges[e + 1];
        const ax = bindPositions[a * 3];
        const ay = bindPositions[a * 3 + 1];
        const az = bindPositions[a * 3 + 2];
        const dx = bindPositions[c * 3] - ax;
        const dy = bindPositions[c * 3 + 1] - ay;
        const dz = bindPositions[c * 3 + 2] - az;
        const lengthSq = dx * dx + dy * dy + dz * dz;
        if (lengthSq <= 1e-8) continue;
        const t = Math.min(1, Math.max(
          0,
          ((rx[si] - ax) * dx + (ry[si] - ay) * dy + (rz[si] - az) * dz) / lengthSq
        ));
        const qx = ax + dx * t;
        const qy = ay + dy * t;
        const qz = az + dz * t;
        const ex = rx[si] - qx;
        const ey = ry[si] - qy;
        const ez = rz[si] - qz;
        const distanceSq = ex * ex + ey * ey + ez * ez;
        if (distanceSq < bestDistanceSq) {
          bestDistanceSq = distanceSq;
          bestPathDistance = chainDistance[a] + (chainDistance[c] - chainDistance[a]) * t;
        }
      }
    }
    out[si] = Math.min(1, Math.max(
      0,
      (bestDistanceSq < Infinity ? bestPathDistance : fallbackPathDistance) / maxChain
    ));
  }
  return true;
}

// src/armature.ts
function isPelvisName(lower) {
  return lower.includes("pelvis") || lower.replace(/^.*:/, "").replace(/^mixamorig/, "").replace(/[^a-z0-9]/g, "") === "hips";
}
var DEFAULT_ANIM_LOD_PRESET = {
  nearDist: 12,
  farDist: 24,
  nearStride: 2,
  farStride: 4
};
var Armature = class {
  /** Pivot object; all linked splats become children of this. */
  object3D;
  /** Rig data (bone count, rest translations/rotations, parents). */
  armatureData;
  /** Number of bones in the rig. */
  numBones;
  _skeleton;
  /**
   * Cap on how far one {@link update} may advance the clip, in seconds.
   * `Infinity` (the default) tracks the wall clock.
   *
   * PlayCanvas clamps a long frame to `app.maxDeltaTime` (100ms), which a
   * 30fps clip crosses three frames at once - a visible lurch. Cap it across
   * an expected stall, then restore: capping drifts behind real time, which a
   * loop hides but steady-state playback should not.
   */
  maxAnimDt = Infinity;
  /**
   * Corrective per-frame pivot translation, or `null` (the default) for none.
   * See {@link RootOffsetProvider}.
   *
   * The offset composes ON TOP of whatever {@link rootMotionMode} routing
   * produced and is measured from the base position {@link move} last set, so it
   * cannot ratchet: every frame writes an absolute position, never an increment.
   * `move` keeps owning the base placement; the provider only ever nudges.
   *
   * Used by callers that precompute a corrective root path from a clip - ground
   * snap and foot pinning being the obvious ones - and want it applied every
   * frame without fighting the base placement for ownership of the entity.
   */
  rootOffsetProvider = null;
  /**
   * Per-frame refinement of the animated pose, or `null` (the default) for
   * none. See {@link PoseModifier}.
   */
  poseModifier = null;
  /**
   * Former name of {@link poseModifier}, kept for compatibility. Same hook, same slot in the frame.
   *
   * @deprecated Use {@link poseModifier}.
   */
  get posePostProcess() {
    return this.poseModifier;
  }
  set posePostProcess(fn) {
    this.poseModifier = fn;
  }
  _currentPose;
  _snapshotPose;
  _worldTransforms = [];
  // Probe scratch. Allocated on the first probe call, never before.
  _probePose = null;
  // Set by prepareReveal; splats linked afterwards are baked as they link.
  _revealPrepared = false;
  // Shared by every splat this armature drives; see _bakeReveal.
  _revealSkeleton = null;
  _probeTransforms = [];
  _engine = null;
  _worldMatrix = new Mat4();
  _player = null;
  _skinning = null;
  _provider = null;
  _layers = /* @__PURE__ */ new Map();
  _layerTmpQ = new Quat();
  _drivenNodes = null;
  _evaluatedBones = null;
  /** {@link _evaluatedBones} with ancestors, root and pelvis, parents first. */
  _evaluatedOrder = null;
  _nodeTmpV = new Vec3();
  _nodeTmpQ = new Quat();
  /**
   * Optional override that drives the pose in place of animation.
   * Setting this to a non-null value skips animation evaluation; the
   * provider has full control of `_currentPose`. Setting back to `null`
   * resumes animation immediately. See {@link PoseProvider}.
   *
   * Replacing the provider (set non-null while another is attached)
   * fires the outgoing provider's `onDetach()` first.
   */
  get poseProvider() {
    return this._poseProvider;
  }
  set poseProvider(p) {
    if (p === this._poseProvider) return;
    const prev = this._poseProvider;
    this._poseProvider = p;
    try {
      prev?.onDetach?.();
    } catch {
    }
  }
  _poseProvider = null;
  // Rig-convention bone indices. `-2` = unresolved, `-1` = absent in rig.
  _rootBoneIndex = -2;
  _pelvisBoneIndex = -2;
  /**
   * When true, {@link update} advances the animation player (so timers,
   * crossfade, and event callbacks still fire) but skips pose evaluation
   * and the skinning push. The previous frame's pose stays on the GPU
   * palette and the splat keeps rendering at its last bone state.
   *
   * Use for dynamic animation LOD - e.g. when fps drops, set true on
   * every other (or every Nth) frame to halve the per-frame skeletal
   * cost. Cleared when fps recovers.
   */
  skipPose = false;
  /**
   * When true, {@link update} still pushes bone transforms to the GPU
   * palette (so items, hitboxes, and outlines tracking bones still move
   * correctly) but skips the CPU-side `splat.updatePositions(...)` call
   * that recomputes sort centers from the deformed mesh. The depth-sort
   * order lags one frame behind the visual pose.
   *
   * Use for alternate-frame throttling - `updatePositions` is the heavy
   * call (full center buffer re-upload to the sort worker), and most
   * frames don't visibly need a fresh sort.
   */
  skipPositions = false;
  /**
   * Update rate divider. `1` = pose evaluation runs on every {@link update}
   * call (default - one pose update per `engine.update()`).
   * Set to N>1 to advance the animation player every call but only do the
   * heavy pose-eval + skinning push every Nth call.
   *
   * `dt` from skipped frames is accumulated and passed to the next
   * evaluated frame, so animation time stays correct - only the GPU
   * palette refresh rate drops.
   *
   * Typical use: set to `2` on background characters so the per-character
   * armature cost halves while the engine still ticks at 30 Hz.
   */
  updateInterval = 1;
  _updateCounter = 0;
  _updateAccumDt = 0;
  // Pelvis-lock state.
  _lockPelvisY = false;
  // Root motion.
  _rootMotionMode = "off";
  // 'apply' mode: baseline pivot position captured on off → apply.
  _baseLocalPosition = new Vec3();
  // 'extract' mode: delta tracker for Unity-style per-frame Δ.
  _lastPelvisPos = new Vec3();
  _hasLastPelvis = false;
  _rootMotionAccumDx = 0;
  _rootMotionAccumDz = 0;
  // Scratch for the bone-space -> entity-space rotation of the pelvis offset.
  _rootMotionTmp = new Vec3();
  // Unset: follow the engine's {@link SplatEngine.legacyRootRotation}.
  _legacyRootRotation = null;
  // ── Distance-based animation LOD ───────────────────────────────────
  // Throttle skinning updates by distance from the camera: near
  // characters update every frame, far ones every Nth. `tick(dt)` still
  // advances animation time every frame (so clip timing stays correct);
  // only the expensive pose-evaluate + skinning push is skipped on
  // throttled frames, freezing the rendered pose until the next update.
  //
  // OFF BY DEFAULT - distances start at Infinity so `_lodStride()` always
  // returns 1 (full rate). Opt in per-armature via `setAnimationLod()`
  // (no-arg form pulls the engine's `animLodPreset`), or set the engine
  // preset once and call `setAnimationLod()` on each character you want
  // throttled. Player / important characters: just never opt in.
  _lodNearDist = Infinity;
  _lodFarDist = Infinity;
  _lodNearStride = 2;
  // frames-per-update between near and far
  _lodFarStride = 4;
  // frames-per-update beyond far
  _lodFrameCounter = 0;
  // ── Distance-based SORT LOD ─────────────────────────────────────────
  // Complement to animation LOD. Throttles ONLY the CPU-side sort center
  // re-upload (`splat.updatePositions`, ~88% of per-character CPU at high
  // counts) by setting `skipPositions=true` on throttled frames. The GPU
  // palette still uploads, so the visible pose is correct - only the
  // depth-sort order lags one frame.
  //
  // Composes with anim LOD: on frames where anim LOD throttles, the whole
  // block returns and sort LOD is irrelevant. On frames where anim LOD
  // evaluates, sort LOD can still decide to skip the positions push.
  // Typical setup: tight bands so even mid-distance characters skip sort
  // most frames, while pose stays at full rate.
  //
  // OFF BY DEFAULT - opt in per-armature via `setSortLod()`.
  _sortLodNearDist = Infinity;
  _sortLodFarDist = Infinity;
  _sortLodNearStride = 2;
  _sortLodFarStride = 4;
  _sortLodFrameCounter = 0;
  constructor(name, armatureData) {
    this.armatureData = armatureData;
    this.numBones = armatureData.numBones;
    this.object3D = new Group();
    this.object3D.name = name;
    this._skeleton = new Skeleton(armatureData);
    this._currentPose = new Pose(this.numBones);
    this._snapshotPose = new Pose(this.numBones);
    this._currentPose.setToBind(this._skeleton.bindT, this._skeleton.bindR);
  }
  /**
   * Drive scene-graph nodes from this armature's pose: a skinned mesh's bones,
   * index-aligned with the rig and listed parents first. Each update writes the
   * bone world transforms onto them, and the armature evaluates whenever nodes
   * are attached - it otherwise poses only while a linked splat is in view.
   * `null` detaches.
   */
  driveNodes(nodes) {
    if (nodes && nodes.length !== this.numBones) {
      throw new Error(`[Armature] driveNodes: ${nodes.length} nodes for ${this.numBones} bones`);
    }
    this._drivenNodes = nodes;
    if (nodes) this._pushPose();
  }
  /**
   * Pose only these bones (with their ancestors, the root and the pelvis) on
   * each {@link update}; every other bone keeps its last bone matrix and
   * driven-node pose. For a reader of a few bones of a large rig. `null` (the
   * default) poses every bone.
   */
  evaluateOnly(bones) {
    this._evaluatedBones = bones;
    this._applyEvaluatedBones();
  }
  _applyEvaluatedBones() {
    if (!this._player) return;
    const bones = this._evaluatedBones;
    let order = null;
    if (bones) {
      this._resolveRigIndices();
      const rig = [this._rootBoneIndex, this._pelvisBoneIndex].filter((i) => i >= 0);
      order = this._skeleton.subsetOrder([...bones, ...rig]);
    }
    this._evaluatedOrder = order;
    this._player.bones = order;
  }
  /**
   * Per-bone inverse bind-pose matrices (bind space to bone-local), for
   * load-time passes over splat weights that need each bone's joint origin in
   * the splats' rest space. Read-only.
   */
  get inverseBindPose() {
    return this._skeleton.inverseBindPose;
  }
  /** Splats currently being driven by this armature. */
  get linkedSplats() {
    if (this._skinning) return this._skinning.linkedSplats;
    return _EMPTY_SET;
  }
  /**
   * Detach the armature from its engine and remove its pivot object. Splats
   * still linked at the time of destroy are also destroyed so they stop
   * holding GPU resources alive. The armature itself is not safe to
   * reuse after this call.
   *
   * Use {@link Character.destroy} instead if you have the owning
   * {@link Character} - it disposes both the armature and its primary splat.
   */
  destroy() {
    try {
      this._poseProvider?.onDetach?.();
    } catch {
    }
    this._poseProvider = null;
    this._drivenNodes = null;
    if (this._skinning) {
      for (const splat of Array.from(this._skinning.linkedSplats)) {
        try {
          splat.destroy();
        } catch {
        }
      }
    }
    this.object3D.removeFromParent();
    this._engine = null;
    this._skinning = null;
    this._player = null;
    this._provider = null;
    this._layers.clear();
  }
  // ── Engine integration ───────────────────────────────────────────
  /**
   * Attach this armature to an engine. Required before playback. Adds the
   * armature pivot as a child of `engine.contentRoot` and wires up the
   * animation provider + splat skinning.
   */
  addToScene(engine) {
    this._engine = engine;
    engine.contentRoot.add(this.object3D);
    const provider = (name) => {
      let anim = engine.skeletalAnimationLibrary.get(name);
      if (!anim) return null;
      anim = filterAnimationForArmature(anim, this.numBones, engine.skeletonLibrary);
      engine.skeletalAnimationLibrary.set(name, anim);
      convertSkeletalAnimation(anim, engine.skeletonLibrary);
      return anim;
    };
    this._provider = provider;
    this._player = new AnimationPlayer({
      skeleton: this._skeleton,
      animationProvider: provider,
      snapshotPose: this._snapshotPose
    });
    this._skinning = new SplatSkinning(this._skeleton, engine.skeletonLibrary);
    this._applyEvaluatedBones();
    this._pushPose();
  }
  /**
   * Register a {@link Splat} to be driven by this armature.
   *
   * Reparents the splat under the armature's pivot and pushes the current
   * bone transforms so the splat appears in the correct pose immediately.
   */
  linkSplat(splat) {
    if (!this._skinning) return;
    this._skinning.link(splat);
    splat.linkedArmature = this;
    this.object3D.add(splat.object3D);
    if (this._revealPrepared || splat.revealEnabled) this._bakeReveal(splat);
    this._pushPose();
  }
  /**
   * Opt every linked splat into the reveal ahead of time - see
   * {@link Splat.setReveal}. Bakes each splat's feet-to-head distances (about
   * 10 ms per 50k splats on a desktop) and recompiles its shader once, so
   * call it after loading rather than when the reveal starts. Splats linked
   * later are baked as they link.
   */
  prepareReveal() {
    this._revealPrepared = true;
    for (const splat of this.linkedSplats) this._bakeReveal(splat);
  }
  /**
   * {@link Splat.bakeReveal} for one splat. The distances depend
   * only on the skeleton, so they are derived once and shared - a character
   * links one splat per LOD plus any variants.
   */
  _bakeReveal(splat) {
    if (splat.revealBaked) return;
    const reveal = this._revealSkeleton ?? this._buildRevealSkeleton(splat);
    if (!reveal) return;
    this._revealSkeleton = reveal;
    const remap = buildSourceBoneRemap(splat, this._skeleton.numBones, this._engine?.skeletonLibrary);
    splat.bakeReveal(reveal, remap);
  }
  /** This rig's {@link buildRevealSkeleton}, from its bind pose. */
  _buildRevealSkeleton(splat) {
    const sk = this._skeleton;
    const n = sk.numBones;
    if (n === 0) return null;
    const bind = computeBindPoseTransforms(n, sk.bindT, sk.bindR, sk.parents);
    const pos = new Float32Array(n * 3);
    const tmp = new Vec3();
    for (let i = 0; i < n; i++) {
      bind[i].getTranslation(tmp);
      pos[i * 3] = tmp.x;
      pos[i * 3 + 1] = tmp.y;
      pos[i * 3 + 2] = tmp.z;
    }
    splat.ensureCenters();
    return buildRevealSkeleton(pos, sk.parents, this.rigBoneNames, splat.localBounds.getCenter(_nodePos));
  }
  /**
   * Stop driving the given splat. The splat is not destroyed; it just no
   * longer receives bone transform updates.
   */
  unlinkSplat(splat) {
    this._skinning?.unlink(splat);
    if (splat.linkedArmature === this) {
      splat.linkedArmature = null;
    }
  }
  /**
   * Apply any combination of position, rotation, and scale to the armature
   * pivot. No sort is requested: both renderers see the pivot's world matrix
   * each frame and re-sort when the view direction in the splat's own space
   * has turned, which a translation never does. A request here would re-sort
   * an unchanged pose every frame a game places its character, and under
   * WebGL would read as a second view of the pose and bring back the full
   * centre skin.
   */
  move(position, rotation, scale) {
    if (position) {
      this._baseLocalPosition.copy(position);
      this.object3D.position.set(position.x, position.y, position.z);
    }
    if (rotation) this.object3D.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    if (scale) this.object3D.scale.set(scale.x, scale.y, scale.z);
  }
  // ── Root motion ────────────────────────────────────────────────
  /**
   * How pelvis X/Z motion is routed each frame. See {@link RootMotionMode}.
   * Default `'off'`.
   *
   * Transitions are coordinated so toggling is well-behaved:
   *
   *   - `off → apply` captures the current pivot position as the baseline.
   *     The pivot then tracks `baseline + (pelvis − bind)` each frame.
   *   - `apply → off` (or `apply → extract`) snaps the pivot back to the
   *     baseline so the apply-mode offset doesn't leak into the next mode.
   *     This is what prevents the toggle-ratchet bug.
   *   - `* → extract` resets the per-frame Δ tracker so the next Δ is `0`.
   */
  get rootMotionMode() {
    return this._rootMotionMode;
  }
  set rootMotionMode(m) {
    if (m === this._rootMotionMode) return;
    const prev = this._rootMotionMode;
    if (prev === "apply") {
      this.object3D.position.set(this._baseLocalPosition.x, this._baseLocalPosition.y, this._baseLocalPosition.z);
    }
    if (m === "apply") {
      const p = this.object3D.position;
      this._baseLocalPosition.set(p.x, p.y, p.z);
    }
    this._hasLastPelvis = false;
    this._rootMotionAccumDx = 0;
    this._rootMotionAccumDz = 0;
    this._rootMotionMode = m;
  }
  /**
   * Convenience boolean alias for {@link rootMotionMode}.
   * `true` ⇔ `'apply'`, `false` ⇔ `'off'`. To use `'extract'`, set
   * {@link rootMotionMode} directly.
   */
  get rootMotion() {
    return this._rootMotionMode === "apply";
  }
  set rootMotion(v) {
    this.rootMotionMode = v ? "apply" : "off";
  }
  /**
   * The entity position root motion applies off - see {@link rootMotionMode}.
   * Set by {@link move}. Read-only; the vector is live.
   */
  get rootMotionBase() {
    return this._baseLocalPosition;
  }
  /**
   * Return the pelvis X/Z delta accumulated since the previous call (or since
   * the armature was created / `rootMotionMode` was changed), and reset the
   * accumulator. The delta is in the pivot's parent space - feed it directly
   * to a motor's velocity input or to a physics body.
   *
   * Returns `{ dx: 0, dz: 0 }` in `'off'` or `'apply'` modes. In `'apply'`
   * mode the delta has already been written to {@link object3D}, so consumers
   * shouldn't read and re-apply it.
   */
  consumeRootMotionDelta() {
    const dx = this._rootMotionAccumDx;
    const dz = this._rootMotionAccumDz;
    this._rootMotionAccumDx = 0;
    this._rootMotionAccumDz = 0;
    return { dx, dz };
  }
  /**
   * When `true`, clamp the pelvis bone's Y translation to bind each frame.
   * Use for in-place idle / gesture captures where vertical bob would push
   * the character out of a tightly-framed thumbnail.
   */
  get lockPelvisY() {
    return this._lockPelvisY;
  }
  set lockPelvisY(v) {
    this._lockPelvisY = v;
  }
  /**
   * When `true`, the root bone's rotation is pinned to bind each frame and
   * root motion is read straight off the pelvis, as in 0.1.1: a GLB clip whose
   * root carries a yaw (every MetaHuman preset carries 180°) does not turn the
   * character. When `false`, the clip's root rotation is kept and root motion
   * is turned with it, as in the PlayCanvas build 0.3.2.
   *
   * Defaults to the engine's {@link SplatEngine.legacyRootRotation}: `true` on
   * a `SplatEngine`, `false` on a `Scene`. Assign `null` to follow the engine
   * again. `.anim` clips look the same either way; their root rotation is
   * reset at parse.
   *
   * Set it before a clip plays: changed mid-clip under root-motion `'apply'`,
   * the character jumps by twice its current pelvis offset.
   */
  get legacyRootRotation() {
    return this._legacyRootRotation ?? this._engine?.legacyRootRotation ?? true;
  }
  set legacyRootRotation(v) {
    this._legacyRootRotation = v ?? null;
  }
  // ── Playback accessors ─────────────────────────────────────────
  get isPlaying() {
    return this._player?.isPlaying ?? false;
  }
  get isFinished() {
    return this._player?.isFinished ?? false;
  }
  get paused() {
    return this._player?.paused ?? false;
  }
  set paused(v) {
    if (this._player) this._player.paused = v;
  }
  get animationTime() {
    return this._player?.animationTime ?? 0;
  }
  set animationTime(v) {
    if (this._player) this._player.animationTime = v;
  }
  get animationDuration() {
    return this._player?.animationDuration ?? 0;
  }
  /**
   * Crossfade progress in `[0, 1]`. `0` when no crossfade is active; `1`
   * once the active crossfade has fully blended into the target animation.
   */
  get crossfadeProgress() {
    return this._player?.crossfadeProgress ?? 0;
  }
  get frameRate() {
    return this._player?.frameRate ?? 30;
  }
  set frameRate(v) {
    if (this._player) this._player.frameRate = v;
  }
  /** Playback-speed multiplier (`1` = author speed). Scales how fast the
   *  active clip advances without touching its authored frame rate or
   *  crossfade timing. See {@link AnimationPlayer.playbackSpeed}. */
  get playbackSpeed() {
    return this._player?.playbackSpeed ?? 1;
  }
  set playbackSpeed(v) {
    if (this._player) this._player.playbackSpeed = v;
  }
  hasAnimation(animName) {
    return !!this._engine?.skeletalAnimationLibrary.get(animName);
  }
  /**
   * Bone names from the attached engine's skeleton library, or an empty array
   * if the armature isn't bound yet. Consumers that need bone-name lookup
   * (bone-tracked colliders, attachments, debug overlays) read from here
   * instead of reaching into private armature state.
   */
  get boneNames() {
    return this.armatureData.boneNames ?? this._engine?.skeletonLibrary?.boneNames ?? [];
  }
  /**
   * Bone names matching THIS armature's rig size. {@link boneNames} always
   * returns the 86-bone std-male list; the 441-bone facial rig has its own
   * name table (`boneNames441`). Name-keyed per-bone features (bone stretch,
   * body-part classification) must use this accessor or they silently
   * misclassify every bone on the large rig.
   */
  get rigBoneNames() {
    if (this.armatureData.boneNames) return this.armatureData.boneNames;
    const lib = this._engine?.skeletonLibrary;
    if (this.numBones === 441 && lib?.boneNames441) return lib.boneNames441;
    return lib?.boneNames ?? [];
  }
  /** The engine this armature is attached to, or `null` if not yet attached. */
  get engine() {
    return this._engine;
  }
  /** The skeleton owned by this armature (rest pose, parents, bind data). */
  get skeleton() {
    return this._skeleton;
  }
  /**
   * Live reference to the per-bone world-transform array filled in by
   * the most recent {@link update}. Same Mat4 instances are reused
   * across frames - callers may hold the array reference and re-read,
   * or call {@link getBoneWorldMatrix} for a single bone. Empty until
   * the first update.
   */
  get boneWorldMatrices() {
    return this._worldTransforms;
  }
  /** Index of the pelvis bone (a Mixamo `Hips` counts), or -1 for none. */
  get pelvisBoneIndex() {
    if (this._pelvisBoneIndex === -2 && this._engine) this._resolveRigIndices();
    return Math.max(-1, this._pelvisBoneIndex);
  }
  /**
   * Sample the world-space POSITION of selected bones at an explicit animation
   * frame time, writing `x, y, z` triples into `out` in the order the indices
   * were given. `out` must hold at least `boneIndices.length * 3` numbers; an
   * out-of-range index writes zeroes.
   *
   * This is the precompute probe. {@link Armature.update} is the wrong tool for
   * sweeping a clip: it advances time, it pushes to linked splats, and it bails
   * out before evaluating anything at all when the character is outside the
   * camera frustum - so an off-screen character cannot be measured through it.
   * This call skips culling and skinning entirely, leaves playback state
   * untouched (time, crossfade, event cursor), and can be run for every frame of
   * a clip back to back.
   *
   * The same rig-convention clamps the live path applies (pelvis X/Z to bind,
   * pelvis-Y lock, root-bone translation / scale clamp) are applied to the
   * probed pose, so sampled positions line up with rendered ones - the clip's
   * root ORIENTATION is preserved in both, so a sweep and the render agree on
   * which way the character faces. Root-motion ROUTING is deliberately
   * not run: probing must not move the entity or feed the extract accumulator.
   * {@link poseModifier} is not run either - see the note on that type.
   *
   * Positions include the pivot's current world transform, so they are in the
   * same world space {@link getBoneWorldMatrix} reports. The pelvis X/Z clamp
   * means what a sweep measures is the clip's IN-PLACE motion, whatever
   * {@link rootMotionMode} is doing to the entity live.
   *
   * Plain numbers cross the boundary on purpose: consumers can sweep a clip
   * without depending on PlayCanvas types.
   *
   * Returns `false` when the armature is not attached to a scene or no animation
   * is active.
   */
  probeBoneWorldPositions(frameTime, boneIndices, out) {
    if (!this._player) return false;
    this._resolveRigIndices();
    if (!this._probePose) this._probePose = new Pose(this.numBones);
    const pose = this._probePose;
    if (!this._player.evaluateAt(frameTime, pose)) return false;
    this._clampPoseToRigConventions(pose);
    this._skeleton.applyLocal(pose, this._worldTransform(), this._probeTransforms);
    for (let i = 0; i < boneIndices.length; i++) {
      const bi = boneIndices[i];
      const m = bi >= 0 && bi < this.numBones ? this._probeTransforms[bi] : null;
      out[i * 3] = m ? m.data[12] : 0;
      out[i * 3 + 1] = m ? m.data[13] : 0;
      out[i * 3 + 2] = m ? m.data[14] : 0;
    }
    return true;
  }
  /**
   * Evaluate the active clip at an explicit frame time into `outPose`, with no
   * crossfade and no playback-state mutation. The pose-level counterpart of
   * {@link probeBoneWorldPositions}: parent-local TRS rather than world
   * positions, for callers that want to blend toward a sampled pose (a loop
   * seam) rather than measure one.
   *
   * The rig-convention clamps are applied, matching what the live path renders.
   * Returns `false` when no animation is active.
   */
  probePose(frameTime, outPose) {
    if (!this._player) return false;
    this._resolveRigIndices();
    if (!this._player.evaluateAt(frameTime, outPose)) return false;
    this._clampPoseToRigConventions(outPose);
    return true;
  }
  /**
   * Snap any active crossfade to its terminal state (target pose fully
   * applied) on the next {@link Armature.update}. Useful when scrubbing
   * through animation frames for precompute, where the per-frame pose
   * needs to be the pure animation evaluation without crossfade blend.
   */
  endCrossfade() {
    this._player?.endCrossfade();
  }
  /**
   * Return the world-space transform of bone `boneIdx` as computed by the
   * most recent {@link Armature.update}. Returns a live reference into the
   * armature's internal array - callers must not mutate it; copy first if
   * you need to retain.
   *
   * Returns `null` if `boneIdx` is out of range, or if the bone transform
   * array has not been populated yet (no `update()` has run, or the armature
   * isn't attached to an engine).
   *
   * Used by per-bone attachments - bone-tracked colliders, weapon GLBs
   * mounted to a bone, particle emitters following a bone, etc.
   */
  getBoneWorldMatrix(boneIdx) {
    if (boneIdx < 0 || boneIdx >= this.numBones) return null;
    return this._worldTransforms[boneIdx] ?? null;
  }
  /**
   * Recompose the bone world-transform array from the current pose and entity
   * transform immediately, bypassing the frustum/LOD gates that {@link update}
   * applies. Use when you need {@link boneWorldMatrices} to reflect a fresh
   * entity transform *right now* even if the armature is off-screen - e.g. after
   * teleporting a character to a spot the camera isn't looking at and then
   * sampling its bones (building a ragdoll, snapping an attachment). No-op if the
   * armature isn't attached to a scene yet.
   */
  refreshBoneTransforms() {
    if (!this._skinning) return;
    this._skeleton.applyLocal(
      this._currentPose,
      this._worldTransform(),
      this._worldTransforms
    );
  }
  /**
   * Evaluate the playing clip and push the pose to the splats NOW, bypassing
   * every {@link update} throttle (rate divider, frustum gate, animation LOD).
   * Call after reactivating or teleporting a pooled character, so its first
   * visible frame shows the clip instead of the stale pose the throttles left
   * (often the bind pose). The full form of {@link refreshBoneTransforms},
   * which only recomposes the bone matrices from the current pose. Runs the
   * layers and {@link poseModifier} with `dt` 0. No-op with no clip or
   * before the armature has splats.
   */
  forcePoseRefresh() {
    if (!this._player || !this._skinning) return;
    this._resolveRigIndices();
    this._player.evaluate(this._currentPose);
    if (this._layers.size > 0) this._evaluateLayers(0);
    this.poseModifier?.(this._currentPose, this, 0);
    this._applyRigPostClamps();
    this._skeleton.applyLocal(this._currentPose, this._worldTransform(), this._worldTransforms);
    this._skinning.pushTransforms(this._worldTransforms, this._worldTransform());
  }
  /**
   * Name of the currently-playing animation, or `null` if no animation is
   * active. Mirrors {@link AnimationPlayer.currentAnimationName}.
   */
  get currentAnimationName() {
    return this._player?.currentAnimationName ?? null;
  }
  /**
   * Subscribe to frame-aligned {@link AnimationEvent}s on the currently-
   * playing animation. Events come from the active animation's
   * {@link Animation.events} array; the engine doesn't interpret `name` or
   * `payload` - games define their own vocabulary and route inside the
   * callback.
   *
   * Listeners are kept across animation switches; one subscription is enough
   * for the armature's lifetime. Returns an unsubscribe handle.
   */
  onAnimEvent(cb) {
    return this._player?.onAnimEvent(cb) ?? (() => {
    });
  }
  // ── Playback verbs ─────────────────────────────────────────────
  /**
   * Start playing an animation immediately (no crossfade). Restarts from
   * frame 0. Returns `false` if not registered, or if the armature isn't
   * attached to an engine yet.
   *
   * Passing `rootMotion: true` sets {@link rootMotionMode} to `'apply'`;
   * passing `false` sets it to `'off'`. For `'extract'`, set the mode
   * separately and pass `rootMotion: false` (or omit) here - the per-clip
   * flag is just a convenience shortcut for the common case.
   */
  playAnimation(animName, rootMotion = false, loop = true) {
    if (!this._player) return false;
    this.rootMotion = rootMotion;
    this._hasLastPelvis = false;
    return this._player.play(animName, { loop });
  }
  /**
   * Crossfade from the current pose to a new animation over `opts.duration`
   * seconds. Snapshots current bone poses, then blends toward the new
   * animation target. Pelvis motion stays continuous across the blend.
   *
   * `opts.rootMotion` is mapped to {@link rootMotionMode} the same way as
   * {@link playAnimation}.
   */
  crossfadeTo(animName, opts) {
    if (!this._player) return false;
    this.rootMotion = opts?.rootMotion ?? false;
    return this._player.crossfadeTo(animName, this._currentPose, opts);
  }
  // ── Animation layers ───────────────────────────────────────────
  /**
   * Play `animName` on the named overlay layer, gated to `mask`'s bone set.
   * Layers compose on top of the base animation in {@link update} - for each
   * bone in the mask, the current pose is interpolated toward the overlay's
   * pose by the layer weight.
   *
   * Creates the layer lazily on first use (allocates a per-layer
   * {@link AnimationPlayer} sharing the same skeleton and animation provider
   * as the base). Subsequent calls reuse the same player.
   */
  playLayerAnimation(layerName, animName, mask, opts) {
    if (!this._provider) return false;
    let layer = this._layers.get(layerName);
    if (!layer) {
      const snapshot = new Pose(this.numBones);
      snapshot.setToBind(this._skeleton.bindT, this._skeleton.bindR);
      const player = new AnimationPlayer({
        skeleton: this._skeleton,
        animationProvider: this._provider,
        snapshotPose: snapshot
      });
      const pose = new Pose(this.numBones);
      pose.setToBind(this._skeleton.bindT, this._skeleton.bindR);
      layer = { player, mask: mask.boneIndices, pose, snapshot, weight: opts?.weight ?? 1 };
      this._layers.set(layerName, layer);
    } else {
      layer.mask = mask.boneIndices;
      if (opts?.weight !== void 0) layer.weight = opts.weight;
      layer.fadingOut = void 0;
    }
    const loop = opts?.loop ?? true;
    const xf = opts?.crossfade ?? 0;
    return xf > 0 ? layer.player.crossfadeTo(animName, layer.pose, { duration: xf, loop }) : layer.player.play(animName, { loop });
  }
  /** Set the overlay weight for a layer in `[0, 1]`. No-op if the layer doesn't exist. */
  setLayerWeight(layerName, weight) {
    const l = this._layers.get(layerName);
    if (l) {
      l.weight = Math.max(0, Math.min(1, weight));
      l.fadingOut = void 0;
    }
  }
  /**
   * Pause or resume every active overlay layer. The base animation is
   * controlled separately via {@link paused}. Useful so a single play/pause
   * toggle in an editor or pause menu freezes the whole stack together.
   */
  setAllLayersPaused(paused) {
    for (const layer of this._layers.values()) {
      layer.player.paused = paused;
    }
  }
  /**
   * Stop and remove the named layer. With `fadeDuration > 0`, ramps the
   * layer weight to zero over `fadeDuration` seconds before tearing down.
   */
  stopLayer(layerName, fadeDuration = 0) {
    const l = this._layers.get(layerName);
    if (!l) return;
    if (fadeDuration <= 0) {
      this._layers.delete(layerName);
      return;
    }
    l.fadingOut = { from: l.weight, t: 0, duration: fadeDuration };
  }
  /** Stop with optional crossfade back to rest pose. */
  stop(fadeDuration = 0) {
    if (!this._player) return;
    if (fadeDuration > 0 && this._player.isPlaying) {
      this._player.stop(this._currentPose, fadeDuration);
      return;
    }
    this._player.stop(this._currentPose, 0);
    this._currentPose.setToBind(this._skeleton.bindT, this._skeleton.bindR);
    this._hasLastPelvis = false;
    this._pushPose();
  }
  // ── Per-frame update ───────────────────────────────────────────
  /**
   * Advance animation time by `dt` seconds, evaluate pose, and push bone
   * transforms to linked splats. Called for you by `engine.update()` unless auto-update is detached.
   */
  update(dt) {
    if (!this._player || !this._skinning) return;
    if (this._poseProvider) {
      if (!this._drivenNodes && !this._skinning.anyVisible(this._cameraFrustum())) return;
      this._poseProvider.writePose(this._currentPose, this, dt);
      this._skeleton.applyLocal(
        this._currentPose,
        this._worldTransform(),
        this._worldTransforms
      );
      this._skinning.pushTransforms(
        this._worldTransforms,
        this._worldTransform(),
        this.skipPositions
      );
      this._writeDrivenNodes();
      return;
    }
    const animDt = Math.min(dt, this.maxAnimDt);
    const { wrapped } = this._player.tick(animDt);
    if (wrapped) this._hasLastPelvis = false;
    if (this.skipPose) return;
    if (this.updateInterval > 1) {
      this._updateAccumDt += dt;
      if (++this._updateCounter < this.updateInterval) return;
      this._updateCounter = 0;
      this._updateAccumDt = 0;
    }
    const gated = !this._drivenNodes;
    const placesBody = this._rootMotionMode !== "off";
    if (gated && !placesBody && !this._skinning.anyVisible(this._cameraFrustum())) return;
    this._lodFrameCounter++;
    const stride = this._lodStride();
    if (stride > 1 && this._lodFrameCounter % stride !== 0) return;
    this._resolveRigIndices();
    const order = this._evaluatedOrder;
    this._player.evaluate(this._currentPose);
    if (this._layers.size > 0) this._evaluateLayers(animDt);
    if (this.poseModifier) this.poseModifier(this._currentPose, this, animDt);
    this._applyRigPostClamps();
    this._skeleton.applyLocal(this._currentPose, this._worldTransform(), this._worldTransforms, order);
    if (gated && placesBody && !this._skinning.anyVisible(this._cameraFrustum())) return;
    if (this._engine) this._engine.characterPoseUpdatedFrame = this._engine.frame;
    const skipPos = this.skipPositions || this._sortLodSkipThisFrame();
    this._skinning.pushTransforms(this._worldTransforms, this._worldTransform(), skipPos);
    this._writeDrivenNodes(order);
  }
  // ── Internals ─────────────────────────────────────────────────
  /**
   * Resolve named rig conventions once skeleton library is available.
   * If `boneNames` is present, looks up "root" and any name containing
   * "pelvis" (or a Mixamo-style "Hips"); otherwise falls back to bone index 0
   * as root. The rig's own names win over the scene library's.
   */
  _resolveRigIndices() {
    if (this._pelvisBoneIndex !== -2) return;
    this._rootBoneIndex = -1;
    this._pelvisBoneIndex = -1;
    const boneNames = this.armatureData.boneNames ?? this._engine?.skeletonLibrary?.boneNames;
    if (boneNames && boneNames.length > 0) {
      for (let i = 0; i < this.numBones; i++) {
        const name = boneNames[i]?.toLowerCase();
        if (!name) continue;
        if (name === "root") this._rootBoneIndex = i;
        if (this._pelvisBoneIndex < 0 && isPelvisName(name)) this._pelvisBoneIndex = i;
      }
    } else {
      this._rootBoneIndex = 0;
    }
  }
  /**
   * Advance every overlay layer's clock, crossfade and fade-out by `dt`
   * without evaluating. {@link update} does this itself; call it directly
   * when driving the pose with `update(0)` (e.g. an editor scrubbing the base
   * clip), or the layers never move.
   */
  tickLayers(dt) {
    for (const [name, layer] of this._layers) {
      layer.player.tick(dt);
      if (layer.fadingOut) {
        layer.fadingOut.t += dt;
        const k = Math.min(1, layer.fadingOut.t / layer.fadingOut.duration);
        layer.weight = layer.fadingOut.from * (1 - k);
        if (k >= 1) this._layers.delete(name);
      }
    }
  }
  /**
   * Compose overlay layers onto `_currentPose`. Each layer ticks its own
   * player, evaluates a full pose into a scratch buffer, then per masked
   * bone interpolates the current pose toward the overlay by the layer
   * weight. Runs before `_applyRigPostClamps` so pelvis/root clamps stay
   * authoritative.
   */
  _evaluateLayers(dt) {
    this.tickLayers(dt);
    const out = this._currentPose;
    const lp = out.positions, lr = out.rotations, ls = out.scales;
    const tmpQ = this._layerTmpQ;
    for (const layer of this._layers.values()) {
      layer.player.evaluate(layer.pose);
      const w = layer.weight;
      if (w <= 0) continue;
      const op = layer.pose.positions, or = layer.pose.rotations, os = layer.pose.scales;
      const mask = layer.mask;
      for (let i = 0; i < mask.length; i++) {
        const bi = mask[i];
        lp[bi].lerp(lp[bi], op[bi], w);
        tmpQ.copy(or[bi]);
        if (lr[bi].dot(tmpQ) < 0) tmpQ.mulScalar(-1);
        lr[bi].slerp(lr[bi], tmpQ, w);
        ls[bi].lerp(ls[bi], os[bi], w);
      }
    }
  }
  /**
   * Apply rig-convention rules to the freshly-evaluated pose:
   *   - root-motion routing - `'apply'` writes `baseline + (pelvis − bind)`
   *     to the pivot; `'extract'` accumulates the per-frame pelvis Δ;
   *     `'off'` does nothing.
   *   - the {@link rootOffsetProvider} correction, composed on top of whatever
   *     routing produced.
   *   - pelvis X/Z clamp to bind in bone space (always - the motion lives on
   *     the pivot / in the consumed delta, not on the bone).
   *   - pelvis-Y lock to bind (when {@link lockPelvisY} is set).
   *   - root-bone translation / scale clamp to bind.
   */
  _applyRigPostClamps() {
    const bindT = this._skeleton.bindT;
    const pose = this._currentPose;
    const pelvisIdx = this._pelvisBoneIndex;
    const off = this.rootOffsetProvider ? this.rootOffsetProvider(this._player?.animationTime ?? 0) : null;
    if (pelvisIdx >= 0) {
      const pelvisPos = pose.positions[pelvisIdx];
      if (this._rootMotionMode === "apply") {
        const base = this._baseLocalPosition;
        const o = this._pelvisOffsetToEntitySpace(
          pose,
          pelvisPos.x - bindT[pelvisIdx * 3],
          pelvisPos.z - bindT[pelvisIdx * 3 + 2]
        );
        const ox = o.x;
        const oz = o.z;
        if (off) {
          this.object3D.position.set(base.x + ox + off.x, base.y + off.y, base.z + oz + off.z);
        } else {
          const cur = this.object3D.position;
          cur.set(base.x + ox, cur.y, base.z + oz);
        }
      } else if (this._rootMotionMode === "extract") {
        if (this._hasLastPelvis) {
          const d = this._pelvisOffsetToEntitySpace(
            pose,
            pelvisPos.x - this._lastPelvisPos.x,
            pelvisPos.z - this._lastPelvisPos.z
          );
          this._rootMotionAccumDx += d.x;
          this._rootMotionAccumDz += d.z;
        }
        this._lastPelvisPos.copy(pelvisPos);
        this._hasLastPelvis = true;
      }
    }
    if (off && this._rootMotionMode !== "apply") {
      const base = this._baseLocalPosition;
      this.object3D.position.set(base.x + off.x, base.y + off.y, base.z + off.z);
    }
    this._clampPoseToRigConventions(pose);
  }
  /**
   * Take a horizontal pelvis offset measured in BONE space and return it in the
   * entity's parent space, which is where {@link consumeRootMotionDelta} and the
   * `'apply'` entity write both promise to deliver it.
   *
   * The pelvis is a child of the root bone, so its parent-local X/Z live in the
   * root's frame, not the entity's. Those two frames coincide only while the
   * root's rotation is identity - which used to be guaranteed by the root clamp
   * resetting rotation, and is no longer: a clip whose root carries a yaw (every
   * MetaHuman GLB preset carries a constant 180°) now keeps it, so the offset has
   * to be rotated to stay in the frame the contract names. Rotating by identity
   * is a no-op, so clips whose root is identity - every `.anim`, whose root
   * rotation `Animation.parse` resets - route exactly as before.
   *
   * Y is deliberately dropped on the way in: root motion is a ground-plane
   * concept here, and the caller only ever reads X/Z back out.
   *
   * Returns a reused scratch vector - read it immediately, do not retain.
   */
  _pelvisOffsetToEntitySpace(pose, x, z) {
    const out = this._rootMotionTmp.set(x, 0, z);
    const rootIdx = this._rootBoneIndex;
    if (rootIdx >= 0 && !this.legacyRootRotation) pose.rotations[rootIdx].transformVector(out, out);
    return out;
  }
  /**
   * Pelvis X/Z (and optionally Y) plus root-bone clamps - the bone-space half of
   * the rig conventions, with no routing side effects. Shared by the live update
   * and by the probes, which must not move the entity.
   *
   * The root bone is pinned to its bind TRANSLATION and to unit scale, so a clip
   * cannot slide or resize the whole character behind the pelvis clamp's back:
   * root translation would move the character in world space without ever
   * showing up in the pelvis delta that root-motion routing measures, and the
   * "in-place" guarantee this method and the probes advertise would be a lie.
   *
   * Its ROTATION is deliberately left alone. A yaw on the root is orientation,
   * not motion - it is how a clip states which way the character faces, and it
   * is constant for the whole clip in every artifact we ship (all 57 MetaHuman
   * GLB presets carry exactly 180° about Y; a `.anim`'s root is reset to
   * identity at parse, see `clearAnimRootRotation`).
   * Resetting it used to delete that statement and render preset clips facing
   * backwards. What the reset was really protecting - pelvis bone space and
   * entity space agreeing - is kept by {@link _pelvisOffsetToEntitySpace}
   * instead, which is the frame conversion the routing actually needed.
   *
   * Under {@link legacyRootRotation} (a `SplatEngine`'s default) the rotation
   * is still pinned to bind, as in 0.1.1, so existing apps keep their facing.
   */
  _clampPoseToRigConventions(pose) {
    const bindT = this._skeleton.bindT;
    const pelvisIdx = this._pelvisBoneIndex;
    const rootIdx = this._rootBoneIndex;
    if (pelvisIdx >= 0) {
      const pelvisPos = pose.positions[pelvisIdx];
      pelvisPos.x = bindT[pelvisIdx * 3];
      pelvisPos.z = bindT[pelvisIdx * 3 + 2];
      if (this._lockPelvisY) pelvisPos.y = bindT[pelvisIdx * 3 + 1];
    }
    if (rootIdx >= 0) {
      pose.positions[rootIdx].set(bindT[rootIdx * 3], bindT[rootIdx * 3 + 1], bindT[rootIdx * 3 + 2]);
      if (this.legacyRootRotation) {
        const bindR = this._skeleton.bindR;
        pose.rotations[rootIdx].set(bindR[rootIdx * 4], bindR[rootIdx * 4 + 1], bindR[rootIdx * 4 + 2], bindR[rootIdx * 4 + 3]);
      }
      pose.scales[rootIdx].set(1, 1, 1);
    }
  }
  /**
   * Apply runtime bone scaling. Each entry scales a bone's flesh + segment in
   * its own frame - `{ along, width, thickness }` (each defaulting to `1`), or
   * a bare number for uniform scale. e.g. `{ thigh_l: { along: 1.3 }, calf_l:
   * { along: 1.3 } }` → a 1.3× longer left leg; `{ upperarm_l: { width: 1.4,
   * thickness: 1.4 } }` → a beefier arm. Bones not listed stay at `1`. Pass
   * `null` to clear. Works for any bone set (limbs, spine, …); see
   * {@link computeBoneStretch} for the model. Recompute only when factors
   * change - the result is applied every frame by the skeleton + skinning.
   */
  setBoneStretch(factors) {
    if (!factors) {
      this._skeleton.lengthScale = null;
      this._skinning?.setCovStretch(null);
      return;
    }
    const { lengthScale, covStretch, any } = computeBoneStretch(
      this._skeleton,
      this.rigBoneNames,
      factors
    );
    this._skeleton.lengthScale = any ? lengthScale : null;
    this._skinning?.setCovStretch(any ? covStretch : null);
  }
  /** Push the current pose through skeleton + skinning. Called at link time. */
  _pushPose() {
    if (!this._skinning) return;
    this._skeleton.applyLocal(this._currentPose, this._worldTransform(), this._worldTransforms);
    this._skinning.pushTransforms(this._worldTransforms, this._worldTransform());
    this._writeDrivenNodes();
  }
  /**
   * World transforms onto the driven nodes, parents first so each write reads
   * an already-placed parent. Rotation is taken scale-free; each node keeps its
   * own local scale.
   */
  _writeDrivenNodes(bones) {
    const nodes = this._drivenNodes;
    if (!nodes) return;
    const count = bones ? bones.length : nodes.length;
    for (let k = 0; k < count; k++) {
      const i = bones ? bones[k] : k;
      const m = this._worldTransforms[i];
      const node = nodes[i];
      const t = m.getTranslation(this._nodeTmpV);
      const q = this._nodeTmpQ.setFromMat4(m);
      _nodeWorld.compose(_nodePos.set(t.x, t.y, t.z), _nodeQuat.set(q.x, q.y, q.z, q.w), _unitScale);
      if (node.parent) _nodeWorld.premultiply(_nodeParentInv.copy(node.parent.matrixWorld).invert());
      _nodeWorld.decompose(node.position, node.quaternion, _nodeScale);
      node.updateMatrixWorld();
    }
  }
  _cameraFrustum() {
    return this._engine?.cameraFrustum;
  }
  /**
   * The pivot's world matrix in the skeletal core's own matrix type. Refreshes
   * the three.js world matrix first, so a transform set this frame is seen
   * this frame.
   */
  _worldTransform() {
    this.object3D.updateWorldMatrix(true, false);
    return this._worldMatrix.setFromArray(this.object3D.matrixWorld.elements);
  }
  /**
   * Squared distance from the pivot's world origin to the engine camera, or
   * `null` when the engine has no camera. Drives the distance-LOD bands.
   * @internal
   */
  cameraDistanceSq() {
    const camPos = this._engine?.cameraWorldPosition;
    if (!camPos) return null;
    this.object3D.updateWorldMatrix(true, false);
    const e = this.object3D.matrixWorld.elements;
    const dx = e[12] - camPos.x;
    const dy = e[13] - camPos.y;
    const dz = e[14] - camPos.z;
    return dx * dx + dy * dy + dz * dz;
  }
  /**
   * Enable / configure distance-based animation LOD for THIS armature.
   * LOD is off by default (full rate); calling this is the opt-in.
   *
   * - **No args**: pull the engine's `animLodPreset` (set via
   *   `SplatEngine.animLodPreset`). If the engine has no preset, fall back to a
   *   built-in default (full rate ≤12 m, every-2nd ≤24 m, every-4th
   *   beyond). Typical gameplay use: set the preset once, then call
   *   `armature.setAnimationLod()` on each throttle-able character.
   * - **Partial opts**: tweak individual knobs on top of current values.
   *
   * `nearDist` / `farDist` are world-space distances (m) from the camera;
   * `nearStride` / `farStride` are frames-per-update in the mid / far
   * bands. A stride of 1 means every frame.
   */
  setAnimationLod(opts) {
    const resolved = opts ?? this._engine?.animLodPreset ?? DEFAULT_ANIM_LOD_PRESET;
    if (resolved.nearDist !== void 0) this._lodNearDist = resolved.nearDist;
    if (resolved.farDist !== void 0) this._lodFarDist = resolved.farDist;
    if (resolved.nearStride !== void 0) this._lodNearStride = Math.max(1, Math.floor(resolved.nearStride));
    if (resolved.farStride !== void 0) this._lodFarStride = Math.max(1, Math.floor(resolved.farStride));
  }
  /** Disable LOD throttling - every character animates at full rate
   *  regardless of distance (frustum cull still applies). */
  disableAnimationLod() {
    this._lodNearDist = Infinity;
    this._lodFarDist = Infinity;
  }
  /**
   * Enable / configure distance-based SORT LOD for THIS armature.
   *
   * Throttles only the CPU-side `splat.updatePositions` call (the dominant
   * cost - ~88% of per-character CPU at high counts) without freezing the
   * rendered pose. On throttled frames the GPU palette still uploads, so
   * animation looks correct; only the depth-sort order lags one frame.
   *
   * Composes with {@link setAnimationLod} - when anim LOD throttles a
   * frame, sort LOD is moot for that frame; when anim LOD evaluates, sort
   * LOD can independently decide to skip the positions push.
   *
   * Typical use: tighter near band than anim LOD (e.g. 5–10 m) so even
   * mid-distance characters skip the sort re-upload most frames.
   *
   * - **No args**: enable with a built-in default
   *   (nearDist=5, farDist=15, nearStride=2, farStride=4).
   * - **Partial opts**: tweak individual knobs on top of current values.
   */
  setSortLod(opts) {
    const defaults = { nearDist: 5, farDist: 15, nearStride: 2, farStride: 4 };
    const resolved = opts ?? defaults;
    if (resolved.nearDist !== void 0) this._sortLodNearDist = resolved.nearDist;
    if (resolved.farDist !== void 0) this._sortLodFarDist = resolved.farDist;
    if (resolved.nearStride !== void 0) this._sortLodNearStride = Math.max(1, Math.floor(resolved.nearStride));
    if (resolved.farStride !== void 0) this._sortLodFarStride = Math.max(1, Math.floor(resolved.farStride));
  }
  /** Disable sort LOD - every character does the full updatePositions
   *  every frame (still gated by `skipPositions` and anim LOD). */
  disableSortLod() {
    this._sortLodNearDist = Infinity;
    this._sortLodFarDist = Infinity;
  }
  /** Frames-per-update for this armature this frame, based on camera
   *  distance. 1 = full rate. Returns 1 when no camera is available so
   *  we never freeze a character due to missing engine state. */
  _lodStride() {
    const distSq = this.cameraDistanceSq();
    if (distSq === null) return 1;
    if (distSq >= this._lodFarDist * this._lodFarDist) return this._lodFarStride;
    if (distSq >= this._lodNearDist * this._lodNearDist) return this._lodNearStride;
    return 1;
  }
  /** True when sort LOD says "skip the CPU positions re-upload this frame".
   *  Uses the same camera-distance bands shape as anim LOD, but a separate
   *  counter so the two strides don't lock-step. */
  _sortLodSkipThisFrame() {
    const distSq = this.cameraDistanceSq();
    if (distSq === null) return false;
    let stride = 1;
    if (distSq >= this._sortLodFarDist * this._sortLodFarDist) stride = this._sortLodFarStride;
    else if (distSq >= this._sortLodNearDist * this._sortLodNearDist) stride = this._sortLodNearStride;
    if (stride <= 1) return false;
    this._sortLodFrameCounter++;
    return this._sortLodFrameCounter % stride !== 0;
  }
};
var _EMPTY_SET = /* @__PURE__ */ new Set();
var _nodeWorld = new Matrix4();
var _nodeParentInv = new Matrix4();
var _nodePos = new Vector3();
var _nodeQuat = new Quaternion();
var _nodeScale = new Vector3();
var _unitScale = new Vector3(1, 1, 1);

// src/engine.ts
import {
  ClampToEdgeWrapping,
  DataTexture,
  FloatType,
  Frustum,
  Group as Group2,
  Matrix4 as Matrix42,
  NearestFilter,
  RGBAFormat,
  Vector3 as Vector32
} from "three";
function createPointLightTexture(capacity) {
  const w = Math.max(capacity, 1);
  const texture = new DataTexture(new Float32Array(w * 2 * 4), w, 2, RGBAFormat, FloatType);
  texture.name = "lightingPointLights";
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
var SplatEngine = class _SplatEngine {
  /** Parent of every character and environment loaded through this engine. */
  contentRoot;
  /** A forced splat backend, or `null` to pick per renderer (the default). */
  backend;
  skeletonLibrary;
  /** Clips by name. Populated by {@link Animation.register} and the `Animation.load*` helpers. */
  skeletalAnimationLibrary = /* @__PURE__ */ new Map();
  lighting = { sun: null, sky: null, points: [] };
  /** Camera used for visibility gating and distance LOD. `null` disables both. */
  camera;
  /** Default animation-LOD bands for `Armature.setAnimationLod()` called with no arguments. */
  animLodPreset;
  /**
   * {@link Splat.minPixelSize} for every splat created through this engine
   * from now on: splats smaller than this many pixels on screen are skipped.
   * `0` (the default) draws all.
   */
  subPixelCull = 0;
  /**
   * Default {@link Armature.legacyRootRotation} for this engine's characters:
   * `true` pins the root bone's rotation to bind, as 0.1.1 did, so GLB clips
   * face the way they always have here; `false` keeps the clip's root
   * rotation, as the PlayCanvas build 0.3.2 does. A {@link Scene} defaults to
   * `false`. An armature's own setting wins. Read every frame, so a change
   * applies to the characters already loaded too; make it before their clips
   * play (see {@link Armature.legacyRootRotation}).
   */
  legacyRootRotation;
  /** Number of {@link SplatEngine.update} calls so far. */
  frame = 0;
  /** {@link SplatEngine.frame} of the most recent character pose evaluation. */
  characterPoseUpdatedFrame = -1;
  /**
   * Lighting uniforms shared by every splat material this engine creates.
   * Refreshed by {@link SplatEngine.syncLighting}.
   * @internal
   */
  lightingUniforms;
  _updaters = /* @__PURE__ */ new Set();
  _frustum = new Frustum();
  _projScreen = new Matrix42();
  _cameraPosition = new Vector32();
  _frustumValid = false;
  _pointLightCapacity = 1;
  _destroyed = false;
  constructor(opts) {
    this.contentRoot = new Group2();
    this.contentRoot.name = "splatEngineContent";
    opts?.scene?.add(this.contentRoot);
    this.camera = opts?.camera ?? null;
    this.backend = opts?.backend ?? null;
    this.legacyRootRotation = opts?.legacyRootRotation ?? true;
    this.skeletonLibrary = loadSkeletonLibrary();
    this.lightingUniforms = {
      uSunColor: { value: new Vector32(0, 0, 0) },
      uSunIntensity: { value: 0 },
      uAmbientColor: { value: new Vector32(1, 1, 1) },
      uPointLightCount: { value: 0 },
      uPointLightTex: { value: createPointLightTexture(this._pointLightCapacity) }
    };
  }
  get destroyed() {
    return this._destroyed;
  }
  static _shared = null;
  /**
   * The engine the loaders use when none is given: one shared skeleton
   * library, animation registry and set of lights for the whole page. Created
   * on first use, attached to no scene.
   */
  static get shared() {
    if (!_SplatEngine._shared || _SplatEngine._shared.destroyed) _SplatEngine._shared = new _SplatEngine();
    return _SplatEngine._shared;
  }
  /**
   * Advance every auto-updating character by `dt` seconds. Call once per
   * frame, before rendering.
   *
   * @param camera - Optional; replaces {@link SplatEngine.camera} when given.
   */
  update(dt, camera) {
    if (this._destroyed) return;
    if (camera) this.camera = camera;
    this.frame++;
    const cam = this.camera;
    if (cam) {
      cam.updateMatrixWorld();
      this._projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projScreen, cam.coordinateSystem, cam.reversedDepth);
      this._cameraPosition.setFromMatrixPosition(cam.matrixWorld);
      this._frustumValid = true;
    } else {
      this._frustumValid = false;
    }
    for (const fn of this._updaters) fn(dt);
  }
  /**
   * Register a per-frame callback run by {@link SplatEngine.update}.
   * @returns A function that removes it.
   * @internal
   */
  addUpdater(fn) {
    this._updaters.add(fn);
    return () => this._updaters.delete(fn);
  }
  /** @internal */
  removeUpdater(fn) {
    this._updaters.delete(fn);
  }
  /**
   * The camera frustum as of the last {@link SplatEngine.update}, or
   * `undefined` when no camera is set - callers treat that as "visible".
   * @internal
   */
  get cameraFrustum() {
    return this._frustumValid ? this._frustum : void 0;
  }
  /**
   * World-space camera position as of the last {@link SplatEngine.update}, or
   * `null` when no camera is set.
   * @internal
   */
  get cameraWorldPosition() {
    return this._frustumValid ? this._cameraPosition : null;
  }
  /**
   * Incremented whenever {@link SplatEngine.syncLighting} finds the lights
   * changed. Lets a backend skip work that depends on lighting.
   * @internal
   */
  lightingVersion = 0;
  /**
   * Copy {@link SplatEngine.lighting} into the shared uniforms. Called per
   * draw, so it only compares numbers and writes on change.
   * @internal
   */
  syncLighting() {
    const { sun, sky, points } = this.lighting;
    const u = this.lightingUniforms;
    const sunActive = !!sun && sun.enabled;
    const skyActive = !!sky && sky.enabled;
    let changed = false;
    const sunR = sunActive ? sun.color.r : 0;
    const sunG = sunActive ? sun.color.g : 0;
    const sunB = sunActive ? sun.color.b : 0;
    const sunI = sunActive ? sun.intensity : 0;
    const sunColor = u.uSunColor.value;
    if (sunColor.x !== sunR || sunColor.y !== sunG || sunColor.z !== sunB || u.uSunIntensity.value !== sunI) {
      sunColor.set(sunR, sunG, sunB);
      u.uSunIntensity.value = sunI;
      changed = true;
    }
    let ambR = 0, ambG = 0, ambB = 0;
    if (skyActive) {
      ambR = sky.color.r * sky.intensity;
      ambG = sky.color.g * sky.intensity;
      ambB = sky.color.b * sky.intensity;
    } else if (!sunActive) {
      ambR = ambG = ambB = 1;
    }
    const ambient = u.uAmbientColor.value;
    if (ambient.x !== ambR || ambient.y !== ambG || ambient.z !== ambB) {
      ambient.set(ambR, ambG, ambB);
      changed = true;
    }
    let count = 0;
    for (let i = 0; i < points.length; i++) if (points[i].enabled) count++;
    if (count > this._pointLightCapacity) {
      this._pointLightCapacity = Math.max(this._pointLightCapacity * 2, count);
      u.uPointLightTex.value.dispose();
      u.uPointLightTex.value = createPointLightTexture(this._pointLightCapacity);
      changed = true;
    }
    if (count !== u.uPointLightCount.value) {
      u.uPointLightCount.value = count;
      changed = true;
    }
    const texture = u.uPointLightTex.value;
    const data = texture.image.data;
    const row1 = this._pointLightCapacity * 4;
    let textureChanged = false;
    let w = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p.enabled) continue;
      const a = w * 4;
      const b = row1 + w * 4;
      if (data[a] !== p.position.x || data[a + 1] !== p.position.y || data[a + 2] !== p.position.z || data[a + 3] !== p.range || data[b] !== p.color.r || data[b + 1] !== p.color.g || data[b + 2] !== p.color.b || data[b + 3] !== p.intensity) {
        data[a] = p.position.x;
        data[a + 1] = p.position.y;
        data[a + 2] = p.position.z;
        data[a + 3] = p.range;
        data[b] = p.color.r;
        data[b + 1] = p.color.g;
        data[b + 2] = p.color.b;
        data[b + 3] = p.intensity;
        textureChanged = true;
      }
      w++;
    }
    if (textureChanged) {
      texture.needsUpdate = true;
      changed = true;
    }
    if (changed) this.lightingVersion++;
  }
  /**
   * Detach the engine's content from the scene and stop updating. Characters
   * and environments are not destroyed for you - destroy them first if you
   * want their GPU resources released.
   */
  dispose() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._updaters.clear();
    this.contentRoot.removeFromParent();
    this.lightingUniforms.uPointLightTex.value.dispose();
  }
};
var EngineDisposedError = class extends Error {
  constructor(what) {
    super(`${what}: the engine was disposed while the asset was loading`);
    this.name = "EngineDisposedError";
  }
};

// src/splat/packed-splats.ts
import { DataUtils } from "three";
var SH_C0 = 0.28209479177387814;
function textureSizeFor(count) {
  const width2 = Math.max(1, Math.ceil(Math.sqrt(count)));
  const height = Math.max(1, Math.ceil(count / width2));
  return { width: width2, height };
}
function packSplats(numSplats, s) {
  const { width: width2, height } = textureSizeFor(numSplats);
  const texels = width2 * height;
  const color = new Uint16Array(texels * 4);
  const transformA = new Uint32Array(texels * 4);
  const transformAFloat = new Float32Array(transformA.buffer);
  const transformB = new Uint16Array(texels * 4);
  const centers = new Float32Array(numSplats * 3);
  const toHalf = DataUtils.toHalfFloat;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < numSplats; i++) {
    const o = i * 4;
    color[o] = toHalf(s.f_dc_0[i] * SH_C0 + 0.5);
    color[o + 1] = toHalf(s.f_dc_1[i] * SH_C0 + 0.5);
    color[o + 2] = toHalf(s.f_dc_2[i] * SH_C0 + 0.5);
    color[o + 3] = toHalf(1 / (1 + Math.exp(-s.opacity[i])));
    const x = s.x[i], y = s.y[i], z = s.z[i];
    transformAFloat[o] = x;
    transformAFloat[o + 1] = y;
    transformAFloat[o + 2] = z;
    centers[i * 3] = x;
    centers[i * 3 + 1] = y;
    centers[i * 3 + 2] = z;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    let qw = s.rot_0[i], qx = s.rot_1[i], qy = s.rot_2[i], qz = s.rot_3[i];
    const len = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
    if (len === 0) {
      qx = qy = qz = 0;
      qw = 1;
    } else {
      const inv = (qw < 0 ? -1 : 1) / len;
      qx *= inv;
      qy *= inv;
      qz *= inv;
    }
    transformA[o + 3] = (toHalf(qx) | toHalf(qy) << 16) >>> 0;
    transformB[o] = toHalf(Math.exp(s.scale_0[i]));
    transformB[o + 1] = toHalf(Math.exp(s.scale_1[i]));
    transformB[o + 2] = toHalf(Math.exp(s.scale_2[i]));
    transformB[o + 3] = toHalf(qz);
  }
  if (numSplats === 0) {
    minX = minY = minZ = maxX = maxY = maxZ = 0;
  }
  return {
    numSplats,
    width: width2,
    height,
    color,
    transformA,
    transformB,
    centers,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ]
  };
}

// src/splat/importance.ts
import { DataUtils as DataUtils2 } from "three";
function bucketByCell(cellKey, n) {
  const id = /* @__PURE__ */ new Map();
  const dense = new Uint32Array(n);
  let cells = 0;
  for (let i = 0; i < n; i++) {
    const key = cellKey[i];
    let d = id.get(key);
    if (d === void 0) {
      d = cells++;
      id.set(key, d);
    }
    dense[i] = d;
  }
  const start = new Uint32Array(cells + 1);
  for (let i = 0; i < n; i++) start[dense[i] + 1]++;
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const order = new Uint32Array(n);
  const cursor = new Uint32Array(cells);
  for (let i = 0; i < n; i++) {
    const d = dense[i];
    order[start[d] + cursor[d]++] = i;
  }
  return { order, start, cells };
}
var CELL_STRIDE = 1024;
function cellKeyOf(x, y, z, minX, minY, minZ, invVoxel) {
  const cx = Math.floor((x - minX) * invVoxel);
  const cy = Math.floor((y - minY) * invVoxel);
  const cz = Math.floor((z - minZ) * invVoxel);
  return (cx * CELL_STRIDE + cy) * CELL_STRIDE + cz;
}
function cellKeysFor(centers, count, voxelSize) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  for (let i = 0, c = 0; i < count; i++, c += 3) {
    if (centers[c] < minX) minX = centers[c];
    if (centers[c + 1] < minY) minY = centers[c + 1];
    if (centers[c + 2] < minZ) minZ = centers[c + 2];
  }
  const inv = 1 / voxelSize;
  const keys = new Float64Array(count);
  for (let i = 0, c = 0; i < count; i++, c += 3) {
    keys[i] = cellKeyOf(centers[c], centers[c + 1], centers[c + 2], minX, minY, minZ, inv);
  }
  return keys;
}
function buildImportanceOrder(packed, voxelSize) {
  const n = packed.numSplats;
  const out = new Uint32Array(n);
  if (n === 0) return out;
  const { color, transformB, centers } = packed;
  const half = DataUtils2.fromHalfFloat;
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const alpha = half(color[o + 3]);
    const s0 = half(transformB[o]);
    const s1 = half(transformB[o + 1]);
    const s2 = half(transformB[o + 2]);
    const mx = s0 > s1 ? s0 > s2 ? s0 : s2 : s1 > s2 ? s1 : s2;
    const mn = s0 < s1 ? s0 < s2 ? s0 : s2 : s1 < s2 ? s1 : s2;
    score[i] = alpha * mx * (s0 + s1 + s2 - mx - mn);
  }
  const { order, start, cells } = bucketByCell(cellKeysFor(centers, n, voxelSize), n);
  let widest = 0;
  const scratch = [];
  for (let c = 0; c < cells; c++) {
    const lo = start[c];
    const hi = start[c + 1];
    const size = hi - lo;
    if (size > widest) widest = size;
    if (size < 2) continue;
    scratch.length = 0;
    for (let k = lo; k < hi; k++) scratch.push(order[k]);
    scratch.sort((a, b) => score[b] - score[a]);
    for (let k = 0; k < size; k++) order[lo + k] = scratch[k];
  }
  let w = 0;
  for (let rank = 0; rank < widest; rank++) {
    for (let c = 0; c < cells; c++) {
      const at = start[c] + rank;
      if (at < start[c + 1]) out[w++] = order[at];
    }
  }
  return out;
}

// src/splat/quality.ts
var MAX_MIN_OPACITY = 0.1;
var _quadAlphaCutoff = 8 / 255;
var _screenSizeCull = 0;
var _minOpacity = 0.05;
var _pruneRatio = 0;
var _pruneVoxelSize = 0.04;
var _depthWriteAlpha = 0;
var clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
var warnedAboutCap = false;
var SplatQuality = {
  /**
   * Alpha at which a splat's quad is allowed to end, so each one is sized to
   * the radius its own opacity actually reaches instead of to the worst case.
   * **The first knob to reach for on a weak GPU.**
   *
   * The fragment stage multiplies a gaussian falloff by the splat's opacity
   * and discards anything below 1/255, so a quad drawn out to where that
   * product is already below the cutoff spends fragments on a ring that
   * cannot put ink on the screen. Raising the cutoff shrinks every quad. What
   * it costs is a harder edge on each splat, which shows first on soft things
   * - hair, fabric, anything semi-transparent.
   *
   * Takes effect on the next frame; nothing is reloaded and nothing is lost,
   * so it is safe to drive from a frame-rate governor.
   *
   * | Value | What it is for |
   * |---|---|
   * | `1 / 255` | Exactly the behaviour before this knob existed. Changes nothing at all: below it a fragment is discarded anyway, so the quad it trims was drawing nothing. |
   * | `8 / 255` | What the Unity build ships. The conservative end. |
   * | `12 / 255` | **The default here.** |
   * | `16 / 255` | **Low-end phones, and the floor.** Still 43.7 dB overall and 34.8 dB on the face, which the Unity build calls invisible at arm's length. |
   * | above `16 / 255` | Not on this project. The Unity build measures a further -7% at 24/255, but the edges are visibly harder by then; a device that needs more should spend it on {@link SplatQuality.pruneRatio}, the renderer's pixel ratio, or a distance LOD, none of which harden every silhouette in the frame. |
   *
   * Measured on a Mali-G57 with three characters, against 8/255: 12/255 -7%,
   * 16/255 -12%, 24/255 -19%. Measured here on an Apple GPU where fragments
   * are the bottleneck, against 1/255: 8/255 -29%, 16/255 -42%, 24/255 -50%.
   * Where the main thread is the bottleneck instead - the WebGL backend with
   * animated characters - it is free but buys nothing; see the README's
   * Tuning section for which case a scene is in.
   */
  get quadAlphaCutoff() {
    return _quadAlphaCutoff;
  },
  set quadAlphaCutoff(value) {
    _quadAlphaCutoff = clamp(value, 0, 1);
  },
  /**
   * Drop splats whose projected size falls below this radius in pixels, for
   * every splat at once. `0` (the default) draws everything.
   *
   * The same test as the per-splat {@link Splat.minPixelSize}; the larger of
   * the two wins, so a global floor cannot un-cull a splat an application
   * already asked to cull. Removes distant crowd splats that cannot contribute
   * more than a fraction of a pixel.
   */
  get screenSizeCull() {
    return _screenSizeCull;
  },
  set screenSizeCull(value) {
    _screenSizeCull = Math.max(0, value);
  },
  /**
   * Peak opacity a splat must reach to be kept when a character or scene is
   * loaded. `0` keeps everything.
   *
   * A splat's alpha at its centre IS its opacity - the gaussian only falls
   * off from there - so the faintest splats in a bundle are ones that paint
   * almost nothing from any camera while still costing memory, a skinning
   * pass, a sort slot and a quad. This removes them outright, which is what
   * separates it from {@link SplatQuality.quadAlphaCutoff}: the cutoff
   * shrinks a splat's quad and saves rasterisation alone, this saves
   * everything, but it cannot half-remove one.
   *
   * **Applied during the decode of a CHARACTER bundle**, so it only affects
   * what is loaded afterwards - set it before the first `load()`, and changing
   * it later does nothing to characters already in the scene. It does not
   * touch `.ply` scenes, matching the Unity build, which applies it in the
   * skinned renderer and nowhere else: a scene's opacity distribution is a
   * different thing, and 0.05 measured as 8.7% of a character against 41.8%
   * of a 1M-splat room. {@link pruneSplats} is exported for an application
   * that wants to make the trade on a scene of its own. It also changes
   * {@link Splat.numSplats}, so an application that hands back a per-splat
   * array ({@link Splat.setSplatGroups}) must size that array from
   * `numSplats` after loading rather than from the file.
   *
   * | Value | What it is for |
   * |---|---|
   * | `0` | Keep every splat. The behaviour before this knob existed. |
   * | `1 / 255` | Free in the strict sense: provably pixel-identical, because a splat under the fragment shader's own discard cannot produce a pixel. Worth about 2% of a character. |
   * | `0.05` | **The default here, and what the Unity build ships.** Removes ~13% of a typical character for a difference of at most 11/255 on 1.3% of it - 58-62 dB, which does not read as a quality loss. |
   * | above `0.05` | Untested. Prefer {@link SplatQuality.pruneRatio} to go further: it is measured, and it thins every region by the same share instead of taking the faintest splats wherever they happen to be - which is disproportionately the face. |
   */
  get minOpacity() {
    return _minOpacity;
  },
  set minOpacity(value) {
    if (value > MAX_MIN_OPACITY && !warnedAboutCap) {
      warnedAboutCap = true;
      console.warn(
        `[splat-engine-three] SplatQuality.minOpacity is capped at ${MAX_MIN_OPACITY}; ${value} was requested and ${MAX_MIN_OPACITY} applied. Past the cap a character loses the faint splats its soft edges are made of. To go further, use pruneRatio, the renderer's pixel ratio, or a distance LOD.`
      );
    }
    _minOpacity = clamp(value, 0, MAX_MIN_OPACITY);
  },
  /**
   * Fraction of splats removed at load by voxel-local importance, on top of
   * {@link SplatQuality.minOpacity}. `0` (the default) keeps everything, `0.5`
   * drops the least-important half of every cell.
   *
   * Importance is opacity times a splat's two largest axes - the area it
   * actually paints - ranked separately inside each spatial cell so a dense
   * region loses the same share as a sparse one rather than being deleted
   * wholesale. That per-cell quota is what keeps the face: a global ranking
   * puts the many faint facial splats at the bottom and smears it. Measured on
   * the Unity build's reference character at 0.5: 25,826 of 50,267 splats
   * remain, the frame falls 24.5% on a Mali-G57, and the face holds 43.5 dB
   * where a global rank gives 37.6.
   *
   * Applied during the decode of a character bundle, like
   * {@link SplatQuality.minOpacity}, with the same scope and the same reason
   * for being off by default.
   */
  get pruneRatio() {
    return _pruneRatio;
  },
  set pruneRatio(value) {
    _pruneRatio = clamp(value, 0, 1);
  },
  /**
   * Cell size, in metres, for {@link SplatQuality.pruneRatio}'s per-voxel
   * quota.
   *
   * 4 cm gives ~19 splats per occupied cell on the Unity build's reference
   * character - small enough that the face and the jacket are ranked apart,
   * large enough that a cell has a population to rank. A tuning constant
   * rather than a per-title knob, exposed because a character authored at a
   * different scale needs a different one.
   */
  get pruneVoxelSize() {
    return _pruneVoxelSize;
  },
  set pruneVoxelSize(value) {
    _pruneVoxelSize = Math.max(1e-4, value);
  },
  /**
   * Test each splat against the depth buffer, so opaque geometry hides the
   * splats behind it. On by default.
   *
   * Unlike the Unity build, where turning this off was the single largest
   * mobile saving, this is a correctness switch here and not a performance
   * one: that build renders splats into an offscreen target and pays for the
   * test by sampling a depth texture per fragment, where this package draws
   * straight into the camera's target and gets the hardware depth test for
   * free. Turning it off makes characters draw through walls and saves
   * nothing. It is here because the behaviour is occasionally what an
   * application wants - a character deliberately drawn over the scene.
   */
  depthOcclusion: true,
  /**
   * Alpha at which a splat writes depth, so that a splat object drawn later
   * is hidden behind the solid parts of one drawn earlier. `0` (the default)
   * writes no depth: the behaviour before this setting existed.
   *
   * Every splat object is sorted and drawn on its own, so where two of them
   * overlap - a weapon in a hand, two fighters in a clinch, a character
   * behind a prop - whichever draws second paints over the other across the
   * whole overlap, whatever is really in front. The PlayCanvas build sorts
   * every splat on a layer together and does not have the problem. With this
   * on, each splat object follows its colour draw with a depth-only draw of
   * its solid parts: the fragments of single splats whose alpha (the
   * gaussian's falloff times the splat's opacity) reaches this value. An
   * object drawn after it depth-tests against that, so its parts behind the
   * first object's solid parts are hidden; its parts in front paint over it,
   * as they should. An object never tests against its own depth, so one that
   * overlaps nothing draws exactly as it did.
   *
   * `0.1`-`0.2` came closest to the PlayCanvas build in the A/B suite's
   * overlap cases (a staff through a hand). Lower, the faint edges of the
   * first object hide the second; higher, too little of a character is solid
   * enough to hide anything.
   *
   * What it costs:
   * - A second, depth-only draw of every splat object. Its quads are cut to
   *   where a splat is above this alpha, so the fragments are few; the vertex
   *   work, which under WebGL includes the skinning, is paid twice.
   * - Where the first object is faint but above this alpha, it hides the
   *   second outright instead of letting it show through: a harder edge
   *   where the two overlap.
   * - Where the first object is fainter than this alpha, the second still
   *   paints over it, as before.
   * - The alpha is taken after {@link Splat.setOpacity}, so an object fading
   *   out keeps hiding what is behind it at its cores until its opacity
   *   falls below this value. Opt a fading object out with its own
   *   {@link Splat.depthWriteAlpha} for the fade.
   * - Splats now hide whatever draws after them in depth: transparent meshes
   *   and particles behind a character, and post-processing that reads the
   *   depth buffer sees them.
   *
   * Read per frame. A splat's own {@link Splat.depthWriteAlpha} overrides it.
   */
  get depthWriteAlpha() {
    return _depthWriteAlpha;
  },
  set depthWriteAlpha(value) {
    _depthWriteAlpha = clamp(value, 0, 1);
  },
  /**
   * Collect {@link SplatQuality.timings}. Off by default.
   *
   * The CPU stages are timed with `performance.now()`, which is cheap but not
   * free at a few calls per splat per frame, and a shipping application that
   * never reads the numbers should not pay for them.
   */
  passTimings: false,
  /**
   * Per-stage cost of the last frame in which {@link SplatQuality.passTimings}
   * was on, in milliseconds, summed over every splat that ran that stage.
   *
   * These are main-thread times, which is the measurement that matters for
   * this package: under `WebGLRenderer` the per-character CPU cost - skinning
   * every centre to feed the sort, then the sort - is what limits how many
   * characters a scene can carry, and neither stage exists on the GPU
   * timeline. `skin` and `sort` are zero under `WebGPURenderer`, where both
   * happen in compute; `splatsDrawn` and `splatsTotal` are meaningful on both,
   * and differ when {@link SplatQuality.screenSizeCull} or a count LOD is
   * reducing what is submitted.
   *
   * These describe the most recent pass in which any splat drew, so read them
   * after your render call. A pass that drew no splats leaves the previous
   * numbers in place rather than zeroing them - a zero and "nothing happened"
   * would otherwise read the same, which is the mistake the Unity build's
   * equivalent made and spent a long time chasing.
   */
  timings: {
    /** CPU skinning of splat centres, i.e. `Splat.ensureCenters`. */
    skin: 0,
    /** The depth sort, where it runs on the main thread. */
    sort: 0,
    /** Uniform and buffer updates in `beforeRender`, excluding skin and sort. */
    prepare: 0,
    /** Splat instances submitted to the GPU this frame. */
    splatsDrawn: 0,
    /** Splat instances those draws could have covered at full detail. */
    splatsTotal: 0
  },
  /** Restore every knob to its default. Call when tearing the engine down. */
  resetStatics() {
    SplatQuality.quadAlphaCutoff = 8 / 255;
    SplatQuality.screenSizeCull = 0;
    SplatQuality.minOpacity = 0.05;
    SplatQuality.pruneRatio = 0;
    SplatQuality.pruneVoxelSize = 0.04;
    SplatQuality.depthOcclusion = true;
    SplatQuality.depthWriteAlpha = 0;
    SplatQuality.passTimings = false;
    resetTimings();
  }
};
function effectiveDepthWriteAlpha(splatAlpha) {
  return splatAlpha ?? SplatQuality.depthWriteAlpha;
}
function effectiveMinPixelSize(splatMinPixelSize) {
  const global = SplatQuality.screenSizeCull;
  return global > splatMinPixelSize ? global : splatMinPixelSize;
}
var pendingSkin = 0;
var contributors = /* @__PURE__ */ new Set();
function addSkinTime(ms) {
  pendingSkin += ms;
}
function resetTimings() {
  const t = SplatQuality.timings;
  t.skin = pendingSkin;
  pendingSkin = 0;
  t.sort = 0;
  t.prepare = 0;
  t.splatsDrawn = 0;
  t.splatsTotal = 0;
}
function beginFrameTimings(source) {
  if (contributors.has(source)) {
    contributors.clear();
    resetTimings();
  }
  contributors.add(source);
}

// src/splat/prune.ts
var COLUMNS = [
  "x",
  "y",
  "z",
  "scale_0",
  "scale_1",
  "scale_2",
  "rot_0",
  "rot_1",
  "rot_2",
  "rot_3",
  "f_dc_0",
  "f_dc_1",
  "f_dc_2",
  "opacity"
];
function pruneSplats(numSplats, attributes, weights, opts) {
  const minOpacity = opts?.minOpacity ?? SplatQuality.minOpacity;
  const pruneRatio = opts?.pruneRatio ?? SplatQuality.pruneRatio;
  const voxelSize = opts?.voxelSize ?? SplatQuality.pruneVoxelSize;
  const report = {
    numSplatsIn: numSplats,
    numSplatsOut: numSplats,
    droppedByOpacity: 0,
    droppedByImportance: 0,
    weights
  };
  if (numSplats === 0) return report;
  const k = influencesPerSplat(numSplats, weights);
  let count = numSplats;
  if (minOpacity > 0) {
    const kept = cullByOpacity(count, attributes, weights, k, minOpacity);
    report.droppedByOpacity = count - kept;
    count = kept;
  }
  if (pruneRatio > 0 && voxelSize > 0) {
    const kept = pruneByImportance(count, attributes, weights, k, Math.min(pruneRatio, 1), voxelSize);
    report.droppedByImportance = count - kept;
    count = kept;
  }
  report.numSplatsOut = count;
  if (weights && count !== numSplats) {
    report.weights = {
      indices: weights.indices.subarray(0, count * k),
      weights: weights.weights.subarray(0, count * k)
    };
  }
  return report;
}
function influencesPerSplat(numSplats, weights) {
  if (!weights || numSplats === 0) return 0;
  return Math.max(1, Math.floor(weights.indices.length / numSplats));
}
function cullByOpacity(numSplats, attributes, weights, influences, minOpacity) {
  if (minOpacity >= 1) return 0;
  const threshold = Math.log(minOpacity / (1 - minOpacity));
  const opacity = attributes.opacity;
  const keep = new Uint8Array(numSplats);
  let kept = 0;
  for (let i = 0; i < numSplats; i++) {
    if (opacity[i] >= threshold) {
      keep[i] = 1;
      kept++;
    }
  }
  if (kept === numSplats) return kept;
  compact(numSplats, keep, attributes, weights, influences);
  return kept;
}
function pruneByImportance(numSplats, attributes, weights, influences, ratio, voxelSize) {
  const { x, y, z, scale_0, scale_1, scale_2, opacity } = attributes;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  for (let i = 0; i < numSplats; i++) {
    if (x[i] < minX) minX = x[i];
    if (y[i] < minY) minY = y[i];
    if (z[i] < minZ) minZ = z[i];
  }
  const invVoxel = 1 / voxelSize;
  const score = new Float32Array(numSplats);
  const cellKey = new Float64Array(numSplats);
  for (let i = 0; i < numSplats; i++) {
    const s0 = Math.exp(scale_0[i]);
    const s1 = Math.exp(scale_1[i]);
    const s2 = Math.exp(scale_2[i]);
    const mx = s0 > s1 ? s0 > s2 ? s0 : s2 : s1 > s2 ? s1 : s2;
    const mn = s0 < s1 ? s0 < s2 ? s0 : s2 : s1 < s2 ? s1 : s2;
    const md = s0 + s1 + s2 - mx - mn;
    const alpha = 1 / (1 + Math.exp(-opacity[i]));
    score[i] = alpha * mx * md;
    cellKey[i] = cellKeyOf(x[i], y[i], z[i], minX, minY, minZ, invVoxel);
  }
  const { order, start, cells } = bucketByCell(cellKey, numSplats);
  const keep = new Uint8Array(numSplats).fill(1);
  let dropped = 0;
  for (let c = 0; c < cells; c++) {
    const lo = start[c];
    const hi = start[c + 1];
    const size = hi - lo;
    const dropN = Math.floor(size * ratio);
    if (dropN <= 0) continue;
    if (dropN >= size) {
      for (let k = lo; k < hi; k++) keep[order[k]] = 0;
      dropped += size;
      continue;
    }
    selectWeakest(order, score, lo, hi, dropN);
    for (let k = 0; k < dropN; k++) keep[order[lo + k]] = 0;
    dropped += dropN;
  }
  if (dropped === 0) return numSplats;
  compact(numSplats, keep, attributes, weights, influences);
  return numSplats - dropped;
}
function selectWeakest(order, score, lo, hi, k) {
  while (hi - lo > 1) {
    const mid = lo + (hi - lo >> 1);
    const a = score[order[lo]];
    const b = score[order[mid]];
    const c = score[order[hi - 1]];
    const pivot = a < b ? b < c ? b : a < c ? c : a : a < c ? a : b < c ? c : b;
    let i = lo;
    let j = hi - 1;
    while (i <= j) {
      while (score[order[i]] < pivot) i++;
      while (score[order[j]] > pivot) j--;
      if (i <= j) {
        const t = order[i];
        order[i] = order[j];
        order[j] = t;
        i++;
        j--;
      }
    }
    if (lo + k <= i && lo + k > j + 1) return;
    if (lo + k <= j + 1) hi = j + 1;
    else {
      k -= i - lo;
      lo = i;
    }
  }
}
function compact(numSplats, keep, attributes, weights, k) {
  const indices = weights?.indices;
  const values = weights?.weights;
  let w = 0;
  for (let r = 0; r < numSplats; r++) {
    if (!keep[r]) continue;
    if (w !== r) {
      for (const column of COLUMNS) attributes[column][w] = attributes[column][r];
      if (indices && values) {
        for (let j = 0; j < k; j++) {
          indices[w * k + j] = indices[r * k + j];
          values[w * k + j] = values[r * k + j];
        }
      }
    }
    w++;
  }
}

// src/splat/splat.ts
import {
  Box3,
  ClampToEdgeWrapping as ClampToEdgeWrapping3,
  DataTexture as DataTexture3,
  FloatType as FloatType3,
  HalfFloatType,
  NearestFilter as NearestFilter3,
  RedFormat,
  RGBAFormat as RGBAFormat3,
  RGBAIntegerFormat,
  Sphere as Sphere2,
  UnsignedIntType,
  Vector2 as Vector22,
  Vector3 as Vector34,
  Vector4 as Vector42
} from "three";

// src/splat/cut-groups.ts
function packCutGroups(offsets, numGroups, pivots, rotations, scales) {
  const o = new Float32Array(numGroups * 4);
  const p = new Float32Array(numGroups * 4);
  const r = new Float32Array(numGroups * 4);
  for (let g = 0; g < numGroups; g++) {
    const i = g * 4;
    o[i] = offsets[g * 3];
    o[i + 1] = offsets[g * 3 + 1];
    o[i + 2] = offsets[g * 3 + 2];
    o[i + 3] = scales ? scales[g] : 1;
    if (pivots) {
      p[i] = pivots[g * 3];
      p[i + 1] = pivots[g * 3 + 1];
      p[i + 2] = pivots[g * 3 + 2];
    }
    r[i] = rotations ? rotations[g * 4] : 0;
    r[i + 1] = rotations ? rotations[g * 4 + 1] : 1;
    r[i + 2] = rotations ? rotations[g * 4 + 2] : 0;
    r[i + 3] = rotations ? rotations[g * 4 + 3] : 0;
  }
  return { offsets: o, pivots: p, rotations: r };
}

// src/splat/reveal-look.ts
var DEFAULT_REVEAL_LOOK = Object.freeze({
  bandWidth: 0.07,
  bandHold: 0.6,
  bandMaxStretch: 2.5,
  sketchLead: 0.07,
  sketchDensity: 0.15,
  sketchScale: 0.35,
  tint: Object.freeze({ r: 0.55, g: 0.9, b: 1 }),
  tintFloor: 0.5
});
var DEFAULT_ENV_REVEAL_LOOK = Object.freeze({
  bandWidth: 0.16,
  bandHold: 0.35,
  bandMaxStretch: 2.5,
  sketchLead: 0.18,
  sketchDensity: 0.08,
  sketchScale: 0.3,
  tint: Object.freeze({ r: 0.55, g: 0.9, b: 1 }),
  tintFloor: 0.5
});
function packRevealLook(look, band, sketch, tint) {
  if (look.bandWidth !== void 0) band[0] = look.bandWidth;
  if (look.bandHold !== void 0) band[1] = look.bandHold;
  if (look.bandMaxStretch !== void 0) band[2] = look.bandMaxStretch;
  if (look.sketchLead !== void 0) sketch[0] = look.sketchLead;
  if (look.sketchDensity !== void 0) sketch[1] = look.sketchDensity;
  if (look.sketchScale !== void 0) sketch[2] = look.sketchScale;
  if (look.tint) {
    tint[0] = look.tint.r;
    tint[1] = look.tint.g;
    tint[2] = look.tint.b;
  }
  if (look.tintFloor !== void 0) tint[3] = look.tintFloor;
}

// src/splat/splat-mesh.ts
import { BufferAttribute as BufferAttribute2, BufferGeometry, Mesh, MeshBasicMaterial } from "three";

// src/splat/webgl/splat-mesh.ts
import {
  BufferAttribute,
  ColorManagement,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearTransfer,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion as Quaternion2,
  RawShaderMaterial,
  Sphere,
  Vector2,
  Vector3 as Vector33,
  Vector4
} from "three";

// src/splat/depth-sort.ts
function countingSortByDepth(centers, count, dx, dy, dz, depthMin, depthMax, order, scratch, subset) {
  if (count === 0) return;
  const bits = Math.max(10, Math.min(20, Math.round(Math.log2(count / 4))));
  const bucketCount = 1 << bits;
  if (!scratch.keys || scratch.keys.length < count) scratch.keys = new Uint32Array(count);
  if (!scratch.counts || scratch.counts.length !== bucketCount) scratch.counts = new Uint32Array(bucketCount);
  const keys = scratch.keys;
  const counts = scratch.counts;
  counts.fill(0);
  const range = depthMax - depthMin;
  const scale = range > 1e-12 ? (bucketCount - 1) / range : 0;
  const last = bucketCount - 1;
  if (subset) {
    for (let i = 0; i < count; i++) {
      const c = subset[i] * 3;
      const depth = centers[c] * dx + centers[c + 1] * dy + centers[c + 2] * dz;
      let key = (depthMax - depth) * scale | 0;
      if (key < 0) key = 0;
      else if (key > last) key = last;
      keys[i] = key;
      counts[key]++;
    }
  } else {
    for (let i = 0, c = 0; i < count; i++, c += 3) {
      const depth = centers[c] * dx + centers[c + 1] * dy + centers[c + 2] * dz;
      let key = (depthMax - depth) * scale | 0;
      if (key < 0) key = 0;
      else if (key > last) key = last;
      keys[i] = key;
      counts[key]++;
    }
  }
  for (let i = 1; i < bucketCount; i++) counts[i] += counts[i - 1];
  if (subset) {
    for (let i = count - 1; i >= 0; i--) order[--counts[keys[i]]] = subset[i];
  } else {
    for (let i = count - 1; i >= 0; i--) order[--counts[keys[i]]] = i;
  }
}
function countingSortDepths(depths, count, depthMin, depthMax, order, scratch, subset) {
  if (count === 0) return;
  const bits = Math.max(10, Math.min(20, Math.round(Math.log2(count / 4))));
  const bucketCount = 1 << bits;
  if (!scratch.keys || scratch.keys.length < count) scratch.keys = new Uint32Array(count);
  if (!scratch.counts || scratch.counts.length !== bucketCount) scratch.counts = new Uint32Array(bucketCount);
  const keys = scratch.keys;
  const counts = scratch.counts;
  counts.fill(0);
  const range = depthMax - depthMin;
  const scale = range > 1e-12 ? (bucketCount - 1) / range : 0;
  const last = bucketCount - 1;
  if (subset) {
    for (let i = 0; i < count; i++) {
      let key = (depthMax - depths[subset[i]]) * scale | 0;
      if (key < 0) key = 0;
      else if (key > last) key = last;
      keys[i] = key;
      counts[key]++;
    }
  } else {
    for (let i = 0; i < count; i++) {
      let key = (depthMax - depths[i]) * scale | 0;
      if (key < 0) key = 0;
      else if (key > last) key = last;
      keys[i] = key;
      counts[key]++;
    }
  }
  for (let i = 1; i < bucketCount; i++) counts[i] += counts[i - 1];
  if (subset) {
    for (let i = count - 1; i >= 0; i--) order[--counts[keys[i]]] = subset[i];
  } else {
    for (let i = count - 1; i >= 0; i--) order[--counts[keys[i]]] = i;
  }
}
function projectBoundsOnDirection(min, max, dx, dy, dz) {
  const depthMin = (dx >= 0 ? min[0] : max[0]) * dx + (dy >= 0 ? min[1] : max[1]) * dy + (dz >= 0 ? min[2] : max[2]) * dz;
  const depthMax = (dx >= 0 ? max[0] : min[0]) * dx + (dy >= 0 ? max[1] : min[1]) * dy + (dz >= 0 ? max[2] : min[2]) * dz;
  return { depthMin, depthMax };
}
var DepthSorter = class {
  _scratch = { keys: null, counts: null };
  /**
   * @param count - How many splats take part. With `subset`, the length of
   * the prefix of it to use; without, the splats are `[0, count)`.
   * @param subset - Splat indices to sort, for a count LOD. See
   * {@link Splat.setCountLod}.
   */
  sort(centers, count, dx, dy, dz, depthMin, depthMax, order, subset) {
    countingSortByDepth(centers, count, dx, dy, dz, depthMin, depthMax, order, this._scratch, subset);
  }
  /**
   * Sort from depths that were skinned on their own (`Splat.skinDepths`)
   * rather than from centres. `count` and `subset` mean what they do in
   * {@link DepthSorter.sort}.
   */
  sortDepths(depths, count, depthMin, depthMax, order, subset) {
    countingSortDepths(depths, count, depthMin, depthMax, order, this._scratch, subset);
  }
};
var AsyncDepthSorter = class {
  _worker;
  _pending = null;
  /** The order buffer, when it is on this side of the worker boundary. */
  _order;
  /**
   * @param centers - Flat `[x,y,z] * count`. Copied into the worker once.
   * @param onSorted - Called with each finished order and how many of its
   * entries are current. The array is only valid for the duration of the call
   * - it goes back to the worker on the next request - so copy out of it
   * before returning.
   */
  constructor(centers, count, onSorted) {
    this._order = new Uint32Array(count);
    const source = `
      const sortByDepth = (${countingSortByDepth.toString()});
      let centers = null;
      let subset = null;
      const scratch = { keys: null, counts: null };
      self.onmessage = (e) => {
        const m = e.data;
        if (m.centers) { centers = m.centers; return; }
        if (m.subset) { subset = m.subset; return; }
        const order = m.order;
        const count = m.count === undefined ? order.length : m.count;
        sortByDepth(centers, count, m.dx, m.dy, m.dz, m.depthMin, m.depthMax, order, scratch, subset);
        self.postMessage({ order, count }, [order.buffer]);
      };
    `;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    this._worker = new Worker(url, { name: "splat-depth-sort" });
    URL.revokeObjectURL(url);
    this._worker.onmessage = (e) => {
      this._order = e.data.order;
      onSorted(this._order, e.data.count);
      if (this._pending) {
        const next = this._pending;
        this._pending = null;
        this.request(next);
      }
    };
    const copy = centers.slice(0, count * 3);
    this._worker.postMessage({ centers: copy }, [copy.buffer]);
  }
  /**
   * Give the worker the importance ordering a count LOD selects from. Sent
   * once and kept there, like the centres; after this a request carries only
   * how many of its entries to use.
   */
  setSubset(subset) {
    if (!this._worker) return;
    const copy = subset.slice();
    this._worker.postMessage({ subset: copy }, [copy.buffer]);
  }
  /** True while a sort is running in the worker. */
  get busy() {
    return this._order === null;
  }
  request(req) {
    if (!this._worker) return;
    const order = this._order;
    if (!order) {
      this._pending = req;
      return;
    }
    this._order = null;
    this._worker.postMessage({ ...req, order }, [order.buffer]);
  }
  dispose() {
    this._worker?.terminate();
    this._worker = null;
    this._pending = null;
  }
};

// src/splat/color-modifier.ts
function glslTypeOf(value) {
  if (typeof value === "number") return "float";
  if (typeof value === "boolean") return "bool";
  const v = value;
  if (v && v.isVector2) return "vec2";
  if (v && (v.isVector3 || v.isColor)) return "vec3";
  if (v && v.isVector4) return "vec4";
  if (v && v.isMatrix3) return "mat3";
  if (v && v.isMatrix4) return "mat4";
  if (v && v.isTexture) return "sampler2D";
  throw new Error(`SplatColorModifier: unsupported uniform value ${String(value)}`);
}
function colorModifierGLSL(modifier) {
  const decls = Object.entries(modifier.uniforms ?? {}).map(([name, u]) => `uniform ${glslTypeOf(u.value)} ${name};`).join("\n");
  return `${decls}
${modifier.glsl ?? ""}
`;
}

// src/splat/transform-palette.ts
import { ClampToEdgeWrapping as ClampToEdgeWrapping2, DataTexture as DataTexture2, FloatType as FloatType2, NearestFilter as NearestFilter2, RGBAFormat as RGBAFormat2 } from "three";
var idx = [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14];
var PALETTE_ROW_SLOTS = 512;
var width = PALETTE_ROW_SLOTS * 3;
function createPaletteTexture(data, w, h) {
  const texture = new DataTexture2(data, w, h, RGBAFormat2, FloatType2);
  texture.name = "transformPalette";
  texture.minFilter = NearestFilter2;
  texture.magFilter = NearestFilter2;
  texture.wrapS = ClampToEdgeWrapping2;
  texture.wrapT = ClampToEdgeWrapping2;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
var TransformPalette = class {
  _texture;
  _data;
  _dirty = false;
  _nextIdx = 1;
  _identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  constructor(initialSize = 4096) {
    this._realloc(Math.ceil(initialSize / PALETTE_ROW_SLOTS));
    this._data.set(this._identity, 0);
    this.upload();
  }
  /**
   * The backing texture. Replaced when the palette grows, so read it each
   * frame rather than holding on to it.
   */
  get texture() {
    return this._texture;
  }
  /**
   * The backing array: twelve floats per slot, three row-major vec4 rows.
   * Replaced when the palette grows, like {@link TransformPalette.texture}.
   */
  get data() {
    return this._data;
  }
  /** Incremented every time {@link TransformPalette.upload} reports a change. */
  version = 0;
  /** Slots the palette can hold before it has to grow. */
  get capacity() {
    return this._data.length / 12;
  }
  _realloc(height) {
    const data = new Float32Array(width * height * 4);
    if (this._texture) {
      data.set(this._data);
      this._texture.dispose();
    }
    this._data = data;
    this._texture = createPaletteTexture(data, width, height);
    this._dirty = true;
  }
  getTransform(index, transform) {
    const dst = transform.data;
    const data = this._data;
    for (let i = 0; i < 12; ++i) {
      dst[idx[i]] = data[index * 12 + i];
    }
  }
  setTransform(index, transform) {
    const src = transform.data;
    const data = this._data;
    const base = index * 12;
    let changed = false;
    for (let i = 0; i < 12; ++i) {
      const v = src[idx[i]];
      if (data[base + i] !== v) {
        data[base + i] = v;
        changed = true;
      }
    }
    if (changed) this._dirty = true;
  }
  /** Flag the texture for re-upload if anything changed. Returns whether it did. */
  upload() {
    if (!this._dirty) return false;
    this._dirty = false;
    this._texture.needsUpdate = true;
    this.version++;
    return true;
  }
  /** Reserve `num` consecutive slots and return the index of the first. */
  alloc(num = 1) {
    const result = this._nextIdx;
    while (this._nextIdx + num > this._data.length / 12) {
      this._realloc(this._texture.image.height * 2);
    }
    this._nextIdx += num;
    return result;
  }
  free(num = 1) {
    this._nextIdx -= num;
  }
  dispose() {
    this._texture.dispose();
  }
};

// src/splat/webgl/shaders.ts
var lightingChunk = (
  /* glsl */
  `
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uAmbientColor;
uniform int uPointLightCount;
uniform highp sampler2D uPointLightTex;

// Baked splat colour is multiplied by this. With no lights it is exactly 1.
vec3 computeLitFactor(vec3 worldCenter) {
    vec3 lit = uAmbientColor + uSunColor * uSunIntensity;
    for (int i = 0; i < uPointLightCount; i++) {
        vec4 posRange = texelFetch(uPointLightTex, ivec2(i, 0), 0);
        vec4 colorInt = texelFetch(uPointLightTex, ivec2(i, 1), 0);
        vec3 toLight = posRange.xyz - worldCenter;
        float dist = length(toLight);
        float range = posRange.w;
        if (dist >= range) continue;
        float t = dist / range;
        float atten = 1.0 - t * t;
        atten = atten * atten;
        lit += colorInt.rgb * colorInt.w * atten;
    }
    return lit;
}
`
);
var skinningChunk = (
  /* glsl */
  `
uniform highp sampler2D transformPalette;

#ifdef USE_BONE_BLENDING
uniform highp sampler2D boneIndices;
uniform highp sampler2D boneWeights;
#endif

#ifdef USE_VARIANT_MASK
uniform highp sampler2D splatGroupIds;
uniform highp sampler2D splatVariantMask;

bool isSplatHiddenByVariantMask(ivec2 splatUV) {
    float gidF = texelFetch(splatGroupIds, splatUV, 0).r;
    int gid = int(gidF + 0.5);
    float bit = texelFetch(splatVariantMask, ivec2(gid, 0), 0).r;
    return bit < 0.5;
}
#endif

bool isReasonablePaletteTransform(mat4 t) {
    mat3 lin = mat3(t);
    vec3 s = vec3(length(lin[0]), length(lin[1]), length(lin[2]));
    // Reject only when EVERY column is near-zero (a truly empty palette slot).
    // Linear-blend skinning of two very different bone rotations produces a
    // candy-wrapper matrix with one short column; that is still a valid
    // mid-rotation transform. Requiring all columns to pass would collapse
    // joint-spanning splats (notably the neck) back to the bind pose.
    return any(greaterThan(s, vec3(1e-4)));
}

mat4 readTransformFromPalette(uint paletteIndex) {
    if (paletteIndex == 0u) {
        return mat4(1.0);
    }

    int u = int(paletteIndex % ${PALETTE_ROW_SLOTS}u) * 3;
    int v = int(paletteIndex / ${PALETTE_ROW_SLOTS}u);

    mat4 t;
    t[0] = texelFetch(transformPalette, ivec2(u, v), 0);
    t[1] = texelFetch(transformPalette, ivec2(u + 1, v), 0);
    t[2] = texelFetch(transformPalette, ivec2(u + 2, v), 0);
    t[3] = vec4(0.0, 0.0, 0.0, 1.0);

    mat4 result = transpose(t);
    if (!isReasonablePaletteTransform(result)) {
        return mat4(1.0);
    }
    return result;
}

mat4 getSplatPaletteTransform(ivec2 splatUV) {
    #ifdef USE_BONE_BLENDING
    vec4 boneIdxVec = texelFetch(boneIndices, splatUV, 0);
    vec4 boneWeightVec = texelFetch(boneWeights, splatUV, 0);
    float totalWeight = dot(boneWeightVec, vec4(1.0));
    if (totalWeight > 0.001) {
        mat4 blended = mat4(0.0);
        for (int i = 0; i < 4; i++) {
            float w = boneWeightVec[i];
            if (w > 0.001) {
                uint idx = uint(boneIdxVec[i] + 0.5);
                blended += readTransformFromPalette(idx) * w;
            }
        }
        mat4 result = blended / totalWeight;
        if (isReasonablePaletteTransform(result)) {
            return result;
        }
    }
    #endif

    return mat4(1.0);
}

vec4 mat3ToQuatXYZW(mat3 R) {
    vec4 q;
    float trace = R[0][0] + R[1][1] + R[2][2];
    if (trace > 0.0) {
        float s = sqrt(trace + 1.0) * 2.0;
        q.w = 0.25 * s;
        q.x = (R[1][2] - R[2][1]) / s;
        q.y = (R[2][0] - R[0][2]) / s;
        q.z = (R[0][1] - R[1][0]) / s;
    } else if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) {
        float s = sqrt(1.0 + R[0][0] - R[1][1] - R[2][2]) * 2.0;
        q.w = (R[1][2] - R[2][1]) / s;
        q.x = 0.25 * s;
        q.y = (R[1][0] + R[0][1]) / s;
        q.z = (R[2][0] + R[0][2]) / s;
    } else if (R[1][1] > R[2][2]) {
        float s = sqrt(1.0 + R[1][1] - R[0][0] - R[2][2]) * 2.0;
        q.w = (R[2][0] - R[0][2]) / s;
        q.x = (R[1][0] + R[0][1]) / s;
        q.y = 0.25 * s;
        q.z = (R[2][1] + R[1][2]) / s;
    } else {
        float s = sqrt(1.0 + R[2][2] - R[0][0] - R[1][1]) * 2.0;
        q.w = (R[0][1] - R[1][0]) / s;
        q.x = (R[2][0] + R[0][2]) / s;
        q.y = (R[2][1] + R[1][2]) / s;
        q.z = 0.25 * s;
    }
    return q;
}
`
);
var relightChunk = (
  /* glsl */
  `
#ifdef USE_RELIGHT
uniform mediump sampler2D uRelightTex;        // rgb = lighting, a = proxy coverage
uniform mediump sampler2D uRelightShadowTex;  // r = shadow visibility, g = coverage
uniform mat4 uRelightVP;     // the view-projection the texture was rendered with
uniform vec4 uRelightParams; // xy = 1/size, z = 1/referenceLuminance, w = 1 when valid
uniform float uRelightStrength;
uniform vec3 uRelightTint;
uniform float uRelightAmbient;
uniform float uRelightShadowStrength;
uniform float uRelightFlipY;
uniform float uRelightDebug;

void applyRelight(vec3 worldCenter, inout vec4 color) {
    float strength = clamp(uRelightStrength, 0.0, 1.0);
    float shadowStrength = clamp(uRelightShadowStrength, 0.0, 1.0);
    bool debug = uRelightDebug > 0.5;
    bool debugVis = uRelightDebug > 1.5;
    if (!debug && strength <= 0.0 && shadowStrength <= 0.0) return;

    if (uRelightParams.w <= 0.0) {
        if (debug) { color.rgb = vec3(1.0, 0.0, 1.0); color.a = 1.0; }
        return;
    }

    vec4 clipPos = uRelightVP * vec4(worldCenter, 1.0);
    if (clipPos.w <= 0.0) {
        if (debug) { color.rgb = vec3(1.0, 1.0, 0.0); color.a = 1.0; }
        return;
    }

    vec2 uv = clipPos.xy / clipPos.w * 0.5 + 0.5;
    if (uRelightFlipY > 0.5) uv.y = 1.0 - uv.y;

    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        if (debug) { color.rgb = vec3(1.0, 0.0, 0.0); color.a = 1.0; }
        return;
    }

    if (debugVis) {
        vec2 dv = textureLod(uRelightShadowTex, uv, 0.0).rg;
        color.rgb = dv.g > 0.0 ? vec3(clamp(dv.r, 0.0, 1.0)) : vec3(1.0, 0.0, 1.0);
        color.a = 1.0;
        return;
    }

    vec4 s = textureLod(uRelightTex, uv, 0.0);

    if (debug) {
        if (s.a > 0.0) {
            color.rgb = s.rgb;
        } else {
            vec2 mirrored = vec2(uv.x, 1.0 - uv.y);
            color.rgb = textureLod(uRelightTex, mirrored, 0.0).a > 0.0
                ? vec3(1.0, 0.5, 0.0)
                : vec3(0.0, 0.0, 1.0);
        }
        color.a = 1.0;
        return;
    }

    if (strength > 0.0) {
        float mask = clamp(s.a, 0.0, 1.0);
        vec3 lighting = max(s.rgb * uRelightParams.z, vec3(uRelightAmbient)) * uRelightTint;
        color.rgb = mix(color.rgb, color.rgb * lighting, strength * mask);
    }

    if (shadowStrength > 0.0) {
        vec2 v = textureLod(uRelightShadowTex, uv, 0.0).rg;
        color.rgb *= mix(1.0, clamp(v.r, 0.0, 1.0), shadowStrength * clamp(v.g, 0.0, 1.0));
    }
}
#endif
`
);
var effectsChunk = (
  /* glsl */
  `
#ifdef USE_REVEAL
#ifdef USE_BONE_BLENDING
uniform highp sampler2D splatRevealDistanceTex;
#endif
uniform vec4 uRevealBand;   // x width, y hold, z max stretch
uniform vec4 uRevealSketch; // x lead, y density, z dot scale
uniform vec4 uRevealTint;   // rgb tint, a luminance floor

// Per-splat distance along the skeleton, feet (0) to head (1).
float splatRevealDistance(ivec2 splatUV) {
    #ifdef USE_BONE_BLENDING
    return texelFetch(splatRevealDistanceTex, splatUV, 0).r;
    #else
    return 1.0;
    #endif
}

// Signed distance behind the moving front.
float splatRevealX(ivec2 splatUV, float reveal) {
    float front = mix(-uRevealBand.x, 1.0 + uRevealBand.x, reveal);
    return front - splatRevealDistance(splatUV);
}

// Bright edge colour derived from the splat's own colour.
vec3 splatRevealHot(vec3 base) {
    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
    vec3 tint = uRevealTint.rgb;
    float floorLuma = max(uRevealTint.a, 1e-4);
    float luma = dot(base, LUMA);
    vec3 hot = clamp(mix(vec3(luma), base, 2.2) * 1.9, 0.0, 1.0);
    hot = mix(hot, tint * max(luma, 0.35) * 2.0, 0.3);
    hot = clamp(hot, 0.0, 1.0);
    float lift = clamp((floorLuma - dot(hot, LUMA)) / floorLuma, 0.0, 1.0);
    return mix(hot, tint, lift);
}

// Stable sparse dots just ahead of the front.
float splatRevealSketch(vec3 rest, float x) {
    float lead = uRevealSketch.x;
    if (x >= 0.0 || x < -lead) return 0.0;
    float h = fract(sin(dot(rest, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    if (h > uRevealSketch.y) return 0.0;
    return smoothstep(-lead, -lead * 0.7, x);
}

void splatRevealApply(ivec2 splatUV, vec3 rest, float reveal, bool inverse, inout vec4 color) {
    float x = splatRevealX(splatUV, reveal);
    float bandWidth = uRevealBand.x;
    vec3 base = clamp(color.rgb, 0.0, 1.0);
    vec3 hot = splatRevealHot(base);
    if (inverse) {
        if (x < 0.0) return;
        float band = 1.0 - smoothstep(0.0, bandWidth, x);
        color.rgb = mix(base, hot, band);
        color.a = band * 0.95;
        return;
    }
    if (x >= 0.0) {
        float band = 1.0 - smoothstep(bandWidth * uRevealBand.y, bandWidth, x);
        color.rgb = mix(base, hot, band);
        color.a = max(color.a, band * 0.95);
    } else {
        float sketch = splatRevealSketch(rest, x);
        color.rgb = hot;
        color.a = sketch;
    }
}

// Ahead of the front draws small (only the sketch subset has alpha there);
// inside the band, elongated splats are squashed so the edge stays a stroke.
vec3 splatRevealScale(ivec2 splatUV, float reveal, bool inverse, vec3 scale) {
    float x = splatRevealX(splatUV, reveal);
    if (inverse) {
        if (x >= 0.0 && x < uRevealBand.x) {
            float m = min(scale.x, min(scale.y, scale.z));
            scale = min(scale, vec3(m * uRevealBand.z));
        }
    } else if (reveal < 1.0) {
        if (x < 0.0) {
            scale *= uRevealSketch.z;
        } else if (x < uRevealBand.x) {
            float m = min(scale.x, min(scale.y, scale.z));
            scale = min(scale, vec3(m * uRevealBand.z));
        }
    }
    return scale;
}
#endif

#ifdef USE_GROUP_OFFSET
uniform highp sampler2D splatGroupOffsets; // xyz = model-space offset, w = piece scale
uniform highp sampler2D splatGroupPivots;  // xyz = pivot (model space)
uniform highp sampler2D splatGroupRots;    // xyz = unit axis, w = angle (rad) at cut 1

int getGroupId(ivec2 splatUV) { return int(texelFetch(splatGroupIds, splatUV, 0).r + 0.5); }

// Rotate p about pivot by angle around a unit axis (Rodrigues).
vec3 cutRotate(vec3 p, vec3 pivot, vec3 axis, float angle) {
    vec3 v = p - pivot;
    float c = cos(angle), s = sin(angle);
    return pivot + v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

// Each piece turns and scales about its pivot, then slides by its offset, all
// eased by the cut amount. Mirrors applyGroupCutCpu (cut-groups.ts).
vec3 applyGroupCut(ivec2 splatUV, vec3 center, float amount) {
    int gid = getGroupId(splatUV);
    vec4 offS = texelFetch(splatGroupOffsets, ivec2(gid, 0), 0);
    vec3 pivot = texelFetch(splatGroupPivots, ivec2(gid, 0), 0).xyz;
    vec4 rot = texelFetch(splatGroupRots, ivec2(gid, 0), 0);
    vec3 rel = cutRotate(center, pivot, rot.xyz, rot.w * amount) - pivot;
    rel *= mix(1.0, offS.w, amount);
    return pivot + rel + offS.xyz * amount;
}

// The same turn as a quaternion (xyzw), applied to each gaussian's own
// orientation so a piece turns rigidly rather than just moving its centres.
vec4 getGroupRotQuat(ivec2 splatUV, float amount) {
    vec4 rot = texelFetch(splatGroupRots, ivec2(getGroupId(splatUV), 0), 0);
    float a = rot.w * amount * 0.5;
    return vec4(rot.xyz * sin(a), cos(a));
}
#endif
`
);
function splatVertexGLSL(colorModifier = "") {
  return SPLAT_VERTEX_HEAD + colorModifier + SPLAT_VERTEX_MAIN;
}
var SPLAT_VERTEX_HEAD = (
  /* glsl */
  `
precision highp float;
precision highp int;
precision highp usampler2D;

// Quad corner in [-1, 1].
in vec3 position;
// Index of the splat this instance draws; instances arrive back-to-front.
in uint splatOrder;

uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;

uniform highp usampler2D tTransformA;
uniform highp sampler2D tTransformB;
uniform highp sampler2D tColor;
uniform int uTexWidth;

// Drawing-buffer size in pixels.
uniform vec2 uViewport;
uniform float uMinPixelSize;
// 1 / the alpha a splat's quad is allowed to end at. Carried as the reciprocal
// so the historic 1/255 cutoff arrives as exactly 255.0 and the two
// expressions below reduce, bit for bit, to what they were before the cutoff
// was a setting at all. See SplatQuality.quadAlphaCutoff.
uniform float uAlphaCutoffScale;
#ifdef DEPTH_ONLY
// 1 / SplatQuality.depthWriteAlpha: the depth write sizes its quads to that alpha.
uniform float uDepthCutoffScale;
#endif
// World rotation (xyzw) and scale of the splat object.
uniform vec4 uModelRotation;
uniform vec3 uModelScale;
// rgb tint colour, a tint amount.
uniform vec4 uTint;
// x contrast, y saturation.
uniform vec2 uGrade;
// x opacity, y reveal amount, z reveal inverse, w cut amount.
uniform vec4 uEffects;
// 1 when the render target expects linear colour, 0 when it is display-referred.
uniform float uOutputLinear;

out mediump vec2 gaussianUV;
out mediump vec4 gaussianColor;

${lightingChunk}
${skinningChunk}
${relightChunk}
${effectsChunk}
`
);
var SPLAT_VERTEX_MAIN = (
  /* glsl */
  `

const vec4 discardVec = vec4(0.0, 0.0, 2.0, 1.0);

mat3 quatToMat3(vec4 R) {
    vec4 R2 = R + R;
    float X = R2.x * R.w;
    vec4 Y = R2.y * R;
    vec4 Z = R2.z * R;
    float W = R2.w * R.w;
    return mat3(
        1.0 - Z.z - W, Y.z + X, Y.w - Z.x,
        Y.z - X, 1.0 - Y.y - W, Z.w + Y.x,
        Y.w + Z.x, Z.w - Y.x, 1.0 - Y.y - Z.z
    );
}

vec4 quatMul(vec4 a, vec4 b) {
    return vec4(
        a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
        a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
    );
}

void computeCovariance(vec4 rotation, vec3 scale, out vec3 covA, out vec3 covB) {
    mat3 rot = quatToMat3(rotation);
    mat3 M = transpose(mat3(
        scale.x * rot[0],
        scale.y * rot[1],
        scale.z * rot[2]
    ));
    covA = vec3(dot(M[0], M[0]), dot(M[0], M[1]), dot(M[0], M[2]));
    covB = vec3(dot(M[1], M[1]), dot(M[1], M[2]), dot(M[2], M[2]));
}

vec3 sRGBToLinear(vec3 c) {
    return mix(
        pow(c * 0.9478672986 + vec3(0.0521327014), vec3(2.4)),
        c * 0.0773993808,
        vec3(lessThanEqual(c, vec3(0.04045)))
    );
}

void main(void) {
    ivec2 splatUV = ivec2(int(splatOrder % uint(uTexWidth)), int(splatOrder / uint(uTexWidth)));
    uvec4 tA = texelFetch(tTransformA, splatUV, 0);
    vec4 tB = texelFetch(tTransformB, splatUV, 0);

    vec3 modelCenter = uintBitsToFloat(tA.xyz);
    vec3 packedRot = vec3(unpackHalf2x16(tA.w), tB.w);
    // xyzw, with w recovered: quaternions are stored on the w >= 0 hemisphere.
    vec4 srcRotation = vec4(packedRot, sqrt(max(0.0, 1.0 - dot(packedRot, packedRot))));
    vec3 srcScale = tB.xyz;

    // ---- Skin, then lift to world space --------------------------------
    mat4 palette = getSplatPaletteTransform(splatUV);
    vec3 modelDeformed = (palette * vec4(modelCenter, 1.0)).xyz;
    #ifdef USE_GROUP_OFFSET
    modelDeformed = applyGroupCut(splatUV, modelDeformed, uEffects.w);
    srcRotation = quatMul(getGroupRotQuat(splatUV, uEffects.w), srcRotation);
    #endif
    vec3 worldCenter = (modelMatrix * vec4(modelDeformed, 1.0)).xyz;

    vec4 worldRotation = quatMul(uModelRotation, srcRotation);
    if (worldRotation.w < 0.0) worldRotation = -worldRotation;
    vec3 worldScale = uModelScale * srcScale;

    #ifdef USE_BONE_BLENDING
    {
        // The full world-space skinning rotation comes from modelMatrix * palette;
        // the palette's own scale is deliberately dropped (rigid skinning).
        mat3 lin = mat3(modelMatrix * palette);
        vec3 s = vec3(length(lin[0]), length(lin[1]), length(lin[2]));
        if (s.x > 1e-5 && s.y > 1e-5 && s.z > 1e-5) {
            mat3 rot = mat3(lin[0] / s.x, lin[1] / s.y, lin[2] / s.z);
            vec4 composed = normalize(quatMul(mat3ToQuatXYZW(rot), srcRotation));
            if (composed.w < 0.0) composed = -composed;
            worldRotation = composed;
        }
        #ifdef USE_NONRIGID_COV
        // Bone-length scaling: the palette keeps its per-axis scale and the
        // gaussian stretches with the bone.
        worldScale *= s;
        #endif
    }
    #endif

    #ifdef USE_VARIANT_MASK
    if (isSplatHiddenByVariantMask(splatUV)) {
        gl_Position = discardVec;
        return;
    }
    #endif

    #ifdef USE_REVEAL
    worldScale = splatRevealScale(splatUV, uEffects.y, uEffects.z > 0.5, worldScale);
    #endif

    // ---- Project the centre --------------------------------------------
    bool ortho = projectionMatrix[3][3] == 1.0;
    vec4 centerView = viewMatrix * vec4(worldCenter, 1.0);
    if (!ortho && centerView.z > 0.0) {
        gl_Position = discardVec;
        return;
    }
    vec4 centerProj = projectionMatrix * centerView;
    centerProj.z = clamp(centerProj.z, -abs(centerProj.w), abs(centerProj.w));

    // ---- Project the covariance to a screen-space ellipse ----------------
    vec3 covA, covB;
    computeCovariance(worldRotation.wxyz, worldScale, covA, covB);
    mat3 Vrk = mat3(
        covA.x, covA.y, covA.z,
        covA.y, covB.x, covB.y,
        covA.z, covB.y, covB.z
    );

    float focal = uViewport.x * projectionMatrix[0][0];
    vec3 v = centerView.xyz;
    vec3 vp = ortho ? vec3(0.0, 0.0, 1.0) : v;
    float J1 = focal / vp.z;
    vec2 J2 = -J1 / vp.z * vp.xy;
    mat3 J = mat3(
        J1, 0.0, J2.x,
        0.0, J1, J2.y,
        0.0, 0.0, 0.0
    );
    mat3 W = transpose(mat3(viewMatrix));
    mat3 T = W * J;
    mat3 cov = transpose(T) * Vrk * T;

    #ifdef USE_ANTIALIAS
    float detOrig = cov[0][0] * cov[1][1] - cov[0][1] * cov[0][1];
    float detBlur = (cov[0][0] + 0.3) * (cov[1][1] + 0.3) - cov[0][1] * cov[0][1];
    float aaFactor = sqrt(max(detOrig / detBlur, 0.0));
    #endif

    float diagonal1 = cov[0][0] + 0.3;
    float offDiagonal = cov[0][1];
    float diagonal2 = cov[1][1] + 0.3;
    float mid = 0.5 * (diagonal1 + diagonal2);
    float radius = length(vec2((diagonal1 - diagonal2) / 2.0, offDiagonal));
    float lambda1 = mid + radius;
    float lambda2 = max(mid - radius, 0.1);

    float vmin = min(1024.0, min(uViewport.x, uViewport.y));
    float l1 = 2.0 * min(sqrt(2.0 * lambda1), vmin);
    float l2 = 2.0 * min(sqrt(2.0 * lambda2), vmin);
    if (max(l1, l2) < uMinPixelSize) {
        gl_Position = discardVec;
        return;
    }

    // Cull splats whose ellipse lies wholly off-screen.
    vec2 c = centerProj.ww / uViewport;
    if (any(greaterThan(abs(centerProj.xy) - vec2(max(l1, l2)) * c, centerProj.ww))) {
        gl_Position = discardVec;
        return;
    }

    vec2 diagonalVector = normalize(vec2(offDiagonal, lambda1 - diagonal1));
    vec2 v1 = l1 * diagonalVector;
    vec2 v2 = l2 * vec2(diagonalVector.y, -diagonalVector.x);
    vec2 cornerUV = position.xy;
    vec2 offset = (cornerUV.x * v1 + cornerUV.y * v2) * c;

    // ---- Colour -----------------------------------------------------------
    vec4 clr = texelFetch(tColor, splatUV, 0);
    #ifdef USE_ANTIALIAS
    clr.a *= aaFactor;
    #endif

    clr.rgb *= computeLitFactor(worldCenter);
    // Tint amount >= 0 mixes toward the tint colour; < 0 multiplies by it,
    // with strength -a (Splat.setTintMultiply).
    if (uTint.a >= 0.0) {
        clr.rgb = mix(clr.rgb, uTint.rgb, clamp(uTint.a, 0.0, 1.0));
    } else {
        clr.rgb = mix(clr.rgb, clr.rgb * uTint.rgb, min(-uTint.a, 1.0));
    }
    #ifdef USE_RELIGHT
    applyRelight(worldCenter, clr);
    #endif
    // Identity grade is a true no-op: skipping it keeps HDR splat colours unclamped.
    if (uGrade.x != 1.0 || uGrade.y != 1.0) {
        clr.rgb = (clr.rgb - 0.5) * uGrade.x + 0.5;
        float luma = dot(clr.rgb, vec3(0.2126, 0.7152, 0.0722));
        clr.rgb = mix(vec3(luma), clr.rgb, uGrade.y);
        clr.rgb = clamp(clr.rgb, 0.0, 1.0);
    }
    #ifdef USE_REVEAL
    if (uEffects.y < 1.0 || uEffects.z > 0.5) {
        splatRevealApply(splatUV, modelCenter, uEffects.y, uEffects.z > 0.5, clr);
    }
    #endif
    clr.a *= uEffects.x;
    #ifdef USE_COLOR_MODIFIER
    modifySplatColor(worldCenter, modelDeformed, modelCenter, splatOrder, clr);
    #endif

    // A splat whose peak alpha is already under the cutoff cannot put a
    // fragment on screen: its own quad would be empty.
    #ifdef DEPTH_ONLY
    float alphaOverCutoff = clr.a * uDepthCutoffScale;
    #else
    float alphaOverCutoff = clr.a * uAlphaCutoffScale;
    #endif
    if (alphaOverCutoff <= 1.0) {
        gl_Position = discardVec;
        return;
    }

    // Shrink the quad to where the gaussian is still above the cutoff: fewer
    // fragments. At a cutoff of 1/255 the pixels are identical, since below
    // that frag() discards anyway; above it, this is the trade the setting
    // exists to make.
    float clip = min(1.0, sqrt(log(alphaOverCutoff)) * 0.5);
    offset *= clip;

    gl_Position = centerProj + vec4(offset, 0.0, 0.0);
    gaussianUV = cornerUV * clip;

    vec3 rgb = max(clr.rgb, 0.0);
    if (uOutputLinear > 0.5) rgb = sRGBToLinear(rgb);
    gaussianColor = vec4(rgb, clr.a);
}
`
);
var SPLAT_FRAGMENT_GLSL = (
  /* glsl */
  `
precision highp float;

in mediump vec2 gaussianUV;
in mediump vec4 gaussianColor;

layout(location = 0) out highp vec4 fragColor;

#ifdef DEPTH_ONLY
// SplatQuality.depthWriteAlpha: the alpha at which a fragment writes depth.
uniform float uDepthAlpha;
#endif

const float EXP4 = exp(-4.0);
const float INV_EXP4 = 1.0 / (1.0 - EXP4);

// exp(-4x) rescaled to hit exactly 0 at the quad edge (x = 1).
float normExp(float x) {
    return (exp(x * -4.0) - EXP4) * INV_EXP4;
}

void main(void) {
    mediump float A = dot(gaussianUV, gaussianUV);
    if (A > 1.0) {
        discard;
    }
    mediump float alpha = normExp(A) * gaussianColor.a;
    #ifdef DEPTH_ONLY
    if (alpha < uDepthAlpha) {
        discard;
    }
    fragColor = vec4(0.0);
    #else
    if (alpha < 1.0 / 255.0) {
        discard;
    }
    // Premultiplied.
    fragColor = vec4(gaussianColor.rgb * alpha, alpha);
    #endif
}
`
);

// src/splat/webgl/splat-mesh.ts
var _position = new Vector33();
var _quaternion = new Quaternion2();
var _scale3 = new Vector33();
var _viewport = new Vector4();
var RELIGHT_UNIFORMS = [
  "uRelightTex",
  "uRelightShadowTex",
  "uRelightVP",
  "uRelightParams",
  "uRelightStrength",
  "uRelightTint",
  "uRelightAmbient",
  "uRelightShadowStrength",
  "uRelightFlipY",
  "uRelightDebug"
];
var MANY_VIEWS_RELEASE = 8;
var WebGLSplatImpl = class {
  geometry;
  material;
  depthMaterial;
  /** The depth sort runs on the CPU, so it needs CPU-side centres. */
  needsCpuCenters = true;
  _host;
  _splat;
  _engine;
  _order;
  _syncSorter;
  _asyncSorter;
  _sortedVersion = -1;
  // How many sorts the pose now on screen has needed, and whether the pose
  // before it needed more than one: see _sortFor.
  _sortsThisPose = 0;
  _manyViews = false;
  _singleViewPoses = 0;
  _sortRequested = true;
  _lastDx = NaN;
  _lastDy = NaN;
  _lastDz = NaN;
  /** The importance ordering the worker already holds, if any. */
  _sentSubset = null;
  /** Names of the colour hook's uniforms currently on the material. */
  _hookUniforms = [];
  /**
   * @param asyncSort - Sort in a worker and keep drawing the previous order
   * meanwhile. Right for large static splats; wrong for skinned ones, whose
   * order would lag the pose.
   */
  constructor(host, splat, engine, asyncSort) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const order = new InstancedBufferAttribute(new Uint32Array(splat.numSplats), 1);
    order.setUsage(DynamicDrawUsage);
    geometry.setAttribute("splatOrder", order);
    geometry.boundingSphere = new Sphere();
    const lighting = engine.lightingUniforms;
    const material = new RawShaderMaterial({
      name: "SplatMaterial",
      glslVersion: GLSL3,
      vertexShader: splatVertexGLSL(),
      fragmentShader: SPLAT_FRAGMENT_GLSL,
      uniforms: {
        tTransformA: { value: splat.transformATexture },
        tTransformB: { value: splat.transformBTexture },
        tColor: { value: splat.colorTexture },
        uTexWidth: { value: splat.packed.width },
        uViewport: { value: new Vector2(1, 1) },
        uMinPixelSize: { value: 0 },
        uAlphaCutoffScale: { value: 255 },
        uModelRotation: { value: new Vector4(0, 0, 0, 1) },
        uModelScale: { value: new Vector33(1, 1, 1) },
        uTint: { value: splat.tint },
        uGrade: { value: splat.grade },
        uEffects: { value: splat.effects },
        uOutputLinear: { value: 0 },
        transformPalette: { value: splat.transformPalette.texture },
        boneIndices: { value: splat.boneIndicesTexture ?? null },
        boneWeights: { value: splat.boneWeightsTexture ?? null },
        splatGroupIds: { value: null },
        splatVariantMask: { value: null },
        splatRevealDistanceTex: { value: null },
        uRevealBand: { value: splat.revealBand },
        uRevealSketch: { value: splat.revealSketch },
        uRevealTint: { value: splat.revealTint },
        splatGroupOffsets: { value: null },
        splatGroupPivots: { value: null },
        splatGroupRots: { value: null },
        // Shared objects: one write in the engine reaches every splat material.
        uSunColor: lighting.uSunColor,
        uSunIntensity: lighting.uSunIntensity,
        uAmbientColor: lighting.uAmbientColor,
        uPointLightCount: lighting.uPointLightCount,
        uPointLightTex: lighting.uPointLightTex
      },
      // The ellipse axes can mirror the quad, so its winding is not fixed.
      side: DoubleSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor
    });
    material.uniforms.uDepthCutoffScale = { value: 0 };
    material.uniforms.uDepthAlpha = { value: 2 };
    const depth = new RawShaderMaterial({
      name: "SplatDepthWrite",
      glslVersion: GLSL3,
      vertexShader: material.vertexShader,
      fragmentShader: SPLAT_FRAGMENT_GLSL,
      uniforms: material.uniforms,
      side: DoubleSide,
      // Drawn in the transparent list, straight after the colour draw.
      transparent: true,
      depthTest: true,
      depthWrite: true,
      colorWrite: false,
      blending: NoBlending
    });
    this.geometry = geometry;
    this.material = material;
    this.depthMaterial = depth;
    this._host = host;
    this._splat = splat;
    this._engine = engine;
    this._order = order;
    if (asyncSort) {
      this._syncSorter = null;
      geometry.instanceCount = 0;
      this._asyncSorter = new AsyncDepthSorter(splat.centers, splat.numSplats, (sorted, count) => {
        order.array.set(sorted);
        order.needsUpdate = true;
        geometry.instanceCount = count;
      });
    } else {
      this._asyncSorter = null;
      this._syncSorter = new DepthSorter();
      geometry.instanceCount = splat.numSplats;
    }
    this.syncDefines();
    this.syncBounds();
  }
  /** True while a worker sort is in flight (always false for synchronous sorting). */
  get sortPending() {
    return this._asyncSorter ? this._asyncSorter.busy || this.geometry.instanceCount === 0 : false;
  }
  /** Force a re-sort on the next render even if the view direction is unchanged. */
  requestSort() {
    this._sortRequested = true;
  }
  /** Rebuild the shader variant after a feature toggle on the splat. */
  syncDefines() {
    const splat = this._splat;
    const defines = {};
    if (splat.splatWeights) defines.USE_BONE_BLENDING = "";
    if (splat.variantMaskEnabled) defines.USE_VARIANT_MASK = "";
    if (splat.nonRigidCovariance) defines.USE_NONRIGID_COV = "";
    if (splat.antiAlias) defines.USE_ANTIALIAS = "";
    if (splat.revealEnabled) defines.USE_REVEAL = "";
    if (splat.cutEnabled && splat.variantMaskEnabled) defines.USE_GROUP_OFFSET = "";
    if (splat.relightBinding) defines.USE_RELIGHT = "";
    const u = this.material.uniforms;
    for (const name of this._hookUniforms) delete u[name];
    this._hookUniforms = [];
    const modifier = splat.colorModifier;
    let hook = "";
    if (modifier?.glsl) {
      defines.USE_COLOR_MODIFIER = "";
      hook = colorModifierGLSL(modifier);
      for (const [name, uniform] of Object.entries(modifier.uniforms ?? {})) {
        u[name] = uniform;
        this._hookUniforms.push(name);
      }
    }
    this.material.vertexShader = splatVertexGLSL(hook);
    this.syncRelight();
    this.material.defines = defines;
    this.material.needsUpdate = true;
    const depth = this.depthMaterial;
    depth.vertexShader = this.material.vertexShader;
    depth.defines = { ...defines, DEPTH_ONLY: "" };
    depth.needsUpdate = true;
  }
  /** Point the relight uniforms at the splat's current binding. */
  syncRelight() {
    const binding = this._splat.relightBinding;
    const u = this.material.uniforms;
    if (!binding) {
      for (const name of RELIGHT_UNIFORMS) delete u[name];
      return;
    }
    u.uRelightTex = { get value() {
      return binding.texture;
    } };
    u.uRelightShadowTex = { get value() {
      return binding.shadowTexture ?? binding.texture;
    } };
    u.uRelightVP = { value: binding.viewProjection };
    u.uRelightParams = { value: binding.params };
    u.uRelightStrength = { get value() {
      return binding.strength;
    } };
    u.uRelightTint = { value: binding.tint };
    u.uRelightAmbient = { get value() {
      return binding.ambient;
    } };
    u.uRelightShadowStrength = { get value() {
      return binding.shadowStrength;
    } };
    u.uRelightFlipY = { get value() {
      return binding.flipY;
    } };
    u.uRelightDebug = { get value() {
      return binding.debug;
    } };
  }
  /** The bone textures are the splat's own; flagging them is all there is to do. */
  syncBoneData() {
    const splat = this._splat;
    if (splat.boneIndicesTexture) splat.boneIndicesTexture.needsUpdate = true;
    if (splat.boneWeightsTexture) splat.boneWeightsTexture.needsUpdate = true;
  }
  /** Group ids live in the splat's own texture, which it flags itself. */
  syncVariantGroups() {
  }
  /** Refresh the culling sphere from the splat's current local bounds. */
  syncBounds() {
    const box = this._splat.localBounds;
    box.getBoundingSphere(this.geometry.boundingSphere);
  }
  beforeRender(renderer, camera) {
    const tEntered = SplatQuality.passTimings ? performance.now() : 0;
    const gl = renderer;
    const splat = this._splat;
    const u = this.material.uniforms;
    gl.getCurrentViewport(_viewport);
    u.uViewport.value.set(_viewport.z, _viewport.w);
    const target = gl.getRenderTarget();
    const outputColorSpace = target ? target.texture.colorSpace : gl.outputColorSpace;
    u.uOutputLinear.value = ColorManagement.getTransfer(outputColorSpace) === LinearTransfer ? 1 : 0;
    this._host.matrixWorld.decompose(_position, _quaternion, _scale3);
    u.uModelRotation.value.set(_quaternion.x, _quaternion.y, _quaternion.z, _quaternion.w);
    u.uModelScale.value.copy(_scale3);
    u.uMinPixelSize.value = effectiveMinPixelSize(splat.minPixelSize);
    u.uAlphaCutoffScale.value = 1 / Math.max(1 / 65535, SplatQuality.quadAlphaCutoff);
    u.transformPalette.value = splat.transformPalette.texture;
    u.splatGroupIds.value = splat.groupIdsTexture ?? null;
    u.splatVariantMask.value = splat.variantMaskTexture ?? null;
    u.splatRevealDistanceTex.value = splat.revealDistanceTexture ?? null;
    u.splatGroupOffsets.value = splat.groupOffsetsTexture ?? null;
    u.splatGroupPivots.value = splat.groupPivotsTexture ?? null;
    u.splatGroupRots.value = splat.groupRotsTexture ?? null;
    if (this.material.depthTest !== SplatQuality.depthOcclusion) {
      this.material.depthTest = SplatQuality.depthOcclusion;
      this.depthMaterial.depthTest = SplatQuality.depthOcclusion;
    }
    const depthAlpha = effectiveDepthWriteAlpha(splat.depthWriteAlpha);
    u.uDepthCutoffScale.value = depthAlpha > 0 ? 1 / depthAlpha : 0;
    u.uDepthAlpha.value = depthAlpha > 0 ? depthAlpha : 2;
    this._engine.syncLighting();
    if (!SplatQuality.passTimings) {
      this._sortFor(camera);
      return;
    }
    beginFrameTimings(this);
    const t = SplatQuality.timings;
    const tPrepared = performance.now();
    t.prepare += tPrepared - tEntered;
    const skinMs = this._sortFor(camera);
    t.skin += skinMs;
    t.sort += performance.now() - tPrepared - skinMs;
    t.splatsDrawn += this.geometry.instanceCount;
    t.splatsTotal += splat.numSplats;
  }
  /** Sort for `camera` if anything changed. Returns the milliseconds of it spent skinning depths, when timing is on. */
  _sortFor(camera) {
    const splat = this._splat;
    const count = splat.activeSplatCount;
    if (count === 0) return 0;
    const ce = camera.matrixWorld.elements;
    const fx = -ce[8], fy = -ce[9], fz = -ce[10];
    const me = this._host.matrixWorld.elements;
    const dx = me[0] * fx + me[1] * fy + me[2] * fz;
    const dy = me[4] * fx + me[5] * fy + me[6] * fz;
    const dz = me[8] * fx + me[9] * fy + me[10] * fz;
    const dirChanged = dx !== this._lastDx || dy !== this._lastDy || dz !== this._lastDz;
    const dataChanged = splat.centersVersion !== this._sortedVersion;
    if (!dirChanged && !dataChanged && !this._sortRequested) return 0;
    if (dataChanged) {
      if (this._sortsThisPose > 1) {
        this._manyViews = true;
        this._singleViewPoses = 0;
      } else if (this._manyViews && ++this._singleViewPoses >= MANY_VIEWS_RELEASE) {
        this._manyViews = false;
      }
      this._sortsThisPose = 0;
    }
    this._sortsThisPose++;
    if (splat.centersStale && (this._manyViews || this._sortsThisPose > 1)) splat.ensureCenters();
    this._lastDx = dx;
    this._lastDy = dy;
    this._lastDz = dz;
    this._sortedVersion = splat.centersVersion;
    this._sortRequested = false;
    const box = splat.localBounds;
    const { depthMin, depthMax } = projectBoundsOnDirection(
      [box.min.x, box.min.y, box.min.z],
      [box.max.x, box.max.y, box.max.z],
      dx,
      dy,
      dz
    );
    const subset = splat.countLodActive ? splat.importanceOrder : null;
    if (this._asyncSorter) {
      if (subset && subset !== this._sentSubset) {
        this._sentSubset = subset;
        this._asyncSorter.setSubset(subset);
      }
      this._asyncSorter.request({ dx, dy, dz, depthMin, depthMax, count });
      return 0;
    }
    let skinMs = 0;
    if (splat.centersStale) {
      const t0 = SplatQuality.passTimings ? performance.now() : 0;
      const depths = splat.skinDepths(dx, dy, dz);
      if (SplatQuality.passTimings) skinMs = performance.now() - t0;
      this._syncSorter.sortDepths(
        depths,
        count,
        splat.depthsMin,
        splat.depthsMax,
        this._order.array,
        subset
      );
    } else {
      this._syncSorter.sort(
        splat.rawCenters,
        count,
        dx,
        dy,
        dz,
        depthMin,
        depthMax,
        this._order.array,
        subset
      );
    }
    this._order.needsUpdate = true;
    this.geometry.instanceCount = count;
    return skinMs;
  }
  dispose() {
    this._asyncSorter?.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.depthMaterial.dispose();
  }
};

// src/splat/webgl/backend.ts
var WebGLSplatBackend = class {
  createImpl(host, splat, engine, asyncSort) {
    return new WebGLSplatImpl(host, splat, engine, asyncSort);
  }
};

// src/splat/splat-mesh.ts
var PLACEHOLDER_GEOMETRY = new BufferGeometry();
PLACEHOLDER_GEOMETRY.setAttribute("position", new BufferAttribute2(new Float32Array(9), 3));
var PLACEHOLDER_MATERIAL = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
var webglBackend = new WebGLSplatBackend();
var webgpuBackend = null;
var warned = /* @__PURE__ */ new Set();
function warnOnce(message) {
  if (warned.has(message)) return;
  warned.add(message);
  console.error(`[splat-engine-three] ${message}`);
}
function registerWebGPUBackend(backend) {
  webgpuBackend = backend;
}
function backendFor(renderer) {
  const r = renderer;
  if (r.isWebGPURenderer !== true) return webglBackend;
  if (r.backend?.isWebGPUBackend !== true) {
    warnOnce(
      "WebGPURenderer is running on its WebGL2 fallback, which has no compute shaders, so splats cannot be drawn. Use THREE.WebGLRenderer on devices without WebGPU."
    );
    return null;
  }
  if (!webgpuBackend) {
    warnOnce(
      "Splats are being drawn by a WebGPURenderer, but the WebGPU backend is not loaded. Import from '@viggle/splat-engine-three/webgpu' instead of '@viggle/splat-engine-three'."
    );
    return null;
  }
  return webgpuBackend;
}
var SplatMesh = class extends Mesh {
  /** Type flag, in the three.js manner. */
  isSplatMesh = true;
  /** The splat this mesh draws: its data, tint, grade and render options. */
  splat;
  _engine;
  _asyncSort;
  _impl = null;
  /** Set by the first of this frame's two draws, which prepared it, for the second. */
  _prepared = false;
  /**
   * @param asyncSort - See {@link SplatBackend.createImpl}.
   * @internal Construct a {@link Splat} instead; it creates its own mesh.
   */
  constructor(splat, engine, asyncSort) {
    super(PLACEHOLDER_GEOMETRY, PLACEHOLDER_MATERIAL);
    this.name = "splat";
    this.splat = splat;
    this._engine = engine;
    this._asyncSort = asyncSort;
    this.frustumCulled = false;
    if (engine.backend) this._attach(engine.backend);
  }
  _attach(backend) {
    const impl = backend.createImpl(this, this.splat, this._engine, this._asyncSort);
    this._impl = impl;
    const quad = impl.geometry.index.count;
    impl.geometry.addGroup(0, quad, 0);
    impl.geometry.addGroup(0, quad, 1);
    this.geometry = impl.geometry;
    this.material = impl.material;
    this.frustumCulled = true;
  }
  /** See {@link SplatRenderImpl.needsCpuCenters}. False until a renderer has drawn this mesh. */
  get needsCpuCenters() {
    return this._impl?.needsCpuCenters ?? false;
  }
  /** True while the drawn order is stale or absent, including before the first draw. */
  get sortPending() {
    return this._impl ? this._impl.sortPending : true;
  }
  requestSort() {
    this._impl?.requestSort();
  }
  syncDefines() {
    this._impl?.syncDefines();
  }
  syncBounds() {
    this._impl?.syncBounds();
  }
  syncBoneData() {
    this._impl?.syncBoneData();
  }
  syncVariantGroups() {
    this._impl?.syncVariantGroups();
  }
  syncRelight() {
    this._impl?.syncRelight();
  }
  onBeforeRender(renderer, _scene, camera, _geometry, material) {
    const impl = this._impl;
    if (!impl) {
      const backend = backendFor(renderer);
      if (backend) this._attach(backend);
      return;
    }
    if (this._prepared) {
      this._prepared = false;
    } else {
      impl.beforeRender(renderer, camera);
      this._prepared = Array.isArray(this.material);
    }
    if (material !== impl.depthMaterial) this._syncDepthWrite(impl);
  }
  /**
   * Draw the depth group from the next frame on when this splat writes
   * depth, and only the colour group when it does not. The render list for
   * this frame is already made.
   *
   * Both groups are transparent, so they draw in the transparent list one
   * after the other: three.js sorts by render order, then depth, then object,
   * and keeps a group's order within that. The depth this object writes is
   * there for the splat objects drawn after it, never for its own colour.
   */
  _syncDepthWrite(impl) {
    const on = effectiveDepthWriteAlpha(this.splat.depthWriteAlpha) > 0;
    if (on === Array.isArray(this.material)) return;
    this.material = on ? [impl.material, impl.depthMaterial] : impl.material;
  }
  /**
   * A second mesh drawing the same splat data, at the same transform. The
   * decoded data is shared; the GPU copy of it is not.
   *
   * Only for static splats. A mesh that belongs to a character is driven by
   * that character's rig and cannot stand alone - clone the `SplatCharacter`.
   */
  clone() {
    const source = this.splat;
    if (source.splatWeights) {
      throw new Error("SplatMesh.clone: this mesh is part of a character; clone the SplatCharacter instead");
    }
    const copy = source.cloneStatic(this._engine, this._asyncSort).object3D;
    copy.name = this.name;
    copy.position.copy(this.position);
    copy.quaternion.copy(this.quaternion);
    copy.scale.copy(this.scale);
    copy.visible = this.visible;
    copy.renderOrder = this.renderOrder;
    copy.layers.mask = this.layers.mask;
    copy.userData = { ...this.userData };
    return copy;
  }
  /**
   * Splats are not pickable. The inherited implementation would test the ray
   * against this mesh's own geometry, which is a single proxy quad at the
   * local origin - every instance is positioned in the shader - and report
   * hits that have nothing to do with where the splats are drawn.
   */
  raycast() {
  }
  /**
   * Release every GPU resource behind this mesh - the splat's data textures as
   * well as the renderer-specific buffers - and remove it from its parent.
   */
  dispose() {
    if (!this.splat.destroyed) {
      this.splat.destroy();
      return;
    }
    this._impl?.dispose();
    this._impl = null;
    this.geometry = PLACEHOLDER_GEOMETRY;
    this.material = PLACEHOLDER_MATERIAL;
    super.dispose();
  }
};

// src/splat/splat.ts
var WHITE_TINT = { r: 1, g: 1, b: 1 };
var MAX_RIG_BONES = 1185;
function dataTexture(name, data, width2, height, format, type) {
  const texture = new DataTexture3(data, width2, height, format, type);
  texture.name = name;
  texture.minFilter = NearestFilter3;
  texture.magFilter = NearestFilter3;
  texture.wrapS = ClampToEdgeWrapping3;
  texture.wrapT = ClampToEdgeWrapping3;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
var Splat = class _Splat {
  numSplats;
  /** The packed gaussian data backing the textures. */
  packed;
  /** The three.js object that draws this splat. Parent it; do not replace it. */
  object3D;
  colorTexture;
  transformATexture;
  transformBTexture;
  /** Per-splat palette slot indices, four per splat. Rewritten when an armature binds. */
  boneIndicesData;
  boneWeightsData;
  boneIndicesTexture;
  boneWeightsTexture;
  groupIdsTexture;
  variantMaskTexture;
  variantMask;
  groupIds;
  /** Bumped whenever the group ids or the variant mask change. */
  variantMaskVersion = 0;
  transformPalette;
  /** rgb tint colour, w tint amount. Shared with the material by reference. */
  tint = new Vector42(1, 1, 1, 0);
  /** x contrast, y saturation. Shared with the material by reference. */
  grade = new Vector22(1, 1);
  /**
   * x opacity, y reveal amount, z reveal inverse (0/1), w cut amount. Shared
   * with the material by reference. `(1, 1, 0, 0)` changes nothing.
   */
  effects = new Vector42(1, 1, 0, 0);
  /** Reveal look: band (width, hold, max stretch), sketch (lead, density, dot scale), tint (rgb, luminance floor). */
  revealBand = new Vector42();
  revealSketch = new Vector42();
  revealTint = new Vector42();
  /** Per-splat feet-to-head distance for the reveal. Skinned splats only, after {@link setReveal} opts in. */
  revealDistanceTexture;
  /** Per-piece cut data, `numGroups x 1` each: offset + scale, pivot, axis + angle. See {@link setCutGroups}. */
  groupOffsetsTexture;
  groupPivotsTexture;
  groupRotsTexture;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  linkedArmature = null;
  /** Skinning influences normalised to exactly four slots per splat. */
  splatWeights;
  sourceBoneCount;
  /**
   * Splat centres in local space: the rest pose until the first skinning
   * update, the skinned pose after.
   *
   * No renderer keeps these current any more: the WebGL sort skins depths
   * alone and the WebGPU one skins on the GPU. Reading this brings them up to
   * date with the latest pose first, which costs a full CPU skinning pass the
   * first time it is read in a pose and nothing after that.
   */
  get centers() {
    this.ensureCenters();
    return this._centers;
  }
  /**
   * {@link Splat.centers} as last skinned, without bringing them up to date.
   * Only current when {@link Splat.centersStale} is false. @internal
   */
  get rawCenters() {
    return this._centers;
  }
  /** True while a pose has been pushed that {@link Splat.rawCenters} does not reflect yet. @internal */
  get centersStale() {
    return this._pendingBoneTransforms !== null && this._cpuInfluences !== null;
  }
  _centers;
  /**
   * Bumped whenever the pose the centres stand for changes, whether or not
   * they have been skinned to it yet, and when a count LOD changes which of
   * them are in use.
   */
  centersVersion = 0;
  /**
   * Local-space bounds used for culling and visibility tests. Under WebGL
   * these follow the pose: a box around every bone's own splats, moved with
   * the bone, which contains the posed splats but is a little larger than
   * their exact box - {@link Splat.getWorldAabb} gives the exact one. Under
   * WebGPU they are the rest bounds padded generously enough to contain any
   * pose.
   */
  localBounds = new Box3();
  /** Discard splats smaller than this many pixels on screen. `0` draws everything. */
  minPixelSize = 0;
  /**
   * This splat's own {@link SplatQuality.depthWriteAlpha}: the alpha above which
   * it writes depth. `null` (the default) follows the global setting; `0`
   * never writes depth, whatever the global one says.
   */
  depthWriteAlpha = null;
  _activeSplatCount;
  _importanceOrder = null;
  /** `_importanceOrder` inverted: each splat's place in it. @internal */
  _importanceRank = null;
  _mesh;
  _cpuInfluences = null;
  _pendingBoneTransforms = null;
  _flatBones = null;
  // Rest-pose box of the splats each bone moves, [minX,minY,minZ,maxX,maxY,maxZ]
  // per bone, plus one last box for the splats no bone moves. Built on first use
  // for a given bone count and dropped whenever the influences are rewritten.
  _boneBoxes = null;
  _boneBoxesBones = -1;
  // Whether localBounds has been moved to a pose at all, rather than still
  // being the padded rest bounds.
  _posedBounds = false;
  _foldedBones = null;
  _depths = null;
  /** Range of the depths written by the last {@link Splat.skinDepths}. @internal */
  depthsMin = 0;
  /** @internal */
  depthsMax = 0;
  _variantMaskEnabled = false;
  _cutEnabled = false;
  _revealEnabled = false;
  _revealBaked = false;
  _colorModifier = null;
  _relight = null;
  // Bone->palette mapping recorded when an armature binds (rememberBoneMapping),
  // so a re-upload of edited weights writes palette slots, not raw rig indices.
  _boneMapFirstIdx = null;
  _boneMapRemap = null;
  _nonRigidCov = false;
  _antiAlias = false;
  _destroyed = false;
  _worldBounds = new Box3();
  _worldSphere = new Sphere2();
  _groundHist = new Int32Array(256);
  constructor(engine, source, opts) {
    const { packed } = source;
    this.packed = packed;
    this.numSplats = packed.numSplats;
    this.sourceBoneCount = source.sourceBoneCount;
    const { width: width2, height } = packed;
    this.colorTexture = dataTexture("splatColor", packed.color, width2, height, RGBAFormat3, HalfFloatType);
    this.transformATexture = dataTexture("transformA", packed.transformA, width2, height, RGBAIntegerFormat, UnsignedIntType);
    this.transformATexture.internalFormat = "RGBA32UI";
    this.transformBTexture = dataTexture("transformB", packed.transformB, width2, height, RGBAFormat3, HalfFloatType);
    this.localBounds.min.fromArray(packed.boundsMin);
    this.localBounds.max.fromArray(packed.boundsMax);
    if (source.splatWeights) {
      this.splatWeights = this._normalizeWeights(source.splatWeights);
      this.boneIndicesData = new Float32Array(width2 * height * 4);
      this.boneWeightsData = new Float32Array(width2 * height * 4);
      this.boneIndicesData.set(this.splatWeights.indices);
      this.boneWeightsData.set(this.splatWeights.weights);
      this.boneIndicesTexture = dataTexture("boneIndices", this.boneIndicesData, width2, height, RGBAFormat3, FloatType3);
      this.boneWeightsTexture = dataTexture("boneWeights", this.boneWeightsData, width2, height, RGBAFormat3, FloatType3);
      this._bakeInfluences();
      this._centers = new Float32Array(packed.centers);
    } else {
      this._centers = packed.centers;
    }
    this.transformPalette = new TransformPalette(
      this.splatWeights ? (this.sourceBoneCount ?? MAX_RIG_BONES) + 1 : 1
    );
    if (this.splatWeights) {
      const size = this.localBounds.getSize(_size);
      this.localBounds.expandByScalar(0.5 * Math.max(size.x, size.y, size.z));
    }
    this._uncutBounds.copy(this.localBounds);
    this._activeSplatCount = this.numSplats;
    this.minPixelSize = engine.subPixelCull;
    packRevealLook(DEFAULT_REVEAL_LOOK, _band, _sketch, _tint);
    this.revealBand.fromArray(_band);
    this.revealSketch.fromArray(_sketch);
    this.revealTint.fromArray(_tint);
    const asyncSort = opts?.asyncSort ?? !this.splatWeights;
    this._mesh = new SplatMesh(this, engine, asyncSort);
    this.object3D = this._mesh;
    _Splat._liveInstances.add(this);
  }
  /**
   * A new, independent splat over the same packed data, carrying this one's
   * render options. For unskinned splats only.
   * @internal
   */
  cloneStatic(engine, asyncSort) {
    const copy = new _Splat(engine, { packed: this.packed }, { asyncSort });
    copy.tint.copy(this.tint);
    copy.grade.copy(this.grade);
    copy.effects.x = this.effects.x;
    copy.minPixelSize = this.minPixelSize;
    copy.depthWriteAlpha = this.depthWriteAlpha;
    copy.antiAlias = this.antiAlias;
    return copy;
  }
  /** Top-4 influences per splat, zero-padded. The shader and the CPU path both assume four. */
  _normalizeWeights(src) {
    const n = this.numSplats;
    const k = n > 0 ? Math.max(1, Math.floor(src.indices.length / n)) : 4;
    if (k === 4) return { indices: src.indices, weights: src.weights };
    const indices = new Uint16Array(n * 4);
    const weights = new Float32Array(n * 4);
    const take = Math.min(k, 4);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < take; j++) {
        indices[i * 4 + j] = src.indices[i * k + j];
        weights[i * 4 + j] = src.weights[i * k + j];
      }
    }
    return { indices, weights };
  }
  /**
   * How many splats are skinned, sorted and drawn this frame: the whole set,
   * or the first `n` of {@link Splat.importanceOrder} after
   * {@link Splat.setCountLod}.
   */
  get activeSplatCount() {
    return this._activeSplatCount;
  }
  /** Whether a count LOD is currently reducing this splat. */
  get countLodActive() {
    return this._activeSplatCount < this.numSplats;
  }
  /**
   * Process only the `n` most important splats this frame, or the whole set
   * with `null`.
   *
   * The dynamic counterpart of {@link SplatQuality.pruneRatio}: the prune
   * decides once, at load, that some splats are not worth carrying at all,
   * while this decides per frame how many of them are worth the work right
   * now - which is the trade a character makes as it walks away from the
   * camera. Nothing is freed, so it reverses the moment `n` goes back up.
   *
   * Which splats the first `n` are is {@link Splat.importanceOrder}'s answer:
   * the strongest splat of every 4 cm cell, then the second of every cell, and
   * so on, so the character thins evenly rather than losing a region.
   *
   * `WebGLRenderer` only, where it is worth the most: that backend skins every
   * splat centre on the CPU each frame to feed its sort, and this cuts that
   * pass, the sort and the draw together. Under `WebGPURenderer` all of that
   * already happens in compute, and the call is accepted and ignored rather
   * than silently changing which splats a GPU sort can see.
   *
   * {@link Character.setSplatCountLod} drives this from camera distance; call
   * it directly for a policy of your own.
   */
  setCountLod(n) {
    const next = n === null ? this.numSplats : Math.max(1, Math.min(this.numSplats, Math.floor(n)));
    if (next === this._activeSplatCount) return;
    if (next < this.numSplats) this.prepareCountLod();
    this._activeSplatCount = next;
    this.centersVersion++;
    this._mesh.requestSort();
  }
  /**
   * Build {@link Splat.importanceOrder} now, if it does not exist yet.
   *
   * One pass over the splats plus a small sort inside each 4 cm cell - single
   * digit milliseconds for a character, but milliseconds that would otherwise
   * land on the frame where the LOD first engages, which is a frame where the
   * camera is already moving. {@link Character.setSplatCountLod} calls this
   * when the LOD is configured, so the cost lands there instead.
   */
  prepareCountLod() {
    if (this._importanceRank) return;
    const order = this._importanceOrder ??= buildImportanceOrder(this.packed, SplatQuality.pruneVoxelSize);
    const rank = new Uint32Array(order.length);
    for (let i = 0; i < order.length; i++) rank[order[i]] = i;
    this._importanceRank = rank;
  }
  /**
   * Each splat's place in {@link Splat.importanceOrder}, which is how the
   * per-frame passes test membership of the active prefix. `null` until
   * {@link Splat.prepareCountLod}.
   * @internal
   */
  get importanceRank() {
    return this._importanceRank;
  }
  /**
   * Splat indices ordered by importance for {@link Splat.setCountLod}. `null`
   * until {@link Splat.prepareCountLod} or a count LOD has asked for one.
   */
  get importanceOrder() {
    return this._importanceOrder;
  }
  /** Re-upload the bone index/weight textures after editing their data arrays. */
  markBoneTexturesDirty() {
    this._mesh.syncBoneData();
  }
  /** Keep CPU-skinned centres (sorting and ground probes) on the same bone
   * mapping as the GPU shader. Called once when an armature binds this splat. */
  syncMappedCpuInfluences(firstPaletteIdx) {
    const packed = this._cpuInfluences;
    const indices = this.boneIndicesData;
    const weights = this.boneWeightsData;
    if (!packed || !indices || !weights) return;
    for (let s = 0; s < this.numSplats; s++) {
      const base = s * 11;
      const src = s * 4;
      for (let j = 0; j < 4; j++) {
        packed[base + 3 + j * 2] = weights[src + j];
        packed[base + 4 + j * 2] = indices[src + j] - firstPaletteIdx;
      }
    }
    this._boneBoxes = null;
  }
  get variantMaskEnabled() {
    return this._variantMaskEnabled;
  }
  get nonRigidCovariance() {
    return this._nonRigidCov;
  }
  /**
   * Toggle the non-rigid covariance shader path. When on, the palette's
   * per-axis scale stretches each gaussian's covariance; the palette must then
   * actually carry that scale (see `SplatSkinning.covStretch`). Off is the
   * rigid path, where palette scale is treated as unit. Switching recompiles
   * the shader, so toggle it rarely.
   */
  setNonRigidCovariance(on) {
    if (this._nonRigidCov === on) return;
    this._nonRigidCov = on;
    this._mesh.syncDefines();
  }
  /**
   * Compensate each splat's opacity for the screen-space dilation applied to
   * keep sub-pixel splats visible. Off by default; turn on for assets trained
   * with anti-aliasing (e.g. Mip-Splatting).
   */
  get antiAlias() {
    return this._antiAlias;
  }
  set antiAlias(on) {
    if (this._antiAlias === on) return;
    this._antiAlias = on;
    this._mesh.syncDefines();
  }
  /**
   * Blend every splat's colour toward `color` by `intensity` (0..1).
   * `intensity = 0` restores the authored colour.
   */
  setTint(intensity, color = WHITE_TINT) {
    this.tint.set(color.r, color.g, color.b, intensity);
  }
  /** Per-splat colour grade. `(1, 1)` is a true no-op. */
  setGrade(contrast, saturation) {
    this.grade.set(contrast, saturation);
  }
  /**
   * Like {@link setTint}, but multiplies: the splat colour times `color`, by
   * `strength` (0..1). Darkens or browns while keeping the splat's own
   * variation (cooking, scorching). `setTint` goes back to the mix.
   */
  setTintMultiply(strength, color = WHITE_TINT) {
    this.tint.set(color.r, color.g, color.b, -Math.max(0, Math.min(1, strength)));
  }
  /** Multiply every splat's alpha by `opacity` (0..1); 1, the default, leaves it. */
  setOpacity(opacity) {
    this.effects.x = Math.min(1, Math.max(0, opacity));
  }
  /** The value last given to {@link setOpacity}. */
  get opacity() {
    return this.effects.x;
  }
  /**
   * Reveal amount in [0, 1]. At 1 (the default) the splat renders unchanged.
   * Below 1 a bright front walks from feet to head, with sparse dots just
   * ahead of it. Zero is invisible. `inverse` keeps the area ahead of the
   * front instead, for outgoing transitions.
   *
   * The first call below 1 (or with `inverse`) opts the splat in: it bakes
   * the per-splat distances through the linked {@link Armature} and rebuilds
   * the shader. Call {@link Armature.prepareReveal} after loading to pay that
   * up front. A splat that is never revealed pays nothing.
   */
  setReveal(amount, inverse = false) {
    if (!this._revealEnabled && (amount < 1 || inverse)) {
      this.linkedArmature?.prepareReveal?.();
      this._enableReveal();
    }
    this.effects.y = Math.min(1, Math.max(0, amount));
    this.effects.z = inverse ? 1 : 0;
  }
  /**
   * Change how the reveal looks. Unset fields keep their current value; the
   * starting look is {@link DEFAULT_REVEAL_LOOK}.
   */
  setRevealLook(look) {
    this.revealBand.toArray(_band);
    this.revealSketch.toArray(_sketch);
    this.revealTint.toArray(_tint);
    packRevealLook(look, _band, _sketch, _tint);
    this.revealBand.fromArray(_band);
    this.revealSketch.fromArray(_sketch);
    this.revealTint.fromArray(_tint);
  }
  /** Whether the reveal has been opted into - see {@link setReveal}. */
  get revealEnabled() {
    return this._revealEnabled;
  }
  /** Whether {@link bakeReveal} has run for this splat. */
  get revealBaked() {
    return this._revealBaked;
  }
  _enableReveal() {
    if (this._revealEnabled) return;
    this._revealEnabled = true;
    if (this.splatWeights) {
      const { width: width2, height } = this.packed;
      const data = new Float32Array(width2 * height).fill(1);
      this.revealDistanceTexture = dataTexture("splatRevealDistance", data, width2, height, RedFormat, FloatType3);
    }
    this._mesh.syncDefines();
  }
  /**
   * Bake the per-splat reveal distances against `skeleton`, opting the splat
   * into the reveal. Called by {@link Armature.prepareReveal}.
   *
   * @param boneRemap - Splat bone index to armature bone, `-1` when unmapped,
   * or `null` when the splat's bones are the armature's.
   */
  bakeReveal(skeleton, boneRemap) {
    this._enableReveal();
    this._revealBaked = true;
    const texture = this.revealDistanceTexture;
    if (!this.splatWeights || !texture) return;
    const n = this.numSplats;
    const rest = this.packed.centers;
    const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = rest[i * 3];
      y[i] = rest[i * 3 + 1];
      z[i] = rest[i * 3 + 2];
    }
    const { indices, weights } = this.splatWeights;
    bakeRevealDistances(texture.image.data, { x, y, z, indices, weights, numSplats: n }, skeleton, boneRemap);
    texture.needsUpdate = true;
  }
  /** Whether {@link setCutGroups} has opted this splat in. */
  get cutEnabled() {
    return this._cutEnabled;
  }
  /**
   * Opt this splat into a "cut": its splats split into pieces that slide,
   * tumble and scale apart. `groupIds` tags each splat with a piece; each
   * piece gets a model-space `offset`, and optionally a `pivot` and a
   * `rotation` (it tumbles rigidly about its pivot) and a uniform `scale`
   * about the pivot. Starts fully cut ({@link setCut} 1); animate with
   * `setCut`. Uses the {@link setSplatGroups} group ids.
   *
   * @param groupIds - per-splat piece, length {@link numSplats}.
   * @param offsets - `numGroups x 3` model-space offsets.
   * @param numGroups - the number of pieces.
   * @param pivots - optional `numGroups x 3` pivots (default the origin).
   * @param rotations - optional `numGroups x 4`: unit axis xyz, angle (rad).
   * @param scales - optional `numGroups` uniform scales (default 1).
   */
  setCutGroups(groupIds, offsets, numGroups, pivots, rotations, scales) {
    if (offsets.length < numGroups * 3) {
      throw new Error(`Splat.setCutGroups: offsets length ${offsets.length} < numGroups*3 ${numGroups * 3}`);
    }
    if (!this.groupOffsetsTexture || this.groupOffsetsTexture.image.width !== numGroups) {
      this.groupOffsetsTexture?.dispose();
      this.groupPivotsTexture?.dispose();
      this.groupRotsTexture?.dispose();
      const tex = (name) => dataTexture(name, new Float32Array(numGroups * 4), numGroups, 1, RGBAFormat3, FloatType3);
      this.groupOffsetsTexture = tex("splatGroupOffsets");
      this.groupPivotsTexture = tex("splatGroupPivots");
      this.groupRotsTexture = tex("splatGroupRots");
    }
    this._uploadCutData(offsets, numGroups, pivots, rotations, scales);
    const newlyCut = !this._cutEnabled;
    this._cutEnabled = true;
    const variantWasOn = this._variantMaskEnabled;
    this.setSplatGroups(groupIds, numGroups);
    if (newlyCut && variantWasOn) this._mesh.syncDefines();
    this.setCut(1);
  }
  /**
   * Rewrite the pieces' offsets, pivots, rotations and scales without a
   * shader rebuild, e.g. to dice finer on each chop, then show them fully
   * cut. No-op before {@link setCutGroups}, or with more groups than it
   * allocated.
   */
  setCutOffsets(offsets, numGroups, pivots, rotations, scales) {
    if (!this.groupOffsetsTexture) return;
    if (this.groupOffsetsTexture.image.width < numGroups || offsets.length < numGroups * 3) return;
    this._uploadCutData(offsets, numGroups, pivots, rotations, scales);
    this.setCut(1);
  }
  /** How far apart the pieces are: 0 whole, 1 fully cut. No-op before {@link setCutGroups}. */
  setCut(amount) {
    this.effects.w = Math.max(0, Math.min(1, amount));
    this._mesh.requestSort();
  }
  _uploadCutData(offsets, numGroups, pivots, rotations, scales) {
    const packed = packCutGroups(offsets, numGroups, pivots, rotations, scales);
    const write = (texture, data) => {
      texture.image.data.set(data);
      texture.needsUpdate = true;
    };
    write(this.groupOffsetsTexture, packed.offsets);
    write(this.groupPivotsTexture, packed.pivots);
    write(this.groupRotsTexture, packed.rotations);
    this.variantMaskVersion++;
    this._uncutBounds.getBoundingSphere(_sphere);
    let pad = 0;
    for (let g = 0; g < numGroups; g++) {
      const i = g * 4;
      const o = packed.offsets;
      let reach = Math.hypot(o[i], o[i + 1], o[i + 2]);
      const scale = o[i + 3];
      if (packed.rotations[i + 3] !== 0 || scale !== 1) {
        const pv = packed.pivots;
        const toPivot = Math.hypot(pv[i] - _sphere.center.x, pv[i + 1] - _sphere.center.y, pv[i + 2] - _sphere.center.z);
        reach += 2 * (toPivot + _sphere.radius) * Math.max(1, scale);
      }
      if (reach > pad) pad = reach;
    }
    this._cutPad = pad;
    this._padForCut();
  }
  /** Set {@link localBounds} to the uncut bounds grown by the cut's reach, once. @internal */
  _padForCut() {
    this.localBounds.copy(this._uncutBounds);
    if (this._cutPad > 0) this.localBounds.expandByScalar(this._cutPad);
    this._mesh.syncBounds();
  }
  _cutPad = 0;
  // localBounds before the cut pad: what the pad is measured from and applied to.
  _uncutBounds = new Box3();
  /** The hook set by {@link setColorModifier}, or `null`. */
  get colorModifier() {
    return this._colorModifier;
  }
  /**
   * Run a colour hook of the game's own on every splat, after the engine's
   * colour work - see {@link SplatColorModifier}. `null` removes it. Each
   * call rebuilds the shader; change the hook's uniforms to animate it.
   */
  setColorModifier(modifier) {
    this._colorModifier = modifier;
    this._mesh.syncDefines();
  }
  /** The relight writing into this splat, or `null`. @internal */
  get relightBinding() {
    return this._relight;
  }
  /**
   * Attach the per-splat output of a {@link SplatRelight}, or detach it with
   * `null`. Rebuilds the shader when the relight turns on or off.
   * @internal
   */
  setRelightBinding(binding) {
    if (this._relight === binding) return;
    const toggled = !this._relight !== !binding;
    this._relight = binding;
    if (toggled) this._mesh.syncDefines();
    else this._mesh.syncRelight();
  }
  /**
   * Put the splat on exactly these three.js layers (0..31), for cameras that
   * render a subset of the scene. `[0]` is the default.
   */
  setLayers(layerIds) {
    const layers = this.object3D.layers;
    layers.disableAll();
    for (const id of layerIds) layers.enable(id);
  }
  /**
   * Record the palette base and source->target remap the armature chose when
   * it bound this splat, so a later {@link reuploadBoneWeights} writes
   * palette slots, not raw rig indices.
   */
  rememberBoneMapping(firstIdx, _numBones, remap) {
    this._boneMapFirstIdx = firstIdx;
    this._boneMapRemap = remap;
  }
  /**
   * `true` once this splat's bone weights are its own to edit. Splats built
   * from shared decoded data (clones, overlays) share
   * {@link Splat.splatWeights} until {@link privatizeBoneWeights}.
   */
  get boneWeightsArePrivate() {
    return !!this.splatWeights && this._weightsPrivate;
  }
  _weightsPrivate = false;
  /**
   * Give this splat its own copy of {@link Splat.splatWeights}, so editing
   * them (a ragdoll detaching a limb, hit-based weight pruning) and calling
   * {@link reuploadBoneWeights} leaves every other splat alone. Idempotent.
   */
  privatizeBoneWeights() {
    if (!this.splatWeights || this._weightsPrivate) return;
    this.splatWeights = {
      indices: new Uint16Array(this.splatWeights.indices),
      weights: new Float32Array(this.splatWeights.weights)
    };
    this._weightsPrivate = true;
  }
  /**
   * Upload the current {@link Splat.splatWeights} to the GPU after editing
   * them, through the palette mapping the armature chose. Call
   * {@link privatizeBoneWeights} first.
   */
  reuploadBoneWeights() {
    if (!this._weightsPrivate) {
      throw new Error(
        "[Splat] reuploadBoneWeights: bone weights are still shared with other instances. Call privatizeBoneWeights() first or you will corrupt sibling characters."
      );
    }
    const sw = this.splatWeights;
    const indicesData = this.boneIndicesData;
    const weightsData = this.boneWeightsData;
    if (!sw || !indicesData || !weightsData) return;
    const firstIdx = this._boneMapFirstIdx;
    const remap = this._boneMapRemap;
    const n = this.numSplats;
    for (let i = 0; i < n * 4; i++) {
      const raw = sw.indices[i];
      if (firstIdx === null) {
        indicesData[i] = raw;
        weightsData[i] = sw.weights[i];
      } else {
        const target = remap ? remap[raw] ?? -1 : raw;
        if (target < 0) {
          indicesData[i] = firstIdx;
          weightsData[i] = 0;
        } else {
          indicesData[i] = firstIdx + target;
          weightsData[i] = sw.weights[i];
        }
      }
    }
    this._bakeInfluences();
    if (firstIdx !== null) this.syncMappedCpuInfluences(firstIdx);
    this._mesh.syncBoneData();
  }
  /**
   * Splat centres (splat-local) in the latest pose, for picking or ground
   * probes. Skins them on the CPU on demand: the first call in a pose is a
   * full skinning pass that the frame otherwise does without, so a game that
   * calls this every frame for every character pays for it every frame.
   */
  posedCenters() {
    this.ensureCenters();
    return this._centers;
  }
  /**
   * Assign each splat to a group and enable per-group visibility. All groups
   * start visible; toggle them with {@link Splat.setVariantMask}.
   *
   * `groupIds` is indexed by splat, so it has to be built against
   * {@link Splat.numSplats} as loaded - which {@link SplatQuality.minOpacity}
   * makes smaller than the count in the file. An array authored offline
   * against the file cannot simply be shortened: see the error this throws.
   */
  setSplatGroups(groupIds, numGroups) {
    if (groupIds.length !== this.numSplats) {
      throw new Error(
        `Splat.setSplatGroups: groupIds has ${groupIds.length} entries but this splat has ${this.numSplats}. One id per loaded splat is required. If the array was authored against the source file, do not truncate it - its indices no longer line up, because SplatQuality.minOpacity drops splats during the decode. Build it from the loaded splats, or set SplatQuality.minOpacity = 0 before loading this character.`
      );
    }
    if (numGroups < 1) throw new Error("Splat.setSplatGroups: numGroups must be \u22651");
    this.groupIds = groupIds;
    const { width: width2, height } = this.packed;
    if (!this.groupIdsTexture) {
      this.groupIdsTexture = dataTexture("splatGroupIds", new Float32Array(width2 * height), width2, height, RedFormat, FloatType3);
    }
    const gidData = this.groupIdsTexture.image.data;
    for (let i = 0; i < this.numSplats; i++) gidData[i] = groupIds[i];
    this.groupIdsTexture.needsUpdate = true;
    if (!this.variantMaskTexture || this.variantMaskTexture.image.width !== numGroups) {
      this.variantMaskTexture?.dispose();
      this.variantMask = new Float32Array(numGroups);
      this.variantMaskTexture = dataTexture("splatVariantMask", this.variantMask, numGroups, 1, RedFormat, FloatType3);
    }
    this.variantMask.fill(1);
    this.variantMaskTexture.needsUpdate = true;
    this.variantMaskVersion++;
    if (!this._variantMaskEnabled) {
      this._variantMaskEnabled = true;
      this._mesh.syncDefines();
    } else {
      this._mesh.syncVariantGroups();
    }
  }
  /** Per-group visibility, one entry per group: `>= 0.5` shows the group. */
  setVariantMask(mask) {
    if (!this.variantMaskTexture || !this.variantMask) return;
    const n = Math.min(this.variantMask.length, mask.length);
    for (let i = 0; i < n; i++) this.variantMask[i] = mask[i];
    this.variantMaskTexture.needsUpdate = true;
    this.variantMaskVersion++;
  }
  /** Whether the splat's world-space bounding sphere touches `frustum`. */
  isInFrustum(frustum) {
    this.object3D.updateWorldMatrix(true, false);
    this._worldBounds.copy(this.localBounds).applyMatrix4(this.object3D.matrixWorld);
    this._worldBounds.getBoundingSphere(this._worldSphere);
    return frustum.intersectsSphere(this._worldSphere);
  }
  /** World-space bounds of the splat in its current pose. */
  getWorldAabb(out = new Box3()) {
    if (this._mesh.needsCpuCenters) this.ensureCenters();
    this.object3D.updateWorldMatrix(true, false);
    return out.copy(this.localBounds).applyMatrix4(this.object3D.matrixWorld);
  }
  /** World-space Y of the lowest corner of the current bounds. */
  getWorldMinY() {
    return this.getWorldAabb(this._worldBounds).min.y;
  }
  /**
   * World-space Y of the splat's ground contact: the height below which only
   * `quantile` of the splats lie. More robust than the bounds minimum, which a
   * single stray gaussian can drag down.
   */
  getGroundWorldY(quantile = 5e-3) {
    const n = this.numSplats;
    if (n === 0 || !this.splatWeights) return this.getWorldMinY();
    this.ensureCenters();
    const centers = this._centers;
    this.object3D.updateWorldMatrix(true, false);
    const m = this.object3D.matrixWorld.elements;
    const worldY = (i) => m[1] * centers[i * 3] + m[5] * centers[i * 3 + 1] + m[9] * centers[i * 3 + 2] + m[13];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const y = worldY(i);
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    if (!(hi > lo)) return lo;
    const BUCKETS = 256;
    const counts = this._groundHist;
    counts.fill(0);
    const scale = BUCKETS / (hi - lo);
    for (let i = 0; i < n; i++) {
      const y = worldY(i);
      let b = (y - lo) * scale | 0;
      if (b >= BUCKETS) b = BUCKETS - 1;
      if (b < 0) b = 0;
      counts[b]++;
    }
    const threshold = Math.max(1, Math.floor(n * quantile));
    let cum = 0;
    let boundary = lo;
    for (let b = 0; b < BUCKETS; b++) {
      cum += counts[b];
      if (cum >= threshold) {
        boundary = lo + (b + 1) / scale;
        break;
      }
    }
    return boundary;
  }
  /**
   * Flatten rest centres and influences into one interleaved buffer for the
   * per-frame CPU skinning pass: `[x, y, z, w0, b0, w1, b1, w2, b2, w3, b3]`.
   */
  _bakeInfluences() {
    if (!this.splatWeights) return;
    const rest = this.packed.centers;
    const { indices, weights } = this.splatWeights;
    const STRIDE = 11;
    const buf = new Float32Array(this.numSplats * STRIDE);
    for (let i = 0, base = 0; i < this.numSplats; i++, base += STRIDE) {
      buf[base] = rest[i * 3];
      buf[base + 1] = rest[i * 3 + 1];
      buf[base + 2] = rest[i * 3 + 2];
      const src = i * 4;
      for (let j = 0; j < 4; j++) {
        buf[base + 3 + j * 2] = weights[src + j];
        buf[base + 4 + j * 2] = indices[src + j];
      }
    }
    this._cpuInfluences = buf;
    this._boneBoxes = null;
  }
  /**
   * Tell the splat its bone matrices changed. Nothing is skinned here: the
   * WebGL sort skins the depths it needs when it runs
   * ({@link Splat.skinDepths}), and the centres themselves wait until
   * something asks for them ({@link Splat.ensureCenters}). Where the renderer
   * culls from CPU-side bounds, those are moved to the new pose now.
   */
  updatePositions(boneTransforms) {
    if (!this.splatWeights || !boneTransforms.length) return;
    this._pendingBoneTransforms = boneTransforms;
    this.centersVersion++;
    if (!this._mesh.needsCpuCenters) return;
    if (!SplatQuality.passTimings) {
      this._boundPose(boneTransforms);
      return;
    }
    const t0 = performance.now();
    this._boundPose(boneTransforms);
    addSkinTime(performance.now() - t0);
  }
  /** Bring {@link Splat.centers} up to date with the latest bone matrices. */
  ensureCenters() {
    const boneTransforms = this._pendingBoneTransforms;
    if (!boneTransforms) return;
    this._pendingBoneTransforms = null;
    if (!SplatQuality.passTimings) {
      this._skinCenters(boneTransforms);
      return;
    }
    const t0 = performance.now();
    this._skinCenters(boneTransforms);
    addSkinTime(performance.now() - t0);
  }
  /**
   * Copy the affine 3x4 of every bone into one flat array. The skinning loops
   * then read plain typed-array slots instead of chasing a Mat4 object per
   * influence, which is worth a large constant factor over ~50k splats.
   */
  _flattenBones(boneTransforms) {
    const numBones = boneTransforms.length;
    let bones = this._flatBones;
    if (!bones || bones.length !== numBones * 12) {
      bones = this._flatBones = new Float32Array(numBones * 12);
    }
    for (let b = 0, o = 0; b < numBones; b++, o += 12) {
      const m = boneTransforms[b].data;
      bones[o] = m[0];
      bones[o + 1] = m[4];
      bones[o + 2] = m[8];
      bones[o + 3] = m[12];
      bones[o + 4] = m[1];
      bones[o + 5] = m[5];
      bones[o + 6] = m[9];
      bones[o + 7] = m[13];
      bones[o + 8] = m[2];
      bones[o + 9] = m[6];
      bones[o + 10] = m[10];
      bones[o + 11] = m[14];
    }
    return bones;
  }
  /**
   * Rest-pose box of the splats each of `numBones` bones moves, with the same
   * tests {@link Splat._skinCenters} applies to an influence, and a last box
   * for the splats that pass ends up leaving at rest.
   */
  _boneBoxesFor(numBones) {
    const packed = this._cpuInfluences;
    if (!packed) return null;
    if (this._boneBoxes && this._boneBoxesBones === numBones) return this._boneBoxes;
    const boxes = new Float32Array((numBones + 1) * 6);
    for (let i = 0; i < boxes.length; i += 6) {
      boxes[i] = boxes[i + 1] = boxes[i + 2] = Infinity;
      boxes[i + 3] = boxes[i + 4] = boxes[i + 5] = -Infinity;
    }
    const grow = (o, x, y, z) => {
      if (x < boxes[o]) boxes[o] = x;
      if (y < boxes[o + 1]) boxes[o + 1] = y;
      if (z < boxes[o + 2]) boxes[o + 2] = z;
      if (x > boxes[o + 3]) boxes[o + 3] = x;
      if (y > boxes[o + 4]) boxes[o + 4] = y;
      if (z > boxes[o + 5]) boxes[o + 5] = z;
    };
    const count = this.numSplats;
    for (let i = 0, base = 0; i < count; i++, base += 11) {
      const rx = packed[base], ry = packed[base + 1], rz = packed[base + 2];
      let totalWeight = 0;
      for (let k = 0; k < 4; k++) {
        const w = packed[base + 3 + k * 2];
        if (w < 1e-3) continue;
        const b = packed[base + 4 + k * 2] | 0;
        if (b >= numBones || b < 0) continue;
        grow(b * 6, rx, ry, rz);
        totalWeight += w;
      }
      if (!(totalWeight > 1e-3)) grow(numBones * 6, rx, ry, rz);
    }
    const f = new Float32Array(1);
    for (let i = 0; i < boxes.length; i++) {
      const v = boxes[i];
      if (!Number.isFinite(v)) continue;
      const pad = Math.abs(v) * 12e-8 + 1e-30;
      f[0] = i % 6 < 3 ? v - pad : v + pad;
      boxes[i] = f[0];
    }
    this._boneBoxes = boxes;
    this._boneBoxesBones = numBones;
    return boxes;
  }
  /**
   * Move {@link localBounds} to the pose without skinning a single splat.
   *
   * A skinned centre is a weighted average of where each of its bones would
   * put it, so it lies inside the box around those places; the union over
   * bones of each bone's rest box, carried by that bone, therefore contains
   * every posed centre. It is somewhat larger than their exact box, which is
   * fine for culling and is not what the sort takes its depth range from.
   */
  _boundPose(boneTransforms) {
    const numBones = boneTransforms.length;
    const boxes = this._boneBoxesFor(numBones);
    if (!boxes) return;
    const bones = this._flattenBones(boneTransforms);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let b = 0, o = 0, q = 0; b < numBones; b++, o += 12, q += 6) {
      if (boxes[q] > boxes[q + 3]) continue;
      const cx = (boxes[q] + boxes[q + 3]) * 0.5;
      const cy = (boxes[q + 1] + boxes[q + 4]) * 0.5;
      const cz = (boxes[q + 2] + boxes[q + 5]) * 0.5;
      const ex = (boxes[q + 3] - boxes[q]) * 0.5;
      const ey = (boxes[q + 4] - boxes[q + 1]) * 0.5;
      const ez = (boxes[q + 5] - boxes[q + 2]) * 0.5;
      const px = bones[o] * cx + bones[o + 1] * cy + bones[o + 2] * cz + bones[o + 3];
      const py = bones[o + 4] * cx + bones[o + 5] * cy + bones[o + 6] * cz + bones[o + 7];
      const pz = bones[o + 8] * cx + bones[o + 9] * cy + bones[o + 10] * cz + bones[o + 11];
      const hx = Math.abs(bones[o]) * ex + Math.abs(bones[o + 1]) * ey + Math.abs(bones[o + 2]) * ez;
      const hy = Math.abs(bones[o + 4]) * ex + Math.abs(bones[o + 5]) * ey + Math.abs(bones[o + 6]) * ez;
      const hz = Math.abs(bones[o + 8]) * ex + Math.abs(bones[o + 9]) * ey + Math.abs(bones[o + 10]) * ez;
      if (px - hx < minX) minX = px - hx;
      if (py - hy < minY) minY = py - hy;
      if (pz - hz < minZ) minZ = pz - hz;
      if (px + hx > maxX) maxX = px + hx;
      if (py + hy > maxY) maxY = py + hy;
      if (pz + hz > maxZ) maxZ = pz + hz;
    }
    const r = numBones * 6;
    if (boxes[r] <= boxes[r + 3]) {
      if (boxes[r] < minX) minX = boxes[r];
      if (boxes[r + 1] < minY) minY = boxes[r + 1];
      if (boxes[r + 2] < minZ) minZ = boxes[r + 2];
      if (boxes[r + 3] > maxX) maxX = boxes[r + 3];
      if (boxes[r + 4] > maxY) maxY = boxes[r + 4];
      if (boxes[r + 5] > maxZ) maxZ = boxes[r + 5];
    }
    if (!(minX <= maxX)) return;
    this._posedBounds = true;
    this._uncutBounds.min.set(minX, minY, minZ);
    this._uncutBounds.max.set(maxX, maxY, maxZ);
    this._padForCut();
  }
  /**
   * Skin only what the depth sort reads: each active splat's distance along
   * `(dx, dy, dz)`, a direction in splat-local space, in the pose last pushed
   * to {@link Splat.updatePositions}.
   *
   * The view direction is folded into every bone once, which leaves four
   * numbers per bone where a full skin needs twelve, and one output per splat
   * where it writes three and tracks six bounds. The result is the same depth
   * a full skin followed by a dot product gives, to rounding.
   *
   * Returns the depths, indexed by splat, with their range in
   * {@link Splat.depthsMin} / {@link Splat.depthsMax}; under a count LOD only
   * the active splats' entries are written. `null` when there is no pending
   * pose to skin, in which case {@link Splat.rawCenters} is current.
   * @internal
   */
  skinDepths(dx, dy, dz) {
    const boneTransforms = this._pendingBoneTransforms;
    const packed = this._cpuInfluences;
    if (!boneTransforms || !packed) return null;
    if (!this._posedBounds && this._mesh.needsCpuCenters) this._boundPose(boneTransforms);
    const numBones = boneTransforms.length;
    const bones = this._flattenBones(boneTransforms);
    let folded = this._foldedBones;
    if (!folded || folded.length !== numBones * 4) {
      folded = this._foldedBones = new Float64Array(numBones * 4);
    }
    for (let b = 0, o = 0, q = 0; b < numBones; b++, o += 12, q += 4) {
      folded[q] = dx * bones[o] + dy * bones[o + 4] + dz * bones[o + 8];
      folded[q + 1] = dx * bones[o + 1] + dy * bones[o + 5] + dz * bones[o + 9];
      folded[q + 2] = dx * bones[o + 2] + dy * bones[o + 6] + dz * bones[o + 10];
      folded[q + 3] = dx * bones[o + 3] + dy * bones[o + 7] + dz * bones[o + 11];
    }
    const count = this.numSplats;
    const depths = this._depths ??= new Float32Array(count);
    const active = this._activeSplatCount;
    const rank = active < count ? this._importanceRank : null;
    let min = Infinity, max = -Infinity;
    for (let i = 0, base = 0; i < count; i++, base += 11) {
      if (rank !== null && rank[i] >= active) continue;
      const rx = packed[base];
      const ry = packed[base + 1];
      const rz = packed[base + 2];
      let out = 0, totalWeight = 0;
      for (let k = 0; k < 4; k++) {
        const w = packed[base + 3 + k * 2];
        if (w < 1e-3) continue;
        const b = packed[base + 4 + k * 2] | 0;
        if (b >= numBones) continue;
        const q = b * 4;
        out += (rx * folded[q] + ry * folded[q + 1] + rz * folded[q + 2] + folded[q + 3]) * w;
        totalWeight += w;
      }
      const depth = totalWeight > 1e-3 ? out / totalWeight : rx * dx + ry * dy + rz * dz;
      depths[i] = depth;
      if (depth < min) min = depth;
      if (depth > max) max = depth;
    }
    this.depthsMin = min;
    this.depthsMax = max;
    return depths;
  }
  /**
   * Skin the splat centres on the CPU with the same matrices the GPU uses.
   * This is the dominant per-character CPU cost, which is why it only runs
   * when something needs the result.
   */
  _skinCenters(boneTransforms) {
    const packed = this._cpuInfluences;
    if (!packed) return;
    const numBones = boneTransforms.length;
    const bones = this._flattenBones(boneTransforms);
    const centers = this._centers;
    const count = this.numSplats;
    const active = this._activeSplatCount;
    const rank = active < count ? this._importanceRank : null;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0, base = 0, ci = 0; i < count; i++, base += 11, ci += 3) {
      if (rank !== null && rank[i] >= active) continue;
      const rx = packed[base];
      const ry = packed[base + 1];
      const rz = packed[base + 2];
      let outX = 0, outY = 0, outZ = 0, totalWeight = 0;
      for (let k = 0; k < 4; k++) {
        const w = packed[base + 3 + k * 2];
        if (w < 1e-3) continue;
        const b = packed[base + 4 + k * 2] | 0;
        if (b >= numBones) continue;
        const o = b * 12;
        outX += (rx * bones[o] + ry * bones[o + 1] + rz * bones[o + 2] + bones[o + 3]) * w;
        outY += (rx * bones[o + 4] + ry * bones[o + 5] + rz * bones[o + 6] + bones[o + 7]) * w;
        outZ += (rx * bones[o + 8] + ry * bones[o + 9] + rz * bones[o + 10] + bones[o + 11]) * w;
        totalWeight += w;
      }
      let cx, cy, cz;
      if (totalWeight > 1e-3) {
        const inv = 1 / totalWeight;
        cx = outX * inv;
        cy = outY * inv;
        cz = outZ * inv;
      } else {
        cx = rx;
        cy = ry;
        cz = rz;
      }
      centers[ci] = cx;
      centers[ci + 1] = cy;
      centers[ci + 2] = cz;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      if (cz < minZ) minZ = cz;
      if (cz > maxZ) maxZ = cz;
    }
    if (this._mesh.needsCpuCenters && minX <= maxX) {
      this._uncutBounds.min.set(minX, minY, minZ);
      this._uncutBounds.max.set(maxX, maxY, maxZ);
      this._padForCut();
    }
  }
  /** Force a re-sort on the next render. */
  requestSort() {
    this._mesh.requestSort();
  }
  /** True while an asynchronous sort is outstanding, i.e. the drawn order is stale or absent. */
  get sortPending() {
    return this._mesh.sortPending;
  }
  /** Show or hide the splat without disturbing its bindings. */
  setRenderingEnabled(enabled) {
    this.object3D.visible = enabled;
  }
  get renderingEnabled() {
    return this.object3D.visible;
  }
  get destroyed() {
    return this._destroyed;
  }
  /** Remove from the scene graph and release every GPU resource. */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    _Splat._liveInstances.delete(this);
    this.object3D.removeFromParent();
    this._mesh.dispose();
    this.colorTexture.dispose();
    this.transformATexture.dispose();
    this.transformBTexture.dispose();
    this.boneIndicesTexture?.dispose();
    this.boneWeightsTexture?.dispose();
    this.groupIdsTexture?.dispose();
    this.variantMaskTexture?.dispose();
    this.revealDistanceTexture?.dispose();
    this.groupOffsetsTexture?.dispose();
    this.groupPivotsTexture?.dispose();
    this.groupRotsTexture?.dispose();
    this.transformPalette.dispose();
  }
  /** @internal */
  static _liveInstances = /* @__PURE__ */ new Set();
};
var _size = new Vector34();
var _sphere = new Sphere2();
var _band = new Float32Array(4);
var _sketch = new Float32Array(4);
var _tint = new Float32Array(4);

// src/loader/environment/compressed-ply.ts
var SH_C02 = 0.28209479177387814;
var CHUNK_SPLATS = 256;
var CHUNK_RANGE = [
  "min_x",
  "min_y",
  "min_z",
  "max_x",
  "max_y",
  "max_z",
  "min_scale_x",
  "min_scale_y",
  "min_scale_z",
  "max_scale_x",
  "max_scale_y",
  "max_scale_z"
];
var CHUNK_COLOR = ["min_r", "min_g", "min_b", "max_r", "max_g", "max_b"];
var PACKED = ["packed_position", "packed_rotation", "packed_scale", "packed_color"];
var TYPE_SIZE = {
  char: 1,
  int8: 1,
  uchar: 1,
  uint8: 1,
  short: 2,
  int16: 2,
  ushort: 2,
  uint16: 2,
  int: 4,
  int32: 4,
  uint: 4,
  uint32: 4,
  float: 4,
  float32: 4,
  double: 8,
  float64: 8
};
function parseElements(headerLines) {
  const elements = [];
  for (const raw of headerLines) {
    const tokens = raw.trim().split(/\s+/);
    if (tokens[0] === "element") {
      elements.push({ name: tokens[1], count: Number.parseInt(tokens[2], 10), props: [], stride: 0 });
    } else if (tokens[0] === "property") {
      const el = elements[elements.length - 1];
      if (!el) throw new Error("[parseCompressedPly] property declared before any element");
      if (tokens[1] === "list") throw new Error("[parseCompressedPly] list properties are not supported");
      const size = TYPE_SIZE[tokens[1]];
      if (!size) throw new Error(`[parseCompressedPly] unknown property type '${tokens[1]}'`);
      el.props.push({ name: tokens[2], type: tokens[1], offset: el.stride });
      el.stride += size;
    }
  }
  return elements;
}
function isCompressedPlyHeader(header) {
  const elements = parseElementsSafe(header.split("\n"));
  if (!elements) return false;
  const vertex = elements.find((e) => e.name === "vertex");
  return elements.some((e) => e.name === "chunk") && !!vertex && PACKED.every((n) => vertex.props.some((p) => p.name === n));
}
function parseElementsSafe(lines) {
  try {
    return parseElements(lines);
  } catch {
    return null;
  }
}
var unorm = (value, bits) => {
  const t = (1 << bits) - 1;
  return (value & t) / t;
};
var lerp = (a, b, t) => a * (1 - t) + b * t;
function parseCompressedPly(file, headerText, dataStart) {
  const lines = headerText.split("\n");
  const format = lines.map((l) => l.trim().split(/\s+/)).find((t) => t[0] === "format");
  if (!format || format[1] !== "binary_little_endian") {
    throw new Error(`[parseCompressedPly] unsupported PLY format '${format?.[1]}'; expected binary_little_endian`);
  }
  const elements = parseElements(lines);
  const offsets = /* @__PURE__ */ new Map();
  let at = dataStart;
  for (const el of elements) {
    if (!Number.isFinite(el.count) || el.count < 0) {
      throw new Error(`[parseCompressedPly] element '${el.name}' count is not a non-negative integer`);
    }
    offsets.set(el.name, at);
    at += el.count * el.stride;
  }
  if (at > file.byteLength) {
    throw new Error(
      `[parseCompressedPly] truncated: header declares ${at - dataStart} B of data, but only ${file.byteLength - dataStart} B follow it`
    );
  }
  const chunk = elements.find((e) => e.name === "chunk");
  const vertex = elements.find((e) => e.name === "vertex");
  const numSplats = vertex.count;
  if (chunk.count < Math.ceil(numSplats / CHUNK_SPLATS)) {
    throw new Error(
      `[parseCompressedPly] ${numSplats} splats need ${Math.ceil(numSplats / CHUNK_SPLATS)} chunks, but the file has ${chunk.count}`
    );
  }
  const column = (el, name, type, required) => {
    const p = el.props.find((q) => q.name === name);
    if (!p) {
      if (required) throw new Error(`[parseCompressedPly] PLY is missing the required ${el.name} property '${name}'`);
      return -1;
    }
    const ok = type === "float" ? p.type === "float" || p.type === "float32" : p.type === "uint" || p.type === "uint32";
    if (!ok) throw new Error(`[parseCompressedPly] ${el.name} property '${name}' is ${p.type}; expected ${type}`);
    return p.offset;
  };
  const view = new DataView(file);
  const rangeCols = CHUNK_RANGE.map((n) => column(chunk, n, "float", true));
  const colorCols = CHUNK_COLOR.map((n) => column(chunk, n, "float", false));
  const hasColorRange = colorCols.every((c) => c >= 0);
  const chunkCols = hasColorRange ? [...rangeCols, ...colorCols] : rangeCols;
  const chunkSize = chunkCols.length;
  const chunkData = new Float32Array(chunk.count * chunkSize);
  const chunkBase = offsets.get("chunk");
  for (let c = 0; c < chunk.count; c++) {
    const row = chunkBase + c * chunk.stride;
    for (let k = 0; k < chunkSize; k++) chunkData[c * chunkSize + k] = view.getFloat32(row + chunkCols[k], true);
  }
  const [posCol, rotCol, scaleCol, colorCol] = PACKED.map((n) => column(vertex, n, "uint", true));
  const vertexBase = offsets.get("vertex");
  const out = {
    x: new Float32Array(numSplats),
    y: new Float32Array(numSplats),
    z: new Float32Array(numSplats),
    scale_0: new Float32Array(numSplats),
    scale_1: new Float32Array(numSplats),
    scale_2: new Float32Array(numSplats),
    rot_0: new Float32Array(numSplats),
    rot_1: new Float32Array(numSplats),
    rot_2: new Float32Array(numSplats),
    rot_3: new Float32Array(numSplats),
    f_dc_0: new Float32Array(numSplats),
    f_dc_1: new Float32Array(numSplats),
    f_dc_2: new Float32Array(numSplats),
    opacity: new Float32Array(numSplats)
  };
  const SQRT2 = Math.SQRT2;
  for (let i = 0; i < numSplats; i++) {
    const row = vertexBase + i * vertex.stride;
    const ci = Math.floor(i / CHUNK_SPLATS) * chunkSize;
    const pos = view.getUint32(row + posCol, true);
    out.x[i] = lerp(chunkData[ci], chunkData[ci + 3], unorm(pos >>> 21, 11));
    out.y[i] = lerp(chunkData[ci + 1], chunkData[ci + 4], unorm(pos >>> 11, 10));
    out.z[i] = lerp(chunkData[ci + 2], chunkData[ci + 5], unorm(pos, 11));
    const rot = view.getUint32(row + rotCol, true);
    const a = (unorm(rot >>> 20, 10) - 0.5) * SQRT2;
    const b = (unorm(rot >>> 10, 10) - 0.5) * SQRT2;
    const c = (unorm(rot, 10) - 0.5) * SQRT2;
    const m = Math.sqrt(Math.max(0, 1 - (a * a + b * b + c * c)));
    let qw, qx, qy, qz;
    switch (rot >>> 30) {
      case 0:
        qw = m;
        qx = a;
        qy = b;
        qz = c;
        break;
      case 1:
        qw = a;
        qx = m;
        qy = b;
        qz = c;
        break;
      case 2:
        qw = a;
        qx = b;
        qy = m;
        qz = c;
        break;
      default:
        qw = a;
        qx = b;
        qy = c;
        qz = m;
        break;
    }
    out.rot_0[i] = qw;
    out.rot_1[i] = qx;
    out.rot_2[i] = qy;
    out.rot_3[i] = qz;
    const scale = view.getUint32(row + scaleCol, true);
    out.scale_0[i] = lerp(chunkData[ci + 6], chunkData[ci + 9], unorm(scale >>> 21, 11));
    out.scale_1[i] = lerp(chunkData[ci + 7], chunkData[ci + 10], unorm(scale >>> 11, 10));
    out.scale_2[i] = lerp(chunkData[ci + 8], chunkData[ci + 11], unorm(scale, 11));
    const col = view.getUint32(row + colorCol, true);
    let r = unorm(col >>> 24, 8);
    let g = unorm(col >>> 16, 8);
    let bl = unorm(col >>> 8, 8);
    const alpha = unorm(col, 8);
    if (hasColorRange) {
      r = lerp(chunkData[ci + 12], chunkData[ci + 15], r);
      g = lerp(chunkData[ci + 13], chunkData[ci + 16], g);
      bl = lerp(chunkData[ci + 14], chunkData[ci + 17], bl);
    }
    out.f_dc_0[i] = (r - 0.5) / SH_C02;
    out.f_dc_1[i] = (g - 0.5) / SH_C02;
    out.f_dc_2[i] = (bl - 0.5) / SH_C02;
    out.opacity[i] = alpha <= 0 ? -40 : alpha >= 1 ? 40 : -Math.log(1 / alpha - 1);
  }
  return { numSplats, splats: out };
}

// src/loader/environment/ply.ts
var HEADER_END = "end_header\n";
var MAX_HEADER_BYTES = 64 * 1024;
var PLY_TYPES = {
  char: { size: 1, read: (v, o) => v.getInt8(o) },
  int8: { size: 1, read: (v, o) => v.getInt8(o) },
  uchar: { size: 1, read: (v, o) => v.getUint8(o) },
  uint8: { size: 1, read: (v, o) => v.getUint8(o) },
  short: { size: 2, read: (v, o) => v.getInt16(o, true) },
  int16: { size: 2, read: (v, o) => v.getInt16(o, true) },
  ushort: { size: 2, read: (v, o) => v.getUint16(o, true) },
  uint16: { size: 2, read: (v, o) => v.getUint16(o, true) },
  int: { size: 4, read: (v, o) => v.getInt32(o, true) },
  int32: { size: 4, read: (v, o) => v.getInt32(o, true) },
  uint: { size: 4, read: (v, o) => v.getUint32(o, true) },
  uint32: { size: 4, read: (v, o) => v.getUint32(o, true) },
  float: { size: 4, read: (v, o) => v.getFloat32(o, true) },
  float32: { size: 4, read: (v, o) => v.getFloat32(o, true) },
  double: { size: 8, read: (v, o) => v.getFloat64(o, true) },
  float64: { size: 8, read: (v, o) => v.getFloat64(o, true) }
};
var REQUIRED = [
  "x",
  "y",
  "z",
  "scale_0",
  "scale_1",
  "scale_2",
  "rot_0",
  "rot_1",
  "rot_2",
  "rot_3",
  "f_dc_0",
  "f_dc_1",
  "f_dc_2",
  "opacity"
];
function parseGaussianPly(file) {
  const headerBytes = new Uint8Array(file, 0, Math.min(file.byteLength, MAX_HEADER_BYTES));
  const headerText = new TextDecoder("ascii").decode(headerBytes);
  const end = headerText.indexOf(HEADER_END);
  if (!headerText.startsWith("ply") || end < 0) {
    throw new Error('[parseGaussianPly] not a PLY file: missing "ply" magic or "end_header"');
  }
  const dataStart = end + HEADER_END.length;
  if (isCompressedPlyHeader(headerText.slice(0, end))) {
    return parseCompressedPly(file, headerText.slice(0, end), dataStart);
  }
  let numSplats = 0;
  let stride = 0;
  let inVertex = false;
  let sawVertex = false;
  let skipBefore = 0;
  const props = [];
  for (const raw of headerText.slice(0, end).split("\n")) {
    const tokens = raw.trim().split(/\s+/);
    switch (tokens[0]) {
      case "format":
        if (tokens[1] !== "binary_little_endian") {
          throw new Error(`[parseGaussianPly] unsupported PLY format '${tokens[1]}'; expected binary_little_endian`);
        }
        break;
      case "element":
        inVertex = tokens[1] === "vertex";
        if (inVertex) {
          sawVertex = true;
          numSplats = Number.parseInt(tokens[2], 10);
        } else if (!sawVertex) {
          skipBefore++;
        }
        break;
      case "property": {
        if (!inVertex) break;
        if (tokens[1] === "list") {
          throw new Error("[parseGaussianPly] list properties on the vertex element are not supported");
        }
        const type = PLY_TYPES[tokens[1]];
        if (!type) throw new Error(`[parseGaussianPly] unknown property type '${tokens[1]}'`);
        props.push({ name: tokens[2], type: tokens[1], offset: stride });
        stride += type.size;
        break;
      }
      default:
        break;
    }
  }
  if (!sawVertex) throw new Error("[parseGaussianPly] PLY has no vertex element");
  if (skipBefore > 0) throw new Error("[parseGaussianPly] PLY stores another element before vertex");
  if (!Number.isFinite(numSplats) || numSplats < 0) {
    throw new Error("[parseGaussianPly] PLY vertex count is not a non-negative integer");
  }
  if (dataStart + numSplats * stride > file.byteLength) {
    throw new Error(
      `[parseGaussianPly] truncated: header declares ${numSplats} vertices x ${stride} B, but only ${file.byteLength - dataStart} B follow it`
    );
  }
  const byName = new Map(props.map((p) => [p.name, p]));
  const columns = REQUIRED.map((name) => {
    const p = byName.get(name);
    if (!p) throw new Error(`[parseGaussianPly] PLY is missing the required property '${name}'`);
    return p;
  });
  const out = REQUIRED.map(() => new Float32Array(numSplats));
  const allFloat = columns.every((p) => PLY_TYPES[p.type].size === 4 && p.type.startsWith("float"));
  if (allFloat && stride % 4 === 0 && columns.every((p) => p.offset % 4 === 0)) {
    const aligned = dataStart % 4 === 0 ? new Float32Array(file, dataStart, numSplats * stride / 4) : new Float32Array(file.slice(dataStart, dataStart + numSplats * stride));
    const step = stride / 4;
    for (let c = 0; c < columns.length; c++) {
      const dst = out[c];
      for (let i = 0, o = columns[c].offset / 4; i < numSplats; i++, o += step) dst[i] = aligned[o];
    }
  } else {
    const view = new DataView(file, dataStart);
    for (let c = 0; c < columns.length; c++) {
      const dst = out[c];
      const { offset, type } = columns[c];
      const read = PLY_TYPES[type].read;
      for (let i = 0; i < numSplats; i++) dst[i] = read(view, i * stride + offset);
    }
  }
  const [x, y, z, scale_0, scale_1, scale_2, rot_0, rot_1, rot_2, rot_3, f_dc_0, f_dc_1, f_dc_2, opacity] = out;
  return {
    numSplats,
    splats: { x, y, z, scale_0, scale_1, scale_2, rot_0, rot_1, rot_2, rot_3, f_dc_0, f_dc_1, f_dc_2, opacity }
  };
}

// src/loader/shared/inflate.ts
async function inflateCapped(data, format, maxBytes, headBytes = 0, capFromHead = null) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const chunks = [];
  let total = 0;
  let cap = maxBytes;
  let headPending = capFromHead !== null;
  try {
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      chunks.push(value);
      if (headPending && total >= headBytes) {
        headPending = false;
        const head = new Uint8Array(headBytes);
        let at2 = 0;
        for (const chunk of chunks) {
          if (at2 >= headBytes) break;
          const part = chunk.subarray(0, headBytes - at2);
          head.set(part, at2);
          at2 += part.byteLength;
        }
        cap = Math.min(cap, capFromHead(head));
      }
      if (total > cap) throw new Error(`inflates past the ${cap} bytes it can hold`);
    }
  } catch (err) {
    await reader.cancel().catch(() => {
    });
    throw err;
  }
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

// src/loader/environment/spz-decode.ts
function readSpzHeader(file) {
  if (file.byteLength < 16) return null;
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (view.getUint32(0, true) !== 1347635022) return null;
  const version = view.getUint32(4, true);
  return {
    version,
    numPoints: view.getUint32(8, true),
    shDegree: file[12],
    fractionalBits: file[13],
    antialiased: (file[14] & 1) !== 0,
    numStreams: file[15],
    tocByteOffset: version >= 4 && file.byteLength >= 32 ? view.getUint32(16, true) : 0
  };
}
function checkSpzHeader(head) {
  if (head.version < 1 || head.version > 4) {
    throw new Error(`[spz] this is an SPZ version ${head.version}; this decoder reads 1 to 4`);
  }
  if (head.shDegree > 4) throw new Error(`[spz] spherical-harmonic degree ${head.shDegree} is not a degree`);
  if (!(head.numPoints > 0) || head.numPoints > 1e7) {
    throw new Error(`[spz] ${head.numPoints} points is not a plausible cloud`);
  }
}
function spzStreamSizes(head) {
  const n = head.numPoints;
  const shDim = [0, 3, 8, 15, 24][head.shDegree];
  return [
    // Version 1 stores a half float per axis, 2 onwards 24-bit fixed point.
    (head.version >= 2 ? 9 : 6) * n,
    n,
    3 * n,
    3 * n,
    // Smallest-three from version 3; three signed bytes with w derived before.
    (head.version >= 3 ? 4 : 3) * n,
    shDim * 3 * n
  ];
}
function splitLegacySpz(raw, head) {
  const out = [];
  let at = 16;
  for (const size of spzStreamSizes(head)) {
    if (at + size > raw.byteLength) {
      throw new Error(`[spz] this file ends early: ${raw.byteLength} bytes for a cloud of ${head.numPoints}`);
    }
    out.push(raw.subarray(at, at + size));
    at += size;
  }
  return out;
}
function unpackSpz(streams, head) {
  const n = head.numPoints;
  const [p, alpha, rgb, scale, rot] = streams;
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  if (head.version >= 2) {
    const fixedScale = 1 / (1 << head.fractionalBits);
    const fixed = (k) => ((p[k] | p[k + 1] << 8 | p[k + 2] << 16) << 8 >> 8) * fixedScale;
    for (let i = 0, k = 0; i < n; i++, k += 9) {
      x[i] = fixed(k);
      y[i] = fixed(k + 3);
      z[i] = fixed(k + 6);
    }
  } else {
    const half = (bits) => {
      const sign = bits & 32768 ? -1 : 1;
      const exponent = bits >> 10 & 31;
      const mantissa = bits & 1023;
      if (exponent === 0) return sign * mantissa * 2 ** -24;
      if (exponent === 31) return mantissa !== 0 ? NaN : sign * Infinity;
      return sign * (mantissa + 1024) * 2 ** (exponent - 25);
    };
    for (let i = 0; i < n; i++) {
      x[i] = half(p[i * 6] | p[i * 6 + 1] << 8);
      y[i] = half(p[i * 6 + 2] | p[i * 6 + 3] << 8);
      z[i] = half(p[i * 6 + 4] | p[i * 6 + 5] << 8);
    }
  }
  const opacityOf = new Float32Array(256);
  const colorOf = new Float32Array(256);
  const scaleOf = new Float32Array(256);
  for (let c = 0; c < 256; c++) {
    const a = c / 255;
    opacityOf[c] = Math.log(a / (1 - a));
    colorOf[c] = (c / 255 - 0.5) / 0.15;
    scaleOf[c] = c / 16 - 10;
  }
  const opacity = new Float32Array(n);
  const f_dc_0 = new Float32Array(n), f_dc_1 = new Float32Array(n), f_dc_2 = new Float32Array(n);
  const scale_0 = new Float32Array(n), scale_1 = new Float32Array(n), scale_2 = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    opacity[i] = opacityOf[alpha[i]];
    f_dc_0[i] = colorOf[rgb[j]];
    f_dc_1[i] = colorOf[rgb[j + 1]];
    f_dc_2[i] = colorOf[rgb[j + 2]];
    scale_0[i] = scaleOf[scale[j]];
    scale_1[i] = scaleOf[scale[j + 1]];
    scale_2[i] = scaleOf[scale[j + 2]];
  }
  const rot_0 = new Float32Array(n), rot_1 = new Float32Array(n), rot_2 = new Float32Array(n), rot_3 = new Float32Array(n);
  const q = [rot_1, rot_2, rot_3, rot_0];
  if (head.version >= 3) {
    const view = new DataView(rot.buffer, rot.byteOffset, rot.byteLength);
    const v = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const bits = view.getUint32(i * 4, true);
      const largest = bits >>> 30;
      let sum = 0;
      let shift = 20;
      for (let c = 0; c < 4; c++) {
        if (c === largest) continue;
        const field = bits >>> shift & 1023;
        const mag = (field & 511) / 511 * Math.SQRT1_2;
        v[c] = field & 512 ? -mag : mag;
        sum += v[c] * v[c];
        shift -= 10;
      }
      v[largest] = Math.sqrt(Math.max(0, 1 - sum));
      for (let c = 0; c < 4; c++) q[c][i] = v[c];
    }
  } else {
    for (let i = 0; i < n; i++) {
      const qx = rot[i * 3] / 127.5 - 1;
      const qy = rot[i * 3 + 1] / 127.5 - 1;
      const qz = rot[i * 3 + 2] / 127.5 - 1;
      rot_1[i] = qx;
      rot_2[i] = qy;
      rot_3[i] = qz;
      rot_0[i] = Math.sqrt(Math.max(0, 1 - (qx * qx + qy * qy + qz * qz)));
    }
  }
  return { x, y, z, scale_0, scale_1, scale_2, rot_0, rot_1, rot_2, rot_3, f_dc_0, f_dc_1, f_dc_2, opacity };
}
function mortonOrder(x, y, z) {
  const n = x.length;
  const range = (a) => {
    let min = a[0], max = a[0];
    for (let i = 1; i < n; i++) {
      if (a[i] < min) min = a[i];
      if (a[i] > max) max = a[i];
    }
    return [min, max];
  };
  const spread = (v) => {
    v &= 1023;
    v = (v ^ v << 16) & 4278190335;
    v = (v ^ v << 8) & 50393103;
    v = (v ^ v << 4) & 51130563;
    return (v ^ v << 2) & 153391689;
  };
  const [minX, maxX] = range(x), [minY, maxY] = range(y), [minZ, maxZ] = range(z);
  const sx = minX === maxX ? 0 : 1024 / (maxX - minX);
  const sy = minY === maxY ? 0 : 1024 / (maxY - minY);
  const sz = minZ === maxZ ? 0 : 1024 / (maxZ - minZ);
  const codes = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const ix = Math.min(1023, Math.floor((x[i] - minX) * sx));
    const iy = Math.min(1023, Math.floor((y[i] - minY) * sy));
    const iz = Math.min(1023, Math.floor((z[i] - minZ) * sz));
    codes[i] = (spread(iz) << 2) + (spread(iy) << 1) + spread(ix);
  }
  const counts = new Uint32Array(1 << 15);
  const tmp = new Uint32Array(n);
  for (let i = 0; i < n; i++) counts[codes[i] & 32767]++;
  for (let b = 0, sum = 0; b < counts.length; b++) {
    const c = counts[b];
    counts[b] = sum;
    sum += c;
  }
  for (let i = 0; i < n; i++) tmp[counts[codes[i] & 32767]++] = i;
  const order = new Uint32Array(n);
  counts.fill(0);
  for (let i = 0; i < n; i++) counts[codes[i] >>> 15]++;
  for (let b = 0, sum = 0; b < counts.length; b++) {
    const c = counts[b];
    counts[b] = sum;
    sum += c;
  }
  for (let k = 0; k < n; k++) {
    const i = tmp[k];
    order[counts[codes[i] >>> 15]++] = i;
  }
  return order;
}
function reorderSplats(splats, order) {
  const out = {};
  for (const key of Object.keys(splats)) {
    const src = splats[key];
    const dst = new Float32Array(order.length);
    for (let i = 0; i < order.length; i++) dst[i] = src[order[i]];
    out[key] = dst;
  }
  return out;
}
async function decodeSpzTask(input) {
  let head;
  let streams;
  if ("gzip" in input) {
    let raw;
    try {
      const gz = input.gzip;
      const size = gz.length >= 18 ? new DataView(gz.buffer, gz.byteOffset + gz.length - 4, 4).getUint32(0, true) : 0;
      raw = await inflateCapped(gz, "gzip", size, 16, (bytes) => {
        const inner = readSpzHeader(bytes);
        if (!inner) throw new Error("[spz] these bytes gunzip to something that is not an SPZ");
        if (inner.version >= 4) throw new Error("[spz] a version 4 file should not be gzipped; its streams carry their own");
        checkSpzHeader(inner);
        return 16 + spzStreamSizes(inner).reduce((sum, n) => sum + n, 0) + 65536;
      });
    } catch (err) {
      const message = err.message;
      if (message.startsWith("[spz]")) throw err;
      throw new Error(`[spz] this file is gzipped but does not decompress: ${message}`);
    }
    const parsed = readSpzHeader(raw);
    if (!parsed) throw new Error("[spz] these bytes gunzip to something that is not an SPZ");
    if (parsed.version >= 4) throw new Error("[spz] a version 4 file should not be gzipped; its streams carry their own");
    checkSpzHeader(parsed);
    head = parsed;
    streams = splitLegacySpz(raw, head);
  } else {
    head = input.head;
    streams = input.streams;
  }
  const splats = unpackSpz(streams, head);
  return { numSplats: head.numPoints, splats: reorderSplats(splats, mortonOrder(splats.x, splats.y, splats.z)) };
}

// src/loader/shared/pack-splats-task.ts
function packSplatsInWorker(numSplats, s) {
  const floatView = new Float32Array(1);
  const bitsView = new Uint32Array(floatView.buffer);
  const baseTable = new Uint32Array(512);
  const shiftTable = new Uint32Array(512);
  for (let i = 0; i < 256; ++i) {
    const e = i - 127;
    if (e < -27) {
      baseTable[i] = 0;
      baseTable[i | 256] = 32768;
      shiftTable[i] = shiftTable[i | 256] = 24;
    } else if (e < -14) {
      baseTable[i] = 1024 >> -e - 14;
      baseTable[i | 256] = 1024 >> -e - 14 | 32768;
      shiftTable[i] = shiftTable[i | 256] = -e - 1;
    } else if (e <= 15) {
      baseTable[i] = e + 15 << 10;
      baseTable[i | 256] = e + 15 << 10 | 32768;
      shiftTable[i] = shiftTable[i | 256] = 13;
    } else if (e < 128) {
      baseTable[i] = 31744;
      baseTable[i | 256] = 64512;
      shiftTable[i] = shiftTable[i | 256] = 24;
    } else {
      baseTable[i] = 31744;
      baseTable[i | 256] = 64512;
      shiftTable[i] = shiftTable[i | 256] = 13;
    }
  }
  const toHalf = (v) => {
    floatView[0] = Math.max(-65504, Math.min(65504, v));
    const f = bitsView[0];
    const e = f >> 23 & 511;
    return baseTable[e] + ((f & 8388607) >> shiftTable[e]);
  };
  const SH_C06 = 0.28209479177387814;
  const width2 = Math.max(1, Math.ceil(Math.sqrt(numSplats)));
  const height = Math.max(1, Math.ceil(numSplats / width2));
  const texels = width2 * height;
  const color = new Uint16Array(texels * 4);
  const transformA = new Uint32Array(texels * 4);
  const transformAFloat = new Float32Array(transformA.buffer);
  const transformB = new Uint16Array(texels * 4);
  const centers = new Float32Array(numSplats * 3);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < numSplats; i++) {
    const o = i * 4;
    color[o] = toHalf(s.f_dc_0[i] * SH_C06 + 0.5);
    color[o + 1] = toHalf(s.f_dc_1[i] * SH_C06 + 0.5);
    color[o + 2] = toHalf(s.f_dc_2[i] * SH_C06 + 0.5);
    color[o + 3] = toHalf(1 / (1 + Math.exp(-s.opacity[i])));
    const x = s.x[i], y = s.y[i], z = s.z[i];
    transformAFloat[o] = x;
    transformAFloat[o + 1] = y;
    transformAFloat[o + 2] = z;
    centers[i * 3] = x;
    centers[i * 3 + 1] = y;
    centers[i * 3 + 2] = z;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    let qw = s.rot_0[i], qx = s.rot_1[i], qy = s.rot_2[i], qz = s.rot_3[i];
    const len = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
    if (len === 0) {
      qx = qy = qz = 0;
      qw = 1;
    } else {
      const inv = (qw < 0 ? -1 : 1) / len;
      qx *= inv;
      qy *= inv;
      qz *= inv;
    }
    transformA[o + 3] = (toHalf(qx) | toHalf(qy) << 16) >>> 0;
    transformB[o] = toHalf(Math.exp(s.scale_0[i]));
    transformB[o + 1] = toHalf(Math.exp(s.scale_1[i]));
    transformB[o + 2] = toHalf(Math.exp(s.scale_2[i]));
    transformB[o + 3] = toHalf(qz);
  }
  if (numSplats === 0) {
    minX = minY = minZ = maxX = maxY = maxZ = 0;
  }
  return {
    numSplats,
    width: width2,
    height,
    color,
    transformA,
    transformB,
    centers,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ]
  };
}

// src/loader/shared/sog-decode.ts
function sogCount(meta) {
  return meta.count ?? meta.means.shape?.[0] ?? 0;
}
async function readImagePixels(files) {
  const bitmaps = await Promise.all(
    files.map((bytes) => createImageBitmap(new Blob([bytes]), {
      premultiplyAlpha: "none",
      colorSpaceConversion: "none"
    }))
  );
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
  if (!gl) {
    for (const b of bitmaps) b.close();
    throw new Error("[sog] WebGL2 is not available here to read the SOG images back");
  }
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  try {
    return bitmaps.map((bitmap) => {
      const { width: width2, height } = bitmap;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      const pixels = new Uint8Array(width2 * height * 4);
      gl.readPixels(0, 0, width2, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    });
  } finally {
    for (const b of bitmaps) b.close();
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
function decodeSogPixels(meta, px) {
  const n = sogCount(meta);
  const v2 = meta.version === 2;
  const lerp2 = (a, b, t) => a * (1 - t) + b * t;
  const book = (codebook) => {
    const out2 = (codebook ?? []).slice();
    if (codebook?.[0] === null) out2[0] = out2[1] + (out2[1] - out2[255]) / 255;
    return out2;
  };
  const scaleBook = book(meta.scales.codebook);
  const colorBook = book(meta.sh0.codebook);
  const SH_C06 = 0.28209479177387814;
  const positionTable = (axis) => {
    const out2 = new Float32Array(65536);
    const min = meta.means.mins[axis], max = meta.means.maxs[axis];
    for (let v = 0; v < 65536; v++) {
      const t = lerp2(min, max, v / 65535);
      out2[v] = Math.sign(t) * (Math.exp(Math.abs(t)) - 1);
    }
    return out2;
  };
  const posX = positionTable(0), posY = positionTable(1), posZ = positionTable(2);
  const scaleOf = new Float32Array(768);
  const colorOf = new Float32Array(768);
  for (let c = 0; c < 3; c++) {
    for (let b = 0; b < 256; b++) {
      scaleOf[c * 256 + b] = v2 ? scaleBook[b] : lerp2(meta.scales.mins[c], meta.scales.maxs[c], b / 255);
      const color = 0.5 + (v2 ? colorBook[b] : lerp2(meta.sh0.mins[c], meta.sh0.maxs[c], b / 255)) * SH_C06;
      colorOf[c * 256 + b] = (color - 0.5) / SH_C06;
    }
  }
  const opacityOf = new Float32Array(256);
  for (let b = 0; b < 256; b++) {
    const a = v2 ? b / 255 : 1 / (1 + Math.exp(-lerp2(meta.sh0.mins[3], meta.sh0.maxs[3], b / 255)));
    opacityOf[b] = a <= 0 ? -40 : a >= 1 ? 40 : -Math.log(1 / a - 1);
  }
  const out = {};
  for (const key of ["x", "y", "z", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3", "f_dc_0", "f_dc_1", "f_dc_2", "opacity"]) {
    out[key] = new Float32Array(n);
  }
  const { means_l: ml, means_u: mu, quats: qd, scales: sd, sh0: cd } = px;
  let qx = 0, qy = 0, qz = 0, qw = 1;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out.x[i] = posX[(mu[o] << 8) + ml[o]];
    out.y[i] = posY[(mu[o + 1] << 8) + ml[o + 1]];
    out.z[i] = posZ[(mu[o + 2] << 8) + ml[o + 2]];
    const a = (qd[o] / 255 - 0.5) * Math.SQRT2;
    const b = (qd[o + 1] / 255 - 0.5) * Math.SQRT2;
    const c = (qd[o + 2] / 255 - 0.5) * Math.SQRT2;
    const d = Math.sqrt(Math.max(0, 1 - (a * a + b * b + c * c)));
    switch (qd[o + 3] - 252) {
      case 0:
        qx = a;
        qy = b;
        qz = c;
        qw = d;
        break;
      case 1:
        qx = d;
        qy = b;
        qz = c;
        qw = a;
        break;
      case 2:
        qx = b;
        qy = d;
        qz = c;
        qw = a;
        break;
      case 3:
        qx = b;
        qy = c;
        qz = d;
        qw = a;
        break;
    }
    out.rot_0[i] = qw;
    out.rot_1[i] = qx;
    out.rot_2[i] = qy;
    out.rot_3[i] = qz;
    out.scale_0[i] = scaleOf[sd[o]];
    out.scale_1[i] = scaleOf[256 + sd[o + 1]];
    out.scale_2[i] = scaleOf[512 + sd[o + 2]];
    out.f_dc_0[i] = colorOf[cd[o]];
    out.f_dc_1[i] = colorOf[256 + cd[o + 1]];
    out.f_dc_2[i] = colorOf[512 + cd[o + 2]];
    out.opacity[i] = opacityOf[cd[o + 3]];
  }
  return out;
}
async function decodeSogTask(input) {
  const [means_l, means_u, quats, scales, sh0] = await readImagePixels(input.images);
  const numSplats = sogCount(input.meta);
  for (const p of [means_l, means_u, quats, scales, sh0]) {
    if (p.length < numSplats * 4) throw new Error(`[sog] an image holds ${p.length / 4} pixels for ${numSplats} splats`);
  }
  return { numSplats, splats: decodeSogPixels(input.meta, { means_l, means_u, quats, scales, sh0 }) };
}

// src/loader/shared/decode-worker.ts
async function runTask(task, input) {
  const { numSplats, splats } = task === "spz" ? await decodeSpzTask(input) : await decodeSogTask(input);
  return packSplatsInWorker(numSplats, splats);
}
var WORKER_FUNCTIONS = [
  inflateCapped,
  readSpzHeader,
  checkSpzHeader,
  spzStreamSizes,
  splitLegacySpz,
  unpackSpz,
  mortonOrder,
  reorderSplats,
  decodeSpzTask,
  sogCount,
  readImagePixels,
  decodeSogPixels,
  decodeSogTask,
  packSplatsInWorker,
  runTask
];
function workerSource() {
  const functions = WORKER_FUNCTIONS.map((f) => `const ${f.name} = (${f.toString()});`).join("\n");
  return `${functions}
    self.postMessage({ ready: true });
    self.onmessage = async (e) => {
      const { id, task, input } = e.data;
      try {
        const out = await ${runTask.name}(task, input);
        self.postMessage({ id, ok: true, out }, [out.color.buffer, out.transformA.buffer, out.transformB.buffer, out.centers.buffer]);
      } catch (err) {
        self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    };
  `;
}
var worker = null;
var workerReady = null;
var workersUnavailable = false;
var nextId = 0;
var pending = /* @__PURE__ */ new Map();
function spawn() {
  let w;
  try {
    const url = URL.createObjectURL(new Blob([workerSource()], { type: "text/javascript" }));
    w = new Worker(url, { name: "splat-decode" });
    URL.revokeObjectURL(url);
  } catch {
    return Promise.resolve(false);
  }
  worker = w;
  let started = false;
  let settle;
  const ready = new Promise((resolve) => {
    settle = resolve;
  });
  w.onmessage = (e) => {
    if (e.data.ready) {
      started = true;
      settle(true);
      return;
    }
    const entry = pending.get(e.data.id);
    if (!entry) return;
    pending.delete(e.data.id);
    if (e.data.ok) entry.resolve(e.data.out);
    else entry.reject(new Error(e.data.error));
  };
  const fail2 = (detail) => {
    w.terminate();
    if (worker === w) {
      worker = null;
      workerReady = null;
    }
    if (!started) {
      workersUnavailable = true;
      settle(false);
      return;
    }
    const failure = new Error(`[splat-engine-three] the decode worker failed${detail ? `: ${detail}` : ""}`);
    const failed = [...pending.values()];
    pending.clear();
    for (const p of failed) p.reject(failure);
  };
  w.onerror = (e) => fail2(e.message);
  w.onmessageerror = () => fail2("a reply could not be read");
  return ready;
}
async function runDecodeTask(task, input, transfer) {
  if (typeof Worker === "undefined" || workersUnavailable) return runTask(task, input);
  if (!await (workerReady ??= spawn())) {
    workersUnavailable = true;
    return runTask(task, input);
  }
  if (!worker) return runDecodeTask(task, input, transfer);
  const id = nextId++;
  const result = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  worker.postMessage({ id, task, input }, transfer);
  return result;
}

// src/loader/environment/spz.ts
var zstd = null;
function zstdDecoder() {
  if (!zstd) {
    zstd = import("zstddec").then(async ({ ZSTDDecoder }) => {
      const decoder = new ZSTDDecoder();
      await decoder.init();
      return decoder;
    });
    zstd.catch(() => {
      zstd = null;
    });
  }
  return zstd;
}
async function inflateV4(file, head) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const sizes = spzStreamSizes(head);
  const present = sizes.filter((size) => size > 0);
  if (present.length !== head.numStreams) {
    throw new Error(
      `[spz] the header says ${head.numStreams} streams; a cloud of ${head.numPoints} points with SH degree ${head.shDegree} has ${present.length}`
    );
  }
  const toc = head.tocByteOffset;
  if (toc < 32 || toc + present.length * 16 > file.byteLength) {
    throw new Error(`[spz] the table of contents is not inside the file (at ${toc})`);
  }
  const decoder = await zstdDecoder();
  const names = ["positions", "alphas", "colors", "scales", "rotations"];
  const streams = [];
  let at = toc + present.length * 16;
  for (let i = 0; i < names.length; i++) {
    const compressed = Number(view.getBigUint64(toc + i * 16, true));
    const size = Number(view.getBigUint64(toc + i * 16 + 8, true));
    if (size !== sizes[i]) {
      throw new Error(`[spz] the ${names[i]} stream says ${size} bytes, not the ${sizes[i]} that ${head.numPoints} points need`);
    }
    if (at + compressed > file.byteLength) throw new Error(`[spz] the ${names[i]} stream runs past the end of the file`);
    const out = decoder.decode(file.subarray(at, at + compressed), size);
    if (out.byteLength !== size) throw new Error(`[spz] the ${names[i]} stream does not decompress`);
    streams.push(out);
    at += compressed;
  }
  streams.push(new Uint8Array(0));
  return streams;
}
async function decodeSpz(file) {
  const head = readSpzHeader(file);
  if (!head) {
    if (file.byteLength < 2 || file[0] !== 31 || file[1] !== 139) {
      throw new Error(`[spz] these ${file.byteLength} bytes are not an SPZ: no "NGSP" header and no gzip wrapper`);
    }
    return runDecodeTask("spz", { gzip: file }, []);
  }
  checkSpzHeader(head);
  if (head.version !== 4) {
    throw new Error(`[spz] an uncompressed version ${head.version} file; versions before 4 are read gzipped`);
  }
  const streams = await inflateV4(file, head);
  return runDecodeTask("spz", { head, streams }, streams.map((s) => s.buffer));
}

// src/loader/shared/sog.ts
function resolveUrl(url, base) {
  return new URL(url, new URL(base, globalThis.location?.href)).href;
}
async function fetchBytes(url) {
  const res = await cachedFetch(url);
  if (!res.ok) throw new Error(`[sog] fetch failed (${res.status}): ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}
function decodeImages(meta, images) {
  return runDecodeTask("sog", { meta, images }, images.map((b) => b.buffer));
}
function imageFiles(meta) {
  const [means_l, means_u] = meta.means.files;
  return [means_l, means_u, meta.quats.files[0], meta.scales.files[0], meta.sh0.files[0]];
}
async function loadSogMeta(url) {
  const res = await cachedFetch(url);
  if (!res.ok) throw new Error(`[sog] fetch failed (${res.status}): ${url}`);
  const meta = await res.json();
  const images = await Promise.all(imageFiles(meta).map((file) => fetchBytes(resolveUrl(file, url))));
  return decodeImages(meta, images);
}
var SOG_ENTRY_MAX_BYTES = 256 * 1024 * 1024;
var SOG_INFLATE_MAX_BYTES = 1024 * 1024 * 1024;
async function unzip(file) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let eocd = -1;
  for (let i = file.byteLength - 22; i >= Math.max(0, file.byteLength - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 101010256) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("[sog] not a .sog bundle: no zip directory");
  const entries = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const names = new TextDecoder();
  const out = /* @__PURE__ */ new Map();
  let inflated = 0;
  for (let e = 0; e < entries; e++) {
    if (view.getUint32(at, true) !== 33639248) throw new Error("[sog] the zip directory is corrupt");
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const uncompressed = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const skip = nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const name = names.decode(file.subarray(at + 46, at + 46 + nameLength));
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = file.subarray(start, start + compressed);
    if (method === 0) {
      out.set(name, data.slice());
    } else if (method === 8) {
      try {
        const cap = Math.min(uncompressed, data.byteLength * 1032 + 64, SOG_ENTRY_MAX_BYTES, SOG_INFLATE_MAX_BYTES - inflated);
        const bytes = await inflateCapped(data, "deflate-raw", cap);
        inflated += bytes.byteLength;
        out.set(name, bytes);
      } catch (err) {
        throw new Error(`[sog] '${name}' does not inflate: ${err.message}`);
      }
    } else {
      throw new Error(`[sog] '${name}' uses zip compression method ${method}; only stored and deflated entries are read`);
    }
    at += 46 + skip;
  }
  return out;
}
async function decodeSogBundle(file) {
  const files = await unzip(file);
  const metaBytes = files.get("meta.json");
  if (!metaBytes) throw new Error("[sog] the bundle has no meta.json");
  const meta = JSON.parse(new TextDecoder().decode(metaBytes));
  const images = imageFiles(meta).map((name) => {
    const bytes = files.get(name);
    if (!bytes) throw new Error(`[sog] the bundle has no '${name}'`);
    return bytes;
  });
  return decodeImages(meta, images);
}

// src/loader/shared/asset-loader.ts
function fileNameOf(url) {
  return url.split(/[?#]/)[0].split("/").pop() || "splat";
}
function splatFormatOf(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ply")) return "ply";
  if (lower.endsWith(".spz")) return "spz";
  if (lower.endsWith(".sog")) return "sog";
  if (lower.endsWith("meta.json")) return "sog-meta";
  return null;
}
var _shareResources = false;
var _shared = /* @__PURE__ */ new Map();
function setShareSplatResources(enabled) {
  _shareResources = enabled;
  if (!enabled) _shared.clear();
}
function sharedDecode(kind, url, decode) {
  if (!_shareResources) return decode();
  const key = `${kind}:${cacheKeyFor(url)}`;
  let entry = _shared.get(key);
  if (!entry) {
    entry = decode();
    _shared.set(key, entry);
    entry.catch(() => {
      if (_shared.get(key) === entry) _shared.delete(key);
    });
  }
  return entry;
}
function unsupportedFormat(filename) {
  return new Error(
    `[splat-engine-three] unsupported splat format '${filename}'; expected .ply, .spz, .sog or a SOG meta.json`
  );
}
async function decodeSplatFile(data, filename) {
  switch (splatFormatOf(filename)) {
    case "ply": {
      const { numSplats, splats } = parseGaussianPly(data);
      return { packed: packSplats(numSplats, splats) };
    }
    case "spz":
      return { packed: await decodeSpz(new Uint8Array(data)) };
    case "sog":
      return { packed: await decodeSogBundle(new Uint8Array(data)) };
    default:
      throw unsupportedFormat(filename);
  }
}
function loadSplatSource(url, filename = fileNameOf(url)) {
  return sharedDecode("splat", url, () => fetchSplatSource(url, filename));
}
async function fetchSplatSource(url, filename = fileNameOf(url)) {
  const format = splatFormatOf(filename);
  if (!format) throw unsupportedFormat(filename);
  if (format === "sog-meta") return { packed: await loadSogMeta(url) };
  const res = await cachedFetch(url);
  if (!res.ok) throw new Error(`[splat-engine-three] fetch failed (${res.status}): ${url}`);
  return decodeSplatFile(await res.arrayBuffer(), filename);
}
async function loadSplatAsset(engine, url, filename) {
  if (engine.destroyed) throw new EngineDisposedError("loadSplatAsset");
  const source = await loadSplatSource(url, filename);
  if (engine.destroyed) throw new EngineDisposedError("loadSplatAsset");
  const splat = new Splat(engine, source);
  splat.object3D.name = (filename ?? fileNameOf(url)).replace(/\.\w+$/, "");
  return splat;
}

// src/loader/character/types.ts
var CharacterBundleError = class extends Error {
  category;
  constructor(category, message) {
    super(`[${category}] ${message}`);
    this.name = "CharacterBundleError";
    this.category = category;
  }
};

// src/loader/character/legacy/interleaved-splat.ts
var CHARACTER_BUNDLE_MAGIC = "VFCHARB1";
var FIRST_PLANAR_VERSION = 3;
var SH_C03 = 0.28209479177387814;
var _f16Buf = new ArrayBuffer(4);
var _f16U32 = new Uint32Array(_f16Buf);
var _f16F32 = new Float32Array(_f16Buf);
function f16ToF32(h) {
  const sign = (h & 32768) << 16;
  const exp = (h & 31744) >> 10;
  const frac = h & 1023;
  let bits;
  if (exp === 0) {
    if (frac === 0) {
      bits = sign;
    } else {
      let e = -14;
      let m = frac;
      while ((m & 1024) === 0) {
        m <<= 1;
        e--;
      }
      m &= 1023;
      bits = sign | e + 127 << 23 | m << 13;
    }
  } else if (exp === 31) {
    bits = sign | 2139095040 | frac << 13;
  } else {
    bits = sign | exp - 15 + 127 << 23 | frac << 13;
  }
  _f16U32[0] = bits;
  return _f16F32[0];
}
function parseBinaryGsplat(bundleBuffer) {
  if (bundleBuffer.byteLength < 12) {
    throw new Error("Character bundle too small");
  }
  const bundleView = new DataView(bundleBuffer);
  const magic = new TextDecoder().decode(new Uint8Array(bundleBuffer, 0, CHARACTER_BUNDLE_MAGIC.length));
  if (magic !== CHARACTER_BUNDLE_MAGIC) {
    throw new Error(`Invalid character bundle magic: ${magic}`);
  }
  const headerLength = bundleView.getUint32(CHARACTER_BUNDLE_MAGIC.length, true);
  const headerStart = CHARACTER_BUNDLE_MAGIC.length + 4;
  const headerEnd = headerStart + headerLength;
  if (headerEnd > bundleBuffer.byteLength) {
    throw new Error("Character bundle header length out of range");
  }
  const headerText = new TextDecoder().decode(new Uint8Array(bundleBuffer, headerStart, headerLength));
  const header = JSON.parse(headerText);
  if (header.format !== "vfa3d-charbin") {
    throw new Error(`Unsupported character bundle format: ${header.format}`);
  }
  if (header.version >= FIRST_PLANAR_VERSION) {
    throw new Error(
      `Character bundle declares version ${header.version} under the ${CHARACTER_BUNDLE_MAGIC} magic; planar payloads must be published as VFCHARB2`
    );
  }
  const payloadStart = headerEnd;
  const chunkBuffer = (chunk) => {
    if (!chunk) return null;
    const start = payloadStart + chunk.offset;
    const end = start + chunk.length;
    if (start < payloadStart || end > bundleBuffer.byteLength || start > end) {
      throw new Error("Character bundle chunk range out of bounds");
    }
    return bundleBuffer.slice(start, end);
  };
  const numSplats = header.numSplats;
  const splatsBuffer = chunkBuffer(header.chunks.splats);
  if (!splatsBuffer) throw new Error("Missing splats chunk");
  const splatData = new DataView(splatsBuffer);
  const storage_x = new Float32Array(numSplats);
  const storage_y = new Float32Array(numSplats);
  const storage_z = new Float32Array(numSplats);
  const storage_scale_0 = new Float32Array(numSplats);
  const storage_scale_1 = new Float32Array(numSplats);
  const storage_scale_2 = new Float32Array(numSplats);
  const storage_rot_0 = new Float32Array(numSplats);
  const storage_rot_1 = new Float32Array(numSplats);
  const storage_rot_2 = new Float32Array(numSplats);
  const storage_rot_3 = new Float32Array(numSplats);
  const storage_f_dc_0 = new Float32Array(numSplats);
  const storage_f_dc_1 = new Float32Array(numSplats);
  const storage_f_dc_2 = new Float32Array(numSplats);
  const storage_opacity = new Float32Array(numSplats);
  const isFp16 = header.encoding?.precision === "fp16";
  let offset = 0;
  if (isFp16) {
    for (let i = 0; i < numSplats; i++) {
      storage_x[i] = f16ToF32(splatData.getUint16(offset + 0, true));
      storage_y[i] = f16ToF32(splatData.getUint16(offset + 2, true));
      storage_z[i] = f16ToF32(splatData.getUint16(offset + 4, true));
      offset += 6;
      const scaleX = f16ToF32(splatData.getUint16(offset + 0, true));
      const scaleY = f16ToF32(splatData.getUint16(offset + 2, true));
      const scaleZ = f16ToF32(splatData.getUint16(offset + 4, true));
      storage_scale_0[i] = Math.log(Math.max(scaleX, 1e-8));
      storage_scale_1[i] = Math.log(Math.max(scaleY, 1e-8));
      storage_scale_2[i] = Math.log(Math.max(scaleZ, 1e-8));
      offset += 6;
      const qx = f16ToF32(splatData.getUint16(offset + 0, true));
      const qy = f16ToF32(splatData.getUint16(offset + 2, true));
      const qz = f16ToF32(splatData.getUint16(offset + 4, true));
      const qw = f16ToF32(splatData.getUint16(offset + 6, true));
      storage_rot_0[i] = qw;
      storage_rot_1[i] = qx;
      storage_rot_2[i] = qy;
      storage_rot_3[i] = qz;
      offset += 8;
      const r = splatData.getUint8(offset + 0);
      const g = splatData.getUint8(offset + 1);
      const b = splatData.getUint8(offset + 2);
      storage_f_dc_0[i] = (r / 255 - 0.5) / SH_C03;
      storage_f_dc_1[i] = (g / 255 - 0.5) / SH_C03;
      storage_f_dc_2[i] = (b / 255 - 0.5) / SH_C03;
      offset += 4;
      const opacity = f16ToF32(splatData.getUint16(offset + 0, true));
      const clampedOpacity = Math.max(1e-4, Math.min(0.9999, opacity));
      storage_opacity[i] = -Math.log(1 / clampedOpacity - 1);
      offset += 2;
    }
  } else {
    for (let i = 0; i < numSplats; i++) {
      storage_x[i] = splatData.getFloat32(offset + 0, true);
      storage_y[i] = splatData.getFloat32(offset + 4, true);
      storage_z[i] = splatData.getFloat32(offset + 8, true);
      offset += 12;
      const scaleX = splatData.getFloat32(offset + 0, true);
      const scaleY = splatData.getFloat32(offset + 4, true);
      const scaleZ = splatData.getFloat32(offset + 8, true);
      storage_scale_0[i] = Math.log(Math.max(scaleX, 1e-8));
      storage_scale_1[i] = Math.log(Math.max(scaleY, 1e-8));
      storage_scale_2[i] = Math.log(Math.max(scaleZ, 1e-8));
      offset += 12;
      const qx = splatData.getFloat32(offset + 0, true);
      const qy = splatData.getFloat32(offset + 4, true);
      const qz = splatData.getFloat32(offset + 8, true);
      const qw = splatData.getFloat32(offset + 12, true);
      storage_rot_0[i] = qw;
      storage_rot_1[i] = qx;
      storage_rot_2[i] = qy;
      storage_rot_3[i] = qz;
      offset += 16;
      const r = splatData.getUint8(offset + 0);
      const g = splatData.getUint8(offset + 1);
      const b = splatData.getUint8(offset + 2);
      storage_f_dc_0[i] = (r / 255 - 0.5) / SH_C03;
      storage_f_dc_1[i] = (g / 255 - 0.5) / SH_C03;
      storage_f_dc_2[i] = (b / 255 - 0.5) / SH_C03;
      offset += 4;
      const opacity = splatData.getFloat32(offset + 0, true);
      const clampedOpacity = Math.max(1e-4, Math.min(0.9999, opacity));
      storage_opacity[i] = -Math.log(1 / clampedOpacity - 1);
      offset += 4;
    }
  }
  let boneIndices;
  let boneWeights;
  const weightsBuffer = chunkBuffer(header.chunks.weights);
  if (weightsBuffer) {
    const topK = Math.max(1, header.encoding?.weights?.topK ?? 4);
    const indexBytes = 2;
    const weightBytes = isFp16 ? 2 : 4;
    const weightsData = new DataView(weightsBuffer);
    boneIndices = new Uint16Array(numSplats * topK);
    boneWeights = new Float32Array(numSplats * topK);
    let wOffset = 0;
    for (let i = 0; i < numSplats; i++) {
      for (let j = 0; j < topK; j++) {
        boneIndices[i * topK + j] = weightsData.getUint16(wOffset + j * 2, true);
      }
      wOffset += topK * indexBytes;
      if (isFp16) {
        for (let j = 0; j < topK; j++) {
          boneWeights[i * topK + j] = f16ToF32(weightsData.getUint16(wOffset + j * 2, true));
        }
      } else {
        for (let j = 0; j < topK; j++) {
          boneWeights[i * topK + j] = weightsData.getFloat32(wOffset + j * 4, true);
        }
      }
      wOffset += topK * weightBytes;
    }
  }
  let animationArray;
  let animNumFrames = 0;
  let animNumBones = 0;
  if (header.animation && header.animation.numFrames > 0 && header.animation.numBones > 0) {
    const animationBuffer = chunkBuffer(header.chunks.animation);
    if (animationBuffer) {
      const FLOATS_PER_BONE = 16;
      animNumBones = header.animation.numBones;
      animNumFrames = header.animation.numFrames;
      const expectedSize = animNumFrames * animNumBones * FLOATS_PER_BONE * 4;
      if (animationBuffer.byteLength !== expectedSize) {
        const actualBoneCount = animationBuffer.byteLength / 4 / (animNumFrames * FLOATS_PER_BONE);
        if (Number.isInteger(actualBoneCount) && actualBoneCount > 0) {
          animNumBones = actualBoneCount;
        }
      }
      animationArray = new Float32Array(animationBuffer);
    }
  }
  let jointsArray;
  if (header.joints) {
    const jointsBuffer = chunkBuffer(header.chunks.joints);
    if (jointsBuffer) {
      const FLOATS_PER_JOINT = 3;
      const expectedJointsSize = header.joints.count * FLOATS_PER_JOINT * 4;
      if (jointsBuffer.byteLength === expectedJointsSize) {
        jointsArray = new Float32Array(jointsBuffer);
      }
    }
  }
  const transferables = [
    storage_x.buffer,
    storage_y.buffer,
    storage_z.buffer,
    storage_scale_0.buffer,
    storage_scale_1.buffer,
    storage_scale_2.buffer,
    storage_rot_0.buffer,
    storage_rot_1.buffer,
    storage_rot_2.buffer,
    storage_rot_3.buffer,
    storage_f_dc_0.buffer,
    storage_f_dc_1.buffer,
    storage_f_dc_2.buffer,
    storage_opacity.buffer
  ];
  if (boneIndices) transferables.push(boneIndices.buffer);
  if (boneWeights) transferables.push(boneWeights.buffer);
  if (animationArray) transferables.push(animationArray.buffer);
  if (jointsArray) transferables.push(jointsArray.buffer);
  const result = {
    header,
    numSplats,
    splats: {
      x: storage_x,
      y: storage_y,
      z: storage_z,
      scale_0: storage_scale_0,
      scale_1: storage_scale_1,
      scale_2: storage_scale_2,
      rot_0: storage_rot_0,
      rot_1: storage_rot_1,
      rot_2: storage_rot_2,
      rot_3: storage_rot_3,
      f_dc_0: storage_f_dc_0,
      f_dc_1: storage_f_dc_1,
      f_dc_2: storage_f_dc_2,
      opacity: storage_opacity
    },
    boneIndices: boneIndices ?? null,
    boneWeights: boneWeights ?? null,
    animationArray: animationArray ?? null,
    animNumFrames,
    animNumBones,
    jointsArray: jointsArray ?? null
  };
  return { result, transferables };
}

// src/loader/character/legacy/planar-splat.ts
var SH_C04 = 0.28209479177387814;
var OPACITY_CLAMP_LO = 1e-4;
var OPACITY_CLAMP_HI = 0.9999;
var MIN_SCALE = 1e-8;
var PLANAR_CONTAINERS = {
  VFCHARB2: "vfa3d-charb2",
  VSPLAT01: "vsplat-planar"
};
var FIRST_PLANAR_VERSION2 = 3;
var PLANE_CODECS = /* @__PURE__ */ new Set(["gzip", "deflate", "deflate-raw"]);
var BYTES_PER_ELEMENT = { f32: 4, f16: 2, u16: 2, u8: 1 };
var NativeFloat16Array = globalThis.Float16Array;
var _f16Buf2 = new ArrayBuffer(4);
var _f16U322 = new Uint32Array(_f16Buf2);
var _f16F322 = new Float32Array(_f16Buf2);
function f16ToF322(h) {
  const sign = (h & 32768) << 16;
  const exp = (h & 31744) >> 10;
  const frac = h & 1023;
  let bits;
  if (exp === 0) {
    if (frac === 0) {
      bits = sign;
    } else {
      let e = -14;
      let m = frac;
      while ((m & 1024) === 0) {
        m <<= 1;
        e--;
      }
      m &= 1023;
      bits = sign | e + 127 << 23 | m << 13;
    }
  } else if (exp === 31) {
    bits = sign | 2139095040 | frac << 13;
  } else {
    bits = sign | exp - 15 + 127 << 23 | frac << 13;
  }
  _f16U322[0] = bits;
  return _f16F322[0];
}
function readMagic(buffer) {
  if (buffer.byteLength < 12) return "";
  return new TextDecoder().decode(new Uint8Array(buffer, 0, 8));
}
function isPlanarMagic(magic) {
  return Object.prototype.hasOwnProperty.call(PLANAR_CONTAINERS, magic);
}
async function inflate(src, codec) {
  const stream = new Blob([src]).stream().pipeThrough(new DecompressionStream(codec));
  return await new Response(stream).arrayBuffer();
}
async function resolvePlanes(buffer, header, planeStart) {
  const out = {};
  for (const [name, p] of Object.entries(header.planes)) {
    const start = planeStart + p.offset;
    if (start + p.length > buffer.byteLength) {
      throw new Error(`Planar plane out of bounds: ${name}`);
    }
    const expected = p.components * p.count * BYTES_PER_ELEMENT[p.dtype];
    if (p.compression) {
      if (!PLANE_CODECS.has(p.compression)) {
        throw new Error(`Planar plane ${name}: unsupported compression ${p.compression}`);
      }
      const buf = await inflate(new Uint8Array(buffer, start, p.length), p.compression);
      if (buf.byteLength !== (p.uncompressedLength ?? expected)) {
        throw new Error(
          `Planar plane ${name}: inflated to ${buf.byteLength} B, header says ${p.uncompressedLength ?? expected} B`
        );
      }
      if (buf.byteLength !== expected) {
        throw new Error(`Planar plane ${name}: ${buf.byteLength} B, expected ${expected} B`);
      }
      out[name] = { ...p, buf, base: 0 };
    } else {
      if (p.length !== expected) {
        throw new Error(`Planar plane ${name}: ${p.length} B, expected ${expected} B`);
      }
      out[name] = { ...p, buf: buffer, base: start };
    }
  }
  return out;
}
async function parsePlanarSplats(buffer) {
  const magic = readMagic(buffer);
  const expectedFormat = PLANAR_CONTAINERS[magic];
  if (!expectedFormat) {
    throw new Error(`Invalid planar character bundle magic: ${magic}`);
  }
  const view = new DataView(buffer);
  const headerLength = view.getUint32(8, true);
  const headerStart = 12;
  const planeStart = headerStart + headerLength;
  if (planeStart > buffer.byteLength) throw new Error("Planar header length out of range");
  const header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, headerStart, headerLength))
  );
  if (header.format !== expectedFormat) {
    throw new Error(
      `Planar bundle ${magic} declares format '${header.format}', expected '${expectedFormat}'`
    );
  }
  if (!(header.version >= FIRST_PLANAR_VERSION2)) {
    throw new Error(
      `Planar bundle ${magic} declares version ${header.version}, expected >= ${FIRST_PLANAR_VERSION2}`
    );
  }
  if (header.precision !== "fp16" && header.precision !== "q23") {
    throw new Error(`Unsupported planar precision: ${String(header.precision)}`);
  }
  if (!header.planes) throw new Error("Planar bundle has no plane table");
  if (planeStart % 4 !== 0) throw new Error("Planar plane block is not 4-byte aligned");
  const numSplats = header.numSplats;
  const topK = header.topK ?? 4;
  const isQ23 = header.precision === "q23";
  const resolved = await resolvePlanes(buffer, header, planeStart);
  const plane = (name) => {
    const p = resolved[name];
    if (!p) throw new Error(`Planar bundle missing plane: ${name}`);
    return p;
  };
  const componentOffset = (p, c) => p.base + c * p.count * BYTES_PER_ELEMENT[p.dtype];
  const readF16 = (p, c, out) => {
    const off = componentOffset(p, c);
    if (NativeFloat16Array) {
      out.set(new NativeFloat16Array(p.buf, off, p.count));
      return out;
    }
    const dv = new DataView(p.buf, off, p.count * 2);
    for (let i = 0; i < p.count; i++) out[i] = f16ToF322(dv.getUint16(i * 2, true));
    return out;
  };
  const readU8 = (p, c) => new Uint8Array(p.buf, componentOffset(p, c), p.count);
  const readU16 = (p, c) => new Uint16Array(p.buf, componentOffset(p, c), p.count);
  const readUint = (p, c) => p.dtype === "u8" ? readU8(p, c) : readU16(p, c);
  const storage_x = new Float32Array(numSplats);
  const storage_y = new Float32Array(numSplats);
  const storage_z = new Float32Array(numSplats);
  const storage_scale_0 = new Float32Array(numSplats);
  const storage_scale_1 = new Float32Array(numSplats);
  const storage_scale_2 = new Float32Array(numSplats);
  const storage_rot_0 = new Float32Array(numSplats);
  const storage_rot_1 = new Float32Array(numSplats);
  const storage_rot_2 = new Float32Array(numSplats);
  const storage_rot_3 = new Float32Array(numSplats);
  const storage_f_dc_0 = new Float32Array(numSplats);
  const storage_f_dc_1 = new Float32Array(numSplats);
  const storage_f_dc_2 = new Float32Array(numSplats);
  const storage_opacity = new Float32Array(numSplats);
  const posPlane = plane("position");
  const scalePlane = plane("scale");
  const rotPlane = plane("rotation");
  const colorPlane = plane("color");
  const opacityPlane = plane("opacity");
  const posOut = [storage_x, storage_y, storage_z];
  if (isQ23) {
    const bmin = header.bounds.min;
    const bmax = header.bounds.max;
    for (let c = 0; c < 3; c++) {
      const q = readU16(posPlane, c);
      const lo = bmin[c];
      const step = (bmax[c] - lo) / 65535;
      const out = posOut[c];
      for (let i = 0; i < numSplats; i++) out[i] = lo + q[i] * step;
    }
  } else {
    for (let c = 0; c < 3; c++) readF16(posPlane, c, posOut[c]);
  }
  const scaleOut = [storage_scale_0, storage_scale_1, storage_scale_2];
  if (isQ23) {
    const lsMin = header.logScale.min;
    const lsMax = header.logScale.max;
    for (let c = 0; c < 3; c++) {
      const q = readU8(scalePlane, c);
      const lo = lsMin[c];
      const step = (lsMax[c] - lo) / 255;
      const out = scaleOut[c];
      for (let i = 0; i < numSplats; i++) out[i] = lo + q[i] * step;
    }
  } else {
    for (let c = 0; c < 3; c++) {
      const out = readF16(scalePlane, c, scaleOut[c]);
      for (let i = 0; i < numSplats; i++) out[i] = Math.log(Math.max(out[i], MIN_SCALE));
    }
  }
  if (isQ23) {
    const qx = readU8(rotPlane, 0);
    const qy = readU8(rotPlane, 1);
    const qz = readU8(rotPlane, 2);
    for (let i = 0; i < numSplats; i++) {
      const x = qx[i] / 255 * 2 - 1;
      const y = qy[i] / 255 * 2 - 1;
      const z = qz[i] / 255 * 2 - 1;
      storage_rot_0[i] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      storage_rot_1[i] = x;
      storage_rot_2[i] = y;
      storage_rot_3[i] = z;
    }
  } else {
    readF16(rotPlane, 0, storage_rot_1);
    readF16(rotPlane, 1, storage_rot_2);
    readF16(rotPlane, 2, storage_rot_3);
    readF16(rotPlane, 3, storage_rot_0);
  }
  const dcOut = [storage_f_dc_0, storage_f_dc_1, storage_f_dc_2];
  for (let c = 0; c < 3; c++) {
    const src = readU8(colorPlane, c);
    const out = dcOut[c];
    for (let i = 0; i < numSplats; i++) out[i] = (src[i] / 255 - 0.5) / SH_C04;
  }
  if (isQ23) {
    const lo = header.logitOpacity.min;
    const step = (header.logitOpacity.max - lo) / 255;
    const q = readU8(opacityPlane, 0);
    for (let i = 0; i < numSplats; i++) storage_opacity[i] = lo + q[i] * step;
  } else {
    readF16(opacityPlane, 0, storage_opacity);
    for (let i = 0; i < numSplats; i++) {
      const a = Math.max(OPACITY_CLAMP_LO, Math.min(OPACITY_CLAMP_HI, storage_opacity[i]));
      storage_opacity[i] = -Math.log(1 / a - 1);
    }
  }
  let boneIndices;
  let boneWeights;
  if (header.planes.boneIndex && header.planes.boneWeight) {
    const idxPlane = plane("boneIndex");
    const wPlane = plane("boneWeight");
    boneIndices = new Uint16Array(numSplats * topK);
    boneWeights = new Float32Array(numSplats * topK);
    const palette = header.bonePalette;
    for (let j = 0; j < topK; j++) {
      const src = readUint(idxPlane, j);
      if (palette) {
        for (let i = 0; i < numSplats; i++) boneIndices[i * topK + j] = palette[src[i]];
      } else {
        for (let i = 0; i < numSplats; i++) boneIndices[i * topK + j] = src[i];
      }
    }
    if (isQ23) {
      const scratch = new Float32Array(numSplats);
      for (let j = 0; j < wPlane.components; j++) {
        const src = readU8(wPlane, j);
        for (let i = 0; i < numSplats; i++) {
          const w = src[i] / 255;
          boneWeights[i * topK + j] = w;
          scratch[i] += w;
        }
      }
      for (let i = 0; i < numSplats; i++) {
        boneWeights[i * topK + (topK - 1)] = Math.max(0, 1 - scratch[i]);
      }
    } else {
      const col = new Float32Array(numSplats);
      for (let j = 0; j < topK; j++) {
        readF16(wPlane, j, col);
        for (let i = 0; i < numSplats; i++) boneWeights[i * topK + j] = col[i];
      }
    }
  }
  let jointsArray;
  if (header.planes.joints) {
    const jp = plane("joints");
    jointsArray = new Float32Array(jp.count * 3);
    for (let c = 0; c < 3; c++) {
      const src = new Float32Array(jp.buf, componentOffset(jp, c), jp.count);
      for (let i = 0; i < jp.count; i++) jointsArray[i * 3 + c] = src[i];
    }
  }
  const transferables = [
    storage_x.buffer,
    storage_y.buffer,
    storage_z.buffer,
    storage_scale_0.buffer,
    storage_scale_1.buffer,
    storage_scale_2.buffer,
    storage_rot_0.buffer,
    storage_rot_1.buffer,
    storage_rot_2.buffer,
    storage_rot_3.buffer,
    storage_f_dc_0.buffer,
    storage_f_dc_1.buffer,
    storage_f_dc_2.buffer,
    storage_opacity.buffer
  ];
  if (boneIndices) transferables.push(boneIndices.buffer);
  if (boneWeights) transferables.push(boneWeights.buffer);
  if (jointsArray) transferables.push(jointsArray.buffer);
  const result = {
    header,
    numSplats,
    splats: {
      x: storage_x,
      y: storage_y,
      z: storage_z,
      scale_0: storage_scale_0,
      scale_1: storage_scale_1,
      scale_2: storage_scale_2,
      rot_0: storage_rot_0,
      rot_1: storage_rot_1,
      rot_2: storage_rot_2,
      rot_3: storage_rot_3,
      f_dc_0: storage_f_dc_0,
      f_dc_1: storage_f_dc_1,
      f_dc_2: storage_f_dc_2,
      opacity: storage_opacity
    },
    boneIndices: boneIndices ?? null,
    boneWeights: boneWeights ?? null,
    // Planar files carry no animation chunk; the fields exist so both
    // containers hand `loadBinaryGsplat` the same shape.
    animationArray: null,
    animNumFrames: 0,
    animNumBones: 0,
    jointsArray: jointsArray ?? null,
    nativeFloat16: !!NativeFloat16Array,
    planeCompression: header.encoding?.planeCompression ?? null
  };
  return { result, transferables };
}

// src/loader/character/legacy/index.ts
function hasCorrectionReceipt(header) {
  const h = header;
  return h?.corrections != null || h?.ankleCorrection != null;
}
function legacyRigBoneCount(header, animNumFrames, animNumBones) {
  const h = header;
  if (!h?.joints && !h?.skeleton) return 0;
  let numBones = animNumFrames > 0 && animNumBones > 0 ? animNumBones : 0;
  if (numBones === 0 && h.skeleton) numBones = h.skeleton.count;
  if (numBones === 0 && h.joints) numBones = h.joints.count;
  return numBones > 0 ? numBones : 0;
}
async function decodeLegacyBundle(file) {
  if (file.byteLength < 12) {
    throw new CharacterBundleError(
      "WrongMagic",
      `character bundle is ${file.byteLength} B, too small to carry a magic`
    );
  }
  const magic = readMagic(file);
  let decoded;
  if (isPlanarMagic(magic)) {
    decoded = await parsePlanarSplats(file);
  } else if (magic === CHARACTER_BUNDLE_MAGIC) {
    decoded = parseBinaryGsplat(file);
  } else {
    throw new CharacterBundleError(
      "WrongMagic",
      `unrecognised character bundle magic '${magic}'`
    );
  }
  const { result, transferables } = decoded;
  const bundle = {
    ...result,
    rigBoneCount: legacyRigBoneCount(result.header, result.animNumFrames, result.animNumBones),
    corrected: hasCorrectionReceipt(result.header),
    // Never. A legacy joints block is diagnostics: it was not vetted as a
    // posing rest, and every shipped legacy character renders against the
    // canonical tables. Independent of the receipt above on purpose.
    bundledRestIsPerCharacter: false
  };
  return { result: bundle, transferables };
}

// src/loader/character/v1/decode.ts
var SH_C05 = 0.28209479177387814;
var POSITION_LEVELS = 65536;
var BYTE_LEVELS = 256;
var BYTES_PER_ELEMENT2 = { f32: 4, u16: 2, u8: 1 };
var COMMON_KEYS = ["offset", "length", "dtype", "components", "count"];
var BLOCK_SHAPES = {
  position: { dtypes: ["u16"], components: 3 },
  scale: { dtypes: ["u8"], components: 3 },
  rotation: { dtypes: ["u8"], components: 3 },
  color: { dtypes: ["u8"], components: 3 },
  opacity: { dtypes: ["u8"], components: 1 },
  boneIndex: { dtypes: ["u8", "u16"], components: null },
  boneWeight: { dtypes: ["u8"], components: null },
  joints: { dtypes: ["f32"], components: 3 }
};
var UNCONDITIONAL_BLOCKS = ["position", "scale", "rotation", "color", "opacity"];
var BOUNDED_BLOCKS = ["position", "scale", "opacity"];
function fail(category, message) {
  throw new CharacterBundleError(category, message);
}
var isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isUint = (v) => typeof v === "number" && Number.isInteger(v) && v >= 0;
function validateCommonKeys(name, entry, blockStart, totalLength) {
  if (!isPlainObject(entry)) {
    fail("BadFieldValue", `block '${name}': entry is ${JSON.stringify(entry)}, expected an object`);
  }
  const e = entry;
  for (const key of COMMON_KEYS) {
    if (e[key] === void 0 || e[key] === null) {
      fail("MissingField", `block '${name}': missing required key '${key}'`);
    }
  }
  for (const key of ["offset", "length", "components", "count"]) {
    if (!isUint(e[key])) {
      fail("BadFieldValue", `block '${name}': '${key}' is ${JSON.stringify(e[key])}, expected a non-negative integer`);
    }
  }
  if (!Object.prototype.hasOwnProperty.call(BYTES_PER_ELEMENT2, e.dtype)) {
    fail(
      "BadFieldValue",
      `block '${name}': dtype ${JSON.stringify(e.dtype)}, expected one of ${Object.keys(BYTES_PER_ELEMENT2).join(", ")}`
    );
  }
  const p = e;
  if (p.offset % 4 !== 0) {
    fail("UnalignedPayload", `block '${name}': offset ${p.offset} is not a multiple of 4`);
  }
  const end = blockStart + p.offset + p.length;
  if (end > totalLength) {
    fail(
      "Truncated",
      `block '${name}': bytes [${blockStart + p.offset}, ${end}) run past the file's ${totalLength} B`
    );
  }
  const decoded = p.components * p.count * BYTES_PER_ELEMENT2[p.dtype];
  if (p.length !== decoded) {
    fail(
      "BlockSizeMismatch",
      `block '${name}': length ${p.length} B, but ${p.components} components x ${p.count} rows x ${BYTES_PER_ELEMENT2[p.dtype]} B (${p.dtype}) = ${decoded} B`
    );
  }
}
function validateManifest(header, blocks) {
  for (const name of UNCONDITIONAL_BLOCKS) {
    if (!blocks[name]) fail("MissingField", `manifest is missing the required block '${name}'`);
  }
  for (const [name, p] of Object.entries(blocks)) {
    const shape = BLOCK_SHAPES[name];
    if (!shape) continue;
    if (!shape.dtypes.includes(p.dtype)) {
      fail(
        "InconsistentHeader",
        `block '${name}': dtype '${p.dtype}', expected ${shape.dtypes.map((d) => `'${d}'`).join(" or ")}`
      );
    }
    if (shape.components !== null && p.components !== shape.components) {
      fail(
        "InconsistentHeader",
        `block '${name}': ${p.components} components, expected exactly ${shape.components}`
      );
    }
    if (name !== "joints" && p.count !== header.numSplats) {
      fail(
        "InconsistentHeader",
        `block '${name}': count ${p.count}, expected numSplats ${header.numSplats}`
      );
    }
  }
  if (blocks.joints && blocks.joints.count === 0) {
    fail("UnexpectedField", `block 'joints': count 0, and an empty rig is not a rig`);
  }
  for (const [name, p] of Object.entries(blocks)) {
    if (!BLOCK_SHAPES[name]) continue;
    const bounded = BOUNDED_BLOCKS.includes(name);
    for (const key of ["min", "max"]) {
      const v = p[key];
      if (!bounded) {
        if (v !== void 0) {
          fail("UnexpectedField", `block '${name}': carries '${key}', but its range is fixed by its type`);
        }
        continue;
      }
      if (v === void 0) {
        fail("MissingField", `block '${name}': missing dequantisation bound '${key}'`);
      }
      if (!Array.isArray(v) || v.length !== p.components || !v.every((n) => typeof n === "number" && Number.isFinite(n))) {
        fail(
          "BadFieldValue",
          `block '${name}': '${key}' is ${JSON.stringify(v)}, expected an array of ${p.components} finite numbers`
        );
      }
    }
    if (bounded) {
      for (let c = 0; c < p.components; c++) {
        if (p.max[c] < p.min[c]) {
          fail(
            "BadFieldValue",
            `block '${name}': component ${c} has max ${p.max[c]} below min ${p.min[c]}, an inverted span`
          );
        }
      }
    }
    if (name !== "boneIndex" && p.palette !== void 0) {
      fail("UnexpectedField", `block '${name}': carries a 'palette', which only 'boneIndex' takes`);
    }
  }
  const hasIndex = !!blocks.boneIndex;
  const hasWeight = !!blocks.boneWeight;
  if (hasIndex && !hasWeight) {
    fail("MissingField", `manifest has 'boneIndex' but not 'boneWeight'; skinning needs both`);
  }
  if (hasWeight && !hasIndex) {
    fail("UnexpectedField", `manifest has 'boneWeight' but not 'boneIndex'; skinning needs both`);
  }
  if (hasIndex) {
    const idx2 = blocks.boneIndex;
    const w = blocks.boneWeight;
    if (w.components !== idx2.components - 1) {
      fail(
        "InconsistentHeader",
        `block 'boneWeight': ${w.components} components, expected boneIndex.components - 1 = ${idx2.components - 1}`
      );
    }
    if (idx2.palette === void 0) {
      fail("MissingField", `block 'boneIndex': missing 'palette'`);
    }
    if (!Array.isArray(idx2.palette) || !idx2.palette.every(isUint)) {
      fail(
        "BadFieldValue",
        `block 'boneIndex': 'palette' is ${JSON.stringify(idx2.palette)?.slice(0, 80)}, expected an array of rig indices`
      );
    }
    const rigBones = blocks.joints?.count;
    if (rigBones !== void 0) {
      for (let i = 0; i < idx2.palette.length; i++) {
        if (idx2.palette[i] >= rigBones) {
          fail(
            "InconsistentHeader",
            `block 'boneIndex': palette[${i}] is ${idx2.palette[i]}, outside the ${rigBones}-bone rig`
          );
        }
      }
    }
  }
}
function resolveBlocks(blocks, blockStart) {
  const out = {};
  for (const [name, p] of Object.entries(blocks)) {
    if (!BLOCK_SHAPES[name]) continue;
    out[name] = { ...p, base: blockStart + p.offset };
  }
  return out;
}
async function decodeV1(file, payloadOffset, payloadLength) {
  const totalLength = payloadOffset + payloadLength;
  if (payloadLength < 4) {
    fail("Truncated", `payload is ${payloadLength} B, too small to carry a header length`);
  }
  const headerLength = new DataView(file).getUint32(payloadOffset, true);
  const headerStart = payloadOffset + 4;
  const blockStart = headerStart + headerLength;
  if (blockStart > totalLength) {
    fail(
      "Truncated",
      `header claims ${headerLength} B, which ends at ${blockStart}, past the file's ${totalLength} B`
    );
  }
  if (headerLength % 4 !== 0) {
    fail("UnalignedPayload", `headerLength ${headerLength} is not a multiple of 4`);
  }
  let header;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      new Uint8Array(file, headerStart, headerLength)
    );
    header = JSON.parse(text);
  } catch (err) {
    return fail("MalformedHeader", `header is not valid UTF-8 JSON (${err?.message ?? String(err)})`);
  }
  if (!isPlainObject(header)) {
    return fail("MalformedHeader", `header is ${JSON.stringify(header)}, expected a JSON object`);
  }
  if (header.numSplats === void 0 || header.numSplats === null) {
    fail("MissingField", `header is missing 'numSplats'`);
  }
  if (!isUint(header.numSplats)) {
    fail("BadFieldValue", `header 'numSplats' is ${JSON.stringify(header.numSplats)}, expected a non-negative integer`);
  }
  if (header.blocks === void 0 || header.blocks === null) {
    fail("MissingField", `header is missing 'blocks', the block table`);
  }
  if (!isPlainObject(header.blocks)) {
    fail("BadFieldValue", `header 'blocks' is ${JSON.stringify(header.blocks)}, expected an object`);
  }
  const numSplats = header.numSplats;
  const blocks = {};
  for (const [name, entry] of Object.entries(header.blocks)) {
    if (!BLOCK_SHAPES[name]) continue;
    validateCommonKeys(name, entry, blockStart, totalLength);
    blocks[name] = entry;
  }
  validateManifest(header, blocks);
  const resolved = resolveBlocks(blocks, blockStart);
  const block = (name) => resolved[name];
  const componentOffset = (p, c) => p.base + c * p.count * BYTES_PER_ELEMENT2[p.dtype];
  const readU8 = (p, c) => new Uint8Array(file, componentOffset(p, c), p.count);
  const readU16 = (p, c) => new Uint16Array(file, componentOffset(p, c), p.count);
  const readUint = (p, c) => p.dtype === "u8" ? readU8(p, c) : readU16(p, c);
  const storage_x = new Float32Array(numSplats);
  const storage_y = new Float32Array(numSplats);
  const storage_z = new Float32Array(numSplats);
  const storage_scale_0 = new Float32Array(numSplats);
  const storage_scale_1 = new Float32Array(numSplats);
  const storage_scale_2 = new Float32Array(numSplats);
  const storage_rot_0 = new Float32Array(numSplats);
  const storage_rot_1 = new Float32Array(numSplats);
  const storage_rot_2 = new Float32Array(numSplats);
  const storage_rot_3 = new Float32Array(numSplats);
  const storage_f_dc_0 = new Float32Array(numSplats);
  const storage_f_dc_1 = new Float32Array(numSplats);
  const storage_f_dc_2 = new Float32Array(numSplats);
  const storage_opacity = new Float32Array(numSplats);
  const dequantise = (p, levels, out) => {
    for (let c = 0; c < out.length; c++) {
      const q = levels === POSITION_LEVELS ? readU16(p, c) : readU8(p, c);
      const lo = p.min[c];
      const step = (p.max[c] - lo) / (levels - 1);
      const dst = out[c];
      for (let i = 0; i < numSplats; i++) dst[i] = lo + q[i] * step;
    }
  };
  dequantise(block("position"), POSITION_LEVELS, [storage_x, storage_y, storage_z]);
  dequantise(block("scale"), BYTE_LEVELS, [storage_scale_0, storage_scale_1, storage_scale_2]);
  dequantise(block("opacity"), BYTE_LEVELS, [storage_opacity]);
  {
    const p = block("rotation");
    const qx = readU8(p, 0);
    const qy = readU8(p, 1);
    const qz = readU8(p, 2);
    for (let i = 0; i < numSplats; i++) {
      const x = qx[i] / 255 * 2 - 1;
      const y = qy[i] / 255 * 2 - 1;
      const z = qz[i] / 255 * 2 - 1;
      storage_rot_0[i] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
      storage_rot_1[i] = x;
      storage_rot_2[i] = y;
      storage_rot_3[i] = z;
    }
  }
  {
    const p = block("color");
    const dcOut = [storage_f_dc_0, storage_f_dc_1, storage_f_dc_2];
    for (let c = 0; c < 3; c++) {
      const src = readU8(p, c);
      const dst = dcOut[c];
      for (let i = 0; i < numSplats; i++) dst[i] = (src[i] / 255 - 0.5) / SH_C05;
    }
  }
  let boneIndices;
  let boneWeights;
  if (resolved.boneIndex) {
    const idxBlock = block("boneIndex");
    const wBlock = block("boneWeight");
    const palette = idxBlock.palette;
    const K = idxBlock.components;
    boneIndices = new Uint16Array(numSplats * K);
    boneWeights = new Float32Array(numSplats * K);
    for (let j = 0; j < K; j++) {
      const src = readUint(idxBlock, j);
      for (let i = 0; i < numSplats; i++) {
        const q = src[i];
        if (q >= palette.length) {
          fail(
            "InconsistentHeader",
            `block 'boneIndex': gaussian ${i} slot ${j} stores index ${q}, outside its ${palette.length}-entry palette`
          );
        }
        boneIndices[i * K + j] = palette[q];
      }
    }
    const stored = new Uint32Array(numSplats);
    for (let j = 0; j < wBlock.components; j++) {
      const src = readU8(wBlock, j);
      for (let i = 0; i < numSplats; i++) {
        boneWeights[i * K + j] = src[i] / 255;
        stored[i] += src[i];
      }
    }
    for (let i = 0; i < numSplats; i++) {
      boneWeights[i * K + (K - 1)] = Math.max(0, 255 - stored[i]) / 255;
    }
  }
  let jointsArray;
  let rigBoneCount = 0;
  if (resolved.joints) {
    const p = block("joints");
    rigBoneCount = p.count;
    jointsArray = new Float32Array(p.count * 3);
    for (let c = 0; c < 3; c++) {
      const src = new Float32Array(file, componentOffset(p, c), p.count);
      for (let i = 0; i < p.count; i++) jointsArray[i * 3 + c] = src[i];
    }
  }
  const transferables = [
    storage_x.buffer,
    storage_y.buffer,
    storage_z.buffer,
    storage_scale_0.buffer,
    storage_scale_1.buffer,
    storage_scale_2.buffer,
    storage_rot_0.buffer,
    storage_rot_1.buffer,
    storage_rot_2.buffer,
    storage_rot_3.buffer,
    storage_f_dc_0.buffer,
    storage_f_dc_1.buffer,
    storage_f_dc_2.buffer,
    storage_opacity.buffer
  ];
  if (boneIndices) transferables.push(boneIndices.buffer);
  if (boneWeights) transferables.push(boneWeights.buffer);
  if (jointsArray) transferables.push(jointsArray.buffer);
  const result = {
    header,
    numSplats,
    splats: {
      x: storage_x,
      y: storage_y,
      z: storage_z,
      scale_0: storage_scale_0,
      scale_1: storage_scale_1,
      scale_2: storage_scale_2,
      rot_0: storage_rot_0,
      rot_1: storage_rot_1,
      rot_2: storage_rot_2,
      rot_3: storage_rot_3,
      f_dc_0: storage_f_dc_0,
      f_dc_1: storage_f_dc_1,
      f_dc_2: storage_f_dc_2,
      opacity: storage_opacity
    },
    boneIndices: boneIndices ?? null,
    boneWeights: boneWeights ?? null,
    // This format carries no animation. Clips are separate files, registered
    // separately; the fields exist so every version hands back one shape.
    animationArray: null,
    animNumFrames: 0,
    animNumBones: 0,
    jointsArray: jointsArray ?? null,
    rigBoneCount,
    // Version 1 means corrected. There is no field to read and no receipt to
    // find, and a reader is forbidden from looking for one.
    corrected: true,
    // Always. The corrections are baked into the gaussians AND into the joints
    // block, so this rest is the character's own and the two agree.
    bundledRestIsPerCharacter: true
  };
  return { result, transferables };
}

// src/loader/character/index.ts
var VIGGCHAR_MAGIC = new Uint8Array([86, 73, 71, 71, 67, 72, 65, 82]);
var CONTAINER_BYTES = 16;
var VERSION_HANDLERS = /* @__PURE__ */ new Map([
  [1, decodeV1]
]);
function hasViggcharMagic(file) {
  if (file.byteLength < VIGGCHAR_MAGIC.length) return false;
  const bytes = new Uint8Array(file, 0, VIGGCHAR_MAGIC.length);
  for (let i = 0; i < VIGGCHAR_MAGIC.length; i++) {
    if (bytes[i] !== VIGGCHAR_MAGIC[i]) return false;
  }
  return true;
}
async function parseCharacterBundle(file) {
  if (!hasViggcharMagic(file)) {
    return await decodeLegacyBundle(file);
  }
  if (file.byteLength < CONTAINER_BYTES) {
    throw new CharacterBundleError(
      "Truncated",
      `file is ${file.byteLength} B, shorter than the ${CONTAINER_BYTES} B container`
    );
  }
  const view = new DataView(file);
  const version = view.getUint32(8, true);
  const handler = VERSION_HANDLERS.get(version);
  if (!handler) {
    throw new CharacterBundleError(
      "UnknownVersion",
      `file declares version ${version}; this reader implements ${[...VERSION_HANDLERS.keys()].sort((a, b) => a - b).join(", ")}`
    );
  }
  const totalLength = view.getUint32(12, true);
  if (totalLength < CONTAINER_BYTES) {
    throw new CharacterBundleError(
      "Truncated",
      `header declares totalLength ${totalLength} B, below the ${CONTAINER_BYTES} B container`
    );
  }
  if (file.byteLength < totalLength) {
    throw new CharacterBundleError(
      "Truncated",
      `header declares totalLength ${totalLength} B, but the file is ${file.byteLength} B`
    );
  }
  return await handler(file, CONTAINER_BYTES, totalLength - CONTAINER_BYTES);
}

// src/loader/character/load.ts
var MAX_BUFFER_CACHE_BYTES = 96 * 1024 * 1024;
var _bufferCache = /* @__PURE__ */ new Map();
var _bufferLoading = /* @__PURE__ */ new Map();
var _bufferCacheBytes = 0;
function setCachedBuffer(key, buf) {
  const existing = _bufferCache.get(key);
  if (existing) _bufferCacheBytes -= existing.byteLength;
  _bufferCache.delete(key);
  _bufferCache.set(key, buf);
  _bufferCacheBytes += buf.byteLength;
  for (const [k, b] of _bufferCache) {
    if (_bufferCacheBytes <= MAX_BUFFER_CACHE_BYTES || k === key) break;
    _bufferCache.delete(k);
    _bufferCacheBytes -= b.byteLength;
  }
}
function cacheKeyFor2(url) {
  const q = url.indexOf("?");
  return q === -1 ? url : url.slice(0, q);
}
async function fetchBundleBuffer(url) {
  const key = cacheKeyFor2(url);
  const cached = _bufferCache.get(key);
  if (cached) {
    _bufferCache.delete(key);
    _bufferCache.set(key, cached);
    return cached;
  }
  const inflight2 = _bufferLoading.get(key);
  if (inflight2) return inflight2;
  const promise = cachedFetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`[loadCharacterBundle] fetch failed (${res.status}): ${url}`);
    const buf = await res.arrayBuffer();
    setCachedBuffer(key, buf);
    return buf;
  }).finally(() => {
    _bufferLoading.delete(key);
  });
  _bufferLoading.set(key, promise);
  return promise;
}
async function decodeCharacterBundle(file) {
  const { result } = await parseCharacterBundle(file);
  let armatureData;
  if (result.rigBoneCount > 0) {
    armatureData = { numBones: result.rigBoneCount };
    if (result.jointsArray) {
      armatureData.joints = result.jointsArray;
      armatureData.corrected = result.corrected;
      armatureData.restIsPerCharacter = result.bundledRestIsPerCharacter;
    }
  }
  let animationData;
  if (result.animationArray && result.animNumFrames > 0 && result.animNumBones > 0) {
    animationData = {
      data: result.animationArray,
      numFrames: result.animNumFrames,
      numBones: result.animNumBones
    };
  }
  const header = result.header;
  const decodedWeights = result.boneIndices && result.boneWeights ? { indices: result.boneIndices, weights: result.boneWeights } : void 0;
  const { numSplatsOut, weights: splatWeights } = pruneSplats(
    result.numSplats,
    result.splats,
    decodedWeights
  );
  return {
    source: {
      packed: packSplats(numSplatsOut, result.splats),
      splatWeights,
      sourceBoneCount: header?.numBones ?? armatureData?.numBones
    },
    armatureData,
    animationData
  };
}
async function loadCharacterBundle(url) {
  return sharedDecode("character", url, async () => decodeCharacterBundle(await fetchBundleBuffer(url)));
}
function prefetchCharacterBundle(url) {
  fetchBundleBuffer(url).catch(() => {
  });
}
async function loadCharacterBundleFromBytes(bytes) {
  const aligned = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
  return decodeCharacterBundle(aligned);
}

// src/skeletal/bone-mask.ts
var UPPER_BODY_BONE_NAMES = [
  "spine_01",
  "spine_02",
  "spine_03",
  "spine_04",
  "spine_05",
  "neck_01",
  "neck_02",
  "head",
  "clavicle_l",
  "clavicle_r",
  "upperarm_l",
  "upperarm_r",
  "lowerarm_l",
  "lowerarm_r",
  "hand_l",
  "hand_r",
  // Fingers - so the overlay fully owns hand pose.
  "thumb_01_l",
  "thumb_02_l",
  "thumb_03_l",
  "index_metacarpal_l",
  "index_01_l",
  "index_02_l",
  "index_03_l",
  "middle_metacarpal_l",
  "middle_01_l",
  "middle_02_l",
  "middle_03_l",
  "ring_metacarpal_l",
  "ring_01_l",
  "ring_02_l",
  "ring_03_l",
  "pinky_metacarpal_l",
  "pinky_01_l",
  "pinky_02_l",
  "pinky_03_l",
  "thumb_01_r",
  "thumb_02_r",
  "thumb_03_r",
  "index_metacarpal_r",
  "index_01_r",
  "index_02_r",
  "index_03_r",
  "middle_metacarpal_r",
  "middle_01_r",
  "middle_02_r",
  "middle_03_r",
  "ring_metacarpal_r",
  "ring_01_r",
  "ring_02_r",
  "ring_03_r",
  "pinky_metacarpal_r",
  "pinky_01_r",
  "pinky_02_r",
  "pinky_03_r"
];
var LOWER_BODY_BONE_NAMES = [
  "pelvis",
  "thigh_l",
  "thigh_r",
  "calf_l",
  "calf_r",
  "calf_twist_01_l",
  "calf_twist_01_r",
  "foot_l",
  "foot_r",
  "ball_l",
  "ball_r",
  "bigtoe_01_l",
  "bigtoe_02_l",
  "indextoe_01_l",
  "indextoe_02_l",
  "middletoe_01_l",
  "middletoe_02_l",
  "ringtoe_01_l",
  "ringtoe_02_l",
  "littletoe_01_l",
  "littletoe_02_l",
  "bigtoe_01_r",
  "bigtoe_02_r",
  "indextoe_01_r",
  "indextoe_02_r",
  "middletoe_01_r",
  "middletoe_02_r",
  "ringtoe_01_r",
  "ringtoe_02_r",
  "littletoe_01_r",
  "littletoe_02_r"
];
function resolveBoneIndices(allBoneNames, maskNames) {
  const out = [];
  for (const n of maskNames) {
    const i = allBoneNames.indexOf(n);
    if (i >= 0) out.push(i);
  }
  return Int32Array.from(out);
}
function makeRegionMask(region, allBoneNames) {
  const names = region === "upperBody" ? UPPER_BODY_BONE_NAMES : LOWER_BODY_BONE_NAMES;
  return { name: region, boneIndices: resolveBoneIndices(allBoneNames, names) };
}

// src/character.ts
function keepsCanonicalRest(name) {
  if (!name) return false;
  return name.startsWith("FACIAL_") || name.includes("toe_");
}
var Character = class _Character {
  /** Render-LOD level pyramid - when more than one entry, only one is
   *  enabled at a time (the active level). `splats[0]` is always the
   *  highest-fidelity (L0). Single-LOD characters have `splats.length === 1`. */
  splats;
  /**
   * The currently-rendered splat. For single-bin characters this is
   * always `splats[0]`; for multi-LOD characters it tracks the active
   * render-LOD level and flips with `setRenderLod` / `setRenderLevel`.
   *
   * Safe for read-only queries (`.numSplats`, `.object3D`, `.isInFrustum`,
   * etc.). For **state mutations** that should persist across LOD swaps
   * (tint, sort, visibility) prefer the Character-level helpers
   * ({@link setTint}, {@link requestSort}) - writing to a single splat
   * here only affects whichever level is active right now and the change
   * vanishes when the active level swaps.
   */
  get splat() {
    return this.splats[this._activeLevel];
  }
  // Splat-count LOD configuration (see setSplatCountLod). Off by default.
  _countLodEnabled = false;
  _countLodNearDist = 0;
  _countLodFarDist = Infinity;
  _countLodNearFraction = 1;
  _countLodFarFraction = 0.3;
  // Render LOD configuration.
  _renderLodEnabled = false;
  _renderLodNearDist = Infinity;
  _renderLodFarDist = Infinity;
  _activeLevel = 0;
  // Linked splats that live OUTSIDE the LOD pyramid - added via
  // {@link addVariantSplat} and managed by higher-level systems (e.g. the
  // DamageVariant preset). They share the armature, animate every frame,
  // and stay enabled by default. Character ownership covers lifecycle
  // (destroy / setActive) but not visibility - that's the variant system's
  // job, via per-splat variant masks.
  _variantSplats = [];
  /** Layer ids applied by {@link setLayers}; null = PC default (World). */
  _layerIds = null;
  /** See-through copies from {@link addOverlaySplat}. Own their layers, so
   *  {@link setLayers} leaves them alone; lifecycle is the character's. */
  _overlaySplats = [];
  /** Set by {@link setOpacity}; a later overlay copy starts at it. */
  _opacity = 1;
  _colorModifier = null;
  /** Whether this character is live (ticking + rendering). Toggled by
   *  {@link setActive} for object pooling - a deactivated character keeps all
   *  its GPU resources (splats, textures, compiled shaders) but stops
   *  updating and rendering, so it can be reactivated at a new position with
   *  none of the ~tens-of-ms `new Splat` setup cost. */
  _active = true;
  /** Set by {@link destroy}. Async loaders that resolve afterwards (LOD
   *  upgrades, variant splats) check this so they don't re-add splats that
   *  nothing owns or ticks anymore - without it, a character destroyed while
   *  a finer LOD is still downloading leaks that splat into the scene as a
   *  frozen, orphaned figure. */
  _destroyed = false;
  /** True once {@link destroy} has run. Progressive-load choreography
   *  (coarse-first upgrade loops) should stop streaming when this flips. */
  get destroyed() {
    return this._destroyed;
  }
  // ─── TEMPORARY: `VIGGCHAR` v1 → legacy ground-convention shim ──────────────
  //
  // DELETE THIS WHOLE BLOCK - the field, the two converters, and the one line
  // in `_buildFromLoadResult` that fills it - when `.bin` retires. The shift is
  // then always 0, every method here is the identity, and removing them cannot
  // move anything.
  //
  // WHY IT EXISTS. The two character containers disagree about where a
  // character's feet sit relative to its model origin:
  //
  //   legacy `.bin`  feet 7-21 cm BELOW the origin. No ground pass ever ran;
  //                  they bind wherever the rig put them, and (measured across
  //                  the 13 assets shipped in this container) they disagree with
  //                  EACH OTHER by up to 14 cm.
  //   VIGGCHAR v1    feet ON the origin. The bake lifts the splats until the
  //                  lowest visible gaussian (alpha >= 0.02) lands on y = 0 and
  //                  records that lift in the root joint row - per character,
  //                  not a constant (0.0432 .. 0.16207 m on real assets).
  //
  // Game code universally assumes "model origin == ground contact". That is
  // true for legacy - the canonical rest root row is exactly [0,0,0], which
  // `loader/skeleton/ground-convention.test.ts` pins - and false for v1, so a
  // `.vsplat` character rendered its whole bake shift too high and floated.
  //
  // WHAT IT IS NOT. This is a DE-correction, not a fix: it puts v1 back onto
  // legacy's (wrong, but shipped) convention so that nothing already on screen
  // moves. Normalising ground contact for real - measuring the lowest splat per
  // character at runtime - would move every legacy character and is a separate,
  // product-level call. Do not turn this into that.
  _bakedGroundShiftY = 0;
  /**
   * The ground shift a `VIGGCHAR` v1 bake folded into this character, in
   * metres. `0` for legacy `.bin` bundles and for anything without one.
   *
   * Diagnostics and ground-snap tooling only. {@link setPosition},
   * {@link getPosition} and {@link Character.load}'s `position` option already
   * apply it, so game code should not need to read this - and code that
   * measures ground contact empirically (a {@link getLowestWorldY} probe) must
   * NOT apply it, because such a probe observes the shift's result already and
   * would double-correct.
   */
  get bakedGroundShiftY() {
    return this._bakedGroundShiftY;
  }
  /**
   * Convert a ground-contact Y - the convention {@link setPosition} takes -
   * into the raw Y to write on `armature.object3D`.
   *
   * For hot paths that must bypass {@link setPosition} and write the pivot
   * directly (a per-frame sync with a pooled `Vec3`, say). Everything else
   * should use {@link setPosition} and never see this.
   */
  groundToEntityY(groundY) {
    return groundY - this._bakedGroundShiftY;
  }
  /**
   * Exact inverse of {@link groundToEntityY}: a raw `armature.object3D` Y back
   * into the ground-contact convention.
   *
   * Read positions back through this (or through {@link getPosition}) so that a
   * read/modify/write round-trip - a motor integrating velocity, a tween
   * sampling its own start value - can never apply the shift twice.
   */
  entityToGroundY(entityY) {
    return entityY + this._bakedGroundShiftY;
  }
  // ─── end temporary shim ───────────────────────────────────────────────────
  _updateHandler;
  /** The host wants the per-frame tick (`disableAutoUpdate` clears it). */
  _autoUpdate = true;
  /** The tick is registered on `app` right now. */
  _updateAttached = false;
  /** Skeleton + animation controller. */
  armature;
  _engine;
  /**
   * The three.js object for the whole character - the armature's pivot, with
   * the character's splats parented under it. Already added to the engine's
   * content root; reparent it if you need the character under something else.
   */
  get object3D() {
    return this.armature.object3D;
  }
  // Fields are declared and assigned explicitly rather than via TypeScript
  // parameter properties: this file is consumed as raw TS by apps that build
  // with `erasableSyntaxOnly`, which rejects parameter properties outright.
  constructor(armature, splats, engine) {
    this.armature = armature;
    this._engine = engine;
    if (splats.length === 0) throw new Error("Character: at least one Splat required");
    this.splats = splats;
    splats[0].setRenderingEnabled(true);
    for (let i = 1; i < splats.length; i++) splats[i].setRenderingEnabled(false);
  }
  /**
   * Load a character bundle and add it to the engine's content root.
   *
   * The bundle's bone count selects the rig: 441 bones = full body + facial
   * rig, otherwise the 86-bone standard-male body rig. If the bundle contains
   * an embedded animation, it is registered on the engine under
   * {@link LoadCharacterOptions.name} (or the file basename).
   *
   * @param engine - Target engine.
   * @param urlOrUrls - One bundle URL, or an array of LOD levels for the same
   *   character, finest first. Every level shares the armature and animation
   *   from the FIRST entry; see {@link setRenderLod} for how a level is picked
   *   at runtime and {@link addLodLevel} for adding one later.
   * @param opts - See {@link LoadCharacterOptions}.
   * @returns A fully-wired character whose armature drives the splat every frame.
   *
   * @example
   * ```ts
   * const character = await Character.load(engine, '/assets/hero.vsplat');
   * character.playAnimation('idle', { loop: true });
   * ```
   */
  static async load(engine, urlOrUrls, opts) {
    const urls = Array.isArray(urlOrUrls) ? urlOrUrls : [urlOrUrls];
    if (urls.length === 0) throw new Error("Character.load: urls is empty");
    const results = await _Character.fetchParsed(engine, urls);
    const defaultName = urls[0].split("/").pop()?.replace(/\.\w+$/, "") ?? "character";
    return _Character._buildFromLoadResult(engine, results, defaultName, opts);
  }
  /**
   * Start downloading a character bundle now; a later {@link Character.load}
   * of the same URL reuses the bytes.
   */
  static prefetch(url) {
    prefetchCharacterBundle(url);
  }
  /**
   * The async first half of {@link Character.load}: download and decode the
   * bundle(s), building no scene objects. Pair it with
   * {@link Character.buildFromLoadResults} to choose WHEN the synchronous
   * half (GPU upload, `new Splat`) runs: a game that spawns several characters
   * in one frame can build them together.
   *
   * Each result is one character's: build it once.
   */
  static async fetchParsed(_engine, urlOrUrls) {
    const urls = Array.isArray(urlOrUrls) ? urlOrUrls : [urlOrUrls];
    if (urls.length === 0) throw new Error("Character.fetchParsed: urls is empty");
    return Promise.all(urls.map((u) => loadCharacterBundle(u)));
  }
  /**
   * The synchronous second half of {@link Character.load}: build the armature
   * and splat(s) from {@link Character.fetchParsed}'s results. `defaultName`
   * names the embedded animation when `opts.name` doesn't.
   */
  static buildFromLoadResults(engine, results, defaultName, opts) {
    return _Character._buildFromLoadResult(engine, results, defaultName, opts);
  }
  /**
   * Load a `.bin` character bundle from in-memory bytes.
   *
   * Same shape as {@link Character.load} but consumes bytes directly. Use for
   * runtime-generated content (an offline generation pipeline's output, hot
   * swaps, tests) where there is no fetchable URL.
   *
   * @param engine - Target engine.
   * @param bytes - Raw `.bin` bundle bytes.
   * @param opts - See {@link LoadCharacterOptions}. `opts.name` is required for
   *   anim registration since there is no URL basename to fall back on.
   * @returns A fully-wired character whose armature drives the splat every frame.
   *
   * @example
   * ```ts
   * const character = await Character.loadFromBytes(engine, generatedBundle, { name: 'hero' });
   * character.playAnimation('idle', { loop: true });
   * ```
   */
  static async loadFromBytes(engine, bytes, opts) {
    const result = await loadCharacterBundleFromBytes(bytes);
    return _Character._buildFromLoadResult(engine, [result], "character", opts);
  }
  /**
   * Load a `.vsplat` bundle.
   *
   * The extension is advisory: the bytes go to the same magic-dispatching
   * reader {@link Character.load} uses, so a `.vsplat` may be a `VIGGCHAR`
   * version 1 bundle or one of the legacy planar containers. None of those
   * carries an animation chunk, so the character comes up in its rest pose;
   * register clips separately with {@link Animation.loadGlb} if you need motion.
   *
   * Differs from {@link Character.load} only in skipping the in-memory
   * `ArrayBuffer` cache - see `loader/shared/asset-loader.ts`.
   *
   * @param engine - Target engine.
   * @param source - URL, or raw `.vsplat` bytes.
   * @param opts - See {@link LoadCharacterOptions}.
   */
  static async loadVsplat(engine, source, opts) {
    const result = typeof source === "string" ? await loadCharacterBundle(source) : await loadCharacterBundleFromBytes(source);
    const defaultName = typeof source === "string" ? source.split("/").pop()?.replace(/\.\w+$/, "") ?? "character" : "character";
    return _Character._buildFromLoadResult(engine, [result], defaultName, opts);
  }
  /**
   * Build a character from bundles that are already decoded. The bundles are
   * read, never modified, so the same ones can back any number of characters.
   * @internal
   */
  static fromBundles(engine, bundles, defaultName, opts) {
    return _Character._buildFromLoadResult(engine, bundles, defaultName, opts);
  }
  static _buildFromLoadResult(engine, results, defaultName, opts) {
    if (engine.destroyed) {
      throw new EngineDisposedError("Character.load");
    }
    const library = engine.skeletonLibrary;
    if (!library?.stdMaleRestTranslations || !library.stdMaleRestRotations || !library.stdMaleParents) {
      throw new Error("Skeleton library not loaded on engine");
    }
    const primary = results[0];
    if (primary.animationData) {
      clearAnimRootRotation(
        primary.animationData.data,
        primary.animationData.numFrames,
        primary.animationData.numBones
      );
      const animation = new Animation(
        primary.animationData.data,
        primary.animationData.numFrames,
        primary.animationData.numBones,
        primary.animationData.keyframeFrames
      );
      animation.register(engine, opts?.name ?? defaultName);
    }
    const binBoneCount = primary.armatureData?.numBones;
    const use441 = binBoneCount === 441 && library.parents441 && library.restTranslations441 && library.restRotations441;
    const builtinRest = use441 ? library.restTranslations441 : library.stdMaleRestTranslations;
    const bundledJoints = primary.armatureData?.joints;
    const boneNames = use441 ? library.boneNames441 : library.boneNames;
    const restSource = opts?.restSource ?? "auto";
    const wantsBundled = restSource === "auto" ? primary.armatureData?.corrected === true : restSource === "bundled";
    const bodyRestCount = builtinRest.length;
    const expressionOnBody = binBoneCount === 119 && !use441 && bodyRestCount === 86 * 3;
    const canBundle = wantsBundled && bundledJoints instanceof Float32Array && (bundledJoints.length === bodyRestCount || expressionOnBody && bundledJoints.length === 119 * 3);
    let restTranslations = builtinRest;
    if (canBundle) {
      const joints = bundledJoints;
      const merged = new Float32Array(builtinRest);
      const n = merged.length / 3;
      for (let b = 0; b < n; b++) {
        if (keepsCanonicalRest(boneNames?.[b])) continue;
        merged[b * 3] = joints[b * 3];
        merged[b * 3 + 1] = joints[b * 3 + 1];
        merged[b * 3 + 2] = joints[b * 3 + 2];
      }
      restTranslations = merged;
    }
    const restIsPerCharacter = canBundle;
    const armature = use441 ? new Armature(opts?.name ?? defaultName, {
      numBones: 441,
      restIsPerCharacter,
      stdMaleRestTranslations: restTranslations,
      stdMaleRestRotations: library.restRotations441,
      stdMaleParents: library.parents441
    }) : new Armature(opts?.name ?? defaultName, {
      numBones: library.stdMaleRestTranslations.length / 3,
      restIsPerCharacter,
      stdMaleRestTranslations: restTranslations,
      stdMaleRestRotations: library.stdMaleRestRotations,
      stdMaleParents: library.stdMaleParents
    });
    armature.addToScene(engine);
    const splats = results.map((r) => {
      const s = new Splat(engine, r.source);
      armature.linkSplat(s);
      return s;
    });
    const bakedGroundShiftY = primary.armatureData?.restIsPerCharacter === true && bundledJoints instanceof Float32Array ? bundledJoints[1] : 0;
    if (opts?.position) {
      armature.move(new Vec3(
        opts.position.x,
        opts.position.y - bakedGroundShiftY,
        opts.position.z
      ));
    }
    const character = new _Character(armature, splats, engine);
    character._bakedGroundShiftY = bakedGroundShiftY;
    character._wireUpdate();
    return character;
  }
  /** Build + register the per-frame update handler. Called once at
   *  construction; kept separate so the handler can close over `this`. */
  _wireUpdate() {
    this._updateHandler = (dt) => {
      if (this._renderLodEnabled && this.splats.length > 1) {
        const next = this._pickRenderLevel();
        if (next !== this._activeLevel) {
          this.splats[this._activeLevel].setRenderingEnabled(false);
          this.splats[next].setRenderingEnabled(true);
          this._activeLevel = next;
        }
      }
      if (this._countLodEnabled) this._applyCountLod();
      this.armature.update(dt);
    };
    this._syncUpdateHook();
  }
  /** Register the per-frame tick exactly when the character is active, the
   *  host hasn't taken the tick over, and it isn't destroyed. */
  _syncUpdateHook() {
    const want = this._active && this._autoUpdate && !this._destroyed;
    if (want === this._updateAttached) return;
    if (want) this._engine.addUpdater(this._updateHandler);
    else this._engine.removeUpdater(this._updateHandler);
    this._updateAttached = want;
  }
  /** Pick the render-LOD level for this frame based on camera distance.
   *  near band → L0; far band → last; in between → intermediate level. */
  _pickRenderLevel() {
    const N = this.splats.length;
    if (N < 2) return 0;
    const distSq = this.armature.cameraDistanceSq();
    if (distSq === null) return this._activeLevel;
    const near = this._renderLodNearDist;
    const far = this._renderLodFarDist;
    if (distSq < near * near) return 0;
    if (distSq >= far * far) return N - 1;
    const dist = Math.sqrt(distSq);
    const bands = N - 1;
    const t = (dist - near) / (far - near);
    return 1 + Math.min(bands - 1, Math.floor(t * bands));
  }
  /**
   * Enable distance-based render LOD. Per frame, the character switches
   * between the loaded LOD splats (`splats[0..N-1]`, from finest to
   * coarsest). Near the camera → L0 (full); beyond `farDist` → last level;
   * in between → intermediate levels split evenly across the band.
   *
   * Composes with {@link Armature.setAnimationLod} / {@link Armature.setSortLod}:
   * render LOD throws away splats at distance, the other two throttle
   * animation / sort work - stack all three for maximum CPU savings.
   *
   * No-op if only one LOD level was loaded.
   *
   * @example
   * ```ts
   * const c = await Character.load(engine, ['hero.l0.vsplat', 'hero.l1.vsplat', 'hero.l2.vsplat']);
   * c.setRenderLod({ nearDist: 8, farDist: 20 });
   * ```
   */
  setRenderLod(opts) {
    if (this.splats.length < 2) return;
    this._renderLodNearDist = opts.nearDist;
    this._renderLodFarDist = opts.farDist;
    this._renderLodEnabled = true;
  }
  /** Disable render LOD - pins the character to the highest-fidelity level
   *  (L0). Other loaded LOD splats remain in memory but are not rendered. */
  disableRenderLod() {
    this._renderLodEnabled = false;
    if (this._activeLevel !== 0) {
      this.splats[this._activeLevel].setRenderingEnabled(false);
      this.splats[0].setRenderingEnabled(true);
      this._activeLevel = 0;
    }
  }
  /** Force a specific render-LOD level, bypassing distance bands. Useful
   *  for debugging / A-B comparisons in the profiling scene. */
  setRenderLevel(level) {
    const N = this.splats.length;
    if (N < 2) return;
    const clamped = Math.max(0, Math.min(N - 1, Math.floor(level)));
    if (clamped === this._activeLevel) return;
    this.splats[this._activeLevel].setRenderingEnabled(false);
    this.splats[clamped].setRenderingEnabled(true);
    this._activeLevel = clamped;
  }
  /**
   * Thin the character with distance by processing fewer of its splats, rather
   * than by switching to a different file.
   *
   * At `nearDist` and closer, `nearFraction` of the splats are skinned, sorted
   * and drawn; at `farDist` and beyond, `farFraction` of them; in between, the
   * fraction is interpolated. Which splats those are is decided by importance
   * inside each 4 cm cell (see {@link Splat.setCountLod}), so the character
   * thins evenly instead of losing a region.
   *
   * The dynamic counterpart of {@link SplatQuality.pruneRatio}, and the one to
   * reach for when the splats are still wanted close up. It composes with
   * everything else: {@link Character.setRenderLod} switches between loaded
   * files, {@link Armature.setAnimationLod} and {@link Armature.setSortLod}
   * drop frames of pose and sort work, and this one changes how much of the
   * character each of those frames covers.
   *
   * `WebGLRenderer` only - see {@link Splat.setCountLod} for why.
   *
   * ```ts
   * character.setSplatCountLod({ nearDist: 4, farDist: 16, farFraction: 0.25 });
   * ```
   */
  setSplatCountLod(opts) {
    this._countLodNearDist = Math.max(0, opts.nearDist);
    this._countLodFarDist = Math.max(this._countLodNearDist + 1e-6, opts.farDist);
    this._countLodNearFraction = Math.min(1, Math.max(0.01, opts.nearFraction ?? 1));
    this._countLodFarFraction = Math.min(1, Math.max(0.01, opts.farFraction ?? 0.3));
    this._countLodEnabled = true;
    for (const splat of this.splats) splat.prepareCountLod();
  }
  /** Stop thinning: every splat is processed again, on every level. */
  disableSplatCountLod() {
    if (!this._countLodEnabled) return;
    this._countLodEnabled = false;
    for (const splat of this.splats) splat.setCountLod(null);
  }
  /** Pick this frame's splat fraction from camera distance and apply it. */
  _applyCountLod() {
    const distSq = this.armature.cameraDistanceSq();
    if (distSq === null) return;
    const near = this._countLodNearDist;
    const far = this._countLodFarDist;
    const nearF = this._countLodNearFraction;
    const farF = this._countLodFarFraction;
    const dist = Math.sqrt(distSq);
    let fraction;
    if (dist <= near) fraction = nearF;
    else if (dist >= far) fraction = farF;
    else fraction = nearF + (farF - nearF) * (dist - near) / (far - near);
    const steps = Math.max(1, Math.round(fraction * 64));
    const splat = this.splat;
    splat.setCountLod(Math.round(steps / 64 * splat.numSplats));
  }
  /** Number of LOD levels loaded for this character (>=1). */
  get renderLodLevels() {
    return this.splats.length;
  }
  /** Active render-LOD level (0 = highest fidelity). */
  get activeRenderLevel() {
    return this._activeLevel;
  }
  /**
   * Tint every LOD splat. Fans out to `splats[*]` so the tint persists
   * across render-LOD swaps - writing to a single splat (e.g. the legacy
   * `c.splat.setTint(...)`) only affects that level, and the tint
   * "vanishes" the next time `setRenderLod` swaps the visible level.
   *
   * Same signature as {@link Splat.setTint}.
   */
  setTint(intensity, color) {
    for (const s of this.splats) {
      if (color) s.setTint(intensity, color);
      else s.setTint(intensity);
    }
  }
  /**
   * {@link Splat.setTintMultiply} for every LOD level: multiply the colour
   * by `color` with `strength` 0..1. {@link setTint} goes back to the mix.
   */
  setTintMultiply(strength, color) {
    for (const s of this.splats) s.setTintMultiply(strength, color);
  }
  /**
   * {@link Splat.setColorModifier} for every LOD level, variant and overlay
   * splat, including ones added later. `null` removes it.
   */
  setColorModifier(modifier) {
    this._colorModifier = modifier;
    for (const s of this.splats) s.setColorModifier(modifier);
    for (const s of this._variantSplats) s.setColorModifier(modifier);
    for (const s of this._overlaySplats) s.setColorModifier(modifier);
  }
  /**
   * Opacity in [0, 1] for every LOD level, variant and overlay splat - see
   * {@link Splat.setOpacity}. 1, the default, draws the character unchanged.
   */
  setOpacity(opacity) {
    this._opacity = opacity;
    for (const s of this.splats) s.setOpacity(opacity);
    for (const s of this._variantSplats) s.setOpacity(opacity);
    for (const s of this._overlaySplats) s.setOpacity(opacity);
  }
  /**
   * Reveal amount in [0, 1] for every LOD level, variant and overlay splat - see
   * {@link Splat.setReveal}. 0 hides the character entirely (without
   * touching entity enabled state, so no placement recompile), 1 renders it
   * unchanged. `inverse` keeps the area ahead of the moving front instead,
   * which is useful when handing off between two characters.
   */
  setReveal(amount, inverse = false) {
    for (const s of this.splats) s.setReveal(amount, inverse);
    for (const s of this._variantSplats) s.setReveal(amount, inverse);
    for (const s of this._overlaySplats) s.setReveal(amount, inverse);
  }
  /** {@link Splat.setRevealLook} for every LOD level, variant and overlay splat. */
  setRevealLook(look) {
    for (const s of this.splats) s.setRevealLook(look);
    for (const s of this._variantSplats) s.setRevealLook(look);
    for (const s of this._overlaySplats) s.setRevealLook(look);
  }
  /**
   * Pay the reveal's one-time setup now instead of on its first frame - see
   * {@link Armature.prepareReveal}.
   */
  prepareReveal() {
    this.armature.prepareReveal();
  }
  /**
   * Re-sort every LOD splat. Cheap when called on inactive splats (no GPU
   * sort runs there), and necessary for the active one to reflect a fresh
   * transform on the next frame. Fans out so a swap to a previously-
   * inactive LOD doesn't render with a stale sort order.
   */
  requestSort() {
    for (const s of this.splats) s.requestSort();
  }
  /**
   * Put every LOD and variant splat on the given three.js layers (see
   * {@link Splat.setLayers}). Remembered so variants attached later land on
   * the same layers. `[0]` restores the default.
   */
  setLayers(layerIds) {
    this._layerIds = [...layerIds];
    for (const s of this.splats) s.setLayers(this._layerIds);
    for (const s of this._variantSplats) s.setLayers(this._layerIds);
  }
  /**
   * Add a second cloud of the active LOD, sharing this armature (so it
   * animates in lockstep) but on `layerIds`. With the body occluded by real
   * objects, this copy is what shows through obstacles: give it a see-through
   * look with its own {@link Splat.setOpacity} or {@link Splat.setColorModifier}
   * (the PlayCanvas build's `applyOverlaySplatStyle` is not ported). It
   * writes no depth under {@link SplatQuality.depthWriteAlpha}, so it never
   * hides what it is meant to show through.
   * Synchronous: reuses the decoded data.
   */
  addOverlaySplat(layerIds) {
    const source = this.splats[this._activeLevel] ?? this.splats[0];
    const splat = new Splat(this._engine, {
      packed: source.packed,
      splatWeights: source.splatWeights,
      sourceBoneCount: source.sourceBoneCount
    });
    this.armature.linkSplat(splat);
    splat.depthWriteAlpha = 0;
    splat.setLayers(layerIds);
    splat.setRenderingEnabled(this._active);
    this._applyLook(splat);
    this._overlaySplats.push(splat);
    return splat;
  }
  /** Carry the character-wide opacity and colour hook onto a splat added after they were set. */
  _applyLook(splat) {
    if (this._opacity !== 1) splat.setOpacity(this._opacity);
    if (this._colorModifier) splat.setColorModifier(this._colorModifier);
  }
  /** Read-only view of the overlay copies from {@link addOverlaySplat}. */
  get overlaySplats() {
    return this._overlaySplats;
  }
  /**
   * Take one overlay copy back off, the inverse of {@link addOverlaySplat}.
   *
   * It exists so a caller can stop compositing a character against an
   * environment WITHOUT reloading the character. Adding an overlay was already
   * synchronous and in place; removing one was not possible at all, so the only
   * way back was to destroy the body and load it again - a reload of the one
   * thing on screen that had not changed.
   *
   * A splat that is not one of this character's overlays is ignored.
   */
  removeOverlaySplat(splat) {
    const i = this._overlaySplats.indexOf(splat);
    if (i < 0) return;
    this._overlaySplats.splice(i, 1);
    this.armature.unlinkSplat(splat);
    splat.destroy();
  }
  /**
   * World-space Y of the character's lowest point, using
   * {@link Splat.getGroundWorldY}'s noise-robust low-quantile estimate across
   * every enabled splat (the active render-LOD level, plus any variant splats
   * that are currently visible). Returns `null` if no splat is enabled (e.g.
   * mid-load). Ground-snap tooling only - the per-frame render path doesn't
   * use it.
   *
   * This is a MEASUREMENT of where the character actually renders, so it
   * already includes {@link bakedGroundShiftY}. A caller that snaps to ground
   * from this number must not also apply that shift, or it corrects twice.
   */
  getLowestWorldY(quantile = 5e-3) {
    let min = Infinity;
    for (const s of this.splats) {
      if (!s.renderingEnabled) continue;
      const y = s.getGroundWorldY(quantile);
      if (y < min) min = y;
    }
    return min === Infinity ? null : min;
  }
  /**
   * Async primitive: load one more LOD level from `url` and link it to this
   * character's armature, leaving it disabled (not rendered) until the caller
   * explicitly picks it via {@link setRenderLevel}.
   *
   * Lets game code compose its own LOD-loading policy on top of an existing
   * Character without the engine deciding when to swap. Typical pattern is
   * progressive: load the smallest LOD via {@link Character.load} for instant
   * first-frame, then background-load finer levels with `addLodLevel` and
   * `setRenderLevel(splats.length - 1)` each time one arrives.
   *
   * Skeleton + animation are shared with the existing armature - any joints
   * / animation data inside the additional `.bin` is intentionally ignored
   * (it must match the original; only the splat + bone-weights chunks are
   * consumed). The newly loaded `Splat` is pushed onto `this.splats` and
   * starts in the disabled state.
   *
   * @param url - URL of another `.bin` (any LOD level of the same character).
   * @returns Resolves once the splat is fully loaded, linked, and GPU-uploaded.
   *
   * @example
   * ```ts
   * // Progressive: start at L2 (smallest), upgrade as finer levels arrive.
   * const c = await Character.load(engine, urls[2], opts);
   * (async () => {
   *   await c.addLodLevel(urls[1]);
   *   c.setRenderLevel(c.splats.length - 1);
   *   await c.addLodLevel(urls[0]);
   *   c.setRenderLevel(c.splats.length - 1);
   * })();
   * ```
   */
  async addLodLevel(url) {
    const result = await loadCharacterBundle(url);
    if (this._destroyed) return;
    const splat = new Splat(this._engine, result.source);
    this.armature.linkSplat(splat);
    splat.setRenderingEnabled(false);
    if (this._layerIds) splat.setLayers(this._layerIds);
    this._applyLook(splat);
    this.splats.push(splat);
  }
  /**
   * Load an additional splat cloud, link it to this character's armature,
   * and leave it ENABLED so it renders alongside the LOD pyramid. Returns
   * the newly-created {@link Splat} so higher-level systems can drive it
   * directly (typically via {@link Splat.setSplatGroups} +
   * {@link Splat.setVariantMask}).
   *
   * Use case: damage / outfit / state variants where two skinned clouds
   * share one skeleton and per-region visibility masks decide which
   * gaussians each cloud contributes. See the `DamageVariant` preset for
   * the body-part scheme built on top of this primitive.
   *
   * The variant splat's lifecycle is owned by this Character - it is
   * destroyed in {@link destroy} and enabled/disabled by {@link setActive}.
   * Call {@link removeVariantSplat} to retire one early.
   *
   * @param url - URL of a `.bin` rigged to the same skeleton as this
   *   character. The skeleton/animation chunks (if present) are ignored.
   */
  async addVariantSplat(url) {
    const result = await loadCharacterBundle(url);
    if (this._destroyed) {
      throw new Error("Character destroyed while variant splat was loading");
    }
    const splat = new Splat(this._engine, result.source);
    this.armature.linkSplat(splat);
    splat.setRenderingEnabled(true);
    if (this._layerIds) splat.setLayers(this._layerIds);
    this._applyLook(splat);
    this._variantSplats.push(splat);
    return splat;
  }
  /** Remove and destroy a splat previously added via {@link addVariantSplat}.
   *  No-op if `splat` was not from this character. */
  removeVariantSplat(splat) {
    const idx2 = this._variantSplats.indexOf(splat);
    if (idx2 < 0) return;
    this._variantSplats.splice(idx2, 1);
    this.armature.unlinkSplat(splat);
    splat.destroy();
  }
  /** Read-only view of currently-attached variant splats (in insertion order). */
  get variantSplats() {
    return this._variantSplats;
  }
  /**
   * Set the character's position, with `y` measured at GROUND CONTACT: pass the
   * floor height and the feet land on it, whichever container the character
   * came from. Triggers a splat re-sort.
   *
   * `y` goes through {@link groundToEntityY} on the way to the pivot. That is
   * the identity for every legacy `.bin` character, so this is byte-identical
   * to the historical "y is the model origin" behaviour for everything already
   * shipped; only `VIGGCHAR` v1 bundles move. Read the position back with
   * {@link getPosition}, never with `armature.object3D.position`, or a
   * round-trip will double-apply the shift.
   */
  setPosition(x, y, z) {
    this.armature.move(new Vec3(x, this.groundToEntityY(y), z));
  }
  /**
   * The character's current position in the armature pivot's parent space, in
   * the same convention {@link setPosition} takes (`y` at ground contact).
   *
   * The exact inverse of {@link setPosition}: reading a position and writing it
   * straight back is a no-op. That is the property to preserve - it is what
   * lets a caller integrate velocity, tween, or clamp against a position it
   * read without the ground shim compounding once per frame.
   *
   * Returns a fresh {@link Vec3}; the pivot's own vector is not exposed.
   */
  getPosition(out = new Vector35()) {
    const p = this.armature.object3D.position;
    return out.set(p.x, this.entityToGroundY(p.y), p.z);
  }
  /** Set the character's rotation in Euler degrees. The renderer re-sorts by itself when the view direction in the splat's space turns. */
  setRotation(xDeg, yDeg, zDeg) {
    this.armature.object3D.quaternion.setFromEuler(
      _euler.set(xDeg * MathUtils.DEG2RAD, yDeg * MathUtils.DEG2RAD, zDeg * MathUtils.DEG2RAD, "ZYX")
    );
  }
  /** Set non-uniform scale. As with the rotation, no sort is requested. */
  setScale(x, y, z) {
    this.armature.object3D.scale.set(x, y, z);
  }
  /**
   * Immediately start a registered animation (no crossfade).
   *
   * The animation must have been registered on the engine via
   * {@link Animation.register} or embedded in the `.bin` bundle.
   *
   * @param animName - Animation name in `engine.skeletalAnimationLibrary`.
   * @param opts.loop - Loop playback. Default `true`.
   * @param opts.rootMotion - Drive the armature position from the pelvis X/Z channel. Default `false`.
   * @returns `true` if the animation was found and started; `false` otherwise.
   */
  playAnimation(animName, opts) {
    return this.armature.playAnimation(
      animName,
      opts?.rootMotion ?? false,
      opts?.loop ?? true
    );
  }
  /**
   * Smoothly blend from the current pose to a new animation.
   *
   * Snapshots the current bone poses and interpolates toward the new
   * animation over `duration` seconds. Safe to call mid-crossfade - always
   * starts from wherever bones actually are.
   *
   * @param animName - Animation name in `engine.skeletalAnimationLibrary`.
   * @param opts.duration - Crossfade length in seconds. Default `0.08`.
   * @param opts.loop - Loop the target animation. Default `true`.
   * @param opts.rootMotion - Drive the armature position from the pelvis X/Z channel. Default `false`.
   * @returns `true` if the animation was found and the blend started; `false` otherwise.
   */
  crossfadeTo(animName, opts) {
    return this.armature.crossfadeTo(animName, opts);
  }
  /**
   * Play `animName` on the named overlay layer, restricted to a bone mask.
   * Layers compose over the base animation each frame - masked bones blend
   * toward the overlay by `opts.weight` (defaults to `1`).
   *
   * Pass `opts.region: 'upperBody' | 'lowerBody'` to use the built-in masks
   * (canonical 86-bone rig), or `opts.mask` directly to supply your own.
   *
   * Typical use: `character.playAnimation('walk_loop'); character.playLayer('aim', 'aim_rifle', { region: 'upperBody' });`
   */
  playLayer(layerName, animName, opts) {
    let mask = opts?.mask;
    if (!mask && opts?.region) mask = makeRegionMask(opts.region, this.armature.boneNames);
    if (!mask) return false;
    return this.armature.playLayerAnimation(layerName, animName, mask, opts);
  }
  /** Set the overlay weight (0..1) on a layer. */
  setLayerWeight(layerName, weight) {
    this.armature.setLayerWeight(layerName, weight);
  }
  /** Stop and tear down a layer; ramps weight to zero over `fadeDuration` if > 0. */
  stopLayer(layerName, fadeDuration = 0) {
    this.armature.stopLayer(layerName, fadeDuration);
  }
  /** Pause or resume every active overlay layer at once. */
  setAllLayersPaused(paused) {
    this.armature.setAllLayersPaused(paused);
  }
  /**
   * Name of the currently-playing animation, or `null` if no animation is
   * active. Mirrors {@link Armature.currentAnimationName}.
   */
  get currentAnimationName() {
    return this.armature.currentAnimationName;
  }
  /** `true` if an animation is currently active. */
  get isPlaying() {
    return this.armature.isPlaying;
  }
  /**
   * Playback-speed multiplier for the active clip (`1` = author speed, `2` =
   * double speed). Scales only how fast animation time advances, not the
   * authored frame rate or crossfade timing. Mirrors
   * {@link Armature.playbackSpeed}. Use it to tie a locomotion clip's speed
   * to the pivot's movement speed.
   */
  get playbackSpeed() {
    return this.armature.playbackSpeed;
  }
  /** Position in the base clip, in frames (30 fps by convention). Set it to
   *  seek - e.g. to a clip's touchdown frame when the physics lands. */
  get animationTime() {
    return this.armature.animationTime;
  }
  set animationTime(v) {
    this.armature.animationTime = v;
  }
  set playbackSpeed(v) {
    this.armature.playbackSpeed = v;
  }
  /**
   * `true` when a non-looping animation has reached its last frame and is no
   * longer advancing.
   */
  get isFinished() {
    return this.armature.isFinished;
  }
  /**
   * Subscribe to frame-aligned animation events fired as `animTime` advances.
   * The active animation's {@link Animation.events} array is the source; the
   * engine doesn't interpret `name` or `payload` - games define their own
   * vocabulary and route inside the callback.
   *
   * Listeners persist across animation switches. Returns an unsubscribe handle.
   *
   * @example
   * ```ts
   * character.onAnimEvent((e) => {
   *   if (e.name === 'footstep') playFootstepSfx(e.payload);
   * });
   * ```
   */
  onAnimEvent(cb) {
    return this.armature.onAnimEvent(cb);
  }
  /**
   * Stop playback.
   *
   * With `fadeDuration = 0` (the default), snaps immediately to the rest
   * pose. A positive value crossfades back to rest over that many seconds.
   */
  stop(fadeDuration = 0) {
    this.armature.stop(fadeDuration);
  }
  /**
   * Read and reset the pelvis X/Z delta the animation produced since the
   * last call. Only meaningful when
   * {@link Armature.rootMotionMode | armature.rootMotionMode} is `'extract'`;
   * returns `{0, 0}` otherwise.
   *
   * Typical use: a motor / character controller reads this each tick and
   * feeds it into its own velocity integration, so animation root motion
   * composes cleanly with physics, networking, or input.
   *
   * ```ts
   * // in your render loop, after engine.update(dt):
   * const { dx, dz } = character.consumeRootMotionDelta();
   * motor.setMoveVelocity(dx / dt, dz / dt);
   * motor.update(dt);
   * ```
   */
  consumeRootMotionDelta() {
    return this.armature.consumeRootMotionDelta();
  }
  /** True while the character is ticking + rendering (see {@link setActive}). */
  get active() {
    return this._active;
  }
  /**
   * Activate / deactivate this character WITHOUT releasing GPU resources -
   * the basis for object pooling. Deactivating detaches the per-frame update
   * handler and disables every splat object and the armature pivot, so the
   * character stops animating and rendering but keeps all its splats,
   * textures and compiled shaders alive. Reactivating re-attaches the update
   * handler and re-enables the armature; render-LOD then re-picks which splat
   * shows on the next frame (so we only force the current level visible to
   * cover the LOD-disabled case).
   *
   * Reactivate is the cheap path that skips the entire `new Splat` setup cost
   * (texture creation + bone upload + shader compile, ~tens of ms per
   * character) that a fresh {@link load} pays. Callers reposition via
   * `armature.move(...)` and restart animation via `playAnimation(...)` after
   * reactivating.
   *
   * Idempotent.
   */
  setActive(on) {
    if (on === this._active) return;
    this._active = on;
    if (on) {
      this.armature.object3D.visible = true;
      this.splats[this._activeLevel]?.setRenderingEnabled(true);
      for (const s of this._variantSplats) s.setRenderingEnabled(true);
      for (const s of this._overlaySplats) s.setRenderingEnabled(true);
      this._syncUpdateHook();
    } else {
      this._syncUpdateHook();
      for (const s of this.splats) s.setRenderingEnabled(false);
      for (const s of this._variantSplats) s.setRenderingEnabled(false);
      for (const s of this._overlaySplats) s.setRenderingEnabled(false);
      this.armature.object3D.visible = false;
    }
  }
  /**
   * Detach the per-frame playback tick without touching rendering/GPU
   * resources (unlike {@link setActive}). For hosts that drive the armature's
   * clock themselves and apply their own per-frame pose edits, the auto-tick
   * would re-evaluate and overwrite those edits. Idempotent. The same as
   * {@link disableAutoUpdate}.
   */
  detachAutoUpdate() {
    this.disableAutoUpdate();
  }
  /**
   * Stop the automatic per-frame update, for a host that drives it itself
   * with {@link update}; otherwise the character would update twice a frame.
   * Stays off across `setActive` until {@link enableAutoUpdate}. Idempotent.
   */
  disableAutoUpdate() {
    this._autoUpdate = false;
    this._syncUpdateHook();
  }
  /** Give the per-frame update back to the engine. Idempotent. */
  enableAutoUpdate() {
    this._autoUpdate = true;
    this._syncUpdateHook();
  }
  /**
   * Advance this character by `dt` seconds: pick the render LOD, evaluate the
   * pose, push it to the splats. `engine.update()` calls this for every
   * character still on auto-update; call it yourself after
   * {@link disableAutoUpdate}.
   */
  update(dt) {
    this._updateHandler(dt);
  }
  /**
   * Release all GPU/CPU resources: removes the engine update handler, unlinks
   * the splat from the armature, destroys both, and removes the armature
   * pivot from the scene graph.
   */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._syncUpdateHook();
    for (const s of this.splats) {
      s.setRenderingEnabled(false);
      this.armature.unlinkSplat(s);
      s.destroy();
    }
    for (const s of this._variantSplats) {
      s.setRenderingEnabled(false);
      this.armature.unlinkSplat(s);
      s.destroy();
    }
    this._variantSplats.length = 0;
    for (const s of this._overlaySplats) {
      s.setRenderingEnabled(false);
      this.armature.unlinkSplat(s);
      s.destroy();
    }
    this._overlaySplats.length = 0;
    this.armature.destroy();
  }
};
var _euler = new Euler();

// src/three/splat-character.ts
var _color = new Color();
var _rgb = { r: 0, g: 0, b: 0 };
var _groundDelta = new Vector36();
var _parentInverseLinear = new Matrix3();
var _clipSerial = 0;
var SplatCharacter = class _SplatCharacter extends Object3D {
  /** Type flag, in the three.js manner. */
  isSplatCharacter = true;
  type = "SplatCharacter";
  /**
   * The engine-level character this object wraps. Everything not surfaced
   * here - multi-level LOD, variant splats, animation LOD - is reachable
   * through it.
   */
  character;
  _engine;
  _bundles;
  _clip = null;
  _loop = true;
  _finishedSent = false;
  _rootMotion = "off";
  /** Optional world-space floor height. When set, the lowest visible splats
   * are aligned to it after each pose. Useful for dances with no airborne
   * phase; leave null for clips with intentional jumps or flight. */
  groundLockY = null;
  _disposed = false;
  /**
   * @param bundles - Decoded character bundles, finest level of detail first.
   * They are read, never modified, so clones share them.
   * @internal Use {@link VSplatLoader}.
   */
  constructor(engine, bundles, name = "character") {
    super();
    this.name = name;
    this._engine = engine;
    this._bundles = bundles;
    const character = Character.fromBundles(engine, bundles, name);
    character.detachAutoUpdate();
    this.add(character.armature.object3D);
    this.character = character;
    character.onAnimEvent((e) => {
      this.dispatchEvent({ type: "clipevent", clip: this._clip, name: e.name, frame: e.frame, payload: e.payload });
    });
  }
  /** The rig: bone names, bone matrices, bone-length scaling. */
  get armature() {
    return this.character.armature;
  }
  /** The splats that draw this character, one per level of detail. */
  get splats() {
    return this.character.splats;
  }
  // ── Per-frame ────────────────────────────────────────────────────────────
  /**
   * Advance the animation by `delta` seconds and pose the splats. Call once
   * per frame, before rendering.
   */
  update(delta) {
    if (this._disposed) return;
    const armature = this.character.armature;
    const before = armature.animationTime;
    this.character.update(delta);
    if (this.groundLockY !== null) {
      const low = this.character.getLowestWorldY();
      if (low !== null && Number.isFinite(low)) {
        _groundDelta.set(0, this.groundLockY - low, 0);
        if (this.parent) {
          this.parent.updateWorldMatrix(true, false);
          _parentInverseLinear.setFromMatrix4(this.parent.matrixWorld).invert();
          _groundDelta.applyMatrix3(_parentInverseLinear);
        }
        this.position.add(_groundDelta);
      }
    }
    const clip = this._clip;
    if (!clip || !armature.isPlaying) return;
    if (this._loop) {
      if (delta > 0 && !armature.paused && armature.animationTime < before) {
        this.dispatchEvent({ type: "loop", clip });
      }
    } else if (armature.isFinished && !this._finishedSent) {
      this._finishedSent = true;
      this.dispatchEvent({ type: "finished", clip });
    }
  }
  // ── Playback ─────────────────────────────────────────────────────────────
  /** Start `clip` from its first frame, cutting from whatever was playing. */
  play(clip, options) {
    const loop = options?.loop ?? true;
    const armature = this.character.armature;
    armature.frameRate = clip.frameRate;
    this.character.playAnimation(this._keyFor(clip), { loop, rootMotion: this._rootMotion === "apply" });
    this._started(clip, loop);
    return this;
  }
  /** Blend from the current pose into `clip` over `duration` seconds. */
  crossFadeTo(clip, duration = 0.3, options) {
    const loop = options?.loop ?? true;
    const armature = this.character.armature;
    armature.frameRate = clip.frameRate;
    this.character.crossfadeTo(this._keyFor(clip), {
      duration,
      loop,
      rootMotion: this._rootMotion === "apply",
      preserveTime: options?.preserveTime
    });
    this._started(clip, loop);
    return this;
  }
  /** Stop playback and return to the rest pose, blending over `fadeDuration` seconds. */
  stop(fadeDuration = 0) {
    this.character.stop(fadeDuration);
    this._clip = null;
    return this;
  }
  /**
   * Play `clip` on a named layer that overrides part of the body - an upper
   * body wave over a full-body run, say. Calling it again with the same layer
   * name replaces what that layer plays.
   */
  playLayer(layer, clip, options) {
    this.character.playLayer(layer, this._keyFor(clip), {
      region: options.region,
      mask: options.mask,
      loop: options.loop,
      crossfade: options.fadeDuration,
      weight: options.weight
    });
    return this;
  }
  setLayerWeight(layer, weight) {
    this.character.setLayerWeight(layer, weight);
    return this;
  }
  stopLayer(layer, fadeDuration = 0) {
    this.character.stopLayer(layer, fadeDuration);
    return this;
  }
  /** The clip the base track is playing, or `null`. */
  get clip() {
    return this.character.isPlaying ? this._clip : null;
  }
  get isPlaying() {
    return this.character.isPlaying;
  }
  get paused() {
    return this.character.armature.paused;
  }
  set paused(value) {
    this.character.armature.paused = value;
    this.character.setAllLayersPaused(value);
  }
  /** Playback speed multiplier. `1` is the authored speed. */
  get timeScale() {
    return this.character.playbackSpeed;
  }
  set timeScale(value) {
    this.character.playbackSpeed = value;
  }
  /** Position in the current clip, in seconds. */
  get time() {
    const armature = this.character.armature;
    return armature.animationTime / armature.frameRate;
  }
  set time(seconds) {
    const armature = this.character.armature;
    armature.animationTime = seconds * armature.frameRate;
    if (!this._loop) this._finishedSent = armature.isFinished;
  }
  /** Length of the current clip in seconds, or `0` when nothing is playing. */
  get duration() {
    const armature = this.character.armature;
    return armature.animationDuration / armature.frameRate;
  }
  // ── Root motion ──────────────────────────────────────────────────────────
  /** See {@link SplatRootMotion}. Applies to the current clip and every later one. */
  get rootMotion() {
    return this._rootMotion;
  }
  set rootMotion(mode) {
    this._rootMotion = mode;
    this.character.armature.rootMotionMode = mode;
  }
  /**
   * The clip's horizontal travel since the last call, in this object's local
   * space. Non-zero only in `'extract'` mode. `y` is always `0`.
   */
  consumeRootMotion(target = new Vector36()) {
    const { dx, dz } = this.character.consumeRootMotionDelta();
    return target.set(dx, 0, dz);
  }
  // ── Appearance ───────────────────────────────────────────────────────────
  /**
   * Blend the character's colour toward `color` by `amount` (0..1) - a hit
   * flash, a selection highlight. `amount = 0` restores the authored colour.
   */
  setTint(color, amount = 1) {
    _color.set(color).getRGB(_rgb, SRGBColorSpace);
    this.character.setTint(amount, _rgb);
    return this;
  }
  /**
   * Multiply the character's colour by `color`, by `amount` (0..1): darkens or
   * browns while keeping the character's own variation. {@link setTint}
   * returns to the blend.
   */
  setTintMultiply(color, amount = 1) {
    _color.set(color).getRGB(_rgb, SRGBColorSpace);
    this.character.setTintMultiply(amount, _rgb);
    return this;
  }
  /** Contrast and saturation multipliers for the character's colour. `(1, 1)` is unchanged. */
  setGrade(contrast, saturation) {
    for (const splat of this.character.splats) splat.setGrade(contrast, saturation);
    return this;
  }
  /** Alpha multiplier for the whole character, 0..1. `1` draws it unchanged. */
  get opacity() {
    return this.character.splats[0]?.opacity ?? 1;
  }
  set opacity(value) {
    this.character.setOpacity(value);
  }
  /**
   * Reveal the character with a bright front walking from feet to head:
   * `amount` 0 is hidden, 1 is the character unchanged. `inverse` keeps the
   * part ahead of the front, for a character going out. The first call below
   * 1 prepares the effect, which costs a frame on a large character; call
   * {@link prepareReveal} after loading to pay it up front.
   */
  setReveal(amount, inverse = false) {
    this.character.setReveal(amount, inverse);
    return this;
  }
  /** How the reveal looks; unset fields keep their value. See {@link RevealLook}. */
  setRevealLook(look) {
    this.character.setRevealLook(look);
    return this;
  }
  /** Pay the reveal's one-time setup now rather than on its first frame. */
  prepareReveal() {
    this.character.prepareReveal();
    return this;
  }
  /**
   * Run a colour function of your own on every splat after the engine's
   * colour work; `null` removes it. See {@link SplatColorModifier}.
   */
  setColorModifier(modifier) {
    this.character.setColorModifier(modifier);
    return this;
  }
  // ── Performance ──────────────────────────────────────────────────────────
  /**
   * Draw fewer of this character's splats as it gets further away.
   *
   * `nearFraction` of them at `nearDist` and closer, `farFraction` at
   * `farDist` and beyond, interpolated in between. Which splats those are is
   * decided by importance within each 4 cm cell, so the character thins evenly
   * rather than losing a region of itself. See {@link Character.setSplatCountLod}.
   *
   * Needs a camera on the engine to measure distance from - the same one the
   * other distance throttles use:
   *
   * ```ts
   * SplatEngine.shared.camera = camera;
   * character.setSplatCountLod({ nearDist: 4, farDist: 16, farFraction: 0.25 });
   * ```
   */
  setSplatCountLod(opts) {
    this.character.setSplatCountLod(opts);
    return this;
  }
  /** Stop thinning: every splat is drawn again, at any distance. */
  disableSplatCountLod() {
    this.character.disableSplatCountLod();
    return this;
  }
  // ── Rig ──────────────────────────────────────────────────────────────────
  /** Bone names, in rig order. */
  get boneNames() {
    return this.character.armature.rigBoneNames;
  }
  /**
   * World matrix of a bone as of the last {@link SplatCharacter.update} - for
   * attaching a prop to a hand, or aiming a camera at a head.
   *
   * @returns `target`, or `null` when the rig has no bone of that name.
   */
  getBoneWorldMatrix(name, target = new Matrix43()) {
    const armature = this.character.armature;
    const index = armature.rigBoneNames.indexOf(name);
    const matrix = index < 0 ? null : armature.getBoneWorldMatrix(index);
    return matrix ? target.fromArray(matrix.data) : null;
  }
  // ── Lifecycle ────────────────────────────────────────────────────────────
  /**
   * A second character from the same decoded data, at the same transform. The
   * copy starts in the rest pose with nothing playing; it does not share this
   * one's animation state.
   */
  clone() {
    const copy = new _SplatCharacter(this._engine, this._bundles, this.name);
    copy.position.copy(this.position);
    copy.quaternion.copy(this.quaternion);
    copy.scale.copy(this.scale);
    copy.visible = this.visible;
    copy.renderOrder = this.renderOrder;
    copy.layers.mask = this.layers.mask;
    copy.userData = { ...this.userData };
    copy.rootMotion = this._rootMotion;
    copy.groundLockY = this.groundLockY;
    return copy;
  }
  /**
   * Release every GPU resource the character holds. The object stays in the
   * scene graph, empty; remove it yourself if you no longer want it there.
   */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.character.destroy();
    super.dispose();
  }
  _keyFor(clip) {
    if (!clip.registeredName || this._engine.skeletalAnimationLibrary.get(clip.registeredName) === void 0) {
      clip.register(this._engine, `clip:${++_clipSerial}:${clip.name}`);
    }
    return clip.registeredName;
  }
  _started(clip, loop) {
    this._clip = clip;
    this._loop = loop;
    this._finishedSent = false;
    this.character.armature.rootMotionMode = this._rootMotion;
  }
};

// src/three/loaders.ts
import { FileLoader, Loader } from "three";
var GLB_MAGIC2 = 1179937895;
function baseName(url) {
  const file = url.split(/[?#]/)[0].split("/").pop() ?? "";
  return file.replace(/\.\w+$/, "");
}
var SplatLoaderBase = class extends Loader {
  /**
   * The engine loaded objects belong to: the skeleton library, clip registry
   * and lights they share. Leave unset to use {@link SplatEngine.shared}.
   */
  engine = null;
  constructor(manager) {
    super(manager);
  }
  setEngine(engine) {
    this.engine = engine;
    return this;
  }
  load(url, onLoad, onProgress, onError) {
    const loader = new FileLoader(this.manager);
    loader.setPath(this.path);
    loader.setResponseType("arraybuffer");
    loader.setRequestHeader(this.requestHeader);
    loader.setWithCredentials(this.withCredentials);
    loader.load(
      url,
      (data) => {
        this.parseAsync(data, baseName(url)).then(onLoad, (error) => {
          if (onError) onError(error);
          else console.error(error);
          this.manager.itemError(url);
        });
      },
      onProgress,
      onError
    );
  }
  get resolvedEngine() {
    return this.engine ?? SplatEngine.shared;
  }
};
var VSplatLoader = class extends SplatLoaderBase {
  async parseAsync(data, name = "character") {
    const bundle = await decodeCharacterBundle(data);
    return new SplatCharacter(this.resolvedEngine, [bundle], name);
  }
};
var SplatClipLoader = class extends SplatLoaderBase {
  /** For a `.glb` holding several animations, the one to take. Default: the first. */
  animationName;
  async parseAsync(data, name = "") {
    const isGlb = data.byteLength >= 4 && new DataView(data).getUint32(0, true) === GLB_MAGIC2;
    const clip = isGlb ? Animation.parseGlb(data, this.animationName) : Animation.parse(data);
    if (!clip.name) clip.name = name;
    return clip;
  }
};
var SplatPLYLoader = class extends SplatLoaderBase {
  async parseAsync(data, name = "splat") {
    const { numSplats, splats } = parseGaussianPly(data);
    const splat = new Splat(this.resolvedEngine, { packed: packSplats(numSplats, splats) });
    const mesh = splat.object3D;
    mesh.name = name;
    mesh.renderOrder = -1;
    return mesh;
  }
};

// src/scene.ts
import { AmbientLight, Color as Color3, PerspectiveCamera, SRGBColorSpace as SRGBColorSpace2, Scene as ThreeScene, Vector3 as Vector310, WebGLRenderer } from "three";

// src/effects/postfx/camera-frame.ts
import { Color as Color2 } from "three";
var TONEMAP_LINEAR = 0;
var TONEMAP_FILMIC = 1;
var TONEMAP_HEJL = 2;
var TONEMAP_ACES = 3;
var TONEMAP_ACES2 = 4;
var TONEMAP_NEUTRAL = 5;
var TONEMAP_NONE = 6;
var CameraFrame = class {
  rendering = {
    /** One of the `TONEMAP_*` constants. */
    toneMapping: TONEMAP_LINEAR,
    /** MSAA samples for the scene target. 1 = none. */
    samples: 1,
    /** Resolution of the scene target relative to the canvas. */
    renderTargetScale: 1,
    /** Kept for PlayCanvas parity: three.js always composes meshes and splats by depth. */
    sceneDepthMap: false,
    /** Contrast-adaptive sharpening of the scene before tone mapping, 0..1. */
    sharpness: 0
  };
  /**
   * Kept for PlayCanvas parity, so a game that tunes ambient occlusion runs:
   * nothing here renders it.
   */
  ssao = {
    type: "none",
    blurEnabled: true,
    randomize: false,
    intensity: 0.5,
    radius: 30,
    samples: 12,
    power: 6,
    minAngle: 10,
    scale: 1
  };
  bloom = {
    /** Amount of bloom mixed in. 0 turns it off. */
    intensity: 0,
    /** How wide the bloom spreads: the number of blur levels, 1..16. */
    blurLevel: 16
  };
  grading = {
    enabled: false,
    brightness: 1,
    contrast: 1,
    saturation: 1,
    tint: new Color2(1, 1, 1)
  };
  vignette = {
    /** 0 turns it off. */
    intensity: 0,
    inner: 0.5,
    outer: 1,
    curvature: 0.5,
    color: new Color2(0, 0, 0)
  };
  /**
   * Kept for PlayCanvas parity, where changes wait for this call: here the
   * settings are read every frame, so they apply with or without it.
   */
  update() {
  }
};

// src/effects/postfx/frame-shaders.ts
function composeVariantKey(v) {
  return `${v.toneMapping}${v.bloom ? "b" : ""}${v.grading ? "g" : ""}${v.vignette ? "v" : ""}${v.sharpen ? "s" : ""}`;
}
var TONEMAP_GLSL = {
  [TONEMAP_LINEAR]: "vec3 toneMap(vec3 color, float exposure) { return color * exposure; }",
  [TONEMAP_FILMIC]: `
const float A = 0.15; const float B = 0.50; const float C = 0.10;
const float D = 0.20; const float E = 0.02; const float F = 0.30; const float W = 11.2;
vec3 uncharted2Tonemap(vec3 x) { return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
vec3 toneMap(vec3 color, float exposure) {
    color = uncharted2Tonemap(color * exposure);
    return color / uncharted2Tonemap(vec3(W));
}`,
  [TONEMAP_HEJL]: `
vec3 toneMap(vec3 color, float exposure) {
    color *= exposure;
    const float A = 0.22, B = 0.3, C = 0.1, D = 0.2, E = 0.01, F = 0.3;
    const float Scl = 1.25;
    vec3 h = max(vec3(0.0), color - vec3(0.004));
    return (h * ((Scl * A) * h + Scl * vec3(C * B)) + Scl * vec3(D * E)) / (h * (A * h + vec3(B)) + vec3(D * F)) - Scl * vec3(E / F);
}`,
  [TONEMAP_ACES]: `
vec3 toneMap(vec3 color, float exposure) {
    vec3 x = color * exposure;
    return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}`,
  [TONEMAP_ACES2]: `
const mat3 ACESInputMat = mat3(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777);
const mat3 ACESOutputMat = mat3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
vec3 RRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
}
vec3 toneMap(vec3 color, float exposure) {
    color *= exposure / 0.6;
    color = color * ACESInputMat;
    color = RRTAndODTFit(color);
    color = color * ACESOutputMat;
    return clamp(color, 0.0, 1.0);
}`,
  [TONEMAP_NEUTRAL]: `
vec3 toneMap(vec3 color, float exposure) {
    color *= exposure;
    float startCompression = 0.8 - 0.04;
    float desaturation = 0.15;
    float x = min(color.r, min(color.g, color.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    color -= offset;
    float peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) return color;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3(newPeak), g);
}`
};
var TONEMAP_NONE_GLSL = "vec3 toneMap(vec3 color, float exposure) { return color; }";
var TONEMAP_WGSL = {
  [TONEMAP_LINEAR]: "fn toneMap(color: vec3f, exposure: f32) -> vec3f { return color * exposure; }",
  [TONEMAP_FILMIC]: `
fn uncharted2Tonemap(x: vec3f) -> vec3f {
    let A = 0.15; let B = 0.50; let C = 0.10; let D = 0.20; let E = 0.02; let F = 0.30;
    return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;
}
fn toneMap(color: vec3f, exposure: f32) -> vec3f {
    return uncharted2Tonemap(color * exposure) / uncharted2Tonemap(vec3f(11.2));
}`,
  [TONEMAP_HEJL]: `
fn toneMap(colorIn: vec3f, exposure: f32) -> vec3f {
    let color = colorIn * exposure;
    let A = 0.22; let B = 0.3; let C = 0.1; let D = 0.2; let E = 0.01; let F = 0.3;
    let Scl = 1.25;
    let h = max(vec3f(0.0), color - vec3f(0.004));
    return (h * ((Scl * A) * h + Scl * vec3f(C * B)) + Scl * vec3f(D * E)) / (h * (A * h + vec3f(B)) + vec3f(D * F)) - Scl * vec3f(E / F);
}`,
  [TONEMAP_ACES]: `
fn toneMap(color: vec3f, exposure: f32) -> vec3f {
    let x = color * exposure;
    return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}`,
  [TONEMAP_ACES2]: `
const ACESInputMat = mat3x3f(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777);
const ACESOutputMat = mat3x3f(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
fn RRTAndODTFit(v: vec3f) -> vec3f {
    let a = v * (v + 0.0245786) - 0.000090537;
    let b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
}
fn toneMap(colorIn: vec3f, exposure: f32) -> vec3f {
    var color = colorIn * (exposure / 0.6);
    color = color * ACESInputMat;
    color = RRTAndODTFit(color);
    color = color * ACESOutputMat;
    return clamp(color, vec3f(0.0), vec3f(1.0));
}`,
  [TONEMAP_NEUTRAL]: `
fn toneMap(colorIn: vec3f, exposure: f32) -> vec3f {
    var color = colorIn * exposure;
    let startCompression = 0.8 - 0.04;
    let desaturation = 0.15;
    let x = min(color.r, min(color.g, color.b));
    let offset = select(0.04, x - 6.25 * x * x, x < 0.08);
    color -= offset;
    let peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) { return color; }
    let d = 1.0 - startCompression;
    let newPeak = 1.0 - d * d / (peak + d - startCompression);
    color *= newPeak / peak;
    let g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(color, vec3f(newPeak), g);
}`
};
var TONEMAP_NONE_WGSL = "fn toneMap(color: vec3f, exposure: f32) -> vec3f { return color; }";
function composeSource(v) {
  return {
    name: `postfx-compose-${composeVariantKey(v)}`,
    glsl: composeGLSL(v),
    wgsl: composeWGSL(v)
  };
}
function composeGLSL(v) {
  return (
    /* glsl */
    `
precision highp float;
varying vec2 vUv0;
uniform sampler2D sceneTexture;
uniform vec2 sceneTextureInvRes;
uniform float exposure;
${v.bloom ? "uniform sampler2D bloomTexture;\nuniform float bloomIntensity;" : ""}
${v.grading ? "uniform vec3 brightnessContrastSaturation;\nuniform vec3 tint;" : ""}
${v.vignette ? "uniform vec4 vignetterParams;\nuniform vec3 vignetteColor;" : ""}
${v.sharpen ? "uniform float sharpness;" : ""}

${TONEMAP_GLSL[v.toneMapping] ?? TONEMAP_NONE_GLSL}

float maxComponent(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 toSDR(vec3 c) { return c / (1.0 + maxComponent(c)); }
vec3 toHDR(vec3 c) { return c / max(1.0 - maxComponent(c), 1e-4); }

vec3 linearToSrgb(vec3 c) {
    c = max(c, 0.0);
    return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

void main() {
    vec2 uv = vUv0;
    vec4 scene = texture2D(sceneTexture, uv);
    vec3 result = scene.rgb;
${v.sharpen ? `
    // Contrast-adaptive sharpening, HDR variant.
    float x = sceneTextureInvRes.x;
    float y = sceneTextureInvRes.y;
    vec3 a = toSDR(texture2D(sceneTexture, uv + vec2(0.0, -y)).rgb);
    vec3 b = toSDR(texture2D(sceneTexture, uv + vec2(-x, 0.0)).rgb);
    vec3 c = toSDR(result);
    vec3 d = toSDR(texture2D(sceneTexture, uv + vec2(x, 0.0)).rgb);
    vec3 e = toSDR(texture2D(sceneTexture, uv + vec2(0.0, y)).rgb);
    float minG = min(a.g, min(b.g, min(c.g, min(d.g, e.g))));
    float maxG = max(a.g, max(b.g, max(c.g, max(d.g, e.g))));
    float w = sqrt(min(1.0 - maxG, minG) / max(maxG, 1e-4)) * sharpness;
    result = toHDR(max((w * (a + b + d + e) + c) / (4.0 * w + 1.0), 0.0));` : ""}
${v.bloom ? `
    result += texture2D(bloomTexture, uv).rgb * bloomIntensity;` : ""}
${v.grading ? `
    result *= tint;
    result *= brightnessContrastSaturation.x;
    float grey = dot(result, vec3(0.3, 0.59, 0.11));
    grey = grey / max(1.0, maxComponent(result));
    result = mix(vec3(grey), result, brightnessContrastSaturation.z);
    result = mix(vec3(0.5), result, brightnessContrastSaturation.y);` : ""}
    result = toneMap(max(vec3(0.0), result), exposure);
${v.vignette ? `
    vec2 curve = pow(abs(uv * 2.0 - 1.0), vec2(1.0 / vignetterParams.z));
    float edge = pow(length(curve), vignetterParams.z);
    float vig = 1.0 - vignetterParams.w * smoothstep(vignetterParams.x, vignetterParams.y, edge);
    result = mix(vignetteColor, result, vig);` : ""}
    gl_FragColor = vec4(linearToSrgb(result), scene.a);
}
`
  );
}
function composeWGSL(v) {
  return (
    /* wgsl */
    `
var sceneTexture: texture_2d<f32>;
var sceneTextureSampler: sampler;
uniform sceneTextureInvRes: vec2f;
uniform exposure: f32;
${v.bloom ? "var bloomTexture: texture_2d<f32>;\nvar bloomTextureSampler: sampler;\nuniform bloomIntensity: f32;" : ""}
${v.grading ? "uniform brightnessContrastSaturation: vec3f;\nuniform tint: vec3f;" : ""}
${v.vignette ? "uniform vignetterParams: vec4f;\nuniform vignetteColor: vec3f;" : ""}
${v.sharpen ? "uniform sharpness: f32;" : ""}

${TONEMAP_WGSL[v.toneMapping] ?? TONEMAP_NONE_WGSL}

fn maxComponent(c: vec3f) -> f32 { return max(c.r, max(c.g, c.b)); }
fn toSDR(c: vec3f) -> vec3f { return c / (1.0 + maxComponent(c)); }
fn toHDR(c: vec3f) -> vec3f { return c / max(1.0 - maxComponent(c), 1e-4); }

fn linearToSrgb(cIn: vec3f) -> vec3f {
    let c = max(cIn, vec3f(0.0));
    return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}

@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    let uv = input.texUv;
    let scene = textureSampleLevel(sceneTexture, sceneTextureSampler, uv, 0.0);
    var result = scene.rgb;
${v.sharpen ? `
    let x = uniform.sceneTextureInvRes.x;
    let y = uniform.sceneTextureInvRes.y;
    let a = toSDR(textureSampleLevel(sceneTexture, sceneTextureSampler, uv + vec2f(0.0, -y), 0.0).rgb);
    let b = toSDR(textureSampleLevel(sceneTexture, sceneTextureSampler, uv + vec2f(-x, 0.0), 0.0).rgb);
    let c = toSDR(result);
    let d = toSDR(textureSampleLevel(sceneTexture, sceneTextureSampler, uv + vec2f(x, 0.0), 0.0).rgb);
    let e = toSDR(textureSampleLevel(sceneTexture, sceneTextureSampler, uv + vec2f(0.0, y), 0.0).rgb);
    let minG = min(a.g, min(b.g, min(c.g, min(d.g, e.g))));
    let maxG = max(a.g, max(b.g, max(c.g, max(d.g, e.g))));
    let w = sqrt(min(1.0 - maxG, minG) / max(maxG, 1e-4)) * uniform.sharpness;
    result = toHDR(max((w * (a + b + d + e) + c) / (4.0 * w + 1.0), vec3f(0.0)));` : ""}
${v.bloom ? `
    result += textureSampleLevel(bloomTexture, bloomTextureSampler, uv, 0.0).rgb * uniform.bloomIntensity;` : ""}
${v.grading ? `
    let bcs = uniform.brightnessContrastSaturation;
    result *= uniform.tint;
    result *= bcs.x;
    let grey = dot(result, vec3f(0.3, 0.59, 0.11)) / max(1.0, maxComponent(result));
    result = mix(vec3f(grey), result, bcs.z);
    result = mix(vec3f(0.5), result, bcs.y);` : ""}
    result = toneMap(max(vec3f(0.0), result), uniform.exposure);
${v.vignette ? `
    let vp = uniform.vignetterParams;
    let curve = pow(abs(uv * 2.0 - 1.0), vec2f(1.0 / vp.z));
    let edge = pow(length(curve), vp.z);
    let vig = 1.0 - vp.w * smoothstep(vp.x, vp.y, edge);
    result = mix(uniform.vignetteColor, result, vig);` : ""}
    output.color = vec4f(linearToSrgb(result), scene.a);
    return output;
}
`
  );
}
var BLOOM_PREFILTER = {
  name: "postfx-bloom-half",
  glsl: (
    /* glsl */
    `
precision highp float;
varying vec2 vUv0;
uniform sampler2D sourceTexture;
void main() {
    gl_FragColor = vec4(max(texture2D(sourceTexture, vUv0).rgb, 0.0), 1.0);
}
`
  ),
  wgsl: (
    /* wgsl */
    `
var sourceTexture: texture_2d<f32>;
var sourceTextureSampler: sampler;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    output.color = vec4f(max(textureSampleLevel(sourceTexture, sourceTextureSampler, input.texUv, 0.0).rgb, vec3f(0.0)), 1.0);
    return output;
}
`
  )
};
var BLOOM_DOWNSAMPLE = {
  name: "postfx-bloom-down",
  glsl: (
    /* glsl */
    `
precision highp float;
varying vec2 vUv0;
uniform sampler2D sourceTexture;
uniform vec2 sourceInvResolution;
vec3 tap(vec2 o) { return texture2D(sourceTexture, vUv0 + o * sourceInvResolution).rgb; }
void main() {
    vec3 value = tap(vec2(0.0)) * 0.125;
    value += (tap(vec2(-2.0, 2.0)) + tap(vec2(2.0, 2.0)) + tap(vec2(-2.0, -2.0)) + tap(vec2(2.0, -2.0))) * 0.03125;
    value += (tap(vec2(0.0, 2.0)) + tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0))) * 0.0625;
    value += (tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0)) + tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0))) * 0.125;
    gl_FragColor = vec4(value, 1.0);
}
`
  ),
  wgsl: (
    /* wgsl */
    `
var sourceTexture: texture_2d<f32>;
var sourceTextureSampler: sampler;
uniform sourceInvResolution: vec2f;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    let uv = input.texUv;
    let s = uniform.sourceInvResolution;
    var value = textureSampleLevel(sourceTexture, sourceTextureSampler, uv, 0.0).rgb * 0.125;
    value += (textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-2.0, 2.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(2.0, 2.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-2.0, -2.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(2.0, -2.0) * s, 0.0).rgb) * 0.03125;
    value += (textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(0.0, 2.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-2.0, 0.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(2.0, 0.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(0.0, -2.0) * s, 0.0).rgb) * 0.0625;
    value += (textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-1.0, 1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(1.0, 1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-1.0, -1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(1.0, -1.0) * s, 0.0).rgb) * 0.125;
    output.color = vec4f(value, 1.0);
    return output;
}
`
  )
};
var BLOOM_UPSAMPLE = {
  name: "postfx-bloom-up",
  blend: "add",
  glsl: (
    /* glsl */
    `
precision highp float;
varying vec2 vUv0;
uniform sampler2D sourceTexture;
uniform vec2 sourceInvResolution;
vec3 tap(vec2 o) { return texture2D(sourceTexture, vUv0 + o * sourceInvResolution).rgb; }
void main() {
    vec3 value = tap(vec2(0.0)) * 0.25;
    value += (tap(vec2(0.0, 1.0)) + tap(vec2(-1.0, 0.0)) + tap(vec2(1.0, 0.0)) + tap(vec2(0.0, -1.0))) * 0.125;
    value += (tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0)) + tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0))) * 0.0625;
    gl_FragColor = vec4(value, 1.0);
}
`
  ),
  wgsl: (
    /* wgsl */
    `
var sourceTexture: texture_2d<f32>;
var sourceTextureSampler: sampler;
uniform sourceInvResolution: vec2f;
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    let uv = input.texUv;
    let s = uniform.sourceInvResolution;
    var value = textureSampleLevel(sourceTexture, sourceTextureSampler, uv, 0.0).rgb * 0.25;
    value += (textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(0.0, 1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-1.0, 0.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(1.0, 0.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(0.0, -1.0) * s, 0.0).rgb) * 0.125;
    value += (textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-1.0, 1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(1.0, 1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(-1.0, -1.0) * s, 0.0).rgb
        + textureSampleLevel(sourceTexture, sourceTextureSampler, uv + vec2f(1.0, -1.0) * s, 0.0).rgb) * 0.0625;
    output.color = vec4f(value, 1.0);
    return output;
}
`
  )
};

// src/effects/postfx/program.ts
import {
  ClampToEdgeWrapping as ClampToEdgeWrapping4,
  HalfFloatType as HalfFloatType2,
  LinearFilter,
  LinearSRGBColorSpace,
  NoColorSpace,
  RGBAFormat as RGBAFormat4,
  RenderTarget,
  UnsignedByteType,
  WebGLRenderTarget
} from "three";

// src/effects/postfx/webgl-program.ts
import {
  AddEquation,
  BufferAttribute as BufferAttribute3,
  BufferGeometry as BufferGeometry2,
  CustomBlending as CustomBlending2,
  Mesh as Mesh2,
  NoBlending as NoBlending2,
  NormalBlending,
  OneFactor as OneFactor2,
  OrthographicCamera,
  ShaderMaterial
} from "three";

// src/effects/postfx/uniforms.ts
import { Vector2 as Vector23, Vector3 as Vector37, Vector4 as Vector43 } from "three";
function assignUniform(holder, value) {
  const current = holder.value;
  if (value === null || typeof value === "number" || value.isTexture) {
    holder.value = value;
  } else if (current && typeof current.fromArray === "function") {
    if (value.isVector4 || value.isVector3 || value.isVector2) current.copy(value);
    else current.fromArray(value);
  } else {
    holder.value = value;
  }
}
function initialUniformValue(type) {
  switch (type) {
    case "vec2":
      return new Vector23();
    case "vec3":
      return new Vector37();
    case "vec4":
      return new Vector43();
    case "texture":
    case "sampler":
      return null;
    default:
      return 0;
  }
}

// src/effects/postfx/webgl-program.ts
var TRIANGLE = new BufferGeometry2();
TRIANGLE.setAttribute("position", new BufferAttribute3(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
var CAMERA = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
var VERTEX = (
  /* glsl */
  `
varying vec2 vUv0;
void main() {
    vUv0 = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
);
var GLSL_UNIFORM = /^\s*uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+(\w+)\s*;/gm;
var GLSL_TYPES = {
  float: "float",
  int: "int",
  vec2: "vec2",
  vec3: "vec3",
  vec4: "vec4",
  sampler2D: "texture"
};
function glslUniforms(source) {
  const out = [];
  for (const m of source.matchAll(GLSL_UNIFORM)) {
    const type = GLSL_TYPES[m[1]];
    if (!type) throw new Error(`[PostFX] unsupported GLSL uniform type '${m[1]}' for '${m[2]}'`);
    out.push({ name: m[2], type });
  }
  return out;
}
var WebGLPostFXProgram = class {
  _renderer;
  _material;
  _mesh;
  constructor(renderer, source) {
    this._renderer = renderer;
    const uniforms = {};
    for (const u of glslUniforms(source.glsl)) uniforms[u.name] = { value: initialUniformValue(u.type) };
    const blend = source.blend ?? "none";
    this._material = new ShaderMaterial({
      name: source.name,
      vertexShader: VERTEX,
      fragmentShader: source.glsl,
      uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: blend !== "none",
      blending: blend === "add" ? CustomBlending2 : blend === "alpha" ? NormalBlending : NoBlending2,
      blendEquation: AddEquation,
      blendSrc: OneFactor2,
      blendDst: OneFactor2,
      blendSrcAlpha: OneFactor2,
      blendDstAlpha: OneFactor2,
      toneMapped: false
    });
    this._mesh = new Mesh2(TRIANGLE, this._material);
    this._mesh.frustumCulled = false;
  }
  set(name, value) {
    const holder = this._material.uniforms[name];
    if (holder) assignUniform(holder, value);
  }
  draw(target) {
    const r = this._renderer;
    const autoClear = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(target);
    r.render(this._mesh, CAMERA);
    r.autoClear = autoClear;
  }
  dispose() {
    this._material.dispose();
  }
};
var webglPostFXBackend = {
  createProgram: (renderer, source) => new WebGLPostFXProgram(renderer, source)
};

// src/effects/postfx/program.ts
var webgpuBackend2 = null;
function registerPostFXWebGPUBackend(backend) {
  webgpuBackend2 = backend;
}
function isWebGPURenderer(renderer) {
  return renderer.isWebGPURenderer === true;
}
function postFXBackendFor(renderer) {
  if (!isWebGPURenderer(renderer)) return webglPostFXBackend;
  if (!webgpuBackend2) {
    throw new Error(
      "[PostFX] post-processing under WebGPURenderer needs the '@viggle/splat-engine-three/webgpu' entry point"
    );
  }
  return webgpuBackend2;
}
function createPostFXTarget(renderer, width2, height, opts) {
  const options = {
    type: opts.format === "hdr" ? HalfFloatType2 : UnsignedByteType,
    format: RGBAFormat4,
    // Splats decode their display-referred colour for a linear target; the
    // 8-bit chain is only ever written by post-process shaders.
    colorSpace: opts.format === "hdr" ? LinearSRGBColorSpace : NoColorSpace,
    depthBuffer: opts.depth ?? false,
    stencilBuffer: false,
    samples: opts.samples && opts.samples > 1 ? opts.samples : 0,
    generateMipmaps: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping4,
    wrapT: ClampToEdgeWrapping4
  };
  const w = Math.max(1, Math.floor(width2));
  const h = Math.max(1, Math.floor(height));
  return isWebGPURenderer(renderer) ? new RenderTarget(w, h, options) : new WebGLRenderTarget(w, h, options);
}
function ensurePostFXTarget(renderer, current, width2, height, opts) {
  const w = Math.max(1, Math.floor(width2));
  const h = Math.max(1, Math.floor(height));
  const samples = opts.samples && opts.samples > 1 ? opts.samples : 0;
  if (current && current.samples === samples) {
    if (current.width !== w || current.height !== h) current.setSize(w, h);
    return current;
  }
  current?.dispose();
  return createPostFXTarget(renderer, w, h, opts);
}

// src/effects/postfx/frame-renderer.ts
var FrameRenderer = class {
  _renderer;
  _scene = null;
  _half = null;
  _levels = [];
  _compose = /* @__PURE__ */ new Map();
  _prefilter = null;
  _down = null;
  _up = null;
  constructor(renderer) {
    this._renderer = renderer;
  }
  /** Draw the scene into the linear scene target and return it. */
  renderScene(scene, camera, width2, height, samples) {
    const r = this._renderer;
    this._scene = ensurePostFXTarget(r, this._scene, width2, height, { format: "hdr", depth: true, samples });
    r.setRenderTarget(this._scene);
    r.render(scene, camera);
    return this._scene;
  }
  /** Bloom, grade, tone map, vignette and encode the scene target into `target` (`null`: the canvas). */
  compose(frame, exposure, target) {
    const scene = this._scene;
    if (!scene) return;
    const variant = {
      toneMapping: frame.rendering.toneMapping,
      bloom: frame.bloom.intensity > 0,
      grading: frame.grading.enabled,
      vignette: frame.vignette.intensity > 0,
      sharpen: frame.rendering.sharpness > 0
    };
    const key = composeVariantKey(variant);
    let program = this._compose.get(key);
    if (!program) {
      program = postFXBackendFor(this._renderer).createProgram(this._renderer, composeSource(variant));
      this._compose.set(key, program);
    }
    program.set("sceneTexture", scene.texture);
    program.set("sceneTextureInvRes", [1 / scene.width, 1 / scene.height]);
    program.set("exposure", exposure);
    if (variant.bloom) {
      program.set("bloomTexture", this._bloom(scene, frame.bloom.blurLevel));
      program.set("bloomIntensity", frame.bloom.intensity);
    } else {
      this._releaseBloom();
    }
    if (variant.grading) {
      const g = frame.grading;
      program.set("brightnessContrastSaturation", [g.brightness, g.contrast, g.saturation]);
      program.set("tint", [g.tint.r, g.tint.g, g.tint.b]);
    }
    if (variant.vignette) {
      const v = frame.vignette;
      program.set("vignetterParams", [v.inner, v.outer, v.curvature, v.intensity]);
      program.set("vignetteColor", [v.color.r, v.color.g, v.color.b]);
    }
    if (variant.sharpen) {
      program.set("sharpness", -0.125 + (-0.2 + 0.125) * Math.min(1, frame.rendering.sharpness));
    }
    program.draw(target);
  }
  /**
   * PlayCanvas's bloom: a half-size copy of the scene, `levels` 13-tap
   * downsamples each half the last, then 9-tap upsamples added back up the
   * chain. Returns the top level, a quarter of the scene's size.
   */
  _bloom(scene, blurLevel) {
    const r = this._renderer;
    const backend = postFXBackendFor(r);
    this._prefilter ??= backend.createProgram(r, BLOOM_PREFILTER);
    this._down ??= backend.createProgram(r, BLOOM_DOWNSAMPLE);
    this._up ??= backend.createProgram(r, BLOOM_UPSAMPLE);
    let w = Math.max(1, Math.floor(scene.width / 2));
    let h = Math.max(1, Math.floor(scene.height / 2));
    this._half = ensurePostFXTarget(r, this._half, w, h, { format: "hdr" });
    const count = Math.min(Math.max(Math.floor(Math.log2(Math.min(w, h))), 1), Math.max(1, Math.floor(blurLevel)));
    for (let i = 0; i < count; i++) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      this._levels[i] = ensurePostFXTarget(r, this._levels[i] ?? null, w, h, { format: "hdr" });
    }
    for (const rt of this._levels.splice(count)) rt.dispose();
    this._prefilter.set("sourceTexture", scene.texture);
    this._prefilter.draw(this._half);
    let source = this._half;
    for (const level of this._levels) {
      this._down.set("sourceTexture", source.texture);
      this._down.set("sourceInvResolution", [1 / source.width, 1 / source.height]);
      this._down.draw(level);
      source = level;
    }
    for (let i = count - 2; i >= 0; i--) {
      const from = this._levels[i + 1];
      this._up.set("sourceTexture", from.texture);
      this._up.set("sourceInvResolution", [1 / from.width, 1 / from.height]);
      this._up.draw(this._levels[i]);
    }
    return this._levels[0].texture;
  }
  /** Free the render targets, keeping the compiled programs for when the frame is back. */
  releaseTargets() {
    this._scene?.dispose();
    this._scene = null;
    this._releaseBloom();
  }
  dispose() {
    this.releaseTargets();
    for (const p of this._compose.values()) p.dispose();
    this._prefilter?.dispose();
    this._down?.dispose();
    this._up?.dispose();
    this._compose.clear();
    this._prefilter = this._down = this._up = null;
  }
  _releaseBloom() {
    this._half?.dispose();
    this._half = null;
    for (const rt of this._levels) rt.dispose();
    this._levels.length = 0;
  }
};

// src/effects/postfx/postfx.ts
var DEFAULT_FRAME = new CameraFrame();
var PostFX = class {
  _scene;
  _passes = [];
  _config = {};
  _overlays = /* @__PURE__ */ new Set();
  _frameRenderer = null;
  _capture = null;
  _chain = [];
  _width = 1;
  _height = 1;
  constructor(scene) {
    this._scene = scene;
  }
  /** The camera's built-in effects, once {@link getOrCreateCameraFrame} has created them. */
  cameraFrame = null;
  /** Whether anything sits between the scene render and the canvas. */
  get active() {
    return this.cameraFrame !== null || this._passes.length > 0;
  }
  /** The passes, in the order they run. */
  get passes() {
    return this._passes;
  }
  /** The scene camera's {@link CameraFrame}, created on first call. */
  getOrCreateCameraFrame() {
    return this.cameraFrame ??= new CameraFrame();
  }
  /** Drop the {@link CameraFrame}, and every effect it applied. */
  destroyCameraFrame() {
    this.cameraFrame = null;
    this._releaseIfIdle();
  }
  /** Add a pass at the end of the chain. Returns it, for keeping a handle. */
  add(pass) {
    if (this._passes.includes(pass)) return pass;
    pass.configureFrame?.(this._scene, this._config);
    if (this._config.requireFrame || this._config.sceneDepthMap) this.getOrCreateCameraFrame();
    this._passes.push(pass);
    pass.install(this._scene, { frame: this.cameraFrame });
    return pass;
  }
  /** Take a pass out of the chain. No-op when it is not in it. */
  remove(pass) {
    const i = this._passes.indexOf(pass);
    if (i < 0) return;
    this._passes.splice(i, 1);
    pass.uninstall(this._scene);
    this._releaseIfIdle();
  }
  /** Whether `pass` is in the chain. */
  has(pass) {
    return this._passes.includes(pass);
  }
  /** @internal */
  addOverlay(overlay) {
    this._overlays.add(overlay);
  }
  /** @internal */
  removeOverlay(overlay) {
    this._overlays.delete(overlay);
  }
  /** Draw one frame: the scene, then every pass. Called by the scene's loop. @internal */
  render() {
    const scene = this._scene;
    const renderer = scene.renderer;
    scene.refreshMatrices();
    if (!this.active) {
      renderer.render(scene.threeScene, scene.camera);
      for (const overlay of this._overlays) overlay.renderOverlay(null, this._width, this._height);
      return;
    }
    const frame = this.cameraFrame;
    const capturing = this._passes.filter((p) => p.capturesScene && p.render);
    const width2 = this._width;
    const height = this._height;
    const capture = capturing[0]?.getSceneCaptureSize?.(width2, height) ?? { width: width2, height };
    const scale = frame?.rendering.renderTargetScale ?? 1;
    const fr = this._frameRenderer ??= new FrameRenderer(renderer);
    scene.useLinearClearColor(true);
    const sceneTarget = fr.renderScene(
      scene.threeScene,
      scene.camera,
      Math.max(1, Math.floor(capture.width * scale)),
      Math.max(1, Math.floor(capture.height * scale)),
      frame?.rendering.samples ?? 1
    );
    scene.useLinearClearColor(false);
    for (const overlay of this._overlays) overlay.renderOverlay(sceneTarget, sceneTarget.width, sceneTarget.height);
    let input = null;
    if (capturing.length > 0) {
      this._capture = ensurePostFXTarget(renderer, this._capture, capture.width, capture.height, { format: "ldr" });
      input = this._capture;
    }
    fr.compose(frame ?? DEFAULT_FRAME, renderer.toneMappingExposure, input);
    for (let i = 0; i < capturing.length; i++) {
      let output = null;
      if (i < capturing.length - 1) {
        this._chain[i] = ensurePostFXTarget(renderer, this._chain[i] ?? null, width2, height, { format: "ldr" });
        output = this._chain[i];
      }
      capturing[i].render({
        renderer,
        frame,
        inputTarget: input,
        outputTarget: output,
        width: output?.width ?? width2,
        height: output?.height ?? height
      });
      input = output;
    }
    for (const rt of this._chain.splice(Math.max(0, capturing.length - 1))) rt.dispose();
    renderer.setRenderTarget(null);
  }
  /** The drawing buffer changed size. Called by the scene. @internal */
  resize(width2, height) {
    this._width = Math.max(1, width2);
    this._height = Math.max(1, height);
  }
  /** Tear everything down. Called by {@link Scene.destroy}. @internal */
  destroyAll() {
    for (let i = this._passes.length - 1; i >= 0; i--) {
      try {
        this._passes[i].uninstall(this._scene);
      } catch {
      }
    }
    this._passes.length = 0;
    this._overlays.clear();
    this.cameraFrame = null;
    this._releaseIfIdle();
    this._frameRenderer?.dispose();
    this._frameRenderer = null;
  }
  // Back on the direct path, the targets in between would only hold memory.
  _releaseIfIdle() {
    if (this.active) return;
    this._frameRenderer?.releaseTargets();
    this._capture?.dispose();
    this._capture = null;
    for (const rt of this._chain) rt.dispose();
    this._chain.length = 0;
  }
};

// src/physics/physics-world.ts
import { Vector3 as Vector39 } from "three";

// src/physics/ammo.ts
function ammo() {
  const a = globalThis.Ammo;
  if (!a?.btVector3) {
    throw new Error(
      "[physics] globalThis.Ammo is not set. Pass physics: true (with Ammo loaded) or physics: { loadAmmo } to Scene.create first."
    );
  }
  return a;
}
var CF_KINEMATIC_OBJECT = 2;
var CF_NO_CONTACT_RESPONSE = 4;
var ACTIVE_TAG = 1;
var DISABLE_DEACTIVATION = 4;
var DISABLE_SIMULATION = 5;
var BT_DISABLE_WORLD_GRAVITY = 1;

// src/physics/rigid-body.ts
import { BufferGeometry as BufferGeometry3, EventDispatcher, Euler as Euler2, Matrix4 as Matrix44, Quaternion as Quaternion3, Vector3 as Vector38 } from "three";
var BODYGROUP_NONE = 0;
var BODYGROUP_DEFAULT = 1;
var BODYGROUP_DYNAMIC = 1;
var BODYGROUP_STATIC = 2;
var BODYGROUP_KINEMATIC = 4;
var BODYGROUP_ENGINE_1 = 8;
var BODYGROUP_TRIGGER = 16;
var BODYGROUP_ENGINE_2 = 32;
var BODYGROUP_ENGINE_3 = 64;
var BODYGROUP_USER_1 = 128;
var BODYGROUP_USER_2 = 256;
var BODYGROUP_USER_3 = 512;
var BODYGROUP_USER_4 = 1024;
var BODYGROUP_USER_5 = 2048;
var BODYGROUP_USER_6 = 4096;
var BODYGROUP_USER_7 = 8192;
var BODYGROUP_USER_8 = 16384;
var BODYMASK_NONE = 0;
var BODYMASK_ALL = 65535;
var BODYMASK_STATIC = 2;
var BODYMASK_NOT_STATIC = 65535 ^ 2;
var BODYMASK_NOT_STATIC_KINEMATIC = 65535 ^ (2 | 4);
function defaultGroup(type) {
  return type === "dynamic" ? BODYGROUP_DYNAMIC : type === "kinematic" ? BODYGROUP_KINEMATIC : BODYGROUP_STATIC;
}
function defaultMask(type) {
  return type === "static" ? BODYMASK_NOT_STATIC : BODYMASK_ALL;
}
var RigidBody = class extends EventDispatcher {
  /** The object this body moves (dynamic) or follows (kinematic, trigger). */
  object;
  /** The shape description the body was built from. */
  shape;
  /** True for a sensor body; see {@link RigidBodyOptions.trigger}. */
  isTrigger;
  /** @internal Key for looking the body up from a Bullet pointer (`btRigidBody` user index). */
  _id;
  _host;
  _ammoShape;
  /** Native objects the shape keeps alive (triangle meshes), freed with it. */
  _shapeParts;
  _body = null;
  _type;
  _mass;
  _friction;
  _rollingFriction;
  _restitution;
  _linearDamping;
  _angularDamping;
  _linearFactor = new Vector38(1, 1, 1);
  _angularFactor = new Vector38(1, 1, 1);
  _gravityScale;
  _group;
  _mask;
  _enabled;
  _inWorld = false;
  _linearOffset;
  _angularOffset;
  _linearVelocity = new Vector38();
  _angularVelocity = new Vector38();
  /** @internal Use {@link PhysicsWorld.addBody}. */
  constructor(host, id, object, opts) {
    super();
    this._host = host;
    this._id = id;
    this.object = object;
    this.shape = opts.shape;
    this.isTrigger = !!opts.trigger;
    this._type = this.isTrigger ? "dynamic" : opts.type ?? "static";
    this._mass = opts.mass ?? 1;
    this._friction = opts.friction ?? 0.5;
    this._rollingFriction = opts.rollingFriction ?? 0;
    this._restitution = opts.restitution ?? 0;
    this._linearDamping = opts.linearDamping ?? 0;
    this._angularDamping = opts.angularDamping ?? 0;
    if (opts.linearFactor) this._linearFactor.copy(opts.linearFactor);
    if (opts.angularFactor) this._angularFactor.copy(opts.angularFactor);
    this._gravityScale = opts.gravityScale ?? 1;
    this._group = opts.group ?? (this.isTrigger ? BODYGROUP_TRIGGER : defaultGroup(this._type));
    this._mask = opts.mask ?? (this.isTrigger ? BODYMASK_NOT_STATIC ^ BODYGROUP_TRIGGER : defaultMask(this._type));
    this._enabled = opts.enabled ?? true;
    const lo = opts.linearOffset;
    const ao = opts.angularOffset;
    const hasLo = !!lo && (lo.x !== 0 || lo.y !== 0 || lo.z !== 0);
    const hasAo = !!ao && (ao.x !== 0 || ao.y !== 0 || ao.z !== 0 || ao.w !== 1);
    this._linearOffset = hasLo || hasAo ? new Vector38(lo?.x ?? 0, lo?.y ?? 0, lo?.z ?? 0) : null;
    this._angularOffset = hasLo || hasAo ? new Quaternion3(ao?.x ?? 0, ao?.y ?? 0, ao?.z ?? 0, ao?.w ?? 1) : null;
    this._shapeParts = [];
    this._ammoShape = createShape(ammo(), opts.shape, object, this._shapeParts);
    this._createBody();
  }
  // ── Native access ─────────────────────────────────────────────
  /**
   * The Bullet `btRigidBody`, for what this wrapper does not cover: CCD
   * (`setCcdMotionThreshold`), raw constraints on
   * {@link PhysicsWorld.dynamicsWorld}. PlayCanvas's `rigidbody.body`.
   * `null` once the body is removed.
   */
  get ammoBody() {
    return this._body;
  }
  /** The world this body belongs to. */
  get world() {
    return this._host.world;
  }
  // ── Simulation membership ─────────────────────────────────────
  /** Whether the body is in the simulation. Disabling takes it out without destroying it. */
  get enabled() {
    return this._enabled;
  }
  set enabled(v) {
    if (this._enabled === v) return;
    this._enabled = v;
    if (v) this._enableSimulation();
    else this._disableSimulation();
  }
  /**
   * Body type. Changing it rebuilds the body and resets {@link group} and
   * {@link mask} to the new type's defaults, as in PlayCanvas.
   */
  get type() {
    return this._type;
  }
  set type(t) {
    if (this._type === t || this.isTrigger) return;
    this._type = t;
    this._group = defaultGroup(t);
    this._mask = defaultMask(t);
    this._host.nativeReplacing(this, () => this._createBody());
  }
  /** Collision group bits. Setting it re-adds the body to the world. */
  get group() {
    return this._group;
  }
  set group(g) {
    if (this._group === g) return;
    this._group = g;
    this._readd();
  }
  /** Groups this body collides with. Setting it re-adds the body to the world. */
  get mask() {
    return this._mask;
  }
  set mask(m) {
    if (this._mask === m) return;
    this._mask = m;
    this._readd();
  }
  // ── Material and mass ─────────────────────────────────────────
  /** Kilograms. Only dynamic bodies use it. */
  get mass() {
    return this._mass;
  }
  set mass(m) {
    if (this._mass === m) return;
    this._mass = m;
    const body = this._body;
    if (!body || this._type !== "dynamic") return;
    const inWorld = this._inWorld;
    if (inWorld) this._disableSimulation();
    const v = this._host.btVec1;
    body.getCollisionShape().calculateLocalInertia(m, v);
    body.setMassProps(m, v);
    body.updateInertiaTensor();
    if (inWorld) this._enableSimulation();
  }
  get friction() {
    return this._friction;
  }
  set friction(v) {
    this._friction = v;
    this._body?.setFriction(v);
  }
  get rollingFriction() {
    return this._rollingFriction;
  }
  set rollingFriction(v) {
    this._rollingFriction = v;
    this._body?.setRollingFriction(v);
  }
  get restitution() {
    return this._restitution;
  }
  set restitution(v) {
    this._restitution = v;
    this._body?.setRestitution(v);
  }
  get linearDamping() {
    return this._linearDamping;
  }
  set linearDamping(v) {
    this._linearDamping = v;
    this._body?.setDamping(v, this._angularDamping);
  }
  get angularDamping() {
    return this._angularDamping;
  }
  set angularDamping(v) {
    this._angularDamping = v;
    this._body?.setDamping(this._linearDamping, v);
  }
  /** Per-axis multiplier on linear motion. Assign a vector; mutating the returned one does nothing. */
  get linearFactor() {
    return this._linearFactor;
  }
  set linearFactor(f) {
    this._linearFactor.copy(f);
    if (this._body && this._type === "dynamic") this._body.setLinearFactor(this._bt(f));
  }
  /** Per-axis multiplier on rotation. Assign a vector; mutating the returned one does nothing. */
  get angularFactor() {
    return this._angularFactor;
  }
  set angularFactor(f) {
    this._angularFactor.copy(f);
    if (this._body && this._type === "dynamic") this._body.setAngularFactor(this._bt(f));
  }
  /** Multiplier on the world's gravity for this body. */
  get gravityScale() {
    return this._gravityScale;
  }
  set gravityScale(s) {
    if (this._gravityScale === s) return;
    this._gravityScale = s;
    if (this._body && this._type === "dynamic") this._applyGravityScale();
  }
  // ── Velocity ──────────────────────────────────────────────────
  /**
   * World-space linear velocity, m/s. Dynamic bodies only. The getter returns
   * one reused vector; clone it to keep it. Setting it wakes the body.
   */
  get linearVelocity() {
    const body = this._body;
    if (body && this._type === "dynamic") readVec(body.getLinearVelocity(), this._linearVelocity);
    return this._linearVelocity;
  }
  set linearVelocity(v) {
    const body = this._body;
    if (!body || this._type !== "dynamic") return;
    body.activate();
    body.setLinearVelocity(this._bt(v));
    this._linearVelocity.copy(v);
  }
  /** World-space angular velocity, rad/s. Same rules as {@link linearVelocity}. */
  get angularVelocity() {
    const body = this._body;
    if (body && this._type === "dynamic") readVec(body.getAngularVelocity(), this._angularVelocity);
    return this._angularVelocity;
  }
  set angularVelocity(v) {
    const body = this._body;
    if (!body || this._type !== "dynamic") return;
    body.activate();
    body.setAngularVelocity(this._bt(v));
    this._angularVelocity.copy(v);
  }
  // ── Forces ────────────────────────────────────────────────────
  /**
   * Apply a world-space force (N) for the next step, at `relativePoint`
   * (world-space offset from the centre of mass; default the centre).
   */
  applyForce(force, relativePoint) {
    const body = this._body;
    if (!body) return;
    body.activate();
    body.applyForce(this._bt(force), this._bt2(relativePoint));
  }
  /** Apply a world-space impulse (N·s) at `relativePoint` (as {@link applyForce}). */
  applyImpulse(impulse, relativePoint) {
    const body = this._body;
    if (!body) return;
    body.activate();
    body.applyImpulse(this._bt(impulse), this._bt2(relativePoint));
  }
  /** Apply a world-space torque (N·m) for the next step. */
  applyTorque(torque) {
    const body = this._body;
    if (!body) return;
    body.activate();
    body.applyTorque(this._bt(torque));
  }
  /** Apply a world-space angular impulse (N·m·s). */
  applyTorqueImpulse(torque) {
    const body = this._body;
    if (!body) return;
    body.activate();
    body.applyTorqueImpulse(this._bt(torque));
  }
  /** Whether Bullet is simulating the body this step (it sleeps once it comes to rest). */
  isActive() {
    return this._body?.isActive() ?? false;
  }
  /** Wake the body. */
  activate() {
    this._body?.activate();
  }
  /**
   * Move the object and the body to a world-space position, and optionally a
   * world-space rotation (a quaternion, or an Euler in radians). Velocities
   * are kept. PlayCanvas's `rigidbody.teleport`.
   */
  teleport(position, rotation) {
    const o = this.object;
    o.updateWorldMatrix(true, false);
    o.matrixWorld.decompose(_pos2, _quat, _scale4);
    _pos2.copy(position);
    if (rotation instanceof Euler2) _quat.setFromEuler(rotation);
    else if (rotation) _quat.copy(rotation);
    setObjectWorldPose(o, _pos2, _quat);
    this._syncObjectToBody();
  }
  // ── Internals ─────────────────────────────────────────────────
  /** @internal Kinematic bodies: the object's pose becomes the motion-state target. */
  _updateKinematic() {
    const body = this._body;
    if (!body) return;
    this._readObjectPose(_pos2, _quat);
    body.getMotionState()?.setWorldTransform(this._btXform(_pos2, _quat));
  }
  /** @internal Triggers follow the object as if teleported every step. */
  _updateTrigger() {
    this._syncObjectToBody();
  }
  /**
   * @internal Dynamic bodies: write the motion state's pose, which Bullet
   * interpolates between fixed steps, into the object. Sleeping bodies are
   * skipped, so an object moved by hand stays put until the body wakes.
   */
  _updateDynamic() {
    const body = this._body;
    if (!body || !body.isActive()) return;
    const ms = body.getMotionState();
    if (!ms) return;
    const t = this._host.btTransform;
    ms.getWorldTransform(t);
    const p = t.getOrigin();
    const q = t.getRotation();
    _pos2.set(p.x(), p.y(), p.z());
    _quat.set(q.x(), q.y(), q.z(), q.w());
    if (this._linearOffset && this._angularOffset) {
      _quat.multiply(_quat2.copy(this._angularOffset).invert());
      _pos2.sub(_vec.copy(this._linearOffset).applyQuaternion(_quat));
    }
    setObjectWorldPose(this.object, _pos2, _quat);
  }
  /** @internal Re-apply gravity to a body with its own gravity scale after the world gravity changed. */
  _onGravityChanged() {
    if (this._body && this._type === "dynamic" && this._gravityScale !== 1) this._applyGravityScale();
  }
  /** @internal Whether contacts must be gathered for this body's listeners. */
  _wantsContacts() {
    return hasListeners(this, "contact") || hasListeners(this, "collisionstart") || hasListeners(this, "collisionend");
  }
  /** @internal Free every native object. Called by {@link PhysicsWorld.removeBody}. */
  _destroy() {
    this._destroyBody();
    const A = ammo();
    if (this._ammoShape) A.destroy(this._ammoShape);
    this._ammoShape = null;
    for (const part of this._shapeParts) A.destroy(part);
    this._shapeParts.length = 0;
  }
  /** The object's world pose, moved to where the shape sits (collision offsets). */
  _readObjectPose(pos, quat) {
    const o = this.object;
    o.updateWorldMatrix(true, false);
    o.matrixWorld.decompose(pos, quat, _scale4);
    if (this._linearOffset && this._angularOffset) {
      pos.add(_vec.copy(this._linearOffset).applyQuaternion(quat));
      quat.multiply(this._angularOffset);
    }
  }
  /** Place the body where the object is: PlayCanvas's `syncEntityToBody`. */
  _syncObjectToBody() {
    const body = this._body;
    if (!body) return;
    this._readObjectPose(_pos2, _quat);
    const t = this._btXform(_pos2, _quat);
    body.setWorldTransform(t);
    const ms = body.getMotionState();
    if (this._type === "kinematic") {
      ms?.setWorldTransform(t);
    } else if (this._type === "dynamic" && !this.isTrigger) {
      body.setCenterOfMassTransform(t);
      ms?.setWorldTransform(t);
    }
    if (this._inWorld) this._host.native.updateSingleAabb?.(body);
    body.activate();
  }
  _createBody() {
    const A = ammo();
    const shape = this._ammoShape;
    if (!shape) return;
    this._destroyBody();
    const mass = this._type === "dynamic" ? this._mass : 0;
    this._readObjectPose(_pos2, _quat);
    const inertia = new A.btVector3(0, 0, 0);
    if (mass !== 0) shape.calculateLocalInertia(mass, inertia);
    const motionState = new A.btDefaultMotionState(this._btXform(_pos2, _quat));
    const info = new A.btRigidBodyConstructionInfo(mass, motionState, shape, inertia);
    const body = new A.btRigidBody(info);
    A.destroy(info);
    A.destroy(inertia);
    body.setUserIndex(this._id);
    if (this._type === "kinematic") {
      body.setCollisionFlags(body.getCollisionFlags() | CF_KINEMATIC_OBJECT);
      body.setActivationState(DISABLE_DEACTIVATION);
    }
    if (this.isTrigger) {
      body.setCollisionFlags(body.getCollisionFlags() | CF_NO_CONTACT_RESPONSE);
      body.setRestitution(0);
      body.setFriction(0);
      body.setDamping(0, 0);
      body.setLinearFactor(this._bt(_zero));
      body.setAngularFactor(this._bt(_zero));
    } else {
      body.setRestitution(this._restitution);
      body.setFriction(this._friction);
      body.setRollingFriction(this._rollingFriction);
      body.setDamping(this._linearDamping, this._angularDamping);
      if (this._type === "dynamic") {
        body.setLinearFactor(this._bt(this._linearFactor));
        body.setAngularFactor(this._bt(this._angularFactor));
      }
    }
    this._body = body;
    if (this._enabled) this._enableSimulation();
  }
  _destroyBody() {
    const body = this._body;
    if (!body) return;
    this._disableSimulation();
    const A = ammo();
    const ms = body.getMotionState();
    if (ms) A.destroy(ms);
    A.destroy(body);
    this._body = null;
  }
  _enableSimulation() {
    const body = this._body;
    if (!body || this._inWorld) return;
    this._host.native.addRigidBody(body, this._group, this._mask);
    body.forceActivationState(this._type === "kinematic" ? DISABLE_DEACTIVATION : ACTIVE_TAG);
    this._inWorld = true;
    if (this._type === "dynamic" && this._gravityScale !== 1 && !this.isTrigger) this._applyGravityScale();
    this._syncObjectToBody();
    this._host.simulationChanged(this, true);
  }
  _disableSimulation() {
    const body = this._body;
    if (!body || !this._inWorld) return;
    this._host.native.removeRigidBody(body);
    body.forceActivationState(DISABLE_SIMULATION);
    this._inWorld = false;
    this._host.simulationChanged(this, false);
  }
  _readd() {
    if (!this._inWorld) return;
    this._disableSimulation();
    this._enableSimulation();
  }
  _applyGravityScale() {
    const body = this._body;
    if (body.getFlags && body.setFlags) {
      const flags = body.getFlags();
      body.setFlags(this._gravityScale === 1 ? flags & ~BT_DISABLE_WORLD_GRAVITY : flags | BT_DISABLE_WORLD_GRAVITY);
    }
    const g = this._host.gravity;
    body.setGravity(this._bt(_vec.copy(g).multiplyScalar(this._gravityScale)));
  }
  _bt(v) {
    const out = this._host.btVec1;
    out.setValue(v.x, v.y, v.z);
    return out;
  }
  _bt2(v) {
    const out = this._host.btVec2;
    if (v) out.setValue(v.x, v.y, v.z);
    else out.setValue(0, 0, 0);
    return out;
  }
  _btXform(pos, quat) {
    const t = this._host.btTransform;
    const v = this._host.btVec1;
    const q = this._host.btQuat;
    v.setValue(pos.x, pos.y, pos.z);
    q.setValue(quat.x, quat.y, quat.z, quat.w);
    t.setIdentity();
    t.setOrigin(v);
    t.setRotation(q);
    return t;
  }
};
function hasListeners(target, type) {
  const table = target._listeners;
  return !!table?.[type]?.length;
}
function readVec(v, out) {
  return out.set(v.x(), v.y(), v.z());
}
function setObjectWorldPose(object, pos, quat) {
  const parent = object.parent;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    _mat2.compose(pos, quat, _one);
    _mat2.premultiply(_mat22.copy(parent.matrixWorld).invert());
    _mat2.decompose(object.position, object.quaternion, _scale4);
  } else {
    object.position.copy(pos);
    object.quaternion.copy(quat);
  }
  object.updateWorldMatrix(false, true);
}
function createShape(A, desc, owner, parts) {
  switch (desc.type) {
    case "box": {
      const he = new A.btVector3(desc.halfExtents.x, desc.halfExtents.y, desc.halfExtents.z);
      const s = new A.btBoxShape(he);
      A.destroy(he);
      return s;
    }
    case "sphere":
      return new A.btSphereShape(desc.radius);
    case "capsule": {
      const h = Math.max(desc.height - 2 * desc.radius, 0);
      if (desc.axis === 0) return new A.btCapsuleShapeX(desc.radius, h);
      if (desc.axis === 2) return new A.btCapsuleShapeZ(desc.radius, h);
      return new A.btCapsuleShape(desc.radius, h);
    }
    case "cylinder": {
      const r = desc.radius;
      const hh = desc.height * 0.5;
      let s;
      if (desc.axis === 0) {
        const he = new A.btVector3(hh, r, r);
        s = new A.btCylinderShapeX(he);
        A.destroy(he);
      } else if (desc.axis === 2) {
        const he = new A.btVector3(r, r, hh);
        s = new A.btCylinderShapeZ(he);
        A.destroy(he);
      } else {
        const he = new A.btVector3(r, hh, r);
        s = new A.btCylinderShape(he);
        A.destroy(he);
      }
      return s;
    }
    case "cone":
      if (desc.axis === 0) return new A.btConeShapeX(desc.radius, desc.height);
      if (desc.axis === 2) return new A.btConeShapeZ(desc.radius, desc.height);
      return new A.btConeShape(desc.radius, desc.height);
    case "mesh":
      return createMeshShape(A, desc.geometry, !!desc.convexHull, owner, parts);
  }
}
function createMeshShape(A, source, convexHull, owner, parts) {
  owner.updateWorldMatrix(true, false);
  owner.matrixWorld.decompose(_pos2, _quat, _scale4);
  const ownerScale = _scale4.clone();
  const pieces = [];
  if (source instanceof BufferGeometry3) {
    pieces.push({ geometry: source, matrix: new Matrix44() });
  } else {
    source.updateWorldMatrix(true, true);
    const inv = new Matrix44().copy(source.matrixWorld).invert();
    source.traverse((o) => {
      const mesh = o;
      if (!mesh.isMesh || !mesh.geometry) return;
      pieces.push({ geometry: mesh.geometry, matrix: new Matrix44().multiplyMatrices(inv, mesh.matrixWorld) });
    });
  }
  const v0 = new A.btVector3();
  const v1 = new A.btVector3();
  const v2 = new A.btVector3();
  const p = new Vector38();
  const setV = (bt, g, i, m) => {
    const pos = g.getAttribute("position");
    p.fromBufferAttribute(pos, i).applyMatrix4(m).multiply(ownerScale);
    bt.setValue(p.x, p.y, p.z);
  };
  let shape;
  if (convexHull) {
    const hull = new A.btConvexHullShape();
    for (const { geometry, matrix } of pieces) {
      const n = geometry.getAttribute("position")?.count ?? 0;
      for (let i = 0; i < n; i++) {
        setV(v0, geometry, i, matrix);
        hull.addPoint(v0, false);
      }
    }
    hull.recalcLocalAabb();
    hull.setMargin(0.01);
    shape = hull;
  } else {
    const tri = new A.btTriangleMesh();
    for (const { geometry, matrix } of pieces) {
      const pos = geometry.getAttribute("position");
      if (!pos) continue;
      const index = geometry.getIndex();
      const count = index ? index.count : pos.count;
      for (let i = 0; i + 2 < count; i += 3) {
        const a = index ? index.getX(i) : i;
        const b = index ? index.getX(i + 1) : i + 1;
        const c = index ? index.getX(i + 2) : i + 2;
        setV(v0, geometry, a, matrix);
        setV(v1, geometry, b, matrix);
        setV(v2, geometry, c, matrix);
        tri.addTriangle(v0, v1, v2, false);
      }
    }
    parts.push(tri);
    shape = new A.btBvhTriangleMeshShape(tri, true);
  }
  A.destroy(v0);
  A.destroy(v1);
  A.destroy(v2);
  return shape;
}
var _pos2 = new Vector38();
var _vec = new Vector38();
var _scale4 = new Vector38();
var _one = new Vector38(1, 1, 1);
var _zero = new Vector38(0, 0, 0);
var _quat = new Quaternion3();
var _quat2 = new Quaternion3();
var _mat2 = new Matrix44();
var _mat22 = new Matrix44();

// src/physics/physics-world.ts
var PhysicsWorld = class _PhysicsWorld {
  /** World gravity, m/s². Mutate it freely; it is applied at the next step. */
  gravity = new Vector39(0, -9.81, 0);
  /** Simulation step, seconds. Frames are cut into steps of this size. Default `1/60`. */
  fixedTimeStep = 1 / 60;
  /** Most fixed steps one frame may take before time is dropped. Default `10`. */
  maxSubSteps = 10;
  /** Multiplier on frame time; `0` pauses the simulation. Default `1`. */
  timeScale = 1;
  /** The Bullet `btDiscreteDynamicsWorld`, for raw constraints. */
  dynamicsWorld;
  _A;
  _collisionConfiguration;
  _dispatcher;
  _broadphase;
  _solver;
  _host;
  _appliedGravity = new Vector39();
  _btVec1;
  _btVec2;
  _btQuat;
  _btTransform;
  _nextId = 1;
  _bodies = /* @__PURE__ */ new Map();
  _byObject = /* @__PURE__ */ new WeakMap();
  _dynamic = /* @__PURE__ */ new Set();
  _kinematic = /* @__PURE__ */ new Set();
  _triggers = /* @__PURE__ */ new Set();
  _attachments = /* @__PURE__ */ new Set();
  /** body → the bodies it is touching (or overlapping, for a trigger) as of the last sub-step. */
  _collisions = /* @__PURE__ */ new Map();
  _frameCollisions = /* @__PURE__ */ new Map();
  _queue = [];
  _worldPointer = 0;
  _tickDispatcher = null;
  _destroyed = false;
  /**
   * Await the game's Ammo loader (when given) and build a world. Throws when
   * `globalThis.Ammo` is still not set.
   */
  static async create(opts) {
    if (typeof opts === "object" && opts.loadAmmo) await opts.loadAmmo();
    return new _PhysicsWorld();
  }
  /** Build a world on the already-loaded `globalThis.Ammo`. {@link Scene.create} does this for you. */
  constructor() {
    const A = ammo();
    this._A = A;
    this._collisionConfiguration = new A.btDefaultCollisionConfiguration();
    this._dispatcher = new A.btCollisionDispatcher(this._collisionConfiguration);
    this._broadphase = new A.btDbvtBroadphase();
    this._solver = new A.btSequentialImpulseConstraintSolver();
    this.dynamicsWorld = new A.btDiscreteDynamicsWorld(
      this._dispatcher,
      this._broadphase,
      this._solver,
      this._collisionConfiguration
    );
    this._btVec1 = new A.btVector3();
    this._btVec2 = new A.btVector3();
    this._btQuat = new A.btQuaternion(0, 0, 0, 1);
    this._btTransform = new A.btTransform();
    this._appliedGravity.copy(this.gravity);
    this._btVec1.setValue(this.gravity.x, this.gravity.y, this.gravity.z);
    this.dynamicsWorld.setGravity(this._btVec1);
    const tick = getTickDispatcher(A);
    if (tick && this.dynamicsWorld.setInternalTickCallback) {
      this._worldPointer = A.getPointer(this.dynamicsWorld);
      tick.worlds.set(this._worldPointer, this);
      this._tickDispatcher = tick;
      this.dynamicsWorld.setInternalTickCallback(tick.pointer);
    }
    const world = this;
    this._host = {
      world,
      gravity: this.gravity,
      native: this.dynamicsWorld,
      btVec1: this._btVec1,
      btVec2: this._btVec2,
      btQuat: this._btQuat,
      btTransform: this._btTransform,
      simulationChanged: (body, inWorld) => world._simulationChanged(body, inWorld),
      nativeReplacing: (body, done) => world._nativeReplacing(body, done)
    };
  }
  // ── Bodies ────────────────────────────────────────────────────
  /**
   * Give `object` a rigid body, placed at the object's current world pose.
   * One body per object; throws if it already has one. Put the object in the
   * scene graph first if it has a parent, so its world pose is known.
   */
  addBody(object, opts) {
    this._assertAlive();
    if (this._byObject.has(object)) {
      throw new Error(`[PhysicsWorld] '${object.name}' already has a rigid body; removeBody it first.`);
    }
    const id = this._nextId++;
    const body = new RigidBody(this._host, id, object, opts);
    this._bodies.set(id, body);
    this._byObject.set(object, body);
    return body;
  }
  /** The body {@link addBody} gave `object`, or `null`. */
  getBody(object) {
    return this._byObject.get(object) ?? null;
  }
  /** Every live body, in creation order. */
  get bodies() {
    return this._bodies.values();
  }
  /**
   * Take a body (or the body on an object) out of the world and free it.
   * Joints made with this module's joint helpers that use it go first. The
   * object itself is left where it is. Idempotent.
   */
  removeBody(target) {
    const body = target instanceof RigidBody ? target : this._byObject.get(target);
    if (!body || this._bodies.get(body._id) !== body) return;
    for (const a of Array.from(this._attachments)) {
      if (a.bodyA === body || a.bodyB === body) a.remove();
    }
    this._forgetCollisions(body);
    body._destroy();
    this._bodies.delete(body._id);
    this._byObject.delete(body.object);
  }
  /** @internal Joints register so they are removed before the bodies they hold. */
  _attach(a) {
    this._attachments.add(a);
  }
  /** @internal */
  _detach(a) {
    this._attachments.delete(a);
  }
  // ── Queries ───────────────────────────────────────────────────
  /** The nearest body the segment `start` → `end` hits, or `null`. */
  raycastFirst(start, end, options = {}) {
    if (options.filterCallback) {
      let closest = null;
      for (const r of this.raycastAll(start, end, options)) {
        if (!closest || r.hitFraction < closest.hitFraction) closest = r;
      }
      return closest;
    }
    const A = this._A;
    const from = new A.btVector3(start.x, start.y, start.z);
    const to = new A.btVector3(end.x, end.y, end.z);
    const cb = new A.ClosestRayResultCallback(from, to);
    applyRayOptions(cb, options);
    this.dynamicsWorld.rayTest(from, to, cb);
    let result = null;
    if (cb.hasHit()) {
      const body = this._bodyFromNative(cb.get_m_collisionObject());
      if (body) {
        const p = cb.get_m_hitPointWorld();
        const n = cb.get_m_hitNormalWorld();
        result = {
          object: body.object,
          body,
          point: new Vector39(p.x(), p.y(), p.z()),
          normal: new Vector39(n.x(), n.y(), n.z()),
          hitFraction: cb.get_m_closestHitFraction()
        };
      }
    }
    A.destroy(cb);
    A.destroy(from);
    A.destroy(to);
    return result;
  }
  /** Every body the segment `start` → `end` hits. Unordered unless `options.sort`. */
  raycastAll(start, end, options = {}) {
    const A = this._A;
    const from = new A.btVector3(start.x, start.y, start.z);
    const to = new A.btVector3(end.x, end.y, end.z);
    const cb = new A.AllHitsRayResultCallback(from, to);
    applyRayOptions(cb, options);
    this.dynamicsWorld.rayTest(from, to, cb);
    const results = [];
    if (cb.hasHit()) {
      const objs = cb.get_m_collisionObjects();
      const points = cb.get_m_hitPointWorld();
      const normals = cb.get_m_hitNormalWorld();
      const fractions = cb.get_m_hitFractions();
      for (let i = 0, n = objs.size(); i < n; i++) {
        const body = this._bodyFromNative(objs.at(i));
        if (!body) continue;
        if (options.filterCallback && !options.filterCallback(body)) continue;
        const p = points.at(i);
        const nn = normals.at(i);
        results.push({
          object: body.object,
          body,
          point: new Vector39(p.x(), p.y(), p.z()),
          normal: new Vector39(nn.x(), nn.y(), nn.z()),
          hitFraction: fractions.at(i)
        });
      }
    }
    A.destroy(cb);
    A.destroy(from);
    A.destroy(to);
    if (options.sort) results.sort((a, b) => a.hitFraction - b.hitFraction);
    return results;
  }
  // ── Stepping ──────────────────────────────────────────────────
  /**
   * Advance the simulation by `dt` seconds, in {@link fixedTimeStep} steps,
   * then move dynamic objects to their (interpolated) bodies and dispatch
   * collision events. {@link Scene} calls this every frame before characters
   * update; call it yourself only on a world you drive by hand.
   */
  step(dt) {
    if (this._destroyed || !(this.timeScale > 0)) return;
    if (!this._appliedGravity.equals(this.gravity)) {
      this._appliedGravity.copy(this.gravity);
      this._btVec1.setValue(this.gravity.x, this.gravity.y, this.gravity.z);
      this.dynamicsWorld.setGravity(this._btVec1);
      for (const b of this._dynamic) b._onGravityChanged();
    }
    for (const b of this._triggers) b._updateTrigger();
    for (const b of this._kinematic) b._updateKinematic();
    this.dynamicsWorld.stepSimulation(dt * this.timeScale, this.maxSubSteps, this.fixedTimeStep);
    for (const b of this._dynamic) b._updateDynamic();
    if (!this._tickDispatcher) this._walkContacts();
    this._flushEvents();
  }
  /** Free every body, joint and the world. {@link Scene.destroy} calls it. */
  destroy() {
    if (this._destroyed) return;
    for (const a of Array.from(this._attachments)) a.remove();
    for (const body of Array.from(this._bodies.values())) this.removeBody(body);
    this._destroyed = true;
    if (this._tickDispatcher) this._tickDispatcher.worlds.delete(this._worldPointer);
    const A = this._A;
    A.destroy(this.dynamicsWorld);
    A.destroy(this._solver);
    A.destroy(this._broadphase);
    A.destroy(this._dispatcher);
    A.destroy(this._collisionConfiguration);
    A.destroy(this._btVec1);
    A.destroy(this._btVec2);
    A.destroy(this._btQuat);
    A.destroy(this._btTransform);
    this._queue.length = 0;
    this._collisions.clear();
  }
  // ── Internals ─────────────────────────────────────────────────
  _assertAlive() {
    if (this._destroyed) throw new Error("[PhysicsWorld] the world has been destroyed.");
  }
  _simulationChanged(body, inWorld) {
    const list = body.isTrigger ? this._triggers : body.type === "dynamic" ? this._dynamic : body.type === "kinematic" ? this._kinematic : null;
    this._dynamic.delete(body);
    this._kinematic.delete(body);
    this._triggers.delete(body);
    if (inWorld) list?.add(body);
  }
  /**
   * `body` frees and re-creates its btRigidBody inside `replace`: the joints
   * that hold it let go first and are re-made against the new one after.
   */
  _nativeReplacing(body, replace) {
    const held = Array.from(this._attachments).filter((a) => a.bodyA === body || a.bodyB === body);
    for (const a of held) a.suspend();
    replace();
    for (const a of held) if (this._attachments.has(a)) a.resume();
  }
  _bodyFromNative(obj) {
    const A = this._A;
    const rb = A.castObject(obj, A.btRigidBody);
    return this._bodies.get(rb.getUserIndex()) ?? null;
  }
  /**
   * Drop a body's own contact bookkeeping. Bodies it was touching keep it in
   * theirs, so the next sub-step ends those collisions and they get their
   * `collisionend` / `triggerleave`, as in PlayCanvas.
   */
  _forgetCollisions(body) {
    this._collisions.delete(body);
  }
  /**
   * Read this sub-step's contact manifolds into events. PlayCanvas's
   * `onContactPair` logic: contact points are gathered only for bodies with
   * listeners, a pair is new if it was not touching last sub-step, and a pair
   * that stopped touching ends. Events are queued, not fired, because this
   * may run inside Bullet's step, where a listener removing a body would
   * free memory the solver is still using.
   * @internal
   */
  _walkContacts() {
    const frame = this._frameCollisions;
    frame.clear();
    const d = this._dispatcher;
    const n = d.getNumManifolds();
    for (let i = 0; i < n; i++) {
      const m = d.getManifoldByIndexInternal(i);
      const count = m.getNumContacts();
      if (count <= 0) continue;
      const b0 = this._bodyFromNative(m.getBody0());
      const b1 = this._bodyFromNative(m.getBody1());
      if (!b0 || !b1) continue;
      if (b0.isTrigger || b1.isTrigger) {
        if (b0.isTrigger && b1.isTrigger) continue;
        const trigger = b0.isTrigger ? b0 : b1;
        const other = trigger === b0 ? b1 : b0;
        if (this._store(trigger, other)) {
          this._enqueue(trigger, "triggerenter", { other: other.object, otherBody: other });
          this._enqueue(other, "triggerenter", { other: trigger.object, otherBody: trigger });
        }
        continue;
      }
      const w0 = b0._wantsContacts();
      const w1 = b1._wantsContacts();
      if (!w0 && !w1) continue;
      const forward = [];
      const reverse = [];
      for (let j = 0; j < count; j++) readContact(m, j, forward, reverse);
      if (w0) {
        const r = { other: b1.object, otherBody: b1, contacts: forward };
        const isNew = this._store(b0, b1);
        this._enqueue(b0, "contact", r);
        if (isNew) this._enqueue(b0, "collisionstart", r);
      }
      if (w1) {
        const r = { other: b0.object, otherBody: b0, contacts: reverse };
        const isNew = this._store(b1, b0);
        this._enqueue(b1, "contact", r);
        if (isNew) this._enqueue(b1, "collisionstart", r);
      }
    }
    for (const [body, others] of this._collisions) {
      const seen = frame.get(body);
      for (const other of others) {
        if (seen?.has(other)) continue;
        others.delete(other);
        if (body.isTrigger) {
          this._enqueue(body, "triggerleave", { other: other.object, otherBody: other });
          this._enqueue(other, "triggerleave", { other: body.object, otherBody: body });
        } else {
          this._enqueue(body, "collisionend", { other: other.object, otherBody: other });
        }
      }
      if (others.size === 0) this._collisions.delete(body);
    }
  }
  /** Record `body` touching `other` this sub-step; true if it was not touching last time. */
  _store(body, other) {
    let set = this._frameCollisions.get(body);
    if (!set) this._frameCollisions.set(body, set = /* @__PURE__ */ new Set());
    set.add(other);
    let prev = this._collisions.get(body);
    if (!prev) this._collisions.set(body, prev = /* @__PURE__ */ new Set());
    if (prev.has(other)) return false;
    prev.add(other);
    return true;
  }
  _enqueue(target, type, payload) {
    this._queue.push({ target, event: { type, ...payload } });
  }
  _flushEvents() {
    const q = this._queue;
    if (q.length === 0) return;
    const events = q.splice(0, q.length);
    for (const { target, event } of events) {
      if (!target.ammoBody) continue;
      const ending = event.type === "collisionend" || event.type === "triggerleave";
      if (!ending && !event.otherBody.ammoBody) continue;
      target.dispatchEvent(event);
    }
  }
};
function applyRayOptions(cb, options) {
  if (typeof options.filterCollisionGroup === "number") cb.set_m_collisionFilterGroup(options.filterCollisionGroup);
  if (typeof options.filterCollisionMask === "number") cb.set_m_collisionFilterMask(options.filterCollisionMask);
}
function readContact(m, j, forward, reverse) {
  const cp = m.getContactPoint(j);
  const la = cp.get_m_localPointA();
  const lb = cp.get_m_localPointB();
  const pa = cp.getPositionWorldOnA();
  const pb = cp.getPositionWorldOnB();
  const nb = cp.get_m_normalWorldOnB();
  const impulse = cp.getAppliedImpulse();
  const localA = new Vector39(la.x(), la.y(), la.z());
  const localB = new Vector39(lb.x(), lb.y(), lb.z());
  const pointA = new Vector39(pa.x(), pa.y(), pa.z());
  const pointB = new Vector39(pb.x(), pb.y(), pb.z());
  const normal = new Vector39(nb.x(), nb.y(), nb.z());
  forward.push({ localPoint: localA, localPointOther: localB, point: pointA, pointOther: pointB, normal, impulse });
  reverse.push({
    localPoint: localB.clone(),
    localPointOther: localA.clone(),
    point: pointB.clone(),
    pointOther: pointA.clone(),
    normal: normal.clone().negate(),
    impulse
  });
}
var tickDispatchers = /* @__PURE__ */ new WeakMap();
function getTickDispatcher(A) {
  if (tickDispatchers.has(A)) return tickDispatchers.get(A);
  let dispatcher = null;
  if (A.addFunction) {
    try {
      const worlds = /* @__PURE__ */ new Map();
      const pointer = A.addFunction((worldPointer) => worlds.get(worldPointer)?._walkContacts(), "vif");
      dispatcher = { pointer, worlds };
    } catch {
      dispatcher = null;
    }
  }
  tickDispatchers.set(A, dispatcher);
  return dispatcher;
}

// src/scene.ts
var MAX_DELTA_TIME = 0.1;
var webgpuRendererFactory = null;
function registerWebGPURendererFactory(factory) {
  webgpuRendererFactory = factory;
}
var Scene = class _Scene extends SplatEngine {
  /** The canvas the renderer draws into. */
  canvas;
  /**
   * The three.js renderer: a `THREE.WebGLRenderer`, or a `WebGPURenderer`
   * when {@link backendName} is `'webgpu'`.
   */
  renderer;
  /** Which backend {@link renderer} runs on. */
  backendName;
  /** The three.js scene everything is drawn from. {@link contentRoot} is in it. */
  threeScene;
  /** Ambient light for meshes added to {@link threeScene}. Splats are not lit by it. */
  ambientLight;
  /** The post-processing chain. Empty until an effect is added. */
  postfx;
  /** Rigid-body physics, when the scene was created with {@link CreateSceneOptions.physics}. */
  physics;
  /** True when the scene was created with a see-through background (`bgColor.a < 1`). */
  transparent;
  /** Frames per second cap; `0` for none. Read every frame. */
  maxFps;
  /**
   * Speed of time for the loop {@link start} runs: each frame's step is
   * multiplied by it before physics, the characters and every listener see
   * it. `0` freezes the game while it keeps drawing; `0.5` is half speed.
   * PlayCanvas's `app.timeScale`. Default `1`. A {@link tick} called by hand
   * takes its `dt` as given.
   */
  timeScale = 1;
  /**
   * Longest step, in seconds, the loop {@link start} runs takes in one frame,
   * before {@link timeScale}, so a frame after a stall does not fling bodies.
   * PlayCanvas's `app.maxDeltaTime`. Default `0.1`.
   */
  maxDeltaTime = MAX_DELTA_TIME;
  /**
   * When `'update'` listeners run relative to the characters:
   * - `'characters-first'` (the default): every character advances, then
   *   every listener runs. A listener reads this frame's poses.
   * - `'registration'`: characters and listeners run in the order they were
   *   added, as in the PlayCanvas build, where each character is an
   *   `app.on('update')` handler of its own. A listener added before a
   *   character runs before it, so a pose it sets is used this frame.
   *
   * A character added back with `enableAutoUpdate` / `setActive(true)` moves
   * to the end, as in the PlayCanvas build. Set at {@link Scene.create}.
   */
  updateOrder;
  _listeners = {
    update: /* @__PURE__ */ new Set(),
    postUpdate: /* @__PURE__ */ new Set(),
    preRender: /* @__PURE__ */ new Set(),
    postRender: /* @__PURE__ */ new Set()
  };
  /** Listener → the wrapper {@link once} registered for it, per event. */
  _onceWrappers = {
    update: /* @__PURE__ */ new Map(),
    postUpdate: /* @__PURE__ */ new Map(),
    preRender: /* @__PURE__ */ new Map(),
    postRender: /* @__PURE__ */ new Map()
  };
  _running = false;
  _suspended = false;
  /**
   * Refresh the scene's world matrices once per {@link render}, not once per
   * pass. three.js walks the whole scene to do that at the start of every
   * `renderer.render` - the relight's proxy passes, a game's own passes, then
   * the frame - and between those nothing has moved. With this on, the first
   * walk of a frame stands for the rest: `threeScene.matrixWorldAutoUpdate` is
   * off from that walk to the end of the frame, which also reaches a stand-in
   * scene that copies the flag, and an explicit
   * `threeScene.updateMatrixWorld()` in that span does nothing.
   *
   * The condition: a `preRender` listener that moves an object after the
   * first pass of the frame has drawn (after a relight's own listener, say)
   * calls {@link invalidateMatrices}, or updates that object's matrices
   * itself; otherwise the move shows a frame late. {@link auditMatrices}
   * finds such a listener. Off by default
   * ({@link CreateSceneOptions.matricesOncePerFrame}).
   */
  matricesOncePerFrame;
  /**
   * Debug. With {@link matricesOncePerFrame}, redo each skipped walk and
   * count, in {@link matrixStats}`.stale`, the objects it would have moved -
   * what the skip left a frame behind. Costs more than the walks it checks.
   */
  auditMatrices = false;
  /** Since the scene was made: scene walks done, walks skipped, and under {@link auditMatrices} the skips checked (`audited`: 0 means nothing was checked) and the objects they left stale, by name. */
  matrixStats = { walks: 0, skipped: 0, audited: 0, stale: 0, staleNames: {} };
  _frameMatrices = "off";
  _walk = () => {
  };
  _autoUpdateWas = true;
  /** With {@link matricesOncePerFrame}: something moved after this frame's walk, so the next pass walks again. */
  invalidateMatrices() {
    if (this._frameMatrices === "fresh") {
      this._frameMatrices = "stale";
      this.threeScene.matrixWorldAutoUpdate = this._autoUpdateWas;
    }
  }
  /**
   * Bring the world matrices up to date if this frame has not yet. The
   * engine's own passes call it before they draw. @internal
   */
  refreshMatrices() {
    if (this._frameMatrices === "stale") this.threeScene.updateMatrixWorld();
    else if (this._frameMatrices === "fresh") this._auditSkippedWalk();
  }
  _auditSkippedWalk() {
    if (!this.auditMatrices) return;
    const stats = this.matrixStats;
    stats.audited++;
    const before = [];
    const objects = [];
    this.threeScene.traverse((o) => {
      objects.push(o);
      before.push(o.matrixWorld.elements.slice());
    });
    this._walk();
    for (let i = 0; i < objects.length; i++) {
      const e = objects[i].matrixWorld.elements, b = before[i];
      let same = true;
      for (let k = 0; k < 16; k++) if (e[k] !== b[k]) {
        same = false;
        break;
      }
      if (same) continue;
      stats.stale++;
      const name = `${objects[i].type}:${objects[i].name || objects[i].parent?.name || "?"}`;
      stats.staleNames[name] = (stats.staleNames[name] || 0) + 1;
    }
  }
  _lastTime = -1;
  _lastFrameTime = -1;
  _maxPixelRatio;
  _explicitSize = null;
  _resizeObserver;
  _clearDisplay;
  _clearLinear;
  _clearAlpha;
  /** @internal Use {@link Scene.create}. */
  constructor(canvas, renderer, backendName, physics, opts) {
    const threeScene = new ThreeScene();
    const fov = opts.fov ?? 60;
    const camera = new PerspectiveCamera(fov, 1, opts.near ?? 0.1, opts.far ?? 100);
    camera.name = "camera";
    super({ scene: threeScene, camera, legacyRootRotation: opts.legacyRootRotation ?? false });
    this.canvas = canvas;
    this.renderer = renderer;
    this.backendName = backendName;
    this.threeScene = threeScene;
    this.matricesOncePerFrame = opts.matricesOncePerFrame ?? false;
    {
      const walk = threeScene.updateMatrixWorld.bind(threeScene);
      this._walk = walk;
      threeScene.updateMatrixWorld = (force) => {
        if (this._frameMatrices === "fresh") {
          this.matrixStats.skipped++;
          this._auditSkippedWalk();
          return;
        }
        this.matrixStats.walks++;
        walk(force);
        if (this._frameMatrices === "stale") {
          this._frameMatrices = "fresh";
          this._autoUpdateWas = threeScene.matrixWorldAutoUpdate;
          threeScene.matrixWorldAutoUpdate = false;
        }
      };
    }
    this.physics = physics;
    this.maxFps = opts.maxFps ?? 0;
    this.updateOrder = opts.updateOrder ?? "characters-first";
    this._maxPixelRatio = opts.maxPixelRatio ?? 1;
    const bg = opts.bgColor ?? { r: 0.08, g: 0.08, b: 0.12, a: 1 };
    this.transparent = bg.a < 1;
    this._clearDisplay = new Color3().setRGB(bg.r, bg.g, bg.b, SRGBColorSpace2);
    this._clearLinear = new Color3(bg.r, bg.g, bg.b);
    this._clearAlpha = bg.a;
    renderer.setClearColor(this._clearDisplay, bg.a);
    renderer.toneMappingExposure = opts.exposure ?? 1;
    const amb = opts.ambientLight ?? 0.55;
    this.ambientLight = new AmbientLight(16777215, amb);
    this.ambientLight.name = "ambientLight";
    threeScene.add(this.ambientLight);
    const p = opts.cameraPosition ?? { x: 0, y: 1, z: 5 };
    const t = opts.cameraTarget ?? { x: 0, y: 0.5, z: 0 };
    camera.position.set(p.x, p.y, p.z);
    camera.lookAt(new Vector310(t.x, t.y, t.z));
    threeScene.add(camera);
    if (opts.subPixelCull) this.subPixelCull = opts.subPixelCull === true ? 2 : opts.subPixelCull;
    this.postfx = new PostFX(this);
    this._resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => this._fitToCanvas()) : null;
    this._resizeObserver?.observe(canvas);
    this._fitToCanvas();
  }
  /**
   * Create a renderer on `canvas` and return a ready scene. Call
   * {@link start} to begin rendering.
   */
  static async create(canvas, opts = {}) {
    const physics = opts.physics ? await PhysicsWorld.create(opts.physics) : null;
    try {
      return await _Scene._createWithPhysics(canvas, opts, physics);
    } catch (e) {
      physics?.destroy();
      throw e;
    }
  }
  static async _createWithPhysics(canvas, opts, physics) {
    let renderer = null;
    let backendName = "webgl";
    if (opts.backend === "webgpu") {
      if (!webgpuRendererFactory) {
        console.warn(
          "[splat-engine-three] Scene.create: backend 'webgpu' needs the '@viggle/splat-engine-three/webgpu' entry point; using WebGL."
        );
      } else {
        renderer = await webgpuRendererFactory(canvas, opts);
        if (renderer) backendName = "webgpu";
      }
    }
    if (!renderer) {
      renderer = new WebGLRenderer({
        canvas,
        antialias: opts.antialias ?? false,
        alpha: (opts.bgColor?.a ?? 1) < 1 || !!opts.preserveDrawingBuffer,
        preserveDrawingBuffer: opts.preserveDrawingBuffer ?? false,
        powerPreference: opts.powerPreference ?? "high-performance"
      });
    }
    return new _Scene(canvas, renderer, backendName, physics, opts);
  }
  /** Cap on the drawing buffer's device pixel ratio. */
  get maxPixelRatio() {
    return this._maxPixelRatio;
  }
  set maxPixelRatio(ratio) {
    this._maxPixelRatio = ratio;
    this._explicitSize = null;
    this._fitToCanvas();
  }
  /** Drawing-buffer width in pixels. */
  get width() {
    return this.canvas.width;
  }
  /** Drawing-buffer height in pixels. */
  get height() {
    return this.canvas.height;
  }
  /**
   * Set the drawing buffer to exactly `width` x `height` pixels, whatever the
   * canvas's CSS size and the pixel ratio. Holds until {@link maxPixelRatio}
   * is set again.
   */
  setResolution(width2, height) {
    this._explicitSize = { width: Math.max(1, Math.round(width2)), height: Math.max(1, Math.round(height)) };
    this._applySize(this._explicitSize.width, this._explicitSize.height);
  }
  _fitToCanvas() {
    if (this.destroyed) return;
    if (this._explicitSize) {
      this._applySize(this._explicitSize.width, this._explicitSize.height);
      return;
    }
    const dpr = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, this._maxPixelRatio);
    const w = Math.max(1, Math.round((this.canvas.clientWidth || this.canvas.width) * dpr));
    const h = Math.max(1, Math.round((this.canvas.clientHeight || this.canvas.height) * dpr));
    this._applySize(w, h);
  }
  _applySize(width2, height) {
    const r = this.renderer;
    if (this.canvas.width !== width2 || this.canvas.height !== height || r.getPixelRatio() !== 1) {
      r.setPixelRatio(1);
      r.setSize(width2, height, false);
    }
    this.camera.aspect = width2 / height;
    this.camera.updateProjectionMatrix();
    this.postfx.resize(width2, height);
  }
  /**
   * Run `fn` every frame. `'update'` runs after physics, and after or among
   * the characters as {@link updateOrder} says; `'postUpdate'` after every
   * `'update'` listener and character; `'preRender'` / `'postRender'` around
   * the draw. `dt` is in seconds.
   * @returns A function that removes the listener.
   */
  on(event, fn) {
    if (event === "update" && this.updateOrder === "registration") {
      this.addUpdater(fn);
    } else {
      this._listeners[event].add(fn);
    }
    return () => this.off(event, fn);
  }
  /**
   * Run `fn` on the next frame only. {@link off} with the same `fn` cancels
   * it, as for {@link on}.
   * @returns A function that removes the listener.
   */
  once(event, fn) {
    const wrappers = this._onceWrappers[event];
    const previous = wrappers.get(fn);
    if (previous) this._remove(event, previous);
    const cancel = () => {
      if (wrappers.get(fn) === wrapper) wrappers.delete(fn);
      this._remove(event, wrapper);
    };
    const wrapper = (dt) => {
      cancel();
      fn(dt);
    };
    wrappers.set(fn, wrapper);
    this.on(event, wrapper);
    return cancel;
  }
  /** Remove a listener added with {@link on} or {@link once}. */
  off(event, fn) {
    const wrapper = this._onceWrappers[event].get(fn);
    if (wrapper) {
      this._onceWrappers[event].delete(fn);
      this._remove(event, wrapper);
    }
    this._remove(event, fn);
  }
  _remove(event, fn) {
    this._listeners[event].delete(fn);
    if (event === "update") this.removeUpdater(fn);
  }
  /** Start the render loop. */
  start() {
    if (this._running || this.destroyed) return;
    this._running = true;
    this._lastTime = -1;
    this.renderer.setAnimationLoop((time) => this._loop(time));
  }
  /** Stop the render loop. {@link start} resumes it. */
  stop() {
    if (!this._running) return;
    this._running = false;
    this.renderer.setAnimationLoop(null);
  }
  /** Pause rendering while updates keep ticking; resuming draws again. */
  setSuspended(suspended) {
    this._suspended = suspended;
  }
  _loop(time) {
    if (this.destroyed) return;
    if (this.maxFps > 0 && this._lastFrameTime >= 0) {
      if (time - this._lastFrameTime < 1e3 / this.maxFps - 2) return;
    }
    this._lastFrameTime = time;
    const dt = this._lastTime < 0 ? 0 : Math.min(this.maxDeltaTime, Math.max(0, (time - this._lastTime) / 1e3));
    this._lastTime = time;
    this.tick(dt * this.timeScale);
  }
  /**
   * Advance and draw one frame by hand: physics, characters and the
   * `'update'` listeners (in {@link updateOrder}), then the render. The loop
   * {@link start} runs calls this with its step clamped to
   * {@link maxDeltaTime} and scaled by {@link timeScale}.
   */
  tick(dt) {
    if (this.destroyed) return;
    this.physics?.step(dt);
    this.update(dt, this.camera);
    for (const fn of this._listeners.update) fn(dt);
    for (const fn of this._listeners.postUpdate) fn(dt);
    if (this._suspended) return;
    this.render(dt);
  }
  /** Draw one frame with the current state, through the post-processing chain. */
  render(dt = 0) {
    if (this.destroyed) return;
    this._frameMatrices = this.matricesOncePerFrame ? "stale" : "off";
    try {
      for (const fn of this._listeners.preRender) fn(dt);
      this.postfx.render();
      for (const fn of this._listeners.postRender) fn(dt);
    } finally {
      if (this._frameMatrices === "fresh") this.threeScene.matrixWorldAutoUpdate = this._autoUpdateWas;
      this._frameMatrices = "off";
    }
  }
  /**
   * Switch the renderer's clear colour between the background as display
   * colour (drawing to the canvas) and as a linear value (drawing into a
   * {@link CameraFrame}'s target). @internal
   */
  useLinearClearColor(linear) {
    this.renderer.setClearColor(linear ? this._clearLinear : this._clearDisplay, this._clearAlpha);
  }
  /** The camera's built-in tone mapping, bloom, grading and vignette, created on first call. */
  getOrCreateCameraFrame() {
    return this.postfx.getOrCreateCameraFrame();
  }
  /** The {@link CameraFrame}, or `null` before {@link getOrCreateCameraFrame}. */
  get cameraFrame() {
    return this.postfx.cameraFrame;
  }
  /** Drop the {@link CameraFrame} and its effects. */
  destroyCameraFrame() {
    this.postfx.destroyCameraFrame();
  }
  /**
   * Stop the loop, release the renderer and its context, and stop observing
   * the canvas. Characters and environments are not destroyed for you.
   */
  destroy() {
    if (this.destroyed) return;
    this.stop();
    this._resizeObserver?.disconnect();
    this.skeletalAnimationLibrary.clear();
    for (const set of Object.values(this._listeners)) set.clear();
    for (const map of Object.values(this._onceWrappers)) map.clear();
    try {
      this.postfx.destroyAll();
    } catch {
    }
    try {
      this.physics?.destroy();
    } catch {
    }
    this.dispose();
    const r = this.renderer;
    try {
      r.dispose();
    } catch {
    }
    try {
      r.forceContextLoss?.();
    } catch {
    }
  }
};
var SceneDestroyedError = EngineDisposedError;

// src/effects/postfx/base-capturing-pass.ts
var BaseCapturingPass = class {
  capturesScene = true;
  /** The options given at construction. */
  options;
  /** Set from {@link configureFrame} on; kept across uninstall and install. */
  _scene = null;
  _program = null;
  _scope;
  constructor(options) {
    this.options = options;
    const setters = /* @__PURE__ */ new Map();
    this._scope = {
      resolve: (name) => {
        let setter = setters.get(name);
        if (!setter) {
          setter = { setValue: (value) => this._program?.set(name, value) };
          setters.set(name, setter);
        }
        return setter;
      }
    };
  }
  /**
   * Set the shader's own uniforms; `uSourceTex` is already bound. `target` is
   * the output's size in pixels (the canvas's, for the last pass), the way
   * PlayCanvas passes read `device.width` / `device.height`.
   */
  bindUniforms(_scope, _target, _ctx) {
  }
  /** Size to compose the scene at when this pass is first in the chain. Default: the canvas size. */
  getSceneCaptureSize(width2, height) {
    return { width: width2, height };
  }
  configureFrame(scene, config) {
    this._scene = scene;
    if (this.options.needsSceneDepth) config.sceneDepthMap = true;
    else config.requireFrame = true;
  }
  install(scene, _ctx) {
    this._scene = scene;
  }
  uninstall(_scene) {
    this._program?.dispose();
    this._program = null;
  }
  render(ctx) {
    this._program ??= postFXBackendFor(ctx.renderer).createProgram(ctx.renderer, {
      name: this.options.shaderName,
      glsl: this.options.fragmentGLSL,
      wgsl: this.options.fragmentWGSL
    });
    this._program.set("uSourceTex", ctx.inputTarget.texture);
    this.bindUniforms(this._scope, { width: ctx.width, height: ctx.height }, ctx);
    this._program.draw(ctx.outputTarget);
  }
};

// src/effects/postfx/mask.ts
import { Color as Color4 } from "three";
var PIXELART_MASK_LAYER = 31;
var OUTLINE_MASK_LAYER = 30;
function maskRoots(target) {
  const splats = target.splats;
  if (Array.isArray(splats)) return splats.flatMap((s) => s?.object3D ? [s.object3D] : []);
  return [target];
}
var _clearColor = new Color4();
var _tagged = [];
var _hidden = [];
var _colorMuted = [];
function renderMask(scene, camera, roots, layer, target, occlude = false) {
  const tag = (o) => {
    if (o.layers.isEnabled(layer)) return;
    o.layers.enable(layer);
    _tagged.push(o);
  };
  for (const { root, recursive } of roots) {
    if (recursive) root.traverse(tag);
    else tag(root);
  }
  const r = scene.renderer;
  const three = scene.threeScene;
  const cameraMask = camera.layers.mask;
  const background = three.background;
  r.getClearColor(_clearColor);
  const clearAlpha = r.getClearAlpha();
  const autoClear = r.autoClear;
  three.background = null;
  r.setClearColor(0, 0);
  r.autoClear = true;
  r.setRenderTarget(target);
  if (occlude) {
    renderDepthOnly(scene, camera, layer);
    r.autoClear = false;
  }
  camera.layers.set(layer);
  r.render(three, camera);
  r.autoClear = autoClear;
  r.setClearColor(_clearColor, clearAlpha);
  three.background = background;
  camera.layers.mask = cameraMask;
  for (const o of _tagged) o.layers.disable(layer);
  _tagged.length = 0;
}
function renderDepthOnly(scene, camera, maskLayer) {
  const three = scene.threeScene;
  three.traverseVisible((o) => {
    const material = o.material;
    if (!material) return;
    const materials = Array.isArray(material) ? material : [material];
    const writesDepth = materials.some((m) => m.depthWrite);
    if (o.layers.isEnabled(maskLayer) || !writesDepth && o.children.length === 0) {
      o.visible = false;
      _hidden.push(o);
      return;
    }
    for (const m of materials) {
      if (!m.colorWrite) continue;
      m.colorWrite = false;
      _colorMuted.push(m);
    }
  });
  scene.renderer.render(three, camera);
  for (const o of _hidden) o.visible = true;
  for (const m of _colorMuted) m.colorWrite = true;
  _hidden.length = 0;
  _colorMuted.length = 0;
}

// src/effects/pixelart/pixelart-shaders.ts
var upscaleFragmentGLSL = (
  /* glsl */
  `
precision highp float;
uniform highp sampler2D uSourceTex;
uniform highp sampler2D uMaskTex;
uniform vec2 uScale;
uniform float uEnvSnap;
uniform float uQuantLevels;
uniform float uDitherStrength;    // 0 disables. 1 = \xB10.5 step amplitude (paired with uQuantLevels).
uniform vec4 uOutlineColor;
uniform float uOutlineThicknessPx;
uniform float uOutlineMode;       // 0 outer, 1 inner, 2 both
uniform float uOutlineSmoothness; // 0 = hard step. Larger = wider smoothstep window on ring alpha.
uniform vec3 uGradeLift;          // Added to final colour. Default (0,0,0).
uniform vec3 uGradeGain;          // Multiplied with final colour. Default (1,1,1).
uniform float uEnvDarken;         // 0 = no-op, 1 = env pixels fully black. Char pixels untouched.

void main() {
    ivec2 srcFine = ivec2(gl_FragCoord.xy * uScale);
    float maskAlpha = texelFetch(uMaskTex, srcFine, 0).a;
    bool isChar = maskAlpha > 0.5;

    // Perceptual pixel index - equals srcFine for char, srcFine/snap for
    // env. Used both as the source-sample coord (\xD7snap) and as the Bayer
    // index for dither, so dither cells match the apparent pixel size
    // of whichever region we're in.
    int snap = 1;
    if (!isChar && uEnvSnap > 1.0) snap = int(uEnvSnap + 0.5);
    ivec2 perceptCoord = srcFine / snap;
    ivec2 src = perceptCoord * snap;

    // Scene color first - outline blends on top of it (smoothstep needs
    // both colors to mix). Tiny perf cost vs the old hard-early-return
    // path but the unified path keeps the smooth path clean.
    vec3 c = texelFetch(uSourceTex, src, 0).rgb;
    if (uQuantLevels > 0.5) {
        float lv = uQuantLevels - 1.0;
        if (uDitherStrength > 0.0) {
            // Bayer 4\xD74 - classic ordered dither. Threshold in [-0.5, +0.5)
            // is added to the colour before snapping to the quant grid, so
            // neighbouring perceptual pixels land on different rungs.
            const float bayer[16] = float[16](
                 0.0,  8.0,  2.0, 10.0,
                12.0,  4.0, 14.0,  6.0,
                 3.0, 11.0,  1.0,  9.0,
                15.0,  7.0, 13.0,  5.0
            );
            int bx = perceptCoord.x & 3;
            int by = perceptCoord.y & 3;
            float threshold = (bayer[by * 4 + bx] / 16.0) - 0.5;
            c += vec3(threshold / lv * uDitherStrength);
            c = clamp(c, 0.0, 1.0);
        }
        c = floor(c * lv + 0.5) / lv;
    }

    // Outline. Ring max \u2192 "ring touches char", ring min \u2192 "ring touches
    // env". For OUTER on env pixels: amt rises as ringMax approaches 1.
    // For INNER on char pixels: amt rises as (1-ringMin) approaches 1
    // (i.e. ring leaks out of silhouette). smoothstep window width is
    // uOutlineSmoothness - when 0 it collapses to a hard step.
    if (uOutlineThicknessPx > 0.5) {
        bool wantOuter = (uOutlineMode < 0.5 || uOutlineMode > 1.5) && !isChar;
        bool wantInner = (uOutlineMode > 0.5) && isChar;
        if (wantOuter || wantInner) {
            ivec2 off = ivec2(uOutlineThicknessPx * uScale + 0.5);
            off = ivec2(max(off.x, 1), max(off.y, 1));
            float ringMax = 0.0;
            float ringMin = 1.0;
            float s;
            s = texelFetch(uMaskTex, srcFine + ivec2( off.x,    0), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2(-off.x,    0), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2(    0,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2(    0, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2( off.x,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2(-off.x,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2( off.x, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = texelFetch(uMaskTex, srcFine + ivec2(-off.x, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            float t = max(uOutlineSmoothness, 0.001);
            float amt = 0.0;
            if (wantOuter) amt = max(amt, smoothstep(0.5 - t, 0.5 + t, ringMax));
            if (wantInner) amt = max(amt, smoothstep(0.5 - t, 0.5 + t, 1.0 - ringMin));
            c = mix(c, uOutlineColor.rgb, amt * uOutlineColor.a);
        }
    }

    // Env-only darken - multiplies env pixels by (1 - uEnvDarken). Used
    // by the death cutscene to fade the map (and untagged enemies) to
    // black while the player (still char-tagged) stays at full intensity.
    // Applied AFTER outline so outline colour fades with env, BEFORE
    // colour grade so the warm ambient still tints the dying frame.
    if (!isChar && uEnvDarken > 0.0) c *= (1.0 - uEnvDarken);

    // Colour grade - gain \u25E6 c + lift, clamped. Applied last so it acts
    // as a whole-frame LUT on top of scene + outline. Identity by default
    // (gain=(1,1,1), lift=(0,0,0)).
    c = clamp(c * uGradeGain + uGradeLift, 0.0, 1.0);

    gl_FragColor = vec4(c, 1.0);
}
`
);
var upscaleFragmentWGSL = (
  /* wgsl */
  `
var uSourceTex: texture_2d<f32>;
var uMaskTex: texture_2d<f32>;
uniform uScale: vec2f;
uniform uEnvSnap: f32;
uniform uQuantLevels: f32;
uniform uDitherStrength: f32;
uniform uOutlineColor: vec4f;
uniform uOutlineThicknessPx: f32;
uniform uOutlineMode: f32;
uniform uOutlineSmoothness: f32;
uniform uGradeLift: vec3f;
uniform uGradeGain: vec3f;
uniform uEnvDarken: f32;

@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    let srcFine = vec2i(input.position.xy * uniform.uScale);
    let maskAlpha = textureLoad(uMaskTex, srcFine, 0).a;
    let isChar = maskAlpha > 0.5;

    // Perceptual pixel index - see GLSL twin for details.
    var snap: i32 = 1;
    if (!isChar && uniform.uEnvSnap > 1.0) { snap = i32(uniform.uEnvSnap + 0.5); }
    let perceptCoord = srcFine / snap;
    let src = perceptCoord * snap;

    // Scene first - outline blends on top so smooth and hard share the path.
    var c = textureLoad(uSourceTex, src, 0).rgb;
    if (uniform.uQuantLevels > 0.5) {
        let lv = uniform.uQuantLevels - 1.0;
        if (uniform.uDitherStrength > 0.0) {
            var bayer = array<f32, 16>(
                 0.0,  8.0,  2.0, 10.0,
                12.0,  4.0, 14.0,  6.0,
                 3.0, 11.0,  1.0,  9.0,
                15.0,  7.0, 13.0,  5.0
            );
            let bx = perceptCoord.x & 3;
            let by = perceptCoord.y & 3;
            let threshold = (bayer[by * 4 + bx] / 16.0) - 0.5;
            c = c + vec3f(threshold / lv * uniform.uDitherStrength);
            c = clamp(c, vec3f(0.0), vec3f(1.0));
        }
        c = floor(c * lv + 0.5) / lv;
    }

    if (uniform.uOutlineThicknessPx > 0.5) {
        let wantOuter = (uniform.uOutlineMode < 0.5 || uniform.uOutlineMode > 1.5) && !isChar;
        let wantInner = (uniform.uOutlineMode > 0.5) && isChar;
        if (wantOuter || wantInner) {
            var off = vec2i(uniform.uOutlineThicknessPx * uniform.uScale + 0.5);
            off = vec2i(max(off.x, 1), max(off.y, 1));
            var ringMax: f32 = 0.0;
            var ringMin: f32 = 1.0;
            var s: f32;
            s = textureLoad(uMaskTex, srcFine + vec2i( off.x,    0), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i(-off.x,    0), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i(    0,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i(    0, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i( off.x,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i(-off.x,  off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i( off.x, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            s = textureLoad(uMaskTex, srcFine + vec2i(-off.x, -off.y), 0).a; ringMax = max(ringMax, s); ringMin = min(ringMin, s);
            let t = max(uniform.uOutlineSmoothness, 0.001);
            var amt: f32 = 0.0;
            if (wantOuter) { amt = max(amt, smoothstep(0.5 - t, 0.5 + t, ringMax)); }
            if (wantInner) { amt = max(amt, smoothstep(0.5 - t, 0.5 + t, 1.0 - ringMin)); }
            c = mix(c, uniform.uOutlineColor.rgb, amt * uniform.uOutlineColor.a);
        }
    }

    // Env-only darken - see GLSL twin.
    if (!isChar && uniform.uEnvDarken > 0.0) { c = c * (1.0 - uniform.uEnvDarken); }

    // Colour grade - see GLSL twin. Identity by default.
    c = clamp(c * uniform.uGradeGain + uniform.uGradeLift, vec3f(0.0), vec3f(1.0));

    output.color = vec4f(c, 1.0);
    return output;
}
`
);

// src/effects/pixelart/pixelart-effect.ts
var OUTLINE_MODES = ["outer", "inner", "both"];
var PixelartEffect = class _PixelartEffect {
  capturesScene = true;
  _scale;
  _envSnap;
  _quantLevels;
  _ditherStrength;
  _outlineColor;
  _outlineThickness;
  _outlineMode;
  _outlineSmoothness;
  _gradeLift;
  _gradeGain;
  _envDarken = 0;
  _requireFrame;
  _scene = null;
  _program = null;
  _mask = null;
  /** Tagged targets and whether each covers its subtree. */
  _tags = /* @__PURE__ */ new Map();
  _destroyed = false;
  /** Shorthand for `scene.postfx.add(new PixelartEffect(opts))`. */
  static create(scene, opts = {}) {
    return scene.postfx.add(new _PixelartEffect(opts));
  }
  /** A detached effect; add it with `scene.postfx.add`. */
  constructor(opts = {}) {
    this._scale = Math.max(1, Math.floor(opts.scale ?? 4));
    const envScale = Math.max(this._scale, Math.floor(opts.environmentScale ?? this._scale));
    this._envSnap = Math.max(1, Math.round(envScale / this._scale));
    this._quantLevels = opts.quantize ? Math.max(2, Math.floor(opts.quantize.levels)) : 0;
    this._ditherStrength = opts.dither ? Math.max(0, opts.dither.strength) : 0;
    this._outlineColor = opts.outline?.color ?? { r: 0, g: 0, b: 0, a: 1 };
    this._outlineThickness = opts.outline ? Math.max(1, Math.floor(opts.outline.thicknessPx ?? 2)) : 0;
    this._outlineMode = OUTLINE_MODES.indexOf(opts.outline?.mode ?? "outer");
    this._outlineSmoothness = Math.max(0, opts.outline?.smoothness ?? 0);
    this._gradeLift = opts.colorGrade?.lift ?? { r: 0, g: 0, b: 0 };
    this._gradeGain = opts.colorGrade?.gain ?? { r: 1, g: 1, b: 1 };
    this._requireFrame = opts.requireSceneDepth ?? true;
  }
  // ── PostFXPass ───────────────────────────────────────────────────────
  configureFrame(scene, config) {
    this._scene = scene;
    if (this._requireFrame) config.sceneDepthMap = true;
  }
  getSceneCaptureSize(width2, height) {
    return { width: Math.max(1, Math.floor(width2 / this._scale)), height: Math.max(1, Math.floor(height / this._scale)) };
  }
  install(scene, _ctx) {
    this._scene = scene;
  }
  uninstall(_scene) {
    this._program?.dispose();
    this._program = null;
    this._mask?.dispose();
    this._mask = null;
  }
  render(ctx) {
    const scene = this._scene;
    if (!scene) return;
    const source = ctx.inputTarget;
    const r = ctx.renderer;
    this._mask = ensurePostFXTarget(r, this._mask, source.width, source.height, { format: "ldr", depth: true });
    renderMask(scene, scene.camera, this._maskRoots(), PIXELART_MASK_LAYER, this._mask, true);
    this._program ??= postFXBackendFor(r).createProgram(r, {
      name: "pixelart-upscale",
      glsl: upscaleFragmentGLSL,
      wgsl: upscaleFragmentWGSL
    });
    const p = this._program;
    const oc = this._outlineColor;
    p.set("uSourceTex", source.texture);
    p.set("uMaskTex", this._mask.texture);
    p.set("uScale", [source.width / ctx.width, source.height / ctx.height]);
    p.set("uEnvSnap", this._envSnap);
    p.set("uQuantLevels", this._quantLevels);
    p.set("uDitherStrength", this._ditherStrength);
    p.set("uOutlineColor", [oc.r, oc.g, oc.b, oc.a ?? 1]);
    p.set("uOutlineThicknessPx", this._outlineThickness);
    p.set("uOutlineMode", this._outlineMode);
    p.set("uOutlineSmoothness", this._outlineSmoothness);
    p.set("uGradeLift", [this._gradeLift.r, this._gradeLift.g, this._gradeLift.b]);
    p.set("uGradeGain", [this._gradeGain.r, this._gradeGain.g, this._gradeGain.b]);
    p.set("uEnvDarken", this._envDarken);
    p.draw(ctx.outputTarget);
  }
  // ── live settings ────────────────────────────────────────────────────
  /** The fine (character) downscale factor. Takes effect next frame. */
  get pixelScale() {
    return this._scale;
  }
  set pixelScale(s) {
    this._scale = Math.max(1, Math.floor(s));
  }
  /** Environment snap factor, >= 1: environment pixels are this many character pixels wide. */
  get environmentSnap() {
    return this._envSnap;
  }
  set environmentSnap(s) {
    this._envSnap = Math.max(1, Math.round(s));
  }
  /** Levels per channel, or 0 for no quantisation. */
  get quantizationLevels() {
    return this._quantLevels;
  }
  set quantizationLevels(levels) {
    this._quantLevels = levels > 0 ? Math.max(2, Math.floor(levels)) : 0;
  }
  /** Dither amplitude in quant steps; 0 turns it off. */
  get ditherStrength() {
    return this._ditherStrength;
  }
  set ditherStrength(v) {
    this._ditherStrength = Math.max(0, v);
  }
  /** Outline thickness in canvas pixels; 0 turns it off. */
  get outlineThickness() {
    return this._outlineThickness;
  }
  set outlineThickness(px) {
    this._outlineThickness = px > 0 ? Math.max(1, Math.floor(px)) : 0;
  }
  getOutlineColor() {
    return this._outlineColor;
  }
  setOutlineColor(c) {
    this._outlineColor = c;
  }
  get outlineMode() {
    return OUTLINE_MODES[this._outlineMode] ?? "outer";
  }
  set outlineMode(m) {
    this._outlineMode = Math.max(0, OUTLINE_MODES.indexOf(m));
  }
  /** Outline softness, 0 (hard) to about 0.5. */
  get outlineSmoothness() {
    return this._outlineSmoothness;
  }
  set outlineSmoothness(v) {
    this._outlineSmoothness = Math.max(0, v);
  }
  getColorGradeLift() {
    return this._gradeLift;
  }
  setColorGradeLift(c) {
    this._gradeLift = c;
  }
  getColorGradeGain() {
    return this._gradeGain;
  }
  setColorGradeGain(c) {
    this._gradeGain = c;
  }
  /** Darken everything but tagged characters, 0 (off) to 1 (black): a death-cutscene fade. */
  getEnvDarken() {
    return this._envDarken;
  }
  setEnvDarken(v) {
    this._envDarken = Math.max(0, Math.min(1, v));
  }
  // ── characters ───────────────────────────────────────────────────────
  /** Whether `target` is tagged by {@link addCharacter}. */
  hasCharacter(target) {
    return this._tags.has(target);
  }
  /**
   * Tag a character: it samples at the fine scale, takes the outline, and is
   * spared {@link setEnvDarken}. Pass a `Character` (every level of detail is
   * tagged) or any `Object3D` (its subtree too, unless `recursive: false`);
   * a mesh paints its silhouette the same way a splat does. Re-tagging
   * replaces the tag.
   */
  addCharacter(target, opts = {}) {
    if (this._destroyed) return;
    this._tags.set(target, opts.recursive ?? true);
  }
  /** Untag a character. No-op when it is not tagged. */
  removeCharacter(target) {
    this._tags.delete(target);
  }
  /** Untag every character. */
  clearCharacters() {
    this._tags.clear();
  }
  /** Remove the effect for good: out of the chain, every tag dropped. */
  destroy() {
    if (this._destroyed) return;
    this._scene?.postfx.remove(this);
    this.clearCharacters();
    this._destroyed = true;
  }
  // Resolved every frame, so a character's level of detail added after tagging is covered.
  *_maskRoots() {
    for (const [target, recursive] of this._tags) {
      for (const root of maskRoots(target)) yield { root, recursive };
    }
  }
};

// src/effects/outlines/outline-shaders.ts
var expandFragmentGLSL = (
  /* glsl */
  `
precision mediump float;
varying vec2 vUv0;
uniform sampler2D uMask;
uniform vec2 uTexelSize;     // (1/w, 1/h) of the mask RT
uniform vec4 uOutlineColor;  // rgba - a = blend strength
uniform float uThicknessPx;
uniform float uStrength;     // 0..1, multiplies the alpha
uniform float uShimmer;      // 0..1, how much the travelling band modulates
uniform float uTime;         // seconds

void main() {
    // Use integer pixel coordinates instead of vUv0 so mask and present
    // stay in the same screen-space orientation on both WebGL and WebGPU.
    // Sampling the mask RT with vUv0 was visually Y-flipped under WebGPU
    // (render-target origin convention differs), which made the outline
    // render upside-down relative to the character.
    ivec2 texel = ivec2(gl_FragCoord.xy);
    float center = texelFetch(uMask, texel, 0).a;
    // Inside the silhouette \u2192 the outline belongs on the boundary, not
    // the fill. Discard so the scene underneath shows through.
    if (center > 0.5) discard;

    int off = int(uThicknessPx + 0.5);

    // 8-tap ring. Hard step - any ring sample inside the silhouette
    // means this pixel is within thicknessPx of the silhouette
    // boundary, so we emit the outline colour.
    float s = 0.0;
    s = max(s, texelFetch(uMask, texel + ivec2( off,   0), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2(-off,   0), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2(   0,  off), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2(   0, -off), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2( off,  off), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2(-off,  off), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2( off, -off), 0).a);
    s = max(s, texelFetch(uMask, texel + ivec2(-off, -off), 0).a);

    if (s < 0.5) discard;

    // A soft band travelling up the screen while selected: the line breathes
    // along the body instead of sitting dead on it.
    float band = 0.5 + 0.5 * sin(vUv0.y * 18.0 - uTime * 1.6);
    float shimmer = mix(1.0, 0.55 + 0.45 * band, uShimmer);
    gl_FragColor = vec4(uOutlineColor.rgb, uOutlineColor.a * uStrength * shimmer);
}
`
);
var expandFragmentWGSL = (
  /* wgsl */
  `
var uMask: texture_2d<f32>;
uniform uTexelSize: vec2f;
uniform uOutlineColor: vec4f;
uniform uThicknessPx: f32;
uniform uStrength: f32;
uniform uShimmer: f32;
uniform uTime: f32;


@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    // Use integer pixel coordinates (from @builtin(position)) so mask and
    // present stay in the same screen-space orientation. Sampling the mask
    // RT via UV was visually Y-flipped under WebGPU (render-target origin
    // convention differs), producing an upside-down outline.
    let texel = vec2i(input.position.xy);
    let center = textureLoad(uMask, texel, 0).a;
    if (center > 0.5) { discard; }

    let off = i32(uniform.uThicknessPx + 0.5);

    var s: f32 = 0.0;
    s = max(s, textureLoad(uMask, texel + vec2i( off,   0), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i(-off,   0), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i(   0,  off), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i(   0, -off), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i( off,  off), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i(-off,  off), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i( off, -off), 0).a);
    s = max(s, textureLoad(uMask, texel + vec2i(-off, -off), 0).a);

    if (s < 0.5) { discard; }

    let band = 0.5 + 0.5 * sin(input.vUv0.y * 18.0 - uniform.uTime * 1.6);
    let shimmer = mix(1.0, 0.55 + 0.45 * band, uniform.uShimmer);
    output.color = vec4f(uniform.uOutlineColor.rgb, uniform.uOutlineColor.a * uniform.uStrength * shimmer);
    return output;
}
`
);

// src/effects/outlines/outline-effect.ts
var OutlineEffect = class {
  _scene;
  _camera;
  _color;
  _thickness;
  _strength = 1;
  _shimmer = 0;
  _time = 0;
  _mask = null;
  _program = null;
  _tags = /* @__PURE__ */ new Map();
  _destroyed = false;
  constructor(scene, opts = {}) {
    this._scene = scene;
    this._camera = opts.mainCamera ?? scene.camera;
    this._color = opts.color ?? { r: 0.6, g: 0.2, b: 1, a: 1 };
    this._thickness = Math.max(1, opts.thicknessPx ?? 3);
    scene.postfx.addOverlay(this);
  }
  /** Line colour; alpha is the blend. Takes effect next frame. */
  get outlineColor() {
    return this._color;
  }
  set outlineColor(c) {
    this._color = c;
  }
  /** Line thickness in pixels. */
  get outlineThickness() {
    return this._thickness;
  }
  set outlineThickness(px) {
    this._thickness = Math.max(1, px);
  }
  /** The silhouette mask of everything tagged, coverage in alpha; null before the first frame. */
  get maskTexture() {
    return this._mask?.texture ?? null;
  }
  /**
   * Outline `target`: a `Character` (every level of detail), or any
   * `Object3D` and, unless `recursive: false`, its subtree. Re-tagging
   * replaces the tag.
   */
  add(target, opts = {}) {
    if (this._destroyed) return;
    this._tags.set(target, opts.recursive ?? true);
  }
  /** Whether `target` is outlined. */
  has(target) {
    return this._tags.has(target);
  }
  /** Stop outlining `target`. No-op when it is not outlined. */
  remove(target) {
    this._tags.delete(target);
  }
  /** Stop outlining everything. */
  clear() {
    this._tags.clear();
  }
  /**
   * Change the line's look, per frame if wanted: `color` (alpha the base
   * blend), `thicknessPx`, `strength` 0..1 multiplying the alpha (0 draws
   * nothing, so a hover can fade the line in), and `shimmer` 0..1, a soft
   * band travelling up the screen at `time` seconds.
   */
  setLook(look) {
    if (look.color) this._color = { r: look.color.r, g: look.color.g, b: look.color.b, a: look.color.a ?? this._color.a };
    if (look.thicknessPx !== void 0) this._thickness = Math.max(1, look.thicknessPx);
    if (look.strength !== void 0) this._strength = Math.max(0, Math.min(1, look.strength));
    if (look.shimmer !== void 0) this._shimmer = Math.max(0, Math.min(1, look.shimmer));
    if (look.time !== void 0) this._time = look.time;
  }
  /** Tear everything down. Safe to call more than once. */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._scene.postfx.removeOverlay(this);
    this.clear();
    this._mask?.dispose();
    this._program?.dispose();
    this._mask = null;
    this._program = null;
  }
  /** @internal */
  renderOverlay(target, width2, height) {
    if (this._tags.size === 0 || this._strength <= 0) return;
    const r = this._scene.renderer;
    this._mask = ensurePostFXTarget(r, this._mask, width2, height, { format: "ldr", depth: true });
    renderMask(this._scene, this._camera, this._maskRoots(), OUTLINE_MASK_LAYER, this._mask);
    this._program ??= postFXBackendFor(r).createProgram(r, {
      name: "outline-expand",
      glsl: expandFragmentGLSL,
      wgsl: expandFragmentWGSL,
      blend: "alpha"
    });
    const p = this._program;
    const c = this._color;
    p.set("uMask", this._mask.texture);
    p.set("uTexelSize", [1 / width2, 1 / height]);
    p.set("uThicknessPx", this._thickness);
    p.set("uOutlineColor", [c.r, c.g, c.b, c.a ?? 1]);
    p.set("uStrength", this._strength);
    p.set("uShimmer", this._shimmer);
    p.set("uTime", this._time);
    p.draw(target);
  }
  *_maskRoots() {
    for (const [target, recursive] of this._tags) {
      for (const root of maskRoots(target)) yield { root, recursive };
    }
  }
};

// src/physics/joints.ts
import { Quaternion as Quaternion4, Vector3 as Vector311 } from "three";
function bodyOf(body) {
  const b = body.ammoBody;
  if (!b) {
    throw new Error(
      `[joints] '${body.object.name}' has no live rigid body. Create joints between bodies that are still in the world.`
    );
  }
  return b;
}
function worldOf(a, b) {
  if (a.world !== b.world) throw new Error("[joints] the two bodies belong to different physics worlds.");
  return a.world;
}
function copyXYZ(v) {
  return { x: v.x, y: v.y, z: v.z };
}
function copyFrame(f) {
  return { position: copyXYZ(f.position), rotation: { x: f.rotation.x, y: f.rotation.y, z: f.rotation.z, w: f.rotation.w } };
}
function makeXform(pos, rot) {
  const A = ammo();
  const t = new A.btTransform();
  t.setIdentity();
  const p = new A.btVector3(pos.x, pos.y, pos.z);
  t.setOrigin(p);
  A.destroy(p);
  const q = new A.btQuaternion(rot.x, rot.y, rot.z, rot.w);
  t.setRotation(q);
  A.destroy(q);
  return t;
}
var BROKEN_SEPARATION = 0.08;
function between(a, b, make) {
  return () => make(bodyOf(a), bodyOf(b));
}
var Joint = class {
  bodyA;
  /** `null` when the joint holds `bodyA` to the world. */
  bodyB;
  _c;
  _world;
  _native;
  /** Makes the native constraint against the bodies' current native objects. */
  _build;
  _disableCollision;
  /** Set while a body is rebuilding: the constraint is gone, the joint is not. */
  _suspended = false;
  /** Breaking threshold (N·s) stored on the wrapper for our own poll;
   *  `0` means "unbreakable". */
  _breakThreshold;
  /** Joint anchor in `bodyA`'s local frame, and in `bodyB`'s (or the world,
   *  with no `bodyB`), for the separation test. */
  _anchorA;
  _anchorB;
  _broken = false;
  constructor(world, bodyA, bodyB, build, disableCollision, breakThreshold, anchorA, anchorB) {
    this._world = world;
    this._native = world.dynamicsWorld;
    this.bodyA = bodyA;
    this.bodyB = bodyB;
    this._build = build;
    this._disableCollision = disableCollision;
    this._c = build();
    this._native.addConstraint(this._c, disableCollision);
    this._breakThreshold = breakThreshold;
    this._anchorA = anchorA ? new Vector311(anchorA.x, anchorA.y, anchorA.z) : null;
    this._anchorB = anchorB ? new Vector311(anchorB.x, anchorB.y, anchorB.z) : null;
    world._attach(this);
  }
  remove() {
    if (this._suspended) {
      this._suspended = false;
      this._world._detach(this);
      return;
    }
    if (!this._c) return;
    this._native.removeConstraint(this._c);
    ammo().destroy(this._c);
    this._c = null;
    this._world._detach(this);
  }
  /** @internal A body is about to free its native object: drop the constraint, keep the joint. */
  suspend() {
    if (!this._c) return;
    if (this.isBroken()) {
      this.remove();
      return;
    }
    this._native.removeConstraint(this._c);
    ammo().destroy(this._c);
    this._c = null;
    this._suspended = true;
  }
  /** @internal Both bodies have native objects again: re-make the constraint. */
  resume() {
    if (!this._suspended) return;
    this._suspended = false;
    this._c = this._build();
    this._native.addConstraint(this._c, this._disableCollision);
  }
  isBroken() {
    if (this._suspended) return false;
    if (!this._c) return true;
    if (this._broken) return true;
    if (this._breakThreshold > 0) {
      const c = this._c;
      const broken = c.getAppliedImpulse ? Math.abs(c.getAppliedImpulse()) > this._breakThreshold : this._anchorSeparation() > BROKEN_SEPARATION;
      if (broken) {
        this._broken = true;
        return true;
      }
    }
    return false;
  }
  _anchorSeparation() {
    if (!this._anchorA || !this._anchorB) return 0;
    anchorWorld(this.bodyA, this._anchorA, _sepA);
    if (this.bodyB) anchorWorld(this.bodyB, this._anchorB, _sepB);
    else _sepB.copy(this._anchorB);
    return _sepA.distanceTo(_sepB);
  }
};
function anchorWorld(body, local, out) {
  const t = body.ammoBody.getWorldTransform();
  const o = t.getOrigin();
  const q = t.getRotation();
  _sepQ.set(q.x(), q.y(), q.z(), q.w());
  return out.copy(local).applyQuaternion(_sepQ).add(_sepO.set(o.x(), o.y(), o.z()));
}
var _sepA = new Vector311();
var _sepB = new Vector311();
var _sepO = new Vector311();
var _sepQ = new Quaternion4();
function createConeTwistJoint(opts) {
  const world = worldOf(opts.bodyA, opts.bodyB);
  const frameInA = copyFrame(opts.frameInA);
  const frameInB = copyFrame(opts.frameInB);
  const swingY = opts.swingY ?? Math.PI / 4;
  const swingZ = opts.swingZ ?? Math.PI / 4;
  const twist = opts.twist ?? Math.PI / 6;
  const make = (bA, bB) => {
    const A = ammo();
    const fA = makeXform(frameInA.position, frameInA.rotation);
    const fB = makeXform(frameInB.position, frameInB.rotation);
    const c = new A.btConeTwistConstraint(bA, bB, fA, fB);
    c.setLimit(swingY, swingZ, twist);
    A.destroy(fA);
    A.destroy(fB);
    return c;
  };
  return new Joint(
    world,
    opts.bodyA,
    opts.bodyB,
    between(opts.bodyA, opts.bodyB, make),
    opts.disableCollisionBetweenLinkedBodies ?? true,
    0
  );
}
function createGeneric6DofJoint(opts) {
  const world = worldOf(opts.bodyA, opts.bodyB);
  const frameInA = copyFrame(opts.frameInA);
  const frameInB = copyFrame(opts.frameInB);
  const linLow = copyXYZ(opts.linearLowerLimit ?? _zero3);
  const linHigh = copyXYZ(opts.linearUpperLimit ?? _zero3);
  const aLow = copyXYZ(opts.angularLowerLimit);
  const aHigh = copyXYZ(opts.angularUpperLimit);
  const breakImpulse = opts.breakImpulse;
  const make = (bA, bB) => {
    const A = ammo();
    const fA = makeXform(frameInA.position, frameInA.rotation);
    const fB = makeXform(frameInB.position, frameInB.rotation);
    const c = new A.btGeneric6DofConstraint(bA, bB, fA, fB, true);
    const vLL = new A.btVector3(linLow.x, linLow.y, linLow.z);
    c.setLinearLowerLimit(vLL);
    A.destroy(vLL);
    const vLU = new A.btVector3(linHigh.x, linHigh.y, linHigh.z);
    c.setLinearUpperLimit(vLU);
    A.destroy(vLU);
    const vAL = new A.btVector3(aLow.x, aLow.y, aLow.z);
    c.setAngularLowerLimit(vAL);
    A.destroy(vAL);
    const vAU = new A.btVector3(aHigh.x, aHigh.y, aHigh.z);
    c.setAngularUpperLimit(vAU);
    A.destroy(vAU);
    if (breakImpulse !== void 0) {
      c.setBreakingImpulseThreshold(breakImpulse);
    }
    A.destroy(fA);
    A.destroy(fB);
    return c;
  };
  const locked = linLow.x === 0 && linLow.y === 0 && linLow.z === 0 && linHigh.x === 0 && linHigh.y === 0 && linHigh.z === 0;
  return new Joint(
    world,
    opts.bodyA,
    opts.bodyB,
    between(opts.bodyA, opts.bodyB, make),
    opts.disableCollisionBetweenLinkedBodies ?? true,
    breakImpulse ?? 0,
    locked ? frameInA.position : void 0,
    locked ? frameInB.position : void 0
  );
}
var _zero3 = { x: 0, y: 0, z: 0 };
function createHingeJoint(opts) {
  const world = worldOf(opts.bodyA, opts.bodyB);
  const pivotInA = copyXYZ(opts.pivotInA);
  const pivotInB = copyXYZ(opts.pivotInB);
  const axisInA = copyXYZ(opts.axisInA);
  const axisInB = copyXYZ(opts.axisInB);
  const lowLimit = opts.lowLimit ?? -Math.PI;
  const highLimit = opts.highLimit ?? Math.PI;
  const make = (bA, bB) => {
    const A = ammo();
    const pA = new A.btVector3(pivotInA.x, pivotInA.y, pivotInA.z);
    const pB = new A.btVector3(pivotInB.x, pivotInB.y, pivotInB.z);
    const aA = new A.btVector3(axisInA.x, axisInA.y, axisInA.z);
    const aB = new A.btVector3(axisInB.x, axisInB.y, axisInB.z);
    const c = new A.btHingeConstraint(bA, bB, pA, pB, aA, aB);
    c.setLimit(lowLimit, highLimit);
    A.destroy(pA);
    A.destroy(pB);
    A.destroy(aA);
    A.destroy(aB);
    return c;
  };
  return new Joint(
    world,
    opts.bodyA,
    opts.bodyB,
    between(opts.bodyA, opts.bodyB, make),
    opts.disableCollisionBetweenLinkedBodies ?? true,
    0
  );
}
var PointToPointJoint = class extends Joint {
  _pivotB;
  constructor(world, bodyA, bodyB, pivotInA, pivotInB, disableCollision, breakImpulse) {
    const pivotB = copyXYZ(pivotInB);
    const build = () => {
      const A = ammo();
      const pA = new A.btVector3(pivotInA.x, pivotInA.y, pivotInA.z);
      const pB = new A.btVector3(pivotB.x, pivotB.y, pivotB.z);
      let c;
      if (bodyB) {
        c = new A.btPoint2PointConstraint(bodyOf(bodyA), bodyOf(bodyB), pA, pB);
      } else {
        c = new A.btPoint2PointConstraint(bodyOf(bodyA), pA);
        c.setPivotB(pB);
      }
      if (breakImpulse !== void 0) c.setBreakingImpulseThreshold(breakImpulse);
      A.destroy(pA);
      A.destroy(pB);
      return c;
    };
    super(world, bodyA, bodyB, build, disableCollision, breakImpulse ?? 0, pivotInA, pivotB);
    this._pivotB = pivotB;
  }
  setPivotB(pivot) {
    this._pivotB.x = pivot.x;
    this._pivotB.y = pivot.y;
    this._pivotB.z = pivot.z;
    this._anchorB?.set(pivot.x, pivot.y, pivot.z);
    const c = this._c;
    if (!c) return;
    const A = ammo();
    const p = new A.btVector3(pivot.x, pivot.y, pivot.z);
    c.setPivotB(p);
    A.destroy(p);
    this.bodyA.activate();
    this.bodyB?.activate();
  }
};
function createPointToPointJoint(opts) {
  const bodyB = opts.bodyB ?? null;
  const world = bodyB ? worldOf(opts.bodyA, bodyB) : opts.bodyA.world;
  bodyOf(opts.bodyA);
  const pivotInA = copyXYZ(opts.pivotInA);
  let pivotInB = opts.pivotInB;
  if (!pivotInB) {
    const at = anchorWorld(opts.bodyA, _sepA.set(pivotInA.x, pivotInA.y, pivotInA.z), new Vector311());
    if (bodyB) {
      const t = bodyOf(bodyB).getWorldTransform();
      const o = t.getOrigin();
      const q = t.getRotation();
      at.sub(_sepO.set(o.x(), o.y(), o.z())).applyQuaternion(_sepQ.set(q.x(), q.y(), q.z(), q.w()).invert());
    }
    pivotInB = at;
  }
  return new PointToPointJoint(
    world,
    opts.bodyA,
    bodyB,
    pivotInA,
    pivotInB,
    opts.disableCollisionBetweenLinkedBodies ?? true,
    opts.breakImpulse
  );
}

// src/skeletal/ragdoll.ts
import { BufferAttribute as BufferAttribute4, BufferGeometry as BufferGeometry4, Group as Group3, LineBasicMaterial, LineSegments, Matrix4 as Matrix45, Object3D as Object3D4, Quaternion as Quaternion5, Vector3 as Vector312 } from "three";

// src/skeletal/ragdoll-config.ts
var DEFAULT_HUMANOID_RAGDOLL = {
  bones: [
    // ── Torso ───────────────────────────────────────────────────────
    // Pelvis is the root - no joint, no parent.
    {
      boneName: "pelvis",
      endBoneName: "spine_03",
      radius: 0.13,
      mass: 8,
      parent: null
    },
    // Single chest body covers spine_01..spine_05. Parent is pelvis.
    {
      boneName: "spine_03",
      endBoneName: "neck_01",
      radius: 0.12,
      mass: 10,
      parent: "pelvis",
      joint: { type: "coneTwist", swingY: Math.PI / 6, swingZ: Math.PI / 6, twist: Math.PI / 8 }
    },
    // Head - terminal, length authored.
    {
      boneName: "neck_01",
      endBoneName: "head",
      radius: 0.08,
      mass: 4,
      parent: "spine_03",
      joint: { type: "coneTwist", swingY: Math.PI / 4, swingZ: Math.PI / 4, twist: Math.PI / 6 }
    },
    // ── Left arm ────────────────────────────────────────────────────
    {
      boneName: "upperarm_l",
      endBoneName: "lowerarm_l",
      radius: 0.05,
      mass: 2,
      parent: "spine_03",
      // Shoulders are very free - wide cone.
      joint: { type: "coneTwist", swingY: Math.PI / 2, swingZ: Math.PI / 2, twist: Math.PI / 3 }
    },
    {
      boneName: "lowerarm_l",
      endBoneName: "hand_l",
      radius: 0.045,
      mass: 1.2,
      parent: "upperarm_l",
      // Elbow: hinge, ~0..140°.
      joint: { type: "hinge", axis: "x", low: 0, high: Math.PI * 0.75 }
    },
    // ── Right arm ───────────────────────────────────────────────────
    {
      boneName: "upperarm_r",
      endBoneName: "lowerarm_r",
      radius: 0.05,
      mass: 2,
      parent: "spine_03",
      joint: { type: "coneTwist", swingY: Math.PI / 2, swingZ: Math.PI / 2, twist: Math.PI / 3 }
    },
    {
      boneName: "lowerarm_r",
      endBoneName: "hand_r",
      radius: 0.045,
      mass: 1.2,
      parent: "upperarm_r",
      joint: { type: "hinge", axis: "x", low: 0, high: Math.PI * 0.75 }
    },
    // ── Left leg ────────────────────────────────────────────────────
    {
      boneName: "thigh_l",
      endBoneName: "calf_l",
      radius: 0.07,
      mass: 5,
      parent: "pelvis",
      // Hips: large cone, low twist.
      joint: { type: "coneTwist", swingY: Math.PI / 3, swingZ: Math.PI / 3, twist: Math.PI / 8 }
    },
    {
      boneName: "calf_l",
      endBoneName: "foot_l",
      radius: 0.05,
      mass: 3,
      parent: "thigh_l",
      // Knee: hinge, opposite direction from elbow.
      joint: { type: "hinge", axis: "x", low: -Math.PI * 0.75, high: 0 }
    },
    // ── Right leg ───────────────────────────────────────────────────
    {
      boneName: "thigh_r",
      endBoneName: "calf_r",
      radius: 0.07,
      mass: 5,
      parent: "pelvis",
      joint: { type: "coneTwist", swingY: Math.PI / 3, swingZ: Math.PI / 3, twist: Math.PI / 8 }
    },
    {
      boneName: "calf_r",
      endBoneName: "foot_r",
      radius: 0.05,
      mass: 3,
      parent: "thigh_r",
      joint: { type: "hinge", axis: "x", low: -Math.PI * 0.75, high: 0 }
    }
  ]
};

// src/skeletal/ragdoll.ts
var Ragdoll = class {
  _armature;
  _engine;
  _armatureObject;
  _skeleton;
  _bindWorld;
  /** Live reference to the armature's per-bone world matrices. */
  _worldTransforms;
  /** Ragdoll bone records, ordered to match the config. */
  _bones = [];
  /** boneIdx → ragdoll-bone record (lookup for parent-chain walks). */
  _byBoneIdx = /* @__PURE__ */ new Map();
  _active = false;
  _physics = null;
  _container = null;
  _joints = [];
  // Workspace mat4s reused per-frame in writePose.
  _tmpMat = new Mat4();
  _tmpMat2 = new Mat4();
  _entityWorld = new Mat4();
  // Per-bone world-transform cache for writePose, allocated lazily on
  // first use and reused across frames. `_writePoseHas[i]` is the
  // "populated this frame" flag - cheaper to reset than to refill the
  // matrix array with nulls.
  _writePoseBoneWorld = [];
  _writePoseHas = [];
  /**
   * Build a Ragdoll bound to `armature`. The armature must already be
   * attached to an engine (a character loaded into a scene).
   *
   * @param args.armature - Target armature. Must already be attached to a scene.
   * @param args.config - Bone/joint descriptor. Defaults to
   *   {@link DEFAULT_HUMANOID_RAGDOLL} (works for any rig that follows
   *   the standard UE-style bone naming).
   * @param args.physics - The world to simulate in. Defaults to the
   *   armature's scene's {@link Scene.physics}; pass one for an engine
   *   driven by your own loop rather than a {@link Scene}.
   */
  constructor(args) {
    const engine = args.armature.engine;
    if (!engine) {
      throw new Error("[Ragdoll] armature is not attached to a scene yet.");
    }
    this._armature = args.armature;
    this._engine = engine;
    this._physics = args.physics ?? null;
    this._armatureObject = args.armature.object3D;
    this._skeleton = args.armature.skeleton;
    this._worldTransforms = args.armature.boneWorldMatrices;
    this._bindWorld = computeBindPoseTransforms(
      this._skeleton.numBones,
      this._skeleton.bindT,
      this._skeleton.bindR,
      this._skeleton.parents
    );
    const boneNames = args.armature.boneNames;
    const nameToIdx = /* @__PURE__ */ new Map();
    for (let i = 0; i < boneNames.length; i++) {
      const n = boneNames[i];
      if (n) nameToIdx.set(n, i);
    }
    const config = args.config ?? DEFAULT_HUMANOID_RAGDOLL;
    for (const desc of config.bones) {
      const idx2 = nameToIdx.get(desc.boneName);
      if (idx2 === void 0) continue;
      const record = buildBoneRecord(desc, idx2, nameToIdx, this._bindWorld);
      if (!record) continue;
      this._bones.push(record);
      this._byBoneIdx.set(idx2, record);
    }
    for (const b of this._bones) {
      if (!b.parentName) continue;
      const parentIdx = nameToIdx.get(b.parentName);
      if (parentIdx === void 0) continue;
      const parent = this._byBoneIdx.get(parentIdx);
      if (!parent) continue;
      b.parent = parent;
    }
    this._computeSubtrees();
  }
  /** Build each `RagdollBone.subtreeBones` set by walking
   *  `Skeleton.parents`. O(numBones × numRagdollBones) - runs once. */
  _computeSubtrees() {
    const parents = this._skeleton.parents;
    const n = this._skeleton.numBones;
    for (const b of this._bones) {
      const set = b.subtreeBones;
      set.clear();
      set.add(b.boneIdx);
      for (let i = 0; i < n; i++) {
        let cur = parents[i];
        while (cur >= 0 && cur < n) {
          if (cur === b.boneIdx) {
            set.add(i);
            break;
          }
          cur = parents[cur];
        }
      }
    }
  }
  /** Whether the ragdoll is currently active (bodies are in the physics world). */
  get isActive() {
    return this._active;
  }
  /**
   * Live `Object3D` carrying the rigid body for `boneName`, or `null`
   * if the ragdoll isn't active or no body is configured for that bone.
   * Its `position` / `quaternion` are world-space (the ragdoll container
   * sits at the content root's origin). Use with {@link getBody} to apply
   * continued forces, read velocities, attach extra constraints, or wire
   * bone-tracked effects to a specific limb. Reference is invalidated by
   * {@link disable}.
   */
  getBodyEntity(boneName) {
    if (!this._active) return null;
    const b = this._bones.find((x) => x.descBoneName === boneName);
    return b?.bodyEntity ?? null;
  }
  /**
   * The {@link RigidBody} for `boneName` - what `getBodyEntity(name).rigidbody`
   * was in the PlayCanvas build. `null` under the same conditions as
   * {@link getBodyEntity}.
   */
  getBody(boneName) {
    if (!this._active) return null;
    const b = this._bones.find((x) => x.descBoneName === boneName);
    return b?.body ?? null;
  }
  // ── Limb detachment ────────────────────────────────────────────
  _detachListeners = [];
  /**
   * Names of bones whose joint-to-parent has been severed during this
   * enable() session (manually via {@link detach} or by Bullet's
   * break threshold). Cleared on `disable()`.
   */
  get detachedBones() {
    const out = [];
    for (const b of this._bones) if (b.detached) out.push(b.descBoneName);
    return out;
  }
  /**
   * Sever the joint connecting `boneName`'s body to its parent body.
   * The body and the skeletal subtree it represents continue to exist
   * as free physics bodies - they just stop being constrained to the
   * rest of the ragdoll. Fires {@link onLimbDetached}.
   *
   * No-op if the ragdoll is not active, the bone has no parent joint
   * (root bone), or the bone has already been detached.
   */
  detach(boneName) {
    if (!this._active) return;
    const b = this._bones.find((x) => x.descBoneName === boneName);
    if (!b || !b.parentJoint || b.detached) return;
    this._severJoint(b);
  }
  /**
   * Subscribe to limb-detach events. Listener fires once per
   * detachment (manual or break-threshold) while the ragdoll is
   * active. Returns an unsubscribe function. All listeners are
   * automatically cleared on {@link disable}.
   *
   * The reported `worldPos` is the joint anchor's world position at
   * the moment of severance - a sensible spawn point for blood/spark
   * VFX.
   */
  onLimbDetached(cb) {
    this._detachListeners.push(cb);
    return () => {
      const i = this._detachListeners.indexOf(cb);
      if (i >= 0) this._detachListeners.splice(i, 1);
    };
  }
  /** Tear down a single bone's parent joint and fire listeners.
   *  Internal - used by manual {@link detach} and by the per-frame
   *  break-threshold poll in {@link writePose}. */
  _severJoint(b) {
    const joint = b.parentJoint;
    if (!joint) return;
    const worldPos = new Vector312();
    if (b.bodyEntity) {
      const local = _detachLocal.set(0, -b.length * 0.5, 0);
      transformPoint(objectWorld(b.bodyEntity, this._tmpMat), local, _vec1);
      worldPos.set(_vec1.x, _vec1.y, _vec1.z);
    }
    joint.remove();
    const idx2 = this._joints.indexOf(joint);
    if (idx2 >= 0) this._joints.splice(idx2, 1);
    b.parentJoint = null;
    b.detached = true;
    this._rewriteSplatWeightsForSubtree(b.subtreeBones);
    const info = { boneName: b.descBoneName, worldPos };
    const listeners = this._detachListeners.slice();
    for (const fn of listeners) {
      try {
        fn(info);
      } catch (err) {
        console.error("[Ragdoll] onLimbDetached listener threw:", err);
      }
    }
  }
  /** Per-frame poll: any joint with a break threshold whose
   *  `isBroken()` flipped this step gets severed via the normal
   *  detach path. Called from {@link writePose}. */
  _pollBrokenJoints() {
    for (const b of this._bones) {
      if (b.detached || !b.parentJoint) continue;
      if (b.parentJoint.isBroken()) this._severJoint(b);
    }
  }
  /**
   * Snap every linked splat's bone weights so each gaussian sits
   * entirely on one side of the cut - either fully weighted to bones
   * in `subtreeBones` (= goes with the detached limb) or fully
   * weighted to bones outside (= stays with the rest of the body).
   *
   * Implementation: per splat, sum its weights on each side. The
   * heavier side keeps its weights (zero out the other side's
   * influences), then renormalize the remaining weights to sum to
   * 1. Privatizes the splat's bone-weight buffers on first call so
   * other character instances of the same asset are unaffected.
   */
  _rewriteSplatWeightsForSubtree(subtreeBones) {
    for (const splat of this._armature.linkedSplats) {
      if (!splat.splatWeights) continue;
      splat.privatizeBoneWeights();
      const { indices, weights } = splat.splatWeights;
      const numSplats = splat.numSplats;
      const K = indices.length / numSplats;
      for (let i = 0; i < numSplats; i++) {
        const base = i * K;
        let wIn = 0;
        let wOut = 0;
        for (let k = 0; k < K; k++) {
          const w = weights[base + k];
          if (w === 0) continue;
          if (subtreeBones.has(indices[base + k])) wIn += w;
          else wOut += w;
        }
        if (wIn === 0 || wOut === 0) continue;
        const keepInside = wIn >= wOut;
        let kept = 0;
        for (let k = 0; k < K; k++) {
          const inside = subtreeBones.has(indices[base + k]);
          if (inside !== keepInside) {
            weights[base + k] = 0;
          } else {
            kept += weights[base + k];
          }
        }
        if (kept > 0 && kept !== 1) {
          const inv = 1 / kept;
          for (let k = 0; k < K; k++) {
            if (weights[base + k] !== 0) weights[base + k] *= inv;
          }
        }
      }
      splat.reuploadBoneWeights();
    }
  }
  /**
   * Take over from animation: build physics bodies at the current
   * (animated) pose's world positions, wire up joints, and install
   * this Ragdoll as the armature's pose provider. Apply impulses
   * (e.g. for a death-kick) AFTER enable returns via
   * {@link applyImpulse}.
   *
   * Caller's contract: the armature must have run update() at least
   * once before enable(), so the bone world matrices used to place
   * the bodies reflect the current animated pose.
   *
   * No-op if the ragdoll is already active. Throws if the engine has
   * no physics world.
   */
  enable(opts) {
    if (this._active) return;
    this._physics ??= this._engine.physics ?? null;
    if (!this._physics) {
      throw new Error(
        "[Ragdoll] the scene has no physics world. Create it with Scene.create(canvas, { physics: { loadAmmo } }), or pass { physics } to the Ragdoll."
      );
    }
    this._buildContainer();
    this._buildBodies(opts?.selfCollide ?? false);
    this._buildJoints();
    this._active = true;
    this._armature.poseProvider = this;
  }
  /**
   * Apply a world-space impulse (N·s) to the body for `boneName`. Pass
   * `'*'` to apply the same impulse to every body - useful for an
   * explosion-style push. Silently no-ops if the ragdoll isn't active
   * or if the bone has no body.
   *
   * Typical use: kick the ragdoll on activation.
   * ```ts
   * ragdoll.enable();
   * ragdoll.applyImpulse('pelvis', new THREE.Vector3(0, 8, -10));
   * ```
   */
  applyImpulse(boneName, impulse) {
    if (!this._active) return;
    if (boneName === "*") {
      for (const b of this._bones) {
        b.body?.applyImpulse(impulse);
      }
      return;
    }
    const entry = this._bones.find((b) => b.descBoneName === boneName);
    entry?.body?.applyImpulse(impulse);
  }
  // ── enable() helpers ───────────────────────────────────────────
  _buildContainer() {
    const container = new Group3();
    container.name = "ragdoll";
    this._engine.contentRoot.add(container);
    this._container = container;
  }
  /** Create one capsule body per ragdoll bone at its current animated
   *  world transform. Parent under the ragdoll container. */
  _buildBodies(selfCollide) {
    const container = this._container;
    const physics = this._physics;
    const tmpPos = new Vec3();
    const tmpRot = new Quat();
    for (const b of this._bones) {
      const boneWorld = this._currentBoneWorld(b.boneIdx, this._tmpMat);
      const bodyWorld = this._tmpMat2.mul2(boneWorld, b.boneToBody);
      bodyWorld.getTranslation(tmpPos);
      tmpRot.setFromMat4(bodyWorld);
      const e = new Object3D4();
      e.name = `ragdoll-${b.descBoneName}`;
      container.add(e);
      setObjectWorldPose(e, _tPos.set(tmpPos.x, tmpPos.y, tmpPos.z), _tQuat.set(tmpRot.x, tmpRot.y, tmpRot.z, tmpRot.w));
      b.body = physics.addBody(e, {
        shape: {
          type: "capsule",
          radius: b.radius,
          // `height` is total length including both hemispherical caps
          // (PC convention). We deliberately extend `radius` past each
          // bone endpoint so the capsule wraps the joint regions, not
          // just the bone segment - feet, hands, and head read as solid
          // rather than as a thin shaft with a cap floating off.
          height: b.length + b.radius * 2,
          // Capsule axis: 0=X, 1=Y, 2=Z. Y matches our
          // bone-direction-along-local-Y authoring convention.
          axis: 1
        },
        type: "dynamic",
        mass: b.mass,
        friction: 0.6,
        restitution: 0.1,
        // Damping keeps the ragdoll from looking jittery and helps it
        // settle after a few seconds.
        linearDamping: 0.05,
        angularDamping: 0.1,
        // Collision groups (bit-flags, PlayCanvas's values): 1 = DYNAMIC,
        // 2 = STATIC, 4 = KINEMATIC, 8+ user. Default mode puts ragdoll
        // bodies on user bit 8 and excludes only that bit from the mask
        // so bodies don't collide with each other but still hit the
        // static world (group 2) and other dynamics (group 1). Group
        // 2 is the tempting "non-default" pick but conflicts with
        // the static-body group - ragdoll then falls through the
        // floor.
        group: selfCollide ? 1 : 8,
        mask: selfCollide ? 65535 : 65527
      });
      b.bodyEntity = e;
    }
  }
  /** Wire up the joints linking each body to its parent body. Skips
   *  bones with no parent (root) or no joint descriptor. */
  _buildJoints() {
    for (const b of this._bones) {
      b.parentJoint = null;
      b.detached = false;
      if (!b.parent || !b.jointDesc || !b.body || !b.parent.body) continue;
      const joint = makeJoint(b, b.parent, b.jointDesc);
      if (!joint) continue;
      this._joints.push(joint);
      b.parentJoint = joint;
    }
  }
  /**
   * Tear down the physics bodies and joints, and detach from the
   * armature's pose-provider slot so animation resumes next frame.
   * No-op if already disabled. Safe to call repeatedly.
   */
  disable() {
    if (!this._active) return;
    this._teardownBodies();
    if (this._armature.poseProvider === this) {
      this._armature.poseProvider = null;
    }
  }
  /**
   * {@link PoseProvider.onDetach} - called by the Armature when it's
   * destroyed or when another provider replaces us. Tears down bodies
   * but does NOT touch `armature.poseProvider` (the setter is mid-
   * transition; mutating it from here would either overwrite the new
   * provider or recurse).
   */
  onDetach() {
    this._teardownBodies();
  }
  /** Release physics bodies, joints, and the container object. Sets
   *  `_active = false`. Idempotent. */
  _teardownBodies() {
    if (!this._active) return;
    this._active = false;
    for (const j of this._joints) j.remove();
    this._joints.length = 0;
    for (const b of this._bones) {
      if (b.body) this._physics?.removeBody(b.body);
      b.body = null;
      b.bodyEntity = null;
      b.parentJoint = null;
      b.detached = false;
    }
    this._container?.removeFromParent();
    this._container = null;
    this._detachListeners.length = 0;
  }
  /**
   * Full cleanup: tear down bodies (if active) plus any debug
   * visualization. Call when discarding a Ragdoll instance (e.g. on
   * character respawn) - `disable()` alone leaves the debug viz
   * running.
   */
  destroy() {
    this.disable();
    this.setDebugVisible(false);
  }
  // ── Debug visualization ─────────────────────────────────────────
  _debugLines = null;
  _debugUnhook = null;
  /** Whether the debug box visualization is currently visible. */
  get debugVisible() {
    return this._debugLines !== null;
  }
  /**
   * Show or hide debug wireframe boxes mirroring each configured
   * ragdoll body. Drawn without depth test so they always render on
   * top of splats / standard meshes / each other. Boxes follow bones
   * via the same `boneToBody` offset the physics bodies use, so they
   * sit in the right place both during animation (no physics) and
   * during ragdoll (physics-driven). Use for tuning capsule radii /
   * lengths in the config.
   */
  setDebugVisible(visible) {
    if (visible === this.debugVisible) return;
    if (visible) {
      const positions = new Float32Array(this._bones.length * _BOX_EDGES.length * 3);
      const geometry = new BufferGeometry4();
      geometry.setAttribute("position", new BufferAttribute4(positions, 3));
      const material = new LineBasicMaterial({ color: 16747546, depthTest: false, depthWrite: false, transparent: true });
      const lines = new LineSegments(geometry, material);
      lines.name = "ragdoll-debug";
      lines.frustumCulled = false;
      lines.renderOrder = 1e6;
      this._engine.contentRoot.add(lines);
      this._debugLines = lines;
      this._debugUnhook = this._engine.addUpdater(() => this._drawDebug(lines));
    } else if (this._debugLines) {
      const lines = this._debugLines;
      this._debugUnhook?.();
      this._debugUnhook = null;
      lines.removeFromParent();
      lines.geometry.dispose();
      lines.material.dispose();
      this._debugLines = null;
    }
  }
  /** Per-frame: refresh the corners of each body's box, written straight
   *  into the line buffer in the lines' parent frame. */
  _drawDebug(lines) {
    const attr = lines.geometry.getAttribute("position");
    const out = attr.array;
    lines.parent?.updateWorldMatrix(true, false);
    _dbgInv.copy(lines.parent ? lines.parent.matrixWorld : _dbgIdentity).invert();
    let o = 0;
    for (let i = 0; i < this._bones.length; i++) {
      const b = this._bones[i];
      const boneWorld = this._worldTransforms[b.boneIdx];
      if (!boneWorld) {
        o += _BOX_EDGES.length * 3;
        continue;
      }
      const bodyWorld = _dbgMat.mul2(boneWorld, b.boneToBody);
      const r = b.radius;
      const h = b.length * 0.5;
      _dbgLocal[0].set(-r, -h, -r);
      _dbgLocal[1].set(r, -h, -r);
      _dbgLocal[2].set(r, -h, r);
      _dbgLocal[3].set(-r, -h, r);
      _dbgLocal[4].set(-r, h, -r);
      _dbgLocal[5].set(r, h, -r);
      _dbgLocal[6].set(r, h, r);
      _dbgLocal[7].set(-r, h, r);
      for (let c = 0; c < 8; c++) {
        transformPoint(bodyWorld, _dbgLocal[c], _dbgWorld[c]);
        _dbgCorner[c].set(_dbgWorld[c].x, _dbgWorld[c].y, _dbgWorld[c].z).applyMatrix4(_dbgInv);
      }
      for (const e of _BOX_EDGES) {
        const p = _dbgCorner[e];
        out[o++] = p.x;
        out[o++] = p.y;
        out[o++] = p.z;
      }
    }
    attr.needsUpdate = true;
  }
  /**
   * {@link PoseProvider} implementation. Replaces the entire pose with
   * values derived from the bodies' world transforms.
   *
   * Strategy: reset every bone to bind first, then overwrite the
   * ragdoll-driven bones. Intermediate skeleton bones (e.g. spine_01
   * sitting between pelvis and spine_03) stay at bind - they don't
   * articulate. This is the simplification the "pure physics" mode
   * buys us.
   *
   * The armature object is NOT moved to follow the pelvis. The
   * bone-local TRS we write absorbs the world position; the splat
   * deforms to the physics-driven world either way.
   */
  writePose(pose, _armature, _dt) {
    if (!this._active) return;
    this._pollBrokenJoints();
    pose.setToBind(this._skeleton.bindT, this._skeleton.bindR);
    const parents = this._skeleton.parents;
    const numBones = this._skeleton.numBones;
    const entityWorld = objectWorld(this._armatureObject, this._entityWorld);
    const pelvisBone = this._bones[0];
    if (pelvisBone?.bodyEntity) {
      const skelRootIdx = parents[pelvisBone.boneIdx];
      if (skelRootIdx >= 0 && skelRootIdx < numBones) {
        const bodyW = objectWorld(pelvisBone.bodyEntity, _bodyWorld);
        const desiredPelvisW = this._tmpMat.mul2(bodyW, pelvisBone.bodyToBone);
        const entInv = this._tmpMat2.copy(entityWorld);
        entInv.invert();
        const rootLocal = _localMat.mul2(entInv, desiredPelvisW);
        rootLocal.getTranslation(pose.positions[skelRootIdx]);
        rootLocal.getScale(pose.scales[skelRootIdx]);
        pose.rotations[skelRootIdx].setFromMat4(rootLocal);
      }
    }
    const boneWorld = this._writePoseBoneWorld;
    const has = this._writePoseHas;
    while (boneWorld.length < numBones) boneWorld.push(new Mat4());
    if (has.length < numBones) has.length = numBones;
    for (let i = 0; i < numBones; i++) has[i] = false;
    const getBoneWorld = (i) => {
      if (has[i]) return boneWorld[i];
      const out = boneWorld[i];
      const pi = parents[i];
      const parentW = pi < 0 || pi >= numBones ? entityWorld : getBoneWorld(pi);
      const local = _localMat;
      local.setTRS(pose.positions[i], pose.rotations[i], pose.scales[i]);
      out.mul2(parentW, local);
      has[i] = true;
      return out;
    };
    for (const b of this._bones) {
      if (!b.bodyEntity) continue;
      const bodyW = objectWorld(b.bodyEntity, _bodyWorld);
      const desired = this._tmpMat;
      desired.mul2(bodyW, b.bodyToBone);
      const parentIdx = parents[b.boneIdx];
      let parentW;
      if (parentIdx < 0 || parentIdx >= numBones) {
        parentW = entityWorld;
      } else {
        parentW = getBoneWorld(parentIdx);
      }
      const parentInv = this._tmpMat2;
      parentInv.copy(parentW);
      parentInv.invert();
      const local = _localMat;
      local.mul2(parentInv, desired);
      local.getTranslation(pose.positions[b.boneIdx]);
      local.getScale(pose.scales[b.boneIdx]);
      pose.rotations[b.boneIdx].setFromMat4(local);
      boneWorld[b.boneIdx].copy(desired);
      has[b.boneIdx] = true;
    }
  }
  /** Read the bone's current world matrix from the armature's array.
   *  Falls back to armatureWorld * bindWorld if the array hasn't been
   *  populated yet (e.g. enable() called before the first update()). */
  _currentBoneWorld(boneIdx, out) {
    const m = this._worldTransforms[boneIdx];
    if (m) {
      out.copy(m);
      return out;
    }
    out.mul2(objectWorld(this._armatureObject, this._entityWorld), this._bindWorld[boneIdx]);
    return out;
  }
};
function buildBoneRecord(desc, boneIdx, nameToIdx, bindWorld) {
  const bonePos = _vec1;
  bindWorld[boneIdx].getTranslation(bonePos);
  const dir = _vec2;
  let length = desc.length ?? 0;
  if (desc.endBoneName) {
    const endIdx = nameToIdx.get(desc.endBoneName);
    if (endIdx !== void 0) {
      const endPos = _vec3;
      bindWorld[endIdx].getTranslation(endPos);
      dir.sub2(endPos, bonePos);
      length = dir.length();
      if (length > 1e-5) dir.mulScalar(1 / length);
    }
  }
  if (length < 1e-4) {
    return null;
  }
  if (!desc.endBoneName) {
    const localY = _vec3.set(0, 1, 0);
    transformVector(bindWorld[boneIdx], localY, dir);
    if (dir.dot(dir) < 1e-10) dir.set(0, 1, 0);
    dir.normalize();
  }
  const bodyWorldPos = new Vec3().add2(bonePos, _vec4.copy(dir).mulScalar(length * 0.5));
  const bodyWorldRot = new Quat();
  quatFromYTo(dir, bodyWorldRot);
  const bodyWorld = new Mat4().setTRS(bodyWorldPos, bodyWorldRot, _UNIT_SCALE);
  const boneInv = new Mat4();
  boneInv.copy(bindWorld[boneIdx]);
  boneInv.invert();
  const boneToBody = new Mat4().mul2(boneInv, bodyWorld);
  const bodyToBone = new Mat4();
  bodyToBone.copy(boneToBody);
  bodyToBone.invert();
  return {
    descBoneName: desc.boneName,
    boneIdx,
    parentName: desc.parent,
    parent: null,
    jointDesc: desc.joint ?? null,
    length,
    radius: desc.radius,
    mass: desc.mass,
    boneToBody,
    bodyToBone,
    subtreeBones: /* @__PURE__ */ new Set([boneIdx]),
    // filled in by Ragdoll ctor
    bodyEntity: null,
    body: null,
    parentJoint: null,
    detached: false
  };
}
function makeJoint(child, parent, desc) {
  if (!child.bodyEntity || !parent.bodyEntity || !child.body || !parent.body) return null;
  const childBodyWorld = objectWorld(child.bodyEntity, _jmChildBody);
  const parentBodyWorld = objectWorld(parent.bodyEntity, _jmParentBody);
  const pivotInChild = new Vec3(0, -child.length * 0.5, 0);
  const anchorWorld2 = _vec1;
  transformPoint(childBodyWorld, pivotInChild, anchorWorld2);
  const parentBodyInv = _jmParentBodyInv.copy(parentBodyWorld);
  parentBodyInv.invert();
  const pivotInParent = new Vec3();
  transformPoint(parentBodyInv, anchorWorld2, pivotInParent);
  if (desc.type === "hinge") {
    if (desc.low > desc.high) {
      throw new Error(
        `[Ragdoll] hinge ${parent.descBoneName}->${child.descBoneName}: low (${desc.low}) > high (${desc.high}); did you mean to swap them?`
      );
    }
    let axisAlignRot;
    if (desc.axis === "x") {
      axisAlignRot = new Quat();
    } else if (desc.axis === "y") {
      axisAlignRot = quatFromAxisAngle(_vec3.set(0, 0, 1), Math.PI / 2, new Quat());
    } else {
      axisAlignRot = quatFromAxisAngle(_vec3.set(0, 1, 0), -Math.PI / 2, new Quat());
    }
    const axisAlignMat = _jmAlign.setTRS(_zeroVec, axisAlignRot, _UNIT_SCALE);
    const jointWorldMat2 = _jmJointWorld.mul2(childBodyWorld, axisAlignMat);
    const frameInChildRot2 = axisAlignRot.clone();
    const frameInParentMat2 = _jmFrameInParent.mul2(parentBodyInv, jointWorldMat2);
    const frameInParentRot2 = new Quat().setFromMat4(frameInParentMat2);
    return createGeneric6DofJoint({
      bodyA: parent.body,
      bodyB: child.body,
      frameInA: { position: pivotInParent, rotation: frameInParentRot2 },
      frameInB: { position: pivotInChild, rotation: frameInChildRot2 },
      angularLowerLimit: new Vec3(desc.low, 0, 0),
      angularUpperLimit: new Vec3(desc.high, 0, 0),
      breakImpulse: desc.breakImpulse
    });
  }
  const zRot90 = quatFromAxisAngle(_vec3.set(0, 0, 1), Math.PI / 2, new Quat());
  const zRot90Mat = _jmAlign.setTRS(_zeroVec, zRot90, _UNIT_SCALE);
  const jointWorldMat = _jmJointWorld.mul2(childBodyWorld, zRot90Mat);
  const frameInChildRot = zRot90.clone();
  const frameInParentMat = _jmFrameInParent.mul2(parentBodyInv, jointWorldMat);
  const frameInParentRot = new Quat().setFromMat4(frameInParentMat);
  const swingY = desc.swingY ?? Math.PI / 4;
  const swingZ = desc.swingZ ?? Math.PI / 4;
  const twist = desc.twist ?? Math.PI / 6;
  return createGeneric6DofJoint({
    bodyA: parent.body,
    bodyB: child.body,
    frameInA: { position: pivotInParent, rotation: frameInParentRot },
    frameInB: { position: pivotInChild, rotation: frameInChildRot },
    angularLowerLimit: new Vec3(-twist, -swingY, -swingZ),
    angularUpperLimit: new Vec3(twist, swingY, swingZ),
    breakImpulse: desc.breakImpulse
  });
}
function transformPoint(m, p, out) {
  const d = m.data;
  const x = p.x, y = p.y, z = p.z;
  return out.set(
    x * d[0] + y * d[4] + z * d[8] + d[12],
    x * d[1] + y * d[5] + z * d[9] + d[13],
    x * d[2] + y * d[6] + z * d[10] + d[14]
  );
}
function transformVector(m, v, out) {
  const d = m.data;
  const x = v.x, y = v.y, z = v.z;
  return out.set(
    x * d[0] + y * d[4] + z * d[8],
    x * d[1] + y * d[5] + z * d[9],
    x * d[2] + y * d[6] + z * d[10]
  );
}
function quatFromAxisAngle(axis, radians, out) {
  const half = radians * 0.5;
  const s = Math.sin(half);
  return out.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(half));
}
function objectWorld(object, out) {
  object.updateWorldMatrix(true, false);
  return out.setFromArray(object.matrixWorld.elements);
}
function quatFromYTo(dir, out) {
  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;
  const lsq = dx * dx + dy * dy + dz * dz;
  if (lsq < 1e-10) {
    out.set(0, 0, 0, 1);
    return out;
  }
  const inv = 1 / Math.sqrt(lsq);
  const nx = dx * inv, ny = dy * inv, nz = dz * inv;
  const dot = ny;
  if (dot > 0.9999) {
    out.set(0, 0, 0, 1);
    return out;
  }
  if (dot < -0.9999) {
    out.set(1, 0, 0, 0);
    return out;
  }
  const ax = nz, ay = 0, az = -nx;
  const aLen = Math.sqrt(ax * ax + az * az);
  const axn = ax / aLen, ayn = ay, azn = az / aLen;
  const ang = Math.acos(dot);
  return quatFromAxisAngle(_vec4.set(axn, ayn, azn), ang, out);
}
var _vec1 = new Vec3();
var _vec2 = new Vec3();
var _vec3 = new Vec3();
var _vec4 = new Vec3();
var _detachLocal = new Vec3();
var _UNIT_SCALE = new Vec3(1, 1, 1);
var _localMat = new Mat4();
var _bodyWorld = new Mat4();
var _tPos = new Vector312();
var _tQuat = new Quaternion5();
var _dbgMat = new Mat4();
var _dbgInv = new Matrix45();
var _dbgIdentity = new Matrix45();
var _dbgLocal = Array.from({ length: 8 }, () => new Vec3());
var _dbgWorld = Array.from({ length: 8 }, () => new Vec3());
var _dbgCorner = Array.from({ length: 8 }, () => new Vector312());
var _BOX_EDGES = [
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  0,
  // bottom
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  4,
  // top
  0,
  4,
  1,
  5,
  2,
  6,
  3,
  7
  // verticals
];
var _zeroVec = new Vec3();
var _jmChildBody = new Mat4();
var _jmParentBody = new Mat4();
var _jmParentBodyInv = new Mat4();
var _jmAlign = new Mat4();
var _jmJointWorld = new Mat4();
var _jmFrameInParent = new Mat4();

// src/environment.ts
import { Euler as Euler3, MathUtils as MathUtils2 } from "three";

// src/loader/environment/lod-bundle.ts
import { Group as Group4, Matrix4 as Matrix46, Vector3 as Vector313 } from "three";
var BEHIND_PENALTY = 0.5;
var DISTANCE_SHRINK = 0.75;
var UNLOAD_AFTER_FRAMES = 100;
var REF_TAN_HALF_FOV = Math.tan(22.5 * Math.PI / 180);
var MAX_LOADS = 4;
var ENVIRONMENT_RENDER_ORDER = -1;
var _inverse = new Matrix46();
var _cameraPos = new Vector313();
var _cameraFwd = new Vector313();
var _tmp = new Vector313();
var LodBundle = class {
  /** Carries the bundle's transform; the splat drawing it is its child. */
  root = new Group4();
  coarseReady;
  _engine;
  _settings;
  _leaves;
  _files;
  _environmentFile;
  /** Per leaf: the level it should show now, and the level the drawn splat holds (-1: none). */
  _desired;
  _drawn;
  _distance;
  _rangeMin;
  _rangeMax;
  _drawnEnvironment = false;
  _splat;
  /** The splat being swapped in, drawing alongside {@link _splat} until its first sort lands. */
  _incoming = null;
  _loadsInFlight = 0;
  _coarsePinned;
  _coarseTimer = null;
  _resolveCoarse = null;
  _coarseOpenedFrame = false;
  _removeUpdater;
  _destroyed = false;
  constructor(engine, manifestUrl, manifest, settings) {
    this._engine = engine;
    this._settings = settings;
    this._files = manifest.filenames.map((name) => chunkFile(resolveUrl(name, manifestUrl)));
    this._environmentFile = manifest.environment ? chunkFile(resolveUrl(manifest.environment, manifestUrl)) : null;
    this._leaves = extractLeaves(manifest.tree, manifest.lodLevels, this._files.length, manifestUrl);
    const n = this._leaves.length;
    this._desired = new Int32Array(n).fill(-1);
    this._drawn = new Int32Array(n).fill(-1);
    this._distance = new Float32Array(n);
    this._splat = new Splat(engine, { packed: emptyPacked() });
    const coarsest = Math.max(0, manifest.lodLevels - 1);
    if (settings.fixedLodLevel !== void 0) {
      const level = Math.min(coarsest, Math.max(0, Math.round(settings.fixedLodLevel)));
      this._rangeMin = this._rangeMax = level;
      this._coarsePinned = false;
      this.coarseReady = Promise.resolve();
    } else {
      this._rangeMin = this._rangeMax = coarsest;
      this._coarsePinned = true;
      this.coarseReady = new Promise((resolve) => {
        this._resolveCoarse = resolve;
      });
    }
    this._removeUpdater = engine.addUpdater(() => this._update());
  }
  /** The splat drawing the bundle now: empty, and not in the scene, until its first chunks have arrived. */
  get splat() {
    return this._incoming ?? this._splat;
  }
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._removeUpdater();
    if (this._coarseTimer !== null) clearTimeout(this._coarseTimer);
    this._incoming?.destroy();
    this._incoming = null;
    this._splat.destroy();
    for (const f of this._files) f.packed = null;
    this.root.removeFromParent();
  }
  _update() {
    if (this._destroyed) return;
    if (this._coarseOpenedFrame) {
      this._coarseOpenedFrame = false;
      this._resolveCoarse?.();
      this._resolveCoarse = null;
    }
    this._finishSwap();
    this._chooseLevels();
    this._requestFiles();
    this._rebuildIfChanged();
    this._unloadIdleFiles();
    if (this._coarsePinned) this._watchCoarse();
  }
  /** Each leaf's level for this frame, from its distance to the camera. */
  _chooseLevels() {
    const camera = this._engine.camera;
    const { lodBaseDistance: base, lodMultiplier: mult } = this._settings;
    const span = this._rangeMax - this._rangeMin + 1;
    if (camera) this._evaluateDistances(camera);
    for (let i = 0; i < this._leaves.length; i++) {
      let band = span - 1;
      if (camera) {
        const d = this._distance[i];
        while (band > 0 && d < base * mult ** (this._rangeMin + band - 1)) band--;
      }
      this._desired[i] = levelForBand(this._leaves[i], this._rangeMin + band, this._rangeMin, this._rangeMax);
    }
  }
  /**
   * Distance from the camera to each leaf's box, in the bundle's local space,
   * scaled as PlayCanvas scales it: by the bundle's world scale, by the field
   * of view relative to 45 degrees (a narrower view sees farther, so detail
   * holds out longer), and up to 1.5x for a box behind the camera.
   */
  _evaluateDistances(camera) {
    this.root.updateWorldMatrix(true, false);
    _inverse.copy(this.root.matrixWorld).invert();
    _cameraPos.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inverse);
    camera.getWorldDirection(_cameraFwd).transformDirection(_inverse);
    let fovScale = 1;
    const perspective = camera;
    if (perspective.isPerspectiveCamera) {
      const tanHalfV = Math.tan(perspective.fov * Math.PI / 360) / perspective.zoom;
      const aspect = perspective.aspect > 0 && Number.isFinite(perspective.aspect) ? perspective.aspect : 1;
      fovScale = Math.min(tanHalfV, tanHalfV * aspect) / REF_TAN_HALF_FOV;
    }
    const scale = fovScale * this.root.getWorldScale(_tmp).x;
    for (let i = 0; i < this._leaves.length; i++) {
      const { min, max, excess } = this._leaves[i];
      const shrinkX = excess.x * DISTANCE_SHRINK, shrinkY = excess.y * DISTANCE_SHRINK, shrinkZ = excess.z * DISTANCE_SHRINK;
      const dx = clamp2(_cameraPos.x, min.x + shrinkX, max.x - shrinkX) - _cameraPos.x;
      const dy = clamp2(_cameraPos.y, min.y + shrinkY, max.y - shrinkY) - _cameraPos.y;
      const dz = clamp2(_cameraPos.z, min.z + shrinkZ, max.z - shrinkZ) - _cameraPos.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      let penalty = 1;
      if (d > 0.01) {
        const along = (_cameraFwd.x * dx + _cameraFwd.y * dy + _cameraFwd.z * dz) / d;
        if (along < 0) penalty = 1 - along * BEHIND_PENALTY;
      }
      this._distance[i] = d * penalty * scale;
    }
  }
  /** Start downloads for the chunks the chosen levels need: coarser levels first, then nearer leaves. */
  _requestFiles() {
    if (this._environmentFile) this._load(this._environmentFile, false);
    const wanted = [];
    for (let i = 0; i < this._leaves.length; i++) {
      const level = this._desired[i];
      if (level < 0) continue;
      const f = this._leaves[i].file[level];
      const file = this._files[f];
      file.idleFrames = 0;
      if (!file.packed && !file.loading && !file.failed) wanted.push({ file: f, level, distance: this._distance[i] });
    }
    wanted.sort((a, b) => b.level - a.level || a.distance - b.distance);
    for (const w of wanted) {
      if (this._loadsInFlight >= MAX_LOADS) break;
      this._load(this._files[w.file], true);
    }
  }
  _load(file, counted) {
    if (file.packed || file.loading || file.failed) return;
    file.loading = true;
    if (counted) this._loadsInFlight++;
    fetchSplatSource(file.url).then(({ packed }) => {
      if (!this._destroyed) file.packed = packed;
    }).catch((err) => {
      file.failed = true;
      console.error(`[Environment.loadLodBundle] chunk failed: ${file.url}`, err);
    }).finally(() => {
      file.loading = false;
      if (counted) this._loadsInFlight--;
    });
  }
  /**
   * What each leaf can draw this frame: its chosen level once that chunk is
   * in, else whatever it draws already, so a level change never opens a hole.
   * When that differs from what is drawn, build the splat that draws it.
   * One swap at a time: the next waits for the last one's first sort.
   */
  _rebuildIfChanged() {
    if (this._incoming) return;
    const n = this._leaves.length;
    const next = new Int32Array(n);
    let changed = false;
    for (let i = 0; i < n; i++) {
      const want = this._desired[i];
      const drawn = this._drawn[i];
      const leaf = this._leaves[i];
      next[i] = want >= 0 && this._files[leaf.file[want]].packed ? want : want < 0 ? -1 : drawn >= 0 && this._files[leaf.file[drawn]].packed ? drawn : -1;
      if (next[i] !== drawn) changed = true;
    }
    const environment = this._environmentFile?.packed != null;
    if (!changed && environment === this._drawnEnvironment) return;
    this._drawn.set(next);
    this._drawnEnvironment = environment;
    this._swapIn(this._composite(next, environment));
  }
  /** One splat set holding every leaf at its level in `levels`, plus the environment splat. */
  _composite(levels, environment) {
    const pieces = [];
    let total = 0;
    const lo = new Vector313(Infinity, Infinity, Infinity);
    const hi = new Vector313(-Infinity, -Infinity, -Infinity);
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i];
      if (level < 0) continue;
      const leaf = this._leaves[i];
      const packed = this._files[leaf.file[level]].packed;
      const offset = leaf.offset[level];
      const count = Math.max(0, Math.min(leaf.count[level], packed.numSplats - offset));
      if (count === 0) continue;
      pieces.push({ packed, offset, count });
      total += count;
      lo.min(leaf.min);
      hi.max(leaf.max);
    }
    const env = environment ? this._environmentFile.packed : null;
    if (env) {
      pieces.push({ packed: env, offset: 0, count: env.numSplats });
      total += env.numSplats;
      lo.min(_tmp.fromArray(env.boundsMin));
      hi.max(_tmp.fromArray(env.boundsMax));
    }
    if (total === 0) return emptyPacked();
    const { width: width2, height } = textureSizeFor(total);
    const texels = width2 * height;
    const out = {
      numSplats: total,
      width: width2,
      height,
      color: new Uint16Array(texels * 4),
      transformA: new Uint32Array(texels * 4),
      transformB: new Uint16Array(texels * 4),
      centers: new Float32Array(total * 3),
      boundsMin: [lo.x, lo.y, lo.z],
      boundsMax: [hi.x, hi.y, hi.z]
    };
    let at = 0;
    for (const { packed, offset, count } of pieces) {
      const end = offset + count;
      out.color.set(packed.color.subarray(offset * 4, end * 4), at * 4);
      out.transformA.set(packed.transformA.subarray(offset * 4, end * 4), at * 4);
      out.transformB.set(packed.transformB.subarray(offset * 4, end * 4), at * 4);
      out.centers.set(packed.centers.subarray(offset * 3, end * 3), at * 3);
      at += count;
    }
    return out;
  }
  _swapIn(packed) {
    const splat = new Splat(this._engine, { packed });
    const previous = this._splat;
    splat.tint.copy(previous.tint);
    splat.grade.copy(previous.grade);
    splat.effects.x = previous.effects.x;
    splat.minPixelSize = previous.minPixelSize;
    splat.antiAlias = previous.antiAlias;
    splat.depthWriteAlpha = previous.depthWriteAlpha;
    if (packed.numSplats === 0) {
      previous.destroy();
      this._splat = splat;
      return;
    }
    splat.object3D.name = this.root.name;
    splat.object3D.renderOrder = ENVIRONMENT_RENDER_ORDER;
    this.root.add(splat.object3D);
    this._incoming = splat;
  }
  /** Retire the old splat once the incoming one draws a sorted frame. */
  _finishSwap() {
    const incoming = this._incoming;
    if (!incoming || incoming.object3D.sortPending) return;
    this._splat.destroy();
    this._splat = incoming;
    this._incoming = null;
  }
  _unloadIdleFiles() {
    const inUse = /* @__PURE__ */ new Set();
    for (let i = 0; i < this._leaves.length; i++) {
      if (this._drawn[i] >= 0) inUse.add(this._leaves[i].file[this._drawn[i]]);
    }
    for (let f = 0; f < this._files.length; f++) {
      const file = this._files[f];
      if (!file.packed || inUse.has(f)) continue;
      if (++file.idleFrames > UNLOAD_AFTER_FRAMES) file.packed = null;
    }
  }
  /**
   * While pinned to the coarsest level: open the full range once every leaf
   * draws it, or once the stall guard fires. The guard is armed by the first
   * frame, not at load - nothing streams until frames run, and a game may
   * show a menu for a while first - and pushed back while chunks are still
   * arriving, so a slow connection streaming steadily is not a stall.
   */
  _watchCoarse() {
    if (this._loadsInFlight > 0 || this._coarseTimer === null) {
      if (this._coarseTimer !== null) clearTimeout(this._coarseTimer);
      this._coarseTimer = setTimeout(() => this._openRange(), this._settings.coarseTimeoutMs);
    }
    const env = this._environmentFile;
    const complete = !this._incoming && this._splat.numSplats > 0 && (!env || env.failed || this._drawnEnvironment) && this._leaves.every((_leaf, i) => this._desired[i] < 0 || this._drawn[i] === this._desired[i]);
    if (complete && !this._splat.object3D.sortPending) this._openRange();
  }
  _openRange() {
    if (!this._coarsePinned || this._destroyed) return;
    this._coarsePinned = false;
    if (this._coarseTimer !== null) clearTimeout(this._coarseTimer);
    this._coarseTimer = null;
    this._rangeMin = 0;
    this._coarseOpenedFrame = true;
  }
};
function emptyPacked() {
  return {
    numSplats: 0,
    width: 1,
    height: 1,
    color: new Uint16Array(4),
    transformA: new Uint32Array(4),
    transformB: new Uint16Array(4),
    centers: new Float32Array(0),
    boundsMin: [0, 0, 0],
    boundsMax: [0, 0, 0]
  };
}
function chunkFile(url) {
  return { url, packed: null, loading: false, failed: false, idleFrames: 0 };
}
function clamp2(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function levelForBand(leaf, band, rangeMin, rangeMax) {
  let coarsest = -1;
  for (let l = rangeMax; l >= rangeMin; l--) {
    if (leaf.count[l] > 0) {
      coarsest = l;
      break;
    }
  }
  if (coarsest < 0 || band > coarsest) return -1;
  if (leaf.count[band] > 0) return band;
  for (let l = band - 1; l >= rangeMin; l--) if (leaf.count[l] > 0) return l;
  for (let l = band + 1; l <= coarsest; l++) if (leaf.count[l] > 0) return l;
  return -1;
}
function extractLeaves(tree, lodLevels, numFiles, url) {
  const leaves = [];
  const index = (v, what, below = Infinity) => {
    if (Number.isInteger(v) && v >= 0 && v < below) return v;
    throw new Error(`[Environment.loadLodBundle] bad ${what} ${String(v)} in ${url}`);
  };
  const walk = (node) => {
    if (node.lods) {
      const file = new Int32Array(lodLevels).fill(-1);
      const offset = new Int32Array(lodLevels);
      const count = new Int32Array(lodLevels);
      for (let l = 0; l < lodLevels; l++) {
        const lod = node.lods[String(l)];
        if (!lod || !(lod.count > 0)) continue;
        file[l] = index(lod.file, "file index", numFiles);
        offset[l] = index(lod.offset ?? 0, "offset", 2 ** 31);
        count[l] = index(lod.count, "count", 2 ** 31);
      }
      leaves.push({
        file,
        offset,
        count,
        min: new Vector313().fromArray(node.bound.min),
        max: new Vector313().fromArray(node.bound.max),
        excess: new Vector313()
      });
    } else {
      for (const child of node.children ?? []) walk(child);
    }
  };
  walk(tree);
  for (const axis of ["x", "y", "z"]) {
    const half = leaves.map((leaf) => (leaf.max[axis] - leaf.min[axis]) * 0.5);
    const typical = Float32Array.from(half).sort()[half.length >> 1] ?? 0;
    leaves.forEach((leaf, i) => {
      leaf.excess[axis] = Math.max(0, half[i] - typical);
    });
  }
  return leaves;
}

// src/environment.ts
var ENVIRONMENT_RENDER_ORDER2 = -1;
var _euler2 = new Euler3();
function applyTransform(object, opts, extraXDegrees = 0) {
  if (opts?.position) object.position.set(opts.position.x, opts.position.y, opts.position.z);
  const rotation = opts?.rotation ?? { x: 0, y: 0, z: 0 };
  if (opts?.rotation || extraXDegrees) {
    object.quaternion.setFromEuler(_euler2.set(
      (rotation.x + extraXDegrees) * MathUtils2.DEG2RAD,
      rotation.y * MathUtils2.DEG2RAD,
      rotation.z * MathUtils2.DEG2RAD,
      "ZYX"
    ));
  }
  if (opts?.scale !== void 0) object.scale.setScalar(opts.scale);
}
var Environment = class _Environment {
  /**
   * The three.js object for the environment. Transform it like any other.
   * For a single file it is the {@link SplatMesh} itself; for a LOD bundle, a
   * group whose child is whichever splat holds the levels drawn now.
   */
  object3D;
  /**
   * Resolves once the coarsest LOD level has streamed in and the full LOD
   * range is open (or the stall guard gave up waiting), one frame after that
   * frame was drawn. Already resolved for an environment without LOD levels.
   * For a gate that needs the map visible first ("put the player in").
   *
   * Frames here are {@link SplatEngine.update} calls: a bundle streams only
   * while the engine is being updated.
   */
  coarseReady;
  _splat;
  _lod;
  constructor(object3D, splat, lod) {
    this.object3D = object3D;
    this._splat = splat;
    this._lod = lod;
    this.coarseReady = lod ? lod.coarseReady : Promise.resolve();
  }
  /**
   * The splat that draws the environment - for render options, tint and
   * grade. For a LOD bundle, the one drawing it now: replaced as levels
   * change, with the options set on it carried over to its successor, and
   * empty until the first chunks have arrived.
   */
  get splat() {
    return this._lod ? this._lod.splat : this._splat;
  }
  /** {@link object3D} under the PlayCanvas build's name. Hide it with `visible`, not `enabled`. */
  get entity() {
    return this.object3D;
  }
  /**
   * Fetch, decode and add an environment splat.
   *
   * Reads 3D Gaussian Splatting `.ply` (uncompressed, or PlayCanvas's
   * `.compressed.ply`), `.spz` (versions 1 to 4), and SOG (a `.sog` bundle or
   * an unbundled `meta.json`). The format is
   * told by the file name: pass `filename` when the URL does not end in one.
   * `.spz` and SOG decode in a worker.
   *
   * @param url - Location of the splat file.
   * @throws {EngineDisposedError} If `engine` is disposed before or while the file loads.
   */
  static async load(engine, url, opts) {
    if (engine.destroyed) throw new EngineDisposedError("Environment.load");
    const fname = opts?.filename ?? fileNameOf(url);
    if (!splatFormatOf(fname)) {
      throw new Error(
        `[Environment.load] unsupported environment format '${fname}'; expected .ply, .spz, .sog or a SOG meta.json`
      );
    }
    const source = await fetchSplatSource(url, fname);
    if (engine.destroyed) throw new EngineDisposedError("Environment.load");
    const splat = new Splat(engine, source);
    const object = splat.object3D;
    object.name = opts?.name ?? fname.replace(/\.\w+$/, "");
    object.renderOrder = ENVIRONMENT_RENDER_ORDER2;
    applyTransform(object, opts);
    engine.contentRoot.add(object);
    return new _Environment(object, splat, null);
  }
  /**
   * Load a streaming LOD bundle - a `lod-meta.json` octree manifest over SOG
   * chunks, as splat-transform writes it - and add it to the engine.
   *
   * Unlike {@link load}, the splats are not one file: each octree leaf picks
   * a detail level by its distance from {@link SplatEngine.camera} every
   * {@link SplatEngine.update}, and the chunks those levels live in are
   * fetched as they are needed. The promise resolves once the manifest is in;
   * streaming then proceeds in the background, coarsest level first, the full
   * range opening once it is drawn (see {@link coarseReady}). Without a
   * camera the bundle stays at its coarsest level.
   *
   * @param url - Location of the `lod-meta.json`. Chunk paths in it are relative to it.
   * @throws {EngineDisposedError} If `engine` is disposed before or while the manifest loads.
   */
  static async loadLodBundle(engine, url, opts) {
    if (engine.destroyed) throw new EngineDisposedError("Environment.loadLodBundle");
    const res = await cachedFetch(url);
    if (!res.ok) throw new Error(`[Environment.loadLodBundle] fetch failed (${res.status}): ${url}`);
    const manifest = await res.json();
    if (engine.destroyed) throw new EngineDisposedError("Environment.loadLodBundle");
    if (!(manifest.lodLevels > 0) || !Array.isArray(manifest.filenames) || !manifest.tree) {
      throw new Error(`[Environment.loadLodBundle] not a LOD bundle manifest: ${url}`);
    }
    const lod = new LodBundle(engine, url, manifest, {
      // PlayCanvas's own floors for the two, which its gsplat component applies.
      lodBaseDistance: Math.max(0.1, opts?.lodBaseDistance ?? 8),
      lodMultiplier: Math.max(1.2, opts?.lodMultiplier ?? 3),
      coarseTimeoutMs: opts?.coarseTimeoutMs ?? 8e3,
      fixedLodLevel: opts?.fixedLodLevel
    });
    lod.root.name = opts?.name ?? "lod_environment";
    applyTransform(lod.root, opts, 180);
    engine.contentRoot.add(lod.root);
    return new _Environment(lod.root, null, lod);
  }
  /** Remove the environment and release its GPU resources. A LOD bundle stops streaming. */
  destroy() {
    this._lod?.destroy();
    this._splat?.destroy();
  }
};

// src/three/spz-loader.ts
import { FileLoader as FileLoader2, Loader as Loader2 } from "three";
var SplatSPZLoader = class extends Loader2 {
  /**
   * The engine loaded meshes belong to: the lights they respond to. Leave
   * unset to use {@link SplatEngine.shared}.
   */
  engine = null;
  constructor(manager) {
    super(manager);
  }
  setEngine(engine) {
    this.engine = engine;
    return this;
  }
  /** Decode bytes already in memory. `name` labels the mesh; for a loaded file it is the file's base name. */
  async parseAsync(data, name = "splat") {
    const packed = await decodeSpz(new Uint8Array(data));
    const splat = new Splat(this.engine ?? SplatEngine.shared, { packed });
    const mesh = splat.object3D;
    mesh.name = name;
    mesh.renderOrder = -1;
    return mesh;
  }
  load(url, onLoad, onProgress, onError) {
    const loader = new FileLoader2(this.manager);
    loader.setPath(this.path);
    loader.setResponseType("arraybuffer");
    loader.setRequestHeader(this.requestHeader);
    loader.setWithCredentials(this.withCredentials);
    loader.load(
      url,
      (data) => {
        const name = (url.split(/[?#]/)[0].split("/").pop() ?? "").replace(/\.\w+$/, "");
        this.parseAsync(data, name).then(onLoad, (error) => {
          if (onError) onError(error);
          else console.error(error);
          this.manager.itemError(url);
        });
      },
      onProgress,
      onError
    );
  }
};

// src/three/sog-loader.ts
import { FileLoader as FileLoader3, Loader as Loader3 } from "three";
function isMetaJson(url) {
  return url.split(/[?#]/)[0].toLowerCase().endsWith("meta.json");
}
function meshName(url) {
  const parts = url.split(/[?#]/)[0].split("/").filter(Boolean);
  const file = parts.pop() ?? "";
  if (isMetaJson(file) && parts.length > 0) return parts.pop();
  return file.replace(/\.\w+$/, "") || "splat";
}
var SplatSOGLoader = class extends Loader3 {
  /**
   * The engine loaded meshes belong to: the lights they respond to. Leave
   * unset to use {@link SplatEngine.shared}.
   */
  engine = null;
  constructor(manager) {
    super(manager);
  }
  setEngine(engine) {
    this.engine = engine;
    return this;
  }
  /**
   * Decode a `.sog` bundle already in memory. `name` labels the mesh; for a
   * loaded file it is the file's base name. An unbundled `meta.json` cannot
   * be parsed this way, since its images are separate files: {@link load} it.
   */
  async parseAsync(data, name = "splat") {
    return this._toMesh(await decodeSogBundle(new Uint8Array(data)), name);
  }
  load(url, onLoad, onProgress, onError) {
    const fail2 = (error) => {
      if (onError) onError(error);
      else console.error(error);
      this.manager.itemError(url);
    };
    if (isMetaJson(url)) {
      this._loadMeta(url, onProgress).then(onLoad, (error) => {
        if (onError) onError(error);
        else console.error(error);
      });
      return;
    }
    const loader = this._fileLoader("arraybuffer");
    loader.setPath(this.path);
    loader.load(
      url,
      (data) => {
        this.parseAsync(data, meshName(this.path + url)).then(onLoad, fail2);
      },
      onProgress,
      onError
    );
  }
  async _loadMeta(url, onProgress) {
    const metaLoader = this._fileLoader("json");
    metaLoader.setPath(this.path);
    const meta = await metaLoader.loadAsync(url, onProgress);
    const base = this.path + url;
    const imageLoader = this._fileLoader("arraybuffer");
    const images = await Promise.all(
      imageFiles(meta).map(async (file) => new Uint8Array(await imageLoader.loadAsync(resolveUrl(file, base))))
    );
    try {
      return this._toMesh(await decodeImages(meta, images), meshName(base));
    } catch (error) {
      this.manager.itemError(url);
      throw error;
    }
  }
  /** A `FileLoader` carrying this loader's manager, headers and credentials mode. */
  _fileLoader(responseType) {
    const loader = new FileLoader3(this.manager);
    loader.setResponseType(responseType);
    loader.setRequestHeader(this.requestHeader);
    loader.setWithCredentials(this.withCredentials);
    return loader;
  }
  _toMesh(packed, name) {
    const splat = new Splat(this.engine ?? SplatEngine.shared, { packed });
    const mesh = splat.object3D;
    mesh.name = name;
    mesh.renderOrder = -1;
    return mesh;
  }
};

// src/lighting/sun-light.ts
import { Color as Color5, Vector3 as Vector314 } from "three";

// src/lighting/color.ts
function parseHex(css) {
  const hex = css.replace("#", "");
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;
  return [r, g, b];
}
function applyHexTo(color, css) {
  const [r, g, b] = parseHex(css);
  color.r = r;
  color.g = g;
  color.b = b;
}
function rawColor(color, r, g, b) {
  color.r = r;
  color.g = g;
  color.b = b;
  return color;
}

// src/lighting/sun-light.ts
var SunLight = class _SunLight {
  azimuth = 30;
  elevation = 60;
  /** Raw component values; not colour-managed. */
  color = rawColor(new Color5(), 1, 0.95, 0.85);
  intensity = 1;
  enabled = true;
  /** Unit vector pointing from the scene toward the sun. */
  lightDir(out = new Vector314()) {
    const azRad = this.azimuth * Math.PI / 180;
    const elRad = this.elevation * Math.PI / 180;
    const ce = Math.cos(elRad);
    return out.set(ce * Math.sin(azRad), Math.sin(elRad), ce * Math.cos(azRad));
  }
  /** Create a sun and make it the engine's sun. */
  static create(engine, opts) {
    const sun = new _SunLight();
    if (opts?.azimuth !== void 0) sun.azimuth = opts.azimuth;
    if (opts?.elevation !== void 0) sun.elevation = opts.elevation;
    if (opts?.color !== void 0) applyHexTo(sun.color, opts.color);
    if (opts?.intensity !== void 0) sun.intensity = opts.intensity;
    if (opts?.enabled !== void 0) sun.enabled = opts.enabled;
    engine.lighting.sun = sun;
    return sun;
  }
};

// src/lighting/sky-light.ts
import { Color as Color6 } from "three";
var SkyLight = class _SkyLight {
  /** Raw component values; not colour-managed. */
  color = rawColor(new Color6(), 0.55, 0.62, 0.78);
  intensity = 0.35;
  enabled = true;
  /** Create a sky light and make it the engine's sky. */
  static create(engine, opts) {
    const sky = new _SkyLight();
    if (opts?.color !== void 0) applyHexTo(sky.color, opts.color);
    if (opts?.intensity !== void 0) sky.intensity = opts.intensity;
    if (opts?.enabled !== void 0) sky.enabled = opts.enabled;
    engine.lighting.sky = sky;
    return sky;
  }
};

// src/lighting/point-light.ts
import { Color as Color7, Vector3 as Vector315 } from "three";
var PointLight = class _PointLight {
  /** World-space position. */
  position = new Vector315();
  /** Raw component values; not colour-managed. */
  color = rawColor(new Color7(), 1, 1, 1);
  intensity = 1;
  range = 5;
  enabled = true;
  _engine = null;
  /** @internal */
  _attach(engine) {
    this._engine = engine;
  }
  /** Remove this light from its engine. After calling, the light stops contributing. */
  destroy() {
    const engine = this._engine;
    if (!engine) return;
    const i = engine.lighting.points.indexOf(this);
    if (i >= 0) engine.lighting.points.splice(i, 1);
    this._engine = null;
  }
  /** Create a point light and register it on the engine's lighting registry. */
  static create(engine, opts) {
    const light = new _PointLight();
    if (opts?.position) light.position.set(opts.position.x, opts.position.y, opts.position.z);
    if (opts?.color !== void 0) applyHexTo(light.color, opts.color);
    if (opts?.intensity !== void 0) light.intensity = opts.intensity;
    if (opts?.range !== void 0) light.range = opts.range;
    if (opts?.enabled !== void 0) light.enabled = opts.enabled;
    light._attach(engine);
    engine.lighting.points.push(light);
    return light;
  }
};

// src/effects/vfx/pool.ts
var VfxPool = class {
  _entries;
  _prefab;
  _scratchPos = { x: 0, y: 0, z: 0 };
  constructor(prefab, scene, root, size) {
    this._prefab = prefab;
    this._entries = Array.from({ length: size }, () => ({
      instance: prefab.create(scene, root),
      active: false
    }));
  }
  /**
   * Activate an effect at `pos`. If no free slot exists, the oldest slot
   * (index 0) is force-recycled.
   */
  spawn(pos, opts) {
    const entry = this._entries.find((e) => !e.active) ?? this._entries[0];
    if (entry.active) entry.instance.reset();
    entry.active = true;
    if (opts?.scale !== void 0) entry.instance.setScale(opts.scale);
    if (opts?.color && entry.instance.setColor) entry.instance.setColor(opts.color);
    if (opts?.rotation && entry.instance.setRotation) {
      entry.instance.setRotation(opts.rotation.x ?? 0, opts.rotation.y ?? 0, opts.rotation.z ?? 0);
    }
    const o = opts?.offset;
    let sp = pos;
    if (o) {
      const s = this._scratchPos;
      s.x = pos.x + (o.x ?? 0);
      s.y = pos.y + (o.y ?? 0);
      s.z = pos.z + (o.z ?? 0);
      sp = s;
    }
    entry.instance.spawn(sp);
  }
  /** Advance all active effects. Call once per frame. */
  update(dt) {
    for (const entry of this._entries) {
      if (!entry.active) continue;
      const finished = entry.instance.update(dt);
      if (finished) {
        entry.active = false;
        entry.instance.reset();
      }
    }
  }
  /** Dispose all instances and the prefab's shared GPU resources. */
  destroy() {
    for (const entry of this._entries) entry.instance.dispose();
    this._prefab.dispose?.();
  }
};

// src/effects/vfx/json-vfx-prefab.ts
import { Group as Group5, Vector3 as Vector319 } from "three";

// src/effects/vfx/layers/mesh.ts
import {
  BufferGeometry as BufferGeometry5,
  Color as Color9,
  Float32BufferAttribute,
  Mesh as Mesh4,
  MeshBasicMaterial as MeshBasicMaterial2,
  Quaternion as Quaternion7,
  Vector3 as Vector317
} from "three";

// src/effects/vfx/layers/shared.ts
import {
  AddEquation as AddEquation2,
  CustomBlending as CustomBlending3,
  DoubleSide as DoubleSide2,
  Euler as Euler4,
  FrontSide,
  Matrix4 as Matrix47,
  NormalBlending as NormalBlending2,
  OneFactor as OneFactor3,
  Quaternion as Quaternion6,
  SRGBColorSpace as SRGBColorSpace3,
  Vector3 as Vector316
} from "three";
function lerpCurve(keys, t) {
  if (!keys || keys.length === 0) return 1;
  if (keys.length === 1) return keys[0][1];
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f;
    }
  }
  return keys[keys.length - 1][1];
}
function lerpColorCurve(keys, t, out) {
  if (!keys || keys.length === 0) return;
  const set = (r, g, b) => {
    out.r = r;
    out.g = g;
    out.b = b;
  };
  if (keys.length === 1) {
    set(keys[0][1], keys[0][2], keys[0][3]);
    return;
  }
  if (t <= keys[0][0]) {
    set(keys[0][1], keys[0][2], keys[0][3]);
    return;
  }
  const last = keys[keys.length - 1];
  if (t >= last[0]) {
    set(last[1], last[2], last[3]);
    return;
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const f = (t - a[0]) / (b[0] - a[0]);
      set(
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
        a[3] + (b[3] - a[3]) * f
      );
      return;
    }
  }
}
var _euler3 = new Euler4();
var DEG = Math.PI / 180;
function quatFromEulerDeg(xDeg, yDeg, zDeg, out) {
  return out.setFromEuler(_euler3.set(xDeg * DEG, yDeg * DEG, zDeg * DEG, "ZYX"));
}
var _right = new Vector316();
var _up = new Vector316();
var _dir = new Vector316();
var _basis = new Matrix47();
function quatFromForward(dir, out = new Quaternion6()) {
  const d = _dir.copy(dir).normalize();
  if (Math.abs(d.y) < 0.99) _up.set(0, 1, 0);
  else _up.set(1, 0, 0);
  _right.crossVectors(_up, d).normalize();
  _up.crossVectors(d, _right).normalize();
  return out.setFromRotationMatrix(_basis.makeBasis(_right, _up, d));
}
function setEmissive(out, rgb, intensity) {
  return out.setRGB(rgb[0] * intensity, rgb[1] * intensity, rgb[2] * intensity, SRGBColorSpace3);
}
function applyBlend(material, additive) {
  material.transparent = true;
  if (additive) {
    material.blending = CustomBlending3;
    material.blendEquation = AddEquation2;
    material.blendSrc = OneFactor3;
    material.blendDst = OneFactor3;
  } else {
    material.blending = NormalBlending2;
  }
}
function applyCull(material, cullBack) {
  material.side = cullBack ? FrontSide : DoubleSide2;
  material.forceSinglePass = true;
}

// src/effects/vfx/layers/mesh.ts
function makeGeometry(positions, normals, indices, uvs) {
  const geometry = new BufferGeometry5();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  if (uvs) geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
function buildVfxSphereMesh(lat = 10, lon = 14) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i <= lat; i++) {
    const theta = i / lat * Math.PI;
    for (let j = 0; j <= lon; j++) {
      const phi = j / lon * Math.PI * 2;
      const nx = Math.sin(theta) * Math.cos(phi);
      const ny = Math.cos(theta);
      const nz = Math.sin(theta) * Math.sin(phi);
      positions.push(nx, ny, nz);
      normals.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * (lon + 1) + j;
      const b = a + lon + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return makeGeometry(positions, normals, indices);
}
function buildVfxRingMesh(innerRatio = 0.62, segments = 20) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    positions.push(cos, 0, sin);
    normals.push(0, 1, 0);
    positions.push(innerRatio * cos, 0, innerRatio * sin);
    normals.push(0, 1, 0);
  }
  for (let i = 0; i < segments; i++) {
    const o0 = i * 2;
    const o1 = o0 + 2;
    const i0 = o0 + 1;
    const i1 = o1 + 1;
    indices.push(o0, o1, i0);
    indices.push(o1, i1, i0);
  }
  return makeGeometry(positions, normals, indices);
}
function buildVfxSpikeMesh() {
  const BZ = 0.18;
  const BR = 0.5;
  const positions = [
    0,
    0,
    0,
    BR,
    0,
    BZ,
    0,
    BR,
    BZ,
    -BR,
    0,
    BZ,
    0,
    -BR,
    BZ,
    0,
    0,
    1
  ];
  const normals = [
    0,
    0,
    -1,
    1,
    0,
    0,
    0,
    1,
    0,
    -1,
    0,
    0,
    0,
    -1,
    0,
    0,
    0,
    1
  ];
  const indices = [
    0,
    2,
    1,
    0,
    3,
    2,
    0,
    4,
    3,
    0,
    1,
    4,
    5,
    1,
    2,
    5,
    2,
    3,
    5,
    3,
    4,
    5,
    4,
    1
  ];
  return makeGeometry(positions, normals, indices);
}
function buildVfxQuadMesh() {
  const h = 0.5;
  const positions = [
    -h,
    -h,
    0,
    h,
    -h,
    0,
    h,
    h,
    0,
    -h,
    h,
    0
  ];
  const normals = [
    0,
    0,
    1,
    0,
    0,
    1,
    0,
    0,
    1,
    0,
    0,
    1
  ];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  const indices = [0, 1, 2, 0, 2, 3];
  return makeGeometry(positions, normals, indices, uvs);
}
var _meshCache = /* @__PURE__ */ new Map();
function getVfxMesh(shape, opts = {}) {
  const key = `${shape}_${opts.innerRatio ?? 0.62}_${opts.segments ?? 12}`;
  let mesh = _meshCache.get(key);
  if (!mesh) {
    switch (shape) {
      case "sphere":
        mesh = buildVfxSphereMesh(opts.segments ?? 10, opts.segments ?? 14);
        break;
      case "ring":
        mesh = buildVfxRingMesh(opts.innerRatio ?? 0.62, opts.segments ?? 20);
        break;
      case "spike":
        mesh = buildVfxSpikeMesh();
        break;
      case "quad":
        mesh = buildVfxQuadMesh();
        break;
      default:
        mesh = buildVfxSphereMesh();
        break;
    }
    _meshCache.set(key, mesh);
  }
  return mesh;
}
function generateDirections(inst) {
  if (!inst || inst.pattern === "single") return [new Vector317(0, 0, 1)];
  const dirs = [];
  const n = Math.max(1, inst.count);
  if (inst.pattern === "uniform-circle") {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      dirs.push(new Vector317(Math.cos(a), Math.sin(a), 0));
    }
    return dirs;
  }
  if (inst.pattern === "uniform-sphere") {
    const phi = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - i / Math.max(1, n - 1) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = phi * i;
      dirs.push(new Vector317(Math.cos(th) * r, y, Math.sin(th) * r));
    }
    return dirs;
  }
  if (inst.pattern === "custom" && inst.customDirections) {
    for (const [x, y, z] of inst.customDirections) {
      dirs.push(new Vector317(x, y, z).normalize());
    }
    return dirs;
  }
  return [new Vector317(0, 0, 1)];
}
var _spin = new Quaternion7();
var SPIN_STEP = 1 / 60;
var MeshLayerInstance = class {
  _layer;
  _meshes;
  _materials;
  _baseColor;
  _rgb = [0, 0, 0];
  constructor(layer, meshes, materials) {
    this._layer = layer;
    this._meshes = meshes;
    this._materials = materials;
    this._baseColor = { r: layer.color[0], g: layer.color[1], b: layer.color[2] };
  }
  spawn(_pos3) {
  }
  update(ctx) {
    const layer = this._layer;
    if (!layer.enabled || !ctx.alive) {
      for (const m of this._meshes) m.visible = false;
      return;
    }
    const nt = ctx.layerDuration > 0 ? ctx.t / ctx.layerDuration : 0;
    let s = (layer.scale ?? 1) * lerpCurve(layer.scaleKeys ?? [[0, 1]], nt);
    let o = lerpCurve(layer.opacityKeys ?? [[0, layer.opacity]], nt);
    const ext = lerpCurve(layer.extensionKeys ?? [[0, 1]], nt);
    if (layer.scalePulse) {
      const p = layer.scalePulse;
      s *= 1 + p.amplitude * Math.sin(ctx.elapsed * p.frequency * Math.PI * 2 + (p.offset ?? 0));
    }
    if (layer.opacityPulse) {
      const p = layer.opacityPulse;
      o *= 1 + p.amplitude * Math.sin(ctx.elapsed * p.frequency * Math.PI * 2 + (p.offset ?? 0));
    }
    const rotSpeed = layer.rotationSpeed;
    const spinning = !!rotSpeed && (rotSpeed[0] !== 0 || rotSpeed[1] !== 0 || rotSpeed[2] !== 0);
    if (spinning) quatFromEulerDeg(rotSpeed[0] * SPIN_STEP, rotSpeed[1] * SPIN_STEP, rotSpeed[2] * SPIN_STEP, _spin);
    if (layer.colorKeys && layer.colorKeys.length > 0) {
      lerpColorCurve(layer.colorKeys, nt, this._baseColor);
      this._rgb[0] = this._baseColor.r;
      this._rgb[1] = this._baseColor.g;
      this._rgb[2] = this._baseColor.b;
    }
    for (let i = 0; i < this._meshes.length; i++) {
      const mesh = this._meshes[i];
      const mat = this._materials[i];
      mesh.visible = true;
      if (layer.shape === "spike") {
        const len = (layer.length ?? 0.55) * ext;
        const w = (layer.width ?? 0.038) * s;
        mesh.scale.set(w, w, len);
      } else if (layer.shape === "ring") {
        const r = (layer.radius ?? 0.3) * s;
        mesh.scale.set(r, r, r);
      } else {
        const r = (layer.radius ?? 0.2) * s;
        mesh.scale.set(r, r, r);
      }
      if (spinning) mesh.quaternion.multiply(_spin);
      if (layer.colorKeys && layer.colorKeys.length > 0) {
        setEmissive(mat.color, this._rgb, layer.emissiveIntensity ?? 1);
      }
      mat.opacity = o;
    }
  }
  reset() {
    for (const m of this._meshes) m.visible = false;
    for (const m of this._materials) m.opacity = 0;
  }
  dispose() {
    for (const m of this._materials) m.dispose();
  }
};
var MeshLayerRenderer = class {
  type = "mesh";
  build(layer, ctx) {
    const geometry = getVfxMesh(layer.shape, {
      innerRatio: layer.innerRatio,
      segments: layer.segments
    });
    const dirs = generateDirections(layer.instancing);
    const meshes = [];
    const materials = [];
    for (let d = 0; d < dirs.length; d++) {
      const mat = makeMeshMaterial(layer);
      const mesh = new Mesh4(geometry, mat);
      mesh.name = `vfx_mesh_${layer.id}_${d}`;
      if (layer.instancing && layer.instancing.pattern !== "single") {
        quatFromForward(dirs[d], mesh.quaternion);
      } else {
        const [rx, ry, rz] = layer.rotation ?? [0, 0, 0];
        quatFromEulerDeg(rx, ry, rz, mesh.quaternion);
      }
      const [px, py, pz] = layer.positionOffset ?? [0, 0, 0];
      mesh.position.set(px, py, pz);
      ctx.parent.add(mesh);
      meshes.push(mesh);
      materials.push(mat);
    }
    return new MeshLayerInstance(layer, meshes, materials);
  }
};
function makeMeshMaterial(layer) {
  const mat = new MeshBasicMaterial2({
    color: setEmissive(new Color9(), layer.color, layer.emissiveIntensity ?? 1),
    depthTest: layer.depthTest ?? false,
    depthWrite: layer.depthWrite ?? false,
    opacity: layer.opacity ?? 0.8
  });
  applyBlend(mat, layer.blendMode === "additive");
  applyCull(mat, !!layer.cullFace);
  return mat;
}
function buildVfxTrailMesh(parent, shape, color, emissiveIntensity, blendMode, radius, name) {
  const geometry = getVfxMesh(shape, { innerRatio: 0.62, segments: 10 });
  const mat = new MeshBasicMaterial2({
    color: setEmissive(new Color9(), color, emissiveIntensity),
    depthTest: false,
    depthWrite: false,
    opacity: 0
  });
  applyBlend(mat, blendMode === "additive");
  applyCull(mat, false);
  const mesh = new Mesh4(geometry, mat);
  mesh.name = name;
  mesh.scale.setScalar(radius);
  parent.add(mesh);
  return { mesh, mat };
}

// src/effects/vfx/layers/particle.ts
import {
  AddEquation as AddEquation3,
  BufferAttribute as BufferAttribute5,
  BufferGeometry as BufferGeometry6,
  ClampToEdgeWrapping as ClampToEdgeWrapping5,
  CustomBlending as CustomBlending4,
  DataTexture as DataTexture4,
  DoubleSide as DoubleSide3,
  DynamicDrawUsage as DynamicDrawUsage2,
  LinearFilter as LinearFilter2,
  Matrix3 as Matrix32,
  Matrix4 as Matrix48,
  Mesh as Mesh5,
  MeshBasicMaterial as MeshBasicMaterial3,
  NormalBlending as NormalBlending3,
  Object3D as Object3D5,
  OneFactor as OneFactor4,
  Quaternion as Quaternion8,
  SrcAlphaFactor,
  SRGBColorSpace as SRGBColorSpace4,
  Color as Color10,
  Vector3 as Vector318
} from "three";
var PRECISION = 32;
var FIXED_STEP = 1 / 60;
var MAX_SUB_STEPS = 10;
function evalCurve(keys, time) {
  const n = keys.length;
  if (n === 0) return 0;
  if (time < keys[0][0]) return keys[0][1];
  if (time >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (time >= keys[i + 1][0]) i++;
  const span = keys[i + 1][0] - keys[i][0];
  const t = span > 0 ? (time - keys[i][0]) / span : 0;
  return keys[i][1] + (keys[i + 1][1] - keys[i][1]) * (t * t * (3 - 2 * t));
}
function quantize(keys) {
  const out = new Float32Array(PRECISION);
  for (let i = 0; i < PRECISION; i++) out[i] = evalCurve(keys, i / (PRECISION - 1));
  return out;
}
function sortedKeys(points) {
  return [...points].sort((a, b) => a[0] - b[0]).map(([t, v]) => [t, v]);
}
var constant = (v) => [[0, v]];
function nearestPair(nlife) {
  const x = nlife * PRECISION;
  const i0 = Math.min(Math.floor(x), PRECISION - 1);
  return [i0, Math.min(i0 + 1, PRECISION - 1), x - Math.floor(x)];
}
var _dotTextures = /* @__PURE__ */ new Map();
function dotTexture(alphaPower) {
  const cached = _dotTextures.get(alphaPower);
  if (cached) return cached;
  const res = 16;
  const center = res * 0.5 + 0.5;
  const data = new Uint8Array(res * res * 4);
  const sat = (x) => Math.max(0, Math.min(1, x));
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const gx = x + 1 - center;
      const gy = y + 1 - center;
      const c = sat(1 - sat(Math.sqrt(gx * gx + gy * gy) / res) - 0.5);
      const p = (y * res + x) * 4;
      data[p] = data[p + 1] = data[p + 2] = 255;
      data[p + 3] = Math.round(Math.pow(Math.floor(c * 255) / 255, alphaPower) * 255);
    }
  }
  const tex = new DataTexture4(data, res, res);
  tex.minFilter = LinearFilter2;
  tex.magFilter = LinearFilter2;
  tex.wrapS = ClampToEdgeWrapping5;
  tex.wrapT = ClampToEdgeWrapping5;
  tex.needsUpdate = true;
  _dotTextures.set(alphaPower, tex);
  return tex;
}
var _col = new Color10();
function buildGraphs(layer) {
  const vec = (v) => [0, 1, 2].map((c) => quantize(constant(v ? v[c] : 0)));
  const radial = layer.radialSpeedGraph?.length ? sortedKeys(layer.radialSpeedGraph) : constant(0);
  const radial2 = layer.radialSpeedGraph2?.length ? sortedKeys(layer.radialSpeedGraph2) : radial;
  const rot = layer.rotationSpeedGraph?.length ? quantize(sortedKeys(layer.rotationSpeedGraph)) : quantize(constant(0));
  for (let i = 0; i < PRECISION; i++) rot[i] *= Math.PI / 180;
  const colorKeys = layer.colorGraph?.length ? [1, 2, 3].map((c) => sortedKeys(layer.colorGraph.map((p) => [p[0], p[c]]))) : [constant(1), constant(1), constant(1)];
  const rgb = colorKeys.map(quantize);
  const alpha = quantize(layer.alphaGraph?.length ? sortedKeys(layer.alphaGraph) : constant(1));
  const to8 = (v) => Math.floor(Math.max(0, Math.min(1, v)) * 255) / 255;
  const color = new Float32Array(PRECISION * 3);
  for (let i = 0; i < PRECISION; i++) {
    _col.setRGB(to8(rgb[0][i]), to8(rgb[1][i]), to8(rgb[2][i]), SRGBColorSpace4);
    color[i * 3] = _col.r;
    color[i * 3 + 1] = _col.g;
    color[i * 3 + 2] = _col.b;
    alpha[i] = to8(alpha[i]);
  }
  return {
    scale: quantize(layer.scaleGraph?.length ? sortedKeys(layer.scaleGraph) : [[0, 0.1], [1, 0.1]]),
    rotSpeed: rot,
    rotSpeed2: rot,
    localVel: vec(layer.localVelocity),
    localVel2: vec(layer.localVelocity2 ?? layer.localVelocity),
    vel: vec(layer.velocity),
    vel2: vec(layer.velocity2 ?? layer.velocity),
    radial: quantize(radial),
    radial2: quantize(radial2),
    color,
    alpha
  };
}
var _m3 = new Matrix32();
var _m3Inv = new Matrix32();
var _v = new Vector318();
var _w = new Vector318();
var _emitterPos = new Vector318();
var _emitterRot = new Quaternion8();
var _nodeScale2 = new Vector318();
var _right2 = new Vector318();
var _up2 = new Vector318();
var _view = new Matrix48();
var ParticleEmitter = class {
  numParticles;
  _layer;
  _g;
  _lifetime;
  _rate;
  _rate2;
  _box;
  _radius;
  _extents;
  _initialVelocity;
  _startAngle;
  _startAngle2;
  _localSpace;
  pos;
  vel;
  angle;
  life;
  show;
  _rnd;
  /** Each particle's first spawn time (negative), fixed when the emitter is built. */
  _startLife;
  /** False once a non-looping emitter has run its course. */
  visible = true;
  _loop = false;
  _simTime = 0;
  _simTimeTotal = 0;
  _endTime = 0;
  constructor(layer) {
    this._layer = layer;
    this._g = buildGraphs(layer);
    const n = this.numParticles = Math.max(1, layer.numParticles ?? 30);
    this._lifetime = layer.lifetime ?? 1;
    this._rate = layer.rate ?? 10;
    this._rate2 = layer.rate2 ?? layer.rate ?? 10;
    this._box = layer.emitterShape === "box";
    this._radius = layer.emitterRadius ?? 0.1;
    this._extents = layer.emitterExtents ?? [0.1, 0.1, 0.1];
    this._initialVelocity = layer.initialVelocity ?? 0;
    this._startAngle = (layer.startAngle ?? 0) * Math.PI / 180;
    this._startAngle2 = (layer.startAngle2 ?? 0) * Math.PI / 180;
    this._localSpace = layer.localSpace ?? false;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.angle = new Float32Array(n);
    this.life = new Float32Array(n);
    this.show = new Uint8Array(n);
    this._rnd = new Float32Array(n * 4);
    this._startLife = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this._startLife[i] = -(this._rate + (this._rate2 - this._rate) * Math.random()) * i;
    }
  }
  get lifetime() {
    return this._lifetime;
  }
  get localSpace() {
    return this._localSpace;
  }
  /** `ParticleSystemComponent.reset`: back to the first spawn, with fresh random factors. */
  reset(node) {
    for (let i = 0; i < this._rnd.length; i++) this._rnd[i] = Math.random();
    this.life.set(this._startLife);
    this.show.fill(1);
    this._simTimeTotal = 0;
    this._simTime = 0;
    this._resetTime();
    const loop = this._loop;
    this._loop = true;
    this._addTime(node, 0, false);
    this._loop = loop;
    if (this._layer.preWarm) {
      const iterations = PRECISION;
      for (let i = 0; i < iterations; i++) this._addTime(node, this._lifetime / iterations, false);
    }
  }
  /** `ParticleSystemComponent.play`. */
  play() {
    this.visible = true;
    this._loop = this._layer.loop ?? false;
    this._resetTime();
  }
  /** `ParticleSystemComponent.stop`: no more spawns; live particles run out. */
  stop(node) {
    this._loop = false;
    this._endTime = this._simTimeTotal + this._lifetime;
    this._addTime(node, 0, true);
  }
  /** The component system's per-frame step: fixed 1/60 s substeps, at most ten. */
  step(node, dt) {
    this._simTime += dt;
    if (this._simTime < FIXED_STEP) return;
    let steps = Math.floor(this._simTime / FIXED_STEP);
    this._simTime -= steps * FIXED_STEP;
    steps = Math.min(steps, MAX_SUB_STEPS);
    for (let i = 0; i < steps; i++) this._addTime(node, FIXED_STEP, false);
  }
  _resetTime(duration = Math.max(this._rate, this._rate2) * this.numParticles + this._lifetime) {
    this._endTime = this._simTimeTotal + duration;
  }
  _addTime(node, delta, onStop) {
    this._simTimeTotal += delta;
    node.updateWorldMatrix(true, false);
    const m = node.matrixWorld;
    const e = m.elements;
    if (this._localSpace) _emitterPos.set(0, 0, 0);
    else _emitterPos.set(e[12], e[13], e[14]);
    _m3.setFromMatrix4(m);
    if (this._localSpace) _m3Inv.copy(_m3).invert();
    if (this._box) m.decompose(_w, _emitterRot, _v);
    const es = node.scale;
    _nodeScale2.copy(es);
    const g = this._g;
    const lifetime = this._lifetime;
    const n = this.numParticles;
    const iv = this._initialVelocity;
    const rate = this._rate;
    const rateDiv = this._rate2 - this._rate;
    for (let i = 0; i < n; i++) {
      const rx = this._rnd[i * 4];
      const ry = this._rnd[i * 4 + 1];
      const rz = this._rnd[i * 4 + 2];
      const particleRate = rate + rateDiv * rx;
      const inLife = this.life[i];
      let outLife = inLife + delta;
      const nlife = Math.min(1, Math.max(0, outLife / lifetime));
      const [a, b, c] = nearestPair(nlife);
      const lerp2 = (q) => q[a] + (q[b] - q[a]) * c;
      const p = i * 3;
      if (inLife <= 0 || outLife >= lifetime) {
        this._spawnPosition(rx, ry, rz, _v);
        this.pos[p] = _v.x;
        this.pos[p + 1] = _v.y;
        this.pos[p + 2] = _v.z;
        this.angle[i] = this._startAngle + (this._startAngle2 - this._startAngle) * rx;
      }
      const px = this.pos[p], py = this.pos[p + 1], pz = this.pos[p + 2];
      const radial = lerp2(g.radial);
      const radialDiv = lerp2(g.radial2) - radial;
      let rvx = px - _emitterPos.x, rvy = py - _emitterPos.y, rvz = pz - _emitterPos.z;
      const rl = rvx * rvx + rvy * rvy + rvz * rvz;
      if (rl > 1e-8) {
        const k = radial / Math.sqrt(rl);
        rvx *= k;
        rvy *= k;
        rvz *= k;
      } else {
        rvx = rvy = rvz = 0;
      }
      rvx += radialDiv * rx;
      rvy += radialDiv * ry;
      rvz += radialDiv * rz;
      let lvx = lerp2(g.localVel[0]), lvy = lerp2(g.localVel[1]), lvz = lerp2(g.localVel[2]);
      lvx += (lerp2(g.localVel2[0]) - lvx) * rx;
      lvy += (lerp2(g.localVel2[1]) - lvy) * ry;
      lvz += (lerp2(g.localVel2[2]) - lvz) * rz;
      let vx = lerp2(g.vel[0]), vy = lerp2(g.vel[1]), vz = lerp2(g.vel[2]);
      vx += (lerp2(g.vel2[0]) - vx) * rx;
      vy += (lerp2(g.vel2[1]) - vy) * ry;
      vz += (lerp2(g.vel2[2]) - vz) * rz;
      const rot = lerp2(g.rotSpeed);
      const rotSpeed = rot + (lerp2(g.rotSpeed2) - rot) * ry;
      if (this._box) {
        lvz -= iv;
      } else if (iv !== 0) {
        _w.set(rx - 0.5, ry - 0.5, rz - 0.5).normalize();
        lvx += _w.x * iv;
        lvy += _w.y * iv;
        lvz += _w.z * iv;
      }
      if (!this._localSpace) {
        _v.set(lvx, lvy, lvz).applyMatrix3(_m3);
        _v.x += (rvx + vx) * es.x;
        _v.y += (rvy + vy) * es.y;
        _v.z += (rvz + vz) * es.z;
      } else {
        _w.set(vx, vy, vz).applyMatrix3(_m3Inv);
        _v.set((lvx + rvx) / es.x + _w.x, (lvy + rvy) / es.y + _w.y, (lvz + rvz) / es.z + _w.z);
      }
      this.vel[p] = _v.x;
      this.vel[p + 1] = _v.y;
      this.vel[p + 2] = _v.z;
      this.pos[p] = px + _v.x * delta;
      this.pos[p + 1] = py + _v.y * delta;
      this.pos[p + 2] = pz + _v.z * delta;
      this.angle[i] += rotSpeed * delta;
      let show = this.show[i] === 1;
      if (onStop) {
        if (outLife < 0) show = false;
      } else if (outLife >= lifetime) {
        outLife -= Math.max(lifetime, n * particleRate);
        show = this._loop;
      } else if (this._loop && outLife < 0) {
        show = true;
      }
      this.show[i] = show ? 1 : 0;
      this.life[i] = outLife;
    }
    if (!this._loop && this._simTimeTotal > this._endTime) this.visible = false;
  }
  _spawnPosition(rx, ry, rz, out) {
    if (this._box) {
      out.set(rx - 0.5, ry - 0.5, rz - 0.5);
      const ax = Math.abs(out.x), ay = Math.abs(out.y), az = Math.abs(out.z);
      const max = Math.max(ax, ay, az);
      out.set(
        max * (max === ax ? Math.sign(out.x) : 2 * out.x),
        max * (max === ay ? Math.sign(out.y) : 2 * out.y),
        max * (max === az ? Math.sign(out.z) : 2 * out.z)
      );
      out.set(
        out.x * this._extents[0] * _nodeScale2.x,
        out.y * this._extents[1] * _nodeScale2.y,
        out.z * this._extents[2] * _nodeScale2.z
      ).applyQuaternion(_emitterRot);
    } else {
      const r = rx * 1e3 % 1;
      out.set(rx - 0.5, ry - 0.5, rz - 0.5).normalize().multiplyScalar(r * this._radius);
    }
    if (!this._localSpace) out.add(_emitterPos);
  }
  /**
   * Write four camera-facing corners per particle into the mesh buffers, as
   * PlayCanvas's particle vertex shader places them.
   */
  writeVertices(node, camera, position, color, alphaPower) {
    const g = this._g;
    const lifetime = this._lifetime;
    const ce = camera.matrixWorld.elements;
    _right2.set(ce[0], ce[1], ce[2]).normalize();
    _up2.set(ce[4], ce[5], ce[6]).normalize();
    _view.copy(camera.matrixWorld).invert();
    const ve = _view.elements;
    const stretch = this._layer.stretch ?? 0;
    const align = this._layer.alignToMotion ?? false;
    const me = node.matrixWorld.elements;
    const es = node.scale;
    for (let i = 0; i < this.numParticles; i++) {
      const life = this.life[i];
      const p = i * 3;
      let px = this.pos[p], py = this.pos[p + 1], pz = this.pos[p + 2];
      let vx = this.vel[p], vy = this.vel[p + 1], vz = this.vel[p + 2];
      if (this._localSpace) {
        const wx = me[0] * px + me[4] * py + me[8] * pz + me[12];
        const wy = me[1] * px + me[5] * py + me[9] * pz + me[13];
        const wz = me[2] * px + me[6] * py + me[10] * pz + me[14];
        px = wx;
        py = wy;
        pz = wz;
        const ux = me[0] * vx + me[4] * vy + me[8] * vz;
        const uy = me[1] * vx + me[5] * vy + me[9] * vz;
        const uz = me[2] * vx + me[6] * vy + me[10] * vz;
        vx = ux;
        vy = uy;
        vz = uz;
      }
      const visible = life > 0 && life <= lifetime && this.show[i] === 1;
      const nlife = Math.min(1, Math.max(0, life / lifetime));
      const [a, b, c] = nearestPair(nlife);
      const scale = visible ? g.scale[a] + (g.scale[b] - g.scale[a]) * c : 0;
      const x = Math.min(PRECISION - 1, Math.max(0, nlife * PRECISION - 0.5));
      const i0 = Math.floor(x);
      const i1 = Math.min(i0 + 1, PRECISION - 1);
      const f = x - i0;
      const cr = g.color[i0 * 3] + (g.color[i1 * 3] - g.color[i0 * 3]) * f;
      const cg = g.color[i0 * 3 + 1] + (g.color[i1 * 3 + 1] - g.color[i0 * 3 + 1]) * f;
      const cb = g.color[i0 * 3 + 2] + (g.color[i1 * 3 + 2] - g.color[i0 * 3 + 2]) * f;
      const ca = g.alpha[i0] + (g.alpha[i1] - g.alpha[i0]) * f;
      let svx = ve[0] * vx + ve[4] * vy + ve[8] * vz;
      let svy = ve[1] * vx + ve[5] * vy + ve[9] * vz;
      const sl = Math.hypot(svx, svy);
      if (sl > 1e-6) {
        svx /= sl;
        svy /= sl;
      }
      const angle = align ? Math.atan2(svx, svy) : this.angle[i];
      const cs = Math.cos(angle);
      const sn = Math.sin(angle);
      for (let k = 0; k < 4; k++) {
        const qx = QUAD[k * 2];
        const qy = QUAD[k * 2 + 1];
        const rqx = cs * qx + sn * qy;
        const rqy = -sn * qx + cs * qy;
        const lx = -_right2.x * rqx - _up2.x * rqy;
        const ly = -_right2.y * rqx - _up2.y * rqy;
        const lz = -_right2.z * rqx - _up2.z * rqy;
        let cx = px, cy = py, cz = pz;
        if (stretch !== 0) {
          const tl = Math.hypot(rqx, rqy) || 1;
          const interp = (-svx * (-rqx / tl) + -svy * (-rqy / tl)) * 0.5 + 0.5;
          cx -= vx * stretch * interp;
          cy -= vy * stretch * interp;
          cz -= vz * stretch * interp;
        }
        const o = (i * 4 + k) * 3;
        position[o] = cx + lx * scale * es.x;
        position[o + 1] = cy + ly * scale * es.y;
        position[o + 2] = cz + lz * scale * es.z;
        const q = (i * 4 + k) * 4;
        color[q] = cr;
        color[q + 1] = cg;
        color[q + 2] = cb;
        color[q + 3] = visible ? Math.pow(ca, alphaPower) : 0;
      }
    }
  }
};
var QUAD = [-1, -1, 1, -1, 1, 1, -1, 1];
function buildParticleMesh(emitter, layer) {
  const n = emitter.numParticles;
  const geometry = new BufferGeometry6();
  const position = new BufferAttribute5(new Float32Array(n * 4 * 3), 3).setUsage(DynamicDrawUsage2);
  const color = new BufferAttribute5(new Float32Array(n * 4 * 4), 4).setUsage(DynamicDrawUsage2);
  const uv = new Float32Array(n * 4 * 2);
  const index = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      uv[(i * 4 + k) * 2] = 0.5 - 0.5 * QUAD[k * 2];
      uv[(i * 4 + k) * 2 + 1] = 0.5 + 0.5 * QUAD[k * 2 + 1];
    }
    const v = i * 4;
    index.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  geometry.setAttribute("uv", new BufferAttribute5(uv, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const additive = layer.blendType === "additive";
  const material = new MeshBasicMaterial3({
    map: dotTexture(1),
    vertexColors: true,
    transparent: true,
    depthWrite: layer.depthWrite ?? false,
    side: DoubleSide3,
    // PlayCanvas discards alpha-blended particle fragments below 0.01.
    alphaTest: additive ? 0 : 0.01
  });
  material.forceSinglePass = true;
  if (additive) {
    material.blending = CustomBlending4;
    material.blendEquation = AddEquation3;
    material.blendSrc = SrcAlphaFactor;
    material.blendDst = OneFactor4;
  } else {
    material.blending = NormalBlending3;
  }
  const mesh = new Mesh5(geometry, material);
  mesh.name = `vfx_particle_${layer.id}`;
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.frustumCulled = false;
  return mesh;
}
var ParticleLayerInstance = class {
  _scene;
  _node;
  _mesh;
  _layer;
  _emitter;
  _offPreRender;
  constructor(scene, node, layer) {
    this._scene = scene;
    this._node = node;
    this._layer = layer;
    this._emitter = new ParticleEmitter(layer);
    this._mesh = buildParticleMesh(this._emitter, layer);
    node.add(this._mesh);
    this._offPreRender = scene.on("preRender", () => this._writeVertices());
  }
  spawn(_pos3) {
    if (!this._layer.enabled) return;
    this._node.visible = true;
    this._emitter.reset(this._node);
    this._emitter.play();
  }
  update(ctx) {
    if (this._node.visible && this._emitter.visible) this._emitter.step(this._node, ctx.dt);
    const layer = this._layer;
    if (!layer.enabled || ctx.t < 0) {
      this._node.visible = false;
      return;
    }
    this._node.visible = true;
    if (!layer.loop && ctx.t > ctx.layerDuration) this._emitter.stop(this._node);
  }
  reset() {
    this._emitter.stop(this._node);
    this._emitter.reset(this._node);
    this._node.visible = false;
  }
  dispose() {
    this._offPreRender();
    this._mesh.geometry.dispose();
    this._mesh.material.dispose();
  }
  /** Editor pause/resume escape hatch. Surfaced through JsonVfxInstance. */
  setPaused(paused) {
    if (paused) {
      this._emitter.stop(this._node);
    } else if (this._layer.enabled) {
      this._emitter.reset(this._node);
      this._emitter.play();
    }
  }
  _writeVertices() {
    const mesh = this._mesh;
    mesh.visible = this._emitter.visible;
    if (!this._emitter.visible || !isShown(this._node)) return;
    const camera = this._scene.camera;
    camera.updateMatrixWorld();
    const r = this._scene.renderer;
    const alphaPower = this._layer.blendType === "additive" && r.isWebGPURenderer && r.needsFrameBufferTarget ? 2.2 : 1;
    const material = mesh.material;
    material.map = dotTexture(alphaPower);
    const geometry = mesh.geometry;
    const position = geometry.getAttribute("position");
    const color = geometry.getAttribute("color");
    this._emitter.writeVertices(this._node, camera, position.array, color.array, alphaPower);
    position.needsUpdate = true;
    color.needsUpdate = true;
    const sphere = geometry.boundingSphere;
    this._node.getWorldPosition(sphere.center);
  }
};
function isShown(obj) {
  for (let o = obj; o; o = o.parent) if (!o.visible) return false;
  return true;
}
var ParticleLayerRenderer = class {
  type = "particle";
  build(layer, ctx) {
    const node = new Object3D5();
    node.name = `vfx_particle_${layer.id}`;
    const [px, py, pz] = layer.positionOffset ?? [0, 0, 0];
    node.position.set(px, py, pz);
    ctx.parent.add(node);
    return new ParticleLayerInstance(ctx.scene, node, layer);
  }
};
function isParticleLayerInstance(inst) {
  return inst instanceof ParticleLayerInstance;
}

// src/effects/vfx/json-vfx-prefab.ts
var JsonVfxInstance = class {
  _root;
  _slots;
  _duration;
  _loop;
  _rootRotSpeed;
  _trailMeshes;
  _trailMaterials;
  _trailBuf;
  _trailConfig;
  _trailHead = 0;
  _trailTimer = 0;
  _elapsed = 0;
  _alive = false;
  _scale = 1;
  /** Base Euler (degrees) from the last `setRotation`, used to aim
   *  directional effects (e.g. a slash arc at its target). The root's
   *  rotation each frame is this base plus any `rootRotSpeed` spin, so a
   *  spinning effect still respects its spawn-time aim. */
  _baseEuler = [0, 0, 0];
  /** @internal Built by {@link JsonVfxPrefab.create}. */
  constructor(root, slots, duration, loop, rootRotSpeed, trailMeshes, trailMaterials, trailConfig) {
    this._root = root;
    this._slots = slots;
    this._duration = duration;
    this._loop = loop;
    this._rootRotSpeed = rootRotSpeed;
    this._trailMeshes = trailMeshes ?? [];
    this._trailMaterials = trailMaterials ?? [];
    this._trailConfig = trailConfig;
    this._trailBuf = Array.from({ length: this._trailMeshes.length }, () => new Vector319());
    this.reset();
  }
  /** The effect's root object: move, parent or inspect it like any other. */
  get object3D() {
    return this._root;
  }
  spawn(pos) {
    this._alive = true;
    this._elapsed = 0;
    this._root.position.set(pos.x, pos.y, pos.z);
    this._applyRootRotation(0);
    this._root.visible = true;
    for (const slot of this._slots) slot.instance.spawn(pos);
    this._trailHead = 0;
    this._trailTimer = 0;
    for (const b of this._trailBuf) b.set(pos.x, pos.y, pos.z);
    for (let i = 0; i < this._trailMeshes.length; i++) {
      this._trailMaterials[i].opacity = 0;
      this._trailMeshes[i].position.set(pos.x, -999, pos.z);
    }
    this._tickAllLayers(0, 0);
  }
  update(dt) {
    if (!this._alive) return true;
    this._elapsed += dt;
    if (this._loop && this._elapsed >= this._duration && this._duration > 0) {
      this._elapsed %= this._duration;
    }
    const capped = !this._loop && this._duration > 0 ? Math.min(this._elapsed, this._duration) : this._elapsed;
    if (this._rootRotSpeed) this._applyRootRotation(capped);
    this._updateTrail(dt);
    this._tickAllLayers(capped, dt);
    if (!this._loop && this._elapsed >= this._duration && this._duration > 0) {
      this._alive = false;
      return true;
    }
    return false;
  }
  reset() {
    this._alive = false;
    this._root.visible = false;
    this._baseEuler[0] = this._baseEuler[1] = this._baseEuler[2] = 0;
    for (const slot of this._slots) slot.instance.reset();
    for (let i = 0; i < this._trailMeshes.length; i++) {
      this._trailMaterials[i].opacity = 0;
      this._trailMeshes[i].position.set(0, -999, 0);
    }
  }
  moveTo(pos) {
    this._root.position.set(pos.x, pos.y, pos.z);
  }
  setScale(s) {
    this._scale = s;
    this._root.scale.set(s, s, s);
  }
  /** Aim the effect root: Euler in degrees. Stored as the base orientation;
   *  `rootRotSpeed` spin (if any) is layered on top each frame. Call
   *  before/at spawn - the next `_applyRootRotation` picks it up. */
  setRotation(xDeg, yDeg, zDeg) {
    this._baseEuler[0] = xDeg;
    this._baseEuler[1] = yDeg;
    this._baseEuler[2] = zDeg;
  }
  /** Write the root's rotation as base aim + spin at `time` seconds. */
  _applyRootRotation(time) {
    const spin = this._rootRotSpeed;
    quatFromEulerDeg(
      this._baseEuler[0] + (spin ? spin[0] * time : 0),
      this._baseEuler[1] + (spin ? spin[1] * time : 0),
      this._baseEuler[2] + (spin ? spin[2] * time : 0),
      this._root.quaternion
    );
  }
  /** Jump to an absolute time and evaluate all layers (for editor scrubbing). */
  seekTo(time) {
    const dt = time - this._elapsed;
    this._elapsed = time;
    this._alive = true;
    this._root.visible = true;
    if (this._rootRotSpeed) this._applyRootRotation(time);
    this._tickAllLayers(time, Math.max(0, dt));
    if (dt > 0) this._updateTrail(dt);
  }
  get elapsed() {
    return this._elapsed;
  }
  get alive() {
    return this._alive;
  }
  /** Stop or resume particle layers (for editor pause). */
  setParticlesPaused(paused) {
    for (const slot of this._slots) {
      if (isParticleLayerInstance(slot.instance)) {
        slot.instance.setPaused(paused);
      }
    }
  }
  dispose() {
    for (const slot of this._slots) slot.instance.dispose();
    this._root.removeFromParent();
    for (const mesh of this._trailMeshes) mesh.removeFromParent();
    for (const mat of this._trailMaterials) mat.dispose();
  }
  // ── internal ──────────────────────────────────────────────────────────────
  _tickAllLayers(elapsed, dt) {
    for (const slot of this._slots) {
      const { layer, duration, instance } = slot;
      const localT = elapsed - layer.startDelay;
      const alive = layer.enabled && localT >= 0 && (this._loop || duration <= 0 || localT <= duration);
      const ctx = {
        t: localT,
        dt,
        elapsed,
        alive,
        layerDuration: duration,
        loop: this._loop
      };
      instance.update(ctx);
    }
  }
  _updateTrail(dt) {
    const cfg = this._trailConfig;
    if (!cfg || this._trailMeshes.length === 0) return;
    this._trailTimer += dt;
    if (this._trailTimer >= cfg.sampleInterval) {
      this._trailTimer -= cfg.sampleInterval;
      this._trailBuf[this._trailHead].copy(this._root.position);
      this._trailHead = (this._trailHead + 1) % this._trailMeshes.length;
    }
    const count = this._trailMeshes.length;
    for (let i = 0; i < count; i++) {
      const bufIdx = (this._trailHead - 1 - i + count * 2) % count;
      const tp = this._trailBuf[bufIdx];
      const frac = (i + 1) / (count + 1);
      const alpha = Math.max(0, (1 - frac) * cfg.maxOpacity);
      const scale = Math.max(0.02, (1 - frac * cfg.shrinkFactor) * cfg.radius * this._scale);
      this._trailMeshes[i].position.copy(tp);
      this._trailMeshes[i].scale.set(scale, scale, scale);
      this._trailMaterials[i].opacity = alpha;
    }
  }
};
var JsonVfxPrefab = class {
  _data;
  _registry;
  _resolveUrl;
  _renderOrder;
  _count = 0;
  constructor(data, registry, resolveUrl2, renderOrder) {
    this._data = data;
    this._registry = registry;
    this._resolveUrl = resolveUrl2 ?? ((p) => p);
    this._renderOrder = renderOrder;
  }
  create(scene, parent) {
    const idx2 = this._count++;
    const root = new Group5();
    root.name = `vfx_${this._data.name}_${idx2}`;
    parent.add(root);
    const slots = [];
    const buildCtx = {
      scene,
      parent: root,
      renderOrder: this._renderOrder,
      resolveUrl: this._resolveUrl
    };
    for (const layer of this._data.layers) {
      const renderer = this._registry.get(layer.type);
      if (!renderer) {
        console.warn(`[VFX] no renderer registered for layer type '${layer.type}' in effect '${this._data.name}'`);
        continue;
      }
      const instance = renderer.build(layer, buildCtx);
      const duration = layer.duration > 0 ? layer.duration : this._data.duration;
      slots.push({ layer, instance, duration });
    }
    let trailMeshes;
    let trailMaterials;
    const trailCfg = this._data.trail;
    if (trailCfg && trailCfg.count > 0) {
      trailMeshes = [];
      trailMaterials = [];
      for (let i = 0; i < trailCfg.count; i++) {
        const { mesh, mat } = buildVfxTrailMesh(
          parent,
          trailCfg.shape,
          trailCfg.color,
          trailCfg.emissiveIntensity ?? 1,
          trailCfg.blendMode,
          trailCfg.radius,
          `vfx_trail_${idx2}_${i}`
        );
        trailMeshes.push(mesh);
        trailMaterials.push(mat);
      }
    }
    if (this._renderOrder !== void 0) {
      const order = this._renderOrder;
      root.traverse((o) => {
        o.renderOrder = order;
      });
      for (const m of trailMeshes ?? []) m.renderOrder = order;
    }
    return new JsonVfxInstance(
      root,
      slots,
      this._data.duration,
      this._data.loop ?? false,
      this._data.rootRotationSpeed,
      trailMeshes,
      trailMaterials,
      trailCfg
    );
  }
};

// src/effects/vfx/layers/sprite.ts
import {
  Color as Color11,
  DataTexture as DataTexture5,
  LinearFilter as LinearFilter3,
  Mesh as Mesh6,
  NoColorSpace as NoColorSpace2,
  MeshBasicMaterial as MeshBasicMaterial4,
  Quaternion as Quaternion9,
  SRGBColorSpace as SRGBColorSpace5,
  Texture
} from "three";
var _placeholder = null;
function placeholderTexture() {
  if (!_placeholder) {
    _placeholder = new DataTexture5(new Uint8Array([255, 255, 255, 255]), 1, 1);
    _placeholder.needsUpdate = true;
  }
  return _placeholder;
}
var _sheets = /* @__PURE__ */ new Map();
function loadSpriteTexture(url, decodeInShader) {
  const key = `${decodeInShader ? "shader" : "srgb"}|${url}`;
  let pending2 = _sheets.get(key);
  if (!pending2) {
    pending2 = cachedFetch(url).then((r) => {
      if (!r.ok) throw new Error(`Sprite load failed: ${r.status}`);
      return r.blob();
    }).then((blob) => createImageBitmap(blob, { imageOrientation: "flipY" })).then((bitmap) => {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      const tex = new Texture(canvas);
      tex.flipY = false;
      tex.generateMipmaps = false;
      tex.minFilter = LinearFilter3;
      tex.colorSpace = decodeInShader ? NoColorSpace2 : SRGBColorSpace5;
      tex.needsUpdate = true;
      return tex;
    });
    pending2.catch((err) => {
      _sheets.delete(key);
      console.warn("[VFX] sprite texture load error:", err);
    });
    _sheets.set(key, pending2);
  }
  return pending2;
}
var _parentQuat = new Quaternion9();
var _camQuat = new Quaternion9();
var SpriteLayerInstance = class {
  _layer;
  _mesh;
  _material;
  _uv;
  _cols;
  _rows;
  _frameCount;
  _frame = -1;
  _textureReady = false;
  constructor(layer, mesh, material) {
    this._layer = layer;
    this._mesh = mesh;
    this._material = material;
    this._uv = mesh.geometry.getAttribute("uv");
    this._cols = layer.cols || 1;
    this._rows = layer.rows || 1;
    this._frameCount = layer.frameCount || this._cols * this._rows;
    if (layer.orientation === "billboard") {
      mesh.onBeforeRender = (_r, _s, camera) => {
        const parent = mesh.parent;
        camera.getWorldQuaternion(_camQuat);
        if (parent) mesh.quaternion.copy(parent.getWorldQuaternion(_parentQuat).invert().multiply(_camQuat));
        else mesh.quaternion.copy(_camQuat);
        mesh.updateMatrixWorld();
      };
    }
  }
  setTextureReady() {
    this._textureReady = true;
  }
  spawn(_pos3) {
  }
  update(ctx) {
    const layer = this._layer;
    if (!layer.enabled || !this._textureReady) {
      this._mesh.visible = false;
      return;
    }
    const localT = ctx.t;
    if (localT < 0 || !ctx.loop && !layer.loop && localT > ctx.layerDuration) {
      this._mesh.visible = false;
      return;
    }
    this._mesh.visible = true;
    const nt = ctx.layerDuration > 0 ? Math.min(localT / ctx.layerDuration, 1) : 0;
    let progress = ctx.layerDuration > 0 ? localT / ctx.layerDuration : 0;
    if (layer.loop && ctx.layerDuration > 0) progress = progress % 1;
    progress = Math.min(Math.max(progress, 0), 1);
    const frameIdx = Math.min(Math.floor(progress * this._frameCount), this._frameCount - 1);
    if (frameIdx !== this._frame) this._setFrame(frameIdx);
    this._material.opacity = (layer.opacity ?? 1) * lerpCurve(layer.opacityKeys ?? [[0, 1]], nt);
    const s = (layer.scale ?? 1) * lerpCurve(layer.scaleKeys ?? [[0, 1]], nt);
    this._mesh.scale.set(s, s, s);
  }
  /**
   * Point the quad's UVs at one cell of the sheet. Row 0 is the top of the
   * image: PlayCanvas's map transform places a cell at `1 - tiling - offset`
   * in v, and the sheet's v = 1 is its top.
   */
  _setFrame(frameIdx) {
    this._frame = frameIdx;
    const uTile = 1 / this._cols;
    const vTile = 1 / this._rows;
    const u0 = frameIdx % this._cols * uTile;
    const v0 = 1 - (Math.floor(frameIdx / this._cols) + 1) * vTile;
    const uv = this._uv;
    uv.setXY(0, u0, v0);
    uv.setXY(1, u0 + uTile, v0);
    uv.setXY(2, u0 + uTile, v0 + vTile);
    uv.setXY(3, u0, v0 + vTile);
    uv.needsUpdate = true;
  }
  reset() {
    this._mesh.visible = false;
    this._material.opacity = 0;
  }
  dispose() {
    this._material.dispose();
    this._mesh.geometry.dispose();
  }
};
var SpriteLayerRenderer = class {
  type = "sprite";
  build(layer, ctx) {
    const geometry = getVfxMesh("quad").clone();
    const decodeInShader = ctx.scene.renderer.isWebGPURenderer !== true;
    const mat = new MeshBasicMaterial4({
      color: setEmissive(new Color11(), layer.color, layer.emissiveIntensity ?? 1),
      depthTest: layer.depthTest ?? true,
      depthWrite: layer.depthWrite ?? false,
      opacity: 0,
      map: layer.spriteSheet ? placeholderTexture() : null
    });
    if (decodeInShader) mat.defines = { DECODE_VIDEO_TEXTURE: "" };
    applyBlend(mat, layer.blendMode === "additive");
    applyCull(mat, !!layer.cullFace);
    const mesh = new Mesh6(geometry, mat);
    mesh.name = `vfx_sprite_${layer.id}`;
    const [px, py, pz] = layer.positionOffset ?? [0, 0, 0];
    mesh.position.set(px, py, pz);
    if (layer.orientation !== "billboard") {
      const [rx, ry, rz] = layer.rotation ?? [0, 0, 0];
      quatFromEulerDeg(rx, ry, rz, mesh.quaternion);
    }
    ctx.parent.add(mesh);
    const instance = new SpriteLayerInstance(layer, mesh, mat);
    if (layer.spriteSheet) {
      loadSpriteTexture(ctx.resolveUrl(layer.spriteSheet), decodeInShader).then((tex) => {
        mat.map = tex;
        instance.setTextureReady();
      }).catch(() => {
      });
    }
    return instance;
  }
};

// src/effects/vfx/layers/shader.ts
import {
  GLSL3 as GLSL32,
  Matrix3 as Matrix33,
  Matrix4 as Matrix49,
  Mesh as Mesh7,
  RawShaderMaterial as RawShaderMaterial2
} from "three";
var DEFAULT_SHADER_FRAGMENT = (
  /* glsl */
  `precision highp float;
varying vec2 vUv;
uniform float uProgress;   // 0..1 over the layer's lifetime
uniform float uOpacity;    // multiply final alpha by this
uniform vec3 uColor;       // custom uniform (see "uniforms" below)
void main() {
    vec2 p = vUv * 2.0 - 1.0;          // -1..1
    float d = length(p);
    float glow = pow(smoothstep(1.0, 0.0, d), 2.0);
    float fade = 1.0 - uProgress;       // fade out as the effect ends
    float alpha = glow * fade * uOpacity;
    gl_FragColor = vec4(uColor * glow * 3.0, alpha);
}`
);
var DEFAULT_SHADER_FRAGMENT_WGSL = (
  /* wgsl */
  `fn main(vUv: vec2f, uProgress: f32, uOpacity: f32, uColor: vec3f) -> vec4f {
    let p = vUv * 2.0 - 1.0;
    let d = length(p);
    let glow = pow(1.0 - smoothstep(0.0, 1.0, d), 2.0);
    let fade = 1.0 - uProgress;
    let alpha = glow * fade * uOpacity;
    return vec4f(uColor * glow * 3.0, alpha);
}`
);
var BILLBOARD_VS = (
  /* glsl */
  `
attribute vec3 vertex_position;
attribute vec2 vertex_texCoord0;
uniform mat4 matrix_model;
uniform mat4 matrix_view;
uniform mat4 matrix_viewProjection;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNormal;
void main() {
    vec3 center = matrix_model[3].xyz;
    float sx = length(matrix_model[0].xyz);
    float sy = length(matrix_model[1].xyz);
    vec3 camRight = vec3(matrix_view[0][0], matrix_view[1][0], matrix_view[2][0]);
    vec3 camUp    = vec3(matrix_view[0][1], matrix_view[1][1], matrix_view[2][1]);
    vec3 worldPos = center + (vertex_position.x * sx) * camRight + (vertex_position.y * sy) * camUp;
    vUv = vertex_texCoord0;
    vLocalPos = vertex_position;
    vWorldPos = worldPos;
    vNormal = normalize(cross(camRight, camUp));
    gl_Position = matrix_viewProjection * vec4(worldPos, 1.0);
}
`
);
var QUAD_VS = (
  /* glsl */
  `
attribute vec3 vertex_position;
attribute vec3 vertex_normal;
attribute vec2 vertex_texCoord0;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNormal;
void main() {
    vec4 wp = matrix_model * vec4(vertex_position, 1.0);
    vUv = vertex_texCoord0;
    vLocalPos = vertex_position;
    vWorldPos = wp.xyz;
    vNormal = normalize((matrix_model * vec4(vertex_normal, 0.0)).xyz);
    gl_Position = matrix_viewProjection * wp;
}
`
);
var SPHERE_VS = (
  /* glsl */
  `
attribute vec3 vertex_position;
attribute vec3 vertex_normal;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec2 vUv;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNormal;
void main() {
    vec4 wp = matrix_model * vec4(vertex_position, 1.0);
    vLocalPos = vertex_position;
    vWorldPos = wp.xyz;
    vNormal = normalize((matrix_model * vec4(vertex_normal, 0.0)).xyz);
    vec3 d = normalize(vertex_position);
    vUv = vec2(atan(d.z, d.x) / 6.28318530718 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265359 + 0.5);
    gl_Position = matrix_viewProjection * wp;
}
`
);
function defaultVS(geometry) {
  switch (geometry) {
    case "sphere":
      return SPHERE_VS;
    case "quad":
      return QUAD_VS;
    case "billboard":
    default:
      return BILLBOARD_VS;
  }
}
function shaderLayerGeometry(geometry) {
  return geometry === "sphere" ? getVfxMesh("sphere", { segments: 32 }) : getVfxMesh("quad");
}
var VS_PREFIX = `#define attribute in
#define varying out
#define texture2D texture
precision highp float;
precision highp int;
#define vertex_position position
#define vertex_normal normal
#define vertex_texCoord0 uv
#define matrix_model modelMatrix
#define matrix_view viewMatrix
#define matrix_projection projectionMatrix
#define view_position cameraPosition
`;
var FS_PREFIX = `#define varying in
#define texture2D texture
#define gl_FragColor pc_fragColor
layout(location = 0) out highp vec4 pc_fragColor;
#define matrix_view viewMatrix
#define view_position cameraPosition
`;
function glslSources(vs, fs) {
  const precision = /precision\s+(low|medium|high)p\s+float/.test(fs) ? "" : "precision highp float;\n";
  return { vertex: VS_PREFIX + vs, fragment: FS_PREFIX + precision + fs };
}
function compileLog(gl, type, src) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS);
  const log = ok ? null : gl.getShaderInfoLog(sh) || "unknown compile error";
  gl.deleteShader(sh);
  return log;
}
function validateShaderGLSL(renderer, vs, fs) {
  const r = renderer;
  if (r.isWebGPURenderer || typeof r.getContext !== "function") return null;
  const gl = r.getContext();
  if (typeof gl?.createShader !== "function") return null;
  const { vertex, fragment } = glslSources(vs, fs);
  const vlog = compileLog(gl, gl.VERTEX_SHADER, `#version 300 es
${vertex}`);
  if (vlog) return `Vertex shader compile error:
${vlog}`;
  const flog = compileLog(gl, gl.FRAGMENT_SHADER, `#version 300 es
${fragment}`);
  if (flog) return `Fragment shader compile error:
${flog}`;
  return null;
}
var webgpuFactory = null;
function registerShaderLayerWebGPU(factory) {
  webgpuFactory = factory;
}
var warned2 = /* @__PURE__ */ new Set();
function warnOnce2(message) {
  if (warned2.has(message)) return;
  warned2.add(message);
  console.warn(`[VFX] ${message}`);
}
function glslMaterial(layer, geometry, vs, fs) {
  const { vertex, fragment } = glslSources(vs, fs);
  const viewProjection = new Matrix49();
  const viewInverse = new Matrix49();
  const normal = new Matrix33();
  const uniforms = {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uDuration: { value: layer.duration ?? 0 },
    uOpacity: { value: layer.opacity ?? 1 },
    matrix_viewProjection: { value: viewProjection },
    matrix_viewInverse: { value: viewInverse },
    matrix_normal: { value: normal }
  };
  for (const [name, spec] of Object.entries(layer.uniforms ?? {})) {
    if (spec && spec.value != null) uniforms[name] = { value: spec.value };
  }
  const material = new RawShaderMaterial2({
    name: `VfxShader_${layer.id}_${geometry}`,
    glslVersion: GLSL32,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms
  });
  return {
    material,
    set(name, value) {
      const u = uniforms[name];
      if (u) u.value = value;
    },
    beforeRender(_renderer, mesh, camera) {
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      viewInverse.copy(camera.matrixWorld);
      normal.getNormalMatrix(mesh.matrixWorld);
    }
  };
}
var ShaderLayerInstance = class {
  _layer;
  _mesh;
  _material;
  // Explicit fields, not parameter properties: consumers compiling this source
  // with `erasableSyntaxOnly` reject the parameter-property form.
  constructor(layer, mesh, material) {
    this._layer = layer;
    this._mesh = mesh;
    this._material = material;
  }
  spawn(_pos3) {
  }
  update(ctx) {
    const layer = this._layer;
    if (!layer.enabled || !ctx.alive) {
      this._mesh.visible = false;
      return;
    }
    this._mesh.visible = true;
    const nt = ctx.layerDuration > 0 ? Math.min(1, Math.max(0, ctx.t / ctx.layerDuration)) : 0;
    const scale = lerpCurve(layer.scaleKeys ?? [], nt);
    const opacity = lerpCurve(layer.opacityKeys ?? [], nt);
    const s = layer.scale * scale;
    this._mesh.scale.set(s, s, s);
    const m = this._material;
    m.set("uTime", ctx.t);
    m.set("uProgress", nt);
    m.set("uDuration", ctx.layerDuration);
    m.set("uOpacity", layer.opacity * opacity);
  }
  reset() {
    this._mesh.visible = false;
    this._material.set("uOpacity", 0);
  }
  dispose() {
    this._material.material.dispose();
  }
};
var SkippedLayerInstance = class {
  spawn() {
  }
  update() {
  }
  reset() {
  }
  dispose() {
  }
};
var ShaderLayerRenderer = class {
  type = "shader";
  build(layer, ctx) {
    const renderer = ctx.scene.renderer;
    const geometry = layer.geometry ?? "billboard";
    let material;
    if (renderer.isWebGPURenderer) {
      if (!layer.fragmentWGSL?.trim()) {
        warnOnce2(`shader layer "${layer.name}" has no fragmentWGSL, which WebGPURenderer needs; skipping it`);
        return new SkippedLayerInstance();
      }
      if (!webgpuFactory) {
        warnOnce2("shader layers under WebGPURenderer need the '@viggle/splat-engine-three/webgpu' entry point; skipping");
        return new SkippedLayerInstance();
      }
      if (layer.vertexGLSL?.trim()) warnOnce2(`shader layer "${layer.name}": vertexGLSL is WebGL-only; using the default vertex stage`);
      material = webgpuFactory(layer, geometry);
    } else {
      const fs = layer.fragmentGLSL;
      if (!fs || !fs.trim()) throw new Error(`shader layer "${layer.name}" has no fragmentGLSL`);
      const vs = layer.vertexGLSL && layer.vertexGLSL.trim() ? layer.vertexGLSL : defaultVS(geometry);
      const err = validateShaderGLSL(ctx.scene.renderer, vs, fs);
      if (err) throw new Error(`Shader layer "${layer.name}": ${err}`);
      material = glslMaterial(layer, geometry, vs, fs);
    }
    const mat = material.material;
    applyBlend(mat, layer.blendMode !== "alpha");
    mat.depthTest = layer.depthTest ?? false;
    mat.depthWrite = layer.depthWrite ?? false;
    applyCull(mat, !!layer.cullFace);
    const mesh = new Mesh7(shaderLayerGeometry(geometry), mat);
    mesh.name = `vfx_shader_${layer.id}`;
    mesh.onBeforeRender = (r, _s, camera) => material.beforeRender(r, mesh, camera);
    const [px, py, pz] = layer.positionOffset ?? [0, 0, 0];
    mesh.position.set(px, py, pz);
    const [rx, ry, rz] = layer.rotation ?? [0, 0, 0];
    quatFromEulerDeg(rx, ry, rz, mesh.quaternion);
    mesh.scale.setScalar(layer.scale ?? 1);
    ctx.parent.add(mesh);
    return new ShaderLayerInstance(layer, mesh, material);
  }
};

// src/effects/vfx/layer-renderer.ts
var VfxLayerRegistry = class {
  _renderers = /* @__PURE__ */ new Map();
  register(renderer) {
    this._renderers.set(renderer.type, renderer);
    return this;
  }
  get(type) {
    return this._renderers.get(type);
  }
  has(type) {
    return this._renderers.has(type);
  }
};
function defaultLayerRegistry() {
  return new VfxLayerRegistry().register(new ParticleLayerRenderer()).register(new MeshLayerRenderer()).register(new SpriteLayerRenderer()).register(new ShaderLayerRenderer());
}

// src/effects/vfx/stage.ts
var VfxStage = class {
  _scene;
  _pools = /* @__PURE__ */ new Map();
  _resolveUrl;
  _renderOrder;
  _registry;
  constructor(scene, opts = {}) {
    this._scene = scene;
    this._resolveUrl = opts.resolveUrl;
    this._renderOrder = opts.renderOrder ?? opts.layerId;
    this._registry = opts.registry ?? defaultLayerRegistry();
  }
  /** The scene effects draw in. */
  get scene() {
    return this._scene;
  }
  /** The renderer effects draw with. */
  get renderer() {
    return this._scene.renderer;
  }
  /** Parent of every effect this stage creates. */
  get contentRoot() {
    return this._scene.contentRoot;
  }
  get renderOrder() {
    return this._renderOrder;
  }
  get registry() {
    return this._registry;
  }
  // ── Gameplay path: register once, play many times ───────────────────────
  /** Register a prefab under `name`. Allocates a pool of `poolSize` instances
   *  eagerly so first-spawn doesn't pay the allocation cost. Re-registering
   *  the same name disposes the previous pool. */
  register(name, prefab, poolSize = 8) {
    const existing = this._pools.get(name);
    if (existing) existing.destroy();
    const pool = new VfxPool(prefab, this._scene, this._scene.contentRoot, poolSize);
    this._pools.set(name, pool);
  }
  /** Fire one shot of a registered prefab at `pos`. Returns false if no
   *  prefab is registered under that name. Caller doesn't keep a handle -
   *  the pool reuses the slot when the effect finishes. */
  play(name, pos, opts) {
    const pool = this._pools.get(name);
    if (!pool) return false;
    pool.spawn(pos, opts);
    return true;
  }
  // ── Editor / cutscene path: handle-controlled live instance ──────────────
  /** Compile JSON layer data into a runnable prefab. Uses the stage's
   *  registry + resolveUrl + renderOrder defaults. The returned prefab can be
   *  passed to `spawn` (handle path) or `register` (pool path) interchangeably. */
  buildPrefab(data) {
    return new JsonVfxPrefab(data, this._registry, this._resolveUrl, this._renderOrder);
  }
  /** Create one instance you own. Returns the live handle - drive it with
   *  spawn(pos) / update(dt) / dispose() yourself. Bypasses the pool. */
  spawn(prefab) {
    return prefab.create(this._scene, this._scene.contentRoot);
  }
  // ── Shared ──────────────────────────────────────────────────────────────
  /** Tick every registered pool. Drive this from your scene's update loop.
   *  Handle-instances (from `spawn`) are NOT ticked here - caller owns the
   *  update loop for those. */
  update(dt) {
    for (const pool of this._pools.values()) pool.update(dt);
  }
  /** Dispose every registered pool, and what {@link prewarmJsonVfxPrefabs}
   *  kept warm. Does NOT dispose handle-instances - caller is responsible
   *  for those. */
  destroy() {
    for (const pool of this._pools.values()) pool.destroy();
    this._pools.clear();
    for (const instance of this._warm) instance.dispose();
    this._warm.length = 0;
  }
  /**
   * Hold hidden instances until {@link destroy}, so the shader programs they
   * compiled stay cached: three.js frees a program once no material uses it.
   * @internal
   */
  keepWarm(instances) {
    this._warm.push(...instances);
  }
  _warm = [];
};

// src/effects/vfx/prewarm.ts
import { Group as Group6 } from "three";
async function prewarmJsonVfxPrefabs(stage, dataFile, resolveUrl2) {
  const tmp = [];
  const origin = { x: 0, y: 0, z: 0 };
  const holder = new Group6();
  holder.name = "vfx_prewarm";
  stage.contentRoot.add(holder);
  for (const [, data] of Object.entries(dataFile)) {
    try {
      const prefab = resolveUrl2 ? new JsonVfxPrefab(data, stage.registry, resolveUrl2, stage.renderOrder) : stage.buildPrefab(data);
      const instance = prefab.create(stage.scene, holder);
      instance.spawn(origin);
      tmp.push(instance);
    } catch (err) {
      console.warn("[VFX prewarm] failed to build prefab; skipping:", err);
    }
  }
  const { scene } = stage;
  try {
    await scene.renderer.compileAsync(scene.threeScene, scene.camera);
  } finally {
    for (const instance of tmp) instance.reset();
    holder.removeFromParent();
    stage.keepWarm(tmp);
  }
}

// src/presets/camera/third-person-camera.ts
import { Matrix4 as Matrix410, Quaternion as Quaternion10, Vector3 as Vector320 } from "three";
var _up3 = new Vector320(0, 1, 0);
var _look = new Matrix410();
var _parentQuat2 = new Quaternion10();
var ThirdPersonCamera = class {
  yaw = 0;
  pitch;
  distance;
  height;
  mouseSensitivity;
  /** When false, mouse-look stops mutating yaw/pitch and the canvas no
   *  longer grabs pointer lock. The follow `update()` still runs, so a
   *  scripted camera move (e.g. a death cutscene) can drive yaw/pitch/
   *  distance/height itself without the player fighting it. Setting this
   *  false also releases an active pointer lock. */
  get inputEnabled() {
    return this._inputEnabled;
  }
  set inputEnabled(v) {
    this._inputEnabled = v;
    if (!v && this._host && document.pointerLockElement === this._host.canvas) {
      document.exitPointerLock();
    }
  }
  _target;
  _host = null;
  _pointerLocked = false;
  _inputEnabled = true;
  _scratchPos = new Vector320();
  _scratchLook = new Vector320();
  constructor(config) {
    this._target = config.target;
    this.distance = config.distance ?? 4;
    this.height = config.height ?? 1.2;
    this.pitch = config.pitch ?? 15;
    this.mouseSensitivity = config.mouseSensitivity ?? 0.2;
  }
  attach(host) {
    if (this._host) throw new Error("[ThirdPersonCamera] already attached");
    this._host = host;
    host.canvas.addEventListener("click", this._onClickToLock);
    document.addEventListener("pointerlockchange", this._onLockChange);
    document.addEventListener("mousemove", this._onMouseMove);
  }
  detach() {
    if (!this._host) return;
    const { canvas } = this._host;
    canvas.removeEventListener("click", this._onClickToLock);
    document.removeEventListener("pointerlockchange", this._onLockChange);
    document.removeEventListener("mousemove", this._onMouseMove);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    this._host = null;
  }
  /** Place the camera for this frame. Call after the target has moved. */
  update(_dt) {
    if (!this._host) return;
    const t = this._target();
    const yawRad = this.yaw * Math.PI / 180;
    const pitchRad = this.pitch * Math.PI / 180;
    const horiz = this.distance * Math.cos(pitchRad);
    const vert = this.distance * Math.sin(pitchRad);
    const pos = this._scratchPos.set(
      t.x + Math.sin(yawRad) * horiz,
      t.y + this.height + vert,
      t.z + Math.cos(yawRad) * horiz
    );
    const look = this._scratchLook.set(t.x, t.y + this.height, t.z);
    const cam = this._host.camera;
    cam.quaternion.setFromRotationMatrix(_look.lookAt(pos, look, _up3));
    const parent = cam.parent;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      cam.quaternion.premultiply(parent.getWorldQuaternion(_parentQuat2).invert());
      parent.worldToLocal(pos);
    }
    cam.position.copy(pos);
    cam.updateMatrixWorld();
  }
  _onClickToLock = () => {
    if (!this._inputEnabled || this._pointerLocked || !this._host) return;
    const p = this._host.canvas.requestPointerLock();
    p?.catch(() => {
    });
  };
  _onLockChange = () => {
    this._pointerLocked = !!this._host && document.pointerLockElement === this._host.canvas;
  };
  _onMouseMove = (e) => {
    if (!this._inputEnabled || !this._pointerLocked) return;
    this.yaw -= e.movementX * this.mouseSensitivity;
    this.pitch = Math.max(-30, Math.min(70, this.pitch + e.movementY * this.mouseSensitivity));
  };
};

// src/presets/character/character-reveal.ts
var easeOut = (t) => 1 - (1 - t) * (1 - t);
var DEFAULT_REVEAL_PRESET = Object.freeze({
  duration: 500,
  ease: easeOut,
  settleFrameMs: 24,
  settleTimeoutMs: 400,
  interruptedDuration: 180
});
function playReveal(incoming, options = {}) {
  const preset = { ...DEFAULT_REVEAL_PRESET, ...options.preset };
  const outgoing = options.outgoing ?? null;
  const from = Math.min(1, Math.max(0, options.from ?? 0));
  const engine = incoming.armature.engine;
  if (preset.look) {
    incoming.setRevealLook(preset.look);
    outgoing?.setRevealLook(preset.look);
  }
  let amount = from;
  let duration = preset.duration * (1 - from);
  let progress = 0;
  let previous = performance.now();
  const started = previous;
  let done = false;
  let resolve;
  const finished = new Promise((r) => {
    resolve = r;
  });
  const apply = (value) => {
    amount = value;
    incoming.setReveal(value);
    outgoing?.setReveal(value, true);
    options.onProgress?.(value);
  };
  const end = (completed) => {
    if (done) return;
    done = true;
    removeTick?.();
    resolve(completed);
  };
  function tick() {
    if (done) return;
    if (incoming.destroyed || outgoing?.destroyed) {
      end(false);
      return;
    }
    const now2 = performance.now();
    const gap = now2 - previous;
    previous = now2;
    if (progress === 0 && gap > preset.settleFrameMs && now2 - started < preset.settleTimeoutMs) {
      return;
    }
    progress = duration > 0 ? Math.min(1, progress + Math.max(0, gap) / duration) : 1;
    apply(from + (1 - from) * preset.ease(progress));
    if (progress >= 1) end(true);
  }
  let removeTick = null;
  if (!engine || duration <= 0) {
    apply(1);
    end(true);
  } else {
    apply(from);
    removeTick = engine.addUpdater(tick);
  }
  return {
    finished,
    get amount() {
      return amount;
    },
    speedUp(ms = preset.interruptedDuration) {
      duration = Math.min(duration, ms * (1 - from));
    },
    cancel() {
      end(false);
    }
  };
}

// src/skeletal/body-parts.ts
var BodyPart = {
  Torso: 0,
  Head: 1,
  LeftUpperArm: 2,
  LeftLowerArm: 3,
  LeftHand: 4,
  RightUpperArm: 5,
  RightLowerArm: 6,
  RightHand: 7,
  LeftUpperLeg: 8,
  LeftLowerLeg: 9,
  LeftFoot: 10,
  RightUpperLeg: 11,
  RightLowerLeg: 12,
  RightFoot: 13
};
var NUM_BODY_PARTS = 14;
var SUFFIX_LEFT = /(_l|_left|\.l|\.left)$/i;
var SUFFIX_RIGHT = /(_r|_right|\.r|\.right)$/i;
function sideOf(name) {
  if (SUFFIX_LEFT.test(name)) return "l";
  if (SUFFIX_RIGHT.test(name)) return "r";
  return null;
}
function classifyBone(boneName) {
  const n = boneName.toLowerCase();
  const side = sideOf(n);
  if (n.startsWith("facial_") || n === "head" || n.startsWith("neck")) {
    return BodyPart.Head;
  }
  if (n.startsWith("spine") || n === "pelvis" || n === "root") {
    return BodyPart.Torso;
  }
  if (side) {
    if (n.startsWith("hand") || n.includes("metacarpal") || n.startsWith("thumb") || n.startsWith("index_0") || n.startsWith("middle_0") || n.startsWith("ring_0") || n.startsWith("pinky_0")) {
      return side === "l" ? BodyPart.LeftHand : BodyPart.RightHand;
    }
    if (n.startsWith("lowerarm") || n.includes("forearm")) {
      return side === "l" ? BodyPart.LeftLowerArm : BodyPart.RightLowerArm;
    }
    if (n.startsWith("upperarm") || n.startsWith("clavicle") || n.startsWith("shoulder")) {
      return side === "l" ? BodyPart.LeftUpperArm : BodyPart.RightUpperArm;
    }
    if (n.startsWith("foot") || n.startsWith("ball") || n.includes("toe")) {
      return side === "l" ? BodyPart.LeftFoot : BodyPart.RightFoot;
    }
    if (n.startsWith("calf") || n.startsWith("shin") || n.startsWith("lowerleg")) {
      return side === "l" ? BodyPart.LeftLowerLeg : BodyPart.RightLowerLeg;
    }
    if (n.startsWith("thigh") || n.startsWith("upperleg")) {
      return side === "l" ? BodyPart.LeftUpperLeg : BodyPart.RightUpperLeg;
    }
  }
  return BodyPart.Torso;
}
function buildBoneToGroup(boneNames) {
  const out = new Uint8Array(boneNames.length);
  for (let i = 0; i < boneNames.length; i++) {
    out[i] = classifyBone(boneNames[i] ?? "");
  }
  return out;
}
function bodyPartLabel(p) {
  switch (p) {
    case BodyPart.Torso:
      return "Torso";
    case BodyPart.Head:
      return "Head";
    case BodyPart.LeftUpperArm:
      return "L Upper Arm";
    case BodyPart.LeftLowerArm:
      return "L Lower Arm";
    case BodyPart.LeftHand:
      return "L Hand";
    case BodyPart.RightUpperArm:
      return "R Upper Arm";
    case BodyPart.RightLowerArm:
      return "R Lower Arm";
    case BodyPart.RightHand:
      return "R Hand";
    case BodyPart.LeftUpperLeg:
      return "L Upper Leg";
    case BodyPart.LeftLowerLeg:
      return "L Lower Leg";
    case BodyPart.LeftFoot:
      return "L Foot";
    case BodyPart.RightUpperLeg:
      return "R Upper Leg";
    case BodyPart.RightLowerLeg:
      return "R Lower Leg";
    case BodyPart.RightFoot:
      return "R Foot";
  }
}
var ALL_BODY_PARTS = [
  BodyPart.Torso,
  BodyPart.Head,
  BodyPart.LeftUpperArm,
  BodyPart.LeftLowerArm,
  BodyPart.LeftHand,
  BodyPart.RightUpperArm,
  BodyPart.RightLowerArm,
  BodyPart.RightHand,
  BodyPart.LeftUpperLeg,
  BodyPart.LeftLowerLeg,
  BodyPart.LeftFoot,
  BodyPart.RightUpperLeg,
  BodyPart.RightLowerLeg,
  BodyPart.RightFoot
];

// src/presets/character/body-shape.ts
var SPINE_BONES = ["spine_01", "spine_02", "spine_03", "spine_04", "spine_05"];
var NECK_BONES = ["neck_01", "neck_02"];
var ARM_BONES = ["upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r"];
var LEG_BONES = ["thigh_l", "thigh_r", "calf_l", "calf_r"];
var HAND_BONES = ["hand_l", "hand_r"];
var FOOT_BONES = ["foot_l", "foot_r", "ball_l", "ball_r"];
function buildStretch(boneNames, spec) {
  const girthBase = spec.torsoGirthBase ?? 1;
  const girthTop = spec.torsoGirthTop ?? girthBase;
  const armAlong = spec.armAlong ?? spec.limbAlong;
  const armGirth = spec.armGirth ?? spec.limbGirth ?? 1;
  const legAlong = spec.legAlong ?? spec.limbAlong;
  const legGirth = spec.legGirth ?? spec.limbGirth ?? 1;
  const has = new Set(boneNames);
  const factors = { head: spec.head };
  SPINE_BONES.forEach((name, i) => {
    const t = i / (SPINE_BONES.length - 1);
    const g = girthBase + (girthTop - girthBase) * t;
    factors[name] = { along: spec.torsoAlong, width: g, thickness: g };
  });
  for (const name of NECK_BONES) factors[name] = { along: spec.neckAlong ?? spec.torsoAlong };
  for (const name of ARM_BONES) factors[name] = { along: armAlong, width: armGirth, thickness: armGirth };
  for (const name of LEG_BONES) factors[name] = { along: legAlong, width: legGirth, thickness: legGirth };
  if (spec.hands !== void 0) {
    for (const name of HAND_BONES) if (has.has(name)) factors[name] = spec.hands;
  }
  if (spec.feet !== void 0) {
    for (const name of FOOT_BONES) if (has.has(name)) factors[name] = spec.feet;
  }
  for (const name of boneNames) if (name.startsWith("FACIAL_")) factors[name] = spec.head;
  return factors;
}
var BODY_PART_SLUGS = [
  ["torso", BodyPart.Torso],
  ["head", BodyPart.Head],
  ["left_upper_arm", BodyPart.LeftUpperArm],
  ["left_lower_arm", BodyPart.LeftLowerArm],
  ["left_hand", BodyPart.LeftHand],
  ["right_upper_arm", BodyPart.RightUpperArm],
  ["right_lower_arm", BodyPart.RightLowerArm],
  ["right_hand", BodyPart.RightHand],
  ["left_upper_leg", BodyPart.LeftUpperLeg],
  ["left_lower_leg", BodyPart.LeftLowerLeg],
  ["left_foot", BodyPart.LeftFoot],
  ["right_upper_leg", BodyPart.RightUpperLeg],
  ["right_lower_leg", BodyPart.RightLowerLeg],
  ["right_foot", BodyPart.RightFoot]
];
var SLUG_TO_PART = new Map(BODY_PART_SLUGS);
var BodyShapeVariant = class _BodyShapeVariant {
  _character;
  _boneNames;
  /** Bone names per body part (legacy flat-map path), `[BodyPart] → names`. */
  _partBoneNames;
  constructor(character, boneNames) {
    this._character = character;
    this._boneNames = boneNames;
    const boneToGroup = buildBoneToGroup(boneNames);
    this._partBoneNames = Array.from({ length: NUM_BODY_PARTS }, () => []);
    const n = Math.min(character.armature.numBones, boneToGroup.length);
    for (let i = 0; i < n; i++) this._partBoneNames[boneToGroup[i]].push(boneNames[i]);
  }
  /**
   * Bind to the host character's rig. Synchronous - the armature must already
   * be attached to an engine, whose skeleton library names its bones
   * (441-bone facial rigs resolve through `armature.rigBoneNames`).
   */
  static create(character) {
    const names = character.armature.rigBoneNames;
    if (names.length === 0) {
      throw new Error(
        "BodyShapeVariant.create: no bone names for this rig - the character is not attached to an engine"
      );
    }
    return new _BodyShapeVariant(character, names);
  }
  /**
   * Apply a {@link ProportionSpec}. Takes effect on the next armature update.
   * `armOutDeg` is carried on the spec but not previewed (animation-layer
   * concern).
   */
  setSpec(spec) {
    this._character.armature.setBoneStretch(buildStretch(this._boneNames, spec));
    this._character.requestSort();
  }
  /**
   * Legacy flat shape: uniform multiplier per body part, keyed by
   * {@link BODY_PART_SLUGS} (`'torso'`, `'left_upper_arm'`, …). Unknown keys
   * and non-finite values are ignored. Prefer {@link setSpec}.
   */
  setScalesByName(scales) {
    const factors = {};
    for (const [slug, v] of Object.entries(scales)) {
      const part = SLUG_TO_PART.get(slug);
      if (part === void 0 || !Number.isFinite(v) || v === 1) continue;
      for (const name of this._partBoneNames[part]) factors[name] = v;
    }
    this._character.armature.setBoneStretch(Object.keys(factors).length ? factors : null);
    this._character.requestSort();
  }
  /** Return the character to its unstretched proportions. */
  reset() {
    this._character.armature.setBoneStretch(null);
    this._character.requestSort();
  }
  /** Alias of {@link reset} - detach the stretch entirely. */
  destroy() {
    this.reset();
  }
};

// src/presets/character/socket-loadout.ts
function isSocketRemoval(o) {
  return o.hide === true || o.item == null;
}
function mergeSocketLoadout(base, overrides) {
  const bySocket = /* @__PURE__ */ new Map();
  if (base) {
    for (const socket of Object.keys(base)) {
      const item = base[socket];
      if (item) bySocket.set(socket, item);
    }
  }
  if (overrides) {
    for (const o of overrides) {
      if (!o || !o.socket) continue;
      if (isSocketRemoval(o)) {
        bySocket.delete(o.socket);
      } else {
        bySocket.set(o.socket, o.item);
      }
    }
  }
  const out = [];
  for (const [socket, item] of bySocket) out.push({ socket, item });
  return out;
}

// src/presets/visual/bone-overlay.ts
import { BufferAttribute as BufferAttribute6, BufferGeometry as BufferGeometry7, DynamicDrawUsage as DynamicDrawUsage3, LineBasicMaterial as LineBasicMaterial2, LineSegments as LineSegments2 } from "three";
var FACIAL_PREFIX2 = "FACIAL_";
var OVERLAY_RENDER_ORDER = 1e6;
var BoneOverlay = class _BoneOverlay {
  /** Draw the overlay this frame? Cheap to toggle - no scene graph churn. */
  enabled;
  _armature = null;
  _material;
  _lines;
  _includeFacial;
  /** Per-bone draw filter, rebuilt when the armature (rig) changes. */
  _boneVisible = [];
  _offUpdate;
  /** Create a bone overlay bound to `scene`. Assign {@link armature} to pick
   *  which rig it draws. */
  static create(scene, opts) {
    return new _BoneOverlay(scene, opts);
  }
  constructor(scene, opts) {
    this._includeFacial = opts?.includeFacial ?? false;
    this.enabled = opts?.enabled ?? false;
    this._material = new LineBasicMaterial2({
      color: opts?.color ?? "#40ffa0",
      depthTest: false,
      depthWrite: false,
      transparent: true
    });
    const geometry = new BufferGeometry7().setAttribute("position", new BufferAttribute6(new Float32Array(0), 3));
    this._lines = new LineSegments2(geometry, this._material);
    this._lines.name = "boneOverlay";
    this._lines.frustumCulled = false;
    this._lines.renderOrder = OVERLAY_RENDER_ORDER;
    this._lines.visible = false;
    scene.threeScene.add(this._lines);
    this._offUpdate = scene.on("update", () => this._draw());
  }
  /** The rig being visualized. Set `null` to blank the overlay (e.g. between
   *  character swaps) without destroying it. */
  get armature() {
    return this._armature;
  }
  set armature(a) {
    this._armature = a;
    this._boneVisible = [];
  }
  /** Change the line color at runtime. */
  setColor(hex) {
    this._material.color.set(hex);
  }
  /** Unhook from the scene's update loop and remove the lines. The overlay is unusable afterwards. */
  destroy() {
    this._offUpdate();
    this._armature = null;
    this._lines.removeFromParent();
    this._lines.geometry.dispose();
    this._material.dispose();
  }
  /** Which bones to draw: all, or all but the facial ones. */
  _resolveFilter(arm) {
    const numBones = arm.numBones;
    const visible = Array.from({ length: numBones }, () => true);
    if (this._includeFacial) return visible;
    const names = arm.rigBoneNames;
    const n = Math.min(numBones, names.length);
    for (let i = 0; i < n; i++) {
      if (names[i].startsWith(FACIAL_PREFIX2)) visible[i] = false;
    }
    return visible;
  }
  _draw() {
    const lines = this._lines;
    lines.visible = false;
    if (!this.enabled) return;
    const arm = this._armature;
    const parents = arm?.armatureData.stdMaleParents;
    if (!arm || !parents) return;
    const numBones = arm.numBones;
    if (this._boneVisible.length !== numBones) this._boneVisible = this._resolveFilter(arm);
    let attr = lines.geometry.getAttribute("position");
    if (attr.count < numBones * 2) {
      attr = new BufferAttribute6(new Float32Array(numBones * 2 * 3), 3).setUsage(DynamicDrawUsage3);
      lines.geometry.dispose();
      lines.geometry = new BufferGeometry7().setAttribute("position", attr);
    }
    const out = attr.array;
    let n = 0;
    for (let i = 0; i < numBones; i++) {
      const pi = parents[i];
      if (pi < 0 || !this._boneVisible[i] || !this._boneVisible[pi]) continue;
      const childM = arm.getBoneWorldMatrix(i);
      const parentM = arm.getBoneWorldMatrix(pi);
      if (!childM || !parentM) continue;
      out.set(parentM.data.subarray(12, 15), n * 3);
      out.set(childM.data.subarray(12, 15), n * 3 + 3);
      n += 2;
    }
    if (n === 0) return;
    attr.needsUpdate = true;
    lines.geometry.setDrawRange(0, n);
    lines.visible = true;
  }
};

// src/presets/vfx/mesh-flash.ts
import { Color as Color12, Mesh as Mesh8, MeshBasicMaterial as MeshBasicMaterial5, SphereGeometry } from "three";
var MeshFlash = class {
  _duration;
  _peakRadius;
  _material;
  /** PlayCanvas's sphere primitive: radius 0.5, 16 x 16 bands. */
  _geometry = new SphereGeometry(0.5, 16, 16);
  constructor(opts = {}) {
    this._duration = opts.duration ?? 0.4;
    this._peakRadius = opts.peakRadius ?? 0.5;
    this._material = new MeshBasicMaterial5({
      color: setEmissive(new Color12(), opts.color ?? [1, 0.8, 0.4], 1),
      depthWrite: false,
      opacity: 1
    });
    applyBlend(this._material, true);
  }
  create(_scene, parent) {
    return new MeshFlashInstance(parent, this._geometry, this._material, this._duration, this._peakRadius);
  }
  /** Update the shared emissive color in-place. Affects all active instances. */
  setColor(rgb) {
    setEmissive(this._material.color, rgb, 1);
  }
  dispose() {
    this._material.dispose();
    this._geometry.dispose();
  }
};
var MeshFlashInstance = class {
  _mesh;
  _material;
  _duration;
  _peakRadius;
  _baseScale = 1;
  _age = 0;
  constructor(parent, geometry, material, duration, peakRadius) {
    this._material = material;
    this._duration = duration;
    this._peakRadius = peakRadius;
    this._mesh = new Mesh8(geometry, material);
    this._mesh.name = "vfx-flash";
    this._mesh.visible = false;
    parent.add(this._mesh);
  }
  spawn(pos) {
    this._mesh.position.set(pos.x, pos.y, pos.z);
    this._age = 0;
    this._mesh.scale.setScalar(0.05 * this._baseScale);
    this._mesh.visible = true;
  }
  update(dt) {
    this._age += dt;
    const t = this._age / this._duration;
    if (t >= 1) return true;
    const k = 1 - (1 - t) * (1 - t);
    this._mesh.scale.setScalar((0.05 + (this._peakRadius * 2 - 0.05) * k) * this._baseScale);
    this._material.opacity = 1 - t;
    return false;
  }
  reset() {
    this._mesh.visible = false;
  }
  dispose() {
    this._mesh.removeFromParent();
  }
  setScale(s) {
    this._baseScale = s;
  }
};

// src/loader/shared/glb.ts
var glbLoader = null;
function setGlbLoader(loader) {
  glbLoader = loader;
}
function loadGlbFromUrl(a, b, c) {
  const url = typeof b === "string" ? b : a;
  const callback = typeof b === "string" ? c : b;
  const loading = cachedFetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const base = url.slice(0, url.lastIndexOf("/") + 1);
    glbLoader ??= new (await import("three/addons/loaders/GLTFLoader.js")).GLTFLoader();
    return glbLoader.parseAsync(buffer, base);
  });
  if (callback) {
    loading.then((gltf) => callback(null, gltf), (err) => callback(String(err), null));
  }
  return loading;
}

// src/relight/splat-relight.ts
import {
  BasicShadowMap,
  Bone,
  Box3 as Box32,
  BufferAttribute as BufferAttribute8,
  BufferGeometry as BufferGeometry9,
  Color as Color15,
  DataTexture as DataTexture7,
  DepthTexture,
  DirectionalLight,
  LinearSRGBColorSpace as LinearSRGBColorSpace2,
  Matrix4 as Matrix414,
  Mesh as Mesh11,
  MeshMatcapMaterial,
  NearestFilter as NearestFilter4,
  PCFShadowMap,
  PointLight as PointLight2,
  SRGBColorSpace as SRGBColorSpace6,
  Skeleton as Skeleton2,
  SkinnedMesh as SkinnedMesh2,
  Uint16BufferAttribute,
  VSMShadowMap,
  WebGLRenderTarget as WebGLRenderTarget3,
  Vector3 as Vector325
} from "three";

// src/proxy/environment-input.ts
function cropInputToWorldBox(input, localToWorld, min, max) {
  const p = input.positions;
  const n = Math.floor(p.length / 3);
  const m = localToWorld;
  const keep = new Uint8Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    if (wx < min.x || wy < min.y || wz < min.z || wx > max.x || wy > max.y || wz > max.z) continue;
    keep[i] = 1;
    kept++;
  }
  if (kept === n) return input;
  const positions = new Float32Array(kept * 3);
  const opacities = input.opacities ? new Float32Array(kept) : void 0;
  let w = 0;
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue;
    positions[w * 3] = p[i * 3];
    positions[w * 3 + 1] = p[i * 3 + 1];
    positions[w * 3 + 2] = p[i * 3 + 2];
    if (opacities) opacities[w] = input.opacities[i];
    w++;
  }
  return { positions, opacities };
}

// src/proxy/environment-source.ts
import { Matrix4 as Matrix411 } from "three";

// src/proxy/splat-source.ts
import { DataUtils as DataUtils3 } from "three";
var INFLUENCES = 4;
function proxyInputFromSplat(splat, armature, engine) {
  const n = splat.numSplats;
  const positions = new Float32Array(splat.packed.centers.subarray(0, n * 3));
  const opacities = alphasOf(splat.packed);
  const weights = splat.splatWeights;
  if (!weights || !armature) return { positions, opacities };
  const numBones = armature.numBones;
  const remap = buildSourceBoneRemap(splat, numBones, engine.skeletonLibrary);
  const boneIndices = new Uint32Array(n * INFLUENCES);
  const boneWeights = new Float32Array(n * INFLUENCES);
  for (let i = 0; i < n * INFLUENCES; i++) {
    const raw = weights.indices[i];
    const target = remap ? remap[raw] ?? -1 : raw;
    if (target < 0 || target >= numBones) continue;
    boneIndices[i] = target;
    boneWeights[i] = weights.weights[i];
  }
  return { positions, opacities, boneIndices, boneWeights };
}
function alphasOf(packed) {
  const n = packed.numSplats;
  const out = new Float32Array(n);
  const color = packed.color;
  for (let i = 0; i < n; i++) out[i] = DataUtils3.fromHalfFloat(color[i * 4 + 3]);
  return out;
}

// src/proxy/environment-source.ts
function maxAxisScale(localToWorld) {
  const d = localToWorld.elements;
  const sx = Math.hypot(d[0], d[1], d[2]);
  const sy = Math.hypot(d[4], d[5], d[6]);
  const sz = Math.hypot(d[8], d[9], d[10]);
  return Math.max(sx, sy, sz, 1e-6);
}
var _relative = new Matrix411();
function proxyInputFromEnvironment(env) {
  const splat = env.splat;
  if (!splat) return null;
  const t0 = performance.now();
  const n = splat.numSplats;
  const positions = new Float32Array(splat.packed.centers.subarray(0, n * 3));
  if (splat.object3D !== env.object3D) {
    env.object3D.updateWorldMatrix(true, true);
    _relative.copy(env.object3D.matrixWorld).invert().multiply(splat.object3D.matrixWorld);
    const m = _relative.elements;
    for (let i = 0; i < n * 3; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      positions[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      positions[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      positions[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
  }
  const input = { positions, opacities: alphasOf(splat.packed) };
  return { input, lodLevel: null, lodLevels: 1, loadMs: performance.now() - t0 };
}

// src/proxy/proxy-debug.ts
import { BufferAttribute as BufferAttribute7, BufferGeometry as BufferGeometry8, Color as Color13, DynamicDrawUsage as DynamicDrawUsage4, LineBasicMaterial as LineBasicMaterial3, LineSegments as LineSegments3 } from "three";
var ProxyMeshDebug = class _ProxyMeshDebug {
  /** What to draw. Cheap to flip - no rebuild, no scene-graph churn. */
  mode;
  /**
   * Rig to skin the lines by. `null` draws the geometry where it was built,
   * which is right for a static capture and wrong for a character.
   *
   * The surface must be in BIND space, which is what the voxelizer produces
   * when it is fed the splats' rest positions.
   */
  armature = null;
  /**
   * Object the surface was built in the local space of, for a static proxy -
   * a splat that no armature drives. Ignored while {@link armature} is set,
   * whose chain already ends in world space. `null` draws the positions as
   * world-space.
   */
  node = null;
  _color;
  _voxelColor;
  _material;
  _lines;
  _offPreRender;
  _mesh = null;
  _voxels = null;
  /** The set {@link _lines} currently holds a buffer for. */
  _shown = null;
  /** `boneWorld[i] * inverseBindPose[i]`, rebuilt each drawn frame. */
  _skin = [];
  static create(scene, opts) {
    return new _ProxyMeshDebug(scene, opts);
  }
  constructor(scene, opts) {
    this._color = new Color13(opts?.color ?? "#22d3ee");
    this._voxelColor = new Color13(opts?.voxelColor ?? "#f59e0b");
    this.mode = opts?.mode ?? "off";
    this._material = new LineBasicMaterial3({
      depthTest: opts?.depthTest ?? false,
      depthWrite: false,
      transparent: true,
      toneMapped: false
    });
    this._lines = new LineSegments3(new BufferGeometry8(), this._material);
    this._lines.name = "proxy-mesh-debug";
    this._lines.frustumCulled = false;
    this._lines.renderOrder = 1e6;
    this._lines.visible = false;
    scene.threeScene.add(this._lines);
    this._offPreRender = scene.on("preRender", () => this._draw());
  }
  /** The reconstructed surface, for `mesh` mode. `null` blanks that mode. */
  setMesh(result) {
    this._mesh = result ? lineSetOf(result) : null;
  }
  /**
   * The blocky cell boundary, for `voxels` mode. Pass a build made with
   * `{ surface: 'blocky', smoothIterations: 0 }` over the SAME input and voxel
   * size - previewing the cells means showing the cells, whatever finish the
   * real mesh is using.
   */
  setVoxels(result) {
    this._voxels = result ? lineSetOf(result) : null;
  }
  /** Line segments the current mode would submit. For a HUD. */
  get lineCount() {
    const set = this.mode === "voxels" ? this._voxels : this.mode === "mesh" ? this._mesh : null;
    return set ? set.edges.length / 2 : 0;
  }
  destroy() {
    this._offPreRender();
    this._lines.removeFromParent();
    this._lines.geometry.dispose();
    this._material.dispose();
    this.armature = null;
    this.node = null;
    this._mesh = null;
    this._voxels = null;
    this._shown = null;
  }
  _draw() {
    const set = this.mode === "voxels" ? this._voxels : this.mode === "mesh" ? this._mesh : null;
    this._lines.visible = !!set && set.edges.length > 0;
    if (!set || !this._lines.visible) return;
    if (this._shown !== set) {
      const geometry = new BufferGeometry8();
      const attr = new BufferAttribute7(set.buffer, 3);
      attr.setUsage(DynamicDrawUsage4);
      geometry.setAttribute("position", attr);
      this._lines.geometry.dispose();
      this._lines.geometry = geometry;
      this._shown = set;
    }
    this._material.color.copy(this.mode === "voxels" ? this._voxelColor : this._color);
    this._deform(set);
    const buf = set.buffer;
    const world = set.world;
    const edges = set.edges;
    for (let e = 0, w = 0; e < edges.length; e++, w += 3) {
      const v = edges[e] * 3;
      buf[w] = world[v];
      buf[w + 1] = world[v + 1];
      buf[w + 2] = world[v + 2];
    }
    this._lines.geometry.getAttribute("position").needsUpdate = true;
  }
  /**
   * Bind-space vertices to world, by linear blend skinning.
   *
   * The chain is `boneWorld * inverseBindPose * v`, with no object transform
   * in it: the relight's skinned proxy evaluates
   * `objectWorld * inv(objectWorld) * boneWorld * invBind * v`, in which the
   * object transform cancels. Applying it here as well would put the overlay
   * somewhere the mesh is not, by exactly that transform.
   */
  _deform(set) {
    const arm = this.armature;
    const world = set.world;
    const rest = set.rest;
    if (!arm || !set.boneIndices || !set.boneWeights) {
      if (!this.node) {
        world.set(rest);
        return;
      }
      this.node.updateWorldMatrix(true, false);
      const m = this.node.matrixWorld.elements;
      for (let v = 0; v < rest.length; v += 3) {
        const rx = rest[v], ry = rest[v + 1], rz = rest[v + 2];
        world[v] = m[0] * rx + m[4] * ry + m[8] * rz + m[12];
        world[v + 1] = m[1] * rx + m[5] * ry + m[9] * rz + m[13];
        world[v + 2] = m[2] * rx + m[6] * ry + m[10] * rz + m[14];
      }
      return;
    }
    const boneWorld = arm.boneWorldMatrices;
    const invBind = arm.inverseBindPose;
    const numBones = Math.min(boneWorld.length, invBind.length);
    if (numBones === 0) {
      world.set(rest);
      return;
    }
    while (this._skin.length < numBones) this._skin.push(new Mat4());
    for (let i = 0; i < numBones; i++) this._skin[i].mul2(boneWorld[i], invBind[i]);
    const idx2 = set.boneIndices;
    const wts = set.boneWeights;
    const count = rest.length / 3;
    for (let v = 0; v < count; v++) {
      const rx = rest[v * 3], ry = rest[v * 3 + 1], rz = rest[v * 3 + 2];
      let ox = 0, oy = 0, oz = 0, total = 0;
      for (let j = 0; j < 4; j++) {
        const w = wts[v * 4 + j];
        if (!(w > 0)) continue;
        const b = idx2[v * 4 + j];
        if (b < 0 || b >= numBones) continue;
        const m = this._skin[b].data;
        ox += w * (m[0] * rx + m[4] * ry + m[8] * rz + m[12]);
        oy += w * (m[1] * rx + m[5] * ry + m[9] * rz + m[13]);
        oz += w * (m[2] * rx + m[6] * ry + m[10] * rz + m[14]);
        total += w;
      }
      if (total > 0) {
        world[v * 3] = ox;
        world[v * 3 + 1] = oy;
        world[v * 3 + 2] = oz;
      } else {
        world[v * 3] = rx;
        world[v * 3 + 1] = ry;
        world[v * 3 + 2] = rz;
      }
    }
  }
};
function lineSetOf(result) {
  const seen = /* @__PURE__ */ new Set();
  const edges = [];
  const stride = result.vertexCount;
  const quads = result.quads;
  for (let f = 0; f < quads.length; f += 4) {
    for (let k = 0; k < 4; k++) {
      const a = quads[f + k];
      const b = quads[f + (k + 1 & 3)];
      const key = a < b ? a * stride + b : b * stride + a;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(a, b);
    }
  }
  return {
    rest: result.positions,
    world: new Float32Array(result.positions.length),
    boneIndices: result.boneIndices,
    boneWeights: result.boneWeights,
    edges: new Uint32Array(edges),
    buffer: new Float32Array(edges.length * 3)
  };
}

// src/proxy/voxelizer.ts
var EXTRACTION_MARGIN = 2;
var defaultProxySettings = Object.freeze({
  surface: "smooth",
  voxelSize: 0.025,
  opacityThreshold: 0.04,
  dilate: 0,
  smoothIterations: 3,
  floorFill: false,
  mergeCoplanar: false,
  maxVoxels: 4e6
});
function alphaFromLogits(logits) {
  const out = new Float32Array(logits.length);
  for (let i = 0; i < logits.length; i++) out[i] = 1 / (1 + Math.exp(-logits[i]));
  return out;
}
var BONE_KEY_STRIDE = 1 << 20;
var INFLUENCES2 = 4;
function buildVoxelGrid(input, settings = {}) {
  const t0 = now();
  const s = { ...defaultProxySettings, ...stripUndefined(settings) };
  if (!(s.voxelSize > 0)) {
    throw new RangeError(`[buildVoxelGrid] voxelSize must be > 0, got ${s.voxelSize}`);
  }
  const grid = voxelize(input, s, false, t0, "[buildVoxelGrid]");
  return {
    occupancy: grid.occupancy,
    dims: grid.dims,
    origin: grid.origin,
    voxelSize: grid.voxelSize,
    requestedVoxelSize: grid.requestedVoxelSize,
    coarsened: grid.coarsened,
    occupiedVoxels: grid.occupiedVoxels,
    splatsUsed: grid.splatsUsed,
    buildMs: grid.buildMs
  };
}
function buildProxyMesh(input, settings = {}) {
  const t0 = now();
  const s = { ...defaultProxySettings, ...stripUndefined(settings) };
  if (s.surface === "blocky" && s.mergeCoplanar && s.smoothIterations > 0) {
    throw new RangeError(
      "[buildProxyMesh] mergeCoplanar and smoothIterations are mutually exclusive - merging destroys the uniform grid the Laplacian needs. Pick a finish: merge for a raw blocky surface, smooth for the relight proxy."
    );
  }
  if (!(s.voxelSize > 0)) {
    throw new RangeError(`[buildProxyMesh] voxelSize must be > 0, got ${s.voxelSize}`);
  }
  const skinned = !!input.boneIndices && !!input.boneWeights;
  const grid = voxelize(input, s, skinned, t0, "[buildProxyMesh]");
  return extract(grid, s, skinned, t0);
}
function extractSurface(grid, settings = {}) {
  const t0 = now();
  const s = { ...defaultProxySettings, ...stripUndefined(settings) };
  if (s.surface === "blocky" && s.mergeCoplanar && s.smoothIterations > 0) {
    throw new RangeError(
      "[extractSurface] mergeCoplanar and smoothIterations are mutually exclusive - merging destroys the uniform grid the Laplacian needs. Pick a finish: merge for a raw blocky surface, smooth for the relight proxy."
    );
  }
  return extract({ ...grid, boneSlot: null, slotIndices: null, slotWeights: null }, s, false, t0);
}
function extract(grid, s, skinned, t0) {
  const { occupancy: occ, splatsUsed, occupiedVoxels } = grid;
  const nx = grid.dims.x, ny = grid.dims.y, nz = grid.dims.z;
  const mnx = grid.origin.x, mny = grid.origin.y, mnz = grid.origin.z;
  const voxel = grid.voxelSize;
  const idx2 = (x, y, z) => (z * ny + y) * nx + x;
  const { boneSlot, slotIndices, slotWeights } = grid;
  if (occupiedVoxels === 0) {
    const empty = emptyResult(voxel, t0);
    empty.dims = { x: nx, y: ny, z: nz };
    empty.origin = { x: mnx, y: mny, z: mnz };
    empty.splatsUsed = splatsUsed;
    return empty;
  }
  const verts = [];
  const quads = [];
  const vertBoneIndices = skinned ? [] : null;
  const vertBoneWeights = skinned ? [] : null;
  const pushWeights = (sourceVoxel) => {
    if (!vertBoneIndices || !vertBoneWeights) return;
    const slot = boneSlot ? boneSlot[sourceVoxel] : -1;
    if (slot < 0 || !slotIndices || !slotWeights) {
      for (let j = 0; j < INFLUENCES2; j++) {
        vertBoneIndices.push(0);
        vertBoneWeights.push(0);
      }
      return;
    }
    const base = slot * INFLUENCES2;
    for (let j = 0; j < INFLUENCES2; j++) {
      vertBoneIndices.push(slotIndices[base + j]);
      vertBoneWeights.push(slotWeights[base + j]);
    }
  };
  const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz && occ[idx2(x, y, z)] !== 0;
  let cornerIndex = null;
  const cornerVert = (cx, cy, cz, sourceVoxel) => {
    const lattice = cornerIndex ?? (cornerIndex = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1));
    const key = (cz * (ny + 1) + cy) * (nx + 1) + cx;
    const found = lattice[key];
    if (found >= 0) return found;
    const v = verts.length / 3;
    lattice[key] = v;
    verts.push(mnx + cx * voxel, mny + cy * voxel, mnz + cz * voxel);
    pushWeights(sourceVoxel);
    return v;
  };
  const freeVert = (x, y, z, sourceVoxel) => {
    const v = verts.length / 3;
    verts.push(x, y, z);
    pushWeights(sourceVoxel);
    return v;
  };
  const quad = (a, b, c, d) => quads.push(a, b, c, d);
  if (s.surface === "smooth") {
    emitSurfaceNets(nx, ny, nz, mnx, mny, mnz, voxel, solid, idx2, freeVert, quad);
  } else if (s.mergeCoplanar) {
    emitMerged(nx, ny, nz, solid, idx2, cornerVert, quad);
  } else {
    emitPerVoxel(nx, ny, nz, solid, idx2, cornerVert, quad);
  }
  if (quads.length === 0) {
    const empty = emptyResult(voxel, t0);
    empty.dims = { x: nx, y: ny, z: nz };
    empty.origin = { x: mnx, y: mny, z: mnz };
    empty.splatsUsed = splatsUsed;
    empty.occupiedVoxels = occupiedVoxels;
    return empty;
  }
  const vertexCount = verts.length / 3;
  const outPositions = new Float32Array(verts);
  const outQuads = new Uint32Array(quads);
  const outIndices = triangulate(outQuads);
  if (s.smoothIterations > 0) {
    relax(outPositions, vertexCount, outQuads, s.smoothIterations);
  }
  const outNormals = computeNormals(outPositions, outIndices, vertexCount);
  return {
    positions: outPositions,
    normals: outNormals,
    indices: outIndices,
    quads: outQuads,
    boneIndices: vertBoneIndices ? new Float32Array(vertBoneIndices) : null,
    boneWeights: vertBoneWeights ? new Float32Array(vertBoneWeights) : null,
    voxelSize: voxel,
    dims: { x: nx, y: ny, z: nz },
    origin: { x: mnx, y: mny, z: mnz },
    occupiedVoxels,
    splatsUsed,
    vertexCount,
    triangleCount: outIndices.length / 3,
    buildMs: now() - t0
  };
}
function voxelize(input, s, skinned, t0, label) {
  const positions = input.positions;
  const n = Math.floor(positions.length / 3);
  if (n === 0) return emptyGrid(s.voxelSize, t0);
  const opacities = input.opacities;
  const hasOpacity = !!opacities && opacities.length === n;
  const threshold = s.opacityThreshold;
  const srcBoneIndices = skinned ? input.boneIndices : null;
  const srcBoneWeights = skinned ? input.boneWeights : null;
  if (srcBoneIndices && srcBoneWeights) {
    const want = n * INFLUENCES2;
    if (srcBoneIndices.length < want || srcBoneWeights.length < want) {
      throw new RangeError(
        `${label} bone arrays must carry ${INFLUENCES2} influences per splat: expected ${want} entries for ${n} splats, got ${srcBoneIndices.length} indices and ${srcBoneWeights.length} weights`
      );
    }
  }
  let rawMnx = Infinity, rawMny = Infinity, rawMnz = Infinity;
  let rawMxx = -Infinity, rawMxy = -Infinity, rawMxz = -Infinity;
  let splatsUsed = 0;
  for (let i = 0; i < n; i++) {
    if (hasOpacity && opacities[i] < threshold) continue;
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < rawMnx) rawMnx = x;
    if (x > rawMxx) rawMxx = x;
    if (y < rawMny) rawMny = y;
    if (y > rawMxy) rawMxy = y;
    if (z < rawMnz) rawMnz = z;
    if (z > rawMxz) rawMxz = z;
    splatsUsed++;
  }
  if (splatsUsed === 0) return emptyGrid(s.voxelSize, t0);
  let mnx = 0, mny = 0, mnz = 0, mxx = 0, mxy = 0, mxz = 0;
  const requestedVoxelSize = s.voxelSize;
  let voxel = s.voxelSize;
  let nx = 0, ny = 0, nz = 0;
  const sizeGrid = () => {
    const pad = (s.dilate + EXTRACTION_MARGIN) * voxel;
    mnx = rawMnx - pad;
    mny = rawMny - pad;
    mnz = rawMnz - pad;
    mxx = rawMxx + pad;
    mxy = rawMxy + pad;
    mxz = rawMxz + pad;
    nx = Math.ceil((mxx - mnx) / voxel) + 1;
    ny = Math.ceil((mxy - mny) / voxel) + 1;
    nz = Math.ceil((mxz - mnz) / voxel) + 1;
  };
  sizeGrid();
  let cells = nx * ny * nz;
  while (cells > s.maxVoxels) {
    voxel *= 1.5;
    sizeGrid();
    const next = nx * ny * nz;
    if (next >= cells) break;
    cells = next;
  }
  const nvox = nx * ny * nz;
  const idx2 = (x, y, z) => (z * ny + y) * nx + x;
  let occ = new Uint8Array(nvox);
  const boneSlot = srcBoneIndices ? new Int32Array(nvox).fill(-1) : null;
  const boneAcc = srcBoneIndices ? /* @__PURE__ */ new Map() : null;
  let slotCount = 0;
  const invVoxel = 1 / voxel;
  for (let i = 0; i < n; i++) {
    if (hasOpacity && opacities[i] < threshold) continue;
    let cx = Math.floor((positions[i * 3] - mnx) * invVoxel);
    let cy = Math.floor((positions[i * 3 + 1] - mny) * invVoxel);
    let cz = Math.floor((positions[i * 3 + 2] - mnz) * invVoxel);
    if (cx < 0) cx = 0;
    else if (cx >= nx) cx = nx - 1;
    if (cy < 0) cy = 0;
    else if (cy >= ny) cy = ny - 1;
    if (cz < 0) cz = 0;
    else if (cz >= nz) cz = nz - 1;
    const vi = idx2(cx, cy, cz);
    occ[vi] = 1;
    if (!boneSlot || !boneAcc) continue;
    let slot = boneSlot[vi];
    if (slot < 0) {
      slot = slotCount++;
      boneSlot[vi] = slot;
    }
    const base = i * INFLUENCES2;
    for (let j = 0; j < INFLUENCES2; j++) {
      const w = srcBoneWeights[base + j];
      if (!(w > 0)) continue;
      const bone = srcBoneIndices[base + j];
      if (bone < 0 || bone >= BONE_KEY_STRIDE) {
        throw new RangeError(
          `${label} bone index ${bone} is out of the packable range [0, ${BONE_KEY_STRIDE})`
        );
      }
      const key = slot * BONE_KEY_STRIDE + bone;
      boneAcc.set(key, (boneAcc.get(key) ?? 0) + w);
    }
  }
  for (let pass = 0; pass < s.dilate; pass++) {
    const grown = occ.slice();
    for (let z = 1; z < nz - 1; z++) {
      for (let y = 1; y < ny - 1; y++) {
        for (let x = 1; x < nx - 1; x++) {
          const vi = idx2(x, y, z);
          if (occ[vi]) continue;
          let src = -1;
          if (occ[idx2(x - 1, y, z)]) src = idx2(x - 1, y, z);
          else if (occ[idx2(x + 1, y, z)]) src = idx2(x + 1, y, z);
          else if (occ[idx2(x, y - 1, z)]) src = idx2(x, y - 1, z);
          else if (occ[idx2(x, y + 1, z)]) src = idx2(x, y + 1, z);
          else if (occ[idx2(x, y, z - 1)]) src = idx2(x, y, z - 1);
          else if (occ[idx2(x, y, z + 1)]) src = idx2(x, y, z + 1);
          if (src < 0) continue;
          grown[vi] = 1;
          if (boneSlot && boneSlot[vi] < 0) boneSlot[vi] = boneSlot[src];
        }
      }
    }
    occ = grown;
  }
  if (s.floorFill) {
    for (let z = 0; z < nz; z++) {
      for (let x = 0; x < nx; x++) {
        let lowest = -1;
        for (let y = 0; y < ny; y++) {
          if (occ[idx2(x, y, z)]) {
            lowest = y;
            break;
          }
        }
        for (let y = EXTRACTION_MARGIN; y < lowest; y++) occ[idx2(x, y, z)] = 1;
      }
    }
  }
  let occupiedVoxels = 0;
  for (let i = 0; i < nvox; i++) if (occ[i]) occupiedVoxels++;
  let slotIndices = null;
  let slotWeights = null;
  if (boneAcc && occupiedVoxels > 0) {
    slotIndices = new Float32Array(slotCount * INFLUENCES2);
    slotWeights = new Float32Array(slotCount * INFLUENCES2);
    for (const [key, total] of boneAcc) {
      const slot = Math.floor(key / BONE_KEY_STRIDE);
      const bone = key - slot * BONE_KEY_STRIDE;
      const base = slot * INFLUENCES2;
      let worst = 0;
      for (let j = 1; j < INFLUENCES2; j++) {
        if (slotWeights[base + j] < slotWeights[base + worst]) worst = j;
      }
      if (total > slotWeights[base + worst]) {
        slotWeights[base + worst] = total;
        slotIndices[base + worst] = bone;
      }
    }
    for (let slot = 0; slot < slotCount; slot++) {
      const base = slot * INFLUENCES2;
      let sum = 0;
      for (let j = 0; j < INFLUENCES2; j++) sum += slotWeights[base + j];
      if (sum <= 0) continue;
      for (let j = 0; j < INFLUENCES2; j++) slotWeights[base + j] /= sum;
    }
  }
  return {
    occupancy: occ,
    dims: { x: nx, y: ny, z: nz },
    origin: { x: mnx, y: mny, z: mnz },
    voxelSize: voxel,
    requestedVoxelSize,
    coarsened: voxel > requestedVoxelSize * 1.001,
    occupiedVoxels,
    splatsUsed,
    buildMs: now() - t0,
    boneSlot,
    slotIndices,
    slotWeights
  };
}
function emptyGrid(voxelSize, t0) {
  return {
    occupancy: new Uint8Array(0),
    dims: { x: 0, y: 0, z: 0 },
    origin: { x: 0, y: 0, z: 0 },
    voxelSize,
    requestedVoxelSize: voxelSize,
    coarsened: false,
    occupiedVoxels: 0,
    splatsUsed: 0,
    buildMs: now() - t0,
    boneSlot: null,
    slotIndices: null,
    slotWeights: null
  };
}
function emitPerVoxel(nx, ny, nz, solid, idx2, vert, quad) {
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        if (!solid(x, y, z)) continue;
        const s = idx2(x, y, z);
        if (!solid(x - 1, y, z)) {
          quad(vert(x, y, z, s), vert(x, y, z + 1, s), vert(x, y + 1, z + 1, s), vert(x, y + 1, z, s));
        }
        if (!solid(x + 1, y, z)) {
          quad(vert(x + 1, y, z, s), vert(x + 1, y + 1, z, s), vert(x + 1, y + 1, z + 1, s), vert(x + 1, y, z + 1, s));
        }
        if (!solid(x, y - 1, z)) {
          quad(vert(x, y, z, s), vert(x + 1, y, z, s), vert(x + 1, y, z + 1, s), vert(x, y, z + 1, s));
        }
        if (!solid(x, y + 1, z)) {
          quad(vert(x, y + 1, z, s), vert(x, y + 1, z + 1, s), vert(x + 1, y + 1, z + 1, s), vert(x + 1, y + 1, z, s));
        }
        if (!solid(x, y, z - 1)) {
          quad(vert(x, y, z, s), vert(x, y + 1, z, s), vert(x + 1, y + 1, z, s), vert(x + 1, y, z, s));
        }
        if (!solid(x, y, z + 1)) {
          quad(vert(x, y, z + 1, s), vert(x + 1, y, z + 1, s), vert(x + 1, y + 1, z + 1, s), vert(x, y + 1, z + 1, s));
        }
      }
    }
  }
}
function emitMerged(nx, ny, nz, solid, idx2, vert, quad) {
  for (let axis = 0; axis < 3; axis++) {
    const uN = axis === 0 ? ny : nx;
    const vN = axis === 2 ? ny : nz;
    const sN = axis === 0 ? nx : axis === 1 ? ny : nz;
    const mask = new Uint8Array(uN * vN);
    for (let sign = -1; sign <= 1; sign += 2) {
      for (let sl = 0; sl < sN; sl++) {
        let any = false;
        for (let v = 0; v < vN; v++) {
          for (let u = 0; u < uN; u++) {
            let x, y, z;
            if (axis === 0) {
              x = sl;
              y = u;
              z = v;
            } else if (axis === 1) {
              x = u;
              y = sl;
              z = v;
            } else {
              x = u;
              y = v;
              z = sl;
            }
            const here = solid(x, y, z);
            const nbr = solid(
              x + (axis === 0 ? sign : 0),
              y + (axis === 1 ? sign : 0),
              z + (axis === 2 ? sign : 0)
            );
            const on = here && !nbr;
            mask[v * uN + u] = on ? 1 : 0;
            any = any || on;
          }
        }
        if (!any) continue;
        for (let v = 0; v < vN; v++) {
          for (let u = 0; u < uN; u++) {
            if (!mask[v * uN + u]) continue;
            let w = 1;
            while (u + w < uN && mask[v * uN + u + w]) w++;
            let h = 1;
            let grow = true;
            while (v + h < vN && grow) {
              for (let k = 0; k < w; k++) {
                if (!mask[(v + h) * uN + u + k]) {
                  grow = false;
                  break;
                }
              }
              if (grow) h++;
            }
            for (let b = 0; b < h; b++) {
              for (let a = 0; a < w; a++) mask[(v + b) * uN + u + a] = 0;
            }
            const u0 = u, u1 = u + w, v0 = v, v1 = v + h;
            const plane = sign > 0 ? sl + 1 : sl;
            let sx, sy, sz;
            if (axis === 0) {
              sx = sl;
              sy = u0;
              sz = v0;
            } else if (axis === 1) {
              sx = u0;
              sy = sl;
              sz = v0;
            } else {
              sx = u0;
              sy = v0;
              sz = sl;
            }
            const src = idx2(sx, sy, sz);
            if (axis === 0) {
              if (sign < 0) {
                quad(
                  vert(plane, u0, v0, src),
                  vert(plane, u0, v1, src),
                  vert(plane, u1, v1, src),
                  vert(plane, u1, v0, src)
                );
              } else {
                quad(
                  vert(plane, u0, v0, src),
                  vert(plane, u1, v0, src),
                  vert(plane, u1, v1, src),
                  vert(plane, u0, v1, src)
                );
              }
            } else if (axis === 1) {
              if (sign < 0) {
                quad(
                  vert(u0, plane, v0, src),
                  vert(u1, plane, v0, src),
                  vert(u1, plane, v1, src),
                  vert(u0, plane, v1, src)
                );
              } else {
                quad(
                  vert(u0, plane, v0, src),
                  vert(u0, plane, v1, src),
                  vert(u1, plane, v1, src),
                  vert(u1, plane, v0, src)
                );
              }
            } else {
              if (sign < 0) {
                quad(
                  vert(u0, v0, plane, src),
                  vert(u0, v1, plane, src),
                  vert(u1, v1, plane, src),
                  vert(u1, v0, plane, src)
                );
              } else {
                quad(
                  vert(u0, v0, plane, src),
                  vert(u1, v0, plane, src),
                  vert(u1, v1, plane, src),
                  vert(u0, v1, plane, src)
                );
              }
            }
          }
        }
      }
    }
  }
}
var CORNER = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1]
];
var EDGE = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  // along x
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  // along y
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7]
  // along z
];
function emitSurfaceNets(nx, ny, nz, mnx, mny, mnz, voxel, solid, idx2, addVert, quad) {
  const dx = nx - 1, dy = ny - 1, dz = nz - 1;
  if (dx <= 0 || dy <= 0 || dz <= 0) return;
  const cellVert = new Int32Array(dx * dy * dz).fill(-1);
  const dIdx = (x, y, z) => (z * dy + y) * dx + x;
  const occ8 = [false, false, false, false, false, false, false, false];
  for (let z = 0; z < dz; z++) {
    for (let y = 0; y < dy; y++) {
      for (let x = 0; x < dx; x++) {
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          const o = solid(x + CORNER[c][0], y + CORNER[c][1], z + CORNER[c][2]);
          occ8[c] = o;
          if (o) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let ax = 0, ay = 0, az = 0, crossings = 0;
        for (let e = 0; e < 12; e++) {
          const a = EDGE[e][0], b = EDGE[e][1];
          if (occ8[a] === occ8[b]) continue;
          ax += (CORNER[a][0] + CORNER[b][0]) * 0.5;
          ay += (CORNER[a][1] + CORNER[b][1]) * 0.5;
          az += (CORNER[a][2] + CORNER[b][2]) * 0.5;
          crossings++;
        }
        if (crossings === 0) continue;
        ax /= crossings;
        ay /= crossings;
        az /= crossings;
        const wx = mnx + (x + 0.5 + ax) * voxel;
        const wy = mny + (y + 0.5 + ay) * voxel;
        const wz = mnz + (z + 0.5 + az) * voxel;
        let src = idx2(x, y, z);
        for (let c = 0; c < 8; c++) {
          if (occ8[c]) {
            src = idx2(x + CORNER[c][0], y + CORNER[c][1], z + CORNER[c][2]);
            break;
          }
        }
        cellVert[dIdx(x, y, z)] = addVert(wx, wy, wz, src);
      }
    }
  }
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const a = solid(x, y, z), b = solid(x + 1, y, z);
        if (a === b) continue;
        const v00 = cellVert[dIdx(x, y - 1, z - 1)], v10 = cellVert[dIdx(x, y, z - 1)];
        const v11 = cellVert[dIdx(x, y, z)], v01 = cellVert[dIdx(x, y - 1, z)];
        if (v00 < 0 || v10 < 0 || v11 < 0 || v01 < 0) continue;
        if (a) quad(v00, v10, v11, v01);
        else quad(v00, v01, v11, v10);
      }
    }
  }
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const a = solid(x, y, z), b = solid(x, y + 1, z);
        if (a === b) continue;
        const v00 = cellVert[dIdx(x - 1, y, z - 1)], v01 = cellVert[dIdx(x - 1, y, z)];
        const v11 = cellVert[dIdx(x, y, z)], v10 = cellVert[dIdx(x, y, z - 1)];
        if (v00 < 0 || v01 < 0 || v11 < 0 || v10 < 0) continue;
        if (a) quad(v00, v01, v11, v10);
        else quad(v00, v10, v11, v01);
      }
    }
  }
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const a = solid(x, y, z), b = solid(x, y, z + 1);
        if (a === b) continue;
        const v00 = cellVert[dIdx(x - 1, y - 1, z)], v10 = cellVert[dIdx(x, y - 1, z)];
        const v11 = cellVert[dIdx(x, y, z)], v01 = cellVert[dIdx(x - 1, y, z)];
        if (v00 < 0 || v10 < 0 || v11 < 0 || v01 < 0) continue;
        if (a) quad(v00, v10, v11, v01);
        else quad(v00, v01, v11, v10);
      }
    }
  }
}
function triangulate(quads) {
  const faces = quads.length / 4;
  const out = new Uint32Array(faces * 6);
  for (let f = 0; f < faces; f++) {
    const a = quads[f * 4], b = quads[f * 4 + 1], c = quads[f * 4 + 2], d = quads[f * 4 + 3];
    out[f * 6] = a;
    out[f * 6 + 1] = b;
    out[f * 6 + 2] = c;
    out[f * 6 + 3] = a;
    out[f * 6 + 4] = c;
    out[f * 6 + 5] = d;
  }
  return out;
}
function relax(positions, vertexCount, quads, passes) {
  const faces = quads.length / 4;
  const counts = new Uint32Array(vertexCount + 1);
  for (let f = 0; f < faces; f++) {
    for (let k = 0; k < 4; k++) {
      counts[quads[f * 4 + k]] += 2;
    }
  }
  const starts = new Uint32Array(vertexCount + 1);
  let total = 0;
  for (let i = 0; i < vertexCount; i++) {
    starts[i] = total;
    total += counts[i];
  }
  starts[vertexCount] = total;
  const cursor = starts.slice();
  const adj = new Uint32Array(total);
  for (let f = 0; f < faces; f++) {
    const q = f * 4;
    for (let k = 0; k < 4; k++) {
      const a = quads[q + k];
      const b = quads[q + (k + 1 & 3)];
      adj[cursor[a]++] = b;
      adj[cursor[b]++] = a;
    }
  }
  const rowEnd = new Uint32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    const lo = starts[i], hi = starts[i + 1];
    if (hi <= lo) {
      rowEnd[i] = lo;
      continue;
    }
    const row = adj.subarray(lo, hi);
    row.sort();
    let w = lo + 1;
    for (let r = lo + 1; r < hi; r++) {
      if (adj[r] !== adj[w - 1]) adj[w++] = adj[r];
    }
    rowEnd[i] = w;
  }
  const next = new Float32Array(positions.length);
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < vertexCount; i++) {
      const lo = starts[i], hi = rowEnd[i];
      const deg = hi - lo;
      if (deg === 0) {
        next[i * 3] = positions[i * 3];
        next[i * 3 + 1] = positions[i * 3 + 1];
        next[i * 3 + 2] = positions[i * 3 + 2];
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let r = lo; r < hi; r++) {
        const j = adj[r] * 3;
        ax += positions[j];
        ay += positions[j + 1];
        az += positions[j + 2];
      }
      ax /= deg;
      ay /= deg;
      az /= deg;
      next[i * 3] = (positions[i * 3] + ax) * 0.5;
      next[i * 3 + 1] = (positions[i * 3 + 1] + ay) * 0.5;
      next[i * 3 + 2] = (positions[i * 3 + 2] + az) * 0.5;
    }
    positions.set(next);
  }
}
function computeNormals(positions, indices, vertexCount) {
  const normals = new Float32Array(vertexCount * 3);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const e1x = positions[b] - positions[a];
    const e1y = positions[b + 1] - positions[a + 1];
    const e1z = positions[b + 2] - positions[a + 2];
    const e2x = positions[c] - positions[a];
    const e2y = positions[c + 1] - positions[a + 1];
    const e2z = positions[c + 2] - positions[a + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    normals[a] += nx;
    normals[a + 1] += ny;
    normals[a + 2] += nz;
    normals[b] += nx;
    normals[b + 1] += ny;
    normals[b + 2] += nz;
    normals[c] += nx;
    normals[c + 1] += ny;
    normals[c + 2] += nz;
  }
  for (let v = 0; v < vertexCount; v++) {
    const i = v * 3;
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (len > 1e-12) {
      normals[i] /= len;
      normals[i + 1] /= len;
      normals[i + 2] /= len;
    } else {
      normals[i] = 0;
      normals[i + 1] = 1;
      normals[i + 2] = 0;
    }
  }
  return normals;
}
var now = () => typeof performance !== "undefined" ? performance.now() : Date.now();
function stripUndefined(s) {
  const out = {};
  for (const [k, v] of Object.entries(s)) if (v !== void 0) out[k] = v;
  return out;
}
function emptyResult(voxelSize, t0) {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    indices: new Uint32Array(0),
    quads: new Uint32Array(0),
    boneIndices: null,
    boneWeights: null,
    voxelSize,
    dims: { x: 0, y: 0, z: 0 },
    origin: { x: 0, y: 0, z: 0 },
    occupiedVoxels: 0,
    splatsUsed: 0,
    vertexCount: 0,
    triangleCount: 0,
    buildMs: now() - t0
  };
}

// src/relight/relight-pass.ts
import {
  Color as Color14,
  Matrix4 as Matrix413,
  Mesh as Mesh10,
  MeshBasicMaterial as MeshBasicMaterial6,
  OrthographicCamera as OrthographicCamera3,
  PerspectiveCamera as PerspectiveCamera2,
  SkinnedMesh,
  Vector2 as Vector24,
  Vector3 as Vector324,
  Vector4 as Vector46
} from "three";

// src/splat/relight-binding.ts
import { Matrix4 as Matrix412, Vector3 as Vector321, Vector4 as Vector44 } from "three";
var SplatRelightBinding = class {
  /** rgb = lighting, a = proxy coverage. */
  texture = null;
  /** r = shadow visibility, g = coverage. */
  shadowTexture = null;
  /** The view-projection the textures were rendered with. */
  viewProjection = new Matrix412();
  /** xy = 1 / texture size, z = 1 / reference luminance, w = 1 when the textures are valid. */
  params = new Vector44(0, 0, 1, 0);
  /** 0..1: how much of the lighting is applied. */
  strength = 0;
  tint = new Vector321(1, 1, 1);
  /** Lighting floor, so a splat in full shade keeps some of its colour. */
  ambient = 0;
  /** 0..1: how much of the shadow is applied. */
  shadowStrength = 0;
  /** 1 when the textures' rows run top-down. */
  flipY = 0;
  /** 0 off, 1 lighting debug colours, 2 shadow visibility. */
  debug = 0;
  /** Bumped by the relight whenever a field changes, so a backend can skip work. */
  version = 0;
};

// src/relight/backend.ts
var webgpuBackend3 = null;
function registerRelightWebGPUBackend(backend) {
  webgpuBackend3 = backend;
}
function getRelightWebGPUBackend() {
  return webgpuBackend3;
}

// src/relight/relight-placeholder.ts
import { ClampToEdgeWrapping as ClampToEdgeWrapping6, DataTexture as DataTexture6, HalfFloatType as HalfFloatType3, LinearFilter as LinearFilter4, RGBAFormat as RGBAFormat5 } from "three";
var placeholder = null;
function getRelightPlaceholder() {
  if (placeholder) return placeholder;
  const tex = new DataTexture6(new Uint16Array(4), 1, 1, RGBAFormat5, HalfFloatType3);
  tex.name = "relightPlaceholder";
  tex.minFilter = LinearFilter4;
  tex.magFilter = LinearFilter4;
  tex.wrapS = ClampToEdgeWrapping6;
  tex.wrapT = ClampToEdgeWrapping6;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  placeholder = tex;
  return tex;
}

// src/relight/shadow-bias.ts
import { Vector3 as Vector322 } from "three";
function createProxyShadowBias() {
  return { toLight: new Vector322(0, 1, 0), slope: 0 };
}
var PROXY_SHADOW_BIAS_GLSL = (
  /* glsl */
  `
uniform vec3 uRelightToLight;
uniform float uRelightSlopeBias;
vec3 relightSlopeOffset(vec3 n) {
  float c = dot(normalize(n), uRelightToLight);
  if (c <= 0.0 || uRelightSlopeBias == 0.0) return vec3(0.0);
  return uRelightToLight * (uRelightSlopeBias * sqrt(max(1.0 - c * c, 0.0)) / max(c, 1e-3));
}
`
);

// src/relight/webgl-backend.ts
import {
  GLSL3 as GLSL33,
  HalfFloatType as HalfFloatType4,
  LinearFilter as LinearFilter5,
  Mesh as Mesh9,
  MeshLambertMaterial,
  OrthographicCamera as OrthographicCamera2,
  PlaneGeometry,
  RGBAFormat as RGBAFormat6,
  ShaderChunk,
  ShaderMaterial as ShaderMaterial2,
  Vector3 as Vector323,
  Vector4 as Vector45,
  WebGLRenderTarget as WebGLRenderTarget2
} from "three";

// src/relight/relight-shaders.ts
var COMPOSE_VERTEX_GLSL = (
  /* glsl */
  `
out vec2 vUv0;

void main(void) {
    vUv0 = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
);
var COMPOSE_FRAGMENT_GLSL = (
  /* glsl */
  `
in vec2 vUv0;
layout(location = 0) out highp vec4 outColor;

uniform sampler2D uProxyLitTex;
uniform sampler2D uProxyRawTex;
// xy = one texel of the proxy target in uv; z = the lighting tent's radius in
// texels, w = the shadow-visibility tent's. 0 on either is a single tap.
uniform vec4 uComposeParams;
// 1 when uProxyRawTex holds a real unshadowed render, 0 when it is a stand-in.
uniform float uComposeHasRaw;
uniform vec3 uComposeAmbient;

vec4 tent(sampler2D src, vec2 uv, vec2 texel, float radius) {
    vec4 c = textureLod(src, uv, 0.0);
    if (radius <= 0.0) return c;
    vec2 t = texel * radius;
    vec4 sum = c * 4.0;
    sum += textureLod(src, uv + vec2(-t.x, -t.y), 0.0);
    sum += textureLod(src, uv + vec2( 0.0, -t.y), 0.0) * 2.0;
    sum += textureLod(src, uv + vec2( t.x, -t.y), 0.0);
    sum += textureLod(src, uv + vec2(-t.x,  0.0), 0.0) * 2.0;
    sum += textureLod(src, uv + vec2( t.x,  0.0), 0.0) * 2.0;
    sum += textureLod(src, uv + vec2(-t.x,  t.y), 0.0);
    sum += textureLod(src, uv + vec2( 0.0,  t.y), 0.0) * 2.0;
    sum += textureLod(src, uv + vec2( t.x,  t.y), 0.0);
    return sum / 16.0;
}

void main(void) {
    vec2 t = uComposeParams.xy;

    vec4 lit = tent(uProxyLitTex, vUv0, t, uComposeParams.z);
    float cov = clamp(lit.a, 0.0, 1.0);
    // Un-premultiply. Below the threshold there is no proxy here at all, and
    // the lighting value is never read (the consumer gates on coverage).
    vec3 direct = cov > 1e-4 ? lit.rgb / cov : vec3(0.0);

#ifndef RELIGHT_VISIBILITY
    outColor = vec4(direct + uComposeAmbient, cov);
#else
    float visibility = 1.0;
    if (uComposeHasRaw > 0.5) {
        vec4 raw = tent(uProxyRawTex, vUv0, t, uComposeParams.w);
        float rawCov = clamp(raw.a, 0.0, 1.0);
        vec3 unshadowed = rawCov > 1e-4 ? raw.rgb / rawCov : vec3(0.0);
        // Luminance of the direct sums, exactly Unity's
        //   weightTotal = Luminance(lightColor) * ndl * distanceAttenuation
        //   weightLit   = weightTotal * shadowAttenuation
        // summed over lights. The ratio therefore carries no N.L, no light
        // colour and no ambient of its own: a surface merely turned away from
        // every light has no light to lose and reports 1 (unshadowed) rather
        // than the darkness the relight path exists to express.
        float total = dot(unshadowed, vec3(0.2126, 0.7152, 0.0722));
        float reaching = dot(direct, vec3(0.2126, 0.7152, 0.0722));
        visibility = total > 1e-4 ? clamp(reaching / total, 0.0, 1.0) : 1.0;
    }
    outColor = vec4(visibility, cov, 0.0, 1.0);
#endif
}
`
);

// src/relight/webgl-backend.ts
var PC_FALLOFF_GLSL = (
  /* glsl */
  `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance <= 0.0 ) return 1.0;
	return max( ( cutoffDistance - lightDistance ) / cutoffDistance, 0.0 );
}
`
);
var ATTENUATION_FN = /float getDistanceAttenuation\([\s\S]*?\n}\n/;
var lightsParsWithPcFalloff = null;
function lightsPars() {
  if (lightsParsWithPcFalloff) return lightsParsWithPcFalloff;
  const src = ShaderChunk.lights_pars_begin;
  if (!ATTENUATION_FN.test(src)) {
    throw new Error("[SplatRelight] three.js lights_pars_begin no longer defines getDistanceAttenuation");
  }
  lightsParsWithPcFalloff = src.replace(ATTENUATION_FN, PC_FALLOFF_GLSL);
  return lightsParsWithPcFalloff;
}
var DIR_SHADOW_POSITION = "shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );";
var shadowmapVertexWithBias = null;
function shadowmapVertex() {
  if (shadowmapVertexWithBias) return shadowmapVertexWithBias;
  const src = ShaderChunk.shadowmap_vertex;
  if (!src.includes(DIR_SHADOW_POSITION)) {
    throw new Error("[SplatRelight] three.js shadowmap_vertex no longer places directional shadow lookups the same way");
  }
  shadowmapVertexWithBias = src.replace(
    DIR_SHADOW_POSITION,
    "shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias + relightSlopeOffset( shadowWorldNormal ), 0 );"
  );
  return shadowmapVertexWithBias;
}
var WebGLRelightComposer = class {
  _uniforms = {
    uProxyLitTex: { value: getRelightPlaceholder() },
    uProxyRawTex: { value: getRelightPlaceholder() },
    uComposeParams: { value: new Vector45() },
    uComposeHasRaw: { value: 0 },
    uComposeAmbient: { value: new Vector323() }
  };
  _lighting;
  _visibility;
  _quad;
  _camera = new OrthographicCamera2(-1, 1, 1, -1, 0, 1);
  constructor() {
    const material = (visibility) => new ShaderMaterial2({
      name: visibility ? "relight-compose-visibility" : "relight-compose-lighting",
      glslVersion: GLSL33,
      uniforms: this._uniforms,
      defines: visibility ? { RELIGHT_VISIBILITY: "" } : {},
      vertexShader: COMPOSE_VERTEX_GLSL,
      fragmentShader: COMPOSE_FRAGMENT_GLSL,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    this._lighting = material(false);
    this._visibility = material(true);
    this._quad = new Mesh9(new PlaneGeometry(2, 2), this._lighting);
    this._quad.frustumCulled = false;
  }
  render(renderer, lit, raw, lighting, visibility, params) {
    const r = renderer;
    const u = this._uniforms;
    u.uProxyLitTex.value = lit;
    u.uProxyRawTex.value = raw ?? lit;
    u.uComposeHasRaw.value = raw ? 1 : 0;
    u.uComposeParams.value.set(params.texelX, params.texelY, params.blurRadius, params.shadowBlurRadius);
    u.uComposeAmbient.value.copy(params.ambient);
    this._quad.material = this._lighting;
    r.setRenderTarget(lighting);
    r.render(this._quad, this._camera);
    this._quad.material = this._visibility;
    r.setRenderTarget(visibility);
    r.render(this._quad, this._camera);
  }
  dispose() {
    this._quad.geometry.dispose();
    this._lighting.dispose();
    this._visibility.dispose();
  }
};
var webglRelightBackend = {
  flipY: false,
  proxyReadsEnvironment: true,
  // The proxy material takes the bias itself (see createProxyMaterial).
  configureKeyLight() {
  },
  createProxyMaterial(bias) {
    const mat = new MeshLambertMaterial({ name: "relight-proxy" });
    const toLightUniform = { value: bias.toLight };
    const slopeUniform = { get value() {
      return bias.slope;
    } };
    mat.color.setScalar(Math.PI);
    mat.fog = false;
    mat.toneMapped = false;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_pars_begin>", lightsPars());
      shader.uniforms.uRelightToLight = toLightUniform;
      shader.uniforms.uRelightSlopeBias = slopeUniform;
      shader.vertexShader = shader.vertexShader.replace("void main() {", `${PROXY_SHADOW_BIAS_GLSL}
void main() {`).replace("#include <shadowmap_vertex>", shadowmapVertex());
    };
    mat.customProgramCacheKey = () => "relight-proxy-pc-falloff-bias";
    return mat;
  },
  createTarget(renderer, width2, height, depth) {
    const ext = renderer.extensions;
    if (!ext.has("EXT_color_buffer_float") && !ext.has("EXT_color_buffer_half_float")) {
      throw new Error(
        "[RelightPass] the device cannot render to half-float textures, which the lighting target requires (lighting exceeds 1 and must not be clamped)."
      );
    }
    return new WebGLRenderTarget2(width2, height, {
      type: HalfFloatType4,
      format: RGBAFormat6,
      // Bilinear, not point: an animated splat's screen position drifts across
      // this texture every frame and a point read pops at texel boundaries.
      minFilter: LinearFilter5,
      magFilter: LinearFilter5,
      generateMipmaps: false,
      depthBuffer: depth,
      stencilBuffer: false
    });
  },
  createComposer() {
    return new WebGLRelightComposer();
  }
};

// src/relight/relight-pass.ts
var RELIGHT_PROXY_LAYER = 29;
var RELIGHT_VISIBILITY_LAYER = 28;
var SCENE_STATE_KEYS = ["background", "backgroundNode", "overrideMaterial", "environment"];
var RelightPass = class _RelightPass {
  /** The layer lit proxies render on. See {@link RELIGHT_PROXY_LAYER}. */
  proxyLayerId = RELIGHT_PROXY_LAYER;
  /**
   * Every layer a light must be enabled on for the proxies to be lit by it,
   * beside whichever layers it lights the app's meshes on.
   */
  lightLayerIds;
  /** The material lighting-receiving proxies are drawn with. See {@link RelightBackend.createProxyMaterial}. */
  proxyMaterial;
  /**
   * The material of a proxy that casts into the shadow maps but is not drawn
   * into the lighting: it writes neither colour nor depth, so the lit render
   * passes through it while the depth-only shadow render still sees it.
   */
  casterMaterial;
  _scene;
  _renderer;
  _backend;
  _mainCamera;
  _camera;
  _composer;
  _litRT = null;
  _rawRT = null;
  _lightingRT = null;
  _visibilityRT = null;
  _rtWidth = 0;
  _rtHeight = 0;
  /** Registered proxies -> their unshadowed twin, when visibility is on. */
  _proxies = /* @__PURE__ */ new Map();
  _resolutionScale;
  _referenceLuminance;
  _blurRadius;
  _shadowBlurRadius;
  _visibility;
  _environmentRefresh;
  _flipY;
  _enabled = true;
  _destroyed = false;
  _framesRendered = 0;
  _environmentRefreshFrames = 0;
  /** Scene-wide defaults, overridden per {@link Splat} by `setConsumerParams`. */
  _defaults = {
    strength: 0,
    tint: { r: 1, g: 1, b: 1 },
    ambient: 0,
    shadowStrength: 0,
    debug: 0
  };
  /** What every splat without an override reads. */
  _defaultBinding = new SplatRelightBinding();
  /**
   * Keyed by the consumer, not its splat: a LOD-bundle environment swaps the
   * splat that draws it as levels stream, and the override has to follow.
   */
  _overrides = /* @__PURE__ */ new Map();
  /** This frame's splat -> override binding, rebuilt by `_publish`. */
  _overrideBySplat = /* @__PURE__ */ new Map();
  /** Splats this pass has attached a binding to, for detaching on destroy. */
  _bound = /* @__PURE__ */ new Set();
  _viewProjection = new Matrix413();
  _params = new Vector46();
  _composeParams = {
    texelX: 0,
    texelY: 0,
    blurRadius: 0,
    shadowBlurRadius: 0,
    ambient: new Vector324()
  };
  _clearColor = new Color14();
  _size = new Vector24();
  /**
   * Build the pass for `scene`'s renderer.
   *
   * Throws when the renderer cannot render to half-float, which the lighting
   * texture requires - lighting legitimately exceeds 1 and clamping it would
   * flatten exactly the highlights relighting exists for - and when the scene
   * renders with WebGPU but the `/webgpu` entry point has not been imported.
   */
  static create(scene, opts = {}) {
    return new _RelightPass(scene, opts);
  }
  constructor(scene, opts) {
    this._scene = scene;
    this._renderer = scene.renderer;
    this._backend = relightBackendFor(scene);
    const mainCamera = opts.mainCamera ?? scene.camera;
    let proxyCamera;
    if (mainCamera.isPerspectiveCamera) proxyCamera = new PerspectiveCamera2();
    else if (mainCamera.isOrthographicCamera) proxyCamera = new OrthographicCamera3();
    else throw new Error("[RelightPass] mainCamera must be a PerspectiveCamera or an OrthographicCamera");
    proxyCamera.name = "relight-proxy-camera";
    this._mainCamera = mainCamera;
    this._camera = proxyCamera;
    this._resolutionScale = clamp3(opts.resolutionScale ?? 0.5, 0.05, 1);
    this._referenceLuminance = Math.max(opts.referenceLuminance ?? 1, 1e-4);
    const blurDefault = opts.blur ?? true ? 1 : 0;
    this._blurRadius = Math.max(0, opts.blurRadius ?? blurDefault);
    this._shadowBlurRadius = Math.max(0, opts.shadowBlurRadius ?? blurDefault);
    this._visibility = opts.visibility ?? false;
    this._environmentRefresh = opts.environmentRefresh ?? "auto";
    this._flipY = this._backend.flipY;
    this.lightLayerIds = this._visibility ? [RELIGHT_PROXY_LAYER, RELIGHT_VISIBILITY_LAYER] : [RELIGHT_PROXY_LAYER];
    this.proxyMaterial = this._backend.createProxyMaterial(opts.shadowBias ?? createProxyShadowBias());
    this.casterMaterial = new MeshBasicMaterial6({ name: "relight-shadow-caster", colorWrite: false, depthWrite: false });
    this._composer = this._backend.createComposer();
    this._ensureTargets();
  }
  // ── Public surface ──────────────────────────────────────────────────────
  /**
   * The composed lighting texture: `rgb` = full lighting, `a` = proxy
   * coverage. `null` before the first frame has rendered. Exposed for debug
   * overlays; the splats read it through their bindings.
   */
  get lightingTexture() {
    return this._framesRendered > 0 ? this._lightingRT?.texture ?? null : null;
  }
  /** `r` = shadow visibility, `g` = proxy coverage. See {@link lightingTexture}. */
  get visibilityTexture() {
    return this._framesRendered > 0 ? this._visibilityRT?.texture ?? null : null;
  }
  /** `[width, height]` of the lighting texture. */
  get resolution() {
    return [this._rtWidth, this._rtHeight];
  }
  /** Lighting-texture size as a fraction of the canvas. Reallocates. */
  get resolutionScale() {
    return this._resolutionScale;
  }
  set resolutionScale(v) {
    const next = clamp3(v, 0.05, 1);
    if (next === this._resolutionScale) return;
    this._resolutionScale = next;
    this._ensureTargets();
  }
  /** See {@link RelightPassOptions.referenceLuminance}. Uniform-only. */
  get referenceLuminance() {
    return this._referenceLuminance;
  }
  set referenceLuminance(v) {
    this._referenceLuminance = Math.max(v, 1e-4);
  }
  /**
   * Whether either tent runs at all. Reading it asks "is anything blurred";
   * writing it sets both radii to 1 or 0. Uniform-only.
   */
  get blur() {
    return this._blurRadius > 0 || this._shadowBlurRadius > 0;
  }
  set blur(v) {
    this.blurRadius = v ? 1 : 0;
    this.shadowBlurRadius = v ? 1 : 0;
  }
  /** Tent radius over the lighting, in proxy-target texels. Uniform-only. */
  get blurRadius() {
    return this._blurRadius;
  }
  set blurRadius(v) {
    this._blurRadius = Math.max(0, v);
  }
  /** Tent radius over the shadow-visibility channel. Uniform-only. */
  get shadowBlurRadius() {
    return this._shadowBlurRadius;
  }
  set shadowBlurRadius(v) {
    this._shadowBlurRadius = Math.max(0, v);
  }
  /** Whether the shadow-visibility channel is live (fixed at construction). */
  get visibilityEnabled() {
    return this._visibility;
  }
  /**
   * Mirror the sampled row of the lighting texture.
   *
   * The backend's measured answer by default: `false` under WebGLRenderer,
   * whose render-target rows run bottom-up exactly as `uv = ndc * 0.5 + 0.5`
   * reads them, and whatever the WebGPU backend measured for WebGPURenderer.
   * Kept settable because it is exactly the knob you want when a future
   * three.js changes that behaviour: set {@link RelightParams.debug}, look
   * for orange (coverage at the MIRRORED row), flip this and watch it turn
   * grey.
   */
  get flipY() {
    return this._flipY;
  }
  set flipY(v) {
    this._flipY = v;
  }
  /** See {@link EnvironmentRefreshMode}. */
  get environmentRefresh() {
    return this._environmentRefresh;
  }
  set environmentRefresh(v) {
    this._environmentRefresh = v;
  }
  /**
   * Mark every binding changed, so a backend that caches on
   * {@link SplatRelightBinding.version} recomputes. For what the pass cannot
   * see itself.
   */
  invalidateEnvironments() {
    this._defaultBinding.version++;
    for (const o of this._overrides.values()) o.binding.version++;
  }
  /** Frames on which a published binding changed, since creation. A cost probe. */
  get environmentRefreshFrames() {
    return this._environmentRefreshFrames;
  }
  /**
   * Stop rendering the proxy. Consumers fall back to their baked colour on the
   * same frame (the published `valid` flag goes to 0), so this is a true
   * no-op, not a frozen last frame.
   */
  get enabled() {
    return this._enabled;
  }
  set enabled(v) {
    if (this._enabled === v) return;
    this._enabled = v;
    if (!v) this._framesRendered = 0;
  }
  /** Scene-wide relight defaults, applied to every splat without an override. */
  setDefaults(params) {
    Object.assign(this._defaults, stripUndefined2(params));
  }
  /** Read back the scene-wide defaults. */
  getDefaults() {
    return { ...this._defaults, tint: { ...this._defaults.tint } };
  }
  /**
   * Override the relight knobs for one {@link Splat} or {@link Environment}.
   * Pass `null` to drop the override and fall back to {@link setDefaults}.
   */
  setConsumerParams(consumer, params) {
    const prev = this._overrides.get(consumer);
    if (params === null) {
      this._overrides.delete(consumer);
      return;
    }
    const next = stripUndefined2(params);
    if (prev) Object.assign(prev.params, next);
    else this._overrides.set(consumer, { params: { ...next }, binding: new SplatRelightBinding() });
  }
  /**
   * Register a proxy mesh. It is moved onto {@link proxyLayerId} and given
   * {@link proxyMaterial}, or {@link casterMaterial} when it only casts.
   *
   * When {@link RelightPassOptions.visibility} is on, a receiver also gets
   * the unshadowed twin the visibility ratio is measured against: a child of
   * the proxy sharing its geometry and, for a skinned proxy, its skeleton and
   * bind matrices - so it needs no second skinning setup and cannot drift
   * from the proxy it twins. Idempotent.
   */
  addProxy(mesh, lightingReceiver = true) {
    if (this._destroyed || this._proxies.has(mesh)) return;
    mesh.layers.set(RELIGHT_PROXY_LAYER);
    if (!lightingReceiver) {
      mesh.material = this.casterMaterial;
      this._proxies.set(mesh, null);
      return;
    }
    mesh.material = this.proxyMaterial;
    let twin = null;
    if (this._visibility) {
      if (mesh instanceof SkinnedMesh) {
        const skinned = new SkinnedMesh(mesh.geometry, this.proxyMaterial);
        skinned.skeleton = mesh.skeleton;
        skinned.bindMatrix = mesh.bindMatrix;
        skinned.bindMode = mesh.bindMode;
        twin = skinned;
      } else {
        twin = new Mesh10(mesh.geometry, this.proxyMaterial);
      }
      twin.name = "relight-proxy-noshadow";
      twin.receiveShadow = false;
      twin.castShadow = false;
      twin.frustumCulled = mesh.frustumCulled;
      twin.layers.set(RELIGHT_VISIBILITY_LAYER);
      mesh.add(twin);
    }
    this._proxies.set(mesh, twin);
  }
  /** Drop a proxy registered with {@link addProxy}. No-op if unknown. */
  removeProxy(mesh) {
    if (!this._proxies.has(mesh)) return;
    this._proxies.get(mesh)?.removeFromParent();
    this._proxies.delete(mesh);
  }
  /**
   * Render the lighting for this frame and publish it. Called once a frame
   * from the owner's `preRender`, after the proxies are posed.
   */
  render() {
    if (this._destroyed) return;
    this._ensureTargets();
    this._syncCamera();
    if (this._enabled) {
      this._renderProxies();
      this._framesRendered++;
    }
    this._publish(this._enabled && this._framesRendered > 0);
  }
  /** Tear everything down. Safe to call twice. */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    for (const mesh of Array.from(this._proxies.keys())) this.removeProxy(mesh);
    for (const splat of this._bound) if (!splat.destroyed) splat.setRelightBinding(null);
    this._bound.clear();
    this._overrides.clear();
    this._releaseTargets();
    this._composer.dispose();
    this.proxyMaterial.dispose();
    this.casterMaterial.dispose();
  }
  // ── Internals ───────────────────────────────────────────────────────────
  /** Idempotent, size-guarded allocator. No-op when the size already matches. */
  _ensureTargets() {
    const size = this._renderer.getDrawingBufferSize(this._size);
    const w = Math.max(1, Math.round(size.x * this._resolutionScale));
    const h = Math.max(1, Math.round(size.y * this._resolutionScale));
    if (this._litRT && w === this._rtWidth && h === this._rtHeight) return;
    this._releaseTargets();
    this._rtWidth = w;
    this._rtHeight = h;
    const make = (name, depth) => {
      const rt = this._backend.createTarget(this._renderer, w, h, depth);
      rt.texture.name = name;
      return rt;
    };
    this._litRT = make("relight-proxy-lit", true);
    if (this._visibility) this._rawRT = make("relight-proxy-raw", true);
    this._lightingRT = make("relight-lighting", false);
    this._visibilityRT = make("relight-visibility", false);
    this._framesRendered = 0;
  }
  _releaseTargets() {
    this._litRT?.dispose();
    this._rawRT?.dispose();
    this._lightingRT?.dispose();
    this._visibilityRT?.dispose();
    this._litRT = this._rawRT = this._lightingRT = this._visibilityRT = null;
  }
  /**
   * Copy the main camera's view and projection onto the proxy camera, with
   * the aspect taken from the TARGET rather than the canvas: the rounding of
   * a scaled size can differ from the canvas ratio by a fraction of a
   * percent, and the splat lookup uses this same matrix.
   */
  _syncCamera() {
    const main = this._mainCamera;
    const cam = this._camera;
    main.updateMatrixWorld();
    main.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
    if (cam instanceof PerspectiveCamera2) {
      const src = main;
      cam.fov = src.fov;
      cam.near = src.near;
      cam.far = src.far;
      cam.zoom = src.zoom;
      cam.focus = src.focus;
      cam.filmGauge = src.filmGauge;
      cam.filmOffset = src.filmOffset;
      cam.aspect = this._rtWidth / this._rtHeight;
    } else {
      const src = main;
      cam.left = src.left;
      cam.right = src.right;
      cam.top = src.top;
      cam.bottom = src.bottom;
      cam.near = src.near;
      cam.far = src.far;
      cam.zoom = src.zoom;
    }
    cam.coordinateSystem = this._renderer.coordinateSystem;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    this._viewProjection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  /** Called straight after the lit proxy draw, while the lights' shadow maps are the ones it drew. @internal */
  afterLitDraw = null;
  _renderProxies() {
    const r = this._renderer;
    const scene = this._scene.threeScene;
    const cam = this._camera;
    const saved = saveSceneState(scene, this._backend.proxyReadsEnvironment);
    const prevTarget = r.getRenderTarget();
    r.getClearColor(this._clearColor);
    const prevAlpha = r.getClearAlpha();
    const prevAutoClear = r.autoClear;
    const prevShadows = r.shadowMap.enabled;
    try {
      r.setClearColor(0, 0);
      r.autoClear = true;
      r.shadowMap.enabled = true;
      this._scene.refreshMatrices();
      cam.layers.set(RELIGHT_PROXY_LAYER);
      r.setRenderTarget(this._litRT);
      r.render(scene, cam);
      this.afterLitDraw?.();
      if (this._rawRT) {
        cam.layers.set(RELIGHT_VISIBILITY_LAYER);
        r.setRenderTarget(this._rawRT);
        r.render(scene, cam);
      }
      const p = this._composeParams;
      p.texelX = 1 / this._rtWidth;
      p.texelY = 1 / this._rtHeight;
      p.blurRadius = this._blurRadius;
      p.shadowBlurRadius = this._shadowBlurRadius;
      const amb = this._scene.ambientLight;
      const k = amb.visible ? amb.intensity : 0;
      p.ambient.set(Math.pow(amb.color.r * k, 2.2), Math.pow(amb.color.g * k, 2.2), Math.pow(amb.color.b * k, 2.2));
      this._composer.render(
        r,
        this._litRT.texture,
        this._rawRT?.texture ?? null,
        this._lightingRT,
        this._visibilityRT,
        p
      );
    } finally {
      r.shadowMap.enabled = prevShadows;
      r.autoClear = prevAutoClear;
      r.setClearColor(this._clearColor, prevAlpha);
      r.setRenderTarget(prevTarget);
      restoreSceneState(scene, saved);
    }
  }
  /**
   * Point every live splat of this scene at its binding and write the frame's
   * values into each binding once. Splats appear after the pass is built - LOD
   * levels, variants, characters loaded later - so the scan runs every frame;
   * a splat is only (re)attached when its binding changes, since that
   * recompiles its shader.
   */
  _publish(valid) {
    const placeholder2 = getRelightPlaceholder();
    const lighting = valid ? this._lightingRT?.texture ?? placeholder2 : placeholder2;
    const visibility = valid ? this._visibilityRT?.texture ?? placeholder2 : placeholder2;
    this._params.set(
      this._rtWidth > 0 ? 1 / this._rtWidth : 0,
      this._rtHeight > 0 ? 1 / this._rtHeight : 0,
      1 / this._referenceLuminance,
      valid ? 1 : 0
    );
    const bySplat = this._overrideBySplat;
    bySplat.clear();
    for (const [consumer, o] of this._overrides) {
      const splat = consumer instanceof Splat ? consumer : consumer.splat;
      if (splat && !splat.destroyed) bySplat.set(splat, o.binding);
    }
    const root = this._scene.threeScene;
    for (const splat of Splat._liveInstances) {
      if (!isUnder(splat.object3D, root)) continue;
      const binding = bySplat.get(splat) ?? this._defaultBinding;
      if (splat.relightBinding !== binding) splat.setRelightBinding(binding);
      this._bound.add(splat);
    }
    for (const splat of this._bound) if (splat.destroyed) this._bound.delete(splat);
    let changed = this._write(this._defaultBinding, this._defaults, lighting, visibility);
    for (const o of this._overrides.values()) {
      if (this._write(o.binding, { ...this._defaults, ...o.params }, lighting, visibility)) changed = true;
    }
    if (changed) this._environmentRefreshFrames++;
  }
  /** Write one binding; `true` when anything in it changed. */
  _write(b, p, lighting, visibility) {
    const shadowStrength = this._visibility ? clamp01(p.shadowStrength) : 0;
    const debug = debugMode(p.debug);
    const flipY = this._flipY ? 1 : 0;
    const changed = b.texture !== lighting || b.shadowTexture !== visibility || !b.viewProjection.equals(this._viewProjection) || !b.params.equals(this._params) || b.strength !== p.strength || b.tint.x !== p.tint.r || b.tint.y !== p.tint.g || b.tint.z !== p.tint.b || b.ambient !== p.ambient || b.shadowStrength !== shadowStrength || b.flipY !== flipY || b.debug !== debug;
    if (!changed) return false;
    b.texture = lighting;
    b.shadowTexture = visibility;
    b.viewProjection.copy(this._viewProjection);
    b.params.copy(this._params);
    b.strength = p.strength;
    b.tint.set(p.tint.r, p.tint.g, p.tint.b);
    b.ambient = p.ambient;
    b.shadowStrength = shadowStrength;
    b.flipY = flipY;
    b.debug = debug;
    b.version++;
    return true;
  }
};
function relightBackendFor(scene) {
  if (scene.backendName !== "webgpu") return webglRelightBackend;
  const backend = getRelightWebGPUBackend();
  if (!backend) {
    throw new Error(
      "[RelightPass] the scene renders with WebGPU; import '@viggle/splat-engine-three/webgpu' to relight it"
    );
  }
  return backend;
}
function saveSceneState(scene, clearEnvironment) {
  const s = scene;
  const saved = {};
  for (const key of SCENE_STATE_KEYS) {
    if (key === "environment" && !clearEnvironment) continue;
    if (s[key] === void 0 || s[key] === null) continue;
    saved[key] = s[key];
    s[key] = null;
  }
  return saved;
}
function restoreSceneState(scene, saved) {
  const s = scene;
  for (const key of Object.keys(saved)) s[key] = saved[key];
}
function isUnder(object, root) {
  let o = object.parent;
  while (o) {
    if (o === root) return true;
    o = o.parent;
  }
  return false;
}
function debugMode(v) {
  return typeof v === "number" ? v : v ? 1 : 0;
}
function clamp3(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function clamp01(v) {
  return clamp3(v, 0, 1);
}
function stripUndefined2(o) {
  const out = {};
  for (const k of Object.keys(o)) {
    if (o[k] !== void 0) out[k] = o[k];
  }
  return out;
}

// src/relight/splat-relight.ts
var ENVIRONMENT_PROXY_DEFAULTS = Object.freeze({ voxelSize: 0.1, floorFill: true });
var ENVIRONMENT_DEFAULT_LOD = "auto";
var RELIGHT_LAYER_MASK = 1 << RELIGHT_PROXY_LAYER | 1 << RELIGHT_VISIBILITY_LAYER;
var DEFAULT_SHADOW_RESOLUTION = 1024;
var DEFAULT_SHADOW_DISTANCE = 40;
var SplatRelight = class _SplatRelight {
  // ── Uniform-only ──
  _strength;
  _shadowStrength;
  /** Raw, as the splat shader multiplies it: no colour-space conversion. */
  _tint = new Color15(1, 1, 1);
  _ambient;
  _referenceLuminance;
  _blurRadius;
  _shadowBlurRadius;
  _debug = 0;
  _enabled = true;
  _environmentRefresh;
  _lightAzimuth;
  _lightElevation;
  /** Gamma-space, as authored. */
  _lightColor = new Color15(1, 0.95, 0.85);
  _lightIntensity;
  _skyColor;
  _skyIntensity;
  // ── Resource-shape ──
  _resolutionScale;
  _receiveShadows;
  _proxy;
  _proxyKey;
  _dirty = true;
  // ── Preview ──
  _preview;
  _previewMaterial = null;
  _lightOpts;
  _mainCameraOpt;
  _shadowDistance = DEFAULT_SHADOW_DISTANCE;
  // ── Runtime ──
  _scene;
  _pass = null;
  _keyLight = null;
  /** {@link RelightLightOptions.shadowBiasMode} is `'three'`. */
  _threeShadowBias = false;
  /** PlayCanvas's polygon-offset slope factor for the key light's shadow. */
  _slopeFactor = 0;
  /** The key light's bias as this instance's proxies take it. */
  _shadowBias = createProxyShadowBias();
  _targets = /* @__PURE__ */ new Map();
  _lights = /* @__PURE__ */ new Map();
  _offPreRender;
  _destroyed = false;
  _lastRebuildMs = 0;
  /**
   * Build the component on `scene` and start lighting from the next frame.
   *
   * Throws when the renderer cannot render to half-float - lighting exceeds 1
   * and the target must not clamp it - and when the scene renders with WebGPU
   * but `@viggle/splat-engine-three/webgpu` was not imported.
   */
  static create(scene, opts = {}) {
    return new _SplatRelight(scene, opts);
  }
  constructor(scene, opts) {
    this._scene = scene;
    this._strength = clamp012(opts.strength ?? 1);
    this._shadowStrength = clamp012(opts.shadowStrength ?? 1);
    if (opts.tint !== void 0) setRawColor(this._tint, opts.tint);
    this._ambient = Math.max(0, opts.ambient ?? 0);
    this._referenceLuminance = Math.max(opts.referenceLuminance ?? 1, 1e-4);
    const blurDefault = opts.blur ?? true ? 1 : 0;
    this._blurRadius = Math.max(0, opts.blurRadius ?? blurDefault);
    this._shadowBlurRadius = Math.max(0, opts.shadowBlurRadius ?? blurDefault);
    this._environmentRefresh = opts.environmentRefresh ?? "auto";
    this._lightOpts = opts.light === null ? null : { ...opts.light };
    this._lightAzimuth = opts.light?.azimuth ?? 30;
    this._lightElevation = opts.light?.elevation ?? 60;
    if (opts.light?.color !== void 0) setRawColor(this._lightColor, opts.light.color);
    this._lightIntensity = Math.max(0, opts.light?.intensity ?? 1);
    this._skyColor = opts.sky ? new Color15(0.55, 0.62, 0.78) : null;
    if (opts.sky?.color !== void 0 && this._skyColor) setRawColor(this._skyColor, opts.sky.color);
    this._skyIntensity = Math.max(0, opts.sky?.intensity ?? 0.35);
    this._resolutionScale = clamp4(opts.resolutionScale ?? 0.5, 0.05, 1);
    this._receiveShadows = opts.receiveShadows ?? false;
    this._proxy = {
      surface: opts.proxy?.surface ?? defaultProxySettings.surface,
      voxelSize: opts.proxy?.voxelSize ?? defaultProxySettings.voxelSize,
      opacityThreshold: opts.proxy?.opacityThreshold ?? defaultProxySettings.opacityThreshold,
      dilate: opts.proxy?.dilate ?? defaultProxySettings.dilate,
      smoothIterations: opts.proxy?.smoothIterations ?? defaultProxySettings.smoothIterations,
      floorFill: opts.proxy?.floorFill ?? defaultProxySettings.floorFill
    };
    sanitizeProxy(this._proxy);
    this._proxyKey = proxyKey(this._proxy);
    this._preview = opts.preview ?? "off";
    this._mainCameraOpt = opts.mainCamera;
    if (this._lightOpts) this._createKeyLight();
    this._applySky();
    this._offPreRender = scene.on("preRender", () => this._onPreRender());
    try {
      this._ensure();
    } catch (err) {
      this.destroy();
      throw err;
    }
  }
  /** Final teardown: proxies, targets, owned lights. Registered lights get their own layers back. Safe twice. */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._offPreRender();
    for (const entry of this._targets.values()) this._releaseTarget(entry);
    this._targets.clear();
    this._pass?.destroy();
    this._pass = null;
    this._keyDepthCopy?.depthTexture?.dispose();
    this._keyDepthCopy?.dispose();
    this._keyDepthCopy = null;
    this._previewMaterial?.matcap?.dispose();
    this._previewMaterial?.dispose();
    this._previewMaterial = null;
    for (const [light, entry] of this._lights) {
      light.layers.mask = entry.base;
      if (entry.owned) {
        light.removeFromParent();
        light.target?.removeFromParent();
        light.dispose();
      }
    }
    this._lights.clear();
    this._keyLight = null;
  }
  // ── Targets ─────────────────────────────────────────────────────────────
  /**
   * Light a character, a splat or an environment. Each is voxelized at the
   * start of the next frame (a few to a few tens of milliseconds, by voxel
   * size) - a LOD-bundle environment once its first chunks have streamed in -
   * and lit from that frame on.
   *
   * Idempotent: a second call returns the first call's promise and ignores its
   * options. Drops the target once it is destroyed.
   *
   * @returns Settles once the target's proxy is first built.
   */
  add(target, opts = {}) {
    const existing = this._targets.get(target);
    if (existing) return existing.ready;
    if (this._destroyed) return Promise.reject(new Error("[SplatRelight] add after destroy"));
    const environment = target instanceof Environment ? target : null;
    const character = !environment && isCharacter(target) ? target : null;
    const node = character ? null : environment ? environment.object3D : target.object3D;
    let resolveReady;
    const ready = new Promise((resolve) => {
      resolveReady = resolve;
    });
    const entry = {
      target,
      character,
      environment,
      node,
      params: null,
      pushedSplats: -1,
      proxy: stripUndefined3(opts.proxy ?? {}),
      bounds: opts.bounds ?? null,
      castShadows: opts.castShadows ?? !environment,
      lightingReceiver: opts.lightingReceiver ?? true,
      source: null,
      input: null,
      inputKey: "",
      mesh: null,
      meshKey: "",
      voxels: null,
      voxelsKey: "",
      ready,
      resolveReady,
      gpuKey: "",
      proxyMesh: null,
      skeleton: null,
      previewMesh: null,
      debug: null,
      debugVoxels: null
    };
    this._targets.set(target, entry);
    this._dirty = true;
    this._ensure();
    return ready;
  }
  /** Stop lighting a target and free its proxy. No-op when unknown. */
  remove(target) {
    const entry = this._targets.get(target);
    if (!entry) return;
    this._releaseTarget(entry);
    for (const consumer of consumersOf(entry)) this._pass?.setConsumerParams(consumer, null);
    this._targets.delete(target);
    this._pushParams();
  }
  /**
   * What one target is actually lit with: its overrides resolved against the
   * scene-wide knobs, every field present. `null` when the target is unknown.
   *
   * The pair to {@link setParams}, and what a panel over these knobs reads so
   * it does not have to keep a second copy of them. A copy is what goes stale:
   * a target added without overrides follows the component, and a panel
   * holding its own numbers would keep showing the ones it last wrote while
   * the scene moved underneath. The tint is a copy, so mutating it changes
   * nothing.
   */
  params(target) {
    const entry = this._targets.get(target);
    if (!entry) return null;
    const p = entry.params;
    return {
      strength: clamp012(p?.strength ?? this._strength),
      shadowStrength: clamp012(p?.shadowStrength ?? this._shadowStrength),
      ambient: Math.max(0, p?.ambient ?? this._ambient),
      tint: p?.tint !== void 0 ? setRawColor(new Color15(), p.tint) : this._tint.clone()
    };
  }
  /**
   * Override the scene-wide knobs for one target, across all its LOD and
   * variant splats. `null` drops the override. Uniform-only.
   */
  setParams(target, params) {
    const entry = this._targets.get(target);
    if (!entry) return;
    entry.params = params ? { ...entry.params, ...stripUndefined3(params) } : null;
    if (!entry.params) for (const consumer of consumersOf(entry)) this._pass?.setConsumerParams(consumer, null);
    entry.pushedSplats = -1;
    this._pushParams();
  }
  /**
   * The voxelized proxy for a target - vertex and triangle counts, voxel
   * grid, build time. `null` for an unknown target or before its first build.
   */
  proxyMesh(target) {
    return this._targets.get(target)?.mesh ?? null;
  }
  /**
   * What a target's proxy was built from: splat counts before and after the
   * crop. `null` for an unknown target or before its source is in.
   */
  proxySource(target) {
    const entry = this._targets.get(target);
    if (!entry?.input) return null;
    const splats = Math.floor(entry.input.positions.length / 3);
    const src = entry.source;
    return {
      splats,
      sourceSplats: src ? Math.floor(src.input.positions.length / 3) : splats,
      lodLevel: src?.lodLevel ?? null,
      lodLevels: src?.lodLevels ?? 1,
      loadMs: src?.loadMs ?? 0
    };
  }
  /**
   * The voxelizer settings one target is built with: the component's, then
   * {@link ENVIRONMENT_PROXY_DEFAULTS} for an environment, then the target's
   * own. A copy; `null` for an unknown target.
   */
  targetProxySettings(target) {
    const entry = this._targets.get(target);
    return entry ? this._settingsFor(entry) : null;
  }
  /**
   * Override voxelizer settings for one target; `null` drops every override.
   * Only that target rebuilds, on the next frame or {@link rebuild}.
   */
  setTargetProxySettings(target, next) {
    const entry = this._targets.get(target);
    if (!entry) return;
    entry.proxy = next ? { ...entry.proxy, ...stripUndefined3(next) } : {};
    this._dirty = true;
  }
  // ── Lights ──────────────────────────────────────────────────────────────
  /**
   * The owned directional key light, or `null` when built with
   * `light: null`. For the rarer three.js settings - shadow camera, map type
   * - that this component does not wrap. Its position and shadow camera are
   * refitted every frame.
   */
  get keyLight() {
    return this._keyLight;
  }
  _keyDepthCopy = null;
  _keyDepthWanted = false;
  _keyDepthFrame = -1;
  _keyDepth = { texture: null, matrix: new Matrix414() };
  _preRenders = 0;
  /**
   * The key light's shadow map as plain depth, with its world-to-shadow
   * matrix, for a splat hook that looks itself up in it (a body's
   * self-shadow): a texel fetch gives depth, 0 near to 1 far.
   *
   * It is a copy, taken each frame straight after the lit proxy draw, of the
   * depth three.js drew for the key light in that draw. A copy for two
   * reasons: under a PCF map the light's own depth texture compares in
   * hardware and must not be read through a plain sampler; and three.js draws
   * a light's shadow map again in every later draw of the frame, with that
   * draw's casters, so the light's own texture does not keep the proxies'
   * depth. The copy is a framebuffer blit: no scene pass, no draw calls, and
   * the mesh shadows on the canvas are untouched.
   *
   * What it holds is what three.js drew: the casters on the layers the
   * shadow camera names (or, if it names none, the proxies), by the faces
   * `material.shadowSide` selects - back faces for a front-sided material.
   *
   * The first call asks for the copies to start, so it returns `null`, as
   * does any call before a frame has made one. `null` also when there is
   * nothing to read: no key light, shadows off, the relight off, WebGPU, or
   * a reversed depth buffer. Call it after this component's `preRender`
   * (from a listener added later) for this frame's map. The returned object
   * and its matrix are reused: copy the matrix to keep it.
   */
  keyShadowDepth() {
    this._keyDepthWanted = true;
    const light = this._keyLight;
    if (!this.enabled || !light?.castShadow || !light.visible) return null;
    return this._keyDepthFrame === this._preRenders ? this._keyDepth : null;
  }
  _afterLitDraw = () => this._copyKeyDepth();
  /** After the lit proxy draw: the key light's depth into the copy {@link keyShadowDepth} hands over. */
  _copyKeyDepth() {
    if (!this._keyDepthWanted) return;
    const light = this._keyLight;
    const scene = this._scene;
    if (!light?.castShadow || !light.visible || scene.backendName === "webgpu") return;
    const map = light.shadow.map;
    const source = map?.depthTexture;
    if (!map || !source) return;
    const renderer = scene.renderer;
    if (renderer.state.buffers.depth.getReversed()) return;
    let copy = this._keyDepthCopy;
    if (!copy || copy.width !== map.width || copy.height !== map.height || copy.depthTexture.type !== source.type) {
      copy?.depthTexture?.dispose();
      copy?.dispose();
      copy = this._keyDepthCopy = new WebGLRenderTarget3(map.width, map.height, { depthBuffer: true, generateMipmaps: false });
      const depth = new DepthTexture(map.width, map.height, source.type);
      depth.format = source.format;
      depth.minFilter = depth.magFilter = NearestFilter4;
      depth.compareFunction = null;
      copy.depthTexture = depth;
      renderer.initRenderTarget(copy);
    }
    const gl = renderer.getContext();
    const from = renderer.properties.get(map).__webglFramebuffer;
    const to = renderer.properties.get(copy).__webglFramebuffer;
    if (!from || !to) return;
    const was = renderer.getRenderTarget();
    const state = renderer.state;
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    renderer.state.setScissorTest(false);
    gl.blitFramebuffer(0, 0, map.width, map.height, 0, 0, map.width, map.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    renderer.setRenderTarget(was);
    this._keyDepth.texture = copy.depthTexture;
    this._keyDepth.matrix.copy(light.shadow.matrix);
    this._keyDepthFrame = this._preRenders;
  }
  /**
   * Have an existing three.js light reach the proxies.
   *
   * A light only reaches a proxy when it is enabled on the relight layers;
   * this adds them to the light's own. Change a registered light's layers by
   * removing and re-adding it. The light keeps three's own colour and falloff
   * semantics, except that on the proxies a point light falls off linearly to
   * its `distance`, as the PlayCanvas build's lights do.
   */
  addLight(light) {
    this._registerLight(light, false);
  }
  /** Undo {@link addLight}: restores the light's own layers. */
  removeLight(light) {
    const entry = this._lights.get(light);
    if (!entry) return;
    light.layers.mask = entry.base;
    this._lights.delete(light);
    if (light === this._keyLight) this._keyLight = null;
  }
  /**
   * Create an omni light that reaches both the app's layers and the proxies,
   * added to the scene. Owned: disposed with the component. Toggle it with
   * `visible`; move it with `position`.
   */
  addPointLight(opts = {}) {
    if (this._destroyed) throw new Error("[SplatRelight] addPointLight after destroy");
    const color = new Color15(1, 1, 1);
    if (opts.color !== void 0) setRawColor(color, opts.color);
    const intensity = opts.intensity ?? 1;
    const range = opts.range ?? 5;
    const light = new PointLight2(16777215, intensity, range, 0);
    light.name = "splat-relight-point";
    setPlayCanvasLightColor(light, color, intensity);
    light.castShadow = opts.castShadows ?? false;
    light.shadow.camera.near = 0.05;
    light.shadow.camera.far = range;
    light.layers.mask = layerMask(opts.layers ?? [0]);
    if (opts.position) light.position.set(opts.position.x, opts.position.y, opts.position.z);
    this._scene.threeScene.add(light);
    this._registerLight(light, true);
    return light;
  }
  // ── Uniform-only knobs ──────────────────────────────────────────────────
  /**
   * How far the proxy lighting replaces the baked look, 0..1. Independent of
   * {@link shadowStrength}: strength 0 with shadow strength 1 keeps the baked
   * colours and darkens only where a proxy blocks the light - the look for an
   * environment capture, whose baked lighting is real. With both at `0` on
   * every target the pass stops rendering altogether - a true no-op in pixels
   * and in cost.
   */
  get strength() {
    return this._strength;
  }
  set strength(v) {
    this._strength = clamp012(v);
    this._pushParams();
  }
  /**
   * Cast-shadow depth on the splats, 0..1, independent of {@link strength}.
   * Inert unless {@link receiveShadows} is on.
   */
  get shadowStrength() {
    return this._shadowStrength;
  }
  set shadowStrength(v) {
    this._shadowStrength = clamp012(v);
    this._pushParams();
  }
  /** Floor under the light term, so faces turned from every light are not black. */
  get ambient() {
    return this._ambient;
  }
  set ambient(v) {
    this._ambient = Math.max(0, v);
    this._pushParams();
  }
  /** Tint on the received light only, never the base colour. Applied as given. */
  getTint() {
    return this._tint.clone();
  }
  setTint(c) {
    setRawColor(this._tint, c);
    this._pushParams();
  }
  /**
   * The proxy brightness that counts as "normally lit". Lighting is divided
   * by it, so strength moves contrast rather than exposure. Calibrate it to
   * the scene's key light.
   */
  get referenceLuminance() {
    return this._referenceLuminance;
  }
  set referenceLuminance(v) {
    this._referenceLuminance = Math.max(v, 1e-4);
    this._pushParams();
  }
  /** The 3x3 tent over the lighting texture that keeps animated lighting stable. */
  get blur() {
    return this._blurRadius > 0 || this._shadowBlurRadius > 0;
  }
  set blur(v) {
    this._blurRadius = v ? 1 : 0;
    this._shadowBlurRadius = v ? 1 : 0;
    this._pushParams();
  }
  /**
   * Radius of the tent over the lighting, in texels of the proxy target.
   * Default `1`; `0` is a single tap and the raw bake.
   *
   * The knob that softens a cast shadow being read through {@link strength}
   * alone - the shadow map lives in this channel - and it softens the
   * terminator across the subject with it. For a soft shadow and a crisp
   * subject, raise {@link shadowBlurRadius} instead, or filter the shadow map
   * itself with {@link RelightLightOptions.shadowType}.
   */
  get blurRadius() {
    return this._blurRadius;
  }
  set blurRadius(v) {
    this._blurRadius = Math.max(0, v);
    this._pushParams();
  }
  /**
   * Radius of the tent over the shadow-visibility channel, in texels of the
   * proxy target. Default `1`.
   *
   * Inert while {@link shadowStrength} is 0 or the pass was built without
   * `receiveShadows`, because nothing reads that channel then.
   */
  get shadowBlurRadius() {
    return this._shadowBlurRadius;
  }
  set shadowBlurRadius(v) {
    this._shadowBlurRadius = Math.max(0, v);
    this._pushParams();
  }
  /** Suspend the effect without dropping anything. */
  get enabled() {
    return this._enabled;
  }
  set enabled(v) {
    this._enabled = v;
    this._pushParams();
  }
  /**
   * See {@link EnvironmentRefreshMode}: kept for the PlayCanvas build's API.
   * Every splat in this port samples the live lighting each frame, so
   * environments are always current whatever the mode.
   */
  get environmentRefresh() {
    return this._environmentRefresh;
  }
  set environmentRefresh(v) {
    this._environmentRefresh = v;
    this._pushParams();
  }
  /** See {@link RelightPass.invalidateEnvironments}. */
  invalidateEnvironments() {
    this._pass?.invalidateEnvironments();
  }
  /** Frames on which the published lighting changed, since the pass was last built. A cost probe. */
  get environmentRefreshFrames() {
    return this._pass?.environmentRefreshFrames ?? 0;
  }
  /**
   * Paint the splats with the relight sample instead of lighting them:
   * `1` the lighting, `2` the shadow visibility, `0` off. Diagnostic.
   */
  get debug() {
    return this._debug;
  }
  set debug(v) {
    this._debug = v === 1 || v === 2 ? v : 0;
    this._pushParams();
  }
  /** Key light azimuth, degrees. 0 = +Z, 90 = +X. */
  get lightAzimuth() {
    return this._lightAzimuth;
  }
  set lightAzimuth(v) {
    this._lightAzimuth = v;
  }
  /** Key light elevation, degrees, -90..90. */
  get lightElevation() {
    return this._lightElevation;
  }
  set lightElevation(v) {
    this._lightElevation = clamp4(v, -90, 90);
  }
  /** Key light intensity. */
  get lightIntensity() {
    return this._lightIntensity;
  }
  set lightIntensity(v) {
    this._lightIntensity = Math.max(0, v);
    this._applyKeyLightColor();
  }
  /** Key light colour, gamma-space as authored. */
  getLightColor() {
    return this._lightColor.clone();
  }
  setLightColor(c) {
    setRawColor(this._lightColor, c);
    this._applyKeyLightColor();
  }
  /**
   * How dark the key light's shadow map is allowed to make a surface, `0..1`.
   *
   * Live, and the first thing to reach for when a cast shadow reads as a hole
   * rather than as shade. It lifts the shadow where it is MADE, so everything
   * downstream sees the lifted value - the proxy render, and therefore the
   * lighting channel every splat samples. Reads `1` when there is no key
   * light; setting it is then a no-op.
   */
  get lightShadowIntensity() {
    return this._keyLight?.shadow.intensity ?? 1;
  }
  set lightShadowIntensity(v) {
    if (this._keyLight) this._keyLight.shadow.intensity = clamp012(v);
  }
  /**
   * How the key light's shadow map is filtered. See
   * {@link RelightLightOptions.shadowType} - including which values are
   * renderer-wide in three.js. Reads `pcf3` when there is no key light.
   */
  get lightShadowType() {
    const light = this._keyLight;
    if (!light) return "pcf3";
    const type = this._scene.renderer.shadowMap.type;
    if (type === BasicShadowMap) return "pcf1";
    if (type === VSMShadowMap) return "vsm16";
    return light.shadow.radius >= 2 ? "pcf5" : "pcf3";
  }
  set lightShadowType(v) {
    if (this._keyLight) applyShadowType(this._scene, this._keyLight, v, this.lightVsmBlurSize);
  }
  /** Blur kernel for the `vsm` shadow types, in texels. Inert under `pcf`. */
  get lightVsmBlurSize() {
    return this._keyLight ? this._keyLight.shadow.blurSamples : 11;
  }
  set lightVsmBlurSize(v) {
    const light = this._keyLight;
    if (!light) return;
    light.shadow.blurSamples = Math.max(1, Math.round(v));
    if (this._scene.renderer.shadowMap.type === VSMShadowMap) light.shadow.radius = Math.max(1, (light.shadow.blurSamples - 1) / 2);
  }
  /** Sky fill intensity. No-op unless built with `sky`. Scene-wide. */
  get skyIntensity() {
    return this._skyIntensity;
  }
  set skyIntensity(v) {
    this._skyIntensity = Math.max(0, v);
    this._applySky();
  }
  /** Sky fill colour, or `null` when built without `sky`. */
  getSkyColor() {
    return this._skyColor?.clone() ?? null;
  }
  setSkyColor(c) {
    if (!this._skyColor) return;
    setRawColor(this._skyColor, c);
    this._applySky();
  }
  // ── Resource-shape knobs ────────────────────────────────────────────────
  /** Lighting-texture size as a fraction of the canvas, 0.05..1. Reallocates. */
  get resolutionScale() {
    return this._resolutionScale;
  }
  set resolutionScale(v) {
    const next = clamp4(v, 0.05, 1);
    if (next === this._resolutionScale) return;
    this._resolutionScale = next;
    this._dirty = true;
  }
  /**
   * Cast shadows on the splats. Costs a second proxy render a frame, so it is
   * a rebuild: the pass is replaced.
   */
  get receiveShadows() {
    return this._receiveShadows;
  }
  set receiveShadows(v) {
    if (v === this._receiveShadows) return;
    this._receiveShadows = v;
    this._dirty = true;
  }
  get surface() {
    return this._proxy.surface;
  }
  set surface(v) {
    this.setProxySettings({ surface: v });
  }
  get voxelSize() {
    return this._proxy.voxelSize;
  }
  set voxelSize(v) {
    this.setProxySettings({ voxelSize: v });
  }
  get opacityThreshold() {
    return this._proxy.opacityThreshold;
  }
  set opacityThreshold(v) {
    this.setProxySettings({ opacityThreshold: v });
  }
  get dilate() {
    return this._proxy.dilate;
  }
  set dilate(v) {
    this.setProxySettings({ dilate: v });
  }
  get smoothIterations() {
    return this._proxy.smoothIterations;
  }
  set smoothIterations(v) {
    this.setProxySettings({ smoothIterations: v });
  }
  get floorFill() {
    return this._proxy.floorFill;
  }
  set floorFill(v) {
    this.setProxySettings({ floorFill: v });
  }
  /** Every voxelizer knob at once. A copy. */
  get proxySettings() {
    return { ...this._proxy };
  }
  /** Set several voxelizer knobs; one rebuild however many change. */
  setProxySettings(next) {
    Object.assign(this._proxy, stripUndefined3(next));
    sanitizeProxy(this._proxy);
    const key = proxyKey(this._proxy);
    if (key === this._proxyKey) return;
    this._proxyKey = key;
    this._dirty = true;
  }
  /**
   * Apply pending resource-shape changes now rather than at the start of the
   * next frame - for a script that screenshots the result straight after.
   */
  rebuild() {
    this._dirty = true;
    this._ensure();
  }
  /** Milliseconds the last rebuild that did work took, voxelizing included. */
  get lastRebuildMs() {
    return this._lastRebuildMs;
  }
  // ── Preview ─────────────────────────────────────────────────────────────
  /**
   * Off / voxels / mesh. Runtime-switchable, and never part of the lighting:
   * voxels are lines, and the mesh preview is a separate mesh with its own
   * material on layer 0, never on a relight layer. The first switch to
   * `voxels` builds the cell overlay.
   */
  get preview() {
    return this._preview;
  }
  set preview(v) {
    if (v === this._preview) return;
    this._preview = v;
    if (v === "voxels") this._dirty = true;
    this._syncPreview();
  }
  // ── Introspection ───────────────────────────────────────────────────────
  /** The composed lighting texture, `rgb` light and `a` coverage. Debug only. */
  get lightingTexture() {
    return this._pass?.lightingTexture ?? null;
  }
  /** `[width, height]` of the lighting texture; `[0, 0]` before the pass exists. */
  get resolution() {
    return this._pass?.resolution ?? [0, 0];
  }
  /**
   * The three.js layer the proxies render on. Enabling it on a camera shows
   * the raw proxy - a debugging aid.
   */
  get proxyLayerId() {
    return RELIGHT_PROXY_LAYER;
  }
  /** Whether the pass is rendering this frame (off with every strength and shadow strength at 0). */
  get active() {
    return this._pass?.enabled ?? false;
  }
  // ── Internals ───────────────────────────────────────────────────────────
  _onPreRender() {
    if (this._destroyed) return;
    this._preRenders++;
    for (const entry of Array.from(this._targets.values())) {
      if (targetDestroyed(entry)) {
        this.remove(entry.target);
        continue;
      }
      if (entry.environment && (!entry.source || this._inputKeyFor(entry) !== entry.inputKey)) this._dirty = true;
      if (entry.character && entry.input && densestSplatOf(entry.character).key !== entry.inputKey) this._dirty = true;
    }
    if (this._dirty) this._ensure();
    for (const entry of this._targets.values()) {
      if (entry.params && splatCount(entry) !== entry.pushedSplats) this._pushTargetParams(entry);
    }
    const pass = this._pass;
    if (!pass) return;
    for (const entry of this._targets.values()) if (entry.skeleton) poseSkeleton(entry);
    this._placeKeyLight();
    pass.afterLitDraw = this._afterLitDraw;
    pass.render();
  }
  /**
   * The allocator. Idempotent: brings every resource-shape resource in line
   * with the settings and does nothing where it already is.
   */
  _ensure() {
    if (this._destroyed || !this._dirty) return;
    const scene = this._scene;
    const t0 = performance.now();
    let work = false;
    for (const entry of this._targets.values()) {
      const settings = this._settingsFor(entry);
      entry.node?.updateWorldMatrix(true, false);
      const scale = entry.node ? maxAxisScale(entry.node.matrixWorld) : 1;
      const local = { ...settings, voxelSize: settings.voxelSize / scale };
      if (!this._ensureInput(entry)) continue;
      const key = `${proxyKey(settings)}|${scale}|${entry.inputKey}`;
      if (entry.meshKey !== key) {
        const before = entry.mesh;
        entry.mesh = buildProxyMesh(entry.input, local);
        entry.meshKey = key;
        work = true;
        if (!before) entry.resolveReady();
        warnIfCoarsened(entry, local.voxelSize);
      }
      if (this._preview === "voxels" && entry.voxelsKey !== key) {
        const exact = local.surface === "blocky" && local.smoothIterations === 0;
        entry.voxels = exact ? entry.mesh : buildProxyMesh(entry.input, { ...local, surface: "blocky", smoothIterations: 0 });
        entry.voxelsKey = key;
        work = true;
      }
    }
    if (this._pass && this._pass.visibilityEnabled !== this._receiveShadows) {
      for (const entry of this._targets.values()) this._releaseTarget(entry);
      this._pass.destroy();
      this._pass = null;
    }
    if (!this._pass) {
      this._pass = RelightPass.create(scene, {
        resolutionScale: this._resolutionScale,
        referenceLuminance: this._referenceLuminance,
        blurRadius: this._blurRadius,
        shadowBlurRadius: this._shadowBlurRadius,
        visibility: this._receiveShadows,
        mainCamera: this._mainCameraOpt,
        environmentRefresh: this._environmentRefresh,
        shadowBias: this._shadowBias
      });
      for (const entry of this._targets.values()) entry.pushedSplats = -1;
      this._stampLights();
      work = true;
    }
    this._pass.resolutionScale = this._resolutionScale;
    for (const entry of this._targets.values()) {
      if (!entry.mesh || entry.gpuKey === entry.meshKey) continue;
      this._releaseTarget(entry);
      this._attachTarget(entry, this._pass);
      entry.gpuKey = entry.meshKey;
      work = true;
    }
    this._syncPreview();
    this._pushParams();
    this._dirty = false;
    if (work) this._lastRebuildMs = performance.now() - t0;
  }
  _attachTarget(entry, pass) {
    const result = entry.mesh;
    if (!result || result.indices.length === 0) return;
    const geometry = new BufferGeometry9();
    geometry.setAttribute("position", new BufferAttribute8(result.positions, 3));
    geometry.setAttribute("normal", new BufferAttribute8(result.normals, 3));
    geometry.setIndex(new BufferAttribute8(result.indices, 1));
    const character = entry.character;
    let proxy;
    let parent;
    if (character && result.boneIndices && result.boneWeights) {
      const armature = character.armature;
      const numBones = armature.numBones;
      addSkinAttributes(geometry, result.boneIndices, result.boneWeights, numBones);
      const bones = [];
      const inverses = [];
      for (let b = 0; b <= numBones; b++) {
        bones.push(new Bone());
        const inv = new Matrix414();
        const src = armature.inverseBindPose[b];
        if (b < numBones && src) inv.fromArray(src.data);
        inverses.push(inv);
      }
      const skeleton = new Skeleton2(bones, inverses);
      const skinned = new SkinnedMesh2(geometry, pass.proxyMaterial);
      skinned.skeleton = skeleton;
      entry.skeleton = skeleton;
      poseSkeleton(entry);
      proxy = skinned;
      parent = armature.object3D;
    } else {
      proxy = new Mesh11(geometry, pass.proxyMaterial);
      parent = entry.node ?? character.armature.object3D;
    }
    proxy.name = "splat-relight-proxy";
    proxy.frustumCulled = false;
    proxy.castShadow = entry.castShadows;
    proxy.receiveShadow = true;
    parent.add(proxy);
    pass.addProxy(proxy, entry.lightingReceiver);
    entry.proxyMesh = proxy;
    const material = this._previewMaterialFor();
    let preview;
    if (entry.skeleton) {
      const skinned = new SkinnedMesh2(geometry, material);
      skinned.skeleton = entry.skeleton;
      preview = skinned;
    } else {
      preview = new Mesh11(geometry, material);
    }
    preview.name = "splat-relight-preview";
    preview.frustumCulled = false;
    preview.renderOrder = 1e6;
    parent.add(preview);
    entry.previewMesh = preview;
    const debug = ProxyMeshDebug.create(this._scene, { mode: "off" });
    debug.armature = entry.skeleton ? character.armature : null;
    debug.node = entry.skeleton ? null : parent;
    entry.debug = debug;
  }
  /** Free one target's GPU state, holders of references first. */
  _releaseTarget(entry) {
    if (entry.proxyMesh) {
      this._pass?.removeProxy(entry.proxyMesh);
      entry.proxyMesh.removeFromParent();
      entry.proxyMesh.geometry.dispose();
    }
    entry.proxyMesh = null;
    entry.previewMesh?.removeFromParent();
    entry.previewMesh = null;
    entry.skeleton?.dispose();
    entry.skeleton = null;
    entry.debug?.destroy();
    entry.debug = null;
    entry.debugVoxels = null;
    entry.gpuKey = "";
  }
  _previewMaterialFor() {
    if (this._previewMaterial) return this._previewMaterial;
    const mat = new MeshMatcapMaterial({ name: "splat-relight-preview", matcap: previewMatcap(), transparent: true });
    mat.fog = false;
    this._previewMaterial = mat;
    return mat;
  }
  _syncPreview() {
    for (const entry of this._targets.values()) {
      if (entry.previewMesh) entry.previewMesh.visible = this._preview === "mesh";
      if (!entry.debug) continue;
      const show = this._preview === "voxels" && entry.voxelsKey === entry.meshKey;
      if (show && entry.debugVoxels !== entry.voxels) {
        entry.debug.setVoxels(entry.voxels);
        entry.debugVoxels = entry.voxels;
      }
      entry.debug.mode = show ? "voxels" : "off";
    }
  }
  /** Push every uniform-only knob to the pass. Cheap; no allocation per call. */
  _pushParams() {
    const pass = this._pass;
    if (!pass) return;
    pass.setDefaults({
      strength: this._strength,
      shadowStrength: this._shadowStrength,
      ambient: this._ambient,
      tint: { r: this._tint.r, g: this._tint.g, b: this._tint.b },
      debug: this._debug
    });
    pass.referenceLuminance = this._referenceLuminance;
    pass.blurRadius = this._blurRadius;
    pass.shadowBlurRadius = this._shadowBlurRadius;
    pass.environmentRefresh = this._environmentRefresh;
    const samples = (strength, shadow) => strength > 0 || this._receiveShadows && shadow > 0;
    let live = samples(this._strength, this._shadowStrength);
    for (const entry of this._targets.values()) {
      if (entry.params) {
        this._pushTargetParams(entry);
        const p = entry.params;
        if (samples(p.strength ?? this._strength, p.shadowStrength ?? this._shadowStrength)) live = true;
      }
    }
    pass.enabled = this._enabled && (live || this._debug > 0);
  }
  _pushTargetParams(entry) {
    const pass = this._pass;
    const p = entry.params;
    if (!pass || !p) return;
    const tint = p.tint !== void 0 ? setRawColor(new Color15(), p.tint) : this._tint;
    const resolved = {
      strength: clamp012(p.strength ?? this._strength),
      shadowStrength: clamp012(p.shadowStrength ?? this._shadowStrength),
      ambient: Math.max(0, p.ambient ?? this._ambient),
      tint: { r: tint.r, g: tint.g, b: tint.b }
    };
    for (const consumer of consumersOf(entry)) pass.setConsumerParams(consumer, resolved);
    entry.pushedSplats = splatCount(entry);
  }
  /** Make `entry.input` current. `false` while an environment has no splat to read yet. */
  _ensureInput(entry) {
    const env = entry.environment;
    if (!env) {
      if (entry.character) {
        const densest = densestSplatOf(entry.character);
        if (!entry.input || entry.inputKey !== densest.key) {
          entry.input = proxyInputFromSplat(densest.splat, entry.character.armature, this._scene);
          entry.inputKey = densest.key;
        }
      } else if (!entry.input) {
        entry.input = proxyInputFromSplat(entry.target, null, this._scene);
      }
      return true;
    }
    if (!entry.source) {
      entry.source = proxyInputFromEnvironment(env);
      if (!entry.source) return false;
    }
    const key = this._inputKeyFor(entry);
    if (entry.input && entry.inputKey === key) return true;
    const box = entry.bounds;
    entry.input = box ? cropInputToWorldBox(entry.source.input, env.object3D.matrixWorld.elements, box.min, box.max) : entry.source.input;
    entry.inputKey = key;
    return true;
  }
  /** The crop an environment's input is cut with, as a comparable string. */
  _inputKeyFor(entry) {
    const box = entry.bounds;
    if (!box) return "uncropped";
    const env = entry.environment;
    env.object3D.updateWorldMatrix(true, false);
    return `${box.min.x},${box.min.y},${box.min.z}|${box.max.x},${box.max.y},${box.max.z}|` + env.object3D.matrixWorld.elements.join(",");
  }
  _settingsFor(entry) {
    const out = {
      ...this._proxy,
      ...entry.environment ? ENVIRONMENT_PROXY_DEFAULTS : {},
      ...entry.proxy
    };
    sanitizeProxy(out);
    return out;
  }
  _createKeyLight() {
    const o = this._lightOpts;
    const light = new DirectionalLight();
    light.name = "splat-relight-key-light";
    light.castShadow = o.castShadows ?? true;
    light.layers.mask = layerMask(o.layers ?? [0]);
    const res = o.shadowResolution ?? DEFAULT_SHADOW_RESOLUTION;
    light.shadow.mapSize.set(res, res);
    this._threeShadowBias = o.shadowBiasMode === "three";
    if (this._threeShadowBias) {
      light.shadow.bias = o.shadowBias ?? -5e-4;
      light.shadow.normalBias = o.normalOffsetBias ?? 0;
    } else {
      this._slopeFactor = clamp012(o.shadowBias ?? 0.05) * 10;
      light.shadow.bias = PC_SHADOW_COMPARE_BIAS;
      light.shadow.normalBias = clamp012(o.normalOffsetBias ?? 0);
      relightBackendFor(this._scene).configureKeyLight(light, this._shadowBias);
    }
    light.shadow.intensity = clamp012(o.shadowIntensity ?? 1);
    light.shadow.blurSamples = Math.max(1, Math.round(o.vsmBlurSize ?? 11));
    this._shadowDistance = Math.max(0.1, o.shadowDistance ?? DEFAULT_SHADOW_DISTANCE);
    if (o.shadowType !== void 0) applyShadowType(this._scene, light, o.shadowType, light.shadow.blurSamples);
    this._scene.threeScene.add(light, light.target);
    this._keyLight = light;
    this._registerLight(light, true);
    this._applyKeyLightColor();
  }
  _applyKeyLightColor() {
    if (this._keyLight) setPlayCanvasLightColor(this._keyLight, this._lightColor, this._lightIntensity);
  }
  /**
   * Point the key light along azimuth/elevation and fit its shadow camera.
   *
   * The toward-the-light vector is `(cosE sinA, sinE, cosE cosA)`. The shadow
   * covers the view frustum out to the shadow distance, as PlayCanvas fits its
   * directional shadows: the slice's bounding sphere, snapped to whole shadow
   * texels in the light's frame so a moving camera does not make the shadow
   * edges crawl.
   */
  _placeKeyLight() {
    const light = this._keyLight;
    if (!light) return;
    const az = this._lightAzimuth * DEG2;
    const el = this._lightElevation * DEG2;
    _toLight.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const camera = this._mainCameraOpt ?? this._scene.camera;
    camera.updateMatrixWorld();
    let radius = 1;
    _center.set(0, 0, 0);
    if (light.castShadow && camera.isPerspectiveCamera) {
      const near = camera.near;
      const far = Math.min(camera.far, this._shadowDistance);
      const tanV = Math.tan(camera.fov * DEG2 / 2) / camera.zoom;
      const tanH = tanV * camera.aspect;
      const corners = _corners;
      let i = 0;
      for (const z of [near, far]) {
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) corners[i++].set(sx * z * tanH, sy * z * tanV, -z).applyMatrix4(camera.matrixWorld);
        }
      }
      for (const p of corners) _center.add(p);
      _center.multiplyScalar(1 / corners.length);
      radius = 0;
      for (const p of corners) radius = Math.max(radius, p.distanceTo(_center));
      const texel = 2 * radius / light.shadow.mapSize.x;
      _lightBasis.lookAt(_origin, _toLight, _up4(_toLight));
      _lightToFrame.copy(_lightBasis).transpose();
      _snap.copy(_center).applyMatrix4(_lightInverse.copy(_lightBasis).transpose());
      _snap.x = Math.round(_snap.x / texel) * texel;
      _snap.y = Math.round(_snap.y / texel) * texel;
      _center.copy(_snap.applyMatrix4(_lightBasis));
      const cam = light.shadow.camera;
      cam.left = -radius;
      cam.right = radius;
      cam.top = radius;
      cam.bottom = -radius;
      let distance = 2 * radius;
      cam.near = 0;
      cam.far = 4 * radius;
      if (!this._threeShadowBias) {
        light.shadow.bias = PC_SHADOW_COMPARE_BIAS;
        if (this._casterDepthRange(radius)) {
          const { min, max } = _depthRange;
          distance = max + 0.1;
          cam.near = 0.01;
          const casterFar = max - min + 0.2;
          cam.far = max - Math.min(min, -radius) + 0.2;
          light.shadow.bias = PC_SHADOW_COMPARE_BIAS * (casterFar - cam.near) / (cam.far - cam.near);
        }
      }
      cam.updateProjectionMatrix();
      this._shadowBias.toLight.copy(_toLight);
      this._shadowBias.slope = this._threeShadowBias ? 0 : this._slopeFactor * texel;
      light.position.copy(_center).addScaledVector(_toLight, distance);
    } else {
      light.position.copy(_center).addScaledVector(_toLight, 1);
    }
    light.target.position.copy(light.position).sub(_toLight);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
  }
  /**
   * The depth span, along the light from {@link _center}, of the shadow
   * casters whose bounds fall in the map's `radius` square: what PlayCanvas
   * fits a directional shadow camera's near and far to. Into `_depthRange`;
   * false when no caster is in the map.
   */
  _casterDepthRange(radius) {
    const union = _casterUnion.makeEmpty();
    this._scene.threeScene.traverseVisible((o) => {
      const mesh = o;
      if (!mesh.isMesh || !mesh.castShadow) return;
      const world = casterWorldBox(mesh, _casterBox);
      if (!world) return;
      const inLight = _casterLight.copy(world).translate(_negCenter.copy(_center).negate()).applyMatrix4(_lightToFrame);
      if (inLight.max.x < -radius || inLight.min.x > radius || inLight.max.y < -radius || inLight.min.y > radius) return;
      union.union(world);
    });
    if (union.isEmpty()) return false;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 8; i++) {
      _corner.set(i & 1 ? union.max.x : union.min.x, i & 2 ? union.max.y : union.min.y, i & 4 ? union.max.z : union.min.z);
      const d = _corner.sub(_center).dot(_toLight);
      if (d < min) min = d;
      if (d > max) max = d;
    }
    _depthRange.min = min;
    _depthRange.max = max;
    return true;
  }
  _applySky() {
    if (!this._skyColor) return;
    const k = this._skyIntensity;
    const amb = this._scene.ambientLight;
    amb.color.setRGB(this._skyColor.r * k, this._skyColor.g * k, this._skyColor.b * k);
    amb.intensity = 1;
  }
  _registerLight(light, owned) {
    if (this._destroyed || this._lights.has(light)) return;
    const entry = { base: light.layers.mask & ~RELIGHT_LAYER_MASK, owned };
    this._lights.set(light, entry);
    this._stampLight(light, entry);
  }
  _stampLights() {
    for (const [light, entry] of this._lights) this._stampLight(light, entry);
  }
  /** The light's own layers, plus the relight layers the current pass draws. */
  _stampLight(light, entry) {
    const relight = this._receiveShadows ? RELIGHT_LAYER_MASK : 1 << RELIGHT_PROXY_LAYER;
    light.layers.mask = entry.base | relight;
  }
};
var DEG2 = Math.PI / 180;
var PC_SHADOW_COMPARE_BIAS = -1e-4;
var _depthRange = { min: 0, max: 0 };
var _casterUnion = new Box32();
var _casterBox = new Box32();
var _casterLight = new Box32();
var _negCenter = new Vector325();
var _corner = new Vector325();
var _lightToFrame = new Matrix414();
var _toLight = new Vector325();
var _center = new Vector325();
var _snap = new Vector325();
var _origin = new Vector325();
var _corners = Array.from({ length: 8 }, () => new Vector325());
var _lightBasis = new Matrix414();
var _lightInverse = new Matrix414();
var _upY = new Vector325(0, 1, 0);
var _upZ = new Vector325(0, 0, 1);
function _up4(dir) {
  return Math.abs(dir.y) > 0.99 ? _upZ : _upY;
}
var COARSEN_WARN_RATIO = 2;
function sanitizeProxy(p) {
  p.voxelSize = clamp4(p.voxelSize, 1e-3, 10);
  p.opacityThreshold = clamp012(p.opacityThreshold);
  p.dilate = Math.max(0, Math.round(p.dilate));
  p.smoothIterations = Math.max(0, Math.round(p.smoothIterations));
  p.surface = p.surface === "smooth" ? "smooth" : "blocky";
  p.floorFill = !!p.floorFill;
}
function isCharacter(t) {
  return t.armature !== void 0 && Array.isArray(t.splats);
}
function targetDestroyed(entry) {
  if (entry.character) return entry.character.destroyed;
  if (entry.environment) return !!entry.source && (!entry.environment.splat || entry.environment.splat.destroyed);
  return entry.target.destroyed;
}
function consumersOf(entry) {
  const c = entry.character;
  return c ? [...c.splats, ...c.variantSplats] : [entry.target];
}
function warnIfCoarsened(entry, requested) {
  const used = entry.mesh?.voxelSize ?? requested;
  if (!entry.node || used <= requested * COARSEN_WARN_RATIO) return;
  console.warn(
    `[SplatRelight] ${entry.node.name}: voxel size coarsened from ${requested.toPrecision(3)} to ${used.toPrecision(3)} (local units) to fit the voxel grid ceiling. Crop the target with \`bounds\` to where characters walk.`
  );
}
function densestSplatOf(character) {
  let best = 0;
  for (let i = 1; i < character.splats.length; i++) {
    if (character.splats[i].numSplats > character.splats[best].numSplats) best = i;
  }
  const splat = character.splats[best];
  return { splat, key: `${best}|${splat.numSplats}` };
}
function splatCount(entry) {
  const c = entry.character;
  return c ? c.splats.length + c.variantSplats.length : 1;
}
function addSkinAttributes(geometry, indices, weights, numBones) {
  const n = weights.length / 4;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(weights);
  for (let v = 0; v < n; v++) {
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const i = v * 4 + j;
      skinIndex[i] = indices[i];
      if (weights[i] > 0) total += weights[i];
    }
    if (total > 0) continue;
    skinIndex[v * 4] = numBones;
    skinWeight[v * 4] = 1;
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute8(skinWeight, 4));
}
function casterWorldBox(mesh, out) {
  if (mesh.isSkinnedMesh) {
    const box = skinnedWorldBox(mesh, out);
    if (box !== void 0) return box;
  }
  let local;
  if (mesh.isInstancedMesh || mesh.isSkinnedMesh) {
    const bounded = mesh;
    const version = bounded.isInstancedMesh ? bounded.instanceMatrix.version : 0;
    if (!bounded.boundingBox || _boundsVersion.get(mesh) !== version) {
      bounded.computeBoundingBox();
      _boundsVersion.set(mesh, version);
    }
    local = bounded.boundingBox;
  } else {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    local = mesh.geometry.boundingBox;
  }
  if (!local || local.isEmpty()) return null;
  return out.copy(local).applyMatrix4(mesh.matrixWorld);
}
function boneBoxesOf(mesh) {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute("position");
  const skinIndex = geometry.getAttribute("skinIndex");
  const skinWeight = geometry.getAttribute("skinWeight");
  const skeleton = mesh.skeleton;
  if (!position || !skinIndex || !skinWeight || !skeleton) return void 0;
  const numBones = skeleton.bones.length;
  const version = position.isBufferAttribute ? position.version : position.data.version;
  const cached = _boneBoxes.get(mesh);
  if (cached && cached.geometry === geometry && cached.version === version && cached.numBones === numBones) {
    return cached.boxes;
  }
  const boxes = new Float32Array(numBones * 6);
  for (let b = 0; b < numBones; b++) {
    boxes.fill(Infinity, b * 6, b * 6 + 3);
    boxes.fill(-Infinity, b * 6 + 3, b * 6 + 6);
  }
  for (let i = 0; i < position.count; i++) {
    _skinVertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) === 0) continue;
      const b = skinIndex.getComponent(i, j);
      const inverse = skeleton.boneInverses[b];
      if (b >= numBones || !inverse) continue;
      _boneVertex.copy(_skinVertex).applyMatrix4(inverse);
      const o = b * 6;
      if (_boneVertex.x < boxes[o]) boxes[o] = _boneVertex.x;
      if (_boneVertex.y < boxes[o + 1]) boxes[o + 1] = _boneVertex.y;
      if (_boneVertex.z < boxes[o + 2]) boxes[o + 2] = _boneVertex.z;
      if (_boneVertex.x > boxes[o + 3]) boxes[o + 3] = _boneVertex.x;
      if (_boneVertex.y > boxes[o + 4]) boxes[o + 4] = _boneVertex.y;
      if (_boneVertex.z > boxes[o + 5]) boxes[o + 5] = _boneVertex.z;
    }
  }
  _boneBoxes.set(mesh, { geometry, version, numBones, boxes });
  return boxes;
}
function skinnedWorldBox(mesh, out) {
  const boxes = boneBoxesOf(mesh);
  if (!boxes) return void 0;
  out.makeEmpty();
  _skinToWorld.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
  const bones = mesh.skeleton.bones;
  for (let b = 0; b < bones.length; b++) {
    const o = b * 6;
    if (boxes[o] > boxes[o + 3]) continue;
    _boneBox.min.set(boxes[o], boxes[o + 1], boxes[o + 2]);
    _boneBox.max.set(boxes[o + 3], boxes[o + 4], boxes[o + 5]);
    const bone = bones[b];
    _boneToWorld.copy(_skinToWorld);
    if (bone) _boneToWorld.multiply(bone.matrixWorld);
    out.union(_boneBox.applyMatrix4(_boneToWorld));
  }
  return out.isEmpty() ? null : out;
}
var _boneBoxes = /* @__PURE__ */ new WeakMap();
var _boundsVersion = /* @__PURE__ */ new WeakMap();
var _skinVertex = new Vector325();
var _boneVertex = new Vector325();
var _boneBox = new Box32();
var _skinToWorld = new Matrix414();
var _boneToWorld = new Matrix414();
function poseSkeleton(entry) {
  const bones = entry.skeleton.bones;
  const world = entry.character.armature.boneWorldMatrices;
  for (let b = 0; b < bones.length - 1; b++) {
    const m = world[b];
    if (m) bones[b].matrixWorld.fromArray(m.data);
  }
}
function proxyKey(p) {
  return `${p.surface}|${p.voxelSize}|${p.opacityThreshold}|${p.dilate}|${p.smoothIterations}|${p.floorFill}`;
}
function layerMask(layers) {
  let mask = 0;
  for (const id of layers) mask |= 1 << (id | 0);
  return mask;
}
function setPlayCanvasLightColor(light, gamma, intensity) {
  const k = intensity >= 1 ? intensity : 1;
  const pre = intensity >= 1 ? 1 : intensity;
  const scale = intensity > 0 ? k / intensity : 1;
  light.color.setRGB(
    Math.pow(gamma.r * pre, 2.2) * scale,
    Math.pow(gamma.g * pre, 2.2) * scale,
    Math.pow(gamma.b * pre, 2.2) * scale
  );
  light.intensity = intensity;
}
function applyShadowType(scene, light, type, vsmBlurSize) {
  const map = scene.renderer.shadowMap;
  if (type === "pcf1") {
    map.type = BasicShadowMap;
  } else if (type === "vsm16" || type === "vsm32") {
    map.type = VSMShadowMap;
    light.shadow.radius = Math.max(1, (vsmBlurSize - 1) / 2);
  } else {
    if (map.type === BasicShadowMap || map.type === VSMShadowMap) map.type = PCFShadowMap;
    light.shadow.radius = type === "pcf5" ? 2 : 1;
  }
}
function previewMatcap() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const diffuse = [0.13, 0.62, 0.72].map((c) => Math.pow(c, 2.2) * 1.2);
  const floor = [0.03, 0.12, 0.15].map((c) => Math.pow(c, 2.2));
  const l = new Vector325(-0.5, 0.6, 0.62).normalize();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size * 2 - 1;
      const ny = (y + 0.5) / size * 2 - 1;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const ndl = Math.max(0, nx * l.x + ny * l.y + nz * l.z);
      const o = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) {
        data[o + c] = Math.round(255 * Math.min(1, Math.pow(floor[c] + diffuse[c] * ndl, 1 / 2.2)));
      }
      data[o + 3] = 255;
    }
  }
  const tex = new DataTexture7(data, size, size);
  tex.colorSpace = SRGBColorSpace6;
  tex.needsUpdate = true;
  return tex;
}
function setRawColor(out, c) {
  if (typeof c === "string") out.setStyle(c, LinearSRGBColorSpace2);
  else out.copy(c);
  return out;
}
function clamp4(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function clamp012(v) {
  return clamp4(v, 0, 1);
}
function stripUndefined3(o) {
  const out = {};
  for (const k of Object.keys(o)) {
    if (o[k] !== void 0) out[k] = o[k];
  }
  return out;
}

export {
  Vec3,
  Quat,
  Mat4,
  setAssetFetch,
  indexAssetCache,
  cachedFetch,
  setBinFetch,
  installFetchInterceptor,
  uninstallFetchInterceptor,
  isCached,
  evictExpired,
  clearAnimRootRotation,
  Animation,
  Pose,
  computeBoneStretch,
  buildSourceBoneRemap,
  Armature,
  SplatEngine,
  EngineDisposedError,
  packSplats,
  SplatQuality,
  effectiveDepthWriteAlpha,
  effectiveMinPixelSize,
  beginFrameTimings,
  pruneSplats,
  DEFAULT_REVEAL_LOOK,
  DEFAULT_ENV_REVEAL_LOOK,
  WebGLSplatBackend,
  registerWebGPUBackend,
  SplatMesh,
  Splat,
  parseGaussianPly,
  decodeSpz,
  setShareSplatResources,
  decodeSplatFile,
  loadSplatSource,
  loadSplatAsset,
  CharacterBundleError,
  decodeCharacterBundle,
  loadCharacterBundle,
  loadCharacterBundleFromBytes,
  UPPER_BODY_BONE_NAMES,
  LOWER_BODY_BONE_NAMES,
  resolveBoneIndices,
  makeRegionMask,
  Character,
  SplatCharacter,
  VSplatLoader,
  SplatClipLoader,
  SplatPLYLoader,
  TONEMAP_LINEAR,
  TONEMAP_FILMIC,
  TONEMAP_HEJL,
  TONEMAP_ACES,
  TONEMAP_ACES2,
  TONEMAP_NEUTRAL,
  TONEMAP_NONE,
  CameraFrame,
  assignUniform,
  initialUniformValue,
  registerPostFXWebGPUBackend,
  PostFX,
  BODYGROUP_NONE,
  BODYGROUP_DEFAULT,
  BODYGROUP_DYNAMIC,
  BODYGROUP_STATIC,
  BODYGROUP_KINEMATIC,
  BODYGROUP_ENGINE_1,
  BODYGROUP_TRIGGER,
  BODYGROUP_ENGINE_2,
  BODYGROUP_ENGINE_3,
  BODYGROUP_USER_1,
  BODYGROUP_USER_2,
  BODYGROUP_USER_3,
  BODYGROUP_USER_4,
  BODYGROUP_USER_5,
  BODYGROUP_USER_6,
  BODYGROUP_USER_7,
  BODYGROUP_USER_8,
  BODYMASK_NONE,
  BODYMASK_ALL,
  BODYMASK_STATIC,
  BODYMASK_NOT_STATIC,
  BODYMASK_NOT_STATIC_KINEMATIC,
  RigidBody,
  PhysicsWorld,
  registerWebGPURendererFactory,
  Scene,
  SceneDestroyedError,
  BaseCapturingPass,
  PixelartEffect,
  OutlineEffect,
  createConeTwistJoint,
  createGeneric6DofJoint,
  createHingeJoint,
  createPointToPointJoint,
  DEFAULT_HUMANOID_RAGDOLL,
  Ragdoll,
  Environment,
  SplatSPZLoader,
  SplatSOGLoader,
  SunLight,
  SkyLight,
  PointLight,
  VfxPool,
  buildVfxSphereMesh,
  buildVfxRingMesh,
  buildVfxSpikeMesh,
  buildVfxQuadMesh,
  getVfxMesh,
  MeshLayerRenderer,
  ParticleLayerRenderer,
  JsonVfxInstance,
  JsonVfxPrefab,
  SpriteLayerRenderer,
  DEFAULT_SHADER_FRAGMENT,
  DEFAULT_SHADER_FRAGMENT_WGSL,
  validateShaderGLSL,
  registerShaderLayerWebGPU,
  ShaderLayerRenderer,
  VfxLayerRegistry,
  defaultLayerRegistry,
  VfxStage,
  prewarmJsonVfxPrefabs,
  ThirdPersonCamera,
  DEFAULT_REVEAL_PRESET,
  playReveal,
  BodyPart,
  NUM_BODY_PARTS,
  classifyBone,
  buildBoneToGroup,
  bodyPartLabel,
  ALL_BODY_PARTS,
  buildStretch,
  BODY_PART_SLUGS,
  BodyShapeVariant,
  isSocketRemoval,
  mergeSocketLoadout,
  BoneOverlay,
  MeshFlash,
  setGlbLoader,
  loadGlbFromUrl,
  defaultProxySettings,
  alphaFromLogits,
  buildVoxelGrid,
  buildProxyMesh,
  extractSurface,
  registerRelightWebGPUBackend,
  getRelightPlaceholder,
  ENVIRONMENT_PROXY_DEFAULTS,
  ENVIRONMENT_DEFAULT_LOD,
  SplatRelight,
  setPlayCanvasLightColor
};
//# sourceMappingURL=chunk-U6DR7UCZ.js.map
