// Las huellitas en el árbol de Navidad: medallones con marco dorado y moño, cada uno con la foto de una mascota de
// verdad (nunca inventadas). Luca va siempre, de frente al que llega; después las tuyas y las demás, que van rotando
// según el día para que todas pasen por el árbol. Tocar uno abre su obituario ahí mismo (`kind: 'spot'`, igual que los
// cuadritos del salón), y el botón de acción lo ofrece si lo tenés cerca.
// Usan la misma textura de cada foto que el salón (`hall.petTexture`): no suman memoria por foto repetida.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vacantCellTexture } from './textures.js';
import { peek } from './peek.js';

const FRONT = new THREE.Vector3(0, 0, 1); // el lado de la llegada

export function createOrnaments({ parent, tree, points, kit, max, bowMat }) {
  tree.updateWorldMatrix(true, false);
  const center = tree.getWorldPosition(new THREE.Vector3());
  // Lugares: adornos del árbol a la altura de la vista, bien repartidos. El primero, de frente a la llegada.
  const cand = points
    .filter((p) => p[1] > 1.5 && p[1] < 4.7)
    .map((p) => {
      const w = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(tree.matrixWorld);
      const out = new THREE.Vector3(w.x - center.x, 0, w.z - center.z).normalize();
      return { w, out };
    });
  const spots = [];
  while (spots.length < max && cand.length) {
    let best = -1;
    let bs = -Infinity;
    cand.forEach((c, i) => {
      const near = spots.reduce((m, s) => Math.min(m, s.w.distanceTo(c.w)), 9);
      const sc = spots.length ? near - Math.abs(c.w.y - 2.6) * 0.22 : c.out.dot(FRONT) * 4 - Math.abs(c.w.y - 2.15);
      if (sc > bs) { bs = sc; best = i; }
    });
    const s = cand.splice(best, 1)[0];
    if (spots.length && spots.some((o) => o.w.distanceTo(s.w) < 0.75)) break; // no entran más sin encimarse
    spots.push(s);
  }

  // Marco: aro dorado, tapa de atrás y la argollita. Una sola malla para todos.
  const frameGeo = mergeGeometries([
    new THREE.TorusGeometry(1.0, 0.1, 10, 36),
    new THREE.TorusGeometry(0.88, 0.035, 8, 36).translate(0, 0, 0.05),
    new THREE.CircleGeometry(1.02, 32).rotateY(Math.PI).translate(0, 0, -0.05),
    new THREE.TorusGeometry(0.12, 0.03, 6, 14).translate(0, 1.2, 0),
  ].map((g) => g.toNonIndexed()));
  const frameMat = peek(new THREE.MeshPhongMaterial({ color: '#d9a23a', specular: '#fff0c0', shininess: 70, emissive: '#5a3408', emissiveIntensity: 0.7 }));
  const frames = new THREE.InstancedMesh(frameGeo, frameMat, spots.length);
  const bows = kit.bow ? new THREE.InstancedMesh(kit.bow, bowMat, spots.length) : null;
  for (const im of [frames, bows]) {
    if (!im) continue;
    im.count = 0;
    im.frustumCulled = false;
    im.userData.noSnow = true;
    parent.add(im);
  }
  const photoGeo = new THREE.CircleGeometry(0.93, 40);
  {
    // La foto es vertical (4:5): el círculo toma el cuadrado de arriba, donde está la carita.
    const uv = photoGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.12 + uv.getY(i) * 0.8);
  }
  const holder = new THREE.Vector3();
  const o = new THREE.Object3D();
  const items = spots.map((s, i) => {
    const size = i === 0 ? 0.34 : 0.25;
    // Apenas afuera de las ramas y mirando un poquito para abajo, hacia quien está parado al pie.
    o.position.copy(s.w).addScaledVector(s.out, 0.42);
    o.lookAt(holder.copy(o.position).add(s.out).setY(o.position.y - 0.16));
    o.scale.setScalar(size);
    o.updateMatrix();
    frames.setMatrixAt(i, o.matrix);
    const mat = peek(new THREE.MeshBasicMaterial({ map: vacantCellTexture(), color: '#e6dcd0' }));
    const photo = new THREE.Mesh(photoGeo, mat);
    photo.position.copy(o.position).addScaledVector(s.out, 0.012);
    photo.quaternion.copy(o.quaternion);
    photo.scale.setScalar(size);
    photo.visible = false;
    photo.userData = { kind: 'spot', id: null, noSnow: true };
    parent.add(photo);
    if (bows) {
      o.position.y += size * 1.42;
      o.position.addScaledVector(s.out, 0.05);
      o.scale.set(size * 2.1, size * 1.5, size * 2.1); // las puntas no llegan a tapar la foto
      o.updateMatrix();
      bows.setMatrixAt(i, o.matrix);
    }
    return { photo, out: s.out, pos: photo.position };
  });

  let shown = 0;
  return {
    count: items.length,
    // `list`: huellitas en orden de prioridad (la primera va al medallón grande del frente).
    set(list, petTexture) {
      shown = Math.min(list.length, items.length);
      items.forEach((it, i) => {
        const m = list[i];
        it.photo.visible = i < shown;
        it.photo.userData.id = m?.id ?? null;
        if (!m || it.key === m.photo) return;
        it.key = m.photo;
        it.photo.material.map = petTexture(m);
      });
      frames.count = shown;
      if (bows) bows.count = shown;
    },
    get pickables() { return items.slice(0, shown).map((it) => it.photo); },
    // El medallón que tenés más a mano (si estás al pie del árbol, mirándolo).
    nearest(p, heading) {
      const d = Math.hypot(p.x - center.x, p.z - center.z);
      if (!shown || d > 5.2) return null;
      const dx = (p.x - center.x) / d;
      const dz = (p.z - center.z) / d;
      if (-dx * Math.sin(heading) - dz * Math.cos(heading) < 0.35) return null;
      let best = null;
      let bs = 0.6;
      for (let i = 0; i < shown; i++) {
        const it = items[i];
        const sc = it.out.x * dx + it.out.z * dz - Math.abs(it.pos.y - 2) * 0.12;
        if (sc > bs) { bs = sc; best = it; }
      }
      return best && { id: best.photo.userData.id, photo: best.photo };
    },
    center,
  };
}
