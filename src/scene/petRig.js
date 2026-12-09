// Espíritus de mascotas: un cuerpo procedural con esqueleto (una sola malla por mascota) y un animador
// que mezcla marchas (paso, trote, galope, saltitos) con acciones (sentarse, echarse, reverencia de
// juego, pararse en dos patas, olfatear, sacudirse, rodar, saltar). Todo en código, sin modelos.
//
// Convención: la mascota mira hacia +Z; `group.rotation.y` es su rumbo (adelante = (sin h, 0, cos h)).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from './textures.js';
import { uTime } from './world.js';
import { FURS } from '../../server/looks.js';

export { FURS };
const RIMS = ['#8ff3ff', '#ffb3e6', '#ffe08a', '#b9a6ff', '#9dffc8', '#ffc29a'];

const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
const seq = (seed) => {
  let s = Math.floor(seed * 4294967296) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
};

// Cómo se ve el espíritu de una huellita: lo que eligió la familia, o algo estable a partir de su id.
export function lookFor(m) {
  const r = seq(hash(m.id || m.name || 'x'));
  const kind = m.species === 'gato' ? 'gato' : m.species === 'otro' ? 'otro' : 'perro';
  const l = m.look || {};
  const fur = FURS.find((f) => f.id === l.fur)?.hex || FURS[Math.floor(r() * FURS.length)].hex;
  const AUTO_PATTERNS = ['solid', 'tuxedo', 'socks', 'spots', 'patches', 'bicolor', 'calico', 'tabby', 'mask', 'eye'];
  const pattern = l.pattern || (l.fur === 'atigrado' ? 'tabby' : r() < 0.32 ? 'solid' : AUTO_PATTERNS[Math.floor(r() * AUTO_PATTERNS.length)]);
  const fur2 = FURS.find((f) => f.id === l.fur2)?.hex || (pattern !== 'solid' && r() < 0.5 ? FURS[Math.floor(r() * FURS.length)].hex : null);
  const coat = ['short', 'normal', 'fluffy', 'curly'].includes(l.coat) ? l.coat : ['normal', 'normal', 'fluffy', 'short', 'curly'][Math.floor(r() * 5)];
  const ears = ['up', 'down', 'tip', 'big'].includes(l.ears) ? l.ears : kind === 'perro' ? ['down', 'up', 'tip', 'big'][Math.floor(r() * 4)] : 'up';
  // Tamaños bien distintos (de un perrito mini a uno gigante); los gatos y los otros, más chicos.
  const SIZE_SCALE = {
    perro: { xs: 0.5, s: 0.68, m: 0.9, l: 1.15, xl: 1.42 },
    gato: { xs: 0.58, s: 0.68, m: 0.8, l: 0.92, xl: 1.06 },
    otro: { xs: 0.45, s: 0.55, m: 0.65, l: 0.78, xl: 0.92 },
  };
  const size = SIZE_SCALE[kind][l.size] || (kind === 'gato' ? 0.78 : kind === 'otro' ? 0.6 : 0.72 + r() * 0.4);
  const defTail = coat === 'fluffy' ? 'fluffy' : kind === 'gato' ? 'thin' : r() < 0.35 ? 'fluffy' : r() < 0.35 ? 'curl' : r() < 0.15 ? 'bob' : 'thin';
  const VIBES = ['jugueton', 'saltarin', 'mimoso', 'tranquilo', 'curioso', 'timido', 'guardian', 'travieso'];
  const vibe = VIBES.includes(l.vibe) ? l.vibe : VIBES[Math.floor(r() * VIBES.length)];
  return {
    kind,
    fur,
    fur2,
    coat,
    ears,
    size,
    vibe,
    tail: ['thin', 'fluffy', 'curl', 'bob'].includes(l.tail) ? l.tail : defTail,
    pattern,
    eyes: ['honey', 'dark', 'amber', 'green', 'blue', 'odd'].includes(l.eyes) ? l.eyes : (kind === 'gato' ? 'amber' : 'honey'),
    snout: kind === 'perro' ? ({ long: 1.45, mid: 1.0, flat: 0.45 }[l.snout] ?? 0.85 + r() * 0.45) : 0.4,
    rim: RIMS[Math.floor(r() * RIMS.length)],
    seed: r(),
  };
}

const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

// Ultra: material físico (reflejos suaves del cielo horneado) y un pelaje con dos escalas de hebras y brillo a contraluz.
let ultraPets = false;
export function setUltraPets(v) { ultraPets = !!v; }

function spiritMaterial(rim, shell = 0, shared = null, shellLen = 0) {
  const mat = ultraPets
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.9 })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  const furHD = ultraPets ? '1.0' : '0.0';
  const u = shared ?? { uRim: { value: new THREE.Color(rim) }, uPulse: { value: 0 }, uInner: { value: 0.26 }, uTime };
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `attribute float aGlow;\nvarying float vGlow;\nvarying vec3 vSpiritPos;\n${sh.vertexShader}`.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n  vGlow = aGlow;\n  vSpiritPos = position;',
    );
    if (shell > 0) {
      // Capa de pelo: la malla se infla a lo largo de la normal y se descartan las hebras que no llegan hasta acá.
      sh.uniforms.uShell = { value: shell * shellLen };
      sh.vertexShader = `uniform float uShell;\n${sh.vertexShader}`.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  transformed += normalize(objectNormal) * uShell;');
    }
    sh.fragmentShader = `uniform vec3 uRim; uniform float uPulse; uniform float uInner; uniform float uTime; varying float vGlow; varying vec3 vSpiritPos;\n${sh.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 N = normalize(normal);
       vec3 V = normalize(vViewPosition);
       float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
       float fres = pow(1.0 - ndv, 2.5);
       float rimHalo = pow(1.0 - ndv, 4.2);
       // Brillo aterciopelado de pelaje con luz cálida desde arriba y destellitos estelares que viajan por el cuerpo.
       float sheen = pow(max(0.0, N.y), 2.4) * 0.24;
       float furStrand = sin(vSpiritPos.x * 130.0 + vSpiritPos.y * 90.0) * cos(vSpiritPos.z * 120.0) * 0.045;
       if (${furHD} > 0.5) {
         // Segunda escala de hebras (más finas, cruzadas) y un brillo cálido en los filos, como pelo a contraluz.
         furStrand += sin(vSpiritPos.x * 310.0 - vSpiritPos.z * 170.0) * cos(vSpiritPos.y * 260.0 + vSpiritPos.x * 90.0) * 0.03;
         furStrand += pow(1.0 - ndv, 3.0) * (0.5 + 0.5 * N.y) * 0.18;
       }
       float starMote = smoothstep(0.84, 0.99, sin(vSpiritPos.x * 26.0 + uTime * 2.1) * cos(vSpiritPos.y * 28.0 - uTime * 1.7) * sin(vSpiritPos.z * 24.0 + uTime * 1.5));
       totalEmissiveRadiance += diffuseColor.rgb * (uInner + vGlow + sheen + furStrand)
         + uRim * (fres * (0.92 + uPulse) + rimHalo * 0.45 + starMote * 0.42) * ${shell > 0 ? '0.3' : '1.0'};`,
    );
    if (shell > 0) {
      // Cada capa conserva menos hebras que la anterior (se afinan hacia la punta) y la punta es un poco más clara.
      const cut = (0.18 + shell * 0.2).toFixed(2);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fid = floor(vSpiritPos * 150.0);
        float fh = fract(sin(dot(fid, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        if (fh < ${cut}) discard;
        diffuseColor.rgb *= ${(1 + shell * 0.07).toFixed(2)};`);
    }
  };
  mat.customProgramCacheKey = () => (ultraPets ? `spirit-pet-u1-s${shell}` : 'spirit-pet-3');
  return mat;
}

// ---------- el cuerpo ----------
export function createPet(look) {
  const s = look.size;
  const cat = look.kind === 'gato';
  const bunny = look.kind === 'otro';
  const bones = [];
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x * s, y * s, z * s);
    parent?.add(b);
    bones.push(b);
    return b;
  };
  const coatK = look.coat === 'fluffy' ? 1.12 : look.coat === 'curly' ? 1.09 : look.coat === 'short' ? 0.93 : 1;
  const torsoR = (cat ? 0.105 : bunny ? 0.15 : 0.135) * coatK;
  const H = bunny ? 0.3 : cat ? 0.36 : 0.425;
  const legU = bunny ? 0.12 : cat ? 0.17 : 0.2;
  const legL = bunny ? 0.12 : cat ? 0.15 : 0.18;
  const bodyL = bunny ? 0.2 : cat ? 0.32 : 0.34;

  const root = bone('root', null, 0, 0, 0);
  const hips = bone('hips', root, 0, H, -bodyL / 2);
  const chest = bone('chest', hips, 0, 0.02, bodyL);
  const neck = bone('neck', chest, 0, 0.07, 0.1);
  const head = bone('head', neck, 0, bunny ? 0.1 : 0.15, 0.05);
  const eyes = bone('eyes', head, 0, 0.03, 0.08);
  const earL = bone('earL', head, 0.07, 0.08, -0.01);
  const earR = bone('earR', head, -0.07, 0.08, -0.01);
  const tongue = bone('tongue', head, 0, -0.065, 0.12 + (look.snout - 1) * 0.06);
  const tail = [];
  const tailLen = (bunny || look.tail === 'bob' ? 0.09 : cat ? 0.5 : look.tail === 'curl' ? 0.26 : 0.32) / 5;
  let tp = bone('tail0', hips, 0, 0.07, -0.13);
  tail.push(tp);
  for (let i = 1; i < 5; i++) { tp = bone(`tail${i}`, tp, 0, 0, -tailLen); tail.push(tp); }
  const legs = [];
  for (const [front, side] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
    const parent = front ? chest : hips;
    const up = bone(`leg${front ? 'F' : 'H'}${side > 0 ? 'L' : 'R'}`, parent, side * (cat ? 0.06 : 0.075), front ? -0.06 : -0.03, front ? 0.04 : -0.02);
    const lo = bone('lower', up, 0, -legU, 0);
    const paw = bone('paw', lo, 0, -legL, 0);
    legs.push({ up, lo, paw, front, side });
  }
  root.updateMatrixWorld(true);
  const at = (b, ox = 0, oy = 0, oz = 0) => b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(ox * s, oy * s, oz * s));

  // Colores y combinación / manchitas.
  const F = new THREE.Color(look.fur);
  const hsl = {};
  F.getHSL(hsl);
  const light = F.clone().lerp(new THREE.Color('#fff6ea'), hsl.l < 0.3 ? 0.25 : 0.42);
  const white = new THREE.Color('#fbf6ee');
  const dark = new THREE.Color('#1c1512');
  const pink = new THREE.Color('#f08aa0');
  const pat = look.pattern || 'solid';
  const S2 = look.fur2
    ? new THREE.Color(look.fur2)
    : (pat === 'mask' || pat === 'tabby')
      ? F.clone().lerp(new THREE.Color('#1e140e'), hsl.l < 0.22 ? -0.45 : 0.58)
      : (pat === 'spots' || pat === 'patches' || pat === 'eye') && hsl.l > 0.72
        ? new THREE.Color('#2e2520')
        : white;
  const calicoOrange = new THREE.Color('#d97534');
  const calicoDark = new THREE.Color('#2b221e');
  const C3 = hsl.l < 0.35 ? calicoOrange : calicoDark;
  const belly = ['tuxedo', 'bicolor', 'calico', 'patches'].includes(pat) ? S2 : light;

  // Función de dibujo del pelaje en coordenadas del modelo normalizadas por `s`.
  const coatColor = (x, y, z, nx, ny, nz, base = F) => {
    const wx = x / s;
    const wy = y / s;
    const wz = z / s;
    if (pat === 'spots') {
      const n1 = Math.sin(wx * 23 + 0.9) * Math.cos(wy * 21 - 0.5) * Math.sin(wz * 19 + 1.4);
      const n2 = Math.sin(wx * 31 - 1.7) * Math.sin(wz * 27 + 0.6);
      if (n1 > 0.3 || n2 > 0.58) return S2;
    } else if (pat === 'patches') {
      const p = Math.sin(wx * 9.5 + 1.1) + Math.cos(wz * 8.2 - 0.7) + Math.sin(wy * 7.5 + 0.4);
      if (p > 0.78) return S2;
      if (ny < -0.3) return S2;
    } else if (pat === 'calico') {
      if (ny < -0.2 || wy < H * 0.62) return white;
      const p1 = Math.sin(wx * 9 + 0.8) + Math.cos(wz * 8.5 - 0.5);
      const p2 = Math.cos(wx * 10 - 1.2) + Math.sin(wz * 9 + 1.4);
      if (p1 > 0.55) return look.fur2 ? S2 : calicoOrange;
      if (p2 > 0.55) return C3;
      return F;
    } else if (pat === 'tabby') {
      const stripe = Math.sin(wz * 46 + Math.abs(wx) * 14 + wy * 6);
      if (stripe > 0.25) return S2;
    } else if (pat === 'bicolor') {
      if (ny < -0.05 || wy < H * 0.78 || (wz > 0.12 && Math.abs(wx) < 0.025)) return S2;
    }
    return base;
  };

  const parts = [];
  const add = (geo, b, color, glow = 0) => {
    // Con índice: cada vértice se guarda una sola vez (desarmada, una esfera ocupa ~5 veces más y con
    // 16 espíritus eran ~50 MB, demasiado para el iPhone). Todas las piezas son indexadas.
    const g = geo;
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const p = g.attributes.position;
    const nr = g.attributes.normal;
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const gl = new Float32Array(n);
    const bi = bones.indexOf(b);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      if (typeof color === 'function') c.copy(color(p.getX(i), p.getY(i), p.getZ(i), nr.getX(i), nr.getY(i), nr.getZ(i)));
      else c.copy(color);
      c.toArray(col, i * 3);
      si[i * 4] = bi;
      sw[i * 4] = 1;
      gl[i] = glow;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
    parts.push(g);
  };
  // Más segmentos: el espíritu se ve suave de cerca (cuando lo paseás, la cámara está a 3 m).
  const sphere = (r, sx = 1, sy = 1, sz = 1, seg = 14) => new THREE.SphereGeometry(r * s, Math.round(seg * 1.45), Math.max(8, Math.round((seg - 4) * 1.45))).scale(sx, sy, sz);
  const capsule = (r, len, seg = 10) => new THREE.CapsuleGeometry(r * s, len * s, 6, Math.round(seg * 1.5));
  const place = (g, v, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(v.x, v.y, v.z); return g; };
  const bellyShade = (x, y, z, nx, ny, nz) => {
    const b = ny < -0.25 ? belly : F.clone().lerp(belly, clamp01((-ny - 0.05) * 2.5));
    return coatColor(x, y, z, nx, ny, nz, b);
  };
  const chestShade = (x, y, z, nx, ny, nz) => {
    if ((pat === 'tuxedo' || pat === 'bicolor' || pat === 'calico') && nz > 0.32 && ny < 0.52) return pat === 'calico' ? white : S2;
    return bellyShade(x, y, z, nx, ny, nz);
  };

  // Torso: cadera y pecho se superponen para que la columna pueda doblarse sin costuras.
  add(place(capsule(torsoR, bodyL * 0.55), at(hips, 0, 0, bodyL * 0.22), Math.PI / 2), hips, bellyShade);
  add(place(sphere(torsoR * 1.12, 1, 1.05, 1.18), at(chest, 0, 0, -0.03)), chest, chestShade);
  if (bunny) add(place(sphere(0.16, 1.05, 1, 1.1), at(hips, 0, 0.01, 0.02)), hips, bellyShade);
  // Cuello y cabeza.
  add(place(capsule((cat ? 0.06 : 0.075) * coatK, 0.1), at(neck, 0, 0.06, 0.02), 0.65), neck, chestShade);
  const headR = cat ? 0.105 : bunny ? 0.11 : 0.12;
  const headPos = at(head);
  const headShade = (x, y, z, nx, ny, nz) => {
    const lx = (x - headPos.x) / s;
    const ly = (y - headPos.y) / s;
    const lz = (z - headPos.z) / s;
    if (pat === 'eye' && Math.hypot(lx - 0.052, ly - 0.02, lz - 0.08) < 0.065) return S2;
    if (pat === 'mask' && lz > 0.03 && ly < 0.065) return S2;
    if (pat === 'bicolor' && (ly < -0.02 || Math.abs(lx) < 0.024)) return S2;
    return coatColor(x, y, z, nx, ny, nz, ny < -0.5 ? light : F);
  };
  add(place(sphere(headR, 1, 0.95, 1.02, 18), headPos), head, headShade);
  if (!bunny) {
    // Hocico: un óvalo que se afina hacia la nariz (no un tubo).
    const sl = cat ? 0.02 : 0.085 * look.snout;
    const sr = cat ? 0.05 : 0.064;
    const muzzleCol = pat === 'mask' ? S2 : (pat === 'tuxedo' || pat === 'bicolor') ? S2 : light;
    const muzzle = (x, y, z, nx, ny) => ( pat === 'mask' ? S2 : ny < 0.15 ? muzzleCol : F.clone().lerp(muzzleCol, 0.35));
    add(place(sphere(sr, 0.92, 0.78, 1 + sl / sr * 0.9, 14), at(head, 0, -0.04, headR * 0.62 + sl * 0.55)), head, muzzle);
    if (!cat) add(place(sphere(0.05, 1.05, 0.5, 1.1, 10), at(head, 0, -0.075, headR * 0.55 + sl * 0.45)), head, muzzleCol);
    add(place(sphere(cat ? 0.016 : 0.026, 1.25, 0.8, 0.9, 10), at(head, 0, -0.02 + (cat ? 0.005 : 0), headR * 0.62 + sl * 1.05 + sr * 0.82)), head, cat ? pink : dark, 0.05);
    // Brillito en la nariz húmeda.
    if (!cat) add(place(sphere(0.008, 1.4, 0.7, 1, 6), at(head, 0.006, -0.008, headR * 0.62 + sl * 1.05 + sr * 0.82 + 0.018)), head, white, 0.9);
  } else {
    add(place(sphere(0.05, 1.2, 0.9, 1), at(head, 0, -0.03, 0.085)), head, light);
    add(place(sphere(0.014), at(head, 0, -0.01, 0.13)), head, pink, 0.1);
  }
  const isFluffy = look.coat === 'fluffy' || look.coat === 'curly' || (look.coat !== 'short' && look.tail === 'fluffy');
  // Mejillas esponjosas (peludos o gatos de pelo normal/largo).
  if (isFluffy || (cat && look.coat !== 'short')) {
    const chR = look.coat === 'fluffy' ? 0.058 : 0.05;
    for (const sd of [-1, 1]) add(place(sphere(chR, 1.1, 0.82, 1), at(head, sd * 0.074, -0.048, 0.03)), head, pat === 'mask' ? S2 : light);
  }
  // Rulitos en la coronilla (estilo caniche / bichón).
  if (look.coat === 'curly') {
    for (const [ox, oy, oz, rr] of [[0, 0.095, 0.01, 0.048], [-0.042, 0.085, 0.0, 0.04], [0.042, 0.085, 0.0, 0.04], [0, 0.08, -0.035, 0.042]]) {
      add(place(sphere(rr, 1.05, 0.95, 1.05, 10), at(head, ox, oy, oz)), head, F);
    }
  }
  // Ojos grandes y vivos: color a elección (miel, oscuros, ámbar, verdes, celestes o uno y uno).
  const eyeR = cat ? 0.028 : 0.029;
  const EYE_HEX = {
    honey: '#8a5224',
    dark: '#261a16',
    amber: '#d9a13a',
    green: '#489e5a',
    blue: '#46a0e6',
  };
  for (const sd of [-1, 1]) {
    const irisHex = bunny ? '#3a2a2a' : look.eyes === 'odd' ? (sd > 0 ? '#46a0e6' : '#d9a13a') : (EYE_HEX[look.eyes] || (cat ? '#d9a13a' : '#8a5224'));
    const iris = new THREE.Color(irisHex);
    add(place(sphere(eyeR, 1, 1.1, 0.7, 12), at(eyes, sd * 0.052, 0, headR * 0.15)), eyes, iris, 0.16);
    add(place(sphere(eyeR * 0.68, cat ? 0.42 : 1, 1.1, 0.6, 10), at(eyes, sd * 0.052, 0, headR * 0.15 + 0.008)), eyes, dark, 0.02);
    add(place(sphere(0.0095, 1, 1, 1, 6), at(eyes, sd * 0.052 + 0.009, 0.012, headR * 0.15 + 0.019)), eyes, white, 1.6);
    add(place(sphere(0.0045, 1, 1, 1, 6), at(eyes, sd * 0.052 - 0.008, -0.009, headR * 0.15 + 0.02)), eyes, white, 1.2);
    // Cejas expresivas: le dan mirada tierna y viva de cerca.
    const browCol = pat === 'tuxedo' || pat === 'bicolor' || pat === 'spots' ? S2 : light;
    add(place(sphere(0.014, 1.45, 0.55, 0.7, 8), at(head, sd * 0.048, 0.066, headR * 0.72), 0.1, 0, -sd * 0.18), head, browCol, 0.08);
  }
  // Bigotes de gato: tres de cada lado.
  if (cat) {
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      const w = capsule(0.0018, 0.075, 4);
      w.rotateZ(Math.PI / 2 + sd * (0.12 - k * 0.12));
      w.rotateY(sd * 0.35);
      add(place(w, at(head, sd * 0.075, -0.045 - k * 0.006, headR * 0.72)), head, white, 0.6);
    }
  }
  // Pechera esponjosa en los peludos o con rulitos.
  if (isFluffy || (cat && look.coat !== 'short')) {
    const ruffCol = ['tuxedo', 'bicolor', 'calico'].includes(pat) ? (pat === 'calico' ? white : S2) : light;
    const ruffR = look.coat === 'fluffy' ? 0.054 : 0.045;
    for (let k = 0; k < 4; k++) add(place(sphere(ruffR, 1, 1.1, 0.75, 10), at(chest, (k - 1.5) * 0.032, -0.03 - Math.abs(k - 1.5) * 0.015, 0.105)), chest, ruffCol);
  }
  // Orejas.
  for (const [eb, sd] of [[earL, 1], [earR, -1]]) {
    const earOuter = (pat === 'mask' || (pat === 'eye' && sd > 0) || (pat === 'patches' && sd < 0) || (pat === 'calico' && sd > 0))
      ? (pat === 'calico' ? C3 : S2)
      : F;
    const innerEar = (x, y, z, nx, ny, nz) => (nz > 0.2 ? pink.clone().lerp(earOuter, 0.35) : earOuter);
    if (bunny) add(place(sphere(0.045, 0.5, 2.6, 0.32), at(eb, sd * 0.0, 0.1, 0), 0, 0, -sd * 0.12), eb, innerEar);
    else if (look.ears === 'down') {
      const ew = look.coat === 'fluffy' || look.coat === 'curly' ? 0.062 : 0.052;
      add(place(sphere(ew, 0.36, 1.58, 0.88), at(eb, sd * 0.02, -0.062, -0.005), 0.12, 0, sd * 0.14), eb, earOuter.clone().multiplyScalar(0.86));
    } else {
      const big = cat ? 1.05 : look.ears === 'big' ? 1.55 : 1;
      const g = new THREE.ConeGeometry(0.048 * s * big, 0.12 * s * big, 4, 1);
      g.scale(1, 1, 0.45);
      add(place(g, at(eb, 0, 0.05, 0), look.ears === 'tip' ? 0.5 : 0, Math.PI / 4, -sd * 0.22), eb, innerEar);
    }
  }
  // Lengua (se ve al jadear).
  add(place(capsule(0.024, 0.04, 8).scale(1, 1, 0.45), at(tongue, 0, -0.03, 0.01), -0.3), tongue, pink, 0.15);
  // Cola.
  tail.forEach((b, i) => {
    const bob = bunny || look.tail === 'bob';
    let r = bob ? (i === 0 ? 0.058 : 0.001) : cat ? 0.024 - i * 0.002 : (look.tail === 'fluffy' || look.coat === 'fluffy') ? 0.064 - i * 0.003 : 0.04 - i * 0.004;
    if (look.coat === 'short' && !bob && look.tail !== 'fluffy') r *= 0.78;
    const g = i === 0 && bob ? sphere(r) : capsule(Math.max(0.004, r), tailLen * 0.8, 8);
    if (!(i === 0 && bob)) g.rotateX(Math.PI / 2);
    const tailCol = pat === 'mask' ? S2
      : (pat === 'tabby' && i % 2 === 1) ? S2
      : (i === 4 && ['socks', 'tuxedo', 'bicolor', 'patches', 'eye'].includes(pat)) ? S2
      : bob ? (pat !== 'solid' ? S2 : F.clone().lerp(light, 0.35))
      : F.clone().lerp(light, i / 8);
    add(place(g, at(b, 0, 0, -tailLen * 0.5)), b, tailCol);
  });
  // Patas.
  for (const L of legs) {
    const sock = ['socks', 'tuxedo', 'bicolor', 'calico', 'patches', 'eye'].includes(pat);
    const pawCol = pat === 'mask' ? S2 : pat === 'calico' ? white : sock ? S2 : F.clone().lerp(dark, 0.15);
    const loCol = pat === 'mask' ? F.clone().lerp(S2, 0.7) : sock ? F.clone().lerp(pawCol, 0.55) : coatColor;
    const thick = (L.front ? (cat ? 0.034 : 0.044) : cat ? 0.05 : 0.06) * coatK;
    if (L.front) add(place(capsule(thick, legU * 0.75), at(L.up, 0, -legU / 2, 0)), L.up, bellyShade);
    else add(place(sphere(thick * 1.25, 0.9, 1.6, 1.05), at(L.up, 0, -legU * 0.38, 0.0)), L.up, bellyShade);
    add(place(capsule(thick * 0.72, legL * 0.85), at(L.lo, 0, -legL / 2, 0)), L.lo, loCol);
    const pawR = 0.042 * (cat ? 0.85 : 1) * (look.coat === 'curly' ? 1.15 : 1);
    add(place(sphere(pawR, 1, 0.55, 1.35, 10), at(L.paw, 0, 0.012, 0.016)), L.paw, pawCol, 0.12);
    // Deditos esculpidos adelante de cada patita.
    for (const td of [-1, 0, 1]) {
      add(place(sphere(pawR * 0.34, 0.85, 0.65, 1.15, 7), at(L.paw, td * pawR * 0.52, 0.008, pawR * 1.12 - Math.abs(td) * 0.005)), L.paw, pawCol, 0.15);
    }
  }

  // Collar de cuero con medallita dorada (los perros; para engancharle la correa).
  if (!bunny) {
    const nk = at(neck, 0, 0.035, 0.02);
    const collar = new THREE.TorusGeometry((cat ? 0.066 : 0.084) * s, 0.016 * s, 8, 24);
    collar.rotateX(Math.PI / 2 - 0.65);
    collar.translate(nk.x, nk.y, nk.z);
    add(collar, neck, new THREE.Color(cat ? '#d6246e' : '#b5302a'), 0.05);
    const tag = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.006 * s, 14);
    tag.rotateX(Math.PI / 2 - 0.4);
    tag.translate(nk.x, nk.y - 0.07 * s, nk.z + 0.07 * s);
    add(tag, neck, new THREE.Color('#f4c55a'), 0.9);
  }
  const geo = mergeGeometries(parts);
  const mat = spiritMaterial(look.rim);
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true; // sólo cuenta en los pisos del cielo con calidad alta
  mesh.add(root);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3 * s, 0), 1.1 * s);

  const group = new THREE.Group();
  group.add(mesh);
  // Ultra: tres capas de pelo (la misma malla y el mismo esqueleto, inflada a lo largo de la normal).
  const shells = [];
  let furOn = true;
  let vis = true;
  if (ultraPets) {
    for (let k = 1; k <= 3; k++) {
      const sm = spiritMaterial(look.rim, k, mat.userData.u, 0.011 * s);
      const sh = new THREE.SkinnedMesh(geo, sm);
      sh.bind(mesh.skeleton, mesh.bindMatrix);
      sh.boundingSphere = mesh.boundingSphere;
      sh.castShadow = false;
      group.add(sh);
      shells.push(sh);
    }
  }
  // Aura y luz en el piso (en vez de sombra: es un espíritu).
  const rim = new THREE.Color(look.rim);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: rim.clone().multiplyScalar(0.7), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.22 }));
  aura.scale.setScalar(1.25 * s);
  aura.position.y = 0.4 * s;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: rim.clone().multiplyScalar(0.3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  pool.scale.set(0.8 * s, 1, 1.05 * s);
  pool.position.y = 0.025;
  pool.renderOrder = 2;
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.6 * s, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.4 * s;
  group.add(aura, pool, hit);

  const pet = {
    look, group, mesh, hit, aura, pool, s, H, shells,
    bones: { root, hips, chest, neck, head, eyes, earL, earR, tongue, tail, legs },
    // Dónde se engancha la correa (el collar), en coordenadas del mundo.
    collarWorld(v = new THREE.Vector3()) { return neck.localToWorld(v.set(0, 0.0, 0.09 * s)); },
    anim: null,
    mouthWorld(v = new THREE.Vector3()) { return head.localToWorld(v.set(0, -0.06 * s, (headR + (cat ? 0.05 : 0.1 * look.snout + 0.04)) * s)); },
    headWorld(v = new THREE.Vector3()) { return head.getWorldPosition(v); },
    pawWorld(i, v = new THREE.Vector3()) { return legs[i].paw.getWorldPosition(v); },
    // Las capas de pelo (Ultra) sólo se dibujan cerca de la cámara: cada una repite toda la malla.
    setFur(on) {
      if (on === furOn) return;
      furOn = on;
      for (const sh of shells) sh.visible = vis && furOn;
    },
    setOpacity(o) {
      mesh.visible = o > 0.02;
      mat.transparent = o < 0.99;
      mat.opacity = o;
      vis = o > 0.02;
      for (const sh of shells) { sh.visible = vis && furOn; sh.material.transparent = o < 0.99; sh.material.opacity = o; }
      aura.material.opacity = 0.22 * o;
      pool.material.opacity = o;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      for (const sh of shells) sh.material.dispose();
      aura.material.dispose();
      pool.material.dispose();
      pool.geometry.dispose();
      hit.geometry.dispose();
    },
  };
  pet.anim = createAnimator(pet);
  return pet;
}

// ---------- marchas ----------
// Orden de patas: [delantera izq, delantera der, trasera izq, trasera der].
const GAITS = {
  walk: { off: [0.25, 0.75, 0.0, 0.5], duty: 0.64, A: 0.3, B: 0.6, bob: 0.007, bobN: 2, pitch: 0.01, flex: 0.02, cycle: 0.6 },
  trot: { off: [0.0, 0.5, 0.5, 0.0], duty: 0.5, A: 0.48, B: 0.95, bob: 0.018, bobN: 2, pitch: 0.025, flex: 0.05, cycle: 0.95 },
  gallop: { off: [0.1, 0.0, 0.58, 0.5], duty: 0.36, A: 0.78, B: 1.25, bob: 0.05, bobN: 1, pitch: 0.12, flex: 0.2, cycle: 1.65 },
  hop: { off: [0.08, 0.08, 0.5, 0.5], duty: 0.4, A: 0.7, B: 1.1, bob: 0.07, bobN: 1, pitch: 0.16, flex: 0.18, cycle: 0.8 },
};

// Pose: números que se mezclan entre locomoción y acciones.
const POSE_KEYS = ['hipsY', 'hipsPitch', 'hipsRoll', 'chestPitch', 'chestRoll', 'neckPitch', 'neckYaw', 'headPitch', 'headYaw', 'headRoll',
  'tailCarry', 'tailCurl', 'tailAmp', 'tailFreq', 'rootY', 'rootPitch', 'earPerk', 'tongue'];
function newPose() {
  const p = { legs: new Float32Array(12) };
  for (const k of POSE_KEYS) p[k] = 0;
  return p;
}
function mixPose(a, b, k) {
  if (k <= 0.0001) return;
  for (const key of POSE_KEYS) a[key] = lerp(a[key], b[key], k);
  for (let i = 0; i < 12; i++) a.legs[i] = lerp(a.legs[i], b.legs[i], k);
}
function copyPose(a, b) {
  for (const key of POSE_KEYS) a[key] = b[key];
  a.legs.set(b.legs);
}

function createAnimator(pet) {
  const { s, H, look } = pet;
  const B = pet.bones;
  const bunny = look.kind === 'otro';
  const cat = look.kind === 'gato';
  for (const b of [B.neck, B.head]) b.rotation.order = 'YXZ';
  B.hips.rotation.order = 'YXZ';
  const REST = { fu: 0.04, fl: -0.06, hu: -0.32, hl: 0.66 };
  let phase = 0;
  let t = 0;
  let fatigue = 0;
  let blinkT = 1 + Math.random() * 3;
  let glanceT = 2;
  const glance = { yaw: 0, pitch: 0 };
  const ears = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
  let lastHeadY = null;
  let lastHeadVy = 0;
  const w = { sit: 0, lie: 0, bow: 0, rear: 0, sniff: 0, carry: 0, tilt: 0 };
  const shot = { shake: -1, roll: -1, jump: -1, jumpH: 0.5, jumpD: 0.6, spinDir: 1 };
  const P = newPose();
  const Q = newPose();
  const tmp = new THREE.Vector3();
  const stepCbs = [];
  const lastP = [0, 0, 0, 0];
  const tl = new Float32Array(12);

  function legsFor(out, g, ph, amp) {
    for (let i = 0; i < 4; i++) {
      const p = (ph + g.off[i]) % 1;
      let sw;
      let bend;
      if (p < g.duty) { sw = 1 - 2 * (p / g.duty); bend = 0; } else {
        const k = (p - g.duty) / (1 - g.duty);
        sw = -1 + 2 * smooth(k);
        bend = Math.sin(Math.PI * k);
      }
      const front = i < 2;
      const u = (front ? REST.fu : REST.hu) - g.A * sw * amp * (front ? 1 : 0.92);
      const l = (front ? REST.fl : REST.hl) + g.B * bend * amp * (front ? 1 : 0.75);
      out[i * 3] = u;
      out[i * 3 + 1] = l;
      out[i * 3 + 2] = -(u + l) * (front ? 0.85 : 1) + 0.35 * bend * amp;
    }
  }

  // Locomoción + reposo. `st`: { speed, turn, look (Vector3 mundial|null), excite 0..1 }
  function base(dt, st) {
    const speed = st.speed;
    const k = (x, a, b) => clamp01((x - a) / (b - a));
    const sp = speed / s;
    let wg;
    if (bunny) wg = { walk: 0, trot: 0, gallop: 0, hop: 1 };
    else {
      const g = k(sp, 2.6, 3.6);
      const tr = k(sp, 1.0, 1.7) * (1 - g);
      wg = { walk: (1 - tr) * (1 - g), trot: tr, gallop: g, hop: 0 };
    }
    let cycle = 0;
    for (const n in wg) cycle += wg[n] * GAITS[n].cycle;
    phase = (phase + (speed * dt) / (cycle * s)) % 1;
    const amp = smooth(k(speed, 0.03, 0.35));
    P.legs.fill(0);
    let bob = 0;
    let pitch = 0;
    let flex = 0;
    for (const n in wg) {
      if (wg[n] < 0.001) continue;
      const g = GAITS[n];
      legsFor(tl, g, phase, amp);
      for (let i = 0; i < 12; i++) P.legs[i] += tl[i] * wg[n];
      bob += wg[n] * g.bob * Math.cos(TAU * g.bobN * phase);
      pitch += wg[n] * g.pitch * Math.sin(TAU * phase);
      flex += wg[n] * g.flex * Math.sin(TAU * phase + 0.6);
    }
    if (amp < 1) for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const ru = front ? REST.fu : REST.hu;
      const rl = front ? REST.fl : REST.hl;
      P.legs[i * 3] = lerp(ru, P.legs[i * 3], amp);
      P.legs[i * 3 + 1] = lerp(rl, P.legs[i * 3 + 1], amp);
      P.legs[i * 3 + 2] = lerp(-(ru + rl) * (front ? 0.85 : 1), P.legs[i * 3 + 2], amp);
    }
    // Avisar cada vez que una pata apoya (para dejar huellitas de luz).
    for (let i = 0; i < 4; i++) {
      const p = (phase + (wg.gallop > 0.5 ? GAITS.gallop.off[i] : wg.trot > 0.5 ? GAITS.trot.off[i] : GAITS.walk.off[i])) % 1;
      if (amp > 0.5 && p < lastP[i]) stepCbs.forEach((fn) => fn(i));
      lastP[i] = p;
    }
    const breath = Math.sin(t * (2.2 + fatigue * 6)) * (0.004 + fatigue * 0.006);
    P.hipsY = H * s + bob * amp * s * (wg.gallop > 0.3 ? -1 : 1) + breath * s;
    P.hipsPitch = pitch * amp;
    P.chestPitch = -flex * amp;
    P.hipsRoll = Math.sin(TAU * phase) * 0.04 * amp * (wg.walk + wg.trot * 0.5) + Math.sin(t * 0.7) * 0.015 * (1 - amp);
    P.chestRoll = -P.hipsRoll * 0.6;
    P.neckPitch = -0.15 + flex * 0.6 * amp - pitch * 0.5;
    P.headPitch = 0.1 + Math.sin(TAU * phase * 2) * 0.03 * amp;
    P.neckYaw = clampN(st.turn * 0.12, 0.4);
    P.headYaw = 0;
    P.headRoll = 0;
    P.rootY = 0;
    P.rootPitch = 0;
    const ex = st.excite ?? 0.4;
    P.tailCarry = cat ? 0.9 + ex * 0.3 : bunny ? 0.4 : 0.35 + ex * 0.55 + (wg.gallop * -0.25);
    P.tailCurl = look.tail === 'curl' ? 0.35 : cat ? -0.12 : -0.1;
    P.tailAmp = cat ? 0.12 + ex * 0.1 : 0.22 + ex * 0.55;
    P.tailFreq = cat ? 2 : 6 + ex * 9 + wg.gallop * 3;
    if (st.wag && !cat) {
      // Paseando con su familia: cola arriba y moviéndose de lado a lado.
      P.tailCarry = Math.max(P.tailCarry, 0.95);
      P.tailAmp = Math.max(P.tailAmp, 0.85);
      P.tailFreq = Math.max(P.tailFreq, 10 + amp * 3);
      P.hipsRoll += Math.sin(t * P.tailFreq) * 0.03; // la cola mueve un poquito la cadera
    }
    P.earPerk = ex;
    P.tongue = 0;
    // Mirar: a un objetivo, o vistazos sueltos cuando está quieto.
    glanceT -= dt;
    if (glanceT < 0) {
      glanceT = 1.5 + Math.random() * 3.5;
      glance.yaw = (Math.random() - 0.5) * 1.3;
      glance.pitch = (Math.random() - 0.5) * 0.4;
    }
    let ly = glance.yaw * (1 - amp);
    let lp = glance.pitch * (1 - amp);
    if (st.look) {
      pet.group.updateMatrixWorld();
      tmp.copy(st.look);
      pet.group.worldToLocal(tmp);
      const hy = (H + 0.25) * s;
      const hz = 0.35 * s;
      ly = clampN(Math.atan2(tmp.x, tmp.z - hz), 1.1);
      lp = clampN(-Math.atan2(tmp.y - hy, Math.hypot(tmp.x, tmp.z - hz)), 0.7);
      if (Math.abs(Math.atan2(tmp.x, tmp.z)) > 2.3) ly *= 0.3;
    }
    P.neckYaw += ly * 0.45;
    P.headYaw += ly * 0.55;
    P.neckPitch += lp * 0.4;
    P.headPitch += lp * 0.6;
    fatigue = clamp01(fatigue + (speed > 2.4 * s ? dt * 0.12 : -dt * 0.035));
    P.tongue = Math.max(smooth(clamp01((fatigue - 0.15) * 3)), ex > 0.85 ? 0.6 : 0);
  }

  function actionPose(name) {
    copyPose(Q, P);
    const L = Q.legs;
    const set = (i, u, l, p) => { L[i * 3] = u; L[i * 3 + 1] = l; L[i * 3 + 2] = p; };
    if (name === 'sit') {
      const hp = -0.62;
      Q.hipsY = 0.235 * s * (bunny ? 0.9 : 1);
      Q.hipsPitch = hp;
      Q.chestPitch = 0.05;
      Q.hipsRoll = 0;
      Q.chestRoll = 0;
      for (const i of [0, 1]) set(i, -hp - 0.05, 0, 0.0);
      for (const i of [2, 3]) set(i, -0.73, 2.3, -(hp - 0.73 + 2.3));
      Q.neckPitch = P.neckPitch + 0.45;
      Q.headPitch = P.headPitch + 0.15;
      Q.tailCarry = -0.25;
      Q.tailCurl = 0.05;
    } else if (name === 'lie') {
      Q.hipsY = 0.185 * s;
      Q.hipsPitch = 0.02;
      Q.chestPitch = 0;
      Q.hipsRoll = 0.12;
      Q.chestRoll = -0.06;
      for (const i of [0, 1]) set(i, -1.45, 0.05, 1.4);
      for (const i of [2, 3]) set(i, -1.25, 2.45, -1.15);
      Q.neckPitch = P.neckPitch * 0.5 + 0.15;
      Q.headPitch = P.headPitch * 0.5;
      Q.tailCarry = -0.35;
      Q.tailCurl = 0.02;
      Q.tailAmp = P.tailAmp * 0.4;
      Q.tailFreq = P.tailFreq * 0.5;
    } else if (name === 'bow') {
      const hp = 0.55;
      Q.hipsY = (H + 0.02) * s + Math.sin(t * 11) * 0.012 * s;
      Q.hipsPitch = hp;
      Q.chestPitch = 0.1;
      for (const i of [0, 1]) set(i, -hp - 0.1 - 1.15, 0.15, 1.0);
      for (const i of [2, 3]) set(i, REST.hu - hp, REST.hl, -(REST.hu + REST.hl));
      Q.neckPitch = -0.95;
      Q.headPitch = -0.15;
      Q.tailCarry = 1.0;
      Q.tailAmp = 0.75;
      Q.tailFreq = 15;
      Q.earPerk = 1;
    } else if (name === 'rear') {
      const hp = -1.1;
      Q.hipsY = 0.3 * s;
      Q.hipsPitch = hp;
      Q.chestPitch = 0.05;
      const pad = Math.sin(t * 9);
      set(0, -0.35 + pad * 0.5, 0.9 + pad * 0.4, 0.4);
      set(1, -0.35 - pad * 0.5, 0.9 - pad * 0.4, 0.4);
      for (const i of [2, 3]) set(i, 0.9, 0.5, -(hp + 0.9 + 0.5));
      Q.neckPitch = 0.75;
      Q.headPitch = 0.3;
      Q.tailCarry = 0.2;
      Q.tailAmp = 0.6;
      Q.tailFreq = 12;
    } else if (name === 'sniff') {
      Q.neckPitch = 0.8;
      Q.headPitch = 0.45;
      Q.headYaw = Math.sin(t * 3.2) * 0.3;
      Q.neckYaw = P.neckYaw * 0.4;
      Q.hipsPitch = P.hipsPitch + 0.08;
      Q.tailCarry = 0.3;
      Q.tailAmp = P.tailAmp * 0.6;
      Q.earPerk = 0.2;
    } else if (name === 'carry') {
      Q.neckPitch = P.neckPitch - 0.25;
      Q.headPitch = P.headPitch - 0.1;
      Q.tailCarry = P.tailCarry + 0.3;
      Q.tongue = 0;
    } else if (name === 'tilt') {
      Q.headRoll = 0.38 * (look.seed > 0.5 ? 1 : -1);
      Q.headYaw = P.headYaw * 0.5;
      Q.earPerk = 1;
    }
    return Q;
  }

  function apply(st) {
    const L = P.legs;
    // Acciones de un solo golpe.
    if (shot.jump >= 0) {
      const k = clamp01(shot.jump / shot.jumpD);
      const air = 4 * k * (1 - k);
      P.rootY += air * shot.jumpH * s;
      P.rootPitch = -0.35 * Math.cos(Math.PI * k);
      const e = Math.sin(Math.PI * k);
      for (const i of [0, 1]) { L[i * 3] = lerp(L[i * 3], k < 0.65 ? -0.75 : -0.35, e); L[i * 3 + 1] = lerp(L[i * 3 + 1], k < 0.65 ? 1.4 : 0.1, e); }
      for (const i of [2, 3]) { L[i * 3] = lerp(L[i * 3], 0.65, e); L[i * 3 + 1] = lerp(L[i * 3 + 1], 0.25, e); }
      P.tailCarry += 0.4 * e;
      P.earPerk = 1;
    }
    if (shot.roll >= 0) {
      const k = shot.roll / 2.6;
      copyPose(Q, actionPose('lie'));
      const e = smooth(clamp01(k * 6)) * smooth(clamp01((1 - k) * 6));
      mixPose(P, Q, e);
      let roll;
      if (k < 0.3) roll = smooth(k / 0.3) * Math.PI;
      else if (k < 0.75) roll = Math.PI + Math.sin((k - 0.3) * 30) * 0.3;
      else roll = Math.PI + smooth((k - 0.75) / 0.25) * Math.PI;
      P.hipsRoll += roll * shot.spinDir;
      P.hipsY += Math.max(0, -Math.cos(roll)) * 0.15 * s;
      if (k > 0.2 && k < 0.85) {
        const kk = Math.sin(t * 13);
        for (let i = 0; i < 4; i++) {
          const kick = Math.sin(t * 12 + i * 1.7);
          L[i * 3] = lerp(L[i * 3], (i < 2 ? -0.9 : -0.6) + kick * 0.45, e);
          L[i * 3 + 1] = lerp(L[i * 3 + 1], 0.9 + kick * 0.4, e);
        }
        P.headRoll += kk * 0.2;
        P.tongue = 1;
      }
      P.tailAmp = 0.8;
      P.tailFreq = 14;
    }
    if (shot.shake >= 0) {
      const k = shot.shake / 0.9;
      const env = Math.sin(Math.PI * clamp01(k));
      const f = t * 30;
      P.headRoll += Math.sin(f) * 0.55 * env;
      P.chestRoll += Math.sin(f - 0.7) * 0.4 * env;
      P.hipsRoll += Math.sin(f - 1.4) * 0.3 * env;
      P.tailAmp = 1;
      P.tailFreq = 24;
      ears[0].v += Math.sin(f) * 40 * env * 0.016;
      ears[1].v -= Math.sin(f) * 40 * env * 0.016;
    }
    // A los huesos.
    B.root.position.y = P.rootY;
    B.root.rotation.x = P.rootPitch;
    B.root.rotation.z = st.bank || 0;
    B.hips.position.y = P.hipsY;
    B.hips.rotation.set(P.hipsPitch, 0, P.hipsRoll);
    B.chest.rotation.set(P.chestPitch, 0, P.chestRoll);
    const br = 1 + Math.sin(t * (2.2 + fatigue * 7)) * (0.012 + fatigue * 0.02);
    B.chest.scale.set(br, br, 1);
    B.neck.rotation.set(P.neckPitch, P.neckYaw, 0);
    B.head.rotation.set(P.headPitch, P.headYaw, P.headRoll);
    for (let i = 0; i < 4; i++) {
      const lg = B.legs[i];
      lg.up.rotation.x = L[i * 3];
      lg.lo.rotation.x = L[i * 3 + 1];
      lg.paw.rotation.x = L[i * 3 + 2];
    }
    // Cola con retraso suave en onda (como un látigo flexible) entre segmentos.
    B.tail.forEach((b, i) => {
      const a = P.tailAmp * (0.55 + i * 0.18);
      const wave = Math.sin(t * P.tailFreq - i * 0.68);
      b.rotation.x = (i === 0 ? P.tailCarry : P.tailCurl) + Math.cos(t * P.tailFreq * 0.5 - i * 0.5) * 0.04 * P.tailAmp;
      b.rotation.y = wave * a + (st.turn || 0) * -0.12 * (i + 1) * 0.3;
      b.rotation.z = wave * a * 0.22;
    });
    // Orejas con resorte (rebotan al trotar y al sacudirse).
    const hy = pet.headWorld(tmp).y;
    if (lastHeadY !== null) {
      const vy = (hy - lastHeadY) / Math.max(1e-3, st.dt);
      const ay = (vy - lastHeadVy) / Math.max(1e-3, st.dt);
      lastHeadVy = vy;
      for (const e of ears) {
        e.v += (-60 * e.a - 7 * e.v - ay * 0.05) * st.dt;
        e.a = clampN(e.a + e.v * st.dt, 0.9);
      }
    }
    lastHeadY = hy;
    const down = look.ears === 'down';
    B.earL.rotation.set(down ? 0 : -0.25 * P.earPerk, 0, (down ? 0.18 - P.earPerk * 0.12 : -0.05) + ears[0].a * (down ? 1 : 0.35));
    B.earR.rotation.set(down ? 0 : -0.25 * P.earPerk, 0, (down ? -0.18 + P.earPerk * 0.12 : 0.05) - ears[1].a * (down ? 1 : 0.35));
    // Parpadeo.
    blinkT -= st.dt;
    let eye = 1;
    if (blinkT < 0.12) eye = Math.abs(blinkT - 0.06) / 0.06;
    if (blinkT < 0) blinkT = 2 + Math.random() * 4;
    if (P.tailAmp > 0.7) eye = Math.min(eye, 0.55);
    B.eyes.scale.set(1, Math.max(0.08, eye), 1);
    const tg = P.tongue;
    B.tongue.scale.setScalar(Math.max(0.001, tg));
    B.tongue.rotation.x = Math.sin(t * 9) * 0.12 * tg;
    pet.mesh.material.userData.u.uPulse.value = 0.25 + Math.sin(t * 2 + look.seed * 9) * 0.25;
  }

  return {
    w,
    get busy() { return shot.roll >= 0 || shot.jump >= 0 || shot.shake >= 0; },
    get jumping() { return shot.jump >= 0; },
    onStep(fn) { stepCbs.push(fn); },
    trigger(name, o = {}) {
      if (name === 'jump') { shot.jump = 0; shot.jumpH = o.h ?? 0.5; shot.jumpD = o.d ?? 0.6; }
      if (name === 'roll') { shot.roll = 0; shot.spinDir = Math.random() < 0.5 ? 1 : -1; }
      if (name === 'shake') shot.shake = 0;
    },
    // `st`: { speed, turn, look, excite, bank, want: { sit, lie, bow, rear, sniff, carry, tilt } }
    update(dt, st) {
      t += dt;
      st.dt = dt;
      base(dt, st);
      const want = st.want || {};
      for (const k in w) {
        const rate = k === 'lie' || k === 'sit' ? 3.2 : 6;
        w[k] += ((want[k] ? 1 : 0) - w[k]) * Math.min(1, dt * rate);
        if (w[k] > 0.002) mixPose(P, actionPose(k), smooth(w[k]));
      }
      apply(st);
      if (shot.jump >= 0) { shot.jump += dt; if (shot.jump > shot.jumpD) shot.jump = -1; }
      if (shot.roll >= 0) { shot.roll += dt; if (shot.roll > 2.6) shot.roll = -1; }
      if (shot.shake >= 0) { shot.shake += dt; if (shot.shake > 0.9) shot.shake = -1; }
    },
  };
}

function clampN(x, m) { return Math.max(-m, Math.min(m, x)); }
