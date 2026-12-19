/**
 * PlayCanvas's quantised `.compressed.ply` - the layout SuperSplat and
 * splat-transform write, and the PlayCanvas build reads natively:
 *
 * - `element chunk` - one per 256 splats, float ranges: `min_x/y/z`,
 *   `max_x/y/z`, `min_scale_x/y/z`, `max_scale_x/y/z`, and optionally
 *   `min_r/g/b`, `max_r/g/b`.
 * - `element vertex` - four `uint`s per splat: `packed_position` (11/10/11
 *   unorm, within the chunk's range), `packed_rotation` (2-bit largest
 *   component + three 10-bit smallest components), `packed_scale` (11/10/11
 *   unorm log-scale, within the chunk's range), `packed_color` (8888 unorm:
 *   colour, within the chunk's colour range when it has one, and opacity).
 * - `element sh` (optional) - `uchar f_rest_*`; skipped, as for the float
 *   PLY: splats here are lit flat, by their DC colour.
 *
 * Decoded into the same {@link SplatAttributes} the float PLY gives, with the
 * arithmetic of PlayCanvas's `GSplatCompressedData.decompress`, so both builds
 * draw the same splats from the same file.
 */
import type { SplatAttributes } from '../character/types';
/**
 * Whether a PLY header (the text before `end_header`) declares the
 * compressed layout: a `chunk` element and a `vertex` element of packed
 * `uint`s. Told by the header, not the file name, so a compressed file
 * renamed to plain `.ply` still reads.
 */
export declare function isCompressedPlyHeader(header: string): boolean;
/**
 * Decode a `.compressed.ply` into float splat attributes.
 *
 * @param file - The whole file.
 * @param headerText - The header up to (not including) `end_header`.
 * @param dataStart - Byte offset of the first element's data.
 * @throws If the file is not binary little-endian, lacks a property the layout needs, or is truncated.
 * @internal Reached through {@link parseGaussianPly}, which recognises the layout.
 */
export declare function parseCompressedPly(file: ArrayBuffer, headerText: string, dataStart: number): {
    numSplats: number;
    splats: SplatAttributes;
};
