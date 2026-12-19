import type { Camera, Object3D, RenderTarget } from 'three';
import type { Scene } from '../../scene';
/**
 * three.js layers the effects' silhouette masks render on. Tagged objects are
 * on them only while their mask draws, so a game's own use of layers, or a
 * character re-layering its splats, never meets them; nothing else may use
 * these two.
 * @internal
 */
export declare const PIXELART_MASK_LAYER = 31;
/** @internal */
export declare const OUTLINE_MASK_LAYER = 30;
/**
 * A tagged object: anything with an `Object3D`, or a character (an object with
 * `splats`, each with an `object3D`), whose every level of detail is tagged so
 * the mask follows whichever level is drawing.
 *
 * @group PostFX
 */
export type MaskTarget = Object3D | {
    splats: ReadonlyArray<{
        object3D: Object3D;
    }>;
};
/** The objects a {@link MaskTarget} stands for. @internal */
export declare function maskRoots(target: MaskTarget): Object3D[];
/**
 * Render the silhouettes of `roots` (their subtrees too where `recursive`)
 * into `target`, cleared to transparent black: alpha is the coverage, which is
 * all the effects read. Everything draws with its own material, so a splat's
 * mask follows its pose and opacity with no shader of its own; it does not
 * re-sort either, as the camera is the scene's own. Lights are not on the
 * layer, so meshes draw unlit, which leaves their alpha as it is.
 *
 * With `occlude`, the rest of the scene's depth is laid down first, so the
 * silhouettes are hidden where something stands in front of them - the
 * PlayCanvas build's pixel-art mask, which shares the scene's depth. Its
 * outline mask does not: an outline shows through walls.
 * @internal
 */
export declare function renderMask(scene: Scene, camera: Camera, roots: Iterable<{
    root: Object3D;
    recursive: boolean;
}>, layer: number, target: RenderTarget, occlude?: boolean): void;
