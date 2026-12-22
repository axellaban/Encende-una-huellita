// Bolas de nieve y polvo de nieve: el vaho de la respiración, lo que salta al pegar y la estela de la bola en el aire.
// Dos dibujos en total (un InstancedMesh y un Points), todo con cupo fijo: sirve igual en el celular. Sólo en Navidad.
import * as THREE from 'three';
import { DAY_U } from './daylight.js';

const BALLS = 10;
const N = 220;
const G = 9.8;

export function createSnowballs(scene, { pixelRatio = 1, groundAt, solid, water }) {
  // ---------- polvo ----------
  const pos = new Float32Array(N * 3).fill(-999);
  const aux = new Float32Array(N * 2); // tamaño, opacidad
  const P = Array.from({ length: N }, () => ({ life: 0 }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aux', new THREE.BufferAttribute(aux, 2).setUsage(THREE.DynamicDrawUsage));
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uH: { value: 800 * pixelRatio }, uDay: DAY_U.uDay },
    vertexShader: `attribute vec2 aux; uniform float uH; varying float vA;
      void main(){ vA = aux.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(160.0, aux.x * uH / max(0.3, -mv.z)); }`,
    fragmentShader: `uniform float uDay; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.15, 1.0, d)) * vA; if (a < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.62, 0.68, 0.88), vec3(0.93, 0.95, 1.0), uDay), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dust.frustumCulled = false;
  dust.renderOrder = 4;
  dust.userData.noSnow = true;
  scene.add(dust);
  let next = 0;
  const rnd = (k) => (Math.random() - 0.5) * 2 * k;
  function puff(x, y, z, { vx = 0, vy = 0, vz = 0, size = 0.05, life = 0.6, a = 0.8, g = 0, grow = 0, floor = -99 } = {}) {
    const i = next;
    next = (next + 1) % N;
    Object.assign(P[i], { life, max: life, vx, vy, vz, size, a, g, grow, floor });
    pos.set([x, y, z], i * 3);
  }
  function burst(p, n = 26, k = 1) {
    const f = groundAt(p.x, p.z) + 0.02;
    for (let i = 0; i < n; i++) {
      const s = (0.8 + Math.random() * 2) * k;
      const a = Math.random() * Math.PI * 2;
      puff(p.x + rnd(0.04), p.y + rnd(0.04), p.z + rnd(0.04), { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 0.6 + Math.random() * 2.2 * k, size: 0.018 + Math.random() * 0.035, life: 0.5 + Math.random() * 0.4, a: 0.95, g: G * 0.8, floor: f });
    }
    // La nubecita que queda flotando.
    for (let i = 0; i < 6; i++) puff(p.x + rnd(0.1), p.y + rnd(0.1), p.z + rnd(0.1), { vx: rnd(0.35), vy: 0.15 + Math.random() * 0.25, vz: rnd(0.35), size: 0.2, grow: 0.5, life: 0.9, a: 0.22 });
  }

  // ---------- bolas ----------
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 2), new THREE.MeshLambertMaterial({ color: '#eef3ff', emissive: '#3a4660' }), BALLS);
  mesh.frustumCulled = false;
  mesh.userData.noSnow = true;
  mesh.count = 0;
  scene.add(mesh);
  const balls = [];
  const M = new THREE.Matrix4();
  const T = new THREE.Vector3();

  return {
    puff,
    burst,
    get flying() { return balls.length; },
    // Sale de la mano hacia donde mirás; si hay alguien cerca de esa línea (`targets`: { pos, r, y, hit }), apunta sola.
    throw(from, heading, targets = [], mine = true) {
      let best = null;
      let bs = 0.62;
      for (const t of targets) {
        if (t.me && mine) continue;
        const dx = t.pos.x - from.x;
        const dz = t.pos.z - from.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.2 || d > 15) continue;
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - heading), Math.cos(Math.atan2(dx, dz) - heading)));
        const s = off + d * 0.012;
        if (s < bs) { bs = s; best = t; }
      }
      const v = new THREE.Vector3(Math.sin(heading) * 8.6, 3.9, Math.cos(heading) * 8.6);
      if (best) {
        T.copy(best.pos);
        T.y += best.y ?? 0.5;
        const tt = Math.max(0.35, Math.hypot(T.x - from.x, T.z - from.z) / 10.5);
        v.set((T.x - from.x) / tt, (T.y - from.y) / tt + 0.5 * G * tt, (T.z - from.z) / tt);
      }
      if (balls.length >= BALLS) balls.shift();
      balls.push({ p: from.clone(), v, t: 0, trail: 0, mine, aimed: !!best });
      // Dónde va a caer (para que tu mascota corra a buscarla).
      const h = Math.max(0, from.y - groundAt(from.x, from.z));
      const tl = (v.y + Math.sqrt(v.y * v.y + 2 * G * h)) / G;
      return { target: best, landing: new THREE.Vector3(from.x + v.x * tl, 0, from.z + v.z * tl) };
    },
    // `targets` son los mismos de arriba. `onHit(target | null, punto, mía)`; con null, pegó en el piso, un muro o el agua.
    update(dt, targets, onHit) {
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.t += dt;
        // Pasos cortos: si el cuadro es largo, la bola no atraviesa a nadie.
        const steps = Math.max(1, Math.ceil((dt * b.v.length()) / 0.22));
        let done = null;
        for (let s = 0; s < steps && !done; s++) {
          const h = dt / steps;
          b.v.y -= G * h;
          b.p.addScaledVector(b.v, h);
          const f = groundAt(b.p.x, b.p.z);
          const wet = water(b.p.x, b.p.z);
          for (const t of targets) if (!(t.me && b.mine) && Math.hypot(t.pos.x - b.p.x, t.pos.z - b.p.z) < t.r && b.p.y > t.pos.y - 0.1 && b.p.y < t.pos.y + (t.h ?? 1)) { done = { t }; break; }
          if (!done && b.p.y <= f + 0.04) { b.p.y = f + 0.04; done = { t: null, wet }; }
          if (!done && b.t > 0.12 && b.p.y < f + (b.aimed ? 0.5 : 2.1) && !wet && solid(b.p.x, b.p.z)) done = { t: null, wall: true };
        }
        if (!done && b.t > 5) done = { t: null };
        if (done) {
          balls.splice(i, 1);
          if (!done.wet) burst(b.p, done.t ? 34 : 24);
          onHit?.(done.t, b.p, b.mine);
          continue;
        }
        b.trail -= dt;
        if (b.trail < 0) { b.trail = 0.03; puff(b.p.x, b.p.y, b.p.z, { size: 0.035, life: 0.4, a: 0.5, vy: -0.2 }); }
      }
      mesh.count = balls.length;
      balls.forEach((b, i) => mesh.setMatrixAt(i, M.makeRotationX(b.t * 14).setPosition(b.p)));
      if (balls.length) mesh.instanceMatrix.needsUpdate = true;
      let live = false;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.life <= 0) continue;
        live = true;
        p.life -= dt;
        if (p.life <= 0) { aux[i * 2 + 1] = 0; pos[i * 3 + 1] = -999; continue; }
        p.vy -= p.g * dt;
        pos[i * 3] += p.vx * dt;
        pos[i * 3 + 1] += p.vy * dt;
        pos[i * 3 + 2] += p.vz * dt;
        if (pos[i * 3 + 1] < p.floor) { pos[i * 3 + 1] = p.floor; p.vx = p.vz = p.vy = 0; }
        const k = p.life / p.max;
        aux[i * 2] = p.size + p.grow * (1 - k);
        aux[i * 2 + 1] = p.a * Math.min(1, k * 1.8) * Math.min(1, (1 - k) * 12);
      }
      dust.visible = live;
      if (live) { geo.attributes.position.needsUpdate = true; geo.attributes.aux.needsUpdate = true; }
    },
  };
}
