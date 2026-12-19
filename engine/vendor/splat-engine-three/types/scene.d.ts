import { AmbientLight, PerspectiveCamera, Scene as ThreeScene, WebGLRenderer } from 'three';
import { CameraFrame } from './effects/postfx/camera-frame';
import { PostFX } from './effects/postfx/postfx';
import { EngineDisposedError, SplatEngine } from './engine';
import { PhysicsWorld } from './physics/physics-world';
/**
 * Graphics backend preference for {@link CreateSceneOptions.backend}.
 *
 * @group Scene
 */
export type RenderBackend = 'webgl' | 'webgpu';
/**
 * Options for {@link Scene.create}. Named and defaulted as in the PlayCanvas
 * build's `Scene.create`, so a game's options carry over.
 *
 * @group Scene
 */
export interface CreateSceneOptions {
    /** Clear colour as normalized floats (0–1). Default `{r: 0.08, g: 0.08, b: 0.12, a: 1}`. An `a` below 1 makes the canvas see-through. */
    bgColor?: {
        r: number;
        g: number;
        b: number;
        a: number;
    };
    /** Keep the drawing buffer after compositing, so the canvas can be read back. Default `false`. */
    preserveDrawingBuffer?: boolean;
    /** MSAA on the canvas. Default `false`. */
    antialias?: boolean;
    /**
     * `'webgpu'` uses `WebGPURenderer`, and needs the
     * `@viggle/splat-engine-three/webgpu` entry point to have been imported; a
     * device without WebGPU falls back to WebGL. Default `'webgl'`.
     */
    backend?: RenderBackend;
    /** Initial camera world position. Default `{x: 0, y: 1, z: 5}`. */
    cameraPosition?: {
        x: number;
        y: number;
        z: number;
    };
    /** Initial camera look-at target. Default `{x: 0, y: 0.5, z: 0}`. */
    cameraTarget?: {
        x: number;
        y: number;
        z: number;
    };
    /** Vertical field of view in degrees. Default `60`. */
    fov?: number;
    /** Near clip plane. Default `0.1`. */
    near?: number;
    /** Far clip plane. Default `100`. */
    far?: number;
    /** Ambient light for meshes (splats ignore it), 0–1. Default `0.55`. */
    ambientLight?: number;
    /** Tone-mapping exposure. Default `1`. */
    exposure?: number;
    /**
     * Ammo-backed physics: rigid bodies on {@link Scene.physics}, and the
     * engine's `Ragdoll`. The engine does not ship Ammo. Pass `true` when
     * `globalThis.Ammo` is already set, or `{ loadAmmo }` to have the engine
     * await your loader first. Default `false`.
     */
    physics?: boolean | {
        loadAmmo: () => Promise<void>;
    };
    /**
     * Cap on frames per second: frames that arrive sooner are skipped whole,
     * update and render alike. Default: the display's own rate.
     */
    maxFps?: number;
    /**
     * Refresh the scene's world matrices once per frame, not once per pass:
     * see {@link Scene.matricesOncePerFrame} for what it saves and the one
     * condition it puts on `preRender` listeners. Default `false`.
     */
    matricesOncePerFrame?: boolean;
    /** Cap on the device pixel ratio of the drawing buffer. Default `1`. */
    maxPixelRatio?: number;
    /** GPU power preference. Default `'high-performance'`. */
    powerPreference?: 'default' | 'high-performance' | 'low-power';
    /**
     * Discard splats smaller than this many pixels on screen, on every splat
     * loaded into the scene. `true` is 2 px. Default off.
     */
    subPixelCull?: boolean | number;
    /**
     * {@link SplatEngine.legacyRootRotation} for this scene. Default `false`:
     * GLB clips keep their root rotation, as in the PlayCanvas build 0.3.2.
     */
    legacyRootRotation?: boolean;
    /** {@link Scene.updateOrder}. Default `'characters-first'`. */
    updateOrder?: SceneUpdateOrder;
    /** Kept for PlayCanvas parity; three.js always has a depth buffer. */
    depth?: boolean;
    /** Kept for PlayCanvas parity; the skeleton library always loads. */
    loadSkeleton?: boolean;
}
/** Events {@link Scene.on} accepts. */
export type SceneEvent = 'update' | 'postUpdate' | 'preRender' | 'postRender';
/**
 * When `'update'` listeners run relative to the characters; see
 * {@link Scene.updateOrder}.
 *
 * @group Scene
 */
export type SceneUpdateOrder = 'characters-first' | 'registration';
type WebGPURendererFactory = (canvas: HTMLCanvasElement, opts: CreateSceneOptions) => Promise<unknown | null>;
/**
 * Make `backend: 'webgpu'` available to {@link Scene.create}. Called by the
 * `@viggle/splat-engine-three/webgpu` entry point.
 * @internal
 */
export declare function registerWebGPURendererFactory(factory: WebGPURendererFactory): void;
/**
 * Everything a game needs to draw splats, in one object: a renderer on your
 * canvas, a three.js scene and camera, the render loop, resizing, and the
 * engine state ({@link SplatEngine}) characters and clips load into.
 *
 * The three.js counterpart of the PlayCanvas build's `Scene`. It IS a
 * `SplatEngine`, so `Character.load(scene, …)` and
 * `Animation.loadGlb(scene, …)` work as they do there. Where that build
 * exposes PlayCanvas objects, this one exposes three.js ones:
 *
 * | PlayCanvas build              | here                          |
 * |-------------------------------|-------------------------------|
 * | `scene.app`                   | {@link renderer}, {@link threeScene} |
 * | `scene.cameraEntity`          | {@link camera}                |
 * | `scene.graphicsDevice.setResolution(w, h)` | {@link setResolution} |
 * | `scene.app.on('update', fn)`  | {@link on}`('update', fn)` (see {@link updateOrder}) |
 * | `scene.app.once('frameend', fn)` | {@link once}`('postRender', fn)` |
 * | `scene.app.timeScale` / `maxDeltaTime` | {@link timeScale} / {@link maxDeltaTime} |
 * | `entity.addComponent('rigidbody' / 'collision', …)` | {@link physics}`.addBody(object, { shape, … })` |
 * | `entity.rigidbody`            | {@link physics}`.getBody(object)` |
 * | `app.systems.rigidbody.raycastFirst / gravity / dynamicsWorld` | {@link physics}`.raycastFirst / gravity / dynamicsWorld` |
 *
 * Applications that already own a renderer and a loop keep using
 * {@link SplatEngine} directly; nothing here is required.
 *
 * ```ts
 * const scene = await Scene.create(canvas, { fov: 70, bgColor: { r: 0.05, g: 0.06, b: 0.08, a: 1 } });
 * const hero = await Character.load(scene, '/assets/hero.vsplat');
 * await Animation.loadGlb(scene, '/assets/idle.glb', 'idle');
 * hero.playAnimation('idle', { loop: true });
 * scene.on('update', (dt) => { … });
 * scene.start();
 * ```
 *
 * @group Scene
 */
export declare class Scene extends SplatEngine {
    /** The canvas the renderer draws into. */
    readonly canvas: HTMLCanvasElement;
    /**
     * The three.js renderer: a `THREE.WebGLRenderer`, or a `WebGPURenderer`
     * when {@link backendName} is `'webgpu'`.
     */
    readonly renderer: WebGLRenderer;
    /** Which backend {@link renderer} runs on. */
    readonly backendName: RenderBackend;
    /** The three.js scene everything is drawn from. {@link contentRoot} is in it. */
    readonly threeScene: ThreeScene;
    /** The scene camera. */
    camera: PerspectiveCamera;
    /** Ambient light for meshes added to {@link threeScene}. Splats are not lit by it. */
    readonly ambientLight: AmbientLight;
    /** The post-processing chain. Empty until an effect is added. */
    readonly postfx: PostFX;
    /** Rigid-body physics, when the scene was created with {@link CreateSceneOptions.physics}. */
    readonly physics: PhysicsWorld | null;
    /** True when the scene was created with a see-through background (`bgColor.a < 1`). */
    readonly transparent: boolean;
    /** Frames per second cap; `0` for none. Read every frame. */
    maxFps: number;
    /**
     * Speed of time for the loop {@link start} runs: each frame's step is
     * multiplied by it before physics, the characters and every listener see
     * it. `0` freezes the game while it keeps drawing; `0.5` is half speed.
     * PlayCanvas's `app.timeScale`. Default `1`. A {@link tick} called by hand
     * takes its `dt` as given.
     */
    timeScale: number;
    /**
     * Longest step, in seconds, the loop {@link start} runs takes in one frame,
     * before {@link timeScale}, so a frame after a stall does not fling bodies.
     * PlayCanvas's `app.maxDeltaTime`. Default `0.1`.
     */
    maxDeltaTime: number;
    /**
     * When `'update'` listeners run relative to the characters:
     * - `'characters-first'` (the default): every character advances, then
     *   every listener runs. A listener reads this frame's poses.
     * - `'registration'`: characters and listeners run in the order they were
     *   added, as in the PlayCanvas build, where each character is an
     *   `app.on('update')` handler of its own. A listener added before a
     *   character runs before it, so a pose it sets is used this frame.
     *
     * A character added back with `enableAutoUpdate` / `setActive(true)` moves
     * to the end, as in the PlayCanvas build. Set at {@link Scene.create}.
     */
    readonly updateOrder: SceneUpdateOrder;
    private readonly _listeners;
    /** Listener → the wrapper {@link once} registered for it, per event. */
    private readonly _onceWrappers;
    private _running;
    private _suspended;
    /**
     * Refresh the scene's world matrices once per {@link render}, not once per
     * pass. three.js walks the whole scene to do that at the start of every
     * `renderer.render` - the relight's proxy passes, a game's own passes, then
     * the frame - and between those nothing has moved. With this on, the first
     * walk of a frame stands for the rest: `threeScene.matrixWorldAutoUpdate` is
     * off from that walk to the end of the frame, which also reaches a stand-in
     * scene that copies the flag, and an explicit
     * `threeScene.updateMatrixWorld()` in that span does nothing.
     *
     * The condition: a `preRender` listener that moves an object after the
     * first pass of the frame has drawn (after a relight's own listener, say)
     * calls {@link invalidateMatrices}, or updates that object's matrices
     * itself; otherwise the move shows a frame late. {@link auditMatrices}
     * finds such a listener. Off by default
     * ({@link CreateSceneOptions.matricesOncePerFrame}).
     */
    matricesOncePerFrame: boolean;
    /**
     * Debug. With {@link matricesOncePerFrame}, redo each skipped walk and
     * count, in {@link matrixStats}`.stale`, the objects it would have moved -
     * what the skip left a frame behind. Costs more than the walks it checks.
     */
    auditMatrices: boolean;
    /** Since the scene was made: scene walks done, walks skipped, and under {@link auditMatrices} the skips checked (`audited`: 0 means nothing was checked) and the objects they left stale, by name. */
    readonly matrixStats: {
        walks: number;
        skipped: number;
        audited: number;
        stale: number;
        staleNames: Record<string, number>;
    };
    private _frameMatrices;
    private _walk;
    private _autoUpdateWas;
    /** With {@link matricesOncePerFrame}: something moved after this frame's walk, so the next pass walks again. */
    invalidateMatrices(): void;
    /**
     * Bring the world matrices up to date if this frame has not yet. The
     * engine's own passes call it before they draw. @internal
     */
    refreshMatrices(): void;
    private _auditSkippedWalk;
    private _lastTime;
    private _lastFrameTime;
    private _maxPixelRatio;
    private _explicitSize;
    private readonly _resizeObserver;
    private readonly _clearDisplay;
    private readonly _clearLinear;
    private readonly _clearAlpha;
    /** @internal Use {@link Scene.create}. */
    constructor(canvas: HTMLCanvasElement, renderer: WebGLRenderer, backendName: RenderBackend, physics: PhysicsWorld | null, opts: CreateSceneOptions);
    /**
     * Create a renderer on `canvas` and return a ready scene. Call
     * {@link start} to begin rendering.
     */
    static create(canvas: HTMLCanvasElement, opts?: CreateSceneOptions): Promise<Scene>;
    private static _createWithPhysics;
    /** Cap on the drawing buffer's device pixel ratio. */
    get maxPixelRatio(): number;
    set maxPixelRatio(ratio: number);
    /** Drawing-buffer width in pixels. */
    get width(): number;
    /** Drawing-buffer height in pixels. */
    get height(): number;
    /**
     * Set the drawing buffer to exactly `width` x `height` pixels, whatever the
     * canvas's CSS size and the pixel ratio. Holds until {@link maxPixelRatio}
     * is set again.
     */
    setResolution(width: number, height: number): void;
    private _fitToCanvas;
    private _applySize;
    /**
     * Run `fn` every frame. `'update'` runs after physics, and after or among
     * the characters as {@link updateOrder} says; `'postUpdate'` after every
     * `'update'` listener and character; `'preRender'` / `'postRender'` around
     * the draw. `dt` is in seconds.
     * @returns A function that removes the listener.
     */
    on(event: SceneEvent, fn: (dt: number) => void): () => void;
    /**
     * Run `fn` on the next frame only. {@link off} with the same `fn` cancels
     * it, as for {@link on}.
     * @returns A function that removes the listener.
     */
    once(event: SceneEvent, fn: (dt: number) => void): () => void;
    /** Remove a listener added with {@link on} or {@link once}. */
    off(event: SceneEvent, fn: (dt: number) => void): void;
    private _remove;
    /** Start the render loop. */
    start(): void;
    /** Stop the render loop. {@link start} resumes it. */
    stop(): void;
    /** Pause rendering while updates keep ticking; resuming draws again. */
    setSuspended(suspended: boolean): void;
    private _loop;
    /**
     * Advance and draw one frame by hand: physics, characters and the
     * `'update'` listeners (in {@link updateOrder}), then the render. The loop
     * {@link start} runs calls this with its step clamped to
     * {@link maxDeltaTime} and scaled by {@link timeScale}.
     */
    tick(dt: number): void;
    /** Draw one frame with the current state, through the post-processing chain. */
    render(dt?: number): void;
    /**
     * Switch the renderer's clear colour between the background as display
     * colour (drawing to the canvas) and as a linear value (drawing into a
     * {@link CameraFrame}'s target). @internal
     */
    useLinearClearColor(linear: boolean): void;
    /** The camera's built-in tone mapping, bloom, grading and vignette, created on first call. */
    getOrCreateCameraFrame(): CameraFrame;
    /** The {@link CameraFrame}, or `null` before {@link getOrCreateCameraFrame}. */
    get cameraFrame(): CameraFrame | null;
    /** Drop the {@link CameraFrame} and its effects. */
    destroyCameraFrame(): void;
    /**
     * Stop the loop, release the renderer and its context, and stop observing
     * the canvas. Characters and environments are not destroyed for you.
     */
    destroy(): void;
}
/**
 * Thrown when an asset finishes loading onto a scene that has already been
 * destroyed. The same class as {@link EngineDisposedError}, under the
 * PlayCanvas build's name.
 *
 * @group Scene
 */
export declare const SceneDestroyedError: typeof EngineDisposedError;
export {};
