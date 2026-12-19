import { DataTexture } from 'three';
import type { Mat4 } from '../math';
/** Transforms per texture row. The shader's palette lookup hard-codes this. */
export declare const PALETTE_ROW_SLOTS = 512;
/**
 * The per-splat table of skinning matrices, stored as a float texture: three
 * RGBA texels per transform, {@link PALETTE_ROW_SLOTS} transforms per row.
 *
 * Slot 0 is reserved for identity and is what unmapped influences point at.
 */
declare class TransformPalette {
    private _texture;
    private _data;
    private _dirty;
    private _nextIdx;
    private readonly _identity;
    constructor(initialSize?: number);
    /**
     * The backing texture. Replaced when the palette grows, so read it each
     * frame rather than holding on to it.
     */
    get texture(): DataTexture;
    /**
     * The backing array: twelve floats per slot, three row-major vec4 rows.
     * Replaced when the palette grows, like {@link TransformPalette.texture}.
     */
    get data(): Float32Array;
    /** Incremented every time {@link TransformPalette.upload} reports a change. */
    version: number;
    /** Slots the palette can hold before it has to grow. */
    get capacity(): number;
    private _realloc;
    getTransform(index: number, transform: Mat4): void;
    setTransform(index: number, transform: Mat4): void;
    /** Flag the texture for re-upload if anything changed. Returns whether it did. */
    upload(): boolean;
    /** Reserve `num` consecutive slots and return the index of the first. */
    alloc(num?: number): number;
    free(num?: number): void;
    dispose(): void;
}
export { TransformPalette };
