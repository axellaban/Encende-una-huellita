// Nivel Ultra (sólo escritorio): lo que se suma sobre "Alta".
// Se carga con import() dinámico desde main.js, así que en el celular ni se descarga.
//
// - Paquete de superficies horneado en Blender (blender/bake_surfaces.py): relieve, brillo y oclusión de
//   la madera, el piso, la piedra, los azulejos y el suelo, más el detalle de claro/oscuro que se
//   multiplica sobre los canvas (eso lo hace textures.js antes de armar la escena).
// - Cielo horneado en Blender (blender/bake_env.py) como luz y reflejos ambientes.
// - Un pase de color final (viñeta y tonos). La oclusión de contacto ya la trae "Alta" (scene/ao.js).
//
// Si algo del paquete no carga, todo queda como en "Alta" (loadPack devuelve null).
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { setSurfacePack } from '../scene/textures.js';
import { readPack } from '../meshpack.js';

// Con ?v= (la huella de los archivos, vite.config.js) se guardan un año en el navegador.
const at = (file) => `${import.meta.env.BASE_URL}ultra/${file}?v=${__ULTRA_V__}`;

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// ---------- modelos horneados ----------
// models.bin (blender/bake_models.py y después scripts/empaquetar-ultra.mjs, que lo achica; lo lee meshpack.js).
// Cada pieza trae posiciones, normales (con filos duros), la oclusión ambiental por vértice y los triángulos.
// La oclusión va como color de vértice: los materiales que la usan necesitan `vertexColors: true` (y se clonan,
// nunca se prende en uno compartido: sin atributo de color sale negro).
// `grain: 'x'`: la veta (las rayas verticales del canvas) corre a lo largo de x, como en una tabla de banco.
const UV_BOX = new Map([['gate_pillar', {}], ['lift_front', {}], ['lift_door', {}], ['bench', { grain: 'x' }], ['hall_post', {}], ['hall_beam', {}], ['hall_pole', {}], ['easel_legs', {}], ['batten', {}]]);

// Piezas torneadas con textura que da la vuelta: u por el ángulo (n repeticiones), v por la altura.
const UV_CYL = new Map([['fountain', { n: 10, k: 1.2 }], ['pot', { n: 3, k: 1.8 }]]);
function cylUV(g, n, k) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2) + 0.5) * n;
    uv[i * 2 + 1] = p.getY(i) * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function boxUV(g, k, grain) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    let u;
    let v;
    if (grain === 'x') {
      if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
      else if (ay >= az) { u = p.getZ(i); v = p.getX(i); }
      else { u = p.getY(i); v = p.getX(i); }
    } else if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * k;
    uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

async function loadKit() {
  try {
    const parts = readPack(await (await fetch(at('models.bin'))).arrayBuffer());
    const kit = {};
    for (const [name, e] of Object.entries(parts)) {
      if (name.endsWith('#2')) continue;
      // `pieza#2`: los triángulos del segundo material (grupo 1), atrás de los del primero (grupo 0).
      const two = parts[`${name}#2`];
      const nv = e.position.length / 3;
      const join = (A, B) => { if (!B) return A; const o = new A.constructor(A.length + B.length); o.set(A); o.set(B, A.length); return o; };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(join(e.position, two?.position), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(join(e.normal, two?.normal), (v) => v / 127), 3));
      // La oclusión pura deja muy negros los huecos: se levanta un poco (la luz ambiente nunca es cero).
      const col = join(e.color, two?.color);
      for (let i = 0; i < col.length; i++) col[i] = Math.round(255 * (0.3 + 0.7 * col[i] / 255));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
      g.setIndex(new THREE.BufferAttribute(join(Uint32Array.from(e.index), two && Uint32Array.from(two.index, (v) => v + nv)), 1));
      if (two) {
        g.addGroup(0, e.index.length, 0);
        g.addGroup(e.index.length, two.index.length, 1);
      }
      // Las piezas con textura de canvas no traen UV: se proyectan en caja, en metros (1 repetición cada 1,5 m).
      if (UV_BOX.has(name)) boxUV(g, 1 / 1.5, UV_BOX.get(name).grain);
      else if (UV_CYL.has(name)) cylUV(g, UV_CYL.get(name).n, UV_CYL.get(name).k);
      g.computeBoundingSphere();
      kit[name] = g;
    }
    return kit;
  } catch {
    return null;
  }
}

// Descarga todo el paquete. Hay que esperarlo ANTES de armar el jardín: las texturas de canvas se dibujan
// con el detalle encima.
export async function loadPack() {
  try {
    // Todo a la vez (antes eran cuatro tandas, una atrás de la otra).
    const rest = Promise.all([new HDRLoader().loadAsync(at('env.hdr')).catch(() => null), loadKit(), loadHallLight()]);
    const manifest = await (await fetch(at('manifest.json'))).json();
    const pack = {};
    await Promise.all(Object.keys(manifest).map(async (key) => {
      const [d, n, orm] = await Promise.all(['d', 'n', 'orm'].map((s) => loadImage(at(`${key}.${s}.webp`))));
      pack[key] = { d, n, orm, gain: manifest[key].gain || 1 };
    }));
    const [env, kit, hallLight] = await rest;
    setSurfacePack(pack);
    return { pack, env, kit, hallLight };
  } catch {
    return null;
  }
}

// ---------- luz horneada del salón ----------
// blender/bake_hall_light.py: oclusión del cielo (se multiplica sobre el piso) y rebote cálido de velas y faroles
// contra el muro y el mantel (se suma). Si algo falta, el salón queda como en "Alta".
async function loadHallLight() {
  try {
    const [meta, ao, gi] = await Promise.all([
      fetch(at('hall_light.json')).then((r) => r.json()),
      loadImage(at('hall_ao.webp')),
      loadImage(at('hall_gi.webp')),
    ]);
    if (!ao || !gi) return null;
    const tex = (img) => {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    };
    return { size: meta.size, scale: meta.scale, ao: tex(ao), gi: tex(gi) };
  } catch {
    return null;
  }
}

// Un disco sobre el piso del salón (centro `center`, radio `radius`) que MULTIPLICA lo que ya hay: la oclusión
// oscurece los rincones (muro, pilares, ofrenda) y el rebote cálido tiñe el piso junto al muro y la ofrenda sin
// borrar la veta de la madera (sumar un color liso lo lavaba). El mapa mira a -Z en la fila de arriba.
export function createHallLight(scene, light, center, radius, y = 0.185) {
  const geo = new THREE.CircleGeometry(radius, 72).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAO: { value: light.ao }, uGI: { value: light.gi } },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = vec2(position.x / ${light.size.toFixed(3)} + 0.5, 0.5 - position.z / ${light.size.toFixed(3)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform sampler2D uAO; uniform sampler2D uGI; varying vec2 vUv;
      void main() {
        float o = mix(1.0, texture2D(uAO, vUv).r, 0.8);
        float g = texture2D(uGI, vUv).r;
        g = g * g;
        vec3 warm = vec3(1.0, 0.55, 0.22) * g * 1.1;
        gl_FragColor = vec4(vec3(o) * (vec3(1.0) + warm), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(center.x, y, center.z);
  m.frustumCulled = false;
  m.renderOrder = 1;
  scene.add(m);
  return m;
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
      out.emissiveMap = m.emissiveMap; // sin esto, el emisivo blanco de las maderas se vuelve un brillo parejo (paredes lavadas)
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
      // `Material.copy` no trae el código propio del material: sin esto el suelo perdía el cauce y tapaba el río del jardín.
      if (Object.hasOwn(m, '_hook')) out.onBeforeCompile = m.onBeforeCompile;
      if (Object.hasOwn(m, 'customProgramCacheKey')) out.customProgramCacheKey = m.customProgramCacheKey;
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
