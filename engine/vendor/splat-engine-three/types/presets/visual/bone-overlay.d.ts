import type { Armature } from '../../armature';
import type { Scene } from '../../scene';
/**
 * Configuration for {@link BoneOverlay.create}.
 *
 * @group Presets
 */
export interface BoneOverlayOptions {
    /** Line color as CSS hex (e.g. `#40ffa0`). Default `#40ffa0`. */
    color?: string;
    /** Include `FACIAL_*` bones from the full 441-bone rig. Default `false` -
     *  the ~356 facial bones collapse into an unreadable blob at body scale. */
    includeFacial?: boolean;
    /** Start enabled. Default `false`. */
    enabled?: boolean;
}
/**
 * Debug skeleton visualization: draws one line per parent→child bone pair of
 * an {@link Armature}, on top of everything (no depth test), refreshed every
 * frame from the armature's bone matrices.
 *
 * Attach/detach armatures freely - the overlay survives character swaps:
 *
 * ```ts
 * const bones = BoneOverlay.create(scene, { color: '#40ffa0' });
 * bones.armature = character.armature;
 * bones.enabled = true;
 * ```
 *
 * @group Presets
 */
export declare class BoneOverlay {
    /** Draw the overlay this frame? Cheap to toggle - no scene graph churn. */
    enabled: boolean;
    private _armature;
    private readonly _material;
    private readonly _lines;
    private readonly _includeFacial;
    /** Per-bone draw filter, rebuilt when the armature (rig) changes. */
    private _boneVisible;
    private readonly _offUpdate;
    /** Create a bone overlay bound to `scene`. Assign {@link armature} to pick
     *  which rig it draws. */
    static create(scene: Scene, opts?: BoneOverlayOptions): BoneOverlay;
    private constructor();
    /** The rig being visualized. Set `null` to blank the overlay (e.g. between
     *  character swaps) without destroying it. */
    get armature(): Armature | null;
    set armature(a: Armature | null);
    /** Change the line color at runtime. */
    setColor(hex: string): void;
    /** Unhook from the scene's update loop and remove the lines. The overlay is unusable afterwards. */
    destroy(): void;
    /** Which bones to draw: all, or all but the facial ones. */
    private _resolveFilter;
    private _draw;
}
