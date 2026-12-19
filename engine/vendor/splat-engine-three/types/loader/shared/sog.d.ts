/**
 * SOG scenes: a `meta.json` beside its WebP images (what a streaming LOD
 * bundle is made of, one per chunk), or the same files zipped into one `.sog`.
 * Fetching and unzipping happen here; decoding the images and the splats is
 * the decode worker's (`sog-decode.ts`).
 */
import type { PackedSplats } from '../../splat/packed-splats';
import type { SogMeta } from './sog-decode';
/** `url` resolved against `base`, itself resolved against the page. */
export declare function resolveUrl(url: string, base: string): string;
/** Decode a SOG's images, given in {@link sogImageFiles} order, in the decode worker. */
export declare function decodeImages(meta: SogMeta, images: Uint8Array[]): Promise<PackedSplats>;
/** The image files a DC-only decode reads, in `SogPixels` order. */
export declare function imageFiles(meta: SogMeta): string[];
/**
 * Fetch and decode an unbundled SOG from its `meta.json`; the images are
 * fetched from beside it. Higher SH bands (`shN`) are not fetched: splats here
 * are lit by their DC colour.
 */
export declare function loadSogMeta(url: string): Promise<PackedSplats>;
/** Decode a bundled `.sog` (a zip of `meta.json` and its images) held in memory. */
export declare function decodeSogBundle(file: Uint8Array): Promise<PackedSplats>;
