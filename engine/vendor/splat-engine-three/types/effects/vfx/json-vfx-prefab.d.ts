/**
 * JsonVfxPrefab - generic JSON-walker that turns a `VfxEffectData` into a
 * runnable VFX. Knows nothing about specific layer types: looks each layer's
 * `type` up in a `VfxLayerRegistry` and delegates construction + per-frame
 * tick to the matched `VfxLayerRenderer`.
 *
 * Owns:
 *   - The root object and its rotation animation (`rootRotationSpeed`).
 *   - Shared time math: `elapsed`, `loop`, per-layer `startDelay` + duration
 *     resolution. Renderers receive a clean `VfxLayerUpdateContext`.
 *   - Optional position trail (puffs sampled from the root's path).
 *
 * Implements the `IVfxPrefab` / `IVfxInstance` contracts so it plugs into
 * `VfxPool` (gameplay path) and `VfxStage.spawn` (editor path) unchanged.
 */
import { Group } from 'three';
import type { Mesh, MeshBasicMaterial, Object3D } from 'three';
import type { Vec3Like } from '../../presets/camera/camera-preset';
import type { Scene } from '../../scene';
import type { IVfxInstance, IVfxPrefab } from './prefab';
import type { VfxEffectData, VfxLayer, VfxTrailConfig } from './data-types';
import type { VfxLayerInstance, VfxLayerRegistry } from './layer-renderer';
interface LayerSlot {
    layer: VfxLayer;
    instance: VfxLayerInstance;
    /** Resolved layer duration: `layer.duration > 0 ? layer.duration : effectDuration`. */
    duration: number;
}
/**
 * One live effect built by {@link JsonVfxPrefab}.
 *
 * @group Effects
 */
export declare class JsonVfxInstance implements IVfxInstance {
    private readonly _root;
    private readonly _slots;
    private readonly _duration;
    private readonly _loop;
    private readonly _rootRotSpeed;
    private readonly _trailMeshes;
    private readonly _trailMaterials;
    private readonly _trailBuf;
    private readonly _trailConfig;
    private _trailHead;
    private _trailTimer;
    private _elapsed;
    private _alive;
    private _scale;
    /** Base Euler (degrees) from the last `setRotation`, used to aim
     *  directional effects (e.g. a slash arc at its target). The root's
     *  rotation each frame is this base plus any `rootRotSpeed` spin, so a
     *  spinning effect still respects its spawn-time aim. */
    private readonly _baseEuler;
    /** @internal Built by {@link JsonVfxPrefab.create}. */
    constructor(root: Group, slots: LayerSlot[], duration: number, loop: boolean, rootRotSpeed?: [number, number, number], trailMeshes?: Mesh[], trailMaterials?: MeshBasicMaterial[], trailConfig?: VfxTrailConfig);
    /** The effect's root object: move, parent or inspect it like any other. */
    get object3D(): Object3D;
    spawn(pos: Vec3Like): void;
    update(dt: number): boolean;
    reset(): void;
    moveTo(pos: Vec3Like): void;
    setScale(s: number): void;
    /** Aim the effect root: Euler in degrees. Stored as the base orientation;
     *  `rootRotSpeed` spin (if any) is layered on top each frame. Call
     *  before/at spawn - the next `_applyRootRotation` picks it up. */
    setRotation(xDeg: number, yDeg: number, zDeg: number): void;
    /** Write the root's rotation as base aim + spin at `time` seconds. */
    private _applyRootRotation;
    /** Jump to an absolute time and evaluate all layers (for editor scrubbing). */
    seekTo(time: number): void;
    get elapsed(): number;
    get alive(): boolean;
    /** Stop or resume particle layers (for editor pause). */
    setParticlesPaused(paused: boolean): void;
    dispose(): void;
    private _tickAllLayers;
    private _updateTrail;
}
/**
 * Compiles one {@link VfxEffectData} into instances, through a
 * {@link VfxLayerRegistry}. Usually built with {@link VfxStage.buildPrefab}.
 *
 * @group Effects
 */
export declare class JsonVfxPrefab implements IVfxPrefab {
    private readonly _data;
    private readonly _registry;
    private readonly _resolveUrl;
    private readonly _renderOrder;
    private _count;
    constructor(data: VfxEffectData, registry: VfxLayerRegistry, resolveUrl?: (path: string) => string, renderOrder?: number);
    create(scene: Scene, parent: Object3D): JsonVfxInstance;
}
export {};
