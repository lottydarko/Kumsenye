import type { Object3D } from 'three';
import type { IVfxInstance, IVfxPrefab } from '../../effects/vfx/prefab';
import type { Scene } from '../../scene';
/**
 * Options for {@link MeshFlash}.
 *
 * @group Effects
 */
export interface MeshFlashOptions {
    /** Total lifetime in seconds. Default 0.4. */
    duration?: number;
    /** Base RGB emissive color (0..1). Default `[1.0, 0.8, 0.4]` (warm spark). */
    color?: [number, number, number];
    /** Peak radius the sphere grows to. Default 0.5 (world units). */
    peakRadius?: number;
}
/**
 * Generic VFX builtin: an additively-blended sphere that grows from a tiny
 * point to {@link MeshFlashOptions.peakRadius peakRadius}, then vanishes.
 * Useful for hit-sparks, pickup glows, small impact highlights.
 *
 * Its opacity ramps down over the lifetime, as in the PlayCanvas build,
 * where additive blending ignores opacity: the flash draws at full colour
 * until it ends. Kept, since that is the look effects were tuned against.
 *
 * Single shared material per pool - `setColor` mutates it, so all currently
 * active flashes in one pool render the same tint. That keeps the cost flat
 * and is the right trade-off for one-shot effects.
 *
 * ```ts
 * import { VfxStage, MeshFlash } from '@viggle/splat-engine-three';
 *
 * const stage = new VfxStage(scene);
 * stage.register('flash', new MeshFlash({ color: [1, 0.6, 0.2] }));
 * stage.play('flash', somePosition);
 * ```
 *
 * @group Effects
 */
export declare class MeshFlash implements IVfxPrefab {
    private readonly _duration;
    private readonly _peakRadius;
    private readonly _material;
    /** PlayCanvas's sphere primitive: radius 0.5, 16 x 16 bands. */
    private readonly _geometry;
    constructor(opts?: MeshFlashOptions);
    create(_scene: Scene, parent: Object3D): IVfxInstance;
    /** Update the shared emissive color in-place. Affects all active instances. */
    setColor(rgb: [number, number, number]): void;
    dispose(): void;
}
