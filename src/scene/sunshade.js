// Las sombras de verdad: el sol (o la luna) proyecta árboles, faroles, el salón, las casitas, los renos, tu mascota y vos
// sobre el pasto, la nieve, el camino y unos sobre otros. Son lo que asienta las cosas en el suelo y le da hora al jardín.
//
// No usa las sombras de three (prenderlas o apagarlas recompila todo, y vuelve a dibujar el jardín entero en cada cuadro).
// Son dos mapas de profundidad vistos desde la luz:
//   · lo quieto (68 m alrededor tuyo): se rehace sólo cuando caminaste unos pasos, cuando se movió el sol o cada tanto;
//   · lo que se mueve (vos, las mascotas, los renos de cerca): chiquito y en cada cuadro.
// Los lee una sola cuenta, en el pedacito de luces que comparten todos los materiales (la luz del sol es siempre la primera
// direccional). Quién proyecta se elige solo: mallas iluminadas, opacas y con volumen. Para ajustar a mano, en `userData`:
//   sunDyn = true (se mueve: va en el mapa chico) · noSun = true (no proyecta) · sunMat = material (cómo se dibuja su sombra)
// Un material puede definir SUN_TAPS (1 = una sola lectura) y SUN_OFF (metros que se despega de la superficie).
import * as THREE from 'three';

const R0 = 34;
const R1 = 8.5;
const empty = () => {
  const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  t.compareFunction = THREE.LessEqualCompare;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  return t;
};
export const SUN_U = {
  uSh0: { value: empty() },
  uSh1: { value: empty() },
  uShM0: { value: new THREE.Matrix4() },
  uShM1: { value: new THREE.Matrix4() },
  uShK: { value: new THREE.Vector4(0, 0, 1 / 1024, 1 / 1024) }, // cuánto (lo quieto, lo que se mueve) y el tamaño de un punto
  uShC: { value: new THREE.Vector4(0, 0, 0, 0) }, // dónde está el centro y si hay sombras (lo miran las sombras pintadas)
};

const PARS = /* glsl */ `
#define SUN_SHADE
#ifndef SUN_TAPS
  #define SUN_TAPS 5
#endif
#ifndef SUN_OFF
  #define SUN_OFF 0.0
#endif
uniform sampler2DShadow uSh0; uniform sampler2DShadow uSh1; uniform mat4 uShM0; uniform mat4 uShM1; uniform vec4 uShK;
float sunTap(sampler2DShadow m, vec3 q, float px) {
  vec2 e = abs(q.xy - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.78, 0.97, max(e.x, e.y));
  if (edge <= 0.0 || q.z >= 1.0 || q.z <= 0.0) return 1.0;
  #if SUN_TAPS == 1
    float s = texture(m, q);
  #else
    float s = texture(m, q) * 0.28;
    s += (texture(m, q + vec3(0.9, 0.42, 0.0) * px) + texture(m, q + vec3(-0.42, 0.9, 0.0) * px)
      + texture(m, q + vec3(-0.9, -0.42, 0.0) * px) + texture(m, q + vec3(0.42, -0.9, 0.0) * px)) * 0.18;
  #endif
  return mix(1.0, s, edge);
}
float sunShade(vec3 p, vec3 n) {
  float s = 1.0;
  if (uShK.x > 0.0) s = mix(1.0, sunTap(uSh0, (uShM0 * vec4(p + n * (0.09 + SUN_OFF), 1.0)).xyz, uShK.z * 1.5), uShK.x);
  if (uShK.y > 0.0) s = min(s, mix(1.0, sunTap(uSh1, (uShM1 * vec4(p + n * (0.028 + SUN_OFF), 1.0)).xyz, uShK.w * 1.7), uShK.y));
  return s;
}
`;

let on = false;
// Antes de compilar nada (y sólo si la calidad lo permite: si no, los materiales no llevan ni una línea de esto).
export function installSunShade() {
  if (on) return;
  on = true;
  const C = THREE.ShaderChunk;
  C.lights_pars_begin = `${PARS}\n${C.lights_pars_begin}`;
  const info = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!C.lights_fragment_begin.includes(info)) return;
  C.lights_fragment_begin = C.lights_fragment_begin
    .replace('IncidentLight directLight;', `IncidentLight directLight;
      float sunLit = 1.0;
      if (uShK.x + uShK.y > 0.0) sunLit = sunShade(cameraPosition - vViewPosition * mat3(viewMatrix), nonPerturbedNormal * mat3(viewMatrix));`)
    .replace(info, `${info}
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= sunLit;
      #endif`);
}
export const sunShadeOn = () => on;

// ---------- cómo se dibuja cada cosa vista desde la luz ----------
const OFFSET = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3, colorWrite: false, fog: false, toneMapped: false };
let solid = null;
const NONE = Object.freeze([]);
// Las copas (flora.js) son tarjetas que miran a la cámara: vistas desde la luz, la miran a ella, y cada hoja deja su sombra.
let leaves = null;
const leafDepth = (map) => (leaves ??= new THREE.ShaderMaterial({
  ...OFFSET,
  uniforms: { map: { value: map } },
  vertexShader: `attribute vec4 aCard; varying vec3 vC;
    void main(){
      vec4 p = vec4(position, 1.0);
      float s = length(modelMatrix[0].xyz);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        s *= length(instanceMatrix[0].xyz);
      #endif
      p = modelViewMatrix * p;
      p.xy += aCard.xy * s * aCard.w;
      vC = vec3(uv, aCard.w);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `uniform sampler2D map; varying vec3 vC;
    void main(){ if (vC.z > 0.5 && texture2D(map, vC.xy).a < 0.4) discard; gl_FragColor = vec4(1.0); }`,
}));
const cut = new Map(); // las que recortan su dibujo con una textura (papel picado, ramas)
function depthMat(m) {
  if (m.alphaTest > 0 && m.map) {
    if (!cut.has(m.map)) cut.set(m.map, new THREE.MeshBasicMaterial({ ...OFFSET, map: m.map, alphaTest: Math.min(0.5, m.alphaTest) }));
    return cut.get(m.map);
  }
  return (solid ??= new THREE.MeshBasicMaterial(OFFSET));
}

const LIT = (m) => m && (m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial || m.isMeshToonMaterial);
const box = new THREE.Box3();
const size = new THREE.Vector3();
const im = new THREE.Matrix4();

// ¿Vale la pena que proyecte? (Se decide una vez por malla.)
function kindOf(o) {
  if (o.userData.sunMat) return o.userData.sunMat;
  const cutOut = (x) => x.alphaTest > 0 && !!x.map;
  const m = Array.isArray(o.material) ? o.material.find((x) => LIT(x) && !x.transparent) : o.material;
  if (!LIT(m) || (m.transparent && !cutOut(m)) || m.colorWrite === false || o.geometry?.isInstancedBufferGeometry) return null;
  const g = o.geometry;
  if (g.attributes.aCard) return leafDepth(m.map);
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingBox || g.boundingBox.isEmpty()) return null;
  box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
  if (o.isInstancedMesh) {
    if (!o.count) return undefined; // todavía vacía: preguntar de nuevo
    o.getMatrixAt(0, im);
    box.copy(g.boundingBox).applyMatrix4(im).applyMatrix4(o.matrixWorld);
  }
  box.getSize(size);
  const wide = Math.max(size.x, size.z);
  if (!Number.isFinite(wide) || wide > 90 || Math.max(wide, size.y) < 0.24) return null; // el suelo y las florcitas, no
  if (size.y < 0.16 && wide > 0.6) return null; // lo chato apoyado en el piso, tampoco
  return depthMat(m);
}

export function createSunShade(renderer, scene, { tier, light, coarse = false }) {
  const n0 = tier.ultra ? 2560 : tier.grass >= 18000 ? (coarse ? 1280 : 2048) : 1024;
  const n1 = tier.ultra ? 1536 : tier.grass >= 18000 ? (coarse ? 768 : 1024) : 512;
  const target = (n) => {
    const rt = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(n, n, coarse ? THREE.UnsignedShortType : THREE.UnsignedIntType);
    rt.depthTexture.compareFunction = THREE.LessEqualCompare;
    rt.depthTexture.magFilter = rt.depthTexture.minFilter = THREE.LinearFilter;
    return rt;
  };
  const maps = [
    { rt: target(n0), r: R0, n: n0, tex: SUN_U.uSh0, mat: SUN_U.uShM0, list: [] },
    { rt: target(n1), r: R1, n: n1, tex: SUN_U.uSh1, mat: SUN_U.uShM1, list: [] },
  ];
  for (const m of maps) {
    m.cam = new THREE.OrthographicCamera(-m.r, m.r, m.r, -m.r, 1, 190);
    m.cam.matrixAutoUpdate = false;
    m.tex.value = m.rt.depthTexture;
  }
  SUN_U.uShK.value.set(0, 0, 1 / n0, 1 / n1);
  // Una escena aparte que sólo apunta a las mallas (no las adopta): así el jardín no pierde sus luces ni su orden.
  const stage = new THREE.Scene();
  stage.matrixWorldAutoUpdate = false;
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  const found = [];
  const moving = [];
  const known = new WeakMap(); // malla → { m, mat } (si cambia de material, se vuelve a mirar)
  const visit = (o, dyn) => {
    if ((!o.visible && !o.userData.unseen) || o.userData.noSun) return; // (`unseen`: escondido porque lo tapa una pared, salonview.js)
    dyn = dyn || o.userData.sunDyn === true || o.isSkinnedMesh;
    if (o.isMesh && (o.layers.mask & 1) && !(o.isInstancedMesh && !o.count)) {
      let k = known.get(o);
      if (!k || k.m !== o.material) {
        const mat = kindOf(o);
        k = { m: o.material, mat };
        if (mat !== undefined) known.set(o, k);
      }
      if (k.mat) (dyn ? moving : found).push(o);
    }
    for (const c of o.children) visit(c, dyn);
  };
  const scan = () => { found.length = 0; moving.length = 0; for (const c of scene.children) visit(c, false); };

  const L = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const lastL = new THREE.Vector3();
  const at = new THREE.Vector3(1e9, 0, 0);
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  // La cámara de la luz avanza de a un punto entero del mapa: si no, los bordes hormiguean al caminar.
  const aim = (m, centre) => {
    const px = (m.r * 2) / m.n;
    X.set(0, 1, 0).cross(L).normalize();
    Y.copy(L).cross(X);
    const u = Math.round(centre.dot(X) / px) * px;
    const v = Math.round(centre.dot(Y) / px) * px;
    const w = centre.dot(L) + 95;
    p.set(0, 0, 0).addScaledVector(X, u).addScaledVector(Y, v).addScaledVector(L, w);
    m.cam.matrix.makeBasis(X, Y, L).setPosition(p);
    m.cam.matrixWorld.copy(m.cam.matrix);
    m.cam.matrixWorldInverse.copy(m.cam.matrix).invert();
    m.mat.value.copy(BIAS).multiply(m.cam.projectionMatrix).multiply(m.cam.matrixWorldInverse);
  };
  const swap = [];
  const draw = (m, list) => {
    const was = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    swap.length = 0;
    // (Sin sus hijos: cada malla que proyecta ya está en la lista, y lo demás son luces, halos y huesos.)
    for (const o of list) { swap.push([o.material, o.children]); o.material = known.get(o).mat; o.children = NONE; }
    stage.children = list;
    renderer.autoClear = true;
    renderer.setRenderTarget(m.rt);
    try { renderer.render(stage, m.cam); } finally {
      list.forEach((o, i) => { [o.material, o.children] = swap[i]; });
      stage.children = [];
      renderer.setRenderTarget(was);
      renderer.autoClear = auto;
    }
  };

  let scanT = 0;
  let oldT = 0;
  let k = 1;
  const near = [];
  const api = {
    enabled: true,
    // En pleno uso, si el equipo no da abasto: quedan las sombras de lo quieto y se rehacen menos seguido.
    lite: false,
    stats: { still: 0, moving: 0, redraws: 0 },
    // Adentro de las casitas (que son una maqueta aparte).
    off() { SUN_U.uShK.value.x = SUN_U.uShK.value.y = 0; SUN_U.uShC.value.w = 0; at.set(1e9, 0, 0); },
    refresh() { at.set(1e9, 0, 0); scanT = 0; },
    // Compila los pocos shaders de las sombras junto con los demás, antes del primer cuadro.
    warm() {
      scan();
      const all = [...found, ...moving];
      const was = renderer.getRenderTarget();
      const keep = all.map((o) => o.material);
      renderer.setRenderTarget(maps[0].rt);
      try {
        for (const o of all) o.material = known.get(o).mat;
        return renderer.compileAsync({ traverse: (fn) => all.forEach(fn), traverseVisible: () => {} }, maps[0].cam, stage).catch(() => {});
      } catch { return Promise.resolve(); } finally {
        all.forEach((o, i) => { o.material = keep[i]; });
        renderer.setRenderTarget(was);
      }
    },
    // `P`: tu personaje · `cam`: la cámara. Las posiciones de la escena ya tienen que estar al día.
    update(dt, P, camera) {
      const U = SUN_U.uShK.value;
      // De muy alto (el trineo) no se distinguen: se van.
      const want = api.enabled ? 1 - THREE.MathUtils.smoothstep(camera.position.y - P.y, 26, 44) : 0;
      k += (want - k) * Math.min(1, dt * 4);
      if (k < 0.01) { api.off(); return; }
      L.copy(light.position).normalize();
      scanT -= dt;
      oldT += dt;
      // Un poco adelante de lo que mira la cámara: atrás tuyo no hace falta.
      camera.getWorldDirection(c);
      c.y = 0;
      if (c.lengthSq() > 1e-6) c.normalize();
      // (En la entrada y en los vuelos de cámara, alrededor de donde está ella.)
      const away = camera.position.distanceToSquared(P) > 400;
      c.multiplyScalar(13).add(away ? camera.position : P);
      c.y = P.y;
      const step = api.lite ? 7 : 4.5;
      const turned = L.dot(lastL) < 0.99998;
      if (at.distanceToSquared(c) > step * step || turned || oldT > (api.lite ? 9 : 4)) {
        scan();
        scanT = 0.8;
        oldT = 0;
        at.copy(c);
        lastL.copy(L);
        aim(maps[0], c);
        draw(maps[0], found);
        api.stats.still = found.length;
        api.stats.redraws++;
        SUN_U.uShC.value.set(c.x, c.y, c.z, 1);
      } else if (scanT < 0) { scan(); scanT = 0.8; }
      if (api.lite) U.y = 0;
      else {
        near.length = 0;
        for (const o of moving) {
          let v = o;
          while (v && v.visible) v = v.parent;
          if (v) continue; // se escondió desde la última mirada
          const e = o.matrixWorld.elements;
          if (o.isInstancedMesh || Math.hypot(e[12] - P.x, e[14] - P.z) < R1 + 3) near.push(o);
        }
        aim(maps[1], c.copy(P).setY(P.y + 0.6));
        draw(maps[1], near);
        api.stats.moving = near.length;
        U.y = k;
      }
      U.x = k;
      SUN_U.uShC.value.w = k;
    },
  };
  return api;
}
