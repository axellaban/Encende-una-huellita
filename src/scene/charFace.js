// La cara de tu personaje: qué hacen cejas, párpados, mirada y boca en cada emoción. Son huesos de la misma malla del
// cuerpo (character.js), sin dibujos ni shaders nuevos, y cada número va con su resorte: ninguna expresión salta.
import { Spring } from './spring.js';

// up: párpado de arriba (0 = normal, 1 = cerrado, -1 = bien abierto). lo: párpado de abajo. cz: ojos cerrados de contento
// («^»). tl: el párpado cae hacia afuera (mirada mansa). by: cejas arriba. bt: cejas para arriba en el medio (ternura,
// pena) o fruncidas (menos que 0). as: una ceja más alta. sm: sonrisa. op: boca abierta. mw: boca más ancha o más chica.
// eye: ojos más grandes. tr: lagrimita. hd: cabeza ladeada.
const KEYS = ['up', 'lo', 'cz', 'tl', 'by', 'bt', 'as', 'sm', 'op', 'mw', 'eye', 'tr', 'hd'];
export const MOODS = {
  calma: { sm: 0.12 },
  ternura: { up: 0.06, lo: 0.4, tl: 0.8, by: 0.45, bt: 0.9, sm: 0.85, hd: 1 },
  alegria: { lo: 0.55, by: 0.7, bt: 0.15, sm: 1.15, op: 0.5, mw: 0.12 },
  risa: { cz: 1, lo: 0.5, by: 0.8, bt: 0.2, sm: 1.2, op: 0.85, mw: 0.15 },
  gusto: { cz: 1, by: 0.45, bt: 0.55, sm: 0.9, hd: 0.7 },
  emocion: { up: 0.05, lo: 0.6, tl: 0.7, by: 0.8, bt: 1.25, sm: 0.95, op: 0.22, eye: 0.06, tr: 1 }, // el reencuentro
  recuerdo: { up: 0.94, lo: 0.25, tl: 0.7, by: 0.2, bt: 0.75, sm: 0.4, hd: 0.5 }, // al dejar una vela
  sorpresa: { up: -1, by: 1.35, bt: 0.1, sm: -0.6, op: 0.75, mw: -0.42, eye: 0.09 },
  asombro: { up: -0.7, by: 1, bt: 0.4, sm: 0.5, op: 0.42, mw: -0.18, eye: 0.06 },
  curiosa: { up: -0.25, by: 0.35, as: 1, sm: 0.3, hd: -0.8 },
  picara: { up: 0.14, lo: 0.45, by: -0.1, bt: -0.7, as: 0.8, sm: 1, mw: 0.05 },
  esfuerzo: { up: 0.12, lo: 0.5, by: -0.7, bt: -0.9, sm: -0.15, mw: -0.1 },
  frio: { up: 0.1, lo: 0.4, by: 0.1, bt: 1, sm: -0.55, mw: -0.2 },
  apretada: { up: 0.97, lo: 0.7, by: -0.9, bt: -0.5, sm: -0.5, mw: 0.1 }, // la ventisca en la cara
  grito: { up: -0.6, lo: 0.3, by: 1.1, bt: 0.2, sm: 1, op: 1, mw: 0.05, eye: 0.05 }, // el turbo
  susto: { up: -1, by: 1.2, bt: 1.2, sm: -0.8, op: 0.9, mw: -0.1, eye: 0.1 },
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createMood(seed = 0) {
  const v = {};
  const out = {};
  for (const k of KEYS) { v[k] = new Spring(k === 'tr' ? 6 : k === 'up' || k === 'cz' ? 190 : 110, k === 'tr' ? 5 : k === 'up' || k === 'cz' ? 24 : 15); out[k] = 0; }
  const gx = new Spring(420, 34);
  const gy = new Spring(420, 34);
  const high = seed % 2 ? 1 : -1;
  let base = 'calma';
  let held = null;
  let heldT = 0;
  let name = 'calma';
  let t = seed * 7;
  let dartT = 1;
  let dx = 0;
  let dy = 0;
  let joy = 0;
  return {
    v: out,
    high,
    get name() { return name; },
    // Lo que siente mientras dura la situación (lo decide el jardín) y una emoción por un ratito.
    set base(n) { base = MOODS[n] ? n : 'calma'; },
    get base() { return base; },
    hold(n, sec) { if (MOODS[n]) { held = n; heldT = sec; joy = 0; } },
    // `now`: la emoción del gesto que está haciendo (o null). Devuelve si cambió: al cambiar, parpadea.
    update(dt, now, gazeX, gazeY) {
      t += dt;
      if (held && (heldT -= dt) <= 0) held = null;
      const want = now || held || base;
      const changed = want !== name;
      if (changed) joy = 0;
      name = want;
      const f = MOODS[want];
      for (const k of KEYS) out[k] = v[k].to(f[k] || 0, dt);
      // De contento, cada tanto se le cierran los ojos de la risa.
      if (want === 'alegria') { joy += dt; const q = joy % 4.2; if (q < 1.1) out.cz = Math.max(out.cz, clamp(Math.min(q, 1.1 - q) / 0.12, 0, 1)); }
      dartT -= dt;
      if (dartT < 0) { dartT = 0.6 + Math.random() * 2.2; dx = (Math.random() - 0.5) * 0.1; dy = (Math.random() - 0.5) * 0.06; }
      out.gx = gx.to(clamp(gazeX + dx, -0.44, 0.44), dt);
      out.gy = gy.to(clamp(gazeY + dy, -0.3, 0.34), dt);
      out.breath = Math.sin(t * 1.7) * 0.04;
      return changed;
    },
  };
}
