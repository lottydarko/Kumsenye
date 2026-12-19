import { Matrix4, Vector3, Vector4 } from 'three';
import type { Texture } from 'three';
/**
 * What a relight writes for one splat: the screen-space lighting it rendered
 * for the splat's proxy, and how to sample it. The splat shader projects each
 * splat centre through {@link viewProjection} into {@link texture} and
 * multiplies its colour by the lighting found there.
 *
 * The {@link SplatRelight} system owns and updates these; a splat only reads
 * them. Every field is bound by reference, so a relight updates a binding in
 * place and the next frame picks it up.
 *
 * Mirrors the PlayCanvas build's `uRelight*` work-buffer uniforms.
 *
 * @internal
 */
export declare class SplatRelightBinding {
    /** rgb = lighting, a = proxy coverage. */
    texture: Texture | null;
    /** r = shadow visibility, g = coverage. */
    shadowTexture: Texture | null;
    /** The view-projection the textures were rendered with. */
    readonly viewProjection: Matrix4;
    /** xy = 1 / texture size, z = 1 / reference luminance, w = 1 when the textures are valid. */
    readonly params: Vector4;
    /** 0..1: how much of the lighting is applied. */
    strength: number;
    readonly tint: Vector3;
    /** Lighting floor, so a splat in full shade keeps some of its colour. */
    ambient: number;
    /** 0..1: how much of the shadow is applied. */
    shadowStrength: number;
    /** 1 when the textures' rows run top-down. */
    flipY: number;
    /** 0 off, 1 lighting debug colours, 2 shadow visibility. */
    debug: number;
    /** Bumped by the relight whenever a field changes, so a backend can skip work. */
    version: number;
}
