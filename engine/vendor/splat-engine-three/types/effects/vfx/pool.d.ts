import type { Object3D } from 'three';
import type { Vec3Like } from '../../presets/camera/camera-preset';
import type { Scene } from '../../scene';
import type { IVfxPrefab } from './prefab';
/**
 * Per-spawn knobs forwarded to the underlying {@link IVfxInstance}.
 *
 * @group Effects
 */
export interface VfxSpawnOptions {
    /** Uniform scale multiplier applied via {@link IVfxInstance.setScale}. */
    scale?: number;
    /** RGB tint (0..1). Ignored if the prefab doesn't implement `setColor`. */
    color?: [number, number, number];
    /** Position offset added to the spawn position. */
    offset?: {
        x?: number;
        y?: number;
        z?: number;
    };
    /** Euler rotation (degrees) for the effect root. Ignored if the prefab
     *  doesn't implement `setRotation`. Use to aim directional effects (slash
     *  arcs, cones) at a target. */
    rotation?: {
        x?: number;
        y?: number;
        z?: number;
    };
}
/**
 * Generic ring-buffer pool for VFX. Contains zero VFX-specific code - the
 * pool only knows how to call the {@link IVfxInstance} lifecycle. Prefab
 * choice (particles, mesh flashes, etc.) is supplied at construction.
 *
 * @group Effects
 */
export declare class VfxPool {
    private readonly _entries;
    private readonly _prefab;
    private readonly _scratchPos;
    constructor(prefab: IVfxPrefab, scene: Scene, root: Object3D, size: number);
    /**
     * Activate an effect at `pos`. If no free slot exists, the oldest slot
     * (index 0) is force-recycled.
     */
    spawn(pos: Vec3Like, opts?: VfxSpawnOptions): void;
    /** Advance all active effects. Call once per frame. */
    update(dt: number): void;
    /** Dispose all instances and the prefab's shared GPU resources. */
    destroy(): void;
}
