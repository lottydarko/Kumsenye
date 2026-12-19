/** @group Characters & Animation */
export interface SkeletonLibrary {
    boneNames?: string[];
    skeleton1185Names?: string[];
    skeleton1185StrippedNames?: string[];
    stdMaleRestTranslations?: Float32Array;
    stdMaleRestRotations?: Float32Array;
    stdMaleParents?: Int32Array;
    boneNames441?: string[];
    restTranslations441?: Float32Array;
    restRotations441?: Float32Array;
    parents441?: Int32Array;
}
export declare function getStripped1185Names(library: SkeletonLibrary): string[] | undefined;
/**
 * Build the skeleton library from inlined data.
 * No network requests - all data is bundled in the engine.
 */
export declare function loadSkeletonLibrary(): SkeletonLibrary;
