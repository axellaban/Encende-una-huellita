// La hora del jardín: amanece, es de día, atardece y anochece con el reloj de quien lo visita.
//
// Un solo lugar decide los colores: `dayAt(hora)` mezcla las paletas de abajo y heaven.js las pinta (cielo, niebla, luces).
// Los materiales de three se iluminan solos; los shaders propios (montañas, pinos, lagos, ríos), que se pintaron pensando en
// la noche, usan `dayLit(c)` y `daySky(noche, y)` con los uniforms compartidos DAY_U. Nada se recompila al cambiar la hora.
// El sol sale del mismo lado que la luna: así las sombras pintadas de los árboles valen de día y de noche.
import * as THREE from 'three';

export const DAY_U = {
  uDay: { value: 0 }, // 0 noche, 1 pleno día
  uDayTint: { value: new THREE.Color(1, 1, 1) }, // por cuánto se multiplica lo que se pintó de noche
  uSkyLo: { value: new THREE.Color() },
  uSkyHi: { value: new THREE.Color() },
  uSun: { value: new THREE.Vector3(-0.41, 0.41, -0.82) },
};
export const DAY_GLSL = /* glsl */ `
  uniform float uDay; uniform vec3 uDayTint; uniform vec3 uSkyLo; uniform vec3 uSkyHi;
  vec3 dayLit(vec3 c){ return c * mix(vec3(1.0), uDayTint, uDay); }
  vec3 daySky(vec3 night, float y){ return mix(night, mix(uSkyLo, uSkyHi, smoothstep(0.0, 0.6, y)) * 0.85, uDay); }`;

// `tint` son multiplicadores (no un color de pantalla): por eso van como números.
const DAWN = {
  top: '#2f4687', mid: '#8d86c2', low: '#eba9b4', horizon: '#ffd2a0', fog: '#9d97bd', bg: '#8d86c2',
  hemiSky: '#c9c4ee', hemiGround: '#8d7f92', key: '#ffc193', hemiK: 0.88, moonK: 1.85, day: 0.6, tint: [1.55, 1.2, 0.95],
};
const DAY = {
  top: '#2b6cc4', mid: '#5fa3e0', low: '#a8d3f0', horizon: '#f8ead2', fog: '#b0cde6', bg: '#5fa3e0',
  hemiSky: '#cfe0fa', hemiGround: '#a7a3ab', key: '#ffe6bd', hemiK: 1.02, moonK: 2.4, day: 1, tint: [1.72, 1.55, 1.14],
};
// La tarde que empieza a dorarse: sin este paso, del celeste al naranja se pasaba por un gris lila.
const LATE = {
  top: '#2f68b8', mid: '#7fb0da', low: '#f2d6b0', horizon: '#ffd383', fog: '#e8c79c', bg: '#7fb0da',
  hemiSky: '#d6d8ee', hemiGround: '#a89480', key: '#ffc886', hemiK: 0.94, moonK: 2.5, day: 0.88, tint: [1.78, 1.42, 0.98],
};
const GOLD = {
  top: '#34559f', mid: '#a895c4', low: '#ffb27e', horizon: '#ffc05c', fog: '#e3a37f', bg: '#a895c4',
  hemiSky: '#dcc3dc', hemiGround: '#a07c6c', key: '#ff9f4f', hemiK: 0.86, moonK: 2.5, day: 0.72, tint: [1.78, 1.2, 0.8],
};
const BLUE = {
  top: '#101b4a', mid: '#39408c', low: '#a0629c', horizon: '#ff9f68', fog: '#4c4c7c', bg: '#2a2f6c',
  hemiSky: '#a6a8e6', hemiGround: '#544f70', key: '#c8bff0', hemiK: 0.98, moonK: 1.1, day: 0.2, tint: [1.3, 1.1, 1.0],
};
// Hora → paleta (null: la noche de siempre, la del jardín o la de Navidad).
const KEYS = [[0, null], [5.3, null], [6.4, DAWN], [8.2, DAY], [16.4, DAY], [18.1, LATE], [19.3, GOLD], [20.3, BLUE], [21.3, null], [24, null]];
export const MOODS = { night: 0, day: 13, sunset: 19.3, meteors: 0 }; // lo que se elige a mano en Opciones

const COLORS = ['top', 'mid', 'low', 'horizon', 'fog', 'bg', 'hemiSky', 'hemiGround', 'key'];
const a = new THREE.Color();
const b = new THREE.Color();

// Escribe en `out` (la paleta NIGHT de heaven.js) los colores de esa hora. `base` es la noche original.
export function dayAt(hour, base, out) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
  const [h0, p0] = KEYS[i];
  const [h1, p1] = KEYS[i + 1];
  let t = (h - h0) / (h1 - h0);
  t = t * t * (3 - 2 * t);
  const night = { ...base, day: 0, tint: [1, 1, 1] };
  const A = p0 || night;
  const B = p1 || night;
  for (const k of COLORS) out[k] = `#${a.set(A[k]).lerp(b.set(B[k]), t).getHexString()}`;
  for (const k of ['hemiK', 'moonK', 'day']) out[k] = A[k] + (B[k] - A[k]) * t;
  // El sol: de un lado a otro del rumbo de la luna, bajo al amanecer y al atardecer.
  const s = Math.min(1, Math.max(0, (h - 5.8) / 14.6));
  const el = 0.03 + Math.sin(s * Math.PI) * 0.78;
  const az = Math.atan2(-150, -300) + (s - 0.5) * 0.9;
  DAY_U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  DAY_U.uDay.value = out.day;
  DAY_U.uDayTint.value.setRGB(...[0, 1, 2].map((k) => (out.day > 0 ? (A.tint[k] * A.day * (1 - t) + B.tint[k] * B.day * t) / Math.max(1e-4, A.day * (1 - t) + B.day * t) : 1)));
  DAY_U.uSkyLo.value.set(out.low);
  DAY_U.uSkyHi.value.set(out.mid);
  return out;
}
