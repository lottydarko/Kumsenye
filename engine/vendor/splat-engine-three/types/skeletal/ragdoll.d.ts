/**
 * Ragdoll: physics-driven {@link PoseProvider} for a character.
 *
 * ## Mode is strictly binary
 *
 * When the ragdoll is enabled, animation evaluation is fully replaced
 * by physics. No per-bone blend, no transition window. This is a
 * deliberate design choice - it keeps the pose write-back path simple
 * and makes it unambiguous which subsystem owns the pose at any
 * moment. If you need "the right arm goes ragdoll while the rest
 * keeps animating," this module isn't it; you'd build a partial-mask
 * pose provider on the same {@link PoseProvider} hook instead.
 *
 * ## Rig conventions
 *
 * Bodies are placed assuming each bone's bind-pose **direction** is
 * captured by `endBoneName` in the config (e.g. pelvis's direction is
 * the vector to spine_03). For terminal bones without a useful end
 * bone (head, hand, foot), the body axis defaults to the bone's
 * bind-pose **local +Y** in model space - true for UE-style rigs that
 * follow the standard humanoid bone naming (`pelvis`, `spine_NN`,
 * `upperarm_l/r`, etc.). Other rig conventions can be supported by
 * authoring a {@link RagdollConfig} that specifies `endBoneName`
 * everywhere instead of relying on the fallback.
 *
 * Ported from the PlayCanvas build. The bone math is unchanged (it runs on
 * the same `Mat4` / `Quat` kernel); the body entities become `Object3D`s
 * carrying a {@link RigidBody} in the scene's {@link PhysicsWorld}.
 *
 * @module
 * @group Ragdoll
 */
import { Object3D, Vector3 } from 'three';
import type { Armature, PoseProvider } from '../armature';
import type { PhysicsWorld } from '../physics/physics-world';
import type { RigidBody, XYZ } from '../physics/rigid-body';
import type { Pose } from './pose';
import type { RagdollConfig } from './ragdoll-config';
/**
 * Information passed to {@link Ragdoll.onLimbDetached} listeners.
 *
 * @group Ragdoll
 */
export interface LimbDetachedInfo {
    /** Bone name (as authored in the config) whose joint just severed. */
    boneName: string;
    /** World-space position of the joint anchor at the moment of
     *  severance. A natural spawn point for blood/spark VFX. */
    worldPos: Vector3;
}
/**
 * Physics-driven ragdoll for a character. Owns one capsule rigid body
 * per configured bone plus the joints between them. Implements
 * {@link PoseProvider}; the Armature itself has no ragdoll knowledge.
 *
 * Lifecycle:
 *   - Construct: cheap, no bodies yet, just resolves bone names.
 *   - `enable()`: build bodies + joints at the armature's current
 *     pose, install as the armature's `poseProvider`.
 *   - `applyImpulse(boneName, impulse)`: kick a specific body.
 *   - `disable()`: tear down, animation resumes.
 *
 * Bodies parent to the engine's `contentRoot` (not the armature's
 * object); once active they have their own world transforms driven by
 * Ammo. The armature object stays put - the pose write-back absorbs
 * the world position into bone-local TRS, so the splat deforms to the
 * physics-driven world either way. Trade-off: distance-LOD / frustum
 * culling bands are computed against the spawn origin, not the
 * ragdoll's drift. Fine for short-distance ragdolls.
 *
 * Requires a physics world: the armature's {@link Scene} created with
 * {@link CreateSceneOptions.physics}, or one passed to the constructor;
 * {@link enable} throws otherwise.
 *
 * @group Ragdoll
 */
export declare class Ragdoll implements PoseProvider {
    private readonly _armature;
    private readonly _engine;
    private readonly _armatureObject;
    private readonly _skeleton;
    private readonly _bindWorld;
    /** Live reference to the armature's per-bone world matrices. */
    private readonly _worldTransforms;
    /** Ragdoll bone records, ordered to match the config. */
    private readonly _bones;
    /** boneIdx → ragdoll-bone record (lookup for parent-chain walks). */
    private readonly _byBoneIdx;
    private _active;
    private _physics;
    private _container;
    private _joints;
    private readonly _tmpMat;
    private readonly _tmpMat2;
    private readonly _entityWorld;
    private _writePoseBoneWorld;
    private _writePoseHas;
    /**
     * Build a Ragdoll bound to `armature`. The armature must already be
     * attached to an engine (a character loaded into a scene).
     *
     * @param args.armature - Target armature. Must already be attached to a scene.
     * @param args.config - Bone/joint descriptor. Defaults to
     *   {@link DEFAULT_HUMANOID_RAGDOLL} (works for any rig that follows
     *   the standard UE-style bone naming).
     * @param args.physics - The world to simulate in. Defaults to the
     *   armature's scene's {@link Scene.physics}; pass one for an engine
     *   driven by your own loop rather than a {@link Scene}.
     */
    constructor(args: {
        armature: Armature;
        config?: RagdollConfig;
        physics?: PhysicsWorld;
    });
    /** Build each `RagdollBone.subtreeBones` set by walking
     *  `Skeleton.parents`. O(numBones × numRagdollBones) - runs once. */
    private _computeSubtrees;
    /** Whether the ragdoll is currently active (bodies are in the physics world). */
    get isActive(): boolean;
    /**
     * Live `Object3D` carrying the rigid body for `boneName`, or `null`
     * if the ragdoll isn't active or no body is configured for that bone.
     * Its `position` / `quaternion` are world-space (the ragdoll container
     * sits at the content root's origin). Use with {@link getBody} to apply
     * continued forces, read velocities, attach extra constraints, or wire
     * bone-tracked effects to a specific limb. Reference is invalidated by
     * {@link disable}.
     */
    getBodyEntity(boneName: string): Object3D | null;
    /**
     * The {@link RigidBody} for `boneName` - what `getBodyEntity(name).rigidbody`
     * was in the PlayCanvas build. `null` under the same conditions as
     * {@link getBodyEntity}.
     */
    getBody(boneName: string): RigidBody | null;
    private _detachListeners;
    /**
     * Names of bones whose joint-to-parent has been severed during this
     * enable() session (manually via {@link detach} or by Bullet's
     * break threshold). Cleared on `disable()`.
     */
    get detachedBones(): readonly string[];
    /**
     * Sever the joint connecting `boneName`'s body to its parent body.
     * The body and the skeletal subtree it represents continue to exist
     * as free physics bodies - they just stop being constrained to the
     * rest of the ragdoll. Fires {@link onLimbDetached}.
     *
     * No-op if the ragdoll is not active, the bone has no parent joint
     * (root bone), or the bone has already been detached.
     */
    detach(boneName: string): void;
    /**
     * Subscribe to limb-detach events. Listener fires once per
     * detachment (manual or break-threshold) while the ragdoll is
     * active. Returns an unsubscribe function. All listeners are
     * automatically cleared on {@link disable}.
     *
     * The reported `worldPos` is the joint anchor's world position at
     * the moment of severance - a sensible spawn point for blood/spark
     * VFX.
     */
    onLimbDetached(cb: (info: LimbDetachedInfo) => void): () => void;
    /** Tear down a single bone's parent joint and fire listeners.
     *  Internal - used by manual {@link detach} and by the per-frame
     *  break-threshold poll in {@link writePose}. */
    private _severJoint;
    /** Per-frame poll: any joint with a break threshold whose
     *  `isBroken()` flipped this step gets severed via the normal
     *  detach path. Called from {@link writePose}. */
    private _pollBrokenJoints;
    /**
     * Snap every linked splat's bone weights so each gaussian sits
     * entirely on one side of the cut - either fully weighted to bones
     * in `subtreeBones` (= goes with the detached limb) or fully
     * weighted to bones outside (= stays with the rest of the body).
     *
     * Implementation: per splat, sum its weights on each side. The
     * heavier side keeps its weights (zero out the other side's
     * influences), then renormalize the remaining weights to sum to
     * 1. Privatizes the splat's bone-weight buffers on first call so
     * other character instances of the same asset are unaffected.
     */
    private _rewriteSplatWeightsForSubtree;
    /**
     * Take over from animation: build physics bodies at the current
     * (animated) pose's world positions, wire up joints, and install
     * this Ragdoll as the armature's pose provider. Apply impulses
     * (e.g. for a death-kick) AFTER enable returns via
     * {@link applyImpulse}.
     *
     * Caller's contract: the armature must have run update() at least
     * once before enable(), so the bone world matrices used to place
     * the bodies reflect the current animated pose.
     *
     * No-op if the ragdoll is already active. Throws if the engine has
     * no physics world.
     */
    enable(opts?: {
        /** Whether bodies collide with each other across joints. Default `false`. */
        selfCollide?: boolean;
    }): void;
    /**
     * Apply a world-space impulse (N·s) to the body for `boneName`. Pass
     * `'*'` to apply the same impulse to every body - useful for an
     * explosion-style push. Silently no-ops if the ragdoll isn't active
     * or if the bone has no body.
     *
     * Typical use: kick the ragdoll on activation.
     * ```ts
     * ragdoll.enable();
     * ragdoll.applyImpulse('pelvis', new THREE.Vector3(0, 8, -10));
     * ```
     */
    applyImpulse(boneName: string, impulse: XYZ): void;
    private _buildContainer;
    /** Create one capsule body per ragdoll bone at its current animated
     *  world transform. Parent under the ragdoll container. */
    private _buildBodies;
    /** Wire up the joints linking each body to its parent body. Skips
     *  bones with no parent (root) or no joint descriptor. */
    private _buildJoints;
    /**
     * Tear down the physics bodies and joints, and detach from the
     * armature's pose-provider slot so animation resumes next frame.
     * No-op if already disabled. Safe to call repeatedly.
     */
    disable(): void;
    /**
     * {@link PoseProvider.onDetach} - called by the Armature when it's
     * destroyed or when another provider replaces us. Tears down bodies
     * but does NOT touch `armature.poseProvider` (the setter is mid-
     * transition; mutating it from here would either overwrite the new
     * provider or recurse).
     */
    onDetach(): void;
    /** Release physics bodies, joints, and the container object. Sets
     *  `_active = false`. Idempotent. */
    private _teardownBodies;
    /**
     * Full cleanup: tear down bodies (if active) plus any debug
     * visualization. Call when discarding a Ragdoll instance (e.g. on
     * character respawn) - `disable()` alone leaves the debug viz
     * running.
     */
    destroy(): void;
    private _debugLines;
    private _debugUnhook;
    /** Whether the debug box visualization is currently visible. */
    get debugVisible(): boolean;
    /**
     * Show or hide debug wireframe boxes mirroring each configured
     * ragdoll body. Drawn without depth test so they always render on
     * top of splats / standard meshes / each other. Boxes follow bones
     * via the same `boneToBody` offset the physics bodies use, so they
     * sit in the right place both during animation (no physics) and
     * during ragdoll (physics-driven). Use for tuning capsule radii /
     * lengths in the config.
     */
    setDebugVisible(visible: boolean): void;
    /** Per-frame: refresh the corners of each body's box, written straight
     *  into the line buffer in the lines' parent frame. */
    private _drawDebug;
    /**
     * {@link PoseProvider} implementation. Replaces the entire pose with
     * values derived from the bodies' world transforms.
     *
     * Strategy: reset every bone to bind first, then overwrite the
     * ragdoll-driven bones. Intermediate skeleton bones (e.g. spine_01
     * sitting between pelvis and spine_03) stay at bind - they don't
     * articulate. This is the simplification the "pure physics" mode
     * buys us.
     *
     * The armature object is NOT moved to follow the pelvis. The
     * bone-local TRS we write absorbs the world position; the splat
     * deforms to the physics-driven world either way.
     */
    writePose(pose: Pose, _armature: Armature, _dt: number): void;
    /** Read the bone's current world matrix from the armature's array.
     *  Falls back to armatureWorld * bindWorld if the array hasn't been
     *  populated yet (e.g. enable() called before the first update()). */
    private _currentBoneWorld;
}
