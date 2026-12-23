// Miniaturas 3D para la interfaz: cada regalito y cada cosita se dibuja con su propio modelo, chiquito, en vez de un
// emoji. Usa el mismo renderer del jardín en un destino aparte (no toca la pantalla) y un material propio, sin luces
// de la escena: así no recompila nada del jardín. Se hace una vez por modelo, de a una por cuadro.
import * as THREE from 'three';
import { SUN_U } from './scene/sunshade.js';

const N = 176;
const done = new Map();
const queue = [];
let rt = null;
let scene = null;
let cam = null;
let mat = null;
let px = null;
let busy = false;

function setup() {
  rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 });
  px = new Uint8Array(N * N * 4);
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vV; void main() { vC = color; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    // Luz tibia de arriba a la izquierda, relleno violeta de abajo, brillo de cera y borde dorado. Sale ya en sRGB.
    fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN); vec3 v = normalize(vV); if (!gl_FrontFacing) n = -n;
        vec3 l = normalize(vec3(-0.45, 0.75, 0.62));
        float d = clamp(dot(n, l) * 0.62 + 0.38, 0.0, 1.0);
        float s = pow(clamp(dot(n, normalize(l + v)), 0.0001, 1.0), 38.0);
        float r = 1.0 - clamp(dot(n, v), 0.0, 1.0);
        vec3 c = vC * mix(vec3(0.34, 0.24, 0.42), vec3(1.42, 1.26, 1.06), d) + vec3(1.0, 0.92, 0.78) * s * 0.34 + vec3(1.0, 0.62, 0.3) * r * r * r * 0.4;
        c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.22) * 1.12;
        gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
      }`,
  });
}

function draw(renderer, mesh, turn) {
  if (!rt) setup();
  const g = new THREE.Group();
  mesh.updateMatrixWorld(true);
  mesh.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.color) return;
    const m = new THREE.Mesh(o.geometry, mat);
    m.matrixAutoUpdate = false;
    m.matrix.copy(o.matrixWorld);
    g.add(m);
  });
  g.rotation.set(0.24, turn, 0);
  scene.add(g);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  const s = b.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(b.max.x - b.min.x, b.max.y - b.min.y) * 0.5 || s.radius || 1;
  b.getCenter(s.center);
  cam.position.set(s.center.x, s.center.y, s.center.z + (b.max.z - b.min.z) * 0.5 + (r * 1.01) / Math.tan((12 * Math.PI) / 180));
  cam.lookAt(s.center);
  cam.updateMatrixWorld();
  const was = { rt: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), auto: renderer.autoClear, sun: SUN_U.uShK.value.clone() };
  SUN_U.uShK.value.x = SUN_U.uShK.value.y = 0; // sin las sombras del jardín
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, N, N, px);
  renderer.setRenderTarget(was.rt);
  renderer.setClearColor(was.clear, was.a);
  renderer.autoClear = was.auto;
  SUN_U.uShK.value.copy(was.sun);
  scene.remove(g);
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  // La imagen viene de abajo hacia arriba y con los bordes ya mezclados con el vacío.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = ((N - 1 - y) * N + x) * 4;
      const o = (y * N + x) * 4;
      const a = px[i + 3];
      const k = a ? 255 / a : 0;
      for (let j = 0; j < 3; j++) img.data[o + j] = Math.min(255, px[i + j] * k);
      img.data[o + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

function next(renderer) {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  if (!done.has(job.key)) {
    try { done.set(job.key, draw(renderer, job.make(), job.turn)); } catch { done.set(job.key, ''); }
  }
  job.put(done.get(job.key));
  if (done.has(queue[0]?.key)) next(renderer); else requestAnimationFrame(() => next(renderer));
}

// Pone en `holder` la miniatura de `make()`. Mientras tanto (o sin 3D) queda lo que ya tenía.
export function thumb(renderer, key, make, holder, { turn = 0.42 } = {}) {
  const put = (src) => {
    if (!src || !holder) return;
    const i = new Image();
    i.alt = '';
    i.src = src;
    i.className = 'thumb';
    holder.replaceChildren(i);
  };
  if (done.has(key)) return put(done.get(key));
  if (!renderer) return;
  queue.push({ key, make, put, turn });
  if (!busy) { busy = true; requestAnimationFrame(() => next(renderer)); }
}
