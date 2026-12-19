import { Group } from 'three';
import type { Object3D } from 'three';
import { Mat4, Quat, Vec3 } from './math';
import type { SplatEngine } from './engine';
import type { AnimEventCallback } from './skeletal/animation-player';
import type { BoneMask } from './skeletal/bone-mask';
import type { BoneScaleInput } from './skeletal/bone-stretch';
import { Pose } from './skeletal/pose';
import { Skeleton } from './skeletal/skeleton';
import type { Splat } from './splat/splat';
import type { ArmatureData } from './types';
/**
 * Distance-based animation-LOD knobs. Used as the engine-wide preset
 * (`SplatEngine.animLodPreset`) and as the per-armature override shape in
 * {@link Armature.setAnimationLod}.
 */
export interface AnimLodPreset {
    /** World-space distance (m) below which the armature animates full rate. */
    nearDist?: number;
    /** World-space distance (m) beyond which `farStride` applies. */
    farDist?: number;
    /** Frames-per-update between `nearDist` and `farDist`. 1 = every frame. */
    nearStride?: number;
    /** Frames-per-update beyond `farDist`. */
    farStride?: number;
}
/**
 * Pluggable override that drives the per-frame pose in place of
 * animation. The Armature has no knowledge of what's on the other end -
 * ragdoll physics, an IK solver, an AI behavior tree's pose output, a
 * network-replicated remote character - they all attach the same way.
 *
 * When `armature.poseProvider` is non-null, the Armature's animation
 * player is **not advanced** that frame; the provider has total control
 * of the pose. The Armature still owns the skinning pipeline (LOD,
 * frustum cull, world-transform composition, GPU palette upload), so a
 * provider only needs to fill `pose`.
 *
 * Implementations: {@link Ragdoll}.
 *
 * @group Characters & Animation
 */
export interface PoseProvider {
    /**
     * Fill `pose` (per-bone TRS in armature-local bone space) for this
     * frame. The Armature runs this between its LOD/frustum gate and the
     * `Skeleton.applyLocal` composition step. To restore animation,
     * detach by setting `armature.poseProvider = null`.
     */
    writePose(pose: Pose, armature: Armature, dt: number): void;
    /**
     * Optional teardown hook fired when the Armature is destroyed (or
     * when a new provider replaces this one). Use to release external
     * resources - e.g. ragdoll physics bodies.
     */
    onDetach?(): void;
}
/**
 * How the armature handles the pelvis X/Z motion extracted from the active
 * animation.
 *
 * - `'off'` - Pelvis X/Z is clamped to bind in bone space. The character
 *   looks "in-place" regardless of whether the underlying clip is
 *   locomotive. The pivot is not touched by animation. **Default.**
 * - `'apply'` - The pivot tracks the pelvis as an absolute offset from a captured
 *   baseline: `object3D.position = baseline + (pelvis_pose − bind)` each
 *   frame. Switching `off → apply` captures the current pivot position as
 *   the baseline; switching `apply → off` snaps the pivot back to the
 *   baseline. Best for toggling-on/off demos and in-place looping animations
 *   (pelvis returns to bind at loop end → no teleport). Locomotive clips
 *   visibly snap at loop wrap; use `'extract'` for those.
 * - `'extract'` - Engine computes the per-frame pelvis Δ
 *   (`pelvis(t) − pelvis(t − dt)`) and accumulates it into an internal
 *   buffer; the caller reads it via {@link Armature.consumeRootMotionDelta}
 *   and feeds it to a motor / physics body / network layer. Unity-style
 *   `OnAnimatorMove` pattern. The engine does **not** write to the pivot in
 *   this mode. Loop wraps and hard `play` calls suppress the resulting
 *   pelvis discontinuity so the next Δ is `0`.
 *
 * In every mode the pelvis bone itself is clamped to bind X/Z in bone space -
 * the motion lives on the pivot (or in the consumed delta), never on the
 * bone.
 *
 * @group Characters & Animation
 */
export type RootMotionMode = 'off' | 'apply' | 'extract';
/**
 * Supplies a corrective pivot translation for one frame. Installed via
 * {@link Armature.rootOffsetProvider} and called once per {@link Armature.update}
 * with the current animation frame time, after the pose is evaluated and before
 * bone transforms are composed - so the offset lands in the same frame's bone
 * matrices with no lag.
 *
 * Return `null` for "no offset this frame". The returned vector is read
 * immediately and not retained, so returning a reused scratch object is fine.
 *
 * @group Characters & Animation
 */
export type RootOffsetProvider = (frameTime: number) => {
    x: number;
    y: number;
    z: number;
} | null;
/**
 * Refines the freshly-evaluated pose in place, once per {@link Armature.update}.
 *
 * Unlike {@link PoseProvider}, which REPLACES animation, a modifier runs on top
 * of it: the player has already written `pose`, overlay layers have already been
 * composed, and the modifier gets the last word before the rig-convention clamps
 * and the world-transform composition. Return nothing - edit `pose` in place.
 *
 * This is the hook for corrections that are a function of the animated pose
 * rather than a replacement for it: an additive limb offset, a loop-seam
 * dissolve, a look-at, a blink. `dt` is the seconds the clip advanced this
 * evaluation (0 for {@link Armature.forcePoseRefresh}). `null` (the default)
 * is no modifier and costs nothing.
 *
 * Deliberately NOT run by {@link Armature.probeBoneWorldPositions}: a probe
 * measures the clip, and a correction derived from a probe that already
 * contained it would feed back into itself.
 *
 * @group Characters & Animation
 */
export type PoseModifier = (pose: Pose, armature: Armature, dt: number) => void;
/**
 * Composition root for one character: holds the three.js pivot object and
 * wires together a {@link Skeleton}, an {@link AnimationPlayer}, a working
 * {@link Pose}, and a {@link SplatSkinning} unit.
 *
 * Thin facade - `playAnimation` / `crossfadeTo` / `stop` / `update` delegate
 * to the underlying modules. The rig-convention rules (pelvis X/Z clamp,
 * pelvis-Y lock, root-bone clamp, root-motion extraction) live here, because
 * they're a *character-setup* concern, not a pose-evaluation concern.
 *
 * Most users won't construct this directly - {@link Character.load} builds
 * one automatically. It's exported for custom pipelines that need direct
 * control over skeletal evaluation.
 *
 * @group Characters & Animation
 */
export declare class Armature {
    /** Pivot object; all linked splats become children of this. */
    object3D: Group;
    /** Rig data (bone count, rest translations/rotations, parents). */
    armatureData: ArmatureData;
    /** Number of bones in the rig. */
    numBones: number;
    private readonly _skeleton;
    /**
     * Cap on how far one {@link update} may advance the clip, in seconds.
     * `Infinity` (the default) tracks the wall clock.
     *
     * PlayCanvas clamps a long frame to `app.maxDeltaTime` (100ms), which a
     * 30fps clip crosses three frames at once - a visible lurch. Cap it across
     * an expected stall, then restore: capping drifts behind real time, which a
     * loop hides but steady-state playback should not.
     */
    maxAnimDt: number;
    /**
     * Corrective per-frame pivot translation, or `null` (the default) for none.
     * See {@link RootOffsetProvider}.
     *
     * The offset composes ON TOP of whatever {@link rootMotionMode} routing
     * produced and is measured from the base position {@link move} last set, so it
     * cannot ratchet: every frame writes an absolute position, never an increment.
     * `move` keeps owning the base placement; the provider only ever nudges.
     *
     * Used by callers that precompute a corrective root path from a clip - ground
     * snap and foot pinning being the obvious ones - and want it applied every
     * frame without fighting the base placement for ownership of the entity.
     */
    rootOffsetProvider: RootOffsetProvider | null;
    /**
     * Per-frame refinement of the animated pose, or `null` (the default) for
     * none. See {@link PoseModifier}.
     */
    poseModifier: PoseModifier | null;
    /**
     * Former name of {@link poseModifier}, kept for compatibility. Same hook, same slot in the frame.
     *
     * @deprecated Use {@link poseModifier}.
     */
    get posePostProcess(): PoseModifier | null;
    set posePostProcess(fn: PoseModifier | null);
    private readonly _currentPose;
    private readonly _snapshotPose;
    private readonly _worldTransforms;
    private _probePose;
    private _revealPrepared;
    private _revealSkeleton;
    private readonly _probeTransforms;
    private _engine;
    private readonly _worldMatrix;
    private _player;
    private _skinning;
    private _provider;
    private readonly _layers;
    private readonly _layerTmpQ;
    private _drivenNodes;
    private _evaluatedBones;
    /** {@link _evaluatedBones} with ancestors, root and pelvis, parents first. */
    private _evaluatedOrder;
    private readonly _nodeTmpV;
    private readonly _nodeTmpQ;
    /**
     * Optional override that drives the pose in place of animation.
     * Setting this to a non-null value skips animation evaluation; the
     * provider has full control of `_currentPose`. Setting back to `null`
     * resumes animation immediately. See {@link PoseProvider}.
     *
     * Replacing the provider (set non-null while another is attached)
     * fires the outgoing provider's `onDetach()` first.
     */
    get poseProvider(): PoseProvider | null;
    set poseProvider(p: PoseProvider | null);
    private _poseProvider;
    private _rootBoneIndex;
    private _pelvisBoneIndex;
    /**
     * When true, {@link update} advances the animation player (so timers,
     * crossfade, and event callbacks still fire) but skips pose evaluation
     * and the skinning push. The previous frame's pose stays on the GPU
     * palette and the splat keeps rendering at its last bone state.
     *
     * Use for dynamic animation LOD - e.g. when fps drops, set true on
     * every other (or every Nth) frame to halve the per-frame skeletal
     * cost. Cleared when fps recovers.
     */
    skipPose: boolean;
    /**
     * When true, {@link update} still pushes bone transforms to the GPU
     * palette (so items, hitboxes, and outlines tracking bones still move
     * correctly) but skips the CPU-side `splat.updatePositions(...)` call
     * that recomputes sort centers from the deformed mesh. The depth-sort
     * order lags one frame behind the visual pose.
     *
     * Use for alternate-frame throttling - `updatePositions` is the heavy
     * call (full center buffer re-upload to the sort worker), and most
     * frames don't visibly need a fresh sort.
     */
    skipPositions: boolean;
    /**
     * Update rate divider. `1` = pose evaluation runs on every {@link update}
     * call (default - one pose update per `engine.update()`).
     * Set to N>1 to advance the animation player every call but only do the
     * heavy pose-eval + skinning push every Nth call.
     *
     * `dt` from skipped frames is accumulated and passed to the next
     * evaluated frame, so animation time stays correct - only the GPU
     * palette refresh rate drops.
     *
     * Typical use: set to `2` on background characters so the per-character
     * armature cost halves while the engine still ticks at 30 Hz.
     */
    updateInterval: number;
    private _updateCounter;
    private _updateAccumDt;
    private _lockPelvisY;
    private _rootMotionMode;
    private _baseLocalPosition;
    private _lastPelvisPos;
    private _hasLastPelvis;
    private _rootMotionAccumDx;
    private _rootMotionAccumDz;
    private readonly _rootMotionTmp;
    private _legacyRootRotation;
    private _lodNearDist;
    private _lodFarDist;
    private _lodNearStride;
    private _lodFarStride;
    private _lodFrameCounter;
    private _sortLodNearDist;
    private _sortLodFarDist;
    private _sortLodNearStride;
    private _sortLodFarStride;
    private _sortLodFrameCounter;
    constructor(name: string, armatureData: ArmatureData);
    /**
     * Drive scene-graph nodes from this armature's pose: a skinned mesh's bones,
     * index-aligned with the rig and listed parents first. Each update writes the
     * bone world transforms onto them, and the armature evaluates whenever nodes
     * are attached - it otherwise poses only while a linked splat is in view.
     * `null` detaches.
     */
    driveNodes(nodes: readonly Object3D[] | null): void;
    /**
     * Pose only these bones (with their ancestors, the root and the pelvis) on
     * each {@link update}; every other bone keeps its last bone matrix and
     * driven-node pose. For a reader of a few bones of a large rig. `null` (the
     * default) poses every bone.
     */
    evaluateOnly(bones: readonly number[] | null): void;
    private _applyEvaluatedBones;
    /**
     * Per-bone inverse bind-pose matrices (bind space to bone-local), for
     * load-time passes over splat weights that need each bone's joint origin in
     * the splats' rest space. Read-only.
     */
    get inverseBindPose(): readonly Mat4[];
    /** Splats currently being driven by this armature. */
    get linkedSplats(): Set<Splat>;
    /**
     * Detach the armature from its engine and remove its pivot object. Splats
     * still linked at the time of destroy are also destroyed so they stop
     * holding GPU resources alive. The armature itself is not safe to
     * reuse after this call.
     *
     * Use {@link Character.destroy} instead if you have the owning
     * {@link Character} - it disposes both the armature and its primary splat.
     */
    destroy(): void;
    /**
     * Attach this armature to an engine. Required before playback. Adds the
     * armature pivot as a child of `engine.contentRoot` and wires up the
     * animation provider + splat skinning.
     */
    addToScene(engine: SplatEngine): void;
    /**
     * Register a {@link Splat} to be driven by this armature.
     *
     * Reparents the splat under the armature's pivot and pushes the current
     * bone transforms so the splat appears in the correct pose immediately.
     */
    linkSplat(splat: Splat): void;
    /**
     * Opt every linked splat into the reveal ahead of time - see
     * {@link Splat.setReveal}. Bakes each splat's feet-to-head distances (about
     * 10 ms per 50k splats on a desktop) and recompiles its shader once, so
     * call it after loading rather than when the reveal starts. Splats linked
     * later are baked as they link.
     */
    prepareReveal(): void;
    /**
     * {@link Splat.bakeReveal} for one splat. The distances depend
     * only on the skeleton, so they are derived once and shared - a character
     * links one splat per LOD plus any variants.
     */
    private _bakeReveal;
    /** This rig's {@link buildRevealSkeleton}, from its bind pose. */
    private _buildRevealSkeleton;
    /**
     * Stop driving the given splat. The splat is not destroyed; it just no
     * longer receives bone transform updates.
     */
    unlinkSplat(splat: Splat): void;
    /**
     * Apply any combination of position, rotation, and scale to the armature
     * pivot. No sort is requested: both renderers see the pivot's world matrix
     * each frame and re-sort when the view direction in the splat's own space
     * has turned, which a translation never does. A request here would re-sort
     * an unchanged pose every frame a game places its character, and under
     * WebGL would read as a second view of the pose and bring back the full
     * centre skin.
     */
    move(position?: Vec3, rotation?: Quat, scale?: Vec3): void;
    /**
     * How pelvis X/Z motion is routed each frame. See {@link RootMotionMode}.
     * Default `'off'`.
     *
     * Transitions are coordinated so toggling is well-behaved:
     *
     *   - `off → apply` captures the current pivot position as the baseline.
     *     The pivot then tracks `baseline + (pelvis − bind)` each frame.
     *   - `apply → off` (or `apply → extract`) snaps the pivot back to the
     *     baseline so the apply-mode offset doesn't leak into the next mode.
     *     This is what prevents the toggle-ratchet bug.
     *   - `* → extract` resets the per-frame Δ tracker so the next Δ is `0`.
     */
    get rootMotionMode(): RootMotionMode;
    set rootMotionMode(m: RootMotionMode);
    /**
     * Convenience boolean alias for {@link rootMotionMode}.
     * `true` ⇔ `'apply'`, `false` ⇔ `'off'`. To use `'extract'`, set
     * {@link rootMotionMode} directly.
     */
    get rootMotion(): boolean;
    set rootMotion(v: boolean);
    /**
     * The entity position root motion applies off - see {@link rootMotionMode}.
     * Set by {@link move}. Read-only; the vector is live.
     */
    get rootMotionBase(): Readonly<Vec3>;
    /**
     * Return the pelvis X/Z delta accumulated since the previous call (or since
     * the armature was created / `rootMotionMode` was changed), and reset the
     * accumulator. The delta is in the pivot's parent space - feed it directly
     * to a motor's velocity input or to a physics body.
     *
     * Returns `{ dx: 0, dz: 0 }` in `'off'` or `'apply'` modes. In `'apply'`
     * mode the delta has already been written to {@link object3D}, so consumers
     * shouldn't read and re-apply it.
     */
    consumeRootMotionDelta(): {
        dx: number;
        dz: number;
    };
    /**
     * When `true`, clamp the pelvis bone's Y translation to bind each frame.
     * Use for in-place idle / gesture captures where vertical bob would push
     * the character out of a tightly-framed thumbnail.
     */
    get lockPelvisY(): boolean;
    set lockPelvisY(v: boolean);
    /**
     * When `true`, the root bone's rotation is pinned to bind each frame and
     * root motion is read straight off the pelvis, as in 0.1.1: a GLB clip whose
     * root carries a yaw (every MetaHuman preset carries 180°) does not turn the
     * character. When `false`, the clip's root rotation is kept and root motion
     * is turned with it, as in the PlayCanvas build 0.3.2.
     *
     * Defaults to the engine's {@link SplatEngine.legacyRootRotation}: `true` on
     * a `SplatEngine`, `false` on a `Scene`. Assign `null` to follow the engine
     * again. `.anim` clips look the same either way; their root rotation is
     * reset at parse.
     *
     * Set it before a clip plays: changed mid-clip under root-motion `'apply'`,
     * the character jumps by twice its current pelvis offset.
     */
    get legacyRootRotation(): boolean;
    set legacyRootRotation(v: boolean | null);
    get isPlaying(): boolean;
    get isFinished(): boolean;
    get paused(): boolean;
    set paused(v: boolean);
    get animationTime(): number;
    set animationTime(v: number);
    get animationDuration(): number;
    /**
     * Crossfade progress in `[0, 1]`. `0` when no crossfade is active; `1`
     * once the active crossfade has fully blended into the target animation.
     */
    get crossfadeProgress(): number;
    get frameRate(): number;
    set frameRate(v: number);
    /** Playback-speed multiplier (`1` = author speed). Scales how fast the
     *  active clip advances without touching its authored frame rate or
     *  crossfade timing. See {@link AnimationPlayer.playbackSpeed}. */
    get playbackSpeed(): number;
    set playbackSpeed(v: number);
    hasAnimation(animName: string): boolean;
    /**
     * Bone names from the attached engine's skeleton library, or an empty array
     * if the armature isn't bound yet. Consumers that need bone-name lookup
     * (bone-tracked colliders, attachments, debug overlays) read from here
     * instead of reaching into private armature state.
     */
    get boneNames(): readonly string[];
    /**
     * Bone names matching THIS armature's rig size. {@link boneNames} always
     * returns the 86-bone std-male list; the 441-bone facial rig has its own
     * name table (`boneNames441`). Name-keyed per-bone features (bone stretch,
     * body-part classification) must use this accessor or they silently
     * misclassify every bone on the large rig.
     */
    get rigBoneNames(): readonly string[];
    /** The engine this armature is attached to, or `null` if not yet attached. */
    get engine(): SplatEngine | null;
    /** The skeleton owned by this armature (rest pose, parents, bind data). */
    get skeleton(): Skeleton;
    /**
     * Live reference to the per-bone world-transform array filled in by
     * the most recent {@link update}. Same Mat4 instances are reused
     * across frames - callers may hold the array reference and re-read,
     * or call {@link getBoneWorldMatrix} for a single bone. Empty until
     * the first update.
     */
    get boneWorldMatrices(): readonly Mat4[];
    /** Index of the pelvis bone (a Mixamo `Hips` counts), or -1 for none. */
    get pelvisBoneIndex(): number;
    /**
     * Sample the world-space POSITION of selected bones at an explicit animation
     * frame time, writing `x, y, z` triples into `out` in the order the indices
     * were given. `out` must hold at least `boneIndices.length * 3` numbers; an
     * out-of-range index writes zeroes.
     *
     * This is the precompute probe. {@link Armature.update} is the wrong tool for
     * sweeping a clip: it advances time, it pushes to linked splats, and it bails
     * out before evaluating anything at all when the character is outside the
     * camera frustum - so an off-screen character cannot be measured through it.
     * This call skips culling and skinning entirely, leaves playback state
     * untouched (time, crossfade, event cursor), and can be run for every frame of
     * a clip back to back.
     *
     * The same rig-convention clamps the live path applies (pelvis X/Z to bind,
     * pelvis-Y lock, root-bone translation / scale clamp) are applied to the
     * probed pose, so sampled positions line up with rendered ones - the clip's
     * root ORIENTATION is preserved in both, so a sweep and the render agree on
     * which way the character faces. Root-motion ROUTING is deliberately
     * not run: probing must not move the entity or feed the extract accumulator.
     * {@link poseModifier} is not run either - see the note on that type.
     *
     * Positions include the pivot's current world transform, so they are in the
     * same world space {@link getBoneWorldMatrix} reports. The pelvis X/Z clamp
     * means what a sweep measures is the clip's IN-PLACE motion, whatever
     * {@link rootMotionMode} is doing to the entity live.
     *
     * Plain numbers cross the boundary on purpose: consumers can sweep a clip
     * without depending on PlayCanvas types.
     *
     * Returns `false` when the armature is not attached to a scene or no animation
     * is active.
     */
    probeBoneWorldPositions(frameTime: number, boneIndices: readonly number[], out: Float32Array | number[]): boolean;
    /**
     * Evaluate the active clip at an explicit frame time into `outPose`, with no
     * crossfade and no playback-state mutation. The pose-level counterpart of
     * {@link probeBoneWorldPositions}: parent-local TRS rather than world
     * positions, for callers that want to blend toward a sampled pose (a loop
     * seam) rather than measure one.
     *
     * The rig-convention clamps are applied, matching what the live path renders.
     * Returns `false` when no animation is active.
     */
    probePose(frameTime: number, outPose: Pose): boolean;
    /**
     * Snap any active crossfade to its terminal state (target pose fully
     * applied) on the next {@link Armature.update}. Useful when scrubbing
     * through animation frames for precompute, where the per-frame pose
     * needs to be the pure animation evaluation without crossfade blend.
     */
    endCrossfade(): void;
    /**
     * Return the world-space transform of bone `boneIdx` as computed by the
     * most recent {@link Armature.update}. Returns a live reference into the
     * armature's internal array - callers must not mutate it; copy first if
     * you need to retain.
     *
     * Returns `null` if `boneIdx` is out of range, or if the bone transform
     * array has not been populated yet (no `update()` has run, or the armature
     * isn't attached to an engine).
     *
     * Used by per-bone attachments - bone-tracked colliders, weapon GLBs
     * mounted to a bone, particle emitters following a bone, etc.
     */
    getBoneWorldMatrix(boneIdx: number): Mat4 | null;
    /**
     * Recompose the bone world-transform array from the current pose and entity
     * transform immediately, bypassing the frustum/LOD gates that {@link update}
     * applies. Use when you need {@link boneWorldMatrices} to reflect a fresh
     * entity transform *right now* even if the armature is off-screen - e.g. after
     * teleporting a character to a spot the camera isn't looking at and then
     * sampling its bones (building a ragdoll, snapping an attachment). No-op if the
     * armature isn't attached to a scene yet.
     */
    refreshBoneTransforms(): void;
    /**
     * Evaluate the playing clip and push the pose to the splats NOW, bypassing
     * every {@link update} throttle (rate divider, frustum gate, animation LOD).
     * Call after reactivating or teleporting a pooled character, so its first
     * visible frame shows the clip instead of the stale pose the throttles left
     * (often the bind pose). The full form of {@link refreshBoneTransforms},
     * which only recomposes the bone matrices from the current pose. Runs the
     * layers and {@link poseModifier} with `dt` 0. No-op with no clip or
     * before the armature has splats.
     */
    forcePoseRefresh(): void;
    /**
     * Name of the currently-playing animation, or `null` if no animation is
     * active. Mirrors {@link AnimationPlayer.currentAnimationName}.
     */
    get currentAnimationName(): string | null;
    /**
     * Subscribe to frame-aligned {@link AnimationEvent}s on the currently-
     * playing animation. Events come from the active animation's
     * {@link Animation.events} array; the engine doesn't interpret `name` or
     * `payload` - games define their own vocabulary and route inside the
     * callback.
     *
     * Listeners are kept across animation switches; one subscription is enough
     * for the armature's lifetime. Returns an unsubscribe handle.
     */
    onAnimEvent(cb: AnimEventCallback): () => void;
    /**
     * Start playing an animation immediately (no crossfade). Restarts from
     * frame 0. Returns `false` if not registered, or if the armature isn't
     * attached to an engine yet.
     *
     * Passing `rootMotion: true` sets {@link rootMotionMode} to `'apply'`;
     * passing `false` sets it to `'off'`. For `'extract'`, set the mode
     * separately and pass `rootMotion: false` (or omit) here - the per-clip
     * flag is just a convenience shortcut for the common case.
     */
    playAnimation(animName: string, rootMotion?: boolean, loop?: boolean): boolean;
    /**
     * Crossfade from the current pose to a new animation over `opts.duration`
     * seconds. Snapshots current bone poses, then blends toward the new
     * animation target. Pelvis motion stays continuous across the blend.
     *
     * `opts.rootMotion` is mapped to {@link rootMotionMode} the same way as
     * {@link playAnimation}.
     */
    crossfadeTo(animName: string, opts?: {
        duration?: number;
        rootMotion?: boolean;
        loop?: boolean;
        preserveTime?: boolean;
        continueSource?: boolean;
        easing?: 'linear' | 'smoothstep';
    }): boolean;
    /**
     * Play `animName` on the named overlay layer, gated to `mask`'s bone set.
     * Layers compose on top of the base animation in {@link update} - for each
     * bone in the mask, the current pose is interpolated toward the overlay's
     * pose by the layer weight.
     *
     * Creates the layer lazily on first use (allocates a per-layer
     * {@link AnimationPlayer} sharing the same skeleton and animation provider
     * as the base). Subsequent calls reuse the same player.
     */
    playLayerAnimation(layerName: string, animName: string, mask: BoneMask, opts?: {
        loop?: boolean;
        crossfade?: number;
        weight?: number;
    }): boolean;
    /** Set the overlay weight for a layer in `[0, 1]`. No-op if the layer doesn't exist. */
    setLayerWeight(layerName: string, weight: number): void;
    /**
     * Pause or resume every active overlay layer. The base animation is
     * controlled separately via {@link paused}. Useful so a single play/pause
     * toggle in an editor or pause menu freezes the whole stack together.
     */
    setAllLayersPaused(paused: boolean): void;
    /**
     * Stop and remove the named layer. With `fadeDuration > 0`, ramps the
     * layer weight to zero over `fadeDuration` seconds before tearing down.
     */
    stopLayer(layerName: string, fadeDuration?: number): void;
    /** Stop with optional crossfade back to rest pose. */
    stop(fadeDuration?: number): void;
    /**
     * Advance animation time by `dt` seconds, evaluate pose, and push bone
     * transforms to linked splats. Called for you by `engine.update()` unless auto-update is detached.
     */
    update(dt: number): void;
    /**
     * Resolve named rig conventions once skeleton library is available.
     * If `boneNames` is present, looks up "root" and any name containing
     * "pelvis" (or a Mixamo-style "Hips"); otherwise falls back to bone index 0
     * as root. The rig's own names win over the scene library's.
     */
    private _resolveRigIndices;
    /**
     * Advance every overlay layer's clock, crossfade and fade-out by `dt`
     * without evaluating. {@link update} does this itself; call it directly
     * when driving the pose with `update(0)` (e.g. an editor scrubbing the base
     * clip), or the layers never move.
     */
    tickLayers(dt: number): void;
    /**
     * Compose overlay layers onto `_currentPose`. Each layer ticks its own
     * player, evaluates a full pose into a scratch buffer, then per masked
     * bone interpolates the current pose toward the overlay by the layer
     * weight. Runs before `_applyRigPostClamps` so pelvis/root clamps stay
     * authoritative.
     */
    private _evaluateLayers;
    /**
     * Apply rig-convention rules to the freshly-evaluated pose:
     *   - root-motion routing - `'apply'` writes `baseline + (pelvis − bind)`
     *     to the pivot; `'extract'` accumulates the per-frame pelvis Δ;
     *     `'off'` does nothing.
     *   - the {@link rootOffsetProvider} correction, composed on top of whatever
     *     routing produced.
     *   - pelvis X/Z clamp to bind in bone space (always - the motion lives on
     *     the pivot / in the consumed delta, not on the bone).
     *   - pelvis-Y lock to bind (when {@link lockPelvisY} is set).
     *   - root-bone translation / scale clamp to bind.
     */
    private _applyRigPostClamps;
    /**
     * Take a horizontal pelvis offset measured in BONE space and return it in the
     * entity's parent space, which is where {@link consumeRootMotionDelta} and the
     * `'apply'` entity write both promise to deliver it.
     *
     * The pelvis is a child of the root bone, so its parent-local X/Z live in the
     * root's frame, not the entity's. Those two frames coincide only while the
     * root's rotation is identity - which used to be guaranteed by the root clamp
     * resetting rotation, and is no longer: a clip whose root carries a yaw (every
     * MetaHuman GLB preset carries a constant 180°) now keeps it, so the offset has
     * to be rotated to stay in the frame the contract names. Rotating by identity
     * is a no-op, so clips whose root is identity - every `.anim`, whose root
     * rotation `Animation.parse` resets - route exactly as before.
     *
     * Y is deliberately dropped on the way in: root motion is a ground-plane
     * concept here, and the caller only ever reads X/Z back out.
     *
     * Returns a reused scratch vector - read it immediately, do not retain.
     */
    private _pelvisOffsetToEntitySpace;
    /**
     * Pelvis X/Z (and optionally Y) plus root-bone clamps - the bone-space half of
     * the rig conventions, with no routing side effects. Shared by the live update
     * and by the probes, which must not move the entity.
     *
     * The root bone is pinned to its bind TRANSLATION and to unit scale, so a clip
     * cannot slide or resize the whole character behind the pelvis clamp's back:
     * root translation would move the character in world space without ever
     * showing up in the pelvis delta that root-motion routing measures, and the
     * "in-place" guarantee this method and the probes advertise would be a lie.
     *
     * Its ROTATION is deliberately left alone. A yaw on the root is orientation,
     * not motion - it is how a clip states which way the character faces, and it
     * is constant for the whole clip in every artifact we ship (all 57 MetaHuman
     * GLB presets carry exactly 180° about Y; a `.anim`'s root is reset to
     * identity at parse, see `clearAnimRootRotation`).
     * Resetting it used to delete that statement and render preset clips facing
     * backwards. What the reset was really protecting - pelvis bone space and
     * entity space agreeing - is kept by {@link _pelvisOffsetToEntitySpace}
     * instead, which is the frame conversion the routing actually needed.
     *
     * Under {@link legacyRootRotation} (a `SplatEngine`'s default) the rotation
     * is still pinned to bind, as in 0.1.1, so existing apps keep their facing.
     */
    private _clampPoseToRigConventions;
    /**
     * Apply runtime bone scaling. Each entry scales a bone's flesh + segment in
     * its own frame - `{ along, width, thickness }` (each defaulting to `1`), or
     * a bare number for uniform scale. e.g. `{ thigh_l: { along: 1.3 }, calf_l:
     * { along: 1.3 } }` → a 1.3× longer left leg; `{ upperarm_l: { width: 1.4,
     * thickness: 1.4 } }` → a beefier arm. Bones not listed stay at `1`. Pass
     * `null` to clear. Works for any bone set (limbs, spine, …); see
     * {@link computeBoneStretch} for the model. Recompute only when factors
     * change - the result is applied every frame by the skeleton + skinning.
     */
    setBoneStretch(factors: Record<string, BoneScaleInput> | null): void;
    /** Push the current pose through skeleton + skinning. Called at link time. */
    private _pushPose;
    /**
     * World transforms onto the driven nodes, parents first so each write reads
     * an already-placed parent. Rotation is taken scale-free; each node keeps its
     * own local scale.
     */
    private _writeDrivenNodes;
    private _cameraFrustum;
    /**
     * The pivot's world matrix in the skeletal core's own matrix type. Refreshes
     * the three.js world matrix first, so a transform set this frame is seen
     * this frame.
     */
    private _worldTransform;
    /**
     * Squared distance from the pivot's world origin to the engine camera, or
     * `null` when the engine has no camera. Drives the distance-LOD bands.
     * @internal
     */
    cameraDistanceSq(): number | null;
    /**
     * Enable / configure distance-based animation LOD for THIS armature.
     * LOD is off by default (full rate); calling this is the opt-in.
     *
     * - **No args**: pull the engine's `animLodPreset` (set via
     *   `SplatEngine.animLodPreset`). If the engine has no preset, fall back to a
     *   built-in default (full rate ≤12 m, every-2nd ≤24 m, every-4th
     *   beyond). Typical gameplay use: set the preset once, then call
     *   `armature.setAnimationLod()` on each throttle-able character.
     * - **Partial opts**: tweak individual knobs on top of current values.
     *
     * `nearDist` / `farDist` are world-space distances (m) from the camera;
     * `nearStride` / `farStride` are frames-per-update in the mid / far
     * bands. A stride of 1 means every frame.
     */
    setAnimationLod(opts?: {
        nearDist?: number;
        farDist?: number;
        nearStride?: number;
        farStride?: number;
    }): void;
    /** Disable LOD throttling - every character animates at full rate
     *  regardless of distance (frustum cull still applies). */
    disableAnimationLod(): void;
    /**
     * Enable / configure distance-based SORT LOD for THIS armature.
     *
     * Throttles only the CPU-side `splat.updatePositions` call (the dominant
     * cost - ~88% of per-character CPU at high counts) without freezing the
     * rendered pose. On throttled frames the GPU palette still uploads, so
     * animation looks correct; only the depth-sort order lags one frame.
     *
     * Composes with {@link setAnimationLod} - when anim LOD throttles a
     * frame, sort LOD is moot for that frame; when anim LOD evaluates, sort
     * LOD can independently decide to skip the positions push.
     *
     * Typical use: tighter near band than anim LOD (e.g. 5–10 m) so even
     * mid-distance characters skip the sort re-upload most frames.
     *
     * - **No args**: enable with a built-in default
     *   (nearDist=5, farDist=15, nearStride=2, farStride=4).
     * - **Partial opts**: tweak individual knobs on top of current values.
     */
    setSortLod(opts?: {
        nearDist?: number;
        farDist?: number;
        nearStride?: number;
        farStride?: number;
    }): void;
    /** Disable sort LOD - every character does the full updatePositions
     *  every frame (still gated by `skipPositions` and anim LOD). */
    disableSortLod(): void;
    /** Frames-per-update for this armature this frame, based on camera
     *  distance. 1 = full rate. Returns 1 when no camera is available so
     *  we never freeze a character due to missing engine state. */
    private _lodStride;
    /** True when sort LOD says "skip the CPU positions re-upload this frame".
     *  Uses the same camera-distance bands shape as anim LOD, but a separate
     *  counter so the two strides don't lock-step. */
    private _sortLodSkipThisFrame;
}
