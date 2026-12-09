// Nivel Ultra (sólo escritorio): lo que se suma sobre "Alta".
// Se carga con import() dinámico desde main.js, así que en el celular ni se descarga.
//
// - Paquete de superficies horneado en Blender (blender/bake_surfaces.py): relieve, brillo y oclusión de
//   la madera, el piso, la piedra, los azulejos y el suelo, más el detalle de claro/oscuro que se
//   multiplica sobre los canvas (eso lo hace textures.js antes de armar la escena).
// - Cielo horneado en Blender (blender/bake_env.py) como luz y reflejos ambientes.
// - Oclusión ambiental en pantalla (GTAO) y un pase de color (viñeta y tonos).
//
// Si algo del paquete no carga, todo queda como en "Alta" (loadPack devuelve null).
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { setSurfacePack } from '../scene/textures.js';

const BASE = `${import.meta.env.BASE_URL}ultra/`;

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Descarga todo el paquete. Hay que esperarlo ANTES de armar el jardín: las texturas de canvas se dibujan
// con el detalle encima.
export async function loadPack() {
  try {
    const manifest = await (await fetch(`${BASE}manifest.json`)).json();
    const keys = Object.keys(manifest);
    const pack = {};
    await Promise.all(keys.map(async (key) => {
      const [d, n, orm] = await Promise.all(['d', 'n', 'orm'].map((s) => loadImage(`${BASE}${key}.${s}.webp`)));
      pack[key] = { d, n, orm, gain: manifest[key].gain || 1 };
    }));
    const env = await new HDRLoader().loadAsync(`${BASE}env.hdr`).catch(() => null);
    setSurfacePack(pack);
    return { pack, env };
  } catch {
    return null;
  }
}

// ---------- materiales ----------
// Cambia los materiales Lambert de las superficies horneadas por Standard con relieve y brillo.
// Se llama una vez armado el jardín.
export function applySurfaces(scene, { pack, env }, renderer) {
  const dataTex = new Map();
  const matCache = new Map();
  const asData = (img, src) => {
    // Una textura por (imagen, repetición): normales y ORM comparten la misma transformación que el color.
    const k = `${img.src}|${src.repeat.x}|${src.repeat.y}|${src.offset.x}|${src.offset.y}`;
    if (!dataTex.has(k)) {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.copy(src.repeat);
      t.offset.copy(src.offset);
      t.rotation = src.rotation;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      dataTex.set(k, t);
    }
    return dataTex.get(k);
  };
  const upgrade = (m) => {
    if (matCache.has(m)) return matCache.get(m);
    let out = m;
    const surface = m.isMeshLambertMaterial ? m.map?.userData?.surface : null;
    const s = surface && pack[surface];
    if (s?.n && s?.orm) {
      out = new THREE.MeshStandardMaterial();
      THREE.Material.prototype.copy.call(out, m);
      out.color.copy(m.color).multiplyScalar(s.gain);
      out.map = m.map;
      out.emissive.copy(m.emissive);
      out.emissiveIntensity = m.emissiveIntensity;
      out.vertexColors = m.vertexColors;
      out.flatShading = m.flatShading;
      out.normalMap = asData(s.n, m.map);
      out.normalScale.set(1, 1);
      out.aoMap = out.roughnessMap = out.metalnessMap = asData(s.orm, m.map);
      out.aoMapIntensity = 1;
      out.roughness = 1;
      out.metalness = 1; // la tabla vale 0 en el canal B: el azulejo no es metal
      out.envMapIntensity = 1;
    }
    matCache.set(m, out);
    return out;
  };
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(upgrade) : upgrade(o.material);
  });
}

// ---------- cielo ambiente ----------
export function applyEnvironment(scene, renderer, { env }) {
  if (!env) return;
  env.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(env).texture;
  // El jardín ya tiene sus propias luces: esto sólo aporta ambiente y reflejos.
  scene.environmentIntensity = 0.7;
  pmrem.dispose();
  env.dispose();
}

// ---------- pantalla ----------
// Oclusión ambiental sin las luces, brillos y partículas: sólo la geometría sólida cuenta.
class CleanGTAO extends GTAOPass {
  _renderOverride(...args) {
    const hidden = [];
    this.scene.traverseVisible((o) => {
      const m = o.material;
      if (o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.blending === THREE.AdditiveBlending))) hidden.push(o);
    });
    hidden.forEach((o) => { o.visible = false; });
    super._renderOverride(...args);
    hidden.forEach((o) => { o.visible = true; });
  }
}

export function createAO(scene, camera, width, height) {
  const pass = new CleanGTAO(scene, camera, width, height);
  pass.output = GTAOPass.OUTPUT.Default;
  pass.blendIntensity = 0.9;
  pass.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.4, thickness: 1.2, scale: 1.3, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false });
  pass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 12 });
  return pass;
}

// Último toque de color: una viñeta suave y un viraje cálido en las luces y violeta en las sombras.
// Va después de OutputPass (ya en sRGB). Sin pow() de bases negativas ni divisiones: no genera NaN.
export function createGrade() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, vignette: { value: 0.3 }, warm: { value: 0.045 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette; uniform float warm; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        // sombras hacia el violeta, luces hacia el cálido
        vec3 shadow = vec3(-0.35, -0.2, 0.6);
        vec3 light = vec3(0.7, 0.2, -0.6);
        vec3 tint = mix(shadow, light, clamp(l, 0.0, 1.0)) * warm;
        // pequeña curva en S para dar más cuerpo sin quemar
        vec3 col = clamp(c.rgb + tint, 0.0, 1.0);
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
        vec2 q = vUv - 0.5;
        float v = 1.0 - vignette * dot(q, q) * 2.2;
        gl_FragColor = vec4(col * clamp(v, 0.0, 1.0), c.a);
      }`,
  });
}
