import { Loader } from 'three';
import type { LoadingManager } from 'three';
import { SplatEngine } from '../engine';
import type { SplatMesh } from '../splat/splat-mesh';
/**
 * Loads a SOG Gaussian-splat scene - a `.sog` bundle, or an unbundled
 * `meta.json` with its WebP images beside it, as splat-transform writes
 * either - as a static {@link SplatMesh}, the way {@link SplatPLYLoader}
 * loads a `.ply`.
 *
 * ```ts
 * const room = await new SplatSOGLoader().loadAsync('/assets/room.sog');
 * scene.add(room);
 *
 * // Unbundled: the images are fetched from beside the meta.json.
 * const hall = await new SplatSOGLoader().setPath('/assets/hall/').loadAsync('meta.json');
 * ```
 *
 * Every file is fetched through a `FileLoader`, so the `LoadingManager`
 * (including its URL modifier), base path, request headers and credentials
 * mode apply to the images of an unbundled scene as well. The images decode
 * in a worker. Higher SH bands (`shN`) are not fetched: splats here are lit
 * by their DC colour. The mesh is given `renderOrder = -1` so it draws before
 * characters, as {@link SplatPLYLoader}'s is.
 *
 * SOG stores the axes splat-transform wrote and none are changed here; turn
 * a Y-down capture upright with `mesh.rotation.x = Math.PI`.
 *
 * @group Loaders
 */
export declare class SplatSOGLoader extends Loader<SplatMesh> {
    /**
     * The engine loaded meshes belong to: the lights they respond to. Leave
     * unset to use {@link SplatEngine.shared}.
     */
    engine: SplatEngine | null;
    constructor(manager?: LoadingManager);
    setEngine(engine: SplatEngine | null): this;
    /**
     * Decode a `.sog` bundle already in memory. `name` labels the mesh; for a
     * loaded file it is the file's base name. An unbundled `meta.json` cannot
     * be parsed this way, since its images are separate files: {@link load} it.
     */
    parseAsync(data: ArrayBuffer, name?: string): Promise<SplatMesh>;
    load(url: string, onLoad: (result: SplatMesh) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void): void;
    private _loadMeta;
    /** A `FileLoader` carrying this loader's manager, headers and credentials mode. */
    private _fileLoader;
    private _toMesh;
}
