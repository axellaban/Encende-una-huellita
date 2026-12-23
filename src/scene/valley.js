// El valle del cielo (pisos altos): un paisaje que sale del mar de nubes y no termina nunca. Sale de una semilla:
// el mundo está partido en celdas de CELL metros y cada celda decide con un hash qué tiene (siempre lo mismo para la
// misma celda): un pilar de piedra con árboles en flor (escarchados en Navidad) y a veces una cascada, una meseta con un
// lago (helado en invierno), pinos, una cabañita con las ventanas encendidas y una cascada que sale del lago, o una
// montaña enorme con la cumbre nevada. Entre pilares vecinos, puentes colgantes. Sólo existe lo que está a menos de
// VIEW_R de la cámara: al volar en el trineo del piso 99, lo nuevo sube despacio desde las nubes, lejos, en la bruma.
// Todo es geometría por plantillas (InstancedMesh) y un shader con la textura de la piedra (estratos, grietas, musgo,
// nieve con destellos), así que cuesta pocos dibujos aunque el paisaje sea infinito.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALL_CENTER, uTime, rand } from './world.js';
import { glowTexture } from './textures.js';
import { uFeet } from './flora.js';

// Se puede apagar (false) si en algún teléfono pesa demasiado.
export const VALLEY_READY = true;

// El sol, más bien bajo: cada columna tiene su lado de luz y su lado de sombra azul.
const SUN = new THREE.Vector3(-0.66, 0.56, -0.44).normalize();

// Las nubes de algodón y la bruma (heaven.js) se repiten en baldosas de TILE metros alrededor de la cámara.
export const TILE = 600;
export const WRAP_GLSL = /* glsl */ `
  uniform vec3 uCam;
  vec2 wrapShift(vec2 c){ vec2 rel = mod(c - uCam.xz + ${(TILE / 2).toFixed(1)}, ${TILE.toFixed(1)}) - ${(TILE / 2).toFixed(1)}; return uCam.xz + rel - c; }`;
const wrapRel = (c, cam) => ((((c - cam + TILE / 2) % TILE) + TILE) % TILE) - TILE / 2;

// ---------------------------------------------------------------- la semilla
export const CELL = 92;
const VIEW_R = 335; // lo que existe alrededor de la cámara
const CLEAR_R = 82; // alrededor del salón no hay nada (se ve el valle de lejos)

function hash(ix, iz, k) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2654435761);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const cellCache = new Map();
// Lo que hay en la celda (ix, iz), o null. `topY`: la altura de arriba (en las montañas, la cumbre). Cada cosa queda
// entera adentro de su celda (con 4 m de margen), así que para saber qué hay en un punto alcanza con mirar su celda.
export function cellItem(ix, iz) {
  const key = `${ix},${iz}`;
  if (cellCache.has(key)) return cellCache.get(key);
  if (cellCache.size > 5000) cellCache.clear();
  let it = null;
  const roll = hash(ix, iz, 1);
  const kind = roll < 0.085 ? 'peak' : roll < 0.24 ? 'mesa' : roll < 0.66 ? 'pillar' : roll < 0.74 ? 'isle' : null;
  if (kind) {
    const h2 = hash(ix, iz, 2);
    const r = kind === 'peak' ? 27 + h2 * 13 : kind === 'mesa' ? 16 + h2 * 9 : kind === 'isle' ? 7 + h2 * 6 : 7 + h2 * 9;
    const room = Math.max(0, CELL / 2 - r - 4);
    const x = (ix + 0.5) * CELL + (hash(ix, iz, 3) - 0.5) * 2 * room;
    const z = (iz + 0.5) * CELL + (hash(ix, iz, 4) - 0.5) * 2 * room;
    const dh = Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z);
    if (dh > (kind === 'peak' ? 150 + r : CLEAR_R + r * 0.5)) {
      const h5 = hash(ix, iz, 5);
      // Cerca del salón más bajitos (no tapan el horizonte); más lejos, más altos.
      const grow = Math.min(1, (dh - CLEAR_R) / 160);
      // Una de cada tres columnas es una aguja altísima: entre ellas se vuela.
      const tall = kind === 'pillar' && dh > CLEAR_R + 45 && hash(ix, iz, 12) < 0.36 ? 0.45 + 0.55 * grow : 0;
      const topY = kind === 'peak' ? 50 + h5 * 48 : kind === 'mesa' ? 6 + h5 * 8 + grow * 5 : kind === 'isle' ? 34 + h5 * 34 : 8 + h5 * 14 + grow * 12 + tall * (20 + h5 * 34);
      it = {
        kind, x, z, r, topY, ix, iz, key,
        tpl: Math.floor(hash(ix, iz, 6) * 4),
        rot: hash(ix, iz, 7) * Math.PI * 2,
        fall: kind === 'mesa' ? hash(ix, iz, 8) < 0.8 : kind === 'pillar' ? hash(ix, iz, 8) < 0.4 : kind === 'isle',
        fallA: hash(ix, iz, 9) * Math.PI * 2,
        cabin: kind === 'mesa' && hash(ix, iz, 10) < 0.65,
        seed: hash(ix, iz, 11),
        // Una arboleda en flor al pie, que asoma de la bruma.
        grove: kind === 'pillar' && (tall > 0 || hash(ix, iz, 13) < 0.4),
      };
    }
  }
  cellCache.set(key, it);
  return it;
}

// Todo lo que hay a menos de R metros de (x, z).
// Los bosques de piedra: columnas finas y altísimas, agrupadas (hay zonas tupidas y zonas abiertas), entre las que se vuela.
// Van en una grilla más chica (cuatro por celda) y nunca se meten adentro de lo que ya hay en esa celda.
const HALF = CELL / 2;
const needleCache = new Map();
function needleItem(ix, iz) {
  const key = `n${ix},${iz}`;
  if (needleCache.has(key)) return needleCache.get(key);
  if (needleCache.size > 8000) needleCache.clear();
  let it = null;
  const wood = Math.sin(ix * 0.36 + iz * 0.21 + 0.8) + Math.sin(iz * 0.33 - ix * 0.17 + 2.1); // -2..2: qué tan tupido
  if (hash(ix, iz, 101) < 0.4 + wood * 0.2) {
    const h = hash(ix, iz, 102);
    const r = 4.4 + h * 5.2;
    const room = HALF / 2 - r - 2;
    const x = (ix + 0.5) * HALF + (hash(ix, iz, 103) - 0.5) * 2 * room;
    const z = (iz + 0.5) * HALF + (hash(ix, iz, 104) - 0.5) * 2 * room;
    const dh = Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z);
    const big = cellItem(Math.floor(ix / 2), Math.floor(iz / 2));
    if (dh > CLEAR_R + 26 && !(big && Math.hypot(big.x - x, big.z - z) < big.r * 1.1 + r + 4)) {
      const grow = Math.min(1, (dh - CLEAR_R) / 150);
      it = {
        kind: 'pillar', needle: true, x, z, r, ix, iz, key,
        topY: 9 + grow * (12 + hash(ix, iz, 105) ** 1.6 * 62),
        tpl: Math.floor(hash(ix, iz, 106) * 4),
        rot: hash(ix, iz, 107) * Math.PI * 2,
        fall: hash(ix, iz, 108) < 0.12,
        fallA: hash(ix, iz, 109) * Math.PI * 2,
        tree: hash(ix, iz, 110),
        seed: hash(ix, iz, 111),
        grove: false,
      };
    }
  }
  needleCache.set(key, it);
  return it;
}

export function valleyItemsNear(x, z, R) {
  const out = [];
  for (let i = Math.floor((x - R) / HALF), i9 = Math.floor((x + R) / HALF); i <= i9; i++) {
    for (let j = Math.floor((z - R) / HALF), j9 = Math.floor((z + R) / HALF); j <= j9; j++) {
      const it = needleItem(i, j);
      if (it && Math.hypot(it.x - x, it.z - z) < R + it.r) out.push(it);
    }
  }
  const i0 = Math.floor((x - R) / CELL);
  const i1 = Math.floor((x + R) / CELL);
  const j0 = Math.floor((z - R) / CELL);
  const j1 = Math.floor((z + R) / CELL);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const it = cellItem(i, j);
      if (it && Math.hypot(it.x - x, it.z - z) < R + it.r) out.push(it);
    }
  }
  return out;
}

// La altura a pasar sobre una cosa a `d` metros (en el plano) de su centro, o -Infinity si queda afuera.
function surfaceAt(it, d, pad) {
  if (it.kind === 'peak') {
    const k = 1 - (d - pad) / it.r;
    return k > 0 ? it.topY * Math.min(1, k) ** 1.15 + 3 : -Infinity;
  }
  if (d > it.r * 1.05 + pad) return -Infinity;
  // Arriba: los árboles en flor de los pilares, los pinos y la cabaña de las mesetas.
  return it.topY + (it.kind === 'mesa' ? 10 : d < it.r * 0.8 ? it.r * 0.75 + 2.5 : it.r * 0.35 + 2);
}

// Para el trineo del piso 99: qué tan alto hay que ir en (x, z) para no chocar (o -Infinity si no hay nada).
// `goal`: la meseta donde estás por bajar (ahí no hace falta pasar por arriba de los pinos: la pista está libre).
export function valleyClearance(x, z, pad = 3, goal = null) {
  let m = -Infinity;
  for (const it of valleyItemsNear(x, z, pad + 5)) {
    const d = Math.hypot(x - it.x, z - it.z);
    if (goal && it.key === goal.key) { if (d < it.r + pad) m = Math.max(m, it.topY + 2.6); } else m = Math.max(m, surfaceAt(it, d, pad));
  }
  return m;
}
// Lo más cercano a un punto a la altura `y`: `d` es cuánto falta para tocar la pared (negativo: adentro).
export function valleyNearest(x, z, y) {
  let best = null;
  for (const it of valleyItemsNear(x, z, 6)) {
    const dc = Math.hypot(x - it.x, z - it.z);
    let wall = it.r;
    let top = it.topY + 2;
    if (it.kind === 'peak') {
      wall = it.r * Math.max(0, 1 - Math.max(0, y) / it.topY) ** (1 / 1.15);
      top = it.topY;
    }
    if (y > top || (it.kind === 'isle' && y < it.topY - it.r * 1.7)) continue;
    const d = dc - wall;
    if (!best || d < best.d) best = { d, x: it.x, z: it.z, it };
  }
  return best;
}

// ---------------------------------------------------------------- las mesetas, para bajar y caminar (skyland.js)
let PINES = 12; // cuántos pinos por meseta (menos en el celular)
// La meseta que hay en un punto, o null.
export function mesaAt(x, z) {
  const it = cellItem(Math.floor(x / CELL), Math.floor(z / CELL));
  return it && it.kind === 'mesa' && Math.hypot(x - it.x, z - it.z) < it.r * 0.97 ? it : null;
}
export const lakeOf = (it) => (it.lake ??= { x: it.x + Math.cos(it.fallA) * it.r * 0.2, z: it.z + Math.sin(it.fallA) * it.r * 0.2, r: it.r * 0.5 });
// La cabañita (si hay): la misma casa del pueblito, de frente al lago.
export function cabinOf(it) {
  if (!it.cabin) return null;
  if (!it.house) {
    const a = it.fallA + Math.PI + 0.7;
    const x = it.x + Math.cos(a) * it.r * 0.6;
    const z = it.z + Math.sin(a) * it.r * 0.6;
    it.house = { x, z, rot: Math.atan2(it.x - x, it.z - z), s: 1, type: Math.floor(it.seed * 7) % 2 ? 'house_a' : 'house_b', h: Math.floor(it.seed * 1e6) + 7, sky: true };
  }
  return it.house;
}
// Dónde apoya el trineo: de costado al lago, del lado de enfrente de la cascada, con la llegada y la salida libres.
export function apronOf(it) {
  if (!it.apron) {
    const a = it.fallA + Math.PI - 0.85;
    it.apron = { x: it.x + Math.cos(a) * it.r * 0.62, y: it.topY, z: it.z + Math.sin(a) * it.r * 0.62, yaw: Math.atan2(Math.sin(a), -Math.cos(a)), it };
  }
  return it.apron;
}
// Con alas se baja al lado: entre el trineo y la cabañita, en la orilla del lago.
export function perchOf(it) {
  const a = it.fallA + Math.PI - 0.12;
  return { x: it.x + Math.cos(a) * it.r * 0.58, y: it.topY, z: it.z + Math.sin(a) * it.r * 0.58, yaw: a, it };
}
// Pinos en la orilla: ni en la salida del agua, ni contra la cabaña, ni en la pista del trineo.
export function pinesOf(it) {
  if (it.pines) return it.pines;
  const out = [];
  const hs = cabinOf(it);
  const ap = apronOf(it);
  const sx = Math.sin(ap.yaw);
  const sz = Math.cos(ap.yaw);
  for (let k = 0; k < PINES; k++) {
    const a = hash(it.ix, it.iz, 40 + k) * Math.PI * 2;
    const d = it.r * (0.72 + hash(it.ix, it.iz, 60 + k) * 0.2);
    const x = it.x + Math.cos(a) * d;
    const z = it.z + Math.sin(a) * d;
    if (hs && Math.hypot(x - hs.x, z - hs.z) < 5.5) continue;
    if (it.fall && Math.abs(Math.atan2(Math.sin(a - it.fallA), Math.cos(a - it.fallA))) < 0.35) continue;
    if (Math.abs((x - ap.x) * sz - (z - ap.z) * sx) < 3.6) continue;
    out.push({ x, z, a, s: 4 + hash(it.ix, it.iz, 80 + k) * 5 });
  }
  return (it.pines = out);
}
// La meseta más cómoda para bajar desde `p` mirando hacia `yaw`: cerca y, si se puede, adelante.
export function mesaAhead(p, yaw, max = 320) {
  let best = null;
  let low = Infinity;
  for (const it of valleyItemsNear(p.x, p.z, max)) {
    if (it.kind !== 'mesa') continue;
    const d = Math.hypot(it.x - p.x, it.z - p.z);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(it.x - p.x, it.z - p.z) - yaw), Math.cos(Math.atan2(it.x - p.x, it.z - p.z) - yaw)));
    const cost = d + off * 45 + (d < 40 ? 60 : 0);
    if (cost < low) { low = cost; best = it; }
  }
  return best;
}

// ---------------------------------------------------------------- materiales
const NOISE_GLSL = /* glsl */ `
  float hh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hh3(i), hh3(i + vec3(1,0,0)), f.x), mix(hh3(i + vec3(0,1,0)), hh3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hh3(i + vec3(0,0,1)), hh3(i + vec3(1,0,1)), f.x), mix(hh3(i + vec3(0,1,1)), hh3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// Vértice común: la instancia (con su normal bien escalada), la subida desde las nubes de lo recién aparecido
// (aInfo.y: cuándo nació) y la subida de todo el valle al llegar a los pisos del cielo (uRise).
const VERT = /* glsl */ `
  uniform float uRise; uniform float uTime;
  attribute vec4 aInfo; // x: altura de arriba, y: cuándo apareció, z: tipo (0 pilar, 1 meseta, 2 montaña), w: semilla
  varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec4 vInfo; varying vec2 vUv; varying vec3 vL;
  void main(){
    #ifdef USE_COLOR
      vC = color;
    #else
      vC = vec3(1.0);
    #endif
    vUv = uv;
    vL = position;
    mat4 im = instanceMatrix;
    vec3 s2 = max(vec3(dot(im[0].xyz, im[0].xyz), dot(im[1].xyz, im[1].xyz), dot(im[2].xyz, im[2].xyz)), vec3(1e-6));
    vN = normalize(mat3(modelMatrix) * (mat3(im) * (normal / s2)));
    vec4 w = modelMatrix * im * vec4(position, 1.0);
    float age = clamp((uTime - aInfo.y) / 4.0, 0.0, 1.0);
    float rise = (1.0 - age * age * (3.0 - 2.0 * age)) * (aInfo.x + 14.0);
    w.y -= uRise + rise;
    vW = w.xyz;
    vInfo = vec4(aInfo.x - rise, aInfo.yzw);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

// Bruma: lo lejano se aclara hacia el color del cielo y, al borde de lo que existe, ya es casi el horizonte (así no
// se nota cuando algo aparece o desaparece); la base se funde con el mar de nubes (y = -0,4).
//
// Entre capa y capa, el aire se pone azul (lo de atrás siempre más pálido que lo de adelante) y la bruma sube desde las
// nubes por las paredes, más alta cuanto más lejos: así se lee la profundidad del valle.
const HAZE_GLSL = /* glsl */ `
  #ifndef LOW_Y
  #define LOW_Y 8.5
  #endif
  uniform vec3 uHaze; uniform vec3 uHorizon;
  vec3 haze(vec3 c, vec3 w){
    float d = length(w.xz - cameraPosition.xz);
    vec3 air = uHaze * vec3(0.66, 0.82, 1.02);
    c = mix(c, air, (1.0 - exp(-d * 0.0052)) * 0.62);
    c = mix(c, uHaze, smoothstep(120.0, 340.0, d) * 0.6);
    c = mix(c, mix(uHaze, uHorizon, 0.55), smoothstep(235.0, ${(VIEW_R - 18).toFixed(1)}, d));
    float wave = sin(w.x * 0.045 + w.z * 0.03) + sin(w.z * 0.06 - w.x * 0.02 + 1.7);
    float bank = 1.0 - smoothstep(2.0, 15.0 + wave * 3.0 + d * 0.06, w.y);
    c = mix(c, uHaze, bank * smoothstep(20.0, 170.0, d) * 0.72);
    float low = 1.0 - smoothstep(-0.3, LOW_Y, w.y);
    return mix(c, uHaze, low * 0.94);
  }`;

function terrainMaterial(U) {
  return new THREE.ShaderMaterial({
    fog: false,
    vertexColors: true,
    uniforms: U,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uSnow; uniform vec3 uFeet[4]; uniform float uTime;
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec4 vInfo;
      ${NOISE_GLSL}
      ${HAZE_GLSL}
      void main(){
        if (vW.y < -0.35) discard;
        vec3 n = normalize(vN);
        float seed = vInfo.w * 31.0;
        vec3 base = vC;
        // Textura de la piedra: estratos que se ondulan, grano, manchas y grietas.
        float g = n3(vW * 0.35 + seed);
        float g2 = n3(vW * 1.4 + seed * 2.0);
        float st = sin(vW.y * 1.25 + n3(vW * 0.05 + seed) * 6.0);
        base *= 0.9 + 0.1 * st;
        base *= 0.82 + 0.26 * g + 0.1 * g2;
        // Chorreaduras verticales de agua y tiempo, como en las columnas de piedra caliza.
        float drip = n3(vec3(vW.x * 0.9, vW.y * 0.06, vW.z * 0.9) + seed);
        // Relieve: la luz sigue los surcos y las grietas (el alto del dibujo inclina la normal).
        float hgt = drip * 1.3 + g * 1.9 + g2 * 0.45;
        if (vInfo.z > 1.5) hgt += n3(vW * 0.085 + seed) * 9.0 + abs(n3(vW * 0.16 + seed * 2.0) - 0.5) * 7.0;
        vec3 dpx = dFdx(vW);
        vec3 dpy = dFdy(vW);
        vec3 r1 = cross(dpy, n);
        vec3 r2 = cross(n, dpx);
        float det = dot(dpx, r1);
        vec3 slope = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2) / max(abs(det), 1e-6);
        slope *= min(1.0, 1.6 / max(length(slope), 1e-4));
        // En las mesetas planas casi nada (la nieve de arriba es lisa).
        slope *= 1.0 - 0.85 * smoothstep(0.55, 0.9, n.y);
        vec3 ng = n;
        n = normalize(n - slope * (0.85 / (1.0 + distance(vW, cameraPosition) * 0.004)) + vec3(0.0, 1e-4, 0.0));
        base *= 0.72 + 0.5 * drip;
        vec3 nS = normalize(mix(ng, n, 0.4)); // para la nieve: sin el grano de cada píxel
        base = mix(base, vec3(0.16, 0.3, 0.27), smoothstep(0.55, 0.8, n3(vec3(vW.x * 0.3, vW.y * 0.09, vW.z * 0.3) + seed * 1.7)) * 0.5);
        float cr = abs(n3(vW * vec3(0.16, 0.045, 0.16) + seed * 3.0) - 0.5);
        base *= mix(vInfo.z > 1.5 ? 0.9 : 0.68, 1.0, smoothstep(0.0, 0.03, cr));
        // Líquenes dorados sueltos.
        base = mix(base, vec3(0.7, 0.6, 0.36), smoothstep(0.6, 0.85, n3(vW * 0.21 + 9.0)) * 0.18);
        // Arriba: musgo (o nieve en invierno). En las montañas, nieve sobre la línea de nieve.
        float top = vInfo.x;
        float jag = n3(vW * 0.22 + seed) * 3.5;
        float cap;
        if (vInfo.z > 1.5) {
          float line = top * mix(0.68, 0.5, uSnow) + (n3(vW * 0.06 + seed) - 0.5) * 14.0;
          // Sobre la línea de nieve, la roca asoma en las caras más empinadas y en vetas.
          float steep = smoothstep(0.18, 0.5, nS.y + (g - 0.5) * 0.5 + (n3(vW * vec3(0.5, 0.08, 0.5) + seed) - 0.5) * 0.5);
          cap = smoothstep(line - 3.0, line + 3.0, vW.y) * mix(steep, 1.0, smoothstep(top * 0.86, top * 0.95, vW.y));
          cap = max(cap, smoothstep(0.6, 0.85, nS.y + (g - 0.5) * 0.4) * smoothstep(line * 0.55, line, vW.y));
          // Canaletas de nieve que bajan por las laderas.
          float gully = smoothstep(0.62, 0.7, n3(vec3(atan(vW.z, vW.x + 1e-4) * 9.0, vW.y * 0.05, seed)));
          cap = max(cap, gully * smoothstep(line * 0.45, line * 0.9, vW.y) * 0.9);
        } else {
          float depth = top - vW.y;
          cap = 1.0 - smoothstep(1.2 + jag, 4.2 + jag * 1.8, depth);
          cap = max(cap, smoothstep(0.62, 0.85, nS.y + (g - 0.5) * 0.3) * (1.0 - smoothstep(8.0, 22.0, depth)));
        }
        vec3 moss = vec3(0.34, 0.56, 0.26) * (0.8 + 0.4 * g);
        // La nieve no pasa de ~0,9 con el sol de frente: si no, el bloom la vuelve un manchón blanco.
        vec3 snow = vec3(0.74, 0.78, 0.84) * (0.92 + 0.08 * g2);
        vec3 capC = vInfo.z > 1.5 ? snow : mix(moss, snow, uSnow);
        cap = clamp(cap, 0.0, 1.0);
        base = mix(base, capC, cap);
        float snowK = cap * (vInfo.z > 1.5 ? 1.0 : uSnow);
        float sun = max(dot(n, uSun), 0.0);
        float lit = 0.3 + 1.05 * sun + 0.16 * max(n.y, 0.0);
        lit = mix(lit, 0.3 + 0.62 * sun + 0.1 * max(n.y, 0.0), snowK);
        vec3 c = base * lit;
        // Al sol la nieve se entibia apenas; a la sombra, azul.
        c *= mix(vec3(1.0), vec3(1.04, 1.0, 0.95), sun * snowK);
        // Del lado de la sombra, la nieve toma el azul del cielo.
        c += vec3(0.03, 0.06, 0.12) * (1.0 - sun) * snowK;
        // Y la piedra también: sombra azul, no gris.
        c = mix(c * vec3(0.72, 0.92, 1.28), c * vec3(1.08, 1.0, 0.9), smoothstep(0.0, 0.5, sun));
        // De cerca (se camina por arriba de las mesetas): la nieve hace ondas que dejó el viento, con su lado azul, y un grano
        // finito que chispea. De lejos se apaga: sería ruido.
        float dCam = distance(vW, cameraPosition);
        float nearK = snowK * (1.0 - smoothstep(26.0, 70.0, dCam)) * smoothstep(0.55, 0.85, ng.y);
        if (nearK > 0.01) {
          vec2 q = vW.xz + vec2(n3(vW * 0.23), n3(vW * 0.23 + 7.0)) * 3.4;
          float e = 0.12;
          vec2 dir = vec2(0.82, 0.57); // para donde sopla
          #define DUNE(p) (n3(vec3(dot(p, dir) * 0.75, 3.0, dot(p, vec2(-dir.y, dir.x)) * 0.26)) * 0.62 + n3(vec3(p * 2.1, 5.0).xzy) * 0.13)
          float h0 = DUNE(q);
          vec2 gr = vec2(DUNE(q + vec2(e, 0.0)) - h0, DUNE(q + vec2(0.0, e)) - h0) / e;
          float side = dot(-gr, normalize(uSun.xz)); // la cara que mira al sol y la que no
          float wave = clamp(side * 1.5, -1.0, 1.0);
          c *= 1.0 + nearK * (wave * (wave > 0.0 ? 0.07 : 0.2) - 0.06);
          c = mix(c, c * vec3(0.84, 0.95, 1.12), nearK * smoothstep(0.0, 0.7, -wave) * 0.8);
          float grain = hh3(floor(vW * 90.0));
          c *= 1.0 + (grain - 0.5) * 0.05 * nearK * (1.0 - smoothstep(4.0, 12.0, dCam));
        }
        // Fuera de Navidad, de cerca: matas de pasto con su sombra, manchones más dorados, la brisa que pasa y florcitas sueltas.
        float lawn = cap * (1.0 - uSnow) * step(vInfo.z, 1.5) * (1.0 - smoothstep(30.0, 85.0, dCam)) * smoothstep(0.5, 0.85, ng.y);
        if (lawn > 0.01) {
          float wind = n3(vec3(vW.xz * 0.11 - vec2(0.82, 0.57) * uTime * 0.35, 2.0));
          vec2 q = vW.xz + vec2(0.82, 0.57) * wind * 0.22;
          float tuft = n3(vec3(q.x * 1.1, 1.0, q.y * 1.1)) * 0.4 + n3(vec3(q.x * 5.3, 6.0, q.y * 5.3)) * 0.6;
          float blade = n3(vec3(dot(q, vec2(0.8, 0.6)) * 19.0, 4.0, dot(q, vec2(-0.6, 0.8)) * 15.0));
          float fine = 1.0 - smoothstep(7.0, 24.0, dCam);
          float k = tuft * 0.62 + mix(0.5, blade, fine) * 0.38;
          vec3 grass = mix(vec3(0.21, 0.4, 0.14), vec3(0.45, 0.64, 0.24), smoothstep(0.2, 0.8, k));
          grass = mix(grass, grass * vec3(1.3, 1.06, 0.62), smoothstep(0.5, 0.78, n3(vW * 0.16 + 4.0)) * 0.7);
          grass *= 0.9 + 0.28 * smoothstep(0.42, 0.8, wind);
          // Florcitas: una cada tanto, en manchones; blancas, amarillas, rosadas y naranjas.
          vec2 fc = floor(vW.xz / 0.42);
          float fh = hh3(vec3(fc, 7.0));
          float patchK = smoothstep(0.5, 0.66, n3(vW * 0.27 + 21.0));
          if (fh < 0.34 * patchK && dCam < 34.0) {
            vec2 o = (fract(vW.xz / 0.42) - 0.5 - (vec2(hh3(vec3(fc, 1.0)), hh3(vec3(fc, 2.0))) - 0.5) * 0.6) * 0.42;
            float r = length(o);
            float R = 0.05 + 0.03 * hh3(vec3(fc, 3.0));
            float pet = R * (0.74 + 0.26 * cos(atan(o.y, o.x + 1e-5) * 5.0 + fh * 40.0));
            float fk = hh3(vec3(fc, 5.0));
            vec3 fcol = fk < 0.34 ? vec3(0.86, 0.84, 0.78) : fk < 0.56 ? vec3(0.88, 0.66, 0.14) : fk < 0.78 ? vec3(0.84, 0.42, 0.56) : vec3(0.9, 0.42, 0.1);
            float aa = max(fwidth(r), 0.004);
            grass *= 1.0 - 0.35 * (1.0 - smoothstep(R, R * 1.9, r));
            grass = mix(grass, fcol, 1.0 - smoothstep(pet - aa, pet + aa, r));
            grass = mix(grass, vec3(0.78, 0.5, 0.1), 1.0 - smoothstep(R * 0.26 - aa, R * 0.26 + aa, r));
          }
          c = mix(c, grass * (0.42 + 0.78 * sun), lawn);
        }
        nearK = max(nearK, lawn);
        if (nearK > 0.01) {
          // Tu sombra y la de tu mascota, estiradas para el lado contrario al sol.
          vec2 away = -normalize(uSun.xz);
          for (int i = 0; i < 3; i++) {
            // El tercero es el trineo: una sombra grande.
            vec2 rr = (vW.xz - uFeet[i].xy) * (i == 2 ? 0.42 : 1.0);
            float al = dot(rr, away) - 0.42;
            float cr2 = dot(rr, vec2(-away.y, away.x));
            float sh = exp(-(al * al * 1.9 + cr2 * cr2 * 10.0)) * 0.5 + exp(-dot(rr, rr) * 14.0) * 0.3;
            c *= 1.0 - uFeet[i].z * sh * nearK * mix(vec3(0.85, 0.72, 0.52), vec3(0.62, 0.52, 0.4), step(uSnow, 0.5));
          }
        }
        // Destellos de la nieve al sol: puntitos de cerca, un poco más grandes de lejos.
        vec3 gp = vW * (dCam < 30.0 ? 38.0 : 9.0);
        vec3 gf = fract(gp) - 0.5;
        float spark = step(0.9965, hh3(floor(gp))) * (1.0 - smoothstep(0.1, 0.5, length(gf)));
        c += vec3(0.75, 0.8, 0.9) * spark * snowK * (0.4 + sun) * (0.45 + 0.55 * sin(uTime * 2.2 + hh3(floor(gp) + 3.0) * 40.0));
        gl_FragColor = vec4(haze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Copas en flor, pinos y puentes: color por vértice; en Navidad, nieve donde mira hacia arriba y copas escarchadas.
function plainMaterial(U) {
  return new THREE.ShaderMaterial({
    fog: false,
    defines: { LOW_Y: '3.6' }, // las arboledas del pie asoman de la bruma
    vertexColors: true,
    uniforms: U,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uSnow;
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying vec4 vInfo;
      ${NOISE_GLSL}
      ${HAZE_GLSL}
      void main(){
        if (vW.y < -0.35) discard;
        vec3 n = normalize(vN);
        vec3 base = vC * (0.88 + 0.24 * n3(vW * 0.9));
        float sat = max(max(vC.r, vC.g), vC.b) - min(min(vC.r, vC.g), vC.b);
        float bloom = step(0.12, sat) * step(vC.g, vC.r) * step(0.12, vC.b);
        // Las copas en flor: racimos (manchitas claras y huecos oscuros) y una superficie despareja, no una pelota.
        float f1 = n3(vW * 1.9);
        float f2 = n3(vW * 4.7 + 3.0);
        n = normalize(n + (vec3(f1, f2, n3(vW * 2.7 + 9.0)) - 0.5) * 1.15 * bloom);
        base = mix(base, vC * (0.5 + 0.55 * f1 + 0.45 * f2) + vec3(0.1, 0.04, 0.07) * smoothstep(0.6, 0.85, f2), bloom);
        if (uSnow > 0.0) {
          float up = n.y + (n3(vW * 2.1) - 0.5) * 0.45;
          float k = smoothstep(0.3, 0.6, up);
          k = mix(k, 0.55 * smoothstep(0.35, 0.9, n.y), bloom);
          vec3 snow = vec3(0.72, 0.76, 0.83) * (0.92 + 0.08 * hh3(floor(vW * 6.0)));
          base = mix(base, snow, clamp(k, 0.0, 1.0) * uSnow);
          base += vec3(0.4) * step(0.997, hh3(floor(vW * 14.0))) * k * uSnow;
        }
        float lit = 0.4 + 0.72 * max(dot(n, uSun), 0.0) + 0.14 * max(n.y, 0.0);
        gl_FragColor = vec4(haze(base * lit, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// El lago de cada meseta: en invierno hielo con grietas y destellos que refleja el cielo; si no, agua que se riza
// con el viento. Con una orilla de nieve (o de pasto) irregular.
function lakeMaterial(U) {
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: U,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uSnow; uniform float uTime; uniform vec3 uSun; uniform vec3 uFeet[4];
      varying vec3 vW; varying vec4 vInfo; varying vec3 vL;
      ${NOISE_GLSL}
      ${HAZE_GLSL}
      void main(){
        if (vW.y < -0.35) discard;
        vec2 q = vL.xy;
        float rr = length(q);
        float edge = 0.86 + (n3(vec3(q * 5.0, vInfo.w * 9.0)) - 0.5) * 0.14;
        vec3 V = normalize(cameraPosition - vW);
        float vy = clamp(V.y, 0.0, 1.0);
        float fres = 0.25 + 0.75 * (1.0 - vy) * (1.0 - vy) * (1.0 - vy);
        vec3 sky = mix(uHaze, uHorizon, 0.4);
        // Agua: azul verdoso profundo con olitas.
        float rip = n3(vec3(vW.xz * 0.9 + uTime * 0.35, uTime * 0.2)) + n3(vec3(vW.xz * 2.3 - uTime * 0.5, 3.0)) * 0.5;
        vec3 water = mix(vec3(0.1, 0.32, 0.4), sky, fres) + vec3(0.35) * smoothstep(1.05, 1.35, rip) * 0.4;
        // Hielo: celeste lechoso con grietas finas y destellos.
        float c1 = abs(n3(vec3(vW.xz * 0.45, 1.0)) - 0.5);
        float c2 = abs(n3(vec3(vW.xz * 1.3, 7.0)) - 0.5);
        vec3 ice = mix(vec3(0.62, 0.8, 0.88), vec3(0.4, 0.62, 0.74), n3(vec3(vW.xz * 0.2, 4.0)));
        ice = mix(ice, sky * 1.05, fres * 0.8);
        ice = mix(ice, vec3(0.86, 0.9, 0.94), (1.0 - smoothstep(0.0, 0.015, c1)) * 0.8 + (1.0 - smoothstep(0.0, 0.01, c2)) * 0.35);
        // Tu sombra apenas azulada y unos destellos finitos (de lejos, un poco más grandes).
        float dC = distance(vW, cameraPosition);
        for (int i = 0; i < 2; i++) { vec2 rr = vW.xz - uFeet[i].xy - normalize(-uSun.xz) * 0.35; ice *= 1.0 - uFeet[i].z * 0.34 * exp(-dot(rr, rr) * 3.2) * vec3(1.0, 0.75, 0.55); }
        vec3 gp = vW * (dC < 26.0 ? 34.0 : 8.0);
        vec3 gf = fract(gp) - 0.5; gf.y = 0.0;
        ice += vec3(0.8) * step(0.9972, hh3(floor(gp))) * (1.0 - smoothstep(0.1, 0.5, length(gf))) * (0.45 + 0.55 * sin(uTime * 2.0 + hh3(floor(gp) + 5.0) * 40.0));
        vec3 c = mix(water, ice, uSnow);
        vec3 shore = mix(vec3(0.34, 0.56, 0.26), vec3(0.78, 0.82, 0.88), uSnow);
        // Sin nieve: el agua se aclara en la orilla, después piedritas húmedas y recién ahí el pasto (el mismo de la meseta).
        if (uSnow < 0.5) {
          float gr = n3(vec3(vW.x * 5.3, 6.0, vW.z * 5.3)) * 0.6 + n3(vec3(vW.x * 1.1, 1.0, vW.z * 1.1)) * 0.4;
          vec3 pst = mix(vec3(0.21, 0.4, 0.14), vec3(0.45, 0.64, 0.24), smoothstep(0.2, 0.8, gr)) * (0.42 + 0.78 * max(uSun.y, 0.0));
          float peb = n3(vec3(vW.x * 7.0, 2.0, vW.z * 7.0));
          vec3 sand = mix(vec3(0.42, 0.37, 0.29), vec3(0.72, 0.66, 0.54), smoothstep(0.3, 0.7, peb));
          shore = mix(sand, pst, smoothstep(edge + 0.035, edge + 0.075, rr + (gr - 0.5) * 0.05));
          c = mix(c, vec3(0.3, 0.56, 0.54), smoothstep(edge - 0.2, edge - 0.02, rr) * 0.55);
        }
        c = mix(c, shore, smoothstep(edge - 0.04, edge + 0.02, rr));
        gl_FragColor = vec4(haze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Una cascada: agua que corre (franjas que bajan), espuma arriba, y se deshace en bruma abajo. En invierno, los
// bordes quedan helados (carámbanos quietos de distinto largo) y el agua corre por el medio.
function fallMaterial(U) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    uniforms: U,
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uSnow;
      varying vec2 vUv; varying vec3 vW; varying vec4 vInfo;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      ${HAZE_GLSL}
      void main(){
        if (vW.y < -0.35) discard;
        float x = vUv.x;
        float col = floor(x * 16.0);
        float sp = 0.5 + h(vec2(col, 3.0 + vInfo.w)) * 0.7;
        float s = fract(vUv.y * 6.0 + uTime * sp + h(vec2(col, 7.0)));
        float streak = smoothstep(0.0, 0.25, s) * (1.0 - smoothstep(0.55, 1.0, s));
        float edge = smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.84, 1.0, x));
        float bottom = smoothstep(-0.35, 7.0, vW.y);
        float foam = smoothstep(0.92, 1.0, vUv.y);
        float a = edge * bottom * (0.35 + 0.5 * streak) + foam * edge * 0.4;
        vec3 wc = mix(vec3(0.42, 0.62, 0.74), vec3(0.82, 0.9, 0.95), streak) + foam * 0.15;
        float side = 1.0 - smoothstep(0.12, 0.3, min(x, 1.0 - x));
        float drip = smoothstep(0.0, 0.03, vUv.y - (0.75 - h(vec2(floor(x * 40.0), 2.0)) * 0.5));
        float ice = uSnow * max(side * drip, 1.0 - smoothstep(0.0, 0.05, 1.0 - vUv.y));
        wc = mix(wc, vec3(0.82, 0.93, 1.08), ice);
        a = mix(a, edge * bottom * 0.85, ice);
        gl_FragColor = vec4(haze(wc, vW), clamp(a, 0.0, 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- plantillas
const col = (hex) => new THREE.Color(hex);
function paint(geo, c) {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// Color de piedra por cara: franjas por altura (como estratos, con el borde ondulado) y un poquito de variación por cara,
// así no quedan triángulos sueltos de otro color.
function tint(geo, palette, rnd, bands = 7) {
  const p = geo.attributes.position;
  const n = p.count;
  const a = new Float32Array(n * 3);
  const seed = rnd() * 50;
  const order = palette.map((_, i) => i).sort(() => rnd() - 0.5);
  const c = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    let x = 0; let y = 0; let z = 0;
    for (let k = 0; k < 3 && i + k < n; k++) { x += p.getX(i + k); y += p.getY(i + k); z += p.getZ(i + k); }
    x /= 3; y /= 3; z /= 3;
    const wave = 0.05 * Math.sin(Math.atan2(z, x) * 3 + seed) + 0.025 * Math.sin(Math.atan2(z, x) * 7 - seed);
    const band = Math.floor((y + wave) * bands + seed);
    const base = palette[order[((band % palette.length) + palette.length) % palette.length]];
    const j = 0.92 + rnd() * 0.14;
    c.copy(base).multiplyScalar(j);
    for (let k = 0; k < 3 && i + k < n; k++) c.toArray(a, (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const ROCK = [col('#66688a'), col('#50587a'), col('#75708c'), col('#5a6082')];
const MESA_ROCK = [col('#8a7a78'), col('#7a6c84'), col('#94847a')];
const PEAK_ROCK = [col('#6a7088'), col('#555b74'), col('#7d7f92'), col('#636072')];

// Pilar de radio 1 y alto 1 (de y = -1 a y = 0), facetado e irregular. La instancia lo estira a su tamaño.
function pillarTpl(rnd) {
  const w = 0.72 + rnd() * 0.25;
  const prof = [];
  for (let j = 0; j <= 15; j++) prof.push(new THREE.Vector2(1 + (w - 1) * (j / 15), -1 + (j / 15) * 0.93));
  // La cabeza, redondeada por la lluvia.
  for (const [r, y] of [[0.9, -0.03], [0.66, -0.012], [0.34, -0.003], [0.001, 0]]) prof.push(new THREE.Vector2(w * r, y));
  const g = new THREE.LatheGeometry(prof, 18);
  const p = g.attributes.position;
  const seed = rnd() * 100;
  const ledges = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const top = y > -0.03;
    // Columnas de roca (pliegues verticales), cornisas que salen un poco (escalones por altura) y ruido fino.
    const ledge = 0.05 * Math.max(0, Math.sin((y * ledges + seed * 0.1) * Math.PI * 2 + Math.sin(a * 2 + seed)));
    const k = 1 + 0.14 * Math.sin(a * 3 + seed + y * 5) + 0.08 * Math.sin(a * 5 - y * 9 + seed * 2)
      + 0.06 * Math.abs(Math.sin(a * 9 + seed * 3 + y * 2)) + 0.03 * Math.sin(a * 17 + y * 31) + ledge;
    p.setXYZ(i, x * (top ? 1 : k), y + (top ? Math.sin(a * 4 + seed) * 0.012 : 0), z * (top ? 1 : k));
  }
  // El índice se saca después de deformar: los vértices compartidos se mueven juntos y no quedan rajaduras.
  g.copy(g.toNonIndexed());
  tint(g, ROCK, rnd);
  g.computeVertexNormals();
  return g;
}
// Aguja: un racimo de columnas de distinta altura pegadas entre sí, con la punta quebrada en diagonal. LEDGES: dónde queda
// el escalón más ancho de cada molde (x, z, alto), para plantarle un arbolito.
const LEDGES = [];
function needleTpl(rnd) {
  const parts = [];
  const a0 = rnd() * 6.28;
  const cols = [[0, 0, 0.6, 1], [0.5, a0, 0.46, 0.95 - rnd() * 0.05], [0.54, a0 + 2 + rnd() * 0.5, 0.4, 0.86 - rnd() * 0.06], [0.56, a0 + 4 + rnd() * 0.6, 0.36, 0.76 - rnd() * 0.06]];
  for (const [d, a, r, h] of cols) {
    const g = new THREE.CylinderGeometry(r * (0.62 + rnd() * 0.16), r * 1.12, h, 11, 9, false).translate(0, -1 + h / 2, 0);
    const p = g.attributes.position;
    const seed = rnd() * 100;
    const slant = rnd() * 6.28;
    const top = -1 + h;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      let y = p.getY(i);
      const z = p.getZ(i);
      const an = Math.atan2(z, x);
      const up = (y + 1) / h;
      const k = 1 + 0.13 * Math.sin(an * 3 + seed + y * 14) + 0.09 * Math.sin(an * 5 - y * 23 + seed) + 0.07 * Math.sin(y * 37 + seed);
      // La punta, cortada en diagonal: un canto alto y otro más bajo (el centro queda en su lugar para el árbol).
      if (up > 0.999) y += Math.min(0, (x * Math.cos(slant) + z * Math.sin(slant)) * 0.16) - 0.012 * Math.abs(Math.sin(an * 4 + seed));
      p.setXYZ(i, x * k + Math.cos(a) * d + 0.05 * Math.sin(up * 5 + seed) * up, Math.min(y, top), z * k + Math.sin(a) * d);
    }
    const q = g.toNonIndexed();
    paint(q, ROCK[Math.floor(rnd() * 4)]);
    q.computeVertexNormals();
    parts.push(q);
  }
  LEDGES.push([Math.cos(cols[1][1]) * cols[1][0], Math.sin(cols[1][1]) * cols[1][0], 1 - cols[1][3]]);
  return mergeGeometries(parts);
}
// Isla flotante: de radio 1, arriba en y = 0; abajo la piedra se afina en puntas, como una raíz.
function isleTpl(rnd) {
  const g = new THREE.CylinderGeometry(1, 0.02, 1.5, 22, 12, false).translate(0, -0.75, 0);
  const p = g.attributes.position;
  const seed = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (y > -0.001) { p.setY(i, 0.02 * Math.sin(x * 5 + seed)); continue; }
    const a = Math.atan2(z, x);
    const d = -y / 1.5;
    // Se afina rápido y después cuelga: puntas desparejas según el ángulo.
    const w = (1 - d) ** 0.35 * (0.62 + 0.38 * (1 - d) ** 2);
    const r0 = Math.max(1e-3, Math.hypot(x, z));
    const k = (w * (1 + 0.16 * Math.sin(a * 3 + seed + d * 4) + 0.1 * Math.sin(a * 7 - d * 9 + seed)) + 0.05 * Math.abs(Math.sin(a * 11 + d * 13))) / r0;
    p.setXYZ(i, x * k, y * (0.8 + 0.3 * Math.sin(a * 2 + seed) * d), z * k);
  }
  g.copy(g.toNonIndexed());
  tint(g, ROCK, rnd, 5);
  g.computeVertexNormals();
  return g;
}
// Meseta: más ancha que alta, con el borde de arriba redondeado y la base que se abre (arriba en y = 0).
function mesaTpl(rnd) {
  const pts = [new THREE.Vector2(0, -1)];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(1.12 - 0.12 * t + 0.03 * Math.sin(t * 9 + rnd() * 6), -1 + t * 0.985));
  }
  pts.push(new THREE.Vector2(0.97, 0), new THREE.Vector2(0, 0));
  const g = new THREE.LatheGeometry(pts, 20).toNonIndexed();
  const p = g.attributes.position;
  const seed = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (y > -0.002) continue;
    const a = Math.atan2(z, x);
    const k = 1 + 0.07 * Math.sin(a * 4 + seed + y * 6) + 0.05 * Math.sin(a * 9 - y * 11);
    p.setXYZ(i, x * k, y, z * k);
  }
  tint(g, MESA_ROCK, rnd);
  g.computeVertexNormals();
  return g;
}
// Montaña: cono con crestas, de la base (bajo las nubes) a la cumbre en y = 1.
function peakTpl(rnd) {
  const R = 44;
  const H = 20;
  const pos = [];
  const idx = [];
  const seed = rnd() * 100;
  const ridge = 2 + Math.floor(rnd() * 2);
  // Filos que bajan desde la cumbre y se abren (el seno en valor absoluto da un canto vivo), con otros más finos entre medio.
  const at = (a, d) => {
    const bend = d * 1.6 * Math.sin(seed) + 0.35 * Math.sin(d * 7 + seed);
    const big = Math.abs(Math.sin(a * ridge * 0.5 + seed + bend));
    const fine = Math.abs(Math.sin(a * (ridge * 1.5 + 1) + seed * 2 - bend * 2));
    const cut = Math.min(1, d * 4) * (1 - d * 0.3);
    const y = (1 - d) ** 1.22 * (1 - cut * (0.52 * (1 - big) ** 0.7 + 0.2 * (1 - fine)));
    return y + 0.02 * Math.sin(a * 13 + d * 19 + seed) * cut * (1 - d);
  };
  for (let j = 0; j <= H; j++) {
    const d = (j / H) ** 1.12;
    for (let i = 0; i < R; i++) {
      const a = (i / R) * Math.PI * 2 + (j % 2) * (Math.PI / R);
      const rr = d * (1 + 0.1 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 7 + seed * 3));
      pos.push(Math.cos(a) * rr, j === H ? -0.3 : at(a, d), Math.sin(a) * rr);
      if (j < H) {
        const n = (i + 1) % R;
        const p = j * R;
        if (j % 2) idx.push(p + i, p + R + n, p + R + i, p + i, p + n, p + R + n);
        else idx.push(p + i, p + n, p + R + i, p + n, p + R + n, p + R + i);
      }
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  paint(g, PEAK_ROCK[Math.floor(rnd() * 4)]); // de un solo color: las vetas las pone el shader
  return g;
}
// Árboles en flor para un pilar de radio 1 (arriba en y = 0): tronquitos y copas facetadas en masas de color.
function bloomTpl(rnd) {
  const parts = [];
  const PALS = [['#f07eb0', '#f7b2d2'], ['#b486e8', '#d6b6fa'], ['#f9d8e8', '#fff0f7'], ['#e86fa0', '#f5a8c8']];
  const n = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 0.62;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const s = 0.3 + rnd() * 0.22;
    parts.push(paint(new THREE.CylinderGeometry(s * 0.08, s * 0.13, s * 0.95, 5).translate(x, s * 0.45, z).toNonIndexed(), col('#52362c')));
    const pal = PALS[Math.floor(rnd() * PALS.length)];
    for (let j = 0; j < 3; j++) {
      const cs = s * (0.62 + rnd() * 0.38);
      const cg = new THREE.IcosahedronGeometry(cs, 1); // ya viene sin índice
      // Redonda y despareja: la normal sale del centro (si no, se le ven las caras) y cada punto se corre un poco.
      const cp = cg.attributes.position;
      const cn = cg.attributes.normal;
      const kf = rnd() * 9;
      for (let q = 0; q < cp.count; q++) {
        const ux = cp.getX(q) / cs;
        const uy = cp.getY(q) / cs;
        const uz = cp.getZ(q) / cs;
        const w = cs * (1 + 0.11 * Math.sin(ux * 5 + kf) * Math.sin(uy * 6 - kf) + 0.08 * Math.sin(uz * 7 + kf * 2));
        cp.setXYZ(q, ux * w, uy * w, uz * w);
        cn.setXYZ(q, ux, uy, uz);
      }
      cg.scale(1.08, 0.82, 1.08);
      cg.translate(x + (rnd() - 0.5) * s * 0.7, s * (0.98 + rnd() * 0.38), z + (rnd() - 0.5) * s * 0.7);
      parts.push(paint(cg, col(pal[j % 2])));
    }
  }
  return mergeGeometries(parts);
}
// Un pino de 1 m (la instancia lo agranda): tronco y cinco faldas de ramas que caen, con el borde en puntas. Las normales van
// a mano (redondas, no por cara) y miran más hacia arriba en las puntas: ahí es donde se junta la nieve.
function pineTpl() {
  let q0 = 4177;
  const rnd = () => { q0 = (q0 * 16807) % 2147483647; return q0 / 2147483647; }; // propio: no corre la semilla del valle
  const pos = [];
  const nor = [];
  const colr = [];
  const deep = col('#1d3f2e');
  const tip = col('#4f8455');
  const SIDES = 9;
  const vert = (p, up, c) => {
    const l = Math.hypot(p[0], p[2]) || 1;
    const q = Math.hypot(1, up);
    pos.push(p[0], p[1], p[2]);
    nor.push(p[0] / l / q, up / q, p[2] / l / q);
    colr.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < 5; k++) {
    const y0 = 0.13 + k * 0.165;
    const y1 = Math.min(1, y0 + 0.36 - k * 0.028);
    const R = 0.3 * (1 - k * 0.185);
    const turn = k * 1.7;
    const ring = Array.from({ length: SIDES * 2 }, (_, i) => {
      const a = (i / (SIDES * 2)) * Math.PI * 2 + turn;
      const out = i % 2 === 0;
      const q = R * (out ? 1 + rnd() * 0.2 : 0.7);
      return [Math.cos(a) * q, y0 + (out ? -0.03 - rnd() * 0.02 : 0.035), Math.sin(a) * q, out];
    });
    const mid = ring.map((p) => [p[0] * 0.5, y0 + (y1 - y0) * 0.42, p[2] * 0.5]);
    for (let i = 0; i < ring.length; i++) {
      const n = (i + 1) % ring.length;
      const A = ring[i];
      const B = ring[n];
      const top = [Math.cos(turn + i) * 1e-3, y1, Math.sin(turn + i) * 1e-3];
      vert(top, 0.35, deep); vert(mid[n], 0.42, deep); vert(mid[i], 0.42, deep);
      vert(mid[i], 0.42, deep); vert(mid[n], 0.42, deep); vert(B, B[3] ? 1.3 : 0.2, B[3] ? tip : deep);
      vert(mid[i], 0.42, deep); vert(B, B[3] ? 1.3 : 0.2, B[3] ? tip : deep); vert(A, A[3] ? 1.3 : 0.2, A[3] ? tip : deep);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  const trunk = paint(new THREE.CylinderGeometry(0.03, 0.046, 0.3, 5).translate(0, 0.12, 0).toNonIndexed(), col('#4a3224'));
  for (const k of Object.keys(trunk.attributes)) if (!g.attributes[k]) trunk.deleteAttribute(k);
  return mergeGeometries([g, trunk]);
}
// Puente colgante de tablones de (0,0,0) a (L,0,0), con su comba y dos sogas.
function bridgeTpl(L) {
  const parts = [];
  const n = Math.round(L / 1.9);
  const sag = Math.min(6, L * 0.12);
  const at = (k) => new THREE.Vector3(L * k, -Math.sin(Math.PI * k) * sag, 0);
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    parts.push(paint(new THREE.BoxGeometry((L / n) * 0.72, 0.12, 2.0).translate(p.x, p.y, p.z).toNonIndexed(), col(i % 3 ? '#9a6a46' : '#86593a')));
  }
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push(at(i / 20).add(new THREE.Vector3(0, 1.0, s * 1.05)));
    parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.06, 4, false).toNonIndexed(), col('#d9c49a')));
    for (let i = 1; i < n; i += 3) {
      const p = at(i / n);
      parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 4).translate(p.x, p.y + 0.5, p.z + s * 1.05).toNonIndexed(), col('#d9c49a')));
    }
  }
  return mergeGeometries(parts);
}

// Un InstancedMesh con su atributo aInfo (y lugar para `cap` instancias).
function pool(geo, mat, cap) {
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0;
  m.frustumCulled = false;
  m.userData.cap = cap;
  return m;
}
function put(m, mat4, info) {
  if (m.count >= m.userData.cap) return;
  const i = m.count++;
  m.setMatrixAt(i, mat4);
  m.geometry.attributes.aInfo.array.set(info, i * 4);
}
function done(m) {
  m.instanceMatrix.needsUpdate = true;
  m.geometry.attributes.aInfo.needsUpdate = true;
}

export function createValley(scene, { tier } = {}) {
  const low = !tier || tier.grass < 10000;
  PINES = low ? 6 : 12;
  const group = new THREE.Group();
  group.name = 'valle-del-cielo';
  group.visible = false;
  scene.add(group);
  const U = {
    uHaze: { value: new THREE.Color('#cfe4fb') },
    uHorizon: { value: new THREE.Color('#eef8ff') },
    uRise: { value: 0 },
    uSnow: { value: 0 },
    uSun: { value: SUN },
    uTime,
    uFeet,
  };
  const rockMat = terrainMaterial(U);
  const plainMat = plainMaterial(U);
  const lakeMat = lakeMaterial(U);
  const fallMat = fallMaterial(U);
  const rnd = rand(4243);

  const pillars = Array.from({ length: 4 }, () => pool(pillarTpl(rnd), rockMat, 28));
  const mesas = Array.from({ length: 2 }, () => pool(mesaTpl(rnd), rockMat, 14));
  const peaks = Array.from({ length: 2 }, () => pool(peakTpl(rnd), rockMat, 12));
  const needles = Array.from({ length: 4 }, () => pool(needleTpl(rnd), rockMat, 48));
  const isles = Array.from({ length: 2 }, () => pool(isleTpl(rnd), rockMat, 8));
  const blooms = Array.from({ length: 4 }, () => pool(bloomTpl(rnd), plainMat, 56));
  const pines = pool(pineTpl(), plainMat, low ? 130 : 280);
  const lakes = pool(new THREE.CircleGeometry(1, 40), lakeMat, 14);
  const falls = pool(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), fallMat, 64);
  falls.renderOrder = 2;
  const BRIDGE_L = [34, 52];
  const bridges = BRIDGE_L.map((L) => pool(bridgeTpl(L), plainMat, 10));
  const all = [...pillars, ...needles, ...isles, ...mesas, ...peaks, ...blooms, pines, lakes, falls, ...bridges];
  group.add(...all);
  // Las cabañitas (con el paquete de Navidad): las mismas casas del pueblito, con sus ventanas encendidas.
  let cabins = null;

  // Bancos de bruma entre las capas (se repiten alrededor de la cámara).
  const mistTex = glowTexture();
  const mists = [];
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 70 + rnd() * 160;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: new THREE.Color('#ffffff'), transparent: true, depthWrite: false, opacity: 0.4, fog: false }));
    sp.scale.set(70 + rnd() * 60, 16 + rnd() * 10, 1);
    sp.position.set(HALL_CENTER.x + Math.cos(ang) * dist, 2 + rnd() * 8, HALL_CENTER.z + Math.sin(ang) * dist);
    sp.userData.base = sp.position.clone();
    sp.renderOrder = 1;
    mists.push(sp);
    group.add(sp);
  }

  // ---------- armar lo que hay alrededor ----------
  const cam = new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z);
  const built = new THREE.Vector3(1e9, 0, 1e9);
  const born = new Map(); // celda → cuándo apareció (para que suba desde las nubes)
  let first = true;
  let lastCabins = -10;
  let lastItems = [];
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const S = new THREE.Vector3();
  const P = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const info = new Float32Array(4);
  // Las cabañas no suben desde las nubes (son del paquete, con otro material): aparecen cuando su meseta ya subió.
  function placeCabins() {
    if (!cabins) return;
    for (const c of cabins) c.count = 0;
    for (const it of lastItems) {
      if (!it.cabin || uTime.value - (born.get(it.key) ?? -100) < 4.2) continue;
      const hs = cabinOf(it);
      const c = cabins.find((k) => k.userData.type === hs.type) || cabins[0];
      if (c.count >= 10) continue;
      Q.setFromAxisAngle(Y, hs.rot);
      M.compose(P.set(hs.x, it.topY - 0.05, hs.z), Q, S.set(1, 1, 1));
      c.setMatrixAt(c.count, M);
      c.userData.glow.setMatrixAt(c.count, M);
      c.count++;
    }
    for (const c of cabins) {
      c.userData.glow.count = c.count;
      c.instanceMatrix.needsUpdate = true;
      c.userData.glow.instanceMatrix.needsUpdate = true;
    }
  }
  function rebuild() {
    built.copy(cam);
    const now = uTime.value;
    const items = valleyItemsNear(cam.x, cam.z, VIEW_R);
    lastItems = items;
    const keep = new Set();
    for (const m of all) m.count = 0;
    for (const it of items) {
      keep.add(it.key);
      if (!born.has(it.key)) born.set(it.key, first ? -100 : now);
      info[0] = it.topY;
      info[1] = born.get(it.key);
      info[2] = it.kind === 'pillar' || it.kind === 'isle' ? 0 : it.kind === 'mesa' ? 1 : 2;
      info[3] = it.seed;
      Q.setFromAxisAngle(Y, it.rot);
      if (it.kind === 'peak') {
        M.compose(P.set(it.x, 0, it.z), Q, S.set(it.r, it.topY, it.r));
        put(peaks[it.tpl % 2], M, info);
        continue;
      }
      if (it.kind === 'isle') {
        // Una isla que flota: la piedra cuelga abajo, el bosquecito arriba y un hilo de agua que se deshace en el aire.
        M.compose(P.set(it.x, it.topY, it.z), Q, S.set(it.r, it.r * 1.25, it.r));
        put(isles[it.tpl % 2], M, info);
        M.compose(P.set(it.x, it.topY + 0.1, it.z), Q, S.set(it.r * 1.15, it.r * 1.1, it.r * 1.15));
        put(blooms[it.tpl], M, info);
        Q.setFromAxisAngle(Y, -it.fallA + Math.PI / 2);
        M.compose(P.set(it.x + Math.cos(it.fallA) * it.r * 0.98, it.topY - 0.2, it.z + Math.sin(it.fallA) * it.r * 0.98), Q, S.set(1.6 + it.seed, it.r * 2.6, 1));
        put(falls, M, info);
        continue;
      }
      M.compose(P.set(it.x, it.topY, it.z), Q, S.set(it.r, it.topY + 45, it.r));
      if (it.needle) {
        put(needles[it.tpl], M, info);
        // Un par de árboles arriba y otro en el escalón (los moldes de copas tienen de cinco a ocho: van chicos y apretados).
        if (it.tree < (low ? 0.45 : 0.8)) {
          M.compose(P.set(it.x, it.topY - 0.3, it.z), Q, S.set(it.r * 0.62, it.r * 0.8, it.r * 0.62));
          put(blooms[(it.tpl + Math.floor(it.seed * 3)) % 4], M, info);
        }
        if (it.tree > 0.35) {
          const [lx, lz, drop] = LEDGES[it.tpl];
          P.set(lx * it.r, 0, lz * it.r).applyQuaternion(Q);
          M.compose(P.set(it.x + P.x, it.topY - drop * (it.topY + 45) - 0.3, it.z + P.z), Q, S.set(it.r * 0.6, it.r * 0.75, it.r * 0.6));
          if (P.y > 1) put(blooms[(it.tpl + 2) % 4], M, info);
        }
      } else put(it.kind === 'mesa' ? mesas[it.tpl % 2] : pillars[it.tpl], M, info);
      if (it.needle) { /* ya está */ } else if (it.kind === 'pillar') {
        M.compose(P.set(it.x, it.topY, it.z), Q, S.set(it.r, it.r, it.r));
        put(blooms[(it.tpl + Math.floor(it.seed * 3)) % 4], M, info);
        if (it.grove) {
          const g = it.r * 1.5 + 5;
          Q.setFromAxisAngle(Y, it.rot + 2.1);
          M.compose(P.set(it.x, -1.2, it.z), Q, S.set(g, 15 + it.seed * 8, g));
          put(blooms[(it.tpl + 1 + Math.floor(it.seed * 5)) % 4], M, info);
        }
      } else {
        // El lago (corrido hacia la cascada) y pinos alrededor, menos en la salida del agua y junto a la cabaña.
        const lake = lakeOf(it);
        Q.setFromAxisAngle(X, -Math.PI / 2);
        M.compose(P.set(lake.x, it.topY + 0.04, lake.z), Q, S.set(it.r * 0.5, it.r * 0.5, 1));
        put(lakes, M, info);
        for (const q of pinesOf(it)) {
          Q.setFromAxisAngle(Y, q.a);
          M.compose(P.set(q.x, it.topY - 0.1, q.z), Q, S.set(q.s, q.s, q.s));
          put(pines, M, info);
        }
      }
      if (it.fall) {
        const w = it.kind === 'mesa' ? 4 + it.seed * 4 : 2 + it.r * 0.22;
        const len = it.topY + 30;
        const rr = it.kind === 'mesa' ? it.r * 0.99 : it.r * 1.02;
        Q.setFromAxisAngle(Y, -it.fallA + Math.PI / 2);
        M.compose(P.set(it.x + Math.cos(it.fallA) * rr, it.topY - 0.3, it.z + Math.sin(it.fallA) * rr), Q, S.set(w, len, 1));
        put(falls, M, info);
      }
    }
    // Puentes colgantes entre pilares vecinos (hacia +x y hacia +z, para no repetirlos).
    for (const a of items) {
      if (a.kind !== 'pillar' || a.needle) continue;
      for (const [di, dj, k] of [[1, 0, 20], [0, 1, 21]]) {
        if (hash(a.ix, a.iz, k) > 0.42) continue;
        const b = cellItem(a.ix + di, a.iz + dj);
        if (!b || b.kind !== 'pillar' || !keep.has(b.key)) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dd = Math.hypot(dx, dz);
        const gap = dd - (a.r + b.r) * 0.75;
        if (gap < 14 || gap > 62) continue;
        const ux = dx / dd;
        const uz = dz / dd;
        // Si una aguja quedó en el camino, no hay puente.
        if (items.some((c) => { if (!c.needle) return false; const u = (c.x - a.x) * ux + (c.z - a.z) * uz; return u > 0 && u < dd && Math.abs((c.x - a.x) * uz - (c.z - a.z) * ux) < c.r + 2; })) continue;
        const pa = new THREE.Vector3(a.x + ux * a.r * 0.75, a.topY + 0.2, a.z + uz * a.r * 0.75);
        const pb = new THREE.Vector3(b.x - ux * b.r * 0.75, b.topY + 0.2, b.z - uz * b.r * 0.75);
        const ti = gap > 43 ? 1 : 0;
        // Base torcida: x a lo largo del puente (con la pendiente), y hacia arriba, z de costado.
        const ex = new THREE.Vector3().subVectors(pb, pa).multiplyScalar(1 / BRIDGE_L[ti]);
        M.makeBasis(ex, Y, new THREE.Vector3(-uz, 0, ux));
        M.setPosition(pa);
        info[0] = Math.max(a.topY, b.topY);
        info[1] = Math.max(born.get(a.key), born.get(b.key));
        info[2] = 0;
        info[3] = a.seed;
        put(bridges[ti], M, info);
      }
    }
    for (const m of all) done(m);
    for (const k of born.keys()) if (!keep.has(k)) born.delete(k);
    placeCabins();
    lastCabins = now;
    first = false;
  }
  // La cámara de este cuadro (lo que existe se arma alrededor de ella).
  const follow = (r, s, camera) => { cam.copy(camera.position); };
  for (const m of all) m.onBeforeRender = follow;

  const tmp = new THREE.Color();
  return {
    group,
    // Navidad: nieve en los pilares, copas escarchadas, lagos helados y cascadas con hielo (0..1).
    setSnow(v) { U.uSnow.value = v; },
    // Con el paquete de Navidad: cabañitas con las ventanas encendidas en algunas mesetas.
    setCabins(list) {
      if (cabins || !list?.length) return;
      cabins = list.map(({ type, geo, glow, mat, glowMat }) => {
        const c = new THREE.InstancedMesh(geo, mat, 10);
        const g = new THREE.InstancedMesh(glow, glowMat, 10);
        c.count = 0;
        g.count = 0;
        c.frustumCulled = false;
        g.frustumCulled = false;
        c.userData.glow = g;
        c.userData.type = type;
        group.add(c, g);
        return c;
      });
      placeCabins();
    },
    // k: 0 en el jardín, 1 en el piso 99. El valle aparece desde los primeros pisos del cielo:
    // los pilares suben desde el mar de nubes y la bruma toma el color del cielo de ese piso.
    setK(k, fogColor, horizon) {
      const vis = VALLEY_READY && k > 0.02;
      group.visible = vis;
      if (!vis) return;
      const e = Math.min(1, (k - 0.02) / 0.16);
      U.uRise.value = (1 - e * e * (3 - 2 * e)) * 55;
      if (cabins) for (const c of cabins) { c.visible = U.uRise.value < 0.5; c.userData.glow.visible = c.visible; }
      if (fogColor) U.uHaze.value.copy(fogColor).lerp(tmp.set('#ffffff'), 0.06);
      if (horizon) U.uHorizon.value.copy(horizon);
      for (const m of mists) {
        m.material.color.copy(U.uHaze.value).lerp(tmp.set('#ffffff'), 0.12);
        m.material.opacity = 0.26 * e;
      }
    },
    update(t) {
      if (!group.visible) return;
      if (first || Math.hypot(cam.x - built.x, cam.z - built.z) > 14) rebuild();
      else if (cabins && t - lastCabins > 0.6) { lastCabins = t; placeCabins(); }
      for (const m of mists) {
        const b = m.userData.base;
        m.position.x = cam.x + wrapRel(b.x + Math.sin(t * 0.03 + b.z) * 6, cam.x);
        m.position.z = cam.z + wrapRel(b.z, cam.z);
        m.position.y = b.y - U.uRise.value * 0.6;
      }
    },
  };
}
