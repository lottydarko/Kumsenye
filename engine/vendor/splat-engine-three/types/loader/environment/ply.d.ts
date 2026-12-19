import type { SplatAttributes } from '../character/types';
/**
 * Parse an uncompressed 3D Gaussian Splatting `.ply` (the layout written by
 * the reference trainer and most tools since): one binary little-endian
 * `vertex` element carrying position, log-scale, a `wxyz` rotation, the
 * spherical-harmonic DC colour and a logit opacity.
 *
 * Higher-order SH (`f_rest_*`) and normals are skipped: splats here are lit
 * flat, by their DC colour.
 *
 * PlayCanvas's quantised `.compressed.ply` (SuperSplat / splat-transform) is
 * read too, recognised from its header, and decoded to the same attributes.
 *
 * @throws If the file is not a binary little-endian PLY, or lacks a required property.
 */
export declare function parseGaussianPly(file: ArrayBuffer): {
    numSplats: number;
    splats: SplatAttributes;
};
