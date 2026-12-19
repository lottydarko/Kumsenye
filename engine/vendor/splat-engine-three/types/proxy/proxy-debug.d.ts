import type { Object3D } from 'three';
import type { Armature } from '../armature';
import type { Scene } from '../scene';
import type { ProxyMeshResult } from './voxelizer';
/**
 * What the overlay draws.
 *
 * - `off` - nothing. Consumers still get the mesh; only the preview stops.
 * - `voxels` - the exact cell boundary, blocky on purpose. This is what you
 *   judge {@link ProxySettings.voxelSize} against, and it stays blocky
 *   whatever finish the real mesh is using.
 * - `mesh` - the reconstructed surface, i.e. exactly what a consumer gets.
 */
export type ProxyDebugMode = 'off' | 'voxels' | 'mesh';
/** Configuration for {@link ProxyMeshDebug.create}. */
export interface ProxyMeshDebugOptions {
    /** `mesh` mode line colour, CSS hex. Default `#22d3ee`. */
    color?: string;
    /** `voxels` mode line colour, CSS hex. Default `#f59e0b`. */
    voxelColor?: string;
    /** Start in this mode. Default `off`. */
    mode?: ProxyDebugMode;
    /**
     * Hide lines behind geometry. Default `false` - the overlay reads as an
     * overlay, and splats write no depth to test against anyway.
     */
    depthTest?: boolean;
}
/**
 * Wireframe preview of a proxy mesh, skinned on the CPU by the same rig the
 * mesh is.
 *
 * The whole surface is ONE `LineSegments` whose positions are refilled each
 * drawn frame: a character proxy is thousands of quads, and an object per
 * voxel would be thousands of draws a frame.
 *
 * Edges come from {@link ProxyMeshResult.quads}, not from the triangle list.
 * The triangulation diagonals are an artefact of the index buffer, and drawing
 * them turns a readable voxel boundary into a hatched mess that hides the
 * thing you switched the overlay on to see.
 *
 * ```ts
 * const debug = ProxyMeshDebug.create(scene);
 * debug.setMesh(buildProxyMesh(input, settings));
 * debug.setVoxels(buildProxyMesh(input, { ...settings, surface: 'blocky', smoothIterations: 0 }));
 * debug.armature = character.armature;
 * debug.mode = 'voxels';
 * ```
 *
 * Internal. Not part of the published surface.
 */
export declare class ProxyMeshDebug {
    /** What to draw. Cheap to flip - no rebuild, no scene-graph churn. */
    mode: ProxyDebugMode;
    /**
     * Rig to skin the lines by. `null` draws the geometry where it was built,
     * which is right for a static capture and wrong for a character.
     *
     * The surface must be in BIND space, which is what the voxelizer produces
     * when it is fed the splats' rest positions.
     */
    armature: Armature | null;
    /**
     * Object the surface was built in the local space of, for a static proxy -
     * a splat that no armature drives. Ignored while {@link armature} is set,
     * whose chain already ends in world space. `null` draws the positions as
     * world-space.
     */
    node: Object3D | null;
    private readonly _color;
    private readonly _voxelColor;
    private readonly _material;
    private readonly _lines;
    private readonly _offPreRender;
    private _mesh;
    private _voxels;
    /** The set {@link _lines} currently holds a buffer for. */
    private _shown;
    /** `boneWorld[i] * inverseBindPose[i]`, rebuilt each drawn frame. */
    private readonly _skin;
    static create(scene: Scene, opts?: ProxyMeshDebugOptions): ProxyMeshDebug;
    private constructor();
    /** The reconstructed surface, for `mesh` mode. `null` blanks that mode. */
    setMesh(result: ProxyMeshResult | null): void;
    /**
     * The blocky cell boundary, for `voxels` mode. Pass a build made with
     * `{ surface: 'blocky', smoothIterations: 0 }` over the SAME input and voxel
     * size - previewing the cells means showing the cells, whatever finish the
     * real mesh is using.
     */
    setVoxels(result: ProxyMeshResult | null): void;
    /** Line segments the current mode would submit. For a HUD. */
    get lineCount(): number;
    destroy(): void;
    private _draw;
    /**
     * Bind-space vertices to world, by linear blend skinning.
     *
     * The chain is `boneWorld * inverseBindPose * v`, with no object transform
     * in it: the relight's skinned proxy evaluates
     * `objectWorld * inv(objectWorld) * boneWorld * invBind * v`, in which the
     * object transform cancels. Applying it here as well would put the overlay
     * somewhere the mesh is not, by exactly that transform.
     */
    private _deform;
}
