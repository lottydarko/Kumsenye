// DARKO ANIMATION ENGINE — frame compiler.
// PNG sequence (+ optional audio) -> real MP4 via ffmpeg, then ffprobe-verify.
// Usage: node src/compile.mjs out/<scene> --fps 24 [--audio voice.wav]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dir = path.resolve(args[0]);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const FPS = opt('--fps', '24');
const audio = opt('--audio', null);
const scene = path.basename(dir);
const framesDir = path.join(dir, 'frames');
const count = fs.readdirSync(framesDir).filter(f => f.endsWith('.png')).length;
if (!count) throw new Error('no frames in ' + framesDir);
const out = path.join(dir, `${scene}.mp4`);
const ffArgs = ['-y', '-framerate', FPS, '-i', path.join(framesDir, 'f_%04d.png')];
if (audio) ffArgs.push('-i', path.resolve(audio));
ffArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', FPS);
if (audio) ffArgs.push('-c:a', 'aac', '-shortest');
ffArgs.push(out);
execFileSync('ffmpeg', ffArgs, { stdio: 'pipe' });
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', out]).toString());
const v = probe.streams.find(s => s.codec_type === 'video');
console.log(JSON.stringify({ file: out, framesIn: count, codec: v.codec_name, size: `${v.width}x${v.height}`, fps: v.r_frame_rate, duration: probe.format.duration, bytes: fs.statSync(out).size }));
