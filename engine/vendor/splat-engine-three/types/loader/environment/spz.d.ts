/**
 * `.spz` captures, decoded and packed for a {@link Splat}.
 *
 * Reads every version the PlayCanvas build reads: 1 to 3, which wrap the
 * whole file in gzip, and 4, which has a plaintext header, a table of contents
 * and one zstd stream per attribute.
 *
 * The decompression is split by what the platform offers. Gzip is
 * `DecompressionStream`, which a worker has, so a gzipped file goes to the
 * decode worker whole. Zstd is not in any browser's script API - Chrome takes
 * it as a Content-Encoding, which is a different thing - so version 4 streams
 * are inflated here with `zstddec` (the reference decoder as WASM, carried
 * inside this bundle), and only the unpack and the packing go to the worker.
 */
import type { PackedSplats } from '../../splat/packed-splats';
/**
 * Decode an `.spz` file into packed splats, in Morton order.
 *
 * The framing is read off the bytes, never off a name: a file that starts
 * with the "NGSP" magic is version 4, one that starts with gzip's is 1-3.
 * Anything else is refused here, in those words - handed to a decompressor it
 * would fail as "incorrect header check", which names neither the file nor
 * the format.
 *
 * @throws If the bytes are not an SPZ this reader understands.
 * @group Loaders
 */
export declare function decodeSpz(file: Uint8Array): Promise<PackedSplats>;
