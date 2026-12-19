import { Loader } from 'three';
import type { LoadingManager } from 'three';
import { SplatEngine } from '../engine';
import type { SplatMesh } from '../splat/splat-mesh';
/**
 * Loads an `.spz` Gaussian-splat capture (versions 1 to 4) as a static
 * {@link SplatMesh}, the way {@link SplatPLYLoader} loads a `.ply`.
 *
 * ```ts
 * const field = await new SplatSPZLoader().loadAsync('/assets/field.spz');
 * scene.add(field);
 * ```
 *
 * The file decodes and packs in a worker; version 4's zstd streams are
 * inflated on the calling thread first, since no browser offers zstd to
 * script. The mesh is given `renderOrder = -1` so it draws before characters,
 * as {@link SplatPLYLoader}'s is.
 *
 * SPZ stores no coordinate convention of its own and none is applied here:
 * the splats come out in the file's axes, as the PlayCanvas build reads them.
 *
 * @group Loaders
 */
export declare class SplatSPZLoader extends Loader<SplatMesh> {
    /**
     * The engine loaded meshes belong to: the lights they respond to. Leave
     * unset to use {@link SplatEngine.shared}.
     */
    engine: SplatEngine | null;
    constructor(manager?: LoadingManager);
    setEngine(engine: SplatEngine | null): this;
    /** Decode bytes already in memory. `name` labels the mesh; for a loaded file it is the file's base name. */
    parseAsync(data: ArrayBuffer, name?: string): Promise<SplatMesh>;
    load(url: string, onLoad: (result: SplatMesh) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void): void;
}
