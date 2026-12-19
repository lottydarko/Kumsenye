import { Color, Vector3 } from 'three';
import type { SplatEngine } from '../engine';
/** @group Lighting */
export interface CreatePointLightOptions {
    position?: {
        x: number;
        y: number;
        z: number;
    };
    /** Light colour as CSS hex string. */
    color?: string;
    intensity?: number;
    /** Hard cutoff distance in world units. Contribution is 0 at and beyond this. */
    range?: number;
    enabled?: boolean;
}
/** @group Lighting */
export declare class PointLight {
    /** World-space position. */
    position: Vector3;
    /** Raw component values; not colour-managed. */
    color: Color;
    intensity: number;
    range: number;
    enabled: boolean;
    private _engine;
    /** @internal */
    _attach(engine: SplatEngine): void;
    /** Remove this light from its engine. After calling, the light stops contributing. */
    destroy(): void;
    /** Create a point light and register it on the engine's lighting registry. */
    static create(engine: SplatEngine, opts?: CreatePointLightOptions): PointLight;
}
