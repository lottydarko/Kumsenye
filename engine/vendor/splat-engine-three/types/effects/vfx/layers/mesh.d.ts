/**
 * Mesh layer - procedural primitives (sphere / ring / spike / quad) with
 * animated material params, optional fan-out instancing, and an animated
 * scale/opacity/color stack driven by keyframes + sin pulses.
 *
 * Unlit `MeshBasicMaterial`s, so the same objects draw under WebGLRenderer
 * and WebGPURenderer. The PlayCanvas build drew these with a
 * StandardMaterial whose only contribution was its emissive colour; that is
 * the basic material's colour here.
 */
import { BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import type { Object3D } from 'three';
import type { CurvePoint, ColorCurvePoint, VfxLayerBase } from '../data-types';
import type { VfxLayerBuildContext, VfxLayerInstance, VfxLayerRenderer } from '../layer-renderer';
/** @group Effects */
export type MeshShape = 'sphere' | 'ring' | 'spike' | 'quad';
/** @group Effects */
export type InstancePattern = 'single' | 'uniform-sphere' | 'uniform-circle' | 'custom';
/**
 * Fan one mesh layer out into several copies, each pointed along a direction.
 *
 * @group Effects
 */
export interface VfxMeshInstancing {
    pattern: InstancePattern;
    count: number;
    customDirections?: [number, number, number][];
}
/**
 * `1 + amplitude * sin(elapsed * frequency * 2π + offset)`, multiplied in.
 *
 * @group Effects
 */
export interface VfxSinPulse {
    amplitude: number;
    frequency: number;
    offset?: number;
}
/**
 * A procedural mesh primitive with keyframed scale, opacity and colour.
 *
 * @group Effects
 */
export interface VfxMeshLayer extends VfxLayerBase {
    type: 'mesh';
    shape: MeshShape;
    radius?: number;
    innerRatio?: number;
    segments?: number;
    width?: number;
    length?: number;
    color: [number, number, number];
    emissiveIntensity: number;
    opacity: number;
    blendMode: 'additive' | 'alpha';
    depthTest: boolean;
    depthWrite: boolean;
    cullFace: boolean;
    positionOffset: [number, number, number];
    rotation: [number, number, number];
    scale: number;
    scaleKeys?: CurvePoint[];
    opacityKeys?: CurvePoint[];
    rotationSpeed?: [number, number, number];
    colorKeys?: ColorCurvePoint[];
    extensionKeys?: CurvePoint[];
    scalePulse?: VfxSinPulse;
    opacityPulse?: VfxSinPulse;
    instancing?: VfxMeshInstancing;
}
/**
 * Unit UV-sphere (radius 1).
 *
 * @group Effects
 */
export declare function buildVfxSphereMesh(lat?: number, lon?: number): BufferGeometry;
/**
 * Flat annular ring in the XZ plane. Outer radius 1, inner = innerRatio.
 *
 * @group Effects
 */
export declare function buildVfxRingMesh(innerRatio?: number, segments?: number): BufferGeometry;
/**
 * Diamond spike pointing along +Z in [0, 1].
 *
 * @group Effects
 */
export declare function buildVfxSpikeMesh(): BufferGeometry;
/**
 * Unit billboard quad in the XY plane, centred at the origin, size 1x1, with UVs.
 *
 * @group Effects
 */
export declare function buildVfxQuadMesh(): BufferGeometry;
/**
 * One geometry per `shape + innerRatio + segments`, shared by every effect
 * that asks for it. Exported so consumers adding their own mesh-backed
 * renderers can share the same buffers. The cache owns these: do not
 * dispose them.
 *
 * @group Effects
 */
export declare function getVfxMesh(shape: MeshShape, opts?: {
    innerRatio?: number;
    segments?: number;
}): BufferGeometry;
/**
 * Renders `mesh` layers.
 *
 * @group Effects
 */
export declare class MeshLayerRenderer implements VfxLayerRenderer<VfxMeshLayer> {
    readonly type = "mesh";
    build(layer: VfxMeshLayer, ctx: VfxLayerBuildContext): VfxLayerInstance;
}
/**
 * Build a single trail "puff" (one mesh primitive + material). The trail is
 * owned by `JsonVfxInstance`, not a layer renderer, but uses the same mesh
 * cache + material construction as the mesh layer renderer.
 */
export declare function buildVfxTrailMesh(parent: Object3D, shape: MeshShape, color: [number, number, number], emissiveIntensity: number, blendMode: 'additive' | 'alpha', radius: number, name: string): {
    mesh: Mesh;
    mat: MeshBasicMaterial;
};
