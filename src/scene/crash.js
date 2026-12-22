// Estrellarse con el trineo (sólo volando con el turbo a fondo, lejos del jardín: ver sleighride.js).
// El trineo rebota, da vueltas, se parte y queda prendido fuego en la nieve; vos salís volando y quedás tirado. Los renos
// no se lastiman: se sueltan y se van galopando por el aire. Tu mascota tampoco: es un espíritu (la escena está en main.js).
// Todo se arma una vez y queda guardado; `arm()` lo dibuja lejos al despegar, así compila antes y el golpe no traba.
import * as THREE from 'three';
import { uTime } from './world.js';

const PIECES = 26;
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export function createCrash({ root, rig, sleigh, team, reins, lamps, tint, ground, flame, glowTex, S, reduced }) {
  const g = new THREE.Group();
  g.name = 'choque';
  g.visible = false;
  g.userData.noSnow = true;
  root.add(g);

  // Astillas: tablas rojas, molduras doradas y un pedazo de patín.
  const wood = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), PIECES);
  wood.frustumCulled = false;
  const bits = [];
  const col = new THREE.Color();
  for (let i = 0; i < PIECES; i++) {
    wood.setColorAt(i, col.set(['#9c1c1c', '#b3261f', '#6b3a1c', '#e0a83c', '#4a2712'][i % 5]));
    bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(0.07 + Math.random() * 0.12, 0.03 + Math.random() * 0.03, 0.25 + Math.random() * 0.55), rest: false });
  }
  g.add(wood);

  // Llamas (el mismo shader de la fogata) y el resplandor en la nieve.
  const fire = new THREE.Group();
  g.add(fire);
  const flames = [];
  [[0, 0, 1.5, 2.3], [-0.75, 0.2, 1.0, 1.5], [0.7, -0.25, 1.1, 1.7], [0.2, 0.55, 0.8, 1.1], [-0.3, -0.6, 0.9, 1.3]].forEach(([x, z, w, h], i) => {
    const m = flame();
    // Sobre la nieve clara, sumar luz da blanco: estas llamas tapan un poco lo de atrás y quedan naranjas.
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.uniforms.uSeed.value = 0.17 + i * 0.21;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m);
    q.position.set(x, 0, z);
    q.userData.size = [w, h];
    q.frustumCulled = false;
    q.renderOrder = 6;
    fire.add(q);
    flames.push(q);
  });
  // El charco de luz: una malla que se acomoda a la ladera y multiplica la nieve (la tiñe de naranja, no la lava).
  const POOL = 13;
  const PR = 12;
  const poolMat = new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vQ; void main(){ float a = clamp(1.0 - length(vQ), 0.0, 1.0); a = a * a; gl_FragColor = vec4(vec3(1.7, 0.4, 0.0) * a * uK, 1.0); }',
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(POOL, POOL, PR, PR).rotateX(-Math.PI / 2), poolMat);
  function layPool(x, z) {
    const pa = pool.geometry.attributes.position;
    for (let n = 0; n < pa.count; n++) pa.setY(n, ground(x + pa.getX(n), z + pa.getZ(n)) + 0.1);
    pa.needsUpdate = true;
  }
  pool.frustumCulled = false;
  pool.renderOrder = 3;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.2, 0.5, 0.16), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  halo.frustumCulled = false;
  fire.add(pool, halo);

  // Una sola nube de puntos: nieve que salta con el golpe (0), chispas (1) y humo (2).
  const NS = reduced ? 60 : 170;
  const NE = reduced ? 20 : 70;
  const NH = reduced ? 16 : 44;
  const N = NS + NE + NH;
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) seed.set([i < NS ? 0 : i < NS + NE ? 1 : 2, Math.random(), Math.random(), Math.random()], i * 4);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  pg.setAttribute('aS', new THREE.BufferAttribute(seed, 4));
  const pu = { uTime, uAge: { value: 0 }, uHit: { value: new THREE.Vector3(0, -5000, 0) }, uFire: { value: new THREE.Vector3(0, -5000, 0) }, uBurn: { value: 0 }, uPx: { value: 900 } };
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: pu, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform float uTime; uniform float uAge; uniform vec3 uHit; uniform vec3 uFire; uniform float uBurn; uniform float uPx;
      attribute vec4 aS; varying float vK; varying float vL; varying float vR;
      void main(){
        vec3 p; float size;
        vK = aS.x; vR = aS.y;
        float an = aS.y * 6.2832;
        if (aS.x < 0.5) {
          float t = uAge * (0.75 + aS.z * 0.5);
          float sp = 2.5 + aS.w * 8.5;
          p = uHit + vec3(cos(an) * sp * (1.0 - exp(-t * 1.6)) / 1.6, (3.0 + aS.z * 8.0) * t - 5.2 * t * t, sin(an) * sp * (1.0 - exp(-t * 1.6)) / 1.6);
          p.y = max(p.y, uHit.y - 0.6);
          vL = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.7, 2.1, t));
          size = 0.05 + aS.w * aS.w * 0.3 + t * 0.22;
        } else if (aS.x < 1.5) {
          float t = fract(uTime * (0.35 + aS.z * 0.4) + aS.w);
          p = uFire + vec3(cos(an) * 0.7 * aS.w + sin(uTime * 2.0 + an) * 0.35 * t, 0.3 + t * (3.0 + aS.z * 3.5), sin(an) * 0.7 * aS.w + cos(uTime * 1.7 + an) * 0.35 * t);
          vL = uBurn * (1.0 - t);
          size = 0.06 + 0.05 * aS.z;
        } else {
          float t = fract(uTime * 0.16 + aS.w);
          p = uFire + vec3(cos(an) * 0.45 + t * t * 5.0, 1.3 + t * 9.0, sin(an) * 0.45 + t * t * 2.0);
          vL = uBurn * smoothstep(0.0, 0.12, t) * (1.0 - t);
          size = 0.8 + t * 3.6;
        }
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = vL < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
        gl_PointSize = min(size * uPx * projectionMatrix[1][1] / max(0.6, -v.z) * 0.5, 420.0);
      }`,
    fragmentShader: `varying float vK; varying float vL; varying float vR;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = clamp(1.0 - d, 0.0, 1.0);
        a = a * a * (3.0 - 2.0 * a) * vL;
        if (vK < 0.5) gl_FragColor = vec4(vec3(0.44, 0.52, 0.74) * a * 0.42, a * 0.42);
        else if (vK < 1.5) gl_FragColor = vec4(vec3(3.2, 1.3 + vR, 0.3) * a, 0.0);
        else gl_FragColor = vec4(vec3(0.075, 0.062, 0.075) * a * 0.75, a * 0.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dust.frustumCulled = false;
  dust.renderOrder = 7;
  g.add(dust);

  const c = { on: false, t: 0, vel: new THREE.Vector3(), w: new THREE.Vector3(), down: 0, rest: 0, hop: 0 };
  const thrown = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), yaw: 0, spin: 0, a: 0, landed: false };
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const e1 = new THREE.Euler(0, 0, 0, 'YXZ');
  const v1 = new THREE.Vector3();
  const M4 = new THREE.Matrix4();
  const slots = team.map((d) => d.r.position.clone());
  const runners = team.map(() => ({ v: new THREE.Vector3(), yaw: 0 }));
  let tint0 = null;
  let k = 0;

  function drawBits() {
    for (let i = 0; i < PIECES; i++) { const b = bits[i]; wood.setMatrixAt(i, M4.compose(b.p, b.q, b.s)); }
    wood.instanceMatrix.needsUpdate = true;
  }
  return {
    thrown,
    get on() { return c.on; },
    get t() { return c.t; },
    get wreck() { return fire.position; },
    // Dibujado lejos, para que compile mientras despegás.
    arm() {
      g.visible = true;
      for (const b of bits) b.p.set(0, -5000, 0);
      drawBits();
      fire.position.set(0, -5000, 0);
      pu.uHit.value.y = -5000;
      pu.uFire.value.y = -5000;
    },
    start(at, vel, kind) {
      c.on = true;
      c.t = 0;
      c.down = 0;
      c.rest = 0;
      k = 0;
      g.visible = true;
      tint0 = tint.clone();
      const sp = Math.max(12, Math.hypot(vel.x, vel.z));
      const fx = vel.x / (Math.hypot(vel.x, vel.z) || 1);
      const fz = vel.z / (Math.hypot(vel.x, vel.z) || 1);
      const wall = kind !== 'nieve'; // contra algo parado rebota para atrás; contra el piso, sigue de largo dando tumbos
      const back = wall ? -0.2 : 0.36;
      c.vel.set(fx * sp * back + (Math.random() - 0.5) * 3, 6 + Math.random() * 3, fz * sp * back + (Math.random() - 0.5) * 3);
      c.w.set((wall ? -1 : 1) * (4 + Math.random() * 2), (Math.random() - 0.5) * 3, 3 + Math.random() * 3);
      pu.uHit.value.copy(at);
      thrown.pos.copy(at).y += 0.8;
      thrown.vel.set(fx * sp * (wall ? -0.2 : 0.3) - fz * 2.9, 8.5, fz * sp * (wall ? -0.2 : 0.3) + fx * 2.9);
      thrown.yaw = Math.atan2(fx, fz) + Math.PI * 0.5;
      thrown.a = 0;
      thrown.spin = -7.4;
      thrown.landed = false;
      for (const b of bits) {
        b.p.copy(at).add(v1.set((Math.random() - 0.5) * 2, 0.4 + Math.random(), (Math.random() - 0.5) * 2));
        b.v.set(c.vel.x * 0.7 + (Math.random() - 0.5) * 11, 4 + Math.random() * 8, c.vel.z * 0.7 + (Math.random() - 0.5) * 11);
        b.w.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
        b.q.setFromEuler(e1.set(Math.random() * 6, Math.random() * 6, 0));
        b.rest = false;
      }
      // Los renos se sueltan y salen para arriba, cada uno para su lado.
      reins.visible = false;
      team.forEach((d, i) => {
        root.attach(d.r);
        const side = d.r.position.x * fz - d.r.position.z * fx > at.x * fz - at.z * fx ? 1 : -1;
        const yaw = Math.atan2(wall ? -fx : fx, wall ? -fz : fz) + side * (0.7 + i * 0.12);
        runners[i].yaw = yaw;
        runners[i].v.set(Math.sin(yaw) * (9 + i), 7 + i * 0.8, Math.cos(yaw) * (9 + i));
      });
      for (const l of lamps) l.visible = false;
    },
    update(dt, t) {
      if (!c.on) return;
      c.t += dt;
      pu.uAge.value = c.t;
      // El trineo a los tumbos.
      if (!c.rest) {
        c.vel.y -= 21 * dt;
        rig.position.addScaledVector(c.vel, dt);
        const wl = c.w.length();
        if (wl > 1e-4) rig.quaternion.premultiply(q1.setFromAxisAngle(v1.copy(c.w).divideScalar(wl), wl * dt));
        const gy = ground(rig.position.x, rig.position.z) + 0.55 * S;
        if (rig.position.y < gy) {
          rig.position.y = gy;
          c.hop++;
          c.vel.y = Math.abs(c.vel.y) * 0.3;
          c.vel.x *= 0.62;
          c.vel.z *= 0.62;
          c.w.multiplyScalar(0.55);
          if (c.vel.length() < 2.2 || c.t > 2.6) c.rest = 1e-3;
        }
      } else {
        // Se acomoda de costado, hundido en la nieve.
        c.rest = Math.min(1, c.rest + dt * 1.8);
        e1.setFromQuaternion(rig.quaternion, 'YXZ');
        q2.setFromEuler(e1.set(0.16, e1.y, 1.12));
        rig.quaternion.slerp(q2, Math.min(1, dt * 5));
        rig.position.y += (ground(rig.position.x, rig.position.z) + 0.42 * S - rig.position.y) * Math.min(1, dt * 5);
      }
      rig.updateMatrixWorld();
      // El fuego crece de a poco y tizna la madera.
      k = smooth(0.15, 1.7, c.t);
      fire.position.copy(rig.position).y -= 0.2;
      pu.uFire.value.copy(rig.position);
      pu.uBurn.value = k;
      const fl = 0.9 + 0.1 * Math.sin(t * 13) + 0.08 * Math.sin(t * 7.7 + 1);
      flames.forEach((q, i) => q.scale.set(q.userData.size[0] * (0.3 + 0.7 * k), Math.max(0.01, q.userData.size[1] * k * (fl + 0.1 * Math.sin(t * 9 + i * 2))), 1));
      poolMat.uniforms.uK.value = k * fl;
      pool.position.y = -fire.position.y;
      if (c.rest < 1) layPool(rig.position.x, rig.position.z);
      halo.position.y = 1.0;
      halo.scale.setScalar(0.1 + 6.5 * k * fl);
      halo.material.opacity = 0.3 * k;
      tint.copy(tint0).multiplyScalar(1 - 0.72 * smooth(1.2, 4.5, c.t));
      // Las astillas.
      for (const b of bits) {
        if (b.rest) continue;
        b.v.y -= 19 * dt;
        b.p.addScaledVector(b.v, dt);
        const wl = b.w.length();
        if (wl > 1e-4) b.q.premultiply(q1.setFromAxisAngle(v1.copy(b.w).divideScalar(wl), wl * dt));
        const gy = ground(b.p.x, b.p.z) + 0.04;
        if (b.p.y < gy) {
          b.p.y = gy;
          b.v.set(b.v.x * 0.45, Math.abs(b.v.y) * 0.28, b.v.z * 0.45);
          b.w.multiplyScalar(0.4);
          if (b.v.length() < 1) b.rest = true;
        }
      }
      drawBits();
      // Vos: una voltereta por el aire y de espaldas en la nieve.
      const T = thrown;
      if (!T.landed) {
        T.vel.y -= 17 * dt;
        T.pos.addScaledVector(T.vel, dt);
        T.a += T.spin * dt;
        const gy = ground(T.pos.x, T.pos.z);
        if (T.pos.y < gy + 0.2 && T.vel.y < 0) { T.landed = true; T.pos.y = gy + 0.2; T.slide = 1; }
        q1.setFromEuler(e1.set(T.a, T.yaw, 0));
        T.quat.copy(q1);
      } else {
        T.slide = Math.max(0, T.slide - dt * 1.7);
        T.pos.x += T.vel.x * T.slide * dt;
        T.pos.z += T.vel.z * T.slide * dt;
        T.pos.y += (ground(T.pos.x, T.pos.z) + 0.16 - T.pos.y) * Math.min(1, dt * 8);
        T.quat.slerp(q1.setFromEuler(e1.set(-Math.PI / 2 + 0.06, T.yaw, 0.1)), Math.min(1, dt * 7));
      }
      // Los renos: galopan por el aire, se alejan y desaparecen entre los copos.
      team.forEach((d, i) => {
        const r = runners[i];
        d.r.position.addScaledVector(r.v, dt);
        r.v.y += (3.2 - r.v.y) * Math.min(1, dt * 0.8);
        d.r.quaternion.slerp(q1.setFromEuler(e1.set(-0.3, r.yaw, 0)), Math.min(1, dt * 4));
        d.r.visible = c.t < 11;
      });
    },
    // Todo como nuevo (los renos lo arreglaron).
    reset() {
      if (!c.on) return;
      c.on = false;
      g.visible = false;
      tint.copy(tint0);
      reins.visible = true;
      for (const l of lamps) l.visible = true;
      team.forEach((d, i) => {
        rig.add(d.r);
        d.r.position.copy(slots[i]);
        d.r.quaternion.identity();
        d.r.scale.setScalar(1);
        d.r.visible = true;
      });
    },
  };
}
