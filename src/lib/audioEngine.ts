import { dbToLinear } from './timecode';
import type { MusicClip, SfxCategory, SfxClip } from '../types/kumsenye';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Deterministic lightweight Web Audio cue previewer for SFX hits & music bits
 * when no uploaded .wav/.mp3 file is attached yet.
 */
export function playSfxPreview(category: SfxCategory, gainDb: number = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const vol = Math.min(0.45, Math.max(0.02, 0.22 * dbToLinear(gainDb)));
  const master = ctx.createGain();
  master.gain.setValueAtTime(vol, now);
  master.connect(ctx.destination);

  if (category === 'Chime') {
    [880, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.45, now + idx * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.65);
      osc.connect(g);
      g.connect(master);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.7);
    });
    return;
  }

  if (category === 'Impact' || category === 'Door') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(category === 'Door' ? 140 : 110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    g.gain.setValueAtTime(0.9, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.22);
    return;
  }

  // Short filtered noise burst for Footstep, Foley, Cloth, Room Tone
  const dur = category === 'Room Tone' ? 0.5 : 0.14;
  const bufSize = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = category === 'Cloth' ? 'highpass' : 'bandpass';
  filter.frequency.setValueAtTime(
    category === 'Footstep' ? 320 : category === 'Foley' ? 950 : 1600,
    now
  );
  src.connect(filter);
  filter.connect(master);
  src.start(now);
}

export function playMusicBitPreview(clip: MusicClip): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const durSec = Math.min(2.4, Math.max(0.5, clip.durationFrames / 24));
  const vol = Math.min(0.28, Math.max(0.02, 0.14 * dbToLinear(clip.gainDb)));
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, now);
  master.gain.linearRampToValueAtTime(vol, now + 0.18);
  master.gain.setValueAtTime(vol, now + Math.max(0.2, durSec - 0.35));
  master.gain.exponentialRampToValueAtTime(0.001, now + durSec);
  master.connect(ctx.destination);

  // Warm subdued minor-9th studio sting chord
  const freqs = [196, 233.08, 293.66, 349.23];
  freqs.forEach((f) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    osc.connect(lp);
    lp.connect(master);
    osc.start(now);
    osc.stop(now + durSec + 0.05);
  });
}

export function playUploadedAudioUrl(url: string, gainDb: number = 0): HTMLAudioElement {
  const el = new Audio(url);
  el.volume = Math.min(1, Math.max(0, 0.85 * dbToLinear(gainDb)));
  el.play().catch(() => {});
  return el;
}

export function triggerCueAtPlayhead(clip: SfxClip | MusicClip): void {
  if (clip.audioObjectUrl) {
    playUploadedAudioUrl(clip.audioObjectUrl, clip.gainDb);
    return;
  }
  if (clip.kind === 'sfx') {
    playSfxPreview(clip.category, clip.gainDb);
  } else {
    playMusicBitPreview(clip);
  }
}
