// Verte en el espejo: tu personaje y tu mascota, patas para arriba, en el hielo y en el lago de las constelaciones.
// Son las mismas mallas (misma geometría, mismos huesos, mismas texturas) dibujadas otra vez del otro lado del agua: nada se
// anima dos veces. El truco está en la profundidad: el reflejo queda por abajo del suelo y el suelo lo taparía, así que cada
// punto se dibuja a la altura del agua (donde la mirada la cruza). Así lo tapa lo que está adelante y no lo tapa el piso.
import * as THREE from 'three';

const U = { uMirY: { value: 0 }, uMirK: { value: 0 }, uMirW: { value: 0 }, uMirT: { value: 0 } };

const VERT = /* glsl */ `
    {
      // Hacia dónde mira la cámara en este punto y dónde corta el agua.
      vec3 mrV = vec3(gl_Position.x / projectionMatrix[0][0], gl_Position.y / projectionMatrix[1][1], -gl_Position.w);
      vec3 mrD = vec3(dot(viewMatrix[0].xyz, mrV), dot(viewMatrix[1].xyz, mrV), dot(viewMatrix[2].xyz, mrV));
      vMirB = uMirY - (cameraPosition.y + mrD.y);
      float mrS = clamp((uMirY - cameraPosition.y) / min(mrD.y, -1e-3), 0.0, 1.0);
      float mrW = max(gl_Position.w * mrS, 0.05);
      float mrZ = -projectionMatrix[2][2] + projectionMatrix[3][2] / mrW;
      // Entre las partes del mismo reflejo, la de adelante gana (dentro de un pelito de profundidad).
      mrZ += (clamp((gl_Position.w - mrW) * 0.12, 0.0, 1.0) * 0.5 - 0.9) * 0.16 / (mrW * mrW);
      gl_Position.x += (sin(vMirB * 7.0 - uMirT * 1.7) + sin(vMirB * 17.0 + uMirT * 2.6) * 0.4) * uMirW * min(vMirB, 1.5) * projectionMatrix[0][0];
      gl_Position.z = mrZ * gl_Position.w;
    }
  `;
const FRAG = /* glsl */ `
    if (vMirB < 0.0) discard;
    gl_FragColor.rgb *= vec3(0.62, 0.72, 0.9);
    gl_FragColor.a = uMirK * (1.0 - smoothstep(0.35, 2.7, vMirB));
  `;
const tail = (src, add) => { const i = src.lastIndexOf('}'); return `${src.slice(0, i)}${add}}`; };
const patch = (sh) => {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = tail(`varying float vMirB; uniform float uMirY; uniform float uMirW; uniform float uMirT;\n${sh.vertexShader}`, VERT);
  sh.fragmentShader = tail(`varying float vMirB; uniform float uMirK;\n${sh.fragmentShader}`, FRAG);
};
function mirrorMat(src) {
  const m = src.clone();
  m.transparent = true;
  m.depthWrite = true;
  m.userData = { ...src.userData };
  if (src.isShaderMaterial) {
    m.uniforms = src.uniforms; // los mismos: se mueven juntos
    patch(m);
    return m;
  }
  const own = Object.prototype.hasOwnProperty.call(src, 'customProgramCacheKey');
  m.onBeforeCompile = (sh, r) => { src.onBeforeCompile(sh, r); patch(sh); };
  m.customProgramCacheKey = () => `${own ? src.customProgramCacheKey() : src.onBeforeCompile.toString()}|reflejo`;
  return m;
}

export function createReflections(scene) {
  const group = new THREE.Group();
  group.name = 'reflejos';
  group.matrixAutoUpdate = false;
  group.visible = false;
  scene.add(group);
  const M = new THREE.Matrix4();
  const mats = new Map(); // material → su copia de espejo
  let twins = []; // { src, twin }
  let sig = '';
  let checkT = 0;

  function twinOf(o) {
    let mat;
    if (Array.isArray(o.material)) mat = o.material.map(get); else mat = get(o.material);
    let t;
    if (o.isSkinnedMesh) {
      t = new THREE.SkinnedMesh(o.geometry, mat);
      t.bindMode = 'detached';
      t.skeleton = o.skeleton;
      t.bindMatrix.copy(o.bindMatrix);
      t.updateMatrixWorld = () => { t.matrixWorld.copy(M); t.bindMatrixInverse.identity(); };
    } else {
      t = new THREE.Mesh(o.geometry, mat);
      t.updateMatrixWorld = () => { t.matrixWorld.multiplyMatrices(M, o.matrixWorld); };
    }
    t.matrixAutoUpdate = false;
    t.frustumCulled = false;
    t.renderOrder = 3;
    t.raycast = () => {};
    t.onBeforeRender = o.onBeforeRender;
    t.userData.noSnow = t.userData.noSun = t.userData.noAO = true;
    return t;
  }
  function get(m) {
    let c = mats.get(m);
    if (!c) mats.set(m, (c = mirrorMat(m)));
    return c;
  }
  const solid = (m) => m && !m.transparent && m.depthWrite && m.visible && m.blending === THREE.NormalBlending;
  const listOf = (roots) => {
    const out = [];
    for (const r of roots) r?.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && solid(Array.isArray(o.material) ? o.material[0] : o.material)) out.push(o); });
    return out;
  };
  return {
    group,
    get on() { return group.visible; },
    // Rehace la lista si cambió algo (te sacaste el gorro, agarraste la taza, sacaste a pasear a otra mascota).
    sync(roots) {
      const list = listOf(roots);
      const s = list.map((o) => o.id + ':' + (Array.isArray(o.material) ? o.material[0].id : o.material.id)).join();
      if (s === sig) return false;
      sig = s;
      const keep = new Map(twins.map((t) => [t.src, t]));
      for (const t of twins) group.remove(t.twin);
      twins = list.map((src) => {
        const old = keep.get(src);
        const k = old && old.mat === src.material ? old : { src, mat: src.material, twin: twinOf(src) };
        group.add(k.twin);
        return k;
      });
      return true;
    },
    // `k`: cuánto se ve; `y`: altura del agua; `wave`: cuánto lo quiebran las olitas.
    update(dt, t, roots, y, k, wave) {
      U.uMirY.value = y;
      U.uMirW.value = wave;
      U.uMirT.value = t % 600;
      U.uMirK.value += (k - U.uMirK.value) * Math.min(1, dt * 4);
      group.visible = U.uMirK.value > 0.015;
      if (!group.visible) return;
      M.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
      if ((checkT -= dt) < 0) { checkT = 0.7; this.sync(roots); }
      for (const w of twins) w.twin.visible = w.src.visible;
    },
  };
}
