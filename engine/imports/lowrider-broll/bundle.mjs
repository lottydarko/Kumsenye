// imports/lowrider-broll/scene28LowriderBroll.ts
import * as THREE3 from "three";

// imports/lowrider-broll/songMap.ts
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// imports/lowrider-broll/cinematicDirector.ts
function focalMmToFovDeg(mm) {
  return 2 * Math.atan(12 / mm) * 180 / Math.PI;
}

// imports/lowrider-broll/lowriderTextures.ts
import * as THREE from "three";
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
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = maxAniso;
  const roughness = new THREE.CanvasTexture(rcv);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(1, 2);
  roughness.anisotropy = maxAniso;
  const normal = new THREE.CanvasTexture(ncv);
  normal.colorSpace = THREE.NoColorSpace;
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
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
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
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
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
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
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(ecv);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAniso;
  const roughnessMap = new THREE.CanvasTexture(rcv);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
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
  const computerScreen = new THREE.CanvasTexture(computerScreenCanvas);
  computerScreen.colorSpace = THREE.SRGBColorSpace;
  computerScreen.anisotropy = maxAniso;
  computerScreen.minFilter = THREE.LinearMipmapLinearFilter;
  computerScreen.magFilter = THREE.LinearFilter;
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

// imports/lowrider-broll/lowriderCarModel.ts
import * as THREE2 from "three";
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
  const t = THREE2.MathUtils.clamp((z - pts[i1][0]) / span, 0, 1);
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
    [-2.58, 0.72],
    [-2.42, 0.9],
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
    [2.44, 0.92],
    [2.56, 0.76]
  ];
  const beltYpts = [
    [-2.58, 0.56],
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
    [2.56, 0.68]
  ];
  const centerTopYPts = [
    [-2.58, 0.55],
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
    [2.56, 0.68]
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
    zCoords.push(THREE2.MathUtils.lerp(-2.58, 2.56, u));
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
    const archBlend = THREE2.MathUtils.clamp(archHeight / 0.42, 0, 1);
    const rockerBase = 0.145 + (z < -2.28 ? (-2.28 - z) * 0.45 : 0) + (z > 2.3 ? (z - 2.3) * 0.35 : 0);
    const sideBottomY = Math.max(rockerBase, 0.345 + archHeight * 0.92 - (1 - archBlend) * 0.2);
    const endPinch = z < -2.46 ? Math.sqrt(Math.max(0.08, 1 - Math.pow((-2.46 - z) / 0.14, 2))) : z > 2.44 ? Math.sqrt(Math.max(0.08, 1 - Math.pow((z - 2.44) / 0.14, 2))) : 1;
    const halfProfile = [
      [0, rockerBase],
      [hw * 0.62 * endPinch, rockerBase + 0.01],
      [hw * 0.88 * endPinch, sideBottomY],
      [hw * 0.96 * endPinch, THREE2.MathUtils.lerp(sideBottomY, yBelt, 0.34)],
      [hw * 1 * endPinch, THREE2.MathUtils.lerp(sideBottomY, yBelt, 0.72)],
      // flared fender cheek
      [hw * 0.975 * endPinch, yBelt],
      // crisp shoulder crease
      [THREE2.MathUtils.lerp(hw * 0.92, rhw, 0.35) * endPinch, THREE2.MathUtils.lerp(yBelt, yTop, 0.32)],
      [rhw * endPinch, THREE2.MathUtils.lerp(yBelt, yTop, 0.84)],
      [rhw * 0.64 * endPinch, THREE2.MathUtils.lerp(yBelt, yTop, 0.96)],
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
  const geo = new THREE2.BufferGeometry();
  geo.setAttribute("position", new THREE2.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE2.Float32BufferAttribute(uvs, 2));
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
      [-THREE2.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE2.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
      [-s.hwTop, s.yTop - 0.015],
      [-s.hwTop * 0.5, s.yTop],
      [0, s.yTop + 8e-3],
      [s.hwTop * 0.5, s.yTop],
      [s.hwTop, s.yTop - 0.015],
      [THREE2.MathUtils.lerp(s.hwBot, s.hwTop, 0.55), THREE2.MathUtils.lerp(s.yBot, s.yTop, 0.54)],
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
  const geo = new THREE2.BufferGeometry();
  geo.setAttribute("position", new THREE2.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE2.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
function buildWrapBumperGeo(isRear) {
  const zTip = isRear ? 2.615 : -2.635;
  const zCorner = isRear ? 2.48 : -2.51;
  const zWrap = isRear ? 2.24 : -2.26;
  const curve = new THREE2.CatmullRomCurve3([
    new THREE2.Vector3(-0.96, 0.34, zWrap),
    new THREE2.Vector3(-0.92, 0.34, zCorner),
    new THREE2.Vector3(-0.48, 0.33, zTip),
    new THREE2.Vector3(0, 0.33, isRear ? 2.63 : -2.65),
    new THREE2.Vector3(0.48, 0.33, zTip),
    new THREE2.Vector3(0.92, 0.34, zCorner),
    new THREE2.Vector3(0.96, 0.34, zWrap)
  ]);
  const geo = new THREE2.TubeGeometry(curve, 36, 0.058, 14, false);
  geo.scale(1, 1.38, 1);
  return geo;
}
function buildTireGeo() {
  const rOut = TIRE_RADIUS;
  const rRim = 0.228;
  const hw = 0.128;
  const pts = [
    new THREE2.Vector2(rRim, -hw * 0.88),
    new THREE2.Vector2(rRim + 0.04, -hw * 0.96),
    new THREE2.Vector2(rOut - 0.045, -hw * 1.02),
    new THREE2.Vector2(rOut - 0.012, -hw * 0.84),
    new THREE2.Vector2(rOut, -hw * 0.56),
    new THREE2.Vector2(rOut, hw * 0.56),
    new THREE2.Vector2(rOut - 0.012, hw * 0.84),
    new THREE2.Vector2(rOut - 0.045, hw * 1.02),
    new THREE2.Vector2(rRim + 0.04, hw * 0.96),
    new THREE2.Vector2(rRim, hw * 0.88)
  ];
  const geo = new THREE2.LatheGeometry(pts, 40);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildDeepDishRimGeo() {
  const rRim = 0.232;
  const hw = 0.115;
  const pts = [
    new THREE2.Vector2(0.055, -0.02),
    new THREE2.Vector2(0.14, -0.045),
    new THREE2.Vector2(0.185, 0.015),
    new THREE2.Vector2(rRim - 0.012, hw * 0.88),
    new THREE2.Vector2(rRim + 4e-3, hw * 0.94),
    new THREE2.Vector2(rRim + 4e-3, hw * 0.65),
    new THREE2.Vector2(rRim - 0.022, -hw * 0.82),
    new THREE2.Vector2(0.06, -hw * 0.82)
  ];
  const geo = new THREE2.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}
function buildSeatShellGeo() {
  const shape = new THREE2.Shape();
  shape.moveTo(-0.22, 0);
  shape.quadraticCurveTo(-0.24, 0.12, -0.18, 0.18);
  shape.lineTo(-0.15, 0.62);
  shape.quadraticCurveTo(-0.12, 0.74, 0, 0.74);
  shape.quadraticCurveTo(0.12, 0.74, 0.15, 0.62);
  shape.lineTo(0.18, 0.18);
  shape.quadraticCurveTo(0.24, 0.12, 0.22, 0);
  shape.closePath();
  return new THREE2.ExtrudeGeometry(shape, {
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
    new THREE2.MeshPhysicalMaterial({
      color: paintCfg.color,
      metalness: paintCfg.metalness,
      roughness: paintCfg.roughness,
      clearcoat: paintCfg.clearcoat,
      clearcoatRoughness: Math.max(0.02, paintCfg.clearcoatRoughness * 0.85),
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE2.Vector2(0.36, 0.36),
      envMapIntensity: 2.15,
      // Body panels are SOLID — never transparent, always depth-writing.
      // DoubleSide so the open nose/tail rings of the lofted shell read as a
      // closed solid hull from every angle instead of showing through.
      transparent: false,
      opacity: 1,
      depthWrite: true,
      side: THREE2.DoubleSide
    })
  );
  const chromeMat = trackM(
    new THREE2.MeshPhysicalMaterial({
      color: 15133682,
      metalness: 1,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.35
    })
  );
  const darkTrimMat = trackM(
    new THREE2.MeshStandardMaterial({
      color: 723984,
      metalness: 0.35,
      roughness: 0.58,
      envMapIntensity: 0.85
    })
  );
  const glassMat = trackM(
    new THREE2.MeshPhysicalMaterial({
      color: 329482,
      metalness: 0.18,
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      clearcoatNormalMap: tex.rainBeadNormal,
      clearcoatNormalScale: new THREE2.Vector2(0.42, 0.42),
      ior: 1.52,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 2.4
    })
  );
  const tireMat = trackM(
    new THREE2.MeshStandardMaterial({
      color: 1711136,
      bumpMap: tex.tireTreadBump,
      bumpScale: 0.018,
      roughness: 0.82,
      metalness: 0.05
    })
  );
  const sidewallMat = trackM(
    new THREE2.MeshStandardMaterial({
      map: wheelStyle === "wire-whitewall" ? tex.tireWhitewallAlbedo : tex.tireBlackwallAlbedo,
      roughness: 0.72,
      metalness: 0.06
    })
  );
  const rotorMat = trackM(
    new THREE2.MeshStandardMaterial({
      map: tex.brakeDiscMap,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.4
    })
  );
  const caliperMat = trackM(
    new THREE2.MeshPhysicalMaterial({
      color: paintCfg.rimAccent,
      roughness: 0.28,
      metalness: 0.4,
      clearcoat: 0.9
    })
  );
  const headlightMat = trackM(
    new THREE2.MeshStandardMaterial({
      color: 16775404,
      emissive: new THREE2.Color(16773588),
      emissiveIntensity: 3.4,
      roughness: 0.1
    })
  );
  const taillightMat = trackM(
    new THREE2.MeshStandardMaterial({
      color: 6423820,
      emissive: new THREE2.Color(13634844),
      emissiveIntensity: 2.4,
      roughness: 0.16
    })
  );
  const underglowMat = trackM(
    new THREE2.MeshBasicMaterial({
      color: 9373716,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    })
  );
  const root = new THREE2.Group();
  root.name = `HeroLowrider_${variant}`;
  const bodyTilt = new THREE2.Group();
  bodyTilt.name = "LowriderBodyTilt";
  root.add(bodyTilt);
  const bodyGeo = trackG(buildSculptedBodyShellGeo());
  const bodyMesh = new THREE2.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.name = "SculptedLowriderShell";
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);
  const chassisPanGeo = trackG(new THREE2.CylinderGeometry(0.84, 0.88, 4.45, 18));
  chassisPanGeo.rotateX(Math.PI * 0.5);
  chassisPanGeo.scale(1, 0.08, 1);
  const chassisPan = new THREE2.Mesh(chassisPanGeo, darkTrimMat);
  chassisPan.position.set(0, 0.22, 0);
  bodyTilt.add(chassisPan);
  const glassGeo = trackG(buildSculptedGlassCanopyGeo());
  const glassMesh = new THREE2.Mesh(glassGeo, glassMat);
  glassMesh.name = "LowriderGreenhouseGlass";
  bodyTilt.add(glassMesh);
  for (const side of [-1, 1]) {
    const pillarCurve = new THREE2.CatmullRomCurve3([
      new THREE2.Vector3(side * 0.72, 0.85, -0.84),
      new THREE2.Vector3(side * 0.61, 1.12, -0.34),
      new THREE2.Vector3(side * 0.59, 1.245, 0.08),
      new THREE2.Vector3(side * 0.59, 1.235, 0.56),
      new THREE2.Vector3(side * 0.66, 1.02, 1.12),
      new THREE2.Vector3(side * 0.74, 0.87, 1.44)
    ]);
    const pillarMesh = new THREE2.Mesh(trackG(new THREE2.TubeGeometry(pillarCurve, 28, 0.032, 10, false)), bodyPaintMat);
    bodyTilt.add(pillarMesh);
    const trimMesh = new THREE2.Mesh(trackG(new THREE2.TubeGeometry(pillarCurve, 28, 0.015, 8, false)), chromeMat);
    trimMesh.position.x = side * 0.018;
    bodyTilt.add(trimMesh);
    const spearCurve = new THREE2.CatmullRomCurve3([
      new THREE2.Vector3(side * 0.94, 0.76, -2.38),
      new THREE2.Vector3(side * 1.015, 0.795, -1.48),
      new THREE2.Vector3(side * 0.975, 0.79, 0),
      new THREE2.Vector3(side * 1.025, 0.83, 1.46),
      new THREE2.Vector3(side * 0.95, 0.8, 2.38)
    ]);
    const spearMesh = new THREE2.Mesh(trackG(new THREE2.TubeGeometry(spearCurve, 32, 0.017, 10, false)), chromeMat);
    bodyTilt.add(spearMesh);
    const doorSeamCurve = new THREE2.CatmullRomCurve3([
      new THREE2.Vector3(side * 0.97, 0.25, -0.52),
      new THREE2.Vector3(side * 0.99, 0.54, -0.56),
      new THREE2.Vector3(side * 0.98, 0.81, -0.54)
    ]);
    bodyTilt.add(new THREE2.Mesh(trackG(new THREE2.TubeGeometry(doorSeamCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const doorRearCurve = new THREE2.CatmullRomCurve3([
      new THREE2.Vector3(side * 0.98, 0.25, 0.56),
      new THREE2.Vector3(side * 1, 0.55, 0.58),
      new THREE2.Vector3(side * 0.99, 0.82, 0.56)
    ]);
    bodyTilt.add(new THREE2.Mesh(trackG(new THREE2.TubeGeometry(doorRearCurve, 10, 8e-3, 6, false)), darkTrimMat));
    const handleGeo = trackG(new THREE2.CapsuleGeometry(0.014, 0.13, 6, 10));
    handleGeo.rotateX(Math.PI * 0.5);
    const handle = new THREE2.Mesh(handleGeo, chromeMat);
    handle.position.set(side * 0.985, 0.77, 0.36);
    bodyTilt.add(handle);
    const mirrorGroup = new THREE2.Group();
    mirrorGroup.position.set(side * 0.85, 0.875, -0.62);
    const stalk = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.014, 0.018, 0.12, 10)), bodyPaintMat);
    stalk.rotation.z = side * -1.15;
    stalk.position.set(side * 0.05, 0.02, 0);
    const capGeo = trackG(new THREE2.SphereGeometry(0.056, 16, 12));
    capGeo.scale(1.25, 0.72, 0.85);
    const cap = new THREE2.Mesh(capGeo, chromeMat);
    cap.position.set(side * 0.11, 0.05, 0.01);
    mirrorGroup.add(stalk, cap);
    bodyTilt.add(mirrorGroup);
  }
  const interior = new THREE2.Group();
  bodyTilt.add(interior);
  const seatGeo = trackG(buildSeatShellGeo());
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE2.Mesh(seatGeo, darkTrimMat);
    seat.rotation.y = Math.PI;
    seat.position.set(sx, 0.28, 0.32);
    interior.add(seat);
  }
  const col = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.026, 0.032, 0.36, 12)), chromeMat);
  col.rotation.x = Math.PI * 0.34;
  col.position.set(-0.34, 0.7, -0.44);
  const wheelRim = new THREE2.Mesh(trackG(new THREE2.TorusGeometry(0.15, 0.018, 10, 28)), chromeMat);
  wheelRim.rotation.x = Math.PI * 0.34;
  wheelRim.position.set(-0.34, 0.77, -0.28);
  interior.add(col, wheelRim);
  const dashGeo = trackG(new THREE2.CapsuleGeometry(0.04, 0.32, 6, 12));
  dashGeo.rotateZ(Math.PI * 0.5);
  const dashGlow = new THREE2.Mesh(
    dashGeo,
    trackM(new THREE2.MeshBasicMaterial({ color: 11538462 }))
  );
  dashGlow.position.set(-0.34, 0.76, -0.58);
  interior.add(dashGlow);
  const frontBumper = new THREE2.Mesh(trackG(buildWrapBumperGeo(false)), chromeMat);
  frontBumper.name = "FrontChromeBumper";
  const rearBumper = new THREE2.Mesh(trackG(buildWrapBumperGeo(true)), chromeMat);
  rearBumper.name = "RearChromeBumper";
  bodyTilt.add(frontBumper, rearBumper);
  for (const gx of [-0.46, 0.46]) {
    const fg = new THREE2.Mesh(trackG(new THREE2.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    fg.position.set(gx, 0.35, -2.63);
    const rg = new THREE2.Mesh(trackG(new THREE2.CapsuleGeometry(0.032, 0.14, 6, 10)), chromeMat);
    rg.position.set(gx, 0.35, 2.61);
    bodyTilt.add(fg, rg);
  }
  const grilleBack = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.62, 0.62, 0.08, 20)), darkTrimMat);
  grilleBack.rotation.x = Math.PI * 0.5;
  grilleBack.scale.set(1, 1, 0.22);
  grilleBack.position.set(0, 0.49, -2.53);
  bodyTilt.add(grilleBack);
  for (let s = 0; s < 5; s++) {
    const slat = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.011, 0.011, 1.18, 10)), chromeMat);
    slat.rotation.z = Math.PI * 0.5;
    slat.position.set(0, 0.43 + s * 0.032, -2.56);
    bodyTilt.add(slat);
  }
  const headlightSpots = [];
  for (const side of [-1, 1]) {
    for (const dx of [0.64, 0.78]) {
      const bezel = new THREE2.Mesh(trackG(new THREE2.TorusGeometry(0.056, 0.012, 10, 24)), chromeMat);
      bezel.position.set(side * dx, 0.53, -2.51);
      const lens = new THREE2.Mesh(trackG(new THREE2.SphereGeometry(0.048, 16, 12)), headlightMat);
      lens.scale.set(1, 1, 0.45);
      lens.position.set(side * dx, 0.53, -2.515);
      bodyTilt.add(bezel, lens);
    }
    if (opts.enableSpotLights) {
      const spot = new THREE2.SpotLight(16773852, 8.5, 42, 0.42, 0.68, 1.3);
      spot.position.set(side * 0.7, 0.55, -2.52);
      spot.target.position.set(side * 0.95, 0.02, -22);
      bodyTilt.add(spot, spot.target);
      headlightSpots.push(spot);
    }
  }
  const brakeLights = [taillightMat];
  for (const side of [-1, 1]) {
    for (const dx of [0.58, 0.7, 0.82]) {
      const tBezel = new THREE2.Mesh(trackG(new THREE2.TorusGeometry(0.048, 0.011, 10, 22)), chromeMat);
      tBezel.position.set(side * dx, 0.56, 2.5);
      const tLens = new THREE2.Mesh(trackG(new THREE2.SphereGeometry(0.042, 14, 12)), taillightMat);
      tLens.scale.set(1.1, 0.82, 0.45);
      tLens.position.set(side * dx, 0.56, 2.505);
      bodyTilt.add(tBezel, tLens);
    }
    for (const exOff of [-0.055, 0.055]) {
      const pipe = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.026, 0.028, 0.24, 14)), chromeMat);
      pipe.rotation.x = Math.PI * 0.5;
      pipe.position.set(side * 0.56 + exOff, 0.2, 2.52);
      const bore = new THREE2.Mesh(trackG(new THREE2.CylinderGeometry(0.02, 0.02, 0.05, 12)), darkTrimMat);
      bore.rotation.x = Math.PI * 0.5;
      bore.position.set(side * 0.56 + exOff, 0.2, 2.625);
      bodyTilt.add(pipe, bore);
    }
  }
  const tailBar = new THREE2.Mesh(
    trackG(new THREE2.CapsuleGeometry(0.016, 0.78, 6, 14)),
    taillightMat
  );
  tailBar.rotation.z = Math.PI * 0.5;
  tailBar.position.set(0, 0.56, 2.525);
  bodyTilt.add(tailBar);
  const underGlowPlane = new THREE2.Mesh(trackG(new THREE2.PlaneGeometry(1.75, 4.15)), underglowMat);
  underGlowPlane.rotation.x = -Math.PI * 0.5;
  underGlowPlane.position.set(0, 0.02, 0);
  root.add(underGlowPlane);
  let underglowLight = null;
  if (opts.enableUnderglowLight) {
    underglowLight = new THREE2.PointLight(10094612, 1.8, 6.2, 1.8);
    underglowLight.position.set(0, 0.16, 0);
    root.add(underglowLight);
  }
  const tireGeo = trackG(buildTireGeo());
  const rimGeo = trackG(buildDeepDishRimGeo());
  const sidewallGeo = trackG(new THREE2.CircleGeometry(TIRE_RADIUS - 0.015, 36));
  const rotorGeo = trackG(new THREE2.CylinderGeometry(0.175, 0.175, 0.024, 28));
  rotorGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = trackG(new THREE2.CylinderGeometry(45e-4, 45e-4, 0.178, 6));
  const knockOffGeo = trackG(new THREE2.CapsuleGeometry(0.014, 0.12, 6, 10));
  const hubCapGeo = trackG(new THREE2.CylinderGeometry(0.056, 0.068, 0.065, 20));
  hubCapGeo.rotateZ(Math.PI * 0.5);
  const caliperShape = new THREE2.Shape();
  caliperShape.moveTo(0, -0.05);
  caliperShape.quadraticCurveTo(0.06, -0.05, 0.065, 0);
  caliperShape.quadraticCurveTo(0.06, 0.05, 0, 0.05);
  caliperShape.closePath();
  const caliperGeo = trackG(
    new THREE2.ExtrudeGeometry(caliperShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 8e-3, bevelSize: 6e-3, bevelSegments: 2 })
  );
  const buildWheelRig = (side, axleZ) => {
    const steerGroup = new THREE2.Group();
    steerGroup.position.set(side * HALF_TRACK, TIRE_RADIUS, axleZ);
    root.add(steerGroup);
    const caliper = new THREE2.Mesh(caliperGeo, caliperMat);
    caliper.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    caliper.position.set(-side * 0.035, 0.02, -0.14);
    steerGroup.add(caliper);
    const spinGroup = new THREE2.Group();
    spinGroup.name = `WheelSpin_${side < 0 ? "L" : "R"}_${axleZ < 0 ? "F" : "R"}`;
    steerGroup.add(spinGroup);
    const tireMesh = new THREE2.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    spinGroup.add(tireMesh);
    const outerSide = new THREE2.Mesh(sidewallGeo, sidewallMat);
    outerSide.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    outerSide.position.x = side * 0.125;
    const innerSide = new THREE2.Mesh(sidewallGeo, sidewallMat);
    innerSide.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    innerSide.position.x = -side * 0.125;
    spinGroup.add(outerSide, innerSide);
    const rimMesh = new THREE2.Mesh(rimGeo, chromeMat);
    if (side < 0) rimMesh.rotation.y = Math.PI;
    spinGroup.add(rimMesh);
    const rotorMesh = new THREE2.Mesh(rotorGeo, rotorMat);
    rotorMesh.position.x = -side * 0.03;
    spinGroup.add(rotorMesh);
    const hub = new THREE2.Mesh(hubCapGeo, chromeMat);
    hub.position.x = side * 0.065;
    const spinner = new THREE2.Mesh(knockOffGeo, chromeMat);
    spinner.position.x = side * 0.105;
    spinGroup.add(hub, spinner);
    if (wheelStyle === "wire-whitewall") {
      const numSpokes = 24;
      for (let i = 0; i < numSpokes; i++) {
        const ang = i / numSpokes * Math.PI * 2;
        const spoke = new THREE2.Mesh(spokeGeo, chromeMat);
        const rMid = 0.128;
        const yMid = Math.cos(ang) * rMid;
        const zMid = Math.sin(ang) * rMid;
        spoke.position.set(side * (i % 2 === 0 ? 0.042 : 0.025), yMid, zMid);
        spoke.rotation.x = ang;
        spoke.rotation.z = side * (i % 2 === 0 ? -0.22 : 0.24);
        spinGroup.add(spoke);
      }
    } else {
      const numBlades = 7;
      for (let i = 0; i < numBlades; i++) {
        const ang = i / numBlades * Math.PI * 2;
        const blade = new THREE2.Mesh(trackG(new THREE2.CapsuleGeometry(0.014, 0.15, 6, 8)), chromeMat);
        blade.position.set(side * 0.048, Math.cos(ang) * 0.125, Math.sin(ang) * 0.125);
        blade.rotation.x = ang + 0.16;
        spinGroup.add(blade);
      }
    }
    return { steerGroup, spinGroup };
  };
  const wFL = buildWheelRig(-1, FRONT_AXLE_Z);
  const wFR = buildWheelRig(1, FRONT_AXLE_Z);
  const wRL = buildWheelRig(-1, REAR_AXLE_Z);
  const wRR = buildWheelRig(1, REAR_AXLE_Z);
  const updateVisuals = (state) => {
    bodyTilt.position.y = state.heave;
    bodyTilt.rotation.x = state.pitchRad;
    bodyTilt.rotation.z = state.rollRad;
    wFL.steerGroup.rotation.y = state.steerAngleRad;
    wFR.steerGroup.rotation.y = state.steerAngleRad;
    const spinRad = -(state.distanceTraveled / TIRE_RADIUS);
    wFL.spinGroup.rotation.x = spinRad;
    wFR.spinGroup.rotation.x = spinRad;
    wRL.spinGroup.rotation.x = spinRad;
    wRR.spinGroup.rotation.x = spinRad;
    taillightMat.emissiveIntensity = 2.1 + THREE2.MathUtils.clamp(state.brakeAmount, 0, 1) * 3.8;
    const headOn = state.headlightsOn !== false;
    headlightMat.emissiveIntensity = headOn ? 3.5 : 0.2;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = headOn ? 8.5 : 0;
    }
    const glowBoost = state.underglowBoost ?? 1;
    underglowMat.opacity = THREE2.MathUtils.clamp(0.32 * glowBoost, 0.05, 0.55);
    if (underglowLight) {
      underglowLight.intensity = 1.7 * glowBoost;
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

// imports/lowrider-broll/scene28LowriderBroll.ts
var LOWRIDER_CYCLE_SEC = 24;
var BLOCK_LEN = 36;
var BLOCK_COUNT = 12;
var BELT_LEN = BLOCK_LEN * BLOCK_COUNT;
var CRUISE_SPEED_MPS = BELT_LEN / LOWRIDER_CYCLE_SEC;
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

    // Deep pitch-charcoal storm sky with swirling silver-ash storm arms & ominous crimson underglow
    vec3 voidBlack = vec3(0.005, 0.006, 0.009);
    vec3 cloudAsh = vec3(0.11, 0.13, 0.17);
    vec3 crimsonEdge = vec3(0.38, 0.018, 0.022);

    float upperMask = smoothstep(-0.04, 0.25, elev);
    vec3 col = mix(voidBlack, cloudAsh, radialBands * upperMask * (0.45 + 0.55 * frontMask));

    // Crimson horizon bleed & sinister red rim deep inside the cyclone clouds
    float horizon = exp(-abs(d.y - 0.03) * 4.8);
    float eyeGlow = exp(-vr * 4.2) * frontMask;
    col += crimsonEdge * (horizon * (0.35 + 0.55 * stormArmA) + eyeGlow * (0.55 + 0.65 * stormArmB));

    // Deep funnel atmospheric lightning flicker
    float zap = pow(max(0.0, sin(uTime * 1.45) * sin(uTime * 3.7 + 0.4) * sin(uTime * 6.3)), 10.0);
    col += vec3(0.65, 0.72, 0.85) * zap * exp(-vr * 3.0) * frontMask;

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
  const t = new THREE3.CanvasTexture(cv);
  t.colorSpace = THREE3.SRGBColorSpace;
  return t;
}
var LowriderBrollSimulation = class {
  id = 28;
  scene;
  root = new THREE3.Group();
  beltGroup = new THREE3.Group();
  heroGroup = new THREE3.Group();
  cycloneGroup = new THREE3.Group();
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
  _tmpMat = new THREE3.Matrix4();
  _tmpPos = new THREE3.Vector3();
  _tmpQuat = new THREE3.Quaternion();
  _tmpEuler = new THREE3.Euler();
  _tmpScale = new THREE3.Vector3(1, 1, 1);
  init(scene, camera, renderer, assets) {
    this.disposed = false;
    this.scene = scene;
    this.camRef = camera;
    this.origCamFar = camera.far;
    this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    camera.far = 480;
    camera.fov = 38;
    camera.updateProjectionMatrix();
    scene.background = new THREE3.Color(131588);
    scene.fog = new THREE3.FogExp2(262659, 68e-4);
    scene.add(this.root);
    this.textures = createLowriderSharedTextures(this.maxAniso);
    this.redGlowTex = createRedGlowSpriteTex();
    this.disposableTexs.push(this.redGlowTex);
    this.facadeMats = [];
    this.funnelMats = [];
    this.sweepingRedLights = [];
    this.skyMat = this.trackMat(
      new THREE3.ShaderMaterial({
        vertexShader: STORM_SKY_VERT,
        fragmentShader: STORM_SKY_FRAG,
        side: THREE3.BackSide,
        depthWrite: false,
        uniforms: {
          uSkyTex: { value: null },
          uHasSkyTex: { value: 0 },
          uTime: { value: 0 }
        }
      })
    );
    const skySphere = new THREE3.Mesh(this.trackGeo(new THREE3.SphereGeometry(320, 36, 24)), this.skyMat);
    skySphere.name = "LowriderStormSky";
    this.root.add(skySphere);
    this.root.add(new THREE3.HemisphereLight(1581100, 131587, 0.24));
    const moonKey = new THREE3.DirectionalLight(10465996, 0.56);
    moonKey.position.set(18, 28, 12);
    this.root.add(moonKey);
    const cycloneRim = new THREE3.DirectionalLight(9177878, 0.72);
    cycloneRim.position.set(-16, 22, -48);
    this.root.add(cycloneRim);
    for (let i = 0; i < 3; i++) {
      const sideX = i === 0 ? -4.8 : i === 1 ? 4.8 : 0;
      const pl = new THREE3.PointLight(14159388, i === 2 ? 12 : 16, 24, 1.5);
      pl.position.set(sideX, i === 2 ? 4.2 : 2.6, -8);
      this.root.add(pl);
      this.sweepingRedLights.push({ light: pl, sideX, phase: i * 0.34 });
    }
    this.roadMat = this.trackMat(
      new THREE3.MeshPhysicalMaterial({
        map: this.textures.wetAsphaltMap,
        roughnessMap: this.textures.wetAsphaltRoughness,
        normalMap: this.textures.wetAsphaltNormal,
        normalScale: new THREE3.Vector2(0.85, 0.85),
        color: 6449266,
        roughness: 0.16,
        metalness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.45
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
          float curbGlow = exp(-laneDistL * 0.32) + exp(-laneDistR * 0.32);
          float zTravel = vRoadWorldPos.z - uCascadeOffset;
          float band = pow(0.5 + 0.5 * sin(zTravel * 0.523598), 3.0);
          float wetPool = exp(-abs(fract(zTravel / 12.0) - 0.5) * 4.5);
          vec3 redCascade = vec3(0.42, 0.015, 0.022) * (curbGlow * (0.45 + 0.85 * band) + wetPool * 0.28 * smoothstep(9.5, 2.0, abs(vRoadWorldPos.x)));
          gl_FragColor.rgb += redCascade;
          #include <dithering_fragment>`
      );
    };
    this.sidewalkMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 723984,
        roughness: 0.32,
        metalness: 0.18,
        normalMap: this.textures.wetAsphaltNormal,
        normalScale: new THREE3.Vector2(0.4, 0.4)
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
          new THREE3.MeshStandardMaterial({
            color: m === 2 ? 10265260 : 8817814,
            map: ts.map,
            emissiveMap: ts.emissiveMap,
            emissive: new THREE3.Color(16777215),
            emissiveIntensity: 0.17,
            // dark & moody city against glowing red cascade!
            roughnessMap: ts.roughnessMap,
            roughness: m === 0 ? 0.22 : 0.46,
            metalness: m === 3 ? 0.62 : 0.34
          })
        )
      );
    }
    this.roofCapMat = this.trackMat(
      new THREE3.MeshStandardMaterial({ color: 263431, roughness: 0.9, metalness: 0.18 })
    );
    this.darkSteelMat = this.trackMat(
      new THREE3.MeshStandardMaterial({ color: 1053464, roughness: 0.28, metalness: 0.86 })
    );
    this.crimsonLedMat = this.trackMat(new THREE3.MeshBasicMaterial({ color: 15208476 }));
    this.root.add(this.beltGroup);
    this.buildModularCityBelt();
    this.root.add(this.heroGroup);
    const carConfigs = [
      { variant: "obsidian", wheelStyle: "wire-whitewall", laneX: 0, baseZ: -6.4, phase: 0, spots: true },
      { variant: "satin-crimson", wheelStyle: "deep-dish", laneX: -3.25, baseZ: -12.6, phase: 1.4, spots: false },
      { variant: "gunmetal", wheelStyle: "wire-whitewall", laneX: 3.3, baseZ: -14.4, phase: 2.7, spots: false }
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
    this.buildApocalypseCyclone();
    this.buildRainStreaks();
    this.syncAssets(assets);
  }
  createUprightBuilding(w, h, d, matIdx, name) {
    const geo = this.trackGeo(new THREE3.BoxGeometry(w, h, d));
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
    const mesh = new THREE3.Mesh(geo, [this.facadeMats[matIdx % this.facadeMats.length], this.roofCapMat]);
    mesh.name = name;
    mesh.userData = { checkerRole: "building", hasWindows: true, isRoofCapped: true, expectedFloorY: 0 };
    return mesh;
  }
  buildModularCityBelt() {
    const dashMat = this.trackMat(new THREE3.MeshBasicMaterial({ color: 5390358 }));
    const curbMat = this.trackMat(new THREE3.MeshStandardMaterial({ color: 1447966, roughness: 0.48, metalness: 0.25 }));
    const rng = seededRand2(2828);
    this.blocks = [];
    for (let i = 0; i < BLOCK_COUNT; i++) {
      const grp = new THREE3.Group();
      const beaconSprites = [];
      const road = new THREE3.Mesh(this.trackGeo(new THREE3.PlaneGeometry(19.6, BLOCK_LEN)), this.roadMat);
      road.rotation.x = -Math.PI * 0.5;
      road.position.y = 0;
      grp.add(road);
      for (const lx of [-1.85, 1.85]) {
        for (let dz = -13.5; dz <= 13.5; dz += 9) {
          const dash = new THREE3.Mesh(this.trackGeo(new THREE3.PlaneGeometry(0.12, 3.4)), dashMat);
          dash.rotation.x = -Math.PI * 0.5;
          dash.position.set(lx, 0.012, dz);
          grp.add(dash);
        }
      }
      for (const side of [-1, 1]) {
        const sidewalk = new THREE3.Mesh(this.trackGeo(new THREE3.BoxGeometry(6.8, 0.22, BLOCK_LEN)), this.sidewalkMat);
        sidewalk.position.set(side * 13.2, 0.11, 0);
        const curb = new THREE3.Mesh(this.trackGeo(new THREE3.BoxGeometry(0.32, 0.24, BLOCK_LEN)), curbMat);
        curb.position.set(side * 9.95, 0.12, 0);
        grp.add(sidewalk, curb);
        for (let lIdx = 0; lIdx < 3; lIdx++) {
          const lz = -12 + lIdx * 12;
          const pole = new THREE3.Mesh(this.trackGeo(new THREE3.CylinderGeometry(0.075, 0.095, 6.4, 8)), this.darkSteelMat);
          pole.position.set(side * 10.4, 3.2, lz);
          const arm = new THREE3.Mesh(this.trackGeo(new THREE3.BoxGeometry(2, 0.07, 0.11)), this.darkSteelMat);
          arm.position.set(side * 9.5, 6.32, lz);
          const lamp = new THREE3.Mesh(this.trackGeo(new THREE3.BoxGeometry(0.46, 0.08, 0.22)), this.crimsonLedMat);
          lamp.position.set(side * 8.6, 6.24, lz);
          grp.add(pole, arm, lamp);
          const spMat = this.trackMat(
            new THREE3.SpriteMaterial({
              map: this.redGlowTex,
              color: 16718884,
              transparent: true,
              opacity: 0.72,
              blending: THREE3.AdditiveBlending,
              depthWrite: false
            })
          );
          const sp = new THREE3.Sprite(spMat);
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
            const strip = new THREE3.Mesh(
              this.trackGeo(new THREE3.BoxGeometry(0.14, Math.min(26, bh * 0.78), 0.14)),
              this.crimsonLedMat
            );
            strip.position.set(side * 16.35, Math.min(14, bh * 0.42), bz + (b === 0 ? 6.8 : -6.8));
            grp.add(strip);
          }
        }
      }
      if (i % 4 === 2) {
        const deck = new THREE3.Mesh(this.trackGeo(new THREE3.BoxGeometry(44, 1.4, 7.2)), curbMat);
        deck.position.set(0, 12.6, 0);
        grp.add(deck);
        for (const px of [-14.2, 14.2]) {
          const pier = new THREE3.Mesh(this.trackGeo(new THREE3.CylinderGeometry(0.62, 0.72, 12.4, 12)), curbMat);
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
      const geo = this.trackGeo(new THREE3.CylinderGeometry(f.rTop, f.rBot, f.h, 36, 14, true));
      const mat = this.trackMat(
        new THREE3.ShaderMaterial({
          vertexShader: CYCLONE_FUNNEL_VERT,
          fragmentShader: CYCLONE_FUNNEL_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE3.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: f.opacity },
            uTwist: { value: f.twist }
          }
        })
      );
      this.funnelMats.push(mat);
      const mesh = new THREE3.Mesh(geo, mat);
      mesh.position.set(0, f.h * 0.5 + 2, 0);
      mesh.frustumCulled = false;
      this.cycloneGroup.add(mesh);
    }
    const debrisCount = 180;
    const debGeo = this.trackGeo(new THREE3.BoxGeometry(1, 0.14, 0.65));
    const debMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 1974827,
        emissive: new THREE3.Color(3802634),
        emissiveIntensity: 0.45,
        roughness: 0.55,
        metalness: 0.65
      })
    );
    this.debrisInst = new THREE3.InstancedMesh(debGeo, debMat, debrisCount);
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
  buildRainStreaks() {
    const count = 520;
    const geo = this.trackGeo(new THREE3.PlaneGeometry(0.036, 1.05));
    const mat = this.trackMat(
      new THREE3.MeshBasicMaterial({
        color: 12241114,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        side: THREE3.DoubleSide
      })
    );
    this.rainMesh = new THREE3.InstancedMesh(geo, mat, count);
    const rng = seededRand2(2899);
    this.rainData = [];
    for (let i = 0; i < count; i++) {
      this.rainData.push({
        x: (rng() - 0.5) * 34,
        y0: rng() * 18,
        z: 6 - rng() * 56,
        speed: 15 + rng() * 9
      });
    }
    this.root.add(this.rainMesh);
  }
  positionBeltBlocks(offsetZ) {
    const startZ = -BELT_LEN + 54;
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
      skyHit.texture.colorSpace = THREE3.SRGBColorSpace;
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
      t.colorSpace = isColor ? THREE3.SRGBColorSpace : THREE3.NoColorSpace;
      t.wrapS = THREE3.RepeatWrapping;
      t.wrapT = THREE3.RepeatWrapping;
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
  update(song, _dt, assets, _cameraMode = "sequence") {
    this.syncAssets(assets);
    const t = song.time;
    const cyc = (t % LOWRIDER_CYCLE_SEC + LOWRIDER_CYCLE_SEC) % LOWRIDER_CYCLE_SEC;
    const beat = song.beatPulse;
    const offsetZ = cyc * CRUISE_SPEED_MPS;
    this.positionBeltBlocks(offsetZ);
    this.roadCascadeUniform.value = offsetZ;
    for (let b = 0; b < this.blocks.length; b++) {
      const blk = this.blocks[b];
      const baseZ = blk.group.position.z;
      for (let k = 0; k < blk.beaconSprites.length; k++) {
        const sp = blk.beaconSprites[k];
        const worldZ = baseZ + sp.localZ;
        const cascadeWave = 0.5 + 0.5 * Math.sin(worldZ * 0.28 - t * 6.5 + sp.phase * 0.4);
        const pulse = 0.35 + 0.65 * Math.pow(cascadeWave, 2.2) + 0.2 * beat;
        sp.mat.opacity = clamp01(pulse * 0.85);
        const sc = 1.6 + 1.8 * clamp01(cascadeWave);
        sp.sprite.scale.set(sc, sc, 1);
      }
    }
    for (let i = 0; i < this.sweepingRedLights.length; i++) {
      const sr = this.sweepingRedLights[i];
      const sweepZ = -26 + ((t * 14 + sr.phase * 32) % 34 + 34) % 34;
      sr.light.position.set(sr.sideX, i === 2 ? 4.4 : 2.3, sweepZ);
      sr.light.intensity = (i === 2 ? 14 : 20) + beat * 8;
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
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      c.rig.root.position.set(
        c.laneX + Math.sin(t * 0.42 + c.phase) * 0.14,
        0,
        c.baseZ + Math.cos(t * 0.35 + c.phase) * 0.42
      );
      const hydroHeave = 0;
      const pitch = 0;
      const roll = 0;
      const steer = Math.cos(t * 0.42 + c.phase) * 0.04;
      c.rig.updateVisuals({
        speedMps: CRUISE_SPEED_MPS,
        distanceTraveled: distance,
        steerAngleRad: steer,
        brakeAmount: 0.15 + 0.15 * beat,
        heave: hydroHeave,
        pitchRad: pitch,
        rollRad: roll,
        headlightsOn: true,
        underglowBoost: 0.34 + beat * 0.28
      });
    }
    if (this.rainMesh) {
      for (let i = 0; i < this.rainData.length; i++) {
        const r = this.rainData[i];
        const py = 18 - (r.y0 + t * r.speed) % 18;
        this._tmpPos.set(r.x, py, r.z);
        this._tmpQuat.identity();
        this._tmpScale.setScalar(1);
        this._tmpMat.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
        this.rainMesh.setMatrixAt(i, this._tmpMat);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.camRef) {
      const u = cyc / LOWRIDER_CYCLE_SEC;
      const rad = u * Math.PI * 2;
      const camX = -2.45 * Math.cos(rad) + 1.15 * Math.sin(rad * 2);
      const camY = 0.68 + 0.24 * (0.5 - 0.5 * Math.cos(rad * 2));
      const camZ = -0.35 - 2.1 * Math.sin(rad);
      const lookX = 0.35 * Math.sin(rad);
      const lookY = 1.05 + 0.62 * (0.5 - 0.5 * Math.cos(rad));
      const lookZ = -11.5 - 3 * Math.cos(rad);
      this.camRef.position.set(camX, camY, camZ);
      this.camRef.lookAt(lookX, lookY, lookZ);
      this.camRef.fov = focalMmToFovDeg(THREE3.MathUtils.lerp(36, 44, 0.5 + 0.5 * Math.cos(rad)));
      this.camRef.updateProjectionMatrix();
    }
    return {
      cameraOverride: true,
      focusDistance: 7.4,
      aperture: 0.09,
      exposure: 1.08,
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
