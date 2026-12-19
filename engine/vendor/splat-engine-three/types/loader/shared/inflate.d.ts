/**
 * Inflate `data`, refusing to produce more than `maxBytes`. A size the file
 * declares is only an upper bound a hostile one sets itself, so callers cap
 * it by what a valid file could hold; `capFromHead`, when given, tightens the
 * cap once the first `headBytes` of output are in - a format whose header
 * says how long the rest is. Runs in the decode worker too (see
 * `decode-worker.ts`), so it uses nothing from outside itself.
 */
export declare function inflateCapped(data: Uint8Array, format: 'gzip' | 'deflate-raw', maxBytes: number, headBytes?: number, capFromHead?: ((head: Uint8Array) => number) | null): Promise<Uint8Array>;
