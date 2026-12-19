// Kumsenye stub for the Raindrops RoomStage types (only what Scene 28 uses).
export interface LensSettings { focalLengthMm?: number; aperture?: number; focusDistanceM?: number; [k: string]: unknown; }
export interface RoomSimulation {
  readonly id: number;
  readonly blurAmount?: number;
  init(scene: any, camera: any, renderer: any, assets: any, isSoftwareGl: boolean): void;
  update(song: any, dt: number, assets: any, cameraMode?: any): LensSettings | void;
  setSeed?(seed: number): void;
  getSequenceSummary?(): { seed: number; beats: string[] } | null;
  onAssetsChanged?(assets: any): void;
  dispose(): void;
}
