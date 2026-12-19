import { Color, Vector3 } from 'three';
import type { SplatEngine } from '../engine';
/** @group Lighting */
export interface CreateSunLightOptions {
    /** Azimuth in degrees. 0 = +Z, 90 = +X. */
    azimuth?: number;
    /** Elevation in degrees. 0 = horizon, 90 = directly overhead. */
    elevation?: number;
    /** Sun colour as CSS hex string, e.g. '#fff4e0'. */
    color?: string;
    /** Brightness multiplier applied to `color` in the shader. */
    intensity?: number;
    /** Start disabled. Lights default to enabled. */
    enabled?: boolean;
}
/**
 * Directional light for splats. Splats have no normals, so the sun is a flat
 * brightness term: every splat receives `color * intensity`, regardless of
 * which way it faces.
 *
 * @group Lighting
 */
export declare class SunLight {
    azimuth: number;
    elevation: number;
    /** Raw component values; not colour-managed. */
    color: Color;
    intensity: number;
    enabled: boolean;
    /** Unit vector pointing from the scene toward the sun. */
    lightDir(out?: Vector3): Vector3;
    /** Create a sun and make it the engine's sun. */
    static create(engine: SplatEngine, opts?: CreateSunLightOptions): SunLight;
}
