// Que nada tape a tu personaje: lo que queda entre la cámara y él se vuelve calado (un tramado fino) en un círculo
// alrededor suyo. Lo usan el árbol de Navidad, las copas, los arcos de flores y los carteles. Lo que cuelga (papel
// picado, farolitos) además se desvanece entero cuando pasa cerca de la cámara (`hang`).
// No mueve la cámara ni suma dibujos: es un `discard` con un solo juego de valores para todos los materiales.
import * as THREE from 'three';

// x, y: tu personaje en píxeles del lienzo; z: radio del círculo en píxeles (0 = apagado); w: a qué distancia está.
export const uPeek = { value: new THREE.Vector4(0, 0, 0, 0) };
const p = new THREE.Vector3();
const size = new THREE.Vector2();
export function updatePeek(renderer, camera, target, on) {
  if (!on) { uPeek.value.z = 0; return; }
  camera.updateMatrixWorld();
  const d = p.copy(target).applyMatrix4(camera.matrixWorldInverse).z * -1;
  p.copy(target).project(camera);
  renderer.getDrawingBufferSize(size);
  if (!(d > 0.6) || !Number.isFinite(p.x)) { uPeek.value.z = 0; return; }
  uPeek.value.set((p.x * 0.5 + 0.5) * size.x, (p.y * 0.5 + 0.5) * size.y, size.y * Math.min(0.34, 1.35 / d), d);
}

export function peek(mat, { hang = false } = {}) {
  if (mat.userData.peek) return mat;
  mat.userData.peek = true;
  const prev = mat.onBeforeCompile;
  const own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  const prevStr = prev.toString();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uPeek = uPeek;
    sh.fragmentShader = `uniform vec4 uPeek;\n${sh.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uPeek.z > 0.0) {
        float pkD = 1.0 / gl_FragCoord.w;
        float pkR = distance(gl_FragCoord.xy, uPeek.xy) / uPeek.z;
        float pk = (1.0 - smoothstep(0.55, 1.0, pkR)) * (1.0 - smoothstep(uPeek.w - 1.4, uPeek.w - 0.5, pkD));
        ${hang ? 'pk = max(pk, (1.0 - smoothstep(uPeek.w * 0.3, uPeek.w * 0.56, pkD)) * 0.97);' : 'pk = max(pk, 1.0 - smoothstep(0.5, 1.6, pkD));'}
        // Tramado de Jimenez: parejo y sin dibujo que se note; el suavizado de bordes lo termina de mezclar.
        if (pk > 0.02 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) < pk) discard;
      }`);
  };
  mat.customProgramCacheKey = () => `${own ? own.call(mat) : prevStr}|asomo${hang ? 'h' : ''}`;
  return mat;
}
