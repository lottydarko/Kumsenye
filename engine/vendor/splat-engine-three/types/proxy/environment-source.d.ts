/**
 * Environment -> {@link ProxyMeshInput}.
 *
 * Reads the splat that draws the environment: its rest centres and alphas,
 * with no network and no decompress. For a monolithic capture that is the
 * whole capture. For a streaming LOD bundle it is whatever the bundle had
 * streamed in when the proxy was first built - the PlayCanvas build instead
 * fetches one chosen level's chunk files itself, which this port's bundle
 * loader does not expose yet.
 *
 * Positions come out in the environment object's LOCAL space - the proxy is
 * parented to that object, so any authored transform applies to it exactly as
 * it applies to the splats. No skinning.
 *
 * Internal. `SplatRelight` is the consumer.
 */
import { Matrix4 } from 'three';
import type { Environment } from '../environment';
import type { ProxyMeshInput } from './voxelizer';
/** What {@link proxyInputFromEnvironment} read, and from where. */
export interface EnvironmentProxySource {
    input: ProxyMeshInput;
    /** LOD level read, `null` for a monolithic capture. `0` is the finest. */
    lodLevel: number | null;
    /** Levels the capture has; `1` for a monolithic capture. */
    lodLevels: number;
    /** Milliseconds from the call to the input being ready. */
    loadMs: number;
}
/**
 * The largest axis scale of a local-to-world matrix - what turns a voxel size
 * in world metres into the local units the proxy is built in.
 */
export declare function maxAxisScale(localToWorld: Matrix4): number;
/**
 * Read an environment's splat centres and alphas, in its local space. `null`
 * while a LOD bundle has not streamed anything in yet.
 */
export declare function proxyInputFromEnvironment(env: Environment): EnvironmentProxySource | null;
