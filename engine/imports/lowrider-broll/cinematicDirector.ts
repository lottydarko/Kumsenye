// Kumsenye stub: focal length -> vertical FOV (full-frame 24mm sensor height).
export type CameraMode = 'sequence' | 'one-take';
export function focalMmToFovDeg(mm: number): number {
  return (2 * Math.atan(12 / mm) * 180) / Math.PI;
}
