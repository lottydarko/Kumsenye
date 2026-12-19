import type { Animation, AnimationEvent } from '../animation';
import { Pose } from './pose';
import type { Skeleton } from './skeleton';
/**
 * Resolves an animation by name and returns an already-filtered/converted
 * {@link Animation}, or `null` if not registered. Lets {@link AnimationPlayer}
 * stay free of `SplatEngine` and `SkeletonLibrary`.
 *
 * @group Characters & Animation
 */
export type AnimationProvider = (name: string) => Animation | null;
/**
 * Options for {@link AnimationPlayer.crossfadeTo}.
 *
 * @group Characters & Animation
 */
export interface CrossfadeOptions {
    /** Blend duration in seconds. Defaults to `defaultCrossfadeDuration`. */
    duration?: number;
    /** Loop the target animation. Default `true`. */
    loop?: boolean;
    /**
     * Preserve the current animation's normalized phase
     * (`animTime / numFrames`) when crossfading. Useful for "style change"
     * crossfades where the new looping animation should start at the same
     * cycle position as the outgoing one (e.g. switching idle variants
     * mid-cycle without a snap). Default `false` - new anim starts at
     * frame 0.
     */
    preserveTime?: boolean;
    /** Keep the outgoing clip moving during the blend. Interrupted blends use the visible pose. */
    continueSource?: boolean;
    /** Ease the blend weight at both ends. Default is linear for existing callers. */
    easing?: 'linear' | 'smoothstep';
}
/**
 * Callback fired when {@link AnimationPlayer.tick} crosses a frame that has
 * one or more {@link AnimationEvent}s on the active animation.
 *
 * @group Characters & Animation
 */
export type AnimEventCallback = (event: AnimationEvent) => void;
/**
 * Skeletal animation state machine. Owns playback state (current animation,
 * time, loop flag, crossfade window) and writes the per-bone target pose into
 * a caller-owned {@link Pose} each `update`.
 *
 * Knows nothing about splats, entities, or bone names. Output is a raw
 * crossfaded pose; rig-convention clamps (pelvis X/Z lock, root-bone clamp,
 * root-motion extraction onto the armature pivot) are the
 * {@link Armature} facade's job.
 *
 * @group Characters & Animation
 */
export declare class AnimationPlayer {
    /** Default crossfade duration when {@link CrossfadeOptions.duration} is omitted. */
    defaultCrossfadeDuration: number;
    /** Frame rate used to convert `dt` (seconds) to frame time. Default `30`. */
    frameRate: number;
    /**
     * Playback-speed multiplier applied to `dt` in {@link tick}. `1` = author
     * speed, `2` = double speed, `0.5` = half. Unlike {@link frameRate} this
     * scales only how fast time advances - the clip's authored frame rate (and
     * thus event-frame mapping) is unchanged. Lets a game tie a locomotion
     * clip's speed to the pivot's actual movement speed. Crossfade blending is
     * deliberately NOT sped up (it runs on real `dt`), so style swaps stay
     * smooth regardless of playback speed.
     */
    playbackSpeed: number;
    private readonly _skeleton;
    private readonly _provider;
    private _active;
    private _animName;
    private _animData;
    private _keyframes;
    private _keyframesReady;
    private _animTime;
    private _loop;
    private _paused;
    private _blendToRest;
    private _crossfadeTime;
    private _crossfadeDuration;
    private readonly _snapshot;
    private _outgoing;
    private _easing;
    private readonly _evalResult;
    private _lastTickFrame;
    private readonly _eventListeners;
    private readonly _tmpPos;
    private readonly _tmpRot;
    private readonly _tmpScale;
    private readonly _tmpSlerpRot;
    private readonly _tmpKeyRot;
    private readonly _tmpToRot;
    private readonly _restIn;
    private readonly _restOut;
    private readonly _splineValues;
    private _bones;
    constructor(opts: {
        skeleton: Skeleton;
        animationProvider: AnimationProvider;
        snapshotPose: Pose;
    });
    /**
     * The bones {@link evaluate} writes, or `null` (the default) for all. Clips
     * convert keyframes for these bones only; the rest keep their last pose.
     */
    set bones(v: Int32Array | null);
    get isPlaying(): boolean;
    get isFinished(): boolean;
    get paused(): boolean;
    set paused(v: boolean);
    get animationTime(): number;
    set animationTime(v: number);
    get animationDuration(): number;
    /**
     * Crossfade alpha in `[0, 1]`. `0` when no crossfade is active or one just
     * started; `1` when the in-progress crossfade has reached its terminal
     * blend. Useful for games that want to gate logic on "the rig has fully
     * committed to the new pose" without reaching into player internals.
     */
    get crossfadeProgress(): number;
    /**
     * Name of the currently-playing animation, or `null` if no animation is
     * active (after {@link AnimationPlayer.stop} with `fadeDuration: 0`, or
     * before the first {@link AnimationPlayer.play}).
     */
    get currentAnimationName(): string | null;
    /**
     * Subscribe to frame-aligned {@link AnimationEvent}s on the currently-
     * playing animation. The callback fires once per crossed frame, after the
     * `tick` advances `animTime`.
     *
     * @returns an unsubscribe handle.
     */
    onAnimEvent(cb: AnimEventCallback): () => void;
    private _dispatchEventsForFrameTransition;
    private _fireEvent;
    /**
     * Start an animation immediately (no crossfade). Restarts from frame 0.
     * Returns `false` if `name` isn't resolvable through the provider.
     */
    play(name: string, opts?: {
        loop?: boolean;
    }): boolean;
    /**
     * Crossfade from `currentPose` to `name` over `opts.duration` seconds. The
     * current pose is captured into the internal snapshot - caller can keep
     * mutating `currentPose` after the call returns.
     */
    crossfadeTo(name: string, currentPose: Pose, opts?: CrossfadeOptions): boolean;
    /**
     * Evaluate the active animation at an explicit `frameTime` into `outPose`,
     * with no crossfade blending, and leave every scrap of playback state exactly
     * as it was - current time, crossfade window, loop flag, event cursor.
     *
     * This is the read-only probe a caller needs to sweep a clip for precompute
     * (foot heights, root paths, a loop-start pose) while it keeps playing.
     * {@link AnimationPlayer.evaluate} cannot serve: it reads the live time and
     * folds in whatever blend is in flight.
     *
     * Returns `false` when nothing is active or keyframes are not ready.
     */
    evaluateAt(frameTime: number, outPose: Pose): boolean;
    /**
     * Snap any active crossfade to its terminal state (alpha = 1, target pose
     * fully applied) on the next {@link AnimationPlayer.evaluate}. No-op if no
     * crossfade is active. Useful when a game scrubs through animation frames
     * for precompute and wants per-frame poses without the blend artefacts of
     * a still-in-progress crossfade.
     */
    endCrossfade(): void;
    /**
     * Stop playback. With `fadeDuration > 0`, snapshots `currentPose` and
     * crossfades back to bind over `fadeDuration` seconds. With `0`, deactivates
     * immediately (the caller is expected to reset the pose to bind).
     */
    stop(currentPose: Pose, fadeDuration?: number): void;
    /**
     * Advance animation time by `dt` seconds. Always cheap - call every frame
     * even for off-screen characters so they resume at the correct frame when
     * the camera pans back. Does **not** write to any `Pose`.
     *
     * Returns `wrapped: true` if `animTime` rolled past the end of a looping
     * animation on this tick. The facade uses that signal to suppress the
     * end-to-start pelvis discontinuity when extracting root motion.
     */
    tick(dt: number): {
        wrapped: boolean;
    };
    /**
     * Evaluate the current pose at the current `animTime` into `outPose`,
     * applying the crossfade blend with the internal snapshot if one is active.
     *
     * Returns `blendToRestComplete: true` once on the tick a previously-
     * scheduled `stop(_, fade > 0)` reaches alpha 1 - the facade uses that to
     * snap pose to bind and reset rootMotion baseline. The result object is
     * reused by the next call; read it before evaluating again.
     *
     * Skip this call when the character is off-screen; `tick` keeps time
     * advancing in the meantime, so the next on-screen frame evaluates straight
     * to the correct pose with no visible pop. Only {@link bones} are written.
     */
    evaluate(outPose: Pose): {
        blendToRestComplete: boolean;
    };
    private _activate;
    private _deactivate;
    private _prepareKeyframes;
    private _evalTargetPose;
    private _evaluateSpline;
    private _applyFromRest;
}
