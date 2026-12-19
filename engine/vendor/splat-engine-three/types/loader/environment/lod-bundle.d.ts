/**
 * Streaming LOD bundles: a `lod-meta.json` octree manifest over chunk files
 * (SOG `meta.json`s as splat-transform writes them), each chunk holding one
 * detail level of a run of octree leaves.
 *
 * PlayCanvas streams these itself; this is the same policy over this
 * package's renderer. Every frame each leaf picks a level by its distance from
 * the camera, the chunk files those levels live in are fetched (coarser and
 * nearer first), and once a leaf's level has arrived the splats drawn are
 * rebuilt as ONE splat holding every leaf at its current level.
 *
 * One splat and not one per leaf or per chunk, because splats from separate
 * meshes are layered by draw order rather than depth (see the README): a
 * scene drawn as many meshes composites far leaves over near ones. A single
 * splat is sorted as a whole, which is what PlayCanvas's unified gsplat
 * rendering does. The price is that a level change re-uploads the scene; the
 * old splat keeps drawing until the new one has its first depth order, so the
 * switch never shows a gap.
 *
 * There is always a splat, so that render options set on it before anything
 * has streamed in carry over: until the first chunks arrive it is an empty one
 * kept out of the scene.
 */
import { Group } from 'three';
import type { SplatEngine } from '../../engine';
import { Splat } from '../../splat/splat';
/** A `lod-meta.json`, as splat-transform writes it and PlayCanvas's `GSplatOctree` reads it. */
export interface LodManifest {
    lodLevels: number;
    /** Chunk files, relative to the manifest. */
    filenames: string[];
    /** An optional splat drawn whole at every distance (a skybox), relative to the manifest. */
    environment?: string | null;
    tree: LodTreeNode;
}
interface LodTreeNode {
    bound: {
        min: number[];
        max: number[];
    };
    children?: LodTreeNode[];
    /** Leaves only: where each level of this leaf's splats is, keyed by level. */
    lods?: Record<string, {
        file: number;
        offset?: number;
        count?: number;
    }>;
}
/** Tuning for {@link LodBundle}, as `LoadLodBundleOptions` carries it. */
export interface LodBundleSettings {
    lodBaseDistance: number;
    lodMultiplier: number;
    coarseTimeoutMs: number;
    fixedLodLevel?: number;
}
/** @internal Drives one bundle; owned by its `Environment`. */
export declare class LodBundle {
    /** Carries the bundle's transform; the splat drawing it is its child. */
    readonly root: Group<import("three").Object3DEventMap>;
    readonly coarseReady: Promise<void>;
    private readonly _engine;
    private readonly _settings;
    private readonly _leaves;
    private readonly _files;
    private readonly _environmentFile;
    /** Per leaf: the level it should show now, and the level the drawn splat holds (-1: none). */
    private readonly _desired;
    private readonly _drawn;
    private readonly _distance;
    private _rangeMin;
    private _rangeMax;
    private _drawnEnvironment;
    private _splat;
    /** The splat being swapped in, drawing alongside {@link _splat} until its first sort lands. */
    private _incoming;
    private _loadsInFlight;
    private _coarsePinned;
    private _coarseTimer;
    private _resolveCoarse;
    private _coarseOpenedFrame;
    private readonly _removeUpdater;
    private _destroyed;
    constructor(engine: SplatEngine, manifestUrl: string, manifest: LodManifest, settings: LodBundleSettings);
    /** The splat drawing the bundle now: empty, and not in the scene, until its first chunks have arrived. */
    get splat(): Splat;
    destroy(): void;
    private _update;
    /** Each leaf's level for this frame, from its distance to the camera. */
    private _chooseLevels;
    /**
     * Distance from the camera to each leaf's box, in the bundle's local space,
     * scaled as PlayCanvas scales it: by the bundle's world scale, by the field
     * of view relative to 45 degrees (a narrower view sees farther, so detail
     * holds out longer), and up to 1.5x for a box behind the camera.
     */
    private _evaluateDistances;
    /** Start downloads for the chunks the chosen levels need: coarser levels first, then nearer leaves. */
    private _requestFiles;
    private _load;
    /**
     * What each leaf can draw this frame: its chosen level once that chunk is
     * in, else whatever it draws already, so a level change never opens a hole.
     * When that differs from what is drawn, build the splat that draws it.
     * One swap at a time: the next waits for the last one's first sort.
     */
    private _rebuildIfChanged;
    /** One splat set holding every leaf at its level in `levels`, plus the environment splat. */
    private _composite;
    private _swapIn;
    /** Retire the old splat once the incoming one draws a sorted frame. */
    private _finishSwap;
    private _unloadIdleFiles;
    /**
     * While pinned to the coarsest level: open the full range once every leaf
     * draws it, or once the stall guard fires. The guard is armed by the first
     * frame, not at load - nothing streams until frames run, and a game may
     * show a menu for a while first - and pushed back while chunks are still
     * arriving, so a slow connection streaming steadily is not a stall.
     */
    private _watchCoarse;
    private _openRange;
}
export {};
