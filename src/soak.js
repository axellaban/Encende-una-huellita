// Meterse en las aguas termales (scene/termas.js es cómo se ven): caminás hasta el medio de la terraza, te sentás con el agua
// al pecho y tu mascota se mete al lado, con los ojitos cerrados. No hay nada que hacer ni que ganar: sólo estar. Se va el frío.
import * as THREE from 'three';
import { poolsNear, soakSpot } from './scene/termasplan.js';

const SEEN = 'huellita.termas';

export function createSoak({ controls, camera, spirits, getMe, moves, haptic, say, sound, store, reduced }) {
  const P = controls.player;
  let spot = null; // dónde estás metido
  let k = 0; // 0 parado, 1 hundido hasta el pecho
  let t = 0;
  let pet = null;
  const cue = { goal: null, want: {}, face: 'mimo', excite: 0.12, look: null, yaw: 0, loose: true }; // sin correa en el agua

  // La cámara te mira de frente, con las terrazas subiendo atrás; en el celular parado, un poco más lejos.
  function frame() {
    const tall = camera.aspect < 1;
    const D = tall ? 4.3 : 3.5;
    const s = pet ? 0.42 : 0;
    const a = spot.a + (tall ? 0.18 : 0.3);
    const side = new THREE.Vector3(-Math.sin(spot.a), 0, Math.cos(spot.a)).multiplyScalar(s * spot.sd);
    const see = new THREE.Vector3(spot.x, spot.y + 0.55, spot.z).add(side);
    const at = see.clone().add(new THREE.Vector3(Math.cos(a) * D, 0.85, Math.sin(a) * D));
    controls.flyTo(at, see, null, { duration: 2 });
  }
  async function enter() {
    const me = getMe();
    if (!me || moves.on || spot) return;
    const s = soakSpot(P.pos);
    if (!s) return;
    const heading = Math.atan2(Math.cos(s.a), Math.sin(s.a)); // mirando para afuera, al paisaje
    if (!(await moves.scene(() => moves.sitDown(new THREE.Vector3(s.x, s.y, s.z), heading)))) return;
    me.holdMug?.(null);
    spot = s;
    t = 0;
    join(s);
    me.feel('gusto', 5);
    haptic([10, 60, 20]);
    sound.dip();
    frame();
    const first = !store.get(SEEN);
    store.set(SEEN, '1');
    say(pet ? `♨️ Está calentita. ${pet.name} cierra los ojos al lado tuyo.` : first ? '♨️ Está calentita. Quedate todo lo que quieras.' : '♨️ Qué bien se está acá.');
  }
  // Tu mascota se mete del lado donde ya está (un poquito más afuera, así se le ve la cara).
  function join(s) {
    const c = spirits.companion;
    pet = c && !c.d.orb && c.fade > 0.5 ? c : null;
    const cross = pet ? (pet.pos.x - s.x) * -Math.sin(s.a) + (pet.pos.z - s.z) * Math.cos(s.a) : 1;
    s.sd = cross >= 0 ? 1 : -1;
    s.px = s.x - Math.sin(s.a) * 0.86 * s.sd + Math.cos(s.a) * 0.1;
    s.pz = s.z + Math.cos(s.a) * 0.86 * s.sd + Math.sin(s.a) * 0.1;
    cue.yaw = Math.atan2(Math.cos(s.a), Math.sin(s.a)) - s.sd * 0.3; // al paisaje, apenas hacia vos
    cue.look = new THREE.Vector3(s.x + Math.cos(s.a) * 6, s.y + 0.5, s.z + Math.sin(s.a) * 6);
    if (pet && !spirits.direct(cue)) pet = null;
  }
  function end() {
    if (!spot) return;
    spot = null;
    if (pet) spirits.direct(null);
    pet = null;
  }
  async function leave() {
    if (!spot || moves.on) return;
    const c = pet;
    end();
    sound.dip();
    await moves.scene(() => moves.standUp());
    if (controls.mode === 'focus') controls.follow();
    // Afuera, tu mascota se sacude el agua.
    setTimeout(() => { if (c && spirits.companion === c && !c.pet.anim.busy) c.pet.anim.trigger('shake'); }, reduced ? 0 : 900);
  }
  return {
    get on() { return !!spot; },
    get spot() { return spot; },
    drop() { if (spot) { const me = getMe(); if (me) me.sitting = false; end(); } },
    action() {
      if (spot) return { kind: 'termas', ic: '♨️', lbl: 'Salir del agua', key: 'termas:out', run: leave };
      if (!poolsNear(P.pos.x, P.pos.z, 1.6)) return null;
      return { kind: 'termas', ic: '♨️', lbl: 'Meterse al agua', key: 'termas:in', run: enter };
    },
    // `group`: tu personaje, ya ubicado en su lugar. Metido, se hunde hasta el pecho y se mece apenas.
    update(dt, group) {
      const me = getMe();
      if (spot && !me.sitting && !moves.on) end(); // te paraste caminando
      k += ((spot ? 1 : 0) - k) * Math.min(1, dt * 3);
      if (k < 0.002) { k = 0; return; }
      t += dt;
      if (spot) spot.last = spot.y - 0.64;
      const y = (spot?.last ?? group.position.y - 0.3) + Math.sin(t * 1.3) * 0.012;
      group.position.y += (y - group.position.y) * k;
      if (!spot) return;
      if (pet && spirits.companion !== pet) pet = null;
      if (!moves.on && spirits.companion && (!pet || pet.state === 'follow')) join(spot); // llegó después que vos, o la acariciaste: se mete igual
      if (pet) {
        const d = Math.hypot(pet.pos.x - spot.px, pet.pos.z - spot.pz);
        cue.goal = d > 0.22 ? { x: spot.px, z: spot.pz, speed: Math.min(3.6, 0.35 + d * 0.9), stop: 0.12 } : null;
        cue.want = {};
        cue.face = d > 0.5 ? 'atenta' : Math.sin(t * 0.32) > 0.82 ? 'ternura' : 'mimo'; // de vez en cuando abre los ojos y te mira
      }
    },
  };
}
