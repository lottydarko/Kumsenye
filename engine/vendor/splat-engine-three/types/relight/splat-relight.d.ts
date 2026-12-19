import { Color, DepthTexture, DirectionalLight, Matrix4, PointLight } from 'three';
import type { Camera, Light } from 'three';
import type { Character } from '../character';
import { Environment } from '../environment';
import type { ProxyMeshResult, ProxySurfaceStyle } from '../proxy/voxelizer';
import type { Scene } from '../scene';
import { Splat } from '../splat/splat';
import type { EnvironmentRefreshMode } from './relight-pass';
/**
 * What {@link SplatRelight.preview} shows.
 *
 * - `off` - nothing.
 * - `voxels` - the exact voxel cell boundary as lines, blocky and unsmoothed
 *   whatever surface the proxy uses. This is what `voxelSize` is judged
 *   against.
 * - `mesh` - the proxy surface the lighting is rendered from, solid, with its
 *   own headlight shading, drawn over the splats and skinned by the same
 *   skeleton as the real proxy.
 *
 * @group Lighting
 */
export type RelightPreviewMode = 'off' | 'voxels' | 'mesh';
/**
 * Something {@link SplatRelight.add} can light: a {@link Character}, whose
 * proxy is skinned by its armature; a lone {@link Splat}, whose proxy is a
 * static mesh under the splat's object; or an {@link Environment}, whose proxy
 * is a static mesh under the environment's object, voxelized coarser and with
 * a solid floor - see {@link ENVIRONMENT_PROXY_DEFAULTS}.
 *
 * @group Lighting
 */
export type RelightTarget = Character | Splat | Environment;
/** {@link RelightLightOptions.shadowType} values. */
type RelightShadowType = 'pcf1' | 'pcf3' | 'pcf5' | 'vsm16' | 'vsm32';
/**
 * The voxelizer settings an {@link Environment} target takes in place of the
 * component-wide ones, unless {@link RelightTargetOptions.proxy} overrides
 * them. Every other knob follows the component.
 *
 * - `voxelSize: 0.1` m. The character default of 0.025 m resolves a finger; a
 *   receiver for a character's shadow needs the floor and the walls, not their
 *   texture. Measured on the bundled `chamber.spz` (1.2M splats) cropped to its
 *   room: 0.03 m is ~500k triangles and ~100 ms to build; 0.1 m is 91k
 *   triangles in ~33 ms, and the shadow edge on the floor is set by the
 *   character's proxy and the capture's splat size, not by this.
 * - `castShadows: false` - see {@link RelightTargetOptions.castShadows}.
 * - `floorFill: true`. A raw voxelization of a capture is a shell: the ground
 *   is one voxel thick, with pinholes wherever the capture was sparse, and a
 *   shadow falls straight through them.
 *
 * Voxel sizes are in WORLD metres for every static target: an environment
 * loaded at scale 2 is voxelized at half the size in its own units.
 *
 * @group Lighting
 */
export declare const ENVIRONMENT_PROXY_DEFAULTS: Readonly<Pick<RelightProxySettings, 'voxelSize' | 'floorFill'>>;
/**
 * The LOD level an environment bundle's proxy is voxelized from when
 * {@link RelightTargetOptions.lod} is omitted: `auto`, the coarsest level that
 * is dense enough for the voxel size.
 *
 * Kept for the PlayCanvas build's API: this port's environment proxy reads
 * whatever the environment's splat holds (see {@link RelightTargetOptions.lod}),
 * so the value is recorded and not yet acted on.
 *
 * @group Lighting
 */
export declare const ENVIRONMENT_DEFAULT_LOD: number | 'coarsest' | 'auto';
/**
 * Per-target options for {@link SplatRelight.add}.
 *
 * @group Lighting
 */
export interface RelightTargetOptions {
    /**
     * Voxelizer settings for this target only, over the component's (and, for
     * an environment, over {@link ENVIRONMENT_PROXY_DEFAULTS}). Rebuilds only
     * this target. See {@link SplatRelight.setTargetProxySettings}.
     */
    proxy?: Partial<RelightProxySettings>;
    /**
     * Environment only: the world-space box the proxy is built from. Splats
     * outside it are ignored.
     *
     * The voxelizer builds one dense grid over everything it is given, and a
     * capture's extent is set by its floaters: `chamber.spz`'s room is 6 m wide
     * but its splats span 21 m, which coarsens a 0.03 m request to 0.15 m. On a
     * whole game map (`survivor_map.spz` spans 560 x 350 x 830 m) no voxel size
     * is both buildable and useful - crop it to where characters walk.
     */
    bounds?: {
        min: {
            x: number;
            y: number;
            z: number;
        };
        max: {
            x: number;
            y: number;
            z: number;
        };
    } | null;
    /**
     * Environment LOD bundles only, in the PlayCanvas build: the level to
     * voxelize. This port's streaming bundles voxelize what they have streamed
     * in when the proxy is first built, so the option is accepted and not yet
     * acted on. Default {@link ENVIRONMENT_DEFAULT_LOD}.
     */
    lod?: number | 'coarsest' | 'auto';
    /**
     * Whether this target's proxy casts into the lights' shadow maps. Default
     * `true` for a character or a splat, `false` for an environment.
     *
     * A capture's own occlusion is already in its baked colours - a wall's
     * shadow on the floor is IN the floor's colour - so an environment that also
     * cast would darken it twice. Worse, a closed room's walls and ceiling put
     * its whole interior, and every character in it, in the key light's shadow.
     * What a capture is missing is the shadow of what moves through it, which is
     * what the default keeps. Turn it on to have a character walk into a
     * capture's shade.
     */
    castShadows?: boolean;
    /**
     * Draw this proxy into the screen-space lighting/visibility receiver maps.
     * Default true. Set false for a shadow-only caster whose splats keep their
     * baked appearance: its coarse silhouette must not overwrite lighting on
     * environment splats behind it. It still casts into the shadow maps.
     */
    lightingReceiver?: boolean;
}
/**
 * Where a target's proxy geometry came from. See {@link SplatRelight.proxySource}.
 *
 * @group Lighting
 */
export interface RelightProxySource {
    /** Splats handed to the voxelizer, after any crop. */
    splats: number;
    /** Splats read from the target, before the crop. */
    sourceSplats: number;
    /** LOD level read, `null` unless the target is an LOD bundle. */
    lodLevel: number | null;
    /** Levels available; `1` unless the target is an LOD bundle. */
    lodLevels: number;
    /** Milliseconds reading the source took. */
    loadMs: number;
}
/**
 * The voxelizer knobs {@link SplatRelight} exposes. Every one of them rebuilds
 * the proxy mesh. See {@link ProxySettings} for what each does.
 *
 * @group Lighting
 */
export interface RelightProxySettings {
    /** `blocky` keeps voxel faces; `smooth` runs surface nets. Default `smooth`. */
    surface: ProxySurfaceStyle;
    /** Voxel edge, metres. Default `0.025`. */
    voxelSize: number;
    /** Splats below this alpha do not occupy a voxel. Default `0.04`. */
    opacityThreshold: number;
    /** Voxel rings grown around the occupied set. Default `0`. */
    dilate: number;
    /** Relaxation passes over the surface. Default `3`. */
    smoothIterations: number;
    /** Close the underside of the lowest occupied layer. Default `false`. */
    floorFill: boolean;
}
/**
 * The key light {@link SplatRelight} owns: a real three.js
 * `DirectionalLight` that both the app's meshes (on its {@link layers}) and
 * the proxies see.
 *
 * Colours and intensities are read the PlayCanvas way, so a scene authored for
 * the PlayCanvas build lights the same: a CSS colour is gamma-space, and the
 * light delivers `linear(colour) * intensity` (`linear(colour * intensity)`
 * below 1) with no 1/pi.
 *
 * @group Lighting
 */
export interface RelightLightOptions {
    /** Azimuth in degrees. 0 = +Z, 90 = +X. Default `30`. */
    azimuth?: number;
    /** Elevation in degrees. 0 = horizon, 90 = overhead. Default `60`. */
    elevation?: number;
    /** CSS hex or a `Color` holding gamma-space values. Default `#fff2d9`. */
    color?: string | Color;
    /** Default `1`. */
    intensity?: number;
    /** Shadow map for meshes AND the proxy's cast shadows. Default `true`. */
    castShadows?: boolean;
    /**
     * Metres the shadow map covers from the camera. Default `40`, the
     * PlayCanvas default: the map is fitted every frame around the view frustum
     * out to this distance.
     */
    shadowDistance?: number;
    /** Shadow map texels a side. Default `1024`. */
    shadowResolution?: number;
    /**
     * Depth bias against shadow acne, as PlayCanvas's light component takes it:
     * 0 to 1, default `0.05`, the PlayCanvas default. It is applied as
     * PlayCanvas applies it - a slope-scaled offset of `shadowBias x 10` shadow
     * texels, on a shadow map whose depth range is fitted to its casters - so a
     * number tuned in a PlayCanvas game means the same here. Under
     * {@link shadowBiasMode} `'three'` it is three.js's `shadow.bias` instead.
     */
    shadowBias?: number;
    /**
     * Metres the shadow lookup moves along the surface normal, 0 to 1, as
     * PlayCanvas's `normalOffsetBias`. Default `0`, the PlayCanvas default.
     * Under {@link shadowBiasMode} `'three'` it is three.js's `shadow.normalBias`.
     */
    normalOffsetBias?: number;
    /**
     * `'playcanvas'` (the default): {@link shadowBias} and
     * {@link normalOffsetBias} mean what they mean in PlayCanvas, and the result
     * matches it. `'three'`: they are three.js's `shadow.bias` (default
     * `-0.0005`) and `shadow.normalBias` (default `0`), used as given, on a
     * shadow camera that spans four radii of the shadowed area.
     */
    shadowBiasMode?: 'playcanvas' | 'three';
    /**
     * How the shadow map is filtered, which is where a soft shadow EDGE comes
     * from. Default `pcf3`.
     *
     * This is the lever to reach for before the compose blur. The softness
     * happens in the shadow test, so it widens the penumbra and leaves the
     * terminator across the subject exactly as sharp as it was;
     * {@link SplatRelight.blurRadius} cannot separate the two, because by the
     * time it runs they are the same channel.
     *
     * three.js filters shadows renderer-wide (`renderer.shadowMap.type`), so
     * `pcf1` (basic) and the `vsm` types set that for every light in the app;
     * `pcf3` and `pcf5` are PCF at radius 1 and 2 and change only this light.
     */
    shadowType?: RelightShadowType;
    /** Blur kernel for the `vsm` shadow types, in texels. Default `11`. */
    vsmBlurSize?: number;
    /**
     * How dark the shadow map is allowed to make a surface, `0..1`. Default `1`.
     *
     * The other half of "the shadow is too black": this lifts it at the light,
     * so it applies to the proxy render and therefore to everything read out of
     * the lighting channel - meshes in the scene included.
     */
    shadowIntensity?: number;
    /**
     * three.js layers (0..29) this light also lights the app's meshes on,
     * beside the relight layers the component adds itself. Default `[0]`. `[]`
     * keeps the light to the splats alone.
     */
    layers?: number[];
}
/**
 * A point light. See {@link SplatRelight.addPointLight}.
 *
 * @group Lighting
 */
export interface RelightPointLightOptions {
    position?: {
        x: number;
        y: number;
        z: number;
    };
    /** CSS hex or a `Color` holding gamma-space values. Default white. */
    color?: string | Color;
    /** Default `1`. */
    intensity?: number;
    /**
     * Hard cutoff distance, metres. Default `5`. On the proxies the light falls
     * off linearly to it, as in the PlayCanvas build.
     */
    range?: number;
    /** Default `false`: omni shadows are six renders a frame. */
    castShadows?: boolean;
    /** three.js layers it also lights. Default `[0]`. */
    layers?: number[];
}
/**
 * Per-target overrides of the scene-wide relight knobs. See
 * {@link SplatRelight.setParams}.
 *
 * @group Lighting
 */
export interface RelightTargetParams {
    strength?: number;
    shadowStrength?: number;
    ambient?: number;
    /** CSS hex or a `Color`, applied as given - no colour-space conversion. */
    tint?: string | Color;
}
/**
 * Options for {@link SplatRelight.create}. Every one of them is also a live
 * property; the property notes say which rebuild.
 *
 * @group Lighting
 */
export interface SplatRelightOptions {
    /** See {@link SplatRelight.strength}. Default `1`. */
    strength?: number;
    /** See {@link SplatRelight.shadowStrength}. Default `1`. */
    shadowStrength?: number;
    /** See {@link SplatRelight.setTint}. Default white. */
    tint?: string | Color;
    /** See {@link SplatRelight.ambient}. Default `0`. */
    ambient?: number;
    /** See {@link SplatRelight.referenceLuminance}. Default `1`. */
    referenceLuminance?: number;
    /** See {@link SplatRelight.blur}. Default `true`. */
    blur?: boolean;
    /** See {@link SplatRelight.blurRadius}. Default `1`. */
    blurRadius?: number;
    /** See {@link SplatRelight.shadowBlurRadius}. Default `1`. */
    shadowBlurRadius?: number;
    /**
     * The owned key light. Default: one at the {@link RelightLightOptions}
     * defaults. `null` owns none - bring your own and hand them to
     * {@link SplatRelight.addLight}.
     */
    light?: RelightLightOptions | null;
    /**
     * Sky fill. Written to {@link Scene.ambientLight}, which is what both meshes
     * and the relight compose read, so the two can never disagree. Gamma-space,
     * as the scene's `ambientLight` option is: the compose linearizes it the
     * PlayCanvas way. Omit to leave the scene's ambient alone.
     */
    sky?: {
        color?: string | Color;
        intensity?: number;
    };
    /** See {@link SplatRelight.resolutionScale}. Default `0.5`. */
    resolutionScale?: number;
    /** See {@link SplatRelight.receiveShadows}. Default `false`. */
    receiveShadows?: boolean;
    /** Voxelizer knobs. Defaults are {@link defaultProxySettings}. */
    proxy?: Partial<RelightProxySettings>;
    /** See {@link SplatRelight.preview}. Default `off`. */
    preview?: RelightPreviewMode;
    /** Camera the splats are viewed through. Default `scene.camera`. */
    mainCamera?: Camera;
    /** See {@link SplatRelight.environmentRefresh}. Default `auto`. */
    environmentRefresh?: EnvironmentRefreshMode;
}
/**
 * Relighting for gaussian splats: one component that voxelizes a proxy mesh
 * from the splats, renders it with real three.js lights into a screen-space
 * lighting texture, and has every splat sample that texture.
 *
 * ```ts
 * const relight = SplatRelight.create(scene, {
 *   light: { azimuth: 38, elevation: 38, intensity: 2.2 },
 *   receiveShadows: true,
 * });
 * relight.add(character);
 * relight.voxelSize = 0.04;   // rebuilds the proxy next frame
 * relight.strength = 0.5;     // uniform, next frame
 * relight.preview = 'mesh';
 * ```
 *
 * The legacy {@link SunLight} / {@link SkyLight} / {@link PointLight} rig is a
 * separate lighting path and is untouched by this one.
 *
 * ── Two kinds of parameter ────────────────────────────────────────────────
 * Uniform-only knobs - `strength`, `shadowStrength`, `ambient`, tint,
 * `referenceLuminance`, `blur`, the key light's direction, colour and
 * intensity, the sky fill - are plain clamped setters and take effect on the
 * next frame with nothing reallocated.
 *
 * Resource-shape knobs - `resolutionScale`, `receiveShadows`, and every
 * voxelizer setting - only mark the component dirty. One idempotent allocator
 * runs at the start of the next frame (or on {@link rebuild}): it re-voxelizes
 * what is stale, tears down whatever holds a reference to the old resource
 * FIRST (the pass's shadowless twins, the preview's shared skeleton), and only
 * then builds the replacement. Several knobs moved in one frame cost one
 * rebuild.
 *
 * ── Lifecycle ─────────────────────────────────────────────────────────────
 * {@link create} hooks the scene's `preRender`, where each frame poses the
 * proxies, renders the lighting and publishes it - before the main render, so
 * the splats it draws sample this frame's light. A canvas resize reallocates
 * the lighting targets on the next frame. {@link destroy} is final.
 * All state lives on the instance - never in module globals.
 *
 * ── Why generation lives here ─────────────────────────────────────────────
 * The proxy exists for lighting only. A collision mesh cannot share it (a
 * convex collider is capped at 255 hull polygons; lighting wants the detail),
 * so there is no second consumer to split a mesh component out for.
 *
 * @group Lighting
 */
export declare class SplatRelight {
    private _strength;
    private _shadowStrength;
    /** Raw, as the splat shader multiplies it: no colour-space conversion. */
    private readonly _tint;
    private _ambient;
    private _referenceLuminance;
    private _blurRadius;
    private _shadowBlurRadius;
    private _debug;
    private _enabled;
    private _environmentRefresh;
    private _lightAzimuth;
    private _lightElevation;
    /** Gamma-space, as authored. */
    private readonly _lightColor;
    private _lightIntensity;
    private readonly _skyColor;
    private _skyIntensity;
    private _resolutionScale;
    private _receiveShadows;
    private readonly _proxy;
    private _proxyKey;
    private _dirty;
    private _preview;
    private _previewMaterial;
    private readonly _lightOpts;
    private readonly _mainCameraOpt;
    private _shadowDistance;
    private readonly _scene;
    private _pass;
    private _keyLight;
    /** {@link RelightLightOptions.shadowBiasMode} is `'three'`. */
    private _threeShadowBias;
    /** PlayCanvas's polygon-offset slope factor for the key light's shadow. */
    private _slopeFactor;
    /** The key light's bias as this instance's proxies take it. */
    private readonly _shadowBias;
    private readonly _targets;
    private readonly _lights;
    private readonly _offPreRender;
    private _destroyed;
    private _lastRebuildMs;
    /**
     * Build the component on `scene` and start lighting from the next frame.
     *
     * Throws when the renderer cannot render to half-float - lighting exceeds 1
     * and the target must not clamp it - and when the scene renders with WebGPU
     * but `@viggle/splat-engine-three/webgpu` was not imported.
     */
    static create(scene: Scene, opts?: SplatRelightOptions): SplatRelight;
    private constructor();
    /** Final teardown: proxies, targets, owned lights. Registered lights get their own layers back. Safe twice. */
    destroy(): void;
    /**
     * Light a character, a splat or an environment. Each is voxelized at the
     * start of the next frame (a few to a few tens of milliseconds, by voxel
     * size) - a LOD-bundle environment once its first chunks have streamed in -
     * and lit from that frame on.
     *
     * Idempotent: a second call returns the first call's promise and ignores its
     * options. Drops the target once it is destroyed.
     *
     * @returns Settles once the target's proxy is first built.
     */
    add(target: RelightTarget, opts?: RelightTargetOptions): Promise<void>;
    /** Stop lighting a target and free its proxy. No-op when unknown. */
    remove(target: RelightTarget): void;
    /**
     * What one target is actually lit with: its overrides resolved against the
     * scene-wide knobs, every field present. `null` when the target is unknown.
     *
     * The pair to {@link setParams}, and what a panel over these knobs reads so
     * it does not have to keep a second copy of them. A copy is what goes stale:
     * a target added without overrides follows the component, and a panel
     * holding its own numbers would keep showing the ones it last wrote while
     * the scene moved underneath. The tint is a copy, so mutating it changes
     * nothing.
     */
    params(target: RelightTarget): Required<Omit<RelightTargetParams, 'tint'>> & {
        tint: Color;
    } | null;
    /**
     * Override the scene-wide knobs for one target, across all its LOD and
     * variant splats. `null` drops the override. Uniform-only.
     */
    setParams(target: RelightTarget, params: RelightTargetParams | null): void;
    /**
     * The voxelized proxy for a target - vertex and triangle counts, voxel
     * grid, build time. `null` for an unknown target or before its first build.
     */
    proxyMesh(target: RelightTarget): ProxyMeshResult | null;
    /**
     * What a target's proxy was built from: splat counts before and after the
     * crop. `null` for an unknown target or before its source is in.
     */
    proxySource(target: RelightTarget): RelightProxySource | null;
    /**
     * The voxelizer settings one target is built with: the component's, then
     * {@link ENVIRONMENT_PROXY_DEFAULTS} for an environment, then the target's
     * own. A copy; `null` for an unknown target.
     */
    targetProxySettings(target: RelightTarget): RelightProxySettings | null;
    /**
     * Override voxelizer settings for one target; `null` drops every override.
     * Only that target rebuilds, on the next frame or {@link rebuild}.
     */
    setTargetProxySettings(target: RelightTarget, next: Partial<RelightProxySettings> | null): void;
    /**
     * The owned directional key light, or `null` when built with
     * `light: null`. For the rarer three.js settings - shadow camera, map type
     * - that this component does not wrap. Its position and shadow camera are
     * refitted every frame.
     */
    get keyLight(): DirectionalLight | null;
    private _keyDepthCopy;
    private _keyDepthWanted;
    private _keyDepthFrame;
    private readonly _keyDepth;
    private _preRenders;
    /**
     * The key light's shadow map as plain depth, with its world-to-shadow
     * matrix, for a splat hook that looks itself up in it (a body's
     * self-shadow): a texel fetch gives depth, 0 near to 1 far.
     *
     * It is a copy, taken each frame straight after the lit proxy draw, of the
     * depth three.js drew for the key light in that draw. A copy for two
     * reasons: under a PCF map the light's own depth texture compares in
     * hardware and must not be read through a plain sampler; and three.js draws
     * a light's shadow map again in every later draw of the frame, with that
     * draw's casters, so the light's own texture does not keep the proxies'
     * depth. The copy is a framebuffer blit: no scene pass, no draw calls, and
     * the mesh shadows on the canvas are untouched.
     *
     * What it holds is what three.js drew: the casters on the layers the
     * shadow camera names (or, if it names none, the proxies), by the faces
     * `material.shadowSide` selects - back faces for a front-sided material.
     *
     * The first call asks for the copies to start, so it returns `null`, as
     * does any call before a frame has made one. `null` also when there is
     * nothing to read: no key light, shadows off, the relight off, WebGPU, or
     * a reversed depth buffer. Call it after this component's `preRender`
     * (from a listener added later) for this frame's map. The returned object
     * and its matrix are reused: copy the matrix to keep it.
     */
    keyShadowDepth(): {
        texture: DepthTexture;
        matrix: Matrix4;
    } | null;
    private readonly _afterLitDraw;
    /** After the lit proxy draw: the key light's depth into the copy {@link keyShadowDepth} hands over. */
    private _copyKeyDepth;
    /**
     * Have an existing three.js light reach the proxies.
     *
     * A light only reaches a proxy when it is enabled on the relight layers;
     * this adds them to the light's own. Change a registered light's layers by
     * removing and re-adding it. The light keeps three's own colour and falloff
     * semantics, except that on the proxies a point light falls off linearly to
     * its `distance`, as the PlayCanvas build's lights do.
     */
    addLight(light: Light): void;
    /** Undo {@link addLight}: restores the light's own layers. */
    removeLight(light: Light): void;
    /**
     * Create an omni light that reaches both the app's layers and the proxies,
     * added to the scene. Owned: disposed with the component. Toggle it with
     * `visible`; move it with `position`.
     */
    addPointLight(opts?: RelightPointLightOptions): PointLight;
    /**
     * How far the proxy lighting replaces the baked look, 0..1. Independent of
     * {@link shadowStrength}: strength 0 with shadow strength 1 keeps the baked
     * colours and darkens only where a proxy blocks the light - the look for an
     * environment capture, whose baked lighting is real. With both at `0` on
     * every target the pass stops rendering altogether - a true no-op in pixels
     * and in cost.
     */
    get strength(): number;
    set strength(v: number);
    /**
     * Cast-shadow depth on the splats, 0..1, independent of {@link strength}.
     * Inert unless {@link receiveShadows} is on.
     */
    get shadowStrength(): number;
    set shadowStrength(v: number);
    /** Floor under the light term, so faces turned from every light are not black. */
    get ambient(): number;
    set ambient(v: number);
    /** Tint on the received light only, never the base colour. Applied as given. */
    getTint(): Color;
    setTint(c: string | Color): void;
    /**
     * The proxy brightness that counts as "normally lit". Lighting is divided
     * by it, so strength moves contrast rather than exposure. Calibrate it to
     * the scene's key light.
     */
    get referenceLuminance(): number;
    set referenceLuminance(v: number);
    /** The 3x3 tent over the lighting texture that keeps animated lighting stable. */
    get blur(): boolean;
    set blur(v: boolean);
    /**
     * Radius of the tent over the lighting, in texels of the proxy target.
     * Default `1`; `0` is a single tap and the raw bake.
     *
     * The knob that softens a cast shadow being read through {@link strength}
     * alone - the shadow map lives in this channel - and it softens the
     * terminator across the subject with it. For a soft shadow and a crisp
     * subject, raise {@link shadowBlurRadius} instead, or filter the shadow map
     * itself with {@link RelightLightOptions.shadowType}.
     */
    get blurRadius(): number;
    set blurRadius(v: number);
    /**
     * Radius of the tent over the shadow-visibility channel, in texels of the
     * proxy target. Default `1`.
     *
     * Inert while {@link shadowStrength} is 0 or the pass was built without
     * `receiveShadows`, because nothing reads that channel then.
     */
    get shadowBlurRadius(): number;
    set shadowBlurRadius(v: number);
    /** Suspend the effect without dropping anything. */
    get enabled(): boolean;
    set enabled(v: boolean);
    /**
     * See {@link EnvironmentRefreshMode}: kept for the PlayCanvas build's API.
     * Every splat in this port samples the live lighting each frame, so
     * environments are always current whatever the mode.
     */
    get environmentRefresh(): EnvironmentRefreshMode;
    set environmentRefresh(v: EnvironmentRefreshMode);
    /** See {@link RelightPass.invalidateEnvironments}. */
    invalidateEnvironments(): void;
    /** Frames on which the published lighting changed, since the pass was last built. A cost probe. */
    get environmentRefreshFrames(): number;
    /**
     * Paint the splats with the relight sample instead of lighting them:
     * `1` the lighting, `2` the shadow visibility, `0` off. Diagnostic.
     */
    get debug(): number;
    set debug(v: number);
    /** Key light azimuth, degrees. 0 = +Z, 90 = +X. */
    get lightAzimuth(): number;
    set lightAzimuth(v: number);
    /** Key light elevation, degrees, -90..90. */
    get lightElevation(): number;
    set lightElevation(v: number);
    /** Key light intensity. */
    get lightIntensity(): number;
    set lightIntensity(v: number);
    /** Key light colour, gamma-space as authored. */
    getLightColor(): Color;
    setLightColor(c: string | Color): void;
    /**
     * How dark the key light's shadow map is allowed to make a surface, `0..1`.
     *
     * Live, and the first thing to reach for when a cast shadow reads as a hole
     * rather than as shade. It lifts the shadow where it is MADE, so everything
     * downstream sees the lifted value - the proxy render, and therefore the
     * lighting channel every splat samples. Reads `1` when there is no key
     * light; setting it is then a no-op.
     */
    get lightShadowIntensity(): number;
    set lightShadowIntensity(v: number);
    /**
     * How the key light's shadow map is filtered. See
     * {@link RelightLightOptions.shadowType} - including which values are
     * renderer-wide in three.js. Reads `pcf3` when there is no key light.
     */
    get lightShadowType(): RelightShadowType;
    set lightShadowType(v: RelightShadowType);
    /** Blur kernel for the `vsm` shadow types, in texels. Inert under `pcf`. */
    get lightVsmBlurSize(): number;
    set lightVsmBlurSize(v: number);
    /** Sky fill intensity. No-op unless built with `sky`. Scene-wide. */
    get skyIntensity(): number;
    set skyIntensity(v: number);
    /** Sky fill colour, or `null` when built without `sky`. */
    getSkyColor(): Color | null;
    setSkyColor(c: string | Color): void;
    /** Lighting-texture size as a fraction of the canvas, 0.05..1. Reallocates. */
    get resolutionScale(): number;
    set resolutionScale(v: number);
    /**
     * Cast shadows on the splats. Costs a second proxy render a frame, so it is
     * a rebuild: the pass is replaced.
     */
    get receiveShadows(): boolean;
    set receiveShadows(v: boolean);
    get surface(): ProxySurfaceStyle;
    set surface(v: ProxySurfaceStyle);
    get voxelSize(): number;
    set voxelSize(v: number);
    get opacityThreshold(): number;
    set opacityThreshold(v: number);
    get dilate(): number;
    set dilate(v: number);
    get smoothIterations(): number;
    set smoothIterations(v: number);
    get floorFill(): boolean;
    set floorFill(v: boolean);
    /** Every voxelizer knob at once. A copy. */
    get proxySettings(): RelightProxySettings;
    /** Set several voxelizer knobs; one rebuild however many change. */
    setProxySettings(next: Partial<RelightProxySettings>): void;
    /**
     * Apply pending resource-shape changes now rather than at the start of the
     * next frame - for a script that screenshots the result straight after.
     */
    rebuild(): void;
    /** Milliseconds the last rebuild that did work took, voxelizing included. */
    get lastRebuildMs(): number;
    /**
     * Off / voxels / mesh. Runtime-switchable, and never part of the lighting:
     * voxels are lines, and the mesh preview is a separate mesh with its own
     * material on layer 0, never on a relight layer. The first switch to
     * `voxels` builds the cell overlay.
     */
    get preview(): RelightPreviewMode;
    set preview(v: RelightPreviewMode);
    /** The composed lighting texture, `rgb` light and `a` coverage. Debug only. */
    get lightingTexture(): import("three").Texture<unknown, import("three").TextureEventMap> | null;
    /** `[width, height]` of the lighting texture; `[0, 0]` before the pass exists. */
    get resolution(): [number, number];
    /**
     * The three.js layer the proxies render on. Enabling it on a camera shows
     * the raw proxy - a debugging aid.
     */
    get proxyLayerId(): number;
    /** Whether the pass is rendering this frame (off with every strength and shadow strength at 0). */
    get active(): boolean;
    private _onPreRender;
    /**
     * The allocator. Idempotent: brings every resource-shape resource in line
     * with the settings and does nothing where it already is.
     */
    private _ensure;
    private _attachTarget;
    /** Free one target's GPU state, holders of references first. */
    private _releaseTarget;
    private _previewMaterialFor;
    private _syncPreview;
    /** Push every uniform-only knob to the pass. Cheap; no allocation per call. */
    private _pushParams;
    private _pushTargetParams;
    /** Make `entry.input` current. `false` while an environment has no splat to read yet. */
    private _ensureInput;
    /** The crop an environment's input is cut with, as a comparable string. */
    private _inputKeyFor;
    private _settingsFor;
    private _createKeyLight;
    private _applyKeyLightColor;
    /**
     * Point the key light along azimuth/elevation and fit its shadow camera.
     *
     * The toward-the-light vector is `(cosE sinA, sinE, cosE cosA)`. The shadow
     * covers the view frustum out to the shadow distance, as PlayCanvas fits its
     * directional shadows: the slice's bounding sphere, snapped to whole shadow
     * texels in the light's frame so a moving camera does not make the shadow
     * edges crawl.
     */
    private _placeKeyLight;
    /**
     * The depth span, along the light from {@link _center}, of the shadow
     * casters whose bounds fall in the map's `radius` square: what PlayCanvas
     * fits a directional shadow camera's near and far to. Into `_depthRange`;
     * false when no caster is in the map.
     */
    private _casterDepthRange;
    private _applySky;
    private _registerLight;
    private _stampLights;
    /** The light's own layers, plus the relight layers the current pass draws. */
    private _stampLight;
}
/**
 * A character's LOD level with the most splats, and a key that changes when a
 * denser one is loaded. Variant splats are not LOD levels and are skipped.
 *
 * @internal Exported for tests.
 */
export declare function densestSplatOf(character: Pick<Character, 'splats'>): {
    splat: Splat;
    key: string;
};
/**
 * Give a three.js light the colour a PlayCanvas light with the same `color`
 * and `intensity` delivers: `linear(colour) * intensity`, or
 * `linear(colour * intensity)` below 1 (pow 2.2, as PlayCanvas linearizes),
 * with `colour` gamma-space, as PlayCanvas's `light.color` is. Stored as three
 * colour * intensity, so `light.intensity` still reads as what was asked for.
 *
 * For lights a game ported from the PlayCanvas build sets by hand, such as
 * the ones it hands {@link SplatRelight.addLight}; {@link SplatRelight}
 * applies it to its own. Call it again whenever the colour or intensity
 * changes: writing `light.intensity` alone skips the curve below 1.
 *
 * @group Lighting
 */
export declare function setPlayCanvasLightColor(light: Light, gamma: {
    r: number;
    g: number;
    b: number;
}, intensity: number): void;
export {};
