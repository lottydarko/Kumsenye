/**
 * Character-bundle reader: the dispatch table and the public entry point.
 *
 * ONE top-level branch, and legacy behind one door:
 *
 *     magic == VIGGCHAR  ->  look `version` up in VERSION_HANDLERS
 *     otherwise          ->  legacy/
 *
 * That is the whole structure, and it is the point of it: adding version N+1
 * costs one module under `vN/` and one line in the table below, and removing a
 * version costs deleting exactly those two things. If a change to support a new
 * version has to touch an existing handler, the decomposition is not real.
 * (Character-bundle format spec, "Reader architecture", R1-R5.)
 *
 * The only bytes read before dispatch are the 16 container bytes. Nothing here
 * sniffs the payload, peeks at the header, tries a parse, or consults the
 * filename, the extension, the URL or the MIME type - the `.vsplat` extension
 * is advisory and says nothing this reader may act on.
 */
import { CharacterBundleError } from './types';
import type { DecodeResult } from './types';
/**
 * Read a character bundle of any container this reader implements.
 *
 * @param file - the whole file as a read-only byte buffer.
 * @returns the decoded bundle in the version-independent output type, plus the
 * buffers a worker may transfer rather than copy. A caller cannot tell from the
 * result which handler ran.
 * @throws {CharacterBundleError} carrying the spec's error category.
 */
declare function parseCharacterBundle(file: ArrayBuffer): Promise<DecodeResult>;
export { parseCharacterBundle, CharacterBundleError };
export type { DecodeResult };
