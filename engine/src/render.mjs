// DARKO ANIMATION ENGINE — frame stepper.
// Loads a scene, steps it frame by frame (deterministic), screenshots each
// frame to a PNG sequence. Resumable: frames already on disk are skipped.
// Usage: node src/render.mjs scenes/test-scene.html --frames 48 --fps 24 --w 640 --h 480 [--rig out/<scene>/rig.json]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const sceneArg = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const FRAMES = parseInt(opt('--frames', '48'));
const FPS = parseInt(opt('--fps', '24'));
const W = parseInt(opt('--w', '640'));
const H = parseInt(opt('--h', '480'));
const sceneName = path.basename(sceneArg.split('?')[0]).replace(/\.html$/, '');
const outDir = path.join(root, 'out', sceneName, 'frames');
fs.mkdirSync(outDir, { recursive: true });

let rig = null;
const rigPath = opt('--rig', null);
if (rigPath) rig = JSON.parse(fs.readFileSync(path.resolve(rigPath), 'utf8'));

import http from 'node:http';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const sceneUrl = `http://127.0.0.1:${server.address().port}/${sceneArg}`;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(sceneUrl);
await page.waitForFunction(() => window.__scene && window.__scene.ready === true, null, { timeout: 30000 });

let done = 0, skipped = 0;
for (let n = 0; n < FRAMES; n++) {
  const f = path.join(outDir, `f_${String(n).padStart(4, '0')}.png`);
  if (fs.existsSync(f) && fs.statSync(f).size > 0) { skipped++; continue; }
  const rigFrame = rig && rig.frames ? rig.frames[n] || null : null;
  await page.evaluate(([frame, rf, fps]) => window.__scene.setFrame(frame, rf, fps), [n, rigFrame, FPS]);
  await page.screenshot({ path: f });
  done++;
}
await browser.close();
server.close();
console.log(JSON.stringify({ scene: sceneName, frames: FRAMES, rendered: done, skipped, fps: FPS, size: `${W}x${H}`, outDir }));
