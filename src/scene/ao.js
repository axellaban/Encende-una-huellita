// Sombras de contacto (oclusión ambiental GTAO): oscurecen suave los rincones donde las cosas se tocan
// (el pie del muro, la base de las macetas, debajo de los bancos) y le dan profundidad al jardín.
// Es caro (dibuja la escena otra vez para sacar profundidad y normales): sólo en la compu en Alta.
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

// Lo que no escribe profundidad de verdad (halos, brillos, vidrios, papel transparente, carteles que se
// desvanecen) no tiene que tapar ni recibir sombra: si no, cada halo de luz deja una mancha oscura.
function seeThrough(mat) {
  if (!mat) return true;
  if (Array.isArray(mat)) return mat.some(seeThrough);
  // Lo recortado por su dibujo (hojas, helechos, papel): este pase no lee el recorte y saldrían los cartones enteros.
  if (mat.alphaTest > 0 && mat.map) return true;
  return mat.transparent || mat.depthWrite === false || mat.blending === THREE.AdditiveBlending || mat.visible === false;
}

export function createAO(scene, camera, width, height) {
  const pass = new GTAOPass(scene, camera, width, height, undefined, {
    radius: 0.45,
    distanceExponent: 1.4,
    thickness: 1.2,
    scale: 1.0,
    samples: 12,
    distanceFallOff: 0.9,
  }, {
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 6,
    rings: 2,
    samples: 12,
  });
  pass.blendIntensity = 0.85;
  // La mezcla original multiplica toda la pantalla por la sombra, también las lamparitas, las velas y los
  // faroles: perdían brillo (y el bloom con ellos). Esta lee la imagen y deja intacto lo que emite luz.
  const blend = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, tBeauty: { value: null }, intensity: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tBeauty; uniform float intensity; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tBeauty, vUv);
        float ao = clamp(texture2D(tDiffuse, vUv).r, 0.0, 1.0);
        float l = max(c.r, max(c.g, c.b));
        ao = mix(ao, 1.0, smoothstep(0.85, 1.8, l));
        gl_FragColor = vec4(c.rgb * mix(1.0, ao, intensity), c.a);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  pass.blendMaterial.dispose();
  pass.blendMaterial = blend;
  const render = pass.render;
  pass.render = function (renderer, writeBuffer, readBuffer, ...rest) {
    blend.uniforms.tBeauty.value = readBuffer.texture;
    return render.call(this, renderer, writeBuffer, readBuffer, ...rest);
  };
  const cache = pass._visibilityCache;
  // Igual que la original (puntos y líneas afuera), pero además lo transparente y los sprites.
  pass._overrideVisibility = function () {
    scene.traverse((o) => {
      if (!o.visible) return;
      // `userData.noAO`: mallas que toman su forma en el shader (las alas de los alebrijes): acá saldrían sin doblar, como planchas.
      // Pasto, flores y hojitas (miles de instancias finas) no aportan sombras de contacto y cuestan casi la mitad de este pase.
      if (o.userData.noAO || o.isPoints || o.isLine || o.isLine2 || o.isSprite || (o.isInstancedMesh && (o.userData.total ?? o.count) >= 250) || o.geometry?.isInstancedBufferGeometry || (o.isMesh && seeThrough(o.material))) {
        o.visible = false;
        cache.push(o);
      }
    });
  };
  return pass;
}
