// El aire del jardín (scene/groundair.js): dónde se puede bajar volando con alas y qué tan bajo se puede pasar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroundAir } from './scene/groundair.js';

const none = { circles: [], openCircles: [], terrainAt: () => -Infinity, wonderTop: () => -Infinity, roofAt: () => 0 };

test('volar: en un claro lejos del jardín se puede bajar', () => {
  const air = createGroundAir({ colliders: none });
  let ok = 0;
  for (let i = 0; i < 40; i++) if (air.flat(300 + i * 7, 300 - i * 5)) ok++;
  assert.ok(ok > 20, `claros: ${ok} de 40`); // "no hay casa" (techo 0) no es un techo a 2,4 m
  assert.ok(air.floor(300, 300) < 1.6);
});

test('volar: arriba de una casa, de un árbol o en la ladera no se baja', () => {
  const spot = [];
  const free = createGroundAir({ colliders: none });
  for (let i = 0; i < 40 && !spot.length; i++) if (free.flat(300 + i * 7, 300)) spot.push(300 + i * 7, 300);
  const [x, z] = spot;
  assert.equal(createGroundAir({ colliders: { ...none, roofAt: () => 6 } }).flat(x, z), false);
  assert.equal(createGroundAir({ colliders: { ...none, terrainAt: () => 12 } }).flat(x, z), false);
  const tree = createGroundAir({ colliders: { ...none, openCircles: [{ x: x + 1, z, r: 0.4 }] } });
  assert.equal(tree.flat(x, z), false);
  assert.ok(tree.floor(x, z) > 8);
});

test('volar: el piso del vuelo sube antes de llegar a la ladera y nunca da NaN', () => {
  const air = createGroundAir({ colliders: { ...none, terrainAt: (x) => (x > 340 ? (x - 340) * 1.2 : -Infinity) } });
  const lejos = air.glide({ x: 250, y: 5, z: 300 }, 1, 0, 300, 0);
  const cerca = air.glide({ x: 330, y: 5, z: 300 }, 1, 0, 300, 0);
  assert.ok(Number.isFinite(lejos) && Number.isFinite(cerca) && cerca > lejos, `${lejos} → ${cerca}`);
});
