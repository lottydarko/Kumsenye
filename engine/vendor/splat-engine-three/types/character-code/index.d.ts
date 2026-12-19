/**
 * Character code: a `.vsplat` character as text a player can copy and paste.
 *
 * ```ts
 * import { decodeCharacterCode } from '@viggle/splat-engine-three/character-code';
 * import { VSplatLoader } from '@viggle/splat-engine-three';
 *
 * const character = await new VSplatLoader().parseAsync(await decodeCharacterCode(pastedText));
 * ```
 *
 * A separate entry of the package: nothing here is loaded by an application
 * that does not import it.
 */
import { type EncodeOptions, type EncodeStats } from './codec';
export { codeTablesVersion, codeToText, decodeCharacter, encodeCharacter, textToCode } from './codec';
export type { CodeTables, EncodeOptions, EncodeStats } from './codec';
export { CHARACTER_CODE_TABLES_VERSION, characterCodeTableVersions, loadCharacterCodeTables, tablesFromBuffers, } from './tables';
/**
 * Pasted text to a VIGGCHAR v1 `.vsplat` buffer, which `VSplatLoader.parseAsync`
 * and `Character.load` read like any other. Uses the tables inside the
 * package, in the version the code names, so a code made with an older set
 * still decodes after a newer one ships. Throws an `Error` whose message says
 * what is wrong with the text: not a code, cut short, damaged, or made with
 * tables this build does not have.
 */
export declare function decodeCharacterCode(text: string): Promise<ArrayBuffer>;
/** A `.vsplat` character to pasteable text, with the current tables. */
export declare function encodeCharacterCode(vsplat: ArrayBuffer, options?: EncodeOptions): Promise<{
    text: string;
    stats: EncodeStats;
}>;
