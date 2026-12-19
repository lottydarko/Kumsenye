import type { DirectionalLight, Material, RenderTarget, Texture, Vector3 } from 'three';
import type { ProxyShadowBias } from './shadow-bias';
/**
 * The renderer-facing half of the relight: the proxy's material, its render
 * targets and the compose pass. Everything else - layers, cameras, lights,
 * skinning, publishing - is plain three.js and shared by both renderers.
 *
 * Two implementations, as with the splat backends: GLSL for
 * `THREE.WebGLRenderer` (the default, `webgl-backend.ts`) and TSL for
 * `WebGPURenderer`, registered by the `/webgpu` entry point so the default
 * entry never loads `three/webgpu`.
 *
 * @internal
 */
export interface RelightBackend {
    /**
     * The material every lighting-receiving proxy is drawn with. Its output
     * contract is what the compose and the splat shader assume, so it is fixed:
     *
     *   rgb = SUM over lights of colour * N.L * attenuation * shadow
     *   a   = 1 (the coverage mask)
     *
     * That is a white lambertian with NO ambient and PlayCanvas's light model:
     * no 1/pi in the diffuse term, and the linear `(range - d) / range` falloff
     * on point and spot lights, where three's own lights fall off by the
     * inverse square with a smooth window. Shadows come from three's own shadow
     * maps, so a light's `castShadow` and `shadow.*` work as they do anywhere.
     * `bias` is the owning relight's key-light bias, where the backend applies
     * it in the material.
     */
    createProxyMaterial(bias: ProxyShadowBias): Material;
    /**
     * A half-float RGBA target, linear-filtered: lighting exceeds 1 and must
     * not clamp, and half rather than full float because some mobile GPUs
     * cannot filter float32.
     *
     * @throws when the renderer cannot render to half float.
     */
    createTarget(renderer: unknown, width: number, height: number, depth: boolean): RenderTarget;
    /** The compose pass. One per {@link RelightPass}. */
    createComposer(): RelightComposer;
    /**
     * Whether the lighting texture's rows run top-down as seen through
     * `uv = ndc * 0.5 + 0.5`, i.e. whether the splat lookup must mirror its
     * row. A property of the renderer, measured rather than reasoned - see
     * {@link RelightPass.flipY}.
     */
    readonly flipY: boolean;
    /**
     * Whether the proxy materials would read `scene.environment`, so the pass
     * must clear it around the proxy render. True under `WebGLRenderer`, which
     * feeds the environment to every Lambert material.
     */
    readonly proxyReadsEnvironment: boolean;
    /**
     * Make `light`'s shadow on the proxies take `bias` (shadow-bias.ts), where
     * the backend does it on the light rather than in the proxy material.
     */
    configureKeyLight(light: DirectionalLight, bias: ProxyShadowBias): void;
}
/** Values the compose reads. See `relight-shaders.ts`. */
export interface RelightComposeParams {
    /** One texel of the proxy targets, in uv. */
    texelX: number;
    texelY: number;
    /** Tent radius over the lighting, in texels. `0` is a single tap. */
    blurRadius: number;
    /** Tent radius over the shadow visibility, in texels. */
    shadowBlurRadius: number;
    /** Ambient added back to the direct light, linear. */
    ambient: Vector3;
}
/**
 * The compose pass: tent-blur the raw proxy renders, un-premultiply by
 * coverage, add the ambient back, and split out the shadow visibility. See
 * `relight-shaders.ts` for the arithmetic.
 *
 * Two draws, one per output, where the PlayCanvas build writes an MRT pair
 * from one: the outputs are half-resolution and the second draw is cheaper
 * than the per-renderer MRT plumbing.
 *
 * @internal
 */
export interface RelightComposer {
    /**
     * Write `lighting` (rgb lighting, a coverage) and `visibility` (r shadow
     * visibility, g coverage) from `lit` and, when there is one, `raw` - the
     * same proxies with every shadow map ignored. Without `raw` the visibility
     * is 1.
     */
    render(renderer: unknown, lit: Texture, raw: Texture | null, lighting: RenderTarget, visibility: RenderTarget, params: RelightComposeParams): void;
    dispose(): void;
}
/**
 * Make the relight available under `WebGPURenderer`. Called by the
 * `@viggle/splat-engine-three/webgpu` entry point.
 * @internal
 */
export declare function registerRelightWebGPUBackend(backend: RelightBackend): void;
/** The WebGPU backend, or `null` before the `/webgpu` entry point has loaded. @internal */
export declare function getRelightWebGPUBackend(): RelightBackend | null;
