import { Color } from 'three';
import type { SplatEngine } from '../engine';
/** @group Lighting */
export interface CreateSkyLightOptions {
    /** Sky colour as CSS hex string. */
    color?: string;
    intensity?: number;
    enabled?: boolean;
}
/**
 * Ambient light for splats: a constant `color * intensity` added to every splat.
 *
 * @group Lighting
 */
export declare class SkyLight {
    /** Raw component values; not colour-managed. */
    color: Color;
    intensity: number;
    enabled: boolean;
    /** Create a sky light and make it the engine's sky. */
    static create(engine: SplatEngine, opts?: CreateSkyLightOptions): SkyLight;
}
