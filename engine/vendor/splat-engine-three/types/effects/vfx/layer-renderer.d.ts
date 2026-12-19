/**
 * Plug-in surface for VFX layer renderers.
 *
 * `JsonVfxPrefab` ships only mechanism - it walks `VfxEffectData.layers`,
 * resolves each layer's `type` against a `VfxLayerRegistry`, and asks the
 * matched renderer to build a `VfxLayerInstance`. The prefab owns the shared
 * time accounting (startDelay, duration, loop, alive flag) and per-frame
 * dispatch; the renderer owns everything specific to its layer type
 * (geometry, materials, per-frame uniform updates).
 *
 * The engine ships four renderers: `ParticleLayerRenderer`,
 * `MeshLayerRenderer`, `SpriteLayerRenderer` and `ShaderLayerRenderer`.
 * Consumers register their own (stylized fire ribbons, clouds, shields, ...)
 * and extend `VfxLayerTypeMap` via declaration merging so the union narrows
 * correctly in user code.
 */
import type { Object3D } from 'three';
import type { Vec3Like } from '../../presets/camera/camera-preset';
import type { Scene } from '../../scene';
import type { VfxLayerBase } from './data-types';
/**
 * Context passed when building a layer instance.
 *
 * @group Effects
 */
export interface VfxLayerBuildContext {
    /** The scene the effect draws in: its renderer picks the material flavour, its camera faces billboards. */
    scene: Scene;
    /** Parent object all per-layer objects attach under (the effect root). */
    parent: Object3D;
    /**
     * `renderOrder` for the effect's meshes; `undefined` leaves three.js's
     * default. The prefab applies it to every mesh under the effect root after
     * the renderer returns, so most renderers can ignore it.
     */
    renderOrder?: number;
    /** Resolves asset paths (texture URLs etc.) found inside layer data. */
    resolveUrl: (path: string) => string;
}
/**
 * Per-frame update context for a single layer instance.
 *
 * @group Effects
 */
export interface VfxLayerUpdateContext {
    /**
     * Layer-local time in seconds since spawn, already shifted by
     * `layer.startDelay`. Negative when the layer hasn't started yet - most
     * renderers should just hide themselves while `alive` is false.
     */
    t: number;
    /** Frame delta in seconds. */
    dt: number;
    /** Wall-clock elapsed since spawn, ignoring `startDelay`. Useful for
     *  shader `uTime` uniforms that should run during the startDelay window. */
    elapsed: number;
    /**
     * True while the layer is active - i.e. `t >= 0` AND (the effect loops OR
     * `t <= layerDuration`). Renderers should hide their objects and skip
     * uniform updates when this is false.
     */
    alive: boolean;
    /** Resolved layer duration: `layer.duration > 0 ? layer.duration : effectDuration`. */
    layerDuration: number;
    /** Whether the parent effect loops. */
    loop: boolean;
}
/**
 * One runtime instance of a single layer. The prefab owns N of these.
 *
 * @group Effects
 */
export interface VfxLayerInstance {
    /** Show + activate at a position. Called on `JsonVfxInstance.spawn`. */
    spawn(pos: Vec3Like): void;
    /** Hide + return to dormant. Called by `JsonVfxInstance.reset` / before recycle. */
    reset(): void;
    /** Per-frame tick. See `VfxLayerUpdateContext` for time semantics. */
    update(ctx: VfxLayerUpdateContext): void;
    /** Free what the instance owns. Called on `JsonVfxInstance.dispose`. */
    dispose(): void;
    /** Optional: move the active instance to a new position. */
    moveTo?(pos: Vec3Like): void;
    /** Optional: set per-instance uniform scale. */
    setScale?(s: number): void;
    /** Optional: set per-instance color tint. */
    setColor?(rgb: [number, number, number]): void;
}
/**
 * Factory for one layer type, registered with the registry by name.
 *
 * @group Effects
 */
export interface VfxLayerRenderer<L extends VfxLayerBase = VfxLayerBase> {
    /** The discriminator string this renderer handles ('particle', 'cloud', ...). */
    readonly type: string;
    /** Build a runtime instance from one layer definition. */
    build(layer: L, ctx: VfxLayerBuildContext): VfxLayerInstance;
}
/**
 * Layer-type → renderer registry. Passed to `VfxStage` / `JsonVfxPrefab`.
 *
 * @group Effects
 */
export declare class VfxLayerRegistry {
    private readonly _renderers;
    register<L extends VfxLayerBase>(renderer: VfxLayerRenderer<L>): this;
    get(type: string): VfxLayerRenderer | undefined;
    has(type: string): boolean;
}
/**
 * Returns a registry pre-populated with the engine-default layer renderers
 * (`particle`, `mesh`, `sprite`, `shader`). Consumers extend it with their
 * own stylized renderers and pass the result to `VfxStage`.
 *
 * @group Effects
 */
export declare function defaultLayerRegistry(): VfxLayerRegistry;
