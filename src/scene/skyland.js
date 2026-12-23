// Bajar en el valle del cielo: las mesetas (valley.js) se pisan. Acá está lo que hace falta para caminar por una: a qué
// altura está el piso, hasta dónde se puede ir (el borde, los pinos, la cabañita), el hielo del lago y la puerta de la casa.
// Todo sale de la misma cuenta que dibuja la meseta: no hay que guardar nada ni avisar cuando aparece o desaparece.
import { mesaAt, lakeOf, pinesOf, cabinOf } from './valley.js';
import { doorOf, houseCircles } from './village.js';
import { setSkyGround } from './world.js';

const HOLD = 60; // m del centro: de ahí para afuera ya no es la terraza del salón

// Lo que frena en una meseta (se calcula una vez por meseta).
function solids(it) {
  if (it.solids) return it.solids;
  const hs = cabinOf(it);
  const out = pinesOf(it).map((p) => ({ x: p.x, z: p.z, r: 0.12 + p.s * 0.045 }));
  if (hs) out.push(...houseCircles(hs));
  return (it.solids = out);
}

// `frozen()`: ¿el lago está helado? (en verano no se entra: el agua es honda)
export function createSkyland({ colliders, frozen }) {
  const at = (x, z) => (Math.hypot(x, z) > HOLD ? mesaAt(x, z) : null);
  setSkyGround((x, z) => at(x, z)?.topY ?? 0);
  const inLake = (it, x, z, pad = 0) => { const l = lakeOf(it); return Math.hypot(x - l.x, z - l.z) < l.r + pad; };
  colliders.skyAt = at;
  colliders.skySolids = (x, z) => { const it = at(x, z); return it ? solids(it) : []; };
  // ¿Se puede pisar acá? (lo usan los choques de tu personaje y de tu mascota)
  colliders.skyOk = (x, z, body = 0.3) => {
    const it = at(x, z);
    if (!it || Math.hypot(x - it.x, z - it.z) > it.r * 0.955 - body) return false;
    if (!frozen() && inLake(it, x, z, body * 0.4)) return false;
    return !solids(it).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + body);
  };
  return {
    at,
    ice: (x, z) => { const it = frozen() ? at(x, z) : null; return !!it && inLake(it, x, z, -0.15); },
    // La cabañita cuya puerta tenés al lado (o null).
    door(p, max = 1.9) {
      const it = at(p.x, p.z);
      const hs = it && cabinOf(it);
      if (!hs) return null;
      const d = doorOf(hs);
      return Math.hypot(d.x - p.x, d.z - p.z) < max ? hs : null;
    },
  };
}
