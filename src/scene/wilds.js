// El mundo infinito todo el año. En Navidad lo arma navidad.js con nieve; el resto del año, este archivo planta lo mismo en
// verde: montañas con nieve sólo en las cumbres más altas, lagos de agua, pinares, árboles gigantes, el valle de farolitos,
// arcos de cempasúchil, la laguna de las constelaciones y el pueblito con techos de pasto.
// Los colores salen de `uFrost` (flora.js): los shaders son los mismos.
//
// Lo que necesita el paquete horneado (las casitas y los ciervos) llega después de entrar (`addKit`): la primera carga pesa
// lo mismo que antes. Devuelve lo mismo que `createNavidad` en lo que hace falta afuera del jardín (main.js usa `xmas`
// para los dos).
import * as THREE from 'three';
import { setIceOver, setLakeWet, setTerrainY, setThermal } from './world.js';
import { poolAt } from './termasplan.js';
import { createMountains, setTerrainOn, terrainHeight } from './mountains.js';
import { greenPlaces, lakeInside, lakeNear, mirrorNear } from './regions.js';
import { createWonders } from './wonders.js';
import { createVillage, planVillage } from './village.js';
import { createWingSpot } from './wingspot.js';
import { MOON, createFarRange, widenGround } from './horizon.js';

export function createWilds(scene, { tier, colliders, world, pixelRatio = 1, reduced = false }) {
  const root = new THREE.Group();
  root.name = 'mundo-verde';
  greenPlaces();
  widenGround(world);
  setTerrainOn(true);
  colliders.terrainAt = terrainHeight;
  setTerrainY(terrainHeight);
  setThermal(poolAt);
  world.ground.add(root);
  createFarRange(root, tier, scene.fog.color);
  const mountains = createMountains(root, { tier, fog: scene.fog, moon: MOON });
  const plan = planVillage(tier);
  setIceOver((x, z) => lakeNear(x, z, 3) || mirrorNear(x, z, 5), () => false);
  setLakeWet(lakeInside);
  const wonders = createWonders(root, { tier, fog: scene.fog, moon: MOON, colliders, houses: plan.houseNear, cellHouses: plan.cellHouses, ring: plan.ring });
  const ring = createWingSpot(root); // las alas de monarca: el resto del año se vuela con ellas
  const pickables = [];
  let village = null;
  let rise = 1; // las casitas asoman de a poco cuando llegan
  return {
    wonders,
    ring,
    root,
    mountains,
    pickables,
    storm: 0,
    upPickables: [],
    get village() { return village; },
    // El paquete horneado: casitas y ciervos. Devuelve lo nuevo, para compilarlo antes de mostrarlo.
    addKit(kit, kitMaterial, parts) {
      if (village || !kit) return null;
      village = createVillage(root, { kit, tier, colliders, kitMaterial, pixelRatio, reduced, plan });
      if (village) { village.onFirs = (list) => { wonders.firs = list; }; rise = 0; }
      const herd = parts && wonders.addHerd(kit, parts);
      if (herd) pickables.push(...herd.pickables);
      return village?.group ?? null;
    },
    nearestDeer(p, R = 2) { return wonders.herd?.nearest(p, R + 0.3) || null; },
    snowTargets: () => [],
    setTopFloor() {},
    update(dt, t, camPos, player, indoor = false, up = false) {
      if (!up) { mountains.update(camPos, scene.fog); ring.update(t); }
      if (village) {
        village.update(player ? player.x : camPos.x, player ? player.z : camPos.z, up);
        if (rise < 1) { rise = Math.min(1, rise + dt / 2.6); village.group.position.y = -9 * (1 - rise) ** 3; }
      }
    },
  };
}
