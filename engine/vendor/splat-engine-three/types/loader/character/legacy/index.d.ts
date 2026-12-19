/**
 * The legacy door.
 *
 * Everything whose first 8 bytes are not `VIGGCHAR` arrives here, and nothing
 * else does. Behind it are the two container generations that shipped before
 * the format was respecified:
 *
 *   `VFCHARB1` -> interleaved per-splat records (v1 fp32, v2 fp16)
 *   `VFCHARB2` -> planar byte planes (v3; fp16 or q23 precision)
 *   `VSPLAT01` -> the pre-release prototype of the planar layout
 *
 * These readers are PERMANENT, not migration scaffolding. Files already in
 * storage keep their old magic forever - there is no backfill - so this module
 * is kept indefinitely and its decoders are moved, never improved. What it is
 * NOT is entangled: it is one branch of one top-level `if`, it imports nothing
 * from `../v1/`, and `../v1/` imports nothing from it.
 *
 * These containers spell `version` as one global lineage across two magics,
 * which is precisely the accretion `VIGGCHAR` exists to end. Nothing about that
 * lineage leaks past this file: the dispatcher upstream never reads it, and the
 * bundle handed back is the same version-independent shape `v1/` returns.
 */
import type { DecodeResult } from '../types';
/**
 * Decode a bundle in one of the pre-`VIGGCHAR` containers.
 *
 * The container is identified by SNIFFING THE 8-BYTE MAGIC and never by the
 * filename or a header key - both generations arrive through the same URLs,
 * with no out-of-band type information, so the bytes are the only honest
 * answer. Anything this door does not recognise throws with the magic it
 * actually found.
 */
declare function decodeLegacyBundle(file: ArrayBuffer): Promise<DecodeResult>;
export { decodeLegacyBundle };
