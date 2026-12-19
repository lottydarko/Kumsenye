// imports/lowrider-broll/full/scene28LowriderBroll.ts
import * as THREE5 from "three";

// imports/lowrider-broll/full/songMap.ts
var BPM = 99;
var BEAT_INTERVAL = 60 / BPM;
var BAR_INTERVAL = BEAT_INTERVAL * 4;
var TOTAL_DURATION = 227.83;
var INTENSITY_BY_SECOND = (() => {
  const arr = new Array(229).fill(0);
  for (let s = 0; s <= 228; s++) {
    if (s >= 223) {
      arr[s] = 0;
    } else if (s < 12) {
      arr[s] = 0.14 + s / 12 * 0.1;
    } else if (s < 43) {
      const u = (s - 12) / 31;
      arr[s] = 0.24 + u * 0.14 + Math.sin(s * 0.8) * 0.02;
    } else if (s < 51) {
      const u = (s - 43) / 8;
      arr[s] = 0.4 + Math.sin(u * Math.PI) * 0.16;
    } else if (s < 72) {
      const u = (s - 51) / 21;
      arr[s] = 0.38 + u * 0.24;
    } else if (s <= 82) {
      if (s === 78) arr[s] = 0.92;
      else if (s < 78) arr[s] = 0.66 + (s - 72) / 6 * 0.26;
      else arr[s] = 0.92 - (s - 78) / 4 * 0.24;
    } else if (s < 126) {
      const u = (s - 82) / 44;
      arr[s] = 0.62 * (1 - u) + 0.22 * u + Math.sin(s * 0.45) * 0.03;
    } else if (s < 175) {
      const u = (s - 126) / 49;
      arr[s] = 0.14 + Math.sin(u * Math.PI) * 0.05 + Math.cos(s * 0.35) * 0.02;
    } else if (s < 191) {
      const u = (s - 175) / 16;
      arr[s] = 0.18 + u * 0.28;
    } else if (s <= 199) {
      const u = (s - 191) / 8;
      arr[s] = 0.48 + Math.sin(u * Math.PI) * 0.22;
    } else if (s < 204) {
      const u = (s - 199) / 5;
      arr[s] = 0.46 - u * 0.14;
    } else {
      const u = (s - 204) / 19;
      arr[s] = Math.max(0.03, 0.32 * Math.pow(1 - u, 1.3));
    }
  }
  return arr;
})();
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// imports/lowrider-broll/full/cinematicDirector.ts
import * as THREE2 from "three";

// imports/lowrider-broll/full/craneRig.ts
import * as THREE from "three";

// imports/lowrider-broll/full/cinematicDirector.ts
function focalMmToFovDeg(mm) {
  const sensorH = 24;
  return THREE2.MathUtils.radToDeg(2 * Math.atan(sensorH / (2 * mm)));
}
var _pA = new THREE2.Vector3();
var _pB = new THREE2.Vector3();
var _lA = new THREE2.Vector3();
var _lB = new THREE2.Vector3();
var _dir = new THREE2.Vector3();
var _side = new THREE2.Vector3();
var _offset = new THREE2.Vector3();

// imports/lowrider-broll/full/lowriderTextures.ts
import * as THREE3 from "three";
function createOffscreenCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return [canvas, ctx];
}
function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let x = Math.imul(s ^ s >>> 15, 1 | s);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
function createRainBeadNormalMap(maxAniso) {
  const size = 256;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 128;
    d[i + 1] = 128;
    d[i + 2] = 255;
    d[i + 3] = 255;
  }
  const rand = seededRand(8821);
  for (let b = 0; b < 520; b++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const isHero = b < 190;
    const r = isHero ? 2.2 + rand() * 3.8 : 0.9 + rand() * 1.4;
    const rInt = Math.ceil(r);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const distSq = dx * dx + dy * dy;
        if (distSq > r * r) continue;
        const px = (Math.round(cx + dx) % size + size) % size;
        const py = (Math.round(cy + dy) % size + size) % size;
        const nx = dx / r;
        const ny = dy / r;
        const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
        const idx = (py * size + px) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.78 + 0.5) * 255)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.78 + 0.5) * 255)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE3.CanvasTexture(cv);
  tex.colorSpace = THREE3.NoColorSpace;
  tex.wrapS = THREE3.RepeatWrapping;
  tex.wrapT = THREE3.RepeatWrapping;
  tex.repeat.set(7, 4);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createTireTreadBump(maxAniso) {
  const w = 512;
  const h = 256;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  ctx.fillStyle = "#a8a8a8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#222222";
  for (const gx of [108, 198, 314, 404]) {
    ctx.fillRect(gx - 8, 0, 16, h);
  }
  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = 7;
  for (let y = -32; y < h + 32; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(192, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, y);
    ctx.lineTo(w - 192, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(212, y + 8);
    ctx.lineTo(300, y - 6);
    ctx.stroke();
  }
  const tex = new THREE3.CanvasTexture(cv);
  tex.colorSpace = THREE3.NoColorSpace;
  tex.wrapS = THREE3.RepeatWrapping;
  tex.wrapT = THREE3.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createTireSidewallTexture(maxAniso, whitewall) {
  const size = 512;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.fillStyle = "#121317";
  ctx.fillRect(0, 0, size, size);
  for (let r = 135; r <= 245; r += 6) {
    ctx.strokeStyle = r % 12 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (whitewall) {
    ctx.strokeStyle = "#eceef2";
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.arc(cx, cy, 174, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#1a1c22";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 162, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 186, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE3.CanvasTexture(cv);
  tex.colorSpace = THREE3.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createBrakeDiscTexture(maxAniso) {
  const size = 256;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.fillStyle = "#5a6069";
  ctx.fillRect(0, 0, size, size);
  for (let r = 46; r < 118; r += 2) {
    ctx.strokeStyle = r % 4 === 0 ? "rgba(220,226,235,0.25)" : "rgba(30,33,38,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#14161a";
  for (let a = 0; a < 16; a++) {
    const ang = a / 16 * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const rr = 64 + k * 19;
      const th = ang + k * 0.11;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE3.CanvasTexture(cv);
  tex.colorSpace = THREE3.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
function createWetAsphaltBundle(maxAniso) {
  const size = 1024;
  const [cv, ctx] = createOffscreenCanvas(size, size);
  const [rcv, rctx] = createOffscreenCanvas(size, size);
  const [ncv, nctx] = createOffscreenCanvas(size, size);
  const rand = seededRand(4027);
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#626262";
  rctx.fillRect(0, 0, size, size);
  for (const wx of [185, 325, 695, 835]) {
    const g = ctx.createLinearGradient(wx - 48, 0, wx + 48, 0);
    g.addColorStop(0, "rgba(3,4,6,0)");
    g.addColorStop(0.5, "rgba(11,13,18,0.82)");
    g.addColorStop(1, "rgba(3,4,6,0)");
    ctx.fillStyle = g;
    ctx.fillRect(wx - 48, 0, 96, size);
    const rg = rctx.createLinearGradient(wx - 55, 0, wx + 55, 0);
    rg.addColorStop(0, "rgba(98,98,98,0)");
    rg.addColorStop(0.5, "rgba(10,10,10,0.95)");
    rg.addColorStop(1, "rgba(98,98,98,0)");
    rctx.fillStyle = rg;
    rctx.fillRect(wx - 55, 0, 110, size);
  }
  for (let p = 0; p < 28; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const rx = 38 + rand() * 88;
    const ry = 70 + rand() * 140;
    const pg = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    pg.addColorStop(0, "#070707");
    pg.addColorStop(0.65, "#181818");
    pg.addColorStop(1, "rgba(98,98,98,0)");
    rctx.fillStyle = pg;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    rctx.fill();
  }
  for (let i = 0; i < 11e3; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.52;
    ctx.fillStyle = bright ? "rgba(255,255,255,0.022)" : "rgba(0,0,0,0.28)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = "#5c4114";
  ctx.fillRect(498, 0, 10, size);
  ctx.fillRect(516, 0, 10, size);
  ctx.fillStyle = "rgba(130,138,150,0.34)";
  for (const lx of [254, 766]) {
    for (let y = 32; y < size; y += 170) {
      ctx.fillRect(lx, y, 8, 84);
    }
  }
  ctx.fillStyle = "rgba(110,10,18,0.52)";
  ctx.fillRect(16, 0, 8, size);
  ctx.fillRect(size - 24, 0, 8, size);
  const nImg = nctx.createImageData(size, size);
  const nd = nImg.data;
  for (let i = 0; i < nd.length; i += 4) {
    const g = (rand() - 0.5) * 30;
    nd[i] = Math.max(0, Math.min(255, Math.round(128 + g)));
    nd[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (rand() - 0.5) * 30)));
    nd[i + 2] = 248;
    nd[i + 3] = 255;
  }
  nctx.putImageData(nImg, 0, 0);
  const map = new THREE3.CanvasTexture(cv);
  map.colorSpace = THREE3.SRGBColorSpace;
  map.wrapS = THREE3.RepeatWrapping;
  map.wrapT = THREE3.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = maxAniso;
  const roughness = new THREE3.CanvasTexture(rcv);
  roughness.colorSpace = THREE3.NoColorSpace;
  roughness.wrapS = THREE3.RepeatWrapping;
  roughness.wrapT = THREE3.RepeatWrapping;
  roughness.repeat.set(1, 2);
  roughness.anisotropy = maxAniso;
  const normal = new THREE3.CanvasTexture(ncv);
  normal.colorSpace = THREE3.NoColorSpace;
  normal.wrapS = THREE3.RepeatWrapping;
  normal.wrapT = THREE3.RepeatWrapping;
  normal.repeat.set(4, 8);
  normal.anisotropy = maxAniso;
  return { map, roughness, normal };
}
function createSkyscraperFacade(maxAniso, seed, glassStyle) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = glassStyle ? "#030406" : "#050608";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = glassStyle ? "#222222" : "#909090";
  rctx.fillRect(0, 0, w, h);
  const cols = glassStyle ? 10 : 8;
  const rows = 24;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    const isGround = r >= rows - 2;
    for (let c = 0; c < cols; c++) {
      const padX = glassStyle ? 3 : 7;
      const padY = glassStyle ? 5 : 8;
      const wx = c * cw + padX;
      const wy = r * ch + padY;
      const ww = cw - padX * 2;
      const wh = ch - padY * 2;
      rctx.fillStyle = "#141414";
      rctx.fillRect(wx, wy, ww, wh);
      const roll = rand();
      const lit = isGround ? roll > 0.72 : roll > 0.86;
      if (lit) {
        let winHex = "#384658";
        if (isGround) {
          winHex = roll > 0.88 ? "#6e0a12" : "#586272";
        } else if (roll > 0.96) {
          winHex = "#720b14";
        } else if (roll > 0.91) {
          winHex = "#745e3e";
        } else {
          winHex = "#3b485a";
        }
        ctx.fillStyle = winHex;
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = winHex;
        ectx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = "rgba(2,3,5,0.55)";
        ctx.fillRect(wx + ww * 0.48, wy, 2, wh);
        ectx.fillStyle = "rgba(0,0,0,0.6)";
        ectx.fillRect(wx + ww * 0.48, wy, 2, wh);
      } else {
        ctx.fillStyle = "#05070b";
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
    ctx.fillStyle = "#020203";
    ctx.fillRect(0, r * ch, w, 5);
    rctx.fillStyle = "#707070";
    rctx.fillRect(0, r * ch, w, 5);
  }
  const map = new THREE3.CanvasTexture(cv);
  map.colorSpace = THREE3.SRGBColorSpace;
  map.wrapS = THREE3.RepeatWrapping;
  map.wrapT = THREE3.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE3.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE3.SRGBColorSpace;
  emissiveMap.wrapS = THREE3.RepeatWrapping;
  emissiveMap.wrapT = THREE3.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE3.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE3.NoColorSpace;
  roughnessMap.wrapS = THREE3.RepeatWrapping;
  roughnessMap.wrapT = THREE3.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function drawComputerScreenFrame(ctx, w, h, timeSec) {
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#380910";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.fillStyle = "#7c0a14";
  ctx.fillRect(36, 36, w - 72, 62);
  ctx.fillStyle = "#f4f6fa";
  ctx.font = 'bold 28px "IBM Plex Mono", monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RAINDROPS IN THE NIGHT // UNIT 01", 54, 68);
  const pulseOn = Math.sin(timeSec * 3) > 0;
  ctx.fillStyle = pulseOn ? "#ff3848" : "#7a121c";
  ctx.beginPath();
  ctx.arc(w - 72, 67, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e5e8f0";
  ctx.font = 'bold 18px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("REC", w - 92, 68);
  ctx.fillStyle = "#090b10";
  ctx.fillRect(48, 122, w - 96, 390);
  ctx.strokeStyle = "#242934";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 122, w - 96, 390);
  ctx.strokeStyle = "rgba(180, 18, 30, 0.14)";
  ctx.lineWidth = 1;
  for (let gx = 48; gx < w - 48; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 122);
    ctx.lineTo(gx, 512);
    ctx.stroke();
  }
  for (let gy = 122; gy < 512; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(48, gy);
    ctx.lineTo(w - 48, gy);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#e4e8f2";
  ctx.font = 'bold 58px "IBM Plex Mono", monospace';
  ctx.fillText("RAINDROPS IN THE NIGHT", w * 0.5, 250);
  ctx.fillStyle = "#c81422";
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.fillText("SIGNAL LOCKED \xB7 99.0 BPM \xB7 TITLE FEED ACTIVE", w * 0.5, 312);
  ctx.strokeStyle = "#d41624";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 84; x <= w - 84; x += 6) {
    const u = (x - 84) / (w - 168);
    const env = Math.sin(u * Math.PI);
    const y = 422 + Math.sin(u * 26 + timeSec * 5.2) * 28 * env + Math.cos(u * 62 - timeSec * 8.4) * 11 * env;
    if (x === 84) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#0e1117";
  ctx.fillRect(48, 536, w - 96, 176);
  ctx.strokeStyle = "#380910";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 536, w - 96, 176);
  ctx.textAlign = "left";
  ctx.fillStyle = "#9aa4b6";
  ctx.font = '20px "IBM Plex Mono", monospace';
  ctx.fillText("> ROUTE: SOUTH CORRIDOR EXPRESSWAY -> INTRO SEQUENCE", 74, 578);
  ctx.fillStyle = "#d6dce8";
  ctx.fillText("> CONVOY: OBSIDIAN / SATIN CRIMSON / GUNMETAL FORMATION", 74, 622);
  ctx.fillStyle = "#c81624";
  ctx.fillText(`> FRAME CLOCK: ${timeSec.toFixed(2)}s  |  STATUS: READY`, 74, 666);
  ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
}
function createBrutalistConcreteFacade(maxAniso, seed) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = "#07080b";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#a8a8a8";
  rctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? "#0c0e13" : "#040507";
    ctx.fillRect(x, 0, 8, h);
  }
  for (let s = 0; s < 140; s++) {
    const sx = rand() * w;
    const sy = rand() * h;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(sx, sy, 3 + rand() * 8, 40 + rand() * 140);
  }
  const rows = 28;
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    const ry = r * (h / rows);
    ctx.fillStyle = "#111319";
    ctx.fillRect(0, ry, w, 7);
    rctx.fillStyle = "#4a4a4a";
    rctx.fillRect(0, ry, w, 7);
    for (let c = 0; c < cols; c++) {
      const wx = c * (w / cols) + 12;
      const wy = ry + 11;
      const ww = w / cols - 24;
      const wh = 12;
      const lit = rand() > 0.89;
      if (lit) {
        const col = rand() > 0.72 ? "#6e0b13" : "#4a5668";
        ctx.fillStyle = col;
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = col;
        ectx.fillRect(wx, wy, ww, wh);
      } else {
        ctx.fillStyle = "#030406";
        ctx.fillRect(wx, wy, ww, wh);
      }
      rctx.fillStyle = "#1c1c1c";
      rctx.fillRect(wx, wy, ww, wh);
    }
  }
  const map = new THREE3.CanvasTexture(cv);
  map.colorSpace = THREE3.SRGBColorSpace;
  map.wrapS = THREE3.RepeatWrapping;
  map.wrapT = THREE3.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE3.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE3.SRGBColorSpace;
  emissiveMap.wrapS = THREE3.RepeatWrapping;
  emissiveMap.wrapT = THREE3.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE3.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE3.NoColorSpace;
  roughnessMap.wrapS = THREE3.RepeatWrapping;
  roughnessMap.wrapT = THREE3.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function createIndustrialSteelFacade(maxAniso, seed) {
  const w = 512;
  const h = 1024;
  const [cv, ctx] = createOffscreenCanvas(w, h);
  const [ecv, ectx] = createOffscreenCanvas(w, h);
  const [rcv, rctx] = createOffscreenCanvas(w, h);
  const rand = seededRand(seed);
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = "#383838";
  rctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 12) {
    ctx.fillStyle = x / 12 % 2 === 0 ? "#090b0f" : "#020203";
    ctx.fillRect(x, 0, 5, h);
    rctx.fillStyle = x / 12 % 2 === 0 ? "#242424" : "#585858";
    rctx.fillRect(x, 0, 5, h);
  }
  for (let y = 0; y < h; y += 64) {
    ctx.fillStyle = "#12151c";
    ctx.fillRect(0, y, w, 4);
    for (let x = 8; x < w; x += 32) {
      if (rand() > 0.85) {
        const vent = rand() > 0.5 ? "#5c0810" : "#354050";
        ctx.fillStyle = vent;
        ctx.fillRect(x, y + 18, 22, 16);
        ectx.fillStyle = vent;
        ectx.fillRect(x, y + 18, 22, 16);
      }
    }
  }
  const map = new THREE3.CanvasTexture(cv);
  map.colorSpace = THREE3.SRGBColorSpace;
  map.wrapS = THREE3.RepeatWrapping;
  map.wrapT = THREE3.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE3.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE3.SRGBColorSpace;
  emissiveMap.wrapS = THREE3.RepeatWrapping;
  emissiveMap.wrapT = THREE3.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE3.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE3.NoColorSpace;
  roughnessMap.wrapS = THREE3.RepeatWrapping;
  roughnessMap.wrapT = THREE3.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;
  return { map, emissiveMap, roughnessMap };
}
function createLowriderSharedTextures(maxAniso) {
  const rainBeadNormal = createRainBeadNormalMap(maxAniso);
  const tireTreadBump = createTireTreadBump(maxAniso);
  const tireWhitewallAlbedo = createTireSidewallTexture(maxAniso, true);
  const tireBlackwallAlbedo = createTireSidewallTexture(maxAniso, false);
  const brakeDiscMap = createBrakeDiscTexture(maxAniso);
  const asphalt = createWetAsphaltBundle(maxAniso);
  const facadeGlass = createSkyscraperFacade(maxAniso, 9123, true);
  const facadeLoft = createSkyscraperFacade(maxAniso, 4719, false);
  const facadeRibbedConcrete = createBrutalistConcreteFacade(maxAniso, 6103);
  const facadeIndustrialSteel = createIndustrialSteelFacade(maxAniso, 7451);
  const [computerScreenCanvas, computerScreenCtx] = createOffscreenCanvas(1024, 768);
  drawComputerScreenFrame(computerScreenCtx, 1024, 768, 0);
  const computerScreen = new THREE3.CanvasTexture(computerScreenCanvas);
  computerScreen.colorSpace = THREE3.SRGBColorSpace;
  computerScreen.anisotropy = maxAniso;
  computerScreen.minFilter = THREE3.LinearMipmapLinearFilter;
  computerScreen.magFilter = THREE3.LinearFilter;
  computerScreen.needsUpdate = true;
  const allTex = [
    rainBeadNormal,
    tireTreadBump,
    tireWhitewallAlbedo,
    tireBlackwallAlbedo,
    brakeDiscMap,
    asphalt.map,
    asphalt.roughness,
    asphalt.normal,
    facadeGlass.map,
    facadeGlass.emissiveMap,
    facadeGlass.roughnessMap,
    facadeLoft.map,
    facadeLoft.emissiveMap,
    facadeLoft.roughnessMap,
    facadeRibbedConcrete.map,
    facadeRibbedConcrete.emissiveMap,
    facadeRibbedConcrete.roughnessMap,
    facadeIndustrialSteel.map,
    facadeIndustrialSteel.emissiveMap,
    facadeIndustrialSteel.roughnessMap,
    computerScreen
  ];
  return {
    rainBeadNormal,
    tireTreadBump,
    tireWhitewallAlbedo,
    tireBlackwallAlbedo,
    brakeDiscMap,
    wetAsphaltMap: asphalt.map,
    wetAsphaltRoughness: asphalt.roughness,
    wetAsphaltNormal: asphalt.normal,
    facadeGlass,
    facadeLoft,
    facadeRibbedConcrete,
    facadeIndustrialSteel,
    computerScreen,
    computerScreenCanvas,
    computerScreenCtx,
    dispose: () => {
      for (const t of allTex) t.dispose();
    }
  };
}

// imports/lowrider-broll/full/lowriderCarModel.ts
import * as THREE4 from "three";
var TIRE_RADIUS = 0.355;
var FRONT_AXLE_Z = -1.52;
var REAR_AXLE_Z = 1.46;
var HALF_TRACK = 0.91;
function catmull1D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function sampleStationArray(pts, z) {
  if (z <= pts[0][0]) return pts[0][1];
  if (z >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (z >= pts[i][0] && z <= pts[i + 1][0]) {
      idx = i;
      break;
    }
  }
  const i0 = Math.max(0, idx - 1);
  const i1 = idx;
  const i2 = Math.min(pts.length - 1, idx + 1);
  const i3 = Math.min(pts.length - 1, idx + 2);
  const span = Math.max(1e-4, pts[i2][0] - pts[i1][0]);
  const t = THREE4.MathUtils.clamp((z - pts[i1][0]) / span, 0, 1);
  return catmull1D(pts[i0][1], pts[i1][1], pts[i2][1], pts[i3][1], t);
}
function wheelArchCutout(z, axleZ, archRadius) {
  const dz = z - axleZ;
  if (Math.abs(dz) >= archRadius) return 0;
  const normalized = dz / archRadius;
  return Math.sqrt(Math.max(0, 1 - normalized * normalized)) * archRadius;
}
function buildSculptedBodyShellGeo() {
  const halfWidthPts = [
    [-2.58, 0.84],
    [-2.42, 0.92],
    [-2.05, 0.99],
    [-1.52, 1.035],
    // front haunch flare
    [-0.95, 0.985],
    [0, 0.975],
    // crisp Coke-bottle waist
    [0.92, 1.015],
    [1.46, 1.045],
    // muscular rear quarter flare
    [2.12, 0.995],
    [2.44, 0.93],
    [2.56, 0.86]
  ];
  const beltYpts = [
    [-2.58, 0.62],
    [-2.42, 0.72],
    [-1.85, 0.81],
    [-1.52, 0.835],
    // front fender crest
    [-0.86, 0.81],
    [0, 0.805],
    [0.86, 0.855],
    // lowrider rear hip kick-up
    [1.46, 0.875],
    [2.18, 0.84],
    [2.48, 0.8],
    [2.56, 0.72]
  ];
  const centerTopYPts = [
    [-2.58, 0.61],
    [-2.42, 0.71],
    [-1.65, 0.835],
    // hood power-dome crown
    [-0.86, 0.855],
    // cowl
    [-0.42, 1.08],
    // windshield rake
    [0.05, 1.245],
    // roof front header
    [0.52, 1.24],
    // roof crown
    [1.06, 1.05],
    // swept fastback C-pillar
    [1.48, 0.875],
    // trunk deck
    [2.28, 0.835],
    [2.56, 0.72]
  ];
  const roofHalfWidthPts = [
    [-2.58, 0.45],
    [-0.86, 0.72],
    [-0.38, 0.68],
    [0.05, 0.64],
    [0.55, 0.635],
    [1.06, 0.685],
    [1.48, 0.75],
    [2.56, 0.62]
  ];
  const zCoords = [];
  const N_Z = 56;
  for (let i = 0; i <= N_Z; i++) {
    const u = i / N_Z;
    zCoords.push(THREE4.MathUtils.lerp(-2.58, 2.56, u));
  }
  const N_RING = 28;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz < zCoords.length; iz++) {
    const z = zCoords[iz];
    const uZ = (z + 2.58) / 5.14;
    const hw = sampleStationArray(halfWidthPts, z);
    const yBelt = sampleStationArray(beltYpts, z);
    const yTop = sampleStationArray(centerTopYPts, z);
    const rhw = sampleStationArray(roofHalfWidthPts, z);
    const cutF = wheelArchCutout(z, FRONT_AXLE_Z, 0.435);
    const cutR = wheelArchCutout(z, REAR_AXLE_Z, 0.425);
    const archHeight = Math.max(cutF, cutR);
    const archBlend = THREE4.MathUtils.clamp(archHeight / 0.42, 0, 1);
    const rockerBase = 0.145 + (z < -2.28 ? (-2.28 - z) * 0.45 : 0) + (z > 2.3 ? (z - 2.3) * 0.35 : 0);
    const sideBottomY = Math.max(rockerBase, 0.345 + archHeight * 0.92 - (1 - archBlend) * 0.2);
    const endPinch = z < -2.46 ? THREE4.MathUtils.lerp(1, 0.9, Math.pow(THREE4.MathUtils.clamp((-2.46 - z) / 0.12, 0, 1), 1.6)) : z > 2.44 ? THREE4.MathUtils.lerp(1, 0.92, Math.pow(THREE4.MathUtils.clamp((z - 2.44) / 0.12, 0, 1), 1.6)) : 1;
    const halfProfile = [
      [0, rockerBase],
      [hw * 0.62 * endPinch, rockerBase + 0.01],
      [hw * 0.88 * endPinch, sideBottomY],
      [hw * 0.96 * endPinch, THREE4.MathUtils.lerp(sideBottomY, yBelt, 0.34)],
      [hw * 1 * endPinch, THREE4.MathUtils.lerp(sideBottomY, yBelt, 0.72)],
      // flared fender cheek
      [hw * 0.975 * endPinch, yBelt],
      // crisp shoulder crease
      [THREE4.MathUtils.lerp(hw * 0.92, rhw, 0.35) * endPinch, THREE4.MathUtils.lerp(yBelt, yTop, 0.32)],
      [rhw * endPinch, THREE4.MathUtils.lerp(yBelt, yTop, 0.84)],
      [rhw * 0.64 * endPinch, THREE4.MathUtils.lerp(yBelt, yTop, 0.96)],
      [0, yTop]
    ];
    const loop = [];
    for (let k = 0; k < halfProfile.length; k++) loop.push(halfProfile[k]);
    for (let k = halfProfile.length - 2; k >= 1; k--) {
      loop.push([-halfProfile[k][0], halfProfile[k][1]]);
    }
    for (let ir = 0; ir <= loop.length; ir++) {
      const pt = loop[ir % loop.length];
      positions.push(pt[0], pt[1], z);
      uvs.push(uZ * 3, ir / loop.length);
    }
  }
  const ringStride = 19;
  void N_RING;
  for (let iz = 0; iz < zCoords.length - 1; iz++) {
    for (let ir = 0; ir < ringStride - 1; ir++) {
      const a = iz * ringStride + ir;
      const b = a + 1;
      const c = (iz + 1) * ringStride + ir;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }
  const addEndCap = (ringStartVert, zCapOffset, outwardPlusZ) => {
    const capRingStart = positions.length / 3;
    let minY = Infinity;
    let maxY = -Infinity;
    let zRing = 0;
    for (let ir = 0; ir < ringStride; ir++) {
      const src = (ringStartVert + ir) * 3;
      const vx = positions[src];
      const vy = positions[src + 1];
      const vz = positions[src + 2];
      zRing = vz;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
      positions.push(vx, vy, vz);
      uvs.push(0.5 + vx * 0.45, 0.5 + (vy - 0.45) * 0.6);
    }
    const centerIdx = positions.length / 3;
    const cy = 0.5 * (minY + maxY);
    positions.push(0, cy, zRing + zCapOffset);
    uvs.push(0.5, 0.5);
    for (let ir = 0; ir < ringStride - 1; ir++) {
      const vA = capRingStart + ir;
      const vB = capRingStart + ir + 1;
      if (outwardPlusZ) {
        indices.push(centerIdx, vA, vB);
      } else {
        indices.push(centerIdx, vB, vA);
      }
    }
  };
  addEndCap(0, -0.018, false);
  addEndCap((zCoords.length - 1) * ringStride, 0.018, true);
  const geo = new THREE4.BufferGeometry();
  geo.setAttribute("position", new THREE4.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE4.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function buildSculptedGlassCanopyGeo() {
  const stations = [
    { z: -0.82, yBot: 0.855, yTop: 0.865, hwBot: 0.72, hwTop: 0.66 },
    { z: -0.45, yBot: 0.85, yTop: 1.075, hwBot: 0.74, hwTop: 0.61 },
    { z: -0.02, yBot: 0.84, yTop: 1.225, hwBot: 0.74, hwTop: 0.585 },
    { z: 0.54, yBot: 0.855, yTop: 1.22, hwBot: 0.745, hwTop: 0.585 },
    { z: 1.04, yBot: 0.875, yTop: 1.04, hwBot: 0.75, hwTop: 0.625 },
    { z: 1.42, yBot: 0.875, yTop: 0.89, hwBot: 0.72, hwTop: 0.64 }
  ];
  const positions = [];
  const uvs = [];
  const indices = [];
  const ringPts = 9;
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const u = i / (stations.length - 1);
    const prof = [
      [-s.hwBot, s.yBot],
      [-THREE4.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE4.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
      [-s.hwTop, s.yTop - 0.015],
      [-s.hwTop * 0.5, s.yTop],
      [0, s.yTop + 8e-3],
      [s.hwTop * 0.5, s.yTop],
      [s.hwTop, s.yTop - 0.015],
      [THREE4.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE4.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
      [s.hwBot, s.yBot]
    ];
    for (let k = 0; k < ringPts; k++) {
      positions.push(prof[k][0], prof[k][1], s.z);
      uvs.push(u, k / (ringPts - 1));
    }
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let k = 0; k < ringPts - 1; k++) {
      const a = i * ringPts + k;
      const b = a + 1;
      const c = (i + 1) * ringPts + k;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }
  const geo = new THREE4.BufferGeometry();
  geo.setAttribute("position", new THREE4.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE4.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function buildWrapBumperGeo(isRear) {
  const zTip = isRear ? 2.615 : -2.635;
  const zCorner = isRear ? 2.48 : -2.51;
  const zWrap = isRear ? 2.24 : -2.26;
  const curve = new THREE4.CatmullRomCurve3([
    new THREE4.Vector3(-0.96, 0.34, zWrap),
    new THREE4.Vector3(-0.92, 0.34, zCorner),
    new THREE4.Vector3(-0.48, 0.33, zTip),
    new THREE4.Vector3(0, 0.33, isRear ? 2.63 : -2.65),
    new THREE4.Vector3(0.48, 0.33, zTip),
    new THREE4.Vector3(0.92, 0.34, zCorner),
    new THREE4.Vector3(0.96, 0.34, zWrap)
  ]);
  const geo = new THREE4.TubeGeometry(curve, 36, 0.058, 14, false);
  geo.scale(1, 1.38, 1);
  return geo;
}
function buildTireGeo() {
  const rOut = TIRE_RADIUS;
  const rRim = 0.224;
  const hw = 0.13;
  const pts = [
    new THREE4.Vector2(rRim, -hw * 0.86),
    new THREE4.Vector2(rRim + 0.042, -hw * 0.96),
    new THREE4.Vector2(rOut - 0.045, -hw * 1.03),
    new THREE4.Vector2(rOut - 0.012, -hw * 0.84),
    new THREE4.Vector2(rOut, -hw * 0.56),
    new THREE4.Vector2(rOut - 2e-3, -hw * 0.2),
    new THREE4.Vector2(rOut, 0),
    new THREE4.Vector2(rOut - 2e-3, hw * 0.2),
    new THREE4.Vector2(rOut, hw * 0.56),
    new THREE4.Vector2(rOut - 0.012, hw * 0.84),
    new THREE4.Vector2(rOut - 0.045, hw * 1.03),
    new THREE4.Vector2(rRim + 0.042, hw * 0.96),
    new THREE4.Vector2(rRim, hw * 0.86)
  ];
  const geo = new THREE4.LatheGeometry(pts, 48);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildDeepDishRimGeo() {
  const rRim = 0.228;
  const hw = 0.118;
  const pts = [
    new THREE4.Vector2(0.052, -0.028),
    new THREE4.Vector2(0.115, -0.048),
    new THREE4.Vector2(0.168, -0.012),
    new THREE4.Vector2(0.194, 0.048),
    new THREE4.Vector2(rRim - 0.018, hw * 0.82),
    new THREE4.Vector2(rRim - 6e-3, hw * 0.96),
    new THREE4.Vector2(rRim + 8e-3, hw * 0.98),
    new THREE4.Vector2(rRim + 8e-3, hw * 0.72),
    new THREE4.Vector2(rRim - 0.016, -hw * 0.84),
    new THREE4.Vector2(0.056, -hw * 0.84)
  ];
  const geo = new THREE4.LatheGeometry(pts, 44);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildSeatShellGeo() {
  const shape = new THREE4.Shape();
  shape.moveTo(-0.22, 0);
  shape.quadraticCurveTo(-0.24, 0.12, -0.18, 0.18);
  shape.lineTo(-0.15, 0.62);
  shape.quadraticCurveTo(-0.12, 0.74, 0, 0.74);
  shape.quadraticCurveTo(0.12, 0.74, 0.15, 0.62);
  shape.lineTo(0.18, 0.18);
  shape.quadraticCurveTo(0.24, 0.12, 0.22, 0);
  shape.closePath();
  return new THREE4.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 16
  });
}
function getVariantPaintConfig(variant) {
  switch (variant) {
    case "satin-crimson":
      return {
        color: 3867658,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        roughness: 0.28,
        metalness: 0.58,
        rimAccent: 11537176
      };
    case "gunmetal":
      return {
        color: 1711654,
        clearcoat: 1,
        clearcoatRoughness: 0.045,
        roughness: 0.18,
        metalness: 0.82,
        rimAccent: 9374998
      };
    case "midnight-chrome":
      return {
        color: 1053464,
        clearcoat: 1,
        clearcoatRoughness: 0.035,
        roughness: 0.14,
        metalness: 0.9,
        rimAccent: 10161431
      };
    case "obsidian":
    default:
      return {
        color: 395018,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        roughness: 0.14,
        metalness: 0.74,
        rimAccent: 10750742
      };
  }
}
function createHeroCar(opts) {
  const variant = opts.variant ?? "obsidian";
  const wheelStyle = opts.wheelStyle ?? (variant === "obsidian" ? "wire-whitewall" : variant === "satin-crimson" ? "wire-whitewall" : "deep-dish");
  const tex = opts.textures;
  const paintCfg = getVariantPaintConfig(variant);
  const geosToDispose = [];
  const matsToDispose = [];
  const trackG = (g) => {
    geosToDispose.push(g);
    return g;
  };
  const trackM = (m) => {
    matsToDispose.push(m);
    return m;
  };
  const bodyPaintMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: paintCfg.color,
      metalness: paintCfg.metalness,
      roughness: paintCfg.roughness,
      clearcoat: paintCfg.clearcoat,
      clearcoatRoughness: Math.max(0.02, paintCfg.clearcoatRoughness * 0.85),
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE4.Vector2(0.36, 0.36),
      envMapIntensity: 2.15,
      // Body panels are SOLID closed manifold — FrontSide only, always depth-writing.
      transparent: false,
      opacity: 1,
      depthWrite: true,
      side: THREE4.FrontSide
    })
  );
  const chromeMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: 15397110,
      metalness: 1,
      roughness: 0.045,
      clearcoat: 1,
      clearcoatRoughness: 0.025,
      envMapIntensity: 2.55
    })
  );
  const goldTrimMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: 15251770,
      metalness: 1,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 2.15
    })
  );
  const darkTrimMat = trackM(
    new THREE4.MeshStandardMaterial({
      color: 526604,
      metalness: 0.42,
      roughness: 0.52,
      envMapIntensity: 0.95
    })
  );
  const glassMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: 329482,
      metalness: 0.18,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE4.Vector2(0.42, 0.42),
      ior: 1.52,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      envMapIntensity: 2.4
    })
  );
  const tireMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: 1447964,
      bumpMap: tex.tireTreadBump,
      bumpScale: 0.028,
      roughness: 0.68,
      metalness: 0.06,
      clearcoat: 0.36,
      clearcoatRoughness: 0.24
    })
  );
  const sidewallMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      map: wheelStyle === "wire-whitewall" ? tex.tireWhitewallAlbedo : tex.tireBlackwallAlbedo,
      roughness: 0.58,
      metalness: 0.06,
      clearcoat: 0.32,
      clearcoatRoughness: 0.22
    })
  );
  const rotorMat = trackM(
    new THREE4.MeshStandardMaterial({
      map: tex.brakeDiscMap,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.4
    })
  );
  const caliperMat = trackM(
    new THREE4.MeshPhysicalMaterial({
      color: paintCfg.rimAccent,
      roughness: 0.28,
      metalness: 0.4,
      clearcoat: 0.9
    })
  );
  const headlightMat = trackM(
    new THREE4.MeshStandardMaterial({
      color: 16775404,
      emissive: new THREE4.Color(16773588),
      emissiveIntensity: 3.4,
      roughness: 0.1
    })
  );
  const taillightMat = trackM(
    new THREE4.MeshStandardMaterial({
      color: 6423820,
      emissive: new THREE4.Color(13634844),
      emissiveIntensity: 2.4,
      roughness: 0.16
    })
  );
  const underglowMat = trackM(
    new THREE4.MeshBasicMaterial({
      color: 9373716,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    })
  );
  const root = new THREE4.Group();
  root.name = `HeroLowrider_${variant}`;
  const bodyTilt = new THREE4.Group();
  bodyTilt.name = "LowriderBodyTilt";
  root.add(bodyTilt);
  const bodyGeo = trackG(buildSculptedBodyShellGeo());
  const bodyMesh = new THREE4.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.name = "SculptedLowriderShell";
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);
  const chassisPanGeo = trackG(new THREE4.CylinderGeometry(0.84, 0.88, 4.92, 18));
  chassisPanGeo.rotateX(Math.PI * 0.5);
  chassisPanGeo.scale(1, 0.09, 1);
  const chassisPan = new THREE4.Mesh(chassisPanGeo, darkTrimMat);
  chassisPan.position.set(0, 0.22, -0.01);
  bodyTilt.add(chassisPan);
  const rearAxleGeo = trackG(new THREE4.CylinderGeometry(0.042, 0.042, 1.56, 12));
  rearAxleGeo.rotateZ(Math.PI * 0.5);
  const rearAxle = new THREE4.Mesh(rearAxleGeo, darkTrimMat);
  rearAxle.position.set(0, 0.28, REAR_AXLE_Z);
  const diffPumpkin = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(0.115, 14, 10)), darkTrimMat);
  diffPumpkin.position.set(0, 0.27, REAR_AXLE_Z + 0.02);
  bodyTilt.add(rearAxle, diffPumpkin);
  const mufflerGeo = trackG(new THREE4.CapsuleGeometry(0.068, 0.42, 6, 12));
  mufflerGeo.rotateX(Math.PI * 0.5);
  for (const side of [-1, 1]) {
    const muf = new THREE4.Mesh(mufflerGeo, darkTrimMat);
    muf.position.set(side * 0.56, 0.21, 2.08);
    bodyTilt.add(muf);
  }
  const glassGeo = trackG(buildSculptedGlassCanopyGeo());
  const glassMesh = new THREE4.Mesh(glassGeo, glassMat);
  glassMesh.name = "LowriderGreenhouseGlass";
  bodyTilt.add(glassMesh);
  for (const side of [-1, 1]) {
    const pillarCurve = new THREE4.CatmullRomCurve3([
      new THREE4.Vector3(side * 0.72, 0.85, -0.84),
      new THREE4.Vector3(side * 0.61, 1.12, -0.34),
      new THREE4.Vector3(side * 0.59, 1.245, 0.08),
      new THREE4.Vector3(side * 0.59, 1.235, 0.56),
      new THREE4.Vector3(side * 0.66, 1.02, 1.12),
      new THREE4.Vector3(side * 0.74, 0.87, 1.44)
    ]);
    const pillarMesh = new THREE4.Mesh(trackG(new THREE4.TubeGeometry(pillarCurve, 28, 0.032, 10, false)), bodyPaintMat);
    bodyTilt.add(pillarMesh);
    const trimMesh = new THREE4.Mesh(trackG(new THREE4.TubeGeometry(pillarCurve, 28, 0.015, 8, false)), chromeMat);
    trimMesh.position.x = side * 0.018;
    bodyTilt.add(trimMesh);
    const spearCurve = new THREE4.CatmullRomCurve3([
      new THREE4.Vector3(side * 0.94, 0.76, -2.38),
      new THREE4.Vector3(side * 1.015, 0.795, -1.48),
      new THREE4.Vector3(side * 0.975, 0.79, 0),
      new THREE4.Vector3(side * 1.025, 0.83, 1.46),
      new THREE4.Vector3(side * 0.95, 0.8, 2.38)
    ]);
    const spearMesh = new THREE4.Mesh(trackG(new THREE4.TubeGeometry(spearCurve, 32, 0.017, 10, false)), chromeMat);
    const pinMesh = new THREE4.Mesh(trackG(new THREE4.TubeGeometry(spearCurve, 32, 6e-3, 8, false)), variant === "obsidian" ? goldTrimMat : chromeMat);
    pinMesh.position.y = -0.024;
    bodyTilt.add(spearMesh, pinMesh);
    const rockerCurve = new THREE4.CatmullRomCurve3([
      new THREE4.Vector3(side * 0.985, 0.255, -0.96),
      new THREE4.Vector3(side * 0.995, 0.252, 0),
      new THREE4.Vector3(side * 0.995, 0.255, 0.96)
    ]);
    bodyTilt.add(new THREE4.Mesh(trackG(new THREE4.TubeGeometry(rockerCurve, 18, 0.016, 10, false)), chromeMat));
    for (const archZ of [FRONT_AXLE_Z, REAR_AXLE_Z]) {
      const archPts = [];
      for (let a = 0; a <= 12; a++) {
        const ang = Math.PI * (0.08 + a / 12 * 0.84);
        const rArch = 0.425;
        const ay = 0.34 + Math.sin(ang) * rArch;
        const az = archZ - Math.cos(ang) * rArch;
        const ax = side * (1.005 + Math.sin(ang) * 0.018);
        archPts.push(new THREE4.Vector3(ax, ay, az));
      }
      const archCurve = new THREE4.CatmullRomCurve3(archPts);
      bodyTilt.add(new THREE4.Mesh(trackG(new THREE4.TubeGeometry(archCurve, 18, 0.012, 8, false)), chromeMat));
    }
    const doorSeamCurve = new THREE4.CatmullRomCurve3([
      new THREE4.Vector3(side * 0.97, 0.25, -0.52),
      new THREE4.Vector3(side * 0.99, 0.54, -0.56),
      new THREE4.Vector3(side * 0.98, 0.81, -0.54)
    ]);
    bodyTilt.add(new THREE4.Mesh(trackG(new THREE4.TubeGeometry(doorSeamCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const doorRearCurve = new THREE4.CatmullRomCurve3([
      new THREE4.Vector3(side * 0.98, 0.25, 0.56),
      new THREE4.Vector3(side * 1, 0.55, 0.58),
      new THREE4.Vector3(side * 0.99, 0.82, 0.56)
    ]);
    bodyTilt.add(new THREE4.Mesh(trackG(new THREE4.TubeGeometry(doorRearCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const handleGeo = trackG(new THREE4.CapsuleGeometry(0.014, 0.13, 6, 10));
    handleGeo.rotateX(Math.PI * 0.5);
    const handle = new THREE4.Mesh(handleGeo, chromeMat);
    handle.position.set(side * 0.985, 0.77, 0.36);
    const keyLock = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.011, 0.011, 0.012, 10)), chromeMat);
    keyLock.rotation.z = Math.PI * 0.5;
    keyLock.position.set(side * 0.988, 0.72, 0.44);
    bodyTilt.add(handle, keyLock);
    const mirrorGroup = new THREE4.Group();
    mirrorGroup.position.set(side * 0.85, 0.875, -0.62);
    const stalk = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.014, 0.018, 0.12, 10)), bodyPaintMat);
    stalk.rotation.z = side * -1.15;
    stalk.position.set(side * 0.05, 0.02, 0);
    const capGeo = trackG(new THREE4.SphereGeometry(0.056, 16, 12));
    capGeo.scale(1.25, 0.72, 0.85);
    const cap = new THREE4.Mesh(capGeo, chromeMat);
    cap.position.set(side * 0.11, 0.05, 0.01);
    mirrorGroup.add(stalk, cap);
    bodyTilt.add(mirrorGroup);
  }
  const hoodSpearCurve = new THREE4.CatmullRomCurve3([
    new THREE4.Vector3(0, 0.775, -2.52),
    new THREE4.Vector3(0, 0.842, -1.92),
    new THREE4.Vector3(0, 0.872, -1.25),
    new THREE4.Vector3(0, 0.88, -0.96)
  ]);
  bodyTilt.add(new THREE4.Mesh(trackG(new THREE4.TubeGeometry(hoodSpearCurve, 18, 0.011, 8, false)), chromeMat));
  const hoodCrest = new THREE4.Mesh(trackG(new THREE4.OctahedronGeometry(0.028, 1)), goldTrimMat);
  hoodCrest.scale.set(0.9, 0.55, 1.8);
  hoodCrest.position.set(0, 0.79, -2.47);
  bodyTilt.add(hoodCrest);
  for (const vx of [-0.26, 0.26]) {
    const louver = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.016, 0.22, 6, 10)), darkTrimMat);
    louver.rotation.z = Math.PI * 0.5;
    louver.scale.set(1, 1, 0.45);
    louver.position.set(vx, 0.882, -0.96);
    bodyTilt.add(louver);
  }
  const interior = new THREE4.Group();
  bodyTilt.add(interior);
  const seatGeo = trackG(buildSeatShellGeo());
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE4.Mesh(seatGeo, darkTrimMat);
    seat.rotation.y = Math.PI;
    seat.position.set(sx, 0.28, 0.32);
    interior.add(seat);
  }
  const col = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.026, 0.032, 0.36, 12)), chromeMat);
  col.rotation.x = Math.PI * 0.34;
  col.position.set(-0.34, 0.7, -0.44);
  const wheelRim = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.15, 0.018, 10, 28)), chromeMat);
  wheelRim.rotation.x = Math.PI * 0.34;
  wheelRim.position.set(-0.34, 0.77, -0.28);
  interior.add(col, wheelRim);
  const dashGeo = trackG(new THREE4.CapsuleGeometry(0.04, 0.32, 6, 12));
  dashGeo.rotateZ(Math.PI * 0.5);
  const dashGlow = new THREE4.Mesh(
    dashGeo,
    trackM(new THREE4.MeshBasicMaterial({ color: 11538462 }))
  );
  dashGlow.position.set(-0.34, 0.76, -0.58);
  interior.add(dashGlow);
  const frontBumper = new THREE4.Mesh(trackG(buildWrapBumperGeo(false)), chromeMat);
  frontBumper.name = "FrontChromeBumper";
  const rearBumper = new THREE4.Mesh(trackG(buildWrapBumperGeo(true)), chromeMat);
  rearBumper.name = "RearChromeBumper";
  bodyTilt.add(frontBumper, rearBumper);
  for (const gx of [-0.46, 0.46]) {
    const fg = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    fg.position.set(gx, 0.35, -2.63);
    const rg = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    rg.position.set(gx, 0.35, 2.61);
    bodyTilt.add(fg, rg);
  }
  const grilleBack = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.47, 0.47, 0.08, 20)), darkTrimMat);
  grilleBack.rotation.x = Math.PI * 0.5;
  grilleBack.scale.set(1, 1, 0.22);
  grilleBack.position.set(0, 0.49, -2.596);
  bodyTilt.add(grilleBack);
  const grilleRing = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.455, 0.012, 8, 28)), chromeMat);
  grilleRing.scale.set(1, 0.36, 1);
  grilleRing.position.set(0, 0.49, -2.608);
  bodyTilt.add(grilleRing);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.01, 0.01, 0.86, 10)), chromeMat);
    slat.rotation.z = Math.PI * 0.5;
    slat.position.set(0, 0.425 + s * 0.032, -2.612);
    bodyTilt.add(slat);
  }
  for (const gx of [-0.3, -0.15, 0, 0.15, 0.3]) {
    const vBar = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(8e-3, 8e-3, 0.145, 8)), chromeMat);
    vBar.position.set(gx, 0.49, -2.605);
    bodyTilt.add(vBar);
  }
  const grilleCrest = new THREE4.Mesh(trackG(new THREE4.OctahedronGeometry(0.034, 1)), goldTrimMat);
  grilleCrest.scale.set(1.1, 0.85, 0.45);
  grilleCrest.position.set(0, 0.495, -2.624);
  bodyTilt.add(grilleCrest);
  const headlightSpots = [];
  for (const side of [-1, 1]) {
    const headSpecs = [
      { dx: 0.59, zBez: -2.612, zLens: -2.62 },
      { dx: 0.725, zBez: -2.594, zLens: -2.602 }
    ];
    for (const hs of headSpecs) {
      const bezel = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.054, 0.013, 12, 26)), chromeMat);
      bezel.position.set(side * hs.dx, 0.555, hs.zBez);
      const innerCup = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.044, 0.032, 0.025, 16, 1, true)), chromeMat);
      innerCup.rotation.x = Math.PI * 0.5;
      innerCup.position.set(side * hs.dx, 0.555, hs.zBez);
      const lens = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(0.042, 16, 12)), headlightMat);
      lens.scale.set(1, 1, 0.42);
      lens.position.set(side * hs.dx, 0.555, hs.zLens);
      const visor = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.056, 8e-3, 8, 14, Math.PI)), chromeMat);
      visor.position.set(side * hs.dx, 0.562, hs.zLens - 6e-3);
      bodyTilt.add(bezel, innerCup, lens, visor);
    }
    const fogBezel = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.036, 8e-3, 8, 18)), chromeMat);
    fogBezel.scale.set(1.4, 0.72, 1);
    fogBezel.position.set(side * 0.68, 0.34, -2.585);
    const fogLens = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(0.028, 12, 10)), headlightMat);
    fogLens.scale.set(1.35, 0.65, 0.45);
    fogLens.position.set(side * 0.68, 0.34, -2.592);
    bodyTilt.add(fogBezel, fogLens);
    if (opts.enableSpotLights) {
      const spot = new THREE4.SpotLight(16773852, 11.5, 62, 0.36, 0.72, 1.2);
      spot.position.set(side * 0.66, 0.56, -2.74);
      spot.target.position.set(side * 0.95, 0.1, -29);
      bodyTilt.add(spot, spot.target);
      headlightSpots.push(spot);
    }
  }
  const rearValence = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.068, 1.48, 6, 14)), darkTrimMat);
  rearValence.rotation.z = Math.PI * 0.5;
  rearValence.scale.set(1, 1, 0.32);
  rearValence.position.set(0, 0.56, 2.565);
  bodyTilt.add(rearValence);
  const plateFrame = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.052, 0.24, 6, 12)), chromeMat);
  plateFrame.rotation.z = Math.PI * 0.5;
  plateFrame.scale.set(1, 1, 0.28);
  plateFrame.position.set(0, 0.43, 2.578);
  const plateInner = new THREE4.Mesh(trackG(new THREE4.CapsuleGeometry(0.042, 0.22, 6, 12)), darkTrimMat);
  plateInner.rotation.z = Math.PI * 0.5;
  plateInner.scale.set(1, 1, 0.28);
  plateInner.position.set(0, 0.43, 2.583);
  bodyTilt.add(plateFrame, plateInner);
  const brakeLights = [taillightMat];
  for (const side of [-1, 1]) {
    for (const dx of [0.54, 0.65, 0.76]) {
      const tBezel = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.046, 0.011, 10, 22)), chromeMat);
      tBezel.position.set(side * dx, 0.56, 2.576);
      const tLens = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(0.04, 14, 12)), taillightMat);
      tLens.scale.set(1.1, 0.82, 0.45);
      tLens.position.set(side * dx, 0.56, 2.582);
      bodyTilt.add(tBezel, tLens);
    }
    for (const exOff of [-0.055, 0.055]) {
      const pipe = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.026, 0.028, 0.28, 14)), chromeMat);
      pipe.rotation.x = Math.PI * 0.5;
      pipe.position.set(side * 0.56 + exOff, 0.2, 2.5);
      const bore = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.02, 0.02, 0.05, 12)), darkTrimMat);
      bore.rotation.x = Math.PI * 0.5;
      bore.position.set(side * 0.56 + exOff, 0.2, 2.63);
      bodyTilt.add(pipe, bore);
    }
  }
  const tailBar = new THREE4.Mesh(
    trackG(new THREE4.CapsuleGeometry(0.015, 0.74, 6, 14)),
    taillightMat
  );
  tailBar.rotation.z = Math.PI * 0.5;
  tailBar.position.set(0, 0.56, 2.586);
  const trunkCrest = new THREE4.Mesh(trackG(new THREE4.OctahedronGeometry(0.036, 1)), goldTrimMat);
  trunkCrest.scale.set(1.25, 0.85, 0.38);
  trunkCrest.position.set(0, 0.68, 2.555);
  bodyTilt.add(tailBar, trunkCrest);
  for (const bx of [-0.26, 0.26]) {
    const revBezel = new THREE4.Mesh(trackG(new THREE4.TorusGeometry(0.026, 6e-3, 8, 16)), chromeMat);
    revBezel.position.set(bx, 0.43, 2.58);
    const revLens = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(0.02, 10, 10)), headlightMat);
    revLens.scale.set(1.1, 0.75, 0.4);
    revLens.position.set(bx, 0.43, 2.584);
    bodyTilt.add(revBezel, revLens);
  }
  const antennaPivot = new THREE4.Group();
  antennaPivot.position.set(-0.84, 0.85, 2.04);
  const antBase = new THREE4.Mesh(trackG(new THREE4.CylinderGeometry(0.014, 0.018, 0.03, 10)), chromeMat);
  const antWhipGeo = trackG(new THREE4.CylinderGeometry(22e-4, 45e-4, 0.68, 6));
  antWhipGeo.translate(0, 0.34, 0);
  const antWhip = new THREE4.Mesh(antWhipGeo, chromeMat);
  const antTip = new THREE4.Mesh(trackG(new THREE4.SphereGeometry(65e-4, 8, 8)), chromeMat);
  antTip.position.y = 0.68;
  antennaPivot.add(antBase, antWhip, antTip);
  bodyTilt.add(antennaPivot);
  const underGlowPlane = new THREE4.Mesh(trackG(new THREE4.PlaneGeometry(1.75, 4.15)), underglowMat);
  underGlowPlane.rotation.x = -Math.PI * 0.5;
  underGlowPlane.position.set(0, 0.02, 0);
  root.add(underGlowPlane);
  let underglowLight = null;
  if (opts.enableUnderglowLight) {
    underglowLight = new THREE4.PointLight(9176850, 0.55, 4.6, 2);
    underglowLight.position.set(0, 0.14, 0);
    root.add(underglowLight);
  }
  const tireGeo = trackG(buildTireGeo());
  const rimGeo = trackG(buildDeepDishRimGeo());
  const sidewallGeo = trackG(new THREE4.RingGeometry(0.224, TIRE_RADIUS - 0.014, 48, 2));
  const tireBeadRingGeo = trackG(new THREE4.TorusGeometry(0.227, 55e-4, 8, 44));
  tireBeadRingGeo.rotateY(Math.PI * 0.5);
  const rimLipStepGeo = trackG(new THREE4.TorusGeometry(0.221, 7e-3, 10, 44));
  rimLipStepGeo.rotateY(Math.PI * 0.5);
  const goldAccentRingGeo = trackG(new THREE4.TorusGeometry(0.184, 45e-4, 8, 36));
  goldAccentRingGeo.rotateY(Math.PI * 0.5);
  const innerDrumGeo = trackG(new THREE4.CylinderGeometry(0.214, 0.214, 0.145, 32, 1, true));
  innerDrumGeo.rotateZ(Math.PI * 0.5);
  const rotorGeo = trackG(new THREE4.CylinderGeometry(0.184, 0.184, 0.024, 32));
  rotorGeo.rotateZ(Math.PI * 0.5);
  const rotorHatGeo = trackG(new THREE4.CylinderGeometry(0.088, 0.098, 0.038, 22));
  rotorHatGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = trackG(new THREE4.CylinderGeometry(36e-4, 36e-4, 0.172, 6));
  const rivetGeo = trackG(new THREE4.SphereGeometry(55e-4, 8, 6));
  const knockOffGeo = trackG(new THREE4.CapsuleGeometry(0.013, 0.125, 6, 10));
  const hubCapGeo = trackG(new THREE4.CylinderGeometry(0.056, 0.072, 0.068, 22));
  hubCapGeo.rotateZ(Math.PI * 0.5);
  const hexNutGeo = trackG(new THREE4.CylinderGeometry(0.044, 0.048, 0.022, 6));
  hexNutGeo.rotateZ(Math.PI * 0.5);
  const caliperShape = new THREE4.Shape();
  caliperShape.moveTo(0, -0.068);
  caliperShape.quadraticCurveTo(0.078, -0.066, 0.082, 0);
  caliperShape.quadraticCurveTo(0.078, 0.066, 0, 0.068);
  caliperShape.closePath();
  const caliperGeo = trackG(
    new THREE4.ExtrudeGeometry(caliperShape, { depth: 0.052, bevelEnabled: true, bevelThickness: 9e-3, bevelSize: 7e-3, bevelSegments: 2 })
  );
  const buildWheelRig = (side, axleZ) => {
    const steerGroup = new THREE4.Group();
    steerGroup.position.set(side * HALF_TRACK, TIRE_RADIUS, axleZ);
    root.add(steerGroup);
    const caliper = new THREE4.Mesh(caliperGeo, caliperMat);
    caliper.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    caliper.position.set(-side * 0.036, 0.018, -0.145);
    steerGroup.add(caliper);
    const spinGroup = new THREE4.Group();
    spinGroup.name = `WheelSpin_${side < 0 ? "L" : "R"}_${axleZ < 0 ? "F" : "R"}`;
    steerGroup.add(spinGroup);
    const tireMesh = new THREE4.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    spinGroup.add(tireMesh);
    const outerSide = new THREE4.Mesh(sidewallGeo, sidewallMat);
    outerSide.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    outerSide.position.x = side * 0.118;
    const innerSide = new THREE4.Mesh(sidewallGeo, sidewallMat);
    innerSide.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    innerSide.position.x = -side * 0.118;
    const beadRing = new THREE4.Mesh(tireBeadRingGeo, chromeMat);
    beadRing.position.x = side * 0.118;
    spinGroup.add(outerSide, innerSide, beadRing);
    const rimMesh = new THREE4.Mesh(rimGeo, chromeMat);
    if (side < 0) rimMesh.rotation.y = Math.PI;
    const innerDrum = new THREE4.Mesh(innerDrumGeo, darkTrimMat);
    innerDrum.position.x = -side * 0.018;
    const lipStep = new THREE4.Mesh(rimLipStepGeo, chromeMat);
    lipStep.position.x = side * 0.095;
    const goldRing = new THREE4.Mesh(goldAccentRingGeo, goldTrimMat);
    goldRing.position.x = side * 0.042;
    spinGroup.add(rimMesh, innerDrum, lipStep, goldRing);
    const rotorMesh = new THREE4.Mesh(rotorGeo, rotorMat);
    rotorMesh.position.x = -side * 0.032;
    const rotorHat = new THREE4.Mesh(rotorHatGeo, goldTrimMat);
    rotorHat.position.x = -side * 0.022;
    spinGroup.add(rotorMesh, rotorHat);
    const hub = new THREE4.Mesh(hubCapGeo, chromeMat);
    hub.position.x = side * 0.068;
    const hexNut = new THREE4.Mesh(hexNutGeo, goldTrimMat);
    hexNut.position.x = side * 0.102;
    const spinner = new THREE4.Mesh(knockOffGeo, chromeMat);
    spinner.position.x = side * 0.114;
    const spinnerBar2 = new THREE4.Mesh(knockOffGeo, goldTrimMat);
    spinnerBar2.rotation.x = Math.PI * 0.33;
    spinnerBar2.position.x = side * 0.112;
    spinGroup.add(hub, hexNut, spinner, spinnerBar2);
    for (let rIdx = 0; rIdx < 20; rIdx++) {
      const ra = rIdx / 20 * Math.PI * 2;
      const rivet = new THREE4.Mesh(rivetGeo, rIdx % 2 === 0 ? chromeMat : goldTrimMat);
      rivet.position.set(side * 0.064, Math.cos(ra) * 0.194, Math.sin(ra) * 0.194);
      spinGroup.add(rivet);
    }
    if (wheelStyle === "wire-whitewall") {
      const numPairs = 36;
      for (let i = 0; i < numPairs; i++) {
        const ang = i / numPairs * Math.PI * 2;
        const rMid = 0.132;
        const spokeOut = new THREE4.Mesh(spokeGeo, chromeMat);
        spokeOut.position.set(side * 0.044, Math.cos(ang + 0.14) * rMid, Math.sin(ang + 0.14) * rMid);
        spokeOut.rotation.x = ang + 0.3;
        spokeOut.rotation.z = side * -0.24;
        const spokeIn = new THREE4.Mesh(spokeGeo, chromeMat);
        spokeIn.position.set(side * 0.02, Math.cos(ang - 0.14) * rMid, Math.sin(ang - 0.14) * rMid);
        spokeIn.rotation.x = ang - 0.3;
        spokeIn.rotation.z = side * 0.28;
        spinGroup.add(spokeOut, spokeIn);
      }
    } else {
      const numSpokes = 10;
      const splitBladeGeo = trackG(new THREE4.CapsuleGeometry(0.011, 0.148, 6, 8));
      const pocketRibGeo = trackG(new THREE4.CapsuleGeometry(0.014, 0.136, 4, 6));
      for (let i = 0; i < numSpokes; i++) {
        const ang = i / numSpokes * Math.PI * 2;
        const blade = new THREE4.Mesh(splitBladeGeo, chromeMat);
        blade.position.set(side * 0.052, Math.cos(ang) * 0.128, Math.sin(ang) * 0.128);
        blade.rotation.x = ang + (i % 2 === 0 ? 0.13 : -0.13);
        const pocket = new THREE4.Mesh(pocketRibGeo, darkTrimMat);
        pocket.position.set(side * 0.036, Math.cos(ang) * 0.126, Math.sin(ang) * 0.126);
        pocket.rotation.x = ang + (i % 2 === 0 ? 0.13 : -0.13);
        spinGroup.add(blade, pocket);
      }
    }
    return { steerGroup, spinGroup };
  };
  const wFL = buildWheelRig(-1, FRONT_AXLE_Z);
  const wFR = buildWheelRig(1, FRONT_AXLE_Z);
  const wRL = buildWheelRig(-1, REAR_AXLE_Z);
  const wRR = buildWheelRig(1, REAR_AXLE_Z);
  const updateVisuals = (state) => {
    root.rotation.y = state.yawRad ?? 0;
    const pitchDrop = Math.abs(Math.sin(state.pitchRad)) * 2.52;
    const rollDrop = Math.abs(Math.sin(state.rollRad)) * 1.01;
    const minSafeHeave = pitchDrop + rollDrop - 0.122;
    bodyTilt.position.y = Math.max(state.heave, minSafeHeave);
    bodyTilt.rotation.x = state.pitchRad;
    bodyTilt.rotation.z = state.rollRad;
    const speedBend = THREE4.MathUtils.clamp(state.speedMps / 54 * 0.52, 0.06, 0.68);
    antennaPivot.rotation.x = speedBend + state.pitchRad * 1.4;
    antennaPivot.rotation.z = -(state.windCross ?? 0) * 0.42 - state.rollRad * 2.2;
    wFL.steerGroup.rotation.y = state.steerAngleRad;
    wFR.steerGroup.rotation.y = state.steerAngleRad;
    const spinRad = -(state.distanceTraveled / TIRE_RADIUS);
    wFL.spinGroup.rotation.x = spinRad;
    wFR.spinGroup.rotation.x = spinRad;
    wRL.spinGroup.rotation.x = spinRad;
    wRR.spinGroup.rotation.x = spinRad;
    taillightMat.emissiveIntensity = 1.9 + THREE4.MathUtils.clamp(state.brakeAmount, 0, 1) * 4.4;
    const headOn = state.headlightsOn !== false;
    headlightMat.emissiveIntensity = headOn ? 4.2 : 0.2;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = headOn ? 10.5 : 0;
    }
    const glowBoost = state.underglowBoost ?? 1;
    underglowMat.opacity = THREE4.MathUtils.clamp(0.11 * glowBoost, 0.02, 0.22);
    if (underglowLight) {
      underglowLight.intensity = 0.55 * glowBoost;
    }
  };
  return {
    root,
    bodyTilt,
    steerFL: wFL.steerGroup,
    steerFR: wFR.steerGroup,
    wheelFL: wFL.spinGroup,
    wheelFR: wFR.spinGroup,
    wheelRL: wRL.spinGroup,
    wheelRR: wRR.spinGroup,
    headlightSpots,
    brakeLights,
    underglowLight,
    tireRadius: TIRE_RADIUS,
    variant,
    updateVisuals,
    dispose: () => {
      for (const g of geosToDispose) g.dispose();
      for (const m of matsToDispose) m.dispose();
    }
  };
}

// imports/lowrider-broll/full/scene28LowriderBroll.ts
var LOWRIDER_CYCLE_SEC = TOTAL_DURATION;
var BLOCK_LEN = 36;
var BLOCK_COUNT = 16;
var BELT_LEN = BLOCK_LEN * BLOCK_COUNT;
var CRUISE_SPEED_MPS = BELT_LEN * 36 / LOWRIDER_CYCLE_SEC;
var CYCLE_OMEGA = Math.PI * 2 / LOWRIDER_CYCLE_SEC;
function seededRand2(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let x = Math.imul(s ^ s >>> 15, 1 | s);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
var STORM_SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
var STORM_SKY_FRAG = `
  uniform sampler2D uSkyTex;
  uniform float uHasSkyTex;
  uniform float uTime;
  varying vec3 vDir;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = p * 2.04 + vec2(17.1, 9.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float u = atan(d.z, d.x) / 6.2831853 + 0.5;
    float v = clamp(d.y * 0.5 + 0.5, 0.02, 0.98);
    float elev = max(0.0, d.y);

    // Apocalyptic swirling cyclone vortex anchored high above the distant -Z avenue
    vec3 vortexCenter = normalize(vec3(0.0, 0.34, -1.0));
    vec3 tangentRight = normalize(cross(vec3(0.0, 1.0, 0.0), vortexCenter));
    vec3 tangentUp = cross(vortexCenter, tangentRight);
    float px = dot(d, tangentRight);
    float py = dot(d, tangentUp);
    float frontMask = smoothstep(-0.15, 0.45, dot(d, vortexCenter));

    float vr = length(vec2(px, py * 1.15));
    float vAngle = atan(py, px);
    // Strong logarithmic spiral suction into the eye of the storm
    float swirlAngle = vAngle + 5.6 / (vr + 0.24) - uTime * 0.52;
    vec2 swirlUv = vec2(cos(swirlAngle) * vr * 3.8, sin(swirlAngle) * vr * 3.8);

    float stormArmA = fbm(swirlUv * 1.55 + vec2(uTime * 0.08, -uTime * 0.06));
    float stormArmB = fbm(swirlUv * 3.4 - vec2(uTime * 0.14, uTime * 0.10) + stormArmA * 1.1);
    float radialBands = smoothstep(0.22, 0.85, stormArmA * 0.62 + stormArmB * 0.38);

    // Deep obsidian-charcoal storm sky with swirling silver-ash storm arms & faint noir crimson rim
    vec3 voidBlack = vec3(0.002, 0.003, 0.005);
    vec3 cloudAsh = vec3(0.075, 0.088, 0.115);
    vec3 crimsonEdge = vec3(0.18, 0.009, 0.012);

    float upperMask = smoothstep(-0.04, 0.25, elev);
    vec3 col = mix(voidBlack, cloudAsh, radialBands * upperMask * (0.42 + 0.58 * frontMask));

    // Faint crimson horizon bleed & sinister red rim deep inside the cyclone clouds
    float horizon = exp(-abs(d.y - 0.03) * 5.2);
    float eyeGlow = exp(-vr * 4.5) * frontMask;
    col += crimsonEdge * (horizon * (0.28 + 0.45 * stormArmA) + eyeGlow * (0.45 + 0.55 * stormArmB));

    // Distant funnel atmospheric lightning flicker
    float zap = pow(max(0.0, sin(uTime * 1.45) * sin(uTime * 3.7 + 0.4) * sin(uTime * 6.3)), 10.0);
    col += vec3(0.58, 0.66, 0.80) * zap * exp(-vr * 3.0) * frontMask;

    if (uHasSkyTex > 0.5) {
      vec3 samp = texture2D(uSkyTex, vec2(u + vr * 0.08 * sin(swirlAngle), v)).rgb;
      float texLum = dot(samp, vec3(0.299, 0.587, 0.114));
      float peak = smoothstep(0.08, 0.58, texLum);
      vec3 texStorm = mix(vec3(0.008, 0.009, 0.012), vec3(0.15, 0.17, 0.21), peak);
      col = mix(col, texStorm + col * 0.45, 0.42 * upperMask);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;
var CYCLONE_FUNNEL_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;
var CYCLONE_FUNNEL_FRAG = `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uTwist;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // Rising helical cloud tendrils being pulled upward into the sky
    float spinU = vUv.x * 6.2831853 + vUv.y * uTwist - uTime * 2.4;
    vec2 np = vec2(spinU * 1.4, vUv.y * 5.2 - uTime * 1.35);
    float wisp1 = noise2(np);
    float wisp2 = noise2(np * 2.4 + vec2(uTime * 0.9, -uTime * 1.6));
    float density = smoothstep(0.28, 0.85, wisp1 * 0.6 + wisp2 * 0.4);

    float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
    float edgeFade = pow(ndv, 0.85);
    float vertFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));

    vec3 dustDark = vec3(0.08, 0.09, 0.12);
    vec3 rimCrimson = vec3(0.46, 0.024, 0.028);
    vec3 flashSilver = vec3(0.26, 0.29, 0.36);

    vec3 col = mix(dustDark, flashSilver, wisp2 * 0.72);
    col = mix(col, rimCrimson, smoothstep(0.35, 0.95, 1.0 - ndv) * 0.82 + (1.0 - vUv.y) * 0.35);

    float alpha = clamp(density * edgeFade * vertFade * uOpacity, 0.0, 0.92);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;
function createCashTextures() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#5f6f58";
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 650; i++) {
    const gx = i * 73 % 256;
    const gy = i * 41 % 128;
    ctx.fillStyle = i % 2 === 0 ? "rgba(20,30,18,0.14)" : "rgba(215,224,202,0.10)";
    ctx.fillRect(gx, gy, 2, 1);
  }
  ctx.strokeStyle = "#253122";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 228, 100);
  ctx.fillStyle = "#33402f";
  ctx.beginPath();
  ctx.ellipse(128, 64, 34, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1f291c";
  ctx.stroke();
  ctx.fillStyle = "#1e281b";
  ctx.font = "bold 18px serif";
  ctx.textAlign = "left";
  ctx.fillText("100", 20, 32);
  ctx.textAlign = "right";
  ctx.fillText("100", 236, 110);
  ctx.font = "bold 15px serif";
  ctx.textAlign = "left";
  ctx.fillText("100", 20, 110);
  ctx.textAlign = "right";
  ctx.fillText("100", 236, 32);
  ctx.fillStyle = "#b49862";
  ctx.fillRect(102, 0, 52, 128);
  ctx.fillStyle = "#3b2c15";
  ctx.fillRect(102, 0, 3, 128);
  ctx.fillRect(151, 0, 3, 128);
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("$10,000", 128, 68);
  const faceTex = new THREE5.CanvasTexture(cv);
  faceTex.colorSpace = THREE5.SRGBColorSpace;
  const ev = document.createElement("canvas");
  ev.width = 128;
  ev.height = 64;
  const ectx = ev.getContext("2d");
  ectx.fillStyle = "#6f7965";
  ectx.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 2) {
    ectx.fillStyle = y % 4 === 0 ? "#2b3326" : "#8d9680";
    ectx.fillRect(0, y, 128, 1);
  }
  ectx.fillStyle = "#b49862";
  ectx.fillRect(46, 0, 36, 64);
  ectx.fillStyle = "#3b2c15";
  ectx.fillRect(46, 0, 2, 64);
  ectx.fillRect(80, 0, 2, 64);
  const edgeTex = new THREE5.CanvasTexture(ev);
  edgeTex.colorSpace = THREE5.SRGBColorSpace;
  return { faceTex, edgeTex };
}
function createVapeTextures() {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "#eab000");
  grad.addColorStop(0.28, "#ffd900");
  grad.addColorStop(0.55, "#ffea3a");
  grad.addColorStop(0.82, "#ffcf00");
  grad.addColorStop(1, "#d89b00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(20, 0, 10, 256);
  ctx.fillStyle = "rgba(130,82,0,0.38)";
  ctx.fillRect(0, 48, 128, 4);
  ctx.fillRect(0, 224, 128, 3);
  ctx.fillStyle = "#07080d";
  ctx.beginPath();
  ctx.roundRect(24, 62, 80, 146, 22);
  ctx.fill();
  ctx.strokeStyle = "#ffec6e";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#00e5ff";
  ctx.beginPath();
  ctx.arc(64, 112, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = "bold 18px monospace";
  ctx.textAlign = "center";
  ctx.fillText("99", 64, 118);
  ctx.fillStyle = "#ffd500";
  ctx.fillRect(42, 148, 44, 8);
  ctx.fillStyle = "#00e5ff";
  ctx.fillRect(42, 166, 36, 8);
  const bodyTex = new THREE5.CanvasTexture(cv);
  bodyTex.colorSpace = THREE5.SRGBColorSpace;
  const sv = document.createElement("canvas");
  sv.width = 128;
  sv.height = 256;
  const sctx = sv.getContext("2d");
  sctx.fillStyle = "#05060a";
  sctx.fillRect(0, 0, 128, 256);
  sctx.strokeStyle = "#00e5ff";
  sctx.lineWidth = 4;
  sctx.beginPath();
  sctx.arc(64, 96, 28, 0, Math.PI * 2);
  sctx.stroke();
  sctx.fillStyle = "#ffe119";
  sctx.font = "bold 28px monospace";
  sctx.textAlign = "center";
  sctx.fillText("100", 64, 105);
  sctx.fillStyle = "#00e5ff";
  sctx.fillRect(30, 152, 68, 12);
  sctx.fillStyle = "#ffaa00";
  sctx.fillRect(30, 178, 54, 12);
  sctx.fillStyle = "#ff3848";
  sctx.beginPath();
  sctx.arc(64, 218, 8, 0, Math.PI * 2);
  sctx.fill();
  const screenTex = new THREE5.CanvasTexture(sv);
  screenTex.colorSpace = THREE5.SRGBColorSpace;
  return { bodyTex, screenTex };
}
function createGeekBarChassisGeo() {
  const w = 0.021;
  const d = 0.011;
  const shape = new THREE5.Shape();
  shape.moveTo(-w + d, -d);
  shape.lineTo(w - d, -d);
  shape.absarc(w - d, 0, d, -Math.PI * 0.5, Math.PI * 0.5, false);
  shape.lineTo(-w + d, d);
  shape.absarc(-w + d, 0, d, Math.PI * 0.5, Math.PI * 1.5, false);
  const geo = new THREE5.ExtrudeGeometry(shape, {
    depth: 0.078,
    bevelEnabled: true,
    bevelThickness: 6e-3,
    bevelSize: 5e-3,
    bevelSegments: 4,
    curveSegments: 14
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.center();
  return geo;
}
function createRedGlowSpriteTex() {
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255, 65, 50, 0.95)");
  g.addColorStop(0.25, "rgba(220, 18, 22, 0.65)");
  g.addColorStop(0.62, "rgba(130, 8, 12, 0.18)");
  g.addColorStop(1, "rgba(40, 2, 4, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE5.CanvasTexture(cv);
  t.colorSpace = THREE5.SRGBColorSpace;
  return t;
}
var LowriderBrollSimulation = class {
  id = 28;
  scene;
  root = new THREE5.Group();
  beltGroup = new THREE5.Group();
  heroGroup = new THREE5.Group();
  cycloneGroup = new THREE5.Group();
  blocks = [];
  cars = [];
  textures;
  roadMat;
  roadCascadeUniform = { value: 0 };
  sidewalkMat;
  facadeMats = [];
  roofCapMat;
  darkSteelMat;
  crimsonLedMat;
  redGlowTex;
  sweepingRedLights = [];
  skyMat;
  funnelMats = [];
  debrisInst = null;
  debrisSlots = [];
  streetDebrisInst = null;
  streetDebrisSlots = [];
  cashStacksInst = null;
  cashStackSlots = [];
  cashBillsInst = null;
  cashBillSlots = [];
  skyDebrisInst = null;
  skyDebrisSlots = [];
  vapesInst = null;
  vapeSlots = [];
  heroSmackVape = null;
  sprayInst = null;
  spraySlots = [];
  carCtrlPts = [[], [], []];
  camPosCurve;
  camLookCurve;
  camFovKeyframes = [];
  camFocusCarKeyframes = [];
  bounceEvents = [[], [], []];
  smoothFocusDist = 7.5;
  cashFaceMat;
  cashEdgeMat;
  vapeMat;
  vapeScreenMat;
  vapeGoldMat;
  _tmpCamPos = new THREE5.Vector3();
  _tmpCamLook = new THREE5.Vector3();
  _tmpCamFwd = new THREE5.Vector3();
  _tmpCamRight = new THREE5.Vector3();
  _tmpCamUp = new THREE5.Vector3();
  _tmpCarXs = [0, -3.5, 3.5];
  _tmpCarZs = [-18.8, -12.4, -6.2];
  _tmpFocusTarget = new THREE5.Vector3();
  rainMesh = null;
  rainData = [];
  camRef = null;
  origCamFar = 120;
  maxAniso = 4;
  lastAssetSig = "";
  disposed = false;
  lastLoadedSky = null;
  lastAsphaltMaps = [];
  lastFacadeMaps = [];
  disposableGeos = [];
  disposableMats = [];
  disposableTexs = [];
  _tmpMat = new THREE5.Matrix4();
  _tmpPos = new THREE5.Vector3();
  _tmpQuat = new THREE5.Quaternion();
  _tmpEuler = new THREE5.Euler();
  _tmpScale = new THREE5.Vector3(1, 1, 1);
  init(scene, camera, renderer, assets) {
    this.disposed = false;
    this.scene = scene;
    this.camRef = camera;
    this.origCamFar = camera.far;
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    camera.far = 480;
    camera.fov = 38;
    camera.updateProjectionMatrix();
    scene.background = new THREE5.Color(65794);
    scene.fog = new THREE5.FogExp2(131587, 86e-4);
    scene.add(this.root);
    this.textures = createLowriderSharedTextures(this.maxAniso);
    this.redGlowTex = createRedGlowSpriteTex();
    this.disposableTexs.push(this.redGlowTex);
    this.facadeMats = [];
    this.funnelMats = [];
    this.sweepingRedLights = [];
    this.skyMat = this.trackMat(
      new THREE5.ShaderMaterial({
        vertexShader: STORM_SKY_VERT,
        fragmentShader: STORM_SKY_FRAG,
        side: THREE5.BackSide,
        depthWrite: false,
        uniforms: {
          uSkyTex: { value: null },
          uHasSkyTex: { value: 0 },
          uTime: { value: 0 }
        }
      })
    );
    const skySphere = new THREE5.Mesh(this.trackGeo(new THREE5.SphereGeometry(320, 36, 24)), this.skyMat);
    skySphere.name = "LowriderStormSky";
    this.root.add(skySphere);
    this.root.add(new THREE5.HemisphereLight(1054240, 65794, 0.11));
    const moonKey = new THREE5.DirectionalLight(9348292, 0.44);
    moonKey.position.set(18, 28, 12);
    this.root.add(moonKey);
    const cycloneRim = new THREE5.DirectionalLight(5899788, 0.34);
    cycloneRim.position.set(-16, 22, -48);
    this.root.add(cycloneRim);
    for (let i = 0; i < 3; i++) {
      const sideX = i === 0 ? -5.6 : i === 1 ? 5.6 : 0;
      const pl = new THREE5.PointLight(12061204, i === 2 ? 3.2 : 4.6, 15, 1.85);
      pl.position.set(sideX, i === 2 ? 4.2 : 2.2, -8);
      this.root.add(pl);
      this.sweepingRedLights.push({ light: pl, sideX, phase: i * 0.34 });
    }
    this.roadMat = this.trackMat(
      new THREE5.MeshPhysicalMaterial({
        map: this.textures.wetAsphaltMap,
        roughnessMap: this.textures.wetAsphaltRoughness,
        normalMap: this.textures.wetAsphaltNormal,
        normalScale: new THREE5.Vector2(1.05, 1.05),
        color: 723984,
        roughness: 0.075,
        metalness: 0.36,
        clearcoat: 1,
        clearcoatRoughness: 0.024,
        ior: 1.62,
        reflectivity: 1,
        envMapIntensity: 1.9
      })
    );
    this.roadMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCascadeOffset = this.roadCascadeUniform;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        `#include <common>
          varying vec3 vRoadWorldPos;`
      ).replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
          vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <common>",
        `#include <common>
          uniform float uCascadeOffset;
          varying vec3 vRoadWorldPos;`
      ).replace(
        "#include <dithering_fragment>",
        `float laneDistL = abs(vRoadWorldPos.x + 8.6);
          float laneDistR = abs(vRoadWorldPos.x - 8.6);
          float curbGlow = exp(-laneDistL * 0.56) + exp(-laneDistR * 0.56);
          float zTravel = vRoadWorldPos.z - uCascadeOffset;
          float band = pow(0.5 + 0.5 * sin(zTravel * 0.523598), 3.0);
          float puddleNoise = sin(vRoadWorldPos.x * 1.35 + sin(zTravel * 0.28) * 1.8) * cos(zTravel * 0.42);
          float puddleSheet = smoothstep(0.05, 0.72, puddleNoise);
          // Crisp wet raindrop ripple shimmer inside slick dark puddles
          float ripple = pow(0.5 + 0.5 * sin(length(fract(vec2(vRoadWorldPos.x * 0.9, zTravel * 0.45)) - 0.5) * 34.0 - uCascadeOffset * 0.18), 6.0);
          vec3 viewDirR = normalize(cameraPosition - vRoadWorldPos);
          float fresnelWet = pow(1.0 - max(0.0, viewDirR.y), 4.2);
          // Keep asphalt ink-black while wet puddles catch crisp rain-slick & barely-there crimson reflections
          gl_FragColor.rgb *= 0.48;
          vec3 wetMoonSheen = vec3(0.075, 0.095, 0.13) * fresnelWet * (0.28 + 0.72 * puddleSheet) + vec3(0.035, 0.045, 0.065) * ripple * puddleSheet;
          vec3 redCascade = vec3(0.052, 0.0018, 0.003) * (curbGlow * (0.3 + 0.7 * band) + puddleSheet * 0.14 * smoothstep(9.5, 2.2, abs(vRoadWorldPos.x)));
          gl_FragColor.rgb += wetMoonSheen + redCascade;
          #include <dithering_fragment>`
      );
    };
    this.sidewalkMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        color: 197381,
        roughness: 0.22,
        metalness: 0.28,
        normalMap: this.textures.wetAsphaltNormal,
        normalScale: new THREE5.Vector2(0.45, 0.45)
      })
    );
    const texSets = [
      this.textures.facadeGlass,
      this.textures.facadeLoft,
      this.textures.facadeRibbedConcrete,
      this.textures.facadeIndustrialSteel
    ];
    for (let m = 0; m < texSets.length; m++) {
      const ts = texSets[m];
      this.facadeMats.push(
        this.trackMat(
          new THREE5.MeshStandardMaterial({
            color: m === 2 ? 5001304 : 4080202,
            map: ts.map,
            emissiveMap: ts.emissiveMap,
            emissive: new THREE5.Color(16777215),
            emissiveIntensity: 0.06,
            // dark brooding noir towers
            roughnessMap: ts.roughnessMap,
            roughness: m === 0 ? 0.2 : 0.48,
            metalness: m === 3 ? 0.64 : 0.34
          })
        )
      );
    }
    this.roofCapMat = this.trackMat(
      new THREE5.MeshStandardMaterial({ color: 131844, roughness: 0.92, metalness: 0.16 })
    );
    this.darkSteelMat = this.trackMat(
      new THREE5.MeshStandardMaterial({ color: 724241, roughness: 0.28, metalness: 0.86 })
    );
    this.crimsonLedMat = this.trackMat(new THREE5.MeshBasicMaterial({ color: 7865868 }));
    const cashTex = createCashTextures();
    this.disposableTexs.push(cashTex.faceTex, cashTex.edgeTex);
    this.cashFaceMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        map: cashTex.faceTex,
        color: 11187358,
        roughness: 0.78,
        metalness: 0.05,
        emissive: new THREE5.Color(791566),
        emissiveIntensity: 0.18
      })
    );
    this.cashEdgeMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        map: cashTex.edgeTex,
        color: 10134671,
        roughness: 0.82,
        metalness: 0.04,
        emissive: new THREE5.Color(659468),
        emissiveIntensity: 0.14
      })
    );
    const vapeTex = createVapeTextures();
    this.disposableTexs.push(vapeTex.bodyTex, vapeTex.screenTex);
    this.vapeMat = this.trackMat(
      new THREE5.MeshPhysicalMaterial({
        map: vapeTex.bodyTex,
        color: 16768794,
        roughness: 0.18,
        metalness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        emissive: new THREE5.Color(4864e3),
        emissiveIntensity: 0.42
      })
    );
    this.vapeScreenMat = this.trackMat(
      new THREE5.MeshPhysicalMaterial({
        map: vapeTex.screenTex,
        color: 1053208,
        roughness: 0.04,
        metalness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        emissiveMap: vapeTex.screenTex,
        emissive: new THREE5.Color(16777215),
        emissiveIntensity: 1.15
      })
    );
    this.vapeGoldMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        color: 16761856,
        roughness: 0.24,
        metalness: 0.86,
        emissive: new THREE5.Color(3154432),
        emissiveIntensity: 0.25
      })
    );
    this.root.add(this.beltGroup);
    this.buildModularCityBelt();
    this.root.add(this.heroGroup);
    const carConfigs = [
      { variant: "obsidian", wheelStyle: "wire-whitewall", laneX: 0, baseZ: -6.4, phase: 0, spots: true },
      { variant: "satin-crimson", wheelStyle: "deep-dish", laneX: -3.45, baseZ: -12.6, phase: 1.4, spots: false },
      { variant: "gunmetal", wheelStyle: "wire-whitewall", laneX: 3.5, baseZ: -14.4, phase: 2.7, spots: false }
    ];
    this.cars = carConfigs.map((cfg) => {
      const rig = createHeroCar({
        variant: cfg.variant,
        wheelStyle: cfg.wheelStyle,
        textures: this.textures,
        enableSpotLights: cfg.spots,
        enableUnderglowLight: true
      });
      rig.root.name = `HeroLowrider_${cfg.variant}`;
      rig.root.userData = { checkerRole: "lowrider", supportType: "grounded", variant: cfg.variant };
      rig.root.position.set(cfg.laneX, 0, cfg.baseZ);
      this.heroGroup.add(rig.root);
      return { rig, laneX: cfg.laneX, baseZ: cfg.baseZ, phase: cfg.phase };
    });
    this.buildFullRaceChoreography();
    this.buildApocalypseCyclone();
    this.buildStreetDebris();
    this.buildFallingCashAndSkyDebris();
    this.buildTireSpray();
    this.buildRainStreaks();
    this.syncAssets(assets);
  }
  buildFullRaceChoreography() {
    const N = 114;
    const rng = seededRand2(28099);
    const formations = [
      // 0: Tight staggered chevron behind Obsidian P1
      [{ x: 0, z: -18.8 }, { x: -3.5, z: -12.4 }, { x: 3.5, z: -6.2 }],
      // 1: Wide 3-wide drag battle (Obsidian left, Crimson mid P1, Gunmetal right)
      [{ x: -4.2, z: -14.2 }, { x: 0, z: -15 }, { x: 4.2, z: -13.6 }],
      // 2: Left-gutter draft attack + outside flanker
      [{ x: -3.6, z: -18.8 }, { x: -3.7, z: -12 }, { x: 3.6, z: -14 }],
      // 3: Crimson slingshots right into P1, Obsidian drafts center
      [{ x: 0, z: -12.5 }, { x: 3.6, z: -19.2 }, { x: -3.8, z: -6.4 }],
      // 4: Middle split — Obsidian threads gap between flanking rivals
      [{ x: 0, z: -18.6 }, { x: -4.1, z: -13 }, { x: 4.1, z: -12.2 }],
      // 5: Gunmetal steals right-curb P1 lead, Obsidian counter-attacks left
      [{ x: -3.5, z: -13 }, { x: 0.2, z: -6.2 }, { x: 3.8, z: -19.2 }],
      // 6: Diagonal echelon drift sweep right-to-left
      [{ x: 3.8, z: -18.8 }, { x: 0, z: -12.6 }, { x: -3.9, z: -6.2 }],
      // 7: 3-wide reverse split (Gunmetal P1 center, Obsidian right, Crimson left)
      [{ x: 4.2, z: -15.2 }, { x: -4.2, z: -14 }, { x: 0, z: -16.2 }],
      // 8: Twin-lane bumper lock right + Gunmetal leading outer right
      [{ x: 3.6, z: -12.4 }, { x: -3.6, z: -13.8 }, { x: 3.5, z: -19 }],
      // 9: Obsidian sweeps wide into center P1 ahead of twin pursuers
      [{ x: 0, z: -19.2 }, { x: -3.5, z: -6.4 }, { x: 3.5, z: -12.6 }],
      // 10: High-pressure center sandwich (Crimson P1, Obsidian pressing right)
      [{ x: 3.6, z: -14.2 }, { x: 0, z: -19 }, { x: -3.8, z: -11.8 }],
      // 11: Wide outer pincer (Obsidian & Gunmetal front flanks, Crimson surging center)
      [{ x: -4.1, z: -18.6 }, { x: 0, z: -11.8 }, { x: 4.1, z: -18.2 }]
    ];
    const carWps = [[], [], []];
    const camPosWps = [];
    const camLookWps = [];
    this.camFovKeyframes = [];
    this.camFocusCarKeyframes = [];
    this.bounceEvents = [[], [], []];
    const isTransitionSafe = (prev, next) => {
      for (let a = 0; a < 3; a++) {
        for (let b = a + 1; b < 3; b++) {
          for (let s = 0; s <= 12; s++) {
            const f = s / 12;
            const xa = THREE5.MathUtils.lerp(prev[a].x, next[a].x, f);
            const za = THREE5.MathUtils.lerp(prev[a].z, next[a].z, f);
            const xb = THREE5.MathUtils.lerp(prev[b].x, next[b].x, f);
            const zb = THREE5.MathUtils.lerp(prev[b].z, next[b].z, f);
            if (Math.abs(xa - xb) < 3.25 && Math.abs(za - zb) < 6.55) {
              return false;
            }
          }
        }
      }
      return true;
    };
    const formSeq = [0];
    let targetChallenger = 1;
    for (let k = 1; k < N; k++) {
      const prevIdx = formSeq[k - 1];
      const prev2Idx = k >= 2 ? formSeq[k - 2] : -1;
      const prev = formations[prevIdx];
      let p1Car = 0;
      for (let c = 1; c < 3; c++) {
        if (prev[c].z < prev[p1Car].z) p1Car = c;
      }
      if (k % 3 === 0) targetChallenger = (p1Car + 1 + k % 2) % 3;
      const scored = [];
      for (let fIdx = 0; fIdx < formations.length; fIdx++) {
        if (fIdx === prevIdx || fIdx === prev2Idx) continue;
        const cand = formations[fIdx];
        if (!isTransitionSafe(prev, cand)) continue;
        if (k === N - 1 && !isTransitionSafe(cand, formations[0])) continue;
        let score = rng() * 0.45;
        const challengerAdvance = prev[targetChallenger].z - cand[targetChallenger].z;
        if (challengerAdvance > 2) score += 2.2;
        let nextP1 = 0;
        for (let c = 1; c < 3; c++) {
          if (cand[c].z < cand[nextP1].z) nextP1 = c;
        }
        if (nextP1 !== p1Car) score += 1.65;
        let lateralEnergy = 0;
        for (let c = 0; c < 3; c++) lateralEnergy += Math.abs(cand[c].x - prev[c].x);
        score += Math.min(2.4, lateralEnergy * 0.28);
        const beatTime = k / N * LOWRIDER_CYCLE_SEC;
        if ((beatTime >= 43 && beatTime <= 52 || beatTime >= 72 && beatTime <= 83 || beatTime >= 191 && beatTime <= 200) && (fIdx === 1 || fIdx === 7 || fIdx === 11)) {
          score += 1.8;
        }
        scored.push({ fIdx, score });
      }
      scored.sort((a, b) => b.score - a.score);
      const topPool = scored.slice(0, Math.min(3, scored.length));
      const chosen = topPool.length > 0 ? topPool[Math.floor(rng() * topPool.length)].fIdx : prevIdx;
      formSeq.push(chosen);
    }
    for (let k = 0; k < N; k++) {
      const f = formations[formSeq[k]];
      for (let c = 0; c < 3; c++) {
        const jx = (rng() - 0.5) * 0.22;
        const jz = (rng() - 0.5) * 0.3;
        carWps[c].push(new THREE5.Vector3(f[c].x + jx, 0, f[c].z + jz));
      }
      const beatTime = k / N * LOWRIDER_CYCLE_SEC;
      const quantBeat = (sec) => Math.round(sec / (BEAT_INTERVAL * 0.5)) * (BEAT_INTERVAL * 0.5);
      const intensityPhase = beatTime >= 70 && beatTime <= 84 || beatTime >= 190 && beatTime <= 200 ? 1.24 : beatTime >= 126 && beatTime <= 174 ? 0.78 : 1;
      if (k % 3 === 1 || (beatTime >= 43 && beatTime <= 52 || beatTime >= 72 && beatTime <= 83 || beatTime >= 191 && beatTime <= 200) && k % 2 === 0) {
        const hitCar = (Math.floor(k / 3) + (rng() > 0.65 ? 1 : 0)) % 3;
        const tHit = quantBeat(beatTime + BEAT_INTERVAL * (0.5 + Math.floor(rng() * 3) * 0.5));
        const profile = (k + Math.floor(rng() * 4)) % 4;
        if (profile === 0) {
          const ampH = (0.042 + rng() * 0.032) * intensityPhase;
          const ampP = (rng() > 0.5 ? 1 : -1) * (0.012 + rng() * 0.012) * intensityPhase;
          this.bounceEvents[hitCar].push([tHit, ampH, ampP, 3.8 + rng() * 1.4, 1.35 + rng() * 0.45, rng() * 6.28]);
        } else if (profile === 1) {
          const ampH = -(0.042 + rng() * 0.034) * intensityPhase;
          const ampP = -(0.018 + rng() * 0.015) * intensityPhase;
          this.bounceEvents[hitCar].push([tHit, ampH, ampP, 4.6 + rng() * 1.6, 1.95 + rng() * 0.65, 0.25 + rng() * 0.9]);
        } else if (profile === 2) {
          const ampH = (0.02 + rng() * 0.022) * intensityPhase;
          const ampP = (rng() > 0.5 ? 1 : -1) * (0.022 + rng() * 0.016) * intensityPhase;
          this.bounceEvents[hitCar].push([tHit, ampH, ampP, 5.4 + rng() * 1.8, 2.15 + rng() * 0.75, rng() * 6.28]);
        } else {
          const ampH = (0.064 + rng() * 0.042) * intensityPhase;
          const ampP = (0.022 + rng() * 0.016) * intensityPhase;
          this.bounceEvents[hitCar].push([tHit, ampH, ampP, 4.8 + rng() * 1.6, 1.75 + rng() * 0.55, 0.1 + rng() * 0.5]);
        }
      }
    }
    const ringSlots = [
      { pos: [-2.8, 0.44, -23.6], mmRange: [28, 36], neighbors: [1, 10, 11, 12], frontBias: 1.8 },
      // 0 front_low_L
      { pos: [0, 0.4, -24.2], mmRange: [28, 36], neighbors: [0, 2, 11, 12, 13], frontBias: 2 },
      // 1 front_low_C
      { pos: [2.8, 0.44, -23.6], mmRange: [28, 36], neighbors: [1, 3, 11, 13], frontBias: 1.8 },
      // 2 front_low_R
      { pos: [7, 0.82, -21.6], mmRange: [24, 32], neighbors: [2, 4, 11, 13], frontBias: 1.4 },
      // 3 front_3q_R
      { pos: [8.2, 0.56, -13.4], mmRange: [30, 38], neighbors: [3, 5], frontBias: 0.9 },
      // 4 side_wheel_R
      { pos: [6.4, 0.78, -2.8], mmRange: [24, 32], neighbors: [4, 6, 7], frontBias: 0.8 },
      // 5 rear_3q_R
      { pos: [1.6, 0.52, -1.6], mmRange: [26, 36], neighbors: [5, 7, 8], frontBias: 0.9 },
      // 6 rear_draft
      { pos: [2.4, 2.45, -3.2], mmRange: [22, 27], neighbors: [5, 6, 8], frontBias: 1 },
      // 7 high_crane_R
      { pos: [-6.4, 0.78, -2.8], mmRange: [24, 32], neighbors: [6, 7, 9], frontBias: 0.8 },
      // 8 rear_3q_L
      { pos: [-8.2, 0.56, -13.4], mmRange: [30, 38], neighbors: [8, 10], frontBias: 0.9 },
      // 9 side_wheel_L
      { pos: [-7, 0.82, -21.6], mmRange: [24, 32], neighbors: [0, 9, 11, 12], frontBias: 1.4 },
      // 10 front_3q_L
      { pos: [0, 2.25, -24.4], mmRange: [22, 28], neighbors: [0, 1, 2, 3, 10, 12, 13], frontBias: 1.6 },
      // 11 front_gantry
      { pos: [-1.5, 0.82, -25.4], mmRange: [32, 38], neighbors: [0, 1, 10, 11, 13], frontBias: 1.7 },
      // 12 front_tele_L
      { pos: [1.5, 0.82, -25.4], mmRange: [32, 38], neighbors: [1, 2, 3, 11, 12], frontBias: 1.7 }
      // 13 front_tele_R
    ];
    const isCamChordClear = (pA, pB) => {
      for (let s = 0; s <= 12; s++) {
        const f = s / 12;
        const px = THREE5.MathUtils.lerp(pA.x, pB.x, f);
        const py = THREE5.MathUtils.lerp(pA.y, pB.y, f);
        const pz = THREE5.MathUtils.lerp(pA.z, pB.z, f);
        if (Math.abs(px) < 6.85 && py < 2.15 && pz > -22.2 && pz < -3.2) {
          return false;
        }
      }
      return true;
    };
    const nextHopToward = (from, target) => {
      if (from === target) return target;
      const q = [[from]];
      const seen = /* @__PURE__ */ new Set([from]);
      while (q.length > 0) {
        const path = q.shift();
        const tail = path[path.length - 1];
        for (const nb of ringSlots[tail].neighbors) {
          if (nb === target) return path.length === 1 ? nb : path[1];
          if (!seen.has(nb)) {
            seen.add(nb);
            q.push([...path, nb]);
          }
        }
      }
      return ringSlots[from].neighbors[0];
    };
    const SMACK_BEAT_A = Math.floor(46 / LOWRIDER_CYCLE_SEC * N);
    const SMACK_BEAT_B = SMACK_BEAT_A + 1;
    const camSlots = [1];
    let holdLeft = 2;
    let prevAngle = 1;
    for (let k = 1; k < N; k++) {
      const cur = camSlots[k - 1];
      const spec = ringSlots[cur];
      if (k >= SMACK_BEAT_A - 4 && k < SMACK_BEAT_A) {
        camSlots.push(nextHopToward(cur, 1));
        holdLeft = 1;
        continue;
      }
      if (k === SMACK_BEAT_A || k === SMACK_BEAT_B) {
        camSlots.push(1);
        holdLeft = 1;
        continue;
      }
      if (k >= N - 5) {
        camSlots.push(nextHopToward(cur, 1));
        continue;
      }
      if (holdLeft > 0) {
        camSlots.push(cur);
        holdLeft--;
        continue;
      }
      const cands = spec.neighbors.filter((nb) => nb !== prevAngle || spec.neighbors.length <= 1);
      const pool = cands.length > 0 ? cands : spec.neighbors;
      let totalW = 0;
      const weights = pool.map((idx) => {
        const w = ringSlots[idx].frontBias;
        totalW += w;
        return w;
      });
      let pick = rng() * totalW;
      let chosen = pool[0];
      for (let i = 0; i < pool.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          chosen = pool[i];
          break;
        }
      }
      prevAngle = cur;
      holdLeft = rng() > 0.45 ? 2 : 1;
      camSlots.push(chosen);
    }
    for (let k = 0; k < N; k++) {
      const slotIdx = camSlots[k];
      const rs = ringSlots[slotIdx];
      const isHeld = k > 0 && camSlots[k - 1] === slotIdx;
      const jx = (rng() - 0.5) * (isHeld ? 0.24 : 0.36);
      const jy = (rng() - 0.5) * 0.06;
      const jz = (rng() - 0.5) * (isHeld ? 0.26 : 0.4);
      const candPos = new THREE5.Vector3(
        rs.pos[0] + jx,
        Math.max(0.36, rs.pos[1] + jy),
        rs.pos[2] + jz
      );
      if (k > 0 && !isCamChordClear(camPosWps[k - 1], candPos)) {
        candPos.set(rs.pos[0], rs.pos[1], rs.pos[2]);
      }
      camPosWps.push(candPos);
      const kNext = (k + 1) % N;
      let focusIdx = 0;
      let bestChaseScore = -Infinity;
      let leadZ = Infinity;
      for (let c = 0; c < 3; c++) {
        if (carWps[c][kNext].z < leadZ) leadZ = carWps[c][kNext].z;
      }
      const scores = [];
      for (let c = 0; c < 3; c++) {
        const surgeGain = carWps[c][k].z - carWps[c][kNext].z;
        const gapToP1 = carWps[c][kNext].z - leadZ;
        const cs = surgeGain * 0.65 - gapToP1 * 0.35;
        scores.push(cs);
        if (cs > bestChaseScore) {
          bestChaseScore = cs;
          focusIdx = c;
        }
      }
      this.camFocusCarKeyframes.push(focusIdx);
      let wSum = 0;
      let targetX = 0;
      let targetZ = 0;
      for (let c = 0; c < 3; c++) {
        const w = Math.exp(THREE5.MathUtils.clamp((scores[c] - bestChaseScore) * 0.28, -6, 0));
        wSum += w;
        targetX += carWps[c][k].x * w;
        targetZ += carWps[c][k].z * w;
      }
      targetX /= wSum;
      targetZ /= wSum;
      const lookY = Math.max(0.98 + rng() * 0.08, candPos.y * 0.96 + 0.36);
      const lookX = THREE5.MathUtils.lerp(0, targetX, 0.65);
      const lookZ = THREE5.MathUtils.lerp(-13.8, targetZ, 0.72);
      camLookWps.push(new THREE5.Vector3(lookX, lookY, lookZ));
      const rawMm = THREE5.MathUtils.lerp(rs.mmRange[0], rs.mmRange[1], 0.35 + rng() * 0.45);
      const prevMm = k > 0 ? this.camFovKeyframes[k - 1] : rawMm;
      this.camFovKeyframes.push(THREE5.MathUtils.lerp(prevMm, rawMm, 0.35));
    }
    this.carCtrlPts = carWps;
    this.camPosCurve = new THREE5.CatmullRomCurve3(camPosWps, true, "centripetal", 0.5);
    this.camLookCurve = new THREE5.CatmullRomCurve3(camLookWps, true, "centripetal", 0.5);
  }
  createUprightBuilding(w, h, d, matIdx, name) {
    const geo = this.trackGeo(new THREE5.BoxGeometry(w, h, d));
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const uTileW = Math.max(0.5, w / 9);
    const uTileD = Math.max(0.5, d / 9);
    const vTileH = Math.max(0.5, h / 18);
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(norm.getY(i)) > 0.5) continue;
      const py = (pos.getY(i) + h * 0.5) / h;
      const vCoord = py * vTileH;
      let uCoord = 0;
      if (norm.getX(i) > 0.5) uCoord = (d * 0.5 - pos.getZ(i)) / d * uTileD;
      else if (norm.getX(i) < -0.5) uCoord = (pos.getZ(i) + d * 0.5) / d * uTileD;
      else if (norm.getZ(i) > 0.5) uCoord = (pos.getX(i) + w * 0.5) / w * uTileW;
      else uCoord = (w * 0.5 - pos.getX(i)) / w * uTileW;
      uv.setXY(i, uCoord, vCoord);
    }
    uv.needsUpdate = true;
    if (geo.groups.length >= 6) {
      geo.groups[0].materialIndex = 0;
      geo.groups[1].materialIndex = 0;
      geo.groups[2].materialIndex = 1;
      geo.groups[3].materialIndex = 1;
      geo.groups[4].materialIndex = 0;
      geo.groups[5].materialIndex = 0;
    }
    const mesh = new THREE5.Mesh(geo, [this.facadeMats[matIdx % this.facadeMats.length], this.roofCapMat]);
    mesh.name = name;
    mesh.userData = { checkerRole: "building", hasWindows: true, isRoofCapped: true, expectedFloorY: 0 };
    return mesh;
  }
  buildModularCityBelt() {
    const dashMat = this.trackMat(new THREE5.MeshBasicMaterial({ color: 3352333 }));
    const curbMat = this.trackMat(new THREE5.MeshStandardMaterial({ color: 526604, roughness: 0.36, metalness: 0.3 }));
    const rng = seededRand2(2828);
    this.blocks = [];
    for (let i = 0; i < BLOCK_COUNT; i++) {
      const grp = new THREE5.Group();
      const beaconSprites = [];
      const road = new THREE5.Mesh(this.trackGeo(new THREE5.PlaneGeometry(19.6, BLOCK_LEN)), this.roadMat);
      road.rotation.x = -Math.PI * 0.5;
      road.position.y = 0;
      grp.add(road);
      for (const lx of [-1.85, 1.85]) {
        for (let dz = -13.5; dz <= 13.5; dz += 9) {
          const dash = new THREE5.Mesh(this.trackGeo(new THREE5.PlaneGeometry(0.12, 3.4)), dashMat);
          dash.rotation.x = -Math.PI * 0.5;
          dash.position.set(lx, 0.012, dz);
          grp.add(dash);
        }
      }
      for (const side of [-1, 1]) {
        const sidewalk = new THREE5.Mesh(this.trackGeo(new THREE5.BoxGeometry(6.8, 0.22, BLOCK_LEN)), this.sidewalkMat);
        sidewalk.position.set(side * 13.2, 0.11, 0);
        const curb = new THREE5.Mesh(this.trackGeo(new THREE5.BoxGeometry(0.32, 0.24, BLOCK_LEN)), curbMat);
        curb.position.set(side * 9.95, 0.12, 0);
        grp.add(sidewalk, curb);
        for (let p = 0; p < 5; p++) {
          const pileBaseZ = -14 + p * 7.2 + (rng() - 0.5) * 2.5;
          const pileBaseX = side * (8.3 + rng() * 0.85);
          const stackCount = 3 + Math.floor(rng() * 4);
          for (let s = 0; s < stackCount; s++) {
            const brick = new THREE5.Mesh(
              this.trackGeo(new THREE5.BoxGeometry(0.24, 0.082, 0.115)),
              [this.cashEdgeMat, this.cashEdgeMat, this.cashFaceMat, this.cashFaceMat, this.cashEdgeMat, this.cashEdgeMat]
            );
            brick.position.set(
              pileBaseX + (rng() - 0.5) * 0.28,
              0.046 + s % 3 * 0.082,
              pileBaseZ + (rng() - 0.5) * 0.28
            );
            brick.rotation.set(
              0,
              rng() * Math.PI * 2,
              0
            );
            grp.add(brick);
          }
          const vapeCount = 1 + p % 2;
          const curbGeekGeo = this.trackGeo(createGeekBarChassisGeo());
          for (let v = 0; v < vapeCount; v++) {
            const vape = new THREE5.Mesh(curbGeekGeo, this.vapeMat);
            vape.scale.setScalar(1.35);
            vape.position.set(
              pileBaseX + (rng() - 0.5) * 0.34,
              0.025 + v % 2 * 0.042,
              pileBaseZ + (rng() - 0.5) * 0.34
            );
            vape.rotation.set(
              Math.PI * 0.5,
              0,
              rng() * Math.PI * 2
            );
            grp.add(vape);
          }
        }
        for (let lIdx = 0; lIdx < 3; lIdx++) {
          const lz = -12 + lIdx * 12;
          const pole = new THREE5.Mesh(this.trackGeo(new THREE5.CylinderGeometry(0.075, 0.095, 6.4, 8)), this.darkSteelMat);
          pole.position.set(side * 10.4, 3.2, lz);
          const arm = new THREE5.Mesh(this.trackGeo(new THREE5.BoxGeometry(2, 0.07, 0.11)), this.darkSteelMat);
          arm.position.set(side * 9.5, 6.32, lz);
          const lamp = new THREE5.Mesh(this.trackGeo(new THREE5.BoxGeometry(0.46, 0.08, 0.22)), this.crimsonLedMat);
          lamp.position.set(side * 8.6, 6.24, lz);
          grp.add(pole, arm, lamp);
          const spMat = this.trackMat(
            new THREE5.SpriteMaterial({
              map: this.redGlowTex,
              color: 16718884,
              transparent: true,
              opacity: 0.72,
              blending: THREE5.AdditiveBlending,
              depthWrite: false
            })
          );
          const sp = new THREE5.Sprite(spMat);
          sp.position.set(side * 8.6, 6.18, lz);
          sp.scale.set(2.4, 2.4, 1);
          grp.add(sp);
          beaconSprites.push({ sprite: sp, mat: spMat, localZ: lz, phase: i * 3 + lIdx });
        }
        for (let b = 0; b < 2; b++) {
          const bw = 11.4 + rng() * 3.8;
          const bh = 24 + rng() * 36;
          const bd = 15.2;
          const bx = side * (16.4 + bw * 0.5);
          const bz = b === 0 ? -9 : 9;
          const matIdx = (i * 3 + b * 2 + (side > 0 ? 1 : 0)) % 4;
          const bldg = this.createUprightBuilding(
            bw,
            bh,
            bd,
            matIdx,
            `LowriderTower_${i}_${side > 0 ? "R" : "L"}_${b}`
          );
          bldg.position.set(bx, bh * 0.5, bz);
          grp.add(bldg);
          if ((i + b) % 2 === 0) {
            const topW = bw * 0.68;
            const topH = 8 + rng() * 14;
            const topTier = this.createUprightBuilding(
              topW,
              topH,
              bd * 0.72,
              (matIdx + 2) % 4,
              `LowriderTowerTop_${i}_${side > 0 ? "R" : "L"}_${b}`
            );
            topTier.position.set(bx + side * 0.8, bh + topH * 0.5, bz);
            topTier.userData.expectedFloorY = bh;
            grp.add(topTier);
          }
          if ((i + b) % 2 === 1) {
            const strip = new THREE5.Mesh(
              this.trackGeo(new THREE5.BoxGeometry(0.14, Math.min(26, bh * 0.78), 0.14)),
              this.crimsonLedMat
            );
            strip.position.set(side * 16.35, Math.min(14, bh * 0.42), bz + (b === 0 ? 6.8 : -6.8));
            grp.add(strip);
          }
        }
      }
      if (i % 4 === 2) {
        const deck = new THREE5.Mesh(this.trackGeo(new THREE5.BoxGeometry(44, 1.4, 7.2)), curbMat);
        deck.position.set(0, 12.6, 0);
        grp.add(deck);
        for (const px of [-14.2, 14.2]) {
          const pier = new THREE5.Mesh(this.trackGeo(new THREE5.CylinderGeometry(0.62, 0.72, 12.4, 12)), curbMat);
          pier.position.set(px, 6.2, 0);
          grp.add(pier);
        }
      }
      this.beltGroup.add(grp);
      this.blocks.push({ group: grp, baseIdx: i, beaconSprites });
    }
    this.positionBeltBlocks(0);
  }
  buildApocalypseCyclone() {
    this.cycloneGroup.name = "ApocalypseCycloneVortex";
    this.cycloneGroup.position.set(0, 0, -148);
    this.cycloneGroup.rotation.z = -0.14;
    this.root.add(this.cycloneGroup);
    const funnelSpecs = [
      { rTop: 28, rBot: 3.4, h: 112, twist: 9, opacity: 0.62 },
      { rTop: 38, rBot: 5.8, h: 118, twist: -7.5, opacity: 0.42 },
      { rTop: 52, rBot: 9.2, h: 124, twist: 6.2, opacity: 0.28 }
    ];
    for (let i = 0; i < funnelSpecs.length; i++) {
      const f = funnelSpecs[i];
      const geo = this.trackGeo(new THREE5.CylinderGeometry(f.rTop, f.rBot, f.h, 36, 14, true));
      const mat = this.trackMat(
        new THREE5.ShaderMaterial({
          vertexShader: CYCLONE_FUNNEL_VERT,
          fragmentShader: CYCLONE_FUNNEL_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE5.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: f.opacity },
            uTwist: { value: f.twist }
          }
        })
      );
      this.funnelMats.push(mat);
      const mesh = new THREE5.Mesh(geo, mat);
      mesh.position.set(0, f.h * 0.5 + 2, 0);
      mesh.frustumCulled = false;
      this.cycloneGroup.add(mesh);
    }
    const debrisCount = 180;
    const debGeo = this.trackGeo(new THREE5.BoxGeometry(1, 0.14, 0.65));
    const debMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        color: 1974827,
        emissive: new THREE5.Color(3802634),
        emissiveIntensity: 0.45,
        roughness: 0.55,
        metalness: 0.65
      })
    );
    this.debrisInst = new THREE5.InstancedMesh(debGeo, debMat, debrisCount);
    this.debrisInst.name = "CycloneFlyingDebris";
    this.debrisInst.frustumCulled = false;
    const rng = seededRand2(2844);
    this.debrisSlots = [];
    for (let i = 0; i < debrisCount; i++) {
      this.debrisSlots.push({
        radiusBase: 5 + rng() * 34,
        heightBase: rng(),
        angleOffset: rng() * Math.PI * 2,
        angSpeed: (1.2 + rng() * 2.4) * (rng() > 0.2 ? 1 : 0.7),
        riseSpeed: 0.045 + rng() * 0.085,
        tumbleX: (rng() - 0.5) * 4.5,
        tumbleY: (rng() - 0.5) * 4.5,
        scaleX: 0.6 + rng() * 2.2,
        scaleY: 0.6 + rng() * 1.4,
        scaleZ: 0.6 + rng() * 2
      });
    }
    this.cycloneGroup.add(this.debrisInst);
  }
  buildStreetDebris() {
    const count = 280;
    const geo = this.trackGeo(new THREE5.BoxGeometry(0.46, 0.04, 0.34));
    const mat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        color: 2106412,
        emissive: new THREE5.Color(2360326),
        emissiveIntensity: 0.25,
        roughness: 0.68,
        metalness: 0.38
      })
    );
    this.streetDebrisInst = new THREE5.InstancedMesh(geo, mat, count);
    this.streetDebrisInst.name = "StreetWindDebris";
    this.streetDebrisInst.frustumCulled = false;
    const rng = seededRand2(2866);
    this.streetDebrisSlots = [];
    for (let i = 0; i < count; i++) {
      this.streetDebrisSlots.push({
        x0: (rng() - 0.5) * 20,
        y0: 0.05 + Math.pow(rng(), 1.9) * 3.2,
        z0: rng() * 72,
        speedMult: 0.72 + rng() * 0.52,
        windSensitivity: 0.55 + rng() * 1.35,
        bobPhase: rng() * Math.PI * 2,
        bobAmp: 0.04 + rng() * 0.38,
        tumbleX: (rng() - 0.5) * 14,
        tumbleY: (rng() - 0.5) * 16,
        tumbleZ: (rng() - 0.5) * 12,
        scaleX: 0.32 + rng() * 1.15,
        scaleY: 0.4 + rng() * 0.85,
        scaleZ: 0.35 + rng() * 1.1
      });
    }
    this.root.add(this.streetDebrisInst);
  }
  buildFallingCashAndSkyDebris() {
    const stackCount = 160;
    const stackGeo = this.trackGeo(new THREE5.BoxGeometry(0.22, 0.078, 0.105));
    const stackMats = [
      this.cashEdgeMat,
      this.cashEdgeMat,
      this.cashFaceMat,
      this.cashFaceMat,
      this.cashEdgeMat,
      this.cashEdgeMat
    ];
    this.cashStacksInst = new THREE5.InstancedMesh(stackGeo, stackMats, stackCount);
    this.cashStacksInst.name = "FallingFatCashStacks";
    this.cashStacksInst.frustumCulled = false;
    const rng = seededRand2(2888);
    this.cashStackSlots = [];
    for (let i = 0; i < stackCount; i++) {
      this.cashStackSlots.push({
        x0: (rng() - 0.5) * 18,
        z0: -48 + rng() * 34,
        fallPeriod: 2 + rng() * 2.1,
        fallPhase: rng(),
        startY: 19 + rng() * 14,
        driftZ: 22 + rng() * 22,
        windMult: 0.65 + rng() * 1.35,
        spinX: (rng() - 0.5) * 9.5,
        spinY: (rng() - 0.5) * 11,
        spinZ: (rng() - 0.5) * 8.5,
        scale: 0.88 + rng() * 0.78,
        restitution: 0.24 + rng() * 0.36
      });
    }
    this.root.add(this.cashStacksInst);
    const billCount = 220;
    const billGeo = this.trackGeo(new THREE5.PlaneGeometry(0.2, 0.095));
    const billMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        map: this.cashFaceMat.map,
        color: 11187358,
        roughness: 0.8,
        metalness: 0.04,
        side: THREE5.DoubleSide,
        emissive: new THREE5.Color(791566),
        emissiveIntensity: 0.16
      })
    );
    this.cashBillsInst = new THREE5.InstancedMesh(billGeo, billMat, billCount);
    this.cashBillsInst.name = "FallingLooseCashBills";
    this.cashBillsInst.frustumCulled = false;
    this.cashBillSlots = [];
    for (let i = 0; i < billCount; i++) {
      this.cashBillSlots.push({
        x0: (rng() - 0.5) * 20,
        z0: -46 + rng() * 32,
        fallPeriod: 2.6 + rng() * 2.4,
        fallPhase: rng(),
        startY: 18 + rng() * 14,
        driftZ: 28 + rng() * 24,
        flutterFreq: 6.5 + rng() * 8.5,
        flutterAmp: 0.65 + rng() * 0.85,
        spinY: (rng() - 0.5) * 12,
        scale: 0.85 + rng() * 0.7
      });
    }
    this.root.add(this.cashBillsInst);
    const skyDebCount = 200;
    const skyDebGeo = this.trackGeo(new THREE5.BoxGeometry(0.55, 0.045, 0.36));
    const skyDebMat = this.trackMat(
      new THREE5.MeshStandardMaterial({
        color: 2237998,
        emissive: new THREE5.Color(2622470),
        emissiveIntensity: 0.22,
        roughness: 0.62,
        metalness: 0.45
      })
    );
    this.skyDebrisInst = new THREE5.InstancedMesh(skyDebGeo, skyDebMat, skyDebCount);
    this.skyDebrisInst.name = "SkyFallingStormDebris";
    this.skyDebrisInst.frustumCulled = false;
    this.skyDebrisSlots = [];
    for (let i = 0; i < skyDebCount; i++) {
      this.skyDebrisSlots.push({
        x0: (rng() - 0.5) * 22,
        z0: -56 + rng() * 44,
        fallPeriod: 1.9 + rng() * 2,
        fallPhase: rng(),
        startY: 22 + rng() * 16,
        driftZ: 26 + rng() * 26,
        windMult: 0.6 + rng() * 1.4,
        spinX: (rng() - 0.5) * 13,
        spinY: (rng() - 0.5) * 14,
        spinZ: (rng() - 0.5) * 11,
        sx: 0.4 + rng() * 1.35,
        sy: 0.45 + rng() * 0.85,
        sz: 0.4 + rng() * 1.2,
        restitution: 0.26 + rng() * 0.3
      });
    }
    this.root.add(this.skyDebrisInst);
    const vapeCount = 90;
    const vapeGeo = this.trackGeo(createGeekBarChassisGeo());
    this.vapesInst = new THREE5.InstancedMesh(vapeGeo, this.vapeMat, vapeCount);
    this.vapesInst.name = "FallingStormVapes";
    this.vapesInst.frustumCulled = false;
    this.vapeSlots = [];
    for (let i = 0; i < vapeCount; i++) {
      this.vapeSlots.push({
        x0: (rng() - 0.5) * 18,
        z0: -48 + rng() * 34,
        fallPeriod: 1.9 + rng() * 2,
        fallPhase: rng(),
        startY: 18.5 + rng() * 13,
        driftZ: 22 + rng() * 22,
        windMult: 0.65 + rng() * 1.25,
        spinX: (rng() - 0.5) * 11,
        spinY: (rng() - 0.5) * 12.5,
        spinZ: (rng() - 0.5) * 10,
        scale: 1.15 + rng() * 0.6,
        restitution: 0.22 + rng() * 0.34
      });
    }
    this.root.add(this.vapesInst);
    const heroVape = new THREE5.Group();
    heroVape.name = "HeroCameraSmackVape";
    const geekBody = new THREE5.Mesh(this.trackGeo(createGeekBarChassisGeo()), this.vapeMat);
    const screenPanel = new THREE5.Mesh(
      this.trackGeo(new THREE5.BoxGeometry(0.032, 0.068, 4e-3)),
      this.vapeScreenMat
    );
    screenPanel.position.set(0, -3e-3, 0.0155);
    const collarGeo = this.trackGeo(new THREE5.CylinderGeometry(0.017, 0.02, 9e-3, 16));
    collarGeo.scale(1.25, 1, 0.68);
    const collar = new THREE5.Mesh(collarGeo, this.vapeGoldMat);
    collar.position.set(-8e-3, 0.044, 0);
    const mouthGeo = this.trackGeo(new THREE5.CylinderGeometry(75e-4, 0.014, 0.026, 14));
    mouthGeo.scale(1.35, 1, 0.62);
    const mouthpiece = new THREE5.Mesh(mouthGeo, this.vapeMat);
    mouthpiece.position.set(-9e-3, 0.058, 0);
    mouthpiece.rotation.z = 0.08;
    const bore = new THREE5.Mesh(
      this.trackGeo(new THREE5.CylinderGeometry(42e-4, 42e-4, 6e-3, 10)),
      this.darkSteelMat
    );
    bore.position.set(-0.01, 0.07, 0);
    const pulseLed = new THREE5.Mesh(
      this.trackGeo(new THREE5.SphereGeometry(8e-3, 10, 10)),
      this.trackMat(new THREE5.MeshBasicMaterial({ color: 58879 }))
    );
    pulseLed.position.set(0, -0.046, 0.014);
    heroVape.add(geekBody, screenPanel, collar, mouthpiece, bore, pulseLed);
    heroVape.scale.setScalar(1.85);
    heroVape.visible = false;
    this.heroSmackVape = heroVape;
    this.root.add(heroVape);
  }
  buildTireSpray() {
    const count = 120;
    const geo = this.trackGeo(new THREE5.PlaneGeometry(0.42, 0.32));
    const mat = this.trackMat(
      new THREE5.MeshBasicMaterial({
        color: 7766674,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE5.DoubleSide
      })
    );
    this.sprayInst = new THREE5.InstancedMesh(geo, mat, count);
    this.sprayInst.name = "LowriderTireSpray";
    this.sprayInst.frustumCulled = false;
    const rng = seededRand2(2877);
    this.spraySlots = [];
    for (let i = 0; i < count; i++) {
      this.spraySlots.push({
        carIdx: i % 3,
        wheelSide: i % 2 === 0 ? -1 : 1,
        phase: rng(),
        spreadX: (rng() - 0.5) * 0.24,
        liftRate: 0.35 + rng() * 0.75,
        driftBack: 1.6 + rng() * 3.8,
        size: 0.65 + rng() * 1.15
      });
    }
    this.root.add(this.sprayInst);
  }
  buildRainStreaks() {
    const count = 840;
    const geo = this.trackGeo(new THREE5.PlaneGeometry(0.032, 1.45));
    const mat = this.trackMat(
      new THREE5.MeshBasicMaterial({
        color: 10135738,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE5.DoubleSide
      })
    );
    this.rainMesh = new THREE5.InstancedMesh(geo, mat, count);
    const rng = seededRand2(2899);
    this.rainData = [];
    for (let i = 0; i < count; i++) {
      this.rainData.push({
        x: (rng() - 0.5) * 36,
        y0: rng() * 18,
        z: 8 - rng() * 64,
        speed: 32 + rng() * 18
      });
    }
    this.root.add(this.rainMesh);
  }
  positionBeltBlocks(offsetZ) {
    const startZ = -BELT_LEN + 216;
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      const rawZ = i * BLOCK_LEN + offsetZ;
      const wrapped = (rawZ % BELT_LEN + BELT_LEN) % BELT_LEN;
      b.group.position.z = startZ + wrapped;
    }
  }
  onAssetsChanged(assets) {
    this.syncAssets(assets);
  }
  syncAssets(assets) {
    const pbrEntries = Object.entries(assets.pbrTextures).map(([k, v]) => ({
      key: k.toLowerCase(),
      filename: v.filename,
      texture: v.texture
    }));
    const sig = [
      assets.skyTextures.map((s) => s.filename).join(","),
      pbrEntries.map((p) => p.filename).sort().join(",")
    ].join("|");
    if (sig === this.lastAssetSig) return;
    this.lastAssetSig = sig;
    const skyHit = assets.skyTextures.find((s) => /kloofendal|storm|overcast/i.test(s.key)) ?? assets.skyTextures[0];
    if (skyHit && this.skyMat) {
      skyHit.texture.colorSpace = THREE5.SRGBColorSpace;
      skyHit.texture.needsUpdate = true;
      this.skyMat.uniforms.uSkyTex.value = skyHit.texture;
      this.skyMat.uniforms.uHasSkyTex.value = 1;
      this.lastLoadedSky = skyHit.filename;
    } else if (this.skyMat) {
      this.skyMat.uniforms.uHasSkyTex.value = 0;
      this.lastLoadedSky = null;
    }
    const prepLinearOrColor = (entry, isColor, rx, ry) => {
      if (!entry) return null;
      const t = entry.texture;
      t.colorSpace = isColor ? THREE5.SRGBColorSpace : THREE5.NoColorSpace;
      t.wrapS = THREE5.RepeatWrapping;
      t.wrapT = THREE5.RepeatWrapping;
      t.rotation = 0;
      t.repeat.set(rx, ry);
      t.anisotropy = this.maxAniso;
      t.needsUpdate = true;
      return t;
    };
    this.lastAsphaltMaps = [];
    const roadDiff = pbrEntries.find((e) => /(dark[-_ ]?asphalt|ground|road|asphalt).*?(diffuse|albedo|basecolor|color)/i.test(e.key));
    const roadNorm = pbrEntries.find((e) => /(dark[-_ ]?asphalt|ground|road|asphalt).*?(normal|_nor|_nrm)/i.test(e.key));
    const roadRough = pbrEntries.find((e) => /(dark[-_ ]?asphalt|ground|road|asphalt).*?(rough|_rgh)/i.test(e.key));
    const rdT = prepLinearOrColor(roadDiff, true, 1, 2);
    const rdN = prepLinearOrColor(roadNorm, false, 1, 2);
    const rdR = prepLinearOrColor(roadRough, false, 1, 2);
    if (rdT) {
      this.roadMat.map = rdT;
      this.lastAsphaltMaps.push(roadDiff.filename);
    }
    if (rdN) {
      this.roadMat.normalMap = rdN;
      this.lastAsphaltMaps.push(roadNorm.filename);
    }
    if (rdR) {
      this.roadMat.roughnessMap = rdR;
      this.lastAsphaltMaps.push(roadRough.filename);
    }
    this.roadMat.needsUpdate = true;
    this.lastFacadeMaps = [];
    const facA = pbrEntries.find((e) => /facade-night-glass-009.*?(diffuse|albedo|color)/i.test(e.key)) ?? pbrEntries.find((e) => /facade.*?(01|glass|night).*?(diffuse|albedo|color)/i.test(e.key));
    const facAEms = pbrEntries.find((e) => /facade-night-glass-009.*?emissive/i.test(e.key));
    const facANrm = pbrEntries.find((e) => /facade-night-glass-009.*?(normal|_nrm|_nor)/i.test(e.key));
    const facARgh = pbrEntries.find((e) => /facade-night-glass-009.*?(rough|_rgh)/i.test(e.key));
    const facB = pbrEntries.find((e) => /facade-night-litwindows-017.*?(diffuse|albedo|color)/i.test(e.key)) ?? pbrEntries.find((e) => /facade.*?(02|loft|brick|litwindows|017).*?(diffuse|albedo|color)/i.test(e.key));
    const facBEms = pbrEntries.find((e) => /facade-night-litwindows-017.*?emissive/i.test(e.key));
    const facBNrm = pbrEntries.find((e) => /facade-night-litwindows-017.*?(normal|_nrm|_nor)/i.test(e.key));
    const facBRgh = pbrEntries.find((e) => /facade-night-litwindows-017.*?(rough|_rgh)/i.test(e.key));
    if (facA && this.facadeMats[0]) {
      const faT = prepLinearOrColor(facA, true, 1, 1);
      const faE = prepLinearOrColor(facAEms, true, 1, 1);
      const faN = prepLinearOrColor(facANrm, false, 1, 1);
      const faR = prepLinearOrColor(facARgh, false, 1, 1);
      if (faT) {
        this.facadeMats[0].map = faT;
        this.lastFacadeMaps.push(facA.filename);
      }
      if (faE) {
        this.facadeMats[0].emissiveMap = faE;
        this.lastFacadeMaps.push(facAEms.filename);
      }
      if (faN) this.facadeMats[0].normalMap = faN;
      if (faR) this.facadeMats[0].roughnessMap = faR;
      this.facadeMats[0].needsUpdate = true;
    }
    if (facB && this.facadeMats[1]) {
      const fbT = prepLinearOrColor(facB, true, 1, 1);
      const fbE = prepLinearOrColor(facBEms, true, 1, 1);
      const fbN = prepLinearOrColor(facBNrm, false, 1, 1);
      const fbR = prepLinearOrColor(facBRgh, false, 1, 1);
      if (fbT) {
        this.facadeMats[1].map = fbT;
        this.lastFacadeMaps.push(facB.filename);
      }
      if (fbE) {
        this.facadeMats[1].emissiveMap = fbE;
        this.lastFacadeMaps.push(facBEms.filename);
      }
      if (fbN) this.facadeMats[1].normalMap = fbN;
      if (fbR) this.facadeMats[1].roughnessMap = fbR;
      this.facadeMats[1].needsUpdate = true;
    }
    const rainSprite = assets.spriteTextures.find((s) => /rain[-_ ]?streak/i.test(s.key));
    if (rainSprite && this.rainMesh) {
      const rm = this.rainMesh.material;
      rm.map = rainSprite.texture;
      rm.alphaTest = 0.04;
      rm.needsUpdate = true;
    }
  }
  getCrowdCount() {
    return 0;
  }
  getProofStatus() {
    let boxParts = 0;
    for (const c of this.cars) {
      c.rig.root.traverse((obj) => {
        if (obj.isMesh) {
          const geo = obj.geometry;
          if (geo && geo.type === "BoxGeometry") boxParts++;
        }
      });
    }
    const z0 = 0 * CRUISE_SPEED_MPS % BELT_LEN;
    const z24 = LOWRIDER_CYCLE_SEC * CRUISE_SPEED_MPS % BELT_LEN;
    return {
      carsCount: this.cars.length,
      boxGeometryPartsInCars: boxParts,
      crowdCount: 0,
      loadedSkyTexture: this.lastLoadedSky,
      loadedAsphaltMaps: [...this.lastAsphaltMaps],
      loadedFacadeMaps: [...this.lastFacadeMaps],
      wheelAnglesRad: [
        this.cars[0]?.rig.wheelFL.rotation.x ?? 0,
        this.cars[1]?.rig.wheelFL.rotation.x ?? 0,
        this.cars[2]?.rig.wheelFL.rotation.x ?? 0
      ],
      seamDeltaMeters: Math.abs(z0 - z24),
      computerScreenActive: false
    };
  }
  evaluateCycloneWind(cyc) {
    const a = cyc * CYCLE_OMEGA;
    return 0.42 * Math.sin(a * 11 + 0.4) + 0.34 * Math.sin(a * 17 - 0.8) + 0.22 * Math.cos(a * 29 + 1.1);
  }
  evaluateCycloneWindDerivs(cyc) {
    const a = cyc * CYCLE_OMEGA;
    const o1 = 11 * CYCLE_OMEGA;
    const o2 = 17 * CYCLE_OMEGA;
    const o3 = 29 * CYCLE_OMEGA;
    const s1 = Math.sin(a * 11 + 0.4);
    const c1 = Math.cos(a * 11 + 0.4);
    const s2 = Math.sin(a * 17 - 0.8);
    const c2 = Math.cos(a * 17 - 0.8);
    const c3 = Math.cos(a * 29 + 1.1);
    const s3 = Math.sin(a * 29 + 1.1);
    const w = 0.42 * s1 + 0.34 * s2 + 0.22 * c3;
    const dw = 0.42 * o1 * c1 + 0.34 * o2 * c2 - 0.22 * o3 * s3;
    const ddw = -0.42 * o1 * o1 * s1 - 0.34 * o2 * o2 * s2 - 0.22 * o3 * o3 * c3;
    return { w, dw, ddw };
  }
  evalCarBSplineC2(carIdx, u, fallbackX, fallbackZ) {
    const pts = this.carCtrlPts[carIdx];
    if (!pts || pts.length < 4) {
      return { x: fallbackX, z: fallbackZ, vx: 0, vz: 0, ax: 0, az: 0 };
    }
    const n = pts.length;
    const uu = (u % 1 + 1) % 1;
    const scaled = uu * n;
    const idx = Math.floor(scaled) % n;
    const s = scaled - Math.floor(scaled);
    const oms = 1 - s;
    const p0 = pts[(idx - 1 + n) % n];
    const p1 = pts[idx];
    const p2 = pts[(idx + 1) % n];
    const p3 = pts[(idx + 2) % n];
    const b0 = oms * oms * oms / 6;
    const b1 = (3 * s * s * s - 6 * s * s + 4) / 6;
    const b2 = (-3 * s * s * s + 3 * s * s + 3 * s + 1) / 6;
    const b3 = s * s * s / 6;
    const d0 = -(oms * oms) / 2;
    const d1 = (3 * s * s - 4 * s) / 2;
    const d2 = (-3 * s * s + 2 * s + 1) / 2;
    const d3 = s * s / 2;
    const dd0 = oms;
    const dd1 = 3 * s - 2;
    const dd2 = -3 * s + 1;
    const dd3 = s;
    const k1 = n / LOWRIDER_CYCLE_SEC;
    const k2 = k1 * k1;
    return {
      x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
      z: b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z,
      vx: k1 * (d0 * p0.x + d1 * p1.x + d2 * p2.x + d3 * p3.x),
      vz: k1 * (d0 * p0.z + d1 * p1.z + d2 * p2.z + d3 * p3.z),
      ax: k2 * (dd0 * p0.x + dd1 * p1.x + dd2 * p2.x + dd3 * p3.x),
      az: k2 * (dd0 * p0.z + dd1 * p1.z + dd2 * p2.z + dd3 * p3.z)
    };
  }
  getStreetSurfaceY(x) {
    const ax = Math.abs(x);
    if (ax <= 9.76) return 0;
    if (ax <= 10.14) return 0.24;
    return 0.22;
  }
  getRotatedBoxHalfY(q, hx, hy, hz) {
    const m10 = 2 * (q.x * q.y + q.w * q.z);
    const m11 = 1 - 2 * (q.x * q.x + q.z * q.z);
    const m12 = 2 * (q.y * q.z - q.w * q.x);
    return Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz;
  }
  resolveCarDebrisCollision(pos, carXs, carZs, objRadius = 0.08) {
    let hitSpinBoost = 0;
    const hw = 1.2 + objRadius;
    const hl = 2.82 + objRadius;
    for (let pass = 0; pass < 3; pass++) {
      let anyHit = false;
      for (let c = 0; c < 3; c++) {
        const cx = carXs[c];
        const cz = carZs[c];
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        if (Math.abs(dx) < hw && Math.abs(dz) < hl) {
          const cabinT = 1 - clamp01(Math.abs(dz - 0.12) / 1.45);
          const hullH = 0.96 + 0.52 * (cabinT * cabinT * (3 - 2 * cabinT)) + objRadius;
          if (pos.y < hullH + 0.08) {
            const sideSign = dx >= 0 ? 1 : -1;
            if (pass >= 1 || pos.y >= hullH * 0.42 || Math.abs(dx) < 0.84) {
              const rampZ = clamp01((dz + hl) / (2 * hl));
              const nextCabinT = 1 - clamp01(Math.abs(dz + 0.35 - 0.12) / 1.45);
              const nextHullH = 0.96 + 0.52 * (nextCabinT * nextCabinT * (3 - 2 * nextCabinT)) + objRadius;
              const roofSafe = pass >= 2 ? 1.62 + objRadius : Math.max(hullH, nextHullH) + 0.16;
              pos.y = Math.max(pos.y, roofSafe + Math.sin(rampZ * Math.PI) * 0.42);
              pos.x += sideSign * (0.24 + (hw - Math.abs(dx)) * 0.25);
              pos.z += 0.35;
            } else {
              const penX = hw - Math.abs(dx);
              pos.x = cx + sideSign * (hw + 0.18 + penX * 0.65);
              pos.y = Math.max(pos.y + 0.26 + penX * 0.22, 1.56 + objRadius);
              pos.z += 0.28;
            }
            hitSpinBoost = 1;
            anyHit = true;
          }
        }
      }
      if (!anyHit) break;
    }
    return hitSpinBoost;
  }
  evaluateCarMotion(cyc, carIdx, laneX, baseZ, _phase, wind) {
    const u = (cyc / LOWRIDER_CYCLE_SEC % 1 + 1) % 1;
    const sp = this.evalCarBSplineC2(carIdx, u, laneX, baseZ);
    const windGain = carIdx === 0 ? 0.12 : 0.1;
    const x = sp.x + wind.w * windGain;
    const z = sp.z;
    const vx = sp.vx + wind.dw * windGain;
    const vz = sp.vz;
    const ax = sp.ax + wind.ddw * windGain;
    const az = sp.az;
    return { x, z, vx, vz, ax, az, heaveHit: 0, pitchHit: 0, rollHit: 0 };
  }
  sampleCamFovMm(u) {
    const n = this.camFovKeyframes.length || 1;
    const scaled = (u % 1 + 1) % 1 * n;
    const i0 = Math.floor(scaled) % n;
    const i1 = (i0 + 1) % n;
    const frac = scaled - Math.floor(scaled);
    const s = frac * frac * (3 - 2 * frac);
    return THREE5.MathUtils.lerp(this.camFovKeyframes[i0] ?? 32, this.camFovKeyframes[i1] ?? 32, s);
  }
  update(song, _dt, assets, _cameraMode = "sequence") {
    this.syncAssets(assets);
    const t = song.time;
    const cyc = (t % LOWRIDER_CYCLE_SEC + LOWRIDER_CYCLE_SEC) % LOWRIDER_CYCLE_SEC;
    const beat = song.beatPulse;
    const windCross = this.evaluateCycloneWind(cyc);
    const offsetZ = cyc * CRUISE_SPEED_MPS;
    this.positionBeltBlocks(offsetZ);
    this.roadCascadeUniform.value = offsetZ;
    for (let b = 0; b < this.blocks.length; b++) {
      const blk = this.blocks[b];
      const baseZ = blk.group.position.z;
      for (let k = 0; k < blk.beaconSprites.length; k++) {
        const sp = blk.beaconSprites[k];
        const worldZ = baseZ + sp.localZ;
        const cascadeWave = 0.5 + 0.5 * Math.sin(worldZ * 0.24 - t * 9.5 + sp.phase * 0.4);
        const pulse = 0.22 + 0.55 * Math.pow(cascadeWave, 2.4) + 0.1 * beat;
        sp.mat.opacity = clamp01(pulse * 0.36);
        const sc = 0.85 + 0.65 * clamp01(cascadeWave);
        sp.sprite.scale.set(sc, sc, 1);
      }
    }
    for (let i = 0; i < this.sweepingRedLights.length; i++) {
      const sr = this.sweepingRedLights[i];
      const sweepZ = -28 + ((t * 28 + sr.phase * 36) % 38 + 38) % 38;
      sr.light.position.set(sr.sideX, i === 2 ? 4.2 : 2.1, sweepZ);
      sr.light.intensity = (i === 2 ? 2.8 : 4.2) + beat * 1.6;
    }
    if (this.skyMat) this.skyMat.uniforms.uTime.value = t;
    for (let i = 0; i < this.funnelMats.length; i++) {
      this.funnelMats[i].uniforms.uTime.value = t;
    }
    if (this.debrisInst) {
      for (let i = 0; i < this.debrisSlots.length; i++) {
        const d = this.debrisSlots[i];
        const hU = ((d.heightBase + t * d.riseSpeed) % 1 + 1) % 1;
        const y = 3 + hU * 116;
        const coneR = d.radiusBase * (0.28 + 1.15 * Math.pow(hU, 1.35));
        const theta = d.angleOffset + t * d.angSpeed + (1 - hU) * 3.5;
        this._tmpPos.set(Math.cos(theta) * coneR, y, Math.sin(theta) * coneR);
        this._tmpEuler.set(t * d.tumbleX, t * d.tumbleY, theta);
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const fadeScale = Math.sin(hU * Math.PI);
        this._tmpScale.set(d.scaleX * fadeScale, d.scaleY * fadeScale, d.scaleZ * fadeScale);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.debrisInst.setMatrixAt(i, this._tmpMat);
      }
      this.debrisInst.instanceMatrix.needsUpdate = true;
    }
    const distance = t * CRUISE_SPEED_MPS;
    const windDerivs = this.evaluateCycloneWindDerivs(cyc);
    let heroX = 0;
    let heroHeave = 0;
    const catchScores = [0, 0, 0];
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const mNow = this.evaluateCarMotion(cyc, i, c.laneX, c.baseZ, c.phase, windDerivs);
      const { vx, ax, vz, az } = mNow;
      const slipFactor = THREE5.MathUtils.clamp(vx * 0.036 + ax * 8e-3, -0.11, 0.11);
      const yawRad = THREE5.MathUtils.clamp(-Math.atan2(vx, CRUISE_SPEED_MPS * 0.3) - slipFactor * 0.65, -0.16, 0.16);
      const steerAngleRad = THREE5.MathUtils.clamp(
        ax * 0.024 + vx * 0.036 + slipFactor * 1.15 - windCross * 0.032,
        -0.3,
        0.3
      );
      const brakeAmount = THREE5.MathUtils.clamp(0.06 + Math.max(0, az * 0.22) + Math.max(0, -vz * 0.05), 0.04, 1);
      catchScores[i] = -vz * 0.6 - mNow.z * 0.32;
      this._tmpCarXs[i] = mNow.x;
      this._tmpCarZs[i] = mNow.z;
      if (i === 0) {
        heroX = mNow.x;
        heroHeave = 0;
      }
      c.rig.root.position.set(mNow.x, 0, mNow.z);
      c.rig.updateVisuals({
        speedMps: CRUISE_SPEED_MPS - vz,
        distanceTraveled: distance - (mNow.z - c.baseZ),
        steerAngleRad,
        brakeAmount,
        heave: 0,
        pitchRad: 0,
        rollRad: 0,
        yawRad,
        windCross,
        headlightsOn: true,
        underglowBoost: 0.26 + beat * 0.26
      });
    }
    const maxCS = Math.max(catchScores[0], catchScores[1], catchScores[2]);
    let wSum = 0;
    let catcherX = 0;
    let catcherZ = 0;
    for (let i = 0; i < 3; i++) {
      const w = Math.exp(THREE5.MathUtils.clamp((catchScores[i] - maxCS) * 0.28, -6, 0));
      wSum += w;
      catcherX += this._tmpCarXs[i] * w;
      catcherZ += this._tmpCarZs[i] * w;
    }
    catcherX /= wSum;
    catcherZ /= wSum;
    if (this.streetDebrisInst) {
      const zSpan = 82;
      for (let i = 0; i < this.streetDebrisSlots.length; i++) {
        const d = this.streetDebrisSlots[i];
        const travel = (d.z0 + t * CRUISE_SPEED_MPS * d.speedMult) % zSpan;
        const pz = -68 + (travel + zSpan) % zSpan;
        const px = ((d.x0 + windCross * d.windSensitivity * 2.6 + Math.sin(t * 2.4 + d.bobPhase) * 0.7 + 10.5) % 21 + 21) % 21 - 10.5;
        const py = d.y0 + Math.abs(Math.sin(t * 5.2 + d.bobPhase)) * d.bobAmp + Math.abs(windCross) * 0.38;
        this._tmpPos.set(px, py, pz);
        const maxHalf = Math.max(0.23 * d.scaleX, 0.17 * d.scaleZ);
        const hitSpin = this.resolveCarDebrisCollision(this._tmpPos, this._tmpCarXs, this._tmpCarZs, maxHalf * 0.55);
        const spinMult = 1 + hitSpin * 1.95;
        this._tmpEuler.set(t * d.tumbleX * spinMult, t * d.tumbleY * spinMult, t * d.tumbleZ * spinMult);
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const halfY = this.getRotatedBoxHalfY(this._tmpQuat, 0.23 * d.scaleX, 0.02 * d.scaleY, 0.17 * d.scaleZ);
        this._tmpPos.y = Math.max(this._tmpPos.y, this.getStreetSurfaceY(this._tmpPos.x) + halfY + 8e-3);
        this._tmpScale.set(d.scaleX, d.scaleY, d.scaleZ);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.streetDebrisInst.setMatrixAt(i, this._tmpMat);
      }
      this.streetDebrisInst.instanceMatrix.needsUpdate = true;
    }
    if (this.cashStacksInst) {
      const G = 12.8;
      for (let i = 0; i < this.cashStackSlots.length; i++) {
        const d = this.cashStackSlots[i];
        const fallU = ((d.fallPhase + t / d.fallPeriod) % 1 + 1) % 1;
        const localT = fallU * d.fallPeriod;
        const restY = 0.039 * d.scale;
        const estX = d.x0 + windCross * d.windMult * 1.4;
        const floorY = this.getStreetSurfaceY(estX) + restY;
        const dropH = Math.max(2, d.startY - floorY);
        const tHit = Math.sqrt(2 * dropH / G);
        let py = floorY;
        let rotDamp = 1;
        let slipDragZ = 0;
        let settled = false;
        if (localT < tHit) {
          py = d.startY - 0.5 * G * localT * localT;
        } else {
          let bt = localT - tHit;
          slipDragZ = bt * (11.5 + d.restitution * 9);
          let vB = Math.sqrt(2 * G * dropH) * d.restitution;
          let bounced = false;
          for (let b = 0; b < 3; b++) {
            const tb = 2 * vB / G;
            if (bt < tb) {
              py = floorY + vB * bt - 0.5 * G * bt * bt;
              rotDamp = Math.pow(0.42, b + 1);
              bounced = true;
              break;
            }
            bt -= tb;
            vB *= d.restitution * 0.85;
          }
          if (!bounced) {
            py = floorY;
            rotDamp = 0;
            settled = true;
          }
        }
        const pz = d.z0 + fallU * (d.driftZ * 0.45) + slipDragZ;
        const px = d.x0 + windCross * d.windMult * (0.35 + Math.min(1, localT / tHit) * 2.2);
        this._tmpPos.set(px, py, pz);
        const hitSpin = this.resolveCarDebrisCollision(this._tmpPos, this._tmpCarXs, this._tmpCarZs, 0.11 * d.scale);
        const spinFactor = rotDamp + hitSpin * 1.85;
        const airTilt = settled && hitSpin === 0 ? 0 : rotDamp;
        this._tmpEuler.set(
          t * d.spinX * airTilt + (hitSpin > 0 ? t * d.spinX * 1.4 : 0),
          t * d.spinY * (0.35 + spinFactor * 0.65),
          t * d.spinZ * airTilt + (hitSpin > 0 ? t * d.spinZ * 1.4 : 0)
        );
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const halfY = this.getRotatedBoxHalfY(this._tmpQuat, 0.11 * d.scale, 0.039 * d.scale, 0.0525 * d.scale);
        this._tmpPos.y = Math.max(this._tmpPos.y, this.getStreetSurfaceY(this._tmpPos.x) + halfY + 4e-3);
        this._tmpScale.setScalar(d.scale);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.cashStacksInst.setMatrixAt(i, this._tmpMat);
      }
      this.cashStacksInst.instanceMatrix.needsUpdate = true;
    }
    if (this.cashBillsInst) {
      for (let i = 0; i < this.cashBillSlots.length; i++) {
        const b = this.cashBillSlots[i];
        const fallU = ((b.fallPhase + t / b.fallPeriod) % 1 + 1) % 1;
        const flAng = t * b.flutterFreq + b.fallPhase * 6.283;
        const aeroLift = 0.42 + 0.58 * Math.abs(Math.sin(flAng));
        const rawY = b.startY * (1 - Math.pow(fallU, 0.85)) + Math.sin(flAng * 1.3) * 0.42 * aeroLift;
        const px = b.x0 + Math.sin(flAng * 0.72) * b.flutterAmp * 1.25 + Math.cos(flAng * 0.35) * 0.55 + windCross * fallU * 3.5;
        const baseFloor = this.getStreetSurfaceY(px) + 0.1 * b.scale;
        const py = rawY > baseFloor ? rawY : baseFloor + Math.abs(Math.sin((baseFloor - rawY) * 4.2 + b.fallPhase * 9)) * 0.85;
        const wakeBoost = rawY < baseFloor + 0.35 ? (baseFloor + 0.35 - rawY) * 16 : 0;
        const pz = b.z0 + fallU * b.driftZ + wakeBoost;
        this._tmpPos.set(px, py, pz);
        const hitSpin = this.resolveCarDebrisCollision(this._tmpPos, this._tmpCarXs, this._tmpCarZs, 0.09 * b.scale);
        this._tmpEuler.set(
          Math.sin(flAng) * 1.25 + hitSpin * 1.6,
          t * b.spinY * (1 + hitSpin * 1.6),
          Math.cos(flAng * 0.92) * 0.95
        );
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const halfY = this.getRotatedBoxHalfY(this._tmpQuat, 0.1 * b.scale, 0.0475 * b.scale, 2e-3 * b.scale);
        this._tmpPos.y = Math.max(this._tmpPos.y, this.getStreetSurfaceY(this._tmpPos.x) + halfY + 8e-3);
        this._tmpScale.setScalar(b.scale);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.cashBillsInst.setMatrixAt(i, this._tmpMat);
      }
      this.cashBillsInst.instanceMatrix.needsUpdate = true;
    }
    if (this.skyDebrisInst) {
      const GD = 13.4;
      for (let i = 0; i < this.skyDebrisSlots.length; i++) {
        const d = this.skyDebrisSlots[i];
        const fallU = ((d.fallPhase + t / d.fallPeriod) % 1 + 1) % 1;
        const localT = fallU * d.fallPeriod;
        const restY = 0.0225 * d.sy;
        const estX = d.x0 + windCross * d.windMult * 1.5;
        const floorY = this.getStreetSurfaceY(estX) + restY;
        const dropH = Math.max(2, d.startY - floorY);
        const tHit = Math.sqrt(2 * dropH / GD);
        let py = floorY;
        let rotDamp = 1;
        let slipDragZ = 0;
        let settled = false;
        if (localT < tHit) {
          py = d.startY - 0.5 * GD * localT * localT;
        } else {
          let bt = localT - tHit;
          slipDragZ = bt * (14 + d.restitution * 10);
          let vB = Math.sqrt(2 * GD * dropH) * d.restitution;
          let bounced = false;
          for (let b = 0; b < 3; b++) {
            const tb = 2 * vB / GD;
            if (bt < tb) {
              py = floorY + vB * bt - 0.5 * GD * bt * bt;
              rotDamp = Math.pow(0.45, b + 1);
              bounced = true;
              break;
            }
            bt -= tb;
            vB *= d.restitution * 0.82;
          }
          if (!bounced) {
            py = floorY;
            rotDamp = 0;
            settled = true;
          }
        }
        const pz = d.z0 + fallU * (d.driftZ * 0.5) + slipDragZ;
        const px = d.x0 + windCross * d.windMult * (0.35 + Math.min(1, localT / tHit) * 2.5);
        this._tmpPos.set(px, py, pz);
        const maxHalf = Math.max(0.275 * d.sx, 0.18 * d.sz);
        const hitSpin = this.resolveCarDebrisCollision(this._tmpPos, this._tmpCarXs, this._tmpCarZs, maxHalf * 0.6);
        const airTilt = settled && hitSpin === 0 ? 0 : rotDamp;
        this._tmpEuler.set(
          t * d.spinX * (airTilt + hitSpin * 1.6),
          t * d.spinY * (0.4 + (rotDamp + hitSpin * 1.6) * 0.6),
          t * d.spinZ * (airTilt + hitSpin * 1.6)
        );
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const halfY = this.getRotatedBoxHalfY(this._tmpQuat, 0.275 * d.sx, 0.0225 * d.sy, 0.18 * d.sz);
        this._tmpPos.y = Math.max(this._tmpPos.y, this.getStreetSurfaceY(this._tmpPos.x) + halfY + 6e-3);
        this._tmpScale.set(d.sx, d.sy, d.sz);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.skyDebrisInst.setMatrixAt(i, this._tmpMat);
      }
      this.skyDebrisInst.instanceMatrix.needsUpdate = true;
    }
    if (this.vapesInst) {
      const GV = 12.2;
      for (let i = 0; i < this.vapeSlots.length; i++) {
        const v = this.vapeSlots[i];
        const fallU = ((v.fallPhase + t / v.fallPeriod) % 1 + 1) % 1;
        const localT = fallU * v.fallPeriod;
        const flatRestY = 0.016 * v.scale;
        const estX = v.x0 + windCross * v.windMult * 1.4;
        const floorY = this.getStreetSurfaceY(estX) + flatRestY;
        const dropH = Math.max(2, v.startY - floorY);
        const tHit = Math.sqrt(2 * dropH / GV);
        let py = floorY;
        let rotDamp = 1;
        let slipDragZ = 0;
        let settled = false;
        if (localT < tHit) {
          py = v.startY - 0.5 * GV * localT * localT;
        } else {
          let bt = localT - tHit;
          slipDragZ = bt * (11 + v.restitution * 7.5);
          let vB = Math.sqrt(2 * GV * dropH) * v.restitution;
          let bounced = false;
          for (let b = 0; b < 2; b++) {
            const tb = 2 * vB / GV;
            if (bt < tb) {
              py = floorY + vB * bt - 0.5 * GV * bt * bt;
              rotDamp = Math.pow(0.45, b + 1);
              bounced = true;
              break;
            }
            bt -= tb;
            vB *= v.restitution * 0.8;
          }
          if (!bounced) {
            py = floorY;
            rotDamp = 0;
            settled = true;
          }
        }
        const pz = v.z0 + fallU * (v.driftZ * 0.55) + slipDragZ;
        const px = v.x0 + windCross * v.windMult * (0.35 + Math.min(1, localT / tHit) * 2.4);
        this._tmpPos.set(px, py, pz);
        const hitSpin = this.resolveCarDebrisCollision(this._tmpPos, this._tmpCarXs, this._tmpCarZs, 0.045 * v.scale);
        if (settled && hitSpin === 0) {
          this._tmpEuler.set(Math.PI * 0.5, 0, t * v.spinY * 0.25);
        } else {
          const spinMult = rotDamp + hitSpin * 2;
          this._tmpEuler.set(t * v.spinX * spinMult, t * v.spinY * (0.4 + spinMult * 0.6), t * v.spinZ * spinMult);
        }
        this._tmpQuat.setFromEuler(this._tmpEuler);
        const halfY = this.getRotatedBoxHalfY(this._tmpQuat, 0.026 * v.scale, 0.045 * v.scale, 0.016 * v.scale);
        this._tmpPos.y = Math.max(this._tmpPos.y, this.getStreetSurfaceY(this._tmpPos.x) + halfY + 4e-3);
        this._tmpScale.setScalar(v.scale);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.vapesInst.setMatrixAt(i, this._tmpMat);
      }
      this.vapesInst.instanceMatrix.needsUpdate = true;
    }
    if (this.sprayInst) {
      for (let i = 0; i < this.spraySlots.length; i++) {
        const s = this.spraySlots[i];
        const car = this.cars[s.carIdx];
        const life = ((s.phase + t * 3.8) % 1 + 1) % 1;
        const wx = car.rig.root.position.x + s.wheelSide * 0.91 + s.spreadX * (0.4 + life * 1.5) + windCross * life * 0.65;
        const sc = s.size * (0.45 + life * 1.7) * (1 - life * 0.68);
        const wy = Math.max(0.08 + life * s.liftRate * 1.15, sc * 0.165);
        const wz = car.rig.root.position.z + 1.55 + life * (s.driftBack + 1.2);
        this._tmpPos.set(wx, wy, wz);
        this._tmpQuat.identity();
        this._tmpScale.setScalar(Math.max(0.01, sc));
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.sprayInst.setMatrixAt(i, this._tmpMat);
      }
      this.sprayInst.instanceMatrix.needsUpdate = true;
    }
    if (this.rainMesh) {
      const windTiltZ = -0.56;
      const windTiltX = -windCross * 0.18;
      this._tmpEuler.set(windTiltZ, 0, windTiltX);
      this._tmpQuat.setFromEuler(this._tmpEuler);
      for (let i = 0; i < this.rainData.length; i++) {
        const r = this.rainData[i];
        const py = 18 - (r.y0 + t * (r.speed * 1.35)) % 18;
        const px = ((r.x + windCross * t * 2.2 + 18) % 36 + 36) % 36 - 18;
        const pz = 8 - ((8 - r.z + t * 58) % 64 + 64) % 64;
        this._tmpPos.set(px, py, pz);
        this._tmpScale.setScalar(1);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.rainMesh.setMatrixAt(i, this._tmpMat);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
    let currentMm = 32;
    if (this.camRef && this.camPosCurve && this.camLookCurve) {
      const u = cyc / LOWRIDER_CYCLE_SEC;
      const rad = u * Math.PI * 2;
      this.camPosCurve.getPoint(u, this._tmpCamPos);
      this.camLookCurve.getPoint(u, this._tmpCamLook);
      const shakeAmp = 0.95 + 0.35 * Math.sin(rad * 29 + 0.6) + 0.25 * Math.cos(rad * 53 - 0.4) + 0.3 * Math.min(1.4, Math.abs(windCross));
      const wobbleX = 0.028 * Math.sin(rad * 24 + 0.2) + 0.018 * Math.cos(rad * 43 - 0.9) + windCross * 0.024;
      const wobbleY = 0.02 * Math.cos(rad * 31 - 0.4) + 0.014 * Math.sin(rad * 57 + 1.3);
      const wobbleRoll = 0.014 * Math.sin(rad * 21 + 0.5) + 9e-3 * Math.cos(rad * 38 - 1.1) + windCross * 8e-3;
      let shakeX = wobbleX + (0.018 * Math.sin(rad * 113 + 0.3) + 0.012 * Math.cos(rad * 197 + 1.4) + 7e-3 * Math.sin(rad * 311 - 0.7)) * shakeAmp;
      let shakeY = wobbleY + (0.015 * Math.cos(rad * 139 - 0.5) + 0.01 * Math.sin(rad * 233 + 0.9) + 6e-3 * Math.cos(rad * 359 + 1.8)) * shakeAmp;
      let shakeRoll = wobbleRoll + (6e-3 * Math.sin(rad * 89 + 1.1) + 4e-3 * Math.cos(rad * 167 - 0.8)) * shakeAmp;
      const SMACK_T = 47.15;
      const dtSmack = cyc - SMACK_T;
      if (dtSmack >= 0 && dtSmack < 0.38) {
        const joltEnv = Math.exp(-dtSmack * 12.5);
        shakeX += Math.sin(dtSmack * 72) * 0.088 * joltEnv;
        shakeY += Math.cos(dtSmack * 60) * 0.07 * joltEnv;
        shakeRoll += Math.sin(dtSmack * 48) * 0.042 * joltEnv;
      }
      const camY = Math.max(0.34, this._tmpCamPos.y + shakeY);
      const centerTrackWeight = Math.max(0, 1 - Math.abs(this._tmpCamPos.x) / 6);
      const heroTrackX = heroX * 0.12 * centerTrackWeight;
      this.camRef.position.set(
        this._tmpCamPos.x + heroTrackX + shakeX,
        camY,
        this._tmpCamPos.z
      );
      const aimFloatX = 0.045 * Math.sin(rad * 27 + 1.2) + 0.024 * Math.cos(rad * 51 - 0.3);
      const aimFloatY = 0.03 * Math.cos(rad * 33 - 0.7) + 0.016 * Math.sin(rad * 61 + 0.9);
      const aimX = THREE5.MathUtils.lerp(this._tmpCamLook.x, catcherX, 0.22) + heroTrackX + shakeX * 0.35 + aimFloatX;
      const aimZ = THREE5.MathUtils.lerp(this._tmpCamLook.z, catcherZ, 0.22);
      const aimY = Math.max(
        camY * 0.94 + 0.28,
        this._tmpCamLook.y + heroHeave * 0.2 + shakeY * 0.35 + aimFloatY
      );
      this.camRef.lookAt(aimX, aimY, aimZ);
      this.camRef.rotateZ(shakeRoll);
      currentMm = this.sampleCamFovMm(u);
      this.camRef.fov = focalMmToFovDeg(currentMm);
      this.camRef.updateProjectionMatrix();
      if (this.heroSmackVape) {
        if (cyc >= 45.95 && cyc <= 48.35) {
          this.heroSmackVape.visible = true;
          this.camRef.getWorldDirection(this._tmpCamFwd);
          this._tmpCamRight.crossVectors(this._tmpCamFwd, this.camRef.up).normalize();
          this._tmpCamUp.crossVectors(this._tmpCamRight, this._tmpCamFwd).normalize();
          if (cyc < SMACK_T) {
            const p = (cyc - 45.95) / (SMACK_T - 45.95);
            const easeP = p * p;
            const fwdDist = THREE5.MathUtils.lerp(10.5, 0.3, easeP);
            const rx = THREE5.MathUtils.lerp(1.5, 0, easeP);
            const ry = THREE5.MathUtils.lerp(0.95, 0, easeP);
            this.heroSmackVape.position.copy(this.camRef.position).addScaledVector(this._tmpCamFwd, fwdDist).addScaledVector(this._tmpCamRight, rx).addScaledVector(this._tmpCamUp, ry);
            this.heroSmackVape.rotation.set(
              (1 - easeP) * 10.5 + 0.12,
              (1 - easeP) * 12.6 + 0.18,
              (1 - easeP) * 8.4 + 0.35
            );
          } else {
            const r = (cyc - SMACK_T) / (48.35 - SMACK_T);
            const fwdDist = 0.3 + r * 2.6;
            const rx = -r * 1.95;
            const ry = Math.sin(r * Math.PI * 0.7) * 0.6 - r * 0.38;
            this.heroSmackVape.position.copy(this.camRef.position).addScaledVector(this._tmpCamFwd, fwdDist).addScaledVector(this._tmpCamRight, rx).addScaledVector(this._tmpCamUp, ry);
            this.heroSmackVape.rotation.set(
              0.12 - r * 26,
              0.18 + r * 22,
              0.35 - r * 28
            );
          }
        } else {
          this.heroSmackVape.visible = false;
        }
      }
      const nF = this.camFocusCarKeyframes.length || 1;
      const scaledF = (u % 1 + 1) % 1 * nF;
      const fi0 = Math.floor(scaledF) % nF;
      const fi1 = (fi0 + 1) % nF;
      const fFrac = scaledF - Math.floor(scaledF);
      const fSmooth = fFrac * fFrac * (3 - 2 * fFrac);
      const c0 = this.cars[this.camFocusCarKeyframes[fi0] ?? 0]?.rig.root.position;
      const c1 = this.cars[this.camFocusCarKeyframes[fi1] ?? 0]?.rig.root.position;
      if (c0 && c1) {
        this._tmpFocusTarget.lerpVectors(c0, c1, fSmooth);
        this._tmpFocusTarget.y += 0.72;
        this.smoothFocusDist = Math.max(1.8, this.camRef.position.distanceTo(this._tmpFocusTarget));
      }
    }
    const subtleAperture = THREE5.MathUtils.clamp(0.46 + (currentMm - 22) / 38 * 0.2, 0.46, 0.66);
    return {
      cameraOverride: true,
      focusDistance: this.smoothFocusDist,
      aperture: subtleAperture,
      exposure: 0.98,
      starburstBoost: 0
    };
  }
  trackGeo(g) {
    this.disposableGeos.push(g);
    return g;
  }
  trackMat(m) {
    this.disposableMats.push(m);
    return m;
  }
  dispose() {
    this.disposed = true;
    if (this.camRef) {
      this.camRef.far = this.origCamFar;
      this.camRef.updateProjectionMatrix();
    }
    for (const c of this.cars) c.rig.dispose();
    this.textures?.dispose();
    this.scene.remove(this.root);
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTexs) t.dispose();
  }
};
export {
  LOWRIDER_CYCLE_SEC,
  LowriderBrollSimulation
};
