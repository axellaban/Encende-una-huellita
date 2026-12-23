// El monte bajo: helechos, hojas anchas, crestas de gallo (la flor de terciopelo del Día de Muertos), nochebuenas en Navidad,
// nubes de florcitas, arbustos y piedras con musgo. Crecen donde crecerían de verdad: al pie de los árboles, contra las paredes
// del salón, en la orilla del río y del estanque y a los costados del camino. Es lo que le da capas y profundidad al jardín.
//
// Un dibujo por especie para todo (el jardín y el mundo abierto): `begin()`, `put(x, z, especie, tamaño, giro)` y `end()`.
// `gardenSpots()` reparte las del jardín; `aroundTree()` las de cada árbol del mundo abierto. De lejos se achican hasta irse.
import * as THREE from 'three';
import { DAY_U } from './daylight.js';
import { rand, uTime, WIND_GLSL } from './world.js';
import { uFrost, uFeet, packTexture, crownGeometry, leafMaterial, MOON_DIR } from './flora.js';

// ---------- las hojas (cuatro dibujos en una textura) ----------
// Rojo: luz. Verde: hacia qué costado mira esa mitad. Azul: 1 = pétalo. Abajo izq.: helecho · der.: hoja ancha ·
// arriba izq.: hoja en punta (nochebuena) · der.: nube de florcitas.
let tex = null;
function atlas() {
  if (tex) return tex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = rand(515);
  // Media hoja a cada lado de la nervadura; `b` es el azul.
  const leaf = (x, y, rot, len, wid, l, b = 0, tilt = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    for (const s of [-1, 1]) {
      const n = Math.round(128 + 96 * Math.max(-1, Math.min(1, tilt + s * 0.55)));
      const gr = g.createLinearGradient(0, 0, 0, -len);
      const k = s < 0 ? 1 : 0.86;
      gr.addColorStop(0, `rgb(${l * 0.6 * k},${n},${b})`);
      gr.addColorStop(0.5, `rgb(${l * k},${n},${b})`);
      gr.addColorStop(1, `rgb(${Math.min(255, l * 1.12) * k},${n},${b})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(s * wid * 1.2, -len * 0.2, s * wid * 1.05, -len * 0.66, 0, -len);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = `rgba(${Math.min(255, l * 1.2)},128,${b},0.55)`;
    g.lineWidth = Math.max(1, wid * 0.07);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.94); g.stroke();
    g.restore();
  };
  const cell = (cx, cy, fn) => {
    g.save();
    g.beginPath(); g.rect(cx * S, cy * S, S, S); g.clip();
    g.translate(cx * S, cy * S);
    fn();
    g.restore();
  };
  cell(0, 1, () => {
    // Un fronde: hojitas de a pares que se achican hacia la punta.
    const N = 19;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const y = S - 8 - t * (S - 26);
      const w = Math.sin(Math.min(1, (t + 0.1) * 1.55) * Math.PI * 0.62) * 104 * (1 - t * 0.9) + 8;
      for (const s of [-1, 1]) leaf(S / 2, y, s * (1.32 - t * 0.55), w, 6.6 + w * 0.05, 150 + t * 60 + r() * 34, 0, s * 0.45);
    }
    g.strokeStyle = 'rgb(120,128,0)';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 22); g.stroke();
  });
  cell(1, 1, () => {
    leaf(S / 2, S - 4, 0, S - 14, 92, 176);
    // Nervaduras: canaletas de luz y sombra que salen del medio.
    for (let i = 1; i < 9; i++) {
      const y = S - 6 - (i / 9.4) * (S - 24);
      const w = Math.sin((i / 9.4) * Math.PI * 0.92 + 0.12) * 82;
      for (const s of [-1, 1]) for (const [o, l] of [[0, 'rgba(236,128,0,0.6)'], [4, 'rgba(96,128,0,0.45)']]) {
        g.strokeStyle = l;
        g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(S / 2, y + o); g.quadraticCurveTo(S / 2 + s * w * 0.55, y - 12 + o, S / 2 + s * w, y - 40 + o); g.stroke();
      }
    }
  });
  cell(0, 0, () => {
    leaf(S / 2, S - 4, 0, S - 12, 66, 190, 255);
    for (let i = 1; i < 7; i++) {
      const y = S - 6 - (i / 7.6) * (S - 30);
      const w = Math.sin((i / 7.6) * Math.PI * 0.9 + 0.15) * 56;
      for (const s of [-1, 1]) {
        g.strokeStyle = 'rgba(120,128,255,0.4)';
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(S / 2, y); g.quadraticCurveTo(S / 2 + s * w * 0.6, y - 14, S / 2 + s * w, y - 34); g.stroke();
      }
    }
  });
  cell(1, 0, () => {
    // Tallitos que se abren y, en la punta, estrellitas de cinco pétalos.
    g.lineCap = 'round';
    for (let i = 0; i < 58; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.0;
      const d = 70 + Math.sqrt(r()) * 150;
      const x = S / 2 + Math.cos(a) * d * 0.68;
      const y = S - 6 + Math.sin(a) * d;
      if (y < 12 || x < 12 || x > S - 12) continue;
      g.strokeStyle = `rgb(${110 + r() * 50},128,0)`;
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(S / 2, S); g.quadraticCurveTo(S / 2 + (x - S / 2) * 0.35, (S + y) / 2, x, y); g.stroke();
      for (let j = 0; j < 5; j++) {
        const b = (j / 5) * Math.PI * 2 + i;
        g.fillStyle = `rgb(${205 + r() * 50},${128 + Math.cos(b) * 70},255)`;
        g.beginPath(); g.ellipse(x + Math.cos(b) * 4.4, y + Math.sin(b) * 4.4, 4.6, 3.2, b, 0, 7); g.fill();
      }
    }
  });
  tex = packTexture(c, [140, 128, 0]);
  return tex;
}

// ---------- las formas ----------
const HOJA = { helecho: [0, 0], ancha: [0.5, 0], punta: [0, 0.5], nube: [0.5, 0.5] };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Una hoja de verdad: una tira que sale del pie, sube, se arquea y cae. `fold`: cuánto se dobla en la nervadura.
function blade(out, { yaw, len, wid, rise, droop, base = 0, y0 = 0, seg = 5, fold = 0.25, cell, col, tip = col, twist = 0 }) {
  const { pos, nor, uv, color, sway, idx } = out;
  const [u0, v0] = HOJA[cell];
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const b = pos.length / 3;
  const cA = new THREE.Color(col);
  const cB = new THREE.Color(tip);
  const cc = new THREE.Color();
  const at = (t) => V(dx * (base + len * t * (1 - 0.12 * t)), y0 + rise * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.55) - droop * t * t * t, dz * (base + len * t * (1 - 0.12 * t)));
  for (let j = 0; j <= seg; j++) {
    const t = j / seg;
    const p = at(t);
    const d = at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.02))).normalize();
    const side = V(dz, 0, -dx).applyAxisAngle(d, twist * t);
    const up = V().crossVectors(d, side).negate();
    if (up.y < 0) up.negate();
    const lift = fold * wid;
    for (const s of [-1, 0, 1]) {
      const q = p.clone().addScaledVector(side, s * wid * 0.5).addScaledVector(up, Math.abs(s) * lift);
      pos.push(q.x, Math.max(q.y, 0.005), q.z);
      const n = up.clone().addScaledVector(side, -s * fold * 1.4).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u0 + (0.5 + s * 0.485) * 0.5, v0 + (0.01 + t * 0.98) * 0.5);
      cc.copy(cA).lerp(cB, t).multiplyScalar(0.42 + 0.58 * Math.min(1, (p.y + 0.02) / 0.22 + t * 0.35));
      color.push(cc.r, cc.g, cc.b);
      sway.push(t * t * len);
    }
    if (j < seg) {
      const k = b + j * 3;
      idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
    }
  }
}
const blank = () => ({ pos: [], nor: [], uv: [], color: [], sway: [], idx: [] });
function bake(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.color, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(o.sway, 1));
  g.setIndex(o.idx);
  return g;
}
function fern(r) {
  const o = blank();
  for (let i = 0; i < 11; i++) {
    const in_ = i >= 7;
    blade(o, {
      yaw: i * 2.399 + (r() - 0.5) * 0.4, len: (in_ ? 0.42 : 0.66) + r() * 0.14, wid: in_ ? 0.24 : 0.3, rise: (in_ ? 0.6 : 0.42) + r() * 0.1, droop: in_ ? 0.12 : 0.34,
      seg: 5, fold: 0.1, cell: 'helecho', col: '#2f6a3a', tip: in_ ? '#8fc05c' : '#5f9c48', twist: (r() - 0.5) * 0.5,
    });
  }
  return bake(o);
}
function broad(r) {
  const o = blank();
  for (let i = 0; i < 10; i++) {
    const in_ = i >= 6;
    blade(o, {
      yaw: i * 2.399 + (r() - 0.5) * 0.4, len: (in_ ? 0.3 : 0.46) + r() * 0.1, wid: (in_ ? 0.2 : 0.28) + r() * 0.05, rise: (in_ ? 0.46 : 0.3) + r() * 0.08, droop: in_ ? 0.08 : 0.2,
      base: 0.03, seg: 4, fold: 0.2, cell: 'ancha', col: '#1f5c46', tip: in_ ? '#7fb86a' : '#3f8a5c', twist: (r() - 0.5) * 0.7,
    });
  }
  return bake(o);
}
// La nochebuena (cuetlaxóchitl): hojas verdes abajo y, arriba, estrellas de brácteas rojas con botoncitos dorados.
function poinsettia(r) {
  const o = blank();
  for (let i = 0; i < 9; i++) blade(o, { yaw: i * 2.399, len: 0.26 + r() * 0.07, wid: 0.15, rise: 0.17 + r() * 0.08, droop: 0.08, seg: 3, fold: 0.16, cell: 'ancha', col: '#174a35', tip: '#2f7a4a' });
  for (const [x, y, z, k] of [[0, 0.36, 0, 1], [0.16, 0.29, 0.06, 0.8], [-0.13, 0.31, 0.1, 0.82], [-0.02, 0.28, -0.16, 0.78]]) {
    const s = blank();
    for (const [n, len, rise, col] of [[7, 0.17, 0.035, '#b3101f'], [6, 0.115, 0.06, '#de2230']]) {
      for (let i = 0; i < n; i++) blade(s, { yaw: ((i + (n === 6 ? 0.5 : 0)) / n) * Math.PI * 2 + r() * 0.2, len: len * k, wid: 0.082 * k, rise: rise * k, droop: 0.03 * k, base: 0.012, seg: 2, fold: 0.18, cell: 'punta', col, tip: n === 6 ? '#f2404a' : '#cf1a2a' });
    }
    // Los botoncitos dorados del centro (dos cuadraditos cruzados con el centro del pétalo).
    for (let i = 0; i < 5; i++) blade(s, { yaw: i * 1.257, len: 0.022 * k, wid: 0.018 * k, rise: 0.05 * k, droop: 0, seg: 1, fold: 0, cell: 'punta', col: '#ffd45e', tip: '#ffe9a0' });
    const b = o.pos.length / 3;
    for (let i = 0; i < s.pos.length; i += 3) { o.pos.push(s.pos[i] + x, s.pos[i + 1] + y, s.pos[i + 2] + z); }
    for (let i = 0; i < s.color.length; i++) o.color.push(s.color[i] * 1.6);
    for (let i = 0; i < s.sway.length; i++) o.sway.push(s.sway[i] + y * 0.35);
    o.nor.push(...s.nor);
    o.uv.push(...s.uv);
    for (const i of s.idx) o.idx.push(b + i);
  }
  return bake(o);
}
// La cresta de gallo (terciopelo, «mano de león»): un abanico plegado, aterciopelado, sobre un tallo con hojas.
function comb(r) {
  const o = blank();
  for (let i = 0; i < 8; i++) blade(o, { yaw: i * 2.399, len: 0.24 + r() * 0.08, wid: 0.09, rise: 0.2 + r() * 0.12, droop: 0.1, seg: 3, fold: 0.18, cell: 'punta', col: '#2f6238', tip: '#6f9c4c' });
  const [u, v] = HOJA.punta;
  const heads = [[0, 0.3, 0, 1, 0.3], [0.13, 0.22, 0.07, 0.72, 1.5], [-0.12, 0.24, -0.05, 0.78, 2.4]];
  for (const [x, y, z, k, yaw] of heads) {
    const N = 30;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const b = o.pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = (t - 0.5) * 2.5; // el abanico
      const fold = Math.sin(t * Math.PI * 11) * 0.034 * k; // los pliegues
      const curl = Math.sin(t * Math.PI * 4 + yaw) * 0.022 * k;
      for (let j = 0; j < 4; j++) {
        const h = [0.02, 0.085, 0.135, 0.15][j] * k * (1 + 0.09 * Math.sin(t * Math.PI * 11 + 1.2));
        const px = Math.sin(a) * h;
        const py = Math.cos(a) * h * 1.05 + 0.02;
        const pz = (fold * [0.1, 0.7, 1.05, 0.4][j]) + curl * j * 0.4;
        o.pos.push(x + px * cs + pz * sn, y + py, z - px * sn + pz * cs);
        const nz = Math.cos(t * Math.PI * 11) * 0.7;
        const n = V(Math.sin(a) * 0.5 + nz * 0.4, j === 3 ? 1 : 0.45, Math.cos(t * Math.PI * 11) > 0 ? 0.7 : -0.7).normalize();
        o.nor.push(n.x * cs + n.z * sn, n.y, -n.x * sn + n.z * cs);
        o.uv.push(u + 0.25 + 0.02 * (i % 2), v + 0.25 + j * 0.01);
        const c = new THREE.Color(['#6a0d3a', '#a3125a', '#d01f72', '#f0579a'][j]).multiplyScalar(1.15 + 0.35 * Math.sin(t * Math.PI * 11 + 1.2));
        o.color.push(c.r, c.g, c.b);
        o.sway.push(y * 0.5 + 0.04);
      }
      if (i < N) for (let j = 0; j < 3; j++) { const q = b + i * 4 + j; o.idx.push(q, q + 1, q + 4, q + 4, q + 1, q + 5); }
    }
  }
  return bake(o);
}
// Nube (paniculata): florcitas blancas que flotan; tres láminas que se cruzan y se abren.
function mist(r) {
  const o = blank();
  for (let i = 0; i < 6; i++) blade(o, { yaw: i * 1.047 + r() * 0.3, len: 0.26, wid: 0.46, rise: 0.4 + (i % 2) * 0.06, droop: 0.05, seg: 3, fold: 0.06, cell: 'nube', col: '#ffffff', tip: '#ffffff' });
  for (let i = 0; i < 5; i++) blade(o, { yaw: i * 2.399, len: 0.2, wid: 0.05, rise: 0.12, droop: 0.06, seg: 2, fold: 0.1, cell: 'punta', col: '#3c6a48', tip: '#7ba46a' });
  return bake(o);
}
// `v`: cuántas vueltas de detalle (3 para verla de cerca).
export function rockGeometry(r, squash, v3 = 3) {
  const g = new THREE.IcosahedronGeometry(0.5, v3);
  const p = g.attributes.position;
  const v = V();
  const s = r() * 50;
  const cuts = Array.from({ length: 9 }, () => ({ n: V(r() - 0.5, (r() - 0.35) * 0.9, r() - 0.5).normalize(), d: 0.3 + r() * 0.13 }));
  const nn = (x, y, z) => Math.sin(x * 5.1 + s) * Math.sin(y * 4.3 + s * 1.7) * Math.sin(z * 4.7 + s * 0.6);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Caras cortadas (planos) y un poco de bulto: piedra, no pelota.
    for (const c of cuts) { const k = v.dot(c.n); if (k > c.d) v.addScaledVector(c.n, (c.d - k) * 0.86); }
    v.multiplyScalar(1 + 0.1 * nn(v.x, v.y, v.z) + 0.03 * nn(v.x * 3, v.y * 3, v.z * 3));
    v.y *= squash;
    p.setXYZ(i, v.x, v.y + 0.16 * squash, v.z);
  }
  // Normales a medio camino entre la cara y lo liso: aristas gastadas.
  g.computeVertexNormals();
  const flat = g.attributes.normal.array.slice();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), (p.getY(i) - 0.16 * squash) / squash, p.getZ(i)).normalize().multiplyScalar(0.7);
    v.x += flat[i * 3]; v.y += flat[i * 3 + 1]; v.z += flat[i * 3 + 2];
    v.normalize();
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  return g;
}

// ---------- los materiales ----------
let plantMat = null;
function plantMaterial() {
  if (plantMat) return plantMat;
  const m = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
  m.userData.snowCover = 0.7;
  m.userData.snowAmt = 0.4;
  m.userData.snowLift = '+ (ugL - 0.6) * 0.5 - ugT * 0.95'; // los pétalos se sacuden la nieve
  m.userData.snowTint = '* (0.55 + 0.5 * ugL)';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime, uFeet, uFrost, uDay: DAY_U.uDay, uMoonDir: { value: MOON_DIR } });
    sh.vertexShader = `uniform float uTime; uniform vec3 uFeet[4]; attribute float aSway; varying float vUgB; varying vec3 vUgS;\n${WIND_GLSL}${sh.vertexShader}`
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        // El costado de la hoja: cada mitad de cada hojita mira para su lado.
        vUgS = normalize(normalMatrix * mat3(instanceMatrix) * cross(objectNormal, vec3(0.0, 1.0, 0.0) + 0.3 * objectNormal.zxy));`)
      .replace('#include <project_vertex>', `
        vec4 ugW = instanceMatrix * vec4(transformed, 1.0);
        vec2 ugR = instanceMatrix[3].xz;
        float ugK = length(instanceMatrix[1].xyz);
        float ugD = distance(ugR, cameraPosition.xz);
        // Lejos se achican hasta irse, y pegadas a la cámara también (que una hoja no tape la pantalla).
        ugW.xyz = mix(instanceMatrix[3].xyz, ugW.xyz, (1.0 - smoothstep(44.0, 60.0, ugD)) * smoothstep(0.7, 1.9, ugD));
        float ugG = windGust(ugR, uTime);
        float ugP = fract(ugR.x * 1.37 + ugR.y * 0.71) * 6.28;
        float ugA = aSway * ugK;
        ugW.xz += vec2(0.82, 0.57) * (ugG * 0.34 + sin(uTime * 2.1 + ugP + aSway * 5.0) * (0.05 + 0.1 * ugG)) * ugA;
        ugW.y -= ugG * ugA * 0.12 + sin(uTime * 3.3 + ugP * 2.0 + ugW.x * 3.0) * 0.03 * ugA * (0.4 + ugG);
        for (int i = 0; i < 4; i++) {
          vec2 aw = ugW.xz - uFeet[i].xy;
          float fd = length(aw);
          float ps = uFeet[i].z * (1.0 - smoothstep(0.1, 0.95, fd)) * min(1.0, ugA * 3.0 + 0.15);
          ugW.xz += aw / max(fd, 0.05) * ps * 0.32;
          ugW.y -= ps * ugW.y * 0.4;
        }
        vUgB = ugG * aSway;
        vec4 mvPosition = modelViewMatrix * ugW;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = `#define SUN_TAPS 1\nuniform float uDay; uniform float uFrost; uniform vec3 uMoonDir; varying float vUgB; varying vec3 vUgS; float ugL; float ugT; vec4 ugM;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `ugM = texture2D(map, vMapUv);
        vec2 ugd = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 512.0;
        ugM.a *= 1.0 + max(0.0, log2(max(ugd.x, ugd.y))) * 0.35;
        diffuseColor.a *= ugM.a;
        ugL = ugM.r;
        ugT = ugM.b;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(0.35, 1.45, ugL * ugL) * mix(vec3(0.86, 0.96, 1.1), vec3(1.1, 1.05, 0.86), ugL);
        diffuseColor.rgb *= 1.0 + vUgB * 0.5;
        // En invierno las hojas quedan más oscuras y azuladas (las flores, no).
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.8, 0.86), uFrost * (1.0 - ugT));`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(normal + vUgS * (ugM.g * 2.0 - 1.0) * 0.7);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // A contraluz las hojas se encienden: la luz las atraviesa.
          vec3 Vu = normalize(vViewPosition);
          vec3 Lu = normalize((viewMatrix * vec4(uMoonDir, 0.0)).xyz);
          float th = clamp(dot(-Vu, Lu) * 0.55 + 0.45, 0.0, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb * (0.08 + th * th * mix(0.2, 0.55, uDay)) * (0.4 + 0.6 * ugL) * (1.0 - 0.5 * uFrost * (1.0 - ugT));
        }`);
  };
  m.customProgramCacheKey = () => 'monte-1';
  return (plantMat = m);
}

let rockMat = null;
// Piedra con vetas, líquenes y musgo en lo que mira para arriba (y del lado de la sombra). Lo usan otras piedras del jardín.
export function mossRock() {
  if (rockMat) return rockMat;
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.userData.snowCover = 0.8;
  Object.assign(m.userData, { snowLast: true, snowAfter: 'rkH *= 1.0 - snowK * 0.9;' }); // la nieve tapa el grano
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFrost = uFrost;
    sh.vertexShader = `varying vec3 vRkP; varying vec3 vRkN; varying vec3 vRkR;\n${sh.vertexShader}`
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 rk = vec4(transformed, 1.0);
          vec3 rn = objectNormal;
          vRkR = vec3(0.0);
          #ifdef USE_INSTANCING
            rk = instanceMatrix * rk;
            rn = mat3(instanceMatrix) * rn;
            vRkR = instanceMatrix[3].xyz;
          #endif
          vRkP = (modelMatrix * rk).xyz;
          vRkN = normalize(mat3(modelMatrix) * rn);
        }`);
    sh.fragmentShader = `uniform float uFrost; varying vec3 vRkP; varying vec3 vRkN; varying vec3 vRkR; float rkH;
      float rkh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float rkn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(rkh(i), rkh(i + vec3(1,0,0)), f.x), mix(rkh(i + vec3(0,1,0)), rkh(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(rkh(i + vec3(0,0,1)), rkh(i + vec3(1,0,1)), f.x), mix(rkh(i + vec3(0,1,1)), rkh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 q = vRkP + vRkR.zxy * 0.37;
          float big = rkn(q * 3.1);
          float mid = rkn(q * 9.0 + 4.0);
          float fine = rkn(q * 34.0);
          vec3 st = mix(vec3(0.115, 0.115, 0.135), vec3(0.3, 0.285, 0.275), big * 0.6 + mid * 0.4);
          st *= 0.72 + 0.5 * fine;
          st = mix(st, vec3(0.34, 0.36, 0.27), smoothstep(0.66, 0.74, mid) * smoothstep(0.35, 0.6, fine) * 0.6); // líquenes
          float moss = smoothstep(0.38, 0.62, vRkN.y * 0.72 + (big - 0.5) * 0.95 + (mid - 0.5) * 0.5 + 0.06);
          moss *= 1.0 - uFrost * 0.75;
          vec3 mc = mix(vec3(0.045, 0.1, 0.028), vec3(0.2, 0.31, 0.07), fine * 0.75 + mid * 0.35 - 0.05);
          st = mix(st, mc, moss);
          st *= 0.55 + 0.45 * smoothstep(-0.02, 0.2, vRkP.y);
          rkH = mid * 0.55 + fine * mix(0.3, 0.75, moss);
          diffuseColor.rgb *= st;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(vRkP), dy = dFdy(vRkP);
          vec3 nw = normalize(vRkN);
          vec3 r1 = cross(dy, nw), r2 = cross(nw, dx);
          float dt = dot(dx, r1);
          vec3 gr = sign(dt) * (dFdx(rkH) * r1 + dFdy(rkH) * r2);
          normal = normalize(normal - (viewMatrix * vec4(gr, 0.0)).xyz * 0.045 / max(abs(dt), 1e-5) * (1.0 - smoothstep(9.0, 22.0, length(vViewPosition))));
        }`);
  };
  m.customProgramCacheKey = () => 'piedra-musgo-2';
  return (rockMat = m);
}

// ---------- los grupos ----------
export function createUndergrowth(parent, { tier, allow }) {
  const r = rand(8123);
  const rich = tier.ultra ? 1.35 : tier.grass >= 18000 ? 1 : tier.bloom ? 0.7 : 0.4;
  const frost = uFrost.value > 0.5;
  const cap = Math.round(520 * rich);
  const leaf = plantMaterial();
  const bushMat = leafMaterial();
  const lobes = [[0, 0.42, 0, 0.62, 0.46, 0.6], [0.42, 0.3, 0.16, 0.42, 0.34, 0.42], [-0.36, 0.32, 0.22, 0.44, 0.36, 0.42], [0.06, 0.28, -0.42, 0.46, 0.32, 0.4]];
  const KINDS = {
    helecho: [fern(r), leaf, cap],
    ancha: [broad(r), leaf, cap],
    flor: [frost ? poinsettia(r) : comb(r), leaf, cap],
    nube: [mist(r), leaf, Math.round(cap * 0.6)],
    piedra: [rockGeometry(r, 0.72), mossRock(), Math.round(cap * 0.7)],
    laja: [rockGeometry(r, 0.46), mossRock(), Math.round(cap * 0.5)],
    arbusto: [crownGeometry({ lobes, cards: tier.ultra ? 130 : tier.bloom ? 84 : 44, size: tier.bloom ? 0.52 : 0.72, seed: 31, puffs: tier.bloom ? 2 : 0 }), bushMat, Math.round(cap * 0.5)],
  };
  const pools = {};
  for (const [k, [geo, mat, n]] of Object.entries(KINDS)) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = `monte-${k}`;
    m.frustumCulled = false;
    m.userData.seen = { tiny: 0.004 };
    m.count = 0;
    m.setColorAt(0, new THREE.Color('#fff'));
    parent.add(m);
    pools[k] = { mesh: m, n: 0, max: n };
  }
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const BUSH = ['#5f8a38', '#6e963e', '#517c36', '#7d9e46', '#4c783a'];
  const put = (x, z, kind, s, yaw, tint = 0.5) => {
    const p = pools[kind];
    if (p.n >= p.max) return;
    const rock = kind === 'piedra' || kind === 'laja';
    o.position.set(x, rock ? -0.03 * s : -0.02, z);
    o.rotation.set(rock ? (tint - 0.5) * 0.4 : 0, yaw, rock ? (tint - 0.5) * 0.3 : 0);
    o.scale.set(s * (rock ? 0.9 + tint * 0.5 : 1), s, s);
    o.updateMatrix();
    p.mesh.setMatrixAt(p.n, o.matrix);
    if (kind === 'arbusto') c.set(BUSH[Math.floor(tint * 4.99)]);
    else if (rock) c.setScalar(0.85 + tint * 0.4);
    else if (kind === 'flor' && !frost) c.setHSL(0.98 + tint * 0.12, 0.35, 0.82); // del magenta al coral
    else c.setHSL(0.18 + tint * 0.16, 0.3, 0.72 + tint * 0.16);
    p.mesh.setColorAt(p.n++, c);
  };

  // Al pie de un árbol: dos o tres cosas, cada una con lo que le gusta a la sombra. `q` es un azar propio de ese árbol.
  const PICK = ['helecho', 'helecho', 'ancha', 'arbusto', 'piedra', 'ancha', 'helecho', 'laja'];
  const aroundTree = (x, z, s, q, sink = put) => {
    const n = Math.round((2 + q() * 3) * Math.min(1, rich + 0.15));
    let a = q() * 6.28;
    for (let i = 0; i < n; i++) {
      a += 1.1 + q() * 1.5;
      const d = (0.62 + q() * 1.1) * s;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const kind = PICK[Math.floor(q() * PICK.length)];
      const size = kind === 'arbusto' ? 0.6 + q() * 0.4 : kind === 'piedra' || kind === 'laja' ? 0.4 + q() * 0.55 : 0.75 + q() * 0.55;
      const yaw = q() * 6.28;
      const tint = q();
      if (allow(px, pz)) sink(px, pz, kind, size, yaw, tint);
    }
  };

  const garden = [];
  return {
    pools,
    aroundTree,
    // El jardín es fijo: se reparte una vez. `spots` = [x, z, especie, tamaño] ya elegidos por world.js.
    plant(x, z, kind, s, q) { if (allow(x, z)) garden.push([x, z, kind, s, q() * 6.28, q()]); },
    plantTree(x, z, s, q) { aroundTree(x, z, s, q, (...a) => garden.push(a)); },
    begin(px, pz) {
      for (const p of Object.values(pools)) p.n = 0;
      if (Math.hypot(px, pz) < 150) for (const g of garden) put(...g);
    },
    put,
    end() {
      for (const p of Object.values(pools)) {
        p.mesh.count = p.n;
        p.mesh.instanceMatrix.needsUpdate = true;
        p.mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

// La enredadera que cae por las paredes de afuera del salón: racimos de hojas (las mismas de los árboles) y campanillas.
export function createIvy(parent, { tier, walls, seed = 90 }) {
  const r = rand(seed);
  const lobes = [];
  for (const { x0, z0, x1, z1, nx, nz, h } of walls) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (let d = 0.2; d < len; d += 0.62) {
      const t = d / len;
      // Por tramos cae mucho y por tramos casi nada: no es un zócalo parejo.
      const thick = 0.5 + 0.5 * Math.sin((x0 + (x1 - x0) * t) * 0.9 + (z0 + (z1 - z0) * t) * 0.7 + seed);
      const drop = 0.35 + thick * thick * (h * 0.62) * (0.6 + r() * 0.5);
      for (let y = h + 0.02; y > h - drop; y -= 0.52) {
        const k = 1 - (h - y) / (drop + 0.4);
        const s = (0.26 + r() * 0.14) * (0.55 + 0.6 * k);
        const px = x0 + (x1 - x0) * t + (r() - 0.5) * 0.35;
        const pz = z0 + (z1 - z0) * t + (r() - 0.5) * 0.35;
        lobes.push([px + nx * (0.06 + s * 0.35), y + (r() - 0.5) * 0.2, pz + nz * (0.06 + s * 0.35), s * (1 - Math.abs(nx) * 0.45), s * 1.05, s * (1 - Math.abs(nz) * 0.45)]);
      }
    }
  }
  if (!lobes.length) return null;
  const base = leafMaterial();
  const mat = base.clone();
  mat.onBeforeCompile = base.onBeforeCompile;
  mat.customProgramCacheKey = base.customProgramCacheKey;
  mat.color.set('#4b7a44');
  const g = crownGeometry({ lobes, cards: lobes.length * (tier.ultra ? 11 : tier.bloom ? 7 : 4), size: tier.bloom ? 0.42 : 0.56, seed, core: 0 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'enredadera';
  parent.add(mesh);
  return mesh;
}
