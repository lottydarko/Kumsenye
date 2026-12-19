import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/home/hatch/workspace/darko-animation-engine';
const MIME = { '.html':'text/html', '.mjs':'text/javascript', '.json':'application/json', '.glb':'model/gltf-binary' };
const server = http.createServer((req,res)=>{ const p = path.join(root, decodeURIComponent(new URL(req.url,'http://x').pathname)); if(!p.startsWith(root)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);return res.end();} res.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(res); });
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const html = `<!doctype html><body style="margin:0;background:#111"><canvas id="c" width="400" height="700"></canvas>
<script type="importmap">{"imports":{"three":"/vendor/three.module.js","three/addons/":"/vendor/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true });
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14100c);
const cam = new THREE.PerspectiveCamera(40, 400/700, 0.01, 100);
scene.add(new THREE.AmbientLight(0xffffff, 1.6));
const key = new THREE.DirectionalLight(0xffe0b8, 2.2); key.position.set(2,3,3); scene.add(key);
const g = await new GLTFLoader().loadAsync('/assets/lotty/lotty-model.glb');
const box = new THREE.Box3().setFromObject(g.scene);
const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
window.__info = { size: size.toArray().map(v=>+v.toFixed(3)), center: ctr.toArray().map(v=>+v.toFixed(3)) };
g.scene.position.y = -box.min.y;
scene.add(g.scene);
cam.position.set(0, size.y * 0.92, size.y * 0.85);
cam.lookAt(0, size.y * 0.9, 0);
renderer.render(scene, cam);
window.__done = true;
</script></body>`;
const page_promise = (async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
  page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${server.address().port}/x.html`);
  // serve html at /x.html via a one-off handler swap
  await page.waitForTimeout(100);
  await browser.close(); server.close();
})();
