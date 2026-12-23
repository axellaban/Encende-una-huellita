// Lo que levanta un salto: una corona de nieve, polvo, pétalos, gotas o nube según dónde pisás, un anillo de aire a ras del
// piso y unas chispitas que quedan flotando. Un solo dibujo de puntos y uno de anillos, apagados cuando no hay nada.
import * as THREE from 'three';
import { DAY_U, DAY_GLSL } from './daylight.js';

const LOOK = {
  snow: { c: ['#dfe7fb', '#f3f6ff'], n: 1.25, g: 7, fog: 0.26 },
  grass: { c: ['#a98f5c', '#6f8a45', '#c9b27a'], n: 0.8, g: 6, fog: 0.13 },
  path: { c: ['#b8a48c', '#8f8172'], n: 0.6, g: 6, fog: 0.16 },
  wood: { c: ['#d8b98c', '#a88763'], n: 0.4, g: 5, fog: 0.1 },
  water: { c: ['#a9d8ec', '#e6f6ff'], n: 1.5, g: 9, fog: 0.16 },
  cloud: { c: ['#ffffff', '#ffe9f4'], n: 0.9, g: 0.6, fog: 0.3 },
};

export function createJumpFx(scene, { pixelRatio = 1, low = false } = {}) {
  const N = low ? 110 : 220;
  const P = Array.from({ length: N }, () => ({ life: 0, max: 1 }));
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const aux = new Float32Array(N * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aC', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aux', new THREE.BufferAttribute(aux, 2).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...DAY_U, uH: { value: 800 * pixelRatio } },
    vertexShader: `attribute vec3 aC; attribute vec2 aux; uniform float uH; varying vec3 vC; varying float vA;
      void main(){ vC = aC; vA = aux.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(150.0, aux.x * uH / max(0.3, -mv.z)); }`,
    fragmentShader: `varying vec3 vC; varying float vA; ${DAY_GLSL}
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.1, 1.0, d)) * vA; if (a < 0.004) discard;
        gl_FragColor = vec4(vC * mix(0.62, 0.95, uDay), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  pts.visible = false;
  pts.userData.noSnow = true;
  scene.add(pts);
  const RN = 4;
  const rings = Array.from({ length: RN }, () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...DAY_U, k: { value: 1 }, c: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k; uniform vec3 c; varying vec2 vP; ${DAY_GLSL}
        void main(){ float d = length(vP); float w = mix(0.16, 0.05, k);
          float a = smoothstep(w, 0.0, abs(d - 0.92 + w)) * (1.0 - k) * (1.0 - k) * 0.5; if (a < 0.004) discard;
          gl_FragColor = vec4(c * mix(0.7, 0.95, uDay), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.visible = false;
    m.renderOrder = 3;
    m.userData.noSnow = true;
    scene.add(m);
    return { m, t: 9, dur: 0.5, r: 1 };
  });
  let next = 0;
  let nr = 0;
  let live = 0;
  const C = new THREE.Color();
  const rnd = (k) => (Math.random() - 0.5) * 2 * k;
  function put(x, y, z, o, c) {
    const i = next;
    next = (next + 1) % N;
    Object.assign(P[i], { vx: 0, vy: 0, vz: 0, g: 0, size: 0.05, grow: 0, a: 0.8, drag: 1, floor: -99 }, o);
    P[i].max = P[i].life;
    pos.set([x, y, z], i * 3);
    C.set(c).toArray(col, i * 3);
    live = Math.max(live, P[i].life);
  }
  const any = (l) => l.c[Math.floor(Math.random() * l.c.length)];
  function ring(p, r, dur, c) {
    const q = rings[nr];
    nr = (nr + 1) % RN;
    Object.assign(q, { t: 0, dur, r });
    q.m.position.set(p.x, p.y + 0.03, p.z);
    q.m.material.uniforms.c.value.set(c);
    q.m.visible = true;
  }
  return {
    // Al despegar: un soplido para atrás y para los costados.
    off(p, surface, heading, speed) {
      const l = LOOK[surface] || LOOK.grass;
      const s = Math.sin(heading);
      const k = Math.cos(heading);
      const n = Math.round((low ? 8 : 15) * l.n);
      for (let i = 0; i < n; i++) put(p.x + rnd(0.13), p.y + 0.04, p.z + rnd(0.13), { vx: rnd(0.9) - s * (0.4 + speed * 0.22), vz: rnd(0.9) - k * (0.4 + speed * 0.22), vy: 0.5 + Math.random() * 1.3, g: l.g, size: 0.02 + Math.random() * 0.035, life: 0.4 + Math.random() * 0.3, a: 0.9, floor: p.y + 0.01 }, any(l));
      for (let i = 0; i < 4; i++) put(p.x + rnd(0.15), p.y + 0.08, p.z + rnd(0.15), { vx: rnd(0.4) - s * 0.3, vz: rnd(0.4) - k * 0.3, vy: 0.12, size: 0.16, grow: 0.5, life: 0.6, a: l.fog }, l.c[0]);
    },
    // Al caer: la corona que se abre, la nubecita que rueda y el anillo. `k`: con cuánta fuerza (1 = un salto normal).
    down(p, surface, k = 1) {
      const l = LOOK[surface] || LOOK.grass;
      const n = Math.round((low ? 16 : 34) * l.n * Math.min(1.4, k));
      const a0 = Math.random() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.283 + rnd(0.12);
        const v = (1.3 + Math.random() * 1.5) * k;
        put(p.x + Math.sin(a) * 0.14, p.y + 0.03, p.z + Math.cos(a) * 0.14, { vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: (0.7 + Math.random() * 1.7) * k * (surface === 'water' ? 1.5 : 1), g: l.g, size: 0.018 + Math.random() * 0.04, life: 0.45 + Math.random() * 0.45, a: 0.95, floor: p.y + 0.01 }, any(l));
      }
      const m = low ? 7 : 12;
      for (let i = 0; i < m; i++) {
        const a = a0 + (i / m) * 6.283;
        put(p.x + Math.sin(a) * 0.2, p.y + 0.07, p.z + Math.cos(a) * 0.2, { vx: Math.sin(a) * 1.5 * k, vz: Math.cos(a) * 1.5 * k, vy: 0.1, drag: 3.6, size: 0.15, grow: 0.42, life: 0.75 + Math.random() * 0.2, a: l.fog * Math.min(1.2, k) }, l.c[0]);
      }
      ring(p, 1.15 * Math.sqrt(k), 0.5, l.c[1] || l.c[0]);
    },
    // Unas motitas que levantan los pies al correr rápido.
    run(p, surface, heading) {
      const l = LOOK[surface] || LOOK.grass;
      for (let i = 0; i < (low ? 3 : 6); i++) put(p.x + rnd(0.1), p.y + 0.03, p.z + rnd(0.1), { vx: rnd(0.5) - Math.sin(heading) * 1.4, vz: rnd(0.5) - Math.cos(heading) * 1.4, vy: 0.6 + Math.random() * 0.9, g: l.g, size: 0.018 + Math.random() * 0.03, life: 0.35 + Math.random() * 0.25, a: 0.85, floor: p.y + 0.01 }, any(l));
      put(p.x, p.y + 0.08, p.z, { vx: -Math.sin(heading) * 0.6, vz: -Math.cos(heading) * 0.6, vy: 0.12, size: 0.12, grow: 0.5, life: 0.5, a: l.fog * 0.8 }, l.c[0]);
    },
    update(dt) {
      for (const q of rings) {
        if (!q.m.visible) continue;
        q.t += dt;
        const k = Math.min(1, q.t / q.dur);
        const s = q.r * (0.25 + 0.75 * (1 - (1 - k) * (1 - k)));
        q.m.scale.set(s, 1, s);
        q.m.material.uniforms.k.value = k;
        if (k >= 1) q.m.visible = false;
      }
      if (live <= 0) { pts.visible = false; return; }
      live -= dt;
      pts.visible = true;
      for (let i = 0; i < N; i++) {
        const o = P[i];
        if (o.life <= 0) { aux[i * 2] = 0; aux[i * 2 + 1] = 0; continue; }
        o.life -= dt;
        o.vy -= o.g * dt;
        const f = Math.exp(-o.drag * dt);
        o.vx *= f;
        o.vz *= f;
        pos[i * 3] += o.vx * dt;
        pos[i * 3 + 1] = Math.max(o.floor, pos[i * 3 + 1] + o.vy * dt);
        pos[i * 3 + 2] += o.vz * dt;
        o.size += o.grow * dt;
        const k = Math.max(0, o.life / o.max);
        aux[i * 2] = o.size;
        aux[i * 2 + 1] = o.a * Math.min(1, k * 2.2);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aC.needsUpdate = true;
      geo.attributes.aux.needsUpdate = true;
    },
  };
}
