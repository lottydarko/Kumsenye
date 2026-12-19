import type { IUniform } from 'three';
/**
 * Values the colour hook can read, as TSL nodes. See {@link SplatColorModifier.tsl}.
 *
 * @group Splats
 */
export interface SplatColorModifierInputs {
    /** World-space centre of the splat, skinned. `vec3`. */
    center: unknown;
    /** Model-space centre, skinned (and cut), before the object's own transform. `vec3`. */
    modelCenter: unknown;
    /** Model-space centre in the rest pose, as stored in the file. `vec3`. */
    restCenter: unknown;
    /** Index of the splat in its cloud. `uint`. */
    splatIndex: unknown;
    /** The colour the engine computed: rgb, and alpha before the gaussian falloff. `vec4`. */
    color: unknown;
    /** One uniform node per {@link SplatColorModifier.uniforms} entry, by the same name. */
    uniforms: Record<string, unknown>;
}
/**
 * A per-splat colour hook that runs after the engine's own colour work -
 * lighting, tint, relight, grade, reveal, opacity - and can change any of it.
 *
 * The three.js counterpart of the PlayCanvas build's work-buffer modifier
 * (`setWorkBufferModifier` with `WORK_BUFFER_MODIFIER_GLSL/WGSL`): instead of
 * splicing into the engine's shader source, a game supplies one function per
 * backend and the engine calls it.
 *
 * Give `glsl` for `THREE.WebGLRenderer`, and `wgsl` or `tsl` for
 * `WebGPURenderer`. A splat drawn by a renderer whose source is missing
 * renders as if no hook were set.
 *
 * ```ts
 * const fade = { uFade: { value: 1 } };
 * character.setColorModifier({
 *   uniforms: fade,
 *   glsl: `void modifySplatColor(vec3 center, vec3 modelCenter, vec3 restCenter, uint splatIndex, inout vec4 color) {
 *     color.a *= uFade;
 *   }`,
 *   wgsl: `fn modifySplatColor(center: vec3f, modelCenter: vec3f, restCenter: vec3f, splatIndex: u32,
 *                              color: vec4f, uFade: f32) -> vec4f {
 *     return vec4f(color.rgb, color.a * uFade);
 *   }`,
 * });
 * fade.uFade.value = 0.5; // takes effect next frame
 * ```
 *
 * @group Splats
 */
export interface SplatColorModifier {
    /**
     * Uniforms the hook reads, by name. Change `.value` at any time; the
     * objects are bound by reference. Values may be numbers or three.js
     * `Vector2/3/4`, `Color`, `Matrix3/4`.
     */
    uniforms?: Record<string, IUniform>;
    /**
     * GLSL ES 3.00 source defining
     * `void modifySplatColor(vec3 center, vec3 modelCenter, vec3 restCenter, uint splatIndex, inout vec4 color)`.
     * May define helpers. Each uniform is declared for you with the GLSL type
     * matching its value; do not redeclare it.
     */
    glsl?: string;
    /**
     * WGSL source defining
     * `fn modifySplatColor(center: vec3f, modelCenter: vec3f, restCenter: vec3f, splatIndex: u32, color: vec4f, ...) -> vec4f`,
     * with one further parameter per uniform, named after it. Used when `tsl`
     * is not given.
     */
    wgsl?: string;
    /** A TSL builder returning the new colour (`vec4`). Takes precedence over `wgsl`. */
    tsl?: (inputs: SplatColorModifierInputs) => unknown;
}
/** GLSL type of a uniform value, for the declarations generated around a hook. @internal */
export declare function glslTypeOf(value: unknown): string;
/** The GLSL a hook contributes to the vertex stage: declarations, then its source. @internal */
export declare function colorModifierGLSL(modifier: SplatColorModifier): string;
