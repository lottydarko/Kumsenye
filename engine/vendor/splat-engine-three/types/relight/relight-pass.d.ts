import { Mesh } from 'three';
import type { Camera, Material, Texture } from 'three';
import type { Environment } from '../environment';
import type { Scene } from '../scene';
import { Splat } from '../splat/splat';
import type { RelightBackend } from './backend';
import type { ProxyShadowBias } from './shadow-bias';
/** Per-consumer relight knobs. See {@link RelightPass.setConsumerParams}. */
export interface RelightParams {
    /**
     * How much of the splat's baked colour is replaced by proxy lighting.
     * `0` (default) skips the texture fetch entirely, so the effect costs
     * nothing until it is dialled up.
     */
    strength?: number;
    /** Tints the received light only, never the base colour. Default white. */
    tint?: {
        r: number;
        g: number;
        b: number;
    };
    /** Floor under the light term so unlit faces do not go black. Default `0`. */
    ambient?: number;
    /**
     * Cast-shadow depth, sampled from the visibility channel. `0` (default) is
     * off; `1` takes a fully shadowed splat to black. Requires
     * {@link RelightPassOptions.visibility}.
     */
    shadowStrength?: number;
    /**
     * Paint every splat with the outcome of its own relight sample instead of
     * lighting it: magenta = no texture published, yellow = behind the camera,
     * red = projects off-screen, blue = the sampled texel has no proxy coverage,
     * orange = coverage found at the MIRRORED row (which convicts the y-flip
     * specifically), greys = the real sample.
     *
     * `2` paints the shadow-visibility sample instead: greys = the ratio,
     * magenta = no proxy coverage at that texel.
     */
    debug?: boolean | number;
}
/** Options for {@link RelightPass.create}. */
export interface RelightPassOptions {
    /**
     * Lighting-texture size as a fraction of the canvas. Default `0.5`.
     * Lighting is low-frequency and is sampled once per splat rather than per
     * pixel, so half resolution is normally indistinguishable and costs a
     * quarter of the bandwidth. Settable later via
     * {@link RelightPass.resolutionScale}.
     */
    resolutionScale?: number;
    /**
     * The proxy brightness that counts as "normally lit". Sampled lighting is
     * divided by this, so `strength` changes lighting CONTRAST rather than
     * overall brightness. Default `1`.
     */
    referenceLuminance?: number;
    /**
     * Run the 3x3 tent blur. Default `true`. This is what keeps the lighting
     * temporally stable while the proxy animates; turn it off only to see the
     * raw bake.
     *
     * Shorthand for the two radii below: `true` is 1 on each, `false` is 0.
     * Whichever of the three is given last wins.
     */
    blur?: boolean;
    /**
     * Radius of the tent over the LIGHTING, in texels of the proxy target.
     * Default `1`, the original tent; `0` is a single tap. See the compose
     * shader's header.
     */
    blurRadius?: number;
    /**
     * Radius of the tent over the SHADOW-VISIBILITY channel, in texels of the
     * proxy target. Default `1`. Inert unless `visibility` is on.
     */
    shadowBlurRadius?: number;
    /**
     * Allocate the second proxy draw that makes the shadow-visibility channel
     * work. Default `false`, because it costs a second proxy render per frame.
     * Without it `shadowStrength` is inert and the visibility channel reads a
     * constant 1.
     */
    visibility?: boolean;
    /**
     * Camera the lighting texture is rendered from. Default `scene.camera`. It
     * must be the camera the splats are viewed through - the lookup is
     * screen-space.
     */
    mainCamera?: Camera;
    /** See {@link EnvironmentRefreshMode}. Default `auto`. */
    environmentRefresh?: EnvironmentRefreshMode;
    /**
     * The owning relight's key-light bias, which the proxy material reads
     * under WebGL. Default: a zero bias of the pass's own. @internal
     */
    shadowBias?: ProxyShadowBias;
}
/**
 * When environment splats pick up a changed lighting texture.
 *
 * In the PlayCanvas build an environment keeps the colour its last work-buffer
 * copy computed, and this mode decides when it re-copies. This port has no
 * work buffer to keep: every splat - environments included - samples the live
 * lighting texture each frame it draws, so environments are always current
 * and all three modes light them the same way. The mode is kept so code
 * written against the PlayCanvas build carries over.
 *
 * - `auto` - the PlayCanvas default.
 * - `always` - every frame.
 * - `never` - only on {@link RelightPass.invalidateEnvironments}.
 */
export type EnvironmentRefreshMode = 'auto' | 'always' | 'never';
/** Something whose relight knobs can be overridden. */
export type RelightConsumer = Splat | Environment;
/**
 * The three.js layer the lit proxies render on. Proxies live on it ALONE, so
 * no app camera on the default layer 0 ever draws one. A light reaches the
 * proxies when it is enabled on this layer too - see {@link RelightPass.lightLayerIds}.
 */
export declare const RELIGHT_PROXY_LAYER = 29;
/** The layer the unshadowed twins render on, for the shadow-visibility channel. */
export declare const RELIGHT_VISIBILITY_LAYER = 28;
/**
 * Screen-space relighting of gaussian splats from a proxy mesh.
 *
 * A proxy mesh of the same subject - a voxelized shell - is rendered with
 * three.js's real lights into an offscreen half-resolution texture. Every
 * splat then samples the texel it projects to and blends that lighting over
 * its own baked appearance.
 *
 * Screen-space and not per-splat N.L on purpose: every splat along a view ray
 * reads the SAME texel, so overlapping semi-transparent splats agree and the
 * per-frame depth re-sort cannot expose a contrast between them. The cost is
 * view dependence - you see the shading of the surfaces that face you.
 *
 * ── The pipeline ──────────────────────────────────────────────────────────
 *
 *   1. The app's three.js scene is rendered through a copy of the main camera
 *      that sees only {@link RELIGHT_PROXY_LAYER}, into `_litRT`, with the
 *      backend's proxy material (white lambertian, no ambient, PlayCanvas's
 *      light model): rgb = sum over lights of `colour * N.L * attenuation *
 *      shadow`, a = 1 (the coverage mask). Only lights enabled on that layer
 *      take part, and the scene's background is held off for the duration.
 *   2. Optionally the same through {@link RELIGHT_VISIBILITY_LAYER}, where a
 *      twin of every proxy with `receiveShadow = false` lives, into `_rawRT`:
 *      the same sum with every shadow map ignored.
 *   3. The compose turns those into `lightingTexture` (rgb = lighting, a =
 *      coverage) and `visibilityTexture` (r = visibility, g = coverage),
 *      applying the tent blur, un-premultiplying by coverage, and adding the
 *      scene ambient back in.
 *   4. The pair, plus the view-projection they were rendered with, is
 *      published to every live splat in the scene through its
 *      {@link SplatRelightBinding}.
 *
 * ── No frame lag ──────────────────────────────────────────────────────────
 * The PlayCanvas build computes splat colour before its cameras render, so a
 * splat there samples the texture rendered the frame before. Here the whole
 * pass runs in the scene's `preRender`, before the main render that draws the
 * splats, so a splat samples THIS frame's lighting.
 *
 * ── Why two draws and not MRT on the proxy ────────────────────────────────
 * Lighting comes from three's own light loop, which writes exactly one output.
 * The visibility ratio is instead recovered from a second draw of the same
 * geometry with `receiveShadow = false`, which is arithmetically identical -
 * see `relight-shaders.ts`.
 *
 * ── Shadows ───────────────────────────────────────────────────────────────
 * `renderer.shadowMap.enabled` is switched on for the proxy draws and put back
 * after, so the relight's shadows never change how the app's own meshes
 * compile. Shadow casters are gathered by the rendering camera's layers in
 * both renderers, so only proxies cast into the lighting - the app's meshes
 * on layer 0 do not shadow the splats.
 *
 * Built per scene, never as a module global.
 *
 * Internal. Consumers use {@link SplatRelight}.
 */
export declare class RelightPass {
    /** The layer lit proxies render on. See {@link RELIGHT_PROXY_LAYER}. */
    readonly proxyLayerId = 29;
    /**
     * Every layer a light must be enabled on for the proxies to be lit by it,
     * beside whichever layers it lights the app's meshes on.
     */
    readonly lightLayerIds: readonly number[];
    /** The material lighting-receiving proxies are drawn with. See {@link RelightBackend.createProxyMaterial}. */
    readonly proxyMaterial: Material;
    /**
     * The material of a proxy that casts into the shadow maps but is not drawn
     * into the lighting: it writes neither colour nor depth, so the lit render
     * passes through it while the depth-only shadow render still sees it.
     */
    readonly casterMaterial: Material;
    private readonly _scene;
    private readonly _renderer;
    private readonly _backend;
    private readonly _mainCamera;
    private readonly _camera;
    private readonly _composer;
    private _litRT;
    private _rawRT;
    private _lightingRT;
    private _visibilityRT;
    private _rtWidth;
    private _rtHeight;
    /** Registered proxies -> their unshadowed twin, when visibility is on. */
    private readonly _proxies;
    private _resolutionScale;
    private _referenceLuminance;
    private _blurRadius;
    private _shadowBlurRadius;
    private readonly _visibility;
    private _environmentRefresh;
    private _flipY;
    private _enabled;
    private _destroyed;
    private _framesRendered;
    private _environmentRefreshFrames;
    /** Scene-wide defaults, overridden per {@link Splat} by `setConsumerParams`. */
    private readonly _defaults;
    /** What every splat without an override reads. */
    private readonly _defaultBinding;
    /**
     * Keyed by the consumer, not its splat: a LOD-bundle environment swaps the
     * splat that draws it as levels stream, and the override has to follow.
     */
    private readonly _overrides;
    /** This frame's splat -> override binding, rebuilt by `_publish`. */
    private readonly _overrideBySplat;
    /** Splats this pass has attached a binding to, for detaching on destroy. */
    private readonly _bound;
    private readonly _viewProjection;
    private readonly _params;
    private readonly _composeParams;
    private readonly _clearColor;
    private readonly _size;
    /**
     * Build the pass for `scene`'s renderer.
     *
     * Throws when the renderer cannot render to half-float, which the lighting
     * texture requires - lighting legitimately exceeds 1 and clamping it would
     * flatten exactly the highlights relighting exists for - and when the scene
     * renders with WebGPU but the `/webgpu` entry point has not been imported.
     */
    static create(scene: Scene, opts?: RelightPassOptions): RelightPass;
    private constructor();
    /**
     * The composed lighting texture: `rgb` = full lighting, `a` = proxy
     * coverage. `null` before the first frame has rendered. Exposed for debug
     * overlays; the splats read it through their bindings.
     */
    get lightingTexture(): Texture | null;
    /** `r` = shadow visibility, `g` = proxy coverage. See {@link lightingTexture}. */
    get visibilityTexture(): Texture | null;
    /** `[width, height]` of the lighting texture. */
    get resolution(): [number, number];
    /** Lighting-texture size as a fraction of the canvas. Reallocates. */
    get resolutionScale(): number;
    set resolutionScale(v: number);
    /** See {@link RelightPassOptions.referenceLuminance}. Uniform-only. */
    get referenceLuminance(): number;
    set referenceLuminance(v: number);
    /**
     * Whether either tent runs at all. Reading it asks "is anything blurred";
     * writing it sets both radii to 1 or 0. Uniform-only.
     */
    get blur(): boolean;
    set blur(v: boolean);
    /** Tent radius over the lighting, in proxy-target texels. Uniform-only. */
    get blurRadius(): number;
    set blurRadius(v: number);
    /** Tent radius over the shadow-visibility channel. Uniform-only. */
    get shadowBlurRadius(): number;
    set shadowBlurRadius(v: number);
    /** Whether the shadow-visibility channel is live (fixed at construction). */
    get visibilityEnabled(): boolean;
    /**
     * Mirror the sampled row of the lighting texture.
     *
     * The backend's measured answer by default: `false` under WebGLRenderer,
     * whose render-target rows run bottom-up exactly as `uv = ndc * 0.5 + 0.5`
     * reads them, and whatever the WebGPU backend measured for WebGPURenderer.
     * Kept settable because it is exactly the knob you want when a future
     * three.js changes that behaviour: set {@link RelightParams.debug}, look
     * for orange (coverage at the MIRRORED row), flip this and watch it turn
     * grey.
     */
    get flipY(): boolean;
    set flipY(v: boolean);
    /** See {@link EnvironmentRefreshMode}. */
    get environmentRefresh(): EnvironmentRefreshMode;
    set environmentRefresh(v: EnvironmentRefreshMode);
    /**
     * Mark every binding changed, so a backend that caches on
     * {@link SplatRelightBinding.version} recomputes. For what the pass cannot
     * see itself.
     */
    invalidateEnvironments(): void;
    /** Frames on which a published binding changed, since creation. A cost probe. */
    get environmentRefreshFrames(): number;
    /**
     * Stop rendering the proxy. Consumers fall back to their baked colour on the
     * same frame (the published `valid` flag goes to 0), so this is a true
     * no-op, not a frozen last frame.
     */
    get enabled(): boolean;
    set enabled(v: boolean);
    /** Scene-wide relight defaults, applied to every splat without an override. */
    setDefaults(params: RelightParams): void;
    /** Read back the scene-wide defaults. */
    getDefaults(): Required<RelightParams>;
    /**
     * Override the relight knobs for one {@link Splat} or {@link Environment}.
     * Pass `null` to drop the override and fall back to {@link setDefaults}.
     */
    setConsumerParams(consumer: RelightConsumer, params: RelightParams | null): void;
    /**
     * Register a proxy mesh. It is moved onto {@link proxyLayerId} and given
     * {@link proxyMaterial}, or {@link casterMaterial} when it only casts.
     *
     * When {@link RelightPassOptions.visibility} is on, a receiver also gets
     * the unshadowed twin the visibility ratio is measured against: a child of
     * the proxy sharing its geometry and, for a skinned proxy, its skeleton and
     * bind matrices - so it needs no second skinning setup and cannot drift
     * from the proxy it twins. Idempotent.
     */
    addProxy(mesh: Mesh, lightingReceiver?: boolean): void;
    /** Drop a proxy registered with {@link addProxy}. No-op if unknown. */
    removeProxy(mesh: Mesh): void;
    /**
     * Render the lighting for this frame and publish it. Called once a frame
     * from the owner's `preRender`, after the proxies are posed.
     */
    render(): void;
    /** Tear everything down. Safe to call twice. */
    destroy(): void;
    /** Idempotent, size-guarded allocator. No-op when the size already matches. */
    private _ensureTargets;
    private _releaseTargets;
    /**
     * Copy the main camera's view and projection onto the proxy camera, with
     * the aspect taken from the TARGET rather than the canvas: the rounding of
     * a scaled size can differ from the canvas ratio by a fraction of a
     * percent, and the splat lookup uses this same matrix.
     */
    private _syncCamera;
    /** Called straight after the lit proxy draw, while the lights' shadow maps are the ones it drew. @internal */
    afterLitDraw: (() => void) | null;
    private _renderProxies;
    /**
     * Point every live splat of this scene at its binding and write the frame's
     * values into each binding once. Splats appear after the pass is built - LOD
     * levels, variants, characters loaded later - so the scan runs every frame;
     * a splat is only (re)attached when its binding changes, since that
     * recompiles its shader.
     */
    private _publish;
    /** Write one binding; `true` when anything in it changed. */
    private _write;
}
/**
 * The backend for the renderer `scene` draws with.
 *
 * @throws when the scene renders with WebGPU and the `/webgpu` entry point,
 *   which registers the TSL backend, has not been imported.
 */
/** The relight backend for `scene`'s renderer. @internal */
export declare function relightBackendFor(scene: Scene): RelightBackend;
