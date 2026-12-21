// El jardín: cielo con luna y estrellas, colinas, pasto con viento, flores, árboles, cerco de ligustros,
// camino con balizas, faroles, bancos y luciérnagas. Todo procedural (sin modelos ni imágenes externas).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grassTexture, stoneTexture, woodTexture, floorTexture, glowTexture, blobShadowTexture, moonTexture } from './textures.js';
import { marigoldGeometry, marigoldMaterial, buildPueblo, PALETTE } from './muertos.js';
import { paperLantern, flickerLantern } from './lanterns.js';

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
export const creekZ = (x) => CREEK_Z + Math.sin(x * 0.07) * 3.2 + Math.sin(x * 0.19 + 1) * 0.9;
// El Puente del Arcoíris: la única forma de cruzar el río (entrar y salir del jardín).
export const BRIDGE = { x: 0, z: CREEK_Z + Math.sin(1) * 0.9, halfW: 1.05, halfL: 4.3, arch: 1.0 };
export const onBridge = (x, z, pad = 0) => Math.abs(x - BRIDGE.x) < BRIDGE.halfW + pad && Math.abs(z - BRIDGE.z) < BRIDGE.halfL + pad;
// ¿Está del lado de afuera (antes de cruzar el río principal)?
export const outside = (x, z) => z > creekZ(x) + CREEK_HALF * 0.5 && Math.hypot(x, z) < GARDEN_RADIUS + 8;
// Arroyos serpenteantes y lagunitas del mundo abierto infinito (fuera del jardín central).
export const openStreamX = (z) => 76 + Math.sin(z * 0.042) * 18 + Math.cos(z * 0.11) * 6;
export const openStreamZ = (x) => -74 + Math.sin(x * 0.045 + 1.2) * 18 + Math.cos(x * 0.11) * 6;
export function openPondAt(cx, cz) {
  const h = Math.imul((cx * 73856093) ^ (cz * 19349663), 1664525) >>> 0;
  if ((h & 3) !== 1) return null;
  const px = (cx + 0.28 + ((h >>> 4) & 255) / 580) * 32;
  const pz = (cz + 0.28 + ((h >>> 12) & 255) / 580) * 32;
  if (Math.hypot(px, pz) < GARDEN_RADIUS + 12) return null;
  const r = 3.2 + ((h >>> 20) & 15) * 0.14;
  return { x: px, z: pz, r, h };
}
// Puentes de madera cada 64 m sobre los arroyos del mundo abierto.
export function openBridgeInfo(x, z) {
  if (Math.hypot(x, z) < GARDEN_RADIUS + 4) return null;
  const kz = Math.round((z - 16) / 64) * 64 + 16;
  if (Math.abs(z - kz) < 1.15) {
    const sx = openStreamX(kz);
    if (Math.abs(x - sx) < 3.1) return { k: (x - (sx - 3.1)) / 6.2 };
  }
  const kx = Math.round((x - 16) / 64) * 64 + 16;
  if (Math.abs(x - kx) < 1.15) {
    const sz = openStreamZ(kx);
    if (Math.abs(z - sz) < 3.1) return { k: (z - (sz - 3.1)) / 6.2 };
  }
  return null;
}
export function inOpenWater(x, z) {
  const d0 = Math.hypot(x, z);
  if (d0 < GARDEN_RADIUS - 2) return false;
  if (openBridgeInfo(x, z)) return false;
  if (Math.abs(x) > 54 && Math.abs(z - creekZ(x)) < CREEK_HALF) return true;
  if (d0 > GARDEN_RADIUS + 6) {
    if (Math.abs(x - openStreamX(z)) < 2.2) return true;
    if (Math.abs(z - openStreamZ(x)) < 2.2) return true;
  }
  const pond = openPondAt(Math.floor(x / 32), Math.floor(z / 32));
  if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r - 0.15) return true;
  return false;
}
// En el agua (arroyo, estanque o ríos y lagunitas del mundo abierto): al caminar por ahí el agua chapotea y brilla.
export const inWater = (x, z) => (Math.abs(z - creekZ(x)) < CREEK_HALF + 0.08 && !onBridge(x, z, -0.05) && Math.abs(x) <= 72)
  || Math.hypot(x - -14.2, z - 28) < 2.55
  || inOpenWater(x, z);
// Altura del piso donde se camina: el arco del puente, el piso de madera del salón y el cauce bajo del agua.
export function groundY(x, z, up = false) {
  if (!up && onBridge(x, z, 0.15)) {
    const k = (z - (BRIDGE.z - BRIDGE.halfL)) / (BRIDGE.halfL * 2);
    return Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * BRIDGE.arch + 0.13;
  }
  if (!up) {
    const ob = openBridgeInfo(x, z);
    if (ob) return Math.sin(Math.min(1, Math.max(0, ob.k)) * Math.PI) * 0.42 + 0.08;
  }
  if (insideHall(x, z)) return 0.16;
  if (!up && inWater(x, z)) return -0.06;
  return 0;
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

// Campo de viento compartido (nivel Ultra): frentes de ráfaga que cruzan el jardín hacia WIND_DIR, con una
// ondulación más rápida encima. Devuelve 0..1 en cada punto del suelo; el pasto, las copas, los setos y el aire
// (scene/air.js) lo leen, así que una ráfaga se ve pasar de una cosa a la otra.
export const WIND_DIR = new THREE.Vector2(0.82, 0.57);
const WIND_GLSL = `float windGust(vec2 p, float t){
  float w = dot(p, vec2(0.82, 0.57));
  float front = sin(w * 0.11 - t * 0.5) * 0.5 + 0.5;
  front = front * front * (3.0 - 2.0 * front);
  float ripple = sin(w * 0.55 - t * 2.1 + p.x * 0.05) * 0.5 + 0.5;
  return front * 0.72 + ripple * 0.28 * (0.35 + front);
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

// Ultra: el agua del estanque con olitas que el viento empuja, el cielo y las estrellas reflejados, la luna que
// tiembla y gotas que dibujan anillos (como las del río, pero quieta).
function pondUltraMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vW; varying vec2 vL;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec3 vW; varying vec2 vL;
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
        sky += vec3(0.85, 0.88, 1.0) * (pow(km, 600.0) * 4.0 + pow(km, 50.0) * 0.12);
        vec3 body = mix(vec3(0.01, 0.04, 0.05), vec3(0.004, 0.014, 0.03), smoothstep(0.1, 0.9, rad));
        body += vec3(0.04, 0.12, 0.14) * pow(1.0 - abs(n2(vW.xz * 2.2 + uTime * 0.3) - n2(vW.xz * 2.9 - uTime * 0.25)), 9.0) * (1.0 - rad * 0.6);
        vec3 c = mix(body, sky, clamp(fres, 0.0, 1.0));
        gl_FragColor = vec4(c, 0.95 * smoothstep(1.0, 0.94, rad) + 0.0);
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

// Ultra: la copa deja de ser sólo matas lisas; alrededor de cada una se reparten hojitas (tarjetas con recorte) que
// forman el borde irregular y se agitan con las ráfagas. `blobs`: [{ blob: geometría de la mata ya en su lugar, col }].
function leafCardTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rr = rand(4242);
  for (let i = 0; i < 9; i++) {
    const a = rr() * Math.PI * 2;
    const d = 8 + rr() * 34;
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d;
    const len = 15 + rr() * 11;
    const wid = 9 + rr() * 6;
    const rot = a + (rr() - 0.5) * 1.4;
    const l = 175 + Math.floor(rr() * 80);
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = `rgb(${l},${l},${l})`;
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(-len * 0.1, -wid * 1.3, len, 0);
    g.quadraticCurveTo(-len * 0.1, wid * 1.3, -len, 0);
    g.fill();
    g.strokeStyle = `rgba(80,80,80,0.55)`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-len, 0);
    g.lineTo(len * 0.85, 0);
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildLeafCards(blobs, r) {
  const PER = 64;
  const mat = withWind(new THREE.MeshLambertMaterial({ map: leafCardTexture(), alphaTest: 0.5, side: THREE.DoubleSide }), 'leaf-cards',
    `vec3 ip = vec3(0.0);
     #ifdef USE_INSTANCING
       ip = instanceMatrix[3].xyz;
     #endif
     float G = windGust(ip.xz, uTime);
     float fl = (0.35 + G * 1.4);
     transformed.x += sin(uTime * 3.3 + ip.x * 5.0 + ip.z * 3.0) * 0.045 * fl;
     transformed.y += cos(uTime * 2.7 + ip.z * 4.0 + ip.x * 2.0) * 0.04 * fl;`);
  const w0 = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    w0(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.66;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 Nl = normalize(normal);
  float rimK = 1.0 - clamp(abs(dot(Nl, normalize(vViewPosition))), 0.0, 1.0);
  totalEmissiveRadiance += vec3(0.14, 0.42, 0.92) * rimK * rimK * 0.5 + diffuseColor.rgb * 0.16;`);
  };
  mat.customProgramCacheKey = () => 'leaf-cards-1';
  const quad = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.InstancedMesh(quad, mat, blobs.length * PER);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const box = new THREE.Box3();
  let idx = 0;
  for (const { blob, col: hex } of blobs) {
    blob.computeBoundingBox();
    box.copy(blob.boundingBox);
    const c = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    const rx = sz.x / 2;
    const ry = sz.y / 2;
    const rz = sz.z / 2;
    for (let i = 0; i < PER; i++) {
      // Dirección al azar sobre la esfera, con un sesgo a quedar arriba y a los costados (abajo casi no hay luz).
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const rad = Math.sqrt(1 - u * u);
      n.set(rad * Math.cos(th), u * 0.9 - 0.1, rad * Math.sin(th)).normalize();
      const k = 0.94 + r() * 0.2;
      o.position.set(c.x + n.x * rx * k, c.y + n.y * ry * k, c.z + n.z * rz * k);
      q.setFromUnitVectors(zAxis, n);
      roll.setFromAxisAngle(zAxis, r() * Math.PI * 2);
      o.quaternion.copy(q).multiply(roll);
      o.scale.setScalar(0.85 + r() * 0.7);
      o.updateMatrix();
      mesh.setMatrixAt(idx, o.matrix);
      col.set(hex).offsetHSL((r() - 0.5) * 0.03, 0.04, (r() - 0.35) * 0.1);
      mesh.setColorAt(idx, col);
      idx++;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

// Una piedra/mata low-poly con vértices desplazados (sin grietas entre caras).
// El icosaedro unido (mergeVertices, lo caro) es el mismo para cada nivel de detalle: se arma una vez con
// radio 1 y se copia escalado (son cientos de matas y copas de árboles al entrar).
const lumpyBase = new Map();
function lumpy(radius, detail, r, amount = 0.18) {
  let base = lumpyBase.get(detail);
  if (!base) {
    base = new THREE.IcosahedronGeometry(1, detail);
    base.deleteAttribute('normal');
    base.deleteAttribute('uv');
    base = mergeVertices(base);
    lumpyBase.set(detail, base);
  }
  let g = base.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = radius * (1 + (r() - 0.5) * amount * 2);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.92, p.getZ(i) * k);
  }
  g = g.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function paint(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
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
// Lugares del mundo abierto reservados (el pueblito de Navidad): ahí no se plantan árboles, faroles ni fogatas.
let openReserve = null;
let openDirty = false;
export function setOpenReserve(fn) {
  openReserve = fn;
  openDirty = true;
}
const reserved = (x, z) => !!openReserve && openReserve(x, z);
let iceLakeOn = false;
export function setIceLake(on) { iceLakeOn = !!on; }
export const onIce = (x, z, pad = 0) => iceLakeOn && Math.hypot(x - ICE_LAKE.x, z - ICE_LAKE.z) < ICE_LAKE.r + pad;
export const inFeature = (x, z, pad = 0) => Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.5 + pad
  || (iceLakeOn && Math.hypot(x - ICE_LAKE.x, z - ICE_LAKE.z) < ICE_LAKE.r + 1.2 + pad)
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
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 horizon; uniform float uK; uniform float uWinter; uniform float uTime; varying vec3 vP;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
        void main(){
          float h = vP.y;
          vec3 c = mix(mid, top, smoothstep(0.18, 0.75, h));
          c = mix(low, c, smoothstep(0.02, 0.2, h));
          c = mix(horizon, c, smoothstep(-0.04, 0.07, h));
          // Resplandor del atardecer hacia el oeste.
          float sunset = pow(max(0.0, dot(normalize(vec3(-0.2, 0.0, -1.0)), normalize(vec3(vP.x, 0.0, vP.z) + vec3(1e-4, 0.0, 0.0)))), 6.0);
          c += vec3(0.45, 0.18, 0.06) * sunset * (1.0 - smoothstep(0.0, 0.35, h)) * (1.0 - uK);
          float band = smoothstep(0.25, 0.45, h) * (1.0 - smoothstep(0.45, 0.75, h));
          float wave = sin(atan(vP.z, vP.x + 1e-5) * 5.0 + h * 9.0) * 0.5 + 0.5;
          c += mix(vec3(0.25, 0.04, 0.18), vec3(0.04, 0.16, 0.18), wave) * band * 0.55 * (1.0 - uK);
          // Arriba de todo: luz de cielo, más clara cerca del sol.
          float sun = pow(max(0.0, dot(normalize(vP), normalize(vec3(0.35, 0.55, -0.75)))), 12.0);
          c += vec3(1.0, 0.95, 0.85) * sun * 0.55 * uK;
          float night = 1.0 - smoothstep(0.0, 0.4, uK);
          float day = smoothstep(0.4, 0.9, uK);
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
            float ang = acos(clamp(dot(d, normalize(vec3(0.35, 0.55, -0.75))), -1.0, 1.0));
            float ra = (ang - 0.38) * 26.0;
            float ring = exp(-ra * ra);
            vec3 rc = mix(vec3(1.0, 0.55, 0.45), vec3(0.6, 0.75, 1.0), smoothstep(0.36, 0.41, ang));
            c += rc * ring * 0.22 * day;
            // Cenit luminoso, como si el cielo no terminara nunca.
            c += vec3(0.25, 0.35, 0.5) * pow(max(0.0, h), 3.0) * 0.25 * day;
          }
          // Navidad, de día (los pisos del cielo): el aire helado lleno de cristalitos pinta halos alrededor del sol.
          // Dos "parhelios" (soles falsos) a los costados, el círculo parhélico que los une, un pilar de luz que sube
          // del sol, el arco circuncenital (un arcoíris boca abajo cerca del cenit) y el halo grande de 46°.
          if (uWinter > 0.0 && day > 0.0) {
            vec3 sd = normalize(vec3(0.35, 0.55, -0.75));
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
            float az = atan(d.z, d.x + 1e-5);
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
    scene.add(stars);
    sky.userData.stars = stars;
  }

  // Luna.
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, transparent: true, color: new THREE.Color(1.6, 1.55, 1.45) }));
  moon.position.set(-150, 150, -300);
  moon.scale.setScalar(70);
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
    sh.vertexShader = `varying vec3 vGroundW;\n${sh.vertexShader}`.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvGroundW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    sh.fragmentShader = `varying vec3 vGroundW;\n${sh.fragmentShader}`.replace(
      '#include <dithering_fragment>',
      `float gDapple = 0.5 + 0.5 * sin(vGroundW.x * 0.23 + cos(vGroundW.z * 0.19) * 1.6) * cos(vGroundW.z * 0.21 - sin(vGroundW.x * 0.17) * 1.4);
       float pathGlow = 1.0 - smoothstep(1.5, 9.0, abs(vGroundW.x)) * smoothstep(28.0, 52.0, length(vGroundW.xz));
       gl_FragColor.rgb *= mix(0.92, 1.1, gDapple);
       gl_FragColor.rgb += vec3(0.07, 0.045, 0.015) * pathGlow;
       #include <dithering_fragment>`,
    );
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64), groundMat);
  groundMat.userData.snowCover = 1.0;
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
    mesh.material.userData.snowCover = 0.22; // camino pisado: poca nieve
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
    plazaFloor.material.userData.snowCover = 0.3; // Navidad: la plazoleta, barrida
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
    colliders.circles.push({ x: PLAZA.x, z: PLAZA.z, r: PLAZA.bedR + 0.24, ground: true });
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
    groundRoot.add(pFlowers);
  }
  // Piso de madera del salón (redondo) y de cada pasillo (tablas a lo largo).
  const floorTex = floorTexture();
  const deckMat = new THREE.MeshLambertMaterial({ map: floorTex });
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
    tex.repeat.set(L / 3.2, 1.2);
    tex.needsUpdate = true;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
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

  // ---------- pasto con viento (matitas de varias hojas curvas con puntas luminosas) ----------
  {
    const makeBlade = (w, hScale, leanX, leanZ, rotY) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        -w, 0, 0, w, 0, 0,
        -w * 0.78, 0.35 * hScale, leanZ * 0.25, w * 0.78, 0.35 * hScale, leanZ * 0.25,
        -w * 0.44, 0.72 * hScale, leanZ * 0.65, w * 0.44, 0.72 * hScale, leanZ * 0.65,
        leanX, 1.05 * hScale, leanZ,
      ], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(7).fill([0, 1, 0]).flat(), 3));
      const base = new THREE.Color('#21361a');
      const mid = new THREE.Color('#4f7a38');
      const tip = new THREE.Color('#c2df82');
      const cols = [];
      [0, 0, 0.35, 0.35, 0.72, 0.72, 1].forEach((h) => {
        const c = h < 0.5 ? base.clone().lerp(mid, h * 2) : mid.clone().lerp(tip, (h - 0.5) * 2);
        c.toArray(cols, cols.length);
      });
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
      g.rotateY(rotY);
      return g.toNonIndexed();
    };
    // Ultra: hojas con 5 filas (curvas de verdad, punta fina) en vez de 3 y un campo de viento compartido.
    const makeBladeHD = (w, hScale, leanX, leanZ, rotY, rows = 5) => {
      const pos = [];
      const cols = [];
      const base = new THREE.Color('#1a2e15');
      const mid = new THREE.Color('#4f7a38');
      const tip = new THREE.Color('#d2e88e');
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1);
        const hw = w * (1 - 0.9 * Math.pow(t, 1.5));
        const lz = leanZ * t * t;
        const lx = leanX * t * t;
        const y = t * 1.05 * hScale;
        if (k === rows - 1) pos.push(lx, y, lz);
        else pos.push(lx - hw, y, lz, lx + hw, y, lz);
        const c = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, (t - 0.5) * 2);
        c.toArray(cols, cols.length);
        if (k < rows - 1) c.toArray(cols, cols.length);
      }
      const idx = [];
      for (let k = 0; k < rows - 2; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
      const last = (rows - 2) * 2;
      idx.push(last, last + 1, last + 2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex(idx);
      g.rotateY(rotY);
      return g.toNonIndexed();
    };
    const geo = tier.ultra
      ? mergeGeometries([
        makeBladeHD(0.05, 1.0, 0.02, 0.1, 0),
        makeBladeHD(0.042, 0.82, -0.06, 0.14, 1.15),
        makeBladeHD(0.042, 0.9, 0.06, -0.12, -1.05),
        makeBladeHD(0.036, 0.62, 0.02, 0.09, 2.3, 4),
      ])
      : mergeGeometries([
        makeBlade(0.052, 1.0, 0.0, 0.08, 0),
        makeBlade(0.044, 0.84, -0.05, 0.11, 1.15),
        makeBlade(0.044, 0.88, 0.05, -0.1, -1.05),
      ]);
    const grassGlsl = tier.ultra
      ? `vec3 ip = vec3(0.0);
       #ifdef USE_INSTANCING
         ip = instanceMatrix[3].xyz;
       #endif
       float h = clamp(position.y, 0.0, 1.2);
       float G = windGust(ip.xz, uTime);
       // Las ráfagas inclinan el pasto hacia donde sopla; cada mata vibra un poco distinto.
       float bend = (0.12 + G * 1.05 + sin(uTime * 3.1 + ip.x * 1.1 - ip.z * 0.85) * 0.07 * (0.3 + G)) * h * h;
       transformed.x += bend * 0.26 * 0.82;
       transformed.z += bend * 0.26 * 0.57;
       transformed.y -= abs(bend) * 0.06 * h;
       float camD = distance(ip.xz, cameraPosition.xz);
       transformed *= mix(0.22, 1.0, smoothstep(1.1, 4.0, camD));`
      : null;
    const mat = withWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'grass-tuft',
      grassGlsl ?? `vec3 ip = vec3(0.0);
       #ifdef USE_INSTANCING
         ip = instanceMatrix[3].xyz;
       #endif
       float h = clamp(position.y, 0.0, 1.2);
       // Ráfagas suaves que viajan por el prado como olas.
       float gust = sin(uTime * 1.45 + ip.x * 0.26 + ip.z * 0.19) * 0.62
                  + sin(uTime * 3.1 + ip.x * 1.1 - ip.z * 0.85) * 0.24 + 0.32;
       float bend = gust * h * h;
       transformed.x += bend * 0.24;
       transformed.z += bend * 0.12;
       transformed.y -= abs(bend) * 0.04 * h;
       // Cerca de la cámara (tercera persona) las hojas se achican para no tapar la vista.
       float camD = distance(ip.xz, cameraPosition.xz);
       transformed *= mix(0.22, 1.0, smoothstep(1.1, 4.0, camD));`);
    mat.userData.ultra = !!tier.ultra;
    const grassWind = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => {
      grassWind(sh);
      sh.vertexShader = `varying float vGrassH;\n${sh.vertexShader}`.replace('#include <color_vertex>', '#include <color_vertex>\n  vGrassH = clamp(position.y, 0.0, 1.0);');
      sh.fragmentShader = `varying float vGrassH;\n${sh.fragmentShader}`.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += diffuseColor.rgb * (vGrassH * vGrassH * 0.22);`,
      );
    };
    mat.customProgramCacheKey = () => (tier.ultra ? 'grass-tuft-u1' : 'grass-tuft-2');
    const count = tier.grass;
    const grass = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Object3D();
    const tint = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < count * 4 && placed < count; i++) {
      // Más densidad cerca del camino y del salón, donde mira la gente.
      const rad = Math.pow(r(), 0.75) * (GARDEN_RADIUS - 0.5);
      const a = r() * Math.PI * 2;
      const x = Math.sin(a) * rad;
      const z = Math.cos(a) * rad - 2;
      if (onPath(x, z, 0.2) || insideHall(x, z, 0.1) || nearCreek(x, z) || inFeature(x, z) || Math.hypot(x, z) > GARDEN_RADIUS - 0.4) continue;
      m.position.set(x, 0, z);
      m.rotation.set((r() - 0.5) * 0.3, r() * Math.PI * 2, (r() - 0.5) * 0.3);
      const s = 0.22 + r() * 0.38;
      m.scale.set(1 + r(), s, 1);
      m.updateMatrix();
      grass.setMatrixAt(placed, m.matrix);
      if (outside(x, z)) tint.setHSL(0.36 + r() * 0.06, 0.12 + r() * 0.08, 0.22 + r() * 0.1);
      else tint.setHSL(0.22 + r() * 0.08, 0.35 + r() * 0.2, 0.45 + r() * 0.2);
      grass.setColorAt(placed, tint);
      placed++;
    }
    grass.count = placed;
    qualityMeshes.push({ mesh: grass, key: 'grass', count: placed });
    grass.frustumCulled = false;
    grass.name = 'pasto';
    groundRoot.add(grass);
  }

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
    groundRoot.add(flowers);
  }

  // ---------- sombras de contacto ----------
  const blobs = [];
  const addBlob = (x, z, sx, sz = sx) => blobs.push([x, z, sx, sz]);

  // ---------- árboles ----------
  {
    const trunkParts = [];
    const leafParts = [];
    const crownBlobs = []; // Ultra: de cada mata de la copa sale una nube de hojitas sueltas
    const greens = ['#3d5a33', '#4b6b3b', '#56733f', '#35502f'];
    const blossoms = ['#e7a7bd', '#f0bfcf', '#d98fac'];
    // Jacarandás en flor: copas lila.
    const jacaranda = ['#9b72d6', '#a884e0', '#8a63c9', '#b597ea'];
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
      const blossom = r() < 0.32;
      const h = 2.3 + r() * 1.9;
      const trunk = new THREE.CylinderGeometry(0.13, 0.34, h, tier.ultra ? 16 : 8, tier.ultra ? 9 : 1);
      if (tier.ultra) {
        // Corteza: surcos verticales que se retuercen con la altura, más gruesos en la base y con nudos.
        const tp = trunk.attributes.position;
        const ph = r() * 6.28;
        for (let i = 0; i < tp.count; i++) {
          const px = tp.getX(i);
          const pz = tp.getZ(i);
          const a = Math.atan2(pz, px);
          const yy = tp.getY(i) + h / 2;
          const ridge = 1 + 0.085 * Math.sin(a * 9 + yy * 1.3 + ph) + 0.04 * Math.sin(a * 17 - yy * 2.6 + ph * 2) + 0.05 * Math.exp(-yy * 1.6);
          tp.setXYZ(i, px * ridge, tp.getY(i), pz * ridge);
        }
        trunk.computeVertexNormals();
      }
      trunk.translate(x, h / 2, z);
      trunkParts.push(trunk);
      // Raíces visibles en la base del tronco.
      for (let rt = 0; rt < 3; rt++) {
        const ra = (rt / 3) * Math.PI * 2 + r() * 0.5;
        const rootG = new THREE.CylinderGeometry(0.04, 0.14, 0.65, 5);
        rootG.rotateZ(0.55);
        rootG.rotateY(ra);
        rootG.translate(x + Math.sin(ra) * 0.24, 0.22, z + Math.cos(ra) * 0.24);
        trunkParts.push(rootG);
      }
      for (let b = 0; b < 3; b++) {
        const br = new THREE.CylinderGeometry(0.045, 0.11, 1.35, 6);
        br.translate(0, 0.65, 0);
        br.rotateZ((b === 0 ? 1 : b === 1 ? -1 : 0.6) * (0.55 + r() * 0.3));
        br.rotateY((b / 3) * Math.PI * 2 + r() * 0.5);
        br.translate(x, h * 0.68, z);
        trunkParts.push(br);
      }
      const blobsN = 6 + Math.floor(r() * 4);
      for (let k = 0; k < blobsN; k++) {
        const s = 0.95 + r() * 0.95;
        let g = lumpy(s, tier.ultra ? 2 : 1, r, 0.15);
        if (tier.ultra) {
          // Copa redondeada: normales suaves (sin las facetas planas de Alta).
          g.deleteAttribute('normal');
          g = mergeVertices(g);
          g.computeVertexNormals();
          g = g.toNonIndexed();
        }
        g.scale(1.12, 0.82 + r() * 0.22, 1.12);
        g.translate(x + (r() - 0.5) * 2.1, h + 0.25 + r() * 1.45, z + (r() - 0.5) * 2.1);
        const pal = blossom ? (placed % 2 ? jacaranda : blossoms) : greens;
        const col = pal[Math.floor(r() * pal.length)];
        leafParts.push(paint(g, col));
        if (tier.ultra) crownBlobs.push({ col, blob: g });
      }
      colliders.circles.push({ x, z, r: 0.5, ground: true });
      addBlob(x, z, 4.2);
      placed++;
    }
    const trunks = new THREE.Mesh(mergeGeometries(trunkParts.map((g) => g.toNonIndexed())), new THREE.MeshLambertMaterial({ color: '#38251a', emissive: '#120a06', flatShading: !tier.ultra }));
    groundRoot.add(trunks);
    const leafMat = withWind(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !tier.ultra }), 'leaves',
      `float k = max(0.0, position.y - 1.8);
       float sway = sin(uTime * 1.05 + position.x * 0.28 + position.z * 0.18);
       float flutter = sin(uTime * 2.8 + position.x * 1.4 - position.z * 1.2) * 0.015;
       ${tier.ultra ? 'sway += windGust(position.xz, uTime) * 1.6; flutter *= 1.0 + windGust(position.xz, uTime) * 2.0;' : ''}
       transformed.x += (sway * 0.048 + flutter) * k;
       transformed.z += cos(uTime * 0.85 + position.z * 0.24) * 0.036 * k;
       transformed.y += sin(uTime * 1.9 + position.x * 0.6) * 0.012 * k;`);
    // De noche las copas reciben luz azul de luna por arriba y reflejo cálido de los faroles por abajo.
    const wind = leafMat.onBeforeCompile;
    leafMat.onBeforeCompile = (sh) => {
      wind(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.68;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 Nl = normalize(normal);
  float rimK = 1.0 - clamp(abs(dot(Nl, normalize(vViewPosition))), 0.0, 1.0);
  float warmUnder = clamp(-Nl.y, 0.0, 1.0);
  totalEmissiveRadiance += vec3(0.14, 0.42, 0.92) * rimK * rimK * 0.72
                         + diffuseColor.rgb * warmUnder * 0.22
                         + vec3(0.28, 0.14, 0.05) * warmUnder * 0.24;`);
    };
    leafMat.customProgramCacheKey = () => (tier.ultra ? 'leaves-silueta-u1' : 'leaves-silueta-2');
    const leaves = new THREE.Mesh(mergeGeometries(leafParts), leafMat);
    groundRoot.add(leaves);
    if (tier.ultra && crownBlobs.length) groundRoot.add(buildLeafCards(crownBlobs, r));
  }

  // Setos abiertos con senderos hacia el valle infinito (permiten salir a caminar sin límite en todas direcciones).
  {
    const parts = [];
    const n = Math.round(GARDEN_RADIUS * 2.2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.02;
      // Dejamos amplios claros abiertos hacia los 8 rumbos para salir al mundo abierto.
      if (Math.cos(a * 4) > -0.15) continue;
      const rad = GARDEN_RADIUS + 1.2 + r() * 0.6;
      const g = lumpy(1.0 + r() * 0.45, 1, r, 0.2);
      g.scale(1, 1.05 + r() * 0.4, 1);
      g.translate(Math.sin(a) * rad, 0.75 + r() * 0.25, Math.cos(a) * rad);
      parts.push(paint(g, ['#2f4a2b', '#38552f', '#2a4226'][i % 3]));
    }
    if (parts.length) {
      const hedge = new THREE.Mesh(mergeGeometries(parts), withWind(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 'hedge',
        'transformed.x += sin(uTime * 0.6 + position.z * 0.1) * 0.03 * max(0.0, position.y - 1.0);'));
      groundRoot.add(hedge);
    }
  }

  // ---------- faroles ----------
  const poleMat = new THREE.MeshLambertMaterial({ color: '#1d1a1c' });
  const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.0, 0.9) });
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
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: tier.bloom ? 0.35 : 0.75 }));
    glow.scale.setScalar(tier.bloom ? 1.4 : 2);
    glow.position.set(x, 3.27, z);
    into.add(glow);
    colliders.circles.push({ x, z, r: 0.25, ground: i < PATH_LAMPS });
    addBlob(x, z, 0.9);
    const rank = lightOrder.indexOf(i);
    if (rank >= 0 && rank < tier.lights) {
      const l = new THREE.PointLight('#ffb36b', 5, 11, 1.7);
      l.position.set(x, 3.0, z);
      qualityLights.push({ light: l, rank });
      into.add(l);
    }
  });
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
    const tops = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.5, 0.6) }), posts.length);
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
        colliders.circles.push({ x, z, r: 0.85, ground: true });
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
      colliders.circles.push({ x, z, r: 0.85, ground: true });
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
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.55, 1.1, 6.5, 9, 3);
    const tp = trunk.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i);
      const k = 1 + Math.sin(y * 2.1 + Math.atan2(tp.getZ(i), tp.getX(i)) * 3) * 0.12;
      tp.setXYZ(i, tp.getX(i) * k, y, tp.getZ(i) * k);
    }
    trunk.computeVertexNormals();
    trunk.translate(AX, 3.25, AZ);
    parts.push(trunk.toNonIndexed());
    // Raíces que asoman.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const root = new THREE.CylinderGeometry(0.08, 0.32, 2.2, 6);
      root.rotateZ(Math.PI / 2 - 0.25);
      root.rotateY(-a);
      root.translate(AX + Math.cos(a) * 1.1, 0.2, AZ + Math.sin(a) * 1.1);
      parts.push(root.toNonIndexed());
    }
    groundRoot.add(new THREE.Mesh(mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; })), new THREE.MeshLambertMaterial({ color: '#4a3527', flatShading: true })));
    // Copa ancha y caída, en capas.
    const crown = [];
    const cg = ['#2f4a2c', '#36552f', '#2a4228', '#3d5c34'];
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 4.2;
      const s = 1.4 + r() * 1.2;
      const g = new THREE.IcosahedronGeometry(s, 1); // ya viene sin índice
      g.deleteAttribute('uv');
      g.scale(1.2, 0.75 + (d / 4.2) * 0.6, 1.2);
      g.translate(AX + Math.cos(a) * d, 7.4 - (d / 4.2) * 2.2 + r() * 0.8, AZ + Math.sin(a) * d);
      const c = new THREE.Color(cg[i % cg.length]);
      const arr = new Float32Array(g.attributes.position.count * 3);
      for (let v = 0; v < g.attributes.position.count; v++) c.toArray(arr, v * 3);
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      crown.push(g);
    }
    groundRoot.add(new THREE.Mesh(mergeGeometries(crown), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
    colliders.circles.push({ x: AX, z: AZ, r: 1.3, ground: true });
    // Farolitos colgando de las ramas (el ahuehuete se ve desde lejos de noche).
    const TINTS = [[2.2, 0.9, 1.3], [2.2, 1.3, 0.5], [0.8, 1.8, 1.6], [2.2, 1.7, 0.6], [1.3, 0.9, 2.0]];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const d = 2.6 + (i % 2) * 1.1;
      const hang = new THREE.Group();
      hang.position.set(AX + Math.cos(a) * d, 5.3 - (i % 3) * 0.5, AZ + Math.sin(a) * d);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 4), new THREE.MeshBasicMaterial({ color: '#2a1d16' }));
      string.position.y = -0.35;
      const l = paperLantern({ scale: 1.6, tint: TINTS[i % TINTS.length], glow: 1.8 });
      l.position.y = -0.95;
      hang.add(string, l);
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
    groundRoot.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#9a8f8a', flatShading: true })));
  }

  // ---------- canteros y estanque ----------
  {
    const stoneMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const soilMat = new THREE.MeshLambertMaterial({ color: '#3a2a20', emissive: '#120a06' });
    const stoneRing = (cx, cz, rad, n, size) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.1;
        const g = new THREE.DodecahedronGeometry(size * (0.8 + r() * 0.5), 0); // ya viene sin índice
        g.deleteAttribute('uv');
        g.scale(1.3, 0.7 + r() * 0.3, 1);
        g.rotateY(-a);
        g.translate(cx + Math.cos(a) * rad, size * 0.4, cz + Math.sin(a) * rad);
        const c = new THREE.Color('#8f8794').multiplyScalar(0.8 + r() * 0.35);
        const arr = new Float32Array(g.attributes.position.count * 3);
        for (let v = 0; v < g.attributes.position.count; v++) c.toArray(arr, v * 3);
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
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
      colliders.circles.push({ x: bx, z: bz, r: br + 0.15, ground: true });
    }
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
    groundRoot.add(fm);
    // Estanque: agua oscura que brilla con la luna, borde de piedras, nenúfares y juncos.
    stones.push(...stoneRing(POND.x, POND.z, POND.r + 0.1, 30, 0.16));
    groundRoot.add(new THREE.Mesh(mergeGeometries(stones), stoneMat));
    const pondWater = new THREE.Mesh(new THREE.CircleGeometry(POND.r, tier.ultra ? 64 : 40).rotateX(-Math.PI / 2), tier.ultra ? pondUltraMaterial() : new THREE.MeshPhongMaterial({ color: '#0b1a2c', emissive: '#050b16', specular: '#9fb4ff', shininess: 90, transparent: true, opacity: 0.94 }));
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
    const MAX_CROWNS = 390;
    const MAX_GRASS = tier.grass >= 20000 ? 1800 : 1000;
    const MAX_FLOWERS = 650;
    const MAX_WATER = 260;
    const MAX_STONES = 220;
    const MAX_LAMPS = 32;

    // Geometría de tronco con raíces y ramas para un árbol instanciado.
    const trunkBase = new THREE.CylinderGeometry(0.14, 0.34, 3.0, 8);
    trunkBase.translate(0, 1.5, 0);
    const br1 = new THREE.CylinderGeometry(0.05, 0.11, 1.3, 6).translate(0, 0.65, 0).rotateZ(0.6).translate(0, 2.1, 0);
    const br2 = new THREE.CylinderGeometry(0.05, 0.11, 1.3, 6).translate(0, 0.65, 0).rotateZ(-0.55).rotateY(2.1).translate(0, 2.0, 0);
    const rt1 = new THREE.CylinderGeometry(0.04, 0.14, 0.6, 5).rotateZ(0.55).translate(0.22, 0.2, 0);
    const rt2 = new THREE.CylinderGeometry(0.04, 0.14, 0.6, 5).rotateZ(-0.55).translate(-0.22, 0.2, 0);
    const trunkUnitGeo = mergeGeometries([trunkBase, br1, br2, rt1, rt2].map((g) => g.toNonIndexed()));
    const openTrunks = new THREE.InstancedMesh(trunkUnitGeo, new THREE.MeshLambertMaterial({ color: '#38251a', emissive: '#120a06', flatShading: true }), MAX_TREES);
    openTrunks.frustumCulled = false;

    let crownUnitGeo = lumpy(1.35, tier.ultra ? 2 : 1, rand(99), 0.15);
    if (tier.ultra) {
      crownUnitGeo.deleteAttribute('normal');
      crownUnitGeo = mergeVertices(crownUnitGeo);
      crownUnitGeo.computeVertexNormals();
    }
    const crownMat = withWind(new THREE.MeshLambertMaterial({ flatShading: !tier.ultra }), 'open-leaves',
      `float k = max(0.0, position.y + 1.0);
       ${tier.ultra ? 'vec3 ipc = instanceMatrix[3].xyz; k *= 0.7 + windGust(ipc.xz, uTime) * 1.8;' : ''}
       transformed.x += sin(uTime * 1.1 + position.x * 0.4 + position.z * 0.3) * 0.045 * k;
       transformed.z += cos(uTime * 0.9 + position.z * 0.35) * 0.035 * k;`);
    const cw = crownMat.onBeforeCompile;
    crownMat.onBeforeCompile = (sh) => {
      cw(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 Nl = normalize(normal);
        float rimK = 1.0 - clamp(abs(dot(Nl, normalize(vViewPosition))), 0.0, 1.0);
        float warmU = clamp(-Nl.y, 0.0, 1.0);
        totalEmissiveRadiance += vec3(0.14, 0.42, 0.92) * rimK * rimK * 0.65 + diffuseColor.rgb * warmU * 0.24;`);
    };
    crownMat.customProgramCacheKey = () => (tier.ultra ? 'open-leaves-u1' : 'open-leaves-1');
    const openCrowns = new THREE.InstancedMesh(crownUnitGeo, crownMat, MAX_CROWNS);
    openCrowns.frustumCulled = false;

    // Pasto y flores instanciados para el valle infinito.
    const bladeG = (w, hS, lX, lZ, rY) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        -w, 0, 0, w, 0, 0,
        -w * 0.78, 0.35 * hS, lZ * 0.25, w * 0.78, 0.35 * hS, lZ * 0.25,
        -w * 0.44, 0.72 * hS, lZ * 0.65, w * 0.44, 0.72 * hS, lZ * 0.65,
        lX, 1.05 * hS, lZ,
      ], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(7).fill([0, 1, 0]).flat(), 3));
      const base = new THREE.Color('#21361a');
      const mid = new THREE.Color('#4f7a38');
      const tip = new THREE.Color('#c2df82');
      const cols = [];
      [0, 0, 0.35, 0.35, 0.72, 0.72, 1].forEach((h) => (h < 0.5 ? base.clone().lerp(mid, h * 2) : mid.clone().lerp(tip, (h - 0.5) * 2)).toArray(cols, cols.length));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
      g.rotateY(rY);
      return g.toNonIndexed();
    };
    const openGrass = new THREE.InstancedMesh(
      mergeGeometries([bladeG(0.052, 1, 0, 0.08, 0), bladeG(0.044, 0.85, -0.05, 0.1, 1.1), bladeG(0.044, 0.88, 0.05, -0.1, -1.0)]),
      withWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), tier.ultra ? 'open-grass-u' : 'open-grass',
        tier.ultra
          ? `vec3 ip = instanceMatrix[3].xyz;
         float h = clamp(position.y, 0.0, 1.2);
         float G = windGust(ip.xz, uTime);
         float bend = (0.12 + G * 1.05 + sin(uTime * 3.1 + ip.x * 1.1 - ip.z * 0.85) * 0.07 * (0.3 + G)) * h * h;
         transformed.x += bend * 0.26 * 0.82; transformed.z += bend * 0.26 * 0.57;`
          : `vec3 ip = instanceMatrix[3].xyz;
         float h = clamp(position.y, 0.0, 1.2);
         float bend = (sin(uTime * 1.45 + ip.x * 0.26 + ip.z * 0.19) * 0.6 + 0.3) * h * h;
         transformed.x += bend * 0.22; transformed.z += bend * 0.11;`),
      MAX_GRASS,
    );
    openGrass.frustumCulled = false;

    const openFlowers = new THREE.InstancedMesh(marigoldGeometry(0.08, '#ffffff', rand(77)), marigoldMaterial(), MAX_FLOWERS);
    openFlowers.frustumCulled = false;

    // Discos de agua bioluminiscente para los arroyos serpenteantes y lagunitas del camino.
    const waterDiscGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const waterDiscMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.45, 0.72), transparent: true, opacity: 0.9, depthWrite: false });
    waterDiscMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = `varying vec3 vWPos;\n${sh.vertexShader}`.replace('#include <project_vertex>', 'vec4 wp = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n  wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\n  vWPos = wp.xyz;\n#include <project_vertex>');
      sh.fragmentShader = `uniform float uTime;\nvarying vec3 vWPos;\n${sh.fragmentShader}`.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float w1 = sin(vWPos.x * 1.8 + vWPos.z * 1.4 - uTime * 2.2) * 0.5 + 0.5;
         float w2 = cos(vWPos.x * 3.1 - vWPos.z * 2.7 + uTime * 1.7) * 0.5 + 0.5;
         float bio = smoothstep(0.65, 0.98, w1 * w2);
         ${tier.ultra ? `// Ultra: arruguitas que el viento empuja y destellos que titilan.
         float w3 = sin(dot(vWPos.xz, vec2(0.82, 0.57)) * 5.0 - uTime * 1.6 + sin(vWPos.z * 3.0) * 1.5) * 0.5 + 0.5;
         bio = max(bio, smoothstep(0.86, 1.0, w3) * 0.5);
         vec2 gl = floor(vWPos.xz * 7.0);
         float gh = fract(sin(dot(gl, vec2(12.9898, 78.233))) * 43758.5453);
         bio += step(0.97, gh) * (0.5 + 0.5 * sin(uTime * 3.0 + gh * 90.0)) * 0.6;` : ''}
         diffuseColor.rgb = mix(vec3(0.03, 0.16, 0.28), vec3(0.18, 1.15, 1.75), bio * 0.75 + 0.12);`,
      );
    };
    waterDiscMat.customProgramCacheKey = () => (tier.ultra ? 'open-water-bio-u1' : 'open-water-bio-1');
    const openWater = new THREE.InstancedMesh(waterDiscGeo, waterDiscMat, MAX_WATER);
    openWater.frustumCulled = false;
    openWater.renderOrder = 1;

    const stoneUnitGeo = new THREE.DodecahedronGeometry(0.24, 0);
    stoneUnitGeo.scale(1.3, 0.55, 1.1);
    const stoneReflectionMat = new THREE.MeshLambertMaterial({ color: '#7a7480', flatShading: true });
    stoneReflectionMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = `varying vec3 vStPos;\n${sh.vertexShader}`.replace('#include <project_vertex>', 'vec4 sp = modelMatrix * vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n  sp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#endif\n  vStPos = sp.xyz;\n#include <project_vertex>');
      sh.fragmentShader = `uniform float uTime;\nvarying vec3 vStPos;\n${sh.fragmentShader}`.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float caust = 0.5 + 0.5 * sin(uTime * 2.4 + vStPos.x * 3.8 - vStPos.z * 3.1);
         totalEmissiveRadiance += vec3(0.08, 0.58, 0.92) * caust * 0.25;`,
      );
    };
    stoneReflectionMat.customProgramCacheKey = () => 'stone-caustic-1';
    const openStones = new THREE.InstancedMesh(stoneUnitGeo, stoneReflectionMat, MAX_STONES);
    openStones.frustumCulled = false;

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
    const openFires = new THREE.InstancedMesh(fireCoreGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.35, 0.45) }), MAX_CAMPS);
    openCamps.frustumCulled = false;
    openFires.frustumCulled = false;

    groundRoot.add(openTrunks, openCrowns, openGrass, openFlowers, openWater, openStones, openLamps, openLampHeads, openBridges, openCamps, openFires);

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const crownCols = ['#3d5a33', '#4b6b3b', '#56733f', '#9b72d6', '#a884e0', '#e7a7bd', '#f0bfcf'].map((c) => new THREE.Color(c));
    const flowerCols = [PALETTE.cempasuchil, PALETTE.naranja, PALETTE.amarillo, '#d6246e', '#ff9a1f'].map((c) => new THREE.Color(c));
    let curCx = null;
    let curCz = null;

    function rebuildOpenChunks(cx0, cz0) {
      let nT = 0;
      let nC = 0;
      let nG = 0;
      let nF = 0;
      let nW = 0;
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
        const sz = openStreamZ(kx);
        if (sz >= minZ - 4 && sz <= maxZ + 4 && Math.hypot(kx, sz) > GARDEN_RADIUS + 4) {
          dummy.position.set(kx, 0, sz);
          dummy.rotation.set(0, Math.PI / 2, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          openBridges.setMatrixAt(nB++, dummy.matrix);
        }
      }
      for (let z = minZ; z <= maxZ && nW < MAX_WATER - 30; z += 1.85) {
        const sx = openStreamX(z);
        if (sx >= minX - 4 && sx <= maxX + 4 && Math.hypot(sx, z) > GARDEN_RADIUS + 4) {
          dummy.position.set(sx, 0.038, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(2.45, 1, 2.45);
          dummy.updateMatrix();
          openWater.setMatrixAt(nW++, dummy.matrix);
        }
      }
      for (let x = minX; x <= maxX && nW < MAX_WATER - 14; x += 1.85) {
        const sz = openStreamZ(x);
        if (sz >= minZ - 4 && sz <= maxZ + 4 && Math.hypot(x, sz) > GARDEN_RADIUS + 4) {
          dummy.position.set(x, 0.038, sz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(2.45, 1, 2.45);
          dummy.updateMatrix();
          openWater.setMatrixAt(nW++, dummy.matrix);
        }
        // Continuación infinita del río principal más allá de |x| > 68.
        if (Math.abs(x) > 68 && nW < MAX_WATER - 8) {
          const czMain = creekZ(x);
          if (czMain >= minZ - 4 && czMain <= maxZ + 4) {
            dummy.position.set(x, 0.04, czMain);
            dummy.scale.set(CREEK_HALF * 1.08, 1, CREEK_HALF * 1.08);
            dummy.updateMatrix();
            openWater.setMatrixAt(nW++, dummy.matrix);
          }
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
          const pond = openPondAt(cx, cz);
          if (pond && nW < MAX_WATER) {
            dummy.position.set(pond.x, 0.042, pond.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(pond.r, 1, pond.r);
            dummy.updateMatrix();
            openWater.setMatrixAt(nW++, dummy.matrix);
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
            if (Math.hypot(lx, lz) > GARDEN_RADIUS + 6 && !inWater(lx, lz) && !reserved(lx, lz) && !reserved(lx + 1.8, lz + 1.2)) {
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
            const sc = 0.85 + cr() * 0.55;
            dummy.position.set(tx, 0, tz);
            dummy.rotation.set(0, cr() * Math.PI * 2, 0);
            dummy.scale.setScalar(sc);
            dummy.updateMatrix();
            openTrunks.setMatrixAt(nT++, dummy.matrix);
            colliders.openCircles.push({ x: tx, z: tz, r: 0.48 * sc });
            const blossomKind = cr() < 0.38 ? (cr() < 0.5 ? 3 : 5) : 0;
            for (let c = 0; c < 3 && nC < MAX_CROWNS; c++) {
              dummy.position.set(tx + (cr() - 0.5) * 1.6 * sc, (2.65 + c * 0.45 + cr() * 0.35) * sc, tz + (cr() - 0.5) * 1.6 * sc);
              dummy.rotation.set(0, cr() * 6, 0);
              dummy.scale.set((0.95 + cr() * 0.45) * sc, (0.75 + cr() * 0.25) * sc, (0.95 + cr() * 0.45) * sc);
              dummy.updateMatrix();
              openCrowns.setMatrixAt(nC, dummy.matrix);
              const cIdx = blossomKind ? blossomKind + (c % 2) : (c % 3);
              openCrowns.setColorAt(nC, crownCols[cIdx]);
              nC++;
            }
          }

          // Matitas de pasto en la celda.
          const grassPerCell = Math.floor(MAX_GRASS / 22);
          for (let g = 0; g < grassPerCell && nG < MAX_GRASS; g++) {
            const gx = x0 + cr() * CHUNK;
            const gz = z0 + cr() * CHUNK;
            if (Math.hypot(gx, gz) < GARDEN_RADIUS + 0.5 || inWater(gx, gz)) continue;
            dummy.position.set(gx, 0, gz);
            dummy.rotation.set((cr() - 0.5) * 0.2, cr() * Math.PI * 2, (cr() - 0.5) * 0.2);
            dummy.scale.set(1 + cr() * 0.8, 0.25 + cr() * 0.42, 1);
            dummy.updateMatrix();
            openGrass.setMatrixAt(nG, dummy.matrix);
            colTmp.setHSL(0.23 + cr() * 0.08, 0.38 + cr() * 0.2, 0.46 + cr() * 0.18);
            openGrass.setColorAt(nG, colTmp);
            nG++;
          }

          // Manchones de cempasúchil silvestre.
          const fxCenter = x0 + CHUNK * (0.25 + cr() * 0.5);
          const fzCenter = z0 + CHUNK * (0.25 + cr() * 0.5);
          for (let f = 0; f < 26 && nF < MAX_FLOWERS; f++) {
            const a = cr() * Math.PI * 2;
            const d = Math.sqrt(cr()) * 5.5;
            const fx = fxCenter + Math.cos(a) * d;
            const fz = fzCenter + Math.sin(a) * d;
            if (Math.hypot(fx, fz) < GARDEN_RADIUS + 1 || inWater(fx, fz) || reserved(fx, fz)) continue;
            dummy.position.set(fx, 0.18 + cr() * 0.18, fz);
            dummy.rotation.set((cr() - 0.5) * 0.4, cr() * 6, (cr() - 0.5) * 0.4);
            dummy.scale.setScalar(0.75 + cr() * 0.75);
            dummy.updateMatrix();
            openFlowers.setMatrixAt(nF, dummy.matrix);
            openFlowers.setColorAt(nF, flowerCols[(f + Math.abs(cx + cz)) % flowerCols.length]);
            nF++;
          }
        }
      }

      openTrunks.count = nT;
      openCrowns.count = nC;
      openGrass.count = nG;
      openFlowers.count = nF;
      openWater.count = nW;
      openStones.count = nS;
      openLamps.count = nL;
      openLampHeads.count = nL;
      openBridges.count = nB;
      openCamps.count = nCp;
      openFires.count = nCp;
      openTrunks.instanceMatrix.needsUpdate = true;
      openCrowns.instanceMatrix.needsUpdate = true;
      if (openCrowns.instanceColor) openCrowns.instanceColor.needsUpdate = true;
      openGrass.instanceMatrix.needsUpdate = true;
      if (openGrass.instanceColor) openGrass.instanceColor.needsUpdate = true;
      openFlowers.instanceMatrix.needsUpdate = true;
      if (openFlowers.instanceColor) openFlowers.instanceColor.needsUpdate = true;
      openWater.instanceMatrix.needsUpdate = true;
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
      blossomPetals.position.set(px, 0, pz);
      if (sky.userData.flies) sky.userData.flies.position.set(px, 0, pz);
      const cx = Math.floor(px / CHUNK);
      const cz = Math.floor(pz / CHUNK);
      if (cx !== curCx || cz !== curCz || openDirty) {
        openDirty = false;
        curCx = cx;
        curCz = cz;
        rebuildOpenChunks(cx, cz);
      }
    };
    updateOpen(SPAWN.x, SPAWN.z);
  }

  function setSkyMood(mode = 'night') {
    const U = sky.material.uniforms;
    if (mode === 'sunset') {
      U.top.value.set('#1b1038');
      U.mid.value.set('#5e2366');
      U.low.value.set('#d4486a');
      U.horizon.value.set('#ffb347');
      warmFill.intensity = 1.65;
    } else if (mode === 'meteors') {
      U.top.value.set('#050418');
      U.mid.value.set('#1f1246');
      U.low.value.set('#7a2868');
      U.horizon.value.set('#e87838');
      warmFill.intensity = 1.25;
    } else {
      U.top.value.set('#0c0824');
      U.mid.value.set('#34195e');
      U.low.value.set('#a3337a');
      U.horizon.value.set('#ff8a3d');
      warmFill.intensity = 1.2;
    }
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

  return { colliders, animated, walkable, ground: groundRoot, deck, sky, stars: sky.userData.stars, moon, hemi, moonLight, warmFill, fog, flies: sky.userData.flies, updateOpen, setSkyMood, setQuality };
}
