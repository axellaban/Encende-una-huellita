// Une en una sola malla las piezas quietas de un grupo que comparten material (hojitas, bronces, marcos). Se llama al
// terminar de armarlo. No toca lo que se mueve (`userData.moves` en el grupo), lo que se toca (`userData.kind`), lo que está
// escondido ni lo que tiene material propio (carteles, fotos): eso puede cambiar después.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function fuse(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const sets = new Map();
  const visit = (o) => {
    if (o !== root && (!o.visible || o.userData.moves)) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.name && !o.children.length && !Object.keys(o.userData).length) {
      const names = Object.entries(o.geometry.attributes).map(([k, a]) => k + a.itemSize + a.normalized).sort().join();
      const key = `${o.material.uuid}|${names}|${o.renderOrder}`;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  let gone = 0;
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const loose = list.some((o) => !o.geometry.index);
    const g = mergeGeometries(list.map((o) => {
      const h = loose && o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      h.applyMatrix4(m);
      if (m.determinant() < 0 && h.index) { const a = h.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
      return h;
    }));
    if (!g) continue;
    const one = new THREE.Mesh(g, list[0].material);
    one.renderOrder = list[0].renderOrder;
    list.forEach((o) => o.removeFromParent());
    root.add(one);
    gone += list.length - 1;
  }
  return gone;
}
