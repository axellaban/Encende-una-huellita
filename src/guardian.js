// El homenaje a Fausto: lo que pasa cuando llegás hasta él. La primera vez, la cámara levanta la vista de a poco; después,
// acariciarle una mano (una ola de luz le recorre el pelo y cierra los ojos), acostarse entre sus patas a mirarlo y su
// ofrenda, donde está su huellita. Si vas con Luca, Luca lo reconoce. Ni premios ni puntaje.
import * as THREE from 'three';
import { GUARD, BODY_AT, ALTAR, NEST, LEAN, toGlade, fromGlade, nearGuard } from './scene/guardianplan.js';

const SEEN = 'huellita.fausto.visto';
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => { const [a, b] = fromGlade(x, z); return new THREE.Vector3(a, y, b); };

export function createGuardianplay({ G, glade, controls, camera, spirits, moves, haptic, reduced, store, getMe, say, card, visit, lie, resting, sound, busy, clear = () => true }) {
  const P = controls.player;
  let gx = 0;
  let gz = 999;
  let touch = null; // la parte de él que tenés al lado
  let touchGap = 99;
  let seen = !!store.get(SEEN);
  let met = false; // tu mascota ya lo vio en esta visita
  let petT = 0; // cuánto más lo mira
  let petSpot = null;
  let shotT = 0; // cuánto falta para que la cámara vuelva con vos
  let revealing = false;
  let soundT = 0;
  const face = new THREE.Vector3();
  const cue = { goal: null, want: {}, face: 'sorpresa', excite: 0.8, look: null, yaw: null, loose: true };
  const naps = [];
  const nap = (s) => new Promise((res) => naps.push({ t: s, res }));
  const companion = () => { const c = spirits.companion; return c && !c.d.orb && c.fade > 0.6 && ['follow', 'idle', 'rest', 'led'].includes(c.state) ? c : null; };

  // La primera vez: te frenás, y la cámara sube desde sus manos hasta la cara.
  async function reveal() {
    if (revealing || moves.on) return;
    revealing = true;
    seen = true;
    store.set(SEEN, '1');
    await moves.scene(async () => {
      controls.stop();
      await moves.turn(Math.atan2(GUARD.x - P.pos.x, GUARD.z - P.pos.z));
      const h = P.heading;
      const back = (d, y, s = 0) => new THREE.Vector3(P.pos.x - Math.sin(h) * d + Math.cos(h) * s, y, P.pos.z - Math.cos(h) * d - Math.sin(h) * s);
      const d0 = camera.getWorldDirection(new THREE.Vector3());
      const tall = camera.aspect < 1;
      const far = Math.hypot(GUARD.x - P.pos.x, GUARD.z - P.pos.z);
      const L = (y, z) => { const t = V(0, y, z); return t.sub(P.pos).multiplyScalar(30 / far).add(P.pos); }; // cerca: la curva de la mirada queda pareja
      sound.reveal();
      controls.widen(1);
      const keys = [
        { pos: camera.position.clone(), look: camera.position.clone().addScaledVector(d0, 9) },
        { pos: back(tall ? 5.4 : 4.6, 1.15, 0.7), look: L(4, 14) },
        { pos: back(tall ? 5.7 : 4.9, 0.95, 0.5), look: L(34, 10) },
        { pos: back(tall ? 6 : 5.2, 0.8, 0.3), look: L(66, 12) },
        { pos: back(tall ? 6.2 : 5.3, 0.75, 0.2), look: L(tall ? 60 : 62, 14) },
      ];
      if (reduced) { controls.widen(0); card(); return; }
      let done = false;
      controls.cinematic(keys, 7.2, () => { done = true; });
      nap(4.2).then(() => { card(); getMe()?.feel('asombro', 5); });
      let left = 12;
      while (!done && left > 0) { await nap(0.12); left -= 0.12; }
      await nap(1.3);
    });
    revealing = false;
    controls.widen(0);
    controls.follow({ duration: reduced ? 0.4 : 1.8 });
  }

  // Tu mascota levanta la vista; si es Luca, corre a acostarse contra su mano y se queda ahí mientras vos no te vayas.
  function meet(c) {
    met = true;
    const luca = c.memorialId === 'luca';
    petT = luca ? 240 : 7;
    petSpot = null;
    if (luca) {
      const s = gx >= 0 ? 1 : -1;
      const [x, z] = fromGlade(s * LEAN.x, LEAN.z);
      petSpot = { x, z, yaw: Math.atan2(GUARD.x - x, GUARD.z - z) };
    }
    cue.goal = null;
    cue.yaw = luca ? petSpot.yaw : Math.atan2(GUARD.x - c.pos.x, GUARD.z - c.pos.z);
    cue.look = G.headAt(new THREE.Vector3());
    cue.want = {};
    cue.face = luca ? 'alegria' : 'sorpresa';
    if (!spirits.direct(cue)) { petT = 0; met = false; return; }
    if (luca) { say('🐾 Luca lo reconoció enseguida.'); sound.heart(); } else if (c.memorialId === 'fausto') { cue.face = 'alegria'; say('🐾 Fausto mira para arriba y mueve la cola.'); } else say(`🐾 ${c.name} mira para arriba. Nunca vio a nadie tan grande.`);
  }
  function meeting(dt) {
    const c = spirits.companion;
    if (petT <= 0) return;
    petT -= dt;
    const away = petSpot ? Math.hypot(P.pos.x - petSpot.x, P.pos.z - petSpot.z) > 15 : P.moving && petT < 4.5;
    if (!c || c.state !== 'led' || petT <= 0 || away || resting()) { petT = 0; if (c?.state === 'led' && !resting()) spirits.direct(null); return; }
    if (!petSpot) { cue.want = { sit: true, tilt: petT < 4 }; cue.face = petT < 3.5 ? 'ternura' : 'sorpresa'; return; }
    const d = Math.hypot(c.pos.x - petSpot.x, c.pos.z - petSpot.z);
    cue.goal = d > 0.3 ? { x: petSpot.x, z: petSpot.z, speed: Math.min(6, 0.8 + d * 1.5), stop: 0.2 } : null;
    cue.want = d > 0.5 ? {} : { lie: true };
    cue.face = d > 0.5 ? 'alegria' : Math.sin(petT * 0.35) > 0.3 ? 'mimo' : 'ternura';
  }

  async function caress() {
    const me = getMe();
    if (!me || moves.on || !touch) return;
    const [cx, cz] = fromGlade(touch[0], touch[1]);
    const side = Math.sign(gx) || 1;
    await moves.scene(async () => {
      controls.stop();
      await moves.turn(Math.atan2(cx - P.pos.x, cz - P.pos.z));
      me.give();
      await nap(0.75);
      const hand = me.handWorld();
      G.caress(hand);
      haptic([14, 90, 14, 420, 22]);
      sound.caress();
      sound.sparkle(hand);
      await nap(1.1);
    });
    // De lejos: vos chiquito, él entero, y la luz que le sube por el pelo.
    if (!reduced && gz > 6) {
      const tall = camera.aspect < 1;
      const to = V(side * 2, tall ? 46 : 43, 12);
      // Un lugar sin árboles en el medio.
      const spots = [[24, 84], [16, 88], [30, 74], [10, 86], [-12, 88], [6, 80], [-24, 82], [14, 64]].map(([x, z]) => V(side * x, 2.1, z + (tall ? 6 : 0)));
      controls.flyTo(spots.find((q) => clear(q, to)) ?? spots[7], to, null, { duration: 3.4 });
      shotT = 9.5;
    }
    say('🐾 Cerró los ojos, despacito.');
  }

  const api = {
    get revealing() { return revealing; },
    get near() { return Math.hypot(gx, gz); },
    caress, reveal,
    // A dónde mirás si estás cerca y quieto: a su cara.
    get gaze() { return Math.hypot(gx, gz) < 95 && !P.moving && (P.pos.x - GUARD.x) * -Math.sin(P.heading) + (P.pos.z - GUARD.z) * -Math.cos(P.heading) > 0 ? G.headAt(face) : null; },
    action() {
      if (!nearGuard(P.pos.x, P.pos.z, 4) || revealing) return null;
      if (Math.hypot(gx - ALTAR.x, (gz - ALTAR.z - 1.4) * 0.8) < 3.4 && gz > ALTAR.z + 1) return visit(glade.photo);
      if (resting()) return null;
      if (touchGap < 1.9) return { kind: 'pet', ic: '🐾', lbl: 'Acariciar a Fausto', key: 'guardian:pet', run: caress };
      if (Math.hypot(gx - NEST.x, gz - NEST.z) < 4.6) {
        return { kind: 'rest', ic: '🌠', lbl: 'Acostarse a mirarlo', key: 'guardian:lie', run: () => { P.heading = Math.atan2(GUARD.x - P.pos.x, GUARD.z - P.pos.z); lie(G.headAt(new THREE.Vector3())); } };
      }
      return null;
    },
    // Tocaste una parte de él: vas hasta ahí (o, si ya estás al lado, lo acariciás).
    tap() { if (touchGap < 2.4) caress(); else { const s = gx >= 0 ? 1 : -1; const [x, z] = fromGlade(s * 9.3, 21.6); controls.walkTo(new THREE.Vector3(x, 0, z)); } },
    update(dt, { flying = false } = {}) {
      for (let i = naps.length - 1; i >= 0; i--) if ((naps[i].t -= dt) <= 0) naps.splice(i, 1)[0].res();
      [gx, gz] = toGlade(P.pos.x, P.pos.z);
      touchGap = 99;
      const D = Math.hypot(gx, gz);
      if (D < 70) for (const c of BODY_AT) { const g = Math.hypot(gx - c[0], gz - c[1]) - c[2]; if (g < touchGap) { touchGap = g; touch = c; } }
      if (shotT > 0) {
        shotT -= dt;
        if (P.moving || (shotT <= 0 && controls.mode === 'focus' && !busy())) { shotT = 0; if (controls.mode === 'focus') controls.follow({ duration: 2.2 }); }
        if (controls.mode === 'follow') shotT = 0;
      }
      if (!flying && !busy() && !revealing && !seen && D > 58 && D < 97 && gz > 50 && !moves.on && !controls.flying) reveal();
      meeting(dt);
      if (!met && !flying && !busy() && !revealing && seen && gz > 14 && D < 52 && petT <= 0) { const c = companion(); if (c) meet(c); }
      if (D > 130) met = false;
      soundT -= dt;
      if (soundT < 0) { soundT = 0.12; sound.breath((1 - smooth(16, 92, Math.hypot(camera.position.x - GUARD.x, camera.position.z - GUARD.z, Math.max(0, camera.position.y - 30)))) * (busy() ? 0.4 : 1), G.breath); }
    },
    drop() { petT = 0; shotT = 0; sound.breath(0, 0); },
  };
  return api;
}
