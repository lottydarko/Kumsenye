import { Vector2, Vector3, Vector4 } from 'three';
import type { Texture } from 'three';
/**
 * A value a post-process shader uniform takes: a number, a 2-4 component
 * vector (as a three.js vector or an array), or a texture.
 *
 * @group PostFX
 */
export type PostFXUniformValue = number | ArrayLike<number> | Vector2 | Vector3 | Vector4 | Texture | null;
/**
 * Store `value` in a uniform holder, keeping the holder's vector instance:
 * a WebGPU uniform node is bound to it.
 * @internal
 */
export declare function assignUniform(holder: {
    value: unknown;
}, value: PostFXUniformValue): void;
/** The uniforms a shader source declares, by name, with their declared type. @internal */
export interface DeclaredUniform {
    name: string;
    type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4' | 'texture' | 'sampler';
}
/** A zeroed holder value for a uniform of `type`. @internal */
export declare function initialUniformValue(type: DeclaredUniform['type']): unknown;
