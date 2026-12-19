/**
 * The CPU side of a splat "cut" (`Splat.setCutGroups`): packing the per-piece
 * data into the three `numGroups x 1` RGBA32F textures the work-buffer shader
 * reads, and a reference of the shader's per-splat transform for tests.
 */
export interface PackedCutGroups {
    /** xyz = model-space offset, w = the piece's uniform scale (default 1). */
    offsets: Float32Array;
    /** xyz = pivot (default the origin), w unused. */
    pivots: Float32Array;
    /** xyz = unit rotation axis (default +Y), w = angle in radians (default 0). */
    rotations: Float32Array;
}
/**
 * Pack per-piece data for the shader. `offsets` and `pivots` are
 * `numGroups x 3`, `rotations` `numGroups x 4` (axis xyz, angle), `scales`
 * `numGroups`. The scale defaults to 1, never 0, since the shader multiplies
 * by it; the axis defaults to +Y so a stray angle stays well defined.
 */
export declare function packCutGroups(offsets: ArrayLike<number>, numGroups: number, pivots?: ArrayLike<number>, rotations?: ArrayLike<number>, scales?: ArrayLike<number>): PackedCutGroups;
/**
 * Where the shader's `applyGroupCut` moves a model-space point of piece `g`
 * at cut `amount`: rotate about the pivot (Rodrigues) by `angle * amount`,
 * scale about the pivot by `mix(1, scale, amount)`, then slide by
 * `offset * amount`. Mirrors the GLSL and WGSL; used by tests.
 */
export declare function applyGroupCutCpu(point: readonly [number, number, number], packed: PackedCutGroups, g: number, amount: number): [number, number, number];
