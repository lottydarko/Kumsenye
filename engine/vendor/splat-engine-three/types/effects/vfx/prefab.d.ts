import type { Object3D } from 'three';
import type { Vec3Like } from '../../presets/camera/camera-preset';
import type { Scene } from '../../scene';
/**
 * One recycled VFX instance managed by {@link VfxPool}.
 *
 * Lifecycle:
 *   - `create` (by the prefab) → objects + GPU resources allocated, kept hidden.
 *   - `spawn(pos)` → shown at `pos`, age timer reset.
 *   - `update(dt)` each frame → animate; return `true` once the effect has
 *      finished playing so the pool can recycle the slot.
 *   - `reset()` → hide and return to dormant. Called by the pool both when
 *      recycling a finished effect and when force-recycling the oldest slot.
 *   - `dispose()` → remove the objects and free what the instance owns.
 *
 * Positions are any `{ x, y, z }` - a `THREE.Vector3` or a plain object - in
 * the space of the parent the prefab was created under (the scene's
 * `contentRoot` for {@link VfxStage}, which is world space).
 *
 * @group Effects
 */
export interface IVfxInstance {
    spawn(pos: Vec3Like): void;
    update(dt: number): boolean;
    reset(): void;
    dispose(): void;
    setScale(s: number): void;
    /** Optional RGB tint (0..1). Implementations may ignore. */
    setColor?(rgb: [number, number, number]): void;
    /** Move an active instance to a new position. Optional - implementations
     *  like fire-and-forget bursts may ignore. */
    moveTo?(pos: Vec3Like): void;
    /** Apply Euler rotation (degrees, the PlayCanvas build's convention) to
     *  the effect root. Optional - fire-and-forget instances that don't care
     *  about orientation can omit this. */
    setRotation?(xDeg: number, yDeg: number, zDeg: number): void;
}
/**
 * Factory for one kind of VFX instance, consumed by {@link VfxPool}.
 *
 * @group Effects
 */
export interface IVfxPrefab {
    /** Build one dormant instance under `parent`. `scene` supplies the renderer and camera. */
    create(scene: Scene, parent: Object3D): IVfxInstance;
    /** Release shared GPU resources (mesh, texture, …). Called once per pool. */
    dispose?(): void;
}
