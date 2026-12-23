// Los alebrijes de luz: bichos de madera pintada, como los de los talleres de Oaxaca y Linares, pero vivos y encendidos por
// dentro. Andan sueltos lejos del jardín. Si te ven a pie se te acercan, se sientan a esperarte y se dejan montar: con ellos
// se corre por el mundo infinito mucho más rápido y se dan saltos larguísimos con las alas abiertas. Delante de sus patas va
// apareciendo un camino de pétalos hasta el próximo lugar que no conocés.
//
// Son invento propio (nada de películas): tres formas (`KINDS`) armadas con el mismo esqueleto y las mismas marchas de las
// mascotas (petRig.js), más alas de plumas que se cierran como un abanico, cola larga y cuernitos florecidos. Los dibujos de
// la piel son una cuenta en el shader. Se baja recién cuando hace falta (main.js → `ensureAlebrije`).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPet, lookFor } from './petRig.js';
import { rand } from './world.js';
import { DAY_U, DAY_GLSL } from './daylight.js';

export const SCALE = 2.9; // de tamaño mascota a tamaño caballito
export const KINDS = [
  { id: 'zorra', name: 'la zorra de las plumas', look: { species: 'perro', look: { fur: 'negro', pattern: 'solid', ears: 'big', coat: 'short', tail: 'bob', snout: 'long', size: 'm', eyes: 'amber', wear: 'nada' } }, base: ['#3a0f5e', '#8a1457'], horns: 0, wing: 1 },
  { id: 'gato', name: 'el gato de los cuernos florecidos', look: { species: 'gato', look: { fur: 'negro', pattern: 'solid', ears: 'up', coat: 'short', tail: 'bob', size: 'xl', eyes: 'amber', wear: 'nada' } }, base: ['#0d2f66', '#0a6a70'], horns: 1, wing: 1.05 },
  { id: 'liebre', name: 'la liebre del monte', look: { species: 'otro', look: { fur: 'negro', pattern: 'solid', coat: 'short', tail: 'bob', size: 'xl', eyes: 'blue', wear: 'nada' } }, base: ['#7a1f10', '#5a1466'], horns: 0.72, wing: 1.1 },
];

// Los dibujos: bandas a lo largo del cuerpo, cada una con su motivo (puntos, zigzag, flores, escamas). `q` en metros de
// mascota; devuelve en x cuánta pintura hay y en y qué color le toca.
const FOLK = /* glsl */ `
  float ah(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  vec3 paint(float k){
    k = fract(k) * 6.0;
    vec3 a = vec3(1.0, 0.36, 0.04), b = vec3(1.0, 0.1, 0.42), c = vec3(0.04, 0.82, 0.78), d = vec3(1.0, 0.78, 0.1), e = vec3(0.42, 0.95, 0.2), f = vec3(0.62, 0.3, 1.0);
    return k < 1.0 ? a : k < 2.0 ? c : k < 3.0 ? b : k < 4.0 ? d : k < 5.0 ? f : e;
  }
  float ln(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
  vec2 folk(vec2 q, float aa){
    float f = q.x * 5.2 + sin(q.y * 11.0) * 0.16;
    float i = floor(f), u = fract(f);
    float kind = floor(ah(i + 3.0) * 4.0);
    float w = u / 5.2, A = aa;
    // El filete doble que separa las bandas.
    float edge = min(u, 1.0 - u) / 5.2;
    float m = ln(edge - 0.004, 0.0032, A);
    float col = ah(i * 1.7 + 0.3);
    vec2 r = vec2(m, col);
    float in_ = smoothstep(0.012, 0.016, edge);
    if (kind < 1.0) { // puntos de pincel, grandes y chicos
      vec2 g = vec2((w - 0.096) / 0.036, q.y / 0.036); vec2 c = fract(g + 0.5) - 0.5; float id = floor(g.x + 0.5) + floor(g.y + 0.5);
      float R = mod(id, 2.0) < 0.5 ? 0.3 : 0.15;
      float d = length(c) * 0.036;
      m = 1.0 - smoothstep(R * 0.036 - A, R * 0.036 + A, d);
      m = max(m, ln(d - 0.0145, 0.0013, A) * step(0.2, R));
      col = ah(id * 0.37 + i);
    } else if (kind < 2.0) { // zigzag triple
      float z = abs(fract(q.y / 0.07) - 0.5) * 0.07;
      float d = mod(w + z + 0.5, 0.042) - 0.021;
      m = ln(d, 0.0062, A);
      col = ah(floor((w + z + 0.5) / 0.042) + i * 3.0);
    } else if (kind < 3.0) { // flores
      vec2 g = vec2((w - 0.096) / 0.104, q.y / 0.104); vec2 c = (fract(g + 0.5) - 0.5) * 0.104; vec2 id = floor(g + 0.5);
      float a = atan(c.y, c.x + 1e-5), d = length(c);
      float pet = 0.026 + 0.017 * abs(cos(a * 4.0));
      m = (1.0 - smoothstep(pet - A, pet + A, d)) * smoothstep(0.013 - A, 0.013 + A, d) * (0.65 + 0.35 * smoothstep(0.1, 0.4, abs(cos(a * 4.0))));
      float core = 1.0 - smoothstep(0.009 - A, 0.009 + A, d);
      col = mix(ah(id.y * 2.3 + i), 0.55, core);
      m = max(m, core);
    } else { // escamas
      vec2 g = vec2(w / 0.04, q.y / 0.05); g.y += 0.5 * mod(floor(g.x), 2.0); vec2 c = vec2(fract(g.x), fract(g.y) - 0.5);
      float d = length(vec2(c.x * 0.8, c.y));
      m = ln(d - 0.46, 0.045, A * 20.0) + (1.0 - smoothstep(0.07, 0.11, length(c - vec2(0.3, 0.0))));
      col = ah(floor(g.x) * 1.3 + i);
    }
    m *= in_;
    return m > r.x ? vec2(m, col) : r;
  }`;
const LIGHT = /* glsl */ `
  uniform float uTime; uniform float uShow; uniform float uPulse; uniform vec3 uA; uniform vec3 uB;
  ${DAY_GLSL}${FOLK}
  float dn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = dot(i, vec3(1.0, 57.0, 113.0));
    return mix(mix(mix(ah(n), ah(n + 1.0), f.x), mix(ah(n + 57.0), ah(n + 58.0), f.x), f.y), mix(mix(ah(n + 113.0), ah(n + 114.0), f.x), mix(ah(n + 170.0), ah(n + 171.0), f.x), f.y), f.z); }
  // Aparece y se va deshaciéndose en luz, con el borde encendido.
  vec3 appear(vec3 c, vec3 p){
    float k = dn(p * 26.0) * 0.8 + dn(p * 60.0) * 0.2 - uShow * 1.12 + 0.06;
    if (k > 0.0) discard;
    return c + vec3(2.2, 1.3, 0.5) * smoothstep(-0.09, 0.0, k) * step(uShow, 0.999);
  }`;

function skin(uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 color; attribute vec2 aFx;
      varying vec3 vCol; varying vec3 vNo; varying vec3 vNw; varying vec3 vVw; varying vec3 vP; varying float vFur;
      void main(){
        vCol = color; vFur = aFx.y; vP = position; vNo = normal;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.0);
        vNw = inverseTransformDirection(transformedNormal, viewMatrix);
        vVw = cameraPosition - w.xyz;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying vec3 vNo; varying vec3 vNw; varying vec3 vVw; varying vec3 vP; varying float vFur;
      ${LIGHT}
      void main(){
        vec3 N = normalize(vNw), V = normalize(vVw), No = normalize(vNo);
        float up = 0.5 + 0.5 * N.y;
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float rim = (1.0 - ndv) * (1.0 - ndv);
        float px = length(fwidth(vP));
        float aa = clamp(px * 0.8, 0.0006, 0.02);
        vec3 base = mix(uA, uB, smoothstep(0.1, 0.75, vP.y + vP.z * 0.35));
        vec3 c;
        if (vCol.g < max(vCol.r, vCol.b) * 1.3 + 0.004) c = vCol * (0.45 + 0.75 * up) + vec3(0.02); // ojos, nariz
        else {
          // De costado, a lo largo del cuerpo; de arriba y de frente, su propia vista (se funden en los bordes).
          vec3 w = No * No; w = w * w; w /= (w.x + w.y + w.z);
          vec2 s = folk(vec2(vP.z, vP.y), aa), t = folk(vec2(vP.z, vP.x + 0.026), aa), f = folk(vec2(vP.y * 0.8 + 3.0, vP.x + 0.026), aa);
          // Las patas llevan anillos.
          float leg = 1.0 - smoothstep(0.2, 0.28, vP.y);
          float ring = fract(vP.y / 0.046);
          vec2 g = vec2(ln((ring - 0.5) * 0.046, 0.0075, aa), ah(floor(vP.y / 0.046) + 5.0));
          vec3 p = paint(s.y) * s.x * w.x + paint(t.y) * t.x * w.y + paint(f.y) * f.x * w.z;
          p = mix(p, paint(g.y) * g.x, leg);
          float soft = clamp(1.6 - px * 130.0, 0.35, 1.0); // de lejos, los dibujos se empastan (sin titilar)
          // La luz corre por adentro, de la cola a la cabeza.
          float run = 0.72 + 0.4 * sin(vP.z * 7.0 - uTime * 1.7) + uPulse;
          c = dayLit(base * (0.16 + 0.5 * up * up)) * (1.0 + uDay * 1.1);
          c = mix(c, c * 0.45, clamp(max(s.x * w.x + t.x * w.y + f.x * w.z, g.x * leg), 0.0, 1.0) * 0.7);
          c += p * soft * run * mix(1.05, 0.78, uDay) * (0.5 + 0.5 * up);
          c += mix(uB, vec3(1.0, 0.62, 0.3), 0.5) * rim * (0.55 + 0.4 * uPulse);
        }
        gl_FragColor = vec4(appear(c, vP), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.userData.u = { uPulse: { value: 0 }, uInner: { value: 0 }, uRim: { value: new THREE.Color() } }; // lo que el animador espera tocar
  return mat;
}

// Más cortes hacia la punta: que la pluma termine redonda.
function tipped(g, axis) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p[`get${axis}`](i); p[`set${axis}`](i, 1 - Math.pow(1 - t, 1.7)); }
  return g;
}

// ---------- las alas ----------
// Cada pluma es una hoja acostada a lo largo de +x; el shader la gira en el plano del ala (abanico) y la curva.
function wingGeometry(k) {
  const parts = [];
  const ROWS = [[9, 0.95, 0.15], [7, 0.62, 0.13], [5, 0.36, 0.11]];
  ROWS.forEach(([n, len, wide], row) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const g = tipped(new THREE.PlaneGeometry(1, 1, 12, 2).translate(0.5, 0, 0).rotateX(-Math.PI / 2), 'X');
      const c = g.attributes.position.count;
      const L = len * k * (0.66 + 0.34 * Math.sin(0.55 + t * 2.0));
      const fan = new Float32Array(c * 4);
      const id = new Float32Array(c * 2);
      for (let j = 0; j < c; j++) { fan.set([-0.42 + t * 1.75, L, wide * k, row * 0.012 + i * 0.0015], j * 4); id.set([(row * 0.31 + i * 0.137) % 1, t], j * 2); }
      g.setAttribute('aFan', new THREE.BufferAttribute(fan, 4));
      g.setAttribute('aId', new THREE.BufferAttribute(id, 2));
      parts.push(g);
    }
  });
  const g = mergeGeometries(parts);
  g.deleteAttribute('normal');
  return g;
}
const wingMat = (uniforms, side) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uSide: { value: side } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aFan; attribute vec2 aId; uniform float uOpen; uniform float uTime; uniform float uSide; uniform float uFlap;
    varying vec2 vQ; varying vec2 vId; varying vec3 vP; varying float vUp;
    void main(){
      vId = aId;
      float t = position.x;
      vQ = vec2(t, position.z * 2.0);
      // La pluma: angosta en la base, llena en el medio y redondeada en la punta.
      float e = max(t - 0.86, 0.0) / 0.14;
      float w = aFan.z * (0.24 + 0.76 * smoothstep(0.0, 0.62, t)) * (1.0 - 0.14 * smoothstep(0.6, 0.86, t)) * sqrt(max(0.0, 1.0 - e * e));
      vec3 p = vec3(t * aFan.y, aFan.w + 0.03 * (1.0 - vQ.y * vQ.y), position.z * w);
      // Cerrada, todas miran para atrás; abierta, se despliegan en abanico.
      float a = mix(1.42 + aId.y * 0.2, aFan.x, uOpen);
      p.y += (0.34 * t - 0.42 * t * t) * aFan.y * mix(0.2, 1.0, uOpen) - uFlap * t * t * aFan.y * 0.34;
      p.y += sin(uTime * 2.1 + aId.x * 20.0 + t * 3.0) * 0.012 * t;
      p.xz = vec2(p.x * cos(a) + p.z * sin(a), p.z * cos(a) - p.x * sin(a));
      p.x *= uSide;
      vP = p + vec3(aId.x * 9.0, 0.0, 0.0);
      vUp = 1.0 - 0.5 * aId.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vQ; varying vec2 vId; varying vec3 vP; varying float vUp;
    ${LIGHT}
    void main(){
      float t = vQ.x, y = abs(vQ.y);
      float aa = fwidth(vQ.y) * 0.8 + 0.01;
      vec3 A = paint(vId.x), B = paint(vId.x + 0.36);
      vec3 c = dayLit(mix(uA, A * 0.32, smoothstep(0.1, 1.0, t)) * (0.4 + 0.45 * vUp));
      float vein = 1.0 - smoothstep(0.05, 0.05 + aa * 2.0, y);
      float barbs = ln(fract(t * 9.0 - y * 1.6) - 0.5, 0.13, aa * 2.5) * step(y, 0.86) * step(0.09, y) * smoothstep(0.16, 0.3, t) * (1.0 - smoothstep(0.62, 0.7, t));
      float rimL = smoothstep(0.8 - aa, 0.8 + aa, y);
      // El ojo de la punta: anillos, como el de un pavo real.
      float d = length(vec2((t - 0.8) * 3.6, vQ.y * 0.95));
      float eye = 1.0 - smoothstep(0.24, 0.24 + aa, d);
      float ring = ln(d - 0.42, 0.07, aa) + ln(d - 0.64, 0.035, aa);
      float glow = 0.75 + 0.3 * sin(uTime * 1.7 + vId.y * 5.0 - t * 3.0) + uPulse;
      float k = mix(1.0, 0.74, uDay);
      c += A * (barbs * 0.62 + rimL * 0.5 + vein * 0.5) * glow * k + B * ring * glow * k + vec3(1.0, 0.82, 0.4) * eye * glow * k;
      gl_FragColor = vec4(appear(c, vP * 1.2), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// ---------- la cola de plumas largas ----------
function tailGeometry() {
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const g = tipped(new THREE.PlaneGeometry(1, 1, 2, 18).rotateX(-Math.PI / 2).translate(0, 0, 0.5), 'Z');
    const c = g.attributes.position.count;
    const id = new Float32Array(c * 3);
    for (let j = 0; j < c; j++) id.set([(i - 3) / 3, (i * 0.217 + 0.1) % 1, 0.86 + 0.42 * (1 - Math.abs(i - 3) / 3)], j * 3);
    g.setAttribute('aId', new THREE.BufferAttribute(id, 3));
    g.deleteAttribute('normal');
    parts.push(g);
  }
  return mergeGeometries(parts);
}
const tailMat = (uniforms) => new THREE.ShaderMaterial({
  uniforms,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 aId; uniform float uTime; uniform float uFlow; uniform float uSwing;
    varying vec2 vQ; varying float vId; varying vec3 vP;
    void main(){
      float t = position.z;
      vQ = vec2(t, position.x * 2.0);
      vId = aId.y;
      float e = max(t - 0.88, 0.0) / 0.12;
      float w = (0.05 * (0.35 + 0.65 * smoothstep(0.0, 0.4, t)) + 0.05 * smoothstep(0.72, 0.88, t)) * sqrt(max(0.0, 1.0 - e * e));
      float L = aId.z;
      // Quieto, cae en arco hasta casi el suelo; corriendo, vuela para atrás y ondea.
      float fall = mix(0.62, 0.1, uFlow);
      float wave = sin(t * 5.0 - uTime * mix(1.4, 7.0, uFlow) + aId.x * 1.2) * t * mix(0.035, 0.085, uFlow);
      vec3 p = vec3(position.x * w * 2.0, 0.0, 0.0);
      p.x += aId.x * t * mix(0.24, 0.3, uFlow) + uSwing * t * t * 0.5 + wave * 0.7;
      p.y = (0.34 * t - (0.34 + fall) * t * t) * L + wave * 0.5 + aId.x * aId.x * -0.04 * t;
      p.z = -(t * 0.92 - 0.12 * t * t) * L;
      vP = p + aId.y * 5.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vQ; varying float vId; varying vec3 vP;
    ${LIGHT}
    void main(){
      float t = vQ.x, y = abs(vQ.y);
      float aa = fwidth(vQ.y) * 0.8 + 0.01;
      vec3 A = paint(vId), B = paint(vId + 0.4);
      float d = length(vec2((t - 0.9) * 9.0, vQ.y * 0.9));
      float eye = 1.0 - smoothstep(0.26, 0.26 + aa, d);
      float ring = ln(d - 0.5, 0.1, aa);
      float ch = ln(fract(t * 16.0 - y * 0.8) - 0.5, 0.16, aa * 2.0) * (1.0 - smoothstep(0.7, 0.78, t));
      float glow = 0.8 + 0.3 * sin(uTime * 2.0 - t * 6.0 + vId * 9.0) + uPulse;
      vec3 c = dayLit(mix(uB, A * 0.3, t) * 0.5) + (A * (ch * 0.7 + (1.0 - smoothstep(0.06, 0.12, y)) * 0.5) + B * ring + vec3(1.0, 0.82, 0.4) * eye) * glow * mix(0.95, 0.72, uDay);
      gl_FragColor = vec4(appear(c, vP), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// ---------- los cuernitos florecidos ----------
function hornsGeometry(k) {
  const parts = [];
  const r = rand(61);
  const add = (g, hue, glow) => {
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) a.set([hue, glow], i * 2);
    g = g.index ? g.toNonIndexed() : g;
    const m = g.attributes.position.count;
    const b = new Float32Array(m * 2);
    for (let i = 0; i < m; i++) b.set([hue, glow], i * 2);
    g.setAttribute('aId', new THREE.BufferAttribute(b, 2));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const flower = (x, y, z, s, hue) => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      add(new THREE.SphereGeometry(s * 0.5, 6, 5).scale(1, 0.55, 0.45).translate(s * 0.62, 0, 0).rotateZ(a).rotateX(-0.5).translate(x, y, z), hue, 1);
    }
    add(new THREE.SphereGeometry(s * 0.34, 6, 5).translate(x, y, z + s * 0.12), 0.55, 1.6);
  };
  for (const s of [-1, 1]) {
    const P = (x, y, z) => new THREE.Vector3(s * x * k, y * k, z * k);
    const main = new THREE.CatmullRomCurve3([P(0.035, 0, 0), P(0.07, 0.09, -0.015), P(0.15, 0.18, -0.03), P(0.16, 0.3, 0.0), P(0.11, 0.38, 0.03)]);
    add(new THREE.TubeGeometry(main, 14, 0.0135 * k, 6), 0.1, 0);
    for (const [t, dx, dy, dz] of [[0.42, 0.1, 0.05, 0.05], [0.66, 0.1, 0.09, -0.02], [0.3, -0.02, 0.09, 0.06]]) {
      const a = main.getPoint(t);
      const b = a.clone().add(P(dx, dy, dz));
      const m = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.012, 0));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 6, 0.009 * k, 5), 0.1, 0);
      flower(b.x, b.y, b.z, 0.032 * k, [0.02, 0.4, 0.55][Math.floor(r() * 3)]);
    }
    const tip = main.getPoint(1);
    flower(tip.x, tip.y, tip.z, 0.036 * k, 0.02);
    flower(main.getPoint(0.2).x, main.getPoint(0.2).y, main.getPoint(0.2).z + 0.012, 0.026 * k, 0.55);
  }
  return mergeGeometries(parts);
}
const hornMat = (uniforms) => new THREE.ShaderMaterial({
  uniforms,
  vertexShader: 'attribute vec2 aId; varying vec2 vId; varying vec3 vP; varying vec3 vN; void main(){ vId = aId; vP = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec2 vId; varying vec3 vP; varying vec3 vN;
    ${LIGHT}
    void main(){
      float up = 0.55 + 0.45 * normalize(vN).y;
      vec3 c;
      if (vId.y < 0.5) { float r = fract(vP.y * 22.0); c = dayLit(mix(uA, uB, 0.6) * (0.3 + 0.5 * up)) + paint(floor(vP.y * 22.0) * 0.17) * ln(r - 0.5, 0.15, fwidth(vP.y) * 20.0 + 0.02) * 0.8; }
      else c = paint(vId.x) * (0.35 + 0.65 * up) * (vId.y * 0.8 + uPulse * 0.5) * mix(1.0, 0.8, uDay);
      gl_FragColor = vec4(appear(c, vP * 1.3), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// Uno. `group` está a escala 1 (metros del mundo); por dentro, la mascota agrandada.
export function createAlebrije(kind = KINDS[0]) {
  const u = {
    uTime: { value: 0 }, uShow: { value: 0 }, uPulse: { value: 0 }, uA: { value: new THREE.Color(kind.base[0]) }, uB: { value: new THREE.Color(kind.base[1]) },
    uOpen: { value: 0 }, uFlap: { value: 0 }, uFlow: { value: 0 }, uSwing: { value: 0 }, ...DAY_U,
  };
  const look = lookFor({ id: `alebrije-${kind.id}`, name: kind.id, ...kind.look });
  look.dress = undefined;
  look.wear = 'nada';
  look.fur = '#00ff00'; // verde puro: así el shader sabe qué es piel (se pinta) y qué son ojos, nariz y bigotes
  look.fur2 = null;
  const pet = createPet(look);
  pet.setFur(false);
  const S = SCALE / pet.s;
  const mat = skin(u);
  pet.group.traverse((o) => {
    if (o.isSkinnedMesh) { o.material = mat; o.frustumCulled = false; o.userData.noSnow = true; } else if (o.isMesh || o.isSprite) o.visible = false;
  });
  const group = new THREE.Group();
  group.name = 'alebrije';
  pet.group.scale.setScalar(S);
  group.add(pet.group);
  const s = pet.s;
  // Alas, en los hombros.
  const wg = wingGeometry(kind.wing);
  const wings = [-1, 1].map((sd) => {
    const m = new THREE.Mesh(wg, wingMat(u, sd));
    m.position.set(sd * 0.075 * s, 0.1 * s, -0.03 * s);
    m.scale.setScalar(s);
    m.rotation.order = 'YZX';
    pet.bones.chest.add(m);
    return m;
  });
  const tail = new THREE.Mesh(tailGeometry(), tailMat(u));
  tail.position.set(0, 0.07 * s, -0.12 * s);
  tail.scale.setScalar(s);
  pet.bones.hips.add(tail);
  const extra = [...wings, tail];
  if (kind.horns) {
    const horns = new THREE.Mesh(hornsGeometry(kind.horns), hornMat(u));
    horns.position.set(0, 0.125 * s, 0.0);
    horns.scale.setScalar(s);
    pet.bones.head.add(horns);
    extra.push(horns);
  }
  for (const m of extra) { m.frustumCulled = false; m.userData.noSnow = m.userData.noAO = m.userData.noSun = true; }
  // El charquito de luz a sus pies.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xz * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vQ; uniform float uShow; uniform float uPulse; uniform float uDay; uniform vec3 uB;
      void main(){ float k = max(0.0, 1.0 - length(vQ)); gl_FragColor = vec4((uB * 0.8 + vec3(0.3, 0.13, 0.03)) * k * k * uShow * (0.55 + uPulse * 0.4) * (1.0 - uDay * 0.75), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  pool.scale.set(5.4, 1, 5.4);
  pool.position.y = 0.05;
  pool.userData.noSnow = pool.userData.noSun = true;
  group.add(pool);

  const st = { speed: 0, turn: 0, look: null, excite: 0.5, want: {}, wag: 0, bank: 0 };
  let flapT = 0;
  let open = 0;
  const seatV = new THREE.Vector3();
  return {
    kind, group, pet, u,
    // Dónde te sentás: la cruz, entre las alas.
    seat(out = seatV) { return pet.bones.chest.localToWorld(out.set(0, 0.118 * s, -0.19 * s)); },
    // Y tu mascota, atrás tuyo: sobre el anca, donde el lomo es más ancho.
    rump(out) { return pet.bones.hips.localToWorld(out.set(0, 0.092 * s, 0.028 * s)); },
    headWorld: (v) => pet.headWorld(v),
    onStep: (fn) => pet.anim.onStep(fn),
    pawWorld: (i, v) => pet.pawWorld(i, v),
    trigger: (...a) => pet.anim.trigger(...a),
    get busy() { return pet.anim.busy; },
    // `o`: { speed (m/s), turn, look, want, excite, open 0..1 (alas), flap 0..1 }
    update(dt, t, o) {
      u.uTime.value = t;
      st.speed = (o.speed || 0) / SCALE * s;
      st.turn = o.turn || 0;
      st.look = o.look || null;
      st.want = o.want || {};
      st.excite = o.excite ?? 0.5;
      st.bank = o.bank || 0;
      pet.anim.update(dt * (o.pace ?? 0.72), st);
      open += ((o.open || 0) - open) * Math.min(1, dt * 5);
      flapT += dt * (4 + (o.flap || 0) * 7);
      const f = Math.sin(flapT) * (0.1 + 0.62 * (o.flap || 0)) * open;
      u.uOpen.value = open;
      u.uFlap.value = Math.cos(flapT) * (o.flap || 0) * open;
      const run = Math.min(1, (o.speed || 0) / 9);
      u.uFlow.value += (Math.max(run, open * 0.7) - u.uFlow.value) * Math.min(1, dt * 3);
      u.uSwing.value += (THREE.MathUtils.clamp(-(o.turn || 0) * 0.4, -0.8, 0.8) + Math.sin(t * 0.9) * 0.12 - u.uSwing.value) * Math.min(1, dt * 3);
      wings.forEach((w, i) => {
        const sd = i ? 1 : -1;
        // Cerradas, plegadas contra los flancos; abiertas, un poco en alto.
        w.rotation.set(0, 0, sd * THREE.MathUtils.lerp(-1.12 - Math.sin(t * 1.3) * 0.02, 0.5 + f, open));
      });
    },
    setLayers(fn) { group.traverse(fn); },
  };
}

// ---------- el camino de pétalos ----------
// Pétalos de cempasúchil encendidos que van apareciendo en el suelo delante tuyo, hacia donde está lo que falta conocer. Un
// solo dibujo; se corren solos (cada uno está fijo en el mundo hasta que queda atrás).
// `gap`: metros entre pétalo y pétalo; `bold`: cuánto más grandes y encendidos (la primera visita los necesita bien a la vista).
export function createPetalTrail(scene, { max = 130, ground, gap = 0.42, bold = 1 }) {
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute('position', q.attributes.position);
  g.setIndex(q.index);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); // x, y, z, semilla
  const born = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(-1e3), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aAt', at);
  g.setAttribute('aB', born);
  g.instanceCount = max;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uMe: { value: new THREE.Vector3() }, uDay: DAY_U.uDay },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute float aB; uniform float uTime; uniform vec3 uMe; uniform float uK; varying vec2 vQ; varying float vA; varying float vS;
      void main(){
        float d = length(aAt.xz - uMe.xz);
        float age = uTime - aB;
        vS = aAt.w;
        vQ = position.xz * 2.0;
        vA = uK * smoothstep(0.0, 0.6, age) * smoothstep(2.0, 6.0, d) * (1.0 - smoothstep(48.0, 62.0, d));
        // Una ola de luz que corre hacia adelante: dice para dónde es.
        vA *= ${(0.5 + (bold - 1) * 0.7).toFixed(2)} + 0.9 * pow(0.5 + 0.5 * sin(d * 0.42 - uTime * 3.2), 4.0);
        float s = (0.3 + 0.24 * fract(aAt.w * 7.0)) * ${bold.toFixed(2)} * smoothstep(0.0, 0.5, age) * (1.0 + smoothstep(20.0, 60.0, d));
        float a = aAt.w * 40.0 + sin(uTime * 0.7 + aAt.w * 30.0) * 0.3;
        vec3 p = vec3(position.x * cos(a) + position.z * sin(a), 0.0, position.z * cos(a) - position.x * sin(a)) * s + aAt.xyz;
        p.y += (1.0 - smoothstep(0.0, 0.9, age)) * 1.4;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay; varying vec2 vQ; varying float vA; varying float vS;
      void main(){
        float r = length(vQ);
        if (r > 1.0 || vA < 0.01) discard;
        vec2 p = vQ / 0.62;
        float w = 0.62 * sqrt(max(0.0, 1.0 - p.y * p.y)) * (0.75 + 0.25 * p.y);
        float m = (1.0 - smoothstep(w - 0.06, w + 0.02, abs(p.x))) * step(abs(p.y), 1.0);
        vec3 c = mix(vec3(1.0, 0.33, 0.03), vec3(1.0, 0.66, 0.12), fract(vS * 13.0));
        float halo = (1.0 - r) * (1.0 - r) * 0.55 * (1.0 - uDay * 0.6);
        gl_FragColor = vec4(c * (m * 1.25 + halo) * vA, m * vA * 0.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'camino-de-petalos';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  mesh.userData.noSnow = mesh.userData.noAO = mesh.userData.noSun = true;
  scene.add(mesh);
  const wide = bold > 1 ? 0.8 : 1.5; // cuánto serpentea
  let i = 0;
  let reach = 0; // hasta dónde ya se sembró (metros desde donde estás)
  let last = null;
  let k = 0;
  const from = new THREE.Vector3();
  return {
    mesh,
    get on() { return k > 0.05; },
    // `me`: tu lugar. `to`: a dónde lleva ({x, z}) o null.
    update(dt, t, me, to) {
      k += ((to ? 1 : 0) - k) * Math.min(1, dt * 1.5);
      mat.uniforms.uTime.value = t;
      mat.uniforms.uK.value = k;
      mat.uniforms.uMe.value.copy(me);
      mesh.visible = k > 0.02;
      if (!to) { last = null; return; }
      if (last !== to) { last = to; reach = 4; from.copy(me); }
      const dx = to.x - me.x;
      const dz = to.z - me.z;
      const D = Math.hypot(dx, dz);
      if (D < 8) return;
      reach = Math.max(4, reach - Math.hypot(me.x - from.x, me.z - from.z));
      from.copy(me);
      // De a pocos por cuadro: el camino se va dibujando hacia adelante.
      const top = Math.min(58, D - 4 / bold);
      for (let n = 0; n < 3 && reach < top; n++) {
        reach += gap + reach * 0.004;
        const side = Math.sin((me.x * dz - me.z * dx) / D * 0.07 + (reach + me.x * 0.7 + me.z * 0.7) * 0.11) * wide + (Math.random() - 0.5) * wide;
        const x = me.x + (dx / D) * reach + (dz / D) * side;
        const z = me.z + (dz / D) * reach - (dx / D) * side;
        at.setXYZW(i, x, ground(x, z) + 0.06, z, Math.random());
        born.setX(i, t);
        at.needsUpdate = born.needsUpdate = true;
        i = (i + 1) % max;
      }
    },
  };
}
