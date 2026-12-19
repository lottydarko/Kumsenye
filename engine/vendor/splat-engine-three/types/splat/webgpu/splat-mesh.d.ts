import { InstancedBufferGeometry, NodeMaterial } from 'three/webgpu';
import type { Camera, Mesh } from 'three/webgpu';
import type { SplatRenderImpl } from '../backend';
import type { Splat } from '../splat';
import type { WebGPULighting } from './lighting';
/** Groups a variant mask can address. The mask travels as a uniform array of this size. */
export declare const MAX_VARIANT_GROUPS = 64;
/**
 * How one {@link Splat} is drawn under `WebGPURenderer`.
 *
 * Everything per-splat happens in compute, once per splat per frame:
 *
 *   1. project  - skin, lift to world space, project the covariance to a
 *                 screen-space ellipse, shade; write the result to a work
 *                 buffer along with a 16-bit depth key.
 *   2. sort     - a stable radix sort of the keys ({@link GpuRadixSort}),
 *                 giving splat indices in back-to-front order.
 *
 * Buffers are interleaved so no stage binds more than seven storage buffers:
 * WebGPU only guarantees eight per stage, and some browsers stop there.
 *
 * The vertex stage then only expands each work-buffer entry into a quad. No
 * per-splat work happens on the CPU, which is what lets this backend carry
 * many animated characters: the WebGL backend re-skins every centre on the
 * main thread each frame just to feed its sort.
 *
 * @internal
 */
export declare class WebGPUSplatImpl implements SplatRenderImpl {
    readonly geometry: InstancedBufferGeometry;
    readonly material: NodeMaterial;
    readonly depthMaterial: NodeMaterial;
    /** Skinning for the sort happens in compute; the CPU never touches a splat. */
    readonly needsCpuCenters = false;
    private readonly _host;
    private readonly _splat;
    private readonly _lighting;
    private _paletteArray;
    private _paletteAttribute;
    private _paletteVersion;
    private _boneAttribute;
    private _groupAttribute;
    private readonly _variantMask;
    /** [sort reset, project] - everything that depends on the camera or the pose. */
    private _projectNodes;
    /** The sort proper - needed only when the depth ORDER may have changed. */
    private _sortNodes;
    /** Storage buffers the current build allocated. */
    private _buffers;
    /** Nodes and buffers of builds since replaced, freed on the next frame. */
    private _retired;
    /** The renderer that drew this splat, which owns its GPU buffers. */
    private _renderer;
    private readonly _lastInputs;
    private readonly _inputs;
    private readonly _lastSortDirection;
    private _buildId;
    private _sortedBuildId;
    private _allNodes;
    /** Relight texture nodes, re-pointed when the binding's textures change. */
    private _relightTex;
    private _relightShadowTex;
    /** Cut texture nodes [offsets, pivots, rotations], re-pointed when a re-cut reallocates them. */
    private _cutTex;
    /** True when the colour can change with no input this backend can see (a game hook). */
    private _alwaysProject;
    /** Copies the game hook's uniform values into their nodes. */
    private _syncHook;
    private readonly _u;
    constructor(host: Mesh, splat: Splat, lighting: WebGPULighting);
    /** The sort runs in the same frame as the draw; the order is never stale. */
    get sortPending(): boolean;
    /** Force the next frame to re-project and re-sort even if nothing appears to have changed. */
    requestSort(): void;
    syncDefines(): void;
    syncBounds(): void;
    syncBoneData(): void;
    /** The relight textures are re-pointed every frame; a new binding only needs a rebuild when one turns on or off. */
    syncRelight(): void;
    syncVariantGroups(): void;
    /**
     * (Re)create the storage buffers, compute nodes and material nodes. Runs at
     * construction, and again when a feature toggle changes the shader or the
     * palette outgrows its buffer.
     */
    private _build;
    beforeRender(renderer: any, camera: Camera): void;
    /** Refresh this splat's uniforms and run whatever compute this frame needs. */
    private _prepare;
    dispose(): void;
    /**
     * Dispose replaced compute nodes and free their storage buffers. three.js
     * frees a compute node's pipeline and bindings on dispose, but not the
     * buffers they read; those it only frees with a geometry they belong to.
     */
    private _freeRetired;
}
