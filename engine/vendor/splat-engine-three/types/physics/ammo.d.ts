/** @internal */
export interface AmmoVec3 {
    x(): number;
    y(): number;
    z(): number;
    setValue(x: number, y: number, z: number): void;
    op_mul(s: number): AmmoVec3;
}
/** @internal */
export interface AmmoQuat {
    x(): number;
    y(): number;
    z(): number;
    w(): number;
    setValue(x: number, y: number, z: number, w: number): void;
}
/** @internal */
export interface AmmoTransform {
    setIdentity(): void;
    setOrigin(v: AmmoVec3): void;
    setRotation(q: AmmoQuat): void;
    getOrigin(): AmmoVec3;
    getRotation(): AmmoQuat;
}
/** @internal */
export interface AmmoMotionState {
    getWorldTransform(out: AmmoTransform): void;
    setWorldTransform(t: AmmoTransform): void;
}
/** @internal */
export interface AmmoShape {
    calculateLocalInertia(mass: number, out: AmmoVec3): void;
    setMargin(m: number): void;
}
/** @internal */
export interface AmmoConvexHull extends AmmoShape {
    addPoint(p: AmmoVec3, recalcAabb?: boolean): void;
    recalcLocalAabb(): void;
}
/** @internal */
export interface AmmoTriangleMesh {
    addTriangle(a: AmmoVec3, b: AmmoVec3, c: AmmoVec3, removeDuplicateVertices?: boolean): void;
}
/** A `btRigidBody`. Games reach it through {@link RigidBody.ammoBody} for CCD and raw constraints. @group Physics */
export interface AmmoRigidBody {
    setUserIndex(i: number): void;
    getUserIndex(): number;
    setFriction(v: number): void;
    setRollingFriction(v: number): void;
    setRestitution(v: number): void;
    setDamping(linear: number, angular: number): void;
    setLinearFactor(v: AmmoVec3): void;
    setAngularFactor(v: AmmoVec3): void;
    setGravity(v: AmmoVec3): void;
    getFlags?(): number;
    setFlags?(f: number): void;
    setLinearVelocity(v: AmmoVec3): void;
    getLinearVelocity(): AmmoVec3;
    setAngularVelocity(v: AmmoVec3): void;
    getAngularVelocity(): AmmoVec3;
    getCollisionShape(): AmmoShape;
    setMassProps(mass: number, inertia: AmmoVec3): void;
    updateInertiaTensor(): void;
    isActive(): boolean;
    activate(force?: boolean): void;
    setWorldTransform(t: AmmoTransform): void;
    getWorldTransform(): AmmoTransform;
    getMotionState(): AmmoMotionState | null;
    getCollisionFlags(): number;
    setCollisionFlags(f: number): void;
    setActivationState(s: number): void;
    forceActivationState(s: number): void;
    applyForce(force: AmmoVec3, relPos: AmmoVec3): void;
    applyImpulse(impulse: AmmoVec3, relPos: AmmoVec3): void;
    applyTorque(torque: AmmoVec3): void;
    applyTorqueImpulse(torque: AmmoVec3): void;
    setCcdMotionThreshold(v: number): void;
    setCcdSweptSphereRadius(v: number): void;
    /** Sets the world transform and restarts interpolation from it. */
    setCenterOfMassTransform(t: AmmoTransform): void;
}
/** @internal */
export interface AmmoConstraint {
    setBreakingImpulseThreshold(v: number): void;
    /** Absent from the games' Ammo build; see `Joint.isBroken`. */
    getAppliedImpulse?(): number;
}
/** @internal */
export interface AmmoConeTwist extends AmmoConstraint {
    /** Swing about local Y, swing about local Z, twist about local X. Radians. */
    setLimit(swingY: number, swingZ: number, twist: number): void;
}
/** @internal */
export interface AmmoHinge extends AmmoConstraint {
    setLimit(low: number, high: number, softness?: number, bias?: number, relax?: number): void;
}
/** @internal */
export interface AmmoPoint2Point extends AmmoConstraint {
    setPivotA(v: AmmoVec3): void;
    setPivotB(v: AmmoVec3): void;
}
/** @internal */
export interface AmmoGeneric6Dof extends AmmoConstraint {
    setLinearLowerLimit(v: AmmoVec3): void;
    setLinearUpperLimit(v: AmmoVec3): void;
    setAngularLowerLimit(v: AmmoVec3): void;
    setAngularUpperLimit(v: AmmoVec3): void;
}
/** @internal */
export interface AmmoManifoldPoint {
    get_m_localPointA(): AmmoVec3;
    get_m_localPointB(): AmmoVec3;
    getPositionWorldOnA(): AmmoVec3;
    getPositionWorldOnB(): AmmoVec3;
    get_m_normalWorldOnB(): AmmoVec3;
    getAppliedImpulse(): number;
}
/** @internal */
export interface AmmoManifold {
    getBody0(): unknown;
    getBody1(): unknown;
    getNumContacts(): number;
    getContactPoint(i: number): AmmoManifoldPoint;
}
/** @internal */
export interface AmmoDispatcher {
    getNumManifolds(): number;
    getManifoldByIndexInternal(i: number): AmmoManifold;
}
/** @internal */
export interface AmmoRayCallback {
    set_m_collisionFilterGroup(g: number): void;
    set_m_collisionFilterMask(m: number): void;
    set_m_flags?(f: number): void;
    hasHit(): boolean;
}
/** @internal */
export interface AmmoClosestRayCallback extends AmmoRayCallback {
    get_m_collisionObject(): unknown;
    get_m_hitPointWorld(): AmmoVec3;
    get_m_hitNormalWorld(): AmmoVec3;
    get_m_closestHitFraction(): number;
}
/** @internal */
export interface AmmoArray<T> {
    size(): number;
    at(i: number): T;
}
/** @internal */
export interface AmmoAllHitsRayCallback extends AmmoRayCallback {
    get_m_collisionObjects(): AmmoArray<unknown>;
    get_m_hitPointWorld(): AmmoArray<AmmoVec3>;
    get_m_hitNormalWorld(): AmmoArray<AmmoVec3>;
    get_m_hitFractions(): AmmoArray<number>;
}
/** A `btDiscreteDynamicsWorld`, exposed as {@link PhysicsWorld.dynamicsWorld} for raw constraints. @group Physics */
export interface AmmoDynamicsWorld {
    setGravity(v: AmmoVec3): void;
    stepSimulation(dt: number, maxSubSteps: number, fixedTimeStep: number): number;
    addRigidBody(body: AmmoRigidBody, group?: number, mask?: number): void;
    removeRigidBody(body: AmmoRigidBody): void;
    addConstraint(c: AmmoConstraint, disableCollisionBetweenLinkedBodies?: boolean): void;
    removeConstraint(c: AmmoConstraint): void;
    rayTest(from: AmmoVec3, to: AmmoVec3, cb: AmmoRayCallback): void;
    setInternalTickCallback?(fnPtr: number): void;
    updateSingleAabb?(body: AmmoRigidBody): void;
}
type Ctor<T, A extends unknown[] = []> = new (...args: A) => T;
/** @internal */
export interface AmmoNS {
    btVector3: Ctor<AmmoVec3, [number?, number?, number?]>;
    btQuaternion: Ctor<AmmoQuat, [number, number, number, number]>;
    btTransform: Ctor<AmmoTransform>;
    btDefaultMotionState: Ctor<AmmoMotionState, [AmmoTransform]>;
    btRigidBodyConstructionInfo: Ctor<unknown, [number, AmmoMotionState, AmmoShape, AmmoVec3]>;
    btRigidBody: Ctor<AmmoRigidBody, [unknown]>;
    btDefaultCollisionConfiguration: Ctor<unknown>;
    btCollisionDispatcher: Ctor<AmmoDispatcher, [unknown]>;
    btDbvtBroadphase: Ctor<unknown>;
    btSequentialImpulseConstraintSolver: Ctor<unknown>;
    btDiscreteDynamicsWorld: Ctor<AmmoDynamicsWorld, [AmmoDispatcher, unknown, unknown, unknown]>;
    btBoxShape: Ctor<AmmoShape, [AmmoVec3]>;
    btSphereShape: Ctor<AmmoShape, [number]>;
    btCapsuleShape: Ctor<AmmoShape, [number, number]>;
    btCapsuleShapeX: Ctor<AmmoShape, [number, number]>;
    btCapsuleShapeZ: Ctor<AmmoShape, [number, number]>;
    btCylinderShape: Ctor<AmmoShape, [AmmoVec3]>;
    btCylinderShapeX: Ctor<AmmoShape, [AmmoVec3]>;
    btCylinderShapeZ: Ctor<AmmoShape, [AmmoVec3]>;
    btConeShape: Ctor<AmmoShape, [number, number]>;
    btConeShapeX: Ctor<AmmoShape, [number, number]>;
    btConeShapeZ: Ctor<AmmoShape, [number, number]>;
    btConvexHullShape: Ctor<AmmoConvexHull>;
    btTriangleMesh: Ctor<AmmoTriangleMesh>;
    btBvhTriangleMeshShape: Ctor<AmmoShape, [AmmoTriangleMesh, boolean]>;
    btConeTwistConstraint: Ctor<AmmoConeTwist, [AmmoRigidBody, AmmoRigidBody, AmmoTransform, AmmoTransform]>;
    btHingeConstraint: Ctor<AmmoHinge, [AmmoRigidBody, AmmoRigidBody, AmmoVec3, AmmoVec3, AmmoVec3, AmmoVec3]>;
    btGeneric6DofConstraint: Ctor<AmmoGeneric6Dof, [AmmoRigidBody, AmmoRigidBody, AmmoTransform, AmmoTransform, boolean]>;
    /** One body and its pivot (held where it is in the world), or two bodies and a pivot in each. */
    btPoint2PointConstraint: Ctor<AmmoPoint2Point, [AmmoRigidBody, AmmoVec3]> & Ctor<AmmoPoint2Point, [AmmoRigidBody, AmmoRigidBody, AmmoVec3, AmmoVec3]>;
    ClosestRayResultCallback: Ctor<AmmoClosestRayCallback, [AmmoVec3, AmmoVec3]>;
    AllHitsRayResultCallback: Ctor<AmmoAllHitsRayCallback, [AmmoVec3, AmmoVec3]>;
    castObject<T>(obj: unknown, cls: Ctor<T, never[]>): T;
    getPointer(obj: unknown): number;
    addFunction?(fn: (...args: number[]) => void, signature: string): number;
    destroy(obj: unknown): void;
}
/** `globalThis.Ammo`, or a clear error when physics was never set up. @internal */
export declare function ammo(): AmmoNS;
/** @internal */ export declare const CF_KINEMATIC_OBJECT = 2;
/** @internal */ export declare const CF_NO_CONTACT_RESPONSE = 4;
/** @internal */ export declare const ACTIVE_TAG = 1;
/** @internal */ export declare const DISABLE_DEACTIVATION = 4;
/** @internal */ export declare const DISABLE_SIMULATION = 5;
/** `btRigidBody` flag that stops the world's gravity overwriting a per-body gravity. @internal */
export declare const BT_DISABLE_WORLD_GRAVITY = 1;
export {};
