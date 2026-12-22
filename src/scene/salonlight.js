// La luz del salón: lo que hace que se sienta un lugar y no una maqueta. Una sola cuenta, igual para todos los materiales y
// en todas las calidades, sin luces de three (sumarlas recompila todo) ni mapas horneados: el plano del salón es conocido, así
// que la penumbra de los rincones y el resplandor de velas, faroles y farolitos salen de distancias.
//   · sombra suave al pie de las paredes, bajo la cornisa y en los bordes del piso;
//   · charcos de luz cálida alrededor de la ofrenda (respira como las velas), la mesita, los faroles y cada farolito de pasillo;
//   · piso encerado: cada tabla con su tono (así no se nota que el dibujo se repite) y el reflejo alargado de las luces.
// Uso: `salon(material)` lo marca al crearlo y `lightSalon(scene)` lo aplica cuando ya está todo armado (en Ultra los
// materiales se cambian por otros antes, y la marca viaja con ellos).
import * as THREE from 'three';
import { DAY_U } from './daylight.js';

const LAMPS = 10;
const U = {
  uSlC: { value: new THREE.Vector4() }, // centro (x, z), radio, alto del muro
  uSlDir: { value: Array.from({ length: 5 }, () => new THREE.Vector2(0, 1)) }, // hacia dónde sale cada pasillo
  uSlLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) }, // x, y, z, fuerza
  uSlFl: { value: 1 }, // titileo de las velas
  uSlAo: { value: 1 }, // cuánta penumbra en el piso (en Ultra ya viene horneada: apenas)
};
let lamps = 0;
export function salonPlan({ center, radius, wallH, dirs }) {
  U.uSlC.value.set(center.x, center.z, radius, wallH);
  dirs.forEach((d, i) => U.uSlDir.value[i]?.set(d.x, d.z));
}
// Una luz del salón (las dos primeras, la ofrenda y la mesita, titilan).
export function salonLamp(x, y, z, k = 1) {
  if (lamps < LAMPS) U.uSlLamp.value[lamps++].set(x, y, z, k);
}
export function setSalonFloorShade(k) { U.uSlAo.value = k; }
export function updateSalonLight(t) {
  U.uSlFl.value = 1 + 0.07 * Math.sin(t * 5.1) * Math.sin(t * 1.7 + 1) + 0.05 * Math.sin(t * 9.3 + 2);
}
export function salon(mat, kind = 1) { mat.userData.salon = kind; return mat; }

const GLSL = /* glsl */ `
  varying vec3 vSl;
  uniform vec4 uSlC; uniform vec2 uSlDir[5]; uniform vec4 uSlLamp[${LAMPS}]; uniform float uSlFl; uniform float uSlAo; uniform float uDay;
  float slHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  vec3 salonLit(vec3 lit, vec3 albedo, vec3 N){
    vec2 q = vSl.xz - uSlC.xy;
    float R = length(q);
    float h = vSl.y - 0.16;
    // ¿En qué pasillo estoy? (side = distancia al eje, along = metros desde la boca)
    float side = 9.0, along = -1.0, ac = 0.0; vec2 cd = vec2(0.0, 1.0);
    for (int i = 0; i < 5; i++) {
      float al = dot(q, uSlDir[i]);
      float a = q.x * uSlDir[i].y - q.y * uSlDir[i].x;
      if (al > 0.0 && abs(a) < side) { side = abs(a); ac = a; along = al - uSlC.z; cd = uSlDir[i]; }
    }
    float inHallway = step(0.0, along) * step(side, 2.78);
    float inRoom = step(R, uSlC.z + 0.12);
    float inside = max(inRoom, inHallway);
    // Penumbra.
    float open = max(1.0 - smoothstep(1.4, 2.7, side), q.y > 0.0 ? 1.0 - smoothstep(2.6, 4.2, abs(q.x)) : 0.0);
    float room = max(smoothstep(-0.2, 2.4, uSlC.z - R), open);
    float floorAo = mix(0.46, 1.0, inHallway > 0.5 ? smoothstep(-0.05, 1.0, 2.3 - side) : room);
    float wallAo = mix(0.5, 1.0, smoothstep(0.0, 1.2, h)) * mix(0.7, 1.0, smoothstep(0.0, 0.9, uSlC.w + 0.05 - vSl.y));
    float up = smoothstep(0.55, 0.85, N.y);
    float ao = mix(wallAo, h < 0.12 ? mix(1.0, floorAo, uSlAo) : 1.0, up);
    // Resplandor.
    float g = 0.0, spec = 0.0;
    vec3 V = normalize(cameraPosition - vSl);
    vec3 Rf = reflect(-V, N);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec4 l = uSlLamp[i];
      vec3 L = l.xyz - vSl;
      float d2 = dot(L, L);
      float k = l.w * (i < 2 ? uSlFl : 1.0) * (1.0 - smoothstep(20.0, 70.0, d2));
      if (k > 0.001) {
        vec3 D = L / sqrt(d2 + 0.01);
        g += k * max(dot(N, D) * 0.7 + 0.3, 0.0) / (1.0 + d2 * 0.2);
        float s = max(dot(Rf, D), 0.0); s *= s; s *= s; s *= s; s *= s; spec += k * s * s / (1.0 + d2 * 0.05);
      }
    }
    if (inHallway > 0.5 || (side < 2.3 && along > -2.5)) {
      // Los tres farolitos de cada pasillo cuelgan a 3, 7,4 y 11,8 m de la boca.
      float da = along - 3.0 - 4.4 * clamp(floor((along - 3.0) / 4.4 + 0.5), 0.0, 2.0);
      vec2 xz = -cd * da - vec2(cd.y, -cd.x) * ac;
      vec3 L = vec3(xz.x, 3.35 - vSl.y, xz.y);
      float d2 = dot(L, L);
      vec3 D = L / sqrt(d2 + 0.01);
      g += 0.85 * max(dot(N, D) * 0.7 + 0.3, 0.0) / (1.0 + d2 * 0.2);
      float s = max(dot(Rf, D), 0.0); s *= s; s *= s; s *= s; s *= s; spec += s * s / (1.0 + d2 * 0.05);
    }
    // La guirnalda de luces baña la pared desde la cornisa.
    float nearWall = (1.0 - smoothstep(0.0, 2.2, uSlC.z - R)) * inRoom * (1.0 - up);
    float drop = max(uSlC.w - vSl.y, 0.0);
    g += 0.55 * nearWall * (1.0 - open) * smoothstep(0.0, 0.25, drop) / (1.0 + drop * drop * 0.9);
    g /= 1.0 + g * 0.55; // al lado de las velas ilumina, no quema
    float k = mix(1.0, 0.5, uDay) * inside;
    vec3 warm = vec3(1.0, 0.62, 0.3);
    vec3 c = lit * ao + min(albedo, vec3(0.62)) * warm * g * k * 1.25;
    #ifdef SALON_FLOOR
      c += warm * min(spec, 1.4) * 0.34 * k * up;
    #endif
    return c;
  }`;

function patch(mat) {
  if (mat.userData.salonOn) return;
  mat.userData.salonOn = true;
  const floor = mat.userData.salon === 'floor';
  const prev = mat.onBeforeCompile;
  const own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  const prevStr = prev.toString();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.uniforms.uDay = DAY_U.uDay;
    sh.vertexShader = `varying vec3 vSl;\n${sh.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 slP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          slP = instanceMatrix * slP;
        #endif
        vSl = (modelMatrix * slP).xyz; }`);
    const glsl = /uniform float uDay;/.test(sh.fragmentShader) ? GLSL.replace(' uniform float uDay;', '') : GLSL;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `#define SALON_LIT\n${floor ? '#define SALON_FLOOR\n' : ''}${glsl}\nvoid main() {`)
      .replace('#include <opaque_fragment>', `outgoingLight = salonLit(outgoingLight, diffuseColor.rgb, inverseTransformDirection(normalize(normal), viewMatrix));
      #include <opaque_fragment>`);
    if (floor) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        // Cada tabla, con su tono: miel, nogal, castaño. (8 filas y 2 tablas por baldosa, corridas en las filas impares)
        float slRow = floor((1.0 - vMapUv.y) * 8.0);
        float slCol = floor(vMapUv.x * 2.0 - mod(slRow, 2.0) * 0.5);
        float slT = slHash(vec2(slRow, slCol) + 3.7);
        float slW = slHash(vec2(slCol, slRow) + 17.0);
        diffuseColor.rgb *= mix(0.72, 1.2, slT) * mix(vec3(1.05, 0.98, 0.88), vec3(0.97, 1.02, 1.08), slW);
      }`);
    }
  };
  mat.customProgramCacheKey = () => `${own ? own.call(mat) : prevStr}|salon${floor ? 'p' : ''}`;
  mat.needsUpdate = true;
}
export function lightSalon(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) if (m?.userData.salon && (m.isMeshLambertMaterial || m.isMeshStandardMaterial)) patch(m);
  });
}
