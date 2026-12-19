import { InstancedBufferGeometry, RawShaderMaterial } from 'three';
import type { Camera, Mesh } from 'three';
import type { SplatEngine } from '../../engine';
import type { SplatRenderImpl } from '../backend';
import type { Splat } from '../splat';
/**
 * How one {@link Splat} is drawn under `WebGLRenderer`: one instanced quad per
 * gaussian, drawn back-to-front with premultiplied alpha.
 *
 * The instance attribute holds splat indices in draw order, so sorting only
 * ever rewrites that one buffer; all splat data stays put in textures.
 *
 * @internal
 */
export declare class WebGLSplatImpl implements SplatRenderImpl {
    readonly geometry: InstancedBufferGeometry;
    readonly material: RawShaderMaterial;
    readonly depthMaterial: RawShaderMaterial;
    /** The depth sort runs on the CPU, so it needs CPU-side centres. */
    readonly needsCpuCenters = true;
    private readonly _host;
    private readonly _splat;
    private readonly _engine;
    private readonly _order;
    private readonly _syncSorter;
    private readonly _asyncSorter;
    private _sortedVersion;
    private _sortsThisPose;
    private _manyViews;
    private _singleViewPoses;
    private _sortRequested;
    private _lastDx;
    private _lastDy;
    private _lastDz;
    /** The importance ordering the worker already holds, if any. */
    private _sentSubset;
    /** Names of the colour hook's uniforms currently on the material. */
    private _hookUniforms;
    /**
     * @param asyncSort - Sort in a worker and keep drawing the previous order
     * meanwhile. Right for large static splats; wrong for skinned ones, whose
     * order would lag the pose.
     */
    constructor(host: Mesh, splat: Splat, engine: SplatEngine, asyncSort: boolean);
    /** True while a worker sort is in flight (always false for synchronous sorting). */
    get sortPending(): boolean;
    /** Force a re-sort on the next render even if the view direction is unchanged. */
    requestSort(): void;
    /** Rebuild the shader variant after a feature toggle on the splat. */
    syncDefines(): void;
    /** Point the relight uniforms at the splat's current binding. */
    syncRelight(): void;
    /** The bone textures are the splat's own; flagging them is all there is to do. */
    syncBoneData(): void;
    /** Group ids live in the splat's own texture, which it flags itself. */
    syncVariantGroups(): void;
    /** Refresh the culling sphere from the splat's current local bounds. */
    syncBounds(): void;
    beforeRender(renderer: unknown, camera: Camera): void;
    /** Sort for `camera` if anything changed. Returns the milliseconds of it spent skinning depths, when timing is on. */
    private _sortFor;
    dispose(): void;
}
