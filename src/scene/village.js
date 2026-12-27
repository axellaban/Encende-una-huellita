// El pueblito de Navidad: casitas horneadas en Blender (blender/bake_navidad.py: `house_a` de entramado, `house_b` de
// troncos con galería, `house_c` alta de tablas azules y `house_d` la panadería) alrededor del jardín y en las afueras,
// hasta el infinito. Cada casa es un cuerpo (colores por vértice con la oclusión) y su luz (vidrios, faroles y
// lamparitas, que brillan con el bloom). Todo instanciado: 4 tipos x (cuerpo + luz) + pinos + cercas + humo.
//
// Dónde: dos anillos alrededor del jardín (a ~71 y ~88 m del centro, de frente al jardín; uno solo en Media/Ahorro) y,
// más lejos, caseríos de 1 a 3 casas en celdas de 32 m elegidas por un hash (como las lagunitas del mundo abierto).
// Nunca en el agua, ni encima del camino de llegada. Los árboles del mundo abierto les dejan lugar (`setOpenReserve`).
//
// Textura sin UV: el material de las casas mira el color de cada vértice y le suma detalle en el shader (revoque con
// grano y manchitas abajo, veta de la madera, piedra con juntas, pintura con pinceladas y nieve con destellos), con
// relieve (normal perturbada por derivadas). Así no hay texturas que bajar ni memoria de más en el celular.
import * as THREE from 'three';
import { GARDEN_RADIUS, inWater, openBridgeInfo, uTime, WIND_DIR, setOpenReserve } from './world.js';
import { terrainNear } from './mountains.js';
import { inClearing, lakeNear, mirrorNear, regionAt, vnoise } from './regions.js';
import { onRails } from './rails.js';
import { inMarket } from './marketplan.js';
import { inGuard } from './guardianplan.js';
import { poolsNear } from './termasplan.js';
import { DAY_U } from './daylight.js';
import { uFrost } from './flora.js';

const TYPES = ['house_a', 'house_b', 'house_c', 'house_d'];
// Choques de cada casa (medio ancho x, medio fondo z y corrimiento en z del centro: la galería de troncos sale adelante).
const BODY = {
  house_a: [2.8, 3.15, 0],
  house_b: [3.6, 3.4, 0.85],
  house_c: [2.35, 2.75, 0.2],
  house_d: [3.25, 2.65, 0.15],
};
// Alto del techo (con la chimenea), para que el trineo no las roce.
const TOP = { house_a: 6.4, house_b: 5.7, house_c: 8.4, house_d: 6.4 };
const CELL = 32;
// Dónde está la puerta de cada casa (x) sobre el frente.
const DOOR = { house_a: 0, house_b: 0, house_c: 1.25, house_d: 1.65 };
// El umbral, en el mundo: parado afuera, frente a la puerta (`out`: cuántos metros para afuera).
export function doorOf(hs, out = 0.55) {
  const [, bz, oz] = BODY[hs.type];
  const lx = DOOR[hs.type] * hs.s;
  const lz = (bz + oz) * hs.s + out;
  const cs = Math.cos(hs.rot);
  const sn = Math.sin(hs.rot);
  return { x: hs.x + lx * cs + lz * sn, z: hs.z - lx * sn + lz * cs };
}

// Los choques de una casa: círculos a lo largo del lado más largo.
export function houseCircles(hs) {
  const [bx, bz, oz] = BODY[hs.type];
  const cs = Math.cos(hs.rot);
  const sn = Math.sin(hs.rot);
  const r = Math.min(bx, bz) * hs.s;
  const L = Math.max(bx, bz) * hs.s;
  const steps = Math.max(1, Math.round((L - r) / (r * 0.8)) + 1);
  return Array.from({ length: steps }, (_, k) => {
    const u = steps === 1 ? 0 : -(L - r) + (2 * (L - r) * k) / (steps - 1);
    const lx = bx >= bz ? u : 0;
    const lz = (bx >= bz ? 0 : u) + oz * hs.s;
    return { x: hs.x + lx * cs + lz * sn, z: hs.z - lx * sn + lz * cs, r: r * 1.02 };
  });
}

function hash(a, b, s = 0) {
  let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ (s * 83492791), 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}
const r01 = (h, k = 0) => ((h >>> k) & 0xffff) / 65536;

// Que no haya agua (ni puentes del mundo abierto) en el terreno de la casa.
function dry(x, z, r) {
  if (inWater(x, z) || openBridgeInfo(x, z)) return false;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    if (inWater(px, pz) || openBridgeInfo(px, pz)) return false;
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    if (inWater(x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5)) return false;
  }
  return true;
}
// El camino de llegada (del otro lado del río) y la vista de la intro quedan despejados.
const onArrival = (x, z) => Math.abs(x) < 13 && z > 30;

function makeHouse(x, z, rot, h) {
  const type = TYPES[h % 4];
  return { x, z, rot, type, s: 0.94 + r01(h, 5) * 0.14, glow: 0.72 + r01(h, 11) * 0.5, h };
}

function ringHouses(two) {
  const out = [];
  const rings = two ? [[71, 17.5], [88, 19]] : [[72, 21]];
  rings.forEach(([R, sp], ri) => {
    const n = Math.floor((2 * Math.PI * R) / sp);
    for (let i = 0; i < n; i++) {
      const h = hash(i, ri, 7);
      const a = ((i + ri * 0.5 + (r01(h) - 0.5) * 0.35) / n) * Math.PI * 2;
      const r = R + (r01(h, 8) - 0.5) * 4;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (onArrival(x, z) || !dry(x, z, 6.5) || onRails(x, z, 5.6) || inMarket(x, z, 5.4) || inGuard(x, z, 6)) continue; // (por afuera pasa el tren y hay un claro para el mercado)
      const rot = Math.atan2(-x, -z) + (r01(h, 16) - 0.5) * 0.3; // de frente al jardín
      out.push(makeHouse(x, z, rot, h));
    }
  });
  return out;
}

const cellCache = new Map();
// Caserío de una celda de las afueras (1 a 3 casas mirando a su placita), o nada.
function cellHouses(cx, cz) {
  const key = cx * 100003 + cz;
  let list = cellCache.get(key);
  if (list) return list;
  list = [];
  const h = hash(cx, cz, 3);
  const ox = (cx + 0.3 + r01(h, 3) * 0.4) * CELL;
  const oz = (cz + 0.3 + r01(h, 7) * 0.4) * CELL;
  // Ni adentro de una montaña o una loma (mountains.js).
  // Lejos del jardín las casas se juntan en pueblos y entre uno y otro hay campo y silencio (así se nota la distancia).
  const far = Math.hypot(ox, oz);
  const town = far < 230 || (vnoise(ox / 170, oz / 170, 411) > 0.6 && regionAt(ox, oz).type !== 'bosque');
  if (town && h % 5 <= (far < 230 ? 1 : 2) && far > 104 && !onArrival(ox, oz) && !inClearing(ox, oz, 24) && !terrainNear(ox, oz, 16)) {
    const n = 1 + ((h >>> 9) % 3);
    const off = r01(h, 13) * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = off + (k / n) * Math.PI * 2;
      const d = n === 1 ? 0 : 7.6;
      const x = ox + Math.cos(a) * d;
      const z = oz + Math.sin(a) * d;
      if (!dry(x, z, 6) || onRails(x, z, 6.5) || inMarket(x, z, 6)) continue;
      const rot = n === 1 ? r01(h, 17) * Math.PI * 2 : Math.atan2(ox - x, oz - z);
      list.push(makeHouse(x, z, rot, hash(cx, cz, 11 + k)));
    }
  }
  if (cellCache.size > 14000) cellCache.clear();
  cellCache.set(key, list);
  return list;
}

// ---------- material de las casas: textura en el shader a partir del color de cada vértice ----------
const HOUSE_VERT_HEAD = 'varying vec3 vHP; varying vec3 vHN;\n';
const HOUSE_VERT = '#include <begin_vertex>\nvHP = transformed; vHN = objectNormal;';
const HOUSE_FRAG_HEAD = `varying vec3 vHP; varying vec3 vHN;
float vhh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnz(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vhh(i), vhh(i + vec3(1.0, 0.0, 0.0)), f.x), mix(vhh(i + vec3(0.0, 1.0, 0.0)), vhh(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(vhh(i + vec3(0.0, 0.0, 1.0)), vhh(i + vec3(1.0, 0.0, 1.0)), f.x), mix(vhh(i + vec3(0.0, 1.0, 1.0)), vhh(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
`;
const HOUSE_FRAG = `#include <color_fragment>
float hB = 0.0; float hSpark = 0.0;
{
  vec3 c = diffuseColor.rgb;
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-3);
  float gr = c.g / max(c.r, 1e-3);
  vec3 an = abs(vHN);
  // Ejes de la superficie: la veta corre a lo largo de x o de z (la que no apunta la normal).
  bool alongX = an.x < an.z || an.y > 0.7;
  float along = alongX ? vHP.x : vHP.z;
  float across = alongX ? vHP.z : vHP.x;
  float snowK = smoothstep(-0.012, 0.03, c.b - c.r) * (1.0 - smoothstep(0.12, 0.24, sat)) * smoothstep(0.15, 0.3, mx);
  float woodK = smoothstep(0.3, 0.4, gr) * (1.0 - smoothstep(0.74, 0.84, gr)) * smoothstep(0.42, 0.56, sat) * step(c.b, c.g) * (1.0 - snowK);
  float plasterK = smoothstep(0.16, 0.24, sat) * (1.0 - smoothstep(0.5, 0.6, sat)) * step(c.b, c.r) * smoothstep(0.32, 0.45, mx) * (1.0 - woodK);
  float stoneK = (1.0 - smoothstep(0.24, 0.36, mx)) * (1.0 - smoothstep(0.3, 0.42, sat)) * (1.0 - snowK) * (1.0 - woodK);
  float paintK = clamp(smoothstep(0.5, 0.65, sat) * (1.0 - woodK) - snowK, 0.0, 1.0);
  // Madera: veta ondulada con anillos y vetas oscuras.
  float gn = vnz(vec3(along * 0.8, vHP.y * 10.0, across * 10.0));
  float rings = sin((vHP.y + across) * 46.0 + gn * 8.0 + along * 0.6) * 0.5 + 0.5;
  float streak = vnz(vec3(along * 0.35, vHP.y * 28.0, across * 28.0));
  float wood = mix(0.74, 1.1, rings * 0.45 + streak * 0.55);
  // Revoque: grano fino y manchas suaves; abajo un poco más oscuro (salpicado de la nieve).
  float s1 = vnz(vHP * 7.0);
  float s2 = vnz(vHP * 29.0);
  float plaster = (0.9 + 0.09 * s1 + 0.07 * s2) * mix(0.84, 1.0, smoothstep(0.25, 1.3, vHP.y));
  // Piedra y ladrillo: hiladas trabadas con junta clara hundida y cada pieza de un tono.
  vec2 bq = vec2(along / 0.3 + 0.5 * floor(vHP.y / 0.15), vHP.y / 0.15);
  vec2 fb = fract(bq);
  float joint = smoothstep(0.0, 0.07, min(fb.x, 1.0 - fb.x) * 0.5) * smoothstep(0.0, 0.12, min(fb.y, 1.0 - fb.y));
  float stoneTint = 0.8 + 0.35 * vhh(vec3(floor(bq), 3.0)) + 0.1 * s2;
  float stone = mix(1.35, stoneTint, joint);
  // Pintura: pinceladas largas a lo largo de la tabla.
  float paint = 0.93 + 0.1 * vnz(vec3(along * 1.5, vHP.y * 30.0, across * 30.0));
  // Nieve: grumitos y polvo fino.
  float sn = vnz(vHP * 5.0) * 0.6 + vnz(vHP * 21.0) * 0.4;
  float k = woodK * wood + plasterK * plaster + stoneK * stone + paintK * paint + snowK * (0.95 + 0.08 * sn);
  float rest = clamp(1.0 - woodK - plasterK - stoneK - paintK - snowK, 0.0, 1.0);
  diffuseColor.rgb *= k + rest;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.93, 0.97, 1.06), snowK * (1.0 - sn) * 0.6);
  hB = woodK * (rings * 0.0035 + streak * 0.004) + plasterK * (s1 * 0.006 + s2 * 0.004) + stoneK * joint * 0.012 + paintK * 0.0015 * paint + snowK * sn * 0.02;
  // Destellos de la nieve: cambian con el ángulo de la mirada (titilan al caminar).
  vec3 vd = normalize(vViewPosition);
  float sp = vhh(floor(vHP * 55.0) + floor(dot(vd, vec3(7.0, 11.0, 13.0)) * 3.0));
  hSpark = snowK * step(0.996, sp) * 0.7 * uHouseFrost;
  // Fuera del invierno no hay nieve: los mismos techos gordos son de pasto (como las casas de montaña), con florcitas.
  if (uHouseFrost < 0.5) {
    float shade = clamp(dot(c, vec3(0.3, 0.6, 0.1)) * 1.25, 0.0, 1.0);
    float bl = vnz(vec3(vHP.x * 34.0, vHP.y * 9.0, vHP.z * 34.0));
    float pt = vnz(vHP * 2.1 + 5.0);
    vec3 turf = mix(vec3(0.055, 0.115, 0.03), vec3(0.2, 0.27, 0.07), bl * 0.65 + pt * 0.35) * (0.45 + 0.75 * shade);
    vec3 fc = floor(vHP * 7.0);
    float fh = vhh(fc + 11.0);
    float fl = step(0.93, fh) * (1.0 - smoothstep(0.1, 0.26, length(fract(vHP * 7.0) - 0.5))) * step(0.45, vHN.y);
    turf = mix(turf, fh > 0.975 ? vec3(0.95, 0.42, 0.05) : fh > 0.95 ? vec3(0.9, 0.86, 0.72) : vec3(0.95, 0.7, 0.12), fl * 0.9);
    diffuseColor.rgb = mix(diffuseColor.rgb, turf, snowK);
    hB = mix(hB, bl * 0.03 + pt * 0.02, snowK);
  }
}`;
const HOUSE_BUMP = `#include <normal_fragment_maps>
{
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(hB) * r1 + dFdy(hB) * r2);
  vec3 nn = abs(det) * normal - grad;
  normal = dot(nn, nn) > 1e-14 ? normalize(nn) : normal;
}`;
// Un poco de luz propia: la que derraman las ventanas y los faroles del pueblo (de noche las casas no quedan negras).
const HOUSE_EMIT = '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.6, 1.7, 1.9) * hSpark + diffuseColor.rgb * vec3(0.11, 0.085, 0.06);\n{ float hL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); totalEmissiveRadiance += uHouseDay * (1.0 - smoothstep(0.25, 0.55, hL)) * (diffuseColor.rgb * 0.2 + sqrt(max(diffuseColor.rgb, 0.0)) * 0.05); }';

export function houseMaterial(tier, kitMaterial) {
  const m = kitMaterial(tier, { roughness: 0.86 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = HOUSE_VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', HOUSE_VERT);
    sh.uniforms.uHouseFrost = uFrost;
    sh.uniforms.uHouseDay = DAY_U.uDay; // de día la nieve de alrededor aclara lo que está a la sombra
    sh.fragmentShader = `uniform float uHouseDay; uniform float uHouseFrost;\n${HOUSE_FRAG_HEAD}${sh.fragmentShader}`
      .replace('#include <color_fragment>', HOUSE_FRAG)
      .replace('#include <normal_fragment_maps>', HOUSE_BUMP)
      .replace('#include <emissivemap_fragment>', HOUSE_EMIT);
  };
  m.customProgramCacheKey = () => (tier.ultra ? 'village-house-u3' : 'village-house-3');
  return m;
}

// Luz de las casas: vidrios cálidos (por casa, un poco más o menos encendida) y lamparitas que titilan.
export function glowMaterial() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.95, 1.75, 1.6) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'varying vec3 vGP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = transformed;');
    sh.fragmentShader = 'uniform float uTime; varying vec3 vGP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 c = vColor.rgb;
        float mx = max(c.r, max(c.g, c.b));
        float sat = (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-3);
        // Las lamparitas de colores titilan; los vidrios (naranja cálido) y las doradas, no.
        float gr = c.g / max(c.r, 1e-3);
        float orange = step(c.b, c.g) * step(c.g, c.r) * smoothstep(0.2, 0.26, gr) * (1.0 - smoothstep(0.85, 0.9, gr));
        float bulb = smoothstep(0.72, 0.85, sat) * (1.0 - orange);
        float ph = fract(sin(dot(floor(vGP * 9.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        diffuseColor.rgb *= mix(1.0, 0.45 + 0.75 * (0.5 + 0.5 * sin(uTime * (1.6 + ph * 2.2) + ph * 40.0)), bulb);
        diffuseColor.rgb *= 1.0 + 0.06 * sin(uTime * 7.3 + vGP.x * 3.0) * (1.0 - bulb);
      }`);
  };
  m.customProgramCacheKey = () => 'village-glow-1';
  return m;
}

// Humo de las chimeneas: bocanadas que suben, se agrandan y se las lleva el viento (todo en el shader).
function smokeMaterial(pixelRatio) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime, uWind: { value: new THREE.Vector2(WIND_DIR.x, WIND_DIR.y) }, uPx: { value: pixelRatio } },
    vertexShader: `attribute vec3 aBase; attribute float aSeed; uniform float uTime; uniform vec2 uWind; uniform float uPx;
      varying float vA; varying float vT;
      void main(){
        float t = fract(uTime * (0.055 + aSeed * 0.025) + aSeed * 7.31);
        vT = t;
        vec3 p = aBase;
        float rise = t * 7.5;
        p.y += rise;
        p.xz += uWind * (t * t * 7.0) + vec2(sin(t * 6.0 + aSeed * 30.0), cos(t * 5.0 + aSeed * 17.0)) * 0.35 * t;
        vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.55, 1.0, t)) * step(-1000.0, aBase.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((1.3 + t * 5.2) * 300.0 * uPx / max(-mv.z, 1.0), 1.0, 180.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vT;
      void main(){
        vec2 d = gl_PointCoord - 0.5;
        float r = dot(d, d) * 4.0;
        float a = max(0.0, exp(-r * 3.2) - 0.04) * vA * 0.26; // bien esfumado: de lejos parecían burbujas
        if (a < 0.003) discard;
        gl_FragColor = vec4(mix(vec3(0.62, 0.62, 0.68), vec3(0.42, 0.45, 0.55), vT), a);
      }`,
  });
}

// El plano: dónde va cada casa (sin una sola malla). Sirve antes de que llegue el paquete horneado: así los árboles y los
// pinares ya les dejan el lugar.
export function planVillage(tier) {
  const high = tier.grass >= 18000;
  const ring = ringHouses(high);
  // Casas del anillo agrupadas por celda (para preguntar rápido qué hay cerca de un punto).
  const ringCells = new Map();
  for (const hs of ring) {
    const k = Math.floor(hs.x / CELL) * 100003 + Math.floor(hs.z / CELL);
    if (!ringCells.has(k)) ringCells.set(k, []);
    ringCells.get(k).push(hs);
  }
  function housesAround(x, z, cells = 1) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const out = [];
    for (let dx = -cells; dx <= cells; dx++) {
      for (let dz = -cells; dz <= cells; dz++) {
        const rc = ringCells.get((cx + dx) * 100003 + (cz + dz));
        if (rc) out.push(...rc);
        out.push(...cellHouses(cx + dx, cz + dz));
      }
    }
    return out;
  }
  // Los árboles, faroles y flores del mundo abierto no se plantan en el terreno de una casa.
  setOpenReserve((x, z) => {
    if (Math.hypot(x, z) < GARDEN_RADIUS + 6) return false;
    if (onRails(x, z, 1.1) || inMarket(x, z, 1.2) || inGuard(x, z, 1)) return true; // ni en la vía del tren ni en el mercado
    for (const hs of housesAround(x, z)) if (Math.hypot(x - hs.x, z - hs.z) < 8.5) return true;
    if (lakeNear(x, z, 4) || mirrorNear(x, z, 6) || poolsNear(x, z, 4.5)) return true; // ni en el hielo ni en el espejo
    if (terrainNear(x, z, 1)) return true; // ni en las faldas de una montaña
    return false;
  });
  return {
    ring,
    cellHouses,
    housesAround,
    // ¿Hay una casa a menos de 9 m? (los pinares les dejan lugar)
    houseNear(x, z) { if (inMarket(x, z, 2) || inGuard(x, z, 5)) return true; for (const hs of housesAround(x, z)) if (Math.hypot(x - hs.x, z - hs.z) < 9) return true; return false; },
  };
}

export function createVillage(parent, { kit, tier, colliders, kitMaterial, pixelRatio = 1, reduced = false, plan = null }) {
  if (!TYPES.every((t) => kit[t] && kit[t + '_glow'])) return null;
  const high = tier.grass >= 18000;
  const low = tier.grass < 10000;
  const VIEW = high ? 118 : low ? 82 : 100;
  const CAP = high ? 14 : low ? 7 : 10;
  const group = new THREE.Group();
  group.name = 'pueblito';
  parent.add(group);
  const { ring, housesAround, houseNear } = plan || planVillage(tier);

  const body = houseMaterial(tier, kitMaterial);
  const glow = glowMaterial();
  const meshes = TYPES.map((t) => {
    const b = new THREE.InstancedMesh(kit[t], body, CAP);
    const g = new THREE.InstancedMesh(kit[t + '_glow'], glow, CAP);
    b.frustumCulled = false;
    g.frustumCulled = false;
    b.count = 0;
    g.count = 0;
    b.userData.seen = {};
    g.userData.seen = {};
    g.setColorAt(0, new THREE.Color(1, 1, 1));
    group.add(b, g);
    return { b, g, t, chimney: new THREE.Vector3(...(kit[t].userData.extra.chimney || [0, 6, 0])) };
  });
  const PINE_CAP = high ? 70 : low ? 28 : 46;
  const pines = kit.pine_snow ? new THREE.InstancedMesh(kit.pine_snow, kitMaterial(tier, { roughness: 0.9 }), PINE_CAP) : null;
  // Los pinos de las casas los dibuja `wonders.js` con ramas de verdad (los mismos del bosque); estos, lisos, quedan sólo
  // para hacer sombra (`unseen`: ver sunshade.js).
  const firs = [];
  let firH = 0;
  let onFirs = null;
  if (pines) {
    const shade = new THREE.Group();
    shade.visible = false;
    shade.userData.unseen = true;
    shade.add(pines);
    group.add(shade);
    kit.pine_snow.computeBoundingBox();
    firH = kit.pine_snow.boundingBox.max.y;
  }
  const FENCE_CAP = high ? 56 : low ? 0 : 30;
  const fences = kit.fence && FENCE_CAP ? new THREE.InstancedMesh(kit.fence, body, FENCE_CAP) : null;
  for (const im of [pines, fences]) {
    if (!im) continue;
    im.frustumCulled = false;
    im.userData.seen = {};
    im.count = 0;
    if (im !== pines) group.add(im);
  }
  // Humo: una tira de bocanadas por chimenea.
  const PUFFS = reduced ? 0 : low ? 5 : 8;
  const SLOTS = CAP * 4;
  let smoke = null;
  if (PUFFS) {
    const n = SLOTS * PUFFS;
    const base = new Float32Array(n * 3).fill(-5000);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = (i % PUFFS) / PUFFS + Math.random() * 0.04;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    smoke = new THREE.Points(g, smokeMaterial(pixelRatio));
    smoke.frustumCulled = false;
    smoke.renderOrder = 3;
    group.add(smoke);
  }

  colliders.village = [];
  const shown = [];
  // Volando a fondo: ¿el trineo se lleva puesta una casa?
  colliders.houseHit = (x, z, y, pad = 0.4) => shown.some((hs) => Math.hypot(x - hs.x, z - hs.z) < BODY[hs.type][0] * hs.s + pad && y < TOP[hs.type] * hs.s * 0.82);
  colliders.roofAt = (x, z) => {
    let top = 0;
    for (const hs of shown) if (Math.hypot(x - hs.x, z - hs.z) < 7.5) top = Math.max(top, TOP[hs.type] * hs.s);
    return top;
  };

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const tmp = new THREE.Vector3();
  let lastX = Infinity;
  let lastZ = Infinity;

  function refresh(px, pz) {
    lastX = px;
    lastZ = pz;
    const cand = [];
    for (const hs of ring) {
      const d = Math.hypot(hs.x - px, hs.z - pz);
      if (d < VIEW) cand.push([d, hs]);
    }
    const cells = Math.ceil(VIEW / CELL);
    const cx0 = Math.floor(px / CELL);
    const cz0 = Math.floor(pz / CELL);
    for (let dx = -cells; dx <= cells; dx++) {
      for (let dz = -cells; dz <= cells; dz++) {
        for (const hs of cellHouses(cx0 + dx, cz0 + dz)) {
          const d = Math.hypot(hs.x - px, hs.z - pz);
          if (d < VIEW) cand.push([d, hs]);
        }
      }
    }
    cand.sort((a, b) => a[0] - b[0]);
    const n = [0, 0, 0, 0];
    let np = 0;
    firs.length = 0;
    let nf = 0;
    shown.length = 0;
    colliders.village.length = 0;
    const sb = smoke?.geometry.attributes.aBase;
    if (sb) sb.array.fill(-5000);
    let slot = 0;
    for (const [, hs] of cand) {
      const ti = TYPES.indexOf(hs.type);
      if (n[ti] >= CAP) continue;
      const m = meshes[ti];
      const i = n[ti]++;
      dummy.position.set(hs.x, 0, hs.z);
      dummy.rotation.set(0, hs.rot, 0);
      dummy.scale.setScalar(hs.s);
      dummy.updateMatrix();
      m.b.setMatrixAt(i, dummy.matrix);
      m.g.setMatrixAt(i, dummy.matrix);
      m.g.setColorAt(i, col.setRGB(hs.glow, hs.glow * (0.93 + r01(hs.h, 3) * 0.1), hs.glow * (0.85 + r01(hs.h, 9) * 0.2)));
      shown.push(hs);
      const [bx, bz, oz] = BODY[hs.type];
      const cs = Math.cos(hs.rot);
      const sn = Math.sin(hs.rot);
      colliders.village.push(...houseCircles(hs));
      // Humo de la chimenea.
      if (sb && slot < SLOTS) {
        tmp.copy(m.chimney).multiplyScalar(hs.s).applyAxisAngle(THREE.Object3D.DEFAULT_UP, hs.rot);
        for (let k = 0; k < PUFFS; k++) sb.setXYZ(slot * PUFFS + k, hs.x + tmp.x, tmp.y, hs.z + tmp.z);
        slot++;
      }
      // Pinos nevados al costado y atrás, y la cerca del frente (con la entrada libre frente a la puerta).
      const put = (lx, lz, rot, s) => {
        dummy.position.set(hs.x + (lx * cs + lz * sn) * hs.s, 0, hs.z + (-lx * sn + lz * cs) * hs.s);
        dummy.rotation.set(0, hs.rot + rot, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        return dummy.matrix;
      };
      const fir = (lx, lz, rot, s) => {
        pines.setMatrixAt(np++, put(lx, lz, rot, s));
        firs.push({ x: dummy.position.x, y: -0.1, z: dummy.position.z, h: firH * s * 1.12, ry: rot, s: 0.55 + r01(hs.h, 12) * 0.45 });
      };
      if (pines) {
        const side = hs.h & 1 ? 1 : -1;
        if (np < PINE_CAP) fir(side * (bx + 1.9), -bz * 0.2, r01(hs.h, 4) * 6, 0.9 + r01(hs.h, 6) * 0.6);
        if (np < PINE_CAP && (hs.h & 6)) fir(-side * (bx + 1.4), -bz - 1.6, r01(hs.h, 8) * 6, 1.1 + r01(hs.h, 10) * 0.7);
        if (np < PINE_CAP && high && (hs.h & 24) === 24) fir(side * 1.2, -bz - 2.6, 1, 1.3);
        colliders.village.push({ x: hs.x + side * (bx + 1.9) * cs * hs.s, z: hs.z - side * (bx + 1.9) * sn * hs.s, r: 0.35 });
      }
      if (fences && nf + 2 <= FENCE_CAP && (hs.h & 96) !== 0) {
        const fz = bz + oz + 1.7;
        const door = DOOR[hs.type];
        for (const s of [-1, 1]) {
          const fx = door + s * 2.05;
          if (Math.abs(fx) > bx + 1.6) continue;
          fences.setMatrixAt(nf++, put(fx, fz, 0, 1));
        }
      }
    }
    for (let ti = 0; ti < 4; ti++) {
      const m = meshes[ti];
      m.b.count = n[ti];
      m.g.count = n[ti];
      m.b.instanceMatrix.needsUpdate = true;
      m.g.instanceMatrix.needsUpdate = true;
      if (m.g.instanceColor) m.g.instanceColor.needsUpdate = true;
    }
    if (pines) {
      pines.count = np;
      pines.instanceMatrix.needsUpdate = true;
      onFirs?.(firs);
    }
    if (fences) {
      fences.count = nf;
      fences.instanceMatrix.needsUpdate = true;
    }
    if (sb) sb.needsUpdate = true;
  }

  return {
    group,
    mats: { house: body, glow }, // para las cabañitas del valle del piso 99
    get count() { return shown.length; },
    houses: shown,
    set onFirs(fn) { onFirs = fn; if (firs.length) fn(firs); },
    // La casa cuya puerta tenés al lado (o null).
    nearestDoor(p, max = 1.9) {
      let best = null;
      for (const hs of shown) {
        if (Math.abs(hs.x - p.x) > 9 || Math.abs(hs.z - p.z) > 9) continue;
        const d = doorOf(hs);
        const dist = Math.hypot(d.x - p.x, d.z - p.z);
        if (dist < max) { max = dist; best = hs; }
      }
      return best;
    },
    cellHouses,
    ring,
    houseNear,
    // Llamar con la posición del personaje: rearma lo que se ve cada 10 m caminados.
    update(px, pz, up = false) {
      group.visible = !up;
      if (up) return;
      if (Math.hypot(px - lastX, pz - lastZ) > 10) refresh(px, pz);
    },
    // La casa más cercana a un punto (para el recorrido y para probar).
    nearest(x, z) {
      let best = null;
      let bd = Infinity;
      for (const hs of [...ring, ...housesAround(x, z, 3)]) {
        const d = Math.hypot(hs.x - x, hs.z - z);
        if (d < bd) { bd = d; best = hs; }
      }
      return best && { ...best, d: bd };
    },
  };
}
