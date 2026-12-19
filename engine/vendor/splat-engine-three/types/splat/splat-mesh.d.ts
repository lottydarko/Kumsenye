import { Mesh } from 'three';
import type { Camera } from 'three';
import type { SplatEngine } from '../engine';
import type { SplatBackend } from './backend';
import type { Splat } from './splat';
/**
 * Make the WebGPU backend available to every {@link SplatMesh}. Called by the
 * `@viggle/splat-engine-three/webgpu` entry point when it is imported; the
 * default entry point leaves it out so WebGL applications never load
 * `three/webgpu`.
 *
 * @internal
 */
export declare function registerWebGPUBackend(backend: SplatBackend): void;
/**
 * The object that draws one {@link Splat}: an ordinary `THREE.Mesh` in your
 * scene graph, so `visible`, `renderOrder`, `layers` and parent transforms all
 * work as they do for any mesh.
 *
 * It works with both `THREE.WebGLRenderer` and `WebGPURenderer`. Which one is
 * not known until something renders it, so the renderer-specific geometry and
 * material are attached the first time it is drawn; the mesh shows from the
 * following frame.
 *
 * @group Splats
 */
export declare class SplatMesh extends Mesh {
    /** Type flag, in the three.js manner. */
    readonly isSplatMesh = true;
    /** The splat this mesh draws: its data, tint, grade and render options. */
    readonly splat: Splat;
    private readonly _engine;
    private readonly _asyncSort;
    private _impl;
    /** Set by the first of this frame's two draws, which prepared it, for the second. */
    private _prepared;
    /**
     * @param asyncSort - See {@link SplatBackend.createImpl}.
     * @internal Construct a {@link Splat} instead; it creates its own mesh.
     */
    constructor(splat: Splat, engine: SplatEngine, asyncSort: boolean);
    private _attach;
    /** See {@link SplatRenderImpl.needsCpuCenters}. False until a renderer has drawn this mesh. */
    get needsCpuCenters(): boolean;
    /** True while the drawn order is stale or absent, including before the first draw. */
    get sortPending(): boolean;
    requestSort(): void;
    syncDefines(): void;
    syncBounds(): void;
    syncBoneData(): void;
    syncVariantGroups(): void;
    syncRelight(): void;
    onBeforeRender(renderer: unknown, _scene: unknown, camera: Camera, _geometry?: unknown, material?: unknown): void;
    /**
     * Draw the depth group from the next frame on when this splat writes
     * depth, and only the colour group when it does not. The render list for
     * this frame is already made.
     *
     * Both groups are transparent, so they draw in the transparent list one
     * after the other: three.js sorts by render order, then depth, then object,
     * and keeps a group's order within that. The depth this object writes is
     * there for the splat objects drawn after it, never for its own colour.
     */
    private _syncDepthWrite;
    /**
     * A second mesh drawing the same splat data, at the same transform. The
     * decoded data is shared; the GPU copy of it is not.
     *
     * Only for static splats. A mesh that belongs to a character is driven by
     * that character's rig and cannot stand alone - clone the `SplatCharacter`.
     */
    clone(): this;
    /**
     * Splats are not pickable. The inherited implementation would test the ray
     * against this mesh's own geometry, which is a single proxy quad at the
     * local origin - every instance is positioned in the shader - and report
     * hits that have nothing to do with where the splats are drawn.
     */
    raycast(): void;
    /**
     * Release every GPU resource behind this mesh - the splat's data textures as
     * well as the renderer-specific buffers - and remove it from its parent.
     */
    dispose(): void;
}
