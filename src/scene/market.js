// El mercado de Día de Muertos, afuera del jardín, entre las casas del pueblito: seis puestos con sus calacas vendedoras, un
// quiosco con músicos, mesitas para sentarse y, enfrente de la entrada, la ofrenda de todos con las fotos de las huellitas.
// Acá está sólo cómo se ve; qué se puede hacer está en ../market.js y dónde va cada cosa, en marketplan.js. Calacas de cartón
// pintado como las de Linares, con cara propia (nada de películas). Todo en código, sin luces nuevas: lo que alumbra se
// calcula en el piso y en el mapa de luz del jardín (gardenlight.js). Se baja recién al acercarte.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime, rand } from './world.js';
import { DAY_U } from './daylight.js';
import { uFrost } from './flora.js';
import { kitMaterial } from './navidad.js';
import { houseMaterial, glowMaterial } from './village.js';
import { picadoStrands } from './muertos.js';
import { vacantCellTexture } from './textures.js';
import { bakePatch } from './gardenlight.js';
import { peek } from './peek.js';
import { builder, BULBS, WOOD, DARKWOOD, CREAM, SNOW, GOLD, BRASS, IRON } from './build.js';
import { MARKET, SLOTS, POLES, GATE, GATE2 } from './marketplan.js';

const BONE = '#f7eeda';
const INK = '#2a1420';
const CLAY = '#b0552d';
const LEAF = '#2f7a3c';
const CEMPA = ['#ff8a12', '#ffa51f', '#f26a0a'];
const STALL = {
  flores: ['#d22f6e', '#7d1442'], dulces: ['#118f8b', '#0b5558'], pan: ['#e07a22', '#8a3d12'], mesas: ['#6a3fae', '#3b2169'],
  velas: ['#bb2433', '#651020'], papel: ['#2f66cf', '#1b3780'], juguetes: ['#2b8f4e', '#14512c'],
};
const TITLE = { flores: 'Flores', dulces: 'Calaveritas', pan: 'Pan y atole', mesas: 'La sobremesa', velas: 'Velas y copal', papel: 'Papel picado', juguetes: 'Para tu mascota' };
const W = 3.3; // ancho de cada puesto

// ---------- piezas ----------
// Todo se cuenta de cerca y con un celular en la mano: pocas caras por pieza (el mercado entero no llega a 90.000).
const few = (n, k, min) => Math.max(min, Math.round(n * k));
const sph = (r, a = 8, b = 6, ...arc) => new THREE.SphereGeometry(r, few(a, 0.68, 5), few(b, 0.62, 3), ...arc);
// Una caja con el canto de arriba gastado: 20 triángulos (la redondeada de three tiene 108).
function chunk(w, h, d, c) {
  const x = w / 2, y = h / 2, z = d / 2, X = x - c, Z = z - c, Y = y - c;
  const v = [];
  const q = (a, b, e, f) => v.push(...a, ...b, ...e, ...a, ...e, ...f);
  q([-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]);
  q([-x, Y, z], [x, Y, z], [X, y, Z], [-X, y, Z]); q([x, Y, -z], [-x, Y, -z], [-X, y, -Z], [X, y, -Z]);
  q([x, Y, z], [x, Y, -z], [X, y, -Z], [X, y, Z]); q([-x, Y, -z], [-x, Y, z], [-X, y, Z], [-X, y, -Z]);
  q([-x, -y, z], [x, -y, z], [x, Y, z], [-x, Y, z]); q([x, -y, -z], [-x, -y, -z], [-x, Y, -z], [x, Y, -z]);
  q([x, -y, z], [x, -y, -z], [x, Y, -z], [x, Y, z]); q([-x, -y, -z], [-x, -y, z], [-x, Y, z], [-x, Y, -z]);
  q([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// Media luna de tela que cuelga (las ondas de los toldos y los manteles), de las dos caras.
function tongue(r, n = 6) {
  const v = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / n) * Math.PI, b = Math.PI + ((i + 1) / n) * Math.PI;
    const A = [Math.cos(a) * r, Math.sin(a) * r, 0], C = [Math.cos(b) * r, Math.sin(b) * r, 0];
    v.push(0, 0, 0.01, A[0], A[1], 0.01, C[0], C[1], 0.01, 0, 0, -0.01, C[0], C[1], -0.01, A[0], A[1], -0.01);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// Gotita pintada: un disco apenas abombado que mira hacia +z.
function dab(r, n = 6, up = 0.35) {
  const v = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; v.push(0, 0, r * up, Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// El mismo armador de siempre (build.js), con la mano liviana. `flower` no suma triángulos acá: las flores van todas juntas,
// repetidas, en un solo dibujo (`marigolds`).
function maker() {
  const B = builder();
  const { cyl, ring, push } = B;
  B.flowers = [];
  B.flower = (x, y, z, r, color) => { B.flowers.push([x, y, z, r, color]); return B; };
  B.box = (w, h, d, x, y, z, color, r = 0.02, rot = [0, 0, 0]) => push(r ? chunk(w, h, d, Math.min(r, w * 0.3, h * 0.3, d * 0.3)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, ...rot);
  B.cyl = (r0, r1, h, x, y, z, color, o = {}) => cyl(r0, r1, h, x, y, z, color, { ...o, n: few(o.n ?? 16, 0.72, 4) });
  B.ball = (r, x, y, z, color, k = 1, n = 12) => push(r < 0.024 ? new THREE.OctahedronGeometry(r * 1.1, 0) : sph(r, n, n * 0.7), color, x, y, z, 0, 0, 0, k);
  B.ring = (R, r, x, y, z, color, o = {}) => ring(R, r, x, y, z, color, { ...o, n: few(o.n ?? 20, 0.68, 5), k: 3 });
  B.wire = (a, b, sag, r, color, n = 6) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const k = i / n; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k)); }
    return push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 3), color);
  };
  return B;
}
// Un pomponcito de cempasúchil para lo que se mueve (la corona de las calacas, el ramo): 24 triángulos.
const poms = new Map();
function pom(color) {
  if (poms.has(color)) return poms.get(color);
  const g = new THREE.SphereGeometry(1, 6, 3).toNonIndexed();
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = Math.abs(Math.sin(v.x * 37.7 + v.y * 91.3 + v.z * 57.1) * 43.7) % 1;
    v.multiplyScalar(0.84 + 0.3 * h);
    p.setXYZ(i, v.x, v.y, v.z);
    c.set(color).multiplyScalar(0.5 + 0.7 * h);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  poms.set(color, g);
  return g;
}
// Todas las flores del mercado: una pelotita con el borde rizado y, pintados en el shader, los pétalos en ruedas que se
// encajan como tejas, con su sombra y su relieve.
function marigolds(list, tier) {
  const geo = new THREE.SphereGeometry(1, 8, 4);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const row = Math.floor(i / 9); const k = row === 0 || row === 4 ? 0.9 : (i % 9 + row) % 2 ? 1.1 : 0.88; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.86, p.getZ(i) * k); } }
  geo.deleteAttribute('uv');
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vMg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMg = position;');
    sh.fragmentShader = `varying vec3 vMg;\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mP = normalize(vMg + vec3(1e-4));
        float mTh = acos(clamp(mP.y, -1.0, 1.0)) * 3.0;            // ruedas de pétalos, de la punta hacia abajo
        float mRw = floor(mTh), mFr = mTh - mRw;
        float mN = floor(5.0 + 13.0 * sin(clamp((mRw + 0.6) / 3.0, 0.05, 3.09)));
        float mA = fract((atan(mP.z, mP.x + 1e-5) / 6.2832 + 0.5) * mN + 0.5 * mod(mRw, 2.0)) - 0.5;
        float mFar = clamp(fwidth(mTh) * 1.3, 0.0, 1.0);
        float mPt = clamp(1.0 - mA * mA * 3.4 - (1.0 - mFr) * 0.72, 0.0, 1.0); // alto en la punta, hundido donde nace
        float mH = mix(mPt, 0.5, mFar);
        diffuseColor.rgb *= mix(0.42, 1.12, mH) * mix(vec3(1.0, 0.72, 0.62), vec3(1.0), clamp(mH * 1.4, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          float mB = mH * 0.016;
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec3 nn = abs(det) * normal - sign(det) * (dFdx(mB) * r1 + dFdy(mB) * r2);
          normal = dot(nn, nn) > 1e-14 ? normalize(nn) : normal;
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(0.24, 0.17, 0.1);');
  };
  mat.customProgramCacheKey = () => 'mercado-flor-1';
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const rnd = rand(909);
  list.forEach(([x, y, z, r, color], i) => {
    im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set((rnd() - 0.5) * 1.5, rnd() * 6.28, (rnd() - 0.5) * 1.5)), new THREE.Vector3(r, r, r)));
    im.setColorAt(i, c.set(color).multiplyScalar(0.86 + rnd() * 0.24));
  });
  im.name = 'mercado-flores';
  im.userData = { noSnow: true, noSun: true, seen: { tiny: 0.0022 } };
  im.computeBoundingSphere();
  return im;
}
// Una tira de tela: `pts` son [y, z] de atrás hacia adelante.
function ribbon(x0, x1, pts, t = 0.025) {
  const v = [];
  const q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [y0, z0] = pts[i];
    const [y1, z1] = pts[i + 1];
    q([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]);
    q([x0, y0 - t, z0], [x1, y0 - t, z0], [x1, y1 - t, z1], [x0, y1 - t, z1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// Una florcita pintada: abanico de pétalos redondos y su botón (mira hacia +z).
const fans = new Map();
function petals(B, x, y, z, R, r, n, color, core) {
  if (!fans.has(n)) {
    const v = [];
    const N = n * 3;
    const at = (i) => { const a = (i / N) * Math.PI * 2; const k = i % 3 ? 1 : 0.7; return [Math.cos(a) * k, Math.sin(a) * k, i % 3 ? 0.03 : -0.02]; };
    for (let i = 0; i < N; i++) v.push(0, 0, 0.09, ...at(i), ...at(i + 1));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    fans.set(n, g);
  }
  B.push(fans.get(n), color, x, y, z, 0, 0, 0, R + r);
  B.push(dab(R * 0.66, 6), core, x, y, z + (R + r) * 0.07, 0, 0, 0);
}
// Guirnalda de cempasúchil por una lista de puntos.
function garland(B, at, n, r, rnd, green = 0.3) {
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = at(i / n);
    B.flower(x + (rnd() - 0.5) * r * 0.5, y + (rnd() - 0.5) * r * 0.5, z + (rnd() - 0.5) * r * 0.4, r * (0.86 + rnd() * 0.34), rnd() < 0.16 ? '#c9225f' : CEMPA[Math.floor(rnd() * 3)]);
    if (rnd() < green) B.push(new THREE.OctahedronGeometry(r * 0.8, 0), LEAF, x + (rnd() - 0.5) * r * 1.6, y - r * 0.5, z - r * 0.5);
  }
}
function bulbs(B, L, a, b, sag, n, off = 0, r = 0.05) {
  B.wire(a, b, sag, 0.011, '#2b2a2c', Math.max(6, Math.round(n / 1.6)));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    L.push(new THREE.OctahedronGeometry(r * 1.15, 0), (i + off) % 3 ? '#ffb35a' : BULBS[(i + off) % BULBS.length], a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag - r, a[2] + (b[2] - a[2]) * k);
  }
}
const flameUp = (L, x, y, z, s = 1) => { L.push(sph(0.02 * s, 6, 5), '#ffb547', x, y + 0.045 * s, z, 0, 0, 0, [1, 2.1, 1]); };
function candle(B, L, x, y, z, h, r, color, lit = true) {
  B.cyl(r * 1.08, r, h, x, y + h / 2, z, color, { n: 9 });
  if (lit) flameUp(L, x, y + h, z, 1 + r * 6);
}
// Una calaverita de azúcar, chiquita (sobre el mostrador).
function sugar(B, x, y, z, s, hue, ry = 0) {
  const c = new THREE.Color().setHSL(hue, 0.85, 0.5).getStyle();
  const d = new THREE.Color().setHSL((hue + 0.45) % 1, 0.8, 0.45).getStyle();
  const sn = Math.sin(ry);
  const cs = Math.cos(ry);
  const at = (lx, ly, lz) => [x + (lx * cs + lz * sn) * s, y + ly * s, z + (-lx * sn + lz * cs) * s];
  const big = s > 1.4; // las que se ven de cerca llevan más caras
  B.push(big ? new THREE.SphereGeometry(0.1 * s, 18, 12) : sph(0.1 * s, 10, 7), '#fbf4e8', ...at(0, 0.125, 0), 0, ry, 0, [1, 0.96, 0.92]);
  B.box(0.105 * s, 0.055 * s, 0.09 * s, ...at(0, 0.03, 0.018), '#f3e8d6', 0, [0, ry, 0]);
  for (const k of [-1, 1]) {
    B.push(dab(0.036 * s, big ? 14 : 7), c, ...at(k * 0.041, 0.125, 0.083), 0, ry + k * 0.38, 0, 1);
    B.push(dab(0.023 * s, big ? 12 : 6), INK, ...at(k * 0.042, 0.125, 0.09), 0, ry + k * 0.38, 0, 1);
  }
  B.push(dab(0.022 * s, big ? 10 : 5), d, ...at(0, 0.178, 0.079), -0.55, ry, 0, 1);
}
function bread(B, x, y, z, s, sugarCoat = false) {
  B.push(sph(0.14 * s, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#b9672c', x, y, z, 0, 0, 0, [1, 0.62, 1]);
  for (let i = 0; i < 2; i++) {
    B.push(new THREE.TorusGeometry(0.118 * s, 0.019 * s, 3, 6, Math.PI), '#d8954a', x, y + 0.002, z, 0, i * Math.PI / 2 + 0.6, 0, [1, 0.7, 1]);
  }
  B.ball(0.034 * s, x, y + 0.088 * s, z, '#e0a259', 1, 8);
  if (sugarCoat) for (let i = 0; i < 9; i++) { const a = i * 2.4; B.ball(0.008 * s, x + Math.cos(a) * 0.085 * s, y + 0.07 * s, z + Math.sin(a) * 0.085 * s, '#fffaf0', 1, 4); }
}
const cup = (B, x, y, z, s = 1, color = CLAY) => {
  B.cyl(0.038 * s, 0.048 * s, 0.085 * s, x, y + 0.043 * s, z, color, { n: 10 });
  B.cyl(0.041 * s, 0.041 * s, 0.006 * s, x, y + 0.083 * s, z, '#e9c79a', { n: 10 });
  B.ring(0.026 * s, 0.008 * s, x + 0.052 * s, y + 0.045 * s, z, color, { n: 8, k: 4 });
};
function bone(B, x, y, z, s, color, rot = [0, 0, 0]) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot));
  const v = new THREE.Vector3();
  const at = (lx, ly) => { v.set(lx * s, ly * s, 0).applyMatrix4(m); return [x + v.x, y + v.y, z + v.z]; };
  B.push(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.16 * s, 7).rotateZ(Math.PI / 2), color, x, y, z, ...rot);
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.ball(0.028 * s, ...at(a * 0.085, b * 0.021), color, 1, 7);
}

// ---------- el puesto ----------
function stall(id, frosty) {
  const B = maker();
  const L = maker();
  const [A, D] = STALL[id];
  const rnd = rand(id.length * 91 + id.charCodeAt(0));
  const w = W;
  const table = id === 'mesas';
  if (table) {
    // La sobremesa va al aire libre (así la cámara te ve sentarte): dos postes atrás, el cartel y una guirnalda.
    for (const s of [-1, 1]) { B.box(0.1, 2.95, 0.1, s * (w / 2 - 0.1), 1.47, -1.1, WOOD, 0.02); B.ball(0.09, s * (w / 2 - 0.1), 3.0, -1.1, GOLD, 1, 9); }
    B.box(w + 0.1, 0.07, 0.07, 0, 2.86, -1.1, DARKWOOD, 0.015);
    garland(B, (k) => [-(w / 2 - 0.1) + (w - 0.2) * k, 2.93 + Math.sin(Math.PI * k) * 0.3, -1.1], 21, 0.1, rnd, 0.3);
    bulbs(B, L, [-w / 2 + 0.1, 2.2, -1.04], [w / 2 - 0.1, 2.2, -1.04], 0.12, 11, 0, 0.042);
    GOODS[id](B, L, rnd, 0.95);
    return { body: B, glow: L };
  }
  // Postes y travesaños.
  for (const s of [-1, 1]) {
    B.box(0.1, 2.34, 0.1, s * (w / 2 - 0.04), 1.17, 0.86, WOOD, 0.02);
    B.box(0.1, 2.84, 0.1, s * (w / 2 - 0.04), 1.42, -0.86, WOOD, 0.02);
    B.box(0.06, 0.06, 1.8, s * (w / 2 - 0.04), 2.58, 0, DARKWOOD, 0, [0.28, 0, 0]);
  }
  B.box(w + 0.12, 0.08, 0.08, 0, 2.3, 0.88, DARKWOOD, 0.015);
  B.box(w + 0.12, 0.08, 0.08, 0, 2.8, -0.86, DARKWOOD, 0.015);
  // El toldo a rayas, con panza, y sus ondas colgando.
  const N = 9;
  const sw = (w + 0.36) / N;
  const top = (k) => [2.92 - 0.62 * k - Math.sin(Math.PI * k) * 0.07, -1.08 + 2.42 * k];
  for (let i = 0; i < N; i++) {
    const x0 = -(w + 0.36) / 2 + i * sw;
    const c = i % 2 ? CREAM : A;
    B.push(ribbon(x0, x0 + sw, [0, 0.25, 0.5, 0.75, 1].map(top)), c);
    const [y, z] = top(1);
    B.box(sw, 0.14, 0.022, x0 + sw / 2, y - 0.07, z, c, 0);
    B.push(tongue(sw / 2), c, x0 + sw / 2, y - 0.14, z);
    B.ball(0.03, x0 + sw / 2, y - 0.14 - sw / 2, z, i % 2 ? A : GOLD, 1, 6);
    if (frosty) {
      // Nieve sobre la parte de atrás del toldo, que se afina hacia adelante.
      const e = 0.42 + rnd() * 0.3;
      B.push(ribbon(x0, x0 + sw, [0, e * 0.45, e * 0.85, e].map((k, j) => { const [yy, zz] = top(k); return [yy + [0.1, 0.095, 0.06, 0.012][j], zz]; }), 0.09), SNOW);
      B.push(sph(sw * 0.42, 7, 5), SNOW, x0 + sw / 2, top(e * 0.9)[0] + 0.02, top(e * 0.9)[1], 0.25, 0, 0, [1.2, 0.18, 0.7]);
    }
  }
  // Lona de atrás y a los costados, a media altura.
  for (let i = 0; i < 8; i++) B.plank(w / 8 - 0.015, 1.5, 0.04, -w / 2 + (i + 0.5) * (w / 8), 0.95, -0.9, i % 2 ? D : new THREE.Color(D).multiplyScalar(1.22).getStyle());
  // Guirnalda de flores en el frente y las lamparitas.
  const [fy, fz] = top(1);
  garland(B, (k) => [-(w / 2 + 0.1) + (w + 0.2) * k, fy + 0.03 - Math.abs(Math.sin(k * Math.PI * 3)) * 0.05, fz + 0.03], 19, 0.085, rnd, 0.2);
  bulbs(B, L, [-w / 2, 2.2, 0.8], [0, 2.24, 0.8], 0.1, 6, 0, 0.042);
  bulbs(B, L, [0, 2.24, 0.8], [w / 2, 2.2, 0.8], 0.1, 6, 3, 0.042);
  // El farolito que alumbra el puesto.
  B.cyl(0.008, 0.008, 0.36, 0, 2.38, 0.05, IRON, { n: 5 });
  B.cyl(0.09, 0.05, 0.05, 0, 2.2, 0.05, IRON, { n: 10 });
  L.push(sph(0.095, 12, 9), '#ffbf6e', 0, 2.09, 0.05, 0, 0, 0, [1, 1.15, 1]);
  {
    // Mostrador: tablones pintados, cornisa y tres flores.
    const n = 11;
    for (let i = 0; i < n; i++) B.plank(w / n - 0.012, 0.84, 0.05, -w / 2 + (i + 0.5) * (w / n), 0.44, 0.84, i % 2 ? A : new THREE.Color(A).multiplyScalar(0.8).getStyle());
    for (const s of [-1, 1]) B.plank(0.05, 0.84, 0.72, s * (w / 2 - 0.03), 0.44, 0.5, D);
    B.box(w + 0.16, 0.07, 0.96, 0, 0.9, 0.52, WOOD, 0.02);
    B.box(w + 0.06, 0.07, 0.07, 0, 0.12, 0.88, GOLD, 0.015);
    B.box(w + 0.06, 0.05, 0.05, 0, 0.8, 0.885, GOLD, 0.012);
    for (const x of [-1.05, 0, 1.05]) { petals(B, x, 0.46, 0.885, 0.115, 0.062, 8, x ? CREAM : '#ffb52e', x ? GOLD : '#c9225f', 0.3); for (const s of [-1, 1]) B.push(sph(0.075, 6, 4), '#2f8f4e', x + s * 0.235, 0.4, 0.878, 0, 0, s * 0.5, [1.5, 0.55, 0.25]); }
    // Mantelito bordado que cae en el medio.
    B.push(ribbon(-w * 0.44, w * 0.44, [[0.945, 0.12], [0.947, 0.99]], 0.01), CREAM);
    for (let i = 0; i < 11; i++) B.push(new THREE.CylinderGeometry(0.13, 0.13, 0.014, 3), i % 2 ? CREAM : A, -w * 0.4 + i * (w * 0.08), 0.905, 1.006, Math.PI / 2, 0, 0, [1, 1, 0.8]);
  }
  GOODS[id](B, L, rnd, 0.95);
  return { body: B, glow: L };
}

const GOODS = {
  flores(B, L, rnd, y) {
    const bunch = (x, yy, z, r, colors, n) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4;
        const d = Math.sqrt((i + 0.4) / n) * r;
        B.flower(x + Math.cos(a) * d, yy + Math.sqrt(Math.max(0, 1 - (d / r) ** 2)) * r * 0.55 + rnd() * 0.02, z + Math.sin(a) * d, 0.066 + rnd() * 0.022, colors[Math.floor(rnd() * colors.length)]);
      }
      B.push(sph(r * 0.96, 9, 6), LEAF, x, yy - r * 0.1, z, 0, 0, 0, [1, 0.62, 1]);
    };
    const pail = (x, yy, z, r, h, c) => { B.cyl(r * 0.78, r, h, x, yy + h / 2, z, c, { n: 14 }); B.ring(r, 0.012, x, yy + h, z, '#e9edf2', { ax: 'y', n: 14, k: 5 }); };
    const C = [CEMPA, ['#b3124f', '#d11f63'], ['#fff3df', '#f6e4c4'], CEMPA, ['#7a2ca0', '#a14bc4']];
    [-1.25, -0.63, 0.63, 1.25].forEach((x, i) => { pail(x, y, 0.55, 0.15, 0.22, ['#9fb4c0', '#c98a3c', '#9fb4c0', '#2f8f8b'][i]); bunch(x, y + 0.27, 0.55, 0.24, C[i], 15); });
    // En el piso, adelante: baldes grandes.
    [[-1.9, 1.05, 0], [-1.45, 1.45, 3], [1.92, 1.0, 1], [1.5, 1.42, 2], [2.0, 1.62, 0]].forEach(([x, z, c], i) => { pail(x, 0, z, 0.2, 0.34, ['#8fa7b5', '#b4572c', '#c9a24a'][i % 3]); bunch(x, 0.42, z, 0.31, C[c], 19); });
    // Ramos ya armados sobre el mostrador.
    for (const x of [-0.2, 0.2]) { B.push(new THREE.ConeGeometry(0.1, 0.3, 9, 1, true), CREAM, x, y + 0.09, 0.74, 1.9, 0, x); for (let i = 0; i < 6; i++) B.flower(x + (rnd() - 0.5) * 0.16, y + 0.12 + rnd() * 0.08, 0.86 + rnd() * 0.06, 0.055, CEMPA[i % 3]); }
  },
  pan(B, L, rnd, y) {
    // Bandejas de pan de muerto, en pirámide.
    for (const [x, n] of [[-1.05, 3], [0.98, 2]]) {
      B.cyl(0.36, 0.36, 0.03, x, y + 0.015, 0.55, '#c9cdd2', { n: 18 });
      for (let l = 0; l < n; l++) { const m = [6, 4, 1][l + (3 - n)]; for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2 + l; const r = m === 1 ? 0 : m === 4 ? 0.13 : 0.23; bread(B, x + Math.cos(a) * r, y + 0.03 + l * 0.1, 0.55 + Math.sin(a) * r, 0.86, (i + l) % 2 === 0); } }
    }
    // La olla de barro del atole, con su cucharón, sobre un anafe prendido.
    B.cyl(0.24, 0.27, 0.12, 0.12, y + 0.06, 0.42, '#6d3a26', { n: 14 });
    L.push(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), '#ff7a2a', 0.12, y + 0.125, 0.42);
    B.push(sph(0.27, 16, 10), CLAY, 0.12, y + 0.34, 0.42, 0, 0, 0, [1, 0.88, 1]);
    B.cyl(0.19, 0.21, 0.08, 0.12, y + 0.58, 0.42, '#c9693a', { n: 16 });
    B.cyl(0.175, 0.175, 0.01, 0.12, y + 0.615, 0.42, '#eac79c', { n: 16 });
    for (const s of [-1, 1]) B.ring(0.06, 0.018, 0.12 + s * 0.28, y + 0.42, 0.42, '#c9693a', { n: 10, k: 5 });
    for (let i = 0; i < 9; i++) petals(B, 0.12 + Math.sin((i / 9) * 6.283) * 0.262, y + 0.35, 0.42 + Math.cos((i / 9) * 6.283) * 0.262, 0.022, 0.014, 5, CREAM, GOLD, 1);
    B.cyl(0.012, 0.012, 0.42, 0.22, y + 0.76, 0.36, WOOD, { n: 6 });
    for (let i = 0; i < 5; i++) cup(B, -0.48 + (i % 3) * 0.13, y, 0.7 + Math.floor(i / 3) * 0.13, 1.1, i % 2 ? '#c9693a' : CLAY);
    cup(B, 0.5, y, 0.78, 1.15); cup(B, 0.62, y, 0.66, 1.1, '#c9693a');
    // Canastas en el piso.
    for (const [x, z] of [[-1.92, 1.12], [1.95, 1.2]]) { B.cyl(0.24, 0.3, 0.26, x, 0.13, z, '#b98544', { n: 14 }); B.ring(0.3, 0.025, x, 0.26, z, '#d8a862', { ax: 'y', n: 16, k: 5 }); for (let i = 0; i < 6; i++) bread(B, x + Math.cos(i * 1.05) * 0.15, 0.25, z + Math.sin(i * 1.05) * 0.15, 0.95, i % 2 > 0); }
  },
  velas(B, L, rnd, y) {
    const col = ['#fbeccb', '#c6212f', '#e5569a', '#ffb02e', '#7b3fb0', '#1f8f86'];
    for (let i = 0; i < 22; i++) candle(B, L, -1.42 + (i % 11) * 0.155, y, 0.3 + Math.floor(i / 11) * 0.16 + rnd() * 0.03, 0.12 + ((i * 7) % 5) * 0.055, 0.034 + (i % 3) * 0.008, col[(i * 5) % 6], i % 2 === 0);
    // Velas altas de escama, con flores de cera.
    for (const [x, h] of [[0.62, 0.52], [0.9, 0.66], [1.18, 0.46]]) { candle(B, L, x, y, 0.4, h, 0.045, '#fbeccb'); for (let i = 0; i < 4; i++) petals(B, x, y + 0.1 + i * 0.1, 0.45, 0.024, 0.017, 5, col[1 + (i % 4)], GOLD, 0.6); }
    // Colgadas de a pares.
    for (let i = 0; i < 10; i++) { const x = -1.3 + i * 0.29; for (const s of [-0.03, 0.03]) B.cyl(0.017, 0.009, 0.34, x + s, 1.98, -0.5, col[i % 6], { n: 7 }); B.cyl(0.004, 0.004, 0.25, x, 2.26, -0.5, CREAM, { n: 4 }); }
    // El sahumerio: copal que humea.
    B.cyl(0.09, 0.05, 0.12, 1.02, y + 0.06, 0.8, INK, { n: 12 });
    B.cyl(0.05, 0.15, 0.12, 1.02, y + 0.17, 0.8, '#3b2430', { n: 14 });
    L.push(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), '#ff6a2a', 1.02, y + 0.225, 0.8);
    for (const [x, z, h] of [[-1.92, 1.05, 0.5], [-1.72, 1.32, 0.34], [1.9, 1.05, 0.44], [1.72, 1.34, 0.62], [2.06, 1.36, 0.3]]) candle(B, L, x, 0, z, h, 0.085, col[Math.floor(rnd() * 6)]);
  },
  papel(B, L, rnd, y) {
    const col = ['#e4167c', '#ff9a1f', '#7b2cbf', '#2bb673', '#14b3b0', '#ffcf3a', '#2f6fd6'];
    // Pilas y rollos de papel de China.
    [-1.2, -0.72, 0.74, 1.22].forEach((x, i) => { for (let k = 0; k < 7; k++) B.box(0.36, 0.02, 0.28, x + (rnd() - 0.5) * 0.02, y + 0.012 + k * 0.022, 0.5, col[(k + i * 2) % 7], 0, [0, (rnd() - 0.5) * 0.16, 0]); });
    for (let i = 0; i < 6; i++) B.cyl(0.042, 0.042, 0.62, -0.02 + (i % 3) * 0.02, y + 0.045 + Math.floor(i / 3) * 0.075, 0.3 + (i % 3) * 0.09, col[(i * 3) % 7], { ax: 'x', n: 10 });
    // El que se está calando, con cincel y mazo.
    B.box(0.5, 0.03, 0.36, 0, y + 0.02, 0.76, DARKWOOD, 0.008);
    B.box(0.44, 0.012, 0.3, 0, y + 0.042, 0.76, '#e4167c', 0);
    for (let i = 0; i < 9; i++) B.push(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 6), DARKWOOD, -0.16 + (i % 3) * 0.16, y + 0.046, 0.67 + Math.floor(i / 3) * 0.09);
    B.cyl(0.012, 0.012, 0.16, 0.2, y + 0.09, 0.8, '#c4c9d0', { n: 6 });
    B.cyl(0.035, 0.035, 0.1, -0.3, y + 0.05, 0.84, WOOD, { ax: 'x', n: 8 });
    for (const [x, z] of [[-1.9, 1.15], [1.92, 1.12]]) { B.cyl(0.2, 0.25, 0.42, x, 0.21, z, '#b98544', { n: 12 }); for (let i = 0; i < 6; i++) B.cyl(0.036, 0.036, 0.75, x + Math.cos(i) * 0.12, 0.48, z + Math.sin(i) * 0.12, col[i], { n: 7 }); }
  },
  dulces(B, L, rnd, y) {
    // Tres escalones de calaveritas de azúcar.
    for (let l = 0; l < 3; l++) {
      B.box(2.9, 0.1 + l * 0.13, 0.22, 0, y + (0.1 + l * 0.13) / 2, 0.72 - l * 0.23, l % 2 ? '#e8b23c' : '#c9225f', 0.012);
      const n = [8, 7, 6][l];
      for (let i = 0; i < n; i++) sugar(B, -1.27 + (2.54 / (n - 1)) * i, y + 0.1 + l * 0.13, 0.72 - l * 0.23, 0.95 + l * 0.12, (i * 0.17 + l * 0.31) % 1, (rnd() - 0.5) * 0.35);
    }
    // Frascos con caramelos.
    for (const [x, h] of [[-1.92, 0.93], [1.93, 0.55]]) { B.cyl(0.2, 0.2, 0.5, x, 0.25, 1.12, h > 0.7 ? '#0e7f7d' : '#d8733a', { n: 14 }); sugar(B, x, 0.5, 1.12, 2.3, h); }
  },
  juguetes(B, L, rnd, y) {
    const col = ['#e4167c', '#ff9a1f', '#2bb673', '#2f6fd6', '#ffcf3a', '#c6212f'];
    // Huesitos en una fuente, pelotas y sogas.
    B.cyl(0.2, 0.32, 0.09, -1.05, y + 0.045, 0.58, CLAY, { n: 16 });
    for (let i = 0; i < 9; i++) bone(B, -1.05 + (rnd() - 0.5) * 0.3, y + 0.1 + rnd() * 0.07, 0.58 + (rnd() - 0.5) * 0.24, 1.15, '#fbf0d8', [rnd() * 0.6, rnd() * 3, rnd() * 0.5]);
    for (let i = 0; i < 6; i++) { const x = -0.34 + (i % 3) * 0.19; const z = 0.5 + Math.floor(i / 3) * 0.2; B.ball(0.085, x, y + 0.085, z, col[i], 1, 12); B.ring(0.086, 0.012, x, y + 0.085, z, CREAM, { n: 14, k: 4, rot: i }); }
    // Perritos de cartón pintado (artesanía propia).
    for (const [x, c, d] of [[0.5, '#c6212f', GOLD], [0.9, '#2f6fd6', '#ffcf3a'], [1.3, '#7b2cbf', '#ff9a1f']]) {
      B.push(sph(0.075, 10, 7), c, x, y + 0.15, 0.55, 0, 0.5, 0, [0.85, 0.85, 1.5]);
      B.ball(0.066, x + 0.06, y + 0.26, 0.65, c, [1, 0.95, 1.05], 10);
      B.ball(0.032, x + 0.085, y + 0.24, 0.71, d, 1, 7);
      for (const s of [-1, 1]) { B.push(new THREE.ConeGeometry(0.026, 0.075, 5), c, x + 0.06 + s * 0.04, y + 0.33, 0.63 - s * 0.02, 0, 0, -s * 0.2); for (const f of [-1, 1]) B.cyl(0.018, 0.02, 0.1, x + s * 0.04 + f * 0.035, y + 0.05, 0.55 + f * 0.075 - s * 0.02, c, { n: 6 }); }
      for (let i = 0; i < 6; i++) B.ball(0.013, x + Math.cos(i) * 0.05, y + 0.18 + Math.sin(i * 1.7) * 0.03, 0.55 + Math.sin(i) * 0.08 + 0.02, d, 1, 5);
      B.cyl(0.014, 0.008, 0.1, x - 0.05, y + 0.22, 0.45, d, { n: 5 });
    }
    // Pañuelos y sogas colgadas.
    for (let i = 0; i < 8; i++) { const x = -1.28 + i * 0.365; B.push(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 3).rotateX(Math.PI / 2).rotateZ(Math.PI), col[i % 6], x, 1.98, -0.45); B.box(0.3, 0.03, 0.02, x, 2.065, -0.45, CREAM, 0); }
    for (const [x, z] of [[-1.92, 1.12], [1.94, 1.16]]) { B.cyl(0.22, 0.28, 0.28, x, 0.14, z, '#b98544', { n: 12 }); for (let i = 0; i < 7; i++) bone(B, x + Math.cos(i * 0.9) * 0.12, 0.3 + (i % 2) * 0.05, z + Math.sin(i * 0.9) * 0.12, 1.7, i % 3 ? '#fbf0d8' : '#e8b98a', [0, i, 0.4]); }
  },
  mesas(B, L, rnd) {
    // Una mesa larga con mantel, dos bancos y algo servido.
    B.box(2.3, 0.05, 0.86, 0, 0.72, 0.1, CREAM, 0.015);
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) B.push(new THREE.CylinderGeometry(0.12, 0.12, 0.014, 3), i % 2 ? '#e4167c' : '#ff9a1f', -1.08 + i * 0.18, 0.67, 0.1 + s * 0.437, s * Math.PI / 2, 0, 0, [1, 1, 0.8]);
    for (const x of [-0.95, 0.95]) for (const z of [-0.2, 0.4]) B.cyl(0.035, 0.035, 0.7, x, 0.35, z, DARKWOOD, { n: 8 });
    for (const z of [-0.62, 0.86]) { B.box(2.2, 0.06, 0.34, 0, 0.42, z, WOOD, 0.02); for (const x of [-0.9, 0.9]) B.box(0.07, 0.4, 0.28, x, 0.2, z, DARKWOOD, 0.01); }
    for (const [x, z] of [[-0.72, 0.28], [0.06, 0.3], [0.78, 0.26], [-0.4, -0.12], [0.44, -0.1]]) cup(B, x, 0.745, z, 1.1, rnd() < 0.5 ? CLAY : '#c9693a');
    for (const x of [-0.36, 0.42]) { B.cyl(0.2, 0.2, 0.014, x, 0.752, 0.1, '#2f66cf', { n: 16 }); bread(B, x, 0.76, 0.1, 1.05, true); }
    B.cyl(0.055, 0.07, 0.16, 0.02, 0.825, 0.02, '#118f8b', { n: 10 });
    for (let i = 0; i < 7; i++) B.flower(0.02 + Math.cos(i * 2.4) * 0.07, 0.96 + (i % 3) * 0.035, 0.02 + Math.sin(i * 2.4) * 0.07, 0.055, CEMPA[i % 3]);
    candle(B, L, -0.12, 0.745, 0.34, 0.09, 0.03, '#fbeccb'); candle(B, L, 0.98, 0.745, 0.0, 0.12, 0.03, '#c6212f'); candle(B, L, -0.98, 0.745, 0.05, 0.1, 0.03, '#ffb02e');
  },
};

// ---------- la ofrenda de todos ----------
export const STEP_Y = [0.45, 0.92, 1.4];
// Las fotos: x, escalón, ancho. La del medio, arriba, es la de Luca (o la destacada).
const FRAME_Z = [0, -0.06, -0.65]; // cada foto, adelante del escalón de arriba
const FRAMES = [[0, 2, 0.66], [-1.02, 2, 0.46], [1.02, 2, 0.46], [-0.58, 1, 0.44], [0.58, 1, 0.44], [-1.52, 1, 0.44], [1.52, 1, 0.44]];
const LEAVE = Array.from({ length: 8 }, (_, i) => [(i % 2 ? 1 : -1) * (0.24 + Math.floor(i / 2) * 0.47), STEP_Y[0], 0.72 + (Math.floor(i / 2) % 2) * 0.12]);
const ARCH = (k) => { const a = Math.PI * k; return k < 0 || k > 1 ? [0, 0, 0] : [-Math.cos(a) * 2.45, 2.7 + Math.sin(a) * 1.05, -0.5]; };
function altar(frosty) {
  const B = maker();
  const L = maker();
  const rnd = rand(1102);
  const cloth = ['#b01860', '#e2741c', '#6a2c9a'];
  const edge = ['#ffb52e', '#e4167c', '#ffb52e'];
  const depth = [[-0.95, 1.05], [-0.95, 0.42], [-0.95, -0.18]];
  const wide = [4.5, 4.1, 3.6];
  STEP_Y.forEach((y, l) => {
    const [z0, z1] = depth[l];
    B.box(wide[l], y, z1 - z0, 0, y / 2, (z0 + z1) / 2, cloth[l], 0.025);
    B.box(wide[l] + 0.05, 0.022, z1 - z0 + 0.05, 0, y + 0.004, (z0 + z1) / 2, CREAM, 0.008);
    const n = 15 - l;
    for (let i = 0; i < n; i++) {
      const x = -wide[l] / 2 + (i + 0.5) * (wide[l] / n);
      B.push(tongue(wide[l] / n / 2, 5), i % 2 ? edge[l] : CREAM, x, y - 0.02, z1 + 0.018);
      B.ball(0.02, x, y - 0.02 - wide[l] / n / 2, z1 + 0.024, GOLD, 1, 5);
    }
  });
  // El arco de cempasúchil: por ahí llegan.
  for (const s of [-1, 1]) { B.cyl(0.06, 0.05, 2.75, s * 2.45, 1.37, -0.5, WOOD, { n: 8 }); garland(B, (k) => [s * 2.45 + Math.sin(k * 18) * 0.05, 0.12 + 2.55 * k, -0.5 + Math.cos(k * 18) * 0.05], 17, 0.13, rnd, 0.25); }
  garland(B, ARCH, 36, 0.145, rnd, 0.25);
  // Marcos dorados.
  for (const [x, l, w] of FRAMES) {
    const h = w * 1.25;
    const y = STEP_Y[l] + h / 2 + 0.05;
    const z = FRAME_Z[l];
    const b = 0.045 + w * 0.03;
    for (const s of [-1, 1]) { B.box(b, h + b * 2, 0.05, x + s * (w / 2 + b / 2), y, z, GOLD, 0.014, [-0.1, 0, 0]); B.box(w + b * 2, b, 0.05, x, y + s * (h / 2 + b / 2), z - s * h * 0.05, GOLD, 0.014, [-0.1, 0, 0]); }
    B.box(w, h, 0.02, x, y, z - 0.012, DARKWOOD, 0, [-0.1, 0, 0]);
    petals(B, x, y + h / 2 + b * 1.1, z - h * 0.05 + 0.03, w * 0.06, w * 0.036, 6, '#e4167c', GOLD, 0.6);
  }
  // Velas, pan, calaveritas, agua, sal y fruta: lo que lleva toda ofrenda.
  const wax = ['#fbeccb', '#c6212f', '#ffb02e', '#e5569a'];
  [[-1.62, 2], [-0.52, 2], [0.52, 2], [1.62, 2], [-1.96, 1], [-1.06, 1], [0, 1], [1.06, 1], [1.96, 1]].forEach(([x, l], i) => candle(B, L, x, STEP_Y[l], l === 2 ? -0.32 : 0.24, 0.13 + (i % 3) * 0.05, 0.034, wax[i % 4]));
  [[-2.08, 0.62, 0.3], [-1.98, 0.86, 0.18], [2.06, 0.6, 0.34], [2.0, 0.88, 0.2]].forEach(([x, z, h], i) => candle(B, L, x, STEP_Y[0], z, h, 0.05, wax[i]));
  sugar(B, -0.3, STEP_Y[1], 0.24, 1.2, 0.92, 0.2); sugar(B, 0.32, STEP_Y[1], 0.24, 1.2, 0.5, -0.2); sugar(B, -1.32, STEP_Y[1], 0.24, 1, 0.1, 0.1); sugar(B, 1.32, STEP_Y[1], 0.24, 1, 0.72, -0.1);
  bread(B, -1.62, STEP_Y[0], 0.52, 1.15, true); bread(B, 1.6, STEP_Y[0], 0.52, 1.15);
  B.cyl(0.05, 0.06, 0.15, 0.95, STEP_Y[0] + 0.075, 0.55, '#a9d8e6', { n: 12 });
  B.cyl(0.1, 0.12, 0.03, -0.95, STEP_Y[0] + 0.015, 0.55, CLAY, { n: 12 }); B.push(new THREE.ConeGeometry(0.08, 0.07, 10), '#fffaf2', -0.95, STEP_Y[0] + 0.06, 0.55);
  for (let i = 0; i < 6; i++) B.ball(0.055, 0.0 + Math.cos(i * 1.26) * (i === 5 ? 0 : 0.075), STEP_Y[0] + (i === 5 ? 0.13 : 0.055), 0.55 + Math.sin(i * 1.26) * (i === 5 ? 0 : 0.075), i % 2 ? '#f08a1c' : '#e0a21c', 1, 8);
  // Flores al pie y en las puntas de los escalones.
  garland(B, (k) => [-2.3 + 4.6 * k, 0.06, 1.16 + Math.sin(k * 9) * 0.04], 30, 0.085, rnd, 0.4);
  for (const s of [-1, 1]) for (const [y, z] of [[STEP_Y[0], 0.3], [STEP_Y[1], -0.1]]) for (let i = 0; i < 5; i++) B.flower(s * (y > 0.6 ? 1.86 : 2.14) + Math.cos(i * 2.4) * 0.08, y + 0.07 + (i % 2) * 0.06, z + Math.sin(i * 2.4) * 0.09, 0.075, i % 3 ? CEMPA[i % 3] : '#c9225f');
  if (frosty) for (const s of [-1, 1]) B.ball(0.3, s * 2.5, 0.05, -0.35, SNOW, [1.3, 0.4, 1], 10);
  return { body: B, glow: L };
}

// ---------- el quiosco ----------
const KY = 0.42;
function kiosk(frosty) {
  const B = maker();
  const L = maker();
  const rnd = rand(77);
  const R = 1.95;
  const P = (i, r = R) => [Math.sin((i / 8) * Math.PI * 2 + Math.PI / 8) * r, Math.cos((i / 8) * Math.PI * 2 + Math.PI / 8) * r];
  const oct = (r0, r1, h, y, c) => B.push(new THREE.CylinderGeometry(r1, r0, h, 8, 1).toNonIndexed(), c, 0, y, 0, 0, Math.PI / 8, 0);
  oct(2.12, 2.12, 0.12, 0.06, '#8f8378'); oct(2.02, 2.02, KY - 0.12, 0.12 + (KY - 0.12) / 2, '#a32a4c'); oct(2.1, 2.1, 0.05, KY - 0.02, '#c98a52');
  for (let i = 0; i < 8; i++) {
    const [x, z] = P(i, 1.88);
    const [x1, z1] = P(i + 1, 1.88);
    B.cyl(0.045, 0.036, 2.5, x, KY + 1.25, z, '#1c6a5e', { n: 9 });
    B.cyl(0.075, 0.06, 0.12, x, KY + 0.06, z, GOLD, { n: 9 });
    B.cyl(0.05, 0.09, 0.14, x, KY + 2.45, z, GOLD, { n: 9 });
    // Baranda baja (abierta del lado de la entrada).
    if (i !== 3 && i !== 4) {
      B.wire([x, KY + 0.52, z], [x1, KY + 0.52, z1], 0, 0.018, GOLD, 2);
      B.wire([x, KY + 0.14, z], [x1, KY + 0.14, z1], 0, 0.012, IRON, 2);
      for (let j = 1; j < 6; j++) { const k = j / 6; B.cyl(0.009, 0.009, 0.38, x + (x1 - x) * k, KY + 0.33, z + (z1 - z) * k, IRON, { n: 4 }); }
      garland(B, (k) => [x + (x1 - x) * k, KY + 0.5 - Math.sin(k * Math.PI) * 0.13, z + (z1 - z) * k], 6, 0.062, rnd, 0.35);
    }
    // Guirnalda bajo el alero.
    bulbs(B, L, [x, KY + 2.42, z], [x1, KY + 2.42, z1], 0.14, 4, i, 0.04);
  }
  // El techo: gajos de color que se levantan en la punta.
  const prof = [[2.42, KY + 2.42], [2.05, KY + 2.66], [1.35, KY + 2.92], [0.7, KY + 3.3], [0.12, KY + 3.72]];
  const cols = ['#c22a5c', CREAM];
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 1) / 16) * Math.PI * 2 + Math.PI / 8;
    const v = [];
    const at = (a, [r, y]) => { const m = ((a - Math.PI / 8) % (Math.PI / 4) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8; const k = Math.cos(Math.PI / 8) / Math.cos(m); return [Math.sin(a) * r * k, y, Math.cos(a) * r * k]; };
    for (let j = 0; j + 1 < prof.length; j++) { const A = at(a0, prof[j]); const Bb = at(a1 - 1e-5, prof[j]); const C = at(a1 - 1e-5, prof[j + 1]); const D = at(a0, prof[j + 1]); v.push(...A, ...Bb, ...C, ...A, ...C, ...D, ...Bb, ...A, ...C, ...A, ...D, ...C); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    B.push(g, cols[i % 2]);
    // Ondas del alero.
    const am = (a0 + a1) / 2;
    const e = at(am, prof[0]);
    B.push(tongue(0.23), cols[i % 2], e[0], e[1] - 0.02, e[2], 0, am, 0);
    if (frosty && i % 2 === 0) { const q = at(am + 0.2, [1.0, KY + 3.16]); B.push(sph(0.5, 9, 6), SNOW, q[0], q[1], q[2], 0.42 * Math.cos(am), 0, -0.42 * Math.sin(am), [1.1, 0.2, 1.1]); }
  }
  B.cyl(0.14, 0.08, 0.16, 0, KY + 3.78, 0, GOLD, { n: 10 });
  L.push(sph(0.17, 14, 10), '#ffbf6e', 0, KY + 3.98, 0);
  B.cyl(0.12, 0.02, 0.12, 0, KY + 4.18, 0, GOLD, { n: 10 });
  // La lámpara del medio, por dentro.
  B.cyl(0.01, 0.01, 0.6, 0, KY + 2.95, 0, IRON, { n: 5 });
  L.push(sph(0.13, 12, 9), '#ffbf6e', 0, KY + 2.55, 0);
  // La marimba.
  const mz = -0.62;
  for (const s of [-1, 1]) B.box(0.06, 0.62, 0.34, s * 0.62, KY + 0.31, mz, DARKWOOD, 0.015);
  B.box(1.36, 0.06, 0.4, 0, KY + 0.6, mz, WOOD, 0.015);
  for (let i = 0; i < 13; i++) { B.box(0.075, 0.025, 0.42 - i * 0.012, -0.6 + i * 0.1, KY + 0.66, mz, i % 2 ? '#a8502a' : '#c4703a', 0.006); B.cyl(0.024, 0.03, 0.34 - i * 0.016, -0.6 + i * 0.1, KY + 0.4 + i * 0.008, mz, '#d8954a', { n: 6 }); }
  return { body: B, glow: L };
}

// ---------- las calacas ----------
// Cada parte sabe sobre qué punto gira (`aPiv`, con el tipo en w: 0 cuerpo, 1 cabeza, 2 brazo derecho, 3 izquierdo, 4 brazo
// que toca) y de quién es (`aWho`: número, fase, y seno y coseno de hacia dónde mira). Todas en un solo dibujo.
function calaca(i, o) {
  const y0 = o.y ?? 0.2;
  const parts = [];
  const rnd = rand(300 + i * 17);
  const done = (B, kind, piv) => { const g = B.build(); const n = g.attributes.position.count; const a = new Float32Array(n * 4); for (let k = 0; k < n; k++) a.set([...piv, kind], k * 4); g.setAttribute('aPiv', new THREE.BufferAttribute(a, 4)); parts.push(g); };
  const [c1, c2, c3] = o.colors;
  // Cuerpo: falda o pantalón, blusa bordada, cuello de huesitos.
  let B = maker();
  const prof = o.skirt === false ? [[0.13, 0.42], [0.17, 0.5], [0.165, 0.62], [0.2, 0.85], [0.21, 0.98], [0.13, 1.07], [0.05, 1.1]] : [[0.36, 0.04], [0.34, 0.12], [0.24, 0.42], [0.15, 0.62], [0.19, 0.84], [0.21, 0.98], [0.13, 1.07], [0.05, 1.1]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  { const p = lathe.attributes.position; const col = new Float32Array(p.count * 3); const c = new THREE.Color(); for (let k = 0; k < p.count; k++) { const y = p.getY(k); c.set(y < 0.6 ? c2 : c1); if (y < 0.05 || Math.abs(y - 0.12) < 0.02) c.set(c3); c.toArray(col, k * 3); } lathe.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  B.push(lathe, null, 0, y0, 0, 0, 0, 0, [1, 1, 0.82]);
  B.ring(0.158, 0.022, 0, y0 + 0.62, 0, c3, { ax: 'y', n: 16, k: 6 });
  for (let k = 0; k < 7; k++) { const a = -0.9 + k * 0.3; petals(B, Math.sin(a) * 0.19, y0 + 0.93, Math.cos(a) * 0.165, 0.02, 0.014, 5, k % 2 ? '#ffb52e' : c3, CREAM, 1); }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) B.push(new THREE.TorusGeometry(0.075 - k * 0.006, 0.009, 3, 5, Math.PI * 0.8), BONE, s * 0.01, y0 + 0.86 - k * 0.055, 0.155 - k * 0.006, 0, 0, s > 0 ? -0.6 : Math.PI + 0.6 - Math.PI * 0.8, [1, 0.6, 1]);
  B.cyl(0.036, 0.036, 0.12, 0, y0 + 1.13, 0, BONE, { n: 8 });
  if (o.skirt === false) for (const s of [-1, 1]) { B.cyl(0.075, 0.07, 0.42, s * 0.085, y0 + 0.24, 0, c2, { n: 9 }); B.box(0.1, 0.07, 0.2, s * 0.085, y0 + 0.035, 0.04, INK, 0.03); for (let k = 0; k < 5; k++) B.ball(0.014, s * 0.158, y0 + 0.1 + k * 0.075, 0, '#e8ecf2', 1, 5); }
  if (o.apron) { B.push(ribbon(-0.17, 0.17, [[y0 + 0.92, 0.2], [y0 + 0.6, 0.155], [y0 + 0.3, 0.27]], 0.012), CREAM); }
  if (o.guitar) {
    B.push(sph(0.17, 14, 8), '#c4702c', -0.05, y0 + 0.66, 0.24, 0, 0, 0.35, [1, 0.95, 0.34]);
    B.push(sph(0.125, 12, 8), '#c4702c', 0.12, y0 + 0.74, 0.235, 0, 0, 0.35, [1, 1, 0.4]);
    B.cyl(0.05, 0.05, 0.012, 0.03, y0 + 0.7, 0.3, INK, { ax: 'z', n: 12 });
    B.box(0.42, 0.045, 0.03, 0.4, y0 + 0.86, 0.24, DARKWOOD, 0.008, [0, 0, 0.42]);
    B.box(0.12, 0.075, 0.035, 0.63, y0 + 0.965, 0.24, '#7d1a30', 0.01, [0, 0, 0.42]);
  }
  done(B, 0, [0, y0, 0]);
  // Cabeza.
  B = maker();
  const hy = y0 + 1.36;
  B.push(sph(0.205, 20, 14), BONE, 0, hy, 0, 0, 0, 0, [1, 0.96, 0.95]);
  B.box(0.2, 0.12, 0.16, 0, hy - 0.17, 0.045, BONE, 0.05);
  for (const s of [-1, 1]) {
    B.ball(0.06, s * 0.13, hy - 0.075, 0.115, BONE, [1, 0.8, 0.9], 9); // pómulos
    petals(B, s * 0.078, hy + 0.01, 0.173, 0.056, 0.024, 9, s > 0 && o.wink ? c3 : c1, INK, 0.45);
    B.push(sph(0.047, 11, 7), INK, s * 0.078, hy + 0.01, 0.182, 0, 0, 0, [1, 1.05, 0.42]);
    B.push(sph(0.0145, 8, 6), '#fff6dc', s * 0.078 + 0.012, hy + 0.024, 0.201, 0, 0, 0, [1, 1, 0.5]);
    B.push(new THREE.TorusGeometry(0.026, 0.006, 3, 6, 4.6), c3, s * 0.142, hy - 0.085, 0.155, 0, s * 0.6, 0);
    B.push(sph(0.014, 6, 5), INK, s * 0.012, hy - 0.06, 0.196, 0, 0, s * 0.35, [0.75, 1.5, 0.5]);
  }
  // La sonrisa con sus puntadas y una flor en la frente.
  B.push(new THREE.TorusGeometry(0.1, 0.0068, 3, 10, 2.0), INK, 0, hy - 0.052, 0.128, -0.25, 0, -Math.PI / 2 - 1.0, 1);
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.3; B.box(0.005, 0.032, 0.006, Math.cos(a) * 0.1, hy - 0.052 + Math.sin(a) * 0.097, 0.128 - Math.sin(a) * 0.025 + 0.004, INK, 0, [-0.25, 0, a + Math.PI / 2]); }
  petals(B, 0, hy + 0.115, 0.158, 0.028, 0.017, 6, c3, c1, 0.5);
  if (o.stache) for (const s of [-1, 1]) B.push(sph(0.05, 9, 6), '#5b3426', s * 0.05, hy - 0.092, 0.182, 0, 0, s * -0.35, [1.25, 0.42, 0.5]);
  // Pelo, sombrero o rebozo.
  if (o.hat === 'charro' || o.hat === 'paja') {
    const c = o.hat === 'paja' ? '#e0b45c' : c2;
    B.push(new THREE.CylinderGeometry(0.36, 0.33, 0.03, 16), c, 0, hy + 0.135, -0.01, -0.1);
    B.ring(0.355, 0.026, 0, hy + 0.155, -0.012, o.hat === 'paja' ? '#c9953f' : GOLD, { ax: 'y', n: 26, k: 5 });
    B.push(sph(0.175, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2), c, 0, hy + 0.14, -0.02, -0.1, 0, 0, [1, 1.25, 1]);
    B.ring(0.172, 0.018, 0, hy + 0.17, -0.022, c3, { ax: 'y', n: 18, k: 5 });
    petals(B, 0.12, hy + 0.19, 0.125, 0.032, 0.02, 6, '#ff9a1f', GOLD, 0.7);
  } else {
    B.push(sph(0.217, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), o.hair ?? '#2b1a1e', 0, hy + 0.015, -0.022, -0.42, 0, 0, [1, 1, 1]);
    if (o.hat === 'rebozo') { B.push(sph(0.245, 18, 11, 0, Math.PI * 2, 0, Math.PI * 0.62), c3, 0, hy + 0.0, -0.045, -0.62); for (const s of [-1, 1]) B.push(sph(0.12, 10, 7), c3, s * 0.13, hy - 0.24, 0.03, 0, 0, s * 0.5, [0.75, 1.3, 0.8]); }
    if (o.hat === 'trenzas') for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) B.ball(0.047 - k * 0.004, s * (0.185 + 0.012 * k), hy - 0.07 - k * 0.07, 0.015 + k * 0.012, o.hair ?? '#2b1a1e', [1, 1.1, 1], 8); B.push(sph(0.036, 8, 6), c3, s * 0.236, hy - 0.4, 0.07, 0, 0, 0, [1.4, 0.8, 0.7]); }
    // Corona de flores.
    const n = 9;
    for (let k = 0; k < n; k++) { const a = -1.45 + (k / (n - 1)) * 2.9; B.push(pom(k % 3 === 1 ? '#c9225f' : CEMPA[k % 3]), null, Math.sin(a) * 0.196, hy + 0.12 + Math.cos(a) * 0.05, Math.cos(a) * 0.13 - 0.02, k, k, 0, 0.056 + 0.016 * Math.cos(a)); }
  }
  done(B, 1, [0, y0 + 1.17, 0]);
  // Brazos: manga, antebrazo de hueso y manito.
  for (const s of [-1, 1]) {
    B = maker();
    const S = new THREE.Vector3(s * 0.2, y0 + 1.0, 0);
    const E = new THREE.Vector3(s * 0.285, y0 + 0.79, 0.07);
    const H = o.guitar ? (s < 0 ? new THREE.Vector3(-0.04, y0 + 0.7, 0.36) : new THREE.Vector3(0.42, y0 + 0.86, 0.3)) : o.mallets ? new THREE.Vector3(s * 0.2, y0 + 0.78, 0.34) : o.maracas ? new THREE.Vector3(s * 0.26, y0 + 0.92, 0.32) : new THREE.Vector3(s * 0.19, y0 + 0.765, 0.33);
    const seg = (a, b, r0, r1, c) => { const d = b.clone().sub(a); const L1 = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); const e = new THREE.Euler().setFromQuaternion(q); const m = a.clone().lerp(b, 0.5); B.push(new THREE.CylinderGeometry(r1, r0, L1, 9), c, m.x, m.y, m.z, e.x, e.y, e.z); };
    B.ball(0.072, S.x, S.y, S.z, c1, 1, 9);
    seg(S, E, 0.066, 0.075, c1);
    seg(E, E.clone().lerp(H, 0.12), 0.078, 0.076, c3);
    seg(E, H, 0.022, 0.02, BONE);
    B.ball(0.04, H.x, H.y, H.z, BONE, [1, 0.8, 1.15], 8);
    for (let k = -1; k <= 1; k++) B.ball(0.016, H.x + k * 0.022, H.y - 0.008, H.z + 0.045, BONE, [0.8, 0.8, 1.6], 5);
    if (o.mallets) { const T = new THREE.Vector3(s * 0.12, y0 + 0.75, 0.62); seg(H, T, 0.008, 0.008, WOOD); B.ball(0.032, T.x, T.y, T.z, '#c6212f', 1, 8); }
    if (o.maracas) { seg(H, H.clone().add(new THREE.Vector3(0, 0.14, 0.05)), 0.013, 0.013, WOOD); B.push(sph(0.062, 11, 8), s > 0 ? '#e4167c' : '#14b3b0', H.x, H.y + 0.2, H.z + 0.065, 0, 0, 0, [1, 1.2, 1]); B.ring(0.062, 0.01, H.x, H.y + 0.2, H.z + 0.065, GOLD, { ax: 'y', n: 12, k: 4 }); }
    const plays = o.mallets || o.maracas || (o.guitar && s < 0);
    done(B, plays ? 4 : s < 0 ? 2 : 3, plays && o.guitar ? E.toArray() : S.toArray());
  }
  const g = mergeGeometries(parts);
  const n = g.attributes.position.count;
  const w = new Float32Array(n * 4);
  const ph = rnd() * 6.28;
  for (let k = 0; k < n; k++) w.set([i, ph, Math.sin(o.rot), Math.cos(o.rot)], k * 4);
  g.setAttribute('aWho', new THREE.BufferAttribute(w, 4));
  // Al lugar: gira y se corre (el pivote también).
  const m = new THREE.Matrix4().makeRotationY(o.rot).setPosition(o.x, 0, o.z);
  g.applyMatrix4(m);
  const pv = g.attributes.aPiv;
  const v = new THREE.Vector3();
  for (let k = 0; k < n; k++) { v.set(pv.getX(k), pv.getY(k), pv.getZ(k)).applyMatrix4(m); pv.setXYZ(k, v.x, v.y, v.z); }
  return g;
}
const CAST = 9;
function calacaMaterial(tier, acts) {
  const m = kitMaterial(tier, { roughness: 0.6 });
  m.emissive = new THREE.Color('#ffffff');
  m.emissiveIntensity = 1;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uAct = acts;
    sh.vertexShader = `attribute vec4 aPiv; attribute vec4 aWho; uniform float uTime; uniform vec4 uAct[${CAST}];
      vec3 caTurn(vec3 v, float a){ float s = sin(a), c = cos(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
      vec3 caYaw(vec3 v, float a){ float s = sin(a), c = cos(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
      vec3 caRoll(vec3 v, float a){ float s = sin(a), c = cos(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
      // Todo se piensa de frente a la calaca (aWho.zw) y después se vuelve al mundo. uAct: giro, cabeceo, saludo y ritmo.
      vec3 caMove(vec3 v){
        vec4 A = uAct[int(aWho.x + 0.5)];
        float k = aPiv.w, ph = aWho.y;
        v = vec3(v.x * aWho.w - v.z * aWho.z, v.y, v.x * aWho.z + v.z * aWho.w);
        float beat = sin(uTime * 8.8 + ph * 0.0);
        if (k > 0.5 && k < 1.5) { v = caRoll(v, sin(uTime * 1.3 + ph) * 0.05 + A.w * 0.12 * sin(uTime * 4.4 + ph)); v = caTurn(v, A.y + 0.03 * sin(uTime * 1.9 + ph)); v = caYaw(v, A.x); }
        else if (k < 2.5 && k > 1.5) { v = caRoll(v, -A.z * (0.12 + 0.34 * sin(uTime * 10.5))); v = caTurn(v, -2.35 * A.z + 0.05 * sin(uTime * 1.7 + ph)); }
        else if (k < 3.5 && k > 2.5) v = caTurn(v, 0.05 * sin(uTime * 1.5 + ph + 1.0));
        else if (k > 3.5) v = caTurn(v, A.w * (0.13 + 0.17 * sin(uTime * 17.6 + v.x * 6.0 + ph)));
        v = caRoll(v, sin(uTime * 1.1 + ph) * 0.02 + A.w * 0.035 * sin(uTime * 4.4 + ph));
        return vec3(v.x * aWho.w + v.z * aWho.z, v.y, -v.x * aWho.z + v.z * aWho.w);
      }
      ${sh.vertexShader}`
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = caMove(objectNormal);')
      .replace('#include <begin_vertex>', `vec3 transformed = aPiv.xyz + caMove(position - aPiv.xyz);
        { vec4 A = uAct[int(aWho.x + 0.5)]; transformed.y += 0.008 * sin(uTime * 1.9 + aWho.y) * step(0.3, position.y) + A.w * 0.022 * abs(sin(uTime * 4.4 + aWho.y)) * step(0.5, position.y); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(0.17, 0.13, 0.095);');
  };
  m.customProgramCacheKey = () => (tier.ultra ? 'calaca-u1' : 'calaca-1');
  return m;
}

// ---------- el piso ----------
// Empedrado en ruedas alrededor del quiosco, con pétalos sueltos, senderito hasta la ofrenda y la luz de cada puesto.
function groundMaterial(tier, lampU) {
  const m = kitMaterial(tier, { roughness: 0.95 });
  m.vertexColors = false;
  m.transparent = true;
  m.depthWrite = false;
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFrostM: uFrost, uDayM: DAY_U.uDay, uLampM: lampU, uTime });
    sh.vertexShader = 'varying vec2 vMk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk = position.xz;');
    sh.fragmentShader = `varying vec2 vMk; uniform float uFrostM; uniform float uDayM; uniform float uTime; uniform vec4 uLampM[9];
      float mh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mh(i), mh(i + vec2(1.0, 0.0)), f.x), mix(mh(i + vec2(0.0, 1.0)), mh(i + 1.0), f.x), f.y); }
      ${sh.fragmentShader}`
      .replace('#include <color_fragment>', `
        float mR = length(vMk);
        float mA = atan(vMk.x, vMk.y + 1e-5);
        // Cada piedra: en qué rueda está y cuál es.
        float row = floor(mR / 0.36);
        float cnt = max(6.0, floor(row * 0.36 * 6.2832 / 0.42));
        float q = (mA / 6.2832 + 0.5) * cnt + mh(vec2(row, 3.0));
        vec2 id = vec2(row, mod(floor(q), cnt));
        float r1 = mh(id);
        vec2 st = vec2((fract(q) - 0.5) * max(row, 1.0) * 0.36 * 6.2832 / cnt, (fract(mR / 0.36) - 0.5) * 0.36);
        vec2 hs = vec2(row * 0.36 * 3.1416 / cnt, 0.18) - 0.052;
        float sd = length(max(abs(st) - hs, 0.0)) + min(max(abs(st.x) - hs.x, abs(st.y) - hs.y), 0.0) - 0.034;
        float aa = fwidth(mR) * 1.2 + 0.004;
        float stone = 1.0 - smoothstep(-aa, aa, sd + (mn(vMk * 9.0) - 0.5) * 0.024);
        float far = clamp(fwidth(mR) * 6.0, 0.0, 1.0);
        float grain = mn(vMk * 21.0) * 0.6 + mn(vMk * 47.0) * 0.4;
        vec3 cs = mix(vec3(0.3, 0.215, 0.18), vec3(0.47, 0.34, 0.27), r1);
        cs = mix(cs, vec3(0.42, 0.17, 0.13), step(0.86, mh(id + 7.0)) * 0.8);
        cs *= 0.8 + 0.4 * grain;
        vec3 joint = mix(vec3(0.16, 0.2, 0.09) * (0.7 + 0.6 * grain), vec3(0.7, 0.76, 0.9), uFrostM);
        vec3 mc = mix(joint, cs, mix(stone, 0.74, far * 0.6));
        // En invierno la nieve se junta en los bordes y en las juntas, y en el medio está barrida.
        float drift = smoothstep(0.42, 0.72, mn(vMk * 0.55 + 4.0) * 0.55 + mn(vMk * 1.7) * 0.25 + smoothstep(8.6, 11.8, mR) * 0.5);
        mc = mix(mc, vec3(0.74, 0.79, 0.92), drift * uFrostM * 0.94);
        // Pétalos de cempasúchil: un reguero suelto y un sendero desde la entrada hasta la ofrenda.
        vec2 dir = vec2(${Math.sin((41 * Math.PI) / 180).toFixed(4)}, ${Math.cos((41 * Math.PI) / 180).toFixed(4)});
        float along = dot(vMk, dir), side = abs(dot(vMk, vec2(dir.y, -dir.x)));
        float ringP = abs(mR - 3.0);
        float path = max((1.0 - smoothstep(0.35, 0.95, side)) * step(2.6, abs(along)) , (1.0 - smoothstep(0.2, 0.62, ringP)));
        float dens = 0.05 + 0.62 * path * (1.0 - smoothstep(10.4, 11.6, mR));
        float pet = 0.0; vec3 pc = vec3(0.0);
        for (int k = 0; k < 2; k++) {
          vec2 g = vMk * (k == 0 ? 8.5 : 6.3) + float(k) * 17.3; vec2 gi = floor(g);
          float h0 = mh(gi + 31.0);
          vec2 o = fract(g) - 0.5 - (vec2(mh(gi), mh(gi + 9.0)) - 0.5) * 0.45;
          float an = h0 * 40.0; o = mat2(cos(an), -sin(an), sin(an), cos(an)) * o;
          float e = length(o * vec2(3.3, 5.6)) - 1.0 + 0.3 * o.x;
          float on = step(1.0 - dens, mh(gi + 3.0)) * (1.0 - smoothstep(-0.12, 0.12 + aa * 14.0, e));
          pc = mix(pc, mix(vec3(0.95, 0.36, 0.02), vec3(1.0, 0.56, 0.05), h0) * (0.72 + 0.4 * smoothstep(1.0, 0.0, length(o) * 5.0)), step(pet, on - 0.001));
          pet = max(pet, on);
        }
        mc = mix(mc, pc, pet);
        diffuseColor.rgb = mc;
        // El borde se pierde en el suelo de alrededor.
        diffuseColor.a = (1.0 - smoothstep(10.6, 12.6, mR + (mn(vMk * 1.3) - 0.5) * 2.0)) * (1.0 - 0.45 * drift * (1.0 - uFrostM) * 0.0);
        float mB = (stone * 0.035 + grain * 0.006 * stone) * (1.0 - drift * uFrostM * 0.8) * (1.0 - far) + pet * 0.004;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1b = cross(sy, normal), r2b = cross(normal, sx);
          float det = dot(sx, r1b) * faceDirection;
          vec3 nn = abs(det) * normal - sign(det) * (dFdx(mB) * r1b + dFdy(mB) * r2b);
          normal = dot(nn, nn) > 1e-14 ? normalize(nn) : normal;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float w = 0.0;
          for (int i = 0; i < 9; i++) { vec2 d = vMk - uLampM[i].xy; w += uLampM[i].w / (1.0 + dot(d, d) * uLampM[i].z); }
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.24) * w * (1.0 - 0.88 * uDayM) * (0.97 + 0.03 * sin(uTime * 7.0 + vMk.x));
        }`);
  };
  m.customProgramCacheKey = () => (tier.ultra ? 'mercado-piso-u1' : 'mercado-piso-1');
  return m;
}

// ---------- carteles ----------
const FIESTA = '600 100px "Fredoka", "Baloo 2", Nunito, sans-serif';
function signSheet() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const board = (x, y, w, h, text, base, dark, size) => {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, base); gr.addColorStop(1, dark);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.globalAlpha = 0.16; g.fillStyle = '#000';
    for (let i = 1; i < 4; i++) g.fillRect(x, y + (h * i) / 4, w, 2);
    g.globalAlpha = 1;
    g.strokeStyle = '#ffd27a'; g.lineWidth = 5; g.beginPath(); g.roundRect(x + 10, y + 10, w - 20, h - 20, 18); g.stroke();
    const fl = (fx, fy, r) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.fillStyle = i % 2 ? '#ff9a1f' : '#ff7a12'; g.beginPath(); g.arc(fx + Math.cos(a) * r * 0.6, fy + Math.sin(a) * r * 0.6, r * 0.42, 0, 7); g.fill(); } g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(fx, fy, r * 0.4, 0, 7); g.fill(); };
    fl(x + h * 0.36, y + h / 2, h * 0.2); fl(x + w - h * 0.36, y + h / 2, h * 0.2);
    g.font = FIESTA.replace('100px', `${size}px`);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const max = w - h * 1.25;
    const k = Math.min(1, max / g.measureText(text).width);
    g.font = FIESTA.replace('100px', `${Math.floor(size * k)}px`);
    g.fillStyle = 'rgba(30,4,16,.7)'; g.fillText(text, x + w / 2 + 2, y + h / 2 + 7);
    g.fillStyle = '#fff1d2'; g.fillText(text, x + w / 2, y + h / 2 + 3);
  };
  const paint = () => {
    g.clearRect(0, 0, 1024, 840);
    board(0, 0, 1024, 190, 'Mercado de las Huellitas', '#8e1f45', '#5b0f2c', 92);
    Object.keys(TITLE).forEach((id, i) => board((i % 2) * 512, 196 + Math.floor(i / 2) * 160, 506, 154, TITLE[id], STALL[id][0], STALL[id][1], 66));
  };
  paint();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  document.fonts?.ready.then(() => { paint(); t.needsUpdate = true; });
  const box = (id) => (id === 'arco' ? [0, 0, 1024, 190] : (() => { const i = Object.keys(TITLE).indexOf(id); return [(i % 2) * 512, 196 + Math.floor(i / 2) * 160, 506, 154]; })());
  return {
    texture: t,
    uv: (id) => { const [x, y, w, h] = box(id); return [x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024]; },
    // Ocho papeles picados con nombres, abajo de todo.
    names(list) {
      const cols = ['#e4167c', '#ff9a1f', '#7b2cbf', '#14b3b0', '#ffcf3a', '#2f6fd6', '#2bb673', '#c6212f'];
      g.clearRect(0, 842, 1024, 182);
      for (let i = 0; i < 8; i++) nameFlag(g, i * 128 + 3, 844, 122, 178, list[i % Math.max(1, list.length)] || '', cols[i]);
      t.needsUpdate = true;
    },
    flag: (i) => [(i * 128 + 3) / 1024, 1 - 1022 / 1024, (i * 128 + 125) / 1024, 1 - 844 / 1024],
  };
}
// Un papel picado con un nombre calado (también el que te llevás en la mano).
export function nameFlag(g, x, y, w, h, name, color) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = color; g.fillRect(x, y, w, h * 0.9);
  const n = 6;
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + (i + 0.5) * (w / n), y + h * 0.9, w / n / 2, 0, Math.PI); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + (i + 0.5) * (w / n), y + h * 0.89, w / n * 0.2, 0, 7); g.fill(); g.beginPath(); g.arc(x + (i + 0.5) * (w / n), y + h * 0.07, w / n * 0.2, 0, 7); g.fill(); }
  // Una huellita arriba y rombos a los costados.
  const cx = x + w / 2;
  const cy = y + h * 0.29;
  const r = w * 0.115;
  g.beginPath(); g.ellipse(cx, cy + r * 0.35, r, r * 0.8, 0, 0, 7); g.fill();
  for (const [a, b] of [[-1.05, -0.45], [-0.4, -1.05], [0.4, -1.05], [1.05, -0.45]]) { g.beginPath(); g.ellipse(cx + a * r, cy + b * r, r * 0.32, r * 0.44, a * 0.3, 0, 7); g.fill(); }
  for (const s of [-1, 1]) for (const q of [0.22, 0.4, 0.74]) { g.save(); g.translate(cx + s * w * 0.37, y + h * q); g.rotate(Math.PI / 4); g.fillRect(-w * 0.045, -w * 0.045, w * 0.09, w * 0.09); g.restore(); }
  // El nombre va en una banda calada, en letras del mismo papel.
  g.fillRect(x + w * 0.06, y + h * 0.49, w * 0.88, h * 0.185);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = color;
  g.fillRect(x + w * 0.06, y + h * 0.565, w * 0.88, h * 0.012);
  let px = h * 0.19;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = name.length > 12 ? `${name.slice(0, 11)}…` : name;
  g.font = FIESTA.replace('100px', `${px}px`);
  const mw = g.measureText(text).width;
  if (mw > w * 0.86) { px *= (w * 0.86) / mw; g.font = FIESTA.replace('100px', `${px}px`); }
  g.lineWidth = Math.max(1, px * 0.07); g.strokeStyle = color; g.strokeText(text, cx, y + h * 0.585); g.fillText(text, cx, y + h * 0.585);
  g.restore();
}

// ---------- brillos y humo ----------
function haloPoints(list) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((p) => [p[0], p[1], p[2]]), 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(list.flatMap((p) => [p[3], p[4]]), 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime, uH: { value: 800 }, uDay: DAY_U.uDay },
    vertexShader: `attribute vec2 aS; uniform float uTime; uniform float uH; uniform float uDay; varying float vK;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(0.1, -mv.z);
        vK = aS.y * smoothstep(1.2, 4.5, d) * (1.0 - smoothstep(60.0, 110.0, d)) * (1.0 - 0.85 * uDay) * (0.94 + 0.06 * sin(uTime * 6.0 + position.x * 3.0));
        gl_PointSize = clamp(aS.x * uH / d, 0.0, uH * 0.5); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vK; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; float k = max(0.0, exp(-r * 4.2) - 0.015) * vK; if (k < 0.002) discard;
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.22) * k, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const p = new THREE.Points(g, m);
  p.name = 'mercado-brillos';
  p.userData.noAO = p.userData.noSun = p.userData.noSnow = true;
  return p;
}
// Vapor del atole y humo del copal.
function steamPoints(src) {
  const N = 9;
  const pos = [];
  const seed = [];
  src.forEach((s, j) => { for (let i = 0; i < N; i++) { pos.push(...s.slice(0, 3)); seed.push(i / N + j * 0.13, s[3], s[4]); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(seed, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 13);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime, uH: { value: 800 }, uDay: DAY_U.uDay },
    vertexShader: `attribute vec3 aS; uniform float uTime; uniform float uH; varying float vK; varying float vS;
      void main(){ float t = fract(uTime * 0.21 + aS.x); vec3 p = position; p.y += t * 1.15 * aS.y; float w = t * t;
        p.x += (sin(uTime * 0.9 + t * 7.0) * 0.13 + 0.16) * w * aS.y; p.z += cos(uTime * 0.7 + t * 6.0) * 0.12 * w * aS.y;
        vK = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.35, 1.0, t)) * aS.z; vS = aS.x;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = max(0.1, -mv.z); vK *= smoothstep(0.6, 1.6, d);
        gl_PointSize = clamp((0.1 + t * 0.42) * aS.y * uH / d, 0.0, uH * 0.4); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vK; varying float vS; uniform float uDay; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; float k = max(0.0, exp(-r * 3.0) - 0.05) * vK; if (k < 0.003) discard;
        gl_FragColor = vec4(mix(vec3(0.5, 0.42, 0.42), vec3(0.8), uDay), k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const p = new THREE.Points(g, m);
  p.name = 'mercado-vapor';
  p.userData.noAO = p.userData.noSun = p.userData.noSnow = true;
  return p;
}

// ---------- lo que se lleva en la mano ----------
// `kind`: ramo, vela, calaverita, pan, papel, atole. Devuelve un grupo apoyado en y = 0 (dispose lo suelta).
export function makeItem(kind, mats, name = '') {
  const G = new THREE.Group();
  const B = maker();
  const L = maker();
  const rnd = rand(kind.length * 13 + 5);
  let tag = null;
  const own = [];
  const label = (w, h, paint) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.32 });
    own.push(t, m);
    return m;
  };
  if (kind === 'ramo') {
    B.push(new THREE.ConeGeometry(0.1, 0.26, 10, 1, true).rotateX(Math.PI), '#f3e2c2', 0, 0.12, 0);
    B.push(new THREE.ConeGeometry(0.086, 0.25, 10, 1, true).rotateX(Math.PI), '#d22f6e', 0, 0.15, 0, 0, 0.3);
    for (let i = 0; i < 13; i++) { const a = i * 2.4; const d = Math.sqrt((i + 0.3) / 13) * 0.115; B.push(pom(i % 5 === 3 ? '#c9225f' : CEMPA[i % 3]), null, Math.cos(a) * d, 0.31 - d * 0.35 + rnd() * 0.02, Math.sin(a) * d, i, i, 0, 0.05); }
    for (let i = 0; i < 6; i++) B.push(sph(0.05, 6, 4), LEAF, Math.cos(i * 1.05) * 0.115, 0.255, Math.sin(i * 1.05) * 0.115, 0.6 * Math.sin(i * 1.05), 0, -0.6 * Math.cos(i * 1.05), [1.2, 0.3, 0.8]);
    B.ring(0.045, 0.014, 0, 0.06, 0, GOLD, { ax: 'y', n: 10, k: 5 });
  } else if (kind === 'vela') {
    B.cyl(0.042, 0.052, 0.13, 0, 0.065, 0, '#b3202f', { n: 12 }); B.cyl(0.046, 0.046, 0.012, 0, 0.132, 0, '#fbeccb', { n: 12 });
    B.ring(0.052, 0.006, 0, 0.128, 0, GOLD, { ax: 'y', n: 14, k: 4 });
    flameUp(L, 0, 0.14, 0, 1.25);
  } else if (kind === 'calaverita') {
    sugar(B, 0, 0, 0, 1.55, 0.92);
    if (name) { tag = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.06), label(192, 68, (g, w, h) => { g.fillStyle = '#c9225f'; g.beginPath(); g.roundRect(4, 6, w - 8, h - 12, 26); g.fill(); g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 40; g.font = FIESTA.replace('100px', `${px}px`); const m = g.measureText(name).width; if (m > w - 34) { px *= (w - 34) / m; g.font = FIESTA.replace('100px', `${px}px`); } g.fillText(name, w / 2, h / 2 + 2); })); tag.position.set(0, 0.29, 0.1); tag.rotation.x = -0.42; }
  } else if (kind === 'pan') bread(B, 0, 0, 0, 1, true);
  else if (kind === 'atole') { cup(B, 0, 0, 0, 1.25); }
  else if (kind === 'papel') {
    B.cyl(0.008, 0.008, 0.36, 0, 0.4, 0, WOOD, { ax: 'x', n: 6 });
    tag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), label(256, 358, (g, w, h) => nameFlag(g, 2, 2, w - 4, h - 4, name, '#e4167c')));
    tag.position.set(0, 0.185, 0.004);
  }
  G.add(new THREE.Mesh(B.build(), mats.item));
  if (kind === 'vela') { G.add(new THREE.Mesh(L.build(), mats.glow)); }
  if (tag) G.add(tag);
  G.traverse((o) => { o.userData.noSnow = true; });
  G.userData.kind = kind;
  G.userData.dispose = () => { G.traverse((o) => o.geometry?.dispose()); own.forEach((o) => o.dispose()); };
  return G;
}

// ---------- todo junto ----------
export async function createMarket(scene, { tier, colliders, frosty = false, onlySeen = null, pause = async () => {} }) {
  const root = new THREE.Group();
  root.name = 'mercado';
  root.position.set(MARKET.x, 0, MARKET.z);
  root.userData.noSnow = true;
  const paint = peek(houseMaterial(tier, kitMaterial));
  const glow = glowMaterial();
  const mats = { item: kitMaterial(tier, { roughness: 0.7 }), glow };
  mats.item.emissive = new THREE.Color('#2a1c12');
  const place = (s, y = 0) => new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.x - MARKET.x, y, s.z - MARKET.z);
  const solid = [];
  const block = (s, x, z, r) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(place(s)); solid.push({ x: v.x + MARKET.x, z: v.z + MARKET.z, r, ground: true, low: true }); };
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.userData.noSnow = true; m.geometry.computeBoundingSphere(); root.add(m); return m; };
  const glows = [];
  const flowers = [];
  const pick = (B, M) => { for (const [x, y, z, r, color] of B.flowers) { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); flowers.push([v.x, v.y, v.z, r, color]); } };
  const halos = [];
  const signs = [];
  const sheet = signSheet();
  const signQuad = (id, w, h, m) => { const g = new THREE.PlaneGeometry(w, h); const [u0, v0, u1, v1] = sheet.uv(id); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); g.applyMatrix4(m); g.setAttribute('aHang', new THREE.BufferAttribute(new Float32Array(uv.count * 2), 2)); signs.push(g); };

  const by = {};
  for (const s of SLOTS) {
    by[s.id] = s;
    await pause();
    const M = place(s);
    const { body, glow: gl } = s.id === 'ofrenda' ? altar(frosty) : stall(s.id, frosty);
    const v = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray();
    if (s.id === 'ofrenda') {
      for (const x of [-1.65, -0.55, 0.55, 1.65]) block(s, x, 0.05, 0.98);
      halos.push([...v(0, 1.7, 0.2), 3.4, 0.2], [...v(-1.6, 1.1, 0.4), 2, 0.17], [...v(1.6, 1.1, 0.4), 2, 0.17]);
    } else {
      // El cartel, apoyado sobre el toldo.
      const open = s.id === 'mesas';
      const tilt = open ? new THREE.Matrix4().setPosition(0, 2.52, -1.0) : new THREE.Matrix4().makeRotationX(-0.12).setPosition(0, 2.86, 1.12);
      signQuad(s.id, 2.05, 0.6, M.clone().multiply(tilt));
      if (open) body.box(2.13, 0.68, 0.05, 0, 2.52, -1.032, DARKWOOD, 0.02);
      else { body.box(2.13, 0.68, 0.05, 0, 2.86, 1.09, DARKWOOD, 0.02, [-0.12, 0, 0]); for (const x of [-0.7, 0.7]) body.box(0.05, 0.4, 0.05, x, 2.56, 1.02, DARKWOOD, 0); }
      for (const x of [-1.1, 0, 1.1]) block(s, x, s.id === 'mesas' ? 0.1 : 0.2, s.id === 'mesas' ? 0.62 : 0.85);
      halos.push(open ? [...v(0, 0.95, 0.1), 1.6, 0.2] : [...v(0, 2.09, 0.05), 1.5, 0.42]);
    }
    pick(body, M);
    const g = body.build();
    g.applyMatrix4(M);
    const m = add(g, paint, `puesto-${s.id}`);
    m.userData.kind = 'market';
    m.userData.slot = s.id;
    glows.push(gl.build().applyMatrix4(M));
  }
  await pause();
  // El quiosco, los postes con guirnaldas y el arco de la entrada.
  {
    const { body, glow: gl } = kiosk(frosty);
    const P = (deg, r) => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r];
    const rnd = rand(41);
    const tall = (deg) => (deg === -161 || deg === -117 ? 4.5 : 4.15);
    for (const [i, deg] of POLES.entries()) {
      const [x, z] = P(deg, 10.5);
      const h = tall(deg);
      body.cyl(0.07, 0.055, h, x, h / 2, z, WOOD, { n: 9 });
      for (let k = 0; k < 7; k++) body.ring(0.074, 0.016, x, 0.35 + k * 0.4, z, ['#e4167c', '#ffb52e', '#14b3b0'][k % 3], { ax: 'y', n: 10, k: 4 });
      body.ball(0.1, x, h + 0.05, z, GOLD, 1, 10);
      for (let k = 0; k < 6; k++) body.flower(x + Math.cos(k * 1.05) * 0.1, h - 0.24 + (k % 2) * 0.09, z + Math.sin(k * 1.05) * 0.1, 0.09, k % 4 ? CEMPA[k % 3] : '#c9225f');
      const [kx, kz] = P(deg, 0.35);
      bulbs(body, gl, [kx, KY + 3.84, kz], [x, h - 0.05, z], 0.3, 15, i); // alto: la cámara pasa por abajo
      solid.push({ x: MARKET.x + x, z: MARKET.z + z, r: 0.13, ground: true, low: true });
    }
    // El arco: entre los dos postes altos.
    const [ax, az] = P(-161, 10.5);
    const [bx, bz] = P(-117, 10.5);
    garland(body, (k) => [ax + (bx - ax) * k, 4.45 + Math.sin(Math.PI * k) * 0.85, az + (bz - az) * k], 40, 0.15, rnd, 0.3);
    garland(body, (k) => { const [cx, cz] = P(-44, 10.5); const [dx, dz] = P(-11, 10.5); return [cx + (dx - cx) * k, 4.1 + Math.sin(Math.PI * k) * 0.5, cz + (dz - cz) * k]; }, 28, 0.12, rnd, 0.3);
    const [mx, mz] = P(GATE, 9.72);
    const rot = Math.atan2(mx, mz);
    const Q = new THREE.Matrix4().makeRotationY(rot).setPosition(mx, 4.3, mz);
    signQuad('arco', 3.7, 0.69, Q.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.035)));
    signQuad('arco', 3.7, 0.69, Q.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -0.035)));
    const bd = maker(); bd.box(3.82, 0.78, 0.05, 0, 0, 0, DARKWOOD, 0.02); for (const x of [-1.5, 1.5]) bd.cyl(0.01, 0.01, 0.7, x, 0.7, 0, IRON, { n: 4 });
    body.push(bd.build().applyMatrix4(Q), null);
    pick(body, new THREE.Matrix4());
    const m = add(body.build(), paint, 'quiosco');
    m.userData.kind = 'market';
    m.userData.slot = 'quiosco';
    glows.push(gl.build());
    halos.push([0, KY + 3.98, 0, 1.9, 0.4], [0, KY + 2.5, 0, 1.6, 0.34]);
    solid.push({ x: MARKET.x, z: MARKET.z, r: 2.25, cam: 2.9, ground: true });
  }
  await pause();
  const glowMesh = add(mergeGeometries(glows), glow, 'mercado-luces');
  glowMesh.userData.noSun = true;

  const bloom = marigolds(flowers, tier);
  root.add(bloom);

  // Las calacas.
  const acts = { value: Array.from({ length: CAST }, () => new THREE.Vector4()) };
  const at = (id, x, z) => { const s = by[id]; const v = new THREE.Vector3(x, 0, z).applyMatrix4(place(s)); return { x: v.x, z: v.z, rot: s.rot }; };
  const cast = [
    { id: 'flores', ...at('flores', 0.05, -0.28), colors: ['#e4167c', '#5b2a86', '#ffb52e'], hat: 'trenzas' },
    { id: 'dulces', ...at('dulces', 0.1, -0.35), colors: ['#1fa39c', '#c22a5c', '#ff9a1f'], hat: 'paja', stache: true, skirt: false },
    { id: 'pan', ...at('pan', -0.4, -0.3), colors: ['#f2e3c6', '#a33a2a', '#d8462f'], hat: 'rebozo', apron: true, hair: '#cfc6bd' },
    { id: 'velas', ...at('velas', 0.05, -0.3), colors: ['#7b3fb0', '#33204f', '#ffb02e'], hat: 'charro', stache: true, skirt: false },
    { id: 'papel', ...at('papel', 0.35, -0.3), colors: ['#ff9a1f', '#1f6f9a', '#e4167c'], hat: 'trenzas' },
    { id: 'juguetes', ...at('juguetes', 0.0, -0.3), colors: ['#2f6fd6', '#7d1a30', '#ffcf3a'], hat: 'paja', skirt: false },
    { id: 'musica', x: 0, z: -1.12, rot: 0, y: KY, colors: ['#c6212f', '#1d1a22', '#ffcf3a'], hat: 'charro', skirt: false, mallets: true },
    { id: 'musica', x: 1.0, z: 0.45, rot: 1.0, y: KY, colors: ['#1d1a22', '#1d1a22', '#ffcf3a'], hat: 'charro', skirt: false, guitar: true, stache: true },
    { id: 'musica', x: -1.0, z: 0.45, rot: -1.0, y: KY, colors: ['#e4167c', '#5b2a86', '#14b3b0'], hat: 'trenzas', maracas: true },
  ];
  // Los músicos miran a la entrada del jardín.
  { const a = (GATE * Math.PI) / 180; for (const c of cast.slice(6)) { const x = c.x * Math.cos(a) + c.z * Math.sin(a); const z = -c.x * Math.sin(a) + c.z * Math.cos(a); c.x = x; c.z = z; c.rot += a; } }
  const folk = [];
  for (const [i, c] of cast.entries()) { folk.push(calaca(i, c)); if (i % 3 === 2) await pause(); }
  const people = add(mergeGeometries(folk), calacaMaterial(tier, acts), 'calacas');
  people.userData.sunDyn = true;
  people.userData.noAO = true; // (se mueve en el shader)
  people.userData.kind = 'market';

  // El piso.
  const lampU = { value: SLOTS.map((s) => { const v = new THREE.Vector3(0, 0, 1.3).applyMatrix4(place(s)); return new THREE.Vector4(v.x, v.z, s.id === 'ofrenda' ? 0.17 : 0.3, s.id === 'ofrenda' ? 0.95 : 0.62); }) };
  lampU.value.push(new THREE.Vector4(0, 0, 0.1, 0.75));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12.8, 48).rotateX(-Math.PI / 2), groundMaterial(tier, lampU));
  floor.position.y = 0.012;
  floor.renderOrder = -1;
  floor.receiveShadow = false;
  floor.name = 'empedrado';
  floor.userData = { noSnow: true, noSun: true, noAO: true };
  root.add(floor);

  // Papel picado: entre poste y poste, y el muestrario del puesto.
  const V = (deg, r, y) => new THREE.Vector3(Math.sin((deg * Math.PI) / 180) * r, y, Math.cos((deg * Math.PI) / 180) * r);
  const strands = [];
  POLES.forEach((deg, i) => { const nx = POLES[(i + 1) % POLES.length]; strands.push({ a: V(deg, 10.4, deg === -161 || deg === -117 ? 4.25 : 3.95), b: V(nx, 10.4, nx === -161 || nx === -117 ? 4.25 : 3.95), sag: 0.3, flags: 11, size: 0.4, seed: i * 3 }); });
  for (const [i, deg] of [41 - 26, 41 + 26, GATE - 24, GATE + 24].entries()) strands.push({ a: V(deg + 180, 1.2, 4.3), b: V(deg, 9.6, 4.05), sag: 0.25, flags: 13, size: 0.36, seed: i * 5 + 1 });
  { const M = place(by.papel); const q = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M); strands.push({ a: q(-1.55, 2.12, -0.55), b: q(1.55, 2.12, -0.55), sag: 0.05, flags: 8, size: 0.37, seed: 2, sway: 0.4 }); }
  { const M = place(by.ofrenda); const q = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M); strands.push({ a: q(-2.2, 0.42, 1.1), b: q(2.2, 0.42, 1.1), sag: 0, flags: 13, size: 0.33, seed: 4, sway: 0.3 }); }
  const pica = picadoStrands(strands);
  pica.name = 'mercado-papel';
  root.add(pica);

  // Los nombres de las huellitas, calados, colgando del arco de la ofrenda.
  {
    const M = place(by.ofrenda);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const g = new THREE.PlaneGeometry(0.42, 0.6, 1, 4).translate(0, -0.3, 0);
      const [u0, v0, u1, v1] = sheet.flag(i);
      const uv = g.attributes.uv;
      const hang = new Float32Array(uv.count * 2);
      for (let j = 0; j < uv.count; j++) { hang[j * 2] = 1 - uv.getY(j); hang[j * 2 + 1] = i * 1.7 + 0.4; uv.setXY(j, u0 + (u1 - u0) * uv.getX(j), v0 + (v1 - v0) * uv.getY(j)); }
      g.setAttribute('aHang', new THREE.BufferAttribute(hang, 2));
      g.translate(-2.1 + 4.2 * k, 2.98 - Math.sin(Math.PI * k) * 0.14, -0.28).applyMatrix4(M);
      signs.push(g);
    }
    const wire = maker(); wire.wire([-2.35, 3.0, -0.28], [2.35, 3.0, -0.28], 0.14, 0.008, '#2a1b14', 10);
    const w = add(wire.build().applyMatrix4(M), paint, 'hilo');
    w.userData.noSun = true;
  }
  const signMat = peek(new THREE.MeshLambertMaterial({ map: sheet.texture, alphaTest: 0.45, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: sheet.texture, emissiveIntensity: 0.42 }), { hang: true });
  {
    const was = signMat.onBeforeCompile;
    const key = signMat.customProgramCacheKey?.bind(signMat);
    const k0 = key ? key() : '';
    signMat.onBeforeCompile = (sh, r) => {
      was?.call(signMat, sh, r);
      sh.uniforms.uTime = uTime;
      sh.vertexShader = `attribute vec2 aHang;\n${/uniform float uTime;/.test(sh.vertexShader) ? '' : 'uniform float uTime;\n'}${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float w = aHang.x * (0.07 * sin(uTime * 1.2 + aHang.y) + 0.03 * sin(uTime * 2.7 + aHang.y * 2.0)); transformed += objectNormal * w; transformed.y += abs(w) * 0.3; }`);
    };
    signMat.customProgramCacheKey = () => `mercado-cartel|${k0}`;
  }
  const signMesh = add(mergeGeometries(signs), signMat, 'mercado-carteles');
  signMesh.userData.noSun = true;

  // Las fotos de la ofrenda.
  const photos = [];
  {
    const s = by.ofrenda;
    for (const [i, [x, l, w]] of FRAMES.entries()) {
      const h = w * 1.25;
      const g = new THREE.PlaneGeometry(w, h);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: vacantCellTexture(), color: '#d9cdbf' }));
      const z = FRAME_Z[l] + 0.006;
      m.position.set(x, STEP_Y[l] + h / 2 + 0.05, z).applyMatrix4(place(s));
      m.rotation.set(-0.1, s.rot, 0, 'YXZ');
      m.userData = { kind: 'spot', id: null, half: h / 2, noSnow: true, noSun: true };
      m.name = `foto-${i}`;
      root.add(m);
      photos.push(m);
    }
  }
  // Lo que se deja: hasta ocho cosas, en el escalón de abajo.
  const left = [];
  function leave(kind, name = '') {
    const [x, y, z] = LEAVE[left.length % LEAVE.length];
    if (left.length >= LEAVE.length) { const old = left.shift(); root.remove(old); old.userData.dispose(); }
    const o = makeItem(kind, mats, name);
    o.position.set(x, y + 0.016, z).applyMatrix4(place(by.ofrenda));
    o.rotation.y = by.ofrenda.rot + (left.length % 3 - 1) * 0.12;
    if (kind === 'ramo') { o.rotation.order = 'YXZ'; o.rotation.x = 1.2; o.position.y += 0.06; }
    if (kind === 'papel') { o.rotation.order = 'YXZ'; o.rotation.x = -0.16; }
    root.add(o);
    left.push(o);
    return o;
  }

  const halo = haloPoints(halos);
  root.add(halo);
  const st = (id, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(place(by[id])).toArray();
  const steam = steamPoints([[...st('pan', 0.12, 1.6, 0.42), 1, 0.34], [...st('velas', 1.02, 1.2, 0.8), 1.5, 0.4], [...st('mesas', 0.06, 0.85, 0.3), 0.45, 0.4], [...st('mesas', -0.72, 0.85, 0.28), 0.45, 0.4]]);
  root.add(steam);

  scene.add(root);
  root.updateMatrixWorld(true);
  onlySeen?.add(bloom);
  colliders.circles.push(...solid);
  // La luz que derrama en todo lo que haya cerca (casas, árboles, vos).
  bakePatch({
    x: MARKET.x, z: MARKET.z, size: 44,
    lamps: [...SLOTS.map((s) => ({ x: s.x, z: s.z, y: s.id === 'ofrenda' ? 1.5 : 2.1, k: s.id === 'ofrenda' ? 0.95 : 0.72, reach: 8 })), { x: MARKET.x, z: MARKET.z, y: 3, k: 1.1, reach: 13 }],
  });

  const local = new THREE.Vector3();
  const seat = (x, z, dir) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(place(by.mesas)); return { seat: new THREE.Vector3(v.x + MARKET.x, 0, v.z + MARKET.z), heading: by.mesas.rot + dir, table: true }; };
  const seats = [seat(-0.55, 0.9, Math.PI), seat(0.55, 0.9, Math.PI)];
  const front = (id, d = 1.75) => { const s = by[id]; return new THREE.Vector3(s.x + Math.sin(s.rot) * d, 0, s.z + Math.cos(s.rot) * d); };
  let names = '';
  const look = cast.map(() => ({ yaw: 0, nod: 0, hi: 0, t: 0 }));
  return {
    root, seats, photos, cast, mats, left, leave, front, slots: by,
    solid,
    get pickables() { return photos; },
    makeItem: (kind, name) => makeItem(kind, mats, name),
    // Las fotos y los nombres: la destacada arriba, después las tuyas y las demás (treeList).
    setPhotos(list, petTexture) {
      photos.forEach((p, i) => { const m = list[i]; p.userData.id = m?.id ?? null; p.userData.kind = m ? 'spot' : 'add'; const key = m ? m.photo : ''; if (p.userData.key === key) return; p.userData.key = key; p.material.map = m ? petTexture(m) : vacantCellTexture(); });
      const n = list.slice(0, 8).map((m) => m.name);
      if (n.join() !== names) { names = n.join(); sheet.names(n.length ? n : ['Huellita']); document.fonts?.ready.then(() => sheet.names(n.length ? n : ['Huellita'])); }
    },
    // Que una calaca te salude.
    greet(id, sec = 1.9) { cast.forEach((c, i) => { if (c.id === id) look[i].t = sec; }); },
    // Qué hay a mano: un puesto, la ofrenda, el quiosco o las mesitas.
    nearest(p) {
      const d0 = Math.hypot(p.x - MARKET.x, p.z - MARKET.z);
      if (d0 > MARKET.r + 1) return null;
      let best = null;
      let bd = 2.0;
      for (const s of SLOTS) {
        const f = local.set(s.x + Math.sin(s.rot) * 1.7, 0, s.z + Math.cos(s.rot) * 1.7);
        const d = Math.hypot(f.x - p.x, f.z - p.z) - (s.id === 'ofrenda' ? 0.7 : 0);
        if (d < bd) { bd = d; best = s.id; }
      }
      return best || (d0 < 4.6 ? 'quiosco' : null);
    },
    // La foto que tenés adelante.
    photoAt(p, heading) {
      const s = by.ofrenda;
      if (Math.hypot(p.x - s.x, p.z - s.z) > 4) return null;
      let best = null;
      let bs = 0.9;
      for (const f of photos) {
        if (!f.userData.id) continue;
        f.getWorldPosition(local);
        const dx = local.x - p.x;
        const dz = local.z - p.z;
        const d = Math.hypot(dx, dz);
        const k = (dx * Math.sin(heading) + dz * Math.cos(heading)) / Math.max(0.01, d);
        if (k > bs) { bs = k; best = f; }
      }
      return best;
    },
    update(dt, t, P, height) {
      halo.material.uniforms.uH.value = height;
      steam.material.uniforms.uH.value = height;
      const h = Math.min(dt, 0.1);
      cast.forEach((c, i) => {
        const q = look[i];
        const dx = P.x - MARKET.x - c.x;
        const dz = P.z - MARKET.z - c.z;
        const d = Math.hypot(dx, dz);
        const music = c.id === 'musica';
        let a = Math.atan2(dx, dz) - c.rot;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        const sees = d < 6.5 && Math.abs(a) < 1.5;
        // Al llegar a su puesto, te saluda sola.
        if (!music && d < 3.6 && sees) { if (!q.met) { q.met = true; q.t = 1.9; } } else if (d > 9) q.met = false;
        q.t = Math.max(0, q.t - dt);
        q.yaw += ((sees ? THREE.MathUtils.clamp(a, -0.95, 0.95) * (music ? 0.6 : 1) : Math.sin(t * 0.35 + i * 2) * 0.4) - q.yaw) * Math.min(1, h * 4);
        q.nod += ((sees && d < 3 ? 0.1 : 0) - q.nod) * Math.min(1, h * 4);
        q.hi += ((q.t > 0 ? 1 : 0) - q.hi) * Math.min(1, h * 7);
        acts.value[i].set(q.yaw, q.nod, q.hi, music ? 1 : 0.0);
      });
    },
  };
}
