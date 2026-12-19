import type { SkeletonLibrary } from '../types';
import type { Splat } from './splat';
/**
 * Build the source→target bone remap when the splat's `.bin` bundle was
 * authored against a wider skeleton than the armature uses (e.g. a 1185-bone
 * source on the 86-bone std-male rig, or a 441-bone full body+facial source
 * on the 86-bone body rig).
 *
 * Returns `null` when no remap is needed (source and target bone counts
 * match) or when the skeleton library doesn't carry enough naming metadata to
 * resolve the mapping. Unmapped bones in the result are `-1`, except facial
 * bones (`FACIAL_*`), which fall back to the `head` bone so the splats track
 * head motion rather than snapping to root.
 */
export declare function buildSourceBoneRemap(splat: Splat, numBones: number, skeletonLibrary: SkeletonLibrary | undefined): Int32Array | null;
/**
 * Allocate the splat's slice of the shared transform palette and rewrite its
 * bone-index texture so each splat's K influences point at the palette slots
 * the armature will write into.
 *
 * Splats with no resolvable target bone (typically facial influences on a
 * body-only rig that can't fall back to `head`) get weight 0 - they stay at
 * rest instead of snapping to bone 0.
 *
 * Returns the first palette index allocated for this splat's bone block.
 * Palette slot for bone `i` is always `firstIdx + i`.
 */
export declare function initializeSplatBoneMapping(splat: Splat, numBones: number, skeletonLibrary: SkeletonLibrary | undefined): number;
/**
 * Walk the splat's per-influence bone-index buffer and return the sorted list
 * of distinct bone indices it actually references. Used to skip palette writes
 * for bones no splat influences (e.g. a 441-bone rig where ~half the bones are
 * facial and the splat has no facial weights).
 *
 * Returns an empty `Int32Array` when the splat has no weights data - callers
 * treat that as "fall back to walking every bone."
 */
export declare function buildSplatBoneIndexList(splat: Splat, numBones: number, firstPaletteIdx: number): Int32Array;
