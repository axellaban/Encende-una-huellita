// El círculo de las monarcas (fuera de Navidad): una ronda de piedras con musgo y cempasúchil cerca de la plazoleta, donde te
// esperan unas alas que se abren y se cierran despacito. Parado ahí, el botón de acción dice «Volar» (wings.js + groundair.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WING_RING, groundY, rand } from './world.js';
import { marigoldGeometry, marigoldMaterial } from './muertos.js';
import { mossRock, rockGeometry } from './undergrowth.js';
import { glowTexture } from './textures.js';
import { DAY_U } from './daylight.js';

export function createWingSpot(parent) {
  const R = rand(4417);
  const root = new THREE.Group();
  root.name = 'circulo-de-las-monarcas';
  const { x, z, r } = WING_RING;
  root.position.set(x, groundY(x, z, false), z);
  parent.add(root);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  // Las piedras: once, cada una distinta en tamaño y giro.
  const stones = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (R() - 0.5) * 0.16;
    const g = rockGeometry(R, 0.55, 2);
    const k = 0.34 + R() * 0.16;
    g.applyMatrix4(m.compose(p.set(Math.sin(a) * r, -0.03, Math.cos(a) * r), q.setFromEuler(e.set(0, R() * 6.28, 0)), s.set(k * 1.25, k, k)));
    stones.push(g);
  }
  const ring = new THREE.Mesh(mergeGeometries(stones), mossRock());
  root.add(ring);
  // Cempasúchil entre piedra y piedra, por adentro y por afuera; más tupido adelante, como una ofrenda.
  const N = 64;
  const fl = new THREE.InstancedMesh(marigoldGeometry(0.085, '#ffffff', R), marigoldMaterial(), N);
  const tones = ['#ff9a1f', '#ff7f11', '#ffb52e', '#f2600c'].map((c) => new THREE.Color(c));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (R() - 0.5) * 0.1;
    const rr = r + (i % 2 ? 0.2 : -0.24) + (R() - 0.5) * 0.12;
    const k = 0.8 + R() * 0.75;
    e.set((R() - 0.5) * 0.7, R() * 6.28, (R() - 0.5) * 0.7);
    fl.setMatrixAt(i, m.compose(p.set(Math.sin(a) * rr, 0.05 + R() * 0.05, Math.cos(a) * rr), q.setFromEuler(e), s.set(k, k, k)));
    fl.setColorAt(i, tones[Math.floor(R() * 4)]);
  }
  fl.instanceMatrix.needsUpdate = true;
  fl.computeBoundingSphere();
  root.add(fl);
  // Un resplandor tibio en el pasto: de noche dice dónde es.
  const glow = new THREE.Mesh(new THREE.CircleGeometry(r * 1.7, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: glowTexture(), color: new THREE.Color(1, 0.55, 0.18), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3,
  }));
  glow.position.y = 0.04;
  glow.renderOrder = 2;
  root.add(glow);
  return {
    pos: root.position,
    root,
    // Hacia dónde miran las alas: de frente a quien viene de la plazoleta.
    yaw: Math.atan2(-x, 21.5 - z) + Math.PI,
    distance: (v) => Math.hypot(v.x - x, v.z - z),
    update(t) { glow.material.opacity = (0.42 + Math.sin(t * 1.3) * 0.07) * (1 - 0.75 * DAY_U.uDay.value); },
  };
}
