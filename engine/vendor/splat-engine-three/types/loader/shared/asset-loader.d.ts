/**
 * Splat files by URL, whatever their format: fetched, decoded, packed.
 *
 * The three.js counterpart of the PlayCanvas build's `loadSplatAsset`. There
 * it returns a PlayCanvas asset for the caller to mount on a `gsplat` entity;
 * here it returns a {@link Splat} for the caller to add to a scene, and the
 * decoded data behind it is a {@link SplatSource} any number of splats can be
 * built from.
 */
import type { SplatEngine } from '../../engine';
import { Splat } from '../../splat/splat';
import type { SplatSource } from '../../splat/splat';
/** The splat formats {@link loadSplatSource} reads, as told by the file name. */
type SplatFormat = 'ply' | 'spz' | 'sog' | 'sog-meta';
/** File name of `url`, without directory or query string. */
export declare function fileNameOf(url: string): string;
/** The format a file name says, or `null` for one this package does not read. */
export declare function splatFormatOf(filename: string): SplatFormat | null;
/**
 * Share one decode among every load of the same file, for a game that spawns
 * many of one model. Off by default: each load decodes its own copy. Affects
 * loads after the call; turning it off releases what it holds.
 *
 * Decoded data is held until sharing is turned off: it is not reference
 * counted, so a game that cycles through many distinct files should leave
 * this off.
 *
 * @group Loaders
 */
export declare function setShareSplatResources(enabled: boolean): void;
/**
 * `decode()`, or - with {@link setShareSplatResources} on - the result of an
 * earlier `decode()` for the same `kind` of load of the same file. The result
 * must be treated as read-only by everything that receives it.
 * @internal
 */
export declare function sharedDecode<T>(kind: string, url: string, decode: () => Promise<T>): Promise<T>;
/**
 * Decode a splat file already in memory. `filename` names the format; an
 * unbundled SOG (`meta.json`) cannot be read this way, since its images are
 * separate files.
 *
 * @throws If the format is not one this package reads, or the bytes are not that format.
 * @group Loaders
 */
export declare function decodeSplatFile(data: ArrayBuffer, filename: string): Promise<SplatSource>;
/**
 * Fetch and decode a splat file: `.ply` (uncompressed 3D Gaussian Splatting,
 * or PlayCanvas's `.compressed.ply`), `.spz` (versions 1-4), `.sog`, or an
 * unbundled SOG's `meta.json`.
 *
 * The bytes go through the asset cache (`cachedFetch`). With
 * {@link setShareSplatResources} on, repeated loads of one file share one decode.
 *
 * @param filename - Names the format when the URL does not (a signed CDN URL). Default: the URL's file name.
 * @group Loaders
 */
export declare function loadSplatSource(url: string, filename?: string): Promise<SplatSource>;
/**
 * {@link loadSplatSource} without the sharing: always a fresh fetch and
 * decode, for a caller that manages the lifetime of what it loads.
 * @internal
 */
export declare function fetchSplatSource(url: string, filename?: string): Promise<SplatSource>;
/**
 * Load a Gaussian-splat file as an unparented {@link Splat}: add its
 * `object3D` to a scene, or to a character's bone, yourself.
 *
 * The PlayCanvas build's `loadSplatAsset`, which returns an asset to mount on
 * a `gsplat` entity; the splat is that mounted thing. See
 * {@link loadSplatSource} for the formats and {@link setShareSplatResources}
 * for loading one model many times.
 *
 * @param filename - Names the format when the URL does not (a signed CDN URL). Default: the URL's file name.
 * @throws {EngineDisposedError} If `engine` is disposed before or while the file loads.
 *
 * @example
 * ```ts
 * const prop = await loadSplatAsset(engine, '/assets/crate.spz');
 * prop.object3D.position.set(1, 0, 0);
 * scene.add(prop.object3D);
 * ```
 *
 * @group Loaders
 */
export declare function loadSplatAsset(engine: SplatEngine, url: string, filename?: string): Promise<Splat>;
export {};
