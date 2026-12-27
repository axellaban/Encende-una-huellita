// Los ríos y las lagunitas del mundo abierto: sólo las cuentas (sin three). La misma función dice dónde se dibuja el agua
// (openwater.js), dónde chapoteás (world.js) y dónde no van casas, pinos ni montañas.
//
// Cada río es una curva x = f(z) o z = f(x) que sigue para siempre: tres salen de cerca del jardín, angostos, y se
// ensanchan a medida que se alejan; cada SPAN metros hay otro, ancho, que baja serpenteando entre las montañas.
import { poolsNear } from './termasplan.js';
import { inGuard } from './guardianplan.js';

export const GARDEN_R = 58; // igual que GARDEN_RADIUS de world.js
export const CREEK_W = 2.8;
const SPAN = 880;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const guard = (s, R) => (Math.abs(s) < R ? Math.sqrt(R * R - s * s) : 0); // rodea el jardín en vez de entrar

export const creek = (x) => 40 + Math.sin(x * 0.07) * 3.2 + Math.sin(x * 0.19 + 1) * 0.9;
export const openStreamX = (z) => smax(76 + Math.sin(z * 0.042) * 18 + Math.cos(z * 0.11) * 6 * (1 - sm(150, 320, Math.abs(z))) + Math.sin(z * 0.0085) * 80 * sm(140, 420, Math.abs(z)), guard(z, 66), 8);
export const openStreamZ = (x) => -smax(74 - Math.sin(x * 0.045 + 1.2) * 18 - Math.cos(x * 0.11) * 6 * (1 - sm(150, 320, Math.abs(x))) - Math.sin(x * 0.0078 + 0.6) * 85 * sm(140, 420, Math.abs(x)), guard(x, 66), 8);
const creekFar = (x) => creek(x) + Math.sin((Math.abs(x) - 90) * 0.0105) * 62 * sm(90, 330, Math.abs(x));

// { axis: 'z' → x = f(s) con s = z; 'x' → z = f(s) con s = x }
const RIVERS = [
  { id: 1, axis: 'z', f: openStreamX, w: (s) => 2.2 + sm(170, 420, Math.abs(s)) * (4.4 + Math.sin(s * 0.021) * 1.3), v: 0.8 },
  { id: 2, axis: 'x', f: openStreamZ, w: (s) => 2.2 + sm(170, 420, Math.abs(s)) * (4.0 + Math.sin(s * 0.019 + 2) * 1.3), v: 0.7 },
  { id: 3, axis: 'x', f: creekFar, w: (s) => CREEK_W + sm(90, 330, Math.abs(s)) * (4.2 + Math.sin(s * 0.017 + 1) * 1.2), v: 0.8, min: 54 },
];
const far = new Map();
function farRiver(k) {
  let r = far.get(k);
  if (r) return r;
  const p = k * 2.17;
  r = {
    id: 10 + (k < 0 ? -2 * k - 1 : 2 * k),
    axis: 'z',
    f: (z) => 76 + k * SPAN + Math.sin(z * 0.0062 + p) * 96 + Math.sin(z * 0.017 + p * 3) * 24,
    w: (z) => 7 + Math.sin(z * 0.013 + p) * 1.9,
    v: 0.95,
  };
  far.set(k, r);
  return r;
}

export const EDGE = { e: Infinity, w: 0 };
function toRiver(r, x, z) {
  const s = r.axis === 'z' ? z : x;
  if (r.min && Math.abs(s) < r.min) return;
  const c = r.axis === 'z' ? x : z;
  const lat = Math.abs(c - r.f(s));
  if (lat > 400) return;
  const df = (r.f(s + 0.5) - r.f(s - 0.5));
  const w = r.w(s);
  const e = lat / Math.sqrt(1 + df * df) - w;
  if (e < EDGE.e) { EDGE.e = e; EDGE.w = w; }
}
// Distancia (con signo) a la orilla del río más cercano: negativa adentro del agua. El ancho queda en EDGE.w.
export function riverEdge(x, z) {
  EDGE.e = Infinity;
  EDGE.w = 0;
  toRiver(RIVERS[0], x, z);
  toRiver(RIVERS[1], x, z);
  toRiver(RIVERS[2], x, z);
  const k = Math.round((x - 76) / SPAN);
  if (k) toRiver(farRiver(k), x, z);
  return EDGE.e;
}

// Lagunitas: una cada tanto, en su celda de 32 m, lejos de los ríos.
const ponds = new Map();
export function openPondAt(cx, cz) {
  const h = Math.imul((cx * 73856093) ^ (cz * 19349663), 1664525) >>> 0;
  if ((h & 3) !== 1) return null;
  const key = cx * 100003 + cz;
  let p = ponds.get(key);
  if (p !== undefined) return p;
  const x = (cx + 0.28 + ((h >>> 4) & 255) / 580) * 32;
  const z = (cz + 0.28 + ((h >>> 12) & 255) / 580) * 32;
  const r = 3.2 + ((h >>> 20) & 15) * 0.14;
  p = Math.hypot(x, z) < GARDEN_R + 12 || riverEdge(x, z) < r + 4 || poolsNear(x, z, r + 14) || inGuard(x, z, r + 3) ? null : { x, z, r, h };
  if (ponds.size > 4000) ponds.clear();
  ponds.set(key, p);
  return p;
}

// Los ríos que pasan a menos de R de (x, z), con el tramo de `s` que cae cerca.
export function riversNear(x, z, R) {
  const list = [...RIVERS];
  for (let k = Math.floor((x - R - 200 - 76) / SPAN); k <= Math.ceil((x + R + 200 - 76) / SPAN); k++) if (k) list.push(farRiver(k));
  return list;
}

// Corre una montaña hasta que el río pase por su pie y no por adentro (así los ríos bajan por valles). `need`: cuánto
// lugar pide; devuelve [x, z] o null si habría que correrla demasiado.
export function clearOfRivers(x, z, need, most = 90) {
  let moved = 0;
  for (let n = 0; n < 3; n++) {
    const e = riverEdge(x, z);
    if (e >= need) return [x, z];
    // Hacia dónde crece la distancia a la orilla.
    const gx = riverEdge(x + 2, z) - riverEdge(x - 2, z);
    const gz = riverEdge(x, z + 2) - riverEdge(x, z - 2);
    const l = Math.hypot(gx, gz) || 1;
    const st = need - e + 2;
    moved += st;
    if (moved > most) return null;
    x += (gx / l) * st;
    z += (gz / l) * st;
  }
  return riverEdge(x, z) >= need * 0.8 ? [x, z] : null;
}
