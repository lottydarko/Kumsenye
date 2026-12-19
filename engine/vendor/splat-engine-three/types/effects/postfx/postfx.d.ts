import type { RenderTarget, WebGLRenderer } from 'three';
import type { Scene } from '../../scene';
import { CameraFrame } from './camera-frame';
/**
 * A post-process effect {@link PostFX} runs. The three.js counterpart of the
 * PlayCanvas build's `PostFXPass`, with the same lifecycle names so a pass
 * ported from there keeps its overrides.
 *
 * A *capturing* pass reads the full picture the stage before it produced and
 * writes a new one: the first capturing pass reads the scene as the
 * {@link CameraFrame} composed it, each later one the output of the one
 * before, and the last writes the canvas. A non-capturing pass draws nothing;
 * it changes the frame's settings in {@link install} and puts them back in
 * {@link uninstall}.
 *
 * Lifecycle: {@link configureFrame} once when added, then {@link install};
 * {@link render} every frame (capturing passes); {@link uninstall} when
 * removed. Render targets are PostFX's, handed over per frame in a
 * {@link PostFXRenderContext}, so a pass has nothing to reallocate on resize.
 *
 * @group PostFX
 */
export interface PostFXPass {
    /** True for a pass that reads the picture so far and writes a new one. */
    readonly capturesScene?: boolean;
    /** Request frame features before {@link install}. Runs once, when the pass is added. */
    configureFrame?(scene: Scene, config: PostFXFrameConfig): void;
    /**
     * First capturing pass only: the size of the target the frame composes the
     * scene into, given the canvas size. The scene itself renders at that size
     * times `rendering.renderTargetScale`. Default: the canvas size.
     */
    getSceneCaptureSize?(width: number, height: number): {
        width: number;
        height: number;
    };
    /** Set the pass up. `ctx.frame` is live here for passes that tune it. */
    install(scene: Scene, ctx: PostFXInstallContext): void;
    /** Undo {@link install}. The pass may be installed again afterwards. */
    uninstall(scene: Scene): void;
    /** Capturing passes: draw `ctx.inputTarget` into `ctx.outputTarget`. */
    render?(ctx: PostFXRenderContext): void;
}
/**
 * What {@link PostFXPass.install} receives.
 *
 * @group PostFX
 */
export interface PostFXInstallContext {
    /** The scene's frame; null unless the app or a pass ({@link PostFXFrameConfig}) asked for one. */
    frame: CameraFrame | null;
}
/**
 * What a capturing pass's {@link PostFXPass.render} receives each frame.
 *
 * @group PostFX
 */
export interface PostFXRenderContext {
    /** The scene's renderer, a `THREE.WebGLRenderer` or a `WebGPURenderer`. */
    readonly renderer: WebGLRenderer;
    /** The scene's frame, or null. */
    readonly frame: CameraFrame | null;
    /** The picture so far: 8-bit display colour. Its size is the capture size for the first pass, the canvas's after. */
    readonly inputTarget: RenderTarget;
    /** Where to write: another 8-bit target, or `null` for the canvas. */
    readonly outputTarget: RenderTarget | null;
    /** Size of the output in pixels. */
    readonly width: number;
    readonly height: number;
}
/**
 * Frame features a pass asks for in {@link PostFXPass.configureFrame}. Either
 * one realizes the scene's {@link CameraFrame}, as in the PlayCanvas build;
 * both stay set once set.
 *
 * @group PostFX
 */
export interface PostFXFrameConfig {
    /** Kept for PlayCanvas parity, where it asks for a scene depth prepass: here it realizes the frame. */
    sceneDepthMap?: boolean;
    /** Realize the frame, for a pass that relies on its tone mapping, bloom, grading or vignette. */
    requireFrame?: boolean;
}
/**
 * Something drawn over the scene before the frame composes it, such as an
 * outline. Unlike a pass, an overlay alone keeps the scene on the direct path.
 * @internal
 */
export interface PostFXOverlay {
    /** Draw over the scene in `target` (`null`: the canvas), `width` x `height` pixels. */
    renderOverlay(target: RenderTarget | null, width: number, height: number): void;
}
/**
 * Post-processing for a {@link Scene}: the scene's {@link CameraFrame} and a
 * chain of {@link PostFXPass}es between the scene render and the canvas.
 * Always present as `scene.postfx`. Empty, it costs nothing: the scene
 * renders straight to the canvas.
 *
 * ```ts
 * const pixelart = scene.postfx.add(new PixelartEffect({ scale: 3 }));
 * const film = scene.postfx.add(new FilmPass());   // chains after pixelart
 * ```
 *
 * @group PostFX
 */
export declare class PostFX {
    private readonly _scene;
    private readonly _passes;
    private readonly _config;
    private readonly _overlays;
    private _frameRenderer;
    private _capture;
    private readonly _chain;
    private _width;
    private _height;
    constructor(scene: Scene);
    /** The camera's built-in effects, once {@link getOrCreateCameraFrame} has created them. */
    cameraFrame: CameraFrame | null;
    /** Whether anything sits between the scene render and the canvas. */
    get active(): boolean;
    /** The passes, in the order they run. */
    get passes(): readonly PostFXPass[];
    /** The scene camera's {@link CameraFrame}, created on first call. */
    getOrCreateCameraFrame(): CameraFrame;
    /** Drop the {@link CameraFrame}, and every effect it applied. */
    destroyCameraFrame(): void;
    /** Add a pass at the end of the chain. Returns it, for keeping a handle. */
    add<T extends PostFXPass>(pass: T): T;
    /** Take a pass out of the chain. No-op when it is not in it. */
    remove(pass: PostFXPass): void;
    /** Whether `pass` is in the chain. */
    has(pass: PostFXPass): boolean;
    /** @internal */
    addOverlay(overlay: PostFXOverlay): void;
    /** @internal */
    removeOverlay(overlay: PostFXOverlay): void;
    /** Draw one frame: the scene, then every pass. Called by the scene's loop. @internal */
    render(): void;
    /** The drawing buffer changed size. Called by the scene. @internal */
    resize(width: number, height: number): void;
    /** Tear everything down. Called by {@link Scene.destroy}. @internal */
    destroyAll(): void;
    private _releaseIfIdle;
}
