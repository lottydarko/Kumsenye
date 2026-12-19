import type { Character } from '../../character';
import type { RevealLook } from '../../splat/reveal-look';
/**
 * What {@link playReveal} drives: a splat {@link Character} or a mesh
 * character, on either side of a handoff.
 *
 * @group Characters & Animation
 */
export type RevealTarget = Pick<Character, 'armature' | 'destroyed' | 'setReveal' | 'setRevealLook'>;
/**
 * How {@link playReveal} animates. Times are milliseconds of wall clock, so a
 * reveal keeps its length through dropped frames.
 *
 * @group Characters & Animation
 */
export interface RevealPreset {
    /** Length of a full 0 → 1 sweep. */
    duration: number;
    /** Maps linear progress in [0, 1] to reveal amount in [0, 1]. */
    ease: (t: number) => number;
    /**
     * While any frame takes longer than this, the sweep holds at its start - a
     * character's first frames after loading drop several in a row, and
     * advancing through them would spend the sweep in a few jumps.
     */
    settleFrameMs: number;
    /** Longest the sweep waits for frames to settle. 0 starts at once. */
    settleTimeoutMs: number;
    /** Length {@link RevealRun.speedUp} shortens a full sweep to. */
    interruptedDuration: number;
    /** Applied to both characters when the run starts. Unset keeps their own. */
    look?: RevealLook;
}
/**
 * The engine's default reveal timing.
 *
 * @group Characters & Animation
 */
export declare const DEFAULT_REVEAL_PRESET: Readonly<RevealPreset>;
/**
 * Options for {@link playReveal}.
 *
 * @group Characters & Animation
 */
export interface PlayRevealOptions {
    /** Dissolves on the same clock as the incoming character appears. */
    outgoing?: RevealTarget | null;
    /** Reveal amount to start from, so an interrupted sweep continues. Default 0. */
    from?: number;
    /** Overrides on {@link DEFAULT_REVEAL_PRESET}. */
    preset?: Partial<RevealPreset>;
    /** Called every frame with the incoming character's reveal amount. */
    onProgress?: (amount: number) => void;
}
/**
 * A running {@link playReveal}.
 *
 * @group Characters & Animation
 */
export interface RevealRun {
    /** Resolves true once the sweep completes, false if cancelled first. */
    readonly finished: Promise<boolean>;
    /** The incoming character's current reveal amount. */
    readonly amount: number;
    /** Finish the rest of the sweep at the pace of a `ms` full sweep. */
    speedUp(ms?: number): void;
    /** Stop where it is. Both characters keep their current reveal amount. */
    cancel(): void;
}
/**
 * Reveal `incoming` - a bright front walking its skeleton from feet to head -
 * and, given an `outgoing` character, dissolve that one on the same clock so
 * one character hands off to the next. Runs on the engine's update loop
 * ({@link SplatEngine.update}, which `Scene` calls every frame).
 *
 * The caller keeps ownership: nothing is destroyed or hidden when the run
 * ends. Call {@link Character.prepareReveal} after loading so the first frame
 * of the sweep does not pay the one-time setup.
 *
 * @example
 * ```ts
 * const next = await Character.load(scene, url);
 * next.setReveal(0);
 * const run = playReveal(next, { outgoing: current });
 * if (await run.finished) current.destroy();
 * ```
 *
 * @group Characters & Animation
 */
export declare function playReveal(incoming: RevealTarget, options?: PlayRevealOptions): RevealRun;
