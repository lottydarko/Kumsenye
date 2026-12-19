export declare const SplatQuality: {
    /**
     * Alpha at which a splat's quad is allowed to end, so each one is sized to
     * the radius its own opacity actually reaches instead of to the worst case.
     * **The first knob to reach for on a weak GPU.**
     *
     * The fragment stage multiplies a gaussian falloff by the splat's opacity
     * and discards anything below 1/255, so a quad drawn out to where that
     * product is already below the cutoff spends fragments on a ring that
     * cannot put ink on the screen. Raising the cutoff shrinks every quad. What
     * it costs is a harder edge on each splat, which shows first on soft things
     * - hair, fabric, anything semi-transparent.
     *
     * Takes effect on the next frame; nothing is reloaded and nothing is lost,
     * so it is safe to drive from a frame-rate governor.
     *
     * | Value | What it is for |
     * |---|---|
     * | `1 / 255` | Exactly the behaviour before this knob existed. Changes nothing at all: below it a fragment is discarded anyway, so the quad it trims was drawing nothing. |
     * | `8 / 255` | What the Unity build ships. The conservative end. |
     * | `12 / 255` | **The default here.** |
     * | `16 / 255` | **Low-end phones, and the floor.** Still 43.7 dB overall and 34.8 dB on the face, which the Unity build calls invisible at arm's length. |
     * | above `16 / 255` | Not on this project. The Unity build measures a further -7% at 24/255, but the edges are visibly harder by then; a device that needs more should spend it on {@link SplatQuality.pruneRatio}, the renderer's pixel ratio, or a distance LOD, none of which harden every silhouette in the frame. |
     *
     * Measured on a Mali-G57 with three characters, against 8/255: 12/255 -7%,
     * 16/255 -12%, 24/255 -19%. Measured here on an Apple GPU where fragments
     * are the bottleneck, against 1/255: 8/255 -29%, 16/255 -42%, 24/255 -50%.
     * Where the main thread is the bottleneck instead - the WebGL backend with
     * animated characters - it is free but buys nothing; see the README's
     * Tuning section for which case a scene is in.
     */
    quadAlphaCutoff: number;
    /**
     * Drop splats whose projected size falls below this radius in pixels, for
     * every splat at once. `0` (the default) draws everything.
     *
     * The same test as the per-splat {@link Splat.minPixelSize}; the larger of
     * the two wins, so a global floor cannot un-cull a splat an application
     * already asked to cull. Removes distant crowd splats that cannot contribute
     * more than a fraction of a pixel.
     */
    screenSizeCull: number;
    /**
     * Peak opacity a splat must reach to be kept when a character or scene is
     * loaded. `0` keeps everything.
     *
     * A splat's alpha at its centre IS its opacity - the gaussian only falls
     * off from there - so the faintest splats in a bundle are ones that paint
     * almost nothing from any camera while still costing memory, a skinning
     * pass, a sort slot and a quad. This removes them outright, which is what
     * separates it from {@link SplatQuality.quadAlphaCutoff}: the cutoff
     * shrinks a splat's quad and saves rasterisation alone, this saves
     * everything, but it cannot half-remove one.
     *
     * **Applied during the decode of a CHARACTER bundle**, so it only affects
     * what is loaded afterwards - set it before the first `load()`, and changing
     * it later does nothing to characters already in the scene. It does not
     * touch `.ply` scenes, matching the Unity build, which applies it in the
     * skinned renderer and nowhere else: a scene's opacity distribution is a
     * different thing, and 0.05 measured as 8.7% of a character against 41.8%
     * of a 1M-splat room. {@link pruneSplats} is exported for an application
     * that wants to make the trade on a scene of its own. It also changes
     * {@link Splat.numSplats}, so an application that hands back a per-splat
     * array ({@link Splat.setSplatGroups}) must size that array from
     * `numSplats` after loading rather than from the file.
     *
     * | Value | What it is for |
     * |---|---|
     * | `0` | Keep every splat. The behaviour before this knob existed. |
     * | `1 / 255` | Free in the strict sense: provably pixel-identical, because a splat under the fragment shader's own discard cannot produce a pixel. Worth about 2% of a character. |
     * | `0.05` | **The default here, and what the Unity build ships.** Removes ~13% of a typical character for a difference of at most 11/255 on 1.3% of it - 58-62 dB, which does not read as a quality loss. |
     * | above `0.05` | Untested. Prefer {@link SplatQuality.pruneRatio} to go further: it is measured, and it thins every region by the same share instead of taking the faintest splats wherever they happen to be - which is disproportionately the face. |
     */
    minOpacity: number;
    /**
     * Fraction of splats removed at load by voxel-local importance, on top of
     * {@link SplatQuality.minOpacity}. `0` (the default) keeps everything, `0.5`
     * drops the least-important half of every cell.
     *
     * Importance is opacity times a splat's two largest axes - the area it
     * actually paints - ranked separately inside each spatial cell so a dense
     * region loses the same share as a sparse one rather than being deleted
     * wholesale. That per-cell quota is what keeps the face: a global ranking
     * puts the many faint facial splats at the bottom and smears it. Measured on
     * the Unity build's reference character at 0.5: 25,826 of 50,267 splats
     * remain, the frame falls 24.5% on a Mali-G57, and the face holds 43.5 dB
     * where a global rank gives 37.6.
     *
     * Applied during the decode of a character bundle, like
     * {@link SplatQuality.minOpacity}, with the same scope and the same reason
     * for being off by default.
     */
    pruneRatio: number;
    /**
     * Cell size, in metres, for {@link SplatQuality.pruneRatio}'s per-voxel
     * quota.
     *
     * 4 cm gives ~19 splats per occupied cell on the Unity build's reference
     * character - small enough that the face and the jacket are ranked apart,
     * large enough that a cell has a population to rank. A tuning constant
     * rather than a per-title knob, exposed because a character authored at a
     * different scale needs a different one.
     */
    pruneVoxelSize: number;
    /**
     * Test each splat against the depth buffer, so opaque geometry hides the
     * splats behind it. On by default.
     *
     * Unlike the Unity build, where turning this off was the single largest
     * mobile saving, this is a correctness switch here and not a performance
     * one: that build renders splats into an offscreen target and pays for the
     * test by sampling a depth texture per fragment, where this package draws
     * straight into the camera's target and gets the hardware depth test for
     * free. Turning it off makes characters draw through walls and saves
     * nothing. It is here because the behaviour is occasionally what an
     * application wants - a character deliberately drawn over the scene.
     */
    depthOcclusion: boolean;
    /**
     * Alpha at which a splat writes depth, so that a splat object drawn later
     * is hidden behind the solid parts of one drawn earlier. `0` (the default)
     * writes no depth: the behaviour before this setting existed.
     *
     * Every splat object is sorted and drawn on its own, so where two of them
     * overlap - a weapon in a hand, two fighters in a clinch, a character
     * behind a prop - whichever draws second paints over the other across the
     * whole overlap, whatever is really in front. The PlayCanvas build sorts
     * every splat on a layer together and does not have the problem. With this
     * on, each splat object follows its colour draw with a depth-only draw of
     * its solid parts: the fragments of single splats whose alpha (the
     * gaussian's falloff times the splat's opacity) reaches this value. An
     * object drawn after it depth-tests against that, so its parts behind the
     * first object's solid parts are hidden; its parts in front paint over it,
     * as they should. An object never tests against its own depth, so one that
     * overlaps nothing draws exactly as it did.
     *
     * `0.1`-`0.2` came closest to the PlayCanvas build in the A/B suite's
     * overlap cases (a staff through a hand). Lower, the faint edges of the
     * first object hide the second; higher, too little of a character is solid
     * enough to hide anything.
     *
     * What it costs:
     * - A second, depth-only draw of every splat object. Its quads are cut to
     *   where a splat is above this alpha, so the fragments are few; the vertex
     *   work, which under WebGL includes the skinning, is paid twice.
     * - Where the first object is faint but above this alpha, it hides the
     *   second outright instead of letting it show through: a harder edge
     *   where the two overlap.
     * - Where the first object is fainter than this alpha, the second still
     *   paints over it, as before.
     * - The alpha is taken after {@link Splat.setOpacity}, so an object fading
     *   out keeps hiding what is behind it at its cores until its opacity
     *   falls below this value. Opt a fading object out with its own
     *   {@link Splat.depthWriteAlpha} for the fade.
     * - Splats now hide whatever draws after them in depth: transparent meshes
     *   and particles behind a character, and post-processing that reads the
     *   depth buffer sees them.
     *
     * Read per frame. A splat's own {@link Splat.depthWriteAlpha} overrides it.
     */
    depthWriteAlpha: number;
    /**
     * Collect {@link SplatQuality.timings}. Off by default.
     *
     * The CPU stages are timed with `performance.now()`, which is cheap but not
     * free at a few calls per splat per frame, and a shipping application that
     * never reads the numbers should not pay for them.
     */
    passTimings: boolean;
    /**
     * Per-stage cost of the last frame in which {@link SplatQuality.passTimings}
     * was on, in milliseconds, summed over every splat that ran that stage.
     *
     * These are main-thread times, which is the measurement that matters for
     * this package: under `WebGLRenderer` the per-character CPU cost - skinning
     * every centre to feed the sort, then the sort - is what limits how many
     * characters a scene can carry, and neither stage exists on the GPU
     * timeline. `skin` and `sort` are zero under `WebGPURenderer`, where both
     * happen in compute; `splatsDrawn` and `splatsTotal` are meaningful on both,
     * and differ when {@link SplatQuality.screenSizeCull} or a count LOD is
     * reducing what is submitted.
     *
     * These describe the most recent pass in which any splat drew, so read them
     * after your render call. A pass that drew no splats leaves the previous
     * numbers in place rather than zeroing them - a zero and "nothing happened"
     * would otherwise read the same, which is the mistake the Unity build's
     * equivalent made and spent a long time chasing.
     */
    timings: {
        /** CPU skinning of splat centres, i.e. `Splat.ensureCenters`. */
        skin: number;
        /** The depth sort, where it runs on the main thread. */
        sort: number;
        /** Uniform and buffer updates in `beforeRender`, excluding skin and sort. */
        prepare: number;
        /** Splat instances submitted to the GPU this frame. */
        splatsDrawn: number;
        /** Splat instances those draws could have covered at full detail. */
        splatsTotal: number;
    };
    /** Restore every knob to its default. Call when tearing the engine down. */
    resetStatics(): void;
};
/** The depth-write alpha for one splat: its own setting, or else the global one. `0` is off. */
export declare function effectiveDepthWriteAlpha(splatAlpha: number | null): number;
/** The effective sub-pixel cull for one splat: its own floor or the global one. */
export declare function effectiveMinPixelSize(splatMinPixelSize: number): number;
/**
 * Add a CPU skinning measurement for the frame now being prepared.
 * @internal
 */
export declare function addSkinTime(ms: number): void;
/**
 * Open this pass's timing accumulation, clearing it when `source` - the splat
 * reporting - has already contributed, which means a new pass has begun.
 * Called by every backend before it adds to {@link SplatQuality.timings}.
 *
 * @internal
 */
export declare function beginFrameTimings(source: object): void;
