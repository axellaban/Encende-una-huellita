// Pasos de cempasúchil: cuando caminás con tu mascota, cada pisada tuya abre una flor de luz en el suelo y cada patita
// deja una más chica. Es el camino de pétalos de Día de Muertos, el que guía a las almas que vuelven: lo van haciendo
// ustedes al andar. Un solo dibujo (instanciado) y todo el movimiento en el shader. Solo o de día se ven apenas.
import * as THREE from 'three';
import { DAY_U } from './daylight.js';

export function createPetalSteps(scene, { max = 90 } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  g.setIndex(q.index);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // x, y, z, giro
  const born = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(-1e3), 3); // nacimiento, tamaño, fuerza
  for (const a of [at, born]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aAt', at);
  g.setAttribute('aBorn', born);
  g.instanceCount = max;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: { value: 0 }, uDay: DAY_U.uDay },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute vec3 aBorn;
      uniform float uTime;
      varying vec2 vP; varying float vAge; varying float vK;
      void main(){
        float age = uTime - aBorn.x;
        vAge = age;
        vK = aBorn.z;
        vP = position.xz * 2.0;
        float open = 1.0 - exp(-age * 5.0);
        float s = age < 0.0 || age > 4.2 ? 0.0 : aBorn.y * (0.35 + 0.65 * open);
        float c = cos(aAt.w), n = sin(aAt.w);
        vec3 p = vec3(position.x * c + position.z * n, 0.0, position.z * c - position.x * n) * s + aAt.xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDay;
      varying vec2 vP; varying float vAge; varying float vK;
      void main(){
        float r = length(vP);
        if (r > 1.0) discard;
        float a = r > 0.001 ? atan(vP.y, vP.x) : 0.0;
        // Tres vueltas de pétalos; la de afuera se abre última.
        float bloom = clamp(vAge * 2.4, 0.0, 1.0);
        float f = 0.0; float shade = 0.0;
        for (int i = 0; i < 3; i++) {
          float k = float(i);
          float R = (0.62 - k * 0.17) * smoothstep(0.0, 1.0, bloom * 1.5 - (2.0 - k) * 0.22);
          float w = 0.5 + 0.5 * cos(a * (11.0 - k * 2.0) + k * 1.7);
          float edge = R * (0.74 + 0.26 * sqrt(w));
          float m = 1.0 - smoothstep(edge - 0.035, edge + 0.01, r);
          shade = mix(shade, 0.45 + 0.4 * w + 0.22 * k, m);
          f = max(f, m);
        }
        float fade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(1.3, 4.1, vAge)) * vK;
        float glow = (1.0 - r) * (1.0 - r) * exp(-vAge * 0.8);
        vec3 petal = mix(vec3(0.62, 0.13, 0.01), vec3(1.0, 0.56, 0.08), clamp(shade, 0.0, 1.0));
        float night = 1.0 - uDay * 0.75;
        vec3 col = petal * f * (0.62 + 0.5 * night * exp(-vAge * 1.2)) + vec3(1.0, 0.45, 0.12) * glow * 0.42 * night;
        gl_FragColor = vec4(col * fade, f * fade * 0.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'pasos-de-luz';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.userData.noSnow = true;
  scene.add(mesh);
  let i = 0;
  let last = -1e3;
  return {
    mesh,
    get lit() { let n = 0; for (let k = 0; k < max; k++) if (mat.uniforms.uTime.value - born.getX(k) < 4) n++; return n; },
    // `power` 0..1. `size` en metros.
    add(x, y, z, size = 0.6, power = 1) {
      if (![x, y, z].every(Number.isFinite)) return;
      at.setXYZW(i, x, y + 0.03, z, Math.random() * 6.28);
      last = mat.uniforms.uTime.value;
      born.setXYZ(i, last, size, power);
      at.needsUpdate = true;
      born.needsUpdate = true;
      i = (i + 1) % max;
    },
    update(t) {
      mat.uniforms.uTime.value = t;
      mesh.visible = t - last < 4.3;
    },
  };
}
