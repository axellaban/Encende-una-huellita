// Las aguas termales del mundo infinito (regiones 'termas'): dónde están y qué forma tienen. Son terrazas de piedra clara que
// suben como una escalera, cada una con su pileta. Acá sólo están las cuentas (sin three): las leen el dibujo (termas.js),
// los pies, los pinos y el trineo. Se dibuja con la misma forma con la que se pisa.
import { regionAt } from './regions.js';
import { clearOfRivers } from './streams.js';

export const LEVELS = 7;
export const BASE_R = 24;
const STEP = 3.1; // ancho de cada terraza
const LOBES = [21, 18, 15, 12, 9, 7, 4]; // cuántas conchas tiene cada borde
export const RISE = 0.72; // cuánto sube cada una
const FIRST = 0.4; // el agua de la primera
export const surfaceOf = (k) => FIRST + k * RISE; // a qué altura está el agua de la terraza k
export const LIP = 0.07; // el borde asoma apenas

// El borde de la terraza `k` hacia el lado `a`: festoneado en conchas, como lo deja el agua con los años. De un lado los
// escalones son más anchos que del otro, así la cima no queda en el medio justo.
export const edgeOf = (k, a, seed) => BASE_R - k * STEP * (1 + 0.17 * Math.cos(a - seed * 40))
  + 0.3 * Math.sin(3 * a + k * 1.9 + seed * 30) + 0.2 * Math.sin(5 * a - k * 2.3 + seed * 17)
  + 1.25 * Math.sqrt(Math.abs(Math.sin(LOBES[k] * 0.5 * a + k * 1.1 + seed * 9)) + 0.01) - 0.8;

const spots = new Map();
// El centro de las terrazas de una región (corrido si justo pasa un río), o null si no hay lugar.
export function poolsOf(r) {
  if (!r || r.type !== 'termas') return null;
  let s = spots.get(r.key);
  if (s === undefined) {
    const at = clearOfRivers(r.x, r.z, BASE_R + 16);
    s = at ? { key: r.key, x: at[0], z: at[1], seed: r.seed } : null;
    if (spots.size > 200) spots.clear();
    spots.set(r.key, s);
  }
  return s;
}
export const poolsNear = (x, z, pad = 0) => {
  const s = poolsOf(regionAt(x, z));
  return s && Math.hypot(x - s.x, z - s.z) < BASE_R + 1.2 + pad ? s : null;
};
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const out = { k: -1, ground: 0, water: 0, depth: 0, f: 0, spot: null };
// En qué terraza cae un punto: `k`, el piso, la superficie y cuánta agua hay. null afuera. (Devuelve siempre el mismo objeto.)
export function poolAt(x, z) {
  const s = poolsNear(x, z);
  if (!s) return null;
  const dx = x - s.x;
  const dz = z - s.z;
  const r = Math.hypot(dx, dz);
  const a = Math.atan2(dz, dx);
  let k = -1;
  while (k < LEVELS - 1 && r < edgeOf(k + 1, a, s.seed)) k++;
  const inside = k < 0 ? -(r - edgeOf(0, a, s.seed)) : edgeOf(k, a, s.seed) - r; // metros desde el borde para adentro
  const wall = k < LEVELS - 1 ? r - edgeOf(k + 1, a, s.seed) : 99; // lo que falta para la pared de la de arriba
  out.spot = s;
  out.k = k;
  out.f = inside;
  const top = (n) => (n < 0 ? 0 : surfaceOf(n) + LIP);
  if (k < 0) { // afuera, trepando al primer borde
    out.water = out.depth = 0;
    out.ground = top(0) * smooth(0.75, 0, -inside);
    return out;
  }
  const y = surfaceOf(k);
  // Playo contra el borde y contra la pared, más hondo en el medio.
  const deep = (k === 0 ? 0.36 : 0.5) * smooth(0.12, 1.2, inside) * (0.45 + 0.55 * smooth(0.2, 1.1, wall));
  let g = top(k) + (y - deep - top(k)) * smooth(0.12, 0.6, inside);
  g += (top(k + 1) - g) * smooth(0.55, 0, wall);
  out.ground = g;
  out.water = y;
  out.depth = Math.max(0, y - g);
  return out;
}
// Un lugar cómodo para meterse, lo más cerca posible de `p`: en el medio de la terraza donde estás (o de la primera).
export function soakSpot(p) {
  const s = poolsNear(p.x, p.z, 4);
  if (!s) return null;
  const a = Math.atan2(p.z - s.z, p.x - s.x);
  const here = poolAt(p.x, p.z);
  const k = Math.max(0, here ? here.k : 0);
  const R = edgeOf(k, a, s.seed);
  const r = k < LEVELS - 1 ? (R + edgeOf(k + 1, a, s.seed)) / 2 : Math.min(Math.hypot(p.x - s.x, p.z - s.z), R - 1.6);
  return { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, a, k, center: s, y: surfaceOf(k) };
}
