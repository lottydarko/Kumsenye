import type { SplatSource } from '../../splat/splat';
import type { ArmatureData } from '../../types';
/** A clip embedded in a legacy character bundle: per-frame, per-bone 4x4 matrices. */
export interface RawAnimationData {
    data: Float32Array;
    numFrames: number;
    numBones: number;
    keyframeFrames?: number[];
}
/** A decoded character bundle, ready to become a {@link Splat} and an {@link Armature}. */
export interface CharacterBundle {
    source: SplatSource;
    armatureData?: ArmatureData;
    animationData?: RawAnimationData;
}
/**
 * Decode a character bundle held in memory.
 *
 * Accepts every container the reader implements - `VIGGCHAR` (`.vsplat`) and
 * the legacy `.bin` layouts - and dispatches on the file's own magic, never on
 * a filename.
 *
 * Decoding runs on the calling thread. A bundle is a few megabytes and decodes
 * in single-digit milliseconds, which does not earn the packaging cost of a
 * separate worker file.
 *
 * @throws {CharacterBundleError} carrying the format spec's error category.
 */
export declare function decodeCharacterBundle(file: ArrayBuffer): Promise<CharacterBundle>;
/**
 * Fetch and decode a character bundle. With `setShareSplatResources(true)`,
 * characters loaded from one URL share the decode.
 */
export declare function loadCharacterBundle(url: string): Promise<CharacterBundle>;
/** Start downloading a character bundle; a later {@link loadCharacterBundle} reuses the bytes. */
export declare function prefetchCharacterBundle(url: string): void;
/** Decode a character bundle from bytes already in memory. */
export declare function loadCharacterBundleFromBytes(bytes: Uint8Array): Promise<CharacterBundle>;
