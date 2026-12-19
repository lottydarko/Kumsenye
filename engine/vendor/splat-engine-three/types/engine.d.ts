import { DataTexture, Frustum, Group, Vector3 } from 'three';
import type { Camera, IUniform, Object3D } from 'three';
import type { Animation } from './animation';
import type { AnimLodPreset } from './armature';
import type { PointLight } from './lighting/point-light';
import type { SkyLight } from './lighting/sky-light';
import type { SunLight } from './lighting/sun-light';
import type { SkeletonLibrary } from './loader/skeleton';
import type { SplatBackend } from './splat/backend';
/**
 * Lights that splats respond to. Splats carry baked colour, so this is a
 * multiplier on that colour rather than a shading model: ambient plus sun plus
 * distance-attenuated point lights, evaluated at each splat's centre.
 *
 * With no sun and no sky the factor is exactly 1 and splats render as authored.
 *
 * @group Lighting
 */
export interface SceneLighting {
    sun: SunLight | null;
    sky: SkyLight | null;
    points: PointLight[];
}
/** @group Engine */
export interface SplatEngineOptions {
    /**
     * Parent for everything the engine creates. When given, the engine's
     * {@link SplatEngine.contentRoot} is added to it, so loaded characters and
     * environments appear without a further `scene.add`.
     */
    scene?: Object3D;
    /** Camera used for visibility gating and distance LOD. Can also be passed to {@link SplatEngine.update}. */
    camera?: Camera;
    /**
     * Force a particular splat backend. Leave unset: each splat then picks the
     * backend matching the renderer that first draws it.
     */
    backend?: SplatBackend;
    /** Initial {@link SplatEngine.legacyRootRotation}. Default `true`. */
    legacyRootRotation?: boolean;
}
/**
 * Shared state for a set of splat characters and environments: the skeleton
 * library, the registry of named animation clips, the lights, and the
 * per-frame update that advances every character.
 *
 * This is the three.js counterpart of the PlayCanvas build's `Scene`, minus
 * everything three.js already owns. It creates no renderer, canvas or camera:
 * you keep your own `WebGLRenderer`, `Scene` and render loop, and call
 * {@link SplatEngine.update} once per frame before rendering.
 *
 * ```ts
 * const engine = new SplatEngine({ scene, camera });
 * const character = await Character.load(engine, '/assets/hero.vsplat');
 * await Animation.loadGlb(engine, '/assets/idle.glb', 'idle');
 * character.playAnimation('idle', { loop: true });
 *
 * renderer.setAnimationLoop(() => {
 *   engine.update(clock.getDelta());
 *   renderer.render(scene, camera);
 * });
 * ```
 *
 * @group Engine
 */
export declare class SplatEngine {
    /** Parent of every character and environment loaded through this engine. */
    readonly contentRoot: Group;
    /** A forced splat backend, or `null` to pick per renderer (the default). */
    readonly backend: SplatBackend | null;
    readonly skeletonLibrary: SkeletonLibrary;
    /** Clips by name. Populated by {@link Animation.register} and the `Animation.load*` helpers. */
    readonly skeletalAnimationLibrary: Map<string, Animation>;
    readonly lighting: SceneLighting;
    /** Camera used for visibility gating and distance LOD. `null` disables both. */
    camera: Camera | null;
    /** Default animation-LOD bands for `Armature.setAnimationLod()` called with no arguments. */
    animLodPreset?: AnimLodPreset;
    /**
     * {@link Splat.minPixelSize} for every splat created through this engine
     * from now on: splats smaller than this many pixels on screen are skipped.
     * `0` (the default) draws all.
     */
    subPixelCull: number;
    /**
     * Default {@link Armature.legacyRootRotation} for this engine's characters:
     * `true` pins the root bone's rotation to bind, as 0.1.1 did, so GLB clips
     * face the way they always have here; `false` keeps the clip's root
     * rotation, as the PlayCanvas build 0.3.2 does. A {@link Scene} defaults to
     * `false`. An armature's own setting wins. Read every frame, so a change
     * applies to the characters already loaded too; make it before their clips
     * play (see {@link Armature.legacyRootRotation}).
     */
    legacyRootRotation: boolean;
    /** Number of {@link SplatEngine.update} calls so far. */
    frame: number;
    /** {@link SplatEngine.frame} of the most recent character pose evaluation. */
    characterPoseUpdatedFrame: number;
    /**
     * Lighting uniforms shared by every splat material this engine creates.
     * Refreshed by {@link SplatEngine.syncLighting}.
     * @internal
     */
    readonly lightingUniforms: {
        uSunColor: IUniform<Vector3>;
        uSunIntensity: IUniform<number>;
        uAmbientColor: IUniform<Vector3>;
        uPointLightCount: IUniform<number>;
        uPointLightTex: IUniform<DataTexture>;
    };
    private readonly _updaters;
    private readonly _frustum;
    private readonly _projScreen;
    private readonly _cameraPosition;
    private _frustumValid;
    private _pointLightCapacity;
    private _destroyed;
    constructor(opts?: SplatEngineOptions);
    get destroyed(): boolean;
    private static _shared;
    /**
     * The engine the loaders use when none is given: one shared skeleton
     * library, animation registry and set of lights for the whole page. Created
     * on first use, attached to no scene.
     */
    static get shared(): SplatEngine;
    /**
     * Advance every auto-updating character by `dt` seconds. Call once per
     * frame, before rendering.
     *
     * @param camera - Optional; replaces {@link SplatEngine.camera} when given.
     */
    update(dt: number, camera?: Camera): void;
    /**
     * Register a per-frame callback run by {@link SplatEngine.update}.
     * @returns A function that removes it.
     * @internal
     */
    addUpdater(fn: (dt: number) => void): () => void;
    /** @internal */
    removeUpdater(fn: (dt: number) => void): void;
    /**
     * The camera frustum as of the last {@link SplatEngine.update}, or
     * `undefined` when no camera is set - callers treat that as "visible".
     * @internal
     */
    get cameraFrustum(): Frustum | undefined;
    /**
     * World-space camera position as of the last {@link SplatEngine.update}, or
     * `null` when no camera is set.
     * @internal
     */
    get cameraWorldPosition(): Vector3 | null;
    /**
     * Incremented whenever {@link SplatEngine.syncLighting} finds the lights
     * changed. Lets a backend skip work that depends on lighting.
     * @internal
     */
    lightingVersion: number;
    /**
     * Copy {@link SplatEngine.lighting} into the shared uniforms. Called per
     * draw, so it only compares numbers and writes on change.
     * @internal
     */
    syncLighting(): void;
    /**
     * Detach the engine's content from the scene and stop updating. Characters
     * and environments are not destroyed for you - destroy them first if you
     * want their GPU resources released.
     */
    dispose(): void;
}
/**
 * Thrown when an asset finishes loading onto an engine that has already been
 * disposed.
 *
 * This is a CANCELLATION, not a failure: the bytes were fine and the engine is
 * simply gone. It exists as its own type so a caller can tell the two apart.
 *
 * @group Engine
 */
export declare class EngineDisposedError extends Error {
    constructor(what: string);
}
