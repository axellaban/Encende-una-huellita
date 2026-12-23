// Primeros pasos: se aprende haciendo. Un renglón por vez (en el mismo lugar que la pista de siempre), que se va solo
// apenas lo hiciste: caminar, mirar, el botón que cambia, saltar y los pétalos hasta la plazoleta. Nada obliga a nada:
// si te ponés a hacer otra cosa se esconde, y lo que no hiciste en un rato se saltea.
import * as THREE from 'three';

const KEY = 'huellita.pasos'; // en qué paso quedaste, u 'ok'
const kbd = (...k) => k.map((x) => `<kbd>${x}</kbd>`).join('');

export function createFirstSteps({ store, hint, text, button, coarse, controls, busy, action, goal, trail }) {
  let i = store.get(KEY) === 'ok' ? -1 : Number(store.get(KEY) || 0);
  let on = false;
  let shown = -1;
  let age = 0; // cuánto hace que se ve este renglón
  let rest = 1.2; // respiro entre uno y otro
  let gone = 0;
  let seen = 0;
  let turned = 0;
  let leapt = false;
  let used = false;
  let petals = null;
  let way = null; // por dónde van los pétalos: puntos de paso hasta la meta
  const last = new THREE.Vector3();
  const near = { x: 0, z: 0 };

  const STEPS = [
    { say: coarse ? 'Caminá hacia lo que te llame la atención' : `Caminá con ${kbd('W', 'A', 'S', 'D')} o tocando el piso`, done: () => gone > 2.5, max: 40 },
    { say: coarse ? 'Deslizá a la derecha para mirar alrededor' : 'Arrastrá con el mouse para mirar alrededor', done: () => turned > 0.7, max: 14 },
    { say: 'Este botón cambia según lo que tengas cerca. Probalo', press: true, when: () => ['visit', 'add', 'welcome', 'sofa', 'jar', 'lift', 'snow', 'deer', 'sleigh', 'book', 'door'].includes(action()?.kind), done: () => used, max: 14, wait: 25 },
    { say: coarse ? 'Tocá a tu personaje, o la flecha, para saltar' : `Saltá con ${kbd('Espacio')} y corré con ${kbd('Shift')}`, done: () => leapt, max: 14 },
    { say: 'Seguí los pétalos: afuera hay mucho por descubrir', when: () => !!goal(), petals: true, done: () => { const g = goal(); return g && Math.hypot(g.x - controls.player.pos.x, g.z - controls.player.pos.z) < g.r; }, max: 70, keep: 9 },
  ];

  function hide() {
    if (shown < 0) return;
    shown = -1;
    hint.classList.add('gone');
    button.classList.remove('look');
  }
  function next() {
    hide();
    i++;
    age = 0;
    rest = 1.6;
    gone = turned = 0;
    leapt = used = false;
    way = null;
    if (i >= STEPS.length) { i = -1; on = false; store.set(KEY, 'ok'); } else store.set(KEY, String(i));
  }

  return {
    get on() { return on; },
    get step() { return i; },
    get newcomer() { return i >= 0; },
    // Quien ya conoce el jardín no vuelve a pasar por esto.
    known() { i = -1; on = false; store.set(KEY, 'ok'); hint.classList.add('gone'); },
    start() { if (i < 0) return false; on = true; last.copy(controls.player.pos); seen = controls.looked; return true; },
    pressed() { if (on && STEPS[i]?.press) used = true; },
    update(dt, t) {
      petals?.update(dt, t, controls.player.pos, on && way?.length ? Object.assign(near, way[0]) : null);
      if (!on) return;
      const P = controls.player.pos;
      // Un salto grande es un cambio de lugar (ascensor, casita), no una caminata.
      const d = Math.hypot(P.x - last.x, P.z - last.z);
      if (d < 3) gone += d;
      last.copy(P);
      turned += controls.looked - seen; // sólo lo que giraste vos: la cámara también gira sola al caminar
      seen = controls.looked;
      if (controls.leap?.on) leapt = true;
      const S = STEPS[i];
      if (S.done()) return next();
      if (busy()) return hide();
      if ((rest -= dt) > 0) return;
      if (S.when && !S.when()) {
        hide();
        if ((age += dt) > (S.wait ?? 4)) next();
        return;
      }
      if (shown !== i && !(S.keep && age > S.keep)) {
        shown = i;
        text.innerHTML = S.say;
        hint.classList.remove('gone');
        button.classList.toggle('look', !!S.press);
      }
      age += dt;
      if (S.keep && age > S.keep) hide(); // el renglón se va y los pétalos quedan
      if (S.petals && !way) {
        way = goal().way.map((q) => ({ ...q }));
        if (!petals) trail().then((p) => { petals = p; }, () => {});
      }
      // Al llegar a un punto, o si el que sigue queda derecho (así el camino se ve entero desde el salón), se va directo.
      while (way?.length > 1) {
        const [a, b] = way;
        const da = Math.hypot(a.x - P.x, a.z - P.z);
        const db = Math.hypot(b.x - P.x, b.z - P.z) || 1;
        const straight = db > da && ((a.x - P.x) * (b.x - P.x) + (a.z - P.z) * (b.z - P.z)) / (da * db || 1) > 0.985;
        if (da >= 5 && !straight) break;
        way.shift();
      }
      if (age > S.max) next();
    },
  };
}
