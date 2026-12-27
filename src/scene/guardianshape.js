// El Fausto gigante, como un modelo de plastilina (la misma idea que petShape.js, pero esculpido aparte y mirando su foto):
// sentado, el pecho en alto, el cuello largo, la cabeza ancha con el hocico largo y las orejas abiertas para los costados.
//
// Sólo lo usan scripts/esculpir-guardian.mjs (que lo convierte en src/modelos/guardian.bin) y /lab/guardian.html: la app baja la
// malla ya hecha. Las medidas que también necesita la app están en guardianplan.js.
//
// Medidas: 1 = de los pies a la coronilla. Mira hacia +z. La cabeza se esculpe en sus propias medidas (1 = ancho del cráneo),
// derecha, y después se apoya en el cuello con `HEAD`.
import { HEAD, headLocal, headWorld } from './guardianplan.js';

const E = (c, r, k = 0.03, rx = 0) => ({ t: 0, c, r, k, s: Math.sin(rx), co: Math.cos(rx) });
const C = (a, ra, b, rb, k = 0.03) => ({ t: 1, a, ra, b, rb, k });
const both = (f) => [1, -1].flatMap(f);

// ---------- la cabeza ----------
const SKULL = [
  E([0, -0.02, 0.02], [0.485, 0.41, 0.5], 0.1),
  E([0, 0.12, 0.27], [0.37, 0.245, 0.3], 0.2), // frente ancha y casi chata
  ...both((s) => [
    E([s * 0.25, 0.15, 0.42], [0.16, 0.085, 0.13], 0.16), // cejas
    E([s * 0.37, -0.14, 0.26], [0.14, 0.19, 0.32], 0.16), // pómulos
    E([s * 0.3, -0.3, 0.12], [0.18, 0.2, 0.32], 0.16), // quijada
  ]),
  C([0, -0.16, 0.42], 0.285, [0, -0.205, 1.08], 0.215, 0.16), // hocico
  C([0, -0.01, 0.46], 0.15, [0, -0.07, 1.16], 0.12, 0.14), // el lomo del hocico
  ...both((s) => [
    C([s * 0.17, -0.29, 0.56], 0.155, [s * 0.125, -0.28, 1.1], 0.142, 0.08), // belfos
    E([s * 0.27, -0.35, 0.46], [0.08, 0.075, 0.13], 0.08), // la comisura
  ]),
  C([0, -0.42, 0.34], 0.2, [0, -0.445, 0.98], 0.125, 0.05), // mentón
  E([0, -0.44, 0.9], [0.185, 0.11, 0.2], 0.05),
  E([0, -0.06, 1.235], [0.165, 0.125, 0.1], 0.035), // trufa
];
// Lo que se saca: las cuencas de los ojos (los ojos y los párpados se arman en guardian.js) y los agujeros de la nariz.
const HOLES = both((s) => [
  E([s * 0.3, 0.008, 0.57], [0.103, 0.085, 0.105], 0.07),
  E([s * 0.08, -0.075, 1.35], [0.05, 0.043, 0.05], 0.035),
]);

// ---------- el cuerpo ----------
function toes(x, z, w, h, l) {
  // Cuatro dedos con su nudillo: los dos del medio, más adelante.
  return [-1.5, -0.5, 0.5, 1.5].flatMap((t) => {
    const tz = z + l * (0.92 - Math.abs(t) * 0.17);
    const tx = x + t * w * 0.5;
    return [
      E([tx, h * 0.92, tz - l * 0.12], [w * 0.29, h * 0.86, l * 0.42], 0.007, 0.25),
      E([tx, h * 0.62, tz + l * 0.2], [w * 0.27, h * 0.6, l * 0.26], 0.006),
    ];
  });
}
const BODY = [
  E([0, 0.575, 0.02], [0.128, 0.155, 0.125], 0.07, -0.25), // pecho
  E([0, 0.5, 0.1], [0.078, 0.115, 0.066], 0.06), // la quilla del pecho
  E([0, 0.435, -0.075], [0.122, 0.2, 0.135], 0.07, -0.45), // costillas
  E([0, 0.3, -0.165], [0.105, 0.17, 0.12], 0.07, -0.5), // panza
  E([0, 0.155, -0.255], [0.125, 0.135, 0.13], 0.07), // cadera
  C([0, 0.655, -0.045], 0.062, [0, 0.33, -0.262], 0.05, 0.07), // el espinazo
  C([0, 0.66, -0.005], 0.094, [0, 0.845, 0.062], 0.062, 0.07), // cuello
  C([0, 0.6, 0.075], 0.062, [0, 0.79, 0.1], 0.044, 0.07), // garganta
  ...both((s) => [
    C([s * 0.04, 0.62, 0.055], 0.05, [s * 0.036, 0.8, 0.06], 0.036, 0.06), // los músculos del cuello
    E([s * 0.088, 0.57, -0.005], [0.044, 0.12, 0.082], 0.06, -0.2), // paleta
    C([s * 0.091, 0.51, 0.045], 0.053, [s * 0.093, 0.41, 0.01], 0.045, 0.06), // brazo
    C([s * 0.095, 0.4, 0.012], 0.043, [s * 0.085, 0.2, 0.05], 0.034, 0.03), // antebrazo
    C([s * 0.085, 0.2, 0.05], 0.034, [s * 0.082, 0.105, 0.06], 0.031, 0.02),
    E([s * 0.082, 0.105, 0.063], [0.0315, 0.036, 0.0315], 0.03), // muñeca
    C([s * 0.082, 0.1, 0.062], 0.029, [s * 0.082, 0.042, 0.082], 0.031, 0.02),
    E([s * 0.083, 0.03, 0.102], [0.042, 0.031, 0.05], 0.018), // mano
    ...toes(s * 0.083, 0.102, 0.043, 0.027, 0.052),
    // La pata de atrás, doblada: muslo, rodilla, garrón y el pie apoyado para adelante.
    E([s * 0.118, 0.17, -0.185], [0.062, 0.14, 0.12], 0.05, 0.5),
    E([s * 0.142, 0.205, -0.085], [0.044, 0.066, 0.068], 0.05),
    C([s * 0.145, 0.19, -0.075], 0.045, [s * 0.148, 0.055, -0.215], 0.028, 0.03),
    C([s * 0.148, 0.03, -0.22], 0.028, [s * 0.156, 0.03, -0.02], 0.03, 0.02),
    E([s * 0.158, 0.027, 0.01], [0.038, 0.027, 0.048], 0.018),
    ...toes(s * 0.158, 0.008, 0.039, 0.024, 0.05),
  ]),
  E([0, 0.085, -0.355], [0.034, 0.034, 0.04], 0.05), // raíz de la cola
];

const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function dist(p, x, y, z) {
  if (p.t === 0) {
    x -= p.c[0]; y -= p.c[1]; z -= p.c[2];
    if (p.s) { const yy = y * p.co + z * p.s; z = z * p.co - y * p.s; y = yy; }
    const X = x / p.r[0]; const Y = y / p.r[1]; const Z = z / p.r[2];
    const k0 = len(X, Y, Z);
    const k1 = len(X / p.r[0], Y / p.r[1], Z / p.r[2]);
    return k1 < 1e-9 ? -Math.min(...p.r) : (k0 * (k0 - 1)) / k1;
  }
  const { a, b } = p;
  const bx = b[0] - a[0]; const by = b[1] - a[1]; const bz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return len(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (p.ra + (p.rb - p.ra) * t);
}
const smin = (d, e, k) => { const h = Math.max(k - Math.abs(d - e), 0) / k; return Math.min(d, e) - h * h * k * 0.25; };
function blend(prims, x, y, z, d = 1e3) {
  for (const p of prims) d = smin(d, dist(p, x, y, z), p.k);
  return d;
}
const L = [0, 0, 0];
export function headField(x, y, z) {
  let d = blend(SKULL, x, y, z);
  for (const p of HOLES) d = -smin(-d, dist(p, x, y, z), p.k);
  return d;
}
// Distancia a la superficie (negativa adentro).
export function field(x, y, z) {
  const d = blend(BODY, x, y, z);
  if (y < 0.62 || z < -0.16) return d;
  headLocal(x, y, z, L);
  return smin(d, headField(L[0], L[1], L[2]) * HEAD.W, 0.05);
}

const axis = (from, to, step) => { const a = [from]; while (a[a.length - 1] < to) a.push(a[a.length - 1] + step(a[a.length - 1])); return a; };
// La superficie, por redes, sobre una grilla más fina en la cabeza y en las manos. `c`: grilla más gruesa (la versión de lejos).
export function sculpt(c = 1) {
  const half = axis(0.0025 * c, 0.235, (x) => (x < 0.115 ? 0.0052 : 0.009) * c);
  const X = [...half.map((v) => -v).reverse(), ...half];
  const Y = axis(-0.012, 1.01, (y) => (y < 0.065 ? 0.0065 : y < 0.735 ? 0.0135 : 0.0052) * c);
  const Z = axis(-0.41, 0.43, (z) => (z < 0.03 ? 0.0125 : z < 0.17 ? 0.0066 : 0.0054) * c);
  const [nx, ny, nz] = [X.length, Y.length, Z.length];
  const id = (i, j, k) => i + nx * (j + ny * k);
  const F = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = nx >> 1; i < nx; i++) F[id(i, j, k)] = F[id(nx - 1 - i, j, k)] = field(X[i], Y[j], Z[k]);
  const grad = (x, y, z, h = 0.0012) => {
    const g = [field(x + h, y, z) - field(x - h, y, z), field(x, y + h, z) - field(x, y - h, z), field(x, y, z + h) - field(x, y, z - h)];
    const l = Math.hypot(...g) || 1;
    return g.map((v) => v / l);
  };
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let q = 0; q < 8; q++) { v[q] = F[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] <= 0) neg++; }
    if (!neg || neg === 8) continue;
    const s = [0, 0, 0];
    let n = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (b === a || (v[a] > 0) === (v[b] > 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      const at = (q) => [X[i + (q & 1)], Y[j + ((q >> 1) & 1)], Z[k + (q >> 2)]];
      const [A, B] = [at(a), at(b)];
      for (let q = 0; q < 3; q++) s[q] += A[q] + (B[q] - A[q]) * t;
      n++;
    }
    let p = s.map((q) => q / n);
    for (let it = 0; it < 4; it++) { const d = field(...p); const g = grad(...p); p = p.map((q, w) => q - g[w] * d * 0.8); }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(...p);
  }
  const idx = [];
  const quad = (a, b, cc, d, flip) => { if (a < 0 || b < 0 || cc < 0 || d < 0) return; if (flip) idx.push(a, cc, b, a, d, cc); else idx.push(a, b, cc, a, cc, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] > 0;
    if (s !== F[id(i + 1, j, k)] > 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], s);
    if (s !== F[id(i, j + 1, k)] > 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], s);
    if (s !== F[id(i, j, k + 1)] > 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], s);
  }
  const nv = pos.length / 3;
  const nor = [];
  const col = [];
  for (let q = 0; q < nv; q++) {
    const [x, y, z] = pos.slice(q * 3, q * 3 + 3);
    const g = grad(x, y, z);
    nor.push(...g);
    // La sombra de los rincones: de cerca (pliegues) y de lejos (abajo del pecho, entre las patas, el piso).
    let occ = 0;
    const fine = y > 0.74 ? 0.55 : 1;
    for (const h of [0.012, 0.03, 0.065, 0.12]) {
      const Yq = y + g[1] * h * fine;
      occ += Math.max(0, 1 - Math.min(field(x + g[0] * h * fine, Yq, z + g[2] * h * fine), Yq + 0.004) / (h * fine)) / 4;
    }
    const ao = Math.round(255 * Math.max(0.04, 1 - occ * 1.02));
    col.push(ao, ao, ao);
  }
  return { pos, nor, col, idx, nv };
}

// Una vuelta alrededor del cuello, apoyada en la piel: para el collar. Devuelve puntos y normales.
export function neckRing(n = 72, out = 0.004) {
  const { collar } = HEAD;
  const [cx, cy, cz] = collar.c;
  const ring = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // El plano del collar cae para adelante.
    const d = [Math.sin(a), -Math.sin(collar.tilt) * Math.cos(a), Math.cos(collar.tilt) * Math.cos(a)];
    let t = 0.01;
    for (let k = 0; k < 80; k++) {
      const f = field(cx + d[0] * t, cy + d[1] * t, cz + d[2] * t);
      if (f > -0.0002) break;
      t += Math.max(0.0008, -f * 0.7);
    }
    t += out;
    ring.push({ p: [cx + d[0] * t, cy + d[1] * t, cz + d[2] * t], n: d });
  }
  return ring;
}
// El perfil del pecho, de arriba para abajo ([alto, cuánto sobresale]): ahí se apoya la chapita.
export function chestLine() {
  const list = [];
  for (let y = 0.74; y > 0.48; y -= 0.006) { let z = 0.3; for (let k = 0; k < 60; k++) z -= field(0, y, z) * 0.8; list.push([y, z]); }
  return list;
}
export { headWorld };
