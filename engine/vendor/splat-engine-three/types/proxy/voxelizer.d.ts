/**
 * Splats in, a closed triangle surface out.
 *
 * A splat cloud is not lit geometry. Anything that needs a SURFACE from it -
 * relighting, cast shadows, coverage masks - needs the same thing first: the
 * boundary of the volume the splats occupy, closed, welded and cheap. This
 * module is that step and nothing else. It touches no GPU, no scene and no
 * PlayCanvas type, so it can be called from a worker, from a test, or from a
 * build script with equal safety.
 *
 * WHY VOXELS AND NOT A HULL OR A POINT-CLOUD RECONSTRUCTION. The surface only
 * has to be closed and roughly in the right place - it is never seen, only lit.
 * A voxel grid is the one reconstruction whose error is bounded by a number the
 * caller sets ({@link ProxySettings.voxelSize}) and whose output is watertight
 * by construction: the boundary of a set of cells is always a closed manifold.
 * Convex hulls lose every concavity, which is where the self-shadows are.
 *
 * CLOSED, NOT MANIFOLD. The output has no boundary edges - no holes, so no
 * light leaks - but two cells that meet only along a grid edge leave that edge
 * shared by four faces instead of two. A character at voxel 0.05 comes out
 * with a couple of those out of some seven thousand edges. Harmless for
 * lighting, and inherited from the Unity original; a collision cook or a mesh
 * simplifier that assumes a manifold is where it would bite, and a collider
 * wants its own simplified mesh anyway.
 *
 * ## The two finishes
 *
 * The Unity original this is ported from served two consumers from one mesh,
 * and they wanted different finishes:
 *
 * - **Proxy (relight)** - `smooth`, voxel 0.025, dilate 0, smooth 3, no merge.
 *   Smoothing melts the cube staircase so the coverage silhouette and the
 *   self-shadows stay stable while the mesh animates. Vertices stay on the
 *   shared grid, so the Laplacian has neighbours to average over.
 * - **Collider** - `smooth` (Surface Nets), dilate 1, a relaxation pass or
 *   two. One vertex per boundary cell, free to sit anywhere inside it, so a
 *   sloped surface comes out sloped instead of as steps. The lighter mesh.
 *
 * We are lighting-only, so {@link defaultProxySettings} is the RELIGHT finish.
 * A collider here would want a simplified mesh built a different way anyway.
 *
 * `blocky` is not a lesser `smooth`. It is the exact boundary of the occupied
 * cells, which is what you want when the CELLS are the thing being looked at -
 * tuning voxel size against the splats. The two answer different questions.
 *
 * ## Which knob actually moves the fit
 *
 * Measured on two shipped characters, over eight yaws, by asking of every
 * splat whether the view line through it hits the proxy at all - which is
 * exactly the relight pass's coverage rule, since that lookup is screen-space
 * with no depth test:
 *
 * - **`voxelSize` is the only knob that changes what the surface resolves.**
 *   At 0.05 m a person comes out as one lump: chin welded to chest, forearm
 *   welded to torso. At 0.03 the neck and the elbow gap come back, the surface
 *   moves from ~69 mm off the nearest splat to ~41 mm, and coverage is
 *   unchanged at exact. At 0.02 a sparse capture starts to leak.
 * - **`dilate` buys nothing above 1 and fuses below the voxel scale.** At 1 no
 *   splat escapes on either character, from any of the eight yaws. At 0 a
 *   thousandth of them do, by up to 14 mm. At 2 the volume grows by half and
 *   coverage is still exact - the same number, bought twice.
 * - **`smoothIterations` costs 1.4% of enclosed volume a pass and no
 *   coverage.** Eight passes still lose no splat.
 * - **`opacityThreshold` is nearly inert on a character.** Raising it from 0
 *   to 0.2 drops 42% of the splats and 0.3% of the occupied cells, because the
 *   faint ones sit on top of bright ones. It is a knob for a capture with a
 *   real floater halo, not for tuning fit.
 *
 * So a proxy that looks melted is a voxel-size problem every time, and reading
 * it as an erosion problem points at `dilate` and `smoothIterations`, which is
 * the wrong end of the mesh.
 *
 * ## Merging and smoothing are mutually exclusive
 *
 * By construction, not by convention: greedy merging destroys the uniform grid
 * the Laplacian averages over, leaving long thin quads whose interiors have no
 * vertices to move. {@link buildProxyMesh} throws on the combination rather
 * than quietly producing a surface that is neither merged well nor smoothed
 * well.
 *
 * ## The grid is a product of its own
 *
 * {@link buildVoxelGrid} stops after the occupancy and hands the grid back.
 * That is not a convenience wrapper - it is the half of this module a COLLIDER
 * wants, and the mesh is the half it must not have. The extracted surface is
 * closed but not manifold (see above), so a physics cook or a simplifier
 * chokes on it, while a grid lookup - topmost occupied cell in a column is the
 * floor, an occupied cell at knee height is a wall - needs no cook at all. So
 * the collider reads the grid, the extraction it would throw away never runs,
 * and neither consumer is paying for the other's finish. See
 * `../collider/scene-collider.ts`.
 *
 * @module
 */
/** How the occupied set is turned into triangles. */
export type ProxySurfaceStyle = 'blocky' | 'smooth';
/**
 * How a splat cloud should be turned into a surface. Every field is optional;
 * omitted fields take the relight finish from {@link defaultProxySettings}.
 */
export interface ProxySettings {
    /**
     * `blocky` = the exact cell boundary, every face a square on the grid.
     * `smooth` = Surface Nets: one vertex per boundary cell, free to sit
     * anywhere inside it, so a sloped surface comes out sloped rather than as
     * steps - truer AND lighter, and the right choice for a collider.
     *
     * Default `blocky`, the relight finish. See the module header.
     */
    surface?: ProxySurfaceStyle;
    /**
     * Edge length of one voxel, in metres. THE knob, and the only one that
     * changes what the surface can RESOLVE. Too coarse seals gaps that should
     * stay open and inflates the silhouette; too fine explodes the triangle
     * count and eventually leaks, because a one-voxel dilation stops being
     * enough to close the pinholes a sparse capture leaves.
     *
     * Default `0.025`. On a 1.9 m character that is ~76 cells of height, 25k
     * triangles and an ~11 ms build. The knee is real: 0.05 fuses the neck, the
     * chin and the gap between a forearm and the torso into one lump at ~69 mm
     * off the nearest splat, 0.03 brings those gaps back at ~40 mm, and 0.02
     * starts to leak on a sparse capture. See the module header.
     */
    voxelSize?: number;
    /**
     * Splats fainter than this do not fill a voxel. Raise it to drop the wispy
     * halo of near-transparent floaters that otherwise inflates the volume well
     * past the real surface. This is an ALPHA in `[0,1]`, not a logit - see
     * {@link ProxyMeshInput.opacities}. Default `0.04` - low, because 0.2 drops
     * the faint splats that carry a capture's thin geometry. See
     * {@link defaultProxySettings}.
     */
    opacityThreshold?: number;
    /**
     * Grow the volume outward this many voxels. One step closes the pinholes a
     * sparse surface leaves. For LIGHTING this wants to be at least 1, so edge
     * splats land inside the coverage mask rather than on its rim. Default `1`.
     *
     * It is also the knob that FUSES: a dilation of one bridges every gap
     * narrower than two voxels, so at a coarse voxel size it is what welds an
     * arm to a torso. Raising it does not buy coverage - coverage is already
     * exact at 1 on a character - it only inflates. When the proxy looks like a
     * melted lump, this is not the knob; {@link voxelSize} is.
     */
    dilate?: number;
    /**
     * Laplacian relaxation passes. On `smooth` this polishes an already-smooth
     * surface and 1-2 passes is plenty. On `blocky` it is the ONLY thing that
     * rounds the cubes and needs more passes to do it. Every pass shrinks the
     * surface slightly, which is why the volume is dilated outward first.
     * Default `3`.
     */
    smoothIterations?: number;
    /**
     * Fill every column solid from the grid floor up to its lowest occupied
     * voxel. A raw voxelization of an exterior capture is a SHELL: the ground is
     * one voxel thick. Filling underneath turns the shell into ground with
     * substance below it. Meaningless for a character or a prop, where there is
     * no "underneath" - leave it off. Default `false`.
     */
    floorFill?: boolean;
    /**
     * Greedily merge coplanar faces into the largest rectangles that tile them.
     * Cuts the triangle count of a blocky surface by an order of magnitude at no
     * fidelity cost - the merged surface is geometrically IDENTICAL, it just
     * stops spending four vertices on every one-voxel square.
     *
     * Rejected together with {@link smoothIterations}, and ignored entirely on
     * `smooth` (Surface Nets emits no coplanar squares to merge). Default
     * `false`.
     */
    mergeCoplanar?: boolean;
    /**
     * Grid ceiling, in cells. A bad voxel size on a large capture would
     * otherwise allocate a pathological grid; the build coarsens the voxel size
     * by 1.5x until it fits, because a coarser surface is still a usable surface
     * and an out-of-memory is not. Default `4_000_000`.
     */
    maxVoxels?: number;
}
/**
 * The relight finish: `smooth`, voxel 0.025, opacity 0.04, dilate 0, smooth 3,
 * no merge.
 *
 * Tuned on screen against the bundled character and capture, which is the only
 * test that sees what a reader sees. The measurements are what a future change
 * has to beat rather than rediscover, so they are kept here next to the number
 * that disagreed with them:
 *
 * - **`voxelSize` 0.025.** The measurement always said fine: at 0.05 a person
 *   comes out as one lump, chin welded to chest and forearm welded to torso,
 *   and the surface sits ~69 mm off the nearest splat; at 0.03 the neck and
 *   the elbow gap come back at ~41 mm. This briefly read 0.05 to match the
 *   Unity component's default, and that was the wrong thing to match - the
 *   Unity number was itself carried over unexamined, and agreeing with it cost
 *   the resolution the measurement had already paid for. 0.025 is a step finer
 *   again, and on the bundled character it is 7.5k voxels, 25k triangles and
 *   an ~11 ms build. Below 0.02 a sparse capture starts to leak.
 * - **`surface` `smooth`, not `blocky`.** Surface Nets puts one vertex per
 *   boundary cell free to sit anywhere inside it, so a sloped surface comes
 *   out sloped rather than as steps. `blocky` remains the right pick for
 *   LOOKING at the cells - it is the exact occupied boundary - which is what
 *   the `voxels` preview draws.
 * - **`opacityThreshold` 0.04, not 0.2.** 0.2 drops the faint splats that
 *   carry a capture's thin geometry, and the proxy loses surfaces the splats
 *   plainly have. 0.04 still filters the near-transparent halo.
 * - **`dilate` 0, not 1.** One ring closes pinholes a sparse capture leaves,
 *   and measured, 0 lets a thousandth of the splats escape coverage by up to
 *   14 mm. But a ring is a whole voxel of inflation on a surface that is
 *   already outside the splats, and the silhouette reads as a character
 *   wearing its proxy. Smoothing and the fine cell absorb what escapes.
 *
 * `floorFill` stays off here and is turned on per target: it is for a capture
 * read as a one-voxel shell, not for a character. See
 * {@link ENVIRONMENT_PROXY_DEFAULTS}.
 */
export declare const defaultProxySettings: Required<ProxySettings>;
/** Integer bone indices, in whatever width the source happened to use. */
export type BoneIndexArray = Uint8Array | Uint16Array | Uint32Array | Int32Array;
/** What to voxelize. The bone arrays are optional and drive skinning when present. */
export interface ProxyMeshInput {
    /** `[x,y,z] * numSplats`, in the space the caller wants the mesh in. */
    positions: Float32Array;
    /**
     * Per-splat ALPHA in `[0,1]`, one per splat. Omit to count every splat.
     *
     * Our `.vsplat` containers store the LOGIT, not the alpha, so a caller
     * reading `splatData.getProp('opacity')` has to push it through a sigmoid
     * first - {@link alphaFromLogits} does that. Thresholding a logit against
     * 0.2 would keep everything down to alpha 0.55, which is the opposite of
     * what the knob is for.
     */
    opacities?: Float32Array;
    /** `[b0,b1,b2,b3] * numSplats` rig bone indices. Omit for an unskinned build. */
    boneIndices?: BoneIndexArray;
    /** `[w0,w1,w2,w3] * numSplats`, matching {@link boneIndices}. */
    boneWeights?: Float32Array;
}
/** Grid dimensions or a grid-space point. Plain object: this module has no vector type. */
export interface ProxyGridVec {
    x: number;
    y: number;
    z: number;
}
/**
 * The settings that shape the OCCUPANCY, which is every setting except the
 * ones that only describe a finish. {@link buildVoxelGrid} takes these; the
 * mesh-only knobs (`surface`, `smoothIterations`, `mergeCoplanar`) would have
 * nothing to act on.
 */
export type VoxelGridSettings = Pick<ProxySettings, 'voxelSize' | 'opacityThreshold' | 'dilate' | 'floorFill' | 'maxVoxels'>;
/**
 * The settings that shape the SURFACE, which is the finish and nothing else.
 * {@link extractSurface} takes these; the occupancy already happened by then, so
 * `voxelSize`, `dilate`, `floorFill` and `opacityThreshold` have nothing left to
 * act on.
 */
export type SurfaceSettings = Pick<ProxySettings, 'surface' | 'smoothIterations' | 'mergeCoplanar'>;
/**
 * A voxelized splat cloud, before any surface is extracted from it.
 *
 * What {@link buildProxyMesh} builds first and {@link buildVoxelGrid} stops at.
 * A collider wants exactly this and nothing after it - see the module header.
 */
export interface VoxelGrid {
    /**
     * `dims.x * dims.y * dims.z` bytes, 1 where the cell is solid, after
     * dilation and the floor fill. Indexed `(z * dims.y + y) * dims.x + x`.
     * Zero length when the run produced no grid at all.
     */
    occupancy: Uint8Array;
    /** Grid dimensions, in cells. */
    dims: ProxyGridVec;
    /** World position of cell `(0,0,0)`'s low corner. */
    origin: ProxyGridVec;
    /** Cell edge actually used - larger than requested if the grid had to coarsen. */
    voxelSize: number;
    /** Cell edge asked for. Differs from {@link voxelSize} when the grid coarsened. */
    requestedVoxelSize: number;
    /**
     * The grid hit `maxVoxels` and the cell size was raised. User-visible: a
     * reader colliding with a 2.6 m grid they believe is 0.1 m has no way to
     * make sense of what they are walking into.
     */
    coarsened: boolean;
    /** Solid cells after dilation and the floor fill. */
    occupiedVoxels: number;
    /** Splats that passed the opacity threshold. */
    splatsUsed: number;
    /** Milliseconds this build took. */
    buildMs: number;
}
/** The mesh, plus what the run decided along the way. */
export interface ProxyMeshResult {
    /** `[x,y,z] * vertexCount`. Empty when nothing was occupied. */
    positions: Float32Array;
    /** `[x,y,z] * vertexCount`, area-weighted from the faces that share each vertex. */
    normals: Float32Array;
    /** Triangle list, 3 indices a triangle. */
    indices: Uint32Array;
    /**
     * The same surface as {@link indices}, 4 indices a face, before
     * triangulation. Both extraction styles are natively quad-based; this is
     * what a wireframe should walk, because the triangulation diagonals are an
     * artefact of the triangle list and not edges of the surface.
     */
    quads: Uint32Array;
    /** `[b0,b1,b2,b3] * vertexCount` as FLOATS, or `null` when the run was unskinned. */
    boneIndices: Float32Array | null;
    /** `[w0,w1,w2,w3] * vertexCount`, summing to 1 per weighted vertex, or `null`. */
    boneWeights: Float32Array | null;
    /** Voxel size actually used - larger than requested if the grid had to coarsen. */
    voxelSize: number;
    /** Grid dimensions, in voxels. */
    dims: ProxyGridVec;
    /** World position of the grid's minimum corner, i.e. of cell `(0,0,0)`'s low corner. */
    origin: ProxyGridVec;
    /** Occupied voxels after dilation and floor fill. */
    occupiedVoxels: number;
    /** Splats that passed the opacity threshold. */
    splatsUsed: number;
    /** `positions.length / 3`. */
    vertexCount: number;
    /** `indices.length / 3`. */
    triangleCount: number;
    /** Milliseconds this build took. */
    buildMs: number;
}
/**
 * Sigmoid a `.vsplat` opacity column into the alpha
 * {@link ProxyMeshInput.opacities} wants.
 *
 * Allocates. Call it once per capture, not once per rebuild - the voxel knobs
 * are what move while tuning, and the alphas are not among them.
 */
export declare function alphaFromLogits(logits: Float32Array): Float32Array;
/**
 * Voxelize a splat cloud and stop there: the occupancy grid, no surface.
 *
 * Everything {@link buildProxyMesh} does up to the extraction - the opacity
 * threshold, the padded bounds, the coarsen loop, the dilation, the floor fill
 * - and none of what comes after. On a scanned room at a collider's voxel size
 * the extraction is most of the build and all of it would be thrown away; see
 * the module header for why a collider must not have the mesh anyway.
 *
 * Pure. Bone influences on `input` are ignored - a grid has no vertices to
 * weight.
 *
 * @throws RangeError when `voxelSize <= 0`.
 */
export declare function buildVoxelGrid(input: ProxyMeshInput, settings?: VoxelGridSettings): VoxelGrid;
/**
 * Voxelize a splat cloud into a closed triangle surface.
 *
 * Pure: it reads the input arrays and returns fresh ones. The input is never
 * written to and nothing is retained.
 *
 * @param input - Splat centres, opacity, and optionally per-splat bone
 *   influences. When both bone arrays are present the result carries
 *   per-vertex weights and can be handed straight to `ArmatureSkinAdapter`.
 * @param settings - Overrides on {@link defaultProxySettings}.
 * @throws RangeError when `voxelSize <= 0`, when the bone arrays are the wrong
 *   length, or when `mergeCoplanar` is combined with `smoothIterations > 0`.
 */
export declare function buildProxyMesh(input: ProxyMeshInput, settings?: ProxySettings): ProxyMeshResult;
/**
 * Turn a {@link VoxelGrid} into a surface, with no splats and no voxelization.
 *
 * The other half of {@link buildProxyMesh}, callable on its own so a consumer
 * that already holds a grid can ask for the surface WITHOUT re-reading the
 * splats. The collider is that consumer: it keeps the grid (that is what its
 * queries read) and extracts a surface only when something wants to look at one
 * or write one out - and because both of those come from this one call over the
 * one grid, the picture and the exported file cannot be different geometry.
 *
 * Pure. The grid is not written to. Unskinned by construction: a grid carries no
 * bone accumulation, so {@link ProxyMeshResult.boneIndices} comes back null.
 *
 * @param settings - only the finish matters here; `voxelSize`, `dilate`,
 *   `floorFill` and the rest already happened and are ignored.
 * @throws RangeError when `mergeCoplanar` is combined with `smoothIterations > 0`.
 */
export declare function extractSurface(grid: VoxelGrid, settings?: SurfaceSettings): ProxyMeshResult;
