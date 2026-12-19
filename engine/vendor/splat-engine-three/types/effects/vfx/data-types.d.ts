/**
 * VFX data types - JSON-serializable definitions for data-driven VFX.
 *
 * Each VFX effect consists of one or more layers. The engine ships four
 * built-in layer types (declared via `VfxLayerTypeMap` below):
 *   - "particle" - CPU-simulated billboard particles
 *   - "mesh"     - Procedural mesh primitive (sphere/ring/spike/quad)
 *   - "sprite"   - Animated spritesheet on a quad
 *   - "shader"   - A quad / billboard / sphere drawn with shader code from the data
 *
 * The schema is the PlayCanvas build's, unchanged, so effect JSON authored
 * for it loads here as-is.
 *
 * Consumers extend the layer union by registering more renderers with
 * `VfxLayerRegistry` AND declaration-merging their layer types into
 * `VfxLayerTypeMap`.
 */
import type { VfxParticleLayer } from './layers/particle';
import type { VfxMeshLayer, MeshShape } from './layers/mesh';
import type { VfxSpriteLayer } from './layers/sprite';
import type { VfxShaderLayer } from './layers/shader';
/**
 * [normalizedTime, value] - time is 0..1 over the layer's duration.
 *
 * @group Effects
 */
export type CurvePoint = [number, number];
/**
 * [normalizedTime, r, g, b] - RGB 0..1
 *
 * @group Effects
 */
export type ColorCurvePoint = [number, number, number, number];
/**
 * Fields every layer type has.
 *
 * @group Effects
 */
export interface VfxLayerBase {
    id: string;
    name: string;
    enabled: boolean;
    startDelay: number;
    duration: number;
}
/**
 * Map of `layer.type` → concrete layer interface. The engine seeds the
 * built-in types; consumers extend this via declaration merging so
 * `VfxLayer` widens to include their custom layer types:
 *
 * ```ts
 * import type { VfxCloudLayer } from './renderers/cloud';
 * declare module '@viggle/splat-engine-three' {
 *   interface VfxLayerTypeMap { cloud: VfxCloudLayer; }
 * }
 * ```
 *
 * @group Effects
 */
export interface VfxLayerTypeMap {
    particle: VfxParticleLayer;
    mesh: VfxMeshLayer;
    sprite: VfxSpriteLayer;
    /** Generic data-driven shader layer (see `layers/shader.ts`). */
    shader: VfxShaderLayer;
}
/** @group Effects */
export type VfxLayer = VfxLayerTypeMap[keyof VfxLayerTypeMap];
/**
 * A trail of fading puffs left along the effect root's path.
 *
 * @group Effects
 */
export interface VfxTrailConfig {
    count: number;
    sampleInterval: number;
    shape: MeshShape;
    radius: number;
    color: [number, number, number];
    emissiveIntensity: number;
    maxOpacity: number;
    shrinkFactor: number;
    blendMode: 'additive' | 'alpha';
}
/**
 * One effect: its layers, length, and optional spin and trail.
 *
 * @group Effects
 */
export interface VfxEffectData {
    name: string;
    duration: number;
    loop?: boolean;
    /** Degrees per second about x, y, z, added to the root's aim. */
    rootRotationSpeed?: [number, number, number];
    trail?: VfxTrailConfig;
    layers: VfxLayer[];
}
/** @group Effects */
export type VfxDataFile = Record<string, VfxEffectData>;
