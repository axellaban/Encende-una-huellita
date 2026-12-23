// Los pilares del arco de entrada: zócalo de piedra con musgo, fuste encalado en rosa mexicano con un tablero pintado a mano
// (una enredadera de cempasúchil que sube), molduras crema y una cupulita de barro con su bolita dorada.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rand } from './world.js';
import { releaseAfterUpload } from './release.js';

// Un cuadrado de esquinas redondeadas que sube siguiendo un perfil [medio ancho, alto, v del dibujo].
function squareLathe(profile, round = 0.24) {
  const K = 4; // puntos por esquina
  const ring = [];
  for (let q = 0; q < 4; q++) {
    for (let i = 0; i <= K; i++) {
      const a = -Math.PI / 4 + q * (Math.PI / 2) + (-0.5 + i / K) * (Math.PI / 2) * 0.999;
      // Esquina: centro corrido + arco. Entre esquina y esquina queda la cara plana.
      const cx = Math.sign(Math.sin(a)) * (1 - round);
      const cz = Math.sign(Math.cos(a)) * (1 - round);
      const b = q * (Math.PI / 2) - Math.PI / 2 + (i / K) * (Math.PI / 2);
      ring.push([cx + Math.sin(b) * round, cz + Math.cos(b) * round, Math.sin(b), Math.cos(b)]);
    }
  }
  const W = ring.length + 1;
  const pos = [];
  const uv = [];
  const idx = [];
  profile.forEach(([w, y, v]) => {
    for (let i = 0; i < W; i++) {
      const [x, z] = ring[i % ring.length];
      pos.push(x * w, y, z * w);
      // El dibujo va una vez por cara.
      const face = Math.abs(x) >= Math.abs(z) ? (x > 0 ? -z : z) : z > 0 ? x : -x;
      uv.push(face * 0.5 + 0.5, v);
    }
  });
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i;
    idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Filos entre tramos del perfil, liso alrededor de cada esquina.
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

let tex = null;
function paint() {
  if (tex) return tex;
  const W = 256;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const r = rand(733);
  g.fillStyle = '#c01f6c';
  g.fillRect(0, 0, W, H);
  // La cal: manchones más claros y más gastados, y un poco de humedad abajo.
  for (let i = 0; i < 420; i++) {
    const s = 8 + r() * 46;
    g.fillStyle = r() < 0.5 ? `rgba(236,92,152,${0.03 + r() * 0.05})` : `rgba(110,8,58,${0.03 + r() * 0.06})`;
    g.beginPath(); g.ellipse(r() * W, r() * H, s, s * (0.5 + r()), r() * 3, 0, 7); g.fill();
  }
  const wet = g.createLinearGradient(0, H, 0, H * 0.72);
  wet.addColorStop(0, 'rgba(58,18,42,0.6)');
  wet.addColorStop(1, 'rgba(58,18,42,0)');
  g.fillStyle = wet;
  g.fillRect(0, H * 0.7, W, H * 0.3);
  // El tablero: filete doble dorado con las esquinas mordidas.
  const frame = (m, col, w) => {
    const k = 26;
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(m + k, m); g.lineTo(W - m - k, m); g.quadraticCurveTo(W - m - k, m + k, W - m, m + k);
    g.lineTo(W - m, H - m - k); g.quadraticCurveTo(W - m - k, H - m - k, W - m - k, H - m);
    g.lineTo(m + k, H - m); g.quadraticCurveTo(m + k, H - m - k, m, H - m - k);
    g.lineTo(m, m + k); g.quadraticCurveTo(m + k, m + k, m + k, m);
    g.stroke();
  };
  frame(26, '#f3c04a', 6);
  frame(38, 'rgba(255,236,196,0.75)', 2.5);
  // La enredadera: un tallo que ondula y, a cada lado, hojas y flores.
  const X = (t) => W / 2 + Math.sin(t * Math.PI * 5) * 34;
  const Y = (t) => H - 66 - t * (H - 132);
  g.strokeStyle = '#1f6a4e';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 80; i++) g[i ? 'lineTo' : 'moveTo'](X(i / 80), Y(i / 80));
  g.stroke();
  const leaf = (x, y, a, s, col) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.55, -s * 0.35, s * 0.5, -s * 0.9, 0, -s * 1.25); g.bezierCurveTo(-s * 0.5, -s * 0.9, -s * 0.55, -s * 0.35, 0, 0); g.fill();
    g.strokeStyle = 'rgba(214,240,196,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -2); g.lineTo(0, -s); g.stroke();
    g.restore();
  };
  const flower = (x, y, s, cols) => {
    cols.forEach((col, k) => {
      const R = s * (1 - k * 0.27);
      const n = 11 - k * 2;
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + k * 0.4;
        g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.44, R * 0.3, a, 0, 7); g.fill();
      }
    });
    g.fillStyle = '#7a2408';
    g.beginPath(); g.arc(x, y, s * 0.13, 0, 7); g.fill();
  };
  for (let i = 0; i < 16; i++) {
    const t = (i + 0.5) / 16;
    const s = i % 2 ? 1 : -1;
    leaf(X(t), Y(t), s * (1.0 + r() * 0.3), 34 + r() * 10, i % 3 ? '#2f8a5c' : '#58b06a');
    if (i % 2 === 0) leaf(X(t), Y(t) + 14, -s * (1.4 + r() * 0.3), 22, '#3f9c68');
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.35) / 6;
    const s = i % 2 ? 1 : -1;
    flower(X(t) + s * 40, Y(t) - 8, 34, i % 3 === 1 ? ['#fff0dc', '#ffd9a8', '#ffc25a'] : ['#f07a12', '#ff9d1e', '#ffc646']);
  }
  for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#ffe7bd' : '#ffc646'; g.beginPath(); g.arc(X(i / 26) + (r() < 0.5 ? -1 : 1) * (18 + r() * 40), Y(i / 26), 3.2, 0, 7); g.fill(); }
  // Rayitas del pincel.
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,190,220' : '70,0,36'},0.05)`; g.fillRect(r() * W, r() * H, 1 + r(), 8 + r() * 30); }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return releaseAfterUpload(tex);
}

// Un pilar de `h` metros. Devuelve un grupo con tres dibujos (los materiales se comparten entre los dos pilares).
let mats = null;
let geos = null;
export function gatePillar(h, stone) {
  mats ??= {
    paint: new THREE.MeshLambertMaterial({ map: paint() }),
    trim: new THREE.MeshLambertMaterial({ vertexColors: true }),
  };
  if (!geos) {
    const col = (g, hex) => {
      const c = new THREE.Color(hex);
      const a = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      g.deleteAttribute('uv');
      return g;
    };
    const top = h - 0.34;
    const base = squareLathe([[0.47, -0.1, 0], [0.47, 0.2, 0], [0.44, 0.25, 0], [0.4, 0.27, 0], [0.4, 0.5, 0], [0.37, 0.56, 0], [0.29, 0.6, 0]], 0.16);
    base.deleteAttribute('uv');
    // El tablero está hundido: el fuste tiene un marco y el dibujo va adentro.
    const shaft = squareLathe([[0.31, 0.56, 0], [0.31, 0.68, 0.02], [0.285, 0.71, 0.03], [0.275, 2.0, 0.5], [0.285, top - 0.15, 0.97], [0.31, top - 0.12, 0.98], [0.31, top, 1]], 0.14);
    const mold = col(squareLathe([[0.31, top - 0.02, 0], [0.36, top + 0.02, 0], [0.36, top + 0.07, 0], [0.33, top + 0.1, 0], [0.33, top + 0.17, 0], [0.42, top + 0.25, 0], [0.42, top + 0.33, 0], [0.4, top + 0.35, 0]], 0.14), '#ecdcbc');
    const dome = col(squareLathe([[0.41, top + 0.34, 0], [0.4, top + 0.4, 0], [0.35, top + 0.52, 0], [0.26, top + 0.64, 0], [0.14, top + 0.73, 0], [0.07, top + 0.77, 0], [0.05, top + 0.82, 0]], 0.3), '#b04a26');
    const band = col(squareLathe([[0.425, top + 0.335, 0], [0.43, top + 0.36, 0], [0.415, top + 0.385, 0]], 0.2), '#2c7fa8');
    const ball = col(new THREE.SphereGeometry(0.085, 14, 10).translate(0, top + 0.88, 0).toNonIndexed(), '#f0b63c');
    geos = { base, shaft, top: mergeGeometries([mold, dome, band, ball]) };
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geos.base, stone), new THREE.Mesh(geos.shaft, mats.paint), new THREE.Mesh(geos.top, mats.trim));
  return g;
}
