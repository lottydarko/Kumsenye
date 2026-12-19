import type { Scene } from '../../scene';
import type { EffectColor, FrameColor } from '../postfx/camera-frame';
import { type MaskTarget } from '../postfx/mask';
import type { PostFXFrameConfig, PostFXInstallContext, PostFXPass, PostFXRenderContext } from '../postfx/postfx';
/**
 * Options for {@link PixelartEffect}. The same as the PlayCanvas build's.
 *
 * @group Pixelart
 */
export interface PixelartEffectOptions {
    /** Integer downscale factor for tagged characters, and for everything when `environmentScale` is unset. Default 4. */
    scale?: number;
    /**
     * Integer downscale factor for everything but tagged characters, a multiple
     * of `scale`. Larger gives the world chunkier pixels than the characters.
     * Default: `scale`.
     */
    environmentScale?: number;
    /** Per-channel colour quantisation into `levels` steps. Default off. */
    quantize?: {
        levels: number;
    } | null;
    /**
     * Bayer 4x4 ordered dither before quantisation, `strength` in quant steps
     * (1 breaks banding into the classic dot pattern). Needs `quantize`. Default off.
     */
    dither?: {
        strength: number;
    } | null;
    /**
     * A line around tagged characters, from the same mask: `thicknessPx` in
     * canvas pixels (at least about `scale`), `mode` where it sits relative to
     * the silhouette, `smoothness` 0 (hard) to ~0.5 (soft). Default off.
     */
    outline?: {
        color: EffectColor;
        thicknessPx?: number;
        mode?: 'outer' | 'inner' | 'both';
        smoothness?: number;
    } | null;
    /** Whole-frame grade, last: `clamp(c * gain + lift)`. Default identity. */
    colorGrade?: {
        lift?: FrameColor;
        gain?: FrameColor;
    } | null;
    /**
     * Whether adding the effect realizes the scene's {@link CameraFrame}, as the
     * PlayCanvas build's scene-depth prepass did. Default `true`.
     */
    requireSceneDepth?: boolean;
}
/**
 * Pixel-art post-process: the scene renders at a fraction of the canvas size
 * and is scaled back up with nearest-neighbour sampling, so splat edges become
 * clean pixel blocks. Optionally quantises and dithers colour, grades the
 * frame, and gives tagged characters a finer pixel than the world plus a
 * crisp outline.
 *
 * ```ts
 * const pixelart = scene.postfx.add(new PixelartEffect({ scale: 2, environmentScale: 4 }));
 * pixelart.addCharacter(hero);          // finer pixels, outlined
 * pixelart.pixelScale = 3;              // live
 * pixelart.destroy();
 * ```
 *
 * Characters are told apart from the world by a silhouette mask: tagged
 * objects render a second time, alone, into a small target at the scene's
 * resolution. That costs one more draw of each tagged character a frame.
 *
 * @group Pixelart
 */
export declare class PixelartEffect implements PostFXPass {
    readonly capturesScene = true;
    private _scale;
    private _envSnap;
    private _quantLevels;
    private _ditherStrength;
    private _outlineColor;
    private _outlineThickness;
    private _outlineMode;
    private _outlineSmoothness;
    private _gradeLift;
    private _gradeGain;
    private _envDarken;
    private readonly _requireFrame;
    private _scene;
    private _program;
    private _mask;
    /** Tagged targets and whether each covers its subtree. */
    private readonly _tags;
    private _destroyed;
    /** Shorthand for `scene.postfx.add(new PixelartEffect(opts))`. */
    static create(scene: Scene, opts?: PixelartEffectOptions): PixelartEffect;
    /** A detached effect; add it with `scene.postfx.add`. */
    constructor(opts?: PixelartEffectOptions);
    configureFrame(scene: Scene, config: PostFXFrameConfig): void;
    getSceneCaptureSize(width: number, height: number): {
        width: number;
        height: number;
    };
    install(scene: Scene, _ctx: PostFXInstallContext): void;
    uninstall(_scene: Scene): void;
    render(ctx: PostFXRenderContext): void;
    /** The fine (character) downscale factor. Takes effect next frame. */
    get pixelScale(): number;
    set pixelScale(s: number);
    /** Environment snap factor, >= 1: environment pixels are this many character pixels wide. */
    get environmentSnap(): number;
    set environmentSnap(s: number);
    /** Levels per channel, or 0 for no quantisation. */
    get quantizationLevels(): number;
    set quantizationLevels(levels: number);
    /** Dither amplitude in quant steps; 0 turns it off. */
    get ditherStrength(): number;
    set ditherStrength(v: number);
    /** Outline thickness in canvas pixels; 0 turns it off. */
    get outlineThickness(): number;
    set outlineThickness(px: number);
    getOutlineColor(): EffectColor;
    setOutlineColor(c: EffectColor): void;
    get outlineMode(): 'outer' | 'inner' | 'both';
    set outlineMode(m: 'outer' | 'inner' | 'both');
    /** Outline softness, 0 (hard) to about 0.5. */
    get outlineSmoothness(): number;
    set outlineSmoothness(v: number);
    getColorGradeLift(): FrameColor;
    setColorGradeLift(c: FrameColor): void;
    getColorGradeGain(): FrameColor;
    setColorGradeGain(c: FrameColor): void;
    /** Darken everything but tagged characters, 0 (off) to 1 (black): a death-cutscene fade. */
    getEnvDarken(): number;
    setEnvDarken(v: number): void;
    /** Whether `target` is tagged by {@link addCharacter}. */
    hasCharacter(target: MaskTarget): boolean;
    /**
     * Tag a character: it samples at the fine scale, takes the outline, and is
     * spared {@link setEnvDarken}. Pass a `Character` (every level of detail is
     * tagged) or any `Object3D` (its subtree too, unless `recursive: false`);
     * a mesh paints its silhouette the same way a splat does. Re-tagging
     * replaces the tag.
     */
    addCharacter(target: MaskTarget, opts?: {
        recursive?: boolean;
    }): void;
    /** Untag a character. No-op when it is not tagged. */
    removeCharacter(target: MaskTarget): void;
    /** Untag every character. */
    clearCharacters(): void;
    /** Remove the effect for good: out of the chain, every tag dropped. */
    destroy(): void;
    private _maskRoots;
}
