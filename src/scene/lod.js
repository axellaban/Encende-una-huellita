// De lejos, menos triángulos: junta los puntos de una malla que caen en el mismo cubito (`cell` metros) y tira los
// triángulos que quedan aplastados. No es prolijo de cerca, pero a la distancia en que el cubito mide menos que un par
// de píxeles no se nota nada y la pieza pesa la cuarta parte. Dura unos milisegundos: se hace una vez, al armar.
import * as THREE from 'three';

export function farGeometry(geo, cell) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const n = pos.count;
  const ids = new Map();
  const rep = new Uint32Array(n);
  const first = [];
  const sum = []; // x, y, z, nx, ny, nz, cuántos
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = nor ? nor.getX(i) : 0;
    const ny = nor ? nor.getY(i) : 1;
    const nz = nor ? nor.getZ(i) : 0;
    // (Los que miran para lados opuestos no se juntan: si no, una lámina fina se queda sin luz.)
    const key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)},${(nx > 0 ? 1 : 0) + (ny > 0 ? 2 : 0) + (nz > 0 ? 4 : 0)}`;
    let k = ids.get(key);
    if (k === undefined) { k = first.length; ids.set(key, k); first.push(i); sum.push([0, 0, 0, 0, 0, 0, 0]); }
    rep[i] = k;
    const s = sum[k];
    s[0] += x; s[1] += y; s[2] += z; s[3] += nx; s[4] += ny; s[5] += nz; s[6]++;
  }
  const out = new THREE.BufferGeometry();
  const N = first.length;
  for (const [name, a] of Object.entries(geo.attributes)) {
    if (a.isInstancedBufferAttribute) { out.setAttribute(name, a); continue; }
    const w = a.itemSize;
    const b = new Float32Array(N * w);
    for (let k = 0; k < N; k++) for (let j = 0; j < w; j++) b[k * w + j] = a.getComponent(first[k], j);
    out.setAttribute(name, new THREE.BufferAttribute(b, w));
  }
  const p = out.attributes.position;
  const q = out.attributes.normal;
  sum.forEach((s, k) => {
    p.setXYZ(k, s[0] / s[6], s[1] / s[6], s[2] / s[6]);
    const l = Math.hypot(s[3], s[4], s[5]);
    if (q && l > 1e-4) q.setXYZ(k, s[3] / l, s[4] / l, s[5] / l);
  });
  const idx = [];
  const seen = new Set();
  const at = geo.index ? (i) => geo.index.getX(i) : (i) => i;
  const total = geo.index ? geo.index.count : n;
  for (let i = 0; i < total; i += 3) {
    const a = rep[at(i)];
    const b = rep[at(i + 1)];
    const c = rep[at(i + 2)];
    if (a === b || b === c || a === c) continue;
    const m = Math.min(a, b, c);
    const key = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    idx.push(a, b, c);
  }
  out.setIndex(idx);
  out.userData = geo.userData;
  return out;
}
