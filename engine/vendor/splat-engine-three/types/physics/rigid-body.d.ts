import { BufferGeometry, EventDispatcher, Euler, Object3D, Quaternion, Vector3 } from 'three';
import type { AmmoDynamicsWorld, AmmoQuat, AmmoRigidBody, AmmoTransform, AmmoVec3 } from './ammo';
import type { PhysicsWorld } from './physics-world';
/** Anything with `x`, `y`, `z`: a `THREE.Vector3`, or a plain object. @group Physics */
export interface XYZ {
    x: number;
    y: number;
    z: number;
}
/** Anything with `x`, `y`, `z`, `w`: a `THREE.Quaternion`, or a plain object. @group Physics */
export interface XYZW {
    x: number;
    y: number;
    z: number;
    w: number;
}
/**
 * How a body moves. As in PlayCanvas: `'static'` never moves, `'dynamic'` is
 * simulated and writes its pose to the object, `'kinematic'` follows the
 * object and pushes dynamic bodies out of the way.
 *
 * @group Physics
 */
export type RigidBodyType = 'static' | 'dynamic' | 'kinematic';
/**
 * Collision shape, in the same terms as PlayCanvas's `collision` component.
 * `axis` is 0 = X, 1 = Y (default), 2 = Z. A capsule's `height` includes its
 * two caps. Primitive shapes ignore the object's scale, as in PlayCanvas.
 *
 * `'mesh'` builds a static triangle mesh from every `Mesh` under `geometry`
 * (or from the geometry itself), in the body object's frame with its world
 * scale baked in. Bullet cannot simulate a triangle mesh as a dynamic body:
 * pass `convexHull: true` for a moving one.
 *
 * @group Physics
 */
export type CollisionShape = {
    type: 'box';
    halfExtents: XYZ;
} | {
    type: 'sphere';
    radius: number;
} | {
    type: 'capsule';
    radius: number;
    height: number;
    axis?: 0 | 1 | 2;
} | {
    type: 'cylinder';
    radius: number;
    height: number;
    axis?: 0 | 1 | 2;
} | {
    type: 'cone';
    radius: number;
    height: number;
    axis?: 0 | 1 | 2;
} | {
    type: 'mesh';
    geometry: BufferGeometry | Object3D;
    convexHull?: boolean;
};
/**
 * Options for {@link PhysicsWorld.addBody}. Every default matches
 * PlayCanvas's `rigidbody` component.
 *
 * @group Physics
 */
export interface RigidBodyOptions {
    shape: CollisionShape;
    /** Default `'static'`. */
    type?: RigidBodyType;
    /** Kilograms; only dynamic bodies have mass. Default `1`. */
    mass?: number;
    /** Default `0.5`. */
    friction?: number;
    /** Default `0`. */
    rollingFriction?: number;
    /** Default `0`. */
    restitution?: number;
    /** Default `0`. */
    linearDamping?: number;
    /** Default `0`. */
    angularDamping?: number;
    /** Per-axis multiplier on linear motion; `(1, 1, 0)` keeps a body in the XY plane. Default `(1, 1, 1)`. */
    linearFactor?: XYZ;
    /** Per-axis multiplier on rotation. Default `(1, 1, 1)`. */
    angularFactor?: XYZ;
    /** Multiplier on the world's gravity. Default `1`. */
    gravityScale?: number;
    /** Collision group bits. Default from {@link type}: dynamic 1, static 2, kinematic 4. */
    group?: number;
    /** Groups this body collides with. Default: static `BODYMASK_NOT_STATIC`, others `BODYMASK_ALL`. */
    mask?: number;
    /** Shape position in the object's frame (PlayCanvas `collision.linearOffset`). */
    linearOffset?: XYZ;
    /** Shape rotation in the object's frame (PlayCanvas `collision.angularOffset`). */
    angularOffset?: XYZW;
    /**
     * A sensor: no collision response, follows the object every step and fires
     * `triggerenter` / `triggerleave`. PlayCanvas's `collision` component
     * without a `rigidbody`. `type`, `mass` and the material options are
     * ignored. Default `false`.
     */
    trigger?: boolean;
    /** Whether the body starts in the simulation. Default `true`. */
    enabled?: boolean;
}
/**
 * One point of contact between two bodies, seen from the body the event is
 * dispatched on. PlayCanvas's `ContactPoint`.
 *
 * @group Physics
 */
export interface ContactPoint {
    /** On this body, in its local frame. */
    localPoint: Vector3;
    /** On the other body, in its local frame. */
    localPointOther: Vector3;
    /** On this body, world space. */
    point: Vector3;
    /** On the other body, world space. */
    pointOther: Vector3;
    /** World-space contact normal, pointing from the other body toward this one. */
    normal: Vector3;
    /** Impulse the solver applied at this point, N·s. */
    impulse: number;
}
/**
 * Payload of `contact` and `collisionstart`. PlayCanvas's `ContactResult`,
 * with `other` the other body's object.
 *
 * @group Physics
 */
export interface ContactResult {
    other: Object3D;
    otherBody: RigidBody;
    contacts: ContactPoint[];
}
/** Payload of `collisionend`, `triggerenter` and `triggerleave`. @group Physics */
export interface BodyPairEvent {
    other: Object3D;
    otherBody: RigidBody;
}
/**
 * Events a {@link RigidBody} dispatches, with PlayCanvas's names. They fire
 * after the step that produced them, once every dynamic object is in place.
 *
 * - `contact`: every physics sub-step the bodies touch.
 * - `collisionstart` / `collisionend`: the first and the first-not-touching sub-step.
 * - `triggerenter` / `triggerleave`: on both a trigger and the body entering it.
 *
 * @group Physics
 */
export interface RigidBodyEventMap {
    contact: ContactResult;
    collisionstart: ContactResult;
    collisionend: BodyPairEvent;
    triggerenter: BodyPairEvent;
    triggerleave: BodyPairEvent;
}
/** @group Physics */ export declare const BODYGROUP_NONE = 0;
/** @group Physics */ export declare const BODYGROUP_DEFAULT = 1;
/** @group Physics */ export declare const BODYGROUP_DYNAMIC = 1;
/** @group Physics */ export declare const BODYGROUP_STATIC = 2;
/** @group Physics */ export declare const BODYGROUP_KINEMATIC = 4;
/** @group Physics */ export declare const BODYGROUP_ENGINE_1 = 8;
/** @group Physics */ export declare const BODYGROUP_TRIGGER = 16;
/** @group Physics */ export declare const BODYGROUP_ENGINE_2 = 32;
/** @group Physics */ export declare const BODYGROUP_ENGINE_3 = 64;
/** @group Physics */ export declare const BODYGROUP_USER_1 = 128;
/** @group Physics */ export declare const BODYGROUP_USER_2 = 256;
/** @group Physics */ export declare const BODYGROUP_USER_3 = 512;
/** @group Physics */ export declare const BODYGROUP_USER_4 = 1024;
/** @group Physics */ export declare const BODYGROUP_USER_5 = 2048;
/** @group Physics */ export declare const BODYGROUP_USER_6 = 4096;
/** @group Physics */ export declare const BODYGROUP_USER_7 = 8192;
/** @group Physics */ export declare const BODYGROUP_USER_8 = 16384;
/** @group Physics */ export declare const BODYMASK_NONE = 0;
/** @group Physics */ export declare const BODYMASK_ALL = 65535;
/** @group Physics */ export declare const BODYMASK_STATIC = 2;
/** @group Physics */ export declare const BODYMASK_NOT_STATIC: number;
/** @group Physics */ export declare const BODYMASK_NOT_STATIC_KINEMATIC: number;
/**
 * The parts of {@link PhysicsWorld} a body calls into. Kept narrow so the two
 * classes don't reach into each other's state.
 * @internal
 */
export interface BodyHost {
    readonly world: PhysicsWorld;
    readonly gravity: Vector3;
    readonly native: AmmoDynamicsWorld;
    readonly btVec1: AmmoVec3;
    readonly btVec2: AmmoVec3;
    readonly btTransform: AmmoTransform;
    readonly btQuat: AmmoQuat;
    simulationChanged(body: RigidBody, inWorld: boolean): void;
    /** Run `replace`, which frees and re-creates `body`'s btRigidBody, with its joints let go meanwhile. */
    nativeReplacing(body: RigidBody, replace: () => void): void;
}
/**
 * A rigid body attached to a `THREE.Object3D`: PlayCanvas's `rigidbody` and
 * `collision` components in one object. Create one with
 * {@link PhysicsWorld.addBody}; {@link PhysicsWorld.getBody} finds it again
 * from the object.
 *
 * A dynamic body writes its pose into the object's `position` and
 * `quaternion` after each step (converted into the parent's frame, so the
 * object may sit anywhere in the graph; its own scale is left alone). A
 * kinematic body or a trigger reads the object's world pose before each step.
 * A static body reads it when created, enabled or {@link teleport}ed.
 *
 * Events use three.js's `addEventListener`; see {@link RigidBodyEventMap}.
 *
 * @group Physics
 */
export declare class RigidBody extends EventDispatcher<RigidBodyEventMap> {
    /** The object this body moves (dynamic) or follows (kinematic, trigger). */
    readonly object: Object3D;
    /** The shape description the body was built from. */
    readonly shape: CollisionShape;
    /** True for a sensor body; see {@link RigidBodyOptions.trigger}. */
    readonly isTrigger: boolean;
    /** @internal Key for looking the body up from a Bullet pointer (`btRigidBody` user index). */
    readonly _id: number;
    private readonly _host;
    private _ammoShape;
    /** Native objects the shape keeps alive (triangle meshes), freed with it. */
    private readonly _shapeParts;
    private _body;
    private _type;
    private _mass;
    private _friction;
    private _rollingFriction;
    private _restitution;
    private _linearDamping;
    private _angularDamping;
    private readonly _linearFactor;
    private readonly _angularFactor;
    private _gravityScale;
    private _group;
    private _mask;
    private _enabled;
    private _inWorld;
    private readonly _linearOffset;
    private readonly _angularOffset;
    private readonly _linearVelocity;
    private readonly _angularVelocity;
    /** @internal Use {@link PhysicsWorld.addBody}. */
    constructor(host: BodyHost, id: number, object: Object3D, opts: RigidBodyOptions);
    /**
     * The Bullet `btRigidBody`, for what this wrapper does not cover: CCD
     * (`setCcdMotionThreshold`), raw constraints on
     * {@link PhysicsWorld.dynamicsWorld}. PlayCanvas's `rigidbody.body`.
     * `null` once the body is removed.
     */
    get ammoBody(): AmmoRigidBody | null;
    /** The world this body belongs to. */
    get world(): PhysicsWorld;
    /** Whether the body is in the simulation. Disabling takes it out without destroying it. */
    get enabled(): boolean;
    set enabled(v: boolean);
    /**
     * Body type. Changing it rebuilds the body and resets {@link group} and
     * {@link mask} to the new type's defaults, as in PlayCanvas.
     */
    get type(): RigidBodyType;
    set type(t: RigidBodyType);
    /** Collision group bits. Setting it re-adds the body to the world. */
    get group(): number;
    set group(g: number);
    /** Groups this body collides with. Setting it re-adds the body to the world. */
    get mask(): number;
    set mask(m: number);
    /** Kilograms. Only dynamic bodies use it. */
    get mass(): number;
    set mass(m: number);
    get friction(): number;
    set friction(v: number);
    get rollingFriction(): number;
    set rollingFriction(v: number);
    get restitution(): number;
    set restitution(v: number);
    get linearDamping(): number;
    set linearDamping(v: number);
    get angularDamping(): number;
    set angularDamping(v: number);
    /** Per-axis multiplier on linear motion. Assign a vector; mutating the returned one does nothing. */
    get linearFactor(): Vector3;
    set linearFactor(f: XYZ);
    /** Per-axis multiplier on rotation. Assign a vector; mutating the returned one does nothing. */
    get angularFactor(): Vector3;
    set angularFactor(f: XYZ);
    /** Multiplier on the world's gravity for this body. */
    get gravityScale(): number;
    set gravityScale(s: number);
    /**
     * World-space linear velocity, m/s. Dynamic bodies only. The getter returns
     * one reused vector; clone it to keep it. Setting it wakes the body.
     */
    get linearVelocity(): Vector3;
    set linearVelocity(v: XYZ);
    /** World-space angular velocity, rad/s. Same rules as {@link linearVelocity}. */
    get angularVelocity(): Vector3;
    set angularVelocity(v: XYZ);
    /**
     * Apply a world-space force (N) for the next step, at `relativePoint`
     * (world-space offset from the centre of mass; default the centre).
     */
    applyForce(force: XYZ, relativePoint?: XYZ): void;
    /** Apply a world-space impulse (N·s) at `relativePoint` (as {@link applyForce}). */
    applyImpulse(impulse: XYZ, relativePoint?: XYZ): void;
    /** Apply a world-space torque (N·m) for the next step. */
    applyTorque(torque: XYZ): void;
    /** Apply a world-space angular impulse (N·m·s). */
    applyTorqueImpulse(torque: XYZ): void;
    /** Whether Bullet is simulating the body this step (it sleeps once it comes to rest). */
    isActive(): boolean;
    /** Wake the body. */
    activate(): void;
    /**
     * Move the object and the body to a world-space position, and optionally a
     * world-space rotation (a quaternion, or an Euler in radians). Velocities
     * are kept. PlayCanvas's `rigidbody.teleport`.
     */
    teleport(position: XYZ, rotation?: XYZW | Euler): void;
    /** @internal Kinematic bodies: the object's pose becomes the motion-state target. */
    _updateKinematic(): void;
    /** @internal Triggers follow the object as if teleported every step. */
    _updateTrigger(): void;
    /**
     * @internal Dynamic bodies: write the motion state's pose, which Bullet
     * interpolates between fixed steps, into the object. Sleeping bodies are
     * skipped, so an object moved by hand stays put until the body wakes.
     */
    _updateDynamic(): void;
    /** @internal Re-apply gravity to a body with its own gravity scale after the world gravity changed. */
    _onGravityChanged(): void;
    /** @internal Whether contacts must be gathered for this body's listeners. */
    _wantsContacts(): boolean;
    /** @internal Free every native object. Called by {@link PhysicsWorld.removeBody}. */
    _destroy(): void;
    /** The object's world pose, moved to where the shape sits (collision offsets). */
    private _readObjectPose;
    /** Place the body where the object is: PlayCanvas's `syncEntityToBody`. */
    private _syncObjectToBody;
    private _createBody;
    private _destroyBody;
    private _enableSimulation;
    private _disableSimulation;
    private _readd;
    private _applyGravityScale;
    private _bt;
    private _bt2;
    private _btXform;
}
/**
 * Give `object` this world-space position and rotation by solving for its
 * local transform under its parent. The object's own scale is kept.
 */
export declare function setObjectWorldPose(object: Object3D, pos: Vector3, quat: Quaternion): void;
