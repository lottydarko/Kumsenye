import { KUMSENYE_FPS, type FaceFrame, type FaceRigFile } from '../types/kumsenye';

/**
 * Extracts a real 24 fps kumsenye-face rig JSON from any uploaded voice audio file
 * using Web Audio RMS amplitude analysis. Deterministic, runs 100% locally.
 */
export async function extractLipSyncRigFromAudioFile(file: File): Promise<{
  rig: FaceRigFile;
  durationSec: number;
  objectUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtor();

  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const durationSec = audioBuffer.duration;
    const totalFrames = Math.max(12, Math.round(durationSec * KUMSENYE_FPS));
    const samplesPerFrame = Math.max(1, Math.floor(audioBuffer.sampleRate / KUMSENYE_FPS));
    const channelData = audioBuffer.getChannelData(0);

    const rawRms: number[] = [];
    let maxRms = 0.001;

    for (let f = 0; f < totalFrames; f += 1) {
      const start = f * samplesPerFrame;
      const end = Math.min(channelData.length, start + samplesPerFrame);
      let sumSq = 0;
      const count = Math.max(1, end - start);
      for (let i = start; i < end; i += 1) {
        const s = channelData[i] ?? 0;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / count);
      rawRms.push(rms);
      if (rms > maxRms) maxRms = rms;
    }

    // Smooth envelope and map to frozen 4-channel contract
    const frames: FaceFrame[] = [];
    let prevJaw = 0;
    for (let f = 0; f < totalFrames; f += 1) {
      const norm = Math.min(1, rawRms[f] / (maxRms * 0.78));
      // Noise gate so silences close the jaw cleanly
      const gated = norm < 0.12 ? 0 : (norm - 0.12) / 0.88;
      // Fast attack, slightly smoother release for natural syllable motion
      const coeff = gated > prevJaw ? 0.65 : 0.35;
      const jawOpen = +(prevJaw * (1 - coeff) + gated * 0.95 * coeff).toFixed(2);
      prevJaw = jawOpen;

      const mouthWide = +(Math.min(1, jawOpen * 0.38 + 0.06)).toFixed(2);
      // Slight brow lift on louder emphasis beats
      const browRaise = +(Math.min(1, Math.max(0, (jawOpen - 0.48) * 0.9))).toFixed(2);
      // Natural periodic blink every ~84 frames (3.5s)
      const blinkCycle = f % 84;
      const blink =
        blinkCycle === 60 || blinkCycle === 64
          ? 0.45
          : blinkCycle === 61 || blinkCycle === 63
            ? 0.85
            : blinkCycle === 62
              ? 1.0
              : 0;

      frames.push({ jawOpen, mouthWide, browRaise, blink });
    }

    return {
      rig: {
        app: 'kumsenye-face',
        version: 1,
        fps: 24,
        frames,
      },
      durationSec,
      objectUrl,
    };
  } finally {
    ctx.close().catch(() => {});
  }
}
