import { Box3, DataTexture, Vector2, Vector4 } from 'three';
import type { Frustum } from 'three';
import type { SplatEngine } from '../engine';
import type { Mat4 } from '../math';
import type { SplatWeights } from '../types';
import type { SplatColorModifier } from './color-modifier';
import type { PackedSplats } from './packed-splats';
import type { SplatRelightBinding } from './relight-binding';
import type { RevealSkeleton } from './reveal-bake';
import type { RevealLook } from './reveal-look';
import { SplatMesh } from './splat-mesh';
import { TransformPalette } from './transform-palette';
/** What a {@link Splat} is built from: packed gaussians, plus skinning data for characters. */
export interface SplatSource {
    packed: PackedSplats;
    /** Present for skinned splats. Any `K` influences per splat; the top four are used. */
    splatWeights?: SplatWeights;
    /** Bone count of the rig the weights index into, when it differs from the armature's. */
    sourceBoneCount?: number;
}
/** @group Splats */
export interface SplatOptions {
    /**
     * Depth-sort in a worker instead of synchronously. Default: `true` for
     * unskinned splats, `false` for skinned ones (whose order must track the pose).
     */
    asyncSort?: boolean;
}
/**
 * Gaussian splat renderer.
 *
 * Owns the splat data textures, the bone index/weight textures used for
 * skeletal deformation, the transform palette written to by the linked
 * {@link Armature}, and the three.js mesh that draws it all. Skinning runs on
 * the GPU when the splat has weights; unskinned splats (environments) take the
 * same path with the identity transform.
 *
 * {@link Character.load} and {@link Environment.load} construct this
 * internally. Direct construction is only needed for custom loading pipelines.
 *
 * @group Splats
 */
export declare class Splat {
    readonly numSplats: number;
    /** The packed gaussian data backing the textures. */
    readonly packed: PackedSplats;
    /** The three.js object that draws this splat. Parent it; do not replace it. */
    readonly object3D: SplatMesh;
    readonly colorTexture: DataTexture;
    readonly transformATexture: DataTexture;
    readonly transformBTexture: DataTexture;
    /** Per-splat palette slot indices, four per splat. Rewritten when an armature binds. */
    boneIndicesData?: Float32Array;
    boneWeightsData?: Float32Array;
    boneIndicesTexture?: DataTexture;
    boneWeightsTexture?: DataTexture;
    groupIdsTexture?: DataTexture;
    variantMaskTexture?: DataTexture;
    variantMask?: Float32Array;
    groupIds?: Uint8Array;
    /** Bumped whenever the group ids or the variant mask change. */
    variantMaskVersion: number;
    transformPalette: TransformPalette;
    /** rgb tint colour, w tint amount. Shared with the material by reference. */
    readonly tint: Vector4;
    /** x contrast, y saturation. Shared with the material by reference. */
    readonly grade: Vector2;
    /**
     * x opacity, y reveal amount, z reveal inverse (0/1), w cut amount. Shared
     * with the material by reference. `(1, 1, 0, 0)` changes nothing.
     */
    readonly effects: Vector4;
    /** Reveal look: band (width, hold, max stretch), sketch (lead, density, dot scale), tint (rgb, luminance floor). */
    readonly revealBand: Vector4;
    readonly revealSketch: Vector4;
    readonly revealTint: Vector4;
    /** Per-splat feet-to-head distance for the reveal. Skinned splats only, after {@link setReveal} opts in. */
    revealDistanceTexture?: DataTexture;
    /** Per-piece cut data, `numGroups x 1` each: offset + scale, pivot, axis + angle. See {@link setCutGroups}. */
    groupOffsetsTexture?: DataTexture;
    groupPivotsTexture?: DataTexture;
    groupRotsTexture?: DataTexture;
    linkedArmature: any;
    /** Skinning influences normalised to exactly four slots per splat. */
    splatWeights?: SplatWeights;
    sourceBoneCount?: number;
    /**
     * Splat centres in local space: the rest pose until the first skinning
     * update, the skinned pose after.
     *
     * No renderer keeps these current any more: the WebGL sort skins depths
     * alone and the WebGPU one skins on the GPU. Reading this brings them up to
     * date with the latest pose first, which costs a full CPU skinning pass the
     * first time it is read in a pose and nothing after that.
     */
    get centers(): Float32Array;
    /**
     * {@link Splat.centers} as last skinned, without bringing them up to date.
     * Only current when {@link Splat.centersStale} is false. @internal
     */
    get rawCenters(): Float32Array;
    /** True while a pose has been pushed that {@link Splat.rawCenters} does not reflect yet. @internal */
    get centersStale(): boolean;
    private _centers;
    /**
     * Bumped whenever the pose the centres stand for changes, whether or not
     * they have been skinned to it yet, and when a count LOD changes which of
     * them are in use.
     */
    centersVersion: number;
    /**
     * Local-space bounds used for culling and visibility tests. Under WebGL
     * these follow the pose: a box around every bone's own splats, moved with
     * the bone, which contains the posed splats but is a little larger than
     * their exact box - {@link Splat.getWorldAabb} gives the exact one. Under
     * WebGPU they are the rest bounds padded generously enough to contain any
     * pose.
     */
    readonly localBounds: Box3;
    /** Discard splats smaller than this many pixels on screen. `0` draws everything. */
    minPixelSize: number;
    /**
     * This splat's own {@link SplatQuality.depthWriteAlpha}: the alpha above which
     * it writes depth. `null` (the default) follows the global setting; `0`
     * never writes depth, whatever the global one says.
     */
    depthWriteAlpha: number | null;
    private _activeSplatCount;
    private _importanceOrder;
    /** `_importanceOrder` inverted: each splat's place in it. @internal */
    private _importanceRank;
    private readonly _mesh;
    private _cpuInfluences;
    private _pendingBoneTransforms;
    private _flatBones;
    private _boneBoxes;
    private _boneBoxesBones;
    private _posedBounds;
    private _foldedBones;
    private _depths;
    /** Range of the depths written by the last {@link Splat.skinDepths}. @internal */
    depthsMin: number;
    /** @internal */
    depthsMax: number;
    private _variantMaskEnabled;
    private _cutEnabled;
    private _revealEnabled;
    private _revealBaked;
    private _colorModifier;
    private _relight;
    private _boneMapFirstIdx;
    private _boneMapRemap;
    private _nonRigidCov;
    private _antiAlias;
    private _destroyed;
    private readonly _worldBounds;
    private readonly _worldSphere;
    private readonly _groundHist;
    constructor(engine: SplatEngine, source: SplatSource, opts?: SplatOptions);
    /**
     * A new, independent splat over the same packed data, carrying this one's
     * render options. For unskinned splats only.
     * @internal
     */
    cloneStatic(engine: SplatEngine, asyncSort: boolean): Splat;
    /** Top-4 influences per splat, zero-padded. The shader and the CPU path both assume four. */
    private _normalizeWeights;
    /**
     * How many splats are skinned, sorted and drawn this frame: the whole set,
     * or the first `n` of {@link Splat.importanceOrder} after
     * {@link Splat.setCountLod}.
     */
    get activeSplatCount(): number;
    /** Whether a count LOD is currently reducing this splat. */
    get countLodActive(): boolean;
    /**
     * Process only the `n` most important splats this frame, or the whole set
     * with `null`.
     *
     * The dynamic counterpart of {@link SplatQuality.pruneRatio}: the prune
     * decides once, at load, that some splats are not worth carrying at all,
     * while this decides per frame how many of them are worth the work right
     * now - which is the trade a character makes as it walks away from the
     * camera. Nothing is freed, so it reverses the moment `n` goes back up.
     *
     * Which splats the first `n` are is {@link Splat.importanceOrder}'s answer:
     * the strongest splat of every 4 cm cell, then the second of every cell, and
     * so on, so the character thins evenly rather than losing a region.
     *
     * `WebGLRenderer` only, where it is worth the most: that backend skins every
     * splat centre on the CPU each frame to feed its sort, and this cuts that
     * pass, the sort and the draw together. Under `WebGPURenderer` all of that
     * already happens in compute, and the call is accepted and ignored rather
     * than silently changing which splats a GPU sort can see.
     *
     * {@link Character.setSplatCountLod} drives this from camera distance; call
     * it directly for a policy of your own.
     */
    setCountLod(n: number | null): void;
    /**
     * Build {@link Splat.importanceOrder} now, if it does not exist yet.
     *
     * One pass over the splats plus a small sort inside each 4 cm cell - single
     * digit milliseconds for a character, but milliseconds that would otherwise
     * land on the frame where the LOD first engages, which is a frame where the
     * camera is already moving. {@link Character.setSplatCountLod} calls this
     * when the LOD is configured, so the cost lands there instead.
     */
    prepareCountLod(): void;
    /**
     * Each splat's place in {@link Splat.importanceOrder}, which is how the
     * per-frame passes test membership of the active prefix. `null` until
     * {@link Splat.prepareCountLod}.
     * @internal
     */
    get importanceRank(): Uint32Array | null;
    /**
     * Splat indices ordered by importance for {@link Splat.setCountLod}. `null`
     * until {@link Splat.prepareCountLod} or a count LOD has asked for one.
     */
    get importanceOrder(): Uint32Array | null;
    /** Re-upload the bone index/weight textures after editing their data arrays. */
    markBoneTexturesDirty(): void;
    /** Keep CPU-skinned centres (sorting and ground probes) on the same bone
     * mapping as the GPU shader. Called once when an armature binds this splat. */
    syncMappedCpuInfluences(firstPaletteIdx: number): void;
    get variantMaskEnabled(): boolean;
    get nonRigidCovariance(): boolean;
    /**
     * Toggle the non-rigid covariance shader path. When on, the palette's
     * per-axis scale stretches each gaussian's covariance; the palette must then
     * actually carry that scale (see `SplatSkinning.covStretch`). Off is the
     * rigid path, where palette scale is treated as unit. Switching recompiles
     * the shader, so toggle it rarely.
     */
    setNonRigidCovariance(on: boolean): void;
    /**
     * Compensate each splat's opacity for the screen-space dilation applied to
     * keep sub-pixel splats visible. Off by default; turn on for assets trained
     * with anti-aliasing (e.g. Mip-Splatting).
     */
    get antiAlias(): boolean;
    set antiAlias(on: boolean);
    /**
     * Blend every splat's colour toward `color` by `intensity` (0..1).
     * `intensity = 0` restores the authored colour.
     */
    setTint(intensity: number, color?: {
        r: number;
        g: number;
        b: number;
    }): void;
    /** Per-splat colour grade. `(1, 1)` is a true no-op. */
    setGrade(contrast: number, saturation: number): void;
    /**
     * Like {@link setTint}, but multiplies: the splat colour times `color`, by
     * `strength` (0..1). Darkens or browns while keeping the splat's own
     * variation (cooking, scorching). `setTint` goes back to the mix.
     */
    setTintMultiply(strength: number, color?: {
        r: number;
        g: number;
        b: number;
    }): void;
    /** Multiply every splat's alpha by `opacity` (0..1); 1, the default, leaves it. */
    setOpacity(opacity: number): void;
    /** The value last given to {@link setOpacity}. */
    get opacity(): number;
    /**
     * Reveal amount in [0, 1]. At 1 (the default) the splat renders unchanged.
     * Below 1 a bright front walks from feet to head, with sparse dots just
     * ahead of it. Zero is invisible. `inverse` keeps the area ahead of the
     * front instead, for outgoing transitions.
     *
     * The first call below 1 (or with `inverse`) opts the splat in: it bakes
     * the per-splat distances through the linked {@link Armature} and rebuilds
     * the shader. Call {@link Armature.prepareReveal} after loading to pay that
     * up front. A splat that is never revealed pays nothing.
     */
    setReveal(amount: number, inverse?: boolean): void;
    /**
     * Change how the reveal looks. Unset fields keep their current value; the
     * starting look is {@link DEFAULT_REVEAL_LOOK}.
     */
    setRevealLook(look: RevealLook): void;
    /** Whether the reveal has been opted into - see {@link setReveal}. */
    get revealEnabled(): boolean;
    /** Whether {@link bakeReveal} has run for this splat. */
    get revealBaked(): boolean;
    private _enableReveal;
    /**
     * Bake the per-splat reveal distances against `skeleton`, opting the splat
     * into the reveal. Called by {@link Armature.prepareReveal}.
     *
     * @param boneRemap - Splat bone index to armature bone, `-1` when unmapped,
     * or `null` when the splat's bones are the armature's.
     */
    bakeReveal(skeleton: RevealSkeleton, boneRemap: ArrayLike<number> | null): void;
    /** Whether {@link setCutGroups} has opted this splat in. */
    get cutEnabled(): boolean;
    /**
     * Opt this splat into a "cut": its splats split into pieces that slide,
     * tumble and scale apart. `groupIds` tags each splat with a piece; each
     * piece gets a model-space `offset`, and optionally a `pivot` and a
     * `rotation` (it tumbles rigidly about its pivot) and a uniform `scale`
     * about the pivot. Starts fully cut ({@link setCut} 1); animate with
     * `setCut`. Uses the {@link setSplatGroups} group ids.
     *
     * @param groupIds - per-splat piece, length {@link numSplats}.
     * @param offsets - `numGroups x 3` model-space offsets.
     * @param numGroups - the number of pieces.
     * @param pivots - optional `numGroups x 3` pivots (default the origin).
     * @param rotations - optional `numGroups x 4`: unit axis xyz, angle (rad).
     * @param scales - optional `numGroups` uniform scales (default 1).
     */
    setCutGroups(groupIds: Uint8Array, offsets: Float32Array, numGroups: number, pivots?: Float32Array, rotations?: Float32Array, scales?: Float32Array): void;
    /**
     * Rewrite the pieces' offsets, pivots, rotations and scales without a
     * shader rebuild, e.g. to dice finer on each chop, then show them fully
     * cut. No-op before {@link setCutGroups}, or with more groups than it
     * allocated.
     */
    setCutOffsets(offsets: Float32Array, numGroups: number, pivots?: Float32Array, rotations?: Float32Array, scales?: Float32Array): void;
    /** How far apart the pieces are: 0 whole, 1 fully cut. No-op before {@link setCutGroups}. */
    setCut(amount: number): void;
    private _uploadCutData;
    /** Set {@link localBounds} to the uncut bounds grown by the cut's reach, once. @internal */
    private _padForCut;
    private _cutPad;
    private readonly _uncutBounds;
    /** The hook set by {@link setColorModifier}, or `null`. */
    get colorModifier(): SplatColorModifier | null;
    /**
     * Run a colour hook of the game's own on every splat, after the engine's
     * colour work - see {@link SplatColorModifier}. `null` removes it. Each
     * call rebuilds the shader; change the hook's uniforms to animate it.
     */
    setColorModifier(modifier: SplatColorModifier | null): void;
    /** The relight writing into this splat, or `null`. @internal */
    get relightBinding(): SplatRelightBinding | null;
    /**
     * Attach the per-splat output of a {@link SplatRelight}, or detach it with
     * `null`. Rebuilds the shader when the relight turns on or off.
     * @internal
     */
    setRelightBinding(binding: SplatRelightBinding | null): void;
    /**
     * Put the splat on exactly these three.js layers (0..31), for cameras that
     * render a subset of the scene. `[0]` is the default.
     */
    setLayers(layerIds: number[]): void;
    /**
     * Record the palette base and source->target remap the armature chose when
     * it bound this splat, so a later {@link reuploadBoneWeights} writes
     * palette slots, not raw rig indices.
     */
    rememberBoneMapping(firstIdx: number, _numBones: number, remap: Int32Array | null): void;
    /**
     * `true` once this splat's bone weights are its own to edit. Splats built
     * from shared decoded data (clones, overlays) share
     * {@link Splat.splatWeights} until {@link privatizeBoneWeights}.
     */
    get boneWeightsArePrivate(): boolean;
    private _weightsPrivate;
    /**
     * Give this splat its own copy of {@link Splat.splatWeights}, so editing
     * them (a ragdoll detaching a limb, hit-based weight pruning) and calling
     * {@link reuploadBoneWeights} leaves every other splat alone. Idempotent.
     */
    privatizeBoneWeights(): void;
    /**
     * Upload the current {@link Splat.splatWeights} to the GPU after editing
     * them, through the palette mapping the armature chose. Call
     * {@link privatizeBoneWeights} first.
     */
    reuploadBoneWeights(): void;
    /**
     * Splat centres (splat-local) in the latest pose, for picking or ground
     * probes. Skins them on the CPU on demand: the first call in a pose is a
     * full skinning pass that the frame otherwise does without, so a game that
     * calls this every frame for every character pays for it every frame.
     */
    posedCenters(): Float32Array;
    /**
     * Assign each splat to a group and enable per-group visibility. All groups
     * start visible; toggle them with {@link Splat.setVariantMask}.
     *
     * `groupIds` is indexed by splat, so it has to be built against
     * {@link Splat.numSplats} as loaded - which {@link SplatQuality.minOpacity}
     * makes smaller than the count in the file. An array authored offline
     * against the file cannot simply be shortened: see the error this throws.
     */
    setSplatGroups(groupIds: Uint8Array, numGroups: number): void;
    /** Per-group visibility, one entry per group: `>= 0.5` shows the group. */
    setVariantMask(mask: ArrayLike<number>): void;
    /** Whether the splat's world-space bounding sphere touches `frustum`. */
    isInFrustum(frustum: Frustum): boolean;
    /** World-space bounds of the splat in its current pose. */
    getWorldAabb(out?: Box3): Box3;
    /** World-space Y of the lowest corner of the current bounds. */
    getWorldMinY(): number;
    /**
     * World-space Y of the splat's ground contact: the height below which only
     * `quantile` of the splats lie. More robust than the bounds minimum, which a
     * single stray gaussian can drag down.
     */
    getGroundWorldY(quantile?: number): number;
    /**
     * Flatten rest centres and influences into one interleaved buffer for the
     * per-frame CPU skinning pass: `[x, y, z, w0, b0, w1, b1, w2, b2, w3, b3]`.
     */
    private _bakeInfluences;
    /**
     * Tell the splat its bone matrices changed. Nothing is skinned here: the
     * WebGL sort skins the depths it needs when it runs
     * ({@link Splat.skinDepths}), and the centres themselves wait until
     * something asks for them ({@link Splat.ensureCenters}). Where the renderer
     * culls from CPU-side bounds, those are moved to the new pose now.
     */
    updatePositions(boneTransforms: Mat4[]): void;
    /** Bring {@link Splat.centers} up to date with the latest bone matrices. */
    ensureCenters(): void;
    /**
     * Copy the affine 3x4 of every bone into one flat array. The skinning loops
     * then read plain typed-array slots instead of chasing a Mat4 object per
     * influence, which is worth a large constant factor over ~50k splats.
     */
    private _flattenBones;
    /**
     * Rest-pose box of the splats each of `numBones` bones moves, with the same
     * tests {@link Splat._skinCenters} applies to an influence, and a last box
     * for the splats that pass ends up leaving at rest.
     */
    private _boneBoxesFor;
    /**
     * Move {@link localBounds} to the pose without skinning a single splat.
     *
     * A skinned centre is a weighted average of where each of its bones would
     * put it, so it lies inside the box around those places; the union over
     * bones of each bone's rest box, carried by that bone, therefore contains
     * every posed centre. It is somewhat larger than their exact box, which is
     * fine for culling and is not what the sort takes its depth range from.
     */
    private _boundPose;
    /**
     * Skin only what the depth sort reads: each active splat's distance along
     * `(dx, dy, dz)`, a direction in splat-local space, in the pose last pushed
     * to {@link Splat.updatePositions}.
     *
     * The view direction is folded into every bone once, which leaves four
     * numbers per bone where a full skin needs twelve, and one output per splat
     * where it writes three and tracks six bounds. The result is the same depth
     * a full skin followed by a dot product gives, to rounding.
     *
     * Returns the depths, indexed by splat, with their range in
     * {@link Splat.depthsMin} / {@link Splat.depthsMax}; under a count LOD only
     * the active splats' entries are written. `null` when there is no pending
     * pose to skin, in which case {@link Splat.rawCenters} is current.
     * @internal
     */
    skinDepths(dx: number, dy: number, dz: number): Float32Array | null;
    /**
     * Skin the splat centres on the CPU with the same matrices the GPU uses.
     * This is the dominant per-character CPU cost, which is why it only runs
     * when something needs the result.
     */
    private _skinCenters;
    /** Force a re-sort on the next render. */
    requestSort(): void;
    /** True while an asynchronous sort is outstanding, i.e. the drawn order is stale or absent. */
    get sortPending(): boolean;
    /** Show or hide the splat without disturbing its bindings. */
    setRenderingEnabled(enabled: boolean): void;
    get renderingEnabled(): boolean;
    get destroyed(): boolean;
    /** Remove from the scene graph and release every GPU resource. */
    destroy(): void;
    /** @internal */
    static _liveInstances: Set<Splat>;
}
