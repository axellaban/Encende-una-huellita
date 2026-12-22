// El reflejo de verdad en el agua: una copia chiquita (un cuarto del tamaño) de lo que se acaba de dibujar. En el cuadro
// siguiente, cada punto del agua busca ahí lo que tiene enfrente (la otra orilla, los árboles, la gente, los faroles) y lo
// muestra quebrado por las olitas. No se dibuja el mundo dos veces: es un rectángulo chico, y sólo mientras haya agua a la
// vista. Sin composer (calidad Ahorro) queda el cielo calculado de siempre.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { uPeek } from './peek.js';

export const MIRROR_U = {
  uScene: { value: null },
  uSceneVP: { value: new THREE.Matrix4() },
  uSceneK: { value: new THREE.Vector4(0, 0.5, 0.5, 0.1) }, // prendido, tu personaje en la pantalla (0..1) y su radio
  uSceneA: { value: 1 }, // ancho / alto
};
let wanted = 0;
// Toda malla de agua que lo use avisa cuando se dibuja.
export const wantsMirror = (mesh) => { mesh.onBeforeRender = () => { wanted = 3; }; return mesh; };

export const MIRROR_GLSL = /* glsl */ `
  uniform sampler2D uScene; uniform mat4 uSceneVP; uniform vec4 uSceneK; uniform float uSceneA;
  // W: el punto del agua; R: hacia dónde rebota la mirada; D: a cuántos metros (en el suelo) está lo de enfrente.
  vec3 wtMirror(vec3 W, vec3 R, float D, vec3 sky){
    if (uSceneK.x < 0.5) return sky;
    vec4 c = uSceneVP * vec4(W + R * (D / max(length(R.xz), 0.2)), 1.0);
    if (c.w < 0.5) return sky;
    vec2 s = c.xy / c.w * 0.5 + 0.5;
    vec2 b = smoothstep(vec2(0.0), vec2(0.1, 0.04), s) * (1.0 - smoothstep(vec2(0.9, 0.84), vec2(1.0), s));
    // Tu personaje está adelante, no enfrente: ahí se ve el cielo.
    float me = smoothstep(0.75, 1.1, length((s - uSceneK.yz) * vec2(uSceneA, 1.0)) / uSceneK.w);
    return mix(sky, min(texture2D(uScene, s).rgb, vec3(4.0)), b.x * b.y * me * 0.92);
  }
`;

export function createGrabPass(camera) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const pass = new Pass();
  pass.needsSwap = false;
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    // Cuatro muestras repartidas: al achicar no titila.
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0);
        c += min(texture2D(tDiffuse, vUv + uPx).rgb, vec3(8.0)); c += min(texture2D(tDiffuse, vUv - uPx).rgb, vec3(8.0));
        c += min(texture2D(tDiffuse, vUv + vec2(uPx.x, -uPx.y)).rgb, vec3(8.0)); c += min(texture2D(tDiffuse, vUv + vec2(-uPx.x, uPx.y)).rgb, vec3(8.0));
        gl_FragColor = vec4(c * 0.25, 1.0); }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(mat);
  pass.rt = MIRROR_U.uScene.rt = rt;
  pass.setSize = (w, h) => {
    rt.setSize(Math.max(2, Math.round(w / 4)), Math.max(2, Math.round(h / 4)));
    mat.uniforms.uPx.value.set(1 / w, 1 / h);
    MIRROR_U.uSceneA.value = w / h;
    pass.h = h;
    pass.w = w;
  };
  pass.render = (renderer, write, read) => {
    if (wanted <= 0) { MIRROR_U.uSceneK.value.x = 0; return; }
    wanted--;
    mat.uniforms.tDiffuse.value = read.texture;
    renderer.setRenderTarget(rt);
    quad.render(renderer);
    MIRROR_U.uScene.value = rt.texture;
    MIRROR_U.uSceneVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const k = uPeek.value;
    const on = k.z > 0;
    MIRROR_U.uSceneK.value.set(1, on ? k.x / pass.w : 0.5, on ? k.y / pass.h : 0.5, on ? (k.z / pass.h) * 0.62 : 1e-3);
  };
  pass.dispose = () => { rt.dispose(); mat.dispose(); quad.dispose(); };
  return pass;
}
