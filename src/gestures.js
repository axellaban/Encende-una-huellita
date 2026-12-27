// Los gestos que se hacen con el cuerpo, y tu mascota contesta: bailar, dar la patita, sentarse en el piso, acostarse a mirar
// el cielo (en la nieve queda un ángel) y mandarle un beso. Los ven también los demás visitantes (`MOVES` en server/glow.js).
// Nada suma ni se gana: se hacen porque sí.
import * as THREE from 'three';
import { groundY, wadeDepth } from './scene/world.js';

export const MOVE_LIST = [
  { e: '💃', id: 'dance', lbl: 'Bailar' },
  { e: '🤝', id: 'paw', lbl: 'La patita', pet: true },
  { e: '🧘', id: 'floor', lbl: 'Sentarse' },
  { e: '🌠', id: 'sky', lbl: 'Mirar el cielo' },
  { e: '💋', id: 'kiss', lbl: 'Un beso' },
];

const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));

export function createGestures({ controls, camera, colliders, spirits, getMe, moves, haptic, say, sound, fx, sky, snow, reduced }) {
  const P = controls.player;
  let rest = null; // { kind, t, pet, side, px, pz, yaw, shot, angel }
  const cue = { goal: null, want: {}, face: 'calma', excite: 0.2, look: null, yaw: 0, loose: true }; // sin correa
  let busyT = 0;
  let shotN = 0;
  // Las esperas van con el reloj del jardín, no con el del teléfono: si va lento, la escena no se adelanta.
  const naps = [];
  const nap = (sec) => new Promise((res) => naps.push({ t: sec, res }));

  const petNow = () => { const c = spirits.companion; return c && !c.d.orb && c.fade > 0.6 && !['ride', 'hop', 'reunion', 'led'].includes(c.state) ? c : null; };
  // Un punto en los ejes del personaje: `f` adelante, `s` a su izquierda.
  const at = (h, f, s, y = 0) => new THREE.Vector3(P.pos.x + Math.sin(h) * f + Math.cos(h) * s, P.pos.y + y, P.pos.z + Math.cos(h) * f - Math.sin(h) * s);
  const free = (q) => !controls.blocked(q.x, q.z, 0.3) && Math.abs(groundY(q.x, q.z, colliders.up) - P.pos.y) < 0.14 && (colliders.up || !(wadeDepth(q.x, q.z) > 0.01));
  // Hacia dónde queda lugar para estirarse (y para tu mascota al lado); primero, lo más parecido a como estás.
  function room(kind, side) {
    const spots = kind === 'sky' ? [[-0.95, 0], [-0.5, 0], [0.8, 0]] : [[0.7, 0], [-0.25, 0]];
    for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const h = P.heading + d;
      if (!spots.every(([f, s]) => free(at(h, f, s)))) continue;
      for (const sd of side ? [side, -side] : [1]) if (!side || free(at(h, 0, 0.85 * sd))) return { h, side: sd };
    }
    return null;
  }

  // ---------- la cámara ----------
  function look(shot) {
    const tall = camera.aspect < 1;
    const h = rest.h;
    const s = rest.pet ? 0.38 * rest.side : 0;
    let see;
    let eye;
    if (rest.kind === 'floor') {
      see = at(h, 0.15, s, 0.5);
      eye = at(h, tall ? 3.7 : 3, s + (tall ? 0.9 : 1.3) * -(rest.side || 1), 1.25);
    } else if (shot === 0) { // desde arriba, a los dos
      see = at(h, -0.12, s, 0.1);
      eye = at(h, 1.15, s, tall ? 4.1 : 3.2);
    } else { // desde atrás de las cabezas, para arriba: el cielo entero
      // Si atrás hay algo (un cantero, un árbol), de más cerca, de costado o desde los pies.
      const spots = [[tall ? -2.5 : -2.2, s, 1], [-2.3, s + 1.5, 1], [-2.3, s - 1.5, 1], [-1.6, s + 2.1, 1], [-1.6, s - 2.1, 1], [2.6, s, -1]];
      const q = spots.find(([f, sd]) => { const e = at(h, f, sd); return !controls.blocked(e.x, e.z, 0.2); });
      if (!q) return;
      eye = at(h, q[0], q[1], 0.5);
      see = at(h, q[0] + 4.1 * q[2], s, 1.75);
      // Si arriba tuyo hay alguien (el Fausto gigante), se lo mira a él.
      if (rest.over) { eye.y = 0.62; see = eye.clone().add(new THREE.Vector3(Math.sin(h) * 0.4, 0.917, Math.cos(h) * 0.4).multiplyScalar(4)); }
    }
    controls.flyTo(eye, see, null, { duration: reduced ? 0.4 : shot === 0 || rest.kind === 'floor' ? 1.5 : 3.6 });
  }

  // Tu mascota se acomoda al lado.
  function join(c) {
    const p = at(rest.h, rest.kind === 'sky' ? -0.35 : 0.05, 0.82 * rest.side);
    rest.px = p.x;
    rest.pz = p.z;
    cue.yaw = rest.kind === 'sky' ? wrap(rest.h + Math.PI - 0.35 * rest.side) : wrap(rest.h - 0.3 * rest.side);
    cue.look = null;
    cue.goal = null;
    rest.pet = spirits.direct(cue) ? c : null;
  }
  function settle(kind, over = null) {
    const me = getMe();
    const c = petNow();
    const cross = c ? (c.pos.x - P.pos.x) * Math.cos(P.heading) - (c.pos.z - P.pos.z) * Math.sin(P.heading) : 0;
    const r = room(kind, c ? Math.sign(cross) || 1 : 0);
    if (!r) { say('🌿 Acá no hay lugar para estirarse. Prueben unos pasos más allá.'); return false; }
    controls.stop();
    me.holdMug?.(null);
    const angel = kind === 'sky' && !!snow?.(P.pos.x, P.pos.z);
    me.settle(kind, angel);
    rest = { kind, t: 0, pet: c, side: r.side, shot: 0, over, angel, h: r.h, x: P.pos.x, z: P.pos.z };
    if (c) join(c);
    look(0);
    haptic(10);
    const night = sky.night() > 0.5;
    say(over ? '🐾 Quedate un rato. Él te cuida.' : kind === 'floor' ? (c ? `🐾 ${c.name} se sienta con vos.` : '🌿 Un ratito acá, sin apuro.')
      : angel ? '❄️ Abrís y cerrás los brazos: queda un ángel en la nieve.'
        : night ? '🌠 Quédense un rato. El cielo también es de ellos.' : '☁️ Quédense un rato. ¿A qué se parece esa nube?');
    return true;
  }
  function end(walkOff = false) {
    if (!rest) return;
    const r = rest;
    rest = null;
    getMe()?.settle(null);
    if (r.pet) {
      spirits.direct(null);
      const c = r.pet;
      if (r.kind === 'sky' && !reduced) nap(0.7).then(() => { if (spirits.companion === c && !c.pet.anim.busy) c.pet.anim.trigger('shake'); });
    }
    if (!walkOff && controls.mode === 'focus') controls.follow({ duration: 1 });
  }

  // Tu mascota viene adelante, se sienta y te da la patita.
  async function paw() {
    const me = getMe();
    const c = petNow();
    if (!c) return false;
    let done = false;
    await moves.scene(async () => {
      controls.stop();
      await moves.turn(Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z));
      const front = 0.62 + 0.2 * c.s;
      const p = at(P.heading, front, -0.08);
      const go = { goal: null, want: {}, face: 'alegria', excite: 1, look: at(P.heading, 0, 0, 0.8), yaw: wrap(P.heading + Math.PI), loose: true };
      if (!spirits.direct(go)) return;
      let left = 2.8;
      const gap = () => Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      while (spirits.companion === c && gap() > 0.16 && left > 0) { go.goal = { x: p.x, z: p.z, speed: 0.8 + gap() * 1.6, stop: 0.1 }; await nap(0.06); left -= 0.06; }
      go.goal = null;
      go.want = { sit: true };
      go.face = 'atenta';
      // La cámara, de costado y bajita: las dos manos en el medio.
      const mid = at(P.heading, front * 0.5, 0, 0.52);
      for (const sd of [-1, 1]) {
        const eye = at(P.heading, front * 0.5 + 0.35, sd * (camera.aspect < 1 ? 2.7 : 2.1), 0.85);
        if (controls.blocked(eye.x, eye.z, 0.2)) continue;
        controls.flyTo(eye, mid, null, { duration: 0.9 });
        break;
      }
      await nap(0.26);
      me.give();
      await nap(0.9);
      if (spirits.companion !== c) return;
      // La mano que le queda del lado de la tuya.
      const hand = me.handWorld();
      const near = [0, 1].map((i) => c.pet.pawWorld(i, new THREE.Vector3()).distanceTo(hand));
      c.pet.anim.trigger('give', { hand: near[1] < near[0] ? 1 : 0 });
      go.face = 'orgullo';
      await nap(0.62);
      haptic([12, 60, 12]);
      sound.heart();
      fx.sparkle(hand.setY(hand.y + 0.06), 12);
      go.face = 'mimo';
      await nap(1.7);
      done = true;
    });
    spirits.direct(null);
    if (controls.mode === 'focus' && fx.free()) controls.follow({ duration: 0.9 });
    if (done) say(`🐾 ${c.name} te dio la patita.`);
    return done;
  }

  function kiss() {
    const me = getMe();
    controls.stop();
    me.kiss();
    const c = petNow();
    // Se lo ve de costado y desde abajo, con el cielo atrás; después la cámara vuelve sola.
    const tall = camera.aspect < 1;
    const eyes = [1, -1].map((s) => at(P.heading, tall ? 2.1 : 1.9, s * (tall ? 1.9 : 1.7), 0.42)).filter((e) => !controls.blocked(e.x, e.z, 0.2));
    if (eyes.length && !reduced) {
      const eye = eyes.sort((a, b) => a.distanceToSquared(camera.position) - b.distanceToSquared(camera.position))[0];
      controls.flyTo(eye, at(P.heading, 0.25, 0, tall ? 1.75 : 1.45), null, { duration: 0.95 });
      const n = ++shotN;
      nap(4.3).then(() => { if (n === shotN && !rest && !moves.on && fx.free() && controls.mode === 'focus' && !P.moving) controls.follow({ duration: 1.1 }); });
    }
    // Cuando el brazo sube, sale una lucecita y se pierde arriba; de noche, el cielo contesta.
    nap(1.15).then(() => {
      const hand = me.handWorld();
      fx.rise(hand, P.heading);
      sound.kiss();
      haptic([8, 40, 14]);
      me.feel('ternura', 3);
      if (c && spirits.companion === c) c.pet.anim.trigger('jump', { h: 0.2 * c.s, d: 0.42 });
    });
    if (sky.night() > 0.5) nap(2.6).then(() => sky.wish(camera));
    return true;
  }

  const api = {
    get on() { return !!rest; },
    get kind() { return rest?.kind || null; },
    // `can`: si ahora se puede (lo sabe main.js). Devuelve si se hizo.
    do(id) {
      const me = getMe();
      if (!me || moves.on || performance.now() < busyT) return false;
      shotN++;
      if (rest) { const same = rest.kind === id; end(); if (same) return true; }
      if (id === 'floor') return settle('floor');
      if (id === 'sky') {
        if (sky.covered()) { say('🌠 Desde acá no se ve el cielo. Salgan al jardín y prueben de nuevo.'); return false; }
        return settle('sky');
      }
      if (id === 'paw') { if (!petNow()) { say('🐾 Sacá a pasear a tu mascota y pedísela a ella.'); return false; } busyT = performance.now() + 800; paw(); return true; }
      if (id === 'dance') { controls.stop(); me.dance(); spirits.dance(me.danceTime); sound.dance?.(); return true; }
      if (id === 'kiss') { busyT = performance.now() + 2600; return kiss(); }
      return false;
    },
    // Acostarse a mirar algo que está arriba tuyo.
    lie(over) { shotN++; if (rest) end(); return !!getMe() && !moves.on && settle('sky', over); },
    drop() { end(true); },
    press(feet) {
      if (!rest) { feet[3].z = 0; return; }
      const k = Math.min(1, rest.t * 1.2);
      const h = P.heading;
      feet[2].set(P.pos.x + Math.sin(h) * 0.5, P.pos.z + Math.cos(h) * 0.5, k);
      feet[3].set(P.pos.x - Math.sin(h) * 0.7, P.pos.z - Math.cos(h) * 0.7, rest.kind === 'sky' ? k : 0);
    },
    action() { return rest ? { kind: 'rest', ic: rest.kind === 'sky' ? '🌠' : '🧘', lbl: 'Levantarse', key: `rest:${rest.kind}`, run: () => end() } : null; },
    update(dt) {
      for (let i = naps.length - 1; i >= 0; i--) if ((naps[i].t -= dt) <= 0) naps.splice(i, 1)[0].res();
      if (!rest) return;
      // Se fue caminando, saltó, abrió una huellita o algo lo llevó a otro lado.
      if (getMe()?.resting !== rest.kind || !fx.free() || Math.hypot(P.pos.x - rest.x, P.pos.z - rest.z) > 0.7) { end(true); return; }
      rest.t += dt;
      if (rest.t < 1.2) P.heading += wrap(rest.h - P.heading) * Math.min(1, dt * 6); // se acomoda girando de a poco
      const c = rest.pet;
      if (c && spirits.companion !== c) rest.pet = null;
      else if (!c) { const late = petNow(); if (late) { rest.side = rest.side || 1; join(late); look(rest.shot); } } // venía de lejos y recién llega
      else if (c) {
        const d = Math.hypot(c.pos.x - rest.px, c.pos.z - rest.pz);
        cue.goal = d > 0.24 ? { x: rest.px, z: rest.pz, speed: Math.min(3.4, 0.4 + d), stop: 0.12 } : null;
        cue.want = d > 0.4 ? {} : rest.kind === 'sky' || rest.t > 9 ? { lie: true } : { sit: true };
        cue.face = d > 0.5 ? 'alegria' : rest.kind === 'sky' ? (Math.sin(rest.t * 0.4) > 0 ? 'calma' : 'sueno') : rest.t > 14 ? 'sueno' : 'ternura';
      }
      if (rest.kind !== 'sky') return;
      if (rest.angel && !rest.made && rest.t > 6.6) { rest.made = true; fx.angel(P.pos.x, P.pos.z, P.heading); }
      // Un rato desde arriba y después, el cielo; y así, despacito.
      const long = rest.over ? (rest.shot === 0 ? 2.6 : 45) : rest.shot === 0 ? (rest.angel ? 9.5 : 6.5) : 17;
      rest.shotT = (rest.shotT || 0) + dt;
      if (!reduced && rest.shotT > long && !controls.flying && controls.mode === 'focus') { rest.shot = 1 - rest.shot; rest.shotT = 0; look(rest.shot); }
      if (rest.shot === 1 && !rest.over && sky.night() > 0.5) { rest.star = (rest.star ?? 4.5) - dt; if (rest.star < 0) { rest.star = 5 + Math.random() * 4; sky.wish(camera); } }
    },
  };
  return api;
}
