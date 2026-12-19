/**
 * The shared tables of the character code, by version.
 *
 * A code is an index into these as much as it is data, so a set of tables is
 * never edited once codes made with it exist: a better codebook is a new
 * version, added here beside the old one, and old codes keep decoding against
 * the tables they name.
 */
import { type CodeTables } from './codec';
/** The table set new codes are written with. */
export declare const CHARACTER_CODE_TABLES_VERSION = 1;
/** Every table version this build can decode. */
export declare function characterCodeTableVersions(): number[];
/**
 * Wrap the two table files as {@link CodeTables}. The bytes are checked against
 * the known sets, so a truncated download or a file from somewhere else fails
 * here rather than decoding characters into noise.
 *
 * @param shape - `shape-<n>.f32`: little-endian float32, six per codebook row.
 * @param bones - `bones.u16`: little-endian uint16, three per pattern.
 */
export declare function tablesFromBuffers(shape: ArrayBuffer, bones: ArrayBuffer): CodeTables;
/**
 * The tables that ship inside this package, so a game needs no file beside
 * its bundle and no network to decode a code. They live in a module of their
 * own that is imported on the first call - about 460 KB of text, 440 KB once
 * unpacked - so an application that never calls this does not carry them.
 *
 * @param version - Which set; the current one by default.
 */
export declare function loadCharacterCodeTables(version?: number): Promise<CodeTables>;
