import type { Mesh } from 'three';
import type { SplatEngine } from '../../engine';
import type { SplatBackend, SplatRenderImpl } from '../backend';
import type { Splat } from '../splat';
/**
 * Splat rendering for `THREE.WebGLRenderer`: GLSL ES 3.00, WebGL2.
 *
 * Splats are skinned and projected in the vertex stage. The depth sort runs on
 * the CPU - synchronously for skinned characters, in a worker for static
 * environments - which is what makes this backend's cost scale with the
 * number of animated characters.
 *
 * @group Engine
 */
export declare class WebGLSplatBackend implements SplatBackend {
    createImpl(host: Mesh, splat: Splat, engine: SplatEngine, asyncSort: boolean): SplatRenderImpl;
}
