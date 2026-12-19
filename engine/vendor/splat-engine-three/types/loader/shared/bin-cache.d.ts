declare function cacheKeyFor(url: string): string;
/**
 * Delete expired entries and index the rest, so {@link cachedFetch} can start
 * an uncached download without waiting on a Cache API lookup. Call once when
 * the page is idle, before the first load; later calls share the first run.
 * Resolves to the number of entries removed.
 */
declare function indexAssetCache(): Promise<number>;
/**
 * The fetch the engine downloads asset bytes with (`.bin` / `.vsplat`
 * bundles, `.spz` / `.ply` splats, VFX sprite sheets). By default it is the
 * engine's persistent Cache API layer (`engineCachedFetch` above); a host that
 * installs its own with {@link setBinFetch} gets that instead.
 */
declare function cachedFetch(url: string, init?: RequestInit): Promise<Response>;
/**
 * Install the fetch the engine uses for asset bytes, in place of its own
 * Cache API layer: for a host with its own caching stack. Call once at boot, before any asset loads. Pass `null`
 * to go back to the engine's own.
 */
declare function setBinFetch(fetchImpl: ((url: string) => Promise<Response>) | null): void;
/**
 * Route every cacheable asset request made with `fetch` or `XMLHttpRequest`,
 * including PlayCanvas's own (LOD octree chunks, textures, GLBs), through the
 * persistent Cache API layer. Opt-in and global: it replaces
 * `globalThis.fetch` and patches `XMLHttpRequest`. Requests for other URLs
 * pass through untouched. A routed request keeps its headers, credentials
 * mode and abort signal. Call once at boot; safe to call again.
 * {@link uninstallFetchInterceptor} puts both back.
 */
declare function installFetchInterceptor(): void;
/** Undo {@link installFetchInterceptor}: restore `fetch` and `XMLHttpRequest`. No-op when not installed. */
declare function uninstallFetchInterceptor(): void;
/**
 * Whether a URL is in the persistent cache (and not expired), without
 * fetching it. False for URLs the cache never stores, or with no Cache API.
 */
declare function isCached(url: string): Promise<boolean>;
/**
 * Former name of {@link indexAssetCache}, kept for compatibility: it
 * still deletes expired entries and resolves to how many it removed.
 *
 * @deprecated Use {@link indexAssetCache}.
 */
declare const evictExpired: typeof indexAssetCache;
export { cacheKeyFor, cachedFetch, evictExpired, indexAssetCache, installFetchInterceptor, isCached, setBinFetch, uninstallFetchInterceptor, };
