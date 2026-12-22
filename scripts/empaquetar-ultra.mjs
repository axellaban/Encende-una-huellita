// Achica los modelos del nivel Ultra: blender/salida/models.bin → public/ultra/models.bin (lo lee src/meshpack.js).
//   node scripts/empaquetar-ultra.mjs
// Pasa el formato de bake_models.py al que entiende empaquetar-modelos.mjs (que comprime, vuelve a leer y compara). La oclusión
// viaja como color gris, las piezas de dos materiales (`split`) como dos partes (`pieza` y `pieza#2`), y las que la app ya no usa
// (`char_*`: el personaje se arma en código) no van.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const d = readFileSync('blender/salida/models.bin');
const hl = d.readUInt32LE(0);
const head = JSON.parse(d.subarray(4, 4 + hl).toString());
const cut = (o, n) => d.buffer.slice(d.byteOffset + 4 + hl + o, d.byteOffset + 4 + hl + o + n);
const out = {};
const blobs = [];
let at = 0;
const add = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const o = at; blobs.push(b); at += b.length; const pad = (4 - (at % 4)) % 4; if (pad) { blobs.push(Buffer.alloc(pad)); at += pad; } return o; };

for (const [name, e] of Object.entries(head)) {
  if (name.startsWith('char_')) continue;
  const pos = new Float32Array(cut(e.pos, e.vertices * 12));
  const nor = new Float32Array(cut(e.nor, e.vertices * 12));
  const ao = new Uint8Array(cut(e.ao, e.vertices));
  const idx = new Uint32Array(cut(e.idx, e.triangles * 12));
  const runs = e.split ? [[name, 0, e.split], [`${name}#2`, e.split, e.triangles]] : [[name, 0, e.triangles]];
  for (const [part, t0, t1] of runs) {
    // Sólo los vértices que usa esta parte.
    const map = new Map();
    const tri = Uint32Array.from(idx.subarray(t0 * 3, t1 * 3), (v) => { if (!map.has(v)) map.set(v, map.size); return map.get(v); });
    const from = [...map.keys()];
    const lo = [0, 1, 2].map((k) => from.reduce((m, v) => Math.min(m, pos[v * 3 + k]), Infinity));
    const hi = [0, 1, 2].map((k) => from.reduce((m, v) => Math.max(m, pos[v * 3 + k]), -Infinity));
    const q = new Uint16Array(from.length * 3);
    const n8 = new Int8Array(from.length * 3);
    const col = new Uint8Array(from.length * 3);
    from.forEach((v, i) => {
      for (let k = 0; k < 3; k++) {
        q[i * 3 + k] = Math.round(((pos[v * 3 + k] - lo[k]) / (hi[k] - lo[k] || 1)) * 65535);
        n8[i * 3 + k] = Math.round(nor[v * 3 + k] * 127);
        col[i * 3 + k] = ao[v];
      }
    });
    out[part] = { vertices: from.length, triangles: t1 - t0, lo, hi, i32: true, pos: add(q), nor: add(n8), col: add(col), idx: add(tri) };
  }
}
const h = Buffer.from(JSON.stringify(out));
const len = Buffer.alloc(4);
const pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32);
len.writeUInt32LE(h.length + pad.length);
const dir = mkdtempSync(join(tmpdir(), 'ultra-'));
writeFileSync(join(dir, 'ultra.bin'), Buffer.concat([len, h, pad, ...blobs]));
execFileSync(process.execPath, ['scripts/empaquetar-modelos.mjs', join(dir, 'ultra.bin'), 'public/ultra/models.bin'], { stdio: 'inherit' });
rmSync(dir, { recursive: true });
