// Entrar a las casitas del pueblito (todo el año). El interior lo arma scene/chalet.js, que se baja recién la primera vez.
// Mientras estás adentro, el jardín sigue andando pero no se dibuja: la cámara mira otra capa (`INSIDE`), donde están el
// chalet, tu personaje y tu mascota. Las luces de la escena son las mismas (ni una más ni una menos: si no, se recompila
// todo); sólo se entibian un rato, para que ustedes dos se vean iluminados por el hogar.
import * as THREE from 'three';
import { doorOf } from './scene/village.js';
import { setRoomFloor } from './scene/world.js';
import { uFrost } from './scene/flora.js';
import { cuckoo, petVoice, bells, liftDoors, clink, setFire } from './audio.js';

const winter = () => uFrost.value > 0.5;
const pick = (list, n) => list[n % list.length];
const NAMES = ['La casita del Edelweiss', 'El chalet de la abuela Heidrun', 'La casa del relojero', 'El refugio de los Alpes', 'La casita de la lana', 'La casa de los esquíes', 'El chalet del deshielo', 'La casita del queso', 'La casa de las campanas', 'El rincón del Matterhorn'];
const HELLO = ['Pasá, pasá, que afuera nieva. El fuego está prendido ☕', 'Sacate la nieve de las botas: hay chocolate caliente ☕', 'La puerta estaba abierta. Siempre está abierta 🤍', 'Huele a pino, a canela y a pan recién hecho 🎄'];
const HELLO_GREEN = ['Pasá, pasá, que ya está el agua para el mate. El fuego está prendido ☕', 'La puerta estaba abierta. Siempre está abierta 🤍', 'Huele a flores, a canela y a pan recién hecho 🌼'];

export function createIndoors({ scene, camera, renderer, world, controls, spirits, getMe, getXmas, photoFor, toast, haptic, sit, wait, reduced, moves }) {
  const veil = document.querySelector('#home-veil');
  let mod = null;
  let room = null; // el chalet armado (se guarda el último)
  let house = null;
  let on = false;
  let busy = false;
  let layerT = 0;
  let who = null;
  const said = new Set();
  const saved = {};
  const WARM = new THREE.Color('#ffc58a');
  const FLOOR = new THREE.Color('#7a4424');
  const lights = [];
  const setLayers = () => {
    for (const g of [getMe()?.group, spirits?.companion?.pet.group]) g?.traverse((o) => o.layers.enable(room.layer));
  };
  const drop = (v) => new Promise((res) => {
    veil.hidden = false;
    requestAnimationFrame(() => { veil.classList.toggle('on', v); });
    setTimeout(() => { if (!v) veil.hidden = true; res(); }, reduced ? 160 : 460);
  });
  const frames = (n) => new Promise((res) => { const f = () => (n-- <= 0 ? res() : requestAnimationFrame(f)); f(); });
  const petAt = (x, z) => {
    const c = spirits?.companion;
    if (c) spirits.bring?.(x, z);
  };

  async function enter(hs) {
    if (on || busy || !hs) return;
    busy = true;
    controls.stop();
    controls.held = true;
    haptic(10);
    liftDoors(false);
    try {
      // Caminás hasta la puerta (con tu mascota atrás) mientras se cierra el velo.
      const step = !reduced && moves && moves.scene(async () => {
        const d = doorOf(hs, 0.35);
        const D = new THREE.Vector3(d.x, 0, d.z);
        const c = spirits?.companion;
        const far = doorOf(hs, 1.4);
        if (c && c.pos.distanceTo(controls.player.pos) < 9) moves.petTo(far.x, far.z, 1.2);
        if (Math.hypot(D.x - controls.player.pos.x, D.z - controls.player.pos.z) < 4.5) await moves.stroll(D, 1.7);
      });
      const [m] = await Promise.all([mod || import('./scene/chalet.js'), (async () => { if (step) await wait(420); await drop(true); })(), step]);
      controls.held = true;
      spirits?.direct?.(null);
      mod = m;
      if (room && house !== hs) { room.dispose(); room = null; }
      house = hs;
      if (!room) {
        who = photoFor();
        room = mod.createChalet({ house: hs, photo: who?.texture ?? null, height: renderer.domElement.height });
        room.layer = mod.INSIDE;
      }
      scene.add(room.group);
      if (!lights.length) scene.traverse((o) => { if (o.isLight) { o.layers.enable(room.layer); lights.push(o); } });
      const pt = lights.filter((l) => l.isPointLight).sort((a, b) => b.distance - a.distance)[0];
      Object.assign(saved, { hemi: world.hemi.color.clone(), ground: world.hemi.groundColor.clone(), hk: world.hemi.intensity, mk: world.moonLight.intensity, wk: world.warmFill.intensity, pt, pp: pt?.position.clone(), pk: pt?.intensity, pd: pt?.distance });
      if (pt) {
        pt.position.copy(pt.parent.worldToLocal(room.fire.clone().setY(1.1)));
        pt.distance = 14;
      }
      world.colliders.inside = room.inside;
      setRoomFloor(0.02);
      camera.layers.set(room.layer);
      on = true;
      document.body.classList.add('indoors');
      const sill = room.enterAt.clone().lerp(room.doorAt, 0.9);
      controls.placePlayer(step ? sill : room.enterAt, room.lookAt);
      const side = room.enterAt.clone().lerp(room.lookAt, 0.16);
      petAt(side.x, side.z);
      controls.roomView({ pitch: 0.5 });
      setLayers();
      controls.held = false;
      await frames(3); // que compile y dibuje detrás del velo
      // Entran caminando y se abre el velo.
      await Promise.all([drop(false), step && moves.scene(() => moves.stroll(room.enterAt.clone().lerp(room.lookAt, 0.1), 1.3))]);
      getMe()?.smile(6);
      const name = room.isBakery ? 'La panadería del pueblito' : NAMES[hs.h % NAMES.length];
      toast(`🏠 ${name}. ${room.isBakery ? 'Pan de muerto, brezels y café: elegí una mesita.' : pick(winter() ? HELLO : HELLO_GREEN, hs.h >>> 5)}`);
    } catch (e) {
      console.warn('no se pudo entrar a la casita', e);
      if (on) reset();
      controls.held = false;
      await drop(false);
      toast('🚪 La puerta está trabada. Probá de nuevo en un ratito.');
    }
    busy = false;
  }
  function reset() {
    on = false;
    document.body.classList.remove('indoors');
    world.colliders.inside = null;
    setRoomFloor(null);
    camera.layers.set(0);
    world.hemi.color.copy(saved.hemi);
    world.hemi.groundColor.copy(saved.ground);
    world.hemi.intensity = saved.hk;
    world.moonLight.intensity = saved.mk;
    world.warmFill.intensity = saved.wk;
    if (saved.pt) { saved.pt.position.copy(saved.pp); saved.pt.intensity = saved.pk; saved.pt.distance = saved.pd; }
    room?.group.removeFromParent();
    setFire(0);
  }
  async function leave() {
    if (!on || busy) return;
    busy = true;
    controls.stop();
    controls.held = true;
    const me = getMe();
    if (me) { me.sitting = false; me.holdMug?.(null); me.cup = false; }
    haptic(8);
    liftDoors(true);
    const walkOut = !reduced && moves;
    const c = controls.player.pos;
    await Promise.all([drop(true), walkOut && Math.hypot(room.doorAt.x - c.x, room.doorAt.z - c.z) < 2.2 && moves.scene(() => moves.stroll(room.doorAt.clone(), 1.5))]);
    controls.held = true;
    reset();
    const a = doorOf(house, 3);
    const b = doorOf(house, 6);
    const at = controls.freeSpot(new THREE.Vector3(a.x, 0, a.z));
    const sill = doorOf(house, 0.4);
    controls.placePlayer(walkOut ? new THREE.Vector3(sill.x, 0, sill.z) : at, new THREE.Vector3(b.x, 0, b.z));
    petAt(at.x + (b.x - a.x) * 0.3 + (b.z - a.z) * 0.25, at.z + (b.z - a.z) * 0.3 - (b.x - a.x) * 0.25);
    controls.snapFollow();
    controls.held = false;
    // De afuera, de frente a la casa: se los ve salir por la puerta.
    if (walkOut) {
      const f = doorOf(house, 6.4);
      const c = new THREE.Vector3(f.x + (b.z - a.z) * 0.45, 1.75, f.z - (b.x - a.x) * 0.45);
      if (!controls.blocked(c.x, c.z)) controls.flyTo(c, new THREE.Vector3(a.x, 0.95, a.z), null, { duration: 0.01 });
    }
    await frames(2);
    await Promise.all([drop(false), walkOut && moves.scene(() => moves.stroll(at, 1.5))]);
    if (walkOut) moves.back();
    busy = false;
  }

  const near = (p, q, d) => Math.hypot(p.x - q.x, p.z - q.z) < d;
  function touch(kind) {
    const me = getMe();
    if (kind === 'cat') { petVoice('gato'); haptic([8, 40, 8]); me?.pet?.(); toast('🐈 Ronronea sin abrir los ojos. Está soñando con pescaditos.', null, true); } else if (kind === 'clock') { if (room.cuckoo()) { cuckoo(2); haptic(8); } } else if (kind === 'bells') { bells(2, 0.5); clink(); haptic(8); } else if (kind === 'photo' && who) toast(`🤍 ${who.name}, en el lugar más calentito de la casa.`, null, true);
  }
  return {
    enter, leave,
    get on() { return on; },
    get busy() { return busy; },
    get room() { return room; },
    // La puerta que tenés al lado (para el botón de acción).
    door(p) { return on || busy ? null : getXmas()?.village?.nearestDoor(p) ?? null; },
    label(hs) { return hs.type === 'house_d' ? 'Entrar a la panadería' : 'Entrar a la casita'; },
    // Qué ofrece el botón de acción adentro.
    action(P) {
      const p = P.pos;
      let best = null;
      let bd = 1.35;
      for (const s of room.seats) { const d = Math.hypot(s.seat.x - p.x, s.seat.z - p.z); if (d < bd) { bd = d; best = s; } }
      if (best) return { kind: 'sofa', ic: '☕', lbl: 'Sentarse junto al fuego', key: `in-sit${best.i}`, run: () => sit(best) };
      if (near(p, room.cat, 1.2)) return { kind: 'pet', ic: '🐈', lbl: 'Acariciar a la gata', key: 'in-cat', run: () => touch('cat') };
      if (near(p, room.clock, 1.5)) return { kind: 'clock', ic: '🕰️', lbl: 'El reloj cucú', key: 'in-clock', run: () => touch('clock') };
      if (room.counterAt && near(p, room.counterAt, 1.5) && !getMe()?.cup) {
        return { kind: 'fire', ic: '☕', lbl: 'Pedir un chocolate', key: 'in-choco', run: () => {
          const me = getMe();
          const mug = getXmas()?.fire?.makeMug?.();
          if (!me || !mug) return;
          me.holdMug(mug);
          me.cup = true;
          setLayers();
          clink();
          haptic([8, 30, 8]);
          me.smile?.(5);
          toast('☕ Chocolate suizo, con dos malvaviscos. Invita la casa.', null, true);
        } };
      }
      if (near(p, room.doorAt, 1.5)) return { kind: 'door', ic: '🚪', lbl: winter() ? 'Salir a la nieve' : 'Salir al jardín', key: 'in-door', run: leave };
      return null;
    },
    // Un toque en la pantalla estando adentro. `ray(objetos)` devuelve lo primero que hay abajo del dedo.
    tap(ray) {
      if (!on || busy) return;
      const mine = spirits?.companion ? spirits.pickables.filter((o) => spirits.spiritOf(o) === spirits.companion) : [];
      const hit = ray([...room.pickables, ...mine]);
      if (!hit) return;
      const k = hit.object.userData.kind;
      if (k === 'spirit') return 'spirit';
      if (k === 'floor') controls.walkTo(hit.point.clone().setY(0.02));
      else if (k === 'seat') sit(hit.object.userData.seat);
      else if (k === 'door') leave();
      else touch(k);
    },
    // Después de que el cielo puso sus colores: adentro la luz es la del fuego.
    update(dt, t) {
      if (!on) return;
      room.setHeight(renderer.domElement.height);
      room.update(dt, t, camera);
      world.hemi.color.copy(WARM);
      world.hemi.groundColor.copy(FLOOR);
      world.hemi.intensity = 1.25;
      world.moonLight.intensity = 0.16;
      world.warmFill.intensity = 0.5;
      if (saved.pt) saved.pt.intensity = 9 + Math.sin(t * 7.3) * 0.9 + Math.sin(t * 13.1) * 0.6;
      setFire(Math.max(0.25, 1 - Math.hypot(controls.player.pos.x - room.fire.x, controls.player.pos.z - room.fire.z) / 9));
      layerT -= dt;
      if (layerT < 0) { layerT = 0.25; setLayers(); }
    },
    said, wait,
  };
}
