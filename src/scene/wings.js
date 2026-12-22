// Alas de monarca (pisos altos): saltás de la terraza y planeás por el valle del cielo. En la tradición del Día de
// Muertos, las mariposas monarca que llegan en noviembre son las almas que vuelven a visitar a los suyos.
//
// Se vuela como planea un pájaro: en picada se gana velocidad, al subir se pierde, y apretando se aletea. Entre los picos
// hay enjambres de monarcas: si los cruzás se suman a tu estela. Tu mascota vuela al lado, con sus propias alitas. Acá no
// se choca: las paredes y las copas te desvían y las nubes te devuelven para arriba.
//
// Por fuera se maneja igual que un trineo (sleighride.js): mismas funciones, así la pantalla del vuelo sirve para los dos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime, rand, HALL_CENTER } from './world.js';
import { valleyClearance, valleyNearest } from './valley.js';

const SWARMS = 12;
const TRAIL = 16; // el camino por el que te acompañan los enjambres: de adelante tuyo hasta apenas atrás
const CEIL = 210;
const LOW = 3.2; // tan cerca de las nubes, se levanta solo
const HOVER = 0.85; // del piso al centro del cuerpo
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- el dibujo de las alas ----------
// Un ala de monarca pintada: naranja con nervaduras negras, borde negro con pintitas blancas. Mitad izquierda del lienzo: la de
// adelante; mitad derecha: la de atrás. La bisagra (el cuerpo) queda a la izquierda de cada mitad.
export function monarchTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const wing = (ox, pts, cells, dots) => {
    g.save();
    g.translate(ox, 0);
    const shape = () => { g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) g.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); g.closePath(); };
    shape();
    g.fillStyle = '#150b0c';
    g.fill();
    shape();
    g.clip();
    // Las celdas de color, entre las nervaduras.
    for (const cell of cells) {
      const gr = g.createLinearGradient(0, 128, 230, 110);
      gr.addColorStop(0, '#ff9d1c');
      gr.addColorStop(0.55, '#f9720f');
      gr.addColorStop(1, '#d9430c');
      g.fillStyle = gr;
      g.beginPath();
      const n = cell.length;
      // Con las puntas redondeadas: pasa por la mitad de cada lado.
      for (let i = 0; i < n; i++) {
        const a = cell[i];
        const b = cell[(i + 1) % n];
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (i === 0) { const z = cell[n - 1]; g.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); }
        g.quadraticCurveTo(a[0], a[1], m[0], m[1]);
      }
      g.fill();
    }
    for (const [x, y, r, col] of dots) { g.fillStyle = col || '#fff6e6'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  const rim = (list, r) => list.map(([x, y], i) => [x, y, r * (0.75 + 0.5 * ((i * 7) % 3) / 2)]);
  wing(0, [[4, 150], [40, 90], [130, 14], [214, 12], [250, 14], [252, 44], [240, 74], [226, 116], [206, 150], [186, 176], [130, 196], [50, 184], [4, 150]], [
    [[16, 146], [60, 100], [118, 66], [138, 78], [120, 122], [66, 146]],
    [[126, 60], [168, 38], [186, 46], [150, 78]],
    [[146, 86], [186, 56], [200, 72], [186, 98], [140, 116]],
    [[134, 124], [184, 106], [180, 134], [128, 146]],
    [[120, 152], [176, 142], [160, 166], [108, 170]],
    [[22, 156], [68, 152], [112, 150], [98, 172], [54, 172]],
  ], [...rim([[206, 26], [224, 30], [236, 44], [234, 62], [226, 82], [218, 100], [208, 120], [198, 138], [186, 154], [170, 168]], 4.4), ...rim([[196, 38], [212, 46], [218, 62], [210, 84]], 3), [214, 60, 5, '#ffb347']]);
  wing(256, [[4, 96], [60, 58], [140, 50], [184, 74], [226, 100], [222, 156], [192, 196], [160, 236], [96, 238], [58, 200], [26, 168], [2, 130], [4, 96]], [
    [[18, 100], [66, 74], [104, 84], [96, 128], [52, 136]],
    [[112, 78], [150, 76], [178, 96], [150, 116], [106, 118]],
    [[106, 126], [152, 122], [184, 108], [188, 142], [120, 152]],
    [[108, 158], [184, 150], [170, 184], [122, 182]],
    [[92, 136], [102, 160], [116, 190], [100, 206], [70, 176]],
    [[26, 128], [82, 140], [62, 170], [40, 158]],
  ], [...rim([[196, 92], [208, 112], [212, 134], [206, 158], [194, 178], [178, 198], [158, 214], [136, 224], [112, 224], [88, 214]], 4.6), ...rim([[192, 120], [196, 146], [184, 168], [164, 190], [140, 206], [116, 210]], 3)]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Un ala (la derecha) de tamaño 1: adelante y atrás en una sola malla, con un poco de comba. Mira a +z, crece hacia +x.
function wingGeometry() {
  const part = (u0, w, h, y0, z, tilt) => {
    const g = new THREE.PlaneGeometry(1, 1, 7, 5).translate(0.5, 0, 0);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      uv.setX(i, u0 + uv.getX(i) * 0.5);
      p.setXYZ(i, x * w, y * h + y0, z - 0.16 * x * x * w - 0.05 * y * y);
    }
    return g.rotateZ(tilt);
  };
  const g = mergeGeometries([part(0, 1.0, 0.92, 0.2, 0, 0.14), part(0.5, 0.8, 0.82, -0.36, -0.03, -0.12)]);
  g.computeVertexNormals();
  return g;
}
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
  const bug = new THREE.Mesh(one, new THREE.ShaderMaterial({
    uniforms: { uTime, uSw, uTr, map: { value: tex } },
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
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD;
      void main(){
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        // Las alas dejan pasar el sol: un poco de luz propia, y de lejos más, para que el enjambre se vea.
        gl_FragColor = vec4(c.rgb * (1.05 + 0.5 * smoothstep(20.0, 120.0, vD)) + vec3(0.03, 0.02, 0.03), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  bug.frustumCulled = false;
  root.add(bug);
  const swarms = Array.from({ length: SWARMS }, () => ({ p: new THREE.Vector3(), got: false, k: 0 }));

  // ---------- el vuelo ----------
  const home = new THREE.Vector3();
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
      s.got = false;
      s.k = 0;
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
    upper: true,
    away: false,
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
    from(p, yaw) { home.copy(p); heading = yaw; rig.position.copy(p).y += HOVER; },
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
      root.visible = true;
      pose(0, 0);
      return true;
    },
    goHome() { if (f.mode === 'fly' || f.mode === 'takeoff') { f.mode = 'home'; f.t = 0; } },
    land() { return false; },
    loop() { if (!this.canTrick) return false; f.loop = 0; f.tricks++; f.v = Math.max(f.v, 17); flutter(1); return true; },
    roll(dir = 0) { if (!this.canTrick) return false; f.roll = 0; f.dir = dir || (f.yawVel < -0.05 ? -1 : 1); f.tricks++; flutter(1); return true; },
    push() { f.beat = 1.2; },
    update(dt, t, input = { x: 0, y: 0 }) {
      if (f.mode === 'parked' || dt <= 0) return;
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
        if (f.t > 3.4) f.mode = 'fly';
      } else {
        let x = THREE.MathUtils.clamp(input.x || 0, -1, 1);
        let want = -THREE.MathUtils.clamp(input.y || 0, -1, 1);
        want = want > 0 ? want * 0.72 : want * 0.95;
        if (!input.y) want = -0.05;
        const flap = !!input.boost;
        if (flap) f.beat = 0.25;
        if (f.mode === 'home') {
          // Vuelve solo: apunta a la terraza, alto mientras haya picos en el medio, y baja planeando.
          tmp.subVectors(home, P);
          const d = Math.hypot(tmp.x, tmp.z);
          if (d > 6) x = THREE.MathUtils.clamp(-wrap(Math.atan2(tmp.x, tmp.z) - heading) * 1.6, -1, 1);
          let yW = d > 60 ? Math.max(30, Math.min(70, d * 0.3)) : home.y + HOVER + 0.4 + d * 0.32;
          // Si hay un pico en el camino, lo pasa por arriba.
          for (const a of [6, 16, 30, 48]) if (a < d) yW = Math.max(yW, valleyClearance(P.x + (tmp.x / d) * a, P.z + (tmp.z / d) * a, 3) + 3);
          f.climb = Math.max(0, f.climb - dt);
          if (f.climb > 0) yW = P.y + 30;
          want = THREE.MathUtils.clamp((yW - P.y) * 0.06, -0.8, 0.95);
          const vW = f.climb > 0 ? 18 : d > 160 ? 46 : Math.max(5.5, Math.min(30, d * 0.42));
          f.v += (vW - f.v) * Math.min(1, dt * 1.6);
          // Los últimos metros los hace derechito a su lugar.
          if (d < 9 || f.t > 70) {
            const l = 1 - Math.exp(-dt * 2.2);
            P.x += (home.x - P.x) * l;
            P.z += (home.z - P.z) * l;
            P.y += (home.y + HOVER - P.y) * l;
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
        if (P.y < LOW + 5) want = Math.max(want, (LOW + 5 - P.y) * 0.13);
        if (P.y > CEIL) want = Math.min(want, -0.15);
        f.pitch += (want - f.pitch) * Math.min(1, dt * 2.3);
        f.yawVel += (-x * 1.25 - f.yawVel) * Math.min(1, dt * 3);
        heading += f.yawVel * dt;
        f.bank += (-f.yawVel * 0.62 - f.bank) * Math.min(1, dt * 4);
        fwd.set(Math.sin(heading) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(heading) * Math.cos(f.pitch));
        P.addScaledVector(fwd, f.v * dt);
        P.y = Math.max(LOW, P.y);
        // Las paredes te desvían y las copas te levantan (nunca te frenan en seco).
        const n = valleyNearest(P.x, P.z, P.y);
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
        const c = valleyClearance(P.x, P.z, 1.5);
        if (c > P.y && c - P.y < 9) { P.y += Math.min(c - P.y, dt * 16); f.pitch = Math.max(f.pitch, 0.18); }
        // El salón y su terraza: por arriba.
        const dh = Math.hypot(P.x - HALL_CENTER.x, P.z - HALL_CENTER.z);
        if (dh < 40 && f.mode === 'fly') { const top = 12 * (1 - smooth(33, 40, dh)); if (P.y < top) P.y += Math.min(top - P.y, dt * 14); }
        if (f.roll >= 0) { f.roll += dt / 0.95; if (f.roll >= 1) f.roll = -1; }
        if (f.loop >= 0) { f.loop += dt / 1.5; P.y += Math.sin(f.loop * Math.PI * 2) * 7 * dt; if (f.loop >= 1) f.loop = -1; }
        // ¿Venís bajando justo a la terraza? Entonces aterrizás.
        if (f.mode === 'fly' && f.t > 9 && P.y < 7 && Math.hypot(P.x - home.x, P.z - home.z) < 13) { f.mode = 'home'; f.t = 0; }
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
      baseFov ??= cam.fov;
      const k = smooth(8, 36, f.v);
      const back = (tall ? 8.2 : 6.6) + 2.2 * k;
      const cp = Math.cos(f.pitch * 0.55);
      tmp.set(rig.position.x - Math.sin(heading) * back * cp, rig.position.y + 1.7 - Math.sin(f.pitch * 0.55) * back, rig.position.z - Math.cos(heading) * back * cp);
      tmp.y = Math.max(tmp.y, 2.6);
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
