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

// Se puede apagar (false) si en algún teléfono pesa demasiado.
export const VALLEY_READY = true;

const SUN = new THREE.Vector3(-0.45, 0.8, -0.4).normalize();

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
  const kind = roll < 0.085 ? 'peak' : roll < 0.24 ? 'mesa' : roll < 0.66 ? 'pillar' : null;
  if (kind) {
    const h2 = hash(ix, iz, 2);
    const r = kind === 'peak' ? 27 + h2 * 13 : kind === 'mesa' ? 16 + h2 * 9 : 7 + h2 * 9;
    const room = Math.max(0, CELL / 2 - r - 4);
    const x = (ix + 0.5) * CELL + (hash(ix, iz, 3) - 0.5) * 2 * room;
    const z = (iz + 0.5) * CELL + (hash(ix, iz, 4) - 0.5) * 2 * room;
    const dh = Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z);
    if (dh > (kind === 'peak' ? 150 + r : CLEAR_R + r * 0.5)) {
      const h5 = hash(ix, iz, 5);
      // Cerca del salón más bajitos (no tapan el horizonte); más lejos, más altos.
      const grow = Math.min(1, (dh - CLEAR_R) / 160);
      const topY = kind === 'peak' ? 50 + h5 * 48 : kind === 'mesa' ? 6 + h5 * 8 + grow * 5 : 8 + h5 * 14 + grow * 12;
      it = {
        kind, x, z, r, topY, ix, iz, key,
        tpl: Math.floor(hash(ix, iz, 6) * 4),
        rot: hash(ix, iz, 7) * Math.PI * 2,
        fall: kind === 'mesa' ? hash(ix, iz, 8) < 0.8 : kind === 'pillar' ? hash(ix, iz, 8) < 0.4 : false,
        fallA: hash(ix, iz, 9) * Math.PI * 2,
        cabin: kind === 'mesa' && hash(ix, iz, 10) < 0.65,
        seed: hash(ix, iz, 11),
      };
    }
  }
  cellCache.set(key, it);
  return it;
}

// Todo lo que hay a menos de R metros de (x, z).
export function valleyItemsNear(x, z, R) {
  const out = [];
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
export function valleyClearance(x, z, pad = 3) {
  let m = -Infinity;
  for (const it of valleyItemsNear(x, z, pad + 5)) m = Math.max(m, surfaceAt(it, Math.hypot(x - it.x, z - it.z), pad));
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
    if (y > top) continue;
    const d = dc - wall;
    if (!best || d < best.d) best = { d, x: it.x, z: it.z, it };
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
const HAZE_GLSL = /* glsl */ `
  uniform vec3 uHaze; uniform vec3 uHorizon;
  vec3 haze(vec3 c, vec3 w){
    float d = length(w.xz - cameraPosition.xz);
    c = mix(c, uHaze, smoothstep(140.0, 360.0, d) * 0.5);
    c = mix(c, mix(uHaze, uHorizon, 0.55), smoothstep(235.0, ${(VIEW_R - 18).toFixed(1)}, d));
    float low = 1.0 - smoothstep(-0.3, 8.5, w.y);
    return mix(c, uHaze, low * 0.94);
  }`;

function terrainMaterial(U) {
  return new THREE.ShaderMaterial({
    fog: false,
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
        float seed = vInfo.w * 31.0;
        vec3 base = vC;
        // Textura de la piedra: estratos que se ondulan, grano, manchas y grietas.
        float g = n3(vW * 0.35 + seed);
        float g2 = n3(vW * 1.4 + seed * 2.0);
        float st = sin(vW.y * 1.25 + n3(vW * 0.05 + seed) * 6.0);
        base *= 0.9 + 0.1 * st;
        base *= 0.82 + 0.26 * g + 0.1 * g2;
        float cr = abs(n3(vW * vec3(0.16, 0.045, 0.16) + seed * 3.0) - 0.5);
        base *= mix(0.55, 1.0, smoothstep(0.0, 0.03, cr));
        // Líquenes dorados sueltos.
        base = mix(base, vec3(0.7, 0.6, 0.36), smoothstep(0.6, 0.85, n3(vW * 0.21 + 9.0)) * 0.18);
        // Arriba: musgo (o nieve en invierno). En las montañas, nieve sobre la línea de nieve.
        float top = vInfo.x;
        float jag = n3(vW * 0.22 + seed) * 3.5;
        float cap;
        if (vInfo.z > 1.5) {
          float line = top * mix(0.68, 0.5, uSnow) + (n3(vW * 0.06 + seed) - 0.5) * 14.0;
          // Sobre la línea de nieve, la roca asoma en las caras más empinadas y en vetas.
          float steep = smoothstep(0.18, 0.5, n.y + (g - 0.5) * 0.5 + (n3(vW * vec3(0.5, 0.08, 0.5) + seed) - 0.5) * 0.5);
          cap = smoothstep(line - 3.0, line + 3.0, vW.y) * mix(steep, 1.0, smoothstep(top * 0.86, top * 0.95, vW.y));
          cap = max(cap, smoothstep(0.6, 0.85, n.y + (g - 0.5) * 0.4) * smoothstep(line * 0.55, line, vW.y));
          // Canaletas de nieve que bajan por las laderas.
          float gully = smoothstep(0.62, 0.7, n3(vec3(atan(vW.z, vW.x + 1e-4) * 9.0, vW.y * 0.05, seed)));
          cap = max(cap, gully * smoothstep(line * 0.45, line * 0.9, vW.y) * 0.9);
        } else {
          float depth = top - vW.y;
          cap = 1.0 - smoothstep(1.2 + jag, 4.2 + jag * 1.8, depth);
          cap = max(cap, smoothstep(0.62, 0.85, n.y + (g - 0.5) * 0.3) * (1.0 - smoothstep(8.0, 22.0, depth)));
        }
        vec3 moss = vec3(0.34, 0.56, 0.26) * (0.8 + 0.4 * g);
        // La nieve no pasa de ~0,9 con el sol de frente: si no, el bloom la vuelve un manchón blanco.
        vec3 snow = vec3(0.74, 0.78, 0.84) * (0.92 + 0.08 * g2);
        vec3 capC = vInfo.z > 1.5 ? snow : mix(moss, snow, uSnow);
        cap = clamp(cap, 0.0, 1.0);
        base = mix(base, capC, cap);
        float snowK = cap * (vInfo.z > 1.5 ? 1.0 : uSnow);
        float sun = max(dot(n, uSun), 0.0);
        float lit = 0.36 + 0.9 * sun + 0.18 * max(n.y, 0.0);
        lit = mix(lit, 0.34 + 0.66 * sun + 0.1 * max(n.y, 0.0), snowK);
        vec3 c = base * lit;
        // Al sol la nieve se entibia apenas; a la sombra, azul.
        c *= mix(vec3(1.0), vec3(1.04, 1.0, 0.95), sun * snowK);
        // Del lado de la sombra, la nieve toma el azul del cielo.
        c += vec3(0.03, 0.06, 0.12) * (1.0 - sun) * snowK;
        // Destellos de la nieve al sol.
        c += vec3(0.9) * step(0.9955, hh3(floor(vW * 7.0))) * snowK * (0.4 + sun);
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
        if (uSnow > 0.0) {
          float up = n.y + (hh3(floor(vW * 1.7)) - 0.5) * 0.35;
          float k = smoothstep(0.3, 0.6, up);
          float sat = max(max(vC.r, vC.g), vC.b) - min(min(vC.r, vC.g), vC.b);
          float bloom = step(0.18, sat) * step(vC.g, vC.r) * step(0.12, vC.b);
          k = max(k, bloom * (0.45 + 0.4 * smoothstep(-0.2, 0.7, n.y)));
          vec3 snow = vec3(0.72, 0.76, 0.83) * (0.92 + 0.08 * hh3(floor(vW * 6.0)));
          base = mix(base, snow, clamp(k, 0.0, 1.0) * uSnow);
          base += vec3(0.5) * step(0.995, hh3(floor(vW * 9.0))) * k * uSnow;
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
      uniform float uSnow; uniform float uTime;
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
        ice += vec3(0.9) * step(0.996, hh3(floor(vW * 6.0))) * 0.8;
        vec3 c = mix(water, ice, uSnow);
        vec3 shore = mix(vec3(0.34, 0.56, 0.26), vec3(0.78, 0.82, 0.88), uSnow);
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
const ROCK = [col('#7b6d90'), col('#665c80'), col('#857590'), col('#6e6488')];
const MESA_ROCK = [col('#8a7a78'), col('#7a6c84'), col('#94847a')];
const PEAK_ROCK = [col('#6a7088'), col('#555b74'), col('#7d7f92'), col('#636072')];

// Pilar de radio 1 y alto 1 (de y = -1 a y = 0), facetado e irregular. La instancia lo estira a su tamaño.
function pillarTpl(rnd) {
  const g = new THREE.CylinderGeometry(0.72 + rnd() * 0.25, 1, 1, 18, 16, false).translate(0, -0.5, 0);
  const p = g.attributes.position;
  const seed = rnd() * 100;
  const ledges = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const top = y > -0.001;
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
  const R = 22;
  const H = 14;
  const pos = [];
  const seed = rnd() * 100;
  const ridge = 3 + Math.floor(rnd() * 3);
  const at = (i, j) => {
    const t = j / H;
    const a = (i / R) * Math.PI * 2;
    const rad = (1 - t) ** 0.85 * (1 + (0.16 * Math.sin(a * ridge + seed) + 0.08 * Math.sin(a * 7 + seed * 2 + t * 4)) * (1 - t * 0.5));
    const y = -0.3 + t * 1.3 + (j === H ? 0 : 0.03 * Math.sin(a * 5 + seed + t * 9));
    return [Math.cos(a) * rad, Math.min(1, y), Math.sin(a) * rad];
  };
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < R; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i + 1, j + 1);
      const d = at(i, j + 1);
      pos.push(...a, ...d, ...b, ...b, ...d, ...c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tint(g, PEAK_ROCK, rnd);
  g.computeVertexNormals();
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
      cg.scale(1.08, 0.82, 1.08);
      cg.translate(x + (rnd() - 0.5) * s * 0.7, s * (0.98 + rnd() * 0.38), z + (rnd() - 0.5) * s * 0.7);
      parts.push(paint(cg, col(pal[j % 2])));
    }
  }
  return mergeGeometries(parts);
}
// Un pino de 1 m (la instancia lo agranda): tronco y tres conos.
function pineTpl() {
  const parts = [paint(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 5).translate(0, 0.15, 0).toNonIndexed(), col('#4a3224'))];
  const greens = ['#2f5a3c', '#356545', '#2a5036'];
  for (let k = 0; k < 3; k++) {
    const r = 0.32 - k * 0.08;
    parts.push(paint(new THREE.ConeGeometry(r, 0.42 - k * 0.06, 9).translate(0, 0.36 + k * 0.22, 0).toNonIndexed(), col(greens[k])));
  }
  return mergeGeometries(parts);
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
  };
  const rockMat = terrainMaterial(U);
  const plainMat = plainMaterial(U);
  const lakeMat = lakeMaterial(U);
  const fallMat = fallMaterial(U);
  const rnd = rand(4243);

  const pillars = Array.from({ length: 4 }, () => pool(pillarTpl(rnd), rockMat, 26));
  const mesas = Array.from({ length: 2 }, () => pool(mesaTpl(rnd), rockMat, 14));
  const peaks = Array.from({ length: 2 }, () => pool(peakTpl(rnd), rockMat, 12));
  const blooms = Array.from({ length: 4 }, () => pool(bloomTpl(rnd), plainMat, 26));
  const pines = pool(pineTpl(), plainMat, low ? 130 : 280);
  const lakes = pool(new THREE.CircleGeometry(1, 40), lakeMat, 14);
  const falls = pool(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), fallMat, 40);
  falls.renderOrder = 2;
  const BRIDGE_L = [34, 52];
  const bridges = BRIDGE_L.map((L) => pool(bridgeTpl(L), plainMat, 10));
  const all = [...pillars, ...mesas, ...peaks, ...blooms, pines, lakes, falls, ...bridges];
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
  const cabinSpot = (it) => {
    const a = it.fallA + Math.PI + 0.7;
    return [it.x + Math.cos(a) * it.r * 0.6, it.z + Math.sin(a) * it.r * 0.6];
  };
  // Las cabañas no suben desde las nubes (son del paquete, con otro material): aparecen cuando su meseta ya subió.
  function placeCabins() {
    if (!cabins) return;
    for (const c of cabins) c.count = 0;
    for (const it of lastItems) {
      if (!it.cabin || uTime.value - (born.get(it.key) ?? -100) < 4.2) continue;
      const c = cabins[Math.floor(it.seed * 7) % cabins.length];
      if (c.count >= 10) continue;
      const [x, z] = cabinSpot(it);
      Q.setFromAxisAngle(Y, Math.atan2(it.x - x, it.z - z));
      M.compose(P.set(x, it.topY - 0.05, z), Q, S.set(1, 1, 1));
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
      info[2] = it.kind === 'pillar' ? 0 : it.kind === 'mesa' ? 1 : 2;
      info[3] = it.seed;
      Q.setFromAxisAngle(Y, it.rot);
      if (it.kind === 'peak') {
        M.compose(P.set(it.x, 0, it.z), Q, S.set(it.r, it.topY, it.r));
        put(peaks[it.tpl % 2], M, info);
        continue;
      }
      M.compose(P.set(it.x, it.topY, it.z), Q, S.set(it.r, it.topY + 45, it.r));
      put(it.kind === 'mesa' ? mesas[it.tpl % 2] : pillars[it.tpl], M, info);
      if (it.kind === 'pillar') {
        M.compose(P.set(it.x, it.topY, it.z), Q, S.set(it.r, it.r, it.r));
        put(blooms[(it.tpl + Math.floor(it.seed * 3)) % 4], M, info);
      } else {
        // El lago (corrido hacia la cascada) y pinos alrededor, menos en la salida del agua y junto a la cabaña.
        const lx = it.x + Math.cos(it.fallA) * it.r * 0.2;
        const lz = it.z + Math.sin(it.fallA) * it.r * 0.2;
        Q.setFromAxisAngle(X, -Math.PI / 2);
        M.compose(P.set(lx, it.topY + 0.04, lz), Q, S.set(it.r * 0.5, it.r * 0.5, 1));
        put(lakes, M, info);
        const [cx, cz] = cabinSpot(it);
        const np = low ? 6 : 12;
        for (let k = 0; k < np; k++) {
          const a = hash(it.ix, it.iz, 40 + k) * Math.PI * 2;
          const d = it.r * (0.72 + hash(it.ix, it.iz, 60 + k) * 0.22);
          const px = it.x + Math.cos(a) * d;
          const pz = it.z + Math.sin(a) * d;
          if (it.cabin && Math.hypot(px - cx, pz - cz) < 5.5) continue;
          if (it.fall && Math.abs(Math.atan2(Math.sin(a - it.fallA), Math.cos(a - it.fallA))) < 0.35) continue;
          const s = 4 + hash(it.ix, it.iz, 80 + k) * 5;
          Q.setFromAxisAngle(Y, a);
          M.compose(P.set(px, it.topY - 0.1, pz), Q, S.set(s, s, s));
          put(pines, M, info);
        }
      }
      if (it.fall) {
        const w = it.kind === 'mesa' ? 4 + it.seed * 4 : 2.5 + it.r * 0.25;
        const len = it.topY + 30;
        const rr = it.kind === 'mesa' ? it.r * 0.99 : it.r * 1.02;
        Q.setFromAxisAngle(Y, -it.fallA + Math.PI / 2);
        M.compose(P.set(it.x + Math.cos(it.fallA) * rr, it.topY - 0.3, it.z + Math.sin(it.fallA) * rr), Q, S.set(w, len, 1));
        put(falls, M, info);
      }
    }
    // Puentes colgantes entre pilares vecinos (hacia +x y hacia +z, para no repetirlos).
    for (const a of items) {
      if (a.kind !== 'pillar') continue;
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
      cabins = list.map(({ geo, glow, mat, glowMat }) => {
        const c = new THREE.InstancedMesh(geo, mat, 10);
        const g = new THREE.InstancedMesh(glow, glowMat, 10);
        c.count = 0;
        g.count = 0;
        c.frustumCulled = false;
        g.frustumCulled = false;
        c.userData.glow = g;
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
      if (fogColor) U.uHaze.value.copy(fogColor).lerp(tmp.set('#ffffff'), 0.18);
      if (horizon) U.uHorizon.value.copy(horizon);
      for (const m of mists) {
        m.material.color.copy(U.uHaze.value).lerp(tmp.set('#ffffff'), 0.35);
        m.material.opacity = 0.28 * e;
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
