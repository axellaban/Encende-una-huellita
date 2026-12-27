// El aire del jardín y del mundo abierto, para volar con alas (wings.js) desde la planta baja cuando no es Navidad: qué tan
// bajo se puede pasar por cada lugar y dónde se puede bajar. Es la misma cuenta que hace el trineo (sleighride.js), pero al ras:
// las alas rozan el pasto. Nada frena en seco: el piso «se estira» para atrás con una pendiente suave y te levanta a tiempo.
import { BRIDGE, HALL_CENTER, PLAZA, groundY, inWet } from './world.js';

const SKIM = 1.35; // al ras del pasto
const RISE = 0.6; // cuánto sube el piso por metro hacia adelante
const NOSE = 3;

export function createGroundAir({ colliders }) {
  const ground = (x, z) => Math.max(groundY(x, z, false), colliders.terrainAt ? colliders.terrainAt(x, z) : -Infinity);
  // La altura libre en un punto. `y`: a qué altura venís (a los árboles gigantes se les pasa por arriba o por abajo).
  function floor(x, z, y = Infinity, near = true) {
    let m = ground(x, z) + SKIM;
    if (!near) return m;
    const g0 = groundY(x, z, false);
    for (const list of [colliders.circles, colliders.openCircles]) {
      if (!list) continue;
      for (const c of list) {
        if (c.r <= 0.12 || c.lx !== undefined || c.low) continue;
        const w = (c.w ?? (c.r > 0.3 ? 3 : 0.8)) + 0.9;
        const dx = x - c.x;
        const dz = z - c.z;
        if (dx * dx + dz * dz < w * w) m = Math.max(m, g0 + (c.top ?? (c.r > 0.3 ? 8.3 : 4)) + 1.2);
      }
    }
    if (Math.hypot(x + 24, z - 8) < 10) m = Math.max(m, 15); // el ahuehuete
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < 6) m = Math.max(m, 7);
    if (Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < 18) m = Math.max(m, 13.5); // la pérgola y el poste
    if (Math.abs(x - BRIDGE.x) < 5 && Math.abs(z - BRIDGE.z) < BRIDGE.halfL + 4) m = Math.max(m, 8); // el puente y los dos arcos
    const roof = colliders.roofAt ? colliders.roofAt(x, z) : 0; // 0 = acá no hay ninguna casa
    if (roof > 0) m = Math.max(m, roof + 2.4);
    if (colliders.wonderTop) m = Math.max(m, colliders.wonderTop(x, z, y));
    return m;
  }
  return {
    ground,
    floor,
    // El piso del vuelo: lo que hay adelante ya empieza a subir acá. `odo`: metros volados (los puntos quedan clavados al mundo).
    glide(p, dx, dz, far, odo = 0) {
      let m = floor(p.x, p.z, p.y);
      for (let d = 3.2 - (odo % 3.2); d <= 52; d += 3.2) m = Math.max(m, floor(p.x + dx * d, p.z + dz * d, p.y) - Math.max(0, d - NOSE) * RISE);
      for (let d = 58 - (odo % 7); d <= far; d += 7) m = Math.max(m, floor(p.x + dx * d, p.z + dz * d, p.y, false) - (d - NOSE) * RISE);
      return m;
    },
    // Lo mismo para arriba: la panza de la copa de un árbol gigante, si vas por abajo.
    ceil(p, dx, dz) {
      let m = Infinity;
      if (colliders.wonderCeil) for (let d = -6; d <= 54; d += 6) m = Math.min(m, colliders.wonderCeil(p.x + dx * d, p.z + dz * d, p.y) + Math.max(0, d - NOSE) * RISE);
      return m;
    },
    // Te corre de costado, de a poco, para no llevarte puesto un tronco gigante ni la pata de un arco.
    push: (p, d, v, dt) => { colliders.guardPush?.(p, d, v, dt); return colliders.wonderPush?.(p, d, v, dt) || 0; },
    // ¿Se puede bajar acá? Seco, plano y sin nada encima.
    flat(x, z) {
      if (Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < 26) return false;
      const h = ground(x, z);
      if (Math.abs(h) > 0.6 || inWet(x, z)) return false;
      for (const [a, b] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) if (floor(x + a, z + b) > h + SKIM + 0.4) return false;
      return true;
    },
  };
}
