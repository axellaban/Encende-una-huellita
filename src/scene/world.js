// El jardín: cielo con luna y estrellas, colinas, pasto con viento, flores, árboles, cerco de ligustros,
// camino con balizas, faroles, bancos y luciérnagas. Todo procedural (sin modelos ni imágenes externas).
import { salon } from './salonlight.js';
import { gardenLamp, gardenShade } from './gardenlight.js';
import { createUndergrowth, createIvy, mossRock, rockGeometry } from './undergrowth.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassTexture, stoneTexture, woodTexture, floorTexture, glowTexture, blobShadowTexture, moonTexture } from './textures.js';
import { marigoldGeometry, marigoldMaterial, buildPueblo, PALETTE } from './muertos.js';
import { paperLantern, flickerLantern } from './lanterns.js';
import { createTreePool, ahuehuete, crownGeometry, leafMaterial, uFrost } from './flora.js';
import { createMeadow } from './meadow.js';
import { WATER_GLSL } from './waterfx.js';
import { MIRROR_GLSL, MIRROR_U, wantsMirror } from './mirror.js';
import { creek, openStreamX, openStreamZ, openPondAt, riverEdge, EDGE } from './streams.js';
import { nearGuard, gladeGrow } from './guardianplan.js';
import { createOpenWater } from './openwater.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { CLOUD_U, CLOUD_GLSL, createClouds } from './clouds.js';

// Plano del jardín (en metros). Todo lo demás se ubica a partir de estos números.
export const HALL_CENTER = new THREE.Vector3(0, 0, -16);
// Todo lo que ocupa el salón con sus pasillos entra en este radio (el jardín empieza afuera).
export const HALL_RADIUS = 31;
// El salón central: amplio y redondo, con sillones, atriles, vitrinas de obituarios, la ofrenda y la pérgola.
export const ROOM_R = 15.2; // radio del muro del salón
export const ROOM_WALL_H = 4.6;
// Los pasillos: anchos (4,6 m libres) y bien largos (14,85 m), con nichos en las dos paredes y un vitral al fondo.
// `hw` medio ancho libre, `wall` espesor de la pared de nichos, `len` largo desde la boca, `h` alto.
export const CORRIDOR = { hw: 2.3, wall: 0.55, len: 14.85, h: 3.8 };
// Hacia dónde sale cada pasillo (grados: 0 = hacia la entrada, 90 = a la derecha de quien entra,
// 180 = al fondo). El orden es el de los lugares: el pasillo 0 es el del fondo, de frente a la entrada.
export const CORRIDOR_DEG = [180, 135, 225, 90, 270];
// Dos ascensores laterales en la pared del salón (izquierda 247.5° y derecha 112.5°); el resto de las paredes lleva vitrinas de obituarios.
export const LIFT_DEGS = [247.5, 112.5];
export const LIFT_DEG = LIFT_DEGS[0];
const ENTRY_DEG = 15; // medio ancho de la entrada al salón (en grados)
const MOUTH_DEG = THREE.MathUtils.radToDeg(Math.asin((CORRIDOR.hw + CORRIDOR.wall) / ROOM_R));
const dirOf = (deg) => { const a = THREE.MathUtils.degToRad(deg); return new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); };
// El sistema de un pasillo: `o` la boca (sobre el muro del salón), `u` hacia afuera, `v` de costado.
export function corridorFrame(c) {
  const deg = CORRIDOR_DEG[c];
  const u = dirOf(deg);
  const v = new THREE.Vector3(u.z, 0, -u.x);
  return { deg, u, v, o: HALL_CENTER.clone().addScaledVector(u, ROOM_R) };
}
// Los tramos del muro del salón [desde, hasta] (grados), entre la entrada y las bocas de los pasillos.
export const ROOM_ARCS = (() => {
  const gaps = [[-ENTRY_DEG, ENTRY_DEG], ...CORRIDOR_DEG.map((a) => [a - MOUTH_DEG, a + MOUTH_DEG])].sort((p, q) => p[0] - q[0]);
  return gaps.map((g, i) => [g[1], i + 1 < gaps.length ? gaps[i + 1][0] : 360 - ENTRY_DEG]);
})();
// Cada tramo de ascensor es una pared recta (la cuerda del arco): la puerta queda en el medio.
export const LIFT_ARCS = LIFT_DEGS.map((d) => ROOM_ARCS.find(([a, b]) => d > a && d < b));
export const LIFT_ARC = LIFT_ARCS[0];
const LIFT_HALF = THREE.MathUtils.degToRad((LIFT_ARC[1] - LIFT_ARC[0]) / 2);
export const LIFT_WIDTH = 2 * ROOM_R * Math.sin(LIFT_HALF);
export function inCorridor(x, z, pad = 0) {
  const rx = x - HALL_CENTER.x;
  const rz = z - HALL_CENTER.z;
  for (const deg of CORRIDOR_DEG) {
    const a = THREE.MathUtils.degToRad(deg);
    const s = rx * Math.sin(a) + rz * Math.cos(a) - ROOM_R;
    const t = rx * Math.cos(a) - rz * Math.sin(a);
    if (s > -1.2 && s < CORRIDOR.len + 0.35 + pad && Math.abs(t) < CORRIDOR.hw + CORRIDOR.wall + pad) return true;
  }
  return false;
}
export const GARDEN_RADIUS = 58;
// Llegás del otro lado del río y cruzás el Puente del Arcoíris para entrar al jardín.
export const SPAWN = new THREE.Vector3(0, 1.6, 50);
export const PATH_HALF = 1.6;
export const CREEK_Z = 40;
export const CREEK_HALF = 2.8; // medio ancho del río
// El Prado de los espíritus: un claro sin árboles donde juegan las mascotas de luz.
export const MEADOW = new THREE.Vector3(24, 0, 20);
export const MEADOW_R = 9;
// Los tres ascensores: el centro de cada pared en el muro del salón (ver LIFT_DEGS); las cabinas quedan detrás.
export const ELEVATOR_POSITIONS = LIFT_DEGS.map((d) => HALL_CENTER.clone().addScaledVector(dirOf(d), ROOM_R * Math.cos(LIFT_HALF)));
export const ELEVATOR_POS = ELEVATOR_POSITIONS[0];
export function inLift(x, z, pad = 0) {
  for (let i = 0; i < LIFT_DEGS.length; i++) {
    const u = dirOf(LIFT_DEGS[i]);
    const p = ELEVATOR_POSITIONS[i];
    const rx = x - p.x;
    const rz = z - p.z;
    const s = rx * u.x + rz * u.z;
    const t = rx * u.z - rz * u.x;
    if (s > -0.5 && s < 2.9 + pad && Math.abs(t) < 1.5 + pad) return true;
  }
  return false;
}
// El río serpentea (dos ondas, para que no se vea dibujado con regla).
export const creekZ = creek; // (streams.js)
// El Puente del Arcoíris: la única forma de cruzar el río (entrar y salir del jardín).
export const BRIDGE = { x: 0, z: CREEK_Z + Math.sin(1) * 0.9, halfW: 1.05, halfL: 4.3, arch: 1.0 };
export const onBridge = (x, z, pad = 0) => Math.abs(x - BRIDGE.x) < BRIDGE.halfW + pad && Math.abs(z - BRIDGE.z) < BRIDGE.halfL + pad;
// ¿Está del lado de afuera (antes de cruzar el río principal)?
export const outside = (x, z) => z > creekZ(x) + CREEK_HALF * 0.5 && Math.hypot(x, z) < GARDEN_RADIUS + 8;
// Puentes de madera cada 64 m sobre los arroyos del mundo abierto (cerca del jardín, donde son angostos; lejos se cruza
// caminando: por el hielo o chapoteando).
const BRIDGE_S = 172;
export function openBridgeInfo(x, z) {
  if (Math.hypot(x, z) < GARDEN_RADIUS + 4) return null;
  const kz = Math.round((z - 16) / 64) * 64 + 16;
  if (Math.abs(z - kz) < 1.15 && Math.abs(kz) < BRIDGE_S) {
    const sx = openStreamX(kz);
    if (Math.abs(x - sx) < 3.1) return { k: (x - (sx - 3.1)) / 6.2 };
  }
  const kx = Math.round((x - 16) / 64) * 64 + 16;
  if (Math.abs(x - kx) < 1.15 && Math.abs(kx) < BRIDGE_S) {
    const sz = openStreamZ(kx);
    if (Math.abs(z - sz) < 3.1) return { k: (z - (sz - 3.1)) / 6.2 };
  }
  return null;
}
// `wet`: sólo donde el agua está suelta (en Navidad, el canal del medio: las orillas y las lagunitas son hielo).
export function inOpenWater(x, z, wet = false) {
  if (Math.hypot(x, z) < GARDEN_RADIUS + 2) return false;
  if (openBridgeInfo(x, z) || (iceOver && iceOver(x, z))) return false;
  const e = riverEdge(x, z);
  const frozen = wet && uFrost.value > 0.5;
  if (e < (frozen ? -EDGE.w * 0.5 : 0) && !(terrainY && terrainY(x, z) > 0.2)) return true;
  if (frozen) return false;
  const pond = openPondAt(Math.floor(x / 32), Math.floor(z / 32));
  return !!pond && Math.hypot(x - pond.x, z - pond.z) < pond.r - 0.15;
}
// En el agua (arroyo, estanque o ríos y lagunitas del mundo abierto): al caminar por ahí el agua chapotea y brilla.
const inGardenWater = (x, z) => (Math.abs(x) <= 70 && Math.abs(z - creekZ(x)) < CREEK_HALF + 0.08 && !onBridge(x, z, -0.05))
  || Math.hypot(x - -14.2, z - 28) < 2.55;
export const inWater = (x, z) => inGardenWater(x, z) || inOpenWater(x, z) || !!(thermal && thermal(x, z));
// Donde de verdad se chapotea al pisar.
const ICE_EDGE = 0.85; // cuánto entra el hielo desde la orilla del río del jardín, en Navidad
export const inWet = (x, z) => (thermal && thermal(x, z)?.k >= 0) || (inGardenWater(x, z) && !(uFrost.value > 0.5 && POND_IN(x, z) < 0 && creekIn(x, z) < ICE_EDGE)) || inOpenWater(x, z, true) || !!(lakeWet && lakeWet(x, z) > 0.4);
// Alto de las lomas y montañas (mountains.js; sólo en Navidad): se camina por sus laderas.
let terrainY = null;
// Los lagos grandes de las regiones, fuera del invierno (wilds.js): `lakeWet(x, z)` = metros desde la orilla hacia adentro.
// Son playos: se cruzan caminando, con el agua a la cintura, y las mascotas nadan.
let lakeWet = null;
export function setLakeWet(fn) { lakeWet = fn; }
// Las aguas termales (termasplan.js): `thermal(x, z)` dice el piso y el agua de cada terraza; null afuera.
let thermal = null;
export function setThermal(fn) { thermal = fn; }
export const thermalAt = (x, z) => (thermal ? thermal(x, z) : null);
export function setTerrainY(fn) { terrainY = fn; }
// ---------- la hondura del río ----------
// El agua del río del jardín corre más abajo que el pasto: la orilla baja en barranca y el fondo se hunde hacia el medio.
// Hacia los costados (donde sigue el río del mundo abierto, que va a ras) el nivel sube de a poco.
const ramp = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const RIVER_LEVEL = -0.2;
export const riverLevel = (x) => RIVER_LEVEL + (0.045 - RIVER_LEVEL) * ramp(52, 66, Math.abs(x));
// Cuánto adentro del cauce del jardín está un punto (metros desde la orilla; negativo afuera).
const creekIn = (x, z) => { const d = (creekZ(x + 0.5) - creekZ(x - 0.5)); return CREEK_HALF - Math.abs(z - creekZ(x)) / Math.sqrt(1 + d * d); };
// El fondo: `e` metros adentro. Lo usan el dibujo del cauce (river.js) y los pies.
export const riverBed = (e, x) => {
  const k = 1 - ramp(52, 66, Math.abs(x));
  return e < 0 ? (RIVER_LEVEL + 0.02) * k * ramp(-0.6, 0, e) : (RIVER_LEVEL + 0.02) * k - 0.42 * k * ramp(0, 1.7, e);
};
const POND_IN = (x, z) => 2.55 - Math.hypot(x - -14.2, z - 28);
// Metros de agua en un punto (0 si está seco o si hay hielo que te sostiene).
export function wadeDepth(x, z) {
  const th = thermal && thermal(x, z);
  if (th) return th.depth;
  if (!inWet(x, z) || (terrainY && terrainY(x, z) > 0)) return 0;
  if (Math.abs(x) <= 70 && creekIn(x, z) > -0.1) return Math.max(0, riverLevel(x) - riverBed(creekIn(x, z), x));
  const p = POND_IN(x, z);
  if (p > 0) return 0.32 * ramp(0, 1, p);
  const lk = lakeWet ? lakeWet(x, z) : 0;
  if (lk > 0.4) return 0.52 * ramp(0.4, 9, lk);
  const e = riverEdge(x, z);
  const inside = -e - (uFrost.value > 0.5 ? EDGE.w * 0.5 : 0);
  return inside > 0 ? 0.45 * ramp(-0.2, 1.8, inside) : 0.12;
}
// La superficie del agua en un punto mojado (para las salpicaduras y para nadar).
export const waterY = (x, z) => (thermal && thermal(x, z)?.depth > 0.02 ? thermal(x, z).water : Math.abs(x) <= 70 && creekIn(x, z) > -0.7 ? riverLevel(x) : 0.045);
// Altura del piso donde se camina: el arco del puente, el piso de madera del salón y el cauce bajo del agua.
// Adentro de una casita del pueblito (indoors.js) el piso es uno solo, esté donde esté la casa.
let roomFloor = null;
export const setRoomFloor = (y) => { roomFloor = y; };
let deck = null; // los andenes de las estaciones del tren (rails.js)
export const setDeck = (fn) => { deck = fn; };
let skyGround = null; // las mesetas del valle del cielo (skyland.js)
export const setSkyGround = (fn) => { skyGround = fn; };
export function groundY(x, z, up = false) {
  if (roomFloor !== null) return roomFloor;
  if (!up && onBridge(x, z, 0.15)) {
    const k = (z - (BRIDGE.z - BRIDGE.halfL)) / (BRIDGE.halfL * 2);
    return Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * BRIDGE.arch + 0.13;
  }
  if (!up) {
    const ob = openBridgeInfo(x, z);
    if (ob) return Math.sin(Math.min(1, Math.max(0, ob.k)) * Math.PI) * 0.42 + 0.08;
  }
  if (insideHall(x, z)) return 0.16;
  if (up) return skyGround ? skyGround(x, z) : 0;
  const d = deck ? deck(x, z) : 0;
  if (d > 0) return d;
  const th = thermal && thermal(x, z);
  if (th) return th.ground;
  const h = terrainY ? terrainY(x, z) : 0;
  if (h > 0) return h;
  // La barranca del río del jardín: baja hasta el agua; en Navidad, el hielo de la orilla te sostiene.
  if (Math.abs(x) <= 70) {
    const e = creekIn(x, z);
    if (e > -0.6) return inWet(x, z) ? riverBed(e, x) : e > 0 ? riverLevel(x) + 0.015 : riverBed(Math.min(e, 0), x);
  }
  return inWet(x, z) ? 0.045 - wadeDepth(x, z) : 0;
}
export const nearCreek = (x, z, pad = 0) => Math.abs(z - creekZ(x)) < CREEK_HALF + 0.6 + pad;

// Reloj compartido por todos los shaders animados (viento, luciérnagas, estrellas).
export const uTime = { value: 0 };

export function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Campo de viento compartido: frentes de ráfaga que cruzan el jardín hacia WIND_DIR, con una ondulación más rápida encima y
// calmas en el medio. Devuelve 0..1 en cada punto del suelo; el pasto, las copas, los setos y el aire (scene/air.js) lo leen,
// así que una ráfaga se ve pasar de una cosa a la otra.
export const WIND_DIR = new THREE.Vector2(0.82, 0.57);
export const WIND_GLSL = `float windGust(vec2 p, float t){
  float w = dot(p, vec2(0.82, 0.57));
  float s = dot(p, vec2(-0.57, 0.82));
  float front = sin(w * 0.11 - t * 0.5 + sin(s * 0.06 + t * 0.07) * 1.3) * 0.5 + 0.5;
  front = front * front * (3.0 - 2.0 * front);
  float ripple = sin(w * 0.55 - t * 2.1 + s * 0.12) * 0.5 + 0.5;
  return front * 0.72 + ripple * 0.28 * (0.35 + front);
}
// Un árbol en el viento, de lo grande a lo chico. p: dónde está ese pedazo; root: el pie del árbol; h: su altura en
// metros; ph: la fase de su rama. Devuelve cuánto se corre (el tronco se dobla y vuelve; cada rama cabecea a su ritmo).
vec3 windTree(vec3 p, vec2 root, float h, float ph, float t){
  float own = fract(sin(dot(floor(root * 3.0), vec2(12.7, 78.2))) * 437.5) * 6.28;
  float g = windGust(root, t);
  float here = windGust(p.xz, t - 0.25);           // la ráfaga entra por un lado de la copa y sale por el otro
  float k = h * h * 0.016 / (1.0 + h * h * 0.02); // el tronco: casi nada abajo, más arriba (los gigantes, apenas)
  float bend = (g * 1.15 + 0.12 * sin(t * 1.15 + own) + 0.1 * g * sin(t * 2.3 + own * 1.7)) * k;
  float cross = sin(t * 0.83 + own * 2.0) * (0.05 + 0.1 * g) * k;
  vec3 o = vec3(0.82, 0.0, 0.57) * bend + vec3(-0.57, 0.0, 0.82) * cross;
  // La rama: más larga cuanto más lejos del tronco; cabecea y se abre con la ráfaga.
  float arm = min(length(p.xz - root), 3.0) * smoothstep(0.8, 2.4, h);
  float nod = sin(t * (1.5 + 0.5 * sin(ph * 5.0)) + ph * 6.28 + own) * (0.018 + 0.05 * here) - here * 0.045;
  o.y += nod * arm - bend * bend * 0.12;
  o.xz += vec2(0.82, 0.57) * (here - 0.35) * 0.075 * arm + vec2(-0.57, 0.82) * sin(t * 1.9 + ph * 9.0) * 0.022 * here * arm;
  return o;
}\n`;

function withWind(material, key, glsl) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    const field = glsl.includes('windGust(') ? WIND_GLSL : '';
    sh.vertexShader = `uniform float uTime;\n${field}${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${glsl}`);
  };
  material.customProgramCacheKey = () => key + '2';
  return material;
}

// El agua del estanque: se ve el fondo de piedritas y la luz que baila, con olitas que el viento empuja, el cielo y las estrellas reflejados, la luna que
// tiembla y gotas que dibujan anillos (como las del río, pero quieta).
function pondMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uFrost, ...DAY_U, ...MIRROR_U },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vW; varying vec2 vL;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform float uFrost; varying vec3 vW; varying vec2 vL;
      ${DAY_GLSL}
      ${WATER_GLSL}
      ${MIRROR_GLSL}
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float rad = length(vL) / ${POND.r.toFixed(2)};
        vec2 q = vW.xz * 1.6 + vec2(0.82, 0.57) * uTime * 0.18;
        float e = 0.05;
        float f0 = n2(q), fx = n2(q + vec2(e, 0.0)), fy = n2(q + vec2(0.0, e));
        vec2 q2 = vW.xz * 4.5 - vec2(0.82, 0.57) * uTime * 0.35;
        float g0 = n2(q2), gx = n2(q2 + vec2(e, 0.0)), gy = n2(q2 + vec2(0.0, e));
        vec2 grad = vec2(fx - f0, fy - f0) / e * 0.05 + vec2(gx - g0, gy - g0) / e * 0.018;
        // Gotas: cada pocos segundos, un anillo que se abre desde un punto.
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float period = 3.4 + fi * 1.3;
          float t = fract(uTime / period + fi * 0.37);
          float id = floor(uTime / period + fi * 0.37);
          vec2 c = (vec2(h(vec2(id, fi)), h(vec2(fi, id + 3.0))) - 0.5) * ${(POND.r * 1.3).toFixed(2)};
          vec2 d = vW.xz - (vec2(${POND.x.toFixed(2)}, ${POND.z.toFixed(2)}) + c);
          float dist = length(d);
          float ring = exp(-pow((dist - t * 1.1) * 9.0, 2.0)) * (1.0 - t);
          grad += normalize(d + 1e-4) * ring * 0.18;
        }
        vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, N);
        float fres = 0.04 + 0.96 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
        float y = clamp(R.y, 0.0, 1.0);
        vec3 sky = mix(vec3(0.22, 0.06, 0.16), vec3(0.06, 0.025, 0.11), smoothstep(0.0, 0.2, y));
        sky = mix(sky, vec3(0.008, 0.01, 0.03), smoothstep(0.2, 0.75, y));
        vec2 sp = R.xz / max(R.y, 0.06) * 30.0;
        float sh = h(floor(sp));
        float st = step(0.975, sh) * (1.0 - smoothstep(0.0, 0.32, length(fract(sp) - 0.5)));
        sky += vec3(0.75, 0.82, 1.2) * st * (0.55 + 0.45 * sin(uTime * (1.5 + sh * 3.0) + sh * 50.0)) * smoothstep(0.02, 0.2, R.y) * 1.5;
        float km = max(dot(R, normalize(vec3(-150.0, 150.0, -300.0) - vW)), 0.0);
        sky += vec3(0.85, 0.88, 1.0) * (pow(km, 600.0) * 2.4 + pow(km, 50.0) * 0.06);
        sky = daySky(sky, y);
        sky = wtMirror(vW, reflect(-V, normalize(vec3(-grad.x * 0.55, 1.0, -grad.y * 0.55))), ${(POND.r + 9).toFixed(1)}, sky);
        fres = max(fres, 0.09 + 0.8 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.6));
        float eM = ${POND.r.toFixed(2)} * (1.0 - rad) - 0.04;
        float dep = 1.5 * (1.0 - exp(-max(eM, 0.0) * 1.1));
        vec3 c = mix(wtThrough(vW.xz, dep, V, grad, 1.0), sky, clamp(fres + 0.03 * uDay, 0.0, 1.0));
        c = mix(c, wtFoamCol(), wtFoam(vW.xz, eM, 0.0) * 0.4 * (1.0 - uFrost));
        if (uFrost > 0.5) {
          // En invierno se congela desde el borde; en el medio queda un ojo de agua.
          float ice = smoothstep(0.42, 0.45, rad + (n2(vW.xz * 1.6) - 0.5) * 0.28);
          float cr = 1.0 - smoothstep(0.0, 0.05, abs(n2(vW.xz * 1.9 + 9.0) - 0.5));
          float dust = smoothstep(0.4, 0.8, n2(vW.xz * 1.3 + 4.0) + rad * 0.35);
          vec3 ic = mix(vec3(0.1, 0.2, 0.32), vec3(0.2, 0.33, 0.47), n2(vW.xz * 0.9)) + vec3(0.16, 0.2, 0.24) * cr * 0.7 + sky * 0.3;
          c = mix(c, dayLit(mix(ic, vec3(0.42, 0.48, 0.64), dust)), ice);
        }
        gl_FragColor = vec4(c, 0.97 * (1.0 - smoothstep(0.96, 1.0, rad)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (gl_FragColor.a < 0.01) discard;
      }`,
  });
}

// Ultra: luz que rebota y reflejo de los faroles sobre el piso. Por cada farol, un charco cálido de luz y una estela
// alargada hacia la cámara (la imagen espejada del vidrio luminoso: llega hasta D·h/(c+h) del farol, con c la altura de la cámara).
// Todo en un solo InstancedMesh aditivo; `items`: [[x, z, altura, conEstela]].
function floorGlowMesh(items, y = 0.035) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const data = new Float32Array(items.length * 2 * 4);
  items.forEach(([x, z, h, streak], i) => {
    data.set([x, z, h, 0], i * 8);
    data.set([x, z, h, streak ? 1 : -1], i * 8 + 4);
  });
  geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 4));
  geo.instanceCount = items.length * 2;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uY: { value: y } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: `uniform float uY; attribute vec4 iData; varying vec2 vU; varying float vK; varying vec2 vW;
      void main(){
        vK = iData.w;
        vU = position.xy;
        vec2 e = iData.xy;
        vec2 p;
        if (vK < -0.5) { p = e; } // sin estela: se descarta
        else if (vK < 0.5) { p = e + position.xy * 6.0; }
        else {
          vec2 d = cameraPosition.xz - e;
          float dl = max(length(d), 0.001);
          vec2 dir = d / dl;
          vec2 perp = vec2(-dir.y, dir.x);
          float len = dl * (iData.z - uY) / (max(cameraPosition.y - uY, 0.3) + iData.z - uY);
          p = e + dir * (position.y + 0.5) * len + perp * position.x * 0.9;
        }
        vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, uY, p.y, 1.0);
        if (vK < -0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vU; varying float vK; varying vec2 vW;
      void main(){
        if (vK < 0.5) {
          float r = length(vU) * 2.0;
          float a = pow(clamp(1.0 - r, 0.0, 1.0), 2.2) * 0.2;
          gl_FragColor = vec4(vec3(1.0, 0.56, 0.22) * a * 1.6, 1.0);
        } else {
          float t = vU.y + 0.5;
          float across = exp(-vU.x * vU.x * 22.0);
          float along = pow(clamp(1.0 - t, 0.0, 1.0), 1.4) * smoothstep(0.0, 0.04, t);
          float wob = 0.78 + 0.22 * sin(vW.x * 38.0 + uTime * 0.8) * sin(vW.y * 3.0);
          float a = across * along * wob * 0.85;
          gl_FragColor = vec4(vec3(1.0, 0.62, 0.26) * a * 1.5, 1.0);
        }
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

// El vidrio de los faroles: antes era un cubo de color HDR que se quemaba en blanco. Ahora se ve la llama adentro, el
// vidrio ámbar que se oscurece hacia los bordes y los herrajes negros de cada cara. Titila apenas, cada uno a su ritmo.
let lampGlassMat = null;
export function lampGlass() {
  lampGlassMat ??= new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    fog: true,
    vertexShader: `uniform float uTime; varying vec2 vU; varying float vF;
      #include <fog_pars_vertex>
      void main(){
        vU = uv;
        vec4 w = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        w = modelMatrix * w;
        float id = floor(w.x * 0.5) * 3.7 + floor(w.z * 0.5) * 1.9;
        vF = 0.93 + 0.07 * sin(uTime * 7.0 + id) * sin(uTime * 3.1 + id * 2.0);
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vU; varying float vF;
      #include <fog_pars_fragment>
      void main(){
        vec2 q = vec2((vU.x - 0.5) * 0.8, vU.y - 0.36);
        // Gota de luz: ancha abajo y en punta arriba.
        float r = length(vec2(q.x * (1.3 + max(q.y, 0.0) * 3.0), q.y * 0.62));
        float core = 1.0 - smoothstep(0.03, 0.15, r);
        float glow = exp(-r * 5.2);
        vec3 c = vec3(0.5, 0.17, 0.035) + vec3(1.5, 0.66, 0.17) * glow + vec3(1.5, 1.25, 0.7) * core;
        vec2 e = min(vU, 1.0 - vU);
        float bar = max(1.0 - smoothstep(0.07, 0.1, e.x), 1.0 - smoothstep(0.055, 0.08, e.y));
        bar = max(bar, (1.0 - smoothstep(0.012, 0.03, abs(vU.y - 0.68))) * 0.9);
        c = mix(c * vF, vec3(0.022, 0.016, 0.014), bar);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  lampGlassMat.uniforms.uTime = uTime;
  return lampGlassMat;
}

// Ultra: haces de luz que bajan de cada farol (conos aditivos que se desvanecen hacia el piso y hacia los bordes,
// con un temblor de polvo). Un material compartido; `y0` es el nivel del piso.
let lampBeamMat = null;
function lampBeam(x, z, y0) {
  lampBeamMat ??= new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vT; varying float vA;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz);
        vT = clamp(0.5 - position.y / 3.0, 0.0, 1.0); // 0 arriba (farol), 1 abajo (piso)
        vA = atan(position.z, position.x);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vT; varying float vA;
      void main(){
        float edge = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float dust = 0.82 + 0.18 * sin(vA * 9.0 + uTime * 0.35 + vT * 6.0) * sin(vA * 5.0 - uTime * 0.2);
        float a = edge * edge * pow(clamp(1.0 - vT, 0.0, 1.0), 1.3) * smoothstep(0.0, 0.08, vT) * dust * 0.16;
        gl_FragColor = vec4(vec3(1.0, 0.6, 0.26) * a * 2.0, 1.0);
      }`,
  });
  const H = 3.1;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, H, 28, 1, true), lampBeamMat);
  cone.position.set(x, y0 + H / 2, z);
  cone.frustumCulled = false;
  cone.renderOrder = 3;
  return cone;
}

// Donde empieza el camino (justo afuera del piso del salón).
export const PATH_START = HALL_CENTER.z + ROOM_R + 1.5;

// La plazoleta circular en el camino principal (luego de cruzar el Puente del Arcoíris), con su cantero central y banquitos.
export const PLAZA = { x: 0, z: 21.5, r: 5.8, bedR: 2.05 };

// Canteros de flores con borde de piedra y un estanque chiquito (el pasto, las flores sueltas y los
// árboles no se meten adentro).
export const POND = { x: -14.2, z: 28, r: 2.7 };
export const BEDS = [[-8.2, 27.2, 1.7], [8.2, 31.4, 1.6], [8.4, 12.8, 1.8], [-14.5, 21.6, 1.7], [11.5, 33.5, 1.5]];
// Navidad: la laguna congelada para patinar (setIceLake antes de armar el jardín deja ese claro libre).
export const ICE_LAKE = { x: -35, z: 17, r: 8 }; // lejos del ahuehuete (-24, 8)
// La mantita donde Luca y Fausto duermen la siesta (napspot.js), en el césped al costado de la entrada del salón.
export const NAP_SPOT = { x: -5.6, z: 6.7, yaw: 0.5, r: 1 };
// Fuera de Navidad: el círculo de cempasúchil donde te esperan las alas de monarca (wingspot.js).
export const WING_RING = { x: -9.6, z: 17.4, r: 1.5 };
// Lugares del mundo abierto reservados (el pueblito de Navidad): ahí no se plantan árboles, faroles ni fogatas.
let openReserve = null;
let openDirty = false;
// Hielo por encima del agua de las afueras (los lagos helados de wonders.js): ahí no hay agua.
let iceOver = null;
let skateOver = null; // de ésos, sobre cuáles se patina (el espejo de las constelaciones se camina)
export function setIceOver(fn, skate = fn) { iceOver = fn; skateOver = skate; openDirty = true; }
export function setOpenReserve(fn) {
  openReserve = fn;
  openDirty = true;
}
const reserved = (x, z) => !!openReserve && openReserve(x, z);
let iceLakeOn = false;
export function setIceLake(on) { iceLakeOn = !!on; }
export const onIce = (x, z, pad = 0) => iceLakeOn && (Math.hypot(x - ICE_LAKE.x, z - ICE_LAKE.z) < ICE_LAKE.r + pad || !!(skateOver && skateOver(x, z)) || onPondIce(x, z));
// Las lagunitas congeladas también se patinan.
function onPondIce(x, z) {
  const p = openPondAt(Math.floor(x / 32), Math.floor(z / 32));
  return !!p && Math.hypot(x - p.x, z - p.z) < p.r - 0.4;
}
export const inFeature = (x, z, pad = 0) => Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.5 + pad
  || (iceLakeOn && Math.hypot(x - ICE_LAKE.x, z - ICE_LAKE.z) < ICE_LAKE.r + 1.2 + pad)
  || (uFrost.value < 0.5 && Math.hypot(x - WING_RING.x, z - WING_RING.z) < WING_RING.r + 0.35 + pad)
  || Math.hypot(x - NAP_SPOT.x, z - NAP_SPOT.z) < NAP_SPOT.r + pad
  || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 0.35 + pad
  || BEDS.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + 0.25 + pad);
// Adentro del salón, de un pasillo o de la cabina del ascensor (lo que tiene piso de madera).
export function insideHall(x, z, pad = 0) {
  return Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < ROOM_R + 0.7 + pad || inCorridor(x, z, pad) || inLift(x, z, pad);
}
export function onPath(x, z, pad = 0) {
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + pad) return true;
  return Math.abs(x) < PATH_HALF + pad && z > HALL_CENTER.z + ROOM_R - 0.6 && z < SPAWN.z + 6;
}

// `kit` (nivel Ultra): piezas horneadas en Blender (street_lamp, bench) con la oclusión en el color de los vértices.
// Faroles: los 6 primeros van por el camino (afuera); los otros 4, adentro del salón.
export const LAMP_SPOTS = [
  [-2.35, 33.2], [2.35, 33.2], [-2.55, 25.3], [2.45, 17.5], [-2.45, 9.8], [2.45, 4.5],
  // Adentro del salón amplio: cerca de la ofrenda y del cantero central (lejos de las vitrinas de las paredes).
  [HALL_CENTER.x - 4.8, HALL_CENTER.z + 6.4], [HALL_CENTER.x + 4.8, HALL_CENTER.z + 6.4],
  [HALL_CENTER.x - 4.6, HALL_CENTER.z - 2.6], [HALL_CENTER.x + 4.6, HALL_CENTER.z - 2.6],
];

export function buildWorld(scene, tier, kit = null) {
  const qualityMeshes = [];
  const qualityLights = [];
  const colliders = { segments: [], circles: [], up: false };
  // Lo que está en el suelo del jardín: en los pisos de arriba se esconde (el salón queda sobre las nubes).
  const groundRoot = new THREE.Group();
  groundRoot.name = 'suelo-del-jardin';
  scene.add(groundRoot);
  const animated = [];
  const walkable = [];
  const r = rand(7);

  scene.fog = new THREE.FogExp2('#2a1640', 0.0085);
  scene.background = new THREE.Color('#150d24');

  // ---------- cielo ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 40, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color('#0c0824') },
        mid: { value: new THREE.Color('#34195e') },
        low: { value: new THREE.Color('#a3337a') },
        horizon: { value: new THREE.Color('#ff8a3d') },
        uK: { value: 0 },
        uWinter: { value: 0 }, // Navidad: cielo más frío y aurora boreal (scene/navidad.js)
        uTime,
        uDay: DAY_U.uDay, // la hora del jardín (scene/daylight.js)
        uSun: DAY_U.uSun,
        ...CLOUD_U,
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 horizon; uniform float uK; uniform float uWinter; uniform float uTime; uniform float uDay; uniform vec3 uSun; varying vec3 vP;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
        ${CLOUD_GLSL}
        void main(){
          float h = vP.y;
          vec3 c = mix(mid, top, smoothstep(0.18, 0.75, h));
          c = mix(low, c, smoothstep(0.02, 0.2, h));
          c = mix(horizon, c, smoothstep(-0.04, 0.07, h));
          // Resplandor del atardecer hacia el oeste.
          float sunset = pow(max(0.0, dot(normalize(vec3(-0.2, 0.0, -1.0)), normalize(vec3(vP.x, 0.0, vP.z) + vec3(1e-4, 0.0, 0.0)))), 6.0);
          c += vec3(0.45, 0.18, 0.06) * sunset * (1.0 - smoothstep(0.0, 0.35, h)) * (1.0 - uK) * (1.0 - uDay);
          float band = smoothstep(0.25, 0.45, h) * (1.0 - smoothstep(0.45, 0.75, h));
          float wave = sin(atan(vP.z, vP.x + 1e-5) * 5.0 + h * 9.0) * 0.5 + 0.5;
          c += mix(vec3(0.25, 0.04, 0.18), vec3(0.04, 0.16, 0.18), wave) * band * 0.55 * (1.0 - uK) * (1.0 - uDay);
          // Arriba de todo: luz de cielo, más clara cerca del sol.
          vec3 sunD = normalize(mix(uSun, vec3(0.35, 0.55, -0.75), smoothstep(0.0, 0.2, uK)));
          float sdot = max(0.0, dot(normalize(vP), sunD));
          c += vec3(1.0, 0.95, 0.85) * pow(sdot, 12.0) * 0.55 * uK;
          // El sol del jardín: disco, corona y el aire que se dora alrededor (más cuanto más bajo está).
          float gd = uDay * (1.0 - smoothstep(0.0, 0.1, uK));
          if (gd > 0.0) {
            float lowSun = 1.0 - smoothstep(0.05, 0.6, sunD.y);
            vec3 sc = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.6, 0.32), lowSun);
            c += sc * (pow(sdot, 14.0) * 0.16 + pow(sdot, 220.0) * 0.26 + smoothstep(0.99945, 0.99975, sdot) * 0.9) * gd;
            c += vec3(0.32, 0.12, 0.03) * lowSun * pow(max(0.0, 1.0 - abs(h) * 2.2), 3.0) * (0.35 + 0.65 * pow(sdot, 3.0)) * gd;
          }
          float night = (1.0 - smoothstep(0.0, 0.4, uK)) * (1.0 - smoothstep(0.08, 0.6, uDay));
          float day = max(smoothstep(0.4, 0.9, uK), uDay);
          vec3 d = normalize(vP);
          float alt = smoothstep(0.02, 0.25, h);
          if (night > 0.0) {
            // La Vía Láctea: una franja de polvo de estrellas que cruza el cielo, con nubes
            // brillantes, una veta oscura en el medio y colores lila, rosa y celeste.
            vec3 nmw = normalize(vec3(0.42, 0.5, 0.76));
            float dm = dot(d, nmw);
            float band = exp(-dm * dm * 20.0);
            float core = exp(-dm * dm * 95.0);
            float f1 = fbm3(d * 5.0);
            float f2 = fbm3(d * 13.0 + 4.0);
            float lz = dm * 9.0 + (f1 - 0.5) * 1.6;
            float lane = 1.0 - 0.8 * exp(-lz * lz) * smoothstep(0.35, 0.7, f2);
            vec3 mw = mix(vec3(0.28, 0.24, 0.55), vec3(0.62, 0.36, 0.52), f1);
            mw = mix(mw, vec3(0.35, 0.55, 0.75), smoothstep(0.55, 0.8, f2) * 0.5);
            c += mw * band * (0.25 + 0.75 * f2) * lane * 0.8 * alt * night;
            // El corazón de la franja: nubes de estrellas más claras y tibias.
            c += vec3(0.85, 0.72, 0.78) * core * smoothstep(0.4, 0.85, f2) * lane * 0.32 * alt * night;
            // Polvo de estrellas finito, mucho más tupido dentro de la franja (cielo bien cargado).
            vec3 q = d * 420.0;
            float sh = h3(floor(q));
            float dens = 0.984 - band * 0.06;
            float sd = smoothstep(dens, 1.0, sh) * (1.0 - smoothstep(0.0, 0.5, length(fract(q) - 0.5)));
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + sh * 3.0) + sh * 50.0);
            c += vec3(1.2, 1.15, 1.25) * sd * tw * 0.9 * alt * night;
            vec3 q2 = d * 900.0;
            float sh2 = h3(floor(q2) + 7.0);
            float sd2 = smoothstep(0.985 - band * 0.08, 1.0, sh2) * (1.0 - smoothstep(0.0, 0.5, length(fract(q2) - 0.5)));
            c += vec3(0.95, 1.0, 1.2) * sd2 * (0.4 + band * 0.6) * alt * night;
            // Nebulosas suaves, rosa y turquesa.
            float neb = fbm3(d * 2.2 + vec3(3.0, 1.0, 0.0));
            float neb2 = fbm3(d * 3.1 + vec3(-2.0, 5.0, 1.0));
            c += vec3(0.42, 0.1, 0.32) * smoothstep(0.55, 0.85, neb) * 0.35 * alt * night;
            c += vec3(0.06, 0.28, 0.32) * smoothstep(0.58, 0.88, neb2) * 0.3 * alt * night;
          }
          // Auroras en los pisos del medio: cortinas de luz verde, turquesa y rosa que ondulan.
          float midf = smoothstep(0.06, 0.22, uK) * (1.0 - smoothstep(0.5, 0.72, uK));
          if (midf > 0.0) {
            float az = atan(d.z, d.x + 1e-5);
            float wave = sin(az * 3.0 + uTime * 0.05 + sin(az * 7.0 + uTime * 0.11) * 0.6);
            float yb = 0.3 + wave * 0.07;
            float ab = (h - yb) * 10.0;
            float base = exp(-ab * ab);
            float up = smoothstep(yb - 0.01, yb + 0.05, h) * (1.0 - smoothstep(yb + 0.05, yb + 0.32, h));
            float curtains = 0.5 + 0.5 * sin(az * 38.0 + uTime * 0.25 + sin(az * 11.0 + uTime * 0.07) * 2.5);
            vec3 ac = mix(vec3(0.25, 1.0, 0.65), vec3(0.95, 0.45, 1.0), smoothstep(0.0, 1.0, (h - yb) * 3.5));
            c += ac * (base * 0.55 + up * 0.3) * curtains * midf * 0.6;
          }
          if (day > 0.0) {
            // Cirros: velos blancos estirados que se mueven despacio.
            vec3 cq = vec3(d.x * 3.0 + uTime * 0.004, d.y * 9.0, d.z * 3.0);
            float ci = smoothstep(0.5, 0.85, fbm3(cq)) * smoothstep(0.08, 0.35, h) * (1.0 - smoothstep(0.7, 0.95, h));
            c = mix(c, vec3(1.0, 1.0, 1.02), ci * 0.45 * day);
            // Halo de 22° alrededor del sol, con un leve arcoíris.
            float ang = acos(clamp(dot(d, sunD), -1.0, 1.0));
            float ra = (ang - 0.38) * 26.0;
            float ring = exp(-ra * ra);
            vec3 rc = mix(vec3(1.0, 0.55, 0.45), vec3(0.6, 0.75, 1.0), smoothstep(0.36, 0.41, ang));
            c += rc * ring * 0.22 * day;
            // Cenit luminoso, como si el cielo no terminara nunca.
            c += vec3(0.25, 0.35, 0.5) * pow(max(0.0, h), 3.0) * 0.25 * day;
          }
          c = paintClouds(c, d, sunD, uTime, uCloudK * (1.0 - smoothstep(0.0, 0.1, uK)) * mix(0.3, 1.0, smoothstep(0.1, 0.6, uDay)), mid, low, horizon, smoothstep(0.05, 0.6, uDay));
          // Navidad, de día (los pisos del cielo): el aire helado lleno de cristalitos pinta halos alrededor del sol.
          // Dos "parhelios" (soles falsos) a los costados, el círculo parhélico que los une, un pilar de luz que sube
          // del sol, el arco circuncenital (un arcoíris boca abajo cerca del cenit) y el halo grande de 46°.
          if (uWinter > 0.0 && day > 0.0) {
            vec3 sd = sunD;
            float sAlt = asin(sd.y);
            float dAlt = asin(clamp(d.y, -1.0, 1.0));
            float sAz = atan(sd.z, sd.x);
            float dAz = atan(d.z, d.x + 1e-5);
            float daz = atan(sin(dAz - sAz), cos(dAz - sAz));
            float wd = uWinter * day;
            // Soles falsos: a ~22° del sol (corridos un poco más por la altura), rojizos del lado del sol.
            float off = 0.384 / cos(sAlt);
            for (int k = 0; k < 2; k++) {
              float sg = k == 0 ? 1.0 : -1.0;
              float ex = (daz * sg - off) * cos(sAlt);
              float ey = dAlt - sAlt;
              float spot = exp(-(ex * ex * 900.0 + ey * ey * 380.0));
              float tail = exp(-ey * ey * 900.0) * smoothstep(0.0, 0.02, ex) * exp(-ex * 9.0);
              vec3 pc = mix(vec3(1.25, 0.55, 0.35), vec3(1.0, 0.98, 1.05), smoothstep(-0.012, 0.02, ex));
              c += pc * spot * 0.75 * wd + vec3(0.9, 0.95, 1.0) * tail * 0.22 * wd;
            }
            // Círculo parhélico: una línea blanca finita a la altura del sol, alrededor de todo el cielo.
            float pe = (dAlt - sAlt) * 160.0;
            c += vec3(0.85, 0.9, 1.0) * exp(-pe * pe) * 0.07 * wd * smoothstep(0.25, 1.2, abs(daz));
            // Pilar de luz: sube derechito del sol.
            float px = daz * cos(sAlt) * 34.0;
            float above = dAlt - sAlt;
            c += vec3(1.0, 0.86, 0.62) * exp(-px * px) * smoothstep(0.0, 0.05, above) * exp(-above * 4.5) * 0.3 * wd;
            // Arco circuncenital: un arcoíris boca abajo alrededor del cenit, del lado del sol (rojo afuera).
            float za = acos(clamp(d.y, -1.0, 1.0));
            float cz = (za - 0.44) * 30.0;
            float arcW = exp(-daz * daz * 1.4);
            vec3 rb = clamp(vec3(1.0 - abs(cz - 1.0) * 0.9, 1.0 - abs(cz) * 0.9, 1.0 - abs(cz + 1.0) * 0.9), 0.0, 1.0);
            c += rb * exp(-cz * cz * 0.35) * arcW * 0.3 * wd;
            // Halo de 46°, más ancho y tenue.
            float ang46 = acos(clamp(dot(d, sd), -1.0, 1.0));
            float r46 = (ang46 - 0.80) * 14.0;
            c += mix(vec3(1.0, 0.6, 0.5), vec3(0.65, 0.78, 1.0), smoothstep(0.78, 0.84, ang46)) * exp(-r46 * r46) * 0.09 * wd;
            // Brillo de alpes: el horizonte del lado opuesto al sol toma un rosado tibio.
            c += vec3(0.35, 0.16, 0.22) * (1.0 - smoothstep(0.0, 0.18, h)) * smoothstep(1.6, 3.0, abs(daz)) * 0.5 * wd;
          }
          if (uWinter > 0.0 && night > 0.0) {
            // Navidad: los rosas se enfrían hacia el azul y una aurora boreal enorme ondula sobre el jardín: dos capas
            // de cortinas con rayos verticales que corren, borde de abajo verde intenso, turquesa en el medio y lila
            // arriba; respira despacio (a veces se enciende fuerte) y una tercera capa tenue cruza por arriba de todo.
            float lum = dot(c, vec3(0.3, 0.55, 0.15));
            c = mix(c, lum * vec3(0.72, 0.9, 1.32), 0.8 * uWinter * night * smoothstep(0.04, 0.3, h));
            // Medido desde el norte (-z): la costura del ángulo queda al sur, donde no hay aurora (al oeste se veía un corte).
            float az = atan(d.x, -d.z + 1e-5);
            float north = smoothstep(-0.55, 0.65, -d.z);
            float breathe = 0.75 + 0.25 * sin(uTime * 0.13) + 0.35 * smoothstep(0.7, 1.0, sin(uTime * 0.041 + 1.3));
            vec3 aur = vec3(0.0);
            for (int k = 0; k < 2; k++) {
              float fk = float(k);
              float ph = az * (1.6 + fk * 0.9) + uTime * (0.035 + fk * 0.02) + fk * 2.1;
              float yb = 0.17 + fk * 0.1 + 0.07 * sin(ph + sin(az * 4.0 + uTime * 0.07 + fk) * 0.8) + 0.03 * sin(az * 9.0 - uTime * 0.05);
              float dh = h - yb;
              float lower = smoothstep(-0.012, 0.01, dh);
              float rise = exp(-max(dh, 0.0) * (5.5 - fk * 1.5));
              float glow = exp(-dh * dh * 600.0);
              // Rayos: franjas verticales finitas que se mueven a lo largo de la cortina.
              float rx = az * (46.0 + fk * 20.0) + sin(az * 7.0 + uTime * 0.09) * 3.0;
              float rays = n3(vec3(rx, dh * 3.0 - uTime * 0.35, fk * 7.0));
              rays = 0.35 + 0.65 * rays * rays + 0.3 * n3(vec3(rx * 3.1, uTime * 0.6, fk));
              float fold = 0.55 + 0.45 * sin(az * 13.0 + uTime * 0.18 + fk * 3.0 + sin(az * 3.0 + uTime * 0.05) * 2.0);
              vec3 lowc = vec3(0.25, 1.0, 0.5);
              vec3 midc = vec3(0.15, 0.75, 0.85);
              vec3 topc = vec3(0.7, 0.35, 1.0);
              vec3 col = mix(lowc, midc, smoothstep(0.0, 0.07, dh));
              col = mix(col, topc, smoothstep(0.08, 0.3, dh));
              aur += col * (lower * rise * rays * fold * 0.75 + glow * 0.5) * (1.0 - fk * 0.35);
            }
            c += aur * north * night * uWinter * breathe * 0.7;
            // Una cinta tenue que cruza el cénit (se luce volando en el trineo, mirando para arriba).
            float zb = (d.z * 0.8 + d.x * 0.35 + 0.12 * sin(d.x * 5.0 + uTime * 0.05)) * 6.0;
            float zen = exp(-zb * zb) * smoothstep(0.45, 0.8, h);
            float zr = n3(vec3(d.x * 40.0, d.z * 40.0 - uTime * 0.25, 3.0));
            c += vec3(0.2, 0.85, 0.6) * zen * (0.3 + 0.7 * zr) * 0.22 * night * uWinter * breathe;
            // Halo de hielo alrededor de la luna (22°) con un borde apenas irisado.
            vec3 md = normalize(vec3(-150.0, 150.0, -300.0));
            float ma = acos(clamp(dot(d, md), -1.0, 1.0));
            float mr = (ma - 0.36) * 30.0;
            c += mix(vec3(0.75, 0.55, 0.45), vec3(0.45, 0.6, 0.95), smoothstep(0.34, 0.39, ma)) * exp(-mr * mr) * 0.16 * night * uWinter;
            c += vec3(0.5, 0.6, 0.85) * exp(-ma * ma * 18.0) * 0.18 * night * uWinter;
          }
          gl_FragColor = vec4(c, 1.0);
          // Sin composer (calidad Ahorro) el tono y el sRGB van acá; con composer, three no los agrega.
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // Estrellas que titilan.
  {
    const n = 1100;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const th = r() * Math.PI * 2;
      const ph = Math.acos(0.12 + r() * 0.88);
      pos.set([Math.sin(ph) * Math.cos(th) * 400, Math.cos(ph) * 400, Math.sin(ph) * Math.sin(th) * 400], i * 3);
      seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uFade: { value: 1 } },
      vertexShader: `attribute float seed; uniform float uTime; uniform float uFade; varying float vA; varying float vS;
        void main(){ vA = (0.45 + 0.55 * sin(uTime * (0.6 + seed * 2.4) + seed * 60.0)) * uFade;
          vA *= smoothstep(0.05, 0.35, normalize(position).y);
          vS = seed;
          // Las más grandes son destellos de cuatro puntas.
          gl_PointSize = seed > 0.93 ? 9.0 + seed * 7.0 : 1.4 + seed * seed * 2.8;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float vA; varying float vS; void main(){
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q);
          float a;
          if (vS > 0.93) {
            vec2 aq = abs(q);
            float cross = max(exp(-aq.x * 46.0 - aq.y * 5.0), exp(-aq.y * 46.0 - aq.x * 5.0));
            a = cross + exp(-d * d * 120.0);
          } else {
            if (d > 0.5) discard;
            a = (1.0 - smoothstep(0.0, 0.5, d));
          }
          vec3 gold = vec3(1.25, 1.02, 0.6);
          vec3 white = vec3(1.25, 1.2, 1.1);
          gl_FragColor = vec4(mix(white, gold, step(0.6, vS)), vA * a); }`,
    }));
    stars.renderOrder = -9;
    stars.scale.setScalar(3.8); // más allá de las montañas (si no, titilaban por delante)
    scene.add(stars);
    sky.userData.stars = stars;
  }

  // Luna.
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, transparent: true, color: new THREE.Color(1.12, 1.1, 1.05) }));
  moon.position.set(-630, 630, -1260); // detrás de todas las montañas
  moon.scale.setScalar(294);
  sky.userData.moon = moon;
  moon.renderOrder = -8;
  scene.add(moon);

  // ---------- luces generales ----------
  const hemi = new THREE.HemisphereLight('#a184d8', tier.ultra ? '#523119' : '#2c2414', 1.3);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight('#c3c4ff', 0.6);
  moonLight.position.set(-30, 50, -40);
  scene.add(moonLight);
  const warmFill = new THREE.DirectionalLight('#ff8a3d', 0.35);
  warmFill.position.set(-10, 6, -60);
  scene.add(warmFill);

  // ---------- suelo ----------
  const grassTex = grassTexture();
  grassTex.repeat.set(55, 55);
  const groundMat = new THREE.MeshLambertMaterial({ map: grassTex, color: '#cee0b8' });
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.uFrost = uFrost;
    sh.vertexShader = `varying vec3 vGroundW;\n${sh.vertexShader}`.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvGroundW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    // Donde corre el río no hay pasto: el cauce (river.js) está más abajo.
    sh.fragmentShader = `uniform float uFrost;\nvarying vec3 vGroundW;\n${sh.fragmentShader}`.replace(
      '#include <map_fragment>',
      `if (abs(vGroundW.x) < 66.0 && abs(vGroundW.z - 40.0) < 9.0) {
         float rx = vGroundW.x;
         float rz = 40.0 + sin(rx * 0.07) * 3.2 + sin(rx * 0.19 + 1.0) * 0.9;
         float rd = cos(rx * 0.07) * 0.224 + cos(rx * 0.19 + 1.0) * 0.171;
         if (abs(vGroundW.z - rz) / sqrt(1.0 + rd * rd) < ${(CREEK_HALF + 0.62).toFixed(2)}) discard;
       }
       #include <map_fragment>
       // Donde el pasto ya no llega, el suelo toma el color de la pradera vista de lejos (si no, quedaba marrón y pelado).
       if (uFrost < 0.5) {
         float gArr = smoothstep(42.0, 48.0, vGroundW.z) * (1.0 - smoothstep(56.0, 70.0, length(vGroundW.xz))); // la llegada sigue apagada
         float gFar = smoothstep(9.0, 34.0, distance(vGroundW.xz, cameraPosition.xz)) * (1.0 - gArr * 0.7);
         vec3 gA = texture2D(map, vGroundW.xz * 0.0043).rgb;
         vec3 gB = texture2D(map, vGroundW.zx * 0.031 + gA.rg * 0.4).rgb;
         float gM = max(texture2D(map, vec2(0.5), 14.0).g, 0.01); // el promedio de la baldosa: en Ultra es más oscura
         float gH = clamp(gA.g / gM - 0.5, 0.0, 1.0);
         vec3 gC = mix(vec3(0.075, 0.23, 0.052), vec3(0.27, 0.37, 0.078), gH) * mix(0.7, 1.32, clamp(gB.g / gM * 1.1 - 0.6, 0.0, 1.0));
         diffuseColor.rgb = mix(diffuseColor.rgb, gC, 0.28 + gFar * 0.64);
       }`,
    ).replace(
      '#include <dithering_fragment>',
      `float gDapple = 0.5 + 0.5 * sin(vGroundW.x * 0.23 + cos(vGroundW.z * 0.19) * 1.6) * cos(vGroundW.z * 0.21 - sin(vGroundW.x * 0.17) * 1.4);
       // Va después de la niebla: de lejos y desde el aire quedaba como escamas sobre la bruma.
       gDapple = mix(gDapple, 0.44, smoothstep(26.0, 95.0, distance(vGroundW, cameraPosition)));
       float pathGlow = 1.0 - smoothstep(1.5, 9.0, abs(vGroundW.x)) * smoothstep(28.0, 52.0, length(vGroundW.xz));
       gl_FragColor.rgb *= mix(0.92, 1.1, gDapple);
       gl_FragColor.rgb += vec3(0.07, 0.045, 0.015) * pathGlow;
       #include <dithering_fragment>`,
    );
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64), groundMat);
  groundMat.userData.snowCover = 1.0;
  groundMat.userData.snowGround = true;
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'ground';
  groundRoot.add(ground);
  walkable.push(ground);

  // Colinas lejanas y pueblito en el horizonte: acompañan al caminante para que el horizonte sea infinito.
  const horizon = new THREE.Group();
  groundRoot.add(horizon);
  {
    const seg = 96;
    const pos = [];
    const col = [];
    const near = new THREE.Color('#2a1d3c');
    const far = new THREE.Color('#41275a');
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const h = (a) => 14 + Math.sin(a * 3) * 7 + Math.sin(a * 7 + 1) * 4 + Math.sin(a * 13) * 2;
      const p = (a, rad, y) => [Math.sin(a) * rad, y, Math.cos(a) * rad];
      const quad = [p(a0, 125, -1), p(a1, 125, -1), p(a1, 195, h(a1)), p(a0, 195, h(a0))];
      for (const idx of [0, 1, 2, 0, 2, 3]) {
        pos.push(...quad[idx]);
        (idx < 2 ? near : far).toArray(col, col.length);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const hills = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    hills.name = 'colinas';
    horizon.add(hills);
    const pueblo = buildPueblo(r);
    pueblo.scale.setScalar(1.32);
    horizon.add(pueblo);
  }

  // Camino: de piedra adentro del jardín y de tierra afuera (cortado por el río y el puente).
  const pathPiece = (z0, z1, tex, color, edgeColor) => {
    const len = z1 - z0;
    tex.repeat.set(1, len / 4);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PATH_HALF * 2, len), new THREE.MeshLambertMaterial({ map: tex, color }));
    // Navidad: camino barrido (nieve en las juntas y amontonada contra los bordes).
    mesh.material.userData.snowPath = `smoothstep(0.95, 1.6, abs(vSnowW.x)) * 0.55 - 0.06`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.012, (z0 + z1) / 2);
    mesh.name = 'ground';
    groundRoot.add(mesh);
    walkable.push(mesh);
    for (const s of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, len), new THREE.MeshLambertMaterial({ color: edgeColor }));
      edge.position.set(s * (PATH_HALF + 0.05), 0.04, mesh.position.z);
      groundRoot.add(edge);
    }
  };
  pathPiece(HALL_CENTER.z + ROOM_R - 0.6, BRIDGE.z - BRIDGE.halfL + 0.25, stoneTexture(), '#ffffff', '#6d625a');
  pathPiece(BRIDGE.z + BRIDGE.halfL - 0.25, SPAWN.z + 6, stoneTexture(), '#8a7864', '#4a4038');
  // Plazoleta circular en el camino principal (luego del Puente del Arcoíris), con cantero central de piedra y flores.
  {
    const pTex = stoneTexture().clone();
    pTex.repeat.set(3.2, 3.2);
    pTex.needsUpdate = true;
    const plazaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(PLAZA.r, 56).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ map: pTex, color: '#e6d6c3' }),
    );
    plazaFloor.position.set(PLAZA.x, 0.016, PLAZA.z);
    plazaFloor.material.userData.snowPath = `smoothstep(${(PLAZA.r - 1.3).toFixed(2)}, ${PLAZA.r.toFixed(2)}, distance(vSnowW.xz, vec2(${PLAZA.x.toFixed(1)}, ${PLAZA.z.toFixed(1)}))) * 0.5 - 0.06`; // Navidad: barrida
    plazaFloor.name = 'ground';
    groundRoot.add(plazaFloor);
    walkable.push(plazaFloor);
    const outerRim = new THREE.Mesh(
      new THREE.TorusGeometry(PLAZA.r, 0.08, 8, 56).rotateX(Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: '#8a7e74' }),
    );
    outerRim.position.set(PLAZA.x, 0.03, PLAZA.z);
    groundRoot.add(outerRim);
    // Cantero redondo central con doble moldura de piedra clara (como en la plazoleta de referencia).
    const curbBase = new THREE.Mesh(
      new THREE.CylinderGeometry(PLAZA.bedR + 0.14, PLAZA.bedR + 0.22, 0.22, 44),
      new THREE.MeshLambertMaterial({ color: '#9e948c' }),
    );
    curbBase.position.set(PLAZA.x, 0.11, PLAZA.z);
    const curbTop = new THREE.Mesh(
      new THREE.TorusGeometry(PLAZA.bedR + 0.06, 0.12, 10, 44).rotateX(Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: '#bfb5ac' }),
    );
    curbTop.position.set(PLAZA.x, 0.26, PLAZA.z);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(PLAZA.bedR, PLAZA.bedR, 0.28, 40),
      new THREE.MeshLambertMaterial({ color: '#3b281e' }),
    );
    soil.position.set(PLAZA.x, 0.15, PLAZA.z);
    if (kit?.planter) {
      // Nivel Ultra: zócalo con tableros y moldura de piedra horneados (grupo 0 = zócalo, grupo 1 = moldura clara).
      const hd = new THREE.Mesh(kit.planter, [curbBase.material, curbTop.material].map((m) => Object.assign(m.clone(), { vertexColors: true })));
      hd.position.set(PLAZA.x, 0, PLAZA.z);
      groundRoot.add(hd, soil);
    } else {
      groundRoot.add(curbBase, curbTop, soil);
    }
    colliders.circles.push({ x: PLAZA.x, z: PLAZA.z, r: PLAZA.bedR + 0.24, ground: true, low: true });
    const nFl = 110;
    const pFlowers = new THREE.InstancedMesh(marigoldGeometry(0.085, '#ffffff', r), marigoldMaterial(), nFl);
    const pal = [PALETTE.cempasuchil, '#f4ede0', '#e0457b', '#9b72d6', PALETTE.amarillo, '#ff9a1f'].map((c) => new THREE.Color(c));
    const fm = new THREE.Object3D();
    for (let i = 0; i < nFl; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * (PLAZA.bedR - 0.18);
      fm.position.set(PLAZA.x + Math.cos(a) * d, 0.31 + r() * 0.1, PLAZA.z + Math.sin(a) * d);
      fm.rotation.set((r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4);
      fm.scale.setScalar(0.75 + r() * 0.65);
      fm.updateMatrix();
      pFlowers.setMatrixAt(i, fm.matrix);
      pFlowers.setColorAt(i, pal[i % pal.length]);
    }
    pFlowers.userData.seen = { tiny: 0.0016 };
    groundRoot.add(pFlowers);
  }
  // Piso de madera del salón (redondo) y de cada pasillo (tablas a lo largo).
  const floorTex = floorTexture();
  floorTex.repeat.set(10, 10); // tablas de unos 40 cm
  const deckMat = salon(new THREE.MeshLambertMaterial({ map: floorTex }), 'floor');
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(ROOM_R + 0.7, ROOM_R + 0.85, 0.16, 72), deckMat);
  deck.position.copy(HALL_CENTER).setY(0.08);
  deck.name = 'ground';
  scene.add(deck);
  walkable.push(deck);
  {
    const W = 2 * (CORRIDOR.hw + CORRIDOR.wall) + 0.1;
    const L = CORRIDOR.len + 1.6;
    // Las tablas, a lo largo del pasillo.
    const tex = floorTex.clone();
    tex.center.set(0.5, 0.5);
    tex.rotation = Math.PI / 2;
    tex.repeat.set(L / 3.2, 1.75);
    tex.needsUpdate = true;
    const mat = salon(new THREE.MeshLambertMaterial({ map: tex }), 'floor');
    deck.userData.mats = [deckMat, mat];
    for (let c = 0; c < CORRIDOR_DEG.length; c++) {
      const { u, o } = corridorFrame(c);
      const f = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, L), mat);
      // Hijo del piso del salón (así comparten sombra y color en los pisos del cielo).
      f.position.copy(o).addScaledVector(u, L / 2 - 1.2).sub(deck.position).setY(-0.006);
      f.rotation.y = Math.atan2(u.x, u.z);
      f.name = 'ground';
      deck.add(f);
      walkable.push(f);
    }
  }

  // ---------- pasto (meadow.js): una pradera tupida que te acompaña ----------
  // Dónde crece y cuánto. En invierno sólo asoma por manchones y al pie de los árboles; el resto es nieve.
  const wn = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
  const soft = (x, z) => { const i = Math.floor(x); const j = Math.floor(z); const u = x - i; const v = z - j; const a = u * u * (3 - 2 * u); const b = v * v * (3 - 2 * v); return (wn(i, j) * (1 - a) + wn(i + 1, j) * a) * (1 - b) + (wn(i, j + 1) * (1 - a) + wn(i + 1, j + 1) * a) * b; };
  const grows = (x, z, bare = false) => {
    const d = Math.hypot(x, z);
    if (nearGuard(x, z, -3)) return gladeGrow(x, z); // el claro de Fausto: verde todo el año
    if (d < GARDEN_RADIUS + 10) {
      if (onPath(x, z, 0.3) || insideHall(x, z, 0.5) || nearCreek(x, z, -0.1) || inFeature(x, z, 0.15) || onBridge(x, z, 0.4)) return 0;
    }
    if (d > GARDEN_RADIUS + 1) {
      if (inWater(x, z) || riverEdge(x, z) < 0.9 || (iceOver && iceOver(x, z)) || reserved(x, z) || openBridgeInfo(x, z)) return 0;
      const pond = openPondAt(Math.floor(x / 32), Math.floor(z / 32));
      if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r + 0.7) return 0;
      if (terrainY && terrainY(x, z) > 0.04) return 0;
    }
    if (bare) return 1;
    if (uFrost.value > 0.5) return THREE.MathUtils.smoothstep(soft(x * 0.16, z * 0.16) * 0.7 + soft(x * 0.5 + 9, z * 0.5) * 0.3, 0.52, 0.74) * 0.95;
    return 0.72 + 0.28 * soft(x * 0.21, z * 0.21);
  };
  // Lo mismo, sin el invierno: dónde puede haber una planta (o una piedra).
  const grows0 = (x, z) => grows(x, z, true) > 0;
  const meadow = createMeadow(groundRoot, { tier, ground: new THREE.Color('#4a6a3a').multiply(groundMat.color), allow: grows, lush: (x, z) => (outside(x, z) ? 0.25 : 1) });
  qualityMeshes.push({ mesh: { userData: {}, set count(v) { meadow.shown = v; } }, key: 'grass', count: meadow.count });

  // Flores entre el pasto.
  {
    const petals = [];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.CircleGeometry(0.045, 6);
      p.translate(0.05, 0, 0);
      p.rotateZ((i / 5) * Math.PI * 2);
      petals.push(p);
    }
    void petals;
    const flowers = new THREE.InstancedMesh(marigoldGeometry(0.07, '#ffffff', r), marigoldMaterial(), tier.flowers);
    const palette = [PALETTE.cempasuchil, PALETTE.naranja, PALETTE.amarillo, PALETTE.cempasuchil, '#d6246e', '#ff9a1f'].map((c) => new THREE.Color(c));
    const m = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < tier.flowers * 6 && placed < tier.flowers; i++) {
      const x = (r() - 0.5) * 2 * GARDEN_RADIUS;
      const z = (r() - 0.5) * 2 * GARDEN_RADIUS - 2;
      if (onPath(x, z, 0.3) || insideHall(x, z, 0.2) || nearCreek(x, z, 0.3) || outside(x, z) || inFeature(x, z, 0.2) || Math.hypot(x, z) > GARDEN_RADIUS - 1) continue;
      // Agrupadas en manchones.
      if (Math.sin(x * 0.35) * Math.cos(z * 0.3) < 0.15 && r() < 0.8) continue;
      m.position.set(x, 0.16 + r() * 0.2, z);
      m.rotation.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
      m.scale.setScalar(0.7 + r() * 0.8);
      m.updateMatrix();
      flowers.setMatrixAt(placed, m.matrix);
      flowers.setColorAt(placed, palette[placed % palette.length]);
      placed++;
    }
    flowers.count = placed;
    qualityMeshes.push({ mesh: flowers, key: 'flowers', count: placed });
    flowers.userData.seen = { tiny: 0.0016 };
    groundRoot.add(flowers);
  }

  // ---------- sombras de contacto ----------
  const blobs = [];
  const addBlob = (x, z, sx, sz = sx) => blobs.push([x, z, sx, sz]);

  // ---------- monte bajo (undergrowth.js): helechos, hojas anchas, flores, arbustos y piedras con musgo ----------
  const wild = createUndergrowth(groundRoot, { tier, allow: (x, z) => grows0(x, z) });
  const wr = rand(6060);

  // ---------- árboles ----------
  {
    const greens = ['#5f8a4c', '#6f9a56', '#7ea45a', '#557f49'].map((c) => new THREE.Color(c));
    const blossoms = ['#e08fae', '#eaa6bf', '#d47c9e'].map((c) => new THREE.Color(c));
    // Jacarandás en flor: copas lila.
    const jacaranda = ['#8f63d2', '#9d76dc', '#7f56c2'].map((c) => new THREE.Color(c));
    const pool = createTreePool(groundRoot, tier, 64);
    pool.begin();
    let placed = 0;
    for (let i = 0; i < 1200 && placed < 64; i++) {
      const a = r() * Math.PI * 2;
      const d = HALL_RADIUS + 5 + r() * (GARDEN_RADIUS - HALL_RADIUS + 4);
      const x = HALL_CENTER.x + Math.sin(a) * d;
      const z = HALL_CENTER.z + Math.cos(a) * d;
      if (Math.abs(x) < 5 && z > -2) continue;
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6) continue;
      if (Math.hypot(x - MEADOW.x, z - MEADOW.z) < MEADOW_R + 2.5) continue;
      if (Math.hypot(x - BRIDGE.x, z - BRIDGE.z) < 9) continue;
      if (inFeature(x, z, 2.5)) continue;
      if (Math.hypot(x, z) > GARDEN_RADIUS - 2.5 || nearCreek(x, z, 1.5)) continue;
      if (colliders.circles.some((c) => Math.hypot(c.x - x, c.z - z) < 4)) continue;
      const blossom = r() < 0.34;
      const kind = blossom ? (placed % 2 ? 1 : 0) : r() < 0.4 ? 2 : 0;
      const pal = blossom ? (placed % 2 ? jacaranda : blossoms) : greens;
      const s = 0.82 + r() * 0.5;
      pool.add(x, z, r() * Math.PI * 2, s, kind, pal[Math.floor(r() * pal.length)]);
      colliders.circles.push({ x, z, r: 0.5, ground: true });
      gardenShade(x, z, 3.7 * s, 0.5);
      addBlob(x, z, 3.4 * s);
      wild.plantTree(x, z, s, wr);
      placed++;
    }
    pool.end();
  }

  // Setos abiertos con senderos hacia el valle infinito (permiten salir a caminar sin límite en todas direcciones).
  {
    const lobes = [];
    const n = Math.round(GARDEN_RADIUS * 2.2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.02;
      // Dejamos amplios claros abiertos hacia los 8 rumbos para salir al mundo abierto.
      if (Math.cos(a * 4) > -0.15) continue;
      const rad = GARDEN_RADIUS + 1.2 + r() * 0.6;
      const k = 0.85 + r() * 0.4;
      if (nearCreek(Math.sin(a) * rad, Math.cos(a) * rad, 0.9)) continue; // nada de matas paradas en el agua
      lobes.push([Math.sin(a) * rad, 0.7 + r() * 0.2, Math.cos(a) * rad, k, k * (0.95 + r() * 0.3), k]);
    }
    if (lobes.length) {
      const mat = leafMaterial().clone();
      mat.onBeforeCompile = leafMaterial().onBeforeCompile;
      mat.customProgramCacheKey = leafMaterial().customProgramCacheKey;
      mat.color.set('#4d7340');
      const hedge = new THREE.Mesh(crownGeometry({ lobes, cards: lobes.length * (tier.ultra ? 34 : tier.bloom ? 22 : 13), size: 0.95, seed: 55, puffs: 1 }), mat);
      hedge.name = 'setos';
      groundRoot.add(hedge);
    }
  }

  // Lo que crece contra las paredes del salón, en las orillas y a los costados del camino.
  {
    const near = (x, z, d) => colliders.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + d) || LAMP_SPOTS.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 0.6);
    const pick = (list) => list[Math.floor(wr() * list.length)];
    const SIZE = { arbusto: [0.75, 0.55], piedra: [0.45, 0.6], laja: [0.5, 0.7], helecho: [0.8, 0.6], ancha: [0.8, 0.6], flor: [0.85, 0.45], nube: [0.8, 0.4] };
    const set = (x, z, kind) => { const [a, b] = SIZE[kind]; if (!near(x, z, 0.25)) wild.plant(x, z, kind, a + wr() * b, wr); };
    // Paredes: { de, hasta, hacia afuera, alto }. Van con enredadera arriba y plantas al pie.
    const walls = [];
    const wall = (x0, z0, x1, z1, nx, nz, h) => {
      walls.push({ x0, z0, x1, z1, nx, nz, h });
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (let d = 0.3; d < len; d += 0.55 + wr() * 0.5) {
        const t = d / len;
        const off = 0.95 + wr() * wr() * 1.5;
        set(x0 + (x1 - x0) * t + nx * off, z0 + (z1 - z0) * t + nz * off, pick(off < 1.4 ? ['arbusto', 'arbusto', 'helecho', 'ancha', 'arbusto', 'flor'] : ['flor', 'nube', 'helecho', 'flor', 'ancha', 'piedra', 'laja']));
      }
    };
    const ring = (deg, R) => [HALL_CENTER.x + Math.sin(THREE.MathUtils.degToRad(deg)) * R, HALL_CENTER.z + Math.cos(THREE.MathUtils.degToRad(deg)) * R];
    const OUT = 0.17; // medio espesor del muro
    for (const [a0, a1] of ROOM_ARCS) {
      if (LIFT_ARCS.some((l) => l && l[0] === a0)) continue;
      const n = Math.max(1, Math.ceil((a1 - a0) / 9));
      for (let k = 0; k < n; k++) {
        const ta = a0 + ((a1 - a0) * k) / n;
        const tb = a0 + ((a1 - a0) * (k + 1)) / n;
        const [x0, z0] = ring(ta, ROOM_R + OUT);
        const [x1, z1] = ring(tb, ROOM_R + OUT);
        const [nx, nz] = ring((ta + tb) / 2, 1);
        wall(x0, z0, x1, z1, nx - HALL_CENTER.x, nz - HALL_CENTER.z, ROOM_WALL_H);
      }
    }
    CORRIDOR_DEG.forEach((_, c) => {
      const { u, v, o } = corridorFrame(c);
      const w = CORRIDOR.hw + CORRIDOR.wall + 0.02;
      const L = CORRIDOR.len + 0.32;
      for (const s of [-1, 1]) wall(o.x + v.x * w * s + u.x * 1.4, o.z + v.z * w * s + u.z * 1.4, o.x + v.x * w * s + u.x * L, o.z + v.z * w * s + u.z * L, v.x * s, v.z * s, CORRIDOR.h);
      wall(o.x + u.x * L - v.x * w, o.z + u.z * L - v.z * w, o.x + u.x * L + v.x * w, o.z + u.z * L + v.z * w, u.x, u.z, CORRIDOR.h);
    });
    createIvy(groundRoot, { tier, walls });
    // Las dos orillas del río: matas grandes, piedras y flores, en grupos.
    for (const side of [-1, 1]) {
      for (let x = -54; x < 54; x += 0.62 + wr() * 0.9) {
        if (Math.abs(x) < 3.4) continue;
        const clump = 0.5 + 0.5 * Math.sin(x * 0.55 + side * 2.1) * Math.cos(x * 0.21);
        if (wr() > 0.25 + clump * 0.75) continue;
        const off = CREEK_HALF + 0.35 + wr() * wr() * 2.2;
        set(x, creekZ(x) + side * off, pick(off < CREEK_HALF + 0.8 ? ['ancha', 'laja', 'ancha', 'piedra', 'helecho'] : ['helecho', 'nube', 'flor', 'ancha', 'piedra', 'arbusto']));
      }
    }
    // El estanque, los canteros y el pie de la plazoleta.
    const around = (cx, cz, R, step, list) => { for (let a = wr(); a < 6.28; a += step / R) { const d = R + wr() * 0.6; set(cx + Math.sin(a) * d, cz + Math.cos(a) * d, pick(list)); } };
    around(POND.x, POND.z, POND.r + 0.75, 0.75, ['ancha', 'helecho', 'ancha', 'piedra', 'flor', 'nube']);
    around(PLAZA.x, PLAZA.z, PLAZA.r + 0.75, 0.95, ['flor', 'nube', 'helecho', 'flor', 'ancha']);
    // El camino: matitas de flores a los costados, por tramos, y alguna piedra. Nada alto: se tiene que ver venir a la gente.
    for (const side of [-1, 1]) for (let z = PATH_START + 1; z < SPAWN.z + 5; z += 0.5 + wr() * 0.8) {
      if (Math.sin(z * 0.8 + side * 1.4) < -0.25) continue;
      set(side * (PATH_HALF + 0.62 + wr() * wr() * 1.5), z, pick(['flor', 'flor', 'nube', 'helecho', 'ancha', 'laja']));
    }
    // Y rinconcitos sueltos por el pasto.
    for (let i = 0; i < 46; i++) {
      const a = wr() * 6.28;
      const d = 14 + Math.sqrt(wr()) * (GARDEN_RADIUS - 16);
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      if (Math.hypot(x - MEADOW.x, z - MEADOW.z) < MEADOW_R - 1) continue;
      for (let k = 0; k < 5; k++) set(x + (wr() - 0.5) * 2.2, z + (wr() - 0.5) * 2.2, pick(['piedra', 'helecho', 'flor', 'nube', 'arbusto', 'laja', 'ancha']));
    }
  }

  // ---------- faroles ----------
  const poleMat = new THREE.MeshLambertMaterial({ color: '#1d1a1c' });
  const glassMat = lampGlass();
  const lampSpots = LAMP_SPOTS;
  const lampParts = [];
  const hallLampParts = [];
  const lampKitMat = kit?.street_lamp ? Object.assign(poleMat.clone(), { vertexColors: true }) : null;
  const PATH_LAMPS = 6;
  const lightOrder = [7, 6, 2, 3, 0, 8, 9, 4, 1, 5]; // prioridad de luces reales (primero las del salón y plazoleta)
  lampSpots.forEach(([x, z], i) => {
    if (lampKitMat) {
      const hd = new THREE.Mesh(kit.street_lamp, lampKitMat);
      hd.position.set(x, 0, z);
      (i < PATH_LAMPS ? groundRoot : scene).add(hd);
    }
    const base = new THREE.CylinderGeometry(0.16, 0.2, 0.35, 8);
    base.translate(x, 0.17, z);
    const pole = new THREE.CylinderGeometry(0.045, 0.06, 2.8, 8);
    pole.translate(x, 1.7, z);
    const cap = new THREE.ConeGeometry(0.26, 0.22, 4);
    cap.rotateY(Math.PI / 4);
    cap.translate(x, 3.55, z);
    const collar = new THREE.CylinderGeometry(0.12, 0.08, 0.1, 8);
    collar.translate(x, 3.06, z);
    if (!lampKitMat) (i < PATH_LAMPS ? lampParts : hallLampParts).push(base, pole, cap, collar);
    const into = i < PATH_LAMPS ? groundRoot : scene;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), glassMat);
    glass.position.set(x, 3.27, z);
    into.add(glass);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb066', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: tier.bloom ? 0.42 : 0.7 }));
    glow.scale.setScalar(2.1);
    glow.position.set(x, 3.27, z);
    into.add(glow);
    colliders.circles.push({ x, z, r: 0.25, ground: i < PATH_LAMPS });
    gardenLamp(x, 3.27, z, i < PATH_LAMPS ? 1.5 : 1.1);
    addBlob(x, z, 0.9);
    const rank = lightOrder.indexOf(i);
    if (rank >= 0 && rank < tier.lights) {
      const l = new THREE.PointLight('#ffb36b', 5, 11, 1.7);
      l.position.set(x, 3.0, z);
      qualityLights.push({ light: l, rank });
      into.add(l);
    }
  });
  // Charcos de luz cálida al pie de cada farol, en todos los niveles (un dibujo por grupo).
  if (!tier.ultra) {
    groundRoot.add(floorGlowMesh(lampSpots.slice(0, PATH_LAMPS).map(([x, z]) => [x, z, 3.27, false])));
    scene.add(floorGlowMesh(lampSpots.slice(PATH_LAMPS).map(([x, z]) => [x, z, 3.27, false]), 0.19));
  }
  if (tier.ultra) {
    // Charcos de luz y estelas de reflejo: los del camino van con el suelo exterior, los del salón quedan siempre.
    groundRoot.add(floorGlowMesh(lampSpots.slice(0, PATH_LAMPS).map(([x, z]) => [x, z, 3.27, false])));
    scene.add(floorGlowMesh(lampSpots.slice(PATH_LAMPS).map(([x, z]) => [x, z, 3.27, true]), 0.19));
    for (const [x, z] of lampSpots.slice(PATH_LAMPS)) scene.add(lampBeam(x, z, 0.16));
    for (const [x, z] of lampSpots.slice(0, PATH_LAMPS)) groundRoot.add(lampBeam(x, z, 0));
  }
  if (!lampKitMat) {
    groundRoot.add(new THREE.Mesh(mergeGeometries(lampParts.map((g) => g.toNonIndexed())), poleMat));
    scene.add(new THREE.Mesh(mergeGeometries(hallLampParts.map((g) => g.toNonIndexed())), poleMat));
  }

  // Balizas a los lados del camino.
  {
    const posts = [];
    for (let z = PATH_START; z < SPAWN.z + 4; z += 3.2) {
      for (const s of [-1, 1]) {
        const x = s * (PATH_HALF + 0.35);
        const zz = z + (s > 0 ? 1.6 : 0);
        if (Math.abs(zz - BRIDGE.z) < BRIDGE.halfL + 1.4 || Math.hypot(x - PLAZA.x, zz - PLAZA.z) < PLAZA.r + 0.6) continue;
        const g = new THREE.CylinderGeometry(0.06, 0.07, 0.42, 8);
        g.translate(x, 0.21, zz);
        posts.push(g);
      }
    }
    groundRoot.add(new THREE.Mesh(mergeGeometries(posts.map((g) => g.toNonIndexed())), poleMat));
    const tops = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.92, 0.3) }), posts.length);
    const m = new THREE.Object3D();
    let i = 0;
    for (let z = PATH_START; z < SPAWN.z + 4; z += 3.2) {
      for (const s of [-1, 1]) {
        const x = s * (PATH_HALF + 0.35);
        const zz = z + (s > 0 ? 1.6 : 0);
        if (Math.abs(zz - BRIDGE.z) < BRIDGE.halfL + 1.4 || Math.hypot(x - PLAZA.x, zz - PLAZA.z) < PLAZA.r + 0.6) continue;
        m.position.set(x, 0.46, zz);
        m.updateMatrix();
        tops.setMatrixAt(i++, m.matrix);
      }
    }
    tops.count = i;
    groundRoot.add(tops);
  }

  // ---------- bancos (en la plazoleta alrededor del cantero y a lo largo del camino) ----------
  {
    const parts = [];
    const metal = [];
    const benchSpots = [
      // Banquitos en la plazoleta circular (como en la imagen de referencia).
      [-1.05, PLAZA.z + 3.25, 0],
      [3.85, PLAZA.z - 0.2, -Math.PI / 2],
      [-3.85, PLAZA.z - 0.2, Math.PI / 2],
      // Banquitos a los costados del camino antes y después de la plazoleta.
      [-3.1, 30.2, Math.PI / 2],
      [3.1, 29.8, -Math.PI / 2],
      [3.2, 12.2, -Math.PI / 2],
    ];
    const benchKit = kit?.bench ? (() => {
      const wood = woodTexture('#7a4f33').clone();
      wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
      wood.needsUpdate = true;
      return [new THREE.MeshLambertMaterial({ map: wood, vertexColors: true }), Object.assign(poleMat.clone(), { vertexColors: true })];
    })() : null;
    for (const [x, z, rot] of benchSpots) {
      const tr = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z);
      if (benchKit) {
        const hd = new THREE.Mesh(kit.bench, benchKit);
        hd.position.set(x, 0, z);
        hd.rotation.y = rot;
        groundRoot.add(hd);
        colliders.circles.push({ x, z, r: 0.85, ground: true, low: true });
        addBlob(x, z, 2.2, 1.2);
        continue;
      }
      for (let s = 0; s < 4; s++) {
        const slat = new THREE.BoxGeometry(1.8, 0.04, 0.1);
        slat.translate(0, 0.48, -0.18 + s * 0.12);
        parts.push(slat.applyMatrix4(tr));
      }
      for (let s = 0; s < 3; s++) {
        const slat = new THREE.BoxGeometry(1.8, 0.09, 0.03);
        slat.rotateX(-0.15);
        slat.translate(0, 0.66 + s * 0.13, -0.27 - s * 0.02);
        parts.push(slat.applyMatrix4(tr));
      }
      for (const lx of [-0.8, 0.8]) {
        const leg = new THREE.BoxGeometry(0.05, 0.5, 0.48);
        leg.translate(lx, 0.25, -0.05);
        metal.push(leg.applyMatrix4(tr));
        const back = new THREE.BoxGeometry(0.05, 0.45, 0.05);
        back.translate(lx, 0.72, -0.29);
        metal.push(back.applyMatrix4(tr));
      }
      colliders.circles.push({ x, z, r: 0.85, ground: true, low: true });
      addBlob(x, z, 2.2, 1.2);
    }
    if (parts.length) {
      groundRoot.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ map: woodTexture('#7a4f33') })));
      groundRoot.add(new THREE.Mesh(mergeGeometries(metal), poleMat));
    }
  }

  // ---------- luciérnagas ----------
  {
    const n = tier.fireflies;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = 2 + Math.sqrt(r()) * GARDEN_RADIUS * 0.85;
      pos.set([Math.sin(a) * d, 0.4 + r() * 4, Math.cos(a) * d - 4], i * 3);
      seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const flies = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uScale: { value: 1 } },
      vertexShader: `attribute float seed; uniform float uTime; uniform float uScale; varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime * (0.25 + seed * 0.3) + seed * 40.0;
          p.x += sin(t) * 1.4 + sin(t * 2.3) * 0.3;
          p.y += sin(t * 1.7 + seed * 8.0) * 0.5;
          p.z += cos(t * 0.8) * 1.4;
          vA = pow(0.5 + 0.5 * sin(uTime * (1.2 + seed * 1.8) + seed * 30.0), 2.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          vA *= smoothstep(0.6, 2.5, dist);
          gl_PointSize = clamp(uScale * (0.05 + seed * 0.035) / max(dist, 0.1), 1.0, 26.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
          float g = (1.0 - smoothstep(0.0, 0.5, d)); g *= g; gl_FragColor = vec4(vec3(1.0, 0.68, 0.25) * 1.9, g * vA); }`,
    }));
    flies.frustumCulled = false;
    scene.add(flies);
    sky.userData.flies = flies;
    const resize = () => { flies.material.uniforms.uScale.value = innerHeight * Math.min(devicePixelRatio, 2); };
    resize();
    addEventListener('resize', resize);
  }

  // Sombras de contacto (todas en un solo dibujo).
  {
    const mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }),
      blobs.length + 40,
    );
    const m = new THREE.Object3D();
    blobs.forEach(([x, z, sx, sz], i) => {
      m.position.set(x, 0.02, z);
      m.scale.set(sx, 1, sz);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
    });
    mesh.count = blobs.length;
    mesh.renderOrder = 1;
    groundRoot.add(mesh);
  }

  const fog = scene.fog;
  // ---------- el ahuehuete: un árbol enorme y viejo, con la copa que cae ----------
  {
    const AX = -24;
    const AZ = 8;
    const tree = ahuehuete(tier);
    tree.position.set(AX, 0, AZ);
    groundRoot.add(tree);
    colliders.circles.push({ x: AX, z: AZ, r: 1.3, ground: true });
    gardenShade(AX, AZ, 7.5, 0.55);
    // Farolitos colgando de las ramas (el ahuehuete se ve desde lejos de noche).
    const TINTS = [[2.2, 0.9, 1.3], [2.2, 1.3, 0.5], [0.8, 1.8, 1.6], [2.2, 1.7, 0.6], [1.3, 0.9, 2.0]];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const d = 2.6 + (i % 2) * 1.1;
      const hang = new THREE.Group();
      hang.position.set(AX + Math.cos(a) * d, 5.3 - (i % 3) * 0.5, AZ + Math.sin(a) * d);
      const l = paperLantern({ scale: 1.6, tint: TINTS[i % TINTS.length], glow: 1.8, cord: 0.95 });
      l.position.y = -0.95;
      hang.add(l);
      groundRoot.add(hang);
      animated.push((t) => { hang.rotation.z = Math.sin(t * 0.8 + i) * 0.05; flickerLantern(l, t); });
    }
  }

  // ---------- caminitos de piedras hasta los canteros y el estanque ----------
  {
    const stones = [];
    const trail = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.floor(len / 0.75);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const g = new THREE.CylinderGeometry(0.28 + r() * 0.08, 0.3 + r() * 0.08, 0.06, 7);
        g.scale(1 + r() * 0.25, 1, 0.8 + r() * 0.2);
        g.rotateY(r() * 3);
        g.translate(ax + (bx - ax) * t + (r() - 0.5) * 0.18, 0.03, az + (bz - az) * t + (r() - 0.5) * 0.18);
        stones.push(g.toNonIndexed());
      }
    };
    trail(-PATH_HALF, 27.3, -6.8 + 1.9, 27.2);
    trail(-6.8 - 1.9, 27.4, POND.x + POND.r + 0.5, POND.z);
    trail(PATH_HALF, 31.2, 6.6 - 1.8, 31.4);
    trail(6.6 + 1.8, 31.9, 11.5 - 1.6, 33.1);
    trail(PATH_HALF, 13.0, 7.2 - 2.0, 12.8);
    trail(-PATH_HALF, 19.5, -14.5 + 1.9, 21.4);
    const geo = mergeGeometries(stones.map((g) => { g.deleteAttribute('uv'); return g; }));
    const trailMat = new THREE.MeshLambertMaterial({ color: '#9a8f8a', flatShading: true });
    trailMat.userData.snowCover = 0.34; // pisadas y barridas: asoman de la nieve
    groundRoot.add(new THREE.Mesh(geo, trailMat));
  }

  // ---------- canteros y estanque ----------
  {
    // Las mismas piedras gastadas y con musgo del monte bajo, en cinco formas.
    const rr = rand(4242);
    const ROCKS = Array.from({ length: 5 }, () => rockGeometry(rr, 0.8, tier.ultra ? 2 : 1));
    const soilMat = new THREE.MeshLambertMaterial({ color: '#3a2a20', emissive: '#120a06' });
    const stoneRing = (cx, cz, rad, n, size) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.1;
        const s = size * 2.1 * (0.8 + r() * 0.5);
        const g = ROCKS[i % 5].clone().rotateY(i * 1.9);
        g.scale(s * 1.25, s * (0.85 + r() * 0.35), s);
        g.rotateY(-a - (r() - 0.5) * 0.5);
        g.translate(cx + Math.cos(a) * rad, -size * 0.15, cz + Math.sin(a) * rad);
        parts.push(g);
      }
      return parts;
    };
    // Canteros: tierra un poquito levantada, borde de piedras y flores bien tupidas.
    const stones = [];
    const bedFlowers = [];
    const pal = [PALETTE.cempasuchil, PALETTE.naranja, '#e0457b', '#f4ede0', '#8b4fc7', PALETTE.amarillo].map((c) => new THREE.Color(c));
    for (const [bx, bz, br] of BEDS) {
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(br, br + 0.08, 0.2, 24), soilMat);
      soil.position.set(bx, 0.1, bz);
      groundRoot.add(soil);
      stones.push(...stoneRing(bx, bz, br + 0.08, Math.round(br * 14), 0.11));
      const n = Math.round(br * br * 44);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * (br - 0.15);
        bedFlowers.push([bx + Math.cos(a) * d, 0.24 + r() * 0.16 + (1 - d / br) * 0.18, bz + Math.sin(a) * d, i]);
      }
      colliders.circles.push({ x: bx, z: bz, r: br + 0.15, ground: true, low: true });
    }
    // Una alfombra de hojas abajo de las flores (antes se veía la tierra pelada).
    const bedMat = leafMaterial().clone();
    bedMat.onBeforeCompile = leafMaterial().onBeforeCompile;
    bedMat.customProgramCacheKey = leafMaterial().customProgramCacheKey;
    bedMat.color.set('#5d8a48');
    const bedLeaves = new THREE.Mesh(crownGeometry({ lobes: BEDS.map(([bx, bz, br]) => [bx, 0.16, bz, br * 1.02, 0.24, br * 1.02]), cards: BEDS.reduce((k, [, , br]) => k + br * br * (tier.bloom ? 60 : 34), 0), size: 0.42, seed: 91, core: 0 }), bedMat);
    bedLeaves.name = 'canteros';
    groundRoot.add(bedLeaves);
    const fm = new THREE.InstancedMesh(marigoldGeometry(0.1, '#ffffff', r), marigoldMaterial(), bedFlowers.length);
    const m = new THREE.Object3D();
    bedFlowers.forEach(([x, y, z, i], k) => {
      m.position.set(x, y, z);
      m.rotation.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
      m.scale.setScalar(0.8 + r() * 0.7);
      m.updateMatrix();
      fm.setMatrixAt(k, m.matrix);
      fm.setColorAt(k, pal[(((i + Math.floor(x * 3)) % pal.length) + pal.length) % pal.length]);
    });
    fm.userData.seen = { tiny: 0.0016 };
    groundRoot.add(fm);
    // Estanque: agua oscura que brilla con la luna, borde de piedras, nenúfares y juncos.
    stones.push(...stoneRing(POND.x, POND.z, POND.r + 0.1, 30, 0.16));
    groundRoot.add(new THREE.Mesh(mergeGeometries(stones), mossRock()));
    const pondWater = new THREE.Mesh(new THREE.CircleGeometry(POND.r, tier.ultra ? 64 : 40).rotateX(-Math.PI / 2), pondMaterial());
    wantsMirror(pondWater);
    pondWater.position.set(POND.x, 0.04, POND.z);
    groundRoot.add(pondWater);
    const pads = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + r() * (POND.r - 1.1);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.28 + r() * 0.12, 14, 0.4, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#3f6b35', emissive: '#0f2410', side: THREE.DoubleSide }));
      pad.position.set(POND.x + Math.cos(a) * d, 0.06, POND.z + Math.sin(a) * d);
      pad.rotation.y = r() * 6;
      pads.add(pad);
      if (i % 2 === 0) {
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.1, 6, 1, true).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color: '#f7b6cf', emissive: '#6a2440', side: THREE.DoubleSide }));
        fl.position.copy(pad.position).add(new THREE.Vector3(0, 0.07, 0));
        pads.add(fl);
      }
    }
    groundRoot.add(pads);
    animated.push((t) => { pads.children.forEach((p, i) => { p.position.y = 0.06 + Math.sin(t * 1.1 + i) * 0.006 + (p.geometry.type === 'ConeGeometry' ? 0.07 : 0); }); });
    {
      const blades = [];
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2;
        const d = POND.r + 0.15 + r() * 0.4;
        const h = 0.5 + r() * 0.8;
        const b = new THREE.ConeGeometry(0.02, h, 3);
        b.translate(0, h / 2, 0);
        b.rotateZ((r() - 0.5) * 0.4);
        b.translate(POND.x + Math.cos(a) * d, 0, POND.z + Math.sin(a) * d);
        blades.push(b.toNonIndexed());
      }
      groundRoot.add(new THREE.Mesh(mergeGeometries(blades), new THREE.MeshLambertMaterial({ color: '#46613a', emissive: '#14200e' })));
    }
  }

  // ---------- mundo abierto infinito (celdas procedurales con pools de InstancedMesh: 0 memoria extra) ----------
  let updateOpen = () => {};
  {
    colliders.openCircles = [];
    const CHUNK = 32;
    const RAD = 2; // ventana activa de 5x5 celdas (160x160 m) alrededor de tu personaje
    const MAX_TREES = 130;
    const MAX_FLOWERS = 650;
    const MAX_STONES = 220;
    const MAX_LAMPS = 32;

    const openTrees = createTreePool(groundRoot, tier, MAX_TREES);

    const openFlowers = new THREE.InstancedMesh(marigoldGeometry(0.08, '#ffffff', rand(77)), marigoldMaterial(), MAX_FLOWERS);
    openFlowers.frustumCulled = false;
    openFlowers.userData.seen = { tiny: 0.0016 };

    const water = createOpenWater(groundRoot, { tier, fog: scene.fog, moon: new THREE.Vector3(-150, 150, -300), uTime, uFrost, dry: (x, z) => !!iceOver && iceOver(x, z) });

    const openStones = new THREE.InstancedMesh(rockGeometry(rand(88), 0.6, tier.ultra ? 2 : 1).scale(0.66, 0.62, 0.6), mossRock(), MAX_STONES);
    openStones.frustumCulled = false;
    openStones.userData.seen = { tiny: 0.0016 };

    // Pétalos en flor (jacarandá lila, cerezo rosado y cempasúchil dorado) que caen suavemente alrededor tuyo.
    const PETAL_N = 220;
    const petalPos = new Float32Array(PETAL_N * 3);
    const petalCol = new Float32Array(PETAL_N * 3);
    const petalSeed = new Float32Array(PETAL_N);
    const petalPalette = [new THREE.Color('#c8a2ff'), new THREE.Color('#ffb5d8'), new THREE.Color('#ffbe45')];
    for (let i = 0; i < PETAL_N; i++) {
      const a = r() * Math.PI * 2;
      const d = 1.5 + Math.sqrt(r()) * 34;
      petalPos.set([Math.sin(a) * d, r() * 4.6, Math.cos(a) * d], i * 3);
      petalPalette[i % 3].toArray(petalCol, i * 3);
      petalSeed[i] = r();
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
    petalGeo.setAttribute('aCol', new THREE.BufferAttribute(petalCol, 3));
    petalGeo.setAttribute('aSeed', new THREE.BufferAttribute(petalSeed, 1));
    const blossomPetals = new THREE.Points(petalGeo, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime },
      vertexShader: `attribute vec3 aCol; attribute float aSeed; uniform float uTime; varying vec3 vC; varying float vA;
        void main(){
          vC = aCol;
          vec3 p = position;
          float fall = fract((p.y / 4.6) - uTime * (0.065 + aSeed * 0.045));
          p.y = 0.2 + fall * 4.4;
          float sw = uTime * (0.9 + aSeed * 0.6) + aSeed * 30.0;
          p.x += sin(sw) * 0.65;
          p.z += cos(sw * 0.85) * 0.65;
          vA = smoothstep(0.0, 0.15, fall) * (1.0 - smoothstep(0.82, 1.0, fall)) * 0.78;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(32.0 / max(-mv.z, 0.5), 1.5, 9.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(vec2(uv.x * 1.35, uv.y));
          float a = (1.0 - smoothstep(0.15, 0.5, d)) * vA;
          gl_FragColor = vec4(vC * 1.35, a);
        }`,
    }));
    blossomPetals.frustumCulled = false;
    groundRoot.add(blossomPetals);

    // Faroles de camino junto a las lagunitas y claros.
    const lampUnitGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.15, 0.19, 0.32, 8).translate(0, 0.16, 0),
      new THREE.CylinderGeometry(0.045, 0.06, 2.7, 8).translate(0, 1.65, 0),
      new THREE.ConeGeometry(0.25, 0.22, 4).rotateY(Math.PI / 4).translate(0, 3.45, 0),
    ].map((g) => g.toNonIndexed()));
    const openLamps = new THREE.InstancedMesh(lampUnitGeo, poleMat, MAX_LAMPS);
    const openLampHeads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.32, 0.24).translate(0, 3.18, 0), glassMat, MAX_LAMPS);
    openLamps.frustumCulled = false;
    openLampHeads.frustumCulled = false;

    // Puentes rústicos de madera sobre los arroyos y fogatas de descanso en los claros.
    const MAX_BRIDGES = 16;
    const bridgeParts = [];
    for (let i = 0; i < 11; i++) {
      const k = i / 10;
      const x = (k - 0.5) * 5.8;
      const y = Math.sin(k * Math.PI) * 0.42 + 0.08;
      bridgeParts.push(new THREE.BoxGeometry(0.46, 0.08, 2.1).translate(x, y, 0));
    }
    for (const sz of [-0.96, 0.96]) {
      for (const sx of [-2.6, 0, 2.6]) {
        const k = (sx + 2.9) / 5.8;
        const y = Math.sin(k * Math.PI) * 0.42 + 0.42;
        bridgeParts.push(new THREE.BoxGeometry(0.1, 0.65, 0.1).translate(sx, y, sz));
      }
      bridgeParts.push(new THREE.BoxGeometry(5.6, 0.07, 0.07).translate(0, 0.68, sz));
    }
    const openBridges = new THREE.InstancedMesh(
      mergeGeometries(bridgeParts.map((g) => g.toNonIndexed())),
      new THREE.MeshLambertMaterial({ map: woodTexture('#6e472b'), emissive: '#1a0e06' }),
      MAX_BRIDGES,
    );
    openBridges.frustumCulled = false;

    const MAX_CAMPS = 16;
    const campWoodGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.18, 0.2, 1.9, 8).rotateZ(Math.PI / 2).translate(0, 0.18, 1.45),
      new THREE.CylinderGeometry(0.18, 0.2, 1.9, 8).rotateZ(Math.PI / 2).rotateY(0.5).translate(-1.2, 0.18, -0.9),
      new THREE.CylinderGeometry(0.07, 0.09, 0.7, 6).rotateZ(0.9).translate(0, 0.15, 0),
      new THREE.CylinderGeometry(0.07, 0.09, 0.7, 6).rotateZ(-0.9).rotateY(1.1).translate(0, 0.15, 0),
    ].map((g) => g.toNonIndexed()));
    const openCamps = new THREE.InstancedMesh(campWoodGeo, new THREE.MeshLambertMaterial({ color: '#5c3a22', emissive: '#1c0e06', flatShading: true }), MAX_CAMPS);
    const fireCoreGeo = mergeGeometries([
      new THREE.ConeGeometry(0.24, 0.55, 7).translate(0, 0.32, 0),
      new THREE.ConeGeometry(0.16, 0.42, 6).translate(0.08, 0.26, 0.06),
      new THREE.ConeGeometry(0.16, 0.42, 6).translate(-0.08, 0.26, -0.05),
    ].map((g) => g.toNonIndexed()));
    const openFires = new THREE.InstancedMesh(fireCoreGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 0.85, 0.2) }), MAX_CAMPS);
    openCamps.frustumCulled = false;
    openFires.frustumCulled = false;

    groundRoot.add(openFlowers, openStones, openLamps, openLampHeads, openBridges, openCamps, openFires);

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const crownCols = ['#5f8a4c', '#6f9a56', '#7ea45a', '#8f63d2', '#9d76dc', '#e08fae', '#eaa6bf'].map((c) => new THREE.Color(c));
    const flowerCols = [PALETTE.cempasuchil, PALETTE.naranja, PALETTE.amarillo, '#d6246e', '#ff9a1f'].map((c) => new THREE.Color(c));
    let curCx = null;
    let curCz = null;

    const gfCache = new Map();
    openFlowers.setColorAt(0, colTmp);
    function growCell(cx, cz, x0, z0, cr) {
      const out = { fn: 0, fm: new Float32Array(26 * 16), fc: new Float32Array(26 * 3) };
      // Manchones de cempasúchil silvestre.
      const fxCenter = x0 + CHUNK * (0.25 + cr() * 0.5);
      const fzCenter = z0 + CHUNK * (0.25 + cr() * 0.5);
      for (let f = 0; f < 26; f++) {
        const a = cr() * Math.PI * 2;
        const d = Math.sqrt(cr()) * 5.5;
        const fx = fxCenter + Math.cos(a) * d;
        const fz = fzCenter + Math.sin(a) * d;
        if (Math.hypot(fx, fz) < GARDEN_RADIUS + 1 || inWater(fx, fz) || reserved(fx, fz)) continue;
        dummy.position.set(fx, 0.18 + cr() * 0.18, fz);
        dummy.rotation.set((cr() - 0.5) * 0.4, cr() * 6, (cr() - 0.5) * 0.4);
        dummy.scale.setScalar(0.75 + cr() * 0.75);
        dummy.updateMatrix();
        dummy.matrix.toArray(out.fm, out.fn * 16);
        flowerCols[(f + Math.abs(cx + cz)) % flowerCols.length].toArray(out.fc, out.fn++ * 3);
      }
      return out;
    }
    const growing = [];
    function rebuildOpenChunks(cx0, cz0, spread = false) {
      growing.length = 0;
      if (gfCache.size > 160) gfCache.clear();
      let nT = 0;
      openTrees.begin();
      wild.begin(cx0 * CHUNK, cz0 * CHUNK);
      let nF = 0;
      let nS = 0;
      let nL = 0;
      let nB = 0;
      let nCp = 0;
      colliders.openCircles.length = 0;

      // Arroyos continuos y puentes rústicos dentro de la ventana de 160x160 m.
      const minX = (cx0 - RAD) * CHUNK;
      const maxX = (cx0 + RAD + 1) * CHUNK;
      const minZ = (cz0 - RAD) * CHUNK;
      const maxZ = (cz0 + RAD + 1) * CHUNK;
      for (let kz = Math.floor(minZ / 64) * 64 + 16; kz <= maxZ && nB < MAX_BRIDGES; kz += 64) {
        if (Math.abs(kz) > BRIDGE_S) continue;
        const sx = openStreamX(kz);
        if (sx >= minX - 4 && sx <= maxX + 4 && Math.hypot(sx, kz) > GARDEN_RADIUS + 4) {
          dummy.position.set(sx, 0, kz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          openBridges.setMatrixAt(nB++, dummy.matrix);
        }
      }
      for (let kx = Math.floor(minX / 64) * 64 + 16; kx <= maxX && nB < MAX_BRIDGES; kx += 64) {
        if (Math.abs(kx) > BRIDGE_S) continue;
        const sz = openStreamZ(kx);
        if (sz >= minZ - 4 && sz <= maxZ + 4 && Math.hypot(kx, sz) > GARDEN_RADIUS + 4) {
          dummy.position.set(kx, 0, sz);
          dummy.rotation.set(0, Math.PI / 2, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          openBridges.setMatrixAt(nB++, dummy.matrix);
        }
      }
      for (let dx = -RAD; dx <= RAD; dx++) {
        for (let dz = -RAD; dz <= RAD; dz++) {
          const cx = cx0 + dx;
          const cz = cz0 + dz;
          const x0 = cx * CHUNK;
          const z0 = cz * CHUNK;
          if (Math.hypot(x0 + CHUNK * 0.5, z0 + CHUNK * 0.5) < GARDEN_RADIUS - 8) continue;
          const cr = rand(((cx * 73856093) ^ (cz * 19349663) ^ 0x9e3779b9) >>> 0);

          // Lagunita oasis de la celda (si tiene).
          let pond = openPondAt(cx, cz);
          if (pond && iceOver && iceOver(pond.x, pond.z)) pond = null; // quedó abajo de un lago helado
          if (pond) {
            for (let s = 0; s < 10 && nS < MAX_STONES; s++) {
              const a = (s / 10) * Math.PI * 2 + cr() * 0.3;
              dummy.position.set(pond.x + Math.cos(a) * (pond.r + 0.15), 0.08, pond.z + Math.sin(a) * (pond.r + 0.15));
              dummy.rotation.set(0, a, 0);
              dummy.scale.setScalar(0.8 + cr() * 0.6);
              dummy.updateMatrix();
              openStones.setMatrixAt(nS++, dummy.matrix);
            }
            if (nL < MAX_LAMPS) {
              const lx = pond.x + pond.r + 1.1;
              const lz = pond.z + 0.4;
              dummy.position.set(lx, 0, lz);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.setScalar(1);
              dummy.updateMatrix();
              openLamps.setMatrixAt(nL, dummy.matrix);
              openLampHeads.setMatrixAt(nL, dummy.matrix);
              nL++;
              colliders.openCircles.push({ x: lx, z: lz, r: 0.25 });
            }
          } else if (((cx + cz) & 1) === 0 && nL < MAX_LAMPS) {
            // Un farolito de sendero en claros del valle.
            const lx = x0 + CHUNK * (0.35 + cr() * 0.3);
            const lz = z0 + CHUNK * (0.35 + cr() * 0.3);
            const wild = iceOver && Math.hypot(lx, lz) > 230 && cr() < 0.75; // lejos, en la nieve, casi no hay faroles
            if (!wild && Math.hypot(lx, lz) > GARDEN_RADIUS + 6 && !inWater(lx, lz) && !reserved(lx, lz) && !reserved(lx + 1.8, lz + 1.2)) {
              dummy.position.set(lx, 0, lz);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.setScalar(1);
              dummy.updateMatrix();
              openLamps.setMatrixAt(nL, dummy.matrix);
              openLampHeads.setMatrixAt(nL, dummy.matrix);
              nL++;
              colliders.openCircles.push({ x: lx, z: lz, r: 0.25 });
              // Fogata / altar de descanso junto al farol del claro.
              if (nCp < MAX_CAMPS && ((cx ^ cz) & 1) === 0 && !inWater(lx + 1.8, lz + 1.2)) {
                dummy.position.set(lx + 1.8, 0, lz + 1.2);
                dummy.rotation.set(0, cr() * Math.PI * 2, 0);
                dummy.scale.setScalar(1);
                dummy.updateMatrix();
                openCamps.setMatrixAt(nCp, dummy.matrix);
                openFires.setMatrixAt(nCp, dummy.matrix);
                nCp++;
                colliders.openCircles.push({ x: lx + 1.8, z: lz + 1.2, r: 0.45 });
              }
            }
          }

          // Árboles del claro (3 a 5 por celda).
          const treesInCell = 4;
          for (let t = 0; t < treesInCell && nT < MAX_TREES; t++) {
            const tx = x0 + 3 + cr() * (CHUNK - 6);
            const tz = z0 + 3 + cr() * (CHUNK - 6);
            if (Math.hypot(tx, tz) < GARDEN_RADIUS + 3 || inWater(tx, tz) || reserved(tx, tz)) continue;
            if (pond && Math.hypot(tx - pond.x, tz - pond.z) < pond.r + 2.2) continue;
            // En invierno, lejos del jardín, casi todo son pinos (wonders.js): los árboles de copa quedan sueltos.
            if (iceOver && Math.hypot(tx, tz) > 125 && cr() < 0.72) continue;
            const sc = 0.85 + cr() * 0.55;
            const yaw = cr() * Math.PI * 2;
            const blossomKind = cr() < 0.38 ? (cr() < 0.5 ? 3 : 5) : 0;
            openTrees.add(tx, tz, yaw, sc, blossomKind === 3 ? 1 : blossomKind ? 0 : cr() < 0.4 ? 2 : 0, crownCols[blossomKind ? blossomKind + (t % 2) : t % 3]);
            if (Math.abs(tx - ((cx0 + 0.5) * CHUNK)) < 68 && Math.abs(tz - ((cz0 + 0.5) * CHUNK)) < 68) wild.aroundTree(tx, tz, sc, rand(Math.abs(Math.round(tx * 91 + tz * 57)) + 7));
            nT++;
            colliders.openCircles.push({ x: tx, z: tz, r: 0.48 * sc, top: 7.2 * sc, w: 2.9 * sc });
          }

          // Cempasúchil silvestre: siempre salen igual, así que se calculan una vez por celda y se guardan
          // (volando rápido se cruzan celdas muy seguido y armar todo de nuevo trababa el cuadro).
          const key = `${cx},${cz}`;
          let gf = gfCache.get(key);
          if (!gf && spread) { growing.push([cx, cz, x0, z0, cr, key]); continue; } // de a una por cuadro (updateOpen)
          if (!gf) {
            gf = growCell(cx, cz, x0, z0, cr);
            gfCache.set(key, gf);
          }
          const nf = Math.min(gf.fn, MAX_FLOWERS - nF);
          if (nf > 0) {
            openFlowers.instanceMatrix.array.set(gf.fm.subarray(0, nf * 16), nF * 16);
            openFlowers.instanceColor.array.set(gf.fc.subarray(0, nf * 3), nF * 3);
            nF += nf;
          }
        }
      }

      openTrees.end();
      wild.end();
      openFlowers.count = nF;
      openStones.count = nS;
      openLamps.count = nL;
      openLampHeads.count = nL;
      openBridges.count = nB;
      openCamps.count = nCp;
      openFires.count = nCp;
      openFlowers.instanceMatrix.needsUpdate = true;
      if (openFlowers.instanceColor) openFlowers.instanceColor.needsUpdate = true;
      openStones.instanceMatrix.needsUpdate = true;
      openLamps.instanceMatrix.needsUpdate = true;
      openLampHeads.instanceMatrix.needsUpdate = true;
      openBridges.instanceMatrix.needsUpdate = true;
      openCamps.instanceMatrix.needsUpdate = true;
      openFires.instanceMatrix.needsUpdate = true;
    }

    updateOpen = (px, pz) => {
      // El piso, el horizonte, el cielo, los pétalos y las luciérnagas acompañan tu caminata hasta el infinito.
      ground.position.set(Math.round(px / 8) * 8, 0, Math.round(pz / 8) * 8);
      horizon.position.set(px, 0, pz);
      sky.position.set(px, 0, pz);
      // Las estrellas y la luna también: están tan lejos que no se mueven por más que viajes.
      if (sky.userData.stars) sky.userData.stars.position.set(px, 0, pz);
      if (sky.userData.moon) sky.userData.moon.position.set(px - 630, 630, pz - 1260);
      blossomPetals.position.set(px, 0, pz);
      water.update(px, pz, scene.fog);
      if (sky.userData.flies) sky.userData.flies.position.set(px, 0, pz);
      const cx = Math.floor(px / CHUNK);
      const cz = Math.floor(pz / CHUNK);
      if (cx !== curCx || cz !== curCz || openDirty) {
        if (openDirty) { gfCache.clear(); water.reset(); meadow.reset(); }
        openDirty = false;
        // Si venís caminando o volando desde la celda de al lado, lo nuevo (lejos) se va plantando de a poco.
        const next = curCx !== null && Math.abs(cx - curCx) <= 1 && Math.abs(cz - curCz) <= 1 && gfCache.size > 0;
        curCx = cx;
        curCz = cz;
        rebuildOpenChunks(cx, cz, next);
      } else if (growing.length) {
        const [a, b, x0, z0, cr, key] = growing.pop();
        gfCache.set(key, growCell(a, b, x0, z0, cr));
        if (!growing.length) rebuildOpenChunks(cx, cz, true);
      }
    };
    updateOpen(SPAWN.x, SPAWN.z);
  }

  // Reducir el costo de dibujar sin reconstruir el jardín ni reiniciar la visita.
  function setQuality(quality) {
    for (const { mesh, key, count } of qualityMeshes) mesh.count = Math.min(count, Math.round(count * (mesh.userData.snowKeep ?? 1) * quality[key] / tier[key]));
    // Intensidad a cero en vez de esconderlas: cambiar cuántas luces hay obliga a recompilar todos los
    // materiales de golpe (en el iPhone congelaba la pantalla segundos o le hacía perder el 3D).
    for (const q of qualityLights) {
      q.base ??= q.light.intensity;
      q.light.intensity = q.rank < quality.lights ? q.base : 0;
    }
    sky.userData.flies.geometry.setDrawRange(0, Math.min(tier.fireflies, quality.fireflies));
  }

  return { colliders, animated, walkable, ground: groundRoot, deck, sky, stars: sky.userData.stars, moon, hemi, moonLight, warmFill, fog, flies: sky.userData.flies, meadow, updateOpen, setQuality, clouds: createClouds(rand(20260)) };
}
