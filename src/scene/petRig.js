// Espíritus de mascotas: un cuerpo procedural con esqueleto (una sola malla por mascota) y un animador
// que mezcla marchas (paso, trote, galope, saltitos) con acciones (sentarse, echarse, reverencia de
// juego, pararse en dos patas, olfatear, sacudirse, rodar, saltar). Todo en código, sin modelos.
//
// Convención: la mascota mira hacia +Z; `group.rotation.y` es su rumbo (adelante = (sin h, 0, cos h)).
import * as THREE from 'three';
import { Spring } from './spring.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowTexture } from './textures.js';
import { FURS } from '../../server/looks.js';
import { readPack } from '../meshpack.js';
import { early } from '../early.js';
import { FRAME, SHAPES, field, frontZ, influences, sculpt } from './petShape.js';
import { createTufts, scatter, tuftDetail } from './petFur.js';
import { FACE_BONES, createFace, faceRig } from './petFace.js';
import PETS_URL from '../modelos/mascotas.bin?url';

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
  // Los perros grandes tienen cuerpo de adulto (los demás, de cachorro).
  const grande = kind === 'perro' && (l.adult || (['l', 'xl'].includes(l.size) && l.snout !== 'flat'));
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
    // El abrigo sale del nombre (no del id): quien pasea a tu lado ve a tu mascota vestida igual que vos.
    dress: l.wear ? undefined : seq(hash(`punto·${m.name || ''}`))(),
    wear: l.wear,
    kind,
    build: grande ? 'grande' : kind,
    smile: !!l.smile, // la lengua afuera, contento
    grey: l.grey || 0, // canas en el hocico
    // Sólo para destacadas (server/seed.js): `adult` = cuerpo de adulto aunque no sea grandote; `even` = de un solo color, sin
    // panza ni hocico claros; `flop` = orejas dobladas que se abren para los costados.
    even: l.even || 0,
    flop: l.flop || 0,
    chin: l.chin || 0, // canas sólo en el mentón
    heart: l.heart || 0, // la mancha blanca del pecho, con su puntito negro (Fausto)
    fur,
    fur2,
    coat,
    ears,
    size,
    vibe,
    tail: ['thin', 'fluffy', 'curl', 'bob'].includes(l.tail) ? l.tail : defTail,
    pattern,
    eyes: ['honey', 'dark', 'amber', 'green', 'blue', 'odd'].includes(l.eyes) ? l.eyes : (kind === 'gato' ? 'amber' : 'honey'),
    snout: kind === 'perro' ? ({ long: 1.45, mid: 1.0, flat: 0.45 }[l.snout] ?? (typeof l.snout === 'number' ? l.snout : null) ?? 0.85 + r() * 0.45) : 0.4,
    rim: RIMS[Math.floor(r() * RIMS.length)],
    seed: r(),
  };
}

const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

// Ultra: material físico (reflejos suaves del cielo horneado) y más capas de pelo.
let ultraPets = false;
export function setUltraPets(v) { ultraPets = !!v; }
// Cuántas capas de pelo se dibujan de cerca (0: sólo el pelaje pintado). Lo decide spirits.js según la calidad.
let furLayers = 0;
export function setPetFur(n) { furLayers = n; }
// Navidad: bufandas tejidas además de los collares de cempasúchil y los pañuelos bordados.
let xmasPets = false;
export function setXmasPets(v) { xmasPets = !!v; }

function spiritMaterial(rim, shell = false, shared = null) {
  const mat = ultraPets
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.8 })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  const u = shared ?? { uRim: { value: new THREE.Color(rim).lerp(new THREE.Color('#ffd0a0'), 0.72) }, uPulse: { value: 0 } };
  mat.userData.u = u;
  const own = shell ? { uShell: { value: new THREE.Vector2(0, 0) } } : {};
  mat.userData.shell = own.uShell;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    // aFx: x = luz propia, y = largo del pelo en metros (0: ojos, nariz, abrigo; no llevan pelo).
    sh.vertexShader = `attribute vec2 aFx;\nvarying vec2 vFx;\nvarying vec3 vSpiritPos;\n${shell ? 'uniform vec2 uShell;\n' : ''}${sh.vertexShader}`.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n  vFx = aFx;\n  vSpiritPos = position;',
    );
    if (shell) {
      // Capa de pelo: la malla se infla a lo largo de la normal y se peina hacia atrás y abajo.
      sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', 'transformed += (normal + vec3(0.0, -0.45, -0.6) * uShell.x) * aFx.y * uShell.x;\n#include <skinning_vertex>');
    }
    sh.fragmentShader = `uniform vec3 uRim; uniform float uPulse; varying vec2 vFx; varying vec3 vSpiritPos;
      ${shell ? 'uniform vec2 uShell;' : ''}
      float fh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float fn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), f.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), f.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ${sh.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       // Mechones: ruido estirado a lo largo del cuerpo (se desvanece de lejos para que no titile).
       float px = length(fwidth(vSpiritPos));
       float furK = step(0.0005, vFx.y);
       vec3 fp = vSpiritPos + 40.0;
       fp.y += fp.z * 0.35;
       float strand = 0.5;
       if (furK > 0.5) {
         float a = fn(fp * vec3(170.0, 170.0, 42.0));
         float b = fn(fp * vec3(58.0, 58.0, 15.0));
         strand = mix(0.5, a, clamp(1.35 - px * 230.0, 0.0, 1.0)) * 0.55 + mix(0.5, b, clamp(1.4 - px * 75.0, 0.0, 1.0)) * 0.45;
       }
       ${shell ? `if (furK < 0.5 || fn(fp * vec3(240.0, 240.0, 120.0)) < uShell.y) discard;
       diffuseColor.rgb *= 0.86 + uShell.x * 0.34;` : ''}
       diffuseColor.rgb *= mix(1.0, 0.62 + strand * 0.76, furK);`,
    ).replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 N = normalize(normal);
       float ndv = clamp(abs(dot(N, normalize(vViewPosition))), 0.0, 1.0);
       float edge = 1.0 - ndv;
       float fres = edge * edge * edge;
       // Pelo a contraluz (claro en los filos) y una luz tibia propia: es un espíritu.
       totalEmissiveRadiance += diffuseColor.rgb * (0.2 + vFx.x + fres * ${shell ? '0.25' : '0.55'} * furK + max(0.0, N.y) * 0.12)
         + uRim * (fres * (0.2 + uPulse * 0.35) * furK) * ${shell ? '0.25' : '1.0'};`,
    );
  };
  mat.customProgramCacheKey = () => `spirit-pet-${ultraPets ? 'u' : 'l'}6${shell ? 's' : ''}`;
  return mat;
}

const auraAt = new THREE.Vector3();
const auraCam = new THREE.Vector3();

// ---------- el cuerpo ----------
const LEGS = [[1, 1], [1, -1], [0, 1], [0, -1]];
const BONES = ['root', 'hips', 'chest', 'neck', 'head', 'eyes', 'earL', 'earR', 'tongue', 'tail0', 'tail1', 'tail2', 'tail3', 'tail4',
  ...LEGS.flatMap(([f, sd]) => { const n = `${f ? 'F' : 'H'}${sd > 0 ? 'L' : 'R'}`; return [`up${n}`, `lo${n}`, `paw${n}`]; }), ...FACE_BONES];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));

// Los cuerpos esculpidos (src/modelos/mascotas.bin). Si no bajaran, se esculpen acá mismo, un poco más toscos.
let sculpted = {};
export async function loadPetKit() {
  try {
    // Con la red muy lenta no se espera para siempre.
    const res = await Promise.race([early('pets', () => fetch(PETS_URL)), new Promise((r) => setTimeout(r, 9000, null))]);
    if (res?.ok) sculpted = readPack(await res.arrayBuffer());
  } catch { /* se esculpen al armar la primera de cada especie */ }
}
const bodies = {};
function bodyOf(kind) {
  if (bodies[kind]) return bodies[kind];
  let k = sculpted[kind];
  if (!k) {
    const m = sculpt(kind, 1.35);
    k = { position: Float32Array.from(m.pos), normal: Int8Array.from(m.nor, (v) => Math.round(v * 127)), color: Uint8Array.from(m.col), index: Uint16Array.from(m.idx) };
  }
  const n = k.position.length / 3;
  const skin = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  const on = { head: new Float32Array(n), neck: new Float32Array(n), chest: new Float32Array(n), up: new Float32Array(n), lo: new Float32Array(n), paw: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    influences(SHAPES[kind], k.position[i * 3], k.position[i * 3 + 1], k.position[i * 3 + 2]).forEach(([b, w], q) => {
      skin[i * 4 + q] = BI[b];
      weight[i * 4 + q] = w;
      const g = on[b] || on[b.slice(0, 2)] || on[b.slice(0, 3)];
      if (g) g[i] += w;
    });
  }
  sculpted[kind] = null;
  return (bodies[kind] = { n, pos: k.position, nor: Float32Array.from(k.normal, (v) => v / 127), ao: Float32Array.from({ length: n }, (_, i) => k.color[i * 3] / 255), index: k.index, skin, weight, on });
}

const sm = (a, b, x) => smooth(clamp01((x - a) / (b - a)));
const h3 = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
// Ruido suave con una tabla fija (se pide decenas de miles de veces por mascota: nada de senos).
const LAT = Float32Array.from({ length: 4096 }, (_, i) => h3(i % 16, (i >> 4) % 16, i >> 8));
function noise3(x, y, z) {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
  let fx = x - ix; let fy = y - iy; let fz = z - iz;
  fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz);
  const a = ix & 15; const b = (ix + 1) & 15;
  const c = (iy & 15) << 4; const d = ((iy + 1) & 15) << 4;
  const e = (iz & 15) << 8; const f = ((iz + 1) & 15) << 8;
  const p0 = LAT[a + c + e] + (LAT[b + c + e] - LAT[a + c + e]) * fx;
  const p1 = LAT[a + d + e] + (LAT[b + d + e] - LAT[a + d + e]) * fx;
  const p2 = LAT[a + c + f] + (LAT[b + c + f] - LAT[a + c + f]) * fx;
  const p3 = LAT[a + d + f] + (LAT[b + d + f] - LAT[a + d + f]) * fx;
  const q0 = p0 + (p1 - p0) * fy;
  return q0 + (p2 + (p3 - p2) * fy - q0) * fz;
}

const LID_SOFT = new THREE.Color('#a58a78');
export function createPet(look) {
  const s = look.size;
  const kind = SHAPES[look.build] ? look.build : SHAPES[look.kind] ? look.kind : 'perro';
  const cat = kind === 'gato';
  const bunny = kind === 'otro';
  const big = kind === 'grande';
  const FZ = big ? 0.045 : 0; // cuánto más adelante tiene la cara
  const { H, legU, legL, bodyL, headUp, legX } = FRAME[kind];
  const prims = SHAPES[kind];
  const body = bodyOf(kind);
  const bones = [];
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x * s, y * s, z * s);
    parent?.add(b);
    bones.push(b);
    return b;
  };
  const earDown = !cat && !bunny && look.ears === 'down';
  const EAR = cat ? [0.076, 0.112, -0.012] : bunny ? [0.04, 0.112, -0.015] : earDown ? (big ? [0.072, 0.1, -0.028] : [0.108, 0.098, -0.02]) : big ? [0.06 + 0.012 * look.flop, 0.07 - 0.012 * look.flop, -0.022] : [0.078, 0.112, -0.015];

  const root = bone('root', null, 0, 0, 0);
  const hips = bone('hips', root, 0, H, -bodyL / 2);
  const chest = bone('chest', hips, 0, 0.02, bodyL);
  const neck = bone('neck', chest, 0, 0.07, 0.1);
  const head = bone('head', neck, 0, headUp, 0.05);
  const headY = H + 0.09 + headUp;
  const headZ = bodyL / 2 + 0.15;

  // El hocico se estira o se achata: se corre hacia adelante lo que está delante de la cara (también nariz y boca).
  const L = bunny ? 1 : cat ? 1 : look.snout < 0.8 ? 0.5 : look.snout > 1.3 ? 1.42 : lerp(0.82, 1.14, clamp01((look.snout - 0.8) / 0.5));
  const Z0 = big ? 0.45 : 0.4;
  const warpZ = (y, z) => (L === 1 || z < Z0 ? z : Z0 + (z - Z0) * lerp(1, L, 1 - sm(0.69, 0.745, y)));
  const eyeAt = cat ? [0.063, 0.636] : bunny ? [0.076, 0.528] : big ? [0.049, 0.716] : [0.06, 0.708];
  const eyeR = cat ? 0.036 : bunny ? 0.03 : big ? 0.0245 : 0.034;
  const front = (x, y) => { const z = frontZ(prims, x, y) ?? 0.4; return warpZ(y, z); };

  const eyes = bone('eyes', head, 0, eyeAt[1] - headY, 0.08);
  const earL = bone('earL', head, ...EAR);
  const earR = bone('earR', head, -EAR[0], EAR[1], EAR[2]);
  const mouthY = cat ? 0.58 : bunny ? 0.462 : big ? 0.628 : 0.622;
  const mouthZ = front(0, mouthY);
  const tongue = bone('tongue', head, 0, mouthY - headY, mouthZ - headZ - 0.014);
  const tail = [];
  const bob = bunny || look.tail === 'bob';
  const tailLen = (bob ? 0.09 : cat ? 0.46 : look.tail === 'curl' ? 0.28 : big ? 0.42 : 0.33) / 5;
  let tp = bone('tail0', hips, 0, 0.07, -0.13);
  tail.push(tp);
  for (let i = 1; i < 5; i++) { tp = bone(`tail${i}`, tp, 0, 0, -tailLen); tail.push(tp); }
  const legs = [];
  for (const [f, side] of LEGS) {
    const parent = f ? chest : hips;
    const n = `${f ? 'F' : 'H'}${side > 0 ? 'L' : 'R'}`;
    const up = bone(`up${n}`, parent, side * legX, f ? -0.06 : -0.03, f ? 0.04 : -0.02);
    const lo = bone(`lo${n}`, up, 0, -legU, 0);
    const paw = bone(`paw${n}`, lo, 0, -legL, 0);
    legs.push({ up, lo, paw, front: f, side });
  }
  // La cara (petFace.js): ojos, párpados, cejas, comisuras y mandíbula, colgados de la cabeza. La lengua va con la mandíbula.
  const noseY = cat ? 0.608 : bunny ? 0.488 : big ? 0.688 : 0.678;
  const eyeZ = front(eyeAt[0], eyeAt[1]) - eyeR * (cat ? 0.5 : 0.56);
  const mouthW = cat || bunny ? 0.024 : 0.04;
  const rig = faceRig({ ex: eyeAt[0], ey: eyeAt[1], ez: eyeZ, R: eyeR, w: mouthW, yc: noseY - (cat || bunny ? 0.021 : 0.045), front, small: cat || bunny });
  const faceB = {};
  for (const n of FACE_BONES) {
    const sd = n.endsWith('L') ? 1 : -1;
    const at = n === 'jaw' ? rig.at.jaw : n.startsWith('brow') ? rig.at.brow(sd) : n.startsWith('corn') ? rig.at.corn(sd) : rig.at.eye(sd);
    faceB[n] = bone(n, head, at[0], at[1] - headY, at[2] - headZ);
  }
  faceB.jaw.add(tongue);
  tongue.position.sub(faceB.jaw.position);
  // Reparte lo que era de la cabeza entre los huesos de la cara. `jaw`: fuerza cuánto lleva la mandíbula.
  const pull = new Float32Array(5);
  const PULL = ['browL', 'browR', 'cornL', 'cornR', 'jaw'].map((n) => BI[n]);
  const faceSkin = (x, y, z, si, sw, o, jaw) => {
    const sum = rig.pull(x, y, z, pull, jaw);
    if (!sum) return;
    let h = -1;
    for (let q = 0; q < 4; q++) if (sw[o + q] > 0 && si[o + q] === BI.head) h = q;
    if (h < 0) return;
    const all = [];
    const W = sw[o + h];
    for (let q = 0; q < 4; q++) if (sw[o + q] > 0) all.push([si[o + q], q === h ? W * (1 - sum) : sw[o + q]]);
    for (let q = 0; q < 5; q++) if (pull[q]) all.push([PULL[q], pull[q] * W]);
    all.sort((a, b) => b[1] - a[1]);
    all.length = Math.min(4, all.length);
    const tot = all.reduce((a, b) => a + b[1], 0);
    for (let q = 0; q < 4; q++) { si[o + q] = all[q] ? all[q][0] : 0; sw[o + q] = all[q] ? all[q][1] / tot : 0; }
  };
  const faced = (body.faced ||= {})[L.toFixed(2)] ||= (() => {
    const skin = body.skin.slice();
    const weight = body.weight.slice();
    for (let i = 0; i < body.n; i++) {
      const y = body.pos[i * 3 + 1];
      if (body.on.head[i] > 0.5) faceSkin(body.pos[i * 3], y, warpZ(y, body.pos[i * 3 + 2]), skin, weight, i * 4);
    }
    return { skin, weight };
  })();
  root.updateMatrixWorld(true);

  // ---------- colores ----------
  const F = new THREE.Color(look.fur);
  if (look.even) F.lerp(new THREE.Color('#17161b'), 0.6 * look.even); // negro de verdad, no marrón oscuro
  const hsl = {};
  F.getHSL(hsl);
  const white = new THREE.Color('#f7efe2');
  const dark = new THREE.Color('#1c1512');
  const pink = new THREE.Color('#e88a97');
  const light = F.clone().lerp(white, hsl.l < 0.3 ? 0.2 : 0.48);
  const shade = F.clone().multiplyScalar(0.72).lerp(new THREE.Color('#5a2f1c'), 0.12);
  const pat = look.pattern || 'solid';
  const S2 = look.fur2
    ? new THREE.Color(look.fur2)
    : (pat === 'mask' || pat === 'tabby' || pat === 'sable')
      ? F.clone().lerp(new THREE.Color('#21150e'), hsl.l < 0.22 ? -0.45 : 0.68)
      : (pat === 'spots' || pat === 'patches' || pat === 'eye') && hsl.l > 0.72
        ? new THREE.Color('#2e2520')
        : white;
  const calicoOrange = new THREE.Color('#d97534');
  const calicoDark = new THREE.Color('#2b221e');
  const seed = look.seed * 17;
  const ink = dark.clone().lerp(F, 0.12);
  const c0 = new THREE.Color();
  // El pelaje en un punto del cuerpo (medidas de tamaño 1). `hd`, `lo`, `pw`: cuánto es de la cabeza, la caña o la pata.
  const paint = (out, x, y, z, nx, ny, nz, hd, lo, pw) => {
    const n1 = noise3(x * 13 + seed, y * 13, z * 13);
    const n2 = noise3(x * 34 - seed, y * 34, z * 34);
    const ax = Math.abs(x);
    const wob = (n1 - 0.5) * 0.05 + (n2 - 0.5) * 0.02;
    out.copy(F);
    // Lomo más oscuro, panza, pecho y hocico más claros.
    out.lerp(shade, sm(0.25, 0.95, ny) * (0.55 - hd * 0.25));
    out.lerp(light, sm(0.15, 0.85, -ny) * 0.75 * (1 - pw) * (1 - look.even));
    const snoutK = bunny ? 0 : hd * sm(0.4 + FZ, 0.44 + FZ, z) * (1 - sm(headY + 0.012, headY + 0.04, y + wob * 0.4));
    if (pat !== 'mask') out.lerp(light, snoutK * (pat === 'sable' ? 0.25 : 0.7) * (1 - look.even));
    const bib = (1 - hd) * sm(0.1, 0.45, nz) * sm(0.1, 0.16, z) * (1 - sm(0.052, 0.085, ax + wob));
    const socks = Math.max(pw, lo * (1 - sm(0.1, 0.15, y + wob)));
    if (pat === 'solid' && look.fur2) {
      // Liso con sombras de otro color (como un ovejero): lomo, melena, orejas y la punta del hocico.
      const back = sm(-0.05, 0.75, ny + wob * 6) * (1 - lo) * (1 - pw) * (1 - hd * 0.55);
      const mane = (1 - hd) * (1 - lo) * sm(H + 0.02, H + 0.1, y + wob) * 0.55;
      out.lerp(S2, Math.min(0.9, Math.max(back * 0.8, mane) * (0.75 + n2 * 0.5)));
      out.lerp(ink, hd * sm(0.435, 0.475, z + wob * 0.3) * (1 - sm(headY + 0.02, headY + 0.05, y)) * 0.55);
      out.lerp(S2, hd * sm(0.5, 1, ny) * 0.4);
    } else if (pat === 'sable') {
      // Ovejero: manto oscuro que se esfuma en el costado, melena y cuello oscuros, patas y panza doradas; en la cara, cejas
      // claras, una sombra en la frente y los labios negros.
      const back = sm(H - 0.02, H + 0.11, y + wob * 2.4) * (1 - lo) * (1 - pw) * (1 - hd);
      const mane = (1 - hd) * sm(H - 0.05, H + 0.09, y + wob * 2) * sm(0.01, 0.07, ax + wob * 1.5) * sm(0.02, 0.16, z);
      const throat = (1 - hd * 0.6) * sm(H + 0.05, H + 0.12, y + wob) * (1 - sm(0.36, 0.41, z)) * 0.85;
      out.lerp(S2, Math.min(0.94, Math.max(back * 0.88, mane, (1 - hd) * throat) * (0.72 + n2 * 0.5)));
      out.lerp(S2, hd * sm(0.06, 0.1, ax + wob * 0.5) * (1 - sm(0.36, 0.42, z)) * 0.95); // detrás de los cachetes
      out.lerp(S2, hd * sm(headY + 0.05, headY + 0.1, y) * (1 - sm(0.012, 0.04, ax + wob * 0.4)) * 0.55); // frente
      const lip = hd * sm(0.45, 0.5, z) * (1 - sm(headY - 0.052, headY - 0.036, y + wob * 0.12));
      out.lerp(ink, lip * 0.6);
      const br = Math.hypot(ax - eyeAt[0] + 0.008, (y - eyeAt[1] - eyeR * 1.75) * 1.7);
      out.lerp(light, hd * (1 - sm(0.008, 0.024, br)) * sm(0.3, 0.38, z) * 0.75);
    } else if (pat === 'tuxedo') {
      out.lerp(S2, Math.max(bib, snoutK, socks * (y < 0.11 ? 1 : 0.6), (1 - hd) * sm(0.45, 0.8, -ny) * (1 - lo)));
    } else if (pat === 'socks') {
      out.lerp(S2, Math.max(pw, lo * (1 - sm(0.13, 0.17, y + wob))));
    } else if (pat === 'spots') {
      out.lerp(S2, sm(0.62, 0.68, noise3(x * 19 + seed, y * 19, z * 19)) * (1 - snoutK));
    } else if (pat === 'patches') {
      out.lerp(S2, sm(0.52, 0.56, noise3(x * 6.5 + seed, y * 6.5, z * 6.5 + 3) + (n2 - 0.5) * 0.08));
    } else if (pat === 'calico') {
      const p1 = noise3(x * 8 + seed, y * 8, z * 8);
      const p2 = noise3(x * 8 - seed, y * 8 + 9, z * 8 + 5);
      out.copy(hsl.l > 0.5 ? F : white);
      const top = sm(H * 0.6, H * 0.8, y + wob) * (1 - snoutK);
      out.lerp(look.fur2 ? S2 : calicoOrange, sm(0.5, 0.54, p1) * top);
      out.lerp(hsl.l < 0.35 ? F : calicoDark, sm(0.56, 0.6, p2) * top);
    } else if (pat === 'tabby') {
      // Rayas que bajan del lomo, anillos en las patas y la "M" en la frente.
      const bodyS = Math.sin(z * 62 + ax * 16 + (n1 - 0.5) * 5) * (1 - hd) * (1 - lo) * sm(H * 0.62, H * 0.95, y);
      const legS = Math.sin(y * 95 + (n1 - 0.5) * 3) * Math.max(lo, pw * 0.4);
      const brow = Math.sin(ax * 105 + 1.4 + (y - headY) * 14) * hd * sm(headY + 0.055, headY + 0.085, y);
      const cheek = Math.sin((y - headY) * 120 + ax * 30) * hd * sm(0.085, 0.11, ax) * 0.8;
      out.lerp(S2, sm(0.1, 0.55, Math.max(bodyS, legS * 0.8, brow, cheek)) * 0.8);
      out.lerp(S2, sm(0.86, 0.98, ny) * (1 - sm(0.008, 0.026, ax)) * 0.7 * (1 - hd));
    } else if (pat === 'bicolor') {
      const low = 1 - sm(H * 0.84, H * 0.94, y + wob * 0.8);
      out.lerp(S2, Math.max(low * (1 - hd), bib, snoutK, hd * (1 - sm(0.01, 0.026, ax + wob * 0.3)) * sm(0.33, 0.4, z), hd * (1 - sm(headY - 0.045, headY - 0.015, y))));
    } else if (pat === 'mask') {
      const f = hd * sm(0.35, 0.41, z + wob * 0.4) * (1 - sm(headY + 0.05, headY + 0.095, y + wob * 0.4));
      out.lerp(S2, Math.max(f, cat ? Math.max(pw, lo * 0.85) : pw * 0.7));
    } else if (pat === 'eye') {
      out.lerp(S2, hd * (1 - sm(0.055, 0.068, Math.hypot(x - eyeAt[0], (y - eyeAt[1]) * 0.9, (z - 0.42) * 0.5) + wob * 0.3)));
      out.lerp(S2, pw * 0.8);
    }
    if (look.grey) out.lerp(white, look.grey * hd * sm(0.42, 0.5, z) * (1 - sm(headY - 0.04, headY - 0.004, y + wob * 0.5)) * (0.55 + n2 * 0.6));
    if (look.chin) out.lerp(white, look.chin * hd * sm(0.4, 0.46, z) * (1 - sm(headY - 0.082, headY - 0.066, y + wob * 0.3)) * (0.45 + n2 * 0.7));
    if (look.heart) {
      const hx = x + (n2 - 0.5) * 0.018;
      const hy = y - 0.335 + (n1 - 0.5) * 0.02;
      const m = (1 - hd) * sm(0.2, 0.5, nz) * sm(0.2, 0.25, z);
      out.lerp(white, m * (1 - sm(0.8, 1.15, Math.hypot(hx / 0.05, hy / 0.036))) * 0.95);
      out.lerp(F, m * (1 - sm(0.7, 1.2, Math.hypot(hx / 0.014, (hy + 0.006) / 0.018))));
    }
    // Delineado alrededor de los ojos y rubor en los cachetes.
    if (hd > 0.5 && nz > 0) {
      const de = Math.hypot(ax - eyeAt[0], y - eyeAt[1]);
      out.lerp(ink, (1 - sm(eyeR * 0.95, eyeR * 1.42, de)) * 0.72);
      const db = Math.hypot(ax - eyeAt[0] - 0.02, y - eyeAt[1] + 0.056);
      out.lerp(pink, (1 - sm(0.006, 0.03, db)) * (big ? 0.06 : hsl.l > 0.3 ? 0.3 : 0.14));
    }
    // Pintitas de color distinto, para que no sea un color plano.
    out.multiplyScalar(0.93 + n2 * 0.14);
    return out;
  };

  // ---------- pelaje ----------
  const coat = look.coat;
  const furLen = coat === 'fluffy' ? 0.021 : coat === 'curly' ? 0.02 : coat === 'short' ? 0.006 : 0.013;
  const puff = coat === 'fluffy' ? 0.017 : coat === 'curly' ? 0.014 : coat === 'short' ? -0.004 : 0.002;
  const parts = [];
  const push = (g, fx) => {
    const n = g.attributes.position.count;
    if (typeof fx === 'number') { const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a[i * 2] = fx; fx = a; }
    g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  // Mechones: dónde van, qué largo tienen y para dónde se peinan (medidas de tamaño 1).
  const tufts = createTufts();
  const vP = new THREE.Vector3(); const vN = new THREE.Vector3(); const vD = new THREE.Vector3();
  const comb = (n, x, y, z) => { vD.set(x, y, z).addScaledVector(n, -(n.x * x + n.y * y + n.z * z)); return vD.lengthSq() < 1e-5 ? vD.set(0, -1, 0) : vD.normalize(); };
  const cr = new THREE.Color(); const ct = new THREE.Color();
  const longK = (coat === 'fluffy' ? 1 : 0.5) * (cat ? 0.72 : bunny ? 0.6 : 1);
  const hairAt = (i) => { // [largo, separación]
    const { pos, nor, on } = body;
    const y = pos[i * 3 + 1]; const z = pos[i * 3 + 2]; const ax = Math.abs(pos[i * 3]);
    const ny = nor[i * 3 + 1]; const nz = nor[i * 3 + 2];
    const hd = on.head[i];
    if (on.paw[i] > 0.3) return 0;
    if (hd > 0.5) {
      const behind = 1 - sm(0.355 + FZ, 0.4 + FZ, z); // atrás de los ojos
      const cheek = sm(0.045, 0.075, ax) * (1 - sm(headY + 0.01, headY + 0.05, y));
      const L1 = behind * lerp(0.024, 0.052, cheek);
      return L1 > 0.022 ? L1 : 0;
    }
    if (on.lo[i] > 0.4) return coat === 'fluffy' && nz < -0.35 && y > 0.1 ? 0.03 : 0; // flecos atrás de las patas
    const neckK = Math.max(on.neck[i], on.chest[i] * sm(0.05, 0.7, nz) * sm(0.12, 0.2, z));
    const pants = on.up[i] * sm(0.1, 0.8, -nz) * (z < 0 ? 1 : 0.7);
    const belly = sm(0.2, 0.8, -ny);
    if (coat === 'normal' && neckK < 0.3 && pants < 0.3) return 0;
    return 0.042 + 0.034 * neckK + 0.02 * pants + 0.016 * belly;
  };
  const bodyTufts = (P, N, C) => {
    const D = tuftDetail();
    const key = `${coat === 'fluffy'}${D}`;
    const list = (body.tufts ||= {})[key] ||= scatter(body.n, body.pos, (i) => { const h = hairAt(i); return h ? (0.0075 + h * 0.34) * (2 - D) : 0; });
    for (const i of list) {
      const o = i * 3;
      const x = body.pos[o]; const y = body.pos[o + 1]; const z = body.pos[o + 2];
      const rnd = h3(x * 40 + seed, y * 40, z * 40); const rn2 = h3(z * 50, x * 50 + seed, y * 50);
      vN.set(N.getX(i), N.getY(i), N.getZ(i)).normalize();
      vP.set(P[o], P[o + 1], P[o + 2]);
      const hd = body.on.head[i] > 0.5; const lo = body.on.lo[i] > 0.4;
      if (hd) comb(vN, Math.sign(x) * 0.3, -0.55 - 0.4 * sm(0.05, 0.08, Math.abs(x)), -0.75);
      else if (lo) comb(vN, 0, -0.8, -0.6);
      else comb(vN, (rnd - 0.5) * 0.3, -0.62 - 0.5 * body.on.up[i], -0.85);
      const len = hairAt(i) * longK * (1.2 + 0.6 * rnd);
      cr.setRGB(C[o], C[o + 1], C[o + 2]);
      ct.copy(cr).multiplyScalar(1.1 + 0.42 * (rn2 - 0.4)).lerp(light, 0.1 * rn2 * sm(0.08, 0.3, cr.g));
      tufts.add(vP, vN, vD, len * s, (0.011 + len * 0.13) * (2 - D) * s, cr, ct, [0, 1, 2, 3].map((q) => faced.skin[i * 4 + q]), [0, 1, 2, 3].map((q) => faced.weight[i * 4 + q]),
        { lift: hd ? 0.26 : 0.2 + 0.16 * rn2, curl: (rn2 - 0.5) * 0.5, fuzz: 0.006 * s, fine: len > 0.075 });
    }
  };
  {
    const { n, pos, nor, ao, on } = body;
    const P = new Float32Array(n * 3);
    const C = new Float32Array(n * 3);
    const fx = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const x = pos[o]; const y = pos[o + 1]; const z = pos[o + 2];
      const nx = nor[o]; const ny = nor[o + 1]; const nz = nor[o + 2];
      const hd = on.head[i]; const lo = on.lo[i]; const pw = on.paw[i];
      const face = hd * sm(0.33 + FZ * 0.6, 0.41 + FZ * 0.4, z);
      const long = (1 - pw * 0.92) * (1 - lo * (coat === 'fluffy' ? 0.35 : 0.6)) * (1 - face * 0.97);
      // Los peludos tienen más en el pecho, el cuello, los cachetes y la panza.
      const ruff = coat === 'fluffy' ? 1 + 0.9 * Math.max(on.neck[i], on.chest[i] * sm(0, 0.6, nz)) + 0.5 * sm(0.3, 0.8, -ny) : 1;
      let off = puff * long * ruff;
      if (coat === 'fluffy') off += (Math.sin(x * 58 + Math.sin(y * 23 + seed) * 1.6) * Math.sin(y * 36 + z * 22 + Math.sin(x * 30)) * 0.0075) * long * ruff;
      if (coat === 'curly') off += (Math.sin(x * 78 + seed) * Math.sin(y * 78 + 1.3) * Math.sin(z * 78) * 0.0105) * Math.max(long, 0.25 * hd);
      P[o] = (x + nx * off) * s;
      P[o + 1] = (y + ny * off * (y < 0.05 ? 0 : 1)) * s;
      P[o + 2] = (warpZ(y, z) + nz * off) * s;
      paint(c0, x, y, z, nx, ny, nz, hd, lo, pw).multiplyScalar(0.4 + 0.6 * ao[i]).toArray(C, o);
      fx[i * 2 + 1] = furLen * long * (0.8 + 0.2 * ruff) * s;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(body.nor.slice(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(faced.skin.slice(), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(faced.weight.slice(), 4));
    g.setIndex(new THREE.BufferAttribute(body.index, 1));
    if (coat === 'fluffy' || coat === 'curly' || L !== 1) g.computeVertexNormals();
    push(g, fx);
    if (coat === 'fluffy' || coat === 'normal') bodyTufts(P, g.attributes.normal, C);
  }

  // Piezas sueltas (ojos, orejas, nariz, abrigo), en medidas de tamaño 1 y pegadas a un hueso.
  const Cw = new THREE.Color();
  const add = (g, b, color, glow = 0, fur = 0) => {
    const p = g.attributes.position;
    const nr = g.attributes.normal;
    const n = p.count;
    const col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const fx = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      let gl = glow;
      if (typeof color === 'function') { const r = color(Cw, p.getX(i), p.getY(i), p.getZ(i), nr.getX(i), nr.getY(i), nr.getZ(i)); if (typeof r === 'number') gl = r; } else Cw.copy(color);
      Cw.toArray(col, i * 3);
      si[i * 4] = typeof b === 'number' ? b : 0;
      sw[i * 4] = 1;
      if (typeof b === 'function') b(p.getZ(i), si, sw, i * 4, p.getX(i), p.getY(i));
      fx[i * 2] = gl;
      fx[i * 2 + 1] = (typeof fur === 'function' ? fur(p.getX(i), p.getY(i), p.getZ(i)) : fur) * s;
    }
    g.scale(s, s, s);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    push(g, fx);
  };
  const lidOpen = cat ? 0.98 : big ? 0.92 : 1.02; // cuánto más arriba del medio queda el párpado, despierta
  const ball = (r, seg = 10) => new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.7)));

  // Ojos: grandes y húmedos, hundidos en la cara (se ve sólo el frente), con iris, pupila y dos brillos.
  const EYE_HEX = { honey: '#8f5a28', dark: '#6b3d20', amber: '#d9a13a', green: '#5aa860', blue: '#5aa9e0' };
  for (const sd of [-1, 1]) {
    const hex = bunny ? '#4a2c22' : look.eyes === 'odd' ? (sd > 0 ? EYE_HEX.blue : EYE_HEX.amber) : (EYE_HEX[look.eyes] || (cat ? EYE_HEX.amber : EYE_HEX.honey));
    const iris = new THREE.Color(hex);
    const ex = sd * eyeAt[0];
    const ez = eyeZ;
    const q = sd > 0 ? 'L' : 'R';
    const yaw = sd * (bunny ? 0.75 : cat ? 0.3 : 0.34);
    const g = ball(eyeR, 22);
    g.scale(1, cat ? 0.98 : 1.06, 0.86);
    // La pupila de los perros es enorme; la de los gatos, un óvalo parado.
    add(g, BI[`eye${q}`], (c, x, y, z) => {
      const X = (x / eyeR) - Math.sin(yaw) * 0.55;
      const Y = y / eyeR;
      if (z < 0) { c.copy(dark); return 0; }
      const r = Math.hypot(X, Y);
      const pr = cat ? Math.hypot(X / 0.62, Y / 1.05) : r;
      c.copy(iris).multiplyScalar(0.75 + 0.75 * clamp01(0.5 - Y * 0.9));
      c.lerp(dark, sm(0.6, 0.76, r));
      c.lerp(dark, 1 - sm(cat ? 0.4 : 0.42, cat ? 0.5 : 0.54, pr));
      return 0.22 * (1 - sm(0.6, 0.8, r));
    });
    g.translate(ex * s, eyeAt[1] * s, ez * s);
    // Párpados: el de arriba le da una mirada mansa; el de abajo está guardado y sube al sonreír. El borde, más oscuro.
    for (const top of [true, false]) {
      const lid = new THREE.SphereGeometry(eyeR * (top ? 1.1 : 1.085), 18, 9, 0, TAU, top ? 0 : Math.PI * 0.5, Math.PI * 0.5);
      if (top) lid.scale(1, cat ? 1.02 : 1.06, 0.98).rotateX(-lidOpen).rotateZ(-sd * (cat ? -0.09 : 0.08));
      else lid.scale(1, cat ? 1.02 : 1.06, 0.95).rotateX(1.2);
      lid.translate(ex, eyeAt[1], ez);
      let i = 0;
      add(lid, BI[`lid${top ? 'U' : 'D'}${q}`], (c, x, y) => {
        const row = Math.floor(i++ / 19);
        paint(c, x, eyeAt[1] + eyeR * 1.75, 0.42 + FZ, 0, 0.2, 0.2, 1, 0, 0).multiplyScalar(0.86);
        if (pat === 'sable') c.copy(F).multiplyScalar(0.62); // sin la manchita clara de la ceja
        // En un pelaje negro, el párpado va un tono más claro: si no, con los ojos cerrados no se ve la pestaña.
        const lum = c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
        if (lum < 0.09) c.lerp(LID_SOFT, (0.09 - lum) * 2.3);
        if (row === (top ? 9 : 0)) c.lerp(ink, 0.55);
      }, 0, 0.002);
      // La pestaña: una línea finita en el borde. Con los ojos cerrados es lo que los dibuja («^» o «‿»).
      const lash = new THREE.TorusGeometry(eyeR * (top ? 1.1 : 1.085), eyeR * 0.055, 5, 20, Math.PI).rotateX(Math.PI / 2);
      lash.scale(1, 1, top ? 0.98 : 0.95).rotateX(top ? -lidOpen : 1.2);
      if (top) lash.rotateZ(-sd * (cat ? -0.09 : 0.08));
      add(lash.translate(ex, eyeAt[1], ez), BI[`lid${top ? 'U' : 'D'}${q}`], ink);
    }
    const shine = (dx, dy, r, k) => { const b = ball(r, 7); b.translate(ex + dx, eyeAt[1] + dy, ez + Math.sqrt(Math.max(0, (eyeR * 0.88) ** 2 - dx * dx - dy * dy)) * 0.94); add(b, BI[`eye${q}`], white, k); };
    const es = eyeR / 0.034;
    shine((sd * 0.002 - 0.009) * es, 0.0125 * es, 0.0062 * es * (big ? 0.85 : 1), 0.35);
    shine((sd * 0.002 + 0.0085) * es, -0.0095 * es, 0.003 * es, 0.1);
  }
  // Nariz: triangulito redondeado, húmedo.
  const noseZ = front(0, noseY);
  {
    const [w, h, d] = cat ? [0.0135, 0.0095, 0.009] : bunny ? [0.012, 0.0085, 0.008] : big ? [0.0275, 0.0215, 0.021] : [0.0275, 0.0205, 0.019];
    const g = ball(1, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * w * (1 + 0.32 * p.getY(i)), p.getY(i) * h, p.getZ(i) * d);
    g.computeVertexNormals();
    g.translate(0, noseY, noseZ + d * 0.15);
    const noseCol = cat || bunny ? pink.clone().lerp(F, hsl.l < 0.3 ? 0.35 : 0.08) : dark.clone().lerp(F, 0.06);
    add(g, BI.head, noseCol, 0.06);
    if (!cat && !bunny) {
      const b = ball(0.0055, 6);
      b.scale(1.7, 0.7, 0.6);
      b.translate(-0.006, noseY + 0.011, noseZ + d * 0.98);
      add(b, BI.head, white, 0.7);
    }
  }
  // Boca: una línea que baja de la nariz y se abre en una sonrisa chiquita.
  {
    const w = mouthW;
    const yc = noseY - (cat || bunny ? 0.021 : 0.045);
    const on = (x, y) => new THREE.Vector3(x, y, front(x, y) + 0.0002);
    const stick = (jaw) => (z, si, sw, o, x, y) => { si[o] = BI.head; faceSkin(x, y, z, si, sw, o, typeof jaw === 'function' ? jaw(x) : jaw); };
    const line = [on(0, noseY - 0.012), on(0, (noseY + yc) / 2 - 0.004), on(0, yc)];
    const col = dark.clone().lerp(F, hsl.l < 0.25 ? 0 : 0.18);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 5, 0.0021, 5), stick(0), col);
    for (const sd of [-1, 1]) {
      const pts = [0, 0.3, 0.62, 1].map((t) => on(sd * w * t, yc - Math.sin(t * Math.PI * 0.8) * w * 0.28 + t * t * w * 0.22));
      const curve = new THREE.CatmullRomCurve3(pts);
      add(new THREE.TubeGeometry(curve, 9, 0.0023, 5), stick(0), col); // el labio de arriba
      add(new THREE.TubeGeometry(curve, 9, 0.0021, 5), stick((x) => rig.arc(x)), col); // y el de abajo, que baja con la mandíbula
    }
    // Adentro de la boca: cerrada es una rayita; al abrirse, arriba está oscuro y abajo asoma la lengua.
    const [NU, NV] = [18, 8];
    const inside = new THREE.PlaneGeometry(1, 1, NU, NV);
    const ip = inside.attributes.position;
    const inr = inside.attributes.normal;
    for (let i = 0; i < ip.count; i++) {
      const x = (ip.getX(i) * 2) * w * 0.99;
      const v = 0.5 - ip.getY(i);
      const y = rig.line(x) - v * 0.0008;
      ip.setXYZ(i, x, y, front(x, y) + 0.0012);
      inr.setXYZ(i, x * 6, -0.15, 0.95);
    }
    const deep = new THREE.Color('#3a1018');
    const wet = new THREE.Color('#d9707c');
    let i = 0;
    let k = 0;
    add(inside, (z, si, sw, o, x) => { const v = Math.floor(k++ / (NU + 1)) / NV; si[o] = BI.head; faceSkin(x, rig.line(x), z, si, sw, o, v * rig.arc(x)); }, (c, x) => {
      const v = Math.floor(i++ / (NU + 1)) / NV;
      c.copy(deep).lerp(wet, sm(0.42, 0.62, v) * (1 - sm(0.45, 0.85, Math.abs(x) / w)) * (1 - 0.3 * (1 - sm(0.001, 0.005, Math.abs(x)))));
    }, 0.03);
  }
  // Bigotes.
  if (cat || bunny) {
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      const y = mouthY + 0.024 - k * 0.0085;
      const a = new THREE.Vector3(sd * 0.036, y, front(sd * 0.036, y) - 0.002);
      const b = a.clone().add(new THREE.Vector3(sd * 0.05, 0.007 - k * 0.006, 0.012));
      const c = a.clone().add(new THREE.Vector3(sd * 0.1, 0.004 - k * 0.016, -0.004));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, c]), 6, 0.0011, 4), BI.head, white, 0.35);
    }
  }
  // Hasta dónde llega la cabeza de costado, en (y, z). Más abajo del cachete sigue derecho.
  const headPrims = prims.filter((q) => q.bone === 'head');
  const sideX = (y, z) => { let x = 0.3; for (let q = 0; q < 30; q++) { const d = field(headPrims, x, Math.max(y, headY - 0.045), Math.min(z, headZ + 0.05)); if (d < 0.0006) break; x -= d * 0.9; if (x < 0.1) return 0.1; } return x; };
  const puffHead = Math.max(0, puff) * 1.25 + (coat === 'fluffy' ? 0.006 : 0);
  // Orejas del perro grande: salen para el costado, se doblan y caen en punta, con flecos largos si es peludo.
  const foldedEar = (sd, bi, outer) => {
    const H0 = new THREE.Vector3(sd * EAR[0], headY + EAR[1], headZ + EAR[2]);
    const line = new THREE.CatmullRomCurve3([[-0.012, -0.022, 0], [0.024, 0.02, 0.004], [0.06, 0.008, 0.012], [0.08, -0.05, 0.022], [0.082, -0.122, 0.034]].map(([a, b, c]) => new THREE.Vector3(sd * a, b, c).add(H0)));
    const W = (t) => 0.064 * Math.sqrt(Math.min(1, t * 9)) * (1 - 0.86 * smooth(clamp01((t - 0.35) / 0.65)));
    const wide = new THREE.Vector3(-sd * 0.5, 0, 0.87); // de atrás-afuera hacia adelante-adentro
    const [RA, SEG] = [12, 14];
    const frame = (t) => { const c = line.getPoint(t); const T = line.getTangent(t); const n = new THREE.Vector3().crossVectors(wide, T).multiplyScalar(sd).normalize(); if (n.x * sd < 0 && n.y < 0) n.negate(); return { c, T, n }; };
    const g = new THREE.CylinderGeometry(1, 1, 1, RA, SEG, true);
    const p = g.attributes.position;
    const T0 = [];
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i);
      const { c, n } = frame(Math.min(0.999, t));
      const w = Math.max(0.0015, W(t));
      const cx = p.getX(i); const cz = p.getZ(i);
      c.addScaledVector(wide, cx * w).addScaledVector(n, cz * 0.009 * (1 - t * 0.5) - (1 - cx * cx) * -0.007);
      T0.push(t);
      p.setXYZ(i, c.x, c.y, c.z);
    }
    if (sd > 0) for (let i = 0, a = g.index.array; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    g.computeVertexNormals();
    const tip = F.clone().lerp(outer, 0.45);
    let i = 0;
    add(g, bi, (c, x, y) => { c.copy(outer).lerp(tip, sm(0.55, 1, T0[i++])).multiplyScalar(0.9 + 0.2 * noise3(x * 40, y * 40, 2)); }, 0, 0.012);
    if (coat !== 'fluffy' && coat !== 'normal') return;
    // Flecos: sobre la cara de afuera y más largos en los bordes y en la punta.
    const D = tuftDetail();
    const rows = Math.round(12 * D);
    for (let r = 0; r <= rows; r++) for (const u of D > 0.7 ? [-1, -0.62, -0.25, 0.12, 0.5, 0.95] : [-1, -0.3, 0.3, 0.95]) {
      const t = 0.1 + (r / rows) * 0.86;
      const k = h3(r * 3.1 + sd, u * 7, seed);
      const { c, T, n } = frame(Math.min(0.99, t + (k - 0.5) * 0.08));
      const w = W(t);
      c.addScaledVector(wide, u * w * 0.94).addScaledVector(n, 0.008);
      vD.copy(T).addScaledVector(wide, u * 0.55).add(new THREE.Vector3(0, -0.5, -0.1)).normalize();
      vN.copy(n).addScaledVector(wide, u * 0.5).normalize();
      vN.addScaledVector(vD, -vN.dot(vD)).normalize();
      const len = (0.032 + 0.02 * Math.abs(u) + 0.022 * t) * (coat === 'fluffy' ? 1 : 0.55) * (0.8 + 0.4 * k);
      cr.copy(outer).multiplyScalar(0.72 + 0.2 * k);
      ct.copy(outer).lerp(tip, 0.25 + 0.6 * sm(0.4, 0.95, t)).multiplyScalar(1.05);
      tufts.add(c.multiplyScalar(s), vN, vD, len * s, 0.0165 * (1.6 - 0.6 * D) * s, cr, ct, [bi, 0, 0, 0], [1, 0, 0, 0], { lift: 0.16, curl: (k - 0.5) * 0.5, fuzz: 0.005 * s, fine: true });
    }
  };
  // Orejas: una hojita con volumen, hueca adelante; paradas, dobladas o caídas.
  for (const [eb, sd, bi] of [[earL, 1, BI.earL], [earR, -1, BI.earR]]) {
    const outer = (pat === 'mask' || (pat === 'eye' && sd > 0) || (pat === 'patches' && sd < 0)) ? S2
      : pat === 'calico' ? (sd > 0 ? calicoDark : calicoOrange)
        : pat === 'sable' ? S2.clone().multiplyScalar(0.62) : pat === 'solid' && look.fur2 ? F.clone().lerp(S2, 0.65) : earDown ? F.clone().multiplyScalar(0.8) : F.clone().lerp(shade, 0.5);
    const inner = pink.clone().lerp(outer, (hsl.l < 0.3 ? 0.55 : 0.3) + 0.3 * look.even);
    const xl = look.ears === 'big' ? 1.42 : 1;
    const [h, w] = bunny ? [0.27, 0.036] : cat ? [0.112, 0.053] : earDown ? [0.172, 0.064] : [0.118 * xl * (1 + 0.62 * look.flop), 0.05 * (1 + 0.12 * look.flop) * (xl > 1 ? 1.2 : 1) * (big ? 0.92 : 1)];
    if (earDown && big) { foldedEar(sd, bi, outer); continue; }
    const g = new THREE.SphereGeometry(1, 16, 14);
    const p = g.attributes.position;
    const cup = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const Y = p.getY(i);
      const t = (Y + 1) / 2; // 0 en la base, 1 en la punta
      const r = Math.sqrt(Math.max(1e-6, 1 - Y * Y));
      const cx = p.getX(i) / r;
      const cz = p.getZ(i) / r;
      const cap = Math.min(1, Math.sqrt(Math.max(0, 1 - t)) * (earDown ? 1.45 : 2.6)) * Math.min(1, Math.sqrt(t) * 5);
      const W = w * (earDown ? 0.62 + 0.52 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) : bunny ? 0.6 + 0.55 * Math.sin(t * Math.PI * 0.85) : (1 - t ** 1.5) * 0.98 + 0.1) * cap;
      const D = (bunny || cat ? 0.011 : earDown ? 0.017 : 0.013) * cap * (1 - t * 0.45);
      const hollow = earDown ? 0 : (1 - cx * cx) * W * (cz > 0 ? 0.62 : 0.36);
      let x = cx * W;
      let y = t * h;
      let z = cz * D - hollow + (earDown ? 0 : W * 0.3);
      if (earDown) {
        // Cuelga: nace arriba, se dobla y cae apoyada en el cachete (sobre el pelo que tenga), con la punta apenas suelta.
        const yy = EAR[1] + 0.006 + Math.sin(Math.min(1, t * 4) * Math.PI) * 0.01 - t * h;
        const zz = EAR[2] + x * 1.05 + 0.012 - Math.max(0, t - 0.1) * 0.01;
        const lay = sideX(headY + yy, headZ + zz) + puffHead + 0.012 + 0.016 * t * t;
        x = sd * (lay * Math.min(1, 0.62 + t * 3.2) + z) - sd * EAR[0];
        y = yy - EAR[1];
        z = zz - EAR[2];
      } else if (look.ears === 'tip' && !cat && !bunny && t > 0.52) {
        const a = Math.min(1, (t - 0.52) / 0.16) * 2.15;
        const L0 = (t - 0.52) * h;
        y = 0.52 * h + Math.cos(a) * L0 + Math.sin(Math.min(a, 1.57)) * 0.012;
        z += Math.sin(a) * L0 + 0.004;
      }
      cup[i] = !earDown && cz > 0.15 ? sm(0.95, 0.55, Math.abs(cx)) * (1 - sm(0.72, 0.95, t)) * (look.ears === 'tip' && t > 0.55 && !cat && !bunny ? 0 : 1) : 0;
      if (!earDown && cz > 0.15) cup[i] = (1 - sm(0.5, 0.92, Math.abs(cx))) * (1 - sm(0.7, 0.95, t)) * (look.ears === 'tip' && !cat && !bunny && t > 0.5 ? 0 : 1);
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    if (!earDown) { g.rotateY(sd * (bunny ? 0.25 : 0.42)); g.rotateZ(-sd * (bunny ? 0.12 : cat ? 0.3 : 0.24 + 0.8 * look.flop)); g.rotateX(bunny ? -0.18 : -0.05 + 0.6 * look.flop); }
    const e = eb.getWorldPosition(new THREE.Vector3()).divideScalar(s);
    g.translate(e.x, e.y, e.z);
    let i = 0;
    add(g, bi, (c, x, y) => { c.copy(outer).lerp(inner, cup[i]).multiplyScalar(0.92 + 0.16 * noise3(x * 40, y * 40, i * 0.01) - cup[i] * 0.12); i++; }, 0, coat === 'fluffy' && earDown ? 0.022 : coat === 'short' ? 0.003 : 0.007);
  }
  // Lengua (se ve al jadear).
  {
    const g = new THREE.CapsuleGeometry(0.021, big ? 0.046 : 0.034, 5, 14).scale(1, 1, 0.36).rotateX(-0.38);
    const e = tongue.getWorldPosition(new THREE.Vector3()).divideScalar(s);
    g.translate(e.x, e.y - (big ? 0.002 : 0.01), e.z + (big ? 0.025 : 0.021));
    add(g, BI.tongue, (c, x, y, z) => { c.copy(pink).lerp(new THREE.Color('#c14f63'), 0.35 + 0.45 * (1 - sm(0.001, 0.006, Math.abs(x - e.x)))); }, 0.05);
  }
  // Cola: un tubo continuo que se dobla entero, con la forma según cómo era.
  {
    const e = tail[0].getWorldPosition(new THREE.Vector3()).divideScalar(s);
    const plume = look.tail === 'fluffy' || coat === 'fluffy';
    const total = tailLen * 5;
    const hairy = !bob && (coat === 'fluffy' || look.tail === 'fluffy');
    const R = (t) => {
      const tip = Math.sqrt(Math.max(0, 1 - t ** (bob ? 2 : 7)));
      if (bob) return (bunny ? 0.056 : 0.044) * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) + 0.004;
      if (cat) return (plume ? 0.025 + 0.012 * Math.sin(t * Math.PI * 0.8) : 0.026 - t * 0.006) * tip;
      if (plume) return (hairy ? 0.026 + 0.012 * Math.sin(t * Math.PI) : 0.03 + 0.043 * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.86)) * tip;
      return (look.tail === 'curl' ? 0.038 - t * 0.012 : 0.034 - t * 0.019) * tip * (coat === 'short' ? 0.85 : 1);
    };
    const rings = bob ? 9 : 20;
    const g = new THREE.CylinderGeometry(1, 1, 1, 12, rings, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i);
      const r = Math.max(0.0008, R(t));
      const wave = plume ? 1 + 0.05 * Math.sin(t * 26 + Math.atan2(p.getX(i), p.getZ(i)) * 3) : 1;
      p.setXYZ(i, p.getX(i) * r * wave, p.getZ(i) * r * wave - (plume && !cat && !hairy ? r * 0.35 : 0), -t * total + 0.012);
    }
    g.computeVertexNormals();
    g.translate(e.x, e.y, e.z);
    const tipW = ['socks', 'tuxedo', 'bicolor', 'patches', 'eye'].includes(pat);
    const skinTail = (z, si, sw, o) => {
      const dd = clamp01((e.z - z) / total) * 5;
      let q = 0;
      for (let k = 0; k < 5; k++) { const w = Math.max(0, 1 - Math.abs(Math.max(0.5, Math.min(4.5, dd)) - (k + 0.5))); if (w > 0) { si[o + q] = BI.tail0 + k; sw[o + q] = w; q++; } }
    };
    const tailCol = (c, x, y, z, nx, ny) => {
      const t = clamp01((e.z - z) / total);
      c.copy(F).lerp(shade, 0.35 * clamp01(ny)).lerp(light, 0.4 * clamp01(-ny));
      if (pat === 'mask') c.lerp(S2, sm(0.05, 0.4, t));
      else if (pat === 'sable') c.lerp(S2, Math.max(sm(0.5, 0.85, t) * 0.92, 0.55 * clamp01(ny)));
      else if (pat === 'solid' && look.fur2) c.lerp(S2, Math.max(sm(0.55, 0.9, t) * 0.85, 0.6 * clamp01(ny)));
      else if (pat === 'tabby') c.lerp(S2, sm(0, 0.5, Math.sin(t * 34)) * 0.75);
      else if (pat === 'calico') c.copy(calicoOrange).lerp(calicoDark, sm(0.45, 0.5, t));
      else if (bob && bunny) c.lerp(white, 0.6);
      if (tipW) c.lerp(S2, sm(0.72, 0.84, t));
      c.multiplyScalar(0.93 + 0.14 * noise3(x * 34, y * 34, z * 34));
    };
    if (hairy) {
      // Penacho: mechones largos que caen hacia la punta, más largos en el medio y por abajo.
      const D = tuftDetail();
      const rows = Math.round((cat ? 17 : 17) * D);
      for (let r = 0; r <= rows; r++) for (let q = 0; q < 8; q++) {
        const t = 0.02 + (r / rows) * 0.95;
        const k = h3(r * 1.7, q * 2.3, seed);
        const a = ((q + (r % 2) * 0.5 + (k - 0.5) * 0.4) / 8) * TAU;
        const low = 0.5 - 0.5 * Math.cos(a); // 1 abajo
        vN.set(Math.sin(a), Math.cos(a), 0);
        vD.set(0, -0.42 * low, -1).addScaledVector(vN, 0.24).normalize();
        vP.set(vN.x * R(t) * 0.85, vN.y * R(t) * 0.85, 0.012 - t * total).add(e);
        vN.addScaledVector(vD, -vN.dot(vD)).normalize();
        const len = (0.045 + 0.05 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.8)) * (0.75 + 0.4 * low) * (0.8 + 0.4 * k) * (cat ? 0.85 : 1);
        tailCol(cr, vP.x, vP.y, vP.z, vN.x, vN.y);
        tailCol(ct, vP.x, vP.y, vP.z - len * 0.5, vN.x, vN.y);
        const bi = [0, 0, 0, 0]; const bw = [0, 0, 0, 0];
        skinTail(vP.z, bi, bw, 0);
        tufts.add(vP.multiplyScalar(s), vN, vD, len * s, 0.02 * (1.6 - 0.6 * D) * s, cr.multiplyScalar(0.8), ct.multiplyScalar(1.05), bi, bw, { lift: 0.22, curl: (k - 0.5) * 0.5, fuzz: 0.006 * s, fine: true });
      }
    }
    add(g, skinTail, tailCol, 0, plume ? 0.03 : bob ? 0.022 : coat === 'short' ? 0.004 : 0.009);
  }

  // ---------- abrigo ----------
  // Algo chiquito y tejido o bordado a mano, sin tapar cómo era: bufanda de lana (en Navidad), collar de cempasúchil o
  // pañuelo de papel picado. Fuera de temporada, muchos llevan su collar con la medallita.
  const wear = look.wear || (() => { const k = look.dress ?? h3(look.seed * 91, 3.1, 7.7); return xmasPets ? (k < 0.5 ? 'bufanda' : k < 0.75 ? 'flores' : 'panuelo') : (k < 0.45 ? 'collar' : k < 0.75 ? 'flores' : 'panuelo'); })();
  {
    // Justo a la altura del cuello, perpendicular a él y apenas más ancho (que abrace, no que flote).
    const nk = prims.find((q) => q.bone === 'neck');
    const at = new THREE.Vector3(...nk.a).lerp(new THREE.Vector3(...nk.b), cat ? 0.42 : 0.46);
    const tiltA = Math.atan2(nk.b[2] - nk.a[2], nk.b[1] - nk.a[1]);
    const nr = lerp(nk.ra, nk.rb, 0.46) + 0.003 + Math.max(0, puff) * (coat === 'fluffy' ? 2.5 : 1);
    const palettes = [['#b3202c', '#f3e6d2'], ['#1f6b45', '#f3e6d2'], ['#c4551c', '#4b1f5c'], ['#234a7c', '#f3d08a'], ['#8c1f4f', '#f6c06a']];
    const [w1, w2] = palettes[Math.floor(h3(look.seed * 53, 1.7, 2.9) * palettes.length)].map((h) => new THREE.Color(h));
    // Apoya un punto de la tela sobre el pecho: entra desde adelante hasta tocar.
    const front0 = prims.filter((q) => q.bone === 'chest' || q.bone === 'neck' || q.bone.startsWith('upF'));
    const drape = (x, y, out) => { const z = frontZ(front0, x, y, 0.4); return [x, y, (z ?? at.z) + out]; };
    const seat = (g) => { g.rotateX(tiltA); g.translate(at.x, at.y, at.z); return g; };
    if (wear === 'nada') { /* los alebrijes no llevan abrigo */ } else if (wear === 'bufanda') {
      // Dos vueltas de lana gorda con punto en relieve y una punta que cae con flecos.
      const knit = (g, us, vs) => { const p = g.attributes.position; const n = g.attributes.normal; const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const k = 0.0032 * Math.cos(uv.getX(i) * us) * Math.cos(uv.getY(i) * vs + (Math.floor(uv.getX(i) * us / Math.PI) % 2) * Math.PI); p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); } g.computeVertexNormals(); return g; };
      const stripe = (u) => (Math.floor(u * 14 + 0.25) % 3 === 0 ? w2 : w1);
      for (const [dy, r, tube] of [[-0.012, nr + 0.012, 0.025], [0.018, nr + 0.002, 0.021]]) {
        const g = knit(new THREE.TorusGeometry(r, tube, 9, 60), Math.PI * 60, Math.PI * 8);
        g.rotateX(Math.PI / 2).scale(1, 1, 0.94).translate(0, dy, 0);
        add(seat(g), BI.neck, (c, x, y, z) => { c.copy(stripe(Math.atan2(x, z - at.z) / TAU + 0.5)); });
      }
      const g = new THREE.BoxGeometry(1, 1, 1, 7, 18, 1);
      const p = g.attributes.position;
      const out0 = 0.012 + (coat === 'fluffy' ? 0.04 : Math.max(0, puff) * 1.7);
      const end = (u, v, d) => { // u: a lo ancho, v: 0 arriba a 1 abajo, d: grosor
        const y = at.y - 0.04 - v * 0.135;
        return drape(nr * 0.42 + v * 0.008 + u * 0.021, y, out0 * lerp(0.3, 1, sm(0, 0.4, v)) + d * 0.013 * (1 - u ** 4 * 0.6) + (d > 0 ? 0.0022 * Math.cos(u * 14) * Math.cos(v * 52) : 0));
      };
      for (let i = 0; i < p.count; i++) p.setXYZ(i, ...end(p.getX(i) * 2, 0.5 - p.getY(i), p.getZ(i) * 2));
      g.computeVertexNormals();
      add(g, BI.chest, (c, x, y) => { const t = (at.y - 0.04 - y) / 0.135; c.copy(Math.floor(t * 7) % 3 === 1 ? w2 : w1); });
      for (let k = 0; k < 6; k++) { const u = (k - 2.5) / 3; const a = end(u, 1, 0); const b = end(u * 1.12, 1.17, 0); add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, 0.0034, 5), BI.chest, w2); }
    } else if (wear === 'flores') {
      // Collar de cempasúchil: pompones de pétalos, con alguna flor roja en Navidad.
      const N = 13;
      for (let k = 0; k < N; k++) {
        const a = (k / N) * TAU;
        const g = new THREE.SphereGeometry(1, 18, 8);
        const p = g.attributes.position;
        const r = 0.025 + 0.004 * h3(k, look.seed * 9, 1);
        const shades = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
          // Un pétalo sí y uno no, corridos de una vuelta a la otra: pompón enrulado.
          const pet = (i % 19) % 18 % 2 === Math.floor(i / 19) % 2 ? 1 : 0;
          shades[i] = pet * 0.8 + Math.abs(y) * 0.25;
          p.setXYZ(i, x * r * (0.72 + 0.36 * pet), y * r * (0.72 + 0.14 * pet), z * r * (0.72 + 0.36 * pet));
        }
        g.computeVertexNormals();
        g.rotateX(Math.PI / 2).rotateY(a).translate(Math.sin(a) * (nr + 0.012), 0, Math.cos(a) * (nr + 0.01) * 0.94);
        const c1 = new THREE.Color(xmasPets && k % 4 === 0 ? '#b81f2c' : k % 3 === 1 ? '#f7a51c' : '#ee7412');
        let i = 0;
        add(seat(g), BI.neck, (c) => { c.copy(c1).multiplyScalar(0.5 + 0.62 * shades[i++]); }, 0.1);
      }
    } else if (wear === 'panuelo') {
      // Pañuelo triangular calado como papel picado, atado atrás.
      const roll = new THREE.TorusGeometry(nr + 0.004, 0.013, 7, 32).rotateX(Math.PI / 2).scale(1, 1, 0.94);
      add(seat(roll), BI.neck, w1);
      const g = new THREE.PlaneGeometry(1, 1, 26, 20);
      const p = g.attributes.position;
      const motif = [];
      const drop = cat ? 0.125 : bunny ? 0.1 : 0.145;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2; const v = 0.5 - p.getY(i); // v: 0 arriba, 1 en la punta
        const x = u * (1 - v) * (cat ? 0.074 : 0.092);
        p.setXYZ(i, ...drape(x, at.y - 0.02 - v * drop, 0.009 + (coat === 'fluffy' ? 0.056 : Math.max(0, puff) * 1.9) + 0.003 * Math.sin(x * 90)));
        // Calado: guarda en el borde, un rombo con su puntito y dos hojitas a los costados.
        const X = Math.abs(x); const Y = Math.abs(v - 0.36) * drop;
        const rombo = X + Y;
        const hoja = Math.hypot((X - 0.045) * 0.6, Y);
        motif.push(1 - Math.abs(u) < 0.13 || (rombo < 0.024 && rombo > 0.013) || rombo < 0.006 || hoja < 0.007 || (v > 0.7 && v < 0.76) ? 1 : 0);
      }
      g.computeVertexNormals();
      let i = 0;
      add(g, BI.chest, (c) => { c.copy(w1).lerp(w2, motif[i++]); }, 0.03);
    } else if (wear === 'hueso') {
      // Su collar de siempre, con la medallita en forma de hueso.
      const collar = new THREE.TorusGeometry(nr - 0.002, 0.0115, 8, 34).rotateX(Math.PI / 2).scale(1, 1, 0.96);
      add(seat(collar), BI.neck, new THREE.Color('#a3262c'));
      const gold = new THREE.Color('#e2b355');
      const c = drape(0, at.y - 0.088, 0.075);
      const bit = (g) => { g.rotateX(-0.25).translate(...c); add(g, BI.neck, gold, 0.3); };
      bit(new THREE.CapsuleGeometry(0.0085, 0.034, 3, 10));
      for (const a of [-1, 1]) for (const b of [-1, 1]) bit(new THREE.SphereGeometry(0.0105, 9, 7).scale(1, 1, 0.8).translate(a * 0.0085, b * 0.023, 0));
      add(new THREE.TorusGeometry(0.009, 0.0022, 5, 14).rotateY(Math.PI / 2).translate(c[0], c[1] + 0.036, c[2] - 0.006), BI.neck, gold, 0.2);
    } else {
      const collar = new THREE.TorusGeometry(nr - 0.002, 0.012, 8, 30).rotateX(Math.PI / 2).scale(1, 1, 0.94);
      add(seat(collar), BI.neck, w1);
      const tag = new THREE.CylinderGeometry(0.02, 0.02, 0.006, 16).rotateX(Math.PI / 2).translate(at.x, at.y - 0.075, at.z + nr * 0.86);
      add(tag, BI.neck, new THREE.Color('#e9b448'), 0.35);
    }
  }

  if (tufts.count) parts.push(tufts.geometry());
  const geo = mergeGeometries(parts);
  const mat = spiritMaterial(look.rim);
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.add(root);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3 * s, 0), 1.1 * s);
  const headR = cat ? 0.118 : bunny ? 0.12 : 0.13;

  const group = new THREE.Group();
  group.add(mesh);
  // Capas de pelo: el mismo cuerpo y el mismo esqueleto, cada una un poco más afuera y con menos hebras.
  // Comparten un solo programa (cambia un uniform) y sólo se dibujan cerca de la cámara (setFur).
  const shells = [];
  let furOn = true;
  let vis = true;
  for (let k = 1; k <= (tufts.count ? 0 : furLayers); k++) {
    const sm0 = spiritMaterial(look.rim, true, mat.userData.u);
    const t = k / furLayers;
    sm0.userData.shell.value.set(t, 0.24 + t * 0.36);
    const sh = new THREE.SkinnedMesh(geo, sm0);
    sh.bind(mesh.skeleton, mesh.bindMatrix);
    sh.boundingSphere = mesh.boundingSphere;
    group.add(sh);
    shells.push(sh);
  }
  // Aura y luz en el piso (en vez de sombra: es un espíritu).
  const rim = new THREE.Color(look.rim);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: rim.clone().multiplyScalar(0.7), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.22 }));
  aura.scale.setScalar(1.25 * s);
  aura.position.y = 0.4 * s;
  // Siempre detrás del cuerpo, se mire de donde se mire (si no, el plano del halo lo cortaba en dos tonos).
  aura.onBeforeRender = (r, sc, cam) => {
    const e = aura.matrixWorld.elements;
    auraAt.set(0, 0.4 * s, 0).applyMatrix4(group.matrixWorld);
    auraCam.setFromMatrixPosition(cam.matrixWorld).sub(auraAt).normalize().multiplyScalar(-0.75 * s * group.scale.x);
    e[12] = auraAt.x + auraCam.x; e[13] = auraAt.y + auraCam.y; e[14] = auraAt.z + auraCam.z;
  };
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: rim.clone().multiplyScalar(0.3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  pool.scale.set(0.8 * s, 1, 1.05 * s);
  pool.position.y = 0.01;
  pool.renderOrder = 2;
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.6 * s, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.4 * s;
  group.add(aura, pool, hit);

  const pet = {
    look, group, mesh, hit, aura, pool, s, H, shells,
    bones: { root, hips, chest, neck, head, eyes, earL, earR, tongue, tail, legs, ...faceB },
    lidOpen, eyeR,
    // Dónde se engancha la correa (el collar), en coordenadas del mundo.
    collarWorld(v = new THREE.Vector3()) { return neck.localToWorld(v.set(0, 0.0, 0.09 * s)); },
    anim: null,
    mouthWorld(v = new THREE.Vector3()) { return head.localToWorld(v.set(0, -0.06 * s, (big ? mouthZ - headZ + 0.03 : headR + (cat ? 0.05 : 0.1 * look.snout + 0.04)) * s)); },
    // La punta de la nariz (para la mariposa que se posa).
    noseWorld(v = new THREE.Vector3()) { return head.localToWorld(v.set(0, (noseY - headY + 0.03) * s, (noseZ - headZ + 0.03) * s)); },
    headQuat(q) { return head.getWorldQuaternion(q); },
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
  'tailCarry', 'tailCurl', 'tailAmp', 'tailFreq', 'rootY', 'rootPitch', 'earPerk', 'tongue', 'bend', 'tailSide'];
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
  B.chest.rotation.order = 'YXZ';
  const face = createFace(B, look, s, pet.lidOpen, pet.eyeR);
  const gaze = { x: 0, y: 0 };
  let faceName = 'calma';
  let moodT = 2 + Math.random() * 4;
  let whim = null; // alguna carita suelta, cuando no pasa nada
  const REST = { fu: 0.04, fl: -0.06, hu: -0.32, hl: 0.66 };
  let phase = 0;
  let t = 0;
  let fatigue = 0;
  let blinkT = 1 + Math.random() * 3;
  let blinkD = 1; // cuánto más lento parpadea
  let slow = false;
  let flickT = 1 + Math.random() * 5;
  let glanceT = 2;
  const glance = { yaw: 0, pitch: 0 };
  const ears = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
  // Lo que le da peso: el cuerpo se agacha y rebota, se curva al doblar, y la cola y las orejas llegan tarde.
  const S = {
    yaw: new Spring(cat ? 60 : 85, cat ? 14 : 15), nod: new Spring(70, 14), bend: new Spring(50, 11), pitch: new Spring(80, 10), susp: new Spring(210, 17),
    earX: new Spring(70, 7), tail: B.tail.map((_, i) => new Spring(60 - i * 7, 6 - i * 0.5)), tailX: B.tail.map((_, i) => new Spring(66 - i * 7, 6.4 - i * 0.5)),
  };
  let was = null; // velocidad del cuadro anterior
  let acc = 0;
  let idleT = 3 + Math.random() * 6;
  let tipT = 2; // la puntita de la cola del gato
  let lastHeadY = null;
  let lastHeadVy = 0;
  const w = { sit: 0, lie: 0, bow: 0, rear: 0, sniff: 0, carry: 0, tilt: 0, belly: 0, curl: 0 };
  let napSide = look.seed > 0.5 ? 1 : -1; // para qué lado se da vuelta o se enrosca
  const shot = { shake: -1, roll: -1, jump: -1, jumpH: 0.5, jumpD: 0.6, spinDir: 1, paw: -1, stretch: -1, scratch: -1, give: -1, hand: 0, pre: 0 };
  const P = newPose();
  const Q = newPose();
  const tmp = new THREE.Vector3();
  const stepCbs = [];
  const lastP = [0, 0, 0, 0];
  const tl = new Float32Array(12);
  let scratchK = 0;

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
      out[i * 3 + 2] = -(u + l) * (front ? 0.85 : 1) + (0.35 + 0.35 * g.A) * bend * amp;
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
    P.bend = S.bend.to(clampN(st.turn * (0.1 + 0.05 * amp), 0.42), dt); // el lomo se curva hacia adentro de la vuelta
    P.neckYaw = clampN(st.turn * 0.12, 0.4);
    P.headYaw = 0;
    P.headRoll = 0;
    P.rootY = 0;
    P.rootPitch = 0;
    P.tailSide = 0;
    const ex = st.excite ?? 0.4;
    P.tailCarry = cat ? 0.9 + ex * 0.3 : bunny ? 0.4 : 0.35 + ex * 0.55 + (wg.gallop * -0.25);
    P.tailCurl = look.tail === 'curl' ? 0.35 : cat ? -0.12 : -0.1;
    P.tailAmp = cat ? 0.12 + ex * 0.1 : 0.22 + ex * 0.55;
    P.tailFreq = cat ? 2 : 6 + ex * 9 + wg.gallop * 3;
    if (cat) P.tailAmp *= 0.6 + 0.7 * Math.sin(t * 0.55 + look.seed * 9) ** 2;
    if (st.wag && !cat) {
      // Paseando con su familia: cola arriba y moviéndose de lado a lado.
      P.tailCarry = Math.max(P.tailCarry, 0.95);
      P.tailAmp = Math.max(P.tailAmp, 0.85);
      P.tailFreq = Math.max(P.tailFreq, 10 + amp * 3);
      P.hipsRoll += Math.sin(t * P.tailFreq) * 0.03; // la cola mueve un poquito la cadera
    }
    P.earPerk = ex;
    P.tongue = look.smile ? (0.85 + 0.15 * Math.sin(t * 5)) * face.lick : 0;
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
    // La mirada llega con un resorte: gira rápido, se pasa un poquito y se queda. Los ojos llegan antes que la cabeza.
    const [ey, ep] = [ly, lp];
    ly = S.yaw.to(ly, dt);
    lp = S.nod.to(lp, dt);
    gaze.x = ey - ly;
    gaze.y = ep - lp;
    P.neckYaw += ly * 0.45;
    P.headYaw += ly * 0.55;
    P.neckPitch += lp * 0.4;
    P.headPitch += lp * 0.6;
    fatigue = clamp01(fatigue + (speed > 2.4 * s ? dt * 0.12 : -dt * 0.035));
    P.tongue = Math.max(P.tongue, smooth(clamp01((fatigue - 0.15) * 3)), ex > 0.85 ? 0.6 : 0);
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
      Q.bend = P.bend * 0.3;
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
    } else if (name === 'belly') {
      // Panza arriba, en plena siesta: el lomo en el piso, una pata trasera al cielo y la cabeza vencida para un costado.
      const doze = Math.sin(t * 0.9 + look.seed * 6);
      const run = smooth(clamp01((Math.sin(t * 0.37 + look.seed * 9) - 0.82) * 9)); // de a ratos corre en sueños
      const kick = (i) => Math.sin(t * 9 + i * 1.9) * 0.16 * run;
      Q.hipsY = 0.158 * s;
      Q.hipsPitch = 0.04;
      Q.chestPitch = 0;
      Q.hipsRoll = (2.72 + doze * 0.03) * napSide;
      Q.chestRoll = -0.32 * napSide;
      Q.bend = 0.12 * napSide;
      const [a, b] = napSide > 0 ? [0, 1] : [1, 0];
      set(a, -0.5 + kick(0), 1.55 + kick(1), 0.75);
      set(b, -0.95 + kick(2), 1.05 + kick(0), 0.8);
      set(2 + a, 0.12 + doze * 0.04 + kick(1), 0.35, 0.25);
      set(2 + b, -0.85 + kick(3), 1.7, 0.1);
      Q.neckPitch = 1.05;
      Q.neckYaw = 0;
      Q.headPitch = -0.55;
      Q.headYaw = 0;
      Q.headRoll = -0.75 * napSide;
      Q.tailCarry = -0.1;
      Q.tailCurl = 0;
      Q.tailAmp = 0.1 + 0.25 * run;
      Q.tailFreq = 3;
      Q.earPerk = 0;
    } else if (name === 'curl') {
      // Enroscado, con las patas recogidas, el hocico cerca de la cola y la cola alrededor.
      const k = napSide;
      Q.hipsY = 0.158 * s;
      Q.hipsPitch = 0.03;
      Q.chestPitch = 0.05;
      Q.hipsRoll = 0.3 * k;
      Q.chestRoll = -0.24 * k;
      Q.bend = 0.8 * k;
      for (const i of [0, 1]) set(i, -1.0 - 0.25 * (i ? k : -k), 2.3, -1.05);
      for (const i of [2, 3]) set(i, -1.35, 2.42, -1.0);
      Q.neckPitch = 0.98 + P.neckPitch * 0.15;
      Q.neckYaw = 0.85 * k + P.neckYaw * 0.3;
      Q.headPitch = -0.12 + P.headPitch * 0.3;
      Q.headYaw = 0.65 * k + P.headYaw * 0.3;
      Q.headRoll = 0;
      Q.tailCarry = -0.85;
      Q.tailCurl = 0.05;
      Q.tailSide = -0.5 * k;
      Q.tailAmp = 0.04;
      Q.tailFreq = 2;
      Q.earPerk = 0.1;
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

  // Baja el cuerpo `c` metros doblando las patas (las manos y los pies quedan donde están).
  function crouch(c) {
    if (Math.abs(c) < 1e-4) return;
    const L = P.legs;
    const q = (2 * c) / (H * s);
    P.hipsY -= c;
    for (let i = 0; i < 4; i++) {
      const th = i < 2 ? 0.05 : 0.33;
      const a = Math.sqrt(Math.max(0, th * th + q)) - th;
      L[i * 3] -= a;
      L[i * 3 + 1] += a * 2;
      L[i * 3 + 2] -= a;
    }
  }
  // Gestitos de cuando está quieto: levantar una pata, desperezarse, rascarse sentado.
  function idles(st) {
    const L = P.legs;
    scratchK = 0;
    const quiet = st.speed < 0.05 && shot.jump < 0 && shot.roll < 0 && shot.shake < 0 && !bunny;
    const want = st.want || {};
    const busy = want.lie || want.belly || want.curl || want.bow || want.rear || want.sniff || want.carry || want.tilt || want.hush;
    idleT -= st.dt;
    if (idleT < 0) {
      idleT = 6 + Math.random() * 10;
      if (quiet && !busy) {
        if (want.sit) { if (w.sit > 0.97 && Math.random() < 0.6) shot.scratch = 0; } else if (Math.random() < 0.45) shot.stretch = 0; else shot.paw = 0;
      }
    }
    if (!quiet || busy) { for (const n of ['paw', 'stretch', 'scratch']) if (shot[n] >= 0) shot[n] = -1; return; }
    const env = (x, d) => smooth(clamp01(x / 0.3)) * smooth(clamp01((d - x) / 0.35));
    if (shot.paw >= 0) {
      // Una manito en el aire, atento.
      const e = env(shot.paw, 2.1);
      L[0] = lerp(L[0], -0.8, e); L[1] = lerp(L[1], 1.35, e); L[2] = lerp(L[2], 0.55 + Math.sin(t * 5) * 0.08, e);
      P.hipsRoll -= 0.05 * e; P.chestRoll -= 0.05 * e; P.earPerk = lerp(P.earPerk, 1, e); P.headRoll += 0.1 * e;
      shot.paw += st.dt; if (shot.paw > 2.1) shot.paw = -1;
    }
    if (shot.stretch >= 0) {
      // Primero la cola arriba y las manos bien adelante; después se incorpora.
      const e = env(shot.stretch, 1.9);
      copyPose(Q, actionPose('bow'));
      Q.neckPitch = -0.55; Q.headPitch = -0.3; Q.tailAmp = 0.15; Q.tailFreq = 4; Q.hipsY = (H + 0.02) * s;
      mixPose(P, Q, e);
      shot.stretch += st.dt; if (shot.stretch > 1.9) shot.stretch = -1;
    }
    if (shot.scratch >= 0) {
      const e = env(shot.scratch, 2.0) * w.sit;
      const f = Math.sin(t * 34);
      L[6] = lerp(L[6], -1.7 + f * 0.1, e); L[7] = lerp(L[7], 0.45 + f * 0.28, e); L[8] = lerp(L[8], 0.5, e);
      scratchK = e;
      P.headRoll += 0.5 * e; P.neckYaw += 0.3 * e; P.neckPitch += 0.22 * e; P.chestRoll += 0.1 * e; P.hipsRoll += (0.1 + f * 0.012) * e;
      ears[0].v += f * 0.35 * e;
      shot.scratch += st.dt; if (shot.scratch > 2.0) shot.scratch = -1;
    }
  }

  // Qué cara pone: la que pide el momento (`st.face`, spirits.js) o la que le corresponde a lo que está haciendo.
  function moodOf(st) {
    const want = st.want || {};
    if (shot.shake >= 0) return 'apretada';
    if (shot.roll >= 0) return 'mimo';
    if (shot.scratch >= 0) return 'mimo';
    if (shot.stretch >= 0) return 'sueno';
    if (st.face) return st.face;
    if (want.belly) return st.look ? 'mimo' : 'sueno';
    if (want.lie || want.curl) return st.look ? 'ternura' : 'sueno';
    if (want.sniff) return 'busca';
    if (want.bow || want.rear) return 'picara';
    if (want.carry) return 'orgullo';
    if (want.tilt) return 'curiosa';
    if (st.speed > 2.2 * s) return 'alegria';
    // Tranquila: de a ratos le cruza algo por la cara.
    moodT -= st.dt;
    if (moodT < 0) {
      whim = whim ? null : ['atenta', 'curiosa', 'alegria', 'ternura', 'alegria'][Math.floor(Math.random() * 5)];
      moodT = whim ? 1.6 + Math.random() * 2.4 : 2.5 + Math.random() * 5;
    }
    return whim || ((st.excite ?? 0) > 0.8 ? 'alegria' : 'calma');
  }

  function apply(st) {
    const L = P.legs;
    // Frenar o arrancar: se le va el cuerpo, y el lomo baja un poquito.
    if (was === null) was = st.speed;
    acc += (clampN((st.speed - was) / Math.max(1e-3, st.dt), 14) - acc) * Math.min(1, st.dt * 14);
    was = st.speed;
    const heave = S.pitch.to(clampN(acc * -0.018, 0.13), st.dt);
    const low = S.susp.to(clampN(Math.abs(acc) * 0.004, 0.035), st.dt);
    idles(st);
    if (shot.pre > 0) shot.pre = Math.max(0, shot.pre - st.dt);
    if (w.lie + w.belly + w.curl < 0.3 && w.sit < 0.5 && w.rear < 0.3 && shot.roll < 0) crouch(clampN(low, 0.09) * s + 0.07 * s * Math.sin(Math.PI * clamp01(shot.pre / 0.14)));
    // Acciones de un solo golpe.
    if (shot.jump >= 0 && shot.pre <= 0) {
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
    B.root.rotation.x = P.rootPitch + heave * (1 - Math.min(1, w.lie + w.belly + w.curl));
    B.root.rotation.z = st.bank || 0;
    B.hips.position.y = P.hipsY;
    // La cola contenta mueve toda la cadera, y el pecho compensa.
    const wagHips = cat || bunny ? 0 : Math.sin(t * P.tailFreq + 0.5) * 0.1 * clamp01((P.tailAmp - 0.35) * 1.8);
    B.hips.rotation.set(P.hipsPitch, -P.bend * 0.45 + wagHips, P.hipsRoll);
    B.chest.rotation.set(P.chestPitch, P.bend - wagHips * 1.3, P.chestRoll);
    const br = 1 + Math.sin(t * (2.2 + fatigue * 7)) * (0.012 + fatigue * 0.02);
    B.chest.scale.set(br, br, 1);
    B.neck.rotation.set(P.neckPitch, P.neckYaw, 0);
    B.head.rotation.set(P.headPitch, P.headYaw, P.headRoll);
    for (let i = 0; i < 4; i++) {
      const lg = B.legs[i];
      lg.up.rotation.x = L[i * 3];
      lg.up.rotation.z = i === 2 ? scratchK * (lg.up.position.x > 0 ? 0.42 : -0.42) : 0;
      lg.lo.rotation.x = L[i * 3 + 1];
      lg.paw.rotation.x = L[i * 3 + 2];
    }
    // Cola: el meneo recorre los segmentos como un látigo, y encima cada uno llega tarde a las vueltas, los saltos y las frenadas.
    const hy = pet.headWorld(tmp).y;
    const vy = lastHeadY === null ? 0 : clampN((hy - lastHeadY) / Math.max(1e-3, st.dt), 6);
    const ay = lastHeadY === null ? 0 : clampN((vy - lastHeadVy) / Math.max(1e-3, st.dt), 60);
    lastHeadVy = vy;
    lastHeadY = hy;
    tipT -= st.dt;
    if (tipT < -0.5) tipT = 1.5 + Math.random() * 4;
    const tip = cat && tipT < 0 ? Math.sin((-tipT / 0.5) * TAU) * 0.55 : 0;
    const nT = B.tail.length;
    B.tail.forEach((b, i) => {
      const a = P.tailAmp * (0.55 + i * 0.18);
      const wave = Math.sin(t * P.tailFreq - i * (cat ? 0.95 : 0.68));
      const far = (i + 1) / nT;
      const y = S.tail[i].to(clampN((st.turn || 0) * -0.13, 0.5) * far, st.dt);
      const x = S.tailX[i].to(clampN(acc * -0.02, 0.3) * far, st.dt, clampN(vy, 2) * -0.05 * far);
      b.rotation.x = (i === 0 ? P.tailCarry : P.tailCurl) + Math.cos(t * P.tailFreq * 0.5 - i * 0.5) * 0.04 * P.tailAmp + x;
      b.rotation.y = wave * a + y + tip * far * far + P.tailSide;
      b.rotation.z = wave * a * 0.22;
    });
    // Parpadeo (y el parpadeo lento de los gatos, que es su manera de decir que te quieren).
    blinkT -= st.dt / blinkD;
    let eye = 1;
    if (blinkT < 0.12) eye = Math.abs(blinkT - 0.06) / 0.06;
    if (blinkT < 0) { blinkT = 2 + Math.random() * 4; blinkD = 1; }
    if (blinkT < 0.13 && blinkD === 1 && look.kind === 'gato' && P.tailAmp < 0.3 && !slow) { blinkD = Math.random() < 0.4 ? 9 : 1; slow = true; }
    if (blinkT > 0.13) { slow = false; }
    const name = moodOf(st);
    if (face.update(st.dt, name, gaze.x, gaze.y, 1 - eye, P.tongue, st.want?.hush ? 1 : 0) && name !== 'apretada' && blinkT > 0.4 && Math.random() < 0.7) { blinkT = 0.12; blinkD = 1; }
    faceName = name;
    const fe = face.ear;
    // Orejas con resorte (rebotan al trotar y al sacudirse).
    for (const e of ears) {
      e.v += (-60 * e.a - 7 * e.v - ay * 0.05) * Math.min(st.dt, 0.04);
      e.a = clampN(e.a + e.v * Math.min(st.dt, 0.04), 0.9);
    }
    // Corriendo, el viento las tira para atrás; al frenar se van para adelante.
    const back = S.earX.to(clampN(Math.max(st.speed / (4.5 * s), st.wind || 0), 1) * 0.42 + clampN(acc * 0.03, 0.4), st.dt);
    const down = look.ears === 'down';
    B.earL.rotation.set((down ? 0 : -0.25 * P.earPerk) - back * (down ? 1 : 0.8), 0, (down ? 0.18 - P.earPerk * 0.12 + fe * 0.16 : -0.05 + Math.min(0, fe) * 0.35) + ears[0].a * (down ? 1 : 0.35));
    B.earR.rotation.set((down ? 0 : -0.25 * P.earPerk) - back * (down ? 1 : 0.8), 0, (down ? -0.18 + P.earPerk * 0.12 - fe * 0.16 : 0.05 - Math.min(0, fe) * 0.35) - ears[1].a * (down ? 1 : 0.35));
    // De vez en cuando sacude una oreja, como si escuchara algo.
    flickT -= st.dt;
    if (flickT < 0) { flickT = 2.5 + Math.random() * 6; ears[Math.random() < 0.5 ? 0 : 1].v += (Math.random() < 0.5 ? -1 : 1) * 5; }
    const tg = P.tongue;
    B.tongue.scale.setScalar(Math.max(0.001, tg));
    B.tongue.rotation.x = Math.sin(t * 9) * 0.12 * tg;
    pet.mesh.material.userData.u.uPulse.value = 0.25 + Math.sin(t * 2 + look.seed * 9) * 0.25;
  }

  return {
    w,
    get face() { return faceName; },
    get busy() { return shot.roll >= 0 || shot.jump >= 0 || shot.shake >= 0; },
    get giving() { return shot.give >= 0; },
    get jumping() { return shot.jump >= 0; },
    onStep(fn) { stepCbs.push(fn); },
    trigger(name, o = {}) {
      if (name === 'jump') { shot.jump = 0; shot.jumpH = o.h ?? 0.5; shot.jumpD = o.d ?? 0.6; shot.pre = (was || 0) < 0.6 ? 0.14 : 0; }
      if (name === 'roll') { shot.roll = 0; shot.spinDir = Math.random() < 0.5 ? 1 : -1; }
      if (name === 'shake') shot.shake = 0;
      if (name === 'paw' || name === 'stretch' || name === 'scratch') shot[name] = 0;
      if (name === 'give') { shot.give = 0; shot.hand = o.hand ? 1 : 0; shot.scratch = -1; } // la patita, a quien se la pide
    },
    // `st`: { speed, turn, look, excite, bank, want: { sit, lie, bow, rear, sniff, carry, tilt, belly, curl, side } }
    update(dt, st) {
      t += dt;
      st.dt = dt;
      base(dt, st);
      const want = st.want || {};
      if (want.side && w.belly + w.curl < 0.05) napSide = want.side; // (la siesta de a dos: uno mirando al otro)
      for (const k in w) {
        // A ritmo parejo; la curva suave de `smooth` le pone el arranque y la llegada.
        const rate = k === 'lie' || k === 'curl' ? 1.7 : k === 'belly' ? 1.1 : k === 'sit' ? 2.3 : 4;
        const to = want[k] ? 1 : 0;
        const b4 = w[k];
        w[k] = to > b4 ? Math.min(1, b4 + dt * rate) : Math.max(0, b4 - dt * rate);
        if ((k === 'sit' || k === 'lie' || k === 'curl') && b4 < 0.9 && w[k] >= 0.9) S.susp.v += 0.35; // se deja caer
        if (w[k] > 0.002) mixPose(P, actionPose(k), smooth(w[k]));
      }
      if (shot.give >= 0) {
        // Sentado, levanta una mano y la deja apoyada en la tuya.
        const x = shot.give;
        const e = smooth(clamp01(x / 0.45)) * smooth(clamp01((2.7 - x) / 0.5));
        const i = shot.hand * 3;
        const sh = Math.sin(x * 7) * 0.09 * smooth(clamp01((x - 0.6) / 0.3)) * smooth(clamp01((1.9 - x) / 0.3));
        P.legs[i] = lerp(P.legs[i], -0.95 + sh, e); P.legs[i + 1] = lerp(P.legs[i + 1], 0.42, e); P.legs[i + 2] = lerp(P.legs[i + 2], 0.35, e);
        P.earPerk = lerp(P.earPerk, 0.6, e); P.headRoll += (shot.hand ? -0.12 : 0.12) * e; P.tailAmp = lerp(P.tailAmp, 0.6, e);
        shot.give += dt; if (shot.give > 2.7) shot.give = -1;
      }
      apply(st);
      if (shot.jump >= 0 && shot.pre <= 0) { shot.jump += dt; if (shot.jump > shot.jumpD) { shot.jump = -1; S.susp.v += 0.75 * Math.min(1, shot.jumpH * 2); } } // al caer, las patas amortiguan
      if (shot.roll >= 0) { shot.roll += dt; if (shot.roll > 2.6) shot.roll = -1; }
      if (shot.shake >= 0) { shot.shake += dt; if (shot.shake > 0.9) shot.shake = -1; }
    },
  };
}

function clampN(x, m) { return Math.max(-m, Math.min(m, x)); }
