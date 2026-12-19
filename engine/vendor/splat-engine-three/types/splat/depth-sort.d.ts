/**
 * Back-to-front depth ordering for splats: a counting sort over quantised
 * distance along the view direction.
 *
 * The same routine runs in two places. Skinned characters are small and move
 * every frame, so they sort synchronously on the main thread and never show a
 * stale order. Environments are large and only need a new order when the camera
 * moves, so they sort in a worker ({@link AsyncDepthSorter}) and keep drawing
 * the previous order until the new one lands.
 */
/**
 * Range of `dot(p, dir)` over an axis-aligned box - the projection of the box
 * onto the view direction.
 */
export declare function projectBoundsOnDirection(min: ArrayLike<number>, max: ArrayLike<number>, dx: number, dy: number, dz: number): {
    depthMin: number;
    depthMax: number;
};
/** Synchronous sorter with its own scratch buffers. One per splat. */
export declare class DepthSorter {
    private readonly _scratch;
    /**
     * @param count - How many splats take part. With `subset`, the length of
     * the prefix of it to use; without, the splats are `[0, count)`.
     * @param subset - Splat indices to sort, for a count LOD. See
     * {@link Splat.setCountLod}.
     */
    sort(centers: Float32Array, count: number, dx: number, dy: number, dz: number, depthMin: number, depthMax: number, order: Uint32Array, subset?: Uint32Array | null): void;
    /**
     * Sort from depths that were skinned on their own (`Splat.skinDepths`)
     * rather than from centres. `count` and `subset` mean what they do in
     * {@link DepthSorter.sort}.
     */
    sortDepths(depths: Float32Array, count: number, depthMin: number, depthMax: number, order: Uint32Array, subset?: Uint32Array | null): void;
}
export interface SortRequest {
    dx: number;
    dy: number;
    dz: number;
    depthMin: number;
    depthMax: number;
    /**
     * How many splats to order, for a count LOD. Defaults to all of them; with
     * a subset set, the length of the prefix of it to use.
     */
    count?: number;
}
/**
 * Worker-backed sorter for static splats.
 *
 * At most one sort is in flight. A request made while the worker is busy
 * replaces any earlier pending one, so a fast-moving camera never queues work
 * it no longer wants. A single order buffer is transferred to the worker and
 * back, never copied.
 *
 * The worker is built from a Blob of this module's own sort routine, so there
 * is no second file for a bundler to lose.
 */
export declare class AsyncDepthSorter {
    private _worker;
    private _pending;
    /** The order buffer, when it is on this side of the worker boundary. */
    private _order;
    /**
     * @param centers - Flat `[x,y,z] * count`. Copied into the worker once.
     * @param onSorted - Called with each finished order and how many of its
     * entries are current. The array is only valid for the duration of the call
     * - it goes back to the worker on the next request - so copy out of it
     * before returning.
     */
    constructor(centers: Float32Array, count: number, onSorted: (order: Uint32Array, count: number) => void);
    /**
     * Give the worker the importance ordering a count LOD selects from. Sent
     * once and kept there, like the centres; after this a request carries only
     * how many of its entries to use.
     */
    setSubset(subset: Uint32Array): void;
    /** True while a sort is running in the worker. */
    get busy(): boolean;
    request(req: SortRequest): void;
    dispose(): void;
}
