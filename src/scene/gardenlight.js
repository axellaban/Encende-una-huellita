// La luz del jardín: el resplandor tibio que se derrama desde los faroles, el árbol, la fogata y la puerta del salón, rebota
// en la nieve y sube a las copas, los animales y tu abrigo; y la penumbra debajo de los árboles y al pie de las cosas.
//
// Es un "mapa de luz" visto desde arriba, chiquito (128x128, casi un metro por punto), que se calcula una vez al armar el
// jardín: cuánta luz llega a cada lugar, de qué lado viene y cuánto cielo se ve. Todos los materiales que se iluminan lo leen
// con una sola consulta: no hay luces nuevas de three, ni un dibujo más, ni una variante más de shader (el código va en los
// pedacitos que ya comparten todos), y lo que se mueve (vos, tu mascota, los renos) queda iluminado igual que el piso.
//   gardenLamp(x, y, z, fuerza)  una luz (cada pieza anota la suya al armarse)
//   gardenShade(x, z, radio, k)  algo que tapa el cielo (la copa de un árbol)
//   bakeGardenLight()            al final del armado; setGardenFloor(arriba) elige el mapa de los pisos del cielo
// Este archivo se importa antes de crear materiales: engancha los uniforms en Lambert, Phong, Standard y Toon.
import * as THREE from 'three';
import { DAY_U } from './daylight.js';
import { SUN_U } from './sunshade.js';

const N = 128;
const SIZE = 100;
const CX = 0;
const CZ = 6;
// Dos mapas uno al lado del otro en la misma textura: a la izquierda el jardín; a la derecha, un pedacito de afuera con más
// detalle (el mercado), que llega cuando se arma (`bakePatch`). Se lee siempre uno solo: la consulta sigue siendo una.
const blank = () => {
  const t = new THREE.DataTexture(new Uint16Array(N * 2 * N * 4), N * 2, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
};
const U = {
  uGl: { value: blank() },
  uGlK: { value: new THREE.Vector4(0, 1, 1, 1) }, // prendido, titileo, penumbra, noche afuera (0 en los pisos del cielo)
  uGlM: { value: new THREE.Vector3(1e6, 1e6, 1) }, // el pedacito de afuera: centro y 1 / medida
  uGlDay: DAY_U.uDay,
  ...SUN_U, // las sombras del sol y de la luna (sunshade.js)
};
const lamps = [];
const shades = [];
const JARDIN = { x: CX, z: CZ, size: SIZE, lamps, shades };
export function gardenLamp(x, y, z, k = 1, reach = 11) { lamps.push({ x, y, z, k, reach }); }
export function gardenShade(x, z, r, k = 0.5) { shades.push({ x, z, r, k }); }

let ground = null;
let above = null;
// `inside(x, z)`: adentro del salón. Sus paredes no dejan pasar la luz (lo que sale por la puerta es otra luz, de afuera).
// Devuelve un mapa de N x N: el del jardín o, con `patch`, el de otro lugar con sus propias luces.
function bake(inside, onlyHall, patch = null) {
  const { x: CX, z: CZ, size: SIZE, lamps, shades } = patch ?? JARDIN;
  const lx = new Float32Array(N * N);
  const lz = new Float32Array(N * N);
  const lk = new Float32Array(N * N);
  const ao = new Float32Array(N * N).fill(1);
  const step = SIZE / N;
  const at = (i) => (i + 0.5) * step - SIZE / 2;
  const cell = (v) => Math.floor((v + SIZE / 2) / step);
  const near = (x, z, r, fn) => {
    const i1 = Math.min(N - 2, cell(x - CX + r));
    const j1 = Math.min(N - 2, cell(z - CZ + r));
    for (let j = Math.max(1, cell(z - CZ - r)); j <= j1; j++) for (let i = Math.max(1, cell(x - CX - r)); i <= i1; i++) {
      const dx = x - (at(i) + CX);
      const dz = z - (at(j) + CZ);
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) fn(j * N + i, dx, dz, d2);
    }
  };
  const indoor = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) indoor[j * N + i] = inside(at(i) + CX, at(j) + CZ) ? 1 : 0;
  for (const l of lamps) {
    const home = inside(l.x, l.z) ? 1 : 0;
    if (onlyHall && !home) continue;
    near(l.x, l.z, l.reach, (q, dx, dz, d2) => {
      if (indoor[q] !== home) return;
      const w0 = 1 - d2 / (l.reach * l.reach);
      const w = (l.k * w0 * w0) / (1 + d2 * 0.16);
      const inv = 1 / Math.sqrt(d2 + 1.2);
      lk[q] += w;
      lx[q] += dx * inv * w;
      lz[q] += dz * inv * w;
    });
  }
  if (!onlyHall) {
    for (const s of shades) near(s.x, s.z, s.r, (q, dx, dz, d2) => {
      const f = 1 - d2 / (s.r * s.r);
      ao[q] *= 1 - s.k * f * f;
    });
    // El salón también tapa cielo: al pie de sus paredes, por fuera, hay penumbra.
    for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
      const q = j * N + i;
      if (indoor[q]) continue;
      let c = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) c += indoor[q + b * N + a];
      ao[q] *= 1 - Math.min(0.42, (c / 25) * 0.9);
    }
  }
  const out = new Uint16Array(N * N * 4);
  const h = THREE.DataUtils.toHalfFloat;
  for (let q = 0; q < N * N; q++) {
    out[q * 4] = h(lx[q]);
    out[q * 4 + 1] = h(lz[q]);
    out[q * 4 + 2] = h(lk[q]);
    out[q * 4 + 3] = h(ao[q]);
  }
  return out;
}
const put = (tex, tile, right) => {
  for (let j = 0; j < N; j++) tex.image.data.set(tile.subarray(j * N * 4, (j + 1) * N * 4), (j * 2 + right) * N * 4);
  tex.needsUpdate = true;
  return tex;
};
// La luz de un lugar de afuera: `lamps` como en gardenLamp ({ x, y, z, k, reach }), `shades` como en gardenShade.
export function bakePatch({ x, z, size, lamps: list, shades: tops = [] }) {
  if (!ground) return;
  put(ground, bake(() => false, false, { x, z, size, lamps: list, shades: tops }), 1);
  U.uGlM.value.set(x, z, 1 / size);
}
export function bakeGardenLight(inside) {
  U.uGl.value.dispose();
  ground = put(blank(), bake(inside, false), 0);
  above = put(blank(), bake(inside, true), 0);
  U.uGl.value = ground;
  U.uGlK.value.x = 1;
}
export function setGardenFloor(up) {
  if (ground) U.uGl.value = up ? above : ground;
  U.uGlK.value.w = up ? 0 : 1;
}
export function setGardenLight(k) { U.uGlK.value.x = k; } // para comparar con y sin
export function updateGardenLight(t) {
  U.uGlK.value.y = 1 + 0.035 * Math.sin(t * 4.3) * Math.sin(t * 1.9 + 1) + 0.025 * Math.sin(t * 8.1 + 2);
}

const HEAD = /* glsl */ `
  uniform sampler2D uGl; uniform vec4 uGlK; uniform vec3 uGlM; uniform float uGlDay;`;
// El punto en el mundo sale de vViewPosition (no hace falta otro varying: hay teléfonos con pocos).
const BODY = /* glsl */ `
#ifndef SALON_LIT
if (uGlK.x > 0.0) {
  vec3 glP = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 glN = normal * mat3(viewMatrix);
  vec2 glUv = (glP.xz - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)})) / ${SIZE.toFixed(1)} + 0.5;
  vec2 glUm = (glP.xz - uGlM.xy) * uGlM.z + 0.5;
  float glM = step(abs(glUm.x - 0.5), 0.5) * step(abs(glUm.y - 0.5), 0.5) * uGlK.w; // 1 en el pedacito de afuera
  glUv = mix(glUv, glUm, glM);
  vec4 gl = texture2D(uGl, clamp(glUv, 0.004, 0.996) * vec2(0.5, 1.0) + vec2(0.5 * glM, 0.0));
  // Cielo tapado: pleno en el suelo, y se va al subir (la copa no se hace sombra a sí misma). Las cosas paradas se
  // oscurecen apenas al pie: es lo que las asienta.
  float glUp = clamp(glN.y, 0.0, 1.0);
  float glFoot = mix(0.74, 1.0, smoothstep(-0.05, 0.75, glP.y));
  float glAo = mix(1.0, gl.a, 1.0 - smoothstep(0.6, 3.2, glP.y)) * mix(glFoot, 1.0, max(glUp, step(glP.y, -0.3)));
  // De noche el cielo alumbra menos entre farol y farol: sin esa penumbra azul, lo tibio no se nota. (Se funde hacia afuera.)
  vec2 glE2 = abs(glUv - 0.5) * 2.0;
  float glIn = 1.0 - smoothstep(0.72, 1.0, max(glE2.x, glE2.y));
  vec3 glNight = mix(vec3(1.0), vec3(0.46, 0.54, 0.74), glIn * (1.0 - uGlDay) * uGlK.w);
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), glAo * glNight, uGlK.x * uGlK.z);
  reflectedLight.directDiffuse *= mix(vec3(1.0), 0.25 + 0.75 * glNight, uGlK.x * uGlK.z);
  #ifdef SUN_SHADE
    // En la sombra no sólo falta el sol: también se ve menos cielo, y lo que llega es azul.
    reflectedLight.indirectDiffuse *= mix(mix(vec3(0.6, 0.66, 0.82), vec3(0.7, 0.8, 0.98), uGlDay), vec3(1.0), sunLit);
  #endif
  // La luz: de costado según de dónde viene, desde arriba si estás más abajo que los faroles (y desde abajo si no), y un
  // poco pareja en todos lados porque la nieve la devuelve.
  float glH = clamp((3.0 - glP.y) * 0.6, -0.8, 0.8);
  float glE = gl.z * (0.42 + 0.4 * glH * glN.y) + 0.58 * dot(glN.xz, gl.xy);
  // Sobre el piso la luz se junta al pie de cada farol (y entre uno y otro la nieve sigue azul); lo parado la recibe más parejo.
  glE *= mix(1.0, clamp(gl.z * 1.05 - 0.12, 0.0, 1.5), glUp * glUp);
  glE = max(glE, 0.05 * gl.z) * uGlK.y / (1.0 + max(glP.y - 2.4, 0.0) * max(glP.y - 2.4, 0.0) * 0.14);
  glE = glE / (1.0 + glE * 0.6);
  reflectedLight.indirectDiffuse += min(diffuseColor.rgb, vec3(0.66)) * vec3(1.0, 0.5, 0.19) * glE * uGlK.x * mix(1.12, 0.18, uGlDay);
}
#endif
`;
THREE.ShaderChunk.lights_pars_begin = `${HEAD}\n${THREE.ShaderChunk.lights_pars_begin}`;
THREE.ShaderChunk.lights_fragment_end = `${THREE.ShaderChunk.lights_fragment_end}\n${BODY}`;

// Cada material suma los uniforms al compilar, tenga o no su propio `onBeforeCompile`. La clave de caché sigue siendo la del
// código de cada uno (toString), así los que compartían programa lo siguen compartiendo.
const link = (sh) => { Object.assign(sh.uniforms, U); };
const plain = (sh) => link(sh);
plain.toString = () => 'jardin';
for (const M of [THREE.MeshLambertMaterial, THREE.MeshPhongMaterial, THREE.MeshStandardMaterial, THREE.MeshToonMaterial]) {
  Object.defineProperty(M.prototype, 'onBeforeCompile', {
    configurable: true,
    get() { return this._hook ?? plain; },
    set(fn) {
      const hook = function hook(sh, r) { fn.call(this, sh, r); link(sh); };
      hook.toString = () => fn.toString();
      this._hook = hook;
    },
  });
}
