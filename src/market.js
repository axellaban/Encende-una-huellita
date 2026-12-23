// Qué se puede hacer en el Mercado de las Huellitas (scene/market.js es cómo se ve): elegir algo en un puesto, llevarlo en la
// mano y dejarlo en la ofrenda de todos, tomarse un atole, sentarse, regalarle algo a tu mascota y bailar con ella frente al
// quiosco. Todo es gratis y sin puntaje. Lo que dejás queda en la ofrenda hasta mañana (`huellita.mercado`, en este teléfono).
import * as THREE from 'three';
import { groundY } from './scene/world.js';
import { around, GATE, inMarket, MARKET } from './scene/marketplan.js';

const KEY = 'huellita.mercado';
// Lo que da cada puesto: qué queda en la mano, el botón y lo que te dice la calaca.
const GIVES = {
  flores: { item: 'ramo', ic: '💐', lbl: 'Llevar un ramo', say: ['«Cempasúchil recién cortado: con este color encuentran el camino»', '«Llevá nomás, que para ellos siempre hay flores»'] },
  velas: { item: 'vela', ic: '🕯️', lbl: 'Llevar una vela', say: ['«Una luz por cada uno que esperamos»', '«Ésta no se apaga con el viento, vas a ver»'] },
  dulces: { item: 'calaverita', ic: '💀', lbl: 'Elegir una calaverita', say: ['«Le escribí el nombre en la frente, como corresponde»', '«De azúcar, porque los recuerdos también son dulces»'] },
  papel: { item: 'papel', ic: '🎊', lbl: 'Calar su nombre', say: ['«Calado a mano. Cuando el papel se mueve, es que pasaron a saludar»', '«Mirá qué lindo queda su nombre a trasluz»'] },
};
const LEFT = {
  ramo: 'Tu ramo quedó en la ofrenda de todos', vela: 'Tu vela quedó encendida en la ofrenda', calaverita: 'La calaverita quedó en la ofrenda, con su nombre',
  papel: 'Su nombre quedó en la ofrenda', pan: 'Dejaste pan de muerto en la ofrenda, por si llegan con hambre',
};

export function createMarketplay({ M, controls, spirits, getMe, moves, haptic, say, reduced, store, sound, petName, visit, sit }) {
  const P = controls.player;
  const today = () => new Date().toDateString();
  let hand = null;
  let busy = false;
  let turn = 0;
  let saved = { day: today(), items: [] };
  try { const s = JSON.parse(store.get(KEY) || 'null'); if (s?.day === saved.day && Array.isArray(s.items)) saved = s; } catch { /* vuelve a empezar */ }
  for (const [kind, name] of saved.items.slice(-8)) M.leave(kind, name);

  const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
  const faceTo = (v) => moves.turn(Math.atan2(v.x - P.pos.x, v.z - P.pos.z), 0.28);
  function give(kind, name) {
    const me = getMe();
    hand = kind;
    const o = M.makeItem(kind, name);
    o.userData.sip = kind === 'atole';
    o.userData.both = kind === 'ramo' || kind === 'calaverita' || kind === 'papel';
    me.carry(o);
  }
  async function take(id, kind, line) {
    if (busy) return;
    busy = true;
    try {
      await moves.scene(async () => { await faceTo(M.slots[id]); });
      M.greet(id);
      getMe().offer();
      await wait(620);
      give(kind, petName());
      haptic(8);
      sound.chime();
      getMe().smile(3);
      say(line);
    } finally { busy = false; }
  }
  async function leave() {
    if (busy || !hand) return;
    busy = true;
    const kind = hand;
    const name = petName();
    try {
      await moves.scene(async () => { await faceTo(M.slots.ofrenda); });
      getMe().offer();
      await wait(560);
      hand = null;
      getMe().holdMug(null);
      const o = M.leave(kind, name);
      spirits.sparkle(o.getWorldPosition(new THREE.Vector3()), new THREE.Color(1.9, 1.25, 0.5), 22);
      sound.leave(kind);
      haptic([6, 40, 10]);
      if (saved.day !== today()) saved = { day: today(), items: [] };
      saved.items = [...saved.items, [kind, name]].slice(-8);
      store.set(KEY, JSON.stringify(saved));
      getMe().feel('ternura', 4);
      say(`🌼 ${LEFT[kind]}. Se queda ahí hasta mañana.`);
    } finally { busy = false; }
  }
  function atole() {
    return take('pan', 'atole', '☕ «Atole calentito. Soplalo, que recién sale del fuego»');
  }
  async function treat() {
    if (busy) return;
    const c = spirits.companion;
    if (!c || c.d.orb) { M.greet('juguetes'); return say('🐾 «¿Y tu mascota? Traela a pasear, que acá elige ella»'); }
    busy = true;
    try {
      await moves.scene(async () => { await faceTo(M.slots.juguetes); });
      M.greet('juguetes');
      getMe().offer();
      await wait(600);
      spirits.treat();
      sound.treat();
      haptic([8, 40, 14]);
      const pick = ['un huesito', 'una pelotita', 'una soguita', 'un pañuelo nuevo'][turn++ % 4];
      say(`🦴 ${petName()} eligió ${pick}. «Que lo disfrute, va de regalo»`);
    } finally { busy = false; }
  }
  function dance() {
    const me = getMe();
    if (me.busy) return;
    me.dance();
    const c = spirits.dance(me.danceTime);
    sound.dance?.();
    haptic([8, 90, 8, 90, 8]);
    if (!reduced && c) setTimeout(() => say(`💃 ${petName()} baila con vos`), 1500);
  }
  const Say = (id) => { const l = GIVES[id].say; return `${GIVES[id].ic} ${l[turn++ % l.length]}`; };

  return {
    get hand() { return hand; },
    get busy() { return busy; },
    // Se suelta lo que llevás (te subís a algo, cambiás de piso).
    drop() { if (hand) { hand = null; if (getMe().carrying) getMe().holdMug(null); } },
    action() {
      if (busy) return null;
      const me = getMe();
      if (hand && !me.carrying) hand = null;
      if (!inMarket(P.pos.x, P.pos.z, 1.5)) return null;
      const seat = M.seats.find((s) => Math.hypot(s.seat.x - P.pos.x, s.seat.z - P.pos.z) < 1.1);
      if (seat) return { kind: 'market', ic: '🪑', lbl: 'Sentarse un ratito', key: 'm:mesa', run: () => sit(seat) };
      const id = M.nearest(P.pos);
      if (!id) return null;
      if (id === 'ofrenda') {
        if (hand && hand !== 'atole') return { kind: 'market', ic: '🌼', lbl: 'Dejarlo en la ofrenda', key: `m:dejar:${hand}`, run: leave };
        const f = M.photoAt(P.pos, P.heading);
        return f ? visit(f) : null;
      }
      if (id === 'quiosco') return { kind: 'market', ic: '💃', lbl: spirits.companion && !spirits.companion.d.orb ? `Bailar con ${petName()}` : 'Bailar', key: `m:baile:${petName()}`, run: dance };
      if (id === 'mesas') return null;
      if (id === 'juguetes') return { kind: 'market', ic: '🦴', lbl: spirits.companion ? `Algo para ${petName()}` : 'Mirar los juguetes', key: 'm:juguete', run: treat };
      if (id === 'pan') return hand === 'atole'
        ? { kind: 'market', ic: '🍞', lbl: 'Llevar pan de muerto', key: 'm:pan', run: () => take('pan', 'pan', '🍞 «Con azúcar y un poquito de azahar. ¿Lo llevás a la ofrenda?»') }
        : { kind: 'market', ic: '☕', lbl: 'Tomar un atole', key: 'm:atole', run: atole };
      const g = GIVES[id];
      if (hand === g.item) return { kind: 'market', ic: '🌼', lbl: 'Ir a la ofrenda', key: 'm:ir', run: () => { controls.walkTo(M.front('ofrenda', 2.3)); } };
      return { kind: 'market', ic: g.ic, lbl: id === 'papel' || id === 'dulces' ? `${g.lbl}` : g.lbl, key: `m:${id}`, run: () => take(id, g.item, Say(id)) };
    },
    // Dónde te deja el menú: en la entrada, mirando al quiosco.
    door() { const g = around(GATE, MARKET.r + 1.2); return { at: new THREE.Vector3(g.x, groundY(g.x, g.z), g.z), to: new THREE.Vector3(MARKET.x, 0, MARKET.z) }; },
  };
}
