/**
 * One worker, shared by every load, for the CPU-heavy half of an `.spz` or
 * SOG decode, packing included: a million-splat unpack, Morton order and pack
 * is the better part of a second of main thread on a phone otherwise.
 *
 * The worker is built from a Blob of the decode functions' own source text, as
 * `AsyncDepthSorter` builds its sorter, so there is no second file for an
 * application's bundler to lose. Each function is emitted under the name it
 * has in this bundle, which is the name its callers use too - so whatever a
 * bundler or minifier renamed, the functions still find each other.
 */
import type { PackedSplats } from '../../splat/packed-splats';
import { decodeSpzTask } from '../environment/spz-decode';
import { decodeSogTask } from './sog-decode';
/** The decode tasks, by name, and what each takes. */
interface TaskInputs {
    spz: Parameters<typeof decodeSpzTask>[0];
    sog: Parameters<typeof decodeSogTask>[0];
}
/**
 * Decode and pack in the shared worker - or on this thread where there are
 * no workers (a test runner, a server render, a page whose CSP blocks them).
 * The buffers in `transfer` are moved, not copied: the caller must not read
 * them afterwards.
 */
export declare function runDecodeTask<K extends keyof TaskInputs>(task: K, input: TaskInputs[K], transfer: ArrayBuffer[]): Promise<PackedSplats>;
export {};
