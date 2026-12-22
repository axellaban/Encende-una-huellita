// Las agujas del árbol de Navidad: ramitos de pino sembrados sobre las ramas horneadas (src/modelos/navidad.bin),
// que por sí solas se ven facetadas de cerca. Cada ramito es una tarjeta con recorte que cae siguiendo la rama, toma el
// color (con su sombra y su nieve) del punto donde nace y se mece apenas en la punta. Un solo dibujo por árbol.
import * as THREE from 'three';
import { releaseAfterUpload } from './release.js';
import { peek } from './peek.js';
import { uTime, rand } from './world.js';


let tex = null;
export function sprigTexture() {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const r = rand(77);
  g.lineCap = 'round';
  // Un tallito principal y cuatro laterales, cada uno con sus agujas hacia la punta (de atrás para adelante).
  const twig = (x0, y0, a, len, need, L) => {
    const n = Math.round(len / 3.2);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const x = x0 + Math.sin(a) * len * t;
        const y = y0 - Math.cos(a) * len * t;
        for (const s of [-1, 1]) {
          const na = a + s * (0.95 - 0.45 * t + (r() - 0.5) * 0.3) * (pass ? 0.72 : 1);
          const nl = need * (1 - 0.45 * t) * (0.75 + r() * 0.45);
          const v = Math.min(255, L * (pass ? 1.18 : 0.72) * (0.75 + 0.35 * t + r() * 0.2));
          g.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
          g.lineWidth = pass ? 2.6 : 3.4;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.sin(na) * nl, y - Math.cos(na) * nl);
          g.stroke();
        }
      }
    }
    g.strokeStyle = `rgb(${(L * 0.5) | 0},${(L * 0.42) | 0},${(L * 0.34) | 0})`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0 + Math.sin(a) * len * 0.9, y0 - Math.cos(a) * len * 0.9);
    g.stroke();
  };
  for (const [t, s] of [[0.22, -1], [0.3, 1], [0.5, -1], [0.58, 1]]) twig(128, 246 - 200 * t, s * 0.72, 104 * (1 - t * 0.5), 34, 175);
  twig(128, 248, 0, 212, 46, 205);
  tex = releaseAfterUpload(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let mat = null;
function sprigMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ map: sprigTexture(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4 });
  mat.userData.noSnow = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = `uniform float uTime; attribute float aSnow; varying float vPSnow;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPSnow = aSnow;
        // Sólo se mueve la punta: cada ramito a su ritmo.
        transformed += normal * uv.y * uv.y * 0.03 * sin(uTime * 1.3 + position.x * 2.1 + position.y * 1.7 + position.z * 1.3);`);
    sh.fragmentShader = `varying float vPSnow;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `vec4 pnT = texture2D(map, vMapUv);
        // De lejos los mipmaps adelgazan las agujas: se compensa para que la rama no se vuelva rala.
        vec2 pnd = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 256.0;
        pnT.a *= 1.0 + max(0.0, log2(max(max(pnd.x, pnd.y), 1.0))) * 0.35;
        diffuseColor *= pnT;
        // Nieve apoyada en las agujas, más hacia la punta y sobre las de adelante.
        float pnS = smoothstep(0.44, 0.92, vPSnow + pnT.r * 0.45 + vMapUv.y * 0.18);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.89, 1.0) * (0.55 + 0.5 * pnT.r), pnS);`)
      // Las dos caras se iluminan igual (la normal es la de la rama, no la de la tarjeta).
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  mat.customProgramCacheKey = () => 'agujas-1';
  return peek(mat);
}

// `tree`: la geometría horneada; `count`: cuántos ramitos; `size`: largo de cada uno (m del árbol).
export function pineSprigs(tree, count, size = 0.6) {
  const P = tree.attributes.position;
  const N = tree.attributes.normal;
  const C = tree.attributes.color;
  const I = tree.index;
  const r = rand(4021);
  // Hasta dónde llegan las ramas a cada altura: sólo se siembra en la parte de afuera.
  const BIN = 0.35;
  const reach = [];
  for (let i = 0; i < P.count; i++) {
    const b = Math.floor(P.getY(i) / BIN);
    reach[b] = Math.max(reach[b] || 0, Math.hypot(P.getX(i), P.getZ(i)));
  }
  const tri = [];
  const cum = [];
  let total = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (let t = 0; t < I.count; t += 3) {
    const i = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
    a.fromBufferAttribute(P, i[0]);
    b.fromBufferAttribute(P, i[1]);
    c.fromBufferAttribute(P, i[2]);
    const y = (a.y + b.y + c.y) / 3;
    const rad = Math.hypot((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
    if (y < 0.45 || rad < (reach[Math.floor(y / BIN)] || 0) * 0.55) continue;
    if (C.getY(i[0]) < C.getX(i[0]) * 1.02 && C.getZ(i[0]) < C.getX(i[0])) continue; // el tronco
    total += e1.subVectors(b, a).cross(e2.subVectors(c, a)).length();
    tri.push(i);
    cum.push(total);
  }
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const snow = [];
  const idx = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const out = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let k = 0; k < count && tri.length; k++) {
    const want = ((k + r()) / count) * total; // estratificado: parejo y sin huecos
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < want) lo = m + 1; else hi = m; }
    const i = tri[lo];
    let u = r();
    let w = r();
    if (u + w > 1) { u = 1 - u; w = 1 - w; }
    const q = [1 - u - w, u, w];
    p.set(0, 0, 0);
    n.set(0, 0, 0);
    const cc = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      p.addScaledVector(v.fromBufferAttribute(P, i[j]), q[j]);
      n.addScaledVector(v.fromBufferAttribute(N, i[j]), q[j]);
      cc[0] += C.getX(i[j]) * q[j];
      cc[1] += C.getY(i[j]) * q[j];
      cc[2] += C.getZ(i[j]) * q[j];
    }
    if (n.lengthSq() < 1e-6) continue;
    n.normalize();
    if (n.y < -0.55) continue; // la panza de la rama no se ve
    out.set(p.x, 0, p.z).normalize();
    // Hacia dónde cae el ramito: siguiendo la rama, para afuera y para abajo, con un poco de desorden.
    dir.copy(out).multiplyScalar(0.9);
    dir.y -= 0.55;
    dir.addScaledVector(n, -dir.dot(n));
    if (dir.lengthSq() < 1e-4) dir.copy(out);
    dir.normalize().addScaledVector(n, 0.3 + r() * 0.3);
    dir.x += (r() - 0.5) * 0.55;
    dir.z += (r() - 0.5) * 0.55;
    dir.normalize();
    side.crossVectors(dir, n);
    if (side.lengthSq() < 1e-4) continue;
    side.normalize();
    const taper = 0.62 + 0.38 * (1 - p.y / 12);
    const L = size * taper * (0.75 + r() * 0.5);
    const W = L * 0.46;
    // Color: el verde de la rama (más vivo que en la malla, que es el fondo oscuro) y su nieve aparte.
    const white = Math.min(cc[0], cc[1], cc[2]);
    const sn = THREE.MathUtils.clamp(white * 1.5 - 0.1, 0, 0.62) * (0.6 + r() * 0.6) + Math.max(0, n.y) * 0.2 * r();
    const g = 0.75 + r() * 0.5;
    const lum = THREE.MathUtils.clamp((cc[1] - white) * 6 + 0.45, 0.35, 1.1) * g;
    n.addScaledVector(out, 0.35);
    n.y += 0.12;
    n.normalize();
    const B = pos.length / 3;
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      v.copy(p).addScaledVector(n, 0.02).addScaledVector(dir, L * (t - 0.22)).addScaledVector(side, W * s);
      v.y -= t * t * L * 0.1;
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      uv.push((s + 1) / 2, t);
      col.push(0.07 * lum, 0.27 * lum, 0.105 * lum);
      snow.push(sn);
    }
    idx.push(B, B + 1, B + 2, B, B + 2, B + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSnow', new THREE.Float32BufferAttribute(snow, 1));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, sprigMaterial());
  m.userData.noSnow = true;
  return m;
}
