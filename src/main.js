import { inject } from '@vercel/analytics';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createWatercolorPass } from './scene/watercolor.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { createAO } from './scene/ao.js';
import { releaseCanvases, canvasesReleased } from './scene/release.js';
import { floorName } from './floors.js';
import './fonts.css';
import './styles.css';
import './ui.css';
import { watchIcons } from './icons.js';
import { thumb } from './thumb.js';
import { giftMesh, GIFT_EMOJIS } from './scene/gifts3d.js';

// Initialize Vercel Web Analytics
inject();
import { connect, myTokens } from './api.js';
import { downloadDemoBackup } from './migrate.js';
import { regionsNear, regionAt, TYPES as PLACE_TYPES, mirrorNear } from './scene/regions.js';
import { crossedTogether, crossedLabel } from './bridge.js';
import { buildWorld, SPAWN, PLAZA, HALL_CENTER, ROOM_R, uTime, creekZ, CREEK_HALF, onPath, insideHall, inCorridor, onBridge, inWet, groundY, setDeck, wadeDepth, waterY, setIceLake, onIce } from './scene/world.js';
import { createLightField } from './scene/lightfield.js';
import { createSalonView } from './scene/salonview.js';
import { createOnlySeen } from './scene/onlyseen.js';
import { deckY } from './scene/rails.js';
import { buildHall, SLOTS_PER_FLOOR, EASEL_POS } from './scene/hall.js';
import { createControls, createBlocker } from './scene/controls.js';
import { createLanterns, setXmasLanterns } from './scene/lanterns.js';
import { createCozy, JAR_POS } from './scene/cozy.js';
import { createAvatars } from './scene/avatars.js';
import { createElevator } from './scene/elevator.js';
import { createSpirits, MEADOW } from './scene/spirits.js';
import { setTufts } from './scene/petFur.js';
import { lightSalon, setSalonFloorShade } from './scene/salonlight.js';
import { loadPetKit, setPetFur, setUltraPets, setXmasPets } from './scene/petRig.js';
import { createHeaven, FLOORS, NIGHT } from './scene/heaven.js';
import { createSkyland } from './scene/skyland.js';
import { MOODS, DAY_U } from './scene/daylight.js';
import { updatePeek } from './scene/peek.js';
import { createGrabPass } from './scene/mirror.js';
import { setFrost, uFeet } from './scene/flora.js';
import { navidadOn, setNavidadChoice, loadNavidadKit, applyWinter, snowCover, createNavidad, kitMaterial, SNOW_GOAL } from './scene/navidad.js';
import { createWilds } from './scene/wilds.js';
import { createGroundAir } from './scene/groundair.js';
import { fogBeforeTone } from './scene/fogorder.js';
import { createMoves } from './moves.js';
import { createJumpFx } from './scene/jumpfx.js';
import { createCharacter, setUltraCharacters, setXmasHats } from './scene/character.js';
import { createOfferFx } from './scene/gifts3d.js';
import { createSparkles } from './scene/sparkles.js';
import { createAir } from './scene/air.js';
import { createMist } from './scene/mist.js';
import { FURS, PATTERNS, COATS, EARS, TAILS, EYES, SIZES, SNOUTS, PERSONALITIES } from '../server/looks.js';
import { createFirstSteps } from './firststeps.js';
import { arrival, viaRef, myRef, shareUrl, uploadOgCard, drawOgCard, drawKeepsake, OG_VERSION } from './share.js';
import { contentRect, drawCover } from './photoTrim.js';
import { createTome } from './scene/tome.js';
import { canvasBlob, saveImage, shareImage, copyText, whatsappUrl, isIOS } from './saveimg.js';
import { polaroid } from './photo.js';
// Cómo llegó esta persona (link de una huellita, invitación de alguien). Se lee antes de tocar la URL.
const ARRIVAL = arrival();
import { createGame } from './game.js';
import { GIFTS, SAYINGS, EMOTES, MOVES, STAGES, stageOf } from '../server/glow.js';
import { createGestures, MOVE_LIST } from './gestures.js';
import { BACKGROUNDS } from '../server/plans.js';
import { papelPicadoTexture, backgroundThumb, PICADO_COLORS, setUltraFlowers } from './scene/muertos.js';
import { GUIDE_STEPS, ART, renderGuide } from './guide.js';

// Tira de papel picado para paneles y entrada: banderitas pastel con caritas de calavera.
{
  const colors = ['#2b3f86', '#e88aa8', '#b9c47a', '#4f9aa0', '#e8743b', '#b9a3d6', '#d9474f'];
  const fw = 64;
  const c = document.createElement('canvas');
  c.width = colors.length * (fw + 12) * 2;
  c.height = 168;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.strokeStyle = 'rgba(40,20,20,.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 3);
  g.lineTo(c.width / 2, 3);
  g.stroke();
  // Papel picado de verdad: banderitas con recortes calados (se ve lo de atrás), cada una con su motivo.
  const cut = (fn) => { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; fn(); g.globalCompositeOperation = 'source-over'; };
  const dot = (x, y, r, ry = r, a = 0) => { g.beginPath(); g.ellipse(x, y, r, ry, a, 0, Math.PI * 2); g.fill(); };
  const petal = (x, y, n, r, l, w) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 - Math.PI / 2; dot(x + Math.cos(a) * r, y + Math.sin(a) * r, l, w, a); } };
  const motifs = [
    (x, y) => { dot(x, y + 6, 8, 6.5); dot(x - 11, y - 1, 3, 4.4, -0.4); dot(x - 4, y - 7.5, 3.2, 4.8); dot(x + 4, y - 7.5, 3.2, 4.8); dot(x + 11, y - 1, 3, 4.4, 0.4); }, // huellita
    (x, y) => { petal(x, y, 8, 9.5, 5, 2.5); dot(x, y, 3.4); }, // cempasúchil
    (x, y) => { dot(x - 6, y - 3, 4.6, 5.2); dot(x + 6, y - 3, 4.6, 5.2); g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x - 2.6, y + 7); g.lineTo(x + 2.6, y + 7); g.fill(); for (let k = -2; k <= 2; k++) g.fillRect(x + k * 4 - 1, y + 10.5, 2, 5); }, // calaverita
    (x, y) => { g.beginPath(); g.moveTo(x, y + 12); g.bezierCurveTo(x - 20, y - 2, x - 9, y - 14, x, y - 4); g.bezierCurveTo(x + 9, y - 14, x + 20, y - 2, x, y + 12); g.fill(); }, // corazón
    (x, y) => { for (let k = 0; k < 6; k++) { g.save(); g.translate(x, y); g.rotate((k * Math.PI) / 3); g.fillRect(-1.3, 2, 2.6, 12); g.fillRect(-4.5, 7.5, 9, 2.1); g.restore(); } }, // copo de nieve
  ];
  colors.forEach((col, i) => {
    const x = i * (fw + 12) + 6;
    const cx = x + fw / 2;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, 4);
    g.lineTo(x + fw, 4);
    g.lineTo(x + fw, 66);
    const n = 5;
    for (let k = 0; k < n; k++) g.quadraticCurveTo(x + fw - ((k + 0.5) * fw) / n, 82, x + fw - ((k + 1) * fw) / n, 66);
    g.closePath();
    g.fill();
    cut(() => {
      motifs[i % motifs.length](cx, 37);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) dot(cx + s * (fw / 2 - 5.5), 16 + k * 14, 1.7, 3.2);
      for (let k = 0; k < 5; k++) { dot(x + ((k + 0.5) * fw) / 5, 67, 2.3); dot(x + ((k + 0.5) * fw) / 5, 11, 2.6, 1.5); }
      for (let k = 1; k < 5; k++) { const px = x + (k * fw) / 5; g.beginPath(); g.moveTo(px, 55); g.lineTo(px + 3, 59.5); g.lineTo(px, 64); g.lineTo(px - 3, 59.5); g.fill(); }
    });
  });
  document.documentElement.style.setProperty('--picado-url', `url(${c.toDataURL()})`);
  // Grano sutil para los paneles.
  const n = document.createElement('canvas');
  n.width = n.height = 120;
  const ng = n.getContext('2d');
  const img = ng.createImageData(120, 120);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 14;
  }
  ng.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--grain-url', `url(${n.toDataURL()})`);
  void papelPicadoTexture;
  void PICADO_COLORS;
}
import { portraitCanvas } from './scene/textures.js';
import { petalNote, setDaylight, setMusic, setSounds, isMusicOn, isSoundsOn, sparkle, tick, pauseAll, ding, setRiver, setMood, step, boop, clink, liftDoors, liftHum, petVoice, jingle, setWinter, setFire, setFlightWind, snowSound, skate, penguinChirp, pageTurn, bells, starChime, crash, heart, giantBreath, giantPurr, wingFlap, leapSound, landSound, trainChuff, trainClack, trainHiss, trainWhistle, stationBell } from './audio.js';
import { createIndoors } from './indoors.js';
import { doorOf } from './scene/village.js';
import { MARKET, GATE, around, inMarket } from './scene/marketplan.js';
import { MOON } from './scene/horizon.js';
import { GUARD, ALTAR, ARRIVE, fromGlade, nearGuard } from './scene/guardianplan.js';
import { poolsOf } from './scene/termasplan.js';
import { createCold } from './cold.js';
import { FINDS, pickFind, findMesh } from './scene/finds.js';
import { createReminders } from './remind.js';
import { bakeGardenLight, setGardenFloor, setGardenLight } from './scene/gardenlight.js';
import { installSunShade, createSunShade } from './scene/sunshade.js';
import { createSnowballs } from './scene/snowballs.js';
import { createPetalSteps } from './scene/petalsteps.js';
import { TIERS, isMobile, pickTier, savedQuality, saveQuality, stepDownForSession, bootOk, bootAlive, createQualityMonitor, createAdaptiveResolution, reducedMotion } from './quality.js';
import { FEATURED } from '../server/seed.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin storage */ } },
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const haptic = (p = 12) => navigator.vibrate?.(p);

const mqMobile = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 540px)');
const mqLand = matchMedia('(pointer: coarse) and (max-height: 540px) and (orientation: landscape)');
const bottomSheet = () => mqMobile.matches && !mqLand.matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const reduced = reducedMotion();
// En el celular, los lienzos de las texturas fijas se sueltan apenas se suben (scene/release.js).
releaseCanvases(coarse);

// ---------- quién visita ----------
const ADJ = ['Suave', 'Serena', 'Tibia', 'Estrellada', 'Tranquila', 'Dorada', 'Clara', 'Calma', 'Lunar', 'Dulce'];
const NOUN = ['Brisa', 'Luz', 'Nube', 'Lluvia', 'Hoja', 'Flor', 'Estrella', 'Luciérnaga', 'Pluma', 'Calandria', 'Margarita', 'Aurora'];
function remember(key, make) {
  let v = store.get(key);
  if (!v) { v = make(); store.set(key, v); }
  return v;
}
const visitor = {
  sid: remember('huellita.sid', () => Math.random().toString(36).slice(2) + Date.now().toString(36)),
  name: remember('huellita.name', () => `${pick(NOUN)} ${pick(ADJ)}`),
};
function syncVisitorChips() {
  const init = (visitor.name || '·')[0].toUpperCase();
  if ($('#me-name')) $('#me-name').textContent = visitor.name;
  if ($('#me-initial')) $('#me-initial').textContent = init;
  if ($('#top-me-name')) $('#top-me-name').textContent = visitor.name;
  if ($('#top-me-initial')) $('#top-me-initial').textContent = init;
  if ($('#me-dialog-name')) $('#me-dialog-name').textContent = visitor.name;
}
syncVisitorChips();
// El color del sarape; si es impar lleva sombrero y si es par, corona de flores (así lo ven los demás).
let visitorHue = Number(remember('huellita.hue', () => String(Math.floor(Math.random() * 360))));
const game = createGame();
// Mi mascota: la que recibe el Glow de mis gestos (tengo que ser quien la creó).
function myPet() {
  const tokens = myTokens();
  const chosen = store.get('huellita.myPet');
  const mine = memorials.filter((m) => tokens[m.id] && !m.featured);
  return mine.find((m) => m.id === chosen) || mine[0] || null;
}
const myMemorials = () => memorials.filter((m) => myTokens()[m.id] && !m.featured);
const who = () => {
  const pet = myPet();
  return { visitor: visitor.name, sid: visitor.sid, ...(pet ? { glowTo: pet.id, glowToken: myTokens()[pet.id] } : {}) };
};

const featuredDef = FEATURED[0];
$$('.featured-name').forEach((el) => { el.textContent = featuredDef?.name || 'Destacada'; });
if (!featuredDef) $$('[data-featured]').forEach((el) => el.remove());

// ---------- escena ----------
const tierName = pickTier();
const tier = TIERS[tierName];
const highTier = tierName === 'high' || tierName === 'ultra'; // Ultra es Alta con extras
// Una carga que se cierra normal (recargar, irse, pasar a otra app) o que ya anduvo 15 s en el jardín
// no cuenta como caída (ver pickTier: si el iPhone cierra la pestaña cargando, la próxima baja un escalón).
// Marca de "pestaña viva" (quality.js): si el iPhone la cierra sin avisar, la próxima carga lo nota.
addEventListener('pagehide', bootOk);
addEventListener('pageshow', () => { if (!document.hidden) bootAlive(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) bootOk(); else bootAlive(); });
let activeTierName = tierName;
const canvas = $('#scene');
let renderer = null;
try {
  // Con bloom todo se dibuja en los buffers del composer: el lienzo no necesita su propio buffer de profundidad.
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !tier.bloom, depth: !tier.bloom, powerPreference: 'high-performance', stencil: false });
  // Revisar cada shader pide al navegador 4 respuestas que lo frenan hasta que termina de compilarlo
  // (~90 shaders al entrar). En desarrollo sí, para ver los errores; publicado, no.
  renderer.debug.checkShaderErrors = !!import.meta.env.DEV;
  // Three pregunta esto al subir la primera textura y lo recuerda. Preguntarlo ahora sale gratis; más tarde la
  // respuesta hace cola atrás de todos los shaders que se están compilando (medio segundo con la página frenada).
  renderer.capabilities.getMaxAnisotropy();
} catch {
  renderer = null;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 1700); // lejos: las montañas de las afueras llegan a 1200 m
// Mientras esperás en la entrada: la plazoleta con el árbol prendido, el salón y las montañas, con la cámara que respira.
const INTRO_FROM = new THREE.Vector3(5, 5.4, 52);
const INTRO_LOOK = new THREE.Vector3(0, 7.2, 8);
let entered = false;
function waitingShot(t) {
  const a = reduced ? 0.12 : Math.sin(t * 0.09) * 0.26;
  const tall = camera.aspect < 0.8;
  const R = tall ? 36 : 28;
  camera.position.set(Math.sin(a) * R, (tall ? 6.4 : 5.2) + Math.sin(t * 0.13) * 0.5, 20 + Math.cos(a) * R);
  camera.lookAt(0, tall ? 10.5 : 9.5, 8);
}
const ENTRY_LOOK = new THREE.Vector3(EASEL_POS.x, 2.6, EASEL_POS.z);
// El personaje empieza en el camino de pétalos, frente a la ofrenda.
const ENTRY_POS = new THREE.Vector3(EASEL_POS.x, 0, EASEL_POS.z + 4.8);
camera.position.copy(INTRO_FROM);

let world;
let hall;
let controls;
let lanterns;
let offerFx; // los gestos de la ofrenda en 3D (llamita, flor, regalito, corazones)
let sparkles; // brillitos que caen en el aire
// Navidad (diciembre y hasta Reyes): nieve, el árbol de la plazoleta, renos... ver scene/navidad.js.
const NAVIDAD = navidadOn();
let xmas = null; // la Navidad (scene/navidad.js) o, el resto del año, el mundo de afuera en verde (scene/wilds.js)
const xmasDir = new THREE.Vector3();
let air; // Ultra: polen, pétalos y hojitas que lleva el viento (scene/air.js)
let lightField = null; // farolitos, llamitas y resplandores, en tres dibujos (lightfield.js)
let salonView = null; // qué parte del salón se ve desde donde está la cámara (salonview.js)
let onlySeen = null; // de lo que está repetido muchas veces, dibujar sólo las copias que entran en la pantalla (onlyseen.js)
let sunShade = null; // las sombras del sol y de la luna (sunshade.js; en Ahorro, no)
if (tier.bloom) installSunShade();
else fogBeforeTone();
let cozy;
let avatars;
let elevator;
let tome3d; // el atril con el libro del piso 99 (scene/tome.js)
let spirits;
let me; // tu personaje
let captureNext = null; // modo foto
let heaven = null; // el cielo que cambia con el piso
let mist = null; // la bruma en capas del jardín (mist.js)
let glideFx = 0; // para la estela de viento al planear
let bloomPass = null;
let aoPass = null; // sombras de contacto (sólo compu en Alta o Ultra)
let ultra = null; // { mod, pack, env, kit } si el nivel Ultra cargó bien (src/ultra/ultra.js)
let composer = null;
let adaptive = null;
let watercolor = null; // estilo acuarela (pase final)
let entryReady = false;
let graphicsLost = false;
let graphicsRetry = false;
let graphicsTimer = null;
let skipPerformanceFrame = false;
const qualityMonitor = createQualityMonitor({
  automatic: savedQuality() === 'auto',
  tier: tierName, // Ultra primero ofrece Alta; después baja igual que ella
  onUltraOffer: () => toast('Tu equipo va justo para Ultra. Con Alta se mueve más fluido.', {
    label: 'Pasar a Alta',
    fn: () => { saveQuality('high'); location.reload(); },
  }),
  onMedium: () => {
    activeTierName = 'mid';
    world.setQuality(TIERS.mid);
    spirits.setQuality(TIERS.mid);
    if (sunShade) sunShade.lite = true;
    if (aoPass) aoPass.enabled = false;
    adaptive.setLimits({ max: TIERS.mid.maxPixelRatio, min: 1 });
    syncQualityStatus();
    toast('✨ Ajustamos algunos detalles para que el jardín se mueva mejor.');
  },
  onLowOffer: () => toast('Si el jardín sigue lento, podés probar el modo Ahorro.', {
    label: 'Usar Ahorro',
    fn: () => { saveQuality('low'); location.reload(); },
  }),
});
document.addEventListener('visibilitychange', () => { qualityMonitor.reset(); skipPerformanceFrame = true; });

function syncQualityStatus() {
  $('#quality-status').textContent = savedQuality() === 'auto'
    ? `Auto · ${TIERS[activeTierName].label}. Empieza en lo mejor que tu equipo aguanta y se ajusta sólo si hace falta.`
    : `Calidad ${TIERS[activeTierName].label} elegida por vos.`;
}
// Apagada por defecto (en el celular se veía sucia); se prende en Opciones.
const watercolorOn = () => store.get('huellita.watercolor') === '1';

function showEntryReady() {
  graphicsRetry = false;
  $('#splash').classList.remove('connection-issue');
  $('#connection-error').hidden = true;
  $('#enter-label').textContent = 'Entrar al jardín';
  personalizeSplash();
  $('#garden-loading').hidden = true;
  $('#enter').disabled = false;
  $('#enter').hidden = false;
  setTimeout(() => $('#splash')?.classList.add('ready'), 350); // el dibujo se va y queda el jardín de verdad
}

function setupRenderer() {
  if (perfOn) renderer.info.autoReset = false;
  renderer.setSize(innerWidth, innerHeight);
  lastW = innerWidth;
  lastH = innerHeight;
  // El navegador puede soltar el contexto gráfico al cargar o al volver de otra app. Three lo
  // restaura: no recargar toda la página (reiniciaba la bienvenida y podía entrar en un bucle).
  const reload = (msg) => {
    bootOk();
    try { sessionStorage.setItem('huellita.gl.reloadAt', String(Date.now())); } catch { /* nada */ }
    if ($('#splash') && !$('#splash').classList.contains('out')) $('#loading-label').textContent = msg;
    else toast(msg);
    setTimeout(() => location.reload(), 700);
  };
  // ¿Recargamos solos hace muy poco? Entonces no otra vez (que no quede recargando en bucle).
  const reloadedRecently = () => {
    try { return Date.now() - Number(sessionStorage.getItem('huellita.gl.reloadAt') || 0) < 30_000; } catch { return false; }
  };
  let lowered = false;
  const giveUp = () => {
    if (!graphicsLost) return;
    if (lowered) return reload('✨ Ajustando el jardín a tu equipo…');
    if ($('#splash') && !$('#splash').classList.contains('out')) {
      graphicsRetry = true;
      $('#garden-loading').hidden = true;
      $('#splash').classList.add('connection-issue');
      $('#connection-error').textContent = 'El jardín en 3D necesita un nuevo intento. Tus recuerdos siguen guardados.';
      $('#connection-error').hidden = false;
      $('#enter-label').textContent = 'Volver a intentar';
      $('#enter').disabled = false;
      $('#enter').hidden = false;
    } else toast('El jardín en 3D necesita un nuevo intento.', { label: 'Volver a intentar', fn: () => location.reload() });
  };
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    graphicsLost = true;
    // Con el jardín a la vista casi siempre es falta de memoria gráfica: si el navegador no lo devuelve
    // enseguida, recargamos un escalón más abajo (sólo esta visita; como mucho dos veces: Alta → Media →
    // Ahorro). En Ahorro, o si fue de fondo, se espera a que vuelva solo y si no se ofrece reintentar.
    lowered = !document.hidden && stepDownForSession(tierName) !== tierName;
    qualityMonitor.reset();
    clearTimeout(graphicsTimer);
    const splash = $('#splash');
    if (splash && !splash.classList.contains('out')) {
      $('#enter').disabled = true;
      $('#enter').hidden = true;
      $('#loading-label').textContent = 'Reencendiendo el jardín…';
      $('#garden-loading').hidden = false;
    }
    if (!document.hidden) {
      graphicsTimer = setTimeout(giveUp, lowered ? 4_000 : 12_000);
      return;
    }
    // Se perdió de fondo (el iPhone le saca la memoria gráfica a la pestaña cuando vas a otra app): al volver
    // le damos 3 s para que vuelva solo; si no, recargamos en la misma calidad (Safari a veces no lo devuelve
    // nunca y el jardín quedaba congelado).
    const back = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', back);
      if (!graphicsLost) return;
      graphicsTimer = setTimeout(() => {
        if (!graphicsLost) return;
        if (reloadedRecently()) giveUp();
        else reload('✨ Volviendo a encender el jardín…');
      }, 3_000);
    };
    document.addEventListener('visibilitychange', back);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    // En el celular las texturas fijas ya soltaron su lienzo (scene/release.js) y no se pueden volver a
    // subir: el jardín quedaría con manchas. Se recarga (en la calidad que haya quedado para esta visita).
    if (canvasesReleased()) {
      clearTimeout(graphicsTimer);
      if (reloadedRecently()) giveUp();
      else reload('✨ Volviendo a encender el jardín…');
      return;
    }
    graphicsLost = false;
    qualityMonitor.reset();
    skipPerformanceFrame = true;
    clearTimeout(graphicsTimer);
    sizeDirty = true;
    // Recrear las sombras que el navegador liberó junto con el contexto.
    sunShade?.refresh();
    if (entryReady && $('#splash') && !$('#splash').classList.contains('out')) showEntryReady();
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  const maxRatio = coarse ? Math.min(tier.maxPixelRatio, 1.85) : tier.maxPixelRatio;
  const minRatio = highTier ? Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.75) : tierName === 'mid' ? 1.0 : 0.75;
  adaptive = createAdaptiveResolution(renderer, (r) => { composer?.setPixelRatio(r); sizeWatercolor(); }, { max: maxRatio, min: minRatio });
  if (tier.bloom) {
    // En celulares evitamos MSAA 4x sobre HalfFloatType (consume ~150 MB de VRAM y hace que iOS recargue la pestaña).
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: (!coarse && highTier) ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(adaptive.ratio);
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    // Sombras de contacto: sólo en la compu en Alta (en el celular cuesta demasiado).
    if (!coarse && highTier) {
      aoPass = createAO(scene, camera, innerWidth, innerHeight);
      composer.addPass(aoPass);
    }
    // Un solo píxel NaN o infinito alcanza para que el bloom ponga toda la pantalla en negro: se limpia acá.
    composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
          gl_FragColor = vec4(clamp(c.rgb, 0.0, 64.0), c.a);
        }`,
    }));
    composer.addPass(createGrabPass(camera)); // el reflejo del agua (mirror.js)
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.52, 0.48, 0.89);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    if (ultra) composer.addPass((gradePass = ultra.mod.createGrade()));
    // Bordes suaves: en la compu en Alta ya hay MSAA 4x; en el celular (y en Media) no había nada y los
    // bordes se veían serruchados. FXAA: no pide memoria extra (SMAA sumaba dos lienzos más y en el
    // iPhone cada megabyte cuenta).
    if (!(rt.samples > 0)) composer.addPass(new FXAAPass());
    // Acuarela: el último pase, en el color final de la pantalla.
    watercolor = createWatercolorPass(watercolorOn() ? 1 : 0);
    composer.addPass(watercolor.pass);
    sizeWatercolor();
  }
}
function sizeWatercolor() {
  if (!watercolor) return;
  const pr = adaptive?.ratio || renderer.getPixelRatio();
  watercolor.setSize(Math.max(1, innerWidth * pr), Math.max(1, innerHeight * pr), pr);
}

// Cambiar el tamaño del lienzo lo borra: si pasa fuera del cuadro (en el evento 'resize'), el
// navegador puede mostrarlo vacío, en negro, hasta el próximo dibujo. Por eso el evento sólo avisa y
// el cambio se hace al empezar el cuadro, justo antes de dibujar. Y si el tamaño no cambió (en el
// celular 'resize' salta seguido: barra del navegador, teclado), no se toca nada.
const peekAt = new THREE.Vector3();
let sizeDirty = false;
let lastW = 0;
let lastH = 0;
function resize() {
  // Al cambiar de app o rotar, a veces el tamaño llega en 0 por un instante: no achicar todo a nada.
  if (!innerWidth || !innerHeight) return;
  if (innerWidth === lastW && innerHeight === lastH) return;
  lastW = innerWidth;
  lastH = innerHeight;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer?.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
  sizeWatercolor();
}
addEventListener('resize', () => {
  if (renderer) sizeDirty = true;
  else resize();
});
// Lo que haya que cambiar de tamaño o resolución, al principio del cuadro (antes de dibujar).
let pendingRatio = null;
// ?perf: contador de rendimiento (FPS, tiempo por cuadro, llamadas de dibujo, triángulos) para medir en una placa real.
const perfOn = new URLSearchParams(location.search).has('perf');
let perfEl = null;
let perfAcc = { t: 0, n: 0, worst: 0 };
function perfTick(dt) {
  if (!perfEl) {
    perfEl = document.createElement('pre');
    perfEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 9px;font:11px/1.35 ui-monospace,monospace;color:#bfffd0;background:rgba(0,0,0,.62);border-radius:8px;pointer-events:none;white-space:pre';
    document.body.append(perfEl);
  }
  perfAcc.t += dt;
  perfAcc.n++;
  perfAcc.worst = Math.max(perfAcc.worst, dt);
  if (perfAcc.t < 0.5) return;
  const i = renderer.info;
  perfEl.textContent = `${(perfAcc.n / perfAcc.t).toFixed(0)} FPS · ${(perfAcc.t / perfAcc.n * 1000).toFixed(1)} ms (peor ${(perfAcc.worst * 1000).toFixed(0)})\n`
    + `${activeTierName} · ratio ${renderer.getPixelRatio().toFixed(2)} · ${i.render.calls} dibujos · ${(i.render.triangles / 1000).toFixed(0)}k tri\n`
    + `${i.programs?.length ?? 0} shaders · ${i.memory.textures} texturas · ${i.memory.geometries} geometrías`;
  perfAcc = { t: 0, n: 0, worst: 0 };
}
function frameStart() {
  if (perfOn) renderer.info.reset();
  if (sizeDirty) { sizeDirty = false; resize(); }
  if (pendingRatio !== null) {
    const r = pendingRatio;
    pendingRatio = null;
    renderer.setPixelRatio(r);
    composer?.setPixelRatio(r);
  }
  adaptive?.apply();
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function cast(e, objects) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObjects(objects, false)[0] || null;
}

function slotKeyFromHit(obj) {
  const d = obj.userData;
  if (d.kind === 'featured') return 'featured';
  if (d.kind === 'spot') return `spot:${d.id}`;
  if (d.kind === 'slot') return d.local;
  return null;
}

// Marcas de tiempo de la carga (se ven en el panel Rendimiento del navegador y las leen las pruebas).
const mark = (name) => {
  try { performance.mark(`huellita:${name}`, { detail: { programs: renderer?.info.programs?.length ?? 0, textures: renderer?.info.memory.textures ?? 0 } }); } catch { /* navegador viejo */ }
};

// Precompila los shaders de `obj` tal como se van a usar en cada cuadro. Con bloom la escena se dibuja en el
// buffer del composer, sin tono ni sRGB (eso lo hace OutputPass al final), y esas son otras variantes de cada
// shader: compilando contra la pantalla se armaban 74 programas que nadie usaba y el primer cuadro volvía a
// compilar los de verdad, de a uno, con la página congelada.
function precompile(obj, targetScene = null) {
  const prev = renderer.getRenderTarget();
  if (composer) renderer.setRenderTarget(composer.readBuffer);
  try {
    return renderer.compileAsync(obj, camera, targetScene);
  } catch {
    return Promise.resolve();
  } finally {
    renderer.setRenderTarget(prev);
  }
}

// Parte la escena en dos listas: lo que entra en el primer cuadro y el resto. `compileAsync` sólo recorre lo que recibe, así
// que alcanza con algo que sepa recorrer una lista.
function splitByView(root) {
  const list = (items) => ({ items, traverse: (fn) => items.forEach(fn), traverseVisible: (fn) => items.forEach(fn) });
  const seen = [];
  const rest = [];
  camera.updateMatrixWorld();
  root.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const walk = (o, visible) => {
    visible = visible && o.visible;
    if (o.material) {
      let inView = visible && o.layers.test(camera.layers);
      if (inView && o.frustumCulled) { try { inView = o.isSprite ? frustum.intersectsSprite(o) : frustum.intersectsObject(o); } catch { inView = true; } }
      (inView ? seen : rest).push(o);
    }
    for (const c of o.children) walk(c, visible);
  };
  walk(root, true);
  return [list(seen), list(rest)];
}
// El resto, de a tandas y con respiros: cada tanda se compila sin frenar la página.
async function compileLater({ items }) {
  for (let i = 0; i < items.length; i += 60) {
    await new Promise((r) => setTimeout(r, 60));
    if (graphicsLost) return;
    const part = items.slice(i, i + 60);
    try { await precompile({ traverse: (fn) => part.forEach(fn), traverseVisible: () => {} }, scene); } catch { /* se compila al verlo */ }
  }
  await warmTextures(scene); // las de lo que quedó fuera de cuadro
  mark('todo-listo');
  await bringVillage().catch((e) => console.warn(e));
}
// Fuera de la Navidad, las casitas y los ciervos se bajan recién ahora: así entrar no tarda más.
async function bringVillage() {
  if (NAVIDAD || !xmas?.addKit) return;
  const kit = await loadNavidadKit();
  if (!kit || graphicsLost) return;
  const coat = (o) => kitMaterial(tier, { emissive: '#1c1008', ...o });
  const group = xmas.addKit(kit, kitMaterial, {
    mats: { body: coat({ roughness: 0.95 }), head: coat({ roughness: 0.85 }) },
    pivot: new THREE.Vector3(0, 1.28, 0.48),
    hips: kit.reindeer_trunk?.userData.extra?.hips || { f: [0.15, 0.96, 0.38], b: [0.135, 1.0, -0.44] },
  });
  if (!group) return;
  // Las mismas casitas, en las mesetas del valle de los pisos altos.
  const V = xmas.village?.mats;
  if (V && kit.house_b) heaven?.setCabins(['house_b', 'house_a'].map((t) => ({ geo: kit[t], glow: kit[`${t}_glow`], mat: V.house, glowMat: V.glow })));
  await precompile(xmas.root, scene);
  mark('pueblito');
}

// Los pases de la imagen (limpieza, bloom, tono, FXAA, sombras de contacto) también tienen shaders (11 en el
// celular) y el primer cuadro los compilaba de a uno, con la página congelada. Un ensayo del composer anota qué
// dibujaría cada pase, con qué material y en qué destino (eso decide la variante), sin dibujar nada; después se
// compilan en paralelo con los de la escena. La escena misma la cubre precompile().
function precompilePasses() {
  if (!composer) return Promise.resolve();
  const jobs = [];
  const draw = renderer.render;
  const prev = renderer.getRenderTarget();
  renderer.render = (obj, cam) => {
    if (!obj.isScene) jobs.push([obj, obj.material, cam, renderer.getRenderTarget()]);
  };
  try { composer.render(0); } catch { /* sin ensayo: se compilan en el primer cuadro, como antes */ } finally { renderer.render = draw; }
  const waits = jobs.map(([obj, material, cam, target]) => {
    const keep = obj.material;
    obj.material = material;
    renderer.setRenderTarget(target);
    try {
      return renderer.compileAsync(obj, cam).catch(() => {});
    } catch {
      return Promise.resolve();
    } finally {
      obj.material = keep;
    }
  });
  renderer.setRenderTarget(prev);
  return Promise.all(waits);
}

// El armado del jardín es largo (en el celular, segundos): entre etapas se le devuelve el control al
// navegador para que la pantalla de inicio siga viva y lleguen las respuestas de la red y las tipografías.
let bootFailed = false;
const breathe = async () => {
  // Con setTimeout y no con scheduler.yield(): ése vuelve antes que las respuestas de la red, y la lista de huellitas
  // (que ya había llegado) esperaba a que terminara todo el armado.
  await new Promise((r) => { setTimeout(r); });
  if (bootFailed) throw new Error('arranque cancelado');
};

// Sube a la placa de video las texturas de lo que está a la vista, de a tandas y mientras se compilan los
// shaders (en paralelo): el primer cuadro las subía todas juntas (~140) y congelaba la página 1-2 s.
// Una textura que ya está arriba no se vuelve a subir.
async function warmTextures(root) {
  const seen = new Set();
  const drop = (e) => seen.delete(e.target); // se borró mientras tanto (el globito de una frase que ya pasó): no se vuelve a subir
  const add = (t) => { if (t?.isTexture && !t.isRenderTargetTexture && t.image && !seen.has(t)) { seen.add(t); t.addEventListener('dispose', drop); } };
  root.traverseVisible((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) add(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) add(u?.value);
    }
  });
  let n = 0;
  for (const t of seen) {
    t.removeEventListener('dispose', drop);
    renderer.initTexture(t);
    if (++n % 10 === 0) await breathe();
  }
}

async function buildScene() {
  // Los carteles del jardín se dibujan con la tipografía: se espera (como mucho 2,5 s) recién antes del
  // salón; el cielo, el pasto y los árboles no tienen letras y se arman mientras tanto.
  const fonts = Promise.race([
    Promise.all(['700 40px Caveat', '400 40px "Young Serif"', '800 30px Nunito'].map((f) => document.fonts?.load(f))).catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  // Ultra: el paquete horneado en Blender se baja y se enchufa ANTES de armar el jardín (ver src/ultra/ultra.js).
  if (tier.ultra) {
    try {
      const mod = await import('./ultra/ultra.js');
      const loaded = await mod.loadPack();
      if (loaded) {
        ultra = { mod, ...loaded };
        setUltraFlowers(true);
        setUltraCharacters(true);
        setUltraPets(true);
      }
    } catch { /* sin paquete: queda como "Alta" */ }
  }
  // El paquete de Navidad se baja mientras se arma el jardín.
  const xmasKit = NAVIDAD ? loadNavidadKit() : null;
  setXmasHats(NAVIDAD);
  setXmasPets(NAVIDAD);
  // Capas de pelo de cerca: sólo en la compu (cada una repite la malla).
  setPetFur(ultra ? 3 : tierName === 'high' && !coarse ? 2 : 0);
  setTufts(ultra || (tierName === 'high' && !coarse) ? 1 : tierName === 'low' ? 0.55 : 0.75); // pelaje modelado: sin dibujos extra, anda en el celular
  const petKit = loadPetKit();
  setXmasLanterns(NAVIDAD);
  setIceLake(NAVIDAD); // la laguna congelada: el claro queda libre de árboles y flores
  // Papel picado de posada: rojo, verde, blanco, dorado y celeste escarcha.
  if (NAVIDAD) PICADO_COLORS.splice(0, PICADO_COLORS.length, '#d4202f', '#1f8a4c', '#f4efe6', '#e8b33c', '#b3122a', '#2f9d63', '#9fc4e8');
  setFrost(NAVIDAD); // antes de armar: hay colores (juncos) que se eligen al crear
  setupRenderer();
  world = buildWorld(scene, tier, ultra?.kit ?? null);
  if (NAVIDAD) applyWinter(scene, world, NIGHT, tier);
  mark('mundo');
  await fonts;
  mark('tipografias');
  await breathe();
  const beforeHall = new Set(scene.children);
  hall = buildHall(scene, world.colliders, tier, ultra?.kit ?? null);
  const hallRoots = scene.children.filter((c) => !beforeHall.has(c));
  mark('salon');
  if (ultra?.hallLight) ultra.mod.createHallLight(scene, ultra.hallLight, HALL_CENTER, ROOM_R - 0.05);
  await breathe();
  lightField = createLightField(scene, { hd: !!ultra?.kit?.candle_glass });
  lanterns = createLanterns(scene, tier);
  offerFx = createOfferFx(scene, camera);
  if (!reduced) sparkles = createSparkles(scene, tier, renderer.getPixelRatio());
  if (!reduced && ultra) air = createAir(scene, renderer.getPixelRatio());
  cozy = createCozy(scene, tier, world.colliders, world.ground, ultra?.kit ?? null);
  await breathe();
  const beforeAvatars = new Set(scene.children);
  avatars = createAvatars(scene);
  const avatarRoots = scene.children.filter((c) => !beforeAvatars.has(c));
  elevator = createElevator(scene, world.colliders, Math.random, ultra?.kit ?? null);
  // El libro de "La sexta etapa" en el piso 99, frente a la fuente.
  tome3d = createTome(scene, world.colliders, EASEL_POS);
  // Lo que se arma de acá en adelante (tu personaje, los espíritus, los visitantes) no junta nieve.
  const snowRoots = NAVIDAD ? scene.children.filter((c) => !avatarRoots.includes(c)) : [];
  avatars.visible = store.get('huellita.quiet') !== '1';
  controls = createControls(camera, canvas, world.colliders, { reduced });
  // Al aterrizar de un planeo: un puf de brillitos y un pasito.
  controls.onLand(() => {
    const P = controls.player;
    spirits?.sparkle(new THREE.Vector3(P.pos.x, 0.15, P.pos.z), new THREE.Color(1.6, 1.5, 1.9), 22);
    step(world.colliders.up ? 'cloud' : 'grass');
    haptic(8);
  });
  scene.add(controls.marker);
  me = createCharacter({ hue: visitorHue, light: tierName !== 'low', glow: NAVIDAD ? 0.55 : 1.8 });
  scene.add(me.group);
  await petKit;
  spirits = createSpirits(scene, { blocked: controls.blocked, tier });
  await breathe();
  heaven = createHeaven(scene, world, { renderer, bloom: bloomPass, tier });
  skyland = createSkyland({ colliders: world.colliders, frozen: () => NAVIDAD });
  syncHour(true);
  if (NAVIDAD) heaven.setWinter(true);
  if (ultra) {
    // Relieve y brillo en las superficies horneadas, y el cielo como ambiente (antes de precompilar los shaders).
    ultra.mod.applySurfaces(scene, ultra, renderer);
    ultra.mod.applyEnvironment(scene, renderer, ultra);
  }
  if (ultra?.hallLight) setSalonFloorShade(0.3);
  lightSalon(scene);
  if (NAVIDAD) {
    // Nieve sobre todo lo que mira hacia arriba (después de applySurfaces, que cambia materiales) y las piezas de Blender.
    snowCover(snowRoots);
    xmas = createNavidad(scene, { kit: await xmasKit, tier, colliders: world.colliders, ground: world.ground, pixelRatio: renderer.getPixelRatio(), reduced });
    if (xmas.cabinKit) heaven?.setCabins(xmas.cabinKit);
    offerFx.setSnowKick(true);
    setWinter(true);
    // Los otros visitantes también dejan pisadas en la nieve (en el jardín).
    avatars.onSnow = (from, heading) => { if (snowballs && !indoors?.on) { snowballs.throw(from, heading, snowAims(), false); snowSound(false, 0.5); } };
    if (spirits) spirits.pawPrint = xmas.pawPrint;
    avatars.onStep = (x, z, h, side) => { if (!world.colliders.up) xmas.footprint(x, z, h, side); };
  } else xmas = createWilds(scene, { tier, colliders: world.colliders, world, pixelRatio: renderer.getPixelRatio(), reduced });
  if (xmas.ring) $('#call-sleigh').innerHTML = '🦋 <span>Volar</span>';
  setupWinterPlay(); // pasos de cempasúchil y paseos con historia (siempre); bolas de nieve y frío, sólo en Navidad
  bakeGardenLight(insideHall);
  // Bruma en capas sobre el río y a lo lejos (se esconde con el jardín en los pisos del cielo).
  mist = createMist(world.ground, { tier, reduced });
  // Lo que tapan las paredes del salón no se dibuja.
  salonView = createSalonView(scene, [...hallRoots, ...(xmas?.inHall?.children ?? [])]);
  // El sol y la luna proyectan sombras en todos lados (menos en Ahorro).
  onlySeen = createOnlySeen(scene, salonView);
  if (tier.bloom) sunShade = createSunShade(renderer, scene, { tier, light: world.moonLight, coarse });
  spirits.setHand((v) => me.leashHand(v));
  spirits.camera = camera;
  wireSpirits();
  controls.placePlayer(ENTRY_POS, ENTRY_LOOK);
  controls.teleportCamera(INTRO_FROM, INTRO_LOOK);
  controls.onLeaveFocus(() => { if (!sheetEl.hidden) closeSheet(); });

  // En el obituario, deslizar de costado pasa a la huellita de al lado.
  controls.onSwipe((dir) => { if (obit) obitStep(dir); });
  controls.onTap((e) => {
    if (document.body.classList.contains('intro')) return skipIntro();
    if (sleighing || moves?.on) return;
    if (!sheetEl.hidden) { closeSheet(); return; }
    if (train?.riding) { if (cast(e, trainPicks())) train.whistle(); hideHint(); return; }
    if (indoors?.on) { if (indoors.tap((list) => cast(e, list)) === 'spirit') tapSpirit(spirits.companion); hideHint(); return; }
    const hit = cast(e, [...hall.pickables(), ...hall.blockers, ...(world.colliders.up ? (currentFloor() === FLOORS - 1 && xmas?.rideUp ? xmas.upPickables : []) : [...cozy.pickables, ...(xmas?.pickables ?? [])]), ...spirits.pickables, ...elevator.hits, ...(tome3d?.visible ? [tome3d.hit] : []), ...marketPicks(), ...guardPicks(), ...world.walkable]);
    // Tocarte a vos: saltás (en la compu, además, con espacio).
    if (controls.mode === 'follow' && !controls.held && hit?.object.userData.kind !== 'spirit' && !hit?.object.userData.spirit && tappedMe()) { hideHint(); if (controls.jump()) haptic(8); return; }
    // El alebrije que te espera: tocarlo te lleva hasta él y, si ya estás al lado, te sube.
    if (mount?.state === 'wait' && !controls.held && tappedOn(mount.pos, 2.5, 0.6)) {
      hideHint();
      const a = mount.action();
      if (a) a.run(); else controls.walkTo(_v.subVectors(controls.player.pos, mount.pos).setY(0).setLength(2.6).add(mount.pos).clone());
      return;
    }
    // En una meseta del valle del cielo, el piso es la meseta (lo que se dibuja está instanciado: no hay a qué tirarle el rayo).
    if (onMesa() && (!hit || world.walkable.includes(hit.object))) {
      const y = groundY(controls.player.pos.x, controls.player.pos.z, true);
      const q = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
      if (q && q.distanceTo(controls.player.pos) < 60) { controls.walkTo(q); hideHint(); }
      return;
    }
    if (!hit) return;
    // Un reno: sacude la cabeza y suena su cascabel.
    if (hit.object.userData.kind === 'reindeer') { xmas.poke(hit.object); jingle(); haptic(8); return; }
    // Un reno de la manada (afuera del jardín): sacude la cabeza, la manada te espera y te acercás a él.
    const herd = !world.colliders.up && xmas?.wonders?.herd;
    const which = hit.object.userData.kind === 'herd' ? hit.instanceId
      : herd && world.walkable.includes(hit.object) ? herd.under(ndc, camera, 52 / canvas.clientHeight, camera.aspect) : -1;
    if (which >= 0) {
      const q = herd.poke(which);
      jingle(4, 0.6);
      haptic(8);
      const P = controls.player.pos;
      const d = q ? Math.hypot(P.x - q.x, P.z - q.z) : 0;
      // Más allá de la bruma no te mandás a caminar: levantan la cabeza y te esperan.
      if (d > 2.4 && d < 90) controls.walkTo(new THREE.Vector3(q.x + ((P.x - q.x) / d) * 1.5, 0, q.z + ((P.z - q.z) / d) * 1.5));
      hideHint();
      return;
    }
    // Un pingüino del piso 99: se da vuelta, aletea, salta y te habla.
    if (hit.object.userData.kind === 'penguin') { const b = xmas.penguins?.poke(hit.instanceId); penguinChirp(b?.chick); haptic(8); return; }
    // El trineo de los renos: si estás al lado, te subís; si no, caminás hasta él.
    if (hit.object.userData.kind === 'sleigh' && activeRide()) {
      const ride = activeRide();
      if (ride.boardDistance(controls.player.pos) < 3.6) return boardSleigh();
      controls.walkTo(ride.seatWorld(new THREE.Vector3(), 3.2).setY(ride.home.y));
      return;
    }
    // El muñeco de nieve de todos: si estás cerca, le sumás un puñado; si no, caminás hasta él.
    if (hit.object.userData.kind === 'snowman') {
      if (controls.player.pos.distanceTo(xmas.snowman.pos) < 3.2) return addSnow();
      controls.walkTo(xmas.snowman.pos.clone().add(_v.subVectors(controls.player.pos, xmas.snowman.pos).setY(0).setLength(1.6)));
      return;
    }
    // Un muro: caminar hacia él (no abrir lo que haya del otro lado).
    if (hit.object.userData.kind === 'wall') { controls.walkTo(hit.point.clone().setY(0)); hideHint(); return; }
    if (hit.object.userData.kind === 'jar') { clink(); return openJar(); }
    if (hit.object.userData.kind === 'book') return openTome();
    if (hit.object.userData.kind === 'sofa') return sitOnSofa(hit.object.userData.sofa);
    if (hit.object.userData.kind === 'elevator') return callElevator(hit.object.userData.liftIdx);
    if (hit.object.userData.kind === 'spirit') return tapSpirit(spirits.spiritOf(hit.object));
    if (hit.object.userData.kind === 'ball') {
      if (controls.player.pos.distanceTo(spirits.ball.pos.clone().setY(0)) < 4) return throwBall();
      controls.walkTo(spirits.ball.pos.clone().setY(0));
      return;
    }
    // Fausto: su foto abre su huellita (de lejos, vas hasta la ofrenda); tocarlo a él te lleva hasta su mano y lo acariciás.
    if (hit.object.userData.kind === 'guardian') {
      const m = faustoOf();
      if (m && hit.distance < 16) return visitHere(m, glade.photo);
      const [x, z] = fromGlade(ALTAR.x, ALTAR.z + 4);
      controls.walkTo(new THREE.Vector3(x, 0, z));
      hideHint();
      return;
    }
    if (hit.object.userData.kind === 'guardian-body') { guardian?.tap(); hideHint(); return; }
    // Un lugar libre de una vitrina: sumar a tu mascota (en ese pasillo, si era el cuadro de su boca).
    if (hit.object.userData.kind === 'add') return addFromCell(hit.object.userData.corridor);
    // Un cuadrito de la decoración que todavía no tiene a nadie (mientras carga la lista).
    if (hit.object.userData.kind === 'decor') { controls.walkTo(hit.point.clone().setY(0)); return; }
    const key = slotKeyFromHit(hit.object);
    if (key === 'featured') return hall.featured ? visit(hall.featured) : visitWelcome();
    if (typeof key === 'string' && key.startsWith('spot:')) {
      // Vitrinas, cuadros de los pasillos y atriles: el obituario se abre ahí mismo, frente al cuadrito.
      const m = memorials.find((x) => x.id === key.slice(5));
      return m && visitHere(m, hit.object);
    }
    if (key !== null) {
      const m = hall.slots[key].memorial;
      if (m) visit(m);
      else openAdd(hall.floor * SLOTS_PER_FLOOR + key);
      return;
    }
    controls.walkTo(hit.point);
    hideHint();
  });
  controls.onHover((e) => {
    if (indoors?.on) return;
    const hit = cast(e, [...hall.pickables(), ...hall.blockers, ...(world.colliders.up ? (currentFloor() === FLOORS - 1 && xmas?.rideUp ? xmas.upPickables : []) : [...cozy.pickables, ...(xmas?.pickables ?? [])]), ...spirits.pickables, ...elevator.hits, ...(tome3d?.visible ? [tome3d.hit] : []), ...marketPicks()]);
    const key = hit && hit.distance < 16 ? slotKeyFromHit(hit.object) : null;
    hall.setHover(key);
    canvas.style.cursor = hit && hit.distance < 16 && (key !== null || (hit.object.userData.kind && hit.object.userData.kind !== 'wall')) ? 'pointer' : '';
  });
  controls.onMove(hideHint);
  moves = createMoves({ controls, camera, colliders: world.colliders, spirits, getMe: () => me, haptic, reduced, tween });
  setupJump();
  setupGestures();
  indoors = createIndoors({
    scene, camera, renderer, world, controls, spirits, getMe: () => me, getXmas: () => xmas, toast, haptic, sit: sitOnSofa, wait: later, reduced, moves,
    // La foto del hogar: con quien paseás; si no, la tuya; si no, Luca.
    photoFor: () => {
      const m = (walking && memorials.find((x) => x.id === walking.id)) || memorials.find((x) => isMine(x)) || memorials.find((x) => x.featured) || memorials[0];
      return m ? { name: m.name, texture: hall.petTexture(m) } : null;
    },
  });
  $('#home-exit').onclick = () => indoors.leave();
  if (new URLSearchParams(location.search).has('debug')) window.__huellita = { controls, get gestures() { return gestures; }, get market() { return market; }, get termas() { return termas; }, get soak() { return soak; }, get marketKit() { return marketKit; }, get guardian() { return guardian; }, visit: (id) => visit(memorials.find((m) => m.id === id)), get giant() { return giant; }, get glade() { return glade; }, goFausto: () => goFausto(), goMarket, goHouses, get train() { return train; }, get trainKit() { return trainKit; }, goTrain, get lightField() { return lightField; }, get salonView() { return salonView; }, get onlySeen() { return onlySeen; }, get firstSteps() { return firstSteps; }, get mount() { return mount; }, get sky() { return sky; }, get mirror() { return mirror; }, get moves() { return moves; }, get butterflies() { return butterflies; }, get jumpFx() { return jumpFx; }, get heaven() { return heaven; }, get sunShade() { return sunShade; }, camera, scene, renderer, get aoPass() { return aoPass; }, THREE, get xmas() { return xmas; }, boardSleigh: () => boardSleigh(), get wings() { return wings; }, boardWings, regions: (x, z, R) => regionsNear(x, z, R), eve: () => { eveTest = true; eveAt = -1e9; }, lanterns, get sleighing() { return sleighing; }, spirits, get offerFx() { return offerFx; }, elevator, get indoors() { return indoors; }, get me() { return me; }, get cold() { return cold; }, get snowballs() { return snowballs; }, throwSnow: () => throwSnow(), findNow: () => { findT = 0; }, get stories() { return stories; }, beginStory: (id) => beginStory(id), invite: () => { inviteT = 0; inviteIn = 0; }, get world() { return world; }, hall, qualityMonitor, adaptive, get quality() { return activeTierName; }, startWalk: (id) => startWalk(memorials.find((m) => m.id === id)),
    goFloor: (f) => goFloor(f, true, true),
    gardenLight: setGardenLight,
    ogCard: async (id) => { const m = memorials.find((x) => x.id === id); return (await drawOgCard(m, photoSrc(m))).toDataURL('image/jpeg', 0.88); } };

  const clock = new THREE.Clock();
  let riverT = 0;
  let snowSyncT = 0;
  let kickT = 0;

  let moodT = 0;
  let greetT = 3;
  let actT = 0;
  let calmT = 0;
  let hudAway = false;
  let firstFrame = false;
  setupStick();
  setupFirstSteps();
  mark('armado');
  // Compilar los shaders antes de dibujar el primer cuadro. Con KHR_parallel_shader_compile el navegador los
  // compila todos a la vez sin frenar la página (mientras, llegan la lista y las fotos); si el primer cuadro
  // se dibujaba antes, cada shader a la vista se compilaba de a uno, con la página congelada.
  // Primero lo que se ve en la entrada; lo demás (el trineo del cielo, los pisos de arriba, lo que está escondido o a tus
  // espaldas), mientras mirás la entrada: es un tercio de los shaders que antes había que esperar.
  const [inView, offView] = splitByView(scene);
  const compiling = Promise.all([precompile(inView, scene), precompilePasses(), sunShade?.warm()]);
  await warmTextures(inView);
  mark('texturas');
  try { await compiling; } catch { /* algunos navegadores no lo soportan */ }
  mark('shaders');
  compileLater(offView).catch(() => {});
  if (bootFailed) throw new Error('arranque cancelado');
  renderer.setAnimationLoop(() => {
    if (graphicsLost) return;
    frameStart();
    const frameDt = clock.getDelta();
    const dt = Math.min(frameDt, 0.1);
    const t = clock.elapsedTime;
    uTime.value = t;
    tome3d?.update(t);
    trainTick(dt, t);
    marketTick(dt, t);
    guardTick(dt, t);
    termasTick(dt, t);
    controls.update(dt);
    if (!entered && !introDone) waitingShot(t);
    world.clouds.update(dt);
    // Lo que queda entre la cámara y tu personaje se cala para no taparlo (scene/peek.js).
    updatePeek(renderer, camera, peekAt.copy(controls.player.pos).setY(controls.player.pos.y + 0.75), controls.mode === 'follow' && !controls.flying);
    const P = controls.player;
    const ride = sleighing ? sleighRide : activeRide();
    if (ride) {
      const inp = sleighing ? controls.input() : undefined;
      if (sleighing) { sleighKeys(inp); if (sleighTurbo) inp.boost = true; }
      ride.update(dt, t, inp);
      if (sleighing) {
        if (ride.mode === 'crash') P.pos.copy(ride.thrown.pos);
        else ride.seatWorld(P.pos);
        P.heading = ride.yaw;
        P.speed = 0;
        P.moving = false;
        ride.camera(camera, dt);
        // De la toma de la subida a la del vuelo, sin corte.
        if (rideFrom) {
          rideFrom.t += dt / 1.5;
          const k = Math.min(1, rideFrom.t);
          const e = k * k * (3 - 2 * k);
          // Va rodeando el trineo (en línea recta lo atravesaba) y sin perderlo de vista.
          const S = ride.seatWorld(_v);
          const x = camera.position.x - S.x;
          const z = camera.position.z - S.z;
          const a1 = Math.atan2(x, z);
          const a = a1 + Math.atan2(Math.sin(rideFrom.a - a1), Math.cos(rideFrom.a - a1)) * (1 - e);
          const r = THREE.MathUtils.lerp(rideFrom.r, Math.hypot(x, z), e);
          const y = THREE.MathUtils.lerp(rideFrom.y, camera.position.y - S.y, e);
          rideQ.copy(camera.quaternion);
          camera.position.set(S.x + Math.sin(a) * r, S.y + y, S.z + Math.cos(a) * r);
          camera.lookAt(S.x, S.y + 0.5, S.z);
          camera.quaternion.slerp(rideQ, THREE.MathUtils.smoothstep(k, 0.45, 1));
          if (k >= 1) rideFrom = null;
        }
        if (ride.flying) sleighHud(dt);
        sleighFog(ride);
      }
    }
    // En los pisos del cielo se ve correr el viento (las cintas de wings.js).
    ringTick(dt, t);
    if (ribbons) ribbons.update(dt, world.colliders.up && heaven.k > 0.17 && !reduced ? (sleighing ? 1 : 0.55) : sleighing && sleighRide?.wings && !reduced ? 0.6 : 0);
    if (!world.colliders.up) { world.updateOpen?.(P.pos.x, P.pos.z); world.meadow.update(camera); }
    // El pasto se abre bajo tus pies y los de tu mascota.
    uFeet.value[0].set(P.pos.x, P.pos.z, sleighing || controls.gliding ? 0 : 1);
    { const c = spirits.companion; if (c) uFeet.value[1].set(c.pos.x, c.pos.z, c.fade * 0.85); else uFeet.value[1].z = 0; }
    { const r = world.colliders.up && xmas?.rideUp; if (r && r.mode === 'parked' && !r.wings) uFeet.value[2].set(r.rig.position.x, r.rig.position.z, 0.9); else uFeet.value[2].z = 0; }
    gestures?.press(uFeet.value); // estirado en el pasto, se aplasta todo a lo largo
    // La ventisca: se oye, zarandea al trineo y te da ganas de meterte en una casita.
    if (xmas) {
      const st = indoors?.on || world.colliders.up ? 0 : xmas.storm;
      if (xmas.ride) xmas.ride.gust = st;
      if (!sleighing && Math.abs(st - stormHeard) > 0.04) { stormHeard = st; setFlightWind(st * 0.8); }
      if (st > 0.4 && !stormSaid && introDone && !sleighing && !insideHall(P.pos.x, P.pos.z)) { stormSaid = true; toast('🌬️ Se levantó una ventisca. En las casitas del pueblito está el fuego prendido: acercate a una puerta y entrá.', null, true); }
    }
    me.group.position.copy(P.pos);
    me.group.rotation.y = P.heading;
    mountTick(dt, t);
    firstSteps?.update(dt, t);
    if (mount?.ridden) mount.seatWorld(me.group.position);
    soak?.update(dt, me.group);
    gestures?.update(dt);
    if (sleighing && sleighRide) me.group.quaternion.copy(sleighRide.mode === 'crash' ? sleighRide.thrown.quat : sleighRide.seatQuat);
    me.leashing = !!(walking && spirits.leash.on);
    const skating = controls.skating;
    if (me.mug && !me.sitting && !me.cup && !me.carrying) me.holdMug(null);
    me.update(dt, { speed: mount?.ridden ? 0 : P.speed, turn: mount?.ridden ? 0 : P.turn, skating: !!skating, leap: mount?.ridden ? NO_LEAP : controls.leap, gliding: controls.gliding || (sleighing && sleighRide?.wings) || (skating && controls.spinning) });
    if (skating && xmas?.lake) skateTick(dt, P);
    else skateMarkD = 0;
    // Planeando: una estela de viento detrás tuyo.
    if (controls.gliding && !reduced) {
      glideFx -= dt;
      if (glideFx < 0) {
        glideFx = 0.07;
        _v.set(P.pos.x - Math.sin(P.heading) * 0.5, P.pos.y + 1.0, P.pos.z - Math.cos(P.heading) * 0.5);
        spirits.sparkle(_v, new THREE.Color(1.3, 1.5, 1.9), 3);
      }
    }
    spirits.setPlayer(P.pos, P.heading, P.moving, dt);
    spirits.update(dt, camera.position);
    // Botón de acción según lo que haya cerca, y la interfaz que se desvanece al caminar o mientras
    // vuela la cámara (vuelve medio segundo después de frenar).
    stillFor = P.moving ? 0 : stillFor + dt;
    actT -= dt;
    if (actT < 0) {
      actT = 0.3;
      updateAction();
      const retBtn = $('#return-hall');
      if (retBtn) {
        const distHall = Math.round(Math.hypot(P.pos.x - HALL_CENTER.x, P.pos.z - HALL_CENTER.z));
        const farOut = (!world.colliders.up || onMesa()) && Math.hypot(P.pos.x, P.pos.z) > 62;
        retBtn.hidden = !farOut;
        // Lejos y sin el trineo: lo llamás y baja del cielo al lado tuyo.
        const R0 = activeRide();
        $('#call-sleigh').hidden = xmas?.ring ? !(farOut && canFlyOut() && !stories?.on) : !(farOut && R0?.comeTo && !R0.upper && !sleighing && R0.mode === 'parked' && R0.boardDistance(P.pos) > 24 && !indoors?.on);
        if (farOut && $('#return-dist')) $('#return-dist').textContent = `${distHall} m`;
      }
    }
    const busy = introDone && (P.moving || controls.sticking || controls.flying);
    calmT = busy ? 0.6 : calmT - dt;
    if ((calmT > 0) !== hudAway) { hudAway = calmT > 0; document.body.classList.toggle('moving', hudAway); }
    heaven.follow(camera.position);
    heaven.update(dt, t);
    hourT -= dt;
    if (hourT < 0) { hourT = 20; syncHour(); }
    // De día (y en los pisos del cielo), los bordes de la pantalla no se oscurecen casi nada: ensuciaban el cielo.
    { const lit = Math.max(DAY_U.uDay.value, Math.min(1, heaven.k * 1.4)); const v = (0.45 - 0.33 * lit).toFixed(2); if (v !== vigNow) document.documentElement.style.setProperty('--vig', (vigNow = v)); if (gradePass) gradePass.uniforms.vignette.value = 0.3 - 0.2 * lit; }
    indoors?.update(dt, t);
    mist?.update(world.fog);
    hall.animate(t);
    lanterns.update(dt, t);
    offerFx.update(dt);
    playTick(dt, P);
    faceTick(dt, P);
    petals?.update(t);
    jumpFx?.update(dt);
    butterflyTick(dt, t, P);
    storyTick(dt, t, P);
    // Pasos que suenan según el piso: piedra en el camino y el salón, madera en el puente, pasto o nube.
    if (P.moving && P.speed > 0.4 && introDone && !controls.leap.on) {
      stepT -= dt * P.speed / (mount?.ridden ? 1.4 + P.speed * 0.13 : P.speed > 4.6 ? 1.05 : 0.62); // corriendo, la zancada es más larga
      if (stepT < 0) {
        stepT = 1;
        const x = P.pos.x;
        const z = P.pos.z;
        const surf = surfaceAt(x, z);
        const wet = surf === 'water';
        if (wet) spirits?.splash(x, z, Math.min(1.25, Math.max(0.6, P.speed / 2.2)));
        if (surf === 'mirror') { sky.ripple(x, z, 1); petalNote(1.3); } else if (surf !== 'ice') step(surf);
        if (surf === 'snow' && !mount?.ridden) xmas?.footprint(x, z, P.heading);
        if (surf !== 'ice' && surf !== 'water' && surf !== 'mirror' && !mount?.ridden) petalStep(P);
        if (P.speed > 4.8 && surf !== 'ice' && surf !== 'mirror' && !reduced) jumpFx?.run(P.pos, fxSurface(surf), P.heading);
      }
    }
    // Si otro visitante pasa cerca, se saludan.
    greetT -= dt;
    if (greetT < 0) {
      greetT = 1;
      if (introDone && !P.moving && avatars.greetNear(P.pos) && !me.busy) me.wave();
    }
    // La música cambia con el lugar: jardín, salón o cielo.
    moodT -= dt;
    if (moodT < 0) {
      moodT = 1;
      setDaylight(indoors?.on || world.colliders.up ? 0.3 : heaven.day);
      setMood(heaven.k > 0.4 ? 'sky' : indoors?.on || insideHall(P.pos.x, P.pos.z) ? 'hall' : market && !sleighing && inMarket(P.pos.x, P.pos.z, 5) ? 'market' : 'garden');
    }
    // Al caminar se levantan pétalos de cempasúchil de los pies (en el jardín y el salón).
    if (P.moving && !world.colliders.up && !reduced && !controls.leap.on) {
      kickT -= dt * Math.min(2, P.speed / 2);
      if (kickT < 0) { kickT = 0.28; offerFx.kick(P.pos); }
    }
    sparkles?.update(camera.position);
    air?.update(camera.position);
    if (xmas && !world.colliders.up) updateJourney(dt, t);
    xmas?.update(dt, t, camera.position, P.pos, inCorridor(P.pos.x, P.pos.z) || document.body.classList.contains('riding'), world.colliders.up, camera.getWorldDirection(xmasDir));
    // El muñeco de nieve de todos: cómo va (cada 30 s si estás cerca, cada 2 min si no; nada con la pestaña oculta).
    if (xmas?.snowman && api) {
      snowSyncT -= dt;
      if (snowSyncT < 0) {
        const near = !world.colliders.up && P.pos.distanceTo(xmas.snowman.pos) < 25;
        snowSyncT = near ? 30 : 120;
        if (!document.hidden) api.snowman?.().then((r) => { if (r.n > xmas.snowman.n) xmas.snowman.set(r.n, near); }).catch(() => {});
      }
    }
    // El murmullo del río sube al acercarte (en los pisos de arriba no hay río).
    riverT -= dt;
    if (riverT < 0) {
      riverT = 0.3;
      const d = Math.abs(P.pos.z - creekZ(P.pos.x)) - CREEK_HALF;
      const th = termas?.root.visible ? Math.hypot(P.pos.x - termas.at.x, P.pos.z - termas.at.z) - 20 : 99; // el agua que baja por las termas
      setRiver(world.colliders.up ? 0 : Math.max(0, 1 - d / 16, 0.85 - Math.max(0, th) / 24) ** 1.6);
      // El fuego de la fogata crepita al acercarte.
      if (xmas?.fire && !indoors?.on) setFire(world.colliders.up ? 0 : Math.max(0, 1 - P.pos.distanceTo(xmas.fire.center) / 12) ** 1.5);
    }
    // Tus pasos sobre el puente (o cerca del agua) y tu mascota encienden el plancton del río.
    if (!world.colliders.up) {
      const near = (p) => Math.abs(p.z - creekZ(p.x)) < CREEK_HALF + 1.2;
      const c = spirits?.companion;
      cozy.setRiverMovers([
        near(P.pos) ? { x: P.pos.x, z: P.pos.z, w: P.moving ? 1 : 0.45, wet: !controls.leap.h && wadeDepth(P.pos.x, P.pos.z) > 0.06 } : null,
        c && c.fade > 0.5 && near(c.pos) ? { x: c.pos.x, z: c.pos.z, w: 0.8, wet: wadeDepth(c.pos.x, c.pos.z) > 0.06 } : null,
      ]);
    }
    cozy.animate(t, dt);
    elevator.animate(t, dt);
    avatars.animate(dt, t);
    salonView?.update(camera);
    // Las posiciones se calculan una sola vez por cuadro (las sombras y los pases de la imagen las comparten).
    scene.updateMatrixWorld();
    lightField?.update(camera);
    scene.matrixWorldAutoUpdate = false;
    try {
      if (indoors?.on) sunShade?.off();
      else sunShade?.update(dt, P.pos, camera);
      onlySeen?.begin(camera);
      if (composer) composer.render(dt);
      else renderer.render(scene, camera);
    } finally { onlySeen?.end(); scene.matrixWorldAutoUpdate = true; }
    if (!firstFrame) { firstFrame = true; mark('primer-cuadro'); }
    // Modo foto: leer el cuadro recién dibujado (antes de que el navegador lo borre).
    if (captureNext) {
      const cb = captureNext;
      captureNext = null;
      try { cb(renderer.domElement.toDataURL('image/jpeg', 0.92)); } catch { cb(null); }
    }
    // Medir sólo el jardín en uso: la preparación, la intro, menús y viajes no califican al equipo.
    const measuring = !skipPerformanceFrame && introDone && !document.hidden && !controls.flying && !document.body.classList.contains('riding') && sheetEl.hidden && !document.querySelector('dialog[open]');
    // La resolución, en cambio, se ajusta siempre (es barata y reversible): si no, la intro de 22 s, los
    // vuelos de cámara y el obituario iban a resolución completa aunque el celular no diera abasto.
    // Sólo se ignoran los cuadros sueltos muy largos (una pausa, compilar algo) para no bajar por un tirón.
    adaptive.tick(frameDt, { active: !skipPerformanceFrame && !document.hidden && frameDt < 0.5 });
    skipPerformanceFrame = false;
    qualityMonitor.tick(frameDt, { active: measuring, atMinimum: adaptive.atMinimum });
    if (perfOn) perfTick(frameDt);
  });
}

// ---------- datos ----------
let api;
let memorials = [];
let seq = 0;

function hiddenSet(kind) {
  try {
    const raw = JSON.parse(store.get('huellita.hidden') || '{}');
    return new Set(Array.isArray(raw[kind]) ? raw[kind] : []);
  } catch {
    return new Set();
  }
}
function hideItem(kind, id) {
  try {
    const raw = JSON.parse(store.get('huellita.hidden') || '{}');
    const set = new Set(Array.isArray(raw[kind]) ? raw[kind] : []);
    set.add(id);
    raw[kind] = [...set];
    store.set('huellita.hidden', JSON.stringify(raw));
  } catch { /* sin storage */ }
}

// `pending`: la lista ya pedida al arrancar (mientras se armaba el jardín).
async function refresh(pending = null) {
  const r = await (pending || api.list());
  lastFull = Date.now();
  const hid = hiddenSet('m');
  // Las destacadas, primero y en el orden de seed.js: así «la destacada» es siempre Luca.
  memorials = [...FEATURED.map((f) => r.memorials.find((m) => m.id === f.id)).filter(Boolean), ...r.memorials.filter((m) => !m.featured && !hid.has(m.id))];
  if (walking) {
    const w = memorials.find((m) => m.id === walking.id);
    if (!w) stopWalk();
    else if (w.name !== walking.name || JSON.stringify(w.look) !== JSON.stringify(walking.look) || w.species !== walking.species) {
      // Cambió cómo es (lo editaron): su espíritu vuelve a aparecer con el aspecto nuevo.
      walking = w;
      spirits?.walk(w, null);
      $('#walk-name').textContent = w.name;
      $('#walk-photo').src = photoSrc(w);
    } else walking = w;
  }
  hall?.render(memorials);
  dressTree();
  spirits?.setPack(memorials, walking?.id, currentFloor());
  renderStats(r.stats);
  renderBirthdays();
  renderFloors();
  updateTodayBadge();
  api.altar().then(({ ids }) => hall?.setAltar(ids.map((id) => memorials.find((m) => m.id === id)).filter(Boolean))).catch(() => {});
  return r;
}

// Las fotos de las huellitas, colgadas en el árbol de Navidad (scene/ornaments.js): Luca, las tuyas y las demás, que
// rotan cada día para que todas pasen por el árbol. Con la carga ya terminada, para no demorar la entrada.
let treeT = 0;
function dressTree() {
  if (!xmas?.ornaments) return;
  clearTimeout(treeT);
  treeT = setTimeout(() => { xmas.ornaments.set(treeList(), hall.petTexture); dressTrain(); dressMarket(); }, introDone ? 0 : 5000);
}
function treeList() {
  const day = Math.floor(Date.now() / 86400000);
  const turn = (m) => { let h = day; for (const ch of m.id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0; return h; };
  const rank = (m) => (m.featured ? 0 : isMine(m) ? 1 : 2);
  return memorials.filter((m) => m.photo).sort((a, b) => rank(a) - rank(b) || (a.featured ? 0 : turn(a) - turn(b)));
}

function renderStats(s) {
  const txt = `${s.memorials.toLocaleString('es-AR')} ${s.memorials === 1 ? 'huellita' : 'huellitas'} · ${s.candles.toLocaleString('es-AR')} ${s.candles === 1 ? 'vela encendida' : 'velas encendidas'}`;
  $('#stats').textContent = txt;
  $('#menu-foot').textContent = `${txt}${api.mode === 'local' ? ' · Modo demo: lo que sumes queda en este navegador.' : ''}`;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmtDay = (mmdd) => {
  const [m, d] = mmdd.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]}`;
};
const todayMMDD = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const isBirthday = (m) => m.birthday === todayMMDD();

function renderBirthdays() {
  const list = memorials.filter(isBirthday);
  const el = $('#bday');
  el.hidden = !list.length;
  if (!list.length) return;
  el.textContent = list.length === 1 ? `🎂 Hoy es el cumpleaños de ${list[0].name}` : `🎂 Hoy cumplen ${list[0].name} y ${list.length - 1} más`;
  el.onclick = () => (list.length === 1 ? visit(list[0]) : openList('birthday'));
}

const floorOf = (m) => (m.slot < 0 ? -1 : Math.floor(m.slot / SLOTS_PER_FLOOR));
const currentFloor = () => hall?.floor ?? 0;

// Los 99 pisos, todos abiertos: del jardín (1) al cielo (99). Cada botón se tiñe del cielo de su piso.
const floorSky = (f) => {
  const k = f / (FLOORS - 1);
  const a = k < 0.45 ? [52 + (143 - 52) * (k / 0.45), 25 + (134 - 25) * (k / 0.45), 94 + (214 - 94) * (k / 0.45)]
    : [143 + (134 - 143) * ((k - 0.45) / 0.55), 134 + (195 - 134) * ((k - 0.45) / 0.55), 214 + (242 - 214) * ((k - 0.45) / 0.55)];
  return `rgb(${a.map(Math.round).join(',')})`;
};
// El cielo de los pisos altos se arma recién cuando alguien va a subir (heaven.js): mientras elige el piso,
// con la cámara quieta, y sus shaders se compilan en paralelo para que el viaje no dé tirones.
let upPrepared = false;
function prepareUp() {
  if (upPrepared || !heaven || !renderer) return;
  upPrepared = true;
  const group = heaven.prepare();
  precompile(group, scene).catch(() => {});
  ensureWings();
}

// Que se vea el piso donde estás (la lista va del 99 al 1: sin esto, en el piso 1 había que bajar todo).
// Sólo mueve la lista (scrollIntoView podía desplazar la página entera y correr los toques).
// El atajo de la botonera: desde el jardín, al cielo; desde cualquier otro piso, de vuelta al jardín.
$('#floor-top').onclick = () => { $('#floors').close(); rideTo(currentFloor() > 0 ? 0 : FLOORS - 1); };
function showFloorsDialog() {
  $('#floors').showModal();
  setTimeout(prepareUp, 60);
  // Que se vea el piso donde estás, en el medio (lo que se desliza es la lista o, con el celular acostado, la hoja).
  const list = $('#floor-list');
  const on = list.querySelector('button.on');
  if (!on) return;
  const box = list.scrollHeight > list.clientHeight + 2 && getComputedStyle(list).overflowY !== 'visible' ? list : list.parentElement;
  const lr = box.getBoundingClientRect();
  const br = on.getBoundingClientRect();
  box.scrollTop += br.top - lr.top - (box.clientHeight - br.height) / 2;
}
function renderFloors() {
  const counts = new Array(FLOORS).fill(0);
  for (const m of memorials) { const f = floorOf(m); if (f >= 0 && f < FLOORS) counts[f]++; }
  const list = $('#floor-list');
  list.innerHTML = '';
  for (let f = FLOORS - 1; f >= 0; f--) {
    const n = counts[f];
    const b = document.createElement('button');
    b.className = `${f === currentFloor() ? 'on' : ''} ${n ? 'has' : ''}`;
    b.style.setProperty('--sky', floorSky(f));
    b.innerHTML = `<b>${f + 1}</b><span class="fn"></span>${n ? `<small>${n} 🐾</small>` : ''}`;
    b.querySelector('.fn').textContent = floorName(f);
    b.title = `Piso ${f + 1} · ${floorName(f)}${n ? ` · ${n} ${n === 1 ? 'huellita' : 'huellitas'}` : ''}`;
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      $('#floors').close();
      if (f === currentFloor()) return;
      rideTo(f);
    };
    list.append(b);
  }
  const below = currentFloor() > 0;
  $('#floor-top').innerHTML = below
    ? '<b>🏡</b><span><strong>Bajar al jardín</strong><small>Piso 1: la ofrenda, el árbol y el mundo de afuera.</small></span>'
    : '<b>🦋</b><span><strong>Piso 99, arriba de las nubes</strong><small>Alas de mariposa para volar por el valle, y el libro de la sexta etapa.</small></span>';
  $$('.floor-num').forEach((el) => { el.textContent = currentFloor() + 1; });
  const here = $('#floor-here');
  if (here) here.textContent = `Estás en el piso ${currentFloor() + 1} · ${floorName(currentFloor())}`;

  elevator?.setFloor(currentFloor());
}

// ---------- el ascensor, como uno de verdad ----------
// Está en la pared del salón, entre dos pasillos. Llamarlo: tu personaje camina hasta la puerta,
// suena la campanita y se abren las puertas metálicas (adentro, la cabina iluminada). Entra caminando,
// se da vuelta y la cámara entra con vos: queda al fondo de la cabina, detrás tuyo, mirando las
// puertas, y aparece la botonera. Al elegir el piso se cierran las puertas, el indicador cuenta los
// pisos, hay un sacudón al arrancar y al frenar, un velo de nubes tapa el cambio de piso, campanita,
// se abren las puertas en el piso nuevo y salís caminando. Si cerrás la botonera sin elegir, salís.
let riding = false; // la escena del ascensor está en curso
let insideLift = false; // tu personaje está adentro de la cabina, con la botonera abierta
const tween = (dur, fn) => new Promise((res) => {
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
    fn(k);
    if (k < 1) requestAnimationFrame(step); else res();
  };
  requestAnimationFrame(step);
});
const easeIO = (k) => (k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) * (-2 * k + 2)) / 2);
const easeOut = (k) => 1 - (1 - k) * (1 - k) * (1 - k);
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Camina en línea recta (la escena maneja al personaje: sin choques ni palanca).
async function scriptedWalk(to, dur, yTo = null) {
  const P = controls.player;
  const from = P.pos.clone();
  const y0 = P.pos.y;
  const y1 = yTo ?? y0;
  P.heading = Math.atan2(to.x - from.x, to.z - from.z);
  await tween(dur, (k) => {
    P.pos.set(from.x + (to.x - from.x) * k, y0 + (y1 - y0) * Math.min(1, k * 1.6), from.z + (to.z - from.z) * k);
    P.speed = k < 1 ? 1.45 : 0;
    P.moving = k < 1;
  });
  P.speed = 0;
  P.moving = false;
}
async function scriptedTurn(heading, dur = 0.5) {
  const P = controls.player;
  const h0 = P.heading;
  const h1 = angleTo(h0, heading);
  await tween(dur, (k) => {
    const prev = P.heading;
    P.heading = h0 + (h1 - h0) * easeIO(k);
    P.turn = (P.heading - prev) * 30;
  });
  P.turn = 0;
}
// Espera a que tu personaje llegue caminando (con la cámara de siempre); si algo lo traba, lo acerca.
function walkUntil(point, maxS = 6) {
  return new Promise((res) => {
    controls.walkTo(point);
    const t0 = performance.now();
    const check = () => {
      const P = controls.player;
      const d = Math.hypot(P.pos.x - point.x, P.pos.z - point.z);
      if (d < 0.35 || performance.now() - t0 > maxS * 1000 || !controls.player) return res(d);
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}
// El velo de nubes que tapa el cambio de piso.
function cloudVeil(on, dur = 0.5) {
  const el = $('#lift-veil');
  el.hidden = false;
  el.style.transitionDuration = `${dur}s`;
  requestAnimationFrame(() => { el.classList.toggle('on', on); });
  return later(dur * 1000 + 30).then(() => { if (!on) el.hidden = true; });
}
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
let liftDrop = 0; // cuánto baja la mirada de la cámara de la cabina (con la botonera abierta)
// La cámara dentro de la cabina; `shake` es el sacudón del viaje.
function liftCam(drop = liftDrop, shake = 0) {
  elevator.insideShot(camPos, camLook, drop);
  if (shake) {
    camPos.x += (Math.random() - 0.5) * shake;
    camPos.y += (Math.random() - 0.5) * shake;
  }
  controls.teleportCamera(camPos, camLook);
}
function liftBegin() {
  riding = true;
  closeSheet();
  closeModals();
  hideHint();
  $('#emote-tray').hidden = true;
  document.body.classList.add('riding');
  controls.held = true;
  controls.enabled = false;
}
function liftEnd() {
  controls.held = false;
  controls.enabled = true;
  document.body.classList.remove('riding');
  elevator.setInside(false);
  if (me) me.close = false;
  riding = false;
  insideLift = false;
}

async function callElevator(liftIdx = null) {
  if (!controls || !elevator || riding) return;
  if (typeof liftIdx === 'number') elevator.useIndex(liftIdx);
  else elevator.useNearest(controls.player.pos);
  if (reduced) { renderFloors(); showFloorsDialog(); return; }
  liftBegin();
  const P = controls.player;
  const door = elevator.doorPoint(1.1);
  // Lejos (desde el menú): aparece en el salón, cerca del ascensor más próximo, mirándolo.
  if (Math.hypot(P.pos.x - door.x, P.pos.z - door.z) > 11) {
    teleportPlayer(elevator.doorPoint(4.2), door);
    controls.snapFollow();
  }
  controls.held = false;
  await walkUntil(door, 6);
  controls.held = true;
  await scriptedWalk(door, 0.35);
  await scriptedTurn(elevator.outHeading + Math.PI, 0.35);
  // Campanita, se prende el botón y se abren las puertas; la cámara se pone de costado para verte entrar.
  ding();
  haptic(8);
  elevator.shot(camPos, camLook, 0.6);
  controls.flyTo(camPos, camLook, null, { duration: 1.0 });
  await later(450);
  elevator.setOpen(true);
  liftDoors();
  await later(850);
  // Entra (cruza el umbral) y se da vuelta hacia las puertas.
  elevator.setInside(true);
  await scriptedWalk(elevator.doorPoint(-0.15), 0.5);
  await scriptedWalk(elevator.cabPoint(0.45, -0.1), 0.6);
  await scriptedTurn(elevator.outHeading, 0.55);
  me.close = true;
  // La cámara entra con vos (por el medio de la puerta) y se queda al fondo de la cabina.
  elevator.insideShot(camPos, camLook, 0);
  controls.flyTo(camPos, camLook, null, { duration: 1.0, path: [elevator.doorPoint(0.9).setY(1.95), elevator.doorPoint(-0.3).setY(2.0)] });
  await later(1050);
  // La botonera tapa la mitad de abajo: la puerta y el indicador, arriba en la pantalla.
  await tween(0.5, (k) => liftCam(easeIO(k) * 0.38));
  liftDrop = 0.38;
  insideLift = true;
  renderFloors();
  showFloorsDialog();
}

// Salir caminando de la cabina (al llegar, o si no elegiste piso).
async function leaveLift(fromPanel = false) {
  if (fromPanel) await tween(0.45, (k) => liftCam((1 - easeIO(k)) * liftDrop));
  liftDrop = 0;
  if (elevator.open < 0.5) {
    elevator.setOpen(true);
    liftDoors();
    await later(700);
  }
  me.close = false;
  await scriptedWalk(elevator.doorPoint(-0.1), 0.6);
  elevator.setInside(false);
  await scriptedWalk(elevator.doorPoint(1.9), 0.65);
  // Gira hacia el salón antes de que la cámara lo siga (detrás suyo está la pared del ascensor).
  await scriptedTurn(elevator.outHeading + (elevator.exitTurn ?? 1.15), 0.45);
  controls.placePlayer(controls.player.pos, null);
  controls.follow({ duration: 1.1, path: [elevator.doorPoint(0.6).setY(2.0)] });
  await later(650);
  elevator.setOpen(false);
  liftDoors(true);
  liftEnd();
}

async function rideTo(f) {
  if (!controls || !elevator) return;
  if (reduced || !insideLift) { goFloor(f); return; }
  insideLift = false;
  const from = currentFloor();
  const up = f > from;
  const count = (k) => {
    const n = Math.round(from + (f - from) * k);
    if (n !== count.last) { count.last = n; elevator.showFloor(n + 1, up ? 1 : -1); tick(); }
  };
  count.last = from;
  // Se cierran las puertas (la cámara vuelve a mirar derecho las puertas).
  const d0 = liftDrop;
  tween(0.6, (k) => liftCam((1 - easeIO(k)) * d0));
  liftDrop = 0;
  elevator.setOpen(false);
  liftDoors(true);
  haptic(10);
  await later(1000);
  liftHum(4.8);
  // Arranca con un sacudón y cuenta los pisos; a mitad de camino, el velo de nubes tapa el cambio.
  const shakeAt = (k) => (k < 0.1 ? Math.sin((k / 0.1) * Math.PI) * 0.035 : 0.004);
  await tween(1.6, (k) => { liftCam(0, shakeAt(k * 0.45)); count(easeIO(k) * 0.45); });
  await cloudVeil(true, 0.35);
  goFloor(f, true, true);
  cloudVeil(false, 0.7);
  await tween(2.0, (k) => {
    const kk = 0.45 + k * 0.55;
    liftCam(0, kk > 0.9 ? Math.sin(((kk - 0.9) / 0.1) * Math.PI) * 0.03 : 0.004);
    count(0.45 + easeOut(k) * 0.55);
  });
  liftCam(0);
  elevator.showFloor(f + 1, 0);
  await later(220);
  ding();
  haptic([10, 40, 10]);
  elevator.setOpen(true);
  liftDoors();
  toast(`🛗 Piso ${f + 1} · ${floorName(f)}`);
  await later(900);
  await leaveLift();
}

function goFloor(f, quiet = false, instant = false) {
  if (!hall || f === hall.floor) return;
  hall.setFloor(f, memorials);
  tome3d?.setFloor(f);
  heaven?.setFloor(f, instant);
  if (f !== FLOORS - 1 && xmas?.rideUp?.away) xmas.rideUp.comeBack();
  xmas?.setTopFloor(f === FLOORS - 1);
  setGardenFloor(f > 0);
  if (f > 0) ensureWings();
  spirits?.setFloor(f, memorials, walking?.id);
  renderFloors();
  elevator?.setFloor(f);
  heartbeat();
  if (!quiet) toast(`🛗 Llegaste al piso ${f + 1}`);
  if (f === FLOORS - 1 && !wingsSaid) {
    wingsSaid = true;
    setTimeout(() => { if (currentFloor() === f && !sleighing && introDone) toast('🦋 Salí a la terraza: ahí te esperan unas alas de mariposa para volar por el valle.', null, true); }, 9000);
  }
}

// ---------- visitar ----------
let current = null;

function visitWelcome() {
  closeModals();
  closeSheet();
  if (hall && controls) {
    goFloor(0, true);
    const distMul = camera.aspect < 0.8 ? 1.08 : camera.aspect < 1.2 ? 1.02 : 0.95;
    const { stand, target, frame } = hall.viewpoint('featured', 0, distMul);
    hideHint();
    placeNear(stand, frame, 1.6, 5.4);
    controls.flyTo(stand, target, () => hall.pulse('featured'));
  }
  toast('🌹 “No era más que un zorro semejante a cien mil otros. Pero yo le hice mi amigo y ahora es único en el mundo.” — El Principito 🤍');
}

function visit(m) {
  closeModals();
  if (hall && controls) {
    const key = m.slot < 0 ? 'featured' : m.slot % SLOTS_PER_FLOOR;
    // La ofrenda de la destacada está sólo en el piso 1.
    goFloor(m.slot < 0 ? 0 : floorOf(m), true);
    // En pantallas verticales el campo horizontal es angosto: nos paramos más lejos.
    const distMul = camera.aspect < 0.8 ? 1.55 : camera.aspect < 1.2 ? 1.25 : 1;
    let { stand, target, frame } = hall.viewpoint(key, 0, distMul);
    // Modo obituario: el nicho entero (con sus puertitas y repisas) llena el espacio que dejan libre
    // la cabecera de arriba y la barra de gestos de abajo.
    if (key !== 'featured') ({ stand, target } = obitShot(frame, stand, target, 0.72, 0.6));
    hideHint();
    if (key === 'featured') placeNear(stand, frame, 1.6, 5.4);
    else {
      placeNear(stand, frame, 0.85);
      // Camino de chispitas doradas desde el salón hasta su nicho.
      if (spirits) {
        const mouth = new THREE.Vector3().lerpVectors(HALL_CENTER, frame, 0.45).setY(0.45);
        for (let i = 1; i <= 5; i++) {
          const pt = new THREE.Vector3().lerpVectors(mouth, frame, i / 5);
          setTimeout(() => spirits?.sparkle(pt, new THREE.Color(1.9, 1.45, 0.65), 8), i * 110);
        }
      }
    }
    controls.flyTo(stand, target, () => hall.pulse(key));
  }
  openSheet(m);
}

// Abre el obituario de una huellita frente al cuadrito que se tocó (una vitrina, el cuadro de la boca
// de un pasillo o un atril), sin llevarte hasta su nicho.
function visitHere(m, obj) {
  closeModals();
  if (!hall || !controls || !obj) return visit(m);
  obj.updateWorldMatrix(true, false);
  const frame = obj.getWorldPosition(new THREE.Vector3());
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(obj.matrixWorld).setY(0);
  const right = new THREE.Vector3(1, 0, 0).transformDirection(obj.matrixWorld).setY(0);
  if (normal.lengthSq() < 1e-4 || right.lengthSq() < 1e-4) return visit(m);
  normal.normalize();
  right.normalize();
  // Modo obituario: el cuadrito centrado en el espacio libre entre la cabecera y los gestos.
  const { stand, target } = obitShot(frame, frame.clone().addScaledVector(normal, 2), frame.clone(), obj.userData.half ?? 0.42, (obj.userData.half ?? 0.42) * 0.86);
  hideHint();
  placeNear(stand, frame, 0.85, 1.3);
  controls.flyTo(stand, target, () => spirits?.sparkle(frame.clone().addScaledVector(normal, 0.08), new THREE.Color(1.9, 1.45, 0.65), 10));
  openSheet(m);
}
// Un lugar libre de una vitrina o de la boca de un pasillo: sumar a tu mascota (en ese pasillo si se puede).
function addFromCell(corridor) {
  if (corridor === undefined || corridor === null) return addHere();
  const f = Math.max(0, currentFloor());
  const used = new Set(memorials.filter((m) => floorOf(m) === f).map((m) => m.slot));
  for (let block = 0; block < 3; block++) {
    for (let k = 0; k < 18; k++) {
      const slot = f * SLOTS_PER_FLOOR + block * 90 + corridor * 18 + k;
      if (!used.has(slot)) return openAdd(slot);
    }
  }
  return addHere();
}

// Desde dónde mirar algo de `halfW` de medio ancho y `halfH` de medio alto para que entre en el
// espacio libre del modo obituario (arriba la cabecera, abajo la barra de gestos), de frente.
function obitShot(frame, stand0, target0, halfW, halfH) {
  const n = new THREE.Vector3().subVectors(stand0, target0).setY(0);
  if (n.lengthSq() < 1e-6) return { stand: stand0, target: target0 };
  n.normalize();
  const tv = Math.tan(THREE.MathUtils.degToRad((camera.fov - (camera.userData.wide || 0)) / 2));
  const th = tv * camera.aspect;
  // Libre: ~60 % del alto (la cabecera ocupa un cuarto, la barra un séptimo) y el ancho entero menos las flechas.
  const freeV = 0.66;
  const freeH = 0.84;
  const d = THREE.MathUtils.clamp(Math.max(halfW / (th * freeH), halfH / (tv * freeV)), 1.1, 3.9);
  // El centro del espacio libre (entre la cabecera y la barra) queda casi en el medio de la pantalla.
  const target = frame.clone();
  target.y -= 0.02 * d * tv;
  const stand = frame.clone().addScaledVector(n, d);
  stand.y = frame.y + 0.06;
  return { stand, target };
}

// Pone a tu personaje parado frente a un marco (o al ascensor), a un costado para no taparlo.
function placeNear(stand, frame, side = 0.85, dist = 1.45) {
  if (!controls) return;
  const front = new THREE.Vector3(stand.x - frame.x, 0, stand.z - frame.z);
  if (front.lengthSq() < 1e-4) return;
  front.normalize();
  const sideV = new THREE.Vector3(front.z, 0, -front.x);
  // Del lado contrario a donde queda la cámara, para no tapar la foto.
  const camSide = Math.sign((stand.x - frame.x) * sideV.x + (stand.z - frame.z) * sideV.z) || 1;
  const away = -camSide * side;
  for (const s of [away, away * 1.5, -away, 0]) {
    const spot = new THREE.Vector3(frame.x, 0, frame.z).addScaledVector(front, dist).addScaledVector(sideV, s);
    if (controls.blocked(spot.x, spot.z)) continue;
    teleportPlayer(spot, new THREE.Vector3(frame.x, 0, frame.z));
    return;
  }
}
function teleportPlayer(spot, facing) {
  if (spot.distanceTo(controls.player.pos.clone().setY(spot.y)) > 0.5) {
    spirits?.sparkle(controls.player.pos.clone().setY(0.8));
    spirits?.sparkle(new THREE.Vector3(spot.x, 0.8, spot.z));
  }
  controls.placePlayer(spot, facing);
}

// La foto de la ficha sin las franjas negras o blancas de las capturas de pantalla.
const cleanPhotos = new Map();
function cleanPhoto(url) {
  if (!url || url.startsWith('data:image/png')) return Promise.resolve(url);
  if (!cleanPhotos.has(url)) {
    cleanPhotos.set(url, new Promise((res) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => {
        const r = contentRect(i);
        if (r.sw >= i.naturalWidth - 1 && r.sh >= i.naturalHeight - 1) return res(url);
        const c = document.createElement('canvas');
        c.width = Math.round(r.sw);
        c.height = Math.round(r.sh);
        c.getContext('2d').drawImage(i, r.sx, r.sy, r.sw, r.sh, 0, 0, c.width, c.height);
        c.toBlob((b) => res(b ? URL.createObjectURL(b) : url), 'image/jpeg', 0.9);
      };
      i.onerror = () => res(url);
      i.src = url;
    }));
  }
  return cleanPhotos.get(url);
}
function showPhoto(url) {
  const el = $('#s-photo');
  el.dataset.src = url || '';
  el.src = url;
  cleanPhoto(url).then((u) => { if (u !== url && el.dataset.src === url) el.src = u; });
}

const photoCache = new Map();
function photoSrc(m) {
  if (m.photo) return m.photo;
  const k = `${m.id}:${m.name}`;
  if (!photoCache.has(k)) photoCache.set(k, portraitCanvas(m, 320).toDataURL('image/png'));
  return photoCache.get(k);
}

// Ficha: en celular es una hoja que se desliza (media altura → completa → cerrada).
const sheetEl = $('#sheet');
let sheetState = 'closed';
const sheetHeight = () => sheetEl.getBoundingClientRect().height || innerHeight * 0.92;
const peekY = () => Math.max(0, sheetHeight() - innerHeight * 0.5);
function setSheet(state) {
  sheetState = state;
  if (!bottomSheet()) return;
  const y = state === 'full' ? 0 : state === 'peek' ? peekY() : sheetHeight() + 20; // 'closed' y 'obit': afuera
  sheetEl.style.setProperty('--sheet-y', `${y}px`);
}

async function openSheet(m, { full = false } = {}) {
  // Sin 3D no hay nicho que mirar: la ficha completa directamente.
  if (!hall) full = true;
  const same = current?.id === m.id;
  current = m;
  const wasHidden = sheetEl.hidden;
  sheetEl.hidden = false;
  document.body.classList.add('sheet-open');
  if (!full) {
    // Modo obituario: la huellita a pantalla completa; la ficha queda guardada para "Su historia".
    sheetEl.classList.add('dragging');
    setSheet('obit');
    sheetEl.getBoundingClientRect();
    sheetEl.classList.remove('dragging');
    setObit(true, m, !same || wasHidden);
  } else if (bottomSheet() && wasHidden) {
    sheetEl.classList.add('dragging');
    setSheet('closed');
    sheetEl.getBoundingClientRect();
    sheetEl.classList.remove('dragging');
    requestAnimationFrame(() => setSheet('peek'));
  } else if (bottomSheet()) setSheet(sheetState === 'full' ? 'full' : 'peek');
  $('#sheet-scroll').scrollTop = 0;
  fillSheet(m);
  renderGuestbook(null);
  history.replaceState(null, '', `/h/${m.id}`);
  try {
    const full = await api.get(m.id);
    if (current?.id === m.id) {
      current = { ...current, ...full };
      fillSheet(current);
      renderGuestbook(full.guestbook || []);
    }
  } catch { /* se ve igual con lo que hay */ }
}

function closeSheet() {
  if (sheetEl.hidden) return;
  current = null;
  setObit(false);
  if (controls?.mode === 'focus') controls.follow();
  document.body.classList.remove('sheet-open');
  history.replaceState(null, '', '/');
  if (bottomSheet()) {
    setSheet('closed');
    setTimeout(() => { if (!current) sheetEl.hidden = true; }, 420);
  } else sheetEl.hidden = true;
}

// ---------- modo obituario: la huellita a pantalla completa ----------
// El nicho en 3D bien grande, arriba su nombre, años, las palabras de la familia, quiénes le encendieron
// una vela y cuántos la visitaron; a los costados, la huellita de al lado; abajo, los gestos con sus
// contadores. "Su historia" (o el libro) abre la ficha completa de siempre.
let obit = false;
let obitHintT = 0;
const obitEl = $('#obit');
const nf = (n) => Number(n || 0).toLocaleString('es-AR');
function setObit(on, m = current, fresh = false) {
  obit = on;
  obitEl.hidden = !on;
  document.body.classList.toggle('obit-mode', on);
  clearTimeout(obitHintT);
  if (!on || !m) { $('#obit-hint').hidden = true; return; }
  fillObit(m);
  if (fresh) {
    countVisit(m);
    // La primera vez del día, una invitación suave a encenderle una vela.
    const hint = $('#obit-hint');
    hint.hidden = didToday('c', m.id);
    hint.textContent = `Tocá 🕯️ para encenderle una vela a ${m.name}`;
    obitHintT = setTimeout(() => { hint.hidden = true; }, 7000);
  }
}
// El compañero de siempre de una huellita (Luca y Fausto): un botón lleva de una a la otra.
const palOf = (m) => (m?.pal && memorials.find((x) => x.id === m.pal)) || null;
const visitPal = () => { const p = palOf(current); if (p) { haptic(8); visit(p); } };
// "14 años de amor". `age`: la edad como la cuenta su familia ("14 años y medio").
const yearsOfLove = (m) => (m.age || (m.birthYear && m.passedYear) ? `${m.age || `${m.passedYear - m.birthYear} años`} de amor` : '');
function fillObit(m) {
  $('#obit-name').textContent = m.name || '';
  const y = [m.birthYear, m.passedYear].filter(Boolean);
  $('#obit-years').textContent = y.length === 2 ? `${y[0]} – ${y[1]}` : y.length ? `🌈 ${y[0]}` : '';
  $('#obit-msg').textContent = m.message ? `“${m.message}”` : '';
  const pal = palOf(m);
  $('#obit-pal').hidden = !pal;
  if (pal) $('#obit-pal').textContent = `🐾 Con ${pal.name}, su compañero ›`;
  // Quiénes le encendieron una vela (los últimos nombres y cuántos más).
  const lit = $('#obit-lit');
  const names = [];
  for (const c of [...(m.candleList || [])].reverse()) {
    const n = (c.who || '').trim();
    if (n && !names.includes(n) && n !== 'Alguien') names.push(n);
    if (names.length === 2) break;
  }
  const total = Number(m.candles) || 0;
  const rest = Math.max(0, total - names.length);
  lit.hidden = !total;
  lit.textContent = names.length
    ? `🕯️ Le encendieron una vela ${names.join(', ')}${rest ? ` y ${nf(rest)} más` : ''} ›`
    : `🕯️ ${nf(total)} ${total === 1 ? 'vela encendida' : 'velas encendidas'} ›`;
  if (m.visits) showVisits(m.visits, m.visitsToday);
  for (const b of $$('#obit-dock [data-n]')) {
    const n = Number(m[b.dataset.n]) || 0;
    b.textContent = n ? (n > 999 ? `${Math.floor(n / 1000)}k` : String(n)) : '';
  }
  $('#obit-dock [data-do="candle"]').classList.toggle('lit', didToday('c', m.id));
  const many = obitList().length > 1;
  $('#obit-prev').hidden = !many;
  $('#obit-next').hidden = !many;
}
function showVisits(total, todayN) {
  const v = $('#obit-visits');
  v.hidden = !total;
  v.textContent = `👣 ${nf(total)} ${total === 1 ? 'visita' : 'visitas'}`;
  if (todayN) {
    const b = document.createElement('b');
    b.textContent = ` · ${nf(todayN)} hoy`;
    v.append(b);
  }
}
async function countVisit(m) {
  try {
    const r = await api.visit?.(m.id, who());
    if (r && current?.id === m.id) {
      current.visits = r.visits;
      current.visitsToday = r.visitsToday;
      showVisits(r.visits, r.visitsToday);
    }
  } catch { /* sin contador, no pasa nada */ }
}
// Las huellitas en el orden del muro (para pasar a la de al lado).
const obitList = () => memorials.filter((x) => x.slot >= 0).sort((a, b) => a.slot - b.slot);
function obitStep(dir) {
  const list = obitList();
  if (!current || list.length < 2) return;
  const i = Math.max(0, list.findIndex((x) => x.id === current.id));
  haptic(8);
  visit(list[(i + dir + list.length) % list.length]);
}
// Abrir la ficha completa (su historia, el libro de visitas, quiénes encendieron velas…).
function obitExpand(scrollTo = null) {
  if (!current) return;
  setObit(false);
  sheetEl.hidden = false;
  if (bottomSheet()) setSheet('full');
  $('#sheet-scroll').scrollTop = 0;
  if (scrollTo) setTimeout(() => $(scrollTo)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }), 420);
}
// Cerrar la ficha completa vuelve al obituario (no al jardín).
function backToObit() {
  if (!current || !hall) return closeSheet();
  if (bottomSheet()) setSheet('obit');
  setObit(true, current);
}
$('#obit-back').onclick = () => { haptic(6); closeSheet(); };
$('#obit-prev').onclick = () => obitStep(-1);
$('#obit-next').onclick = () => obitStep(1);
$('#obit-lit').onclick = () => obitExpand('#s-candles-who');
$('#obit-pal').onclick = visitPal;
$('#s-pal').onclick = visitPal;
$('#obit-photo').onclick = () => { closeSheet(); photoMode(); };
$('#obit-dock').onclick = (e) => {
  const b = e.target.closest('button[data-do]');
  if (!b || !current) return;
  const what = b.dataset.do;
  if (what === 'candle') { $('#obit-hint').hidden = true; $('#s-candle').click(); return; }
  if (what === 'more') { obitExpand(); return; }
  if (what === 'book') { obitExpand('#gb-form'); return; }
  $(`#s-${what}`)?.click();
};

// Arrastre de la hoja.
{
  let drag = null;
  const startDrag = (e) => {
    if (!bottomSheet() || e.target.closest('button, input, textarea, a')) return;
    const cur = parseFloat(getComputedStyle(sheetEl).getPropertyValue('--sheet-y')) || 0;
    drag = { y0: e.clientY, s0: cur, last: e.clientY, t: performance.now(), v: 0, id: e.pointerId };
    sheetEl.classList.add('dragging');
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    drag.v = (e.clientY - drag.last) / Math.max(1, now - drag.t);
    drag.last = e.clientY;
    drag.t = now;
    const y = Math.max(-20, drag.s0 + (e.clientY - drag.y0));
    sheetEl.style.setProperty('--sheet-y', `${y}px`);
  };
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    sheetEl.classList.remove('dragging');
    const y = drag.s0 + (e.clientY - drag.y0);
    const moved = Math.abs(e.clientY - drag.y0) > 6;
    const v = drag.v;
    drag = null;
    if (!moved) { setSheet(sheetState === 'peek' ? 'full' : 'peek'); return; }
    if (v > 0.6 || y > peekY() + 90) {
      if (sheetState === 'full' && y < peekY() + 90 && v < 1.2) setSheet('peek');
      else backToObit();
    } else if (v < -0.4 || y < peekY() * 0.5) setSheet('full');
    else setSheet('peek');
  };
  for (const el of [$('#sheet-grab'), $('.sheet-head')]) {
    el.addEventListener('pointerdown', startDrag);
    el.addEventListener('pointermove', moveDrag);
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }
  // Al scrollear el contenido desde media altura, la hoja se abre entera.
  $('#sheet-scroll').addEventListener('scroll', (e) => {
    if (sheetState === 'peek' && e.target.scrollTop > 8) setSheet('full');
  }, { passive: true });
  $('#sheet-scroll').addEventListener('focusin', () => { if (sheetState === 'peek') setSheet('full'); });
  mqMobile.addEventListener('change', () => { if (!sheetEl.hidden) setSheet(sheetState); });
  addEventListener('resize', () => { if (!sheetEl.hidden && bottomSheet()) setSheet(sheetState); });
}
$('#sheet-x').onclick = () => backToObit();

function inspectShelfGift(m, emo, single = null) {
  tick();
  haptic(8);
  if (hall && offerFx) {
    const key = hall.memorialKey(m);
    if (key !== null) hall.bounceGift(key, emo, offerFx);
  }
  if (single) {
    const rest = single.gift.split(' ').slice(1).join(' ');
    return toast(`🎁 ${single.who} le dejó ${(rest || single.gift).toLowerCase()} · ${timeAgo(single.at)}`);
  }
  const matching = (m.giftList || []).filter((x) => x.gift.startsWith(emo));
  if (matching.length === 1) {
    const g = matching[0];
    const rest = g.gift.split(' ').slice(1).join(' ');
    return toast(`🎁 ${g.who} le dejó ${(rest || g.gift).toLowerCase()} · ${timeAgo(g.at)}`);
  }
  if (matching.length > 1) {
    const names = [...new Set(matching.map((x) => x.who))].slice(0, 3).join(', ');
    const rest = matching[0].gift.split(' ').slice(1).join(' ');
    return toast(`🎁 ${names} le dejaron ${(rest || emo).toLowerCase()}`);
  }
  toast(`🎁 Regalito en la repisa de ${m.name}`);
}

function fillSheet(m) {
  showPhoto(photoSrc(m));
  $('#s-photo').alt = `Foto de ${m.name}`;
  $('.sheet-photo').classList.toggle('gold', !!m.featured || m.candles >= 20);
  const topGifts = (m.lastGifts && m.lastGifts.length ? m.lastGifts : Object.keys(m.giftCounts || {})).slice(0, 4);
  $('.sheet-photo').dataset.leftGift = topGifts[0] || '🕯️';
  $('.sheet-photo').dataset.rightGift = topGifts[1] || '🌼';
  $('#s-name').textContent = m.name;
  const kind = { perro: 'Perro', gato: 'Gato', otro: 'Compañero' }[m.species] || '';
  const vibeName = PERSONALITIES.find((p) => p.id === m.look?.vibe)?.name || '';
  const bits = [kind, vibeName];
  if (m.birthday) bits.push(`🎂 ${fmtDay(m.birthday)}${m.birthYear ? ` de ${m.birthYear}` : ''}`);
  if (m.passedDay) bits.push(`🌈 ${fmtDay(m.passedDay)}${m.passedYear ? ` de ${m.passedYear}` : ''}`);
  if (yearsOfLove(m)) bits.push(yearsOfLove(m));
  $('#s-meta').textContent = bits.filter(Boolean).join(' · ');
  $('#s-msg').textContent = m.message ? `“${m.message}”` : '';
  const pal = palOf(m);
  $('#s-pal').hidden = !pal;
  if (pal) $('#s-pal').textContent = `🐾 Con ${pal.name}, su compañero`;
  const tag = isBirthday(m) ? '🎂 Hoy es su cumpleaños' : m.slot >= 0 ? `Piso ${floorOf(m) + 1}` : m.featured ? 'Huellita destacada' : '';
  $('#s-tag').textContent = tag;
  $('#s-tag').hidden = !tag;
  const same = sheetEl.dataset.id === m.id;
  setCount('#s-candles', m.candles, same);
  setCount('#s-flowers', m.flowers, same);
  setCount('#s-gb', m.guestbookCount ?? 0, same);
  sheetEl.dataset.id = m.id;
  const mine = !!myTokens()[m.id] && !m.featured;
  $('#s-delete').hidden = !myTokens()[m.id];
  $('#s-report').hidden = !!m.featured || mine;
  $('#gb-closed-msg').hidden = !m.gbClosed;
  $('#gb-form').hidden = !!m.gbClosed;
  const gbLbl = $('#tool-gb-label');
  if (gbLbl) gbLbl.textContent = m.gbClosed ? 'Abrir libro' : 'Cerrar libro';
  reminders.button(m);
  $('#s-walk').hidden = !canWalk(m);
  $('#s-walk-act').hidden = !canWalk(m);
  $('#s-walk-act').classList.toggle('on', walking?.id === m.id);
  $('#s-walk-act span').textContent = walking?.id === m.id ? 'Soltar' : 'Pasear';
  $('#s-walk-label').textContent = walking?.id === m.id ? `Terminar el paseo con ${m.name}` : `Sacar a pasear a ${m.name}`;
  const lit = didToday('c', m.id);
  $('#s-candle').classList.toggle('lit', lit);
  $('#s-pass').hidden = true; // (la invitación va en el botón de la vela)
  $('#s-pass-label').textContent = `Pasá la luz: invitá a alguien a encenderle una vela a ${m.name}`;
  fillBridge(m);
  maybeOgCard(m);
  if (obit && current?.id === m.id) fillObit(m);
  $('#s-candle-label').innerHTML = lit ? 'Tu vela brilla · <b>Pasá la luz a alguien</b>' : 'Encender una vela';
  $('#s-flower').classList.toggle('done', didToday('f', m.id));
  $('#s-gift').classList.toggle('done', didToday('g', m.id));
  $('#s-hug').classList.toggle('done', didToday('h', m.id));
  // Quiénes encendieron una vela, racha de luz y agradecimiento de la familia.
  const cw = $('#s-candles-who');
  const cl = m.candleList || [];
  const hasStreak = (m.streak || 0) > 1;
  const recentThanks = m.thankedAt && Date.now() - m.thankedAt < 36 * 3600_000;
  cw.hidden = !cl.length && !hasStreak && !recentThanks && !(mine && m.candles > 0);
  cw.innerHTML = '';
  if (!cw.hidden) {
    if (hasStreak) {
      const st = document.createElement('span');
      st.className = 'candle-streak';
      st.textContent = `🔥 ${m.streak} días seguidos con una vela encendida`;
      cw.append(st);
    }
    if (cl.length) {
      const names = [...new Set(cl.map((c) => `${c.who}${c.country ? ` ${flag(c.country)}` : ''}`))].slice(0, 6);
      const whoSpan = document.createElement('span');
      whoSpan.className = 'candle-names';
      whoSpan.textContent = `🕯️ Encendieron una vela: ${names.join(', ')}${cl.length > names.length ? ' y más' : ''}`;
      cw.append(whoSpan);
    }
    if (recentThanks) {
      const th = document.createElement('span');
      th.className = 'candle-thanked';
      th.textContent = `🤍 La familia de ${m.name} agradece cada vela encendida`;
      cw.append(th);
    }
    if (mine && m.candles > 0) {
      const thankedToday = didToday('th', m.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn soft small thanks-btn';
      btn.id = 's-thanks-btn';
      btn.disabled = thankedToday;
      btn.textContent = thankedToday ? '🤍 Ya diste las gracias hoy' : '🤍 Dar las gracias a todos';
      btn.onclick = async () => {
        btn.disabled = true;
        const r = await ownAction('thanks', {}, '🤍 Tu agradecimiento llegó al jardín');
        if (r) {
          markToday('th', m.id);
          confetti(['🤍', '🕯️', '✨']);
          sparkle();
          fillSheet(current);
        } else btn.disabled = false;
      };
      cw.append(btn);
    }
  }
  // Glow: sólo en mis mascotas.
  const pet = myPet();
  $('#s-glow').hidden = !mine;
  if (mine) $('#s-glow').innerHTML = glowCardHTML(m);
  $('#s-mine').hidden = !(mine && pet && pet.id !== m.id);
  // La repisa: cada regalito con cuántos le dejaron (como en una ofrenda de verdad). Tocarlo lo anima en 3D y muestra quién lo dejó.
  const gc = Object.entries(m.giftCounts || {}).sort((a, b) => b[1] - a[1]);
  $('#s-shelf').hidden = !gc.length;
  $('#s-shelf').innerHTML = '';
  for (const [emo, n] of gc.slice(0, 12)) {
    const sp = document.createElement('button');
    sp.type = 'button';
    sp.className = 'shelf-item';
    sp.innerHTML = '<i></i><b></b>';
    sp.querySelector('i').textContent = emo;
    sp.querySelector('b').textContent = `×${n}`;
    sp.title = 'Tocar para ver quién lo dejó';
    sp.onclick = () => inspectShelfGift(m, emo);
    $('#s-shelf').append(sp);
  }
  const gl = m.giftList || [];
  $('#s-gifts').hidden = !gl.length;
  $('#s-gifts').innerHTML = '';
  for (const g of gl.slice(0, 8)) {
    const sp = document.createElement('button');
    sp.type = 'button';
    sp.className = 'gift-chip';
    const [emo, ...rest] = g.gift.split(' ');
    sp.innerHTML = '<i></i>';
    sp.querySelector('i').textContent = emo;
    sp.append(`${rest.join(' ')} · ${g.who}`);
    sp.title = timeAgo(g.at);
    sp.onclick = () => inspectShelfGift(m, emo, g);
    $('#s-gifts').append(sp);
  }
  fillExtras(m);
}

function glowCardHTML(m) {
  const st = stageOf(m.glow || 0);
  const pct = st.next ? Math.round(((m.glow - st.min) / (st.next.min - st.min)) * 100) : 100;
  const next = st.next ? `Faltan ${st.toNext} para ${st.next.icon} ${st.next.name}` : 'Brilla como una constelación ✨';
  return `<span class="big">${st.icon}</span><div style="flex:1"><b>${st.name} · ${m.glow || 0} de Glow</b><small>${next}</small><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

const dayStamp = () => new Date().toISOString().slice(0, 10);
const didToday = (a, id) => store.get(`huellita.did.${a}.${id}`) === dayStamp();
const markToday = (a, id) => store.set(`huellita.did.${a}.${id}`, dayStamp());

function setCount(sel, n, animate) {
  const el = $(sel);
  const prev = Number(el.textContent);
  el.textContent = n;
  // "1 vela", "2 velas": la palabra de al lado va en singular o plural.
  const word = el.nextElementSibling;
  if (word?.dataset.one) word.textContent = Number(n) === 1 ? word.dataset.one : word.dataset.many;
  if (animate && n > prev) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
}


function renderGuestbook(list) {
  const ul = $('#gb-list');
  ul.innerHTML = '';
  if (!list) return;
  const hid = hiddenSet('gb');
  const visible = list.filter((e) => !hid.has(e.id));
  if (!visible.length) {
    const li = document.createElement('li');
    li.className = 'gb-empty';
    li.textContent = 'Todavía nadie firmó. ¿Querés ser la primera persona?';
    ul.append(li);
    return;
  }
  const mine = current && isMine(current);
  for (const e of visible) {
    const li = document.createElement('li');
    li.textContent = e.text;
    const s = document.createElement('small');
    s.textContent = `— ${e.name} · ${timeAgo(e.at)}`;
    const acts = document.createElement('span');
    acts.className = 'gb-acts';
    if (mine) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'gb-act';
      del.title = 'Borrar esta firma';
      del.setAttribute('aria-label', 'Borrar esta firma');
      del.textContent = '✕';
      del.onclick = async () => {
        await ownAction('del-gb', { entryId: e.id }, 'Firma borrada');
        if (current) {
          const full = await api.get(current.id).catch(() => null);
          if (full) renderGuestbook(full.guestbook || []);
        }
      };
      acts.append(del);
    }
    const rep = document.createElement('button');
    rep.type = 'button';
    rep.className = 'gb-act';
    rep.title = 'Ocultar o denunciar este mensaje';
    rep.setAttribute('aria-label', 'Ocultar o denunciar este mensaje');
    rep.textContent = '⚑';
    rep.onclick = () => {
      hideItem('gb', e.id);
      if (current) api.report({ kind: 'guestbook', targetId: current.id, subId: e.id, sid: visitor.sid }).catch(() => {});
      renderGuestbook(list);
      toast('Mensaje ocultado 🤍');
    };
    acts.append(rep);
    s.append(acts);
    li.append(s);
    ul.append(li);
  }
}

function updateMemorial(m) {
  const i = memorials.findIndex((x) => x.id === m.id);
  if (i >= 0) memorials[i] = { ...memorials[i], ...m };
  hall?.render(memorials);
  if (current?.id === m.id) {
    current = { ...current, ...m };
    fillSheet(current);
  }
}

// Cruzaron el puente por la misma época: quienes partieron cerca de su fecha, con una vela para cada una.
function fillBridge(m) {
  const box = $('#s-bridge');
  const near = crossedTogether(m, memorials);
  const key = near.map(({ m: o }) => `${o.id}:${didToday('c', o.id) ? 1 : 0}`).join();
  if (box.dataset.for === `${m.id}|${key}`) return;
  box.dataset.for = `${m.id}|${key}`;
  box.hidden = !near.length;
  box.textContent = '';
  if (!near.length) return;
  const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  box.append(el('h3', '', '🌈 Cruzaron el puente por la misma época'), el('p', 'tiny', `Capaz que ${m.name} no cruzó sin compañía.`));
  const row = el('div', 'bridge-pets');
  for (const { m: o, days } of near) {
    const b = el('button', 'bridge-pet');
    b.classList.toggle('lit', didToday('c', o.id));
    const img = el('img', '');
    img.src = photoSrc(o);
    img.alt = '';
    img.loading = 'lazy';
    b.append(img, el('b', '', o.name), el('span', '', crossedLabel(days)));
    b.setAttribute('aria-label', `Visitar a ${o.name}, partió ${crossedLabel(days)}`);
    b.onclick = () => { haptic(8); visit(o); };
    row.append(b);
  }
  box.append(row);
  const dark = near.filter(({ m: o }) => !didToday('c', o.id));
  if (!dark.length) { box.append(el('p', 'tiny bridge-lit', '🕯️ Hoy todas tienen tu luz.')); return; }
  const all = el('button', 'btn soft wide', dark.length === 1 ? `🕯️ Encenderle una vela a ${dark[0].m.name}` : `🕯️ Encenderle una vela a cada una (${dark.length})`);
  all.onclick = async () => {
    all.disabled = true;
    let n = 0;
    let last = null;
    try {
      for (const { m: o } of dark) {
        const r = await api.candle(o.id, who());
        markToday('c', o.id);
        if (!r.already) { n++; last = r; }
        const i = memorials.findIndex((x) => x.id === o.id);
        if (i >= 0) memorials[i] = { ...memorials[i], ...r.memorial };
        releaseLantern(r.memorial, { burst: true });
      }
    } catch (err) { toast(err.message); }
    hall?.render(memorials);
    if (n) {
      sparkle();
      haptic([10, 40, 16]);
      toast(n === 1 ? `🕯️ Tu luz ya acompaña a ${last.memorial.name}` : `🕯️ Encendiste ${n} velas. Nadie se queda a oscuras.`);
      afterGesture('candle', last);
    }
    if (current?.id === m.id) fillBridge(m);
  };
  box.append(all);
}

function releaseLantern(m, { burst = false } = {}) {
  if (!hall || !lanterns) return;
  const key = hall.memorialKey(m);
  const from = key !== null ? hall.worldPos(key, 0.5) : new THREE.Vector3(HALL_CENTER.x, 7.2, HALL_CENTER.z);
  if (key !== null) {
    // Un poco adelante del marco (de la ofrenda, hacia la entrada; del nicho, hacia el pasillo).
    if (key === 'featured') from.z += 0.6;
    from.y -= 0.35;
    if (burst) lanterns.burst(from.clone());
  }
  lanterns.release(from);
}

$('#s-candle').onclick = async () => {
  if (!current) return;
  // Con la vela ya encendida, el botón invita a pasar la luz.
  if (didToday('c', current.id)) { haptic(10); return shareLinkNow(); }
  const btn = $('#s-candle');
  btn.disabled = true;
  try {
    const via = viaRef();
    const r = await api.candle(current.id, { ...who(), ...(via ? { ref: via } : {}) });
    markToday('c', r.memorial.id);
    $('#s-candle').classList.remove('invite');
    if (via && !r.already) store.set('huellita.via', '');
    updateMemorial(r.memorial);
    if (!r.already) {
      const lit = r.memorial;
      if (!offerGesture(lit, 'candle', (from, to, done) => offerFx.candle(from, to, () => { releaseLantern(lit, { burst: true }); done(); }))) releaseLantern(lit, { burst: true });
      sparkle();
      haptic([10, 40, 16]);
      const own = myPet()?.id === r.memorial.id;
      toast(own ? `🕯️ Encendiste la vela de hoy para ${r.memorial.name}` : `🕯️ Tu luz ya acompaña a ${r.memorial.name}. Mirá el farolito subir.`);
      afterGesture('candle', r, { bonus: r.firstLight ? 5 : 0 });
    } else toast(`🕯️ Tu vela para ${r.memorial.name} sigue encendida. Volvé mañana.`);
  } catch (err) { toast(err.message); }
  btn.disabled = false;
};

$('#s-flower').onclick = async () => {
  if (!current) return;
  try {
    const r = await api.flower(current.id, who());
    markToday('f', r.memorial.id);
    updateMemorial(r.memorial);
    if (r.already) return toast(`🌸 ${r.memorial.name} ya tiene tus flores hoy. Volvé mañana.`);
    tick();
    haptic(10);
    if (!offerGesture(r.memorial, 'flower', (from, to, done) => offerFx.flower(from, to, done))) floatFromCurrent('🌸');
    toast(`🌸 ${r.memorial.name} ya tiene tus flores`);
    afterGesture('flower', r);
  } catch (err) { toast(err.message); }
};

$('#s-share').onclick = () => openShare();

// ---------- recuerdo: la estampita para guardar o compartir ----------
let keepBlob = null;
let keepUrl = null;
let keepQr = false;
let keepFor = null;
const fileSafe = (t) => (t || 'huellita').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'huellita';
async function openKeepsake() {
  if (!current) return;
  const m = current;
  keepFor = m;
  keepBlob = null;
  $('#keep-img').hidden = true;
  $('#keep-wait').hidden = false;
  $('#keep-wait').textContent = 'Pintándola…';
  const qrBtn = $('#keep-qr');
  if (qrBtn) {
    qrBtn.setAttribute('aria-pressed', String(keepQr));
    qrBtn.textContent = keepQr ? '📱 Con QR ✓' : '📱 Con QR';
  }
  if (!$('#keepsake').open) $('#keepsake').showModal();
  const dates = [
    m.birthday ? `${fmtDay(m.birthday)}${m.birthYear ? ` de ${m.birthYear}` : ''}` : m.birthYear || '',
    m.passedDay ? `${fmtDay(m.passedDay)}${m.passedYear ? ` de ${m.passedYear}` : ''}` : m.passedYear || '',
  ].filter(Boolean).join('  –  ');
  const years = yearsOfLove(m);
  try {
    const c = await drawKeepsake(m, photoSrc(m), { dates, years, link: `${location.host}/h/${m.id}`, qrUrl: keepQr ? shareUrl(m.id) : '' });
    // JPEG: pesa poco, WhatsApp e Instagram lo aceptan sin convertir y se guarda bien en Fotos.
    const blob = await canvasBlob(c, 'image/jpeg', 0.92);
    if (!blob) throw new Error('sin imagen');
    if (keepFor !== m) return;
    keepBlob = blob;
    if (keepUrl) URL.revokeObjectURL(keepUrl);
    keepUrl = URL.createObjectURL(blob);
    $('#keep-img').src = keepUrl;
    $('#keep-img').hidden = false;
    $('#keep-wait').hidden = true;
  } catch { $('#keep-wait').textContent = 'No se pudo pintar la estampita. Probá de nuevo.'; }
}
$('#s-keep').onclick = openKeepsake;
$('#keep-qr').onclick = () => {
  keepQr = !keepQr;
  openKeepsake();
};
// Lo que pasó al guardar o compartir una imagen, contado en un aviso.
function savedToast(r, what) {
  if (r === 'saved') toast(`🖼️ ${what} guardada en tu equipo`);
  else if (r === 'hold') toast(`📲 Mantené apretada la imagen y tocá "Guardar en Fotos"`);
}
$('#keep-save').onclick = async () => {
  if (!keepBlob || !keepFor) return toast('Un segundito, la estamos pintando…');
  savedToast(await saveImage(keepBlob, `recuerdo-${fileSafe(keepFor.name)}.jpg`), 'Estampita');
};
$('#keep-share').onclick = async () => {
  if (!keepBlob || !keepFor) return toast('Un segundito, la estamos pintando…');
  const r = await shareImage(keepBlob, `recuerdo-${fileSafe(keepFor.name)}.jpg`, inviteText(keepFor, { url: true }));
  if (r === 'saved') toast('🖼️ Estampita guardada y mensaje copiado: pegalo donde quieras compartirla');
  else savedToast(r, 'Estampita');
};
// El mensaje que acompaña cada link o imagen compartida (lo que se lee en WhatsApp antes de tocar).
function inviteText(m, { url = false } = {}) {
  const link = shareUrl(m.id, { invite: true, name: shareName() });
  let text;
  if (isMine(m)) text = `Le hice un lugar a ${m.name} en un jardín de luz para recordarle 🐾 Si querés acompañarme, encendele una velita 🕯️`;
  else if (didToday('c', m.id)) text = `Encendí una vela por ${m.name} 🕯️ ¿Le encendés una vos también? Es gratis y lleva un segundo.`;
  else text = `Encendé una vela por ${m.name} 🕯️ Un jardín de luz para recordar a las mascotas que amamos 🐾`;
  return url ? `${text}\n👉 ${link}` : text;
}
async function shareLinkNow() {
  if (!current) return;
  const url = shareUrl(current.id, { invite: true, name: shareName() });
  const text = inviteText(current);
  if (navigator.share && (coarse || isIOS)) {
    try { await navigator.share({ title: `En memoria de ${current.name}`, text, url }); } catch { /* cancelado */ }
    return;
  }
  if (await copyText(`${text}\n👉 ${url}`)) toast('💌 Link copiado. Pegalo en WhatsApp o donde quieras.');
  else prompt('Copiá este link:', url);
}

$('#s-delete').onclick = async () => {
  if (!current || !confirm(`¿Quitar a ${current.name} del muro? No se puede deshacer.`)) return;
  try {
    await api.remove(current.id);
    closeSheet();
    await refresh();
    toast('La huellita fue quitada del muro.');
  } catch (err) { toast(err.message); }
};

$('#s-report').onclick = async () => {
  if (!current || current.featured) return;
  const m = current;
  hideItem('m', m.id);
  api.report({ kind: 'memorial', targetId: m.id, sid: visitor.sid }).catch(() => {});
  closeSheet();
  await refresh().catch(() => {});
  toast('Ocultamos esta huellita en tu equipo y avisamos para revisarla 🤍');
};

const IDEAS = ['Corré libre 🤍', 'Siempre en nuestro corazón', 'Gracias por tanto amor', 'Te mando un abrazo enorme', 'Que brille tu estrella 🌟', 'Nunca te vamos a olvidar', 'Fuiste el mejor compañero'];
function renderIdeas() {
  const box = $('#gb-ideas');
  box.innerHTML = '';
  [...IDEAS].sort(() => Math.random() - 0.5).slice(0, 3).forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.onclick = () => { $('#gb-form').text.value = t; };
    box.append(b);
  });
}
renderIdeas();
$('#gb-form').elements.name.value = store.get('huellita.signName') || '';

$('#gb-form').onsubmit = async (e) => {
  e.preventDefault();
  if (!current) return;
  const f = e.target;
  const text = f.text.value.trim();
  if (!text) return f.text.focus();
  const name = f.elements.name.value.trim();
  if (name) store.set('huellita.signName', name);
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    const res = await api.sign(current.id, { ...who(), name: name || visitor.name, text });
    afterGesture('words', res);
    f.text.value = '';
    f.text.blur();
    renderIdeas();
    const full = await api.get(current.id);
    current = { ...current, ...full };
    fillSheet(current);
    renderGuestbook(full.guestbook || []);
    haptic(10);
    toast('📖 Gracias. Su familia lo va a leer 🤍');
  } catch (err) { toast(err.message); }
  btn.disabled = false;
};

// ---------- sumar una mascota ----------
let addSlot = null;
let photoData = null;

function openAdd(slot = null) {
  closeModals();
  closeSheet();
  addSlot = slot;
  $('#add-error').hidden = true;
  $('#add-sub').textContent = slot !== null
    ? `Va a quedar en este lugar del muro (piso ${Math.floor(slot / SLOTS_PER_FLOOR) + 1}) para que todos puedan visitarla.`
    : 'Va a quedar en el muro para que todos puedan visitarla.';
  $('#add').showModal();
}
// Sumar sin elegir marco: en el piso donde estás (el primer lugar libre).
function addHere() {
  const f = currentFloor();
  if (f <= 0) return openAdd(null);
  const used = new Set(memorials.filter((m) => floorOf(m) === f).map((m) => m.slot));
  for (let i = 0; i < SLOTS_PER_FLOOR; i++) if (!used.has(f * SLOTS_PER_FLOOR + i)) return openAdd(f * SLOTS_PER_FLOOR + i);
  return openAdd(null);
}
$('#add-btn').onclick = () => addHere();

async function takePhoto(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Elegí una imagen (JPG, PNG o similar).');
  try {
    photoData = await resizePhoto(file, api.mode === 'local' ? 480 : 820);
    $('#photo-preview').src = photoData;
    $('#photo-preview').hidden = false;
    $('#photo-cta').hidden = true;
    $('#photo-change').hidden = false;
  } catch {
    toast('No pudimos leer esa imagen. Probá con otra.');
  }
}
$('#photo-input').onchange = (e) => takePhoto(e.target.files[0]);
{
  const drop = $('#photo-drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); takePhoto(e.dataTransfer.files[0]); });
}

async function resizePhoto(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    // Recorte a 4:5 como el marco, un poco hacia arriba (donde suelen estar las caras), sin las
    // franjas negras o blancas de las capturas de pantalla.
    const ar = 4 / 5;
    const box = contentRect(img);
    let sw = box.sw;
    let sh = box.sh;
    if (sw / sh > ar) sw = sh * ar; else sh = sw / ar;
    const k = Math.min(1, max / sh);
    const c = document.createElement('canvas');
    c.width = Math.round(sw * k);
    c.height = Math.round(sh * k);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    drawCover(g, img, 0, 0, c.width, c.height, 0.4);
    return c.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toMMDD = (v) => (v ? v.slice(5) : null);

$('#add-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const name = f.elements.name.value.trim();
  if (!name) {
    $('#add-error').textContent = 'Contanos su nombre.';
    $('#add-error').hidden = false;
    f.elements.name.focus();
    return;
  }
  const btn = $('#add-submit');
  btn.disabled = true;
  btn.textContent = 'Encendiendo su vela…';
  $('#add-error').hidden = true;
  try {
    const m = await api.create({
      name,
      species: f.species.value,
      birthday: toMMDD(f.birthday.value),
      passedDay: toMMDD(f.passedDay.value),
      message: f.message.value.trim(),
      photo: photoData,
      look: readLook($('#add-look')),
      slot: addSlot ?? undefined,
      visitor: visitor.name,
      pendingGlow: game.pendingGlow,
    });
    // Guardar el número antes de vaciar el banco (si no, el aviso decía "+0 Glow").
    const banked = game.pendingGlow;
    if (banked) setTimeout(() => showGlowToast(`✨ +${banked} Glow · tu Glow guardado ya hace brillar a ${m.name}`), 2600);
    game.clearBank();
    if (!store.get('huellita.myPet')) store.set('huellita.myPet', m.id);
    // Al ponerla en el muro le encendemos su primera vela: cuenta como la vela de hoy.
    setTimeout(() => { game.record('candle', { memorialId: m.id, isOwn: myPet()?.id === m.id, hasPet: true }); updateTodayBadge(); }, 100);
    f.reset();
    lookPicker($('#add-look'));
    photoData = null;
    $('#photo-preview').hidden = true;
    $('#photo-cta').hidden = false;
    $('#photo-change').hidden = true;
    $('#add').close();
    await refresh();
    const fresh = memorials.find((x) => x.id === m.id) || m;
    markToday('c', fresh.id);
    maybeOgCard(fresh, true);
    visit(fresh);
    setTimeout(() => releaseLantern(fresh, { burst: true }), reduced ? 100 : 1600);
    sparkle();
    haptic([10, 50, 10, 50, 20]);
    toast(`🕯️ ${fresh.name} ya tiene su lugar. Le encendimos la primera vela.`);
  } catch (err) {
    $('#add-error').textContent = err.message;
    $('#add-error').hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = '🕯️ Ponerla en el muro';
  }
};

// ---------- lista ----------
let listFilter = 'all';
function openList(filter = 'all') {
  closeModals();
  closeSheet();
  listFilter = filter;
  $('#list-search').value = '';
  renderList();
  $('#list').showModal();
}
function renderList() {
  const q = $('#list-search').value.trim().toLowerCase();
  const titles = { all: 'Todas las huellitas', waiting: 'Esperando una vela', birthday: 'Cumpleaños de hoy' };
  $('#list-title').textContent = titles[listFilter];
  $$('#list-seg button').forEach((b) => b.classList.toggle('on', b.dataset.f === listFilter));
  let list = memorials.slice();
  if (listFilter === 'waiting') list = list.filter((m) => m.candles === 0);
  if (listFilter === 'birthday') list = list.filter(isBirthday);
  if (q) list = list.filter((m) => m.name.toLowerCase().includes(q));
  list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || b.createdAt - a.createdAt);
  const grid = $('#list-grid');
  grid.innerHTML = '';
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = listFilter === 'waiting' ? 'Todas las huellitas tienen al menos una vela 🤍'
      : listFilter === 'birthday' ? 'Hoy no cumple años ninguna huellita.' : 'No encontramos huellitas con ese nombre.';
    grid.append(p);
    return;
  }
  for (const m of list.slice(0, 300)) {
    const b = document.createElement('button');
    b.className = 'card';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = photoSrc(m);
    const name = document.createElement('b');
    name.textContent = m.name;
    const s = document.createElement('small');
    s.textContent = `🕯️ ${m.candles} · ${m.slot < 0 ? 'Centro del salón' : `Piso ${floorOf(m) + 1}`}`;
    b.append(img, name, s);
    b.onclick = () => visit(m);
    grid.append(b);
  }
}
$('#list-search').oninput = renderList;
$$('#list-seg button').forEach((b) => { b.onclick = () => { listFilter = b.dataset.f; renderList(); }; });
$$('[data-list]').forEach((b) => {
  b.onclick = () => {
    b.closest('dialog')?.close();
    openList(b.dataset.list);
  };
});
const visitFeatured = () => { const f = memorials.find((m) => m.featured); if (f) visit(f); };
$$('[data-featured]').forEach((b) => { b.onclick = visitFeatured; });

// ---------- pisos, menú y modales ----------
$('#floors-btn').onclick = () => callElevator();
// Si cerrás la botonera sin elegir piso, tu personaje sale caminando de la cabina.
$('#floors').addEventListener('close', () => {
  if (insideLift) { insideLift = false; leaveLift(true); } else if (!riding) elevator?.setOpen(false);
});
$('#hub-btn').onclick = () => openHub();

// La hoja de menú: todo lo que antes estaba en la barra de abajo, con íconos grandes.
function openHub() {
  closeModals();
  hideHint();
  $('#emote-tray').hidden = true;
  syncMusicBtn();
  updateTodayBadge();
  $('#places-item').hidden = false;
  $('#train-item').hidden = !train;
  $('#market-item').hidden = !xmas;
  $('#fausto-item').hidden = !xmas || !memorials.some((m) => m.id === 'fausto');
  $('#homes-item').hidden = !xmas?.village?.ring?.length;
  $('#hub-trips').classList.toggle('four', $('#hub-trips').querySelectorAll('button:not([hidden])').length > 3);
  $('#finds-item').hidden = !Object.keys(finds).length;
  $('#stories-item').hidden = !walking && !Object.keys(told).length;
  const star = memorials.find((m) => m.featured);
  if (star) $('#hub-star').src = photoSrc(star);
  const pet = myPet();
  const mine = $('#hub-mine');
  mine.hidden = !pet;
  $('#hub-pets').classList.toggle('three', !!pet);
  if (pet) {
    mine.querySelector('img').src = photoSrc(pet);
    mine.querySelector('b').textContent = pet.name;
    mine.onclick = () => visit(pet);
  }
  const next = game.missions(todayCtx()).find((x) => !x.done);
  $('#hub-next').textContent = next ? `Ahora: ${next.label}` : 'Hiciste todos los gestos de hoy. Gracias 🤍';
  $('#hub').showModal();
  $('#hub .dlg-body').scrollTop = 0;
  haptic(6);
}
// Cualquier botón de la hoja la cierra antes de hacer lo suyo (menos la música).
$('#hub').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && b.id !== 'hub-music') $('#hub').close();
}, true);
$$('#hub [data-then]').forEach((b) => { b.onclick = () => THEN[b.dataset.then]?.(); });
$('#hub-music').onclick = () => $('#music-btn').click();

function openMenu() {
  closeModals();
  $('#opt-music').checked = isMusicOn();
  $('#opt-sounds').checked = isSoundsOn();
  $('#opt-watercolor').checked = watercolorOn();
  $('#opt-watercolor').disabled = !watercolor;
  $('#opt-navidad').checked = NAVIDAD;
  $('#row-choques').hidden = !NAVIDAD;
  $('#opt-choques').checked = store.get('huellita.choques') !== '0';
  const q = savedQuality();
  syncQualityStatus();
  $('#q-ultra').hidden = isMobile(); // Ultra es sólo para escritorio
  $$('#opt-quality button').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
  const skyMood = skyChoice();
  $$('#opt-sky button').forEach((b) => b.classList.toggle('on', b.dataset.sky === skyMood));
  $('#menu').showModal();
}
// ---------- la hora del jardín ----------
// 'auto' sigue el reloj de quien lo visita; lo demás se elige en Opciones. `?hora=18.5` la fuerza para probar.
const HOUR_TEST = parseFloat(new URLSearchParams(location.search).get('hora'));
let hourT = 20;
let nightUntil = 0; // la Nochebuena se enciende de noche, sea la hora que sea
const skyChoice = () => (store.get('huellita.sky') in MOODS ? store.get('huellita.sky') : 'auto');
let vigNow = '0.45';
let gradePass = null; // el último toque de color, sólo en Ultra
function syncHour(instant = false) {
  if (!heaven) return;
  const mood = skyChoice();
  const now = new Date();
  let h = mood === 'auto' ? now.getHours() + now.getMinutes() / 60 : MOODS[mood];
  if (HOUR_TEST >= 0) h = HOUR_TEST;
  if (performance.now() < nightUntil) h = 22;
  heaven.setHour(h, instant, mood === 'meteors');
}
$$('#opt-sky button').forEach((b) => {
  b.onclick = () => {
    const mood = b.dataset.sky || 'night';
    store.set('huellita.sky', mood);
    syncHour();
    $$('#opt-sky button').forEach((x) => x.classList.toggle('on', x.dataset.sky === mood));
    toast({ auto: '🕰️ El jardín sigue la hora de tu reloj', day: '☀️ Pleno día en el jardín', sunset: '🌅 Cielo de atardecer dorado', meteors: '🌠 Noche de estrellas fugaces' }[mood] || '🌙 Noche estrellada del jardín');
  };
});
$('#opt-music').onchange = (e) => { setMusic(e.target.checked); syncMusicBtn(); store.set('huellita.music', e.target.checked ? '1' : '0'); };
$('#opt-watercolor').onchange = (e) => {
  store.set('huellita.watercolor', e.target.checked ? '1' : '0');
  if (watercolor) watercolor.amount = e.target.checked ? 1 : 0;
};
$('#opt-choques').onchange = (e) => { store.set('huellita.choques', e.target.checked ? '1' : '0'); };
$('#opt-navidad').onchange = (e) => {
  setNavidadChoice(e.target.checked);
  toast(e.target.checked ? '🎄 Preparando la Navidad…' : '🌼 Volviendo al jardín de siempre…');
  setTimeout(() => location.reload(), 500);
};
$('#opt-sounds').onchange = (e) => { setSounds(e.target.checked); store.set('huellita.sounds', e.target.checked ? '1' : '0'); };
$$('#opt-quality button').forEach((b) => {
  b.onclick = () => {
    if (b.dataset.q === savedQuality()) return;
    saveQuality(b.dataset.q);
    toast('✨ Cambiando la calidad…');
    setTimeout(() => location.reload(), 400);
  };
});

function closeModals() {
  $$('dialog[open]').forEach((d) => d.close());
}
const THEN = {
  guide: () => openGuide(),
  farolillo: () => openFarolillo(),
  comfort: () => openComfort(),
  add: () => openAdd(null),
  featured: visitFeatured,
  help: () => $('#help').showModal(),
  places: openPlaces,
  finds: openFinds,
  stories: () => openStories(),
  remind: () => reminders.open(),
  home: () => goHome(),
  floors: () => callElevator(),
  install: () => installPrompt?.prompt(),
  photo: () => photoMode(),
  meadow: () => goMeadow(),
  train: () => goTrain(),
  homes: () => goHouses(),
  market: () => goMarket(),
  fausto: () => goFausto(),
  options: () => openMenu(),
  me: () => $('#me-chip')?.click(),
};
$$('dialog [data-close]').forEach((b) => {
  b.onclick = () => {
    b.closest('dialog').close();
    THEN[b.dataset.then]?.();
  };
});
// Tocar afuera de una hoja la cierra (afuera de verdad: el borde y el papel picado son parte de la hoja).
$$('dialog').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
}));
// El marco de cada hoja queda quieto (papel picado y cruz) y lo que se desliza es el contenido, por adentro.
$$('dialog.modal:not(.guide)').forEach((d) => {
  const body = document.createElement('div');
  body.className = 'dlg-body';
  body.append(...[...d.childNodes].filter((n) => !(n.classList?.contains('x') || n.classList?.contains('hub-grab') || n.classList?.contains('hub-head'))));
  d.append(body);
  d.classList.add('framed');
});
watchIcons();

function goHome() {
  closeSheet();
  closeModals();
  if (!controls) return;
  goFloor(0, true, true);
  teleportPlayer(SPAWN, ENTRY_LOOK);
  controls.follow();
}
$('#brand').onclick = goHome;

let toastTimer;
// `soft`: avisos que no hacen falta mientras caminás (no se muestran si la interfaz está desvanecida).
function toast(text, action = null, soft = false) {
  if (soft && sleighing) return; // volando en el trineo, sólo los avisos del viaje
  if (soft && document.body.classList.contains('moving')) return;
  const el = $('#toast');
  el.hidden = true;
  void el.offsetWidth;
  el.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { el.hidden = true; action.fn(); };
    el.append(b);
  }
  el.classList.toggle('has-action', !!action);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 5200 : 3400);
}

// Si el jardín quedó abierto mientras se publicaba una versión nueva, los pedazos que se bajan al acercarte (las termas, el tren…) ya no
// están: se ofrece actualizar. Si fue sólo un corte de internet, no dice nada (se vuelve a pedir solo).
let staleAt = -Infinity;
addEventListener('vite:preloadError', async () => {
  if (performance.now() - staleAt < 90_000) return;
  staleAt = performance.now();
  const mine = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  const page = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '');
  if (mine && page.includes('/assets/') && !page.includes(mine)) toast('🌼 Hay una versión nueva del jardín', { label: 'Actualizar', fn: () => location.reload() });
});

// La pista de arriba la maneja `firststeps.js` (sólo en las primeras visitas).
let firstSteps = null;
function hideHint() {
  if (!firstSteps?.on) $('#hint').classList.add('gone');
}
// A dónde llevan los pétalos la primera vez: de la ofrenda a la plazoleta, por la puerta del salón.
function firstGoal() {
  if (currentFloor() !== 0 || indoors?.on) return null;
  const z = PLAZA.z;
  return { x: 0, z, r: 9.5, way: [{ x: 0, z: 3 }, { x: 0, z: z - PLAZA.r - 3 }] };
}
function setupFirstSteps() {
  firstSteps = createFirstSteps({
    store, coarse, controls, hint: $('#hint'), text: $('#hint-text'), button: $('#act-btn'), action: () => actionNow, goal: firstGoal,
    busy: () => !introDone || !sheetEl.hidden || !!obit || !!document.querySelector('dialog[open]') || sleighing || !!moves?.on || !!stories?.on || !!indoors?.on || controls.held || controls.mode !== 'follow' || document.body.classList.contains('riding') || document.body.classList.contains('photo-mode'),
    trail: () => import('./scene/alebrijes.js').then((m) => m.createPetalTrail(scene, { max: 110, gap: 0.24, bold: 1.35, ground: (x, z) => (world.colliders.up ? 0 : groundY(x, z)) })),
  });
  // Ya conocía el jardín antes de que existieran los primeros pasos.
  if (store.get('huellita.welcomed') && !store.get('huellita.pasos')) firstSteps.known();
}

function timeAgo(at) {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'ahora mismo';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} días`;
}

// Así te ven los demás: ropa, color, sombrero o corona y peinado.
{
  const HUES = [8, 32, 50, 140, 176, 210, 262, 318];
  const HUE_NAMES = ['Rojo', 'Naranja', 'Amarillo', 'Verde', 'Turquesa', 'Azul', 'Violeta', 'Rosa'];
  const box = $('#me-hues');
  const outfitOf = (h) => Math.floor(Math.max(0, Math.round(h)) / 360) % 4;
  const baseOf = (h) => ((Math.round(h) % 360) + 360) % 360;
  const hatOf = (h) => baseOf(h) % 2 === 1;
  // baseHue % 8: el bit 0 es el sombrero y los bits 1-2 el peinado; floor(hue / 360) % 4 es la ropa.
  const styleOf = (h) => baseOf(h) % 8;
  const hairOf = (h) => Math.floor(styleOf(h) / 2);
  const withStyle = (h, st, out = outfitOf(h)) => out * 360 + (((baseOf(h) - styleOf(h) + st) % 360) + 360) % 360;
  const swapCharacter = (h) => {
    const old = me;
    me = createCharacter({ hue: h, light: tierName !== 'low', glow: NAVIDAD ? 0.55 : 1.8 });
    me.group.position.copy(old.group.position);
    me.group.rotation.y = old.group.rotation.y;
    old.group.parent?.remove(old.group);
    old.dispose();
    scene.add(me.group);
    spirits?.sparkle(me.group.position.clone().setY(1));
    me.wave();
  };
  const paintChip = () => {
    const col = `hsl(${baseOf(visitorHue)} 55% 46%)`;
    if ($('#me-initial')) $('#me-initial').style.background = col;
    if ($('#top-me-initial')) $('#top-me-initial').style.background = col;
  };
  paintChip();
  const setHue = (h) => {
    visitorHue = h;
    paintChip();
    store.set('huellita.hue', String(h));
    if (me) swapCharacter(h);
    heartbeat();
  };
  const setVisitorName = (raw) => {
    const clean = String(raw || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!clean || clean === visitor.name) return;
    visitor.name = clean;
    store.set('huellita.name', clean);
    store.set('huellita.signName', clean);
    if ($('#gb-form')?.elements?.name) $('#gb-form').elements.name.value = clean;
    syncVisitorChips();
    heartbeat();
  };
  const nameIn = $('#me-name-input');
  if (nameIn) {
    nameIn.addEventListener('input', (e) => {
      const clean = e.target.value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
      if (clean) {
        visitor.name = clean;
        store.set('huellita.name', clean);
        store.set('huellita.signName', clean);
        if ($('#gb-form')?.elements?.name) $('#gb-form').elements.name.value = clean;
        syncVisitorChips();
      }
    });
    nameIn.addEventListener('change', (e) => setVisitorName(e.target.value));
  }
  $('#me-dialog')?.addEventListener('close', () => {
    if (nameIn?.value) setVisitorName(nameIn.value);
  });
  for (const h of HUES) {
    const l = document.createElement('label');
    const i = document.createElement('input');
    i.type = 'radio';
    i.name = 'me-hue';
    i.value = String(h);
    const sp = document.createElement('span');
    sp.className = 'swatch';
    sp.style.setProperty('--c', `hsl(${h} 55% 46%)`);
    sp.setAttribute('aria-label', HUE_NAMES[HUES.indexOf(h)]);
    sp.title = HUE_NAMES[HUES.indexOf(h)];
    l.append(i, sp);
    i.onchange = () => setHue(withStyle(h, styleOf(visitorHue), outfitOf(visitorHue)));
    box.append(l);
  }
  $$('input[name="me-outfit"]').forEach((i) => {
    i.onchange = () => setHue(withStyle(visitorHue, styleOf(visitorHue), Number(i.value)));
  });
  $$('input[name="me-head"]').forEach((i) => {
    i.onchange = () => setHue(withStyle(visitorHue, hairOf(visitorHue) * 2 + (i.value === 'hat' ? 1 : 0)));
  });
  $$('input[name="me-hair"]').forEach((i) => {
    i.onchange = () => setHue(withStyle(visitorHue, Number(i.value) * 2 + (hatOf(visitorHue) ? 1 : 0)));
  });
  const openMeDialog = () => {
    closeModals();
    syncVisitorChips();
    if (nameIn) nameIn.value = visitor.name;
    $$('input[name="me-hue"]').forEach((i) => { i.checked = Math.abs(Number(i.value) - (baseOf(visitorHue) - styleOf(visitorHue))) <= 8; });
    $$('input[name="me-outfit"]').forEach((i) => { i.checked = Number(i.value) === outfitOf(visitorHue); });
    $$('input[name="me-head"]').forEach((i) => { i.checked = (i.value === 'hat') === hatOf(visitorHue); });
    $$('input[name="me-hair"]').forEach((i) => { i.checked = Number(i.value) === hairOf(visitorHue); });
    $('#me-dialog').showModal();
  };
  $('#me-chip').onclick = openMeDialog;
  if ($('#top-me-chip')) $('#top-me-chip').onclick = openMeDialog;
}

function syncMusicBtn() {
  $('#music-btn').setAttribute('aria-pressed', String(isMusicOn()));
  $('#hub-music').setAttribute('aria-pressed', String(isMusicOn()));
  $('#hub-music').textContent = isMusicOn() ? '🎵' : '🔇';
}
$('#music-btn').onclick = () => {
  setMusic(!isMusicOn());
  store.set('huellita.music', isMusicOn() ? '1' : '0');
  syncMusicBtn();
  toast(isMusicOn() ? '🎵 Música encendida' : 'Música apagada');
};

// ---------- actividad en vivo ----------
const VERBS = {
  created: (e) => `🤍 ${e.visitor} le dio un lugar a ${e.petName}`,
  candle: (e) => `🕯️ ${e.visitor} encendió una vela por ${e.petName}`,
  flower: (e) => `🌸 ${e.visitor} dejó una flor para ${e.petName}`,
  guestbook: (e) => `📖 ${e.visitor} firmó el libro de ${e.petName}`,
  eternal: (e) => `✨ ${e.visitor} encendió la luz eterna de ${e.petName}`,
  altar: (e) => `🌼 ${e.visitor} puso a ${e.petName} en la ofrenda`,
  diary: (e) => `📖 La familia de ${e.petName} escribió una página en su diario`,
  thanks: (e) => `🤍 La familia de ${e.petName} agradece las velas encendidas`,
  gift: (e) => `🎁 ${e.visitor} le dejó ${e.gift?.split(' ')[0] || 'un regalito'} a ${e.petName}`,
  hug: (e) => `🫂 ${e.visitor} le mandó un abrazo a la familia de ${e.petName}`,
};
const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '');
let tickerTimer;
function showTick(e) {
  const box = $('#ticker');
  box.innerHTML = '';
  const b = document.createElement('button');
  b.className = 'tick';
  b.textContent = `${VERBS[e.type]?.({ ...e, visitor: `${e.visitor}${e.country ? ` ${flag(e.country)}` : ''}` }) || ''} `;
  const small = document.createElement('small');
  small.textContent = `· ${timeAgo(e.at)}`;
  b.append(small);
  b.onclick = () => {
    const m = memorials.find((x) => x.id === e.memorialId);
    if (m) visit(m);
  };
  box.append(b);
  clearTimeout(tickerTimer);
  tickerTimer = setTimeout(() => { box.innerHTML = ''; }, 7_000);
}

// Un solo pedido periódico (el "latido"): dice dónde está tu personaje y trae a los demás visitantes
// y lo que pasó desde la última vez. Cada 12 s si estás solo y cada 5 s si hay más gente; nada si la
// pestaña está oculta. Así la base de datos gasta 3 comandos por latido (ver server/store.js).
let firstPoll = true;
let lastFull = Date.now();

// Aplica las novedades sin volver a pedir todas las huellitas (los eventos traen los contadores).
async function applyEvents(list) {
  const fresh = list.filter((e) => e.seq > seq);
  if (!fresh.length) return;
  if (firstPoll) {
    firstPoll = false;
    const last = fresh[fresh.length - 1];
    if (last && Date.now() - last.at < 3 * 3600_000) showTick(last);
    return;
  }
  // Lo que hice yo no me lo avisa (el diario se firma "La familia": es mío si tengo su permiso).
  const others = fresh.filter((e) => e.visitor !== visitor.name && !(e.type === 'diary' && myTokens()[e.memorialId]));
  if (!others.length) return;
  others.forEach((e, i) => setTimeout(() => showTick(e), i * 2600));
  let needFull = false;
  for (const e of others) {
    const m = memorials.find((x) => x.id === e.memorialId);
    if (!m) { needFull = needFull || e.type === 'created'; continue; }
    if (Number.isFinite(e.c)) m.candles = e.c;
    if (Number.isFinite(e.f)) m.flowers = e.f;
    if (e.type === 'guestbook') m.guestbookCount = (m.guestbookCount || 0) + 1;
    if (e.type === 'eternal' || e.type === 'diary') needFull = true;
  }
  if (needFull) await refresh().catch(() => {});
  else {
    hall?.render(memorials);
    renderStats({ memorials: memorials.length, candles: memorials.reduce((a, m) => a + (m.candles || 0), 0), flowers: memorials.reduce((a, m) => a + (m.flowers || 0), 0) });
    if (others.some((e) => e.type === 'altar')) api.altar().then(({ ids }) => hall?.setAltar(ids.map((id) => memorials.find((m) => m.id === id)).filter(Boolean))).catch(() => {});
  }
  for (const e of others) {
    const m = memorials.find((x) => x.id === e.memorialId);
    if (!m) continue;
    if (e.type === 'candle' || e.type === 'created') releaseLantern(m);
    const key = hall && offerFx ? hall.memorialKey(m) : null;
    if (key === null || reduced) continue;
    if (e.type === 'flower') offerFx.petalBurst(hall.offerPos(key, 'flower'), 26);
    else if (e.type === 'gift') { const at = hall.offerPos(key, 'gift'); offerFx.ring(at, [1.8, 1.5, 0.7], 0.4); offerFx.burst(at, [1.8, 1.4, 0.8], 16, 1); }
    else if (e.type === 'hug') { const at = hall.offerPos(key, 'photo'); offerFx.hug(at.clone().add(new THREE.Vector3(0, -0.9, 0)), at); }
  }
  // Si tenés abierta la ficha de esa huellita, se actualiza entera (libro, regalitos).
  if (current && others.some((e) => e.memorialId === current.id)) {
    try {
      const full = await api.get(current.id);
      if (current?.id === full.id) { current = { ...current, ...full }; fillSheet(current); renderGuestbook(full.guestbook || []); }
    } catch { /* se ve igual */ }
  }
}

let pendingGesture = null;
let hbTimer;
async function heartbeat() {
  clearTimeout(hbTimer);
  let next = 12_000;
  if (!document.hidden && api) {
    try {
      const pos = controls?.player.pos || SPAWN;
      const g = pendingGesture;
      pendingGesture = null;
      const r = await api.heartbeat({
        sid: visitor.sid, visitor: visitor.name, hue: visitorHue,
        x: pos.x, z: pos.z, ry: controls?.player.heading ?? 0, fl: currentFloor(), ...(g || {}),
        ...(walking ? { pet: { n: walking.name, sp: walking.species, ...(walking.look || {}), ...(walking.featured ? { id: walking.id } : {}) } } : {}),
        since: seq,
      });
      $('#here').textContent = Math.max(1, r.here);
      // Sólo se ven quienes están en tu mismo piso.
      avatars?.update((r.others || []).filter((o) => (o.fl || 0) === currentFloor()));
      spirits?.setRemote(avatars?.list() || []);
      if ((r.others || []).length) next = 5_000;
      if (r.events) await applyEvents(r.events);
      if (Number.isFinite(r.seq)) seq = Math.max(seq, r.seq);
      firstPoll = false;
    } catch { /* reintenta en el próximo latido */ }
  }
  hbTimer = setTimeout(heartbeat, next);
}
// Una recarga completa cada tanto (por si alguien editó o quitó una huellita).
setInterval(() => { if (!document.hidden && api && Date.now() - lastFull > 10 * 60_000) refresh().catch(() => {}); }, 60_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !api) return;
  heartbeat();
  if (Date.now() - lastFull > 3 * 60_000) refresh().catch(() => {});
});

// ---------- la hora de las velas (21 h) ----------
const candleHourKey = () => `huellita.ch.${new Date().toDateString()}`;
function checkCandleHour() {
  const d = new Date();
  const show = d.getHours() === 21 && d.getMinutes() < 30 && !store.get(candleHourKey());
  $('#candle-hour').hidden = !show;
  if (show && api) {
    api.night().then((n) => {
      const el = $('#candle-hour > div');
      const extra = n.candles ? ` <b>${n.candles} ${n.candles === 1 ? 'vela' : 'velas'}${n.countries > 1 ? ` de ${n.countries} países` : ''} esta noche.</b>` : '';
      el.innerHTML = `<b>🕯️ La hora de las velas.</b> <span class="more">Cada noche a las 21, quienes visitan el jardín encienden una vela al mismo tiempo.</span>${extra}`;
    }).catch(() => {});
  }
}
function dismissCandleHour() {
  $('#candle-hour').hidden = true;
  store.set(candleHourKey(), '1');
}
$('#candle-hour-x').onclick = dismissCandleHour;
$('#candle-hour-btn').onclick = () => {
  dismissCandleHour();
  const waiting = memorials.filter((m) => m.candles === 0);
  const m = waiting.length ? pick(waiting) : memorials.find((x) => x.featured) || pick(memorials);
  if (m) visit(m);
};

// ---------- instalar como app ----------
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#install-item').hidden = false;
});

// ---------- Glow, gestos del día y celebraciones ----------
function showGlowToast(text) {
  const el = $('#glow-toast');
  el.hidden = true;
  void el.offsetWidth;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(showGlowToast.t);
  showGlowToast.t = setTimeout(() => { el.hidden = true; }, 2700);
}

// ---------- gestos en 3D ----------
// Tu personaje se vuelve hacia la ofrenda, extiende los brazos (o se abraza) y el gesto sale de su
// mano hasta el lugar justo: la vela, el jarrito de flores o la repisa de los regalitos.
// Devuelve false si esa huellita no está a la vista (otro piso), para usar el efecto simple.
function offerGesture(m, kind, run) {
  if (!hall || !offerFx || !controls || !m) return false;
  const key = hall.memorialKey(m);
  if (key === null) return false;
  const to = hall.offerPos(key, kind === 'hug' ? 'photo' : kind);
  if (!to) return false;
  const P = controls.player;
  const near = me && P.pos.distanceTo(to) < 10;
  if (near) {
    // Girar despacito hacia el marco.
    const want = Math.atan2(to.x - P.pos.x, to.z - P.pos.z);
    const from0 = P.heading;
    const d = Math.atan2(Math.sin(want - from0), Math.cos(want - from0));
    const t0 = performance.now();
    const turn = () => {
      const k = Math.min(1, (performance.now() - t0) / 280);
      if (!P.moving) P.heading = from0 + d * k;
      if (k < 1) requestAnimationFrame(turn);
    };
    turn();
    if (kind === 'hug') me.hug(); else me.offer();
  }
  const go = () => {
    let from;
    if (near && kind === 'hug') from = P.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
    else if (near) from = me.handWorld(new THREE.Vector3()).add(new THREE.Vector3(0, 0.1, 0));
    else {
      const dir = camera.getWorldDirection(new THREE.Vector3());
      from = camera.position.clone().addScaledVector(dir, 0.9).add(new THREE.Vector3(0, -0.35, 0));
    }
    run(from, to, () => {});
  };
  if (reduced) { offerFx.ring(to, [1.6, 1.1, 0.5], 0.5); return true; }
  setTimeout(go, near ? (kind === 'hug' ? 450 : 420) : 0);
  return true;
}

function floatFromCurrent(ch) {
  if (!avatars || !current || !hall) return;
  const key = hall.memorialKey(current);
  const at = key !== null ? hall.worldPos(key) : controls.player.pos.clone().setY(1.6);
  avatars.floatAt(ch, at.clone().add(new THREE.Vector3(0, -0.2, 0)));
}

// Invitación a llevarla en la pantalla de inicio (como el original, pero a nuestro modo): después
// del primer gesto, una sola vez cada dos semanas. En iPhone explica cómo hacerlo desde Compartir.
const reminders = createReminders({
  api: () => api, $, store, toast, haptic, sid: visitor.sid,
  // Las tuyas, las destacadas y la que estés mirando.
  pets: (extra) => memorials.filter((m) => m.featured || isMine(m) || m.id === extra),
  mine: (m) => isMine(m),
});
navigator.serviceWorker?.addEventListener('message', (e) => {
  const id = e.data?.open?.match?.(/^\/h\/([\w-]{3,24})$/)?.[1];
  const m = id && memorials.find((x) => x.id === id);
  if (m) visit(m);
});
function maybeInstallCard() {
  if (maybeInstallCard.done) return;
  maybeInstallCard.done = true;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const until = Number(store.get('huellita.installNo') || 0);
  if (standalone || Date.now() < until) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
  if (!installPrompt && !ios) return;
  $('#install-hint').textContent = ios && !installPrompt ? 'Tocá Compartir (el cuadrado con la flechita) y después “Agregar a inicio”.' : 'Abrila con un toque, como una app, y volvé a visitarlos cuando quieras.';
  $('#install-yes').hidden = !installPrompt;
  // Recién cuando volvés al jardín: arriba de una huellita le tapaba el nombre y las palabras de su familia.
  const show = () => {
    const c = document.body.classList;
    if (document.querySelector('dialog[open]') || ['sheet-open', 'obit-mode', 'sleighing', 'escena', 'en-tren', 'story'].some((k) => c.contains(k))) return setTimeout(show, 1500);
    $('#install-card').hidden = false;
  };
  setTimeout(show, 3500);
}
$('#install-yes').onclick = async () => {
  $('#install-card').hidden = true;
  try { await installPrompt?.prompt(); } catch { /* el navegador no quiso */ }
};
$('#install-no').onclick = () => {
  $('#install-card').hidden = true;
  store.set('huellita.installNo', String(Date.now() + 14 * 86400_000));
};

function afterGesture(kind, r, { bonus = 0 } = {}) {
  maybeInstallCard();
  const target = r.memorial || current;
  const pet = myPet();
  const isOwn = !!pet && target?.id === pet.id;
  const g = r.glow;
  if (g?.gained) {
    const pm = memorials.find((x) => x.id === g.to);
    const before = stageOf((g.total || 0) - g.gained).index;
    if (pm) { pm.glow = g.total; hall?.render(memorials); }
    const after = stageOf(g.total || 0);
    const msg = r.firstLight ? `✨ +${g.gained} Glow · fuiste su primera luz 🤍` : `✨ +${g.gained} Glow · ${pm?.name || 'tu mascota'} brilla un poco más`;
    setTimeout(() => showGlowToast(msg), 700);
    if (after.index > before) {
      setTimeout(() => { confetti(['✨', '⭐', '🤍']); toast(`${after.icon} ¡${pm?.name || 'Tu mascota'} ahora es ${after.name}!`); }, 1500);
    }
  } else if (!pet) {
    const n = game.bank(kind, bonus);
    if (n) setTimeout(() => showGlowToast(`✨ +${n} Glow · guardado para tu mascota`), 700);
  }
  const done = game.record(kind, { memorialId: target?.id, isOwn, isFeatured: !!target?.featured, hasPet: !!pet });
  updateTodayBadge();
  if (done) {
    setTimeout(() => {
      confetti(['🌸', '✨', '🤍', '🕯️', '🐾']);
      haptic([20, 60, 20, 60, 40]);
      sparkle();
      toast('🤍 Completaste los gestos de hoy. Gracias por tanto cariño.');
    }, 1800);
  }
}

function confetti(chars) {
  const box = $('#confetti');
  for (let i = 0; i < 26; i++) {
    const sp = document.createElement('span');
    sp.textContent = pick(chars);
    sp.style.setProperty('--x', `${Math.random() * 100}vw`);
    sp.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
    sp.style.setProperty('--r', `${(Math.random() - 0.5) * 540}deg`);
    sp.style.setProperty('--s', `${16 + Math.random() * 18}px`);
    sp.style.setProperty('--d', `${2.4 + Math.random() * 1.6}s`);
    sp.style.setProperty('--delay', `${Math.random() * 0.5}s`);
    box.append(sp);
    setTimeout(() => sp.remove(), 4800);
  }
}

const todayCtx = () => ({ hasPet: !!myPet(), featuredName: featuredDef?.name || 'Luca' });
function updateTodayBadge() {
  const p = game.progress(todayCtx());
  $$('.today-count').forEach((el) => {
    el.textContent = `${p.done}/${p.total}`;
    el.classList.toggle('full', p.done === p.total);
  });
  const hb = $('#hub-btn');
  hb.style.setProperty('--ring', String(Math.round((p.done / Math.max(1, p.total)) * 100)));
  $('#hub-ring').style.strokeDasharray = `${Math.round((p.done / Math.max(1, p.total)) * 100)} 100`;
  hb.classList.toggle('full', p.done === p.total);
  hb.classList.toggle('zero', p.done === 0);
  hb.setAttribute('aria-label', `Menú (gestos de hoy: ${p.done} de ${p.total})`);
}

function renderToday() {
  const pet = myPet();
  const box = $('#pet-glow');
  if (pet) {
    const st = stageOf(pet.glow || 0);
    const pct = st.next ? Math.round(((pet.glow - st.min) / (st.next.min - st.min)) * 100) : 100;
    box.innerHTML = `<img alt="" /><div><div class="stage">${st.icon} ${''}</div><small></small><div class="bar"><i style="width:${pct}%"></i></div>
      <div class="stages">${STAGES.map((x, i) => `<span class="${i <= st.index ? 'on' : ''}" title="${x.name}">${x.icon}</span>`).join('')}</div></div>
      <button class="btn soft small" data-go-pet>Visitar a mi mascota</button>`;
    box.querySelector('img').src = photoSrc(pet);
    box.querySelector('.stage').textContent = `${st.icon} ${pet.name} · ${st.name}`;
    box.querySelector('small').textContent = st.next ? `${pet.glow || 0} de Glow · faltan ${st.toNext} para ${st.next.icon} ${st.next.name}` : `${pet.glow} de Glow · brilla como una constelación`;
    box.querySelector('[data-go-pet]').onclick = () => visit(pet);
  } else {
    box.innerHTML = `<div style="font-size:40px;text-align:center">🏮</div><div><div class="stage">Tu Glow te espera</div>
      <small>Tenés ${game.pendingGlow} de Glow guardado. Cuando sumes a tu mascota, la va a hacer brillar.</small></div>
      <button class="btn primary small" data-add-pet>🐾 Sumar a mi mascota</button>`;
    box.querySelector('[data-add-pet]').onclick = () => openAdd(null);
  }
  $('#reach').hidden = !lightReach;
  $('#reach').textContent = `✨ Tu luz llegó a ${lightReach} ${lightReach === 1 ? 'persona' : 'personas'}: encendieron una vela gracias a tus invitaciones.`;
  const st = game.streak;
  const n = st.last ? st.n : 0;
  $('#streak').innerHTML = `<span>🌙</span><span>${n <= 1 ? 'Primera noche en el jardín' : `${n} noches seguidas`}</span><span class="moons">${'●'.repeat(Math.min(7, n))}${'○'.repeat(Math.max(0, 7 - n))}</span>`;
  const ul = $('#missions');
  ul.innerHTML = '';
  for (const mi of game.missions(todayCtx())) {
    const li = document.createElement('li');
    li.className = mi.done ? 'done' : '';
    li.innerHTML = `<span class="ic">${mi.icon}</span><div><b></b>${mi.sub ? '<small></small>' : ''}</div><span class="check">${mi.done ? '✓' : ''}</span>`;
    li.querySelector('b').textContent = mi.label;
    if (mi.sub) li.querySelector('small').textContent = mi.sub;
    if (!mi.done) {
      li.style.cursor = 'pointer';
      li.onclick = () => goMission(mi.id);
    }
    ul.append(li);
  }
  const need = $('#need-light');
  need.innerHTML = '';
  const waiting = needLight();
  if (!waiting.length) {
    need.innerHTML = '<p class="empty-light">Todas las huellitas tienen su vela esta noche 🤍</p>';
  }
  for (const m of waiting) {
    const b = document.createElement('button');
    const img = document.createElement('img');
    img.alt = '';
    img.src = photoSrc(m);
    const nm = document.createElement('b');
    nm.textContent = m.name;
    b.append(img, nm);
    b.onclick = () => visit(m);
    need.append(b);
  }
}

function needLight() {
  const mine = new Set(myMemorials().map((m) => m.id));
  return memorials.filter((m) => !mine.has(m.id) && !didToday('c', m.id))
    .sort((a, b) => a.candles - b.candles || b.createdAt - a.createdAt).slice(0, 12);
}

function goMission(id) {
  $('#today').close();
  const pet = myPet();
  const others = needLight();
  if (id === 'own') return visit(pet || memorials.find((m) => m.featured));
  const target = others[0] || memorials.find((m) => m.featured);
  if (target) visit(target);
  if (id === 'gift') setTimeout(() => openGifts(), 900);
}

$$('[data-today]').forEach((b) => { b.onclick = () => { closeModals(); closeSheet(); renderToday(); $('#today').showModal(); }; });

// ---------- regalitos ----------
let giftTab = 'Comida';
function openGifts() {
  if (!current) return;
  if (didToday('g', current.id)) return toast(`🎁 Ya le dejaste un regalito a ${current.name} hoy. Volvé mañana 🤍`);
  $('#gifts-sub').textContent = `Elegí uno para ${current.name}. Podés dejarle uno por día.`;
  const tabs = $('#gift-tabs');
  tabs.innerHTML = '';
  for (const t of Object.keys(GIFTS)) {
    const b = document.createElement('button');
    b.textContent = t;
    b.className = t === giftTab ? 'on' : '';
    b.onclick = () => { giftTab = t; openGifts(); };
    tabs.append(b);
  }
  const grid = $('#gift-grid');
  grid.innerHTML = '';
  for (const gft of GIFTS[giftTab]) {
    const [emo, ...rest] = gft.split(' ');
    const b = document.createElement('button');
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('i').textContent = emo;
    if (GIFT_EMOJIS.includes(emo)) thumb(renderer, `g:${emo}`, () => giftMesh(emo), b.querySelector('i'));
    b.querySelector('span').textContent = rest.join(' ').replace(/^(Un|Una|Unos|Unas) (?!poco)/, '').replace(/^./, (c) => c.toUpperCase());
    b.onclick = () => leaveGift(gft);
    grid.append(b);
  }
  if (!$('#gifts').open) $('#gifts').showModal();
}
async function leaveGift(gft) {
  $('#gifts').close();
  if (!current) return;
  try {
    const r = await api.gift(current.id, who(), gft);
    markToday('g', r.memorial.id);
    if (r.already) return toast(`🎁 Ya le dejaste un regalito a ${r.memorial.name} hoy. Volvé mañana 🤍`);
    const emo = gft.split(' ')[0];
    const gm = r.memorial;
    const gkey = hall?.memorialKey(gm) ?? null;
    if (gkey !== null) hall.holdGift(gkey, true);
    updateMemorial(r.memorial);
    const full = await api.get(r.memorial.id).catch(() => null);
    if (full && current?.id === full.id) { current = { ...current, ...full }; fillSheet(current); }
    const flew = offerGesture(gm, 'gift', (from, to, done) => offerFx.gift(emo, from, to, hall.giftScale(gkey), () => { hall.holdGift(gkey, false); done(); }));
    if (!flew) { if (gkey !== null) hall.holdGift(gkey, false); floatFromCurrent(emo); }
    tick();
    haptic(12);
    toast(`🎁 ${r.memorial.name} ya tiene tu ${gft.split(' ').slice(2).join(' ') || 'regalito'} 🤍`);
    afterGesture('gift', r);
  } catch (err) { toast(err.message); }
}
$('#s-gift').onclick = openGifts;

$('#s-hug').onclick = async () => {
  if (!current) return;
  try {
    const r = await api.hug(current.id, who());
    markToday('h', r.memorial.id);
    fillSheet(current);
    if (r.already) return toast(`🫂 Ya le mandaste un abrazo a la familia de ${r.memorial.name} hoy 🤍`);
    if (!offerGesture(r.memorial, 'hug', (from, to, done) => { offerFx.hug(from, to); setTimeout(done, 1200); })) floatFromCurrent('🫂');
    haptic([8, 30, 8]);
    toast(`🫂 Tu abrazo en silencio llegó a la familia de ${r.memorial.name}`);
    afterGesture('hug', r);
  } catch (err) { toast(err.message); }
};

$('#s-mine').onclick = () => {
  if (!current) return;
  store.set('huellita.myPet', current.id);
  fillSheet(current);
  updateTodayBadge();
  toast(`🐾 Ahora tus gestos hacen brillar a ${current.name}`);
};

// ---------- frasco de gracias ----------
const JAR_IDEAS = ['esperarme siempre en la puerta', 'cada siesta juntos', 'enseñarme a querer sin condiciones', 'los paseos de la tarde', 'acompañarme en los días tristes'];
async function openJar() {
  closeModals();
  closeSheet();
  const box = $('#jar-notes');
  box.innerHTML = '<p>…</p>';
  const ideas = $('#jar-ideas');
  ideas.innerHTML = '';
  [...JAR_IDEAS].sort(() => Math.random() - 0.5).slice(0, 3).forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `…${t}`;
    b.onclick = () => { $('#jar-form').text.value = t; };
    ideas.append(b);
  });
  $('#jar').showModal();
  try {
    const j = await api.jar();
    cozy?.setJarCount(j.count);
    renderJar(j);
  } catch { box.innerHTML = ''; }
}
function renderJar(j) {
  const box = $('#jar-notes');
  box.innerHTML = '';
  if (!j.notes.length) box.innerHTML = '<p>Todavía está vacío. ¿Ponés la primera estrellita?<small>— el jardín</small></p>';
  for (const n of j.notes.slice(0, 30)) {
    const p = document.createElement('p');
    p.textContent = `Gracias por ${n.text}`;
    const sm = document.createElement('small');
    sm.textContent = `— ${n.who} · ${timeAgo(n.at)}`;
    p.append(sm);
    box.append(p);
  }
  $('#jar-count').textContent = `${j.count} ${j.count === 1 ? 'estrellita' : 'estrellitas'} de gracias`;
}
$('#jar-form').onsubmit = async (e) => {
  e.preventDefault();
  const text = e.target.text.value.trim().replace(/^gracias por\s*/i, '').replace(/^…/, '');
  if (text.length < 3) return;
  try {
    const r = await api.jarAdd(text, visitor.name);
    e.target.reset();
    cozy?.setJarCount(r.count);
    renderJar(await api.jar());
    if (lanterns && cozy) lanterns.burst(cozy.jarWorldPos());
    sparkle();
    haptic(12);
    toast('🫙 Tu gracias ya brilla en el frasco 🤍');
  } catch (err) { toast(err.message); }
};
$$('[data-jar]').forEach((b) => { b.onclick = () => { b.closest('dialog')?.close(); openJar(); }; });

// ---------- gestos y frases en el jardín ----------
{
  const tray = $('#emote-tray');
  const em = $('#emotes');
  // Los que se hacen con el cuerpo, con su nombre abajo.
  for (const mv of MOVE_LIST) {
    const b = document.createElement('button');
    b.dataset.move = mv.id;
    b.innerHTML = `<i>${mv.e}</i><span>${mv.lbl}</span>`;
    b.onclick = () => { tray.hidden = true; if (gestures?.do(mv.id)) { pendingGesture = { emote: mv.e }; heartbeat(); haptic(8); updateAction(); } };
    $('#moves').append(b);
  }
  for (const e of EMOTES.filter((x) => x !== '❄️' && !MOVES.includes(x))) {
    const b = document.createElement('button');
    b.textContent = e;
    b.onclick = () => gesture({ emote: e });
    em.append(b);
  }
  const sy = $('#sayings');
  for (const t of SAYINGS.filter((x) => x.length > 2)) {
    const b = document.createElement('button');
    b.textContent = t;
    b.onclick = () => gesture({ say: t });
    sy.append(b);
  }
  // Sentado en un banco, en el trineo o patinando no hay lugar para esos: quedan los de siempre.
  const openTray = (v = tray.hidden) => {
    if (v) {
      const can = canMove();
      $('#moves').hidden = !can;
      if (can) $('#moves [data-move="paw"]').hidden = !(walking && spirits?.companion && !spirits.companion.d.orb);
    }
    tray.hidden = !v;
  };
  $('#emote-btn').onclick = () => { openTray(); haptic(6); };
  canvas.addEventListener('pointerdown', () => { tray.hidden = true; });
  // Atajo: mantener apretado el botón de acción abre siempre los gestos.
  let pressT = 0;
  const act = $('#act-btn');
  act.addEventListener('pointerdown', () => { pressT = setTimeout(() => { pressT = -1; openTray(true); haptic(10); }, 520); });
  const clear = () => { if (pressT > 0) clearTimeout(pressT); };
  act.addEventListener('pointerup', clear);
  act.addEventListener('pointercancel', clear);
  act.addEventListener('pointerleave', clear);
  act.onclick = () => {
    if (pressT === -1) { pressT = 0; return; }
    haptic(8);
    firstSteps?.pressed();
    const c = actionNow;
    if (!c || c.kind === 'gestures') { openTray(); return; }
    tray.hidden = true;
    c.run();
  };
}
// ¿El toque cayó sobre tu personaje? (`ndc` es el último toque; se compara con la caja del cuerpo en pantalla.)
const meLo = new THREE.Vector3();
const meHi = new THREE.Vector3();
function tappedMe() { return !!me?.group && tappedOn(me.group.position, 1.75, 0.2); }
function tappedOn(at, tall, wide) {
  meLo.copy(at).project(camera);
  meHi.copy(at).setY(at.y + tall).project(camera);
  if (meLo.z > 1) return false;
  const h = meHi.y - meLo.y;
  return h > 0 && ndc.y > meLo.y && ndc.y < meHi.y && Math.abs(ndc.x - (meLo.x + meHi.x) / 2) * camera.aspect < h * wide;
}
// Los gestos de cuerpo entero (gestures.js): tu personaje y tu mascota.
let gestures = null;
const canMove = () => !!(gestures && introDone && me && !me.sitting && !sleighing && !mount?.ridden && !controls.skating && !controls.gliding && !indoors?.on && !stories?.on && !obit && !moves?.on
  && !train?.riding && !document.body.classList.contains('riding') && ['follow', 'focus'].includes(controls.mode) && !(world.colliders.up ? 0 : wadeDepth(controls.player.pos.x, controls.player.pos.z) > 0.01));
function setupGestures() {
  gestures = createGestures({
    controls, camera, colliders: world.colliders, spirits, moves, haptic, reduced, getMe: () => me,
    say: (msg) => toast(msg, null, true),
    sound: { heart: () => heart(), kiss: () => starChime(2) },
    snow: (x, z) => !!xmas?.snowyAt?.(x, z),
    sky: {
      night: () => (world.colliders.up ? 0 : 1 - heaven.day),
      covered: () => insideHall(controls.player.pos.x, controls.player.pos.z, 0.6),
      wish: (cam) => { const d = cam.getWorldDirection(new THREE.Vector3()); if (heaven.wish(Math.atan2(d.x, d.z))) starChime(1); },
    },
    fx: {
      free: () => sheetEl.hidden && !obit && !sleighing && !document.body.classList.contains('riding'),
      sparkle: (v, n) => spirits.sparkle(v, new THREE.Color(1.7, 1.2, 0.8), n),
      rise: (v, h) => offerFx.hug(v, new THREE.Vector3(v.x + Math.sin(h) * 1.6, v.y + 3.4, v.z + Math.cos(h) * 1.6)),
      angel: (x, z, h) => xmas?.angel?.(x, z, h),
    },
  });
}
function gesture(g) {
  $('#emote-tray').hidden = true;
  pendingGesture = g;
  heartbeat();
  haptic(8);
  if (g.emote && avatars && controls) {
    me?.wave();
    avatars.floatAt(g.emote, controls.player.pos.clone().setY(1.7));
  }
  if (g.say) {
    const d = document.createElement('div');
    d.className = 'self-say';
    d.textContent = `💬 ${g.say}`;
    document.body.append(d);
    setTimeout(() => d.remove(), 3100);
  }
}
$('#opt-quiet').checked = store.get('huellita.quiet') === '1';
$('#opt-quiet').onchange = (e) => {
  store.set('huellita.quiet', e.target.checked ? '1' : '0');
  if (avatars) avatars.visible = !e.target.checked;
  toast(e.target.checked ? '🙈 Modo tranquilo: ahora sólo estás vos.' : 'Volvés a ver a los demás visitantes.');
};

// ---------- palanca invisible (celular) ----------
// La maneja controls.js: acá sólo se dibuja donde apoyaste el pulgar. La primera vez se ve una
// "palanca fantasma" que enseña dónde va el dedo; después de usarla una vez, no aparece más.
function setupStick() {
  const joy = $('#joy');
  const knob = joy.querySelector('i');
  const ghost = $('#joy-ghost');
  const learned = () => store.get('huellita.stick') === '1';
  if (coarse && !learned()) ghost.hidden = false;
  controls.iceAt = (x, z) => (world.colliders.up ? !!skyland?.ice(x, z) : onIce(x, z));
  controls.stickZone = (x, y) => {
    if (!coarse || !sheetEl.hidden || document.body.classList.contains('intro') || document.body.classList.contains('photo-mode')) return false;
    const w = innerWidth;
    const h = innerHeight;
    if (train?.riding) return false; // viajando no se maneja: con cualquier dedo se mira alrededor
    if (sleighing) return y > h * 0.14 && y < h - 20; // en el trineo, la palanca sale en cualquier lado
    return x < w * (w > h ? 0.42 : 0.5) && y > h * 0.22 && y < h - 30;
  };
  controls.onStick((ev) => {
    if (ev.type === 'start') {
      joy.style.left = `${ev.x}px`;
      joy.style.top = `${ev.y}px`;
      knob.style.setProperty('--jx', '0px');
      knob.style.setProperty('--jy', '0px');
    } else if (ev.type === 'move') {
      if (!joy.classList.contains('on')) {
        joy.classList.add('on');
        hideHint();
        haptic(5);
        if (!learned()) { store.set('huellita.stick', '1'); ghost.hidden = true; }
      }
      joy.style.left = `${ev.x}px`;
      joy.style.top = `${ev.y}px`;
      knob.style.setProperty('--jx', `${ev.dx}px`);
      knob.style.setProperty('--jy', `${ev.dy}px`);
    } else joy.classList.remove('on');
  });
}

// ---------- botón de acción según lo que tengas cerca ----------
// Cada ~0,3 s mira qué hay alrededor de tu personaje y cambia el único botón de acción:
// 🎾 la pelota, 🕯️ un marco, ＋ un lugar libre, 🛗 el ascensor, 🫙 el frasco, 🤍 tu mascota… y si no hay
// nada, 🤍 gestos y frases. Mantenerlo apretado abre siempre los gestos.
let actionNow = null;
let actionKey = '';
let stillFor = 0; // cuánto hace que tu personaje está quieto
const _v = new THREE.Vector3();
function nearestFrame(P) {
  if (!hall) return null;
  let best = null;
  const hx = Math.sin(P.heading);
  const hz = Math.cos(P.heading);
  hall.slots.forEach((s, i) => {
    s.photo.getWorldPosition(_v);
    const dx = _v.x - P.pos.x;
    const dz = _v.z - P.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 5.2) return;
    const facing = (dx * hx + dz * hz) / Math.max(d, 1e-3);
    if (facing < 0.25) return;
    // Mejor el ocupado y a la altura de los ojos; entre iguales, el más cerca y de frente.
    const score = d - facing * 1.6 + (s.memorial ? 0 : 1.2) + Math.max(0, _v.y - 2.2) * 0.35;
    if (!best || score < best.score) best = { i, s, score };
  });
  return best;
}
function startGlide() {
  if (!controls?.glide()) return;
  me?.smile(3);
  haptic(12);
  hideHint();
}
function standUp() {
  me.holdMug?.(null);
  haptic(6);
  return moves.scene(() => moves.standUp());
}
async function sitOnSofa(sofa) {
  if (!controls || !me || !sofa || moves.on) return;
  if (me.sitting) return standUp();
  if (!(await moves.scene(() => moves.sitDown(sofa.seat, sofa.heading)))) return;
  me.smile(4);
  haptic(8);
  hideHint();
  if (spirits?.companion) {
    spirits.companion.state = 'rest';
    spirits.companion.timer = 8;
  }
  // Junto al fuego te dan una taza de chocolate caliente (la soltás al pararte).
  const mug = sofa.fire ? xmas?.fire?.makeMug?.() : sofa.table ? marketKit?.makeItem('atole') : null;
  if (mug) me.holdMug(mug);
  toast(sofa.table ? '☕ Un atole calentito, escuchando a los músicos…' : mug ? '☕ Un chocolate calentito junto al fuego…' : sofa.fire ? '🔥 Calentándote las manos junto al fuego…' : '🛋️ Descansando un ratito en el salón…', null, true);
}
let stormHeard = 0;
let stormSaid = false;
let moves = null; // las transiciones de movimiento: subir, bajar, sentarse, entrar (moves.js)
let indoors = null; // las casitas del pueblito por dentro (indoors.js)
function computeAction() {
  if (!controls || !hall || !introDone) return null;
  const P = controls.player;
  if (sleighing || moves?.on) return null;
  { const a = mount?.action(); if (a) return a; }
  { const a = train?.action(); if (a) return a; }
  { const a = !me?.sitting && !world.colliders.up && !indoors?.on && !stories?.on && market?.action(); if (a) return a; }
  { const a = !me?.sitting && !world.colliders.up && !indoors?.on && !stories?.on && guardian?.action(); if (a) return a; }
  if (stories?.on) return stories.action; // en una historia, sólo lo que la historia pide
  { const a = sky && skyAction(P); if (a) return a; }
  { const a = gestures?.action(); if (a) return a; }
  { const a = !world.colliders.up && !indoors?.on && (soak?.on || !me?.sitting) && soak?.action(); if (a) return a; }
  if (controls.skating) return { kind: 'skate', ic: '⛸️', lbl: 'Hacer una pirueta', key: 'skate', run: skateSpin };
  if (me?.sitting) return { kind: 'sofa', ic: '🛋️', lbl: 'Levantarse', key: 'stand', run: standUp };
  if (indoors?.on) return indoors.action(P) || { kind: 'gestures', ic: '🤍', lbl: 'Gestos', key: 'g', run: null };
  if (inviteT > 0 && walking && storyOk(P)) return { kind: 'story', ic: '🐾', lbl: `Seguir a ${walking.name}`, key: 'story', run: () => beginStory() };
  const hs = world.colliders.up ? skyland?.door(P.pos) : currentFloor() === 0 && indoors?.door(P.pos);
  if (hs) return { kind: 'door', ic: '🚪', lbl: indoors.label(hs), key: `door:${hs.h}`, run: () => indoors.enter(hs) };
  const nearSofa = hall.nearestSofa?.(P.pos);
  if (nearSofa) return { kind: 'sofa', ic: '🛋️', lbl: 'Sentarse', key: 'sit', run: () => sitOnSofa(nearSofa) };
  const fireSeat = currentFloor() === 0 && xmas?.fire?.nearestSeat(P.pos);
  if (fireSeat) return { kind: 'sofa', ic: '🔥', lbl: 'Sentarse junto al fuego', key: 'sitfire', run: () => sitOnSofa(fireSeat) };
  const b = spirits?.ball;
  if (b && !b.held && !b.inAir && P.pos.distanceTo(_v.set(b.pos.x, 0, b.pos.z)) < 2.6) return { kind: 'ball', ic: '🎾', lbl: 'Tirar', key: 'ball', run: throwBall };
  // Un cuadrito de una vitrina, de la boca de un pasillo o de un atril, justo adelante tuyo.
  const cell = hall.nearestCell?.(P.pos, P.heading);
  if (cell) {
    const m = cell.id && memorials.find((x) => x.id === cell.id);
    if (m) return { kind: 'visit', ic: '🕯️', lbl: m.name, key: `v:${m.id}`, run: () => visitHere(m, cell.photo) };
    if (!cell.id) return { kind: 'add', ic: '＋', lbl: 'Sumar a tu mascota', key: `va:${cell.corridor ?? ''}`, run: () => addFromCell(cell.corridor) };
  }
  // Luca y Fausto en la mantita: se los puede acariciar sin despertarlos.
  const nap = currentFloor() === 0 && !P.moving && spirits?.napping(P.pos);
  if (nap) return { kind: 'pet', ic: '🐾', lbl: `Acariciar a ${nap.map((a) => a.name).sort((a, b) => b.localeCompare(a)).join(' y ')}`, key: 'nap', run: () => petNap(nap) };
  // La ofrenda central del salón: se la ofrece desde la entrada si la mirás.
  const fd = Math.hypot(EASEL_POS.x - P.pos.x, EASEL_POS.z - P.pos.z);
  const ff = ((EASEL_POS.x - P.pos.x) * Math.sin(P.heading) + (EASEL_POS.z - P.pos.z) * Math.cos(P.heading)) / Math.max(fd, 1e-3);
  if (hall.floor === 0 && (fd < 6 || (fd < 11.5 && ff > 0.5))) {
    if (hall.featured) {
      const f = hall.featured;
      return { kind: 'visit', ic: '🕯️', lbl: f.name, key: `f:${f.id}`, run: () => visit(f) };
    }
    return { kind: 'welcome', ic: '🌹', lbl: 'Bienvenida', key: 'welcome', run: () => visitWelcome() };
  }
  const fr = nearestFrame(P);
  if (fr) {
    const m = fr.s.memorial;
    if (m) return { kind: 'visit', ic: '🕯️', lbl: m.name, key: `m:${m.id}`, run: () => visit(m) };
    return { kind: 'add', ic: '＋', lbl: 'Sumar acá', key: `a:${fr.i}`, run: () => openAdd(hall.floor * SLOTS_PER_FLOOR + fr.i) };
  }
  if (tome3d?.visible && Math.hypot(tome3d.pos.x - P.pos.x, tome3d.pos.z - P.pos.z) < 3.4) return { kind: 'book', ic: '📖', lbl: 'Leer el libro', key: 'book', run: openTome };
  if (elevator && elevator.nearestDist(P.pos) < 3.4) return { kind: 'lift', ic: '🛗', lbl: 'Ascensor', key: 'lift', run: () => callElevator() };
  if (xmas?.ring && atRing() && canFlyOut()) return { kind: 'wings', ic: '🦋', lbl: walking ? `Volar con ${walking.name}` : 'Volar', key: `wings:${walking?.id || ''}`, run: () => boardWings() };
  if (activeRide() && !sleighing && activeRide().boardDistance(P.pos) < 2.6) {
    const pet = walking && spirits?.companion ? walking.name : null;
    return { kind: 'sleigh', ic: '🛷', lbl: pet ? `Subir al trineo con ${pet}` : 'Subir al trineo', key: `sleigh:${pet || ''}`, run: boardSleigh };
  }
  if (xmas?.penguins?.active && currentFloor() === FLOORS - 1) {
    const pg = xmas.penguins.nearest(P.pos, 2.6);
    if (pg) return { kind: 'penguin', ic: '🐧', lbl: pg.chick ? 'Saludar al pichón' : 'Saludar al pingüino', key: `penguin:${pg.chick ? 1 : 0}`, run: () => { xmas.penguins.poke(pg.i); penguinChirp(pg.chick); me.wave?.(); haptic(8); } };
  }
  // Un reno al lado (del jardín o de la manada de afuera): se deja acariciar.
  const dr = xmas && currentFloor() === 0 && !P.moving && xmas.nearestDeer(P.pos, 1.9);
  if (dr) return { kind: 'deer', ic: '🦌', lbl: NAVIDAD ? 'Acariciar al reno' : 'Acariciar al ciervo', key: 'deer', run: () => { P.heading = Math.atan2(dr.x - P.pos.x, dr.z - P.pos.z); dr.poke(); me.pet(); if (NAVIDAD) jingle(4, 0.6); else petalNote(3); haptic(8); } };
  if (xmas?.snowman && currentFloor() === 0 && P.pos.distanceTo(xmas.snowman.pos) < 2.8) return { kind: 'snow', ic: '⛄', lbl: 'Sumar nieve', key: 'snow', run: addSnow };
  if (xmas?.ornaments && currentFloor() === 0) {
    if (eveReady() && P.pos.distanceTo(xmas.ornaments.center) < 6.2) return { kind: 'eve', ic: '✨', lbl: 'Encender la Nochebuena', key: 'eve', run: lightEve };
    const orn = xmas.ornaments.nearest(P.pos, P.heading);
    const m = orn && memorials.find((x) => x.id === orn.id);
    if (m) return { kind: 'visit', ic: '🎄', lbl: m.name, key: `o:${m.id}`, run: () => visitHere(m, orn.photo) };
  }
  if (currentFloor() === 0 && P.pos.distanceTo(_v.set(JAR_POS.x, 0, JAR_POS.z)) < 3.2) return { kind: 'jar', ic: '🫙', lbl: 'Frasco', key: 'jar', run: () => { clink(); openJar(); } };
  const c = spirits?.companion;
  // Paseando, el botón es la pelota; si te quedás quieto un rato al lado de tu mascota, acariciarla.
  if (c && c.fade > 0.5 && stillFor > 2.5 && P.pos.distanceTo(c.pos) < 2.4) return { kind: 'pet', ic: '🐾', lbl: 'Acariciar', key: 'pet', run: () => { stillFor = 0; tapSpirit(c); } };
  if (walking && !canFly()) return { kind: 'ball', ic: '🎾', lbl: 'Tirar', key: 'ball-w', run: throwBall };
  // En la terraza del cielo: las alas de monarca. Adentro del salón (o en los pisos bajos), planear con el sarape abierto.
  if (canFly()) return { kind: 'wings', ic: '🦋', lbl: walking ? `Volar con ${walking.name}` : 'Volar', key: `wings:${walking?.id || ''}`, run: () => boardWings() };
  if (currentFloor() > 0 && !inCorridor(P.pos.x, P.pos.z) && !controls.gliding) return { kind: 'glide', ic: '🌬️', lbl: 'Planear', key: 'glide', run: startGlide };
  return { kind: 'gestures', ic: '🤍', lbl: 'Gestos', key: 'g', run: null };
}
function updateAction() {
  const a = computeAction();
  actionNow = a;
  $('#snow-btn').hidden = !snowOk();
  const key = a ? a.key + a.lbl : '';
  if (key === actionKey) return;
  actionKey = key;
  document.body.classList.toggle('no-act', !a);
  const btn = $('#act-btn');
  if (!a) return;
  $('#act-ic').textContent = a.ic;
  $('#act-lbl').textContent = a.lbl;
  btn.classList.toggle('wide', a.lbl.length > 11);
  btn.dataset.kind = a.kind;
  btn.setAttribute('aria-label', a.kind === 'visit' ? `Visitar a ${a.lbl}` : a.kind === 'gestures' ? 'Gestos y frases' : a.lbl);
  btn.classList.remove('pop');
  void btn.offsetWidth;
  btn.classList.add('pop');
  // Cuando el botón hace otra cosa, los gestos quedan en una burbujita al lado.
  $('#emote-btn').hidden = a.kind === 'gestures';
}

// ---------- fotos, voz, luz eterna, encuentro, diario y familia ----------
let photoIdx = 0;
let photoList = [];
let voiceAudio = null;
const isMine = (m) => !!myTokens()[m.id] && !m.featured;

function fillExtras(m) {
  // Fotos: tocar la foto pasa a la siguiente.
  const list = [photoSrc(m), ...(m.extraPhotos || [])];
  if (list.join() !== photoList.join()) photoIdx = 0;
  photoList = list;
  showPhoto(photoList[photoIdx] || photoList[0]);
  $('#s-dots').innerHTML = photoList.length > 1 ? photoList.map((_, i) => `<i class="${i === photoIdx ? 'on' : ''}"></i>`).join('') : '';
  $('#s-voice').hidden = !m.voice;
  // Luz eterna. MONETIZAR: pago único (ver MONETIZACION.md).
  const et = $('#s-eternal');
  if (m.eternal) {
    et.innerHTML = '<div><i>🏮</i><span>Su luz eterna brilla para siempre<small></small></span></div>';
    et.querySelector('small').textContent = `Encendida por ${m.eternal.by} · ${timeAgo(m.eternal.at)}`;
  } else {
    et.innerHTML = '<button id="s-eternal-btn"><i>✨</i><span>Encender su luz eterna<small>Un farolito dorado junto a su foto que nunca se apaga</small></span></button>';
    $('#s-eternal-btn').onclick = lightEternal;
  }
  // Encuentro.
  const ga = $('#s-gathering');
  ga.hidden = !m.gathering;
  if (m.gathering) {
    const when = new Date(m.gathering);
    const now = Date.now() >= m.gathering - 15 * 60_000 && Date.now() < m.gathering + 3 * 3600_000;
    const hereCount = Number($('#here')?.textContent) || 1;
    if (now) {
      ga.innerHTML = `<span>🕯️ <b>El encuentro de ${escapeHtml(m.name)} es ahora</b> · ${hereCount} ${hereCount === 1 ? 'persona acompañando' : 'personas acompañando'}</span><button class="btn primary small" id="s-gather-now">🕯️ Encender vela juntos</button>`;
      $('#s-gather-now').onclick = () => {
        if (!didToday('c', m.id)) return $('#s-candle').click();
        releaseLantern(m, { burst: true });
        sparkle();
        haptic([10, 40, 16]);
        toast(`🕯️ Tu vela brilla junto a quienes recuerdan hoy a ${m.name}`);
      };
    } else {
      ga.innerHTML = `<span>🕯️ Encuentro de ${escapeHtml(m.name)} · ${when.toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span><button class="btn soft small" id="s-ics">📅 Añadir al calendario</button>`;
      $('#s-ics').onclick = () => downloadIcs(m);
    }
  }
  $('#s-family').hidden = !isMine(m);
  const card = $('#s-card');
  card.hidden = !m.card;
  if (m.card) {
    const img = card.querySelector('img');
    if (img.getAttribute('src') !== m.card.src) { img.src = m.card.src; card.classList.remove('big'); }
    img.alt = m.card.alt || '';
  }
  renderDiary(m);
}

const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

$('#s-card').onclick = () => $('#s-card').classList.toggle('big');

$('#s-photo-box').onclick = () => {
  if (photoList.length < 2) return;
  photoIdx = (photoIdx + 1) % photoList.length;
  showPhoto(photoList[photoIdx]);
  $$('#s-dots i').forEach((d, i) => d.classList.toggle('on', i === photoIdx));
};

$('#s-voice').onclick = () => {
  if (!current?.voice) return;
  voiceAudio?.pause();
  voiceAudio = new Audio(current.voice);
  $('#s-voice').classList.add('playing');
  voiceAudio.onended = () => $('#s-voice').classList.remove('playing');
  voiceAudio.play().catch(() => $('#s-voice').classList.remove('playing'));
};

async function lightEternal() {
  if (!current) return;
  try {
    const r = await api.eternal(current.id, who());
    updateMemorial(r.memorial);
    if (r.already) return toast(`✨ La luz eterna de ${r.memorial.name} ya brilla`);
    releaseLantern(r.memorial, { burst: true });
    confetti(['✨', '🌼', '🏮']);
    sparkle();
    haptic([10, 40, 10, 40, 20]);
    toast(`✨ La luz de ${r.memorial.name} brilla aquí para siempre`);
  } catch (err) { toast(err.message); }
}

function downloadIcs(m) {
  const d = new Date(m.gathering);
  const fmt = (x) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const url = shareUrl(m.id);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Encende una huellita//ES', 'BEGIN:VEVENT', `UID:${m.id}-${m.gathering}@huellita`,
    `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(d)}`, `DTEND:${fmt(new Date(m.gathering + 3600_000))}`,
    `SUMMARY:Encuentro de ${m.name} 🕯️`, `DESCRIPTION:Encendemos velas juntos por ${m.name}. ${url}`, `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `encuentro-${m.name}.ics`;
  a.click();
}

function renderDiary(m) {
  const ul = $('#diary-list');
  ul.innerHTML = '';
  const pages = m.diary || [];
  $('#s-diary').hidden = !pages.length && !isMine(m);
  $('#s-diary-sub').textContent = pages.length ? `${pages.length} ${pages.length === 1 ? 'página' : 'páginas'} · dejá un corazón 🤍` : 'Escribí la primera página antes de que las pequeñas cosas se desvanezcan.';
  for (const p of pages.slice(0, 30)) {
    const li = document.createElement('li');
    if (p.prompt) {
      const q = document.createElement('span');
      q.className = 'q';
      q.textContent = p.prompt;
      li.append(q);
    }
    li.append(p.text);
    const foot = document.createElement('div');
    foot.className = 'foot';
    const when = document.createElement('span');
    when.textContent = timeAgo(p.at);
    const heart = document.createElement('button');
    heart.textContent = `🤍 ${p.hearts || 0}`;
    heart.onclick = async () => {
      try {
        const r = await api.heartDiary(m.id, p.id, visitor.sid);
        if (r.already) return toast('Ya dejaste un corazón en esta página hoy 🤍');
        heart.textContent = `🤍 ${r.hearts}`;
        haptic(8);
      } catch (err) { toast(err.message); }
    };
    foot.append(when, heart);
    li.append(foot);
    ul.append(li);
  }
}

// Herramientas de la familia.
const TOOLS = {
  edit: () => openEdit(),
  bg: () => openBackgrounds(),
  photos: () => $('#extra-photo-input').click(),
  voice: () => openVoice(),
  diary: () => openDiary(),
  gathering: () => { $('#gathering').showModal(); },
  invite: () => inviteFamily(),
  'gb-toggle': async () => {
    if (!current) return;
    const next = !current.gbClosed;
    await ownAction('edit', { gbClosed: next }, next ? '🔒 Libro de visitas cerrado' : '📖 Libro de visitas abierto');
  },
  altar: async () => {
    try {
      const r = await api.toAltar(current.id, who());
      if (r.already) return toast('🌼 Hoy ya pusiste una huellita en la ofrenda. Volvé mañana.');
      await refresh();
      toast(`🌼 ${current.name} está hoy en la ofrenda del centro del salón`);
      confetti(['🌼', '🕯️']);
    } catch (err) { toast(err.message); }
  },
};
$$('[data-tool]').forEach((b) => { b.onclick = () => current && TOOLS[b.dataset.tool]?.(); });

async function ownAction(what, body, okMsg) {
  try {
    const r = await api.own(current.id, what, body);
    // Mostrar el cambio enseguida con lo que devuelve el servidor; después se completa.
    if (r && r.id === current?.id) { current = { ...current, ...r }; fillSheet(current); }
    await refresh();
    const fresh = memorials.find((x) => x.id === current.id);
    if (fresh) {
      const full = await api.get(fresh.id).catch(() => fresh);
      current = { ...current, ...full };
      fillSheet(current);
    }
    if (okMsg) toast(okMsg);
    return r;
  } catch (err) {
    toast(err.message);
    return null;
  }
}

$('#extra-photo-input').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !current) return;
  const photo = await resizePhoto(file, api.mode === 'local' ? 420 : 720).catch(() => null);
  if (!photo) return toast('No pudimos leer esa imagen.');
  await ownAction('photos', { photo }, '📸 Foto guardada. Tocá su foto para verlas todas.');
};

let editPhoto = null;
function openEdit() {
  const f = $('#edit-form');
  const m = current;
  f.elements.name.value = m.name;
  f.elements.message.value = m.message || '';
  const y = new Date().getFullYear();
  f.elements.birthday.value = m.birthday ? `${y}-${m.birthday}` : '';
  f.elements.passedDay.value = m.passedDay ? `${y}-${m.passedDay}` : '';
  $('#edit-preview').src = photoSrc(m);
  lookPicker($('#edit-look'), m.look || {});
  editPhoto = null;
  $('#edit').showModal();
}
$('#edit-photo').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  editPhoto = await resizePhoto(file, api.mode === 'local' ? 480 : 820).catch(() => null);
  if (editPhoto) $('#edit-preview').src = editPhoto;
};
$('#edit-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = {
    name: f.elements.name.value.trim(),
    message: f.elements.message.value.trim(),
    birthday: toMMDD(f.elements.birthday.value),
    passedDay: toMMDD(f.elements.passedDay.value),
    look: readLook($('#edit-look')),
    ...(editPhoto ? { photo: editPhoto } : {}),
  };
  $('#edit').close();
  await ownAction('edit', body, 'Guardado 🤍');
  if (current) maybeOgCard(current, true);
};

function openBackgrounds() {
  const grid = $('#bg-grid');
  grid.innerHTML = '';
  for (const b of BACKGROUNDS) {
    const btn = document.createElement('button');
    btn.className = (current.bg || 'crema') === b.id ? 'on' : '';
    const img = document.createElement('img');
    img.alt = '';
    img.src = backgroundThumb(b.id);
    btn.append(img, b.name);
    // MONETIZAR: fondos especiales (todos menos crema, cempasúchil y noche).
    btn.onclick = async () => {
      $('#bgs').close();
      await ownAction('edit', { bg: b.id }, `🎨 ${b.name}: así se ve su lugar ahora`);
    };
    grid.append(btn);
  }
  $('#bgs').showModal();
}

// Su voz: grabar hasta 10 s o elegir un archivo.
let recorder = null;
let voiceData = null;
let recTimer = null;
function openVoice() {
  voiceData = null;
  $('#voice-save').disabled = true;
  $('#rec-audio').hidden = true;
  $('#voice-del').hidden = !current.voice;
  $('#rec-label').textContent = 'Grabar';
  $('#rec-time').textContent = '0 / 10 s';
  $('#voice').showModal();
}
const blobToDataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
async function useVoiceBlob(blob) {
  if (blob.size > 600 * 1024) return toast('El sonido es muy largo. Que sea corto (unos 10 segundos).');
  voiceData = await blobToDataUrl(blob);
  $('#rec-audio').src = voiceData;
  $('#rec-audio').hidden = false;
  $('#voice-save').disabled = false;
}
$('#rec-btn').onclick = async () => {
  if (recorder?.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      clearInterval(recTimer);
      stream.getTracks().forEach((t) => t.stop());
      $('#rec-btn').classList.remove('on');
      $('#rec-label').textContent = 'Grabar otra vez';
      useVoiceBlob(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
    };
    recorder.start();
    $('#rec-btn').classList.add('on');
    $('#rec-label').textContent = 'Parar';
    const t0 = Date.now();
    recTimer = setInterval(() => {
      const sec = Math.floor((Date.now() - t0) / 1000);
      $('#rec-time').textContent = `${sec} / 10 s`;
      if (sec >= 10) recorder.stop();
    }, 250);
  } catch {
    toast('Permití el micrófono para grabar.');
  }
};
$('#voice-file').onchange = (e) => { const f = e.target.files[0]; if (f) useVoiceBlob(f); e.target.value = ''; };
$('#voice-save').onclick = async () => {
  if (!voiceData) return;
  $('#voice').close();
  await ownAction('voice', { audio: voiceData.replace(/;codecs=[^;,]+/, (m) => m) }, '🎙️ Su voz quedó guardada. Quien la visite podrá escucharla.');
};
$('#voice-del').onclick = async () => {
  $('#voice').close();
  await ownAction('voice', { audio: null }, 'Listo, quitamos el sonido.');
};

// Diario con preguntas para empezar.
const DIARY_PROMPTS = ['¿Cómo te recibía al llegar a casa?', '¿Dónde le encantaba dormir?', '¿Qué golosina lo volvía loco?', '¿Qué costumbre graciosa tenía?', '¿Cuál era su paseo favorito?',
  '¿Cómo te consolaba cuando estabas triste?', '¿A qué olía?', '¿Cómo fue su primera noche en casa?', '¿Qué apodos le decías?', 'Si pudieras decirle una cosa, ¿qué sería?',
  '¿Qué te enseñó?', '¿Qué pequeño detalle extrañás sin esperarlo?', '¿Cómo eligieron su nombre?', '¿Qué hacía en los días de lluvia?', 'Describí un día perfecto juntos'];
let diaryPrompt = null;
function openDiary() {
  diaryPrompt = null;
  $('#diary-prompt').textContent = '';
  const box = $('#diary-prompts');
  box.innerHTML = '';
  [...DIARY_PROMPTS].sort(() => Math.random() - 0.5).slice(0, 4).forEach((q) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    b.onclick = () => { diaryPrompt = q; $('#diary-prompt').textContent = q; $('#diary-form').text.focus(); };
    box.append(b);
  });
  $('#diary-form').reset();
  $('#diary').showModal();
}
$('#diary-form').onsubmit = async (e) => {
  e.preventDefault();
  const text = e.target.text.value.trim();
  if (!text) return;
  $('#diary').close();
  await ownAction('diary', { text, prompt: diaryPrompt }, '📖 Guardado en el diario 🤍');
  afterGesture('words', {});
};

$('#gathering-form').onsubmit = async (e) => {
  e.preventDefault();
  const at = new Date(e.target.at.value).getTime();
  if (!at) return;
  $('#gathering').close();
  const r = await ownAction('gathering', { at }, '🕯️ Encuentro listo. Ahora invitá a familia y amigos.');
  if (r) shareLinkNow();
};
$('#gathering-cancel').onclick = async () => {
  $('#gathering').close();
  await ownAction('gathering', { at: null }, 'Encuentro cancelado.');
};

async function inviteFamily() {
  const url = `${location.origin}${location.pathname}#familia/${current.id}/${encodeURIComponent(myTokens()[current.id] || '')}`;
  const text = `Recordemos juntos a ${current.name}. Con este enlace podés cuidar su lugar: sumar fotos, escribir en su diario y más. Es sólo para la familia 🤍`;
  if (navigator.share) {
    try { await navigator.share({ title: `El lugar de ${current.name}`, text, url }); } catch { /* cancelado */ }
    return;
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Enlace copiado. Envialo sólo a tu familia 🤍'); } catch { prompt('Copiá este enlace y envialo a tu familia:', url); }
}

// Enlace de familia: guarda el token y abre la huellita.
function acceptFamilyLink() {
  const m = location.hash.match(/^#familia\/([\w-]+)\/(.+)$/);
  if (!m) return false;
  const tokens = myTokens();
  tokens[m[1]] = decodeURIComponent(m[2]);
  try { localStorage.setItem('huellita.tokens', JSON.stringify(tokens)); } catch { /* sin storage */ }
  history.replaceState(null, '', `/h/${m[1]}`);
  ARRIVAL.id = m[1];
  setTimeout(() => toast('🧡 Ya podés cuidar su lugar desde este dispositivo'), 1500);
  return true;
}
acceptFamilyLink();

// ---------- farolillo que se va volando ----------
function openFarolillo() {
  $('#farolillo-form').reset();
  const pet = myPet();
  if (pet) $('#farolillo-form').to.value = pet.name;
  $('#farolillo').showModal();
}
$('#farolillo-form').onsubmit = (e) => {
  e.preventDefault();
  const to = e.target.to.value.trim();
  const text = e.target.text.value.trim();
  if (!text) return;
  $('#farolillo').close();
  if (lanterns) {
    const P = controls.player;
    const from = new THREE.Vector3(P.pos.x + Math.sin(P.heading) * 0.6, 1.3, P.pos.z + Math.cos(P.heading) * 0.6);
    const label = `${to ? `${to}: ` : ''}${text}`.slice(0, 60);
    lanterns.release(from, { label, scale: 1.6 });
    lanterns.burst(from.clone());
  }
  sparkle();
  haptic([10, 30, 10]);
  toast('🏮 Tus palabras van en camino');
};

// ---------- palabras de consuelo ----------
let comfortNotes = [];
let comfortIdx = 0;
async function openComfort() {
  $('#comfort').showModal();
  showComfortNote();
  try {
    comfortNotes = (await api.comfort()).notes.sort(() => Math.random() - 0.5);
    comfortIdx = 0;
    showComfortNote();
  } catch { /* nada */ }
}
function showComfortNote() {
  const box = $('#comfort-note');
  const n = comfortNotes[comfortIdx];
  box.textContent = n ? n.text : 'No estás solo. Sabían que eran amados. 🤍';
  const sm = document.createElement('small');
  sm.textContent = n ? `— ${n.who}` : '— el jardín';
  box.append(sm);
}
$('#comfort-next').onclick = () => { if (comfortNotes.length) { comfortIdx = (comfortIdx + 1) % comfortNotes.length; showComfortNote(); } };
$('#comfort-form').onsubmit = async (e) => {
  e.preventDefault();
  const text = e.target.text.value.trim();
  if (!text) return;
  try {
    await api.comfortAdd(text, visitor.name);
    e.target.reset();
    toast('Gracias. Alguien lo va a leer en un día difícil 🤍');
    afterGesture('words', {});
  } catch (err) { toast(err.message); }
};

// ---------- compartir (enlace o imagen para historias) ----------
async function drawShareCard(m) {
  const c = $('#share-preview');
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1d0f33');
  bg.addColorStop(0.55, '#5a1f63');
  bg.addColorStop(1, '#f07a2a');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // Papel picado arriba.
  for (let i = 0; i < 8; i++) g.drawImage(papelPicadoTexture(PICADO_COLORS[i % 7], i).image, i * 135, 0, 135, 160);
  // Pétalos.
  for (let i = 0; i < 90; i++) {
    g.fillStyle = ['#ff9a1f', '#ffcf3a', '#ff7a1a'][i % 3];
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.beginPath();
    g.ellipse(Math.random() * W, 200 + Math.random() * (H - 200), 9, 5, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Foto en marco dorado.
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = photoSrc(m);
  await new Promise((res) => { img.onload = res; img.onerror = res; setTimeout(res, 3000); });
  const fw = 640;
  const fh = 800;
  const fx = (W - fw) / 2;
  const fy = 330;
  g.fillStyle = '#e0b55d';
  g.fillRect(fx - 26, fy - 26, fw + 52, fh + 52);
  g.fillStyle = '#fbefd9';
  g.fillRect(fx - 10, fy - 10, fw + 20, fh + 20);
  if (img.naturalWidth) drawCover(g, img, fx, fy, fw, fh, 0.4);
  g.textAlign = 'center';
  g.fillStyle = '#ffe0b0';
  // Fuentes que la página ya carga (antes usaba Lobster, que no se carga, y salía en letra genérica).
  await document.fonts?.load('italic 600 150px "Cormorant Garamond"').catch(() => {});
  g.font = 'italic 600 70px "Cormorant Garamond", Georgia, serif';
  g.fillText('En memoria de', W / 2, 1290);
  g.fillStyle = '#ffffff';
  g.font = 'italic 600 160px "Cormorant Garamond", Georgia, serif';
  g.fillText(m.name, W / 2, 1450, W - 120);
  g.font = '800 52px Nunito, sans-serif';
  g.fillStyle = '#fff3e0';
  const n = Number(m.candles) || 0;
  g.fillText(n ? `🕯️ ${n} ${n === 1 ? 'vela encendida' : 'velas encendidas'}` : '🕯️ Encendé la primera vela', W / 2, 1560);
  // La invitación y el sitio en dos renglones (el dominio entero no entraba en el botón).
  g.fillStyle = 'rgba(255,255,255,.94)';
  roundRectPath(g, W / 2 - 300, 1610, 600, 104, 52);
  g.fill();
  g.fillStyle = '#b8326f';
  g.font = '800 48px Nunito, sans-serif';
  g.fillText('Encendé una vela 🕯️', W / 2, 1678, 560);
  g.font = '700 36px Nunito, sans-serif';
  g.fillStyle = '#fff3e0';
  g.fillText(location.host, W / 2, 1770, W - 120);
  return c;
}
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
let shareBlob = null;
let shareFor = null;
async function openShare() {
  if (!current) return;
  const m = current;
  shareFor = m;
  shareBlob = null;
  $('#share-sub').textContent = `Ayudá a que más personas recuerden a ${m.name}.`;
  $('#share-wa').href = whatsappUrl(inviteText(m, { url: true }));
  $('#share-img').hidden = true;
  $('#share-wait').hidden = false;
  $('#share-wait').textContent = 'Pintándola…';
  $('#share').showModal();
  await drawShareCard(m);
  // La imagen queda lista antes del toque: si se pinta después, el navegador no deja compartirla.
  const blob = await canvasBlob($('#share-preview'), 'image/jpeg', 0.9);
  if (shareFor !== m) return;
  if (!blob) { $('#share-wait').textContent = 'No se pudo pintar la tarjeta. Probá de nuevo.'; return; }
  shareBlob = blob;
  const img = $('#share-img');
  if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
  img.dataset.url = URL.createObjectURL(blob);
  img.src = img.dataset.url;
  img.hidden = false;
  $('#share-wait').hidden = true;
}
$('#share-link').onclick = () => { $('#share').close(); shareLinkNow(); };
$('#share-wa').onclick = () => { haptic(8); };
$('#share-image').onclick = async () => {
  if (!shareBlob || !shareFor) return toast('Un segundito, la estamos pintando…');
  const r = await shareImage(shareBlob, `${fileSafe(shareFor.name)}-huellita.jpg`, inviteText(shareFor, { url: true }));
  if (r === 'saved') toast('📸 Imagen guardada y mensaje copiado. Publicala en tu historia y pegá el link.');
  else savedToast(r, 'Imagen');
};
$('#share-save').onclick = async () => {
  if (!shareBlob || !shareFor) return toast('Un segundito, la estamos pintando…');
  savedToast(await saveImage(shareBlob, `${fileSafe(shareFor.name)}-huellita.jpg`), 'Imagen');
};

// ---------- el libro del piso 99: "La sexta etapa", página por página ----------
let tomeIdx = 0;
let tomeBusy = false;
function tomePages() {
  const pages = [{ cover: true }];
  GUIDE_STEPS.forEach((st) => pages.push(st));
  pages.push({ end: true });
  return pages;
}
function renderTomePage(i) {
  const pages = tomePages();
  const pg = pages[i];
  const el = $('#tome-page');
  el.className = 'tome-page';
  el.scrollTop = 0;
  if (pg.cover) {
    el.classList.add('cover');
    el.innerHTML = `<p class="t-eyebrow">✦ Día de Muertos ✦</p><div class="t-flowers">🌼🕯️🌼</div><p class="t-big">La sexta etapa</p><div class="t-rule">❦</div><p class="t-sub">Crear significado después de una pérdida</p><p class="t-sub" style="margin-top:18px;font-size:17px">Un libro para quienes extrañan.<br/>Leelo despacio, con su foto cerca.</p>`;
  } else if (pg.end) {
    el.innerHTML = `<p class="t-eyebrow">Para seguir</p><h3>Que su luz te <em>acompañe</em></h3><div class="t-rule">❦</div><p class="t-body">Este libro queda abierto en lo más alto del jardín, para cuando lo necesites. Podés volver a leerlo cuantas veces quieras, y hacer cada paso con calma: escribir tus respuestas, dejarle su cosa, decirle lo que faltó.</p><div class="t-acts"><button class="btn primary wide" data-tome="guide">🕯️ Hacer los pasos, uno por uno</button><button class="btn soft wide" data-tome="close">Cerrar el libro</button></div>`;
  } else {
    el.innerHTML = `<p class="t-eyebrow"></p><h3></h3><div class="t-rule">❦</div><div class="t-art">${ART[pg.art] || ''}</div><p class="t-body"></p>${pg.sources ? '<ul class="t-sources"></ul>' : ''}`;
    el.querySelector('.t-eyebrow').textContent = pg.eyebrow;
    el.querySelector('h3').innerHTML = pg.title; // texto propio de guide.js (con <em>)
    el.querySelector('.t-body').textContent = pg.body;
    if (pg.sources) el.querySelector('.t-sources').append(...pg.sources.map((x) => Object.assign(document.createElement('li'), { textContent: x })));
  }
  const folio = document.createElement('p');
  folio.className = 't-folio';
  folio.textContent = `— ${i + 1} —`;
  el.append(folio);
  $('#tome-count').textContent = `${i + 1} de ${pages.length}`;
  store.set('huellita.tome', i); // el señalador: dónde quedaste
  $('#tome-prev').disabled = i === 0;
  $('#tome-next').disabled = i === pages.length - 1;
}
function turnTome(dir) {
  const n = tomePages().length;
  const next = tomeIdx + dir;
  if (tomeBusy || next < 0 || next >= n) return;
  tomeBusy = true;
  const el = $('#tome-page');
  haptic(6);
  pageTurn();
  if (reduced) { tomeIdx = next; renderTomePage(tomeIdx); tomeBusy = false; return; }
  el.classList.add(dir > 0 ? 'out-next' : 'out-prev');
  setTimeout(() => {
    tomeIdx = next;
    renderTomePage(tomeIdx);
    el.classList.add(dir > 0 ? 'in-next' : 'in-prev');
    setTimeout(() => { el.classList.remove('in-next', 'in-prev'); tomeBusy = false; }, 400);
  }, 300);
}
function openTome() {
  closeModals();
  closeSheet();
  // Con el señalador, el libro se abre donde lo dejaste (si lo terminaste, vuelve a empezar).
  const n = tomePages().length;
  const mark = Number(store.get('huellita.tome')) || 0;
  tomeIdx = mark > 0 && mark < n - 1 ? mark : 0;
  renderTomePage(tomeIdx);
  $('#tome').showModal();
  pageTurn();
  if (tomeIdx) {
    const back = document.createElement('button');
    back.className = 't-mark';
    back.textContent = '🔖 Seguís donde lo dejaste · Empezar de nuevo';
    back.onclick = () => { if (tomeBusy) return; tomeIdx = 0; pageTurn(); renderTomePage(0); };
    $('#tome-page').prepend(back);
  }
}
$('#tome-prev').onclick = () => turnTome(-1);
$('#tome-next').onclick = () => turnTome(1);
$('#tome').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tome]');
  if (!b) return;
  $('#tome').close();
  if (b.dataset.tome === 'guide') openGuide(0);
});
$('#tome').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') turnTome(1);
  if (e.key === 'ArrowLeft') turnTome(-1);
});
// Deslizar con el dedo para pasar de página.
{
  let sx = null;
  let sy = 0;
  const book = $('#tome-book');
  book.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  book.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) turnTome(dx < 0 ? 1 : -1);
  });
}

// ---------- guía: la sexta etapa ----------
let guideReady = false;
function openGuide(step = 0) {
  closeModals();
  closeSheet();
  const track = $('#guide-track');
  if (!guideReady) {
    renderGuide(track, $('#guide-dots'));
    wireGuideActions();
    track.addEventListener('scroll', () => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      $$('#guide-dots button').forEach((d, k) => d.classList.toggle('on', k === i));
    }, { passive: true });
    guideReady = true;
  }
  $('#guide').showModal();
  requestAnimationFrame(() => {
    track.scrollLeft = step * track.clientWidth;
    $$('#guide-dots button').forEach((d, k) => d.classList.toggle('on', k === step));
  });
}
const guideGo = (d) => {
  const track = $('#guide-track');
  const i = Math.max(0, Math.min(GUIDE_STEPS.length - 1, Math.round(track.scrollLeft / track.clientWidth) + d));
  track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
};
$('#guide-prev').onclick = () => guideGo(-1);
$('#guide-next').onclick = () => guideGo(1);
$$('[data-guide]').forEach((b) => { b.onclick = () => openGuide(); });

function wireGuideActions() {
  const btn = (label, cls, fn) => {
    const b = document.createElement('button');
    b.className = `btn ${cls} wide`;
    b.style.marginTop = '0';
    b.textContent = label;
    b.onclick = fn;
    return b;
  };
  for (const box of $$('#guide-track .guide-actions')) {
    const a = box.dataset.action;
    const pet = () => myPet();
    if (a === 'answers') {
      const saved = JSON.parse(store.get('huellita.dondecuando') || '{}');
      box.innerHTML = `<label class="field">¿Dónde está?<input name="donde" maxlength="80" placeholder="del otro lado, conmigo, en el sol de la tarde…" /></label>
        <label class="field">¿Cuándo lo vuelvo a ver?<input name="cuando" maxlength="80" placeholder="el 1 y 2 de noviembre, cada vez que…" /></label>`;
      box.querySelector('[name=donde]').value = saved.donde || '';
      box.querySelector('[name=cuando]').value = saved.cuando || '';
      box.append(btn(pet() ? '📖 Guardarlo en su diario' : '💛 Guardar mis respuestas', 'primary', async () => {
        const donde = box.querySelector('[name=donde]').value.trim();
        const cuando = box.querySelector('[name=cuando]').value.trim();
        if (!donde && !cuando) return toast('Escribí aunque sea una de las dos 🤍');
        store.set('huellita.dondecuando', JSON.stringify({ donde, cuando }));
        const p = pet();
        if (p) {
          try {
            await api.own(p.id, 'diary', { text: `¿Dónde está? ${donde || '…'}\n¿Cuándo lo vuelvo a ver? ${cuando || '…'}`, prompt: 'Las dos preguntas' });
            toast(`📖 Guardado en el diario de ${p.name}`);
          } catch (err) { return toast(err.message); }
        } else toast('💛 Guardado. Tu cabeza ya puede dejar de buscar en el vacío.');
        haptic(10);
        guideGo(1);
      }));
    }
    if (a === 'gift') {
      box.append(btn('🎁 Dejarle su cosa', 'primary', () => {
        const target = pet() || memorials.find((m) => m.featured);
        $('#guide').close();
        if (target) { visit(target); setTimeout(openGifts, 1200); }
      }));
    }
    if (a === 'falto') {
      box.append(btn('🏮 Soltarlo en un farolillo', 'primary', () => { $('#guide').close(); openFarolillo(); }));
      if (pet()) box.append(btn('📖 Escribirlo en su diario', 'soft', () => { $('#guide').close(); visit(pet()); setTimeout(openDiary, 1200); }));
    }
    if (a === 'together') {
      if (pet()) box.append(btn('👨‍👩‍👧 Invitar a la familia', 'primary', () => { current = pet(); inviteFamily(); }));
      box.append(btn('🕯️ Ver a quienes están en el jardín', pet() ? 'soft' : 'primary', () => { $('#guide').close(); goHome(); }));
    }
    if (a === 'bond') {
      box.append(btn('📅 Agendar el 1 y 2 de noviembre', 'primary', () => downloadMuertosIcs()));
    }
    if (a === 'start') {
      box.append(btn(pet() ? `🌼 Visitar a ${pet().name}` : '🌼 Poner su foto en la ofrenda', 'primary', () => {
        $('#guide').close();
        if (pet()) visit(pet()); else openAdd(null);
      }));
    }
  }
}

function downloadMuertosIcs() {
  const y = new Date().getMonth() > 10 || (new Date().getMonth() === 10 && new Date().getDate() > 2) ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const pet = myPet();
  const name = pet ? pet.name : 'quienes extrañamos';
  const url = pet ? shareUrl(pet.id) : `${location.origin}/`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Encende una huellita//ES', 'BEGIN:VEVENT', `UID:muertos-${y}@huellita`,
    `DTSTART;VALUE=DATE:${y}1101`, `DTEND;VALUE=DATE:${y}1103`, 'RRULE:FREQ=YEARLY',
    `SUMMARY:🌼 Día de Muertos: ofrenda para ${name}`, `DESCRIPTION:Poner su foto y su cosa en la ofrenda. Encender una vela: ${url}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'dia-de-muertos.ics';
  a.click();
  toast('📅 Cada 1 y 2 de noviembre, una cita con su ofrenda');
}

// Aviso de temporada: del 20 de octubre al 2 de noviembre.
function checkMuertos() {
  const d = new Date();
  const m = d.getMonth();
  const day = d.getDate();
  const season = (m === 9 && day >= 20) || (m === 10 && day <= 2);
  const key = `huellita.muertos.${d.getFullYear()}`;
  const banner = $('#muertos-banner');
  banner.hidden = !season || !!store.get(key);
  if (!banner.hidden && myPet()) {
    $('#muertos-text').textContent = `Este año, ${myPet().name} está en la ofrenda. Encendele una vela y dejale su cosa.`;
    $('#muertos-add').textContent = `Visitar a ${myPet().name}`;
  }
}
$('#muertos-x').onclick = () => { $('#muertos-banner').hidden = true; store.set(`huellita.muertos.${new Date().getFullYear()}`, '1'); };
$('#muertos-add').onclick = () => {
  $('#muertos-banner').hidden = true;
  store.set(`huellita.muertos.${new Date().getFullYear()}`, '1');
  if (myPet()) visit(myPet()); else openAdd(null);
};


// ---------- modo foto: una polaroid con tu espíritu ----------
let shooting = false;
let lastPhoto = null;
const later = (ms) => new Promise((r) => setTimeout(r, ms));
function grabFrame() {
  return new Promise((res) => {
    // Un cuadro con más resolución para que la foto se vea nítida.
    const prev = renderer.getPixelRatio();
    const want = Math.min(2, Math.max(prev, devicePixelRatio || 1));
    if (want !== prev) pendingRatio = want;
    captureNext = (url) => {
      if (want !== prev) pendingRatio = prev;
      res(url);
    };
  });
}
async function photoMode() {
  if (!renderer || !controls || shooting) return;
  shooting = true;
  closeSheet();
  closeModals();
  $('#emote-tray').hidden = true;
  const P = controls.player;
  let comp = spirits?.companion && spirits.companion.fade > 0.5 ? spirits.companion : null;
  document.body.classList.add('photo-mode');
  if (comp && comp.pos.distanceTo(P.pos) > 1.7) {
    // Primero lo llamás: viene corriendo a tu lado.
    spirits.call();
    for (let i = 0; i < 30 && comp.pos.distanceTo(P.pos) > 1.7; i++) await later(100);
  }
  const center = P.pos.clone();
  if (comp && comp.pos.distanceTo(P.pos) < 2.6) {
    // Se sienta a tu lado y mira a cámara.
    center.lerp(comp.pos, 0.4);
    spirits.cuddle(comp, true); // con una sonrisa para la foto
  }
  const dist = comp ? 3.4 : 2.8;
  let stand = null;
  for (const off of [0.55, -0.55, 0.95, -0.95, 0]) {
    const a = P.heading + off;
    const s = new THREE.Vector3(center.x + Math.sin(a) * dist, 1.3, center.z + Math.cos(a) * dist);
    if (!controls.blocked(s.x, s.z, 0.25)) { stand = s; break; }
  }
  stand ||= new THREE.Vector3(center.x + Math.sin(P.heading) * dist, 1.4, center.z + Math.cos(P.heading) * dist);
  controls.flyTo(stand, center.clone().setY(0.82), async () => {
    me.wave();
    await later(550);
    $('#flash').hidden = false;
    tick();
    haptic(15);
    const url = await grabFrame();
    setTimeout(() => { $('#flash').hidden = true; }, 500);
    document.body.classList.remove('photo-mode');
    shooting = false;
    controls.follow();
    if (!url) return toast('No pudimos sacar la foto en este navegador.');
    const caption = comp ? `Paseando con ${comp.name} 🐾` : 'En el jardín de las huellitas 🌼';
    const when = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
    const pc = await polaroid(url, { caption, sub: `${when} · Encendé una huellita` });
    const blob = await canvasBlob(pc, 'image/jpeg', 0.92);
    if (!blob) return toast('No pudimos sacar la foto en este navegador.');
    if (lastPhoto?.url) URL.revokeObjectURL(lastPhoto.url);
    lastPhoto = { blob, url: URL.createObjectURL(blob), name: comp?.name || 'jardin', id: comp?.memorialId || null };
    $('#polaroid-preview').src = lastPhoto.url;
    $('#photo-dialog-sub').textContent = comp ? `Un recuerdo de tu paseo con ${comp.name}.` : 'Un recuerdo de tu visita al jardín.';
    $('#photo-dialog').showModal();
  }, { duration: reduced ? 0.3 : 1.1 });
}
async function sharePhoto() {
  if (!lastPhoto) return;
  const link = lastPhoto.id ? shareUrl(lastPhoto.id, { invite: true, name: shareName() }) : `${location.origin}/`;
  const text = lastPhoto.id ? `Paseando con ${lastPhoto.name} en el jardín de las huellitas 🐾\n👉 ${link}` : `Un jardín de luz para recordar a las mascotas que amamos 🌼\n👉 ${link}`;
  const r = await shareImage(lastPhoto.blob, `huellita-${fileSafe(lastPhoto.name)}.jpg`, text);
  if (r === 'saved') toast('📸 Foto guardada y mensaje copiado. Subila a tu historia y pegá el link.');
  else savedToast(r, 'Foto');
}
$('#photo-save').onclick = async () => {
  if (!lastPhoto) return;
  savedToast(await saveImage(lastPhoto.blob, `huellita-${fileSafe(lastPhoto.name)}.jpg`), 'Foto');
};
$('#walk-photo-btn').onclick = photoMode;
$('#photo-btn').onclick = photoMode;
// Saltar en el celular: botón propio (o tocar a tu personaje); en la compu, espacio. Con `pointerdown`: así responde al
// instante y también anda con el otro pulgar en la palanca (en iPhone, con dos dedos no llega el `click`).
$('#jump-btn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  $('#emote-tray').hidden = true;
  if (controls?.jump()) haptic(10); else if (!controls?.leap.on) toast('Acá no se puede saltar 🐾', null, true);
});
$('#jump-btn').onclick = (e) => { if (e.detail === 0) controls?.jump(); }; // con teclado o lector de pantalla
$('#photo-share').onclick = sharePhoto;
$('#photo-again').onclick = () => { $('#photo-dialog').close(); photoMode(); };

// ---------- compartir: Pasá la luz, vista previa y entrada personalizada ----------
// El nombre con el que invito: el que puse al firmar un libro, o mi apodo del jardín.
const shareName = () => store.get('huellita.signName') || visitor.name;

$('#s-pass').onclick = () => { haptic(10); shareLinkNow(); };

// La tarjeta de la vista previa: la arma y la sube quien cuida la huellita (una vez por sesión).
// También la rehace si la que está subida es de un diseño anterior (OG_VERSION).
const ogDone = new Set();
function maybeOgCard(m, force = false) {
  if (!m || !isMine(m) || api?.mode !== 'server') return;
  const fresh = m.ogCard && store.get(`huellita.ogv.${m.id}`) === String(OG_VERSION);
  if (!force && (fresh || ogDone.has(m.id))) return;
  ogDone.add(m.id);
  uploadOgCard(api, m, photoSrc(m)).then((r) => {
    if (!r?.ogCard) { ogDone.delete(m.id); return; }
    store.set(`huellita.ogv.${m.id}`, String(OG_VERSION));
    const x = memorials.find((y) => y.id === m.id);
    if (x) x.ogCard = r.ogCard;
  });
}

// "Tu luz llegó a N personas": cuántas velas se encendieron gracias a tus links.
let lightReach = 0;
async function checkReach() {
  if (!api || api.mode !== 'server') return;
  try {
    const { n } = await api.ref(myRef());
    lightReach = n;
    const seen = Number(store.get('huellita.refSeen')) || 0;
    if (n > seen) {
      store.set('huellita.refSeen', String(n));
      setTimeout(() => toast(n - seen === 1 ? '✨ Alguien encendió una vela gracias a tu invitación' : `✨ ${n - seen} personas encendieron una vela gracias a tus invitaciones`), 2600);
    }
  } catch { /* sin datos */ }
}

// Si llegó por el link de una huellita, la entrada la muestra a ella (y a quien invitó).
function personalizeSplash() {
  const m = ARRIVAL.id && memorials.find((x) => x.id === ARRIVAL.id);
  if (!m) return;
  const box = $('#splash-pet');
  box.hidden = false;
  $('#splash-photo').src = photoSrc(m);
  $('#splash-photo').alt = `Foto de ${m.name}`;
  $('#splash-name').textContent = m.name;
  $('#splash-invite').textContent = ARRIVAL.de ? `${ARRIVAL.de} te invita a encenderle una vela` : 'Te espera en el jardín';
  $('#splash-candles').textContent = m.candles > 0 ? `🕯️ ${m.candles.toLocaleString('es-AR')} ${m.candles === 1 ? 'vela encendida' : 'velas encendidas'}` : '';
  $('#splash').classList.add('has-pet');
  $('#enter-label').textContent = `Encenderle una vela a ${m.name}`;
}

// ---------- el Prado y el paseo con su espíritu ----------
let walking = null; // la huellita cuyo espíritu te acompaña
const reunited = new Set(); // con quiénes ya te reencontraste en esta visita
const canWalk = (m) => !!renderer && !!m && (m.featured || isMine(m));
const walkHud = $('#walk-hud');

function startWalk(m, { quiet = false } = {}) {
  if (!m || !spirits || !controls) return;
  closeSheet();
  closeModals();
  walking = m;
  store.set('huellita.walking', m.id);
  const key = hall?.memorialKey(m);
  const from = key !== null && key !== undefined ? hall.worldPos(key) : null;
  spirits.setPack(memorials, m.id);
  // Que el espíritu aparezca adelante de donde estás ahora (no de donde estabas en el cuadro anterior).
  spirits.setPlayer(controls.player.pos, controls.player.heading, controls.player.moving, 0.016);
  // La primera vez en la visita, el reencuentro: aparece a lo lejos y viene corriendo a buscarte.
  const reunion = !quiet && !reunited.has(m.id);
  reunited.add(m.id);
  spirits.walk(m, from, { far: reunion });
  walkHud.hidden = false;
  $('#walk-photo').src = photoSrc(m);
  $('#walk-name').textContent = m.name;
  document.body.classList.add('walking');
  hideHint();
  haptic([10, 40, 10]);
  if (!quiet) toast(reunion ? `✨ Mirá quién viene…` : `✨ ${m.name} viene a tu lado…`);
  heartbeat();
}
// A la puerta de una casita del pueblito (cada vez, una distinta: son cuatro por dentro). De la puerta para adentro vas vos.
function goHouses() {
  const ring = xmas?.village?.ring;
  if (!controls || !ring?.length) return;
  closeSheet();
  closeModals();
  goFloor(0, true);
  const n = (Number(store.get('huellita.casita')) || 0) + 1;
  store.set('huellita.casita', String(n));
  const types = ['house_a', 'house_d', 'house_b', 'house_c'];
  // La de ese estilo que esté más a mano, con lugar para pararse adelante.
  const free = (hs) => { const d = doorOf(hs, 3.6); return !controls.blocked(d.x, d.z) && !inWet(d.x, d.z); };
  const P = controls.player.pos;
  const list = ring.filter(free).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  const hs = list.find((h) => h.type === types[(n - 1) % 4]) || list[0] || ring[0];
  const a = doorOf(hs, 3.6);
  const b = doorOf(hs, 0);
  teleportPlayer(new THREE.Vector3(a.x, groundY(a.x, a.z), a.z), new THREE.Vector3(b.x, 0, b.z));
  spirits?.companion && spirits.bring(a.x + (b.z - a.z) * 0.28, a.z - (b.x - a.x) * 0.28);
  controls.follow();
  controls.snapFollow();
  setTimeout(() => toast('🏡 La puerta está abierta: acercate y entrá.', null, true), 900);
}
function goMeadow() {
  if (!controls) return;
  closeSheet();
  closeModals();
  goFloor(0, true);
  const spot = new THREE.Vector3(MEADOW.x - 5.2, 0, MEADOW.z + 5.2);
  teleportPlayer(spot, MEADOW);
  controls.follow();
  setTimeout(() => toast('🐾 El Prado de los espíritus: acá juegan las huellitas'), 700);
}
function stopWalk() {
  if (!walking) return;
  const name = walking.name;
  walking = null;
  store.set('huellita.walking', '');
  spirits?.walk(null);
  spirits?.setPack(memorials, null);
  walkHud.hidden = true;
  document.body.classList.remove('walking');
  toast(`🌈 ${name} se fue a jugar al Prado. Volvé a buscarlo cuando quieras.`);
  heartbeat();
}
// Sumar un puñado de nieve al muñeco de todos: tu personaje se agacha, vuela nieve y el muñeco crece.
let snowBusy = false;
// ---------- patinar en la laguna congelada (Navidad) ----------
let skateMarkD = 0;
let skateSide = 1;
let skateSndT = 0;
const _lastSkate = new THREE.Vector3();
function skateTick(dt, P) {
  if (!skateToldOnce) {
    skateToldOnce = true;
    toast(matchMedia('(pointer: fine)').matches
      ? '⛸️ ¡Estás patinando! Empujá con W A S D o las flechas y dejate llevar. El botón ⛸️ hace una pirueta.'
      : '⛸️ ¡Estás patinando! Empujá con el dedo y dejate llevar por el hielo. El botón ⛸️ hace una pirueta.', null, true);
  }
  const moved = _lastSkate.distanceTo(P.pos);
  _lastSkate.copy(P.pos);
  if (moved > 1) return;
  skateMarkD += moved;
  // Una rayita cada ~35 cm, alternando el pie (o dos rayitas paralelas si vas deslizando sin empujar).
  if (skateMarkD > 0.35 && P.speed > 0.6) {
    skateMarkD = 0;
    skateSide = -skateSide;
    const off = 0.09 * skateSide;
    xmas.lake.mark(P.pos.x + Math.cos(P.heading) * off, P.pos.z - Math.sin(P.heading) * off, P.heading, 0.42 + Math.min(0.4, P.speed * 0.06));
  }
  skateSndT -= dt * Math.max(0.5, P.speed) / 1.6;
  if (skateSndT < 0 && P.speed > 0.8) { skateSndT = 1; skate(P.speed / 6); }
}
let skateToldOnce = false;
function skateSpin() {
  if (!controls?.spin()) return;
  me.smile(3);
  haptic([8, 30, 8]);
  sparkle();
  spirits?.sparkle(controls.player.pos.clone().setY(1.1), new THREE.Color(1.5, 1.8, 2.3), 18);
  if (xmas?.lake) for (let k = 0; k < 10; k++) xmas.lake.mark(controls.player.pos.x + Math.cos(k * 0.63) * 0.25, controls.player.pos.z + Math.sin(k * 0.63) * 0.25, k * 0.63 + Math.PI / 2, 0.18, 0.04);
}

// ---------- el trineo de los renos (Navidad) ----------
let sleighing = false;
let sleighRide = null; // el trineo en el que vas (el del jardín o el del piso 99)
let sleighHudT = 0;
const rideQ = new THREE.Quaternion();
let rideFrom = null; // de dónde viene la cámara al despegar
const _star = new THREE.Vector3();
// El trineo del piso donde estás: el del jardín en la planta baja, el del cielo en el piso 99.
function activeRide() {
  if (!xmas) return null;
  const f = currentFloor();
  if (f === 0 && !world.colliders.up) return xmas.ride;
  if (f === FLOORS - 1 && world.colliders.up) return xmas.rideUp;
  return null;
}
// Alas de monarca (scene/wings.js): se bajan recién cuando alguien sube a los pisos del cielo.
let wings = null;
let skyland = null; // las mesetas del valle del cielo, para caminarlas (scene/skyland.js)
const SKY_SPOT = new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z + 15.5); // la terraza del salón, en los pisos altos
let ribbons = null;
let wingsAsk = null;
let wingsSaid = false;
function ensureWings() {
  if (wingsAsk || !scene) return wingsAsk;
  wingsAsk = import('./scene/wings.js').then(async (W) => {
    const low = activeTierName === 'low' || activeTierName === 'mid';
    ribbons = W.createWindRibbons(scene, { low });
    const w = W.createWings(scene, { low, reduced, flutter: wingFlap, wind: setFlightWind });
    await Promise.all([precompile(w.root, scene), precompile(ribbons.mesh, scene)]).catch(() => {});
    wings = w;
  }).catch(() => { wingsAsk = null; });
  return wingsAsk;
}
// ¿Se puede saltar desde acá? Afuera del salón, en los pisos donde el valle ya salió de las nubes.
const onMesa = () => !!world.colliders.up && !!skyland?.at(controls.player.pos.x, controls.player.pos.z);
function canFly() {
  if (!wings || sleighing || !world.colliders.up || !(heaven?.k > 0.18) || controls.gliding) return false;
  const p = controls.player.pos;
  return !insideHall(p.x, p.z) && !inCorridor(p.x, p.z);
}
// Fuera de Navidad, las mismas alas te esperan en el círculo de cempasúchil del jardín (scene/wingspot.js). Una vez afuera,
// se vuela desde cualquier lado.
let groundAir = null;
let ringT = 6; // segundos de juego antes de ir a buscarlas
let ringK = 0;
let ringSaid = !!store.get('huellita.alas');
const atRing = () => !!xmas?.ring && xmas.ring.distance(controls.player.pos) < 2.4;
function canFlyOut() {
  if (!xmas?.ring || !wings || sleighing || world.colliders.up || currentFloor() !== 0 || moves?.on || indoors?.on || mount?.ridden || me?.sitting || controls.gliding) return false;
  const p = controls.player.pos;
  return !insideHall(p.x, p.z) && (atRing() || (Math.hypot(p.x, p.z) > 62 && !inWet(p.x, p.z)));
}
function ringTick(dt, t) {
  if (!xmas?.ring || !introDone) return;
  if (!wings) { if (!wingsAsk && !world.colliders.up && (ringT -= dt) < 0) ensureWings(); return; }
  if (wings.flying) return;
  const d = xmas.ring.distance(controls.player.pos);
  const want = !world.colliders.up && !indoors?.on && d < 48 && !(moves?.on && d < 3) ? 1 : 0;
  ringK += (want - ringK) * Math.min(1, dt * 2.2);
  wings.rest(xmas.ring.pos, xmas.ring.yaw, t, ringK);
  if (!ringSaid && d < 7 && ringK > 0.8 && !document.querySelector('dialog[open]') && sheetEl.hidden && !stories?.on) {
    ringSaid = true;
    store.set('huellita.alas', '1');
    toast('🦋 Esas alas te esperan a vos. Parate en el círculo de flores y salí a volar.', null, true);
  }
}
// Para dónde conviene despegar: hacia donde mirás, salvo que ahí haya árboles o el salón.
function clearHeading(look) {
  const P = controls.player.pos;
  let best = look;
  let low = Infinity;
  for (let k = 0; k < 16; k++) {
    const off = ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 8;
    const a = look + off;
    let cost = Math.abs(off) * 1.3;
    let worst = 0;
    for (let d = 2; d < 36; d += 2.5) worst = Math.max(worst, groundAir.floor(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d) - 1.4 - d * 0.5);
    cost += worst;
    if (cost < low) { low = cost; best = a; }
  }
  return best;
}
const WING_TIPS = [
  'Dicen que las monarcas que llegan en noviembre son las almas que vienen de visita.',
  'Cada mariposa que te sigue es alguien que alguien quiso mucho.',
  'Las monarcas viajan miles de kilómetros para volver al mismo árbol.',
];
async function boardWings() {
  const out0 = canFlyOut();
  if ((!canFly() && !out0) || !me) return;
  if (moves?.on) return;
  if (me.sitting) me.sitting = false;
  const P = controls.player;
  // Se salta para afuera: hacia donde mira la cámara, si no es para el lado del salón.
  const out = Math.atan2(P.pos.x - HALL_CENTER.x, P.pos.z - HALL_CENTER.z);
  camera.getWorldDirection(_v);
  const look = Math.atan2(_v.x, _v.z);
  const off = Math.atan2(Math.sin(look - out), Math.cos(look - out));
  if (out0) groundAir ??= createGroundAir({ colliders: world.colliders });
  const yaw = out0 ? clearHeading(look) : out + THREE.MathUtils.clamp(off, -0.9, 0.9);
  if (moves && !reduced) {
    await moves.scene(() => moves.runUp(yaw)).catch(() => {});
    if (sleighing || !wings || world.colliders.up === out0) return;
  }
  ringK = 0;
  // Desde una meseta del valle: «Volver» te lleva a la terraza del salón, no a la meseta.
  wings.from(P.pos, yaw, out0 ? groundAir : null, out0 ? xmas.ring.pos : onMesa() ? SKY_SPOT : null);
  const pet = walking?.name;
  boardSleigh(wings, {
    onStar: (n, total, all) => {
      updateSleighStars(n, total, true);
      starChime(n - 1, all);
      wingFlap(0.9);
      haptic(all ? [20, 40, 20, 40, 60] : 14);
      me.smile(all ? 8 : 3);
      if (all) {
        store.set('huellita.wings.best', String(total));
        toast(`🦋 Las juntaste a todas. ${WING_TIPS[1]}`);
      } else if (n === 1) toast(out0 ? '🦋 ¡Se sumaron a tu vuelo! Hay más dando vueltas cerca del jardín.' : '🦋 ¡Se sumaron a tu vuelo! Seguí la flechita hasta el próximo enjambre.');
      else if (n === 5) toast(`🦋 ${WING_TIPS[0]}`, null, true);
      else if (n === 9) toast(`🦋 ${WING_TIPS[2]}`, null, true);
    },
    onDone: leaveSleigh,
  }, matchMedia('(pointer: fine)').matches
    ? `🦋 ${pet ? `¡A volar, ${pet}!` : '¡A volar!'} Bajá para tomar velocidad y subí para gastarla. Flechas o W A S D, Shift para aletear, E y Q para dar vueltas.`
    : `🦋 ${pet ? `¡A volar, ${pet}!` : '¡A volar!'} Deslizá el dedo: abajo te tirás en picada y tomás velocidad, arriba subís. Mantené apretado 🦋 para aletear.`);
}
async function boardSleigh(ride = activeRide(), on = null, hello = '') {
  if (!ride || sleighing || ride.flying || !controls || !me || moves?.on) return;
  // Primero se los ve subir: vos por el estribo y tu mascota de un salto (moves.js).
  let moved = false;
  if (moves && !ride.wings) {
    const pet = walking && spirits.companion;
    if (me.sitting) { me.sitting = false; me.holdMug?.(null); }
    hideHint();
    if (!reduced) moved = await moves.scene(() => moves.climbIn(ride, !!pet && !pet.d.orb && pet.fade > 0.5 && pet.pos.distanceTo(controls.player.pos) < 12)).catch((e) => { console.warn(e); return false; });
    if (sleighing || ride.flying || activeRide() !== ride) { spirits.direct(null); return; }
  }
  sleighing = true;
  controls.freeStick = true;
  sleighRide = ride;
  if (me.sitting) me.sitting = false;
  controls.stop();
  controls.held = true;
  controls.teleportCamera(camera.position.clone(), camera.position.clone().add(camera.getWorldDirection(_v)));
  const P = controls.player;
  P.speed = 0;
  P.moving = false;
  ride.seatWorld(P.pos);
  me.sitting = !ride.wings;
  me.smile(6);
  haptic(12);
  hideHint();
  ride.risk = store.get('huellita.choques') !== '0';
  const pet = walking && spirits?.seat(ride.seat) ? walking.name : null;
  ride.seat.on = !!pet;
  sleighPet = pet;
  sleighFogBase = scene.fog ? scene.fog.density : null;
  rideFrom = moved ? { a: Math.atan2(camera.position.x - P.pos.x, camera.position.z - P.pos.z), r: Math.hypot(camera.position.x - P.pos.x, camera.position.z - P.pos.z), y: camera.position.y - P.pos.y, t: 0 } : null;
  ride.camera(camera, 0, true);
  document.body.classList.add('sleighing');
  const hud = $('#sleigh-hud');
  hud.hidden = false;
  $('#sh-home').disabled = false;
  $('#sh-home').textContent = '🏡 Volver';
  hudFor(!!ride.wings);
  updateSleighStars(0, ride.stars.total);
  if (on) { ride.takeOff(on); toast(hello); return; }
  ride.takeOff({
    onStar: (n, total, all) => {
      updateSleighStars(n, total, true);
      haptic(all ? [20, 40, 20, 40, 60] : 14);
      if (all) {
        const best = Math.max(Number(store.get('huellita.sleigh.best') || 0), total);
        store.set('huellita.sleigh.best', String(best));
        toast(`🌟 ¡Juntaste las ${total} estrellas${pet ? ` con ${pet}` : ''}! El cielo entero brilla para ustedes ✨`);
        me.smile(8);
      } else if (n === 1) toast('⭐ ¡Una estrella! Seguí la flechita dorada hasta la próxima.');
    },
    onDone: leaveSleigh,
    onCrash: sleighCrash,
  });
  const desk = matchMedia('(pointer: fine)').matches;
  if (ride.upper) {
    toast(desk
      ? `🛷 ¡Arriba${pet ? `, ${pet}` : ''}! El cielo no termina nunca: volá entre los pilares nevados y las cascadas. Flechas o W A S D, Shift para ir más rápido, E para la vuelta al mundo y Q para una pirueta ✨`
      : `🛷 ¡Arriba${pet ? `, ${pet}` : ''}! El cielo no termina nunca: volá entre los pilares nevados y las cascadas. Deslizá el dedo para manejar, mantené apretado 💨 para el turbo y probá las acrobacias de la derecha ✨`);
    return;
  }
  toast(desk
    ? `🛷 ¡Arriba${pet ? `, ${pet}` : ''}! Flechas o W A S D para manejar, Shift para ir más rápido, E para la vuelta al mundo y Q para una pirueta. Pasá por los aros de las estrellas ✨`
    : `🛷 ¡Arriba${pet ? `, ${pet}` : ''}! Deslizá el dedo: a los costados doblás, arriba subís, abajo bajás. Mantené apretado 💨 para el turbo y probá las acrobacias de la derecha. Pasá por los aros de las estrellas ✨`);
}
// La misma pantalla de vuelo para el trineo y para las alas: cambian los dibujitos.
function hudFor(w) {
  $('#sleigh-hud').classList.toggle('alas', w);
  $('#sh-kind').textContent = w ? '🦋' : '⭐';
  $('#sh-turbo b').textContent = w ? '🦋' : '💨';
  $('#sh-turbo span').textContent = w ? 'Aletear' : 'Turbo';
  $('#sh-turbo').setAttribute('aria-label', w ? 'Aletear (mantené apretado)' : 'Turbo (mantené apretado)');
  $('#sh-loop span').textContent = w ? 'Voltereta' : 'Vuelta al mundo';
  $('#sh-loop').setAttribute('aria-label', w ? 'Voltereta' : 'Vuelta al mundo');
}
function updateSleighStars(n, total, pop = false) {
  $('#sh-n').textContent = n;
  $('#sh-t').textContent = total;
  if (pop) {
    const el = $('#sleigh-hud .sh-stars');
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
}
// La flechita que apunta a la estrella más cercana (en la pantalla) y cuántos metros faltan.
function sleighHud(dt) {
  sleighHudT -= dt;
  if (sleighHudT > 0) return;
  sleighHudT = 0.08;
  const arrow = $('#sh-arrow');
  const ride = sleighRide;
  const can = ride.canTrick;
  $('#sh-loop').disabled = !can;
  $('#sh-roll').disabled = !can;
  $('#sh-land').hidden = !can;
  if ($('#sh-danger').hidden === ride.danger) { $('#sh-danger').hidden = !ride.danger; if (ride.danger) haptic([30, 40, 30]); }
  $('#sleigh-hud').style.setProperty('--turbo', ride.turbo.toFixed(2));
  const alt = Math.max(0, ride.altitude);
  const altEl = $('#sh-alt');
  altEl.style.setProperty('--h', `${Math.min(100, (alt / ride.ceiling) * 100).toFixed(1)}%`);
  $('#sh-alt-n').textContent = `${Math.round(alt)} m`;
  const J = !ride.upper && journeyTarget;
  $('#sh-ic').textContent = J ? PLACE_TYPES[J.type].ic : '';
  // (Mientras se lee el cartel de un lugar, la flecha espera: quedaba debajo de su dibujo.)
  if (ride.mode === 'home' || placeT > 1 || (!J && !ride.nextStar(_star))) { arrow.hidden = true; return; }
  if (J) _star.set(J.x, Math.max(12, controls.player.pos.y), J.z);
  const dist = Math.round(_star.distanceTo(controls.player.pos));
  _v.copy(_star).project(camera);
  const behind = _v.z > 1;
  let ax = behind ? -_v.x : _v.x;
  let ay = behind ? -_v.y : _v.y;
  const onScreen = !J && !behind && Math.abs(_v.x) < 0.85 && Math.abs(_v.y) < 0.8;
  arrow.hidden = onScreen;
  if (onScreen) return;
  if (Math.hypot(ax, ay) < 1e-3) ay = 1;
  arrow.style.setProperty('--a', `${Math.atan2(ax, ay)}rad`);
  $('#sh-dist').textContent = dist > 950 ? `${(dist / 1000).toFixed(1).replace('.', ',')} km` : `${dist} m`;
}
// Te estrellaste. El trineo arde en la nieve, vos te apagás un ratito… y tu mascota, que es un espíritu y no le hace nada el
// fuego, te encuentra y te trae de vuelta. Después arrancás de nuevo, con el trineo entero.
let crashes = 0;
async function sleighCrash(kind) {
  const ride = sleighRide;
  const me0 = me;
  crashes++;
  sleighTurbo = false;
  $('#sh-turbo').classList.remove('on');
  $('#sh-danger').hidden = true;
  $('#toast').hidden = true;
  document.body.classList.add('crashed');
  me0.sitting = false;
  crash();
  setFire(1);
  haptic([90, 40, 60, 30, 140]);
  const veil = $('#crash-veil');
  const p = $('#crash-text');
  const say = async (txt) => { p.classList.remove('in'); await later(p.textContent ? 480 : 30); p.textContent = txt; p.classList.add('in'); };
  veil.classList.remove('on', 'gold');
  p.textContent = '';
  // Quién viene a buscarte: con quien paseabas; si ibas solo, la tuya; si no, Luca.
  const hero = (walking && memorials.find((x) => x.id === walking.id)) || memorials.find((x) => isMine(x)) || memorials.find((x) => x.featured) || memorials[0];
  if (walking) spirits.unseat(ride.thrown.pos.clone().add(new THREE.Vector3(7, 0, 5)));
  // La escena va con el tiempo del 3D (si el teléfono va lento, los carteles esperan al golpe).
  const at = async (sec) => { const t0 = performance.now(); while (ride.crashT < sec && performance.now() - t0 < 9000) await later(60); };
  await at(3.3); // primero se ve el golpe y el fuego
  veil.hidden = false;
  void veil.offsetWidth;
  veil.classList.add('on');
  heart(1);
  later(1100).then(() => heart(0.7));
  later(2500).then(() => heart(0.4));
  await say(crashes > 1 ? 'Otra vez te apagaste un ratito…' : 'Te apagaste un ratito…');
  await at(5.3);
  if (hero && !walking) startWalk(hero, { quiet: true });
  spirits?.call();
  await at(6.1);
  await say(hero ? `…pero ${hero.name} vio tu luz en la nieve.` : '…pero alguien vio tu luz en la nieve.');
  starChime(2);
  await at(8.4);
  await say('Y vino a buscarte.');
  veil.classList.add('gold');
  starChime(4, true);
  await later(1500);
  setFire(0);
  ride.recover();
  leaveSleigh({ quiet: true });
  spirits?.bring?.(controls.player.pos.x + Math.sin(controls.player.heading) * 1.3, controls.player.pos.z + Math.cos(controls.player.heading) * 1.3);
  document.body.classList.remove('crashed');
  p.classList.remove('in');
  veil.classList.remove('on');
  me?.smile(8);
  me?.hug?.();
  await later(700);
  spirits?.treat();
  haptic([10, 60, 10, 60, 24]);
  const why = { nieve: 'Bajaste muy en picada', montaña: 'La montaña no se corrió', árbol: 'Ese árbol estaba ahí desde antes', pino: 'Ese pino estaba ahí desde antes', gigante: 'Un árbol gigante, y vos a fondo', hielo: 'El arco de hielo no perdona', casa: 'Casi entrás a una casita por el techo' }[kind] || 'Qué golpe';
  toast(`🤍 ${hero ? `${hero.name} te trajo de vuelta. ` : ''}${why}. Los renos están bien y ya arreglaron el trineo.`, { label: 'Volar de nuevo', fn: () => { if (activeRide()) boardSleigh(); } });
  await later(600);
  veil.hidden = true;
  veil.classList.remove('gold');
  p.textContent = '';
}
async function leaveSleigh({ quiet = false } = {}) {
  const ride = sleighRide;
  if (!ride) return;
  const away = ride.away;
  if (ride.wings && ride.upper && !away && xmas?.rideUp?.away) xmas.rideUp.comeBack(); // volviste con alas: el trineo también
  ride.resetCamera(camera);
  const P = controls.player;
  // Al costado del trineo, en un lugar libre (con 4 renos o cerca de un árbol el costado podía caer adentro de algo)
  // y mirando para afuera: si mirabas al trineo, lo primero que hacías al caminar era chocarlo.
  const out = controls.freeSpot(ride.seatWorld(new THREE.Vector3(), 3.2));
  rideFrom = null;
  const seen = !quiet && !ride.wings && !reduced && moves;
  if (!seen) controls.held = false;
  me.sitting = !!seen;
  me.group.quaternion.identity();
  if (!seen) controls.placePlayer(out, ride.wings ? out.clone().add(ride.upper ? new THREE.Vector3(HALL_CENTER.x - out.x, 0, HALL_CENTER.z - out.z) : new THREE.Vector3(Math.sin(ride.yaw), 0, Math.cos(ride.yaw))) : out.clone().multiplyScalar(2).sub(ride.home));
  if (!seen) {
    spirits?.unseat(out.clone().add(new THREE.Vector3(Math.sin(P.heading + 1.6), 0, Math.cos(P.heading + 1.6))));
    controls.follow({ duration: 1.2 });
  } else {
    P.heading = ride.yaw;
    ride.seatWorld(P.pos);
    const away2 = Math.atan2(out.x - P.pos.x, out.z - P.pos.z);
    const petOut = controls.freeSpot(new THREE.Vector3(out.x + Math.sin(away2 + 1.75) * 0.95, 0, out.z + Math.cos(away2 + 1.75) * 0.95), 2);
    // La cámara queda del lado por donde bajan, y recién después vuelve atrás tuyo.
    for (const [q, r] of [[0.55, 3.4], [-0.55, 3.4], [1, 3], [-1, 3], [0.3, 2.6], [-0.3, 2.6], [1.4, 3], [-1.4, 3]]) {
      const c = new THREE.Vector3(out.x + Math.sin(away2 + q) * r, 0, out.z + Math.cos(away2 + q) * r);
      if (controls.blocked(c.x, c.z)) continue;
      c.y = groundY(c.x, c.z, world.colliders.up) + 1.8;
      controls.flyTo(c, ride.seatWorld(new THREE.Vector3()).lerp(out, 0.4).setY(P.pos.y + 0.55), null, { duration: 0.8 });
      break;
    }
    moves.scene(async () => {
      await moves.climbOut(ride, out, spirits?.companion?.state === 'ride' ? petOut : null);
      // Quedan mirando para adelante del trineo: así la cámara no termina arriba de él.
      const dif = Math.atan2(Math.sin(away2 - ride.yaw), Math.cos(away2 - ride.yaw));
      await moves.turn(ride.yaw + dif * 0.4, 0.35);
    }).catch((e) => console.warn(e)).then(() => {
      if (sleighing) return;
      if (spirits?.companion?.state === 'ride') spirits.unseat(petOut);
      if (Math.hypot(P.pos.x - out.x, P.pos.z - out.z) > 1.5) controls.placePlayer(out, out.clone().multiplyScalar(2).sub(ride.home));
      ride.seat.on = false;
      moves.back();
    });
  }
  sleighing = false;
  controls.freeStick = false;
  sleighRide = null;
  sleighTurbo = false;
  $('#sh-turbo').classList.remove('on');
  if (ride.upper && scene.fog && sleighFogBase !== null) scene.fog.density = sleighFogBase;
  sleighFogBase = null;
  document.body.classList.remove('sleighing');
  $('#sleigh-hud').hidden = true;
  const { got, total } = ride.stars;
  haptic(10);
  $('#sh-land').hidden = true;
  if (quiet) return;
  if (away) {
    if (ride.wings) toast(sleighSaid.wland ? '🦋 Cuando quieras, tocá «Volar» y seguimos' : '🦋 Bajaste. Caminá, mirá, quedate un rato: cuando quieras seguir, tocá «Volar» acá arriba.');
    else toast(sleighSaid.land ? '🛷 El trineo te espera acá' : '🛷 Bajaste. Caminá, mirá, quedate un rato: el trineo y los renos te esperan acá.');
    if (ride.upper && !sleighSaid.sky) {
      sleighSaid.sky = true;
      const hs = skyland?.at(controls.player.pos.x, controls.player.pos.z)?.cabin;
      toast(`🏔️ Bajaste arriba de las nubes. ${NAVIDAD ? 'El lago está helado: se patina' : 'Mirá el agua que cae al vacío'}${hs ? ', y hay una casita con la luz prendida' : ''}.`);
    }
    if (ride.wings) sleighSaid.wland = true;
    else sleighSaid.land = true;
    return;
  }
  if (ride.wings) {
    toast(got >= total ? '🦋 Volviste con todas las monarcas. Se quedan un ratito y siguen viaje.'
      : got ? `🦋 ¡Qué vuelo! Te siguieron ${got} de ${total} enjambres.` : '🦋 ¡Qué lindo vuelo! Las alas te esperan acá.');
    return;
  }
  toast(got >= total ? '🛷 ¡Qué viaje! Los renos se quedan contentos y con la nariz fría 🦌✨'
    : got ? `🛷 ¡Qué paseo! Juntaste ${got} de ${total} estrellas. Los renos te esperan para otra vuelta 🦌`
      : '🛷 ¡Qué lindo paseo! Los renos te esperan para otra vuelta 🦌');
}
// Acrobacias: la vuelta al mundo (un rizo entero) y la pirueta (un tirabuzón). Botones en pantalla o teclas E y Q.
function sleighTrick(kind) {
  const ride = sleighRide;
  if (!ride || !sleighing || !ride.canTrick) return false;
  const ok = kind === 'loop' ? ride.loop() : ride.roll(controls.input().x < -0.2 ? -1 : controls.input().x > 0.2 ? 1 : 0);
  if (!ok) return false;
  const btn = $(kind === 'loop' ? '#sh-loop' : '#sh-roll');
  btn.classList.remove('go');
  void btn.offsetWidth;
  btn.classList.add('go');
  haptic(kind === 'loop' ? [18, 60, 18, 60, 30] : [12, 40, 12]);
  me?.smile(4);
  const n = ride.tricks;
  if (kind === 'loop' && !sleighSaid.loop) {
    sleighSaid.loop = true;
    toast(sleighPet ? `🔄 ¡La vuelta al mundo! ${sleighPet} se agarra fuerte… ¡y le encanta! 🦌✨` : '🔄 ¡La vuelta al mundo! Los renos ni se despeinan 🦌✨');
  } else if (kind === 'roll' && !sleighSaid.roll) {
    sleighSaid.roll = true;
    toast('🌀 ¡Qué pirueta! Probá doblar mientras la hacés: gira para ese lado.');
  } else if (n === 10) toast('🎪 ¡Diez acrobacias! Ya sos parte del circo de los renos 🦌🌟');
  return true;
}
let sleighPet = null;
let sleighTurbo = false;
let sleighFogBase = null;
const sleighSaid = { loop: false, roll: false };
const sleighPrev = { loop: false, roll: false };
// Las teclas cuentan al apretarlas (no mientras quedan apretadas).
function sleighKeys(inp) {
  if (inp.loop && !sleighPrev.loop) sleighTrick('loop');
  if (inp.roll && !sleighPrev.roll) sleighTrick('roll');
  sleighPrev.loop = inp.loop;
  sleighPrev.roll = inp.roll;
}
// Bien alto, la niebla se abre para ver el jardín, el pueblito y las montañas desde arriba.
function sleighFog(ride) {
  if (!scene.fog || sleighFogBase === null) return;
  const k = THREE.MathUtils.smoothstep(ride.altitude, 18, 140);
  if (ride.upper) scene.fog.density = sleighFogBase * (1 - 0.55 * k);
}
// En el jardín la niebla abraza; lejos y arriba se abre, y ahí se ve lo grande que es el mundo.
let gardenFog = null;
function openFog(dt) {
  if (!scene.fog) return;
  gardenFog ??= scene.fog.density;
  const P = controls.player.pos;
  const far = THREE.MathUtils.smoothstep(Math.hypot(P.x, P.z), 120, 380);
  const high = sleighing ? THREE.MathUtils.smoothstep(P.y, 14, 150) : 0;
  let want = gardenFog * (1 - 0.34 * far) * (1 - 0.7 * high);
  want *= 1 + (xmas?.storm || 0) * (sleighing ? 0.5 : 1.25);
  scene.fog.density += (want - scene.fog.density) * Math.min(1, dt * 1.5);
}

// ---------- el viaje por el mundo infinito (regiones, lugares descubiertos, estelas) ----------
const PLACES_KEY = 'huellita.lugares';
let places = (() => { try { return JSON.parse(store.get(PLACES_KEY) || '{}') || {}; } catch { return {}; } })();
const placeCount = () => Object.keys(places).length;
let placeT = 0;
let targetT = 0;
let journeyTarget = null; // la maravilla sin descubrir más cercana (para la flecha)
let starPetT = 16; // volando afuera del jardín, a los ~15 s aparece tu mascota hecha de estrellas
let starPetSeen = false;
// El cartel grande de los lugares (y el de cada constelación): aparece, se lee y se va solo.
function placeCard(ic, title, line, small, secs = 6.5, low = false) {
  const el = $('#place-card');
  el.classList.toggle('low', low);
  el.querySelector('i').textContent = ic;
  el.querySelector('b').textContent = title;
  el.querySelector('span').textContent = line;
  el.querySelector('small').textContent = small;
  el.hidden = false;
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
  placeT = secs;
}
function onPlace(r, T) {
  if (r.type === 'jardin') return;
  const fresh = !places[r.key];
  if (fresh) {
    places[r.key] = { n: r.name, t: r.type, x: Math.round(r.x), z: Math.round(r.z), at: Date.now() };
    store.set(PLACES_KEY, JSON.stringify(places));
    starChime(placeCount(), true);
    haptic([14, 60, 24]);
    me?.smile(5);
  }
  const n = placeCount();
  placeCard(T.ic, r.name, T.line, fresh ? (n === 1 ? 'Tu primer lugar descubierto' : `Lugar descubierto · ya van ${n}`) : 'Volviste');
  journeyTarget = null;
  targetT = 0;
}
function updateJourney(dt, t) {
  const W = xmas.wonders;
  if (!W) return;
  openFog(dt);
  const P = controls.player.pos;
  const ride = sleighing && !sleighRide.upper ? sleighRide : null;
  W.update(dt, t, camera.position, scene.fog, P, ride, onPlace, renderer.domElement.height);
  if (placeT > 0 && (placeT -= dt) <= 0) $('#place-card').hidden = true;
  skyTick(dt, t);
  W.starPet.aspect = camera.aspect;
  const flying = ride && (ride.mode === 'fly' || ride.mode === 'loop') ? ride : null;
  // Estelas de siete estrellas: la última da un envión.
  const got = W.trails.update(flying ? P : null);
  if (got) {
    starChime(got.n - 1, got.all);
    haptic(got.all ? [20, 40, 40] : 10);
    if (got.all) {
      flying.push(1);
      jingle(9, 0.8);
      if (!sleighSaid.trail) { sleighSaid.trail = true; toast('🌠 ¡Las siete estrellas! Agarrate: viene un envión.', null, true); }
    }
  }
  if (!flying) return;
  // Pasar por adentro de un arco de hielo.
  if (W.arches.crossed(P)) {
    flying.push(0.6);
    starChime(6, true);
    haptic([12, 40, 30]);
  }
  // La flecha: afuera del jardín apunta a la maravilla sin descubrir más cercana.
  targetT -= dt;
  if (targetT < 0) {
    targetT = 1;
    const far = Math.hypot(P.x, P.z) > 150 || ride.stars.got >= ride.stars.total;
    journeyTarget = far ? regionsNear(P.x, P.z, 2600).find((r) => r.type !== 'jardin' && !places[r.key]) ?? null : null;
  }
  // Tu mascota hecha de estrellas (la que paseás; si no, la tuya; si no, Luca).
  if (!W.starPet.on) {
    if (Math.hypot(P.x, P.z) > 120 && P.y > 14) starPetT -= dt;
    if (starPetT < 6) {
      const own = memorials.filter((m) => isMine(m));
      const m = walking ? memorials.find((x) => x.id === walking.id) || walking : own[0] || memorials.find((x) => x.featured) || memorials[0];
      if (m) prepareStarPet(m);
    }
    if (starPetT < 0 && W.starPet.start(ride)) {
      starPetT = 70 + Math.random() * 30;
      starChime(9, true);
      const nm = starPetName;
      setTimeout(() => toast(starPetSeen ? `✨ ${nm} volvió a correr con vos` : `✨ Mirá el cielo… es ${nm}. Ahora corre entre las estrellas, y hoy corre con vos`), 3200);
      starPetSeen = true;
      me?.smile(12);
    }
  }
}
// ---------- el lago de las constelaciones (scene/skylake.js) y tu reflejo (scene/reflect.js) ----------
let sky = null;
let mirror = null; // los reflejos: también en el hielo de los lagos donde se patina
let skyAsk = null;
let skyT = 0;
let skySaid = false;
const mirrorRoots = () => [me?.group, spirits?.companion && !spirits.companion.d.orb ? spirits.companion.pet.mesh : null, mount?.group];
function skyTick(dt, t) {
  const P = controls.player.pos;
  if ((skyT -= dt) < 0) {
    skyT = 1.2;
    // Se baja recién cuando hay un lago cerca: uno de constelaciones a la vista o hielo a unos pasos.
    const near = regionsNear(P.x, P.z, 760, 'espejo')[0] || null;
    const ice = !world.colliders.up && [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].some(([x, z]) => onIce(P.x + x, P.z + z));
    if ((near || ice) && !skyAsk) {
      skyAsk = import('./scene/skylake.js').then(async (M) => {
        const S = M.createSkyLake(xmas.wonders.group, xmas.wonders.U, { petTexture: hall.petTexture, reduced });
        const R = M.createReflections(scene);
        R.sync(mirrorRoots());
        await Promise.all([precompile(S.group, scene), precompile(R.group, scene)]).catch(() => {});
        sky = S;
        mirror = R;
        sky.setMemorials(memorials, isMine);
      }).catch((e) => { console.warn(e); skyAsk = null; });
    }
    if (sky) { sky.setRegion(near); if (near) sky.setMemorials(memorials, isMine); }
  }
  if (!sky) return;
  sky.hold = !!obit;
  sky.update(dt, t, P, renderer.domElement.height, camera.aspect, skyEvents);
  const wet = onSkyLake(P.x, P.z);
  const ice = !wet && !sleighing && controls.skating;
  mirror.update(dt, t, mirrorRoots(), wet ? 0.09 : 0.03, sleighing || indoors?.on || world.colliders.up ? 0 : wet ? 0.78 : ice ? 0.34 : 0, wet ? 0.012 : 0.004);
}
const onSkyLake = (x, z) => !!sky?.region && !world.colliders.up && mirrorNear(x, z, -1);
const skyEvents = {
  note(k) { starChime(k % 10); haptic(5); },
  done(e, fresh) {
    const m = e.m;
    if (!m) return placeCard('💫', 'Un lugar en el cielo', 'Esta constelación espera a tu mascota', 'Tocá el botón para sumarla', 5.5, true);
    if (fresh) { starChime(4, true); haptic([12, 50, 20]); me?.smile(6); }
    const own = walking?.id === m.id;
    if (own && fresh) spirits.leap(1, 0.2);
    const line = own ? 'Está en el cielo… y también acá, caminando con vos' : m.message || 'Siempre en nuestro corazón';
    placeCard('💫', m.name, line, m.birthYear && m.passedYear ? `${m.birthYear} – ${m.passedYear}` : fresh ? 'Mirá el cielo' : '', 5.5, true);
    if (!skySaid) { skySaid = true; later(7000).then(() => toast('💫 Su constelación subió al cielo. Cada una de las otras también es alguien.', null, true)); }
  },
};
function skyAction(P) {
  if (!onSkyLake(P.pos.x, P.pos.z)) return null;
  const e = sky.under(P.pos);
  if (!e) return null;
  if (!e.m) return { kind: 'add', ic: '＋', lbl: 'Sumar a tu mascota', key: 'sky:add', run: () => addFromCell() };
  if (e === sky.current && sky.medalOut) return { kind: 'visit', ic: '🕯️', lbl: e.m.name, key: `sky:${e.m.id}`, run: () => visitHere(e.m, sky.medal) };
  return null;
}
let starPetName = '';
let starPetId = null;
// Se arma y se compila unos segundos antes de que aparezca (así no se traba el vuelo).
function prepareStarPet(m) {
  if (starPetId === m.id) return;
  starPetId = m.id;
  starPetName = m.name;
  const g = xmas.wonders.starPet.prepare(m);
  if (!g) return;
  g.visible = true;
  renderer.compileAsync?.(g, camera, scene).catch(() => {}).finally(() => { if (!xmas.wonders.starPet.on) g.visible = false; });
}
// ---------- las aguas termales (scene/termas.js) y meterse con tu mascota (soak.js) ----------
let termas = null;
let soak = null;
let termasAsk = null;
let termasT = 0;
function termasTick(dt, t) {
  const P = controls.player.pos;
  if ((termasT -= dt) < 0) {
    termasT = 0.8;
    const C = sleighing ? camera.position : P;
    const r = !world.colliders.up && xmas ? regionsNear(C.x, C.z, 620, 'termas')[0] || null : null;
    if (r && !termasAsk) {
      termasAsk = Promise.all([import('./scene/termas.js'), import('./soak.js')]).then(async ([T, S]) => {
        const kit = T.createTermas(xmas.wonders.group, xmas.wonders.U, { tier, colliders: world.colliders, reduced });
        kit.set(poolsOf(r));
        kit.root.visible = false;
        await precompile(kit.root, scene).catch(() => {});
        soak = S.createSoak({ controls, camera, spirits, moves, haptic, store, reduced, getMe: () => me, say: (msg) => toast(msg, null, true), sound: { dip: () => landSound('water', 0.6) } });
        termas = kit;
        termasT = 0;
      }).catch((e) => { console.warn(e); termasAsk = null; });
    }
    termas?.set(r && poolsOf(r));
  }
  if (!termas) return;
  if (soak.on && (sleighing || world.colliders.up || indoors?.on)) soak.drop();
  termas.update(t, renderer.domElement.height);
}
// ---------- el alebrije que te encuentra afuera del jardín (mount.js) ----------
let mount = null;
let mountAsk = null;
const lakePetals = { add: (x, y, z, s, k) => (onSkyLake(x, z) ? sky.ripple(x, z, 1.1) : petals?.add(x, y, z, s, k)) }; // sobre el lago de las constelaciones, anillos
const NO_LEAP = { on: false, pre: 0, vy: 0, h: 0, t: 0, top: 0 };
function mountTick(dt, t) {
  if (mount) { mount.update(dt, t); return; }
  // Se baja recién cuando ya estás saliendo del jardín.
  if (mountAsk || !introDone || world.colliders.up || Math.hypot(controls.player.pos.x, controls.player.pos.z) < 84) return;
  mountAsk = import('./mount.js').then((M) => {
    mount = M.createMount({
      scene, controls, camera, colliders: world.colliders, spirits, moves, tween, haptic, reduced, getMe: () => me,
      coarse: !matchMedia('(pointer: fine)').matches,
      busy: () => !introDone || sleighing || moves?.on || train?.riding || world.colliders.up || !!indoors?.on || !!stories?.on || !!obit || !sheetEl.hidden,
      // Con Fausto no aparece: ese lugar es de él.
      quiet: (p) => Math.hypot(p.x - GUARD.x, p.z - GUARD.z) < 112,
      place: (p) => (xmas?.wonders ? regionsNear(p.x, p.z, 2600).find((r) => r.type !== 'jardin' && !places[r.key]) ?? null : null),
      petals: () => lakePetals,
      wet: (x, z) => inWet(x, z),
      say: (msg) => toast(msg, null, true),
      sound: { chime: () => starChime(3), flap: () => wingFlap(1), hoof: (k) => step('snow', k) },
      compile: (g) => precompile(g, scene),
    });
  }).catch((e) => { console.warn(e); mountAsk = null; });
}
// ---------- el trencito que da la vuelta al jardín (railway.js; scene/train.js) ----------
let train = null;
let trainAsk = null;
let trainKit = null;
let trainWait = 4; // segundos de juego antes de ir a buscarlo
let trainSaid = !!store.get('huellita.tren');
const trainPicks = () => (trainKit?.group.visible ? trainKit.pickables.filter((o) => o.visible) : []);
function trainTick(dt, t) {
  if (train) {
    train.update(dt, t, renderer.domElement.height);
    // La primera vez que se lo oye pasar de cerca, el jardín te cuenta qué es.
    if (!trainSaid && introDone && !train.riding && train.speed > 2 && Math.hypot(controls.player.pos.x, controls.player.pos.z) > 40 && train.car.distanceTo(controls.player.pos) < 62 && !document.querySelector('dialog[open]') && sheetEl.hidden) {
      trainSaid = true;
      store.set('huellita.tren', '1');
      toast('🚂 ¿Oís? Es el trencito: da la vuelta por el pueblito y para en tres estaciones. Subite cuando quieras.', null, true);
    }
    return;
  }
  if (trainAsk || !NAVIDAD || !xmas || !introDone || (trainWait -= dt) > 0 || document.querySelector('dialog[open]')) return;
  trainAsk = Promise.all([import('./scene/train.js'), import('./railway.js')]).then(async ([T, R]) => {
    trainKit = await T.createTrain(scene, { tier, colliders: world.colliders, pixelRatio: renderer.getPixelRatio(), reduced, onlySeen, pause: breathe });
    trainKit.group.visible = false;
    await precompile(trainKit.group, scene).catch(() => {});
    setDeck(deckY);
    dressTrain();
    train = R.createRailway({
      train: trainKit, controls, camera, colliders: world.colliders, spirits, moves, tween, haptic, reduced, getMe: () => me,
      awake: () => !world.colliders.up && !indoors?.on && !sleighing,
      say: (msg) => toast(msg, null, true),
      card: (ic, title, line) => placeCard(ic, title, line, '', 5, true),
      giveMug: () => { const mug = xmas?.fire?.makeMug?.(); if (mug && me.sitting && !me.mug) me.holdMug(mug); },
      sound: { chuff: trainChuff, clack: trainClack, hiss: trainHiss, whistle: trainWhistle, bell: () => stationBell(0.9) },
    });
  }).catch((e) => { console.warn(e); trainAsk = null; trainWait = 30; });
}
// Los retratos de los costados: la destacada, las tuyas y otras que rotan por día (las mismas fotos del árbol).
function dressTrain() {
  if (!trainKit) return;
  trainKit.setPhotos(treeList(), hall.petTexture);
}
// ---------- el Mercado de las Huellitas (market.js; scene/market.js) ----------
let market = null;
let marketKit = null;
let marketAsk = null;
let marketWait = 7;
let marketSaid = !!store.get('huellita.mercado.visto');
function ensureMarket() {
  return marketAsk ??= Promise.all([import('./scene/market.js'), import('./market.js')]).then(async ([S, L]) => {
    marketKit = await S.createMarket(scene, { tier, colliders: world.colliders, frosty: NAVIDAD, onlySeen, pause: breathe });
    marketKit.root.visible = false;
    dressMarket();
    await precompile(marketKit.root, scene).catch(() => {});
    marketKit.root.visible = true;
    market = L.createMarketplay({
      M: marketKit, controls, spirits, moves, haptic, reduced, store, getMe: () => me,
      say: (msg) => toast(msg, null, true),
      sit: sitOnSofa,
      petName: () => walking?.name || memorials.find((m) => isMine(m))?.name || hall.featured?.name || 'Luca',
      visit: (photo) => { const m = memorials.find((x) => x.id === photo.userData.id); return m ? { kind: 'visit', ic: '🕯️', lbl: m.name, key: `mk:${m.id}`, run: () => visitHere(m, photo) } : null; },
      sound: { chime: () => petalNote(2), leave: (k) => (k === 'vela' ? sparkle() : bells(3, 0.5)), treat: () => petVoice(walking?.species || 'perro') },
    });
  }).catch((e) => { console.warn(e); marketAsk = null; marketWait = 30; });
}
function dressMarket() { marketKit?.setPhotos(treeList(), hall.petTexture); }
const marketPicks = () => (marketKit?.root.visible ? marketKit.pickables : []);
function marketTick(dt, t) {
  const P = controls.player.pos;
  if (!market) {
    if (!marketAsk && introDone && xmas && !world.colliders.up && (marketWait -= dt) < 0 && Math.hypot(P.x - MARKET.x, P.z - MARKET.z) < 95 && !document.querySelector('dialog[open]')) ensureMarket();
    return;
  }
  const d = Math.hypot(camera.position.x - MARKET.x, camera.position.z - MARKET.z);
  marketKit.root.visible = !world.colliders.up && d < 260;
  if (!marketKit.root.visible) return;
  if (d < 60) marketKit.update(dt, t, P, renderer.domElement.height);
  if (sleighing || world.colliders.up || indoors?.on) market.drop();
  if (!marketSaid && introDone && !sleighing && inMarket(P.x, P.z)) {
    marketSaid = true;
    store.set('huellita.mercado.visto', '1');
    placeCard('🎪', 'Mercado de las Huellitas', 'Elegí algo en un puesto y dejalo en la ofrenda de todos.', '', 6);
  }
}
// Desde el menú: en la entrada, con el quiosco y la ofrenda de frente.
async function goMarket() {
  if (!controls || !xmas) return;
  closeSheet();
  closeModals();
  goFloor(0, true);
  const g = around(GATE, MARKET.r + 1.2);
  teleportPlayer(new THREE.Vector3(g.x, groundY(g.x, g.z), g.z), new THREE.Vector3(MARKET.x, 0, MARKET.z));
  controls.follow();
  controls.snapFollow();
  await ensureMarket();
  if (!marketKit) toast('No se pudo abrir el mercado. Probá de nuevo en un ratito.');
}
// ---------- el homenaje a Fausto (guardian.js; scene/guardian.js el gigante, scene/guardianglade.js su claro) ----------
// Se baja solo a los pocos segundos de entrar: se ve desde lejos, entre la bruma. El claro (flores, velas, ofrenda) aparece
// recién cuando te vas acercando.
let giant = null;
let glade = null;
let guardian = null;
let giantAsk = null;
let gladeAsk = null;
let giantWait = 9;
let giantCard = false;
let giantSaid = !!(store.get('huellita.fausto.aviso') || store.get('huellita.fausto.visto')); // una sola vez se cuenta que está
let giantTell = 34;
const faustoOf = () => memorials.find((m) => m.id === 'fausto');
const giantAway = () => Math.hypot(camera.position.x - GUARD.x, camera.position.z - GUARD.z);
function ensureGiant() {
  return giantAsk ??= import('./scene/guardian.js').then(async (S) => {
    const parts = await S.loadGuardian();
    await breathe();
    const g = S.createGuardian(scene, { tier, fog: scene.fog, parts });
    g.mesh.visible = false;
    await precompile(g.mesh, scene).catch(() => {});
    giant = g;
    controls.setTall({ x: GUARD.x, z: GUARD.z, h: GUARD.H * 0.985, r: 190, out: 9 });
  }).catch((e) => { console.warn(e); giantAsk = null; giantWait = 30; });
}
function ensureGlade() {
  return gladeAsk ??= Promise.all([ensureGiant(), import('./scene/guardianglade.js'), import('./guardian.js')]).then(async ([, S, L]) => {
    if (!giant) throw new Error('sin gigante');
    const root = new THREE.Group();
    root.visible = false;
    const g = await S.createGlade(root, { tier, fog: scene.fog, petTexture: hall.petTexture, memorial: faustoOf(), onlySeen, pause: breathe, moon: MOON, G: giant.U });
    scene.add(root);
    await precompile(root, scene).catch(() => {});
    glade = g;
    glade.root = root;
    guardian = L.createGuardianplay({
      G: giant, glade, controls, camera, spirits, moves, haptic, reduced, store, getMe: () => me,
      say: (msg) => toast(msg, null, true),
      card: () => placeCard('🐾', 'Fausto', 'Así de grande es el lugar que deja.', 'Compañero de Luca', 7, true),
      visit: (photo) => { const m = faustoOf(); return m ? { kind: 'visit', ic: '🕯️', lbl: m.name, key: 'guardian:altar', run: () => visitHere(m, photo) } : null; },
      lie: (over) => gestures?.lie(over),
      // ¿Se ve de `a` hacia `b` sin un tronco ni una copa en los primeros 50 metros?
      clear: (a, b) => {
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        const [ux, uz] = [(b.x - a.x) / l, (b.z - a.z) / l];
        return [...world.colliders.circles, ...(world.colliders.openCircles || [])].every((c) => {
          const [cx, cz] = [c.x - a.x, c.z - a.z];
          const along = cx * ux + cz * uz;
          return along < -3 || along > 50 || Math.abs(cx * uz - cz * ux) > c.r + 4.6;
        });
      },
      resting: () => !!gestures?.on,
      busy: () => !introDone || !sheetEl.hidden || !!obit || sleighing || !!train?.riding || !!stories?.on || !!mount?.ridden || !!indoors?.on || world.colliders.up || document.body.classList.contains('riding') || !!document.querySelector('dialog[open]'),
      sound: { heart: () => heart(), breath: giantBreath, caress: () => { giantPurr(); setTimeout(() => starChime(1), 500); }, reveal: () => { heart(0.8); setTimeout(() => starChime(3, true), 4200); }, sparkle: (v) => spirits.sparkle(v, new THREE.Color(1.7, 1.2, 0.6), 16) },
    });
  }).catch((e) => { console.warn(e); gladeAsk = null; giantWait = 20; });
}
const guardPicks = () => (glade?.root.visible ? glade.pickables : []);
function guardTick(dt) {
  const up = world.colliders.up;
  if (!giant) {
    if (!giantAsk && introDone && xmas && !up && (giantWait -= dt) < 0 && !document.querySelector('dialog[open]')) ensureGiant();
    return;
  }
  const d = giantAway();
  if (!giantSaid && !up && !indoors?.on && !controls.player.moving && !moves?.on && !firstSteps?.on && !sleighing && !obit && sheetEl.hidden && $('#toast').hidden && !document.querySelector('dialog[open]') && faustoOf() && (giantTell -= dt) < 0) {
    giantSaid = true;
    store.set('huellita.fausto.aviso', '1');
    if (d > 150) toast('🐾 Atrás del salón, entre la bruma, Fausto cuida el jardín.', { label: 'Ir a verlo', fn: goFausto }, true);
  }
  giant.mesh.visible = !up && !indoors?.on && d < 1100;
  if (!gladeAsk && !up && d < 185 && (giantWait -= dt) < 0) ensureGlade();
  if (glade) {
    glade.root.visible = giant.mesh.visible && d < 250;
    if (glade.root.visible) {
      const m = faustoOf();
      if (m) { glade.setPhoto(m); glade.setCandles(m.candles || 0); }
      glade.update(renderer.domElement.height, d);
    }
    if (d < 260 && !up) guardian.update(dt, { flying: sleighing });
    else if (d < 300) guardian.drop();
  }
  document.body.classList.toggle('mirando', giant.mesh.visible && controls.tilt > 0.35);
  if (!giant.mesh.visible) return;
  // Mira a quien se acerca; volando, a donde vas.
  giant.update(dt, camera.position, d < 330 ? (sleighing ? camera.position : guardHead.copy(controls.player.pos).setY(controls.player.pos.y + 1.4)) : null, scene.fog);
  if (sleighing && !giantCard && d < 135) { giantCard = true; placeCard('🐾', 'Fausto', 'Así de grande es el lugar que deja.', 'Compañero de Luca', 6); }
}
const guardHead = new THREE.Vector3();
// Desde el menú: en el camino de pétalos, con él entero de frente.
async function goFausto() {
  if (!controls || !xmas) return;
  closeSheet();
  closeModals();
  goFloor(0, true);
  const [x, z] = fromGlade(ARRIVE.x, ARRIVE.z);
  teleportPlayer(new THREE.Vector3(x, groundY(x, z), z), new THREE.Vector3(GUARD.x, 0, GUARD.z));
  controls.follow();
  controls.snapFollow();
  await ensureGlade();
  if (!giant) toast('No se pudo llegar hasta Fausto. Probá de nuevo en un ratito.');
}
// Desde el menú: te deja en el andén y toca la campana.
function goTrain() {
  if (!controls || !train || train.riding) return;
  closeSheet();
  closeModals();
  goFloor(0, true);
  const st = train.station;
  const spot = new THREE.Vector3(st.x + st.nx * 0.1 + Math.sin(st.yaw) * 2.6, 0, st.z + st.nz * 0.1 + Math.cos(st.yaw) * 2.6);
  spot.y = groundY(spot.x, spot.z);
  teleportPlayer(spot, new THREE.Vector3(st.x - st.nx * 4 - Math.sin(st.yaw) * 5, 0, st.z - st.nz * 4 - Math.cos(st.yaw) * 5));
  controls.follow();
  stationBell(0.9);
  train.call(st, true);
  controls.snapFollow();
  setTimeout(() => toast('🚂 Esperá en el andén: el trencito ya viene.', null, true), 900);
}
// ---------- el mapa de tus viajes ----------
// El jardín en el medio y alrededor cada lugar que descubriste, donde de verdad está. Lo que falta se insinúa con un «?».
function openPlaces() {
  const list = Object.entries(places).map(([key, p]) => ({ key, ...p })).sort((a, b) => b.at - a.at);
  const c = $('#places-map');
  const W = 900;
  const H = 900;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.72);
  bg.addColorStop(0, '#3a4a86');
  bg.addColorStop(0.55, '#1f2a5c');
  bg.addColorStop(1, '#0f1335');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const hints = regionsNear(HALL_CENTER.x, HALL_CENTER.z, 1150).filter((r) => r.type !== 'jardin' && !places[r.key]);
  const reach = Math.max(1050, ...list.map((p) => Math.hypot(p.x - HALL_CENTER.x, p.z - HALL_CENTER.z)));
  const k = (W * 0.41) / reach;
  const at = (p) => [W / 2 + (p.x - HALL_CENTER.x) * k, H / 2 + (p.z - HALL_CENTER.z) * k];
  // Nieve suelta y curvas de nivel suaves.
  let q = 7;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(235,240,255,${0.12 + rnd() * 0.35})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.8, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(200,215,255,.12)';
  g.lineWidth = 2;
  for (let r = 1; r < 5; r++) { g.beginPath(); for (let a = 0; a <= 64; a++) { const an = (a / 64) * Math.PI * 2; const R = r * 105 * (1 + 0.06 * Math.sin(an * 3 + r) + 0.04 * Math.sin(an * 7 + r * 2)); g.lineTo(W / 2 + Math.cos(an) * R, H / 2 + Math.sin(an) * R); } g.stroke(); }
  // Los viajes: una línea de puntitos dorados del jardín a cada lugar.
  g.setLineDash([3, 13]);
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(255,212,130,.6)';
  list.forEach((p, i) => { const [x, y] = at(p); const s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(W / 2, H / 2); g.quadraticCurveTo((x + W / 2) / 2 + (y - H / 2) * 0.16 * s, (y + H / 2) / 2 - (x - W / 2) * 0.16 * s, x, y); g.stroke(); });
  g.setLineDash([]);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const r of hints) { const [x, y] = at(r); g.fillStyle = 'rgba(200,215,255,.14)'; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.fillStyle = 'rgba(225,232,255,.62)'; g.font = 'italic 600 40px "Cormorant Garamond", serif'; g.fillText('?', x, y + 2); }
  const dot = (x, y, r, col) => { const h = g.createRadialGradient(x, y, 2, x, y, r); h.addColorStop(0, col); h.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = h; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  dot(W / 2, H / 2, 105, 'rgba(255,190,95,.75)');
  g.font = '62px sans-serif';
  g.fillText(NAVIDAD ? '🎄' : '🏡', W / 2, H / 2);
  for (const p of list) {
    const [x, y] = at(p);
    dot(x, y, 66, 'rgba(255,214,140,.5)');
    g.font = '48px sans-serif';
    g.fillText(PLACE_TYPES[p.t]?.ic ?? '✨', x, y);
  }
  const ul = $('#places-list');
  ul.textContent = '';
  for (const p of list) {
    const li = document.createElement('li');
    const i = document.createElement('i');
    i.textContent = PLACE_TYPES[p.t]?.ic ?? '✨';
    const b = document.createElement('b');
    b.textContent = p.n;
    const s = document.createElement('small');
    const d = Math.hypot(p.x - HALL_CENTER.x, p.z - HALL_CENTER.z);
    s.textContent = `a ${d > 950 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`} · ${new Date(p.at).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}`;
    li.append(i, b, s);
    ul.append(li);
  }
  $('#places-sub').textContent = list.length
    ? `${list.length === 1 ? 'Descubriste un lugar' : `Descubriste ${list.length} lugares`}. El mundo sigue: siempre hay otro más allá.`
    : `Todavía no saliste a volar. ${NAVIDAD ? 'Subite al trineo de la plazoleta' : 'Buscá las alas de mariposa cerca de la plazoleta'} y seguí la flecha dorada: hay lugares esperándote para cualquier lado.`;
  $('#places').showModal();
}
// Aterrizar donde quieras: bajarse, caminar, patinar en un lago… y volver a subir.
function landSleigh() {
  if (!sleighRide || !sleighing) return;
  if (!sleighRide.land()) { toast(sleighRide.wings ? '🏔️ Acá abajo no hay un claro donde bajar. Avanzá un poquito y probá de nuevo.' : '🏔️ Acá abajo no hay dónde apoyar los patines. Avanzá un poquito y probá de nuevo.'); return; }
  haptic(14);
  $('#sh-land').hidden = true;
  $('#sh-home').disabled = true;
}
// Turbo: mientras lo tengas apretado (en la compu, Shift o espacio).
{
  const tb = $('#sh-turbo');
  const set = (v) => {
    if (sleighTurbo === v) return;
    sleighTurbo = v;
    tb.classList.toggle('on', v);
    if (v) { haptic(10); jingle(4, 0.45); }
  };
  tb.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { tb.setPointerCapture?.(e.pointerId); } catch { /* sin puntero activo: igual anda hasta que se suelte */ }
    set(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) tb.addEventListener(ev, () => set(false));
  tb.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('#sh-loop').onclick = () => sleighTrick('loop');
$('#sh-roll').onclick = () => sleighTrick('roll');
$('#sh-land').onclick = landSleigh;
$('#sh-home').onclick = () => {
  if (!sleighRide?.flying) return;
  sleighRide.goHome();
  $('#sh-home').disabled = true;
  $('#sh-home').textContent = sleighRide.wings ? '🦋 Volviendo…' : '🦌 Volviendo…';
  haptic(8);
};

async function addSnow() {
  if (!xmas?.snowman || !api || snowBusy) return;
  snowBusy = true;
  const sm = xmas.snowman;
  const P = controls.player;
  P.heading = Math.atan2(sm.pos.x - P.pos.x, sm.pos.z - P.pos.z);
  me?.offer();
  haptic(8);
  try {
    const r = await api.snowmanAdd(visitor.sid);
    const before = sm.n;
    sm.set(Math.max(r.n, before), true);
    if (!reduced && offerFx) for (let i = 0; i < 18; i++) offerFx.kick(_v.copy(sm.pos).setY(0.3 + Math.random() * 0.8));
    const goal = r.goal || SNOW_GOAL;
    if (r.already) toast('Hoy ya sumaste tus tres puñados ⛄ Mañana amanece uno nuevo para armar entre todos.');
    else if (r.n === goal) { jingle(9); toast('¡Terminaron el muñeco de nieve entre todos! ⛄✨'); }
    else if (r.n > goal) toast(`Le sumaste nieve al muñeco de todos. Hoy ya van ${r.n} puñados ⛄`);
    else toast(`Sumaste un puñado de nieve ⛄ ${goal - r.n === 1 ? 'Falta uno' : `Faltan ${goal - r.n}`} para terminarlo.`);
  } catch (e) {
    toast(e?.message || 'No se pudo sumar la nieve. Probá de nuevo.');
  } finally {
    snowBusy = false;
  }
}
// ---------- Nochebuena ----------
// El 24 y el 25 de diciembre, al pie del árbol: campanadas lejanas y sube un farolito por cada huellita del jardín, con
// su nombre. Se puede repetir (con un descanso entre una y otra). `?nochebuena` la prueba cualquier día.
let eveTest = new URLSearchParams(location.search).has('nochebuena');
let eveAt = -1e9;
const isEve = () => { const d = new Date(); return eveTest || (d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25)); };
const eveReady = () => !!xmas?.ornaments && !!lanterns && isEve() && performance.now() - eveAt > 90000;
function lightEve() {
  if (!eveReady()) return;
  eveAt = performance.now();
  // De día cae la noche un ratito, para que se vean las luces.
  nightUntil = performance.now() + 75000;
  setTimeout(syncHour, 75500);
  syncHour();
  const c = xmas.ornaments.center;
  // Luca, las tuyas y después las demás: hasta 24 para que se lean y no pesen.
  const rank = (m) => (m.featured ? 0 : isMine(m) ? 1 : 2);
  const list = [...memorials].sort((a, b) => rank(a) - rank(b) || (a.featured ? 0 : (b.candles || 0) - (a.candles || 0))).slice(0, 24);
  bells(7);
  haptic([10, 60, 10, 60, 20]);
  me?.offer();
  toast('✨ Esta noche, una luz por cada huellita. Feliz Navidad 🤍');
  list.forEach((m, i) => setTimeout(() => {
    if (!lanterns || world.colliders.up) return;
    // Salen en ronda alrededor del árbol, empezando por el lado donde estás.
    const P = controls.player.pos;
    const a = Math.atan2(P.x - c.x, P.z - c.z) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42;
    const from = new THREE.Vector3(c.x + Math.sin(a) * 4.1, 1.1, c.z + Math.cos(a) * 4.1);
    lanterns.release(from, { label: m.name, scale: 1.25 });
    lanterns.burst(from);
    if (i % 3 === 0) sparkle();
  }, 900 + i * 750));
}
function throwBall() {
  if (!spirits || !controls) return;
  me.throw();
  haptic(8);
  const P = controls.player;
  setTimeout(() => spirits.throwBall(me.handWorld(), P.heading), 230);
}
// ---------- las cositas que te trae tu mascota (scene/finds.js) ----------
const FINDS_KEY = 'huellita.cositas';
let finds = (() => { try { return JSON.parse(store.get(FINDS_KEY) || '{}') || {}; } catch { return {}; } })();
let findT = 38; // paseando, a los ~40 s la primera; después cada uno a dos minutos y medio
let findNow = null;
function findTick(dt, P) {
  if (!walking || !introDone || sleighing || indoors?.on || me?.sitting || gestures?.on || stories?.on || inviteT > 0 || !sheetEl.hidden || document.querySelector('dialog[open]')) return;
  findT -= dt;
  if (findT > 0) return;
  findT = 3; // si ahora no puede (está jugando, lejos…), prueba en un ratito
  const x = P.pos.x;
  const z = P.pos.z;
  if (insideHall(x, z)) return;
  const up = world.colliders.up;
  const region = up ? 'cielo' : regionAt(x, z).type;
  const f = pickFind({
    winter: NAVIDAD, region, night: heaven.day < 0.35, garden: !up && Math.hypot(x, z) < 40,
    water: !up && Math.abs(z - creekZ(x)) < 11, village: !up && !!xmas?.village?.nearestDoor(P.pos, 16),
  }, finds);
  spirits.setDigColor(...(NAVIDAD || up ? [1.25, 1.35, 1.6] : [0.75, 0.6, 0.35]));
  if (spirits.seek({ id: f.id, mesh: findMesh(f.id) })) { findNow = f; findT = 75 + Math.random() * 75; }
}
function gotFind(a) {
  const f = findNow;
  if (!f) return;
  const fresh = !finds[f.id];
  finds[f.id] = { n: (finds[f.id]?.n || 0) + 1, at: Date.now(), by: a.name };
  store.set(FINDS_KEY, JSON.stringify(finds));
  if (fresh) starChime(Object.keys(finds).length); else sparkle();
  petVoice(a.kind);
  me?.feel('sorpresa', 0.9);
  setTimeout(() => me?.smile(4.5), 900);
  cold?.hug(0.12);
  haptic([10, 40, 16]);
  toast(`${f.ic} ${a.name} te trajo ${f.n.charAt(0).toLowerCase()}${f.n.slice(1)}. ${fresh ? f.line : '¡Otra más!'}`, { label: 'Ver', fn: openFinds });
}
function foundBar(sel, n, total, word) {
  $(`${sel} i`).style.setProperty('--p', `${(n / total) * 100}%`);
  $(`${sel} b`).textContent = `${n} de ${total} ${word}`;
}
function openFinds() {
  const names = [...new Set(Object.values(finds).map((x) => x.by).filter(Boolean))];
  const n = Object.keys(finds).length;
  $('#finds-title').textContent = names.length === 1 ? `Lo que me trajo ${names[0]}` : 'Lo que me trajeron';
  $('#finds-sub').textContent = n === FINDS.length ? 'Están todas. Igual va a seguir trayéndote cositas: es su manera de decirte que está con vos.' : 'Cuando salen a pasear, de golpe olfatea algo, sale corriendo y te lo trae.';
  const ul = $('#finds-list');
  ul.replaceChildren();
  for (const f of FINDS) {
    const got = finds[f.id];
    const li = document.createElement('li');
    const i = document.createElement('i');
    const b = document.createElement('b');
    const s = document.createElement('small');
    li.className = got ? '' : 'no';
    i.textContent = got ? f.ic : '';
    thumb(renderer, `f:${f.id}`, () => findMesh(f.id), i);
    li.append(i);
    if (got) {
      b.textContent = f.n + (got.n > 1 ? ` ×${got.n}` : '');
      s.textContent = f.line;
      li.append(b, s);
      ul.prepend(li);
    } else {
      li.setAttribute('aria-label', 'Todavía no la encontró');
      ul.append(li);
    }
  }
  foundBar('#finds-bar', n, FINDS.length, 'encontradas');
  $('#finds').showModal();
}
// ---------- paseos con historia (stories.js) ----------
// Paseando afuera, cada tanto tu mascota te invita; si querés, la seguís. También se le puede pedir desde el menú.
const TOLD_KEY = 'huellita.paseos';
const FLOWERS_KEY = 'huellita.flores';
const readJson = (key, empty) => { try { return JSON.parse(store.get(key) || 'null') || empty; } catch { return empty; } };
let told = readJson(TOLD_KEY, {});
let stories = null;
let storiesMod = null; // se baja la primera vez que hace falta
let inviteIn = 70; // segundos de paseo hasta la próxima invitación
let inviteT = 0; // lo que dura la invitación en pie
let grown = []; // las flores de "La semilla": quedan plantadas donde las encontraron
const loadStories = () => (storiesMod ??= import('./stories.js').catch((e) => { storiesMod = null; throw e; }));
function storyOk(P) {
  return !!(walking && introDone && spirits?.companion && !sleighing && !indoors?.on && !me?.sitting && !gestures?.on && !obit && currentFloor() === 0 && !world.colliders.up && !controls.skating && !insideHall(P.pos.x, P.pos.z, 0.5));
}
// Dónde se puede pisar tranquilo.
const onFoot = (x, z) => !solidAt(x, z, 0.34) && !inWet(x, z) && !insideHall(x, z, 0.8) && !onIce(x, z);
function quietSpot(x, z, r) {
  if (!onFoot(x, z)) return false;
  for (let i = 0; i < 8; i++) if (!onFoot(x + Math.sin(i * 0.785) * r, z + Math.cos(i * 0.785) * r)) return false;
  return !grown.some((f) => Math.hypot(f.pos.x - x, f.pos.z - z) < 1.6);
}
function storyCaption(text) {
  const el = $('#story-line');
  if (!text) { el.classList.remove('on'); return; }
  el.textContent = text;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}
async function setupStories() {
  const mod = await loadStories();
  if (stories) return mod;
  stories = mod.createStories({
    scene, spirits, controls, me, winter: NAVIDAD,
    name: () => walking?.name || '',
    ground: (x, z) => groundY(x, z, world.colliders.up),
    walkable: onFoot,
    quiet: quietSpot,
    skyBias: (q) => (NAVIDAD && heaven.day < 0.4 ? 7 * Math.max(0, -Math.cos(q)) : 0), // de noche, para el lado de la aurora
    portrait: () => camera.aspect < 1,
    paused: () => !!document.querySelector('dialog[open]') || !sheetEl.hidden,
    interrupted: () => (!walking ? 'sin' : sleighing || indoors?.on || currentFloor() !== 0 || obit ? 'otra' : null),
    caption: storyCaption,
    title(s) {
      $('#story-ic').textContent = s.ic;
      $('#story-name').textContent = s.n;
      $('#story-with').textContent = `Un paseo con ${walking.name}`;
      const el = $('#story-title');
      el.hidden = true;
      void el.offsetWidth;
      el.hidden = false;
      setTimeout(() => { el.hidden = true; }, 4200);
    },
    sit(seat, heading) { haptic(8); moves.scene(() => moves.sitDown(seat, heading, { direct: true })); },
    stand() {
      if (me.sitting) moves.scene(() => moves.standUp());
      if (controls.mode === 'focus') controls.follow();
    },
    shot(at, look, dur) { controls.flyTo(at, look, null, { duration: dur }); },
    closeUp: () => { if (spirits.companion) closeUp(spirits.companion); },
    done(s) {
      told[s.id] = { n: (told[s.id]?.n || 0) + 1, at: Date.now(), by: walking.name };
      store.set(TOLD_KEY, JSON.stringify(told));
      cold?.hug(0.3);
      starChime(Object.keys(told).length);
      toast(`${s.ic} «${s.n}» quedó guardado en tus paseos`, { label: 'Ver', fn: openStories });
    },
    ended(s, why) {
      document.body.classList.remove('story');
      inviteIn = why ? 150 : 240;
      if (why === 'lejos') toast(`🐾 ${walking?.name || 'Tu mascota'} volvió con vos. Otro día siguen.`, null, true);
      if (why === 'sin lugar' && walking) toast(`🐾 ${walking.name} no encontró por dónde. Prueben en un lugar más abierto.`);
      updateAction();
    },
    fx: {
      chime: (n) => starChime(n),
      sparkle: (v) => { spirits.sparkle(v); },
      petal: (x, z) => petals?.add(x, groundY(x, z, world.colliders.up), z, 0.5, 0.9),
      petals: (v) => offerFx.petalBurst(v, 40),
      trail: (v) => spirits.sparkle(v, new THREE.Color(1.5, 1.6, 2), 2),
      voice: () => petVoice(spirits.companion?.kind),
      sneeze: () => { petVoice(spirits.companion?.kind); spirits.companion?.pet.anim.trigger('shake'); },
      dig: () => spirits.digPuff(),
      heart: () => { const P = controls.player; const c = spirits.companion; heart(); haptic([14, 50, 14]); if (c) offerFx.hug(c.pos.clone().setY(c.pos.y + 0.4), P.pos.clone().setY(P.pos.y + 1.1)); },
      plant(f, flower) {
        const list = [...readJson(FLOWERS_KEY, []), f].slice(-12);
        store.set(FLOWERS_KEY, JSON.stringify(list));
        grown.push(Object.assign(flower, { by: f.n, said: true }));
      },
    },
  });
  return mod;
}
async function beginStory(id = null) {
  if (stories?.on || !controls || !storyOk(controls.player)) return;
  inviteT = 0;
  try {
    const mod = await setupStories();
    if (!storyOk(controls.player)) return;
    const s = (id && mod.STORIES.find((x) => x.id === id)) || mod.pickStory(told, store.get('huellita.paseo.ultimo'));
    if (!stories.start(s)) return;
    store.set('huellita.paseo.ultimo', s.id);
    spirits.setDigColor(...(NAVIDAD ? [1.25, 1.35, 1.6] : [0.75, 0.6, 0.35]));
    document.body.classList.add('story');
    $('#toast').hidden = true;
    hideHint();
    haptic([8, 40, 8]);
    updateAction();
  } catch { toast('No se pudo cargar el paseo. Probá de nuevo en un ratito.'); }
}
// Las flores que plantaron en otros paseos vuelven a estar donde las dejaron.
async function regrow() {
  const list = readJson(FLOWERS_KEY, []);
  if (!list.length) return;
  try {
    const { makeFlower } = await loadStories();
    for (const f of list) {
      if (!Number.isFinite(f.x) || !Number.isFinite(f.z)) continue;
      const fl = makeFlower(new THREE.Vector3(f.x, groundY(f.x, f.z, false), f.z), 1);
      scene.add(fl.group);
      grown.push(Object.assign(fl, { by: f.n }));
    }
  } catch { /* sin conexión: las vemos la próxima */ }
}
const AT_PLAY = new Set(['idle', 'wander', 'watch', 'explore', 'dig', 'bow', 'zoomies', 'chase', 'wrestle', 'tug', 'roll', 'tailchase', 'rest', 'butterfly']);
function storyTick(dt, t, P) {
  for (const f of grown) {
    const d = f.pos.distanceTo(P.pos);
    f.group.visible = !world.colliders.up && !indoors?.on && f.pos.distanceTo(camera.position) < 60;
    if (f.group.visible) f.update(t);
    if (d < 2.2 && !f.said && !stories?.on && introDone) { f.said = true; toast(`🌼 La flor que encontraron con ${f.by}. Sigue acá.`); }
  }
  stories?.update(dt);
  if (stories?.on || !storyOk(P)) { inviteT = 0; return; }
  const c = spirits.companion;
  if (inviteT > 0) {
    inviteT -= dt;
    if (inviteT <= 0) { spirits.direct(null); inviteIn = 200; return; }
    // Te mira, baja las patas de adelante, da un saltito: "¿venís?".
    if (c.state === 'follow' || c.state === 'led') {
      if (P.moving) spirits.direct(null);
      else if (c.pos.distanceTo(P.pos) > 2.6) spirits.direct({ goal: { x: P.pos.x, z: P.pos.z, speed: 5, stop: 1.3 }, look: new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), excite: 1, face: 'alegria' });
      else spirits.direct({ goal: { x: c.pos.x, z: c.pos.z, stop: 2, face: P.pos }, want: inviteT % 5 > 2.6 ? { bow: true } : { tilt: true }, look: new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), excite: 1, face: 'picara' });
    }
    return;
  }
  if (!sheetEl.hidden || document.querySelector('dialog[open]')) return;
  inviteIn -= dt;
  // Si te quedaste quieto y se fue a jugar con las demás, a los pocos segundos vuelve corriendo a buscarte.
  const back = inviteIn < -5 && AT_PLAY.has(c.state) && c.pos.distanceTo(P.pos) < 30 && !P.moving;
  if (inviteIn > 0 || !((c.state === 'follow' && c.pos.distanceTo(P.pos) <= 5) || back)) return;
  if (back) spirits.direct({ goal: { x: P.pos.x, z: P.pos.z, speed: 5, stop: 1.3 }, excite: 1, face: 'alegria' });
  inviteT = 24;
  loadStories().catch(() => {});
  petVoice(c.kind);
  haptic([8, 40, 8]);
  toast(`🐾 ${walking.name} quiere mostrarte algo…`, { label: 'Seguir', fn: () => beginStory() });
}
async function openStories() {
  let mod;
  try { mod = await loadStories(); } catch { return toast('No se pudo abrir. Probá de nuevo en un ratito.'); }
  const n = Object.keys(told).length;
  const names = [...new Set(Object.values(told).map((x) => x.by).filter(Boolean))];
  $('#stories-title').textContent = names.length === 1 ? `Nuestros paseos con ${names[0]}` : 'Nuestros paseos';
  $('#stories-sub').textContent = n ? 'Lo que vivieron juntos en el jardín.' : 'Cuando salen a pasear, a veces quiere mostrarte algo. Sin apuro: si te quedás atrás, te espera.';
  const ul = $('#stories-list');
  ul.replaceChildren();
  for (const s of mod.STORIES) {
    const got = told[s.id];
    const li = document.createElement('li');
    const i = document.createElement('i');
    const b = document.createElement('b');
    const sm = document.createElement('small');
    li.className = got ? '' : 'no';
    i.textContent = s.ic;
    li.append(i);
    if (got) {
      b.textContent = s.n;
      sm.textContent = s.line;
      li.append(b, sm);
      ul.prepend(li);
    } else {
      li.setAttribute('aria-label', 'Una historia por vivir');
      ul.append(li);
    }
  }
  foundBar('#stories-bar', n, mod.STORIES.length, 'historias');
  const go = $('#stories-go');
  go.hidden = !walking;
  go.textContent = walking ? `Pedirle a ${walking.name} que te lleve` : '';
  go.onclick = () => {
    $('#stories').close();
    if (stories?.on) return;
    if (!storyOk(controls.player)) return toast(`🐾 Salí al jardín con ${walking.name} y te lleva`);
    beginStory();
  };
  $('#stories').showModal();
}
// ---------- bolas de nieve (scene/snowballs.js) y el frío (cold.js) ----------
let snowballs = null;
let cold = null;
let snowT = 0;
let snowSent = 0;
let breathT = 0;
let solidAt = null;
const snowOk = () => !!(NAVIDAD && snowballs && introDone && !sleighing && !indoors?.on && !me?.sitting && !controls.skating && !insideHall(controls.player.pos.x, controls.player.pos.z) && (currentFloor() === 0 || currentFloor() === FLOORS - 1));
function snowAims() {
  const up = world.colliders.up;
  return [{ pos: controls.player.pos, r: 0.32, y: 0.8, h: 1.35, me: true }, ...avatars.snowTargets(), ...spirits.snowTargets(), ...(xmas?.snowTargets(up) ?? [])];
}
function throwSnow() {
  if (!snowOk() || snowT > 0) return;
  snowT = 0.55;
  me.throw();
  haptic(8);
  const btn = $('#snow-btn');
  btn.classList.remove('hit');
  void btn.offsetWidth;
  btn.classList.add('hit');
  setTimeout(() => {
    if (!snowOk()) return;
    const r = snowballs.throw(me.handWorld(), controls.player.heading, snowAims());
    snowSound(false);
    if (!r.target) setTimeout(() => spirits.chaseSnow(r.landing), 260);
  }, 230);
  // Los demás ven que tiraste una (como mucho un aviso cada 5 s: cada latido cuesta).
  if (performance.now() - snowSent > 5000) { snowSent = performance.now(); pendingGesture = { emote: '❄️' }; heartbeat(); }
}
$('#snow-btn').onclick = throwSnow;
addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'b' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.target.closest?.('input, textarea, select, [contenteditable], dialog')) throwSnow(); });
let snowTold = false;
function snowHit(t, p, mine) {
  snowSound(true, Math.max(0, 1 - p.distanceTo(controls.player.pos) / 22));
  if (!t) return;
  if (t.me) { me.smile(3); haptic([12, 30, 12]); return toast('❄️ ¡Te dieron! Devolvele una bola de nieve.', null, true); }
  if (t.spirit) { spirits.snowed(t.spirit); petVoice(t.spirit.kind); if (mine && !snowTold && t.spirit.name) { snowTold = true; toast(`❄️ ¡Le diste a ${t.spirit.name}! Se sacude y sale corriendo, feliz.`, null, true); } }
  else if (t.deer) { t.deer.shake = 0.9; jingle(4, 0.6); }
  else if (t.who) { avatars.snowed(t.who); if (mine) toast(`❄️ ¡Le diste a ${t.who.data.name}!`, null, true); }
  else if (t.penguin !== undefined) { xmas.penguins.poke(t.penguin); penguinChirp(t.chick); }
  else if (t.man) { t.man.userData.wob = 1; clink(); }
  if (mine) me.smile(3);
}
// ---------- saltar (espacio en la compu) y las mariposas ----------
let jumpFx = null;
let butterflies = null;
let quietFor = 0;
let stepT = 0; // cuánto falta para el próximo paso
const surfaceAt = (x, z) => (indoors?.on ? 'wood' : world.colliders.up ? (!onMesa() ? 'cloud' : controls.skating ? 'ice' : NAVIDAD ? 'snow' : 'grass') : controls.skating ? 'ice' : onBridge(x, z, 0.1) ? 'wood' : onSkyLake(x, z) ? 'mirror' : inWet(x, z) ? 'water' : insideHall(x, z) ? 'wood' : onPath(x, z, 0.1) || (market && inMarket(x, z, -0.8)) ? 'stone' : NAVIDAD && !nearGuard(x, z, -5) ? 'snow' : 'grass');
const fxSurface = (s) => (s === 'stone' ? 'path' : s === 'mirror' ? 'water' : s);
function setupJump() {
  const small = activeTierName === 'low' || activeTierName === 'mid';
  jumpFx = createJumpFx(scene, { pixelRatio: renderer.getPixelRatio() * (innerHeight / 800), low: small });
  controls.canJump = () => introDone && (!me.sitting || mount?.ridden) && !sleighing && !moves.on && !stories?.on && !obit && sheetEl.hidden && (!me.mug || me.carrying) && !controls.gliding && !document.body.classList.contains('riding') && !document.querySelector('dialog[open]');
  const both = (P, fn) => { for (const s of [-1, 1]) fn(P.pos.x + Math.cos(P.heading) * 0.1 * s, P.pos.z - Math.sin(P.heading) * 0.1 * s, s); };
  controls.onJump((speed) => {
    const P = controls.player;
    const s = surfaceAt(P.pos.x, P.pos.z);
    leapSound(0.8 + Math.min(0.5, speed / 12));
    haptic(7);
    if (!reduced) jumpFx.off(P.pos, fxSurface(s), P.heading, speed);
    if (s === 'water') spirits.splash(P.pos.x, P.pos.z, 1.1);
    // Tu mascota salta un instante después; los que juegan cerca, a veces, también.
    spirits.leap(1, 0.1);
    butterflies?.startle(P.pos, 3.4);
  });
  controls.onTouchdown((hit, top) => {
    const P = controls.player;
    const s = surfaceAt(P.pos.x, P.pos.z);
    const k = Math.min(1.35, 0.55 + hit / 9);
    if (s === 'mirror') { sky.ripple(P.pos.x, P.pos.z, 2); petalNote(2); } else landSound(s, k);
    haptic(top > 0.9 ? 16 : 11);
    if (!reduced) {
      jumpFx.down(P.pos, fxSurface(s), k);
      if (s === 'grass' || s === 'snow') offerFx.hop(P.pos, s === 'snow' ? 5 : 11);
    }
    if (s === 'water') spirits.splash(P.pos.x, P.pos.z, 1.6);
    if (s === 'cloud') spirits.sparkle(P.pos, new THREE.Color(1.6, 1.4, 1.9), 8);
    if (s === 'snow') both(P, (x, z, side) => xmas?.footprint(P.pos.x, P.pos.z, P.heading, side, 0.42));
    if (petals && s !== 'water' && s !== 'ice' && s !== 'mirror') both(P, (x, z) => petals.add(x, P.pos.y, z, 0.7, 1));
    stepT = 0.6;
  });
  // Las mariposas se bajan con el jardín ya andando: no hacen esperar la entrada.
  import('./scene/butterflies.js').then(async (B) => {
    const b = B.createButterflies(scene, { low: small, reduced, groundAt: (x, z) => groundY(x, z, false) });
    await precompile(b.root, scene).catch(() => {});
    const said = new Set();
    const once = (k, txt) => { if (!said.has(k)) { said.add(k); toast(txt, null, true); } };
    b.on('nose', (h) => { me?.feel('ternura', 5); haptic([6, 60, 6]); starChime(2); once('nose', `🦋 Una monarca se posó en la nariz de ${h.pet.name}. Shhh… quietitos.`); });
    b.on('head', () => { me?.feel('ternura', 6); haptic([6, 60, 6]); starChime(1); once('head', '🦋 Una monarca se posó en tu cabeza. Quedate quieto un ratito…'); });
    b.on('off', (h, sat) => { if (h.where === 'nose' && h.pet) spirits.nose(h.pet, true); if (sat) wingFlap(0.25); });
    b.on('flow', () => once('flow', '🦋 Pasan las monarcas. Dicen que son las almas que vuelven de visita.'));
    butterflies = b;
  }).catch(() => {});
}
const flutter = { p: null, speed: 0, heading: 0, still: 0, free: false, crown: (v) => me.crownWorld(v), calmPet: null, land: (a) => spirits.nose(a), hold: (a) => spirits.hush(a) };
function butterflyTick(dt, t, P) {
  if (!butterflies) return;
  const out = !world.colliders.up && !indoors?.on;
  butterflies.root.visible = out;
  if (!out) return;
  stillFor = P.moving || controls.leap.on ? 0 : stillFor + dt;
  flutter.p = P.pos;
  flutter.speed = P.speed;
  flutter.heading = P.heading;
  flutter.still = stillFor;
  flutter.free = introDone && !sleighing && !moves.on && !stories?.on && !obit && !controls.skating && (xmas?.storm || 0) < 0.3 && !me.mug && !insideHall(P.pos.x, P.pos.z);
  flutter.calmPet = () => spirits.calm();
  butterflies.update(dt, t, flutter);
}
function setupWinterPlay() {
  solidAt = createBlocker(world.colliders);
  petals = createPetalSteps(scene);
  spirits.petalStep = (x, y, z, s) => { if (sky && onSkyLake(x, z)) return void (Math.random() < 0.3 && sky.ripple(x, z, 0.42)); if (walking && !indoors?.on && spirits.companion.pos.distanceTo(controls.player.pos) < 9) petals.add(x, y, z, 0.24 * s, 0.7); };
  setTimeout(regrow, 4000);
  if (!NAVIDAD) return;
  snowballs = createSnowballs(scene, { pixelRatio: renderer.getPixelRatio() * (innerHeight / 800), groundAt: (x, z) => groundY(x, z, world.colliders.up), solid: (x, z) => solidAt(x, z, 0.02), water: (x, z) => !world.colliders.up && inWet(x, z) });
  cold = createCold({
    on(type, from) {
      if (type === 'cold') toast(walking ? `🥶 Tenés frío. ${walking.name} se te pega para darte calor… y en las casitas del pueblito hay fuego prendido.` : '🥶 Tenés frío. Acercate a la fogata o entrá a una casita del pueblito.');
      else if (type === 'pet') { if (walking) toast(`🤍 ${walking.name} se pega a vos para darte calor`, null, true); }
      else if (type === 'warm') { me?.smile(5); toast(from === 'chocolate' ? '☕ El chocolate te devolvió el calorcito' : '🔥 Ahora sí, calentito', null, true); }
    },
  });
}
// Pasos de cempasúchil: con tu mascota al lado, cada pisada abre una flor de luz y suena una notita. Solo, apenas se ven.
let petals = null;
let footSide = 1;
function petalStep(P) {
  const c = walking && spirits.companion;
  if (!petals) return;
  const near = c && c.fade > 0.6 && c.pos.distanceTo(P.pos) < 7;
  footSide = -footSide;
  const x = P.pos.x + Math.cos(P.heading) * 0.1 * footSide;
  const z = P.pos.z - Math.sin(P.heading) * 0.1 * footSide;
  petals.add(x, indoors?.on ? P.pos.y : groundY(x, z, world.colliders.up), z, near ? 0.62 : 0.4, near ? 1 : 0.3);
  if (near) petalNote(P.speed > 3 ? 0.7 : 1);
}

// La cara de tu personaje: qué siente según lo que pasa y a quién mira (scene/charFace.js).
let faceT = 0;
let turboFor = 0;
const gazeV = new THREE.Vector3();
function faceTick(dt, P) {
  const c = spirits.companion;
  // A tu mascota la mira siempre que esté cerca; si no, a otro espíritu que tenga al lado.
  const who = c && c.fade > 0.5 && !c.d.orb && c.pos.distanceTo(P.pos) < (c.state === 'reunion' ? 30 : 5) ? c : null;
  const seen = stories?.on && stories.gaze;
  const giantAt = !sleighing && !indoors?.on && !world.colliders.up && guardian?.gaze;
  if (seen) me.gaze = gazeV.copy(seen);
  else if (giantAt) me.gaze = giantAt;
  else if (who && !sleighing) { who.pet.headWorld(gazeV); me.gaze = gazeV; } else me.gaze = null;
  faceT -= dt;
  if (faceT > 0) return;
  faceT = 0.2;
  const ride = sleighing ? sleighRide : null;
  turboFor = ride && ride.turbo > 0.35 ? turboFor + 0.2 : 0;
  const storm = xmas && !indoors?.on && !world.colliders.up && !insideHall(P.pos.x, P.pos.z) ? xmas.storm : 0;
  me.mood = ride?.mode === 'crash' ? 'susto'
    : ride?.tricking || turboFor > 0.5 ? 'grito'
      : ride ? 'asombro'
        : c?.state === 'reunion' ? 'emocion'
          : obit ? 'ternura'
            : soak?.on || gestures?.on ? 'gusto'
            : storm > 0.45 ? 'apretada'
              : cold?.k > 0.6 && !me.sitting ? 'frio'
                : c?.state === 'seek' && who ? 'curiosa'
                  : c?.state === 'ball' || c?.state === 'zoomies' ? 'alegria'
                    : who && !P.moving ? 'ternura'
                      : me.sitting ? 'ternura' : 'calma';
}

// Lo que pasa en cada cuadro: la mascota que busca, la nieve en el aire, el vaho y el frío.
const breathP = new THREE.Vector3();
function playTick(dt, P) {
  findTick(dt, P);
  if (!snowballs) return;
  snowT = Math.max(0, snowT - dt);
  snowballs.update(dt, snowballs.flying ? snowAims() : [], snowHit);
  for (const t of xmas?.snowTargets(false) ?? []) { const m = t.man; if (m?.userData.wob > 0) { m.userData.wob = Math.max(0, m.userData.wob - dt * 1.4); m.rotation.z = Math.sin(m.userData.wob * 22) * 0.09 * m.userData.wob; } }
  const inHall = insideHall(P.pos.x, P.pos.z);
  const outside = introDone && !indoors?.on && !inHall && !(world.colliders.up && currentFloor() !== FLOORS - 1);
  const c = spirits.companion;
  const warm = indoors?.on ? 'casita' : soak?.on ? 'termas' : (me.mug && !me.carrying) || me.cup || market?.hand === 'atole' ? 'chocolate' : !world.colliders.up && xmas?.fire && P.pos.distanceTo(xmas.fire.center) < 3.4 ? 'fuego' : outside ? '' : 'salon';
  if (introDone) cold.update(dt, { warm, storm: world.colliders.up ? 0 : xmas?.storm || 0, wind: sleighing ? 1 : 0, moving: P.moving, pet: !!(c && !c.d.orb && c.fade > 0.8 && P.pos.distanceTo(c.pos) < 3) });
  me.cold = outside && !sleighing ? Math.max(0, (cold.k - 0.55) / 0.45) : 0;
  // El vaho: una nubecita cada vez que respirás afuera (más seguido si corrés).
  breathT -= dt;
  if (outside && !sleighing && breathT < 0) {
    breathT = P.moving ? 1.5 : 2.8;
    const s = Math.sin(P.heading);
    const k = Math.cos(P.heading);
    breathP.set(P.pos.x + s * 0.3, P.pos.y + 1.0, P.pos.z + k * 0.3);
    for (let i = 0; i < 5; i++) snowballs.puff(breathP.x, breathP.y, breathP.z, { vx: s * (0.32 + i * 0.06) + (Math.random() - 0.5) * 0.08, vy: 0.08 + Math.random() * 0.07, vz: k * (0.32 + i * 0.06) + (Math.random() - 0.5) * 0.08, size: 0.05, grow: 0.24, life: 1.1 + i * 0.12, a: 0.17 });
  }
}
$('#walk-call').onclick = () => { spirits?.call(); haptic(8); if (walking) toast(`📣 ¡${walking.name}, vení!`); };
$('#walk-treat').onclick = () => {
  if (!spirits || !walking) return;
  me?.pet();
  spirits.treat();
  boop();
  petVoice(walking.species);
  avatars?.floatAt('🦴', (spirits.companion?.pos || controls.player.pos).clone().setY(1.0));
  haptic([10, 35, 10]);
  toast(`🦴 ¡Qué rico! ${walking.name} da un saltito de felicidad 🤍`);
};
$('#return-hall').onclick = () => {
  if (!controls) return;
  const spot = new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z + 15.5);
  teleportPlayer(spot, ENTRY_LOOK);
  if (spirits?.companion) {
    spirits.companion.pos.set(spot.x + 1.1, groundY(spot.x + 1.1, spot.z - 1.2, world.colliders.up), spot.z - 1.2);
  }
  controls.follow();
  const back = world.colliders.up ? xmas?.rideUp : xmas?.ride;
  if (back?.away) back.comeBack(); // el trineo vuelve solo a su lugar
  $('#return-hall').hidden = true;
  toast('🏛️ Volviste a la entrada del salón');
};
$('#call-sleigh').onclick = () => {
  const P = controls.player.pos;
  haptic([8, 40, 8]);
  $('#call-sleigh').hidden = true;
  if (xmas?.ring) { boardWings(); return; }
  if (xmas?.ride?.comeTo(P.x, P.z)) toast('🛷 ¡Ahí vienen! Los renos te escucharon.');
  else toast('🛷 Acá no hay lugar para que bajen. Buscá un claro y llamalos de nuevo.');
};
$('#walk-stop').onclick = stopWalk;
$('#walk-who').onclick = () => { if (walking) visit(memorials.find((m) => m.id === walking.id) || walking); };
$('#s-walk-act').onclick = () => $('#s-walk').click();
$('#s-walk').onclick = () => {
  if (!current) return;
  if (walking?.id === current.id) stopWalk();
  else startWalk(current);
};

const SPIRIT_LINES = ['mueve la cola de felicidad', 'te mira con ojitos brillantes', 'da un saltito de alegría', 'te quiere invitar a jugar'];
const VIBE_LINES = {
  jugueton: ['te invita a jugar dando saltitos 🎾', 'hace una reverencia para que corras con él 🐾'],
  saltarin: ['pega un salto enorme de alegría 🦘', 'rebota en el aire moviendo la cola ✨'],
  mimoso: ['se apoya contra tus piernas pidiendo mimos 🤍', 'se tira panza arriba para que lo acaricies 🐾'],
  tranquilo: ['suspira calentito y mueve la punta de la cola 🌙', 'te mira con paz, bien pachorra 🤍'],
  curioso: ['ladea la cabecita mirándote con intriga 🦋', 'olfatea tu mano con mucha curiosidad 🐾'],
  timido: ['te mira de reojito desde su rincón tranquilo 🙈', 'mueve apenas la colita con timidez 🤍'],
  guardian: ['se sienta derechito cuidando el jardín 🛡️', 'te acompaña firme y atento, como siempre 🐾'],
  travieso: ['sale corriendo en círculos con cara de pícaro 😈', 'hace una pirueta traviesa y busca qué desenterrar 🐾'],
};
// Al acariciarla, la cámara se arrima un ratito a su carita (y vuelve sola, o apenas caminás).
let closeN = 0;
function closeUp(a) {
  if (!controls || (!stories?.on && (controls.flying || controls.mode !== 'follow')) || indoors?.on || sleighing) return;
  const P = controls.player;
  const face = a.pet.headWorld(new THREE.Vector3());
  const to = Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z); // hacia donde te mira
  const cam = Math.atan2(camera.position.x - a.pos.x, camera.position.z - a.pos.z);
  const side = Math.sin(cam - to) >= 0 ? 1 : -1; // del lado donde ya está la cámara, para no cruzarse
  const far = (camera.aspect < 1 ? 2.05 : 1.7) * (0.7 + 0.3 * a.s);
  for (const off of [side * 1.2, -side * 1.2, side * 0.95, -side * 0.95]) {
    const at = new THREE.Vector3(face.x + Math.sin(to + off) * far, face.y + 0.12, face.z + Math.cos(to + off) * far);
    if (controls.blocked(at.x, at.z, 0.2)) continue;
    const n = ++closeN;
    const see = face.clone().lerp(new THREE.Vector3(P.pos.x, face.y, P.pos.z), 0.2); // que entre tu mano
    see.y -= 0.03;
    controls.flyTo(at, see, () => setTimeout(() => { if (n === closeN && controls.mode === 'focus' && !controls.flying && sheetEl.hidden) controls.follow(); }, 4300), { duration: 0.9 });
    return;
  }
}
function tapSpirit(a) {
  boop();
  if (!a) return;
  petVoice(a.kind);
  const P0 = controls.player;
  const petting = a === spirits.companion && P0.pos.distanceTo(a.pos) < 2.2 && !P0.moving;
  if (petting) spirits.cuddle(a); else spirits.poke(a);
  haptic([8, 30, 8]);
  avatars?.floatAt('🤍', a.pos.clone().setY(0.9 * a.s + 0.3));
  const napper = a.state === 'siesta' && a.want.lie === undefined && a.want[a.nap];
  const line = napper ? 'suspira dormido y sigue soñando 💤' : pick(VIBE_LINES[a.vibe] || SPIRIT_LINES);
  if (a === spirits.companion) {
    // Si está cerca, tu personaje se agacha a acariciarlo.
    const P = controls.player;
    if (petting) {
      P.heading = Math.atan2(a.pos.x - P.pos.x, a.pos.z - P.pos.z);
      me.pet();
      closeUp(a);
      return toast(`🤍 Acariciaste a ${a.name}`);
    }
    return toast(`🐾 ${a.name} ${line}`);
  }
  if (a.role === 'remote') return toast(`🐾 ${a.name} pasea con su familia`);
  const m = a.memorialId && memorials.find((x) => x.id === a.memorialId);
  if (m) toast(`🐾 ${m.name} ${line}`, { label: 'Visitar su lugar', fn: () => visit(m) });
  else toast(a.kind === 'gato' ? `🐱 Un gatito de luz ${line}` : `🐶 Un perrito de luz ${line}`);
}

function petNap(two) {
  const P = controls.player;
  const [a, b] = two;
  P.heading = Math.atan2((a.pos.x + b.pos.x) / 2 - P.pos.x, (a.pos.z + b.pos.z) / 2 - P.pos.z);
  me.pet();
  me.feel('ternura', 5);
  haptic([8, 30, 8]);
  for (const q of two) { spirits.poke(q); avatars?.floatAt('🤍', q.pos.clone().setY(0.75)); }
  petVoice(a.kind);
  toast(`💤 ${two.map((q) => q.name).sort((x, y) => y.localeCompare(x)).join(' y ')} duermen la siesta juntos`, null, true);
}

function wireSpirits() {
  const told = new Set();
  const once = (k, fn) => { if (!told.has(k)) { told.add(k); fn(); } };
  spirits.on('event', (type, a) => {
    if (type === 'bounce') return tick();
    if (type === 'splash') return step('water');
    if (type === 'slip') {
      skate(0.9);
      if (a.role === 'companion') { petVoice(a.kind); once('slip', () => toast(`⛸️ ${a.name} patina de panza. ¡Qué risa!`, null, true)); }
      return;
    }
    if (!a) return;
    if (type === 'scent') { petVoice(a.kind); once('scent', () => toast(`🐾 ${a.name} olfateó algo…`, null, true)); return; }
    if (type === 'found') { sparkle(); return; }
    if (type === 'gave') return gotFind(a);
    if (type === 'pal') { petVoice(a.kind); once('pal', () => toast(`🐾 ${a.name} se suma al paseo`, null, true)); return; }
    if (type === 'palplay') { petVoice(a.kind); return; }
    if (type === 'snowhunt') { if (a.role === 'companion') once('snowhunt', () => toast(`❄️ ${a.name} busca la bola de nieve… ¿dónde está?`, null, true)); return; }
    if (type === 'reunion') {
      // Te das vuelta hacia tu mascota, la abrazás y sale el corazón.
      petVoice(a.kind);
      sparkle();
      haptic([14, 50, 14, 50, 30]);
      if (controls && !controls.player.moving && !sleighing) {
        const P = controls.player;
        P.heading = Math.atan2(a.pos.x - P.pos.x, a.pos.z - P.pos.z);
        me?.hug();
        me?.feel('emocion', 7);
        offerFx?.hug(a.pos.clone().setY(a.pos.y + 0.4), P.pos.clone().setY(P.pos.y + 1.1));
      }
      setTimeout(() => petVoice(a.kind), 1500);
      toast(`🤍 ${a.name} te reconoció enseguida`);
      once('tip-ball', () => setTimeout(() => toast('🎾 Tocá la pelota para tirársela'), 6500));
      return;
    }
    if (type === 'arrived' && a.role === 'companion' && a.state === 'reunion') { sparkle(); return; }
    if (type === 'arrived' && a.role === 'companion') {
      sparkle();
      petVoice(a.kind);
      haptic([10, 40, 16]);
      toast(`🐾 ${a.name} está con vos. Caminen juntos por el jardín.`);
      once('tip-ball', () => setTimeout(() => toast('🎾 Tocá la pelota para tirársela'), 4200));
    }
    if (type === 'bridge' && a.role === 'companion') once('bridge', () => toast(`🌈 ${a.name} se asomó a mirar los pececitos de luz`, null, true));
    if (type === 'dropped' && (a.role === 'companion' || a.role === 'joined')) once('drop', () => toast(`🎾 ${a.name} te trajo la pelota. ¡Tirala de nuevo!`));
    if (type === 'dropped' && a.role === 'pack' && a.name) toast(`🎾 ${a.name} te devolvió la pelota`, null, true);
    if (type === 'join') once('join', () => toast(`🐾 ${a.name} se fue a jugar con los del Prado. Cuando camines, vuelve con vos.`));
    if (type === 'greet' && a.name && a.role === 'pack') once(`greet-${a.name}`, () => { petVoice(a.kind); toast(`🐶 ${a.name} vino a saludarte`, null, true); });
  });
}

// Cómo era: pelaje, combinación de colores, manchitas, tipo de pelo, orejas, colita, ojos y tamaño.
function drawPetPreview(canvasEl, l = {}, species = 'perro') {
  if (!canvasEl) return;
  const g = canvasEl.getContext('2d');
  const W = canvasEl.width;
  const H = canvasEl.height;
  g.clearRect(0, 0, W, H);
  // Fondo suave con halo de espíritu.
  const rad = g.createRadialGradient(W * 0.5, H * 0.52, 8, W * 0.5, H * 0.52, W * 0.48);
  rad.addColorStop(0, 'rgba(255, 224, 155, 0.35)');
  rad.addColorStop(1, 'rgba(255, 224, 155, 0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, W, H);

  const cat = species === 'gato';
  const bunny = species === 'otro';
  const furHex = FURS.find((f) => f.id === l.fur)?.hex || (cat ? '#8f8c8a' : '#c98a4b');
  const pat = l.pattern || 'solid';
  const fur2Hex = FURS.find((f) => f.id === l.fur2)?.hex
    || (pat === 'mask' || pat === 'tabby' || pat === 'sable' ? '#2e2520' : (pat === 'spots' || pat === 'patches' || pat === 'eye') && l.fur === 'blanco' ? '#2e2925' : '#fbf6ee');
  const coat = l.coat || 'normal';
  const ears = l.ears || (cat ? 'up' : 'down');
  const tail = l.tail || (cat ? 'thin' : coat === 'fluffy' ? 'fluffy' : 'thin');
  const snout = l.snout || 'mid';
  const eyes = l.eyes || (cat ? 'amber' : 'honey');
  const EYE_HEX = { honey: '#8a5224', dark: '#241815', amber: '#d9a13a', green: '#489e5a', blue: '#46a0e6' };

  g.save();
  const sc = { xs: 0.84, s: 0.92, m: 1.0, l: 1.08, xl: 1.15 }[l.size] || 1.0;
  g.translate(W * 0.5, H * 0.58);
  g.scale(sc, sc);

  // Cola.
  g.save();
  g.fillStyle = pat === 'mask' ? fur2Hex : furHex;
  g.strokeStyle = pat === 'mask' ? fur2Hex : furHex;
  if (bunny || tail === 'bob') {
    g.beginPath(); g.arc(-34, 8, 9, 0, Math.PI * 2); g.fill();
  } else if (tail === 'curl') {
    g.lineWidth = coat === 'fluffy' ? 11 : 8;
    g.lineCap = 'round';
    g.beginPath(); g.arc(-30, -8, 12, 0.3, Math.PI * 1.65); g.stroke();
  } else {
    g.lineWidth = (tail === 'fluffy' || coat === 'fluffy') ? 14 : coat === 'short' ? 6 : 9;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(-24, 10); g.quadraticCurveTo(-48, -4, -44, -24); g.stroke();
    if (['socks', 'tuxedo', 'bicolor', 'patches', 'eye'].includes(pat)) {
      g.fillStyle = fur2Hex;
      g.beginPath(); g.arc(-44, -24, g.lineWidth * 0.48, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();

  // Cuerpo.
  const bodyRx = coat === 'fluffy' ? 30 : coat === 'short' ? 25 : 27;
  const bodyRy = coat === 'fluffy' ? 21 : 19;
  g.save();
  g.beginPath();
  g.ellipse(-6, 10, bodyRx, bodyRy, -0.1, 0, Math.PI * 2);
  g.fillStyle = furHex;
  g.fill();
  g.clip();
  if (['tuxedo', 'bicolor', 'calico', 'patches'].includes(pat)) {
    g.fillStyle = pat === 'calico' ? '#fbf6ee' : fur2Hex;
    g.beginPath(); g.ellipse(12, 16, 18, 15, 0.2, 0, Math.PI * 2); g.fill();
  }
  if (pat === 'spots') {
    g.fillStyle = fur2Hex;
    for (const [sx, sy, sr] of [[-18, 2, 5], [-6, -2, 4.2], [-12, 14, 4.5], [2, 5, 3.8], [-22, 12, 3.5]]) {
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    }
  } else if (pat === 'patches') {
    g.fillStyle = fur2Hex;
    g.beginPath(); g.arc(-16, 1, 12, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(2, 14, 10, 0, Math.PI * 2); g.fill();
  } else if (pat === 'calico') {
    g.fillStyle = l.fur2 ? fur2Hex : '#d97534';
    g.beginPath(); g.arc(-16, 0, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2b221e';
    g.beginPath(); g.arc(-2, 4, 10, 0, Math.PI * 2); g.fill();
  } else if (pat === 'sable') {
    const m = g.createLinearGradient(0, -14, 0, 10);
    m.addColorStop(0, fur2Hex); m.addColorStop(0.5, `${fur2Hex}cc`); m.addColorStop(1, `${fur2Hex}00`);
    g.fillStyle = m;
    g.fillRect(-46, -30, 92, 44);
  } else if (pat === 'tabby') {
    g.strokeStyle = fur2Hex;
    g.lineWidth = 3.5;
    for (const sx of [-20, -11, -2, 6]) {
      g.beginPath(); g.moveTo(sx, -12); g.quadraticCurveTo(sx - 3, 4, sx + 1, 18); g.stroke();
    }
  }
  g.restore();

  // Pechera peluda o con rulitos.
  if (coat === 'fluffy' || coat === 'curly') {
    g.fillStyle = ['tuxedo', 'bicolor', 'calico'].includes(pat) ? (pat === 'calico' ? '#fbf6ee' : fur2Hex) : furHex;
    for (const [rx, ry, rr] of [[10, 6, 8], [14, 12, 7.5], [8, 16, 7]]) {
      g.beginPath(); g.arc(rx, ry, rr, 0, Math.PI * 2); g.fill();
    }
  }

  // Patitas.
  const sock = ['socks', 'tuxedo', 'bicolor', 'calico', 'patches', 'eye'].includes(pat);
  const pawCol = pat === 'mask' ? fur2Hex : pat === 'calico' ? '#fbf6ee' : sock ? fur2Hex : furHex;
  for (const px of [-20, -10, 6, 15]) {
    g.fillStyle = furHex;
    g.fillRect(px - 3.5, 20, 7, 13);
    g.fillStyle = pawCol;
    g.beginPath(); g.ellipse(px + 1, 33, 5.2, 3.6, 0, 0, Math.PI * 2); g.fill();
  }

  // Cabeza y orejas.
  const hx = 14;
  const hy = -12;
  const hr = cat ? 16 : 17.5;
  // Oreja trasera.
  const drawEar = (side, front) => {
    const earCol = (pat === 'mask' || (pat === 'eye' && side > 0) || (pat === 'patches' && side < 0) || (pat === 'calico' && side > 0))
      ? (pat === 'calico' ? '#d97534' : fur2Hex)
      : furHex;
    g.fillStyle = earCol;
    g.beginPath();
    if (bunny) {
      g.ellipse(hx + side * 6, hy - 22, 4.5, 14, side * 0.15, 0, Math.PI * 2);
    } else if (ears === 'down') {
      g.ellipse(hx + side * 12, hy + 2, 6, 13, side * 0.25, 0, Math.PI * 2);
    } else {
      const big = ears === 'big' ? 1.35 : 1;
      const ex = hx + side * 10;
      const ey = hy - 10;
      g.moveTo(ex - 6 * big, ey + 4);
      g.lineTo(ex + side * (ears === 'tip' ? 6 : 2) * big, ey - 13 * big);
      g.lineTo(ex + 6 * big, ey + 4);
      g.closePath();
    }
    g.fill();
    void front;
  };
  drawEar(-1, false);

  // Cabeza.
  g.save();
  g.beginPath();
  g.arc(hx, hy, hr, 0, Math.PI * 2);
  g.fillStyle = furHex;
  g.fill();
  g.clip();
  if (pat === 'bicolor') {
    g.fillStyle = fur2Hex;
    g.fillRect(hx - 20, hy + 3, 40, 20);
    g.fillRect(hx - 2.5, hy - 20, 6, 30);
  } else if (pat === 'mask') {
    g.fillStyle = fur2Hex;
    g.beginPath(); g.ellipse(hx + 5, hy + 2, 13, 10, 0, 0, Math.PI * 2); g.fill();
  } else if (pat === 'eye') {
    g.fillStyle = fur2Hex;
    g.beginPath(); g.arc(hx + 6, hy - 2, 7.2, 0, Math.PI * 2); g.fill();
  } else if (pat === 'calico') {
    g.fillStyle = '#d97534';
    g.beginPath(); g.arc(hx - 7, hy - 8, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2b221e';
    g.beginPath(); g.arc(hx + 8, hy - 9, 8, 0, Math.PI * 2); g.fill();
  }
  g.restore();

  // Rulitos en la cabeza.
  if (coat === 'curly') {
    g.fillStyle = furHex;
    for (const [cx, cy, cr] of [[hx - 5, hy - 15, 5.5], [hx + 1, hy - 17, 6], [hx + 7, hy - 15, 5.5]]) {
      g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fill();
    }
  } else if (coat === 'fluffy') {
    g.fillStyle = pat === 'mask' ? fur2Hex : furHex;
    g.beginPath(); g.arc(hx - 12, hy + 4, 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(hx + 12, hy + 4, 6, 0, Math.PI * 2); g.fill();
  }

  drawEar(1, true);

  // Hocico.
  const snW = cat || bunny ? 7 : snout === 'long' ? 13 : snout === 'flat' ? 6 : 9.5;
  g.fillStyle = pat === 'mask' ? fur2Hex : ['tuxedo', 'bicolor', 'calico'].includes(pat) ? '#fbf6ee' : furHex;
  g.beginPath();
  g.ellipse(hx + 11 + (snW - 7) * 0.45, hy + 4, snW, 6.2, 0, 0, Math.PI * 2);
  g.fill();
  // Nariz.
  g.fillStyle = cat || bunny ? '#f08aa0' : '#1c1512';
  g.beginPath();
  g.arc(hx + 11 + snW * 1.15, hy + 2, cat ? 2.4 : 3.2, 0, Math.PI * 2);
  g.fill();

  // Ojos (dos ojos en vista 3/4 para que se vea "uno y uno").
  for (const [idx, ox] of [[0, hx + 1], [1, hx + 9.5]]) {
    const eCol = bunny ? '#3a2a2a' : eyes === 'odd' ? (idx === 0 ? '#46a0e6' : '#d9a13a') : (EYE_HEX[eyes] || '#8a5224');
    g.fillStyle = eCol;
    g.beginPath(); g.arc(ox, hy - 2, 3.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#181210';
    g.beginPath(); g.ellipse(ox + 0.4, hy - 2, cat ? 1.2 : 2.1, 2.3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(ox - 0.8, hy - 3.1, 1.1, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function lookPicker(box, value = {}, speciesFn = null) {
  if (!box) return;
  box.innerHTML = '';
  const getSpecies = speciesFn || (() => {
    const form = box.closest('form');
    return form?.querySelector('input[name="species"]:checked')?.value || current?.species || 'perro';
  });

  // Tarjeta con vista previa en vivo mientras combinás colores y manchitas.
  const head = document.createElement('div');
  head.className = 'look-preview-card';
  const cv = document.createElement('canvas');
  cv.width = 168;
  cv.height = 112;
  cv.className = 'look-canvas';
  const txt = document.createElement('div');
  txt.innerHTML = '<b>Así se ve su espíritu</b><small>Combiná colores, manchitas, tipo de pelo, orejas, colita y ojos.</small>';
  head.append(cv, txt);
  box.append(head);

  const refreshPreview = () => {
    const cur = readLook(box) || value;
    const sp = getSpecies();
    drawPetPreview(cv, cur, sp);
    const fur2Row = box.querySelector('.look-fur2');
    if (fur2Row) fur2Row.classList.toggle('is-dimmed', (!cur.pattern || cur.pattern === 'solid') && !cur.fur2);
    const snoutRow = box.querySelector('.look-snout');
    if (snoutRow) snoutRow.hidden = sp !== 'perro';
  };

  const make = (title, name, list, swatch, allowEmpty = null) => {
    const fs = document.createElement('fieldset');
    fs.className = `look-row look-${name}`;
    const lg = document.createElement('legend');
    lg.textContent = title;
    fs.append(lg);
    if (allowEmpty) {
      const l = document.createElement('label');
      const i = document.createElement('input');
      i.type = 'radio';
      i.name = `look-${name}`;
      i.value = '';
      i.checked = !value[name];
      i.onchange = refreshPreview;
      const sp = document.createElement('span');
      sp.textContent = allowEmpty;
      l.append(i, sp);
      fs.append(l);
    }
    for (const it of list) {
      const l = document.createElement('label');
      const i = document.createElement('input');
      i.type = 'radio';
      i.name = `look-${name}`;
      i.value = it.id;
      i.checked = value[name] === it.id;
      i.onchange = refreshPreview;
      const sp = document.createElement('span');
      if (swatch) { sp.className = 'swatch'; sp.style.setProperty('--c', it.hex); sp.title = it.name; sp.setAttribute('aria-label', it.name); } else sp.textContent = it.name;
      l.append(i, sp);
      fs.append(l);
    }
    box.append(fs);
  };
  make('Su personalidad', 'vibe', PERSONALITIES);
  make('Color principal', 'fur', FURS, true);
  make('Manchitas y dibujo', 'pattern', PATTERNS);
  make('Segundo color (manchas / pecho / patitas)', 'fur2', FURS, true, 'Automático');
  make('Su pelo', 'coat', COATS);
  make('Sus orejas', 'ears', EARS);
  make('Su colita', 'tail', TAILS);
  make('Sus ojos', 'eyes', EYES);
  make('Su tamaño', 'size', SIZES);
  make('Su hocico (perros)', 'snout', SNOUTS);

  const form = box.closest('form');
  if (form) {
    form.querySelectorAll('input[name="species"]').forEach((r) => {
      r.addEventListener('change', refreshPreview);
    });
  }
  refreshPreview();
}
function readLook(box) {
  if (!box) return null;
  const v = (n) => box.querySelector(`input[name="look-${n}"]:checked`)?.value || undefined;
  const out = {
    vibe: v('vibe'),
    fur: v('fur'),
    fur2: v('fur2'),
    pattern: v('pattern'),
    coat: v('coat'),
    ears: v('ears'),
    tail: v('tail'),
    eyes: v('eyes'),
    size: v('size'),
    snout: v('snout'),
  };
  return Object.values(out).some(Boolean) ? out : null;
}
lookPicker($('#add-look'));

// ---------- arranque ----------
function openFromHash() {
  const m = location.hash.match(/^#h\/([\w-]+)/) || location.pathname.match(/^\/h\/([\w-]+)/);
  if (!m) return false;
  const mem = memorials.find((x) => x.id === m[1]);
  if (mem) {
    visit(mem);
    // Llegó invitada a encender una vela: el botón la llama.
    if (ARRIVAL.id === mem.id && !didToday('c', mem.id)) setTimeout(() => $('#s-candle').classList.add('invite'), 900);
    return true;
  }
  return false;
}

let introDone = false;
let awayMsg = null;
function finishIntro() {
  if (introDone) return;
  introDone = true;
  document.body.classList.remove('intro');
  // Si la última vez estaban paseando, vuelve a acompañarte.
  const wid = store.get('huellita.walking');
  const wm = wid && memorials.find((m) => m.id === wid);
  if (canWalk(wm) && !walking) setTimeout(() => startWalk(wm, { quiet: true }), 600);
  checkCandleHour();
  if (openFromHash()) return;
  // Sin 3D no tiene sentido explicar cómo caminar: el aviso ya ofrece ver las huellitas.
  const first = !store.get('huellita.welcomed') && renderer;
  if (first) {
    store.set('huellita.welcomed', '1');
    const f = memorials.find((m) => m.featured);
    $('#hello-featured').hidden = !f;
    if (f) $('#hello-name').textContent = f.name;
    setTimeout(() => $('#hello').showModal(), 250);
    firstSteps?.start();
  } else if (!firstSteps?.start()) hideHint();
  checkMuertos();
  const st = game.visit();
  setTimeout(() => {
    if (first) return; // la bienvenida va sola, sin avisos encima
    if (NAVIDAD && !sessionStorage.getItem('huellita.navidad.saludo')) {
      try { sessionStorage.setItem('huellita.navidad.saludo', '1'); } catch { /* nada */ }
      toast('🎄 Nieva en el jardín. ¡Feliz Navidad! Hay un árbol enorme en la plazoleta y renos esperándote.');
    } else if (awayMsg) toast(awayMsg);
    else if (firstSteps?.newcomer === false && !store.get('huellita.nuevo.salto')) {
      store.set('huellita.nuevo.salto', '1');
      toast(coarse ? '✨ Nuevo: tocá a tu personaje (o la flecha) y salta' : '✨ Nuevo: con Espacio saltás y con Shift corrés');
    }
    else if (st.isNew && st.n > 1) toast(`🌙 ${st.n} noches seguidas visitando el jardín`);
  }, 1200);
}
function skipIntro() {
  if (introDone || !controls) return;
  $('#intro-cap')?.classList.remove('on');
  controls.snapFollow();
  finishIntro();
}

$('#enter').onclick = () => {
  if (graphicsRetry) return location.reload();
  if (graphicsLost) return;
  entered = true;
  $('#splash').classList.add('out');
  setTimeout(() => $('#splash').remove(), 1500);
  if (store.get('huellita.music') !== '0') setMusic(true);
  if (store.get('huellita.sounds') !== '0') setSounds(true);
  syncMusicBtn();
  if (!renderer || !controls) return finishIntro();
  if (reduced || ARRIVAL.id) {
    controls.snapFollow();
    finishIntro();
    return;
  }
  // La intro, como el comienzo de una película: el cielo con la Vía Láctea y los cometas, la cámara
  // baja sobre el salón con sus farolitos y sigue el camino hasta el río. Desde afuera vuelve
  // por el puente, bajo el arcoíris y el arco de flores, hasta encontrarte frente a la ofrenda.
  // Tocando la pantalla se saltea y llegás al mismo lugar.
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  controls.cinematic([
    { pos: V3(10, 26, -30), look: V3(-70, 130, -220) },
    { pos: V3(13, 20, -6), look: V3(-20, 40, -120) },
    { pos: V3(12, 15, 4), look: V3(0, 2, -14) },
    { pos: V3(7, 9, 22), look: V3(0, 2.5, 38) },
    { pos: V3(9, 5.5, 46), look: V3(0, 2.6, 40) },
    { pos: V3(3, 4.2, 56), look: V3(0, 2.2, 38) },
    { pos: V3(0, 3.2, 49), look: V3(0, 2.2, 34) },
    { pos: V3(0, 2.8, 40), look: V3(0, 2.2, 28) },
    { pos: V3(0, 2.8, 32), look: V3(0, 2.4, 17) },
    { pos: V3(0, 3.2, 20), look: ENTRY_LOOK.clone() },
    { pos: V3(0, 3.5, 9), look: ENTRY_LOOK.clone() },
    { pos: V3(ENTRY_POS.x, 3.5, ENTRY_POS.z + 6.5), look: V3(ENTRY_POS.x, 1.5, ENTRY_POS.z) },
  ], 22, () => controls.follow({ duration: 1.6, done: finishIntro }));
  introCaption('Hay un jardín donde siguen brillando', 1200, 4200);
  introCaption('Cruzá el puente y encendé una luz', 7600, 4200);
};
function introCaption(text, at, dur) {
  setTimeout(() => {
    if (introDone) return;
    const el = $('#intro-cap');
    el.textContent = text;
    el.classList.add('on');
    setTimeout(() => el.classList.remove('on'), dur);
  }, at);
}

document.addEventListener('visibilitychange', () => pauseAll(document.hidden));
addEventListener('huellita:storage-full', () => toast('Este navegador ya no tiene lugar para guardar más (modo demo). Lo nuevo se puede perder al cerrar.'));
addEventListener('hashchange', openFromHash);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheetEl.hidden && !$$('dialog[open]').length) closeSheet(); });

// Guarda el jardín en el dispositivo para la próxima visita (src/sw.js), sin apuro: cuando ya se puede entrar.
function keepOffline() {
  if (!import.meta.env.PROD || !navigator.serviceWorker) return;
  setTimeout(async () => {
    try {
      await navigator.serviceWorker.register('/sw.js');
      reminders.sync();
      const sw = (await navigator.serviceWorker.ready).active;
      sw?.postMessage({ keep: performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /\/(assets|ultra)\//.test(u)) });
    } catch { /* sin guardado: anda como siempre */ }
  }, 6000);
}

(async () => {
  const label = $('#enter-label');
  const loading = $('#garden-loading');
  const loadingLabel = $('#loading-label');
  // La red (conectar, recuperar lo del modo demo, pedir la lista) y el armado del jardín (procesador y placa
  // de video) van a la vez: antes el armado esperaba a la conexión y la lista esperaba al armado.
  const connecting = connect({ onProgress: () => { loadingLabel.textContent = 'Guardando tus recuerdos…'; } });
  const building = renderer
    ? buildScene().then(() => true, (err) => { if (!bootFailed) console.error(err); return false; })
    : Promise.resolve(false);
  try {
    api = await connecting;
    mark('conectado');
  } catch (err) {
    // Sin conexión no se entra: el armado se corta en su próxima pausa (o se apaga si ya terminó).
    bootFailed = true;
    building.then((ok) => { if (ok) renderer?.setAnimationLoop(null); });
    loading.hidden = true;
    $('#splash').classList.add('connection-issue');
    $('#connection-error').hidden = false;
    $('#connection-error').textContent = err.message;
    $('#backup-demo').hidden = false;
    $('#backup-demo').onclick = downloadDemoBackup;
    label.textContent = 'Volver a intentar';
    $('#enter').disabled = false;
    $('#enter').hidden = false;
    $('#enter').onclick = () => location.reload();
    return;
  }
  // La lista de huellitas y las velas de esta noche se piden ya: llegan mientras termina el armado.
  const listing = api.list();
  const night = api.night();
  listing.catch(() => {});
  night.catch(() => {});
  const recoveredIds = api.migration?.mapping || {};
  game.remap(recoveredIds);
  if (recoveredIds[ARRIVAL.id]) {
    ARRIVAL.id = recoveredIds[ARRIVAL.id];
    const url = new URL(location.href);
    if (/^\/h\//.test(url.pathname)) url.pathname = `/h/${ARRIVAL.id}`;
    if (url.hash.startsWith('#h/')) url.hash = `#h/${ARRIVAL.id}`;
    history.replaceState(null, '', url);
  }
  if (api.mode === 'local') {
    $('#mode').hidden = false;
    $('#mode').textContent = 'Modo demo · lo que sumes queda en este navegador';
  }
  if (renderer && !(await building)) {
    renderer.setAnimationLoop(null);
    renderer = null;
  }
  if (!renderer) {
    $('#nogl').hidden = false;
    document.body.classList.add('no-gl');
  }
  loadingLabel.textContent = 'Cargando las huellitas…';
  await refresh(listing).catch((err) => toast(err.message));
  mark('huellitas');
  night.then((n) => {
    const el = $('#splash-night');
    if (!el) return;
    const total = memorials.reduce((a, m) => a + (m.candles || 0), 0);
    const count = n?.candles || total;
    if (count > 0) {
      el.hidden = false;
      el.textContent = n?.candles
        ? `🕯️ ${n.candles.toLocaleString('es-AR')} ${n.candles === 1 ? 'vela encendida' : 'velas encendidas'} esta noche${n.countries > 1 ? ` · ${n.countries} países` : ''}`
        : `🕯️ ${total.toLocaleString('es-AR')} ${total === 1 ? 'vela encendida' : 'velas encendidas'} en el jardín`;
    }
  }).catch(() => {});
  entryReady = true;
  mark('entrar');
  if (!graphicsLost) showEntryReady();
  checkReach();
  heartbeat();
  const away = game.whileAway(myMemorials());
  if (away.length) {
    const a = away[0];
    const bits = [];
    if (a.dc) bits.push(`${a.dc} ${a.dc === 1 ? 'vela' : 'velas'}`);
    if (a.df) bits.push(`${a.df} ${a.df === 1 ? 'flor' : 'flores'}`);
    if (a.dg) bits.push(`${a.dg} ${a.dg === 1 ? 'regalito' : 'regalitos'}`);
    if (a.dw) bits.push(`${a.dw} ${a.dw === 1 ? 'palabra amable' : 'palabras amables'}`);
    awayMsg = `🤍 Mientras no estabas, ${a.m.name} recibió ${bits.join(', ').replace(/, ([^,]*)$/, ' y $1')}.`;
  }
  keepOffline();
  try { cozy?.setJarCount((await api.jar()).count); } catch { /* nada */ }
  setInterval(checkCandleHour, 60_000);
})();
