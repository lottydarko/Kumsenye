// DARKO ANIMATION ENGINE — the talking rigger (audio -> facial rig).
// Reads a WAV, measures per-frame amplitude + spectral tilt at the render
// frame rate, writes rig JSON: one entry per frame with
//   jawOpen   0..1  (loudness -> how far the jaw drops)
//   mouthWide 0..1  (bright/high-frequency energy -> spread lips, "ee" lean;
//                    dark/low energy -> rounder mouth, "oo" lean)
// Deterministic: same audio in, same rig out. No model, no network.
// Usage: node src/talk-rig.mjs voice.wav --fps 24 --out rig.json
import fs from 'node:fs';

const args = process.argv.slice(2);
const wavPath = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const FPS = parseInt(opt('--fps', '24'));
const outPath = opt('--out', 'rig.json');

const buf = fs.readFileSync(wavPath);
// Minimal WAV parse (PCM16 mono/stereo).
let off = 12, fmt = null, data = null;
while (off < buf.length - 8) {
  const id = buf.toString('ascii', off, off + 4);
  const size = buf.readUInt32LE(off + 4);
  if (id === 'fmt ') fmt = { channels: buf.readUInt16LE(off + 10), rate: buf.readUInt32LE(off + 12), bits: buf.readUInt16LE(off + 22) };
  if (id === 'data') { data = buf.subarray(off + 8, off + 8 + size); break; }
  off += 8 + size + (size % 2);
}
if (!fmt || !data || fmt.bits !== 16) throw new Error('need PCM16 WAV');
const ch = fmt.channels, rate = fmt.rate;
const totalSamples = Math.floor(data.length / 2 / ch);
const samples = new Float32Array(totalSamples);
for (let i = 0; i < totalSamples; i++) {
  let s = 0;
  for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2) / 32768;
  samples[i] = s / ch;
}
const perFrame = Math.floor(rate / FPS);
const nFrames = Math.floor(totalSamples / perFrame);
// Pass 1: raw per-frame RMS + zero-crossing rate (cheap brightness proxy).
const raw = [];
let peak = 0;
for (let f = 0; f < nFrames; f++) {
  let sum = 0, zc = 0, prev = 0;
  for (let i = 0; i < perFrame; i++) {
    const s = samples[f * perFrame + i];
    sum += s * s;
    if (i > 0 && (s >= 0) !== (prev >= 0)) zc++;
    prev = s;
  }
  const rms = Math.sqrt(sum / perFrame);
  if (rms > peak) peak = rms;
  raw.push({ rms, zcr: zc / perFrame });
}
// Pass 2: smooth (attack fast, release slower — like a real jaw), normalize.
const frames = [];
let jaw = 0;
for (let f = 0; f < nFrames; f++) {
  const target = peak > 0 ? Math.min(1, (raw[f].rms / peak) * 1.15) : 0;
  jaw = target > jaw ? jaw + (target - jaw) * 0.65 : jaw + (target - jaw) * 0.28;
  const wide = Math.max(0, Math.min(1, (raw[f].zcr - 0.04) * 6)) * (jaw > 0.08 ? 1 : 0);
  frames.push({ jawOpen: +jaw.toFixed(3), mouthWide: +wide.toFixed(3) });
}
const rig = { source: wavPath, fps: FPS, sampleRate: rate, frames };
fs.mkdirSync(new URL('.', `file://${outPath.startsWith('/') ? outPath : process.cwd() + '/' + outPath}`).pathname, { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(rig));
console.log(JSON.stringify({ out: outPath, frames: nFrames, seconds: +(nFrames / FPS).toFixed(2), peak: +peak.toFixed(3) }));
