/**
 * Load-time splat removal: the two passes that make a character cheaper by
 * containing fewer splats, rather than by drawing each one faster.
 *
 * Both run on the decoded attribute columns, before {@link packSplats} turns
 * them into texels, so a removed splat costs nothing anywhere afterwards -
 * no texel, no CPU skinning slot, no sort slot, no quad. That is what
 * separates these from {@link SplatQuality.quadAlphaCutoff}, which shrinks
 * quads and saves rasterisation alone.
 *
 * Ported from the Unity build's `SplatCharacterBinData.CullByOpacity` and
 * `PruneByImportance`, including the two decisions in them that are easy to
 * get wrong: ranking inside spatial cells rather than globally, and selecting
 * rather than sorting within a cell.
 */
import type { SplatAttributes } from '../loader/character/types';
import type { SplatWeights } from '../types';
/** What {@link pruneSplats} did, for a caller that wants to log or report it. */
export interface PruneReport {
    /** Splats the decode handed in. */
    numSplatsIn: number;
    /** Splats left after both passes. This is what every consumer should read. */
    numSplatsOut: number;
    /** Removed by the opacity floor. */
    droppedByOpacity: number;
    /** Removed by the per-voxel importance quota, on top of the opacity floor. */
    droppedByImportance: number;
    /**
     * The skinning influences, re-viewed onto the compacted prefix when anything
     * was removed, or the caller's own object when nothing was. `undefined` for
     * a splat with no skinning.
     *
     * Handed back rather than mutated in place because the arrays' *length* is
     * what says how many influences each splat has: `Splat` divides it by the
     * splat count to recover `K`, and leaving a pruned set at its original
     * length would make that division report a `K` several times too large.
     */
    weights?: SplatWeights;
}
export interface PruneOptions {
    /** Defaults to {@link SplatQuality.minOpacity}. */
    minOpacity?: number;
    /** Defaults to {@link SplatQuality.pruneRatio}. */
    pruneRatio?: number;
    /** Defaults to {@link SplatQuality.pruneVoxelSize}. */
    voxelSize?: number;
}
/**
 * Remove splats the current quality settings say are not worth carrying,
 * compacting every column in place.
 *
 * `attributes` and `weights` are mutated: their arrays keep their allocated
 * length and the returned count is what every consumer should read, which is
 * exactly how {@link packSplats} already uses `numSplats`. Order is preserved,
 * so whatever spatial coherence the file had survives.
 *
 * Returns the input count unchanged, having touched nothing, when both knobs
 * are off - the default - so this sits on the load path for free.
 */
export declare function pruneSplats(numSplats: number, attributes: SplatAttributes, weights?: SplatWeights, opts?: PruneOptions): PruneReport;
