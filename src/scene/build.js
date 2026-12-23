// Piezas para armar cosas de madera, tela y bronce en código: tablas, cilindros, techos curvos, guirnaldas y regalos, todo
// junto en una sola malla con color por vértice. Lo usan el trencito (train.js) y el mercado (market.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rand } from './world.js';

export const WINE = '#7d1a30';
export const DEEP = '#4d0f20';
export const GREEN = '#1f5a45';
export const GOLD = '#e6b83a';
export const BRASS = '#d9a441';
export const IRON = '#2b2830';
export const STEEL = '#8d93a3';
export const WOOD = '#8a5230';
export const DARKWOOD = '#5a3320';
export const CREAM = '#f1dfbd';
export const SNOW = '#e6ecfa';

// ---------- armar piezas ----------
// Junta geometrías de three en una sola, con color por vértice; lo que mira para abajo va más oscuro (sombra barata).
// Una tabla con el canto de arriba gastado y sin la cara de abajo: 18 triángulos (la redondeada tiene 108 y acá hay miles).
export function plank(w, h, d, c = 0.02) {
  const x = w / 2;
  const z = d / 2;
  const y = h / 2;
  const X = x - c;
  const Z = z - c;
  const Y = y - c * 0.7;
  const v = [];
  const quad = (a, b, e, f) => v.push(...a, ...b, ...e, ...a, ...e, ...f);
  quad([-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]);
  quad([-x, Y, z], [x, Y, z], [X, y, Z], [-X, y, Z]);
  quad([x, Y, -z], [-x, Y, -z], [-X, y, -Z], [X, y, -Z]);
  quad([x, Y, z], [x, Y, -z], [X, y, -Z], [X, y, Z]);
  quad([-x, Y, -z], [-x, Y, z], [-X, y, Z], [-X, y, -Z]);
  quad([-x, -y, z], [x, -y, z], [x, Y, z], [-x, Y, z]);
  quad([x, -y, -z], [-x, -y, -z], [-x, Y, -z], [x, Y, -z]);
  quad([x, -y, z], [x, -y, -z], [x, Y, -z], [x, Y, z]);
  quad([-x, -y, -z], [-x, -y, z], [-x, Y, z], [-x, Y, -z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
export function builder() {
  const parts = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  const push = (g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
    let geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)));
    const n = geo.attributes.position.count;
    const nor = geo.attributes.normal;
    const had = geo.attributes.color;
    const col = new Float32Array(n * 3);
    c.set(color ?? '#ffffff');
    for (let i = 0; i < n; i++) {
      const k = 1 - 0.42 * Math.max(0, -nor.getY(i));
      col[i * 3] = (had ? had.getX(i) : c.r) * k;
      col[i * 3 + 1] = (had ? had.getY(i) : c.g) * k;
      col[i * 3 + 2] = (had ? had.getZ(i) : c.b) * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(geo);
    return api;
  };
  const api = {
    push,
    plank: (w, h, d, x, y, z, color, c) => push(plank(w, h, d, c), color, x, y, z),
    box: (w, h, d, x, y, z, color, r = 0.03, rot = [0, 0, 0]) => push(r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.49, h * 0.49, d * 0.49)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, ...rot),
    // Cilindro: `ax` es hacia dónde apunta ('x', 'y' o 'z').
    cyl: (r0, r1, h, x, y, z, color, { ax = 'y', n = 16, open = false } = {}) => push(new THREE.CylinderGeometry(r1, r0, h, n, 1, open), color, x, y, z, ax === 'z' ? Math.PI / 2 : 0, 0, ax === 'x' ? -Math.PI / 2 : 0),
    ball: (r, x, y, z, color, s = 1, n = 12) => push(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), color, x, y, z, 0, 0, 0, s),
    ring: (R, r, x, y, z, color, { ax = 'z', n = 20, k = 6, arc = Math.PI * 2, rot = 0 } = {}) => push(new THREE.TorusGeometry(R, r, k, n, arc), color, x, y, z, ax === 'y' ? Math.PI / 2 : 0, ax === 'x' ? Math.PI / 2 : 0, rot),
    // Un hilo entre dos puntos, con panza.
    wire(a, b, sag, r, color, n = 8) {
      const pts = [];
      for (let i = 0; i <= n; i++) { const k = i / n; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k)); }
      return push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 4), color);
    },
    build() { const g = mergeGeometries(parts); parts.length = 0; g.computeBoundingSphere(); return g; },
  };
  return api;
}
// Techo curvo (o loma de nieve): una tapa a lo largo de z, de ancho `w`, con `rise` de panza y `t` de espesor.
export function vault(w, len, rise, t, n = 10, over = 0) {
  const sh = new THREE.Shape();
  const at = (k, up) => [(-0.5 + k) * (w + over), Math.sin(Math.PI * k) * rise + up];
  sh.moveTo(...at(0, 0));
  for (let i = 1; i <= n; i++) sh.lineTo(...at(i / n, 0));
  for (let i = n; i >= 0; i--) { const [x, y] = at(i / n, t * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, i / n))))); sh.lineTo(x, y); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -len / 2);
  return g;
}
export const BULBS = ['#ff4a3a', '#ffc23a', '#45d07a', '#ff8a2a', '#c86bff'];
// Guirnalda de lamparitas: el cable va al cuerpo y las luces al brillo.
export function lights(B, L, a, b, sag, n, off = 0) {
  B.wire(a, b, sag, 0.012, '#27402f');
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    L.push(new THREE.IcosahedronGeometry(0.042, 1), BULBS[(i + off) % BULBS.length], a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag - 0.045, a[2] + (b[2] - a[2]) * k);
  }
}
// Guirnalda de pino con flores de cempasúchil.
export function swag(B, a, b, sag, r, flower, n = 3) {
  const rnd = rand(Math.round(Math.abs(a[0] * 97 + a[2] * 31)) + 5);
  const N = Math.max(5, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 5));
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    B.push(new THREE.IcosahedronGeometry(0.075 + rnd() * 0.03, 0), rnd() < 0.5 ? '#2c6b3a' : '#1f5230', a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k, rnd() * 3, rnd() * 3, 0, [1, 0.8, 1.25]);
  }
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    B.push(flower, null, a[0] + (b[0] - a[0]) * k + r[0], a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag, a[2] + (b[2] - a[2]) * k + r[1], r[1] ? (r[1] > 0 ? Math.PI / 2 : -Math.PI / 2) : 0, 0, r[0] ? (r[0] > 0 ? -Math.PI / 2 : Math.PI / 2) : 0);
  }
}
// Un regalo con su moño.
export function gift(B, w, h, d, x, y, z, color, bow, ry = 0) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  B.box(w, h, d, x, y + h / 2, z, color, 0.03, [0, ry, 0]);
  B.box(w * 1.05, h * 0.18, d * 1.05, x, y + h * 0.93, z, color, 0.02, [0, ry, 0]);
  B.box(w * 0.18, h * 1.06, d * 1.07, x, y + h / 2 + 0.01, z, bow, 0.01, [0, ry, 0]);
  B.box(w * 1.07, h * 1.06, d * 0.18, x, y + h / 2 + 0.01, z, bow, 0.01, [0, ry, 0]);
  for (const k of [-1, 1]) B.push(new THREE.SphereGeometry(w * 0.17, 9, 6), bow, x + k * c * w * 0.15, y + h * 1.12, z - k * s * w * 0.15, 0, ry, k * 0.6, [1, 0.6, 0.6]);
}
