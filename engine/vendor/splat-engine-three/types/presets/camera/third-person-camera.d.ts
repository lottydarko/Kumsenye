import type { CameraHost, CameraPreset, TargetSupplier } from './camera-preset';
/**
 * Options for {@link ThirdPersonCamera}.
 *
 * @group Presets
 */
export interface ThirdPersonCameraOptions {
    /** Position the camera orbits around, read each frame. */
    target: TargetSupplier;
    /** Default 4. */
    distance?: number;
    /** LookAt vertical offset above target. Default 1.2. */
    height?: number;
    /** Initial pitch (degrees, downward positive). Default 15. */
    pitch?: number;
    /** Mouse-look sensitivity in degrees per pixel. Default 0.2. */
    mouseSensitivity?: number;
}
/**
 * Third-person follow camera.
 *
 * Orbits behind a target position at `distance` with adjustable `yaw`/`pitch`
 * (degrees), looking at `target + (0, height, 0)`. Yaw 0 puts the camera on
 * the target's +Z side. Mouse handling via pointer lock (click the canvas to
 * capture, Escape to release). No smoothing.
 *
 * @example
 * ```ts
 * const cam = new ThirdPersonCamera({ target: () => hero.getPosition(), distance: 5, pitch: 25 });
 * cam.attach({ canvas: scene.canvas, camera: scene.camera });
 * scene.on('update', (dt) => cam.update(dt));
 * ```
 *
 * @group Presets
 */
export declare class ThirdPersonCamera implements CameraPreset {
    yaw: number;
    pitch: number;
    distance: number;
    height: number;
    mouseSensitivity: number;
    /** When false, mouse-look stops mutating yaw/pitch and the canvas no
     *  longer grabs pointer lock. The follow `update()` still runs, so a
     *  scripted camera move (e.g. a death cutscene) can drive yaw/pitch/
     *  distance/height itself without the player fighting it. Setting this
     *  false also releases an active pointer lock. */
    get inputEnabled(): boolean;
    set inputEnabled(v: boolean);
    private _target;
    private _host;
    private _pointerLocked;
    private _inputEnabled;
    private _scratchPos;
    private _scratchLook;
    constructor(config: ThirdPersonCameraOptions);
    attach(host: CameraHost): void;
    detach(): void;
    /** Place the camera for this frame. Call after the target has moved. */
    update(_dt: number): void;
    private _onClickToLock;
    private _onLockChange;
    private _onMouseMove;
}
