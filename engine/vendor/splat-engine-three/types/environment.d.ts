import type { Object3D } from 'three';
import type { SplatEngine } from './engine';
import { Splat } from './splat/splat';
/** @group Environment */
export interface LoadEnvironmentOptions {
    /** Object name. Default: basename of the URL. */
    name?: string;
    /** World position. Default: origin. */
    position?: {
        x: number;
        y: number;
        z: number;
    };
    /** Euler angles in degrees. Default: no rotation. */
    rotation?: {
        x: number;
        y: number;
        z: number;
    };
    /** Uniform scale. Default: 1. */
    scale?: number;
    /** Explicit filename for extension detection on URLs without one. */
    filename?: string;
}
/** @group Environment */
export interface LoadLodBundleOptions {
    /** Object name. Default: `'lod_environment'`. */
    name?: string;
    /** World position. Default: origin. */
    position?: {
        x: number;
        y: number;
        z: number;
    };
    /**
     * Authored euler angles in degrees. The loader stacks the bundle's
     * RDF-to-Y-up correction (+180 degrees about X) on top: pass the same
     * rotation you would give {@link Environment.load} for the monolithic splat.
     */
    rotation?: {
        x: number;
        y: number;
        z: number;
    };
    /** Uniform scale. Default: 1. */
    scale?: number;
    /**
     * Camera distance (world units) of the first LOD transition. Level `i`
     * takes over from `lodBaseDistance * lodMultiplier^(i-1)`. Default: 8.
     */
    lodBaseDistance?: number;
    /** Geometric ratio between successive LOD distance thresholds. Default: 3. */
    lodMultiplier?: number;
    /**
     * Longest the bundle stays pinned to its coarsest level waiting for it to
     * stream in (a stalled chunk), in ms. Counted from the first
     * {@link SplatEngine.update}, not from load, and pushed back while chunks
     * are still arriving. Default: 8000.
     */
    coarseTimeoutMs?: number;
    /**
     * Pin the whole bundle to one LOD level instead of switching by distance,
     * for editor and debug previews. 0 is the finest; values outside the
     * bundle's range are clamped.
     */
    fixedLodLevel?: number;
}
/**
 * Gaussian-splat environment loaded into an engine: one splat file, or a
 * streaming LOD bundle.
 *
 * A static, unskinned splat that responds to the engine's lighting registry
 * (sun + sky + point lights). Its depth sort runs in a worker and only when
 * the view direction changes, so a large scene costs nothing while the camera
 * is still.
 *
 * Construct via {@link Environment.load} or {@link Environment.loadLodBundle} -
 * the constructor is internal.
 *
 * @group Environment
 */
export declare class Environment {
    /**
     * The three.js object for the environment. Transform it like any other.
     * For a single file it is the {@link SplatMesh} itself; for a LOD bundle, a
     * group whose child is whichever splat holds the levels drawn now.
     */
    readonly object3D: Object3D;
    /**
     * Resolves once the coarsest LOD level has streamed in and the full LOD
     * range is open (or the stall guard gave up waiting), one frame after that
     * frame was drawn. Already resolved for an environment without LOD levels.
     * For a gate that needs the map visible first ("put the player in").
     *
     * Frames here are {@link SplatEngine.update} calls: a bundle streams only
     * while the engine is being updated.
     */
    readonly coarseReady: Promise<void>;
    private readonly _splat;
    private readonly _lod;
    private constructor();
    /**
     * The splat that draws the environment - for render options, tint and
     * grade. For a LOD bundle, the one drawing it now: replaced as levels
     * change, with the options set on it carried over to its successor, and
     * empty until the first chunks have arrived.
     */
    get splat(): Splat;
    /** {@link object3D} under the PlayCanvas build's name. Hide it with `visible`, not `enabled`. */
    get entity(): Object3D;
    /**
     * Fetch, decode and add an environment splat.
     *
     * Reads 3D Gaussian Splatting `.ply` (uncompressed, or PlayCanvas's
     * `.compressed.ply`), `.spz` (versions 1 to 4), and SOG (a `.sog` bundle or
     * an unbundled `meta.json`). The format is
     * told by the file name: pass `filename` when the URL does not end in one.
     * `.spz` and SOG decode in a worker.
     *
     * @param url - Location of the splat file.
     * @throws {EngineDisposedError} If `engine` is disposed before or while the file loads.
     */
    static load(engine: SplatEngine, url: string, opts?: LoadEnvironmentOptions): Promise<Environment>;
    /**
     * Load a streaming LOD bundle - a `lod-meta.json` octree manifest over SOG
     * chunks, as splat-transform writes it - and add it to the engine.
     *
     * Unlike {@link load}, the splats are not one file: each octree leaf picks
     * a detail level by its distance from {@link SplatEngine.camera} every
     * {@link SplatEngine.update}, and the chunks those levels live in are
     * fetched as they are needed. The promise resolves once the manifest is in;
     * streaming then proceeds in the background, coarsest level first, the full
     * range opening once it is drawn (see {@link coarseReady}). Without a
     * camera the bundle stays at its coarsest level.
     *
     * @param url - Location of the `lod-meta.json`. Chunk paths in it are relative to it.
     * @throws {EngineDisposedError} If `engine` is disposed before or while the manifest loads.
     */
    static loadLodBundle(engine: SplatEngine, url: string, opts?: LoadLodBundleOptions): Promise<Environment>;
    /** Remove the environment and release its GPU resources. A LOD bundle stops streaming. */
    destroy(): void;
}
