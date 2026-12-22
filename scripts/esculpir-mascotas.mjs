// Convierte la "plastilina" de src/scene/petShape.js en mallas y las guarda achicadas (src/modelos/mascotas.bin).
//   node scripts/esculpir-mascotas.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { SHAPES, sculpt } from '../src/scene/petShape.js';

const head = {};
const blobs = [];
let at = 0;
const put = (b) => { const o = at; const pad = (4 - (b.length % 4)) % 4; blobs.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
for (const kind of Object.keys(SHAPES)) {
  const m = sculpt(kind);
  const lo = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.min(a, v) : a), 9));
  const hi = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.max(a, v) : a), -9));
  head[kind] = {
    vertices: m.nv, triangles: m.idx.length / 3, lo, hi, i32: false,
    pos: put(Buffer.from(Uint16Array.from(m.pos, (v, i) => Math.round(((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3])) * 65535)).buffer)),
    nor: put(Buffer.from(Int8Array.from(m.nor, (v) => Math.round(v * 127)).buffer)),
    col: put(Buffer.from(Uint8Array.from(m.col))),
    idx: put(Buffer.from(Uint16Array.from(m.idx).buffer)),
  };
  console.log(kind, m.nv, 'vértices', m.idx.length / 3, 'triángulos');
}
let h = Buffer.from(JSON.stringify(head));
h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
const n = Buffer.alloc(4);
n.writeUInt32LE(h.length);
mkdirSync('blender/salida', { recursive: true });
writeFileSync('blender/salida/mascotas.bin', Buffer.concat([n, h, ...blobs]));
const r = spawnSync(process.execPath, ['scripts/empaquetar-modelos.mjs', 'blender/salida/mascotas.bin', 'src/modelos/mascotas.bin'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
