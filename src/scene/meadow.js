// La pradera: un solo dibujo de pasto tupido que te acompaña a todos lados. Las matas están fijas en el mundo, pero sólo
// existen alrededor de lo que mira la cámara: al avanzar, las que quedan atrás reaparecen adelante (todo en el shader, con
// `round`). Así, con la misma cantidad de matas que antes repartidas por todo el jardín, acá hay cinco veces más densidad, y
// en el mundo infinito es igual. Dónde crece lo dice una mascarita de 96 × 96 m (alto y verdor) que se va completando de a
// poco alrededor tuyo: nada en el camino, el salón, el agua, el hielo o las casas; más bajito en los bordes.
import * as THREE from 'three';
import { DAY_U } from './daylight.js';
import { rand, uTime, WIND_GLSL } from './world.js';
import { uFrost, uFeet, packTexture, MOON_DIR } from './flora.js';
import { GUARD } from './guardianplan.js';

const M = 128; // celdas de la mascarita por lado
const CELL = 0.75;
const SPAN = M * CELL;

// Cuatro dibujos de mata en una textura: pasto tupido, alto con espigas, hoja ancha y con florcitas.
// Rojo: luz de la hoja. Verde: hacia dónde mira (para que cada hoja agarre luz). Azul: 0 hoja, 1 flor o espiga.
let tex = null;
function bladesTexture() {
  if (tex) return tex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S * 4;
  c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = rand(909);
  const blade = (x, h, lean, w, l, ox) => {
    const tipX = Math.max(ox + 6, Math.min(ox + S - 6, x + lean));
    for (const s of [-1, 1]) {
      // Dos mitades con la nervadura en el medio: una agarra luz y la otra queda en sombra.
      const gr = g.createLinearGradient(0, S, 0, S - h);
      const nx = 128 + s * 74 + (lean / 60) * 40;
      const k = s < 0 ? 0.86 : 1;
      gr.addColorStop(0, `rgb(${l * 0.42 * k},${nx},0)`);
      gr.addColorStop(0.55, `rgb(${l * 0.82 * k},${nx},0)`);
      gr.addColorStop(1, `rgb(${Math.min(255, l * 1.12) * k},${nx},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x, S);
      g.quadraticCurveTo(x + lean * 0.15, S - h * 0.62, tipX, S - h);
      g.quadraticCurveTo(x + lean * 0.22 + s * w * 1.25, S - h * 0.52, x + s * w * 0.75, S);
      g.closePath();
      g.fill();
    }
  };
  for (let q = 0; q < 4; q++) {
    const ox = q * S;
    g.save();
    g.beginPath();
    g.rect(ox, 0, S, S);
    g.clip();
    const N = [20, 15, 13, 17][q];
    for (let i = 0; i < N; i++) {
      const k = i / N;
      const u = (i * 0.618 + r() * 0.12) % 1;
      const x = ox + 40 + u * (S - 80);
      const mid = 1 - Math.abs(u - 0.5) * 0.9;
      const h = S * [0.86, 0.8, 0.66, 0.74][q] * (0.55 + r() * 0.45) * mid * (1.12 - k * 0.42) + 14;
      blade(x, h, (u - 0.5) * 92 + (r() - 0.5) * 46, [8.5, 6.5, 14, 8][q] * (0.8 + r() * 0.45), 132 + k * 88 + r() * 34, ox);
    }
    if (q === 1 || q === 3) {
      for (let i = 0; i < (q === 1 ? 4 : 3); i++) {
        const u = 0.18 + (i / (q === 1 ? 3.4 : 2.4)) * 0.66 + (r() - 0.5) * 0.06;
        const x0 = ox + S * (0.5 + (u - 0.5) * 0.45);
        const x1 = ox + S * u;
        const y1 = S * (q === 1 ? 0.12 + r() * 0.2 : 0.14 + ((i * 0.618) % 1) * 0.46);
        g.strokeStyle = 'rgb(150,128,0)';
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(x0, S);
        g.quadraticCurveTo(x0, (S + y1) / 2, x1, y1);
        g.stroke();
        if (q === 1) {
          // Espiga: granitos encimados que se afinan hacia la punta, con sus barbas.
          for (let j = 0; j < 11; j++) for (const s of [-1, 1]) {
            const w = Math.sin(((j + 0.6) / 11.6) * Math.PI) * 0.8 + 0.25;
            g.fillStyle = `rgb(${110 + j * 7 + r() * 70},${128 + s * 70},255)`;
            g.beginPath();
            g.ellipse(x1 + s * 2.6 * w + (j - 5) * (x1 - x0) * 0.02, y1 - 6 + j * 4.6, 1.9 * w, 4.2, s * -0.55, 0, 7);
            g.fill();
            if (j < 7) { g.strokeStyle = 'rgba(190,128,255,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1 + s * 3 * w, y1 - 6 + j * 4.6); g.lineTo(x1 + s * 8 * w, y1 - 22 + j * 4.2); g.stroke(); }
          }
        } else {
          // Florcita de seis pétalos con el centro claro.
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * Math.PI * 2 + r() * 0.3;
            g.fillStyle = `rgb(${196 + r() * 40},${128 + Math.cos(a) * 80},255)`;
            g.beginPath();
            g.ellipse(x1 + Math.cos(a) * 8.6, y1 + Math.sin(a) * 7.6, 7.4, 5, a, 0, 7);
            g.fill();
          }
          g.fillStyle = 'rgb(255,128,128)';
          g.beginPath();
          g.arc(x1, y1, 5.4, 0, 7);
          g.fill();
        }
      }
    }
    g.restore();
  }
  tex = packTexture(c, [150, 128, 0]);
  return tex;
}

// Tres láminas que se abren como un cuenco: de frente se ve la mata y desde arriba también (no quedan de canto).
function clumpGeometry(rows) {
  const pos = [];
  const uv = [];
  const pl = [];
  const idx = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    const b = pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const y = j / rows;
      const out = 0.02 + 0.3 * y ** 1.35;
      for (const s of [-0.5, 0.5]) {
        pos.push(ux * out + uz * s, y * (1 - 0.1 * y), uz * out - ux * s);
        uv.push(s + 0.5, y);
        pl.push(uz, -ux, i);
      }
      if (j < rows) { const k = b + j * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPl', new THREE.Float32BufferAttribute(pl, 3)); // hacia dónde corre la lámina, y cuál es
  g.setIndex(idx);
  return g;
}

// `allow(x, z)`: cuánto crece ahí (0 a 1) · `lush(x, z)`: 1 jardín verde, 0 pasto seco de las afueras.
export function createMeadow(parent, { tier, ground, allow, lush }) {
  const nNear = tier.ultra ? 15000 : tier.grass >= 18000 ? 10500 : tier.bloom ? 7000 : 3600;
  const nFar = Math.round(nNear * 0.62);
  const T0 = tier.ultra ? 36 : tier.grass >= 18000 ? 33 : tier.bloom ? 30 : 26;
  const T1 = 92;
  const N = nNear + nFar;
  const r = rand(4711);
  const geo = clumpGeometry(tier.ultra ? 3 : 2);
  const aO = new Float32Array(N * 4);
  const aK = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    // Mezcladas en orden: si la calidad baja y se dibujan menos, ralean parejo.
    const far = (i * nFar) % N < nFar;
    aO.set([r(), r(), r() * Math.PI * 2, r()], i * 4);
    const s = far ? 1.75 : 1;
    aK.set([(0.3 + r() * 0.26) * (far ? 1.2 : 1), (0.62 + r() * 0.36) * s, far ? T1 : T0, r()], i * 4);
  }
  // Ordenadas por parcela de su baldosa: así se manda a dibujar sólo el pasto que entra en la pantalla (`crop`).
  const plots = [];
  {
    const by = new Map();
    for (let i = 0; i < N; i++) {
      const T = aK[i * 4 + 2];
      const G = T === T1 ? 14 : 8;
      const key = (T === T1 ? 1000 : 0) + Math.floor(aO[i * 4] * G) * G + Math.floor(aO[i * 4 + 1] * G);
      if (!by.has(key)) by.set(key, { T, half: T / G / 2, x: (Math.floor(aO[i * 4] * G) + 0.5) / G * T, z: (Math.floor(aO[i * 4 + 1] * G) + 0.5) / G * T, own: [] });
      by.get(key).own.push(i);
    }
    const o2 = aO.slice();
    const k2 = aK.slice();
    let at = 0;
    for (const p of by.values()) {
      p.from = at;
      p.n = p.own.length;
      p.on = false;
      for (const i of p.own) { aO.set(o2.subarray(i * 4, i * 4 + 4), at * 4); aK.set(k2.subarray(i * 4, i * 4 + 4), at * 4); at++; }
      p.own = null;
      plots.push(p);
    }
  }
  const attO = new THREE.InstancedBufferAttribute(aO.slice(), 4).setUsage(THREE.DynamicDrawUsage);
  const attK = new THREE.InstancedBufferAttribute(aK.slice(), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aO', attO);
  geo.setAttribute('aK', attK);
  geo.instanceCount = N;

  const data = new Uint8Array(M * M * 2);
  const mask = new THREE.DataTexture(data, M, M, THREE.RGFormat);
  mask.wrapS = mask.wrapT = THREE.RepeatWrapping;
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;

  const U = { uMask: { value: mask }, uC: { value: new THREE.Vector2() }, uBase: { value: new THREE.Color(ground) } };
  const mat = new THREE.MeshLambertMaterial({ map: bladesTexture(), alphaTest: 0.42, side: THREE.DoubleSide });
  mat.userData.noSnow = true; // el invierno lo resuelve su propio color (nace de la nieve)
  const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uTime, uFrost, uFeet, uDay: DAY_U.uDay, uMoonDir: { value: MOON_DIR } });
    sh.vertexShader = `uniform float uTime; uniform float uFrost; uniform vec3 uFeet[4]; uniform sampler2D uMask; uniform vec2 uC;
      attribute vec4 aO; attribute vec4 aK; attribute vec3 aPl;
      varying vec4 vG; varying vec3 vTan; varying vec3 vMV; varying float vCell; varying vec2 vMW; varying float vFr;
      float mdH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float mdN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mdH(i), mdH(i + vec2(1.0, 0.0)), f.x), mix(mdH(i + vec2(0.0, 1.0)), mdH(i + vec2(1.0, 1.0)), f.x), f.y); }
      ${WIND_GLSL}${sh.vertexShader}`
      .replace('#include <begin_vertex>', `
        float T = aK.z;
        vec2 gw = aO.xy * T + T * floor((uC - aO.xy * T) / T + 0.5);
        float gd = distance(gw, uC);
        // En el claro de Fausto el pasto está verde aunque alrededor haya nieve.
        float mFr = uFrost * smoothstep(${(GUARD.r - 14).toFixed(1)}, ${(GUARD.r - 4).toFixed(1)}, distance(gw, vec2(${GUARD.x.toFixed(1)}, ${GUARD.z.toFixed(1)})));
        vFr = mFr;
        vec2 gm = texture2D(uMask, gw / ${SPAN.toFixed(1)}).rg;
        // Al borde se van achicando (y las de lejos dejan lugar a las tupidas de cerca).
        float patchy = mdN(gw * 0.075) * 0.68 + mdN(gw * 0.31 + 7.0) * 0.32;
        float gk = smoothstep(0.16, 0.42, gm.r) * (1.0 - smoothstep(T * 0.36, T * 0.485, gd)) * (1.0 - smoothstep(24.0, 41.0, cameraPosition.y));
        // En invierno la nieve tapa casi todo: quedan penachos altos de pasto seco, enteros y en grupos (no puntas sueltas).
        gk *= mix(1.0, step(aK.w, 0.46) * smoothstep(0.47, 0.6, patchy), mFr);
        float gh = aK.x * mix(mix(0.42, 1.6, patchy), 0.95 + aO.w * 0.7, mFr) * mix(0.55, 1.0, gm.r) * gk;
        float cs = cos(aO.z), sn = sin(aO.z);
        mat2 rot = mat2(cs, -sn, sn, cs);
        vec3 transformed = vec3(rot * position.xz * aK.y * mix(0.4, 1.0, gk), position.y * gh);
        transformed = transformed.xzy;
        float y2 = position.y * position.y;
        float gust = windGust(gw, uTime);
        float bend = (0.1 + gust * 1.0 + sin(uTime * 2.7 + gw.x * 1.1 - gw.y * 0.85) * 0.09 * (0.3 + gust)) * y2 * (1.0 - mFr * 0.55);
        transformed.x += bend * 0.2;
        transformed.z += bend * 0.14;
        transformed.y -= bend * 0.05;
        transformed.y -= 0.06 * mFr * gk; // el pie, metido en la nieve
        for (int i = 0; i < 4; i++) {
          vec2 away = gw - uFeet[i].xy;
          float fd = length(away);
          float press = uFeet[i].z * (1.0 - smoothstep(0.12, 0.85, fd));
          transformed.xz += away / max(fd, 0.05) * press * position.y * 0.3;
          transformed.y -= press * position.y * gh * 0.62;
        }
        float camD = distance(gw, cameraPosition.xz);
        transformed *= mix(0.2, 1.0, smoothstep(0.9, 3.4, camD)) * step(0.02, gk);
        transformed.xz += gw;
        vG = vec4(position.y, patchy, gust, gm.g);
        // Qué dibujo le toca: las espigas y las flores van por manchones.
        float pick = fract(aO.w * 7.31 + aPl.z * 0.37);
        float bloomy = mdN(gw * 0.06 + 31.0);
        vCell = pick < 0.55 ? 0.0 : pick < 0.8 ? 2.0 : bloomy > 0.6 ? 3.0 : patchy > 0.6 && bloomy < 0.42 && pick > 0.9 ? 1.0 : pick < 0.9 ? 2.0 : 0.0;
        if (mFr > 0.5) vCell = pick < 0.62 ? 1.0 : pick < 0.86 ? 0.0 : 2.0;
        vTan = normalize(normalMatrix * vec3(rot * aPl.xy, 0.0).xzy);
        vMV = vec3(aO.w, aK.w, bloomy);
        vMW = vec2(mdN(gw * 0.047 + 11.0) * 0.72 + mdN(gw * 0.19 + 3.0) * 0.28, mdN(gw * 0.036 + 53.0) * 0.75 + mdN(gw * 0.21 + 23.0) * 0.25);`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n');
    sh.fragmentShader = `#define SUN_TAPS 1
 uniform float uDay; uniform vec3 uBase; uniform vec3 uMoonDir;
      varying vec4 vG; varying vec3 vTan; varying vec3 vMV; varying float vCell; varying vec2 vMW; varying float vFr; vec4 mdT;
      ${sh.fragmentShader}`
      .replace('#include <map_fragment>', `vec2 mdU = vec2((floor(vCell + 0.5) + clamp(vMapUv.x, 0.01, 0.99)) * 0.25, vMapUv.y);
        mdT = texture2D(map, mdU);
        vec2 mdd = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 256.0;
        mdT.a *= 1.0 + max(0.0, log2(max(mdd.x, mdd.y))) * 0.4;
        diffuseColor.a *= mdT.a;`)
      .replace('#include <color_fragment>', `
        {
          float t = clamp(vG.x, 0.0, 1.0);
          float l = mdT.r * mdT.r;
          // De la sombra del pie a la punta tierna: verde hondo, verde vivo y un filo dorado. Por manchones y mata a mata.
          float hue = smoothstep(0.18, 0.92, vG.y * 0.8 + vMV.x * 0.3);
          vec3 deep = mix(${lin('#2f5f33')}, ${lin('#4a7a2c')}, hue);
          vec3 live = mix(${lin('#4f8f45')}, ${lin('#9db552')}, hue);
          vec3 tip = mix(${lin('#8fbb5e')}, ${lin('#dccb78')}, hue);
          vec3 c = mix(deep, live, smoothstep(0.12, 0.62, t));
          c = mix(c, tip, smoothstep(0.62, 1.0, t) * 0.7);
          // Afuera del jardín, pasto más seco y apagado.
          c = mix(mix(${lin('#5b5f3a')}, ${lin('#a79a5e')}, t) , c, 0.25 + 0.75 * vG.w);
          // Manchones grandes de otro verde (trébol azulado, musgo hondo): la pradera deja de ser una alfombra de un solo color.
          c = mix(c, c * vec3(0.5, 0.78, 0.86), smoothstep(0.52, 0.86, vMW.x) * 0.85);
          c = mix(c, c * vec3(1.16, 0.92, 0.6), smoothstep(0.58, 0.9, vMW.y) * 0.6);
          c *= mix(0.42, 1.28, l);
          // Espigas y florcitas: blancas, amarillas, rosadas o lilas, una sola por manchón.
          vec3 fl = vMV.z < 0.645 ? ${lin('#fff4e2')} : vMV.z < 0.7 ? ${lin('#ffc93c')} : vMV.z < 0.78 ? ${lin('#ff9ec2')} : ${lin('#b79cf0')};
          vec3 sd = vCell > 2.5 ? mix(${lin('#ffb52e')}, fl, smoothstep(0.55, 0.9, mdT.b)) : mix(${lin('#8f6f36')}, ${lin('#d8b368')}, smoothstep(0.3, 0.9, l));
          c = mix(c, sd * mix(0.5, 0.86, l), smoothstep(0.35, 0.6, mdT.b));
          // El viento se ve pasar: la ráfaga da vuelta las puntas y brillan.
          c *= 1.0 + vG.z * t * 0.55;
          // Invierno: pasto seco y dorado con la punta escarchada, que asoma de la nieve.
          vec3 dry = mix(vec3(0.2, 0.1, 0.045), mix(vec3(0.86, 0.56, 0.22), vec3(0.8, 0.62, 0.36), vMV.x), clamp(t * 0.75 + l * 0.35, 0.0, 1.0)) * mix(0.62, 1.12, l);
          vec3 cold = mix(dry, vec3(0.9, 0.94, 1.0), smoothstep(0.8, 1.15, t + (l - 0.5) * 0.45 + mdT.b * 0.1) * 0.75);
          c = mix(c, cold, vFr);
          vec3 low = mix(uBase * mix(vec3(1.0, 0.9, 0.75), vec3(1.0), vG.w) * 0.8, vec3(0.86, 0.89, 0.98) * 0.92, vFr);
          diffuseColor.rgb = mix(low, c, mix(smoothstep(0.0, 0.34, t), 1.0, vFr));
        }`)
      // Cada hoja mira para su lado: la luz corre por la mata en vez de ser un recorte plano.
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 normal = normalize(normalize(vNormal) + vTan * (mdT.g * 2.0 - 1.0) * 0.6);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // A contraluz las puntas se encienden.
          vec3 Vg = normalize(vViewPosition);
          vec3 Lg = normalize((viewMatrix * vec4(uMoonDir, 0.0)).xyz);
          float thru = clamp(dot(-Vg, Lg) * 0.5 + 0.5, 0.0, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb * vG.x * (0.1 + 0.5 * thru * thru * mix(0.35, 0.9, uDay)) * (1.0 - 0.6 * vFr);
        }`);
  };
  mat.customProgramCacheKey = () => 'pradera-4';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.name = 'pradera';
  parent.add(mesh);

  // ---------- la mascarita ----------
  // Las celdas, de la más cercana a la más lejana: lo de al lado tuyo se completa primero.
  const order = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) order.push([i - M / 2, j - M / 2]);
  order.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  const ox = Int16Array.from(order, (o) => o[0]);
  const oz = Int16Array.from(order, (o) => o[1]);
  const at = new Int32Array(M * M * 2).fill(0x7fffffff); // qué celda del mundo guarda cada píxel
  let ci = 0;
  let cj = 0;
  let next = 0; // por dónde va la recorrida (M*M: completa)
  const wrap = (v) => ((v % M) + M) % M;
  function fill(ms) {
    if (next >= M * M) return;
    const t0 = performance.now();
    let dirty = false;
    for (let n = 0; next < M * M; next++) {
      const i = ci + ox[next];
      const j = cj + oz[next];
      const p = wrap(j) * M + wrap(i);
      if (at[p * 2] === i && at[p * 2 + 1] === j) continue;
      const x = (i + 0.5) * CELL;
      const z = (j + 0.5) * CELL;
      const a = allow(x, z);
      data[p * 2] = a * 255;
      data[p * 2 + 1] = a > 0 ? lush(x, z) * 255 : data[p * 2 + 1];
      at[p * 2] = i;
      at[p * 2 + 1] = j;
      dirty = true;
      if ((++n & 31) === 0 && performance.now() - t0 > ms) { next++; break; }
    }
    if (dirty) mask.needsUpdate = true;
  }
  const f = new THREE.Vector3();
  const F = new THREE.Frustum();
  const VP = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  const last = new Float32Array(20).fill(1e9);
  let share = 1; // con la calidad más baja, qué parte de cada parcela
  let again = true;
  const crop = (camera) => {
    // Sólo si la vista se movió lo suficiente (la cuenta va con margen).
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const c = U.uC.value;
    let far = Math.abs(last[16] - c.x) + Math.abs(last[17] - c.y) > 0.4;
    for (let i = 0; i < 12 && !far; i++) far = Math.abs(last[i] - VP.elements[i]) > 0.1;
    if (!far && !again) return;
    last.set(VP.elements);
    last[16] = c.x;
    last[17] = c.y;
    for (let i = 0; i < 16; i += 4) { VP.elements[i] *= 0.8; VP.elements[i + 1] *= 0.88; }
    F.setFromProjectionMatrix(VP);
    let change = again;
    again = false;
    for (const p of plots) {
      const { T } = p;
      const gx = p.x + T * Math.floor((c.x - p.x) / T + 0.5);
      const gz = p.z + T * Math.floor((c.y - p.z) / T + 0.5);
      let on = false;
      ball.radius = p.half * 1.42 + 0.7;
      // La parcela que cae en el borde de la baldosa tiene matas de los dos lados.
      for (let a = -1; a <= 1 && !on; a++) for (let b = -1; b <= 1 && !on; b++) {
        const x = gx + a * T;
        const z = gz + b * T;
        if (Math.abs(x - c.x) > T / 2 + p.half || Math.abs(z - c.y) > T / 2 + p.half) continue;
        if (Math.hypot(x - c.x, z - c.y) > T * 0.485 + p.half * 1.42) continue;
        ball.center.set(x, 0.3, z);
        on = F.intersectsSphere(ball);
      }
      if (on !== p.on) { p.on = on; change = true; }
    }
    if (!change) return;
    let n = 0;
    for (const p of plots) {
      if (!p.on) continue;
      const m = share >= 1 ? p.n : Math.round(p.n * share);
      attO.array.set(aO.subarray(p.from * 4, (p.from + m) * 4), n * 4);
      attK.array.set(aK.subarray(p.from * 4, (p.from + m) * 4), n * 4);
      n += m;
    }
    geo.instanceCount = n;
    for (const q of [attO, attK]) { q.clearUpdateRanges(); if (n) q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
  };
  return {
    mesh,
    count: N,
    set shown(v) { share = Math.min(1, v / N); again = true; },
    // El centro va adelante de la cámara: atrás tuyo casi no hace falta pasto.
    update(camera, ms = 1.6) {
      const high = camera.position.y > 42;
      mesh.visible = !high;
      if (high) return;
      camera.getWorldDirection(f);
      const h = Math.hypot(f.x, f.z);
      const k = h > 1e-3 ? Math.min(1, h * 1.4) * T0 * 0.3 / h : 0;
      U.uC.value.set(camera.position.x + f.x * k, camera.position.z + f.z * k);
      camera.updateMatrixWorld();
      crop(camera);
      const i = Math.round(U.uC.value.x / CELL);
      const j = Math.round(U.uC.value.y / CELL);
      if (Math.abs(i - ci) > 3 || Math.abs(j - cj) > 3) { ci = i; cj = j; next = 0; }
      fill(ms);
    },
    // Cambió lo que hay en el suelo (llegaron las casas, los lagos…): se vuelve a mirar todo.
    reset() { at.fill(0x7fffffff); next = 0; },
  };
}
