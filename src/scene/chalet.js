// Adentro de las casitas del pueblito: un chalet suizo en Navidad. Se baja recién cuando entrás a la primera casa
// (import dinámico desde main.js) y se arma en el momento, todo por código.
//
// Cómo se ve: una maqueta abierta. Las paredes que quedan entre la cámara y vos se esconden (`update`), así en el celular
// siempre se ve el cuarto entero. Un solo material (`roomMaterial`) para todo: el color de cada vértice, un número que dice
// de qué está hecho (madera, tejido, piedra, loza, vidrio de la ventana, fuego...) y cuatro luces calculadas en el shader
// (el hogar, la lámpara, el árbol y la luna que entra por la ventana). No usa las luces de la escena: ni una más, ni una
// menos, así no se recompila nada. Vive en la capa `INSIDE` de la cámara: el jardín sigue ahí, pero no se dibuja.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uTime } from './world.js';
import { DAY_U } from './daylight.js';
import { uFrost } from './flora.js';

export const INSIDE = 2; // la capa que mira la cámara cuando estás adentro
const W = 8.6;
const D = 7.2;
const H = 3.3;
// En Navidad: árbol, regalos y medias. El resto del año, los mismos rincones con un arbolito florecido y macetas.
const winter = () => uFrost.value > 0.5;
const M = { paint: 0, wood: 1, plank: 2, check: 3, wool: 4, plaster: 5, stone: 6, metal: 7, light: 8, china: 9, view: 10, fire: 11, rug: 12, fir: 13, cheese: 14, bread: 15, log: 16, glass: 17 };

function rng(s) {
  let a = s >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- el material
function roomMaterial(uniforms, side) {
  return new THREE.ShaderMaterial({
    side,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aC; attribute vec4 aM;
      varying vec3 vC; varying vec4 vM; varying vec3 vP; varying vec3 vN; varying vec3 vE;
      uniform vec3 uEye;
      void main(){
        vC = aC; vM = aM;
        #ifdef LOCAL
          vec4 l = uPose * vec4(position, 1.0); vP = l.xyz; vN = mat3(uPose) * normal;
        #else
          vP = position; vN = normal;
        #endif
        vE = uEye - vP;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`.replace('uniform vec3 uEye;', 'uniform vec3 uEye;\n#ifdef LOCAL\nuniform mat4 uPose;\n#endif'),
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uFireP; uniform vec3 uLampP; uniform vec3 uTreeP; uniform vec3 uWinP; uniform float uFlick; uniform sampler2D uAO; uniform float uDay; uniform vec3 uSkyLo; uniform vec3 uSkyHi; uniform float uFrost;
      varying vec3 vC; varying vec4 vM; varying vec3 vP; varying vec3 vN; varying vec3 vE;
      float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n1(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 x){ return n1(x) * 0.55 + n1(x * 2.1 + 7.0) * 0.3 + n1(x * 4.3 + 3.0) * 0.15; }
      // La noche del otro lado del vidrio: luna, los Alpes nevados, lucecitas del valle y la nieve que cae.
      vec3 outside(vec2 q, float sd){
        vec3 c = mix(vec3(0.16, 0.2, 0.46), vec3(0.03, 0.05, 0.17), clamp(q.y, 0.0, 1.0));
        float nt = 1.0 - uDay;
        c = mix(c, mix(uSkyLo, uSkyHi, clamp(q.y, 0.0, 1.0)) * 0.85, uDay);
        c += vec3(0.1, 0.5, 0.36) * nt * smoothstep(0.35, 0.8, q.y) * smoothstep(0.35, 0.75, n1(vec2(q.x * 3.0 + uTime * 0.05, q.y * 0.7 + sd))) * 0.55;
        c += nt * vec3(1.0) * step(0.985, h1(floor(q * 46.0) + sd)) * smoothstep(0.45, 0.8, q.y) * 0.9;
        float md = length((q - vec2(0.74, 0.8)) * vec2(1.0, 1.05));
        c += nt * vec3(1.0, 0.93, 0.78) * (smoothstep(0.085, 0.07, md) * 1.3 + 0.22 / (1.0 + md * md * 70.0));
        float a = abs(fract(q.x * 1.7 + sd * 0.31) - 0.5) * 2.0;
        float r1 = 0.36 + 0.26 * (1.0 - a) + 0.05 * n1(vec2(q.x * 14.0, sd));
        float m1 = smoothstep(r1 + 0.012, r1 - 0.012, q.y);
        float sn = smoothstep(0.0, 0.16, q.y - r1 + 0.2 + 0.09 * n1(q * vec2(26.0, 12.0)));
        c = mix(c, mix(vec3(0.09, 0.12, 0.29) * (1.0 + uDay), vec3(0.62, 0.7, 0.98) * (1.0 + 0.25 * uDay), sn), m1);
        float b = abs(fract(q.x * 2.6 + 0.37 + sd * 0.17) - 0.5) * 2.0;
        float r2 = 0.2 + 0.12 * (1.0 - b);
        c = mix(c, mix(mix(vec3(0.03, 0.09, 0.06), vec3(0.1, 0.14, 0.3), uFrost), mix(vec3(0.07, 0.14, 0.08) * (1.0 + 2.2 * uDay), vec3(0.42, 0.5, 0.8) * (1.0 + 0.7 * uDay), uFrost), smoothstep(-0.06, 0.02, q.y - r2 + 0.06 * n1(q * 30.0))), smoothstep(r2 + 0.01, r2 - 0.01, q.y));
        vec2 v = vec2(q.x * 16.0, q.y * 20.0);
        c += vec3(1.5, 0.85, 0.32) * step(0.8, h1(floor(v) + 3.1 + sd)) * smoothstep(0.42, 0.0, length(fract(v) - 0.5)) * smoothstep(0.17, 0.1, q.y) * 1.3;
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          vec2 g = vec2(q.x * (7.0 + fk * 5.0) + sin(uTime * 0.5 + fk + q.y * 5.0) * 0.35, q.y * (7.0 + fk * 5.0) + uTime * (0.75 - fk * 0.12));
          vec2 id = floor(g);
          vec2 o = vec2(h1(id + fk * 9.0), h1(id + 17.0 + fk)) * 0.6 + 0.2;
          c += vec3(0.85, 0.92, 1.1) * smoothstep(0.16, 0.03, length(fract(g) - o)) * step(0.45, h1(id + 31.0)) * (0.8 - fk * 0.2) * uFrost;
        }
        // Escarcha en las esquinas del vidrio.
        vec2 e = min(q, 1.0 - q);
        float fr = smoothstep(0.24, 0.0, min(e.x, e.y) + min(e.x + e.y, 0.3) * 0.32 + 0.08 * fb(q * 22.0));
        return mix(c, vec3(0.72, 0.8, 1.02), fr * 0.7 * uFrost);
      }
      vec3 flame(vec2 q){
        float x = (q.x - 0.5) * 2.0;
        float y = q.y;
        float n = fb(vec2(x * 2.6, y * 2.2 - uTime * 1.5)) + 0.35 * n1(vec2(x * 7.0, y * 4.0 - uTime * 2.8));
        float t = smoothstep(0.24, 0.95, n + (1.0 - y) * 0.95 - x * x * 0.75 - y * 0.55);
        t *= smoothstep(1.0, 0.72, abs(x));
        vec3 c = mix(vec3(0.05, 0.018, 0.012), vec3(1.7, 0.36, 0.05), smoothstep(0.02, 0.4, t));
        c = mix(c, vec3(3.0, 1.35, 0.28), smoothstep(0.35, 0.72, t));
        c = mix(c, vec3(3.3, 2.5, 1.2), smoothstep(0.72, 1.0, t));
        float em = smoothstep(0.12, 0.0, y);
        return c + vec3(1.5, 0.32, 0.05) * em * (0.4 + 0.6 * n1(vec2(x * 12.0, uTime * 0.7)));
      }
      void lamp(vec3 L, vec3 col, float k, float wrap, vec3 n, vec3 E, inout vec3 dif, inout vec3 spe){
        vec3 d = L - vP;
        float r2 = dot(d, d);
        vec3 l = d / sqrt(r2 + 1e-4);
        float a = 1.0 / (1.0 + r2 * k);
        dif += col * a * max(0.0, (dot(n, l) + wrap) / (1.0 + wrap));
        vec3 hv = normalize(l + E);
        float s = max(dot(n, hv), 0.0);
        s *= s; s *= s; s *= s; s *= s; s *= s;
        spe += col * a * s;
      }
      void main(){
        float id = floor(vM.x + 0.5);
        vec2 uv = vM.zw;
        vec3 n = normalize(vN);
        vec3 E = normalize(vE);
        #ifdef TWO
          if (dot(n, E) < 0.0) n = -n;
        #endif
        vec3 c = vC;
        vec3 em = vec3(0.0);
        float gloss = 0.0; float ao = 1.0;
        if (id == 1.0 || id == 2.0 || id == 16.0) {
          float w = id == 2.0 ? 0.17 : 0.6;
          float b = floor(uv.y / w + vM.y);
          float sh = h1(vec2(b, vM.y));
          float g = fb(vec2(uv.x * 2.3 + sh * 31.0, uv.y * 34.0 + sin(uv.x * 2.0 + sh * 9.0) * 1.1));
          float rg = 0.5 + 0.5 * sin((uv.y * 30.0 + fb(vec2(uv.x * 1.4 + sh * 13.0, uv.y * 5.0)) * 9.0) * 2.0);
          c *= 0.74 + 0.34 * g + 0.12 * rg;
          if (id == 2.0) {
            c *= 0.86 + 0.28 * sh;
            float f = fract(uv.y / w + vM.y);
            float px = fwidth(uv.y / w);
            c *= mix(0.42, 1.0, smoothstep(0.0, 0.07 + px, f) * smoothstep(0.0, 0.03 + px, 1.0 - f));
            vec2 kn = vec2(fract(uv.x * 0.55 + sh * 7.0) - 0.5, f - 0.5) * vec2(6.0, 1.0);
            c *= 1.0 - 0.4 * smoothstep(0.24, 0.08, length(kn)) * step(0.45, sh);
          }
          gloss = id == 2.0 ? 0.16 : 0.12;
        } else if (id == 3.0) {
          vec2 k = step(0.5, fract(uv * 7.5));
          c = mix(vec3(0.93, 0.89, 0.82), c, (k.x + k.y) * 0.5);
          c *= 0.9 + 0.14 * n1(uv * 150.0);
        } else if (id == 4.0) {
          vec2 k = uv * vec2(26.0, 21.0);
          float v = abs(fract(k.x) - 0.5);
          float st = 0.5 + 0.5 * sin((k.y + v * 1.8) * 6.283);
          float far = clamp(1.0 - fwidth(k.y) * 1.2, 0.0, 1.0);
          c *= mix(0.88, 0.66 + 0.46 * st * smoothstep(0.02, 0.24, v), far);
          float rim = 1.0 - max(dot(n, E), 0.0);
          c += c * rim * rim * 0.9;
        } else if (id == 5.0) {
          c *= 0.88 + 0.2 * fb(uv * 5.0) + 0.05 * n1(uv * 60.0);
          // Corazoncitos y ramitas pintadas a mano (bauernmalerei) en una guarda.
          vec2 q = vec2(fract(uv.x * 2.4) - 0.5, (uv.y - vM.y) * 2.4);
          if (vM.y > 0.0) {
            vec2 hq = q * 5.0; hq.y -= sqrt(abs(hq.x)) * 0.62;
            c = mix(c, vec3(0.6, 0.08, 0.07), smoothstep(0.86, 0.76, length(hq)));
            float br = abs(q.y - 0.05 * sin((q.x + 0.5) * 6.283));
            c = mix(c, vec3(0.12, 0.3, 0.15), smoothstep(0.026, 0.014, br) * smoothstep(0.17, 0.22, abs(q.x)));
          }
        } else if (id == 6.0) {
          vec2 g = uv * vec2(3.4, 5.2); g.x += step(1.0, mod(g.y, 2.0)) * 0.5 + 0.18 * n1(uv * 3.0); g.y += 0.16 * n1(uv * 4.0 + 5.0);
          vec2 f = abs(fract(g) - 0.5);
          float sh = h1(floor(g) + vM.y);
          float jt = smoothstep(0.5, 0.41, max(f.x * 0.98, f.y));
          c *= mix(0.34, 0.7 + 0.5 * sh, jt) * (0.8 + 0.34 * fb(uv * 12.0));
          n = normalize(n + (vec3(n1(uv * 11.0), n1(uv * 11.0 + 9.0), n1(uv * 11.0 + 21.0)) - 0.5) * 0.5);
          ao = mix(0.7, 1.0, jt);
        } else if (id == 7.0) { gloss = 1.5; }
        else if (id == 9.0) { gloss = 0.9; }
        else if (id == 17.0) { gloss = 1.2; c *= 0.6; }
        else if (id == 12.0) {
          float r = length(uv); float a = atan(uv.y, uv.x);
          float b = floor(r * 9.0);
          vec3 A = mix(vC, vec3(0.86, 0.79, 0.66), step(0.5, fract(b * 0.5)));
          A = mix(A, vec3(0.12, 0.27, 0.17), step(0.9, fract((b + 1.0) * 0.2 + 0.001)) );
          float br = 0.5 + 0.5 * sin(a * floor(b + 1.0) * 14.0 + b * 2.0 + r * 60.0);
          c = A * (0.62 + 0.42 * br) * (0.7 + 0.3 * smoothstep(0.0, 0.2, fract(r * 9.0)) );
        } else if (id == 13.0) {
          c *= 0.55 + 0.75 * n1(vP.xz * 31.0 + vP.y * 17.0);
          float s = smoothstep(0.45, 0.95, n.y + (n1(vP.xz * 14.0) - 0.5) * 0.7);
          c = mix(c, vec3(0.8, 0.85, 0.92), s * vM.y);
        } else if (id == 14.0) {
          vec2 g = uv * 13.0; vec2 i = floor(g); vec2 o = vec2(h1(i), h1(i + 5.0)) * 0.4 + 0.3;
          c *= 1.0 - 0.42 * smoothstep(0.3, 0.2, length(fract(g) - o) / (0.4 + h1(i + 2.0)));
        } else if (id == 15.0) {
          c *= 0.7 + 0.5 * fb(uv * 24.0);
          c = mix(c, vec3(0.92, 0.85, 0.74), smoothstep(0.62, 0.8, n1(uv * 9.0 + 3.0)) * smoothstep(0.3, 0.9, n.y) * vM.y);
          gloss = 0.25;
        }
        if (id == 10.0) { gl_FragColor = vec4(outside(uv, vM.y) * 0.62, 1.0); }
        else if (id == 11.0) { gl_FragColor = vec4(flame(uv) * (0.5 + 0.2 * uFlick), 1.0); }
        else if (id == 8.0) {
          float tw = vM.y > 0.0 ? 0.62 + 0.38 * sin(uTime * (1.2 + fract(vM.y * 7.3) * 1.8) + vM.y * 40.0) : 0.92 + 0.12 * sin(uTime * 9.0 + vP.x * 13.0);
          gl_FragColor = vec4(c * tw, 1.0);
        } else {
          vec3 dif = mix(vec3(0.1, 0.07, 0.085), vec3(0.2, 0.15, 0.13), n.y * 0.5 + 0.5);
          vec3 spe = vec3(0.0);
          lamp(uFireP, vec3(3.0, 1.32, 0.42) * (0.82 + 0.36 * uFlick), 0.42, 0.3, n, E, dif, spe);
          lamp(uLampP, vec3(1.95, 1.3, 0.72), 0.3, 0.35, n, E, dif, spe);
          lamp(uTreeP, vec3(1.0, 0.68, 0.36), 0.55, 0.5, n, E, dif, spe);
          lamp(uWinP, vec3(0.24, 0.34, 0.72), 0.22, 0.2, n, E, dif, spe);
          // Los rincones y lo que está al ras del piso, más oscuros.
          vec3 q = vec3(${(W / 2).toFixed(2)} - abs(vP.x), vP.y, ${(D / 2).toFixed(2)} - abs(vP.z));
          float cor = smoothstep(-0.05, 0.75, max(q.x, 0.0) + 0.02) * smoothstep(-0.05, 0.75, max(q.z, 0.0) + 0.02);
          ao *= mix(0.6, 1.0, cor) * mix(0.7, 1.0, smoothstep(0.0, 0.4, vP.y));
          if (n.y > 0.7 && vP.y < 0.06) ao = mix(0.6, 1.0, cor) * texture2D(uAO, vec2(vP.x / ${W.toFixed(1)} + 0.5, vP.z / ${D.toFixed(1)} + 0.5)).r;
          vec3 o = c * dif * ao + spe * gloss * (id == 7.0 ? c * 2.4 : vec3(0.5)) * ao;
          if (id == 7.0) { vec3 r = reflect(-E, n); o += c * (0.16 + 0.5 * smoothstep(0.1, 0.7, r.y) * smoothstep(1.0, 0.5, r.y)) * vec3(1.3, 0.95, 0.6); }
          if (id == 9.0 || id == 17.0) { float rim = 1.0 - max(dot(n, E), 0.0); o += vec3(0.5, 0.36, 0.22) * rim * rim * rim * 0.6; }
          gl_FragColor = vec4(o, 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- el taller: piezas con color, material y textura
const _c = new THREE.Color();
function shop() {
  const bins = { room: [], n: [], s: [], e: [], w: [] };
  let bin = 'room';
  const pose = new THREE.Matrix4();
  const stack = [];
  // Agrega una geometría: color, de qué está hecha, eje de la veta (`g`), semilla (`k`) y dónde va.
  function add(geo, col, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, g = 'x', k = 0, uv = null, to = null, raw = false } = {}) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    const n = geo.attributes.position.count;
    const p = geo.attributes.position;
    const nr = geo.attributes.normal;
    const src = geo.attributes.uv;
    _c.set(col);
    const C = new Float32Array(n * 3);
    const A = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      C[i * 3] = _c.r; C[i * 3 + 1] = _c.g; C[i * 3 + 2] = _c.b;
      const P = [p.getX(i), p.getY(i), p.getZ(i)];
      const N = [Math.abs(nr.getX(i)), Math.abs(nr.getY(i)), Math.abs(nr.getZ(i))];
      let u;
      let v;
      if (uv === 'own') { u = src.getX(i); v = src.getY(i); } else if (mat === M.rug) { u = P[0]; v = P[2]; } else {
        const a = 'xyz'.indexOf(g);
        const [b, c] = [0, 1, 2].filter((q) => q !== a);
        // `u` a lo largo de la veta; `v` a lo ancho de la cara.
        u = P[a] + 3;
        v = (N[b] > N[c] ? P[c] : P[b]) + 3;
        if (N[a] > 0.8) { u = P[b] + 3; v = P[c] + 3; }
      }
      A.set([mat, k, u, v], i * 4);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', p.clone());
    out.setAttribute('normal', nr.clone());
    out.setAttribute('aC', new THREE.BufferAttribute(C, 3));
    out.setAttribute('aM', new THREE.BufferAttribute(A, 4));
    out.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    if (!raw) out.applyMatrix4(pose);
    (to || bins[bin]).push(out);
    return out;
  }
  const box = (w, h, d, x, y, z, col, mat = M.wood, o = {}) => add(new THREE.BoxGeometry(w, h, d), col, mat, { x, y: y + h / 2, z, g: w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z', ...o });
  const cyl = (a, b, h, x, y, z, col, mat = M.wood, o = {}) => add(new THREE.CylinderGeometry(a, b, h, o.seg || 12, 1, !!o.open), col, mat, { x, y: y + h / 2, z, g: 'y', ...o });
  const ball = (r, x, y, z, col, mat = M.paint, o = {}) => add(new THREE.SphereGeometry(r, o.seg || 10, o.seg2 || 7).scale(...(o.s || [1, 1, 1])), col, mat, { x, y, z, ...o });
  const ring = (r, t, x, y, z, col, mat = M.paint, o = {}) => add(new THREE.TorusGeometry(r, t, o.seg2 || 6, o.seg || 20, o.arc || Math.PI * 2), col, mat, { x, y, z, ...o });
  const lathe = (pts, x, y, z, col, mat = M.china, o = {}) => add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), o.seg || 16), col, mat, { x, y, z, ...o });
  const quad = (w, h, x, y, z, col, mat, o = {}) => add(new THREE.PlaneGeometry(w, h), col, mat, { x, y, z, ...o });
  // Una caja mullida (almohadones): bordes redondeados inflando una caja subdividida.
  const soft = (w, h, d, x, y, z, col, mat = M.wool, o = {}) => {
    const g = new THREE.BoxGeometry(w, h, d, 5, 4, 5);
    const p = g.attributes.position;
    const r = Math.min(w, h, d) * (o.r ?? 0.48);
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      q.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
      const e = v.clone().sub(q);
      if (e.lengthSq() > 1e-8) e.normalize();
      p.setXYZ(i, q.x + e.x * r, q.y + e.y * r, q.z + e.z * r);
      g.attributes.normal.setXYZ(i, e.x, e.y, e.z);
    }
    return add(g, col, mat, { x, y: y + h / 2, z, ...o });
  };
  // Todo lo que se agregue adentro de `fn` queda corrido y girado (un mueble entero).
  const at = (x, y, z, ry, fn) => {
    stack.push(pose.clone());
    pose.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    fn();
    pose.copy(stack.pop());
  };
  const where = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(pose);
  return { bins, on: (b) => { bin = b; }, add, box, cyl, ball, ring, lathe, quad, soft, at, where };
}

// ---------------------------------------------------------------- muebles y cositas
const RED = '#a01c1f';
const CREAM = '#f1e4c9';
const GOLD = '#d9a441';
const FIR = '#1f4a2c';

function kitOf(S, R, info) {
  const { box, cyl, ball, ring, lathe, quad, soft, at, where } = S;
  const { glows, steams, blobs, circles } = info;
  const glow = (x, y, z, r, c, fl = 0) => { const p = where(x, y, z); glows.push([p.x, p.y, p.z, r, ...c, fl]); };
  const K = {
    blob: (x, z, hx, hz, k = 0.55) => { const p = where(x, 0, z); blobs.push([p.x, p.z, hx, hz, k]); },
    solid: (x, z, r) => { const p = where(x, 0, z); circles.push([p.x, p.z, r]); },
    candle(x, y, z, h = 0.14, col = CREAM, r = 0.026) {
      cyl(r, r * 1.05, h, x, y, z, col, M.china, { seg: 8 });
      ball(0.017, x, y + h + 0.03, z, new THREE.Color(3.2, 1.9, 0.7), M.light, { s: [1, 2.1, 1], seg: 6, seg2: 5 });
      glow(x, y + h + 0.035, z, 0.34, [1.0, 0.55, 0.2], 1);
    },
    // Tazón de loza con su asa, algo caliente adentro y vapor.
    cup(x, y, z, col = RED, drink = '#3a1c0e', ry = 0, hot = true) {
      at(x, y, z, ry, () => {
        lathe([[0, 0], [0.036, 0], [0.046, 0.012], [0.05, 0.05], [0.05, 0.1], [0.044, 0.1], [0.043, 0.08]], 0, 0, 0, col, M.china, { seg: 14 });
        cyl(0.043, 0.043, 0.004, 0, 0.078, 0, drink, M.china, { seg: 12 });
        ring(0.027, 0.008, 0.062, 0.052, 0, col, M.china, { seg: 12, seg2: 5 });
        // La crucecita blanca (muy suizo) de los tazones rojos.
        if (col === RED) { box(0.036, 0.011, 0.004, 0, 0.046, 0.0505, '#ffffff', M.china); box(0.011, 0.036, 0.004, 0, 0.0335, 0.051, '#ffffff', M.china); }
        if (drink === '#3a1c0e') { ball(0.014, 0.012, 0.086, 0.01, '#fff6ea', M.china, { s: [1, 0.7, 1], seg: 6, seg2: 4 }); ball(0.012, -0.014, 0.086, -0.008, '#fff1e2', M.china, { s: [1, 0.7, 1], seg: 6, seg2: 4 }); }
        if (hot) { const p = where(0, 0.1, 0); steams.push([p.x, p.y, p.z]); }
      });
    },
    plate(x, y, z, r = 0.13, col = '#f7efe1') { lathe([[0, 0], [r * 0.6, 0], [r, 0.02], [r, 0.026], [r * 0.6, 0.008], [0, 0.008]], x, y, z, col, M.china, { seg: 18 }); ring(r * 0.93, 0.005, x, y + 0.024, z, RED, M.china, { rx: Math.PI / 2, seg: 18, seg2: 4 }); },
    cookies(x, y, z) {
      K.plate(x, y, z, 0.15);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const r = i ? 0.07 : 0;
        const c = ['#b8743a', '#8b4a21', '#c98f4c'][i % 3];
        cyl(0.036, 0.038, 0.016, x + Math.cos(a) * r, y + 0.018 + (i % 2) * 0.014, z + Math.sin(a) * r, c, M.bread, { seg: 6 + (i % 2) * 4, ry: a, rx: 0.12 });
        ball(0.009, x + Math.cos(a) * r, y + 0.042 + (i % 2) * 0.014, z + Math.sin(a) * r, i % 2 ? '#fff' : RED, M.china, { seg: 5, seg2: 4 });
      }
    },
    // Rama de pino con bayas, piñas y lucecitas, colgada entre dos puntos.
    garland(x1, y1, z1, x2, y2, z2, sag = 0.16, lights = true, thick = 0.062) {
      const L = Math.hypot(x2 - x1, z2 - z1, y2 - y1);
      const n = Math.max(4, Math.round(L / 0.095));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        const y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
        ball(thick * (0.85 + R() * 0.4), x, y, z, i % 2 ? FIR : '#2c6238', M.fir, { s: [1.1, 0.95, 1], seg: 6, seg2: 4, k: 0.2, ry: R() * 6 });
        if (i % 4 === 2) ball(0.022, x + (R() - 0.5) * 0.05, y - 0.03, z + 0.05, '#c3161c', M.china, { seg: 6, seg2: 4 });
        if (lights && i % 3 === 0) { ball(0.014, x, y + 0.01, z + 0.062, new THREE.Color(2.6, 1.7, 0.75), M.light, { seg: 5, seg2: 4, k: 0.05 + R() }); glow(x, y, z + 0.07, 0.12, [0.7, 0.42, 0.16]); }
      }
    },
    bow(x, y, z, s = 1, col = RED) {
      for (const k of [-1, 1]) { ball(0.05 * s, x + k * 0.05 * s, y, z, col, M.wool, { s: [1.1, 0.72, 0.4], rz: k * 0.4, seg: 8, seg2: 5 }); box(0.026 * s, 0.13 * s, 0.01, x + k * 0.03 * s, y - 0.13 * s, z, col, M.wool, { rz: k * 0.22 }); }
      ball(0.024 * s, x, y, z + 0.012, col, M.wool, { seg: 6, seg2: 4 });
    },
    wreath(x, y, z, r = 0.24) {
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; ball(0.062, x + Math.cos(a) * r, y + Math.sin(a) * r, z, i % 2 ? FIR : '#2f6b3c', M.fir, { seg: 6, seg2: 4, k: 0.35 }); if (i % 3 === 0) ball(0.021, x + Math.cos(a) * (r + 0.01), y + Math.sin(a) * r, z + 0.055, i % 2 ? GOLD : '#c3161c', M.china, { seg: 6, seg2: 4 }); }
      K.bow(x, y - r, z + 0.05, 1.1);
    },
    // Cempasúchil: la otra mitad de esta casa.
    marigold(x, y, z, s = 0.045) {
      for (let k = 0; k < 3; k++) ball(s * (1 - k * 0.26), x, y + k * s * 0.42, z, ['#c95508', '#ee7d0c', '#ffab1f'][k], M.wool, { s: [1, 0.55, 1], seg: 9, seg2: 4 });
    },
    window(x, y, z, w, h, seed, col) {
      quad(w, h, x, y, z + 0.012, '#fff', M.view, { uv: 'own', k: seed });
      const f = '#6b3a1c';
      for (const s of [-1, 1]) { box(0.09, h + 0.18, 0.09, x + s * (w / 2 + 0.03), y - h / 2 - 0.09, z + 0.04, f); box(w + 0.24, 0.09, 0.09, x, y + s * (h / 2 + 0.04) - 0.045, z + 0.04, f); }
      box(0.045, h, 0.05, x, y - h / 2, z + 0.04, f);
      box(w, 0.045, 0.05, x, y - 0.0225, z + 0.04, f);
      box(w + 0.42, 0.05, 0.26, x, y - h / 2 - 0.14, z + 0.14, '#7d4824');
      // Cortinas a cuadritos, recogidas a los costados, y un volado arriba.
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
        const t = i / 4;
        cyl(0.05, 0.045, h * 0.62, x + s * (w / 2 + 0.05 - t * 0.27), y - 0.05, z + 0.11 + (i % 2) * 0.03, col, M.check, { seg: 7 });
        cyl(0.045, 0.06, h * 0.52, x + s * (w / 2 + 0.09 - t * 0.12), y - h * 0.56, z + 0.11 + (i % 2) * 0.03, col, M.check, { seg: 7, rz: s * 0.06 });
      }
      for (const s of [-1, 1]) K.bow(x + s * (w / 2 + 0.03), y - 0.04, z + 0.18, 0.75);
      const nv = Math.round((w + 0.3) / 0.11);
      for (let i = 0; i < nv; i++) cyl(0.052, 0.062, 0.2, x - (w + 0.2) / 2 + ((w + 0.2) * (i + 0.5)) / nv, y + h / 2 - 0.12, z + 0.12 + (i % 2) * 0.025, col, M.check, { seg: 7 });
      cyl(0.018, 0.018, w + 0.5, x, y + h / 2 + 0.1 - (w + 0.5) / 2, z + 0.12, GOLD, M.metal, { rz: Math.PI / 2, seg: 8 });
      K.candle(x - 0.22, y - h / 2 - 0.09, z + 0.16, 0.13);
      K.candle(x + 0.16, y - h / 2 - 0.09, z + 0.16, 0.2, '#b8252a');
      cyl(0.05, 0.036, 0.075, x + 0.36, y - h / 2 - 0.09, z + 0.15, '#b9602f', M.plaster, { seg: 9 });
      for (let i = 0; i < 4; i++) K.marigold(x + 0.36 + Math.cos(i * 1.7) * 0.04, y - h / 2 + 0.015 + (i % 2) * 0.035, z + 0.15 + Math.sin(i * 1.7) * 0.04, 0.038);
    },
    armchair(x, z, ry, col, throwCol) {
      at(x, 0, z, ry, () => {
        soft(0.86, 0.3, 0.8, 0, 0.14, 0, col, M.wool);
        soft(0.6, 0.17, 0.64, 0, 0.39, 0.04, col, M.wool);
        soft(0.82, 0.86, 0.24, 0, 0.34, -0.36, col, M.wool, { rx: -0.13 });
        for (const s of [-1, 1]) { soft(0.21, 0.44, 0.8, s * 0.42, 0.22, 0.02, col, M.wool); soft(0.17, 0.5, 0.3, s * 0.38, 0.62, -0.3, col, M.wool, { rx: -0.13 }); for (const q of [-0.32, 0.32]) cyl(0.032, 0.024, 0.16, s * 0.34, 0, q, '#4a2612'); }
        soft(0.4, 0.4, 0.15, 0.03, 0.54, -0.2, throwCol, M.check, { rx: -0.3 });
        // La manta tejida, tirada sobre un brazo.
        soft(0.27, 0.05, 0.62, 0.43, 0.65, 0.04, throwCol, M.wool, { r: 0.4 });
        soft(0.05, 0.42, 0.62, 0.55, 0.28, 0.04, throwCol, M.wool, { r: 0.4 });
        for (let i = 0; i < 9; i++) cyl(0.008, 0.004, 0.07, 0.55, 0.22, -0.23 + i * 0.068, CREAM, M.wool, { seg: 4 });
        K.blob(0, 0, 0.62, 0.58, 0.7);
        K.solid(0, 0, 0.44);
        const p = where(0, 0.12, 0.12);
        const f = where(0, 0.12, 1.12);
        info.seats.push({ at: p, heading: Math.atan2(f.x - p.x, f.z - p.z) });
      });
    },
    // Silla de campo suiza: respaldo de tabla con un corazón calado.
    chair(x, z, ry) {
      at(x, 0, z, ry, () => {
        const c = '#8a5128';
        cyl(0.2, 0.18, 0.045, 0, 0.43, 0, c, M.wood, { g: 'x', seg: 14 });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(0.02, 0.016, 0.45, a * 0.13, 0, b * 0.13, c, M.wood, { rx: b * -0.14, rz: a * 0.14, seg: 6 });
        const sh = new THREE.Shape();
        sh.moveTo(-0.1, 0); sh.bezierCurveTo(-0.22, 0.2, -0.24, 0.4, -0.12, 0.47); sh.quadraticCurveTo(0, 0.55, 0.12, 0.47); sh.bezierCurveTo(0.24, 0.4, 0.22, 0.2, 0.1, 0);
        const ho = new THREE.Path();
        ho.moveTo(0, 0.2); ho.bezierCurveTo(-0.1, 0.28, -0.06, 0.37, 0, 0.31); ho.bezierCurveTo(0.06, 0.37, 0.1, 0.28, 0, 0.2);
        sh.holes.push(ho);
        S.add(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false, curveSegments: 7 }), c, M.wood, { y: 0.46, z: -0.19, rx: -0.14, g: 'y' });
        soft(0.34, 0.05, 0.34, 0, 0.47, 0.01, RED, M.check, { r: 0.45 });
        K.blob(0, 0, 0.3, 0.3, 0.42);
        K.solid(0, 0, 0.18);
      });
    },
    // Mesa redonda con mantel a cuadritos.
    table(x, z, r, y = 0.72, cloth = RED) {
      cyl(r, r, 0.045, x, y - 0.045, z, '#80481f', M.wood, { g: 'x', seg: 26 });
      cyl(r * 1.02, r * 1.05, 0.02, x, y - 0.012, z, cloth, M.check, { g: 'x', seg: 26 });
      const g = new THREE.CylinderGeometry(r * 1.03, r * 1.1, 0.2, 40, 1, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.045 * Math.sin(a * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      g.computeVertexNormals();
      S.add(g, cloth, M.check, { x, y: y - 0.1, z, uv: null, g: 'y' });
      cyl(0.055, 0.075, y - 0.05, x, 0, z, '#5d3216');
      cyl(0.09, r * 0.62, 0.06, x, 0, z, '#5d3216');
      K.blob(x, z, r * 1.15, r * 1.15, 0.72);
      K.solid(x, z, r * 0.92);
    },
    gift(x, z, s, col, rib, ry = 0, y = 0) {
      if (!winter()) {
        // Una maceta de barro con cempasúchil.
        if (y) return;
        cyl(s * 0.5, s * 0.36, s * 0.62, x, 0.02, z, col === RED ? '#a9562f' : col, M.china, { seg: 14 });
        cyl(s * 0.55, s * 0.55, s * 0.1, x, 0.02 + s * 0.56, z, '#b9683c', M.china, { seg: 14 });
        for (let i = 0; i < 9; i++) { const a = i * 2.4; const r = s * 0.42 * Math.sqrt(i / 9); ball(s * 0.17, x + Math.cos(a) * r, s * (0.78 + 0.1 * (i % 3)), z + Math.sin(a) * r, i % 2 ? '#2f5a2c' : '#3f7238', M.fir, { seg: 6, seg2: 5, k: 0.3 }); K.marigold(x + Math.cos(a) * r * 1.1, s * (0.92 + 0.12 * (i % 3)), z + Math.sin(a) * r * 1.1, s * 0.15); }
        K.blob(x, z, s * 0.7, s * 0.7, 0.5);
        return;
      }
      at(x, y, z, ry, () => {
        box(s, s * 0.8, s, 0, 0, 0, col, M.paint);
        box(s * 1.02, s * 0.82, s * 0.16, 0, 0, 0, rib, M.wool);
        box(s * 0.16, s * 0.82, s * 1.02, 0, 0, 0, rib, M.wool);
        for (const k of [-1, 1]) ball(s * 0.2, k * s * 0.17, s * 0.9, 0, rib, M.wool, { s: [1.1, 0.6, 0.5], rz: k * 0.5, seg: 7, seg2: 5 });
        if (!y) K.blob(0, 0, s * 0.72, s * 0.72, 0.5);
      });
    },
    tree(x, z, h = 2.6) {
      if (!winter()) {
        // Un arbolito en su maceta, con la copa redonda, florcitas y una vuelta de lucecitas cálidas.
        cyl(0.3, 0.22, 0.42, x, 0.02, z, '#a9562f', M.china, { seg: 18 });
        cyl(0.32, 0.32, 0.06, x, 0.42, z, '#b9683c', M.china, { seg: 18 });
        cyl(0.045, 0.065, h * 0.5, x, 0.4, z, '#5a3418', M.log, { seg: 8 });
        const top = h * 0.66;
        const cr = h * 0.25;
        for (let i = 0; i < 26; i++) {
          const y = 1 - ((i + 0.5) / 26) * 2;
          const a = i * 2.39996;
          const q = Math.sqrt(1 - y * y);
          ball(cr * (0.42 + 0.1 * ((i * 7) % 3)), x + Math.cos(a) * q * cr * 0.72, top + y * cr * 0.72, z + Math.sin(a) * q * cr * 0.72, ['#2c5a2e', '#38692f', '#477a37'][i % 3], M.fir, { seg: 9, seg2: 7, k: 0.3 });
        }
        for (let i = 0; i < 46; i++) {
          const y = 1 - ((i + 0.5) / 46) * 2;
          const a = i * 2.39996 + 1.1;
          const q = Math.sqrt(1 - y * y);
          const px = x + Math.cos(a) * q * cr * 1.13;
          const py = top + y * cr * 1.13;
          const pz = z + Math.sin(a) * q * cr * 1.13;
          if (i % 3) K.marigold(px, py, pz, 0.045 + (i % 4) * 0.008);
          else { ball(0.018, px, py, pz, new THREE.Color(2.9, 1.8, 0.7), M.light, { seg: 5, seg2: 4, k: 0.1 + R() }); glow(px, py, pz, 0.17, [0.95, 0.55, 0.2]); }
        }
        K.blob(x, z, 0.75, 0.75, 0.6);
        K.solid(x, z, 0.42);
        return;
      }
      at(x, 0, z, R() * 6, () => {
        cyl(0.17, 0.13, 0.26, 0, 0, 0, '#a9642f', M.wood, { seg: 12 });
        ring(0.165, 0.014, 0, 0.2, 0, GOLD, M.metal, { rx: Math.PI / 2 });
        cyl(0.045, 0.06, 0.4, 0, 0.2, 0, '#4d2b14');
        const L = 9;
        for (let i = 0; i < L; i++) {
          const t = i / (L - 1);
          const r = (1 - t) * h * 0.33 + 0.07;
          const y = 0.4 + t * (h - 0.72);
          const g = new THREE.ConeGeometry(r, h * 0.2, 22, 2, true);
          const p = g.attributes.position;
          for (let q = 0; q < p.count; q++) {
            const a = Math.atan2(p.getZ(q), p.getX(q));
            const rr = Math.hypot(p.getX(q), p.getZ(q)) / r;
            const k = 1 + rr * (0.13 * Math.sin(a * 11 + i * 1.7) + 0.05 * Math.sin(a * 5 + i));
            p.setXYZ(q, p.getX(q) * k, p.getY(q) - rr * rr * 0.07 * (1 + Math.sin(a * 11 + i * 1.7)), p.getZ(q) * k);
          }
          g.computeVertexNormals();
          S.add(g, i % 2 ? '#1d4a2b' : '#255a34', M.fir, { y: y + h * 0.1, k: 0.32 });
          const nb = Math.max(4, Math.round(r * 15));
          for (let q = 0; q < nb; q++) {
            const a = (q / nb) * Math.PI * 2 + i * 0.9;
            const kind = (q + i) % 4;
            const rr = r * 0.98;
            const px = Math.cos(a) * rr;
            const pz = Math.sin(a) * rr;
            if (kind === 0) ball(0.042, px, y - 0.03, pz, RED, M.metal, { seg: 9, seg2: 6 });
            else if (kind === 1) ball(0.038, px, y - 0.03, pz, GOLD, M.metal, { seg: 9, seg2: 6 });
            else if (kind === 2) { ball(0.018, px, y + 0.02, pz, new THREE.Color(2.9, 1.8, 0.7), M.light, { seg: 5, seg2: 4, k: 0.1 + R() }); glow(px * 1.03, y + 0.02, pz * 1.03, 0.19, [0.95, 0.55, 0.2]); }
            else K.marigold(px, y - 0.02, pz, 0.036);
          }
        }
        const st = new THREE.Shape();
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const r = i % 2 ? 0.06 : 0.14; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        S.add(new THREE.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }), new THREE.Color(2.7, 1.8, 0.6), M.light, { y: h + 0.02 });
        glow(0, h + 0.02, 0.05, 0.75, [1.0, 0.65, 0.25]);
        K.blob(0, 0, 0.95, 0.95, 0.6);
        K.solid(0, 0, 0.62);
      });
    },
    cat(x, y, z, ry, col = '#c77b3a') {
      // Dormida hecha un rollito. Va aparte: respira.
      const to = info.catParts;
      const p = where(x, y, z);
      info.cat = { x: p.x, y: p.y, z: p.z, ry };
      const o = { to, raw: true };
      const w = '#f3e3cf';
      ball(0.19, 0, 0.1, 0, col, M.wool, { s: [1.15, 0.68, 0.95], seg: 16, seg2: 10, ...o });
      ball(0.1, 0.17, 0.1, 0.1, col, M.wool, { s: [1, 0.86, 0.95], seg: 13, seg2: 9, ...o });
      ball(0.045, 0.235, 0.075, 0.15, w, M.wool, { s: [1, 0.7, 1], seg: 8, seg2: 6, ...o });
      for (const s of [-1, 1]) S.add(new THREE.ConeGeometry(0.036, 0.07, 5), col, M.wool, { x: 0.15 + s * 0.035, y: 0.19, z: 0.1 - s * 0.045, rx: s * -0.2, ...o });
      for (let i = 0; i < 11; i++) { const a = 2.6 + i * 0.25; ball(0.042 - i * 0.0014, Math.cos(a) * 0.23, 0.05, Math.sin(a) * 0.2, i > 8 ? w : col, M.wool, { seg: 7, seg2: 5, ...o }); }
      for (const s of [0, 1]) ball(0.03, 0.21 - s * 0.07, 0.03, 0.2, w, M.wool, { s: [1.5, 0.8, 1], seg: 7, seg2: 5, ...o });
    },
    bread(x, y, z, kind, ry = 0) {
      if (kind === 0) for (let i = 0; i < 4; i++) ball(0.07 - Math.abs(i - 1.5) * 0.008, x + (i - 1.5) * 0.066 * Math.cos(ry), y + 0.045, z - (i - 1.5) * 0.066 * Math.sin(ry), i % 2 ? '#b8722c' : '#a8611f', M.bread, { s: [1, 0.8, 1.05], seg: 9, seg2: 6 }); // trenza (zopf)
      else if (kind === 1) { ball(0.1, x, y + 0.045, z, '#c07a34', M.bread, { s: [1, 0.62, 1], seg: 12, seg2: 7, k: 1 }); for (let i = 0; i < 2; i++) box(0.19, 0.024, 0.032, x, y + 0.094, z, '#cd8b44', M.bread, { ry: ry + (i * Math.PI) / 2, k: 1 }); ball(0.027, x, y + 0.125, z, '#cd8b44', M.bread, { seg: 7, seg2: 5, k: 1 }); } // pan de muerto
      else if (kind === 2) { ring(0.052, 0.018, x, y + 0.02, z, '#7b3c14', M.bread, { rx: Math.PI / 2, seg: 14 }); box(0.09, 0.02, 0.022, x, y + 0.02, z + 0.02, '#7b3c14', M.bread, { ry: 0.6 }); } // brezel
      else if (kind === 3) { cyl(0.075, 0.062, 0.085, x, y, z, '#b5672b', M.bread, { seg: 12 }); ball(0.08, x, y + 0.09, z, '#a4571f', M.bread, { s: [1, 0.55, 1], seg: 10, seg2: 6, k: 1 }); } // panettone
      else cyl(0.045, 0.045, 0.34, x - 0.17 * Math.cos(ry), y + 0.04 - 0.17, z, '#c98b45', M.bread, { rz: Math.PI / 2, ry, seg: 9, g: 'y' }); // baguette
    },
    // Casita de jengibre.
    ginger(x, y, z, s = 1) {
      at(x, y, z, 0.4, () => {
        const c = '#8f4a1c';
        box(0.34 * s, 0.02, 0.32 * s, 0, 0, 0, '#fff8f0', M.china);
        box(0.22 * s, 0.17 * s, 0.2 * s, 0, 0.02, 0, c, M.bread);
        for (const k of [-1, 1]) { box(0.17 * s, 0.022, 0.26 * s, k * 0.062 * s, 0.225 * s, 0, c, M.bread, { rz: k * -0.82 }); for (let i = 0; i < 5; i++) ball(0.014 * s, k * (0.03 + (i % 3) * 0.036) * s, (0.283 - (i % 3) * 0.038) * s, (-0.09 + i * 0.045) * s, [RED, '#fff', '#2f7d3c', GOLD][i % 4], M.china, { seg: 6, seg2: 4 }); }
        for (let i = 0; i < 9; i++) ball(0.012 * s, (-0.11 + i * 0.0275) * s, 0.19 * s - Math.abs(i - 4) * 0.004, 0.125 * s, '#fffaf2', M.china, { seg: 5, seg2: 4 });
        box(0.06 * s, 0.1 * s, 0.01, 0, 0.02, 0.102 * s, RED, M.china);
        for (const k of [-1, 1]) box(0.04 * s, 0.04 * s, 0.01, k * 0.07 * s, 0.09 * s, 0.102 * s, new THREE.Color(2.2, 1.3, 0.4), M.light);
      });
    },
    // Lámpara colgante: pantalla de chapa roja con bordes dorados.
    lamp(x, y, z) {
      cyl(0.008, 0.008, H - y - 0.1, x, y + 0.1, z, '#2a1a10', M.metal, { seg: 5 });
      lathe([[0.05, 0.16], [0.08, 0.14], [0.2, 0.03], [0.24, 0], [0.235, -0.006], [0.19, 0.022], [0.07, 0.12]], x, y, z, RED, M.china, { seg: 24 });
      ring(0.24, 0.009, x, y, z, GOLD, M.metal, { rx: Math.PI / 2, seg: 26, seg2: 5 });
      ball(0.062, x, y + 0.03, z, new THREE.Color(2.8, 1.9, 0.95), M.light, { seg: 10, seg2: 7 });
      glow(x, y - 0.02, z, 1.0, [0.8, 0.48, 0.2]);
    },
    // Tira de papel picado de lado a lado (la otra tradición de la casa).
    picado(x1, z1, x2, z2, y) {
      const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / 0.36);
      const cols = ['#c2202a', '#e8a12c', '#1f7a45', '#7a2f8f', '#e8e0d0', '#d1487e'];
      const ry = Math.atan2(-(z2 - z1), x2 - x1);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const sh = new THREE.Shape();
        sh.moveTo(-0.15, 0); sh.lineTo(0.15, 0); sh.lineTo(0.15, -0.2);
        for (let q = 0; q < 5; q++) { const a = 0.15 - (q + 0.5) * 0.06; sh.lineTo(a, -0.245); sh.lineTo(a - 0.03, -0.2); }
        const hole = (hx, hy, r, m = 6) => { const h = new THREE.Path(); for (let q = 0; q < m; q++) { const a = -(q / m) * Math.PI * 2; h[q ? 'lineTo' : 'moveTo'](hx + Math.cos(a) * r, hy + Math.sin(a) * r); } h.closePath(); sh.holes.push(h); };
        hole(0, -0.1, 0.034, 8);
        for (let q = 0; q < 6; q++) { const a = (q / 6) * Math.PI * 2; hole(Math.cos(a) * 0.066, -0.1 + Math.sin(a) * 0.062, 0.018, 4); }
        for (const q of [-1, 1]) { hole(q * 0.112, -0.05, 0.016, 4); hole(q * 0.112, -0.15, 0.016, 4); }
        const yy = y - Math.sin(t * Math.PI) * 0.2;
        S.add(new THREE.ShapeGeometry(sh), cols[i % cols.length], M.paint, { x: x1 + (x2 - x1) * t, y: yy, z: z1 + (z2 - z1) * t, ry, to: info.thin });
      }
    },
  };
  return K;
}

// ---------------------------------------------------------------- la cáscara: piso, paredes, puerta y ventanas
function shell(S, K, R, st) {
  const { box, cyl, ball, ring, quad, at } = S;
  S.on('room');
  S.add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), st.floor, M.plank, { y: 0.02, g: 'x', k: 0.3 });
  // El borde de la maqueta: una base de piedra con nieve.
  for (const [w, d, x, z] of [[W + 0.9, 0.45, 0, D / 2 + 0.22], [W + 0.9, 0.45, 0, -D / 2 - 0.22], [0.45, D, W / 2 + 0.22, 0], [0.45, D, -W / 2 - 0.22, 0]]) {
    box(w, 0.34, d, x, -0.36, z, '#5e5a63', M.stone);
    box(w + 0.04, 0.05, d + 0.04, x, -0.03, z, winter() ? '#dfe8f7' : '#5f7d3b', M.paint);
  }
  const wall = (name, len, x, z, ry) => {
    S.on(name);
    at(x, 0, z, ry, () => {
      if (st.wall === 'logs') {
        const r = 0.145;
        for (let i = 0; i < 12; i++) S.add(new THREE.CylinderGeometry(r, r, len, 9, 1, true, -Math.PI / 2, Math.PI), i % 2 ? '#a5683a' : '#96592e', M.log, { y: 0.14 + i * 0.275, z: -0.128, rz: Math.PI / 2, g: 'y', k: i * 0.37 });
        quad(len, H, 0, H / 2, -0.05, '#2c170b', M.paint);
      } else {
        quad(len, H, 0, H / 2, 0, st.wallCol, st.wall === 'plaster' ? M.plaster : M.plank, { g: st.wall === 'plaster' ? 'x' : 'y', k: st.wall === 'plaster' ? 2.42 + 3 - H / 2 : 0.6 });
        // Zócalo de tablas con su moldura.
        quad(len, 0.98, 0, 0.52, 0.006, '#2e160a', M.paint);
        const n = Math.round(len / 0.24);
        for (let i = 0; i < n; i++) box(len / n - 0.016, 0.95, 0.025, -len / 2 + ((i + 0.5) * len) / n, 0.06, 0.013, st.low, M.wood, { k: i * 0.31, g: 'y' });
        box(len, 0.06, 0.07, 0, 1.0, 0.035, st.trim);
      }
      box(len, 0.12, 0.05, 0, 0, 0.03, st.trim);
      box(len, 0.16, 0.16, 0, H - 0.16, 0.08, st.trim);
      // Guirnalda de lamparitas bajo la viga.
      const cols = [[2.8, 0.5, 0.35], [2.6, 1.7, 0.5], [0.4, 1.9, 0.7], [0.6, 0.9, 2.6], [2.5, 0.7, 1.5]];
      const m = Math.round(len / 0.42);
      for (let i = 0; i <= m; i++) { const px = -len / 2 + 0.15 + ((len - 0.3) * i) / m; ball(0.026, px, H - 0.24 - Math.abs(Math.sin(i * 1.57)) * 0.07, 0.14, new THREE.Color(...cols[i % 5]), M.light, { s: [1, 1.4, 1], seg: 6, seg2: 5, k: 0.1 + (i % 9) * 0.11 }); }
    });
  };
  wall('n', W, 0, -D / 2, 0);
  wall('s', W, 0, D / 2, Math.PI);
  wall('e', D, W / 2, 0, -Math.PI / 2);
  wall('w', D, -W / 2, 0, Math.PI / 2);
  // La puerta (pared sur): tablas, corazón calado con luz, herrajes y corona.
  S.on('s');
  at(st.door, 0, D / 2, Math.PI, () => {
    for (const s of [-1, 1]) box(0.12, 2.24, 0.12, s * 0.58, 0, 0.06, st.trim);
    box(1.4, 0.14, 0.14, 0, 2.2, 0.07, st.trim);
    for (let i = 0; i < 5; i++) box(0.205, 2.18, 0.05, -0.42 + i * 0.21, 0.02, 0.05, st.doorCol, M.wood, { k: i * 0.7 });
    for (const y of [0.35, 1.75]) box(0.98, 0.1, 0.03, 0, y, 0.085, st.trim);
    ball(0.035, 0.4, 1.02, 0.12, GOLD, M.metal);
    K.wreath(0, 1.45, 0.12, 0.23);
    box(1.0, 0.03, 0.62, 0, 0.02, 0.5, '#7a2b25', M.wool, { g: 'x' });
  });
  void cyl; void ring; void R;
}

// ---------------------------------------------------------------- un hogar
function hearth(S, K, info, x, st) {
  const { box, cyl, ball, quad, soft, at } = S;
  S.on('n');
  at(x, 0, -D / 2, 0, () => {
    const c = '#8b8088';
    box(2.3, 0.13, 1.15, 0, 0.02, 0.57, '#77707a', M.stone);
    for (const s of [-1, 1]) box(0.42, 1.12, 0.62, s * 0.76, 0.15, 0.31, c, M.stone, { k: 3 + s });
    box(1.94, 0.24, 0.62, 0, 1.1, 0.31, c, M.stone, { k: 7 });
    box(1.62, H - 1.5, 0.42, 0, 1.5, 0.21, c, M.stone, { k: 5 });
    quad(1.12, 1.0, 0, 0.64, 0.1, '#fff', M.fire, { uv: 'own' });
    for (const s of [-1, 1]) quad(0.5, 1.0, s * 0.55, 0.64, 0.33, '#2a1610', M.stone, { ry: s * -Math.PI / 2 });
    for (let i = 0; i < 4; i++) cyl(0.06, 0.065, 0.72, (i - 1.5) * 0.06, 0.2 + (i > 1 ? 0.1 : 0) - 0.36, 0.36 + (i % 2) * 0.13, '#54301a', M.log, { rz: Math.PI / 2, ry: (i - 1.5) * 0.24, seg: 8 });
    for (let i = 0; i < 12; i++) ball(0.03 + (i % 3) * 0.01, -0.36 + i * 0.066, 0.17, 0.36 + (i % 4) * 0.05, new THREE.Color(1.9, 0.42, 0.07), M.light, { seg: 5, seg2: 4 });
    // Repisa: vigas, ramas, velas, la foto en el medio y cempasúchil alrededor.
    box(2.34, 0.12, 0.76, 0, 1.36, 0.38, st.trim);
    K.garland(-1.1, 1.47, 0.68, 0, 1.47, 0.7, 0.05);
    K.garland(0, 1.47, 0.7, 1.1, 1.47, 0.68, 0.05);
    for (const [cx, ch] of [[-1.0, 0.2], [-0.82, 0.12], [0.84, 0.15], [1.0, 0.24]]) K.candle(cx, 1.48, 0.5, ch, ch > 0.19 ? RED : CREAM, 0.032);
    for (let i = 0; i < 12; i++) K.marigold(-0.44 + i * 0.08, 1.49, 0.53 + (i % 2) * 0.05, 0.05);
    for (const [y, w] of [[2.4, 0.82], [1.64, 0.82]]) box(w, 0.07, 0.06, 0, y, 0.44, GOLD, M.metal);
    for (const s of [-1, 1]) box(0.07, 0.83, 0.06, s * 0.375, 1.64, 0.44, GOLD, M.metal);
    K.bow(0, 2.46, 0.5, 1.4);
    info.photo = { x, y: 2.055, z: -D / 2 + 0.445, w: 0.69, h: 0.72 };
    K.garland(-0.8, 2.86, 0.47, 0.8, 2.86, 0.47, 0.2, false, 0.05);
    // Medias colgadas de la repisa.
    if (winter()) [[RED, CREAM], ['#23603a', CREAM], [CREAM, RED], ['#7a2f5c', GOLD]].forEach(([a, b], i) => {
      const sx = -0.88 + i * 0.585;
      soft(0.15, 0.27, 0.07, sx, 1.02, 0.73, a, M.wool, { r: 0.42 });
      soft(0.23, 0.13, 0.08, sx + 0.045, 0.95, 0.73, a, M.wool, { r: 0.48 });
      soft(0.175, 0.075, 0.09, sx, 1.25, 0.73, b, M.wool, { r: 0.45 });
    });
    // Leña y atizadores.
    for (let i = 0; i < 9; i++) cyl(0.062, 0.062, 0.4, 1.33 + (i % 3) * 0.125 + (i > 5 ? 0.06 : 0), 0.08 + Math.floor(i / 3) * 0.11 - 0.2, 0.36, i % 2 ? '#7d4a27' : '#925a32', M.log, { rx: Math.PI / 2, seg: 8 });
    K.blob(0, 0.6, 1.35, 0.8, 0.5);
  });
  S.on('room');
  info.segs.push([x - 1.18, -D / 2 + 1.0, x + 1.18, -D / 2 + 1.0], [x - 1.18, -D / 2, x - 1.18, -D / 2 + 1.0], [x + 1.18, -D / 2, x + 1.18, -D / 2 + 1.0]);
  info.fire = new THREE.Vector3(x, 0.62, -D / 2 + 0.95);
}

// Reloj cucú: la casita, las hojas talladas, las piñas; el péndulo y el pajarito se mueven aparte.
function cuckooClock(S, K, info, wallName, x, y, z, ry) {
  const { box, cyl, ball, ring, at, where } = S;
  S.on(wallName);
  at(x, y, z, ry, () => {
    const c = '#6d3a1a';
    box(0.4, 0.42, 0.18, 0, 0, 0.09, c);
    for (const s of [-1, 1]) box(0.36, 0.045, 0.28, s * 0.13, 0.47, 0.13, '#4d2710', M.wood, { rz: s * -0.72 });
    cyl(0.12, 0.12, 0.02, 0, 0.13, 0.19, '#f3e6cc', M.china, { rx: Math.PI / 2, seg: 20 });
    ring(0.125, 0.012, 0, 0.14, 0.2, '#4d2710', M.wood, { seg: 22 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; box(0.01, 0.022, 0.006, Math.cos(a) * 0.098, 0.13 + Math.sin(a) * 0.098, 0.203, '#2b1509', M.paint); }
    box(0.012, 0.08, 0.006, 0.02, 0.14, 0.206, '#2b1509', M.paint, { rz: -0.6 });
    box(0.01, 0.06, 0.006, -0.018, 0.14, 0.206, '#2b1509', M.paint, { rz: 0.9 });
    box(0.11, 0.12, 0.01, 0, 0.3, 0.182, '#2c1408', M.paint);
    for (let i = 0; i < 9; i++) { const a = -0.3 + (i / 8) * (Math.PI + 0.6); ball(0.045, Math.cos(a) * 0.23, 0.32 + Math.sin(a) * 0.24, 0.2, i % 2 ? '#3d6b33' : '#517f3d', M.fir, { s: [1.2, 0.7, 0.35], rz: a, seg: 7, seg2: 4 }); }
    for (const s of [-1, 1]) { cyl(0.005, 0.005, 0.55 - s * 0.1, s * 0.09, -0.55 + s * 0.1, 0.1, GOLD, M.metal, { seg: 4 }); ball(0.036, s * 0.09, -0.6 + s * 0.1, 0.1, '#5a3216', M.bread, { s: [1, 1.8, 1], seg: 8, seg2: 7 }); }
    const p = where(0, 0, 0);
    info.clock = { x: p.x, y: p.y, z: p.z, ry };
  });
  S.on('room');
}

// El aparador con platos pintados, tazones y quesos.
function dresser(S, K, x, z, ry, wallName) {
  const { box, cyl, ball, at } = S;
  S.on(wallName);
  at(x, 0, z, ry, () => {
    const c = '#3f6a63';
    const c2 = '#315650';
    box(1.7, 0.86, 0.5, 0, 0.02, 0.26, c, M.wood);
    box(1.8, 0.05, 0.56, 0, 0.88, 0.28, '#8a5128', M.wood);
    for (const s of [-1, 0, 1]) { box(0.5, 0.6, 0.02, s * 0.55, 0.14, 0.515, c2, M.wood, { g: 'y' }); K.marigold(s * 0.55, 0.42, 0.53, 0.05); ball(0.02, s * 0.55 + 0.18, 0.46, 0.54, GOLD, M.metal, { seg: 7, seg2: 5 }); }
    box(1.7, 1.25, 0.03, 0, 0.93, 0.02, c2, M.plank, { g: 'y' });
    for (const s of [-1, 1]) box(0.05, 1.3, 0.28, s * 0.84, 0.93, 0.15, c, M.wood);
    box(1.86, 0.09, 0.36, 0, 2.2, 0.17, '#8a5128', M.wood);
    K.garland(-0.88, 2.31, 0.3, 0.88, 2.31, 0.3, 0.02, true, 0.05);
    for (let f = 0; f < 3; f++) {
      const y = 1.28 + f * 0.33;
      box(1.64, 0.03, 0.26, 0, y - 0.03, 0.15, '#8a5128', M.wood);
      for (let i = 0; i < 6; i++) {
        const px = -0.68 + i * 0.27;
        if ((i + f) % 3 !== 2) { cyl(0.115, 0.115, 0.014, px, y + 0.115, 0.08, '#f5ecdb', M.china, { rx: Math.PI / 2 - 0.12, seg: 18 }); cyl(0.05, 0.05, 0.006, px, y + 0.12, 0.092, i % 2 ? RED : '#2b5f97', M.china, { rx: Math.PI / 2 - 0.12, seg: 12 }); } else K.cup(px, y, 0.17, i % 2 ? RED : CREAM, '#2a1208', -1.2, false);
      }
    }
    // Un queso con su porción cortada, la quesera y unos frascos.
    cyl(0.17, 0.17, 0.1, -0.5, 0.93, 0.3, '#e9b840', M.cheese, { seg: 22 });
    S.add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 5, 1, false, 0, 0.7), '#f2cf62', M.cheese, { x: -0.22, y: 0.98, z: 0.32, ry: 0.4 });
    K.cookies(0.12, 0.93, 0.33);
    for (let i = 0; i < 3; i++) { cyl(0.052, 0.052, 0.13, 0.45 + i * 0.135, 0.93, 0.28, ['#a3231f', '#d8871c', '#5b2350'][i], M.glass, { seg: 12 }); cyl(0.056, 0.056, 0.022, 0.45 + i * 0.135, 1.06, 0.28, RED, M.check, { seg: 12 }); }
    K.blob(0, 0.3, 1.0, 0.45, 0.6);
  });
  S.on('room');
}

function home(S, K, R, info, st) {
  const { box, cyl, ball, ring, soft, at, quad, lathe } = S;
  hearth(S, K, info, -0.75, st);
  S.on('n');
  K.window(1.5, 1.72, -D / 2, 1.15, 1.2, 1 + R() * 9, st.cloth);
  S.on('w');
  at(-W / 2, 0, 1.15, Math.PI / 2, () => K.window(0, 1.72, 0, 1.4, 1.2, 1 + R() * 9, st.cloth));
  cuckooClock(S, K, info, 'w', -W / 2, 1.75, -1.55, Math.PI / 2);
  dresser(S, K, W / 2, 0.55, -Math.PI / 2, 'e');
  info.segs.push([W / 2 - 0.62, -0.35, W / 2 - 0.62, 1.45], [W / 2 - 0.62, -0.35, W / 2, -0.35], [W / 2 - 0.62, 1.45, W / 2, 1.45]);
  // Alfombra trenzada, los dos sillones frente al fuego y la mesita con el chocolate.
  S.on('room');
  S.add(new THREE.CircleGeometry(1.72, 48).rotateX(-Math.PI / 2), RED, M.rug, { x: -0.75, y: 0.032, z: -0.75, uv: null, g: 'x' });
  info.rug = [-0.75, -0.75];
  K.armchair(-1.95, -0.7, 2.62, st.chair, st.cloth);
  K.armchair(0.45, -0.7, -2.62, st.chair, st.cloth);
  at(-0.75, 0, -0.55, 0, () => {
    cyl(0.36, 0.36, 0.05, 0, 0.4, 0, '#8d5429', M.wood, { g: 'x', seg: 22 });
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; cyl(0.026, 0.02, 0.42, Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23, '#6b3a1c', M.wood, { seg: 7 }); }
    K.cup(-0.17, 0.45, 0.06, RED, '#3a1c0e', 2.4);
    K.cup(0.18, 0.45, 0.05, RED, '#3a1c0e', 0.6);
    K.cookies(0.0, 0.45, -0.15);
    box(0.2, 0.03, 0.14, 0.04, 0.45, 0.2, '#23497a', M.paint, { ry: 0.3 });
    box(0.19, 0.022, 0.13, 0.045, 0.48, 0.2, '#efe4cd', M.paint, { ry: 0.36 });
    K.blob(0, 0, 0.45, 0.45, 0.6);
    K.solid(0, 0, 0.3);
  });
  // La gata, en su almohadón junto al fuego.
  at(0.95, 0, -2.2, 0, () => { soft(0.66, 0.13, 0.6, 0, 0.03, 0, '#8d2f3a', M.wool, { r: 0.46 }); K.blob(0, 0, 0.45, 0.4, 0.55); K.cat(0, 0.13, 0, -0.5, st.cat); K.solid(0, 0, 0.3); });
  // El árbol con sus regalos.
  K.tree(3.15, -2.45, 2.75);
  K.gift(2.35, -2.15, 0.34, RED, GOLD, 0.3);
  K.gift(2.62, -1.62, 0.27, '#e9dfc9', RED, -0.4);
  K.gift(3.25, -1.5, 0.38, '#1f5a3b', CREAM, 0.15);
  K.gift(3.28, -1.5, 0.2, GOLD, RED, 0.5, 0.3);
  K.gift(3.8, -1.75, 0.26, '#6b2f7d', GOLD, 0.1);
  info.segs.push([2.15, -2.4, 2.45, -1.35], [2.45, -1.35, 3.95, -1.25]);
  // El rincón de la mesa: fondue para compartir, pan, tazones y la corona de Adviento.
  at(-2.85, 0, 1.2, 0, () => {
    K.table(0, 0, 0.68, 0.74, st.cloth);
    // El caquelón de fondue sobre su llamita.
    ring(0.1, 0.008, 0, 0.83, 0, '#2a2023', M.metal, { rx: Math.PI / 2, seg: 16 });
    for (let i = 0; i < 3; i++) cyl(0.006, 0.006, 0.1, Math.cos(i * 2.09) * 0.1, 0.74, Math.sin(i * 2.09) * 0.1, '#2a2023', M.metal, { seg: 5 });
    ball(0.02, 0, 0.785, 0, new THREE.Color(1.2, 1.4, 3.0), M.light, { s: [1, 1.6, 1], seg: 6, seg2: 5 });
    lathe([[0, 0], [0.09, 0], [0.135, 0.05], [0.135, 0.1], [0.125, 0.1], [0.12, 0.08]], 0, 0.84, 0, RED, M.china, { seg: 20 });
    cyl(0.123, 0.123, 0.006, 0, 0.918, 0, '#f3cf6a', M.china, { seg: 18 });
    cyl(0.015, 0.018, 0.2, 0.2, 0.8, 0.05, RED, M.china, { rz: Math.PI / 2 - 0.15, seg: 8 });
    for (let i = 0; i < 3; i++) cyl(0.005, 0.005, 0.34, Math.cos(i * 2 + 0.6) * 0.12, 0.88, Math.sin(i * 2 + 0.6) * 0.12, i % 2 ? RED : '#3a2214', M.metal, { rz: -Math.cos(i * 2 + 0.6) * 0.75, rx: Math.sin(i * 2 + 0.6) * 0.75, seg: 5 });
    { const p = S.where(0, 0.94, 0); info.steams.push([p.x, p.y, p.z]); }
    K.plate(-0.36, 0.74, 0.2);
    for (let i = 0; i < 9; i++) box(0.04, 0.035, 0.04, -0.36 + (i % 3 - 1) * 0.05, 0.755 + (i > 6 ? 0.035 : 0), 0.2 + (Math.floor(i / 3) - 1) * 0.05, '#dba65b', M.bread, { ry: i });
    K.cup(0.32, 0.74, 0.3, RED, '#5a2f14', 1.2);
    K.cup(0.34, 0.74, -0.32, CREAM, '#5a2f14', -0.8);
    K.cup(-0.28, 0.74, -0.36, RED, '#5a2f14', -2.0);
    K.bread(-0.05, 0.74, 0.45, 1);
  });
  K.chair(-2.75, 2.35, Math.PI);
  K.chair(-1.7, 1.45, -Math.PI / 2 - 0.2);
  // Banco esquinero contra la ventana, con almohadones.
  S.on('w');
  box(0.52, 0.42, 2.5, -W / 2 + 0.28, 0.02, 1.2, '#7d4824', M.wood);
  for (let i = 0; i < 3; i++) soft(0.48, 0.1, 0.78, -W / 2 + 0.3, 0.43, 0.42 + i * 0.8, st.cloth, M.check, { r: 0.45 });
  soft(0.14, 0.38, 0.4, -W / 2 + 0.2, 0.55, 0.3, st.chair, M.wool, { rz: 0.15 });
  soft(0.14, 0.38, 0.4, -W / 2 + 0.2, 0.55, 2.1, CREAM, M.wool, { rz: 0.15 });
  info.segs.push([-W / 2 + 0.58, -0.05, -W / 2 + 0.58, 2.45], [-W / 2, -0.05, -W / 2 + 0.58, -0.05], [-W / 2, 2.45, -W / 2 + 0.58, 2.45]);
  S.on('room');
  K.lamp(-2.85, 1.95, 1.2);
  // Al lado de la puerta: esquíes, el trineo de madera, abrigos y cencerros.
  S.on('s');
  at(st.door > 0 ? -1.2 : 1.2, 0, D / 2, Math.PI, () => {
    box(1.5, 0.1, 0.04, 0, 1.72, 0.03, st.trim);
    for (let i = 0; i < 5; i++) { cyl(0.013, 0.013, 0.09, -0.6 + i * 0.3, 1.7, 0.08, GOLD, M.metal, { rx: Math.PI / 2, seg: 6 }); }
    soft(0.36, 0.85, 0.16, -0.6, 0.9, 0.13, '#8e2a26', M.wool, { r: 0.42 });
    soft(0.34, 0.78, 0.16, -0.3, 0.97, 0.13, '#2d5a7e', M.wool, { r: 0.42 });
    soft(0.09, 0.95, 0.07, 0.0, 0.8, 0.12, GOLD, M.check, { r: 0.4 });
    // Cencerros con cinta bordada.
    for (const [i, s] of [[0, 1.25], [1, 0.9]]) {
      const px = 0.32 + i * 0.3;
      box(0.05, 0.2, 0.02, px, 1.5, 0.09, RED, M.check);
      lathe([[0.02, 0.17 * s], [0.055 * s, 0.155 * s], [0.07 * s, 0.05 * s], [0.095 * s, 0], [0.085 * s, 0], [0.05 * s, 0.12 * s]], px, 1.5 - 0.16 * s, 0.1, GOLD, M.metal, { seg: 16 });
      ball(0.02 * s, px, 1.5 - 0.165 * s, 0.1, '#6b4a1c', M.metal, { seg: 7, seg2: 5 });
    }
    const p = S.where(0.45, 1.42, 0.1);
    info.bells = { x: p.x, y: p.y, z: p.z };
    for (const s of [0, 1]) { box(0.08, 1.75, 0.025, 1.0 + s * 0.12, 0.02, 0.1 + s * 0.01, s ? '#c9372c' : '#b52d24', M.wood, { rx: -0.05 }); box(0.08, 0.16, 0.025, 1.0 + s * 0.12, 1.75, 0.045, '#c9372c', M.wood, { rx: 0.5 }); }
    for (const s of [-1, 1]) { for (const b of [-0.13, 0.13]) soft(0.11, 0.24, 0.26, s * 0.32 - 0.1 + b * 0.55, 0.02, 0.24, s > 0 ? '#5a3118' : '#7b2b2b', M.wool, { r: 0.35 }); }
  });
  S.on('room');
  // Cuadro de recortes suizos (scherenschnitt) entre la ventana y el árbol, y estrellas de paja.
  S.on('e');
  at(W / 2, 0, -1.5, -Math.PI / 2, () => {
    box(0.62, 0.5, 0.03, 0, 1.55, 0.02, '#5d3216');
    quad(0.54, 0.42, 0, 1.8, 0.037, '#f6efe0', M.china);
    for (const s of [-1, 1]) { S.add(new THREE.ConeGeometry(0.05, 0.17, 3), '#16110f', M.paint, { x: s * 0.19, y: 1.74, z: 0.04 }); ball(0.035, s * 0.075, 1.72, 0.04, '#16110f', M.paint, { s: [1.5, 0.9, 0.1], seg: 8, seg2: 5 }); ball(0.018, s * 0.035, 1.76, 0.04, '#16110f', M.paint, { s: [1, 1, 0.2], seg: 7, seg2: 5 }); ring(0.035, 0.004, s * 0.03, 1.795, 0.04, '#16110f', M.paint, { arc: Math.PI, seg: 8, seg2: 4 }); }
    box(0.46, 0.018, 0.006, 0, 1.66, 0.04, '#16110f', M.paint);
  });
  S.on('room');
  K.picado(-W / 2 + 0.2, 0.25, W / 2 - 0.2, 0.25, 3.02);
  info.lamp = new THREE.Vector3(-2.85, 1.8, 1.2);
  info.tree = new THREE.Vector3(2.6, 1.4, -1.8);
  info.win = new THREE.Vector3(1.5, 1.8, -D / 2 + 0.6);
}

// ---------------------------------------------------------------- la panadería
function bakery(S, K, R, info, st) {
  const { box, cyl, ball, ring, soft, at, lathe, quad } = S;
  hearth(S, K, info, -2.35, st);
  // Mostrador con vitrina, la cafetera y la caja.
  at(1.35, 0, -1.55, 0, () => {
    box(4.0, 0.92, 0.62, 0, 0.02, 0, '#3f6a63', M.wood);
    for (let i = 0; i < 8; i++) { box(0.42, 0.66, 0.02, -1.74 + i * 0.497, 0.14, 0.32, i % 2 ? '#315650' : '#375f58', M.wood, { g: 'y' }); K.marigold(-1.74 + i * 0.497, 0.47, 0.34, 0.05); }
    box(4.12, 0.06, 0.74, 0, 0.94, 0, '#8a5128', M.wood);
    K.garland(-1.98, 0.93, 0.4, 0, 0.93, 0.41, 0.14);
    K.garland(0, 0.93, 0.41, 1.98, 0.93, 0.4, 0.14);
    // Canastos y bandejas.
    for (let i = 0; i < 3; i++) K.bread(-1.75 + i * 0.25, 1.0, 0.12 - (i % 2) * 0.22, 1);
    for (let i = 0; i < 4; i++) K.bread(-0.95 + (i % 2) * 0.3, 1.0, 0.15 - Math.floor(i / 2) * 0.26, 2, i);
    K.bread(-0.4, 1.0, 0.1, 0, 0.3);
    K.ginger(0.2, 1.0, 0, 1.25);
    K.cookies(0.68, 1.0, 0.12);
    K.bread(0.72, 1.0, -0.18, 3);
    // Cafetera de bronce con su águila de fiesta (un sombrerito rojo).
    lathe([[0, 0], [0.17, 0], [0.19, 0.03], [0.17, 0.06], [0.16, 0.4], [0.18, 0.43], [0.14, 0.5], [0.05, 0.56], [0.03, 0.62], [0, 0.63]], 1.28, 1.0, -0.06, '#d08a3a', M.metal, { seg: 24 });
    ring(0.163, 0.01, 1.28, 1.14, -0.06, GOLD, M.metal, { rx: Math.PI / 2, seg: 24 });
    for (const s of [-1, 1]) { cyl(0.012, 0.012, 0.13, 1.28 + s * 0.09, 1.13, 0.14, GOLD, M.metal, { rx: Math.PI / 2, seg: 7 }); ball(0.02, 1.28 + s * 0.09, 1.21, 0.2, '#2a1a10', M.china, { seg: 7, seg2: 5 }); }
    if (winter()) {
      S.add(new THREE.ConeGeometry(0.075, 0.17, 12), RED, M.wool, { x: 1.28, y: 1.71, z: -0.06, rz: 0.25 });
      ball(0.028, 1.31, 1.8, -0.06, '#fff', M.wool, { seg: 7, seg2: 5 });
    }
    K.cup(1.19, 1.0, 0.2, RED, '#5a2f14', 0.5);
    K.cup(1.42, 1.0, 0.2, CREAM, '#5a2f14', -0.4);
    for (let i = 0; i < 4; i++) K.cup(1.72, 1.0 + (i % 2) * 0.1, -0.12 + Math.floor(i / 2) * 0.17, i % 3 ? RED : CREAM, '#2a1208', 1.2 + i, false);
    K.blob(0, 0, 2.2, 0.5, 0.7);
  });
  info.segs.push([-0.72, -1.15, 3.42, -1.15], [-0.72, -1.95, -0.72, -1.15], [-0.72, -1.95, 3.42, -1.95], [3.42, -1.95, 3.42, -1.15]);
  // Estantes de panes en la pared del fondo.
  S.on('n');
  at(1.55, 0, -D / 2, 0, () => {
    box(4.1, 1.9, 0.04, 0, 0.98, 0.02, '#6b3a1c', M.plank, { g: 'y' });
    for (let f = 0; f < 4; f++) {
      const y = 1.02 + f * 0.46;
      box(4.1, 0.045, 0.36, 0, y - 0.045, 0.2, '#8a5128', M.wood);
      for (let i = 0; i < 11; i++) K.bread(-1.85 + i * 0.37, y, 0.2, [0, 3, 1, 4, 2][(i + f * 2) % 5], 0);
    }
    for (const s of [-1, 0, 1]) box(0.05, 1.9, 0.38, s * 2.03, 0.98, 0.2, '#7d4824', M.wood);
    K.garland(-2.0, 2.96, 0.38, 2.0, 2.96, 0.38, 0.1);
  });
  // Mesitas con café junto a las ventanas.
  S.on('w');
  at(-W / 2, 0, 1.2, Math.PI / 2, () => K.window(0, 1.72, 0, 1.5, 1.25, 1 + R() * 9, st.cloth));
  cuckooClock(S, K, info, 'w', -W / 2, 1.75, -1.0, Math.PI / 2);
  S.on('e');
  at(W / 2, 0, 1.2, -Math.PI / 2, () => K.window(0, 1.72, 0, 1.5, 1.25, 1 + R() * 9, st.cloth));
  S.on('room');
  for (const [x, z] of [[-2.9, 1.3], [2.9, 1.3]]) {
    K.table(x, z, 0.52, 0.72, st.cloth);
    K.cup(x - 0.2, 0.72, z + 0.16, RED, '#5a2f14', 2);
    K.cup(x + 0.22, 0.72, z - 0.14, RED, '#3a1c0e', -0.6);
    K.plate(x + 0.08, 0.72, z + 0.24, 0.11);
    K.bread(x + 0.08, 0.735, z + 0.24, 1);
    K.candle(x, 0.72, z - 0.02, 0.15, RED, 0.03);
    for (let i = 0; i < 6; i++) ball(0.045, x + Math.cos(i * 1.05) * 0.08, 0.745, z - 0.02 + Math.sin(i * 1.05) * 0.08, FIR, M.fir, { seg: 6, seg2: 4, k: 0.3 });
    K.chair(x - 0.95, z + 0.1, Math.PI / 2);
    K.chair(x + 0.95, z - 0.1, -Math.PI / 2);
    K.lamp(x, 1.95, z);
  }
  S.add(new THREE.CircleGeometry(1.35, 44).rotateX(-Math.PI / 2), RED, M.rug, { x: -0.1, y: 0.032, z: 0.9, g: 'x' });
  info.rug = [-0.1, 0.9];
  K.armchair(-1.35, -1.35, -2.45, st.chair, st.cloth);
  at(-3.6, 0, -1.9, 0, () => { soft(0.62, 0.13, 0.56, 0, 0.03, 0, '#8d2f3a', M.wool, { r: 0.46 }); K.blob(0, 0, 0.42, 0.4, 0.55); K.cat(0, 0.13, 0, 0.4, st.cat); K.solid(0, 0, 0.3); });
  K.tree(3.65, 2.75, 2.0);
  K.gift(3.0, 2.95, 0.26, RED, GOLD, 0.4);
  // Pizarra con el menú, dibujado: una taza, un pan de muerto y un corazón.
  S.on('e');
  at(W / 2, 0, -0.55, -Math.PI / 2, () => {
    box(0.95, 1.0, 0.05, 0, 1.3, 0.03, '#7d4824', M.wood);
    quad(0.83, 0.88, 0, 1.8, 0.058, '#1d2a26', M.plaster);
    const w = '#efe9dc';
    ring(0.06, 0.007, -0.24, 2.06, 0.062, w, M.paint, { arc: Math.PI, rz: Math.PI, seg: 10, seg2: 4 });
    box(0.13, 0.008, 0.006, -0.24, 2.06, 0.062, w, M.paint);
    ring(0.055, 0.007, -0.24, 1.8, 0.062, w, M.paint, { seg: 14, seg2: 4 });
    for (const q of [0, 1]) box(0.1, 0.007, 0.006, -0.24, 1.797, 0.062, w, M.paint, { rz: q * 1.57 + 0.78 });
    for (const s of [-1, 1]) ring(0.028, 0.007, -0.24 + s * 0.026, 1.56, 0.062, '#d8444c', M.paint, { arc: Math.PI, seg: 8, seg2: 4 });
    for (const s of [-1, 1]) box(0.075, 0.009, 0.006, -0.24 + s * 0.026, 1.53, 0.062, '#d8444c', M.paint, { rz: s * 0.86 });
    for (let i = 0; i < 3; i++) for (let q = 0; q < 6; q++) box(0.028 + (q % 3) * 0.008, 0.009, 0.006, -0.06 + q * 0.062, 2.04 - i * 0.26 + Math.sin(q * 2.2 + i) * 0.006, 0.062, w, M.paint);
  });
  S.on('room');
  K.picado(-W / 2 + 0.2, 0.1, W / 2 - 0.2, 0.1, 3.02);
  info.lamp = new THREE.Vector3(2.0, 1.95, 0.7);
  info.tree = new THREE.Vector3(-2.4, 1.9, 1.3);
  info.win = new THREE.Vector3(W / 2 - 0.6, 1.8, 1.2);
}

const STYLES = [
  { floor: '#9a6236', wall: 'plaster', wallCol: '#e8d8b8', low: '#96592e', trim: '#63351a', doorCol: '#8c2822', cloth: RED, chair: '#8b3a34', cat: '#c77b3a' },
  { floor: '#8a5429', wall: 'logs', wallCol: '#a5683a', low: '#8c5129', trim: '#5a2f16', doorCol: '#2c5a3f', cloth: '#22593a', chair: '#34694c', cat: '#57504f' },
  { floor: '#a87246', wall: 'planks', wallCol: '#c08a55', low: '#3f6a78', trim: '#6b3d20', doorCol: '#28526b', cloth: '#1f4f86', chair: '#c9b48c', cat: '#d9cbb8' },
  { floor: '#96592e', wall: 'plaster', wallCol: '#efdcb4', low: '#7d4824', trim: '#5a2f16', doorCol: '#8c2822', cloth: RED, chair: '#8b3a34', cat: '#c77b3a' },
];

function glowPoints(list, tex, glowScale) {
  const n = list.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((q) => q.slice(0, 3)), 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(list.flatMap((q) => q.slice(4, 7)), 3));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(list.flatMap((q) => [q[3], q[7]]), 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime, uH: glowScale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; uniform float uH; attribute vec3 aC; attribute vec2 aR; varying vec3 vC;
      void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); float f = aR.y > 0.0 ? 0.86 + 0.14 * sin(uTime * 8.0 + position.x * 21.0 + position.z * 9.0) : 1.0; vC = aC * f;
      v.xyz *= 1.0 - 0.05 / max(length(v.xyz), 0.2); gl_Position = projectionMatrix * v; gl_PointSize = aR.x * f * uH * projectionMatrix[1][1] / max(0.4, -v.z); }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = clamp(1.0 - d, 0.0, 1.0); gl_FragColor = vec4(vC * a * a * a * 0.62, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 4;
  void n; void tex;
  return m;
}
function steamPoints(list, uH) {
  const PUFF = 7;
  const pos = [];
  const sd = [];
  for (const [x, y, z] of list) for (let i = 0; i < PUFF; i++) { pos.push(x, y, z); sd.push(i / PUFF + (x * 7.7 + z * 3.1) % 1, (x * 5.3 + z * 9.7 + i) % 6.28); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime, uH }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime; uniform float uH; attribute vec2 aS; varying float vA;
      void main(){ float t = fract(uTime * 0.27 + aS.x); vec3 p = position; p.y += t * 0.34; p.x += sin(t * 5.0 + aS.y + uTime * 0.4) * 0.03 * t; p.z += cos(t * 4.0 + aS.y) * 0.025 * t;
      vA = smoothstep(0.0, 0.2, t) * (1.0 - t); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = (0.05 + t * 0.13) * uH * projectionMatrix[1][1] / max(0.4, -v.z); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = clamp(1.0 - d, 0.0, 1.0); gl_FragColor = vec4(vec3(0.95, 0.86, 0.76), a * a * vA * 0.3);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}
// La noche de afuera, alrededor de la maqueta: azul profundo, copos grandes y desenfocados y un resplandor cálido abajo.
function nightDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(38, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime, uFrost, ...DAY_U },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uTime; uniform float uFrost; uniform float uDay; uniform vec3 uSkyLo; uniform vec3 uSkyHi; varying vec3 vD;
      float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = mix(vec3(0.05, 0.045, 0.13), vec3(0.018, 0.024, 0.085), smoothstep(-0.3, 0.6, d.y));
        c = mix(c, mix(uSkyLo, uSkyHi, smoothstep(-0.3, 0.6, d.y)) * 0.55, uDay * 0.85);
        c += vec3(0.16, 0.07, 0.03) * smoothstep(-0.2, -1.0, d.y);
        vec2 q = vec2(atan(d.x, d.z + 1e-5) * 3.0, d.y * 5.0);
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          vec2 g = q * (2.0 + fk * 1.6) + vec2(sin(uTime * 0.2 + fk) * 0.3, uTime * (0.32 + fk * 0.1) * mix(-0.35, 1.0, uFrost)); // en verde no nieva: suben lucecitas doradas, pocas
          vec2 id = floor(g);
          vec2 o = vec2(h1(id + fk * 7.0), h1(id + 13.0 + fk)) * 0.5 + 0.25;
          float r = 0.05 + 0.13 * h1(id + 29.0);
          c += mix(vec3(1.0, 0.62, 0.2), vec3(0.5, 0.6, 0.95), uFrost) * smoothstep(r, r * 0.4, length(fract(g) - o)) * step(mix(0.82, 0.4, uFrost), h1(id + 41.0)) * mix(0.2 * (0.6 + 0.4 * sin(uTime + 40.0 * h1(id))), 0.16, uFrost);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

function aoTexture(blobs) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 214;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  for (const [x, z, hx, hz, k] of blobs) {
    g.save();
    g.translate((x / W + 0.5) * c.width, (z / D + 0.5) * c.height);
    g.scale((hx * 1.35 * c.width) / W, (hz * 1.35 * c.height) / D);
    const gr = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    gr.addColorStop(0, `rgba(0,0,0,${k})`);
    gr.addColorStop(0.55, `rgba(0,0,0,${k * 0.72})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}

// ---------------------------------------------------------------- armar una casa
// `house`: { x, z, rot, type, h } (village.js). `photo`: textura de la huellita que preside el hogar.
export function createChalet({ house, photo = null, height = 800 }) {
  const R = rng(house.h);
  const ti = Math.max(0, ['house_a', 'house_b', 'house_c', 'house_d'].indexOf(house.type));
  const st = { ...STYLES[ti], door: 1.35 };
  const info = { glows: [], steams: [], blobs: [], circles: [], segs: [], seats: [], thin: [], catParts: [] };
  const S = shop();
  const K = kitOf(S, R, info);
  shell(S, K, R, st);
  const isBakery = ti === 3;
  (isBakery ? bakery : home)(S, K, R, info, st);

  const group = new THREE.Group();
  group.name = 'chalet';
  group.position.set(house.x, 0, house.z);
  group.rotation.y = house.rot;
  const ao = aoTexture(info.blobs);
  const uniforms = {
    ...DAY_U, uTime, uFrost, uEye: { value: new THREE.Vector3(0, 2, 5) }, uFlick: { value: 0.5 }, uAO: { value: ao },
    uFireP: { value: info.fire }, uLampP: { value: info.lamp }, uTreeP: { value: info.tree }, uWinP: { value: info.win },
  };
  const mat = roomMaterial(uniforms, THREE.FrontSide);
  const thinMat = roomMaterial(uniforms, THREE.DoubleSide);
  thinMat.defines = { TWO: 1 };
  const meshes = {};
  for (const [k, list] of Object.entries(S.bins)) {
    if (!list.length) continue;
    meshes[k] = new THREE.Mesh(mergeGeometries(list), mat);
    meshes[k].frustumCulled = false;
    group.add(meshes[k]);
  }
  const thin = new THREE.Mesh(mergeGeometries(info.thin), thinMat);
  thin.frustumCulled = false;
  group.add(thin);
  // Lo que se mueve: la gata, el péndulo y el pajarito. Cada uno con su pose para que la luz le caiga bien.
  const movers = [];
  const mover = (list) => {
    const m2 = roomMaterial({ ...uniforms, uPose: { value: new THREE.Matrix4() } }, THREE.FrontSide);
    m2.defines = { LOCAL: 1 };
    const m = new THREE.Mesh(mergeGeometries(list), m2);
    m.frustumCulled = false;
    group.add(m);
    movers.push(m);
    return m;
  };
  const cat = mover(info.catParts);
  cat.position.set(info.cat.x, info.cat.y, info.cat.z);
  cat.rotation.y = info.cat.ry;
  const pend = [];
  S.cyl(0.006, 0.006, 0.34, 0, -0.34, 0.06, GOLD, M.metal, { seg: 5, to: pend });
  S.cyl(0.05, 0.05, 0.014, 0, -0.36, 0.06, GOLD, M.metal, { rx: Math.PI / 2, seg: 16, to: pend });
  const pendulum = mover(pend);
  pendulum.position.set(info.clock.x, info.clock.y, info.clock.z);
  pendulum.rotation.set(0, info.clock.ry, 0, 'YXZ');
  const bp = [];
  S.ball(0.032, 0, 0, 0, '#2f7fae', M.wool, { s: [1, 1, 1.35], seg: 9, seg2: 7, to: bp });
  S.ball(0.024, 0, 0.026, 0.032, '#3a90c4', M.wool, { seg: 8, seg2: 6, to: bp });
  S.add(new THREE.ConeGeometry(0.009, 0.03, 6), '#f0a020', M.paint, { y: 0.026, z: 0.064, rx: Math.PI / 2, to: bp });
  const bird = mover(bp);
  bird.rotation.y = info.clock.ry;
  const uH = { value: height };
  const gl = glowPoints(info.glows, null, uH);
  const sm = steamPoints(info.steams, uH);
  const dome = nightDome();
  group.add(gl, sm, dome);
  if (photo) {
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(info.photo.w, info.photo.h), new THREE.MeshBasicMaterial({ map: photo, fog: false, color: new THREE.Color(0.82, 0.74, 0.66) }));
    ph.position.set(info.photo.x, info.photo.y, info.photo.z);
    const im = photo.image;
    // Recorte al centro para el marco casi cuadrado (en las UV: la textura es compartida).
    if (im?.width) {
      const a = im.width / im.height / (info.photo.w / info.photo.h);
      const uv = ph.geometry.attributes.uv;
      for (let i = 0; i < 4; i++) { if (a > 1) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) / a); else uv.setY(i, 0.56 + (uv.getY(i) - 0.5) * a - 0.0); }
      for (let i = 0; i < 4; i++) uv.setY(i, Math.min(1, Math.max(0, uv.getY(i))));
    }
    meshes.n.add(ph);
  }
  // Cosas que se tocan (cajas que no se dibujan).
  const pickables = [];
  const hitMat = new THREE.MeshBasicMaterial();
  const hit = (kind, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
    m.position.set(x, y, z);
    m.visible = false;
    m.userData.kind = kind;
    group.add(m);
    pickables.push(m);
    return m;
  };
  hit('floor', 0, 0, 0, W, 0.04, D);
  hit('cat', info.cat.x, info.cat.y + 0.12, info.cat.z, 0.6, 0.45, 0.55);
  hit('clock', info.clock.x, info.clock.y, info.clock.z, 0.75, 1.5, 0.75);
  if (info.bells) hit('bells', info.bells.x, info.bells.y, info.bells.z, 0.75, 0.6, 0.5);
  hit('door', st.door, 1.1, D / 2 - 0.08, 1.2, 2.2, 0.2);
  hit('photo', info.photo.x, info.photo.y, info.photo.z, 0.9, 0.95, 0.12);
  group.updateMatrixWorld(true);
  const seats = info.seats.map((s, i) => {
    const h = hit('seat', s.at.x, 0.5, s.at.z, 0.95, 1.1, 0.95);
    const seat = { seat: s.at.clone().applyMatrix4(group.matrixWorld), heading: s.heading + house.rot, fire: true, i };
    h.userData.seat = seat;
    return seat;
  });
  group.updateMatrixWorld(true);
  const w2 = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(group.matrixWorld);
  const seg = ([a, b, c, d]) => { const p = w2(a, b); const q = w2(c, d); return [p.x, p.z, q.x, q.z]; };
  const hw = W / 2;
  const hd = D / 2;
  // Los choques, en el mundo. `box` dice hasta dónde llega el cuarto (para la cámara y para que nadie se escape).
  const inside = {
    segments: [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd], ...info.segs].map(seg),
    circles: info.circles.map(([x, z, r]) => { const p = w2(x, z); return { x: p.x, z: p.z, r }; }),
    out: (x, z) => { const p = group.worldToLocal(new THREE.Vector3(x, 0, z)); return Math.abs(p.x) > hw - 0.3 || Math.abs(p.z) > hd - 0.3; },
  };
  const eye = new THREE.Vector3();
  let cuck = -1;
  group.traverse((o) => { if (o.userData.kind === undefined) o.layers.set(INSIDE); });
  return {
    group, pickables, seats, inside, isBakery,
    fire: group.localToWorld(info.fire.clone()),
    cat: group.localToWorld(cat.position.clone()),
    clock: group.localToWorld(new THREE.Vector3(info.clock.x, info.clock.y, info.clock.z)),
    enterAt: w2(st.door, hd - 1.05),
    lookAt: w2(-0.4, -hd),
    doorAt: w2(st.door, hd - 0.5),
    // Mirando desde la puerta hacia el fuego: por dónde entra la cámara.
    yaw: house.rot,
    counterAt: isBakery ? w2(1.35, -0.75) : null,
    setHeight(h) { uH.value = h; },
    cuckoo() { if (cuck >= 0) return false; cuck = 0; return true; },
    update(dt, t, camera) {
      eye.copy(camera.position);
      group.worldToLocal(eye);
      uniforms.uEye.value.copy(eye);
      uniforms.uFlick.value = 0.5 + 0.28 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1) + 0.22 * Math.sin(t * 13.7 + Math.sin(t * 5.1));
      // Se esconde la pared que queda entre la cámara y el cuarto.
      if (meshes.n) meshes.n.visible = eye.z > -hd + 0.1;
      if (meshes.s) meshes.s.visible = eye.z < hd - 0.1;
      if (meshes.e) meshes.e.visible = eye.x < hw - 0.1;
      if (meshes.w) meshes.w.visible = eye.x > -hw + 0.1;
      pendulum.visible = bird.visible = meshes.w.visible;
      const br = Math.sin(t * 1.5);
      cat.scale.set(1 + br * 0.012, 1 + br * 0.035, 1 + br * 0.012);
      pendulum.rotation.z = Math.sin(t * 3.4) * 0.24;
      let out = 0;
      if (cuck >= 0) { cuck += dt; out = Math.max(0, Math.sin(Math.min(cuck / 2.4, 1) * Math.PI)) ** 0.4; if (cuck > 2.4) cuck = -1; }
      const cr = info.clock.ry;
      const bz = 0.12 + out * 0.17;
      bird.position.set(info.clock.x + Math.sin(cr) * bz, info.clock.y + 0.345 + (cuck >= 0 ? Math.abs(Math.sin(cuck * 5.2)) * 0.012 : 0), info.clock.z + Math.cos(cr) * bz);
      for (const m of movers) { m.updateMatrix(); m.material.uniforms.uPose.value.copy(m.matrix); }
    },
    dispose() {
      group.removeFromParent();
      group.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material.map !== photo) o.material.dispose(); else if (o.material) o.material.dispose(); });
      ao.dispose();
    },
  };
}
