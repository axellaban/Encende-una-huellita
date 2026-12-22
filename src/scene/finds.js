// Las cositas que tu mascota encuentra paseando y te trae en la boca: catálogo (qué puede aparecer según dónde estén) y
// un modelito de cada una. Lo que ya te trajo se guarda en el dispositivo (main.js, `huellita.cositas`).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heartGeometry } from './gifts3d.js';

// `w`: cuánto pesa en el sorteo según el momento (c: { winter, region, water, night, garden, village }). 0 = acá no hay.
export const FINDS = [
  { id: 'pina', ic: '🌲', n: 'Una piña de pino', line: 'La eligió entre todas las del bosque.', w: (c) => (c.region === 'bosque' ? 4 : 1.5) },
  { id: 'bellota', ic: '🌰', n: 'Una bellota', line: 'La tenía escondida para vos.', w: () => 1.5 },
  { id: 'pluma', ic: '🪶', n: 'Una pluma de luz', line: 'Se le cayó a un pájaro que iba muy alto.', w: (c) => (c.region === 'cordillera' ? 3 : 1) },
  { id: 'caracol', ic: '🐚', n: 'Un caracolito', line: 'Si lo acercás al oído, se oye el río.', w: (c) => (c.water ? 5 : 0) },
  { id: 'flor', ic: '🏵️', n: 'Un cempasúchil', line: 'Para que nunca pierdan el camino.', w: (c) => (c.garden ? 2.5 : 0.8) },
  { id: 'estrella', ic: '⭐', n: 'Una estrellita', line: 'Todavía está tibia.', w: (c) => (c.night ? 1.8 : 0) },
  { id: 'corazon', ic: '💗', n: 'Una piedrita con forma de corazón', line: 'Vio miles de piedras y te trajo ésta.', w: (c) => (c.region === 'cordillera' || c.region === 'gigantes' ? 3 : 1) },
  { id: 'pelota', ic: '🎾', n: 'Su pelota de siempre', line: 'La estuvo cuidando todo este tiempo.', w: () => 0.8 },
  { id: 'cascabel', ic: '🔔', n: 'El cascabel de un reno', line: 'Alguien lo va a andar buscando.', w: (c) => (c.winter ? 1.5 : 0) },
  { id: 'miton', ic: '🧤', n: 'Un mitón perdido', line: 'Lo trajo por si tenías frío.', w: (c) => (c.winter ? (c.village ? 4 : 1) : 0) },
  { id: 'baston', ic: '🍬', n: 'Un bastón de caramelo', line: 'Apenas un poquito mordido.', w: (c) => (c.winter ? (c.village ? 3 : 1) : 0) },
  { id: 'cristal', ic: '❄️', n: 'Un cristal de hielo', line: 'No se derrite: está hecho de aurora.', w: (c) => (c.winter ? (c.region === 'aurora' || c.region === 'lago' ? 5 : 0.8) : 0) },
  { id: 'farolito', ic: '🏮', n: 'Un farolito chiquito', line: 'Lo trajo prendido, para alumbrarte.', w: (c) => (c.region === 'farolitos' ? 5 : 0.5) },
  { id: 'hoja', ic: '🍂', n: 'Una hoja dorada', line: 'La corrió por todo el jardín hasta alcanzarla.', w: (c) => (c.winter ? 0.3 : 2.5) },
];

// Qué encuentra: sorteo con pesos; lo que todavía no te trajo tiene más chances.
export function pickFind(ctx, have = {}, rnd = Math.random) {
  const list = FINDS.map((f) => [f, Math.max(0, f.w(ctx)) * (have[f.id] ? 0.35 : 1.6)]);
  let r = rnd() * list.reduce((s, [, w]) => s + w, 0);
  for (const [f, w] of list) { r -= w; if (w > 0 && r <= 0) return f; }
  return FINDS[0];
}

const C = new THREE.Color();
// Una pieza con color por vértice (`k` > 1: brilla).
function P(geo, color, { k = 1, s, r, p } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (s) g.scale(...s);
  if (r) { g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); }
  if (p) g.translate(...p);
  C.set(color);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = C.r * k; a[i + 1] = C.g * k; a[i + 2] = C.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const sph = (r) => new THREE.SphereGeometry(r, 12, 9);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const line = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 16, r, 6);
const blade = (len, wide) => {
  // Una lámina en punta (hojas, plumas, pétalos): un rombo con comba.
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, wide, len * 0.45, 0.02, 0, len * 0.5, 0.05, 0, 0, 0, 0, len * 0.5, 0.05, -wide, len * 0.45, 0.02, wide, len * 0.45, 0.02, 0, len, -0.02, 0, len * 0.5, 0.05, 0, len * 0.5, 0.05, 0, len, -0.02, -wide, len * 0.45, 0.02], 3));
  g.computeVertexNormals();
  return g;
};
const star = (n, r0, r1, d) => {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2; const r = i % 2 ? r1 : r0; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.5, bevelSize: d * 0.4, bevelSegments: 1 });
  g.translate(0, 0, -d / 2);
  return g;
};

// Todo en una caja de más o menos 1 de lado, centrada.
const MODELS = {
  pina: () => {
    const out = [P(sph(0.3), '#4a2c18', { s: [0.8, 1.25, 0.8] })];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) {
      const t = j / 6;
      const R = 0.31 * Math.sin((0.16 + t * 0.78) * Math.PI);
      const a = (i + (j % 2) / 2) * (Math.PI / 4);
      out.push(P(sph(0.085), j % 2 ? '#7a4a26' : '#8d5830', { s: [1, 0.5, 0.75], p: [Math.sin(a) * R, 0.36 - t * 0.74, Math.cos(a) * R] }));
    }
    return out;
  },
  bellota: () => [P(sph(0.26), '#b9762f', { s: [1, 1.3, 1], p: [0, -0.08, 0] }), P(sph(0.29), '#5b3a1e', { s: [1, 0.62, 1], p: [0, 0.2, 0] }), P(cyl(0.03, 0.045, 0.2), '#4a2c18', { p: [0, 0.44, 0] })],
  pluma: () => {
    const out = [P(line([[0, -0.5, 0], [0.03, 0, 0.03], [0.1, 0.5, 0]], 0.014), '#fff3d8', { k: 1.4 })];
    for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const t = i / 10; out.push(P(blade(0.26 * (1 - Math.abs(t - 0.45) * 0.9), 0.05), i % 3 ? '#cfe2ff' : '#ffe2a8', { k: 1.25, r: [0, 0, s * -0.85], p: [0.02 + t * 0.07, -0.28 + t * 0.72, 0.02] })); }
    return out;
  },
  caracol: () => {
    const out = [];
    for (let i = 0; i < 26; i++) { const t = i / 25; const a = t * Math.PI * 4.6; const R = 0.03 + 0.27 * t; out.push(P(sph(0.05 + 0.15 * t), i % 3 === 0 ? '#d98d6a' : '#f6dcc2', { p: [Math.cos(a) * R, Math.sin(a) * R, 0.22 * (1 - t)] })); }
    return out;
  },
  flor: () => {
    const out = [P(cyl(0.022, 0.028, 0.5), '#3f7a35', { p: [0, -0.3, 0] })];
    for (let v = 0; v < 4; v++) for (let i = 0; i < 12 - v * 2; i++) out.push(P(blade(0.36 - v * 0.07, 0.085), ['#ff8a1c', '#ff9d2a', '#ffb03a', '#ff7a12'][v], { r: [0.35 + (3 - v) * 0.27, 0, 0], p: [0, 0, 0] }).rotateY((i / (12 - v * 2)) * Math.PI * 2 + v * 0.3));
    return out;
  },
  estrella: () => [P(star(5, 0.48, 0.22, 0.12), '#ffd873', { k: 1.9 })],
  corazon: () => [P(heartGeometry(), '#c98d96', { s: [0.8, 0.8, 1.1] })],
  pelota: () => [P(sph(0.38), '#c9e04a', { k: 1.1 }), P(new THREE.TorusGeometry(0.382, 0.022, 6, 28), '#f7f7ea', { r: [0.6, 0, 0] })],
  cascabel: () => [P(sph(0.34), '#e8b33c', { k: 1.15 }), P(new THREE.TorusGeometry(0.345, 0.03, 6, 24), '#b9801e', { r: [Math.PI / 2, 0, 0] }), P(new THREE.BoxGeometry(0.5, 0.05, 0.1), '#2a1808', { p: [0, -0.3, 0] }), P(new THREE.TorusGeometry(0.09, 0.025, 6, 14), '#d4202f', { p: [0, 0.42, 0] })],
  miton: () => [P(sph(0.27), '#d4202f', { s: [1, 1.25, 0.55], p: [0, 0.1, 0] }), P(sph(0.12), '#d4202f', { s: [1, 1.5, 0.8], r: [0, 0, 0.7], p: [-0.28, 0, 0] }), P(cyl(0.24, 0.24, 0.17, 14), '#f7f1e6', { s: [1, 1, 0.7], p: [0, -0.28, 0] }), P(heartGeometry(), '#f7f1e6', { s: [0.2, 0.2, 0.2], p: [0, 0.12, 0.15] })],
  baston: () => {
    const c = new THREE.CatmullRomCurve3([[0.12, -0.5, 0], [0.12, 0.1, 0], [0.1, 0.36, 0], [-0.08, 0.46, 0], [-0.24, 0.32, 0], [-0.25, 0.2, 0]].map((q) => new THREE.Vector3(...q)));
    return Array.from({ length: 22 }, (_, i) => P(sph(0.075), i % 4 < 2 ? '#e2293a' : '#fff6ee', { s: [1, 0.9, 1], p: c.getPointAt(i / 21).toArray() }));
  },
  cristal: () => [0, 1, 2].flatMap((i) => [P(cyl(0.03, 0.03, 0.95, 6), '#bfeaff', { k: 1.35, r: [0, 0, (i * Math.PI) / 3] }), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => P(cyl(0.02, 0.02, 0.24, 5), '#d8c8ff', { k: 1.3, r: [0, 0, q * 0.9], p: [q * 0.09, s * 0.32, 0] }).rotateZ((i * Math.PI) / 3)))]),
  farolito: () => [P(cyl(0.24, 0.24, 0.42, 8), '#ffb45a', { k: 1.9 }), P(new THREE.ConeGeometry(0.34, 0.22, 8), '#a32230', { p: [0, 0.32, 0] }), P(cyl(0.28, 0.28, 0.06, 8), '#a32230', { p: [0, -0.24, 0] }), P(new THREE.TorusGeometry(0.1, 0.018, 6, 14), '#e8b33c', { p: [0, 0.5, 0] })],
  hoja: () => [...[-1.25, -0.62, 0, 0.62, 1.25].map((a, i) => P(blade([0.5, 0.72, 0.86, 0.72, 0.5][i], 0.17), i % 2 ? '#e2a02c' : '#f0b83e', { r: [0, 0, a], p: [0, -0.32, i * 0.004] })), P(cyl(0.014, 0.02, 0.3, 5), '#8a5a1e', { p: [0, -0.45, 0] })],
};

let mat = null;
const geos = new Map();
export function findMesh(id) {
  mat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#1c1520' });
  if (!geos.has(id)) {
    const g = mergeGeometries((MODELS[id] || MODELS.corazon)().map((x) => { const y = x.clone(); for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'color'].includes(k)) y.deleteAttribute(k); return y; }));
    g.computeBoundingSphere();
    geos.set(id, g);
  }
  const m = new THREE.Mesh(geos.get(id), mat);
  m.userData.noSnow = true;
  return m;
}
