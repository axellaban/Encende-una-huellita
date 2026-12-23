// Paseos con historia: tu mascota te invita, va adelante por un caminito de pétalos y te lleva a un lugar donde pasa algo
// chiquito. No se gana ni se pierde, no hay apuro: si te quedás atrás, te espera. Se baja recién cuando te invita.
//
// Cada historia es un guion (`function*`): va cediendo cuadro por cuadro y se lee de arriba abajo. Las ayudas (`lead`, `ask`,
// `say`…) son también guiones: se llaman con `yield*`. Lo que aparece en el 3D sale de `kit` y se guarda solo al terminar.
// Para sumar una: agregarla a STORIES con `id`, `ic`, `n` (nombre), `line` (lo que queda en el recuerdo) y `play`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture, flameTexture } from './scene/textures.js';
import { marigoldGeometry, marigoldMaterial } from './scene/muertos.js';
import { monarchTexture } from './scene/monarch.js';
import { DAY_U } from './scene/daylight.js';
import { route } from './paths.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- lo que aparece ----------
function makeKit(scene, ground) {
  const things = new Set();
  const glowMat = (c, o = 1) => new THREE.SpriteMaterial({ map: glowTexture(), color: c, opacity: o, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const add = (o, tick, linger = 0) => { o.traverse((m) => { m.userData.noSnow = true; }); scene.add(o); const it = { o, tick, linger, t: 0, k: 1 }; things.add(it); return it; };
  const free = (it) => {
    scene.remove(it.o);
    it.o.traverse((m) => { if (m.isSprite) m.material.dispose(); else if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
    things.delete(it);
  };
  return {
    ground,
    // Una lucecita viva: `to` es adónde quiere ir (o una función del tiempo).
    light(p, { size = 0.5, color = new THREE.Color(1.9, 1.45, 0.75) } = {}) {
      const g = new THREE.Group();
      const halo = new THREE.Sprite(glowMat(color, 0.55));
      const core = new THREE.Sprite(glowMat(new THREE.Color(2.2, 2, 1.5)));
      halo.scale.setScalar(size * 1.7);
      core.scale.setScalar(size * 0.42);
      g.add(halo, core);
      g.position.copy(p);
      const s = { pos: g.position, to: p.clone(), bright: 1, pull: 3, wob: 0.06, seed: Math.random() * 9, gone: false, group: g };
      const at = V();
      s.it = add(g, (dt, t) => {
        at.copy(typeof s.to === 'function' ? s.to(t) : s.to);
        at.y += Math.sin(t * 2.1 + s.seed) * s.wob;
        at.x += Math.sin(t * 1.3 + s.seed * 2) * s.wob;
        g.position.lerp(at, 1 - Math.exp(-dt * s.pull));
        const b = s.bright * (0.85 + 0.15 * Math.sin(t * 5 + s.seed * 3)) * s.it.k;
        halo.material.opacity = 0.55 * b;
        core.material.opacity = Math.min(1, b);
      });
      return s;
    },
    // Una veladora: apagada hasta que `lit` pasa a 1.
    candle(p) {
      const g = new THREE.Group();
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.17, 18).translate(0, 0.095, 0), new THREE.MeshLambertMaterial({ color: '#f6e6c8', emissive: '#ff9a3c', emissiveIntensity: 0.04 }));
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.074, 0.25, 20, 1, true).translate(0, 0.126, 0), new THREE.MeshLambertMaterial({ color: '#d8473a', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, emissive: '#ff5a2c', emissiveIntensity: 0.05 }));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.006, 6, 24).rotateX(Math.PI / 2).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: '#e9b448', emissive: '#7a4a10' }));
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.035, 5).translate(0, 0.196, 0), new THREE.MeshLambertMaterial({ color: '#2a1a14' }));
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), color: new THREE.Color(1.6, 1.35, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      flame.center.set(0.5, 0.1);
      flame.position.y = 0.2;
      const halo = new THREE.Sprite(glowMat(new THREE.Color(1.3, 0.8, 0.4), 0));
      halo.scale.setScalar(0.58); // que no toque el piso: ahí se cortaría en una línea
      halo.position.y = 0.3;
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0.75, 0.36, 0.13), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      g.add(wax, glass, rim, wick, flame, halo, pool);
      g.position.copy(p);
      const s = { pos: g.position, lit: 0, k: 0, seed: Math.random() * 9 };
      add(g, (dt, t) => {
        s.k += (s.lit - s.k) * Math.min(1, dt * 2.6);
        const f = s.k * (0.88 + 0.08 * Math.sin(t * 9 + s.seed) + 0.06 * Math.sin(t * 15.3 + s.seed * 2));
        flame.visible = halo.visible = pool.visible = s.k > 0.01;
        flame.scale.set(0.085 * f, 0.21 * f, 1);
        flame.material.rotation = Math.sin(t * 3.1 + s.seed) * 0.07;
        halo.material.opacity = 0.34 * f;
        pool.material.opacity = 0.6 * f * (1 - DAY_U.uDay.value * 0.8);
        wax.material.emissiveIntensity = 0.04 + 0.5 * f;
        glass.material.emissiveIntensity = 0.05 + 0.75 * f;
      }, 90);
      return s;
    },
    // Una flor que crece: `grow` 0..1.
    flower(p) { const f = makeFlower(p); const it = add(f.group, (dt, t) => f.update(t)); f.keep = () => things.delete(it); return f; },
    mound(p, snowy) {
      // Un anillo de terrones alrededor del pocito: lo que sacó con las patas.
      const parts = [];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU + Math.sin(i * 7.1) * 0.2;
        const r = 0.13 + 0.09 * Math.abs(Math.sin(i * 3.7));
        const k = 0.035 + 0.035 * Math.abs(Math.sin(i * 5.3));
        parts.push(new THREE.IcosahedronGeometry(k, 1).scale(1.25, 0.8, 1.1).rotateY(i).translate(Math.cos(a) * r, k * 0.35, Math.sin(a) * r));
      }
      const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ color: snowy ? '#eef2fc' : '#5a3c2a', emissive: snowy ? '#2a3350' : '#000000' }));
      m.add(new THREE.Mesh(new THREE.CircleGeometry(0.15, 20).rotateX(-Math.PI / 2).translate(0, 0.012, 0), new THREE.MeshBasicMaterial({ color: snowy ? '#6d7ba6' : '#2c1b12', transparent: true, opacity: 0.55, depthWrite: false })));
      m.position.copy(p);
      add(m, null, 6);
      return m;
    },
    log(p, heading) {
      const g = new THREE.Group();
      const bark = new THREE.MeshLambertMaterial({ color: '#6b4a35' });
      const L = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.5, 14).rotateZ(Math.PI / 2).translate(0, 0.13, 0), bark);
      g.add(L);
      for (const s of [-1, 1]) {
        g.add(new THREE.Mesh(new THREE.CircleGeometry(0.168, 16).rotateY(s * Math.PI / 2).translate(s * 0.752, 0.13, 0), new THREE.MeshLambertMaterial({ color: '#d9b184' })));
        g.add(new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 16).rotateY(s * Math.PI / 2).translate(s * 0.756, 0.13, 0), new THREE.MeshLambertMaterial({ color: '#a77a50' })));
      }
      g.position.copy(p);
      g.rotation.y = heading;
      add(g, null, 20);
      return g;
    },
    // Una monarca: `open` abre las alas, `fly` aletea; se apoya mirando a `yaw`.
    monarch(p) {
      const g = new THREE.Group();
      const map = monarchTexture();
      const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: new THREE.Color(0.55, 0.42, 0.3), emissiveMap: map });
      const wing = (s) => {
        const w = new THREE.Group();
        for (const [u0, a, b, z] of [[0, 0.17, 0.155, -0.045], [0.5, 0.135, 0.14, 0.05]]) {
          const q = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
          const uv = q.attributes.uv;
          for (let i = 0; i < 4; i++) uv.setX(i, u0 + uv.getX(i) * 0.5);
          q.rotateX(-Math.PI / 2).scale(s * a, 1, b).translate(0, 0, z);
          w.add(new THREE.Mesh(q, mat));
        }
        g.add(w);
        return w;
      };
      const R = wing(1);
      const L = wing(-1);
      g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.085, 4, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1c1012' })));
      g.position.copy(p);
      const s = { pos: g.position, open: 0.1, fly: 0, yaw: 0, to: p.clone(), pull: 2.6, k: 0.1 };
      const at = V();
      const was = V();
      add(g, (dt, t) => {
        s.k += (s.open - s.k) * Math.min(1, dt * 3);
        const beat = s.fly ? 0.75 * Math.sin(t * 19) : 0.12 * Math.sin(t * 1.6) * s.k;
        const a = (1 - s.k) * 1.38 + beat + (s.fly ? 0.35 : 0.1);
        R.rotation.z = a;
        L.rotation.z = -a;
        was.copy(g.position);
        at.copy(typeof s.to === 'function' ? s.to(t) : s.to);
        if (s.fly) at.y += Math.sin(t * 7.3) * 0.05;
        g.position.lerp(at, 1 - Math.exp(-dt * s.pull));
        const dx = g.position.x - was.x;
        const dz = g.position.z - was.z;
        if (s.fly && dx * dx + dz * dz > 1e-6) s.yaw = Math.atan2(-dx, -dz);
        g.rotation.y += Math.atan2(Math.sin(s.yaw - g.rotation.y), Math.cos(s.yaw - g.rotation.y)) * Math.min(1, dt * 6);
      });
      return s;
    },
    update(dt, t) {
      for (const it of things) {
        it.t += dt;
        if (it.end !== undefined) {
          it.end -= dt;
          if (it.end < 1.2) { it.k = Math.max(0, it.end / 1.2); if (!it.o.isSprite && !it.o.children?.some((c) => c.isSprite)) it.o.scale.setScalar(Math.max(0.001, it.k)); }
          if (it.end <= 0) { free(it); continue; }
        }
        it.tick?.(dt, t);
      }
    },
    // Al terminar: cada cosa se queda un ratito y se va sola.
    clear(now = false) { for (const it of [...things]) { if (now) free(it); else it.end ??= 1.2 + it.linger; } },
    get size() { return things.size; },
  };
}

// La flor de la semilla: tallo, hojas y un cempasúchil grande que se abre.
export function makeFlower(p, grown = 0) {
  const g = new THREE.Group();
  const green = new THREE.MeshLambertMaterial({ color: '#3f8a4a', emissive: '#12351a' });
  const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.02, 0.18, 0.01), V(-0.01, 0.36, 0), V(0, 0.52, 0.02)]), 12, 0.013, 7), green);
  const leaf = (y, a, s) => {
    const q = new THREE.SphereGeometry(1, 10, 6).scale(0.1 * s, 0.008, 0.034 * s).translate(0.1 * s, 0, 0).rotateZ(0.45).rotateY(a).translate(0, y, 0);
    return new THREE.Mesh(q, green);
  };
  const leaves = [leaf(0.12, 0.4, 1), leaf(0.17, 2.7, 0.9), leaf(0.27, 4.6, 0.85), leaf(0.33, 1.6, 0.7)];
  const head = new THREE.Mesh(mergeGeometries([marigoldGeometry(0.15, undefined, Math.random, true), marigoldGeometry(0.115, '#ff9a1f', Math.random, true).translate(0, 0.022, 0), marigoldGeometry(0.075, '#ffb52e', Math.random, true).translate(0, 0.045, 0)]), marigoldMaterial(true));
  head.position.set(0, 0.54, 0.02);
  head.rotation.x = 0.35;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.2, 0.7, 0.25), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = 0.56;
  halo.scale.setScalar(1.1);
  g.add(stem, ...leaves, head, halo);
  g.traverse((m) => { m.userData.noSnow = true; });
  g.position.copy(p);
  const s = {
    group: g, pos: g.position, grow: grown, seed: Math.random() * 9,
    update(t) {
      const k = s.grow;
      stem.scale.set(1, Math.max(0.001, ease(k / 0.6)), 1);
      leaves.forEach((l, i) => { const q = ease((k - 0.15 - i * 0.1) / 0.3); l.scale.setScalar(Math.max(0.001, q)); });
      const b = ease((k - 0.55) / 0.45);
      head.position.y = 0.54 * ease(k / 0.6);
      head.scale.setScalar(Math.max(0.001, b * (1 + 0.12 * Math.sin(Math.PI * clamp(b, 0, 1)))));
      halo.material.opacity = 0.26 * b * (0.85 + 0.15 * Math.sin(t * 1.4 + s.seed)) * (1 - DAY_U.uDay.value * 0.7);
      g.rotation.z = Math.sin(t * 1.1 + s.seed) * 0.05;
      g.rotation.x = Math.sin(t * 0.83 + s.seed * 2) * 0.035;
    },
  };
  s.update(0);
  return s;
}

// ---------- las historias ----------
export const STORIES = [
  {
    id: 'vela', ic: '🕯️', n: 'La vela que nadie prendía', line: 'Encendieron una luz para quienes no tienen quien los recuerde.',
    * play(s) {
      const a = yield* s.lead(16, 26);
      const c1 = s.kit.candle(s.near(a, 0.9));
      yield* s.pet({ want: { sniff: true }, face: 'busca', at: c1.pos }, 0.4);
      yield* s.settle(c1.pos);
      yield* s.wait(0.8);
      yield* s.say('Una velita apagada, sola entre la noche y el frío.');
      yield* s.pet({ want: { sit: true, tilt: true }, look: s.me, face: 'ternura' }, 1);
      yield* s.say('El Día de Muertos se prende una luz por las almas que no tienen quien las recuerde.');
      yield* s.ask('🕯️', 'Encenderla', c1.pos);
      yield* s.light(c1);
      yield* s.say(`${s.name} te mira. Mueve la cola. Ya sabe dónde hay otra.`);
      const lit = [c1];
      for (const [i, txt] of ['Ahí está. Esperaba.', 'Y la última.'].entries()) {
        const b = yield* s.lead(8, 13);
        const c = s.kit.candle(s.near(b, 0.9));
        yield* s.pet({ want: { sit: true }, look: c.pos, face: 'curiosa' }, 0.3);
        yield* s.settle(c.pos);
        yield* s.say(txt, i ? 1.6 : 1.9);
        yield* s.ask('🕯️', 'Encenderla', c.pos);
        yield* s.light(c);
        lit.push(c);
      }
      // De cada vela sube una luz.
      s.upShot(lit[2].pos);
      for (const c of lit) {
        const l = s.kit.light(c.pos.clone().setY(c.pos.y + 0.35), { size: 0.5 });
        const from = l.pos.clone();
        const t0 = s.t;
        l.pull = 1.6;
        l.to = () => V(from.x + Math.sin(s.t * 0.9 + l.seed) * 0.5, from.y + (s.t - t0) * 0.9, from.z + Math.cos(s.t * 0.8 + l.seed) * 0.5);
        s.fx.chime(2);
        yield* s.wait(0.5);
      }
      s.lookUp(7);
      yield* s.say('De cada vela sube una lucecita. Alguien, en algún lado, sintió que se acordaban.', 4.4);
      return 'Esta noche nadie se queda a oscuras.';
    },
  },
  {
    id: 'lucecita', ic: '✨', n: 'La lucecita que se perdió', line: 'La acompañaron de vuelta con su familia.',
    * play(s) {
      const a = yield* s.lead(15, 24);
      const p = s.near(a, 1);
      const l = s.kit.light(p.clone().setY(p.y + 0.14), { size: 0.34 });
      l.bright = 0.45;
      l.wob = 0.02;
      yield* s.pet({ want: { sniff: true }, face: 'curiosa', at: l.pos }, 0.4);
      yield* s.settle(p);
      yield* s.wait(0.6);
      yield* s.say('Hay una lucecita en el piso. Tiembla. Se perdió.');
      yield* s.pet({ want: { lie: true }, look: l.pos, face: 'ternura' }, 0.8);
      yield* s.say(`${s.name} se acuesta al lado, para que no tenga miedo.`);
      yield* s.ask('🤲', 'Acercarle las manos', l.pos);
      s.meFace(l.pos);
      s.do('offer');
      l.pull = 2.2;
      l.bright = 1;
      l.wob = 0.05;
      l.to = () => s.hands();
      s.fx.chime(1);
      yield* s.say('No pesa nada. Y de a poquito, brilla más.');
      yield* s.pet({ want: { bow: true }, look: s.me, face: 'alegria' }, 1);
      yield* s.say(`¡${s.name} sabe adónde va! Vamos.`, 1.8);
      l.pull = 3;
      l.to = () => V(s.me.x + Math.sin(s.t * 1.2) * 0.75, s.me.y + 1.5 + Math.sin(s.t * 2.3) * 0.15, s.me.z + Math.cos(s.t * 1.2) * 0.75);
      const b = yield* s.lead(18, 30);
      const c = s.near(b, 1.6);
      yield* s.pet({ want: { sit: true }, look: c.clone().setY(c.y + 2), face: 'curiosa' }, 0.2);
      yield* s.settle(c, { r: 1.5, dist: 4, y: 0.9, lift: 1.1 });
      const fam = [];
      for (let i = 0; i < 9; i++) {
        const q = s.kit.light(c.clone().setY(c.y + 3 + i * 0.25), { size: 0.36 + (i % 3) * 0.07, color: [new THREE.Color(1.9, 1.4, 0.7), new THREE.Color(1.9, 1.05, 0.6), new THREE.Color(1.5, 1.5, 1.2)][i % 3] });
        q.pull = 1.5;
        q.to = () => V(c.x + Math.sin(s.t * 0.9 + i * 0.7) * 1.1, c.y + 1 + 0.45 * Math.sin(s.t * 1.4 + i), c.z + Math.cos(s.t * 0.9 + i * 0.7) * 1.1);
        fam.push(q);
        s.fx.chime(i % 4);
        yield* s.wait(0.18);
      }
      yield* s.pet({ want: { sit: true }, look: c.clone().setY(c.y + 1), face: 'sorpresa' }, 0.8);
      s.feel('asombro', 4);
      yield* s.say('Eran un montón. La estaban buscando.');
      l.pull = 1.8;
      l.to = () => V(c.x + Math.sin(s.t * 0.9 + 6.3) * 1.1, c.y + 1.1, c.z + Math.cos(s.t * 0.9 + 6.3) * 1.1);
      yield* s.wait(1.6);
      // Los rodean a los dos y suben.
      const mid = s.me.clone().add(s.petPos).multiplyScalar(0.5);
      [...fam, l].forEach((q, i) => { q.pull = 2; q.to = () => V(mid.x + Math.sin(s.t * 1.5 + i * 0.63) * 1.7, mid.y + 0.9 + 0.4 * Math.sin(s.t * 2 + i), mid.z + Math.cos(s.t * 1.5 + i * 0.63) * 1.7); });
      yield* s.say('Dan una vuelta alrededor de ustedes. Es su manera de dar las gracias.', 3.8);
      const t0 = s.t;
      [...fam, l].forEach((q, i) => { q.to = () => V(mid.x + Math.sin(s.t * 1.2 + i * 0.63) * (1.7 + (s.t - t0) * 0.2), mid.y + 1 + (s.t - t0) * (1.3 + i * 0.05), mid.z + Math.cos(s.t * 1.2 + i * 0.63) * (1.7 + (s.t - t0) * 0.2)); });
      s.fx.chime(6);
      s.upShot(mid, 3.4);
      s.lookUp(6);
      yield* s.wait(3.4);
      return 'A veces querer es eso: acompañar un ratito.';
    },
  },
  {
    id: 'semilla', ic: '🌱', n: 'La semilla', line: 'Donde escarbó, crece una flor. Sigue ahí cada vez que volvés.',
    * play(s) {
      const a = yield* s.lead(14, 24, { roomy: true });
      const p = s.near(a, 0.75);
      yield* s.pet({ want: { sniff: true }, face: 'busca', at: p }, 0.4);
      yield* s.settle(p);
      yield* s.wait(0.5);
      yield* s.say(`${s.name} encontró algo. Escarba, escarba…`, 0.6);
      s.kit.mound(p, s.winter);
      for (let i = 0; i < 16; i++) { s.fx.dig(); yield* s.pet({ want: { bow: true }, look: p, face: 'busca' }, 0.13); }
      const seed = s.kit.light(p.clone().setY(p.y + 0.16), { size: 0.16 });
      s.fx.chime(1);
      yield* s.pet({ want: { sit: true, tilt: true }, look: s.me, face: 'orgullo' }, 0.7);
      yield* s.say('¡Una semilla! Chiquitita y tibia, como si te hubiera estado esperando.');
      yield* s.ask('🌱', 'Plantarla', p);
      s.meFace(p);
      s.do('pet');
      yield* s.wait(1.1);
      seed.to = p.clone().setY(p.y - 0.05);
      yield* s.wait(0.9);
      seed.bright = 0;
      const f = s.kit.flower(p.clone().setY(p.y + 0.05));
      yield* s.pet({ want: { lie: true }, look: p, face: 'atenta' }, 0.6);
      yield* s.say('Y ahora, esperar. A tu lado, no se hace largo.', 2.6);
      for (let k = 0; k < 1;) { k = Math.min(1, k + s.dt / 5.2); f.grow = k; if (Math.floor(k * 9) !== Math.floor((k - s.dt / 5.2) * 9)) s.fx.chime(Math.floor(k * 6)); yield; }
      s.fx.petals(p.clone().setY(p.y + 0.6));
      s.fx.sparkle(p.clone().setY(p.y + 0.6));
      yield* s.pet({ want: { sit: true }, look: p.clone().setY(p.y + 0.6), face: 'sorpresa' }, 0.6);
      s.feel('asombro', 3.5);
      yield* s.say(s.winter ? 'Un cempasúchil, en plena nieve.' : 'Un cempasúchil, abierto como un sol.', 3);
      f.keep();
      s.fx.plant({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), n: s.name, at: Date.now() }, f);
      return `Donde escarbó ${s.name}, ahora hay una flor. Va a estar acá cada vez que vuelvas.`;
    },
  },
  {
    id: 'rincon', ic: '🌌', n: 'Su rincón favorito', line: 'Un tronquito, el cielo y nada que decir.',
    * play(s) {
      const a = yield* s.lead(18, 30, { roomy: true });
      const h = s.openView(a);
      const f = V(Math.sin(h), 0, Math.cos(h));
      const side = V(f.z, 0, -f.x);
      const seat = a.clone();
      s.kit.log(seat, h);
      const far = a.clone().addScaledVector(f, 14).setY(a.y + 7);
      const spot = a.clone().addScaledVector(side, 0.95).addScaledVector(f, 0.05);
      yield* s.pet({ goal: { x: spot.x, z: spot.z, speed: 1.6, stop: 0.12, face: far }, look: s.me, face: 'ternura' }, 2.2);
      yield* s.pet({ goal: { x: spot.x, z: spot.z, stop: 0.5, face: far }, want: { sit: true }, look: s.me, face: 'ternura' }, 0.5);
      yield* s.say(`Este es el rincón favorito de ${s.name}. Hoy te lo quiere mostrar.`);
      yield* s.ask('🌿', 'Sentarte a su lado', seat, 2.6);
      s.sit(seat, h);
      s.gaze(far);
      yield* s.pet({ goal: { x: spot.x, z: spot.z, stop: 0.5, face: far }, want: { sit: true }, look: far, face: 'calma' }, 0.1);
      // La cámara, atrás de los dos, bajita: se ve lo que miran.
      const mid = seat.clone().addScaledVector(side, 0.45);
      s.shot(mid.clone().addScaledVector(f, -3.6).setY(seat.y + 1.15), mid.clone().addScaledVector(f, 6).setY(seat.y + 2.3), 2.4);
      yield* s.wait(3);
      yield* s.say('No hace falta decir nada.', 3.6);
      const star = s.kit.light(far.clone().addScaledVector(side, -16).setY(a.y + 15), { size: 1.1, color: new THREE.Color(1.6, 1.7, 2.1) });
      star.wob = 0;
      star.pull = 1.15;
      star.to = far.clone().addScaledVector(side, 18).setY(a.y + 6.5);
      for (let k = 0; k < 1.9; k += s.dt) { s.fx.trail(star.pos); yield; }
      star.bright = 0;
      s.fx.chime(5);
      s.feel('asombro', 2.4);
      yield* s.pet({ goal: { x: spot.x, z: spot.z, stop: 0.5, face: far }, want: { sit: true, tilt: true }, look: s.me, face: 'ternura' }, 0.4);
      yield* s.say('¿La viste? Pedí algo, bajito.', 3.6);
      s.gaze(null);
      s.feel('gusto', 5);
      yield* s.say(`${s.name} se arrima un poquito más.`, 3);
      yield* s.ask('🤍', 'Seguir caminando', null);
      s.stand();
      return 'Cuando extrañes, volvé: te guarda el lugar.';
    },
  },
  {
    id: 'monarca', ic: '🦋', n: 'La monarca que tenía frío', line: 'Le dieron calor y siguió viaje.',
    * play(s) {
      const a = yield* s.lead(15, 25);
      const p = s.near(a, 0.85);
      const m = s.kit.monarch(p.clone().setY(p.y + 0.07));
      yield* s.pet({ want: { sniff: true }, face: 'curiosa', at: m.pos }, 0.4);
      yield* s.settle(p, { r: 0.95, dist: 0, lift: 0.8 });
      yield* s.wait(0.6);
      yield* s.say(s.winter ? 'Una monarca, quietita sobre la nieve. Tiene frío.' : 'Una monarca, quietita en el pasto. Está cansada.');
      yield* s.pet({ want: { lie: true }, look: m.pos, face: 'ternura' }, 0.6);
      yield* s.say(`${s.name} le sopla calorcito con la nariz.`, 2.6);
      m.open = 0.35;
      yield* s.ask('🤲', 'Darle calor con las manos', m.pos);
      s.meFace(m.pos);
      s.do('offer');
      m.pull = 2;
      m.to = () => s.hands(-0.12);
      yield* s.wait(1.6);
      m.open = 0.7;
      yield* s.say('Abre las alas. Las cierra. Las vuelve a abrir.', 2.8);
      m.open = 1;
      m.fly = 1;
      m.pull = 2.6;
      s.fx.chime(2);
      s.feel('asombro', 4);
      const t0 = s.t;
      m.to = () => { const q = s.t - t0; return V(s.me.x + Math.sin(q * 1.9) * 1.25, s.me.y + 1.35 + 0.3 * Math.sin(q * 2.7), s.me.z + Math.cos(q * 1.9) * 1.25); };
      yield* s.pet({ want: { sit: true }, look: m.pos, face: 'sorpresa' }, 2.8);
      // Se le para en la nariz.
      m.pull = 5;
      m.to = () => s.nose();
      yield* s.pet({ want: { sit: true }, look: s.me, face: 'curiosa' }, 1.1);
      m.fly = 0;
      m.pull = 16;
      m.yaw = s.petHeading;
      s.closeUp();
      yield* s.say(`¡Se le paró en la nariz! ${s.name} no respira.`, 3.4);
      m.fly = 1;
      m.pull = 1.6;
      const from = m.pos.clone();
      const t1 = s.t;
      m.to = () => { const q = s.t - t1; return V(from.x + Math.sin(q * 1.3) * (0.6 + q * 0.3), from.y + q * 0.95, from.z + Math.cos(q * 1.3) * (0.6 + q * 0.3)); };
      s.fx.sneeze();
      s.upShot(from.clone().setY(from.y - 0.4), 2.6);
      yield* s.pet({ want: { sit: true }, look: m.pos, face: 'alegria' }, 1.2);
      s.lookUp(5);
      yield* s.say('Dicen que las monarcas son las almas que vuelven de visita.', 3.8);
      return 'Esta pasó a saludar.';
    },
  },
];

// Cuál toca: primero las que todavía no vivieron; después, la que hace más que no pasa.
export function pickStory(done = {}, last = null, rnd = Math.random) {
  const fresh = STORIES.filter((s) => !done[s.id]);
  if (fresh.length) return fresh[Math.floor(rnd() * fresh.length)];
  return [...STORIES].filter((s) => s.id !== last).sort((a, b) => (done[a.id].at || 0) - (done[b.id].at || 0))[0];
}

// ---------- el que las cuenta ----------
// h: todo lo que la historia necesita del jardín (ver openStories en main.js).
export function createStories(h) {
  const { scene, spirits, controls, me } = h;
  const kit = makeKit(scene, h.ground);
  let run = null; // { story, it }
  let action = null; // el botón que está esperando
  let t = 0;
  let dt = 0;
  let cue = null;
  let gazeAt = null;
  let caption = null;
  const P = () => controls.player;
  const pet = () => spirits.companion;
  const setCue = (c) => { cue = c; spirits.direct(c); };

  // Un lugar tranquilo a esa distancia, con lugar alrededor y camino para llegar.
  function place(min, max, { roomy = false } = {}) {
    const o = P().pos;
    let best = null;
    for (let i = 0; i < 46; i++) {
      const a = P().heading + (Math.random() - 0.5) * (1.6 + i * 0.16);
      const r = min + Math.random() * (max - min);
      const x = o.x + Math.sin(a) * r;
      const z = o.z + Math.cos(a) * r;
      if (!h.quiet(x, z, roomy ? 2.2 : 1.3)) continue;
      const path = route({ x: o.x, z: o.z }, { x, z }, (px, pz) => !h.walkable(px, pz));
      if (!path) continue;
      let len = 0;
      for (let k = 1; k < path.length; k++) len += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z);
      if (len < max * 1.7) return { path, p: V(x, h.ground(x, z), z) };
      if (!best || len < best.len) best = { len, path, p: V(x, h.ground(x, z), z) };
    }
    return best;
  }

  const s = {
    kit,
    get t() { return t; },
    get dt() { return dt; },
    get me() { return P().pos; },
    get petPos() { return pet().pos; },
    get petHeading() { return pet().heading; },
    get name() { return h.name(); },
    get winter() { return h.winter; },
    fx: h.fx,
    * wait(sec) { for (let q = 0; q < sec; q += dt) yield; },
    // El texto queda lo que se tarda en leerlo.
    * say(text, sec = 1.2 + text.length * 0.052) { caption = text; h.caption(text); yield* s.wait(sec); },
    do: (what) => me[what]?.(),
    feel: (n, sec) => me.feel(n, sec),
    gaze(v) { gazeAt = v; },
    lookUp(sec) { gazeAt = V(P().pos.x + Math.sin(P().heading) * 5, P().pos.y + 6, P().pos.z + Math.cos(P().heading) * 5); me.feel('asombro', sec); setTimeout(() => { gazeAt = null; }, sec * 1000); },
    meFace(v) { P().heading = Math.atan2(v.x - P().pos.x, v.z - P().pos.z); },
    hands(dy = 0) { return V(P().pos.x + Math.sin(P().heading) * 0.42, P().pos.y + 0.92 + dy, P().pos.z + Math.cos(P().heading) * 0.42); },
    nose() { return pet().pet.mouthWorld(V()).add(V(0, 0.07 * pet().s, 0)); },
    near(a, d) {
      // Al lado de donde llegó tu mascota, del lado de donde venís vos no: así no queda en el medio.
      const o = P().pos;
      const base = Math.atan2(a.x - o.x, a.z - o.z);
      for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
        const x = a.x + Math.sin(base + off) * d;
        const z = a.z + Math.cos(base + off) * d;
        if (h.walkable(x, z)) return V(x, h.ground(x, z), z);
      }
      return a.clone();
    },
    // Para dónde se ve más lejos (sin árboles ni casas en el medio).
    openView(a) {
      let best = 0;
      let bd = -1;
      for (let i = 0; i < 16; i++) {
        const q = (i / 16) * TAU;
        let d = 0;
        while (d < 54 && !controls.blocked(a.x + Math.sin(q) * d, a.z + Math.cos(q) * d, 0.5)) d += d < 20 ? 1.2 : 1.6;
        d += h.skyBias(q);
        if (d > bd) { bd = d; best = q; }
      }
      return best;
    },
    * pet(c, sec) {
      const goal = c.goal || { x: pet().pos.x, z: pet().pos.z, stop: 1.5, face: c.at || c.look || P().pos };
      setCue({ ...c, goal, look: c.look ?? c.at });
      yield* s.wait(sec);
    },
    // Va adelante hasta un lugar nuevo; si te quedás atrás, para, te mira y te llama. Devuelve dónde llegaron.
    * lead(min, max, opt) {
      const to = place(min, max, opt);
      if (!to) throw new Error('sin lugar');
      const { path, p } = to;
      h.stand();
      let i = 0;
      let waiting = false;
      let callT = 0;
      let trailT = 0;
      let stuck = 0;
      const was = V().copy(pet().pos);
      h.caption(caption = `Seguí a ${s.name}.`);
      let capT = 3.4;
      for (;;) {
        const a = pet();
        const d = Math.hypot(a.pos.x - P().pos.x, a.pos.z - P().pos.z);
        while (i < path.length - 1 && Math.hypot(path[i].x - a.pos.x, path[i].z - a.pos.z) < 0.9) i++;
        const q = path[i];
        const end = i === path.length - 1 && Math.hypot(q.x - a.pos.x, q.z - a.pos.z) < 0.55;
        if ((capT -= dt) < 0 && caption) h.caption(caption = null);
        if (end && d < 3.6) break;
        if (end) waiting = true;
        else waiting = waiting ? d > 4.4 : d > 7.5;
        if (waiting) {
          callT -= dt;
          if (callT < 0) { callT = 5; h.fx.voice(); }
          setCue({ goal: { x: a.pos.x, z: a.pos.z, stop: 2, face: P().pos }, want: callT > 3.6 ? { bow: true } : { sit: true }, look: V(P().pos.x, P().pos.y + 1.1, P().pos.z), excite: 1, face: 'alegria' });
          stuck = 0;
        } else {
          const speed = clamp(P().speed + (3.6 - d) * 1.2, 1.3, 5.2) * Math.max(0.9, a.s);
          setCue({ goal: { x: q.x, z: q.z, speed, stop: i === path.length - 1 ? 0.25 : 0.05 }, excite: 1, face: 'atenta' });
          stuck = a.pos.distanceTo(was) < 0.25 * dt ? stuck + dt : 0;
          if (stuck > 2.5) { a.pos.set(q.x, h.ground(q.x, q.z), q.z); stuck = 0; }
        }
        was.copy(a.pos);
        // El caminito: flores de luz un poco más adelante, por donde van a ir.
        trailT -= dt;
        if (trailT < 0) {
          trailT = 0.34;
          let left = 0.8 + ((t * 2.4) % 6);
          let from = a.pos;
          for (let k = i; k < path.length; k++) {
            const seg = Math.hypot(path[k].x - from.x, path[k].z - from.z);
            if (left < seg) { const w = left / seg; h.fx.petal(from.x + (path[k].x - from.x) * w, from.z + (path[k].z - from.z) * w); break; }
            left -= seg;
            from = path[k];
          }
        }
        yield;
      }
      return p;
    },
    // Espera a que toques el botón. `at`: hay que estar cerca.
    * ask(ic, lbl, at, max = 3.4) {
      let hit = false;
      action = { kind: 'story', ic, lbl, key: `st:${lbl}`, at: at ? V().copy(at) : null, max, run: () => { hit = true; } };
      while (!hit) {
        if (caption && !action) h.caption(caption = null);
        yield;
      }
      action = null;
      h.caption(caption = null);
    },
    // La escena: tu personaje se acomoda cerca de `p`, en ronda con tu mascota, y la cámara los muestra a los dos de frente
    // con la cosita en el medio. Si caminás, la cámara vuelve a seguirte.
    * settle(p, opt = {}) {
      const a = pet();
      const th = Math.atan2(a.pos.x - p.x, a.pos.z - p.z);
      const now = Math.atan2(P().pos.x - p.x, P().pos.z - p.z);
      const r = opt.r ?? 1.05;
      const side = Math.sin(now - th) >= 0 ? 1 : -1;
      let to = null;
      for (const off of [1.35 * side, -1.35 * side, 1.9 * side, -1.9 * side]) {
        const x = p.x + Math.sin(th + off) * r;
        const z = p.z + Math.cos(th + off) * r;
        if (h.walkable(x, z)) { to = V(x, 0, z); break; }
      }
      if (to) {
        controls.walkTo(to);
        controls.marker.visible = false;
        for (let q = 0; q < 3.2 && Math.hypot(P().pos.x - to.x, P().pos.z - to.z) > 0.3; q += dt) yield;
        controls.stop();
      }
      s.meFace(p);
      s.frame(p, opt);
      yield* s.wait(0.5);
    },
    frame(p, { dist = 0, y = 0.74, lift = 0.82 } = {}) {
      const a = pet();
      const u = V(P().pos.x - p.x, 0, P().pos.z - p.z).normalize();
      const w = V(a.pos.x - p.x, 0, a.pos.z - p.z).normalize();
      const d = u.clone().add(w);
      if (d.lengthSq() < 0.05) d.set(u.z, 0, -u.x);
      d.normalize();
      const base = Math.atan2(-d.x, -d.z);
      const far = dist || (h.portrait() ? 2.7 : 2.25);
      const look = V(p.x + d.x * 0.62, p.y + y, p.z + d.z * 0.62);
      for (const off of [0.28, -0.28, 0.62, -0.62, 1, -1]) {
        const at = V(p.x + Math.sin(base + off) * far, p.y + lift, p.z + Math.cos(base + off) * far);
        let free = true;
        for (let k = 0.45; free && k <= 1.001; k += 0.11) free = !controls.blocked(p.x + (at.x - p.x) * k, p.z + (at.z - p.z) * k, 0.18);
        if (!free) continue;
        // El cuerpo un poquito abierto hacia la cámara, así se le ve la cara.
        const f = V(p.x - P().pos.x, 0, p.z - P().pos.z).normalize();
        const c = V(at.x - P().pos.x, 0, at.z - P().pos.z).normalize();
        f.lerp(c, 0.42);
        P().heading = Math.atan2(f.x, f.z);
        h.shot(at, look, 1.3);
        return;
      }
    },
    // Desde abajo, mirando cómo sube algo hacia el cielo.
    upShot(p, high = 3) {
      const o = P().pos;
      const mid = o.clone().add(pet().pos).multiplyScalar(0.5);
      const u = V(mid.x - p.x, 0, mid.z - p.z);
      if (u.lengthSq() < 0.01) u.set(Math.sin(P().heading + Math.PI), 0, Math.cos(P().heading + Math.PI));
      u.normalize();
      for (const off of [0, 0.5, -0.5, 1, -1]) {
        const a = Math.atan2(u.x, u.z) + off;
        const at = V(mid.x + Math.sin(a) * 3.3, mid.y + 0.6, mid.z + Math.cos(a) * 3.3);
        if (controls.blocked(at.x, at.z, 0.2)) continue;
        h.shot(at, V(p.x, p.y + high, p.z), 1.6);
        return;
      }
    },
    * light(c) {
      s.meFace(c.pos);
      me.offer();
      yield* s.wait(0.55);
      c.lit = 1;
      h.fx.chime(0);
      h.fx.sparkle(c.pos.clone().setY(c.pos.y + 0.35));
      yield* s.pet({ want: { sit: true }, look: c.pos, face: 'ternura' }, 1.4);
    },
    sit: h.sit,
    stand: h.stand,
    shot: h.shot,
    closeUp: h.closeUp,
  };

  function* tell(story) {
    h.title(story);
    yield* s.wait(1.6);
    const last = yield* story.play(s);
    // El cierre: se abrazan, y queda guardado.
    s.gaze(null);
    const c = pet();
    s.meFace(c.pos);
    setCue(null);
    spirits.cuddle(c);
    me.pet();
    me.feel('ternura', 5);
    h.closeUp();
    h.fx.heart();
    yield* s.say(last, 4.6);
    h.done(story);
  }
  function stop(why = null) {
    if (!run) return;
    const { story } = run;
    run = null;
    action = null;
    gazeAt = null;
    caption = null;
    cue = null;
    spirits.direct(null);
    h.stand();
    h.caption(null);
    kit.clear();
    h.ended(story, why);
  }
  return {
    get on() { return !!run; },
    get id() { return run?.story.id || null; },
    get gaze() { return gazeAt; },
    get props() { return kit.size; },
    // El botón de acción de la historia (null: ninguno; `far`: todavía estás lejos).
    get action() { return action && (!action.at || Math.hypot(action.at.x - P().pos.x, action.at.z - P().pos.z) < action.max) ? action : null; },
    get waiting() { return action; },
    start(story) {
      if (run || !pet()) return false;
      run = { story, it: tell(story) };
      return true;
    },
    stop,
    update(d) {
      if (run && h.paused()) { kit.update(0, t); return; }
      dt = Math.min(d, 0.1);
      t += dt;
      kit.update(dt, t);
      if (!run) return;
      const a = pet();
      const why = !a ? 'sin' : h.interrupted() || (Math.hypot(a.pos.x - P().pos.x, a.pos.z - P().pos.z) > 55 ? 'lejos' : null);
      if (why) return void stop(why);
      if (cue && a.state !== 'led') spirits.direct(cue); // si algo lo distrajo, vuelve al guion
      try {
        if (run.it.next().done) stop();
      } catch (e) {
        if (e.message !== 'sin lugar') console.error(e);
        stop('sin lugar');
      }
    },
  };
}
