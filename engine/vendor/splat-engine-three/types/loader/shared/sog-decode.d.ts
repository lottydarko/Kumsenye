/**
 * The CPU half of a SOG decode (PlayCanvas's "Spatially Ordered Gaussians":
 * a `meta.json` and lossless WebP images, unbundled or zipped as `.sog`):
 * image bytes to pixels to the 3DGS PLY conventions of {@link SplatAttributes}.
 * The arithmetic is PlayCanvas's `GSplatSogData.decompress`, as the PlayCanvas
 * build's `sog-decode.ts` reproduces it.
 *
 * Like `spz-decode.ts`, these functions are also the decode worker's source
 * text (`decode-worker.ts`), so they read nothing at module scope.
 */
import type { SplatAttributes } from '../character/types';
/** A SOG `meta.json`: version 2 (codebooks), or the version 1 layout PlayCanvas still reads. */
export interface SogMeta {
    version?: number;
    /** Version 2. Version 1 has `means.shape[0]` instead. */
    count?: number;
    means: {
        mins: number[];
        maxs: number[];
        files: string[];
        shape?: number[];
    };
    scales: {
        codebook?: (number | null)[];
        mins?: number[];
        maxs?: number[];
        files: string[];
    };
    quats: {
        files: string[];
    };
    sh0: {
        codebook?: (number | null)[];
        mins?: number[];
        maxs?: number[];
        files: string[];
    };
}
/** RGBA8 pixels of the five images a DC-only decode reads, in file order (row-major from the top). */
export interface SogPixels {
    means_l: Uint8Array;
    means_u: Uint8Array;
    quats: Uint8Array;
    scales: Uint8Array;
    sh0: Uint8Array;
}
/** Splat count of a SOG, from either version of its meta. */
export declare function sogCount(meta: SogMeta): number;
/**
 * Decode images to their exact RGBA8 bytes.
 *
 * Not through a 2D canvas: `getImageData` hands back pixels that went through
 * premultiplied storage, and SOG keeps data in alpha (opacity in `sh0.a`, the
 * rotation's mode byte in `quats.a`), so every pixel with alpha below 255
 * would come back with its colour quantised against it. An unpremultiplied
 * `ImageBitmap` uploaded to a WebGL2 texture and read back is exact - and is
 * what PlayCanvas itself does with these images.
 */
export declare function readImagePixels(files: Uint8Array[]): Promise<Uint8Array[]>;
/**
 * SOG pixels to splat attributes, with PlayCanvas's arithmetic:
 *
 * - centre: 16 bits per axis over `means.mins..maxs`, stored log-encoded
 *   (`sign(t) * (exp|t| - 1)`);
 * - rotation: three components over `±sqrt(1/2)` and a mode byte (252-255)
 *   naming which one was dropped. A mode outside that range keeps the
 *   previous splat's rotation, as PlayCanvas's iterator does;
 * - scale and colour: a byte each per channel into a codebook (version 2) or
 *   onto `mins..maxs` (version 1), colour as the SH DC term;
 * - opacity: `sh0.a` is the alpha (version 2) or a logit byte (version 1),
 *   returned as a logit clamped to ±40.
 */
export declare function decodeSogPixels(meta: SogMeta, px: SogPixels): SplatAttributes;
/** The worker's whole SOG job: the five images' bytes, in {@link SogPixels} order, to splat attributes. */
export declare function decodeSogTask(input: {
    meta: SogMeta;
    images: Uint8Array[];
}): Promise<{
    numSplats: number;
    splats: SplatAttributes;
}>;
