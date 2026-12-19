import { Object3D, Vector3 } from 'three';
import type { AmmoDynamicsWorld } from './ammo';
import { RigidBody } from './rigid-body';
import type { RigidBodyOptions, XYZ } from './rigid-body';
/**
 * Options for {@link PhysicsWorld.raycastFirst} / {@link PhysicsWorld.raycastAll}.
 * PlayCanvas's raycast options, with `filterTags` dropped (three.js objects
 * have no tags; use `filterCallback`).
 *
 * @group Physics
 */
export interface RaycastOptions {
    /** The ray's own collision group. Bodies whose mask excludes it are not hit. */
    filterCollisionGroup?: number;
    /** Groups the ray can hit. */
    filterCollisionMask?: number;
    /** Return `false` to skip a body. */
    filterCallback?: (body: RigidBody) => boolean;
    /** `raycastAll` only: sort hits nearest first. Default `false`. */
    sort?: boolean;
}
/**
 * One ray hit. PlayCanvas's `RaycastResult`, with `entity` → `object`.
 *
 * @group Physics
 */
export interface RaycastResult {
    /** The hit body's object. */
    object: Object3D;
    body: RigidBody;
    /** World-space hit point. */
    point: Vector3;
    /** World-space surface normal at the hit. */
    normal: Vector3;
    /** Where along the ray the hit is, 0 at `start` to 1 at `end`. */
    hitFraction: number;
}
/** Something tied to two bodies that must go before either does (a joint). @internal */
export interface BodyAttachment {
    readonly bodyA: RigidBody;
    /** `null` for a joint that holds `bodyA` to the world. */
    readonly bodyB: RigidBody | null;
    remove(): void;
    /** One of the bodies is about to free its native object. */
    suspend(): void;
    /** That body has its new native object. */
    resume(): void;
}
/**
 * Ammo (Bullet) rigid-body physics for a {@link Scene}, which steps it every
 * frame before characters update. Create the scene with
 * `Scene.create(canvas, { physics: { loadAmmo } })` and use `scene.physics`.
 * The engine does not ship Ammo: the game loads it, and this class reads
 * `globalThis.Ammo`.
 *
 * Bodies attach to `THREE.Object3D`s ({@link addBody}); a dynamic body moves
 * its object, a kinematic one follows it. Stepping, interpolation, collision
 * groups, events and raycasts behave as PlayCanvas's `rigidbody` system, so
 * game code maps across almost name for name:
 *
 * | PlayCanvas                                              | here                                              |
 * |---------------------------------------------------------|---------------------------------------------------|
 * | `e.addComponent('collision', shape)` + `e.addComponent('rigidbody', opts)` | `physics.addBody(object, { shape, ...opts })` |
 * | `e.addComponent('collision', shape)` alone (a trigger)  | `physics.addBody(object, { shape, trigger: true })` |
 * | `collision.linearOffset` / `angularOffset`              | `linearOffset` / `angularOffset` options          |
 * | `{ type: 'mesh', model }`                               | `{ type: 'mesh', geometry: object3DOrGeometry }`  |
 * | `e.rigidbody`                                           | `physics.getBody(object)`                         |
 * | `e.rigidbody.body` (btRigidBody)                        | `body.ammoBody`                                   |
 * | `e.removeComponent('rigidbody')` / `e.destroy()`        | `physics.removeBody(body)`                        |
 * | `rb.applyForce(x, y, z)` / `applyImpulse(v, p)`         | `body.applyForce(vec)` / `applyImpulse(vec, p)` - vectors only |
 * | `rb.applyTorque` / `applyTorqueImpulse`                 | same                                              |
 * | `rb.linearVelocity` / `angularVelocity` (get / set)     | same, `THREE.Vector3`                             |
 * | `rb.teleport(pos, rot)`                                 | `body.teleport(pos, quatOrEuler)` - Euler in radians |
 * | `rb.type` / `mass` / `friction` / `restitution` / `linearDamping` / `angularDamping` / `linearFactor` / `angularFactor` / `gravityScale` / `group` / `mask` / `enabled` | same |
 * | `rb.activate()` / `isActive()`                          | same                                              |
 * | `rb.on('collisionstart', (r: ContactResult) => …)`      | `body.addEventListener('collisionstart', (r) => …)`; `r.other` is the Object3D |
 * | `collisionend` / `contact` / `triggerenter` / `triggerleave` | same names                                   |
 * | `app.systems.rigidbody.raycastFirst(a, b, opts)`        | `physics.raycastFirst(a, b, opts)`; `hit.entity` → `hit.object` |
 * | `app.systems.rigidbody.raycastAll(a, b, opts)`          | `physics.raycastAll(a, b, opts)`                  |
 * | `app.systems.rigidbody.gravity`                         | `physics.gravity` (mutable `THREE.Vector3`)       |
 * | `app.systems.rigidbody.fixedTimeStep` / `maxSubSteps`   | same                                              |
 * | `app.systems.rigidbody.dynamicsWorld`                   | `physics.dynamicsWorld`                           |
 * | `BODYTYPE_STATIC` / `DYNAMIC` / `KINEMATIC`             | `'static'` / `'dynamic'` / `'kinematic'`          |
 * | `BODYGROUP_*` / `BODYMASK_*`                            | same names and values, exported from this package |
 *
 * @group Physics
 */
export declare class PhysicsWorld {
    /** World gravity, m/s². Mutate it freely; it is applied at the next step. */
    readonly gravity: Vector3;
    /** Simulation step, seconds. Frames are cut into steps of this size. Default `1/60`. */
    fixedTimeStep: number;
    /** Most fixed steps one frame may take before time is dropped. Default `10`. */
    maxSubSteps: number;
    /** Multiplier on frame time; `0` pauses the simulation. Default `1`. */
    timeScale: number;
    /** The Bullet `btDiscreteDynamicsWorld`, for raw constraints. */
    readonly dynamicsWorld: AmmoDynamicsWorld;
    private readonly _A;
    private readonly _collisionConfiguration;
    private readonly _dispatcher;
    private readonly _broadphase;
    private readonly _solver;
    private readonly _host;
    private readonly _appliedGravity;
    private readonly _btVec1;
    private readonly _btVec2;
    private readonly _btQuat;
    private readonly _btTransform;
    private _nextId;
    private readonly _bodies;
    private readonly _byObject;
    private readonly _dynamic;
    private readonly _kinematic;
    private readonly _triggers;
    private readonly _attachments;
    /** body → the bodies it is touching (or overlapping, for a trigger) as of the last sub-step. */
    private readonly _collisions;
    private readonly _frameCollisions;
    private readonly _queue;
    private readonly _worldPointer;
    private readonly _tickDispatcher;
    private _destroyed;
    /**
     * Await the game's Ammo loader (when given) and build a world. Throws when
     * `globalThis.Ammo` is still not set.
     */
    static create(opts: true | {
        loadAmmo: () => Promise<void>;
    }): Promise<PhysicsWorld>;
    /** Build a world on the already-loaded `globalThis.Ammo`. {@link Scene.create} does this for you. */
    constructor();
    /**
     * Give `object` a rigid body, placed at the object's current world pose.
     * One body per object; throws if it already has one. Put the object in the
     * scene graph first if it has a parent, so its world pose is known.
     */
    addBody(object: Object3D, opts: RigidBodyOptions): RigidBody;
    /** The body {@link addBody} gave `object`, or `null`. */
    getBody(object: Object3D): RigidBody | null;
    /** Every live body, in creation order. */
    get bodies(): IterableIterator<RigidBody>;
    /**
     * Take a body (or the body on an object) out of the world and free it.
     * Joints made with this module's joint helpers that use it go first. The
     * object itself is left where it is. Idempotent.
     */
    removeBody(target: RigidBody | Object3D): void;
    /** @internal Joints register so they are removed before the bodies they hold. */
    _attach(a: BodyAttachment): void;
    /** @internal */
    _detach(a: BodyAttachment): void;
    /** The nearest body the segment `start` → `end` hits, or `null`. */
    raycastFirst(start: XYZ, end: XYZ, options?: RaycastOptions): RaycastResult | null;
    /** Every body the segment `start` → `end` hits. Unordered unless `options.sort`. */
    raycastAll(start: XYZ, end: XYZ, options?: RaycastOptions): RaycastResult[];
    /**
     * Advance the simulation by `dt` seconds, in {@link fixedTimeStep} steps,
     * then move dynamic objects to their (interpolated) bodies and dispatch
     * collision events. {@link Scene} calls this every frame before characters
     * update; call it yourself only on a world you drive by hand.
     */
    step(dt: number): void;
    /** Free every body, joint and the world. {@link Scene.destroy} calls it. */
    destroy(): void;
    private _assertAlive;
    private _simulationChanged;
    /**
     * `body` frees and re-creates its btRigidBody inside `replace`: the joints
     * that hold it let go first and are re-made against the new one after.
     */
    private _nativeReplacing;
    private _bodyFromNative;
    /**
     * Drop a body's own contact bookkeeping. Bodies it was touching keep it in
     * theirs, so the next sub-step ends those collisions and they get their
     * `collisionend` / `triggerleave`, as in PlayCanvas.
     */
    private _forgetCollisions;
    /**
     * Read this sub-step's contact manifolds into events. PlayCanvas's
     * `onContactPair` logic: contact points are gathered only for bodies with
     * listeners, a pair is new if it was not touching last sub-step, and a pair
     * that stopped touching ends. Events are queued, not fired, because this
     * may run inside Bullet's step, where a listener removing a body would
     * free memory the solver is still using.
     * @internal
     */
    _walkContacts(): void;
    /** Record `body` touching `other` this sub-step; true if it was not touching last time. */
    private _store;
    private _enqueue;
    private _flushEvents;
}
