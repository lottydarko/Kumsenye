import type { PostFXBackend } from './program';
import { type DeclaredUniform } from './uniforms';
/** The uniforms a PlayCanvas-dialect GLSL fragment declares. @internal */
export declare function glslUniforms(source: string): DeclaredUniform[];
/** Post-process programs for `THREE.WebGLRenderer`. @internal */
export declare const webglPostFXBackend: PostFXBackend;
