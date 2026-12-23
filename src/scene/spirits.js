// Los espíritus que juegan en el Prado y el que te acompaña cuando lo sacás a pasear.
// Cada espíritu tiene un "cerebro" con estados (pasear, zoomies, perseguir, invitar a jugar con una
// reverencia, luchar parados en dos patas, rodar, descansar, ir a buscar la pelota, llevarla, devolverla)
// y un animador (petRig.js) que convierte velocidad y ganas en movimiento.
import * as THREE from 'three';
import { createPet, lookFor } from './petRig.js';
import { glowTexture, bubbleTexture } from './textures.js';
import { createLeash } from './leash.js';
import { DAY_U } from './daylight.js';
import { HALL_CENTER, HALL_RADIUS, ROOM_R, GARDEN_RADIUS, MEADOW, MEADOW_R, BRIDGE, PLAZA, PATH_HALF, creekZ, onBridge, inWater, inWet, groundY, onIce, waterY, wadeDepth, NAP_SPOT } from './world.js';
import { SLOTS_PER_FLOOR } from './hall.js';
import { FEATURED, FRIENDS } from '../../server/seed.js';

export { MEADOW, MEADOW_R };

const R = Math.random;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pickW = (opts) => {
  let sum = 0;
  for (const [, w] of opts) sum += Math.max(0, w);
  let x = R() * sum;
  for (const [v, w] of opts) { x -= Math.max(0, w); if (x <= 0) return v; }
  return opts[0][0];
};

let pawTex;
function pawGlowTexture() {
  if (pawTex) return pawTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.shadowColor = '#fff';
  g.shadowBlur = 4;
  const blob = (x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
  blob(32, 41, 12, 10);
  blob(16, 26, 5, 6.5, -0.3);
  blob(48, 26, 5, 6.5, 0.3);
  blob(24, 16, 5, 6.5, -0.1);
  blob(40, 16, 5, 6.5, 0.1);
  pawTex = new THREE.CanvasTexture(c);
  pawTex.colorSpace = THREE.SRGBColorSpace;
  return pawTex;
}

// ---------- efectos: huellitas de luz y chispitas ----------
function createFx(scene) {
  const N = 140;
  const prints = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.12, 0.12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: pawGlowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    N,
  );
  prints.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  prints.frustumCulled = false;
  prints.renderOrder = 3;
  const life = new Float32Array(N);
  const tint = [];
  const m = new THREE.Object3D();
  m.scale.setScalar(0);
  m.updateMatrix();
  for (let i = 0; i < N; i++) { prints.setMatrixAt(i, m.matrix); tint.push(new THREE.Color()); }
  scene.add(prints);
  let next = 0;

  const M = 420;
  const pos = new Float32Array(M * 3);
  const col = new Float32Array(M * 3);
  const alpha = new Float32Array(M);
  const size = new Float32Array(M);
  const vel = new Float32Array(M * 3);
  const age = new Float32Array(M).fill(9);
  const maxAge = new Float32Array(M).fill(1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: innerHeight } },
    vertexShader: `attribute vec3 aColor; attribute float aAlpha; attribute float aSize; uniform float uScale; varying vec3 vC; varying float vA;
      void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(uScale * aSize / max(-mv.z, 0.1), 1.0, 28.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
      float g = (1.0 - smoothstep(0.0, 0.5, d)); g *= g; gl_FragColor = vec4(vC * 1.7, g * vA); }`,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  addEventListener('resize', () => { pts.material.uniforms.uScale.value = innerHeight; });
  let pnext = 0;

  // Anillos de agua que se abren al chapotear en el río o el estanque.
  const RN = 48;
  const ripples = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.222, 0.25, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    RN,
  );
  ripples.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(RN * 3), 3);
  ripples.frustumCulled = false;
  ripples.renderOrder = 3;
  const rAge = new Float32Array(RN).fill(9);
  const rMax = new Float32Array(RN).fill(1);
  const rX = new Float32Array(RN);
  const rY = new Float32Array(RN);
  const rZ = new Float32Array(RN);
  const rStr = new Float32Array(RN);
  for (let i = 0; i < RN; i++) ripples.setMatrixAt(i, m.matrix);
  scene.add(ripples);
  let rnext = 0;
  const splashCol = new THREE.Color(0.55, 1.85, 2.45);
  const dropCol = new THREE.Color(1.2, 2.0, 2.5);

  return {
    splash(x, z, strength = 1) {
      const y0 = waterY(x, z);
      for (let k = 0; k < 2; k++) {
        const i = rnext;
        rnext = (rnext + 1) % RN;
        rX[i] = x + (k ? (R() - 0.5) * 0.12 : 0);
        rZ[i] = z + (k ? (R() - 0.5) * 0.12 : 0);
        rStr[i] = strength * (k === 0 ? 1 : 0.68);
        rY[i] = y0;
        rAge[i] = -k * 0.12;
        rMax[i] = 0.95 + k * 0.25;
      }
      const n = Math.max(5, Math.round(11 * strength));
      for (let k = 0; k < n; k++) {
        const i = pnext;
        pnext = (pnext + 1) % M;
        const a = R() * TAU;
        const rad = 0.04 + R() * 0.16;
        pos[i * 3] = x + Math.cos(a) * rad;
        pos[i * 3 + 1] = y0 + 0.015 + R() * 0.05;
        pos[i * 3 + 2] = z + Math.sin(a) * rad;
        const sp = (0.35 + R() * 0.75) * strength;
        vel[i * 3] = Math.cos(a) * sp;
        vel[i * 3 + 1] = (0.75 + R() * 0.95) * strength;
        vel[i * 3 + 2] = Math.sin(a) * sp;
        (k % 2 ? splashCol : dropCol).toArray(col, i * 3);
        size[i] = 0.038 * (0.65 + R() * 0.7);
        age[i] = 0;
        maxAge[i] = 0.55 + R() * 0.35;
      }
    },
    print(x, z, heading, color, s = 1, baseY = 0) {
      const i = next;
      next = (next + 1) % N;
      m.position.set(x, baseY + 0.02 + i * 0.00002, z);
      m.rotation.set(0, heading, 0);
      m.scale.setScalar(s);
      m.updateMatrix();
      prints.setMatrixAt(i, m.matrix);
      prints.instanceMatrix.needsUpdate = true;
      life[i] = 1;
      tint[i].copy(color);
    },
    emit(p, color, n = 8, { spread = 0.25, up = 0.6, speed = 0.6, sz = 0.05, lifeT = 1.2 } = {}) {
      for (let k = 0; k < n; k++) {
        const i = pnext;
        pnext = (pnext + 1) % M;
        pos[i * 3] = p.x + (R() - 0.5) * spread;
        pos[i * 3 + 1] = p.y + (R() - 0.5) * spread;
        pos[i * 3 + 2] = p.z + (R() - 0.5) * spread;
        const a = R() * TAU;
        vel[i * 3] = Math.cos(a) * speed * R();
        vel[i * 3 + 1] = up * (0.4 + R() * 0.8);
        vel[i * 3 + 2] = Math.sin(a) * speed * R();
        color.toArray(col, i * 3);
        size[i] = sz * (0.6 + R() * 0.8);
        age[i] = 0;
        maxAge[i] = lifeT * (0.6 + R() * 0.7);
      }
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] = Math.max(0, life[i] - dt / 3.2);
        const k = life[i] * life[i];
        prints.instanceColor.setXYZ(i, tint[i].r * k, tint[i].g * k, tint[i].b * k);
        if (life[i] === 0) { m.scale.setScalar(0); m.updateMatrix(); prints.setMatrixAt(i, m.matrix); prints.instanceMatrix.needsUpdate = true; }
      }
      prints.instanceColor.needsUpdate = true;
      for (let i = 0; i < M; i++) {
        if (age[i] >= maxAge[i]) { alpha[i] = 0; continue; }
        age[i] += dt;
        const k = age[i] / maxAge[i];
        vel[i * 3 + 1] -= dt * (maxAge[i] < 0.95 ? 2.6 : 0.15);
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        alpha[i] = Math.sin(Math.PI * Math.min(1, k)) * (0.75 + 0.25 * Math.sin(age[i] * 20 + i));
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      for (let i = 0; i < RN; i++) {
        if (rAge[i] >= rMax[i]) continue;
        rAge[i] += dt;
        if (rAge[i] < 0) continue;
        const k = Math.min(1, rAge[i] / rMax[i]);
        const sc = (0.35 + k * 2.8) * rStr[i];
        m.position.set(rX[i], rY[i] + 0.007 + i * 0.00002, rZ[i]);
        m.rotation.set(0, 0, 0);
        m.scale.setScalar(sc);
        m.updateMatrix();
        ripples.setMatrixAt(i, m.matrix);
        const fade = (1 - k) * (1 - k) * (1 - 0.8 * DAY_U.uDay.value); // de día no brilla como el plancton de noche
        ripples.instanceColor.setXYZ(i, 0.38 * fade, 1.55 * fade, 2.25 * fade);
        if (k >= 1) {
          m.scale.setScalar(0);
          m.updateMatrix();
          ripples.setMatrixAt(i, m.matrix);
        }
      }
      ripples.instanceMatrix.needsUpdate = true;
      ripples.instanceColor.needsUpdate = true;
    },
  };
}

// ---------- la pelota ----------
function createBall(scene) {
  const r = 0.075;
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.8, 0.55) }));
  const seam = new THREE.Mesh(new THREE.TorusGeometry(r * 1.005, 0.006, 6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.9, 1.7) }));
  seam.rotation.x = 0.6;
  mesh.add(seam);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.9, 1.0, 0.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  halo.scale.setScalar(0.42);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData = { kind: 'ball' };
  g.add(mesh, halo, hit);
  scene.add(g);
  return {
    r, group: g, mesh, hit,
    pos: g.position,
    vel: new THREE.Vector3(),
    held: null,
    thrower: null,
    idle: 0,
    bounced: 0,
    get free() { return !this.held; },
    get inAir() { return this.pos.y > groundY(this.pos.x, this.pos.z) + r + 0.03 || Math.abs(this.vel.y) > 0.3; },
    // Dónde va a tocar el piso (para correr hacia ahí y no hacia donde está ahora).
    landing(out = new THREE.Vector3()) {
      const fy = groundY(this.pos.x, this.pos.z) + r;
      if (!this.inAir) return out.copy(this.pos);
      const vy = this.vel.y;
      const h = this.pos.y - fy;
      const tl = (vy + Math.sqrt(vy * vy + 2 * 9.8 * Math.max(0, h))) / 9.8;
      return out.set(this.pos.x + this.vel.x * tl, fy, this.pos.z + this.vel.z * tl);
    },
  };
}

// ---------- un espíritu ----------
function makeAgent(look, info) {
  const pet = createPet(look);
  const a = {
    pet,
    petLook: look,
    vibe: look.vibe || 'jugueton',
    zone: info.zone || 'meadow',
    s: pet.s,
    pos: pet.group.position,
    heading: R() * TAU,
    speed: 0,
    turn: 0,
    goal: null,
    want: {},
    look: null,
    excite: 0.5,
    state: 'idle',
    t: 0,
    dur: 1,
    d: {},
    cool: {},
    fade: 1,
    role: 'pack',
    name: info.name || '',
    memorialId: info.memorialId || null,
    friend: !!info.friend, // vive y vino de visita (FRIENDS en server/seed.js): no es una huellita
    pal: info.pal || null, // su compañero de siempre (id): juegan, pasean y duermen la siesta juntos
    nap: info.nap || 'curl', // cómo se acuesta en la siesta: 'belly' (panza arriba) o 'curl' (enroscado)
    kind: look.kind,
    label: null,
    rim: new THREE.Color(look.rim),
  };
  pet.hit.userData = { kind: 'spirit' };
  if (a.name) {
    const tex = bubbleTexture(a.name, { tail: false, font: '800 30px Nunito, sans-serif', bg: 'rgba(26,20,36,0.62)', fg: '#fff6ea' });
    a.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    a.label.scale.set(0.2 * tex.userData.aspect, 0.2, 1);
    a.label.position.y = 0.78 * pet.s + 0.2;
    a.label.renderOrder = 5;
    pet.group.add(a.label);
  }
  return a;
}

const LAWN = new THREE.Vector3(-11, 0, 15);
const LAWN_R = 4.6;
const SKY_TERRACE = new THREE.Vector3(0, 0, 5.2);
const SKY_TERRACE_R = 5.8;
const FOUNTAIN_POS = { x: HALL_CENTER.x, z: HALL_CENTER.z + 5.2 };

export function createSpirits(scene, { blocked, tier }) {
  let camera = null; // (para el grosor de la correa)
  const fx = createFx(scene);
  let petalStep = null; // (x, y, z, tamaño): la florcita de luz de cada patita (petalsteps.js)
  let pawPrint = null; // (x, z, rumbo, tamaño): deja la patita en la nieve (Navidad)
  const ball = createBall(scene);
  ball.pos.set(MEADOW.x + 1.5, ball.r, MEADOW.z - 1);
  const pack = [];
  let arriving = []; // los que faltan crear (setPack)
  let companion = null;
  const remotes = new Map();
  const pickables = [ball.hit];
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const player = { pos: new THREE.Vector3(0, 0, 24), heading: Math.PI, moving: false, still: 0, vel: new THREE.Vector3() };
  const listeners = { fetch: [], event: [] };
  let camPos = new THREE.Vector3();
  // Cuántos espíritus juegan en el piso: en el jardín se reparten entre el Prado, la plazoleta de
  // después del Puente del Arcoíris, el césped y el campo (ver zoneForIndex en setPack).
  let maxPack = tier?.grass >= 15000 ? 16 : tier?.grass >= 10000 ? 12 : 8; // Alta / Media / Ahorro
  let currentFl = 0;
  // Claros del campo donde vive cada espíritu "de campo": lejos del salón, del camino, del río y de
  // los otros lugares de juego (para que se vean perritos por todo el jardín y no sólo en el Prado).
  const fieldHomes = (() => {
    const out = [];
    const avoid = [MEADOW, new THREE.Vector3(-11, 0, 15), new THREE.Vector3(PLAZA.x, 0, PLAZA.z)];
    const cands = [];
    for (const r of [44, 38, 50, 32, 26]) {
      for (let k = 0; k < 20; k++) {
        const ang = (k / 20) * TAU + r * 0.07;
        const x = Math.sin(ang) * r;
        const z = Math.cos(ang) * r;
        if (Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < HALL_RADIUS + 5) continue;
        if (z > creekZ(x) - 6) continue;
        if (Math.abs(x) < PATH_HALF + 4 && z > -4) continue;
        if (blocked(x, z, 0.6)) continue;
        cands.push(new THREE.Vector3(x, 0, z));
      }
    }
    // Primero los claros que se ven desde el camino del puente al salón (los de adelante).
    cands.sort((p, q) => q.z - p.z);
    for (const c of cands) {
      if ([...avoid, ...out].some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 9.5)) continue;
      out.push(c);
    }
    return out.length ? out : [MEADOW.clone()];
  })();
  // LOD: los que están lejos de la cámara se animan menos seguido (en el celular cada hueso cuenta).
  const FAR2 = 38 * 38;
  const FUR2 = 15 * 15; // capas de pelo (Ultra) sólo hasta acá

  const meadowPoint = (rad = MEADOW_R - 1) => {
    const a = R() * TAU;
    const d = Math.sqrt(R()) * rad;
    return new THREE.Vector3(MEADOW.x + Math.sin(a) * d, 0, MEADOW.z + Math.cos(a) * d);
  };
  const wildCenter = new THREE.Vector3(MEADOW.x, 0, MEADOW.z);
  const exploringWild = () => Math.hypot(player.pos.x, player.pos.z) > GARDEN_RADIUS - 6;
  const plazaC = new THREE.Vector3(PLAZA.x, 0, PLAZA.z);
  const zoneCenter = (a) => {
    const z = a?.zone || (up ? 'sky' : 'meadow');
    if (z === 'hall') return new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z - 3.6);
    if (z === 'sky') return SKY_TERRACE;
    if (z === 'wild') return wildCenter;
    if (z === 'plaza') return plazaC;
    if (z === 'field') return exploringWild() ? wildCenter : (a.d?.home || MEADOW);
    if (z === 'lawn') return exploringWild() ? wildCenter : LAWN;
    return MEADOW;
  };
  const zonePoint = (a, radScale = 1) => {
    const z = a?.zone || (up ? 'sky' : 'meadow');
    const shy = a?.vibe === 'timido';
    const radial = () => (shy ? 0.62 + 0.38 * R() : Math.sqrt(R())) * radScale;
    if (z === 'hall') {
      for (let k = 0; k < 14; k++) {
        const ang = R() * TAU;
        const d = 3.8 + radial() * 4.8;
        const px = HALL_CENTER.x + Math.sin(ang) * d;
        const pz = HALL_CENTER.z + Math.cos(ang) * d;
        if (Math.hypot(px - FOUNTAIN_POS.x, pz - FOUNTAIN_POS.z) < 2.95) continue;
        if (!blocked(px, pz, 0.28)) return new THREE.Vector3(px, 0, pz);
      }
      return new THREE.Vector3(HALL_CENTER.x + (R() < 0.5 ? -5.6 : 5.6), 0, HALL_CENTER.z - 2.2);
    }
    if (z === 'plaza') {
      // Alrededor del cantero redondo de la plazoleta (sin pisar las flores ni los banquitos).
      for (let k = 0; k < 12; k++) {
        const ang = R() * TAU;
        const d = PLAZA.bedR + 0.7 + R() * (PLAZA.r - PLAZA.bedR - 0.9) * radScale;
        const px = PLAZA.x + Math.sin(ang) * d;
        const pz = PLAZA.z + Math.cos(ang) * d;
        if (!blocked(px, pz, 0.3)) return new THREE.Vector3(px, 0, pz);
      }
      return new THREE.Vector3(PLAZA.x + PLAZA.r - 0.8, 0, PLAZA.z);
    }
    if (z === 'field' && !exploringWild()) {
      const h = a.d?.home || MEADOW;
      for (let k = 0; k < 10; k++) {
        const ang = R() * TAU;
        const d = radial() * 6.5;
        const px = h.x + Math.sin(ang) * d;
        const pz = h.z + Math.cos(ang) * d;
        if (!blocked(px, pz, 0.3) && !inWater(px, pz)) return new THREE.Vector3(px, 0, pz);
      }
      return h.clone();
    }
    const useWild = z === 'wild' || ((z === 'lawn' || z === 'field') && exploringWild());
    const c = z === 'sky' ? SKY_TERRACE : useWild ? wildCenter : z === 'lawn' ? LAWN : MEADOW;
    const maxR = z === 'sky' ? SKY_TERRACE_R : useWild ? 11 : z === 'lawn' ? LAWN_R : (MEADOW_R - 1);
    const ang = R() * TAU;
    const d = radial() * maxR;
    return new THREE.Vector3(c.x + Math.sin(ang) * d, 0, c.z + Math.cos(ang) * d);
  };
  const isMeadowRole = (role) => role === 'pack' || role === 'joined' || role === 'remote-joined';
  const others = (a) => [
    ...pack,
    ...(companion?.role === 'joined' ? [companion] : []),
    ...[...remotes.values()].filter((r) => r.role === 'remote-joined' || dist2(r.pos, a.pos) < 8),
  ].filter((b) => b !== a);
  const free = (b) => ['idle', 'wander', 'sniff', 'watch'].includes(b.state);
  const say = (type, a, extra) => listeners.event.forEach((fn) => fn(type, a, extra));

  // Mariposa de luz y soga para jugar entre dos en el Prado.
  const bFly = new THREE.Group();
  {
    const wMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.15, 1.55), side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.065, 8).translate(s * 0.055, 0, 0), wMat);
      w.rotation.x = Math.PI / 2;
      bFly.add(w);
    }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.4, 0.9, 1.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.65 }));
    gl.scale.setScalar(0.32);
    bFly.add(gl);
    bFly.visible = false;
    scene.add(bFly);
  }
  const tugRope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 8).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.35) }),
  );
  tugRope.visible = false;
  scene.add(tugRope);

  // ---------- moverse ----------
  function move(a, dt) {
    if (!Number.isFinite(a.speed) || !Number.isFinite(a.heading) || !Number.isFinite(a.turn)) {
      a.speed = 0;
      a.turn = 0;
      a.heading = Number.isFinite(a.heading) ? a.heading : 0;
      a.goal = null;
    }
    const g = a.goal;
    let dSpeed = 0;
    let dHead = a.heading;
    if (g) {
      const dx = g.x - a.pos.x;
      const dz = g.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const stop = g.stop ?? 0.15;
      if (d > stop) {
        dHead = Math.atan2(dx, dz);
        dSpeed = Math.min(g.speed ?? 2 * a.s, (d - stop) * 2.4 + 0.25 * a.s);
      } else if (g.face) dHead = Math.atan2(g.face.x - a.pos.x, g.face.z - a.pos.z);
    }
    if (dSpeed > 0.05) {
      let vx = Math.sin(dHead);
      let vz = Math.cos(dHead);
      // Esquivar a los otros espíritus (los tímidos guardan un poquito más de distancia).
      for (const b of [...pack, companion, ...remotes.values()]) {
        if (!b || b === a || b === a.d.partner || (a.state === 'siesta' && b === a.d.nap.pal)) continue;
        const ox = a.pos.x - b.pos.x;
        const oz = a.pos.z - b.pos.z;
        const od = Math.hypot(ox, oz);
        const min = (a.vibe === 'timido' ? 0.92 : 0.55) * (a.s + b.s);
        if (od < min && od > 1e-3) { vx += (ox / od) * (1 - od / min) * 1.6; vz += (oz / od) * (1 - od / min) * 1.6; }
      }
      // Límites según la zona donde juega cada espíritu.
      if (isMeadowRole(a.role) && a.state !== 'escort' && a.state !== 'siesta') {
        const hx = a.pos.x - HALL_CENTER.x;
        const hz = a.pos.z - HALL_CENTER.z;
        const hd = Math.hypot(hx, hz) || 1;
        if (a.zone === 'hall') {
          if (hd > 9.6) { vx -= (hx / hd) * 1.6; vz -= (hz / hd) * 1.6; }
          if (hd < 3.5) { vx += (hx / hd) * 1.8; vz += (hz / hd) * 1.8; }
          const fx2 = a.pos.x - FOUNTAIN_POS.x;
          const fz2 = a.pos.z - FOUNTAIN_POS.z;
          const fd = Math.hypot(fx2, fz2) || 1;
          if (fd < 2.95) { vx += (fx2 / fd) * 1.8; vz += (fz2 / fd) * 1.8; }
        } else if (a.zone === 'sky') {
          if (hd < ROOM_R + 2) { vx += (hx / hd) * 1.4; vz += (hz / hd) * 1.4; }
        } else if (a.zone === 'plaza') {
          // Que no se vayan de la plazoleta ni se metan en el cantero del medio.
          const px = a.pos.x - PLAZA.x;
          const pz = a.pos.z - PLAZA.z;
          const pd = Math.hypot(px, pz) || 1;
          if (pd > PLAZA.r + 1.2) { vx -= (px / pd) * 1.5; vz -= (pz / pd) * 1.5; }
          if (pd < PLAZA.bedR + 0.35) { vx += (px / pd) * 1.8; vz += (pz / pd) * 1.8; }
        } else if (a.zone === 'field' && a.d.home && !exploringWild()) {
          const px = a.pos.x - a.d.home.x;
          const pz = a.pos.z - a.d.home.z;
          const pd = Math.hypot(px, pz) || 1;
          if (pd > 9.5) { vx -= (px / pd) * 1.4; vz -= (pz / pd) * 1.4; }
          if (hd < HALL_RADIUS + 3) { vx += (hx / hd) * 1.5; vz += (hz / hd) * 1.5; }
        } else if (hd < HALL_RADIUS + 3) {
          vx += (hx / hd) * 1.5;
          vz += (hz / hd) * 1.5;
        }
      }
      const rd = Math.hypot(a.pos.x, a.pos.z);
      if (up && rd > GARDEN_RADIUS - 3 && a.pos.y < 2) { vx -= (a.pos.x / rd) * 1.2; vz -= (a.pos.z / rd) * 1.2; }
      dHead = Math.atan2(vx, vz);
      // Si se topó con un poste o una pared, prueba un ratito por el costado.
      if (a.d.dodgeT > 0) { a.d.dodgeT -= dt; dHead += a.d.dodge; }
    }
    const dh = wrap(dHead - a.heading);
    const maxTurn = lerp(6, 2.6, clamp(a.speed / (4 * a.s), 0, 1));
    const step = clamp(dh, -maxTurn * dt, maxTurn * dt);
    a.heading = wrap(a.heading + step);
    a.turn = lerp(a.turn, step / Math.max(dt, 1e-3), Math.min(1, dt * 8));
    if (Math.abs(dh) > 1.3) dSpeed *= 0.4;
    // Si vos corrés, arranca con todo para no quedarse atrás.
    const rush = a.state === 'follow' && companionOwner(a).vel.length() > 4 ? 2.1 : 1;
    const acc = dSpeed > a.speed ? 5.5 * a.s * rush : 10 * a.s;
    a.speed += clamp(dSpeed - a.speed, -acc * dt, acc * dt);
    // Sobre el hielo no hay de dónde agarrarse: siguen de largo, colean y a veces terminan de panza.
    if (!up && onIce(a.pos.x, a.pos.z)) { slide(a, dt); return; }
    if (a.d.ice) { a.d.ice = null; a.d.belly = 0; if (!a.pet.anim.busy) a.pet.anim.trigger('shake'); }
    const st = a.speed * dt;
    if (st > 0) {
      const nx = a.pos.x + Math.sin(a.heading) * st;
      const nz = a.pos.z + Math.cos(a.heading) * st;
      const body = 0.18 * a.s;
      // (Si quedó adentro de algo, que pueda salir caminando.)
      const wall = blocked(nx, nz, body);
      a.d.bump = wall ? (a.d.bump || 0) + dt : Math.max(0, (a.d.bump || 0) - dt);
      if (a.d.bump > 0.3) { a.d.bump = 0; a.d.dodge = (R() < 0.5 ? -1 : 1) * (1 + R() * 0.7); a.d.dodgeT = 0.5 + R() * 0.7; }
      if (!wall || blocked(a.pos.x, a.pos.z, body)) { a.pos.x = nx; a.pos.z = nz; }
      else if (!blocked(nx, a.pos.z, body)) a.pos.x = nx;
      else if (!blocked(a.pos.x, nz, body)) a.pos.z = nz;
      else a.speed *= 0.3;
    }
    a.pos.y = footY(a, dt);
    // Si estuvo chapoteando en el agua y acaba de salir a la orilla, se sacude solito salpicando gotitas.
    const wetNow = !up && inWet(a.pos.x, a.pos.z);
    if (wetNow) {
      a.d.wetT = (a.d.wetT || 0) + dt;
    } else if ((a.d.wetT || 0) > 0.45) {
      a.d.wetT = 0;
      if (!a.pet.anim.busy) {
        a.pet.anim.trigger('shake');
        fx.splash(a.pos.x, a.pos.z, 0.75 * a.s);
        if (a.pos.distanceTo(camPos) < 14) say('splash', a);
      }
    } else {
      a.d.wetT = 0;
    }
  }

  // El piso para cada mascota. Donde el agua le pasa la panza, nada: flota con el lomo y la cabeza afuera.
  function footY(a, dt) {
    const g = groundY(a.pos.x, a.pos.z, up);
    let to = g;
    a.d.swim = 0;
    if (!up && wadeDepth(a.pos.x, a.pos.z) > 0.26 * a.s) { to = Math.max(g, waterY(a.pos.x, a.pos.z) - 0.3 * a.s + Math.sin(a.t * 3.1) * 0.012); a.d.swim = to > g ? 1 : 0; }
    // La barranca y el agua, sin escalones; lo demás, como siempre.
    const wet = to < -0.02 || a.pos.y < -0.02;
    return wet && Math.abs(to - a.pos.y) < 0.6 ? a.pos.y + (to - a.pos.y) * Math.min(1, dt * 9) : to;
  }

  // Patinar en cuatro patas. `d.ice` es el envión (x, z), `d.belly` los segundos que le quedan de panza y `d.slip` cuánto colea.
  function slide(a, dt) {
    const v = a.d.ice || (a.d.ice = { x: Math.sin(a.heading) * a.speed, z: Math.cos(a.heading) * a.speed, t: 1.2 + R() * 2 });
    a.d.slip = (a.d.slip || 0) + dt * (5 + a.speed * 1.5);
    const grip = a.d.belly > 0 ? 0 : 1.5;
    const k = 1 - Math.exp(-grip * dt);
    v.x += (Math.sin(a.heading) * a.speed - v.x) * k;
    v.z += (Math.cos(a.heading) * a.speed - v.z) * k;
    if (a.d.belly > 0) {
      // De panza: gira despacito y se va frenando.
      a.d.belly -= dt;
      const f = Math.exp(-0.55 * dt);
      v.x *= f;
      v.z *= f;
      a.heading = wrap(a.heading + (a.d.bellyTurn || 0) * dt);
    } else {
      const sp = Math.hypot(v.x, v.z);
      v.t -= dt * (sp > 1.4 * a.s ? 1 : 0.15);
      if (v.t < 0 && a.kind !== 'gato' && a.state !== 'ride' && !a.pet.anim.busy && sp > 0.8 * a.s) {
        v.t = 4 + R() * 5;
        a.d.belly = 1.3 + R() * 0.7;
        a.d.bellyTurn = (R() < 0.5 ? -1 : 1) * (1.2 + R() * 1.6);
        if (a.pos.distanceTo(camPos) < 14) say('slip', a);
      } else if (v.t < 0) v.t = 1 + R() * 2;
    }
    const nx = a.pos.x + v.x * dt;
    const nz = a.pos.z + v.z * dt;
    const body = 0.18 * a.s;
    if (!blocked(nx, nz, body)) { a.pos.x = nx; a.pos.z = nz; }
    else { v.x *= -0.4; v.z *= -0.4; }
    a.pos.y = groundY(a.pos.x, a.pos.z, up);
  }

  // Qué cara pone en cada momento (petFace.js). Lo que no está acá lo decide sola según lo que hace.
  const FACE = {
    reunion: (a) => (a.d.phase === 0 ? (a.d.pt < 0.45 ? 'extrana' : a.d.pt < 1.1 ? 'sorpresa' : 'alegria') : a.d.phase === 1 ? 'alegria' : a.d.pt < 1.6 ? 'mimo' : 'ternura'),
    present: (a) => (a.d.pose ? 'alegria' : a.d.petted ? (a.t < 0.35 ? 'alegria' : a.t < 2.9 ? 'mimo' : 'ternura') : a.t < 1.2 ? 'alegria' : 'ternura'),
    poked: () => 'sorpresa',
    dance: () => 'alegria',
    siesta: (a) => (a.d.nap?.petT > 0 ? 'mimo' : null),
    greet: (a) => (a.t < 0.6 ? 'sorpresa' : a.want.tilt ? 'curiosa' : 'alegria'),
    seek: (a) => (a.d.phase === 0 ? (a.d.pt < 0.6 ? 'sorpresa' : 'atenta') : a.d.phase === 1 ? 'busca' : a.d.phase === 2 ? 'orgullo' : 'ternura'),
    follow: (a) => {
      const o = companionOwner(a);
      if (o.moving || a.want.sniff || a.want.lie || a.want.tilt) return null;
      // Parada con vos: te mira contenta y, si te quedás, se pone tierna.
      return a.look ? (o.still < 1.8 ? 'alegria' : 'ternura') : null;
    },
    led: (a) => a.d.cue?.face,
    hop: () => 'alegria',
    nose: (a) => (a.t < 0.7 ? 'sorpresa' : 'curiosa'),
    called: () => 'alegria',
    ride: (a) => (a.d.seat?.run ? 'alegria' : Math.sin(a.t * 0.45) > -0.2 ? 'alegria' : 'atenta'),
    watch: (a) => (a.want.tilt ? 'curiosa' : 'atenta'),
    butterfly: () => 'curiosa',
    dig: () => 'busca',
    snowhunt: () => 'busca',
    ball: () => 'atenta',
    carry: () => 'orgullo',
    zoomies: () => 'alegria',
    chase: () => 'picara',
    tug: () => 'picara',
    wrestle: () => 'picara',
    tailchase: () => 'picara',
    roll: () => 'mimo',
  };

  const hopQ = new THREE.Quaternion();
  const UP_Y = new THREE.Vector3(0, 1, 0);
  const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
  function hopStep(a, dt) {
    const h = a.d.hop;
    h.t += dt;
    const to = h.to();
    const face = Math.atan2(to.x - h.from.x, to.z - h.from.z);
    a.heading = h.yaw + wrap(face - h.yaw) * Math.min(1, h.t / 0.16);
    const k = clamp((h.t - 0.14) / h.dur, 0, 1); // primero se agacha (el impulso del animador)
    a.pos.lerpVectors(h.from, to, k);
    if (k < 1) return;
    a.d.hop = null;
    if (h.seat) go(a, 'ride', h.seat); else go(a, 'follow');
    h.done?.();
  }

  function animate(a, dt) {
    const icy = !!a.d.ice;
    // En el hielo la cola se va para un lado y las patas corren más rápido que el cuerpo.
    a.pet.group.rotation.y = a.heading + (icy && !(a.d.belly > 0) ? Math.sin(a.d.slip) * Math.min(0.34, 0.08 + a.speed * 0.07) : 0);
    const animSpeed = Math.max(a.speed, Math.min(0.45 * a.s, Math.abs(a.turn) * 0.2 * a.s));
    const wag = a.role === 'companion' || a.vibe === 'jugueton' || a.vibe === 'mimoso' || a.vibe === 'saltarin' ? 1 : a.vibe === 'timido' ? 0.15 : 0.45;
    if (a.vibe === 'saltarin' && a.speed > 0.95 * a.s && !a.pet.anim.busy && R() < dt * 0.52) {
      a.pet.anim.trigger('jump', { h: 0.26, d: 0.44 });
    }
    a.pet.anim.update(dt, {
      speed: a.d.belly > 0 ? 0 : icy ? animSpeed * 1.5 : a.d.swim ? Math.max(animSpeed, 1.15 * a.s) : animSpeed, turn: a.turn, look: a.look, excite: a.excite, want: a.d.belly > 0 ? { lie: true } : a.want, wag, face: a.d.belly > 0 ? 'sorpresa' : FACE[a.state]?.(a),
      bank: clamp(-a.turn * a.speed * 0.05, -0.32, 0.32), wind: a.state === 'ride' ? a.d.seat?.wind || 0 : 0,
    });
    // Chispitas al correr y huellitas al pisar.
    if (a.speed > 2.4 * a.s && R() < dt * 14) fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.35 * a.s), a.rim, 1, { spread: 0.3, up: 0.25, speed: 0.2, sz: 0.035, lifeT: 0.9 });
    if (a.label) {
      const d = a.pos.distanceTo(camPos);
      const want = a.state !== 'led' && d > 2.7 && (a.role === 'companion' ? d < 14 : d < 8) ? 0.95 : 0; // de muy cerca taparía la cara
      a.label.material.opacity += (want - a.label.material.opacity) * Math.min(1, dt * 4);
      a.label.visible = a.label.material.opacity > 0.02;
    }
  }

  function attachSteps(a) {
    a.pet.anim.onStep((i) => {
      if (a.speed < 0.35 * a.s || a.pet.anim.jumping || a.fade < 0.5) return;
      const p = a.pet.pawWorld(i, tmp2);
      if (p.y - a.pos.y > 0.12 * a.s) return;
      if (!up && inWet(p.x, p.z)) {
        fx.splash(p.x, p.z, clamp((a.speed / 2.1) * a.s, 0.45, 1.2));
        if (i === 0 && a.pos.distanceTo(camPos) < 14) say('splash', a);
        return;
      }
      if (a.d.ice) return; // en el hielo no quedan huellitas
      if (a === companion && petalStep) petalStep(p.x, a.pos.y, p.z, a.s);
      fx.print(p.x, p.z, a.heading, a.rim, a.s * (i < 2 ? 0.95 : 0.85), a.pos.y);
      // En la nieve, además, la patita marcada (de las que andan lejos, sólo las manos).
      if (pawPrint && (!up || p.y > 2) && (a === companion || i < 2) && a.pos.distanceTo(camPos) < 20) pawPrint(p.x, p.z, a.heading, 0.2 * a.s * (i < 2 ? 1 : 0.9));
    });
  }

  function arrived(a, extra = 0) {
    return !a.goal || dist2(a.pos, a.goal) <= (a.goal.stop ?? 0.15) + 0.08 + extra;
  }

  // ---------- estados ----------
  const S = {
    idle: {
      enter(a) {
        a.goal = null;
        a.dur = a.vibe === 'tranquilo' ? 2.4 + R() * 3.5 : 1.2 + R() * 2.6;
        a.want = {
          sit: a.kind !== 'otro' && (a.vibe === 'guardian' ? true : R() < 0.55),
          tilt: (a.vibe === 'curioso' || a.vibe === 'mimoso') && R() < 0.45,
        };
        a.excite = a.vibe === 'jugueton' || a.vibe === 'saltarin' ? 0.72 : a.vibe === 'tranquilo' ? 0.25 : 0.45;
        a.look = null;
      },
      tick(a) {
        if (ball.free && dist2(a.pos, ball.pos) < 7 && ball.inAir) a.look = ball.pos;
        return a.t > a.dur;
      },
    },
    watch: {
      enter(a, target) {
        a.goal = null;
        a.d.target = target;
        a.dur = a.vibe === 'guardian' || a.vibe === 'curioso' ? 3.2 + R() * 2.8 : 2 + R() * 2.5;
        a.want = { sit: a.vibe === 'guardian' || R() < 0.7, tilt: a.vibe === 'curioso' || R() < 0.35 };
        a.excite = a.vibe === 'guardian' ? 0.75 : 0.6;
      },
      tick(a) { a.look = a.d.target?.pos ? tmp.copy(a.d.target.pos).setY(0.4) : null; return a.t > a.dur; },
    },
    wander: {
      enter(a) {
        const p = isMeadowRole(a.role) ? zonePoint(a) : tmp.copy(a.pos).add(new THREE.Vector3((R() - 0.5) * 6, 0, (R() - 0.5) * 6));
        const spMul = a.kind === 'gato' ? 0.65
          : a.vibe === 'tranquilo' ? 0.6
          : a.vibe === 'timido' ? 0.72
          : (a.vibe === 'jugueton' || a.vibe === 'saltarin' || a.vibe === 'travieso') ? (1.35 + R() * 0.55)
          : (R() < 0.5 ? 0.8 : 1.45);
        a.goal = { x: p.x, z: p.z, speed: spMul * a.s, stop: 0.2 };
        a.want = a.vibe === 'curioso' && R() < 0.35 ? { sniff: true } : {};
        a.excite = a.vibe === 'tranquilo' ? 0.3 : (a.vibe === 'jugueton' || a.vibe === 'saltarin') ? 0.8 : 0.5;
        a.look = null;
        a.dur = 9;
      },
      tick(a) { return arrived(a) || a.t > a.dur; },
    },
    sniff: {
      enter(a) {
        const d = 0.8 + R() * 1.4;
        a.goal = { x: a.pos.x + Math.sin(a.heading + (R() - 0.5)) * d, z: a.pos.z + Math.cos(a.heading + (R() - 0.5)) * d, speed: 0.32 * a.s, stop: 0.1 };
        a.want = { sniff: true };
        a.look = null;
        a.excite = 0.35;
        a.dur = 2.5 + R() * 2.5;
      },
      tick(a) { return a.t > a.dur; },
    },
    dig: {
      enter(a) {
        a.goal = null;
        a.want = { bow: true };
        a.excite = 0.85;
        a.dur = 2.3 + R() * 1.3;
        a.d.digT = 0;
        say('dig', a);
      },
      tick(a, dt) {
        a.d.digT += dt;
        if (a.d.digT > 0.14) {
          a.d.digT = 0;
          const paw = a.pet.pawWorld(R() < 0.5 ? 0 : 1, tmp2);
          fx.emit(paw, new THREE.Color(1.4, 1.05, 0.45), 2, { spread: 0.14, up: 0.55, speed: 0.55, sz: 0.032, lifeT: 0.55 });
        }
        if (a.t > a.dur) { a.want = {}; a.pet.anim.trigger('shake'); return true; }
        return false;
      },
    },
    butterfly: {
      enter(a) {
        a.d.c = isMeadowRole(a.role) ? zonePoint(a, 0.7) : a.pos.clone();
        a.d.ang = R() * TAU;
        a.d.dir = R() < 0.5 ? 1 : -1;
        a.dur = 4.2 + R() * 2.4;
        a.excite = 0.95;
        a.want = {};
        bFly.userData.owner = a;
        bFly.visible = true;
        say('butterfly', a);
      },
      tick(a, dt) {
        if (bFly.userData.owner !== a) return true;
        a.d.ang += a.d.dir * 1.45 * dt;
        const r = 1.8 + Math.sin(a.t * 2.1) * 0.9;
        const bx = a.d.c.x + Math.sin(a.d.ang) * r;
        const bz = a.d.c.z + Math.cos(a.d.ang * 1.5) * r;
        const by = groundY(bx, bz, up) + 0.55 + Math.sin(a.t * 4.5) * 0.22;
        bFly.position.set(bx, by, bz);
        bFly.rotation.y = a.d.ang + (a.d.dir > 0 ? 0 : Math.PI);
        const flap = Math.sin(a.t * 22) * 0.65;
        bFly.children[0].rotation.z = flap;
        bFly.children[1].rotation.z = -flap;
        a.look = bFly.position;
        a.goal = { x: bx, z: bz, speed: 2.9 * a.s, stop: 0.35 };
        if (R() < dt * 0.85 && !a.pet.anim.busy && dist2(a.pos, bFly.position) < 1.2) {
          a.pet.anim.trigger('jump', { h: 0.26, d: 0.42 });
          fx.emit(bFly.position, new THREE.Color(1.7, 1.2, 1.5), 5, { spread: 0.2, up: 0.5, sz: 0.035 });
        }
        if (a.t > a.dur) {
          if (bFly.userData.owner === a) { bFly.visible = false; bFly.userData.owner = null; }
          return true;
        }
        return false;
      },
    },
    tug: {
      enter(a, partner) {
        a.d.partner = partner;
        a.dur = 3.2 + R() * 1.4;
        a.excite = 1;
        a.d.ph = R() * TAU;
        tugRope.userData.a = a;
        tugRope.userData.b = partner;
        tugRope.visible = true;
      },
      tick(a) {
        const p = a.d.partner;
        if (!p || p.state !== 'tug') {
          a.want = {};
          if (tugRope.userData.a === a || tugRope.userData.b === a) tugRope.visible = false;
          return true;
        }
        const dx = a.pos.x - p.pos.x;
        const dz = a.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const gap = 0.46 * (a.s + p.s);
        const pull = Math.sin(a.t * 6 + a.d.ph) * 0.08;
        a.goal = { x: p.pos.x + (dx / d) * (gap + pull), z: p.pos.z + (dz / d) * (gap + pull), speed: 1.1 * a.s, stop: 0.04, face: p.pos };
        a.look = tmp.copy(p.pos).setY(0.35 * p.s);
        a.want = { bow: true, tilt: Math.sin(a.t * 8) > 0 };
        if (tugRope.userData.a === a) {
          const ma = a.pet.mouthWorld(tmp);
          const mb = p.pet.mouthWorld(tmp2);
          tugRope.position.lerpVectors(ma, mb, 0.5);
          tugRope.scale.set(1, 1, Math.max(0.15, ma.distanceTo(mb)));
          tugRope.lookAt(mb);
          tugRope.visible = true;
        }
        if (a.t > a.dur) {
          a.want = {};
          a.d.partner = null;
          tugRope.visible = false;
          if (p.state === 'tug') { p.d.partner = null; go(p, 'chase', a); }
          go(a, 'zoomies');
          return null;
        }
        return false;
      },
    },
    zoomies: {
      enter(a) {
        const c = zoneCenter(a);
        a.d.cx = c.x;
        a.d.cz = c.z;
        a.d.dir = R() < 0.5 ? 1 : -1;
        a.d.rad = a.zone === 'hall' ? 2.1 + R() * 1.4 : 2.6 + R() * 2.4;
        a.d.ang = Math.atan2(a.pos.x - c.x, a.pos.z - c.z);
        a.dur = 4 + R() * 3.5;
        a.excite = 1;
        a.want = {};
        a.look = null;
        say('zoomies', a);
      },
      tick(a, dt) {
        a.d.ang += a.d.dir * (Math.max(a.speed, 1) / a.d.rad) * dt;
        if (R() < dt * 0.22) { a.d.dir *= -1; a.d.rad = a.zone === 'hall' ? 2.0 + R() * 1.4 : 2.4 + R() * 2.6; }
        const lead = 0.85 * a.d.dir;
        a.goal = { x: (a.d.cx ?? MEADOW.x) + Math.sin(a.d.ang + lead) * a.d.rad, z: (a.d.cz ?? MEADOW.z) + Math.cos(a.d.ang + lead) * a.d.rad, speed: (a.vibe === 'travieso' ? 5.0 : 4.5) * a.s, stop: 0 };
        return a.t > a.dur;
      },
      next: () => pickW([['idle', 2], ['bow', 1], ['tailchase', 0.4], ['rest', 0.6]]),
    },
    chase: {
      enter(a, target) { a.d.tgt = target; a.dur = 7; a.excite = 1; a.want = {}; },
      tick(a) {
        const L = a.d.tgt;
        if (!L || L.fade < 0.5) return true;
        const running = ['zoomies', 'carry', 'flee', 'follow', 'fetch'].includes(L.state) && L.speed > 0.8;
        a.look = tmp.copy(L.pos).setY(0.4);
        if (!running) {
          if (dist2(a.pos, L.pos) < 2.6 && free(L) && L.kind === 'perro' && L.role !== 'companion' && R() < 0.7) { go(a, 'wrestle', L); go(L, 'wrestle', a); return null; }
          if (a.pal && a.pal === L.memorialId && dist2(a.pos, L.pos) > 2.2) { a.goal = { x: L.pos.x, z: L.pos.z, speed: 2.6 * a.s, stop: 1.1 }; return a.t > a.dur; }
          return true;
        }
        const lead = clamp(dist2(a.pos, L.pos) / 6, 0.1, 0.6);
        a.goal = { x: L.pos.x + Math.sin(L.heading) * L.speed * lead, z: L.pos.z + Math.cos(L.heading) * L.speed * lead, speed: Math.min(4.7 * a.s, L.speed + 0.9), stop: 0.45 * (a.s + L.s) };
        // A veces le roba la pelota.
        if (L.state === 'carry' && ball.held === L && dist2(a.pos, L.pos) < 0.7 && R() < 0.003) { dropBall(L, 0.8); go(L, 'chase', a); }
        return a.t > a.dur;
      },
    },
    bow: {
      enter(a) {
        const buddy = others(a).find((b) => free(b) && dist2(a.pos, b.pos) < 8 && b.kind === 'perro');
        a.d.b = buddy || null;
        a.goal = buddy ? { x: buddy.pos.x, z: buddy.pos.z, speed: 1.6 * a.s, stop: 1.3, face: buddy.pos } : null;
        a.dur = buddy ? 5 : 1.6;
        a.excite = 1;
        a.want = {};
        a.d.bowT = 0;
      },
      tick(a, dt) {
        const b = a.d.b;
        if (b) a.look = tmp.copy(b.pos).setY(0.4);
        if (!b || arrived(a, 0.5)) {
          a.want = { bow: true };
          a.d.bowT += dt;
          if (R() < dt * 1.2 && !a.pet.anim.busy) a.pet.anim.trigger('jump', { h: 0.12, d: 0.3 });
          if (b && a.d.bowT > 0.6 && free(b)) go(b, 'watch', a);
          if (a.d.bowT > 1.5) {
            a.want = {};
            if (b && b.state === 'watch') { go(a, 'zoomies'); go(b, 'chase', a); return null; }
            return true;
          }
        }
        return a.t > a.dur;
      },
    },
    wrestle: {
      enter(a, partner) { a.d.partner = partner; a.dur = 3 + R() * 1.5; a.excite = 1; a.d.ph = R() * TAU; },
      tick(a, dt) {
        const p = a.d.partner;
        if (!p || p.state !== 'wrestle') { a.want = {}; return true; }
        const dx = a.pos.x - p.pos.x;
        const dz = a.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const gap = 0.42 * (a.s + p.s);
        a.goal = { x: p.pos.x + (dx / d) * gap, z: p.pos.z + (dz / d) * gap, speed: 1.2 * a.s, stop: 0.05, face: p.pos };
        a.look = tmp.copy(p.pos).setY(0.6);
        const ph = Math.sin(a.t * 2.6 + a.d.ph);
        a.want = { rear: ph > 0.15, bow: ph < -0.55 };
        if (R() < dt * 0.6 && !a.pet.anim.busy) a.pet.anim.trigger('jump', { h: 0.18, d: 0.35 });
        if (a.t > a.dur) {
          a.want = {};
          a.d.partner = null;
          if (a.pal && a.pal === p.memorialId && (a === companion || p === companion)) {
            for (const q of [a, p]) { q.d.partner = null; q.want = {}; q.pet.anim.trigger('shake'); go(q, q === companion ? 'follow' : 'escort'); }
            return null;
          }
          if (p.state === 'wrestle') { p.d.partner = null; go(p, 'chase', a); }
          go(a, R() < 0.25 ? 'roll' : 'zoomies');
          return null;
        }
        return false;
      },
    },
    ball: {
      enter(a) { a.dur = 9; a.excite = 1; a.want = {}; say('ball', a); },
      tick(a) {
        if (ball.held && ball.held !== a) {
          if (ball.held.role === 'companion' && a.role === 'pack') return true;
          go(a, 'chase', ball.held);
          return null;
        }
        if (!ball.held) {
          const land = ball.landing(tmp);
          a.look = ball.pos;
          // Llegar con la boca a la pelota (la boca está adelante del centro).
          const off = 0.35 * a.s;
          const dx = land.x - a.pos.x;
          const dz = land.z - a.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          a.goal = { x: land.x - (dx / d) * off * 0.6, z: land.z - (dz / d) * off * 0.6, speed: 4.7 * a.s, stop: 0 };
          const mouth = a.pet.mouthWorld(tmp2);
          if (mouth.distanceTo(ball.pos) < 0.22 + 0.15 * a.s && ball.pos.y < 0.45) {
            ball.held = a;
            ball.idle = 0;
            a.pet.anim.trigger('jump', { h: 0.14, d: 0.32 });
            fx.emit(ball.pos, new THREE.Color(1.4, 1.6, 0.6), 10, { spread: 0.15, up: 0.8 });
            say('catch', a);
            go(a, 'carry');
            return null;
          }
        }
        return a.t > a.dur;
      },
    },
    carry: {
      enter(a) {
        const back = ball.thrower === 'player' && (a.role === 'companion' || R() < (a.vibe === 'travieso' ? 0.35 : 0.75));
        a.d.mode = back ? 'return' : 'keep';
        a.dur = back ? 14 : 3.5 + R() * 3.5;
        a.want = { carry: true };
        a.excite = 1;
        const c = zoneCenter(a);
        a.d.cx = c.x;
        a.d.cz = c.z;
        a.d.dir = R() < 0.5 ? 1 : -1;
        a.d.rad = a.zone === 'hall' ? 2.2 + R() * 1.2 : 3 + R() * 2;
        a.d.ang = Math.atan2(a.pos.x - c.x, a.pos.z - c.z);
        // Los demás salen a perseguirlo.
        for (const b of others(a)) if (b.kind === 'perro' && (free(b) || b.state === 'ball') && dist2(a.pos, b.pos) < 10 && R() < 0.8) go(b, 'chase', a);
      },
      tick(a, dt) {
        if (ball.held !== a) { a.want = {}; return true; }
        if (a.d.mode === 'return') {
          const toward = a.role === 'companion' || a.role === 'joined' ? companionOwner(a) : player;
          a.goal = { x: toward.pos.x, z: toward.pos.z, speed: 3.6 * a.s, stop: 0.8 + 0.2 * a.s };
          a.look = null;
          if (arrived(a, 0.15)) {
            a.goal = null;
            dropBall(a, 0);
            ball.thrower = null;
            say('dropped', a);
            go(a, 'present', toward);
            return null;
          }
        } else {
          a.d.ang += a.d.dir * (Math.max(a.speed, 1) / a.d.rad) * dt;
          a.goal = { x: (a.d.cx ?? MEADOW.x) + Math.sin(a.d.ang + 0.8 * a.d.dir) * a.d.rad, z: (a.d.cz ?? MEADOW.z) + Math.cos(a.d.ang + 0.8 * a.d.dir) * a.d.rad, speed: 3.3 * a.s, stop: 0 };
          if (a.t > a.dur) {
            // Revoleo de cabeza: la tira para que la busquen.
            a.pet.anim.trigger('jump', { h: 0.1, d: 0.3 });
            dropBall(a, 2.6 + R() * 1.5);
            a.want = {};
            go(a, R() < 0.6 ? 'ball' : 'bow');
            return null;
          }
        }
        return a.t > a.dur;
      },
    },
    present: {
      enter(a, who) { a.d.who = who; a.d.petted = false; a.d.pose = null; a.goal = null; a.want = { sit: true }; a.excite = 1; a.dur = 3.5; },
      tick(a) {
        const w = a.d.who || player;
        a.look = a.d.pose ? tmp.copy(camPos) : tmp.copy(w.pos).setY(w.pos.y + 1.2);
        if (a.d.petted || a.d.pose) a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: a.d.pose ? { x: camPos.x, z: camPos.z } : w.pos };
        // Acariciándola, la cámara está cerca y al costado: la carita queda entre vos y ella.
        if (a.d.petted && camPos.distanceTo(a.pos) < 2.9) a.look.lerp(camPos, 0.72);
        a.want.tilt = a.t > 1.5 && !a.d.pose;
        return a.t > a.dur;
      },
    },
    // Sentado al lado tuyo en el trineo: la posición la pone el trineo (`a.d.seat`), mira el paisaje y menea la cola.
    ride: {
      enter(a, seat) { a.d.seat = seat; a.d.sit = { t: 0, from: a.pos.clone(), yaw: a.heading }; a.goal = null; a.speed = 0; a.turn = 0; a.want = seat.run ? {} : { sit: true }; a.excite = 0.7; a.look = null; },
      tick(a) {
        // Con las alas galopa en el aire; en el trineo va sentada.
        a.want = a.d.seat?.run ? {} : { sit: true, tilt: Math.sin(a.t * 0.7) > 0.85 };
        return false;
      },
    },
    nose: {
      enter(a) { a.goal = null; a.want = a.d.back === 'rest' ? { lie: true, hush: true } : { sit: a.pos.y > -0.02, hush: true }; a.d.bugGone = false; a.look = null; a.dur = 30; a.excite = 0.35; },
      tick(a) {
        a.look = null;
        // Si te vas, se le vuela y te sigue.
        if (a.role === 'companion' && dist2(a.pos, companionOwner(a).pos) > 3.2) { say('noseoff', a); return true; }
        if (a.d.bugGone) { if (R() < 0.6) a.pet.anim.trigger('shake'); a.excite = 1; return true; }
        return false;
      },
      next: (a) => (a.role === 'companion' ? 'follow' : 'idle'),
    },
    // Un salto de un lugar a otro (arriba del trineo, al piso): junta impulso, vuela y cae. Ver `hopStep`.
    hop: {
      enter(a, o) { a.d.hop = { ...o, t: 0, from: a.pos.clone(), yaw: a.heading }; a.goal = null; a.speed = 0; a.turn = 0; a.want = {}; a.excite = 1; a.look = null; a.pet.anim.trigger('jump', { h: o.h ?? 0.4, d: o.dur }); },
      tick: () => false,
      next: () => 'follow',
    },
    rest: {
      enter(a) { a.goal = null; a.want = { lie: true }; a.excite = 0.15; a.dur = 6 + R() * 7; a.look = null; },
      tick(a) {
        if (ball.inAir && dist2(a.pos, ball.pos) < 5) a.look = ball.pos;
        if (a.t > a.dur) { a.want = {}; a.pet.anim.trigger('shake'); return true; }
        return false;
      },
    },
    // ---------- los que siempre están juntos ----------
    // La siesta de a dos en la mantita (napspot.js): van, se acomodan uno al lado del otro y duermen. Si uno se levanta, el otro también.
    siesta: {
      enter(a, n) { a.d.nap = { ph: 0, pt: 0, petT: 0, peek: 5 + R() * 5, ...n }; a.look = null; a.excite = 0.4; a.want = {}; a.dur = 1e9; },
      tick(a, dt) {
        const n = a.d.nap;
        const p = n.pal;
        const wake = () => {
          a.want = {};
          a.cool.nap = 60 + R() * 60;
          if (n.ph >= 2) a.pet.anim.trigger('stretch');
          return true;
        };
        if (!p.pet.group.parent || p.state !== 'siesta' || p.d.nap?.pal !== a) return a.t > 0.6 ? wake() : false;
        n.pt += dt;
        const next = (ph) => { n.ph = ph; n.pt = 0; };
        if (n.ph === 0) {
          const d = dist2(a.pos, n);
          a.goal = { x: n.x, z: n.z, speed: (d > 5 ? 2.7 : 1.2) * a.s, stop: 0.05 };
          if (arrived(a)) next(1);
          else if (n.pt > 32) return wake();
        } else if (n.ph === 1) {
          // Se acomoda para su lado y espera al otro sentado.
          a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: { x: a.pos.x + Math.sin(n.yaw) * 4, z: a.pos.z + Math.cos(n.yaw) * 4 } };
          const lined = Math.abs(wrap(n.yaw - a.heading)) < 0.2;
          a.want = { sit: lined && p.d.nap.ph === 0 };
          a.look = p.d.nap.ph === 0 ? tmp.copy(p.pos).setY(0.5) : null;
          if (lined && p.d.nap.ph > 0) next(2);
        } else {
          a.goal = null;
          a.excite = 0.1;
          a.want = { [n.pt < 1.3 ? 'lie' : a.nap]: true, side: n.side };
          // Si te arrimás despacito, cada tanto abre un ojo, te mira y sigue durmiendo.
          n.petT = Math.max(0, n.petT - dt);
          const close = dist2(player.pos, a.pos) < 2.8;
          n.peek -= dt * (close ? 1 : 0);
          if (n.peek < -1.6) n.peek = 7 + R() * 7;
          a.look = n.petT > 0 || n.peek < 0 ? tmp.copy(player.pos).setY(1.2) : null;
          if (n.pt > n.dur) return wake();
        }
        return false;
      },
    },
    // Suelto, sin correa: si sacás a pasear a uno, el otro se suma y anda al lado.
    escort: {
      enter(a) { a.want = {}; a.look = null; a.excite = 0.9; a.dur = 1e9; a.d.side = a.d.side || (R() < 0.5 ? 1 : -1); a.d.lostT = 0; a.d.playT = 5 + R() * 5; },
      tick(a, dt) {
        const c = companion;
        if (!c || c.memorialId !== a.pal) return true;
        const away = c.state === 'ride' || c.state === 'hop';
        const d = dist2(a.pos, c.pos);
        if (away) {
          // Se fueron volando (o en el tren): vuelve al jardín y los espera ahí.
          a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: c.pos };
          a.look = c.pos;
          a.want = { sit: true };
          a.d.lostT += dt;
          if (a.d.lostT < 3.5) return false;
          fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.4), a.rim, 14, { up: 1 });
          if (dist2(a.pos, zoneCenter(a)) > 26) {
            const h = zonePoint(a);
            a.pos.set(h.x, groundY(h.x, h.z, up), h.z);
            a.fade = 0;
          }
          return true;
        }
        a.d.lostT = 0;
        if (d > 24 || stranded(a, d, dt)) { reappear(a, player); return false; }
        const told = c.state === 'led'; // en una historia, mira desde un poco más lejos
        const hx = Math.sin(player.heading);
        const hz = Math.cos(player.heading);
        if (player.moving) {
          a.want = {};
          const lat = 0.95 * (c.d.side ? -c.d.side : a.d.side);
          const tx = player.pos.x + hx * 0.75 + hz * lat;
          const tz = player.pos.z + hz * 0.75 - hx * lat;
          const far = Math.hypot(tx - a.pos.x, tz - a.pos.z);
          a.goal = { x: tx, z: tz, speed: clamp(far * 2.4 + Math.min(player.vel.length(), 8) * 0.95, 0.6, 9) * Math.max(0.95, a.s), stop: 0.1 };
          a.look = Math.sin(a.t * 0.7) > 0.5 ? tmp.copy(c.pos).setY(0.5) : null; // de a ratos lo mira de reojo
          a.d.playT = Math.max(a.d.playT, 4);
        } else {
          const gap = told ? 2.6 : 1.05;
          if (d > gap + 0.55 || d < 0.6) {
            const k = Math.max(d, 0.05);
            a.goal = { x: c.pos.x + ((a.pos.x - c.pos.x) / k) * gap, z: c.pos.z + ((a.pos.z - c.pos.z) / k) * gap, speed: 1.9 * a.s, stop: 0.12 };
          } else a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: player.pos };
          a.look = tmp.copy(player.still % 9 < 5 ? player.pos : c.pos).setY(player.still % 9 < 5 ? 1.2 : 0.5);
          a.want = { sit: player.still > 1.3 && player.still < 18, lie: player.still >= 18 };
          a.excite = player.still < 10 ? 0.7 : 0.3;
          // Un ratito de juego entre los dos, al lado tuyo.
          a.d.playT -= dt;
          if (a.d.playT < 0 && !told && c.role === 'companion' && c.state === 'follow' && !(c.d.hushT > 0) && player.still > 3 && player.still < 16 && d < 2.6) {
            a.d.playT = 14 + R() * 12;
            go(c, 'wrestle', a);
            go(a, 'wrestle', c);
            say('palplay', a);
            return null;
          }
        }
        return false;
      },
    },
    roll: {
      enter(a) { a.goal = null; a.want = {}; a.excite = 1; a.dur = 2.9; a.pet.anim.trigger('roll'); },
      tick(a) {
        if (a.t > a.dur) { a.pet.anim.trigger('shake'); return true; }
        return false;
      },
    },
    tailchase: {
      enter(a) { a.d.c = a.pos.clone(); a.d.ang = a.heading; a.d.dir = R() < 0.5 ? 1 : -1; a.dur = 2 + R() * 1.5; a.excite = 1; a.want = {}; a.look = null; },
      tick(a, dt) {
        a.d.ang += a.d.dir * 4.8 * dt;
        a.goal = { x: a.d.c.x + Math.sin(a.d.ang) * 0.5 * a.s, z: a.d.c.z + Math.cos(a.d.ang) * 0.5 * a.s, speed: 2.2 * a.s, stop: 0 };
        return a.t > a.dur;
      },
    },
    greet: {
      enter(a, who) { a.d.who = who || player; a.dur = 9; a.excite = 0.9; a.want = {}; a.cool.greet = a.kind === 'gato' ? 70 : 30; say('greet', a); },
      tick(a, dt) {
        const w = a.d.who;
        const d = dist2(a.pos, w.pos);
        if (d > 9) return true;
        a.goal = { x: w.pos.x, z: w.pos.z, speed: 2.4 * a.s, stop: 1.15, face: w.pos };
        a.look = tmp.copy(w.pos).setY(1.25);
        if (arrived(a, 0.2)) {
          a.want = { sit: !w.moving, tilt: Math.sin(a.t * 1.3) > 0.4 };
          a.excite = 0.95;
          if (R() < dt * 0.25 && !a.pet.anim.busy) a.pet.anim.trigger('jump', { h: 0.25, d: 0.45 });
        } else a.want = {};
        return a.t > a.dur;
      },
    },
    // El reencuentro: aparece lejos, te ve y viene corriendo con todo; da una vuelta de alegría alrededor tuyo y se
    // sienta a mirarte. Después sigue el paseo de siempre.
    reunion: {
      enter(a) { a.d.phase = 0; a.d.pt = 0; a.excite = 1; a.want = {}; a.dur = 14; },
      tick(a, dt) {
        const o = companionOwner(a);
        const d = dist2(a.pos, o.pos);
        a.d.pt += dt;
        a.excite = 1;
        a.look = tmp.copy(o.pos).setY(1.2);
        if (a.d.phase === 0) {
          // Un instante quieto, reconociéndote; y a correr.
          if (a.d.pt < 0.7) { a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, speed: 1, face: o.pos }; a.want = { tilt: true }; return false; }
          a.want = {};
          a.goal = { x: o.pos.x, z: o.pos.z, speed: 6.4 * Math.max(0.8, a.s), stop: 1.0, face: o.pos };
          if (R() < dt * 9) fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.15), a.rim, 2, { spread: 0.15, up: 0.5, speed: 0.4 });
          if (d < 1.45) {
            a.d.phase = 1;
            a.d.pt = 0;
            a.d.ang = Math.atan2(a.pos.x - o.pos.x, a.pos.z - o.pos.z);
            a.pet.anim.trigger('jump', { h: 0.55, d: 0.7 });
            fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.5), a.rim, 36, { spread: 0.6, up: 1.3, speed: 1.1 });
            say('reunion', a);
          }
        } else if (a.d.phase === 1) {
          a.d.ang += dt * 3.6;
          a.goal = { x: o.pos.x + Math.sin(a.d.ang) * 1.15, z: o.pos.z + Math.cos(a.d.ang) * 1.15, speed: 4.4 * Math.max(0.8, a.s), stop: 0 };
          if (a.d.pt > 1.9) { a.d.phase = 2; a.d.pt = 0; }
        } else {
          const f = tmp2.set(o.pos.x + Math.sin(o.heading) * 1.05, 0, o.pos.z + Math.cos(o.heading) * 1.05);
          a.goal = { x: f.x, z: f.z, speed: 2.4 * a.s, stop: 0.2, face: o.pos };
          a.want = a.d.pt > 0.8 ? { sit: true, tilt: Math.sin(a.d.pt * 1.6) > 0.2 } : {};
          if (a.d.pt > 5) return true;
        }
        return o.moving && a.d.phase > 0 && a.d.pt > 0.6 ? true : a.t > a.dur;
      },
    },
    // Baila con vos: en dos patas con las manitos arriba, una vuelta, y otra vez (los gatos dan más vueltas que saltos).
    dance: {
      enter(a, sec) {
        a.want = {}; a.excite = 1; a.dur = sec || 6; a.look = null; a.d.spot = { x: player.pos.x, z: player.pos.z }; a.d.dir = R() < 0.5 ? 1 : -1; a.d.beat = 0; a.d.on = 0;
        // Primero viene a tu lado, donde se la ve (del lado que le quede más cerca y esté libre).
        const h = player.heading;
        const at = (s) => ({ x: player.pos.x + Math.cos(h) * 1.15 * s + Math.sin(h) * 0.25, z: player.pos.z - Math.sin(h) * 1.15 * s + Math.cos(h) * 0.25 });
        const free = [at(1), at(-1)].filter((q) => !blocked(q.x, q.z)).sort((p, q) => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) - Math.hypot(q.x - a.pos.x, q.z - a.pos.z));
        a.goal = { ...(free[0] || { x: a.pos.x, z: a.pos.z }), speed: 3.4 * a.s, stop: 0.2, face: player.pos };
      },
      tick(a, dt) {
        if (player.moving || dist2(a.d.spot, player.pos) > 2) return true; // caminaste, o ya estás en otro lado
        if (!a.d.on) { if (arrived(a, 0.25) || a.t > 2.6) { a.d.on = a.t; a.goal = null; } else return false; }
        const t = a.t - a.d.on;
        const T = (t % 3.1) / 3.1;
        const up2 = T < 0.62;
        a.want = up2 ? { rear: true } : {};
        a.look = up2 ? tmp.copy(player.pos).setY(1.3) : null;
        if (!up2) a.heading += a.d.dir * dt * 6.4; else a.heading += Math.sin(t * 4.4) * dt * 1.1;
        if ((a.d.beat -= dt) < 0) { a.d.beat = 0.71; fx.emit(tmp2.copy(a.pos).setY(a.pos.y + 0.3 * a.s), a.rim, 5, { spread: 0.45, up: 0.8, speed: 0.5, sz: 0.045 }); }
        return a.t > a.dur;
      },
      next: (a) => { a.pet.anim.trigger('jump', { h: 0.35, d: 0.5 }); return a.role === 'companion' ? 'follow' : 'idle'; },
    },
    poked: {
      enter(a) {
        a.goal = null;
        a.want = {};
        a.excite = 1;
        a.dur = 0.75;
        a.d.spin = R() < 0.6 ? (R() < 0.5 ? 1 : -1) : 0;
        a.pet.anim.trigger('jump', { h: 0.5, d: 0.7 });
        fx.emit(tmp.copy(a.pos).setY(0.5 * a.s), a.rim, 16, { spread: 0.4, up: 1, speed: 0.8 });
      },
      tick(a, dt) {
        if (a.d.spin) a.heading = wrap(a.heading + a.d.spin * TAU * dt / 0.7);
        return a.t > a.dur;
      },
      next: (a) => (a.role === 'companion' ? 'follow' : 'greet'),
    },
    // ---------- acompañante ----------
    follow: {
      enter(a) { a.d.side = a.d.side || (R() < 0.5 ? 1 : -1); a.want = {}; a.dur = 1e9; a.d.explore = 8 + R() * 8; },
      tick(a, dt) {
        const o = companionOwner(a);
        const d = dist2(a.pos, o.pos);
        if ((d > 24 || stranded(a, d, dt)) && (a.role === 'companion' || a.role === 'remote')) { reappear(a, o); return false; }
        const fx2 = Math.sin(o.heading);
        const fz2 = Math.cos(o.heading);
        if (o.moving) {
          // Como en un paseo de verdad: adelante tuyo, un poco al costado, con la correa floja.
          // La personalidad cambia cómo te acompaña: mimoso bien pegadito, curioso olfateando más seguido.
          const sniffFreq = a.vibe === 'curioso' || a.vibe === 'travieso' ? 3.5 + R() * 4 : 6 + R() * 6;
          a.d.sniffT = (a.d.sniffT ?? sniffFreq) - dt;
          let lead = (a.vibe === 'mimoso' ? 1.15 : a.vibe === 'guardian' ? 1.35 : 1.55) * a.s + 0.35;
          let lat = (a.vibe === 'mimoso' ? 0.28 : 0.38) * a.d.side;
          if (a.d.sniffT < 0) {
            lat = 1.1 * a.d.side;
            lead = 1.0;
            a.want = { sniff: true };
            if (a.d.sniffT < -1.4) { a.d.sniffT = sniffFreq; a.d.side = R() < 0.5 ? 1 : -1; }
          } else a.want = {};
          const tx = o.pos.x + fx2 * lead + fz2 * lat;
          const tz = o.pos.z + fz2 * lead - fx2 * lat;
          const dt2 = Math.hypot(tx - a.pos.x, tz - a.pos.z);
          a.goal = { x: tx, z: tz, speed: clamp(dt2 * 2.6 + Math.min(o.vel.length(), 8), 0.6, 9) * Math.max(0.95, a.s), stop: 0.08 };
          a.look = a.want.sniff ? null : tmp.set(a.pos.x + fx2 * 3, 0.4, a.pos.z + fz2 * 3);
          a.excite = a.vibe === 'tranquilo' ? 0.65 : 0.95;
        } else {
          const still = o.still;
          // Si su dueño se detiene en el puente, el espíritu se asoma a la baranda a mirar el agua y los pececitos.
          if (!up && onBridge(o.pos.x, o.pos.z, 0.25) && still > 1.2) {
            const side = a.d.side || 1;
            const bx = BRIDGE.x + side * (BRIDGE.halfW - 0.22);
            const bz = clamp(o.pos.z + Math.cos(o.heading) * 0.4, BRIDGE.z - BRIDGE.halfL + 0.6, BRIDGE.z + BRIDGE.halfL - 0.6);
            const waterLook = { x: BRIDGE.x + side * 3.0, z: bz };
            a.goal = { x: bx, z: bz, speed: 1.9 * a.s, stop: 0.14, face: waterLook };
            a.look = tmp.set(waterLook.x, 0.05, waterLook.z);
            a.want = { sit: arrived(a, 0.2) && still > 2.4, tilt: Math.sin(a.t * 1.5) > 0.3 };
            a.excite = 0.65;
            if (a.role === 'companion' && !a.d.bridgeTold && arrived(a, 0.25)) {
              a.d.bridgeTold = true;
              say('bridge', a);
            }
            return false;
          }
          const nearDist = a.vibe === 'mimoso' ? 0.92 : 1.1;
          if (d > 1.6 || still < 0.6) a.goal = { x: o.pos.x + (a.pos.x - o.pos.x) / Math.max(d, 0.01) * nearDist, z: o.pos.z + (a.pos.z - o.pos.z) / Math.max(d, 0.01) * nearDist, speed: 2.2 * a.s, stop: 0.15, face: o.pos };
          else a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: o.pos };
          // Si frenás en la orilla del agua, tu mascota baja la cabecita a tomar agüita haciendo ondas.
          const aheadW = !up && !inWet(a.pos.x, a.pos.z) && (
            inWet(a.pos.x + Math.sin(a.heading) * 0.9, a.pos.z + Math.cos(a.heading) * 0.9)
            || inWet(a.pos.x - Math.sin(a.heading) * 0.9, a.pos.z - Math.cos(a.heading) * 0.9)
          );
          if (aheadW && still > 1.6 && still < 9) {
            a.want = { sniff: true };
            a.look = null;
            if (R() < dt * 1.8) fx.splash(a.pos.x + Math.sin(a.heading) * 0.42, a.pos.z + Math.cos(a.heading) * 0.42, 0.35);
            return false;
          }
          a.look = still < 10 ? tmp.copy(o.pos).setY(1.25) : null;
          const lieAt = a.vibe === 'tranquilo' ? 7 : 16;
          a.want = { sit: still > 1.1 && still < lieAt, lie: still >= lieAt, tilt: (a.vibe === 'curioso' || a.vibe === 'mimoso') ? still > 1.8 && still < 7 : still > 3 && still < 5 };
          a.excite = still < 8 ? 0.7 : 0.3;
          // Si estás quieto cerca de donde juega la manada, se va a jugar un rato con ellos (salvo el tímido o guardián).
          const nearPack = pack.some((p) => p.state !== 'escort' && dist2(o.pos, p.pos) < 12);
          if ((a.role === 'companion' || a.role === 'remote') && a.vibe !== 'timido' && a.vibe !== 'guardian' && still > 5 && nearPack && pack.length && (a.cool.join || 0) <= 0) {
            const wasRemote = a.role === 'remote';
            a.role = wasRemote ? 'remote-joined' : 'joined';
            a.cool.join = 40;
            a.d.joinT = 14 + R() * 10;
            if (!wasRemote) say('join', a);
            go(a, 'bow');
            return null;
          }
          if (a.d.hushT > 0) a.d.hushT -= dt;
          else if (a.role === 'companion' && still > 6 && still < 7 && R() < dt * 0.35) {
            const idleActs = a.vibe === 'mimoso' ? [['roll', 1.4], ['sniff', 0.5]]
              : a.vibe === 'travieso' ? [['dig', 1.4], ['tailchase', 1.2], ['roll', 0.6]]
              : a.vibe === 'curioso' ? [['sniff', 1.6], ['dig', 0.9]]
              : [['sniff', 1], ['dig', 0.6], ['tailchase', 0.5], ['roll', 0.4]];
            go(a, pickW(idleActs));
            return null;
          }
        }
        return false;
      },
    },
    explore: {
      enter(a) {
        const o = companionOwner(a);
        const side = (R() - 0.5) * 2.5;
        const p = new THREE.Vector3(o.pos.x + Math.sin(o.heading) * 4 + Math.cos(o.heading) * side, 0, o.pos.z + Math.cos(o.heading) * 4 - Math.sin(o.heading) * side);
        if (blocked(p.x, p.z, 0.3)) p.copy(o.pos);
        a.goal = { x: p.x, z: p.z, speed: 3.8 * a.s, stop: 0.2 };
        a.want = {};
        a.excite = 0.9;
        a.dur = 4;
        a.d.sn = 0;
      },
      tick(a, dt) {
        if (arrived(a)) { a.want = { sniff: true }; a.goal = null; a.d.sn += dt; }
        return a.d.sn > 1.4 || a.t > a.dur;
      },
      next: () => 'follow',
    },
    // En una historia (stories.js), tu mascota hace lo que dice el guion: `cue` = { goal, want, look, excite, face }.
    led: {
      enter(a) { a.want = {}; a.excite = 0.9; a.look = null; },
      tick(a) {
        const c = a.d.cue;
        if (!c) return true;
        a.goal = c.goal ?? null;
        if (!a.goal && c.yaw !== undefined) a.heading = wrap(a.heading + wrap(c.yaw - a.heading) * 0.06); // hacia dónde se acomoda
        a.want = c.want || {};
        a.look = c.look ? tmp.copy(c.look) : null;
        a.excite = c.excite ?? 0.9;
        return false;
      },
      next: () => 'follow',
    },
    // La bola de nieve se deshizo: corre hasta donde cayó, olfatea, mira para todos lados… ¿dónde está?
    snowhunt: {
      enter(a, at) {
        a.goal = { x: at.x + (R() - 0.5) * 0.7, z: at.z + (R() - 0.5) * 0.7, speed: 5 * Math.max(0.8, a.s), stop: 0.25 };
        a.d.hunt = 0;
        a.dur = 8;
        a.excite = 1;
        a.want = {};
        a.look = null;
      },
      tick(a, dt) {
        if (!a.d.hunt && !arrived(a, 0.1)) return a.t > a.dur;
        if (!a.d.hunt) { a.goal = null; a.want = { sniff: true }; say('snowhunt', a); }
        a.d.hunt += dt;
        if (a.d.hunt > 1.1) { a.want = { tilt: true }; const o = companionOwner(a); a.look = tmp.copy(o.pos).setY(o.pos.y + 1.2); }
        return a.d.hunt > 2.6;
      },
    },
    // Olfatea algo, sale corriendo adelante tuyo, escarba, lo levanta con la boca y te lo trae (scene/finds.js).
    seek: {
      enter(a, item) {
        const o = companionOwner(a);
        a.d.item = item;
        a.d.phase = 0;
        a.d.pt = 0;
        a.dur = 26;
        a.excite = 1;
        let best = null;
        for (let i = 0; i < 14 && !best; i++) {
          const ang = o.heading + (R() - 0.5) * (1.2 + i * 0.35);
          const r = (5 + R() * 4) * (1 - i * 0.045);
          const x = o.pos.x + Math.sin(ang) * r;
          const z = o.pos.z + Math.cos(ang) * r;
          // Que haya paso libre de ida y de vuelta (si no, queda trabado atrás de un banco).
          let free = up || !inWet(x, z);
          for (let k = 1; free && k <= 8; k++) free = !blocked(o.pos.x + ((x - o.pos.x) * k) / 8, o.pos.z + ((z - o.pos.z) * k) / 8, 0.4);
          if (free) best = { x, z };
        }
        best ??= { x: a.pos.x, z: a.pos.z };
        a.goal = { ...best, speed: 4.4 * Math.max(0.8, a.s), stop: 0.2 };
        item.mesh.visible = false;
        item.mesh.scale.setScalar(0.2 * Math.max(0.8, a.s));
        scene.add(item.mesh);
        say('scent', a);
      },
      tick(a, dt) {
        const o = companionOwner(a);
        const it = a.d.item;
        const m = it?.mesh;
        if (!m) return true;
        a.d.pt += dt;
        a.excite = 1;
        if (a.d.phase === 0) {
          a.want = {};
          if (arrived(a, 0.15) || a.d.pt > 5) { a.d.phase = 1; a.d.pt = 0; a.d.digT = 0; a.goal = null; }
        } else if (a.d.phase === 1) {
          // Olfatea un segundo y escarba; vuelan nieve o pastito.
          a.want = a.d.pt < 0.9 ? { sniff: true } : { bow: true };
          a.d.digT += dt;
          if (a.d.pt > 0.9 && a.d.digT > 0.12) {
            a.d.digT = 0;
            fx.emit(a.pet.pawWorld(R() < 0.5 ? 0 : 1, tmp2), digColor, 3, { spread: 0.16, up: 0.75, speed: 0.6, sz: 0.036, lifeT: 0.6 });
          }
          if (a.d.pt > 2.6) {
            a.d.phase = 2;
            a.d.pt = 0;
            a.want = { carry: true };
            a.pet.anim.trigger('jump', { h: 0.35, d: 0.55 });
            m.visible = true;
            fx.emit(a.pet.mouthWorld(tmp), new THREE.Color(1.7, 1.35, 0.7), 22, { spread: 0.3, up: 0.9, speed: 0.7 });
            say('found', a);
          }
        } else if (a.d.phase === 2) {
          a.want = { carry: true };
          a.goal = { x: o.pos.x, z: o.pos.z, speed: clamp(3.4 * a.s + o.vel.length(), 1, 6), stop: 0.85 + 0.2 * a.s };
          a.look = null;
          if ((a.d.pt > 0.5 && arrived(a, 0.2)) || a.d.pt > 9) {
            a.d.phase = 3;
            a.d.pt = 0;
            a.goal = { x: a.pos.x, z: a.pos.z, stop: 1, face: o.pos };
            say('brought', a);
          }
        } else {
          // Te lo ofrece: se sienta, la cosita sube despacio hasta tus manos y se hace luz.
          a.want = { sit: true, tilt: a.d.pt > 1 };
          a.look = tmp.copy(o.pos).setY(o.pos.y + 1.2);
          const k = clamp(a.d.pt / 2.4, 0, 1);
          const e = k * k * (3 - 2 * k);
          a.pet.mouthWorld(tmp2);
          m.position.lerpVectors(tmp2, tmp.set(o.pos.x + (a.pos.x - o.pos.x) * 0.25, o.pos.y + 1.0, o.pos.z + (a.pos.z - o.pos.z) * 0.25), e);
          m.position.y += Math.sin(Math.PI * k) * 0.25;
          m.rotation.y += dt * 2.2;
          m.scale.setScalar((0.2 + 0.1 * Math.sin(Math.PI * Math.min(1, k * 1.2))) * Math.max(0.8, a.s));
          if (k >= 1) {
            fx.emit(m.position, new THREE.Color(1.8, 1.4, 0.8), 30, { spread: 0.35, up: 0.8, speed: 0.8 });
            stopSeek(a);
            say('gave', a);
            go(a, 'present', o);
            return null;
          }
          return false;
        }
        if (a.d.phase === 2) { a.pet.mouthWorld(m.position); m.rotation.set(0.2, a.heading, 0.35); }
        return a.t > a.dur;
      },
      next: () => 'follow',
    },
    called: {
      enter(a) { a.want = {}; a.excite = 1; a.dur = 8; },
      tick(a) {
        const o = companionOwner(a);
        a.goal = { x: o.pos.x, z: o.pos.z, speed: 5 * a.s, stop: 0.9 };
        a.look = tmp.copy(o.pos).setY(1.2);
        if (arrived(a, 0.2)) { a.pet.anim.trigger('jump', { h: 0.55, d: 0.7 }); fx.emit(tmp.copy(a.pos).setY(0.6), a.rim, 18, { up: 1.1, speed: 0.7 }); return true; }
        return a.t > a.dur;
      },
      next: () => 'follow',
    },
  };

  // Si algo corta la búsqueda (lo llamás, sube al trineo, cambia de piso), la cosita no queda flotando.
  const digColor = new THREE.Color(1.3, 1.1, 0.7);
  function stopSeek(a) {
    if (!a.d.item) return;
    scene.remove(a.d.item.mesh);
    a.d.item = null;
  }
  function go(a, state, arg) {
    if (a.d.item && state !== 'seek') stopSeek(a);
    a.state = state;
    a.t = 0;
    a.goal = null;
    a.want = {};
    S[state].enter(a, arg);
  }

  function companionOwner(a) {
    return a.owner || player;
  }

  function dropBall(a, power) {
    if (ball.held !== a) return;
    ball.held = null;
    a.pet.mouthWorld(ball.pos);
    const fy = groundY(ball.pos.x, ball.pos.z, up) + ball.r;
    ball.pos.y = Math.max(fy, ball.pos.y);
    const f = new THREE.Vector3(Math.sin(a.heading), 0, Math.cos(a.heading));
    ball.vel.copy(f).multiplyScalar(power).add(new THREE.Vector3(0, power * 0.55, 0));
    if (!power) ball.vel.set(f.x * 0.4, 0.5, f.z * 0.4);
    ball.idle = 0;
  }

  // Si quedó del otro lado de una pared (o de algo que no puede rodear), aparece al lado tuyo en vez de quedarse ahí.
  function stranded(a, d, dt) {
    const k = a.d.far || (a.d.far = { best: d, t: 0 });
    if (d < 5 || d < k.best - 0.6) { k.best = d; k.t = 0; } else k.t += dt;
    if (d > k.best + 3) k.best = d - 3; // (te estás alejando vos)
    if (k.t < 6) return false;
    a.d.far = null;
    return true;
  }
  function reappear(a, o) {
    fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.4), a.rim, 14, { up: 1 });
    a.pos.set(o.pos.x - Math.sin(o.heading) * 1.4, 0, o.pos.z - Math.cos(o.heading) * 1.4);
    if (blocked(a.pos.x, a.pos.z, 0.2)) a.pos.set(o.pos.x, 0, o.pos.z);
    a.pos.y = groundY(a.pos.x, a.pos.z, up);
    a.heading = o.heading;
    a.goal = null;
    a.speed = 0;
    a.turn = 0;
    a.fade = 0;
    fx.emit(tmp.copy(a.pos).setY(a.pos.y + 0.4), a.rim, 20, { up: 1 });
  }

  // ---------- compañeros de siempre (Luca y Fausto, que vive y viene a verlo) ----------
  const palOf = (a) => (a.pal && pack.find((b) => b.memorialId === a.pal)) || null;
  // Los dos a la mantita. `now`: ya están durmiendo (así los encontrás al llegar).
  function startNap(a, b, now = false) {
    const dur = now ? 200 : 45 + R() * 35;
    const c = Math.cos(NAP_SPOT.yaw);
    const s = Math.sin(NAP_SPOT.yaw);
    for (const [q, pal, first] of [[a, b, true], [b, a, false]]) {
      // Uno al lado del otro, a lo largo de la mantita: (u, v) en la manta → el jardín.
      const [u, v] = (q.nap === pal.nap ? first : q.nap === 'belly') ? [-0.1, 0.3] : [0.12, -0.36];
      const spot = { side: -1, x: NAP_SPOT.x + u * c + v * s, z: NAP_SPOT.z - u * s + v * c, yaw: NAP_SPOT.yaw + Math.PI / 2 };
      if (ball.held === q) dropBall(q, 0);
      go(q, 'siesta', { pal, dur, ...spot });
      if (now) {
        q.pos.set(spot.x, groundY(spot.x, spot.z, up), spot.z);
        q.heading = spot.yaw;
        q.d.nap.ph = 2;
        q.d.nap.pt = 2;
      }
    }
  }
  // Si paseás a uno, el otro lo ve y viene.
  let tagT = 0;
  function tagAlong(dt) {
    tagT -= dt;
    if (tagT > 0 || up) return;
    tagT = 0.5;
    const c = companion;
    if (!c || c.role !== 'companion' || c.state !== 'follow' || c.d.orb || c.fade < 1) return;
    const b = palOf(c);
    if (!b || b.state === 'escort' || b.pet.anim.busy || ['carry', 'ball', 'tug', 'snowhunt', 'poked', 'present', 'butterfly'].includes(b.state) || dist2(b.pos, c.pos) > 60) return;
    if (dist2(b.pos, c.pos) > 24 && player.pos.lengthSq() > (GARDEN_RADIUS + 14) ** 2) return;
    go(b, 'escort');
    if (dist2(b.pos, c.pos) > 24) reappear(b, player);
    say('pal', b, c);
  }

  // Qué hace un espíritu cuando termina lo que estaba haciendo, según su especie y personalidad.
  function chooseNext(a) {
    if ((a.role === 'joined' || a.role === 'remote-joined') && (a.d.joinT ?? 0) <= 0) {
      a.role = a.role === 'remote-joined' ? 'remote' : 'companion';
      return ['follow'];
    }
    const cat = a.kind === 'gato';
    const bunny = a.kind === 'otro';
    const vb = a.vibe || 'jugueton';
    const pal = !up && a.role === 'pack' ? palOf(a) : null;
    if (pal && free(pal)) {
      const d = dist2(a.pos, pal.pos);
      if ((a.cool.nap || 0) <= 0 && R() < 0.3 && !exploringWild()) { startNap(a, pal); return ['siesta', a.d.nap]; }
      if (d < 4.5 && R() < 0.4) { go(pal, 'wrestle', a); return ['wrestle', pal]; }
      if (d > 5 && R() < 0.45) return ['chase', pal]; // va a buscarlo
    }
    const near = dist2(player.pos, a.pos) < (vb === 'mimoso' ? 10 : 7) && player.still > 0.5;
    const zc = zoneCenter(a);
    if (!ball.held && !ball.inAir && ball.idle > 2.5 && dist2(ball.pos, zc) < 12 && !others(a).some((b) => b.state === 'ball')) {
      const ballChance = vb === 'timido' ? 0.08 : vb === 'tranquilo' ? 0.25 : vb === 'jugueton' || vb === 'travieso' ? 0.85 : (cat ? 0.25 : 0.7);
      if (!bunny && R() < ballChance) return ['ball'];
    }
    const runner = others(a).find((b) => (b.state === 'zoomies' || b.state === 'carry') && dist2(a.pos, b.pos) < 12);
    const chaseChance = vb === 'timido' ? 0.05 : vb === 'tranquilo' ? 0.18 : vb === 'jugueton' || vb === 'saltarin' || vb === 'travieso' ? 0.75 : 0.55;
    if (runner && !cat && !bunny && R() < chaseChance) return ['chase', runner];
    const greetChance = vb === 'timido' ? 0.0 : vb === 'mimoso' ? 0.88 : vb === 'jugueton' || vb === 'guardian' ? 0.72 : (cat ? 0.25 : 0.55);
    if (near && (a.cool.greet || 0) <= 0 && a.role === 'pack' && R() < greetChance) return ['greet', player];
    const buddy = !cat && !bunny && vb !== 'timido' && others(a).find((b) => b.kind === 'perro' && b.vibe !== 'timido' && free(b) && dist2(a.pos, b.pos) < 3.8 && b.role !== 'companion' && b.role !== 'remote');
    const playChance = vb === 'jugueton' ? 0.45 : vb === 'travieso' || vb === 'saltarin' ? 0.35 : vb === 'tranquilo' ? 0.1 : 0.26;
    if (buddy && R() < playChance) {
      const game = !tugRope.visible && R() < 0.48 ? 'tug' : 'wrestle';
      go(buddy, game, a);
      return [game, buddy];
    }
    const tired = a.pet.anim && a.excite < 0.3;
    const canFly = !bFly.visible ? 0.75 : 0;
    const targetBuddy = others(a)[Math.floor(R() * others(a).length)];
    if (vb === 'timido') {
      return [pickW([['wander', 2.8], ['watch', 2.6], ['rest', 2.2], ['sniff', 1.8], ['idle', 2.4]]), targetBuddy];
    }
    if (vb === 'tranquilo') {
      return [pickW([['rest', 3.6], ['idle', 3.0], ['watch', 2.2], ['wander', 1.8], ['sniff', 1.3], ['roll', 0.5]]), targetBuddy];
    }
    if (vb === 'saltarin') {
      return [pickW([['zoomies', 2.4], ['butterfly', canFly * 2.2], ['bow', 2.0], ['wander', 2.0], ['tailchase', 1.1], ['idle', 1.0], ['roll', 0.8]]), targetBuddy];
    }
    if (vb === 'mimoso') {
      return [pickW([['idle', 2.4], ['roll', 1.8], ['wander', 2.0], ['watch', 1.8], ['bow', 1.4], ['rest', 1.2], ['sniff', 1.0]]), targetBuddy];
    }
    if (vb === 'curioso') {
      return [pickW([['sniff', 3.2], ['butterfly', canFly * 2.4], ['dig', 1.8], ['watch', 2.2], ['wander', 2.2], ['idle', 1.0]]), targetBuddy];
    }
    if (vb === 'guardian') {
      return [pickW([['watch', 3.4], ['idle', 2.8], ['wander', 2.4], ['sniff', 1.2], ['rest', 0.9]]), targetBuddy];
    }
    if (vb === 'travieso') {
      return [pickW([['dig', 2.6], ['zoomies', 2.4], ['tailchase', 1.8], ['butterfly', canFly * 1.6], ['roll', 1.2], ['bow', 1.5], ['wander', 1.8]]), targetBuddy];
    }
    if (cat) return [pickW([['idle', 3], ['wander', 2], ['sniff', 1], ['butterfly', canFly], ['rest', 2], ['roll', 0.5], ['watch', 1.5]]), others(a)[0]];
    if (bunny) return [pickW([['wander', 3], ['sniff', 2], ['dig', 0.8], ['butterfly', canFly * 0.7], ['idle', 2], ['rest', 1]])];
    return [pickW([['wander', 2.4], ['idle', 1.2], ['sniff', 1.3], ['dig', 0.65], ['butterfly', canFly], ['bow', 2.0], ['zoomies', 1.4], ['roll', 0.55], ['rest', tired ? 2 : 0.5], ['tailchase', 0.45], ['watch', 0.6]]), targetBuddy];
  }

  function think(a, dt) {
    a.t += dt;
    for (const k in a.cool) a.cool[k] -= dt;
    if (a.role === 'joined' || a.role === 'remote-joined') {
      a.d.joinT = (a.d.joinT ?? 0) - dt;
      const o = companionOwner(a);
      if (o.moving && dist2(o.pos, a.pos) > 4) {
        a.role = a.role === 'remote-joined' ? 'remote' : 'companion';
        if (ball.held === a) dropBall(a, 0);
        go(a, 'follow');
        return;
      }
    }
    const r = S[a.state].tick(a, dt);
    if (r === null) return;
    if (r) {
      const nx = S[a.state].next?.(a);
      if (nx) go(a, nx);
      else if (a.role === 'companion' || a.role === 'remote') go(a, 'follow');
      else { const [st, arg] = chooseNext(a); go(a, st, arg); }
    }
  }

  // ---------- la pelota ----------
  function updateBall(dt) {
    if (ball.held) {
      ball.held.pet.mouthWorld(ball.pos);
      ball.vel.set(0, 0, 0);
      return;
    }
    const v = ball.vel;
    v.y -= 9.8 * dt;
    ball.pos.addScaledVector(v, dt);
    const floorY = groundY(ball.pos.x, ball.pos.z, up) + ball.r;
    if (ball.pos.y < floorY) {
      ball.pos.y = floorY;
      if (v.y < -1.2) {
        if (v.y < -2.6 && dist2(ball.pos, camPos) < 14) listeners.event.forEach((fn) => fn('bounce'));
        v.y = -v.y * 0.55;
        v.x *= 0.82;
        v.z *= 0.82;
      } else v.y = 0;
    }
    if (ball.pos.y <= floorY + 0.001) { const f = Math.exp(-dt * 1.6); v.x *= f; v.z *= f; }
    // Rebota contra el cerco (en las nubes), el salón y los árboles.
    const rd = Math.hypot(ball.pos.x, ball.pos.z);
    if (up && rd > GARDEN_RADIUS - 1.2) { const nx = ball.pos.x / rd; const nz = ball.pos.z / rd; const dot = v.x * nx + v.z * nz; if (dot > 0) { v.x -= 1.6 * dot * nx; v.z -= 1.6 * dot * nz; } }
    const hx = ball.pos.x - HALL_CENTER.x;
    const hz = ball.pos.z - HALL_CENTER.z;
    const hd = Math.hypot(hx, hz);
    const inHall = hd < HALL_RADIUS + 1.4;
    if (!up && inHall && !ball.wasInHall && ball.thrower !== 'player' && ball.pos.y < 3) { const dot = (v.x * hx + v.z * hz) / hd; if (dot < 0) { v.x -= 1.6 * dot * hx / hd; v.z -= 1.6 * dot * hz / hd; } }
    else ball.wasInHall = inHall;
    if (blocked(ball.pos.x, ball.pos.z, 0.02) && ball.pos.y < 1.2) { v.x *= -0.5; v.z *= -0.5; ball.pos.addScaledVector(v, dt * 2); }
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0.01) {
      ball.mesh.rotation.x += (v.z / ball.r) * dt;
      ball.mesh.rotation.z -= (v.x / ball.r) * dt;
    }
    if (sp < 0.08 && !ball.inAir) ball.idle += dt; else ball.idle = 0;
    // Si quedó olvidada lejos de la zona de juego, vuelve sola (o cerca tuyo si estás explorando el mundo abierto).
    const exploring = !up && Math.hypot(player.pos.x, player.pos.z) > GARDEN_RADIUS - 4;
    const playCenter = up ? SKY_TERRACE : exploring ? wildCenter : MEADOW;
    const playRad = up ? SKY_TERRACE_R + 4 : MEADOW_R + 3;
    if (ball.idle > 25 && dist2(ball.pos, playCenter) > playRad && dist2(ball.pos, player.pos) > 8) {
      fx.emit(ball.pos, new THREE.Color(1.3, 1.5, 0.5), 12, { up: 1 });
      ball.pos.set(playCenter.x + (R() - 0.5) * 2.5, 1.6, playCenter.z + (R() - 0.5) * 2.5);
      ball.vel.set(0, 0, 0);
      ball.thrower = null;
      ball.idle = 0;
    }
  }

  // ---------- armar la manada en cada uno de los 99 pisos ----------
  function spawnAgent(look, info, role) {
    const a = makeAgent(look, info);
    a.role = role;
    scene.add(a.pet.group);
    pickables.push(a.pet.hit);
    attachSteps(a);
    return a;
  }
  function removeAgent(a) {
    stopSeek(a);
    if (ball.held === a) dropBall(a, 0);
    scene.remove(a.pet.group);
    const i = pickables.indexOf(a.pet.hit);
    if (i >= 0) pickables.splice(i, 1);
    a.pet.dispose();
    a.label?.material.map.dispose();
    a.label?.material.dispose();
  }

  let packKey = '';
  let lastMemorials = [];
  let lastExcludeId = null;
  function setPack(memorials = lastMemorials, excludeId = lastExcludeId, floor = currentFl) {
    lastMemorials = memorials;
    lastExcludeId = excludeId;
    currentFl = floor;
    up = floor > 0;
    // En cada piso juegan las huellitas de ese piso, las del muro y espíritus propios del piso.
    const all = memorials.filter((m) => m.id !== excludeId);
    const onThisFloor = all.filter((m) => (floor === 0 ? (m.featured || (m.slot >= 0 && Math.floor(m.slot / SLOTS_PER_FLOOR) === 0)) : (m.slot >= 0 && Math.floor(m.slot / SLOTS_PER_FLOOR) === floor)));
    const otherFloor = all.filter((m) => !onThisFloor.includes(m)).sort((a, b) => (b.candles || 0) - (a.candles || 0));
    const rotated = otherFloor.length
      ? otherFloor.slice((floor * 3) % otherFloor.length).concat(otherFloor.slice(0, (floor * 3) % otherFloor.length))
      : [];
    // Los compañeros vivos vienen sólo al jardín, siempre al lado de su amigo en la lista (así no cambian de zona si lo sacás a pasear).
    const friends = up ? [] : FRIENDS.filter((f) => memorials.some((m) => m.id === f.of));
    const rest = [...onThisFloor, ...rotated];
    const chosen = [...rest.splice(0, 1), ...friends, ...rest].slice(0, maxPack);
    let idx = 0;
    while (chosen.length < maxPack) {
      const isCat = idx % 4 === 3;
      chosen.push({ id: `espiritu-p${floor}-${idx}`, species: isCat ? 'gato' : 'perro', name: '' });
      idx++;
    }
    // En el jardín: el Prado (más o menos 4 de cada 10), la plazoleta, el campo y el césped.
    const meadowCount = Math.round(maxPack * 0.38);
    const plazaCount = Math.max(2, Math.round(maxPack * 0.25));
    const fieldCount = Math.max(2, Math.round(maxPack * 0.25));
    const zoneForIndex = (i) => {
      if (up) return i % 2 === 0 ? 'hall' : 'sky';
      if (i < meadowCount) return 'meadow';
      if (i < meadowCount + plazaCount) return 'plaza';
      if (i < meadowCount + plazaCount + fieldCount) return 'field';
      return 'lawn';
    };
    const key = `${floor}|` + chosen.map((m, i) => `${m.id}:${zoneForIndex(i)}:${m.look ? JSON.stringify(m.look) : ''}`).join('|');
    if (key === packKey) return;
    packKey = key;
    // Armar cada espíritu cuesta unos milisegundos y son hasta 16: los primeros aparecen ya y el resto, uno por cuadro.
    const keep = new Map(pack.map((a) => [a.d.key, a]));
    const next = [];
    let made = 0;
    arriving = [];
    chosen.forEach((m, i) => {
      const zone = zoneForIndex(i);
      const k = `${floor}:${m.id}:${zone}:${m.look ? JSON.stringify(m.look) : ''}`;
      let a = keep.get(k);
      if (a) keep.delete(k);
      else {
        const make = () => {
          const b = spawnAgent(lookFor(m), { name: m.name, memorialId: m.featured || m.of || m.candles !== undefined ? m.id : null, friend: !!m.of, zone, pal: m.pal, nap: m.nap }, 'pack');
          b.d.key = k;
          if (zone === 'field') b.d.home = fieldHomes[i % fieldHomes.length];
          b.pos.copy(zonePoint(b));
          b.pos.y = groundY(b.pos.x, b.pos.z, up);
          go(b, 'idle');
          return b;
        };
        if (made++ >= 3) { arriving.push(make); return; }
        a = make();
      }
      next.push(a);
    });
    for (const a of keep.values()) removeAgent(a);
    pack.length = 0;
    pack.push(...next);
    // Al llegar al jardín, los compañeros están durmiendo la siesta en la mantita.
    if (!up) {
      const a = pack.find((q) => q.pal && !q.d.met && palOf(q));
      if (a) { const b = palOf(a); if (!b.d.met) startNap(a, b, true); a.d.met = b.d.met = true; }
    }
    if (!ball.held || ball.held.role === 'pack') {
      if (ball.held) dropBall(ball.held, 0);
      const bc = up ? SKY_TERRACE : MEADOW;
      ball.pos.set(bc.x + 1.2, groundY(bc.x + 1.2, bc.z - 0.8, up) + ball.r, bc.z - 0.8);
      ball.vel.set(0, 0, 0);
    }
  }

  // ---------- pasear ----------
  // `far`: el reencuentro (aparece a unos metros y viene corriendo); si no hay lugar libre, aparece al lado tuyo.
  function walk(m, from, { far = false } = {}) {
    if (companion) { removeAgent(companion); companion = null; }
    if (!m) return null;
    const a = spawnAgent(lookFor(m), { name: m.name, memorialId: m.id, pal: m.pal, nap: m.nap }, 'companion');
    companion = a;
    a.owner = player;
    a.fade = 0;
    // Aparece como una lucecita que viaja desde su marco hasta vos.
    const start = from ? from.clone() : player.pos.clone().setY(1.5);
    // Aparece adelante tuyo (en el paseo va adelante, con la correa).
    const end = new THREE.Vector3(player.pos.x + Math.sin(player.heading) * 1.6, 0, player.pos.z + Math.cos(player.heading) * 1.6);
    let reunion = false;
    if (far) {
      for (const [da, r] of [[0, 9], [0.35, 9], [-0.35, 9], [0.7, 8], [-0.7, 8], [0, 6.5], [0.5, 6], [-0.5, 6]]) {
        const h = player.heading + da;
        let free = true;
        for (let q = 1.2; q <= r && free; q += 0.6) {
          const x = player.pos.x + Math.sin(h) * q;
          const z = player.pos.z + Math.cos(h) * q;
          if (blocked(x, z, 0.3) || (!up && inWater(x, z))) free = false;
        }
        if (!free) continue;
        end.set(player.pos.x + Math.sin(h) * r, 0, player.pos.z + Math.cos(h) * r);
        reunion = true;
        break;
      }
    }
    if (blocked(end.x, end.z, 0.25)) end.copy(player.pos);
    end.y = groundY(end.x, end.z, up);
    a.pos.copy(end);
    a.heading = reunion ? Math.atan2(player.pos.x - end.x, player.pos.z - end.z) : player.heading;
    a.d.orb = { start, end: end.clone().setY(end.y + 0.5), t: 0 };
    go(a, reunion ? 'reunion' : 'follow');
    return a;
  }

  // Tirar la pelota hacia adelante (desde la mano del personaje).
  function throwBall(from, heading, power = 1) {
    if (ball.held) {
      const h = ball.held;
      ball.held = null;
      if (h.state === 'carry') go(h, h.role === 'pack' ? 'idle' : 'follow');
    }
    ball.mesh.visible = true;
    ball.pos.copy(from);
    ball.vel.set(Math.sin(heading) * 6.5 * power, 4.3 * power, Math.cos(heading) * 6.5 * power);
    ball.thrower = 'player';
    ball.idle = 0;
    fx.emit(from, new THREE.Color(1.3, 1.6, 0.5), 6, { up: 0.4 });
    if (companion && companion.fade > 0.5) { companion.role = 'companion'; go(companion, 'ball'); }
    for (const a of pack) if (a.kind === 'perro' && dist2(a.pos, from) < 16 && !a.pet.anim.busy && R() < 0.65) go(a, 'ball');
  }

  function setRemote(list) {
    const seen = new Set();
    for (const o of list) {
      if (!o.pet) continue;
      const key = `${o.sid}:${JSON.stringify(o.pet)}`;
      seen.add(o.sid);
      let a = remotes.get(o.sid);
      if (a && a.d.key !== key) { removeAgent(a); remotes.delete(o.sid); a = null; }
      if (!a) {
        // Si pasea a una destacada (Luca), se la ve tal cual es.
        const star = o.pet.id && FEATURED.find((f) => f.id === o.pet.id);
        a = spawnAgent(lookFor(star || { id: `${o.sid}-${o.pet.n}`, name: o.pet.n, species: o.pet.sp, look: o.pet }), { name: o.pet.n }, 'remote');
        a.d.key = key;
        a.owner = { pos: o.pos, heading: 0, moving: false, still: 0, vel: new THREE.Vector3(), last: o.pos.clone() };
        a.pos.set(o.pos.x + 1, 0, o.pos.z);
        remotes.set(o.sid, a);
        go(a, 'follow');
      }
      a.owner.pos = o.pos;
    }
    for (const [sid, a] of remotes) if (!seen.has(sid)) { removeAgent(a); remotes.delete(sid); }
  }

  const allAgents = () => [...pack, ...(companion ? [companion] : []), ...remotes.values()];

  // ---------- la correa ----------
  // Una soga roja que va de tu mano al collar: floja cuando camina cerca, tirante si se adelanta.
  // Se suelta sola cuando sale a buscar la pelota o se va a jugar.
  // La correa (leash.js) va siempre que pasean juntos: también cuando olfatea, busca una cosita o se adelanta. Sólo se suelta
  // si se va lejos, a buscar la pelota, en el trineo o antes del reencuentro.
  const rope = createLeash(scene);
  const FREE = new Set(['ride', 'hop', 'reunion', 'ball', 'carry', 'snowhunt', 'zoomies', 'chase', 'wrestle', 'tug', 'roll', 'tailchase']);
  const leashA = new THREE.Vector3();
  const leashB = new THREE.Vector3();
  let handFn = null;
  const floorAt = (x, z) => groundY(x, z, up);
  function updateLeash(dt) {
    const a = companion;
    if (!a || !handFn) { rope.update(dt, null, null, false); return; }
    handFn(leashA);
    a.pet.collarWorld(leashB);
    rope.update(dt, leashA, leashB, a.fade > 0.8 && !a.d.orb && a.role === 'companion' && !FREE.has(a.state) && !(a.state === 'led' && a.d.cue?.loose), floorAt, camera);
  }

  // En todos los pisos (del jardín 1 al cielo 99) juegan espíritus: en el salón y en la terraza de nubes.
  let up = false;
  function setUp(v, floor = v ? Math.max(1, currentFl) : 0) {
    up = v;
    if (bFly.visible) bFly.visible = false;
    if (tugRope.visible) tugRope.visible = false;
    if (companion?.role === 'joined') { companion.role = 'companion'; go(companion, 'follow'); }
    if (floor !== currentFl) setPack(lastMemorials, lastExcludeId, floor);
  }

  return {
    get pickables() {
      return pickables;
    },
    ball,
    get companion() { return companion; },
    get pack() { return pack; },
    setQuality(quality) {
      maxPack = quality.grass >= 15000 ? 16 : quality.grass >= 10000 ? 12 : 8;
      setPack();
    },
    setPack(memorials, excludeId, floor = currentFl) { setPack(memorials, excludeId, floor); },
    setFloor(floor, memorials = lastMemorials, excludeId = lastExcludeId) { setPack(memorials, excludeId, floor); },
    setUp,
    walk,
    throwBall,
    setRemote,
    on(type, fn) { listeners[type]?.push(fn); },
    splash(x, z, strength = 1) { fx.splash(x, z, strength); },
    sparkle(p, color = new THREE.Color(1.6, 1.2, 0.8), n = 18) { fx.emit(p, color, n, { spread: 0.5, up: 1, speed: 0.8, sz: 0.06 }); },
    spiritOf(obj) { return allAgents().find((a) => a.pet.hit === obj) || null; },
    set pawPrint(fn) { pawPrint = fn; },
    set petalStep(fn) { petalStep = fn; },
    poke(a) {
      if (!a || a.pet.anim.busy) return;
      if (a.state === 'carry' && ball.held === a) { dropBall(a, 0); }
      if (a.state === 'siesta' && a.d.nap.ph === 2) {
        // Dormidos se los acaricia sin despertarlos.
        a.d.nap.petT = 3.4;
        fx.emit(tmp.copy(a.pos).setY(0.35 * a.s), a.rim, 8, { spread: 0.3, up: 0.5, speed: 0.25 });
        return;
      }
      go(a, 'poked');
    },
    // Los que duermen la siesta juntos a tu lado (o null).
    napping(p, r = 2.2) {
      const a = pack.find((q) => q.state === 'siesta' && q.d.nap.ph === 2 && q.d.nap.pal.d.nap?.ph === 2 && dist2(q.pos, p) < r);
      return a ? [a, a.d.nap.pal] : null;
    },
    startNap(now) { const a = pack.find((q) => palOf(q)); if (a) startNap(a, palOf(a), now); return !!a; }, // (para probar)
    // Se sienta para que lo acaricies, te mira y mueve la cola.
    cuddle(a, pose = null) {
      if (!a) return;
      if (a === companion) a.role = 'companion'; // si se había ido a jugar, vuelve con vos
      if (ball.held === a) dropBall(a, 0);
      go(a, 'present', a.owner || player);
      a.dur = 5.6;
      a.d.petted = !pose; // cierra los ojos de gusto; para la foto, en cambio, sonríe y mira a la cámara
      a.d.pose = pose;
      fx.emit(tmp.copy(a.pos).setY(0.6 * a.s), a.rim, 10, { spread: 0.3, up: 0.6, speed: 0.3 });
    },
    // Bolas de nieve: a quiénes se les puede pegar (salen corriendo contentos) y quiénes corren a buscarla.
    snowTargets() { return allAgents().filter((a) => a.fade > 0.8 && !a.d.orb && a.state !== 'ride' && a !== companion && dist2(a.pos, player.pos) < 16).map((a) => ({ pos: a.pos, r: 0.3 * a.s + 0.08, y: 0.35 * a.s, h: 0.95 * a.s, spirit: a })); },
    snowed(a) {
      a.pet.anim.trigger('shake');
      if (free(a) || a.state === 'rest') go(a, 'zoomies');
    },
    chaseSnow(at) {
      const c = companion;
      if (c && c.role === 'companion' && c.fade > 0.8 && !c.d.orb && c.kind !== 'otro' && (c.state === 'follow' || c.state === 'present' || c.state === 'snowhunt')) go(c, 'snowhunt', at);
      for (const a of pack) if (a.kind === 'perro' && free(a) && dist2(a.pos, at) < 11 && R() < 0.55) go(a, 'snowhunt', at);
    },
    // Que tu mascota salga a buscar algo y te lo traiga. `item`: { id, mesh }. Falso si ahora está en otra cosa.
    seek(item) {
      if (!companion || companion.role !== 'companion' || companion.state !== 'follow' || companion.d.orb || companion.fade < 1 || dist2(companion.pos, player.pos) > 6) return false;
      go(companion, 'seek', item);
      return true;
    },
    // El guion de una historia: mueve a tu mascota con `cue`; null la devuelve a tu lado. Falso si ahora no puede.
    direct(cue) {
      const c = companion;
      if (!c) return false;
      if (!cue) { c.d.cue = null; if (c.state === 'led') go(c, 'follow'); return true; }
      if (c.d.orb || c.fade < 0.5 || c.state === 'ride') return false;
      c.d.cue = cue;
      if (c.state !== 'led') { c.role = 'companion'; if (ball.held === c) dropBall(c, 0); go(c, 'led'); }
      return true;
    },
    // Tierra o nieve que vuela al escarbar.
    digPuff() { if (companion) fx.emit(companion.pet.pawWorld(R() < 0.5 ? 0 : 1, tmp2), digColor, 3, { spread: 0.16, up: 0.75, speed: 0.6, sz: 0.036, lifeT: 0.6 }); },
    setDigColor(r, g, b) { digColor.setRGB(r, g, b); },
    // Subir a tu mascota al trineo (se sienta a tu lado) y bajarla al lado tuyo.
    seat(seat) {
      if (!companion) return false;
      if (companion.state === 'ride' && companion.d.seat === seat) return true; // ya subió de un salto
      if (ball.held === companion) dropBall(companion, 0);
      companion.role = 'companion';
      fx.emit(tmp.copy(companion.pos).setY(companion.pos.y + 0.4), companion.rim, 14, { up: 1 });
      go(companion, 'ride', seat);
      return true;
    },
    // Salta con vos: cada especie a su manera (el gato más alto, el conejo a los rebotes).
    leap(k = 1, delay = 0.12) {
      const go1 = (a, wait, h) => setTimeout(() => {
        if (a.fade < 0.5 || a.pet.anim.busy || ['ride', 'hop', 'seek', 'reunion', 'led', 'present'].includes(a.state) || a.d.swim) return;
        const cat = a.kind === 'gato';
        const d = cat ? 0.62 : a.kind === 'perro' ? 0.54 : 0.48;
        a.want = {};
        a.excite = 1;
        a.pet.anim.trigger('jump', { h: h * (cat ? 0.75 : a.kind === 'perro' ? 0.55 : 0.6), d });
        setTimeout(() => say('landed', a), (d + 0.12) * 1000);
      }, wait * 1000);
      const c = companion;
      if (c && c.role === 'companion' && dist2(c.pos, player.pos) < 9) go1(c, delay, k);
      // Los que juegan cerca se contagian.
      for (const a of pack) if (a !== c && ['idle', 'watch', 'wander', 'greet'].includes(a.state) && dist2(a.pos, player.pos) < 5 && R() < 0.45) go1(a, 0.2 + R() * 0.5, k * 0.8);
    },
    // Una mariposa en la nariz: se queda quietita y bizquea para mirarla. `off` = se fue (y a veces, estornuda).
    // Una mascota quieta y cerca tuyo, para que se le pose una mariposa.
    calm() {
      const ok = (a) => a && a.fade > 0.9 && !a.d.orb && !a.d.swim && ['follow', 'idle', 'watch', 'rest'].includes(a.state) && a.speed < 0.15 && !a.pet.anim.busy && dist2(a.pos, player.pos) < 5;
      if (companion) return companion.role === 'companion' && ok(companion) ? companion : null;
      return pack.find(ok) || null;
    },
    // Que se quede tranquila mientras la mariposa se acerca (que no salga a jugar justo ahora).
    hush(a) { a.cool.join = Math.max(a.cool.join || 0, 14); a.d.hushT = 6; },
    nose(a, off = false) {
      if (!off) { if (!['follow', 'idle', 'watch', 'rest'].includes(a.state)) return false; a.d.back = a.state; go(a, 'nose'); return true; }
      if (a.state === 'nose') a.d.bugGone = true;
      return true;
    },
    // Que salte hasta `to()` (y se siente en `seat`, si se le pasa). Ver el estado `hop`.
    hop(o) {
      const c = companion;
      if (!c || c.d.orb || c.fade < 0.5) return false;
      if (ball.held === c) dropBall(c, 0);
      c.role = 'companion';
      c.d.cue = null;
      go(c, 'hop', o);
      return true;
    },
    unseat(pos) {
      if (!companion || companion.state !== 'ride') return;
      companion.pos.set(pos.x, groundY(pos.x, pos.z, up), pos.z);
      companion.d.seat = null;
      companion.pet.anim.trigger('jump', { h: 0.3, d: 0.5 });
      go(companion, 'follow');
    },
    // Traerla al lado tuyo de una (al entrar y salir de una casita).
    bring(x, z) {
      if (!companion) return;
      if (ball.held === companion) dropBall(companion, 0);
      companion.pos.set(x, groundY(x, z, up), z);
      go(companion, 'follow');
    },
    call() {
      if (!companion) return;
      companion.role = 'companion';
      if (ball.held === companion) dropBall(companion, 0);
      go(companion, 'called');
    },
    dance(sec) {
      const c = companion;
      if (!c || c.d.orb || c.fade < 0.6 || ['ride', 'hop', 'reunion', 'led'].includes(c.state)) return null;
      if (ball.held === c) dropBall(c, 0);
      c.role = 'companion';
      go(c, 'dance', sec);
      return c;
    },
    treat() {
      if (!companion) return;
      companion.role = 'companion';
      if (ball.held === companion) dropBall(companion, 0);
      go(companion, 'poked');
      fx.emit(tmp.copy(companion.pos).setY(companion.pos.y + 0.55 * companion.s), new THREE.Color(1.9, 1.35, 0.7), 24, { spread: 0.45, up: 1.15, speed: 0.85, sz: 0.065 });
    },
    // El personaje: posición, rumbo y si se está moviendo (para que el acompañante lo siga).
    // De dónde sale la correa (la mano de tu personaje).
    setHand(fn) { handFn = fn; },
    get leash() { return rope; },
    set camera(c) { camera = c; },
    setPlayer(pos, heading, moving, dt) {
      player.vel.subVectors(pos, player.pos).divideScalar(Math.max(dt, 1e-3));
      player.pos.copy(pos);
      player.heading = heading;
      player.moving = moving;
      player.still = moving || player.vel.lengthSq() > 0.1 ? 0 : player.still + dt;
    },
    update(dt, cam) {
      if (arriving.length) pack.push(arriving.shift()());
      camPos = cam;
      // En el mundo abierto infinito, los espíritus de la zona 'lawn' van apareciendo en los claros por donde caminás.
      if (!up && Math.hypot(player.pos.x, player.pos.z) > GARDEN_RADIUS - 6) {
        const aheadX = player.pos.x + Math.sin(player.heading) * 14;
        const aheadZ = player.pos.z + Math.cos(player.heading) * 14;
        if (Math.hypot(aheadX - wildCenter.x, aheadZ - wildCenter.z) > 22) {
          wildCenter.set(aheadX, 0, aheadZ);
        }
        for (const a of pack) {
          if ((a.zone === 'lawn' || a.zone === 'field') && dist2(a.pos, player.pos) > 46) {
            const p = zonePoint(a);
            if (!blocked(p.x, p.z, 0.3)) {
              a.pos.set(p.x, groundY(p.x, p.z, up), p.z);
              a.goal = null;
              a.fade = 0;
              go(a, R() < 0.5 ? 'zoomies' : 'wander');
            }
          }
        }
      } else {
        wildCenter.copy(LAWN);
      }
      for (const a of remotes.values()) {
        const o = a.owner;
        const moved = o.pos.distanceTo(o.last);
        o.vel.subVectors(o.pos, o.last).divideScalar(Math.max(dt, 1e-3));
        if (moved > 0.002) { o.heading = Math.atan2(o.pos.x - o.last.x, o.pos.z - o.last.z); o.still = 0; o.moving = true; } else { o.still += dt; o.moving = o.still < 0.3; }
        o.last.copy(o.pos);
      }
      for (const a of allAgents()) {
        if (a.d.orb) {
          // Lucecita en arco desde el marco; al llegar, se materializa.
          const ob = a.d.orb;
          ob.t += dt / 1.3;
          const k = Math.min(1, ob.t);
          tmp.lerpVectors(ob.start, ob.end, k);
          tmp.y += Math.sin(Math.PI * k) * 2.2;
          fx.emit(tmp, a.rim, 3, { spread: 0.12, up: 0.1, speed: 0.15, sz: 0.07, lifeT: 0.8 });
          if (k >= 1) {
            a.d.orb = null;
            fx.emit(tmp.copy(a.pos).setY(0.45 * a.s), a.rim, 40, { spread: 0.5, up: 1.2, speed: 1.2, sz: 0.06 });
            if (a.state !== 'reunion') a.pet.anim.trigger('jump', { h: 0.35, d: 0.55 });
            say('arrived', a);
          }
          a.pet.setOpacity(0);
          a.pet.group.rotation.y = a.heading;
          continue;
        }
        if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt * 1.8); a.pet.setOpacity(a.fade); }
        think(a, dt);
        if (a.state === 'ride' && a.d.seat) {
          // Llega al asiento y se acomoda mirando para adelante, sin aparecer de golpe.
          const q = a.d.sit;
          q.t += dt;
          const far0 = q.from.distanceToSquared(a.d.seat.pos) > 64;
          const k = far0 ? 1 : Math.min(1, q.t / (a.d.seat.run ? 0.8 : 0.45));
          const e = k * k * (3 - 2 * k);
          a.pos.lerpVectors(q.from, a.d.seat.pos, e);
          a.d.sitYaw = wrap(q.yaw - a.d.seat.heading) * (1 - e);
          a.heading = a.d.seat.heading + a.d.sitYaw;
          a.speed = (a.d.seat.run || 0) * a.s;
          a.turn = 0;
        } else if (a.state === 'hop') hopStep(a, dt);
        else move(a, dt);
        // Lejos de la cámara (y sin ser tu mascota), la animación se calcula unas 8 veces por segundo.
        a.d.animAcc = (a.d.animAcc || 0) + dt;
        const far = a.role === 'pack' && a.pos.distanceToSquared(camPos) > FAR2;
        a.pet.setFur(a.pos.distanceToSquared(camPos) < FUR2);
        if (!far || a.d.animAcc > 0.12) {
          animate(a, Math.min(a.d.animAcc, 0.15));
          a.d.animAcc = 0;
        } else a.pet.group.rotation.y = a.heading;
        // En el trineo, gira con él (en la vuelta al mundo y la pirueta queda patas para arriba, bien sentadito).
        if (a.state === 'ride' && a.d.seat?.quat) a.pet.group.quaternion.copy(a.d.seat.quat).multiply(hopQ.setFromAxisAngle(UP_Y, a.d.sitYaw || 0));
      }
      tagAlong(dt);
      updateBall(dt);
      updateLeash(dt);
      fx.update(dt);
    },
  };
}
