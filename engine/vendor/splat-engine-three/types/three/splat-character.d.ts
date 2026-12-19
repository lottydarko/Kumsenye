import { Matrix4, Object3D, Vector3 } from 'three';
import type { ColorRepresentation, Object3DEventMap } from 'three';
import type { Animation } from '../animation';
import type { Armature } from '../armature';
import { Character } from '../character';
import type { SplatEngine } from '../engine';
import type { CharacterBundle } from '../loader/character/load';
import type { BodyRegion, BoneMask } from '../skeletal/bone-mask';
import type { SplatColorModifier } from '../splat/color-modifier';
import type { RevealLook } from '../splat/reveal-look';
import type { Splat } from '../splat/splat';
/**
 * What a clip's horizontal travel does to the character.
 *
 * - `'off'` - the clip plays in place.
 * - `'apply'` - the character's body moves with the clip, beneath
 *   {@link SplatCharacter.position}, which stays where you put it.
 * - `'extract'` - the clip plays in place and its travel is handed to you by
 *   {@link SplatCharacter.consumeRootMotion}, to feed a controller or physics.
 *
 * @group Characters & Animation
 */
export type SplatRootMotion = 'off' | 'apply' | 'extract';
/** @group Characters & Animation */
export interface SplatPlayOptions {
    /** Repeat when the clip ends. Default `true`. */
    loop?: boolean;
}
/** @group Characters & Animation */
export interface SplatCrossFadeOptions extends SplatPlayOptions {
    /** Start the new clip at the same fraction of its length the old one had reached. Default `false`. */
    preserveTime?: boolean;
}
/** @group Characters & Animation */
export interface SplatLayerOptions {
    /** The bones the layer drives, as a named region. Give this or `mask`. */
    region?: BodyRegion;
    /** The bones the layer drives, as an explicit mask. Give this or `region`. */
    mask?: BoneMask;
    /** Repeat when the clip ends. Default `true`. */
    loop?: boolean;
    /** Seconds to blend the layer in. Default `0`. */
    fadeDuration?: number;
    /** How strongly the layer overrides the base pose, 0..1. Default `1`. */
    weight?: number;
}
/**
 * Events a {@link SplatCharacter} dispatches, alongside the usual `Object3D` ones.
 * @group Characters & Animation
 */
export interface SplatCharacterEventMap extends Object3DEventMap {
    /** A non-looping clip reached its last frame. */
    finished: {
        clip: Animation;
    };
    /** A looping clip wrapped around to its start. */
    loop: {
        clip: Animation;
    };
    /** An event authored into the clip was crossed. */
    clipevent: {
        clip: Animation | null;
        name: string;
        frame: number;
        payload?: unknown;
    };
}
/**
 * A gaussian-splat character, as a three.js object.
 *
 * Add it to a scene, move it with `position` / `rotation` / `scale`, and call
 * {@link SplatCharacter.update} once per frame - the role `AnimationMixer.update`
 * plays for a skinned mesh. Create one with {@link VSplatLoader}.
 *
 * ```ts
 * const character = await new VSplatLoader().loadAsync('/assets/hero.vsplat');
 * scene.add(character);
 * character.position.set(1, 0, 0);
 *
 * const run = await new SplatClipLoader().loadAsync('/assets/run.glb');
 * character.play(run);
 *
 * renderer.setAnimationLoop(() => {
 *   character.update(clock.getDelta());
 *   renderer.render(scene, camera);
 * });
 * ```
 *
 * `position` is the model origin. A character in its rest pose stands on it;
 * how closely a clip keeps the feet on it depends on the clip.
 *
 * Animation is driven by this class rather than by `AnimationMixer`: a splat
 * character has no `Bone` hierarchy for a mixer to write to. Clips are
 * {@link Animation} objects from {@link SplatClipLoader}.
 *
 * @group Characters & Animation
 */
export declare class SplatCharacter extends Object3D<SplatCharacterEventMap> {
    /** Type flag, in the three.js manner. */
    readonly isSplatCharacter = true;
    readonly type: string;
    /**
     * The engine-level character this object wraps. Everything not surfaced
     * here - multi-level LOD, variant splats, animation LOD - is reachable
     * through it.
     */
    readonly character: Character;
    private readonly _engine;
    private readonly _bundles;
    private _clip;
    private _loop;
    private _finishedSent;
    private _rootMotion;
    /** Optional world-space floor height. When set, the lowest visible splats
     * are aligned to it after each pose. Useful for dances with no airborne
     * phase; leave null for clips with intentional jumps or flight. */
    groundLockY: number | null;
    private _disposed;
    /**
     * @param bundles - Decoded character bundles, finest level of detail first.
     * They are read, never modified, so clones share them.
     * @internal Use {@link VSplatLoader}.
     */
    constructor(engine: SplatEngine, bundles: CharacterBundle[], name?: string);
    /** The rig: bone names, bone matrices, bone-length scaling. */
    get armature(): Armature;
    /** The splats that draw this character, one per level of detail. */
    get splats(): readonly Splat[];
    /**
     * Advance the animation by `delta` seconds and pose the splats. Call once
     * per frame, before rendering.
     */
    update(delta: number): void;
    /** Start `clip` from its first frame, cutting from whatever was playing. */
    play(clip: Animation, options?: SplatPlayOptions): this;
    /** Blend from the current pose into `clip` over `duration` seconds. */
    crossFadeTo(clip: Animation, duration?: number, options?: SplatCrossFadeOptions): this;
    /** Stop playback and return to the rest pose, blending over `fadeDuration` seconds. */
    stop(fadeDuration?: number): this;
    /**
     * Play `clip` on a named layer that overrides part of the body - an upper
     * body wave over a full-body run, say. Calling it again with the same layer
     * name replaces what that layer plays.
     */
    playLayer(layer: string, clip: Animation, options: SplatLayerOptions): this;
    setLayerWeight(layer: string, weight: number): this;
    stopLayer(layer: string, fadeDuration?: number): this;
    /** The clip the base track is playing, or `null`. */
    get clip(): Animation | null;
    get isPlaying(): boolean;
    get paused(): boolean;
    set paused(value: boolean);
    /** Playback speed multiplier. `1` is the authored speed. */
    get timeScale(): number;
    set timeScale(value: number);
    /** Position in the current clip, in seconds. */
    get time(): number;
    set time(seconds: number);
    /** Length of the current clip in seconds, or `0` when nothing is playing. */
    get duration(): number;
    /** See {@link SplatRootMotion}. Applies to the current clip and every later one. */
    get rootMotion(): SplatRootMotion;
    set rootMotion(mode: SplatRootMotion);
    /**
     * The clip's horizontal travel since the last call, in this object's local
     * space. Non-zero only in `'extract'` mode. `y` is always `0`.
     */
    consumeRootMotion(target?: Vector3): Vector3;
    /**
     * Blend the character's colour toward `color` by `amount` (0..1) - a hit
     * flash, a selection highlight. `amount = 0` restores the authored colour.
     */
    setTint(color: ColorRepresentation, amount?: number): this;
    /**
     * Multiply the character's colour by `color`, by `amount` (0..1): darkens or
     * browns while keeping the character's own variation. {@link setTint}
     * returns to the blend.
     */
    setTintMultiply(color: ColorRepresentation, amount?: number): this;
    /** Contrast and saturation multipliers for the character's colour. `(1, 1)` is unchanged. */
    setGrade(contrast: number, saturation: number): this;
    /** Alpha multiplier for the whole character, 0..1. `1` draws it unchanged. */
    get opacity(): number;
    set opacity(value: number);
    /**
     * Reveal the character with a bright front walking from feet to head:
     * `amount` 0 is hidden, 1 is the character unchanged. `inverse` keeps the
     * part ahead of the front, for a character going out. The first call below
     * 1 prepares the effect, which costs a frame on a large character; call
     * {@link prepareReveal} after loading to pay it up front.
     */
    setReveal(amount: number, inverse?: boolean): this;
    /** How the reveal looks; unset fields keep their value. See {@link RevealLook}. */
    setRevealLook(look: RevealLook): this;
    /** Pay the reveal's one-time setup now rather than on its first frame. */
    prepareReveal(): this;
    /**
     * Run a colour function of your own on every splat after the engine's
     * colour work; `null` removes it. See {@link SplatColorModifier}.
     */
    setColorModifier(modifier: SplatColorModifier | null): this;
    /**
     * Draw fewer of this character's splats as it gets further away.
     *
     * `nearFraction` of them at `nearDist` and closer, `farFraction` at
     * `farDist` and beyond, interpolated in between. Which splats those are is
     * decided by importance within each 4 cm cell, so the character thins evenly
     * rather than losing a region of itself. See {@link Character.setSplatCountLod}.
     *
     * Needs a camera on the engine to measure distance from - the same one the
     * other distance throttles use:
     *
     * ```ts
     * SplatEngine.shared.camera = camera;
     * character.setSplatCountLod({ nearDist: 4, farDist: 16, farFraction: 0.25 });
     * ```
     */
    setSplatCountLod(opts: {
        nearDist: number;
        farDist: number;
        nearFraction?: number;
        farFraction?: number;
    }): this;
    /** Stop thinning: every splat is drawn again, at any distance. */
    disableSplatCountLod(): this;
    /** Bone names, in rig order. */
    get boneNames(): readonly string[];
    /**
     * World matrix of a bone as of the last {@link SplatCharacter.update} - for
     * attaching a prop to a hand, or aiming a camera at a head.
     *
     * @returns `target`, or `null` when the rig has no bone of that name.
     */
    getBoneWorldMatrix(name: string, target?: Matrix4): Matrix4 | null;
    /**
     * A second character from the same decoded data, at the same transform. The
     * copy starts in the rest pose with nothing playing; it does not share this
     * one's animation state.
     */
    clone(): this;
    /**
     * Release every GPU resource the character holds. The object stays in the
     * scene graph, empty; remove it yourself if you no longer want it there.
     */
    dispose(): void;
    private _keyFor;
    private _started;
}
