import { StorageBufferAttribute } from 'three/webgpu';
type Node = any;
/** Sort keys are 16 bits, sorted as two 8-bit digits. */
export declare const SORT_KEY_BITS = 16;
/**
 * A stable least-significant-digit radix sort over 16-bit keys, in compute.
 *
 * Stability is the point. The obvious GPU counting sort - histogram, prefix
 * sum, then every element claiming its slot with an atomic add - leaves the
 * order inside a bucket to whichever thread wins the race, and that changes
 * from frame to frame. For splats sharing a depth bucket (a surface seen
 * face-on is full of them) the result is visible shimmer on a perfectly still
 * frame. Here ties always resolve in element-index order, exactly as a CPU
 * counting sort does, so a still frame is bit-stable.
 *
 * Each digit takes three steps:
 *
 *   histogram  count digits per block of {@link BLOCK} consecutive elements
 *              (atomic adds; counts do not depend on thread order).
 *   prefix     for each digit, in parallel, walk the blocks turning counts
 *              into starting offsets; then one thread turns the 256 digit
 *              totals into digit bases.
 *   scatter    one invocation per block walks its elements in order, placing
 *              each at its digit's running offset.
 *
 * The first digit's histogram is folded into the caller's own per-element
 * pass through {@link GpuRadixSort.countFirstDigit}, saving a dispatch.
 */
export declare class GpuRadixSort {
    readonly count: number;
    /** Write each element's key here (`uint`, low 16 bits significant) before {@link GpuRadixSort.sortNodes} run. */
    readonly keysWrite: Node;
    /** Element indices in ascending key order, valid after {@link GpuRadixSort.sortNodes} have run. */
    readonly orderRead: Node;
    /** Run before the pass that writes keys: clears both digit histograms. */
    readonly resetNode: Node;
    /** Run, in order, after the pass that writes keys. */
    readonly sortNodes: Node[];
    /** Every buffer the sort allocated, for the owner to free with its nodes. */
    readonly attributes: StorageBufferAttribute[];
    private readonly _firstHistogram;
    constructor(count: number);
    /**
     * Count `key`'s low digit for the element at `index`. Call from inside the
     * compute pass that writes the keys.
     */
    countFirstDigit(index: Node, key: Node): void;
}
export {};
