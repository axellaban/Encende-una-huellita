// El trencito que da la vuelta alrededor del jardín (scene/train.js es cómo se ve; rails.js, por dónde pasa): cómo anda, cuándo
// para y cómo se viaja. Da la vuelta solo, frena en las tres estaciones y, si te cruzás en la vía, te espera. Te podés subir con
// tu mascota: viajan sentados en el último vagón, con una taza de chocolate, y se puede bajar donde uno quiera. No hay
// destino ni puntaje: es dar una vuelta.
import * as THREE from 'three';
import { groundY, uTime } from './scene/world.js';
import { RAIL_LEN, STATIONS, railDist, railS, railWet } from './scene/rails.js';
import { CARS, FLOOR, GAP } from './scene/train.js';

const CRUISE = 6.2;
const SEAT_Z = -1.42;
const SEAT_Y = FLOOR + 0.02;
const LAST = CARS - 1; // el vagón abierto
const wrap = (s) => ((s % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
const ahead = (from, to) => wrap(to - from);
// Dónde queda la locomotora cuando el vagón abierto está justo frente al andén.
const stopAt = (st) => wrap(st.s + LAST * GAP);
const LINES = ['Acá siempre hay alguien esperando a alguien', 'Se siente el ruido de colitas contra el andén', 'Bajá la voz: hay alguien durmiendo la siesta'];

export function createRailway({ train, controls, camera, colliders, spirits, moves, tween, getMe, haptic, reduced, sound, say, card, giveMug, awake }) {
  const P = controls.player;
  let s = stopAt(STATIONS[0]) - 210;
  let v = 0;
  let dwell = 0; // segundos que le quedan parado
  let at = null; // en qué estación está parado
  let gone = null; // de cuál acaba de salir (hasta que se aleja, no vuelve a parar ahí)
  let called = null; // la estación donde lo están esperando
  let riding = false;
  let busy = false; // subiendo o bajando
  let stopNow = false; // pidió bajarse entre estaciones
  let quiet = 0;
  let waited = 0;
  let lastYaw = 0;
  let laps = 0;
  let clack = 0;
  let boarded = -99;
  const seat = { pos: new THREE.Vector3(), heading: 0, quat: new THREE.Quaternion() };
  const p = new THREE.Vector3();
  const last = new THREE.Vector3(); // dónde ibas sentado en el cuadro anterior
  const car = () => train.cars[LAST];

  const loud = (c = 0) => {
    const d = camera.position.distanceTo(train.cars[c].root.position);
    const k = Math.max(0, 1 - d / 85);
    return k * k;
  };
  const whistle = (long = true) => {
    sound.whistle(0.12 + 0.88 * loud(), long);
    train.blow(false);
  };
  // ¿Lo tenés a la vista? (para adelantarlo sin que se note)
  const seen = () => train.cars.some((c) => {
    const d = camera.position.distanceTo(c.root.position);
    if (d < 40) return true;
    if (d > 150) return false;
    p.copy(c.root.position).setY(1.5).project(camera);
    return p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.2;
  });
  // La estación más cerca de un punto.
  const nearest = (pos) => STATIONS.reduce((b, st) => { const d = Math.hypot(st.x - pos.x, st.z - pos.z); return !b || d < b.d ? { st, d } : b; }, null);
  const onDeck = (pos) => { const n = nearest(pos); return n.d < 6.6 ? n.st : null; };

  // `moved`: te acaban de llevar al andén (desde el menú). Lo que se veía desde donde estabas ya no importa: siempre acorta camino.
  function call(st = nearest(P.pos).st, moved = false) {
    called = st;
    waited = 0;
    if (at === st) return;
    dwell = Math.min(dwell, 0.5);
    if (ahead(s, stopAt(st)) > 105 && (moved || !seen())) {
      const was = s;
      s = stopAt(st) - 96;
      train.place(s, 0, uTime.value, 0, 800);
      if (!moved && seen()) { s = was; train.place(s, 0, uTime.value, 0, 800); } else v = CRUISE;
    }
    setTimeout(() => whistle(true), 500);
  }

  // ---------- subir y bajar ----------
  const seatOf = (x, out) => train.at(LAST, x, SEAT_Y, SEAT_Z, out);
  function settle() {
    seatOf(mySide * 0.42, P.pos);
    P.heading = car().yaw;
    seat.heading = car().yaw;
    train.at(LAST, -mySide * 0.42, SEAT_Y + 0.42, SEAT_Z + 0.24, seat.pos);
    seat.quat.copy(car().root.quaternion);
  }
  let mySide = 1;
  async function board() {
    if (riding || busy || v > 0.02 || moves.on) return;
    busy = true;
    const me = getMe();
    const local = car().root.worldToLocal(p.copy(P.pos));
    const side = local.x >= 0 ? 1 : -1;
    mySide = side;
    let ok = false;
    try {
      ok = await moves.scene(async () => {
        const spot = train.at(LAST, side * 1.72, 0, 0);
        spot.y = 0;
        if (!(await moves.reach(spot, 5))) {
          if (Math.hypot(spot.x - P.pos.x, spot.z - P.pos.z) > 7) return false;
          await moves.stroll(spot);
        }
        // La cámara cruza al otro lado de la vía: se los ve subir de frente, sin el techito en el medio.
        const wide = camera.aspect < 1 ? 1.25 : 1;
        controls.flyTo(train.at(LAST, -side * 3.5 * wide, 2.7, -2.3 * wide), train.at(LAST, side * 0.35, 1.35, -0.35), null, { duration: reduced ? 0.05 : 1 });
        const face = Math.atan2(car().root.position.x - P.pos.x, car().root.position.z - P.pos.z);
        await moves.turn(face, 0.25);
        me.climb(1.05);
        await moves.arc(train.at(LAST, side * 1.1, 0.6, 0), reduced ? 0.05 : 0.42, 0.1);
        haptic(6);
        await moves.arc(train.at(LAST, side * 0.42, SEAT_Y, -0.35), reduced ? 0.05 : 0.46, 0.12);
        const c = spirits.companion;
        if (c && !c.d.orb) {
          // Si se había quedado curioseando lejos, primero viene.
          if (c.pos.distanceTo(P.pos) > 3) { const g = train.at(LAST, side * 1.9, 0, 0.5); await moves.petTo(g.x, g.z, 2.6); }
          seat.heading = car().yaw;
          train.at(LAST, -side * 0.42, SEAT_Y + 0.42, SEAT_Z + 0.24, seat.pos);
          await new Promise((res) => { if (!spirits.hop({ to: () => seat.pos, seat, dur: 0.6, h: 0.75, done: res })) { spirits.seat(seat); res(); } setTimeout(res, 1700); });
          haptic(8);
        }
        await moves.turn(car().yaw, 0.32);
        me.sitting = true;
        await moves.arc(seatOf(side * 0.42, new THREE.Vector3()), reduced ? 0.05 : 0.36, 0.03);
        return true;
      });
    } finally { busy = false; }
    if (!ok) return;
    riding = true;
    called = null;
    stopNow = false;
    laps = 0;
    boarded = uTime.value;
    last.copy(P.pos);
    controls.held = true;
    document.body.classList.add('en-tren');
    moves.back(true);
    lastYaw = car().yaw;
    me.sitting = true;
    me.smile(5);
    dwell = Math.min(dwell, 2.4);
    haptic([8, 40, 14]);
    const pet = spirits.companion;
    if (pet && pet.state !== 'ride' && !pet.d.orb) spirits.seat(seat);
    setTimeout(() => { if (riding) giveMug(); }, 1400);
    say(pet && !pet.d.orb ? `🚂 ¡Todos a bordo! ${pet.name ?? 'Tu mascota'} va del lado de la ventanilla. Tocá el tren para hacerlo silbar.` : '🚂 ¡Todos a bordo! Tocá el tren para hacerlo silbar.');
  }
  // Si algo te lleva a otro lado mientras viajás (visitar una huellita, volver al salón, cambiar de piso), el viaje termina ahí.
  function drop() {
    if (!riding) return;
    riding = stopNow = false;
    document.body.classList.remove('en-tren');
    getMe().sitting = false;
    controls.held = false;
    if (spirits.companion?.state === 'ride' && spirits.companion.d.seat === seat) spirits.unseat(controls.freeSpot(P.pos.clone().add(p.set(Math.sin(P.heading), 0, Math.cos(P.heading))), 3));
    dwell = Math.min(dwell, 1.5);
  }
  async function leave() {
    if (!riding || busy) return;
    busy = true;
    riding = false;
    stopNow = false;
    document.body.classList.remove('en-tren');
    const me = getMe();
    // Del lado del andén o, si no, del que esté seco y libre.
    const tryOut = (sd) => { const g = train.at(LAST, sd * 2.25, 0, 0); g.y = 0; return g; };
    const deckSide = at ? (Math.hypot(tryOut(1).x - at.x, tryOut(1).z - at.z) < Math.hypot(tryOut(-1).x - at.x, tryOut(-1).z - at.z) ? 1 : -1) : 0;
    const side = deckSide || (controls.blocked(tryOut(mySide).x, tryOut(mySide).z) ? -mySide : mySide);
    let out = tryOut(side);
    if (controls.blocked(out.x, out.z)) out = controls.freeSpot(out, 4);
    out.y = groundY(out.x, out.z, false);
    const petAt = controls.freeSpot(new THREE.Vector3(out.x + Math.sin(car().yaw) * 1.1, 0, out.z + Math.cos(car().yaw) * 1.1), 3);
    try {
      await moves.scene(async () => {
        me.sitting = false;
        await moves.arc(train.at(LAST, side * 0.5, SEAT_Y, -0.2), reduced ? 0.05 : 0.45, 0.06);
        await moves.turn(Math.atan2(out.x - P.pos.x, out.z - P.pos.z), 0.24);
        me.hop(0.6);
        await tween(reduced ? 0.01 : 0.1, () => {});
        await moves.arc(out, reduced ? 0.05 : 0.46, 0.3);
        haptic(9);
        if (spirits.companion?.state === 'ride') spirits.unseat(petAt);
      });
    } finally {
      busy = false;
      me.sitting = false;
      if (spirits.companion?.state === 'ride' && spirits.companion.d.seat === seat) spirits.unseat(petAt);
    }
    dwell = 3.5;
  }

  // ---------- el botón de acción ----------
  function action() {
    if (busy) return null;
    if (riding) return { kind: 'train', ic: '🚂', lbl: stopNow ? 'Frenando…' : 'Bajarse', key: `train:off:${stopNow}`, run: () => { if (v < 0.05) leave(); else { stopNow = true; haptic(8); } } };
    if (!train.group.visible) return null;
    const d = Math.hypot(car().root.position.x - P.pos.x, car().root.position.z - P.pos.z);
    if (v < 0.05 && (d < 3.7 || (at && onDeck(P.pos) === at))) {
      const c = spirits.companion;
      const pet = c && !c.d.orb ? c.name : null;
      return { kind: 'train', ic: '🚂', lbl: pet ? `Subir al tren con ${pet}` : 'Subir al tren', key: `train:on:${pet || ''}`, run: board };
    }
    const st = onDeck(P.pos);
    if (st && at !== st && called !== st) return { kind: 'train', ic: '🔔', lbl: 'Llamar al tren', key: 'train:call', run: () => { sound.bell(); haptic([6, 40, 6]); call(st); say('🔔 Ya viene: se lo oye del otro lado de los árboles.'); } };
    return null;
  }

  function update(dt, t, height) {
    if (!awake()) {
      if (riding && !busy) drop();
      if (train.group.visible) train.hide();
      return;
    }
    train.group.visible = true;
    dt = Math.min(dt, 0.1);
    // ¿Hasta qué velocidad puede ir? Lo decide lo primero que tenga adelante.
    let top = CRUISE;
    if (called && !riding && ahead(s, stopAt(called)) > 70) top = 15; // te están esperando: apura
    const brake = (d) => { top = Math.min(top, Math.sqrt(Math.max(0, d) * 2 * 1.15)); };
    if (dwell > 0) {
      dwell -= dt;
      top = 0;
      if (busy) dwell = Math.max(dwell, 1);
      // Si estás parado en el andén, espera a que te decidas.
      if (!riding && at && onDeck(P.pos) === at && waited < 26) { waited += dt; dwell = Math.max(dwell, 1.2); }
      if (dwell <= 0) { gone = at; at = null; waited = 0; whistle(false); }
    } else {
      for (const [i, st] of STATIONS.entries()) {
        const d = ahead(s, stopAt(st));
        if (st === gone) { if (d > 4 && d < RAIL_LEN - 4) gone = null; else continue; }
        if (d > 60 && d < RAIL_LEN - 0.6) continue;
        const near = d > RAIL_LEN / 2 ? 0 : d;
        if (near < 0.12 && v < 0.6 && at !== st) {
          at = st;
          v = 0;
          top = 0;
          dwell = riding ? 7 : called === st ? 14 : 8;
          if (called === st) called = null;
          train.blow(true);
          sound.hiss(loud());
          if (riding) { card('🚂', st.name, LINES[i]); haptic(6); }
          break;
        }
        if (at !== st) brake(near + 0.02);
      }
      // Cruzando la vía: frena, avisa y espera.
      if (!riding && !busy && railDist(P.pos.x, P.pos.z) < 1.9 && P.pos.y < 3) {
        const d = ahead(s + 2.6, railS(P.pos.x, P.pos.z));
        if (d < 26) {
          brake(d - 2.6);
          if (v > 0.5 && quiet <= 0) { quiet = 9; whistle(false); say('🚂 ¡Tu-tuuu! El tren frena y te espera: cruzá tranquilo.'); }
        }
      }
      if (stopNow) { if (!railWet(s - LAST * GAP) && !railWet(s - LAST * GAP + 2) && !railWet(s - LAST * GAP - 2)) top = 0; else top = Math.min(top, 3); }
    }
    quiet -= dt;
    const was = v;
    v += THREE.MathUtils.clamp(top - v, -(stopNow ? 2.6 : 4) * dt, 0.95 * dt);
    if (v < 0.03 && top < 0.03) v = 0;
    // El último metro lo hace despacito, sin quedarse corto.
    if (!v && top > 0) v = Math.min(top, 0.06);
    const ds = v * dt;
    const s0 = s;
    s = wrap(s + ds);
    if (stopNow && v === 0 && riding && !busy) { if (was > 0) { train.blow(true); sound.hiss(loud()); } leave(); }
    const run = Math.min(1, v / CRUISE);
    train.place(s, ds, t, run, height);
    if (train.chuffs(v, dt)) sound.chuff(loud() * (0.35 + 0.65 * run), v);
    clack += ds;
    if (clack > 2.4) { clack %= 2.4; sound.clack((riding ? 0.55 : 0.8) * loud(LAST) * run); }
    if (riding && !busy && Math.hypot(P.pos.x - last.x, P.pos.z - last.z) > 2.5) drop();
    if (riding && !busy) {
      controls.held = true;
      settle();
      last.copy(P.pos);
      getMe().sitting = true;
      const y = car().yaw;
      controls.turnView(Math.atan2(Math.sin(y - lastYaw), Math.cos(y - lastYaw)));
      lastYaw = y;
      P.speed = 0;
      P.moving = false;
      if (s0 > s) laps++;
    }
  }

  train.place(s, 0, 0, 0, 800);
  return {
    update,
    action,
    call,
    board,
    whistle: () => { if (quiet < 6) { quiet = 7; whistle(true); haptic([10, 30, 24]); } },
    get riding() { return riding; },
    get busy() { return busy; },
    get speed() { return v; },
    get at() { return at; },
    get s() { return s; },
    set s(x) { s = wrap(x); },
    get laps() { return laps; },
    get boarded() { return boarded; },
    get car() { return car().root.position; },
    station: STATIONS[0],
    nearest,
    leave: () => { if (v < 0.05) leave(); else stopNow = true; },
    drop,
    near: () => loud() > 0.12,
  };
}
