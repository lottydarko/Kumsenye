/**
 * Splat cloud -> {@link ProxyMeshInput}.
 *
 * Three conversions the voxelizer deliberately does NOT do for you, because
 * doing them would give a pure geometry module opinions about our container
 * format:
 *
 * 1. **Unpack.** A {@link Splat} keeps its gaussians in the texel streams the
 *    shaders read; the voxelizer wants one `[x,y,z]` stream and one alpha per
 *    splat, because that is what every other mesh pipeline in the world wants.
 * 2. **Decode the alpha.** `packSplats` already ran the sigmoid and stored the
 *    ALPHA as a half float, so it is decoded here, never pushed through
 *    {@link alphaFromLogits} a second time - thresholding a twice-sigmoided
 *    value against 0.04 keeps every splat, and fails silently by producing a
 *    mesh that is merely a bit too fat.
 * 3. **Remap the bone indices.** A bundle's weights are authored against the
 *    SOURCE rig (often 1185 or 441 bones); the armature the proxy will be
 *    skinned by is usually the 86-bone body rig. `buildSourceBoneRemap` is the
 *    same mapping `initializeSplatBoneMapping` applies to the GPU bone
 *    textures, so the proxy and the splats end up following the same bones.
 *
 * Internal. `SplatRelight` is the consumer.
 */
import type { Armature } from '../armature';
import type { SplatEngine } from '../engine';
import type { PackedSplats } from '../splat/packed-splats';
import type { Splat } from '../splat/splat';
import type { ProxyMeshInput } from './voxelizer';
/**
 * Pull the rest positions, alpha and (when the splat is skinned) armature-space
 * bone influences out of a loaded splat.
 *
 * Positions come out in BIND space - the space `Armature.inverseBindPose`
 * undoes - so a mesh built from them is skinned by `boneWorld * inverseBind`
 * straight into world space.
 *
 * Allocates the whole input. Call it once per character, not once per rebuild:
 * the voxel knobs are what move while tuning and none of this depends on them.
 */
export declare function proxyInputFromSplat(splat: Splat, armature: Armature | null, engine: SplatEngine): ProxyMeshInput;
/** Every splat's alpha, decoded from the half float `packSplats` stored. */
export declare function alphasOf(packed: PackedSplats): Float32Array;
