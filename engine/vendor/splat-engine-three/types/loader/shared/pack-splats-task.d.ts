/**
 * `packSplats` for the decode worker.
 *
 * Packing a million splats is ~100 ms of main thread on a desktop (half-float
 * conversions and an `exp` per scale axis), several times that on a phone, so
 * the worker packs what it decodes. `packSplats` itself cannot go there - it
 * converts through three's `DataUtils.toHalfFloat`, and the worker has no
 * three - so this is that function again with three's conversion inlined.
 *
 * IT MUST STAY BIT-IDENTICAL TO `packSplats` (splat/packed-splats.ts): an
 * `.spz` and the same scene as `.ply` have to upload the same texels. Change
 * the two together. Like the other worker functions it reads nothing at
 * module scope.
 */
import type { PackedSplats } from '../../splat/packed-splats';
import type { SplatAttributes } from '../character/types';
export declare function packSplatsInWorker(numSplats: number, s: SplatAttributes): PackedSplats;
