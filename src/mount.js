// El alebrije que te encuentra afuera del jardín (scene/alebrijes.js es cómo se ve; acá está qué hace). Lejos del salón, a
// pie, al rato aparece galopando, se sienta y te espera. Si te acercás se agacha para que te subas; montado, la misma palanca
// lo maneja (`controls.mount`): corre, salta larguísimo con las alas abiertas y el camino de pétalos te lleva hasta el próximo
// lugar que no conocés. Al jardín no entra: ahí se despide. Nada para ganar ni para perder.
import * as THREE from 'three';
import { KINDS, createAlebrije, createPetalTrail } from './scene/alebrijes.js';
import { groundY } from './scene/world.js';

const EDGE = 112; // más cerca del salón que esto, no pasa
const MOUNT = { speed: 15, body: 0.75, up: 1.45, back: 2.3 };

export function createMount({ scene, controls, camera, colliders, spirits, moves, tween, getMe, busy, quiet = () => false, place, wet, petals, say, haptic, sound, compile, reduced, coarse }) {
  const P = controls.player;
  const ground = (x, z) => groundY(x, z, colliders.up);
  const trail = createPetalTrail(scene, { max: coarse ? 90 : 130, ground });
  const solid = { x: 1e6, z: 1e6, r: 0.8, ground: true, low: true };
  colliders.circles.push(solid);
  const order = KINDS.map((k, i) => i).sort((a, b) => ((a * 7 + new Date().getDate()) % 3) - ((b * 7 + new Date().getDate()) % 3)); // cada día arranca uno distinto
  let nth = 0;
  let A = null; // el que está ahora
  let state = 'away'; // away · coming · wait · ridden · leaving
  let t0 = 0; // hace cuánto está en este estado
  let calm = 9; // cuánto falta para que venga
  let show = 0;
  let yaw = 0;
  let speed = 0;
  let turn = 0;
  let kneel = 0;
  let target = null;
  let targetT = 0;
  let bored = 0;
  let greeted = false;
  let pulse = 0;
  let busyMount = false;
  let flapped = false;
  const pos = new THREE.Vector3();
  const v = new THREE.Vector3();
  const head = new THREE.Vector3();
  // El lugar de tu mascota: sentada atrás tuyo, sobre el anca. Va con el lomo (sube y baja con el galope, se inclina en las
  // curvas), pero llega un poquito tarde: tiene su peso.
  const petSeat = { pos: new THREE.Vector3(), heading: 0, quat: new THREE.Quaternion(), wind: 0 };
  let aboard = false;
  let stuck = 0;
  const lift = { y: 0, v: 0 };
  let tip = 0;
  let sway = 0;
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const w = new THREE.Vector3();
  function placePet(dt) {
    A.rump(petSeat.pos);
    A.seat(w);
    // El lomo va inclinado: de la cruz al anca.
    const slope = Math.atan2(petSeat.pos.y - w.y, Math.max(0.2, Math.hypot(petSeat.pos.x - w.x, petSeat.pos.z - w.z)));
    const k = Math.min(1, dt * 9);
    tip += (THREE.MathUtils.clamp(slope, -0.5, 0.5) * 0.7 - tip) * k;
    sway += (THREE.MathUtils.clamp(-turn * speed * 0.016, -0.22, 0.22) - sway) * Math.min(1, dt * 6);
    if (Math.abs(lift.y - petSeat.pos.y) > 1.2) { lift.y = petSeat.pos.y; lift.v = 0; }
    lift.v += ((petSeat.pos.y - lift.y) * 420 - lift.v * 30) * Math.min(dt, 0.03);
    lift.y += lift.v * Math.min(dt, 0.03);
    petSeat.pos.y = Math.max(petSeat.pos.y - 0.02, Math.min(petSeat.pos.y + 0.16, lift.y));
    petSeat.heading = yaw;
    petSeat.quat.setFromEuler(eul.set(tip, yaw, sway));
    petSeat.wind = Math.min(1, speed / 13) * (0.85 + 0.15 * Math.sin(t0 * 17));
  }
  const go = (s) => { state = s; t0 = 0; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const free = (x, z) => !controls.blocked(x, z, MOUNT.body) && !(colliders.houseHit?.(x, z, 1, 1.2));

  async function summon() {
    if (!A) {
      A = createAlebrije(KINDS[order[nth++ % order.length]]);
      A.group.visible = true;
      A.onStep((i) => {
        if (show < 0.7 || P.pos.distanceTo(pos) > 45) return;
        A.pawWorld(i, v);
        petals()?.add(v.x, ground(v.x, v.z), v.z, 0.62, 1);
        if (state !== 'ridden' && P.pos.distanceTo(pos) < 14 && speed > 1) sound.hoof(0.4);
      });
      scene.add(A.group);
      A.group.position.set(0, -4000, 0);
      const mine = A;
      await compile(A.group).catch(() => {});
      if (A !== mine) return;
    }
    // Aparece a un costado de lo que estás mirando, a unos 30 m, en un lugar libre.
    camera.getWorldDirection(v);
    const a0 = Math.atan2(v.x, v.z);
    // Primero, desde donde tenga el camino despejado hasta vos (para cualquier lado); si no hay, desde donde se pueda.
    const clear = (x, z) => { for (let q = 0.1; q < 0.86; q += 0.05) if (!free(x + (P.pos.x - x) * q, z + (P.pos.z - z) * q)) return false; return true; };
    for (let k = 0; k < 72; k++) {
      const n = k % 48;
      const a = a0 + (n % 2 ? 1 : -1) * (0.12 + n * 0.065);
      const d = 32 - n * 0.35;
      const x = P.pos.x + Math.sin(a) * d;
      const z = P.pos.z + Math.cos(a) * d;
      if (!free(x, z) || wet(x, z) || Math.hypot(x, z) < EDGE || (k < 48 && !clear(x, z))) continue;
      pos.set(x, ground(x, z), z);
      yaw = Math.atan2(P.pos.x - x, P.pos.z - z);
      speed = 0;
      show = 0;
      bored = 0;
      pulse = 1;
      go('coming');
      sound.chime();
      if (!greeted) say('✨ Algo encendido viene entre los árboles…');
      return;
    }
    calm = 4;
  }
  function vanish() {
    if (state === 'away' || state === 'leaving') return;
    go('leaving');
    solid.x = 1e6;
    pulse = 1;
  }
  // Va hacia un punto rodeando lo que tenga adelante; frena al llegar.
  function run(dt, x, z, top, stop = 0.4) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    let want = d > stop ? Math.min(top, Math.max(0.8, (d - stop) * 1.5)) : 0;
    let to = d > stop ? Math.atan2(x - pos.x, z - pos.z) : yaw;
    if (want) {
      const look = 1.4 + speed * 0.3;
      const open = (a) => free(pos.x + Math.sin(a) * look, pos.z + Math.cos(a) * look);
      if (!open(to)) for (const s of [0.45, -0.45, 0.9, -0.9, 1.4, -1.4]) if (open(to + s)) { to += s; break; }
    }
    const dh = wrap(to - yaw);
    const w = THREE.MathUtils.clamp(dh * 5, -3.4, 3.4);
    turn += (w - turn) * Math.min(1, dt * 7);
    yaw += turn * dt;
    if (Math.abs(dh) > 1.2) want *= 0.35;
    // No se queda parado adentro del agua.
    if (!want && wet(pos.x, pos.z) && d > 2.2) want = 2.4;
    speed += THREE.MathUtils.clamp(want - speed, -14 * dt, 8 * dt);
    const nx = pos.x + Math.sin(yaw) * speed * dt;
    const nz = pos.z + Math.cos(yaw) * speed * dt;
    if (free(nx, nz) || !free(pos.x, pos.z)) { pos.x = nx; pos.z = nz; } else speed *= 0.5;
    return d;
  }
  const face = (dt) => {
    const dh = wrap(Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z) - yaw);
    turn += ((Math.abs(dh) > 0.35 ? THREE.MathUtils.clamp(dh * 3, -2.2, 2.2) : 0) - turn) * Math.min(1, dt * 5);
    yaw += turn * dt;
    speed += (0 - speed) * Math.min(1, dt * 8);
  };

  // ---------- subir y bajar ----------
  async function climb() {
    if (busyMount || state !== 'wait' || busy()) return;
    busyMount = true;
    const me = getMe();
    const s0 = Math.sin(yaw);
    const c0 = Math.cos(yaw);
    // Del lado en que estés.
    const side = (P.pos.x - pos.x) * c0 - (P.pos.z - pos.z) * s0 >= 0 ? 1 : -1;
    kneel = 1;
    solid.x = 1e6;
    speed = turn = 0;
    try {
      await moves.scene(async () => {
        const at = new THREE.Vector3(pos.x + c0 * side * 1.15, 0, pos.z - s0 * side * 1.15);
        await moves.reach(at, 3);
        await moves.turn(yaw - side * 1.4, 0.25);
        if (!reduced) await tween(0.3, () => {});
        me.hop?.(0.6);
        const from = P.pos.clone();
        const h0 = P.heading;
        await tween(reduced ? 0.05 : 0.55, (k) => {
          const e = k * k * (3 - 2 * k);
          P.pos.lerpVectors(from, A.seat(v), e);
          P.pos.y += Math.sin(Math.PI * e) * 0.45;
          P.heading = h0 + wrap(yaw - h0) * e;
          if (k > 0.55) me.sitting = true;
        });
        haptic([8, 40, 14]);
        me.sitting = true;
        P.heading = yaw;
        // Y atrás, de un salto, tu mascota (si se quedó curioseando, primero viene).
        const c = spirits.companion;
        if (c && !c.d.orb) {
          const g = { x: pos.x + c0 * side * 1.35 - s0 * 0.75, z: pos.z - s0 * side * 1.35 - c0 * 0.75 };
          if (c.pos.distanceTo(P.pos) > 1.2) await moves.petTo(g.x, g.z, 2.6);
          placePet(0.016);
          await new Promise((res) => { if (reduced || !spirits.hop({ to: () => petSeat.pos, seat: petSeat, dur: 0.56, h: 0.5, done: res })) { spirits.seat(petSeat); res(); } setTimeout(res, 1800); });
          aboard = true;
          haptic(8);
          A.trigger('shake');
        }
      });
      me.sitting = true;
      P.heading = yaw;
      P.pos.set(pos.x, ground(pos.x, pos.z), pos.z);
      controls.mount = MOUNT;
      kneel = 0;
      pulse = 1;
      go('ridden');
      A.trigger('jump', { h: 0.12, d: 0.4 });
      me.smile(6);
      sound.chime();
      targetT = 0;
      const pet = aboard = !!spirits.companion && !spirits.companion.d.orb && spirits.seat(petSeat);
      if (controls.mode !== 'follow') moves.back();
      if (!greeted) {
        greeted = true;
        say(coarse ? '🐾 Llevalo con la palanca y saltá con ↑: con las alas abiertas llega lejísimos. Los pétalos van hacia un lugar que no conocés.' : '🐾 Llevalo con W A S D o las flechas, Shift para galopar y espacio para saltar con las alas abiertas. Los pétalos van hacia un lugar que no conocés.');
      } else if (pet) say(`🐾 ${spirits.companion.m?.name ?? 'Tu mascota'} va atrás tuyo, bien agarradito`);
    } finally { busyMount = false; kneel = 0; }
  }
  async function getOff({ bye = false } = {}) {
    if (state !== 'ridden' || busyMount) return;
    busyMount = true;
    const me = getMe();
    controls.mount = null;
    pos.set(P.pos.x, ground(P.pos.x, P.pos.z), P.pos.z);
    yaw = P.heading;
    speed = 0;
    kneel = 1;
    go('wait');
    const out = controls.freeSpot(new THREE.Vector3(pos.x + Math.cos(yaw) * 1.5, 0, pos.z - Math.sin(yaw) * 1.5), 5);
    A.seat(P.pos);
    const petAt = controls.freeSpot(new THREE.Vector3(out.x + Math.cos(yaw) * 0.9, 0, out.z - Math.sin(yaw) * 0.9), 3);
    try {
      await moves.scene(async () => {
        if (!reduced) await tween(0.35, () => { A.seat(P.pos); });
        me.sitting = false;
        me.hop?.(0.5);
        out.y = ground(out.x, out.z);
        await moves.arc(out, reduced ? 0.05 : 0.5, 0.35);
        haptic(9);
        if (aboard && spirits.companion?.state === 'ride') {
          petAt.y = ground(petAt.x, petAt.z);
          await new Promise((res) => { if (reduced || !spirits.hop({ to: () => petAt, dur: 0.5, h: 0.4, done: res })) res(); setTimeout(res, 1500); });
        }
        aboard = false;
      });
    } finally {
      busyMount = false;
      kneel = 0;
      me.sitting = false;
      if (spirits.companion?.state === 'ride') spirits.unseat(petAt);
      if (bye) { calm = 45; setTimeout(vanish, 2600); }
    }
  }
  // Se corta todo (te subís al trineo, cambiás de piso, entrás a una casita).
  function drop() {
    aboard = false;
    if (state === 'ridden') {
      controls.mount = null;
      getMe().sitting = false;
      if (spirits.companion?.state === 'ride' && spirits.companion.d.seat === petSeat) spirits.unseat(P.pos.clone());
    }
    vanish();
  }

  return {
    get state() { return state; },
    get ridden() { return state === 'ridden'; },
    get pos() { return pos; },
    get kind() { return A?.kind; },
    get group() { return state === 'away' ? null : A?.group; },
    get target() { return target; },
    trail,
    seatWorld: (out) => A.seat(out),
    summon: () => { calm = 0; return summon(); },
    climb, getOff, drop,
    // Lo que ofrece el botón de acción.
    action() {
      if (busyMount) return null;
      if (state === 'ridden') return { kind: 'alebrije', ic: '🐾', lbl: 'Bajar', key: 'alebrije:bajar', run: () => getOff() };
      if (state === 'wait' && Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) < 4.2) return { kind: 'alebrije', ic: '✨', lbl: 'Subirte al alebrije', key: 'alebrije:subir', run: climb };
      return null;
    },
    update(dt, t) {
      t0 += dt;
      const far = Math.hypot(P.pos.x, P.pos.z);
      const no = busy() && !busyMount;
      if (no && state !== 'away' && state !== 'leaving') drop();
      if (state === 'away') {
        if (!no && far > EDGE + 16 && !quiet(P.pos) && (calm -= dt) < 0) { calm = 1e9; summon(); }
        trail.update(dt, t, P.pos, null);
        return;
      }
      if (!A) return;
      show = THREE.MathUtils.clamp(show + (state === 'leaving' ? -dt * 0.9 : dt * 0.75), 0, 1);
      A.u.uShow.value = show;
      if (state === 'leaving' && show <= 0) {
        A.group.position.y = -4000;
        go('away');
        if (calm > 1e6) calm = 26;
        target = null;
        // La próxima vez puede venir otro.
        if (nth < KINDS.length && Math.random() < 0.6) { scene.remove(A.group); A.pet.dispose(); A = null; }
        return;
      }
      const o = { speed: 0, turn: 0, want: {}, excite: 0.5, open: 0, flap: 0, look: null };
      const d = Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z);
      if (state === 'coming') {
        run(dt, P.pos.x, P.pos.z, 9, 5.2);
        o.look = d < 14 ? head.copy(P.pos).setY(P.pos.y + 1.2) : null;
        o.excite = 0.9;
        if ((d < 5.8 && !wet(pos.x, pos.z)) || d < 2.6 || (t0 > 14 && (d < 9 || stuck > 1))) { stuck = 0; go('wait'); sound.chime(); }
        else if (t0 > 14) { stuck++; vanish(); calm = 1.5; } // quedó atrás de algo: prueba por otro lado
      } else if (state === 'wait') {
        if (d > 13 && !busyMount) { bored += dt; run(dt, P.pos.x, P.pos.z, Math.max(5, P.speed * 1.25), 6); if (bored > 26 || d > 90) { calm = 40; vanish(); } } else if (speed > 0.4 && d > 6.5) run(dt, P.pos.x, P.pos.z, 6, 5.4);
        else { face(dt); bored = Math.max(0, bored - dt * 0.5); }
        o.look = head.copy(P.pos).setY(P.pos.y + 1.2);
        const near = d < 3.6;
        o.want = kneel ? { lie: true } : speed > 0.3 ? {} : near ? { bow: Math.sin(t * 0.8) > 0.55 } : { sit: t0 > 1.2, tilt: Math.sin(t * 0.9) > 0.7 };
        o.excite = near ? 0.9 : 0.6;
        o.open = !kneel && t0 < 1.1 ? 0.8 : 0; // al llegar, abre las alas para saludarte
      } else if (state === 'ridden') {
        const L = controls.leap;
        pos.copy(P.pos);
        yaw = P.heading;
        speed = P.speed;
        turn = P.turn;
        o.look = null;
        o.excite = 0.7;
        const up = L.on && L.pre <= 0;
        o.open = up ? 1 : THREE.MathUtils.smoothstep(speed, 9.5, 15) * 0.42;
        o.flap = up ? (L.vy > 0 ? 1 : 0.25) : 0;
        if (up && !flapped) { flapped = true; pulse = 0.9; sound.flap(); }
        if (!up) flapped = false;
        // Si la sacaste a pasear estando arriba, sube con vos.
        if (aboard && spirits.companion?.state !== 'ride') aboard = false; // cambiaste de mascota en el camino
        if (!aboard && !busyMount && spirits.companion && !spirits.companion.d.orb && spirits.companion.fade > 0.5) aboard = spirits.seat(petSeat);
        if (far < EDGE - 4) { say('🐾 Hasta acá te acompaña: al jardín entrás vos. Cuando vuelvas a salir, te encuentra.'); getOff({ bye: true }); }
      }
      if (state !== 'ridden') {
        pos.y += (ground(pos.x, pos.z) - pos.y) * Math.min(1, dt * 10);
        solid.x = state === 'wait' && !busyMount && speed < 0.5 ? pos.x : 1e6;
        solid.z = pos.z;
      }
      o.speed = speed;
      o.turn = turn;
      o.bank = state === 'ridden' ? THREE.MathUtils.clamp(-turn * 0.06, -0.16, 0.16) : 0;
      pulse = Math.max(0, pulse - dt * 0.7);
      A.u.uPulse.value = pulse;
      A.group.position.copy(pos);
      A.group.rotation.y = yaw;
      A.update(dt, t, o);
      A.group.updateMatrixWorld(true);
      if (state === 'ridden' || busyMount || aboard) placePet(dt);
      // Hacia dónde llevan los pétalos.
      if ((targetT -= dt) < 0) { targetT = 1; target = state === 'ridden' ? place(P.pos) : null; }
      trail.update(dt, t, P.pos, state === 'ridden' ? target : null);
    },
  };
}
