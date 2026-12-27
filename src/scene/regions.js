// El mundo infinito tiene geografía: se divide en regiones grandes (una cada ~680 m), cada una con su carácter, su
// nombre y una maravilla en el medio. Todo sale de la misma semilla: volvés y están donde las dejaste.
//   bosque      un pinar que no termina
//   lago        un lago helado enorme donde se refleja la aurora
//   farolitos   un valle con cientos de farolitos de papel flotando
//   cordillera  la montaña más alta de la zona: un coloso de 240 a 300 m
//   gigantes    árboles inmensos y viejos, llenos de luces
//   aurora      arcos de hielo para atravesar volando
//   termas      terrazas de piedra con agua caliente, para meterse con tu mascota (termasplan.js y termas.js)
//   espejo      un espejo de agua finito como un dedo: cada constelación es una huellita (skylake.js)
// Alrededor del jardín hay uno de cada tipo: para cualquier lado que salgas, a menos de un minuto cambia el paisaje.
// Acá sólo está el mapa (sin three): lo leen las montañas, el pueblito y las maravillas (wonders.js).
import { HALL_CENTER } from './world.js';
import { inGuard } from './guardianplan.js';

export const RCELL = 680;
export const LAKE_R = [118, 176];
export const MIRROR_R = [104, 122];

function hash(ix, iz, k) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2654435761);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export const rhash = hash;
export function vnoise(x, z, k = 91) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, k);
  const b = hash(ix + 1, iz, k);
  const c = hash(ix, iz + 1, k);
  const d = hash(ix + 1, iz + 1, k);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export const TYPES = {
  bosque: { ic: '🌲', noun: ['Bosque', 'Pinar', 'Bosque'], line: 'Un pinar que no termina nunca' },
  lago: { ic: '🧊', noun: ['Lago', 'Laguna', 'Gran Lago'], line: 'El cielo entero cabe en el hielo' },
  farolitos: { ic: '🏮', noun: ['Valle', 'Hondonada', 'Llano'], line: 'Cada farolito, alguien que recuerda' },
  cordillera: { ic: '🏔️', noun: ['Cumbre', 'Cordillera', 'Montaña'], line: 'La montaña más alta hasta donde se ve' },
  gigantes: { ic: '🌳', noun: ['Arboleda', 'Bosque Antiguo', 'Arboleda'], line: 'Árboles más viejos que el tiempo' },
  aurora: { ic: '🌌', noun: ['Arcos', 'Puertas', 'Arcos'], line: 'Pasá por adentro: son la entrada al cielo' },
  termas: { ic: '♨️', noun: ['Termas', 'Terrazas', 'Aguas Tibias'], line: 'El agua sale calentita de la piedra: metete' },
  espejo: { ic: '💫', noun: ['Espejo', 'Laguna', 'Espejo'], line: 'Cada constelación, alguien que quisimos' },
};
// Fuera de la Navidad los lagos son de agua y los arcos, de cempasúchil.
export function greenPlaces() {
  TYPES.lago.ic = '💧';
  TYPES.lago.line = 'El cielo entero cabe en el agua';
  TYPES.aurora.ic = '🌼';
  TYPES.aurora.line = 'Pasá por adentro: es el camino por el que vuelven';
}
// Los que rodean al jardín (los ocho vecinos), en ronda: siempre hay variedad cerca.
const AROUND = { '0,-1': 'cordillera', '1,-1': 'gigantes', '1,0': 'lago', '1,1': 'bosque', '0,1': 'aurora', '-1,1': 'farolitos', '-1,0': 'espejo', '-1,-1': 'termas' };
const BAG = ['bosque', 'termas', 'lago', 'espejo', 'farolitos', 'cordillera', 'cordillera', 'gigantes', 'aurora'];
const OF = [
  'los Susurros', 'la Luna Mansa', 'las Siestas al Sol', 'los Abrazos', 'las Huellas', 'el Último Copo', 'los Buenos Sueños',
  'la Primera Nieve', 'los Ladridos Lejanos', 'el Buen Descanso', 'las Estrellas Quietas', 'los Bigotes Blancos', 'la Vuelta a Casa',
  'los Que Esperan', 'el Silencio Lindo', 'las Colitas Contentas', 'la Manta Tibia', 'los Reencuentros', 'el Viento Bueno',
  'las Orejas al Viento', 'los Mil Paseos', 'la Paz', 'el Ronroneo', 'las Mil Velas', 'los Amigos de Siempre', 'la Puerta Abierta',
  'el Corazón Contento', 'las Noches Claras', 'los Pasitos', 'la Luz que Queda',
];
const cache = new Map();
export function regionCell(i, j) {
  const key = `${i},${j}`;
  let r = cache.get(key);
  if (r) return r;
  if (i === 0 && j === 0) {
    r = { key, i, j, x: HALL_CENTER.x, z: HALL_CENTER.z, type: 'jardin', name: 'El jardín', seed: 0.5 };
  } else {
    const x = HALL_CENTER.x + (i + (hash(i, j, 201) - 0.5) * 0.26) * RCELL;
    const z = HALL_CENTER.z + (j + (hash(i, j, 202) - 0.5) * 0.26) * RCELL;
    const type = AROUND[key] || BAG[Math.floor(hash(i, j, 203) * BAG.length)];
    const noun = TYPES[type].noun[Math.floor(hash(i, j, 204) * 3)];
    const of = OF[Math.floor(hash(i, j, 205) * OF.length)];
    const name = `${noun} ${of.startsWith('el ') ? `del ${of.slice(3)}` : `de ${of}`}`;
    const seed = hash(i, j, 206);
    r = { key, i, j, x, z, type, name, seed, R: 0 };
    if (type === 'lago') r.R = LAKE_R[0] + seed * (LAKE_R[1] - LAKE_R[0]);
    if (type === 'espejo') r.R = MIRROR_R[0] + seed * (MIRROR_R[1] - MIRROR_R[0]);
    if (type === 'cordillera') r.H = 240 + seed * 60;
  }
  if (cache.size > 3000) cache.clear();
  cache.set(key, r);
  return r;
}
// La región de un punto: la del centro más cercano. `out.d`: distancia a su centro.
export function regionAt(x, z) {
  const i0 = Math.round((x - HALL_CENTER.x) / RCELL);
  const j0 = Math.round((z - HALL_CENTER.z) / RCELL);
  let best = null;
  let bd = Infinity;
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const r = regionCell(i, j);
      const d = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (d < bd) { bd = d; best = r; }
    }
  }
  return best;
}
export function regionsNear(x, z, R, type = null) {
  const out = [];
  const n = Math.ceil(R / RCELL + 0.7);
  const i0 = Math.round((x - HALL_CENTER.x) / RCELL);
  const j0 = Math.round((z - HALL_CENTER.z) / RCELL);
  for (let i = i0 - n; i <= i0 + n; i++) {
    for (let j = j0 - n; j <= j0 + n; j++) {
      const r = regionCell(i, j);
      if (type && r.type !== type) continue;
      const d = Math.hypot(r.x - x, r.z - z);
      if (d < R) out.push({ r, d });
    }
  }
  return out.sort((a, b) => a.d - b.d).map((o) => o.r);
}

// Orilla de un lago: la misma cuenta que el shader (wonders.js).
export const lakeEdge = (r, a) => r.R * (1 + 0.13 * Math.sin(3 * a + r.seed * 40) + 0.07 * Math.sin(5 * a + r.seed * 90) + 0.035 * Math.sin(11 * a + r.seed * 17));
// ¿Hay un lago a menos de `pad` metros? (nada de casas, pinos ni montañas ahí)
const shoreNear = (type) => (x, z, pad = 0) => {
  const r = regionAt(x, z);
  if (r.type !== type) return false;
  const d = Math.hypot(x - r.x, z - r.z);
  return d < lakeEdge(r, Math.atan2(z - r.z, x - r.x)) + pad;
};
export const lakeNear = shoreNear('lago');
// Cuántos metros adentro de un lago está el punto (0 si está afuera).
export function lakeInside(x, z) {
  const r = regionAt(x, z);
  return r.type === 'lago' ? Math.max(0, lakeEdge(r, Math.atan2(z - r.z, x - r.x)) - Math.hypot(x - r.x, z - r.z)) : 0;
}
export const mirrorNear = shoreNear('espejo'); // el lago de las constelaciones: se camina, no se patina
// Cuánto lugar abierto pide el centro de cada región (radio sin montañas ni casas).
export const clearing = (r) => (r.type === 'lago' || r.type === 'espejo' ? r.R * 1.25 + 20 : r.type === 'farolitos' ? 190 : r.type === 'gigantes' ? 150 : r.type === 'aurora' ? 210 : r.type === 'termas' ? 92 : 0);
export function inClearing(x, z, pad = 0) {
  if (inGuard(x, z, pad)) return true; // el claro del Fausto gigante
  const r = regionAt(x, z);
  const c = clearing(r);
  return c > 0 && Math.hypot(x - r.x, z - r.z) < c + pad;
}
