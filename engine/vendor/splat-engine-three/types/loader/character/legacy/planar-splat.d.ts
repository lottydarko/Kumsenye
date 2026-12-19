/**
 * Planar character-splat decoder - the payload half of `VFCHARB2`.
 *
 * A planar container stores one contiguous, component-major byte plane per
 * attribute (all x, then all y, then all z) instead of the per-splat records
 * `VFCHARB1` uses. Two precision modes share the one layout:
 *
 *   `fp16` - the same half-float values the shipping v2 `VFCHARB1` bundle
 *            carries, only re-laid-out. It decodes bit-identically to the v2
 *            path, which is what makes it the control when judging q23.
 *   `q23`  - ~23 B/gaussian: u16 position against per-file bounds, u8 rotation
 *            (w derived), u8 log-scale, u8 logit-opacity, u8 weights (the last
 *            one derived), bone indices through a per-file palette.
 *
 * This module is deliberately free of Worker glue so it can be driven directly
 * (from `binary-gsplat-worker.ts`, and from a plain Node process when the
 * decode is being compared against the Python reference implementation).
 */
/**
 * Magic -> the `format` string a file under that magic must declare.
 *
 * The MAGIC is the container generation and the one field this decoder refuses
 * to guess at: a planar payload published under `VFCHARB1` would sail past
 * every version check in the interleaved reader and decode to silent garbage.
 * `format` is then checked as well - dispatching on `version` alone is exactly
 * how a file can be misparsed without anything throwing.
 *
 * `VSPLAT01` is the pre-release prototype of the same layout. It is kept
 * readable so the `.vsplat` LOD/quantisation A/B rig keeps working, and because
 * routing it through this same decoder means the prototype exercises the
 * production code path rather than a copy of it.
 */
declare const PLANAR_CONTAINERS: Record<string, string>;
/** First planar `version`. `1` = fp32 interleaved, `2` = fp16 interleaved. */
declare const FIRST_PLANAR_VERSION = 3;
type PlaneDtype = 'f32' | 'f16' | 'u16' | 'u8';
/**
 * Per-plane compression codec, as written in the header.
 *
 * WHY DEFLATE AND NOT BROTLI OR ZSTD, which both compress ~10% better: these
 * three are the only formats `DecompressionStream` accepts, and the equivalents
 * (`GZipStream` / `DeflateStream`) are in the .NET base library, so a file with
 * compressed planes decodes on both targets with ZERO shipped decoder. Browsers
 * expose brotli and zstd only to the HTTP layer, never to script, so choosing
 * either would put a WASM decoder on the critical path of every character load.
 *
 * In-file compression is for platforms with no HTTP layer (Unity
 * StreamingAssets, AssetBundles, local files). On the web the file is served
 * flat with `Content-Encoding: br` instead, which is free and compresses
 * better. This decoder honours whichever the file declares.
 */
type PlaneCodec = 'gzip' | 'deflate' | 'deflate-raw';
interface PlaneInfo {
    offset: number;
    /** Bytes IN THE FILE - the compressed size when `compression` is set. */
    length: number;
    dtype: PlaneDtype;
    /** Values per splat. Stored COMPONENT-major: all c0, then all c1, ... */
    components: number;
    count: number;
    compression?: PlaneCodec;
    /** Bytes after inflation. Normative when `compression` is set. */
    uncompressedLength?: number;
}
interface PlanarHeader {
    format: string;
    version: number;
    precision: 'fp16' | 'q23';
    numSplats: number;
    numBones: number;
    topK: number;
    bounds: {
        min: number[];
        max: number[];
    };
    /** q23 only - normative, positions cannot be reconstructed without them. */
    logScale?: {
        min: number[];
        max: number[];
    };
    logitOpacity?: {
        min: number;
        max: number;
    };
    bonePalette?: number[];
    joints?: {
        count: number;
    };
    /** Free-form; informational. The plane table is what the decoder obeys. */
    encoding?: {
        planeCompression?: PlaneCodec | null;
    };
    planes: Record<string, PlaneInfo>;
}
/** The 8-byte ASCII magic, or `''` when the buffer is too short to have one. */
declare function readMagic(buffer: ArrayBuffer): string;
/** True when `magic` names a planar container this module can decode. */
declare function isPlanarMagic(magic: string): boolean;
/**
 * Decode a planar character bundle into the Float32 arrays the GPU pipeline
 * expects, plus the skinning and joint data.
 *
 * Returns the same shape `parseBinaryGsplat` returns for the interleaved
 * container (minus the animation chunk, which planar files do not carry - clips
 * are registered separately), so both feed one `loadBinaryGsplat`.
 */
declare function parsePlanarSplats(buffer: ArrayBuffer): Promise<{
    result: {
        header: PlanarHeader;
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
        animationArray: Float32Array | null;
        animNumFrames: number;
        animNumBones: number;
        jointsArray: Float32Array<ArrayBufferLike> | null;
        nativeFloat16: boolean;
        planeCompression: PlaneCodec | null;
    };
    transferables: ArrayBuffer[];
}>;
export { parsePlanarSplats, readMagic, isPlanarMagic, PLANAR_CONTAINERS, FIRST_PLANAR_VERSION };
export type { PlanarHeader, PlaneInfo, PlaneCodec, PlaneDtype };
