/**
 * Sprite layer - animated spritesheet on a quad. Frames advance based on
 * progress through the layer's duration; can either billboard to the camera
 * or stay in world rotation.
 */
import type { CurvePoint, VfxLayerBase } from '../data-types';
import type { VfxLayerBuildContext, VfxLayerInstance, VfxLayerRenderer } from '../layer-renderer';
/**
 * An animated spritesheet on a quad.
 *
 * @group Effects
 */
export interface VfxSpriteLayer extends VfxLayerBase {
    type: 'sprite';
    /** Path to the spritesheet image, passed through the stage's `resolveUrl`. */
    spriteSheet: string;
    cols: number;
    rows: number;
    /** Total frame count (defaults to cols * rows). */
    frameCount?: number;
    fps: number;
    loop?: boolean;
    orientation: 'billboard' | 'world';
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
    opacityKeys?: CurvePoint[];
    scaleKeys?: CurvePoint[];
}
/**
 * Renders `sprite` layers.
 *
 * @group Effects
 */
export declare class SpriteLayerRenderer implements VfxLayerRenderer<VfxSpriteLayer> {
    readonly type = "sprite";
    build(layer: VfxSpriteLayer, ctx: VfxLayerBuildContext): VfxLayerInstance;
}
