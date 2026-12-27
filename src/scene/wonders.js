// Las maravillas del mundo infinito (Navidad): lo que hay en cada región de `regions.js`, además de las montañas
// (mountains.js) y las casas (village.js). Pinares de miles de árboles, lagos helados de 300 m donde se refleja la
// aurora, valles de farolitos, árboles gigantes con luces, arcos de hielo para atravesar volando, nubes entre los
// picos y, si volás un rato, tu mascota hecha de estrellas, grande como una montaña, galopando a tu lado.
//
// Todo está quieto en el mundo (nada va con la cámara salvo las nubes, que se repiten cada CLOUD_TILE). Casi todo es
// un solo dibujo por cosa y se mueve en el shader. La bruma es la misma cuenta para todos (`wHaze`).
import * as THREE from 'three';
import { bendingLeg, gaitMix, legPose, planted } from './deer.js';
import { uTime, inWater, rand, WIND_GLSL } from './world.js';
import { terrainHeight } from './mountains.js';
import { giantTree, leafMaterial, barkMaterial, uFrost } from './flora.js';
import { createPet, lookFor } from './petRig.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { sprigTexture } from './pine.js';
import { peek } from './peek.js';
import { WATER_GLSL } from './waterfx.js';
import { MIRROR_GLSL, MIRROR_U, wantsMirror } from './mirror.js';
import { farGeometry } from './lod.js';
import { clearOfRivers } from './streams.js';
import { poolsOf, BASE_R } from './termasplan.js';
import { inGuard, guardAt, guardTop, guardPush } from './guardianplan.js';
import { regionAt, regionsNear, lakeEdge, lakeNear, mirrorNear, rhash, vnoise, TYPES } from './regions.js';

// Luz que de noche suma (alfa 0) y de día tapa (alfa del dibujo): color ya multiplicado por su alfa.
const DAYGLOW = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

export const HAZE = /* glsl */ `
  uniform vec3 uFog; uniform float uDen;
  uniform float uFrost; // 1: invierno (nieve, hielo, aurora); 0: el resto del año (verde, agua, flores)
  ${DAY_GLSL}
  vec3 wHaze(vec3 c, vec3 w){
    float d = length(w - cameraPosition);
    float f = 1.0 - exp(-uDen * uDen * d * d);
    f *= mix(1.0, 0.5, smoothstep(15.0, 130.0, w.y));
    return mix(c, uFog, clamp(f, 0.0, 1.0));
  }`;
export const NOISE = /* glsl */ `
  float wh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }`;

// ---------------------------------------------------------------- pinares
const PCELL = 10; // un pino como mucho por celda
const PTILE = 6; // celdas por lado de cada baldosa
const PT = PCELL * PTILE;
const pineTiles = new Map();
const onArrival = (x, z) => Math.abs(x) < 16 && z > 20 && z < 260;
let houseNear = () => false;
function pineChance(x, z) {
  const d0 = Math.hypot(x, z);
  if (d0 < 128 || onArrival(x, z) || inGuard(x, z, 5)) return 0;
  const r = regionAt(x, z);
  const d = Math.hypot(x - r.x, z - r.z);
  // Bosquecitos sueltos en todos lados y, en su región, el pinar entero.
  let k = Math.max(0, vnoise(x / 74, z / 74, 301) - 0.56) * 2.3;
  if (r.type === 'bosque') k = Math.max(k, (1 - THREE.MathUtils.smoothstep(d, 210, 370)) * (0.55 + 0.4 * vnoise(x / 40, z / 40, 302)));
  if (r.type === 'lago' || r.type === 'espejo') { const e = d - lakeEdge(r, Math.atan2(z - r.z, x - r.x)); k = e < 7 ? 0 : Math.max(k, 0.42 * (1 - THREE.MathUtils.smoothstep(e, 10, 60))); }
  if (r.type === 'termas') {
    // Un anillo de pinos alrededor de las terrazas, con lugar para llegar.
    const s = poolsOf(r);
    const e = s ? Math.hypot(x - s.x, z - s.z) - BASE_R : d;
    k = e < 13 ? 0 : Math.max(k, 0.5 * (1 - THREE.MathUtils.smoothstep(e, 26, 92)));
  }
  if (r.type === 'farolitos' && d < 170) k *= 0.25;
  if (r.type === 'aurora' && d < 190) k *= 0.15;
  if (r.type === 'gigantes' && d < 120) k *= 0.3;
  return k * THREE.MathUtils.smoothstep(d0, 128, 190);
}
function pineTile(ti, tj) {
  const key = ti * 100003 + tj;
  let list = pineTiles.get(key);
  if (list) return list;
  list = [];
  for (let a = 0; a < PTILE; a++) {
    for (let b = 0; b < PTILE; b++) {
      const i = ti * PTILE + a;
      const j = tj * PTILE + b;
      const x = (i + 0.15 + rhash(i, j, 311) * 0.7) * PCELL;
      const z = (j + 0.15 + rhash(i, j, 312) * 0.7) * PCELL;
      if (rhash(i, j, 313) > pineChance(x, z)) continue;
      const th = terrainHeight(x, z);
      if (th > 46 || inWater(x, z) || houseNear(x, z)) continue;
      const s = rhash(i, j, 314);
      list.push({ x, z, y: Math.max(0, th) - 0.25 - Math.max(0, Math.min(th, 8)) * 0.06, h: 5.5 + s * s * 8.5, ry: rhash(i, j, 315) * 6.28, s });
    }
  }
  if (pineTiles.size > 1500) pineTiles.clear();
  pineTiles.set(key, list);
  return list;
}
function pinesAround(x, z, R, fn) {
  for (let i = Math.floor((x - R) / PT); i <= Math.floor((x + R) / PT); i++) {
    for (let j = Math.floor((z - R) / PT); j <= Math.floor((z + R) / PT); j++) for (const p of pineTile(i, j)) fn(p);
  }
}

// Un pino de alto 1: cuatro faldas de ramas con el borde en puntas. `aT`: 0 en la punta de cada falda, 1 en su borde.
function pineGeometry(sides) {
  const pos = [];
  const nor = [];
  const at = [];
  const r = rand(55);
  const tri = (a, b, c, ta, tb, tc, slope) => {
    for (const [p, t] of [[a, ta], [b, tb], [c, tc]]) {
      const l = Math.hypot(p[0], p[2]) || 1;
      pos.push(...p);
      nor.push((p[0] / l) * 0.8, slope, (p[2] / l) * 0.8);
      at.push(t);
    }
  };
  const L = [[0.1, 0.5, 0.25], [0.28, 0.68, 0.2], [0.47, 0.84, 0.145], [0.64, 1.0, 0.095]];
  L.forEach(([y0, y1, R], k) => {
    const ring = Array.from({ length: sides * 2 }, (_, i) => {
      const a = (i / (sides * 2)) * Math.PI * 2 + k * 0.4;
      const tip = i % 2 === 0;
      const q = R * (tip ? 1.08 + r() * 0.12 : 0.74);
      return [Math.cos(a) * q, y0 + (tip ? -0.035 : 0.025), Math.sin(a) * q];
    });
    for (let i = 0; i < ring.length; i++) tri([0, y1, 0], ring[(i + 1) % ring.length], ring[i], 0, 1, 1, 0.55);
  });
  // El tronco, apenas asomado.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const b = ((i + 1) / 4) * Math.PI * 2;
    const A = [Math.cos(a) * 0.028, 0, Math.sin(a) * 0.028];
    const B = [Math.cos(b) * 0.028, 0, Math.sin(b) * 0.028];
    tri(A, [0, 0.4, 0], B, 2, 2, 2, 0.1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  return g;
}

// El mismo pino, de cerca: pisos de ramas que caen, con sus agujas y la nieve apoyada en cada una. `aT` va del tronco (0) a la
// punta (1); 2 es el corazón oscuro.
function pineNearGeometry(rich) {
  const pos = [];
  const nor = [];
  const uv = [];
  const at = [];
  const idx = [];
  const r = rand(613);
  const W = rich ? 18 : 13;
  for (let w = 0; w < W; w++) {
    const y = 0.11 + 0.8 * (w / (W - 1)) ** 0.94;
    const R = 0.27 * (1 - y) ** 0.86 + 0.018;
    const n = Math.max(4, Math.round((rich ? 13 : 9) * (1 - y) + 3));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + w * 2.4 + (r() - 0.5) * 0.35;
      const len = R * (0.92 + r() * 0.3);
      const hw = Math.min(len * 0.6, 0.082) * (0.9 + r() * 0.35);
      const roll = (r() - 0.5) * 0.9;
      const dy = y + (r() - 0.5) * 0.03;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const b = pos.length / 3;
      // Sale del tronco, cae y en la punta se levanta un poquito.
      for (const [t, drop] of [[0.08, -0.05], [0.58, 0.2], [1.06, 0.3]]) {
        for (const s of [-1, 1]) {
          const side = s * hw * Math.cos(roll);
          pos.push(ca * len * t - sa * side, dy - len * drop + s * hw * Math.sin(roll) * 0.7, sa * len * t + ca * side);
          const k = 0.35 + t * 0.35;
          const nl = Math.hypot(k, 0.8, s * 0.35);
          nor.push((ca * k - sa * s * 0.35) / nl, 0.8 / nl, (sa * k + ca * s * 0.35) / nl);
          uv.push(s * 0.49 + 0.5, Math.min(1, 0.03 + t * 0.92));
          at.push(Math.min(1, t));
        }
      }
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 4, b + 3, b + 5);
    }
  }
  // La puntita y el corazón: conos finos y oscuros.
  const cone = (y0, y1, R, S) => {
    const b = pos.length / 3;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * Math.PI * 2;
      for (const [yy, q] of [[y0, R], [y1, 0.002]]) { pos.push(Math.cos(a) * q, yy, Math.sin(a) * q); nor.push(Math.cos(a) * 0.9, 0.44, Math.sin(a) * 0.9); uv.push(0.5, 0.5); at.push(2); }
      if (i < S) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
  };
  cone(0.13, 0.97, 0.062, 9);
  cone(0, 0.5, 0.028, 5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setIndex(idx);
  return g;
}

const PINE_NEAR = 46; // m: más cerca, pinos con agujas; más lejos, los de siempre
function createPines(root, U, tier) {
  const rich = tier.grass >= 18000;
  const cap = tier.ultra ? 5200 : rich ? 3600 : tier.bloom ? 1700 : 1200;
  const view = tier.ultra ? 460 : rich ? 400 : 280;
  const pineMat = (hd) => new THREE.ShaderMaterial({
    uniforms: { ...U, uView: { value: view }, uMap: { value: hd ? sprigTexture() : null } },
    defines: hd ? { HD: 1 } : {},
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${WIND_GLSL}
      uniform float uTime; uniform float uView; attribute float aT; varying float vT; varying vec3 vN; varying vec3 vW; varying float vS; varying float vY; varying vec2 vU;
      void main(){
        vec4 base = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float d = length(base.xz - cameraPosition.xz);
        // Al borde de lo que se ve, crecen desde el suelo (ya en la bruma).
        float grow = 1.0 - smoothstep(uView - 80.0, uView - 8.0, d);
        #ifdef HD
          grow *= step(d, ${PINE_NEAR.toFixed(1)});
          vU = uv;
        #else
          grow *= step(${PINE_NEAR.toFixed(1)}, d);
          vU = vec2(0.0);
        #endif
        if (grow <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vT = 0.0; vN = vec3(0.0, 1.0, 0.0); vW = base.xyz; vS = 0.0; vY = 0.0; return; }
        vS = fract(sin(dot(base.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 p = position * vec3(1.0, grow, 1.0) * mix(0.4, 1.0, grow);
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        float k = position.y * position.y;
        // La ráfaga dobla el pino y lo suelta; cada rama cabecea a su ritmo (la misma ola que mueve el pasto).
        float gust = windGust(base.xz, uTime);
        float own = base.x * 0.7 + base.z * 0.5;
        w.xz += vec2(0.82, 0.57) * (gust * 0.42 + sin(uTime * 1.1 + own) * 0.09 * (0.5 + gust)) * k + vec2(-0.57, 0.82) * sin(uTime * 0.8 + own * 1.7) * 0.07 * k;
        #ifdef HD
          w.y += (sin(uTime * 1.7 + floor(atan(position.z, position.x + 1e-5) * 3.2) * 2.1 + position.y * 9.0 + own) * (0.03 + 0.1 * gust) - gust * 0.06) * aT * step(aT, 1.5);
        #endif
        vT = aT; vW = w.xyz; vY = position.y;
        vN = normalize(mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoon; uniform sampler2D uMap; varying vec2 vU; varying float vT; varying vec3 vN; varying vec3 vW; varying float vS; varying float vY;
      ${HAZE}${NOISE}
      void main(){
        #include <clipping_planes_fragment>
        vec3 n = normalize(vN);
        #ifdef HD
          vec3 c;
          if (vT > 1.5) {
            // El corazón: ramas de atrás en sombra, no un cono liso.
            float k = wn(vec2(atan(n.z, n.x + 1e-4) * 7.0 + vY * 9.0, vY * 70.0 + vS * 9.0));
            c = mix(vec3(0.01, 0.032, 0.028) * (0.5 + 1.3 * k), vec3(0.05, 0.035, 0.03) * (0.6 + 0.8 * k), step(vY, 0.12));
          }
          else {
            vec4 px = texture2D(uMap, vU);
            // De lejos los mipmaps adelgazan las agujas: se compensa.
            vec2 pd = max(abs(dFdx(vU)), abs(dFdy(vU))) * 256.0;
            px.a *= 1.0 + max(0.0, log2(max(max(pd.x, pd.y), 1.0))) * 0.4;
            if (px.a < 0.4) discard;
            float l = px.r;
            c = mix(vec3(0.014, 0.052, 0.045), vec3(0.07, 0.165, 0.098), l) * (0.8 + 0.5 * vS) * mix(0.35, 1.15, smoothstep(0.05, 0.75, vT)) * 1.25;
            float g = wn(vW.xz * 1.6 + vW.y * 1.1);
            float sn = smoothstep(0.56, 0.98, (g - 0.5) * 0.7 + l * 0.6 + vT * 0.22 + 0.08);
            c *= mix(vec3(1.2, 0.98, 0.62), vec3(1.0), uFrost);
            c = mix(c, vec3(0.5, 0.56, 0.78) * (0.5 + 0.6 * l), sn * 0.9 * uFrost);
          }
        #else
        float a = atan(n.z, n.x + 1e-4);
        float g = wn(vec2(a * 9.0 + vS * 40.0, vW.y * 2.6));
        float f = wn(vec2(a * 26.0 + vS * 11.0, vW.y * 6.0));
        vec3 c = mix(vec3(0.012, 0.045, 0.04), vec3(0.04, 0.12, 0.085), g) * (0.75 + 0.5 * f) * (0.8 + 0.5 * vS);
        // Nieve cargada en cada falda: el borde de abajo queda verde oscuro (la sombra de la rama).
        float snow = (1.0 - smoothstep(0.5, 0.93, vT + (g - 0.5) * 0.55)) * smoothstep(0.12, 0.45, g + vY * 0.35 + 0.12);
        c = mix(c, mix(vec3(0.055, 0.12, 0.045) * (0.7 + 0.6 * f), vec3(0.52, 0.58, 0.8) * (0.8 + 0.3 * f), uFrost), snow * step(vT, 1.5));
        if (vT > 1.5) c = vec3(0.05, 0.035, 0.03);
        #endif
        c *= 0.32 + 0.85 * max(dot(n, uMoon), 0.0) + 0.35 * max(dot(n, vec3(0.78, 0.28, 0.56)), 0.0);
        #ifndef HD
        c *= mix(1.0, 0.55, smoothstep(0.75, 1.0, vT) * step(vT, 1.5));
        #endif
        c = dayLit(c * (1.0 + 0.2 * uDay));
        gl_FragColor = vec4(wHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.InstancedMesh(pineGeometry(rich ? 7 : 5), pineMat(false), cap);
  m.name = 'pinares';
  m.frustumCulled = false;
  m.userData.noSnow = true;
  m.count = 0;
  root.add(m);
  // Los de cerca, con agujas (hasta 72 m a la redonda del último armado: se rearma cada 26 m).
  const capHD = 210; // celdas de 10 m, más los de las casas: no entran más
  const hd = new THREE.InstancedMesh(pineNearGeometry(rich), peek(pineMat(true)), capHD);
  hd.name = 'pinares-cerca';
  hd.frustumCulled = false;
  hd.userData.noSnow = true;
  hd.userData.noAO = true; // las sombras de contacto no leen el recorte de las agujas: salía un volado de cartón alrededor del pie
  hd.count = 0;
  root.add(hd);
  const o = new THREE.Object3D();
  const built = new THREE.Vector3(1e9, 0, 1e9);
  const near = [];
  let extra = []; // los de al lado de las casas (village.js)
  return {
    mesh: m,
    set extra(list) { extra = list; built.set(1e9, 0, 1e9); },
    update(cam) {
      if (Math.hypot(cam.x - built.x, cam.z - built.z) < 26) return;
      built.copy(cam);
      near.length = 0;
      pinesAround(cam.x, cam.z, view, (p) => { p.d = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2; if (p.d < view * view) near.push(p); });
      for (const p of extra) { p.d = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2; near.push(p); }
      if (near.length > cap) { near.sort((a, b) => a.d - b.d); near.length = cap; }
      let nh = 0;
      for (let i = 0; i < near.length; i++) {
        const p = near[i];
        o.position.set(p.x, p.y, p.z);
        o.rotation.y = p.ry;
        o.scale.set(p.h * (0.9 + p.s * 0.35), p.h, p.h * (0.9 + p.s * 0.35));
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        if (p.d < 5184 && nh < capHD) hd.setMatrixAt(nh++, o.matrix);
      }
      hd.count = nh;
      hd.instanceMatrix.needsUpdate = true;
      m.count = near.length;
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// Fuera del invierno los lagos son de agua y los arcos de flores: es otro dibujo, así que se elige al compilar.
const green = () => (uFrost.value > 0.5 ? {} : { GREEN: 1 });
// ---------------------------------------------------------------- lagos (helados en Navidad)
function createLakes(root, U) {
  const mat = () => new THREE.ShaderMaterial({
    defines: green(),
    uniforms: { ...U, ...MIRROR_U, uC: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector2(100, 0.5) } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; uniform vec3 uC; uniform vec2 uL; varying vec3 vW;
      ${HAZE}${NOISE}
      float crack(vec2 p, float w){ float a = abs(wn(p) - 0.5) + abs(wn(p * 2.3 + 7.0) - 0.5) * 0.28; return 1.0 - smoothstep(0.0, w, a); }
      #ifdef GREEN
      ${WATER_GLSL}
      ${MIRROR_GLSL}
      #endif
      void main(){
        vec2 q = vW.xz - uC.xz;
        float a = atan(q.y, q.x + 1e-5);
        float s = uL.y;
        float edge = uL.x * (1.0 + 0.13 * sin(3.0 * a + s * 40.0) + 0.07 * sin(5.0 * a + s * 90.0) + 0.035 * sin(11.0 * a + s * 17.0));
        float in_ = edge - length(q) + (wn(vW.xz * 0.35) - 0.5) * 5.0;
        if (in_ < 0.0) discard;
        float d = length(vW - cameraPosition);
        float fine = 1.0 - smoothstep(40.0, 190.0, d);
        vec3 V = normalize(vW - cameraPosition);
        #ifdef GREEN
        {
          // La misma agua que los ríos (waterfx.js): playa y turquesa en la orilla, honda en el medio, con el reflejo de las
          // montañas de enfrente quebrado por las olitas.
          vec2 P = vW.xz;
          float mid = smoothstep(4.0, 60.0, in_);
          vec2 dr = vec2(uTime * 0.16, -uTime * 0.11);
          vec2 gw = wtSlope((P + dr) * vec2(0.34, 0.5)).xy * 0.34 + wtSlope((P - dr * 1.7) * 1.55).xy * 0.15 * fine;
          gw *= mix(0.16, 1.0, 1.0 - smoothstep(18.0, 210.0, d)) * (0.55 + 0.75 * wn(P * 0.022 + uTime * 0.02));
          vec3 N = normalize(vec3(-gw.x, 1.0, -gw.y));
          float graze = clamp(1.0 + dot(V, N), 0.0, 1.0);
          vec3 R = reflect(V, N); R.y = abs(R.y);
          vec3 night = mix(vec3(0.24, 0.07, 0.19), vec3(0.02, 0.02, 0.07), smoothstep(0.0, 0.55, R.y));
          vec2 st = R.xz / max(R.y, 0.03) * 26.0;
          float sh = wh(floor(st));
          night += vec3(0.9, 0.95, 1.2) * step(0.965, sh) * (1.0 - smoothstep(0.06, 0.32, length(fract(st) - 0.5))) * (0.5 + 0.5 * sin(uTime * 2.0 + sh * 90.0)) * smoothstep(0.12, 0.8, R.y);
          float m = max(dot(R, uMoon), 0.0);
          vec3 sky = daySky(night, R.y) + vec3(1.0, 0.95, 0.86) * (pow(m, 380.0) * 2.6 * (1.0 - 0.6 * uDay) + pow(m, 24.0) * 0.2);
          vec3 Rm = reflect(V, normalize(vec3(-gw.x * 0.4, 1.0, -gw.y * 0.4))); Rm.y = abs(Rm.y);
          vec2 rd = normalize(Rm.xz + 1e-5);
          float qd = dot(q, rd);
          float D = -qd + sqrt(max(qd * qd - dot(q, q) + edge * edge, 1.0)) + 30.0;
          sky = wtMirror(vW, Rm, D, sky);
          float dep = 0.28 + 3.4 * (1.0 - exp(-in_ * 0.045));
          vec3 body = wtThrough(P, dep, -V, gw, fine);
          vec3 c = mix(body, sky, clamp(max(0.05 + 0.95 * pow(graze, 4.0), 0.07 + 0.8 * pow(graze, 2.6)) * 0.96 + 0.03, 0.0, 1.0));
          c = mix(c, wtFoamCol(), wtFoam(P, in_ - 0.5, 0.0) * 0.7);
          // Destellos del sol en las olitas, y de noche el plancton.
          vec2 sg = P * 3.2 + gw * 9.0;
          float sk = wtH(floor(sg));
          c += mix(vec3(0.15, 0.9, 1.3) * 0.8, vec3(1.5, 1.35, 1.0), uDay) * step(0.955, sk) * (1.0 - smoothstep(0.05, 0.3, length(fract(sg) - 0.5))) * pow(0.5 + 0.5 * sin(uTime * 2.6 + sk * 900.0), 6.0) * fine;
          // Playita de arena mojada, que se pierde en el pasto.
          vec3 sand = wtBed(P, fine) * mix(vec3(0.085, 0.075, 0.13), uDayTint * 0.62, uDay) * mix(1.0, 0.45, smoothstep(0.0, 0.7, in_));
          c = mix(sand, c, smoothstep(0.35, 0.6, in_));
          gl_FragColor = vec4(wHaze(c, vW), smoothstep(0.0, 0.5, in_ - 0.15 * wn(P * 3.0)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        #endif
        float n1 = wn(vW.xz * 0.05), n2 = wn(vW.xz * 0.21 + 9.0);
        vec3 N = normalize(vec3((n2 - 0.5) * 0.035, 1.0, (wn(vW.xz * 0.19 - 4.0) - 0.5) * 0.035));
        vec3 R = reflect(V, N);
        float up = max(R.y, 0.02);
        float fres = 0.12 + 0.88 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 3.0);
        // El hielo: hondo y azul en el medio, turquesa en la orilla.
        vec3 ice = mix(vec3(0.02, 0.07, 0.15), vec3(0.09, 0.27, 0.36), exp(-in_ * 0.03)) * (0.75 + 0.5 * n1);
        ice += vec3(0.05, 0.13, 0.17) * smoothstep(0.55, 0.8, wn(vW.xz * 0.6 + n1 * 4.0)) * fine * 0.6;
        // Grietas: unas largas que cruzan todo el lago y otras finitas de cerca.
        float cr = crack(vW.xz * 0.021 + s * 9.0, 0.014) * 0.9 + crack(vW.xz * 0.085, 0.02) * 0.5 * (1.0 - smoothstep(120.0, 420.0, d)) + crack(vW.xz * 0.4, 0.03) * 0.3 * fine;
        ice = mix(ice, vec3(0.42, 0.62, 0.74), clamp(cr, 0.0, 1.0) * 0.55);
        // Lo que se refleja: la noche, la aurora en cortinas (hacia el norte), las estrellas y la luna.
        float band = 0.5 + 0.5 * sin(R.x / up * 1.7 + sin(R.x / up * 0.7 + uTime * 0.09) * 1.9 + uTime * 0.11);
        float north = smoothstep(-0.35, 0.65, -R.z);
        float low = 1.0 - smoothstep(0.12, 0.85, R.y);
        vec3 sky = mix(vec3(0.07, 0.08, 0.2), vec3(0.015, 0.025, 0.09), smoothstep(0.0, 0.7, R.y));
        sky += mix(vec3(0.04, 0.62, 0.38), vec3(0.32, 0.16, 0.6), smoothstep(0.15, 0.6, R.y)) * band * band * north * (0.35 + 0.65 * low);
        vec2 st = R.xz / up * 26.0;
        float sh = wh(floor(st));
        sky += vec3(0.9, 0.95, 1.2) * step(0.965, sh) * (1.0 - smoothstep(0.06, 0.3, length(fract(st) - 0.5))) * (0.5 + 0.5 * sin(uTime * 2.0 + sh * 90.0)) * (1.0 - low) * 0.9;
        float m = max(dot(R, uMoon), 0.0);
        sky += vec3(1.0, 0.95, 0.85) * (pow(m, 420.0) * 2.2 + pow(m, 26.0) * 0.16);
        sky = daySky(sky, R.y);
        vec3 c = mix(dayLit(ice), sky, clamp(fres * 0.95 + 0.1, 0.0, 1.0));
        // Nieve que el viento deja en lenguas sobre el hielo, y la orilla.
        float drift = smoothstep(0.6, 0.78, wn(vW.xz * vec2(0.028, 0.075) + s * 5.0) * 0.7 + n2 * 0.3 + 0.05) * 0.85;
        drift = max(drift, 1.0 - smoothstep(2.0, 9.0 + n2 * 7.0, in_));
        vec3 snow = dayLit(vec3(0.4, 0.46, 0.68) * (0.85 + 0.3 * n2));
        c = mix(c, snow, drift);
        vec2 gp = vW.xz * 6.0;
        float gh = wh(floor(gp));
        c += vec3(0.8, 0.95, 1.2) * step(0.965, gh) * (1.0 - smoothstep(0.03, 0.16, length(fract(gp) - 0.3 - 0.4 * fract(gh * 77.0)))) * (1.0 - drift) * fine * pow(0.5 + 0.5 * sin(uTime * 2.2 + gh * 900.0), 3.0);
        gl_FragColor = vec4(wHaze(c, vW), smoothstep(0.0, 1.6, in_));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.CircleGeometry(1.3, 72).rotateX(-Math.PI / 2);
  const slots = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(geo, mat());
    m.visible = false;
    m.name = 'lago-helado';
    m.frustumCulled = false;
    m.renderOrder = 1;
    m.userData.noSnow = true;
    root.add(m);
    if (m.material.defines.GREEN) wantsMirror(m);
    return m;
  });
  return {
    meshes: slots,
    set(list) {
      slots.forEach((m, i) => {
        const r = list[i];
        m.visible = !!r;
        if (!r) return;
        m.position.set(r.x, 0.09, r.z);
        m.scale.set(r.R, 1, r.R);
        m.material.uniforms.uC.value.set(r.x, 0, r.z);
        m.material.uniforms.uL.value.set(r.R, r.seed);
      });
    },
  };
}

// ---------------------------------------------------------------- valle de farolitos
function createLanternValley(root, U, tier) {
  const N = tier.grass >= 18000 ? 620 : 260;
  const r = rand(881);
  const pos = [];
  const seed = [];
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 205;
    // Más juntos y bajos hacia el medio; algunos ya se fueron muy arriba.
    const h = 3 + r() * r() * 34 + (r() < 0.16 ? r() * 80 : 0);
    pos.push(Math.cos(a) * d, h, Math.sin(a) * d);
    seed.push(r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 1 } },
    transparent: true,
    depthWrite: false,
    // De noche es luz que se suma; de día el papel tapa el cielo (si no, eran manchas blancas): el alfa dice cuánto.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; uniform float uDen; attribute float aS; varying float vS; varying float vF;
      void main(){
        vS = aS;
        vec3 p = position;
        p.x += sin(uTime * 0.13 + aS * 50.0) * 3.2;
        p.z += cos(uTime * 0.11 + aS * 37.0) * 3.2;
        p.y += sin(uTime * 0.35 + aS * 90.0) * 1.3;
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vF = exp(-uDen * uDen * d * d * 0.35) * smoothstep(3.0, 14.0, d);
        gl_PointSize = clamp((4.2 + aS * 2.4) * uPx * projectionMatrix[1][1] / max(d, 1.0), 2.5, uPx * 0.16);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uDay; varying float vS; varying float vF;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * 2.0; q.y = -q.y;
        float glow = exp(-dot(q, q) * 4.2) * 0.34;
        // El papel: un barrilito con costillas, más claro abajo, donde está la llama.
        vec2 b = q / vec2(0.27 - 0.05 * q.y, 0.36);
        float body = 1.0 - smoothstep(0.82, 1.0, max(length(b * vec2(1.0, 0.82)), abs(b.y)));
        float ribs = 0.86 + 0.14 * sin(q.y * 46.0);
        float fl = 0.88 + 0.12 * sin(uTime * (5.0 + vS * 3.0) + vS * 60.0);
        vec3 col = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.68, 0.25), fract(vS * 7.0));
        if (vS > 0.86) col = vec3(1.0, 0.36, 0.42);
        vec3 c = col * glow * fl + col * body * ribs * fl * (0.75 + 1.1 * exp(-(q.y + 0.2) * (q.y + 0.2) * 14.0));
        c = mix(c, col * glow * 0.5 * fl + col * body * ribs * (0.5 + 0.55 * exp(-(q.y + 0.2) * (q.y + 0.2) * 9.0)), uDay);
        c *= vF * (1.0 - smoothstep(0.8, 1.0, length(q)));
        gl_FragColor = vec4(c, body * uDay * vF);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.name = 'valle-de-farolitos';
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  pts.visible = false;
  pts.userData.noSnow = true;
  // La nieve de abajo, tibia.
  const pool = new THREE.Mesh(new THREE.CircleGeometry(230, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vW; varying vec2 vQ; void main(){ vQ = position.xz / 230.0; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vW; varying vec2 vQ; ${HAZE}${NOISE}
      void main(){
        float r = length(vQ);
        float k = 1.0 - smoothstep(0.2, 1.0, r);
        float spots = smoothstep(0.45, 0.85, wn(vW.xz * 0.07 + sin(uTime * 0.05) * 0.4)) * 0.8 + 0.25;
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(vec3(0.3, 0.13, 0.045) * mix(0.32, 1.0, uFrost) * (1.0 - 0.75 * uDay * (1.0 - uFrost)) * k * spots * exp(-uDen * uDen * d * d), 1.0); // sobre el pasto, menos que sobre la nieve
      }`,
  }));
  pool.position.y = 0.12;
  pool.renderOrder = 1;
  pts.add(pool);
  root.add(pts);
  return {
    pts,
    set(r) { pts.visible = !!r; if (r) pts.position.set(r.x, 0, r.z); },
    size(h) { mat.uniforms.uPx.value = h * 0.5; },
  };
}

// ---------------------------------------------------------------- árboles gigantes
const CROWN_R = 5.6; // la copa de un gigante: radio y altura del medio (por su escala)
const CROWN_MID = 5.2;
const GIANTS = [[0, 0, 1.12], [66, 34, 0.86], [-52, 58, 0.78], [-30, -72, 0.92]];
const giantsOf = (r) => r.giants || (r.giants = GIANTS.map(([dx, dz, s], i) => {
  const a = r.seed * 6.28;
  const x = r.x + dx * Math.cos(a) - dz * Math.sin(a);
  const z = r.z + dx * Math.sin(a) + dz * Math.cos(a);
  const at = clearOfRivers(x, z, 13 * s) || [x, z]; // nunca con el tronco en el río
  return { x: at[0], z: at[1], s: 7.4 * s, ry: r.seed * 20 + i * 1.9 };
}));
function createGiants(root, U, tier) {
  const g = giantTree(tier);
  const n = GIANTS.length * 2;
  const trunk = new THREE.InstancedMesh(g.trunk, barkMaterial(), n);
  const crown = new THREE.InstancedMesh(g.crown, leafMaterial(), n);
  for (const m of [trunk, crown]) { m.count = 0; m.frustumCulled = false; root.add(m); m.name = 'gigantes'; }
  // Las luces: hilos que cuelgan de la copa y luciérnagas alrededor.
  const r = rand(4242);
  const N = tier.grass >= 18000 ? 430 : 190;
  const pos = [];
  const aux = [];
  for (let i = 0; i < N; i++) {
    const strand = i < N * 0.72;
    if (strand) {
      const st = Math.floor(i / 9);
      const q = rand(st * 77 + 5);
      const a = q() * Math.PI * 2;
      const d = 1.6 + Math.sqrt(q()) * 4.0;
      const top = 7.0 - d * 0.35 + q() * 0.6;
      pos.push(Math.cos(a) * d, top - (i % 9) * (0.28 + q() * 0.12), Math.sin(a) * d);
    } else {
      const a = r() * Math.PI * 2;
      const d = 2 + r() * 6;
      pos.push(Math.cos(a) * d, 0.6 + r() * 8.5, Math.sin(a) * d);
    }
    aux.push(r(), strand ? 0 : 1);
  }
  const pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pg.setAttribute('aS', new THREE.Float32BufferAttribute(aux, 2));
  const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('aAt', at);
  pg.instanceCount = 0;
  const pm = new THREE.ShaderMaterial({
    uniforms: { ...U, ...DAY_U, uPx: { value: 400 } },
    transparent: true, depthWrite: false, ...DAYGLOW,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; uniform float uDen; attribute vec2 aS; attribute vec4 aAt; varying vec3 vC; varying float vF;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * mix(0.7, 0.35, aS.y) + aS.x * 40.0) * mix(0.03, 0.6, aS.y);
        p.y += sin(uTime * 0.5 + aS.x * 70.0) * mix(0.0, 0.4, aS.y);
        p.z += cos(uTime * mix(0.6, 0.3, aS.y) + aS.x * 55.0) * mix(0.03, 0.6, aS.y);
        vec3 w = p * aAt.w + vec3(aAt.x, 0.0, aAt.z);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        float tw = 0.62 + 0.38 * sin(uTime * (1.2 + aS.x * 2.2) + aS.x * 80.0);
        vF = exp(-uDen * uDen * d * d * 0.3) * tw * smoothstep(2.0, 9.0, d);
        vC = mix(vec3(1.5, 0.85, 0.32), vec3(0.65, 1.35, 0.7), step(0.8, aS.x) * aS.y);
        gl_PointSize = clamp(3.1 * uPx * projectionMatrix[1][1] / max(d, 1.0), 2.0, uPx * 0.05);
      }`,
    fragmentShader: `varying vec3 vC; varying float vF; uniform float uDay;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float k = exp(-r * r * 5.0) * 0.45 + (1.0 - smoothstep(0.1, 0.32, r)) * 1.5;
        // De día, lamparitas de color y no puntos blancos.
        float da = min(k, 1.0) * 0.75;
        gl_FragColor = vec4(mix(vC * k, vC * 0.62 * da, uDay) * vF, da * vF * uDay) * (1.0 - smoothstep(0.8, 1.0, r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(pg, pm);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  pts.visible = false;
  pts.userData.noSnow = true;
  root.add(pts);
  const o = new THREE.Object3D();
  return {
    set(list) {
      let k = 0;
      for (const rg of list.slice(0, 2)) {
        for (const t of giantsOf(rg)) {
          o.position.set(t.x, 0, t.z);
          o.rotation.set(0, t.ry, 0);
          o.scale.setScalar(t.s);
          o.updateMatrix();
          trunk.setMatrixAt(k, o.matrix);
          crown.setMatrixAt(k, o.matrix);
          at.setXYZW(k, t.x, 0, t.z, t.s);
          k++;
        }
      }
      trunk.count = crown.count = pg.instanceCount = k;
      trunk.visible = crown.visible = pts.visible = k > 0;
      trunk.instanceMatrix.needsUpdate = crown.instanceMatrix.needsUpdate = at.needsUpdate = true;
    },
    size(h) { pm.uniforms.uPx.value = h * 0.5; },
  };
}

// ---------------------------------------------------------------- arcos de hielo
const ARCH_N = 6;
export function archesOf(r) {
  const a = r.seed * Math.PI * 2;
  return Array.from({ length: ARCH_N }, (_, i) => {
    const u = i - (ARCH_N - 1) / 2;
    const bend = Math.sin(u * 0.9 + r.seed * 9) * 26;
    const x = r.x + Math.sin(a) * u * 62 + Math.cos(a) * bend;
    const z = r.z + Math.cos(a) * u * 62 - Math.sin(a) * bend;
    return { x, z, R: 25 + ((i * 5) % 3) * 6 + r.seed * 4, yaw: a + Math.cos(u * 0.9 + r.seed * 9) * 0.38, hue: i / ARCH_N };
  });
}
function createArches(root, U, tier) {
  const rich = tier.grass >= 18000;
  const g = new THREE.TorusGeometry(1, 0.13, rich ? 12 : 8, rich ? 56 : 30, Math.PI);
  {
    // Hielo tallado por el viento: más ancho abajo, con facetas y puntas.
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const a = Math.atan2(v.y, v.x);
      const foot = 1 - Math.sin(a);
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const k = 1 + foot * foot * 1.1 + 0.16 * Math.sin(a * 23 + Math.sin(v.z * 30) * 2) + 0.12 * Math.sin(a * 9 + 2);
      p.setXYZ(i, cx + (v.x - cx) * k, (cy + (v.y - cy) * k) * 1.12 - 0.04, v.z * k * 1.25);
    }
  }
  const geo = g;
  geo.computeVertexNormals();
  geo.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(ARCH_N * 2), 1));
  const mat = new THREE.ShaderMaterial({
    defines: green(),
    uniforms: { ...U },
    vertexShader: /* glsl */ `attribute float aHue; varying float vH; varying vec3 vN; varying vec3 vW; varying vec3 vP;
      void main(){ vH = aHue; vP = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; varying float vH; varying vec3 vN; varying vec3 vW; varying vec3 vP;
      ${HAZE}${NOISE}
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float a = atan(vP.y, vP.x);
        // Tallado por el viento: ondas y golpes de cincel (la normal se quiebra, la forma sigue suave).
        vec2 ic = vec2(a * 16.0, vP.z * 17.0 + length(vP.xy) * 13.0);
        n = normalize(n + vec3(wn(ic) - 0.5, wn(ic * 1.7 + 5.0) - 0.5, wn(ic * 2.6 + 11.0) - 0.5) * 0.75);
        float fr = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.0);
        float v = wn(vec2(a * 9.0, vP.z * 14.0) + vH * 30.0);
        vec3 c = mix(vec3(0.05, 0.16, 0.27), vec3(0.2, 0.42, 0.56), v) * (0.35 + 0.9 * max(dot(n, uMoon), 0.0));
        c = dayLit(c);
        // Adentro del hielo corre la luz de la aurora, de un pie al otro.
        float run = 0.5 + 0.5 * sin(a * 5.0 - uTime * 0.8 + vH * 20.0);
        vec3 au = mix(vec3(0.08, 0.95, 0.6), vec3(0.55, 0.3, 1.05), 0.5 + 0.5 * sin(a * 2.0 + vH * 6.28 + uTime * 0.2));
        c += au * (0.14 + 0.5 * run * run * smoothstep(0.35, 0.75, v)) * (0.4 + 0.6 * fr);
        c += vec3(0.6, 0.8, 1.0) * fr * 0.32;
        float snow = smoothstep(0.35, 0.8, n.y + (v - 0.5) * 0.5) * (1.0 - smoothstep(-0.4, 0.1, 0.0 - n.y));
        c = mix(c, dayLit(vec3(0.5, 0.57, 0.8)), snow * 0.85);
        c += vec3(1.0, 1.15, 1.3) * step(0.988, wh(floor(vW * 3.2).xz + floor(vW.y * 3.2) * 7.0)) * (0.5 + 0.5 * sin(uTime * 3.0 + v * 80.0)) * 0.8;
        #ifdef GREEN
        {
          // De cempasúchil: pompones de verdad, desparejos y apretados (celdas al azar), cada uno redondeado por la luz y con sus
          // vueltas de pétalos; entre medio asoman las hojas.
          vec2 pq = vec2(a * 38.0, atan(vP.z, length(vP.xy) - 1.0 + 1e-4) * 5.6);
          vec2 b0 = floor(pq), bo = vec2(0.0), bi = vec2(0.0);
          float bd = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 id = b0 + g;
            vec2 o = g + vec2(wh(id + 3.0), wh(id + 41.0)) * 0.7 + 0.15 - fract(pq);
            float q = dot(o, o);
            if (q < bd) { bd = q; bo = o; bi = id; }
          }
          float pr = sqrt(bd);
          float tone = wh(bi + 7.0);
          float far = smoothstep(120.0, 420.0, length(vW - cameraPosition)); // de lejos no se distinguen: color parejo
          vec3 side = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-4);
          vec3 pn = normalize(n - (side * bo.x + cross(side, n) * bo.y) * 1.5);
          float ptl = 0.5 + 0.5 * sin(atan(bo.y, bo.x + 1e-4) * 11.0 + tone * 20.0 + pr * 9.0);
          float rings = 0.5 + 0.5 * sin(pr * 30.0 + ptl * 1.6);
          vec3 fl = mix(vec3(0.86, 0.2, 0.0), vec3(1.0, 0.44, 0.02), tone) * (0.62 + 0.38 * mix(rings, 0.6, far));
          fl = mix(fl, vec3(0.42, 0.07, 0.0), (1.0 - smoothstep(0.0, 0.13, pr)) * 0.7 * (1.0 - far));
          float gap = smoothstep(0.5, 0.68, pr + 0.06 * ptl) * (1.0 - far);
          fl = mix(fl, vec3(0.03, 0.1, 0.025) * (0.6 + 0.8 * v), gap);
          // En el pie, ramas verdes que suben entre las flores.
          float lv = (1.0 - smoothstep(0.02, 0.32, sin(a))) * smoothstep(0.35, 0.6, wn(vec2(a * 30.0, vP.z * 40.0) + 3.0));
          fl = mix(fl, vec3(0.05, 0.15, 0.04) * (0.6 + 0.8 * v), lv * 0.9);
          pn = normalize(mix(pn, n, far));
          c = dayLit(fl * (0.3 + 0.62 * max(dot(pn, uMoon), 0.0) + 0.24 * max(dot(pn, vec3(0.78, 0.28, 0.56)), 0.0) + 0.14 * max(pn.y, 0.0)));
          c += vec3(1.0, 0.42, 0.08) * run * run * (0.03 + 0.2 * (1.0 - uDay)) * (1.0 - gap) * (1.0 - lv);
        }
        #endif
        gl_FragColor = vec4(wHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.InstancedMesh(geo, mat, ARCH_N * 2);
  m.count = 0;
  m.visible = false;
  m.frustumCulled = false;
  m.name = 'arcos-de-hielo';
  m.userData.noSnow = true;
  root.add(m);
  const o = new THREE.Object3D();
  let live = [];
  const last = new THREE.Vector3(NaN, 0, 0);
  return {
    set(list) {
      live = list.slice(0, 2).flatMap((r) => archesOf(r));
      live.forEach((a, i) => {
        o.position.set(a.x, 0, a.z);
        o.rotation.set(0, a.yaw, 0);
        o.scale.setScalar(a.R);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        geo.attributes.aHue.setX(i, a.hue);
      });
      m.count = live.length;
      m.visible = live.length > 0;
      m.instanceMatrix.needsUpdate = true;
      geo.attributes.aHue.needsUpdate = true;
    },
    // ¿Pasó por adentro de un arco desde el cuadro anterior?
    crossed(p) {
      let hit = null;
      if (Number.isFinite(last.x) && last.distanceToSquared(p) < 400) {
        for (const a of live) {
          const nx = Math.sin(a.yaw);
          const nz = Math.cos(a.yaw);
          const d0 = (last.x - a.x) * nx + (last.z - a.z) * nz;
          const d1 = (p.x - a.x) * nx + (p.z - a.z) * nz;
          if (d0 * d1 > 0) continue;
          const side = (p.x - a.x) * nz - (p.z - a.z) * nx;
          if (Math.hypot(side, p.y / 1.12) < a.R * 0.88) hit = a;
        }
      }
      last.copy(p);
      return hit;
    },
  };
}

// ---------------------------------------------------------------- nubes entre los picos
const CLOUD_TILE = 980;
function createClouds(root, U, tier) {
  const N = tier.grass >= 18000 ? 74 : 30;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rand(616);
  const A = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) A.set([r() * CLOUD_TILE, 52 + r() * 86, r() * CLOUD_TILE, r()], i * 4);
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(A, 4));
  g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uK: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; attribute vec4 aC; varying vec2 vQ; varying float vS; varying float vF; varying vec3 vW;
      void main(){
        vQ = position.xy; vS = aC.w;
        vec3 c = aC.xyz; c.x += uTime * (1.2 + aC.w);
        // Se repiten alrededor de la cámara (al borde ya no se ven).
        c.xz = cameraPosition.xz + mod(c.xz - cameraPosition.xz + ${(CLOUD_TILE / 2).toFixed(1)}, ${CLOUD_TILE.toFixed(1)}) - ${(CLOUD_TILE / 2).toFixed(1)};
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        float S = 46.0 + aC.w * 58.0;
        vec3 w = c + right * position.x * S + vec3(0.0, 1.0, 0.0) * position.y * S * 0.34;
        vW = w;
        float d = distance(c, cameraPosition);
        vF = smoothstep(38.0, 120.0, d) * (1.0 - smoothstep(340.0, 480.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uK; varying vec2 vQ; varying float vS; varying float vF; varying vec3 vW;
      ${HAZE}${NOISE}
      void main(){
        float n = wn(vQ * vec2(2.4, 1.5) + vS * 30.0 + uTime * 0.02) * 0.6 + wn(vQ * vec2(6.0, 3.6) + vS * 70.0 - uTime * 0.03) * 0.28 + wn(vQ * 13.0 + vS * 9.0) * 0.12;
        float b = 1.0 - length(vQ * vec2(1.0, 1.15 + 0.5 * step(vQ.y, 0.0)));
        float a = smoothstep(0.12, 0.62, b * 0.95 + (n - 0.5) * 0.95) * smoothstep(0.0, 0.3, b);
        vec3 c = mix(vec3(0.13, 0.15, 0.3), vec3(0.5, 0.56, 0.8), smoothstep(-0.35, 0.75, vQ.y + (n - 0.5) * 1.1));
        c += vec3(0.02, 0.1, 0.08) * n * (1.0 - uDay);
        c = dayLit(c);
        a *= 0.62 * vF * uK;
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(c, uFog, 0.25), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 5;
  m.visible = false;
  m.name = 'nubes-del-vuelo';
  m.userData.noSnow = true;
  root.add(m);
  return {
    update(camY) {
      const k = THREE.MathUtils.smoothstep(camY, 12, 34);
      mat.uniforms.uK.value = k;
      m.visible = k > 0.01;
    },
  };
}

// ---------------------------------------------------------------- tu mascota hecha de estrellas
// Grande como una montaña, galopa por el cielo al costado del trineo, te mira y después salta y se vuelve estrellas.
// Es el mismo esqueleto y la misma forma que su espíritu del jardín (petRig.js): se la reconoce.
const STAR_S = 58;
function starMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uO: { value: 0 }, uBurst: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 color; varying vec3 vCol;
      uniform float uBurst; varying vec3 vNn; varying vec3 vVv; varying vec3 vP;
      void main(){
        vCol = color;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        transformed += normal * uBurst * 0.12;
        #include <skinning_vertex>
        #include <project_vertex>
        vNn = transformedNormal; vVv = -mvPosition.xyz; vP = position;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uO; uniform float uBurst; varying vec3 vNn; varying vec3 vVv; varying vec3 vP; varying vec3 vCol;
      vec3 h33(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
      float stars(vec3 p, float s){
        vec3 q = p * s; vec3 i = floor(q); vec3 h = h33(i);
        float d = length(fract(q) - 0.25 - h * 0.5);
        return step(0.45, h.x) * (1.0 - smoothstep(0.03, 0.17, d)) * (0.55 + 0.45 * sin(uTime * (1.0 + h.y * 3.0) + h.z * 40.0));
      }
      void main(){
        float ndv = clamp(dot(normalize(vNn), normalize(vVv)), 0.0, 1.0);
        float rim = (1.0 - ndv) * (1.0 - ndv);
        float neb = 0.5 + 0.5 * sin(vP.z * 7.0 + sin(vP.y * 9.0 + uTime * 0.3) * 1.6 + uTime * 0.25);
        // Un pedacito de cielo con su forma y los colores de su pelo, apenas; adentro, estrellas y más estrellas.
        vec3 c = mix(vec3(0.06, 0.15, 0.42), vec3(0.2, 0.11, 0.44), neb) * 0.42 * (0.35 + 1.1 * vCol);
        c += mix(vec3(0.3, 0.5, 0.95), vec3(0.95, 0.7, 0.42), smoothstep(0.1, 0.6, vP.y)) * (rim * 0.2 + 0.035);
        c += vec3(1.7, 1.55, 1.25) * stars(vP, 21.0) * 1.5 + vec3(0.9, 1.1, 1.7) * stars(vP + 3.1, 38.0) * 1.0 + vec3(1.3, 1.1, 0.8) * stars(vP + 7.7, 64.0) * 0.6;
        c *= uO * (1.0 - uBurst) + uO * uBurst * stars(vP, 26.0) * 2.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
function createStarPet(root) {
  let pet = null;
  let id = null;
  let s = 1;
  const mat = starMaterial();
  // Primero sólo la profundidad: así se ve la silueta de afuera y no las partes que se encajan por adentro.
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
  mat.userData.u = { uPulse: { value: 0 }, uInner: { value: 0 }, uRim: { value: new THREE.Color() } }; // lo que el animador del espíritu espera tocar
  const pos = new THREE.Vector3();
  const want = new THREE.Vector3();
  const look = new THREE.Vector3();
  let t = -1; // -1: no está
  let side = 1;
  let yaw = 0;
  const DUR = 27;
  return {
    aspect: 1.6,
    get on() { return t >= 0; },
    get t() { return t; },
    get group() { return pet?.group; },
    // La arma (o cambia de mascota). Devuelve el grupo para precompilarlo antes de que aparezca.
    prepare(m) {
      if (!m || (pet && id === m.id)) return pet?.group ?? null;
      if (pet) { root.remove(pet.group); pet.dispose?.(); }
      id = m.id;
      const L = lookFor(m);
      s = L.size;
      pet = createPet(L);
      pet.setFur?.(false);
      pet.group.traverse((o) => {
        if (o.isSprite || o.isLine || o.isPoints) { o.visible = false; return; }
        if (!o.isMesh) return;
        if (o.isSkinnedMesh) { o.material = mat; o.frustumCulled = false; o.userData.noSnow = true; } else o.visible = false;
      });
      const pre = new THREE.SkinnedMesh(pet.mesh.geometry, depth);
      pre.bind(pet.mesh.skeleton, pet.mesh.bindMatrix);
      pre.frustumCulled = false;
      pre.renderOrder = 7.5;
      pre.userData.noSnow = true;
      pet.mesh.renderOrder = 8;
      pet.mesh.parent.add(pre);
      pet.group.scale.setScalar(STAR_S);
      pet.group.visible = false;
      root.add(pet.group);
      return pet.group;
    },
    start(ride) {
      if (!pet || t >= 0) return false;
      t = 0;
      side = Math.random() < 0.5 ? -1 : 1;
      yaw = ride.yaw;
      this.place(ride, pos);
      pos.y -= 40;
      pet.group.visible = true;
      return true;
    },
    // Adelante y al costado, un poco más abajo que vos: se lo ve entero corriendo contra las montañas.
    place(ride, out) {
      const y = ride.rig.position;
      // En el celular parado la pantalla es angosta: va casi adelante y más arriba que el trineo.
      const tall = this.aspect < 0.8;
      const h = ride.yaw + side * (tall ? 0.13 : 0.62);
      const D = tall ? 150 : 128;
      out.set(y.x + Math.sin(h) * D, Math.max(6, y.y + (tall ? 14 : -20)), y.z + Math.cos(h) * D);
      out.y = Math.max(out.y, terrainHeight(out.x, out.z) + 4);
      return out;
    },
    update(dt, ride) {
      if (t < 0 || !pet) return;
      t += dt;
      const end = !ride || ride.mode === 'home' || ride.mode === 'parked';
      if (end && t < DUR - 3) t = DUR - 3;
      if (t > DUR) { t = -1; pet.group.visible = false; return; }
      const out = Math.max(0, (t - (DUR - 3)) / 3);
      if (ride && !end) {
        this.place(ride, want);
        pos.lerp(want, Math.min(1, dt * 1.6));
        const dy = Math.atan2(Math.sin(ride.yaw - yaw), Math.cos(ride.yaw - yaw));
        yaw += dy * Math.min(1, dt * 1.4);
        look.copy(ride.rig.position);
      } else pos.addScaledVector(want.set(Math.sin(yaw), 0.4, Math.cos(yaw)), dt * 20);
      if (out > 0) pos.y += dt * 34 * out;
      pet.group.position.copy(pos);
      pet.group.rotation.y = yaw;
      mat.uniforms.uO.value = 1.35 * Math.min(1, t / 3.5) * (1 - out);
      mat.uniforms.uBurst.value = out;
      // Galope largo y tranquilo: con ese tamaño, si fuera al ritmo de siempre parecería apurado.
      const gaze = t > 6 && t < 15 ? look : null;
      pet.anim.update(dt * 0.55, { speed: 3.3 * s, turn: 0, look: gaze, excite: 0.9, want: {}, wag: 1, bank: 0 });
    },
  };
}

// ---------------------------------------------------------------- las luces de los pueblos lejanos
// Una lucecita por casa hasta ~700 m (las casas de verdad se arman recién a ~118 m): desde el aire se ve dónde vive gente.
// Se calcula de a poco (unas celdas por cuadro) para que no se note.
function createTownLights(root, U, cellHouses, ring, tier) {
  const CELL = 32;
  const R = tier.grass >= 18000 ? 21 : 15;
  const cap = tier.grass >= 18000 ? 1500 : 700;
  const g = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const S = new THREE.BufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', P);
  g.setAttribute('aS', S);
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...DAY_U, uPx: { value: 400 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; uniform float uDen; uniform float uDay; attribute float aS; varying float vA; varying vec3 vC;
      void main(){
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        float f = exp(-uDen * uDen * d * d * 0.42);
        vA = f * smoothstep(75.0, 130.0, d) * (1.0 - smoothstep(560.0, 680.0, d)) * (0.82 + 0.18 * sin(uTime * (0.7 + aS) + aS * 60.0)) * (1.0 - 0.94 * uDay); // de día las ventanas no se ven de lejos
        vC = mix(vec3(1.6, 0.86, 0.34), vec3(1.5, 1.05, 0.6), aS);
        gl_PointSize = clamp(5.2 * uPx * projectionMatrix[1][1] / max(d, 1.0), 4.0, uPx * 0.045);
      }`,
    fragmentShader: `varying float vA; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
        float k = exp(-r * r * 6.0) * 0.4 + (1.0 - smoothstep(0.08, 0.3, r)) * 1.3;
        gl_FragColor = vec4(vC * k * vA * (1.0 - smoothstep(0.8, 1.0, r)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.name = 'luces-de-pueblos';
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  pts.userData.noSnow = true;
  root.add(pts);
  let cx = Infinity;
  let cz = Infinity;
  let job = null;
  const side = R * 2 + 1;
  return {
    size(h) { mat.uniforms.uPx.value = h * 0.5; },
    get count() { return g.drawRange.count; },
    update(cam) {
      if (!cellHouses) return;
      const ix = Math.floor(cam.x / CELL);
      const iz = Math.floor(cam.z / CELL);
      if (!job && Math.hypot(ix - cx, iz - cz) >= 3) { cx = ix; cz = iz; job = { k: 0, out: ring.slice() }; }
      if (!job) return;
      const t0 = performance.now();
      while (job.k < side * side) {
        const a = (job.k % side) - R;
        const b = Math.floor(job.k / side) - R;
        job.k++;
        if (a * a + b * b > R * R) continue;
        for (const hs of cellHouses(cx + a, cz + b)) job.out.push(hs);
        if (performance.now() - t0 > 1.2) return;
      }
      let n = 0;
      for (const hs of job.out) {
        if (n >= cap) break;
        P.setXYZ(n, hs.x, 2.4, hs.z);
        S.setX(n++, (hs.h % 997) / 997);
      }
      g.setDrawRange(0, n);
      P.needsUpdate = S.needsUpdate = true;
      job = null;
    },
  };
}

// ---------------------------------------------------------------- estelas de estrellas
// Por todo el mundo hay arcos de siete estrellas sueltas. Juntar las siete te da un envión (sleighride.js: `push`).
const SCELL = 230;
const TRAIL_N = 7;
function starTrail(i, j) {
  if (rhash(i, j, 501) > 0.62) return null;
  const x = (i + 0.25 + rhash(i, j, 502) * 0.5) * SCELL;
  const z = (j + 0.25 + rhash(i, j, 503) * 0.5) * SCELL;
  if (Math.hypot(x, z) < 190) return null;
  const a = rhash(i, j, 504) * Math.PI * 2;
  const bend = (rhash(i, j, 505) - 0.5) * 0.22;
  const y0 = 16 + rhash(i, j, 506) * 52;
  const out = [];
  let px = x;
  let pz = z;
  for (let k = 0; k < TRAIL_N; k++) {
    const h = a + bend * k;
    px += Math.sin(h) * 13;
    pz += Math.cos(h) * 13;
    const y = Math.max(y0 + Math.sin((k / (TRAIL_N - 1)) * Math.PI) * 9, terrainHeight(px, pz) + 12);
    out.push(new THREE.Vector3(px, y, pz));
  }
  return { key: `${i},${j}`, pts: out, got: new Array(TRAIL_N).fill(0), n: 0 };
}
function createStarTrails(root, U) {
  const cap = 26 * TRAIL_N;
  const g = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const S = new THREE.BufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage); // fase y cuándo se juntó
  g.setAttribute('position', P);
  g.setAttribute('aS', S);
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...DAY_U, uPx: { value: 400 } },
    transparent: true, depthWrite: false, ...DAYGLOW,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; attribute vec2 aS; varying float vA; varying float vT;
      void main(){
        float got = aS.y > 0.0 ? clamp((uTime - aS.y) * 2.2, 0.0, 1.0) : 0.0;
        vec3 p = position; p.y += sin(uTime * 1.6 + aS.x * 6.0) * 0.35 + got * 2.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vA = (1.0 - got) * (1.0 - smoothstep(280.0, 420.0, d));
        vT = uTime * 1.3 + aS.x * 3.0;
        gl_PointSize = clamp((6.4 + got * 9.0) * uPx * projectionMatrix[1][1] / max(d, 1.0), 5.0, uPx * 0.32);
      }`,
    fragmentShader: /* glsl */ `varying float vA; varying float vT; uniform float uDay;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * 2.0; q.y = -q.y;
        float r = length(q);
        // Una estrella gordita de cinco puntas que gira (se angosta y se ensancha).
        vec2 p = q / vec2(0.35 + 0.65 * abs(cos(vT)), 1.0);
        float a = atan(p.x, p.y + 1e-5);
        float k = abs(mod(a * 5.0 / 6.28318 + 0.5, 1.0) - 0.5) * 2.0;
        float edge = mix(0.46, 0.24, k);
        float body = 1.0 - smoothstep(edge - 0.05, edge, length(p));
        vec3 c = vec3(1.5, 1.0, 0.36) * exp(-r * r * 4.5) * 0.4 + mix(vec3(1.7, 1.05, 0.32), vec3(2.1, 1.75, 1.0), 1.0 - length(p) * 2.0) * body;
        // De noche suma luz; de día taparía el cielo de blanco, así que ahí es una estrella dorada de verdad.
        float halo = exp(-r * r * 4.5) * 0.28;
        vec3 dayC = mix(vec3(0.95, 0.5, 0.06), vec3(1.0, 0.82, 0.36), clamp(1.0 - length(p) * 2.2, 0.0, 1.0));
        float da = max(body, halo);
        c = mix(c, dayC * da, uDay);
        float ed = vA * (1.0 - smoothstep(0.85, 1.0, r));
        gl_FragColor = vec4(c * ed, da * ed * uDay);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.name = 'estelas-de-estrellas';
  pts.frustumCulled = false;
  pts.renderOrder = 7;
  pts.visible = false;
  pts.userData.noSnow = true;
  root.add(pts);
  const trails = new Map();
  let live = [];
  const built = new THREE.Vector3(1e9, 0, 1e9);
  function draw() {
    let n = 0;
    for (const t of live) for (let k = 0; k < TRAIL_N && n < cap; k++) { P.setXYZ(n, t.pts[k].x, t.pts[k].y, t.pts[k].z); S.setXY(n++, k * 0.7, t.got[k]); }
    g.setDrawRange(0, n);
    P.needsUpdate = S.needsUpdate = true;
  }
  return {
    get live() { return live; },
    size(h) { mat.uniforms.uPx.value = h * 0.5; },
    reset() { trails.clear(); built.set(1e9, 0, 1e9); },
    // `who`: el trineo volando (o null). Devuelve lo que se juntó en este cuadro.
    update(who) {
      pts.visible = !!who;
      if (!who) return null;
      if (Math.hypot(who.x - built.x, who.z - built.z) > 50) {
        built.copy(who);
        live = [];
        const c = Math.ceil(430 / SCELL);
        for (let i = Math.floor(who.x / SCELL) - c; i <= Math.floor(who.x / SCELL) + c; i++) {
          for (let j = Math.floor(who.z / SCELL) - c; j <= Math.floor(who.z / SCELL) + c; j++) {
            const key = `${i},${j}`;
            if (!trails.has(key)) trails.set(key, starTrail(i, j));
            const t = trails.get(key);
            if (t) live.push(t);
          }
        }
        live.sort((a, b) => a.pts[3].distanceToSquared(who) - b.pts[3].distanceToSquared(who));
        draw();
      }
      for (const t of live) {
        if (t.n >= TRAIL_N || Math.abs(t.pts[3].x - who.x) > 70 || Math.abs(t.pts[3].z - who.z) > 70) continue;
        for (let k = 0; k < TRAIL_N; k++) {
          if (t.got[k] || t.pts[k].distanceToSquared(who) > 42) continue;
          t.got[k] = uTime.value || 1e-3;
          t.n++;
          draw();
          return { n: t.n, all: t.n === TRAIL_N, p: t.pts[k] };
        }
      }
      return null;
    },
  };
}

// ---------------------------------------------------------------- la manada
// Renos salvajes que corren por la nieve. Si volás cerca del suelo, corren con vos; si estás a pie, pastan, y cuando
// te acercás se quedan quietos, te miran y se dejan acariciar (no se los atraviesa). Dejan sus pezuñas marcadas. Todos con cuatro dibujos (cuerpo, cabeza y dos clases de patas).
function createHerd(root, kit, mats, hips, pivot, tier, colliders, print) {
  if (!kit?.reindeer_trunk || !kit.reindeer_leg_f || !mats) return null;
  const N = tier.grass >= 18000 ? 16 : 8;
  // (La esfera que los encierra a todos se mueve con ellos: si la manada no entra en la pantalla, no se dibuja.)
  const ball = new THREE.Sphere(new THREE.Vector3(), 46);
  const im = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.boundingSphere = ball; o.userData.noSnow = true; o.name = 'manada'; root.add(o); return o; };
  const trunk = im(kit.reindeer_trunk, mats.body, N);
  const head = im(kit.reindeer_head, mats.head, N);
  const leg = (k) => {
    const g = kit[`reindeer_leg_${k}`].clone();
    g.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage));
    return im(g, bendingLeg(mats.body, k), N * 2);
  };
  const lf = leg('f');
  const lb = leg('b');
  const all = [trunk, head, lf, lb];
  // De lejos (casi siempre) van en su versión liviana: a más de 40 m no se distingue.
  const near3 = all.map((m) => m.geometry);
  const far3 = near3.map((g) => farGeometry(g, 0.05));
  let light = false;
  const setLight = (v) => { if (v !== light) { light = v; all.forEach((m, i) => { m.geometry = (v ? far3 : near3)[i]; }); } };
  const r = rand(97);
  const deer = Array.from({ length: N }, (_, i) => ({
    ox: (r() - 0.5) * 24, oz: -i * 2.1 + (r() - 0.5) * 5, ph: r(), s: 0.92 + r() * 0.3, y: 0, w: r() * 10,
    x: 0, z: 0, look: 0, nod: 0, shake: 0, on: 15,
  }));
  const c = { x: 0, z: 0, yaw: 0, v: 0, on: false, p: 0, wt: 0, calm: 0 };
  // Los que se pueden tocar: el cuerpo y la cabeza. Como se mueven, la esfera que descarta los toques va a mano.
  for (const m of [trunk, head]) m.userData.kind = 'herd';
  // Los tres más cercanos te frenan (los demás están lejos: no hace falta).
  const solid = [0, 1, 2].map(() => ({ x: 1e6, z: 1e6, r: 0.55, ground: true, low: true }));
  colliders?.circles.push(...solid);
  const off = () => { for (const m of all) m.visible = false; ball.center.x = 1e6; for (const k of solid) k.x = 1e6; };
  const O = new THREE.Object3D();
  const H = new THREE.Object3D();
  const M = new THREE.Matrix4();
  const P0 = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  const mix = {};
  const leg3 = [0, 0, 0];
  const free = (x, z) => terrainHeight(x, z) < 0 && !lakeNear(x, z, 6) && !mirrorNear(x, z, 6) && Math.hypot(x, z) > 135 && !inGuard(x, z, 34); // (al claro de Fausto no entran: taparían la ofrenda)
  for (const m of all) m.visible = false;
  return {
    herd: c,
    pickables: [trunk, head],
    // Tocar uno: sacude la cabeza y la manada te espera un rato.
    poke(i) { const q = deer[i]; if (!q) return null; q.shake = 0.9; c.calm = 14; return q; },
    // El que quedó más cerca del dedo (en pantalla, `ndc`), con un margen: de lejos son finitos y se les erra.
    under(ndc, camera, margin, aspect) {
      if (!c.on || !trunk.visible) return -1;
      let best = -1;
      let bd = margin;
      deer.forEach((q, i) => {
        for (const h of [0.7, 1.15, 1.65]) {
          H.position.set(q.x, q.y + h * q.s, q.z).project(camera);
          if (H.position.z > 1) return;
          const d = Math.hypot((H.position.x - ndc.x) * aspect, H.position.y - ndc.y);
          if (d < bd) { bd = d; best = i; }
        }
      });
      return best;
    },
    nearest(p, R) {
      if (!c.on) return null;
      let best = null;
      let bd = R;
      deer.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = { x: q.x, z: q.z, d, poke: () => this.poke(i) }; } });
      return best;
    },
    update(dt, t, who, ride) {
      const flying = !!ride;
      const d = Math.hypot(c.x - who.x, c.z - who.z);
      if (!c.on || d > 380) {
        // Aparecen lejos, en la bruma, adelante de donde vas.
        const a = flying ? ride.yaw + (Math.random() - 0.5) * 0.9 : Math.random() * 6.28;
        const R = flying ? 230 + Math.random() * 60 : 150 + Math.random() * 60;
        const x = who.x + Math.sin(a) * R;
        const z = who.z + Math.cos(a) * R;
        c.on = free(x, z);
        if (!c.on) { off(); return; }
        c.x = x;
        c.z = z;
        c.yaw = flying ? ride.yaw + (Math.random() - 0.5) * 0.5 : Math.random() * 6.28;
      }
      for (const m of all) m.visible = true;
      // Corren al lado del trineo si pasás bajo y cerca; si no, van al trotecito.
      const near = flying && d < 150;
      // A pie: si llegás hasta ellos (o tocaste a uno), paran y te esperan.
      c.calm = Math.max(0, c.calm - dt);
      let nd = 1e9;
      for (const q of deer) nd = Math.min(nd, Math.hypot(q.x - who.x, q.z - who.z));
      setLight(nd > (light ? 40 : 46) || (flying && who.y > 40));
      const still = !flying && (c.calm > 0 || nd < 11);
      const want = near ? Math.min(19, ride.speed * 0.94) : flying ? 7 : still ? 0 : 0.9;
      c.v += (want - c.v) * Math.min(1, dt * (still ? 2.6 : 0.9));
      if (still && c.v < 0.03) c.v = 0;
      c.wt += dt * Math.min(1, c.v / 0.5); // parados no se corren de lugar
      let turn = 0;
      if (near) turn = Math.atan2(Math.sin(ride.yaw - c.yaw), Math.cos(ride.yaw - c.yaw)) * 0.5;
      // Esquivan montañas, lagos y el jardín.
      for (const L of [16, 34]) {
        if (free(c.x + Math.sin(c.yaw) * L, c.z + Math.cos(c.yaw) * L)) continue;
        const l = free(c.x + Math.sin(c.yaw + 0.7) * L, c.z + Math.cos(c.yaw + 0.7) * L);
        turn = l ? 1.5 : -1.5;
        break;
      }
      c.yaw += turn * dt * Math.min(1, c.v / 0.4);
      c.x += Math.sin(c.yaw) * c.v * dt;
      c.z += Math.cos(c.yaw) * c.v * dt;
      const run = Math.min(1, c.v / 9);
      gaitMix(c.v, mix);
      const G = mix.gallop;
      c.p = (c.p + (dt * c.v) / mix.cycle) % 1;
      const cs = Math.cos(c.yaw);
      const sn = Math.sin(c.yaw);
      const amp = Math.min(1, c.v / 0.45);
      deer.forEach((q, i) => {
        const ox = q.ox + Math.sin(c.wt * 0.21 + q.w) * 3;
        const oz = q.oz + 16 + Math.sin(c.wt * 0.17 + q.w * 2) * 4;
        const x = c.x + ox * cs + oz * sn;
        const z = c.z - ox * sn + oz * cs;
        q.x = x;
        q.z = z;
        const g = Math.max(0, terrainHeight(x, z));
        q.y += (g - q.y) * Math.min(1, dt * 5);
        const p = c.p + q.ph;
        const w = p * Math.PI * 2;
        O.position.set(x, q.y + (Math.max(0, Math.sin(w)) * 0.16 * G + Math.abs(Math.cos(w)) * 0.03 * mix.trot) * q.s, z);
        O.rotation.set(Math.cos(w) * 0.09 * G, c.yaw + Math.sin(c.wt * 0.3 + q.w) * 0.12, 0, 'YXZ');
        O.scale.setScalar(q.s);
        O.updateMatrix();
        trunk.setMatrixAt(i, O.matrix);
        H.position.copy(pivot);
        // La cabeza: galopando acompaña; si estás cerca te sigue con la mirada; si no, pasta de a ratos.
        const pd = flying ? 99 : Math.hypot(who.x - x, who.z - z);
        const sees = pd < 9;
        let ang = sees ? Math.atan2(who.x - x, who.z - z) - O.rotation.y : 0;
        ang = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(ang), Math.cos(ang))));
        const k = Math.min(1, dt * 2.6);
        q.look += (ang - q.look) * k;
        q.nod += ((sees ? -0.08 : Math.sin(t * 0.21 + q.w) > 0.3 && c.v < 1.4 ? 1.1 : 0.05) - q.nod) * k;
        q.shake = Math.max(0, q.shake - dt);
        const sh = Math.sin(q.shake * 38) * q.shake * 0.5;
        if (run > 0.3) H.rotation.set(-0.2 + Math.sin(w - 0.5) * 0.12, 0, 0);
        else H.rotation.set(q.nod + Math.sin(w * 2) * 0.05 * amp, q.look + sh, sh * 0.6, 'YXZ');
        H.updateMatrix();
        M.copy(H.matrix).multiply(P0).premultiply(O.matrix);
        head.setMatrixAt(i, M);
        for (const [mesh, k, at] of [[lf, 'f', 0], [lb, 'b', 2]]) {
          const bend = mesh.geometry.attributes.aBend;
          for (let e = 0; e < 2; e++) {
            const h = hips[k];
            legPose(leg3, at + e, p, mix, amp);
            H.position.set((e ? 1 : -1) * h[0], h[1], h[2]);
            H.rotation.set(leg3[0], 0, 0, 'YXZ');
            // La pezuña que se apoya deja su marca (si andás cerca).
            const bit = 1 << (at + e);
            const down = planted(at + e, p, mix);
            if (down && !(q.on & bit) && amp > 0.4 && print && q.y < 0.05 && Math.hypot(x - who.x, z - who.z) < 30) {
              const lx = (e ? 1 : -1) * h[0] * q.s;
              const lz = (h[2] + 0.2) * q.s;
              print(x + lx * cs + lz * sn, z - lx * sn + lz * cs, c.yaw, 0.26 * q.s);
            }
            q.on = down ? q.on | bit : q.on & ~bit;
            H.updateMatrix();
            mesh.setMatrixAt(i * 2 + e, M.multiplyMatrices(O.matrix, H.matrix));
            bend.setXY(i * 2 + e, leg3[1], leg3[2]);
          }
          bend.needsUpdate = true;
        }
      });
      for (const m of all) m.instanceMatrix.needsUpdate = true;
      ball.center.set(c.x + 16 * sn - (N - 1) * 1.05 * sn, 1, c.z + 16 * cs - (N - 1) * 1.05 * cs);
      if (flying) { for (const k of solid) k.x = 1e6; } else {
        const by = [...deer].sort((a, b) => Math.hypot(a.x - who.x, a.z - who.z) - Math.hypot(b.x - who.x, b.z - who.z));
        solid.forEach((k, i) => { k.x = by[i].x; k.z = by[i].z; });
      }
    },
  };
}

// ---------------------------------------------------------------- el jardín, de lejos
// Desde cualquier lado se ve dónde está casa: un resplandor tibio sobre el salón y una columna de luz finita que sube.
function createBeacon(root, U) {
  const g = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...DAY_U },
    transparent: true, depthWrite: false, ...DAYGLOW,
    vertexShader: /* glsl */ `
      varying vec2 vQ; varying float vF;
      void main(){
        vQ = uv;
        vec3 c = vec3(0.0, 0.0, -6.0);
        vec3 to = c - cameraPosition; to.y = 0.0;
        float d = length(to);
        vec3 r = normalize(vec3(-to.z, 0.0, to.x) + vec3(1e-4, 0.0, 0.0));
        vF = smoothstep(95.0, 260.0, d);
        // Con la distancia crece un poco: nunca se pierde.
        float S = 1.0 + d * 0.0011;
        vec3 w = c + r * position.x * 150.0 * S + vec3(0.0, 1.0, 0.0) * (position.y + 0.5 - 0.045) * 330.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uDay; varying vec2 vQ; varying float vF;
      void main(){
        float x = (vQ.x - 0.5) * 2.0;
        float y = vQ.y;
        float dome = exp(-(x * x * 5.0 + (y - 0.045) * (y - 0.045) * 210.0)) * 0.95;
        float beam = exp(-x * x * 900.0 / (0.6 + y * 1.6)) * (1.0 - smoothstep(0.1, 0.95, y)) * smoothstep(0.03, 0.07, y) * (0.3 + 0.05 * sin(uTime * 0.7));
        vec3 c = vec3(1.0, 0.56, 0.24) * dome + vec3(1.0, 0.82, 0.52) * beam;
        // De día, un dorado que tiñe (sumado al cielo claro era una mancha blanca que tapaba el jardín).
        float da = clamp(dome * 0.34 + beam * 1.5, 0.0, 0.6);
        c = mix(c, vec3(1.0, 0.7, 0.3) * da, uDay);
        gl_FragColor = vec4(c, da * uDay) * vF * smoothstep(0.0, 0.12, 1.0 - abs(x));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.name = 'faro-del-jardin';
  m.frustumCulled = false;
  m.renderOrder = 6;
  m.userData.noSnow = true;
  root.add(m);
}

// ---------------------------------------------------------------- todo junto
export function createWonders(root, { tier, fog, moon, colliders, houses, cellHouses, ring, kit, deer, print }) {
  if (houses) houseNear = (x, z) => houses(x, z);
  pineTiles.clear();
  const group = new THREE.Group();
  group.name = 'maravillas';
  root.add(group);
  const U = {
    uTime,
    uFrost,
    uFog: { value: fog ? fog.color : new THREE.Color('#1a2140') },
    uDen: { value: fog ? fog.density : 0.009 },
    uMoon: { value: moon.clone().normalize() },
    ...DAY_U,
  };
  const pines = createPines(group, U, tier);
  const lakes = createLakes(group, U);
  const lanterns = createLanternValley(group, U, tier);
  const giants = createGiants(group, U, tier);
  const arches = createArches(group, U, tier);
  const clouds = createClouds(group, U, tier);
  const starPet = createStarPet(group);
  const towns = createTownLights(group, U, cellHouses, ring || [], tier);
  const trails = createStarTrails(group, U);
  createBeacon(group, U);
  let herd = deer ? createHerd(group, kit, deer.mats, deer.hips, deer.pivot, tier, colliders, print) : null;

  // Choques: troncos de los pinos y de los gigantes al caminar; por arriba de todo, volando.
  colliders.wonderAt = (x, z, body = 0.3) => {
    if (Math.hypot(x, z) < 120) return false;
    if (guardAt(x, z, body)) return true;
    let hit = false;
    pinesAround(x, z, 1.5, (p) => { if (!hit && Math.hypot(p.x - x, p.z - z) < 0.42 + body) hit = true; });
    if (hit) return true;
    const r = regionAt(x, z);
    if (r.type === 'gigantes') for (const g of giantsOf(r)) if (Math.hypot(g.x - x, g.z - z) < g.s * 1.25 + body) return true;
    if (r.type === 'aurora') {
      for (const a of archesOf(r)) for (const k of [-1, 1]) if (Math.hypot(a.x + Math.cos(a.yaw) * a.R * k - x, a.z - Math.sin(a.yaw) * a.R * k - z) < a.R * 0.3 + body) return true;
    }
    return false;
  };
  // `y`: a qué altura venís (los gigantes se pasan por arriba de la copa si venís alto y por abajo si venís bajo).
  colliders.wonderTop = (x, z, y = Infinity) => {
    if (Math.hypot(x, z) < 120) return -Infinity;
    let m = guardTop(x, z, y);
    pinesAround(x, z, 3, (p) => { if (Math.hypot(p.x - x, p.z - z) < 3.4) m = Math.max(m, p.y + p.h + 2.6); });
    const r = regionAt(x, z);
    if (r.type === 'gigantes') {
      for (const g of giantsOf(r)) {
        const q = Math.hypot(g.x - x, g.z - z) / (g.s * CROWN_R);
        if (q < 1 && y > g.s * CROWN_MID) m = Math.max(m, g.s * (6.4 + 3.6 * Math.sqrt(1 - q * q)));
      }
    }
    return m;
  };
  // Volando a fondo (sin que los renos esquiven): ¿contra qué te la diste?
  colliders.wonderHit = (x, z, y) => {
    if (Math.hypot(x, z) < 120) return null;
    let hit = null;
    pinesAround(x, z, 2, (p) => { const q = (y - p.y) / p.h; if (!hit && q < 0.9 && Math.hypot(p.x - x, p.z - z) < 0.7 + (1 - Math.max(0, q)) * 0.9) hit = 'pino'; });
    if (hit) return hit;
    const r = regionAt(x, z);
    if (r.type === 'gigantes') for (const g of giantsOf(r)) if (y < g.s * 6 && Math.hypot(g.x - x, g.z - z) < g.s * 1.1 + 0.8) return 'gigante';
    if (r.type === 'aurora') {
      for (const a of archesOf(r)) {
        const nx = Math.sin(a.yaw);
        const nz = Math.cos(a.yaw);
        const tube = a.R * 0.15 + 0.9;
        if (Math.abs((x - a.x) * nx + (z - a.z) * nz) < tube && Math.abs(Math.hypot((x - a.x) * nz - (z - a.z) * nx, y / 1.12) - a.R) < tube) return 'hielo';
      }
    }
    return null;
  };
  // Techo: la panza de la copa de un gigante, si vas por abajo.
  colliders.wonderCeil = (x, z, y) => {
    const r = Math.hypot(x, z) < 120 ? null : regionAt(x, z);
    let m = Infinity;
    if (r?.type === 'gigantes') for (const g of giantsOf(r)) if (y <= g.s * CROWN_MID && Math.hypot(g.x - x, g.z - z) < g.s * CROWN_R) m = Math.min(m, g.s * 3.2);
    return m;
  };
  // Volando: corre de costado, de a poco y con tiempo, para no llevarse puesto un tronco gigante ni la pared de un arco
  // de hielo (te acomoda para pasar por adentro). `d`: hacia dónde vas (unitario, en el plano).
  colliders.guardPush = guardPush; // a él no se lo choca nunca, ni yendo a fondo
  colliders.wonderPush = (p, d, speed, dt) => {
    let up = 0;
    if (Math.hypot(p.x, p.z) < 120) return up;
    const reach = 26 + speed * 1.6;
    const shift = (sx, sz, need, ahead) => {
      const v = Math.min(22, (need / Math.max(0.25, ahead / Math.max(speed, 6))) * 1.25) * dt;
      p.x += sx * v;
      p.z += sz * v;
    };
    for (const r of regionsNear(p.x, p.z, reach + 190)) {
      if (r.type === 'gigantes') {
        for (const g of giantsOf(r)) {
          const ax = g.x - p.x;
          const az = g.z - p.z;
          const ahead = ax * d.x + az * d.z;
          if (ahead < -g.s || ahead > reach || p.y > g.s * 8) continue;
          const side = ax * d.z - az * d.x; // a qué lado de tu línea queda el tronco
          const need = g.s * 1.35 + 3 - Math.abs(side);
          if (need > 0) shift((side > 0 ? -1 : 1) * d.z, (side > 0 ? 1 : -1) * d.x, need, Math.max(0, ahead - g.s));
        }
      } else if (r.type === 'aurora') {
        for (const a of archesOf(r)) {
          const nx = Math.sin(a.yaw);
          const nz = Math.cos(a.yaw);
          const vn = d.x * nx + d.z * nz;
          const dist = (a.x - p.x) * nx + (a.z - p.z) * nz;
          const tube = a.R * 0.17 + 2.6;
          const ahead = Math.abs(vn) > 0.15 ? dist / vn : Math.abs(dist) < tube ? 0 : -1;
          if (ahead < -tube || ahead > reach) continue;
          const hx = p.x + d.x * Math.max(0, ahead) - a.x;
          const hz = p.z + d.z * Math.max(0, ahead) - a.z;
          const s = hx * nz - hz * nx; // posición a lo ancho del arco
          const y = p.y / 1.12;
          const rr = Math.hypot(s, y);
          const leg = tube + a.R * 0.16 * Math.max(0, 1 - y / a.R); // abajo es más ancho
          if (Math.abs(rr - a.R) > leg) continue;
          if (rr < a.R + leg * 0.35 && y < a.R * 0.8) shift(-Math.sign(s) * nz, Math.sign(s) * nx, rr - a.R + leg, Math.max(0, ahead));
          else if (rr >= a.R && y < a.R * 0.8) shift(Math.sign(s) * nz, -Math.sign(s) * nx, a.R + leg - rr, Math.max(0, ahead));
          else up += (rr < a.R ? -1 : 1) * Math.min(18, ((leg - Math.abs(rr - a.R)) / Math.max(0.3, Math.max(0, ahead) / Math.max(speed, 6))) * 1.4);
        }
      }
    }
    return up;
  };

  const built = new THREE.Vector3(1e9, 0, 1e9);
  let here = null;
  let hereT = 0;
  return {
    group,
    U,
    starPet,
    arches,
    trails,
    get herd() { return herd; },
    // La manada, cuando el paquete de los renos llega después (fuera de Navidad).
    addHerd(k, d) { herd ||= createHerd(group, k, d.mats, d.hips, d.pivot, tier, colliders, print); return herd; },
    towns,
    get region() { return here; },
    get pineCount() { return pines.mesh.count; },
    set firs(list) { pines.extra = list; },
    lakeNear,
    update(dt, t, cam, fogNow, who, ride, onRegion, h = 800) {
      if (fogNow) {
        U.uDen.value = fogNow.density;
        if (U.uFog.value !== fogNow.color) U.uFog.value = fogNow.color;
      }
      pines.update(cam);
      clouds.update(cam.y);
      lanterns.size(h);
      giants.size(h);
      towns.size(h);
      trails.size(h);
      towns.update(cam);
      herd?.update(dt, t, who || cam, ride);
      starPet.update(dt, ride);
      if (Math.hypot(cam.x - built.x, cam.z - built.z) > 40) {
        built.copy(cam);
        lakes.set(regionsNear(cam.x, cam.z, 950, 'lago').slice(0, 3));
        lanterns.set(regionsNear(cam.x, cam.z, 900, 'farolitos')[0]);
        giants.set(regionsNear(cam.x, cam.z, 820, 'gigantes'));
        arches.set(regionsNear(cam.x, cam.z, 900, 'aurora'));
      }
      // En qué región estás: cambia recién cuando ya entraste (no en la frontera).
      hereT -= dt;
      if (hereT < 0 && who) {
        hereT = 0.4;
        const r = regionAt(who.x, who.z);
        const inside = r.type === 'jardin' ? Math.hypot(who.x, who.z) < 230 : Math.hypot(who.x - r.x, who.z - r.z) < 290;
        if (inside && (!here || here.key !== r.key)) {
          const first = !here;
          here = r;
          if (!first || r.type !== 'jardin') onRegion?.(r, TYPES[r.type]);
        }
      }
    },
  };
}
