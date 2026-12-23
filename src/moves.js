// Las transiciones de movimiento: que nada cambie de golpe. Subir y bajar del trineo (vos y tu mascota), tomar carrera para
// volar, sentarse y pararse, entrar y salir caminando de una casita. Mientras dura una, `on` es true: la escena mueve al
// personaje (`controls.held`), no se aceptan toques y la interfaz se esconde (`body.escena`).
import * as THREE from 'three';
import { groundY } from './scene/world.js';

const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) * (-2 * k + 2)) / 2);
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createMoves({ controls, camera, colliders, spirits, getMe, haptic, reduced, tween }) {
  let depth = 0;
  const P = controls.player;
  const v = new THREE.Vector3();
  const hold = () => { controls.held = true; controls.enabled = false; };
  function begin() {
    depth++;
    controls.stop();
    hold();
    P.speed = 0;
    P.moving = false;
    document.body.classList.add('escena');
  }
  function end() {
    depth = Math.max(0, depth - 1);
    if (depth) return;
    controls.held = false;
    controls.enabled = true;
    P.speed = 0;
    P.turn = 0;
    P.moving = false;
    document.body.classList.remove('escena');
  }
  // Una escena entera: pase lo que pase, al final se devuelve el control.
  async function scene(fn) {
    begin();
    try { return await fn(); } finally { end(); }
  }
  // Camina derecho hasta un punto cercano, girando de a poco hacia dónde va.
  async function stroll(to, speed = 1.5) {
    const from = P.pos.clone();
    const d = near(from, to);
    if (d < 0.04) return;
    const h0 = P.heading;
    const h1 = toward(h0, Math.atan2(to.x - from.x, to.z - from.z));
    const dur = d / speed;
    const spin = Math.min(1, 0.28 / dur);
    await tween(dur, (k) => {
      P.pos.x = from.x + (to.x - from.x) * k;
      P.pos.z = from.z + (to.z - from.z) * k;
      P.pos.y = groundY(P.pos.x, P.pos.z, colliders.up);
      P.heading = h0 + (h1 - h0) * ease(Math.min(1, k / spin));
      P.speed = k < 1 ? speed : 0;
      P.moving = k < 1;
    });
  }
  async function turn(to, dur = 0.28) {
    const h0 = P.heading;
    const h1 = toward(h0, to);
    if (Math.abs(h1 - h0) < 0.06) { P.heading = h1; return; }
    await tween(dur, (k) => {
      const was = P.heading;
      P.heading = h0 + (h1 - h0) * ease(k);
      P.turn = (P.heading - was) * 30;
    });
    P.turn = 0;
  }
  // Llega hasta un punto esquivando lo que haya (el mismo camino que al tocar el piso). false si no se pudo.
  async function reach(to, maxS = 4) {
    if (near(P.pos, to) > 0.45) {
      controls.held = false;
      controls.walkTo(to);
      const t0 = performance.now();
      while (near(P.pos, to) > 0.3 && performance.now() - t0 < maxS * 1000) {
        await tween(0.05, () => {});
        if (!controls.walking) break;
      }
      hold();
    }
    if (near(P.pos, to) > 1.7) return false;
    await stroll(to);
    return true;
  }
  // De un punto a otro por el aire (o trepando): `lift` es cuánto se levanta en el medio.
  function arc(to, dur, lift = 0) {
    const from = P.pos.clone();
    return tween(dur, (k) => {
      const e = ease(k);
      P.pos.lerpVectors(from, to, e);
      P.pos.y += Math.sin(Math.PI * e) * lift;
    });
  }
  // Tu mascota va caminando hasta un punto (y sigue cuando llega o cuando pasó el rato).
  async function petTo(x, z, maxS = 2.2) {
    const c = spirits.companion;
    if (!c || !spirits.direct({ goal: { x, z, speed: 2.6, stop: 0.12 }, look: v.set(P.pos.x, P.pos.y + 1, P.pos.z).clone(), excite: 1, face: 'alegria' })) return;
    const t0 = performance.now();
    while (spirits.companion === c && near(c.pos, { x, z }) > 0.35 && performance.now() - t0 < maxS * 1000) await tween(0.05, () => {});
  }

  return {
    get on() { return depth > 0; },
    scene, stroll, turn, reach, arc, petTo,

    // ---------- el trineo ----------
    async climbIn(ride, withPet) {
      const me = getMe();
      const side = ride.sideOf(P.pos);
      const at = ride.spot(side, 'ground');
      const foot = controls.blocked(at.x, at.z) ? controls.freeSpot(at, 1.2) : at;
      if (!(await reach(foot))) return false;
      ride.settle();
      // La cámara se corre a un costado, bajita: se los ve subir a los dos.
      const wide = camera.aspect < 1 ? 1.3 : 1;
      for (const z of [2.1, -2.6]) {
        const c = ride.local(side * 3.9 * wide, 1.75, z * wide);
        if (controls.blocked(c.x, c.z)) continue;
        controls.flyTo(c, ride.local(0, 0.95, -0.35), null, { duration: 0.9 });
        break;
      }
      const seat = ride.seat;
      const petIn = async () => {
        const c = withPet && spirits.companion;
        if (!c) return;
        const g = ride.spot(side, 'pet');
        await petTo(g.x, g.z);
        await new Promise((res) => { if (!spirits.hop({ to: () => seat.pos, seat, dur: 0.52, h: 0.42, done: res })) res(); setTimeout(res, 1600); });
        ride.nudge(-0.5);
        haptic(8);
      };
      // Quién sube primero depende del lado: así nadie pasa por arriba del otro.
      if (side > 0) await petIn();
      await turn(Math.atan2(ride.local(0, 0, -0.4).x - P.pos.x, ride.local(0, 0, -0.4).z - P.pos.z));
      me.climb(1.15);
      await arc(ride.spot(side, 'step'), 0.5, 0.1);
      ride.nudge(side * 0.7);
      haptic(6);
      await arc(ride.spot(side, 'floor'), 0.55, 0.16);
      ride.nudge(-side * 0.4);
      const yaw = turn(ride.yaw, 0.38);
      me.sitting = true;
      await Promise.all([yaw, arc(ride.seatWorld(new THREE.Vector3()), 0.42, 0.02)]);
      ride.nudge(0.45);
      if (side < 0) await petIn();
      me.smile(4);
      await tween(0.25, () => {});
      return true;
    },
    // Bajarse: se para, salta al costado y cae con las rodillas flojas; atrás baja tu mascota.
    async climbOut(ride, out, petOut) {
      const me = getMe();
      const side = ride.sideOf(out);
      const c = spirits.companion;
      const petDown = async () => {
        if (!petOut || !c || spirits.companion !== c) return;
        await new Promise((res) => { if (!spirits.hop({ to: () => petOut, dur: 0.5, h: 0.4, done: res })) res(); setTimeout(res, 1500); });
      };
      me.sitting = false;
      await arc(ride.spot(side, 'floor'), 0.38);
      ride.nudge(side * 0.6);
      await turn(Math.atan2(out.x - P.pos.x, out.z - P.pos.z), 0.26);
      me.hop(0.62);
      await tween(0.1, () => {});
      const edge = v.copy(P.pos);
      const d = near(edge, out);
      const land = d > 1.6 ? edge.clone().lerp(out, 1.6 / d) : out.clone();
      land.y = groundY(land.x, land.z, colliders.up);
      await arc(land, 0.42, 0.3);
      ride.nudge(-side * 0.7);
      haptic(9);
      await Promise.all([stroll(out), petDown()]);
    },
    // ---------- las alas: tres pasos de carrera y el salto ----------
    async runUp(yaw) {
      const me = getMe();
      await turn(yaw, 0.25);
      let run = 0;
      while (run < 1.8 && !controls.blocked(P.pos.x + Math.sin(yaw) * (run + 0.3), P.pos.z + Math.cos(yaw) * (run + 0.3))) run += 0.3;
      if (run > 0.3) await stroll(new THREE.Vector3(P.pos.x + Math.sin(yaw) * run, 0, P.pos.z + Math.cos(yaw) * run), 3.6);
      me.hop(0.5);
      await tween(0.12, () => {});
    },
    // ---------- sentarse y pararse ----------
    // `direct`: sin buscar camino ni tocar la cámara (en las historias la maneja la historia).
    async sitDown(seat, heading, { direct = false } = {}) {
      const me = getMe();
      const front = new THREE.Vector3(seat.x + Math.sin(heading) * 0.6, 0, seat.z + Math.cos(heading) * 0.6);
      const facing = new THREE.Vector3(seat.x + Math.sin(heading) * 3, 0, seat.z + Math.cos(heading) * 3);
      if (!reduced) {
        const shut = controls.blocked(front.x, front.z);
        if (direct) { if (near(P.pos, front) < 4) await stroll(front); } else if (!shut && !(await reach(front))) return false;
        await turn(heading, 0.34);
        me.sitting = true;
        await arc(new THREE.Vector3(seat.x, groundY(seat.x, seat.z, colliders.up), seat.z), 0.42);
      }
      controls.placePlayer(seat, facing);
      me.sitting = true;
      return true;
    },
    async standUp() {
      const me = getMe();
      if (!me.sitting) return;
      me.sitting = false;
      const x = P.pos.x + Math.sin(P.heading) * 0.6;
      const z = P.pos.z + Math.cos(P.heading) * 0.6;
      if (reduced || controls.blocked(x, z)) return;
      await arc(new THREE.Vector3(x, groundY(x, z, colliders.up), z), 0.45);
    },
    petTo,
    // La cámara vuelve atrás tuyo rodeándote (en línea recta te atravesaba).
    // `force`: aunque el vuelo a donde miraba todavía no haya terminado.
    back(force = false) {
      if (controls.mode === 'follow' && !force) return;
      const a0 = Math.atan2(camera.position.x - P.pos.x, camera.position.z - P.pos.z);
      const d = Math.atan2(Math.sin(P.heading + Math.PI - a0), Math.cos(P.heading + Math.PI - a0));
      const path = Math.abs(d) < 1 ? null : [0.35, 0.7].map((k) => new THREE.Vector3(P.pos.x + Math.sin(a0 + d * k) * 3.9, P.pos.y + 2.1, P.pos.z + Math.cos(a0 + d * k) * 3.9));
      controls.follow({ duration: 1.5, path });
    },
  };
}
