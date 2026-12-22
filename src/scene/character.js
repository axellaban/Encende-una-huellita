// El personaje de cada visitante (vos y los demás): cabezón, abrigado y con la cara pintada de calaverita. Mezcla lo
// más calentito de la Navidad (lana tejida, bufanda, mitones, botas con corderito, gorro con pompón) con el Día de
// Muertos (cempasúchil, papel picado y calaveritas bordadas, corona de flores). Camina, mira, saluda, abraza y tira la
// pelota. Todo hecho en código. Casi todo es una sola clase de material (`wool`) con el color en los vértices.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
       totalEmissiveRadiance += diffuseColor.rgb * 0.2 + (diffuseColor.rgb * 0.5 + vec3(0.2, 0.12, 0.05)) * eC * eC * eC;`;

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
  woolMat.customProgramCacheKey = () => `char-wool-1${ultraChars ? 'u' : ''}`;
  return woolMat;
}
function rimmed(mat, key) {
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n       ${RIM}`); };
  mat.customProgramCacheKey = () => `char-rim-1${key}${ultraChars ? 'u' : ''}`;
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
// Le pone color y "lana" a una pieza (queda lista para unir con las demás).
function tint(g, color, { glow = 0, fuzz = 0, knit = null } = {}) {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const C = new Float32Array(p.count * 3);
  const F = new Float32Array(p.count * 4);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    if (typeof color === 'function') color(c, p.getX(i), p.getY(i), p.getZ(i), uv.getX(i), uv.getY(i)); else c.copy(color);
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
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.fillStyle = i % 2 ? c1 : '#f29a2e'; g.beginPath(); g.ellipse(x + Math.cos(a) * 0.053, EYE.y + Math.sin(a) * 0.055, 0.0155, 0.0125, a, 0, TAU); g.fill(); }
    dot(x, EYE.y, 0.051, c2);
    g.strokeStyle = '#e9b448';
    g.lineWidth = 0.0035;
    g.beginPath(); g.arc(x, EYE.y, 0.0515, 0, TAU); g.stroke();
    // Puntitos y una hojita en el cachete.
    for (let i = 0; i < 3; i++) dot(s * (0.148 + i * 0.017), -0.052 - i * 0.02, 0.0052 - i * 0.0009, i % 2 ? '#f29a2e' : c1);
    // Cejas.
    g.strokeStyle = 'rgba(70,40,30,0.75)';
    g.lineCap = 'round';
    g.lineWidth = 0.007;
    g.beginPath(); g.arc(x, EYE.y - 0.03, 0.115, Math.PI / 2 - s * 0.05 - 0.2, Math.PI / 2 - s * 0.05 + 0.2); g.stroke();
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
  // Las filas van de la coronilla a la línea del pelo: el borde queda limpio y cae en mechones.
  const cap = grid(SEG(72), SEG(22), (u, v) => {
    const a = (u - 0.5) * TAU;
    const A = Math.abs(a);
    // Hasta dónde baja: flequillo peinado hacia un costado, patillas, detrás de la oreja y nuca.
    const fringe = 0.43 + a * 0.09 - 0.12 * Math.abs(Math.sin(a * 2.6 + 0.6)) ** 0.7 - 0.045 * Math.abs(Math.sin(a * 6.3 + 1));
    const temple = lerp(fringe, -0.22 - 0.1 * Math.abs(Math.sin(a * 6)), sm(0.86, 1.16, A));
    const line = lerp(temple, (style === 0 ? -0.6 : -0.76) - 0.05 * Math.abs(Math.sin(a * 5)), sm(1.32, 1.75, A));
    const th = v * Math.acos(line);
    const s = Math.sin(th);
    const y = Math.cos(th);
    const n = V(Math.sin(a) * s, y, Math.cos(a) * s);
    const edge = 1 - v ** 7;
    const full = (covered ? 0.024 : 0.04) + 0.016 * sm(0.5, 1, v) + 0.012 * sm(1.3, 2.2, A) * sm(0, 0.6, v);
    const p = headP(n.x, n.y, n.z).addScaledVector(n, lerp(-0.012, full, Math.sqrt(edge)) + 0.006 * Math.sin(a * 15 + y * 6) * s * edge);
    return [p.x, p.y, p.z];
  }, true);
  parts.push(tint(cap, strand, { fuzz: 2 }));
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
    const g = new THREE.TubeGeometry(c, SEG(18), 1, SEG(10), false);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const q = c.getPointAt(uv.getX(i)); const t = uv.getX(i); const r = 0.03 + 0.04 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.95) - (t > 0.97 ? 0.03 : 0); p.setXYZ(i, q.x + (p.getX(i) - q.x) * r, q.y + (p.getY(i) - q.y) * r, q.z + (p.getZ(i) - q.z) * r); }
    g.computeVertexNormals();
    parts.push(tint(g, strand, { fuzz: 2 }), flower(0.046, 0, 0.07, -0.31, '#f2820f', V(0, 0.7, -0.7)));
  }
  const g = mergeGeometries(parts);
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

export function createCharacter({ hue = 30, hat = null, light = false, glow = 2.2, lite = false } = {}) {
  detail = lite ? 0.62 : 1;
  const G = sharedGeo();
  const W = wool();
  const own = []; // geometrías con los colores de este personaje
  const rawHue = Math.max(0, Math.round(hue));
  const baseHue = ((rawHue % 360) + 360) % 360;
  const outfit = rawHue >= 360 ? Math.floor(rawHue / 360) % 4 : (Math.round(baseHue / 7) % 3 === 0 ? 1 : 0);
  // El peinado viaja escondido en el color (baseHue % 8: el bit 0 es el sombrero, los bits 1-2 el
  // peinado), así los demás te ven igual sin tocar el servidor.
  const useHat = hat ?? Math.round(baseHue) % 2 === 1;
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
  const mesh = (g, parent, mat = W, mine = true) => { if (mine) own.push(g); const m = new THREE.Mesh(g, mat); parent.add(m); return m; };
  const g = new THREE.Group();
  const body = new THREE.Group(); // todo lo que se mueve con el paso
  g.add(body);

  const hips = new THREE.Group();
  hips.position.y = 0.46;
  body.add(hips);
  // Piernas: pantalón de lana y botas con corderito.
  const pants = hsl(baseHue + 200, 0.24, 0.2);
  const boot = col(['#6b3f26', '#4b2c22', '#7d4a2a'][baseHue % 3]);
  const sole = col('#2c1b16');
  const legs = [-1, 1].map((sd) => {
    const leg = new THREE.Group();
    leg.position.set(sd * 0.092, 0, 0);
    mesh(mergeGeometries([
      tint(turned([[0.074, -0.3], [0.079, -0.24], [0.083, -0.12], [0.092, 0.02], [0.06, 0.07]], SEG(14), 8), pants, { knit: [22, 26] }),
      tint(turned([[0.076, -0.42], [0.08, -0.36], [0.081, -0.3], [0.084, -0.255]], SEG(16), 5), boot),
      tint(new THREE.TorusGeometry(0.079, 0.026, 8, SEG(18)).rotateX(Math.PI / 2).translate(0, -0.255, 0), cream, { fuzz: 2 }),
      tint(ball(0.082, 0.062, 0.128, 0, -0.392, 0.045, 16), (c, x, y, z) => c.copy(boot).multiplyScalar(z > 0.115 ? 1.22 : 1)),
      tint(turned([[0.0005, -0.46], [0.06, -0.4605], [0.082, -0.457], [0.088, -0.44], [0.084, -0.42]], SEG(18), 5).scale(1, 1, 1.5).translate(0, 0, 0.043), sole),
    ]), leg);
    hips.add(leg);
    return leg;
  });

  const torso = new THREE.Group();
  hips.add(torso);
  const wide = outfit === 0 || outfit === 2;
  const clothes = rimmed(M({ map: clothTexture(baseHue, outfit), side: THREE.DoubleSide }), 'c');
  const tor = mesh(torsoGeo(wide), torso, clothes, false);

  // Brazos: manga tejida, puño y mitón (o manito) con pulgar.
  const sleeve = outfit === 3 ? cream : base;
  const skinCol = col('#f4dcc0');
  const mitt = xmasHats ? w1 : skinCol;
  const arms = [-1, 1].map((sd) => {
    const arm = new THREE.Group();
    arm.position.set(sd * (wide ? 0.205 : 0.212), wide ? 0.375 : 0.385, 0);
    arm.rotation.z = sd * 0.12;
    const knitM = xmasHats ? { knit: [16, 12] } : {};
    mesh(mergeGeometries([
      tint(turned([[0.058, -0.285], [0.068, -0.262], [0.072, -0.2], [0.073, -0.1], [0.076, -0.01], [0.058, 0.05], [0.01, 0.07]], SEG(16), 34), (c, x, y) => { c.copy(y < -0.2 && y > -0.235 ? (outfit === 3 ? base : cream) : y < -0.165 && y > -0.19 ? col('#f3a02c') : sleeve); }, { knit: [20, 30] }),
      tint(new THREE.TorusGeometry(0.052, 0.019, 8, SEG(18)).rotateX(Math.PI / 2).scale(1, 1.25, 1).translate(0, -0.288, 0), xmasHats ? w2 : (outfit === 3 ? base : cream), xmasHats ? { fuzz: 2 } : { knit: [40, 2] }),
      tint(ball(0.05, 0.066, 0.045, 0, -0.352, 0.004, 14), mitt, knitM),
      tint(ball(0.02, 0.036, 0.02, 0, 0, 0, 10).rotateZ(sd * -0.75).translate(-sd * 0.046, -0.334, 0.018), mitt, knitM),
      ...(xmasHats ? [tint(ball(0.018, 0.018, 0.006, 0, -0.35, -0.043, 8), w2)] : []),
    ]), arm);
    torso.add(arm);
    return arm;
  });

  // Cuello: lo que abriga y lo que adorna.
  const neckParts = [];
  const flap = new THREE.Group(); // la punta de la bufanda se hamaca al caminar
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
    flap.position.set(0.085, 0.43, wide ? 0.172 : 0.165);
    flap.rotation.set(-0.22, 0.32, 0.08, 'YXZ');
    mesh(mergeGeometries(tail), flap);
    torso.add(flap);
    neckParts.push(flower(0.04, 0.088, 0.455, 0.178, '#f2820f', V(0.4, 0.3, 1)));
  } else if (outfit !== 1) {
    // Collar de cempasúchil.
    for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; const f = Math.max(0, Math.cos(a)); neckParts.push(flower(0.034, Math.sin(a) * 0.158, 0.425 - f * 0.05, Math.cos(a) * 0.15 + f * 0.03, i % 3 ? '#f2820f' : '#f7b02a', V(Math.sin(a), 0.5, Math.cos(a)))); }
  }
  mesh(mergeGeometries(neckParts), torso);

  const head = new THREE.Group();
  head.position.y = 0.715;
  torso.add(head);
  const face = mesh(G.head, head, rimmed(M({ map: faceTexture(baseHue) }), 'c'), false);
  const covered = xmasHats || useHat;
  mesh(hairGeo(hairStyle, Math.round(baseHue) % 4, covered), head, W, false);

  // Lo que lleva en la cabeza.
  const top = [];
  if (xmasHats) {
    // Gorro de lana largo que se dobla y cae de costado; vuelta de corderito bordada y una flor de cempasúchil.
    const bend = (t) => V(0.23 * t * t * 1.05, 0.135 + 0.275 * t - 0.2 * t * t * t, -0.045 - 0.1 * t * t);
    top.push(tint(grid(SEG(36), SEG(36), (u, v) => {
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
    top.push(tint(ring(0.268, 0.048, 0.132, -0.026, 1.02, 1, -0.16), cream, { fuzz: 2 }));
    // Guarda bordada en la vuelta: flor, rombo, flor.
    for (let i = -5; i <= 5; i++) { if (i === 3) continue; const a = i * 0.27; const p = V(Math.sin(a) * 0.328, 0.132 + 0.043 * Math.cos(a), Math.cos(a) * 0.314 - 0.026); top.push(tint(ball(0.0125, 0.0125, 0.006, 0, 0, 0, 8).rotateY(a).translate(p.x, p.y, p.z), i % 2 ? w1 : col('#f29a2e'))); }
    const e = bend(1);
    const pom = new THREE.IcosahedronGeometry(0.072, 3);
    pom.setIndex([...Array(pom.attributes.position.count).keys()]);
    { const p = pom.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.12 * Math.sin(p.getX(i) * 190) * Math.sin(p.getY(i) * 170 + 1) * Math.sin(p.getZ(i) * 180 + 2); p.setXYZ(i, p.getX(i) * k + e.x + 0.02, p.getY(i) * k + e.y - 0.035, p.getZ(i) * k + e.z); } }
    top.push(tint(pom, cream, { fuzz: 2 }));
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
  mesh(mergeGeometries(top), head);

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
    tint(ball(0.0095, 0.011, 0.005, -0.0125, 0.0155, er * 0.89, 9), col('#ffffff'), { glow: 0.5 }),
    tint(ball(0.0048, 0.0048, 0.003, 0.0125, -0.0125, er * 0.9, 7), col('#ffffff'), { glow: 0.2 }),
  ]);
  const lidGeo = tint(new THREE.SphereGeometry(er * 1.07, SEG(20), 8, 0, TAU, 0, Math.PI * 0.56), lidCol);
  own.push(eyeGeo, lidGeo);
  const inkMat = new THREE.MeshBasicMaterial({ color: '#2a141c' });
  const eyes = [-1, 1].map((sd) => {
    const at = faceAt(sd * EYE.x, EYE.y, -er * 0.52);
    const sock = new THREE.Group();
    sock.position.copy(at);
    sock.rotation.y = sd * 0.26;
    sock.scale.set(1, 1.08, 0.82);
    const eye = mesh(eyeGeo, sock, W, false);
    const lid = mesh(lidGeo, sock, W, false);
    const arc = new THREE.Mesh(G.arc, inkMat);
    arc.position.set(0, -0.006, er * 0.93);
    arc.visible = false;
    sock.add(arc);
    head.add(sock);
    return { eye, lid, arc };
  });
  const mouth = mesh(G.mouth, head, W, false);
  mouth.position.copy(G.mouthAt);
  let happy = 0;
  let gk = 0; // cuánto está planeando (0..1, suave)
  let sk = 0; // cuánto está sentado descansando (0..1, suave)
  let sitting = false;
  let mug = null; // lo que tiene en la mano (holdMug)
  let sipT = 0;
  let chill = 0;
  // Farolito en la mano izquierda: ilumina un poquito y hace que se te vea de noche.
  const lantern = new THREE.Group();
  lantern.position.set(0, -0.38, 0.06);
  const lb = new THREE.Mesh(G.lantern, new THREE.MeshBasicMaterial({ map: lanternTexture(), color: new THREE.Color(1.55, 1.12, 0.68) }));
  lb.position.y = -0.1;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.38, color: new THREE.Color(1, 0.75, 0.45) }));
  halo.scale.setScalar(0.7);
  halo.position.y = -0.1;
  lantern.add(lb, halo);
  arms[1].add(lantern);
  let lanternLight = null;
  if (light) {
    const l = new THREE.PointLight('#ffb36b', glow, 6, 1.8);
    l.position.y = -0.1;
    lantern.add(l);
    lanternLight = l;
  }
  let blinkT = 1 + Math.random() * 3;
  let skyT = 8 + Math.random() * 10;
  let sky = 0;

  // Sombra de contacto suave.
  const shadow = new THREE.Mesh(G.shadow, new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000', transparent: true, opacity: 0.6, depthWrite: false }));
  shadow.position.y = 0.025;
  shadow.renderOrder = 1;
  // Con sombras de verdad (pisos del cielo, calidad alta) el cuerpo proyecta su sombra.
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.add(shadow);

  let phase = 0;
  let t = Math.random() * 10;
  let act = null; // { kind, t, dur }
  let lookYaw = 0;
  let leashing = false;
  let glanceT = 2;
  let glance = 0;
  return {
    group: g,
    head,
    handWorld(v = new THREE.Vector3()) { return arms[0].localToWorld(v.set(0, -0.36, 0.02)); },
    // La mano que lleva la correa (la del farolito es la otra).
    leashHand(v = new THREE.Vector3()) { return arms[0].localToWorld(v.set(0, -0.38, 0.03)); },
    // Con correa: el brazo un poco hacia adelante.
    set leashing(v) { leashing = v; },
    throw() { act = { kind: 'throw', t: 0, dur: 0.55 }; },
    wave() { act = { kind: 'wave', t: 0, dur: 1.6 }; happy = Math.max(happy, 1.8); },
    // Ofrecer algo a la ofrenda: los dos brazos hacia adelante, una leve reverencia (y una sonrisa).
    offer() { act = { kind: 'offer', t: 0, dur: 1.3 }; happy = 2.6; },
    // Abrazo: se abraza a sí mismo y se mece.
    hug() { act = { kind: 'hug', t: 0, dur: 1.9 }; happy = 2.8; },
    // Sonreír un rato (segundos).
    smile(sec = 2) { happy = Math.max(happy, sec); },
    // Agacharse a acariciar al espíritu.
    pet() { act = { kind: 'pet', t: 0, dur: 1.8 }; },
    // Algo en la mano derecha mientras está sentado (la taza de chocolate junto al fuego). null la suelta.
    holdMug(obj) {
      if (mug) { mug.parent?.remove(mug); mug.userData.dispose?.(); }
      mug = obj || null;
      if (mug) {
        arms[0].add(mug);
        mug.position.set(0.0, -0.4, 0.075);
        mug.rotation.order = 'ZYX';
        sipT = 2.2;
      }
    },
    get mug() { return mug; },
    // Frío (0..1): encoge los hombros, se abraza y tirita un poquito.
    set cold(v) { chill = v; },
    set sitting(v) { sitting = !!v; if (sitting) happy = Math.max(happy, 2.5); },
    get sitting() { return sitting; },
    get busy() { return !!act; },
    // Con la cámara muy cerca (adentro del ascensor): el farolito sin halo ni luz, para no encandilar.
    set close(v) { halo.visible = !v; lb.material.color.setRGB(v ? 1.1 : 1.55, v ? 0.8 : 1.12, v ? 0.5 : 0.68); if (lanternLight) lanternLight.intensity = v ? 0 : glow; } /* a cero, no escondida: cambiar cuántas luces hay recompila todos los shaders */,
    // `speed` en m/s; `turn` en rad/s.
    update(dt, { speed = 0, turn = 0, gliding = false } = {}) {
      t += dt;
      if (speed > 0.18 && sitting) sitting = false;
      gk += ((gliding ? 1 : 0) - gk) * Math.min(1, dt * 6);
      sk += (((sitting && !gliding) ? 1 : 0) - sk) * Math.min(1, dt * 7);
      const k = Math.min(1, speed / 1.2);
      phase += dt * (speed > 0.05 ? 3.2 + speed * 1.35 : 0);
      const swing = Math.sin(phase) * (0.38 + 0.36 * Math.min(1, speed / 4)) * k;
      const idleSway = Math.sin(t * 1.45) * 0.015 * (1 - k);
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = leashing ? -0.55 - swing * 0.22 : -swing * 0.92 + Math.sin(t * 1.7) * 0.03 * (1 - k);
      arms[1].rotation.x = swing * 0.58 - 0.28 * (1 - k * 0.45);
      // El farolito se balancea suave como un péndulo con cada paso y en los giros.
      lantern.rotation.x = -swing * 0.32 + Math.sin(t * 2.4) * 0.04;
      lantern.rotation.z = THREE.MathUtils.clamp(turn * 0.08, -0.25, 0.25) + Math.cos(t * 1.9) * 0.03;
      body.position.y = Math.abs(Math.cos(phase)) * 0.048 * k + Math.sin(t * 2.1) * 0.007 * (1 - k);
      body.position.x = idleSway;
      // Un poquito de aplastar y estirar en cada paso, y la respiración cuando está quieto.
      const squash = k * (Math.abs(Math.cos(phase)) - 0.5) * 0.055;
      body.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);
      const breath = 1 + Math.sin(t * 2.2) * 0.014 * (1 - k * 0.5);
      tor.scale.set(breath, breath, breath);
      hips.rotation.y = Math.sin(phase) * 0.095 * k + idleSway * 1.5;
      // Parpadeo.
      blinkT -= dt;
      const closed = blinkT < 0.13 ? 1 - Math.abs(blinkT - 0.065) / 0.065 : 0;
      if (blinkT < 0) blinkT = 1.8 + Math.random() * 4;
      // Contento: se le cierran los ojitos (∩) y se le ensancha la sonrisa.
      happy = Math.max(0, happy - dt);
      const hk = Math.min(1, happy / 0.25);
      const lidK = Math.max(closed, hk);
      for (const e of eyes) {
        e.lid.rotation.x = lerp(-0.5, 1.5, lidK);
        e.arc.visible = hk > 0.6;
        e.eye.visible = lidK < 0.92;
        e.eye.rotation.y = lookYaw * 0.35;
      }
      mouth.scale.set(1 + 0.22 * hk, 1 + 0.45 * hk, 1);
      mouth.position.y = G.mouthAt.y + 0.005 * hk;
      // La punta de la bufanda se hamaca con el paso y queda atrás al correr.
      flap.rotation.x = -0.22 - Math.abs(swing) * 0.35 - 0.12 * k + Math.sin(t * 1.9) * 0.025;
      flap.rotation.z = 0.08 + Math.sin(phase) * 0.12 * k + THREE.MathUtils.clamp(turn * 0.05, -0.2, 0.2);
      // De vez en cuando, quieto, mira el cielo.
      skyT -= dt;
      if (skyT < 0) { skyT = 9 + Math.random() * 12; if (k < 0.1) sky = 2.2; }
      sky = Math.max(0, sky - dt);
      torso.rotation.y = swing * 0.18;
      torso.rotation.x = 0.06 * Math.min(1, speed / 4);
      body.rotation.z = THREE.MathUtils.clamp(-turn * speed * 0.02, -0.15, 0.15);
      // Mira a los costados cuando está quieto.
      glanceT -= dt;
      if (glanceT < 0) { glanceT = 2 + Math.random() * 4; glance = (Math.random() - 0.5) * 1.2; }
      lookYaw += ((speed > 0.3 ? 0 : glance) - lookYaw) * Math.min(1, dt * 3);
      head.rotation.y = lookYaw;
      head.rotation.z = Math.sin(t * 1.3) * 0.03 + lookYaw * 0.08;
      head.rotation.x = -Math.sin(Math.min(1, sky / 2.2) * Math.PI) * 0.32;
      if (act) {
        act.t += dt;
        const p = Math.min(1, act.t / act.dur);
        if (act.kind === 'throw') {
          const a = p < 0.4 ? -2.6 * (p / 0.4) : -2.6 + 3.2 * ((p - 0.4) / 0.6);
          arms[0].rotation.x = a;
          torso.rotation.y = (p < 0.4 ? -0.3 : 0.25) * Math.sin(Math.PI * p);
        } else if (act.kind === 'pet') {
          const e = Math.sin(Math.PI * p);
          torso.rotation.x = 0.55 * e;
          hips.position.y = 0.46 - 0.14 * e;
          legs[0].rotation.x = legs[1].rotation.x = -0.5 * e;
          arms[0].rotation.x = -1.1 * e;
          arms[0].rotation.z = -0.12 + Math.sin(act.t * 7) * 0.18 * e;
          head.rotation.x = 0.3 * e;
        } else if (act.kind === 'offer') {
          const e = Math.sin(Math.PI * Math.min(1, p * 1.25));
          arms[0].rotation.x = arms[1].rotation.x = -1.35 * e;
          arms[0].rotation.z = -0.12 + 0.25 * e;
          arms[1].rotation.z = 0.12 - 0.25 * e;
          torso.rotation.x = 0.18 * e;
          head.rotation.x = 0.22 * e;
        } else if (act.kind === 'hug') {
          const e = Math.sin(Math.PI * Math.min(1, p * 1.1));
          arms[0].rotation.x = arms[1].rotation.x = -1.05 * e;
          arms[0].rotation.z = -0.12 + 1.0 * e;
          arms[1].rotation.z = 0.12 - 1.0 * e;
          body.rotation.z = Math.sin(act.t * 4) * 0.08 * e;
          head.rotation.x = 0.18 * e;
          head.rotation.z = Math.sin(act.t * 4) * 0.1 * e;
        } else if (act.kind === 'wave') {
          arms[0].rotation.x = -2.7;
          arms[0].rotation.z = -0.4 + Math.sin(act.t * 12) * 0.35;
        }
        if (p >= 1) { act = null; arms[0].rotation.z = -0.12; arms[1].rotation.z = 0.12; hips.position.y = 0.46; head.rotation.x = 0; }
      } else { arms[0].rotation.z = -0.12; arms[1].rotation.z = 0.12; }
      // Con frío, quieto: se abraza y tirita a ratitos.
      if (chill > 0.01 && !act && !leashing && k < 0.2 && sk < 0.1 && gk < 0.1) {
        const c = chill * (1 - k / 0.2);
        const shake = Math.sin(t * 38) * Math.max(0, Math.sin(t * 1.1)) * 0.022 * c;
        arms[0].rotation.x = lerp(arms[0].rotation.x, -0.95, c);
        arms[0].rotation.z = lerp(-0.12, 0.62, c) + shake;
        arms[1].rotation.x = lerp(arms[1].rotation.x, -0.8, c * 0.6);
        torso.rotation.x += 0.09 * c;
        body.position.x += shake * 0.35;
        head.rotation.x += 0.1 * c;
        head.rotation.z += shake * 1.5;
      }
      // Planeando: brazos bien abiertos (el sarape hace de alas), el cuerpo hacia adelante, las piernas
      // atrás y se inclina en las curvas.
      if (gk > 0.01) {
        const flap = Math.sin(t * 5) * 0.06;
        arms[0].rotation.z = THREE.MathUtils.lerp(arms[0].rotation.z, -1.45 - flap, gk);
        arms[1].rotation.z = THREE.MathUtils.lerp(arms[1].rotation.z, 1.45 + flap, gk);
        arms[0].rotation.x = THREE.MathUtils.lerp(arms[0].rotation.x, -0.2, gk);
        arms[1].rotation.x = THREE.MathUtils.lerp(arms[1].rotation.x, -0.2, gk);
        legs[0].rotation.x = THREE.MathUtils.lerp(legs[0].rotation.x, 0.35 + flap, gk);
        legs[1].rotation.x = THREE.MathUtils.lerp(legs[1].rotation.x, 0.5 - flap, gk);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.32, gk);
        body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, THREE.MathUtils.clamp(-turn * 0.22, -0.45, 0.45), gk);
        head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.2, gk);
        happy = Math.max(happy, 0.5 * gk);
      }
      // Sentado descansando en un sillón o banquito: piernas flexionadas hacia adelante, manos relajadas y sonrisa tranquila.
      if (sk > 0.01) {
        const kick = Math.sin(t * 1.6) * 0.06;
        hips.position.y = THREE.MathUtils.lerp(hips.position.y, 0.34, sk);
        hips.position.z = THREE.MathUtils.lerp(0, 0.08, sk);
        legs[0].rotation.x = THREE.MathUtils.lerp(legs[0].rotation.x, -1.38 + kick, sk);
        legs[1].rotation.x = THREE.MathUtils.lerp(legs[1].rotation.x, -1.38 - kick, sk);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -0.1, sk);
        arms[0].rotation.x = THREE.MathUtils.lerp(arms[0].rotation.x, -0.48, sk);
        arms[1].rotation.x = THREE.MathUtils.lerp(arms[1].rotation.x, -0.42, sk);
        arms[0].rotation.z = THREE.MathUtils.lerp(arms[0].rotation.z, -0.18, sk);
        arms[1].rotation.z = THREE.MathUtils.lerp(arms[1].rotation.z, 0.18, sk);
        happy = Math.max(happy, 0.35 * sk);
        // Con la taza: la sostiene adelante con las dos manos cerca y cada tanto toma un sorbito (la cabeza se inclina).
        if (mug) {
          sipT -= dt;
          if (sipT < -1.6) sipT = 4.5 + Math.random() * 3;
          const sip = sipT < 0 ? Math.sin((-sipT / 1.6) * Math.PI) : 0;
          arms[0].rotation.x = THREE.MathUtils.lerp(arms[0].rotation.x, -1.05 - 0.95 * sip, sk);
          arms[0].rotation.z = THREE.MathUtils.lerp(arms[0].rotation.z, 0.32 + 0.12 * sip, sk);
          arms[1].rotation.x = THREE.MathUtils.lerp(arms[1].rotation.x, -0.95 - 0.2 * sip, sk);
          arms[1].rotation.z = THREE.MathUtils.lerp(arms[1].rotation.z, -0.36, sk);
          head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, -0.22 * sip + 0.05, sk);
          // La taza queda derecha aunque el brazo gire; al tomar, se inclina hacia la boca.
          mug.rotation.set(-arms[0].rotation.x - torso.rotation.x - 0.55 * sip, 0, -arms[0].rotation.z);
          happy = Math.max(happy, 0.6 * sk + 0.8 * sip);
        }
      } else {
        hips.position.z = 0;
      }
    },
    dispose() {
      for (const o of own) o.dispose();
      clothes.dispose();
      face.material.dispose();
      inkMat.dispose();
      lb.material.dispose();
      halo.material.dispose();
      shadow.material.dispose();
    },
  };
}
