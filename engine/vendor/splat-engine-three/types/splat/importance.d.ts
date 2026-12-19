/**
 * Ranking splats by how much they contribute, and the spatial bucketing both
 * users of that ranking share.
 *
 * Two features are built on it. {@link pruneSplats} throws the weakest splats
 * away at load; the count LOD ({@link Splat.setCountLod}) keeps them all and
 * processes a prefix of the ranking that shrinks with distance. The ranking
 * has to be the same one in both cases, which is why it lives here rather than
 * in either of them.
 */
import type { PackedSplats } from './packed-splats';
/**
 * Group indices by spatial cell without a comparison sort: hash the cells to
 * dense ids, count, prefix-sum, scatter.
 *
 * O(n) with one map probe per splat, against the O(n log n) a sort over a
 * composite key would cost - which measured 11-16 ms of a ~40 ms character
 * load in the Unity build this is ported from.
 */
export declare function bucketByCell(cellKey: Float64Array, n: number): {
    order: Uint32Array;
    start: Uint32Array;
    cells: number;
};
/**
 * One splat's cell key on a `1 / voxelSize` grid whose origin is `min`.
 *
 * The one definition of the grid. Both users of it have to agree - a splat
 * pruned by one rule and ranked by another would be thinned twice in the same
 * place - and they walk different layouts, so what they share is this rather
 * than a loop.
 */
export declare function cellKeyOf(x: number, y: number, z: number, minX: number, minY: number, minZ: number, invVoxel: number): number;
/**
 * Cell keys for `centers`, with the grid origin at the actual minimum of the
 * positions rather than at any declared bounds, which can carry a margin the
 * grid should not inherit.
 */
export declare function cellKeysFor(centers: Float32Array, count: number, voxelSize: number): Float64Array;
/**
 * Splat indices ordered so that any prefix of the result is a good-looking
 * subset of the whole: the most important splat of every cell first, then the
 * second of every cell, and so on.
 *
 * Importance within a cell is opacity times the two largest gaussian axes -
 * the area the splat actually paints, which the Unity build measured as
 * ranking 0.80 with the ink each splat deposits, at no cost to compute.
 *
 * The round-robin across cells is what makes this usable as a prefix, and it
 * is the same decision the load-time prune makes for the same reason: ranked
 * globally, a prefix would be every strong splat on the jacket and none of the
 * many individually-faint ones that make up a face, so the face would be the
 * first thing to go. Taken a rank at a time across cells, every region thins
 * by the same proportion at every prefix length, so a character at 30% looks
 * like a sparser version of itself rather than a damaged one.
 *
 * Costs one pass over the splats plus a small sort inside each cell, and is
 * built once, the first time a count LOD asks for it.
 */
export declare function buildImportanceOrder(packed: PackedSplats, voxelSize: number): Uint32Array;
