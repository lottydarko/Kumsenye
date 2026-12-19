/**
 * Character code: a VIGGCHAR v1 `.vsplat` character squeezed into a text
 * string a player can copy and paste, and back again.
 *
 * Lossy. Positions drop to 11 bits an axis, scale and rotation become an index
 * into a shape codebook shared by every character, colour becomes the
 * character's own 256-entry palette, opacity drops to 4 bits and skinning to
 * 4-bit weights on every bone the file gives a splat (up to four; three can be
 * asked for to make the code shorter). Splats come back in Morton order, not
 * the order they went in.
 *
 * The shared tables (`CodeTables`) are needed on both sides and are part of
 * the format: a code decodes only against the tables it was made with. Each
 * published set of tables has a version, which a code carries; the sets this
 * package knows are in `tables.ts`, and `loadCharacterCodeTables` hands out
 * the copy that ships inside it.
 */
export interface CodeTables {
    /**
     * Which published set of tables this is. A code records the version it was
     * made with and decodes only against that one.
     */
    version: number;
    /** Shape codebook, `shapeCount` rows of [ln scale x, y, z, rotation x, y, z * ROT_WEIGHT]. */
    shape: Float32Array;
    shapeCount: number;
    /** Bone patterns, most common first: rows of three rig bone ids. */
    bones: Uint16Array;
}
export interface EncodeStats {
    splats: number;
    bytes: number;
    /** Compressed bytes per section. */
    sections: Record<string, number>;
    /** Share of splats whose bone triple was not in the dictionary. */
    boneMisses: number;
}
/** @internal */
export declare function crc32(b: Uint8Array, from?: number): number;
/** Encode a `.vsplat` character into code bytes. */
export interface EncodeOptions {
    /**
     * Bone influences kept per splat. Four (the default) is what the file holds,
     * so joints bend as they do in the original. Three makes the code about 6%
     * shorter and CPU skinning cheaper, at the cost of the weakest influence.
     */
    bonesPerSplat?: 3 | 4;
}
export declare function encodeCharacter(vsplat: ArrayBuffer, tables: CodeTables, options?: EncodeOptions): Promise<{
    bytes: Uint8Array;
    stats: EncodeStats;
}>;
/**
 * Which version of the shared tables a code was made with, without decoding
 * it: what to pass to `loadCharacterCodeTables` before {@link decodeCharacter}.
 * Checks the code's envelope on the way, so it throws what decoding would for
 * text that is not a code, is cut short or is damaged.
 */
export declare function codeTablesVersion(code: Uint8Array): Promise<number>;
/** Decode code bytes back into a VIGGCHAR v1 `.vsplat` buffer any engine build loads. */
export declare function decodeCharacter(code: Uint8Array, tables: CodeTables): Promise<ArrayBuffer>;
/** Code bytes as pasteable text. */
export declare function codeToText(bytes: Uint8Array): string;
/** Pasted text back to code bytes. Whitespace is ignored; any other foreign character is an error. */
export declare function textToCode(text: string): Uint8Array;
