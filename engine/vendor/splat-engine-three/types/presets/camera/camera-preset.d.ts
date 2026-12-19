import type { Object3D } from 'three';
/**
 * Host context every camera preset attaches to: the canvas it takes input
 * from and the camera it moves. `Scene` supplies both as `scene.canvas` and
 * `scene.camera`.
 *
 * @group Presets
 */
export interface CameraHost {
    canvas: HTMLCanvasElement;
    /** The camera (or any object) the preset positions and orients. */
    camera: Object3D;
}
/**
 * The shape every built-in camera conforms to: construct with config,
 * `attach` to the host, `update` each frame, `detach` on teardown.
 *
 * @group Presets
 */
export interface CameraPreset {
    attach(host: CameraHost): void;
    update(dt: number): void;
    detach(): void;
    /** Exposed so controllers can use camera yaw to interpret movement input. */
    readonly yaw: number;
}
/**
 * A position as a plain `{ x, y, z }`, so a `THREE.Vector3` and an ad-hoc
 * literal both satisfy it.
 *
 * @group Presets
 */
export type Vec3Like = {
    x: number;
    y: number;
    z: number;
};
/**
 * Position supplier - what a camera follows, read every frame.
 *
 * @group Presets
 */
export type TargetSupplier = () => Vec3Like;
