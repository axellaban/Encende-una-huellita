// Estética de Día de Muertos (tradición mexicana): papel picado, cempasúchil, ofrenda escalonada,
// calaveritas de azúcar, pan de muerto, veladoras, camino de pétalos y un pueblito iluminado.
// Todo dibujado/generado acá, sin modelos ni imágenes de terceros.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { releaseAfterUpload } from './release.js';
import { peek } from './peek.js';
import { surfaceCanvas, surfaceTexture } from './textures.js';
import { uTime, WIND_GLSL } from './world.js'; // (se usan recién al armar: world.js también importa este archivo)

export const PALETTE = {
  cempasuchil: '#ff9a1f',
  naranja: '#ff7a1a',
  amarillo: '#ffcf3a',
  rosa: '#e4167c',
  morado: '#7b2cbf',
  turquesa: '#14b3b0',
  verde: '#2bb673',
  azul: '#2f6fd6',
  crema: '#fbefd9',
};
export const PICADO_COLORS = [PALETTE.rosa, PALETTE.naranja, PALETTE.morado, PALETTE.verde, PALETTE.turquesa, PALETTE.amarillo, PALETTE.azul];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
// `release`: en el celular se suelta el lienzo una vez subida (release.js). Nunca para las que se clonan
// (talavera) o se vuelven a leer en 2D.
function tex(c, repeat, release = false) {
  const t = new THREE.CanvasTexture(c);
  if (release) releaseAfterUpload(t);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// ---------- texturas ----------
const picadoCache = new Map();
// Papel picado: banderita de papel con UN recorte grande y limpio en el medio (flor, huellita,
// calaverita o corazón), una fila de agujeritos arriba y flecos abajo. Antes tenía muchos recortes
// chiquitos que de lejos se mezclaban y no se entendía el dibujo.
// Ésta es la de color, para las tarjetas en 2D; el 3D usa `picadoSheet`: los cuatro dibujos en blanco en una sola hoja,
// teñida por banderita (eran 28 texturas, una por color: ~46 MB de memoria gráfica que el iPhone no tenía).
export function papelPicadoTexture(color, variant = 0) {
  const k = `${color}:${variant % 4}`;
  if (picadoCache.has(k)) return picadoCache.get(k);
  const t = tex(drawPicado(color, variant));
  picadoCache.set(k, t);
  return t;
}
function drawPicado(color, variant) {
  const [c, g] = canvas(512, 600);
  g.scale(2, 2); // se dibuja en 256x300 con el doble de resolución (bordes nítidos)
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 300);
  g.globalCompositeOperation = 'destination-out';
  // Flecos de abajo.
  for (let x = 0; x < 256; x += 21.33) {
    g.beginPath();
    g.moveTo(x, 300);
    g.lineTo(x + 10.66, 270);
    g.lineTo(x + 21.33, 300);
    g.fill();
  }
  // Fila de agujeritos arriba (donde se dobla sobre el hilo) y una guarda de rombitos abajo.
  for (let x = 20; x < 250; x += 27) { g.beginPath(); g.arc(x, 20, 5, 0, Math.PI * 2); g.fill(); }
  for (let x = 24; x < 240; x += 26) { g.beginPath(); g.moveTo(x, 246); g.lineTo(x + 7, 254); g.lineTo(x, 262); g.lineTo(x - 7, 254); g.fill(); }
  const v = variant % 4;
  g.save();
  g.translate(128, 140);
  if (v === 0) {
    // Flor: 6 pétalos separados por puentes de papel y el centro de papel con un agujero.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      g.beginPath();
      g.ellipse(Math.cos(a) * 52, Math.sin(a) * 52, 30, 17, a, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2); g.fill();
  } else if (v === 1) {
    // Huellita: almohadilla grande y cuatro deditos, con papel entre medio.
    g.beginPath();
    g.moveTo(0, -4);
    g.bezierCurveTo(34, -8, 56, 30, 40, 52);
    g.bezierCurveTo(26, 70, -26, 70, -40, 52);
    g.bezierCurveTo(-56, 30, -34, -8, 0, -4);
    g.fill();
    for (const [dx, dy, rot] of [[-62, -24, -0.45], [-24, -64, -0.15], [24, -64, 0.15], [62, -24, 0.45]]) {
      g.beginPath(); g.ellipse(dx, dy, 17, 23, rot, 0, Math.PI * 2); g.fill();
    }
  } else if (v === 2) {
    // Calaverita: la cabeza recortada y los ojos, la nariz y los dientes de papel.
    g.beginPath(); g.arc(0, -10, 66, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.roundRect?.(-34, 40, 68, 34, 10); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = color;
    g.beginPath(); g.arc(-25, -14, 19, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(25, -14, 19, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(0, 6); g.lineTo(-10, 26); g.lineTo(10, 26); g.closePath(); g.fill();
    for (let i = -2; i <= 2; i++) g.fillRect(i * 13 - 2.5, 40, 5, 34);
    g.fillRect(-36, 54, 72, 5);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(-25, -14, 7, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(25, -14, 7, 0, Math.PI * 2); g.fill();
  } else {
    // Corazón grande con un corazoncito de papel adentro.
    const heart = (s) => {
      g.beginPath();
      g.moveTo(0, 70 * s);
      g.bezierCurveTo(-100 * s, 0, -46 * s, -86 * s, 0, -34 * s);
      g.bezierCurveTo(46 * s, -86 * s, 100 * s, 0, 0, 70 * s);
      g.fill();
    };
    heart(1);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = color;
    heart(0.42);
  }
  g.restore();
  g.globalCompositeOperation = 'source-over';
  return c;
}

let talaTex;
// Azulejo de talavera poblana en alta definición.
export function talaveraTexture() {
  if (talaTex) return talaTex;
  const [c, g] = surfaceCanvas('tile', 256, 256);
  g.fillStyle = '#faf3e4';
  g.fillRect(0, 0, 256, 256);
  // Borde azul cobalto doble con guarda punteada.
  g.strokeStyle = '#1b4a9c';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 248, 248);
  g.lineWidth = 2.5;
  g.strokeRect(16, 16, 224, 224);
  // Pétalos diagonales y axiales estilo cerámica artesanal.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const diag = i % 2 === 1;
    g.fillStyle = diag ? '#1b4a9c' : '#2a64c2';
    g.beginPath();
    g.ellipse(128 + Math.cos(a) * (diag ? 54 : 42), 128 + Math.sin(a) * (diag ? 54 : 42), diag ? 34 : 24, diag ? 15 : 11, a, 0, Math.PI * 2);
    g.fill();
  }
  // Centro dorado y terracota.
  g.fillStyle = '#d96b27';
  g.beginPath(); g.arc(128, 128, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f5be2b';
  g.beginPath(); g.arc(128, 128, 17, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#faf3e4';
  g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
  // Esquinas florales que se unen al repetir el azulejo.
  for (const [x, y] of [[16, 16], [240, 16], [16, 240], [240, 240]]) {
    g.fillStyle = '#f5be2b';
    g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1b4a9c';
    g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.fill();
  }
  talaTex = surfaceTexture(c, { repeat: [1, 1], surface: 'tile' });
  return talaTex;
}

const skullCache = new Map();
// Cara de calaverita de azúcar en alta definición (para visitantes y la ofrenda).
export function calaveraTexture(hue = 330) {
  const k = Math.round(hue / 30) * 30;
  if (skullCache.has(k)) return skullCache.get(k);
  const [c, g] = canvas(512, 512);
  const bg = g.createRadialGradient(256, 230, 30, 256, 256, 260);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(1, '#f4e6d0');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);
  const col = `hsl(${k} 78% 54%)`;
  const col2 = `hsl(${(k + 140) % 360} 72% 48%)`;
  // Ojos: coronas de pétalos festoneados con borde dorado y doble brillo en la pupila.
  for (const x of [176, 336]) {
    g.fillStyle = col;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 52, 220 + Math.sin(a) * 52, 21, 13, a, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#e6a832';
    g.lineWidth = 4;
    g.beginPath(); g.arc(x, 220, 43, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#231528';
    g.beginPath(); g.arc(x, 220, 39, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x - 12, 208, 10, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 11, 231, 4.5, 0, Math.PI * 2); g.fill();
  }
  // Nariz de corazón invertido.
  g.fillStyle = '#231528';
  g.beginPath();
  g.moveTo(256, 324);
  g.bezierCurveTo(224, 300, 232, 272, 256, 288);
  g.bezierCurveTo(280, 272, 288, 300, 256, 324);
  g.fill();
  // Sonrisa bordada con arabescos en las comisuras.
  g.strokeStyle = '#231528';
  g.lineWidth = 7.5;
  g.lineCap = 'round';
  g.beginPath(); g.arc(256, 320, 84, 0.24 * Math.PI, 0.76 * Math.PI); g.stroke();
  for (let i = -3; i <= 3; i++) {
    const a = Math.PI / 2 + i * 0.11;
    const x = 256 + Math.cos(a) * 84;
    const y = 320 + Math.sin(a) * 84;
    g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x, y + 14); g.stroke();
  }
  // Flor de cempasúchil y filigrana en la frente.
  g.fillStyle = col2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath(); g.arc(256 + Math.cos(a) * 24, 104 + Math.sin(a) * 24, 13, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = PALETTE.amarillo;
  g.beginPath(); g.arc(256, 104, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = col;
  for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(140 + i * 38, 392 + Math.sin(i) * 6, 7, 0, Math.PI * 2); g.fill(); }
  const t = tex(c, null, true);
  skullCache.set(k, t);
  return t;
}

const paintCache = new Map();
// Muro artesanal pintado con textura de estuco cálido, tablones y sombreado vertical.
export function paintedWallTexture(color) {
  if (paintCache.has(color)) return paintCache.get(color);
  const [c, g] = surfaceCanvas('paint', 512, 512);
  g.fillStyle = color;
  g.fillRect(0, 0, 512, 512);
  const shade = g.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, 'rgba(255,235,200,0.12)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(15,5,10,0.24)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(x, 0, 3, 512);
    g.fillStyle = 'rgba(255,240,215,0.08)';
    g.fillRect(x + 3, 0, 2, 512);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
      g.fillRect(x + 5 + Math.random() * 52, 0, 1.5 + Math.random() * 3, 512);
    }
  }
  for (let i = 0; i < 550; i++) {
    g.fillStyle = `rgba(255,240,220,${Math.random() * 0.055})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 18, 2.5);
  }
  const t = surfaceTexture(c, { release: true, surface: 'paint' });
  paintCache.set(color, t);
  return t;
}

// ---------- geometrías ----------
// Flor de cempasúchil: un pompón de pétalos en capas (los de afuera abiertos, los de adentro
// parados), oscuros en la base y claros en la punta. Antes era una bola facetada y de cerca parecía
// una piedra. Pocas caras (≈115): se usa por miles.
const MARIGOLD_LAYERS = [
  // [pétalos, largo, elevación (rad), radio de la base, altura de la base]
  [12, 0.88, 0.22, 0.18, -0.2],
  [11, 0.8, 0.6, 0.14, -0.06],
  [9, 0.66, 0.98, 0.09, 0.08],
  [6, 0.46, 1.35, 0.03, 0.22],
];
// Ultra: seis vueltas de pétalos con la punta dentada y colores que van del rojizo del centro al dorado del borde.
let ultraFlowers = false;
export function setUltraFlowers(v) { ultraFlowers = !!v; }
const MARIGOLD_LAYERS_HD = [
  [12, 0.92, 0.18, 0.2, -0.22],
  [10, 0.8, 0.55, 0.14, -0.08],
  [7, 0.64, 0.95, 0.08, 0.06],
  [4, 0.42, 1.35, 0.03, 0.2],
];
function marigoldGeometryHD(r, color, rnd) {
  const pos = [];
  const col = [];
  const base = new THREE.Color(color);
  const push = (p, k) => {
    pos.push(p[0], p[1], p[2]);
    // El centro se enrojece y se oscurece; el borde se aclara y se calienta.
    const warm = Math.min(1, k * k);
    col.push(base.r * k, base.g * k * (0.72 + 0.28 * warm), base.b * k * (0.45 + 0.55 * warm));
  };
  for (const [n, len, elev, b0, y0] of MARIGOLD_LAYERS_HD) {
    const off = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
      const e = elev + (rnd() - 0.5) * 0.3;
      const L = r * len * (0.85 + rnd() * 0.3);
      const w = L * 0.74;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const dx = ca * Math.cos(e);
      const dy = Math.sin(e);
      const dz = sa * Math.cos(e);
      const ox = ca * r * b0;
      const oy = r * y0;
      const oz = sa * r * b0;
      const P = (t, s, curl = 0) => [ox + dx * L * t - sa * w * s, oy + dy * L * t - curl * r, oz + dz * L * t + ca * w * s];
      const j = 0.92 + rnd() * 0.16;
      const bl = P(0, -0.16);
      const br = P(0, 0.16);
      const ml = P(0.55, -0.55, -0.03);
      const mr = P(0.55, 0.55, -0.03);
      const tl = P(0.97, -0.26 + (rnd() - 0.5) * 0.12, 0.07);
      const tr = P(0.97, 0.26 + (rnd() - 0.5) * 0.12, 0.07);
      const kb = 0.34 * j;
      const km = 0.86 * j;
      const kt = 1.14 * j;
      push(bl, kb); push(br, kb); push(mr, km);
      push(bl, kb); push(mr, km); push(ml, km);
      push(ml, km); push(mr, km); push(tr, kt);
      push(ml, km); push(tr, kt); push(tl, kt);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // Normales suaves: la de la cara mezclada con la que sale del centro de la flor (si no, cada pétalo es un plano duro).
  const nn = g.attributes.normal;
  const pp = g.attributes.position;
  const v = new THREE.Vector3();
  const f = new THREE.Vector3();
  for (let i = 0; i < nn.count; i++) {
    v.set(pp.getX(i), pp.getY(i) + r * 0.25, pp.getZ(i)).normalize();
    f.set(nn.getX(i), nn.getY(i), nn.getZ(i));
    if (f.dot(v) < 0) f.negate();
    f.multiplyScalar(0.55).addScaledVector(v, 0.45).normalize();
    nn.setXYZ(i, f.x, f.y, f.z);
  }
  return g;
}

// `fine`: con pétalos curvos y normales suaves aunque no sea Ultra (una flor suelta que se mira de cerca).
export function marigoldGeometry(r = 0.1, color = PALETTE.cempasuchil, rnd = Math.random, fine = ultraFlowers) {
  if (fine) return marigoldGeometryHD(r, color, rnd);
  const pos = [];
  const col = [];
  const base = new THREE.Color(color);
  const push = (p, k) => {
    pos.push(p[0], p[1], p[2]);
    col.push(base.r * k, base.g * k, base.b * k);
  };
  for (const [n, len, elev, b0, y0] of MARIGOLD_LAYERS) {
    const off = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
      const e = elev + (rnd() - 0.5) * 0.35;
      const L = r * len * (0.85 + rnd() * 0.3);
      const w = L * 0.78;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const dx = ca * Math.cos(e);
      const dy = Math.sin(e);
      const dz = sa * Math.cos(e);
      const ox = ca * r * b0;
      const oy = r * y0;
      const oz = sa * r * b0;
      // Un punto del pétalo: t a lo largo, s de costado, curl hacia abajo (la punta rizada).
      const P = (t, s, curl = 0) => [ox + dx * L * t - sa * w * s, oy + dy * L * t - curl * r, oz + dz * L * t + ca * w * s];
      const bl = P(0, -0.2);
      const br = P(0, 0.2);
      const ml = P(0.6, -0.5, -0.04);
      const mr = P(0.6, 0.5, -0.04);
      const tip = P(1, (rnd() - 0.5) * 0.3, 0.06);
      const j = 0.9 + rnd() * 0.2;
      const kb = 0.4 * j;
      const km = 0.82 * j;
      const kt = 1.08 * j;
      push(bl, kb); push(br, kb); push(mr, km);
      push(bl, kb); push(mr, km); push(ml, km);
      push(ml, km); push(mr, km); push(tip, kt);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function marigoldMaterial(fine = ultraFlowers) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !fine, side: THREE.DoubleSide, emissive: '#752d00', emissiveIntensity: fine ? 0.5 : 0.62 });
  mat.userData.snowAmt = 0.1; // en Navidad el cempasúchil sigue naranja vivo: apenas una pizca de nieve
  if (fine) {
    // Terciopelo: de cerca, la luz que pasa por los pétalos por detrás se ve cálida y el borde brilla.
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float rimM = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
         float back = gl_FrontFacing ? 0.0 : 1.0;
         totalEmissiveRadiance += diffuseColor.rgb * (rimM * rimM * 0.55 + back * 0.22) + vec3(0.32, 0.12, 0.0) * back * diffuseColor.r;`,
      );
    };
    mat.customProgramCacheKey = () => 'marigold-velvet-u1';
    return mat;
  }
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rimM = 1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0);
       totalEmissiveRadiance += diffuseColor.rgb * (rimM * rimM * 0.45);`,
    );
  };
  mat.customProgramCacheKey = () => 'marigold-velvet-1';
  return mat;
}

// Muchas flores en un solo dibujo (para guirnaldas, arcos y macetas).
export function marigoldCluster(points, { r = 0.1, rnd = Math.random, colors = [PALETTE.cempasuchil, PALETTE.naranja, PALETTE.amarillo] } = {}) {
  const parts = points.map(([x, y, z, s = 1], i) => {
    const g = marigoldGeometry(r * s, colors[i % colors.length], rnd);
    g.translate(x, y, z);
    return g;
  });
  return new THREE.Mesh(mergeGeometries(parts), peek(marigoldMaterial()));
}

// Papel picado en 3D: una hoja con los cuatro dibujos (flor, huellita, calaverita y corazón) y un solo material blanco;
// el color, el dibujo y el vaivén van por banderita. Así todas las hileras que se arman juntas son UN dibujo.
let picadoAtlas = null;
function picadoSheet() {
  if (picadoAtlas) return picadoAtlas;
  const [c, g] = canvas(1024, 1200);
  for (let v = 0; v < 4; v++) g.drawImage(drawPicado('#ffffff', v), (v % 2) * 512, Math.floor(v / 2) * 600);
  picadoAtlas = releaseAfterUpload(tex(c));
  return picadoAtlas;
}
const picadoMats = new Map();
function picadoMaterial() {
  const k = ultraFlowers ? 'u' : '';
  if (!picadoMats.has(k)) {
    const mat = new THREE.MeshLambertMaterial({
      map: picadoSheet(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.4,
      forceSinglePass: true, // si no, three dibuja dos veces lo transparente de doble cara
    });
    mat.userData.snowAmt = 0.12;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      // aFlag: semilla, dibujo (0 a 3), cuánto se mece. La hoja cuelga del hilo y se curva: abajo se mueve más que arriba.
      sh.vertexShader = `uniform float uTime; attribute vec3 aFlag;\n${WIND_GLSL}${sh.vertexShader}`
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vMapUv = (vec2(mod(aFlag.y, 2.0), 1.0 - floor(aFlag.y * 0.5)) + uv * 0.996 + 0.002) * 0.5;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vec3 pkO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float pkG = windGust(pkO.xz, uTime) * aFlag.z;
          float pkDn = clamp(-position.y / 1.17, 0.0, 1.0);
          float pkS = sin(uTime * 1.1 + aFlag.x * 0.55) * 0.07 + sin(uTime * 2.3 + aFlag.x) * 0.015;
          float pkA = pkS * aFlag.z + pkG * 0.2 + (sin(uTime * 3.1 + aFlag.x * 1.7 - pkDn * 2.4) * 0.1 * pkG + pkG * 0.16) * pkDn;
          float pkB = sin(uTime * 0.8 + aFlag.x * 0.55) * 0.03 * aFlag.z;
          objectNormal = vec3(0.0, sin(pkA), cos(pkA));`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x - position.y * pkB, position.y * cos(pkA) + position.x * pkB, position.y * -sin(pkA));`);
      let f = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance *= vColor.rgb;`)
        // Papel, no lámpara: pegado a un farol, el blanco pasaba de 1 y el resplandor borraba el dibujo.
        .replace('#include <opaque_fragment>', `outgoingLight *= min(1.0, 0.9 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));
          #include <opaque_fragment>`);
      // Ultra: papel de china. Se ve la fibra, se transluce con la luz de atrás y los bordes recortados brillan un poquito.
      if (ultraFlowers) {
        f = f.replace('totalEmissiveRadiance *= vColor.rgb;', `totalEmissiveRadiance *= vColor.rgb;
           vec2 pf = gl_FragCoord.xy * 0.9;
           float fibre = 0.5 + 0.5 * sin(pf.x * 1.7 + sin(pf.y * 0.43) * 2.0) * sin(pf.y * 1.3 + sin(pf.x * 0.37) * 2.0);
           float back = gl_FrontFacing ? 0.0 : 1.0;
           totalEmissiveRadiance += diffuseColor.rgb * (0.16 * fibre + back * 0.55);
           diffuseColor.rgb *= 0.92 + 0.12 * fibre;`);
      }
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => `picado-hoja-2${k}`;
    peek(mat, { hang: true });
    picadoMats.set(k, mat);
  }
  return picadoMats.get(k);
}
// Su sombra, con el recorte de cada dibujo (sunshade.js).
let picadoShade = null;
function picadoSun() {
  if (picadoShade) return picadoShade;
  picadoShade = new THREE.MeshBasicMaterial({ map: picadoSheet(), alphaTest: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3, colorWrite: false, fog: false, toneMapped: false });
  picadoShade.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute vec3 aFlag;\n${sh.vertexShader}`.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(mod(aFlag.y, 2.0), 1.0 - floor(aFlag.y * 0.5)) + uv * 0.996 + 0.002) * 0.5;');
  };
  picadoShade.customProgramCacheKey = () => 'picado-sombra';
  return picadoShade;
}
const flagGeo = new THREE.PlaneGeometry(1, 1.17, 1, 5).translate(0, -0.58, 0);

// Hileras de banderitas colgando entre dos puntos: `strands` es una lista de { a, b, sag, flags, size, seed, yaw, sway }.
// Se mecen solas en el shader, en ola a lo largo del hilo y con las ráfagas del jardín.
export function picadoStrands(strands) {
  const group = new THREE.Group();
  const lines = [];
  const at = (s, t, v = new THREE.Vector3()) => { v.lerpVectors(s.a, s.b, t).y -= Math.sin(Math.PI * t) * (s.sag ?? 0.4); return v; };
  const total = strands.reduce((n, s) => n + (s.flags ?? 10), 0);
  const geo = flagGeo.clone();
  const info = new Float32Array(total * 3);
  geo.setAttribute('aFlag', new THREE.InstancedBufferAttribute(info, 3));
  const im = new THREE.InstancedMesh(geo, picadoMaterial(), total);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  let k = 0;
  for (const s of strands) {
    const { flags = 10, size = 0.42, seed = 0, sway = 1 } = s;
    for (let i = 0; i < 20; i++) lines.push(at(s, i / 20), at(s, (i + 1) / 20));
    o.rotation.y = s.yaw ?? Math.atan2(s.b.x - s.a.x, s.b.z - s.a.z) + Math.PI / 2;
    o.scale.setScalar(size);
    for (let i = 0; i < flags; i++, k++) {
      at(s, (i + 0.5) / flags, o.position);
      o.updateMatrix();
      im.setMatrixAt(k, o.matrix);
      im.setColorAt(k, col.set(PICADO_COLORS[(i + seed) % PICADO_COLORS.length]));
      info.set([seed * 7 + i, (i + seed) % 4, sway], k * 3);
    }
  }
  im.userData.sunMat = picadoSun();
  im.computeBoundingSphere();
  im.boundingSphere.radius += 0.2;
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: '#2a1b14' })), im);
  return group;
}
export const picadoBanner = (a, b, opts = {}) => picadoStrands([{ a, b, ...opts }]);

// Calaverita de azúcar.
export function sugarSkull(hue = 330, scale = 1) {
  const g = new THREE.Group();
  // Ultra: glaseado de azúcar (brilla con el cielo) y una silueta más suave.
  const white = ultraFlowers
    ? new THREE.MeshStandardMaterial({ color: '#fbf3e6', emissive: '#3a2a2a', roughness: 0.32, metalness: 0, envMapIntensity: 0.9 })
    : new THREE.MeshLambertMaterial({ color: '#fbf3e6', emissive: '#3a2a2a' });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1 * scale, ultraFlowers ? 40 : 16, ultraFlowers ? 28 : 12), white);
  head.scale.set(1, 0.95, 0.9);
  head.position.y = 0.11 * scale;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 0.05 * scale, 0.08 * scale), white);
  jaw.position.set(0, 0.035 * scale, 0.015 * scale);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.17 * scale, 0.17 * scale), new THREE.MeshLambertMaterial({ map: calaveraTexture(hue), transparent: true, emissive: '#2a1a1a' }));
  face.position.set(0, 0.1 * scale, 0.091 * scale);
  g.add(head, jaw, face);
  return g;
}

// Pan de muerto.
export function panDeMuerto(scale = 1) {
  const g = new THREE.Group();
  const M = ultraFlowers ? (p) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.6, ...p }) : (p) => new THREE.MeshLambertMaterial(p);
  const bread = M({ color: '#c47a3a', emissive: '#2a1200' });
  const sugar = M({ color: '#d79b52', emissive: '#2a1200' });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, ultraFlowers ? 48 : 18, ultraFlowers ? 22 : 10, 0, Math.PI * 2, 0, Math.PI / 2), bread);
  dome.scale.y = 0.6;
  g.add(dome);
  for (let i = 0; i < 4; i++) {
    const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.018 * scale, 0.2 * scale, ultraFlowers ? 8 : 4, ultraFlowers ? 16 : 8), sugar);
    bone.rotation.z = Math.PI / 2;
    bone.rotation.y = (i / 4) * Math.PI;
    bone.position.y = 0.06 * scale;
    bone.rotation.x = 0.35;
    g.add(bone);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035 * scale, ultraFlowers ? 22 : 10, ultraFlowers ? 16 : 8), sugar);
  knob.position.y = 0.09 * scale;
  g.add(knob);
  return g;
}

// Veladora de vaso de color.
export function veladoraGeometryParts() {
  return {
    glass: new THREE.CylinderGeometry(0.045, 0.04, 0.13, 12),
  };
}

// Pueblito de colores en las colinas, con ventanas encendidas.
export function buildPueblo(rnd) {
  const walls = [];
  const roofs = [];
  const windows = [];
  const wallColors = ['#e4167c', '#ff9a1f', '#14b3b0', '#7b2cbf', '#ffcf3a', '#2f6fd6', '#2bb673', '#f25c54'];
  const winColor = new THREE.Color(2.2, 1.5, 0.7);
  const place = (a, rad, y) => [Math.sin(a) * rad, y, Math.cos(a) * rad];
  for (let i = 0; i < 46; i++) {
    // Arco de colinas al norte, detrás del salón.
    const a = Math.PI + (rnd() - 0.5) * 2.4;
    const rad = 98 + rnd() * 14;
    const hill = 14 + Math.sin(a * 3) * 7 + Math.sin(a * 7 + 1) * 4 + Math.sin(a * 13) * 2;
    const y = ((rad - 95) / 65) * hill - 0.5;
    const [x, , z] = place(a, rad, 0);
    const w = 2 + rnd() * 2.2;
    const h = 1.6 + rnd() * 1.6;
    const d = 2 + rnd() * 1.5;
    const rot = -a + (rnd() - 0.5) * 0.4;
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    const wall = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    wall.deleteAttribute('uv');
    wall.translate(0, h / 2, 0);
    wall.applyMatrix4(m);
    paintGeo(wall, wallColors[i % wallColors.length]);
    walls.push(wall);
    const roof = new THREE.ConeGeometry(Math.max(w, d) * 0.78, 0.9 + rnd() * 0.5, 4).toNonIndexed();
    roof.deleteAttribute('uv');
    roof.rotateY(Math.PI / 4);
    roof.translate(0, h + 0.4, 0);
    roof.applyMatrix4(m);
    paintGeo(roof, rnd() < 0.5 ? '#b5482a' : '#8e3a22');
    roofs.push(roof);
    const nW = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < nW; k++) {
      const win = new THREE.PlaneGeometry(0.42, 0.5);
      win.translate((k - (nW - 1) / 2) * (w / (nW + 0.5)), h * (0.35 + rnd() * 0.3), d / 2 + 0.02);
      win.applyMatrix4(m);
      windows.push(win);
    }
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries([...walls, ...roofs]), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  const winMesh = new THREE.Mesh(mergeGeometries(windows), new THREE.MeshBasicMaterial({ color: winColor, fog: false, side: THREE.DoubleSide }));
  g.add(winMesh);
  return g;
}

function paintGeo(geo, color) {
  const c = new THREE.Color(color);
  const arr = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) c.toArray(arr, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

const bgCache = new Map();
// Fondos ilustrados en alta definición para el interior de cada obituario (el paisaje detrás de la foto y las repisitas).
export function backgroundTexture(id = 'crema') {
  if (bgCache.has(id)) return bgCache.get(id);
  const t = tex(backgroundCanvas(id), null, true);
  bgCache.set(id, t);
  return t;
}
// La miniatura del selector de fondos se pinta aparte: el lienzo de la textura se suelta en el celular.
const thumbCache = new Map();
export function backgroundThumb(id = 'crema') {
  if (!thumbCache.has(id)) thumbCache.set(id, backgroundCanvas(id).toDataURL());
  return thumbCache.get(id);
}
function backgroundCanvas(id) {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  const grad = (a, b, c2 = null) => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, a);
    if (c2) { gr.addColorStop(0.58, b); gr.addColorStop(1, c2); } else gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  };
  const dots = (col, n, r) => {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.arc(Math.random() * W, Math.random() * H, r * (0.5 + Math.random()), 0, Math.PI * 2);
      g.fill();
    }
  };
  // Pradera suave con colinas y florcitas silvestres (como en la vista de obituario con ventanitas).
  const drawMeadowHills = (hill1, hill2) => {
    g.fillStyle = hill1;
    g.beginPath();
    g.moveTo(0, H * 0.62);
    g.bezierCurveTo(W * 0.28, H * 0.52, W * 0.65, H * 0.68, W, H * 0.56);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    g.fillStyle = hill2;
    g.beginPath();
    g.moveTo(0, H * 0.72);
    g.bezierCurveTo(W * 0.35, H * 0.64, W * 0.72, H * 0.78, W, H * 0.68);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    const flCols = ['#fff8e8', '#ffd24c', '#ff9a3c', '#ff7aa8', '#e6f2ff'];
    for (let i = 0; i < 65; i++) {
      const fx = (i * 79 + (i % 7) * 23) % W;
      const fy = H * 0.64 + ((i * 53) % Math.round(H * 0.33));
      const fr = 3.5 + (i % 4) * 1.4;
      g.fillStyle = flCols[i % flCols.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr, fr * 0.65, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ffcf3a';
      g.beginPath();
      g.arc(fx, fy, fr * 0.55, 0, Math.PI * 2);
      g.fill();
    }
  };
  switch (id) {
    case 'cempasuchil':
      grad('#ffd26a', '#ff9428', '#e85d12');
      dots('rgba(255,244,185,0.55)', 45, 11);
      drawMeadowHills('rgba(155,195,110,0.45)', 'rgba(110,165,85,0.65)');
      break;
    case 'picado': {
      grad('#fbefd9', '#f3dfc0');
      PICADO_COLORS.forEach((col, i) => {
        const bw = W / 7;
        g.fillStyle = col;
        g.fillRect(i * bw, 0, bw - 4, 68);
        g.beginPath();
        g.moveTo(i * bw, 68);
        g.lineTo(i * bw + bw / 2, 92);
        g.lineTo((i + 1) * bw - 4, 68);
        g.fill();
      });
      break;
    }
    case 'talavera': {
      const t = talaveraTexture().image;
      for (let y = 0; y < H; y += 128) for (let x = 0; x < W; x += 128) g.drawImage(t, x, y, 128, 128);
      break;
    }
    case 'noche':
      grad('#22153d', '#3a2260', '#160e28');
      dots('rgba(255,220,145,0.85)', 55, 3.8);
      break;
    case 'estrellas':
      grad('#18224d', '#382262', '#203660');
      dots('rgba(255,255,230,0.9)', 95, 2.8);
      drawMeadowHills('rgba(72,118,92,0.55)', 'rgba(54,96,74,0.75)');
      break;
    case 'rosa':
      grad('#ff78b8', '#d42678');
      dots('rgba(255,230,245,0.4)', 40, 12);
      break;
    case 'turquesa':
    case 'cielo':
      grad('#bce0f5', '#dff2fa', '#b5dfc0');
      drawMeadowHills('#96c98b', '#75b36d');
      break;
    case 'arcoiris':
      ['#ff8a8a', '#ffb870', '#ffe58a', '#9be38f', '#8ec5ff', '#a99bff', '#e0a0ff'].forEach((col, i) => {
        g.fillStyle = col;
        g.fillRect(0, (i * H) / 7, W, H / 7 + 2);
      });
      break;
    case 'jardin':
      grad('#c6e6f5', '#e4f4d8', '#9fd18b');
      drawMeadowHills('#94c884', '#72b068');
      break;
    case 'atardecer':
      grad('#ffd88a', '#f29cb8', '#b8d4a6');
      drawMeadowHills('#8ec27e', '#6ea864');
      break;
    case 'huellitas': {
      grad('#fbefd9', '#f0dcc0');
      g.fillStyle = 'rgba(201,112,78,0.32)';
      for (let y = 46; y < H; y += 96) for (let x = 46 + ((y / 96) % 2) * 48; x < W; x += 96) {
        g.beginPath(); g.ellipse(x, y + 12, 16, 14, 0, 0, Math.PI * 2); g.fill();
        for (const [dx, dy] of [[-18, -10], [18, -10], [-7, -22], [7, -22]]) {
          g.beginPath(); g.arc(x + dx, y + dy, 6, 0, Math.PI * 2); g.fill();
        }
      }
      break;
    }
    default:
      grad('#d4ebf7', '#eef6e6', '#b8ddb0');
      drawMeadowHills('#99cb8c', '#7ab570');
  }
  return c;
}
