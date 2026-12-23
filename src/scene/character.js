// El personaje de cada visitante (vos y los demás): cabezón, abrigado y con la cara pintada de calaverita. Mezcla lo
// más calentito de la Navidad (lana tejida, bufanda, mitones, botas con corderito, gorro con pompón) con el Día de
// Muertos (cempasúchil, papel picado y calaveritas bordadas, corona de flores). Camina, mira, saluda, abraza y tira la
// pelota. Todo hecho en código. Casi todo es una sola clase de material (`wool`) con el color en los vértices.
import * as THREE from 'three';
import { Spring } from './spring.js';
import { createMood } from './charFace.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sunShadeOn } from './sunshade.js';
import { glowTexture, lanternTexture } from './textures.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const col = (c) => new THREE.Color(c);
const hsl = (h, s, l) => new THREE.Color().setHSL((((h % 360) + 360) % 360) / 360, s, l);

// Ultra: siluetas con más segmentos y material físico (recibe el cielo horneado). Hay que prenderlo antes del primer personaje.
let ultraChars = false;
export function setUltraCharacters(v) { ultraChars = !!v; }
// Navidad: gorro de lana con pompón y flor, bufanda y mitones (fuera de temporada: sombrero o corona, y collar de flores).
let xmasHats = false;
export function setXmasHats(on) { xmasHats = on; }
const M = (p) => (ultraChars
  ? new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, envMapIntensity: 0.6, ...p })
  : new THREE.MeshLambertMaterial(p));
// Los demás visitantes van con menos segmentos: de lejos no se nota y pueden ser muchos.
let detail = 1;
const SEG = (n) => Math.max(3, Math.round(n * (ultraChars ? 1.6 : 1) * detail));

// Luz de borde cálida y una luz propia suave: de noche la lana no se apaga.
const RIM = `float eC = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
       float eL = 1.0 - 0.78 * smoothstep(0.25, 0.8, dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)));
       totalEmissiveRadiance += diffuseColor.rgb * 0.2 * eL + (diffuseColor.rgb * 0.5 + vec3(0.2, 0.12, 0.05)) * eC * eC * eC * eL;`; // lo claro (corderito) casi no lleva luz propia: de día se quemaba

// aFx: x = luz propia, y = lana (0 lisa, 1 tejida, 2 corderito o pelo), z/w = puntos del tejido (columna, vuelta).
let woolMat = null;
function wool() {
  if (woolMat) return woolMat;
  woolMat = M({ vertexColors: true, side: THREE.DoubleSide });
  woolMat.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute vec4 aFx;\nvarying vec4 vFx;\nvarying vec3 vWp;\n${sh.vertexShader}`.replace('#include <color_vertex>', '#include <color_vertex>\n  vFx = aFx;\n  vWp = position;');
    sh.fragmentShader = `varying vec4 vFx; varying vec3 vWp;
      float wh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
       {
         float px = length(fwidth(vWp));
         if (vFx.y > 1.5) {
           float n = wn(vWp * 95.0 + 20.0) * 0.6 + wn(vWp * 210.0) * 0.4;
           diffuseColor.rgb *= mix(1.0, 0.68 + n * 0.62, clamp(1.4 - px * 90.0, 0.0, 1.0));
         } else if (vFx.y > 0.5) {
           // Punto jersey: una "V" por puntada.
           float q = abs(fract(vFx.z) - 0.5) * 2.0;
           float r = fract(vFx.w + q * 0.6);
           float st = (1.0 - 0.45 * q * q * q * q) * (0.74 + 0.36 * sin(r * 3.14159));
           diffuseColor.rgb *= mix(0.93, st, clamp(1.3 - max(fwidth(vFx.z), fwidth(vFx.w)) * 1.6, 0.0, 1.0));
         }
       }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       ${RIM}
       totalEmissiveRadiance += diffuseColor.rgb * vFx.x;`);
  };
  woolMat.customProgramCacheKey = () => `char-wool-2${ultraChars ? 'u' : ''}`;
  return woolMat;
}
function rimmed(mat, key) {
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n       ${RIM}`); };
  mat.customProgramCacheKey = () => `char-rim-2${key}${ultraChars ? 'u' : ''}`;
  return mat;
}

// ---------- piezas ----------
// Malla de una superficie f(u, v) → [x, y, z]; `wrap` cierra la vuelta sin costura.
function grid(W, H, f, wrap = false) {
  const P = [];
  const uv = [];
  const I = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { P.push(...f(i / W, j / H)); uv.push(i / W, 1 - j / H); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i; const b = a + W + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  if (wrap) {
    const n = g.attributes.normal;
    for (let j = 0; j <= H; j++) {
      const a = j * (W + 1);
      const v = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, a + W)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(a + W, v.x, v.y, v.z);
    }
  }
  return g;
}
// Corderito: infla la pieza en rulitos (los huecos, más oscuros, van en `userData.curl` para `tint`).
function curly(g, amp = 0.006, size = 0.021) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const q = Math.PI / size;
  const k = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    const v = Math.abs(Math.sin(x * q + Math.sin(y * q * 0.7) * 0.8) * Math.sin(z * q + Math.sin(x * q * 0.6) * 0.8) * 0.6 + Math.sin(y * q + z * q * 0.5 + x * q * 0.4) * 0.5);
    k[i] = v;
    p.setXYZ(i, x + n.getX(i) * amp * (v - 0.3), y + n.getY(i) * amp * (v - 0.3), z + n.getZ(i) * amp * (v - 0.3));
  }
  g.computeVertexNormals();
  g.userData.curl = k;
  return g;
}
// Le pone color y "lana" a una pieza (queda lista para unir con las demás).
function tint(g, color, { glow = 0, fuzz = 0, knit = null } = {}) {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const C = new Float32Array(p.count * 3);
  const F = new Float32Array(p.count * 4);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    if (typeof color === 'function') color(c, p.getX(i), p.getY(i), p.getZ(i), uv.getX(i), uv.getY(i)); else c.copy(color);
    if (g.userData.curl) c.multiplyScalar(0.62 + 0.42 * Math.min(1, g.userData.curl[i] * 1.5));
    c.toArray(C, i * 3);
    F[i * 4] = glow;
    F[i * 4 + 1] = knit ? 1 : fuzz;
    if (knit) { F[i * 4 + 2] = uv.getX(i) * knit[0]; F[i * 4 + 3] = uv.getY(i) * knit[1]; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aFx', new THREE.BufferAttribute(F, 4));
  g.deleteAttribute('uv');
  return g;
}
const ball = (rx, ry, rz, x, y, z, seg = 14) => new THREE.SphereGeometry(1, SEG(seg), SEG(Math.round(seg * 0.7))).scale(rx, ry, rz).translate(x, y, z);
const tube = (pts, r, n = 14, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG(n), r, SEG(k), false);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Vuelta por alturas: perfil [radio, y] de abajo hacia arriba, con el frente (+z) en u = 0,5.
function turned(profile, seg, rows, depth = 1) {
  const s = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getSpacedPoints(rows);
  return grid(seg, rows, (u, v) => { const q = s[Math.round((1 - v) * rows)]; const a = (u - 0.5) * TAU; return [Math.sin(a) * q.x, q.y, Math.cos(a) * q.x * depth]; }, true);
}
// Cempasúchil tejido: pompón de pétalos en vueltas alternadas.
function flower(r, x, y, z, color, dir = null) {
  const g = new THREE.SphereGeometry(1, 18, 8);
  const p = g.attributes.position;
  const k = [];
  for (let i = 0; i < p.count; i++) {
    const on = (i % 19) % 18 % 2 === Math.floor(i / 19) % 2 ? 1 : 0;
    k.push(0.52 + on * 0.5 + Math.abs(p.getY(i)) * 0.16);
    p.setXYZ(i, p.getX(i) * r * (0.72 + 0.36 * on), p.getY(i) * r * (0.6 + 0.12 * on), p.getZ(i) * r * (0.72 + 0.36 * on));
  }
  g.computeVertexNormals();
  if (dir) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
  g.translate(x, y, z);
  let i = 0;
  const base = col(color);
  return tint(g, (c) => c.copy(base).multiplyScalar(k[i++]), { glow: 0.08 });
}

// ---------- cabeza ----------
const HEAD_R = 0.246;
// De una dirección (x, y, z unitario) al punto de la cabeza: redonda, con cachetes, mentón chico y naricita.
function headP(x, y, z, out = new THREE.Vector3()) {
  let r = HEAD_R;
  if (z > 0) {
    const ax = Math.abs(x);
    r += 0.017 * z * Math.exp(-((ax - 0.52) ** 2 + (y + 0.36) ** 2) / 0.09);
    r += 0.013 * Math.exp(-(x * x + (y + 0.17) ** 2) / 0.006);
  }
  const t = clamp01((-0.2 - y) / 0.8);
  return out.set(x * r * 1.04 * (1 - 0.15 * t * t), y * r * 0.97, z * r * (1 - 0.08 * t * t));
}
// El punto de la cara que está en (x, y), corrido `lift` hacia afuera.
function faceAt(x, y, lift = 0) {
  const n = V(x / HEAD_R, y / HEAD_R, 0);
  const p = V(0, 0, 0);
  for (let i = 0; i < 8; i++) {
    n.z = Math.sqrt(Math.max(0.01, 1 - n.x * n.x - n.y * n.y));
    headP(n.x, n.y, n.z, p);
    n.x += (x - p.x) / HEAD_R;
    n.y += (y - p.y) / HEAD_R;
  }
  return p.addScaledVector(n.normalize(), lift);
}
const EYE = { x: 0.089, y: 0.004, r: 0.043 };
const FACE_W = 768;
const FACE_H = 512;
const PX = FACE_W / (Math.PI * HEAD_R); // píxeles por metro
const faces = new Map();
// La cara: piel de azúcar con maquillaje de calaverita. Ojos y boca son piezas aparte (parpadean y sonríen).
function faceTexture(hue) {
  const k = Math.round(hue / 30) * 30;
  if (faces.has(k)) return faces.get(k);
  const c = document.createElement('canvas');
  c.width = FACE_W;
  c.height = FACE_H;
  const g = c.getContext('2d');
  g.fillStyle = '#f4dcc0';
  g.fillRect(0, 0, FACE_W, FACE_H);
  g.translate(FACE_W / 2, FACE_H / 2);
  g.scale(PX, -(FACE_H / (2 * HEAD_R * 0.97)));
  const c1 = `hsl(${k} 66% 52%)`;
  const c2 = `hsl(${(k + 140) % 360} 55% 40%)`;
  const dot = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (const s of [-1, 1]) {
    // Rubor suave.
    const b = g.createRadialGradient(s * 0.155, -0.08, 0.004, s * 0.155, -0.08, 0.062);
    b.addColorStop(0, 'rgba(238,104,110,0.62)');
    b.addColorStop(1, 'rgba(238,104,110,0)');
    g.fillStyle = b;
    g.fillRect(s * 0.155 - 0.07, -0.15, 0.14, 0.14);
    // Corona de pétalos alrededor del ojo, con filete dorado.
    const x = s * EYE.x * 1.03;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.fillStyle = i % 2 ? c1 : '#f29a2e'; g.beginPath(); g.ellipse(x + Math.cos(a) * 0.0525, EYE.y + Math.sin(a) * 0.052, 0.0145, 0.0115, a, 0, TAU); g.fill(); }
    dot(x, EYE.y, 0.051, c2);
    g.strokeStyle = '#e9b448';
    g.lineWidth = 0.0035;
    g.beginPath(); g.arc(x, EYE.y, 0.0515, 0, TAU); g.stroke();
    // Puntitos y una hojita en el cachete.
    for (let i = 0; i < 3; i++) dot(s * (0.148 + i * 0.017), -0.052 - i * 0.02, 0.0052 - i * 0.0009, i % 2 ? '#f29a2e' : c1);
  }
  // Nariz: corazoncito al revés.
  g.fillStyle = '#4a2430';
  g.beginPath();
  g.moveTo(0, -0.026);
  g.bezierCurveTo(-0.004, -0.032, -0.021, -0.045, -0.015, -0.054);
  g.bezierCurveTo(-0.01, -0.06, -0.002, -0.058, 0, -0.051);
  g.bezierCurveTo(0.002, -0.058, 0.01, -0.06, 0.015, -0.054);
  g.bezierCurveTo(0.021, -0.045, 0.004, -0.032, 0, -0.026);
  g.fill();
  // Mentón: tres puntitos.
  for (const i of [-1, 0, 1]) dot(i * 0.017, -0.163 + Math.abs(i) * 0.004, 0.005, i ? '#f29a2e' : c1);
  // Flor en la frente.
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; dot(Math.cos(a) * 0.016, 0.088 + Math.sin(a) * 0.016, 0.0085, i % 2 ? '#f29a2e' : c1); }
  dot(0, 0.088, 0.0085, '#ffd86b');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  faces.set(k, t);
  return t;
}

const sharedBy = new Map();
function sharedGeo() {
  if (sharedBy.has(detail)) return sharedBy.get(detail);
  const shared = {};
  sharedBy.set(detail, shared);
  // Cabeza, orejas y cuello en una malla (la cara va en el medio de la textura; el resto, piel lisa).
  const W = SEG(40);
  const skull = grid(W, SEG(28), (u, v) => { const a = (u - 0.5) * TAU; const s = Math.sin(v * Math.PI); const p = headP(Math.sin(a) * s, Math.cos(v * Math.PI), Math.cos(a) * s); return [p.x, p.y, p.z]; }, true);
  const plain = (g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.02, 0.5); return g; };
  {
    const uv = skull.attributes.uv;
    const p = skull.attributes.position;
    for (let i = 0; i < uv.count; i++) { const a = (uv.getX(i) - 0.5) * TAU; uv.setXY(i, Math.abs(a) > 1.5 ? 0.02 : 0.5 + a / Math.PI, 0.5 + p.getY(i) / (2 * HEAD_R * 0.97)); }
  }
  const ears = [-1, 1].map((s) => plain(ball(0.024, 0.046, 0.036, s * 0.268, -0.025, -0.012, 12)));
  shared.head = mergeGeometries([skull, ...ears, plain(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 14, 1).translate(0, -0.27, -0.01))]);
  // Párpado: media esfera que baja girando. Arriba de contento, el arquito ∩.
  shared.arc = new THREE.TorusGeometry(EYE.r * 0.66, 0.0062, 6, 16, Math.PI * 0.86).rotateZ(Math.PI * 0.07);
  // Boca: sonrisa bordada con puntaditas.
  const ink = col('#4a2430');
  const mouth = [];
  const at = (t) => faceAt(t * 0.062, -0.104 + t * t * 0.022, 0.0015);
  mouth.push(tube([-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(at), 0.0042, 18, 6));
  for (const t of [-0.72, -0.36, 0, 0.36, 0.72]) { const p = at(t); mouth.push(tube([p.clone().add(V(0, 0.0095, 0.0005)), p.clone().add(V(0, 0, 0.0025)), p.clone().add(V(0, -0.0095, -0.001))], 0.0028, 4, 5)); }
  for (const s of [-1, 1]) { const p = at(s); mouth.push(ball(0.0062, 0.0062, 0.004, p.x, p.y + 0.001, p.z, 8)); }
  const mp = at(0);
  shared.mouthAt = mp;
  shared.mouth = tint(mergeGeometries(mouth.map((g) => g.translate(-mp.x, -mp.y, -mp.z))), ink);
  // Boca abierta: por arriba sigue la línea bordada y por abajo es redonda; adentro, la lengua. Crece desde la línea.
  {
    const g = grid(12, 7, (u, v) => {
      const x = (u - 0.5) * 2;
      const top = -0.104 + (x * 0.75) ** 2 * 0.022;
      const p = faceAt(x * 0.047, top - v * 0.046 * Math.sqrt(Math.max(0, 1 - x * x)), 0.003);
      return [p.x - mp.x, p.y - mp.y, p.z - mp.z];
    });
    const deep = col('#3b0f1c');
    const tongue = col('#d9626c');
    shared.gape = tint(g, (c, x, y) => { c.copy(deep).lerp(tongue, sm(0.0185, 0.0145, Math.hypot(x * 0.62, y + 0.041))); }, { glow: 0.12 });
  }
  // Cejas: dos trazos de pincel gorditos que se levantan y se inclinan.
  shared.brow = [-1, 1].map((s) => {
    const at = (t) => faceAt(s * (EYE.x + t * 0.034), 0.082 - t * t * 0.0085 - (t > 0 ? t * 0.004 : 0), 0.006);
    const o = at(0);
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((t) => at(t).sub(o))), 12, 0.0062, 7, false);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // más finas en las puntas
      const t = Math.floor(i / 8) / 12;
      const c = at((t - 0.5) * 2).sub(o);
      const w = 0.35 + 0.65 * Math.sqrt(Math.sin(Math.PI * clamp01(0.06 + t * 0.88)));
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * w, c.y + (p.getY(i) - c.y) * w, c.z + (p.getZ(i) - c.z) * w);
    }
    g.computeVertexNormals();
    return { g, o };
  });
  // Cuánto sobresale la cara donde quedan las comisuras y la boca según la sonrisa (-1..1,3): así nunca se hunden.
  shared.cornZ = [-1, -0.5, 0, 0.5, 1, 1.5].map((q) => faceAt(0.056 + 0.004 * q, mp.y + 0.018 + q * (q > 0 ? 0.0165 : 0.02), 0.0025).z - faceAt(0.056, mp.y + 0.018, 0.0025).z);
  shared.mouthZ = [0, 0.004, 0.008, 0.012, 0.016].map((y) => faceAt(0, mp.y + y, 0.0015).z - mp.z);
  // Por dónde baja la lagrimita.
  shared.tear = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => faceAt(EYE.x + 0.012 + t * 0.022, -0.04 - t * 0.085, 0.002));
  shared.lantern = new THREE.CylinderGeometry(0.06, 0.05, 0.13, 8);
  shared.shadow = new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2);
  return shared;
}

// ---------- pelo ----------
const HAIR = ['#3a2218', '#54301d', '#241a20', '#7a4a26'];
const hairs = new Map();
// Pelo con volumen: una capa gruesa pegada a la cabeza, con flequillo de mechones hacia un costado, y el peinado.
function hairGeo(style, tone, covered) {
  const key = `${style}:${tone}:${covered ? 1 : 0}:${detail}`;
  if (hairs.has(key)) return hairs.get(key);
  const base = col(HAIR[tone]);
  const lit = base.clone().lerp(col('#e0a060'), 0.3);
  const strand = (c, x, y, z) => { const n = Math.sin(Math.atan2(x, z) * 23 + y * 14) * 0.5 + Math.sin(Math.atan2(x, z) * 41 - y * 9) * 0.5; c.copy(base).lerp(lit, clamp01(0.3 + n * 0.3 + y * 0.9)); };
  const parts = [];
  // Un punto del pelo: `a` = ángulo (0 = frente), `v` = de la coronilla (0) a la línea del pelo (1), `lift` = más afuera.
  const hairP = (a0, v, lift = 0, n = V(0, 0, 0)) => {
    const a = ((a0 + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const A = Math.abs(a);
    // Hasta dónde baja: flequillo peinado hacia un costado, patillas, detrás de la oreja y nuca.
    const fringe = 0.53 + a * 0.07 - 0.1 * Math.abs(Math.sin(a * 2.6 + 0.6)) ** 0.7 - 0.045 * Math.abs(Math.sin(a * 6.3 + 1));
    const temple = lerp(fringe, -0.22 - 0.1 * Math.abs(Math.sin(a * 6)), sm(0.86, 1.16, A));
    const line = lerp(temple, (style === 0 ? -0.6 : -0.76) - 0.05 * Math.abs(Math.sin(a * 5)), sm(1.32, 1.75, A));
    const th = v * Math.acos(line);
    const s = Math.sin(th);
    n.set(Math.sin(a) * s, Math.cos(th), Math.cos(a) * s);
    const w = Math.min(1, v);
    const edge = 1 - w ** 7;
    const full = (covered ? 0.02 : 0.034) + 0.016 * sm(0.5, 1, w) + 0.012 * sm(1.3, 2.2, A) * sm(0, 0.6, w);
    return headP(n.x, n.y, n.z).addScaledVector(n, lerp(-0.012, full, Math.sqrt(edge)) + lift);
  };
  // La base: una capa lisa y oscura, para que entre mechón y mechón se vea profundidad.
  parts.push(tint(grid(SEG(56), SEG(16), (u, v) => { const p = hairP((u - 0.5) * TAU, v); return [p.x, p.y, p.z]; }, true), (c, x, y, z) => { strand(c, x, y, z); c.multiplyScalar(0.62); }, { fuzz: 2 }));
  // Los mechones: hojas largas con lomo que nacen del remolino, se peinan para un costado y terminan en punta. Tres vueltas,
  // la de abajo primero; las de arriba tapan los nacimientos.
  {
    const rnd = (i) => { const v = Math.sin(i * 127.1 + style * 31.7 + 11.3) * 43758.5453; return v - Math.floor(v); };
    const P = []; const N = []; const C = []; const I = [];
    const nn = V(0, 0, 0); const T = V(0, 0, 0); const B = V(0, 0, 0); const c = col('#000');
    const ROW = 7;
    const layers = covered ? [[30, 0.42, 1.06, 0.004], [24, 0.36, 0.86, 0.012]] : [[30, 0.42, 1.06, 0.004], [23, 0.2, 0.84, 0.013], [14, 0.02, 0.58, 0.02]];
    layers.forEach(([count, v0, v1, up], L) => {
      const m = Math.round(count * (detail < 1 ? 0.75 : 1));
      for (let k = 0; k < m; k++) {
        const r1 = rnd(k + L * 97); const r2 = rnd(k * 3 + L * 53 + 7);
        const a0 = ((k + (r1 - 0.5) * 0.5 + L * 0.37) / m) * TAU - Math.PI;
        const end = v1 * (0.94 + 0.1 * r2);
        const drift = 0.2 + 0.2 * r1;
        const half = (TAU / m) * 0.82;
        const tone = 0.78 + 0.46 * r2;
        const o = P.length / 3;
        for (let q = 0; q <= ROW; q++) {
          const t = q / ROW;
          const v = lerp(v0, end, t);
          const a = a0 + drift * (t * t - 0.3);
          const wide = half * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62)) * (1 - t ** 3.2) + 0.004;
          const lift = up + 0.012 * Math.sin(t * Math.PI) + (v > 0.85 ? (v - 0.85) * 0.16 : 0);
          const mid = hairP(a, v, lift + 0.017 * (1 - t ** 4), nn).clone();
          const n0 = nn.clone();
          const l = hairP(a - wide, v, lift - 0.004).clone();
          const r = hairP(a + wide, v, lift - 0.004).clone();
          B.copy(r).sub(l).normalize();
          for (const [p, sd] of [[l, -1.05], [mid, 0], [r, 1.05]]) {
            P.push(p.x, p.y, p.z);
            T.copy(n0).addScaledVector(B, sd).normalize();
            N.push(T.x, T.y, T.z);
            // Más claro en el lomo y en una franja a media altura, como un brillo de pelo limpio.
            strand(c, p.x, p.y, p.z);
            const band = Math.exp(-(((v - 0.5) / 0.17) ** 2));
            c.lerp(lit, (sd ? 0.08 : 0.3) + band * 0.35).multiplyScalar(tone * (sd < 0 ? 0.5 : sd ? 0.66 : 1.18) * (0.78 + 0.26 * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.6)));
            C.push(c.r, c.g, c.b);
          }
        }
        for (let q = 0; q < ROW; q++) for (let h = 0; h < 2; h++) { const b = o + q * 3 + h; I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 4).map((_, i) => (i % 4 === 1 ? 2 : 0)), 4));
    g.setIndex(I);
    parts.push(g);
  }
  const hang = parts[0].attributes.position.count + parts[1].attributes.position.count;
  if (style === 1) {
    // Trenzas que caen adelante de los hombros, con moño de lana.
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([V(s * 0.235, -0.08, -0.02), V(s * 0.262, -0.2, 0.05), V(s * 0.235, -0.32, 0.13), V(s * 0.215, -0.44, 0.17)]);
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const p = c.getPoint(t);
        for (const q of [-1, 1]) parts.push(tint(ball(0.031, 0.036, 0.03, 0, 0, 0, 9).rotateZ(q * 0.6).scale(1 - t * 0.25, 1, 1 - t * 0.25).translate(p.x + q * 0.013, p.y + q * 0.011, p.z), strand, { fuzz: 2 }));
      }
      const e = c.getPoint(1);
      parts.push(tint(ball(0.024, 0.04, 0.024, e.x, e.y - 0.055, e.z, 9), strand, { fuzz: 2 }));
      parts.push(flower(0.034, e.x, e.y - 0.02, e.z + 0.022, s > 0 ? '#f2820f' : '#f7a51c', V(s * 0.3, 0, 1)));
    }
  } else if (style === 2 && !covered) {
    parts.push(tint(ball(0.115, 0.1, 0.11, 0, 0.285, -0.075, 16), (c, x, y, z) => { c.copy(base).lerp(lit, clamp01(0.45 + 0.4 * Math.sin(Math.atan2(x, z + 0.075) * 5 + y * 60))); }, { fuzz: 2 }));
    parts.push(flower(0.05, 0.1, 0.25, 0.0, '#f2820f', V(0.6, 0.5, 0.7)), flower(0.038, 0.13, 0.215, -0.065, '#c8243a', V(1, 0.3, 0)));
  } else if (style === 2) {
    parts.push(tint(ball(0.085, 0.08, 0.075, 0, -0.13, -0.285, 14), strand, { fuzz: 2 })); // con sombrero, el rodete va en la nuca
  } else if (style === 3) {
    const c = new THREE.CatmullRomCurve3([V(0, 0.06, -0.27), V(0, 0.04, -0.36), V(0.03, -0.1, -0.41), V(0.02, -0.27, -0.37), V(0.05, -0.38, -0.36)]);
    const g = new THREE.TubeGeometry(c, SEG(20), 1, SEG(20), false);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const q = c.getPointAt(uv.getX(i)); const t = uv.getX(i); const r = (0.03 + 0.045 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.95) - (t > 0.97 ? 0.03 : 0)) * (0.72 + 0.42 * Math.abs(Math.sin(uv.getY(i) * Math.PI * 5 + t * 5))); p.setXYZ(i, q.x + (p.getX(i) - q.x) * r, q.y + (p.getY(i) - q.y) * r, q.z + (p.getZ(i) - q.z) * r); }
    g.computeVertexNormals();
    const groove = (cc, x, y, z, u, v) => { const k = Math.abs(Math.sin(v * Math.PI * 5 + u * 5)); cc.copy(base).lerp(lit, 0.15 + 0.6 * k * Math.exp(-(((u - 0.45) / 0.3) ** 2))).multiplyScalar(0.5 + 0.7 * k); };
    parts.push(tint(g, groove, { fuzz: 2 }), flower(0.046, 0, 0.07, -0.31, '#f2820f', V(0, 0.7, -0.7)));
  }
  const g = mergeGeometries(parts);
  g.userData.tail = hang; // de acá en adelante, lo que cuelga (createCharacter le pone resortes)
  hairs.set(key, g);
  return g;
}

// ---------- ropa ----------
const cloths = new Map();
// El tejido bordado. outfit: 0 sarape, 1 buzo (va con rebozo), 2 poncho tejido, 3 chaleco de fiesta sobre buzo claro.
function clothTexture(hue, outfit) {
  const k = Math.round(hue / 20) * 20;
  const key = `${k}:${outfit}`;
  if (cloths.has(key)) return cloths.get(key);
  const W = outfit === 3 ? 1008 : 336; // el chaleco es de una sola vuelta; el resto repite tres veces
  const H = 368;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const base = `hsl(${k} 56% 38%)`;
  const deep = `hsl(${k} 58% 25%)`;
  const alt = `hsl(${(k + 165) % 360} 48% 36%)`;
  const cream = '#fbeed8';
  const gold = '#f3a02c';
  const rect = (y, h, f, x = 0, w = W) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const each = (n, y, fn) => { const s = W / n; for (let i = 0; i < n; i++) { g.save(); g.translate(s * (i + 0.5), y); fn(i); g.restore(); } };
  const circ = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const marigold = (r, f = gold) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; circ(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, r * 0.36, i % 2 ? f : '#ea6d12'); } circ(0, 0, r * 0.42, '#ffd06a'); };
  const leaf = (s) => { g.fillStyle = '#3f8a52'; g.beginPath(); g.ellipse(s * 27, 3, 10, 4.6, s * 0.5, 0, TAU); g.fill(); };
  const skull = () => {
    g.fillStyle = cream;
    g.beginPath(); g.arc(0, -3, 15, 0, TAU); g.fill();
    g.fillRect(-8.5, 7, 17, 10);
    circ(-6, -2, 4.3, deep); circ(6, -2, 4.3, deep); circ(0, -13, 2.4, gold);
    g.fillStyle = deep;
    g.beginPath(); g.moveTo(0, 3); g.lineTo(3, 8); g.lineTo(-3, 8); g.fill();
    for (const x of [-4, 0, 4]) g.fillRect(x - 0.8, 11, 1.6, 6);
  };
  const flake = (f) => { g.strokeStyle = f; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-11, 0); g.lineTo(11, 0); g.moveTo(-8, -4); g.lineTo(-5, 0); g.lineTo(-8, 4); g.moveTo(8, -4); g.lineTo(5, 0); g.lineTo(8, 4); g.stroke(); } };
  const heart = (f, s = 1) => { g.scale(s, s); g.fillStyle = f; g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-15, -2, -8, -12, 0, -5); g.bezierCurveTo(8, -12, 15, -2, 0, 9); g.fill(); };
  // Papel picado: tira con flecos redondeados y calado.
  const picado = (y, f) => { rect(y, 20, f); each(W / 56, y + 20, () => { g.fillStyle = f; g.beginPath(); g.moveTo(-26, -1); g.lineTo(26, -1); g.lineTo(26, 13); g.quadraticCurveTo(13, 33, 0, 13); g.quadraticCurveTo(-13, 33, -26, 13); g.fill(); g.save(); g.translate(0, -4); heart(base, 0.75); g.restore(); circ(-15, 9, 3, base); circ(15, 9, 3, base); }); };
  const zig = (y, h, f, w = 6) => { g.strokeStyle = f; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); const n = Math.round(W / 28) * 2; for (let i = -1; i <= n + 1; i++) g.lineTo((i * W) / n, i % 2 ? y : y + h); g.stroke(); };
  rect(0, H, outfit === 3 ? cream : base);
  if (outfit === 3) {
    // Buzo claro con guarda y, encima, el chaleco abierto bordado con flores.
    each(18, 120, (i) => (i % 2 ? flake(alt) : heart('#c8243a')));
    g.fillStyle = base;
    const open = [[0.5 - 0.045, 60], [0.5 - 0.085, H]];
    for (const s of [0, 1]) { g.save(); if (s) { g.translate(W, 0); g.scale(-1, 1); } g.fillStyle = base; g.beginPath(); g.moveTo(0, 40); g.lineTo(W * 0.4, 40); g.quadraticCurveTo(W * open[0][0], 120, W * 0.462, 190); g.lineTo(W * 0.45, H); g.lineTo(0, H); g.fill(); g.strokeStyle = gold; g.lineWidth = 7; g.beginPath(); g.moveTo(W * 0.4, 40); g.quadraticCurveTo(W * open[0][0], 120, W * 0.462, 190); g.lineTo(W * 0.45, H); g.stroke();
      for (const [x, y, r] of [[0.405, 165, 24], [0.415, 232, 19], [0.36, 205, 16], [0.3, 190, 22], [0.2, 190, 22], [0.1, 190, 22], [0.0, 190, 22]]) { g.save(); g.translate(W * x, y); leaf(-1); leaf(1); marigold(r, r > 20 ? gold : '#e0405a'); g.restore(); }
      circ(W * 0.452, 215, 7, '#ffd86b'); circ(W * 0.447, 262, 7, '#ffd86b'); g.restore(); }
    zig(286, 14, cream, 5);
    rect(312, 30, '#b3202c'); rect(312, 4, '#ffd86b'); rect(338, 4, '#ffd86b'); // faja
    each(18, 327, () => { g.fillStyle = cream; g.beginPath(); g.moveTo(-9, 0); g.lineTo(0, -8); g.lineTo(9, 0); g.lineTo(0, 8); g.fill(); });
  } else if (outfit === 0) {
    // Sarape: franjas de telar, guardas y flores.
    rect(66, 10, gold); rect(80, 16, deep); rect(100, 5, cream);
    each(6, 128, (i) => (i % 2 ? flake(cream) : heart('#ff7d6b', 1.1)));
    rect(150, 5, cream); rect(159, 48, deep); each(4, 183, () => { leaf(-1); leaf(1); marigold(20); }); rect(211, 5, cream);
    rect(222, 14, alt); zig(244, 15, cream, 6); rect(272, 8, gold); picado(290, cream); rect(346, 22, deep);
  } else if (outfit === 1) {
    each(6, 104, (i) => (i % 2 ? flake(cream) : heart('#ff8a75')));
    zig(128, 12, gold, 5);
    each(4, 182, (i) => { if (i % 2) skull(); else { leaf(-1); leaf(1); marigold(22); } });
    zig(222, 12, gold, 5); picado(258, cream); rect(318, 5, gold);
  } else {
    // Poncho: canesú redondo de invierno con cempasúchil.
    rect(60, 34, deep); each(8, 77, () => circ(0, 0, 5, cream)); zig(96, 16, cream, 7);
    each(4, 148, () => { leaf(-1); leaf(1); marigold(23); });
    zig(182, 16, cream, 7); rect(212, 40, alt); each(6, 232, (i) => (i % 2 ? skull() : flake(cream))); rect(208, 5, gold); rect(254, 5, gold); picado(282, cream);
  }
  // El punto del tejido, por encima de todo: hileras de "V".
  const S = 8;
  for (let x = 0; x < W; x += S) {
    g.fillStyle = 'rgba(20,6,10,0.2)';
    g.fillRect(x, 0, 1.4, H);
    g.strokeStyle = 'rgba(20,6,10,0.17)';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let y = 0; y < H + 8; y += 7) { g.moveTo(x, y - 4); g.lineTo(x + S / 2, y); g.lineTo(x + S, y - 4); }
    g.stroke();
    g.fillStyle = 'rgba(255,245,225,0.07)';
    g.fillRect(x + 2, 0, 1.6, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping;
  if (outfit !== 3) t.repeat.set(3, 1);
  cloths.set(key, t);
  return t;
}
const torsos = {};
function torsoGeo(wide) {
  const k = `${wide}:${detail}`;
  return (torsos[k] ||= wide
    ? turned([[0.296, -0.05], [0.292, 0.0], [0.274, 0.1], [0.25, 0.21], [0.226, 0.31], [0.19, 0.385], [0.13, 0.44], [0.08, 0.468]], SEG(36), 20, 0.88)
    : turned([[0.2, -0.07], [0.222, -0.03], [0.232, 0.06], [0.226, 0.17], [0.216, 0.27], [0.196, 0.35], [0.15, 0.415], [0.08, 0.466]], SEG(36), 20, 0.86));
}

// Lana gorda enrollada: anillo de tubo con sus puntos.
const ring = (r, tubeR, y, z, sx = 1, sz = 1, tilt = 0) => new THREE.TorusGeometry(r, tubeR, SEG(9), SEG(36)).rotateX(Math.PI / 2 + tilt).scale(sx, 1, sz).translate(0, y, z);

const DANCE = 7.2; // lo que dura el baile, en segundos
const THIGH = 0.2; // de la cadera a la rodilla
const SHIN = 0.18; // de la rodilla al tobillo (la bota suma 0,08)
const ELBOW = 0.15;
const cl = (x, m) => Math.max(-m, Math.min(m, x));
// Un valor de una tabla, con lo de en medio interpolado.
const tab = (a, x) => { const i = Math.max(0, Math.min(a.length - 2, Math.floor(x))); return lerp(a[i], a[i + 1], clamp01(x - i)); };
const bell = (p) => Math.sin(Math.PI * clamp01(p));
export function createCharacter({ hue = 30, hat: wearHat = null, light = false, glow = 2.2, lite = false } = {}) {
  detail = lite ? 0.62 : 1;
  const G = sharedGeo();
  const W = wool();
  const rawHue = Math.max(0, Math.round(hue));
  const baseHue = ((rawHue % 360) + 360) % 360;
  const outfit = rawHue >= 360 ? Math.floor(rawHue / 360) % 4 : (Math.round(baseHue / 7) % 3 === 0 ? 1 : 0);
  // El peinado viaja escondido en el color (baseHue % 8: el bit 0 es el sombrero, los bits 1-2 el
  // peinado), así los demás te ven igual sin tocar el servidor.
  const useHat = wearHat ?? Math.round(baseHue) % 2 === 1;
  const hairStyle = Math.floor((Math.round(baseHue) % 8) / 2);
  const cream = col('#fbeed8');
  const base = hsl(baseHue, 0.56, 0.36);
  const alt = hsl(baseHue + 165, 0.48, 0.34);
  // Lanas de abrigo: rojo, pino, ciruela, ladrillo o noche; nunca igual al buzo.
  const WOOLS = [['#b81f2e', '#fbeed8'], ['#1f6a48', '#fbeed8'], ['#6a2a5e', '#f3a02c'], ['#c4551c', '#fbeed8'], ['#24487e', '#f7d9a0']];
  let wi = Math.floor(baseHue / 7) % WOOLS.length;
  const far = (i) => { const h = { h: 0, s: 0, l: 0 }; col(WOOLS[i][0]).getHSL(h); const d = Math.abs(h.h * 360 - baseHue); return Math.min(d, 360 - d); };
  if (far(wi) < 45) wi = (wi + 1) % WOOLS.length;
  if (far(wi) < 45) wi = (wi + 1) % WOOLS.length;
  const [w1, w2] = WOOLS[wi].map(col);
  const mesh = (g, parent, mat) => { const m = new THREE.Mesh(g, mat); parent.add(m); return m; };
  // Todo lo de lana, el pelo, los ojos y la boca van en UNA malla con huesos: las rodillas y los codos se doblan sin cortes y
  // el gorro, la bufanda y las trenzas se hamacan. `put(pieza, hueso)`; `weigh(x, y, z, i)` reparte entre dos huesos: [a, b, k].
  const bones = [];
  const skin = [];
  const bone = (parent, x = 0, y = 0, z = 0) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); bones.push(b); return b; };
  const put = (geo, b, weigh = null) => { skin.push([geo, b, weigh]); return b; };
  const g = new THREE.Group();
  const body = new THREE.Group(); // todo lo que se mueve con el paso
  g.add(body);

  const hips = bone(body, 0, 0.46, 0);
  // Piernas: pantalón de lana y botas con corderito.
  const pants = hsl(baseHue + 200, 0.24, 0.2);
  const boot = col(['#6b3f26', '#4b2c22', '#7d4a2a'][baseHue % 3]);
  const sole = col('#2c1b16');
  const legs = [-1, 1].map((sd) => {
    const leg = bone(hips, sd * 0.092, 0, 0);
    const shin = bone(leg, 0, -THIGH, 0);
    const foot = bone(shin, 0, -SHIN, 0);
    put(mergeGeometries([
      tint(turned([[0.074, -0.3], [0.079, -0.24], [0.083, -0.12], [0.092, 0.02], [0.06, 0.07]], SEG(14), 14), pants, { knit: [22, 26] }),
      tint(turned([[0.076, -0.42], [0.08, -0.36], [0.081, -0.3], [0.084, -0.255]], SEG(16), 5), boot),
      tint(curly(new THREE.TorusGeometry(0.081, 0.03, SEG(11), SEG(34)).rotateX(Math.PI / 2).translate(0, -0.255, 0), 0.013), cream, { fuzz: 2 }),
      tint(ball(0.082, 0.062, 0.128, 0, -0.392, 0.045, 16), (c, x, y, z) => c.copy(boot).multiplyScalar(z > 0.115 ? 1.22 : 1)),
      tint(turned([[0.0005, -0.46], [0.06, -0.4605], [0.082, -0.457], [0.088, -0.44], [0.084, -0.42]], SEG(18), 5).scale(1, 1, 1.5).translate(0, 0, 0.043), sole),
    ]), leg, (x, y) => (y > -0.3 ? [leg, shin, sm(-0.13, -0.25, y)] : [shin, foot, sm(-0.33, -0.385, y)]));
    return { up: leg, lo: shin, foot };
  });

  const torso = bone(hips);
  const wide = outfit === 0 || outfit === 2;
  const clothes = rimmed(M({ map: clothTexture(baseHue, outfit), side: THREE.DoubleSide }), 'c');
  // El sarape o el buzo cuelga del cuello y se hamaca (los flecos van con él).
  const skirt = bone(torso, 0, 0.45, 0);
  const skirtK = wide ? 1 : 0.35;
  const shoulderY = wide ? 0.375 : 0.385;
  const tor = mesh(torsoGeo(wide), skirt, clothes);
  tor.position.y = -0.45;

  // Brazos: manga tejida, puño y mitón (o manito) con pulgar.
  const sleeve = outfit === 3 ? cream : base;
  const skinCol = col('#f4dcc0');
  const mitt = xmasHats ? w1 : skinCol;
  const arms = [-1, 1].map((sd) => {
    const arm = bone(torso, sd * (wide ? 0.205 : 0.212), wide ? 0.375 : 0.385, 0);
    const fore = bone(arm, 0, -ELBOW, 0);
    const knitM = xmasHats ? { knit: [16, 12] } : {};
    put(mergeGeometries([
      tint(turned([[0.058, -0.285], [0.068, -0.262], [0.072, -0.2], [0.073, -0.1], [0.076, -0.01], [0.058, 0.05], [0.01, 0.07]], SEG(16), 34), (c, x, y) => { c.copy(y < -0.2 && y > -0.235 ? (outfit === 3 ? base : cream) : y < -0.165 && y > -0.19 ? col('#f3a02c') : sleeve); }, { knit: [20, 30] }),
      tint((xmasHats ? curly : (q) => q)(new THREE.TorusGeometry(0.052, 0.02, SEG(9), SEG(xmasHats ? 28 : 18)).rotateX(Math.PI / 2).scale(1, 1.25, 1).translate(0, -0.288, 0), 0.01, 0.018), xmasHats ? w2 : (outfit === 3 ? base : cream), xmasHats ? { fuzz: 2 } : { knit: [40, 2] }),
      tint(ball(0.05, 0.066, 0.045, 0, -0.352, 0.004, 14), mitt, knitM),
      tint(ball(0.02, 0.036, 0.02, 0, 0, 0, 10).rotateZ(sd * -0.75).translate(-sd * 0.046, -0.334, 0.018), mitt, knitM),
      ...(xmasHats ? [tint(ball(0.018, 0.018, 0.006, 0, -0.35, -0.043, 8), w2)] : []),
    ]), arm, (x, y) => [arm, fore, sm(-0.09, -0.2, y)]);
    return { up: arm, lo: fore };
  });

  // Cuello: lo que abriga y lo que adorna.
  const neckParts = [];
  let flap = null; // la punta de la bufanda se hamaca al caminar
  let flapTip = null;
  if (outfit !== 3 && outfit !== 1) {
    // Flecos de lana en el borde.
    const n = 56;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; neckParts.push(tint(new THREE.CylinderGeometry(0.0095, 0.0105, 0.056, 5, 1, true).translate(Math.sin(a) * 0.29, -0.08, Math.cos(a) * 0.29 * 0.88), i % 4 === 0 ? col('#f3a02c') : i % 2 ? cream : base, { fuzz: 2 })); }
  } else {
    neckParts.push(tint(new THREE.TorusGeometry(0.203, 0.024, 8, SEG(32)).rotateX(Math.PI / 2).scale(1, 1.3, 0.87).translate(0, -0.06, 0), outfit === 3 ? cream : alt, { knit: [70, 2] }));
  }
  if (outfit === 1) {
    // Rebozo: un chal tejido sobre los hombros, cruzado adelante y prendido con una flor.
    const sh = grid(SEG(44), 27, (u, v) => {
      const a = (u - 0.5) * TAU;
      const fr = Math.exp(-(a * a) / 0.5);
      const r = lerp(0.1, 0.262, Math.sin(v * Math.PI * 0.5)) + 0.004 * Math.sin(a * 12) * v;
      return [Math.sin(a) * r, 0.475 - v * v * (0.15 + 0.13 * fr) - v * 0.03, Math.cos(a) * r * 0.9 + fr * v * 0.012];
    }, true);
    neckParts.push(tint(sh, (c, x, y, z, u, v) => { const k = Math.floor((1 - v) * 9); c.copy(k === 8 || k === 5 ? cream : k === 7 ? col('#f3a02c') : alt); }, { knit: [90, 20] }));
    for (let i = 0; i < 60; i++) { const a = (i / 60 - 0.5) * TAU; const fr = Math.exp(-(a * a) / 0.5); neckParts.push(tint(new THREE.CylinderGeometry(0.008, 0.0085, 0.046, 5, 1, true).translate(Math.sin(a) * 0.263, 0.272 - 0.13 * fr, Math.cos(a) * 0.263 * 0.9 + fr * 0.012), i % 2 ? alt : cream, { fuzz: 2 })); }
    neckParts.push(flower(0.042, 0.02, 0.335, 0.232, '#f2820f', V(0.1, 0.4, 1)), flower(0.03, 0.075, 0.36, 0.212, '#c8243a', V(0.4, 0.4, 1)));
  }
  if (outfit === 2) {
    // Cuello alto y mullido.
    for (const [r, t, y] of [[0.135, 0.044, 0.44], [0.118, 0.04, 0.488]]) neckParts.push(tint(ring(r, t, y, 0.004, 1, 0.95), cream, { knit: [66, 8] }));
    neckParts.push(flower(0.04, 0.11, 0.45, 0.125, '#f2820f', V(0.6, 0.2, 1)));
  } else if (xmasHats && outfit !== 1) {
    // Bufanda gorda a rayas, con flecos.
    const stripe = (c, u) => c.copy(Math.floor(u * 16) % 4 === 0 ? w2 : w1);
    neckParts.push(tint(ring(0.142, 0.046, 0.437, 0.006, 1.02, 0.96, 0.1), (c, x, y, z, u) => stripe(c, u), { knit: [60, 9] }));
    neckParts.push(tint(ring(0.122, 0.04, 0.49, 0.002, 1, 0.96, -0.06), (c, x, y, z, u) => stripe(c, u + 0.06), { knit: [54, 9] }));
    const tail = [];
    const L = 0.25;
    tail.push(tint(new THREE.BoxGeometry(0.088, L, 0.024, 6, 12, 1).translate(0, -L / 2, 0), (c, x, y) => c.copy(Math.floor((-y / L) * 9) % 4 === 2 ? w2 : w1), { knit: [9, 24] }));
    for (let i = 0; i < 7; i++) tail.push(tint(new THREE.CylinderGeometry(0.0058, 0.0045, 0.05, 5, 1, true).translate(-0.036 + i * 0.012, -L - 0.022, 0), w2, { fuzz: 2 }));
    flap = bone(torso, 0.085, 0.43, wide ? 0.172 : 0.165);
    flap.rotation.set(-0.22, 0.32, 0.08, 'YXZ');
    flapTip = bone(flap, 0, -0.12, 0);
    put(mergeGeometries(tail), flap, (x, y) => [flap, flapTip, sm(-0.06, -0.19, y)]);
    neckParts.push(flower(0.04, 0.088, 0.455, 0.178, '#f2820f', V(0.4, 0.3, 1)));
  } else if (outfit !== 1) {
    // Collar de cempasúchil.
    for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; const f = Math.max(0, Math.cos(a)); neckParts.push(flower(0.034, Math.sin(a) * 0.158, 0.425 - f * 0.05, Math.cos(a) * 0.15 + f * 0.03, i % 3 ? '#f2820f' : '#f7b02a', V(Math.sin(a), 0.5, Math.cos(a)))); }
  }
  put(mergeGeometries(neckParts), torso, (x, y) => (y < 0.08 ? [skirt, torso, 0] : null));

  const head = bone(torso, 0, 0.715, 0);
  const face = mesh(G.head, head, rimmed(M({ map: faceTexture(baseHue) }), 'c'));
  const covered = xmasHats || useHat;
  const hair = hairGeo(hairStyle, Math.round(baseHue) % 4, covered);
  // Trenzas y cola de caballo: dos huesos con resorte.
  let lock = null;
  let lockTip = null;
  if (hairStyle === 1 || hairStyle === 3) {
    const pony = hairStyle === 3;
    lock = bone(head, 0, pony ? 0.05 : -0.08, pony ? -0.29 : 0);
    lockTip = bone(lock, 0, pony ? -0.17 : -0.2, pony ? -0.1 : 0.1);
    const from = hair.userData.tail;
    put(hair.clone(), head, (x, y, z, i) => (i < from ? null : pony ? [lock, lockTip, sm(0, -0.24, y)] : [lock, lockTip, sm(-0.2, -0.36, y)]));
  } else put(hair.clone(), head);

  // Lo que lleva en la cabeza.
  const top = [];
  const hat = []; // la punta del gorro: tres huesos encadenados
  let hatW = null;
  if (xmasHats) {
    // Gorro de lana largo que se dobla y cae de costado; vuelta de corderito bordada y una flor de cempasúchil.
    const bend = (t) => V(0.23 * t * t * 1.05, 0.135 + 0.275 * t - 0.2 * t * t * t, -0.045 - 0.1 * t * t);
    let from = head;
    const last = V(0, 0, 0);
    for (const t of [0.34, 0.6, 0.82]) { const p = bend(t); from = bone(from, p.x - last.x, p.y - last.y, p.z - last.z); last.copy(p); hat.push(from); }
    const rows = SEG(36);
    const along = (t) => (t < 0.47 ? [head, hat[0], sm(0.2, 0.47, t)] : t < 0.71 ? [hat[0], hat[1], sm(0.47, 0.71, t)] : [hat[1], hat[2], sm(0.71, 0.92, t)]);
    hatW = (x, y, z, i) => { const n = (rows + 1) * (rows + 1); return i < n ? along(1 - Math.floor(i / (rows + 1)) / rows) : null; };
    top.push(tint(grid(rows, rows, (u, v) => {
      const t = 1 - v;
      const a = (u - 0.5) * TAU;
      const c = bend(t);
      const d = bend(Math.min(1, t + 0.02)).sub(bend(Math.max(0, t - 0.02))).normalize();
      const r = lerp(0.284, 0.03, t ** 1.25) * (1 + 0.012 * Math.sin(a * 3 + t * 9) * t) + 0.02 * Math.sin(t * Math.PI);
      const side = V(1, 0, 0).addScaledVector(d, -d.x).normalize();
      const fr = V(0, 0, 0).crossVectors(side, d);
      const p = c.addScaledVector(side, Math.sin(a) * r).addScaledVector(fr, Math.cos(a) * r);
      return [p.x, p.y, p.z];
    }, true), (c, x, y, z, u, v) => { const k = v * 13; c.copy(k > 2.1 && k < 2.8 ? w2 : k > 3.4 && k < 3.9 ? col('#f3a02c') : w1); }, { knit: [58, 40] }));
    top.push(tint(curly(new THREE.TorusGeometry(0.268, 0.049, SEG(13), SEG(72)).rotateX(Math.PI / 2 - 0.16).scale(1.02, 1, 1).translate(0, 0.132, -0.026), 0.016, 0.026), cream, { fuzz: 2 }));
    // Guarda bordada en la vuelta: flor, rombo, flor.
    for (let i = -5; i <= 5; i++) { if (i === 3) continue; const a = i * 0.27; const p = V(Math.sin(a) * 0.328, 0.132 + 0.043 * Math.cos(a), Math.cos(a) * 0.314 - 0.026); top.push(tint(ball(0.0125, 0.0125, 0.006, 0, 0, 0, 8).rotateY(a).translate(p.x, p.y, p.z), i % 2 ? w1 : col('#f29a2e'))); }
    const e = bend(1);
    const pom = new THREE.IcosahedronGeometry(0.072, 3);
    pom.setIndex([...Array(pom.attributes.position.count).keys()]);
    { const p = pom.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.12 * Math.sin(p.getX(i) * 190) * Math.sin(p.getY(i) * 170 + 1) * Math.sin(p.getZ(i) * 180 + 2); p.setXYZ(i, p.getX(i) * k + e.x + 0.02, p.getY(i) * k + e.y - 0.035, p.getZ(i) * k + e.z); } }
    put(tint(pom, cream, { fuzz: 2 }).translate(-last.x, -last.y, -last.z), hat[2]);
    const f = V(Math.sin(0.86) * 0.325, 0.16, Math.cos(0.86) * 0.31 - 0.022);
    top.push(flower(0.056, f.x, f.y, f.z, '#f2820f', V(0.75, 0.25, 0.7)));
    for (const s of [-1, 1]) top.push(tint(ball(0.036, 0.007, 0.017, 0, 0, 0, 8).rotateX(0.9).rotateZ(s * 0.4 + 0.3).rotateY(0.86).translate(f.x + s * 0.045 * 0.65, f.y - 0.04 + s * 0.006, f.z - s * 0.04 * 0.75 + 0.012), col('#2f7a48')));
    top.push(tint(ball(0.013, 0.013, 0.013, f.x + 0.012, f.y - 0.052, f.z + 0.016, 8), col('#d3202f'), { glow: 0.15 }));
  } else if (useHat) {
    // Sombrero de fieltro con ala curva, cinta bordada y flores.
    const felt = col('#33222c');
    top.push(tint(grid(SEG(44), 6, (u, v) => { const a = (u - 0.5) * TAU; const r = lerp(0.25, 0.46, v); return [Math.sin(a) * r, 0.15 + 0.055 * v * v * (0.6 + 0.4 * Math.cos(a * 2)) - 0.012 * v, Math.cos(a) * r - 0.02]; }, true), (c, x, y, z, u, v) => c.copy(v < 0.1 ? col('#e9b448') : felt), { fuzz: 2 }));
    top.push(tint(turned([[0.278, 0.13], [0.268, 0.2], [0.25, 0.28], [0.215, 0.335], [0.12, 0.345], [0.01, 0.325]], SEG(32), 14).translate(0, 0, -0.02), (c, x, y) => c.copy(y < 0.205 ? (y > 0.158 && y < 0.182 ? cream : hsl(baseHue + 150, 0.6, 0.42)) : felt), { fuzz: 2 }));
    top.push(flower(0.062, 0.2, 0.2, 0.155, '#f2820f', V(0.7, 0.3, 0.7)), flower(0.046, 0.262, 0.19, 0.06, '#c8243a', V(1, 0.3, 0.2)), flower(0.04, 0.115, 0.19, 0.22, '#f7b02a', V(0.4, 0.3, 1)));
  } else {
    // Corona de cempasúchil con hojitas.
    for (let i = 0; i < 13; i++) {
      const a = ((i - 6) / 13) * TAU;
      const big = 0.062 - 0.016 * Math.abs(i - 6) / 6;
      const p = V(Math.sin(a) * 0.268, 0.165 + 0.018 * Math.cos(a), Math.cos(a) * 0.262 - 0.03);
      top.push(flower(big, p.x, p.y, p.z, i % 4 === 2 ? '#c8243a' : i % 2 ? '#f7a51c' : '#f2820f', V(p.x, 0.16, p.z)));
      top.push(tint(ball(0.034, 0.007, 0.015, 0, 0, 0, 7).rotateZ(0.5).rotateY(a + 0.2).translate(Math.sin(a + 0.24) * 0.275, 0.135, Math.cos(a + 0.24) * 0.268 - 0.03), col('#3a7d4a')));
    }
  }
  put(mergeGeometries(top), head, hatW);

  // Ojos húmedos con párpados del color del maquillaje.
  const lidCol = hsl(Math.round(baseHue / 30) * 30 + 140, 0.52, 0.25);
  const irisCol = col(['#7a4a24', '#5a3a22', '#4f7a52', '#8a5a2a', '#4a6a8a'][Math.floor(baseHue / 3) % 5]);
  const black = col('#1d1116');
  const er = EYE.r;
  const eyeGeo = mergeGeometries([
    tint(new THREE.SphereGeometry(er, SEG(22), SEG(16)), (c, x, y, z) => {
      const r = Math.hypot(x, y) / er;
      c.copy(irisCol).multiplyScalar(0.7 + 1.1 * clamp01(0.45 - y / er));
      c.lerp(black, 1 - sm(0.46, 0.58, r)).lerp(black, sm(0.78, 0.92, r));
      if (z < 0) c.copy(black);
    }, { glow: 0.12 }),
    tint(ball(0.0095, 0.011, 0.005, -0.0125, 0.0155, er * 0.83, 9), col('#ffffff'), { glow: 0.5 }),
    tint(ball(0.0048, 0.0048, 0.003, 0.0125, -0.0125, er * 0.88, 7), col('#ffffff'), { glow: 0.2 }),
  ]);
  const lidGeo = tint(new THREE.SphereGeometry(er * 1.12, SEG(20), 8, 0, TAU, 0, Math.PI * 0.56), lidCol);
  const ink = col('#2a141c');
  const browCol = col(HAIR[Math.round(baseHue) % 4]).multiplyScalar(0.7);
  const eyes = [-1, 1].map((sd) => {
    const at = faceAt(sd * EYE.x, EYE.y, -er * 0.52);
    const sock = new THREE.Group();
    sock.position.copy(at);
    sock.rotation.y = sd * 0.26;
    sock.scale.set(1, 1.08, 0.82);
    head.add(sock);
    const eye = put(eyeGeo.clone(), bone(sock));
    const lid = put(lidGeo.clone(), bone(sock));
    const low = put(tint(new THREE.SphereGeometry(er * 1.1, SEG(16), 6, 0, TAU, Math.PI * 0.46, Math.PI * 0.54), lidCol), bone(sock));
    const arc = put(tint(G.arc.clone(), ink), bone(sock, 0, -0.006, er * 0.98));
    const B = G.brow[sd < 0 ? 0 : 1];
    const brow = put(tint(B.g.clone(), browCol), bone(head, B.o.x, B.o.y, B.o.z));
    return { eye, lid, low, arc, brow, sd, by: B.o.y, bz: B.o.z };
  });
  // La boca: el centro y dos comisuras que suben y bajan; `gape` es la boca abierta.
  const mouth = bone(head, G.mouthAt.x, G.mouthAt.y, G.mouthAt.z);
  const corners = [-1, 1].map((sd) => bone(mouth, sd * 0.055, 0.018, 0));
  put(G.mouth.clone(), mouth, (x) => [mouth, corners[x < 0 ? 0 : 1], sm(0.012, 0.058, Math.abs(x))]);
  const gape = put(G.gape.clone(), bone(mouth));
  const tear = put(tint(ball(0.0068, 0.0095, 0.0052, 0, 0, 0, 9), col('#cfeaff'), { glow: 0.55 }), bone(head));
  tear.scale.setScalar(0.001);
  const mood = createMood(Math.floor(baseHue));
  // Se unen todas las piezas y cada vértice queda atado a su hueso (o repartido entre dos).
  g.updateMatrixWorld(true);
  const parts = skin.map(([geo, b, weigh]) => {
    const n = geo.attributes.position.count;
    const p = geo.attributes.position;
    const si = new Uint8Array(n * 4);
    const sw = new Float32Array(n * 4);
    const self = bones.indexOf(b);
    for (let i = 0; i < n; i++) {
      const w = weigh ? weigh(p.getX(i), p.getY(i), p.getZ(i), i) : null;
      si[i * 4] = w ? bones.indexOf(w[0]) : self;
      si[i * 4 + 1] = w ? bones.indexOf(w[1]) : 0;
      sw[i * 4] = w ? 1 - w[2] : 1;
      sw[i * 4 + 1] = w ? w[2] : 0;
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return geo.applyMatrix4(b.matrixWorld);
  });
  const bodyGeo = mergeGeometries(parts);
  for (const q of parts) q.dispose();
  const knit = new THREE.SkinnedMesh(bodyGeo, W);
  const skeleton = new THREE.Skeleton(bones);
  g.add(knit);
  knit.bind(skeleton, new THREE.Matrix4());
  knit.boundingSphere = new THREE.Sphere(V(0, 0.75, 0), 1.35); // fija: con los brazos arriba o planeando también entra
  let gk = 0; // cuánto está planeando (0..1, suave)
  let sk = 0; // cuánto está sentado descansando (0..1, suave)
  let rest = null; // en el piso: 'floor' sentado con las piernas estiradas, 'sky' acostado mirando el cielo
  let fk = 0; // cuánto está en el piso
  let lk = 0; // cuánto está acostado
  let wings = 0; // segundos que le quedan de hacer el ángel de nieve
  let sitting = false;
  let crown = null;
  let mug = null; // lo que tiene en la mano (holdMug)
  let carrying = false; // lo lleva caminando (carry), no sólo sentado
  let holdK = 0;
  let sipT = 0;
  let chill = 0;
  // Farolito en la mano izquierda: ilumina un poquito y hace que se te vea de noche.
  const lantern = new THREE.Group();
  lantern.position.set(0, -0.38 + ELBOW, 0.06);
  const lb = new THREE.Mesh(G.lantern, new THREE.MeshBasicMaterial({ map: lanternTexture(), color: new THREE.Color(1.55, 1.12, 0.68) }));
  lb.position.y = -0.1;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.38, color: new THREE.Color(1, 0.75, 0.45) }));
  halo.scale.setScalar(0.7);
  halo.position.y = -0.1;
  lantern.add(lb, halo);
  arms[1].lo.add(lantern);
  let lanternLight = null;
  if (light) {
    const l = new THREE.PointLight('#ffb36b', glow, 6, 1.8);
    l.position.y = -0.1;
    lantern.add(l);
    lanternLight = l;
  }
  let blinkT = 1 + Math.random() * 3;

  // Sombra de contacto suave.
  const shadow = new THREE.Mesh(G.shadow, new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000', transparent: true, opacity: sunShadeOn() ? 0.38 : 0.6, depthWrite: false }));
  const shadowY = 0.025;
  shadow.position.y = shadowY;
  shadow.renderOrder = 1;
  g.userData.sunDyn = true; // proyecta en el mapa de lo que se mueve (sunshade.js)
  g.add(shadow);

  let phase = Math.random() * TAU;
  let t = Math.random() * 10;
  // Lo que da peso: resortes para el cuerpo y para cada cosa que cuelga.
  const S = {
    lean: new Spring(70, 10), bank: new Spring(60, 10), drop: new Spring(260, 19), shift: new Spring(16, 6.5), yaw: new Spring(38, 9.5), nod: new Spring(42, 10),
    lanX: new Spring(46, 2.6), lanZ: new Spring(46, 2.6), flapX: new Spring(52, 5), flapZ: new Spring(48, 4.6), flapT: new Spring(40, 3.8),
    hatX: new Spring(75, 6.5), hatZ: new Spring(75, 6.5), tipX: new Spring(46, 4.2), tipZ: new Spring(46, 4.2), lockX: new Spring(48, 5), lockZ: new Spring(48, 5), lockT: new Spring(36, 4),
    skirtX: new Spring(80, 9), skirtZ: new Spring(80, 9), load: new Spring(420, 34), land: new Spring(120, 15), squash: new Spring(240, 15), lift: new Spring(34, 5),
  };
  const was = V(NaN, 0, 0); // dónde estaba el cuadro anterior: de ahí sale la aceleración de verdad (caminando, en el trineo, volando)
  const vel = V(0, 0, 0);
  const acc = V(0, 0, 0);
  const qi = new THREE.Quaternion();
  const tv = V(0, 0, 0);
  let bobY = 0;
  let flying = false; // en el aire, saltando
  let airK = 0;
  let leapTop = 0;
  let bobV = 0;
  let sideT = 2;
  let side = 1;
  let fid = null; // un gesto chiquito de cuando está quieto
  let fidT = 5 + Math.random() * 7;
  let skateK = 0;
  let act = null; // { kind, t, dur }
  let lookYaw = 0;
  let leashing = false;
  let glanceT = 2;
  let glance = 0;
  let glanceUp = 0;
  let gaze = null; // adónde mira en el mundo (su mascota, una vela…)
  let fidK = 0;
  let tearT = 0;
  const gv = V(0, 0, 0);
  return {
    group: g,
    head,
    handWorld(v = new THREE.Vector3()) { return arms[0].lo.localToWorld(v.set(0, -0.36 + ELBOW, 0.02)); },
    // Lo más alto de la cabeza, un poco adelante (para la mariposa que se posa).
    crownWorld(v = new THREE.Vector3()) {
      if (!crown) {
        // La altura sale de la malla (gorro, sombrero, corona o pelo): lo más alto que haya en ese lugar.
        crown = V(0.04, 0.2, 0.05);
        const inv = skeleton.boneInverses[bones.indexOf(head)];
        const pos = bodyGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(inv);
          if (Math.hypot(v.x - crown.x, v.z - crown.z) < 0.07) crown.y = Math.max(crown.y, v.y);
        }
      }
      return head.localToWorld(v.copy(crown));
    },
    // La mano que lleva la correa (la del farolito es la otra).
    leashHand(v = new THREE.Vector3()) { return arms[0].lo.localToWorld(v.set(0, -0.38 + ELBOW, 0.03)); },
    // Con correa: el brazo un poco hacia adelante.
    set leashing(v) { leashing = v; },
    throw() { act = { kind: 'throw', t: 0, dur: 0.55 }; },
    wave() { act = { kind: 'wave', t: 0, dur: 1.6 }; mood.hold('alegria', 2.4); },
    // Ofrecer algo a la ofrenda: los dos brazos hacia adelante, una leve reverencia y un instante de recuerdo.
    offer() { act = { kind: 'offer', t: 0, dur: 1.3 }; mood.hold('recuerdo', 3); },
    // Abrazo: se abraza a sí mismo y se mece.
    hug() { act = { kind: 'hug', t: 0, dur: 1.9 }; mood.hold('ternura', 3.4); },
    // Sonreír un rato (segundos).
    smile(sec = 2) { mood.hold('alegria', sec); },
    // Una emoción por un ratito (MOODS en charFace.js), la de fondo mientras dura una situación y adónde mira.
    feel(name, sec = 2) { mood.hold(name, sec); },
    set mood(n) { mood.base = n; },
    get mood() { return mood.base; },
    get face() { return mood.name; },
    set gaze(v) { gaze = v; },
    // Trepar un escalón alto (el trineo) y saltar para bajar.
    climb(dur = 1.1) { act = { kind: 'climb', t: 0, dur }; },
    hop(dur = 0.6) { act = { kind: 'hop', t: 0, dur }; },
    // Agacharse a acariciar al espíritu.
    pet() { act = { kind: 'pet', t: 0, dur: 1.8 }; mood.hold('ternura', 4.5); },
    // Algo en la mano derecha mientras está sentado (la taza de chocolate junto al fuego). null la suelta.
    holdMug(obj) {
      carrying = false;
      if (mug) { mug.parent?.remove(mug); mug.userData.dispose?.(); }
      mug = obj || null;
      if (mug) {
        arms[0].lo.add(mug);
        mug.position.set(0.0, -0.4 + ELBOW, 0.075);
        mug.rotation.order = 'ZYX';
        sipT = 2.2;
      }
    },
    get mug() { return mug; },
    // Llevar algo caminando: el brazo adelante (o los dos, con `obj.userData.both`); con `sip`, le va dando sorbitos.
    carry(obj) { this.holdMug(obj); carrying = !!obj; },
    get carrying() { return carrying; },
    // Bailar: pasitos con zapateo, los brazos que se turnan y una vuelta entera.
    dance() { act = { kind: 'dance', t: 0, dur: DANCE }; fid = null; mood.hold('alegria', DANCE + 1); },
    danceTime: DANCE,
    // Arrodillarse y ofrecer la mano: tu mascota te da la patita.
    give() { act = { kind: 'give', t: 0, dur: 4.4 }; fid = null; mood.hold('ternura', 5.5); },
    // Un beso: la mano a la boca y se lo lleva el aire, para arriba.
    kiss() { act = { kind: 'kiss', t: 0, dur: 2.6 }; fid = null; mood.hold('recuerdo', 1.5); },
    // Sentarse en el piso ('floor') o acostarse a mirar el cielo ('sky', con `angel`, abre y cierra los brazos en la nieve).
    // null, caminar o sentarse en otro lado lo levanta.
    settle(kind = null, angel = false) { rest = kind; wings = kind === 'sky' && angel ? 6.5 : 0; act = null; fid = null; if (kind) mood.hold('gusto', 2.4); },
    get resting() { return rest; },
    // Frío (0..1): encoge los hombros, se abraza y tirita un poquito.
    set cold(v) { chill = v; },
    set sitting(v) { sitting = !!v; if (sitting) mood.hold('gusto', 1.8); },
    get sitting() { return sitting; },
    get busy() { return !!act; },
    // Con la cámara muy cerca (adentro del ascensor): el farolito sin halo ni luz, para no encandilar.
    set close(v) { halo.visible = !v; lb.material.color.setRGB(v ? 1.1 : 1.55, v ? 0.8 : 1.12, v ? 0.5 : 0.68); if (lanternLight) lanternLight.intensity = v ? 0 : glow; } /* a cero, no escondida: cambiar cuántas luces hay recompila todos los shaders */,
    // `speed` en m/s; `turn` en rad/s; `skating`: patinando.
    update(dt, { speed = 0, turn = 0, gliding = false, skating = false, leap = null } = {}) {
      dt = Math.min(dt, 0.1);
      const h = Math.min(dt, 0.04); // paso de los resortes: con pocos cuadros por segundo no se desarman
      t += dt;
      if (speed > 0.18 && sitting) sitting = false;
      if (rest && (speed > 0.18 || sitting || gliding || leap?.on)) rest = null;
      // Para acostarse, primero se sienta y después se tira para atrás; al levantarse, al revés.
      fk += ((rest || lk > 0.25 ? 1 : 0) - fk) * Math.min(1, dt * (rest ? 5 : 8));
      lk += ((rest === 'sky' && fk > 0.82 ? 1 : 0) - lk) * Math.min(1, dt * (rest ? 3 : 8));
      if (wings > 0 && lk > 0.8) wings -= dt;
      gk += ((gliding ? 1 : 0) - gk) * Math.min(1, dt * 6);
      sk += (((sitting && !gliding) ? 1 : 0) - sk) * Math.min(1, dt * 7);
      skateK += ((skating ? 1 : 0) - skateK) * Math.min(1, dt * 5);

      // Aceleración vista desde el cuerpo (adelante = z, izquierda = x).
      if (dt > 1e-4) {
        tv.copy(g.position).sub(was).divideScalar(dt);
        if (!(tv.lengthSq() < 4900)) tv.set(0, 0, 0); // primer cuadro o un salto de lugar
        tv.applyQuaternion(qi.copy(g.quaternion).invert());
        const f = Math.min(1, dt * 12);
        const ax = cl((tv.x - vel.x) * 12, 26);
        const ay = cl((tv.y - vel.y) * 12, 26);
        const az = cl((tv.z - vel.z) * 12, 26);
        vel.lerp(tv, f);
        acc.x += (ax - acc.x) * f;
        acc.y += (ay - acc.y) * f;
        acc.z += (az - acc.z) * f;
        was.copy(g.position);
      }
      const wind = Math.tanh(Math.hypot(vel.x, vel.z) / 9); // viento en contra al ir rápido

      // ---- paso: caminar → correr. Un ciclo son dos pasos; el largo del paso crece con la velocidad, así el pie no patina.
      const k = sm(0.05, 0.9, speed) * (1 - sk);
      const r = sm(2.1, 3.9, speed);
      const stride = 0.4 + 0.115 * speed;
      phase += ((Math.PI * speed) / stride) * dt * (1 - 0.62 * skateK);
      if (phase > TAU * 100) phase -= TAU * 100;
      const A = lerp(lerp(0.3, 0.52, clamp01(speed / 2)), 0.82, r) * k;
      const legP = [[0, 0, 0], [0, 0, 0]];
      for (let i = 0; i < 2; i++) {
        const f = phase + i * Math.PI;
        const sn = Math.sin(f);
        const cs = Math.cos(f);
        const lift = Math.max(0, Math.cos(f - 0.86 * Math.PI)); // la pierna que pasa hacia adelante
        const give = Math.max(0, Math.cos(f - 5.0)); // cede al apoyar
        const th = sn * A - (0.1 + 0.24 * r) * k * lift - 0.1 * r * k;
        const kn = (lerp(0.85, 1.7, r) * lift * lift + lerp(0.16, 0.42, r) * give * give + 0.14 * r) * k + 0.03;
        const on = sm(-0.35, 0.35, cs);
        const toe = Math.max(0, Math.cos(f - 4.55));
        legP[i][0] = th;
        legP[i][1] = kn;
        legP[i][2] = lerp(0.22 * k, -(th + kn) * 0.82, on) - 0.3 * toe * toe * k;
      }

      // ---- quieto: pasa el peso de una pierna a la otra y respira.
      const still = (1 - k) * (1 - sk) * (1 - gk) * (1 - fk);
      sideT -= dt;
      if (sideT < 0) { sideT = 3.5 + Math.random() * 5; side = Math.random() < 0.25 ? 0 : -Math.sign(side || 1); }
      const lean = S.shift.to(side, h) * still;
      const breathe = Math.sin(t * 2.0);
      for (let i = 0; i < 2; i++) {
        const free = Math.max(0, i ? -lean : lean); // la pierna que descansa afloja la rodilla
        legP[i][0] -= 0.13 * free;
        legP[i][1] += 0.27 * free;
        legP[i][2] -= 0.13 * free;
      }

      // ---- brazos, tronco y cabeza de base.
      const sn = Math.sin(phase);
      const cs = Math.cos(phase);
      const aw = lerp(0.55, 0.85, r) * k;
      const arm = [
        { x: -sn * aw + 0.02 * breathe * still, z: -0.12 - 0.05 * r * k, e: 0.2 + 0.14 * k + 1.05 * r * k + 0.28 * k * Math.max(0, sn), t: 0 },
        { x: sn * aw * 0.62 - 0.22 - 0.1 * k, z: 0.13 + 0.05 * k, e: 0.34 + 0.3 * k + 0.2 * r * k, t: 0 }, // la del farolito, más quieta
      ];
      if (leashing) { arm[0].x = -0.45 - 0.2 * k + sn * -0.12 * k; arm[0].e = 0.42; }
      const p = { drop: 0, roll: -0.055 * cs * k - 0.05 * lean, hy: -sn * (0.1 + 0.06 * r) * k + 0.03 * lean, sx: -0.018 * cs * k * (1 - 0.5 * r) + 0.02 * lean, tx: 0.035 * k + 0.13 * r, ty: sn * (0.24 + 0.1 * r) * k, tz: 0.05 * cs * k + 0.045 * lean, hx: 0, hyaw: 0, hz: 0 };
      if (skateK > 0.01) {
        // Empujes largos: el cuerpo se inclina, un pie se desliza y el otro se estira al costado y atrás.
        for (let i = 0; i < 2; i++) {
          const f = phase + i * Math.PI;
          const push = Math.max(0, Math.sin(f)) * k;
          legP[i][0] = lerp(legP[i][0], 0.62 * push - 0.32 * k, skateK);
          legP[i][1] = lerp(legP[i][1], 0.55 * k * (1 - push) + 0.12, skateK);
          legP[i][2] = lerp(legP[i][2], -(0.62 * push - 0.32 * k) * 0.5 - 0.3 * (1 - push) * k, skateK);
          arm[i].z = lerp(arm[i].z, (i ? 1 : -1) * (0.5 + 0.15 * Math.sin(phase)), skateK * k);
          arm[i].x = lerp(arm[i].x, (i ? 1 : -1) * 0.5 * sn, skateK * k);
        }
        p.tx = lerp(p.tx, 0.3, skateK * k);
        p.sx = lerp(p.sx, -0.05 * sn, skateK * k);
        p.roll = lerp(p.roll, 0.1 * sn, skateK * k);
      }

      // ---- gestitos sueltos: mirar el cielo, hamacarse en los talones, frotarse las manos, estirarse.
      fidT -= dt;
      if (fidT < 0) {
        fidT = 7 + Math.random() * 9;
        if (still > 0.9 && !act && !leashing) { const kinds = xmasHats ? ['sky', 'rock', 'rub', 'reach'] : ['sky', 'rock', 'reach', 'sky']; const kind = kinds[Math.floor(Math.random() * kinds.length)]; fid = { kind, t: 0, dur: kind === 'reach' ? 2.4 : 2.8 }; }
      }
      if (fid) {
        fid.t += dt;
        const q = fid.t / fid.dur;
        const e = sm(0, 0.22, q) * (1 - sm(0.76, 1, q)) * still * (act || leashing ? 0 : 1);
        fidK = e;
        if (fid.kind === 'sky') { p.hx -= 0.36 * e; p.tx -= 0.07 * e; } else if (fid.kind === 'rock') {
          const w = Math.sin(fid.t * 4.4) * e;
          p.tx += 0.07 * w;
          legP[0][2] += 0.2 * w; legP[1][2] += 0.2 * w;
          arm[0].x = lerp(arm[0].x, 0.5, e); arm[0].z = lerp(arm[0].z, 0.1, e); arm[0].e = lerp(arm[0].e, 0.1, e);
          p.hz += 0.09 * w;
        } else if (fid.kind === 'rub') {
          const w = Math.sin(fid.t * 15) * 0.1;
          arm[0].x = lerp(arm[0].x, -0.62 + w, e); arm[0].z = lerp(arm[0].z, 0.3, e); arm[0].e = lerp(arm[0].e, 1.25, e);
          arm[1].x = lerp(arm[1].x, -0.62 - w, e); arm[1].z = lerp(arm[1].z, -0.3, e); arm[1].e = lerp(arm[1].e, 1.1, e);
          p.hx += 0.14 * e;
        } else {
          arm[0].x = lerp(arm[0].x, -2.85, e); arm[0].z = lerp(arm[0].z, 0.12, e); arm[0].e = lerp(arm[0].e, 0.25, e);
          p.tx -= 0.1 * e; p.tz += 0.09 * e; p.hx -= 0.16 * e;
          legP[0][2] += 0.3 * e; legP[1][2] += 0.3 * e;
        }
        if (q >= 1) fid = null;
      }

      // ---- gestos: cada uno toma impulso, llega y afloja (entra y sale suave).
      let spin = 0; // la vuelta del baile
      if (act) {
        act.t += dt;
        const q = Math.min(1, act.t / act.dur);
        const e = sm(0, Math.min(0.4, 0.2 / act.dur), q) * (1 - sm(1 - Math.min(0.4, 0.28 / act.dur), 1, q));
        const over = (a, x, z, el, w = e) => { a.x = lerp(a.x, x, w); a.z = lerp(a.z, z, w); a.e = lerp(a.e, el, w); };
        const crouch = (v) => { for (const l of legP) { l[0] = lerp(l[0], -0.95, v); l[1] = lerp(l[1], 1.75, v); l[2] = lerp(l[2], -0.8, v); } };
        if (act.kind === 'throw') {
          // Atrás con todo el cuerpo, latigazo y el brazo sigue de largo.
          const back = sm(0, 0.22, q) * (1 - sm(0.24, 0.42, q));
          const fwd = sm(0.24, 0.42, q) * (1 - sm(0.55, 1, q));
          over(arm[0], lerp(-2.5, -0.5, sm(0.24, 0.5, q)), -0.25, lerp(1.5, 0.12, sm(0.24, 0.4, q)));
          arm[1].x = lerp(arm[1].x, lerp(-1.0, 0.35, sm(0.24, 0.5, q)), e * 0.8);
          p.ty += 0.55 * -back + 0.55 * fwd;
          p.tx += -0.16 * back + 0.26 * fwd;
          p.hy += -0.2 * back + 0.2 * fwd;
          legP[0][1] += 0.35 * back; legP[0][0] += 0.2 * fwd; legP[1][0] -= 0.3 * fwd; legP[1][1] += 0.3 * fwd;
        } else if (act.kind === 'pet') {
          crouch(e);
          const w = Math.sin(act.t * 6.5);
          over(arm[0], -1.0 + w * 0.1, -0.1 + w * 0.2, 0.35);
          over(arm[1], -0.35, 0.2, 0.8);
          p.tx += 0.42 * e; p.hx += 0.12 * e; p.hz += 0.12 * e; p.hyaw += 0.1 * w * e;
        } else if (act.kind === 'offer') {
          over(arm[0], -1.2, 0.16, 0.5);
          over(arm[1], -1.2, -0.16, 0.5);
          p.tx += 0.24 * e; p.hx += 0.2 * e;
          for (const l of legP) { l[0] -= 0.16 * e; l[1] += 0.32 * e; l[2] -= 0.16 * e; }
        } else if (act.kind === 'hug') {
          const w = Math.sin(act.t * 3.6) * e;
          over(arm[0], -0.95, 0.42, 1.55);
          over(arm[1], -0.85, -0.42, 1.45);
          p.tz += 0.09 * w; p.sx += 0.02 * w; p.hz += 0.13 * w; p.hx += 0.16 * e; p.tx += 0.05 * e;
        } else if (act.kind === 'climb') {
          // Una rodilla bien arriba, apoya, y después la otra; las manos se agarran del borde.
          const up = [bell(q / 0.52), bell((q - 0.44) / 0.52)];
          for (let i = 0; i < 2; i++) {
            legP[i][0] = lerp(legP[i][0], -1.25, up[i]);
            legP[i][1] = lerp(legP[i][1], 1.55, up[i]);
            legP[i][2] = lerp(legP[i][2], -0.25, up[i]);
          }
          over(arm[0], -1.15 + 0.35 * q, 0.02, 0.55);
          over(arm[1], -1.05 + 0.35 * q, -0.02, 0.6);
          p.tx += 0.26 * e; p.hx -= 0.1 * e; p.tz += 0.1 * (up[0] - up[1]);
        } else if (act.kind === 'hop') {
          // Se agacha, salta con los brazos abiertos y cae flojito.
          const c = Math.max(1 - sm(0, 0.24, q), sm(0.72, 0.84, q) * (1 - sm(0.86, 1, q)));
          crouch(c * sm(0, 0.1, q) * 0.75);
          const fly = sm(0.16, 0.36, q) * (1 - sm(0.7, 0.84, q));
          over(arm[0], -0.5, -1.0, 0.35, fly);
          over(arm[1], -0.5, 1.0, 0.35, fly);
          legP[0][0] = lerp(legP[0][0], -0.55, fly); legP[0][1] = lerp(legP[0][1], 0.75, fly);
          legP[1][0] = lerp(legP[1][0], 0.12, fly); legP[1][1] = lerp(legP[1][1], 0.5, fly);
          p.tx += 0.12 * fly;
        } else if (act.kind === 'dance') {
          // Un son: tres pasitos a cada lado, talón y punta, y los brazos arriba de a uno. En el medio, una vuelta.
          const b = act.t * 8.8;
          const s = Math.sin(b * 0.5);
          const st = Math.sin(b);
          const side = Math.sin(b * 0.25);
          for (let i = 0; i < 2; i++) {
            const u = Math.max(0, i ? st : -st);
            legP[i][0] = lerp(legP[i][0], -0.62 * u - 0.1, e); legP[i][1] = lerp(legP[i][1], 0.95 * u + 0.2, e); legP[i][2] = lerp(legP[i][2], -0.25 * u - 0.1 + 0.34 * (1 - u) * Math.max(0, side), e);
            const up1 = sm(-0.5, 0.5, i ? side : -side);
            over(arm[i], lerp(-0.45, -2.5, up1) + 0.12 * st, (i ? 1 : -1) * lerp(0.62, 0.42, up1), lerp(1.35, 0.55 + 0.2 * st, up1));
          }
          p.sx += 0.075 * s * e; p.roll += 0.12 * s * e; p.tz -= 0.1 * s * e; p.hy += 0.24 * side * e; p.ty -= 0.18 * side * e;
          p.hz += 0.15 * s * e; p.hx -= 0.06 * e; p.tx -= 0.03 * e;
          spin = Math.PI * 2 * (sm(0.44, 0.6, q) + sm(0.8, 0.94, q));
        } else if (act.kind === 'give') {
          // Rodilla en tierra, la palma abierta, y sube y baja apenas mientras le da la patita.
          const shakes = Math.sin(act.t * 7) * sm(0.36, 0.44, q) * (1 - sm(0.72, 0.8, q));
          legP[0][0] = lerp(legP[0][0], -0.2, e); legP[0][1] = lerp(legP[0][1], 1.75, e); legP[0][2] = lerp(legP[0][2], 0.5, e);
          legP[1][0] = lerp(legP[1][0], -1.38, e); legP[1][1] = lerp(legP[1][1], 1.5, e); legP[1][2] = lerp(legP[1][2], -0.12, e);
          over(arm[0], -0.86 + shakes * 0.1, 0.12, 0.3 - shakes * 0.12);
          over(arm[1], -0.5, 0.16, 0.9);
          p.tx += 0.24 * e; p.hx += 0.16 * e; p.hz += 0.1 * e;
        } else if (act.kind === 'kiss') {
          const to = sm(0.04, 0.2, q) * (1 - sm(0.34, 0.5, q)); // la mano en la boca
          const go = sm(0.34, 0.52, q) * (1 - sm(0.82, 1, q)); // y el brazo que se lo da al cielo
          over(arm[0], lerp(-1.24, -2.5, go), lerp(0.3, -0.34, go), lerp(1.62, 0.12, go), Math.max(to, go));
          p.hx += 0.12 * to - 0.42 * go; p.tx -= 0.1 * go; p.tz += 0.06 * go;
          const up = 0.34 * go;
          legP[0][2] += up; legP[1][2] += up;
        } else if (act.kind === 'wave') {
          // Se empina, levanta el brazo y saluda desde el codo.
          const w = Math.sin(act.t * 11);
          over(arm[0], -2.75, -0.5 + w * 0.1, 0.25);
          arm[0].t = lerp(0, -0.25 + w * 0.55, e);
          p.tz += 0.09 * e; p.hz -= 0.12 * e; p.hx -= 0.08 * e;
          const hop = bell(q / 0.3) * 0.22;
          legP[0][2] += hop; legP[1][2] += hop;
        }
        if (q >= 1) act = null;
      }
      // Con algo en la mano, de pie: adelante del pecho, sin que se vuelque al caminar.
      holdK += ((mug && carrying && sk < 0.3 && gk < 0.3 ? 1 : 0) - holdK) * Math.min(1, dt * 6);
      if (holdK > 0.01 && mug) {
        const w = holdK * (act ? 0.35 : 1);
        const both = mug.userData.both ? 1 : 0;
        const bob = Math.sin(phase * 2) * 0.03 * k;
        arm[0].x = lerp(arm[0].x, -0.78 + bob, w); arm[0].z = lerp(arm[0].z, 0.2 * both + 0.06, w); arm[0].e = lerp(arm[0].e, 1.02, w);
        if (both) { arm[1].x = lerp(arm[1].x, -0.74 + bob, w); arm[1].z = lerp(arm[1].z, -0.34, w); arm[1].e = lerp(arm[1].e, 1.0, w); }
      }

      // Con frío, quieto: se abraza y tirita a ratitos.
      if (chill > 0.01 && !act && !fid && !leashing && k < 0.2 && sk < 0.1 && gk < 0.1) {
        const c = chill * (1 - k / 0.2);
        const shake = Math.sin(t * 38) * Math.max(0, Math.sin(t * 1.1)) * 0.022 * c;
        arm[0].x = lerp(arm[0].x, -0.7, c); arm[0].z = lerp(arm[0].z, 0.4, c) + shake; arm[0].e = lerp(arm[0].e, 1.35, c);
        arm[1].x = lerp(arm[1].x, -0.6, c * 0.7); arm[1].z = lerp(arm[1].z, -0.2, c * 0.7); arm[1].e = lerp(arm[1].e, 1.1, c * 0.7);
        p.tx += 0.09 * c; p.sx += shake * 0.35; p.hx += 0.1 * c; p.hz += shake * 1.5;
        for (const l of legP) { l[0] -= 0.12 * c; l[1] += 0.24 * c; l[2] -= 0.12 * c; }
      }
      // Planeando: brazos bien abiertos, el cuerpo hacia adelante y las piernas atrás, una más floja que la otra.
      if (gk > 0.01) {
        const w = Math.sin(t * 5) * 0.06;
        for (const [i, sd] of [[0, -1], [1, 1]]) {
          arm[i].z = lerp(arm[i].z, sd * (1.42 + w) - cl(turn * 0.12, 0.3), gk);
          arm[i].x = lerp(arm[i].x, -0.2, gk);
          arm[i].e = lerp(arm[i].e, 0.18 - w, gk);
          legP[i][0] = lerp(legP[i][0], 0.42 + (i ? 0.12 : -0.05) + Math.sin(t * 3.1 + i * 2) * 0.09, gk);
          legP[i][1] = lerp(legP[i][1], 0.4 + (i ? 0.25 : 0) + Math.sin(t * 3.1 + i * 2 - 0.8) * 0.12, gk);
          legP[i][2] = lerp(legP[i][2], 0.45, gk);
        }
        p.tx = lerp(p.tx, 0.32, gk); p.hx = lerp(p.hx, -0.24, gk); p.ty *= 1 - gk; p.hy *= 1 - gk;
      }
      // Sentado: rodillas dobladas, las piernas se hamacan apenas, las manos sobre la falda.
      // ---- el salto: se agacha con los brazos atrás, se estira al subir, junta las rodillas arriba, abre los brazos al caer y
      // amortigua con todo el cuerpo.
      const up = leap?.on && leap.pre <= 0;
      if (up && !flying) S.squash.v += 3.4; // el estirón del despegue
      if (!up && flying) { S.land.v += 7.5 * cl(0.55 + leapTop * 0.6, 1.1); S.squash.v -= 4.2; }
      if (up) leapTop = Math.max(flying ? leapTop : 0, leap.h);
      flying = !!up;
      airK += ((up ? 1 : 0) - airK) * Math.min(1, dt * (up ? 18 : 14));
      const load = S.load.to(leap?.on && leap.pre > 0 ? 1 : 0, h);
      const land = Math.max(0, S.land.to(0, h));
      const sink = clamp01(Math.max(load * 0.62, land)) * (1 - sk);
      if (sink > 0.01) {
        for (const l of legP) { l[0] = lerp(l[0], -0.98, sink); l[1] = lerp(l[1], 1.8, sink); l[2] = lerp(l[2], -0.82, sink); }
        p.tx += 0.34 * sink; p.hx -= 0.22 * sink;
        const back = load > land;
        for (let i = 0; i < 2; i++) { arm[i].x = lerp(arm[i].x, back ? 0.85 : -0.55, sink * 0.8); arm[i].z = lerp(arm[i].z, (i ? 1 : -1) * (back ? 0.2 : 0.62), sink * 0.8); arm[i].e = lerp(arm[i].e, 0.35, sink * 0.7); }
      }
      if (airK > 0.01) {
        const rise = sm(-0.4, 3.2, leap?.vy ?? 0); // 1 subiendo, 0 cayendo
        const top = clamp01(1 - Math.abs((leap?.vy ?? 0) + 0.2) / 2.6);
        const run = sm(2, 5, speed);
        // Corriendo, una zancada larga; parado, las dos rodillas juntas.
        const T = [[lerp(-0.25, -1.05, run), lerp(0.5, 0.75, run)], [lerp(-0.12, 0.6, run), lerp(0.42, 0.95, run)]];
        for (let i = 0; i < 2; i++) {
          const th = T[i][0] * (1 - rise * 0.75) - 0.7 * top * (1 - run);
          const kn = T[i][1] * (1 - rise * 0.8) + 0.95 * top * (1 - run);
          legP[i][0] = lerp(legP[i][0], th, airK);
          legP[i][1] = lerp(legP[i][1], kn, airK);
          legP[i][2] = lerp(legP[i][2], lerp(-0.1, 0.62, rise), airK); // la punta del pie se estira al despegar
          const sg = i ? 1 : -1;
          arm[i].x = lerp(arm[i].x, lerp(-0.45, -2.3 + i * 0.35, rise), airK);
          arm[i].z = lerp(arm[i].z, sg * lerp(1.25, 0.35, rise) + Math.sin(t * 17 + i * 2) * 0.12 * (1 - rise), airK);
          arm[i].e = lerp(arm[i].e, lerp(0.25, 0.45, rise), airK);
        }
        p.tx = lerp(p.tx, lerp(0.16, -0.12, rise), airK);
        p.hx = lerp(p.hx, lerp(0.26, -0.24, rise), airK);
        p.ty *= 1 - airK; p.roll *= 1 - airK; p.sx *= 1 - airK;
      }
      const stretch = cl(S.squash.to(airK * cl((leap?.vy ?? 0) * 0.012, 0.06), h), 0.17) * (1 - sk);
      body.scale.set(1 - stretch * 0.55, 1 + stretch, 1 - stretch * 0.55);

      let sip = 0;
      if (mug && carrying && mug.userData.sip && sk < 0.3 && k < 0.3 && !act) {
        sipT -= dt;
        if (sipT < -1.8) sipT = 4 + Math.random() * 3;
        sip = sipT < 0 ? sm(0, 0.35, -sipT / 1.8) * (1 - sm(0.7, 1, -sipT / 1.8)) : 0;
        arm[0].x -= 0.6 * sip; arm[0].z += 0.12 * sip; arm[0].e += 0.5 * sip; p.hx -= 0.14 * sip;
      }
      if (sk > 0.01) {
        for (let i = 0; i < 2; i++) {
          const w = Math.sin(t * 1.5 + i * 2.6);
          legP[i][0] = lerp(legP[i][0], -1.42, sk);
          legP[i][1] = lerp(legP[i][1], 1.22 + w * 0.14, sk);
          legP[i][2] = lerp(legP[i][2], 0.1 - w * 0.06, sk);
          arm[i].x = lerp(arm[i].x, -0.5, sk);
          arm[i].z = lerp(arm[i].z, i ? 0.04 : -0.04, sk);
          arm[i].e = lerp(arm[i].e, 0.75, sk);
        }
        p.tx = lerp(p.tx, -0.08 + 0.015 * breathe, sk); p.sx *= 1 - sk; p.roll *= 1 - sk; p.tz *= 1 - sk * 0.7;
        // Con la taza: la sostiene con las dos manos y cada tanto toma un sorbito.
        if (mug) {
          sipT -= dt;
          if (sipT < -1.8) sipT = 4.5 + Math.random() * 3;
          sip = sipT < 0 ? sm(0, 0.35, -sipT / 1.8) * (1 - sm(0.7, 1, -sipT / 1.8)) : 0;
          arm[0].x = lerp(arm[0].x, -0.62 - 0.62 * sip, sk); arm[0].z = lerp(arm[0].z, 0.2 + 0.08 * sip, sk); arm[0].e = lerp(arm[0].e, 1.15 + 0.35 * sip, sk);
          arm[1].x = lerp(arm[1].x, -0.6 - 0.3 * sip, sk); arm[1].z = lerp(arm[1].z, -0.26, sk); arm[1].e = lerp(arm[1].e, 1.1 + 0.2 * sip, sk);
          p.hx = lerp(p.hx, 0.06 - 0.2 * sip, sk);
        }
      }

      // En el piso: las piernas estiradas (los pies se hamacan), una mano atrás; acostado, los brazos abiertos.
      let legZ = 0;
      if (fk > 0.01) {
        const fan = wings > 0 ? sm(0, 0.8, wings) * lk * (0.5 - 0.5 * Math.cos((6.5 - wings) * 3.4)) : 0;
        legZ = (0.14 + 0.05 * lk + 0.3 * fan) * fk;
        for (let i = 0; i < 2; i++) {
          const w = Math.sin(t * 1.7 + i * 1.1);
          legP[i][0] = lerp(legP[i][0], -1.5 + 0.03 * lk, fk); legP[i][1] = lerp(legP[i][1], 0.1, fk); legP[i][2] = lerp(legP[i][2], -0.12 + 0.16 * w, fk);
        }
        const open = lk * (0.62 + 0.95 * fan);
        arm[0].x = lerp(arm[0].x, lerp(0.62, 0.06, lk), fk); arm[0].z = lerp(arm[0].z, -0.3 - open, fk); arm[0].e = lerp(arm[0].e, 0.06, fk); arm[0].t *= 1 - fk;
        arm[1].x = lerp(arm[1].x, lerp(-0.42, 0.06, lk), fk); arm[1].z = lerp(arm[1].z, 0.2 + open, fk); arm[1].e = lerp(arm[1].e, lerp(0.7, 0.06, lk), fk);
        p.tx = lerp(p.tx, lerp(-0.2, -1.34, lk) + 0.015 * breathe, fk); p.sx *= 1 - fk; p.roll *= 1 - fk; p.tz *= 1 - fk; p.hx = lerp(p.hx, p.hx * 0.6 - 0.1, fk);
      }

      // ---- a los huesos. La altura de la cadera sale de las piernas: el pie que apoya queda en el piso.
      const reach = (l) => THIGH * Math.cos(l[0]) + SHIN * Math.cos(l[0] + l[1]) + 0.08;
      const a = reach(legP[0]);
      const b = reach(legP[1]);
      const tall = 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + 0.0012));
      const flight = 0.075 * r * k * sn * sn * (1 - skateK); // al correr, un instante en el aire
      const ground = (tall - 0.474 + flight) * (1 - gk) * (1 - airK);
      hips.position.y = lerp(lerp(0.46, 0.34, sk), 0.13, fk);
      hips.position.z = 0.08 * sk + 0.26 * lk - 0.12 * fk * (1 - lk);
      const y0 = S.drop.to(0, h, cl(acc.y * -0.0016, 0.03) - Math.abs(cl(acc.z, 14)) * 0.0011 * (1 - sk) * (1 - gk));
      body.position.y = lerp(ground, 0, Math.max(sk, fk)) + 0.004 * breathe * (1 - k) + cl(y0, 0.06);
      body.position.x = p.sx;
      for (let i = 0; i < 2; i++) {
        const l = legs[i];
        l.up.rotation.x = legP[i][0];
        l.up.rotation.z = -p.sx * 1.6 - p.roll + (i ? 1 : -1) * 0.012 + (i ? 1 : -1) * 0.34 * skateK * k * Math.max(0, Math.sin(phase + i * Math.PI)) + (i ? -1 : 1) * 0.04 * r * k + (i ? 1 : -1) * legZ;
        l.lo.rotation.x = legP[i][1];
        l.foot.rotation.x = legP[i][2];
        const A0 = arm[i];
        const q = arms[i];
        q.up.rotation.x = A0.x;
        q.up.rotation.z = A0.z;
        q.lo.rotation.x = -A0.e;
        q.lo.rotation.z = A0.t;
        // Los hombros suben con el aire y acompañan el brazo levantado.
        q.up.position.y = shoulderY + 0.004 * breathe + 0.02 * sm(1.6, 2.8, -A0.x);
      }
      // Se inclina al arrancar, se tira atrás al frenar y se vuelca hacia adentro en las curvas.
      const heave = S.lean.to(cl(acc.z * 0.022, 0.24) * (1 - sk * 0.6), h);
      const bank = S.bank.to(cl(-turn * (0.03 + speed * 0.022), 0.22) * (1 - gk) + cl(-turn * 0.22, 0.45) * gk, h);
      body.rotation.z = bank;
      body.rotation.y = spin;
      hips.rotation.set(0, p.hy, p.roll);
      torso.rotation.set(p.tx + heave, p.ty - p.hy, p.tz - p.roll - bank * 0.25);
      const br = 1 + breathe * 0.013 * (1 - k * 0.5);
      tor.scale.set(br, 1 + breathe * 0.004, br);

      // ---- cabeza: mira adonde va a doblar antes que el cuerpo, y se mantiene quieta mientras el cuerpo se mueve.
      glanceT -= dt;
      if (glanceT < 0) {
        glanceT = 1.8 + Math.random() * 4;
        glance = Math.random() < 0.3 ? 0 : (Math.random() - 0.5) * 1.3;
        glanceUp = (Math.random() - 0.6) * 0.22;
        if (Math.random() < 0.4 && blinkT > 0.2) blinkT = 0.16; // al mover la mirada, parpadea
      }
      const free = clamp01(1 - speed / 0.5);
      let toYaw = glance * free;
      let toUp = glanceUp * free;
      if (gaze && gk < 0.5) {
        // Mira algo de verdad: la cabeza acompaña hasta donde da el cuello; quedando atrás, deja de mirar.
        tv.copy(gaze).sub(gv.copy(g.position).setY(g.position.y + 1.17 + body.position.y)).applyQuaternion(qi.copy(g.quaternion).invert());
        const yaw = Math.atan2(tv.x, tv.z);
        const w = (1 - sm(1.5, 2.1, Math.abs(yaw))) * lerp(0.55, 1, free);
        toYaw = lerp(toYaw, cl(yaw, 1.05), w);
        toUp = lerp(toUp, cl(-Math.atan2(tv.y, Math.hypot(tv.x, tv.z)) * 0.8, 0.55), w);
      }
      lookYaw = S.yaw.to(toYaw + cl(turn * 0.2, 0.5) * (1 - free * 0.6), h);
      const nod = S.nod.to(p.hx + toUp - 0.05 * r, h);
      head.rotation.set(nod - (p.tx + heave) * 0.72 * (1 - 0.9 * lk), lookYaw + p.hyaw - p.ty * 0.85, p.hz - mood.v.hd * mood.high * 0.13 + Math.sin(t * 1.3) * 0.02 - lookYaw * 0.07 - (p.tz - bank * 0.25) * 0.7 - bank * 0.6);

      // ---- cara.
      blinkT -= dt;
      const closed = blinkT < 0.13 ? 1 - Math.abs(blinkT - 0.065) / 0.065 : 0;
      if (blinkT < 0) blinkT = 1.8 + Math.random() * 4;
      // La emoción: la del gesto que está haciendo manda; después, la del ratito o la de la situación.
      const doing = airK > 0.4 ? 'alegria' : act ? (act.kind === 'throw' ? (act.t < act.dur * 0.6 ? 'esfuerzo' : 'alegria') : act.kind === 'hug' ? 'gusto' : null)
        : sip > 0.3 ? 'gusto' : fid && fidK > 0.4 ? (fid.kind === 'sky' ? 'asombro' : fid.kind === 'rub' ? 'frio' : fid.kind === 'reach' ? 'gusto' : null) : null;
      if (mood.update(h, doing, (toYaw - lookYaw) * 0.75 + lookYaw * 0.18, (toUp - (nod - p.hx)) * 0.7 + toUp * 0.3) && blinkT > 0.2) blinkT = 0.15;
      const E = mood.v;
      const shut = clamp01(E.cz);
      const lidK = Math.max(closed, shut, clamp01(E.up));
      const wide01 = Math.max(0, -E.up);
      for (const e of eyes) {
        const as = E.as * (e.sd === mood.high ? 1 : -0.35);
        e.lid.rotation.x = lerp(-0.68 - 0.3 * wide01 - 0.1 * Math.max(0, as), 1.5, lidK);
        e.lid.rotation.z = -e.sd * 0.3 * E.tl * (1 - lidK * 0.6);
        e.lid.scale.setScalar(1 + Math.max(0, E.eye));
        e.low.scale.copy(e.lid.scale);
        e.low.rotation.x = lerp(1.05, 0.32, clamp01(Math.max(E.lo * 0.75, closed * 0.6, shut)));
        e.low.rotation.z = e.sd * 0.12 * E.tl;
        // Pestañas: «^» de contento, «u» si sólo los cierra.
        e.arc.scale.setScalar(shut > 0.6 || lidK > 0.86 ? 1 : 0.001);
        e.arc.rotation.z = shut > 0.6 ? 0 : Math.PI;
        e.arc.position.y = shut > 0.6 ? -0.006 : 0.004;
        e.eye.scale.setScalar(lidK < 0.92 ? 1 + E.eye : 0.001);
        // Los ojos llegan primero, la cabeza después.
        e.eye.rotation.y = E.gx;
        e.eye.rotation.x = E.gy;
        e.brow.position.y = e.by + (E.by * 0.9 + as * 0.8 + E.breath) * 0.0125;
        e.brow.position.z = e.bz - Math.max(0, E.by) * 0.002;
        e.brow.rotation.z = -e.sd * E.bt * 0.34 + e.sd * as * 0.12;
      }
      const smile = cl(E.sm + E.breath, 1.3);
      const open = clamp01(E.op * (0.94 + 0.06 * Math.sin(t * 6)));
      mouth.scale.x = 1 + E.mw + 0.1 * Math.max(0, smile);
      const my = Math.max(0, 0.003 * smile + 0.007 * open);
      mouth.position.y = G.mouthAt.y + my;
      mouth.position.z = G.mouthAt.z + tab(G.mouthZ, my / 0.004);
      for (const [i, sd] of [[0, -1], [1, 1]]) {
        corners[i].position.set(sd * (0.055 + 0.004 * smile), 0.018 + smile * (smile > 0 ? 0.0125 : 0.02), tab(G.cornZ, (smile + 1) * 2));
        corners[i].rotation.z = sd * 0.35 * Math.max(0, smile);
      }
      const o = open < 0.04 ? 0.001 : open;
      gape.scale.set(o < 0.01 ? 0.001 : 0.5 + 0.5 * o, o * (1.05 - E.mw * 0.7), o);
      // La lagrimita del reencuentro: asoma, baja despacio por el cachete y vuelve a empezar.
      tearT = E.tr > 0.35 ? tearT + h / 3.4 : 0;
      if (tearT > 1.25) tearT = 0;
      const d = clamp01(tearT) ** 1.6 * (G.tear.length - 1);
      const di = Math.min(G.tear.length - 2, Math.floor(d));
      tear.position.lerpVectors(G.tear[di], G.tear[di + 1], d - di);
      const ts = sm(0, 0.16, tearT) * (1 - sm(0.9, 1.05, tearT));
      tear.scale.set(ts || 0.001, (ts || 0.001) * (1 + 0.35 * sm(0.2, 0.6, tearT)), ts || 0.001);

      // ---- todo lo que cuelga: farolito, sarape, bufanda, trenzas y la punta del gorro.
      const by = body.position.y;
      const nv = dt > 1e-4 ? cl((by - bobY) / dt, 3) : 0;
      const jolt = cl(nv - bobV, 0.8); // el sacudón de cada paso
      bobY = by;
      bobV = nv;
      const fx = cl(acc.z * -0.03, 0.55); // se quedan atrás al arrancar y siguen de largo al frenar
      const fz = cl(acc.x * 0.03, 0.4) + cl(turn * 0.07, 0.32);
      const gust = Math.sin(t * 1.7) * 0.5 + Math.sin(t * 0.63 + 2) * 0.5;
      const idle = 0.03 * gust;
      const J = jolt * 0.9;
      // En el aire la tela, el pelo y el gorro quedan atrás: aplastados al subir, flotando al caer.
      const F = S.lift.to(airK * cl((leap?.vy ?? 0) * -0.24, 1), h);
      lantern.rotation.x = S.lanX.to(-fx * 1.1 + 0.4 * wind * gk, h, J * 0.8) - arms[1].up.rotation.x - arms[1].lo.rotation.x - torso.rotation.x;
      lantern.rotation.z = S.lanZ.to(fz * 1.2 + idle, h, J * 0.35 * Math.sign(cs)) - arms[1].up.rotation.z;
      skirt.rotation.x = S.skirtX.to(-fx * 0.35 + 0.16 * wind * k, h, J * 0.25) * skirtK - 0.4 * p.tx * skirtK * (1 - gk);
      skirt.rotation.z = S.skirtZ.to(-fz * 0.3 - p.roll * 0.6, h) * skirtK;
      skirt.scale.set(1 + 0.2 * Math.max(0, F), 1 - 0.07 * Math.max(0, F), 1 + 0.2 * Math.max(0, F));
      if (flap) {
        flap.rotation.x = -0.2 - Math.max(-0.12, S.flapX.to(-fx * 0.8 + 0.1 * k + idle, h, J * 1.1) + torso.rotation.x * 0.9) - 0.95 * Math.max(-0.1, F);
        flap.rotation.z = 0.08 + S.flapZ.to(-fz * 0.9 + 0.12 * cs * k + wind * 0.35, h);
        flapTip.rotation.x = -S.flapT.to(-fx * 0.6 + S.flapX.v * 0.05, h, J * 0.9) * 0.8;
        flapTip.rotation.z = S.flapZ.v * 0.05;
      }
      if (lock) {
        lock.rotation.x = S.lockX.to(-fx * 0.6 + wind * 0.55 * k + 0.7 * wind * gk, h, J * 0.8) - nod * 0.4 + 0.9 * F;
        lock.rotation.z = S.lockZ.to(-fz * 0.8 - 0.1 * cs * k + idle * 0.5, h);
        lockTip.rotation.x = S.lockT.to(lock.rotation.x * 0.5 + S.lockX.v * 0.06, h, J * 0.7);
        lockTip.rotation.z = S.lockZ.v * 0.06;
      }
      if (hat.length) {
        const hx = S.hatX.to(-fx * 0.5 + wind * 0.32 + 0.55 * F, h, -J * 0.75);
        const hz = S.hatZ.to(-fz * 0.7 + idle * 0.7 - lookYaw * 0.06, h, -J * 0.5);
        const tx = S.tipX.to(hx * 0.9 + S.hatX.v * 0.05, h, -J * 0.5);
        const tz = S.tipZ.to(hz * 0.9 + S.hatZ.v * 0.05, h, -J * 0.6);
        hat[0].rotation.set(-cl(hx, 0.4) * 0.45, 0, cl(hz, 0.4) * 0.45);
        hat[1].rotation.set(-cl(tx, 0.6) * 0.7, 0, cl(tz, 0.6) * 0.7);
        hat[2].rotation.set(-cl(tx, 0.7), 0, cl(tz, 0.7) + cl(S.tipZ.v * 0.04, 0.3));
      }
      // La taza queda derecha aunque el brazo gire; al tomar, se inclina hacia la boca.
      if (mug) mug.rotation.set(-arms[0].up.rotation.x - arms[0].lo.rotation.x - torso.rotation.x - 0.55 * sip, 0, -arms[0].up.rotation.z);
      // La sombra se afloja cuando el cuerpo se despega.
      shadow.scale.setScalar((1 - cl(flight * 1.6, 0.2)) * (1 - 0.35 * cl(leap?.h ?? 0, 1)));
      shadow.position.y = shadowY - (leap?.h ?? 0);
    },
    dispose() {
      bodyGeo.dispose();
      skeleton.dispose();
      clothes.dispose();
      face.material.dispose();
      lb.material.dispose();
      halo.material.dispose();
      shadow.material.dispose();
    },
  };
}
