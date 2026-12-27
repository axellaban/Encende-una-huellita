// Convierte la "plastilina" del Fausto gigante (src/scene/guardianshape.js) en mallas y las guarda achicadas (src/modelos/guardian.bin).
//   node scripts/esculpir-guardian.mjs
// Correrlo si se toca un volumen de guardianshape.js o la cabeza (`HEAD`) en guardianplan.js.
import { writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { sculpt, neckRing, chestLine } from '../src/scene/guardianshape.js';

const K = 4; // se guarda cuatro veces más grande: así el redondeo del empaque no se nota a 112 m de alto
const round = (v) => Math.round(v * 1e4) / 1e4;
const ring = neckRing().map(({ p, n }) => [...p, ...n].map(round));
const head = {};
const blobs = [];
let at = 0;
const put = (b) => { const o = at; const pad = (4 - (b.length % 4)) % 4; blobs.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
for (const [name, c] of [['piel', 1.2], ['lejos', 1.9]]) {
  const m = sculpt(c);
  m.pos = m.pos.map((v) => v * K);
  const lo = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.min(a, v) : a), 9));
  const hi = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.max(a, v) : a), -9));
  head[name] = {
    vertices: m.nv, triangles: m.idx.length / 3, lo, hi, i32: false,
    pos: put(Buffer.from(Uint16Array.from(m.pos, (v, i) => Math.round(((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3])) * 65535)).buffer)),
    nor: put(Buffer.from(Int8Array.from(m.nor, (v) => Math.round(v * 127)).buffer)),
    col: put(Buffer.from(Uint8Array.from(m.col))),
    idx: put(Buffer.from(Uint16Array.from(m.idx).buffer)),
    extra: name === 'piel' ? { k: K, ring, front: chestLine().map((q) => q.map(round)) } : { k: K },
  };
  if (m.nv > 65535) throw new Error('demasiados vértices');
  console.log(name, m.nv, 'vértices', m.idx.length / 3, 'triángulos');
}
let h = Buffer.from(JSON.stringify(head));
h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
const n = Buffer.alloc(4);
n.writeUInt32LE(h.length);
mkdirSync('blender/salida', { recursive: true });
writeFileSync('blender/salida/guardian.bin', Buffer.concat([n, h, ...blobs]));
const r = spawnSync(process.execPath, ['scripts/empaquetar-modelos.mjs', 'blender/salida/guardian.bin', 'src/modelos/guardian.bin'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
