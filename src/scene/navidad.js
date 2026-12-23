// Navidad en el jardín (del 1 de diciembre al 6 de enero, en todos los niveles y también en el celular):
// nieve que cae alrededor de la cámara, nieve acumulada sobre todo lo que mira hacia arriba (techos, copas,
// bancos, faroles, el suelo), cielo de invierno, y las piezas horneadas en Blender (blender/bake_navidad.py →
// src/modelos/navidad.bin): el árbol gigante de la plazoleta con adornos, luces que titilan, guirnalda y
// estrella; renos que pastan y te miran cuando pasás; el trineo cargado de regalos; muñecos de nieve; coronas
// en los faroles y en la entrada del salón; bastones de caramelo y guirnaldas de luces por el camino.
//
// Se puede apagar en Opciones (o con ?navidad=0) y prender fuera de temporada (?navidad=1).
// Los colores de las piezas vienen pintados en los vértices (con la oclusión de Cycles ya multiplicada):
// cada pieza es un solo material, sin texturas.
import * as THREE from 'three';
import { gardenLamp } from './gardenlight.js';
import { createDeer } from './deer.js';
import {
  uTime, rand, HALL_CENTER, HALL_RADIUS, ROOM_R, ROOM_WALL_H, ROOM_ARCS, CORRIDOR, corridorFrame, CORRIDOR_DEG, PLAZA, LAMP_SPOTS,
  setTerrainY, PATH_HALF, PATH_START, BRIDGE, WIND_DIR, ELEVATOR_POSITIONS, LIFT_DEGS, LIFT_WIDTH, groundY, onPath, inFeature, inWater, insideHall, nearCreek, MEADOW, MEADOW_R, ICE_LAKE, setIceOver } from './world.js';
import { glowTexture } from './textures.js';
import { setFrost } from './flora.js';
import { rockGeometry, mossRock } from './undergrowth.js';
import { peek } from './peek.js';
import { createOrnaments } from './ornaments.js';
import { pineSprigs } from './pine.js';
import { jingle } from '../audio.js';
import { createSleighRide } from './sleighride.js';
import { createVillage } from './village.js';
import { createWonders } from './wonders.js';
import { lakeNear, mirrorNear } from './regions.js';
import { valleyItemsNear, valleyClearance, valleyNearest } from './valley.js';
import { createMountains, setTerrainOn, terrainHeight } from './mountains.js';
import { createPenguins } from './penguins.js';
import { readPack } from '../meshpack.js';
import { early } from '../early.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import KIT_URL from '../modelos/navidad.bin?url';

const KEY = 'huellita.navidad';

// ¿Está la Navidad? La URL manda, después lo que eligió la persona y si no, el calendario.
export function navidadOn(now = new Date()) {
  try {
    const q = new URLSearchParams(location.search).get('navidad');
    if (q === '0' || q === '1') return q === '1';
    const s = localStorage.getItem(KEY);
    if (s === 'on' || s === 'off') return s === 'on';
  } catch { /* sin almacenamiento: el calendario */ }
  return inSeason(now);
}
export const inSeason = (d) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
// Lo que coincide con el calendario no se guarda: así, el año que viene vuelve sola.
export function setNavidadChoice(on) {
  try {
    if (on === inSeason(new Date())) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch { /* nada */ }
}

// ---------- el paquete horneado ----------
// src/modelos/navidad.bin: lo hornea blender/bake_navidad.py y lo achica scripts/empaquetar-modelos.mjs (meshpack.js lo lee).
const toLin = (c) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LIN = new Uint16Array(256).map((_, i) => Math.round(toLin(i / 255) * 65535));
export async function loadNavidadKit() {
  try {
    const res = await early('kit', () => fetch(KIT_URL));
    if (!res.ok) return null;
    const kit = {};
    for (const [name, e] of Object.entries(readPack(await res.arrayBuffer()))) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(e.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(e.normal, 3, true));
      // Los colores vienen en sRGB (como se pintaron); three espera los de vértice en lineal. Se pasan a 16 bits
      // para no perder los verdes oscuros del árbol.
      const c16 = new Uint16Array(e.color.length);
      for (let i = 0; i < c16.length; i++) c16[i] = LIN[e.color[i]];
      g.setAttribute('color', new THREE.BufferAttribute(c16, 3, true));
      g.setIndex(new THREE.BufferAttribute(e.index, 1));
      g.computeBoundingSphere();
      g.userData.extra = e.extra;
      kit[name] = g;
    }
    return kit;
  } catch {
    return null;
  }
}

// ---------- paleta de invierno ----------
// Noche de nieve: azul profundo arriba, lavanda hacia el horizonte y un resplandor cálido abajo (el pueblo).
const WINTER = {
  top: '#060b22', mid: '#16244e', low: '#4b5a92', horizon: '#ffb784',
  fog: '#2b3658', bg: '#0b1230', hemiSky: '#9fb2e6', hemiGround: '#3c4666', key: '#cfd8ff',
  hemiK: 0.86, moonK: 1.25,
};

export function applyWinter(scene, world, nightPalette, tier) {
  if (nightPalette) Object.assign(nightPalette, WINTER);
  setFrost(true); // el pasto y las hojas: secos y escarchados (flora.js)
  const paint = () => {
    const U = world.sky.material.uniforms;
    if (U.uWinter) U.uWinter.value = 1;
    U.top.value.set(WINTER.top);
    U.mid.value.set(WINTER.mid);
    U.low.value.set(WINTER.low);
    U.horizon.value.set(WINTER.horizon);
    world.fog.color.set(WINTER.fog);
    if (scene.background?.isColor) scene.background.set(WINTER.bg);
    world.hemi.color.set(WINTER.hemiSky);
    world.hemi.groundColor.set(WINTER.hemiGround);
    world.moonLight.color.set(WINTER.key);
    world.hemi.intensity = WINTER.hemiK;
    world.moonLight.intensity = WINTER.moonK;
  };
  paint();
  world.fog.density *= 1.12;
  world.ground.traverse((o) => {
    // El suelo llega hasta el horizonte (volando alto se veía el borde) y las colinas y el pueblito pintado que iban con
    // la cámara se esconden: ahora hay montañas, lomas y casas de verdad (mountains.js, village.js).
    // Sólo el disco grande del suelo: el camino y la plazoleta también se llaman 'ground' (la plazoleta tiene el giro
    // horneado en la geometría: cambiarle la geometría la paraba como una pared de 1400 m que cruzaba el árbol).
    const p = o.geometry?.parameters;
    if (o.name === 'ground' && o.isMesh && !o.userData.wide && o.geometry?.type === 'CircleGeometry' && p?.radius >= 200) {
      o.userData.wide = true;
      const R = 1400;
      o.geometry.dispose();
      o.geometry = new THREE.CircleGeometry(R, 96);
      // Misma baldosa de 8 m (el suelo se corre de a 8 m: así no se nota el salto).
      if (o.material.map) o.material.map.repeat.set((R * 2) / 8, (R * 2) / 8);
    }
    if (o.name === 'colinas' && o.parent) o.parent.visible = false;
    // Colinas lejanas nevadas.
    if (o.name === 'colinas') {
      const c = o.geometry.attributes.color;
      const near = new THREE.Color('#56648c');
      const far = new THREE.Color('#7584b2');
      for (let i = 0; i < c.count; i++) (o.geometry.attributes.position.getY(i) > 0 ? far : near).toArray(c.array, i * 3);
      c.needsUpdate = true;
    }
  });
  void tier;
}

// ---------- nieve acumulada ----------
// Se inyecta en los materiales Lambert, Phong y Standard: lo que mira hacia arriba se cubre de nieve, con manchones
// de ruido (más cobertura cuanto más horizontal) y destellos que titilan al mover la cámara. Bajo techo (el piso del
// salón por debajo del muro, los pasillos) no nieva. `material.userData.snowCover` (0..1) cambia la cobertura:
// el suelo va entero, el camino pisado casi nada. Las piezas con `userData.noSnow` (y lo que cuelga de ellas) quedan
// afuera.
const SNOW_U = {
  uSnowHall: { value: new THREE.Vector4(HALL_CENTER.x, HALL_CENTER.z, ROOM_R + 0.35, ROOM_WALL_H - 0.3) },
  uSnowCor: { value: CORRIDOR_DEG.map((_, c) => { const f = corridorFrame(c); return new THREE.Vector4(f.o.x, f.o.z, f.u.x, f.u.z); }) },
};
const SNOW_VERT = `vec4 snwP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  snwP = instanceMatrix * snwP;
#endif
snwP = modelMatrix * snwP;
vSnowW = snwP.xyz;
vSnowN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);`;
const SNOW_FRAG_HEAD = `varying vec3 vSnowW; varying vec3 vSnowN;
uniform vec4 uSnowHall; uniform vec4 uSnowCor[5]; uniform float uSnowCover; uniform float uSnowAmt;
float snwH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snwN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snwH(i), snwH(i + vec2(1.0, 0.0)), f.x), mix(snwH(i + vec2(0.0, 1.0)), snwH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const SNOW_FRAG = `float snowK = 0.0;
{
  vec3 sn = normalize(vSnowN);
  float up = smoothstep(0.3, 0.78, sn.y SNOW_LIFT);
  float roofed = (1.0 - step(uSnowHall.z, length(vSnowW.xz - uSnowHall.xy))) * (1.0 - step(uSnowHall.w, vSnowW.y));
  for (int i = 0; i < 5; i++) {
    vec2 d = vSnowW.xz - uSnowCor[i].xy;
    float s = dot(d, uSnowCor[i].zw);
    float t = abs(d.x * uSnowCor[i].w - d.y * uSnowCor[i].z);
    roofed = max(roofed, step(-0.8, s) * step(s, ${(CORRIDOR.len + 0.6).toFixed(2)}) * step(t, ${(CORRIDOR.hw + CORRIDOR.wall + 0.15).toFixed(2)}) * step(vSnowW.y, ${(CORRIDOR.h + 0.15).toFixed(2)}));
  }
  float n = snwN(vSnowW.xz * 0.8) * 0.6 + snwN(vSnowW.xz * 3.3 + vSnowW.y) * 0.4;
  #ifdef SNOW_PATH
    // Camino barrido: la nieve queda en las juntas de los adoquines, amontonada en los bordes y en algún manchón.
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    float joint = 1.0 - smoothstep(0.07, 0.17, lum + (snwN(vSnowW.xz * 9.0) - 0.5) * 0.06);
    float drift = smoothstep(0.5, 0.8, n + SNOW_PATH);
    float cover = max(joint * 0.9, drift * (0.75 + 0.25 * snwN(vSnowW.xz * 14.0)));
  #else
    float cover = smoothstep(0.0, 0.3, n + uSnowCover - 0.62 + (up - 0.5) * 0.5);
  #endif
  snowK = up * cover * (1.0 - roofed) * uSnowAmt;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 1.0) SNOW_TINT, snowK);
}`;
// Suelo nevado: médanos suaves, ondulaciones del viento y grano, como relieve en la normal (la luna y los faroles los
// modelan) y con los huecos más azules. Ruido con derivada exacta: tres muestras en total.
const SNOW_DUNE_HEAD = `vec3 snwD(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = snwH(i), b = snwH(i + vec2(1.0, 0.0)), c = snwH(i + vec2(0.0, 1.0)), d = snwH(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx)); }
vec3 snowDune = vec3(0.0);
`;
const SNOW_DUNE_COLOR = `{
  vec2 dp = vSnowW.xz;
  float dcam = distance(cameraPosition, vSnowW);
  vec3 d1 = snwD(dp * 0.17 + 3.7);
  vec3 d2 = snwD(dp * vec2(0.62, 1.15) + vec2(d1.x * 2.2, 0.0));
  vec3 d3 = snwD(dp * 5.2);
  float fine = 1.0 - smoothstep(7.0, 26.0, dcam);
  snowDune.x = d1.x * 0.6 + d2.x * 0.4;
  snowDune.yz = d1.yz * 0.17 * 1.15 + d2.yz * vec2(0.62, 1.15) * 0.17 * (1.0 - smoothstep(30.0, 90.0, dcam)) + d3.yz * 5.2 * 0.014 * fine;
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.7, 0.78, 0.97), vec3(1.05, 1.04, 1.02), smoothstep(0.25, 0.75, snowDune.x)), snowK);
}`;
const SNOW_DUNE_NORMAL = `normal = normalize(normal - (viewMatrix * vec4(snowDune.y, 0.0, snowDune.z, 0.0)).xyz * snowK);`;
const SNOW_PBR = `metalnessFactor = mix(metalnessFactor, 0.0, snowK);
roughnessFactor = mix(roughnessFactor, 0.62, snowK);`;
const SNOW_GLINT = `{
  vec2 gc = floor(vSnowW.xz * 34.0 + vSnowW.y * 7.0);
  float gh = snwH(gc);
  float gl = step(0.984, gh) * pow(max(0.0, sin(gh * 420.0 + dot(cameraPosition, vec3(1.3, 0.7, 1.1)) * 1.6)), 10.0);
  totalEmissiveRadiance += vec3(1.3, 1.45, 1.8) * gl * snowK * (1.0 - smoothstep(6.0, 30.0, distance(cameraPosition, vSnowW)));
}`;

export function snowCover(roots) {
  const done = new WeakSet();
  const patch = (m) => {
    if (done.has(m) || m.userData.noSnow) return;
    done.add(m);
    if (!(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) return;
    if (m.transparent && m.opacity < 0.95) return;
    if (m.blending === THREE.AdditiveBlending) return;
    const prev = m.onBeforeCompile;
    const prevKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
    const prevStr = prev.toString();
    const cover = { value: m.userData.snowCover ?? 0.72 };
    // Pétalos y hojas finas (doble cara): menos nieve, si no las flores quedan blancas.
    const amt = { value: m.userData.snowAmt ?? (m.side === THREE.DoubleSide ? 0.45 : 1) };
    // Ganchos por material: `snowLift` (suma a cuánto mira para arriba), `snowTint` (multiplica el blanco),
    // `snowGround` (relieve de médanos) y `snowPath` (camino barrido).
    // `snowLast`: la nieve va después de todo lo que el material le hace al color (si no, la piedra la vuelve a oscurecer).
    const { snowLift = '', snowTint = '', snowGround = false, snowPath = '', snowLast = false, snowAfter = '' } = m.userData;
    const frag = (snowPath ? `#define SNOW_PATH ${snowPath}\n` : '') + SNOW_FRAG.replace('SNOW_LIFT', snowLift).replace('SNOW_TINT', snowTint) + (snowGround ? SNOW_DUNE_COLOR : '');
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, SNOW_U, { uSnowCover: cover, uSnowAmt: amt });
      sh.vertexShader = `varying vec3 vSnowW; varying vec3 vSnowN;\n${sh.vertexShader}`
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n${SNOW_VERT}`);
      let f = `${SNOW_FRAG_HEAD}${snowGround ? SNOW_DUNE_HEAD : ''}${sh.fragmentShader}`;
      f = snowLast ? f.replace('#include <alphamap_fragment>', `${frag}\n${snowAfter}\n#include <alphamap_fragment>`) : f.replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
      if (snowGround) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SNOW_DUNE_NORMAL}`);
      if (m.isMeshStandardMaterial) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${SNOW_PBR}`);
      sh.fragmentShader = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${SNOW_GLINT}`);
    };
    m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : prevStr}|nieve3${snowLast ? `u${snowAfter}` : ''}${snowLift}${snowTint}${snowGround}${snowPath}`;
    m.needsUpdate = true;
  };
  const walk = (o) => {
    if (o.userData.noSnow) return;
    if (o.isMesh && !o.isSkinnedMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(patch);
    for (const c of o.children) walk(c);
  };
  roots.forEach(walk);
}

// ---------- nieve que cae ----------
function createSnowfall(scene, tier, pixelRatio) {
  const N = tier.ultra ? 3400 : tier.grass >= 40000 ? 2400 : tier.grass >= 20000 ? 1500 : 900;
  const BOX = new THREE.Vector3(34, 16, 34);
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * BOX.x;
    pos[i * 3 + 1] = Math.random() * BOX.y;
    pos[i * 3 + 2] = Math.random() * BOX.z;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uCam = { value: new THREE.Vector3() };
  const uAmt = { value: 1 };
  const uDrift = { value: new THREE.Vector2() }; // lo que ya empujó la ventisca
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uCam, uBox: { value: BOX }, uPx: { value: pixelRatio }, uAmt, uWind: { value: WIND_DIR }, uDrift },
    transparent: true,
    depthWrite: false,
    defines: tier.ultra ? { FLAKE: 1 } : {},
    vertexShader: `uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uPx; uniform float uAmt; uniform vec2 uWind; uniform vec2 uDrift;
      attribute float aSeed; varying float vA; varying float vSeed; varying float vNear;
      void main(){
        vec3 p = position;
        float fall = 0.55 + aSeed * 0.75;
        p.y -= uTime * fall;
        // Se mecen al caer y el viento las lleva de costado.
        p.x += sin(uTime * (0.6 + aSeed) + aSeed * 40.0) * 0.45 + uWind.x * uTime * 0.35;
        p.z += cos(uTime * (0.5 + aSeed * 0.8) + aSeed * 31.0) * 0.45 + uWind.y * uTime * 0.35;
        p.xz += uDrift * (0.6 + aSeed * 0.8);
        p = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vA = smoothstep(0.8, 3.6, d) * (1.0 - smoothstep(11.0, 16.5, d)) * uAmt * step(aSeed, uAmt);
        vSeed = aSeed;
        float size = (0.026 + aSeed * 0.034) * uPx * 900.0 / max(d, 0.4);
        vNear = clamp(size / 14.0, 0.0, 1.0);
        // Los que pasan pegados a la cámara eran discos blancos enormes: se achican y se desvanecen.
        gl_PointSize = clamp(size, 1.2 * uPx, 15.0 * uPx);
      }`,
    fragmentShader: `varying float vA; varying float vSeed; varying float vNear;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q);
        float a = 1.0 - smoothstep(0.18, 0.5, r);
        #ifdef FLAKE
          // Los copos de cerca se ven como estrellitas de seis puntas.
          float ang = atan(q.y, q.x + 1e-5) + vSeed * 6.28;
          float arms = pow(abs(cos(ang * 3.0)), 6.0);
          float flake = (1.0 - smoothstep(0.04, 0.09 + arms * 0.36, r)) ;
          a = mix(a, max(flake, (1.0 - smoothstep(0.0, 0.12, r))), vNear);
        #endif
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.84, 0.88, 0.98), a * vA * 0.9);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  pts.userData.noSnow = true;
  scene.add(pts);
  return { pts, uCam, uAmt, uDrift };
}

// ---------- luces que titilan ----------
// Lamparitas: un InstancedMesh de icosaedros con color HDR (el bloom las hace brillar) que titilan cada una a su ritmo.
function bulbs(points, colors, size = 0.05, speed = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: true });
  const phase = new Float32Array(points.length);
  for (let i = 0; i < phase.length; i++) phase[i] = Math.random() * 100;
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = `uniform float uTime; attribute float aPhase; varying float vTw;\n${sh.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n vTw = 0.55 + 0.45 * sin(uTime * ${(1.6 * speed).toFixed(2)} + aPhase) * sin(uTime * ${(0.7 * speed).toFixed(2)} + aPhase * 1.7);`,
    );
    sh.fragmentShader = `varying float vTw;\n${sh.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vTw;');
  };
  mat.customProgramCacheKey = () => `bulbs-${speed}`;
  peek(mat);
  const mesh = new THREE.InstancedMesh(geo, mat, points.length);
  const m = new THREE.Matrix4();
  points.forEach((p, i) => {
    m.makeScale(size, size, size).setPosition(p[0], p[1], p[2]);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, colors(i));
  });
  mesh.userData.noSnow = true;
  mesh.userData.seen = {};
  mesh.frustumCulled = false;
  return mesh;
}

const BULB_COLORS = [new THREE.Color(3.2, 1.9, 0.8), new THREE.Color(3.4, 0.6, 0.5), new THREE.Color(0.7, 2.6, 0.9), new THREE.Color(0.8, 1.3, 3.4), new THREE.Color(3.2, 2.6, 0.7)];
const WARM = new THREE.Color(3.0, 2.0, 1.0);

// Una cuerda de lamparitas colgando entre dos puntos (catenaria), con su cable.
function stringBetween(a, b, sag, step, pts, wire) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(2, Math.round(L / step));
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    if (i > 0 && i < n) pts.push([p[0], p[1] - 0.04, p[2]]);
    if (prev) wire.push(...prev, ...p);
    prev = p;
  }
}

// ---------- piezas ----------
export function kitMaterial(tier, opts = {}) {
  const m = tier.ultra
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...opts })
    : new THREE.MeshLambertMaterial({ vertexColors: true, ...Object.fromEntries(Object.entries(opts).filter(([k]) => k !== 'roughness' && k !== 'metalness')) });
  m.userData.noSnow = true;
  return m;
}

// Busca un lugar libre cerca de (x, z): sin camino, agua, canteros ni choques (árboles, faroles, bancos).
function findClear(colliders, x, z, r, avoid = []) {
  for (let k = 0; k < 80; k++) {
    const a = k * 2.39996;
    const d = Math.sqrt(k) * 0.9;
    const px = x + Math.cos(a) * d;
    const pz = z + Math.sin(a) * d;
    if (onPath(px, pz, r) || inFeature(px, pz, r) || inWater(px, pz) || nearCreek(px, pz, r) || insideHall(px, pz, r + 0.5)) continue;
    if (Math.hypot(px - MEADOW.x, pz - MEADOW.z) < MEADOW_R) continue;
    if (colliders.circles.some((c) => Math.hypot(c.x - px, c.z - pz) < c.r + r + 0.2)) continue;
    if (avoid.some(([ax, az, ar]) => Math.hypot(ax - px, az - pz) < ar + r)) continue;
    return [px, pz];
  }
  return [x, z];
}

// ---------- huellitas en la nieve ----------
// Las pisadas del personaje y de los renos que pasean: un InstancedMesh de calcos planos que MULTIPLICAN el suelo
// (blend Zero/SrcColor: oscurecen la nieve con un tono azulado, sin taparla) y se borran solas en ~40 s, como si
// la nieve que cae las fuera tapando. Un solo dibujo para todas; el edad se calcula en el shader con aBorn.
function printTexture() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 384, 128);
  g.filter = 'blur(3px)';
  g.fillStyle = '#fff';
  // Pezuña de reno (izquierda): dos medialunas con la raya del medio, la punta hacia arriba.
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(64 + s * 15, 62, 12, 30, s * -0.12, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#000';
  g.fillRect(62, 26, 4, 72);
  // Bota (derecha): la suela con su puntera y el taco aparte.
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(192, 44, 21, 30, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(192, 98, 17, 17, 0, 0, Math.PI * 2);
  g.fill();
  // Patita de perro o gato: la almohadilla y sus cuatro deditos.
  g.beginPath();
  g.ellipse(320, 80, 23, 19, 0, 0, Math.PI * 2);
  g.fill();
  for (const [x, y, a] of [[-29, 52, -0.35], [-11, 31, -0.1], [11, 31, 0.1], [29, 52, 0.35]]) {
    g.beginPath();
    g.ellipse(320 + x, y, 9.5, 14, a, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
// `kind`: 0 pezuña, 1 bota, 2 patita. Las botas y los animales van en dos anillos: aunque ande toda la manada cerca,
// tu propio camino no se borra antes.
function createPrints(parent, tier) {
  const BOOTS = tier.grass >= 18000 ? 260 : 170;
  const N = BOOTS + (tier.grass >= 18000 ? 420 : 240);
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const born = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(-1e5), 1);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
  born.setUsage(THREE.DynamicDrawUsage);
  kind.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBorn', born);
  geo.setAttribute('aKind', kind);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, map: { value: printTexture() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    vertexShader: `uniform float uTime; attribute float aBorn; attribute float aKind; varying vec2 vUv; varying float vA;
      void main(){
        vUv = vec2((uv.x + aKind) / 3.0, 1.0 - uv.y);
        float age = uTime - aBorn;
        vA = smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(45.0, 75.0, age));
        vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        vA *= 1.0 - smoothstep(26.0, 40.0, -mv.z);
        gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA;
      void main(){
        float a = texture2D(map, vUv).r;
        // El fondo aplastado, más hondo en el medio, y el bordecito de nieve que se levanta alrededor.
        float rim = smoothstep(0.04, 0.3, a) * (1.0 - smoothstep(0.3, 0.6, a));
        float deep = smoothstep(0.3, 0.95, a);
        if (a * vA < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(1.0), mix(vec3(1.0 + rim * 0.12), vec3(0.5, 0.57, 0.76), deep), vA), 1.0);
      }`,
  });
  const im = new THREE.InstancedMesh(geo, mat, N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.instanceMatrix.array.fill(0);
  im.renderOrder = 1;
  im.userData.noSnow = true;
  im.name = 'pisadas';
  parent.add(im);
  const o = new THREE.Object3D();
  const next = [0, 0];
  return {
    add(x, z, heading, k, size) {
      const boot = k === 1 ? 1 : 0;
      const i = boot ? next[1] : BOOTS + next[0];
      next[boot] = (next[boot] + 1) % (boot ? BOOTS : N - BOOTS);
      o.position.set(x, groundY(x, z) + 0.01, z);
      o.rotation.set(0, heading, 0);
      o.scale.setScalar(size);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      born.array[i] = uTime.value;
      kind.array[i] = k;
      im.instanceMatrix.needsUpdate = true;
      born.needsUpdate = true;
      kind.needsUpdate = true;
    },
  };
}
// ¿Se marca la nieve acá? No en el camino, el puente, el agua, el salón ni los canteros.
const snowyGround = (x, z) => Math.hypot(x - ICE_LAKE.x, z - ICE_LAKE.z) > ICE_LAKE.r + 0.3 && !onPath(x, z, 0.05) && !lakeNear(x, z) && !mirrorNear(x, z) && !inWater(x, z) && !insideHall(x, z, 0.3) && !nearCreek(x, z, -0.4);

// ---------- el trineo que cruza el cielo ----------
// Cada minuto y medio, más o menos, un trineo con su tropilla de renos cruza el cielo de noche en silueta, con una
// estela de chispitas doradas y cascabeles a lo lejos. Si mirás para el lado de la luna, pasa por delante de ella.
// Usa las mismas piezas horneadas (sin memoria nueva) con un material oscuro sin niebla. Para no compilar shaders
// en pleno vuelo, todo está "visible" desde el principio pero lejos, abajo del mundo (lo descarta el recorte de
// cámara) y la estela con cero puntos para dibujar.
const MOON = new THREE.Vector3(-150, 150, -300); // donde está la luna en world.js
function createSkySleigh(scene, kit, tier, glowTex, pivot, hips, reduced) {
  if (!kit?.sleigh || !kit.reindeer_head || !kit.reindeer_trunk || !kit.reindeer_leg_f) return null;
  const dark = new THREE.MeshBasicMaterial({ color: '#0c0912', fog: false });
  const g = new THREE.Group();
  g.name = 'trineo-del-cielo';
  g.userData.noSnow = true;
  g.position.set(0, -5000, 0);
  const add = (geo, parent = g) => { const m = new THREE.Mesh(geo, dark); parent.add(m); return m; };
  add(kit.sleigh);
  if (kit.sleigh_runner) add(kit.sleigh_runner);
  // Un farolito adelante del trineo.
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.6, 1.7, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  lamp.position.set(0, 1.25, 1.05);
  lamp.scale.setScalar(1.5);
  g.add(lamp);
  const team = [];
  const pairs = tier.grass >= 18000 ? 2 : 1;
  const reins = [];
  for (let p = 0; p < pairs; p++) {
    for (const side of [-1, 1]) {
      const d = createDeer({ kit, mat: dark, hips, pivot });
      const r = d.g;
      r.position.set(side * 0.55, 0.15, 2.7 + p * 2.0);
      g.add(r);
      team.push(d);
      reins.push(0, 1.05, 1.1, r.position.x, 1.25, r.position.z + 0.35);
    }
  }
  const reinMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.8, 1.3, 0.55), fog: false, transparent: true, opacity: 0.8 });
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(reins, 3)), reinMat));
  g.scale.setScalar(2.5);
  scene.add(g);

  // La estela: puntos dorados que nacen detrás del trineo, caen despacito y se apagan en ~3 s.
  const N = reduced ? 0 : tier.grass >= 18000 ? 260 : 140;
  let trail = null;
  let tPos = null;
  let tBorn = null;
  if (N) {
    const geo = new THREE.BufferGeometry();
    tPos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    tBorn = new THREE.BufferAttribute(new Float32Array(N).fill(-1e5), 1).setUsage(THREE.DynamicDrawUsage);
    const seed = new Float32Array(N).map(() => Math.random());
    geo.setAttribute('position', tPos);
    geo.setAttribute('aBorn', tBorn);
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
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

  const s = { active: false, t: 0, dur: 20, a: new THREE.Vector3(), b: new THREE.Vector3(), H: 0, bell: 0, emit: 0, next: 0, trailOff: 0 };
  const dir = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tail = new THREE.Vector3();
  return {
    get active() { return s.active; },
    // Arranca un vuelo delante de la cámara (o por delante de la luna, si mirás hacia ella).
    launch(camPos, camDir) {
      const f = tmp.set(camDir.x, 0, camDir.z);
      if (f.lengthSq() < 0.01) f.set(0, 0, -1);
      f.normalize();
      const m = MOON.clone().sub(camPos);
      const mh = Math.hypot(m.x, m.z);
      const toMoon = new THREE.Vector3(m.x / mh, 0, m.z / mh);
      let D;
      if (f.dot(toMoon) > Math.cos(THREE.MathUtils.degToRad(55))) {
        dir.copy(toMoon);
        D = 115;
        s.H = camPos.y + D * (m.y / mh);
      } else {
        dir.copy(f).applyAxisAngle(THREE.Object3D.DEFAULT_UP, (Math.random() - 0.5) * 0.6);
        D = 80 + Math.random() * 20;
        s.H = camPos.y + 26 + Math.random() * 10;
      }
      const side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
      const c = camPos.clone().addScaledVector(dir, D);
      s.a.copy(c).addScaledVector(side, -110);
      s.b.copy(c).addScaledVector(side, 110);
      s.t = 0;
      s.dur = 19 + Math.random() * 4;
      s.active = true;
      s.bell = 0.4;
      g.rotation.set(0, Math.atan2(side.x, side.z), 0);
    },
    update(dt, t, camPos) {
      if (!s.active) {
        if (trail && s.trailOff > 0) {
          s.trailOff -= dt;
          if (s.trailOff <= 0) trail.geometry.setDrawRange(0, 0);
        }
        return;
      }
      s.t += dt;
      const u = s.t / s.dur;
      if (u >= 1) {
        s.active = false;
        g.position.set(0, -5000, 0);
        s.trailOff = 3.5;
        return;
      }
      g.position.lerpVectors(s.a, s.b, u);
      g.position.y = s.H + (u - 0.5) * 9 + Math.sin(u * Math.PI) * 3;
      g.rotation.x = -0.1 + Math.sin(t * 1.3) * 0.03;
      g.rotation.z = Math.sin(t * 0.9) * 0.05;
      g.updateMatrixWorld();
      // Galope en el aire: patas de adelante y de atrás se abren y se juntan; el lomo sube y baja.
      for (const d of team) d.update(dt, { fly: 1 });
      lamp.material.opacity = 0.8 + 0.2 * Math.sin(t * 9);
      // Chispitas: detrás de los patines y de las patas del primer par.
      if (trail) {
        s.emit += dt * N / 2.8;
        while (s.emit >= 1) {
          s.emit -= 1;
          const i = (s.next = (s.next + 1) % N);
          const k = Math.random();
          tail.set((Math.random() - 0.5) * 1.2, 0.1 + Math.random() * 0.4, k < 0.6 ? -1.1 + Math.random() * 0.8 : 2.6 + Math.random() * 2);
          g.localToWorld(tail);
          tPos.setXYZ(i, tail.x, tail.y, tail.z);
          tBorn.array[i] = uTime.value;
        }
        tPos.needsUpdate = true;
        tBorn.needsUpdate = true;
        trail.geometry.setDrawRange(0, N);
      }
      // Cascabeles a lo lejos: más fuertes en el medio del cruce.
      s.bell -= dt;
      if (s.bell <= 0) {
        s.bell = 0.8 + Math.random() * 0.5;
        const dist = g.position.distanceTo(camPos);
        jingle(4 + (Math.random() * 3 | 0), Math.min(0.55, 40 / dist) * Math.sin(u * Math.PI));
      }
    },
  };
}

// ---------- el muñeco de nieve de todos ----------
// Uno por día, al lado del camino: cada visitante le suma hasta tres puñados de nieve (POST /api/snowman) y con
// SNOW_GOAL puñados queda terminado. Va creciendo por etapas: un montoncito, la bola de abajo que engorda, la del
// medio, la cabeza, los ojos y la nariz, los botones y la sonrisa, los brazos y la bufanda, y el sombrero con una
// lucecita. Todo con geometría simple (esferas con bultitos): no suma nada al paquete horneado.
export const SNOW_GOAL = 9;
function snowBall(seed, detail) {
  const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.035 * Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) + 0.02 * Math.sin(v.z * 11 + seed * 3);
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function signTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function paintSign(t, n) {
  const c = t.image;
  const g = c.getContext('2d');
  // Tabla de madera clara con vetas.
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#b98a5a');
  grd.addColorStop(1, '#8e6239');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(70,40,18,0.25)';
  g.lineWidth = 2;
  for (let y = 18; y < 256; y += 22) {
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + 6, 340, y - 6, 512, y + 3);
    g.stroke();
  }
  g.strokeStyle = '#5c3a1c';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 502, 246);
  g.fillStyle = '#fffaf0';
  g.textAlign = 'center';
  g.font = '700 46px Nunito, sans-serif';
  g.fillText('El muñeco de todos', 256, 78);
  const done = n >= SNOW_GOAL;
  g.font = '600 36px Nunito, sans-serif';
  g.fillStyle = done ? '#ffe7a0' : '#fff4dc';
  g.fillText(done ? '¡Lo terminamos entre todos!' : n ? `${n} de ${SNOW_GOAL} puñados de nieve` : 'Sumale un puñado de nieve', 256, 142);
  // Puntitos de avance.
  for (let i = 0; i < SNOW_GOAL; i++) {
    const x = 256 + (i - (SNOW_GOAL - 1) / 2) * 38;
    g.beginPath();
    g.arc(x, 200, 12, 0, Math.PI * 2);
    g.fillStyle = i < n ? '#f4f8ff' : 'rgba(60,34,14,0.45)';
    g.fill();
  }
  t.needsUpdate = true;
}
function createSnowman(root, colliders, tier, glowTex) {
  // En el claro a la derecha del camino, antes de la plazoleta: se ve al llegar y queda a un paso.
  const [x, z] = findClear(colliders, 5.6, 18.2, 1.3);
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(-x, 24 - z); // mirando hacia el camino y hacia quien llega
  g.userData.noSnow = true;
  root.add(g);
  const D = tier.grass >= 18000 ? 32 : 22;
  const snowMat = tier.ultra
    ? new THREE.MeshStandardMaterial({ color: '#f3f6fc', roughness: 0.92, emissive: '#1c2232' })
    : new THREE.MeshLambertMaterial({ color: '#f3f6fc', emissive: '#232a3a' });
  const coal = new THREE.MeshLambertMaterial({ color: '#16131a' });
  const carrotMat = new THREE.MeshLambertMaterial({ color: '#f07a1e', emissive: '#3a1400' });
  const scarfMat = new THREE.MeshLambertMaterial({ color: '#c8243a', emissive: '#2a0408' });
  const hatMat = new THREE.MeshLambertMaterial({ color: '#1d1820' });
  const goldMat = new THREE.MeshLambertMaterial({ color: '#e8b545', emissive: '#4a3000' });
  const twigMat = new THREE.MeshLambertMaterial({ color: '#5a3a22' });
  for (const m of [snowMat, coal, carrotMat, scarfMat, hatMat, goldMat, twigMat]) m.userData.noSnow = true;
  const parts = []; // { obj, from: etapa en que aparece, s: escala final }
  const part = (obj, from, parent = g) => { obj.scale.setScalar(0.0001); obj.visible = false; parent.add(obj); parts.push({ obj, from, s: obj.userData.s ?? 1, k: 0 }); return obj; };
  // El montoncito del principio (siempre está): nieve apilada esperando.
  const mound = new THREE.Mesh(snowBall(1, D), snowMat);
  mound.scale.set(0.55, 0.16, 0.5);
  mound.position.y = 0.02;
  g.add(mound);
  const R = [0.56, 0.4, 0.29];
  const Y = [0.5, 1.28, 1.86];
  const balls = R.map((r, i) => {
    const b = new THREE.Mesh(snowBall(i * 3 + 2, D), snowMat);
    b.position.y = Y[i];
    b.userData.s = r;
    b.userData.kind = 'snowman';
    return b;
  });
  // La de abajo engorda en tres puñados (1, 2 y 3): se arma aparte.
  const bottom = balls[0];
  bottom.scale.setScalar(0.0001);
  bottom.visible = false;
  g.add(bottom);
  part(balls[1], 4);
  part(balls[2], 5);
  const head = new THREE.Group();
  head.position.y = Y[2];
  g.add(head);
  const eyeGeo = new THREE.SphereGeometry(0.035, 8, 6);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, coal);
    e.position.set(s * 0.1, 0.07, 0.255);
    part(e, 6, head);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26, 10).rotateX(Math.PI / 2), carrotMat);
  nose.position.set(0, -0.01, 0.36);
  part(nose, 6, head);
  // Botones y sonrisa de carboncitos.
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(eyeGeo, coal);
    const a = 0.35 - i * 0.32;
    b.position.set(0, Y[1] + Math.sin(a) * 0.4 - 0.1 + i * 0.0, Math.cos(a) * 0.4);
    b.position.y = Y[1] + 0.22 - i * 0.2;
    b.position.z = Math.sqrt(Math.max(0, 0.4 * 0.4 - (b.position.y - Y[1]) ** 2)) + 0.01;
    b.userData.s = 1.2;
    part(b, 7);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.32;
    const b = new THREE.Mesh(eyeGeo, coal);
    b.position.set(Math.sin(a) * 0.15, -0.1 - Math.cos(a) * 0.03 + 0.03, 0.24 + Math.cos(a) * 0.02);
    b.userData.s = 0.6;
    part(b, 7, head);
  }
  // Brazos de ramitas.
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.36, Y[1] + 0.08, 0);
    arm.rotation.z = s * -1.0;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.62, 5).translate(0, 0.31, 0), twigMat);
    arm.add(stick);
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.18, 4).translate(0, 0.09, 0), twigMat);
    twig.position.y = 0.42;
    twig.rotation.z = s * 0.7;
    arm.add(twig);
    part(arm, 8);
  }
  // Bufanda: un anillo y la punta que cuelga.
  const scarf = new THREE.Group();
  scarf.position.y = Y[2] - 0.25;
  scarf.add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 8, 22).rotateX(Math.PI / 2), scarfMat));
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.04), scarfMat);
  tail.position.set(0.14, -0.17, 0.22);
  tail.rotation.set(0.25, 0, 0.18);
  scarf.add(tail);
  part(scarf, 8);
  // Sombrero de copa con cinta dorada y una lucecita (cuando se termina).
  const hat = new THREE.Group();
  hat.position.set(0, 0.23, 0);
  hat.rotation.z = 0.12;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 20), hatMat);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.3, 20), hatMat);
  crown.position.y = 0.16;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.195, 0.06, 20), goldMat);
  band.position.y = 0.05;
  hat.add(brim, crown, band);
  part(hat, 9, head);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.5, 1.2, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  halo.position.y = 1.5;
  halo.scale.setScalar(2.6);
  g.add(halo);
  // El cartel, en un poste al costado.
  const sign = new THREE.Group();
  sign.position.set(0.95, 0, 0.35);
  sign.rotation.y = -0.35;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07).translate(0, 0.52, 0), twigMat);
  const tex = signTexture();
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshLambertMaterial({ map: tex, emissive: '#2a1a0c', emissiveMap: tex, emissiveIntensity: 0.55 }));
  board.material.userData.noSnow = true;
  board.position.set(0, 1.02, 0.045);
  board.userData.kind = 'snowman';
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.54, 0.05), twigMat);
  back.position.set(0, 1.02, 0.0);
  sign.add(post, back, board);
  g.add(sign);
  colliders.circles.push({ x, z, r: 0.65, ground: true, low: true });
  mound.userData.kind = 'snowman';
  const pickables = [mound, bottom, balls[1], balls[2], board];
  let n = 0;
  let painted = -1;
  let wob = 0;
  const pos = new THREE.Vector3(x, 0, z);
  return {
    pos,
    pickables,
    get n() { return n; },
    set(count, pop = false) {
      n = Math.max(0, count | 0);
      if (pop) wob = 1;
      const shown = Math.min(n, SNOW_GOAL);
      if (shown !== painted) { painted = shown; paintSign(tex, shown); }
    },
    update(dt, t) {
      const k = 1 - Math.exp(-dt * 5);
      const target = n >= 3 ? R[0] : n === 2 ? 0.45 : n === 1 ? 0.31 : 0;
      const bs = bottom.scale.x + (Math.max(target, 0.0001) - bottom.scale.x) * k;
      bottom.scale.setScalar(bs);
      bottom.position.y = bs * 0.9;
      bottom.visible = bs > 0.002;
      mound.scale.y = 0.16 * (1 - Math.min(1, bs / R[0]) * 0.6);
      for (const p of parts) {
        const want = n >= p.from ? 1 : 0;
        p.k += (want - p.k) * k;
        // Al aparecer, un rebotecito.
        const s = p.k * (1 + Math.sin(p.k * Math.PI) * 0.18);
        p.obj.scale.setScalar(Math.max(0.0001, s * p.s));
        p.obj.visible = p.k > 0.01;
      }
      // Cuando le suman nieve, se sacude un poquito.
      wob = Math.max(0, wob - dt * 1.6);
      g.rotation.z = Math.sin(t * 22) * wob * 0.03;
      head.rotation.y = Math.sin(t * 0.5) * 0.12;
      const done = n >= SNOW_GOAL;
      halo.material.opacity += ((done ? 0.35 + 0.1 * Math.sin(t * 2) : 0) - halo.material.opacity) * k;
      halo.visible = halo.material.opacity > 0.01;
    },
  };
}

// ---------- el rincón de la fogata ----------
// En un claro a la izquierda del camino: el aro de piedras con leña (horneado), tres troncos para sentarse (dos con
// mantas escocesas), un tocón con dos tazas de chocolate que humean, y el fuego. El fuego no es una luz de verdad
// (sumar una luz recompila todos los materiales y cuesta en el celular): las llamas son un shader, el resplandor en la
// nieve es un disco aditivo y la luz cálida sobre los troncos, las mantas y las tazas se suma en sus propios
// materiales (`fireLit`), con el mismo titileo. Las chispas suben solas en el shader (sin trabajo en la CPU).
const fireUniforms = { uFire: { value: new THREE.Vector3() }, uFlick: { value: 1 } };
const FIRE_GLSL = `uniform vec3 uFire; uniform float uFlick;`;
// La luz del fuego sobre un material con colores por vértice: cálida, cae con la distancia y mira hacia el fuego.
function fireLit(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    Object.assign(sh.uniforms, fireUniforms);
    sh.vertexShader = `varying vec3 vFirePos; varying vec3 vFireN;\n${sh.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n vFirePos = (modelMatrix * vec4(transformed, 1.0)).xyz; vFireN = normalize(mat3(modelMatrix) * objectNormal);',
    );
    sh.fragmentShader = `${FIRE_GLSL}\nvarying vec3 vFirePos; varying vec3 vFireN;\n${sh.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 toF = uFire - vFirePos;
       float fd = length(toF);
       float facing = clamp(dot(normalize(vFireN), toF / max(fd, 1e-3)), 0.0, 1.0) * 0.75 + 0.25;
       float fall = 1.0 / (1.0 + fd * fd * 0.55);
       totalEmissiveRadiance += diffuseColor.rgb * vec3(1.6, 0.72, 0.28) * fall * facing * uFlick;`,
    );
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `${key ? key() : ''}|fogata`;
  return mat;
}
export function flameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uSeed: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv;
      void main(){
        vUv = uv;
        // Siempre de frente a la cámara, pero parado (no se acuesta si mirás desde arriba).
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
        float sx = length(modelMatrix[0].xyz);
        float sy = length(modelMatrix[1].xyz);
        c.xyz += side * position.x * sx + up * position.y * sy;
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: `uniform float uTime; uniform float uSeed; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 p = vUv;
        float t = uTime * 1.6 + uSeed * 10.0;
        // Ruido que sube: lenguas de fuego que se tuercen, se separan arriba y se cortan.
        float n1 = n(vec2(p.x * 5.0 + uSeed * 3.0, p.y * 4.0 - t * 1.8));
        float n2 = n(vec2(p.x * 11.0 - uSeed * 5.0, p.y * 8.0 - t * 3.1));
        float q = n1 * 0.65 + n2 * 0.35;
        float x = (p.x - 0.5) * 2.0;
        x += (n1 - 0.5) * 0.7 * p.y + sin(p.y * 6.0 - t * 2.0) * 0.08 * p.y;
        float w = mix(0.9, 0.1, pow(p.y, 0.8));
        float body = 1.0 - smoothstep(w * 0.3, w, abs(x));
        body *= smoothstep(0.0, 0.25, q - p.y * 0.72 + 0.42);
        body *= smoothstep(0.0, 0.06, p.y);
        body = clamp(body * (0.7 + q * 0.6), 0.0, 1.0);
        if (body < 0.01) discard;
        // Del corazón blanco amarillento al naranja y al rojo de las puntas.
        float core = smoothstep(0.35, 0.9, body) * (1.0 - smoothstep(0.1, 0.55, p.y));
        vec3 col = mix(vec3(1.1, 0.24, 0.05), vec3(1.5, 0.7, 0.16), smoothstep(0.2, 0.7, body));
        col = mix(col, vec3(1.9, 1.35, 0.7), core);
        gl_FragColor = vec4(col * body * 0.8, body);
      }`,
  });
}
// ---------- la laguna congelada ----------
// Un claro del oeste (ICE_LAKE) se vuelve una laguna de hielo para patinar: hielo con vetas, burbujas atrapadas,
// rajaduras finitas y escarcha en el borde; una orilla de nieve con piedras y totoras; postes de madera con
// guirnaldas de lamparitas y un farolito cada uno; destellos que titilan sobre el hielo y las marcas de los patines
// (calcos que se borran solos). El patinaje en sí está en controls.js (`iceAt`).
function iceTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const R = size / 2;
  const grd = g.createRadialGradient(R, R, R * 0.1, R, R, R);
  grd.addColorStop(0, '#2b5f86');
  grd.addColorStop(0.55, '#4f88ad');
  grd.addColorStop(0.86, '#9cc6df');
  grd.addColorStop(1, '#e8f4fb');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Nubes de escarcha y zonas más hondas.
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = (0.03 + rnd() * 0.12) * size;
    const deep = rnd() < 0.35;
    const gg = g.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, deep ? 'rgba(20,55,90,0.35)' : 'rgba(225,240,250,0.22)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Burbujitas atrapadas.
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = (0.002 + rnd() * 0.006) * size;
    g.fillStyle = `rgba(235,248,255,${0.25 + rnd() * 0.4})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Rajaduras que se ramifican.
  g.lineCap = 'round';
  const crack = (x, y, a, len, w, depth) => {
    g.strokeStyle = `rgba(240,250,255,${0.5 - depth * 0.1})`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      a += (rnd() - 0.5) * 0.7;
      x += Math.cos(a) * len / 8;
      y += Math.sin(a) * len / 8;
      g.lineTo(x, y);
      if (depth < 2 && rnd() < 0.22) {
        const sx = x;
        const sy = y;
        g.stroke();
        crack(sx, sy, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6), len * 0.5, w * 0.6, depth + 1);
        g.strokeStyle = `rgba(240,250,255,${0.5 - depth * 0.1})`;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(sx, sy);
      }
    }
    g.stroke();
  };
  for (let i = 0; i < 9; i++) crack(rnd() * size, rnd() * size, rnd() * 6.28, size * (0.12 + rnd() * 0.18), size * 0.0026, 0);
  // Rayitas de patines viejas, en curvas largas.
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(230,244,252,${0.08 + rnd() * 0.12})`;
    g.lineWidth = size * 0.0015;
    g.beginPath();
    const r = (0.15 + rnd() * 0.3) * size;
    const a0 = rnd() * 6.28;
    g.arc(R + (rnd() - 0.5) * size * 0.3, R + (rnd() - 0.5) * size * 0.3, r, a0, a0 + 0.6 + rnd() * 1.6);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- la cordillera nevada del horizonte ----------
// El último telón: montañas enormes y muy lejanas (a 805-865 m) con las cumbres nevadas, iluminadas por la luna y con un
// reflejo verde de la aurora del lado norte. Van con la cámara (como el cielo), pero tan lejos y con tanta bruma que no
// se nota: las montañas de verdad, que sí se alcanzan, están adelante (mountains.js). Sin niebla de three.
function createFarRange(root, tier, fogColor) {
  const low = tier.grass < 10000;
  const N = low ? 34 : 54;
  const rnd = (() => { let q = 9871; return () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
  const pos = [];
  const aux = [];
  const idx = [];
  const RS = low ? 18 : 28;
  const HS = low ? 7 : 10;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
    const R = (low ? 805 : 1260) + rnd() * 80;
    const cx = Math.sin(a) * R;
    const cz = Math.cos(a) * R;
    // Más altas hacia el norte (detrás del salón, donde está la aurora).
    const north = Math.max(0, -Math.cos(a));
    // Pocas muy altas y muchas bajas (parejas parecían una sierra de papel).
    const H = (24 + rnd() ** 2.4 * 74 + north * 30) * (low ? 2.5 : 3.7);
    const B = H * (0.95 + rnd() * 0.5);
    const seed = rnd() * 100;
    const ridge = 3 + Math.floor(rnd() * 3);
    const at = (ii, jj) => {
      const t = jj / HS;
      const an = (ii / RS) * Math.PI * 2;
      const crest = 1 - Math.abs(Math.sin((an * ridge + seed + 0.5 * Math.sin(an * 2 + t * 2.4)) * 0.5));
      const rad = B * ((1 - t) ** 1.2 + 0.04 * Math.sin(t * 8 + seed + an) * t * (1 - t) * 4) * (0.78 + 0.36 * crest * crest + 0.07 * Math.sin(an * 7 + seed * 2 + t * 4));
      return [cx + Math.cos(an) * rad, -6 + t * (H + 6), cz + Math.sin(an) * rad];
    };
    // Anillos de vértices compartidos (las laderas salen suaves y no como pirámides de papel) y la cumbre.
    const o = pos.length / 3;
    for (let jj = 0; jj < HS; jj++) for (let ii = 0; ii < RS; ii++) { pos.push(...at(ii, jj)); aux.push(H, seed); }
    pos.push(...at(0, HS));
    aux.push(H, seed);
    const vert = (ii, jj) => (jj === HS ? o + HS * RS : o + jj * RS + (ii % RS));
    for (let jj = 0; jj < HS; jj++) {
      for (let ii = 0; ii < RS; ii++) {
        const A = vert(ii, jj); const Bq = vert(ii + 1, jj); const D = vert(ii, jj + 1);
        idx.push(A, D, Bq);
        if (jj < HS - 1) idx.push(Bq, D, vert(ii + 1, jj + 1));
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uFog: { value: fogColor }, uMoon: { value: MOON.clone().normalize() }, uTime, ...DAY_U },
    vertexShader: `attribute vec2 aux; varying vec3 vN; varying vec3 vP; varying vec2 vA;
      void main(){ vN = normal; vP = position; vA = aux; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uFog; uniform vec3 uMoon; uniform float uTime; varying vec3 vN; varying vec3 vP; varying vec2 vA;${DAY_GLSL}
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 n = normalize(vN);
        // Relieve: canaletas y filos que bajan por la ladera.
        float rl = n3(vP * vec3(0.11, 0.035, 0.11) + vA.y) - n3(vP * vec3(0.11, 0.035, 0.11) + vA.y + vec3(0.35, 0.0, 0.2));
        n = normalize(n + vec3(rl, 0.0, -rl * 0.6) * 1.5);
        float H = vA.x;
        float g = n3(vP * 0.08 + vA.y);
        float line = H * 0.4 + (g - 0.5) * H * 0.3 + (n3(vP * 0.024 + vA.y) - 0.5) * H * 0.34;
        float steep = smoothstep(0.15, 0.5, n.y + (n3(vP * vec3(0.3, 0.05, 0.3) + vA.y) - 0.5) * 0.6);
        float snow = smoothstep(line - H * 0.06, line + H * 0.06, vP.y) * mix(steep, 1.0, smoothstep(H * 0.85, H * 0.95, vP.y));
        vec3 rock = mix(vec3(0.09, 0.08, 0.15), vec3(0.16, 0.14, 0.24), g);
        vec3 sn = vec3(0.5, 0.57, 0.78);
        vec3 c = mix(rock, sn, snow);
        float moon = max(dot(n, uMoon), 0.0);
        float fill = max(dot(n, vec3(0.78, 0.28, 0.56)), 0.0);
        c = dayLit(c * (0.14 + 0.24 * uDay + 0.75 * moon + 0.5 * fill * fill));
        // La aurora tiñe de verde las laderas que miran al norte.
        float north = clamp(-n.z, 0.0, 1.0) * smoothstep(0.0, 1.0, -normalize(vP).z);
        c += vec3(0.05, 0.2, 0.14) * north * (0.6 + 0.4 * sin(uTime * 0.2 + vP.x * 0.01)) * (0.4 + snow) * (1.0 - uDay);
        // Destellos de nieve bajo la luna.
        c += vec3(0.5, 0.6, 0.9) * step(0.997, h3(floor(vP * 1.5))) * snow * moon;
        // Bruma de la noche: lejos se aclaran apenas y la base se pierde en la niebla.
        float low = 1.0 - smoothstep(2.0, 150.0, vP.y + (g - 0.5) * 30.0);
        c = mix(c, uFog, 0.46 + 0.52 * low);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'cordillera';
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  mesh.userData.noSnow = true;
  mesh.onBeforeRender = (r, sc, cam) => {
    mesh.position.set(cam.position.x, 0, cam.position.z);
    mesh.updateMatrixWorld();
    mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld);
  };
  root.add(mesh);
  return mesh;
}

function createIceLake(root, colliders, tier, kit, glowTex, reduced) {
  const L = ICE_LAKE;
  const gy = groundY(L.x, L.z, false);
  const g = new THREE.Group();
  g.name = 'laguna-congelada';
  g.position.set(L.x, gy, L.z);
  g.userData.noSnow = true;
  root.add(g);
  const big = tier.grass >= 18000;
  // El hielo.
  const iceMat = tier.ultra
    ? new THREE.MeshStandardMaterial({ map: iceTexture(1024), roughness: 0.07, metalness: 0.0, emissive: '#0b1c30', envMapIntensity: 1.4 })
    : new THREE.MeshPhongMaterial({ map: iceTexture(big ? 1024 : 512), specular: '#39475c', shininess: 90, emissive: '#0a1828' });
  iceMat.userData.noSnow = true;
  const ice = new THREE.Mesh(new THREE.CircleGeometry(L.r, big ? 72 : 48).rotateX(-Math.PI / 2), iceMat);
  ice.position.y = 0.045;
  ice.userData.noSnow = true;
  ice.userData.kind = 'ice';
  g.add(ice);
  // La orilla: un anillo de nieve con lomas, que tapa el borde del hielo.
  {
    const ring = new THREE.RingGeometry(L.r - 0.35, L.r + 1.6, big ? 96 : 64, 3).rotateX(-Math.PI / 2);
    const p = ring.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = Math.hypot(v.x, v.z);
      const k = (d - (L.r - 0.35)) / 1.95;
      const a = Math.atan2(v.z, v.x);
      const h = Math.sin(Math.PI * Math.min(1, k * 1.25)) * (0.18 + 0.1 * Math.sin(a * 5) + 0.06 * Math.sin(a * 13 + 1));
      p.setY(i, Math.max(0, h) + 0.02);
    }
    ring.computeVertexNormals();
    const snowM = tier.ultra
      ? new THREE.MeshStandardMaterial({ color: '#f2f6fc', roughness: 0.85, emissive: '#1a2234' })
      : new THREE.MeshLambertMaterial({ color: '#f2f6fc', emissive: '#1a2234' });
    snowM.userData.noSnow = true;
    const bank = new THREE.Mesh(ring, snowM);
    g.add(bank);
    // Piedras con nieve y totoras saliendo de la orilla.
    const nS = big ? 26 : 16;
    const stones = new THREE.InstancedMesh(rockGeometry(rand(611), 0.66, 2), mossRock(), nS);
    stones.userData.seen = {};
    const o = new THREE.Object3D();
    for (let i = 0; i < nS; i++) {
      const a = (i / nS) * Math.PI * 2 + Math.sin(i * 7.1) * 0.12;
      const r = L.r + 0.35 + ((i * 37) % 10) / 10 * 0.8;
      const s = 0.42 + ((i * 13) % 7) * 0.085;
      o.position.set(Math.cos(a) * r, 0.06, Math.sin(a) * r);
      o.rotation.set(Math.sin(i * 3.1) * 0.18, i * 2.4, Math.cos(i * 1.7) * 0.18);
      o.scale.set(s * 1.25, s * (0.85 + ((i * 5) % 4) * 0.1), s);
      o.updateMatrix();
      stones.setMatrixAt(i, o.matrix);
    }
    g.add(stones);
    const reedMat = new THREE.MeshLambertMaterial({ color: '#6b5a3a' });
    const headMat = new THREE.MeshLambertMaterial({ color: '#4a2e1c' });
    reedMat.userData.noSnow = headMat.userData.noSnow = true;
    const nR = big ? 46 : 26;
    const reeds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.018, 1, 4).translate(0, 0.5, 0), reedMat, nR);
    const heads = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.14, 2, 6), headMat, nR);
    for (let i = 0; i < nR; i++) {
      const cl = Math.floor(i / 6);
      const a = cl * 1.37 + (i % 6) * 0.04;
      const r = L.r + 0.2 + (i % 3) * 0.15;
      const h = 0.7 + ((i * 7) % 5) * 0.12;
      o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      o.rotation.set(Math.sin(i * 3.3) * 0.15, 0, Math.cos(i * 2.1) * 0.15);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      reeds.setMatrixAt(i, o.matrix);
      const top = new THREE.Vector3(0, h * 0.82, 0).applyEuler(o.rotation).add(o.position);
      o.position.copy(top);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      heads.setMatrixAt(i, o.matrix);
    }
    g.add(reeds, heads);
  }
  // Postes con guirnaldas de lamparitas y un farolito arriba.
  const posts = [];
  const nP = 8;
  const postR = L.r + 1.15;
  const lightPts = [];
  const wire = [];
  for (let i = 0; i < nP; i++) {
    const a = (i / nP) * Math.PI * 2 + 0.2;
    posts.push([Math.cos(a) * postR, Math.sin(a) * postR]);
  }
  const postMat = new THREE.MeshLambertMaterial({ color: '#5a3a24' });
  postMat.userData.noSnow = true;
  const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.3, 6).translate(0, 1.15, 0);
  const pm = new THREE.InstancedMesh(postGeo, postMat, nP);
  const o = new THREE.Object3D();
  posts.forEach(([px, pz], i) => {
    o.position.set(px, 0, pz);
    o.updateMatrix();
    pm.setMatrixAt(i, o.matrix);
    colliders.circles.push({ x: L.x + px, z: L.z + pz, r: 0.15 });
    gardenLamp(L.x + px, 2.2, L.z + pz, 0.5, 8);
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 1.5, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
    lamp.position.set(px, 2.38, pz);
    lamp.scale.setScalar(1.1);
    g.add(lamp);
    const [qx, qz] = posts[(i + 1) % nP];
    stringBetween([px, 2.2, pz], [qx, 2.2, qz], 0.42, 0.3, lightPts, wire);
  });
  g.add(pm);
  if (kit?.wreath) {
    const wm = new THREE.InstancedMesh(kit.wreath, kitMaterial(tier, { roughness: 0.9 }), nP);
    posts.forEach(([px, pz], i) => {
      o.position.set(px * 0.985, 1.75, pz * 0.985);
      o.rotation.set(0, Math.atan2(-px, -pz), 0);
      o.scale.setScalar(0.42);
      o.updateMatrix();
      wm.setMatrixAt(i, o.matrix);
    });
    wm.userData.noSnow = true;
    g.add(wm);
  }
  const bl = bulbs(lightPts.map((q) => [q[0] + L.x, q[1] + gy, q[2] + L.z]), (i) => (i % 2 ? WARM : BULB_COLORS[(i >> 1) % BULB_COLORS.length]), 0.045, 0.8);
  root.add(bl);
  const wm2 = new THREE.LineBasicMaterial({ color: '#1a2a1e' });
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), wm2));
  // Un tronco con manta para sentarse a mirar (o a ponerse los patines).
  if (kit?.log_seat) {
    const a = Math.PI * 0.62;
    const lx = Math.cos(a) * (L.r + 2.4);
    const lz = Math.sin(a) * (L.r + 2.4);
    const log = new THREE.Mesh(kit.log_seat, kitMaterial(tier, { roughness: 0.95 }));
    log.position.set(lx, 0, lz);
    log.rotation.y = -a + Math.PI / 2;
    g.add(log);
    if (kit.blanket) {
      const b = new THREE.Mesh(kit.blanket, kitMaterial(tier, { roughness: 1, side: THREE.DoubleSide }));
      b.position.set(lx, 0, lz);
      b.rotation.y = log.rotation.y;
      g.add(b);
    }
    colliders.circles.push({ x: L.x + lx, z: L.z + lz, r: 0.5 });
  }
  // Destellos que titilan sobre el hielo (cambian con la mirada, como escarcha).
  if (!reduced) {
    const n = big ? 220 : 120;
    const pos = new Float32Array(n * 3);
    const sd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (L.r - 0.4);
      pos.set([Math.cos(a) * r, 0.06, Math.sin(a) * r], i * 3);
      sd[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    const glint = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uTime, uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform float uPx; attribute float aSeed; varying float vA;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 toCam = normalize(cameraPosition - w.xyz);
          float tw = sin(uTime * (1.5 + aSeed * 2.5) + aSeed * 40.0 + dot(toCam.xz, vec2(9.0, 7.0)));
          vA = smoothstep(0.75, 1.0, tw);
          vec4 mv = viewMatrix * w;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uPx * 60.0 / max(-mv.z, 1.0), 1.0, 5.0 * uPx);
        }`,
      fragmentShader: `varying float vA;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float a = (max(0.0, 1.0 - abs(q.x) * 9.0) * max(0.0, 1.0 - abs(q.y) * 2.2) + max(0.0, 1.0 - abs(q.y) * 9.0) * max(0.0, 1.0 - abs(q.x) * 2.2)) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(1.6, 1.8, 2.2) * a, a);
        }`,
    }));
    glint.frustumCulled = false;
    glint.userData.noSnow = true;
    g.add(glint);
  }
  // Marcas de los patines: rayitas claras que se borran solas.
  const NM = big ? 240 : 140;
  const mc = document.createElement('canvas');
  mc.width = 64;
  mc.height = 8;
  const mg = mc.getContext('2d');
  const lg = mg.createLinearGradient(0, 0, 0, 8);
  lg.addColorStop(0, 'rgba(255,255,255,0)');
  lg.addColorStop(0.5, 'rgba(255,255,255,1)');
  lg.addColorStop(1, 'rgba(255,255,255,0)');
  mg.fillStyle = lg;
  mg.fillRect(0, 0, 64, 8);
  const markTex = new THREE.CanvasTexture(mc);
  const markGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const born = new THREE.InstancedBufferAttribute(new Float32Array(NM).fill(-1e5), 1);
  born.setUsage(THREE.DynamicDrawUsage);
  markGeo.setAttribute('aBorn', born);
  const markMat = new THREE.MeshBasicMaterial({ map: markTex, color: '#e8f4ff', transparent: true, depthWrite: false, opacity: 0.55, fog: true });
  markMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = `uniform float uTime; attribute float aBorn; varying float vAge;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAge = uTime - aBorn;');
    sh.fragmentShader = `varying float vAge;\n${sh.fragmentShader}`.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= smoothstep(0.0, 0.15, vAge) * (1.0 - smoothstep(40.0, 70.0, vAge));');
  };
  markMat.customProgramCacheKey = () => 'skate-marks';
  const marks = new THREE.InstancedMesh(markGeo, markMat, NM);
  marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  o.position.set(0, -50, 0);
  o.scale.setScalar(0.001);
  o.rotation.set(0, 0, 0);
  o.updateMatrix();
  for (let i = 0; i < NM; i++) marks.setMatrixAt(i, o.matrix);
  marks.frustumCulled = false;
  marks.position.set(L.x, gy + 0.052, L.z);
  marks.renderOrder = 2;
  marks.userData.noSnow = true;
  root.add(marks);
  let mNext = 0;
  return {
    center: new THREE.Vector3(L.x, gy, L.z),
    r: L.r,
    // Una rayita de patín de `len` metros que termina en (x, z), en la dirección `heading`.
    mark(x, z, heading, len = 0.45, w = 0.05) {
      const i = (mNext = (mNext + 1) % NM);
      o.position.set(x - L.x - Math.sin(heading) * len / 2, (i % 7) * 0.0004, z - L.z - Math.cos(heading) * len / 2);
      o.rotation.set(0, heading + Math.PI / 2, 0);
      o.scale.set(len, 1, w);
      o.updateMatrix();
      marks.setMatrixAt(i, o.matrix);
      marks.instanceMatrix.needsUpdate = true;
      born.array[i] = uTime.value;
      born.needsUpdate = true;
    },
  };
}

function createFireplace(root, colliders, tier, kit, glowTex, reduced) {
  let mugMat = null; // el mismo material para las tazas del tocón y la que tenés en la mano (no compila otro)
  const handSteam = [];
  if (!kit?.fire_ring) return null;
  const [cx, cz] = findClear(colliders, -10.5, 10.5, 2.6);
  fireUniforms.uFire.value.set(cx, 0.55, cz);
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.userData.noSnow = true;
  root.add(g);
  const mat = fireLit(kitMaterial(tier, { roughness: 0.9 }));
  const ring = new THREE.Mesh(kit.fire_ring, mat);
  g.add(ring);
  colliders.circles.push({ x: cx, z: cz, r: 0.85, ground: true, low: true });
  gardenLamp(cx, 0.7, cz, 2.4, 9);
  // Troncos alrededor, dejando abierto el lado que mira al camino (+x).
  const seats = [];
  const R = 1.8;
  const angs = [-Math.PI / 2, -Math.PI / 2 - 1.15, -Math.PI / 2 + 1.15]; // oeste, suroeste, noroeste (desde el fuego)
  angs.forEach((a, i) => {
    if (!kit.log_seat) return;
    const lx = cx + Math.sin(a) * R;
    const lz = cz + Math.cos(a) * R;
    const log = new THREE.Mesh(kit.log_seat, mat);
    log.position.set(lx, 0, lz);
    log.rotation.y = a;
    root.add(log);
    if (kit.blanket && i < 2) {
      const bl = new THREE.Mesh(kit.blanket, fireLit(kitMaterial(tier, { roughness: 1, side: THREE.DoubleSide })));
      bl.position.copy(log.position);
      bl.rotation.y = a;
      bl.position.x += Math.cos(a) * (i ? 0.28 : -0.25);
      bl.position.z -= Math.sin(a) * (i ? 0.28 : -0.25);
      root.add(bl);
    }
    const ax = Math.cos(a);
    const az = -Math.sin(a);
    for (const s of [-0.45, 0.45]) colliders.circles.push({ x: lx + ax * s, z: lz + az * s, r: 0.3, ground: true, low: true });
    // Dos lugares para sentarse por tronco, mirando al fuego.
    // (Un poco hacia el fuego desde el eje del tronco: así la cadera queda sobre el borde de adelante.)
    for (const s of [-0.38, 0.38]) {
      const seat = new THREE.Vector3(lx + ax * s - Math.sin(a) * 0.16, 0, lz + az * s - Math.cos(a) * 0.16);
      seats.push({ seat, heading: Math.atan2(cx - seat.x, cz - seat.z), fire: true });
    }
  });
  // El tocón con las tazas, en el hueco entre dos troncos.
  const steamAt = [];
  if (kit.stump) {
    const a = -Math.PI / 2 + 2.1;
    const sx = cx + Math.sin(a) * 1.95;
    const sz = cz + Math.cos(a) * 1.95;
    const st = new THREE.Mesh(kit.stump, mat);
    st.position.set(sx, 0, sz);
    st.rotation.y = a;
    root.add(st);
    colliders.circles.push({ x: sx, z: sz, r: 0.34, ground: true, low: true });
    if (kit.mug) {
      mugMat = mugMat || fireLit(kitMaterial(tier, tier.ultra ? { roughness: 0.35 } : {}));
      for (const [ox, oz, ry] of [[0.09, 0.05, 0.6], [-0.1, -0.04, 2.6]]) {
        const m = new THREE.Mesh(kit.mug, mugMat);
        const c = Math.cos(a), s = Math.sin(a);
        m.position.set(sx + ox * c + oz * s, 0.42, sz - ox * s + oz * c);
        m.rotation.y = ry;
        m.scale.setScalar(1.15);
        root.add(m);
        steamAt.push(m.position.clone().setY(0.55));
      }
    }
  }
  // Las llamas: tres capas que se mueven distinto.
  const flames = [];
  [[0, 0.8, 1.1, 0], [0.12, 0.55, 0.8, 0.37], [-0.1, 0.5, 0.72, 0.71]].forEach(([ox, w, h, seed]) => {
    const fm = flameMaterial();
    fm.uniforms.uSeed.value = seed;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), fm);
    q.position.set(ox, 0.1, ox * 0.5);
    q.scale.set(w, h, 1);
    q.frustumCulled = false;
    q.renderOrder = 5;
    q.userData.noSnow = true;
    g.add(q);
    flames.push(q);
  });
  // Resplandor cálido en la nieve (un disco aditivo con degradé) y halo sobre el fuego.
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(0.9, 0.42, 0.14), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-Math.PI / 2), glowMat);
  pool.position.y = 0.04;
  pool.renderOrder = 2;
  g.add(pool);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.2, 0.55, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.position.y = 0.75;
  halo.scale.setScalar(3.2);
  g.add(halo);
  // Chispas y vapor de las tazas: puntos que suben en el shader, cada uno con su semilla (sin CPU).
  const N = reduced ? 0 : tier.grass >= 18000 ? 70 : 40;
  const puffs = reduced ? 0 : 14 * steamAt.length;
  let sparks = null;
  if (N + puffs) {
    const pos = new Float32Array((N + puffs) * 3);
    const seed = new Float32Array(N + puffs);
    const kind = new Float32Array(N + puffs);
    for (let i = 0; i < N + puffs; i++) {
      seed[i] = Math.random();
      if (i < N) pos.set([cx, 0.3, cz], i * 3);
      else { const p = steamAt[(i - N) % steamAt.length]; pos.set([p.x, p.y, p.z], i * 3); kind[i] = 1; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    const sm = new THREE.ShaderMaterial({
      uniforms: { uTime, uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform float uPx; attribute float aSeed; attribute float aKind; varying float vA; varying float vK;
        void main(){
          float life = mix(2.2, 3.4, aKind);
          float age = fract(uTime / life + aSeed);
          vec3 p = position;
          if (aKind < 0.5) {
            // Chispa: sube rápido, se tuerce y se apaga.
            p.y += age * (1.6 + aSeed * 1.6);
            p.x += sin(age * 7.0 + aSeed * 40.0) * 0.25 * age + (aSeed - 0.5) * 0.3;
            p.z += cos(age * 6.0 + aSeed * 30.0) * 0.25 * age;
            vA = (1.0 - age) * (0.6 + 0.4 * sin(uTime * 30.0 + aSeed * 90.0));
          } else {
            // Vapor de la taza: sube lento y se abre.
            p.y += age * 0.45;
            p.x += sin(age * 4.0 + aSeed * 20.0) * 0.05 * (0.3 + age);
            p.z += cos(age * 3.0 + aSeed * 17.0) * 0.05 * (0.3 + age);
            vA = smoothstep(0.0, 0.15, age) * (1.0 - age) * 0.35;
          }
          vK = aKind;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = aKind < 0.5 ? 0.045 : 0.07 + age * 0.12;
          gl_PointSize = clamp(sz * uPx * 900.0 / max(-mv.z, 0.5), 1.0, 40.0 * uPx);
        }`,
      fragmentShader: `varying float vA; varying float vK;
        void main(){
          float r = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(vK > 0.5 ? 0.0 : 0.1, 0.5, r)) * vA;
          if (a < 0.01) discard;
          vec3 c = vK > 0.5 ? vec3(0.9, 0.85, 0.82) : vec3(2.2, 1.0, 0.3);
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    sparks = new THREE.Points(geo, sm);
    sparks.frustumCulled = false;
    sparks.renderOrder = 6;
    sparks.userData.noSnow = true;
    root.add(sparks);
  }
  const center = new THREE.Vector3(cx, 0, cz);
  return {
    center,
    seats,
    // Una taza de chocolate para tener en la mano (con su vapor). El grupo tiene el centro de la taza en el origen.
    makeMug() {
      if (!kit.mug) return null;
      mugMat = mugMat || fireLit(kitMaterial(tier, tier.ultra ? { roughness: 0.35 } : {}));
      const g = new THREE.Group();
      g.name = 'taza-en-la-mano';
      const m = new THREE.Mesh(kit.mug, mugMat);
      m.scale.setScalar(1.15);
      m.position.y = -0.064;
      m.rotation.y = Math.PI * 0.85; // el asa hacia la palma
      g.add(m);
      if (!reduced) {
        for (let i = 0; i < 2; i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(0.55, 0.5, 0.48), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
          sp.userData = { ph: i * 0.5, noSnow: true };
          g.add(sp);
          handSteam.push(sp);
        }
      }
      g.userData.dispose = () => {
        for (const sp of g.children.filter((c) => c.isSprite)) {
          sp.material.dispose();
          handSteam.splice(handSteam.indexOf(sp), 1);
        }
      };
      return g;
    },
    nearestSeat(p, max = 1.3) {
      let best = null;
      let bd = max;
      for (const s of seats) {
        const d = Math.hypot(s.seat.x - p.x, s.seat.z - p.z);
        if (d < bd) { bd = d; best = s; }
      }
      return best;
    },
    update(dt, t) {
      // Titileo: dos senos y un poco de azar, igual para la luz, el resplandor y el halo.
      const f = 0.82 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1.3) + 0.05 * (Math.random() - 0.5);
      fireUniforms.uFlick.value = f;
      glowMat.opacity = 0.5 * f;
      halo.material.opacity = 0.32 * f;
      halo.scale.setScalar(2.1 + f * 0.4);
      // El vapor de la taza en la mano: dos bocanadas que suben, se agrandan y se apagan.
      for (const sp of handSteam) {
        const u = (t * 0.45 + sp.userData.ph) % 1;
        sp.position.set(Math.sin(t * 1.3 + sp.userData.ph * 6) * 0.02, 0.09 + u * 0.22, 0);
        sp.scale.setScalar(0.06 + u * 0.12);
        sp.material.opacity = 0.35 * Math.sin(u * Math.PI);
      }
    },
  };
}

export function createNavidad(scene, { kit, tier, colliders, ground, pixelRatio = 1, reduced = false }) {
  const root = new THREE.Group();
  root.name = 'navidad';
  root.userData.noSnow = true;
  // Las montañas y lomas de verdad (antes que el pueblito: sus casas les dejan lugar).
  setTerrainOn(true);
  colliders.terrainAt = terrainHeight;
  setTerrainY(terrainHeight); // y se camina por las laderas
  ground.add(root); // con el suelo del jardín: en los pisos del cielo se esconde
  const inHall = new THREE.Group(); // lo que va pegado al salón (sigue visible arriba)
  inHall.userData.noSnow = true;
  scene.add(inHall);
  const animated = [];
  const pickables = [];
  const snow = reduced ? null : createSnowfall(scene, tier, pixelRatio);
  const glowTex = glowTexture();
  const prints = createPrints(root, tier);
  const lightPts = [];
  const lightCol = [];
  const wire = [];

  // Arma un árbol (agujas, guirnalda, adornos, luces y estrella) dentro de `tree`. `boost` agranda adornos, luces y
  // halo para el arbolito del salón (que es el mismo árbol a escala chica: no suma memoria).
  const needleMat = kit?.tree ? kitMaterial(tier, { roughness: 0.9, emissive: '#0b1a10' }) : null;
  if (needleMat) {
    // Las agujas casi no reciben la luz naranja de los faroles de la plazoleta (de frente quedaban beige):
    // se baja la luz directa y se suma un verde propio tenue, como si las luces del árbol lo iluminaran.
    needleMat.onBeforeCompile = (sh) => {
      sh.vertexShader = `varying vec3 vNdP;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNdP = position;');
      sh.fragmentShader = `varying vec3 vNdP;\nfloat ndH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ndN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ndH(i), ndH(i + vec2(1.0, 0.0)), f.x), mix(ndH(i + vec2(0.0, 1.0)), ndH(i + vec2(1.0, 1.0)), f.x), f.y); }\n${sh.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // Las ramas, debajo de los ramitos: agujas finas que caen hacia afuera y nieve en terrones, no lisa.
          float ndR = length(vNdP.xz);
          float ndA = atan(vNdP.z, vNdP.x + 1e-4) * 26.0;
          float ndF = ndN(vec2(ndA * 2.6, ndR * 3.2 + vNdP.y * 2.4)) * 0.6 + ndN(vec2(ndA * 6.5, ndR * 7.0 - vNdP.y * 5.0)) * 0.4;
          float ndW = min(diffuseColor.r, diffuseColor.b);
          vec3 ndG = vec3(0.018, 0.075, 0.036) * (0.45 + 1.5 * ndF);
          float ndK = smoothstep(0.1, 0.5, ndW) * smoothstep(0.42, 0.66, ndN(vNdP.xz * 5.5 + vNdP.y * 3.0) * 0.55 + ndF * 0.45 + ndW * 0.16);
          if (diffuseColor.g > diffuseColor.r * 0.98) diffuseColor.rgb = mix(ndG, vec3(0.8, 0.86, 0.98) * (0.55 + 0.55 * ndF), ndK);
        }`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= 0.5;');
    };
    needleMat.customProgramCacheKey = () => 'navidad-agujas-2';
    peek(needleMat); // la cámara pasa entre las ramas al dar la vuelta a la plazoleta
  }
  let ornGeo = null;
  let ornMat = null;
  let garlandMat = null;
  function addTree(tree, boost = 1) {
    tree.add(new THREE.Mesh(kit.tree, needleMat));
    // Agujas de verdad sobre las ramas (menos y más grandes en el arbolito del salón, que se ve chiquito).
    const rich = tier.ultra ? 8500 : tier.grass >= 18000 ? 6200 : tier.bloom ? 3600 : 2600;
    tree.add(boost > 1 ? pineSprigs(kit.tree, Math.round(rich * 0.22), 1.1) : pineSprigs(kit.tree, rich, rich > 5000 ? 0.7 : 0.86));
    const ex = kit.tree.userData.extra;
    if (kit.tree_garland) {
      garlandMat ||= peek(kitMaterial(tier, tier.ultra ? { color: '#f2c460', metalness: 0.85, roughness: 0.32, emissive: '#3a2600' } : { color: '#f2c460', emissive: '#4a3000' }));
      if (!garlandMat.userData.tinsel) {
        // Oropel: flecos finos que brillan según de dónde se los mire.
        garlandMat.userData.tinsel = true;
        const prev = garlandMat.onBeforeCompile;
        garlandMat.onBeforeCompile = (sh, r) => {
          prev.call(garlandMat, sh, r);
          sh.uniforms.uTime = uTime;
          sh.vertexShader = `varying vec3 vTsP;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTsP = position;');
          sh.fragmentShader = `uniform float uTime; varying vec3 vTsP;\nfloat tsH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n${sh.fragmentShader}`
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            {
              vec3 tsC = floor(vTsP * vec3(46.0, 70.0, 46.0));
              float tsR = tsH(tsC);
              float tsV = pow(0.5 + 0.5 * sin(tsR * 40.0 + dot(cameraPosition, vec3(1.1, 0.8, 1.3)) * 1.7 + uTime * 0.5), 14.0);
              diffuseColor.rgb *= 0.35 + 1.0 * tsR;
              totalEmissiveRadiance = totalEmissiveRadiance * (0.3 + tsR) + vec3(1.5, 1.0, 0.35) * tsV * (1.0 - smoothstep(9.0, 30.0, distance(cameraPosition, vTsP)));
            }`);
        };
        const key = garlandMat.customProgramCacheKey;
        garlandMat.customProgramCacheKey = () => `${key.call(garlandMat)}|oropel`;
      }
      tree.add(new THREE.Mesh(kit.tree_garland, garlandMat));
    }
    // Adornos: esferas brillantes de cinco colores.
    if (ex.ornaments?.length) {
      const pal = ['#c8102e', '#e8b545', '#dfe6f0', '#2b5fa8', '#d8587a'].map((c) => new THREE.Color(c));
      if (!ornMat) {
        ornMat = tier.ultra
          ? new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.2, emissive: '#221008' })
          : new THREE.MeshPhongMaterial({ color: '#ffffff', emissive: '#1c0c05', specular: '#a89a88', shininess: 90 });
        if (!tier.ultra) {
          // Vidrio soplado sin mapa de reflejos: el cielo arriba, la nieve y las luces cálidas abajo, más fuerte en el borde.
          ornMat.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            {
              vec3 orN = normalize(normal);
              vec3 orV = normalize(vViewPosition);
              float orU = clamp((vec4(reflect(-orV, orN), 0.0) * viewMatrix).y, -1.0, 1.0);
              float orF = 1.0 - clamp(dot(orN, orV), 0.0, 1.0);
              vec3 orE = mix(vec3(0.62, 0.36, 0.2), vec3(0.16, 0.24, 0.5), smoothstep(-0.25, 0.3, orU)) + vec3(0.9, 0.75, 0.55) * exp(-orU * orU * 60.0) * 0.5;
              totalEmissiveRadiance += orE * (diffuseColor.rgb * 0.7 + 0.12) * (0.35 + 1.1 * orF * orF);
            }`);
          };
          ornMat.customProgramCacheKey = () => 'bolas-vidrio-1';
        }
        ornMat.userData.noSnow = true;
        peek(ornMat);
        ornGeo = new THREE.SphereGeometry(1, tier.ultra ? 18 : tier.grass >= 18000 ? 14 : 12, tier.ultra ? 12 : tier.grass >= 18000 ? 10 : 9);
      }
      const orn = new THREE.InstancedMesh(ornGeo, ornMat, ex.ornaments.length);
      const m = new THREE.Matrix4();
      ex.ornaments.forEach(([x, y, z, c, s], i) => {
        const k = s * (1 + (boost - 1) * 0.8);
        const f = 1 + 0.13 / Math.max(0.4, Math.hypot(x, z)); // un poco afuera de los ramitos
        m.makeScale(k, k, k).setPosition(x * f, y, z * f);
        orn.setMatrixAt(i, m);
        orn.setColorAt(i, pal[c]);
      });
      orn.userData.noSnow = true;
      tree.add(orn);
    }
    if (ex.lights?.length) {
      const lit = ex.lights.map(([x, y, z, ...rest]) => { const f = 1 + 0.12 / Math.max(0.4, Math.hypot(x, z)); return [x * f, y, z * f, ...rest]; });
      tree.add(bulbs(lit, (i) => (i % 3 === 0 ? WARM : BULB_COLORS[i % BULB_COLORS.length]), 0.055 * boost, 1.2));
    }
    // La estrella: dorada, brilla con el bloom y gira despacito.
    if (kit.tree_star) {
      const star = new THREE.Mesh(kit.tree_star, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 0.9), vertexColors: true }));
      star.position.set(...ex.star);
      star.scale.setScalar(boost > 1 ? 1.6 : 1);
      star.userData.noSnow = true;
      tree.add(star);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.6, 1.2, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }));
      halo.scale.setScalar(3.4 * (boost > 1 ? 1.8 : 1));
      halo.position.set(...ex.star);
      tree.add(halo);
      const ph = Math.random() * 6;
      animated.push((t) => { star.rotation.y = t * 0.35 + ph; halo.material.opacity = 0.75 + 0.2 * Math.sin(t * 2.1 + ph); });
    }
    return ex;
  }

  let ornaments = null; // los medallones con las fotos de las huellitas
  if (kit?.tree) {
    // ---------- el árbol de la plazoleta ----------
    const tree = new THREE.Group();
    tree.position.set(PLAZA.x, 0, PLAZA.z);
    tree.rotation.y = 0.4;
    root.add(tree);
    const treeEx = addTree(tree);
    if (treeEx.ornaments?.length) {
      ornaments = createOrnaments({
        parent: root, tree, points: treeEx.ornaments, kit, max: tier.ultra ? 18 : tier.grass >= 18000 ? 14 : 8,
        bowMat: peek(kitMaterial(tier, { roughness: 0.65, side: THREE.DoubleSide })),
      });
    }
    // Un charco de luz cálida sobre la nieve alrededor del árbol (las lucecitas no son luces de verdad).
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(5.4, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(0.55, 0.32, 0.16), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true }),
    );
    pool.position.set(PLAZA.x, 0.05, PLAZA.z);
    pool.renderOrder = 2;
    root.add(pool);
    colliders.circles.push({ x: PLAZA.x, z: PLAZA.z, r: 3.05, cam: 4.3, ground: true });
    gardenLamp(PLAZA.x, 3, PLAZA.z, 2.6, 15);
    // Regalos debajo del árbol.
    if (kit.gift_box && kit.gift_ribbon) {
      const N = 18;
      const boxM = new THREE.InstancedMesh(kit.gift_box, kitMaterial(tier, { roughness: 0.7 }), N);
      const ribM = new THREE.InstancedMesh(kit.gift_ribbon, kitMaterial(tier, tier.ultra ? { roughness: 0.35, metalness: 0.2 } : {}), N);
      const boxC = ['#c2182e', '#2d6a3e', '#f2efe8', '#2b5fa8', '#e8b545', '#7a2a6a', '#d8587a'].map((c) => new THREE.Color(c));
      const ribC = ['#f3d27a', '#c2182e', '#f2efe8', '#e8b545'].map((c) => new THREE.Color(c));
      const o = new THREE.Object3D();
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + rnd() * 0.3;
        const rad = 2.45 + rnd() * 0.5;
        const s = 0.32 + rnd() * 0.34;
        o.position.set(PLAZA.x + Math.sin(a) * rad, 0.02, PLAZA.z + Math.cos(a) * rad);
        o.rotation.set(0, rnd() * Math.PI, 0);
        o.scale.set(s * (0.8 + rnd() * 0.5), s * (0.7 + rnd() * 0.6), s * (0.8 + rnd() * 0.4));
        o.updateMatrix();
        boxM.setMatrixAt(i, o.matrix);
        ribM.setMatrixAt(i, o.matrix);
        boxM.setColorAt(i, boxC[i % boxC.length]);
        ribM.setColorAt(i, ribC[(i * 3 + 1) % ribC.length]);
      }
      boxM.userData.noSnow = true;
      ribM.userData.noSnow = true;
      root.add(boxM, ribM);
    }
  }

  // ---------- arbolito del salón ----------
  // El mismo árbol a escala (2,7 m), al lado de la ofrenda; busca un lugar libre de choques (faroles, sillones,
  // vitrinas, el muro). Va en `inHall`: se ve en todos los pisos.
  if (kit?.tree) {
    const S = 0.22;
    const R = 3.3 * S + 0.35;
    const free = (x, z) => {
      if (Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) > ROOM_R - R - 0.8) return false;
      for (const c of colliders.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + R + 0.3) return false;
      for (const [x1, z1, x2, z2] of colliders.segments) {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)) < R + 0.4) return false;
      }
      return true;
    };
    let spot = null;
    for (let k = 0; k < 60 && !spot; k++) {
      const a = k * 2.39996;
      const d = Math.sqrt(k) * 0.45;
      const x = HALL_CENTER.x + 8.6 + Math.cos(a) * d;
      const z = HALL_CENTER.z + 5 + Math.sin(a) * d;
      if (free(x, z)) spot = [x, z];
    }
    if (spot) {
      const t = new THREE.Group();
      t.position.set(spot[0], 0.16, spot[1]); // el piso del salón está a 0,16
      t.rotation.y = 1.1;
      t.scale.setScalar(S);
      addTree(t, 2.2);
      inHall.add(t);
      colliders.circles.push({ x: spot[0], z: spot[1], r: 3.3 * S + 0.05 });
      // Unos regalitos al pie.
      if (kit.gift_box && kit.gift_ribbon) {
        const N = 6;
        const boxM = new THREE.InstancedMesh(kit.gift_box, kitMaterial(tier, { roughness: 0.7 }), N);
        const ribM = new THREE.InstancedMesh(kit.gift_ribbon, kitMaterial(tier, {}), N);
        const boxC = ['#c2182e', '#f2efe8', '#2d6a3e', '#e8b545', '#2b5fa8', '#d8587a'].map((c) => new THREE.Color(c));
        const ribC = ['#f3d27a', '#c2182e', '#f2efe8'].map((c) => new THREE.Color(c));
        const o = new THREE.Object3D();
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 + 0.4;
          const rad = 0.78 + (i % 2) * 0.12;
          const sz = 0.2 + ((i * 37) % 10) / 70;
          o.position.set(spot[0] + Math.sin(a) * rad, 0.17, spot[1] + Math.cos(a) * rad);
          o.rotation.set(0, a * 1.7, 0);
          o.scale.set(sz, sz * (0.8 + (i % 3) * 0.2), sz);
          o.updateMatrix();
          boxM.setMatrixAt(i, o.matrix);
          ribM.setMatrixAt(i, o.matrix);
          boxM.setColorAt(i, boxC[i]);
          ribM.setColorAt(i, ribC[i % ribC.length]);
        }
        inHall.add(boxM, ribM);
      }
    }
  }

  // ---------- renos y trineo ----------
  const reindeer = [];
  let ride = null;
  let rideUp = null; // el trineo del piso 99
  let penguins = null; // la colonia de pingüinos del piso 99
  const upSnow = []; // los muñecos de nieve del piso 99 (choques que se prenden sólo ahí)
  if (kit?.reindeer_body && kit.reindeer_head) {
    const bodyMat = kitMaterial(tier, { roughness: 0.95, emissive: '#1c1008' });
    const headMat = kitMaterial(tier, { roughness: 0.85, emissive: '#1c1008' });
    const pivot = new THREE.Vector3(0, 1.28, 0.48);
    const spots = [];
    const [sx, sz] = findClear(colliders, -8.6, 16.5, 2.2);
    spots.push([sx, sz, 2.2]);
    const deerHips = kit.reindeer_trunk?.userData.extra?.hips || { f: [0.15, 0.96, 0.38], b: [0.135, 1.0, -0.44] };
    const jointed = !!(kit.reindeer_trunk && kit.reindeer_leg_f && kit.reindeer_leg_b);
    // Los que están de pie se mueven enteros (deer.js); los echados sólo respiran y giran la cabeza.
    const standing = (x, z, heading) => {
      const rig = createDeer({ kit, mat: bodyMat, hips: deerHips, pivot });
      rig.g.position.set(x, 0, z);
      rig.g.rotation.y = heading;
      root.add(rig.g);
      const d = { g: rig.g, rig, rest: false, t: Math.random() * 10, graze: 0, look: 0, shake: 0, idx: reindeer.length };
      rig.hit.userData.kind = 'reindeer';
      rig.hit.userData.reindeer = d;
      pickables.push(rig.hit);
      reindeer.push(d);
      return d;
    };
    const place = (x, z, heading, rest) => {
      if (!rest && jointed) { colliders.circles.push({ x, z, r: 0.62, ground: true, low: true }); return standing(x, z, heading); }
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = heading;
      const body = new THREE.Mesh(rest ? kit.reindeer_rest : kit.reindeer_body, bodyMat);
      g.add(body);
      const neck = new THREE.Group();
      neck.position.copy(pivot).add(new THREE.Vector3(0, rest ? -0.6 : 0, rest ? -0.02 : 0));
      const head = new THREE.Mesh(kit.reindeer_head, headMat);
      head.position.copy(pivot).negate();
      neck.add(head);
      g.add(neck);
      body.userData.kind = 'reindeer';
      head.userData.kind = 'reindeer';
      root.add(g);
      const d = { g, neck, body, rest, t: Math.random() * 10, graze: 0, look: 0, shake: 0, idx: reindeer.length };
      body.userData.reindeer = d;
      head.userData.reindeer = d;
      pickables.push(body, head);
      reindeer.push(d);
      colliders.circles.push({ x, z, r: rest ? 0.75 : 0.62, ground: true, low: true });
      return d;
    };
    // El trineo, mirando hacia el camino, y los tres renos alrededor.
    if (kit.sleigh && kit.reindeer_trunk && kit.reindeer_leg_f && kit.reindeer_leg_b) {
      // El trineo que se maneja: enganchado y listo para salir (ver sleighride.js). Un reno echado al costado.
      const h = Math.atan2(-sx, PLAZA.z - sz) + 0.9;
      ride = createSleighRide({
        root, scene, kit, tier, glowTex, colliders, reduced, pivot, flame: flameMaterial, x: sx, z: sz, heading: h, dryAt: (px, pz) => !inWater(px, pz),
        hips: kit.reindeer_trunk.userData.extra?.hips || { f: [0.15, 0.96, 0.38], b: [0.135, 1.0, -0.44] },
        mats: {
          body: bodyMat, head: headMat, sleigh: kitMaterial(tier, { roughness: 0.55 }),
          runner: kitMaterial(tier, tier.ultra ? { color: '#e8b545', metalness: 0.9, roughness: 0.3 } : { color: '#e8b545', emissive: '#2a1a00' }),
        },
      });
      pickables.push(...ride.pickables);
      // El del piso 99: estacionado en la terraza de nubes, al costado de la entrada del salón. Arriba el mundo no
      // termina: se vuela entre los pilares del valle del cielo (repetidos hasta el infinito), por encima de sus
      // árboles nevados y al lado de las cascadas. Las estrellas van entre los pilares cercanos.
      const clear = (px, pz) => valleyClearance(px, pz);
      const UX = 13;
      const UZ = 9;
      const upSpots = [new THREE.Vector3(UX + 38, 15, UZ + 2)];
      // Lo que hay cerca del salón en el valle (sale de la semilla: siempre lo mismo), ordenado alrededor.
      const near = valleyItemsNear(HALL_CENTER.x, HALL_CENTER.z, 215).filter((p) => !p.needle && p.kind !== 'isle')
        .map((p) => ({ ...p, a: Math.atan2(p.z - HALL_CENTER.z, p.x - HALL_CENTER.x) }))
        .sort((p, q) => p.a - q.a);
      const a0 = Math.atan2(UZ - HALL_CENTER.z, UX + 38 - HALL_CENTER.x);
      const k0 = Math.max(0, near.findIndex((p) => p.a > a0));
      for (let i = 0; i < near.length && upSpots.length < 12; i++) {
        const p = near[(k0 + i) % near.length];
        const q = near[(k0 + i + 1) % near.length];
        // Arriba de los árboles de un pilar o de los pinos de una meseta (las montañas se rodean)…
        if (i % 2 === 0 && p.kind !== 'peak') upSpots.push(new THREE.Vector3(p.x, clear(p.x, p.z) + 6, p.z));
        // …y en el hueco entre esa cosa y la siguiente, más abajo (hay que meterse entre las dos).
        if (upSpots.length >= 12) break;
        const ux = q.x - p.x;
        const uz = q.z - p.z;
        const L = Math.hypot(ux, uz) || 1;
        // El punto medio del hueco libre entre las dos paredes.
        const k = (p.r + (L - p.r - q.r) / 2) / L;
        const mx = p.x + ux * k;
        const mz = p.z + uz * k;
        const c = clear(mx, mz);
        if (c > 40) continue; // justo ahí hay una aguja altísima
        upSpots.push(new THREE.Vector3(mx, c > -Infinity ? c + 4 : 10 + Math.min(p.topY, q.topY, 30) * 0.4, mz));
      }
      const upRoot = new THREE.Group();
      upRoot.name = 'navidad-piso-99';
      upRoot.userData.noSnow = true;
      upRoot.visible = false;
      scene.add(upRoot);
      rideUp = createSleighRide({
        root: upRoot, scene, kit, tier, glowTex, colliders, reduced, pivot, x: UX, z: UZ, heading: Math.PI / 2 + 0.25,
        hips: kit.reindeer_trunk.userData.extra?.hips || { f: [0.15, 0.96, 0.38], b: [0.135, 1.0, -0.44] },
        mats: ride.mats,
        upper: true,
        roam: Infinity,
        spots: upSpots,
        extraFloor: clear,
        // Si te metés de costado en un pilar (por debajo de su cima), te empuja hacia afuera.
        // Antes de eso, dobla solo para pasar por al lado (devuelve cuánto girar): los renos ven venir la pared.
        avoid(pos, fwd, speed, dt) {
          const n = valleyNearest(pos.x, pos.z, pos.y);
          if (n && n.d < 3.2) {
            const dx = pos.x - n.x;
            const dz = pos.z - n.z;
            const l = Math.hypot(dx, dz) || 1;
            const push = Math.min(3.2 - n.d, (4 + (3.2 - n.d) * 9) * dt) + Math.max(0, 0.6 - n.d);
            pos.x += (dx / l) * push;
            pos.z += (dz / l) * push;
          }
          let turn = 0;
          for (const d of [5, 11, 18, 27]) {
            if (d > 9 + speed * 0.9) break;
            const x = pos.x + fwd.x * d;
            const z = pos.z + fwd.z * d;
            const a = valleyNearest(x, z, pos.y);
            if (!a || a.d > 2.6) continue;
            // El centro de la aguja, ¿a la izquierda o a la derecha del rumbo? Se va para el otro lado.
            const side = (a.x - pos.x) * fwd.z - (a.z - pos.z) * fwd.x;
            const w = (side > 0 ? -1 : 1) * Math.min(1.7, (2.6 - a.d + 2) * 5 / d);
            if (Math.abs(w) > Math.abs(turn)) turn = w;
          }
          return turn;
        },
      });
      rideUp.root = upRoot;
      rideUp.setActive(false);
      // Muñecos de nieve en la terraza: una familia (grande, mediano y chiquito) a la derecha de la entrada, uno que
      // mira a los pingüinos, uno junto al trineo y otros desparramados. Todos miran hacia la entrada del salón.
      if (kit.snowman) {
        const spots = [[11, 24, 1.25], [12.6, 25.4, 1], [13.7, 24.2, 0.68], [-6.5, 30, 1.05], [17.5, 13.5, 0.9],
          [-27, 13, 1.1], [3, 41, 1.15], [24, 31, 0.85], [-19, 41, 0.75]];
        const used = tier.grass < 10000 ? spots.slice(0, 6) : spots;
        const men = new THREE.InstancedMesh(kit.snowman, kitMaterial(tier, { roughness: 0.9 }), used.length);
        const M = new THREE.Matrix4();
        const Q = new THREE.Quaternion();
        used.forEach(([x, z, s], i) => {
          Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-x, 2 - z) + Math.sin(i * 7.1) * 0.35);
          M.compose(new THREE.Vector3(x, groundY(x, z, true), z), Q, new THREE.Vector3(s, s, s));
          men.setMatrixAt(i, M);
          const c = { x, z, r: 0, r0: 0.62 * s };
          upSnow.push(c);
          colliders.circles.push(c);
        });
        men.name = 'muñecos-piso-99';
        men.userData.noSnow = true;
        upRoot.add(men);
      }
      // La colonia de pingüinos: a la izquierda de la entrada, entre el salón y el borde de la terraza.
      penguins = createPenguins(upRoot, {
        tier, colliders, reduced,
        area: { x: -15, z: 29, r: 12.5 },
        ground: (x, z) => groundY(x, z, true),
        avoid: (x, z) => Math.hypot(x - HALL_CENTER.x, z - HALL_CENTER.z) < HALL_RADIUS + 1.5
          || Math.hypot(x - UX, z - UZ) < 6
          || upSnow.some((c) => Math.hypot(x - c.x, z - c.z) < c.r0 + 0.6),
      });
      for (const c of upSnow) penguins.addShade(c.x, c.z, c.r0 * 3);
      const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      place(sx - side.x * 2.4 - fwd.x * 0.8, sz - side.z * 2.4 - fwd.z * 0.8, h + 2.4, true);
    } else if (kit.sleigh) {
      const sl = new THREE.Group();
      sl.position.set(sx, 0, sz);
      sl.rotation.y = Math.atan2(-sx, PLAZA.z - sz) + 0.9;
      sl.add(new THREE.Mesh(kit.sleigh, kitMaterial(tier, { roughness: 0.55 })));
      if (kit.sleigh_runner) sl.add(new THREE.Mesh(kit.sleigh_runner, kitMaterial(tier, tier.ultra ? { color: '#e8b545', metalness: 0.9, roughness: 0.3 } : { color: '#e8b545', emissive: '#2a1a00' })));
      sl.scale.setScalar(1.15);
      root.add(sl);
      const fwd = new THREE.Vector3(Math.sin(sl.rotation.y), 0, Math.cos(sl.rotation.y));
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      colliders.circles.push({ x: sx + fwd.x * 0.5, z: sz + fwd.z * 0.5, r: 0.85, ground: true, low: true }, { x: sx - fwd.x * 0.5, z: sz - fwd.z * 0.5, r: 0.85, ground: true, low: true });
      // Dos renos adelante del trineo (como listos para salir) y uno echado al costado.
      const h = sl.rotation.y;
      const p1 = [sx + fwd.x * 2.4 + side.x * 0.55, sz + fwd.z * 2.4 + side.z * 0.55];
      const p2 = [sx + fwd.x * 2.6 - side.x * 0.75, sz + fwd.z * 2.6 - side.z * 0.75];
      const p3 = [sx - side.x * 2.0 - fwd.x * 0.6, sz - side.z * 2.0 - fwd.z * 0.6];
      place(p1[0], p1[1], h + 0.15, false);
      place(p2[0], p2[1], h - 0.35, false).graze = 1;
      place(p3[0], p3[1], h + 2.4, true);
    } else {
      place(sx, sz, 0.5, false);
    }
    // Otro par en un claro del otro lado del camino, más lejos.
    const [ox, oz] = findClear(colliders, 9.5, 9.5, 1.6);
    place(ox, oz, -2.2, false).graze = 1;
    place(ox + 1.4, oz + 0.9, -1.3, true);

    // Renos que pasean: el tronco sin patas y cuatro patas que se balancean desde la cadera. Dan vueltas
    // despacito alrededor de un claro, paran a pastar y se quedan quietos (mirándote) si te acercás.
    if (jointed) {
      for (const [cx, cz, r, dir] of [[13, 19, 3.2, 1], [-14, 5, 2.8, -1]]) {
        const [wx, wz] = findClear(colliders, cx, cz, r + 1.1);
        const col = { x: wx, z: wz, r: 0.6, ground: true };
        colliders.circles.push(col);
        const d = standing(wx, wz, 0);
        d.walk = { cx: wx, cz: wz, r, dir, a: Math.random() * Math.PI * 2, v: 0, moving: true, timer: 4 + Math.random() * 4, col };
        // Cada pezuña que se apoya deja su marca.
        d.rig.onStep = (leg) => {
          if (!prints) return;
          const c = Math.cos(d.g.rotation.y);
          const sn = Math.sin(d.g.rotation.y);
          const lx = leg.side * leg.h[0];
          const lz = leg.h[2] + 0.28;
          const px = d.g.position.x + lx * c + lz * sn;
          const pz = d.g.position.z - lx * sn + lz * c;
          if (snowyGround(px, pz)) prints.add(px, pz, d.g.rotation.y, 0, 0.25);
        };
      }
    }
  }

  // ---------- el trineo que cruza el cielo ----------
  const sky = createSkySleigh(scene, kit, tier, glowTex, new THREE.Vector3(0, 1.28, 0.48),
    kit?.reindeer_trunk?.userData.extra?.hips || { f: [0.15, 0.96, 0.38], b: [0.135, 1.0, -0.44] }, reduced);
  let skyWait = 50 + Math.random() * 25; // el primero, un rato después de la intro
  const lastCam = new THREE.Vector3();
  const lastDir = new THREE.Vector3(0, 0, -1);
  let footSide = 1;

  // ---------- carámbanos colgando del borde del muro del salón (por fuera, bajo la cornisa) ----------
  if (kit?.icicles) {
    const iceMat = tier.ultra
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, emissive: '#16243a', transparent: true, opacity: 0.88 })
      : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#1e2e48', transparent: true, opacity: 0.9 });
    iceMat.userData.noSnow = true;
    const step = tier.grass >= 18000 ? 1.0 : 1.5; // en el celular, tramos más anchos (menos triángulos)
    const r = ROOM_R + 0.36;
    const liftHalfDeg = THREE.MathUtils.radToDeg(Math.asin(LIFT_WIDTH / 2 / ROOM_R)) + 2;
    const spots = [];
    for (const [d0, d1] of ROOM_ARCS) {
      const dStep = THREE.MathUtils.radToDeg(step / r);
      for (let d = d0 + dStep / 2; d < d1 - dStep / 2; d += dStep) {
        if (LIFT_DEGS.some((L) => Math.abs(d - L) < liftHalfDeg)) continue;
        spots.push(d);
      }
    }
    const im = new THREE.InstancedMesh(kit.icicles, iceMat, spots.length);
    const o = new THREE.Object3D();
    spots.forEach((d, i) => {
      const a = THREE.MathUtils.degToRad(d);
      o.position.set(HALL_CENTER.x + Math.sin(a) * r, ROOM_WALL_H - 0.08, HALL_CENTER.z + Math.cos(a) * r);
      o.rotation.set(0, a + (i % 2 ? Math.PI : 0) + Math.PI / 2, 0); // tangente al muro; uno sí y uno no, dado vuelta
      o.scale.set(step * (0.95 + ((i * 7) % 5) * 0.03), 1.1 + ((i * 13) % 7) * 0.12, 1.3);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.userData.noSnow = true;
    im.userData.seen = {};
    inHall.add(im);
  }

  // ---------- la fogata ----------
  const fire = createFireplace(root, colliders, tier, kit, glowTex, reduced);

  // ---------- la laguna congelada para patinar ----------
  const lake = createIceLake(root, colliders, tier, kit, glowTex, reduced);
  const range = createFarRange(root, tier, scene.fog ? scene.fog.color : new THREE.Color(WINTER.fog));
  const mountains = createMountains(root, { tier, fog: scene.fog, moon: MOON });

  // ---------- el muñeco de nieve de todos ----------
  const snowman = createSnowman(root, colliders, tier, glowTex);
  pickables.push(...snowman.pickables);
  snowman.set(0);

  // ---------- muñecos de nieve ----------
  const men = []; // para las bolas de nieve
  if (kit?.snowman) {
    const mat = kitMaterial(tier, { roughness: 0.9 });
    for (const [x, z, rot] of [[4.4, 27.6, 0.4], [-3.2, 2.6, -0.6], [-5.6, 31.8, 0.9]]) {
      const [px, pz] = findClear(colliders, x, z, 0.8);
      const s = new THREE.Mesh(kit.snowman, mat);
      s.position.set(px, 0, pz);
      s.rotation.y = Math.atan2(-px, -pz + 20) + rot * 0.3;
      s.scale.setScalar(0.95);
      root.add(s);
      men.push({ pos: s.position, r: 0.5, y: 1, h: 1.9, man: s });
      colliders.circles.push({ x: px, z: pz, r: 0.6, ground: true });
    }
  }

  // ---------- coronas ----------
  if (kit?.wreath) {
    const spots = [];
    LAMP_SPOTS.forEach(([x, z], i) => {
      // En el poste, del lado del camino, mirando hacia el que pasa.
      const sx = Math.sign(-x) || 1;
      spots.push({ p: [x + sx * 0.075, 2.35, z], rotY: sx > 0 ? Math.PI / 2 : -Math.PI / 2, s: 0.55, hall: i >= 6 });
    });
    // Dos grandes a los lados de la entrada del salón, por fuera.
    for (const deg of [-21, 21]) {
      const a = THREE.MathUtils.degToRad(deg);
      const r = ROOM_R + 0.42;
      spots.push({ p: [HALL_CENTER.x + Math.sin(a) * r, 3.1, HALL_CENTER.z + Math.cos(a) * r], rotY: a, s: 1.55, hall: true });
    }
    // Una sobre la puerta de cada ascensor, por dentro, entre el indicador de piso y el cartel.
    ELEVATOR_POSITIONS.forEach((pos, i) => {
      const rotY = THREE.MathUtils.degToRad(LIFT_DEGS[i]) + Math.PI;
      const front = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)).multiplyScalar(0.27);
      spots.push({ p: [pos.x + front.x, 3.5, pos.z + front.z], rotY, s: 0.6, hall: true });
    });
    const mat = kitMaterial(tier, { roughness: 0.85 });
    const byPlace = [spots.filter((s) => !s.hall), spots.filter((s) => s.hall)];
    byPlace.forEach((list, k) => {
      const im = new THREE.InstancedMesh(kit.wreath, mat, list.length);
      const o = new THREE.Object3D();
      list.forEach((s, i) => {
        o.position.set(...s.p);
        o.rotation.set(0, s.rotY, 0);
        o.scale.setScalar(s.s);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.userData.noSnow = true;
      im.userData.seen = { salon: !!k };
      (k ? inHall : root).add(im);
    });
  }

  // ---------- bastones de caramelo y guirnaldas de luces por el camino ----------
  if (kit?.candy_cane) {
    const canes = [];
    const z0 = PATH_START + 1.5;
    const z1 = BRIDGE.z - BRIDGE.halfL - 1.2;
    for (let z = z0; z <= z1; z += 3.2) {
      if (Math.abs(z - PLAZA.z) < PLAZA.r + 1.2) continue;
      if (LAMP_SPOTS.slice(0, 6).some(([, lz]) => Math.abs(lz - z) < 0.9)) continue;
      for (const s of [-1, 1]) canes.push([s * (PATH_HALF + 0.38), z, s]);
    }
    const im = new THREE.InstancedMesh(kit.candy_cane, kitMaterial(tier, tier.ultra ? { roughness: 0.25 } : {}), canes.length);
    const o = new THREE.Object3D();
    canes.forEach(([x, z, s], i) => {
      o.position.set(x, 0, z);
      o.rotation.set(0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0); // el gancho hacia el camino
      o.scale.setScalar(0.95);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.userData.noSnow = true;
    root.add(im);
    // De bastón en bastón, una cuerda de lamparitas.
    for (const s of [-1, 1]) {
      const side = canes.filter((c) => c[2] === s);
      for (let i = 0; i + 1 < side.length; i++) {
        const a = side[i];
        const b = side[i + 1];
        if (b[1] - a[1] > 4) continue;
        const n0 = lightPts.length;
        stringBetween([a[0], 0.84, a[1]], [b[0], 0.84, b[1]], 0.22, 0.32, lightPts, wire);
        for (let k = n0; k < lightPts.length; k++) lightCol.push(BULB_COLORS[k % BULB_COLORS.length]);
      }
    }
  }

  // ---------- guirnalda de luces sobre el muro del salón (se ve de lejos) ----------
  const hallPts = [];
  const innerPts = [];
  const hallWire = [];
  const swags = [];
  for (const [d0, d1] of ROOM_ARCS) {
    const n = Math.max(1, Math.round(((d1 - d0) * Math.PI / 180 * ROOM_R) / 2.2));
    for (let i = 0; i < n; i++) {
      const a0 = THREE.MathUtils.degToRad(d0 + (d1 - d0) * (i / n));
      const a1 = THREE.MathUtils.degToRad(d0 + (d1 - d0) * ((i + 1) / n));
      const r = ROOM_R + 0.36;
      const y = ROOM_WALL_H + 0.12;
      stringBetween([HALL_CENTER.x + Math.sin(a0) * r, y, HALL_CENTER.z + Math.cos(a0) * r], [HALL_CENTER.x + Math.sin(a1) * r, y, HALL_CENTER.z + Math.cos(a1) * r], 0.34, 0.3, hallPts, hallWire);
    }
  }
  // Y por dentro, festones de lamparitas cálidas bajo la cornisa (salvo frente a los ascensores, que son planos).
  const liftHalf = THREE.MathUtils.radToDeg(Math.asin(LIFT_WIDTH / 2 / ROOM_R)) + 1.5;
  for (const [d0, d1] of ROOM_ARCS) {
    const n = Math.max(1, Math.round(((d1 - d0) * Math.PI / 180 * ROOM_R) / 1.9));
    for (let i = 0; i < n; i++) {
      const e0 = d0 + (d1 - d0) * (i / n);
      const e1 = d0 + (d1 - d0) * ((i + 1) / n);
      if (LIFT_DEGS.some((L) => Math.max(e0, e1) > L - liftHalf && Math.min(e0, e1) < L + liftHalf)) continue;
      const a0 = THREE.MathUtils.degToRad(e0);
      const a1 = THREE.MathUtils.degToRad(e1);
      const r = ROOM_R - 0.32;
      const y = ROOM_WALL_H - 0.12;
      stringBetween([HALL_CENTER.x + Math.sin(a0) * r, y, HALL_CENTER.z + Math.cos(a0) * r], [HALL_CENTER.x + Math.sin(a1) * r, y, HALL_CENTER.z + Math.cos(a1) * r], 0.28, 0.26, innerPts, hallWire);
      swags.push([a0, a1, r, y]);
    }
  }
  // Festones de pino (horneados) sobre esas mismas cuerdas, con un moño en cada encuentro. Las lamparitas se corren
  // un poquito hacia adentro para quedar entre las agujas y no adentro del cordón.
  if (kit?.pine_swag && swags.length) {
    const pineMat = kitMaterial(tier, { roughness: 0.9, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(kit.pine_swag, pineMat, swags.length);
    const o = new THREE.Object3D();
    const ends = new Map();
    swags.forEach(([a0, a1, r, y], i) => {
      const p0 = new THREE.Vector3(HALL_CENTER.x + Math.sin(a0) * r, y, HALL_CENTER.z + Math.cos(a0) * r);
      const p1 = new THREE.Vector3(HALL_CENTER.x + Math.sin(a1) * r, y, HALL_CENTER.z + Math.cos(a1) * r);
      o.position.lerpVectors(p0, p1, 0.5);
      o.rotation.set(0, Math.atan2(p1.x - p0.x, p1.z - p0.z) - Math.PI / 2, 0); // x a lo largo de la cuerda, +z hacia el centro
      o.scale.set(p0.distanceTo(p1), 1, 1);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      for (const [a, p] of [[a0, p0], [a1, p1]]) ends.set(a.toFixed(4), [a, p]);
    });
    im.userData.noSnow = true;
    im.userData.seen = { salon: true };
    inHall.add(im);
    if (kit.bow) {
      const bowMat = kitMaterial(tier, { roughness: 0.65, side: THREE.DoubleSide });
      const list = [...ends.values()];
      const bm = new THREE.InstancedMesh(kit.bow, bowMat, list.length);
      list.forEach(([a, p], i) => {
        o.position.set(p.x - Math.sin(a) * 0.06, p.y + 0.02, p.z - Math.cos(a) * 0.06);
        o.rotation.set(0, a + Math.PI, 0);
        o.scale.setScalar(0.85);
        o.updateMatrix();
        bm.setMatrixAt(i, o.matrix);
      });
      bm.userData.noSnow = true;
      bm.userData.seen = { salon: true };
      inHall.add(bm);
    }
    for (const q of innerPts) {
      const dx = q[0] - HALL_CENTER.x;
      const dz = q[2] - HALL_CENTER.z;
      const d = Math.hypot(dx, dz) || 1;
      q[0] -= (dx / d) * 0.13;
      q[2] -= (dz / d) * 0.13;
      q[1] -= 0.03;
    }
  }
  if (innerPts.length) inHall.add(bulbs(innerPts, (i) => (i % 3 ? WARM : BULB_COLORS[(i / 3 | 0) % BULB_COLORS.length]), 0.038, 0.8));
  if (hallPts.length) inHall.add(bulbs(hallPts, (i) => (i % 2 ? WARM : BULB_COLORS[(i >> 1) % BULB_COLORS.length]), 0.045, 0.8));
  if (lightPts.length) root.add(bulbs(lightPts, (i) => lightCol[i], 0.04, 1));
  const wireMat = new THREE.LineBasicMaterial({ color: '#1a2a1e', fog: true });
  if (wire.length) root.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), wireMat));
  if (hallWire.length) inHall.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hallWire, 3)), wireMat));

  // ---------- animación ----------
  const tmp = new THREE.Vector3();
  function walkStep(d, dt, player) {
    const w = d.walk;
    const pd = player ? Math.hypot(player.x - d.g.position.x, player.z - d.g.position.z) : 99;
    w.timer -= dt;
    if (w.timer <= 0) {
      w.moving = !w.moving;
      w.timer = w.moving ? 8 + Math.random() * 6 : 5 + Math.random() * 4;
    }
    const go = w.moving && pd > 2.6 && d.shake <= 0;
    w.v += ((go ? 0.5 : 0) - w.v) * (1 - Math.exp(-dt * 1.6));
    if (w.v < 0.002) w.v = 0;
    w.a += (w.v * dt / w.r) * w.dir;
    const x = w.cx + Math.sin(w.a) * w.r;
    const z = w.cz + Math.cos(w.a) * w.r;
    d.g.position.set(x, 0, z);
    d.g.rotation.y = Math.atan2(Math.cos(w.a) * w.dir, -Math.sin(w.a) * w.dir);
    w.col.x = x;
    w.col.z = z;
    // Parado, pasta como los demás.
    d.graze = w.moving ? 0 : 1;
  }
  function updateReindeer(dt, t, player) {
    for (const d of reindeer) {
      d.t += dt;
      if (d.walk) walkStep(d, dt, player);
      // Respira.
      if (!d.rig) d.body.scale.set(1, 1 + Math.sin(d.t * 1.7) * 0.008, 1);
      // ¿Hay alguien cerca? Levanta la cabeza y te mira.
      let wantLook = 0;
      if (player) {
        tmp.set(player.x - d.g.position.x, 0, player.z - d.g.position.z);
        const dist = tmp.length();
        if (dist < 6) {
          const ang = Math.atan2(tmp.x, tmp.z) - d.g.rotation.y;
          wantLook = Math.atan2(Math.sin(ang), Math.cos(ang));
          wantLook = Math.max(-1.1, Math.min(1.1, wantLook));
        }
      }
      const near = wantLook !== 0;
      // Pastar: baja la cabeza a la nieve un rato y la levanta (los echados no pastan).
      const grazing = !d.rest && !near && d.graze > 0 && Math.sin(d.t * 0.23 + d.idx) > -0.2;
      const pitchTarget = grazing ? 1.05 + Math.sin(d.t * 2.4) * 0.05 : near ? -0.12 : Math.sin(d.t * 0.4 + d.idx) * 0.08;
      const yawTarget = near ? wantLook : Math.sin(d.t * 0.17 + d.idx * 2) * 0.5;
      // Sacudón cuando lo tocás.
      d.shake = Math.max(0, d.shake - dt);
      if (d.rig) {
        const v = d.walk ? d.walk.v : 0;
        d.rig.update(dt, { speed: v, turn: d.walk ? (v / d.walk.r) * d.walk.dir : 0, look: yawTarget, nod: grazing ? 0 : pitchTarget, graze: grazing ? 1 : 0, shake: d.shake });
        continue;
      }
      const k = 1 - Math.exp(-dt * 2.2);
      d.neck.rotation.x += (pitchTarget - d.neck.rotation.x) * k;
      d.look += (yawTarget - d.look) * k;
      const sh = d.shake > 0 ? Math.sin(d.shake * 38) * d.shake * 0.5 : 0;
      d.neck.rotation.y = d.look + sh;
      d.neck.rotation.z = sh * 0.6;
    }
  }

  // El pueblito: casitas alrededor del jardín y en las afueras (village.js).
  const village = createVillage(root, { kit, tier, colliders, kitMaterial, pixelRatio, reduced });

  // ---------- las maravillas del mundo infinito ----------
  setIceOver((x, z) => lakeNear(x, z, 3) || mirrorNear(x, z, 5), (x, z) => lakeNear(x, z, 3));
  const wonders = createWonders(root, {
    tier, fog: scene.fog, moon: MOON, colliders, houses: village?.houseNear, cellHouses: village?.cellHouses, ring: village?.ring, kit,
    deer: ride ? { mats: ride.mats, hips: ride.hips, pivot: ride.pivot } : null,
    print: (x, z, heading, size) => { if (snowyGround(x, z)) prints.add(x, z, heading, 0, size); },
  });
  if (village) village.onFirs = (list) => { wonders.firs = list; };

  let indoorK = 1;
  let storm = 0;
  let stormOn = false;
  let stormT = 150 + Math.random() * 60;
  if (wonders.herd) pickables.push(...wonders.herd.pickables);
  return {
    wonders,
    root,
    village,
    mountains,
    ornaments,
    get pickables() { return ornaments ? [...pickables, ...ornaments.pickables] : pickables; },
    reindeer,
    snowman,
    fire,
    ride,
    rideUp,
    // Para las cabañitas del valle del piso 99 (las mismas casas del pueblito).
    inHall,
    cabinKit: village && kit.house_b ? ['house_b', 'house_a'].filter((t) => kit[t] && kit[t + '_glow']).map((t) => ({ geo: kit[t], glow: kit[t + '_glow'], mat: village.mats.house, glowMat: village.mats.glow })) : null,
    lake,
    // En el piso 99 aparece el otro trineo (y choca); en el resto de los pisos se esconde.
    setTopFloor(v) {
      if (!rideUp) return;
      rideUp.root.visible = !!v;
      rideUp.setActive(!!v);
      penguins?.setActive(!!v);
      for (const c of upSnow) c.r = v ? c.r0 : 0;
    },
    penguins,
    // Lo que se puede tocar en el piso 99: el trineo y los pingüinos.
    get upPickables() { return rideUp ? [...rideUp.pickables, ...(penguins ? penguins.pickables : [])] : []; },
    // Tocar un reno: sacude la cabeza (y suena el cascabel, desde main.js).
    // El reno más cercano (del jardín o de la manada) a menos de `R` m.
    nearestDeer(p, R = 2) {
      let best = wonders.herd?.nearest(p, R + 0.3) || null;
      let bd = best ? best.d : R;
      for (const d of reindeer) {
        const q = Math.hypot(d.g.position.x - p.x, d.g.position.z - p.z);
        if (q < bd) { bd = q; best = { x: d.g.position.x, z: d.g.position.z, d: q, poke: () => { d.shake = 0.9; } }; }
      }
      return best;
    },
    poke(obj) {
      const d = obj?.userData?.reindeer;
      if (d) d.shake = 0.9;
      return d;
    },
    // A qué se le puede tirar una bola de nieve: renos y muñecos (y arriba, los pingüinos).
    snowTargets(up) {
      if (up) return penguins?.active ? penguins.targets() : [];
      return [...reindeer.filter((d) => d.g).map((d) => (d.aim ??= { pos: d.g.position, r: 0.55, y: 0.9, h: 1.6, deer: d })), ...men];
    },
    // Una pisada en la nieve (main.js la llama con cada paso que suena a nieve, y por cada paso de los otros
    // visitantes con `side`): pie izquierdo y derecho.
    footprint(x, z, heading, side = 0, size = 0.36) {
      if (!side) side = footSide = -footSide;
      const px = x + Math.cos(heading) * 0.1 * side;
      const pz = z - Math.sin(heading) * 0.1 * side;
      if (snowyGround(px, pz)) prints.add(px, pz, heading, 1, size);
    },
    // La patita de una mascota (spirits.js la llama con cada pata que apoya).
    pawPrint(x, z, heading, size) { if (snowyGround(x, z)) prints.add(x, z, heading, 2, size); },
    // Para probar: que el trineo cruce ya.
    flySleigh() { sky?.launch(lastCam, lastDir); return !!sky; },
    update(dt, t, camPos, player, indoor = false, up = false, camDir = null) {
      for (const f of animated) f(t);
      if (!up) mountains.update(camPos, scene.fog);
      village?.update(player ? player.x : camPos.x, player ? player.z : camPos.z, up);
      updateReindeer(dt, t, player);
      snowman.update(dt, t);
      if (up && penguins?.active) penguins.update(dt, t, player);
      fire?.update(dt, t);
      lastCam.copy(camPos);
      if (camDir) lastDir.copy(camDir);
      if (sky) {
        // Sólo afuera, de noche en el jardín: en el salón, los pasillos o los pisos del cielo espera.
        if (!sky.active) {
          skyWait -= dt;
          if (skyWait <= 0) {
            if (!indoor && !up && !(player && insideHall(player.x, player.z))) {
              sky.launch(camPos, lastDir);
              skyWait = 80 + Math.random() * 50;
            } else skyWait = 6;
          }
        }
        sky.update(dt, t, camPos);
      }
      if (snow) {
        snow.uCam.value.copy(camPos);
        // En los pasillos y el ascensor (bajo techo) la nieve se apaga despacio; arriba, en el cielo, cae menos.
        // La ventisca: cada unos minutos se levanta viento, la nieve corre de costado y el aire se cierra un ratito.
        stormT -= dt;
        if (stormT < 0) { stormT = stormOn ? 210 + Math.random() * 150 : 30; stormOn = !stormOn; }
        const wantStorm = stormOn && !up ? 0.75 + 0.25 * Math.sin(t * 0.7) : 0;
        storm += (wantStorm - storm) * (1 - Math.exp(-dt * 0.45));
        snow.uDrift.value.addScaledVector(WIND_DIR, storm * dt * 8.5);
        const target = indoor ? 0 : up ? 0.7 : 0.72 + 0.28 * Math.min(1, storm * 1.4);
        indoorK += (target - indoorK) * (1 - Math.exp(-dt * 2));
        snow.uAmt.value = indoorK;
        snow.pts.visible = indoorK > 0.02;
      }
    },
    get storm() { return storm; },
    startStorm() { stormOn = true; stormT = 30; },
    set snowVisible(v) { if (snow) snow.pts.visible = v; },
  };
}
