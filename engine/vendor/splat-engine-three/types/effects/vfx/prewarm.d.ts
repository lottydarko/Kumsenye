import type { VfxDataFile } from './data-types';
import type { VfxStage } from './stage';
/**
 * Compile the shaders of every effect in `dataFile` before the player can
 * see one, so the first spawn during gameplay does not stall a frame while
 * the renderer builds its program.
 *
 * Each effect is spawned once at the origin, the renderer compiles the
 * scene (`compileAsync`, on WebGL and WebGPU alike), and the instances are
 * taken out of the scene and kept by the stage until {@link VfxStage.destroy}: three.js frees
 * a program as soon as no material uses it, so disposing them here would
 * throw the compiled programs away again. Prefabs the game builds later hit
 * that cache. Run it behind a loading screen.
 *
 * @group Effects
 */
export declare function prewarmJsonVfxPrefabs(stage: VfxStage, dataFile: VfxDataFile, resolveUrl?: (path: string) => string): Promise<void>;
