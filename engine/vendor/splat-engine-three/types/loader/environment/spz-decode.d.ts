/**
 * The CPU half of an `.spz` decode: header, framing and the per-attribute
 * unpack into the 3DGS PLY conventions every other format here decodes to.
 *
 * Ported from the PlayCanvas build's `spz-format.ts` / `spz-decode.ts`, minus
 * the decompression (injected by `spz.ts`, which has the platform in it).
 *
 * ── Why every function here stands alone ────────────────────────────────
 *
 * These functions are also the source text of the decode worker
 * (`decode-worker.ts` stringifies them), so they may call each other but
 * must not read anything else at module scope: no imports, no module-level
 * constants. Tables live inside the function that uses them. The one import,
 * `inflateCapped`, is a stand-alone function the worker carries too.
 */
import type { SplatAttributes } from '../character/types';
/** The fields of an SPZ header this reader acts on. */
export interface SpzHeader {
    version: number;
    numPoints: number;
    shDegree: number;
    fractionalBits: number;
    /** Trained with anti-aliasing. Read, not applied: the PlayCanvas build ignores it too. */
    antialiased: boolean;
    /** Version 4: how many zstd streams the table of contents lists. */
    numStreams: number;
    /** Version 4: where the table of contents starts. */
    tocByteOffset: number;
}
/**
 * The header of an UNCOMPRESSED file (version 4, or a gunzipped 1-3), or
 * `null` when these bytes do not start with the "NGSP" magic - which is how a
 * caller tells the two framings apart without parsing anything twice.
 */
export declare function readSpzHeader(file: Uint8Array): SpzHeader | null;
/**
 * Refuse a header no file of ours could have written. A point count past
 * spz-js's own ceiling is a corrupt header rather than a scene, and allocating
 * from it is how that becomes a crash instead of an error.
 */
export declare function checkSpzHeader(head: SpzHeader): void;
/**
 * Byte length of each attribute stream, in the writer's order: positions,
 * alphas, colours, scales, rotations, SH. That order is the writer's and not
 * the format document's, and it matters: colours and scales are both 3 bytes
 * a point, so a reader that guessed from sizes would silently swap a scene's
 * colour for its size. Version 4 skips empty streams, so SH is 0 here when
 * absent and its table of contents lists one stream fewer.
 */
export declare function spzStreamSizes(head: SpzHeader): number[];
/** Versions 1-3: one gzip stream holding the header, then each attribute in order. */
export declare function splitLegacySpz(raw: Uint8Array, head: SpzHeader): Uint8Array[];
/**
 * Unpack the attribute streams into the 3DGS PLY conventions
 * {@link SplatAttributes} carries, with the PlayCanvas build's arithmetic:
 *
 * - colour: the DC spherical-harmonic term, `(byte / 255 - 0.5) / 0.15`;
 * - opacity: the raw logit `log(a / (1 - a))`, infinite at the ends as there;
 * - scale: the natural log, `byte / 16 - 10`;
 * - rotation: stored `xyzw`, returned with `rot_0 = w`.
 *
 * Higher SH bands are not read: splats here are lit flat, by their DC colour.
 */
export declare function unpackSpz(streams: Uint8Array[], head: SpzHeader): SplatAttributes;
/**
 * The splat order PlayCanvas's `GSplatData.calcMortonOrder` produces (10 bits
 * per axis over the cloud's bounds), by a stable two-pass radix sort. The
 * PlayCanvas build stores every `.spz` in this order: neighbours in space are
 * neighbours in memory, which is what the depth sort and every later pass
 * over the cloud read in.
 */
export declare function mortonOrder(x: Float32Array, y: Float32Array, z: Float32Array): Uint32Array;
/** Every attribute of `splats`, permuted by `order`. */
export declare function reorderSplats(splats: SplatAttributes, order: Uint32Array): SplatAttributes;
/**
 * The worker's whole `.spz` job, given the file already split into streams
 * (version 4, inflated by the caller) or still gzipped (versions 1-3, inflated
 * here - `DecompressionStream` exists in a worker; zstd does not).
 */
export declare function decodeSpzTask(input: {
    gzip: Uint8Array;
} | {
    head: SpzHeader;
    streams: Uint8Array[];
}): Promise<{
    numSplats: number;
    splats: SplatAttributes;
}>;
