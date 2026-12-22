// El reno que se mueve de verdad: las piezas horneadas (tronco, cabeza y patas de src/modelos/navidad.bin) se unen en UNA
// malla con huesos. Se le doblan las rodillas y los corvejones, el lomo se arquea al galopar, la cabeza llega tarde, las
// orejas escuchan y la cola se sacude. Un dibujo por reno (antes eran siete piezas rígidas).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Spring } from './spring.js';

const TAU = Math.PI * 2;
const c01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const cl = (x, m) => Math.max(-m, Math.min(m, x));

// Marchas. Patas en este orden: delantera izq., delantera der., trasera izq., trasera der.
// duty: cuánto del ciclo está apoyada; A: apertura; B: cuánto se dobla en el aire.
const GAITS = {
  walk: { off: [0.25, 0.75, 0.0, 0.5], duty: 0.64, A: 0.3, B: 0.95, cycle: 1.25 },
  trot: { off: [0.0, 0.5, 0.5, 0.0], duty: 0.48, A: 0.46, B: 1.2, cycle: 1.9 },
  gallop: { off: [0.14, 0.0, 0.62, 0.5], duty: 0.34, A: 0.74, B: 1.65, cycle: 3.4 },
};
// Cuánto de cada marcha hay a esa velocidad y cuántos metros avanza un ciclo.
export function gaitMix(speed, out = {}) {
  out.gallop = sm(3.6, 5.6, speed);
  out.trot = sm(1.2, 2.0, speed) * (1 - out.gallop);
  out.walk = Math.max(0, 1 - out.trot - out.gallop);
  out.cycle = out.walk * GAITS.walk.cycle + out.trot * GAITS.trot.cycle + out.gallop * GAITS.gallop.cycle;
  return out;
}
// ¿Está apoyada la pata `i` en esta parte del paso?
export function planted(i, phase, mix) {
  const g = mix.gallop > 0.5 ? GAITS.gallop : mix.trot > 0.5 ? GAITS.trot : GAITS.walk;
  return (((phase + g.off[i]) % 1) + 1) % 1 < g.duty;
}
// La manada (wonders.js) dibuja todas las patas juntas (InstancedMesh): ahí la rodilla y la pezuña se doblan en el
// shader, con `aBend` = [rodilla, pezuña] por pata. Se pasa el material y vuelve la copia que sabe doblarse.
export function bendingLeg(mat, k) {
  const m = mat.clone();
  m.userData.noSnow = true;
  const K = KNEE[k].toFixed(3);
  const F = (KNEE[k] + HOOF[k]).toFixed(3);
  const kz = k === 'f' ? '0.05' : '-0.15';
  const fz = k === 'f' ? '0.06' : '-0.07';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aBend;
vec2 giraYZ(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float bK = aBend.x * smoothstep(-${K} + 0.08, -${K} - 0.08, position.y);
float bH = aBend.y * smoothstep(-${F} + 0.05, -${F} - 0.04, position.y);
objectNormal.yz = giraYZ(objectNormal.yz, bK + bH);`.replace(/smoothstep\((-[\d.]+ \+ [\d.]+), (-[\d.]+ - [\d.]+), position\.y\)/g, '(1.0 - smoothstep($2, $1, position.y))'))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.yz = giraYZ(transformed.yz - vec2(-${F}, ${fz}), bH) + vec2(-${F}, ${fz});
transformed.yz = giraYZ(transformed.yz - vec2(-${K}, ${kz}), bK) + vec2(-${K}, ${kz});`);
  };
  m.customProgramCacheKey = () => `pata-${k}`;
  return m;
}
// Una pata: `out` = [cadera, rodilla, pezuña] en radianes. En las de atrás el corvejón se cierra para adelante.
export function legPose(out, i, phase, mix, amp) {
  let u = 0;
  let l = 0;
  let h = 0;
  for (const n in GAITS) {
    const w = mix[n];
    if (!(w > 0.001)) continue;
    const g = GAITS[n];
    const p = (((phase + g.off[i]) % 1) + 1) % 1;
    let sw;
    let bend = 0;
    if (p < g.duty) sw = 1 - 2 * (p / g.duty); else {
      const k = (p - g.duty) / (1 - g.duty);
      sw = -1 + 2 * k * k * (3 - 2 * k);
      bend = Math.sin(Math.PI * Math.pow(k, 0.85));
    }
    const front = i < 2;
    u += w * (-g.A * sw * (front ? 1 : 0.95) - (front ? 0.55 : 0.12) * bend * g.A);
    l += w * bend * g.B * (front ? 1 : -0.6);
    h += w * (bend * g.B * (front ? 0.5 : 0.75) - (p < g.duty ? 0.16 * Math.sin(Math.PI * (p / g.duty)) : 0));
  }
  out[0] = u * amp;
  out[1] = l * amp;
  out[2] = h * amp;
  return out;
}
const KNEE = { f: 0.45, b: 0.5 }; // de la cadera a la rodilla (o al corvejón)
const HOOF = { f: 0.4, b: 0.42 }; // de ahí a la cuartilla

const cache = new WeakMap(); // piezas → malla unida (la comparten todos los renos)
function deerGeometry(kit, hips) {
  if (cache.has(kit)) return cache.get(kit);
  // Huesos: 0 base, 1 grupa, 2 pecho, 3 cuello, 4 cabeza, 5 oreja izq., 6 oreja der., 7 cola, 8+ patas (3 cada una).
  const bind = (src, tx, ty, tz, f) => {
    const g = src.clone();
    g.userData = {};
    const p = g.attributes.position;
    const si = new Uint8Array(p.count * 4);
    const sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const [a, b, k] = f(p.getX(i), p.getY(i), p.getZ(i));
      si[i * 4] = a; si[i * 4 + 1] = b;
      sw[i * 4] = 1 - k; sw[i * 4 + 1] = k;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return g.translate(tx, ty, tz);
  };
  const parts = [
    bind(kit.reindeer_trunk, 0, 0, 0, (x, y, z) => (z < -0.62 && y > 0.98 ? [1, 7, sm(-0.64, -0.74, z)] : [1, 2, sm(-0.3, 0.3, z)])),
    bind(kit.reindeer_head, 0, 0, 0, (x, y, z) => (y > 1.64 && y < 1.95 && Math.abs(x) > 0.095 && z < 1.0 ? [4, x > 0 ? 6 : 5, sm(0.095, 0.15, Math.abs(x))] : [3, 4, sm(1.4, 1.68, y)])),
  ];
  for (let i = 0; i < 4; i++) {
    const k = i < 2 ? 'f' : 'b';
    const sd = i % 2 ? 1 : -1;
    const b = 8 + i * 3;
    const K = KNEE[k];
    const F = K + HOOF[k];
    parts.push(bind(k === 'f' ? kit.reindeer_leg_f : kit.reindeer_leg_b, sd * hips[k][0], hips[k][1], hips[k][2],
      (x, y) => (y > -K - 0.16 ? [b, b + 1, sm(-K + 0.08, -K - 0.08, y)] : [b + 1, b + 2, sm(-F + 0.05, -F - 0.04, y)])));
  }
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  cache.set(kit, geo);
  return geo;
}

const mats = new WeakMap();
export function createDeer({ kit, mat, hips, pivot, seed = Math.random() }) {
  // El material con huesos es otro programa: una copia, así el de los renos echados no se rearma en cada cuadro.
  if (!mats.has(mat)) { const m = mat.clone(); m.userData.noSnow = true; mats.set(mat, m); }
  const g = new THREE.Group();
  const bones = [];
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); bones.push(b); return b; };
  const root = bone(g, 0, 0, 0);
  const rear = bone(root, 0, 1.06, -0.42);
  const chest = bone(rear, 0, 0.04, 0.5);
  const neck = bone(chest, pivot.x, pivot.y - 1.1, pivot.z - 0.08);
  const head = bone(neck, 0, 0.36, 0.22);
  const earL = bone(head, -0.1, 0.12, 0.02);
  const earR = bone(head, 0.1, 0.12, 0.02);
  const tail = bone(rear, 0, 0.14, -0.24);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const k = i < 2 ? 'f' : 'b';
    const h = hips[k];
    const from = i < 2 ? chest : rear;
    const at = i < 2 ? [0, 1.1, 0.08] : [0, 1.06, -0.42];
    const up = bone(from, (i % 2 ? 1 : -1) * h[0], h[1] - at[1], h[2] - at[2]);
    const lo = bone(up, 0, -KNEE[k], k === 'f' ? 0.05 : -0.15);
    const hoof = bone(lo, 0, -HOOF[k], k === 'f' ? 0.01 : 0.08);
    legs.push({ up, lo, hoof, front: i < 2, side: i % 2 ? 1 : -1, h, on: true });
  }
  g.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(deerGeometry(kit, hips), mats.get(mat));
  g.add(mesh);
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0.1), 1.7);
  mesh.userData.noSnow = true;
  // Para tocarlo alcanza una cajita (probar contra la malla con huesos es caro).
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 1.6).translate(0, 0.95, 0.05), new THREE.MeshBasicMaterial({ visible: false }));
  g.add(hit);

  const S = {
    yaw: new Spring(26, 8.5), nod: new Spring(24, 8), bend: new Spring(30, 9), heave: new Spring(60, 9), skullX: new Spring(70, 9), skullY: new Spring(60, 9),
    eL: new Spring(120, 13), eR: new Spring(120, 13), tail: new Spring(150, 9), low: new Spring(180, 16),
  };
  const mix = {};
  const o = [0, 0, 0];
  const pose = [0, 1, 2, 3].map(() => [0, 0, 0]);
  let t = seed * 20;
  let phase = seed;
  let was = 0;
  let acc = 0;
  let earT = 1;
  let eL = 0;
  let eR = 0;
  let tailT = 2;
  let pawT = 4 + seed * 9;
  let paw = -1;
  let restT = 3;
  let rest = 0; // la pata de atrás que descansa
  let restK = 0;
  return {
    g, mesh, hit, neck, legs,
    onStep: null, // (pata) => …: la pezuña se apoya
    get phase() { return phase; },
    // speed: m/s; turn: rad/s; fly: 0..1 galopa en el aire (el trineo); look/nod: adónde mira; graze: 0..1; shake: sacudón
    update(dt, { speed = 0, turn = 0, fly = 0, look = 0, nod = 0, graze = 0, shake = 0 } = {}) {
      dt = Math.min(dt, 0.1);
      t += dt;
      const v = Math.max(speed, fly * 8.5);
      gaitMix(v, mix);
      const amp = sm(0.03, 0.45, v);
      phase = (phase + (v * dt) / mix.cycle) % 1;
      acc += (cl((speed - was) / Math.max(dt, 1e-3), 12) - acc) * Math.min(1, dt * 10);
      was = speed;
      const still = 1 - amp;
      const G = mix.gallop * amp;
      const sn = Math.sin(TAU * phase);
      const cs = Math.cos(TAU * phase);

      for (let i = 0; i < 4; i++) {
        legPose(o, i, phase, mix, amp);
        const q = pose[i];
        q[0] = o[0]; q[1] = o[1]; q[2] = o[2];
        // Volando: las manos más adelante y las de atrás más estiradas, como un salto que no termina.
        if (fly > 0.01) { q[0] += (i < 2 ? -0.28 : 0.26) * fly; q[1] += (i < 2 ? 0.25 : -0.12) * fly; }
      }
      // Quieto: descansa una pata de atrás y a veces escarba la nieve con la mano.
      restT -= dt;
      if (restT < 0) { restT = 5 + Math.random() * 8; rest = rest ? 0 : 2 + Math.floor(Math.random() * 2); }
      restK += ((rest && still > 0.95 ? 1 : 0) - restK) * Math.min(1, dt * 2.5);
      if (restK > 0.01 && rest) { const q = pose[rest]; q[0] -= 0.16 * restK; q[1] -= 0.34 * restK; q[2] += 0.75 * restK; }
      pawT -= dt;
      if (pawT < 0) { pawT = 9 + Math.random() * 14; if (still > 0.95 && !fly) paw = 0; }
      if (paw >= 0) {
        paw += dt;
        const e = sm(0, 0.3, paw) * (1 - sm(1.7, 2.1, paw)) * still;
        const w = Math.sin(paw * 7.5);
        const q = pose[0];
        q[0] = lerp(q[0], -0.42 + w * 0.34, e); q[1] = lerp(q[1], 0.75 + w * 0.4, e); q[2] = lerp(q[2], 0.4, e);
        if (paw > 2.1) paw = -1;
      }

      // La altura sale de las patas: la que apoya queda en el piso (volando no hay piso).
      const tall = (q, k) => KNEE[k] * Math.cos(q[0]) + HOOF[k] * Math.cos(q[0] + q[1]) + 0.1;
      const F = Math.max(tall(pose[0], 'f'), tall(pose[1], 'f')) - (KNEE.f + HOOF.f + 0.1);
      const B = Math.max(tall(pose[2], 'b'), tall(pose[3], 'b')) - (KNEE.b + HOOF.b + 0.1);
      const air = mix.trot * amp * 0.03 * Math.abs(cs) + G * 0.09 * Math.max(0, sn);
      const heave = S.heave.to(cl(acc * -0.02, 0.12), dt);
      const low = S.low.to(0, dt, Math.abs(cl(acc, 8)) * -0.0016);
      const foot = (1 - fly) * (1 - G * 0.75);
      root.position.y = ((F * 0.44 + B * 0.38) / 0.82) * foot + air + low + 0.05 * fly * sn;
      root.rotation.x = cl((B - F) / 0.82, 0.12) * foot + heave + G * 0.075 * cs;
      root.rotation.z = cl(-turn * v * 0.018, 0.14);
      // El lomo se cierra y se abre con el galope, y se curva en las vueltas.
      const bend = S.bend.to(cl(turn * 0.22, 0.3), dt);
      const br = Math.sin(t * 1.7);
      rear.rotation.set(G * 0.1 * Math.sin(TAU * phase + 0.8), -bend * 0.4, 0.03 * sn * mix.walk * amp + 0.035 * restK * (rest === 2 ? 1 : -1));
      chest.rotation.set(-G * 0.17 * Math.sin(TAU * phase + 0.8) + S.nod.x * 0.09, bend, -0.02 * sn * mix.walk * amp);
      chest.scale.set(1 + br * 0.008, 1 + br * 0.008, 1);

      // Cuello: acompaña el paso, mira con calma; la cabeza llega un poquito después.
      const go = Math.sin(TAU * phase * 2 + 0.6) * (0.05 * mix.walk + 0.03 * mix.trot) * amp + G * 0.12 * Math.sin(TAU * phase - 0.5);
      const chew = graze > 0.5 ? Math.sin(t * 5.2) * 0.035 : 0;
      const ny = S.yaw.to(look * 0.62 + cl(turn * 0.25, 0.35), dt);
      const nx = S.nod.to(nod + graze * 1.62 - 0.22 * Math.max(G, fly), dt);
      const jolt = shake > 0 ? Math.sin(shake * 38) * Math.min(1, shake * 1.6) : 0;
      neck.rotation.set(nx + go - rear.rotation.x * 0.6 - heave * 0.6, ny + jolt * 0.16, jolt * 0.2);
      head.rotation.set(S.skullX.to(-nx * 0.22 - go * 0.9 + graze * 0.62 - S.nod.v * 0.06, dt) + chew, S.skullY.to(look * 0.38 - S.yaw.v * 0.05, dt) + jolt * 0.4, jolt * 0.55 - ny * 0.1);

      // Orejas: cada una por su lado, escuchando; con el viento se van para atrás.
      earT -= dt;
      if (earT < 0) { earT = 0.6 + Math.random() * 2.6; eL = (Math.random() - 0.5) * 0.9; eR = Math.random() < 0.4 ? eL : (Math.random() - 0.5) * 0.9; if (Math.random() < 0.3) S.eL.v += 9; if (Math.random() < 0.3) S.eR.v -= 9; }
      const back = 0.55 * Math.max(G, fly);
      earL.rotation.set(0, S.eL.to(eL * (1 - back) - back, dt) + jolt * 0.5, -0.12 * back);
      earR.rotation.set(0, S.eR.to(eR * (1 - back) + back, dt) + jolt * 0.5, 0.12 * back);
      tailT -= dt;
      if (tailT < -0.6) tailT = 1.5 + Math.random() * 5;
      const wag = tailT < 0 ? Math.sin(t * 26) * 0.5 : 0;
      tail.rotation.set(-0.35 * Math.max(G, fly) - 0.25 * amp, S.tail.to(wag, dt), 0);

      for (let i = 0; i < 4; i++) {
        const l = legs[i];
        const q = pose[i];
        // El lomo se inclina pero las patas siguen a plomo.
        l.up.rotation.x = q[0] - (rear.rotation.x + (l.front ? chest.rotation.x : 0)) * 0.7;
        l.up.rotation.z = -root.rotation.z - rear.rotation.z * 0.8;
        l.lo.rotation.x = q[1];
        l.hoof.rotation.x = q[2];
        const on = planted(i, phase, mix);
        if (on && !l.on && amp > 0.4 && fly < 0.1) this.onStep?.(l);
        l.on = on;
      }
    },
  };
}
