// Lo que tapan las paredes del salón, no se dibuja. Desde el jardín, el salón entero estaba en cuadro y costaba unos
// 2.000 dibujos por cuadro aunque casi todo quedara detrás del muro (en el celular es lo que más pesa). Acá, cada pieza de
// adentro (vitrina, pasillo, sillón, atril…) va en un grupito que se esconde cuando ninguna línea de vista le llega:
// las líneas cruzan el muro redondo, las paredes de los pasillos y sus fondos, cada uno con su alto. Volando o subiendo
// en el ascensor se pasa por arriba y se ve todo, igual que antes.
import * as THREE from 'three';
import { HALL_CENTER, ROOM_R, ROOM_WALL_H, ROOM_ARCS, LIFT_ARCS, CORRIDOR, CORRIDOR_DEG, corridorFrame } from './world.js';

const WALLS = []; // [ax, az, bx, bz, alto]
function buildWalls() {
  const ring = (deg) => { const a = THREE.MathUtils.degToRad(deg); return [HALL_CENTER.x + Math.sin(a) * ROOM_R, HALL_CENTER.z + Math.cos(a) * ROOM_R]; };
  for (const arc of ROOM_ARCS) {
    const n = LIFT_ARCS.includes(arc) ? 1 : Math.max(1, Math.ceil((arc[1] - arc[0]) / 9));
    for (let k = 0; k < n; k++) {
      const s = (arc[1] - arc[0]) / n;
      WALLS.push([...ring(arc[0] + s * k), ...ring(arc[0] + s * (k + 1)), ROOM_WALL_H]);
    }
  }
  const { hw, wall, len, h } = CORRIDOR;
  const x = hw + wall;
  CORRIDOR_DEG.forEach((_, c) => {
    const { u, v, o } = corridorFrame(c);
    const at = (s, t) => [o.x + u.x * s + v.x * t, o.z + u.z * s + v.z * t];
    WALLS.push([...at(-0.3, -x), ...at(len + 0.2, -x), h], [...at(-0.3, x), ...at(len + 0.2, x), h], [...at(len + 0.2, -x), ...at(len + 0.2, x), h]);
  });
}
// ¿Alguna pared corta la línea que va de la cámara (cx, cy, cz) al punto (px, py, pz)?
function blocked(cx, cy, cz, px, py, pz) {
  const dx = px - cx;
  const dz = pz - cz;
  for (const w of WALLS) {
    const ex = w[2] - w[0];
    const ez = w[3] - w[1];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const ox = w[0] - cx;
    const oz = w[1] - cz;
    const t = (ox * ez - oz * ex) / den; // a lo largo de la vista
    if (t <= 0.001 || t >= 0.999) continue;
    const s = (ox * dz - oz * dx) / den; // a lo largo de la pared
    if (s < 0 || s > 1) continue;
    if (cy + (py - cy) * t < w[4]) return true;
  }
  return false;
}

const box = new THREE.Box3();
const inv = new THREE.Matrix4();
const m = new THREE.Matrix4();
const v = new THREE.Vector3();

// `roots`: lo que hay en la escena después de armar el salón. Se queda sola con lo que está adentro.
export function createSalonView(scene, roots, { outer = 31 } = {}) {
  buildWalls();
  const items = [];
  const add = (o) => {
    let lamp = false;
    let n = 0;
    box.makeEmpty();
    inv.copy(o.matrixWorld).invert();
    o.traverse((q) => {
      if (q.isLight) lamp = true;
      if (q.isMesh || q.isLine || q.isSprite || q.isPoints) n++;
      if (!q.isMesh || q.isSkinnedMesh) return;
      if (q.isInstancedMesh) q.computeBoundingBox();
      else if (!q.geometry.boundingBox) q.geometry.computeBoundingBox();
      const b = q.isInstancedMesh ? q.boundingBox : q.geometry.boundingBox;
      if (!b || b.isEmpty()) return;
      m.multiplyMatrices(inv, q.matrixWorld);
      for (let i = 0; i < 8; i++) box.expandByPoint(v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m));
    });
    // (Con una luz adentro no: esconderla cambia la cantidad de luces y recompila todo.)
    if (lamp || !n || box.isEmpty()) return;
    const w = box.max.x - box.min.x;
    const d = box.max.z - box.min.z;
    if (Math.max(w, d) > 18) return;
    const centre = box.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld);
    if (Math.hypot(centre.x - HALL_CENTER.x, centre.z - HALL_CENTER.z) + Math.max(w, d) * 0.5 > outer + 1) return;
    const nx = Math.max(2, Math.ceil(w / 1.1) + 1);
    const nz = Math.max(2, Math.ceil(d / 1.1) + 1);
    const pts = [];
    // Los pasillos y las vitrinas se meten en el espesor de la pared: esa parte no cuenta.
    const inside = (p) => {
      const rx = p.x - HALL_CENTER.x;
      const rz = p.z - HALL_CENTER.z;
      const r = Math.hypot(rx, rz);
      for (const c of CORRIDOR_DEG) {
        const a = THREE.MathUtils.degToRad(c);
        const s = rx * Math.sin(a) + rz * Math.cos(a) - ROOM_R;
        const t = rx * Math.cos(a) - rz * Math.sin(a);
        if (s > -1.5 && s < CORRIDOR.len + 0.1 && Math.abs(t) < CORRIDOR.hw + CORRIDOR.wall - 0.05) return true;
      }
      return r < ROOM_R - 0.25;
    };
    let out = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = new THREE.Vector3(THREE.MathUtils.lerp(box.min.x, box.max.x, i / (nx - 1)), box.max.y, THREE.MathUtils.lerp(box.min.z, box.max.z, j / (nz - 1))).applyMatrix4(o.matrixWorld);
      if (inside(p)) pts.push(p.x, p.y + 0.05, p.z); else out++;
    }
    if (!pts.length || out > nx * nz * 0.5) return; // está del otro lado del muro
    const g = new THREE.Group();
    g.name = 'vista-del-salon';
    g.matrixAutoUpdate = false;
    g.userData.unseen = true; // las sombras lo cuentan igual (sunshade.js)
    o.parent.add(g);
    g.add(o);
    items.push({ g, pts, n, last: 0, off: 0 });
  };
  scene.updateMatrixWorld(true);
  roots.forEach(add);

  const sees = (it, c) => {
    const { pts } = it;
    const N = pts.length;
    if (!blocked(c.x, c.y, c.z, pts[it.last], pts[it.last + 1], pts[it.last + 2])) return true; // lo último que se vio
    for (let i = 0; i < N; i += 3) if (!blocked(c.x, c.y, c.z, pts[i], pts[i + 1], pts[i + 2])) { it.last = i; return true; }
    return false;
  };
  const was = new THREE.Vector3(1e9, 0, 0);
  let turn = 0;
  const api = {
    items,
    enabled: true,
    // ¿Se ve ese punto desde la cámara? (Para lo que rodea todo el salón: onlyseen.js pregunta tramo por tramo.)
    open: (c, x, y, z) => !api.enabled || !blocked(c.x, c.y, c.z, x, y, z),
    get hidden() { return items.reduce((n, it) => n + (it.g.visible ? 0 : it.n), 0); },
    // Cada cuadro mira unas pocas piezas; si la cámara dio un salto, todas.
    update(camera) {
      const c = camera.position;
      if (!api.enabled) { for (const it of items) it.g.visible = true; return; }
      const jump = was.distanceToSquared(c) > 1;
      if (!jump && was.distanceToSquared(c) < 1e-8) { was.copy(c); if (turn > items.length * 2) return; } else turn = 0;
      was.copy(c);
      const n = jump ? items.length : Math.min(items.length, 9);
      for (let i = 0; i < n; i++) {
        const it = items[turn++ % items.length];
        if (sees(it, c)) { it.g.visible = true; it.off = 0; } else if (jump || ++it.off > 4) it.g.visible = false;
      }
    },
  };
  return api;
}
