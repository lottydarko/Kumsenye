/**
 * Particle layer - billboard particles with the PlayCanvas build's JSON
 * schema and its particle system's behaviour.
 *
 * The PlayCanvas build handed these layers to PlayCanvas's own
 * `ParticleSystemComponent`, so the effect data was tuned against that
 * emitter: its spawn timing (`rate` is seconds between spawns), its
 * smoothstep-interpolated graphs sampled at 32 points, its default soft-dot
 * texture and its blending. This file reproduces that emitter on the CPU -
 * the numbers below follow its GPU path, which is the one that ran on WebGL2
 * and WebGPU - and draws the result as one unlit mesh of camera-facing quads,
 * so the same code renders under both three.js renderers.
 *
 * Not reproduced: `depthSoftening` (needs a scene depth texture), and
 * `gravity`, which the PlayCanvas emitter never read either.
 */
import { Object3D } from 'three';
import type { Vec3Like } from '../../../presets/camera/camera-preset';
import type { Scene } from '../../../scene';
import type { CurvePoint, ColorCurvePoint, VfxLayerBase } from '../data-types';
import type { VfxLayerBuildContext, VfxLayerInstance, VfxLayerRenderer, VfxLayerUpdateContext } from '../layer-renderer';
/**
 * Particle emitter settings, named as PlayCanvas's particle system names them.
 *
 * @group Effects
 */
export interface VfxParticleLayer extends VfxLayerBase {
    type: 'particle';
    numParticles: number;
    lifetime: number;
    /** Seconds between spawns (a random pick between `rate` and `rate2` per particle). */
    rate: number;
    rate2?: number;
    emitterShape: 'box' | 'sphere';
    emitterRadius?: number;
    emitterExtents?: [number, number, number];
    localVelocity?: [number, number, number];
    localVelocity2?: [number, number, number];
    velocity?: [number, number, number];
    velocity2?: [number, number, number];
    initialVelocity?: number;
    /** Not applied: PlayCanvas's particle system has no gravity, so effect data never relied on it. */
    gravity?: [number, number, number];
    startAngle?: number;
    startAngle2?: number;
    scaleGraph?: CurvePoint[];
    colorGraph?: ColorCurvePoint[];
    alphaGraph?: CurvePoint[];
    rotationSpeedGraph?: CurvePoint[];
    radialSpeedGraph?: CurvePoint[];
    radialSpeedGraph2?: CurvePoint[];
    blendType: 'additive' | 'alpha';
    depthWrite: boolean;
    /** Not applied: soft particles need a scene depth texture. */
    depthSoftening?: number;
    loop: boolean;
    preWarm: boolean;
    stretch?: number;
    alignToMotion?: boolean;
    localSpace?: boolean;
    positionOffset?: [number, number, number];
}
declare class ParticleLayerInstance implements VfxLayerInstance {
    private readonly _scene;
    private readonly _node;
    private readonly _mesh;
    private readonly _layer;
    private readonly _emitter;
    private readonly _offPreRender;
    constructor(scene: Scene, node: Object3D, layer: VfxParticleLayer);
    spawn(_pos: Vec3Like): void;
    update(ctx: VfxLayerUpdateContext): void;
    reset(): void;
    dispose(): void;
    /** Editor pause/resume escape hatch. Surfaced through JsonVfxInstance. */
    setPaused(paused: boolean): void;
    private _writeVertices;
}
/**
 * Renders `particle` layers.
 *
 * @group Effects
 */
export declare class ParticleLayerRenderer implements VfxLayerRenderer<VfxParticleLayer> {
    readonly type = "particle";
    build(layer: VfxParticleLayer, ctx: VfxLayerBuildContext): VfxLayerInstance;
}
/** Type guard for the prefab's editor escape hatch `setParticlesPaused`. */
export declare function isParticleLayerInstance(inst: VfxLayerInstance): inst is ParticleLayerInstance;
export {};
