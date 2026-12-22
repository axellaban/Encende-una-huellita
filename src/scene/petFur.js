// El pelo de las mascotas en mechones modelados: cada uno es una hojita con lomo (tres caras y punta) que nace de la piel, se
// peina hacia atrás y hacia abajo y se despega en la punta. Van en la misma malla y con los mismos huesos que el cuerpo, así
// se mueven con él y no suman dibujos. Es lo que hace que un peludo se vea peludo también en el celular, donde no hay capas
// de pelo. petRig.js decide cuántos, qué largo y de qué color según cómo era cada una.
import * as THREE from 'three';

// Cuántos mechones según la calidad (1 = todos): más separados y más anchos cuando son menos.
let detail = 1;
export function setTufts(k) { detail = k; }
export const tuftDetail = () => detail;

const RINGS = [[0, 0.5], [0, 0.34, 0.7]]; // los cortos llevan un tramo menos
const v0 = new THREE.Vector3();
const side = new THREE.Vector3();
const at = new THREE.Vector3();

export function createTufts() {
  const pos = []; const nor = []; const col = []; const si = []; const sw = []; const fx = []; const idx = [];
  return {
    get count() { return idx.length; },
    // P: raíz, N: hacia afuera, D: hacia dónde se peina, len/w: largo y ancho, c0 → c1: color de la raíz a la punta,
    // skin/weight: huesos (4 y 4), lift: cuánto se despega, curl: para dónde se ladea la punta.
    add(P, N, D, len, w, c0, c1, skin, weight, { lift = 0.35, curl = 0, fuzz = 0.004, glow = 0, fine = false } = {}) {
      const o = pos.length / 3;
      side.crossVectors(D, N).normalize();
      const put = (n, k) => {
        pos.push(at.x, at.y, at.z);
        nor.push(n.x, n.y, n.z);
        const g = 0.72 + 0.42 * Math.min(1, k * 1.5);
        col.push((c0.r + (c1.r - c0.r) * k) * g, (c0.g + (c1.g - c0.g) * k) * g, (c0.b + (c1.b - c0.b) * k) * g);
        for (let q = 0; q < 4; q++) { si.push(skin[q] || 0); sw.push(weight[q] || 0); }
        fx.push(glow, fuzz * (1 - k * 0.6));
      };
      const mid = (t) => at.copy(P).addScaledVector(D, len * t * (1 - 0.06 * t))
        .addScaledVector(N, lift * len * (Math.sin(t * 2.2) * 0.62 + t * t * 0.12) - w * 0.25)
        .addScaledVector(side, curl * len * t * t);
      const ring = RINGS[fine ? 1 : 0];
      for (const t of ring) {
        const W = w * (t === 0 ? 0.4 : t < 0.6 ? 0.5 : 0.34);
        const h = W * 0.5;
        mid(t).addScaledVector(side, -W); put(v0.copy(N).multiplyScalar(0.9).addScaledVector(side, -0.42).normalize(), t);
        mid(t).addScaledVector(N, h); put(v0.copy(N).addScaledVector(D, 0.12).normalize(), t);
        mid(t).addScaledVector(side, W); put(v0.copy(N).multiplyScalar(0.9).addScaledVector(side, 0.42).normalize(), t);
      }
      mid(1); put(v0.copy(N).addScaledVector(D, 0.25).normalize(), 1);
      const m = ring.length - 1;
      for (let r = 0; r < m; r++) for (let q = 0; q < 2; q++) {
        const a = o + r * 3 + q;
        idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
      const e = o + m * 3;
      idx.push(e, e + 1, e + 3, e + 1, e + 2, e + 3);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2));
      g.setIndex(idx);
      return g;
    },
  };
}

// Elige raíces repartidas parejo sobre la piel. `gap(i)`: distancia al vecino en el vértice i (0: ahí no van mechones).
export function scatter(n, pos, gap) {
  const cell = 0.03;
  const grid = new Map();
  const key = (x, y, z) => (Math.floor(x / cell) + 64) + 128 * ((Math.floor(y / cell) + 64) + 128 * (Math.floor(z / cell) + 64));
  const out = [];
  let i = 0;
  const jump = 7919 % n || 1; // recorrida salteada, siempre la misma
  for (let k = 0; k < n; k++, i = (i + jump) % n) {
    const r = gap(i);
    if (!r) continue;
    const x = pos[i * 3]; const y = pos[i * 3 + 1]; const z = pos[i * 3 + 2];
    const m = Math.ceil(r / cell);
    let free = true;
    for (let a = -m; a <= m && free; a++) for (let b = -m; b <= m && free; b++) for (let c = -m; c <= m && free; c++) {
      for (const j of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) || []) {
        if ((pos[j * 3] - x) ** 2 + (pos[j * 3 + 1] - y) ** 2 + (pos[j * 3 + 2] - z) ** 2 < r * r) { free = false; break; }
      }
    }
    if (!free) continue;
    const h = key(x, y, z);
    if (grid.has(h)) grid.get(h).push(i); else grid.set(h, [i]);
    out.push(i);
  }
  return out;
}
