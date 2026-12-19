import type { Camera, RenderTarget, Texture } from 'three';
import type { Scene } from '../../scene';
import type { EffectColor } from '../postfx/camera-frame';
import { type MaskTarget } from '../postfx/mask';
import type { PostFXOverlay } from '../postfx/postfx';
/**
 * Options for {@link OutlineEffect}.
 *
 * @group Outlines
 */
export interface OutlineEffectOptions {
    /** Line colour; alpha is how strongly it covers the scene. Default purple (0.6, 0.2, 1, 1). */
    color?: EffectColor;
    /** Line thickness in pixels, constant across zoom. Default 3. */
    thicknessPx?: number;
    /** The camera the silhouettes are drawn from. Default: the scene's camera. */
    mainCamera?: Camera;
}
/**
 * Options for {@link OutlineEffect.add}.
 *
 * @group Outlines
 */
export interface OutlineAddOptions {
    /** Outline the object's descendants too, such as a held weapon. Default `true`. */
    recursive?: boolean;
}
/**
 * Per-object outlines: a line of one colour around everything tagged, drawn
 * over the scene and through anything in front of it.
 *
 * ```ts
 * const outlines = new OutlineEffect(scene, { color: { r: 1, g: 1, b: 1, a: 1 }, thicknessPx: 3 });
 * outlines.add(hero);                  // a Character, or any Object3D
 * outlines.remove(hero);
 * outlines.destroy();
 * ```
 *
 * Each frame something is tagged, the tagged objects render alone into a
 * silhouette mask, then a fullscreen pass draws the ring around it onto the
 * scene, before the {@link CameraFrame} (if any) composes it. That is a
 * second draw of every tagged object; untag rather than set the strength to
 * 0 to save it.
 *
 * @group Outlines
 */
export declare class OutlineEffect implements PostFXOverlay {
    private readonly _scene;
    private readonly _camera;
    private _color;
    private _thickness;
    private _strength;
    private _shimmer;
    private _time;
    private _mask;
    private _program;
    private readonly _tags;
    private _destroyed;
    constructor(scene: Scene, opts?: OutlineEffectOptions);
    /** Line colour; alpha is the blend. Takes effect next frame. */
    get outlineColor(): EffectColor;
    set outlineColor(c: EffectColor);
    /** Line thickness in pixels. */
    get outlineThickness(): number;
    set outlineThickness(px: number);
    /** The silhouette mask of everything tagged, coverage in alpha; null before the first frame. */
    get maskTexture(): Texture | null;
    /**
     * Outline `target`: a `Character` (every level of detail), or any
     * `Object3D` and, unless `recursive: false`, its subtree. Re-tagging
     * replaces the tag.
     */
    add(target: MaskTarget, opts?: OutlineAddOptions): void;
    /** Whether `target` is outlined. */
    has(target: MaskTarget): boolean;
    /** Stop outlining `target`. No-op when it is not outlined. */
    remove(target: MaskTarget): void;
    /** Stop outlining everything. */
    clear(): void;
    /**
     * Change the line's look, per frame if wanted: `color` (alpha the base
     * blend), `thicknessPx`, `strength` 0..1 multiplying the alpha (0 draws
     * nothing, so a hover can fade the line in), and `shimmer` 0..1, a soft
     * band travelling up the screen at `time` seconds.
     */
    setLook(look: {
        color?: EffectColor;
        thicknessPx?: number;
        strength?: number;
        shimmer?: number;
        time?: number;
    }): void;
    /** Tear everything down. Safe to call more than once. */
    destroy(): void;
    /** @internal */
    renderOverlay(target: RenderTarget | null, width: number, height: number): void;
    private _maskRoots;
}
