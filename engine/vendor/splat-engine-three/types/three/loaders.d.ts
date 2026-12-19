import { Loader } from 'three';
import type { LoadingManager } from 'three';
import { Animation } from '../animation';
import { SplatEngine } from '../engine';
import type { SplatMesh } from '../splat/splat-mesh';
import { SplatCharacter } from './splat-character';
/**
 * Shared plumbing: fetch bytes the three.js way - through a `FileLoader`, so
 * the `LoadingManager`, base path, request headers and credentials mode all
 * apply - then hand them to an asynchronous `parseAsync`.
 */
declare abstract class SplatLoaderBase<T> extends Loader<T> {
    /**
     * The engine loaded objects belong to: the skeleton library, clip registry
     * and lights they share. Leave unset to use {@link SplatEngine.shared}.
     */
    engine: SplatEngine | null;
    constructor(manager?: LoadingManager);
    setEngine(engine: SplatEngine | null): this;
    /** Decode bytes already in memory. `name` labels the result; for a loaded file it is the file's base name. */
    abstract parseAsync(data: ArrayBuffer, name?: string): Promise<T>;
    load(url: string, onLoad: (result: T) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void): void;
    protected get resolvedEngine(): SplatEngine;
}
/**
 * Loads a `.vsplat` character bundle (or a legacy `.bin` one - the container
 * is recognised from the file's own bytes) as a {@link SplatCharacter}.
 *
 * ```ts
 * const character = await new VSplatLoader().loadAsync('/assets/hero.vsplat');
 * scene.add(character);
 * ```
 *
 * @group Loaders
 */
export declare class VSplatLoader extends SplatLoaderBase<SplatCharacter> {
    parseAsync(data: ArrayBuffer, name?: string): Promise<SplatCharacter>;
}
/**
 * Loads an animation clip for {@link SplatCharacter.play}: a MetaHuman-rig
 * `.glb`, or an `.anim` file.
 *
 * ```ts
 * const run = await new SplatClipLoader().loadAsync('/assets/run.glb');
 * character.play(run);
 * ```
 *
 * A clip is not tied to one character; play the same one on as many as you like.
 *
 * @group Loaders
 */
export declare class SplatClipLoader extends SplatLoaderBase<Animation> {
    /** For a `.glb` holding several animations, the one to take. Default: the first. */
    animationName: string | undefined;
    parseAsync(data: ArrayBuffer, name?: string): Promise<Animation>;
}
/**
 * Loads a 3D Gaussian Splatting `.ply` as a static {@link SplatMesh} - an
 * environment, a prop, a scanned object. Reads the uncompressed layout and
 * PlayCanvas's quantised `.compressed.ply` (SuperSplat / splat-transform),
 * told apart by the file's header.
 *
 * ```ts
 * const room = await new SplatPLYLoader().loadAsync('/assets/room.ply');
 * room.rotation.x = Math.PI; // many captures are authored Y-down
 * scene.add(room);
 * ```
 *
 * The mesh is given `renderOrder = -1` so it draws before characters, which
 * then always composite on top of it. Splats do not write depth, so without
 * that a large environment whose origin happens to be nearer the camera would
 * be drawn over a character standing in it.
 *
 * @group Loaders
 */
export declare class SplatPLYLoader extends SplatLoaderBase<SplatMesh> {
    parseAsync(data: ArrayBuffer, name?: string): Promise<SplatMesh>;
}
export {};
