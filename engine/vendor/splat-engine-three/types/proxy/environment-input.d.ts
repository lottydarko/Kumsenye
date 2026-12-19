/**
 * The pure half of reading an environment for its proxy: the world-space
 * crop. No three.js and no I/O, so it runs under `node --test`.
 * `environment-source.ts` is the half that touches the splat.
 *
 * The PlayCanvas build also keeps its LOD-bundle slicing here; this port loads
 * monolithic captures only, so that half has nothing to read yet.
 *
 * Internal.
 */
import type { ProxyMeshInput } from './voxelizer';
/**
 * Keep only the splats whose WORLD position is inside `[min, max]`, given the
 * local-to-world matrix of the node the positions are local to. Returns the
 * input itself when nothing is dropped. Pure.
 *
 * Why a crop exists at all: the voxelizer sizes one dense grid to the bounds of
 * everything it is given, and a capture's bounds are set by its floaters, not
 * its floor. A room whose walls span 6 m can carry wisps 20 m out, and the
 * grid ceiling then coarsens the whole room to fit them.
 */
export declare function cropInputToWorldBox(input: ProxyMeshInput, localToWorld: ArrayLike<number>, min: {
    x: number;
    y: number;
    z: number;
}, max: {
    x: number;
    y: number;
    z: number;
}): ProxyMeshInput;
