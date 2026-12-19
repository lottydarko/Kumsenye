import type { SplatAttributes } from '../loader/character/types';
/**
 * Splat attributes packed into the three texel streams the shaders read.
 *
 * Renderer-agnostic on purpose: these are plain typed arrays laid out as
 * `width x height` RGBA texels, so the WebGL and WebGPU backends wrap the same
 * bytes in their own texture objects.
 *
 * The layout is 32 bytes per splat:
 *
 * - `color`      RGBA16F - `rgb` display-referred colour, `a` opacity (post-sigmoid).
 * - `transformA` RGBA32UI - `xyz` the centre as raw float32 bits, `w` two packed
 *                half floats: rotation `x` (low 16) and `y` (high 16).
 * - `transformB` RGBA16F - `xyz` linear scale, `w` rotation `z`.
 *
 * Rotation `w` is not stored: quaternions are normalised and flipped to
 * `w >= 0` here, so the shader recovers it as `sqrt(1 - |xyz|^2)`.
 */
export interface PackedSplats {
    numSplats: number;
    width: number;
    height: number;
    color: Uint16Array;
    transformA: Uint32Array;
    transformB: Uint16Array;
    /** Rest-pose centres, flat `[x,y,z] * numSplats`. The depth sort reads these. */
    centers: Float32Array;
    boundsMin: [number, number, number];
    boundsMax: [number, number, number];
}
/** Texture dimensions for `count` texels: near-square, wide enough to hold every row. */
export declare function textureSizeFor(count: number): {
    width: number;
    height: number;
};
export declare function packSplats(numSplats: number, s: SplatAttributes): PackedSplats;
