// Mariposas monarca en el jardín: en la tradición del Día de Muertos son las almas que vuelven de visita.
//
// Enjambres que revolotean entre las flores (y se abren cuando pasás corriendo o saltás), un río de mariposas que cada tanto
// cruza el cielo por encima tuyo, y dos o tres que se animan más: si te quedás quieto, una se posa en tu cabeza; si tu
// mascota está tranquila, en su nariz. Los enjambres son un solo dibujo y se mueven enteros en el shader.
// No se juntan, no suman puntos: vienen, se quedan un ratito y se van.
import * as THREE from 'three';
import { uTime } from './world.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { glowTexture } from './textures.js';
import { monarchTexture, wingGeometry } from './monarch.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const HOMES = [[4.5, 27], [-5, 34.5], [22, 15], [-9, 19], [6.5, 44.5], [-19, 27]]; // plazoleta, orilla del río, Prado, claro, la llegada, el campo

export function createButterflies(scene, { low = false, reduced = false, groundAt } = {}) {
  const root = new THREE.Group();
  root.name = 'mariposas';
  scene.add(root);
  const SW = low ? 4 : 6;
  const PER = low ? 16 : 30;
  const FLOW = low ? 48 : 130;
  const N = SW * PER + FLOW;
  const tex = monarchTexture();
  const geo = new THREE.InstancedBufferGeometry();
  {
    const pos = [];
    const uv = [];
    const id = [];
    for (const s of [1, -1]) {
      for (const [u0, w, h, y] of [[0, 1, 0.92, 0.26], [0.5, 0.8, 0.82, -0.3]]) {
        const b = pos.length / 3;
        pos.push(0, y - h / 2, 0, s * w, y - h / 2, 0, s * w, y + h / 2, 0, 0, y + h / 2, 0);
        uv.push(u0, 0, u0 + 0.5, 0, u0 + 0.5, 1, u0, 1);
        id.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(id);
    const S = new Float32Array(N * 4);
    const W = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      W[i] = i < SW * PER ? Math.floor(i / PER) : SW;
      S.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    }
    geo.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4));
    geo.setAttribute('aW', new THREE.InstancedBufferAttribute(W, 1));
    geo.instanceCount = N;
  }
  const uC = { value: Array.from({ length: SW }, () => new THREE.Vector4(0, -50, 0, 0)) }; // centro y cuánto se ve
  const uK = { value: new Float32Array(SW) }; // susto: 0 tranquilas, 1 se abrieron
  const uA = { value: new THREE.Vector4(0, -50, 0, 0) }; // el río de mariposas: por dónde va la punta, y cuánto se ve
  const uB = { value: new THREE.Vector4(1, 0, 0, 0) }; // hacia dónde, y metros andados
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...DAY_U, uTime, uC, uK, uA, uB, map: { value: tex } },
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; uniform vec4 uC[${SW}]; uniform float uK[${SW}]; uniform vec4 uA; uniform vec4 uB;
      attribute vec4 aS; attribute float aW; varying vec2 vUv; varying float vD; varying float vL;
      vec3 roam(float t){
        return vec3(sin(t * 0.83 + aS.x * 40.0) + 0.42 * sin(t * 2.2 + aS.y * 9.0), 0.75 * sin(t * 0.71 + aS.y * 40.0) + 0.34 * sin(t * 2.9 + aS.z * 9.0), cos(t * 0.77 + aS.z * 40.0) + 0.42 * cos(t * 1.8 + aS.w * 9.0));
      }
      vec3 where(float t, vec4 C, float k){
        if (aW > ${SW - 0.5}) {
          // El río: una cinta larga que ondula, cada una con su lugar.
          float lag = aS.x * 17.0;
          float s = uB.w - lag + (t - uTime) * 4.2;
          vec3 sd = vec3(-uB.z, 0.0, uB.x);
          return uA.xyz + uB.xyz * s + sd * (sin(s * 0.16) * 3.4 + (aS.y - 0.5) * (1.6 + 2.6 * aS.x)) + vec3(0.0, sin(s * 0.23 + 1.0) * 1.1 + (aS.z - 0.5) * 2.2, 0.0) + roam(t) * 0.42;
        }
        float r = (0.65 + aS.w * 1.5) * (1.0 + k * 1.7);
        vec3 p = C.xyz + roam(t) * vec3(r, 0.5 + 0.25 * aS.w + k * 0.5, r);
        p.y += k * (0.6 + aS.x * 1.3);
        return p;
      }
      void main(){
        int i = int(min(aW, ${(SW - 1).toFixed(1)}));
        vec4 C = uC[i]; float k = uK[i];
        float see = aW > ${SW - 0.5} ? uA.w * smoothstep(0.0, 3.0, uB.w - aS.x * 17.0) * (1.0 - smoothstep(58.0, 66.0, uB.w - aS.x * 17.0)) : C.w;
        vec3 c = where(uTime, C, k);
        vec3 fw = where(uTime + 0.09, C, k) - c;
        fw.y *= 0.45;
        fw = normalize(fw + vec3(1e-4, 0.0, 1e-4));
        vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(fw, rt);
        // Aletean unas cuantas veces y planean un instante.
        float glide = smoothstep(0.55, 0.9, sin(uTime * (0.8 + aS.y * 0.5) + aS.z * 30.0)) * (1.0 - k);
        float fl = mix(sin(uTime * (11.0 + aS.y * 5.0 + k * 6.0) + aS.x * 30.0) * 0.95 + 0.3, 0.42, glide);
        float d = distance(c, cameraPosition);
        float s = (0.105 + aS.z * 0.06) * (1.0 + smoothstep(9.0, 40.0, d) * 0.9) * see * smoothstep(0.7, 2.2, d);
        c.y += fl * -0.025;
        vec3 p = c + (rt * position.x * cos(fl) + up * abs(position.x) * sin(fl) + fw * position.y) * s;
        vUv = uv; vL = 0.72 + 0.4 * abs(cos(fl));
        vec4 v = viewMatrix * vec4(p, 1.0);
        vD = d;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `uniform sampler2D map; uniform float uTime; varying vec2 vUv; varying float vD; varying float vL;
      ${DAY_GLSL}
      void main(){
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        // De día las alas dejan pasar el sol; de noche llevan su lucecita tibia, como una brasa.
        vec3 day = c.rgb * uDayTint * (0.85 + 0.25 * vL);
        vec3 night = c.rgb * vec3(1.35, 1.02, 0.85) * vL + vec3(0.05, 0.018, 0.012);
        gl_FragColor = vec4(mix(night, day, uDay), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'mariposas';
  mesh.frustumCulled = false;
  mesh.userData.noSnow = true;
  root.add(mesh);

  // ---------- los enjambres ----------
  const swarms = Array.from({ length: SW }, (_, i) => ({ home: new THREE.Vector3(HOMES[i][0], 1.35, HOMES[i][1]), c: new THREE.Vector3(HOMES[i][0], 1.35, HOMES[i][1]), ph: i * 2.1, see: 0, k: 0, visit: 0, wait: 25 + i * 28 }));
  const flow = { t: -1, wait: 16 };

  // ---------- las que se posan ----------
  const wGeo = wingGeometry();
  const wMat = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0.62, 0.5, 0.42), side: THREE.DoubleSide, alphaTest: 0.5 });
  const bGeo = new THREE.CapsuleGeometry(0.055, 0.5, 3, 8);
  const aGeo = new THREE.CylinderGeometry(0.008, 0.012, 0.42, 4).translate(0, 0.21, 0);
  const bMat = new THREE.MeshLambertMaterial({ color: '#241512', emissive: '#1a0d08' });
  const glow = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.1, 0.55, 0.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.3 });
  const heroes = ['nose', 'head'].map((where, i) => {
    const g = new THREE.Group();
    const flat = new THREE.Group(); // el ala se dibuja parada: se acuesta
    flat.rotation.x = -Math.PI / 2;
    g.add(flat);
    const R = new THREE.Mesh(wGeo, wMat);
    const L = new THREE.Mesh(wGeo, wMat);
    L.scale.x = -1;
    const B = new THREE.Mesh(bGeo, bMat);
    B.position.z = -0.02;
    flat.add(R, L, B);
    for (const s of [-1, 1]) { const a = new THREE.Mesh(aGeo, bMat); a.position.set(s * 0.02, 0.28, 0); a.rotation.set(0.5, 0, -s * 0.45); flat.add(a); }
    const sp = new THREE.Sprite(glow);
    sp.scale.setScalar(2.6);
    g.add(sp);
    g.traverse((o) => { o.frustumCulled = false; });
    g.userData.noSnow = true;
    g.visible = false;
    root.add(g);
    return { where, g, R, L, sp, size: where === 'nose' ? 0.062 : 0.085, mode: 'away', t: 0, wait: i ? 22 : 12, from: new THREE.Vector3(), pet: null, yaw: 0, flap: 0, still: 0 };
  });
  const to = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const e = new THREE.Euler();
  const was = new THREE.Vector3();
  const on = {};
  const emit = (k, ...a) => on[k]?.(...a);

  function target(h, o) {
    if (h.where === 'head') return o.crown(to);
    return h.pet.pet.noseWorld(to);
  }
  function hero(h, dt, t, o) {
    h.t += dt;
    if (h.mode === 'away') {
      const pet = h.where === 'nose' ? o.calmPet?.() : null;
      const ok = o.free && (h.where === 'nose' ? !!pet : o.still > 3.2);
      h.still = ok ? h.still + dt : 0;
      if (o.free) h.wait -= dt;
      if (h.wait > 0 || h.still < 1.4) return;
      h.pet = pet;
      if (pet) o.hold?.(pet);
      target(h, o);
      const a = Math.random() * 6.28;
      h.from.set(to.x + Math.sin(a) * 4.5, to.y + 2.4, to.z + Math.cos(a) * 4.5);
      h.g.position.copy(h.from);
      h.g.scale.setScalar(h.size);
      h.g.visible = true;
      h.mode = 'come';
      h.t = 0;
      h.spin = Math.random() < 0.5 ? 1 : -1;
      return;
    }
    const gone = h.where === 'nose' ? !h.pet || h.pet.fade < 0.5 : false;
    const bail = !o.free || gone || (h.where === 'head' ? o.speed > 0.5 : (h.mode === 'sit' ? h.pet.state !== 'nose' : o.speed > 2.5));
    was.copy(h.g.position);
    if (h.mode !== 'go' && bail) leave(h);
    if (h.mode === 'come') {
      // Baja en caracol, cada vez más despacito, y duda un poco antes de apoyarse.
      const D = reduced ? 1.6 : 3.4;
      const k = Math.min(1, h.t / D);
      const b = 1 - (1 - k) * (1 - k);
      target(h, o);
      const r = (1 - b) * 1.9;
      const an = h.spin * k * 7.5;
      h.g.position.set(
        THREE.MathUtils.lerp(h.from.x, to.x, b) + Math.sin(an) * r * 0.5,
        THREE.MathUtils.lerp(h.from.y, to.y, b) + Math.sin(h.t * 5.2) * 0.12 * (1 - b) + 0.09 * sm(0.6, 0.8, k) * (1 - sm(0.92, 1, k)),
        THREE.MathUtils.lerp(h.from.z, to.z, b) + Math.cos(an) * r * 0.5,
      );
      if (k > 0.55 && !h.told && h.where === 'nose') { h.told = true; emit('near', h); }
      if (k >= 1) {
        if (h.where === 'nose' && !o.land(h.pet)) { leave(h); return; }
        h.mode = 'sit';
        h.t = 0;
        h.stay = rnd(7, 13);
        emit(h.where, h);
      }
      face(h, dt, true);
      wings(h, t, 1);
    } else if (h.mode === 'sit') {
      target(h, o);
      h.g.position.copy(to);
      // Se acomoda según la cabeza y abre y cierra las alas muy despacio.
      if (h.where === 'nose') h.pet.pet.headQuat(q); else q.setFromEuler(e.set(0, o.heading, 0));
      qa.setFromEuler(e.set(h.where === 'nose' ? -0.35 : -0.15, h.where === 'nose' ? Math.PI : 2.5, 0));
      h.g.quaternion.slerp(q.multiply(qa), Math.min(1, dt * 9));
      wings(h, t, 0);
      if (h.t > h.stay) leave(h);
    } else if (h.mode === 'go') {
      const s = h.t;
      h.g.position.x += (Math.sin(h.yaw0 + Math.sin(s * 2.2) * 0.8) * (0.7 + s * 0.7)) * dt;
      h.g.position.z += (Math.cos(h.yaw0 + Math.sin(s * 2.2) * 0.8) * (0.7 + s * 0.7)) * dt;
      h.g.position.y += (1.5 + Math.sin(s * 6) * 0.9) * dt;
      face(h, dt);
      wings(h, t, 1);
      h.g.scale.setScalar(h.size * (1 - sm(3.6, 4.6, s)));
      if (s > 4.6) { h.g.visible = false; h.mode = 'away'; h.wait = rnd(40, 85); h.still = 0; h.told = false; }
    }
  }
  function leave(h) {
    const sat = h.mode === 'sit';
    h.mode = 'go';
    h.t = 0;
    h.yaw0 = Math.random() * 6.28;
    emit('off', h, sat);
  }
  function face(h, dt) {
    const dx = h.g.position.x - was.x;
    const dz = h.g.position.z - was.z;
    if (dx * dx + dz * dz > 1e-7) h.yaw = Math.atan2(dx, dz);
    q.setFromEuler(e.set(-0.25, h.yaw + Math.PI, 0, 'YXZ'));
    e.order = 'XYZ';
    h.g.quaternion.slerp(q, Math.min(1, dt * 7));
  }
  function wings(h, t, fly) {
    const slow = 0.62 + 0.5 * Math.sin(t * 1.15 + h.size * 90) + 0.1 * Math.sin(t * 3.7);
    const a = fly ? Math.sin(t * 24) * 0.95 + 0.25 : slow;
    h.flap += (a - h.flap) * (fly ? 0.8 : 0.12);
    h.R.rotation.y = -h.flap;
    h.L.rotation.y = h.flap;
  }

  return {
    root,
    mesh,
    heroes,
    on(k, fn) { on[k] = fn; },
    // Un salto o una corrida: las que están cerca se abren.
    startle(p, r = 3) { for (const s of swarms) if (s.c.distanceTo(p) < r) s.k = 1; for (const h of heroes) if (h.mode === 'sit' && h.g.position.distanceTo(p) < 2.2) leave(h); },
    // Para probar: que vengan ya.
    now() { for (const h of heroes) { h.wait = 0; h.still = 9; } flow.wait = 0; },
    // o: { p, speed, heading, still, free, crown(v), calmPet(), land(pet) }
    update(dt, t, o) {
      const px = o.p.x;
      const pz = o.p.z;
      const visitor = swarms.find((s) => s.visit > 0);
      swarms.forEach((s, i) => {
        s.wait -= dt;
        // Cada tanto uno se viene con vos un ratito.
        if (s.wait < 0 && !visitor && s.c.distanceTo(o.p) < 26) { s.visit = rnd(10, 16); s.wait = rnd(70, 120); }
        const far = Math.hypot(s.home.x - px, s.home.z - pz);
        const away = far > 34 && !(Math.hypot(px, pz) < 52 && far < 60);
        s.see += ((away ? 0 : 1) - s.see) * Math.min(1, dt * (away ? 1.6 : 0.7));
        if (away && s.see < 0.03) {
          // Lejos del jardín te van apareciendo adelante, en otro claro; al volver, cada uno a su lugar.
          if (Math.hypot(px, pz) < 50) s.home.set(HOMES[i][0], 1.35, HOMES[i][1]);
          else {
            const a = o.heading + rnd(-1.1, 1.1);
            const d = rnd(13, 27);
            const x = px + Math.sin(a) * d;
            const z = pz + Math.cos(a) * d;
            s.home.set(x, groundAt(x, z) + rnd(1.1, 1.7), z);
          }
          s.c.copy(s.home);
        }
        let tx = s.home.x + Math.sin(t * 0.13 + s.ph) * 2.6;
        let tz = s.home.z + Math.cos(t * 0.11 + s.ph * 1.7) * 2.6;
        let ty = s.home.y + Math.sin(t * 0.31 + s.ph) * 0.35;
        if (s.visit > 0) {
          s.visit -= dt;
          tx = px + Math.sin(t * 0.5 + s.ph) * 1.9;
          tz = pz + Math.cos(t * 0.5 + s.ph) * 1.9;
          ty = o.p.y + 1.5 + Math.sin(t * 0.8) * 0.3;
        }
        to.set(tx - s.c.x, ty - s.c.y, tz - s.c.z);
        const l = to.length();
        const v = Math.min(l * 0.8, s.visit > 0 ? 3.2 : 1.1);
        if (l > 1e-3) s.c.addScaledVector(to, (v / l) * dt);
        if (Math.hypot(s.c.x - px, s.c.z - pz) < 1.9 && o.speed > 4) s.k = 1;
        s.k = Math.max(0, s.k - dt * 0.4);
        uK.value[i] += (sm(0, 0.7, s.k) - uK.value[i]) * Math.min(1, dt * 7);
        uC.value[i].set(s.c.x, s.c.y, s.c.z, s.see);
      });
      // El río de mariposas.
      if (flow.t < 0) {
        flow.wait -= dt;
        if (flow.wait < 0 && o.free) {
          flow.t = 0;
          const a = o.heading + (Math.random() < 0.5 ? 1 : -1) * rnd(1.1, 1.9);
          uB.value.set(Math.sin(a), 0, Math.cos(a), 0);
          uA.value.set(px - Math.sin(a) * 30 + Math.sin(o.heading) * 7, o.p.y + rnd(3.6, 5), pz - Math.cos(a) * 30 + Math.cos(o.heading) * 7, 1);
          emit('flow');
        }
      } else {
        flow.t += dt;
        uB.value.w = flow.t * 4.2;
        if (uB.value.w > 84) { flow.t = -1; flow.wait = rnd(75, 130); uA.value.w = 0; uB.value.w = 0; }
      }
      for (const h of heroes) hero(h, dt, t, o);
    },
  };
}
