// El Fausto gigante: 112 metros de perro negro, sentado atrás del salón, mirando el jardín. La piel es una escultura propia
// (guardianshape.js → src/modelos/guardian.bin); acá se le suman las orejas, los ojos con sus párpados, las uñas, la cola, el collar
// rojo y la chapita con forma de hueso, todo en **una sola malla y un solo shader**.
//
// Respira, parpadea, mueve las orejas, golpea la cola contra el piso y te sigue con la mirada; si estás a sus pies,
// agacha la cabeza para verte. Cuando lo acariciás, una ola de luz le sube por el pelo desde tu mano hasta las orejas.
// El claro donde está sentado (flores, velas, la ofrenda) es guardianglade.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime } from './world.js';
import { uFrost } from './flora.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { MOON } from './horizon.js';
import { readPack } from '../meshpack.js';
import { Spring } from './spring.js';
import { GUARD, GUARD_YAW, HEAD, EYES, headWorld } from './guardianplan.js';
import MODEL from '../modelos/guardian.bin?url';

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Qué es cada vértice (`aG.x`).
const FUR = 0;
const EYE = 1;
const LID = 2;
const COLLAR = 3;
const METAL = 4;
const CLAW = 5;

// Cuánto acompaña a la cabeza cada punto: 0 en el pecho, 1 en el cráneo, repartido a lo largo del cuello.
export function headWeight(y, z) {
  const [, ay, az] = [0, 0.67, 0.0];
  const [by, bz] = [0.845, 0.065];
  const t = ((y - ay) * (by - ay) + (z - az) * (bz - az)) / ((by - ay) ** 2 + (bz - az) ** 2);
  return smooth(0, 1, t);
}

// ---------- las piezas ----------
function piece(g, kind, { ao = 1, weight = null, special = null, uv = null } = {}) {
  const p = g.attributes.position;
  const n = p.count;
  const G = new Float32Array(n * 4);
  const U = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    G[i * 4] = kind;
    G[i * 4 + 1] = typeof ao === 'function' ? ao(x, y, z, i) : ao;
    G[i * 4 + 2] = weight ? weight(x, y, z, i) : headWeight(y, z);
    G[i * 4 + 3] = special ? special(x, y, z, i) : 0;
    if (uv) { const [a, b] = uv(x, y, z, i); U[i * 2] = a; U[i * 2 + 1] = b; }
  }
  g.setAttribute('aG', new THREE.BufferAttribute(G, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aG', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
}

function skin(part) {
  const g = new THREE.BufferGeometry();
  const k = part.extra.k;
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(part.position, (v) => v / k), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(part.normal, (v) => v / 127), 3));
  g.setIndex(new THREE.BufferAttribute(part.index, 1));
  return piece(g, FUR, { ao: (x, y, z, i) => part.color[i * 3] / 255 });
}

// Un tubo que sigue una lista de puntos: { p, r: [ancho, alto], up }. Devuelve además a qué altura del recorrido va cada vértice.
function tube(steps, seg) {
  const pos = [];
  const at = [];
  const idx = [];
  const T = new THREE.Vector3();
  const S = new THREE.Vector3();
  const N = new THREE.Vector3();
  steps.forEach((s, i) => {
    const a = steps[Math.max(0, i - 1)].p;
    const b = steps[Math.min(steps.length - 1, i + 1)].p;
    T.subVectors(b, a).normalize();
    S.crossVectors(s.up, T).normalize();
    N.crossVectors(T, S);
    for (let j = 0; j < seg; j++) {
      const an = (j / seg) * TAU;
      const [u, v] = [Math.cos(an) * s.r[0], Math.sin(an) * s.r[1] + (s.cup || 0) * Math.cos(an) ** 2 * s.r[0]];
      pos.push(s.p.x + S.x * u + N.x * v, s.p.y + S.y * u + N.y * v, s.p.z + S.z * u + N.z * v);
      at.push(i / (steps.length - 1), Math.sin(an));
      if (i) { const k = (i - 1) * seg; const j2 = (j + 1) % seg; idx.push(k + j, k + j2, k + seg + j, k + seg + j, k + j2, k + seg + j2); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, at };
}

const V = (a) => new THREE.Vector3(...a);
const curveOf = (list) => new THREE.CatmullRomCurve3(list.map(V));
// Las orejas, como en su foto: anchas, nacen arriba, salen para el costado y a mitad de camino se doblan y caen. No son iguales: una
// siempre más alta que la otra (`k`: cuánto cae). Se arman entre dos bordes: el de arriba (que da toda la vuelta) y el de abajo.
export const EAR = { x: 0.38, y: 0.22, z: 0.03 };
function ear(sd, n, seg) {
  const k = sd > 0 ? 1 : 0;
  const m = (a, b) => a.map((v, i) => v + (b[i] - v) * k);
  const top = curveOf([[0.16, 0.33, 0.0], [0.4, 0.43, 0.0], m([0.68, 0.52, 0], [0.62, 0.42, 0.02]), m([0.93, 0.46, 0.05], [0.82, 0.31, 0.07]), m([1.08, 0.26, 0.12], [0.93, 0.08, 0.13]), m([1.1, 0.06, 0.16], [0.95, -0.17, 0.16]), m([1.03, -0.09, 0.17], [0.87, -0.34, 0.17])]);
  const low = curveOf([[0.44, -0.04, 0.1], [0.48, 0.08, 0.13], m([0.6, 0.18, 0.12], [0.55, 0.1, 0.14]), m([0.71, 0.21, 0.14], [0.61, 0.08, 0.18]), m([0.79, 0.12, 0.19], [0.65, -0.05, 0.21]), m([0.86, 0.0, 0.2], [0.71, -0.2, 0.21]), m([0.96, -0.1, 0.19], [0.79, -0.345, 0.19])]);
  const pos = [];
  const at = [];
  const idx = [];
  const [A, B, Q, T, N, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), [0, 0, 0]];
  const mid = (t, o) => { top.getPoint(t, A); low.getPoint(t, B); return o.addVectors(A, B).multiplyScalar(0.5); };
  const ahead = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    mid(Math.min(1, t + 0.02), ahead);
    mid(Math.max(0, t - 0.02), Q);
    T.subVectors(ahead, Q).normalize();
    mid(t, Q);
    A.sub(Q); // de la mitad al borde de arriba
    const round = Math.sqrt(Math.max(0.0004, 1 - smooth(0.7, 1, t) ** 2.4)); // la punta, redondeada
    N.crossVectors(T, A).normalize();
    if (N.z < 0) N.negate();
    const th = 0.03 * (1 - 0.5 * t) * (0.4 + 0.6 * round);
    const belly = (0.1 + 0.1 * smooth(0.25, 0.6, t)) * round;
    for (let j = 0; j < seg; j++) {
      const an = (j / seg) * TAU;
      const u = Math.cos(an);
      const v = Math.sin(an) * th + (1 - u * u) * belly * A.length();
      const e = headWorld(sd * (Q.x + A.x * u * round + N.x * v), Q.y + A.y * u * round + N.y * v, Q.z + A.z * u * round + N.z * v, out);
      pos.push(...e);
      at.push(t, Math.sin(an));
      if (i) { const p = (i - 1) * seg; const j2 = (j + 1) % seg; if (sd > 0) idx.push(p + j, p + j2, p + seg + j, p + seg + j, p + j2, p + seg + j2); else idx.push(p + j, p + seg + j, p + j2, p + seg + j, p + seg + j2, p + j2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return piece(g, FUR, { weight: () => 1, special: (x, y, z, i) => sd * (0.001 + at[i * 2] ** 1.3), ao: (x, y, z, i) => { const t = at[i * 2]; const inside = Math.max(0, -at[i * 2 + 1]); return 1 - 0.4 * (1 - smooth(0, 0.2, t)) - 0.55 * inside; } });
}

const EYE_AT = (sd) => { const o = headWorld(sd * EYES.x, EYES.y, EYES.z); return V(o); };
function eyes(rich) {
  const list = [];
  const R = EYES.r * HEAD.W;
  const tilt = new THREE.Matrix4().makeRotationX(HEAD.pitch);
  for (const sd of [1, -1]) {
    const c = EYE_AT(sd);
    const ball = new THREE.SphereGeometry(R, rich ? 36 : 22, rich ? 24 : 16).rotateX(Math.PI / 2).applyMatrix4(tilt).translate(c.x, c.y, c.z);
    list.push(piece(ball, EYE, { weight: () => 1, special: () => sd }));
    // Los párpados: dos cascaritas alrededor del ojo. El de arriba cae para adentro (mirada mansa); al parpadear, baja.
    for (const up of [1, -1]) {
      const g = new THREE.SphereGeometry(R * (up > 0 ? 1.115 : 1.09), rich ? 30 : 20, rich ? 14 : 9, 0, TAU, 0, Math.PI / 2);
      const rim = new THREE.CylinderGeometry(R * (up > 0 ? 1.115 : 1.09), R * 0.97, R * 0.03, rich ? 30 : 20, 1, true).translate(0, -R * 0.013, 0);
      const lidG = mergeGeometries([g, rim]);
      if (up < 0) lidG.rotateX(Math.PI);
      // El corte del párpado, inclinado: más bajo del lado de afuera.
      lidG.rotateZ(sd * (up > 0 ? -0.33 : -0.16));
      lidG.rotateX(up > 0 ? -0.46 : 0.62);
      lidG.applyMatrix4(tilt).translate(c.x, c.y, c.z);
      list.push(piece(lidG, LID, { weight: () => 1, special: () => sd * (up > 0 ? 1 : 0.45), ao: (x, y, z) => 0.55 + 0.45 * smooth(0.6, 1.1, (z - c.z) / R) }));
    }
  }
  return list;
}

function claws() {
  const list = [];
  for (const [x0, z0, w, h, l] of [[0.083, 0.102, 0.043, 0.027, 0.052], [0.158, 0.008, 0.039, 0.024, 0.05]]) for (const sd of [1, -1]) for (const t of [-1.5, -0.5, 0.5, 1.5]) {
    const g = new THREE.ConeGeometry(w * 0.13, l * 0.42, 14, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) / (l * 0.42) + 0.5; p.setZ(i, p.getZ(i) - k * k * l * 0.09); }
    g.rotateX(Math.PI / 2 + 0.42).translate(sd * x0 + t * w * 0.5, h * 0.52, z0 + l * (1.33 - Math.abs(t) * 0.17));
    g.computeVertexNormals();
    list.push(piece(g, CLAW, { weight: () => 0, uv: (x, y, z) => [0, clamp01((z - z0 - l * 0.9) / (l * 0.65))] }));
  }
  return list;
}

// La cola, apoyada en el piso, da la vuelta por su costado: la punta se ve desde adelante.
export const TAIL = { x: 0.0, z: -0.36 };
function tail(rich) {
  const curve = new THREE.CatmullRomCurve3([[0, 0.085, -0.345], [0.03, 0.05, -0.41], [0.12, 0.03, -0.455], [0.225, 0.026, -0.4], [0.292, 0.023, -0.28], [0.32, 0.02, -0.14], [0.335, 0.017, -0.02], [0.375, 0.015, 0.06]].map(V));
  const n = rich ? 34 : 18;
  const steps = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = (0.031 - 0.02 * t) * Math.sqrt(Math.max(0, 1 - t ** 9)) + 0.0004;
    const p = curve.getPointAt(t);
    p.y = Math.max(p.y, r * 0.9);
    steps.push({ p, r: [r, r], up: new THREE.Vector3(0, 1, 0) });
  }
  const { g, at } = tube(steps, rich ? 14 : 8);
  return piece(g, FUR, { weight: () => 0, special: (x, y, z, i) => 2 + at[i * 2], ao: (x, y) => 0.35 + 0.65 * smooth(0.0, 0.035, y) });
}

// El collar rojo: una cinta ancha que da la vuelta apoyada en el cuello (los puntos salen de la escultura), con su costura y la argolla.
function collar(ring, front) {
  const list = [];
  const n = ring.length;
  const pos = [];
  const uv = [];
  const idx = [];
  const W = 0.0125;
  const T = 0.0042;
  const prof = [[-1, 0], [-0.94, 0.8], [-0.7, 1], [0, 1.08], [0.7, 1], [0.94, 0.8], [1, 0]];
  const tl = HEAD.collar.tilt;
  const axis = V([0, Math.cos(tl), Math.sin(tl)]);
  for (let i = 0; i <= n; i++) {
    const [x, y, z, nx, ny, nz] = ring[i % n];
    for (const [a, b] of prof) {
      pos.push(x + axis.x * a * W + nx * (b * T - 0.002), y + axis.y * a * W + ny * (b * T - 0.002), z + axis.z * a * W + nz * (b * T - 0.002));
      uv.push(i / n, a);
    }
    if (i) for (let j = 0; j < prof.length - 1; j++) { const a = (i - 1) * prof.length + j; const b = i * prof.length + j; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  list.push(piece(g, COLLAR, { uv: (x, y, z, i) => [uv[i * 2], uv[i * 2 + 1]] }));
  // La argolla y la chapita en forma de hueso, colgadas adelante y apoyadas en el pecho.
  const [fx, fy, fz] = ring[0];
  const wg = headWeight(fy, fz);
  const K = 1.9;
  const chest = (y) => { const i = front.findIndex((q) => q[0] <= y); return i > 0 ? front[i][1] : fz; };
  const len = 0.062 * K;
  const [z0, z1] = [Math.max(fz + 0.007, chest(fy - 0.016) + 0.004), Math.max(chest(fy - len * 0.55), chest(fy - len)) + 0.005];
  const lean = Math.atan2(z1 - z0, len);
  const metal = (geo) => { geo.scale(K, K, K).rotateX(-lean).translate(fx, fy - 0.006, z0); list.push(piece(geo, METAL, { weight: () => wg, uv: (x, y) => [(x - fx) / (0.0135 * K), (fy - 0.006 - 0.0345 * K * Math.cos(lean) - y) / (0.021 * K * Math.cos(lean))] })); };
  metal(new THREE.TorusGeometry(0.0085, 0.0014, 10, 32).rotateY(0.3).translate(0, -0.007, 0));
  const s = new THREE.Shape();
  // Un hueso parado: dos bolitas arriba, dos abajo y la caña en el medio.
  const [a, b, r] = [0.0062, 0.0165, 0.0068];
  s.moveTo(-0.0052, -b + 0.0055);
  s.lineTo(-0.0052, b - 0.0055);
  s.absarc(-a, b, r, -Math.PI * 0.45, Math.PI * 0.42, true);
  s.absarc(a, b, r, Math.PI * 0.58, -Math.PI * 0.55, true);
  s.lineTo(0.0052, -b + 0.0055);
  s.absarc(a, -b, r, Math.PI * 0.55, -Math.PI * 0.42, true);
  s.absarc(-a, -b, r, -Math.PI * 0.58, -Math.PI * 1.55, true);
  const bone = new THREE.ExtrudeGeometry(s, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0013, bevelSize: 0.0013, bevelSegments: 3, curveSegments: 14 });
  metal(bone.translate(0, -0.0345, 0));
  return list;
}

function assemble(parts, rich) {
  const P = rich ? parts.piel : parts.lejos;
  const list = [skin(P), ear(1, rich ? 26 : 14, rich ? 18 : 10), ear(-1, rich ? 26 : 14, rich ? 18 : 10), ...eyes(rich), ...claws(), tail(rich), ...collar(parts.piel.extra.ring, parts.piel.extra.front)];
  const g = mergeGeometries(list);
  for (const q of list) q.dispose();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.75);
  return g;
}

// El nombre, grabado en la chapita.
function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff';
  g.font = '700 50px "Nunito", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '6px';
  g.fillText('FAUSTO', 130, 35);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

// ---------- el shader ----------
const f = (v) => v.toFixed(5);
const vec = (a) => `vec3(${a.map(f).join(', ')})`;
const EC = EYE_AT(1);
const NOISE3 = /* glsl */ `float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export function guardianMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec4 aG;
      uniform vec4 uHead; uniform float uBreath; uniform vec2 uEar; uniform float uBlink; uniform float uTail; uniform float uTime;
      varying vec3 vP; varying vec3 vN; varying vec3 vR; varying vec3 vW; varying vec4 vG; varying vec2 vU; varying vec2 vS;
      ${NOISE3}
      const float H = ${f(GUARD.H)};
      vec3 rx(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
      vec3 ry(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
      vec3 rz(vec3 p, float a){ float s = sin(a), c = cos(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
      void main(){
        vec3 p = position; vec3 n = normal;
        vP = position; vR = normal; vG = aG; vU = uv;
        vS = vec2(n3(position * H * 0.22), n3(position * H * 0.12));
        if (aG.x > 1.5 && aG.x < 2.5) {
          // Los párpados giran sobre el ojo.
          vec3 e = vec3(sign(aG.w) * ${f(EC.x)}, ${f(EC.y)}, ${f(EC.z)});
          float a = abs(aG.w) > 0.7 ? uBlink * 1.02 : -uBlink * 0.36;
          p = e + rx(p - e, a); n = rx(n, a);
        } else if (aG.x < 0.5 && abs(aG.w) > 1.5) {
          // La cola barre el piso.
          float k = aG.w - 2.0;
          vec3 o = vec3(${f(TAIL.x)}, 0.0, ${f(TAIL.z)});
          float a = uTail * k * k;
          p = o + ry(p - o, a); n = ry(n, a);
        } else if (aG.x < 0.5 && abs(aG.w) > 0.0005) {
          // Las orejas: suben y bajan desde la base, y la punta llega tarde.
          float sd = sign(aG.w); float k = abs(aG.w);
          vec3 o = ${vec(headWorld(EAR.x, EAR.y, EAR.z))}; o.x *= sd;
          float a = (sd > 0.0 ? uEar.x : uEar.y) * k + sin(uTime * 0.7 + sd + k * 2.0) * 0.02 * k;
          p = o + rz(p - o, a * sd); n = rz(n, a * sd);
        }
        // Respira: el pecho y las costillas se abren.
        float br = exp(-dot((position - vec3(0.0, 0.5, 0.0)) * vec3(4.5, 4.2, 5.0), (position - vec3(0.0, 0.5, 0.0)) * vec3(4.5, 4.2, 5.0)));
        p += (normal * 0.007 + vec3(0.0, 0.0035, 0.0)) * uBreath * br * step(aG.x, 0.5);
        p.y += uBreath * 0.0022 * smoothstep(0.4, 0.8, position.y);
        // El cuello lleva la cabeza: cada tramo gira un poco.
        vec3 o = ${vec(HEAD.pivot)};
        vec3 q = p - o;
        q = rz(rx(q, uHead.y * aG.z), uHead.z * aG.z); q = ry(q, uHead.x * aG.z);
        n = rz(rx(n, uHead.y * aG.z), uHead.z * aG.z); n = ry(n, uHead.x * aG.z);
        p = o + q;
        vN = normalize(mat3(modelMatrix) * n);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime; uniform vec3 uFog; uniform float uDen; uniform float uFrost; uniform vec3 uSun; uniform vec3 uMoon; uniform vec3 uFace; uniform vec3 uGaze;
      uniform vec4 uWave; uniform float uGlow; uniform float uCalm; uniform sampler2D uTag; uniform float uShow; uniform float uCandle; uniform float uBreath;
      varying vec3 vP; varying vec3 vN; varying vec3 vR; varying vec3 vW; varying vec4 vG; varying vec2 vU; varying vec2 vS;
      ${DAY_GLSL}
      const float H = ${f(GUARD.H)};
      ${NOISE3}
      vec3 toHead(vec3 p){ vec3 q = (p - ${vec(HEAD.c)}) / ${f(HEAD.W)}; float s = ${f(Math.sin(HEAD.pitch))}, c = ${f(Math.cos(HEAD.pitch))}; return vec3(q.x, q.y * c + q.z * s, q.z * c - q.y * s); }
      vec3 dirHead(vec3 d){ float s = ${f(Math.sin(HEAD.pitch))}, c = ${f(Math.cos(HEAD.pitch))}; return vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s); }
      // El cielo que se refleja en lo brilloso (el pelo mojado de luz, los ojos, la nariz, el metal).
      vec3 skyAt(vec3 d){
        float y = d.y;
        vec3 night = mix(vec3(0.05, 0.045, 0.12), vec3(0.03, 0.045, 0.14), smoothstep(-0.1, 0.8, y)) + vec3(0.1, 0.07, 0.12) * exp(-max(y, 0.0) * 5.0);
        night += vec3(0.42, 0.44, 0.62) * pow(clamp(dot(d, uMoon), 0.0, 1.0), 18.0);
        vec3 day = mix(uSkyLo, uSkyHi, smoothstep(0.0, 0.7, y));
        vec3 c = mix(night, day, uDay);
        vec3 low = mix(mix(vec3(0.16, 0.085, 0.03), vec3(0.3, 0.26, 0.12), uDay), uFog * 0.55, smoothstep(0.05, 0.5, vP.y)); // el claro florecido, abajo; desde arriba, la bruma
        return mix(low, c, smoothstep(-0.25, 0.08, y));
      }
      void main(){
        float kind = floor(vG.x + 0.5);
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float ao = vG.y;
        vec3 h = toHead(vP);
        float head = smoothstep(0.35, 0.9, vG.z);
        vec3 key = normalize(mix(uMoon, uSun, smoothstep(0.02, 0.3, uDay)));
        vec3 keyC = mix(vec3(0.5, 0.56, 0.86) * 0.62, uDayTint * 0.78, uDay);
        vec3 amb = mix(vec3(0.16, 0.15, 0.3), mix(uSkyLo, uSkyHi, 0.5) * 0.8, uDay);
        vec3 bounce = mix(vec3(0.55, 0.28, 0.085), vec3(0.5, 0.42, 0.2), uDay); // lo que sube del claro: velas de noche, flores de día
        vec3 col; vec3 spec = vec3(0.0); vec3 emi = vec3(0.0);
        float px = dist * 0.0012; // metros por píxel, más o menos
        float fur = 0.0; float strandK = 0.0;

        if (kind < 0.5 || kind == 2.0) {
          // ---- el pelo: corto, negro y brilloso
          fur = 1.0;
          // Para dónde está peinado: en el cuerpo, para abajo; en la cara, desde la nariz hacia atrás.
          vec3 flow = normalize(mix(vec3(vP.x * 0.6, -1.0, -0.25), vec3(vP.x * 2.0, 0.12, -1.0), head));
          vec3 T = normalize(flow - vR * dot(flow, vR));
          vec3 m = vP * H;
          m += (vS.x - 0.5) * 2.2;
          vec3 qb = m * vec3(1.0, 0.085, 1.0);
          vec3 qh = m * vec3(1.0, 1.0, 0.085);
          vec3 abc = vec3(0.5);
          if (head < 0.995) abc = vec3(n3(qb * 1.5), n3(qb * 5.5), n3(qb * 21.0));
          if (head > 0.005) abc = mix(abc, vec3(n3(qh * 1.7), n3(qh * 5.5), n3(qh * 21.0)), head);
          float a = abc.x, b = abc.y, c = abc.z;
          float kb = clamp(1.3 - px * 6.0, 0.0, 1.0);
          float kc = clamp(1.3 - px * 24.0, 0.0, 1.0);
          float strand = (a - 0.5) * 0.7 + (b - 0.5) * 0.75 * kb + (c - 0.5) * 0.8 * kc;
          strandK = strand;
          vec3 base = vec3(0.021, 0.019, 0.023) * (1.0 + strand * 1.1);
          // El sol le aclara un poco las puntas del lomo; los codos y los dedos, apenas gastados.
          base = mix(base, vec3(0.05, 0.034, 0.026), 0.35 * smoothstep(0.55, 0.9, vS.y));
          float white = 0.0;
          // La mancha blanca del pecho, con su puntito negro en el medio.
          float ch = step(0.05, vP.z) * (1.0 - head) * step(abs(vP.x), 0.075) * step(abs(vP.y - 0.465), 0.07);
          if (ch > 0.0) {
            // Ancha arriba, con una muesca, y en punta hacia abajo; en el medio, el lunar negro.
            vec2 cp = vec2(vP.x, vP.y - 0.462) + (vec2(n3(m * 0.42), n3(m * 0.42 + 9.0)) - 0.5) * 0.017;
            float d0 = length((cp - vec2(0.0, 0.007)) / vec2(0.034, 0.018));
            float d1 = length((cp + vec2(0.003, 0.012)) / vec2(0.02, 0.03));
            float k0 = clamp(0.5 + (d1 - d0) * 1.1, 0.0, 1.0);
            d0 = mix(d1, d0, k0) - k0 * (1.0 - k0) * 0.45;
            float patch0 = 1.0 - smoothstep(0.72, 1.14, d0 + strand * 0.3);
            patch0 *= smoothstep(0.5, 1.2, length((cp - vec2(-0.004, 0.025)) / vec2(0.0065, 0.011)) + strand * 0.3);
            patch0 *= smoothstep(0.62, 1.2, length((cp - vec2(0.004, -0.004)) / vec2(0.0085, 0.0115)) + strand * 0.3);
            white = max(white, patch0);
          }
          // Las canas del mentón y de los labios.
          float gr = head * smoothstep(0.35, 0.75, h.z) * (1.0 - smoothstep(-0.47, -0.36, h.y + (a - 0.5) * 0.1));
          white = max(white, gr * (0.3 + 0.7 * smoothstep(0.28, 0.72, a * 0.25 + b * 0.35 + c * 0.4)));
          col = mix(base, mix(vec3(0.6, 0.6, 0.66), vec3(0.56, 0.52, 0.48), uDay) * (0.82 + strand * 0.5), white * step(abs(vG.w), 0.0005));
          // La trufa: negra, húmeda y con granito.
          float nz = 1.0 - smoothstep(0.98, 1.1, length((h - vec3(0.0, -0.06, 1.235)) / vec3(0.172, 0.13, 0.105)));
          nz *= head * step(1.12, h.z) * step(abs(vG.w), 0.0005);
          float hole = nz * (1.0 - smoothstep(0.55, 1.05, length((vec2(abs(h.x), h.y) - vec2(0.082, -0.082)) / vec2(0.044, 0.036))));
          hole = max(hole, nz * (1.0 - smoothstep(0.004, 0.014, abs(h.x))) * smoothstep(-0.03, -0.08, h.y) * 0.8);
          col = mix(col, vec3(0.016, 0.015, 0.018) * (0.7 + 0.6 * c), nz);
          col *= 1.0 - 0.92 * hole;
          // Adentro de las orejas, piel oscura.
          float inEar = step(0.0005, abs(vG.w)) * step(abs(vG.w), 1.5) * (1.0 - smoothstep(0.5, 0.95, ao));
          col = mix(col, vec3(0.05, 0.028, 0.03), inEar * 0.6);
          if (kind == 2.0) col = mix(col, vec3(0.012), 0.35);
          // El relieve de los mechones.
          N = normalize(N + (vec3(a, b, c) - 0.5) * vec3(0.32, 0.22 * kb, 0.18 * kc) * (1.0 - nz) * (1.0 - 0.6 * white));
          vec3 Tw = vec3(T.x * uFace.z + T.z * uFace.x, T.y, T.z * uFace.z - T.x * uFace.x);
          // Brillo de pelo: una franja a lo largo de cada luz.
          vec3 hk = normalize(key + V);
          float th = dot(Tw, hk) + strand * 0.22;
          float hair = pow(clamp(1.0 - th * th, 0.0, 1.0), 26.0) * smoothstep(-0.15, 0.35, dot(N, key));
          vec3 hf = normalize(uFace + vec3(0.0, 0.55, 0.0) + V);
          float tf = dot(Tw, hf) + strand * 0.25;
          float hair2 = pow(clamp(1.0 - tf * tf, 0.0, 1.0), 14.0) * clamp(dot(N, normalize(uFace + vec3(0.0, 0.6, 0.0))), 0.0, 1.0);
          float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
          vec3 R = reflect(-V, normalize(mix(N, normalize(vN), 0.4)));
          spec += keyC * hair * mix(0.34, 0.095 - 0.03 * head, uDay) * (0.6 + strand);
          spec += amb * hair2 * mix(0.75, 0.12, uDay) * (0.7 + strand * 0.8);
          spec += skyAt(R) * (0.055 + 0.5 * fr) * (0.75 + strand * 0.6) * ao * mix(1.0, 0.27, uDay);
          float wet = nz * (1.0 - hole);
          spec += wet * (skyAt(R) * mix(0.3, 0.14, uDay) + keyC * pow(clamp(dot(N, hk), 0.0, 1.0), 60.0) * 1.2 + vec3(1.0, 0.8, 0.55) * pow(clamp(dot(R, normalize(uFace + vec3(0.25, 0.75, 0.0))), 0.0, 1.0), 40.0) * 0.5);
          // A contraluz, el borde se enciende: la luna le dibuja la silueta.
          float back = pow(1.0 - clamp(dot(normalize(vN), V), 0.0, 1.0), 3.2);
          emi += keyC * back * (0.35 + 0.65 * clamp(dot(-V, key), 0.0, 1.0)) * smoothstep(-0.25, 0.6, dot(normalize(vN), key)) * mix(0.95, 0.6, uDay) * (0.8 + strand);
        } else if (kind == 1.0) {
          // ---- los ojos: color miel, con la pupila que te sigue
          vec3 d = dirHead(normalize(vR));
          vec3 g0 = uGaze; g0.x += -sign(vG.w) * 0.05; g0 = normalize(g0);
          float ang = acos(clamp(dot(d, g0), -1.0, 1.0));
          vec3 ux = normalize(cross(vec3(0.0, 1.0, 0.0), g0)); vec3 uy = cross(g0, ux);
          vec2 e = vec2(dot(d, ux), dot(d, uy));
          float th = atan(e.y, e.x + 1e-5);
          float R0 = 0.78; float pr = mix(0.44, 0.45, uDay);
          float fib = n3(vec3(cos(th) * 7.0, sin(th) * 7.0, ang * 3.0)) * 0.6 + n3(vec3(cos(th) * 19.0, sin(th) * 19.0, ang * 5.0)) * 0.4;
          vec3 iris = mix(vec3(0.15, 0.052, 0.014), vec3(0.5, 0.2, 0.045), smoothstep(0.15, 0.95, fib * 0.75 + (0.3 - e.y * 0.55)));
          iris *= mix(1.0, 0.5, uDay) * mix(1.0, 0.22, smoothstep(0.62, 0.78, ang)) * mix(0.55, 1.0, smoothstep(pr, pr + 0.14, ang));
          col = mix(iris, vec3(0.05, 0.03, 0.026), smoothstep(R0 - 0.03, R0 + 0.03, ang));
          col = mix(vec3(0.004), col, smoothstep(pr - 0.025, pr + 0.025, ang));
          // Una luz tibia propia, apenas: de lejos se ven dos farolitos mansos.
          emi += iris * smoothstep(pr - 0.02, pr + 0.05, ang) * (1.0 - smoothstep(R0 - 0.05, R0, ang)) * mix(0.3, 0.12, uDay) * (1.0 + uGlow);
          vec3 R = reflect(-V, N);
          spec += skyAt(R) * mix(1.0, 0.34, uDay) * (0.1 + 0.4 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0));
          // El brillo de la mirada: una ventanita de luz arriba y otra más chica abajo.
          vec3 dw = normalize(V + vec3(0.0, 0.75, 0.0) + cross(V, vec3(0.0, 1.0, 0.0)) * 0.35);
          spec += vec3(1.0, 0.95, 0.88) * smoothstep(mix(0.988, 0.9925, uDay), mix(0.994, 0.996, uDay), dot(N, dw)) * mix(1.15, 0.8, uDay);
          vec3 dw2 = normalize(V - vec3(0.0, 0.45, 0.0) - cross(V, vec3(0.0, 1.0, 0.0)) * 0.3);
          spec += vec3(1.0, 0.8, 0.55) * smoothstep(0.95, 1.0, dot(N, dw2)) * 0.22;
          ao = 0.5 + 0.5 * smoothstep(-0.2, 0.75, d.z);
          col *= ao;
        } else if (kind == 3.0) {
          // ---- el collar: lona roja con costura
          vec2 u = vec2(vU.x * 240.0, vU.y);
          float w = sin(u.x * 6.2832 * 0.5 + floor(u.y * 6.0) * 3.1416) * clamp(1.2 - px * 5.0, 0.0, 1.0);
          col = vec3(0.42, 0.024, 0.045) * (0.86 + 0.14 * w) * (0.9 + 0.2 * n3(vP * 420.0));
          float st = step(0.72, abs(u.y)) * step(abs(u.y), 0.82) * smoothstep(0.3, 0.42, abs(fract(u.x * 0.32) - 0.5) + 0.12);
          col = mix(col, vec3(0.62, 0.36, 0.2), st * 0.8);
          ao = 0.8;
          spec += skyAt(reflect(-V, N)) * 0.05;
        } else if (kind == 4.0) {
          // ---- la chapita: bronce gastado, con su nombre
          float tx = texture2D(uTag, vec2(0.5 + vU.y * 0.5, 0.5 + vU.x * 1.05)).r * step(abs(vU.y), 1.0) * step(abs(vU.x), 0.46) * step(0.6, dot(vR, vec3(0.0, 0.0, 1.0)));
          vec3 R = reflect(-V, normalize(N + (n3(vP * 900.0) - 0.5) * 0.12));
          vec3 tint = vec3(0.86, 0.55, 0.2) * (0.8 + 0.3 * n3(vP * 260.0));
          col = tint * 0.16;
          spec += tint * (skyAt(R) * 1.15 + bounce * 0.42 * (0.5 - 0.5 * R.y) + keyC * pow(clamp(dot(R, key), 0.0, 1.0), 24.0) * 1.4 + vec3(1.0, 0.82, 0.55) * pow(clamp(dot(R, normalize(uFace + vec3(0.0, 0.5, 0.0))), 0.0, 1.0), 6.0) * 0.32);
          col *= 1.0 - tx * 0.85; spec *= 1.0 - tx * 0.86;
          ao = 1.0;
        } else {
          col = mix(vec3(0.02, 0.018, 0.02), vec3(0.085, 0.07, 0.062), vU.y);
          spec += skyAt(reflect(-V, N)) * mix(0.1, 0.02, uDay);
          ao = 0.35 + 0.65 * smoothstep(0.0, 0.02, vP.y);
        }

        // ---- la luz
        float nl = clamp(dot(N, key), 0.0, 1.0);
        float up = N.y * 0.5 + 0.5;
        float lowK = 1.0 - smoothstep(0.03, 0.62, vP.y); // hasta dónde llega el resplandor del claro
        vec3 light = keyC * nl * 1.25 * mix(0.6, 1.0, ao) + amb * (0.35 + 0.65 * up) * ao * 1.2
          + bounce * (0.3 + 0.7 * lowK) * (0.55 - 0.45 * N.y) * (0.35 + 0.65 * clamp(dot(N, uFace) * 0.5 + 0.5, 0.0, 1.0)) * ao * uCandle;
        // De frente, la luz del jardín que tanto mira.
        light += mix(vec3(0.34, 0.21, 0.12), vec3(0.24, 0.2, 0.15), uDay) * clamp(dot(N, normalize(uFace + vec3(0.0, 0.25, 0.0))), 0.0, 1.0) * mix(0.55, 1.0, ao);
        vec3 c = col * light * 1.35 + spec * mix(0.45, 1.0, ao) + emi;
        c += bounce * lowK * fur * 0.022 * ao * uCandle * (0.6 + 0.8 * clamp(dot(N, uFace), 0.0, 1.0));

        // De noche tiene el cielo adentro del pelo: estrellas que titilan, más donde está en sombra.
        if (fur > 0.5) {
          float nk = (1.0 - smoothstep(0.0, 0.45, uDay)) * step(kind, 0.5) * mix(0.55, 1.0, uGlow);
          vec3 s1 = vP * 96.0; vec3 i1 = floor(s1); float r1 = h13(i1 + 3.7);
          float d1 = length(fract(s1) - 0.3 - 0.4 * vec3(h13(i1), h13(i1 + 7.1), h13(i1 + 2.3)));
          float st = step(0.86, r1) * (1.0 - smoothstep(0.03, 0.12 + px * 0.2, d1)) * (0.5 + 0.5 * sin(uTime * (0.6 + r1 * 2.0) + r1 * 90.0));
          c += vec3(0.8, 0.86, 1.15) * st * nk * 0.75 * smoothstep(0.1, 0.5, clamp(dot(normalize(vN), V), 0.0, 1.0));
          // La caricia: una ola de luz que sale de tu mano y le recorre el pelo.
          if (uWave.w > 0.0) {
            float r = uWave.w;
            float dw = length((vP - uWave.xyz) * vec3(1.0, 0.92, 1.0));
            float e = (dw - r) / 0.05;
            float band = exp(-e * e) + 0.3 * exp(-max(0.0, r - dw) * 6.0) * step(dw, r) * (1.0 - smoothstep(0.75, 1.5, r));
            vec3 wp = vP * H;
            float soft = n3(wp * 0.45 + vec3(0.0, -uTime * 0.5, 0.0));
            float dots = smoothstep(0.66, 0.86, n3(wp * 2.6 + vec3(0.0, -uTime * 0.9, 0.0)));
            c += (vec3(1.0, 0.5, 0.13) * (0.12 + 0.5 * soft * soft + strandK * 0.25) + vec3(1.0, 0.72, 0.32) * dots * 1.1) * band * (1.0 - smoothstep(1.15, 1.6, r)) * mix(0.8, 0.95, uDay);
          }
        }

        // ---- la bruma: los pies quedan en la niebla del suelo y la cabeza sale por arriba
        float dd = length(cameraPosition.xz - vW.xz);
        float fg = 1.0 - exp(-uDen * uDen * dd * dd * mix(0.42, 0.27, uDay));
        fg *= mix(1.0, 0.36, smoothstep(6.0, 78.0, vW.y));
        fg = max(fg, 1.0 - uShow);
        c = mix(c, uFog, clamp(fg, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

let kit = null;
export async function loadGuardian() {
  if (kit) return kit;
  const r = await fetch(MODEL);
  if (!r.ok) throw new Error('guardian');
  kit = readPack(await r.arrayBuffer());
  return kit;
}

const tmp = new THREE.Vector3();
const dir = new THREE.Vector3();

export function createGuardian(root, { tier, fog, parts }) {
  const rich = tier.grass >= 10000;
  const U = {
    uTime, uFrost, ...DAY_U,
    uFog: { value: fog.color }, uDen: { value: fog.density },
    uMoon: { value: MOON.clone().normalize() },
    uFace: { value: new THREE.Vector3(Math.sin(GUARD_YAW), 0, Math.cos(GUARD_YAW)) },
    uHead: { value: new THREE.Vector4() }, uBreath: { value: 0 }, uEar: { value: new THREE.Vector2() }, uBlink: { value: 0 }, uTail: { value: 0 },
    uGaze: { value: new THREE.Vector3(0, 0, 1) }, uWave: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlow: { value: 0 }, uCalm: { value: 0 },
    uTag: { value: tagTexture() }, uShow: { value: 0 }, uCandle: { value: 1 },
  };
  const near = assemble(parts, rich);
  const far = rich ? assemble(parts, false) : near;
  const mesh = new THREE.Mesh(far, guardianMaterial(U));
  mesh.name = 'fausto-gigante';
  mesh.position.set(GUARD.x, 0, GUARD.z);
  mesh.rotation.y = GUARD_YAW;
  mesh.scale.setScalar(GUARD.H);
  Object.assign(mesh.userData, { noSnow: true, noAO: true, noSun: true, moves: true });
  root.add(mesh);

  const yaw = new Spring(2.2, 2.7);
  const pit = new Spring(2.0, 2.6);
  const rol = new Spring(1.6, 2.2);
  const earS = [new Spring(16, 3.2), new Spring(16, 3.2)];
  const gx = new Spring(30, 9);
  const gy = new Spring(30, 9);
  let t = 0;
  let blinkT = 3;
  let blink = 0;
  let close = 0; // ojos cerrados (la caricia)
  let closeWant = 0;
  let tailK = 0.15;
  let tailWant = 0.15;
  let tailPh = 0;
  let wave = 0;
  let flickT = 4;
  let mood = 0;
  let tiltWant = 0;
  let tiltT = 9;
  const api = {
    mesh, U,
    get breath() { return U.uBreath.value; },
    get tailBeat() { return tailPh; },
    get pet() { return wave > 0; },
    // Dónde queda en el mundo un punto de la cabeza (sin animar).
    headAt(v = new THREE.Vector3()) { return mesh.localToWorld(v.set(0, HEAD.c[1], HEAD.c[2] + 0.1)); },
    // La caricia: `at` es dónde apoyás la mano (en el mundo).
    caress(at) {
      mesh.worldToLocal(tmp.copy(at));
      U.uWave.value.set(tmp.x, tmp.y, tmp.z, 0.001);
      wave = 1e-3;
      closeWant = 1;
      tailWant = 1;
      mood = 9;
    },
    // `who`: a quién mira (vos). `flying`: vas por el aire.
    update(dt, cam, who, fogNow) {
      t += dt;
      if (fogNow) { U.uDen.value = fogNow.density; U.uFog.value = fogNow.color; }
      U.uShow.value = Math.min(1, U.uShow.value + dt / 4.5);
      const d = Math.hypot(cam.x - GUARD.x, cam.z - GUARD.z);
      mesh.geometry = d < 150 ? near : far;
      // Respira hondo y lento: una vez cada siete segundos.
      const ph = (t / 7) % 1;
      U.uBreath.value = ph < 0.42 ? smooth(0, 0.42, ph) : 1 - smooth(0.42, 0.92, ph);
      // A quién mira: a vos si estás cerca; si no, al jardín.
      let wy = 0;
      let wp = 0;
      if (who) {
        mesh.worldToLocal(dir.copy(who));
        const D = Math.hypot(dir.x, dir.z - HEAD.c[2]);
        const a = Math.atan2(dir.x, dir.z - HEAD.c[2]);
        const e = Math.atan2(HEAD.c[1] - dir.y, D);
        const care = 1 - smooth(1.9, 2.6, D);
        const front = 1 - smooth(1.7, 2.5, Math.abs(a));
        wy = a * care * front;
        wp = e * care * front;
        }
      const headYaw = THREE.MathUtils.clamp(wy * 0.72, -0.62, 0.62);
      const headPit = THREE.MathUtils.clamp(wp * 0.84 - 0.12, -0.3, 0.74) + close * 0.07;
      mood = Math.max(0, mood - dt);
      tiltT -= dt;
      if (tiltT < 0) { tiltWant = tiltWant ? 0 : (Math.random() < 0.5 ? -1 : 1) * 0.16; tiltT = tiltWant ? 3.4 : 10 + Math.random() * 9; }
      const h = U.uHead.value;
      h.x = yaw.to(headYaw, dt);
      h.y = pit.to(headPit + U.uBreath.value * -0.012, dt);
      h.z = rol.to(tiltWant * (wp ? 1 : 0.4), dt);
      // Los ojos llegan antes que la cabeza.
      const gxW = THREE.MathUtils.clamp(wy - h.x, -0.5, 0.5);
      const gyW = THREE.MathUtils.clamp(wp - HEAD.pitch - h.y, -0.4, 0.5);
      const ax = gx.to(gxW, dt);
      const ay = gy.to(gyW, dt);
      U.uGaze.value.set(Math.sin(ax), -Math.sin(ay), Math.cos(ax) * Math.cos(ay)).normalize();
      // Parpadea; con la caricia, cierra los ojos un rato.
      blinkT -= dt;
      if (blinkT < 0) { blinkT = 3 + Math.random() * 5; blink = 1; }
      blink = Math.max(0, blink - dt / 0.62);
      if (mood < 4.2) closeWant = 0;
      close += (closeWant - close) * Math.min(1, dt * 1.5);
      const bl = blink > 0 ? Math.sin((1 - blink) * Math.PI) : 0;
      U.uBlink.value = Math.max(bl, close * 0.98, 0.13); // nunca del todo abiertos: mirada mansa
      // Las orejas: se mueven solas de a una, como cuando escucha algo.
      flickT -= dt;
      const flick = [0, 0];
      if (flickT < 0) { flickT = 3.5 + Math.random() * 6; earS[Math.random() < 0.5 ? 0 : 1].v += 1.4; }
      for (let i = 0; i < 2; i++) flick[i] = earS[i].to(0.05 * U.uBreath.value + (wp ? 0.08 : 0) - close * 0.22, dt);
      U.uEar.value.set(flick[0], flick[1]);
      // La cola golpea el piso, contenta.
      if (mood <= 0) tailWant = wp ? 0.4 : 0.12;
      tailK += (tailWant - tailK) * Math.min(1, dt * 1.2);
      tailPh += dt * (1.1 + tailK * 1.9);
      U.uTail.value = Math.sin(tailPh) * 0.24 * tailK - 0.05;
      // La ola de luz.
      if (wave > 0) {
        wave += dt * (0.09 + wave * 0.24);
        U.uWave.value.w = wave;
        if (wave > 1.62) { wave = 0; U.uWave.value.w = 0; }
      }
      U.uGlow.value += ((wave > 0 ? 1 : 0) - U.uGlow.value) * Math.min(1, dt * 0.8);
    },
  };
  return api;
}
