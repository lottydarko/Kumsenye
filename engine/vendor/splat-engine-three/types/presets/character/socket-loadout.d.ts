/**
 * A character's global socket loadout: socket name → item name. This is the
 * BASE layer, applied across every game, and is whatever map the host serves
 * alongside the character record.
 *
 * @group Characters & Animation
 */
export type SocketLoadout = Record<string, string>;
/**
 * One per-clip socket override, as authored on an animation's `socketItems[]`.
 * Accepts every in-the-wild shape:
 *   • `{ socket, item }`         - replace the socket's item for this clip.
 *   • `{ socket, hide: true }`   - remove the socket's item (canonical form).
 *   • `{ socket, item: null }`   - remove (legacy form).
 *
 * @group Characters & Animation
 */
export interface SocketOverride {
    socket: string;
    /** Item name to place on the socket; `null`/absent (with no explicit item) reads as a removal. */
    item?: string | null;
    /** When true, remove this socket's item for the clip regardless of `item`. */
    hide?: boolean;
}
/**
 * The resolved item to attach to a socket for the current clip - always a
 * concrete item name (removals are already dropped).
 *
 * @group Characters & Animation
 */
export interface ResolvedSocketItem {
    socket: string;
    item: string;
}
/**
 * True when an override entry means "remove this socket" rather than replace it.
 *
 * @group Characters & Animation
 */
export declare function isSocketRemoval(o: SocketOverride): boolean;
/**
 * Merge a character's global base loadout with a clip's per-clip socket
 * overrides, returning the effective set of items to attach while that clip
 * plays. Override wins per socket (replace, or remove via `hide:true`/`item:null`);
 * sockets untouched by the clip keep their base item.
 *
 * Order-independent by socket (one item per socket). Passing `base = null`
 * yields the clip's own items minus any removals - a safe drop-in for a game
 * that has no base loadout yet.
 *
 * @example
 * // base: hat on head; clip swaps in a crown and removes the hat's socket via a helmet
 * mergeSocketLoadout(
 *   { head: 'wizard_hat', back: 'cape' },
 *   [{ socket: 'head', item: 'gold_crown' }, { socket: 'hand_r', item: 'sword' }],
 * )
 * // => [{socket:'head',item:'gold_crown'}, {socket:'back',item:'cape'}, {socket:'hand_r',item:'sword'}]
 *
 * @group Characters & Animation
 */
export declare function mergeSocketLoadout(base: SocketLoadout | null | undefined, overrides: readonly SocketOverride[] | null | undefined): ResolvedSocketItem[];
