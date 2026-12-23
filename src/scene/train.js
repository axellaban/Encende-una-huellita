// El trencito a vapor que da la vuelta alrededor del jardín y del pueblito (rails.js dice por dónde). Locomotora bordó con
// corona de cempasúchil, un vagón cargado de regalos, uno cerrado con las ventanas encendidas y al final el abierto, donde
// viajás vos con tu mascota (va último para que la cámara no tenga nada adelante); en los costados, los retratos de las huellitas. Diseño propio, todo en código. Cómo anda y cómo se viaja está en
// ../railway.js: acá sólo está lo que se ve. Se baja recién cuando ya entraste (no suma nada a la carga).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { uTime, rand, WIND_DIR } from './world.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { kitMaterial } from './navidad.js';
import { houseMaterial, glowMaterial } from './village.js';
import { marigoldGeometry } from './muertos.js';
import { glowTexture } from './textures.js';
import { peek } from './peek.js';
import { RAIL_LEN, STATIONS, DECK, DECK_L, DECK_W, railAt, railYaw, railWet } from './rails.js';

const TOP = 0.3; // la parte de arriba del riel
const GAUGE = 0.58; // medio ancho de vía
export const FLOOR = 0.82; // el piso de los vagones
export const GAP = 5.05; // del medio de un vagón al medio del siguiente
export const CARS = 4;

const WINE = '#7d1a30';
const DEEP = '#4d0f20';
const GREEN = '#1f5a45';
const GOLD = '#e6b83a';
const BRASS = '#d9a441';
const IRON = '#2b2830';
const STEEL = '#8d93a3';
const WOOD = '#8a5230';
const DARKWOOD = '#5a3320';
const CREAM = '#f1dfbd';
const SNOW = '#e6ecfa';

// ---------- armar piezas ----------
// Junta geometrías de three en una sola, con color por vértice; lo que mira para abajo va más oscuro (sombra barata).
// Una tabla con el canto de arriba gastado y sin la cara de abajo: 18 triángulos (la redondeada tiene 108 y acá hay miles).
function plank(w, h, d, c = 0.02) {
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
function builder() {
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
function vault(w, len, rise, t, n = 10, over = 0) {
  const sh = new THREE.Shape();
  const at = (k, up) => [(-0.5 + k) * (w + over), Math.sin(Math.PI * k) * rise + up];
  sh.moveTo(...at(0, 0));
  for (let i = 1; i <= n; i++) sh.lineTo(...at(i / n, 0));
  for (let i = n; i >= 0; i--) { const [x, y] = at(i / n, t * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, i / n))))); sh.lineTo(x, y); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -len / 2);
  return g;
}
const BULBS = ['#ff4a3a', '#ffc23a', '#45d07a', '#ff8a2a', '#c86bff'];
// Guirnalda de lamparitas: el cable va al cuerpo y las luces al brillo.
function lights(B, L, a, b, sag, n, off = 0) {
  B.wire(a, b, sag, 0.012, '#27402f');
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    L.push(new THREE.IcosahedronGeometry(0.042, 1), BULBS[(i + off) % BULBS.length], a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * sag - 0.045, a[2] + (b[2] - a[2]) * k);
  }
}
// Guirnalda de pino con flores de cempasúchil.
function swag(B, a, b, sag, r, flower, n = 3) {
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

// ---------- la locomotora ----------
function locomotive(flower) {
  const B = builder();
  const M = builder(); // lo que no brilla: corona, moño, nieve y leña
  const L = builder();
  // Bastidor, estribos y topes.
  B.box(1.24, 0.24, 4.5, 0, 0.78, 0, IRON);
  B.box(1.9, 0.07, 2.7, 0, 0.93, 0.62, DEEP);
  for (const x of [-0.97, 0.97]) B.box(0.05, 0.12, 2.74, x, 0.9, 0.62, GOLD, 0.02);
  // Caldera con sus flejes de bronce y la caja de humo.
  B.cyl(0.56, 0.56, 2.25, 0, 1.5, 0.42, WINE, { ax: 'z', n: 24 });
  for (const z of [-0.55, 0.05, 0.65, 1.25]) B.cyl(0.578, 0.578, 0.07, 0, 1.5, z, BRASS, { ax: 'z', n: 24 });
  B.cyl(0.58, 0.58, 0.52, 0, 1.5, 1.8, IRON, { ax: 'z', n: 24 });
  B.cyl(0.6, 0.6, 0.06, 0, 1.5, 2.08, BRASS, { ax: 'z', n: 24 });
  B.push(new THREE.SphereGeometry(0.52, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), IRON, 0, 1.5, 2.1, Math.PI / 2, 0, 0, [1, 0.28, 1]);
  B.ball(0.07, 0, 1.5, 2.27, BRASS);
  // Corona de pino y cempasúchil en la puerta, con moño.
  const rnd = rand(9);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    M.push(new THREE.IcosahedronGeometry(0.085 + rnd() * 0.03, 0), i % 2 ? '#2c6b3a' : '#1f5230', Math.cos(a) * 0.42, 1.5 + Math.sin(a) * 0.42, 2.2 + rnd() * 0.04, rnd() * 3, rnd() * 3);
  }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.35; M.push(flower, null, Math.cos(a) * 0.43, 1.5 + Math.sin(a) * 0.43, 2.28, Math.PI / 2, 0, 0, 0.95); }
  for (const k of [-1, 1]) { M.push(new THREE.SphereGeometry(0.11, 10, 7), '#c3202e', k * 0.11, 1.1, 2.33, 0, 0, k * 0.5, [1, 0.66, 0.5]); M.box(0.07, 0.26, 0.03, k * 0.06, 0.95, 2.32, '#c3202e', 0.012, [0, 0, k * 0.3]); }
  M.ball(0.045, 0, 1.1, 2.37, '#e23a45');
  // Chimenea con boca ancha.
  B.cyl(0.17, 0.15, 0.55, 0, 2.28, 1.78, IRON);
  B.cyl(0.15, 0.32, 0.26, 0, 2.66, 1.78, IRON);
  B.cyl(0.335, 0.335, 0.07, 0, 2.81, 1.78, BRASS);
  B.cyl(0.21, 0.18, 0.09, 0, 2.05, 1.78, BRASS);
  // Domos y campana.
  B.cyl(0.25, 0.25, 0.22, 0, 2.08, 0.95, BRASS, { n: 18 });
  B.ball(0.25, 0, 2.18, 0.95, BRASS, [1, 0.8, 1], 16);
  B.cyl(0.2, 0.2, 0.18, 0, 2.06, -0.25, WINE, { n: 16 });
  B.ball(0.2, 0, 2.14, -0.25, WINE, [1, 0.7, 1], 14);
  B.ring(0.15, 0.022, 0, 2.18, 0.35, BRASS, { arc: Math.PI, n: 12 });
  B.push(new THREE.CylinderGeometry(0.045, 0.12, 0.16, 14), BRASS, 0, 2.2, 0.35);
  B.ball(0.035, 0, 2.11, 0.35, GOLD, 1, 8);
  // Faro.
  B.box(0.3, 0.3, 0.24, 0, 2.27, 2.1, WINE, 0.05);
  B.cyl(0.17, 0.17, 0.1, 0, 2.27, 2.24, BRASS, { ax: 'z' });
  L.push(new THREE.CircleGeometry(0.145, 18), '#ffd99a', 0, 2.27, 2.295);
  // Cilindros y rejilla quitanieve.
  for (const x of [-0.82, 0.82]) {
    B.cyl(0.2, 0.2, 0.62, x, 0.72, 1.62, WINE, { ax: 'z', n: 14 });
    for (const z of [1.33, 1.91]) B.cyl(0.215, 0.215, 0.05, x, 0.72, z, BRASS, { ax: 'z', n: 16 });
    B.cyl(0.16, 0.13, 0.05, x, 0.72, 1.95, IRON, { ax: 'z', n: 16 });
    B.ball(0.045, x, 0.72, 1.98, BRASS, 1, 8);
    B.cyl(0.025, 0.025, 1.9, x * 0.7, 1.86, 0.45, BRASS, { ax: 'z', n: 6 }); // pasamanos
  }
  for (let i = -3; i <= 3; i++) B.box(0.09, 0.5, 0.06, i * 0.17, 0.54, 2.5 - Math.abs(i) * 0.09, i % 2 ? GOLD : '#b3202f', 0.02, [0.55, -i * 0.16, 0]);
  B.box(1.35, 0.13, 0.12, 0, 0.78, 2.28, '#b3202f', 0.03);
  // Cabina: abierta atrás, con ventanas a los costados y al frente.
  const cz = -1.5;
  B.box(1.72, 0.08, 1.5, 0, 0.9, cz, DARKWOOD);
  for (const x of [-0.84, 0.84]) {
    B.box(0.07, 0.72, 1.34, x, 1.28, cz, WINE);
    B.box(0.085, 0.05, 1.36, x, 1.66, cz, GOLD, 0.015);
    B.box(0.09, 0.34, 0.86, x, 1.26, cz, DEEP, 0.02);
    B.ring(0.11, 0.02, x + Math.sign(x) * 0.05, 1.26, cz, GOLD, { ax: 'x', n: 16 });
    B.box(0.07, 0.2, 1.34, x, 2.32, cz, WINE);
    for (const z of [-0.62, 0.62]) B.box(0.08, 0.72, 0.1, x, 1.96, cz + z, WINE);
  }
  B.box(1.7, 1.02, 0.07, 0, 1.4, cz + 0.66, WINE);
  B.box(1.7, 0.2, 0.07, 0, 2.32, cz + 0.66, WINE);
  B.box(0.1, 0.5, 0.07, 0, 2.05, cz + 0.66, WINE);
  for (const x of [-0.5, 0.5]) { B.ring(0.17, 0.025, x, 2.05, cz + 0.7, GOLD, { n: 18 }); }
  B.push(vault(2.0, 1.75, 0.24, 0.07), GREEN, 0, 2.4, cz);
  M.push(vault(1.86, 1.62, 0.25, 0.13), SNOW, 0, 2.47, cz);
  // La leña y la boca del horno, que alumbra la cabina.
  B.box(1.6, 0.55, 0.5, 0, 1.18, -2.1, DEEP);
  for (let i = 0; i < 9; i++) M.cyl(0.085, 0.085, 1.4, 0, 1.44 + (i > 4 ? 0.14 : 0), -2.28 + (i > 4 ? 0.08 : 0) + (i % 5) * 0.12, i % 3 ? WOOD : '#a8683c', { ax: 'x', n: 8 });
  L.box(0.5, 0.34, 0.02, 0, 1.24, cz + 0.6, '#ff8a30', 0);
  B.ring(0.2, 0.035, 0, 1.25, cz + 0.59, IRON, { n: 14 });
  // Nieve sobre la caldera, los domos y los estribos.
  M.push(vault(0.62, 2.0, 0.12, 0.09, 8), SNOW, 0, 1.99, 0.42);
  M.ball(0.16, 0, 2.36, 0.95, SNOW, [1, 0.35, 1], 10);
  for (const x of [-0.8, 0.8]) M.box(0.24, 0.05, 2.3, x, 0.985, 0.5, SNOW, 0.024);
  M.push(vault(0.3, 0.26, 0.05, 0.05, 6), SNOW, 0, 2.42, 2.1);
  // Lamparitas a lo largo de la caldera.
  for (const x of [-1, 1]) lights(B, L, [x * 0.6, 1.92, 1.5], [x * 0.86, 2.3, cz + 0.72], 0.16, 8, x > 0 ? 2 : 0);
  return { body: B.build(), glow: L.build(), soft: M.build() };
}

// ---------- los vagones ----------
function chassis(B, len = 4.6) {
  B.box(1.7, 0.2, len - 0.1, 0, 0.66, 0, IRON);
  for (const z of [-1, 1]) {
    B.box(1.3, 0.16, 0.9, 0, 0.6, z * 1.45, '#35313a');
    B.cyl(0.06, 0.06, 0.3, 0, 0.66, z * (len / 2 + 0.08), STEEL, { ax: 'z', n: 8 }); // enganche
  }
  B.box(2.04, 0.1, len, 0, FLOOR - 0.05, 0, DARKWOOD);
}
const frames = (B, spots, y, r) => { for (const z of spots) for (const x of [-1, 1]) { B.ring(r + 0.03, 0.045, x * 1.075, y, z, GOLD, { ax: 'x', n: 24, k: 8 }); B.push(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.05, 24), CREAM, x * 1.05, y, z, 0, 0, Math.PI / 2); } };
export const PHOTO = { r: 0.29, y: 1.22, z: [-1.5, 1.5] };

function openCar(flower) {
  const B = builder();
  const L = builder();
  chassis(B);
  // Costados bajos con la puertita en el medio (de los dos lados) y el borde dorado.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    B.box(0.08, 0.58, 1.76, x * 0.98, FLOOR + 0.29, z * 1.4, WINE);
    B.box(0.1, 0.36, 1.5, x * 0.985, FLOOR + 0.28, z * 1.4, GREEN, 0.03);
    B.box(0.15, 0.07, 1.8, x * 0.98, FLOOR + 0.6, z * 1.4, GOLD, 0.03);
    B.box(0.13, 0.045, 1.7, x * 0.98, FLOOR + 0.645, z * 1.4, SNOW, 0.02);
    B.box(0.3, 0.05, 0.86, x * 1.08, 0.56, 0, WOOD); // estribo
  }
  for (const z of [-1, 1]) { B.box(1.96, 0.58, 0.08, 0, FLOOR + 0.29, z * 2.26, WINE); B.box(2.06, 0.07, 0.14, 0, FLOOR + 0.6, z * 2.26, GOLD, 0.03); }
  // Bancos con almohadón, manta tejida y respaldo.
  for (const z of [-1.45, 1.0]) {
    B.box(1.74, 0.09, 0.52, 0, FLOOR + 0.33, z, WOOD);
    B.box(1.68, 0.1, 0.5, 0, FLOOR + 0.42, z, '#a3283a', 0.045);
    for (const x of [-0.75, 0.75]) B.box(0.09, 0.32, 0.44, x, FLOOR + 0.16, z, DARKWOOD);
    for (let i = 0; i < 4; i++) B.box(1.76, 0.1, 0.045, 0, FLOOR + 0.52 + i * 0.13, z - 0.29 - i * 0.022, i % 2 ? WOOD : '#a8683c', 0.02);
    B.box(0.62, 0.5, 0.05, z > 0 ? 0.42 : -0.46, FLOOR + 0.72, z - 0.3, '#c8323c', 0.03, [-0.12, 0, 0]);
    for (let i = 0; i < 3; i++) B.box(0.64, 0.05, 0.056, z > 0 ? 0.42 : -0.46, FLOOR + 0.56 + i * 0.16, z - 0.29 - i * 0.02, i % 2 ? GREEN : CREAM, 0.012, [-0.12, 0, 0]);
  }
  // Un farolito y una canasta con pan en el piso, adelante.
  B.box(0.5, 0.26, 0.4, -0.55, FLOOR + 0.13, 1.95, '#a8683c', 0.06);
  for (const [x, z] of [[-0.66, 1.9], [-0.44, 1.92], [-0.55, 2.04]]) B.ball(0.12, x, FLOOR + 0.3, z, '#c98a4a', [1, 0.7, 1], 10);
  // Postes, guirnaldas de pino y lamparitas que cruzan de punta a punta.
  const H = FLOOR + 1.95;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    B.cyl(0.045, 0.04, 1.95, x * 0.97, FLOOR + 0.97, z * 2.2, GREEN, { n: 8 });
    B.ball(0.075, x * 0.97, H, z * 2.2, GOLD, 1, 10);
  }
  swag(B, [-0.97, H - 0.05, 2.2], [0.97, H - 0.05, 2.2], 0.22, [0, 0.1], flower, 3); // atrás no: por ahí mira la cámara
  // El farol rojo de cola y una coronita.
  B.box(0.2, 0.24, 0.1, 0, FLOOR + 0.42, -2.33, IRON, 0.03);
  L.push(new THREE.CircleGeometry(0.075, 14), '#ff2a1a', 0, FLOOR + 0.42, -2.39, 0, Math.PI, 0);
  for (const x of [-1, 1]) lights(B, L, [x * 0.97, H - 0.03, -2.2], [x * 0.97, H - 0.03, 2.2], 0.34, 13, x > 0 ? 1 : 3);
  frames(B, PHOTO.z, PHOTO.y, PHOTO.r);
  return { body: B.build(), glow: L.build() };
}
function gift(B, w, h, d, x, y, z, color, bow, ry = 0) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  B.box(w, h, d, x, y + h / 2, z, color, 0.03, [0, ry, 0]);
  B.box(w * 1.05, h * 0.18, d * 1.05, x, y + h * 0.93, z, color, 0.02, [0, ry, 0]);
  B.box(w * 0.18, h * 1.06, d * 1.07, x, y + h / 2 + 0.01, z, bow, 0.01, [0, ry, 0]);
  B.box(w * 1.07, h * 1.06, d * 0.18, x, y + h / 2 + 0.01, z, bow, 0.01, [0, ry, 0]);
  for (const k of [-1, 1]) B.push(new THREE.SphereGeometry(w * 0.17, 9, 6), bow, x + k * c * w * 0.15, y + h * 1.12, z - k * s * w * 0.15, 0, ry, k * 0.6, [1, 0.6, 0.6]);
}
function giftCar(flower) {
  const B = builder();
  const L = builder();
  chassis(B);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 3; i++) B.box(0.07, 0.14, 4.5, x * 0.98, FLOOR + 0.1 + i * 0.19, 0, i % 2 ? '#a8683c' : WOOD, 0.02);
    for (const z of [-2.15, -0.75, 0.75, 2.15]) B.box(0.12, 0.62, 0.12, x * 0.99, FLOOR + 0.3, z, GREEN, 0.03);
    B.box(0.12, 0.05, 4.5, x * 0.98, FLOOR + 0.6, 0, SNOW, 0.022);
    swag(B, [x * 1.04, FLOOR + 0.6, -2.15], [x * 1.04, FLOOR + 0.6, -0.8], 0.16, [x * 0.09, 0], flower, 1);
    swag(B, [x * 1.04, FLOOR + 0.6, 0.8], [x * 1.04, FLOOR + 0.6, 2.15], 0.16, [x * 0.09, 0], flower, 1);
  }
  for (const z of [-1, 1]) for (let i = 0; i < 3; i++) B.box(1.96, 0.14, 0.07, 0, FLOOR + 0.1 + i * 0.19, z * 2.24, i % 2 ? '#a8683c' : WOOD, 0.02);
  // El arbolito.
  const rnd = rand(31);
  B.cyl(0.24, 0.3, 0.34, 0, FLOOR + 0.17, 0, '#b3202f', { n: 14 });
  B.cyl(0.06, 0.05, 0.4, 0, FLOOR + 0.45, 0, DARKWOOD, { n: 8 });
  for (let i = 0; i < 5; i++) {
    const r = 0.78 - i * 0.135;
    const g = new THREE.ConeGeometry(r, 0.62, 14, 3, false);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { // puntas desparejas
      const y = p.getY(j);
      if (y < -0.2) { const a = Math.atan2(p.getZ(j), p.getX(j)); const k = 1 + 0.13 * Math.sin(a * 7 + i * 1.7); p.setX(j, p.getX(j) * k); p.setZ(j, p.getZ(j) * k); p.setY(j, y - 0.07 * Math.sin(a * 7 + i * 1.7)); }
    }
    g.computeVertexNormals();
    B.push(g, i % 2 ? '#2a6b3c' : '#235c34', 0, FLOOR + 0.78 + i * 0.33, 0, 0, i * 0.6);
    B.push(new THREE.ConeGeometry(r * 0.6, 0.3, 14, 1, true), SNOW, 0, FLOOR + 0.97 + i * 0.33, 0, 0, i * 0.5);
    const n = 8 - i;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + i * 1.1;
      const R = r * 0.86;
      if (j % 2) L.push(new THREE.IcosahedronGeometry(0.045, 1), BULBS[(i + j) % 5], Math.cos(a) * R, FLOOR + 0.6 + i * 0.33, Math.sin(a) * R);
      else B.ball(0.066, Math.cos(a) * R, FLOOR + 0.57 + i * 0.33, Math.sin(a) * R, [GOLD, '#c3202e', '#e0782a'][(i + j / 2) % 3 | 0], 1, 9);
    }
  }
  {
    const st = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2; const r = i % 2 ? 0.08 : 0.19; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    L.push(new THREE.ExtrudeGeometry(st, { depth: 0.04, bevelEnabled: false }), '#ffd23a', 0, FLOOR + 2.55, -0.02);
  }
  // Regalos a los dos lados del árbol, y un cajón de cempasúchiles.
  const col = ['#b3202f', GREEN, '#e0a030', '#5a3a8c', '#d8567a', '#2d6f8f'];
  let k = 0;
  for (const z of [-1.7, -1.05, 1.05, 1.72]) for (const x of [-0.52, 0.1, 0.62]) {
    if (z === 1.72 && x < 0.3) continue;
    const w = 0.4 + rnd() * 0.16;
    const h = 0.32 + rnd() * 0.24;
    gift(B, w, h, w * 0.95, x + (rnd() - 0.5) * 0.08, FLOOR, z + (rnd() - 0.5) * 0.06, col[k % 6], k % 2 ? GOLD : CREAM, (rnd() - 0.5) * 0.6);
    if (rnd() < 0.5) gift(B, 0.28, 0.24, 0.28, x + (rnd() - 0.5) * 0.1, FLOOR + h + 0.03, z, col[(k + 2) % 6], k % 2 ? '#c3202e' : GOLD, rnd());
    k++;
  }
  B.box(1.0, 0.4, 0.62, -0.34, FLOOR + 0.2, 1.8, '#a8683c', 0.03);
  for (let i = 0; i < 12; i++) B.push(flower, null, -0.72 + (i % 4) * 0.25, FLOOR + 0.46 + rnd() * 0.05, 1.62 + Math.floor(i / 4) * 0.18, (rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5, 1.25);
  frames(B, PHOTO.z, PHOTO.y - 0.04, PHOTO.r);
  return { body: B.build(), glow: L.build() };
}
function caboose(flower) {
  const B = builder();
  const L = builder();
  chassis(B);
  const w = 1.72;
  const z0 = -1.45;
  const z1 = 2.15;
  const len = z1 - z0;
  const mid = (z0 + z1) / 2;
  // Paredes de tablas con ventanas encendidas.
  for (const x of [-1, 1]) {
    B.box(0.08, 1.5, len, x * w / 2, FLOOR + 0.75, mid, WINE);
    B.box(0.1, 0.1, len + 0.04, x * w / 2, FLOOR + 0.06, mid, GOLD, 0.03);
    B.box(0.1, 0.08, len + 0.04, x * w / 2, FLOOR + 1.44, mid, GOLD, 0.03);
    for (let i = 0; i < 12; i++) B.box(0.03, 1.36, 0.035, x * (w / 2 + 0.045), FLOOR + 0.76, z0 + 0.16 + i * (len - 0.3) / 11, DEEP, 0.01);
    for (const z of [-0.72, 0.36, 1.44]) {
      B.box(0.09, 0.74, 0.66, x * (w / 2 + 0.03), FLOOR + 0.94, z, CREAM, 0.03);
      L.box(0.02, 0.56, 0.48, x * (w / 2 + 0.085), FLOOR + 0.94, z, '#ff9a42', 0);
      B.box(0.03, 0.58, 0.035, x * (w / 2 + 0.1), FLOOR + 0.94, z, CREAM, 0.01);
      B.box(0.03, 0.035, 0.5, x * (w / 2 + 0.1), FLOOR + 0.98, z, CREAM, 0.01);
      B.box(0.16, 0.05, 0.72, x * (w / 2 + 0.08), FLOOR + 0.55, z, WOOD, 0.02);
      B.box(0.13, 0.035, 0.66, x * (w / 2 + 0.09), FLOOR + 0.585, z, SNOW, 0.016);
    }
  }
  for (const z of [z0, z1]) B.box(w, 1.5, 0.08, 0, FLOOR + 0.75, z, WINE);
  // La puerta de atrás, con corona, y el balconcito.
  B.box(0.66, 1.2, 0.06, 0, FLOOR + 0.6, z0 - 0.05, WOOD);
  L.box(0.34, 0.3, 0.02, 0, FLOOR + 0.92, z0 - 0.09, '#ff9a42', 0);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; B.push(new THREE.IcosahedronGeometry(0.055, 0), i % 2 ? '#2c6b3a' : '#1f5230', Math.cos(a) * 0.23, FLOOR + 0.92 + Math.sin(a) * 0.21, z0 - 0.11, i, i); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; B.push(flower, null, Math.cos(a) * 0.23, FLOOR + 0.92 + Math.sin(a) * 0.21, z0 - 0.16, -Math.PI / 2, 0, 0, 0.75); }
  for (const x of [-0.92, 0.92]) { B.cyl(0.035, 0.035, 0.8, x, FLOOR + 0.4, -2.22, GOLD, { n: 7 }); B.cyl(0.03, 0.03, 0.72, x, FLOOR + 0.78, -1.86, GOLD, { ax: 'z', n: 6 }); B.cyl(0.04, 0.04, 1.62, x * 0.93, FLOOR + 0.81, -2.2, GREEN, { n: 8 }); }
  B.cyl(0.03, 0.03, 1.84, 0, FLOOR + 0.78, -2.22, GOLD, { ax: 'x', n: 6 });
  for (let i = -3; i <= 3; i++) B.cyl(0.018, 0.018, 0.74, i * 0.23, FLOOR + 0.4, -2.22, GOLD, { n: 5 });
  // Techo con su lomo de nieve, linterna arriba y chimenea.
  const zm = (z1 - 2.36) / 2;
  const L2 = z1 + 2.36;
  B.push(vault(2.06, L2 + 0.1, 0.3, 0.08), GREEN, 0, FLOOR + 1.5, zm);
  B.push(vault(1.96, L2, 0.32, 0.16), SNOW, 0, FLOOR + 1.58, zm);
  B.box(1.0, 0.42, 1.3, 0, FLOOR + 2.0, 0.5, WINE);
  for (const x of [-1, 1]) for (const z of [0.2, 0.8]) { B.box(0.05, 0.26, 0.42, x * 0.5, FLOOR + 2.05, z, CREAM, 0.015); L.box(0.02, 0.18, 0.32, x * 0.532, FLOOR + 2.05, z, '#ff9a42', 0); }
  B.push(vault(1.16, 1.46, 0.14, 0.06), GREEN, 0, FLOOR + 2.2, 0.5);
  B.push(vault(1.08, 1.4, 0.16, 0.12), SNOW, 0, FLOOR + 2.26, 0.5);
  B.cyl(0.09, 0.09, 0.6, 0.5, FLOOR + 2.05, -0.75, IRON, { n: 10 });
  B.cyl(0.15, 0.05, 0.12, 0.5, FLOOR + 2.4, -0.75, IRON, { n: 10 });
  // Carámbanos y lamparitas en el alero.
  const rnd = rand(77);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 17; i++) { const h = 0.07 + rnd() * 0.16; B.push(new THREE.ConeGeometry(0.022, h, 5), '#cfe0f6', x * 1.01, FLOOR + 1.5 - h / 2, -2.2 + i * 0.27 + rnd() * 0.1, Math.PI); }
    lights(B, L, [x * 1.05, FLOOR + 1.52, -2.3], [x * 1.05, FLOOR + 1.52, 2.15], 0.1, 15, x > 0 ? 0 : 2);
  }
  return { body: B.build(), glow: L.build() };
}

// ---------- la vía ----------
const SEGS = 270;
const SEG = RAIL_LEN / SEGS;
function trackGeometry(bridge) {
  const B = builder();
  const len = SEG * 1.03;
  if (!bridge) {
    const sh = new THREE.Shape();
    for (const [i, p] of [[0, [-1.5, -0.12]], [1, [-1.12, 0.1]], [2, [-0.8, 0.19]], [3, [0.8, 0.19]], [4, [1.12, 0.1]], [5, [1.5, -0.12]]].entries()) sh[i ? 'lineTo' : 'moveTo'](...p[1]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    B.push(g, SNOW, 0, 0, -len / 2);
  } else {
    // Puente de troncos: dos vigas, tablero y barandas con luces.
    for (const x of [-0.72, 0.72]) B.plank(0.22, 0.26, len, x, 0.06, 0, DARKWOOD, 0.04);
    for (const x of [-1.28, 1.28]) {
      B.plank(0.09, 0.1, len, x, 0.92, 0, WOOD, 0.03);
      B.plank(0.075, 0.035, len, x, 0.985, 0, SNOW, 0.012);
      B.plank(0.07, 0.08, len, x, 0.52, 0, WOOD, 0.02);
      for (const z of [-SEG / 4, SEG / 4]) { B.plank(0.12, 1.0, 0.12, x, 0.5, z, DARKWOOD, 0.03); B.push(new THREE.CylinderGeometry(0.12, 0.13, 1.5, 9), '#5b3a28', x * 0.72, -0.72, z); }
    }
    for (let i = 0; i < 8; i++) B.plank(2.7, 0.05, SEG / 8.6, 0, 0.185, -SEG / 2 + (i + 0.5) * SEG / 8, i % 3 ? WOOD : '#9a6038', 0.012);
  }
  for (let i = 0; i < 4; i++) { const z = -SEG / 2 + (i + 0.5) * SEG / 4; B.plank(1.72, 0.1, 0.22, 0, 0.185, z, i % 2 ? DARKWOOD : '#6b4028', 0.03); }
  if (!bridge) for (const x of [-1, 1]) B.push(new THREE.CylinderGeometry(0.2, 0.2, len, 8, 1, true), SNOW, x * 0.94, 0.12, 0, Math.PI / 2, 0, 0, [1.25, 1, 0.72]);
  for (const x of [-GAUGE, GAUGE]) { B.plank(0.07, 0.09, len, x, 0.255, 0, '#5b5f6e', 0.012); B.plank(0.075, 0.012, len, x, TOP - 0.003, 0, '#aeb7c9', 0); }
  return B.build();
}

// ---------- las estaciones ----------
// Todas iguales, con el andén hacia el jardín (+x) y la vía del otro lado; el medio del andén es el origen.
function stationGeometry(flower) {
  const B = builder();
  const L = builder();
  const W = DECK_W;
  const n = 26;
  for (let i = 0; i < n; i++) B.plank(W, 0.07, DECK_L / n - 0.015, 0, DECK - 0.035, -DECK_L / 2 + (i + 0.5) * DECK_L / n, i % 4 === 1 ? '#9a6038' : i % 3 ? WOOD : '#7d4a2b', 0.015);
  B.box(W - 0.1, 0.3, DECK_L - 0.1, 0, 0.13, 0, DARKWOOD, 0.02);
  B.box(0.16, 0.06, DECK_L, -W / 2 + 0.07, DECK + 0.012, 0, GOLD, 0.02);
  // Techito a dos aguas sobre cuatro postes, con nieve.
  const H = 2.5;
  for (const z of [-1.9, 1.9]) for (const x of [-0.55, 0.95]) {
    B.box(0.14, H, 0.14, x, DECK + H / 2, z, GREEN, 0.03);
    B.box(0.24, 0.16, 0.24, x, DECK + 0.08, z, IRON, 0.03);
    B.box(0.09, 0.5, 0.09, x, DECK + H - 0.28, z - Math.sign(z) * 0.2, GREEN, 0.02, [Math.sign(z) * 0.8, 0, 0]);
  }
  for (const x of [-0.55, 0.95]) B.box(0.14, 0.16, 5.1, x, DECK + H, 0, DARKWOOD, 0.03);
  for (const k of [-1, 1]) {
    const cx = 0.2 + k * 0.72;
    B.box(1.62, 0.07, 5.5, cx, DECK + H + 0.4, 0, WINE, 0.02, [0, 0, -k * 0.5]);
    B.box(1.6, 0.16, 5.42, cx - k * 0.02, DECK + H + 0.51, 0, SNOW, 0.075, [0, 0, -k * 0.5]);
  }
  B.push(new THREE.CapsuleGeometry(0.12, 5.2, 4, 10), SNOW, 0.2, DECK + H + 0.87, 0, Math.PI / 2);
  for (const z of [-2.6, 2.6]) { const t = new THREE.Shape(); t.moveTo(-1.2, 0); t.lineTo(0, 0.66); t.lineTo(1.2, 0); B.push(new THREE.ExtrudeGeometry(t, { depth: 0.06, bevelEnabled: false }), WOOD, 0.2, DECK + H + 0.1, z - 0.03); }
  // Banco con manta, campana, corona en el frente y faroles que cuelgan.
  for (let i = 0; i < 3; i++) B.box(0.13, 0.05, 1.9, 0.5 + i * 0.15, DECK + 0.45, 0, i % 2 ? WOOD : '#a8683c', 0.02);
  for (let i = 0; i < 3; i++) B.box(0.045, 0.11, 1.9, 0.93 + i * 0.02, DECK + 0.6 + i * 0.15, 0, i % 2 ? '#a8683c' : WOOD, 0.02);
  for (const z of [-0.8, 0.8]) B.box(0.46, 0.42, 0.07, 0.66, DECK + 0.21, z, IRON, 0.02);
  B.box(0.42, 0.05, 0.6, 0.66, DECK + 0.49, 0.5, '#c8323c', 0.02);
  B.box(0.06, 0.4, 0.6, 0.92, DECK + 0.72, 0.5, '#c8323c', 0.02);
  B.box(0.07, 0.07, 0.62, 0.92, DECK + 0.76, 0.5, CREAM, 0.012);
  for (const z of [-1.35, 1.35]) {
    B.cyl(0.012, 0.012, 0.42, 0.2, DECK + H - 0.12, z, IRON, { n: 5 });
    B.cyl(0.14, 0.05, 0.1, 0.2, DECK + H - 0.36, z, IRON, { n: 8 });
    L.push(new THREE.CylinderGeometry(0.1, 0.075, 0.22, 8), '#ffb45a', 0.2, DECK + H - 0.52, z);
    B.cyl(0.085, 0.085, 0.04, 0.2, DECK + H - 0.65, z, IRON, { n: 8 });
  }
  B.box(0.12, 1.5, 0.12, -0.95, DECK + 0.75, 3.7, GREEN, 0.03);
  B.box(0.5, 0.09, 0.1, -0.78, DECK + 1.46, 3.7, GREEN, 0.03);
  B.push(new THREE.CylinderGeometry(0.06, 0.15, 0.22, 14), GOLD, -0.62, DECK + 1.28, 3.7);
  B.ball(0.05, -0.62, DECK + 1.15, 3.7, IRON, 1, 8);
  swag(B, [-0.63, DECK + H - 0.02, -1.9], [-0.63, DECK + H - 0.02, 0], 0.24, [-0.1, 0], flower, 3);
  swag(B, [-0.63, DECK + H - 0.02, 0], [-0.63, DECK + H - 0.02, 1.9], 0.24, [-0.1, 0], flower, 3);
  for (const x of [-0.95, 1.35]) lights(B, L, [x, DECK + H + 0.08, -2.65], [x, DECK + H + 0.08, 2.65], 0.1, 16, x > 0 ? 1 : 0);
  // Valijas y un regalo que esperan.
  B.box(0.34, 0.42, 0.62, 0.95, DECK + 0.21, -3.0, '#8c4a2a', 0.05);
  B.box(0.36, 0.05, 0.64, 0.95, DECK + 0.24, -3.0, GOLD, 0.02);
  B.box(0.3, 0.3, 0.46, 0.93, DECK + 0.57, -2.98, '#2d6f8f', 0.05, [0, 0.2, 0]);
  gift(B, 0.38, 0.34, 0.38, 0.86, DECK, -3.75, '#b3202f', GOLD, 0.4);
  return { body: B.build(), glow: L.build() };
}
// El cartel de cada estación: los tres en una hoja, pintados a mano.
function signSheet() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  STATIONS.forEach((st, i) => {
    const y = i * 170;
    const bg = g.createLinearGradient(0, y, 0, y + 168);
    bg.addColorStop(0, '#24584a');
    bg.addColorStop(1, '#173c33');
    g.fillStyle = bg;
    g.fillRect(0, y, 1024, 168);
    g.strokeStyle = '#e6b83a';
    g.lineWidth = 9;
    g.strokeRect(14, y + 14, 996, 140);
    g.lineWidth = 2.5;
    g.strokeRect(29, y + 29, 966, 110);
    for (const x of [76, 948]) {
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.fillStyle = k % 2 ? '#f08a1c' : '#ffab35'; g.beginPath(); g.ellipse(x + Math.cos(a) * 17, y + 84 + Math.sin(a) * 17, 13, 9, a, 0, 7); g.fill(); }
      g.fillStyle = '#c9560f';
      g.beginPath();
      g.arc(x, y + 84, 12, 0, 7);
      g.fill();
    }
    g.fillStyle = '#fbeecb';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let px = 74;
    do { g.font = `700 ${px}px "Cormorant Garamond", Georgia, serif`; px -= 2; } while (g.measureText(st.name).width > 780);
    g.fillText(st.name, 512, y + 88);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- materiales propios ----------
// Esmalte y bronce: brillo del sol y, de costado, el cielo reflejado. `glint` recorta el reflejo en lo claro (nieve).
function enamel() {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: new THREE.Color(0.3, 0.27, 0.22) });
  m.userData.noSnow = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, DAY_U);
    sh.vertexShader = 'varying vec3 vEnW;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvEnW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vEnW;\n${sh.fragmentShader.includes('uDay') ? '' : DAY_GLSL}\n` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 eN = inverseTransformDirection(normal, viewMatrix);
        vec3 eV = normalize(cameraPosition - vEnW);
        vec3 eR = reflect(-eV, eN);
        float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float matte = smoothstep(0.35, 0.6, mn); // la nieve no espeja
        float fr = 1.0 - clamp(dot(eN, eV), 0.0, 1.0);
        fr = 0.015 + 0.3 * fr * fr * fr;
        // Cielo arriba, nieve encendida abajo y una franja oscura en el horizonte: lo que se ve en una caldera lustrada.
        float up = eR.y;
        vec3 env = mix(vec3(0.2, 0.17, 0.2), mix(vec3(0.3, 0.33, 0.55), vec3(0.75, 0.85, 1.0), uDay), smoothstep(0.02, 0.5, up));
        env = mix(env, mix(vec3(0.34, 0.3, 0.4), vec3(0.8, 0.8, 0.85), uDay), smoothstep(0.02, 0.6, -up));
        float brass = smoothstep(0.35, 0.55, diffuseColor.g / max(diffuseColor.r, 1e-3)) * step(diffuseColor.b * 2.2, diffuseColor.g) * step(0.25, diffuseColor.r);
        totalEmissiveRadiance += env * mix(vec3(1.0), diffuseColor.rgb * 1.7, brass) * mix(fr, 0.5, brass) * (1.0 - matte) + diffuseColor.rgb * vec3(0.14, 0.1, 0.08);
      }`);
  };
  m.customProgramCacheKey = () => 'tren-esmalte-2';
  return m;
}

// Vapor: un anillo de bocanadas que nacen donde está la chimenea y suben solas (la edad la calcula el shader).
function createSteam(parent, n, px) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9000), 3));
  g.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(n * 4).fill(-99), 4)); // nace, dura, tamaño, semilla
  g.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime, uPx: { value: px }, uWind: { value: new THREE.Vector2(WIND_DIR.x, WIND_DIR.y) }, ...DAY_U },
    vertexShader: `attribute vec4 aBorn; attribute vec3 aVel; uniform float uTime; uniform float uPx; uniform vec2 uWind;
      varying float vA; varying float vT; varying float vS;
      void main(){
        float age = uTime - aBorn.x;
        float t = clamp(age / max(aBorn.y, 0.01), 0.0, 1.0);
        vT = t; vS = aBorn.w;
        float slow = (1.0 - exp(-age * 1.5)) / 1.5;
        vec3 p = position + aVel * slow + vec3(uWind.x, 0.0, uWind.y) * age * age * 0.12 + vec3(0.0, age * 0.42, 0.0);
        p.xz += vec2(sin(age * 1.7 + aBorn.w * 40.0), cos(age * 1.4 + aBorn.w * 27.0)) * 0.16 * age * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.35, 1.0, t)) * step(0.0, age) * step(t, 0.999) * smoothstep(1.2, 4.0, d);
        gl_PointSize = clamp(aBorn.z * (0.55 + 2.6 * sqrt(t)) * 520.0 * uPx / max(d, 1.0), 1.0, 260.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vT; varying float vS;
      ${DAY_GLSL}
      void main(){
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float a0 = atan(q.y, q.x + 1e-5);
        float r = length(q) * (1.0 + 0.09 * sin(a0 * 3.0 + vS * 40.0) + 0.05 * sin(a0 * 7.0 + vS * 90.0));
        if (r > 1.0) discard;
        // Esponjoso: más claro arriba, con la panza en sombra.
        float body = 1.0 - smoothstep(0.35, 1.0, r);
        float top = clamp(0.62 - q.y * 0.42, 0.0, 1.0);
        vec3 night = mix(vec3(0.2, 0.21, 0.32), vec3(0.62, 0.6, 0.72), top);
        vec3 day = mix(vec3(0.58, 0.62, 0.74), vec3(0.93, 0.92, 0.92), top);
        gl_FragColor = vec4(mix(night, day, uDay), body * vA * 0.5);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  pts.userData.noSnow = true;
  parent.add(pts);
  let i = 0;
  const { position, aBorn, aVel } = g.attributes;
  return {
    pts,
    puff(x, y, z, vx, vy, vz, size, life) {
      position.setXYZ(i, x, y, z);
      aBorn.setXYZW(i, uTime.value, life, size, Math.random());
      aVel.setXYZ(i, vx, vy, vz);
      position.needsUpdate = aBorn.needsUpdate = aVel.needsUpdate = true;
      i = (i + 1) % n;
    },
  };
}

// ---------- todo junto ----------
// `pause`: cede el hilo entre pieza y pieza (se arma con el jardín andando).
export async function createTrain(parent, { tier, colliders, pixelRatio = 1, reduced = false, onlySeen = null, pause = () => {} }) {
  const group = new THREE.Group();
  group.name = 'trencito';
  group.userData.noSnow = true;
  const flower = marigoldGeometry(0.1, undefined, rand(12), false);
  const paint = houseMaterial(tier, kitMaterial);
  const shine = enamel();
  const glow = glowMaterial();
  // La vía: dos mallas con muchas copias (tierra y puente); sólo se dibujan los tramos a la vista.
  const O = new THREE.Object3D();
  const spots = [[], []];
  for (let i = 0; i < SEGS; i++) {
    const s = (i + 0.5) * SEG;
    spots[railWet(s) || railWet(s - SEG / 2) || railWet(s + SEG / 2) ? 1 : 0].push(s);
  }
  const p = {};
  for (const [k, list] of spots.entries()) {
    await pause();
    const im = new THREE.InstancedMesh(trackGeometry(!!k), paint, list.length);
    list.forEach((s, i) => {
      railAt(s, p);
      O.position.set(p.x, 0, p.z);
      O.rotation.set(0, railYaw(s, SEG / 2), 0);
      O.updateMatrix();
      im.setMatrixAt(i, O.matrix);
    });
    im.computeBoundingSphere();
    im.name = k ? 'puentes-del-tren' : 'via';
    im.userData.seen = {};
    if (!k) im.userData.noSun = true; // apoyada en el suelo: su sombra no se ve
    group.add(im);
    onlySeen?.add(im);
  }
  await pause();
  // Estaciones.
  const sg = stationGeometry(flower);
  const stBody = new THREE.InstancedMesh(sg.body, peek(houseMaterial(tier, kitMaterial)), STATIONS.length);
  const stGlow = new THREE.InstancedMesh(sg.glow, glow, STATIONS.length);
  const signs = [];
  const signMap = signSheet();
  STATIONS.forEach((st, i) => {
    O.position.set(st.x, 0, st.z);
    O.rotation.set(0, st.yaw, 0);
    // (el +x de la pieza tiene que mirar al jardín)
    const right = Math.cos(st.yaw) * st.nx - Math.sin(st.yaw) * st.nz > 0;
    if (!right) O.rotation.y += Math.PI;
    O.updateMatrix();
    stBody.setMatrixAt(i, O.matrix);
    stGlow.setMatrixAt(i, O.matrix);
    for (const [x, ry] of [[-0.67, -Math.PI / 2], [1.07, Math.PI / 2]]) {
      const g = new THREE.PlaneGeometry(2.7, 0.44);
      const uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (i * 170 + (1 - uv.getY(j)) * 168) / 512);
      g.rotateY(ry).translate(x, DECK + 2.24, 0).applyMatrix4(O.matrix);
      signs.push(g);
    }
    for (const [x, z] of [[-0.55, -1.9], [-0.55, 1.9], [0.95, -1.9], [0.95, 1.9], [-0.95, 3.7]]) {
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(O.matrix);
      colliders.circles.push({ x: v.x, z: v.z, r: 0.14, ground: true, low: true });
    }
    for (const z of [-0.6, 0, 0.6]) { const v = new THREE.Vector3(0.72, 0, z).applyMatrix4(O.matrix); colliders.circles.push({ x: v.x, z: v.z, r: 0.34, ground: true, low: true }); }
    { const v = new THREE.Vector3(0.93, 0, -3.3).applyMatrix4(O.matrix); colliders.circles.push({ x: v.x, z: v.z, r: 0.5, ground: true, low: true }); }
  });
  stBody.computeBoundingSphere();
  stGlow.computeBoundingSphere();
  stBody.name = 'estaciones';
  for (const im of [stBody, stGlow]) { im.userData.seen = {}; group.add(im); onlySeen?.add(im); }
  const signMesh = new THREE.Mesh(mergeGeometries(signs), peek(new THREE.MeshBasicMaterial({ map: signMap, color: '#dcd4c6' })));
  signMesh.name = 'carteles-de-estacion';
  group.add(signMesh);

  // El tren.
  const cars = [];
  for (const [i, make] of [locomotive, giftCar, caboose, openCar].entries()) {
    await pause();
    const { body, glow: gl, soft } = make(flower);
    const root = new THREE.Group();
    const b = new THREE.Mesh(body, i ? paint : shine);
    b.userData = { sunDyn: true, noSnow: true, kind: 'train' };
    const l = new THREE.Mesh(gl, glow);
    root.add(b, l);
    if (soft) { const m = new THREE.Mesh(soft, paint); m.userData = { sunDyn: true, noSnow: true }; root.add(m); }
    root.name = ['locomotora', 'vagon-de-regalos', 'vagon-cerrado', 'vagon-abierto'][i];
    group.add(root);
    cars.push({ root, body: b, yaw: 0, s: 0 });
  }
  await pause();
  // Las ruedas (con rayos, así se ve que giran) y las bielas.
  const WH = [];
  for (const z of [-1.05, 0.05]) for (const x of [-1, 1]) WH.push({ car: 0, x: x * 0.66, z, r: 0.44 });
  for (const x of [-1, 1]) WH.push({ car: 0, x: x * 0.66, z: 1.2, r: 0.27 });
  for (let c = 1; c < CARS; c++) for (const z of [-1.45, 1.45]) for (const x of [-1, 1]) WH.push({ car: c, x: x * 0.62, z, r: 0.29 });
  const wg = (() => {
    const B = builder();
    B.ring(0.9, 0.12, 0, 0, 0, '#b3202f', { ax: 'x', n: 22, k: 6 });
    B.ring(0.98, 0.055, 0, 0, 0, '#6d7180', { ax: 'x', n: 22, k: 5 });
    B.cyl(0.24, 0.24, 0.3, 0, 0, 0, BRASS, { ax: 'x', n: 12 });
    for (let i = 0; i < 4; i++) B.box(0.1, 1.76, 0.14, 0, 0, 0, '#b3202f', 0, [i * Math.PI / 4, 0, 0]);
    return B.build();
  })();
  const wheels = new THREE.InstancedMesh(wg, shine, WH.length);
  wheels.userData = { sunDyn: true, noSnow: true };
  wheels.frustumCulled = false;
  wheels.name = 'ruedas';
  const rg = (() => { const B = builder(); B.box(0.05, 0.1, 1.24, 0, 0, 0, STEEL, 0.02); for (const z of [-0.55, 0.55]) B.cyl(0.085, 0.085, 0.08, 0, 0, z, BRASS, { ax: 'x', n: 10 }); return B.build(); })();
  const rods = new THREE.InstancedMesh(rg, shine, 2);
  rods.frustumCulled = false;
  rods.userData.noSnow = true;
  rods.name = 'bielas';
  group.add(wheels, rods);

  // Los retratos en los costados: las mismas texturas que ya usa el salón (ni un mega más).
  const circle = new THREE.CircleGeometry(PHOTO.r, 28);
  const photos = [];
  for (let c = 1; c < CARS; c++) PHOTO.z.forEach((z) => {
    if (c === 2) return; // el cerrado lleva ventanas
    const y = PHOTO.y - (c === 1 ? 0.04 : 0);
    const both = mergeGeometries([-1, 1].map((x) => circle.clone().rotateY(x * Math.PI / 2).translate(x * 1.082, y, z)));
    const m = new THREE.Mesh(both, new THREE.MeshBasicMaterial({ color: '#d8cfc4' }));
    m.visible = false;
    m.userData = { kind: 'spot', id: null, noSnow: true };
    cars[c].root.add(m);
    photos.push({ m, car: c, key: null });
  });

  // Resplandores: los faros, los faroles de la estación y las ventanas (un dibujo), y la luz que derraman en la nieve (otro).
  const HALO = [[0, 0, 2.27, 2.36, 1.5, 1], [0, 0, 1.3, -1.5, 1.5, 2], [3, 0, FLOOR + 0.42, -2.4, 0.7, 3], [2, 0, FLOOR + 1, -0.2, 3.2, 2], [3, 0, FLOOR + 1.7, 0.4, 3.2, 2], [1, 0, FLOOR + 1.5, 0, 3, 2]];
  const TINT = [null, [1, 0.8, 0.5], [1, 0.52, 0.2], [1, 0.12, 0.08]];
  const nh = HALO.length + STATIONS.length * 2;
  const hg = new THREE.BufferGeometry();
  const hp = new Float32Array(nh * 3);
  const hc = new Float32Array(nh * 4);
  HALO.forEach(([, , , , r, t], i) => hc.set([...TINT[t], r], i * 4));
  STATIONS.forEach((st, i) => [-1.35, 1.35].forEach((z, j) => {
    const k = HALO.length + i * 2 + j;
    hp.set([st.x + Math.sin(st.yaw) * z + st.nx * 0.2, DECK + 1.98, st.z + Math.cos(st.yaw) * z + st.nz * 0.2], k * 3);
    hc.set([...TINT[2], 1.7], k * 4);
  }));
  hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  hg.setAttribute('aCol', new THREE.BufferAttribute(hc, 4));
  const halo = new THREE.Points(hg, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: pixelRatio }, uH: { value: 800 }, ...DAY_U },
    vertexShader: `attribute vec4 aCol; uniform float uH; varying vec3 vC; varying float vA;
      void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); vC = aCol.rgb; float d = max(-mv.z, 0.5); vA = smoothstep(1.0, 5.0, d) * exp(-d * 0.011);
        gl_PointSize = clamp(aCol.w * uH * 0.5 * projectionMatrix[1][1] / d, 2.0, 300.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; ${DAY_GLSL}
      void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
        float k = 1.0 - r; gl_FragColor = vec4(vC * k * k * k * vA * mix(0.42, 0.1, uDay), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 5;
  halo.userData.noSnow = true;
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(1, 0.52, 0.2), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), CARS + 1 + STATIONS.length);
  pool.frustumCulled = false;
  pool.renderOrder = 2;
  pool.userData.noSnow = true;
  pool.name = 'luz-del-tren';
  const flat = (i, x, y, z, yaw, w, l) => { O.position.set(x, y, z); O.rotation.set(0, yaw, 0); O.scale.set(w, 1, l); O.updateMatrix(); pool.setMatrixAt(i, O.matrix); O.scale.setScalar(1); };
  STATIONS.forEach((st, i) => flat(CARS + 1 + i, st.x + st.nx * 0.4, DECK + 0.03, st.z + st.nz * 0.4, st.yaw, 6.5, 11));
  group.add(halo, pool);
  const steam = createSteam(group, reduced ? 24 : tier.bloom ? 72 : 44, pixelRatio);

  // Los choques acompañan a cada vagón (bajitos: no acortan la cámara).
  const solid = [];
  for (let c = 0; c < CARS; c++) for (const z of [-1.5, 0, 1.5]) { const o = { x: 1e6, z: 1e6, r: 1.12, ground: true, low: true }; solid.push({ o, c, z }); colliders.circles.push(o); }

  parent.add(group);
  const v = new THREE.Vector3();
  const a = {};
  const b = {};
  let turn = 0;
  let puffAt = 0;
  return {
    group,
    cars,
    photos,
    steam,
    pickables: [...cars.map((c) => c.body), ...photos.map((q) => q.m), stBody],
    get solidOn() { return solid[0].o.x < 1e5; },
    // Un punto de un vagón (en sus medidas) llevado al mundo.
    at(c, x, y, z, out = new THREE.Vector3()) { return cars[c].root.localToWorld(out.set(x, y, z)); },
    setPhotos(list, petTexture) {
      photos.forEach((q, i) => {
        const m = list[i % Math.max(1, list.length)];
        q.m.visible = !!m;
        q.m.userData.id = m?.id ?? null;
        if (!m || q.key === m.photo) return;
        q.key = m.photo;
        const first = !q.m.material.map;
        q.m.material.map = petTexture(m);
        if (first) q.m.material.needsUpdate = true;
      });
    },
    // Coloca todo con la locomotora a `s` metros del recorrido; `ds`: lo que avanzó en este cuadro; `run`: 0 quieto, 1 a fondo.
    place(s, ds, t, run, height) {
      turn += ds;
      for (let c = 0; c < CARS; c++) {
        const car = cars[c];
        car.s = s - c * GAP;
        railAt(car.s - 1.5, a);
        railAt(car.s + 1.5, b);
        car.yaw = Math.atan2(b.x - a.x, b.z - a.z);
        // El traqueteo: se hamaca apenas y rebota en cada junta de la vía.
        const j = (car.s / SEG) % 1;
        const hit = Math.exp(-j * 9) * 0.012 * run;
        car.root.position.set((a.x + b.x) / 2, reduced ? 0 : hit, (a.z + b.z) / 2);
        car.root.rotation.set(reduced ? 0 : Math.sin(t * 5.1 + c) * 0.0022 * run, car.yaw, reduced ? 0 : Math.sin(t * 3.3 + c * 1.7) * 0.0075 * run, 'YXZ');
        car.root.updateMatrixWorld();
        flat(c, car.root.position.x, 0.17, car.root.position.z, car.yaw, c ? 7.5 : 5, c ? 8.5 : 6);
      }
      flat(CARS, cars[0].root.position.x + Math.sin(cars[0].yaw) * 8, 0.19, cars[0].root.position.z + Math.cos(cars[0].yaw) * 8, cars[0].yaw, 5, 13);
      pool.instanceMatrix.needsUpdate = true;
      WH.forEach((w, i) => {
        O.position.set(w.x, TOP + w.r, w.z);
        O.rotation.set(turn / w.r, 0, 0);
        O.scale.set(w.r * 0.62, w.r, w.r);
        O.updateMatrix();
        O.matrix.premultiply(cars[w.car].root.matrixWorld);
        wheels.setMatrixAt(i, O.matrix);
      });
      O.scale.setScalar(1);
      for (const k of [0, 1]) {
        const an = turn / 0.44 + k * Math.PI / 2;
        O.position.set(k ? 0.84 : -0.84, TOP + 0.44 + Math.cos(an) * 0.2, -0.5 + Math.sin(an) * 0.2);
        O.rotation.set(0, 0, 0);
        O.updateMatrix();
        O.matrix.premultiply(cars[0].root.matrixWorld);
        rods.setMatrixAt(k, O.matrix);
      }
      wheels.instanceMatrix.needsUpdate = rods.instanceMatrix.needsUpdate = true;
      HALO.forEach(([c, x, y, z], i) => cars[c].root.localToWorld(v.set(x, y, z)).toArray(hp, i * 3));
      hg.attributes.position.needsUpdate = true;
      halo.material.uniforms.uH.value = height;
      for (const q of solid) { cars[q.c].root.localToWorld(v.set(0, 0, q.z)); q.o.x = v.x; q.o.z = v.z; }
    },
    // El resoplido: una bocanada por golpe de vapor (cuatro por vuelta de rueda); quieta, un hilito.
    chuffs(speed, dt) {
      puffAt += speed > 0.25 ? Math.abs(speed) * dt / 0.69 : dt * 1.1;
      if (puffAt < 1) return false;
      puffAt %= 1;
      if (group.visible) {
        cars[0].root.localToWorld(v.set(0, 2.92, 1.78));
        const y = cars[0].yaw;
        const k = speed > 0.25 ? 1 : 0.4;
        steam.puff(v.x, v.y, v.z, Math.sin(y) * speed * 0.55, 1.2 + 1.5 * k, Math.cos(y) * speed * 0.55, 0.34 + 0.4 * k, 2.4 + 1.8 * k);
      }
      return speed > 0.25;
    },
    // Al frenar o al silbar: vapor por los costados.
    blow(side = true) {
      for (const x of [-1, 1]) for (let i = 0; i < 4; i++) {
        cars[0].root.localToWorld(v.set(side ? x * 0.95 : 0, side ? 0.55 : 2.35, side ? 1.7 : -0.6));
        const y = cars[0].yaw;
        steam.puff(v.x, v.y, v.z, side ? Math.cos(y) * x * (0.8 + i * 0.4) : 0, side ? 0.15 : 1.6 + i * 0.5, side ? -Math.sin(y) * x * (0.8 + i * 0.4) : 0, 0.3, 1.4 + i * 0.25);
        if (!side) break;
      }
    },
    hide() { group.visible = false; for (const q of solid) q.o.x = 1e6; },
  };
}
