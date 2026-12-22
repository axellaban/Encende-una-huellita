// La vegetación del jardín, del mundo abierto y del ahuehuete, en todos los niveles (celular incluido).
//
// Copas: en vez de piedras facetadas, matas de hojas. Cada copa son unas cuantas "nubes" de tarjetas con un ramito de
// hojas recortado que SIEMPRE miran a la cámara (la geometría guarda el centro de cada tarjeta y el shader abre las
// cuatro puntas en pantalla), con las normales de una esfera: así la luz corre suave por toda la copa, el borde sale
// de hojas y no hay tarjetas de canto. Adentro va un corazón oscuro para que no se vea el cielo a través.
// Pesan menos triángulos que las facetadas de antes (~260 por árbol).
import * as THREE from 'three';
import { DAY_U } from './daylight.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { releaseAfterUpload } from './release.js';
import { uTime, rand, WIND_GLSL } from './world.js';
import { peek } from './peek.js';

// La luna (igual que en world.js): hacia dónde caen las sombras largas del jardín.
export const MOON_DIR = new THREE.Vector3(-30, 50, -40).normalize();

// Invierno: 0 fuera de temporada, 1 con la capa de Navidad. Un solo valor para toda la vegetación.
export const uFrost = { value: 0 };
export function setFrost(on) { uFrost.value = on ? 1 : 0; }

// ---------- ramitos de hojas (4 dibujos en una sola textura) ----------
let leafTex = null;
function leafAtlas() {
  if (leafTex) return leafTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d');
  const r = rand(4242);
  const leaf = (x, y, rot, len, wid, l) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const gr = g.createLinearGradient(-len, 0, len, 0);
    gr.addColorStop(0, `rgb(${l * 0.6},${l * 0.6},${l * 0.6})`);
    gr.addColorStop(1, `rgb(${l},${l},${l})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(-len * 0.1, -wid * 1.5, len, 0);
    g.quadraticCurveTo(-len * 0.1, wid * 1.5, -len, 0);
    g.fill();
    g.strokeStyle = `rgba(${l * 0.5},${l * 0.5},${l * 0.5},0.5)`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-len * 0.9, 0);
    g.lineTo(len * 0.8, 0);
    g.stroke();
    g.restore();
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * S + S / 2;
    const oy = Math.floor(q / 2) * S + S / 2;
    // De atrás (afuera, oscuras) hacia adelante (adentro, claras): cada hoja apunta hacia afuera del ramito.
    const N = 74;
    for (let i = 0; i < N; i++) {
      const k = i / N;
      const a = r() * Math.PI * 2;
      const d = (1 - k * 0.92) * (62 + r() * 30);
      const len = 13 + r() * 9;
      const l = 118 + k * 95 + r() * 42;
      leaf(ox + Math.cos(a) * d, oy + Math.sin(a) * d, a + (r() - 0.5) * 1.5, len, len * 0.42, Math.min(255, l));
    }
  }
  leafTex = releaseAfterUpload(new THREE.CanvasTexture(c));
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.anisotropy = 4;
  return leafTex;
}

// ---------- copas ----------
// `lobes`: [x, y, z, rx, ry, rz]. Devuelve posición (el centro de cada tarjeta), normal, uv, color (luz ambiente
// guardada: más oscuro abajo y adentro) y aCard (esquina x, esquina y, fase, 1 = tarjeta / 0 = corazón).
export function crownGeometry({ lobes, cards = 110, size = 1.15, seed = 1, core = 1 }) {
  const r = rand(seed * 7919 + 13);
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const card = [];
  const idx = [];
  const box = new THREE.Box3();
  for (const [x, y, z, rx, ry, rz] of lobes) {
    box.expandByPoint(new THREE.Vector3(x - rx, y - ry, z - rz));
    box.expandByPoint(new THREE.Vector3(x + rx, y + ry, z + rz));
  }
  const C = box.getCenter(new THREE.Vector3());
  const R = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const area = lobes.map(([, , , rx, ry, rz]) => (rx * ry + ry * rz + rx * rz) / 3);
  const total = area.reduce((a, b) => a + b, 0);
  const n = new THREE.Vector3();
  const q = new THREE.Vector3();
  const buried = (p, skip) => lobes.some(([x, y, z, rx, ry, rz], j) => j !== skip && ((p.x - x) / rx) ** 2 + ((p.y - y) / ry) ** 2 + ((p.z - z) / rz) ** 2 < 0.5);
  const shade = (p) => {
    const h = THREE.MathUtils.clamp((p.y - box.min.y) / (R.y * 2), 0, 1);
    return 0.5 + 0.5 * h * h * (3 - 2 * h);
  };
  lobes.forEach(([x, y, z, rx, ry, rz], li) => {
    const want = Math.max(4, Math.round((cards * area[li]) / total));
    for (let k = 0, tries = 0; k < want && tries < want * 5; tries++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const rad = Math.sqrt(1 - u * u);
      n.set(rad * Math.cos(th), u, rad * Math.sin(th));
      const d = 0.72 + r() * 0.26;
      const p = new THREE.Vector3(x + n.x * rx * d, y + n.y * ry * d, z + n.z * rz * d);
      if (buried(p, li)) continue;
      k++;
      q.set((p.x - C.x) / R.x, (p.y - C.y) / R.y, (p.z - C.z) / R.z).normalize();
      n.multiplyScalar(0.62).addScaledVector(q, 0.5);
      n.y += 0.08;
      n.normalize();
      const s = size * (0.78 + r() * 0.5) * 0.5;
      const rot = r() * Math.PI * 2;
      const ph = r();
      const cell = Math.floor(r() * 4);
      const u0 = (cell % 2) * 0.5;
      const v0 = Math.floor(cell / 2) * 0.5;
      const sh = shade(p) * (0.86 + r() * 0.24);
      const warm = (r() - 0.5) * 0.14;
      const b = pos.length / 3;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        uv.push(u0 + (cx * 0.49 + 0.5) * 0.5, v0 + (cy * 0.49 + 0.5) * 0.5);
        col.push(sh * (1 + warm), sh, sh * (1 - warm));
        card.push((cx * Math.cos(rot) - cy * Math.sin(rot)) * s, (cx * Math.sin(rot) + cy * Math.cos(rot)) * s, ph, 1);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  });
  if (core) {
    let ico = new THREE.IcosahedronGeometry(1, 1);
    ico.deleteAttribute('uv');
    ico.deleteAttribute('normal');
    ico = mergeVertices(ico);
    const ip = ico.attributes.position;
    for (const [x, y, z, rx, ry, rz] of lobes) {
      const b = pos.length / 3;
      for (let i = 0; i < ip.count; i++) {
        const j = 0.6 + r() * 0.12;
        n.set(ip.getX(i), ip.getY(i), ip.getZ(i));
        const p = new THREE.Vector3(x + n.x * rx * j, y + n.y * ry * j, z + n.z * rz * j);
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        uv.push(0.25, 0.25);
        const sh = shade(p) * 0.3;
        col.push(sh, sh, sh);
        card.push(0, 0, 0, 0);
      }
      for (let i = 0; i < ico.index.count; i++) idx.push(b + ico.index.getX(i));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.boundingSphere.radius += size;
  return g;
}

let leafMat = null;
export function leafMaterial() {
  if (leafMat) return leafMat;
  leafMat = new THREE.MeshLambertMaterial({ map: leafAtlas(), vertexColors: true, alphaTest: 0.42 });
  leafMat.userData.snowCover = 0.8;
  // La nieve se apoya hoja por hoja (las de adelante más) y deja ver el dibujo del ramito.
  leafMat.userData.snowLift = '+ 0.06 + (leafL - 0.55) * 0.7';
  leafMat.userData.snowTint = '* (0.5 + 0.55 * leafL)';
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uFrost = uFrost;
    sh.uniforms.uMoonDir = { value: MOON_DIR };
    sh.uniforms.uDay = DAY_U.uDay;
    sh.vertexShader = `uniform float uTime; attribute vec4 aCard; varying float vCard; varying vec3 vLeafV;\n${WIND_GLSL}${sh.vertexShader}`
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        // Cada tarjeta es una almohadita: la normal se abre hacia sus puntas (en pantalla).
        transformedNormal = normalize(transformedNormal + vec3(aCard.xy * 0.75, 0.0) * aCard.w);`)
      .replace('#include <project_vertex>', `vCard = aCard.w;
        vec4 mvPosition = vec4(transformed, 1.0);
        float lfS = length(modelMatrix[0].xyz);
        vec3 lfW = (modelMatrix * mvPosition).xyz;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          lfW = (modelMatrix * mvPosition).xyz;
          lfS *= length(instanceMatrix[0].xyz);
        #endif
        float lfG = windGust(lfW.xz, uTime);
        float lfK = max(0.0, transformed.y - 1.6);
        // La copa entera se inclina con la ráfaga y cada ramito gira y tiembla a su ritmo.
        float sway = sin(uTime * 1.05 + lfW.x * 0.28 + lfW.z * 0.18) * 0.03 + lfG * 0.075;
        mvPosition.x += sway * lfK;
        mvPosition.z += sway * lfK * 0.6;
        mvPosition.y += sin(uTime * 1.9 + lfW.x * 0.9 + aCard.z * 6.3) * 0.012 * lfK * aCard.w;
        mvPosition = modelViewMatrix * mvPosition;
        float lfA = sin(uTime * (1.1 + aCard.z * 1.3) + aCard.z * 40.0) * (0.05 + lfG * 0.16);
        float lfC = cos(lfA), lfN = sin(lfA);
        // Muy cerca de la cámara se achican (que un ramito no tape toda la pantalla).
        float lfF = smoothstep(0.7, 3.2, -mvPosition.z);
        mvPosition.xy += mat2(lfC, lfN, -lfN, lfC) * aCard.xy * lfS * lfF;
        mvPosition.z += aCard.w * 0.12;
        vLeafV = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = `uniform float uFrost; uniform float uDay; uniform vec3 uMoonDir; varying float vCard; varying vec3 vLeafV; float leafL;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `vec4 lfT = vec4(0.5, 0.5, 0.5, 1.0);
        if (vCard > 0.5) {
          lfT = texture2D(map, vMapUv);
          // De lejos los mipmaps adelgazan el recorte: se compensa para que la copa no se vuelva rala.
          vec2 lfd = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 512.0;
          lfT.a *= 1.0 + max(0.0, log2(max(lfd.x, lfd.y))) * 0.3;
        }
        leafL = lfT.r;
        diffuseColor *= lfT;
        diffuseColor.rgb *= 1.0 + uDay * mix(1.3, 0.7, uFrost); // de día las hojas se ven verdes`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 Nl = normalize(normal);
          vec3 Vl = normalize(-vLeafV);
          vec3 Ml = normalize((viewMatrix * vec4(uMoonDir, 0.0)).xyz);
          float upL = clamp((vec4(Nl, 0.0) * viewMatrix).y, -1.0, 1.0);
          // La luna atraviesa las hojas del borde cuando queda detrás de la copa; abajo sube el calor de los faroles.
          float thru = pow(clamp(dot(-Vl, Ml), 0.0, 1.0), 3.0) * clamp(1.0 - dot(Nl, Vl), 0.0, 1.0);
          float edge = 1.0 - clamp(dot(Nl, Vl), 0.0, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb * (0.17 + 0.12 * uDay + 0.9 * thru + 0.2 * clamp(-upL, 0.0, 1.0) + 0.12 * leafL * leafL)
            + vec3(0.09, 0.15, 0.34) * edge * edge * clamp(upL * 0.7 + 0.3, 0.0, 1.0) * leafL * 0.55
            + vec3(0.2, 0.09, 0.03) * clamp(-upL, 0.0, 1.0) * 0.1;
        }`);
  };
  leafMat.customProgramCacheKey = () => 'hojas-2';
  peek(leafMat);
  return leafMat;
}

// ---------- troncos ----------
// Una rama (o tronco) que se curva y afina, con surcos de corteza y raíces que se abren abajo.
function limb(points, r0, r1, sides, { flare = 0, seed = 1, twist = 1.2 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const rows = Math.max(3, Math.round(curve.getLength() * 3));
  const pos = [];
  const uv = [];
  const idx = [];
  const fr = curve.computeFrenetFrames(rows, false);
  // Con ejes fijos (no los de Frenet) el anillo no gira de golpe.
  const X = new THREE.Vector3(1, 0, 0);
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const c = curve.getPointAt(t);
    const T = fr.tangents[j];
    const B = new THREE.Vector3().crossVectors(T, X).normalize();
    const N = new THREE.Vector3().crossVectors(B, T).normalize();
    const rr = THREE.MathUtils.lerp(r0, r1, t ** 0.8);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const root = flare * Math.exp(-t * 7) * (0.55 + 0.75 * Math.max(0, Math.sin(a * 2.5 + seed)) ** 2);
      const k = rr * (1 + 0.07 * Math.sin(a * 5 + t * twist * 6 + seed) + root);
      pos.push(c.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * k, c.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * k, c.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * k);
      uv.push(i / sides, t * curve.getLength());
    }
  }
  const W = sides + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // La costura (primera y última columna): la misma normal.
  const nn = g.attributes.normal;
  for (let j = 0; j <= rows; j++) {
    const a = j * W;
    const b = a + sides;
    const v = new THREE.Vector3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize();
    nn.setXYZ(a, v.x, v.y, v.z);
    nn.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

let barkMat = null;
export function barkMaterial() {
  if (barkMat) return barkMat;
  barkMat = new THREE.MeshLambertMaterial({ color: '#6f5a48', emissive: '#100c0a' });
  barkMat.userData.snowCover = 0.5;
  barkMat.onBeforeCompile = (sh) => {
    sh.vertexShader = `varying vec2 vBark;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = uv;');
    sh.fragmentShader = `varying vec2 vBark;
      float bkH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float bkN(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        vec2 a = vec2(mod(i.x, w), i.y), b = vec2(mod(i.x + 1.0, w), i.y);
        return mix(mix(bkH(a), bkH(b), f.x), mix(bkH(a + vec2(0.0, 1.0)), bkH(b + vec2(0.0, 1.0)), f.x), f.y); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        // Corteza: surcos verticales que se cortan y musgo suave abajo.
        float bk = bkN(vec2(vBark.x * 16.0, vBark.y * 2.6), 16.0) * 0.65 + bkN(vec2(vBark.x * 32.0, vBark.y * 7.0), 32.0) * 0.35;
        float groove = smoothstep(0.28, 0.62, bk);
        diffuseColor.rgb *= mix(0.42, 1.18, groove);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.14, 0.05), (1.0 - smoothstep(0.1, 0.9, vBark.y)) * 0.35 * groove);`);
  };
  barkMat.customProgramCacheKey = () => 'corteza-1';
  return barkMat;
}

// ---------- tres árboles ----------
const SHAPES = [
  // Roble redondo y generoso.
  [[0, 4.1, 0, 1.55, 1.25, 1.55], [1.25, 3.55, 0.35, 1.1, 0.9, 1.05], [-1.2, 3.6, 0.45, 1.1, 0.95, 1.1], [0.2, 3.45, -1.25, 1.15, 0.9, 1.05], [-0.25, 3.5, 1.25, 1.05, 0.85, 1.05], [0.45, 4.95, -0.2, 1.0, 0.8, 1.0]],
  // Jacarandá: sombrilla ancha y chata.
  [[0, 4.25, 0, 1.6, 0.85, 1.6], [1.65, 3.95, 0.2, 1.15, 0.68, 1.1], [-1.6, 4.0, -0.35, 1.15, 0.7, 1.15], [0.35, 3.9, 1.6, 1.15, 0.66, 1.1], [-0.3, 3.95, -1.6, 1.15, 0.68, 1.1], [0.2, 4.8, 0.1, 1.05, 0.6, 1.05]],
  // Alto y ovalado.
  [[0, 3.5, 0, 1.35, 1.15, 1.35], [0.35, 4.6, 0.15, 1.15, 1.1, 1.15], [-0.2, 5.65, -0.1, 0.82, 0.95, 0.82], [0.85, 3.3, -0.6, 0.9, 0.8, 0.9], [-0.9, 3.4, 0.5, 0.9, 0.85, 0.9]],
];
let treeKit = null;
function kitOf(tier) {
  if (treeKit) return treeKit;
  const cards = tier.ultra ? 240 : tier.bloom ? 140 : 84;
  const size = tier.ultra ? 0.98 : tier.bloom ? 1.24 : 1.45;
  const crowns = SHAPES.map((lobes, i) => crownGeometry({ lobes, cards, size, seed: i + 1 }));
  const sides = tier.ultra ? 14 : tier.bloom ? 9 : 7;
  const trunk = mergeGeometries([
    limb([[0, -0.1, 0], [0.05, 0.9, 0.04], [-0.04, 2.0, -0.03], [0.02, 3.3, 0.02]], 0.24, 0.12, sides, { flare: 0.95, seed: 2 }),
    limb([[0, 1.75, 0], [0.45, 2.45, 0.12], [1.05, 3.3, 0.3]], 0.115, 0.05, Math.max(5, sides - 3), { seed: 5 }),
    limb([[0, 1.95, 0], [-0.4, 2.6, 0.2], [-1.0, 3.35, 0.4]], 0.11, 0.05, Math.max(5, sides - 3), { seed: 8 }),
    limb([[0, 2.1, 0], [0.08, 2.75, -0.42], [0.18, 3.35, -1.0]], 0.1, 0.045, Math.max(5, sides - 3), { seed: 3 }),
  ]);
  treeKit = { crowns, trunk };
  return treeKit;
}

// ---------- sombras largas de luna ----------
// Una silueta de árbol acostada en el suelo (tronco y copa, dibujada en el shader) que multiplica el color del suelo
// hacia el lado contrario a la luna. Ni una luz ni un mapa de sombras más: un solo dibujo para todas.
let shadeMat = null;
function shadeMaterial() {
  if (shadeMat) return shadeMat;
  shadeMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uFrost },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `uniform float uTime; varying vec2 vP; varying float vD; varying float vS;\n${WIND_GLSL}
      void main(){
        vP = position.xz;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vS = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61);
        float k = max(0.0, position.z);
        w.xz += vec2(0.82, 0.57) * windGust(instanceMatrix[3].xz, uTime) * k * k * 0.25;
        vec4 mv = viewMatrix * w;
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uTime; uniform float uFrost; varying vec2 vP; varying float vD; varying float vS;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        // x: -1..1 a lo ancho; z: 0 en el pie del tronco, 1 en la punta de la copa.
        float t = vP.y;
        float trunk = (1.0 - smoothstep(0.035, 0.075, abs(vP.x))) * (1.0 - smoothstep(0.5, 0.62, t)) * smoothstep(-0.02, 0.02, t);
        vec2 q = vec2(vP.x * 1.12, (t - 0.7) / 0.3);
        float e = n(vP * vec2(5.0, 9.0) + vS * 40.0) * 0.36 + n(vP * vec2(13.0, 22.0) + vS * 90.0) * 0.2;
        float crown = 1.0 - smoothstep(0.62, 0.92, length(q) + e - 0.2);
        // Claros de luz que se cuelan entre las hojas.
        crown *= 0.72 + 0.28 * smoothstep(0.25, 0.6, n(vP * vec2(11.0, 19.0) + vS * 17.0 + sin(uTime * 0.6 + vS * 9.0) * 0.12));
        float a = max(trunk * 0.9, crown) * (1.0 - smoothstep(38.0, 72.0, vD));
        vec3 c = mix(vec3(0.4, 0.42, 0.56), vec3(0.5, 0.57, 0.8), uFrost);
        gl_FragColor = vec4(mix(vec3(1.0), c, a), 1.0);
      }`,
  });
  return shadeMat;
}
const SHADE_YAW = Math.atan2(-MOON_DIR.x, -MOON_DIR.z);
const SHADE_LEN = Math.hypot(MOON_DIR.x, MOON_DIR.z) / MOON_DIR.y;

// Un grupo de árboles instanciados: `begin()`, `add(...)` por cada uno y `end()`. Lo usan el jardín (una vez) y el
// mundo abierto (cada vez que cambiás de celda).
export function createTreePool(parent, tier, max) {
  const kit = kitOf(tier);
  const trunks = new THREE.InstancedMesh(kit.trunk, barkMaterial(), max);
  const crowns = kit.crowns.map((g) => new THREE.InstancedMesh(g, leafMaterial(), max));
  const shadeGeo = new THREE.PlaneGeometry(2, 1.06).rotateX(-Math.PI / 2).translate(0, 0, 0.49);
  const shades = new THREE.InstancedMesh(shadeGeo, shadeMaterial(), max);
  shades.renderOrder = 1;
  shades.userData.noSnow = true;
  shades.name = 'sombras-de-luna';
  for (const m of [trunks, shades, ...crowns]) {
    m.frustumCulled = false;
    m.count = 0;
    parent.add(m);
  }
  const o = new THREE.Object3D();
  let nT = 0;
  const nC = crowns.map(() => 0);
  return {
    trunks,
    crowns,
    begin() { nT = 0; nC.fill(0); },
    add(x, z, yaw, s, kind, color) {
      if (nT >= max) return;
      o.position.set(x, 0, z);
      o.rotation.set(0, yaw, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      trunks.setMatrixAt(nT, o.matrix);
      const c = crowns[kind];
      c.setMatrixAt(nC[kind], o.matrix);
      c.setColorAt(nC[kind]++, color);
      o.position.set(x, 0.024, z);
      o.rotation.set(0, SHADE_YAW, 0);
      o.scale.set((kind === 1 ? 2.9 : kind === 2 ? 1.7 : 2.4) * s, 1, 5.6 * s * SHADE_LEN);
      o.updateMatrix();
      shades.setMatrixAt(nT++, o.matrix);
    },
    end() {
      trunks.count = shades.count = nT;
      trunks.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true;
      crowns.forEach((c, i) => {
        c.count = nC[i];
        c.instanceMatrix.needsUpdate = true;
        if (c.instanceColor) c.instanceColor.needsUpdate = true;
      });
    },
  };
}

// ---------- el ahuehuete ----------
// Un sabino enorme y viejo: tronco ancho con contrafuertes, ramas gruesas y una copa que cae en cortinas.
export function ahuehuete(tier) {
  const g = new THREE.Group();
  const sides = tier.bloom ? 16 : 11;
  const parts = [limb([[0, -0.2, 0], [0.15, 1.8, 0.1], [-0.12, 4.0, -0.05], [0.05, 6.6, 0]], 0.95, 0.5, sides, { flare: 0.85, seed: 4, twist: 2 })];
  const r = rand(318);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const l = 3.0 + r() * 1.1;
    parts.push(limb([[0, 3.6 + (i % 3) * 0.7, 0], [Math.cos(a) * l * 0.5, 5.4 + r() * 0.6, Math.sin(a) * l * 0.5], [Math.cos(a) * l, 5.9 + r() * 0.8, Math.sin(a) * l]], 0.34, 0.1, 7, { seed: i }));
  }
  g.add(new THREE.Mesh(mergeGeometries(parts), barkMaterial()));
  const lobes = [[0, 8.0, 0, 2.5, 1.5, 2.5]];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    lobes.push([Math.cos(a) * 3.0, 7.0 + r() * 0.5, Math.sin(a) * 3.0, 1.85, 1.25, 1.85]);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.3;
    lobes.push([Math.cos(a) * 4.5, 5.7 + r() * 0.5, Math.sin(a) * 4.5, 1.15, 1.6 + r() * 0.5, 1.15]);
  }
  const crown = new THREE.Mesh(crownGeometry({ lobes, cards: tier.ultra ? 900 : tier.bloom ? 520 : 330, size: tier.ultra ? 1.15 : 1.45, seed: 77 }), leafMaterial().clone());
  crown.material.onBeforeCompile = leafMaterial().onBeforeCompile;
  crown.material.customProgramCacheKey = leafMaterial().customProgramCacheKey;
  crown.material.color.set('#4f7a45');
  g.add(crown);
  return g;
}

// Los gigantes del mundo infinito (wonders.js): un tronco enorme con raíces y contrafuertes, ramas como puentes y una copa
// ancha en terrazas. En unidades chicas (unos 9,5 de alto): se estira a 60 m. Dos geometrías, para instanciar.
export function giantTree(tier) {
  const rich = tier.bloom;
  const r = rand(777);
  const parts = [limb([[0, -0.3, 0], [0.12, 1.7, 0.06], [-0.1, 3.7, -0.06], [0.06, 6.0, 0.05], [0, 7.9, 0]], 0.92, 0.34, rich ? 22 : 13, { flare: 1.15, seed: 9, twist: 2.6 })];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.4;
    const l = 1.7 + r() * 1.0;
    parts.push(limb([[Math.cos(a) * 0.5, 0.75, Math.sin(a) * 0.5], [Math.cos(a) * l * 0.65, 0.2, Math.sin(a) * l * 0.65], [Math.cos(a + 0.2) * l, -0.18, Math.sin(a + 0.2) * l]], 0.3, 0.08, 7, { seed: i + 20 }));
  }
  const lobes = [[0, 8.6, 0, 2.2, 1.05, 2.2]];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.3;
    const y = 3.5 + i * 0.42;
    const l = 4.3 - i * 0.24 + r() * 0.5;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    parts.push(limb([[0, y, 0], [cx * l * 0.45, y + 0.75, cz * l * 0.45], [cx * l, y + 1.35 + r() * 0.3, cz * l]], 0.3 - i * 0.016, 0.07, rich ? 8 : 6, { seed: i }));
    lobes.push([cx * l * 0.94, y + 1.75, cz * l * 0.94, 1.75 - i * 0.05, 0.72, 1.75 - i * 0.05]);
    lobes.push([cx * l * 0.55, y + 1.95, cz * l * 0.55, 1.2, 0.6, 1.2]);
  }
  return {
    trunk: mergeGeometries(parts),
    crown: crownGeometry({ lobes, cards: tier.ultra ? 2600 : tier.grass >= 18000 ? 1900 : rich ? 1100 : 700, size: tier.grass >= 18000 ? 0.62 : 0.82, seed: 31 }),
  };
}

// ---------- pasto ----------
// Una mata: dos o tres láminas cruzadas con una docena de hojas pintadas. La base toma el mismo color que el suelo (en
// invierno, el de la nieve), así el pasto nace del suelo en vez de verse pegado encima.
let bladeTex = null;
function bladeTexture() {
  if (bladeTex) return bladeTex;
  const W = 512;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const r = rand(909);
  for (let q = 0; q < 2; q++) {
    const ox = q * (W / 2);
    const N = 30;
    for (let i = 0; i < N; i++) {
      const k = i / N;
      const x = ox + 34 + r() * (W / 2 - 68);
      const mid = 1 - Math.abs((x - ox) / (W / 2) - 0.5) * 1.2;
      const h = (0.42 + r() * 0.55) * H * mid * (1.15 - k * 0.35);
      const lean = (r() - 0.5) * 46 + ((x - ox) / (W / 2) - 0.5) * 34;
      const w = 3.4 + r() * 3.2;
      const l = 105 + k * 100 + r() * 50;
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.beginPath();
      g.moveTo(x - w, H);
      g.quadraticCurveTo(x - w * 0.6 + lean * 0.25, H - h * 0.6, x + lean, H - h);
      g.quadraticCurveTo(x + w * 0.7 + lean * 0.3, H - h * 0.55, x + w, H);
      g.fill();
    }
  }
  bladeTex = releaseAfterUpload(new THREE.CanvasTexture(c));
  bladeTex.colorSpace = THREE.SRGBColorSpace;
  bladeTex.anisotropy = 4;
  bladeTex.wrapS = THREE.ClampToEdgeWrapping;
  bladeTex.wrapT = THREE.ClampToEdgeWrapping;
  return bladeTex;
}
export function tuftGeometry(tier) {
  const planes = tier.bloom ? 3 : 2;
  const parts = [];
  for (let i = 0; i < planes; i++) {
    const g = new THREE.PlaneGeometry(0.78, 1, 1, tier.ultra ? 3 : 1).translate(0, 0.5, 0);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 0.5 + (i % 2) * 0.5);
    g.translate(0, 0, (i - 1) * 0.07);
    g.rotateY((i / planes) * Math.PI + 0.3);
    parts.push(g);
  }
  const g = mergeGeometries(parts);
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
let tuftMat = null;
// Quiénes caminan por el pasto (vos, tu mascota y dos más): las matas se abren a su paso. x, z y cuánto (0 = nadie).
export const uFeet = { value: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)] };
export function tuftMaterial(ground = '#ffffff') {
  if (tuftMat) return tuftMat;
  tuftMat = new THREE.MeshLambertMaterial({ map: bladeTexture(), alphaTest: 0.4, side: THREE.DoubleSide });
  tuftMat.userData.noSnow = true; // el invierno lo resuelve su propio color (nace de la nieve)
  const uBase = { value: new THREE.Color(ground) };
  tuftMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime, uFrost, uBase, uFeet, uDay: DAY_U.uDay });
    sh.vertexShader = `uniform float uTime; uniform float uFrost; uniform vec3 uFeet[4]; varying float vTh; varying float vTr;\n${WIND_GLSL}${sh.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        vTh = position.y;
        vTr = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float h2 = position.y * position.y;
        float G = windGust(ip.xz, uTime);
        float bend = (0.1 + G * 0.95 + sin(uTime * 3.1 + ip.x * 1.1 - ip.z * 0.85) * 0.08 * (0.3 + G)) * h2 * (1.0 - uFrost * 0.55);
        transformed.x += bend * 0.24;
        transformed.z += bend * 0.17;
        transformed.y -= bend * 0.07;
        transformed.y -= 0.3 * uFrost; // en invierno la nieve tapa el pie de la mata: sólo asoman las puntas
        // Se aplastan y se abren bajo los pies.
        for (int i = 0; i < 4; i++) {
          vec2 away = ip.xz - uFeet[i].xy;
          float fd = length(away);
          float press = uFeet[i].z * (1.0 - smoothstep(0.12, 0.78, fd));
          transformed.xz += away / max(fd, 0.05) * press * position.y * 0.62;
          transformed.y -= press * position.y * 0.5;
        }
        // Cerca de la cámara se achican (no tapan la vista); de lejos se funden con el suelo.
        float camD = distance((modelMatrix * vec4(ip, 1.0)).xz, cameraPosition.xz);
        transformed *= mix(0.25, 1.0, smoothstep(1.1, 4.0, camD)) * (1.0 - smoothstep(46.0, 62.0, camD));`);
    sh.fragmentShader = `uniform float uFrost; uniform float uDay; uniform vec3 uBase; varying float vTh; varying float vTr;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `vec4 tfT = texture2D(map, vMapUv);
        vec2 tfd = max(abs(dFdx(vMapUv)) * 512.0, abs(dFdy(vMapUv)) * 128.0);
        tfT.a *= 1.0 + max(0.0, log2(max(tfd.x, tfd.y))) * 0.35;
        diffuseColor.a *= tfT.a;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float t = clamp(vTh, 0.0, 1.0);
          vec3 tip = diffuseColor.rgb * mix(0.45, 1.1, tfT.r) * mix(0.7, 1.2, t);
          // Invierno: pasto seco y dorado con la punta escarchada, que asoma de la nieve.
          vec3 dry = mix(vec3(0.5, 0.36, 0.19), vec3(0.42, 0.4, 0.36), vTr) * mix(0.6, 1.15, tfT.r);
          vec3 cold = mix(dry, vec3(0.86, 0.91, 1.0), smoothstep(0.45, 0.95, t + (tfT.r - 0.6) * 0.5) * 0.75);
          tip = mix(tip, cold, uFrost);
          tip *= 1.0 + 0.45 * uDay * (1.0 - uFrost);
          vec3 low = mix(uBase, vec3(0.86, 0.89, 0.98), uFrost);
          diffuseColor.rgb = mix(low * mix(0.9, 0.92, uFrost), tip, smoothstep(mix(0.02, 0.24, uFrost), mix(0.5, 0.6, uFrost), t));
        }`)
      // Las láminas se ven de los dos lados con la misma luz (si no, la mitad de las hojas salía negra).
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vTh * vTh * 0.14;`);
  };
  tuftMat.customProgramCacheKey = () => 'mata-3';
  return tuftMat;
}
