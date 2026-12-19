/**
 * Shared data shapes used across the loader, skeletal and splat layers.
 */
/**
 * Rig description handed to {@link Armature}.
 *
 * The `stdMale*` field names are inherited from the skeleton library and mean
 * "the rest pose this armature binds to", whichever rig that is.
 */
export interface ArmatureData {
    numBones: number;
    /** Flat `[x,y,z] * numBones` rest translations carried by the character bundle. */
    joints?: Float32Array;
    /** Whether the bundle's geometric corrections are baked into its splats and joints. */
    corrected?: boolean;
    /** Whether `joints` is this character's own vetted rest pose. */
    restIsPerCharacter?: boolean;
    skeleton?: Int32Array;
    stdMaleRestTranslations?: Float32Array;
    stdMaleRestRotations?: Float32Array;
    stdMaleParents?: Int32Array;
    /**
     * This rig's own bone names, index-aligned with the arrays above. Set for a
     * rig that is not one of the bundled skeletons (a mesh character's GLB
     * skeleton); name lookups then read these instead of the scene's library.
     */
    boneNames?: string[];
}
/** Per-splat skinning influences, `K` slots per splat. */
export interface SplatWeights {
    /** `numSplats * K` rig bone indices. */
    indices: Uint16Array;
    /** `numSplats * K` weights, matching `indices`. */
    weights: Float32Array;
}
export type { SkeletonLibrary } from './loader/skeleton';
