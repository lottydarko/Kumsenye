/**
 * Thin wrapper around the Ammo constraint API that {@link PhysicsWorld}
 * doesn't wrap itself. Construct via the helpers below; each returns a
 * {@link JointHandle} whose `remove()` detaches the constraint from the
 * dynamics world and frees the native object.
 *
 * Why this exists: ragdolls, hinged doors, swinging ropes and chains of
 * bodies all need raw Bullet constraints. Joints made here are tied to their
 * bodies: {@link PhysicsWorld.removeBody} removes them first, and a body that
 * rebuilds its native object (a `type` change) has them re-made against the
 * new one, so Bullet never steps a constraint on a freed body.
 *
 * Ported from the PlayCanvas build, where the bodies are entities with a
 * `rigidbody` component. Here they are {@link RigidBody}s, and the options
 * drop `app` (the world is the bodies').
 *
 * @module
 * @group Physics
 */
import type { RigidBody, XYZ, XYZW } from './rigid-body';
/**
 * Reference to a live joint. `remove()` detaches the constraint and frees
 * the underlying Ammo object. Idempotent.
 *
 * @group Physics
 */
export interface JointHandle {
    /** Detach from the dynamics world and free the underlying Ammo
     *  object. Idempotent. */
    remove(): void;
    /** True if the constraint has been broken by Bullet's solver (its
     *  applied impulse exceeded the configured `breakImpulse`). Always
     *  `true` after `remove()`. */
    isBroken(): boolean;
}
/**
 * Options for {@link createConeTwistJoint}.
 *
 * @group Physics
 */
export interface ConeTwistJointOptions {
    bodyA: RigidBody;
    bodyB: RigidBody;
    /** Joint anchor in `bodyA`'s local space. */
    frameInA: {
        position: XYZ;
        rotation: XYZW;
    };
    /** Joint anchor in `bodyB`'s local space. */
    frameInB: {
        position: XYZ;
        rotation: XYZW;
    };
    /** Cone half-angle about the joint's local Y axis (radians). Default π/4. */
    swingY?: number;
    /** Cone half-angle about the joint's local Z axis (radians). Default π/4. */
    swingZ?: number;
    /** Twist half-angle about the joint's local X axis (radians). Default π/6. */
    twist?: number;
    /**
     * When true, the two bodies stop colliding with each other - required
     * for limb pairs whose colliders overlap at the joint. Default `true`.
     */
    disableCollisionBetweenLinkedBodies?: boolean;
}
/**
 * Create a cone-twist constraint between two bodies. Models ball-and-
 * socket joints (shoulder, hip, neck) - bodyB can swing within an
 * elliptical cone of bodyA and twist around the cone's axis.
 *
 * @group Physics
 */
export declare function createConeTwistJoint(opts: ConeTwistJointOptions): JointHandle;
/**
 * Options for {@link createHingeJoint}.
 *
 * @group Physics
 */
export interface HingeJointOptions {
    bodyA: RigidBody;
    bodyB: RigidBody;
    /** Hinge pivot in `bodyA`'s local space. */
    pivotInA: XYZ;
    /** Hinge pivot in `bodyB`'s local space. */
    pivotInB: XYZ;
    /** Hinge axis in `bodyA`'s local space. Need not be unit-length. */
    axisInA: XYZ;
    /** Hinge axis in `bodyB`'s local space. */
    axisInB: XYZ;
    /** Lower hinge angle (radians). Default −π (no lower stop). */
    lowLimit?: number;
    /** Upper hinge angle (radians). Default π (no upper stop). */
    highLimit?: number;
    /** See {@link ConeTwistJointOptions.disableCollisionBetweenLinkedBodies}. */
    disableCollisionBetweenLinkedBodies?: boolean;
}
/**
 * Options for {@link createGeneric6DofJoint}.
 *
 * @group Physics
 */
export interface Generic6DofJointOptions {
    bodyA: RigidBody;
    bodyB: RigidBody;
    /** Joint frame in `bodyA`'s local space. */
    frameInA: {
        position: XYZ;
        rotation: XYZW;
    };
    /** Joint frame in `bodyB`'s local space. */
    frameInB: {
        position: XYZ;
        rotation: XYZW;
    };
    /** Translation limits per axis (in the joint frame). Default `(0,0,0)` /
     *  `(0,0,0)` - fully locked, the typical ball-and-socket case. */
    linearLowerLimit?: XYZ;
    linearUpperLimit?: XYZ;
    /** Rotation limits per axis (radians). Conventions in `btGeneric6DofConstraint`:
     *   - `lower < upper`: axis is limited to that range
     *   - `lower == upper`: axis is fully locked
     *   - `lower > upper`: axis is free (no limit)
     *
     *  For a cone-twist-style joint where frame X is the twist/cone axis:
     *  `lower = (-twist, -swingY, -swingZ)`, `upper = (twist, swingY, swingZ)`. */
    angularLowerLimit: XYZ;
    angularUpperLimit: XYZ;
    /**
     * Breaking impulse threshold (N·s). When the constraint's applied
     * impulse exceeds this value in a single physics step, Bullet
     * auto-disables the constraint and the two bodies become free of each
     * other. Poll {@link JointHandle.isBroken} each frame to react. Omit for
     * an unbreakable joint.
     */
    breakImpulse?: number;
    /** See {@link ConeTwistJointOptions.disableCollisionBetweenLinkedBodies}. */
    disableCollisionBetweenLinkedBodies?: boolean;
}
/**
 * Create a generic 6-DOF constraint between two bodies. The workhorse
 * for ragdoll joints - independently constrain translation and rotation
 * on each axis of a joint frame. More numerically robust than
 * {@link createConeTwistJoint} for the asymmetric body orientations
 * typical of ragdoll shoulders / hips.
 *
 * @group Physics
 */
export declare function createGeneric6DofJoint(opts: Generic6DofJointOptions): JointHandle;
/**
 * Create a hinge constraint between two bodies. Models single-axis joints
 * like elbows, knees, and doors. Set `lowLimit`/`highLimit` to author
 * realistic limb ranges (e.g. an elbow swings 0 → +2.4 rad, not the full
 * ±π default).
 *
 * @group Physics
 */
export declare function createHingeJoint(opts: HingeJointOptions): JointHandle;
/**
 * Options for {@link createPointToPointJoint}.
 *
 * @group Physics
 */
export interface PointToPointJointOptions {
    bodyA: RigidBody;
    /** The pivot in `bodyA`'s local space. */
    pivotInA: XYZ;
    /** The body `bodyA` hangs from. Omit to hold `bodyA` to a point in the world. */
    bodyB?: RigidBody | null;
    /**
     * The pivot in `bodyB`'s local space or, with no `bodyB`, the world point
     * the pivot is held at. Default: wherever `pivotInA` is in the world now,
     * so the joint starts at rest.
     */
    pivotInB?: XYZ;
    /** See {@link Generic6DofJointOptions.breakImpulse}. */
    breakImpulse?: number;
    /** See {@link ConeTwistJointOptions.disableCollisionBetweenLinkedBodies}. */
    disableCollisionBetweenLinkedBodies?: boolean;
}
/**
 * A point-to-point joint. {@link setPivotB} moves the point it holds.
 *
 * @group Physics
 */
export interface PointToPointJointHandle extends JointHandle {
    /**
     * Move the pivot on `bodyB`, or the world point the pivot is held at when
     * the joint has no `bodyB` (dragging a body by a point, say). Wakes the
     * bodies.
     */
    setPivotB(pivot: XYZ): void;
}
/**
 * Create a point-to-point (ball-and-socket) constraint: a point on
 * `bodyA` stays on a point of `bodyB`, or on a point in the world when
 * there is no `bodyB`. Rotation is free. Chains, flails, a body pinned
 * where a bolt hit it, or held by a point while dragged ({@link
 * PointToPointJointHandle.setPivotB}).
 *
 * Bullet's `btPoint2PointConstraint`. Not in the PlayCanvas build, where
 * games make it on Ammo themselves; made here, the joint is tied to its
 * bodies like the others.
 *
 * @group Physics
 */
export declare function createPointToPointJoint(opts: PointToPointJointOptions): PointToPointJointHandle;
