/**
 * Shared helpers used by layer renderers - curve evaluation, Euler and
 * blending conventions. Both the engine's own renderers and consumer
 * renderers (via the public `VfxLayerRenderer` surface) can use these.
 */
import { Color, Quaternion, Vector3 } from 'three';
import type { Material } from 'three';
import type { CurvePoint, ColorCurvePoint } from '../data-types';
export declare function lerpCurve(keys: CurvePoint[] | undefined, t: number): number;
/** Writes the curve's RGB at `t` into `out`; leaves it untouched for an empty curve. */
export declare function lerpColorCurve(keys: ColorCurvePoint[] | undefined, t: number, out: {
    r: number;
    g: number;
    b: number;
}): void;
/**
 * Euler angles in degrees, in the PlayCanvas build's convention (the one its
 * effect data was authored against): three.js order 'ZYX' reproduces it.
 */
export declare function quatFromEulerDeg(xDeg: number, yDeg: number, zDeg: number, out: Quaternion): Quaternion;
/** Rotation whose +Z axis points along `dir`, its up as close to world +Y as it can be. */
export declare function quatFromForward(dir: Vector3, out?: Quaternion): Quaternion;
/**
 * Emissive colour as the PlayCanvas build's StandardMaterial treats it:
 * authored in sRGB and scaled by the intensity, so `[1, 0.5, 0] x 2` draws
 * as the clamped sRGB value `[1, 1, 0]`.
 */
export declare function setEmissive(out: Color, rgb: readonly number[], intensity: number): Color;
/**
 * The PlayCanvas build's blend modes. Its additive is `ONE, ONE`: alpha
 * (and so `opacity`) does not dim an additive layer, only its colour does.
 * That is how the effect data was tuned, so it is kept.
 */
export declare function applyBlend(material: Material, additive: boolean): void;
/**
 * Face culling as the layer data states it. Double-sided transparent
 * materials draw in one pass, as PlayCanvas does, rather than three.js's
 * back-then-front two.
 */
export declare function applyCull(material: Material, cullBack: boolean): void;
