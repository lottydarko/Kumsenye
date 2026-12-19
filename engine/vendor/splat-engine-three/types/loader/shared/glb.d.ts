import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
/**
 * Use `loader` for {@link loadGlbFromUrl} - one configured with a
 * `DRACOLoader`, `KTX2Loader` or `MeshoptDecoder` for GLBs that need them.
 *
 * @group Loaders
 */
export declare function setGlbLoader(loader: GLTFLoader): void;
/** Callback form of {@link loadGlbFromUrl}: `(error message, null)` or `(null, gltf)`. */
export type GlbCallback = (err: string | null, gltf: GLTF | null) => void;
/**
 * Load a `.glb` through the engine's asset cache (so it is served from the
 * persistent cache like characters and clips) and parse it with three.js's
 * `GLTFLoader`. Add `gltf.scene` to your scene, or clone it per use.
 *
 * The PlayCanvas build's `loadGlbFromUrl(app, url, callback)` handed back a
 * container asset; this resolves the parsed `GLTF`. That call shape still
 * works - the leading argument is accepted and not needed - and so does the
 * callback, alongside the returned promise.
 *
 * @example
 * ```ts
 * const gltf = await loadGlbFromUrl('/assets/sword.glb');
 * character.object3D.add(gltf.scene);
 * ```
 *
 * @group Loaders
 */
export declare function loadGlbFromUrl(url: string, callback?: GlbCallback): Promise<GLTF>;
export declare function loadGlbFromUrl(host: unknown, url: string, callback?: GlbCallback): Promise<GLTF>;
