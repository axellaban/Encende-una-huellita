// Alas de monarca (pisos altos): saltás de la terraza y planeás por el valle del cielo. En la tradición del Día de
// Muertos, las mariposas monarca que llegan en noviembre son las almas que vuelven a visitar a los suyos.
//
// Se vuela como planea un pájaro: en picada se gana velocidad, al subir se pierde, y apretando se aletea. Entre los picos
// hay enjambres de monarcas: si los cruzás se suman a tu estela. Tu mascota vuela al lado, con sus propias alitas. Acá no
// se choca: las paredes y las copas te desvían y las nubes te devuelven para arriba.
//
// Por fuera se maneja igual que un trineo (sleighride.js): mismas funciones, así la pantalla del vuelo sirve para los dos.
//
// Fuera de Navidad también se vuela desde el jardín: `from(lugar, rumbo, aire)` con el aire de groundair.js. Ahí el piso es el
// pasto (se lo puede rozar), se baja en cualquier claro (`land`) y «Volver» trae hasta el círculo de cempasúchil.
import * as THREE from 'three';
import { monarchTexture, wingGeometry } from './monarch.js';
import { uTime, rand, HALL_CENTER } from './world.js';
import { valleyClearance, valleyNearest, mesaAhead, perchOf } from './valley.js';
import { DAY_U } from './daylight.js';

const SWARMS = 12;
const TRAIL = 16; // el camino por el que te acompañan los enjambres: de adelante tuyo hasta apenas atrás
const CEIL = 210;
const LOW = 3.2; // tan cerca de las nubes, se levanta solo
const HOVER = 0.85; // del piso al centro del cuerpo
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Un par de alas para colgar de una espalda: `open` 0 (cerradas) a 1; `flap` el ángulo.
function wingPair(geo, mat, size) {
  const g = new THREE.Group();
  const R = new THREE.Mesh(geo, mat);
  const L = new THREE.Mesh(geo, mat);
  R.frustumCulled = L.frustumCulled = false;
  g.add(R, L);
  g.userData.noSnow = true;
  return {
    group: g,
    pose(open, flap) {
      const s = size * Math.max(0.001, open);
      const a = flap + (1 - open) * 1.35;
      R.scale.set(s, s, s);
      L.scale.set(-s, s, s);
      R.rotation.y = a;
      L.rotation.y = -a;
    },
  };
}

// ---------- las cintas de viento ----------
// Trazos finitos que se curvan y corren con el viento alrededor de la cámara: se ve por dónde va el aire. Un solo dibujo.
export function createWindRibbons(scene, { low = false } = {}) {
  const SEG = 26;
  const N = low ? 16 : 34;
  const geo = new THREE.InstancedBufferGeometry();
  const side = new Float32Array((SEG + 1) * 2 * 3);
  const idx = [];
  for (let i = 0; i <= SEG; i++) {
    side.set([i / SEG, -1, 0, i / SEG, 1, 0], i * 6);
    if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(side, 3));
  geo.setIndex(idx);
  const R = rand(771);
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) seed[i] = R();
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = N;
  const uK = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uK },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; uniform float uK; attribute vec4 aS; varying float vA; varying float vY;
      const vec3 W = vec3(0.86, 0.0, 0.51); const vec3 Z = vec3(-0.51, 0.0, 0.86);
      vec3 at(vec3 o, float s, float L){
        float q = s * 6.0 + aS.w * 20.0;
        return o + W * (s * L) + Z * (sin(q * 0.7 + uTime * 0.25) * 3.4) + vec3(0.0, sin(q * 0.5 + aS.x * 9.0) * 2.6 + sin(q * 1.3 + uTime * 0.3) * 0.7, 0.0);
      }
      void main(){
        float cyc = uTime * (0.1 + aS.y * 0.08) + aS.w;
        float life = fract(cyc);
        vec3 box = vec3(190.0, 74.0, 190.0);
        vec3 o = vec3(aS.x, aS.y, aS.z) * box + vec3(floor(cyc) * 37.0, floor(cyc) * 13.0, floor(cyc) * 61.0) + W * uTime * 9.0;
        o = cameraPosition + mod(o - cameraPosition + box * 0.5, box) - box * 0.5;
        o.y = max(o.y, 5.0);
        float L = 34.0 + aS.z * 40.0;
        float s = position.x;
        vec3 p = at(o, s, L);
        vec3 tg = normalize(at(o, s + 0.02, L) - p);
        vec3 toCam = cameraPosition - p;
        float d = length(toCam);
        vec3 sd = normalize(cross(tg, toCam / max(d, 0.01)) + vec3(0.0, 1e-4, 0.0));
        float taper = sin(s * 3.14159);
        p += sd * position.y * (0.07 + 0.08 * aS.y + d * 0.0017) * taper;
        // El trazo se dibuja de punta a punta y se borra desde atrás.
        float head = life * 2.4;
        vA = smoothstep(head - 1.1, head - 0.5, s) * (1.0 - smoothstep(head - 0.12, head, s)) * taper;
        vA *= smoothstep(5.0, 16.0, d) * (1.0 - smoothstep(75.0, 125.0, d)) * uK;
        vY = position.y;
        gl_Position = vA < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `varying float vA; varying float vY;
      void main(){
        gl_FragColor = vec4(vec3(1.0, 1.0, 1.0), vA * 0.6 * (1.0 - vY * vY));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  mesh.name = 'cintas-de-viento';
  mesh.userData.noSnow = true;
  scene.add(mesh);
  return {
    mesh,
    update(dt, want) {
      uK.value += (want - uK.value) * Math.min(1, dt * 1.2);
      mesh.visible = uK.value > 0.01;
    },
  };
}

export function createWings(scene, { low = false, reduced = false, flutter = () => {}, wind = () => {} } = {}) {
  const root = new THREE.Group();
  root.name = 'alas';
  root.visible = false;
  root.userData.noSnow = true;
  scene.add(root);
  const tex = monarchTexture();
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: new THREE.Color(0.34, 0.3, 0.26), emissiveMap: tex });
  const wGeo = wingGeometry();
  const mine = wingPair(wGeo, mat, 1.5);
  const pets = wingPair(wGeo, mat, 0.62);
  root.add(mine.group, pets.group);

  // ---------- las monarcas ----------
  // Cada una es de un enjambre: da vueltas ahí y, cuando lo cruzás, se suma a tu estela. Todo en el shader.
  const PER = low ? 9 : 16;
  const N = SWARMS * PER;
  const one = new THREE.InstancedBufferGeometry();
  // Dos alas (adelante y atrás juntas) por lado: 8 vértices por ala.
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
    one.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    one.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    one.setIndex(id);
  }
  const R = rand(9120);
  const sd = new Float32Array(N * 4);
  const sw = new Float32Array(N);
  for (let i = 0; i < N; i++) { sw[i] = Math.floor(i / PER); sd.set([R(), R(), R(), R()], i * 4); }
  one.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4));
  one.setAttribute('aW', new THREE.InstancedBufferAttribute(sw, 1));
  one.instanceCount = N;
  const uSw = { value: Array.from({ length: SWARMS }, () => new THREE.Vector4(0, -900, 0, 0)) }; // xyz y cuánto se sumó a la estela
  const uTr = { value: Array.from({ length: TRAIL }, () => new THREE.Vector3()) };
  const uLit = { value: 1 }; // de noche, en el jardín, las alas brillan menos
  const bug = new THREE.Mesh(one, new THREE.ShaderMaterial({
    uniforms: { uTime, uSw, uTr, uLit, map: { value: tex } },
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; uniform vec4 uSw[${SWARMS}]; uniform vec3 uTr[${TRAIL}];
      attribute vec4 aS; attribute float aW; varying vec2 vUv; varying float vD;
      vec3 wander(float t, float r){
        return vec3(sin(t * 0.9 + aS.x * 40.0) + 0.4 * sin(t * 2.3 + aS.y * 9.0), 0.8 * sin(t * 0.7 + aS.y * 40.0) + 0.3 * sin(t * 3.1 + aS.z * 9.0), cos(t * 0.8 + aS.z * 40.0) + 0.4 * cos(t * 1.9 + aS.w * 9.0)) * r;
      }
      vec3 where(float t){
        vec4 S = uSw[int(aW)];
        vec3 a = S.xyz + wander(t, 3.6 + aS.w * 2.0);
        float f = aS.w * ${(TRAIL - 1.01).toFixed(2)};
        int i = int(floor(f));
        // Dan vueltas alrededor tuyo (nunca encima: que se te vea volar).
        float ra = t * (0.5 + aS.y * 0.7) + aS.z * 40.0;
        vec3 tg = normalize(uTr[0] - uTr[${TRAIL - 1}] + vec3(1e-4));
        vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), tg) + vec3(1e-5, 0.0, 0.0));
        float rr = 2.3 + aS.x * 3.6;
        vec3 b = mix(uTr[i], uTr[i + 1], fract(f)) + sx * cos(ra) * rr + cross(tg, sx) * sin(ra) * rr * 0.75 + wander(t * 1.4, 0.35);
        float k = clamp(S.w * 1.5 - aS.x * 0.5, 0.0, 1.0);
        return mix(a, b, k * k * (3.0 - 2.0 * k));
      }
      void main(){
        vec3 c = where(uTime);
        vec3 fw = where(uTime + 0.08) - c;
        fw.y *= 0.4;
        fw = normalize(fw + vec3(1e-4, 0.0, 1e-4));
        vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(fw, rt);
        float fl = sin(uTime * (9.0 + aS.y * 5.0) + aS.x * 30.0) * 0.9 + 0.25;
        float s = 0.26 + aS.z * 0.16;
        // Las que pasan pegadas a la cámara se achican: si no, tapan todo.
        s *= smoothstep(1.5, 6.0, distance(c, cameraPosition));
        vec3 p = c + (rt * position.x * cos(fl) + up * abs(position.x) * sin(fl) + fw * position.y) * s;
        vUv = uv;
        vec4 v = viewMatrix * vec4(p, 1.0);
        vD = -v.z;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `uniform sampler2D map; uniform float uLit; varying vec2 vUv; varying float vD;
      void main(){
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        // Las alas dejan pasar el sol: un poco de luz propia, y de lejos más, para que el enjambre se vea.
        gl_FragColor = vec4(c.rgb * (1.05 + 0.5 * smoothstep(20.0, 120.0, vD)) + vec3(0.03, 0.02, 0.03), 1.0);
        gl_FragColor.rgb *= uLit;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  bug.frustumCulled = false;
  root.add(bug);
  const swarms = Array.from({ length: SWARMS }, () => ({ p: new THREE.Vector3(), got: false, k: 0 }));

  // ---------- el vuelo ----------
  const home = new THREE.Vector3();
  const base = new THREE.Vector3(); // el círculo del jardín
  let G = null; // el aire del jardín (groundair.js), o null: el valle del cielo
  let odo = 0;
  const rig = new THREE.Object3D(); // el centro del cuerpo
  const f = { mode: 'parked', t: 0, v: 0, pitch: 0, bank: 0, yawVel: 0, flapT: 0, flapK: 0, open: 0, roll: -1, dir: 1, loop: -1, tricks: 0, onStar: null, onDone: null, beat: 0, climb: 0 };
  let heading = 0;
  const seatQuat = new THREE.Quaternion();
  const seat = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), heading: 0, run: 1.5 };
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  const q = new THREE.Quaternion();
  const tmp = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let baseFov = null;
  let near = -1;

  // Los enjambres: un paseo que se aleja de la terraza y vuelve, siempre en el aire libre entre los picos.
  function placeSwarms() {
    const a0 = Math.atan2(home.x - HALL_CENTER.x, home.z - HALL_CENTER.z);
    swarms.forEach((s, i) => {
      const k = i / (SWARMS - 1);
      s.got = false;
      s.k = 0;
      if (G) {
        // Una vuelta grande que empieza adelante tuyo y termina cerca de donde saliste.
        const a = heading + (k - 0.04) * 5.6;
        const r = 52 + Math.sin(k * Math.PI) * 150;
        s.p.set(home.x + Math.sin(a) * r, 0, home.z + Math.cos(a) * r);
        s.p.y = Math.max(9 + ((i * 7) % 5) * 4.5, G.floor(s.p.x, s.p.z) + 5);
        uSw.value[i].set(s.p.x, s.p.y, s.p.z, 0);
        return;
      }
      const a = a0 + Math.sin(k * Math.PI * 2) * 0.9;
      const r = 78 + Math.sin(k * Math.PI) * 250 + (i % 2) * 14;
      s.p.set(HALL_CENTER.x + Math.sin(a) * r, 16 + ((i * 7) % 5) * 5, HALL_CENTER.z + Math.cos(a) * r);
      const n = valleyNearest(s.p.x, s.p.z, s.p.y);
      if (n && n.d < 9) {
        // Al costado del pico, no adentro.
        const dx = s.p.x - n.x;
        const dz = s.p.z - n.z;
        const l = Math.hypot(dx, dz) || 1;
        s.p.x += (dx / l) * (9 - n.d);
        s.p.z += (dz / l) * (9 - n.d);
      }
      const c = valleyClearance(s.p.x, s.p.z, 4);
      if (c > s.p.y - 3 && c < 60) s.p.y = c + 5;
      uSw.value[i].set(s.p.x, s.p.y, s.p.z, 0);
    });
  }
  const got = () => swarms.reduce((n, s) => n + (s.got ? 1 : 0), 0);

  function pose(dt, t) {
    // Boca abajo cuando va rápido; más parado cuando va lento o aterriza.
    const lean = 0.3 + 0.95 * smooth(4, 15, f.v);
    const extra = f.loop >= 0 ? -smooth(0, 1, f.loop) * Math.PI * 2 : 0;
    const twist = f.roll >= 0 ? smooth(0, 1, f.roll) * Math.PI * 2 * f.dir : 0;
    E.set(-f.pitch + extra, heading, f.bank + twist);
    rig.quaternion.setFromEuler(E);
    seatQuat.copy(rig.quaternion).multiply(q.setFromAxisAngle(tmp.set(1, 0, 0), lean));
    // Tu mascota, al costado y un poquito atrás, galopando en el aire.
    const sway = Math.sin(t * 1.3) * 0.22;
    tmp.set(1.75 + Math.sin(t * 0.7) * 0.2, -0.45 + sway, -0.35).applyQuaternion(q.setFromEuler(E.set(-f.pitch * 0.6, heading, f.bank * 0.6)));
    seat.pos.copy(rig.position).add(tmp);
    seat.quat.setFromEuler(E.set(-f.pitch * 0.7 - 0.06, heading, f.bank * 0.7 + Math.sin(t * 1.9) * 0.05));
    seat.heading = heading;
    // Las alas: aletean al despegar, al apretar y cuando sube; en picada se cierran un poco hacia atrás.
    const want = f.mode === 'takeoff' || f.beat > 0 ? 1 : 0.16 + smooth(0.05, 0.5, f.pitch) * 0.6;
    f.flapK += (want - f.flapK) * Math.min(1, dt * 4);
    const p0 = f.flapT;
    f.flapT += dt * (3.2 + 8.5 * f.flapK);
    if (Math.floor((p0 + 1.57) / 6.2832) !== Math.floor((f.flapT + 1.57) / 6.2832) && f.flapK > 0.45) flutter(0.35 + 0.5 * f.flapK);
    const fl = Math.sin(f.flapT) * (0.1 + 0.62 * f.flapK) - 0.1 + smooth(0.2, 0.9, -f.pitch) * 0.55;
    mine.group.position.set(0, 0.62, -0.17).applyQuaternion(seatQuat).add(tmp.set(0, -HOVER, 0).applyQuaternion(seatQuat)).add(rig.position);
    mine.group.quaternion.copy(seatQuat);
    mine.pose(f.open, fl);
    pets.group.visible = seat.on;
    if (seat.on) {
      pets.group.position.set(0, 0.42, 0).applyQuaternion(seat.quat).add(seat.pos);
      pets.group.quaternion.copy(seat.quat).multiply(q.setFromAxisAngle(tmp.set(1, 0, 0), 1.35));
      pets.pose(f.open, Math.sin(f.flapT * 1.35 + 1) * (0.28 + 0.4 * f.flapK));
    }
  }
  let goal = null; // la meseta del valle donde estás por bajar
  function toHome() {
    f.mode = 'home';
    f.t = 0;
    // De muy lejos vuelve más rápido: nunca más de unos 20 segundos.
    f.homeV = THREE.MathUtils.clamp(Math.hypot(home.x - rig.position.x, home.z - rig.position.z) / 13, 46, 320);
  }
  function stop() {
    f.mode = 'parked';
    f.open = 0;
    root.visible = false;
    wind(0);
    const done = f.onDone;
    f.onDone = null;
    done?.();
  }
  return {
    wings: true,
    get upper() { return !G; },
    get away() { return home.distanceToSquared(base) > 900; },
    danger: false,
    root,
    rig,
    seat,
    seatQuat,
    home,
    get mode() { return f.mode; },
    get flying() { return f.mode !== 'parked'; },
    get stars() { return { got: got(), total: SWARMS }; },
    get speed() { return f.v; },
    get turbo() { return Math.min(1, Math.max(0, (f.v - 12) / 26)); },
    get altitude() { return rig.position.y; },
    get ceiling() { return CEIL; },
    get yaw() { return heading; },
    get open() { return f.open; },
    get tricks() { return f.tricks; },
    get canTrick() { return f.mode === 'fly' && f.roll < 0 && f.loop < 0; },
    get tricking() { return f.roll >= 0 || f.loop >= 0; },
    // Desde dónde se salta (y a dónde se vuelve).
    from(p, yaw, air = null, garden = null) {
      G = air;
      home.copy(p);
      base.copy(garden || p);
      heading = yaw;
      rig.position.copy(p).y += HOVER;
      uLit.value = 1;
    },
    // Esperando en el círculo del jardín: se abren y se cierran despacito. `k`: cuánto se ven (0 a 1).
    rest(p, yaw, t, k) {
      if (f.mode !== 'parked') return;
      root.visible = k > 0.01;
      if (!root.visible) return;
      bug.visible = pets.group.visible = false;
      mine.group.position.set(p.x, p.y + 1.05 + (reduced ? 0 : Math.sin(t * 1.1) * 0.05), p.z);
      mine.group.rotation.set(0.12, yaw, 0);
      mine.pose(k * 1.12, 0.5 + (reduced ? 0 : Math.sin(t * 1.6) * 0.42));
    },
    seatWorld(out, side = 1) {
      if (side !== 1) return out.copy(home);
      return out.set(0, -HOVER, 0).applyQuaternion(seatQuat).add(rig.position);
    },
    nextStar(out) { return near < 0 ? null : out.copy(swarms[near].p); },
    takeOff({ onStar, onDone }) {
      if (f.mode !== 'parked') return false;
      Object.assign(f, { mode: 'takeoff', t: 0, v: 0, pitch: 0, bank: 0, yawVel: 0, flapT: 0, flapK: 1, open: 0, roll: -1, loop: -1, tricks: 0, beat: 0, climb: 0, onStar, onDone });
      placeSwarms();
      for (const p of uTr.value) p.copy(rig.position);
      root.visible = bug.visible = true;
      odo = 0;
      pose(0, 0);
      return true;
    },
    goHome() { if (f.mode === 'fly' || f.mode === 'takeoff') { home.copy(base); goal = null; toHome(); } },
    // Bajar acá: el claro más cómodo que tengas adelante (o cerca).
    land() {
      if (f.mode !== 'fly') return false;
      const P = rig.position;
      // Arriba de las nubes se baja en las mesetas del valle, a la orilla del lago.
      if (!G) {
        goal = mesaAhead(P, heading);
        if (!goal) return false;
        const L = perchOf(goal);
        home.set(L.x, L.y, L.z);
        toHome();
        return true;
      }
      const D0 = 13 + Math.min(80, Math.max(0, P.y - G.ground(P.x, P.z))) * 1.05;
      for (let ring = 0; ring < 9; ring++) {
        const d = D0 + ring * (ring < 5 ? 9 : 30);
        for (let k = 0; k < (ring < 5 ? 13 : 20); k++) {
          const a = heading + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / (ring < 5 ? 8 : 10);
          const x = P.x + Math.sin(a) * d;
          const z = P.z + Math.cos(a) * d;
          if (!G.flat(x, z)) continue;
          home.set(x, G.ground(x, z), z);
          toHome();
          return true;
        }
      }
      return false;
    },
    loop() { if (!this.canTrick) return false; f.loop = 0; f.tricks++; f.v = Math.max(f.v, 17); flutter(1); return true; },
    roll(dir = 0) { if (!this.canTrick) return false; f.roll = 0; f.dir = dir || (f.yawVel < -0.05 ? -1 : 1); f.tricks++; flutter(1); return true; },
    push() { f.beat = 1.2; },
    update(dt, t, input = { x: 0, y: 0 }) {
      if (f.mode === 'parked' || dt <= 0) return;
      uLit.value = G ? 0.62 + 0.38 * DAY_U.uDay.value : 1;
      f.t += dt;
      f.beat = Math.max(0, f.beat - dt);
      const P = rig.position;
      if (f.mode === 'takeoff') {
        // Tres aleteos fuertes y arriba.
        f.open = smooth(0.1, 0.9, f.t);
        const k = smooth(0.5, 3.4, f.t);
        f.v = 2 + 14 * k;
        f.pitch = 0.75 * Math.sin(Math.PI * Math.min(1, f.t / 3.6)) ** 0.8;
        P.x += Math.sin(heading) * f.v * Math.cos(f.pitch) * dt * smooth(0.3, 0.9, f.t);
        P.z += Math.cos(heading) * f.v * Math.cos(f.pitch) * dt * smooth(0.3, 0.9, f.t);
        P.y += (7.5 * smooth(0.45, 1.4, f.t) + Math.sin(f.flapT) * 1.2 * k) * dt;
        if (G) P.y += Math.max(0, G.glide(P, Math.sin(heading), Math.cos(heading), 60, odo) - P.y) * (1 - Math.exp(-dt * 2.4 * smooth(0.4, 2, f.t)));
        if (f.t > 3.4) f.mode = 'fly';
      } else {
        let x = THREE.MathUtils.clamp(input.x || 0, -1, 1);
        let want = -THREE.MathUtils.clamp(input.y || 0, -1, 1);
        want = want > 0 ? want * 0.72 : want * 0.95;
        if (!input.y) want = -0.05;
        const flap = !!input.boost;
        if (flap) f.beat = 0.25;
        const lo = G ? G.glide(P, Math.sin(heading), Math.cos(heading), THREE.MathUtils.clamp(f.v * 5, 70, 620), odo) : LOW;
        if (f.mode === 'home') {
          // Vuelve solo: apunta a la terraza, alto mientras haya picos en el medio, y baja planeando.
          tmp.subVectors(home, P);
          const d = Math.hypot(tmp.x, tmp.z);
          const turn = wrap(Math.atan2(tmp.x, tmp.z) - heading);
          if (d > 6) x = THREE.MathUtils.clamp(-turn * 1.6, -1, 1);
          let yW = d > 60 ? Math.max(30, Math.min(70, d * 0.3)) : home.y + HOVER + 0.4 + d * 0.32;
          // Si hay un pico en el camino, lo pasa por arriba.
          if (G) yW = d > 60 ? Math.max(lo + 5, Math.min(110, 10 + d * 0.24)) : Math.max(lo + 0.3, yW);
          else for (const a of [6, 16, 30, 48]) if (a < d) yW = Math.max(yW, valleyClearance(P.x + (tmp.x / d) * a, P.z + (tmp.z / d) * a, 3, goal) + (goal ? 1.5 : 3));
          f.climb = Math.max(0, f.climb - dt);
          if (f.climb > 0) yW = P.y + 30;
          want = THREE.MathUtils.clamp((yW - P.y) * 0.06, -0.8, 0.95);
          const vW = G ? Math.max(5.5, Math.min(f.homeV * (0.25 + 0.75 * Math.max(0, Math.cos(turn))), d * 0.42)) : f.climb > 0 ? 18 : d > 160 ? 46 : Math.max(5.5, Math.min(30, d * 0.42));
          f.v += (vW - f.v) * Math.min(1, dt * (G ? 3 : 1.6));
          // Los últimos metros los hace derechito a su lugar.
          if (d < 9 || f.t > 70) {
            const l = 1 - Math.exp(-dt * 2.2);
            P.x += (home.x - P.x) * l;
            P.z += (home.z - P.z) * l;
            P.y += Math.max((home.y + HOVER - P.y) * l, -dt * 13);
            f.v += (0 - f.v) * l;
            f.pitch += (0 - f.pitch) * l;
            f.bank += (0 - f.bank) * l;
            f.open = Math.min(f.open, smooth(0, 1.2, P.y - home.y - HOVER + 0.5) + 0.05);
            f.beat = 0.2;
            pose(dt, t);
            if (d < 0.5 && P.y - home.y - HOVER < 0.12) stop();
            return;
          }
        } else {
          // Planeo: la picada acelera, la subida frena; aleteando, empuja.
          f.v += (2.7 + (flap ? 10 : 0) - 10.5 * Math.sin(f.pitch) - 0.0118 * f.v * f.v) * dt;
          f.v = THREE.MathUtils.clamp(f.v, 6.5, 44);
          if (f.v < 9.5 && !flap) want = Math.min(want, -0.12 + (f.v - 6.5) * 0.1);
        }
        // Las nubes te devuelven y arriba de todo no se sube más.
        if (G) {
          // Al ras del pasto, sí; adentro de la tierra, no. Cuanto más rápido bajás, antes empieza a enderezarse.
          const r = 1.4 + Math.max(0, -Math.sin(f.pitch) * f.v) * 0.55;
          const h = P.y - lo;
          if (h < 0) want = Math.max(want, Math.min(0.95, 0.24 - h * 0.12));
          else if (h < r) want = Math.max(want, (1 - h / r) * 0.62 - 0.12);
          const top = G.ceil(P, Math.sin(heading), Math.cos(heading));
          if (P.y > top - 3) want = Math.min(want, Math.max(-0.7, (top - 3 - P.y) * 0.12));
        } else if (P.y < LOW + 5) want = Math.max(want, (LOW + 5 - P.y) * 0.13);
        if (P.y > CEIL) want = Math.min(want, -0.15);
        f.pitch += (want - f.pitch) * Math.min(1, dt * 2.3);
        f.yawVel += (-x * 1.25 - f.yawVel) * Math.min(1, dt * 3);
        heading += f.yawVel * dt;
        f.bank += (-f.yawVel * 0.62 - f.bank) * Math.min(1, dt * 4);
        fwd.set(Math.sin(heading) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(heading) * Math.cos(f.pitch));
        P.addScaledVector(fwd, f.v * dt);
        odo += f.v * dt;
        if (G) {
          G.push(P, fwd, f.v, dt);
          if (P.y < lo) P.y += (lo - P.y) * (1 - Math.exp(-dt * 5));
          P.y = Math.max(P.y, G.floor(P.x, P.z, P.y, false) - 0.6);
        } else P.y = Math.max(LOW, P.y);
        // Las paredes te desvían y las copas te levantan (nunca te frenan en seco).
        const n = G ? null : valleyNearest(P.x, P.z, P.y);
        if (n && n.d < 4.5) {
          const dx = P.x - n.x;
          const dz = P.z - n.z;
          const l = Math.hypot(dx, dz) || 1;
          const push = 4.5 - n.d;
          P.x += (dx / l) * Math.min(push, (4 + push * 9) * dt);
          P.z += (dz / l) * Math.min(push, (4 + push * 9) * dt);
          if (n.d < 1) { P.x += (dx / l) * (1 - n.d); P.z += (dz / l) * (1 - n.d); }
          // Volviendo sola, trepa al ras de la pared en vez de rodearla.
          if (f.mode === 'home') f.climb = 1.2;
          // Dobla para el lado que ya iba, al ras de la pared.
          const cr = fwd.x * dz - fwd.z * dx;
          const into = -(fwd.x * dx + fwd.z * dz) / l;
          if (into > 0) heading += Math.sign(cr || 1) * into * (0.6 + push * 0.5) * dt;
        }
        const c = G ? -Infinity : valleyClearance(P.x, P.z, 1.5);
        if (c > P.y && c - P.y < 9) { P.y += Math.min(c - P.y, dt * 16); f.pitch = Math.max(f.pitch, 0.18); }
        // El salón y su terraza: por arriba.
        const dh = Math.hypot(P.x - HALL_CENTER.x, P.z - HALL_CENTER.z);
        if (!G && dh < 40 && f.mode === 'fly') { const top = 12 * (1 - smooth(33, 40, dh)); if (P.y < top) P.y += Math.min(top - P.y, dt * 14); }
        if (f.roll >= 0) { f.roll += dt / 0.95; if (f.roll >= 1) f.roll = -1; }
        if (f.loop >= 0) { f.loop += dt / 1.5; P.y += Math.sin(f.loop * Math.PI * 2) * 7 * dt; if (f.loop >= 1) f.loop = -1; }
        // ¿Venís bajando justo a la terraza? Entonces aterrizás.
        if (!G && f.mode === 'fly' && f.t > 9 && P.y < 7 && Math.hypot(P.x - home.x, P.z - home.z) < 13) { toHome(); }
        wind(Math.min(1, f.v / 34));
      }
      // La estela: por dónde pasaste.
      const tr = uTr.value;
      for (let i = 0; i < TRAIL; i++) {
        // Lo de adelante gira con vos un ratito después: el grupo dobla como una bandada.
        const ahead = 15 - (i / (TRAIL - 1)) * 17;
        tmp.set(Math.sin(heading) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(heading) * Math.cos(f.pitch)).multiplyScalar(ahead).add(P);
        const k = f.t < 0.1 && f.mode === 'takeoff' ? 1 : 1 - Math.exp(-dt * (5 + f.v * 0.5));
        tr[i].addScaledVector(fwd, f.v * dt).lerp(tmp, k);
      }
      // Los enjambres.
      near = -1;
      let nd = Infinity;
      swarms.forEach((s, i) => {
        if (s.got) { s.k = Math.min(1, s.k + dt * 0.55); uSw.value[i].w = s.k; return; }
        const d = s.p.distanceTo(P);
        if (d < 8.5) {
          s.got = true;
          f.beat = 0.9;
          f.v = Math.min(40, f.v + 6);
          f.onStar?.(got(), SWARMS, got() === SWARMS);
        } else if (d < nd) { nd = d; near = i; }
      });
      pose(dt, t);
    },
    camera(cam, dt, snap = false) {
      const tall = cam.aspect < 0.8;
      baseFov ??= cam.fov - (cam.userData.wide || 0);
      const k = smooth(8, 36, f.v);
      const back = (tall ? 8.2 : 6.6) + 2.2 * k;
      const cp = Math.cos(f.pitch * 0.55);
      tmp.set(rig.position.x - Math.sin(heading) * back * cp, rig.position.y + 1.7 - Math.sin(f.pitch * 0.55) * back, rig.position.z - Math.cos(heading) * back * cp);
      tmp.y = Math.max(tmp.y, G ? G.ground(tmp.x, tmp.z) + 1.1 : 2.6);
      const look = fwd.set(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(7).add(rig.position);
      look.y += Math.sin(f.pitch) * 5 + (tall ? 0.2 : 0.7);
      if (snap) { camPos.copy(cam.position); camLook.copy(rig.position); return; }
      const lag = f.mode === 'takeoff' ? 1.6 + f.t * 1.4 : 6.5;
      camPos.lerp(tmp, 1 - Math.exp(-dt * lag));
      camLook.lerp(look, 1 - Math.exp(-dt * (lag + 3)));
      cam.position.copy(camPos);
      cam.lookAt(camLook);
      cam.rotateZ(f.bank * (reduced ? 0.1 : 0.34));
      cam.fov += (baseFov + (reduced ? 2 : 13) * k - cam.fov) * Math.min(1, dt * 2.5);
      cam.updateProjectionMatrix();
    },
    resetCamera(cam) { if (baseFov !== null) { cam.fov = baseFov; cam.updateProjectionMatrix(); } },
  };
}
