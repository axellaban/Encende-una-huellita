// La mantita de la siesta: un sarape tendido en el césped, al costado de la entrada del salón, donde Luca y Fausto duermen juntos
// (el estado `siesta` está en spirits.js). Un solo dibujo.
import * as THREE from 'three';
import { NAP_SPOT } from './world.js';
import { sarapeBlanketTexture } from './hall.js';

export function createNapSpot(parent) {
  const W = 2.05;
  const D = 1.62;
  const g = new THREE.PlaneGeometry(W, D, 30, 24).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    // Arrugas de tela usada, un poco hundida donde se acuestan y con el borde que cae al piso.
    const edge = Math.min(1, Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) / 0.1);
    const fold = Math.sin(x * 5.1 + z * 2.3) * 0.011 + Math.sin(z * 8.3 - x * 3.1 + 1) * 0.008 + Math.sin(x * 13 + z * 9) * 0.003;
    p.setXYZ(i, x + Math.sin(z * 4.1) * 0.03, 0.02 + edge * (0.026 + fold), z + Math.sin(x * 3.3 + 0.6) * 0.035);
  }
  g.computeVertexNormals();
  const map = sarapeBlanketTexture();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }));
  mesh.position.set(NAP_SPOT.x, 0, NAP_SPOT.z);
  mesh.rotation.y = NAP_SPOT.yaw;
  mesh.userData.noSnow = true; // se la sacuden antes de acostarse
  mesh.receiveShadow = true;
  parent.add(mesh);
  return { mesh, pos: mesh.position };
}
