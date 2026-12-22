// Las paredes del salón, pintadas a mano: revoque a la cal con pinceladas, y arriba una guarda de papel picado con una
// enredadera de cempasúchil; más abajo, motivos sueltos (huellitas, copos, corazones) como hechos con esténcil gastado.
// Cada tramo de pared es una baldosa (2,4 x 3,1 m) que empalma con la de al lado. Dibujo propio, sin imágenes.
import * as THREE from 'three';
import { releaseAfterUpload } from './release.js';

const TAU = Math.PI * 2;
function rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const cache = new Map();
export function muralTexture(color, seed = 1) {
  const key = `${color}:${seed}`;
  if (cache.has(key)) return cache.get(key);
  const W = 512;
  const H = 640;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const r = rnd(seed * 7919 + 13);
  const base = new THREE.Color(color);
  const shade = (k, a = 1) => { const q = base.clone(); if (k > 0) q.lerp(new THREE.Color('#ffe9c4'), k); else q.lerp(new THREE.Color('#1c0a10'), -k); const [x, y, z] = q.getHexString().match(/../g).map((h) => parseInt(h, 16)); return `rgba(${x},${y},${z},${a})`; };
  const cream = 'rgba(250,234,205,';
  const wrap = (x, fn) => { for (const d of [-W, 0, W]) { g.save(); g.translate(x + d, 0); fn(); g.restore(); } };
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  // Manchas grandes de la cal y pinceladas cruzadas.
  for (let i = 0; i < 46; i++) {
    const x = r() * W; const y = r() * H; const R = 50 + r() * 120; const k = (r() - 0.45) * 0.5;
    wrap(x, () => { const q = g.createRadialGradient(0, y, 0, 0, y, R); q.addColorStop(0, shade(k, 0.3)); q.addColorStop(1, shade(k, 0)); g.fillStyle = q; g.fillRect(-R, y - R, R * 2, R * 2); });
  }
  g.lineCap = 'round';
  for (let i = 0; i < 620; i++) {
    const x = r() * W; const y = r() * H; const a = (r() - 0.5) * 1.6 + (r() < 0.5 ? 0 : 1.57); const L = 14 + r() * 40;
    const k = r() < 0.55 ? 0.35 : -0.3; const lw = 3 + r() * 9; const al = 0.05 + r() * 0.08;
    wrap(x, () => { g.strokeStyle = shade(k, al); g.lineWidth = lw; g.beginPath(); g.moveTo(-Math.cos(a) * L, y - Math.sin(a) * L); g.quadraticCurveTo(4, y + 5, Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); });
  }
  // Motivos sueltos, en tresbolillo.
  const paw = () => { g.beginPath(); g.ellipse(0, 5, 9, 7.5, 0, 0, TAU); g.fill(); for (const [x, y] of [[-10, -4], [-4, -10], [4, -10], [10, -4]]) { g.beginPath(); g.ellipse(x, y, 3.6, 4.8, x * 0.04, 0, TAU); g.fill(); } };
  const flake = () => { g.lineWidth = 2.4; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.moveTo(-9, -4); g.lineTo(-6, 0); g.lineTo(-9, 4); g.moveTo(9, -4); g.lineTo(6, 0); g.lineTo(9, 4); g.stroke(); } };
  const heart = () => { g.beginPath(); g.moveTo(0, 10); g.bezierCurveTo(-17, -2, -9, -14, 0, -6); g.bezierCurveTo(9, -14, 17, -2, 0, 10); g.fill(); };
  let n = seed;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
    const x = (i + (j % 2 ? 0.5 : 0) + 0.25) * (W / 4); const y = 226 + j * 88;
    const al = 0.34 + r() * 0.16; const rot = (r() - 0.5) * 0.5; const f = [paw, flake, heart][n++ % 3];
    wrap(x, () => { g.translate(0, y); g.rotate(rot); g.fillStyle = g.strokeStyle = `${cream}${al})`; f(); });
  }
  // Guarda de arriba: banda, papel picado y la enredadera.
  const band = 104;
  g.fillStyle = shade(-0.42, 0.55);
  g.fillRect(0, 0, W, band);
  const n2 = 8;
  for (let i = 0; i < n2; i++) {
    const s = W / n2; const x = i * s;
    g.fillStyle = shade(-0.42, 0.55);
    g.beginPath(); g.moveTo(x, band - 0.5); g.quadraticCurveTo(x + s / 2, band + 50, x + s, band - 0.5); g.fill();
    g.fillStyle = shade(0.05, 0.95);
    g.save(); g.translate(x + s / 2, band + 8); g.scale(0.62, 0.62); (i % 2 ? heart : paw)(); g.restore();
    g.strokeStyle = 'rgba(236,184,92,0.75)'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x, band); g.quadraticCurveTo(x + s / 2, band + 51, x + s, band); g.stroke();
  }
  const vy = (x) => 54 + Math.sin((x / W) * TAU * 2) * 17;
  g.strokeStyle = '#4f7f4a'; g.lineWidth = 5;
  g.beginPath(); for (let x = -4; x <= W + 4; x += 6) g.lineTo(x, vy(x)); g.stroke();
  for (let i = 0; i < 24; i++) {
    const x = (i + 0.5) * (W / 24); const up = i % 2 ? 1 : -1;
    wrap(x, () => { g.translate(0, vy(x) + up * 9); g.rotate(up * 0.7 + 0.5); g.fillStyle = i % 3 ? '#5c9355' : '#7fae62'; g.beginPath(); g.ellipse(0, 0, 13, 5.4, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(20,50,20,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); });
  }
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * (W / 8); const y = 54 + (i % 2 ? 20 : -18); const R = i % 2 ? 15 : 19; const pal = i % 4 === 1 ? ['#a3283c', '#d4495a', '#ffcf7a'] : ['#c85a12', '#f0952a', '#ffd676'];
    wrap(x, () => { g.translate(0, y); for (const [k, m, f] of [[1, 12, pal[0]], [0.74, 10, pal[1]], [0.44, 7, pal[2]]]) for (let p = 0; p < m; p++) { const a = (p / m) * TAU + k * 2; g.fillStyle = f; g.beginPath(); g.ellipse(Math.cos(a) * R * k * 0.72, Math.sin(a) * R * k * 0.72, R * 0.36, R * 0.24, a, 0, TAU); g.fill(); } });
  }
  // Pintura gastada: motitas claras y el borde de abajo más sucio.
  for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.6 ? shade(0.5, 0.05 + r() * 0.12) : shade(-0.5, 0.05 + r() * 0.1); g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 2, 0, TAU); g.fill(); }
  const low = g.createLinearGradient(0, H * 0.7, 0, H); low.addColorStop(0, shade(-0.6, 0)); low.addColorStop(1, shade(-0.6, 0.35)); g.fillStyle = low; g.fillRect(0, H * 0.7, W, H * 0.3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  releaseAfterUpload(t);
  cache.set(key, t);
  return t;
}

// El fondo de cada casillero de las vitrinas: crema con la luz que cae de arriba y los rincones en penumbra.
let alcove = null;
export function alcoveTexture() {
  if (alcove) return alcove;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, '#f3d9ab'); l.addColorStop(0.5, '#d9b888'); l.addColorStop(1, '#a5835c');
  g.fillStyle = l; g.fillRect(0, 0, 64, 64);
  const q = g.createRadialGradient(32, 20, 8, 32, 30, 46); q.addColorStop(0, 'rgba(255,236,196,0.5)'); q.addColorStop(0.6, 'rgba(255,220,170,0)'); q.addColorStop(1, 'rgba(60,30,14,0.55)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  alcove = new THREE.CanvasTexture(c);
  alcove.colorSpace = THREE.SRGBColorSpace;
  return alcove;
}

// El mantel de la ofrenda: lino con guarda bordada en el borde de abajo (la textura mide 0,7 m y se repite a lo largo).
let linen = null;
export function linenTexture() {
  if (linen) return linen;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#f7ead2'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 3) { g.fillStyle = `rgba(150,110,70,${0.05 + 0.05 * ((i * 7) % 5) / 5})`; g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); }
  g.fillStyle = '#b3283a'; g.fillRect(0, S - 12, S, 6); g.fillStyle = '#e2a63c'; g.fillRect(0, S - 74, S, 3);
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * (S / 4);
    g.fillStyle = '#3f7d4b'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 20, S - 38, 10, 4, s * 0.5, 0, TAU); g.fill(); }
    for (let p = 0; p < 9; p++) { const a = (p / 9) * TAU; g.fillStyle = p % 2 ? '#e87a1c' : '#f3a730'; g.beginPath(); g.arc(x + Math.cos(a) * 9, S - 40 + Math.sin(a) * 9, 5, 0, TAU); g.fill(); }
    g.fillStyle = '#ffd77a'; g.beginPath(); g.arc(x, S - 40, 5, 0, TAU); g.fill();
  }
  linen = new THREE.CanvasTexture(c);
  linen.colorSpace = THREE.SRGBColorSpace;
  linen.wrapS = linen.wrapT = THREE.RepeatWrapping;
  linen.repeat.set(1 / 0.7, 1 / 0.7);
  linen.anisotropy = 4;
  releaseAfterUpload(linen);
  return linen;
}
