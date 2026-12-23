// Los pisos hacia el cielo: del piso 1 (el jardín al atardecer) al 99 (el cielo idílico).
// Al subir, el jardín de abajo desaparece y el salón queda sobre un mar de nubes; el cielo pasa del
// violeta al celeste, la luz se vuelve de día, sale el sol, aparecen nubes que flotan y rayos de luz.
import * as THREE from 'three';
import { glowTexture, lightConeTexture } from './textures.js';
import { HALL_CENTER, HALL_RADIUS, ROOM_R, uTime } from './world.js';
import { createSkyMagic } from './skymagic.js';
import { uFrost, uFeet } from './flora.js';
import { dayAt, DAY_U } from './daylight.js';
import { createValley, WRAP_GLSL } from './valley.js';
import { looseClouds } from './clouds.js';

export const FLOORS = 99;

export const NIGHT = {
  top: '#0c0824', mid: '#34195e', low: '#a3337a', horizon: '#ff8a3d',
  fog: '#2a1640', bg: '#150d24', hemiSky: '#a184d8', hemiGround: '#2c2414', key: '#c3c4ff',
  // Intensidades de noche en el suelo: cielo y luna (la Navidad las cambia para que la nieve tenga relieve).
  hemiK: 1.3, moonK: 0.8,
};
// A media altura: amanecer rosado y lila.
const DAWN = {
  top: '#3a4ea8', mid: '#7f86d8', low: '#f0a9c4', horizon: '#ffd9b0',
  fog: '#b9a8de', bg: '#8f86d6', hemiSky: '#efd9ff', hemiGround: '#9a84bd', key: '#ffe0c8',
};
// Arriba de todo: celeste, blanco y luz dorada.
const HEAVEN = {
  top: '#4f8ed6', mid: '#86bce8', low: '#c0dcf0', horizon: '#efe6da',
  fog: '#a3c3df', bg: '#86bce8', hemiSky: '#fff7ea', hemiGround: '#9cc6ea', key: '#fff1d6',
};

const c3 = (hex) => new THREE.Color(hex);
const smooth = (x) => x * x * (3 - 2 * x);

function mixPalette(k, key, out = new THREE.Color()) {
  // 0..0.45: noche -> amanecer; 0.45..1: amanecer -> cielo.
  if (k < 0.45) return out.copy(c3(NIGHT[key])).lerp(c3(DAWN[key]), smooth(k / 0.45));
  return out.copy(c3(DAWN[key])).lerp(c3(HEAVEN[key]), smooth((k - 0.45) / 0.55));
}

// Mar de nubes: un disco enorme con nubes de ruido que se mueven despacio.
function cloudSea() {
  const geo = new THREE.CircleGeometry(420, 96).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uTime, uFeet, uK: { value: 0 }, uTint: { value: new THREE.Color('#edf4fc') }, uShade: { value: new THREE.Color('#b9a9d8') }, uHole: { value: ROOM_R - 0.4 }, uCam: { value: new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform float uK; uniform vec3 uTint; uniform vec3 uShade; uniform float uHole; uniform vec3 uCam; uniform vec3 uFeet[4]; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
      // Copetes chiquitos, para que de cerca el piso también sea de nube.
      float tuft(vec2 q){ float a = 1.0 - abs(n(q) * 2.0 - 1.0); float b = 1.0 - abs(n(q * 2.3 + 9.0) * 2.0 - 1.0); return a * a * 0.7 + b * b * 0.3; }
      void main(){
        vec2 p = vW.xz * 0.035 + vec2(uTime * 0.012, uTime * 0.006);
        float c = fbm(p);
        float c2 = fbm(p * 2.3 - uTime * 0.01);
        float puff = smoothstep(0.4, 0.78, c * 0.7 + c2 * 0.45);
        vec3 col = mix(uShade, uTint, puff);
        // Relieve: cada lomo de nube tiene su lado de luz y su lado de sombra.
        vec2 q = p + vec2(0.16, 0.11);
        float c3 = 0.5 * n(q) + 0.25 * n(q * 2.03) + 0.125 * n(q * 4.12);
        float c4 = 0.5 * n(p) + 0.25 * n(p * 2.03) + 0.125 * n(p * 4.12);
        col *= 1.0 + 0.75 * clamp(c4 - c3, -0.22, 0.14);
        // Sombras suaves entre nubes y brillo arriba.
        col += vec3(0.05) * smoothstep(0.7, 0.95, c2);
        float eye = distance(vW, uCam);
        const vec2 S = vec2(0.4005, -0.9163); // para dónde queda el sol
        if (eye < 78.0) {
          float near = 1.0 - smoothstep(16.0, 78.0, eye);
          vec2 g = vW.xz * 0.34 + vec2(uTime * 0.02, uTime * 0.011) + (c - 0.5) * 1.6;
          float t0 = tuft(g);
          float lean = t0 - tuft(g + S * 0.13);
          col *= 1.0 + near * (clamp(lean * 0.75, -0.13, 0.05) - (1.0 - smoothstep(0.05, 0.5, t0)) * 0.07);
          // Tu sombra y la de tu mascota, suaves y azuladas.
          for (int i = 0; i < 2; i++) {
            vec2 r = vW.xz - uFeet[i].xy;
            float along = dot(r, S) + 0.62;
            float cross_ = dot(r, vec2(-S.y, S.x));
            col = mix(col, uShade * vec3(0.66, 0.74, 0.9), uFeet[i].z * 0.62 * exp(-(along * along * 1.7 + cross_ * cross_ * 9.0)));
          }
        }
        float d = length(vW.xz - vec2(${HALL_CENTER.x.toFixed(1)}, ${HALL_CENTER.z.toFixed(1)}));
        // Debajo del piso redondo del salón no hace falta dibujar; afuera, nubes hasta el horizonte.
        float a = uK * smoothstep(uHole - 1.2, uHole + 1.0, d) * (0.94 + 0.06 * puff);
        a *= 1.0 - smoothstep(300.0, 420.0, length(vW.xz - uCam.xz));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.4;
  mesh.renderOrder = 0.5; // antes que las sombras de contacto (1): si no, las tapa
  // El mar no termina nunca: el disco va con la cámara (el dibujo de las nubes está fijo en el mundo, así que no
  // se nota que se mueve). Así se puede volar en el trineo del piso 99 hasta donde quieras.
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (r, sc, cam) => {
    mesh.position.x = cam.position.x;
    mesh.position.z = cam.position.z;
    mesh.updateMatrixWorld();
    mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld);
    mat.uniforms.uCam.value.copy(cam.position);
  };
  return mesh;
}

// Nubes que flotan alrededor: cúmulos esculpidos (clouds.js) que miran a la cámara. Cada nube son dos capas a distinta
// distancia, así al moverte se corren una contra la otra y tienen cuerpo. Todas en un solo dibujo.
const UP_SUN = new THREE.Vector3(140, 230, -320).normalize();
function looseCumulus(rnd, fogColor) {
  const N = 44;
  const A = new Float32Array(N * 2 * 4); // dónde está y cuál de los cuatro dibujos
  const B = new Float32Array(N * 2 * 4); // medio ancho, medio alto, espejo, semilla
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rnd() * 0.3;
    const d = HALL_RADIUS + 42 + rnd() * 145;
    // Dejamos libre la franja a la altura de los ojos cerca del salón para que se luzcan los pilares y árboles del valle.
    const y = d < 135 ? (rnd() < 0.65 ? -3.5 + rnd() * 4.5 : 27 + rnd() * 14) : -4 + rnd() * 24;
    const x = HALL_CENTER.x + Math.sin(a) * d;
    const z = HALL_CENTER.z + Math.cos(a) * d;
    const w = 11 + rnd() * 13 + d * 0.06;
    const v = Math.floor(rnd() * 4);
    for (let k = 0; k < 2; k++) {
      const o = (i * 2 + k) * 4;
      A.set([x + k * (rnd() - 0.5) * w * 0.9, y - k * w * 0.1, z + k * (rnd() - 0.5) * w * 0.9, (v + k * 2 + k) % 4], o);
      B.set([w * (k ? 0.62 : 1), w * (k ? 0.62 : 1) * (0.46 + rnd() * 0.1), rnd() < 0.5 ? -1 : 1, rnd()], o);
    }
  }
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('aC', new THREE.InstancedBufferAttribute(A, 4));
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(B, 4));
  geo.instanceCount = N * 2;
  const uCam = { value: new THREE.Vector3(HALL_CENTER.x, 0, HALL_CENTER.z) };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uCam, uTime, uMap: { value: looseClouds(rnd) }, uAll: { value: 0 }, uFog: { value: fogColor }, uSun: { value: UP_SUN },
      uHot: { value: new THREE.Color() }, uCool: { value: new THREE.Color() },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aC; attribute vec4 aS; uniform float uTime; uniform vec3 uSun;
      varying vec2 vUv2; varying vec2 vCell; varying float vD; varying float vSide; varying float vSeed; varying float vY;
      ${WRAP_GLSL}
      void main(){
        vec3 c = vec3(aC.x, aC.y + sin(uTime * 0.13 + aS.w * 40.0) * 0.5, aC.z);
        c.xz += wrapShift(aC.xz);
        vec3 to = cameraPosition - c;
        vD = length(to);
        to /= max(vD, 0.01);
        vec3 right = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-4, 0.0, 0.0));
        vec3 up = cross(to, right);
        vec2 q = position.xy;
        vUv2 = vec2(q.x * aS.z, q.y) * 0.5 + 0.5;
        vCell = vec2(mod(aC.w, 2.0), floor(aC.w * 0.5));
        vSide = dot(right, uSun) * aS.z;
        vSeed = aS.w;
        vec3 w = c + right * q.x * aS.x + up * q.y * aS.y;
        vY = w.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uAll; uniform float uTime; uniform vec3 uFog; uniform vec3 uHot; uniform vec3 uCool; uniform vec3 uSun;
      varying vec2 vUv2; varying vec2 vCell; varying float vD; varying float vSide; varying float vSeed; varying float vY;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
      void main(){
        // El borde se deshilacha y se mueve apenas: de cerca no se ve un dibujo estirado.
        vec2 q = vUv2 * vec2(18.0, 9.0) + vSeed * 50.0 + vec2(uTime * 0.03, 0.0);
        float w1 = n2(q); float w2 = n2(q * 2.7 + 7.0);
        vec2 uv = clamp(vUv2 + (vec2(w1, w2) - 0.5) * vec2(0.022, 0.04), 0.006, 0.994);
        vec4 k = texture2D(uMap, (uv + vCell) * 0.5);
        float a = smoothstep(0.08, 0.66, k.a - (w2 * 0.6 + w1 * 0.4) * 0.24 * (1.0 - k.a * 0.6));
        a *= uAll * smoothstep(9.0, 34.0, vD) * (1.0 - smoothstep(205.0, 288.0, vD));
        if (a < 0.006) discard;
        float lit = k.r * 0.86 + (k.g * 2.0 - 1.0) * vSide * 0.42 + 0.12 + (w1 - 0.5) * 0.12;
        vec3 c = mix(uCool, uHot, smoothstep(0.18, 0.95, lit));
        // La panza toma el color del mar de nubes de abajo.
        c = mix(uFog, c, 0.55 + 0.45 * smoothstep(0.05, 0.5, vUv2.y));
        c = mix(c, uFog, smoothstep(40.0, 270.0, vD) * 0.62);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0.6;
  mesh.userData.noSun = true;
  mesh.userData.noAO = true;
  mesh.onBeforeRender = (r, sc, cam) => { uCam.value.copy(cam.position); };
  return mesh;
}

export function createHeaven(scene, world, { renderer, bloom = null, hideUp = [], tier = null } = {}) {
  let seed = 31;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Cometas, estrellas fugaces, nubes gigantes, islas y pájaros de luz (en todos los pisos).
  const magic = createSkyMagic(scene, { uTime, rnd });

  // Lo que sólo se ve al subir (el mar de nubes, las nubes de algodón, el sol, los rayos, el halo y el valle)
  // se arma la primera vez que hace falta: la mayoría de las visitas no sale del piso 1 y así entrar es más
  // rápido y gasta menos memoria. Sale igual que si se armara al entrar (misma semilla para el azar).
  const upSeed = seed;
  let up = null;
  let winter = false; // Navidad: nieve en el valle del cielo
  let cabinKit = null; // Navidad: cabañitas en las mesetas del valle
  function buildUp() {
    if (up) return up;
    let s2 = upSeed;
    const rnd2 = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647; };
    const group = new THREE.Group();
    group.name = 'cielo-de-arriba';
    group.userData.noAO = true; // las sombras de contacto no ven las nubes: mostraban los pilares del valle a través de ellas
    const sea = cloudSea();
    // El valle del cielo: pilares de piedra con árboles en flor, puentes y cascadas (valley.js).
    const valley = createValley(group, { tier });
    valley.setSnow(winter ? 1 : 0);
    if (cabinKit) valley.setCabins(cabinKit);
    const clouds = looseCumulus(rnd2, scene.fog.color);
    group.add(sea, clouds);

    // Sol suave y rayos de luz que bajan sobre el salón.
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.4, 1.25, 0.95), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    sun.position.set(140, 230, -320);
    sun.scale.setScalar(260);
    sun.renderOrder = -8;
    group.add(sun);
    const rays = new THREE.Group();
    const rayMat = new THREE.MeshBasicMaterial({ map: lightConeTexture(), color: new THREE.Color(1.0, 0.95, 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 7; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(9 + rnd2() * 6, 70), rayMat);
      const a = (i / 7) * Math.PI * 2;
      ray.position.set(HALL_CENTER.x + Math.sin(a) * (HALL_RADIUS * 0.6), 30, HALL_CENTER.z + Math.cos(a) * (HALL_RADIUS * 0.6));
      ray.rotation.set(0, a, 0.16);
      rays.add(ray);
    }
    group.add(rays);
    // Un halo dorado suave bajo el salón.
    const halo = new THREE.Mesh(new THREE.CircleGeometry(ROOM_R + 6, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0.95, 0.8, 0.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    halo.position.set(HALL_CENTER.x, -0.3, HALL_CENTER.z);
    halo.renderOrder = 2;
    group.add(halo);
    scene.add(group);
    up = { group, sea, valley, clouds, sun, rays, rayMat, halo };
    applyUp();
    return up;
  }

  let k = 0;
  let target = 0;
  const tmp = new THREE.Color();
  const tmpV = new THREE.Vector3();
  // El piso del salón: madera abajo, madera blanqueada con brillo perlado arriba.
  const deckMats = world.deck ? (world.deck.userData.mats || [world.deck.material]) : [];
  const deckBases = deckMats.map((m) => m.color.clone());

  // La hora del jardín: NIGHT (lo de abajo de todo) se repinta con los colores de esa hora.
  const night0 = { ...NIGHT };
  let hour = 0;
  let hourTo = 0;
  let shower = false; // noche con lluvia de estrellas
  function paintHour() {
    dayAt(hour, night0, NIGHT);
    // Sin nieve el suelo devuelve menos luz: hace falta más sol.
    if (!uFrost.value) { NIGHT.hemiK += 0.24 * NIGHT.day; NIGHT.moonK += 1.35 * NIGHT.day; }
    if (shower && NIGHT.day < 0.02) NIGHT.top = '#03051c';
  }
  // Los colores y las luces, según el piso y la hora (al pasar las horas no se toca nada más: la niebla la maneja el vuelo).
  function paint() {
    const kk = k;
    const u = world.sky.material.uniforms;
    mixPalette(kk, 'top', u.top.value);
    mixPalette(kk, 'mid', u.mid.value);
    mixPalette(kk, 'low', u.low.value);
    mixPalette(kk, 'horizon', u.horizon.value);
    u.uK.value = kk;
    const d = (NIGHT.day || 0) * (1 - smooth(Math.min(1, kk / 0.25)));
    DAY_U.uDay.value = d;
    const dark = 1 - smooth(Math.min(1, d / 0.6));
    world.stars.material.uniforms.uFade.value = Math.max(0, 1 - kk * 2.4) * dark;
    world.moon.material.opacity = Math.max(0, 1 - kk * 2) * dark;
    world.moon.visible = world.moon.material.opacity > 0.01;
    mixPalette(kk, 'fog', world.fog.color);
    if (scene.background?.isColor) mixPalette(kk, 'bg', scene.background);
    mixPalette(kk, 'hemiSky', world.hemi.color);
    mixPalette(kk, 'hemiGround', world.hemi.groundColor);
    world.hemi.intensity = NIGHT.hemiK + kk * (1.85 - NIGHT.hemiK);
    mixPalette(kk, 'key', world.moonLight.color);
    world.moonLight.intensity = NIGHT.moonK + kk * (1.5 - NIGHT.moonK);
    // La luz: la luna de noche, el sol de día (nunca tan rasante que deje todo en sombra), y el sol fijo de los pisos altos.
    const S = DAY_U.uSun.value;
    world.moonLight.position.set(-30, 50, -40).lerp(tmpV.set(S.x * 70, Math.max(0.42, S.y) * 70, S.z * 70), Math.min(1, d * 1.6)).lerp(tmpV.set(30, 80, -40), kk);
    world.warmFill.intensity = 0.35 * (1 - kk) * (1 - 0.6 * d);
    if (world.flies) world.flies.visible = kk < 0.35 && d < 0.45;
    if (renderer) renderer.toneMappingExposure = 1.12 - kk * 0.12;
    if (bloom) bloom.strength = 0.5 - Math.max(kk * 0.18, d * 0.2);
    magic.setDay(d);
  }
  function apply() {
    const kk = k;
    paint();
    world.fog.density = 0.0085 * (1 - smooth(kk) * 0.82);
    // El jardín de abajo sólo en el piso 1.
    const above = kk > 0.001;
    world.ground.visible = !above;
    for (const o of hideUp) if (o) o.visible = !above;
    world.colliders.up = above;
    deckMats.forEach((deckMat, i) => {
      deckMat.color.copy(deckBases[i]).lerp(c3('#fff4e4'), smooth(kk) * 0.7);
      deckMat.emissive = deckMat.emissive || new THREE.Color();
      deckMat.emissive.copy(c3('#000000')).lerp(c3('#5a4a3a'), smooth(kk) * 0.5);
    });
    magic.setK(kk);
    applyUp();
  }
  // Nubes y luz de cielo (si ya se armaron).
  function applyUp() {
    if (!up) return;
    const kk = k;
    const { sea, clouds, halo, sun, rays, rayMat, valley } = up;
    const isUp = kk > 0.001;
    sea.visible = isUp;
    sea.material.uniforms.uK.value = Math.min(1, kk * 5);
    sea.material.uniforms.uTint.value.copy(tmp.set('#dfe8f1').lerp(c3('#f7dce9'), 1 - kk));
    sea.material.uniforms.uShade.value.copy(c3('#9884c4').lerp(c3('#86a9d0'), smooth(kk)));
    clouds.visible = isUp;
    const cu = clouds.material.uniforms;
    cu.uAll.value = Math.min(0.96, kk * 3.5);
    cu.uHot.value.set('#ffdcc8').lerp(c3('#f1f4f9'), smooth(kk));
    cu.uCool.value.set('#b98bb4').lerp(c3('#9fb9dc'), smooth(kk));
    halo.visible = isUp;
    halo.material.opacity = Math.min(0.22, kk * 1.4) * (1 - smooth(kk) * 0.6);
    sun.visible = kk > 0.15;
    sun.material.opacity = smooth(Math.max(0, (kk - 0.15) / 0.85)) * 0.9;
    rays.visible = kk > 0.25;
    rayMat.opacity = smooth(Math.max(0, (kk - 0.25) / 0.75)) * 0.16;
    valley.setK(kk, world.fog.color, world.sky.material.uniforms.horizon.value);
  }
  paintHour();
  apply();

  return {
    get k() { return k; },
    // 0 de noche, 1 en pleno día (en el jardín; arriba no cuenta).
    get day() { return DAY_U.uDay.value; },
    get hour() { return hour; },
    // La hora del jardín (0..24). Si no es `instant`, las horas pasan rápido hasta llegar, siempre para adelante.
    setHour(h, instant = false, stars = false) {
      hourTo = ((h % 24) + 24) % 24;
      const was = shower;
      shower = stars;
      magic.setShower(stars);
      if (instant || was !== stars) { if (instant) hour = hourTo; paintHour(); paint(); }
    },
    // Arma el cielo de arriba si todavía no está (el ascensor lo pide mientras elegís el piso) y devuelve el
    // grupo, para compilar sus shaders antes de que se vea.
    prepare() { return buildUp().group; },
    // El valle (si ya se armó): pilares para que el trineo del piso 99 no los atraviese.
    get valley() { return up?.valley || null; },
    setWinter(v) { winter = !!v; up?.valley.setSnow(winter ? 1 : 0); },
    setCabins(list) { cabinKit = list; up?.valley.setCabins(list); },
    // Piso 0..98 (se muestra como 1..99). `instant`: cambia de una (con las puertas cerradas).
    setFloor(f, instant = false) {
      target = Math.max(0, Math.min(FLOORS - 1, f)) / (FLOORS - 1);
      if (target > 0) buildUp();
      if (instant) { k = target; apply(); }
    },
    follow(p) { magic.follow(p); },
    wish(yaw) { return magic.wish(yaw); },
    update(dt, t) {
      if (Math.abs(target - k) > 0.0005) {
        k += (target - k) * Math.min(1, dt * 2.2);
        if (Math.abs(target - k) < 0.0005) k = target;
        apply();
      }
      if (hour !== hourTo) {
        const left = (hourTo - hour + 24) % 24;
        const go = dt * 4.5 * Math.min(1, 0.15 + left / 2);
        hour = left > 23 || left <= go ? hourTo : (hour + go) % 24;
        paintHour();
        paint();
      }
      magic.update(dt, t);
      if (!up) return;
      up.valley.update(t);
      if (up.rays.visible) up.rays.rotation.y = t * 0.02;
    },
  };
}
