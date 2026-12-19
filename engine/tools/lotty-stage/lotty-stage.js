import * as THREE from 'three';
import { VSplatLoader, SplatClipLoader, Quat, Vec3 } from '@viggle/splat-engine-three';

// KUMSENYE — Lotty Stage. Plays a kumsenye-face rig file on the real Lotty
// vsplat through the measured driver (src/lotty-face-driver.md, GAIN 2.0).
const GAIN = 2.0, JAW_MAX = 12, JAW_CAP = 15, WIDE_MM = 7;
const status = (t) => { document.getElementById('status').textContent = t; };
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true });
renderer.setSize(800, 800); renderer.setPixelRatio(1);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x17110c);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
camera.position.set(0.05, 1.66, 0.9); camera.lookAt(0, 1.6, 0);

const character = await new VSplatLoader().loadAsync('../../library/lotty/lotty.vsplat');
scene.add(character);
character.play(await new SplatClipLoader().loadAsync('../../library/lotty/standing-idle.glb'));
character.time = 1.0; character.rotation.y = Math.PI;
const arm = character.armature, names = [...arm.rigBoneNames], idx = (n) => names.indexOf(n);
const JAW = idx('FACIAL_C_Jaw'), LIP = idx('FACIAL_C_LowerLipRotation');
const CL = idx('FACIAL_L_LipCorner'), CR = idx('FACIAL_R_LipCorner');
const MU = idx('FACIAL_C_MouthUpper'), ML = idx('FACIAL_C_MouthLower');
const Z = new Vec3(0, 0, 1);
status('Lotty loaded — ' + names.length + ' bones. Load a face rig and play.');

let rig = null, playing = false, startT = 0, lastNow = 0;
// Lotty's recorded Studio performance loads by default — one click to play.
try {
  const j = await (await fetch('../../rigs/face-rig-from-studio.json')).json();
  if (j.app === 'kumsenye-face') { rig = j; status('Lotty loaded — ' + names.length + ' bones. Your rig is in (' + j.frames.length + ' frames). Hit play.'); }
} catch (e) { /* file picker still works */ }
document.getElementById('rigFile').addEventListener('change', async (e) => {
  const j = JSON.parse(await e.target.files[0].text());
  if (j.app !== 'kumsenye-face') { status('not a kumsenye-face rig'); return; }
  rig = j; status('rig loaded: ' + j.frames.length + ' frames @ ' + j.fps + ' fps');
});
document.getElementById('play').onclick = () => {
  if (!rig) { status('load a face rig first'); return; }
  playing = true; startT = performance.now(); lastNow = startT;
  arm.poseModifier = (pose) => {
    const now = performance.now();
    const fi = Math.floor((now - startT) / 1000 * rig.fps);
    if (fi >= rig.frames.length) { playing = false; arm.poseModifier = null; status('performance done'); return; }
    const f = rig.frames[fi];
    const jawDeg = Math.max(-JAW_CAP, -(f.jawOpen * JAW_MAX * GAIN));
    const off = new Quat().setFromAxisAngle(Z, jawDeg);
    for (const i of [JAW, LIP]) { const q = pose.rotations[i]; q.mul2(q, off); q.normalize(); }
    const wide = f.mouthWide * (WIDE_MM / 1000) * GAIN;
    if (CL >= 0) pose.positions[CL].z -= wide;
    if (CR >= 0) pose.positions[CR].z += wide;
    const part = f.jawOpen * 0.5;
    if (MU >= 0) pose.positions[MU].x -= 0.005 * part;
    if (ML >= 0) { pose.positions[ML].x += 0.0048 * part; pose.positions[ML].y += 0.0036 * part; }
  };
  status('performing…');
};
document.getElementById('stop').onclick = () => { playing = false; arm.poseModifier = null; status('stopped'); };

renderer.setAnimationLoop(() => { character.update(0.016); renderer.render(scene, camera); });
window.__lottyStage = { ready: true, bones: names.length, rigFrames: () => rig ? rig.frames.length : 0, setRig: (j) => { rig = j; }, play: () => document.getElementById('play').click(),
  // hold one rig frame still (proof stills / scrubbing)
  setFrame: (fi) => { if (!rig) return false; const f = rig.frames[Math.max(0, Math.min(fi, rig.frames.length - 1))];
    arm.poseModifier = (pose) => { const jawDeg = Math.max(-JAW_CAP, -(f.jawOpen * JAW_MAX * GAIN));
      const off = new Quat().setFromAxisAngle(Z, jawDeg);
      for (const i of [JAW, LIP]) { const q = pose.rotations[i]; q.mul2(q, off); q.normalize(); }
      const wide = f.mouthWide * (WIDE_MM / 1000) * GAIN;
      if (CL >= 0) pose.positions[CL].z -= wide; if (CR >= 0) pose.positions[CR].z += wide;
      const part = f.jawOpen * 0.5;
      if (MU >= 0) pose.positions[MU].x -= 0.005 * part;
      if (ML >= 0) { pose.positions[ML].x += 0.0048 * part; pose.positions[ML].y += 0.0036 * part; } };
    return true; } };
