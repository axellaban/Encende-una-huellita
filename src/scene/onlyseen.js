// Dibujar sólo lo que entra en la pantalla, copia por copia.
//
// Las casas del pueblito, el monte bajo, los árboles o las flores son *una* malla con muchas copias: para three es todo o
// nada, y con el celular parado (que ve una franja angosta) se dibujaban cuarenta casas para mostrar cuatro. Acá se mira
// una por una si su esfera toca lo que ve la cámara y al dibujar se le da a la malla una lista más corta.
//
// La lista de verdad no se toca nunca: `begin()` la cambia por la corta justo antes de dibujar y `end()` la devuelve. Así
// quien arma las copias (que las reescribe al caminar), los toques y las sombras del sol siguen viendo todas.
// Para sumar una malla: `mesh.userData.seen = {}` al armarla (`tiny`: a partir de qué tamaño aparente se deja de dibujar;
// `salon`: está adentro del salón, así que también cuentan las paredes).
import * as THREE from 'three';
import { HALL_CENTER } from './world.js';

const PAD = 0.9; // metros de más: el viento mueve las copas y la cuenta no se hace en cada cuadro
const WX = 0.72; // la vista, un poco más abierta para los costados (y para arriba y abajo) por lo mismo
const WY = 0.85;

const p = new THREE.Vector3();
const shown = (o) => { while (o && o.visible) o = o.parent; return !o; };

// Lo que la bruma tapa del todo tampoco se dibuja: desde los arcos, a 700 m, se dibujaba entero el salón (700 dibujos) para
// terminar del color de la niebla. Vale sólo para materiales con niebla (`fog`); las montañas, el cielo y el resplandor del
// jardín, que se ven de lejos, tienen la suya en el shader y no pasan por acá.
let haze = 0; // a cuántos metros ya no se ve nada (0: apagado)
const from = new THREE.Vector3();
const ball = new THREE.Sphere();
const foggy = (m) => (Array.isArray(m) ? m.every((x) => x.fog) : !!m?.fog);
function lost(o) {
  if (!haze || !foggy(o.material)) return false;
  if (o.isSprite) { ball.center.setFromMatrixPosition(o.matrixWorld); ball.radius = o.matrixWorld.getMaxScaleOnAxis(); }
  else {
    const s = o.boundingSphere ?? o.geometry.boundingSphere;
    if (!s) return false;
    ball.copy(s).applyMatrix4(o.matrixWorld);
  }
  return ball.center.distanceTo(from) - ball.radius > haze;
}
for (const name of ['intersectsObject', 'intersectsSprite']) {
  const seen = THREE.Frustum.prototype[name];
  THREE.Frustum.prototype[name] = function (o) { return seen.call(this, o) && !lost(o); };
}

export function createOnlySeen(scene, salonView = null) {
  const items = [];
  const add = (mesh) => {
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const extra = Object.entries(g.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
    items.push({ mesh, g, extra, tiny: mesh.userData.seen.tiny ?? 0, salon: !!mesh.userData.seen.salon && salonView, at: null, w: new Float32Array(4), n: 0, v: -1, vc: -1, look: -1, k: 0, list: null, M: null, C: null, X: null });
  };
  scene.traverse((o) => { if (o.isInstancedMesh && o.userData.seen) add(o); });

  const small = (a, n) => { const b = new THREE.InstancedBufferAttribute(new a.array.constructor(n * a.itemSize), a.itemSize, a.normalized); b.setUsage(THREE.DynamicDrawUsage); return b; };
  // Dónde está y qué tan grande es cada copia (sólo cuando alguien cambió la lista).
  const measure = (it) => {
    const { mesh } = it;
    const src = mesh.instanceMatrix.array;
    const cap = src.length / 16;
    if (!it.at) { it.at = new Float32Array(cap * 4); it.list = new Uint16Array(cap); }
    const s = it.g.boundingSphere;
    const { x: cx, y: cy, z: cz } = s.center;
    const W = mesh.matrixWorld;
    const big = W.getMaxScaleOnAxis();
    it.w.set([W.elements[0], W.elements[12], W.elements[13], W.elements[14]]);
    for (let i = 0, o = 0; i < it.n; i++, o += 16) {
      const e = i * 4;
      p.set(src[o] * cx + src[o + 4] * cy + src[o + 8] * cz + src[o + 12], src[o + 1] * cx + src[o + 5] * cy + src[o + 9] * cz + src[o + 13], src[o + 2] * cx + src[o + 6] * cy + src[o + 10] * cz + src[o + 14]);
      p.applyMatrix4(W).toArray(it.at, e);
      it.at[e + 3] = big * s.radius * Math.sqrt(Math.max(src[o] ** 2 + src[o + 1] ** 2 + src[o + 2] ** 2, src[o + 4] ** 2 + src[o + 5] ** 2 + src[o + 6] ** 2, src[o + 8] ** 2 + src[o + 9] ** 2 + src[o + 10] ** 2));
    }
  };
  const copy = (from, to, it) => {
    const w = from.itemSize;
    const a = from.array;
    const b = to.array;
    for (let i = 0; i < it.k; i++) { const s = it.list[i] * w; const d = i * w; for (let j = 0; j < w; j++) b[d + j] = a[s + j]; }
    to.clearUpdateRanges();
    if (it.k) to.addUpdateRange(0, it.k * w);
    to.needsUpdate = true;
  };

  // Tapada por una pared: ni el medio ni las puntas (a lo largo del muro) se ven.
  const walled = (view, x, y, z, r) => {
    if (view.open(step, x, y + 0.2, z)) return false;
    const dx = x - HALL_CENTER.x;
    const dz = z - HALL_CENTER.z;
    const k = (r * 0.9) / Math.max(1, Math.hypot(dx, dz));
    return !view.open(step, x + dz * k, y + 0.2, z - dx * k) && !view.open(step, x - dz * k, y + 0.2, z + dx * k);
  };
  const F = new THREE.Frustum();
  const VP = new THREE.Matrix4();
  const lens = new Float32Array(4);
  const eye = new THREE.Vector3(1e9, 0, 0);
  const step = new THREE.Vector3(1e9, 0, 0);
  const turn = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  let look = 0; // sube cada vez que la vista cambió lo suficiente
  let on = false;
  const api = {
    enabled: true,
    add, // para lo que se suma después de armar el jardín
    items,
    begin(camera) {
      if (!api.enabled || on) return;
      on = true;
      camera.updateMatrixWorld();
      camera.getWorldPosition(p);
      camera.getWorldQuaternion(q);
      from.copy(p);
      haze = scene.fog?.density ? 2.2 / scene.fog.density : 0; // ahí queda menos del 1 %
      const e = camera.projectionMatrix.elements;
      const moved = p.distanceToSquared(eye) > 0.3 || Math.abs(q.dot(turn)) < 0.9996 || lens[0] !== e[0] || lens[1] !== e[5] || lens[2] !== e[8] || lens[3] !== e[9];
      if (moved) {
        eye.copy(p);
        turn.copy(q);
        lens.set([e[0], e[5], e[8], e[9]]);
        VP.copy(camera.projectionMatrix);
        for (let i = 0; i < 16; i += 4) { VP.elements[i] *= WX; VP.elements[i + 1] *= WY; }
        F.setFromProjectionMatrix(VP.multiply(camera.matrixWorldInverse), camera.coordinateSystem);
        look++;
      }
      const stepped = p.distanceToSquared(step) > 1e-3;
      if (stepped) step.copy(p);
      for (const it of items) {
        const { mesh } = it;
        it.full = null;
        if (!shown(mesh) || !mesh.count) continue;
        const full = mesh.instanceMatrix;
        const w = mesh.matrixWorld.elements;
        const col = mesh.instanceColor;
        const fresh = it.v !== full.version || it.n !== mesh.count || it.vc !== (col?.version ?? -1) || it.w[0] !== Math.fround(w[0]) || it.w[1] !== Math.fround(w[12]) || it.w[2] !== Math.fround(w[13]) || it.w[3] !== Math.fround(w[14]);
        it.total = mesh.userData.total = mesh.count;
        if (fresh) { it.n = mesh.count; it.v = full.version; it.vc = col?.version ?? -1; measure(it); }
        if (fresh || it.look !== look || (it.salon && stepped)) {
          it.look = look;
          let k = 0;
          let same = !fresh && !!it.M;
          const { at, list } = it;
          for (let i = 0; i < it.n; i++) {
            const e = i * 4;
            const x = at[e];
            const y = at[e + 1];
            const z = at[e + 2];
            const r = at[e + 3];
            if (it.tiny && r * r < it.tiny * it.tiny * ((x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2)) continue;
            let out = false;
            // (Los cuatro costados y el de adelante; el del fondo no hace falta.)
            for (let j = 0; j < 6; j++) { if (j === 4) continue; const f = F.planes[j]; if (f.normal.x * x + f.normal.y * y + f.normal.z * z + f.constant < -r - PAD) { out = true; break; } }
            if (out || (it.salon && walled(it.salon, x, y, z, r))) continue;
            if (list[k] !== i) { list[k] = i; same = false; }
            k++;
          }
          if (k !== it.k) same = false;
          it.k = k;
          if (!same) {
            if (!it.M) { const cap = full.array.length / 16; it.M = small(full, cap); if (col) it.C = small(col, cap); it.X = it.extra.map(([, a]) => small(a, cap)); }
            copy(full, it.M, it);
            if (col && it.C) copy(col, it.C, it);
            it.extra.forEach(([, a], i) => copy(a, it.X[i], it));
          }
        }
        it.full = full;
        it.col = col;
        if (!it.k) { mesh.visible = false; continue; } // ninguna a la vista: ni se prepara
        mesh.instanceMatrix = it.M;
        if (col) mesh.instanceColor = it.C;
        it.extra.forEach(([name], i) => { it.g.attributes[name] = it.X[i]; });
        mesh.count = it.k;
      }
    },
    end() {
      if (!on) return;
      on = false;
      haze = 0;
      for (const it of items) {
        if (!it.full) continue;
        if (!it.k) { it.mesh.visible = true; continue; }
        it.mesh.instanceMatrix = it.full;
        if (it.col) it.mesh.instanceColor = it.col;
        it.extra.forEach(([name, a]) => { it.g.attributes[name] = a; });
        it.mesh.count = it.total;
      }
    },
  };
  return api;
}
