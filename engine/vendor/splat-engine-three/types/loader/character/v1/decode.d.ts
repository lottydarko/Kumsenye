/**
 * `VIGGCHAR` version 1 - the quantised block payload.
 *
 * Written from the character-bundle format spec and from nothing else.
 * A JSON header with exactly two keys, `numSplats` and `blocks`, followed by
 * the blocks it lists. Each block holds one attribute for every gaussian,
 * stored component-major, and each block's entry carries everything needed to
 * decode THAT block - its dequantisation bounds, its palette. There is no
 * top-level decoding parameter and no file-wide precision mode.
 *
 * This handler is total over version 1 and knows that no other version exists.
 * It never re-checks the magic or the version: the dispatcher owns both.
 *
 * Vocabulary note: this format says BLOCKS. The legacy containers next door say
 * planes and chunks. The difference is deliberate - a block is self-describing
 * in a way a plane was not, and keeping the words apart keeps the two readers
 * from being read as one.
 */
import type { DecodeResult } from '../types';
/**
 * Decode a `VIGGCHAR` version 1 payload.
 *
 * Version 1 means CORRECTED: the ankle pitch bake and then the ground shift are
 * already in the gaussians and in the `joints` block, and the character stands
 * on `y = 0` by construction. There is no in-file signal about that and nothing
 * below looks for one - the version answered it.
 *
 * The decode is straight-line and never yields; it is declared `async` only
 * because `VersionHandler` is promise-shaped for the handlers that must be.
 */
declare function decodeV1(file: ArrayBuffer, payloadOffset: number, payloadLength: number): Promise<DecodeResult>;
export { decodeV1 };
