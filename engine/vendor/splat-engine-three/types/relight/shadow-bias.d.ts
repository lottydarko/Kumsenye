import { Vector3 } from 'three';
/**
 * The key light's PlayCanvas depth bias, as the proxies take it when they
 * receive its shadow. PlayCanvas offsets every caster's depth by
 * `polygonOffset(f, f)` while it draws the shadow map (`f` from the light's
 * `shadowBias`); the proxies, which are both the casters and the receivers
 * that matter here, take the same offset at the receiving end instead:
 * `f x one shadow texel x tan(angle to the light)`, toward the light. One per
 * {@link SplatRelight}, written as it places its key light and read by that
 * instance's proxy material (WebGL) or key light (WebGPU), so two instances
 * never share a slope.
 * @internal
 */
export interface ProxyShadowBias {
    /** Unit vector toward the key light, world space. */
    readonly toLight: Vector3;
    /** Polygon-offset slope factor times one shadow texel, in world units. 0: none. */
    slope: number;
}
/** A zero bias, pointing straight up. @internal */
export declare function createProxyShadowBias(): ProxyShadowBias;
/**
 * The receiver offset in GLSL: `relightSlopeOffset(worldNormal)` is the
 * world-space shift toward the key light. @internal
 */
export declare const PROXY_SHADOW_BIAS_GLSL = "\nuniform vec3 uRelightToLight;\nuniform float uRelightSlopeBias;\nvec3 relightSlopeOffset(vec3 n) {\n  float c = dot(normalize(n), uRelightToLight);\n  if (c <= 0.0 || uRelightSlopeBias == 0.0) return vec3(0.0);\n  return uRelightToLight * (uRelightSlopeBias * sqrt(max(1.0 - c * c, 0.0)) / max(c, 1e-3));\n}\n";
