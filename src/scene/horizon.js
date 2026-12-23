// El horizonte del mundo infinito: el suelo que llega hasta el fondo y la cordillera lejana. Lo usan la Navidad (navidad.js)
// y el resto del año (wilds.js).
import * as THREE from 'three';
import { uTime } from './world.js';
import { uFrost } from './flora.js';
import { DAY_U, DAY_GLSL } from './daylight.js';

export const MOON = new THREE.Vector3(-150, 150, -300); // donde está la luna en world.js

// El suelo llega hasta el horizonte (volando alto se veía el borde) y las colinas y el pueblito pintado que iban con la
// cámara se esconden: hay montañas, lomas y casas de verdad (mountains.js, village.js).
export function widenGround(world, R = 1400) {
  world.ground.traverse((o) => {
    // Sólo el disco grande del suelo: el camino y la plazoleta también se llaman 'ground' (la plazoleta tiene el giro
    // horneado en la geometría: cambiarle la geometría la paraba como una pared de 1400 m que cruzaba el árbol).
    const p = o.geometry?.parameters;
    if (o.name === 'ground' && o.isMesh && !o.userData.wide && o.geometry?.type === 'CircleGeometry' && p?.radius >= 200) {
      o.userData.wide = true;
      o.geometry.dispose();
      o.geometry = new THREE.CircleGeometry(R, 96);
      // Misma baldosa de 8 m (el suelo se corre de a 8 m: así no se nota el salto).
      if (o.material.map) o.material.map.repeat.set((R * 2) / 8, (R * 2) / 8);
    }
    if (o.name === 'colinas' && o.parent) o.parent.visible = false;
  });
}

// ---------- la cordillera nevada del horizonte ----------
// El último telón: montañas enormes y muy lejanas (a 805-865 m) con las cumbres nevadas, iluminadas por la luna y con un
// reflejo verde de la aurora del lado norte. Van con la cámara (como el cielo), pero tan lejos y con tanta bruma que no
// se nota: las montañas de verdad, que sí se alcanzan, están adelante (mountains.js). Sin niebla de three.
export function createFarRange(root, tier, fogColor) {
  const low = tier.grass < 10000;
  const N = low ? 34 : 54;
  const rnd = (() => { let q = 9871; return () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; })();
  const pos = [];
  const aux = [];
  const idx = [];
  const RS = low ? 18 : 28;
  const HS = low ? 7 : 10;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
    const R = (low ? 805 : 1260) + rnd() * 80;
    const cx = Math.sin(a) * R;
    const cz = Math.cos(a) * R;
    // Más altas hacia el norte (detrás del salón, donde está la aurora).
    const north = Math.max(0, -Math.cos(a));
    // Pocas muy altas y muchas bajas (parejas parecían una sierra de papel).
    const H = (24 + rnd() ** 2.4 * 74 + north * 30) * (low ? 2.5 : 3.7);
    const B = H * (0.95 + rnd() * 0.5);
    const seed = rnd() * 100;
    const ridge = 3 + Math.floor(rnd() * 3);
    const at = (ii, jj) => {
      const t = jj / HS;
      const an = (ii / RS) * Math.PI * 2;
      const crest = 1 - Math.abs(Math.sin((an * ridge + seed + 0.5 * Math.sin(an * 2 + t * 2.4)) * 0.5));
      const rad = B * ((1 - t) ** 1.2 + 0.04 * Math.sin(t * 8 + seed + an) * t * (1 - t) * 4) * (0.78 + 0.36 * crest * crest + 0.07 * Math.sin(an * 7 + seed * 2 + t * 4));
      return [cx + Math.cos(an) * rad, -6 + t * (H + 6), cz + Math.sin(an) * rad];
    };
    // Anillos de vértices compartidos (las laderas salen suaves y no como pirámides de papel) y la cumbre.
    const o = pos.length / 3;
    for (let jj = 0; jj < HS; jj++) for (let ii = 0; ii < RS; ii++) { pos.push(...at(ii, jj)); aux.push(H, seed); }
    pos.push(...at(0, HS));
    aux.push(H, seed);
    const vert = (ii, jj) => (jj === HS ? o + HS * RS : o + jj * RS + (ii % RS));
    for (let jj = 0; jj < HS; jj++) {
      for (let ii = 0; ii < RS; ii++) {
        const A = vert(ii, jj); const Bq = vert(ii + 1, jj); const D = vert(ii, jj + 1);
        idx.push(A, D, Bq);
        if (jj < HS - 1) idx.push(Bq, D, vert(ii + 1, jj + 1));
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uFog: { value: fogColor }, uMoon: { value: MOON.clone().normalize() }, uTime, uFrost, ...DAY_U },
    vertexShader: `attribute vec2 aux; varying vec3 vN; varying vec3 vP; varying vec2 vA;
      void main(){ vN = normal; vP = position; vA = aux; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uFog; uniform vec3 uMoon; uniform float uTime; uniform float uFrost; varying vec3 vN; varying vec3 vP; varying vec2 vA;${DAY_GLSL}
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 n = normalize(vN);
        // Relieve: canaletas y filos que bajan por la ladera.
        float rl = n3(vP * vec3(0.11, 0.035, 0.11) + vA.y) - n3(vP * vec3(0.11, 0.035, 0.11) + vA.y + vec3(0.35, 0.0, 0.2));
        n = normalize(n + vec3(rl, 0.0, -rl * 0.6) * 1.5);
        float H = vA.x;
        float g = n3(vP * 0.08 + vA.y);
        float line = H * mix(0.66, 0.4, uFrost) + (g - 0.5) * H * 0.3 + (n3(vP * 0.024 + vA.y) - 0.5) * H * 0.34;
        float steep = smoothstep(0.15, 0.5, n.y + (n3(vP * vec3(0.3, 0.05, 0.3) + vA.y) - 0.5) * 0.6);
        float snow = smoothstep(line - H * 0.06, line + H * 0.06, vP.y) * mix(steep, 1.0, smoothstep(H * 0.85, H * 0.95, vP.y));
        vec3 rock = mix(vec3(0.09, 0.08, 0.15), vec3(0.16, 0.14, 0.24), g);
        // Sin nieve, laderas de bosque lejano: verde azulado abajo y piedra arriba.
        rock = mix(mix(vec3(0.05, 0.1, 0.09), vec3(0.09, 0.15, 0.1), g), rock, max(uFrost, smoothstep(H * 0.4, H * 0.7, vP.y + (g - 0.5) * H * 0.3)));
        vec3 sn = vec3(0.5, 0.57, 0.78);
        vec3 c = mix(rock, sn, snow);
        float moon = max(dot(n, uMoon), 0.0);
        float fill = max(dot(n, vec3(0.78, 0.28, 0.56)), 0.0);
        c = dayLit(c * (0.14 + 0.24 * uDay + 0.75 * moon + 0.5 * fill * fill));
        // La aurora tiñe de verde las laderas que miran al norte.
        float north = clamp(-n.z, 0.0, 1.0) * smoothstep(0.0, 1.0, -normalize(vP).z);
        c += vec3(0.05, 0.2, 0.14) * north * (0.6 + 0.4 * sin(uTime * 0.2 + vP.x * 0.01)) * (0.4 + snow) * (1.0 - uDay) * uFrost;
        // Destellos de nieve bajo la luna.
        c += vec3(0.5, 0.6, 0.9) * step(0.997, h3(floor(vP * 1.5))) * snow * moon;
        // Bruma de la noche: lejos se aclaran apenas y la base se pierde en la niebla.
        float low = 1.0 - smoothstep(2.0, 150.0, vP.y + (g - 0.5) * 30.0);
        c = mix(c, uFog, 0.46 + 0.52 * low);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noAO = true;
  mesh.name = 'cordillera';
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  mesh.userData.noSnow = true;
  mesh.onBeforeRender = (r, sc, cam) => {
    mesh.position.set(cam.position.x, 0, cam.position.z);
    mesh.updateMatrixWorld();
    mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld);
  };
  root.add(mesh);
  return mesh;
}
