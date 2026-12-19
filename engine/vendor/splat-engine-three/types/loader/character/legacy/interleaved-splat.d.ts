/**
 * Interleaved character-splat decoder - the payload half of `VFCHARB1`.
 *
 * MOVED, NOT REWRITTEN. This is `binary-gsplat-worker.ts`'s `parseBinaryGsplat`
 * verbatim, lifted out of the worker glue so the legacy readers sit behind one
 * door (`../index.ts`). It decodes files that are already in storage and will
 * stay there - there is no backfill - so any behaviour change here is a
 * regression, and it keeps its own vocabulary: this container talks about
 * CHUNKS, where the planar one talks about PLANES and `VIGGCHAR` talks about
 * BLOCKS.
 *
 * `version` here numbers one global bundle lineage across both legacy magics
 * (1 = fp32 interleaved, 2 = fp16 interleaved, 3 = planar), which is exactly the
 * accretion `VIGGCHAR` was shaped to end.
 */
/** The interleaved container: per-splat records, v1 (fp32) and v2 (fp16). */
declare const CHARACTER_BUNDLE_MAGIC = "VFCHARB1";
interface BundleChunk {
    offset: number;
    length: number;
    stride?: number;
}
interface AssetHeader {
    format: string;
    version: number;
    numSplats: number;
    numBones: number;
    bounds: {
        min: number[];
        max: number[];
    };
    encoding?: {
        /**
         * Bundle-wide field precision. `'fp16'` means pos/scale/rot/opacity and
         * the weights chunk's per-splat weights are stored as IEEE 754 half-floats
         * (read 2 bytes / value, expanded to Float32 on parse). `'fp32'` or
         * missing = legacy raw float32 (the v1 layout). RGB stays uint8 and bone
         * indices stay uint16 either way. Bumps the file size by ~42%; expanding
         * to Float32 here means GPU memory is unchanged.
         */
        precision?: 'fp16' | 'fp32';
        weights?: {
            topK: number;
            indexType: string;
            weightType: string;
            stride: number;
        };
        color?: {
            format: string;
            levels: number;
        };
    };
    chunks: {
        splats: BundleChunk;
        weights?: BundleChunk;
        joints?: BundleChunk;
        animation?: BundleChunk;
    };
    animation?: {
        format: string;
        numFrames: number;
        numBones: number;
        shape: number[];
        stride: number;
    };
    joints?: {
        count: number;
        format: string;
        stride: number;
    };
}
declare function parseBinaryGsplat(bundleBuffer: ArrayBuffer): {
    result: {
        header: AssetHeader;
        numSplats: number;
        splats: {
            x: Float32Array<ArrayBuffer>;
            y: Float32Array<ArrayBuffer>;
            z: Float32Array<ArrayBuffer>;
            scale_0: Float32Array<ArrayBuffer>;
            scale_1: Float32Array<ArrayBuffer>;
            scale_2: Float32Array<ArrayBuffer>;
            rot_0: Float32Array<ArrayBuffer>;
            rot_1: Float32Array<ArrayBuffer>;
            rot_2: Float32Array<ArrayBuffer>;
            rot_3: Float32Array<ArrayBuffer>;
            f_dc_0: Float32Array<ArrayBuffer>;
            f_dc_1: Float32Array<ArrayBuffer>;
            f_dc_2: Float32Array<ArrayBuffer>;
            opacity: Float32Array<ArrayBuffer>;
        };
        boneIndices: Uint16Array<ArrayBufferLike> | null;
        boneWeights: Float32Array<ArrayBufferLike> | null;
        animationArray: Float32Array<ArrayBufferLike> | null;
        animNumFrames: number;
        animNumBones: number;
        jointsArray: Float32Array<ArrayBufferLike> | null;
    };
    transferables: ArrayBuffer[];
};
export { parseBinaryGsplat, CHARACTER_BUNDLE_MAGIC };
