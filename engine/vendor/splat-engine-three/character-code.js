// src/character-code/codec.ts
var MAGIC = [86, 71, 67, 49];
var FIRST_TABLES_VERSION = 1;
var FORMAT_THREE_BONES = 1;
var FORMAT_FOUR_BONES = 2;
var POS_BITS = 11;
var OPACITY_BITS = 4;
var WEIGHT_LEVELS = 15;
var ROT_WEIGHT = 3;
var JOINT_SCALE = 1e4;
var ESCAPE = 65535;
var PALETTE = 256;
var MAX_SPLATS = 1 << 20;
var VIGGCHAR = "VIGGCHAR";
function parseVsplat(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  for (let i = 0; i < 8; i++) if (bytes[i] !== VIGGCHAR.charCodeAt(i)) throw new Error("Not a .vsplat character file.");
  if (view.getUint32(8, true) !== 1) throw new Error("Only version 1 .vsplat files are supported.");
  const headerLength = view.getUint32(16, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + headerLength)).replace(/[\0 ]+$/, ""));
  const start = 20 + headerLength;
  const data = {};
  for (const [name, b] of Object.entries(header.blocks)) {
    const n = b.count * b.components;
    const at = start + b.offset;
    if (b.dtype === "u8") data[name] = bytes.slice(at, at + n);
    else if (b.dtype === "u16") data[name] = new Uint16Array(buffer.slice(at, at + n * 2));
    else data[name] = new Float32Array(buffer.slice(at, at + n * 4));
  }
  for (const need of ["position", "scale", "rotation", "color", "opacity", "boneIndex", "boneWeight", "joints"]) {
    if (!data[need]) throw new Error(`The .vsplat file has no ${need} block.`);
  }
  return { numSplats: header.numSplats, blocks: header.blocks, data };
}
function buildVsplat(numSplats, parts) {
  const blocks = {};
  let offset = 0;
  for (const p of parts) {
    blocks[p.name] = { offset, length: p.bytes.length, ...p.block };
    offset += p.bytes.length + (4 - p.bytes.length % 4) % 4;
  }
  let json = JSON.stringify({ numSplats, blocks });
  json += " ".repeat((4 - json.length % 4) % 4);
  const header = new TextEncoder().encode(json);
  const total = 20 + header.length + offset;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) out[i] = VIGGCHAR.charCodeAt(i);
  view.setUint32(8, 1, true);
  view.setUint32(12, total, true);
  view.setUint32(16, header.length, true);
  out.set(header, 20);
  for (const p of parts) out.set(p.bytes, 20 + header.length + blocks[p.name].offset);
  return out.buffer;
}
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b, from = 0) {
  let c = 4294967295;
  for (let i = from; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function needStreams() {
  if (typeof CompressionStream === "undefined" || typeof DecompressionStream === "undefined") {
    throw new Error("Character codes need CompressionStream, which this browser does not have.");
  }
}
async function pipe(bytes, stream) {
  const writer = stream.writable.getWriter();
  void writer.write(bytes).then(() => writer.close()).catch(() => {
  });
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
var deflate = (b) => {
  needStreams();
  return pipe(b, new CompressionStream("deflate-raw"));
};
var inflate = (b) => {
  needStreams();
  return pipe(b, new DecompressionStream("deflate-raw"));
};
function rng(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}
function u16Bytes(a) {
  return new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
}
function mortonCodes(pos, n) {
  const shift = 16 - POS_BITS;
  const codes = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q0 = pos[i] >> shift, q1 = pos[n + i] >> shift, q2 = pos[2 * n + i] >> shift;
    let code = 0, weight = 1;
    for (let b = 0; b < POS_BITS; b++) {
      code += (q0 >> b & 1) * weight + (q1 >> b & 1) * weight * 2 + (q2 >> b & 1) * weight * 4;
      weight *= 8;
    }
    codes[i] = code;
  }
  return codes;
}
function nearestShape(feat, n, t) {
  const out = new Uint16Array(n);
  const cb = t.shape, K = t.shapeCount;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const f0 = feat[i * 6], f1 = feat[i * 6 + 1], f2 = feat[i * 6 + 2], f3 = feat[i * 6 + 3], f4 = feat[i * 6 + 4], f5 = feat[i * 6 + 5];
    let best = last, o = last * 6;
    let bd = (f0 - cb[o]) ** 2 + (f1 - cb[o + 1]) ** 2 + (f2 - cb[o + 2]) ** 2 + (f3 - cb[o + 3]) ** 2 + (f4 - cb[o + 4]) ** 2 + (f5 - cb[o + 5]) ** 2;
    for (let k = 0, p = 0; k < K; k++, p += 6) {
      let d = (f0 - cb[p]) ** 2 + (f1 - cb[p + 1]) ** 2 + (f2 - cb[p + 2]) ** 2;
      if (d >= bd) continue;
      d += (f3 - cb[p + 3]) ** 2 + (f4 - cb[p + 4]) ** 2 + (f5 - cb[p + 5]) ** 2;
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    out[i] = best;
    last = best;
  }
  return out;
}
function buildPalette(rgb, n) {
  const k = Math.min(PALETTE, n);
  const next = rng(n);
  const cents = new Float32Array(PALETTE * 3);
  for (let c = 0; c < k; c++) {
    const i = Math.floor(next() * n);
    cents[c * 3] = rgb[i * 3];
    cents[c * 3 + 1] = rgb[i * 3 + 1];
    cents[c * 3 + 2] = rgb[i * 3 + 2];
  }
  const index = new Uint8Array(n);
  const assign = () => {
    for (let i = 0; i < n; i++) {
      const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      let best = 0, bd = Infinity;
      for (let c = 0, p = 0; c < k; c++, p += 3) {
        const d = (r - cents[p]) ** 2 + (g - cents[p + 1]) ** 2 + (b - cents[p + 2]) ** 2;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      index[i] = best;
    }
  };
  const sums = new Float64Array(PALETTE * 3), counts = new Uint32Array(PALETTE);
  for (let iter = 0; iter < 10; iter++) {
    assign();
    sums.fill(0);
    counts.fill(0);
    for (let i = 0; i < n; i++) {
      const c = index[i];
      counts[c]++;
      sums[c * 3] += rgb[i * 3];
      sums[c * 3 + 1] += rgb[i * 3 + 1];
      sums[c * 3 + 2] += rgb[i * 3 + 2];
    }
    for (let c = 0; c < k; c++) if (counts[c]) {
      cents[c * 3] = sums[c * 3] / counts[c];
      cents[c * 3 + 1] = sums[c * 3 + 1] / counts[c];
      cents[c * 3 + 2] = sums[c * 3 + 2] / counts[c];
    }
  }
  const palette = new Uint8Array(PALETTE * 3);
  for (let i = 0; i < PALETTE * 3; i++) palette[i] = Math.max(0, Math.min(255, Math.round(cents[i])));
  for (let i = 0; i < PALETTE * 3; i++) cents[i] = palette[i];
  assign();
  return { palette, index };
}
var boneLookup = null;
function boneMap(t) {
  if (boneLookup?.table === t.bones) return boneLookup.map;
  const map = /* @__PURE__ */ new Map();
  for (let i = 0; i < t.bones.length / 3; i++) map.set(t.bones[i * 3] * 1e6 + t.bones[i * 3 + 1] * 1e3 + t.bones[i * 3 + 2], i);
  boneLookup = { table: t.bones, map };
  return map;
}
async function encodeCharacter(vsplat, tables, options = {}) {
  const src = parseVsplat(vsplat);
  const n = src.numSplats;
  const B = src.blocks;
  if (!B.position.min || !B.position.max || !B.scale.min || !B.scale.max || !B.opacity.min || !B.opacity.max) throw new Error("The .vsplat file is missing value ranges.");
  const pos = src.data.position;
  const codes = mortonCodes(pos, n);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => codes[a] - codes[b] || a - b);
  const posOut = [];
  let prev = 0;
  for (let i = 0; i < n; i++) {
    let d = codes[order[i]] - prev;
    prev = codes[order[i]];
    while (d >= 128) {
      posOut.push(d % 128 | 128);
      d = Math.floor(d / 128);
    }
    posOut.push(d);
  }
  const scale = src.data.scale, rot = src.data.rotation;
  const smin = B.scale.min, smax = B.scale.max;
  const feat = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const s = order[i];
    for (let a = 0; a < 3; a++) {
      feat[i * 6 + a] = smin[a] + scale[a * n + s] / 255 * (smax[a] - smin[a]);
      feat[i * 6 + 3 + a] = (rot[a * n + s] / 255 * 2 - 1) * ROT_WEIGHT;
    }
  }
  const shapeIdx = nearestShape(feat, n, tables);
  const shapeLo = new Uint8Array(n), shapeHi = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    shapeLo[i] = shapeIdx[i] & 255;
    shapeHi[i] = shapeIdx[i] >> 8;
  }
  const color = src.data.color;
  const rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = order[i];
    rgb[i * 3] = color[s];
    rgb[i * 3 + 1] = color[n + s];
    rgb[i * 3 + 2] = color[2 * n + s];
  }
  const pal = buildPalette(rgb, n);
  const opacity = src.data.opacity;
  const op = new Uint8Array(n);
  for (let i = 0; i < n; i++) op[i] = opacity[order[i]] >> 8 - OPACITY_BITS;
  const bi = src.data.boneIndex, bw = src.data.boneWeight;
  const bonePalette = B.boneIndex.palette;
  const nb = B.boneIndex.components;
  if (nb < 3 || B.boneWeight.components !== nb - 1) throw new Error("Unexpected skinning layout in the .vsplat file.");
  const map = boneMap(tables);
  const keep = Math.min(options.bonesPerSplat ?? 4, nb);
  const idLo = new Uint8Array(n), idHi = new Uint8Array(n), wOut = new Uint8Array(n);
  const fourthLo = new Uint8Array(n), fourthHi = new Uint8Array(n), fourthWeight = new Uint8Array(n);
  const escapes = [];
  const w = new Float64Array(nb), ids = new Int32Array(nb), rank = new Int32Array(nb);
  for (let i = 0; i < n; i++) {
    const s = order[i];
    let rest = 255;
    for (let c = 0; c < nb - 1; c++) {
      w[c] = bw[c * n + s];
      rest -= w[c];
    }
    w[nb - 1] = Math.max(0, rest);
    for (let c = 0; c < nb; c++) {
      ids[c] = bonePalette ? bonePalette[bi[c * n + s]] : bi[c * n + s];
      rank[c] = c;
    }
    for (let a = 0; a < keep; a++) for (let b = a + 1; b < nb; b++) if (w[rank[b]] > w[rank[a]]) {
      const tmp = rank[a];
      rank[a] = rank[b];
      rank[b] = tmp;
    }
    let sum = 0;
    for (let a = 0; a < keep; a++) sum += w[rank[a]];
    sum = Math.max(1, sum);
    const q1 = Math.round(w[rank[1]] / sum * WEIGHT_LEVELS);
    const q2 = Math.min(WEIGHT_LEVELS - q1, Math.round(w[rank[2]] / sum * WEIGHT_LEVELS));
    if (keep === 4) {
      const q3 = Math.min(WEIGHT_LEVELS - q1 - q2, Math.round(w[rank[3]] / sum * WEIGHT_LEVELS));
      const g3 = q3 > 0 ? ids[rank[3]] : 0;
      fourthWeight[i] = q3;
      fourthLo[i] = g3 & 255;
      fourthHi[i] = g3 >> 8;
    }
    const g0 = ids[rank[0]], g1 = q1 > 0 ? ids[rank[1]] : g0, g2 = q2 > 0 ? ids[rank[2]] : g0;
    wOut[i] = q1 << 4 | q2;
    let id = map.get(g0 * 1e6 + g1 * 1e3 + g2);
    if (id === void 0 || id >= ESCAPE) {
      id = ESCAPE;
      escapes.push(g0, g1, g2);
    }
    idLo[i] = id & 255;
    idHi[i] = id >> 8;
  }
  const joints = src.data.joints;
  const jq = new Int16Array(joints.length);
  for (let i = 0; i < joints.length; i++) jq[i] = Math.max(-32768, Math.min(32767, Math.round(joints[i] * JOINT_SCALE)));
  const meta = new TextEncoder().encode(JSON.stringify({
    v: keep === 4 ? FORMAT_FOUR_BONES : FORMAT_THREE_BONES,
    n,
    t: tables.version,
    shapes: tables.shapeCount,
    bones: tables.bones.length / 3,
    pos: [B.position.min, B.position.max],
    op: [B.opacity.min[0], B.opacity.max[0]],
    joints: [B.joints.count, B.joints.components]
  }));
  const raw = [
    ["meta", meta],
    ["position", Uint8Array.from(posOut)],
    ["shapeLo", shapeLo],
    ["shapeHi", shapeHi],
    ["palette", pal.palette],
    ["colour", pal.index],
    ["opacity", op],
    ["boneLo", idLo],
    ["boneHi", idHi],
    ["weights", wOut],
    ["boneEscapes", u16Bytes(Uint16Array.from(escapes))],
    ["joints", new Uint8Array(jq.buffer)]
  ];
  if (keep === 4) raw.push(["bone4Lo", fourthLo], ["bone4Hi", fourthHi], ["weight4", fourthWeight]);
  const packed = await Promise.all(raw.map(([, b]) => deflate(b)));
  let size = 12 + 1;
  for (const p of packed) size += 8 + p.length;
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 12;
  out[at++] = raw.length;
  const sections = {};
  raw.forEach(([name, b], i) => {
    view.setUint32(at, b.length);
    view.setUint32(at + 4, packed[i].length);
    out.set(packed[i], at + 8);
    at += 8 + packed[i].length;
    sections[name] = packed[i].length;
  });
  out.set(MAGIC, 0);
  view.setUint32(4, size - 12);
  view.setUint32(8, crc32(out, 12));
  return { bytes: out, stats: { splats: n, bytes: size, sections, boneMisses: escapes.length / 3 / Math.max(1, n) } };
}
function openCode(code) {
  if (code.length < 13 || MAGIC.some((m, i) => code[i] !== m)) throw new Error("This is not a character code.");
  const view = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const length = view.getUint32(4);
  if (code.length < length + 12) throw new Error("The character code is cut short.");
  const body = code.subarray(0, length + 12);
  if (crc32(body, 12) !== view.getUint32(8)) throw new Error("The character code is damaged.");
  let at = 12;
  const count = body[at++];
  const sections = [];
  for (let i = 0; i < count; i++) {
    if (at + 8 > body.length) throw new Error("The character code is damaged.");
    const rawLen = view.getUint32(at), len = view.getUint32(at + 4);
    if (at + 8 + len > body.length) throw new Error("The character code is damaged.");
    sections.push([rawLen, at + 8, len]);
    at += 8 + len;
  }
  if (sections.length < 12) throw new Error("The character code is damaged.");
  return { body, view, sections };
}
async function readMeta(open) {
  const [rawLen, at, len] = open.sections[0];
  const bytes = await inflate(open.body.subarray(at, at + len));
  if (bytes.length !== rawLen) throw new Error("The character code is damaged.");
  let meta;
  try {
    meta = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("The character code is damaged.");
  }
  if (meta.v !== FORMAT_THREE_BONES && meta.v !== FORMAT_FOUR_BONES) throw new Error("This character code is from a newer version.");
  return meta;
}
async function codeTablesVersion(code) {
  return (await readMeta(openCode(code))).t ?? FIRST_TABLES_VERSION;
}
async function decodeCharacter(code, tables) {
  const open = openCode(code);
  const meta = await readMeta(open);
  const fourBones = meta.v === FORMAT_FOUR_BONES;
  if (fourBones && open.sections.length < 15) throw new Error("The character code is damaged.");
  const madeWith = meta.t ?? FIRST_TABLES_VERSION;
  if (madeWith !== tables.version) throw new Error(`This character code was made with different shared tables (version ${madeWith}; these are version ${tables.version}).`);
  if (meta.shapes !== tables.shapeCount || meta.bones !== tables.bones.length / 3) throw new Error("This character code was made with different shared tables.");
  const n = meta.n;
  const damaged = () => new Error("The character code is damaged.");
  if (!Number.isInteger(n) || n < 0 || n > MAX_SPLATS) throw damaged();
  const want = [-1, -1, n, n, PALETTE * 3, n, n, n, n, n, -1, -1, n, n, n];
  const sectionCount = fourBones ? 15 : 12;
  for (let i = 0; i < sectionCount; i++) {
    const rawLen = open.sections[i][0];
    if (want[i] >= 0 ? rawLen !== want[i] : rawLen > MAX_SPLATS * 8) throw damaged();
  }
  const s = await Promise.all(open.sections.slice(0, sectionCount).map(([, at, len]) => inflate(open.body.subarray(at, at + len))));
  if (s.some((b, i) => b.length !== open.sections[i][0])) throw damaged();
  const [, posB, shapeLo, shapeHi, palette, colour, op, idLo, idHi, wB, escB, jointsB] = s;
  const fourthLo = fourBones ? s[12] : null, fourthHi = fourBones ? s[13] : null, fourthWeight = fourBones ? s[14] : null;
  if (escB.length % 6 !== 0 || jointsB.length % 2 !== 0) throw damaged();
  if (!Array.isArray(meta.joints) || jointsB.length !== meta.joints[0] * meta.joints[1] * 2) throw damaged();
  const shift = 16 - POS_BITS;
  const position = new Uint16Array(n * 3);
  let code33 = 0, p = 0;
  for (let i = 0; i < n; i++) {
    let d = 0, weight = 1, byte;
    do {
      if (p >= posB.length) throw damaged();
      byte = posB[p++];
      d += (byte & 127) * weight;
      weight *= 128;
    } while (byte & 128);
    code33 += d;
    let rest = code33;
    let q0 = 0, q1 = 0, q2 = 0;
    for (let b = 0; b < POS_BITS; b++) {
      const tri = rest % 8;
      rest = (rest - tri) / 8;
      q0 |= (tri & 1) << b;
      q1 |= (tri >> 1 & 1) << b;
      q2 |= (tri >> 2 & 1) << b;
    }
    const half = 1 << shift - 1;
    position[i] = Math.min(65535, (q0 << shift) + half);
    position[n + i] = Math.min(65535, (q1 << shift) + half);
    position[2 * n + i] = Math.min(65535, (q2 << shift) + half);
  }
  const cb = tables.shape;
  const smin = [Infinity, Infinity, Infinity], smax = [-Infinity, -Infinity, -Infinity];
  const shapeIdx = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const k = shapeLo[i] | shapeHi[i] << 8;
    shapeIdx[i] = k;
    if (k >= tables.shapeCount) throw damaged();
    for (let a = 0; a < 3; a++) {
      const v = cb[k * 6 + a];
      if (v < smin[a]) smin[a] = v;
      if (v > smax[a]) smax[a] = v;
    }
  }
  for (let a = 0; a < 3; a++) if (!(smax[a] > smin[a])) smax[a] = smin[a] + 1e-6;
  const scale = new Uint8Array(n * 3), rotation = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = shapeIdx[i] * 6;
    for (let a = 0; a < 3; a++) {
      scale[a * n + i] = Math.max(0, Math.min(255, Math.round((cb[k + a] - smin[a]) / (smax[a] - smin[a]) * 255)));
      rotation[a * n + i] = Math.max(0, Math.min(255, Math.round((cb[k + 3 + a] / ROT_WEIGHT + 1) / 2 * 255)));
    }
  }
  const color = new Uint8Array(n * 3), opacity = new Uint8Array(n);
  const oshift = 8 - OPACITY_BITS;
  for (let i = 0; i < n; i++) {
    const c = colour[i] * 3;
    color[i] = palette[c];
    color[n + i] = palette[c + 1];
    color[2 * n + i] = palette[c + 2];
    opacity[i] = Math.min(255, (op[i] << oshift) + (1 << oshift - 1));
  }
  const esc = new Uint16Array(escB.buffer.slice(escB.byteOffset, escB.byteOffset + escB.byteLength));
  const triples = new Uint16Array(n * 3);
  const used = /* @__PURE__ */ new Set();
  let e = 0;
  for (let i = 0; i < n; i++) {
    const id = idLo[i] | idHi[i] << 8;
    if (id === ESCAPE ? e + 3 > esc.length : id * 3 + 3 > tables.bones.length) throw damaged();
    for (let a = 0; a < 3; a++) {
      const g = id === ESCAPE ? esc[e + a] : tables.bones[id * 3 + a];
      triples[i * 3 + a] = g;
      used.add(g);
    }
    if (id === ESCAPE) e += 3;
    if (fourthWeight && fourthWeight[i] > 0) used.add(fourthLo[i] | fourthHi[i] << 8);
  }
  const bonePalette = [...used].sort((a, b) => a - b);
  const slot = new Map(bonePalette.map((g, i) => [g, i]));
  const boneIndex = new Uint16Array(n * 4), boneWeight = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const q1 = wB[i] >> 4, q2 = wB[i] & 15, q3 = fourthWeight ? fourthWeight[i] : 0;
    const q0 = Math.max(0, WEIGHT_LEVELS - q1 - q2 - q3);
    const s0 = slot.get(triples[i * 3]), s1 = slot.get(triples[i * 3 + 1]), s2 = slot.get(triples[i * 3 + 2]);
    const s3 = q3 > 0 ? slot.get(fourthLo[i] | fourthHi[i] << 8) : s0;
    boneIndex[i] = s0;
    boneIndex[n + i] = s1;
    boneIndex[2 * n + i] = s2;
    boneIndex[3 * n + i] = s3;
    boneWeight[i] = q0 * 17;
    boneWeight[n + i] = q1 * 17;
    boneWeight[2 * n + i] = 255 - q0 * 17 - q1 * 17 - q3 * 17;
  }
  const jq = new Int16Array(jointsB.buffer.slice(jointsB.byteOffset, jointsB.byteOffset + jointsB.byteLength));
  const joints = new Float32Array(jq.length);
  for (let i = 0; i < jq.length; i++) joints[i] = jq[i] / JOINT_SCALE;
  return buildVsplat(n, [
    { name: "position", block: { dtype: "u16", components: 3, count: n, min: meta.pos[0], max: meta.pos[1] }, bytes: u16Bytes(position) },
    { name: "scale", block: { dtype: "u8", components: 3, count: n, min: smin, max: smax }, bytes: scale },
    { name: "rotation", block: { dtype: "u8", components: 3, count: n }, bytes: rotation },
    { name: "color", block: { dtype: "u8", components: 3, count: n }, bytes: color },
    { name: "opacity", block: { dtype: "u8", components: 1, count: n, min: [meta.op[0]], max: [meta.op[1]] }, bytes: opacity },
    { name: "boneIndex", block: { dtype: "u16", components: 4, count: n, palette: bonePalette }, bytes: u16Bytes(boneIndex) },
    { name: "boneWeight", block: { dtype: "u8", components: 3, count: n }, bytes: boneWeight },
    { name: "joints", block: { dtype: "f32", components: meta.joints[1], count: meta.joints[0] }, bytes: new Uint8Array(joints.buffer) }
  ]);
}
function valueToChar(v) {
  return v < 6592 ? 13312 + v : v < 27584 ? 19968 + (v - 6592) : 44032 + (v - 27584);
}
function charToValue(c) {
  if (c >= 13312 && c < 13312 + 6592) return c - 13312;
  if (c >= 19968 && c < 19968 + 20992) return c - 19968 + 6592;
  if (c >= 44032 && c < 44032 + 5184) return c - 44032 + 27584;
  return -1;
}
function codeToText(bytes) {
  const parts = [];
  let chunk = [];
  let acc = 0, bits = 0;
  for (let i = 0; i < bytes.length; i++) {
    acc = acc << 8 | bytes[i];
    bits += 8;
    while (bits >= 15) {
      bits -= 15;
      chunk.push(valueToChar(acc >>> bits & 32767));
      acc &= (1 << bits) - 1;
    }
    if (chunk.length >= 8192) {
      parts.push(String.fromCharCode(...chunk));
      chunk = [];
    }
  }
  if (bits > 0) chunk.push(valueToChar(acc << 15 - bits & 32767));
  parts.push(String.fromCharCode(...chunk));
  return parts.join("");
}
function textToCode(text) {
  const s = text.replace(/\s+/g, "");
  const out = new Uint8Array(Math.floor(s.length * 15 / 8));
  let n = 0, acc = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = charToValue(s.charCodeAt(i));
    if (v < 0) throw new Error(`Character ${i + 1} is not part of a character code.`);
    acc = acc << 15 | v;
    bits += 15;
    while (bits >= 8) {
      bits -= 8;
      out[n++] = acc >>> bits & 255;
      acc &= (1 << bits) - 1;
    }
  }
  if (n >= 12 && MAGIC.every((m, i) => out[i] === m)) {
    const end = 12 + new DataView(out.buffer, out.byteOffset, n).getUint32(4);
    if (end === n - 1) n = end;
  }
  return out.subarray(0, n);
}

// src/character-code/tables.ts
var TABLE_SETS = {
  // Shape codebook of 16,384 entries from 938 characters; 7,715 bone triples from 86.
  1: { shapes: 16384, patterns: 7715, shapeCrc: 2908186187, bonesCrc: 816495894 }
};
var CHARACTER_CODE_TABLES_VERSION = 1;
function characterCodeTableVersions() {
  return Object.keys(TABLE_SETS).map(Number);
}
function tablesFromBuffers(shape, bones) {
  const shapeCrc = crc32(new Uint8Array(shape));
  const bonesCrc = crc32(new Uint8Array(bones));
  for (const [version, set] of Object.entries(TABLE_SETS)) {
    if (set.shapeCrc !== shapeCrc || set.bonesCrc !== bonesCrc) continue;
    const s = new Float32Array(shape);
    return { version: Number(version), shape: s, shapeCount: s.length / 6, bones: new Uint16Array(bones) };
  }
  throw new Error("These are not a set of character code tables this build knows.");
}
function unshuffle(planes, width) {
  const n = planes.length / width;
  const out = new Uint8Array(planes.length);
  for (let b = 0; b < width; b++) for (let i = 0; i < n; i++) out[i * width + b] = planes[b * n + i];
  return out;
}
async function unpack(base64, width) {
  const text = atob(base64);
  const packed = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  void writer.write(packed).then(() => writer.close()).catch(() => {
  });
  const planes = new Uint8Array(await new Response(stream.readable).arrayBuffer());
  return unshuffle(planes, width).buffer;
}
var loaded = /* @__PURE__ */ new Map();
function loadCharacterCodeTables(version = CHARACTER_CODE_TABLES_VERSION) {
  let tables = loaded.get(version);
  if (!tables) {
    if (version !== 1) return Promise.reject(new Error(`This build has no character code tables version ${version}.`));
    tables = import("./chunks/tables-v1.generated-TU3HG632.js").then(async (m) => {
      const [shape, bones] = await Promise.all([unpack(m.SHAPE, 4), unpack(m.BONES, 2)]);
      return tablesFromBuffers(shape, bones);
    });
    tables.catch(() => loaded.delete(version));
    loaded.set(version, tables);
  }
  return tables;
}

// src/character-code/index.ts
async function decodeCharacterCode(text) {
  const code = textToCode(text);
  return decodeCharacter(code, await loadCharacterCodeTables(await codeTablesVersion(code)));
}
async function encodeCharacterCode(vsplat, options = {}) {
  const { bytes, stats } = await encodeCharacter(vsplat, await loadCharacterCodeTables(), options);
  return { text: codeToText(bytes), stats };
}
export {
  CHARACTER_CODE_TABLES_VERSION,
  characterCodeTableVersions,
  codeTablesVersion,
  codeToText,
  decodeCharacter,
  decodeCharacterCode,
  encodeCharacter,
  encodeCharacterCode,
  loadCharacterCodeTables,
  tablesFromBuffers,
  textToCode
};
//# sourceMappingURL=character-code.js.map
