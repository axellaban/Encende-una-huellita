// El lago de las constelaciones: un espejo de agua finito como un dedo donde se camina sobre el cielo. Cada constelación es
// una huellita de verdad (Luca y las tuyas, en el medio). Al pisarla se dibuja sola, línea por línea; su foto sale del agua y
// ella sube y se queda en el cielo, enorme, mirándote. Cada paso deja un anillo de luz. Ni puntos ni colección: sólo estar.
//
// Todo son cuatro dibujos: el agua, las estrellas, las líneas y la constelación que subió. Lo que está encendido viaja en una
// texturita (una celda por constelación): pisar una no rearma nada.
import * as THREE from 'three';
import { HAZE, NOISE } from './wonders.js';
import { MIRROR_GLSL, MIRROR_U, wantsMirror } from './mirror.js';
import { lakeEdge } from './regions.js';
export { createReflections } from './reflect.js';

const Y = 0.1;
const RIPS = 12;
const CAP = 128; // cuántas huellitas entran (si hay más, se turnan por día)

// ---------- los dibujos ----------
// Puntos (x a la derecha, y para arriba, de -1 a 1) y qué une con qué, en el orden en que se dibuja.
const FIG = {
  perroSentado: { p: [[0.66, 0.5], [0.34, 0.8], [0.06, 0.66], [0.02, 0.34], [-0.24, -0.05], [-0.44, -0.58], [-0.92, -0.34], [-0.02, -0.86], [0.46, -0.86], [0.36, 0.02], [0.32, 0.36]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [7, 8], [8, 9], [9, 10], [10, 0]] },
  perroCorriendo: { p: [[0.98, 0.34], [0.72, 0.6], [0.5, 0.42], [0.3, 0.26], [-0.16, 0.3], [-0.52, 0.22], [-0.94, 0.62], [-0.56, -0.14], [-0.96, -0.46], [-0.18, -0.06], [0.3, -0.1], [0.62, -0.24], [0.96, -0.46], [0.68, 0.2]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [7, 8], [7, 9], [9, 10], [10, 11], [11, 12], [10, 13], [13, 0]] },
  gatoSentado: { p: [[-0.34, 0.94], [-0.13, 0.7], [0.13, 0.7], [0.34, 0.94], [0.38, 0.46], [0, 0.24], [-0.38, 0.46], [0.36, -0.02], [0.52, -0.58], [0, -0.84], [-0.52, -0.58], [-0.36, -0.02], [0.92, -0.74], [0.98, -0.2]], e: [[5, 6], [6, 0], [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 7], [7, 8], [8, 12], [12, 13], [8, 9], [9, 10], [10, 11], [11, 6]] },
  gatoCaminando: { p: [[-0.66, 0.94], [-0.88, 0.54], [-0.62, 0.18], [-0.12, 0.1], [0.32, 0.2], [0.5, 0.48], [0.54, 0.8], [0.74, 0.58], [0.94, 0.38], [0.68, 0.2], [0.42, -0.1], [0.52, -0.8], [-0.08, -0.16], [-0.48, -0.22], [-0.58, -0.8]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [10, 12], [12, 13], [13, 14], [13, 2]] },
  huella: { p: [[-0.72, 0.06], [-0.6, 0.36], [-0.28, 0.44], [-0.22, 0.8], [0.22, 0.8], [0.28, 0.44], [0.6, 0.36], [0.72, 0.06], [-0.2, 0.06], [0.2, 0.06], [0.5, -0.36], [0.2, -0.68], [-0.2, -0.68], [-0.5, -0.36]], e: [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 8]] },
  corazon: { p: [[0, -0.86], [-0.52, -0.36], [-0.86, 0.12], [-0.82, 0.54], [-0.44, 0.74], [0, 0.42], [0.44, 0.74], [0.82, 0.54], [0.86, 0.12], [0.52, -0.36]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0]] },
};
const BY = { perro: ['perroSentado', 'perroCorriendo'], gato: ['gatoSentado', 'gatoCaminando'], otro: ['corazon', 'huella'] };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export const figureFor = (m) => FIG[BY[m.species]?.[hash(m.id) < 0.5 ? 0 : 1] ?? 'huella'];

// Arma estrellas y líneas de una lista de figuras. `map(x, y)` → [X, Y, Z] y `w` = ancho de la línea en esas unidades.
function build(list) {
  const P = { pos: [], a: [], s: [] };
  const L = { pos: [], a: [], q: [], ix: [] };
  for (const { fig, map, w, id, big = 1 } of list) {
    const first = fig.p.map(() => 1);
    fig.e.forEach(([i, j], k) => { const o = k / fig.e.length; first[i] = Math.min(first[i], o); first[j] = Math.min(first[j], o + 1 / fig.e.length); });
    fig.p.forEach(([x, y], i) => { P.pos.push(...map(x, y)); P.a.push(id, first[i]); P.s.push(big * (0.8 + hash(`${id}:${i}`) * 0.7), hash(`${i}:${id}`)); });
    fig.e.forEach(([i, j], k) => {
      const [ax, ay] = fig.p[i];
      const [bx, by] = fig.p[j];
      const d = Math.hypot(bx - ax, by - ay);
      const ux = (bx - ax) / d;
      const uy = (by - ay) / d;
      const gap = Math.min(0.055, d * 0.2);
      const b = L.pos.length / 3;
      for (const [t, sd] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
        const x = (t ? bx - ux * gap : ax + ux * gap) - uy * sd * w;
        const y = (t ? by - uy * gap : ay + uy * gap) + ux * sd * w;
        L.pos.push(...map(x, y));
        L.a.push(id, (k + t) / fig.e.length);
        L.q.push(sd, 0);
      }
      L.ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    });
    // Un velo de luz detrás, que se prende con ella.
    const b = L.pos.length / 3;
    for (const [x, y] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { L.pos.push(...map(x, y)); L.a.push(id, 0); L.q.push(x / 1.5, y > 0 ? 2 : -2); }
    L.ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3));
  stars.setAttribute('aA', new THREE.Float32BufferAttribute(P.a, 2));
  stars.setAttribute('aS', new THREE.Float32BufferAttribute(P.s, 2));
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
  lines.setAttribute('aA', new THREE.Float32BufferAttribute(L.a, 2));
  lines.setAttribute('aQ', new THREE.Float32BufferAttribute(L.q, 2));
  lines.setIndex(L.ix);
  return { stars, lines };
}

const LIT = 'uniform sampler2D uLit; float litOf(float id){ return texelFetch(uLit, ivec2(int(id + 0.5), 0), 0).r; }';
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
function starsMat(U, lit, px) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uLit: { value: lit }, uPx: px, uAll: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; uniform float uDen; ${LIT} attribute vec2 aA; attribute vec2 aS; varying float vK; varying float vF; varying float vT;
      void main(){
        float k = litOf(aA.x);
        // Se prende cuando la línea llega a ella, con un destello.
        float on = smoothstep(aA.y - 0.02, aA.y + 0.05, k * 1.08);
        float pop = on * (1.0 - smoothstep(aA.y + 0.05, aA.y + 0.4, k * 1.08));
        vK = on;
        vT = 0.72 + 0.28 * sin(uTime * (1.3 + aS.y * 2.1) + aS.y * 90.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float sc = length(modelMatrix[0].xyz);
        vF = exp(-uDen * uDen * dot(mv.xyz, mv.xyz) * 0.12) * smoothstep(1.2, 7.0, -mv.z);
        float sz = (0.55 + aS.x * 0.5) * (1.0 + on * 0.35 + pop * 1.4) * sc;
        gl_PointSize = clamp(sz * uPx * projectionMatrix[1][1] / max(-mv.z, 0.6), 2.0, uPx * 0.2);
        // Un cachito más cerca de la cámara que su lugar: si no, el suelo le cortaría la mitad de abajo.
        vec4 nz = projectionMatrix * vec4(mv.xy, min(mv.z + sz * 1.2, -0.3), 1.0);
        gl_Position.z = nz.z / nz.w * gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAll; uniform float uDay; varying float vK; varying float vF; varying float vT;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r = length(q);
        if (r > 1.0) discard;
        // Un puntito con halo y cuatro rayitos finos.
        float core = exp(-r * r * 150.0) * 1.3;
        float halo = exp(-r * r * 10.0) * 0.085;
        float ray = (exp(-abs(q.x) * 34.0) + exp(-abs(q.y) * 34.0)) * exp(-r * 5.2) * 0.32;
        vec3 c = mix(vec3(0.55, 0.72, 1.15), vec3(1.5, 0.92, 0.36), vK) * (core + halo * (1.0 + vK) + ray) * mix(0.8, 0.7, vK) * vT;
        c += vec3(1.0, 0.9, 0.7) * core * 0.45;
        gl_FragColor = vec4(c * vF * uAll * (1.0 - r * r) * (1.0 + uDay * 0.5), 1.0);
        ${END}
      }`,
  });
}
function linesMat(U, lit) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uLit: { value: lit }, uAll: { value: 1 }, uFaint: { value: 0.1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${LIT} attribute vec2 aA; attribute vec2 aQ; varying vec3 vL; varying vec2 vQ; varying float vD;
      void main(){ vQ = aQ; vL = vec3(litOf(aA.x), aA.y, aA.x); vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAll; uniform float uFaint; uniform float uDay; uniform float uDen; varying vec3 vL; varying vec2 vQ; varying float vD;
      ${NOISE}
      void main(){
        float f = exp(-uDen * uDen * vD * vD * 0.12) * uAll;
        vec3 c;
        if (abs(vQ.y) > 0.001) {
          float r = length(vec2(vQ.x, vQ.y * 0.5));
          float k = max(0.0, 1.0 - r);
          float n = wn(vQ * vec2(2.2, 1.1) + vL.z * 7.0 + uTime * 0.05);
          c = mix(vec3(0.14, 0.2, 0.5), vec3(0.5, 0.26, 0.1), n) * k * k * (0.35 + n * 0.8) * (0.1 + 0.36 * smoothstep(0.2, 1.0, vL.x)) * (1.0 - uDay * 0.8);
        } else {
          float x = abs(vQ.x);
          float at = vL.x * 1.08;
          float on = 1.0 - smoothstep(at - 0.012, at + 0.004, vL.y);
          float head = exp(-abs(vL.y - at) * 60.0) * step(0.001, vL.x) * step(vL.x, 0.995);
          float w = exp(-x * x * 60.0) + exp(-x * x * 4.0) * 0.16 * (1.0 - x);
          c = vec3(0.5, 0.68, 1.1) * w * uFaint * (1.0 - on) + (vec3(0.85, 0.46, 0.14) * on * (0.8 + 0.2 * sin(uTime * 1.6 + vL.y * 20.0)) + vec3(2.2, 1.7, 1.0) * head) * w;
        }
        gl_FragColor = vec4(c * f * (1.0 + uDay * 0.4), 1.0);
        ${END}
      }`,
  });
}
function waterMat(U, rip) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...MIRROR_U, uC: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector2(100, 0.5) }, uRip: { value: rip }, uWho: { value: new THREE.Vector3() } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; uniform vec3 uC; uniform vec2 uL; uniform vec4 uRip[${RIPS}]; uniform vec3 uWho; varying vec3 vW;
      ${HAZE}${NOISE}${MIRROR_GLSL}
      // Estrellas de una capa del cielo reflejado: \`s\` = cuántas entran, \`cut\` = qué tan pocas.
      vec3 layer(vec2 p, float cut, float size){
        vec2 i = floor(p), f = fract(p) - 0.5;
        float h = wh(i);
        vec2 o = (vec2(wh(i + 7.3), wh(i + 3.1)) - 0.5) * 0.6;
        float r = length(f - o);
        float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h * 2.0) + h * 80.0);
        return mix(vec3(0.75, 0.85, 1.25), vec3(1.25, 0.95, 0.7), step(0.6, fract(h * 37.0))) * step(cut, h) * exp(-r * r * size) * tw;
      }
      void main(){
        vec2 q = vW.xz - uC.xz;
        float a = atan(q.y, q.x + 1e-5);
        float s = uL.y;
        float edge = uL.x * (1.0 + 0.13 * sin(3.0 * a + s * 40.0) + 0.07 * sin(5.0 * a + s * 90.0) + 0.035 * sin(11.0 * a + s * 17.0));
        float in_ = edge - length(q) + (wn(vW.xz * 0.3) - 0.5) * 4.0;
        if (in_ < 0.0) discard;
        float d = length(vW - cameraPosition);
        vec3 V = (vW - cameraPosition) / d;
        // Casi quieto: apenas respira.
        vec2 g = (vec2(wn(vW.xz * 0.22 + uTime * 0.05), wn(vW.xz * 0.22 + 31.0 - uTime * 0.04)) - 0.5) * 0.008;
        // Los anillos de cada paso: doblan el reflejo y brillan.
        vec3 ring = vec3(0.0);
        if (distance(vW.xz, uWho.xz) < 26.0) {
          for (int i = 0; i < ${RIPS}; i++) {
            vec4 R = uRip[i];
            float age = uTime - R.z;
            if (R.w <= 0.0 || age > 4.5) continue;
            vec2 v = vW.xz - R.xy;
            float l = length(v);
            float rad = age * (1.5 - age * 0.12) + 0.08;
            float e = l - rad;
            if (abs(e) > 1.1) continue;
            float fade = exp(-age * 0.95) * R.w * (1.0 - smoothstep(3.4, 4.5, age));
            float w = exp(-e * e * 60.0) + exp(-(e + 0.34) * (e + 0.34) * 80.0) * 0.45;
            g += v / max(l, 0.05) * sin(e * 16.0) * exp(-e * e * 9.0) * fade * 0.16;
            ring += mix(vec3(0.95, 0.62, 0.25), vec3(0.35, 0.6, 1.05), smoothstep(0.3, 2.6, l)) * w * fade * 0.85;
          }
        }
        vec3 N = normalize(vec3(g.x, 1.0, g.y));
        vec3 R = reflect(V, N);
        float up = max(R.y, 0.03);
        // El cielo que se refleja: la noche honda, la Vía Láctea que cruza, la aurora hacia el norte y muchísimas estrellas.
        vec3 sky = mix(vec3(0.075, 0.085, 0.22), vec3(0.018, 0.026, 0.1), smoothstep(0.0, 0.65, R.y));
        sky = mix(sky, uFog, exp(-R.y * 14.0) * 0.75);
        vec2 sp = R.xz / (up + 0.25);
        float mw = (sp.x * 0.8 + sp.y * 0.55 + (wn(sp * 1.6) - 0.5) * 0.9) * 1.7;
        float milky = exp(-mw * mw);
        sky += mix(vec3(0.1, 0.12, 0.3), vec3(0.3, 0.17, 0.26), wn(sp * 2.4 + 5.0)) * milky * (0.4 + wn(sp * 6.0) * 0.8) * 0.75;
        float band = 0.5 + 0.5 * sin(sp.x * 2.3 + sin(sp.x * 0.9 + uTime * 0.09) * 1.9 + uTime * 0.11);
        sky += mix(vec3(0.03, 0.5, 0.32), vec3(0.28, 0.14, 0.52), smoothstep(0.15, 0.6, R.y)) * band * band * smoothstep(-0.3, 0.7, -R.z) * (1.0 - smoothstep(0.12, 0.8, R.y)) * 0.75;
        float far = smoothstep(0.04, 0.2, R.y);
        sky += (layer(sp * 9.0, 0.86 - milky * 0.2, 90.0) * 0.9 + layer(sp * 19.0 + 4.0, 0.8 - milky * 0.25, 60.0) * 0.5) * far;
        float m = max(dot(R, uMoon), 0.0);
        sky += vec3(1.0, 0.95, 0.85) * (smoothstep(0.99915, 0.99945, m) * (0.95 + 0.25 * wn(R.xz * 60.0)) + pow(m, 700.0) * 0.4 + pow(m, 40.0) * 0.1);
        sky = daySky(sky, R.y);
        sky = wtMirror(vW, R, 420.0, sky);
        float fres = 0.8 + 0.2 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 3.0);
        // Donde es más hondo se ve un azul propio; de día no encandila (si no, las constelaciones se perderían).
        vec3 deep = dayLit(mix(vec3(0.05, 0.13, 0.26), vec3(0.012, 0.028, 0.09), smoothstep(0.0, 26.0, in_)));
        vec3 c = mix(deep, sky * mix(1.0, 0.62, uDay), fres);
        // La orilla: la nieve se moja y una rayita de luz.
        float wet = 1.0 - smoothstep(0.0, 5.0, in_);
        c = mix(c, dayLit(vec3(0.3, 0.38, 0.62)), wet * 0.35);
        float lip = (in_ - 0.7 - sin(uTime * 0.5 + a * 9.0) * 0.25) * 2.4;
        c += dayLit(vec3(0.3, 0.42, 0.62)) * exp(-lip * lip) * 0.4;
        gl_FragColor = vec4(wHaze(c, vW) + ring, smoothstep(0.0, 1.1, in_));
        ${END}
      }`,
  });
}

// La foto que sale del agua: un medallón con marco dorado que flota sobre su constelación.
function createMedal() {
  const group = new THREE.Group();
  group.name = 'medallon-estrella';
  const g = new THREE.CircleGeometry(0.62, 48);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.14 + uv.getY(i) * 0.8); // las fotos son 4:5: se recorta arriba y abajo
  const photo = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#b3a9a2', transparent: true, side: THREE.DoubleSide }));
  photo.position.z = 0.03;
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.7, 48), new THREE.MeshBasicMaterial({ color: '#3a1426', transparent: true, side: THREE.DoubleSide }));
  // Oro viejo, con brillo de un lado y sombra del otro (un color plano parecía plástico).
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.042, 12, 64), new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 } }, transparent: true,
    vertexShader: 'varying vec3 vN; varying float vA; void main(){ vN = normalize(normalMatrix * normal); vA = atan(position.y, position.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vN; varying float vA; uniform float uK;
      void main(){ vec3 N = normalize(vN); float l = clamp(dot(N, normalize(vec3(-0.45, 0.7, 0.6))) * 0.5 + 0.5, 0.0, 1.0); float bead = 0.86 + 0.14 * sin(vA * 72.0);
        vec3 c = mix(vec3(0.2, 0.07, 0.03), vec3(0.82, 0.47, 0.13), l * l) * bead + vec3(1.0, 0.82, 0.5) * exp(-(1.0 - l) * 26.0) * 0.9;
        gl_FragColor = vec4(c, uK);
        ${END}
      }`,
  }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy / 2.1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vQ; uniform float uK; void main(){ float r = length(vQ); gl_FragColor = vec4(vec3(1.0, 0.62, 0.26) * exp(-r * r * 7.0) * max(0.0, 1.0 - r) * 0.3 * uK, 1.0);
${END}
}`,
  }));
  halo.position.z = -0.05;
  group.add(halo, back, photo, ring);
  for (const m of group.children) { m.userData.noSnow = m.userData.noSun = true; m.renderOrder = 7; }
  photo.userData.half = 0.74; // para encuadrarla en el obituario
  photo.renderOrder = 8;
  group.visible = false;
  return { group, photo, set(k) { halo.material.uniforms.uK.value = k; ring.material.uniforms.uK.value = photo.material.opacity = back.material.opacity = Math.min(1, k * 1.4); } };
}

export function createSkyLake(root, U0, { petTexture, reduced = false }) {
  const group = new THREE.Group();
  group.name = 'lago-de-constelaciones';
  group.visible = false;
  root.add(group);
  const U = { ...U0 };
  const px = { value: 800 };
  const lit = new Float32Array(CAP + 2);
  const litTex = new THREE.DataTexture(lit, CAP + 2, 1, THREE.RedFormat, THREE.FloatType);
  litTex.needsUpdate = true;
  const SKY = CAP; // la celda de la que subió al cielo
  const FREE = CAP + 1; // la del lugar que espera a tu mascota
  const rips = Array.from({ length: RIPS }, () => new THREE.Vector4(0, 0, -99, 0));
  let ripN = 0;
  const water = wantsMirror(new THREE.Mesh(new THREE.CircleGeometry(1.3, 72).rotateX(-Math.PI / 2), waterMat(U, rips)));
  water.renderOrder = 1;
  const starM = starsMat(U, litTex, px);
  const lineM = linesMat(U, litTex);
  const empty = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  const stars = new THREE.Points(empty, starM);
  const lines = new THREE.Mesh(empty, lineM);
  lines.renderOrder = 4;
  stars.renderOrder = 5;
  // La que sube.
  const rise = new THREE.Group();
  const upStarM = starsMat(U, litTex, px);
  const upLineM = linesMat(U, litTex);
  upLineM.uniforms.uFaint.value = 0;
  const upStars = new THREE.Points(empty, upStarM);
  const upLines = new THREE.Mesh(empty, upLineM);
  rise.add(upLines, upStars);
  rise.visible = false;
  const medal = createMedal();
  for (const m of [water, stars, lines, upStars, upLines]) { m.frustumCulled = false; m.userData.noSnow = m.userData.noSun = true; }
  group.add(water, lines, stars, rise, medal.group);

  let region = null;
  let list = []; // { m, x, z, r, id, yaw, own }
  let key = '';
  let raw = [];
  let mineOf = () => false;
  let now = 0;
  let cur = null; // la que se está dibujando o ya se dibujó y tiene la foto afuera
  let medalK = 0;
  let riseT = -1;
  let riseFrom = null;
  const riseTo = new THREE.Vector3();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const seen = new Set(); // las que ya encendiste en esta visita (quedan encendidas)
  let noteAt = 0;

  function layout() {
    if (!region) return;
    const day = Math.floor(Date.now() / 864e5);
    const rank = (m) => (m.featured ? 0 : mineOf(m) ? 1 : 2);
    const all = [...raw].sort((a, b) => rank(a) - rank(b) || (a.featured ? 0 : hash(a.id + day) - hash(b.id + day))).slice(0, CAP - 1);
    const hasOwn = all.some((m) => !m.featured && mineOf(m));
    const k2 = `${region.key}|${all.map((m) => m.id).join()}|${hasOwn}`;
    if (k2 === key) return;
    key = k2;
    const n = all.length + (hasOwn ? 0 : 1);
    const c = Math.min(11.5, (region.R * 0.72 - 9) / Math.sqrt(Math.max(1, n - 1)));
    const size = Math.max(4.6, c * 0.72);
    // La cabeza de cada figura, para el lado contrario al jardín: al llegar caminando se las ve derechas.
    const face = Math.atan2(region.x, region.z);
    const figs = [];
    list = [];
    let i = 0;
    const put = (m, fig, id) => {
      const r = i ? 8 + c * Math.sqrt(i) : 0;
      const a = i * 2.39996 + region.seed * 6.28;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      const h = m ? hash(m.id) : 0.5;
      const yaw = face + (h - 0.5) * 0.5;
      const s = size * (i ? 0.92 + h * 0.2 : 1.12);
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      // x de la figura: a la derecha de quien mira hacia `yaw`; y de la figura: hacia adelante.
      figs.push({ fig, id, w: 0.036, big: s / 7, map: (px2, py) => [x + (-cy * px2 + sy * py) * s, Y + 0.05, z + (sy * px2 + cy * py) * s] });
      list.push({ m, x: region.x + x, z: region.z + z, r: s, id, yaw, fig });
      i++;
    };
    all.forEach((m, j) => {
      put(m, figureFor(m), j);
      if (j === 0 && !hasOwn) put(null, FIG.huella, FREE);
    });
    if (!all.length) put(null, FIG.huella, FREE);
    lit.fill(0);
    for (const e of list) if (e.m && seen.has(e.m.id)) lit[e.id] = 1;
    litTex.needsUpdate = true;
    const g = build(figs);
    // Y estrellitas sueltas por todo el lago (las de la figura se destacan entre ellas): van siempre apagadas.
    const N = 420;
    const pos = Array.from(g.stars.attributes.position.array);
    const aA = Array.from(g.stars.attributes.aA.array);
    const aS = Array.from(g.stars.attributes.aS.array);
    for (let j = 0; j < N; j++) {
      const a = hash(`a${j}`) * Math.PI * 2;
      const r = Math.sqrt(hash(`r${j}`)) * (lakeEdge(region, Math.atan2(Math.cos(a), Math.sin(a))) - 3);
      pos.push(Math.sin(a) * r, Y + 0.04, Math.cos(a) * r);
      aA.push(FREE, 9);
      aS.push(0.1 + hash(`s${j}`) * 0.5 - 0.3, hash(`t${j}`));
    }
    g.stars.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.stars.setAttribute('aA', new THREE.Float32BufferAttribute(aA, 2));
    g.stars.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 2));
    if (stars.geometry !== empty) stars.geometry.dispose();
    if (lines.geometry !== empty) lines.geometry.dispose();
    stars.geometry = g.stars;
    lines.geometry = g.lines;
    if (cur) cur = list.find((e) => e.m && e.m.id === cur.m?.id) || null;
  }

  // Sube al cielo: se despega del agua, se para y se aleja hasta quedar enorme sobre el horizonte.
  function lift(e, P, aspect) {
    const g = build([{ fig: e.fig, id: SKY, w: 0.03, big: 0.16, map: (x, y) => [x, y, 0] }]);
    if (upStars.geometry !== empty) { upStars.geometry.dispose(); upLines.geometry.dispose(); }
    upStars.geometry = g.stars;
    upLines.geometry = g.lines;
    lit[SKY] = 1;
    riseFrom = e;
    riseT = reduced ? 0.999 : 0;
    // Adelante de quien la mira, para el lado de arriba de la figura.
    riseTo.set(e.x + Math.sin(e.yaw) * 96 - region.x, aspect < 1 ? 27 : 17.5, e.z + Math.cos(e.yaw) * 96 - region.z);
    rise.userData.s = aspect < 1 ? 13 : 11.5;
    rise.visible = true;
  }
  const clock = () => U.uTime.value;

  return {
    group, water, stars, lines,
    hold: false,
    get region() { return region; },
    get list() { return list; },
    get current() { return cur; },
    get medal() { return medal.photo; },
    get medalOut() { return medalK > 0.6; },
    setRegion(r) {
      if (r === region) return;
      region = r;
      group.visible = !!r;
      if (!r) return;
      group.position.set(r.x, 0, r.z);
      water.position.y = Y;
      water.scale.set(r.R, 1, r.R);
      water.material.uniforms.uC.value.set(r.x, 0, r.z);
      water.material.uniforms.uL.value.set(r.R, r.seed);
      cur = null;
      rise.visible = false;
      medal.group.visible = false;
      medalK = 0;
      layout();
    },
    setMemorials(l, isMine) { raw = l; mineOf = isMine; layout(); },
    ripple(x, z, k = 1) { rips[ripN = (ripN + 1) % RIPS].set(x, z, clock(), k); },
    // La constelación que tenés abajo de los pies.
    under(P) {
      let best = null;
      let bd = 1e9;
      for (const e of list) { const d = Math.hypot(e.x - P.x, e.z - P.z) / e.r; if (d < 0.82 && d < bd) { bd = d; best = e; } }
      return best;
    },
    // `ev`: { note(i), done(e, fresh) }
    update(dt, t, P, h, aspect, ev) {
      if (!region) return;
      now += dt;
      px.value = h;
      water.material.uniforms.uWho.value.copy(P);
      const e = P.y < 3 ? this.under(P) : null;
      if (e && e !== cur) {
        cur = e;
        noteAt = 0;
        if (e.m && lit[e.id] >= 1) { ev.done(e, false); lift(e, P, aspect); }
        if (!e.m) ev.done(e, false);
      }
      if (cur?.m && lit[cur.id] < 1) {
        // Se dibuja sola, una estrella por nota.
        const n = cur.fig.e.length;
        lit[cur.id] = Math.min(1, lit[cur.id] + dt / (0.24 * n));
        litTex.needsUpdate = true;
        const k = Math.floor(lit[cur.id] * n);
        if (k > noteAt) { noteAt = k; ev.note(k, n); }
        if (lit[cur.id] >= 1) {
          const fresh = !seen.has(cur.m.id);
          seen.add(cur.m.id);
          for (let i = 0; i < 3; i++) setTimeout(() => cur && this.ripple(cur.x, cur.z, 1.6), i * 260);
          lift(cur, P, aspect);
          ev.done(cur, fresh);
        }
      }
      // La foto sale del agua y flota sobre su constelación mientras estés cerca.
      const out = cur?.m && lit[cur.id] >= 1 && Math.hypot(cur.x - P.x, cur.z - P.z) < cur.r * 1.9;
      medalK += ((out ? 1 : 0) - medalK) * Math.min(1, dt * 2.2);
      if (out && medal.id !== cur.m.id && medalK < 0.25) {
        medal.id = cur.m.id;
        medal.photo.material.map = petTexture(cur.m);
        medal.photo.material.needsUpdate = true;
        medal.group.position.set(cur.x - region.x + Math.sin(cur.yaw) * cur.r * 0.3, 0, cur.z - region.z + Math.cos(cur.yaw) * cur.r * 0.3);
      } else if (out && medal.id !== cur.m.id) medalK = Math.max(0, medalK - dt * 4.4);
      medal.group.visible = medalK > 0.02 && !!medal.photo.material.map;
      if (medal.group.visible) {
        medal.group.position.y = -0.7 + medalK * 2.35 + Math.sin(t * 1.1) * 0.05;
        medal.set(medalK);
        const a = Math.atan2(P.x - region.x - medal.group.position.x, P.z - region.z - medal.group.position.z);
        const da = Math.atan2(Math.sin(a - medal.group.rotation.y), Math.cos(a - medal.group.rotation.y));
        if (!this.hold) medal.group.rotation.y += da * Math.min(1, dt * 3); // con el obituario abierto se queda quieta, de frente a la cámara
      }
      // La que sube al cielo.
      if (riseT >= 0 && riseFrom) {
        riseT = Math.min(1, riseT + dt / 4.2);
        const k = riseT * riseT * (3 - 2 * riseT);
        const x0 = riseFrom.x - region.x;
        const z0 = riseFrom.z - region.z;
        rise.position.set(x0 + (riseTo.x - x0) * k * k, Y + 0.1 + (riseTo.y - Y) * k, z0 + (riseTo.z - z0) * k * k);
        // Acostada en el agua → parada, de frente a donde estaba su constelación.
        qa.setFromRotationMatrix(m4.makeBasis(v.set(-Math.cos(riseFrom.yaw), 0, Math.sin(riseFrom.yaw)), new THREE.Vector3(Math.sin(riseFrom.yaw), 0, Math.cos(riseFrom.yaw)), new THREE.Vector3(0, 1, 0)));
        qb.setFromRotationMatrix(m4.makeBasis(v, new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(riseFrom.yaw), 0, -Math.cos(riseFrom.yaw))));
        rise.quaternion.slerpQuaternions(qa, qb, Math.min(1, k * 1.25));
        rise.scale.setScalar(riseFrom.r + (rise.userData.s - riseFrom.r) * k);
        const away = Math.hypot(P.x - region.x, P.z - region.z) > region.R * 1.35;
        const u = upStarM.uniforms.uAll;
        u.value += ((away ? 0 : 0.95) - u.value) * Math.min(1, dt * 1.2);
        upLineM.uniforms.uAll.value = u.value * 0.85;
        rise.visible = u.value > 0.01;
      }
    },
  };
}
