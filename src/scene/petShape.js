// La forma de las mascotas, como un modelo de plastilina: cada músculo es un volumen (elipsoide o cono redondeado) y
// todos se funden entre sí, así el cuerpo es una sola superficie continua (antes eran esferas y cápsulas encastradas).
//
// scripts/esculpir-mascotas.mjs convierte esto en malla (src/modelos/mascotas.bin). Acá quedan las medidas porque
// también se usan al armar cada mascota (petRig.js): qué hueso mueve cada vértice y dónde apoyan ojos, nariz y boca.
// Si cambiás un volumen o una medida, volvé a correr el script. Medidas en metros, tamaño 1, mirando hacia +z.

// Medidas del esqueleto (petRig.js arma los huesos con esto).
export const FRAME = {
  perro: { H: 0.425, legU: 0.2, legL: 0.18, bodyL: 0.34, headUp: 0.15, legX: 0.078 },
  // Perro adulto, grande: lomo más largo, pecho hondo, cabeza más chica y hocico de verdad.
  grande: { H: 0.425, legU: 0.2, legL: 0.18, bodyL: 0.4, headUp: 0.17, legX: 0.078 },
  gato: { H: 0.36, legU: 0.17, legL: 0.15, bodyL: 0.32, headUp: 0.15, legX: 0.06 },
  otro: { H: 0.3, legU: 0.12, legL: 0.12, bodyL: 0.2, headUp: 0.1, legX: 0.075 },
};

// E: elipsoide [hueso, centro, radios, fusión]. C: cono redondeado [hueso, punto a, radio a, punto b, radio b, fusión].
const E = (bone, c, r, k = 0.04) => ({ bone, c, r, k });
const C = (bone, a, ra, b, rb, k = 0.035) => ({ bone, a, ra, b, rb, k });
const both = (f) => [1, -1].flatMap(f);

function leg(front, sd, { x, top, knee, foot, z, thigh, r, paw, out = 0.006 }) {
  const n = `${front ? 'F' : 'H'}${sd > 0 ? 'L' : 'R'}`;
  const X = sd * x;
  return [
    E(`up${n}`, [sd * (x + out), thigh.y, z + thigh.z], thigh.r, 0.05),
    C(`up${n}`, [X, top, z], r[0], [X, knee, z], r[1], 0.03),
    C(`lo${n}`, [X, knee, z], r[1], [X, foot + 0.045, z], r[2], 0.018),
    E(`paw${n}`, [X, paw[1] * 0.96, z + paw[2] * 0.32], paw, 0.018),
    // Deditos.
    ...[-1, 0, 1].map((t) => E(`paw${n}`, [X + t * paw[0] * 0.58, paw[1] * 0.72, z + paw[2] * (1.06 - Math.abs(t) * 0.12)], [paw[0] * 0.36, paw[1] * 0.68, paw[0] * 0.44], 0.007)),
  ];
}

const DOG = [
  E('hips', [0, 0.415, -0.17], [0.125, 0.135, 0.16]),
  E('mid', [0, 0.405, -0.02], [0.122, 0.128, 0.2]),
  E('chest', [0, 0.415, 0.13], [0.138, 0.16, 0.16], 0.05),
  E('chest', [0, 0.4, 0.22], [0.09, 0.11, 0.085], 0.05), // pecho
  C('neck', [0, 0.485, 0.2], 0.1, [0, 0.63, 0.3], 0.088, 0.06),
  E('head', [0, 0.705, 0.325], [0.138, 0.124, 0.136], 0.045),
  ...both((s) => [E('head', [s * 0.062, 0.652, 0.375], [0.066, 0.058, 0.072], 0.04)]),
  C('head', [0, 0.658, 0.41], 0.066, [0, 0.652, 0.487], 0.05, 0.04), // hocico
  ...both((s) => [E('head', [s * 0.024, 0.638, 0.488], [0.032, 0.031, 0.042], 0.014)]), // belfos
  C('head', [0, 0.615, 0.41], 0.036, [0, 0.611, 0.482], 0.024, 0.016), // mentón
  ...both((s) => leg(1, s, { x: 0.08, top: 0.34, knee: 0.185, foot: 0.005, z: 0.21, thigh: { y: 0.36, z: -0.03, r: [0.056, 0.105, 0.082] }, r: [0.056, 0.045, 0.041], paw: [0.05, 0.036, 0.062] })),
  ...both((s) => leg(0, s, { x: 0.08, top: 0.31, knee: 0.195, foot: 0.005, z: -0.19, thigh: { y: 0.345, z: 0.01, r: [0.064, 0.115, 0.098] }, r: [0.06, 0.044, 0.038], paw: [0.048, 0.035, 0.06] })),
  E('hips', [0, 0.495, -0.3], [0.04, 0.038, 0.04], 0.05), // raíz de la cola
];

const BIGDOG = [
  E('hips', [0, 0.418, -0.2], [0.113, 0.133, 0.16]),
  E('mid', [0, 0.405, -0.02], [0.11, 0.12, 0.24]),
  E('chest', [0, 0.405, 0.15], [0.13, 0.172, 0.18], 0.05),
  E('chest', [0, 0.39, 0.255], [0.082, 0.118, 0.085], 0.05), // pecho
  C('neck', [0, 0.485, 0.22], 0.108, [0, 0.635, 0.325], 0.086, 0.06),
  E('head', [0, 0.706, 0.345], [0.108, 0.094, 0.115], 0.04),
  ...both((s) => [E('head', [s * 0.05, 0.668, 0.38], [0.054, 0.05, 0.066], 0.035)]), // cachetes
  ...both((s) => [E('head', [s * 0.036, 0.742, 0.405], [0.032, 0.02, 0.032], 0.03)]), // cejas
  C('head', [0, 0.676, 0.42], 0.054, [0, 0.668, 0.545], 0.036, 0.035), // hocico
  ...both((s) => [E('head', [s * 0.021, 0.65, 0.538], [0.027, 0.029, 0.05], 0.014)]), // belfos
  C('head', [0, 0.632, 0.42], 0.036, [0, 0.618, 0.522], 0.021, 0.014), // mentón
  ...both((s) => leg(1, s, { x: 0.08, top: 0.34, knee: 0.185, foot: 0.005, z: 0.24, thigh: { y: 0.36, z: -0.03, r: [0.054, 0.115, 0.082] }, r: [0.053, 0.043, 0.039], paw: [0.049, 0.036, 0.062] })),
  ...both((s) => leg(0, s, { x: 0.08, top: 0.31, knee: 0.195, foot: 0.005, z: -0.22, thigh: { y: 0.345, z: 0.01, r: [0.062, 0.118, 0.1] }, r: [0.058, 0.042, 0.036], paw: [0.047, 0.035, 0.06] })),
  E('hips', [0, 0.49, -0.335], [0.04, 0.038, 0.04], 0.05), // raíz de la cola
];

const CAT = [
  E('hips', [0, 0.355, -0.16], [0.1, 0.112, 0.145]),
  E('mid', [0, 0.35, -0.01], [0.097, 0.108, 0.19]),
  E('chest', [0, 0.36, 0.13], [0.102, 0.122, 0.135], 0.045),
  E('chest', [0, 0.355, 0.2], [0.07, 0.088, 0.07], 0.045),
  C('neck', [0, 0.42, 0.2], 0.078, [0, 0.56, 0.29], 0.074, 0.05),
  E('head', [0, 0.632, 0.318], [0.142, 0.116, 0.118], 0.035),
  ...both((s) => [E('head', [s * 0.074, 0.6, 0.335], [0.064, 0.056, 0.068], 0.035)]), // cachetes
  E('head', [0, 0.612, 0.405], [0.05, 0.038, 0.05], 0.035),
  ...both((s) => [E('head', [s * 0.025, 0.592, 0.436], [0.034, 0.026, 0.026], 0.012)]), // almohadillas de los bigotes
  E('head', [0, 0.572, 0.42], [0.026, 0.02, 0.026], 0.014),
  ...both((s) => leg(1, s, { x: 0.06, top: 0.29, knee: 0.155, foot: 0.005, z: 0.2, thigh: { y: 0.31, z: -0.02, r: [0.043, 0.085, 0.062] }, r: [0.043, 0.036, 0.033], paw: [0.041, 0.03, 0.05], out: 0.004 })),
  ...both((s) => leg(0, s, { x: 0.062, top: 0.27, knee: 0.165, foot: 0.005, z: -0.18, thigh: { y: 0.3, z: 0.015, r: [0.052, 0.098, 0.086] }, r: [0.05, 0.037, 0.032], paw: [0.04, 0.03, 0.05], out: 0.005 })),
  E('hips', [0, 0.42, -0.285], [0.03, 0.03, 0.035], 0.045),
];

const BUNNY = [
  E('hips', [0, 0.285, -0.1], [0.15, 0.152, 0.16], 0.05),
  E('chest', [0, 0.29, 0.07], [0.12, 0.132, 0.14], 0.05),
  C('neck', [0, 0.35, 0.13], 0.09, [0, 0.45, 0.22], 0.082, 0.05),
  E('head', [0, 0.51, 0.255], [0.126, 0.118, 0.132], 0.04),
  ...both((s) => [E('head', [s * 0.062, 0.478, 0.3], [0.066, 0.06, 0.07], 0.035)]),
  E('head', [0, 0.488, 0.365], [0.045, 0.036, 0.036], 0.03),
  ...both((s) => [E('head', [s * 0.021, 0.474, 0.378], [0.029, 0.024, 0.024], 0.01)]),
  ...both((s) => leg(1, s, { x: 0.075, top: 0.22, knee: 0.125, foot: 0.005, z: 0.14, thigh: { y: 0.23, z: -0.02, r: [0.045, 0.07, 0.06] }, r: [0.044, 0.038, 0.035], paw: [0.041, 0.032, 0.05] })),
  ...both((s) => leg(0, s, { x: 0.085, top: 0.22, knee: 0.125, foot: 0.005, z: -0.12, thigh: { y: 0.215, z: 0.02, r: [0.07, 0.115, 0.12] }, r: [0.05, 0.042, 0.038], paw: [0.045, 0.032, 0.085] })),
];

export const SHAPES = { perro: DOG, grande: BIGDOG, gato: CAT, otro: BUNNY };

const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function dist(p, x, y, z) {
  if (p.c) {
    const X = (x - p.c[0]) / p.r[0];
    const Y = (y - p.c[1]) / p.r[1];
    const Z = (z - p.c[2]) / p.r[2];
    const k0 = len(X, Y, Z);
    const k1 = len(X / p.r[0], Y / p.r[1], Z / p.r[2]);
    return k1 < 1e-9 ? -Math.min(...p.r) : (k0 * (k0 - 1)) / k1;
  }
  const { a, b } = p;
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return len(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (p.ra + (p.rb - p.ra) * t);
}

// Distancia a la superficie fundida (negativa adentro).
export function field(prims, x, y, z) {
  let d = 1e3;
  for (const p of prims) {
    const e = dist(p, x, y, z);
    const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
    d = Math.min(d, e) - h * h * p.k * 0.25;
  }
  return d;
}

// Dónde toca la superficie una línea que viene de adelante, en (x, y): para apoyar ojos, nariz y boca.
export function frontZ(prims, x, y, from = 0.75) {
  let z = from;
  for (let i = 0; i < 60; i++) {
    const d = field(prims, x, y, z);
    if (d < 0.0004) break;
    z -= d * 0.9;
    if (z < 0) return null;
  }
  return z;
}

// Cuánto lo mueve cada hueso: los volúmenes más cercanos, con una transición suave (codos y cuello sin quiebres).
export function influences(prims, x, y, z, soft = 0.017) {
  const m = new Map();
  let min = 1e3;
  const ds = prims.map((p) => { const d = dist(p, x, y, z); if (d < min) min = d; return d; });
  prims.forEach((p, i) => {
    const w = Math.exp(-(ds[i] - min) / soft);
    if (w > 0.02) m.set(p.bone, Math.max(m.get(p.bone) || 0, w));
  });
  if (m.has('mid')) {
    // La panza cuelga de la cadera y del pecho, según dónde está.
    const w = m.get('mid');
    m.delete('mid');
    const f = Math.max(0, Math.min(1, (z + 0.12) / 0.2));
    m.set('hips', (m.get('hips') || 0) + w * (1 - f));
    m.set('chest', (m.get('chest') || 0) + w * f);
  }
  const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((a, t) => a + t[1], 0);
  return top.map(([b, w]) => [b, w / sum]);
}

// ---------- de la plastilina a la malla ----------
const axis = (from, to, step) => { const a = [from]; while (a[a.length - 1] < to) a.push(a[a.length - 1] + step(a[a.length - 1])); return a; };
const GRID = {
  perro: (c) => ({ x: axis(-0.18, 0.18, () => 0.0155 * c), y: axis(-0.02, 0.86, (y) => (y < 0.085 ? 0.0125 : y < 0.52 ? 0.0225 : 0.0142) * c), z: axis(-0.37, 0.57, (z) => (z > 0.3 ? 0.0138 : 0.0225) * c) }),
  grande: (c) => ({ x: axis(-0.18, 0.18, () => 0.0155 * c), y: axis(-0.02, 0.86, (y) => (y < 0.085 ? 0.0125 : y < 0.52 ? 0.0225 : 0.0138) * c), z: axis(-0.41, 0.63, (z) => (z > 0.33 ? 0.0134 : 0.0225) * c) }),
  gato: (c) => ({ x: axis(-0.17, 0.17, () => 0.0142 * c), y: axis(-0.02, 0.78, (y) => (y < 0.075 ? 0.0112 : y < 0.48 ? 0.02 : 0.013) * c), z: axis(-0.34, 0.5, (z) => (z > 0.28 ? 0.0126 : 0.02) * c) }),
  otro: (c) => ({ x: axis(-0.205, 0.205, () => 0.0158 * c), y: axis(-0.02, 0.66, (y) => (y < 0.075 ? 0.0125 : y < 0.36 ? 0.021 : 0.014) * c), z: axis(-0.3, 0.45, (z) => (z > 0.2 ? 0.014 : 0.0205) * c) }),
};

// La superficie, por redes (surface nets) sobre una grilla más fina en la cara y las patas; cada vértice se acomoda después
// justo en la superficie. `coarse`: grilla más gruesa (más rápida). En el color va la sombra de los rincones.
export function sculpt(kind, coarse = 1) {
  const P = SHAPES[kind];
  const { x: X, y: Y, z: Z } = GRID[kind](coarse);
  const [nx, ny, nz] = [X.length, Y.length, Z.length];
  const id = (i, j, k) => i + nx * (j + ny * k);
  const F = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = field(P, X[i], Y[j], Z[k]);
  const grad = (x, y, z) => {
    const h = 0.0015;
    const g = [field(P, x + h, y, z) - field(P, x - h, y, z), field(P, x, y + h, z) - field(P, x, y - h, z), field(P, x, y, z + h) - field(P, x, y, z - h)];
    const l = Math.hypot(...g) || 1;
    return g.map((v) => v / l);
  };
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [];
    for (let c = 0; c < 8; c++) v.push(F[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
    if (v.every((d) => d > 0) || v.every((d) => d <= 0)) continue;
    const s = [0, 0, 0];
    let n = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (b === a || (v[a] > 0) === (v[b] > 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      const at = (c) => [X[i + (c & 1)], Y[j + ((c >> 1) & 1)], Z[k + (c >> 2)]];
      const [A, B] = [at(a), at(b)];
      for (let q = 0; q < 3; q++) s[q] += A[q] + (B[q] - A[q]) * t;
      n++;
    }
    let p = s.map((c) => c / n);
    for (let it = 0; it < 4; it++) { const d = field(P, ...p); const g = grad(...p); p = p.map((c, q) => c - g[q] * d * 0.8); }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(...p);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some((v) => v < 0)) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] > 0;
    if (s !== F[id(i + 1, j, k)] > 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], s);
    if (s !== F[id(i, j + 1, k)] > 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], s);
    if (s !== F[id(i, j, k + 1)] > 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], s);
  }
  const nv = pos.length / 3;
  const nor = [];
  const col = [];
  for (let v = 0; v < nv; v++) {
    const p = pos.slice(v * 3, v * 3 + 3);
    const g = grad(...p);
    nor.push(...g);
    let occ = 0;
    for (const h of [0.02, 0.045, 0.08, 0.13]) occ += Math.max(0, 1 - field(P, p[0] + g[0] * h, p[1] + g[1] * h, p[2] + g[2] * h) / h) / 4;
    const ao = Math.round(255 * Math.max(0, 1 - occ * 0.95));
    col.push(ao, ao, ao);
  }
  return { pos, nor, col, idx, nv };
}

