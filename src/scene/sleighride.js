// El trineo de los renos (Navidad): estacionado en el jardín, listo para salir. Te subís (con tu mascota, si la
// estás paseando: se sienta a tu lado), los renos arrancan al galope, el trineo despega y volás por encima del
// jardín manejando con la palanca: a los costados dobla, arriba sube, abajo baja. Por el cielo hay estrellas
// doradas para juntar pasando por adentro de cada aro; al terminar (o cuando quieras) vuelve solo y aterriza
// donde estaba. Usa las piezas horneadas de Navidad con los mismos materiales que el resto (no compila nada nuevo
// al despegar: los aros y la estela quedan "visibles" muy abajo del mundo mientras no se usan).
import * as THREE from 'three';
import { createDeer } from './deer.js';
import { createCrash } from './crash.js';
import { uTime, groundY, HALL_CENTER, PLAZA, MEADOW, CREEK_Z } from './world.js';
import { jingle, starChime, setFlightWind } from '../audio.js';
import { aroundGuard, guardAt } from './guardianplan.js';

const S = 1.25; // tamaño del trineo (entran dos)
const SEAT_Y = 0.69 * S; // arriba del almohadón
const SEAT_Z = -0.44 * S;
const BASE_SPEED = 14;
const MIN_ALT = 4.2; // sobre el suelo abierto (sobre árboles, faroles y casas sube solo)
const MAX_ALT = 260; // sobre el lugar donde despega (en el piso 99, más: ahí todo es cielo)
const CLIMB = 14; // m/s subiendo o bajando a fondo
const LOOP_DUR = 3.1; // la vuelta al mundo (un rizo entero)
const ROLL_DUR = 1.25; // la pirueta (un tirabuzón)
const ROAM = Infinity; // se puede volar para cualquier lado (el mundo de abajo también es infinito)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Dónde están las estrellas: una vuelta por arriba de todo lo lindo del jardín.
function starSpots() {
  const H = HALL_CENTER;
  return [
    [PLAZA.x + 7, 17, PLAZA.z - 2],
    [4, 13, 33],
    [24, 10, CREEK_Z + 1],
    [44, 17, 22],
    [MEADOW.x, 12, MEADOW.z - 2],
    [38, 22, -8],
    [18, 20, H.z - 2],
    [H.x, 24, H.z],
    [-18, 19, H.z - 8],
    [-44, 27, -12],
    [-56, 36, -40],
    [-40, 15, 18],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
}

function starShape(r0, r1) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? r1 : r0;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return s;
}

// `upper`: el trineo del piso 99 (sobre el mar de nubes). Ahí el mundo no termina (`roam` infinito), las estrellas
// van entre los pilares del valle (`spots`), `extraFloor(x, z)` dice qué tan alto pasar sobre un pilar y `avoid(pos)`
// empuja hacia afuera si te metés de costado en uno.
export function createSleighRide({ root, scene, kit, tier, glowTex, mats, pivot, hips, x, z, heading, colliders, reduced, upper = false, spots: spotList = null, extraFloor = null, landingAt = null, avoid = null, dryAt = null, roam = ROAM, flame = null }) {
  const gY = (px, pz) => groundY(px, pz, upper);
  const rig = new THREE.Group();
  rig.name = upper ? 'trineo-del-cielo' : 'trineo-de-los-renos';
  rig.rotation.order = 'YXZ';
  rig.userData.noSnow = true;
  const home = new THREE.Vector3(x, gY(x, z), z); // dónde está estacionado (cambia si aterrizás en otro lado)
  const base = home.clone(); // su lugar de siempre
  const baseHeading = heading;
  rig.position.copy(home);
  rig.rotation.y = heading;
  const pickables = [];

  const sleigh = new THREE.Group();
  sleigh.scale.setScalar(S);
  const box = new THREE.Mesh(kit.sleigh, mats.sleigh);
  sleigh.add(box);
  if (kit.sleigh_runner) sleigh.add(new THREE.Mesh(kit.sleigh_runner, mats.runner));
  rig.add(sleigh);
  box.userData.kind = 'sleigh';
  pickables.push(box);

  // Un farolito colgado adelante, a cada lado.
  const lamps = [];
  for (const sx of [-1, 1]) {
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.4, 1.6, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
    l.position.set(sx * 0.62 * S, 0.95 * S, 0.98 * S);
    l.scale.setScalar(0.7);
    rig.add(l);
    lamps.push(l);
  }

  // La tropilla: dos renos (cuatro en Alta/Ultra) enganchados adelante, con patas que galopan.
  const pairs = tier.grass >= 18000 ? 2 : 1;
  const team = [];
  const reins = [];
  for (let p = 0; p < pairs; p++) {
    for (const side of [-1, 1]) {
      const d = createDeer({ kit, mat: mats.body, hips, pivot });
      const r = d.g;
      r.position.set(side * 0.55, 0, 3.0 + p * 2.05);
      rig.add(r);
      d.hit.userData.kind = 'sleigh';
      pickables.push(d.hit);
      team.push({ r, d, ph: Math.random() * 6, look: 0, yaw: 0, nod: 0 });
      reins.push(side * 0.3 * S, 0.72 * S, 1.05 * S, r.position.x, 1.22, r.position.z + 0.42);
    }
  }
  // Riendas doradas y una vara entre los dos primeros renos.
  const reinMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.7, 1.2, 0.5) });
  const reinLines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(reins, 3)), reinMat);
  rig.add(reinLines);
  root.add(rig);

  // Choques mientras está estacionado (se apagan al despegar).
  const circles = [];
  const localCircles = [[0, 0.55 * S, 0.9], [0, -0.5 * S, 0.9], ...team.map((d) => [d.r.position.x, d.r.position.z, 0.55])];
  for (const [lx, lz, r] of localCircles) {
    const c = { x: 0, z: 0, r, r0: r, ground: !upper, lx, lz };
    c.low = true;
    circles.push(c);
    colliders.circles.push(c);
  }
  let active = true; // el del piso 99 sólo choca cuando estás en ese piso
  function placeColliders(on) {
    on = on && active;
    const cy = Math.cos(rig.rotation.y);
    const sy = Math.sin(rig.rotation.y);
    for (const c of circles) {
      c.x = rig.position.x + c.lz * sy + c.lx * cy;
      c.z = rig.position.z + c.lz * cy - c.lx * sy;
      c.r = on ? c.r0 : 0;
    }
  }
  placeColliders(true);

  // ---------- estela dorada (el mismo shader que el trineo del cielo) ----------
  const N = reduced ? 0 : tier.grass >= 18000 ? 420 : 240;
  let trail = null;
  let tPos = null;
  let tBorn = null;
  let tNext = 0;
  if (N) {
    const geo = new THREE.BufferGeometry();
    tPos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    tBorn = new THREE.BufferAttribute(new Float32Array(N).fill(-1e5), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', tPos);
    geo.setAttribute('aBorn', tBorn);
    geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(N).map(() => Math.random()), 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform float uPx; attribute float aBorn; attribute float aSeed; varying float vA;
        void main(){
          float age = max(uTime - aBorn, 0.0);
          vec3 p = position;
          p.y -= age * age * 0.45 + age * 0.4;
          p.x += sin(age * 1.7 + aSeed * 30.0) * age * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = (1.0 - smoothstep(0.0, 3.2, age)) * (0.6 + 0.4 * sin(uTime * 18.0 + aSeed * 50.0));
          gl_PointSize = clamp((0.4 + aSeed * 0.5) * uPx * 900.0 / max(-mv.z, 1.0), 1.0, 9.0 * uPx);
        }`,
      fragmentShader: `varying float vA;
        void main(){
          float r = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(0.0, 0.5, r)) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(2.4, 1.75, 0.75) * a, a);
        }`,
    });
    trail = new THREE.Points(geo, mat);
    trail.frustumCulled = false;
    trail.renderOrder = 7;
    trail.userData.noSnow = true;
    scene.add(trail);
  }
  const tmp = new THREE.Vector3();
  function spark(p) {
    if (!trail) return;
    const i = (tNext = (tNext + 1) % N);
    tPos.setXYZ(i, p.x, p.y, p.z);
    tBorn.array[i] = uTime.value;
  }

  // ---------- estrellas para juntar ----------
  const spots = spotList || starSpots();
  const stars = new THREE.Group();
  stars.name = 'estrellas-del-vuelo';
  stars.userData.noSnow = true;
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  // Sin resplandor (Ahorro), sumar luz sobre el azul de la noche daba blanco: ahí el dorado tapa (y se va igual al apagarse).
  if (!tier.bloom) Object.assign(ringMat, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor });
  const ringGeo = new THREE.TorusGeometry(2.3, 0.11, 6, 48);
  const starGeo = new THREE.ShapeGeometry(starShape(0.85, 0.36));
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, spots.length);
  const starMat = ringMat.clone();
  starMat.side = THREE.DoubleSide;
  const starM = new THREE.InstancedMesh(starGeo, starMat, spots.length);
  const glows = [];
  const gold = (r, g, b) => (tier.bloom ? new THREE.Color(r, g, b) : new THREE.Color(r * 0.7, g * 0.3, b * 0.04));
  const RING_C = gold(1.5, 1.05, 0.42);
  const STAR_C = gold(1.7, 1.3, 0.6);
  const NEXT_C = gold(2.0, 1.45, 0.6);
  const state = spots.map((p, i) => {
    const prev = spots[(i + spots.length - 1) % spots.length];
    const next = spots[(i + 1) % spots.length];
    const dir = next.clone().sub(prev).setY(0).normalize();
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 1.6, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
    g.position.copy(p);
    g.scale.setScalar(4.5);
    stars.add(g);
    glows.push(g);
    return { p, yaw: Math.atan2(dir.x, dir.z), got: false, pop: 0 };
  });
  for (let i = 0; i < spots.length; i++) { rings.setColorAt(i, RING_C); starM.setColorAt(i, STAR_C); }
  rings.frustumCulled = false;
  starM.frustumCulled = false;
  stars.add(rings, starM);
  stars.position.y = -5000; // fuera de la vista hasta que despegues (pero ya compilado)
  scene.add(stars);
  const o3 = new THREE.Object3D();
  const cTmp = new THREE.Color();
  function drawStars(t) {
    for (let i = 0; i < state.length; i++) {
      const s = state[i];
      const k = s.got ? s.pop : 0;
      const sc = s.got ? 1 + k * 0.9 : 1 + Math.sin(t * 2.2 + i) * 0.04;
      o3.position.copy(s.p);
      o3.rotation.set(0, s.yaw, 0);
      o3.scale.setScalar(s.got && k >= 1 ? 0.0001 : sc);
      o3.updateMatrix();
      rings.setMatrixAt(i, o3.matrix);
      o3.rotation.set(0, s.yaw + t * 1.6 + i, 0);
      o3.scale.setScalar(s.got ? Math.max(0.0001, 1 - k) : 1 + Math.sin(t * 3 + i) * 0.08);
      o3.updateMatrix();
      starM.setMatrixAt(i, o3.matrix);
      const fade = s.got ? Math.max(0, 1 - k) : 1;
      rings.setColorAt(i, cTmp.copy(i === nearestIdx ? NEXT_C : RING_C).multiplyScalar(fade));
      starM.setColorAt(i, cTmp.copy(STAR_C).multiplyScalar(fade));
      glows[i].material.opacity = (i === nearestIdx ? 0.42 : 0.26) * fade;
    }
    rings.instanceMatrix.needsUpdate = true;
    starM.instanceMatrix.needsUpdate = true;
    rings.instanceColor.needsUpdate = true;
    starM.instanceColor.needsUpdate = true;
  }
  let nearestIdx = -1;

  // ---------- vuelo ----------
  const f = {
    mode: 'parked', t: 0, speed: 0, vy: 0, yawVel: 0, bank: 0, pitch: 0, gallop: 0, bell: 0, emit: 0,
    fl: undefined, flV: 0, odo: 0, liftV: 0,
    got: 0, curve: null, len: 1, u: 0, onDone: null, onStar: null, autoHome: false,
    // Acrobacias: el rizo (modo 'loop') y el tirabuzón (encima del vuelo, `roll` de 0 a 1).
    loopA: 0, loopP: new THREE.Vector3(), loopF: new THREE.Vector3(), loopR: 10, roll: -1, rollDir: 1, rollOff: new THREE.Vector3(), tricks: 0, gust: 0, brave: 0, danger: false,
  };
  const fwd = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const liftP = new THREE.Vector3();
  const petSeat = { pos: new THREE.Vector3(), heading: 0, quat: new THREE.Quaternion() };
  const right = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const maxAlt = () => home.y + (upper ? 230 : MAX_ALT);
  let baseFov = null;
  const seatQuat = new THREE.Quaternion();

  // Alto de las montañas y lomas más 6 m (sólo en el jardín, con Navidad), o -Infinity.
  // Con el turbo a fondo y lejos del jardín, los renos no llegan a esquivar: te podés estrellar (crash.js).
  const solid = (px, pz) => Math.max(gY(px, pz), colliders?.terrainAt ? colliders.terrainAt(px, pz) : -Infinity);
  const crash = !upper && flame ? createCrash({ root, rig, sleigh, team, reins: reinLines, lamps, tint: mats.sleigh.color, ground: solid, flame, glowTex, S, reduced }) : null;
  const vel = new THREE.Vector3();
  let risk = true;
  function hitAt(px, pz, y) {
    if (colliders.houseHit?.(px, pz, y)) return 'casa';
    const w = colliders.wonderHit?.(px, pz, y);
    if (w) return w;
    for (const list of [colliders.circles, colliders.openCircles]) {
      if (!list) continue;
      for (const c of list) {
        if (c.r <= 0.22 || c.lx !== undefined || c.low) continue;
        const dx = px - c.x;
        const dz = pz - c.z;
        if (dx * dx + dz * dz < (c.r + 0.9) ** 2 && y < (c.top ?? 7) * 0.8) return 'árbol';
      }
    }
    return null;
  }
  // Lo que pasa en este cuadro si vas a fondo: 'nieve', 'montaña', 'árbol'... o null. Rozar el piso no es chocar: rebota.
  function impact(dt) {
    const p = rig.position;
    const go = f.speed * dt;
    for (let d = 0; d <= go + 2.5; d += 1.4) {
      const h = hitAt(p.x + fwd.x * d, p.z + fwd.z * d, p.y + 0.6);
      if (h) return h;
    }
    const h0 = solid(p.x, p.z);
    if (p.y > h0 + 0.35) return null;
    const rise = ((solid(p.x + fwd.x * 3, p.z + fwd.z * 3) - h0) / 3) * f.speed;
    const into = rise - f.vy; // m/s contra la superficie
    if (into > 11) return rise > 6 ? 'montaña' : 'nieve';
    p.y = h0 + 0.35;
    f.vy = Math.max(f.vy, rise + into * 0.35);
    for (let i = 0; i < 6; i++) spark(tmp.set((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2).add(p));
    return null;
  }
  // ¿Te la vas a dar en el próximo segundo y pico? (para avisar)
  function danger() {
    for (let s = 0.15; s < 1.5; s += 0.15) {
      const x = rig.position.x + fwd.x * f.speed * s;
      const z = rig.position.z + fwd.z * f.speed * s;
      const y = rig.position.y + f.vy * s;
      if (y < solid(x, z) || hitAt(x, z, y + 0.6)) return true;
    }
    return false;
  }

  const terrainAhead = (px, pz) => (!upper && colliders?.terrainAt ? colliders.terrainAt(px, pz) + 6 : -Infinity);
  // Qué tan alto hay que pasar por (px, pz): sobre la nieve y por arriba de árboles, casas, pinos y montañas.
  function floorAt(px, pz, terrain = true, y = Infinity) {
    const g0 = gY(px, pz);
    let m = g0 + (upper ? 5.5 : MIN_ALT);
    if (!upper && colliders) {
      for (const list of [colliders.circles, colliders.openCircles]) {
        if (!list) continue;
        for (const c of list) {
          if (c.r <= 0.12 || c.lx !== undefined) continue;
          const w = (c.w ?? (c.r > 0.3 ? 3 : 0.8)) + 1.6;
          const dx = px - c.x;
          const dz = pz - c.z;
          if (dx * dx + dz * dz < w * w) m = Math.max(m, g0 + (c.top ?? (c.low ? 2 : c.r > 0.3 ? 8.3 : 4)) + 1.4);
        }
      }
      if (Math.hypot(px + 24, pz - 8) < 10) m = Math.max(m, 15); // el ahuehuete
    }
    if (extraFloor) m = Math.max(m, extraFloor(px, pz, f.goal));
    if (!upper && Math.hypot(px - PLAZA.x, pz - PLAZA.z) < 8.5) m = Math.max(m, 15.5); // el árbol gigante
    if (Math.hypot(px - HALL_CENTER.x, pz - HALL_CENTER.z) < 18) m = Math.max(m, 13.5); // la pérgola y el poste
    if (!upper && colliders?.roofAt) m = Math.max(m, colliders.roofAt(px, pz) + 3.5); // las casas del pueblito
    if (!upper && colliders?.wonderTop) m = Math.max(m, colliders.wonderTop(px, pz, y)); // pinares y árboles gigantes
    if (terrain) m = Math.max(m, terrainAhead(px, pz)); // montañas y lomas (Navidad)
    return m;
  }
  // El piso del vuelo: el terreno de adelante «estirado» para atrás con una pendiente suave. Si a 100 m hay una montaña,
  // el piso ya empieza a subir acá: el trineo la trepa como un avión, sin saltos. (Antes miraba tres puntos sueltos y
  // cada vez que uno entraba o salía de una ladera, pegaba un brinco.)
  const RISE = 0.6; // cuánto sube por metro hacia adelante
  const NOSE = 9; // los renos van adelante: ya tienen que estar arriba
  function glideFloor(px, pz, dx, dz, far) {
    // Los puntos quedan clavados al mundo (se corren con lo que avanzás, `f.odo`): así el piso crece parejo, sin temblor.
    let m = floorAt(px, pz, true, rig.position.y);
    for (let d = 3.2 - (f.odo % 3.2); d <= 58; d += 3.2) m = Math.max(m, floorAt(px + dx * d, pz + dz * d, false, rig.position.y) - Math.max(0, d - NOSE) * RISE);
    if (!upper && colliders?.terrainAt) for (let d = 7 - (f.odo % 7); d <= far; d += 7) m = Math.max(m, terrainAhead(px + dx * d, pz + dz * d) - Math.max(0, d - NOSE) * RISE);
    return m;
  }
  // Lo mismo para arriba: la copa de un árbol gigante (se pasa por abajo).
  function glideCeil(px, pz, dx, dz) {
    let m = Infinity;
    if (!upper && colliders?.wonderCeil) for (let d = -6; d <= 60; d += 6) m = Math.min(m, colliders.wonderCeil(px + dx * d, pz + dz * d, rig.position.y) + Math.max(0, d - NOSE) * RISE);
    return m;
  }

  function animateTeam(dt, t, run) {
    for (const d of team) {
      // Estacionados miran a un lado y a otro, y a veces bajan la cabeza; volando galopan con la vista al frente.
      d.look -= dt;
      if (d.look < 0) { d.look = 2.5 + Math.random() * 5; d.yaw = (Math.random() - 0.5) * 1.3; d.nod = Math.random() < 0.3 ? 0.55 : (Math.random() - 0.5) * 0.2; }
      d.d.update(dt, { fly: run, turn: run > 0.05 ? f.yawVel : 0, look: d.yaw * (1 - run), nod: d.nod * (1 - run) - f.pitch * 0.5 * run });
    }
  }

  // ¿Entra el trineo acá? (plano, seco, sin árboles, casas ni montañas)
  function canLandAt(px, pz, yaw) {
    if (upper || Math.hypot(px, pz) < 66) return false;
    const sx = Math.sin(yaw);
    const sz = Math.cos(yaw);
    for (const k of [-3, 0, 3.5, 7.5]) {
      const qx = px + sx * k;
      const qz = pz + sz * k;
      if (floorAt(qx, qz) > gY(qx, qz) + MIN_ALT + 0.05) return false;
      if (dryAt && !dryAt(qx, qz)) return false;
      if (guardAt(qx, qz, 2.5)) return false;
    }
    return true;
  }
  // Dónde bajar: primero derechito adelante; si no hay lugar, el claro más cómodo de los alrededores.
  function landing() {
    if (f.mode !== 'fly' || f.roll >= 0) return null;
    if (upper) return landingAt?.(rig.position, rig.rotation.y) || null;
    const p = rig.position;
    const alt = p.y - gY(p.x, p.z);
    const yaw = rig.rotation.y;
    const D0 = 18 + Math.min(60, Math.max(0, alt)) * 0.9;
    for (let ring = 0; ring < 9; ring++) {
      const d = D0 + ring * (ring < 5 ? 11 : 34);
      for (let k = 0; k < (ring < 5 ? 13 : 20); k++) {
        const a = ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / (ring < 5 ? 8 : 10);
        const px = p.x + Math.sin(yaw + a) * d;
        const pz = p.z + Math.cos(yaw + a) * d;
        if (canLandAt(px, pz, yaw + a)) return { x: px, z: pz, yaw: yaw + a };
      }
    }
    return null;
  }
  // Curva de bajada hasta un lugar, llegando derechito y apoyando los patines.
  function glideTo(L, speed) {
    home.set(L.x, gY(L.x, L.z), L.z);
    heading = L.yaw;
    const p0 = rig.position.clone();
    const back = new THREE.Vector3(Math.sin(L.yaw), 0, Math.cos(L.yaw));
    fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
    const D = Math.hypot(L.x - p0.x, L.z - p0.z);
    const dy = p0.y - home.y;
    const pts = [p0, p0.clone().addScaledVector(fwd, D * 0.18).addScaledVector(back, D * 0.2).setY(home.y + dy * 0.66),
      home.clone().addScaledVector(back, -D * 0.3).setY(home.y + Math.min(3.4, dy * 0.24)), home.clone().addScaledVector(back, -2.5).setY(home.y + 0.25), home.clone()];
    f.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    f.len = f.curve.getLength();
    f.homeSpeed = speed;
    f.u = 0;
    f.lift = 0;
    f.liftV = 0;
    f.landing = true;
    f.mode = 'home';
  }

  // `L`: en el piso 99, la meseta donde bajar; si no, a la terraza de siempre.
  function startHome(L = null) {
    f.goal = L ? L.it : null;
    f.landing = !!L;
    if (L) home.set(L.x, L.y, L.z); else home.copy(base);
    heading = L ? L.yaw : baseHeading;
    // Curva de vuelta: sigue un poco hacia adelante, da la vuelta por detrás del lugar y entra derechito.
    const hf = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const p0 = rig.position.clone();
    fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
    const pts = [p0, p0.clone().addScaledVector(fwd, 22)];
    const a = home.clone().addScaledVector(hf, -55).setY(home.y + 18);
    const b = home.clone().addScaledVector(hf, -16).setY(home.y + 4);
    const side = upper ? null : aroundGuard(p0.x, p0.z, a.x, a.z);
    if (side) pts.push(new THREE.Vector3(side[0], Math.max(home.y + 20, Math.min(p0.y, 70)), side[1])); // le da la vuelta al Fausto gigante
    if (p0.distanceTo(a) > 30) pts.push(a);
    pts.push(b, home.clone().addScaledVector(hf, -3).setY(home.y + 0.4), home.clone());
    f.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    f.len = f.curve.getLength();
    // Desde muy lejos (en el piso 99 se puede ir hasta donde quieras) vuelve más rápido: unos 25 s como mucho.
    f.homeSpeed = Math.max(BASE_SPEED, Math.min(70, f.len / 25));
    f.u = 0;
    f.lift = 0;
    f.liftV = 0;
    f.mode = 'home';
  }

  return {
    hips,
    pivot,
    base,
    get away() { return home.distanceToSquared(base) > 1; },
    // Dónde podría aterrizar si se lo pedís ahora (o null).
    landing,
    land() {
      const L = landing();
      if (!L) return false;
      if (upper) startHome(L); else glideTo(L, Math.min(26, Math.max(10, f.speed * 0.75)));
      return true;
    },
    // Lo llamás desde donde estés: baja del cielo y te espera cerquita.
    comeTo(px, pz) {
      if (upper || f.mode !== 'parked') return false;
      for (let r = 9; r < 40; r += 3) {
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2 + r;
          const x = px + Math.sin(a) * r;
          const z = pz + Math.cos(a) * r;
          const yaw = a + Math.PI / 2; // de costado: se ve entero al llegar
          if (!canLandAt(x, z, yaw)) continue;
          placeColliders(false);
          rig.position.set(x - Math.sin(yaw) * 85, gY(x, z) + 34, z - Math.cos(yaw) * 85);
          rig.rotation.set(0, yaw, 0);
          f.t = 0;
          f.speed = 18;
          f.vy = 0;
          f.yawVel = 0;
          f.onDone = null;
          glideTo({ x, z, yaw }, 19);
          jingle(12, 0.8);
          return true;
        }
      }
      return false;
    },
    // Vuelve a su lugar de siempre, vacío (si te volviste al salón sin él).
    comeBack() {
      if (f.mode !== 'parked') return;
      home.copy(base);
      heading = baseHeading;
      rig.position.copy(home);
      rig.rotation.set(0, heading, 0);
      placeColliders(true);
    },
    // Un envión (al juntar una estela entera de estrellas).
    push(k = 1) { f.push = Math.max(f.push || 0, k); },
    get turbo() { return f.turbo || 0; },
    spots,
    rig,
    pickables,
    mats,
    get mode() { return f.mode; },
    get flying() { return f.mode !== 'parked'; },
    get stars() { return { got: state.filter((s) => s.got).length, total: state.length }; },
    get speed() { return f.speed; },
    get altitude() { return rig.position.y - (upper ? 0 : gY(rig.position.x, rig.position.z)); },
    // Hasta dónde se puede subir (sobre el lugar de despegue), para el altímetro.
    get ceiling() { return maxAlt() - (upper ? 0 : home.y); },
    upper,
    // Prende o apaga sus choques (el del piso 99 está en el mismo lugar que cosas del jardín).
    setActive(v) { active = !!v; placeColliders(f.mode === 'parked'); },
    seat: petSeat,
    seatQuat,
    // Dónde pararse para subir (al costado del trineo).
    boardDistance(p) {
      tmp.set(0.95 * S, 0, SEAT_Z);
      rig.localToWorld(tmp);
      return Math.hypot(p.x - tmp.x, p.z - tmp.z);
    },
    // De qué lado está alguien (1 = derecha, -1 = izquierda) y los puntos por donde se sube (moves.js).
    sideOf(p) { return rig.worldToLocal(tmp.copy(p)).x >= 0 ? 1 : -1; },
    local(x, y, z) { return rig.localToWorld(new THREE.Vector3(x, y, z)); },
    spot(side, what) {
      const [x, y, z] = { ground: [side * 1.12 * S, 0, SEAT_Z + 0.28 * S], pet: [side * 1.12 * S, 0, SEAT_Z - 0.3 * S], step: [side * 0.62 * S, 0.3 * S, SEAT_Z + 0.34 * S], floor: [0.27 * S, 0.3 * S, SEAT_Z + 0.36 * S] }[what];
      const p = rig.localToWorld(new THREE.Vector3(x, y, z));
      if (!y) p.y = gY(p.x, p.z);
      return p;
    },
    // Con el trineo quieto: deja al día el asiento de tu mascota (en vuelo se calcula en cada cuadro).
    settle() {
      rig.updateMatrixWorld();
      rig.localToWorld(petSeat.pos.set(-0.27 * S, SEAT_Y, SEAT_Z));
      petSeat.heading = rig.rotation.y;
      petSeat.quat.copy(rig.getWorldQuaternion(seatQuat));
    },
    // Se hamaca un poquito cuando alguien sube o baja.
    nudge(v) { f.rockV = (f.rockV || 0) + v * 0.22; },
    // Hacia dónde mirar el próximo aro (en el plano), para la flechita de la pantalla.
    nextStar(out) {
      if (nearestIdx < 0) return null;
      return out.copy(state[nearestIdx].p);
    },
    // Dónde queda tu asiento en el mundo (el personaje va con las caderas sobre el almohadón).
    seatWorld(out, side = 1) {
      out.set(side * 0.27 * S, SEAT_Y - 0.34, SEAT_Z);
      return rig.localToWorld(out);
    },
    get yaw() { return rig.rotation.y; },
    get home() { return home; },
    set risk(v) { risk = !!v; },
    set gust(v) { f.gust = v; }, // la ventisca lo zarandea
    get danger() { return f.mode === 'fly' && !!f.danger; },
    get thrown() { return crash?.thrown; },
    get wreck() { return crash?.wreck; },
    get crashT() { return f.mode === 'crash' ? f.t : 1e9; },
    // Para probar (?debug): estrellarse ya.
    crashNow(kind = 'nieve') { if (crash && f.mode === 'fly') { fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y)); vel.copy(fwd).multiplyScalar(f.speed).setY(-12); f.mode = 'crash'; f.t = 0; stars.position.y = -5000; crash.start(rig.position, vel, kind); f.onCrash?.(kind); } },
    // Arrancar de nuevo: el trineo entero, estacionado donde estaba al despegar.
    recover() {
      crash.reset();
      rig.position.copy(home);
      rig.rotation.set(0, heading, 0);
      rig.updateMatrixWorld();
      Object.assign(f, { mode: 'parked', speed: 0, vy: 0, yawVel: 0, bank: 0, pitch: 0, lift: 0, turbo: 0, push: 0, brave: 0, roll: -1, onDone: null, danger: false });
      placeColliders(true);
      setFlightWind(0);
      if (trail) trail.geometry.setDrawRange(0, 0);
    },
    takeOff({ onStar, onDone, onCrash }) {
      if (f.mode !== 'parked') return false;
      f.onCrash = onCrash;
      f.brave = 0;
      crash?.arm();
      f.mode = 'takeoff';
      f.t = 0;
      f.speed = 0;
      f.vy = 0;
      f.yawVel = 0;
      f.onStar = onStar;
      f.onDone = onDone;
      for (const s of state) { s.got = false; s.pop = 0; }
      stars.position.y = 0;
      placeColliders(false);
      f.roll = -1;
      f.tricks = 0;
      f.turbo = 0;
      f.push = 0;
      f.landing = false;
      f.fl = undefined;
      f.goal = f.goal && home.y > 2 ? f.goal : null; // saliendo de una meseta: los pinos no están en la pista
      f.flV = 0;
      rig.getWorldQuaternion(seatQuat);
      petSeat.quat.copy(seatQuat);
      jingle(9, 0.8);
      return true;
    },
    goHome() { if (f.mode === 'fly' || f.mode === 'takeoff') { f.roll = -1; startHome(); } },
    // ¿Se puede hacer una acrobacia ahora? (volando, sin otra en curso)
    get canTrick() { return f.mode === 'fly' && f.roll < 0; },
    get tricking() { return f.mode === 'loop' || f.roll >= 0; },
    // La vuelta al mundo: un rizo vertical entero (sube, queda patas para arriba y vuelve a salir derecho).
    loop() {
      if (f.mode !== 'fly' || f.roll >= 0) return false;
      f.mode = 'loop';
      f.t = 0;
      f.loopA = 0;
      f.loopP.copy(rig.position);
      f.loopF.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
      f.loopR = 9 + Math.min(5, f.speed * 0.2);
      f.vy = 0;
      f.yawVel *= 0.3;
      f.tricks++;
      jingle(12, 0.9);
      return true;
    },
    // La pirueta: un tirabuzón (gira entero sobre sí mismo mientras sigue volando).
    roll(dir = 0) {
      if (f.mode !== 'fly' || f.roll >= 0) return false;
      f.roll = 0;
      f.rollDir = dir || (f.yawVel < -0.05 ? -1 : 1);
      f.rollOff.set(0, 0, 0);
      f.tricks++;
      jingle(8, 0.75);
      return true;
    },
    get tricks() { return f.tricks; },
    // La cámara de atrás (persecución), suavizada.
    camera(cam, dt, snap = false) {
      if (f.mode === 'crash') {
        // Primero sigue los tumbos; después se acerca despacito a vos, tirado en la nieve, con el fuego atrás.
        const T = crash.thrown;
        const k = smooth(0.9, 3.2, f.t);
        const c = tmp.copy(rig.position).lerp(T.pos, 0.35 + 0.42 * k);
        const w = crash.wreck;
        const a = Math.atan2(T.pos.x - w.x, T.pos.z - w.z) + 0.34 + f.t * 0.03;
        c.y += 0.9 * k;
        const R = 10 - 3 * k;
        const want = new THREE.Vector3(T.pos.x + Math.sin(a) * R, 0, T.pos.z + Math.cos(a) * R);
        want.y = Math.max(T.pos.y + 4 - 1.2 * k, solid(want.x, want.z) + 1.1);
        camPos.lerp(want, Math.min(1, dt * 1.9));
        camPos.y = Math.max(camPos.y, solid(camPos.x, camPos.z) + 0.8);
        camLook.lerp(c, Math.min(1, dt * 5));
        cam.position.copy(camPos);
        const sh = reduced ? 0 : 0.5 * Math.exp(-f.t * 3.4);
        cam.position.x += Math.sin(f.t * 71) * sh;
        cam.position.y += Math.sin(f.t * 83 + 1) * sh;
        cam.lookAt(camLook);
        cam.rotateZ(Math.sin(f.t * 57) * sh * 0.09);
        if (baseFov !== null) { cam.fov += (baseFov - cam.fov) * Math.min(1, dt * 2.4); cam.updateProjectionMatrix(); }
        return;
      }
      if (f.mode === 'loop') {
        // Durante el rizo, la cámara se queda a un costado y un poco atrás: se ve la vuelta entera.
        const R = f.loopR;
        right.crossVectors(UP, f.loopF).normalize();
        const c = tmp.copy(f.loopP).addScaledVector(UP, R).addScaledVector(f.loopF, 3);
        const want = new THREE.Vector3().copy(c).addScaledVector(right, -R * 2.3).addScaledVector(f.loopF, -R * 1.5);
        want.y = Math.max(want.y, gY(want.x, want.z) + 2, terrainAhead(want.x, want.z) - 4);
        const look = new THREE.Vector3().copy(c).lerp(rig.position, 0.55);
        camPos.lerp(want, Math.min(1, dt * 2.4));
        camLook.lerp(look, Math.min(1, dt * 5));
        cam.position.copy(camPos);
        cam.lookAt(camLook);
        return;
      }
      fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
      const back = f.mode === 'takeoff' ? 7.5 : 9 + Math.min(3.4, f.speed * 0.07);
      const want = tmp.copy(rig.position).addScaledVector(fwd, -back);
      // Bien alto, la cámara sube un poco más y mira hacia abajo: se ve el jardín y el pueblito desde arriba.
      const hi = smooth(20, 120, rig.position.y - home.y);
      want.y += 3.4 + Math.max(0, -f.vy) * 0.15 + hi * 3.5;
      const look = new THREE.Vector3().copy(rig.position).addScaledVector(fwd, 5);
      look.y += 1.3 + f.vy * 0.12 - hi * 4.5;
      if (snap) { camPos.copy(cam.position); camLook.copy(look); }
      const kv = 3.2 + Math.max(0, f.speed - 20) * 0.14; // rápido, la cámara no se queda atrás
      const k = snap ? 0 : 1 - Math.exp(-dt * kv);
      if (f.vy > 0 && f.mode === 'fly') want.y += (f.vy / kv) * 0.85; // ni abajo: trepando una montaña quedaba adentro de la ladera
      camPos.lerp(want, k);
      camLook.lerp(look, Math.min(1, dt * 6));
      // Que nunca quede abajo del suelo ni adentro de una ladera: se levanta de a poco (de golpe parecía un salto).
      const cf = Math.max(gY(camPos.x, camPos.z) + 1.2, terrainAhead(camPos.x, camPos.z) - 4);
      if (camPos.y < cf) camPos.y += (cf - camPos.y) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      cam.position.copy(camPos);
      cam.lookAt(camLook);
      // Sensación de velocidad: la cámara se inclina un poco con las curvas y el campo de visión se abre al acelerar.
      if (baseFov === null) baseFov = cam.fov - (cam.userData.wide || 0);
      cam.rotateZ(-f.bank * 0.28);
      // En la pirueta la cámara acompaña un poquito el giro (sin marear).
      if (f.roll >= 0) cam.rotateZ(Math.sin(f.roll * Math.PI) * 0.22 * f.rollDir);
      const wantFov = baseFov + (f.mode === 'fly' ? THREE.MathUtils.clamp((f.speed - 12) * 0.52, 0, 21) : 0);
      if (Math.abs(cam.fov - wantFov) > 0.05) {
        cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 2);
        cam.updateProjectionMatrix();
      }
    },
    // Al bajarse: el campo de visión de siempre.
    resetCamera(cam) {
      if (baseFov === null) return;
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      baseFov = null;
    },
    update(dt, t, input = { x: 0, y: 0, boost: 0 }) {
      if (f.mode === 'parked') {
        animateTeam(dt, t, 0);
        if (f.rock || f.rockV) {
          const h = Math.min(dt, 0.04);
          f.rockV += (-70 * (f.rock || 0) - 7 * f.rockV) * h;
          f.rock = (f.rock || 0) + f.rockV * h;
          if (Math.abs(f.rock) + Math.abs(f.rockV) < 4e-4) f.rock = f.rockV = 0;
          rig.rotation.z = f.rock;
        }
        for (const l of lamps) l.material.opacity = 0.75 + 0.12 * Math.sin(t * 7 + l.id);
        return;
      }
      f.t += dt;
      if (f.mode === 'crash') {
        crash.update(dt, t);
        animateTeam(dt, t, 1);
        return;
      }
      fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
      if (f.mode === 'takeoff') {
        // Arrancan al galope y en unos segundos ya están en el aire.
        f.speed = Math.min(BASE_SPEED, f.speed + dt * 5.5);
        const lift = smooth(0.4, 4.2, f.t);
        const y = home.y + lift * 15;
        f.vy = (y - rig.position.y) / Math.max(dt, 1e-3);
        rig.position.y = y;
        rig.position.addScaledVector(fwd, f.speed * dt);
        if (f.t > 2.4) {
          const steer = THREE.MathUtils.clamp(input.x, -1, 1);
          f.yawVel += (-steer * 0.8 - f.yawVel) * Math.min(1, dt * 2.5);
          rig.rotation.y += f.yawVel * dt;
        }
        if (f.t > 4.6) { f.mode = 'fly'; f.goal = null; }
      } else if (f.mode === 'fly') {
        let steer = THREE.MathUtils.clamp(input.x, -1, 1);
        // Muy lejos: dobla solo hacia el jardín.
        const rd = Math.hypot(rig.position.x, rig.position.z - 5);
        if (rd > roam) {
          const want = Math.atan2(-rig.position.x, 5 - rig.position.z);
          steer = THREE.MathUtils.clamp(-wrap(want - rig.rotation.y) * 1.5, -1, 1);
        }
        f.yawVel += (-steer * 0.85 - f.yawVel) * Math.min(1, dt * 2.8);
        rig.rotation.y += f.yawVel * dt;
        const climb = THREE.MathUtils.clamp(-input.y, -1, 1);
        const vUser = climb * (input.boost ? CLIMB * 1.3 : CLIMB);
        if (avoid) { const w = avoid(rig.position, fwd, f.speed, dt); f.yawVel += (w - f.yawVel) * Math.min(1, dt * 6 * Math.abs(w)); }
        const wantBrave = crash && risk && input.boost && Math.hypot(rig.position.x, rig.position.z) > 95 ? smooth(0.32, 0.62, f.turbo || 0) : 0;
        f.brave += (wantBrave - f.brave) * Math.min(1, dt * (wantBrave > f.brave ? 4 : 9));
        const dodge = upper || f.brave > 0.5 ? 0 : colliders?.wonderPush?.(rig.position, fwd, f.speed, dt) || 0; // y para pasar un arco por arriba o por abajo
        if (!upper) colliders?.guardPush?.(rig.position, fwd, f.speed, dt);
        const px = rig.position.x;
        const pz = rig.position.z;
        const fl = glideFloor(px, pz, fwd.x, fwd.z, 430);
        // Cuánto sube el piso (suavizado): el trineo lo acompaña en vez de correrlo de atrás.
        if (f.fl === undefined) f.fl = fl;
        f.flV += (THREE.MathUtils.clamp((fl - f.fl) / Math.max(dt, 1e-3), -8, 60) - f.flV) * Math.min(1, dt * 5);
        f.fl = fl;
        const over = rig.position.y - fl;
        let vNeed = -over * 2.6 + Math.max(0, f.flV) * smooth(9, 0, over);
        // En el valle las agujas son paredes: se las esquiva de costado (`avoid`) y se trepa sin tirones.
        if (upper) vNeed = Math.min(vNeed, 20);
        if (f.brave > 0.01) vNeed = THREE.MathUtils.lerp(vNeed, Math.min(vNeed, -60), f.brave);
        // Sobre una montaña alta, el techo sube con ella.
        const top = Math.max(maxAlt(), fl + 45);
        const vTop = (Math.min(top, glideCeil(px, pz, fwd.x, fwd.z)) - rig.position.y) * 2;
        const vWant = Math.max(Math.min(vUser, vTop) + dodge, vNeed);
        // El tirón tiene un tope (se siente un trineo pesado, no un resorte), salvo que se quede muy corto.
        const pull = (26 + Math.max(0, -over) * 9 + (vWant < f.vy ? 14 : 0)) * dt;
        f.vy += THREE.MathUtils.clamp((vWant - f.vy) * Math.min(1, dt * (vNeed > vUser ? 5.5 : 2.4)), -pull, pull);
        rig.position.y += f.vy * dt;
        // Por las dudas: nunca adentro de la ladera, y corrido de los troncos gigantes y los arcos de hielo.
        const hard = Math.max(gY(px, pz) + 2.2, terrainAhead(px, pz) - 3);
        if (rig.position.y < hard && f.brave < 0.5) rig.position.y += (hard - rig.position.y) * Math.min(1, dt * 12);
        // Bien alto se vuela más rápido (hay lugar) y el turbo crece mientras lo tenés apretado: de paseo a cometa.
        f.turbo = Math.max(0, Math.min(1, (f.turbo || 0) + (input.boost ? dt / 4.5 : -dt / 1.2)));
        f.push = Math.max(0, (f.push || 0) - dt / 3.4);
        const want = (vNeed > 14 ? 0.75 : 1) * BASE_SPEED + smooth(25, 170, rig.position.y) * 11 + Math.max(0, -f.vy) * 0.6 + (input.boost ? 11 : 0) + smooth(0, 1, f.turbo) * 20 + smooth(0, 1, f.push) * 17;
        f.speed += (want - f.speed) * Math.min(1, dt * 1.5);
        rig.position.addScaledVector(fwd, f.speed * dt);
        f.odo += f.speed * dt;
        f.danger = false;
        if (f.brave > 0.5 && f.roll < 0) {
          const kind = impact(dt);
          if (kind) {
            vel.copy(fwd).multiplyScalar(f.speed).setY(f.vy);
            f.mode = 'crash';
            f.t = 0;
            f.brave = 0;
            stars.position.y = -5000;
            setFlightWind(0);
            crash.start(rig.position, vel, kind);
            f.onCrash?.(kind);
            return;
          }
          f.danger = danger();
        }
        // El tirabuzón: además de girar, describe un caracolito alrededor de la línea de vuelo.
        if (f.roll >= 0) {
          f.roll = Math.min(1, f.roll + dt / ROLL_DUR);
          const a = smooth(0, 1, f.roll) * Math.PI * 2;
          right.set(fwd.z, 0, -fwd.x);
          const off = tmp.set(0, 0, 0).addScaledVector(right, Math.sin(a) * 1.6 * f.rollDir).addScaledVector(UP, (1 - Math.cos(a)) * 0.9);
          rig.position.add(off).sub(f.rollOff);
          f.rollOff.copy(off);
          if (f.roll >= 1) { f.roll = -1; f.rollOff.set(0, 0, 0); jingle(5, 0.5); }
        }
      } else if (f.mode === 'loop') {
        // La vuelta al mundo: un círculo vertical (sube, pasa patas para arriba y vuelve a salir derecho).
        const u = Math.min(1, f.t / LOOP_DUR);
        // Más despacio arriba (como de verdad) y un poco más rápido abajo.
        const a = Math.PI * 2 * (u * 0.55 + 0.45 * smooth(0, 1, u));
        f.loopA = a;
        const R = f.loopR;
        rig.position.copy(f.loopP).addScaledVector(UP, R * (1 - Math.cos(a))).addScaledVector(f.loopF, R * Math.sin(a) + 7 * u);
        // Si abajo del rizo el terreno sube, toda la vuelta se corre para arriba de a poco.
        const fl = glideFloor(rig.position.x, rig.position.z, f.loopF.x, f.loopF.z, 40);
        if (f.loopP.y < fl) f.loopP.y += (fl - f.loopP.y) * Math.min(1, dt * 4);
        f.speed += (BASE_SPEED + 6 - f.speed) * Math.min(1, dt * 2);
        f.yawVel *= Math.max(0, 1 - dt * 4);
        f.vy = 0;
        if (u >= 1) {
          f.mode = 'fly';
          f.pitch = 0;
          f.loopA = 0;
          jingle(7, 0.6);
        }
      } else if (f.mode === 'home') {
        // Vuelve sola por la curva: frena al final y apoya los patines.
        const u = f.u;
        // Frena en los últimos metros (antes frenaba en el último 30 %: desde lejos eran veinte segundos a paso de hombre).
        const hs = f.homeSpeed || BASE_SPEED;
        f.speed = THREE.MathUtils.lerp(hs, 1.6, smooth(1 - Math.min(0.3, (26 + hs * 1.1) / f.len), 1, u));
        f.u = Math.min(1, u + (f.speed * dt) / f.len);
        f.curve.getPointAt(f.u, rig.position);
        const tg = f.curve.getTangentAt(Math.min(0.999, f.u), tmp);
        // De vuelta, que pase por arriba de lo que haya en el camino (casas, árboles, montañas): lo que falta subir más
        // adelante ya empieza a pesar acá, así el trineo se levanta y baja en una sola curva suave.
        {
          const look = Math.max(26, f.speed * 2.6);
          let need = 0;
          for (let d = 0; d <= look; d += look / 14) {
            const u2 = Math.min(1, f.u + d / f.len);
            const rest = (1 - u2) * f.len; // al final apoya: ahí no se levanta
            if (rest < 9) break;
            f.curve.getPointAt(u2, liftP);
            const k = 1 - smooth(10, look, d);
            need = Math.max(need, (floorAt(liftP.x, liftP.z) - liftP.y) * k * smooth(9, 24, rest));
          }
          f.liftV += ((need - f.lift) * (need > f.lift ? 3.2 : 1.1) - f.liftV) * Math.min(1, dt * 5);
          f.lift = Math.max(0, f.lift + f.liftV * dt);
          rig.position.y += f.lift;
        }
        const yaw = Math.atan2(tg.x, tg.z);
        const dy = wrap(yaw - rig.rotation.y);
        f.yawVel = dy / Math.max(dt, 1e-3) * 0.3;
        rig.rotation.y += dy * Math.min(1, dt * 5);
        f.vy = tg.y * f.speed + f.liftV;
        if (f.u >= 1) {
          rig.rotation.y += wrap(heading - rig.rotation.y);
          rig.position.copy(home);
          f.mode = 'parked';
          f.landing = false;
          f.speed = 0;
          f.vy = 0;
          f.yawVel = 0;
          f.lift = 0;
          f.bank = 0;
          f.pitch = 0;
          rig.rotation.x = 0;
          rig.rotation.z = 0;
          stars.position.y = -5000;
          placeColliders(true);
          setFlightWind(0);
          if (trail) setTimeout(() => trail.geometry.setDrawRange(0, 0), 3500);
          jingle(6, 0.6);
          const done = f.onDone;
          f.onDone = null;
          done?.();
          return;
        }
      }
      // Inclinarse en las curvas y cabecear al subir y bajar.
      f.bank += (THREE.MathUtils.clamp(-f.yawVel * 0.55, -0.5, 0.5) - f.bank) * Math.min(1, dt * 3);
      f.pitch += (THREE.MathUtils.clamp(-f.vy * 0.03, -0.42, 0.32) - f.pitch) * Math.min(1, dt * 3);
      const ground = f.mode === 'takeoff' && f.t < 1 || (f.mode === 'home' && f.u > 0.97);
      rig.rotation.z = ground ? f.bank * 0.2 : f.bank + Math.sin(t * 1.3) * 0.02 + f.gust * (Math.sin(t * 2.9) * 0.07 + Math.sin(t * 5.3) * 0.035);
      rig.rotation.x = ground ? 0 : f.pitch + Math.sin(t * 0.9) * 0.015;
      if (f.mode === 'loop') rig.rotation.x = -f.loopA;
      if (f.roll >= 0) rig.rotation.z += smooth(0, 1, f.roll) * Math.PI * 2 * f.rollDir;
      rig.updateMatrixWorld();
      animateTeam(dt, t, Math.min(1, f.speed / 6));
      for (const l of lamps) l.material.opacity = 0.75 + 0.2 * Math.sin(t * 11 + l.id);
      // Asiento de tu mascota (al otro lado) y la orientación del asiento.
      petSeat.pos.set(-0.27 * S, SEAT_Y, SEAT_Z);
      rig.localToWorld(petSeat.pos);
      petSeat.heading = rig.rotation.y;
      rig.getWorldQuaternion(seatQuat);
      petSeat.quat.copy(seatQuat);
      // Estela: detrás de los patines y bajo las patas del primer par, sólo en el aire.
      const airborne = rig.position.y - home.y > 0.6 || f.mode === 'fly' || f.mode === 'loop';
      if (trail && airborne) {
        f.emit += dt * N / 2.9;
        while (f.emit >= 1) {
          f.emit -= 1;
          const k = Math.random();
          tmp.set((Math.random() - 0.5) * 1.2 * S, 0.05 + Math.random() * 0.3, k < 0.65 ? -1.2 * S + Math.random() * 0.6 : 2.6 + Math.random() * 2.2 * pairs);
          rig.localToWorld(tmp);
          spark(tmp);
        }
        tPos.needsUpdate = true;
        tBorn.needsUpdate = true;
        trail.geometry.setDrawRange(0, N);
      }
      // Cascabeles al ritmo del galope y el viento según la velocidad.
      f.bell -= dt;
      if (f.bell <= 0) {
        f.bell = 0.55 + Math.random() * 0.35;
        jingle(3 + (Math.random() * 3 | 0), 0.35 + Math.min(0.3, f.speed / 40));
      }
      setFlightWind(Math.min(1.35, f.speed / 24) * (airborne ? 1 : 0.3));
      // Estrellas: pasar por adentro de un aro (cerca del centro) la junta.
      let best = Infinity;
      nearestIdx = -1;
      for (let i = 0; i < state.length; i++) {
        const s = state[i];
        if (s.got) { if (s.pop < 1) s.pop = Math.min(1, s.pop + dt * 1.6); continue; }
        const d = Math.hypot(s.p.x - rig.position.x, s.p.y - rig.position.y - 0.8, s.p.z - rig.position.z);
        if (d < 3.1 && (f.mode === 'fly' || f.mode === 'loop')) {
          s.got = true;
          f.got++;
          const all = state.every((q) => q.got);
          starChime(f.got - 1, all);
          for (let k = 0; k < 60; k++) {
            tmp.set((Math.random() - 0.5) * 4.6, (Math.random() - 0.5) * 4.6, (Math.random() - 0.5) * 1.2).applyAxisAngle(THREE.Object3D.DEFAULT_UP, s.yaw).add(s.p);
            spark(tmp);
          }
          f.onStar?.(state.filter((q) => q.got).length, state.length, all);
          continue;
        }
        if (d < best) { best = d; nearestIdx = i; }
      }
      drawStars(t);
    },
  };
}
