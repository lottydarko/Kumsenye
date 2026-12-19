import type { SplatEngine } from '../../engine';
type Node = any;
/** Point lights the WebGPU backend evaluates per splat. Extra lights are ignored. */
export declare const MAX_POINT_LIGHTS = 16;
/**
 * The engine's lighting registry as TSL uniforms, shared by every WebGPU splat
 * drawable of one engine.
 *
 * @internal
 */
export declare class WebGPULighting {
    private readonly _engine;
    private readonly _sunColor;
    private readonly _sunIntensity;
    private readonly _ambient;
    private readonly _pointCount;
    private readonly _pointPosRange;
    private readonly _pointColor;
    private readonly _pointPosRangeNode;
    private readonly _pointColorNode;
    private _version;
    constructor(engine: SplatEngine);
    /**
     * Refresh the uniforms from the engine's lighting registry.
     * @returns A number that changes whenever the lighting does.
     */
    sync(): number;
    /**
     * The multiplier applied to a splat's baked colour: ambient, plus sun, plus
     * range-attenuated point lights. With no lights it is exactly 1.
     */
    litFactor(worldCenter: Node): Node;
}
export {};
