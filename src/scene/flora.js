// La vegetación del jardín, del mundo abierto y del ahuehuete, en todos los niveles (celular incluido).
//
// Copas: en vez de piedras facetadas, matas de hojas. Cada copa son unas cuantas "nubes" de tarjetas con un ramito de
// hojas recortado que SIEMPRE miran a la cámara (la geometría guarda el centro de cada tarjeta y el shader abre las
// cuatro puntas en pantalla), con las normales de una esfera: así la luz corre suave por toda la copa, el borde sale
// de hojas y no hay tarjetas de canto. Adentro va un corazón oscuro para que no se vea el cielo a través.
// Pesan menos triángulos que las facetadas de antes (~260 por árbol).
import * as THREE from 'three';
import { DAY_U } from './daylight.js';
import { SUN_U } from './sunshade.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime, rand, WIND_GLSL } from './world.js';
import { peek } from './peek.js';

// La luna (igual que en world.js): hacia dónde caen las sombras largas del jardín.
export const MOON_DIR = new THREE.Vector3(-30, 50, -40).normalize();

// Invierno: 0 fuera de temporada, 1 con la capa de Navidad. Un solo valor para toda la vegetación.
export const uFrost = { value: 0 };
export function setFrost(on) { uFrost.value = on ? 1 : 0; }

// Pasa un dibujo de canvas a textura sin perder el color de los bordes: lo transparente se rellena con `fill` (si no, al
// alejarse los bordes se oscurecen y la dirección de las hojas se tuerce). Sin corrección de color: son datos.
export function packTexture(c, fill) {
  const W = c.width;
  const H = c.height;
  const src = c.getContext('2d').getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = (y * W + x) * 4;
      const b = ((H - 1 - y) * W + x) * 4;
      const solid = src[a + 3] > 60;
      for (let k = 0; k < 3; k++) out[b + k] = solid ? src[a + k] : fill[k];
      out[b + 3] = src[a + 3];
    }
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  c.width = c.height = 1; // el lienzo ya no hace falta
  return t;
}

// ---------- ramitos de hojas (4 dibujos en una sola textura) ----------
// Rojo: cuánta luz le llega a la hoja. Verde y azul: hacia dónde mira. Cada hoja tiene dos mitades (se dobla en la nervadura)
// y se inclina hacia afuera del ramito: la luz del sol o de los faroles la recorre una por una, como si estuviera modelada.
let leafTex = null;
function leafAtlas() {
  if (leafTex) return leafTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = rand(4242);
  const dir = (v) => Math.max(0, Math.min(255, 128 + v * 127));
  const leaf = (x, y, rot, len, wid, l, ox, oy) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    for (const s of [-1, 1]) {
      // Hacia dónde mira esta mitad (en el dibujo, y para arriba).
      const nx = ox * 0.62 - Math.sin(rot) * s * 0.42;
      const ny = -oy * 0.62 - Math.cos(rot) * s * 0.42;
      const k = s < 0 ? 1 : 0.9;
      const col = (v) => `rgb(${Math.min(255, v * k)},${dir(nx)},${dir(ny)})`;
      const gr = g.createLinearGradient(-len, 0, len, 0);
      gr.addColorStop(0, col(l * 0.55));
      gr.addColorStop(0.45, col(l * 0.92));
      gr.addColorStop(1, col(l * 1.06));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-len, 0);
      g.bezierCurveTo(-len * 0.55, s * wid * 1.35, len * 0.35, s * wid * 1.25, len, 0);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = `rgba(${l * 0.62},128,128,0.75)`;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(-len * 0.95, 0);
    g.lineTo(len * 0.72, 0);
    g.stroke();
    g.restore();
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * S + S / 2;
    const oy = Math.floor(q / 2) * S + S / 2;
    // De atrás (afuera, en sombra) hacia adelante (adentro, claras): cada hoja apunta hacia afuera del ramito.
    const N = 84;
    for (let i = 0; i < N; i++) {
      const k = i / N;
      const a = i * 2.399 + (r() - 0.5) * 0.7;
      const d = Math.sqrt(1 - k * 0.96) * (82 + r() * 18);
      const len = 14.5 + r() * 6.5 - k * 2;
      const l = 132 + k * 62 + r() * 54;
      leaf(ox + Math.cos(a) * d, oy + Math.sin(a) * d, a + (r() - 0.5) * (1.6 + k * 2.6), len, len * 0.54, Math.min(250, l), Math.cos(a) * (1 - k * 0.7), Math.sin(a) * (1 - k * 0.7));
    }
  }
  leafTex = packTexture(c, [120, 128, 128]);
  return leafTex;
}

// ---------- copas ----------
// `lobes`: [x, y, z, rx, ry, rz]. Devuelve posición (el centro de cada tarjeta), normal, uv, color (luz ambiente
// guardada: más oscuro abajo y adentro) y aCard (esquina x, esquina y, fase, 1 = tarjeta / 0 = corazón).
// `puffs`: a cada nube le salen otras más chicas alrededor: la copa se lee en racimos, cada uno con su luz arriba y su
// sombra abajo (es lo que la hace ver esculpida).
export function crownGeometry({ lobes, cards = 110, size = 1.15, seed = 1, core = 1, puffs = 0 }) {
  const r = rand(seed * 7919 + 13);
  const big = lobes.length;
  if (puffs) {
    lobes = lobes.slice();
    for (let li = 0; li < big; li++) {
      const [x, y, z, rx, ry, rz] = lobes[li];
      for (let k = 0; k < puffs; k++) {
        const u = -0.25 + ((k + 0.5) / puffs) * 1.1 + (r() - 0.5) * 0.2;
        const a = k * 2.4 + li * 1.3 + r() * 0.6;
        const h = Math.sqrt(Math.max(0, 1 - u * u));
        const q = 0.44 + r() * 0.14;
        lobes.push([x + Math.cos(a) * h * rx * 0.82, y + u * ry * 0.86, z + Math.sin(a) * h * rz * 0.82, rx * q, ry * q * 1.05, rz * q]);
      }
    }
  }
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const card = [];
  const twig = []; // la fase de su rama (todo el racimo se mueve junto)
  const idx = [];
  const box = new THREE.Box3();
  for (const [x, y, z, rx, ry, rz] of lobes) {
    box.expandByPoint(new THREE.Vector3(x - rx, y - ry, z - rz));
    box.expandByPoint(new THREE.Vector3(x + rx, y + ry, z + rz));
  }
  const C = box.getCenter(new THREE.Vector3());
  const R = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const limbOf = (li) => (li < big || !puffs ? li : Math.floor((li - big) / puffs)); // los racimos chicos van con su nube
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
      n.multiplyScalar(0.8).addScaledVector(q, 0.4);
      n.y += 0.08;
      n.normalize();
      const s = size * (0.78 + r() * 0.5) * 0.5;
      const rot = r() * Math.PI * 2;
      const ph = r();
      const cell = Math.floor(r() * 4);
      const u0 = (cell % 2) * 0.5;
      const v0 = Math.floor(cell / 2) * 0.5;
      // Luz guardada: la de toda la copa por la de su racimo. Arriba tibia, abajo azulada.
      const top = 0.5 + 0.5 * ((p.y - y) / ry);
      const sh = shade(p) * (0.5 + 0.68 * top) * (0.9 + r() * 0.2);
      const warm = (top - 0.45) * 0.3 + (r() - 0.5) * 0.1;
      const b = pos.length / 3;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        uv.push(u0 + (cx * 0.49 + 0.5) * 0.5, v0 + (cy * 0.49 + 0.5) * 0.5);
        col.push(sh * (1 + warm), sh, sh * (1 - warm));
        card.push((cx * Math.cos(rot) - cy * Math.sin(rot)) * s, (cx * Math.sin(rot) + cy * Math.cos(rot)) * s, ph, 1);
        twig.push((limbOf(li) * 0.618) % 1);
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
    for (const [x, y, z, rx, ry, rz] of lobes.slice(0, big)) {
      const b = pos.length / 3;
      const cell = Math.floor(r() * 4);
      for (let i = 0; i < ip.count; i++) {
        const j = 0.54 + r() * 0.16;
        n.set(ip.getX(i), ip.getY(i), ip.getZ(i));
        const p = new THREE.Vector3(x + n.x * rx * j, y + n.y * ry * j, z + n.z * rz * j);
        pos.push(p.x, p.y, p.z);
        nor.push(n.x, n.y, n.z);
        // Estampado de hojas (el centro tupido del ramito): donde faltan tarjetas se ven hojas en sombra y no una bola lisa.
        const ua = r() * Math.PI * 2;
        const ur = 0.05 + Math.sqrt(r()) * 0.12;
        uv.push((cell % 2) * 0.5 + 0.25 + Math.cos(ua) * ur, Math.floor(cell / 2) * 0.5 + 0.25 + Math.sin(ua) * ur);
        const sh = shade(p) * (0.42 + 0.2 * n.y);
        col.push(sh, sh, sh);
        twig.push((limbOf(lobes.findIndex((l) => l[0] === x && l[1] === y && l[2] === z)) * 0.618) % 1);
        card.push(x - p.x, y - p.y, z - p.z, 0); // hacia el centro del racimo: cerca de la cámara se achica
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
  g.setAttribute('aTwig', new THREE.Float32BufferAttribute(twig, 1));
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
    sh.vertexShader = `uniform float uTime; attribute vec4 aCard; attribute float aTwig; varying float vCard; varying vec3 vLeafV; varying vec2 vLfR;\n${WIND_GLSL}${sh.vertexShader}`
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        // Cada tarjeta es una almohadita: la normal se abre hacia sus puntas (en pantalla).
        transformedNormal = normalize(transformedNormal + vec3(aCard.xy * 0.55, 0.0) * aCard.w);`)
      .replace('#include <project_vertex>', `vCard = aCard.w;
        vec4 mvPosition = vec4(transformed, 1.0);
        {
          // El corazón oscuro de la copa se encoge cuando la cámara está cerca: si no, se veía un huevo liso.
          vec4 lfC0 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            lfC0 = instanceMatrix * lfC0;
          #endif
          float lfN0 = 1.0 - smoothstep(2.5, 7.0, length((modelViewMatrix * lfC0).xyz));
          mvPosition.xyz += aCard.xyz * (1.0 - aCard.w) * lfN0;
        }
        float lfS = length(modelMatrix[0].xyz);
        vec3 lfW = (modelMatrix * mvPosition).xyz;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          lfW = (modelMatrix * mvPosition).xyz;
          lfS *= length(instanceMatrix[0].xyz);
        #endif
        // El árbol en el viento: tronco, rama y, al final, cada ramito que gira y tiembla.
        vec3 lfR = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          lfR = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        #endif
        float lfG = windGust(lfW.xz, uTime - 0.25);
        mvPosition.xyz += windTree(lfW, lfR.xz, max(0.0, lfW.y - lfR.y), aTwig, uTime);
        mvPosition = modelViewMatrix * mvPosition;
        float lfA = sin(uTime * (1.1 + aCard.z * 1.3) + aCard.z * 40.0) * (0.05 + lfG * 0.13) + sin(uTime * (6.5 + aCard.z * 4.0) + aCard.z * 70.0) * 0.075 * lfG * lfG;
        float lfC = cos(lfA), lfN = sin(lfA);
        // Muy cerca de la cámara se achican (que un ramito no tape toda la pantalla).
        float lfF = smoothstep(0.5, 2.6, -mvPosition.z) * aCard.w;
        // Cuánto quedó girado el ramito en pantalla: sus hojas miran para otro lado.
        vec2 lfQ = sign(fract(uv * 2.0) - 0.5);
        vec2 lfB = vec2(dot(aCard.xy, lfQ), lfQ.x * aCard.y - lfQ.y * aCard.x) / max(1e-4, length(aCard.xy) * 1.4142);
        vLfR = vec2(lfB.x * lfC - lfB.y * lfN, lfB.x * lfN + lfB.y * lfC);
        mvPosition.xy += mat2(lfC, lfN, -lfN, lfC) * aCard.xy * lfS * lfF;
        mvPosition.z += aCard.w * 0.12;
        vLeafV = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = `#define SUN_TAPS 1
#define SUN_OFF 0.3
uniform float uFrost; uniform float uDay; uniform vec3 uMoonDir; varying float vCard; varying vec3 vLeafV; varying vec2 vLfR; float leafL; vec2 leafN;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `vec4 lfT = texture2D(map, vMapUv);
        if (vCard < 0.5) lfT.a = 1.0;
        else {
          // De lejos los mipmaps adelgazan el recorte: se compensa para que la copa no se vuelva rala.
          vec2 lfd = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 512.0;
          lfT.a *= 1.0 + max(0.0, log2(max(lfd.x, lfd.y))) * 0.3;
        }
        leafL = lfT.r * lfT.r;
        leafN = (lfT.gb * 2.0 - 1.0) * vCard;
        diffuseColor.a *= lfT.a;
        // Las hojas en luz tiran al amarillo y las de abajo al azul verdoso: la copa deja de ser de un solo verde.
        diffuseColor.rgb *= leafL * mix(vec3(0.8, 0.94, 1.12), vec3(1.16, 1.08, 0.82), smoothstep(0.15, 0.85, leafL));
        diffuseColor.rgb *= 1.0 + uDay * mix(1.3, 0.7, uFrost); // de día las hojas se ven verdes`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 lfV = vec2(leafN.x * vLfR.x - leafN.y * vLfR.y, leafN.x * vLfR.y + leafN.y * vLfR.x);
          normal = normalize(normal + vec3(lfV, 0.0) * 0.8);
        }`)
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
  leafMat.customProgramCacheKey = () => 'hojas-6';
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
  // Con ejes fijos (no los de Frenet) el anillo no gira de golpe. Se usa el eje más atravesado a la rama: con uno paralelo,
  // el anillo se aplastaba y la rama quedaba como un tablón.
  const X = [[1, 0, 0], [0, 0, 1], [0, 1, 0]].map((v) => new THREE.Vector3(...v))
    .map((v) => [Math.max(...fr.tangents.map((T) => Math.abs(T.dot(v)))), v]).sort((p, q) => p[0] - q[0])[0][1];
  const around = Math.max(1, Math.round((r0 * Math.PI * 2) / 1.2)); // vetas del mismo ancho en un tronco gordo y en uno fino
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const c = curve.getPointAt(t);
    const T = fr.tangents[j];
    const B = new THREE.Vector3().crossVectors(T, X).normalize();
    const N = new THREE.Vector3().crossVectors(B, T).normalize();
    const rr = THREE.MathUtils.lerp(r0, r1, t ** 0.8);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const root = flare * Math.exp(-t * 7) * (0.55 + 0.75 * Math.max(0, Math.sin(a * 3 + seed)) ** 2);
      const k = rr * (1 + 0.07 * Math.sin(a * 5 + t * twist * 6 + seed) + root);
      pos.push(c.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * k, c.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * k, c.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * k);
      uv.push((i / sides) * around, t * curve.getLength());
    }
  }
  const W = sides + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * W + i;
      idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); // caras hacia afuera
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
  Object.assign(barkMat.userData, { snowLast: true, snowAfter: 'bk *= 1.0 - snowK * 0.8; groove = mix(groove, 1.0, snowK * 0.8);' });
  barkMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    // El tronco se dobla con la misma cuenta que la copa: las ramas no se despegan de las hojas.
    sh.vertexShader = `uniform float uTime; varying vec2 vBark;\n${WIND_GLSL}${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = uv;')
      .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          vec3 bkR = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        #else
          vec3 bkR = modelMatrix[3].xyz;
        #endif
        vec3 bkW = (modelMatrix * mvPosition).xyz;
        mvPosition.xyz += windTree(bkW, bkR.xz, max(0.0, bkW.y - bkR.y), 0.3, uTime);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = `varying vec2 vBark;
      float bkH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float bkN(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        vec2 a = vec2(mod(i.x, w), i.y), b = vec2(mod(i.x + 1.0, w), i.y);
        return mix(mix(bkH(a), bkH(b), f.x), mix(bkH(a + vec2(0.0, 1.0)), bkH(b + vec2(0.0, 1.0)), f.x), f.y); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        // Corteza: surcos verticales que se cortan y musgo suave abajo.
        float bk = bkN(vec2(vBark.x * 16.0, vBark.y * 1.5), 16.0) * 0.65 + bkN(vec2(vBark.x * 32.0, vBark.y * 3.6), 32.0) * 0.35;
        float bf = bkN(vec2(vBark.x * 64.0 + bk * 3.0, vBark.y * 9.0), 64.0);
        bk += (bf - 0.5) * 0.3;
        float groove = smoothstep(0.26, 0.6, bk);
        diffuseColor.rgb *= mix(vec3(0.36, 0.33, 0.34), vec3(1.2, 1.17, 1.12), groove) * (0.84 + 0.32 * bf);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.14, 0.05), (1.0 - smoothstep(0.1, 0.9, vBark.y)) * 0.35 * groove);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // De noche la corteza no se va a negro: agarra el azul del cielo de arriba y un filito de luz en el contorno.
        {
          float bUp = clamp(dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 0.5 + 0.5, 0.0, 1.0);
          float bRim = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.52, 0.78) * (0.22 + 0.3 * bUp) + vec3(0.03, 0.033, 0.05) * bRim * bRim * bRim * groove;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Los surcos agarran luz: la normal se inclina según cuánto sube o baja la corteza.
          vec3 bpX = dFdx(vViewPosition), bpY = dFdy(vViewPosition);
          float bh = groove * 0.042 + bk * 0.034;
          vec3 bR1 = cross(bpY, normal), bR2 = cross(normal, bpX);
          float bDet = dot(bpX, bR1);
          vec3 bG = sign(bDet) * (dFdx(bh) * bR1 + dFdy(bh) * bR2);
          normal = normalize(max(abs(bDet), 1e-7) * normal + bG * (1.0 - smoothstep(9.0, 26.0, length(vViewPosition))));
        }`);
  };
  barkMat.customProgramCacheKey = () => 'corteza-6';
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
  const cards = tier.ultra ? 330 : tier.bloom ? 190 : 104;
  const size = tier.ultra ? 1.0 : tier.bloom ? 1.16 : 1.4;
  const crowns = SHAPES.map((lobes, i) => crownGeometry({ lobes, cards, size, seed: i + 1, puffs: tier.bloom ? 4 : 2 }));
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
    uniforms: { uTime, uFrost, uShC: SUN_U.uShC },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `uniform float uTime; uniform vec4 uShC; varying vec2 vP; varying float vD; varying float vS; varying float vFar;\n${WIND_GLSL}
      void main(){
        vP = position.xz;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vS = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61);
        float k = max(0.0, position.z);
        w.xz += vec2(0.82, 0.57) * windGust(instanceMatrix[3].xz, uTime) * k * k * 0.25;
        vec4 mv = viewMatrix * w;
        vD = -mv.z;
        // Cerca tuyo están las sombras de verdad (sunshade.js): estas quedan sólo para lo que está más lejos.
        vFar = mix(1.0, smoothstep(25.0, 33.0, distance(w.xz, uShC.xz)), uShC.w);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uTime; uniform float uFrost; varying float vFar; varying vec2 vP; varying float vD; varying float vS;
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
        float a = max(trunk * 0.9, crown) * (1.0 - smoothstep(38.0, 72.0, vD)) * vFar;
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
  shades.userData.noSnow = shades.userData.noSun = true;
  shades.name = 'sombras-de-luna';
  for (const m of [trunks, shades, ...crowns]) {
    m.frustumCulled = false;
    m.userData.seen = {};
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
    parts.push(limb([[0, 3.6 + (i % 3) * 0.7, 0], [Math.cos(a) * l * 0.5, 5.4 + r() * 0.6, Math.sin(a) * l * 0.5], [Math.cos(a) * l, 5.9 + r() * 0.8, Math.sin(a) * l]], 0.34, 0.1, tier.bloom ? 10 : 7, { seed: i }));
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
  const crown = new THREE.Mesh(crownGeometry({ lobes, cards: tier.ultra ? 1300 : tier.bloom ? 820 : 420, size: tier.ultra ? 1.15 : 1.4, seed: 77, puffs: tier.bloom ? 2 : 0 }), leafMaterial().clone());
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

// Quiénes caminan por el pasto (vos, tu mascota y dos más): las matas de meadow.js se abren a su paso. x, z y cuánto (0 = nadie).
export const uFeet = { value: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)] };
