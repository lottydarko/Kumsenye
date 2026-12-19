import type { BufferGeometry, Camera, Material, Mesh } from 'three';
import type { SplatEngine } from '../engine';
import type { Splat } from './splat';
/**
 * The renderer-specific half of a {@link SplatMesh}: the geometry and material
 * one kind of three.js renderer needs, plus the per-frame work to keep them
 * current.
 *
 * Everything a splat is - its packed data, weights, palette, tint - lives on
 * the `Splat`. An implementation only turns that into something one renderer
 * can draw, and owns whatever that takes (sort state, GPU buffers).
 *
 * @internal
 */
export interface SplatRenderImpl {
    readonly geometry: BufferGeometry;
    readonly material: Material;
    /**
     * The depth-only material of {@link SplatQuality.depthWriteAlpha}: drawn as
     * a second group of the same geometry, in the transparent list straight
     * after {@link material}. Its uniforms are kept current by {@link beforeRender}.
     */
    readonly depthMaterial: Material;
    /**
     * Whether the splat's centres must be re-skinned on the CPU every frame.
     * True when the depth sort runs on the CPU; false when the GPU skins for its
     * own sort, in which case that pass - the dominant per-character CPU cost -
     * is skipped entirely.
     */
    readonly needsCpuCenters: boolean;
    /** True while the drawn order is stale or absent because a sort is outstanding. */
    readonly sortPending: boolean;
    /** Force a re-sort on the next render even if nothing appears to have changed. */
    requestSort(): void;
    /** Rebuild the shader variant after a feature toggle on the splat. */
    syncDefines(): void;
    /** Refresh culling bounds from the splat's current local bounds. */
    syncBounds(): void;
    /** Re-upload bone indices/weights after the splat's arrays were edited. */
    syncBoneData(): void;
    /** Re-upload per-splat group ids after {@link Splat.setSplatGroups}. */
    syncVariantGroups(): void;
    /** Rebind the relight inputs after {@link Splat.setRelightBinding} swapped one binding for another. */
    syncRelight(): void;
    /**
     * Called from the host mesh's `onBeforeRender`: once per frame, before
     * whichever of the two draws comes first.
     */
    beforeRender(renderer: unknown, camera: Camera): void;
    /** Release GPU resources. The splat's own textures are not this object's to free. */
    dispose(): void;
}
/**
 * Creates {@link SplatRenderImpl}s for one kind of three.js renderer.
 *
 * You rarely need to name one: a {@link SplatMesh} picks the backend that
 * matches whichever renderer first draws it.
 *
 * @group Engine
 */
export interface SplatBackend {
    /**
     * @param host - The mesh in the scene graph the implementation draws through.
     * @param asyncSort - The splat is static, so a sort that lags the camera by
     * a frame or two is acceptable. Backends that sort on the GPU ignore this.
     */
    createImpl(host: Mesh, splat: Splat, engine: SplatEngine, asyncSort: boolean): SplatRenderImpl;
}
