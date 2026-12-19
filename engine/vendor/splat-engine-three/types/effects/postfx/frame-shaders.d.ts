import type { PostFXShaderSource } from './program';
/** The parts of the compose shader a frame's settings switch on. @internal */
export interface ComposeVariant {
    toneMapping: number;
    bloom: boolean;
    grading: boolean;
    vignette: boolean;
    sharpen: boolean;
}
/** A stable key for a {@link ComposeVariant}, for caching its program. @internal */
export declare function composeVariantKey(v: ComposeVariant): string;
/** The compose pass for `v`: scene (+ bloom) → grading → tone map → vignette → sRGB. @internal */
export declare function composeSource(v: ComposeVariant): PostFXShaderSource;
/** Half-resolution copy of the scene that feeds the bloom chain, negatives removed. @internal */
export declare const BLOOM_PREFILTER: PostFXShaderSource;
/** One 13-tap downsample of the bloom chain. @internal */
export declare const BLOOM_DOWNSAMPLE: PostFXShaderSource;
/** One 9-tap tent upsample, added onto the level below it. @internal */
export declare const BLOOM_UPSAMPLE: PostFXShaderSource;
