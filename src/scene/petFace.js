// La cara de las mascotas: párpados, mirada, cejas, comisuras y mandíbula.
// Todo son huesos de la misma malla (ni un dibujo ni un shader más): `faceRig` decide cuánto tira cada uno de cada
// punto de la cara y `createFace` los mueve según una emoción (FACES), siempre con resortes: ninguna expresión salta.
import { Spring } from './spring.js';

export const FACE_BONES = ['eyeL', 'eyeR', 'lidUL', 'lidUR', 'lidDL', 'lidDR', 'browL', 'browR', 'cornL', 'cornR', 'jaw'];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Las emociones. up: párpado de arriba (1 = cerrado, menos que 0 = bien abierto). lo: párpado de abajo (1 = ojito de
// alegría, «^»). tl: cuánto cae el párpado hacia afuera (mirada mansa). by: cejas arriba. bt: cejas juntas y para arriba
// (ternura) o para abajo (pícaro). as: una ceja más alta. sm: comisuras. jaw: boca abierta. eye: ojos más grandes. ear: orejas.
// lg: si asoma la lengua en las que siempre la llevan afuera (`look.smile`, como Luca).
const KEYS = ['up', 'lo', 'tl', 'by', 'bt', 'as', 'sm', 'jaw', 'eye', 'ear', 'lg'];
export const FACES = {
  calma: { sm: 0.2, lo: 0.05, lg: 1 },
  ternura: { up: 0.06, lo: 0.2, tl: 0.9, by: 0.55, bt: 1, sm: 0.65, eye: 0.15, ear: -0.5 },
  alegria: { up: 0.02, lo: 0.36, tl: 0.15, by: 0.5, bt: 0.2, sm: 1, jaw: 0.85, ear: 0.3, lg: 1 },
  mimo: { up: 0.23, lo: 1, tl: 0.3, by: 0.55, bt: 0.4, sm: 1, jaw: 0.4, ear: -0.7 }, // ojitos cerrados de gusto
  sorpresa: { up: -0.8, lo: -0.3, by: 1.1, sm: -0.5, jaw: 0.62, eye: 0.2, ear: 1 },
  curiosa: { up: -0.3, by: 0.25, as: 1, sm: 0.3, eye: 0.1, ear: 0.8 },
  atenta: { up: -0.3, by: 0.3, bt: -0.15, sm: 0.1, eye: 0.06, ear: 0.7 },
  busca: { up: 0.22, lo: 0.2, tl: -0.4, by: -0.7, bt: -0.6 },
  picara: { up: 0.24, lo: 0.32, tl: -0.6, by: -0.1, bt: -0.8, as: 0.6, sm: 1, jaw: 0.45, ear: 0.5, lg: 1 },
  orgullo: { up: 0.42, lo: 0.4, tl: 0.2, by: 0.5, sm: 0.9, jaw: 0.12, ear: 0.2 },
  sueno: { up: 0.74, lo: 0.2, tl: 0.35, by: 0.15, bt: 0.4, sm: 0.4, ear: -0.4 },
  apretada: { up: 0.95, lo: 0.75, by: -0.9, bt: -0.3, sm: 0.4, ear: -0.2 },
  extrana: { up: -0.1, tl: 0.8, by: 0.9, bt: 1.2, sm: -0.4, eye: 0.16, ear: -0.4 },
};

// `o`: medidas de tamaño 1: ojo { ex, ey, ez, R, open }, boca { w, yc }, front(x, y) = superficie de la cara.
export function faceRig(o) {
  const { ex, ey, ez, R, w, yc, front, small } = o;
  const line = (x) => { const t = Math.min(1, Math.abs(x) / w); return yc - Math.sin(t * Math.PI * 0.8) * w * 0.28 + t * t * w * 0.22; };
  const mz = front(0, yc);
  const at = {
    eye: (sd) => [sd * ex, ey, ez],
    brow: (sd) => { const x = ex * (small ? 0.95 : 0.8); const y = ey + R * 1.2; return [sd * x, y, front(x, y)]; },
    corn: (sd) => [sd * w, line(w), front(w, line(w))],
    jaw: [0, yc, mz - (small ? 0.06 : 0.1)],
  };
  const brow = at.brow(1);
  const corn = at.corn(1);
  const sb = small ? 0.023 : 0.03;
  const sc = Math.max(0.013, w * 0.52);
  const bump = (c, sd, x, y, z, r) => Math.exp(-((x - c[0] * sd) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / (r * r));
  const arc = (x) => Math.pow(Math.max(0, 1 - (x / w) ** 2), 0.9); // la boca se abre en el medio y muere en las comisuras
  return {
    at, line, arc,
    // Cuánto tira cada hueso de un punto: [cejaI, cejaD, comisuraI, comisuraD, mandíbula]. `jaw` fija el de la mandíbula.
    pull(x, y, z, out, jaw) {
      out[0] = bump(brow, 1, x, y, z, sb); out[1] = bump(brow, -1, x, y, z, sb);
      out[2] = bump(corn, 1, x, y, z, sc); out[3] = bump(corn, -1, x, y, z, sc);
      const ax = Math.abs(x);
      out[4] = jaw ?? (1 - step(w * 0.55, w * 1.35, ax)) * step(0, small ? 0.007 : 0.011, line(x) - y) * step(at.jaw[2], at.jaw[2] + (small ? 0.04 : 0.055), z);
      let sum = 0;
      for (let i = 0; i < 5; i++) { if (out[i] < 0.02) out[i] = 0; sum += out[i]; }
      if (sum > 1) for (let i = 0; i < 5; i++) out[i] /= sum;
      return Math.min(1, sum);
    },
  };
}

export function createFace(B, look, s, open, R) {
  const cat = look.kind === 'gato';
  const bunny = look.kind === 'otro';
  const v = {};
  for (const k of KEYS) v[k] = new Spring(k === 'up' || k === 'lo' ? 150 : 95, k === 'up' || k === 'lo' ? 21 : 15);
  const gx = new Spring(420, 34);
  const gy = new Spring(420, 34);
  const rest = {};
  for (const n of FACE_BONES) rest[n] = B[n].position.clone();
  const high = look.seed > 0.5 ? 1 : -1; // qué ceja levanta
  const small = cat || bunny;
  let mood = 'calma';
  let dartT = 1;
  let dx = 0;
  let dy = 0;
  let t = look.seed * 40;
  let crossK = 0;
  return {
    get mood() { return mood; },
    get ear() { return v.ear.x; },
    get lick() { return clamp(v.lg.x, 0, 1); },
    // `gaze`: hacia dónde va la mirada antes de que llegue la cabeza. `blink`: 0..1. `tongue`: cuánto asoma la lengua.
    // Devuelve si acaba de cambiar de emoción (para que parpadee: así se siente que pensó algo).
    update(dt, name, gazeX, gazeY, blink, tongue, cross = 0) {
      crossK += (cross - crossK) * Math.min(1, dt * 5); // bizquea para mirarse la nariz
      t += dt;
      const f = FACES[name] || FACES.calma;
      const changed = name !== mood;
      mood = name;
      for (const k of KEYS) v[k].to(f[k] || 0, dt);
      const V = (k) => v[k].x;
      // La mirada nunca está del todo quieta: saltitos chicos, como cuando alguien te mira de verdad.
      dartT -= dt;
      if (dartT < 0) { dartT = 0.5 + Math.random() * 2; dx = (Math.random() - 0.5) * 0.12; dy = (Math.random() - 0.5) * 0.07; }
      const lx = gx.to(clamp(gazeX * 0.6 + dx, -0.3, 0.3), dt);
      const ly = gy.to(clamp(gazeY * 0.5 + dy, -0.2, 0.2), dt);
      const breathe = Math.sin(t * 1.7) * 0.03;
      const up = clamp(Math.max(V('up'), blink), -0.8, 1.02);
      const lo = clamp(Math.max(V('lo'), blink * 0.45), -0.3, 1.05);
      const jaw = clamp(Math.max(V('jaw') * (0.92 + 0.08 * Math.sin(t * 5)), tongue * 0.4), 0, 1.1) * (small ? 0.75 : 1);
      const sm = clamp(V('sm') + breathe, -0.6, 1.15);
      for (const sd of [1, -1]) {
        const q = sd > 0 ? 'L' : 'R';
        const as = Math.max(0, high * sd) * V('as') - Math.max(0, -high * sd) * V('as') * 0.35;
        const e = B[`eye${q}`];
        e.rotation.set(ly + 0.2 * crossK, lx * (1 - crossK) - sd * 0.33 * crossK, 0);
        e.scale.setScalar(1 + V('eye'));
        // Al cerrarse, el ojo se hunde un poquito (y los brillos quedan tapados).
        e.position.copy(rest[`eye${q}`]);
        e.position.z -= clamp(Math.max(up * 0.9, lo * 0.9) - 0.2, 0, 0.6) * R * 0.36 * s;
        const U = B[`lidU${q}`];
        U.rotation.set((up - as * 0.12) * (up < 0 ? 0.45 : open + 0.5), 0, -sd * V('tl') * 0.3 * (1 - Math.max(0, up)));
        U.scale.setScalar(1 + V('eye') * 0.9);
        const D = B[`lidD${q}`];
        D.rotation.set(-lo * 1.8, 0, sd * V('tl') * 0.1);
        D.scale.copy(U.scale);
        const b = B[`brow${q}`];
        const bk = small ? 0.7 : 1;
        b.position.copy(rest[`brow${q}`]);
        b.position.y += (V('by') + as + breathe) * 0.019 * bk * s;
        b.position.z += Math.max(0, V('by')) * 0.002 * s;
        b.rotation.z = -sd * V('bt') * 0.75;
        const c = B[`corn${q}`];
        c.position.copy(rest[`corn${q}`]);
        c.position.y += sm * (sm > 0 ? 0.0125 : 0.008) * (small ? 0.62 : 1) * s;
        c.position.x += sd * sm * 0.0045 * (small ? 0.6 : 1) * s;
        c.position.z -= Math.max(0, sm) * 0.004 * s;
      }
      B.jaw.rotation.x = jaw * 0.4;
      return changed;
    },
  };
}
