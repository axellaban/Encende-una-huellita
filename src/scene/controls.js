// Tercera persona: tu personaje camina por el jardín y la cámara lo sigue desde atrás.
// Táctil: tocá el piso para ir, usá la palanca para caminar, arrastrá para girar la cámara,
// pellizcá para acercarla o alejarla. Compu: clic para ir, WASD/flechas para caminar (Shift corre),
// arrastrá para girar, rueda para acercar, Q/E para girar la cámara.
//
// La cámara tiene tres modos: "follow" (sigue al personaje), "focus" (mira un punto fijo, por ejemplo
// un marco del muro; arrastrar orbita alrededor) y "fixed" (la intro).
import * as THREE from 'three';
import { route } from '../paths.js';
import { GARDEN_RADIUS, SPAWN, inWater, groundY, wadeDepth } from './world.js';

const BODY = 0.3;
const HEAD = 1.55;
const DEFAULT_PITCH = 0.24;
const DIST_MIN = 2.2;
const DIST_MAX = 14;

function nearSeg(x, z, [x1, z1, x2, z2]) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
}
export function createBlocker(colliders) {
  return function blocked(x, z, body = BODY) {
    // Adentro de una casita sólo chocan sus paredes y sus muebles.
    if (colliders.inside) {
      const I = colliders.inside;
      if (I.out(x, z)) return true;
      for (const c of I.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + body * 0.8) return true;
      for (const s of I.segments) if (nearSeg(x, z, s) < body * 0.8 + 0.05) return true;
      return false;
    }
    // En la planta baja el jardín es un mundo abierto infinito; arriba (las nubes) mantiene el radio de la terraza, salvo
    // que hayas bajado en una meseta del valle (skyland.js).
    if (colliders.up && Math.hypot(x, z) > GARDEN_RADIUS - 0.6 - body && !colliders.skyOk?.(x, z, body)) return true;
    for (const c of colliders.circles) {
      if (c.ground && colliders.up) continue; // en los pisos de arriba no hay árboles ni bancos
      if (Math.hypot(x - c.x, z - c.z) < c.r + body) return true;
    }
    if (!colliders.up && colliders.openCircles) {
      for (const c of colliders.openCircles) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + body) return true;
      }
    }
    if (!colliders.up && colliders.wonderAt && colliders.wonderAt(x, z, body)) return true; // pinares y maravillas
    // Las lomas y las faldas de las montañas de Navidad se suben caminando; las paredes muy empinadas, no.
    if (!colliders.up && colliders.terrainAt) {
      const h = colliders.terrainAt(x, z);
      if (h > 0.35) {
        const gx = colliders.terrainAt(x + 0.7, z) - colliders.terrainAt(x - 0.7, z);
        const gz = colliders.terrainAt(x, z + 0.7) - colliders.terrainAt(x, z - 0.7);
        if (Math.hypot(gx, gz) > 1.4 * 1.15) return true;
      }
    }
    if (!colliders.up && colliders.village) {
      for (const c of colliders.village) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + body) return true;
      }
    }
    for (const [x1, z1, x2, z2] of colliders.segments) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)) < body + 0.15) return true;
    }
    return false;
  };
}

// Intersección 2D entre el segmento p→q y un muro; devuelve t en [0,1] o null.
function segHit(px, pz, qx, qz, [x1, z1, x2, z2]) {
  const rx = qx - px;
  const rz = qz - pz;
  const sx = x2 - x1;
  const sz = z2 - z1;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((x1 - px) * sz - (z1 - pz) * sx) / den;
  const u = ((x1 - px) * rz - (z1 - pz) * rx) / den;
  return t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05 ? t : null;
}

export function createControls(camera, dom, colliders, { reduced = false } = {}) {
  const blocked = createBlocker(colliders);
  const player = { pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), heading: Math.PI, speed: 0, turn: 0, moving: false };
  let mode = 'fixed';
  let yaw = 0;
  let pitch = DEFAULT_PITCH;
  let dist = 5.4;
  let distTarget = 5.4;
  let mine = null; // la distancia que elegiste con el pellizco o la rueda: se respeta hasta que cambies
  let camDist = 6.8;
  const pivot = new THREE.Vector3(SPAWN.x, HEAD, SPAWN.z);
  const focus = { target: new THREE.Vector3(), yaw0: 0, dist: 3 };
  let vYaw = 0;
  let vPitch = 0;
  let lastDrag = -10;
  let looked = 0; // cuánto giraste la cámara con el dedo (radianes, siempre suma)
  let walkTarget = null;
  let legs = []; // los puntos que faltan para rodear lo que haya en el medio
  let rerouted = false;
  let fly = null;
  const keys = new Set();
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let enabled = true;
  const joy = { x: 0, y: 0 };
  const jmOf = () => Math.min(1, Math.hypot(joy.x, joy.y));
  const listeners = { tap: [], hover: [], move: [], leave: [], stick: [], swipe: [] };
  // Palanca invisible (celular): aparece donde apoyás el pulgar dentro de `stickZone` y se va al
  // soltar. Si sólo tocás (sin arrastrar), cuenta como un toque normal (caminar hasta ahí, abrir un marco).
  const STICK_R = 46;
  let stick = null;
  let stickZone = null;
  let freeStick = false; // la palanca anda aunque la cámara esté fija (manejando el trineo)
  // Mientras una escena mueve al personaje (entrar y salir del ascensor), ni la palanca ni el suelo lo tocan.
  let held = false;
  // Patinar (Navidad): `iceAt(x, z)` dice dónde hay hielo; ahí el personaje se desliza con inercia.
  let iceAt = null;
  let skating = false;
  let spinT = 0;
  const iceV = new THREE.Vector2();
  // Montado (mount.js): { speed, body, up, back }. La misma palanca, pero con el peso y las curvas de un animal grande.
  let mount = null;
  // Planeando (pisos del cielo): salto, y después cae despacio hacia adelante con los brazos abiertos.
  let air = null;
  const landFns = [];
  const setJoy = (x, y) => {
    joy.x = x;
    joy.y = y;
    if (x || y) { walkTarget = null; marker.visible = false; if (mode === 'focus') leaveFocus(); }
  };
  const lookAt = new THREE.Vector3();
  let now = 0;

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.3, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 1.0), transparent: true, opacity: 0.8, depthWrite: false }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;

  const portrait = () => camera.aspect < 0.8;
  // Vista estilo GTA: más atrás y con el personaje en el tercio inferior para ver bien el horizonte.
  const defaultDist = () => (mine ?? (portrait() ? 6.3 : 5.4)) + (mount ? mount.back : 0); // cerquita: un paseo, no un juego de autos
  distTarget = dist = camDist = defaultDist();

  // Se puede vadear el arroyo y el estanque (chapoteando en el agua luminosa).
  const stop = (x, z) => blocked(x, z, mount ? mount.body : BODY);
  function tryMove(dx, dz) {
    const p = player.pos;
    // Si ya quedaste adentro de algo (te bajaron encima de un reno, de un árbol...), se puede salir caminando:
    // si no, cualquier paso seguía adentro y el personaje quedaba trabado.
    if (stop(p.x, p.z)) { p.x += dx; p.z += dz; return true; }
    if (!stop(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return true; }
    if (!stop(p.x + dx, p.z)) { p.x += dx; return true; }
    if (!stop(p.x, p.z + dz)) { p.z += dz; return true; }
    return false;
  }

  // Tocar el piso del otro lado de un árbol, un banco o el río no te deja contra el obstáculo: se rodea (o se va al puente).
  const wide = (x, z) => blocked(x, z, BODY + 0.05);
  function plan(x, z) {
    const a = player.pos;
    const d = Math.hypot(x - a.x, z - a.z);
    const n = Math.ceil(d / 0.3);
    let clear = true;
    for (let k = 1; k <= n && clear; k++) clear = !blocked(a.x + ((x - a.x) * k) / n, a.z + ((z - a.z) * k) / n);
    legs = [];
    if (!clear && wide(x, z)) {
      // Se tocó algo sólido (un árbol, un banco): se va al lugar libre de al lado que quede más cerca tuyo.
      let best = null;
      for (let r = 0.4; r <= 3.2 && !best; r += 0.4) {
        let near = Infinity;
        for (let k = 0; k < 16; k++) {
          const px = x + Math.sin((k * Math.PI) / 8) * r;
          const pz = z + Math.cos((k * Math.PI) / 8) * r;
          const q = Math.hypot(px - a.x, pz - a.z);
          if (q < near && !wide(px, pz)) { near = q; best = [px, pz]; }
        }
      }
      if (best) [x, z] = best;
    }
    if (!clear && d < 60) legs = route(a, { x, z }, wide, { margin: 14 }) ?? route(a, { x, z }, blocked, { cell: 0.5, margin: 8 }) ?? [];
    const first = legs.shift();
    walkTarget = new THREE.Vector3(first?.x ?? x, 0, first?.z ?? z);
  }

  const pinchDist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function leaveFocus() {
    if (mode !== 'focus' && !(fly && fly.toFocus)) return;
    listeners.leave.forEach((fn) => fn());
    follow();
  }

  dom.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dom.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && !stick && (mode !== 'fixed' || freeStick) && !fly && stickZone?.(e.clientX, e.clientY)) {
      stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, t: e.timeStamp, moved: false };
      listeners.stick.forEach((fn) => fn({ type: 'start', x: e.clientX, y: e.clientY }));
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      drag = null;
      pinch = { d: pinchDist(), dist: distTarget };
      return;
    }
    vYaw = 0;
    vPitch = 0;
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, id: e.pointerId, moved: false, lastT: performance.now() };
  });

  dom.addEventListener('pointermove', (e) => {
    if (stick && e.pointerId === stick.id) {
      let dx = e.clientX - stick.ox;
      let dy = e.clientY - stick.oy;
      let d = Math.hypot(dx, dy);
      if (!stick.moved && d > 9) stick.moved = true;
      if (!stick.moved) return;
      // Si el dedo se va lejos, la palanca lo sigue (no hay que volver al centro para frenar).
      if (d > STICK_R) {
        stick.ox = e.clientX - (dx / d) * STICK_R;
        stick.oy = e.clientY - (dy / d) * STICK_R;
        dx = e.clientX - stick.ox;
        dy = e.clientY - stick.oy;
        d = STICK_R;
      }
      setJoy(dx / STICK_R, dy / STICK_R);
      listeners.stick.forEach((fn) => fn({ type: 'move', x: stick.ox, y: stick.oy, dx, dy }));
      return;
    }
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      zoomTo(pinch.dist * (pinch.d / Math.max(20, pinchDist())));
      return;
    }
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const t = performance.now();
      const dt = Math.max(1, t - drag.lastT) / 1000;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.lastT = t;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
      if (drag.moved && mode !== 'fixed' && !fly) {
        const k = e.pointerType === 'touch' ? 0.0068 : 0.0048;
        yaw -= dx * k;
        looked += Math.abs(dx * k);
        pitch = clampPitch(pitch + dy * k);
        vYaw = (-dx * k) / dt;
        vPitch = (dy * k) / dt;
        lastDrag = now;
      }
    } else if (e.pointerType === 'mouse' && !e.buttons) {
      listeners.hover.forEach((fn) => fn(e));
    }
  });

  const end = (e) => {
    if (stick && e.pointerId === stick.id) {
      // Se mide con la hora del evento (no la de ahora): en un equipo lento el cuadro puede tardar.
      const wasTap = !stick.moved && e.timeStamp - stick.t < 450;
      stick = null;
      setJoy(0, 0);
      listeners.stick.forEach((fn) => fn({ type: 'end' }));
      if (wasTap && e.type === 'pointerup') listeners.tap.forEach((fn) => fn(e));
      return;
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!drag || drag.id !== e.pointerId) return;
    const wasTap = !drag.moved && e.timeStamp - drag.t < 500;
    // Mirando un marco, un deslizamiento rápido y bien de costado pasa a la huellita de al lado.
    const sx = e.clientX - drag.sx;
    if (drag.moved && mode === 'focus' && !fly && e.pointerType === 'touch' && e.type === 'pointerup' && !pointers.size
      && e.timeStamp - drag.t < 600 && Math.abs(sx) > 60 && Math.abs(sx) > Math.abs(e.clientY - drag.sy) * 1.8) {
      vYaw = 0;
      vPitch = 0;
      drag = null;
      listeners.swipe.forEach((fn) => fn(sx < 0 ? 1 : -1));
      return;
    }
    if (performance.now() - drag.lastT > 60) { vYaw = 0; vPitch = 0; }
    drag = null;
    if (wasTap && e.type === 'pointerup') listeners.tap.forEach((fn) => fn(e));
  };
  dom.addEventListener('pointerup', end);
  dom.addEventListener('pointercancel', end);

  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomTo(distTarget * (1 + e.deltaY * 0.0012));
  }, { passive: false });

  // ---------- el salto ----------
  const leap = { on: false, pre: 0, vy: 0, h: 0, t: 0, top: 0 };
  const jumpFns = [];
  const downFns = [];
  let canJump = () => true;
  let baseY = 0;
  let dip = 0;
  let dipV = 0;
  function leapStep(dt) {
    if (!leap.on) return;
    leap.t += dt;
    if (leap.pre > 0) {
      leap.pre -= dt;
      if (leap.pre > 0) return;
      leap.vy = mount ? 7.6 + Math.min(1, player.speed / mount.speed) * 1.8 : 4.7 + Math.min(1, player.speed / 7) * 0.7; // con carrera, más alto
      jumpFns.forEach((fn) => fn(player.speed));
    }
    // Pasos cortos: con pocos cuadros por segundo el salto tiene la misma altura.
    for (let left = Math.min(dt, 0.2); left > 0; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90);
      const g = leap.vy > 0 ? (keys.has(' ') ? 10.5 : 15) : 14; // arriba flota un instante
      // Montado, las alas lo sostienen: sube con ganas y baja planeando.
      if (mount) leap.vy += leap.vy > 0 ? -9 * h : (-2.6 - leap.vy) * Math.min(1, h * 2.2) - 1.4 * h;
      else leap.vy -= (Math.abs(leap.vy) < 1.1 ? g * 0.6 : g) * h;
      leap.h += leap.vy * h;
      leap.top = Math.max(leap.top, leap.h);
      if (leap.h <= 0) {
        const hit = -leap.vy;
        Object.assign(leap, { on: false, h: 0, vy: 0 });
        dipV -= hit * 0.32;
        downFns.forEach((fn) => fn(hit, leap.top));
        break;
      }
    }
  }
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    // Espacio salta (y no baja la página ni aprieta el último botón tocado). Volando es el turbo: lo lee `input()`.
    if (e.key === ' ') { e.preventDefault(); if (e.target.closest?.('button')) e.target.blur(); if (!e.repeat) api.jump(); }
    keys.add(e.key.toLowerCase());
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  function zoomTo(d) {
    if (mode === 'focus') distTarget = THREE.MathUtils.clamp(d, 1.2, 7);
    else { distTarget = THREE.MathUtils.clamp(d, DIST_MIN, DIST_MAX); if (mode === 'follow' && !colliders.inside) mine = Math.max(DIST_MIN, distTarget - (mount ? mount.back : 0)); }
  }
  // Cerca de algo altísimo (el Fausto gigante): la cámara levanta la vista sola cuando lo tenés adelante, sin soltarte del
  // cuadro, y arrastrando se puede mirar derechito para arriba. `tall`: { x, z, h (hasta dónde llega), r (desde qué distancia) }.
  let tall = null;
  let tilt = 0;
  let opened = 0; // cuántos grados se abrió la vista para que entre entero (se avisa en camera.userData.wide)
  let openAsk = 0;
  const FLOOR = -0.05; // de ahí para abajo la cámara ya no baja: gira la mirada
  const nearTall = () => !!tall && !colliders.up && !colliders.inside && Math.hypot(tall.x - player.pos.x, tall.z - player.pos.z) < tall.r;
  function tiltWant() { // 0..1: cuánto hay que levantar la vista
    if (!nearTall()) return 0;
    const dx = tall.x - pivot.x;
    const dz = tall.z - pivot.z;
    const D = Math.hypot(dx, dz) || 1;
    const ahead = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / D; // cuánto lo tenés de frente
    return THREE.MathUtils.smoothstep(ahead, 0.45, 0.88) * (1 - THREE.MathUtils.smoothstep(D, tall.r * 0.72, tall.r)) * (1 - THREE.MathUtils.smoothstep(pitch, 0.42, 0.85));
  }
  function clampPitch(p) {
    if (colliders.inside) return THREE.MathUtils.clamp(p, 0.16, 1.1);
    if (mode === 'follow' && nearTall()) return THREE.MathUtils.clamp(p, -1.12, 1.25);
    return mode === 'focus' ? THREE.MathUtils.clamp(p, -0.25, 0.9) : THREE.MathUtils.clamp(p, -0.12, 1.25);
  }

  const offset = (y, p, d, out = new THREE.Vector3()) => out.set(Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d);

  // Acorta la distancia si un muro del salón o el cerco quedan entre la cámara y lo que mira.
  function clearDistance(from, y, p, d, circles = true) {
    if (colliders.inside) return d; // la maqueta de la casita: la pared del medio se esconde, la cámara no se acerca
    const o = offset(y, p, d);
    let best = d;
    for (const s of colliders.segments) {
      const t = segHit(from.x, from.z, from.x + o.x, from.z + o.z, s);
      // Mirando un nicho (foco), el punto mirado está pegado a la pared: esa pared no cuenta.
      if (t !== null && (circles || t * d > 0.95)) best = Math.min(best, Math.max(0.9, t * d - 0.35));
    }
    // Postes, troncos y faroles: si quedan en la línea de la cámara, se acerca para no taparte.
    const len = Math.hypot(o.x, o.z) || 1;
    const ux = o.x / len;
    const uz = o.z / len;
    const allCircles = circles ? (colliders.up ? [...colliders.circles, ...(colliders.skySolids?.(from.x, from.z) || [])] : !colliders.openCircles ? colliders.circles : [...colliders.circles, ...colliders.openCircles, ...(colliders.village || [])]) : [];
    for (const c of allCircles) {
      // `low`: cosas bajitas (el trineo, renos, pingüinos): frenan al caminar pero no tapan la vista.
      if ((c.ground && colliders.up) || c.r <= 0 || c.low) continue;
      const cx = c.x - from.x;
      const cz = c.z - from.z;
      const along = cx * ux + cz * uz;
      if (along < 0.4) continue;
      const perp = Math.abs(cx * uz - cz * ux);
      // `cam`: lo que tapa la vista es más ancho que lo que frena al caminar (las ramas del árbol de Navidad).
      const rad = (c.cam ?? c.r) + 0.22;
      if (along > len + Math.max(0.5, rad)) continue;
      if (perp < rad) {
        const hitAt = along - Math.sqrt(rad * rad - perp * perp);
        best = Math.min(best, Math.max(c.cam ? 2.6 : 1.0, (hitAt / len) * d - 0.1));
      }
    }
    if (colliders.up && !colliders.skyAt?.(from.x, from.z)) {
      for (let k = 0; k < 6; k++) {
        const x = from.x + (o.x * best) / d;
        const z = from.z + (o.z * best) / d;
        if (Math.hypot(x, z) < GARDEN_RADIUS + 0.3) break;
        best *= 0.85;
      }
    } else if (colliders.houseHit) {
      // Pegado a una casita del pueblito: la cámara se acerca y sube, así no queda adentro del alero.
      for (let k = 0; k < 9 && best > 1.5; k++) {
        const x = from.x + (o.x * best) / d;
        const z = from.z + (o.z * best) / d;
        if (!colliders.houseHit(x, z, from.y + (o.y * best) / d, 0.5)) break;
        best *= 0.84;
      }
    }
    return best;
  }

  function followPose(outPos, outLook) {
    const lift = portrait() ? 0.24 : 0.14;
    outLook.set(pivot.x, pivot.y + lift, pivot.z);
    const low = tall ? Math.max(FLOOR, pitch - tilt * 0.24) : pitch;
    offset(yaw, low, camDist, outPos).add(outLook);
    outPos.y = Math.max(0.55, outPos.y);
    if (tall && (tilt > 0.001 || pitch < FLOOR)) {
      const dx = outLook.x - outPos.x;
      const dy = outLook.y - outPos.y;
      const dz = outLook.z - outPos.z;
      const l = Math.hypot(dx, dz) || 1;
      // Que entre su cabeza arriba, sin que vos te salgas por abajo.
      const e0 = Math.atan2(dy, l);
      const half = THREE.MathUtils.degToRad(camera.fov) / 2;
      const top = Math.atan2(tall.h - outPos.y, Math.max(8, Math.hypot(tall.x - outPos.x, tall.z - outPos.z) - (tall.out ?? 0))); // `out`: cuánto se le adelanta la cabeza
      const you = Math.atan2(pivot.y - outPos.y, l);
      const up = tilt * Math.max(0, Math.min(top - half + 0.09, you + half - THREE.MathUtils.lerp(0.26, 0.05, THREE.MathUtils.smoothstep(Math.hypot(tall.x - pivot.x, tall.z - pivot.z), 34, 74))) - e0) + Math.max(0, FLOOR - pitch);
      const e = Math.min(1.36, e0 + up);
      const c = (Math.cos(e) * 5) / l;
      outLook.set(outPos.x + dx * c, outPos.y + Math.sin(e) * 5, outPos.z + dz * c);
    }
  }

  function anglesFrom(stand, target) {
    const d = stand.distanceTo(target);
    const o = new THREE.Vector3().subVectors(stand, target);
    return { yaw: Math.atan2(o.x, o.z), pitch: Math.asin(THREE.MathUtils.clamp(o.y / d, -1, 1)), dist: d };
  }

  // Seguir al personaje (con un vuelo corto si la cámara estaba en otro lado).
  function follow({ duration = null, path = null, done = null } = {}) {
    walkTarget = walkTarget && mode === 'follow' ? walkTarget : null;
    const fromPos = camera.position.clone();
    const fromLook = lookAt.clone();
    // Si venimos de mirar un marco, la cámara queda detrás del personaje mirando hacia donde mira él.
    if (mode !== 'follow') {
      yaw = player.heading + Math.PI;
      pitch = DEFAULT_PITCH;
      distTarget = defaultDist();
      dist = camDist = distTarget;
    }
    mode = 'follow';
    pivot.set(player.pos.x, HEAD, player.pos.z);
    const curve = path ? [fromPos, ...path] : null;
    fly = { fromPos, fromLook, dynamic: true, curve, t: 0, dur: duration ?? (reduced ? 0.3 : 0.9), done };
  }

  const api = {
    marker,
    player,
    blocked,
    onTap: (fn) => listeners.tap.push(fn),
    onSwipe: (fn) => listeners.swipe.push(fn),
    onHover: (fn) => listeners.hover.push(fn),
    onMove: (fn) => listeners.move.push(fn),
    onLeaveFocus: (fn) => listeners.leave.push(fn),
    onStick: (fn) => listeners.stick.push(fn),
    // (x, y) en pantalla → true si ahí arranca la palanca invisible.
    set stickZone(fn) { stickZone = fn; },
    set freeStick(v) { freeStick = !!v; if (!v && stick) { stick = null; setJoy(0, 0); listeners.stick.forEach((fn) => fn({ type: 'end' })); } },
    get sticking() { return !!stick?.moved; },
    get held() { return held; },
    get mount() { return mount; },
    // Subirse o bajarse: la cámara se aleja (o vuelve) de a poco.
    set mount(m) { mount = m; distTarget = defaultDist(); if (!m && leap.on) Object.assign(leap, { on: false, h: 0, vy: 0 }); },
    get walking() { return !!walkTarget; },
    set iceAt(fn) { iceAt = fn; },
    get skating() { return skating; },
    // Una piruetita sobre el hielo (dos vueltas en un segundo).
    spin() { if (!skating || spinT > 0) return false; spinT = 0.9; return true; },
    get spinning() { return spinT > 0; },
    // Palanca + teclado juntos (para manejar el trineo): x a la derecha, y hacia abajo (como la palanca), boost con Shift/Espacio.
    input() {
      let x = joy.x;
      let y = joy.y;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), boost: keys.has('shift') || keys.has(' '), loop: keys.has('e'), roll: keys.has('q') };
    },
    // Planear: un salto y después cae despacio hacia adelante. Devuelve false si no se puede.
    glide() {
      if (air || held || fly) return false;
      if (mode === 'focus') leaveFocus();
      walkTarget = null;
      marker.visible = false;
      air = { vy: 8.5, t: 0 };
      return true;
    },
    get gliding() { return !!air; },
    get airY() { return air ? player.pos.y : 0; },
    onLand: (fn) => landFns.push(fn),
    set held(v) { held = !!v; if (held) { walkTarget = null; marker.visible = false; joy.x = 0; joy.y = 0; } },
    set enabled(v) {
      enabled = v;
      if (!v) {
        drag = null; pinch = null; pointers.clear();
        if (stick) { stick = null; setJoy(0, 0); listeners.stick.forEach((fn) => fn({ type: 'end' })); }
      }
    },
    get flying() { return !!fly; },
    get mode() { return mode; },
    get yaw() { return yaw; },
    // Gira la vista con lo que te lleva (el tren que dobla), sin pelearse con el dedo.
    turnView(a) { yaw += a; },
    get looked() { return looked; },
    setJoystick: setJoy,
    walkTo(point) {
      if (mode === 'focus') leaveFocus();
      rerouted = false;
      plan(point.x, point.z);
      marker.position.set(point.x, Math.max(point.y || 0, groundY(point.x, point.z, colliders.up)) + 0.025, point.z);
      marker.visible = true;
    },
    // Vuelo de cámara a un punto mirando a un objetivo; al llegar queda en modo "focus".
    flyTo(stand, target, done, { path = null, duration = null } = {}) {
      walkTarget = null;
      marker.visible = false;
      const dur = duration ?? (reduced ? 0.35 : THREE.MathUtils.clamp(camera.position.distanceTo(stand) / 7, 0.8, 2.4));
      fly = { fromPos: camera.position.clone(), fromLook: lookAt.clone(), toPos: stand.clone(), toLook: target.clone(), curve: path ? [camera.position.clone(), ...path, stand.clone()] : null, t: 0, dur, done, toFocus: true };
    },
    follow,
    // Vuelo de película: posiciones y miradas por puntos clave, suave de punta a punta.
    get tilt() { return tilt; },
    widen(k) { openAsk = k; },
    setTall(o) { tall = o; if (!o) tilt = 0; },
    look(p) { pitch = p; },
    cinematic(keys, duration, done) {
      mode = 'fixed';
      const pos = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal');
      const look = new THREE.CatmullRomCurve3(keys.map((k) => k.look), false, 'centripetal');
      fly = { cine: { pos, look }, t: 0, dur: duration, done };
    },
    // Cámara quieta (intro).
    teleportCamera(p, target) {
      mode = 'fixed';
      fly = null;
      camera.position.copy(p);
      lookAt.copy(target);
      camera.lookAt(lookAt);
    },
    // El lugar libre más cercano a `p` (en anillos de hasta `maxR` m); si no hay, `p` mismo.
    // Un salto: se agacha un instante, sube y cae. Manteniendo apretado, un poco más alto.
    jump() {
      if (held || !enabled || air || leap.on || mode === 'fixed' || (fly && fly.toFocus) || skating || !canJump()) return false;
      if (mode === 'focus') leaveFocus();
      Object.assign(leap, { on: true, pre: 0.09, vy: 0, h: 0, t: 0, top: 0 });
      return true;
    },
    leap,
    set canJump(fn) { canJump = fn; },
    onJump: (fn) => jumpFns.push(fn),
    onTouchdown: (fn) => downFns.push(fn),
    freeSpot(p, maxR = 6) {
      if (!stop(p.x, p.z)) return p.clone();
      for (let r = 0.5; r <= maxR; r += 0.5) {
        const n = Math.max(8, Math.round(r * 8));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = p.x + Math.sin(a) * r;
          const z = p.z + Math.cos(a) * r;
          if (!stop(x, z)) return new THREE.Vector3(x, p.y, z);
        }
      }
      return p.clone();
    },
    placePlayer(p, facing = null) {
      player.pos.set(p.x, groundY(p.x, p.z, colliders.up), p.z);
      if (facing) player.heading = Math.atan2(facing.x - p.x, facing.z - p.z);
      player.speed = 0;
      Object.assign(leap, { on: false, h: 0, vy: 0 });
      baseY = player.pos.y;
      walkTarget = null;
      marker.visible = false;
      pivot.set(player.pos.x, player.pos.y + HEAD, player.pos.z);
    },
    // Adentro de una casita: detrás tuyo, un poco más arriba, como mirando una casa de muñecas.
    roomView({ pitch: p = 0.42 } = {}) {
      this.snapFollow();
      pitch = p;
      dist = distTarget = camDist = portrait() ? 6.6 : 5.6;
    },
    snapFollow() {
      mode = 'follow';
      fly = null;
      yaw = player.heading + Math.PI;
      pitch = DEFAULT_PITCH;
      dist = distTarget = defaultDist();
      pivot.set(player.pos.x, player.pos.y + HEAD, player.pos.z);
      camDist = clearDistance(pivot, yaw, pitch, dist); // sin esto, al aparecer cerca del árbol la cámara nacía adentro
      followPose(camera.position, lookAt);
      camera.lookAt(lookAt);
    },
    stop() {
      walkTarget = null;
      marker.visible = false;
    },
    update(dt) {
      now += dt;
      if (held || air) { Object.assign(leap, { on: false, h: 0, vy: 0 }); baseY = player.pos.y; }
      // ---------- personaje ----------
      if (air && !held) {
        air.t += dt;
        // Se dobla con la palanca (o A/D, flechas); avanza solo, cada vez un poco más lento.
        let steer = joy.x;
        if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
        if (keys.has('d') || keys.has('arrowright')) steer += 1;
        const turnRate = THREE.MathUtils.clamp(steer, -1, 1) * 1.5;
        player.heading -= turnRate * dt;
        player.turn = -turnRate;
        const fwd = Math.max(3.2, 6.2 - air.t * 0.25) * (joy.y > 0.4 || keys.has('s') || keys.has('arrowdown') ? 0.6 : 1);
        player.speed = fwd;
        player.moving = true;
        tryMove(Math.sin(player.heading) * fwd * dt, Math.cos(player.heading) * fwd * dt);
        // Primero el salto; después baja suave, como con un paracaídas de tela.
        air.vy = air.t < 0.55 ? air.vy - 14 * dt : air.vy + (-1.05 - air.vy) * Math.min(1, dt * 2.5);
        player.pos.y += air.vy * dt;
        const gy = groundY(player.pos.x, player.pos.z, colliders.up);
        if (air.t > 0.5 && player.pos.y <= gy) {
          player.pos.y = gy;
          air = null;
          player.speed = 1.2;
          landFns.forEach((fn) => fn());
        }
        listeners.move.forEach((fn) => fn());
      } else if (!held) {
      let mx = 0;
      let mz = 0;
      const rush = keys.has('shift');
      let run = rush ? 2.25 : 1; // con Shift se corre en serio (7 m/s)
      if (mode !== 'fixed' && !(fly && fly.toFocus)) {
        let fz = 0;
        let fx = 0;
        if (keys.has('w') || keys.has('arrowup')) fz += 1;
        if (keys.has('s') || keys.has('arrowdown')) fz -= 1;
        if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
        if (keys.has('d') || keys.has('arrowright')) fx += 1;
        if (keys.has('q')) yaw += 1.8 * dt;
        if (keys.has('e')) yaw -= 1.8 * dt;
        const jm = Math.hypot(joy.x, joy.y);
        if (jm > 0.12) {
          fz += -joy.y;
          fx += joy.x;
          run = 0.55 + Math.min(1, jm) * 1.05;
        }
        if ((fx || fz) && mode === 'focus') leaveFocus();
        if (fx || fz) {
          const len = Math.max(1, Math.hypot(fx, fz));
          const f = [-Math.sin(yaw), -Math.cos(yaw)];
          const r = [Math.cos(yaw), -Math.sin(yaw)];
          mx = (f[0] * fz + r[0] * fx) / len;
          mz = (f[1] * fz + r[1] * fx) / len;
          walkTarget = null;
          marker.visible = false;
        }
      }
      let want = 0;
      let dirX = 0;
      let dirZ = 0;
      if (mx || mz) {
        want = mount ? (jmOf() > 0.12 ? 2.2 + jmOf() * (mount.speed - 2.2) : rush ? mount.speed : mount.speed * 0.6) : 3.1 * run;
        dirX = mx;
        dirZ = mz;
      } else if (walkTarget) {
        const dx = walkTarget.x - player.pos.x;
        const dz = walkTarget.z - player.pos.z;
        const d = Math.hypot(dx, dz);
        if (legs.length && d < 0.4) { const q = legs.shift(); walkTarget.set(q.x, 0, q.z); }
        if (d < 0.08) { walkTarget = null; marker.visible = false; } else {
          const top = mount ? mount.speed * 0.6 : rush ? 7 : 3.9;
          want = legs.length ? top : Math.min(top, d * 2.4 + 0.35);
          dirX = dx / d;
          dirZ = dz / d;
        }
      }
      // Con el agua a las rodillas no se corre.
      const wade = !colliders.up && !colliders.inside && leap.h < 0.05 ? wadeDepth(player.pos.x, player.pos.z) : 0;
      if (wade > 0.05 && !mount) want *= 1 - 0.5 * Math.min(1, wade / 0.35);
      const icy = !mount && !!(iceAt && iceAt(player.pos.x, player.pos.z));
      if (icy !== skating) {
        skating = icy;
        // Al pisar el hielo se conserva el impulso con que venías.
        if (icy) { iceV.x = Math.sin(player.heading) * player.speed; iceV.y = Math.cos(player.heading) * player.speed; }
      }
      if (icy) {
        // Patinando: la palanca empuja (no mueve directo), el hielo apenas frena y se sigue deslizando.
        if (want > 0) {
          const push = 6 * Math.min(1, want / 3);
          iceV.x += dirX * push * dt;
          iceV.y += dirZ * push * dt;
        }
        iceV.multiplyScalar(Math.max(0, 1 - (want > 0 ? 0.45 : 0.28) * dt));
        const sp = iceV.length();
        if (sp > 7.5) iceV.multiplyScalar(7.5 / sp);
        let turned = 0;
        let face = want > 0 ? Math.atan2(dirX, dirZ) : sp > 0.4 ? Math.atan2(iceV.x, iceV.y) : player.heading;
        if (spinT > 0) {
          spinT -= dt;
          turned = 14 * dt;
          player.heading += turned;
        } else {
          const dh = Math.atan2(Math.sin(face - player.heading), Math.cos(face - player.heading));
          turned = THREE.MathUtils.clamp(dh, -5 * dt, 5 * dt);
          player.heading += turned;
        }
        player.turn = THREE.MathUtils.lerp(player.turn, turned / Math.max(dt, 1e-3), Math.min(1, dt * 8));
        let moving = false;
        if (sp > 0.02) {
          moving = tryMove(iceV.x * dt, iceV.y * dt);
          if (!moving) iceV.multiplyScalar(-0.35); // rebota contra el borde
        }
        player.speed = iceV.length();
        player.moving = moving && player.speed > 0.15;
        walkTarget = walkTarget && want > 0 ? walkTarget : null;
      } else {
        if (mount && want > 0 && player.speed > 3.5) {
          // No se lleva puestos los árboles: si adelante hay algo, dobla solo para el lado libre.
          const L = 1.2 + player.speed * 0.32;
          const h = player.heading;
          const open = (a) => !stop(player.pos.x + Math.sin(a) * L, player.pos.z + Math.cos(a) * L);
          if (!open(h)) for (const a of [0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) if (open(h + a)) { dirX = Math.sin(h + a * 1.6); dirZ = Math.cos(h + a * 1.6); break; }
        }
        const acc = (want > player.speed ? (mount ? 7 : 9) : 12) * (leap.on ? 0.25 : 1); // en el aire se sigue con el envión
        player.speed += THREE.MathUtils.clamp(want - player.speed, -acc * dt, acc * dt);
        let turned = 0;
        if (want > 0) {
          const target = Math.atan2(dirX, dirZ);
          const dh = Math.atan2(Math.sin(target - player.heading), Math.cos(target - player.heading));
          const spin = mount ? 4.6 - Math.min(2.4, player.speed * 0.16) : 11; // un animal grande dobla con todo el cuerpo
          turned = THREE.MathUtils.clamp(dh, -spin * dt, spin * dt);
          player.heading += turned;
        }
        player.turn = THREE.MathUtils.lerp(player.turn, turned / Math.max(dt, 1e-3), Math.min(1, dt * 8));
        let moving = false;
        if (player.speed > 0.02) {
          const st = player.speed * dt;
          // Se mueve hacia donde quiere ir (no hacia donde mira) para que sea responsivo.
          const hx = want > 0 && !mount ? dirX : Math.sin(player.heading);
          const hz = want > 0 && !mount ? dirZ : Math.cos(player.heading);
          moving = tryMove(hx * st, hz * st);
          if (!moving && walkTarget) {
            // Algo se cruzó (o el toque fue sobre algo sólido): se busca otro camino una vez, y si no, hasta acá.
            const end = legs[legs.length - 1] ?? walkTarget;
            if (!rerouted && Math.hypot(end.x - player.pos.x, end.z - player.pos.z) > 1.2) { rerouted = true; plan(end.x, end.z); if (!legs.length) walkTarget = null; } else walkTarget = null;
            if (!walkTarget) { legs = []; marker.visible = false; }
          }
          if (!moving) player.speed *= 0.5;
        }
        player.moving = moving && player.speed > 0.15;
      }
      // Sube y baja por el arco del puente y el piso de madera del salón.
      const gy = groundY(player.pos.x, player.pos.z, colliders.up);
      baseY += (gy - baseY) * Math.min(1, dt * 12);
      if (Math.abs(gy - baseY) > 3) baseY = gy;
      leapStep(dt);
      player.pos.y = baseY + leap.h;
      if (player.moving) listeners.move.forEach((fn) => fn());
      if (marker.visible) {
        const s = 1 + Math.sin(performance.now() / 160) * 0.12;
        marker.scale.set(s, s, s);
      }

      }
      // ---------- cámara ----------
      if (tall || opened) {
        const w = opened + ((mode === 'follow' ? 15 * tilt : 15 * openAsk) - opened) * Math.min(1, dt * 1.8);
        const next = Math.abs(w) < 0.02 ? 0 : w;
        if (next !== opened) { camera.fov += next - opened; camera.updateProjectionMatrix(); camera.userData.wide = opened = next; }
      }
      if (mode === 'fixed' && !fly) return;
      if (!drag && (Math.abs(vYaw) > 0.01 || Math.abs(vPitch) > 0.01)) {
        yaw += vYaw * dt;
        pitch = clampPitch(pitch + vPitch * dt);
        const decay = Math.exp(-dt * 7);
        vYaw *= decay;
        vPitch *= decay;
      }
      if (tall) {
        tilt += (tiltWant() - tilt) * Math.min(1, dt * 1.7);
        // Al caminar (o al irte) la mirada vuelve sola a la altura de siempre.
        if (mode === 'follow' && !drag && pitch < -0.12 && (!nearTall() || (player.moving && now - lastDrag > 1.2))) pitch += (-0.08 - pitch) * Math.min(1, dt * 1.6);
      }
      if (mode === 'follow') {
        // Se acomoda sola detrás del personaje cuando camina (salvo que la estés girando vos).
        if (player.moving && now - lastDrag > 1.4 && !keys.has('q') && !keys.has('e')) {
          const behind = player.heading + Math.PI;
          const dy = Math.atan2(Math.sin(behind - yaw), Math.cos(behind - yaw));
          if (Math.abs(dy) < 2.5) yaw += dy * Math.min(1, dt * 0.9 * Math.min(1, player.speed / 3));
        }
        pivot.x += (player.pos.x - pivot.x) * Math.min(1, dt * 12);
        pivot.z += (player.pos.z - pivot.z) * Math.min(1, dt * 12);
        // Al saltar, la cámara acompaña a medias (se ve el salto) y al caer se hunde un poquito.
        dipV += (-120 * dip - 15 * dipV) * Math.min(dt, 0.04);
        dip += dipV * Math.min(dt, 0.04);
        pivot.y = HEAD + (mount ? mount.up * 0.8 : 0) + player.pos.y - leap.h * (mount ? 0.25 : 0.55) + (reduced ? 0 : dip) + Math.min(0.25, Math.max(0, (camDist - 4) * 0.05));
      } else if (mode === 'focus') {
        pivot.copy(focus.target);
        const dy = Math.atan2(Math.sin(yaw - focus.yaw0), Math.cos(yaw - focus.yaw0));
        if (Math.abs(dy) > 1.1) yaw = focus.yaw0 + Math.sign(dy) * 1.1;
      }
      dist += (distTarget - dist) * Math.min(1, dt * 8);
      // En foco (mirando un marco) un farol finito puede quedar en cuadro; los muros no.
      const clear = clearDistance(pivot, yaw, pitch, dist, mode !== 'focus');
      camDist += (clear - camDist) * Math.min(1, dt * (clear < camDist ? 18 : 4));
      const wantPos = new THREE.Vector3();
      const wantLook = new THREE.Vector3();
      if (mode === 'focus') {
        wantLook.copy(pivot);
        offset(yaw, pitch, camDist, wantPos).add(pivot);
      } else followPose(wantPos, wantLook);

      if (fly && fly.cine) {
        fly.t = Math.min(1, fly.t + dt / fly.dur);
        const k = 0.5 - Math.cos(fly.t * Math.PI) / 2;
        fly.cine.pos.getPoint(k, camera.position);
        fly.cine.look.getPoint(k, lookAt);
        camera.lookAt(lookAt);
        if (fly.t >= 1) { const f = fly; fly = null; f.done?.(); }
        return;
      } else if (fly) {
        fly.t = Math.min(1, fly.t + dt / fly.dur);
        const k = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2;
        const toPos = fly.dynamic ? wantPos : fly.toPos;
        const toLook = fly.dynamic ? wantLook : fly.toLook;
        if (fly.curve) {
          const pts = fly.dynamic ? [...fly.curve, toPos.clone()] : fly.curve;
          camera.position.copy(new THREE.CatmullRomCurve3(pts).getPoint(k));
        } else {
          camera.position.lerpVectors(fly.fromPos, toPos, k);
          camera.position.y += Math.sin(k * Math.PI) * Math.min(1.4, fly.fromPos.distanceTo(toPos) * 0.06);
        }
        lookAt.lerpVectors(fly.fromLook, toLook, k);
        camera.lookAt(lookAt);
        if (fly.t >= 1) {
          const f = fly;
          fly = null;
          if (f.toFocus) {
            mode = 'focus';
            const a = anglesFrom(f.toPos, f.toLook);
            yaw = focus.yaw0 = a.yaw;
            pitch = a.pitch;
            dist = distTarget = camDist = a.dist;
            focus.target.copy(f.toLook);
            vYaw = vPitch = 0;
          }
          f.done?.();
        }
        return;
      }
      camera.position.copy(wantPos);
      // Al pie de una loma o una montaña (Navidad), la cámara no se mete adentro: sube por la ladera.
      if (!colliders.up && !colliders.inside && colliders.terrainAt) {
        const th = colliders.terrainAt(camera.position.x, camera.position.z);
        if (th > camera.position.y - 1.2) camera.position.y = th + 1.2;
      }
      lookAt.copy(wantLook);
      camera.lookAt(lookAt);
    },
  };
  return api;
}
