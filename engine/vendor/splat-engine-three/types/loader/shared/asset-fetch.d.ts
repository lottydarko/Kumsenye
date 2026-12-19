/** Host-supplied transport, e.g. for renewing expiring URLs before a download. */
export type AssetFetch = (url: string, init?: RequestInit) => Promise<Response>;
/**
 * Replace the network transport under the asset cache. A transport that calls
 * the global `fetch` while `installFetchInterceptor` is active reaches the
 * interceptor again and recurses: capture `fetch` before installing it.
 */
export declare function setAssetFetch(fetcher: AssetFetch): void;
/** @internal Called by the fetch interceptor before it replaces `globalThis.fetch`. */
export declare function setPageFetch(fetcher: typeof fetch | null): void;
export declare function fetchAsset(url: string, init?: RequestInit): Promise<Response>;
