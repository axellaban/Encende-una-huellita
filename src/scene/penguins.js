// Pingüinos del piso 99 (Navidad): una colonia que pasea por la terraza de nubes, se tira de panza a deslizarse,
// aletea, se acerca a saludarte y tiene pichones grises que siguen a sus papás. Todo hecho con geometría: un
// cuerpo (con cabeza, pico, ojos y patas, colores por vértice) y dos aletas por pingüino, en tres InstancedMesh
// (tres dibujos para toda la colonia). Los pichones son el mismo cuerpo más chico y teñido de gris (instanceColor).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blobShadowTexture } from './textures.js';

const C = {
  black: new THREE.Color('#151a24'),
  back: new THREE.Color('#1e2533'),
  white: new THREE.Color('#f1f3f7'),
  gold: new THREE.Color('#f2b632'),
  beak: new THREE.Color('#e8742a'),
  beakTip: new THREE.Color('#2a2026'),
  feet: new THREE.Color('#e27a36'),
  eye: new THREE.Color('#0b0b10'),
  shine: new THREE.Color('#ffffff'),
};

function paint(g, fn) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(c, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
const flat = (color) => (c) => c.copy(color);

// El cuerpo de un pingüino de 1 m de alto (después se escala): mira hacia +z, apoyado en y = 0.
function bodyGeometry(segs) {
  // Perfil de huevo: panza ancha abajo, cuello angosto, cabeza redonda arriba.
  const prof = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = 0.06 + t * 0.66;
    // Más ancho cerca de 0,3 del alto; se cierra arriba (los hombros) y abajo.
    const r = 0.27 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.75 * (1 - 0.18 * t);
    prof.push(new THREE.Vector2(Math.max(0.012, r), y));
  }
  const body = new THREE.LatheGeometry(prof, segs);
  // Aplastado de adelante hacia atrás y con la panza un poco adelante.
  body.scale(1, 1, 0.86);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const z = p.getZ(i);
    if (z > 0) p.setZ(i, z * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, y / 0.6))));
  }
  body.computeVertexNormals();
  paint(body, (c, x, y, z) => {
    // Panza blanca adelante (un óvalo que se angosta hacia el cuello), espalda negra.
    const front = z / Math.max(0.05, Math.hypot(x, z));
    const w = 0.25 + 0.35 * Math.min(1, y / 0.45);
    if (front > w && y < 0.66) c.copy(C.white);
    else c.copy(y > 0.5 ? C.black : C.back);
    // El dorado del cuello, a los costados, que se funde con la panza.
    if (y > 0.52 && y < 0.7 && Math.abs(front) < 0.55 && front > -0.1) c.lerp(C.gold, 0.85 * Math.min(1, (y - 0.52) / 0.06));
  });
  const head = new THREE.SphereGeometry(0.17, segs, Math.round(segs * 0.6));
  head.scale(1, 1.02, 0.98);
  head.translate(0, 0.8, 0.02);
  paint(head, (c, x, y, z) => {
    c.copy(C.black);
    // Mancha dorada a los costados de la cabeza, detrás de los ojos (como los pingüinos emperador).
    const side = Math.abs(x) / 0.17;
    if (side > 0.62 && y < 0.84 && z < 0.07) c.lerp(C.gold, Math.min(1, (side - 0.62) * 4) * Math.min(1, (0.84 - y) * 25));
  });
  const beak = new THREE.ConeGeometry(0.045, 0.17, 10);
  beak.rotateX(Math.PI / 2);
  beak.scale(0.85, 0.6, 1);
  beak.translate(0, 0.765, 0.235);
  paint(beak, (c, x, y, z) => c.copy(z > 0.28 ? C.beakTip : C.beak));
  const parts = [body, head, beak];
  for (const s of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.03, 10, 8);
    eye.translate(s * 0.075, 0.83, 0.145);
    paint(eye, flat(C.eye));
    const shine = new THREE.SphereGeometry(0.011, 6, 5);
    shine.translate(s * 0.071 + 0.01, 0.842, 0.172);
    paint(shine, flat(C.shine));
    const foot = new THREE.SphereGeometry(0.075, 10, 6);
    foot.scale(0.85, 0.28, 1.25);
    foot.translate(s * 0.095, 0.02, 0.09);
    paint(foot, flat(C.feet));
    parts.push(eye, shine, foot);
  }
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  merged.computeBoundingSphere();
  return merged;
}

// Una aleta: el hombro en el origen, cuelga hacia abajo (−y), plana en x.
function flipperGeometry() {
  const g = new THREE.SphereGeometry(0.5, 12, 8);
  g.scale(0.045, 0.27, 0.11);
  g.translate(0, -0.25, 0);
  paint(g, (c, x, y, z, nx) => c.copy(nx > 0.2 ? C.white : C.black));
  return g;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const flipM = new THREE.Matrix4();

// `area`: { x, z, r } donde pasean; `avoid(x, z)` dice si un punto está ocupado (el salón, el trineo, una fuente…).
export function createPenguins(root, { tier, colliders, reduced = false, area, ground = () => 0, avoid = () => false, onSlide = null }) {
  const low = !tier || tier.grass < 10000;
  const adults = low ? 6 : 9;
  const chicks = low ? 3 : 5;
  const total = adults + chicks;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.noSnow = true;
  const bodies = new THREE.InstancedMesh(bodyGeometry(low ? 14 : 20), mat, total);
  const flips = new THREE.InstancedMesh(flipperGeometry(), mat, total * 2);
  bodies.name = 'pingüinos';
  flips.name = 'pingüinos-aletas';
  for (const m of [bodies, flips]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; // se mueven: la esfera de la geometría no los contiene
    m.userData.noSnow = true;
    root.add(m);
  }
  // Una sombra suave y azulada debajo de cada uno (y de los muñecos de nieve: `addShade`), en un solo dibujo.
  const STILL = 16;
  const shade = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blobShadowTexture(), color: '#ffffff', transparent: true, depthWrite: false, opacity: 0.6 }),
    total + STILL,
  );
  shade.name = 'pingüinos-sombra';
  shade.renderOrder = 1;
  shade.frustumCulled = false;
  shade.userData.noSun = true;
  shade.count = total;
  root.add(shade);
  const addShade = (x, z, r) => {
    if (shade.count >= total + STILL) return;
    shade.setMatrixAt(shade.count++, tmpM.makeScale(r, 1, r).setPosition(x, 0.02, z));
    shade.instanceMatrix.needsUpdate = true;
  };
  bodies.userData.kind = 'penguin';
  // Se mueven: la esfera para tocarlos cubre toda la zona donde pasean (si no, three la calcula una vez y queda vieja).
  bodies.boundingSphere = new THREE.Sphere(new THREE.Vector3(area.x, 0, area.z), area.r + 4);
  const gray = new THREE.Color(0.6, 0.62, 0.66);
  const plain = new THREE.Color(1, 1, 1);

  const rnd = (() => { let q = 90211; return () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
  const inArea = (x, z, pad = 0) => Math.hypot(x - area.x, z - area.z) < area.r - pad && !avoid(x, z);
  function spot(nearX = area.x, nearZ = area.z, R = area.r) {
    for (let k = 0; k < 40; k++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * R;
      const x = nearX + Math.cos(a) * d;
      const z = nearZ + Math.sin(a) * d;
      if (inArea(x, z, 0.8)) return [x, z];
    }
    return [area.x, area.z];
  }

  const birds = [];
  for (let i = 0; i < total; i++) {
    const chick = i >= adults;
    const parent = chick ? birds[(i - adults) % adults] : null;
    const [x, z] = parent ? [parent.x + 0.6, parent.z + 0.3] : spot();
    const b = {
      i, chick, parent,
      size: chick ? 0.6 + rnd() * 0.08 : 1.08 + rnd() * 0.16,
      x, z, y: 0, h: rnd() * Math.PI * 2, // heading (0 = mira a +z)
      state: 'idle', timer: 1 + rnd() * 4, tx: x, tz: z,
      ph: rnd() * 10, flap: 0, flapT: 0, lean: 0, hop: 0, slideV: 0, look: 0,
      col: { x, z, r: 0, r0: chick ? 0.22 : 0.34 },
    };
    birds.push(b);
    b.col.low = true;
    colliders.circles.push(b.col);
    bodies.setColorAt(i, chick ? gray : plain);
    flips.setColorAt(i * 2, chick ? gray : plain);
    flips.setColorAt(i * 2 + 1, chick ? gray : plain);
  }
  bodies.instanceColor.needsUpdate = true;
  flips.instanceColor.needsUpdate = true;

  let active = false;
  function setActive(v) {
    active = !!v;
    for (const b of birds) b.col.r = active ? b.col.r0 : 0;
  }
  setActive(false);

  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  function turnTo(b, target, dt, rate = 3) {
    const d = angDiff(target, b.h);
    b.h += Math.max(-rate * dt, Math.min(rate * dt, d));
    return Math.abs(d);
  }

  // Un pingüino (o pichón) al que tocaste: se da vuelta, aletea y salta.
  const aims = birds.map((b, i) => ({ pos: new THREE.Vector3(), r: b.chick ? 0.22 : 0.32, y: b.chick ? 0.25 : 0.5, h: b.chick ? 0.6 : 1, penguin: i, chick: !!b.chick }));
  function poke(index) {
    const b = birds[index];
    if (!b) return null;
    b.state = 'greet';
    b.timer = 2.2;
    b.flapT = 1.6;
    b.hop = 1;
    return b;
  }

  function step(b, dt, t, player) {
    const pd = player ? Math.hypot(player.x - b.x, player.z - b.z) : 99;
    b.timer -= dt;
    let speed = 0;
    // Si te acercás, te miran con curiosidad (y los que están cerca se acercan un poquito a saludar).
    if (player && pd < 4.5 && b.state !== 'slide' && b.state !== 'greet' && b.state !== 'stand') {
      b.state = 'curious';
      b.timer = Math.max(b.timer, 1.5);
    }
    switch (b.state) {
      case 'idle': {
        b.look = Math.sin(t * 0.7 + b.ph) * 0.5;
        if (b.timer < 0) {
          const r = rnd();
          if (b.chick && b.parent) {
            b.state = 'walk';
            [b.tx, b.tz] = [b.parent.x + Math.sin(b.parent.h + 2) * 0.8, b.parent.z + Math.cos(b.parent.h + 2) * 0.8];
            b.timer = 6;
          } else if (r < 0.2 && !reduced) {
            // A deslizarse de panza.
            b.state = 'dive';
            b.timer = 0.45;
            [b.tx, b.tz] = spot(b.x, b.z, 9);
          } else if (r < 0.32) {
            b.flapT = 1.1;
            b.timer = 1.5 + rnd() * 2;
          } else {
            b.state = 'walk';
            [b.tx, b.tz] = spot(b.x, b.z, 6);
            b.timer = 9;
          }
        }
        break;
      }
      case 'walk': {
        const d = Math.hypot(b.tx - b.x, b.tz - b.z);
        const off = turnTo(b, Math.atan2(b.tx - b.x, b.tz - b.z), dt, 2.6);
        speed = off < 0.8 ? (b.chick ? 0.42 : 0.5) : 0.1;
        if (d < 0.3 || b.timer < 0) { b.state = 'idle'; b.timer = 1.5 + rnd() * 4; }
        break;
      }
      case 'dive': {
        // Se agacha para tirarse.
        turnTo(b, Math.atan2(b.tx - b.x, b.tz - b.z), dt, 4);
        b.lean = Math.min(1, b.lean + dt * 3);
        if (b.timer < 0) {
          b.state = 'slide';
          b.slideV = 2.6 + rnd() * 0.8;
          b.timer = 2.4 + rnd() * 1.2;
          onSlide?.(b.x, b.z);
        }
        break;
      }
      case 'slide': {
        // Panza abajo, empujando con las patas: frena de a poco.
        b.lean = 1;
        speed = b.slideV;
        b.slideV = Math.max(0.3, b.slideV - dt * 0.7);
        const d = Math.hypot(b.tx - b.x, b.tz - b.z);
        turnTo(b, Math.atan2(b.tx - b.x, b.tz - b.z), dt, 0.8);
        if (b.timer < 0 || d < 0.5) { b.state = 'stand'; b.timer = 0.7; }
        break;
      }
      case 'stand': {
        b.lean = Math.max(0, b.lean - dt * 1.8);
        if (b.timer < 0 && b.lean <= 0) { b.state = 'idle'; b.timer = 0.6 + rnd(); b.flapT = 0.8; }
        break;
      }
      case 'curious': {
        if (player) {
          turnTo(b, Math.atan2(player.x - b.x, player.z - b.z), dt, 3.2);
          b.look = Math.sin(t * 2.1 + b.ph) * 0.35; // ladea la cabeza
          if (pd > 2.1 && pd < 4.5 && !b.chick) speed = 0.32;
        }
        if (pd > 5.5) { b.state = 'idle'; b.timer = 1 + rnd() * 2; }
        else if (rnd() < dt * 0.25) b.flapT = 0.9;
        break;
      }
      case 'greet': {
        if (player) turnTo(b, Math.atan2(player.x - b.x, player.z - b.z), dt, 5);
        if (b.timer < 0) { b.state = 'idle'; b.timer = 2 + rnd() * 2; }
        break;
      }
      default: b.state = 'idle';
    }
    if (speed > 0) {
      const nx = b.x + Math.sin(b.h) * speed * dt;
      const nz = b.z + Math.cos(b.h) * speed * dt;
      // No te pasan por encima, no salen de la terraza ni se meten en lo ocupado.
      const tooClose = player && Math.hypot(player.x - nx, player.z - nz) < (b.chick ? 0.65 : 0.85);
      if (!tooClose && inArea(nx, nz, 0.3)) { b.x = nx; b.z = nz; }
      else if (b.state === 'slide') { b.state = 'stand'; b.timer = 0.7; }
      else if (b.state === 'walk') { b.state = 'idle'; b.timer = 1; }
    }
    // Que no se encimen entre ellos.
    for (const o of birds) {
      if (o === b) continue;
      const dx = b.x - o.x;
      const dz = b.z - o.z;
      const d = Math.hypot(dx, dz);
      const min = (b.size + o.size) * 0.32;
      if (d > 1e-4 && d < min) { const k = ((min - d) / d) * 0.5; b.x += dx * k; b.z += dz * k; }
    }
    b.walk = speed > 0 && b.state !== 'slide' ? speed : 0;
    b.flapT = Math.max(0, b.flapT - dt);
    b.hop = Math.max(0, b.hop - dt * 1.6);
    b.y = ground(b.x, b.z);
    b.col.x = b.x;
    b.col.z = b.z;
  }

  function draw(b, t) {
    const s = b.size;
    const wob = b.walk > 0 ? Math.sin(t * (b.chick ? 11 : 8.5) + b.ph) : 0;
    // Bamboleo de costado al caminar, saltito al saludar, panza abajo al deslizarse.
    const roll = wob * 0.16 * (1 - b.lean);
    const bob = Math.abs(wob) * 0.025 * s + (b.hop > 0 ? Math.sin(b.hop * Math.PI * 2) ** 2 * 0.18 * s : 0);
    const pitch = b.lean * 1.42;
    const breathe = 1 + Math.sin(t * 1.6 + b.ph) * 0.012;
    tmpE.set(pitch, b.h + b.look * 0.25 * (1 - b.lean), roll);
    tmpQ.setFromEuler(tmpE);
    // Acostado, el cuerpo apoya la panza (sube un poquito para no hundirse).
    tmpP.set(b.x, b.y + bob + b.lean * 0.2 * s, b.z);
    tmpS.set(s, s * breathe, s);
    tmpM.compose(tmpP, tmpQ, tmpS);
    bodies.setMatrixAt(b.i, tmpM);
    const w = s * (0.95 + b.lean * 0.5);
    shade.setMatrixAt(b.i, flipM.makeScale(w, 1, w).setPosition(b.x, b.y + 0.02, b.z));
    // Aletas: abiertas al aletear o al deslizarse (como remos), pegadas si no.
    const flapping = b.flapT > 0 ? 0.55 + 0.45 * Math.sin(t * 22 + b.ph) : 0;
    const open = b.state === 'slide' ? 0.9 + Math.sin(t * 9 + b.ph) * 0.25 : b.walk > 0 ? 0.34 + wob * 0.1 : 0.24;
    for (const sd of [-1, 1]) {
      const a = Math.max(open, flapping * 1.3);
      flipM.makeRotationZ(sd * a);
      flipM.setPosition(sd * 0.165, 0.53, 0.01);
      tmpM.compose(tmpP, tmpQ, tmpS).multiply(flipM);
      flips.setMatrixAt(b.i * 2 + (sd > 0 ? 1 : 0), tmpM);
    }
  }

  return {
    group: [bodies, flips],
    addShade,
    pickables: [bodies],
    birds,
    setActive,
    get active() { return active; },
    targets() { aims.forEach((t, i) => t.pos.set(birds[i].x, 0, birds[i].z)); return aims; },
    poke,
    // El pingüino más cercano a `p` (a menos de `R` m), para el botón de acción.
    nearest(p, R = 2.5) {
      let best = null;
      let bd = R;
      for (const b of birds) {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    },
    // Para probar: qué hace cada uno.
    states() { return birds.map((b) => b.state); },
    update(dt, t, player) {
      if (!active) return;
      for (const b of birds) step(b, dt, t, player);
      for (const b of birds) draw(b, t);
      bodies.instanceMatrix.needsUpdate = true;
      flips.instanceMatrix.needsUpdate = true;
      shade.instanceMatrix.needsUpdate = true;
    },
  };
}
