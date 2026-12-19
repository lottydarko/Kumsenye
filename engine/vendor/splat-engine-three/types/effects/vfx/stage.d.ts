import type { Object3D, WebGLRenderer } from 'three';
import type { Vec3Like } from '../../presets/camera/camera-preset';
import type { Scene } from '../../scene';
import type { VfxSpawnOptions } from './pool';
import type { IVfxPrefab, IVfxInstance } from './prefab';
import { JsonVfxPrefab } from './json-vfx-prefab';
import type { VfxEffectData } from './data-types';
import type { VfxLayerRegistry } from './layer-renderer';
/**
 * Optional construction extras the editor + cutscene flows need.
 *
 * @group Effects
 */
export interface VfxStageOptions {
    /**
     * `renderOrder` for every effect mesh. three.js draws transparent objects
     * by `renderOrder` first, then by distance, so a value above the
     * characters' (0) keeps effects over them - what the PlayCanvas build got
     * by drawing effects on a later layer. Omitted = three.js's default (0).
     */
    renderOrder?: number;
    /**
     * The PlayCanvas build's name for {@link renderOrder}: a layer drawn
     * later. Used as the `renderOrder` when that is not set.
     */
    layerId?: number;
    /** URL resolver for asset paths inside VfxEffectData (e.g. sprite textures).
     *  Identity when omitted - editor previews pass already-resolved URLs through. */
    resolveUrl?: (path: string) => string;
    /**
     * Layer-type → renderer registry. Defaults to `defaultLayerRegistry()`
     * (particle + mesh + sprite + shader). Consumers extend it with their own
     * stylized renderers (cloud, shield, lightning, …) by registering them on
     * a fresh registry and passing it here.
     */
    registry?: VfxLayerRegistry;
}
/**
 * VFX render host for one scene. Effects are added under the scene's
 * `contentRoot` and draw with its renderer, WebGL or WebGPU alike.
 *
 * Two paths for spawning effects - pick by use case:
 *
 *  - Gameplay (fire-and-forget, pool-backed):
 *      stage.register('punch_hit', prefab, 8);
 *      stage.play('punch_hit', pos);   // recycled instance, you don't keep a handle
 *
 *  - Editor / cutscene (long-lived handle you control):
 *      const prefab = stage.buildPrefab(jsonData);
 *      const instance = stage.spawn(prefab);
 *      instance.spawn(pos); instance.update(dt); instance.dispose();
 *
 * The two paths share the IVfxPrefab/IVfxInstance contracts; only the
 * lifecycle differs. Don't retain handles from `play` - the pool reserves
 * the right to recycle.
 *
 * Particle layers face the camera in the scene's `'preRender'` step, so draw
 * through the scene's own loop ({@link Scene.start}, `tick` or `render`).
 *
 * @example
 * ```ts
 * const vfx = new VfxStage(scene, { renderOrder: 1 });
 * vfx.register('boom', vfx.buildPrefab(explosionJson), 8);
 * scene.on('update', (dt) => vfx.update(dt));
 * vfx.play('boom', { x: 0, y: 1, z: 0 }, { scale: 1.5 });
 * ```
 *
 * @group Effects
 */
export declare class VfxStage {
    private readonly _scene;
    private readonly _pools;
    private readonly _resolveUrl?;
    private readonly _renderOrder?;
    private readonly _registry;
    constructor(scene: Scene, opts?: VfxStageOptions);
    /** The scene effects draw in. */
    get scene(): Scene;
    /** The renderer effects draw with. */
    get renderer(): WebGLRenderer;
    /** Parent of every effect this stage creates. */
    get contentRoot(): Object3D;
    get renderOrder(): number | undefined;
    get registry(): VfxLayerRegistry;
    /** Register a prefab under `name`. Allocates a pool of `poolSize` instances
     *  eagerly so first-spawn doesn't pay the allocation cost. Re-registering
     *  the same name disposes the previous pool. */
    register(name: string, prefab: IVfxPrefab, poolSize?: number): void;
    /** Fire one shot of a registered prefab at `pos`. Returns false if no
     *  prefab is registered under that name. Caller doesn't keep a handle -
     *  the pool reuses the slot when the effect finishes. */
    play(name: string, pos: Vec3Like, opts?: VfxSpawnOptions): boolean;
    /** Compile JSON layer data into a runnable prefab. Uses the stage's
     *  registry + resolveUrl + renderOrder defaults. The returned prefab can be
     *  passed to `spawn` (handle path) or `register` (pool path) interchangeably. */
    buildPrefab(data: VfxEffectData): JsonVfxPrefab;
    /** Create one instance you own. Returns the live handle - drive it with
     *  spawn(pos) / update(dt) / dispose() yourself. Bypasses the pool. */
    spawn(prefab: IVfxPrefab): IVfxInstance;
    /** Tick every registered pool. Drive this from your scene's update loop.
     *  Handle-instances (from `spawn`) are NOT ticked here - caller owns the
     *  update loop for those. */
    update(dt: number): void;
    /** Dispose every registered pool, and what {@link prewarmJsonVfxPrefabs}
     *  kept warm. Does NOT dispose handle-instances - caller is responsible
     *  for those. */
    destroy(): void;
    /**
     * Hold hidden instances until {@link destroy}, so the shader programs they
     * compiled stay cached: three.js frees a program once no material uses it.
     * @internal
     */
    keepWarm(instances: IVfxInstance[]): void;
    private readonly _warm;
}
