import { KUMSENYE_FPS, type BodyBoneEulerMap } from '../types/kumsenye';
import type { LongVideoChunkRecord } from '../types/danceBrain';

export const LONG_VIDEO_CHUNK_SEC = 20;
export const LONG_VIDEO_OVERLAP_SEC = 1;
export const LONG_VIDEO_CHUNK_FRAMES = LONG_VIDEO_CHUNK_SEC * KUMSENYE_FPS; // 480f
export const LONG_VIDEO_OVERLAP_FRAMES = LONG_VIDEO_OVERLAP_SEC * KUMSENYE_FPS; // 24f

export interface ChunkWindowSpec {
  chunkIndex: number;
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  overlapFrames: number;
}

/**
 * Addendum 3 — §13 LONG-VIDEO MODE:
 * Computes 20-second (480f) windows with 1-second (24f) overlap whenever duration > 20 s.
 */
export function planLongVideoChunks(durationSec: number): ChunkWindowSpec[] {
  const totalSec = Math.max(0, durationSec);
  if (totalSec <= LONG_VIDEO_CHUNK_SEC) {
    const frames = Math.max(1, Math.round(totalSec * KUMSENYE_FPS));
    return [
      {
        chunkIndex: 0,
        startSec: 0,
        endSec: totalSec,
        startFrame: 0,
        endFrame: frames - 1,
        overlapFrames: 0,
      },
    ];
  }

  const strideSec = LONG_VIDEO_CHUNK_SEC - LONG_VIDEO_OVERLAP_SEC; // 19s
  const chunks: ChunkWindowSpec[] = [];
  let cursor = 0;
  let idx = 0;
  while (cursor < totalSec - 0.5) {
    const endSec = Math.min(totalSec, cursor + LONG_VIDEO_CHUNK_SEC);
    const startFrame = Math.round(cursor * KUMSENYE_FPS);
    const endFrame = Math.max(startFrame, Math.round(endSec * KUMSENYE_FPS) - 1);
    chunks.push({
      chunkIndex: idx,
      startSec: Math.round(cursor * 100) / 100,
      endSec: Math.round(endSec * 100) / 100,
      startFrame,
      endFrame,
      overlapFrames: idx === 0 ? 0 : LONG_VIDEO_OVERLAP_FRAMES,
    });
    if (endSec >= totalSec) break;
    cursor += strideSec;
    idx += 1;
  }
  return chunks;
}

/**
 * Linearly crossfades adjacent Long-Video chunks across their 1-second (24f) overlap
 * so seam discontinuities vanish without dropping frame accuracy.
 */
export function stitchLongVideoChunks(
  chunks: LongVideoChunkRecord[]
): Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }> {
  if (chunks.length === 0) return [];
  const sorted = [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
  const out: Array<{ t: number; body: BodyBoneEulerMap; __pelvisT?: [number, number, number] }> = [];

  for (let c = 0; c < sorted.length; c += 1) {
    const rec = sorted[c];
    if (c === 0) {
      for (const f of rec.frames) out.push({ ...f, body: { ...f.body } });
      continue;
    }
    const overlap = Math.min(rec.overlapFrames || LONG_VIDEO_OVERLAP_FRAMES, out.length, rec.frames.length);
    for (let i = 0; i < overlap; i += 1) {
      const prevIdx = out.length - overlap + i;
      const alpha = (i + 1) / (overlap + 1);
      const a = out[prevIdx];
      const b = rec.frames[i];
      const blended: BodyBoneEulerMap = { ...a.body };
      for (const key of Object.keys(b.body) as Array<keyof BodyBoneEulerMap>) {
        const va = a.body[key];
        const vb = b.body[key];
        if (va && vb) {
          blended[key] = [
            va[0] + (vb[0] - va[0]) * alpha,
            va[1] + (vb[1] - va[1]) * alpha,
            va[2] + (vb[2] - va[2]) * alpha,
          ];
        } else if (vb) {
          blended[key] = vb;
        }
      }
      out[prevIdx] = { ...a, body: blended };
    }
    for (let i = overlap; i < rec.frames.length; i += 1) {
      out.push({
        ...rec.frames[i],
        t: out.length / KUMSENYE_FPS,
        body: { ...rec.frames[i].body },
      });
    }
  }
  return out;
}

/**
 * Decimates timeline / chart samples when clip length exceeds 480 frames (>20s)
 * so timeline & chart views stay fast and legible without dropping peaks.
 */
export function decimateSeriesForChart<T>(
  series: T[],
  maxPoints = 480
): T[] {
  if (series.length <= maxPoints) return series;
  const step = series.length / maxPoints;
  const out: T[] = [];
  for (let i = 0; i < maxPoints; i += 1) {
    out.push(series[Math.min(series.length - 1, Math.floor(i * step))]);
  }
  return out;
}
