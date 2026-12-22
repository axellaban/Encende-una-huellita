// El trineo de los renos (Navidad): estacionado en el jardín, listo para salir. Te subís (con tu mascota, si la
// estás paseando: se sienta a tu lado), los renos arrancan al galope, el trineo despega y volás por encima del
// jardín manejando con la palanca: a los costados dobla, arriba sube, abajo baja. Por el cielo hay estrellas
// doradas para juntar pasando por adentro de cada aro; al terminar (o cuando quieras) vuelve solo y aterriza
// donde estaba. Usa las piezas horneadas de Navidad con los mismos materiales que el resto (no compila nada nuevo
// al despegar: los aros y la estela quedan "visibles" muy abajo del mundo mientras no se usan).
import * as THREE from 'three';
import { uTime, groundY, HALL_CENTER, PLAZA, MEADOW, CREEK_Z } from './world.js';
import { jingle, starChime, setFlightWind } from '../audio.js';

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
export function createSleighRide({ root, scene, kit, tier, glowTex, mats, pivot, hips, x, z, heading, colliders, reduced, upper = false, spots: spotList = null, extraFloor = null, avoid = null, dryAt = null, roam = ROAM }) {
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
      const r = new THREE.Group();
      r.position.set(side * 0.55, 0, 3.0 + p * 2.05);
      const trunk = new THREE.Mesh(kit.reindeer_trunk, mats.body);
      r.add(trunk);
      const legs = [['b', -1, 0], ['f', -1, 0.12], ['b', 1, 0.06], ['f', 1, 0.18]].map(([k, s, off]) => {
        const hip = new THREE.Group();
        const h = hips[k];
        hip.position.set(s * h[0], h[1], h[2]);
        hip.add(new THREE.Mesh(k === 'f' ? kit.reindeer_leg_f : kit.reindeer_leg_b, mats.body));
        r.add(hip);
        return { hip, off, front: k === 'f' };
      });
      const neck = new THREE.Group();
      neck.position.copy(pivot);
      const head = new THREE.Mesh(kit.reindeer_head, mats.head);
      head.position.copy(pivot).negate();
      neck.add(head);
      r.add(neck);
      rig.add(r);
      trunk.userData.kind = 'sleigh';
      head.userData.kind = 'sleigh';
      pickables.push(trunk, head);
      team.push({ r, legs, neck, ph: Math.random() * 6, look: Math.random() * 10 });
      reins.push(side * 0.3 * S, 0.72 * S, 1.05 * S, r.position.x, 1.22, r.position.z + 0.42);
    }
  }
  // Riendas doradas y una vara entre los dos primeros renos.
  const reinMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.7, 1.2, 0.5) });
  rig.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(reins, 3)), reinMat));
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
  const ringGeo = new THREE.TorusGeometry(2.3, 0.11, 6, 48);
  const starGeo = new THREE.ShapeGeometry(starShape(0.85, 0.36));
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, spots.length);
  const starMat = ringMat.clone();
  starMat.side = THREE.DoubleSide;
  const starM = new THREE.InstancedMesh(starGeo, starMat, spots.length);
  const glows = [];
  const RING_C = new THREE.Color(1.5, 1.05, 0.42);
  const STAR_C = new THREE.Color(1.7, 1.3, 0.6);
  const NEXT_C = new THREE.Color(2.0, 1.45, 0.6);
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
    got: 0, curve: null, len: 1, u: 0, onDone: null, onStar: null, autoHome: false,
    // Acrobacias: el rizo (modo 'loop') y el tirabuzón (encima del vuelo, `roll` de 0 a 1).
    loopA: 0, loopP: new THREE.Vector3(), loopF: new THREE.Vector3(), loopR: 10, roll: -1, rollDir: 1, rollOff: new THREE.Vector3(), tricks: 0,
  };
  const fwd = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const petSeat = { pos: new THREE.Vector3(), heading: 0, quat: new THREE.Quaternion() };
  const right = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const maxAlt = () => home.y + (upper ? 230 : MAX_ALT);
  let baseFov = null;
  const seatQuat = new THREE.Quaternion();

  // Alto de las montañas y lomas más 6 m (sólo en el jardín, con Navidad), o -Infinity.
  const terrainAhead = (px, pz) => (!upper && colliders?.terrainAt ? colliders.terrainAt(px, pz) + 6 : -Infinity);
  function floorAt(px, pz) {
    let m = gY(px, pz) + (upper ? 5.5 : MIN_ALT);
    if (!upper && colliders) {
      // Rasante sobre la nieve, pero por arriba de árboles, faroles y bancos (del jardín y del mundo abierto).
      const g0 = m - MIN_ALT;
      for (const list of [colliders.circles, colliders.openCircles]) {
        if (!list) continue;
        for (const c of list) {
          if (c.r <= 0.12 || c.lx !== undefined) continue;
          const dx = px - c.x;
          const dz = pz - c.z;
          if (dx * dx + dz * dz < (c.r + 2.6) * (c.r + 2.6)) { m = Math.max(m, g0 + 8); break; }
        }
      }
      if (Math.hypot(px + 24, pz - 8) < 10) m = Math.max(m, 15); // el ahuehuete
    }
    if (extraFloor) m = Math.max(m, extraFloor(px, pz));
    if (!upper && Math.hypot(px - PLAZA.x, pz - PLAZA.z) < 7) m = Math.max(m, 15.5); // el árbol gigante
    if (Math.hypot(px - HALL_CENTER.x, pz - HALL_CENTER.z) < 17) m = Math.max(m, 13.5); // la pérgola y el poste
    if (!upper && colliders?.roofAt) m = Math.max(m, colliders.roofAt(px, pz) + 3.5); // las casas del pueblito
    if (!upper && colliders?.wonderTop) m = Math.max(m, colliders.wonderTop(px, pz)); // pinares y árboles gigantes
    if (!upper && colliders?.terrainAt) m = Math.max(m, colliders.terrainAt(px, pz) + 6); // montañas y lomas (Navidad)
    return m;
  }

  function animateTeam(dt, t, run) {
    f.gallop += dt * (2 + run * 6.5);
    for (const d of team) {
      if (run > 0.05) {
        const w = f.gallop + d.ph;
        d.r.position.y = Math.max(0, Math.sin(w)) * 0.08 * run;
        d.r.rotation.x = Math.sin(w) * 0.06 * run;
        for (const l of d.legs) l.hip.rotation.x = ((l.front ? -0.55 : 0.6) + Math.sin(w + l.off * 6.28) * 0.45) * run;
        d.neck.rotation.x = (-0.25 + Math.sin(w + 1) * 0.06) * run;
        d.neck.rotation.y = 0;
      } else {
        // Estacionados: respiran, miran a un lado y a otro, a veces bajan la cabeza.
        d.r.position.y = 0;
        d.r.rotation.x = 0;
        for (const l of d.legs) l.hip.rotation.x *= Math.max(0, 1 - dt * 4);
        d.look -= dt;
        if (d.look < 0) d.look = 3 + Math.random() * 6;
        d.neck.rotation.y = Math.sin(t * 0.3 + d.ph) * 0.35;
        d.neck.rotation.x = Math.sin(t * 0.21 + d.ph * 2) > 0.7 ? 0.5 : Math.sin(t * 1.1 + d.ph) * 0.03;
      }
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
    }
    return true;
  }
  function landing() {
    if (upper || f.mode !== 'fly' || f.roll >= 0) return null;
    const alt = rig.position.y - gY(rig.position.x, rig.position.z);
    if (alt > 42) return null;
    const yaw = rig.rotation.y;
    for (let d = 16 + alt * 1.1; d < 75; d += 6) {
      const px = rig.position.x + Math.sin(yaw) * d;
      const pz = rig.position.z + Math.cos(yaw) * d;
      if (canLandAt(px, pz, yaw)) return { x: px, z: pz, yaw };
    }
    return null;
  }

  function startHome() {
    home.copy(base);
    heading = baseHeading;
    // Curva de vuelta: sigue un poco hacia adelante, da la vuelta por detrás del lugar y entra derechito.
    const hf = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const p0 = rig.position.clone();
    fwd.set(Math.sin(rig.rotation.y), 0, Math.cos(rig.rotation.y));
    const pts = [p0, p0.clone().addScaledVector(fwd, 22)];
    const a = home.clone().addScaledVector(hf, -55).setY(home.y + 18);
    const b = home.clone().addScaledVector(hf, -16).setY(home.y + 4);
    if (p0.distanceTo(a) > 30) pts.push(a);
    pts.push(b, home.clone().addScaledVector(hf, -3).setY(home.y + 0.4), home.clone());
    f.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    f.len = f.curve.getLength();
    // Desde muy lejos (en el piso 99 se puede ir hasta donde quieras) vuelve más rápido: unos 25 s como mucho.
    f.homeSpeed = Math.max(BASE_SPEED, Math.min(70, f.len / 25));
    f.u = 0;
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
      home.set(L.x, gY(L.x, L.z), L.z);
      heading = L.yaw;
      const p0 = rig.position.clone();
      const back = new THREE.Vector3(Math.sin(L.yaw), 0, Math.cos(L.yaw));
      const D = Math.hypot(L.x - p0.x, L.z - p0.z);
      const pts = [p0, p0.clone().addScaledVector(back, D * 0.4).setY(home.y + (p0.y - home.y) * 0.62), home.clone().addScaledVector(back, -D * 0.22).setY(home.y + Math.min(2.4, (p0.y - home.y) * 0.2)), home.clone().addScaledVector(back, -2.5).setY(home.y + 0.25), home.clone()];
      f.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      f.len = f.curve.getLength();
      f.homeSpeed = Math.min(BASE_SPEED, Math.max(9, f.speed * 0.7));
      f.u = 0;
      f.landing = true;
      f.mode = 'home';
      return true;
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
    get altitude() { return rig.position.y - gY(rig.position.x, rig.position.z); },
    // Hasta dónde se puede subir (sobre el lugar de despegue), para el altímetro.
    get ceiling() { return maxAlt() - home.y; },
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
    takeOff({ onStar, onDone }) {
      if (f.mode !== 'parked') return false;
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
      const k = snap ? 0 : 1 - Math.exp(-dt * (3.2 + Math.max(0, f.speed - 20) * 0.14)); // rápido, la cámara no se queda atrás
      camPos.lerp(want, k);
      camLook.lerp(look, Math.min(1, dt * 6));
      // Que nunca quede abajo del suelo (al aterrizar).
      camPos.y = Math.max(camPos.y, gY(camPos.x, camPos.z) + 1.2, terrainAhead(camPos.x, camPos.z) - 4);
      cam.position.copy(camPos);
      cam.lookAt(camLook);
      // Sensación de velocidad: la cámara se inclina un poco con las curvas y el campo de visión se abre al acelerar.
      if (baseFov === null) baseFov = cam.fov;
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
        for (const l of lamps) l.material.opacity = 0.75 + 0.12 * Math.sin(t * 7 + l.id);
        return;
      }
      f.t += dt;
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
        if (f.t > 4.6) f.mode = 'fly';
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
        f.vy += (climb * (input.boost ? CLIMB * 1.3 : CLIMB) - f.vy) * Math.min(1, dt * 2.2);
        rig.position.y += f.vy * dt;
        if (avoid) avoid(rig.position);
        // Mira adelante: si viene un árbol, una casa o un pilar, sube antes de llegar.
        const px = rig.position.x;
        const pz = rig.position.z;
        // Las montañas se ven venir de más lejos (a 25 y 45 m): sube con tiempo, como un avión.
        const q = Math.max(1, f.speed / 22); // más rápido, mira más lejos
        const fl = Math.max(floorAt(px, pz), floorAt(px + fwd.x * 7, pz + fwd.z * 7) - 0.6, floorAt(px + fwd.x * 15, pz + fwd.z * 15) - 1.8,
          terrainAhead(px + fwd.x * 25 * q, pz + fwd.z * 25 * q) - 3 * q, terrainAhead(px + fwd.x * 45 * q, pz + fwd.z * 45 * q) - 9 * q,
          ...(q > 1.3 ? [floorAt(px + fwd.x * 24, pz + fwd.z * 24) - 3, floorAt(px + fwd.x * 34, pz + fwd.z * 34) - 5.5] : []));
        if (rig.position.y < fl) { rig.position.y += (fl - rig.position.y) * Math.min(1, dt * 3.5 * q); f.vy = Math.max(f.vy, 0); }
        // Sobre una montaña alta, el techo sube con ella.
        const top = Math.max(maxAlt(), fl + 45);
        if (rig.position.y > top) { rig.position.y += (top - rig.position.y) * Math.min(1, dt * 2); f.vy = Math.min(f.vy, 0); }
        // Bien alto se vuela más rápido (hay lugar) y el turbo crece mientras lo tenés apretado: de paseo a cometa.
        f.turbo = Math.max(0, Math.min(1, (f.turbo || 0) + (input.boost ? dt / 4.5 : -dt / 1.2)));
        f.push = Math.max(0, (f.push || 0) - dt / 3.4);
        const want = BASE_SPEED + smooth(25, 170, rig.position.y) * 11 + Math.max(0, -f.vy) * 0.6 + (input.boost ? 11 : 0) + smooth(0, 1, f.turbo) * 20 + smooth(0, 1, f.push) * 17;
        f.speed += (want - f.speed) * Math.min(1, dt * 1.5);
        rig.position.addScaledVector(fwd, f.speed * dt);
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
        const fl = floorAt(rig.position.x, rig.position.z);
        if (rig.position.y < fl) rig.position.y = fl;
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
        f.speed = THREE.MathUtils.lerp(f.homeSpeed || BASE_SPEED, 1.2, smooth(0.7, 1, u));
        f.u = Math.min(1, u + (f.speed * dt) / f.len);
        f.curve.getPointAt(f.u, rig.position);
        const tg = f.curve.getTangentAt(Math.min(0.999, f.u), tmp);
        // De vuelta, que pase por arriba de lo que haya en el camino (casas, árboles, pilares), mirando un poco adelante.
        {
          const la = Math.max(10, f.speed * 1.6);
          const ahead = f.landing ? -Infinity : f.u < 0.9 ? Math.max(floorAt(rig.position.x, rig.position.z), floorAt(rig.position.x + tg.x * 10, rig.position.z + tg.z * 10),
            terrainAhead(rig.position.x + tg.x * la, rig.position.z + tg.z * la) - 4) : -Infinity;
          const need = Math.max(0, ahead - rig.position.y);
          f.lift = (f.lift || 0) + (need - (f.lift || 0)) * Math.min(1, dt * (need > (f.lift || 0) ? 5 : 1.2));
          rig.position.y += f.lift;
        }
        const yaw = Math.atan2(tg.x, tg.z);
        const dy = wrap(yaw - rig.rotation.y);
        f.yawVel = dy / Math.max(dt, 1e-3) * 0.3;
        rig.rotation.y += dy * Math.min(1, dt * 5);
        f.vy = tg.y * f.speed;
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
      f.pitch += (THREE.MathUtils.clamp(-f.vy * 0.035, -0.3, 0.3) - f.pitch) * Math.min(1, dt * 3);
      const ground = f.mode === 'takeoff' && f.t < 1 || (f.mode === 'home' && f.u > 0.97);
      rig.rotation.z = ground ? f.bank * 0.2 : f.bank + Math.sin(t * 1.3) * 0.02;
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
