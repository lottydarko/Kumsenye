// Kumsenye stub for the Raindrops songMap: SongState shape + helpers.
export interface SongState {
  time: number; intensity: number; beatIndex: number; beatFrac: number;
  barIndex: number; barFrac: number; beatPulse: number; downbeatPulse: number;
  rawBeatPulse: number; rawDownbeatPulse: number; isSilence: boolean;
  firstLiftFactor: number; climaxFactor: number; peakWindowFactor: number;
  valleyFactor: number; energy: number;
  [k: string]: unknown;
}
export function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
export function makeSongState(time: number, bpm = 120): SongState {
  const beat = (time * bpm) / 60;
  const beatIndex = Math.floor(beat), beatFrac = beat - beatIndex;
  const barIndex = Math.floor(beatIndex / 4), barFrac = (beat % 4) / 4;
  const pulse = Math.pow(1 - beatFrac, 2);
  return { time, intensity: 0.7, beatIndex, beatFrac, barIndex, barFrac,
    beatPulse: pulse, downbeatPulse: beatIndex % 4 === 0 ? pulse : pulse * 0.5,
    rawBeatPulse: pulse, rawDownbeatPulse: pulse, isSilence: false,
    firstLiftFactor: 0.5, climaxFactor: 0.4, peakWindowFactor: 0.4, valleyFactor: 0.2, energy: 0.7 };
}
