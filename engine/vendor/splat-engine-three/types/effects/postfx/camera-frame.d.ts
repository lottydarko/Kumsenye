/**
 * Tone-mapping curves for {@link CameraFrame.rendering}. The values match
 * PlayCanvas's `TONEMAP_*` constants, so a number carried over from a
 * PlayCanvas game means the same curve here.
 *
 * @group PostFX
 */
export declare const TONEMAP_LINEAR = 0;
export declare const TONEMAP_FILMIC = 1;
export declare const TONEMAP_HEJL = 2;
export declare const TONEMAP_ACES = 3;
export declare const TONEMAP_ACES2 = 4;
export declare const TONEMAP_NEUTRAL = 5;
export declare const TONEMAP_NONE = 6;
/**
 * An RGB colour as the frame reads it: a three.js `Color`, or any object with
 * `r`, `g`, `b` (a PlayCanvas `Color` carried over from a game works).
 *
 * @group PostFX
 */
export interface FrameColor {
    r: number;
    g: number;
    b: number;
}
/**
 * A colour with optional alpha, as the effects take it: a three.js `Color`
 * (alpha 1), a PlayCanvas `Color`, or a plain `{ r, g, b, a }`.
 *
 * @group PostFX
 */
export type EffectColor = FrameColor & {
    a?: number;
};
/**
 * The scene camera's built-in post-processing: tone mapping, bloom, colour
 * grading and vignette, in the shape of PlayCanvas's `CameraFrame` so a game's
 * settings carry over field for field. Get it with
 * `scene.getOrCreateCameraFrame()` and change fields.
 *
 * With a frame, the scene renders into a linear half-float target and a
 * compose pass applies, in PlayCanvas's order: bloom, grading, tone mapping
 * (scaled by the renderer's `toneMappingExposure`), vignette, then the encode
 * to display colour. Splats blend in linear light there, as they do under
 * PlayCanvas's frame. Without one the scene draws straight to the canvas.
 *
 * @group PostFX
 */
export declare class CameraFrame {
    readonly rendering: {
        /** One of the `TONEMAP_*` constants. */
        toneMapping: number;
        /** MSAA samples for the scene target. 1 = none. */
        samples: number;
        /** Resolution of the scene target relative to the canvas. */
        renderTargetScale: number;
        /** Kept for PlayCanvas parity: three.js always composes meshes and splats by depth. */
        sceneDepthMap: boolean;
        /** Contrast-adaptive sharpening of the scene before tone mapping, 0..1. */
        sharpness: number;
    };
    /**
     * Kept for PlayCanvas parity, so a game that tunes ambient occlusion runs:
     * nothing here renders it.
     */
    readonly ssao: {
        type: string;
        blurEnabled: boolean;
        randomize: boolean;
        intensity: number;
        radius: number;
        samples: number;
        power: number;
        minAngle: number;
        scale: number;
    };
    readonly bloom: {
        /** Amount of bloom mixed in. 0 turns it off. */
        intensity: number;
        /** How wide the bloom spreads: the number of blur levels, 1..16. */
        blurLevel: number;
    };
    readonly grading: {
        enabled: boolean;
        brightness: number;
        contrast: number;
        saturation: number;
        tint: FrameColor;
    };
    readonly vignette: {
        /** 0 turns it off. */
        intensity: number;
        inner: number;
        outer: number;
        curvature: number;
        color: FrameColor;
    };
    /**
     * Kept for PlayCanvas parity, where changes wait for this call: here the
     * settings are read every frame, so they apply with or without it.
     */
    update(): void;
}
