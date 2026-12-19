import { RenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import type { PostFXUniformValue } from './uniforms';
/**
 * How a fullscreen shader's output lands on its target.
 * @internal
 */
export type PostFXBlend = 'none' | 'alpha' | 'add';
/**
 * A fullscreen fragment shader, written once per shading language in the
 * dialect PlayCanvas's `QuadRender` takes, so a pass ported from the
 * PlayCanvas build keeps its source:
 *
 * - GLSL: `uniform` declarations, `gl_FragCoord`, `gl_FragColor`,
 *   `texelFetch` / `texture2D`, and `varying vec2 vUv0` (0..1, y up).
 * - WGSL: `var name: texture_2d<f32>;` and `var nameSampler: sampler;` for
 *   textures, `uniform name: type;` read as `uniform.name`, and
 *   `fn fragmentMain(input: FragmentInput) -> FragmentOutput` with
 *   `input.position` (pixel coordinates, y down) and `output.color`. On top
 *   of PlayCanvas's: `input.vUv0` (0..1, y up) and `input.texUv`, the
 *   coordinate that samples a full-target texture the right way up.
 *
 * @internal
 */
export interface PostFXShaderSource {
    /** Cache and debug name. */
    name: string;
    glsl: string;
    wgsl: string;
    blend?: PostFXBlend;
}
/**
 * A compiled {@link PostFXShaderSource}, drawn as one fullscreen triangle.
 * @internal
 */
export interface PostFXProgram {
    /** Set a uniform the source declares. Unknown names are ignored, as PlayCanvas's scope does. */
    set(name: string, value: PostFXUniformValue): void;
    /** Draw into `target` (`null`: the canvas), over what it holds. */
    draw(target: RenderTarget | null): void;
    dispose(): void;
}
/**
 * Compiles {@link PostFXShaderSource}s for one kind of renderer.
 * @internal
 */
export interface PostFXBackend {
    createProgram(renderer: WebGLRenderer, source: PostFXShaderSource): PostFXProgram;
}
/**
 * Make post-processing available under `WebGPURenderer`. Called by the
 * `@viggle/splat-engine-three/webgpu` entry point.
 * @internal
 */
export declare function registerPostFXWebGPUBackend(backend: PostFXBackend): void;
/** @internal */
export declare function postFXBackendFor(renderer: WebGLRenderer): PostFXBackend;
/**
 * What a post-process target stores. `'hdr'` is linear half-float, what the
 * scene renders into; `'ldr'` is 8-bit display-referred colour, what the
 * passes after the frame's compose hand each other.
 * @internal
 */
export interface PostFXTargetOptions {
    format: 'hdr' | 'ldr';
    depth?: boolean;
    samples?: number;
}
/**
 * Keep `current` at `width` x `height` with `samples`, replacing it when the
 * sample count changed (three.js cannot change that in place).
 * @internal
 */
export declare function ensurePostFXTarget(renderer: WebGLRenderer, current: RenderTarget | null, width: number, height: number, opts: PostFXTargetOptions): RenderTarget;
