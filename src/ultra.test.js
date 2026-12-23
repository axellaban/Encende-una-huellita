// El nivel Ultra cambia los Lambert por Standard: el código propio de cada material tiene que ir con él.
// (Se perdía, y el suelo tapaba el río del jardín: el agujero del cauce está en ese código.)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

test('Ultra: al mejorar una superficie se conserva el código propio del material', async () => {
  await import('./scene/gardenlight.js');
  const { applySurfaces } = await import('./ultra/ultra.js');
  const map = new THREE.Texture();
  map.userData.surface = 'ground';
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (sh) => { sh.cauce = true; };
  const plain = new THREE.MeshLambertMaterial({ map });
  const scene = new THREE.Scene();
  const a = new THREE.Mesh(new THREE.PlaneGeometry(), m);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(), plain);
  scene.add(a, b);
  const img = { src: 'x' };
  applySurfaces(scene, { pack: { ground: { n: img, orm: img, gain: 1 } } }, { capabilities: { getMaxAnisotropy: () => 1 } });
  assert.ok(a.material.isMeshStandardMaterial);
  const sh = { uniforms: {} };
  a.material.onBeforeCompile(sh);
  assert.equal(sh.cauce, true);
  assert.notEqual(a.material.customProgramCacheKey(), b.material.customProgramCacheKey());
});
