// Por dónde pasa el trencito (scene/train.js): una vuelta entera por afuera del pueblito, con cinco puentes sobre los ríos y
// tres estaciones. Sólo las cuentas (sin three): también las leen las casas, los árboles y el pasto para no plantarse encima.
import { riverEdge, openPondAt } from './streams.js';

const TAU = Math.PI * 2;
// La distancia al centro del jardín según el ángulo (0 = al sur, por donde se llega). Elegida para cruzar cada río derecho.
const radius = (a) => 103 + 2.5 * Math.sin(2 * a + 2.1) + 1.5 * Math.sin(3 * a + 2.7);

const N = 1440;
const X = new Float32Array(N + 1);
const Z = new Float32Array(N + 1);
const S = new Float32Array(N + 1); // metros recorridos hasta cada punto
for (let i = 0; i <= N; i++) {
  const a = (i / N) * TAU;
  X[i] = Math.sin(a) * radius(a);
  Z[i] = Math.cos(a) * radius(a);
  if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
}
export const RAIL_LEN = S[N];
const wrapS = (s) => ((s % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;

// El punto de la vía a `s` metros del comienzo.
export function railAt(s, out = {}) {
  s = wrapS(s);
  let i = Math.min(N - 1, Math.floor((s / RAIL_LEN) * N));
  while (i > 0 && S[i] > s) i--;
  while (i < N - 1 && S[i + 1] < s) i++;
  const k = (s - S[i]) / Math.max(1e-6, S[i + 1] - S[i]);
  out.x = X[i] + (X[i + 1] - X[i]) * k;
  out.z = Z[i] + (Z[i + 1] - Z[i]) * k;
  return out;
}
const p1 = {};
const p2 = {};
// Hacia dónde mira la vía (como el `heading` del personaje: 0 = +z).
export function railYaw(s, half = 0.8) {
  railAt(s - half, p1);
  railAt(s + half, p2);
  return Math.atan2(p2.x - p1.x, p2.z - p1.z);
}
// Metros hasta la vía (al costado) y a qué altura del recorrido queda un punto.
export function railDist(x, z) {
  return Math.abs(Math.hypot(x, z) - radius(Math.atan2(x, z)));
}
export function railS(x, z) {
  let a = Math.atan2(x, z);
  if (a < 0) a += TAU;
  return S[Math.min(N, Math.round((a / TAU) * N))];
}
// ¿Pasa la vía (o una estación) a menos de `pad` metros?
export function onRails(x, z, pad = 0) {
  const d = Math.hypot(x, z);
  if (d < 92 || d > 114) return false;
  if (railDist(x, z) < 1.5 + pad) return true;
  for (const st of STATIONS) if (Math.hypot(st.x - x, st.z - z) < 6.4 + pad) return true;
  return false;
}
// Donde hay agua abajo, la vía va sobre un puente.
export function railWet(s) {
  const { x, z } = railAt(s, p1);
  if (riverEdge(x, z) < 1.1) return true;
  const p = openPondAt(Math.floor(x / 32), Math.floor(z / 32));
  return !!p && Math.hypot(x - p.x, z - p.z) < p.r + 0.9;
}

// Las estaciones: el andén va del lado del jardín.
export const DECK = 0.34; // alto del andén
export const DECK_L = 9.6; // largo
export const DECK_W = 2.7; // ancho
const OFF = 1.28; // de la vía al borde del andén
export const STATIONS = [
  { deg: 13, name: 'Estación del Reencuentro' },
  { deg: 106, name: 'Estación Colitas Contentas' },
  { deg: 252, name: 'Estación Buenos Sueños' },
].map((o) => {
  const a = (o.deg / 360) * TAU;
  const s = railS(Math.sin(a), Math.cos(a));
  const at = railAt(s);
  const yaw = railYaw(s, 3);
  // El recorrido va en el sentido de los ángulos que crecen: el jardín queda a la derecha (mirando hacia adelante).
  const nx = -Math.cos(yaw);
  const nz = Math.sin(yaw);
  const side = nx * -at.x + nz * -at.z > 0 ? 1 : -1;
  const d = OFF + DECK_W / 2;
  return { ...o, s, yaw, nx: nx * side, nz: nz * side, x: at.x + nx * side * d, z: at.z + nz * side * d };
});
const step = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
// Alto del andén en un punto (0 afuera): se sube por las puntas y por atrás, en rampa.
export function deckY(x, z) {
  if (x * x + z * z < 8000) return 0;
  for (const st of STATIONS) {
    const dx = x - st.x;
    const dz = z - st.z;
    if (dx * dx + dz * dz > 60) continue;
    const u = Math.abs(dx * Math.sin(st.yaw) + dz * Math.cos(st.yaw));
    const v = dx * st.nx + dz * st.nz; // + hacia el jardín
    if (v < -DECK_W / 2 - 0.05) continue;
    return DECK * step((DECK_L / 2 + 1.3 - u) / 1.3) * step((DECK_W / 2 + 1 - v) / 1);
  }
  return 0;
}
