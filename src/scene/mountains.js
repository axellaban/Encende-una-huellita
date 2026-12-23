// Las montañas del jardín (modo Navidad): de verdad, quietas en el mundo, sembradas por una semilla. Antes la cordillera
// iba con la cámara y, por más que volaras con el trineo, nunca llegabas. Ahora cada celda de CELL metros decide con un
// hash si tiene un macizo (una cumbre con uno o dos hombros) y cada celda chica de HCELL, si tiene una loma con bosque.
// Siempre sale lo mismo en el mismo lugar: te podés acercar, pasarles por arriba, rodearlas y volver a encontrarlas.
// Un ruido de baja frecuencia las agrupa en cordones (con valles anchos entre medio), así parece una cordillera y no
// conos sueltos. Cerca del jardín no hay nada (CLEAR y HCLEAR): el pueblito y el mundo abierto quedan como estaban.
//
// Se ven hasta TERRAIN_VIEW con su propia bruma: abajo, la misma niebla que el suelo (la base sale de la neblina del
// valle) y arriba mucho menos (las cumbres asoman a la luz de la luna). Al borde de lo que existe ya son color niebla,
// así no se nota cuando una aparece. Lejos van con menos caras (LOD). Más allá queda la cordillera del horizonte
// (navidad.js), que sí va con la cámara pero está tan lejos que no se nota.
//
// Choques: `terrainHeight(x, z)` (alto del terreno en ese punto, o -Infinity) para el trineo, la cámara y el caminar
// (`colliders.terrainAt`), y `terrainNear(x, z, pad)` para que el pueblito y los árboles no queden adentro de una montaña.
import * as THREE from 'three';
import { HALL_CENTER, uTime } from './world.js';
import { regionsNear, inClearing } from './regions.js';
import { clearOfRivers } from './streams.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { uFrost } from './flora.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CELL = 170; // celdas de los macizos
const HCELL = 64; // celdas de las lomas
const CLEAR = 250; // nada de montañas a menos de esto del jardín (ni siquiera sus faldas)
const HCLEAR = 150; // ni lomas
export const TERRAIN_VIEW = 1180;
const PEAK_REACH = 1.4; // cuánto más allá del radio puede llegar una falda (crestas, espolones)
const HILL_REACH = 1.17;
const LOD_NEAR = 380;

let on = false;
const cache = new Map();
const hcache = new Map();
const colossi = new Map();
// Prende o apaga las montañas (sólo existen en Navidad): sin esto, nadie choca con nada.
export function setTerrainOn(v) {
  on = !!v;
  cache.clear();
  hcache.clear();
  colossi.clear();
  tiles.clear();
}
export const terrainOn = () => on;

function hash(ix, iz, k) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2654435761);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
// Ruido suave (de valor) en la grilla de celdas: agrupa las montañas en cordones.
function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, 91);
  const b = hash(ix + 1, iz, 91);
  const c = hash(ix, iz + 1, 91);
  const d = hash(ix + 1, iz + 1, 91);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const rangeAt = (x, z) => 0.6 * vnoise(x / 520 + 7.1, z / 520 - 3.3) + 0.4 * vnoise(x / 230 - 1.7, z / 230 + 5.9);
// El camino de llegada (del otro lado del río) queda despejado: la intro mira por ahí.
const onArrival = (x, z) => Math.abs(x) < 60 && z > 20 && z < 340;

function addPeak(list, x, z, H, r, e, rot, seed, tpl, most = 90) {
  const reach = r * e * PEAK_REACH;
  // Los ríos bajan por los valles: la montaña se corre hasta que el agua pase por su pie.
  const c = clearOfRivers(x, z, r * (0.55 + 0.4 * e), most);
  if (!c) return;
  [x, z] = c;
  if (Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) - reach < CLEAR) return;
  if (onArrival(x, z) && Math.abs(x) - reach < 60) return;
  if (inClearing(x, z, reach * 0.75)) return; // los lagos, los valles y los arcos quedan abiertos (regions.js)
  list.push({ kind: 0, x, z, H, r, e, rot, seed, tpl, reach, cs: Math.cos(rot), sn: Math.sin(rot) });
}
// Lo que hay en la celda de macizos (i, j): una lista (vacía casi siempre cerca del jardín).
function cellPeaks(i, j) {
  const key = i * 100003 + j;
  let list = cache.get(key);
  if (list) return list;
  list = [];
  if (on) {
    const cx = (i + 0.5) * CELL;
    const cz = (j + 0.5) * CELL;
    const rg = rangeAt(cx, cz);
    const p = 0.1 + 0.8 * Math.min(1, Math.max(0, (rg - 0.36) / 0.32));
    if (hash(i, j, 1) < p) {
      const x = cx + (hash(i, j, 3) - 0.5) * CELL * 0.6;
      const z = cz + (hash(i, j, 4) - 0.5) * CELL * 0.6;
      const H = (70 + hash(i, j, 5) * 110) * (0.7 + 0.55 * rg);
      const r = H * 0.72 + 30;
      const e = 1 + hash(i, j, 6) * 0.5;
      const rot = hash(i, j, 7) * Math.PI * 2;
      const tpl = Math.floor(hash(i, j, 8) * 4);
      addPeak(list, x, z, H, r, e, rot, hash(i, j, 9), tpl);
      // Hombros: una o dos cumbres más bajas pegadas a la principal (forman el macizo).
      const nS = hash(i, j, 10) < 0.35 ? 2 : 1;
      for (let k = 0; k < nS; k++) {
        const a = rot + (k ? Math.PI * (0.7 + hash(i, j, 12) * 0.6) : 0) + (hash(i, j, 11 + k) - 0.5) * 0.9;
        const dd = r * (0.55 + hash(i, j, 13 + k) * 0.3);
        const h2 = H * (0.42 + hash(i, j, 15 + k) * 0.3);
        addPeak(list, x + Math.cos(a) * dd, z + Math.sin(a) * dd, h2, h2 * 0.72 + 26, 1 + hash(i, j, 17 + k) * 0.4,
          hash(i, j, 19 + k) * Math.PI * 2, hash(i, j, 21 + k), (tpl + 1 + k) % 4);
      }
    }
  }
  if (cache.size > 6000) cache.clear();
  cache.set(key, list);
  return list;
}
// Lomas con bosque (más chicas y más seguidas).
function cellHill(i, j) {
  const key = i * 100003 + j;
  if (hcache.has(key)) return hcache.get(key);
  let it = null;
  if (on) {
    const cx = (i + 0.5) * HCELL;
    const cz = (j + 0.5) * HCELL;
    const rg = rangeAt(cx, cz);
    if (hash(i, j, 31) < 0.16 + 0.3 * rg) {
      const H = 9 + hash(i, j, 35) * 17 * (0.6 + rg);
      const r = 22 + H * 0.9 + hash(i, j, 36) * 10;
      const e = 1 + hash(i, j, 37) * 0.6;
      const reach = r * e * HILL_REACH;
      const at = clearOfRivers(cx + (hash(i, j, 33) - 0.5) * HCELL * 0.5, cz + (hash(i, j, 34) - 0.5) * HCELL * 0.5, reach + 1.5, 40);
      const [x, z] = at || [0, 0];
      if (at && Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) - reach > HCLEAR && !(onArrival(x, z) && Math.abs(x) - reach < 60) && !inClearing(x, z, reach * 0.8)) {
        const rot = hash(i, j, 38) * Math.PI * 2;
        it = { kind: 1, x, z, H, r, e, rot, seed: hash(i, j, 39), tpl: Math.floor(hash(i, j, 40) * 2), reach, cs: Math.cos(rot), sn: Math.sin(rot) };
      }
    }
  }
  if (hcache.size > 12000) hcache.clear();
  hcache.set(key, it);
  return it;
}

function colossus(r) {
  let it = colossi.get(r.key);
  if (it !== undefined) return it;
  const one = [];
  addPeak(one, r.x, r.z, r.H, r.H * 0.56 + 34, 1 + r.seed * 0.22, r.seed * 6.28, r.seed, Math.floor(r.seed * 97) % 4, 260);
  it = one[0] ?? null;
  colossi.set(r.key, it);
  return it;
}

// (los hombros pueden caer hasta ~220 m afuera de su celda)
const MAX_PEAK_REACH = (180 * 1.25 * 0.72 + 30) * 1.5 * PEAK_REACH + 310;
const MAX_HILL_REACH = (22 + 26 * 0.9 + 10) * 1.6 * HILL_REACH + 40;
// Todo lo que puede tocar un círculo de radio R alrededor de (x, z).
function rawItems(x, z, R, out = []) {
  if (!on) return out;
  const reachP = R + MAX_PEAK_REACH;
  for (let i = Math.floor((x - reachP) / CELL); i <= Math.floor((x + reachP) / CELL); i++) {
    for (let j = Math.floor((z - reachP) / CELL); j <= Math.floor((z + reachP) / CELL); j++) {
      for (const it of cellPeaks(i, j)) if (Math.hypot(it.x - x, it.z - z) < R + it.reach) out.push(it);
    }
  }
  // Los colosos: la montaña más alta de cada región «cordillera».
  for (const r of regionsNear(x, z, R + 720, 'cordillera')) {
    const it = colossus(r);
    if (it && Math.hypot(it.x - x, it.z - z) < R + it.reach) out.push(it);
  }
  const reachH = R + MAX_HILL_REACH;
  for (let i = Math.floor((x - reachH) / HCELL); i <= Math.floor((x + reachH) / HCELL); i++) {
    for (let j = Math.floor((z - reachH) / HCELL); j <= Math.floor((z + reachH) / HCELL); j++) {
      const it = cellHill(i, j);
      if (it && Math.hypot(it.x - x, it.z - z) < R + it.reach) out.push(it);
    }
  }
  return out;
}
// Una cumbre que apenas asoma por la ladera de otra montaña se veía como un parche blanco suelto: ésas no van.
const rawNear = [];
function buried(it) {
  if (it.bur !== undefined) return it.bur;
  rawNear.length = 0;
  rawItems(it.x, it.z, 1, rawNear);
  let m = -Infinity;
  for (const o of rawNear) if (o !== it && o.H > it.H) m = Math.max(m, surface(o, it.x, it.z));
  it.bur = m > it.H - Math.max(4, it.H * 0.14);
  return it.bur;
}
export function terrainItemsNear(x, z, R, out = []) {
  const n0 = out.length;
  rawItems(x, z, R, out);
  let n = n0;
  for (let i = n0; i < out.length; i++) if (!buried(out[i])) out[n++] = out[i];
  out.length = n;
  return out;
}

// El punto en las coordenadas de la plantilla (sin el giro ni el estirón): ángulo y distancia (1 = radio de la base).
const LOC = { a: 0, u: 0 };
function local(it, x, z) {
  const dx = x - it.x;
  const dz = z - it.z;
  const X = (dx * it.cs - dz * it.sn) / (it.r * it.e);
  const Z = (dx * it.sn + dz * it.cs) / it.r;
  LOC.u = Math.hypot(X, Z);
  LOC.a = Math.atan2(Z, X);
  return LOC;
}
const shapeOf = (it) => (it.kind === 0 ? PEAK_SHAPES[it.tpl] : HILL_SHAPES[it.tpl]);
// Alto del terreno sobre una cosa: el de la malla que se ve de cerca, triángulo por triángulo (así, caminando por la
// ladera, los pies apoyan justo en la nieve). Primero busca a qué altura pasa el anillo por ese punto y después mira los
// triángulos de alrededor.
const GRID = { peak: [76, 24], hill: [30, 8] }; // caras de la malla de cerca (createMountains las cambia en el celular)
const grids = new Map();
function gridOf(it) {
  const key = it.kind * 10 + it.tpl;
  let g = grids.get(key);
  if (g) return g;
  const [RS, HS] = it.kind === 0 ? GRID.peak : GRID.hill;
  const sh = shapeOf(it);
  const p = new Float32Array(RS * (HS + 1) * 3);
  for (let j = 0; j <= HS; j++) {
    const t = j / HS;
    const [ox, oz] = sh.c(t);
    for (let i = 0; i < RS; i++) {
      const a = (i / RS) * Math.PI * 2;
      const rad = sh.r(a, t);
      p.set([Math.cos(a) * rad + ox, sh.y(a, t), Math.sin(a) * rad + oz], (j * RS + i) * 3);
    }
  }
  g = { RS, HS, p };
  grids.set(key, g);
  return g;
}
function inTri(p, a, b, c, X, Z) {
  const ax = p[a]; const az = p[a + 2];
  const bx = p[b] - ax; const bz = p[b + 2] - az;
  const cx = p[c] - ax; const cz = p[c + 2] - az;
  const den = bx * cz - cx * bz;
  if (Math.abs(den) < 1e-12) return -Infinity;
  const u = ((X - ax) * cz - cx * (Z - az)) / den;
  const v = (bx * (Z - az) - (X - ax) * bz) / den;
  if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) return -Infinity;
  return p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1]);
}
function surface(it, x, z) {
  const { a, u } = local(it, x, z);
  const sh = shapeOf(it);
  if (u >= sh.r(a, 0) * 1.02 + 0.01) return -Infinity;
  const X = Math.cos(a) * u;
  const Z = Math.sin(a) * u;
  let lo = 0;
  let hi = 1;
  let an = a;
  for (let k = 0; k < 8; k++) {
    const mid = (lo + hi) * 0.5;
    const [ox, oz] = sh.c(mid);
    an = Math.atan2(Z - oz, X - ox);
    if (sh.r(an, mid) > Math.hypot(X - ox, Z - oz)) lo = mid;
    else hi = mid;
  }
  const { RS, HS, p } = gridOf(it);
  const i0 = Math.floor(((an / (Math.PI * 2) + 1) % 1) * RS);
  const j0 = Math.min(HS - 1, Math.floor(lo * HS));
  let y = -Infinity;
  for (let j = Math.max(0, j0 - 1); j <= Math.min(HS - 1, j0 + 1); j++) {
    for (let di = -1; di <= 1; di++) {
      const i = (i0 + di + RS) % RS;
      const n = (i + 1) % RS;
      const A = (j * RS + i) * 3;
      const B = (j * RS + n) * 3;
      const C = ((j + 1) * RS + n) * 3;
      const D = ((j + 1) * RS + i) * 3;
      y = Math.max(y, inTri(p, A, D, B, X, Z), inTri(p, B, D, C, X, Z));
    }
  }
  if (y === -Infinity) { if (lo < 0.004) return -Infinity; y = lo; }
  return -2 + (it.H + 2) * y;
}

const near = [];
const tiles = new Map();
// Alto del terreno en (x, z) (-Infinity donde no hay nada). Cerca del jardín no cuesta nada.
export function terrainHeight(x, z) {
  if (!on || Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < HCLEAR) return -Infinity;
  // Por baldosas de 40 m: casi siempre no hay nada, y preguntar no cuesta.
  const i = Math.floor(x / 40);
  const j = Math.floor(z / 40);
  const key = i * 100003 + j;
  let list = tiles.get(key);
  if (!list) {
    list = terrainItemsNear((i + 0.5) * 40, (j + 0.5) * 40, 28.5, []);
    if (tiles.size > 6000) tiles.clear();
    tiles.set(key, list);
  }
  let m = -Infinity;
  for (const it of list) m = Math.max(m, surface(it, x, z));
  return m;
}
// ¿Hay una montaña o una loma a menos de `pad` metros de (x, z)? (para no poner casas ni árboles ahí)
export function terrainNear(x, z, pad = 0) {
  if (!on || Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < HCLEAR - pad) return false;
  near.length = 0;
  terrainItemsNear(x, z, pad, near);
  for (const it of near) {
    const { a, u } = local(it, x, z);
    if (u < shapeOf(it).r(a, 0) + pad / it.r) return true;
  }
  return false;
}

// ---------------------------------------------------------------- plantillas
// Una montaña: anillos de la base (t = 0) a la cumbre (t = 1). `shape(a, t)` da el radio de cada anillo; la misma forma
// sirve para la versión con muchas caras (cerca) y la de pocas (lejos).
function peakShape(rnd) {
  const s0 = rnd() * 50;
  const s1 = rnd() * 50;
  const s2 = rnd() * 50;
  const s3 = rnd() * 50;
  const ridge = 3 + Math.floor(rnd() * 3);
  const lean = 0.06 + rnd() * 0.09;
  const la = rnd() * Math.PI * 2;
  return {
    r(a, t) {
      // Filos de verdad: crestas agudas que bajan torcidas desde la cumbre, con valles redondos entre medio, y un perfil
      // cóncavo (empinado arriba, tendido abajo) con escalones. Antes eran conos de lados rectos.
      const warp = 0.55 * Math.sin(a * 2 + s1 + t * 2.2) + 0.3 * Math.sin(a * 3 + s2 - t * 3.1);
      const crest = 1 - Math.abs(Math.sin((a * ridge + s0 + warp) * 0.5));
      const minor = 1 - Math.abs(Math.sin((a * (ridge * 2 + 1) + s3 + warp * 1.6) * 0.5));
      const step = 0.045 * Math.sin(t * 8.5 + s2 + 1.6 * Math.sin(a * 2 + s3)) * Math.min(1, (1 - t) * 3) * Math.min(1, t * 6);
      return Math.max(0, (1 - t) ** 1.22 + step) * (0.76 + 0.34 * crest * crest + 0.14 * minor * (1 - t * 0.5) + 0.03 * Math.sin(a * 13 + s3 + t * 9));
    },
    // La cumbre corrida un poco hacia un costado (ninguna montaña es un cono derecho).
    c(t) { return [Math.cos(la) * lean * t * t, Math.sin(la) * lean * t * t]; },
    y(a, t) { return t + (t > 0 && t < 1 ? 0.012 * Math.sin(a * 9 + s2 + t * 17) : 0); },
  };
}
function hillShape(rnd) {
  const s0 = rnd() * 50;
  const s1 = rnd() * 50;
  return {
    r(a, t) { return (Math.acos(Math.min(1, Math.max(-1, 2 * t - 1))) / Math.PI) * (1 + 0.1 * Math.sin(a * 3 + s0) + 0.05 * Math.sin(a * 7 + s1)); },
    c() { return [0, 0]; },
    y(a, t) { return t; },
  };
}
// Las formas son siempre las mismas (semilla fija): la malla y los choques usan la misma.
const shapeRnd = (() => { let q = 51713; return () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
const PEAK_SHAPES = Array.from({ length: 4 }, () => peakShape(shapeRnd));
const HILL_SHAPES = Array.from({ length: 2 }, () => hillShape(shapeRnd));

function build(shape, RS, HS) {
  const pos = [];
  const at = (i, j) => {
    const t = j / HS;
    const a = (i / RS) * Math.PI * 2;
    const rad = shape.r(a, t);
    const [ox, oz] = shape.c(t);
    return [Math.cos(a) * rad + ox, shape.y(a, t), Math.sin(a) * rad + oz];
  };
  for (let j = 0; j < HS; j++) {
    for (let i = 0; i < RS; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i + 1, j + 1);
      const d = at(i, j + 1);
      pos.push(...a, ...d, ...b);
      if (j < HS - 1) pos.push(...b, ...d, ...c); // el último anillo es un punto: sin triángulos vacíos
    }
  }
  // Unida (con índice): las normales salen suaves. Sin índice cada triángulo tenía su normal y se veían facetas.
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

// ---------------------------------------------------------------- material
const VERT = /* glsl */ `
  attribute vec4 aInfo; // x: alto, y: semilla, z: tipo (0 montaña, 1 loma)
  uniform float uView;
  varying vec3 vN; varying vec3 vW; varying vec4 vInfo;
  void main(){
    vInfo = aInfo;
    mat4 im = instanceMatrix;
    vec3 s2 = max(vec3(dot(im[0].xyz, im[0].xyz), dot(im[1].xyz, im[1].xyz), dot(im[2].xyz, im[2].xyz)), vec3(1e-6));
    vN = mat3(modelMatrix) * (mat3(im) * (normal / s2));
    vec4 w = modelMatrix * im * vec4(position, 1.0);
    // Las lomas, al borde de lo que existe, se hunden en la pradera: desde el aire, fundirlas en niebla dejaba cúpulas pálidas.
    if (aInfo.z > 0.5) w.y -= (w.y + 1.5) * smoothstep(uView - 330.0, uView - 90.0, distance(im[3].xz, cameraPosition.xz));
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uFog; uniform float uDen; uniform vec3 uMoon; uniform float uTime; uniform float uView; uniform float uFrost;
  varying vec3 vN; varying vec3 vW; varying vec4 vInfo;
  ${DAY_GLSL}
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main(){
    float H = max(vInfo.x, 1.0);
    float seed = vInfo.y * 31.0;
    float hill = vInfo.z;
    float d = length(vW - cameraPosition);
    // Relieve fino (cerca): la normal se tuerce con ruido, así la ladera no queda lisa como plástico.
    vec3 q = vW * 0.11 + seed;
    vec3 bump = vec3(n3(q) - 0.5, 0.0, n3(q + 17.3) - 0.5) + 0.5 * vec3(n3(q * 3.1) - 0.5, 0.0, n3(q * 3.1 + 9.1) - 0.5);
    vec3 n = normalize(vN + vec3(0.0, 1e-4, 0.0));
    n = normalize(n + bump * (0.32 + 0.3 * (1.0 - smoothstep(150.0, 420.0, d))) * (1.0 - 0.75 * hill));
    // Muy cerca: granos, costras y olitas que deja el viento en la nieve (si no, la ladera era una mancha lisa).
    float cl = 1.0 - smoothstep(35.0, 150.0, d);
    vec3 qq = vW * vec3(0.34, 1.1, 0.2) + n3(vW * 0.12) * 2.4;
    float w0 = n3(qq);
    if (cl > 0.01) {
      vec3 b2 = vec3(n3(qq + vec3(0.35, 0.0, 0.0)) - w0, 0.0, n3(qq + vec3(0.0, 0.0, 0.35)) - w0);
      n = normalize(n + b2 * 0.7 * cl);
    }
    float g = n3(vW * 0.045 + seed);
    float g2 = n3(vW * 0.33 + seed);
    float g3 = n3(vW * 1.7);
    // Roca: estratos que se ondulan y grano.
    vec3 rock = mix(vec3(0.085, 0.08, 0.13), vec3(0.17, 0.155, 0.23), g) * (0.82 + 0.3 * g2);
    rock *= 0.88 + 0.12 * sin(vW.y * 0.42 + g * 6.0);
    if (cl > 0.01) {
      // De cerca: lajas, grietas y grano (si no, la piedra era un manchón borroso).
      float lj = n3(vW * vec3(0.8, 2.3, 0.8) + g * 5.0);
      float gt = abs(n3(vW * vec3(1.1, 0.7, 1.1) + 21.0) - 0.5);
      rock *= mix(1.0, (0.62 + 0.62 * lj) * (0.8 + 0.4 * n3(vW * 6.5)) * mix(0.82 + 0.18 * smoothstep(0.0, 0.12, gt), 0.45 + 0.55 * smoothstep(0.0, 0.06, gt), uFrost), cl);
      n = normalize(n + vec3(lj - 0.5, 0.0, g3 - 0.5) * 0.7 * cl * (1.0 - hill));
    }
    // Bosque de pinos en las faldas que no son muy empinadas (en las lomas, casi todo), con nieve en las copas.
    float tl = mix(34.0 + g * 22.0, H * 0.82, hill);
    float forest = (1.0 - smoothstep(tl - 10.0, tl + 10.0, vW.y + (g2 - 0.5) * 30.0 * (1.0 - hill))) * smoothstep(0.38, 0.62, n.y + (g2 - 0.5) * 0.3) * mix(1.0, smoothstep(0.55, 0.7, g + (g2 - 0.5) * 0.25), hill);
    float pn = n3(vW * vec3(0.75, 0.22, 0.75) + seed);
    // Copas apretadas: puntitas oscuras con nieve finita entre medio (de cerca se ven los pinos de verdad, wonders.js).
    float cp = n3(vW * vec3(0.62, 0.3, 0.62) + 5.0);
    vec3 pine = vec3(0.03, 0.062, 0.07) * (0.55 + 0.9 * pn) * mix(1.0, 0.55 + 0.9 * n3(vW * 4.3), cl);
    pine = mix(pine, vec3(0.3, 0.36, 0.54), (0.16 + 0.5 * smoothstep(0.42, 0.95, cp * 0.6 + g3 * 0.4)) * smoothstep(0.35, 0.85, n.y) * uFrost);
    // Fuera del invierno, copas verdes con la luz en las puntas; en las lomas, manchones más claros.
    pine = mix(mix(vec3(0.03, 0.085, 0.035), vec3(0.11, 0.2, 0.06), smoothstep(0.35, 0.9, cp * 0.65 + g3 * 0.35)) * (0.7 + 0.5 * pn), pine, uFrost);
    // Nieve: sobre la línea de nieve en lo que no es muy empinado; en la cumbre, toda.
    // El resto del año, sólo en las cumbres más altas (a partir de los 100 m).
    float line = mix(mix(104.0 + (g - 0.5) * 34.0, H * 0.34 + (g - 0.5) * H * 0.28, uFrost), -10.0, hill);
    float steep = smoothstep(0.22, 0.55, n.y + (g2 - 0.5) * 0.45 + (n3(vW * vec3(0.4, 0.06, 0.4) + seed) - 0.5) * 0.5);
    float snow = smoothstep(line - 5.0, line + 5.0, vW.y) * mix(steep, 1.0, smoothstep(H * 0.84, H * 0.96, vW.y) * (1.0 - hill));
    // Canaletas de nieve que bajan por las laderas.
    float gully = smoothstep(0.64, 0.72, n3(vec3(atan(vW.z - 0.37, vW.x + 0.11) * 40.0, vW.y * 0.04, seed)));
    snow = max(snow, gully * smoothstep(line * 0.5, line, vW.y) * 0.85 * (1.0 - hill));
    snow = clamp(snow, 0.0, 1.0);
    vec3 sn = mix(vec3(0.48, 0.55, 0.8), vec3(0.42, 0.46, 0.84), hill) * (0.86 + 0.14 * g2) * mix(1.0, 0.92 + 0.14 * w0, cl);
    vec3 c = mix(rock, pine, forest);
    // Praderas de altura entre las piedras, y las lomas de pasto.
    // De cerca, matas y briznas que caen con la ladera, manchones más secos y alguna florcita.
    float tuft = 0.5, blade = 0.5;
    if (cl > 0.01 && uFrost < 0.5) {
      tuft = mix(0.5, n3(vW * vec3(2.6, 0.7, 2.6) + 3.0), cl);
      float c2 = 1.0 - smoothstep(12.0, 45.0, d);
      blade = mix(0.5, n3(vec3(vW.x * 15.0 + n.x * vW.y * 9.0, vW.y * 2.2, vW.z * 15.0 + n.z * vW.y * 9.0)), c2);
      n = normalize(n + vec3(blade - 0.5, 0.0, tuft - 0.5) * 0.55 * cl);
    }
    vec3 grass = mix(vec3(0.05, 0.105, 0.03), vec3(0.15, 0.2, 0.055), g * 0.5 + g2 * 0.3 + (tuft - 0.5) * 0.7 + (blade - 0.5) * 0.9 + 0.1);
    grass = mix(grass, vec3(0.2, 0.17, 0.07), smoothstep(0.62, 0.85, n3(vW * 0.09 + 31.0)) * 0.45);
    {
      vec3 fp = vW * vec3(1.9, 0.0, 1.9);
      float fh = h3(floor(fp) + 5.0);
      grass = mix(grass, fh > 0.985 ? vec3(0.9, 0.36, 0.03) : vec3(0.85, 0.8, 0.62), step(0.965, fh) * (1.0 - smoothstep(0.08, 0.16, length(fract(fp.xz) - 0.3 - 0.4 * fract(fh * 91.0)))) * (1.0 - smoothstep(20.0, 60.0, d)));
    }
    float meadow = smoothstep(0.5, 0.78, n.y + (g2 - 0.5) * 0.3) * (1.0 - smoothstep(70.0, 110.0, vW.y + (g - 0.5) * 40.0));
    c = mix(mix(c, grass, max(meadow, hill) * (1.0 - forest) * (1.0 - uFrost)), sn, snow * (1.0 - forest * 0.75) * mix(1.0 - hill, 1.0, uFrost));
    // Luz de la luna y el cielo.
    float moon = max(dot(n, uMoon), 0.0);
    // Relleno frío del lado de la persona: desde el jardín las montañas se ven a contraluz y quedaban planas.
    float fill = max(dot(n, vec3(0.78, 0.28, 0.56)), 0.0);
    c *= 0.15 + 0.22 * uDay + 0.8 * moon + 0.46 * fill * fill + 0.06 * max(n.y, 0.0);
    // La luz azul del cielo adentro de la nieve. De noche, más en la cara que no mira a la luna: si no, se confundía con el
    // cielo y a la montaña parecía faltarle un pedazo.
    c += sn * mix(vec3(0.05, 0.055, 0.1) + vec3(0.13, 0.15, 0.2) * (1.0 - hill) * (1.0 - smoothstep(0.0, 0.4, moon + fill * fill * 0.6)), vec3(0.05, 0.055, 0.1), uDay) * (0.6 + 0.4 * n.y) * max(snow * mix(1.0 - hill, 1.0, uFrost), hill * uFrost);
    // El pie se funde con la nieve del suelo (sin borde) y las lomas son de la misma nieve.
    // (De noche, azul profundo; de día, blanca con las sombras celestes.) De cerca, las olitas que peina el viento.
    float gl0 = max(dot(n, normalize(vec3(-0.45, 0.8, -0.4))), 0.0);
    vec3 gnd = mix(vec3(0.135, 0.165, 0.39), mix(vec3(0.25, 0.33, 0.6), vec3(0.43, 0.48, 0.67), smoothstep(0.35, 0.95, gl0)), uDay) * (0.72 + 0.45 * gl0);
    // (Del verde de la pradera de al lado: más claro, la loma parecía apoyada encima.)
    vec3 lawn = grass * vec3(0.62, 0.92, 0.5) * (0.3 + 0.3 * uDay + 0.6 * gl0);
    float rip = sin(dot(vW.xz, vec2(1.9, 1.1)) * 1.5 + vW.y * 2.2 + n3(vW * 0.21) * 9.0 + g3 * 0.8);
    gnd *= 1.0 + uFrost * (0.075 * rip + 0.16 * (w0 - 0.5) + 0.07 * (g3 - 0.5)) * cl;
    gnd = mix(lawn, gnd, uFrost);
    c = mix(gnd, c, smoothstep(-1.0, 7.0, vW.y + (g - 0.5) * 6.0) * mix(1.0, 0.25 + 0.75 * forest, hill));
    // La aurora tiñe de verde las laderas que miran al norte.
    float north = clamp(-n.z, 0.0, 1.0);
    c = dayLit(c);
    c += (1.0 - uDay) * vec3(0.04, 0.17, 0.12) * north * (0.55 + 0.45 * sin(uTime * 0.2 + vW.x * 0.004)) * (0.25 + snow) * 0.8 * uFrost;
    // Destellos de la nieve bajo la luna (sólo cerca, si no titila todo).
    // De cerca, granitos de 2 cm; de lejos, celdas grandes (de cerca ésas eran baldosas blancas).
    float gl = step(0.9965, h3(floor(vW * 1.4))) * smoothstep(55.0, 90.0, d) * (1.0 - smoothstep(120.0, 300.0, d))
      + step(0.9988, h3(floor(vW * 42.0))) * (1.0 - smoothstep(9.0, 22.0, d));
    c += vec3(0.5, 0.6, 0.9) * gl * snow * moon * mix(1.0 - hill, 1.0, uFrost);
    // Bruma: abajo la misma niebla que el suelo; arriba mucho menos (las cumbres asoman sobre la neblina del valle).
    float fogF = 1.0 - exp(-uDen * uDen * d * d);
    float alt = clamp(vW.y / 130.0, 0.0, 1.0);
    fogF *= mix(1.0, 0.32, alt * alt * (3.0 - 2.0 * alt));
    fogF = max(fogF, smoothstep(200.0, uView, d) * 0.55 * (1.0 - hill));
    // Al borde de lo que existe, ya son niebla (no se nota cuando aparecen).
    fogF = max(fogF, smoothstep(uView - 170.0, uView - 15.0, d) * (1.0 - hill));
    c = mix(c, uFog, clamp(fogF, 0.0, 1.0));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function pool(geo, mat, cap) {
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0;
  m.frustumCulled = false;
  m.userData.cap = cap;
  m.userData.noSnow = true;
  m.userData.noAO = true; // las sombras de contacto dibujaban una línea negra en los filos lejanos
  m.name = 'montañas';
  return m;
}

export function createMountains(root, { tier, fog, moon }) {
  const low = !tier || tier.grass < 10000;
  const U = {
    uFog: { value: fog ? fog.color : new THREE.Color('#1a2140') },
    uDen: { value: fog ? fog.density : 0.009 },
    uMoon: { value: moon.clone().normalize() },
    uView: { value: low ? 760 : TERRAIN_VIEW },
    uTime,
    uFrost,
    ...DAY_U,
  };
  GRID.peak = low ? [48, 16] : [76, 24];
  GRID.hill = low ? [22, 6] : [30, 8];
  grids.clear();
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, fog: false });
  mat.userData.noSnow = true;
  const peakNear = PEAK_SHAPES.map((s) => pool(build(s, ...GRID.peak), mat, low ? 6 : 10));
  const peakFar = PEAK_SHAPES.map((s) => pool(build(s, low ? 22 : 34, low ? 8 : 11), mat, low ? 30 : 64));
  const hillNear = HILL_SHAPES.map((s) => pool(build(s, ...GRID.hill), mat, low ? 16 : 24));
  const hillFar = HILL_SHAPES.map((s) => pool(build(s, 12, 4), mat, low ? 70 : 150));
  const all = [...peakNear, ...peakFar, ...hillNear, ...hillFar];
  const group = new THREE.Group();
  group.name = 'montañas';
  group.userData.noSnow = true;
  group.add(...all);
  root.add(group);

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const S = new THREE.Vector3();
  const P = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const built = new THREE.Vector3(1e9, 0, 1e9);
  const list = [];
  let shown = 0;
  function put(m, it) {
    if (m.count >= m.userData.cap) return;
    const i = m.count++;
    // La rotación de la malla y la de los choques son la misma: x local estirado `e`.
    Q.setFromAxisAngle(Y, it.rot);
    M.compose(P.set(it.x, -2, it.z), Q, S.set(it.r * it.e, it.H + 2, it.r));
    m.setMatrixAt(i, M);
    m.geometry.attributes.aInfo.array.set([it.H, it.seed, it.kind, 0], i * 4);
  }
  function rebuild(cx, cz) {
    built.set(cx, 0, cz);
    for (const m of all) m.count = 0;
    list.length = 0;
    terrainItemsNear(cx, cz, U.uView.value.valueOf(), list);
    // Las más cercanas primero (si no alcanza el lugar, se quedan afuera las de más lejos).
    list.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - a.reach - (Math.hypot(b.x - cx, b.z - cz) - b.reach));
    for (const it of list) {
      const dEdge = Math.hypot(it.x - cx, it.z - cz) - it.reach;
      const isNear = dEdge < LOD_NEAR;
      if (it.kind === 0) {
        const k = it.tpl;
        const m = isNear && peakNear[k].count < peakNear[k].userData.cap ? peakNear[k] : peakFar[k];
        put(m, it);
      } else {
        const m = isNear && hillNear[it.tpl].count < hillNear[it.tpl].userData.cap ? hillNear[it.tpl] : hillFar[it.tpl];
        put(m, it);
      }
    }
    shown = list.length;
    for (const m of all) {
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.aInfo.needsUpdate = true;
    }
  }
  return {
    group,
    get count() { return shown; },
    // Para probar: qué hay cerca de un punto y qué alto es el terreno ahí.
    near(x, z, R) { return terrainItemsNear(x, z, R, []); },
    heightAt: terrainHeight,
    // Con la cámara (o lo que se mueva) y la niebla de este cuadro.
    update(cam, fogNow) {
      if (fogNow) {
        U.uDen.value = fogNow.density;
        if (U.uFog.value !== fogNow.color) U.uFog.value = fogNow.color;
      }
      if (Math.hypot(cam.x - built.x, cam.z - built.z) > 24) rebuild(cam.x, cam.z);
    },
  };
}
