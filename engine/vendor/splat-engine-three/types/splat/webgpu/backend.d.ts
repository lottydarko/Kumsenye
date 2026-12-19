import type { SplatEngine } from '../../engine';
import type { Mesh } from 'three/webgpu';
import type { SplatBackend, SplatRenderImpl } from '../backend';
import type { Splat } from '../splat';
/**
 * Splat rendering for `WebGPURenderer` (`three/webgpu`), running on WebGPU.
 *
 * Skinning, projection and the depth sort all run in compute shaders, so the
 * CPU does no per-splat work: adding an animated character costs a pose
 * evaluation and a palette upload, not a pass over its splats.
 *
 * Importing `@viggle/splat-engine-three/webgpu` registers this backend, and
 * splats then use it whenever a `WebGPURenderer` draws them; there is nothing
 * to construct or pass.
 *
 * Requires the renderer's WebGPU backend. `WebGPURenderer`'s WebGL2 fallback
 * (`forceWebGL`, or a browser without WebGPU) has no compute shaders; use
 * `THREE.WebGLRenderer` there instead.
 *
 * @group Engine
 */
export declare class WebGPUSplatBackend implements SplatBackend {
    private readonly _lighting;
    createImpl(host: Mesh, splat: Splat, engine: SplatEngine): SplatRenderImpl;
}
