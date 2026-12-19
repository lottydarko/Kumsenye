import { KUMSENYE_FPS } from '../types/kumsenye';

/** Formats a 0-based frame index at 24 fps as HH:MM:SS:FF. */
export function formatTimecode(frame: number, fps: number = KUMSENYE_FPS): string {
  const clamped = Math.max(0, Math.floor(frame));
  const f = clamped % fps;
  const totalSeconds = Math.floor(clamped / fps);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

/** Formats compact MM:SS:FF for ruler labels. */
export function formatShortTimecode(frame: number, fps: number = KUMSENYE_FPS): string {
  const clamped = Math.max(0, Math.floor(frame));
  const f = clamped % fps;
  const totalSeconds = Math.floor(clamped / fps);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(m)}:${pad(s)}:${pad(f)}`;
}

export function framesToSeconds(frames: number, fps: number = KUMSENYE_FPS): string {
  return (Math.max(0, frames) / fps).toFixed(2);
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}
