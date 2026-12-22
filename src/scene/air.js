// El aire del jardín (sólo nivel Ultra): polen y motas de luz que van con el viento, y pétalos y hojitas que las
// ráfagas levantan y hacen girar. Todo se mueve en la GPU, alrededor de la cámara (un dibujo por cosa).
// El viento es el mismo campo que mueve el pasto y las copas (`windGust` en world.js), con la misma dirección.
import * as THREE from 'three';
import { uTime } from './world.js';

const GUST = `float windGust(vec2 p, float t){
  float w = dot(p, vec2(0.82, 0.57));
  float s = dot(p, vec2(-0.57, 0.82));
  float front = sin(w * 0.11 - t * 0.5 + sin(s * 0.06 + t * 0.07) * 1.3) * 0.5 + 0.5;
  front = front * front * (3.0 - 2.0 * front);
  float ripple = sin(w * 0.55 - t * 2.1 + s * 0.12) * 0.5 + 0.5;
  return front * 0.72 + ripple * 0.28 * (0.35 + front);
}`;

export function createAir(scene, pixelRatio = 1) {
  const uCam = { value: new THREE.Vector3() };
  const uFade = { value: 1 };
  const group = new THREE.Group();

  // ---------- polen: motas doradas que flotan y avanzan con el viento ----------
  {
    const N = 300;
    const BOX = new THREE.Vector3(30, 9, 30);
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
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uCam, uBox: { value: BOX }, uPx: { value: pixelRatio }, uFade },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uPx; uniform float uFade;
        attribute float aSeed; varying float vA;
        ${GUST}
        void main(){
          vec3 p = position;
          vec2 dir = vec2(0.82, 0.57);
          // Avanza con el viento; cuanto más fuerte la ráfaga en su lugar, más rápido.
          float g = windGust(p.xz + dir * uTime * 2.0, uTime);
          p.xz += dir * (uTime * 0.35 + g * 3.0 + sin(uTime * 0.6 + aSeed * 40.0) * 0.8);
          p.y += sin(uTime * 0.5 + aSeed * 31.0) * 0.6 + g * 0.5;
          p.x += sin(uTime * 1.3 + aSeed * 90.0) * 0.12 * (0.3 + g);
          p = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          float tw = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uTime * (0.8 + aSeed * 1.6) + aSeed * 70.0), 2.0);
          vA = tw * smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(9.0, 14.0, d)) * uFade;
          gl_PointSize = (1.6 + aSeed * 2.2) * uPx * clamp(5.5 / max(d, 0.5), 0.5, 2.0);
        }`,
      fragmentShader: `varying float vA;
        void main(){
          float r = length(gl_PointCoord - 0.5);
          float a = 1.0 - smoothstep(0.0, 0.5, r);
          gl_FragColor = vec4(vec3(1.55, 1.2, 0.62), a * a * vA * 0.7);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    group.add(pts);
  }

  // ---------- pétalos y hojitas que giran en las ráfagas ----------
  {
    const N = 150;
    const BOX = new THREE.Vector3(36, 10, 36);
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('uv', quad.attributes.uv);
    const base = new Float32Array(N * 3);
    const seed = new Float32Array(N * 4);
    const col = new Float32Array(N * 3);
    const palette = ['#ff9a2e', '#ffb347', '#e9a2c6', '#b69cf0', '#ff7a8a', '#7fae5a', '#a8c26a'].map((c) => new THREE.Color(c));
    for (let i = 0; i < N; i++) {
      base[i * 3] = Math.random() * BOX.x;
      base[i * 3 + 1] = Math.random() * BOX.y;
      base[i * 3 + 2] = Math.random() * BOX.z;
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
      palette[Math.floor(Math.random() * palette.length)].toArray(col, i * 3);
    }
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 3));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    geo.instanceCount = N;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uCam, uBox: { value: BOX }, uFade },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uFade;
        attribute vec3 aBase; attribute vec4 aSeed; attribute vec3 aCol; varying vec2 vUv; varying vec3 vC; varying float vA; varying float vShade;
        ${GUST}
        mat3 axisAngle(vec3 a, float t){
          float c = cos(t), s = sin(t), k = 1.0 - c;
          return mat3(k * a.x * a.x + c, k * a.x * a.y + s * a.z, k * a.x * a.z - s * a.y,
                      k * a.x * a.y - s * a.z, k * a.y * a.y + c, k * a.y * a.z + s * a.x,
                      k * a.x * a.z + s * a.y, k * a.y * a.z - s * a.x, k * a.z * a.z + c);
        }
        void main(){
          vec2 dir = vec2(0.82, 0.57);
          vec3 p = aBase;
          float g = windGust(p.xz + dir * uTime * 2.0, uTime);
          // Caen despacio, y en la ráfaga suben y corren con el viento.
          p.y -= uTime * (0.16 + aSeed.x * 0.2) - g * 1.2 * sin(uTime * 0.7 + aSeed.y * 20.0);
          p.xz += dir * (uTime * (0.25 + aSeed.y * 0.3) + g * 4.0 + 1.5 * sin(uTime * 0.4 + aSeed.z * 30.0));
          p += vec3(sin(uTime * 1.7 + aSeed.w * 30.0) * 0.35, sin(uTime * 2.3 + aSeed.z * 17.0) * 0.12, cos(uTime * 1.9 + aSeed.x * 23.0) * 0.35) * (0.4 + g);
          p = uCam + mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
          // Giran sobre un eje que cambia de a poco (más rápido en la ráfaga).
          vec3 ax = normalize(vec3(sin(aSeed.x * 40.0 + uTime * 0.3), 0.6 + aSeed.y, cos(aSeed.z * 40.0 - uTime * 0.25)));
          mat3 R = axisAngle(ax, uTime * (1.8 + aSeed.w * 2.6) * (0.6 + g) + aSeed.z * 20.0);
          float sz = 0.07 + aSeed.w * 0.07;
          vec3 local = R * vec3(position.x * sz * 1.25, position.y * sz, 0.0);
          vec4 mv = viewMatrix * vec4(p + local, 1.0);
          gl_Position = projectionMatrix * mv;
          vUv = uv;
          vC = aCol;
          vShade = 0.65 + 0.35 * abs((R * vec3(0.0, 0.0, 1.0)).y);
          float d = -mv.z;
          vA = smoothstep(0.6, 1.6, d) * (1.0 - smoothstep(11.0, 17.0, d)) * uFade;
        }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vA; varying float vShade;
        void main(){
          vec2 q = (vUv - 0.5) * 2.0;
          float e = length(vec2(q.x * 0.95, q.y * (q.y > 0.0 ? 0.8 : 1.15) + 0.0));
          float shape = 1.0 - smoothstep(0.78, 1.0, e);
          if (shape < 0.02 || vA < 0.01) discard;
          // Una nervadura clarita al medio.
          float vein = 1.0 - smoothstep(0.0, 0.1, abs(q.x));
          vec3 c = vC * (0.5 + 0.28 * vShade) + vec3(0.22, 0.17, 0.12) * (0.3 + vShade * 0.5) + vein * 0.06;
          gl_FragColor = vec4(c, shape * vA * 0.95);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    group.add(mesh);
  }

  group.renderOrder = 4;
  scene.add(group);
  return {
    update(camPos) { uCam.value.copy(camPos); },
    set visible(v) { group.visible = v; },
    // 0..1: para bajarlo cuando se está lejos del suelo (los pisos del cielo).
    set fade(v) { uFade.value = v; },
  };
}
