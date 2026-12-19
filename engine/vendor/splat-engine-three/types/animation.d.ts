import type { SplatEngine } from './engine';
/**
 * A frame-aligned event attached to an {@link Animation}. Events are fired by
 * {@link AnimationPlayer} as `animTime` crosses each `frame`, dispatched
 * through {@link Armature.onAnimEvent} / {@link Character.onAnimEvent}.
 *
 * The engine treats `name` and `payload` as opaque - games define their own
 * vocabulary (e.g. `'footstep'`, `'hit-impact'`, `'screen-shake'`) and route
 * via the listener.
 *
 * @group Characters & Animation
 */
export interface AnimationEvent {
    /** Frame index (integer, `0 .. numFrames-1`). */
    frame: number;
    /** Game-defined event name. */
    name: string;
    /** Optional game-defined payload, opaque to the engine. */
    payload?: unknown;
}
/**
 * How {@link Animation.load} reads a clip, for clips converted from FBX.
 *
 * - `referenceFrameMode: 'first-frame'`: frame 0 is an import reference pose,
 *   not part of the motion. Each bone plays only its delta from frame 0, on
 *   top of the target rig's rest pose (or `referenceBaseAnimation`'s first
 *   frame when given, e.g. an idle clip). Implies `rigidBones`.
 * - `rigidBones`: strip shear and non-uniform scale from every bone matrix
 *   before taking its rotation, and keep bone scale at 1. FBX conversion can
 *   leave both in the 3x3 basis; splat skinning expects rigid bones.
 *
 * All default off: a clip loaded without options plays exactly as before.
 */
export interface AnimationLoadOptions {
    referenceFrameMode?: 'first-frame';
    referenceBaseAnimation?: Animation;
    rigidBones?: boolean;
}
/**
 * One bone's keys inside a {@link SkeletalStore}, ascending by frame. Flat
 * arrays because a clip can hold ~135k keys. Read-only: cached copies of a
 * clip share them.
 * @internal
 */
export interface SkeletalKeyframeEntry {
    /** Frame per key. `length` is the key count. */
    frames: Float32Array;
    /** `[x,y,z]` per key. */
    positions: Float32Array;
    /** `[x,y,z,w]` per key. */
    rotations: Float32Array;
    /** `[x,y,z]` per key. */
    scales: Float32Array;
}
/**
 * Per-bone keys of an {@link Animation}: read from a GLB, or converted from
 * `.anim` matrices by {@link convertSkeletalAnimation}. Playback reads these,
 * not `data`.
 *
 * @internal
 */
export interface SkeletalStore {
    keyframes: Map<number, SkeletalKeyframeEntry>;
    manualBones: Set<number>;
    source: string;
}
/**
 * Reset the root bone (bone 0) to identity rotation in every frame of a
 * `.anim` matrix block, keeping its translation. Exported for tests.
 *
 * A `.anim` does not state a facing on its root: the engine reset the root's
 * rotation every frame until the rig clamp started keeping it (so a MetaHuman
 * GLB's constant 180° root yaw could survive), and `.anim` clips were authored
 * against that reset. Some library clips carry a stray constant 90° there
 * (`idle_relax`, `walk_forward_relax`, `idle2`) that used to be discarded, and
 * would now turn the character 90°. Dropping it here keeps every `.anim`
 * playing as it always has; a GLB clip's root yaw is untouched.
 */
export declare function clearAnimRootRotation(data: Float32Array, numFrames: number, numBones: number): void;
/**
 * Parsed skeletal animation data.
 *
 * An `Animation` is the deserialized form of one clip, whatever it was
 * authored as: per-bone position, rotation and scale keys. Once registered on
 * an engine under a name, characters can play it via
 * {@link Character.playAnimation} / {@link Character.crossfadeTo}.
 *
 * The primary entry point is {@link Animation.loadGlb}, which fetches a
 * MetaHuman GLB, parses and registers it in one call. For custom fetch
 * pipelines, use {@link Animation.fromGlb} on an already-fetched
 * `ArrayBuffer`, then {@link Animation#register} to attach it to the engine.
 * The `.anim` container is still read, by {@link Animation.load} and
 * {@link Animation.parse}.
 *
 * @group Characters & Animation
 */
export declare class Animation {
    /** Column-major bone matrices (translation at `[12..14]`, the layout
     *  `THREE.Matrix4.elements` uses), length `numFrames * numBones * 16`.
     *  Empty for a GLB clip and once registered. */
    data: Float32Array;
    /** Number of animation frames. */
    numFrames: number;
    /** Number of bones per frame. */
    numBones: number;
    /** Optional sparse keyframe indices. If present, frames between keyframes are interpolated. */
    keyframeFrames?: number[];
    /**
     * Per bone: `1` if this clip drives the bone's translation, `0` if the bone
     * must keep the armature's own rest translation.
     *
     * A constant translation track is not motion - it is the source rig's bone
     * length. Applied to a character whose skeleton differs, it silently replaces
     * that character's bone lengths mid-clip while the bind pose keeps the
     * originals, which compresses the skin. Both readers are built with that in
     * mind and set a `0` for every bone whose translation holds still, judged from
     * the decoded data: {@link Animation.fromGlb} per channel, {@link Animation.parse}
     * across the per-frame matrices. `undefined` means every bone genuinely
     * translates, and every bone drives its own translation.
     *
     * Set once, at parse time, and never mutated afterwards. Playback caches
     * keyframes per `Animation` object, so a mask that could change would go stale
     * inside them. `filterAnimationForArmature` remaps rather than edits, onto a
     * new `Animation` that is its own cache key.
     *
     * Consumed by `buildArmatureKeyframes`, which zeroes the position delta for
     * masked bones so `fromRestRelative` yields `pose.position = restPosition`.
     */
    translationMask?: Uint8Array;
    /**
     * Frame-aligned events fired as `animTime` advances. Set by
     * {@link Animation.parse} from the `.anim` header's optional `events` array,
     * or assigned directly by game code before {@link Animation.register}.
     */
    events?: AnimationEvent[];
    /**
     * Treat frame 0 as an import reference pose and apply only each bone's
     * motion delta from it on top of the target rig's rest pose. Set from the
     * `.anim` header's `referenceFrameMode`, or by {@link Animation.load}'s
     * options; must be set before {@link Animation#register}.
     */
    referenceFrameMode?: 'first-frame';
    /** The target neutral pose used when `referenceFrameMode` is set (its frame 0 per bone). */
    referenceBaseAnimation?: Animation;
    /** Strip shear/scale from bone matrices on conversion (see {@link AnimationLoadOptions}). */
    rigidBones?: boolean;
    /** The clip's own name, where its file gave one. Not the name it is registered under. */
    name: string;
    /** Frames per second the clip was authored at. `30` unless the file says otherwise. */
    frameRate: number;
    /** The name of the most recent {@link Animation.register}, if any. */
    registeredName?: string;
    private _registeredIn;
    /** Length in seconds at the authored frame rate. */
    get duration(): number;
    /** @internal Set by convertSkeletalAnimation on first registration. */
    skeletalConverted: boolean;
    /** @internal Per-bone keyframe cache produced by convertSkeletalAnimation. */
    skeletalStore?: SkeletalStore;
    /** @internal Per-target-bone-count cache of `filterAnimationForArmature` outputs. */
    filteredForBones?: Map<number, Animation>;
    constructor(data: Float32Array, numFrames: number, numBones: number, keyframeFrames?: number[]);
    /**
     * Parse an in-memory `.anim` buffer.
     *
     * Accepts both v2 (float32) and v3 (float16) data encodings. Use this when
     * fetching through a custom pipeline; pair with {@link Animation#register}
     * to make the result playable. Otherwise prefer {@link Animation.load}, the
     * fetching wrapper around this one. For a MetaHuman GLB, the current
     * container, the pair is {@link Animation.fromGlb} / {@link Animation.loadGlb}.
     *
     * Also derives {@link Animation#translationMask} from the decoded matrices, so
     * bones whose translation never moves keep the *target* character's bone
     * lengths instead of the source rig's.
     *
     * @throws If the header is missing, malformed, or not of type `skeletal_animation`.
     */
    static parse(buffer: ArrayBuffer): Animation;
    /**
     * Parse an in-memory *MetaHuman GLB* - a glTF 2.0 binary holding a bone
     * hierarchy and one animation clip, carrying no real geometry (as produced
     * by the offline MetaHuman GLB exporter).
     *
     * Reads the clip's parent-local TRS into the same per-bone keys a `.anim`
     * is converted to, so both play identically. `data` stays empty.
     *
     * `animationName` selects a clip by name when the GLB holds more than one;
     * omitted, the first clip is used. Pair with {@link Animation#register} to
     * make the result playable, or use {@link Animation.loadGlb}.
     *
     * @throws If the container is not GLB 2.0, or the clip does not supply a
     * translation and a rotation channel for every bone on one shared timeline.
     */
    static fromGlb(buffer: ArrayBuffer, animationName?: string): Animation;
    /**
     * {@link Animation.fromGlb} without the frame-rate warning: the clip's own
     * rate is recorded on {@link Animation.frameRate} for a caller that applies it.
     * @internal
     */
    static parseGlb(buffer: ArrayBuffer, animationName?: string): Animation;
    /**
     * Fetch, parse, and register a `.anim` file on the engine under `name`.
     * Loaded keys are shared read-only; metadata and registration
     * are local to the returned Animation. Use `parse` for editable source poses.
     *
     * After this resolves, characters can play it via
     * `character.playAnimation(name)` / `character.crossfadeTo(name)`.
     *
     * @throws If the network request fails or the file is not a valid animation.
     * @example
     * ```ts
     * await Animation.load(engine, '/assets/idle.anim', 'idle');
     * character.playAnimation('idle', { loop: true });
     * ```
     * `options` reads a clip converted from FBX (see {@link AnimationLoadOptions}).
     */
    static load(engine: SplatEngine, url: string, name: string, options?: AnimationLoadOptions): Promise<Animation>;
    /**
     * A clip loaded with {@link AnimationLoadOptions} gets its own unconverted
     * copy: `register` converts it against the engine's rig, which a reference
     * pose needs, and its keys differ from the shared plain conversion.
     */
    private static _withConversionOptions;
    /**
     * Fetch, parse, and register a MetaHuman GLB on the engine under `name`.
     * The GLB counterpart of {@link Animation.load}.
     * Like `load`, returns a local wrapper over shared read-only keys.
     * Use `fromGlb` directly when an unshared copy is needed.
     *
     * `animationName` selects a clip inside the GLB by name; omitted, the first
     * clip is used. After this resolves, characters can play it via
     * `character.playAnimation(name)` / `character.crossfadeTo(name)` - the
     * source format is invisible from that point on.
     *
     * @throws If the network request fails or the GLB is not a valid armature clip.
     * @example
     * ```ts
     * await Animation.loadGlb(engine, '/assets/metahuman_full.glb', 'walk');
     * character.playAnimation('walk', { loop: true });
     * ```
     */
    static loadGlb(engine: SplatEngine, url: string, name: string, animationName?: string): Promise<Animation>;
    /** Start downloading now; a later `load` of the same URL reuses the bytes. */
    static prefetch(url: string): void;
    private static readonly _convertedLimit;
    private static _convertedCache;
    private static _convertedLoading;
    private static _loadConverted;
    /**
     * Process-wide ArrayBuffer cache for .anim URLs. Each `SplatEngine` still
     * gets its own `Animation` wrapper; converted source data is shared by the
     * bounded cache above. Avoids re-downloading the same
     * idle/walk clips every time the app swaps one engine for another.
     */
    private static _bufferCache;
    private static _bufferLoading;
    private static _fetchBuffer;
    /**
     * Convert the animation data against the engine's skeleton library and
     * register it under `name` so characters can play it.
     *
     * Must be called before {@link Character.playAnimation} / {@link Character.crossfadeTo}
     * reference this animation.
     */
    register(engine: SplatEngine, name: string): void;
    /**
     * Remove the clip from the engine it is registered with, so it can be
     * garbage-collected once nothing is playing it. A character already playing
     * the clip keeps playing; starting it again registers it afresh.
     */
    dispose(): void;
}
