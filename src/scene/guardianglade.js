// El claro del Fausto gigante: lo que hay a sus pies. Alrededor de él nunca es invierno: pasto verde y cempasúchil aunque el
// resto sea nieve. Las huellas que dejó al ir a sentarse (de flores), el camino de pétalos con velas a los costados, su nombre
// escrito en el pasto (se lee desde el aire), la ofrenda con su foto y un remolino de pétalos que sube a su alrededor.
// Hay una vela por cada una que le encendieron en su huellita. Dónde va cada cosa está en guardianplan.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime, rand, WIND_GLSL } from './world.js';
import { uFrost, uFeet } from './flora.js';
import { DAY_U } from './daylight.js';
import { HAZE, NOISE } from './wonders.js';
import { builder, CREAM, WINE, DEEP, WOOD, DARKWOOD, GOLD, BRASS } from './build.js';
import { kitMaterial } from './navidad.js';
import { picadoStrands } from './muertos.js';
import { photoMaterial } from './hall.js';
import { GUARD, GUARD_YAW, ALTAR, TRAIL, PRINTS, PRINT_R, BODY_AT, NEST, GATE_AT, trailDist, fromGlade } from './guardianplan.js';

const TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bodyGap = (x, z) => { let m = 1e9; for (const [cx, cz, r] of BODY_AT) m = Math.min(m, Math.hypot(x - cx, z - cz) - r); return m; };
// ¿Cae adentro de una huella? La almohadilla grande y los cuatro dedos, en medidas de la huella (mira hacia −z: hacia él).
const PADS = [[0, 0.3, 0.56, 0.44], [-0.62, -0.22, 0.2, 0.28], [-0.23, -0.62, 0.21, 0.3], [0.23, -0.62, 0.21, 0.3], [0.62, -0.22, 0.2, 0.28]];
const inPad = (u, v) => PADS.some(([x, y, a, b]) => ((u - x) / a) ** 2 + ((v - y) / b) ** 2 < 1);

// Luz para todo lo de acá: de noche, luna y velas; de día, el sol y el cielo.
const LIT = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uMoon;
  vec3 gLit(vec3 n, float ao, float warm){
    vec3 key = normalize(mix(uMoon, uSun, smoothstep(0.02, 0.3, uDay)));
    float nl = clamp(dot(n, key) * 0.8 + 0.2, 0.0, 1.0);
    vec3 night = vec3(0.36, 0.42, 0.72) * (0.34 + 0.5 * nl) + vec3(1.0, 0.52, 0.17) * warm;
    vec3 day = uDayTint * (0.2 + 0.42 * nl) + mix(uSkyLo, uSkyHi, 0.5) * (0.26 + 0.2 * n.y) + vec3(0.3, 0.16, 0.05) * warm * 0.35;
    return mix(night, day, uDay) * ao;
  }`;

// ---------- el suelo ----------
// `aS`: qué es (0 el claro, 1 una huella, 2 el camino) y dónde cae en su dibujo. `aL`: sombra de su cuerpo y luz de las velas.
function groundGeometry(lamps) {
  const list = [];
  const put = (g, fn) => {
    const p = g.attributes.position;
    const S = new Float32Array(p.count * 3);
    const L = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      S.set(fn(x, z, i), i * 3);
      L[i * 2] = 0.16 + 0.84 * smooth(-1.5, 9, bodyGap(x, z)) * (0.55 + 0.45 * smooth(12, 34, Math.hypot(x * 1.1, z + 6)));
      let w = 0;
      for (const [a, b, k] of lamps) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < 60) w += k / (1 + d * 0.55); }
      L[i * 2 + 1] = Math.min(1.4, w);
    }
    g.setAttribute('aS', new THREE.BufferAttribute(S, 3));
    g.setAttribute('aL', new THREE.BufferAttribute(L, 2));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    list.push(g);
  };
  const R = GUARD.r + 4;
  // Más puntos donde hay sombras y velas: una grilla redonda, no un abanico.
  const pos = [];
  const idx = [];
  const [RN, AN] = [34, 72];
  for (let i = 0; i <= RN; i++) for (let j = 0; j < AN; j++) { const r = (i / RN) * R; const a = (j / AN) * TAU; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); }
  for (let i = 0; i < RN; i++) for (let j = 0; j < AN; j++) { const a = i * AN + j; const b = i * AN + ((j + 1) % AN); idx.push(a, a + AN, b, b, a + AN, b + AN); }
  const disc = new THREE.BufferGeometry();
  disc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  disc.setIndex(idx);
  put(disc, () => [0, 0, 0]);
  for (const [px, pz, ry] of PRINTS) {
    const g = new THREE.PlaneGeometry(PRINT_R * 2.5, PRINT_R * 2.5, 6, 6).rotateX(-Math.PI / 2);
    const uv = Array.from({ length: g.attributes.position.count }, (_, i) => [g.attributes.position.getX(i) / PRINT_R, g.attributes.position.getZ(i) / PRINT_R]);
    g.rotateY(ry).translate(px, 0.012, pz);
    put(g, (x, z, i) => [1, uv[i][0], uv[i][1]]);
  }
  // El camino: una cinta por la curva.
  const curve = new THREE.CatmullRomCurve3(TRAIL.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const n = 90;
  const p2 = [];
  const uv2 = [];
  const id2 = [];
  const T = new THREE.Vector3();
  const len = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const c = curve.getPointAt(i / n);
    curve.getTangentAt(i / n, T);
    for (const s of [-1, -0.33, 0.33, 1]) { p2.push(c.x + T.z * s * 2.4, 0.03, c.z - T.x * s * 2.4); uv2.push([s * 2.4, (i / n) * len]); }
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k; const b = i * 4 + k; id2.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const rib = new THREE.BufferGeometry();
  rib.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3));
  rib.setIndex(id2);
  put(rib, (x, z, i) => [2, uv2[i][0], uv2[i][1]]);
  return mergeGeometries(list);
}
function groundMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec3 aS; attribute vec2 aL; varying vec3 vS; varying vec2 vL; varying vec3 vW; varying vec2 vP;
      void main(){ vS = aS; vL = aL; vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; varying vec3 vS; varying vec2 vL; varying vec3 vW; varying vec2 vP; uniform float uShow;
      ${HAZE}${NOISE}${LIT}
      // Pétalos sueltos: cuántos y de qué color.
      vec4 petals(vec2 p, float dens){
        vec4 o = vec4(0.0);
        for (int k = 0; k < 2; k++) {
          vec2 g = p * (k == 0 ? 5.2 : 7.6) + float(k) * 17.3; vec2 gi = floor(g);
          float h0 = wh(gi + 31.0);
          vec2 q = fract(g) - 0.5 - (vec2(wh(gi), wh(gi + 9.0)) - 0.5) * 0.4;
          float an = h0 * 40.0; q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q;
          float d = length(q * vec2(1.0, 1.75)) - 0.33;
          float a = (1.0 - smoothstep(0.0, 0.06 + fwidth(g.x) * 0.7, d)) * step(h0, dens);
          vec3 c = mix(vec3(1.0, 0.3, 0.012), vec3(1.0, 0.55, 0.04), wh(gi + 4.0)) * (0.62 + 0.5 * smoothstep(-0.3, 0.3, q.x));
          o = mix(o, vec4(c, 1.0), a);
        }
        return o;
      }
      void main(){
        float n = wn(vW.xz * 0.16) * 0.6 + wn(vW.xz * 0.55 + 7.0) * 0.4;
        float far = clamp(fwidth(vW.x) * 5.0, 0.0, 1.0);
        vec3 grass = mix(vec3(0.05, 0.155, 0.036), vec3(0.2, 0.29, 0.062), clamp(n * 1.4 - 0.2, 0.0, 1.0)) * mix(0.62 + 0.7 * wn(vW.xz * 6.0), 1.0, far);
        vec3 c = grass; float a = 1.0;
        if (vS.x < 0.5) {
          float r = length(vP) + (n - 0.5) * 13.0;
          a = 1.0 - smoothstep(${(GUARD.r - 9).toFixed(1)}, ${(GUARD.r - 2).toFixed(1)}, r);
          // Donde se apoya, tierra tibia; y pétalos caídos por todos lados.
          c = mix(c, vec3(0.075, 0.05, 0.03) * (0.7 + 0.6 * n), smoothstep(0.62, 0.2, vL.x) * 0.85);
          vec4 q = petals(vW.xz, 0.05 + 0.3 * smoothstep(0.55, 0.85, wn(vP * 0.11 + 3.0)));
          c = mix(c, q.rgb * 0.8, q.a * (1.0 - far));
        } else if (vS.x < 1.5) {
          // La huella: la almohadilla y los cuatro dedos.
          vec2 u = vS.yz + (n - 0.5) * 0.05;
          float d = length((u - vec2(0.0, 0.3)) / vec2(0.56, 0.44)) - 1.0;
          vec2 s = vec2(abs(u.x), u.y);
          d = min(d, length((s - vec2(0.62, -0.22)) / vec2(0.2, 0.28)) - 1.0);
          d = min(d, length((s - vec2(0.23, -0.62)) / vec2(0.21, 0.3)) - 1.0);
          a = 1.0 - smoothstep(0.08, 0.2, d);
          c = mix(c * 0.8, vec3(0.05, 0.034, 0.022), smoothstep(-0.05, 0.12, d) * 0.7);
          vec4 q = petals(vW.xz, 0.45);
          c = mix(c, q.rgb * 0.75, q.a * (1.0 - far) * step(d, 0.05));
          c = mix(c, vec3(0.8, 0.27, 0.015) * (0.7 + 0.5 * n), smoothstep(0.35, 1.0, far) * step(d, 0.02) * 0.6); // desde el aire
        } else {
          float e = abs(vS.y) + (n - 0.5) * 1.1;
          float dens = (1.0 - smoothstep(0.5, 1.9, e)) * 0.95;
          vec4 q = petals(vW.xz * 1.15, dens);
          float under = dens;
          c = mix(vec3(0.62, 0.2, 0.012) * (0.7 + 0.5 * n), q.rgb, q.a * (1.0 - far));
          a = max(q.a * (1.0 - far), under * mix(0.62, 0.8, far));
          a *= smoothstep(0.0, 6.0, vS.z);
        }
        if (a < 0.01) discard;
        vec3 own = vS.x > 1.5 ? vec3(0.2, 0.088, 0.008) * (0.45 + dot(c, vec3(0.6))) * (1.0 - uDay) : vec3(0.0);
        c = c * gLit(vec3(0.0, 1.0, 0.0), vL.x, vL.y * 0.9 + 0.1) * 1.55 + own;
        gl_FragColor = vec4(wHaze(c, vW), a * uShow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- las flores y las velas ----------
// Una flor de cempasúchil: un pompón de borde ondulado (30 triángulos); los pétalos los hace la luz, en el shader.
function bloomGeometry() {
  const pos = [0, 0.62, 0];
  const idx = [];
  const n = 10;
  for (const [r, y] of [[0.62, 0.44], [1, 0.02]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const k = r * (i % 2 ? 0.86 : 1.06); pos.push(Math.sin(a) * k, y - (i % 2 ? 0.07 : 0), Math.cos(a) * k); }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + j, 1 + j, 1 + n + i, 1 + n + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tag(g, 0);
}
function tag(g, kind) {
  const n = g.attributes.position.count;
  g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
  g.deleteAttribute('uv');
  return g;
}
const veladora = () => mergeGeometries([
  tag(new THREE.CylinderGeometry(0.2, 0.17, 0.5, 12, 1, true).translate(0, 0.25, 0), 1),
  tag(new THREE.CircleGeometry(0.19, 12).rotateX(-Math.PI / 2).translate(0, 0.4, 0), 2),
]);
function bitsMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute float aK; uniform float uTime; uniform vec3 uFeet[4]; varying vec3 vN; varying vec3 vL; varying vec3 vW; varying vec3 vC; varying float vK; varying float vWarm;
      ${WIND_GLSL}
      void main(){
        vec3 p = position; vL = position; vK = aK;
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #else
          vC = vec3(1.0);
        #endif
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vec2 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
        if (aK < 0.5) {
          float g = windGust(root, uTime);
          w.x += (g * 0.16 + sin(uTime * 2.1 + root.x * 1.7) * 0.03) * w.y; w.z += g * 0.1 * w.y;
          for (int i = 0; i < 4; i++) { vec2 aw = root - uFeet[i].xy; float d = length(aw); float k = uFeet[i].z * (1.0 - smoothstep(0.15, 0.9, d)); w.xz += aw / max(d, 0.05) * k * 0.3; w.y *= 1.0 - 0.45 * k; }
        }
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `precision highp float; varying vec3 vN; varying vec3 vL; varying vec3 vW; varying vec3 vC; varying float vK; uniform float uTime; uniform float uShow;
      ${HAZE}${NOISE}${LIT}
      void main(){
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 c;
        if (vK < 0.5) {
          // Vueltas de pétalos: cada una más grande y más clara hacia el borde.
          float r = length(vL.xz); float a = atan(vL.x, vL.z + 1e-5);
          float ring = r * 3.6 + sin(a * 5.0) * 0.12; float ri = floor(ring);
          float pet = abs(fract(a * (5.0 + ri * 2.0) / 6.2832 + ri * 0.37) - 0.5) * 2.0;
          float fr = fract(ring);
          float shade = mix(0.34, 1.08, smoothstep(0.0, 0.85, fr)) * (1.0 - 0.4 * smoothstep(0.72, 1.0, pet));
          float far = clamp(length(cameraPosition - vW) * 0.03 - 0.25, 0.0, 1.0);
          shade = mix(shade, 0.78, far);
          c = vC * shade * mix(vec3(1.0, 0.72, 0.5), vec3(1.0, 1.12, 1.25), clamp(r, 0.0, 1.0));
          N = normalize(N + vec3(sin(a), 0.0, cos(a)) * (fr - 0.5) * 0.7 * (1.0 - far));
          c *= gLit(N, 0.55 + 0.45 * smoothstep(-0.1, 0.5, vL.y), 0.3) * 1.75;
          c += vC * vC * shade * mix(0.34, 0.1, uDay); // de noche guardan luz propia: son las que marcan el camino
        } else {
          // El vaso, con la cera encendida por adentro.
          float up = clamp(vL.y / 0.5, 0.0, 1.0);
          float fl = 0.9 + 0.1 * sin(uTime * 9.0 + vW.x * 7.0) * sin(uTime * 5.3 + vW.z * 5.0);
          vec3 glow = vC * mix(0.25, 1.05, smoothstep(0.0, 0.85, up)) * fl;
          c = glow * mix(1.0, 0.62, uDay) + vC * gLit(N, 1.0, 0.2) * 0.35;
          if (vK > 1.5) c = vec3(1.0, 0.72, 0.36) * mix(0.95, 0.75, uDay) * fl;
          vec3 V = normalize(cameraPosition - vW);
          c += vec3(1.0, 0.9, 0.75) * pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 3.0) * 0.22 * step(vK, 1.5);
        }
        // Mientras aparece, se arma con un tramado.
        if (uShow < 0.99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > uShow) discard;
        gl_FragColor = vec4(wHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
// La llama, su resplandor y el charco de luz en el piso: tres cuadraditos por vela, un solo dibujo.
function flameGeometry() {
  const q = (k) => { const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(4).fill(k), 1)); g.deleteAttribute('normal'); return g; };
  return mergeGeometries([q(0), q(1), q(2)]);
}
function flameMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute float aQ; uniform float uTime; varying vec2 vQ; varying float vK; varying vec3 vW; varying float vF;
      void main(){
        vec4 o = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[1].xyz);
        float ph = o.x * 3.7 + o.z * 5.1;
        vF = 0.86 + 0.14 * sin(uTime * 8.3 + ph) * sin(uTime * 5.1 + ph * 1.7);
        vQ = position.xy; vK = aQ;
        vec3 w;
        if (aQ < 0.5) { // la llama, parada y de frente
          vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + 1e-5);
          float up = position.y + 0.5;
          w = o.xyz + vec3(0.0, 0.4 * s, 0.0) + r * (position.x * 0.24 * s + sin(uTime * 3.1 + ph) * 0.03 * s * up * up) + vec3(0.0, up * 0.46 * s * vF, 0.0);
        } else if (aQ < 1.5) { // el resplandor
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          w = o.xyz + vec3(0.0, 0.6 * s, 0.0) + (r * position.x + u * position.y) * 2.2 * s;
        } else w = vec3(o.x + position.x * 6.4 * s, 0.05, o.z + position.y * 6.4 * s);
        vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `precision highp float; varying vec2 vQ; varying float vK; varying vec3 vW; varying float vF; uniform float uShow;
      ${HAZE}
      void main(){
        float d = length(vW - cameraPosition);
        float hz = exp(-uDen * uDen * d * d);
        vec4 o;
        if (vK < 0.5) {
          vec2 q = vec2(vQ.x * 2.0, vQ.y + 0.5);
          float w = mix(0.62, 0.0, smoothstep(0.18, 1.0, q.y)) * smoothstep(-0.06, 0.2, q.y);
          float a = 1.0 - smoothstep(w * 0.45, w + 0.02, abs(q.x));
          vec3 c = mix(vec3(1.9, 0.72, 0.13), vec3(2.0, 1.55, 0.75), a * (1.0 - q.y * 0.6));
          o = vec4(c * a, a);
        } else if (vK < 1.5) {
          float r = length(vQ) * 2.0; float a = max(0.0, 1.0 - r); a = a * a * 0.42 * vF * smoothstep(1.5, 5.0, d);
          o = vec4(vec3(1.0, 0.47, 0.13) * a * mix(1.0, 0.42, uDay), a * 0.45 * uDay);
        } else {
          float r = length(vQ) * 2.0; float a = max(0.0, 1.0 - r); a = a * a * vF;
          o = vec4(vec3(1.0, 0.5, 0.14) * a * mix(0.3, 0.07, uDay), 0.0);
        }
        gl_FragColor = o * hz * uShow;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- el remolino ----------
// Pétalos que salen de la ofrenda, le dan la vuelta y se pierden arriba, contra el cielo.
function createSwirl(root, U, n) {
  const g = new THREE.BufferGeometry();
  const s = new Float32Array(n * 4);
  const r = rand(77);
  for (let i = 0; i < n; i++) s.set([r(), r(), r(), r()], i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aS', new THREE.BufferAttribute(s, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aS; uniform float uTime; uniform float uPx; uniform float uGlow; varying vec3 vC; varying float vA; varying float vR; varying vec3 vW;
      void main(){
        float sp = 1.0 + uGlow * 0.0;
        float t = fract(aS.x + uTime * sp * (0.0085 + 0.004 * aS.y));
        float y = pow(t, 1.25) * 150.0;
        // Tres brazos que suben enroscados; arriba se abren.
        float arm = floor(aS.z * 3.0) * 2.0944;
        float a = arm + t * 9.5 + (aS.y - 0.5) * 0.85 + 0.35;
        float R = mix(26.0, 45.0, smoothstep(0.0, 0.16, t)); R = mix(R, 33.0, smoothstep(0.25, 0.75, t)); R += smoothstep(0.72, 1.0, t) * 34.0 + (aS.w - 0.5) * 9.0;
        vec3 p = vec3(sin(a) * R, y + 1.0 + sin(uTime * 0.7 + aS.w * 40.0) * 0.8, cos(a) * R + 2.0);
        // Los de abajo salen de la ofrenda.
        p.xz = mix(vec2(${ALTAR.x.toFixed(1)} + (aS.w - 0.5) * 3.0, ${ALTAR.z.toFixed(1)}), p.xz, smoothstep(0.0, 0.075, t));
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (0.5 + aS.w * 0.55) * (1.0 + uGlow * 0.5) / max(1.0, -mv.z), 1.5, 26.0);
        vC = mix(vec3(1.0, 0.33, 0.02), vec3(1.0, 0.68, 0.16), aS.y);
        vA = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.86, 1.0, t)) * smoothstep(1.5, 5.0, -mv.z);
        vR = aS.w * 30.0 + uTime * (0.8 + aS.z * 1.6);
      }`,
    fragmentShader: `precision highp float; varying vec3 vC; varying float vA; varying float vR; varying vec3 vW; uniform float uShow; uniform float uGlow;
      ${HAZE}
      void main(){
        vec2 q = gl_PointCoord - 0.5; q = mat2(cos(vR), -sin(vR), sin(vR), cos(vR)) * q;
        q.x *= 1.35 + 0.9 * abs(sin(vR * 0.63));
        float a = 1.0 - smoothstep(0.3, 0.46, length(q));
        if (a < 0.02) discard;
        vec3 c = vC * (0.72 + 0.6 * smoothstep(-0.3, 0.35, q.y)) * mix(1.35 + uGlow * 0.8, 1.0, uDay);
        float d = length(vW - cameraPosition);
        float f = (1.0 - exp(-uDen * uDen * d * d)) * mix(0.75, 0.3, smoothstep(6.0, 80.0, vW.y));
        gl_FragColor = vec4(mix(c, uFog, clamp(f, 0.0, 1.0)), a * vA * uShow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Points(g, mat);
  m.frustumCulled = false;
  m.name = 'remolino';
  m.userData = { noAO: true, noSnow: true, noSun: true };
  root.add(m);
  return m;
}

// ---------- la ofrenda ----------
function buildAltar(tier) {
  const B = builder();
  const L = builder();
  const [x, z] = [ALTAR.x, ALTAR.z];
  // Tres escalones con mantel: vino, crema y vino.
  const steps = [[5.2, 0.62, 2.7, 0], [4.1, 0.6, 1.9, -0.32], [2.9, 0.6, 1.15, -0.62]];
  let y = 0;
  const cloth = [WINE, CREAM, DEEP];
  steps.forEach(([w, h, d, dz], i) => {
    B.box(w, h, d, x, y + h / 2, z + dz, cloth[i], 0.05);
    B.box(w + 0.08, 0.05, d + 0.08, x, y + h - 0.01, z + dz, i === 1 ? WINE : CREAM, 0.02);
    // La puntilla: ondas doradas que cuelgan adelante.
    const n = Math.round(w / 0.32);
    for (let k = 0; k < n; k++) B.push(new THREE.CircleGeometry(0.15, 7, Math.PI, Math.PI), i === 1 ? '#c03a56' : GOLD, x - w / 2 + (k + 0.5) * (w / n), y + h - 0.035, z + dz + d / 2 + 0.045);
    y += h;
  });
  // El marco grande de su retrato.
  const fy = y + 1.02;
  const fz = z - 0.62;
  B.box(1.72, 2.06, 0.1, x, fy, fz, DARKWOOD, 0.04);
  for (const s of [-1, 1]) { B.box(0.14, 2.16, 0.2, x + s * 0.85, fy, fz + 0.02, GOLD, 0.05); B.box(1.84, 0.14, 0.2, x, fy + s * 1.01, fz + 0.02, GOLD, 0.05); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.ball(0.12, x + a * 0.85, fy + b * 1.01, fz + 0.08, BRASS, [1, 1, 0.6]);
  // Uno más chico al costado: los dos juntos.
  const sx = x + 1.62;
  const sy = 1.22 + 0.5;
  B.box(0.78, 0.96, 0.07, sx, sy, z - 0.02, WOOD, 0.03, [0, -0.22, 0]);
  // Su plato con agua, un hueso y la pelota.
  B.cyl(0.34, 0.26, 0.17, x - 1.72, 0.7, z + 0.92, '#b3262f', { n: 20 }).cyl(0.29, 0.29, 0.02, x - 1.72, 0.78, z + 0.92, '#5b8fb0', { n: 18 });
  const bone = (bx, by, bz, s, ry) => { const c = Math.cos(ry); const sn = Math.sin(ry); B.cyl(0.055 * s, 0.055 * s, 0.42 * s, bx, by, bz, '#f3e6cb', { ax: 'x', n: 9 }); for (const e of [-1, 1]) for (const f of [-1, 1]) B.ball(0.085 * s, bx + e * 0.22 * s * c, by, bz - e * 0.22 * s * sn + f * 0.065 * s, '#f7ecd4', 1, 9); };
  bone(x + 1.7, 0.71, z + 0.95, 1.25, 0);
  B.ball(0.17, x + 0.95, 0.8, z + 1.02, '#c7d84a', 1, 14);
  // Pan de muerto.
  for (const px of [-1.45, -0.98]) { B.ball(0.25, x + px, 1.32, z + 0.3, '#c57f3c', [1, 0.6, 1], 14); for (const r of [0, 1.57]) B.push(new THREE.CapsuleGeometry(0.035, 0.34, 3, 6), '#dda15d', x + px, 1.46, z + 0.3, Math.PI / 2, r, 0); B.ball(0.06, x + px, 1.5, z + 0.3, '#e6b06c'); }
  // El arco: dos varas y la curva, por donde trepan las flores.
  const arc = [];
  const AR = 2.05;
  for (const s of [-1, 1]) B.cyl(0.07, 0.07, 3.0, x + s * AR, 1.5, z - 0.75, WOOD, { n: 8 });
  B.push(new THREE.TorusGeometry(AR, 0.065, 6, 24, Math.PI), WOOD, x, 3.0, z - 0.75);
  for (let i = 0; i <= 13; i++) for (const s of [-1, 1]) arc.push([x + s * AR, 0.2 + i * 0.215, z - 0.7]);
  for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI; arc.push([x + Math.cos(a) * AR, 3.0 + Math.sin(a) * AR, z - 0.7]); }
  // El portal del camino: dos postes con farol.
  for (const s of [-1, 1]) {
    const [px, pz] = [GATE_AT.x * s, GATE_AT.z];
    B.cyl(0.15, 0.12, 5.6, px, 2.8, pz, WOOD, { n: 10 }).cyl(0.3, 0.24, 0.4, px, 0.2, pz, '#8c7a72', { n: 10 }).ball(0.17, px, 5.66, pz, GOLD);
    B.box(0.5, 0.06, 0.06, px - s * 0.3, 4.5, pz, WOOD, 0.02);
    L.box(0.26, 0.36, 0.26, px - s * 0.5, 4.14, pz, '#ffb347', 0.05);
    B.cyl(0.02, 0.24, 0.16, px - s * 0.5, 4.4, pz, WINE, { n: 8 }).cyl(0.17, 0.17, 0.05, px - s * 0.5, 3.94, pz, WINE, { n: 8 });
  }
  const strands = [0, 1].map((k) => ({ a: new THREE.Vector3(-GATE_AT.x, 5.45 - k * 0.1, GATE_AT.z + k * 0.02), b: new THREE.Vector3(GATE_AT.x, 5.45 - k * 0.1, GATE_AT.z + k * 0.02), sag: 0.45 + k * 0.62, flags: 13, size: 0.5, seed: k * 7 + 3 }));
  strands.push({ a: new THREE.Vector3(x - 2.5, 0.5, z + 1.38), b: new THREE.Vector3(x + 2.5, 0.5, z + 1.38), sag: 0, flags: 13, size: 0.36, seed: 4 });
  const wood = kitMaterial(tier, { roughness: 0.8 });
  // De noche, la luz de todas las velas del claro (sin luces de three).
  wood.onBeforeCompile = (sh) => {
    sh.uniforms.uDay = DAY_U.uDay;
    sh.fragmentShader = `uniform float uDay;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.36) * mix(0.5, 0.1, uDay);');
  };
  wood.customProgramCacheKey = () => 'ofrenda-fausto-1';
  const body = new THREE.Mesh(B.build(), wood);
  const lamp = new THREE.Mesh(L.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.82, 0.32) }));
  const pica = picadoStrands(strands);
  return { body, lamp, pica, arc, frame: [x, fy, fz + 0.062], side: [sx, sy, z + 0.022], top: y };
}
// El cartelito del nombre, al pie del retrato.
function plaque(name, line) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 160);
  gr.addColorStop(0, '#f0cd72');
  gr.addColorStop(1, '#b9842f');
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 160); // hasta el borde: el material no tiene transparencia y las esquinas saldrían negras
  g.strokeStyle = 'rgba(74,38,12,.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(14, 14, 484, 132, 15);
  g.stroke();
  g.fillStyle = '#3c1c0b';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 74px "Nunito", system-ui, sans-serif';
  g.fillText(name, 256, line ? 62 : 84);
  if (line) { g.font = '600 31px "Nunito", system-ui, sans-serif'; g.fillText(line, 256, 120); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Las letras de su nombre en el pasto, de este lado y del otro del camino. Se leen desde el jardín y desde el aire.
function letters() {
  const out = [];
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 72;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (const [txt, x0] of [['FAU', -29], ['STO', 5]]) {
    g.clearRect(0, 0, 192, 72);
    g.fillStyle = '#fff';
    g.font = '900 70px "Nunito", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, 96, 40, 186);
    const d = g.getImageData(0, 0, 192, 72).data;
    // 24 m de ancho por 9 de alto: un punto cada 3,6 píxeles.
    for (let v = 2; v < 72; v += 3.6) for (let u = 1; u < 192; u += 3.6) if (d[(Math.round(v) * 192 + Math.round(u)) * 4 + 3] > 120) out.push([x0 + (u / 192) * 24, 46.5 + (v / 72) * 10.5]);
  }
  return out;
}

export async function createGlade(root, { tier, fog, petTexture, memorial, onlySeen, pause = async () => {}, moon, G }) {
  const rich = tier.grass >= 18000;
  const low = tier.grass < 10000;
  const U = {
    uTime, uFrost, uFeet, ...DAY_U, uFog: { value: fog.color }, uDen: { value: fog.density }, uMoon: { value: moon.clone().normalize() },
    uShow: G.uShow, uGlow: G.uGlow, uPx: { value: 900 },
  };
  const group = new THREE.Group();
  group.name = 'claro-de-fausto';
  group.position.set(GUARD.x, 0, GUARD.z);
  group.rotation.y = GUARD_YAW;
  root.add(group);
  const mark = (m, extra = {}) => { Object.assign(m.userData, { noSnow: true, noSun: true, noAO: true }, extra); group.add(m); return m; };
  const r = rand(1212);

  const altar = buildAltar(tier);
  mark(altar.body, { noSun: false });
  mark(altar.lamp);
  mark(altar.pica);
  await pause();

  // ---------- dónde van las velas ----------
  // Primero la avenida; después alrededor de la ofrenda y de sus manos, y las demás, en ronda por el claro.
  const spots = [];
  const okSpot = (x, z, gap) => bodyGap(x, z) > 0.5 && !(Math.abs(x) < 3 && Math.abs(z - ALTAR.z) < 1.9) && spots.every((s) => (s[0] - x) ** 2 + (s[1] - z) ** 2 > gap * gap);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) spots.push([s * (2.9 + (i % 2) * 0.25), 60 - i * 2.75, 0.95]);
  for (const [px, pz] of PRINTS) for (const s of [-1, 1]) spots.push([px + s * PRINT_R * 1.08, pz + PRINT_R * 0.5, 0.8]);
  const base = spots.length;
  for (let i = 0; i < 11; i++) { const a = -1.25 + (i / 10) * 2.5; spots.push([Math.sin(a) * 4.3, ALTAR.z + Math.cos(a) * 3.1, 0.8]); }
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = -1.5 + (i / 8) * 3; const x = s * 9.3 + Math.sin(a) * 6; const z = 16.6 + Math.cos(a) * 5.6; if (okSpot(x, z, 1.2)) spots.push([x, z, 0.95]); }
  for (let i = 0; i < 900 && spots.length < 170; i++) {
    const a = r() * TAU;
    const d = 20 + Math.sqrt(r()) * 34;
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d + 4];
    if (Math.hypot(x, z) < GUARD.r - 11 && trailDist(x, z) > 2.6 && okSpot(x, z, 2.3) && !(z > 44 && z < 59 && Math.abs(x) < 31)) spots.push([x, z, 0.7 + r() * 0.35]);
  }
  const lamps = spots.slice(0, base + 26).map(([x, z, s]) => [x, z, 0.34 * s]);
  lamps.push([ALTAR.x, ALTAR.z + 1.5, 0.9], [NEST.x, NEST.z, 0.8]);

  const ground = new THREE.Mesh(groundGeometry(lamps), groundMaterial(U));
  ground.position.y = 0.02;
  ground.renderOrder = -1;
  ground.name = 'claro-suelo';
  mark(ground);
  await pause();

  // ---------- las flores ----------
  const pts = [];
  const tone = ['#ff8a12', '#ffa51f', '#ff7408', '#ffb52e', '#f2630a'];
  const free = (x, z) => bodyGap(x, z) > 0.35 && trailDist(x, z) > 1.75 && !(Math.abs(x) < 3.1 && Math.abs(z - ALTAR.z) < 2) && Math.hypot(x - NEST.x, z - NEST.z) > 2.4;
  const K = rich ? 1 : low ? 0.5 : 0.72;
  const name = letters();
  for (const [x, z] of name) pts.push([x + (r() - 0.5) * 0.14, z + (r() - 0.5) * 0.14, 0.34, r() < 0.5 ? '#fff0c8' : '#ffd772', 0.26]);
  // Las huellas, llenas.
  for (const [px, pz, ry] of PRINTS) {
    const N = Math.round(150 * K);
    for (let i = 0, n = 0; i < N * 9 && n < N; i++) {
      const u = r() * 2 - 1;
      const v = r() * 2 - 1;
      if (!inPad(u * 1.08, v * 1.08)) continue;
      const x = px + (u * Math.cos(ry) + v * Math.sin(ry)) * PRINT_R;
      const z = pz + (-u * Math.sin(ry) + v * Math.cos(ry)) * PRINT_R;
      if (trailDist(x, z) < 1.2) continue;
      pts.push([x, z, 0.24 + r() * 0.16, tone[(r() * 5) | 0], 0.12 + r() * 0.12]);
      n++;
    }
  }
  // Bordes del camino, al pie de él y manchones sueltos por el claro.
  const N1 = Math.round(330 * K);
  for (let i = 0; i < N1; i++) { const z = 36 + r() * 27; const s = r() < 0.5 ? -1 : 1; const x = s * (1.95 + Math.abs(r() + r() - 1) * 1.5); if (free(x, z)) pts.push([x, z, 0.2 + r() * 0.15, tone[(r() * 5) | 0], 0.12 + r() * 0.2]); }
  for (let i = 0, n = 0; i < 9000 && n < 520 * K; i++) { const x = (r() - 0.5) * 92; const z = -58 + r() * 88; const g = bodyGap(x, z); if (g > 0.4 && g < 1 + r() * 2.6 && free(x, z)) { pts.push([x, z, 0.24 + r() * 0.2, tone[(r() * 5) | 0], 0.12 + r() * 0.24]); n++; } }
  const seedAt = (x, z) => Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.19 + 0.4) + 0.5 * Math.sin(x * 0.43 - z * 0.37);
  for (let i = 0, n = 0; i < 16000 && n < 980 * K; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * (GUARD.r - 9);
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    if (seedAt(x, z) < 0.52 || !free(x, z) || (z > 44.5 && z < 59 && Math.abs(x) < 31)) continue;
    const pal = seedAt(x * 0.6 + 30, z * 0.6) > 0.55 ? ['#e4167c', '#ff5fa2', '#c2185b'] : tone;
    pts.push([x, z, 0.2 + r() * 0.18, pal[(r() * pal.length) | 0], 0.14 + r() * 0.26]);
    n++;
  }
  const arcN = altar.arc.length;
  const bits = bitsMaterial(U);
  const flowers = new THREE.InstancedMesh(bloomGeometry(), bits, pts.length + arcN);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  pts.forEach(([x, z, s, c, y], i) => {
    o.position.set(x, y, z);
    o.rotation.set((r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7);
    o.scale.setScalar(s);
    o.updateMatrix();
    flowers.setMatrixAt(i, o.matrix);
    flowers.setColorAt(i, col.set(c));
  });
  altar.arc.forEach(([x, y, z], i) => {
    o.position.set(x + (r() - 0.5) * 0.1, y + (r() - 0.5) * 0.1, z + 0.05);
    o.rotation.set(Math.PI / 2 - 0.25 + (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.9);
    o.scale.setScalar(0.17 + r() * 0.07);
    o.updateMatrix();
    flowers.setMatrixAt(pts.length + i, o.matrix);
    flowers.setColorAt(pts.length + i, col.set(tone[i % 5]));
  });
  flowers.name = 'claro-flores';
  flowers.computeBoundingSphere();
  flowers.boundingSphere.radius += 1;
  mark(flowers, { seen: { tiny: 0.0008 } });
  onlySeen?.add?.(flowers);
  await pause();

  // ---------- las velas ----------
  const wax = ['#ff5a2a', '#ffb03a', '#e4167c', '#ffd98a', '#ff7a1a'];
  const cups = new THREE.InstancedMesh(veladora(), bits, spots.length);
  const flames = new THREE.InstancedMesh(flameGeometry(), flameMaterial(U), spots.length);
  spots.forEach(([x, z, s], i) => {
    o.position.set(x, 0.02, z);
    o.rotation.set(0, r() * TAU, 0);
    o.scale.setScalar(s);
    o.updateMatrix();
    cups.setMatrixAt(i, o.matrix);
    flames.setMatrixAt(i, o.matrix);
    cups.setColorAt(i, col.set(wax[i % 5]));
  });
  for (const m of [cups, flames]) { m.computeBoundingSphere(); m.boundingSphere.radius += 4; mark(m); }
  cups.name = 'claro-velas';
  flames.name = 'claro-llamas';
  flames.renderOrder = 3;
  const swirl = createSwirl(group, U, rich ? 900 : low ? 380 : 620);

  // ---------- los retratos ----------
  const tl = new THREE.TextureLoader();
  const big = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.9), photoMaterial(0.94, 0.92, 0.9));
  big.position.set(...altar.frame);
  big.userData = { kind: 'guardian', id: memorial?.id ?? null, half: 0.95, noSnow: true, noSun: true, noAO: true };
  group.add(big);
  const two = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.86), photoMaterial(0.92, 0.9, 0.88));
  two.position.set(...altar.side);
  two.rotation.y = -0.22;
  two.userData = { noSnow: true, noSun: true, noAO: true };
  two.visible = false;
  group.add(two);
  const tag0 = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.36), photoMaterial(0.8, 0.8, 0.8));
  tag0.material.map = plaque('Fausto', [memorial?.birthYear, memorial?.passedYear].filter(Boolean).join(' – '));
  tag0.position.set(ALTAR.x, 1.45, ALTAR.z + 0.68);
  tag0.rotation.x = -0.18;
  mark(tag0);

  // Para tocarlo a él: unos cilindros que no se dibujan (el modelo se dobla en el shader y tiene demasiados triángulos).
  const touch = new THREE.Mesh(mergeGeometries([
    ...BODY_AT.map(([x, z, r, h]) => new THREE.CylinderGeometry(r, r, h, 10, 1).translate(x, h / 2, z)),
    new THREE.SphereGeometry(17, 12, 8).translate(0, GUARD.H * 0.89, 13),
  ]), new THREE.MeshBasicMaterial());
  touch.visible = false;
  touch.userData = { kind: 'guardian-body', noSnow: true, noSun: true, noAO: true };
  group.add(touch);

  let shown = -1;
  const api = {
    group, U, pickables: [big, touch], photo: big,
    // Hay una vela por cada una que le encendieron (y siempre las del camino).
    setCandles(n) {
      const c = Math.min(spots.length, base + Math.max(8, n));
      if (c === shown) return;
      shown = c;
      cups.count = c;
      flames.count = c;
      G.uCandle.value = 0.8 + 0.5 * smooth(0, 120, c - base);
    },
    setPhoto(m) {
      if (!m || big.userData.key === m.photo) return;
      big.userData.key = m.photo;
      big.userData.id = m.id;
      const t = petTexture(m);
      if (t) { big.material.map = t; big.material.needsUpdate = true; }
      const extra = (m.extraPhotos || [])[0];
      if (extra) tl.load(extra, (tx) => { tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; two.material.map = tx; two.material.needsUpdate = true; two.visible = true; });
    },
    // Dónde nace la llama de una vela (para la que acabás de encender).
    spotAt(i) { const s = spots[Math.min(spots.length - 1, i)]; const [x, z] = fromGlade(s[0], s[1]); return new THREE.Vector3(x, 0.5, z); },
    update(px, d) {
      U.uDen.value = G.uDen.value;
      U.uFog.value = G.uFog.value;
      U.uPx.value = px * 0.92;
      swirl.visible = d < 420;
    },
  };
  api.setPhoto(memorial);
  api.setCandles(memorial?.candles || 0);
  return api;
}
