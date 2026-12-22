// Achica un paquete horneado en Blender para que baje rápido (lo lee src/meshpack.js).
//   node scripts/empaquetar-modelos.mjs            → blender/salida/navidad.bin → src/modelos/navidad.bin
// Es una copia con menos bytes: posiciones a ~0,6 mm (el árbol de 12 m, a 1,5), normales en 2 bytes, colores de a 2 niveles, triángulos contados desde su vecino.
// Al final lee lo que escribió y compara pieza por pieza con el original (falla si algo se movió más de 1 mm).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { readPack } from '../src/meshpack.js';

const [IN = 'blender/salida/navidad.bin', OUT = 'src/modelos/navidad.bin'] = process.argv.slice(2);
const STEP = 0.0006;
const d = readFileSync(IN);
const hl = d.readUInt32LE(0);
const H = JSON.parse(d.subarray(4, 4 + hl).toString());
const B = 4 + hl;
const cut = (o, n) => d.buffer.slice(d.byteOffset + B + o, d.byteOffset + B + o + n);
const zig = (v) => (v < 0 ? -v * 2 - 1 : v * 2);

const S = Object.fromEntries(['code', 'loose', 'far', 'p0l', 'p0h', 'p1l', 'p1h', 'p2l', 'p2h', 'n0', 'n1', 'c0', 'c1', 'c2'].map((k) => [k, []]));
const varint = (v) => { do { S.far.push((v & 127) | (v > 127 ? 128 : 0)); v >>>= 7; } while (v); };
const wrap8 = (v) => zig(((v + 128) & 255) - 128) & 255;

const parts = {};
const check = {};
for (const [name, e] of Object.entries(H)) {
  const nv = e.vertices;
  const nt = e.triangles;
  const q16 = new Uint16Array(cut(e.pos, nv * 6));
  const n8 = new Int8Array(cut(e.nor, nv * 3));
  const orig = new Uint8Array(cut(e.col, nv * 3));
  const half8 = orig.map((v) => v >> 1); // 128 niveles por canal: a ojo es igual y se comprime mucho mejor
  const c8 = half8;
  const src = new (e.i32 ? Uint32Array : Uint16Array)(cut(e.idx, nt * 3 * (e.i32 ? 4 : 2)));
  const size = Math.max(...e.hi.map((h, i) => h - e.lo[i]));
  const bits = Math.min(13, Math.max(9, Math.ceil(Math.log2(size / STEP))));
  const mask = (1 << bits) - 1;
  const half = 1 << (bits - 1);
  const q = Int32Array.from(q16, (v) => Math.round((v / 65535) * mask));
  const oct = new Uint8Array(nv * 2);
  for (let v = 0; v < nv; v++) {
    const [x, y, z] = [n8[v * 3], n8[v * 3 + 1], n8[v * 3 + 2]];
    const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let a = x / s;
    let b = y / s;
    if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
    oct[v * 2] = Math.round((a + 1) * 127);
    oct[v * 2 + 1] = Math.round((b + 1) * 127);
  }
  // Vecinos: arista dirigida (a→b) → triángulos que la tienen.
  const near = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const key = src[t * 3 + k] * nv + src[t * 3 + ((k + 1) % 3)];
    if (!near.has(key)) near.set(key, []);
    near.get(key).push(t);
  }
  const done = new Uint8Array(nt);
  const id = new Int32Array(nv).fill(-1); // vértice original → orden nuevo
  const back = [];
  const E = [];
  let F = [];
  let last = 0;
  const fresh = (v, a = -1, b = -1, o = -1) => {
    const prev = back.length ? back[back.length - 1] : -1;
    id[v] = back.length;
    back.push(v);
    for (let k = 0; k < 3; k++) {
      const pred = a < 0 ? (prev < 0 ? 0 : q[prev * 3 + k]) : q[a * 3 + k] + q[b * 3 + k] - q[o * 3 + k];
      const r = zig(((q[v * 3 + k] - pred + half) & mask) - half);
      S[`p${k}l`].push(r & 255);
      S[`p${k}h`].push(r >> 8);
    }
    const from = a < 0 ? prev : a;
    for (let k = 0; k < 2; k++) S[`n${k}`].push(wrap8(oct[v * 2 + k] - (from < 0 ? 0 : oct[from * 2 + k])));
    const m = (k) => (a < 0 ? (prev < 0 ? 0 : c8[prev * 3 + k]) : (c8[a * 3 + k] + c8[b * 3 + k]) >> 1);
    const g = c8[v * 3 + 1] - m(1);
    S.c0.push(wrap8(g));
    S.c1.push(wrap8(c8[v * 3] - m(0) - g));
    S.c2.push(wrap8(c8[v * 3 + 2] - m(2) - g));
    F.unshift(v);
  };
  const far = (v) => { varint(zig(last - id[v])); F.unshift(v); };
  const edge = (a, b, o) => { E.unshift([a, b, o]); if (E.length > 16) E.pop(); };
  const order = [];
  let scan = 0;
  for (let n = 0; n < nt; n++) {
    let hit = null;
    for (let i = 0; i < Math.min(15, E.length) && !hit; i++) {
      const [a, b, o] = E[i];
      const t = near.get(a * nv + b)?.find((x) => !done[x]);
      if (t !== undefined) hit = { i, a, b, o, t };
    }
    if (hit) {
      const { i, a, b, o, t } = hit;
      const k = [0, 1, 2].find((j) => src[t * 3 + j] === a && src[t * 3 + ((j + 1) % 3)] === b);
      const c = src[t * 3 + ((k + 2) % 3)];
      const f = F.slice(0, 14).indexOf(c);
      if (id[c] < 0) { S.code.push(i << 4); fresh(c, a, b, o); } else if (f >= 0) S.code.push((i << 4) | (f + 1)); else { S.code.push((i << 4) | 15); far(c); }
      done[t] = 1;
      order.push([a, b, c]);
      edge(c, b, a);
      edge(a, c, b);
      last = id[c];
    } else {
      while (done[scan]) scan++;
      const [a, b, c] = src.subarray(scan * 3, scan * 3 + 3);
      S.code.push(240);
      for (const v of [a, b, c]) {
        const f = F.slice(0, 16).indexOf(v);
        if (id[v] < 0) { S.loose.push(0); fresh(v); } else if (f >= 0) S.loose.push(f + 1); else { S.loose.push(17); far(v); }
        last = id[v];
      }
      done[scan] = 1;
      order.push([a, b, c]);
      edge(b, a, c);
      edge(c, b, a);
      edge(a, c, b);
    }
    F = F.slice(0, 16);
  }
  parts[name] = { v: back.length, t: nt, bits, lo: e.lo, hi: e.hi, ...(e.extra ? { extra: e.extra } : {}) };
  check[name] = { back, order, q16, n8, orig, e };
}

const streams = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.length]));
let head = Buffer.from(JSON.stringify({ streams, parts }));
head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
const len = Buffer.alloc(4);
len.writeUInt32LE(head.length);
const out = Buffer.concat([len, head, ...Object.values(S).map((v) => Buffer.from(v))]);

// Ida y vuelta: lo que se lee tiene que ser lo mismo que se horneó.
const t0 = performance.now();
const R = readPack(out.buffer.slice(out.byteOffset, out.byteOffset + out.length));
const ms = performance.now() - t0;
let worst = 0;
let worstN = 1;
for (const [name, { back, order, q16, n8, orig, e }] of Object.entries(check)) {
  const r = R[name];
  back.forEach((v, i) => {
    let dot = 0;
    for (let k = 0; k < 3; k++) {
      worst = Math.max(worst, Math.abs(r.position[i * 3 + k] - (e.lo[k] + (q16[v * 3 + k] / 65535) * (e.hi[k] - e.lo[k]))));
      if (Math.abs(r.color[i * 3 + k] - orig[v * 3 + k]) > 1) throw new Error(`${name}: color distinto en ${i}`);
      dot += r.normal[i * 3 + k] * n8[v * 3 + k];
    }
    const L = Math.hypot(...n8.subarray(v * 3, v * 3 + 3));
    if (L > 60) worstN = Math.min(worstN, dot / (L * Math.hypot(...r.normal.subarray(i * 3, i * 3 + 3))));
  });
  order.forEach((tri, t) => tri.forEach((v, k) => { if (back[r.index[t * 3 + k]] !== v) throw new Error(`${name}: triángulo ${t} distinto`); }));
}
if (worst > 0.001 || worstN < 0.995) throw new Error(`Se perdió precisión: ${worst} m, normal ${worstN}`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out);
const kb = (n) => `${Math.round(n / 1000)} kB`;
console.log(`${OUT}: ${kb(d.length)} → ${kb(out.length)} (Brotli: ${kb(brotliCompressSync(d, { params: { 1: 5 } }).length)} → ${kb(brotliCompressSync(out, { params: { 1: 5 } }).length)}), error ${(worst * 1000).toFixed(2)} mm, lee en ${ms.toFixed(0)} ms`);
