import type { Camera, RenderTarget, Scene as ThreeScene, WebGLRenderer } from 'three';
import type { CameraFrame } from './camera-frame';
/**
 * The GPU half of a {@link CameraFrame}: the linear scene target, the bloom
 * chain and the compose pass, laid out as PlayCanvas's frame lays them out.
 * @internal
 */
export declare class FrameRenderer {
    private readonly _renderer;
    private _scene;
    private _half;
    private readonly _levels;
    private readonly _compose;
    private _prefilter;
    private _down;
    private _up;
    constructor(renderer: WebGLRenderer);
    /** Draw the scene into the linear scene target and return it. */
    renderScene(scene: ThreeScene, camera: Camera, width: number, height: number, samples: number): RenderTarget;
    /** Bloom, grade, tone map, vignette and encode the scene target into `target` (`null`: the canvas). */
    compose(frame: CameraFrame, exposure: number, target: RenderTarget | null): void;
    /**
     * PlayCanvas's bloom: a half-size copy of the scene, `levels` 13-tap
     * downsamples each half the last, then 9-tap upsamples added back up the
     * chain. Returns the top level, a quarter of the scene's size.
     */
    private _bloom;
    /** Free the render targets, keeping the compiled programs for when the frame is back. */
    releaseTargets(): void;
    dispose(): void;
    private _releaseBloom;
}
