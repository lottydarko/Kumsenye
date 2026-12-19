import type { Scene } from '../../scene';
import type { PostFXFrameConfig, PostFXInstallContext, PostFXPass, PostFXRenderContext } from './postfx';
import type { PostFXUniformValue } from './uniforms';
/**
 * Construction options for a {@link BaseCapturingPass}.
 *
 * @group PostFX
 */
export interface BaseCapturingPassOptions {
    /** Debug and cache name, e.g. `'film-v1'`. */
    readonly shaderName: string;
    /**
     * GLSL fragment for `THREE.WebGLRenderer`, in PlayCanvas's dialect:
     * `uniform sampler2D uSourceTex;`, `gl_FragCoord`, `gl_FragColor`. Read the
     * source with `texelFetch(uSourceTex, ivec2(gl_FragCoord.xy), 0)`.
     */
    readonly fragmentGLSL: string;
    /**
     * WGSL fragment for `WebGPURenderer`, in PlayCanvas's dialect:
     * `var uSourceTex: texture_2d<f32>;`, `uniform name: type;` read as
     * `uniform.name`, `fn fragmentMain(input: FragmentInput) -> FragmentOutput`
     * writing `output.color`. Read the source with
     * `textureLoad(uSourceTex, vec2i(input.position.xy), 0)`. Helper functions
     * may sit above `fragmentMain`, but take uniforms as arguments.
     */
    readonly fragmentWGSL: string;
    /** Kept for PlayCanvas parity: asks for the frame through `sceneDepthMap` instead of `requireFrame`. */
    readonly needsSceneDepth?: boolean;
}
/**
 * Sets a pass's shader uniforms by name, the way PlayCanvas's `ScopeSpace`
 * does: `scope.resolve('uTint').setValue([1, 0.5, 0.5])`.
 *
 * @group PostFX
 */
export interface PostFXUniformScope {
    resolve(name: string): {
        setValue(value: PostFXUniformValue): void;
    };
}
/**
 * Base for a capturing {@link PostFXPass} that is one fullscreen shader: it
 * reads the picture so far as `uSourceTex` and writes the next one. Give it
 * the shader in GLSL and WGSL; the GLSL runs under `THREE.WebGLRenderer`, the
 * WGSL under `WebGPURenderer`. Fragment coordinates and the source texture
 * share an origin on each backend, so sample by pixel coordinate as below and
 * the image comes out the right way up on both.
 *
 * ```ts
 * class TintPass extends BaseCapturingPass {
 *   constructor(private tint = [1, 0.5, 0.5]) {
 *     super({
 *       shaderName: 'tint-v1',
 *       fragmentGLSL: `
 *         uniform sampler2D uSourceTex;
 *         uniform vec3 uTint;
 *         void main() {
 *           vec3 c = texelFetch(uSourceTex, ivec2(gl_FragCoord.xy), 0).rgb;
 *           gl_FragColor = vec4(c * uTint, 1.0);
 *         }`,
 *       fragmentWGSL: `
 *         var uSourceTex: texture_2d<f32>;
 *         uniform uTint: vec3f;
 *         @fragment
 *         fn fragmentMain(input: FragmentInput) -> FragmentOutput {
 *           var output: FragmentOutput;
 *           let c = textureLoad(uSourceTex, vec2i(input.position.xy), 0).rgb;
 *           output.color = vec4f(c * uniform.uTint, 1.0);
 *           return output;
 *         }`,
 *     });
 *   }
 *   protected bindUniforms(scope: PostFXUniformScope): void {
 *     scope.resolve('uTint').setValue(this.tint);
 *   }
 * }
 * scene.postfx.add(new TintPass());
 * ```
 *
 * @group PostFX
 */
export declare abstract class BaseCapturingPass implements PostFXPass {
    readonly capturesScene = true;
    /** The options given at construction. */
    protected readonly options: BaseCapturingPassOptions;
    /** Set from {@link configureFrame} on; kept across uninstall and install. */
    protected _scene: Scene | null;
    private _program;
    private readonly _scope;
    constructor(options: BaseCapturingPassOptions);
    /**
     * Set the shader's own uniforms; `uSourceTex` is already bound. `target` is
     * the output's size in pixels (the canvas's, for the last pass), the way
     * PlayCanvas passes read `device.width` / `device.height`.
     */
    protected bindUniforms(_scope: PostFXUniformScope, _target: {
        width: number;
        height: number;
    }, _ctx: PostFXRenderContext): void;
    /** Size to compose the scene at when this pass is first in the chain. Default: the canvas size. */
    getSceneCaptureSize(width: number, height: number): {
        width: number;
        height: number;
    };
    configureFrame(scene: Scene, config: PostFXFrameConfig): void;
    install(scene: Scene, _ctx: PostFXInstallContext): void;
    uninstall(_scene: Scene): void;
    render(ctx: PostFXRenderContext): void;
}
