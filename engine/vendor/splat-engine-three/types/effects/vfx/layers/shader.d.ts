/**
 * Generic data-driven shader layer.
 *
 * Unlike the other layer types, this one carries its shader code *in the
 * layer JSON*. That makes it the substrate for fully data-driven VFX: a tool
 * authors a fragment shader per effect and it renders without any new
 * TypeScript - the program is just serialized data.
 *
 * The renderer supplies:
 *   - one of three meshes (`billboard` camera-facing quad, flat `quad`, `sphere`)
 *   - a default vertex stage per geometry, so most effects only need a
 *     fragment shader
 *   - standard uniforms every frame: uProgress (0..1 lifecycle), uTime
 *     (seconds), uDuration, uOpacity, plus any custom uniforms declared in
 *     `layer.uniforms`
 *
 * Under WebGLRenderer the layer runs `fragmentGLSL` (and `vertexGLSL`):
 * GLSL ES 1.00 as the PlayCanvas build takes it (attribute / varying /
 * gl_FragColor, PlayCanvas's `vertex_*` attribute and `matrix_*` uniform
 * names), so shaders authored for that build run unchanged. Under
 * WebGPURenderer it runs `fragmentWGSL`, a WGSL function whose parameters
 * are picked by name from the same inputs; that needs the
 * `@viggle/splat-engine-three/webgpu` entry point. A layer without the code
 * for the renderer drawing it is skipped with a warning.
 *
 * The fragment output is written as-is, with no colour-space conversion -
 * the PlayCanvas build's ShaderMaterial behaviour.
 */
import { Mesh } from 'three';
import type { BufferGeometry, Camera, Material } from 'three';
import type { CurvePoint, VfxLayerBase } from '../data-types';
import type { VfxLayerBuildContext, VfxLayerInstance, VfxLayerRenderer } from '../layer-renderer';
/** @group Effects */
export type VfxShaderGeometry = 'billboard' | 'quad' | 'sphere';
/**
 * A custom uniform: float | vec2 | vec3 | vec4.
 *
 * @group Effects
 */
export interface VfxShaderUniform {
    value: number | number[];
}
/**
 * A mesh drawn with shader code carried in the layer data.
 *
 * @group Effects
 */
export interface VfxShaderLayer extends VfxLayerBase {
    type: 'shader';
    /** Mesh the shader draws on. billboard = camera-facing quad. */
    geometry: VfxShaderGeometry;
    /** GLSL ES 1.00 fragment shader, used under WebGLRenderer. */
    fragmentGLSL?: string;
    /** Optional GLSL ES 1.00 vertex shader. Defaults to the per-geometry one. */
    vertexGLSL?: string;
    /**
     * WGSL fragment function, used under WebGPURenderer. Its parameters are
     * filled by name from `vUv: vec2f`, `vLocalPos`, `vWorldPos`,
     * `vNormal: vec3f`, `uTime`, `uProgress`, `uDuration`, `uOpacity: f32` and
     * the custom uniforms; it returns the `vec4f` colour. See
     * {@link DEFAULT_SHADER_FRAGMENT_WGSL}.
     */
    fragmentWGSL?: string;
    /** Custom uniforms, keyed by shader name (must be declared in the shader). */
    uniforms?: Record<string, VfxShaderUniform>;
    /** Global opacity multiplier exposed to the shader as `uOpacity`. */
    opacity: number;
    opacityKeys?: CurvePoint[];
    scaleKeys?: CurvePoint[];
    blendMode: 'additive' | 'alpha';
    depthTest: boolean;
    depthWrite: boolean;
    /** false → double-sided, recommended for transparent FX. */
    cullFace: boolean;
    scale: number;
    positionOffset: [number, number, number];
    rotation: [number, number, number];
}
/**
 * Starter fragment shader (soft additive radial glow on a billboard that fades
 * out over the layer lifetime). Exported so editors/generators can seed a new
 * shader layer and use it as a canonical example.
 *
 * @group Effects
 */
export declare const DEFAULT_SHADER_FRAGMENT = "precision highp float;\nvarying vec2 vUv;\nuniform float uProgress;   // 0..1 over the layer's lifetime\nuniform float uOpacity;    // multiply final alpha by this\nuniform vec3 uColor;       // custom uniform (see \"uniforms\" below)\nvoid main() {\n    vec2 p = vUv * 2.0 - 1.0;          // -1..1\n    float d = length(p);\n    float glow = pow(smoothstep(1.0, 0.0, d), 2.0);\n    float fade = 1.0 - uProgress;       // fade out as the effect ends\n    float alpha = glow * fade * uOpacity;\n    gl_FragColor = vec4(uColor * glow * 3.0, alpha);\n}";
/**
 * {@link DEFAULT_SHADER_FRAGMENT} as the WGSL function `fragmentWGSL` takes.
 *
 * @group Effects
 */
export declare const DEFAULT_SHADER_FRAGMENT_WGSL = "fn main(vUv: vec2f, uProgress: f32, uOpacity: f32, uColor: vec3f) -> vec4f {\n    let p = vUv * 2.0 - 1.0;\n    let d = length(p);\n    let glow = pow(1.0 - smoothstep(0.0, 1.0, d), 2.0);\n    let fade = 1.0 - uProgress;\n    let alpha = glow * fade * uOpacity;\n    return vec4f(uColor * glow * 3.0, alpha);\n}";
/** The mesh a shader layer draws on, from the shared cache. */
export declare function shaderLayerGeometry(geometry: VfxShaderGeometry): BufferGeometry;
/**
 * Compile a shader layer's GLSL on `renderer`'s WebGL context. Returns a
 * human-readable error, or null when both stages compile - and null on any
 * renderer that is not a `WebGLRenderer`, where nothing is checked.
 *
 * @group Effects
 */
export declare function validateShaderGLSL(renderer: unknown, vs: string, fs: string): string | null;
/**
 * A shader layer's material and how to feed it uniforms.
 * @internal
 */
export interface ShaderLayerMaterial {
    readonly material: Material;
    /** Set a standard (`uTime`, …) or custom uniform. */
    set(name: string, value: number | readonly number[]): void;
    /** Per-draw camera state. */
    beforeRender(renderer: unknown, mesh: Mesh, camera: Camera): void;
}
/** @internal */
export type ShaderLayerMaterialFactory = (layer: VfxShaderLayer, geometry: VfxShaderGeometry) => ShaderLayerMaterial;
/**
 * Make the WGSL path available. Called by the
 * `@viggle/splat-engine-three/webgpu` entry point.
 * @internal
 */
export declare function registerShaderLayerWebGPU(factory: ShaderLayerMaterialFactory): void;
/**
 * Renders `shader` layers.
 *
 * @group Effects
 */
export declare class ShaderLayerRenderer implements VfxLayerRenderer<VfxShaderLayer> {
    readonly type = "shader";
    build(layer: VfxShaderLayer, ctx: VfxLayerBuildContext): VfxLayerInstance;
}
