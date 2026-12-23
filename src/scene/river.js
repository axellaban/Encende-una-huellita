// El río y el Puente del Arcoíris: la entrada al jardín. Llegás del lado de afuera (tierra, pasto
// apagado), cruzás el puente bajo un arcoíris y entrás por un arco de cempasúchil al jardín de colores.
// El río es natural: orillas de barro húmedo, piedras, juncos, nenúfares, agua que corre con reflejos
// del cielo, pétalos y velitas que flotan, y bruma.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CREEK_HALF, BRIDGE, creekZ, uTime, lampGlass, riverLevel, riverBed } from './world.js';
import { peek } from './peek.js';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { WATER_GLSL } from './waterfx.js';
import { MIRROR_GLSL, MIRROR_U, wantsMirror } from './mirror.js';
import { uFrost } from './flora.js';
import { glowTexture, labelTexture, woodTexture, twoSided } from './textures.js';
import { paintedWallTexture, talaveraTexture, marigoldCluster, picadoBanner, PALETTE } from './muertos.js';

// La orilla: arena y piedritas, mojadas y oscuras contra el agua, que se deshilachan hacia el pasto.
function bankMaterial() {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  Object.assign(mat.userData, { snowCover: 1, snowGround: true }); // en Navidad, la misma nieve que el suelo
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime, uFrost }, DAY_U);
    sh.vertexShader = `attribute vec3 aBank; varying float vBank; varying vec3 vBankW;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = aBank.r; vBankW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime; uniform float uFrost; varying float vBank; varying vec3 vBankW;\n${DAY_GLSL}\n${WATER_GLSL}\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `{
        float k = vBank; // (antes del color: en Navidad la nieve se apoya encima)
        float ragged = k + (wtN(vBankW.xz * 1.3) - 0.5) * 0.55 + (wtN(vBankW.xz * 4.7) - 0.5) * 0.3;
        diffuseColor.a = mix(smoothstep(0.12, 0.42, ragged), smoothstep(0.02, 0.3, k), uFrost);
        float wet = smoothstep(0.72, 0.98, k + (wtN(vBankW.xz * 2.1) - 0.5) * 0.16);
        diffuseColor.rgb = wtBed(vBankW.xz, 1.0) * mix(1.15, 0.42, wet);
      }`);
  };
  mat.customProgramCacheKey = () => 'orilla-1';
  return mat;
}

export function buildRiver({ ground, animated, colliders, r, density = 1, kit = null, ultra = false }) {
  // ---------- el cauce ----------
  const pts = [];
  for (let x = -72; x <= 72; x += 2) pts.push(new THREE.Vector3(x, 0.03, creekZ(x)));
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 260;
  const widthAt = (t) => CREEK_HALF + Math.sin(t * 17) * 0.35 + Math.sin(t * 41 + 1.3) * 0.18;

  // Una cinta a lo largo del río (para el agua y para las orillas).
  function ribbon(halfAt, y, cols = null) {
    const pos = [];
    const uvs = [];
    const col = [];
    const idx = [];
    const across = cols ? cols.length : 2;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const n = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (let k = 0; k < across; k++) {
        const v = k / (across - 1);
        const w = halfAt(t, v);
        pos.push(p.x + n.x * w, typeof y === 'function' ? y(p.x, t, k) : y, p.z + n.z * w);
        uvs.push(t * 140, v);
        if (cols) cols[k].toArray(col, col.length);
      }
      if (i < segs) {
        for (let k = 0; k < across - 1; k++) {
          const a = i * across + k;
          const b = a + across;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (cols) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Que las caras miren hacia arriba.
    if (geo.attributes.normal.getY(0) < 0) {
      const ix = geo.index.array;
      for (let i = 0; i < ix.length; i += 3) { const tmp = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = tmp; }
      geo.computeVertexNormals();
    }
    return geo;
  }

  // El cauce: pasto -> tierra húmeda -> barranca que baja al agua -> fondo que se hunde hacia el medio. Una sola cinta, de lado
  // a lado (el suelo del jardín se abre acá: ver el `discard` de world.js).
  {
    // Metros adentro del agua (negativo: afuera) y cuánta orilla queda (1 junto al agua, 0 donde ya es pasto).
    const half = [[-1.75, 0], [-0.78, 0.8], [-0.6, 1], [-0.3, 1], [0, 1], [0.55, 1], [1.15, 1], [1.8, 1]];
    const prof = [...half.map((q) => [-1, ...q]), ...half.slice().reverse().map((q) => [1, ...q])];
    const cols = prof.map(([, , k]) => new THREE.Color().setRGB(k, k, k, THREE.LinearSRGBColorSpace));
    const banks = new THREE.Mesh(
      ribbon((t, v) => {
        const [sd, e] = prof[Math.round(v * (prof.length - 1))];
        const wob = e > -0.1 ? (widthAt(t) - CREEK_HALF) * Math.min(1, (e + 0.1) * 4) : 0;
        return sd * (CREEK_HALF + wob - e + (e < -1 ? Math.sin(t * 90) * 0.3 : 0));
      }, (x, t, k) => { const e = prof[k][1]; return e < -0.7 ? 0.018 : e < -0.55 ? 0.012 : riverBed(e, x); }, cols),
      bankMaterial(),
    );
    banks.geometry.setAttribute('aBank', banks.geometry.attributes.color);
    banks.geometry.deleteAttribute('color');
    banks.renderOrder = 0;
    ground.add(banks);
  }

  // ---------- el agua ----------
  // Agua de noche: oscura, que refleja el cielo del atardecer, la luna y los faroles del puente,
  // con olitas que corren río abajo (las normales salen del ruido y mueven los reflejos).
  const lamps = [];
  for (const s of [-1, 1]) for (const e of [-1, 1]) lamps.push(new THREE.Vector3(BRIDGE.x + s * BRIDGE.halfW, 0.98, BRIDGE.z + e * BRIDGE.halfL));
  // Lo que se mueve en el agua o sobre el puente (velitas que flotan, tus pasos, tu mascota): alrededor,
  // el plancton se enciende azul. xyz posición, w fuerza (0 = nada).
  const movers = Array.from({ length: 6 }, () => new THREE.Vector4(0, -50, 0, 0));
  // Piedras grandes adentro del agua: la corriente se abre, las rodea y deja una estela de espuma. xz, radio, —.
  const rocks = [];
  for (const [x, v, rad] of [[-10.5, 0.3, 0.42], [-6.2, -0.35, 0.34], [-4.4, 0.25, 0.26], [4.8, 0.1, 0.4], [7.4, -0.42, 0.3], [11.6, 0.32, 0.46], [16.5, -0.2, 0.36], [-17, 0, 0.4]]) {
    const px = BRIDGE.x + x;
    rocks.push(new THREE.Vector4(px, creekZ(px) + v * CREEK_HALF, rad, 0));
  }
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLamps: { value: lamps }, uMovers: { value: movers }, uBio: { value: 1 } }]);
  uniforms.uTime = uTime;
  uniforms.uFrost = uFrost;
  uniforms.uRocks = { value: rocks };
  Object.assign(uniforms, DAY_U, MIRROR_U);
  const water = new THREE.Mesh(
    ribbon((t, v) => (v - 0.5) * 2 * widthAt(t), riverLevel),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      fog: true,
      defines: ultra ? { ULTRA: 1 } : {},
      vertexShader: `#include <fog_pars_vertex>
        varying vec2 vUv; varying vec3 vW;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; uniform float uFrost; uniform vec3 uLamps[4]; uniform vec4 uMovers[6]; uniform float uBio; uniform vec4 uRocks[${rocks.length}]; varying vec2 vUv; varying vec3 vW;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p = p * 2.07 + 3.1; a *= 0.5; } return v; }
        // El cielo que se refleja: violeta oscuro arriba, rosado y naranja contra el horizonte.
        ${DAY_GLSL}
        ${WATER_GLSL}
        ${MIRROR_GLSL}
        vec3 skyAt(vec3 d){
          float y = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(vec3(0.22, 0.06, 0.16), vec3(0.06, 0.025, 0.11), smoothstep(0.0, 0.2, y));
          c = mix(c, vec3(0.008, 0.01, 0.03), smoothstep(0.2, 0.75, y));
          // Navidad: azul de nieve contra el horizonte y la aurora verde hacia el norte.
          vec3 w = mix(vec3(0.13, 0.18, 0.34), vec3(0.03, 0.05, 0.14), smoothstep(0.0, 0.35, y));
          w += vec3(0.03, 0.26, 0.2) * smoothstep(0.08, 0.3, y) * (1.0 - smoothstep(0.35, 0.75, y)) * clamp(-d.z * 1.3, 0.0, 1.0);
          return daySky(mix(c, w, uFrost), y);
        }
        void main(){
          float across = vUv.y;                 // 0..1 de orilla a orilla
          float mid = 1.0 - abs(across - 0.5) * 2.0;
          float depth = smoothstep(0.0, 0.8, mid);
          // La corriente: más rápida en el medio que contra las orillas.
          float speed = 0.2 + depth * 0.38;
          // Metros a lo largo y a lo ancho; las piedras corren la corriente hacia los costados y la frenan atrás.
          vec2 M = vec2(vUv.x * 1.03, (across - 0.5) * ${(CREEK_HALF * 2).toFixed(2)});
          vec2 vel = vec2(speed * 1.7, 0.0);
          float wake = 0.0, ringR = 0.0;
          for (int i = 0; i < ${rocks.length}; i++) {
            vec2 d = vW.xz - uRocks[i].xy;
            float a = uRocks[i].z;
            float r2 = max(dot(d, d), a * a * 0.6);
            if (r2 > 16.0) continue;
            float s2 = a * a * 1.5 / r2;
            vel += speed * 1.7 * vec2(-(d.x * d.x - d.y * d.y) / r2, -2.0 * d.x * d.y / r2) * s2;
            float w = a * (0.75 + 0.22 * max(d.x, 0.0));
            wake = max(wake, (1.0 - smoothstep(w * 0.5, w * 1.25, abs(d.y + sin(d.x * 2.6 - uTime * 2.2) * 0.07 * max(d.x, 0.0)))) * smoothstep(0.0, a, d.x) * (1.0 - smoothstep(1.0, 3.4, d.x)));
            ringR = max(ringR, (1.0 - smoothstep(0.03, 0.14, abs(sqrt(dot(d, d)) - a * 1.05 - 0.03 * sin(uTime * 2.4 + d.y * 9.0)))) * (0.45 + 0.55 * step(d.x, 0.1)));
          }
          vec2 adv, hop; float fk;
          wtFlow(3.6, adv, hop, fk);
          vec2 qa = M - vel * adv.x + hop.x, qb = M - vel * adv.y + hop.y + 3.7;
          vec2 kq = vec2(0.95, 1.5);
          vec3 s1 = mix(wtSlope(qa * kq), wtSlope(qb * kq), fk);
          vec3 s2 = mix(wtSlope(qa * vec2(2.6, 4.4)), wtSlope(qb * vec2(2.6, 4.4)), fk);
          float e = 0.06;
          vec2 grad = s1.xy * 0.075 + s2.xy * 0.03 * (0.6 + 1.6 * wake);
          #ifdef ULTRA
          // Ultra: una tercera capa de arruguitas finas que el viento empuja contra la corriente, y la corriente
          // que se abre alrededor de las piedras de las orillas.
          vec2 q3 = vec2(vUv.x * 16.0 - uTime * speed * 2.6 + sin(uTime * 0.7 + across * 9.0) * 0.3, across * 46.0 + uTime * 0.25);
          float k0 = n2(q3), kx = n2(q3 + vec2(e, 0.0)), ky = n2(q3 + vec2(0.0, e));
          grad += vec2(kx - k0, ky - k0) / e * 0.014 * (0.4 + depth);
          #endif
          vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
          vec3 V = normalize(cameraPosition - vW);
          vec3 R = reflect(-V, N);
          float fres = 0.03 + 0.97 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
          vec3 refl = skyAt(R);
          // Lo que hay enfrente: la otra orilla con sus árboles, los faroles, el puente.
          {
            vec3 Rm = reflect(-V, normalize(vec3(-grad.x * 0.55, 1.0, -grad.y * 0.55)));
            float D = (Rm.z > 0.0 ? 1.0 - across : across) * ${(CREEK_HALF * 2).toFixed(2)} / max(abs(Rm.z), 0.18) + 11.0;
            refl = wtMirror(vW, Rm, D, refl);
          }
          #ifdef ULTRA
          // Las estrellas se reflejan y titilan con las olitas.
          {
            vec2 sp = R.xz / max(R.y, 0.06) * 34.0;
            vec2 cell = floor(sp);
            float sh = h(cell);
            float tw = 0.55 + 0.45 * sin(uTime * (1.5 + sh * 3.0) + sh * 50.0);
            float st = step(0.975, sh) * (1.0 - smoothstep(0.0, 0.32, length(fract(sp) - 0.5)));
            refl += vec3(0.75, 0.82, 1.2) * st * tw * smoothstep(0.02, 0.2, R.y) * 1.6 * (1.0 - uDay);
          }
          #endif
          // La luna (lejos, detrás del salón) deja un camino de luz que tiembla.
          float km = max(dot(R, normalize(vec3(-150.0, 150.0, -300.0) - vW)), 0.0);
          refl += vec3(0.85, 0.88, 1.0) * (pow(km, 700.0) * 2.4 + pow(km, 50.0) * 0.06) * (1.0 - 0.75 * uDay);
          // Los faroles del puente: estelas cálidas sobre el agua.
          for (int i = 0; i < 4; i++) {
            float k = max(dot(R, normalize(uLamps[i] - vW)), 0.0);
            refl += vec3(1.0, 0.55, 0.18) * (pow(k, 300.0) * 1.7 + pow(k, 30.0) * 0.05) * (1.0 - 0.7 * uDay);
          }
          // El arcoíris reflejado: donde el rayo reflejado cruza el plano del arco.
          if (abs(R.z) > 0.001) {
            float tr = (${BRIDGE.z.toFixed(3)} - vW.z) / R.z;
            if (tr > 0.0) {
              vec3 P = vW + R * tr;
              float rr = length(P.xy - vec2(${BRIDGE.x.toFixed(2)}, -0.6));
              float kb = (rr - 5.6) / 2.3;
              float eb = smoothstep(0.0, 0.14, kb) * (1.0 - smoothstep(0.86, 1.0, kb)) * smoothstep(-0.3, 1.8, P.y);
              float fb = smoothstep(0.25, 0.7, abs(V.z));
              vec3 bc = mix(vec3(0.55, 0.32, 1.0), vec3(0.28, 0.55, 1.0), smoothstep(0.0, 0.2, kb));
              bc = mix(bc, vec3(0.4, 0.9, 0.5), smoothstep(0.2, 0.4, kb));
              bc = mix(bc, vec3(1.0, 0.92, 0.38), smoothstep(0.4, 0.6, kb));
              bc = mix(bc, vec3(1.0, 0.58, 0.26), smoothstep(0.6, 0.8, kb));
              bc = mix(bc, vec3(1.0, 0.36, 0.42), smoothstep(0.8, 1.0, kb));
              refl += bc * eb * fb * 0.35;
            }
          }
          // Metros hasta la orilla (nunca pareja) y cuánta agua hay ahí: se ve el fondo cerca y se pierde en el medio.
          float eM = min(across, 1.0 - across) * ${(CREEK_HALF * 2).toFixed(2)};
          float shore = eM - 0.16 - (wtN(vW.xz * 0.9) - 0.5) * 0.36 - (wtN(vW.xz * 2.9) - 0.5) * 0.14;
          if (shore < -0.03) discard;
          // El color sigue siendo el de un río hondo: turquesa en la orilla, azul profundo en el medio.
          float dep = 2.3 * (1.0 - exp(-max(shore, 0.0) * 0.85));
          float fine = 1.0 - smoothstep(16.0, 60.0, length(cameraPosition - vW));
          vec3 body = wtThrough(vW.xz, dep, V, grad, fine);
          body *= 1.0 - 0.42 * smoothstep(0.7, 2.7, shore); // el pozo del medio, más oscuro: ahí es hondo
          // Un poco más espejo que el agua real: el reflejo se tiene que ver desde la altura de la cámara.
          fres = min(1.0, max(fres, 0.09 + 0.8 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.6)) + 0.03 * uDay);
          vec3 c = mix(body, refl, clamp(fres, 0.0, 1.0));
          // Destellos sueltos que viajan con el agua: plancton que titila azul.
          vec2 g = vec2(vUv.x * 1.4 - uTime * 0.45, across * 9.0);
          float sp = h(floor(g));
          float tw = smoothstep(0.9, 1.0, sp) * (0.5 + 0.5 * sin(uTime * 3.0 + sp * 40.0));
          c += mix(vec3(0.9, 0.85, 0.75), vec3(0.35, 1.5, 2.2), uBio) * tw * (1.0 - smoothstep(0.0, 0.2, length(fract(g) - 0.5))) * mix(depth, 1.0, uBio * 0.6);
          // Espumita que besa la orilla.
          float churn = fbm(vec2(vUv.x * 3.0 - uTime * 0.5, across * 10.0));
          float foam = wtFoam(vec2(M.x - uTime * 0.35, across * 5.6), shore, 0.55);
          // Hebras que bajan con el agua, la estela de cada piedra y el collar de espuma de adelante.
          float strand = mix(wtStrand(qa * 1.1), wtStrand(qb * 1.1), fk);
          foam = max(foam, strand * (0.34 + 0.2 * depth) * fine);
          foam = max(foam, wake * smoothstep(0.42, 0.66, mix(wtRip(qa * vec2(2.2, 4.0)), wtRip(qb * vec2(2.2, 4.0)), fk)) * 0.85);
          foam = max(foam, ringR * 0.8);
          c = mix(c, wtFoamCol(), foam * 0.75);
          // Destellos del sol en las olitas.
          vec2 sg = vW.xz * 5.0 + grad * 14.0;
          c += vec3(1.5, 1.35, 1.0) * step(0.94, wtH(floor(sg))) * (1.0 - smoothstep(0.05, 0.3, length(fract(sg) - 0.5))) * pow(0.5 + 0.5 * sin(uTime * 2.6 + wtH(floor(sg) + 3.0) * 60.0), 6.0) * uDay * fine * smoothstep(0.02, 0.09, length(grad));
          // Bioluminiscencia: el agua brilla azul eléctrico donde se agita (contra la orilla, en las
          // crestas de las olitas) y alrededor de lo que se mueve, con anillos que se abren.
          float edge = (1.0 - smoothstep(0.0, 0.12, across)) + smoothstep(0.88, 1.0, across);
          float agit = clamp(length(grad) * 1.8, 0.0, 1.0);
          float patchy = smoothstep(0.42, 0.78, fbm(vec2(vUv.x * 5.0 - uTime * 0.5, across * 12.0 + uTime * 0.1)));
          float bio = (edge * (0.55 + churn) + agit * agit * 0.9) * patchy;
          for (int i = 0; i < 6; i++) {
            vec2 dm = vW.xz - uMovers[i].xz;
            float dd = dot(dm, dm);
            float ring = 0.5 + 0.5 * sin(sqrt(dd) * 8.0 - uTime * 4.5);
            bio += exp(-dd * 0.8) * uMovers[i].w * (0.5 + ring * 0.9);
          }
          bio *= (0.8 + 0.2 * sin(uTime * 0.8 + vUv.x * 7.0)) * (1.0 - 0.88 * uDay);
          c += vec3(0.1, 0.9, 1.65) * bio * uBio;
          // Alrededor de tus piernas y las de tu mascota: un anillito de espuma, y el agua se aclara para que se vean abajo.
          float legs = 0.0;
          for (int i = 4; i < 6; i++) {
            float dl = length(vW.xz - uMovers[i].xz) + (wtN(vW.xz * 7.0 + uTime) - 0.5) * 0.08;
            float wl = step(0.02, uMovers[i].w) * step(0.5, uMovers[i].y);
            c = mix(c, wtFoamCol() * 1.15, wl * (1.0 - smoothstep(0.02, 0.07, abs(dl - 0.27 - 0.05 * sin(uTime * 3.1)))) * 0.7);
            legs = max(legs, wl * (1.0 - smoothstep(0.1, 0.5, dl)));
          }
          // Navidad: hielo que avanza desde las orillas, con el borde quebrado, grietas claras y nieve encima.
          if (uFrost > 0.5) {
            float bank = min(across, 1.0 - across);
            float iw = 0.17 + (n2(vW.xz * 0.55) - 0.5) * 0.2 + (n2(vW.xz * 2.6) - 0.5) * 0.07;
            float ice = 1.0 - smoothstep(iw - 0.012, iw + 0.012, bank);
            float crack = 1.0 - smoothstep(0.0, 0.05, abs(n2(vW.xz * 1.9 + 9.0) - 0.5));
            crack = max(crack, 1.0 - smoothstep(0.0, 0.035, abs(n2(vW.xz * 4.3 + 2.0) - 0.5)));
            float dust = smoothstep(0.35, 0.75, n2(vW.xz * 1.3 + 4.0) + (0.1 - bank) * 2.5);
            vec3 ic = mix(vec3(0.1, 0.19, 0.31), vec3(0.2, 0.31, 0.45), n2(vW.xz * 0.9)) + vec3(0.16, 0.2, 0.24) * crack * 0.7 + skyAt(reflect(-V, vec3(0.0, 1.0, 0.0))) * 0.35;
            ic = dayLit(mix(ic, vec3(0.42, 0.48, 0.64), dust));
            float rim = smoothstep(iw - 0.05, iw, bank) * ice;
            c = mix(c, ic + vec3(0.14, 0.17, 0.2) * rim, ice * 0.96);
          }
          gl_FragColor = vec4(c, mix(mix(0.35, 0.98, smoothstep(0.0, 0.3, shore)), 0.98, uFrost) * (1.0 - 0.42 * legs));
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  water.renderOrder = 1;
  wantsMirror(water);
  ground.add(water);

  const along = (t, side) => {
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    return new THREE.Vector3(p.x - tan.z * side, 0, p.z + tan.x * side);
  };
  const nearBridge = (x, z, pad = 0) => Math.abs(x - BRIDGE.x) < BRIDGE.halfW + 0.6 + pad && Math.abs(z - BRIDGE.z) < BRIDGE.halfL + pad;

  // ---------- piedras en la orilla y algunas en el agua ----------
  {
    const stones = [];
    const pal = ['#7d7682', '#8c8478', '#5f5a63', '#9a9184'].map((c) => new THREE.Color(c));
    for (let i = 0; i < 300 * density; i++) {
      const t = r();
      const sd = (r() < 0.5 ? -1 : 1) * (widthAt(t) + (r() < 0.25 ? -0.4 - r() * 0.6 : 0.1 + r() * 0.9));
      const p = along(t, sd);
      if (nearBridge(p.x, p.z)) continue;
      const wet = Math.abs(sd) < widthAt(t);
      const big = r() < 0.12;
      const sg = new THREE.DodecahedronGeometry((big ? 0.32 : 0.1) + r() * (big ? 0.3 : 0.16), big ? 1 : 0); // ya viene sin índice
      sg.deleteAttribute('uv');
      sg.scale(1 + r() * 0.5, wet ? 0.7 + r() * 0.3 : 0.45 + r() * 0.3, 1 + r() * 0.4);
      sg.rotateY(r() * 6);
      sg.translate(p.x, wet ? riverLevel(p.x) - 0.06 : riverBed(Math.min(0, widthAt(t) - Math.abs(sd)), p.x) + 0.02, p.z);
      const c = pal[i % pal.length].clone().multiplyScalar((wet ? 0.45 : 0.85) + r() * 0.3);
      const arr = new Float32Array(sg.attributes.position.count * 3);
      for (let v = 0; v < sg.attributes.position.count; v++) {
        // Musgo arriba de las piedras grandes.
        const top = sg.attributes.position.getY(v) > 0.18 && big;
        (top ? new THREE.Color('#4f6a3a') : c).toArray(arr, v * 3);
      }
      sg.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      stones.push(sg);
    }
    // Las grandes de adentro del agua (las que abren la corriente).
    for (const k of rocks) {
      const sg = new THREE.IcosahedronGeometry(k.z, 2);
      sg.deleteAttribute('uv');
      const ps = sg.attributes.position;
      const arr = new Float32Array(ps.count * 3);
      const c = new THREE.Color();
      for (let v = 0; v < ps.count; v++) {
        const x = ps.getX(v) / k.z;
        const y = ps.getY(v) / k.z;
        const z = ps.getZ(v) / k.z;
        const b = 1 + 0.16 * Math.sin(x * 3.1 + k.x) * Math.cos(z * 2.7 + k.y) + 0.07 * Math.sin(y * 7 + x * 5);
        ps.setXYZ(v, x * k.z * b * 1.15, Math.max(-0.2, y * k.z * b * 0.8), z * k.z * b);
        // Mojada y oscura contra el agua, clara arriba.
        c.set('#8d8790').multiplyScalar(0.34 + 0.62 * THREE.MathUtils.smoothstep(ps.getY(v), 0.05, 0.16));
        if (y > 0.55 && b > 1.02) c.lerp(new THREE.Color('#4f6a3a'), 0.6);
        c.toArray(arr, v * 3);
      }
      sg.computeVertexNormals();
      sg.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      stones.push(sg.translate(k.x, riverLevel(k.x) - 0.015, k.y));
    }
    ground.add(new THREE.Mesh(mergeGeometries(stones), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }

  // ---------- juncos y totoras que se mecen ----------
  {
    const blades = [];
    for (let i = 0; i < 520 * density; i++) {
      const t = r();
      const sd = (r() < 0.5 ? -1 : 1) * (widthAt(t) + 0.05 + r() * 0.8);
      const p = along(t, sd);
      if (nearBridge(p.x, p.z, 0.6)) continue;
      const h = 0.5 + r() * 1.1;
      const b = new THREE.ConeGeometry(0.022, h, 3);
      b.translate(0, h / 2, 0);
      b.rotateZ((r() - 0.5) * 0.4);
      b.rotateX((r() - 0.5) * 0.4);
      const y0 = riverBed(Math.min(0, widthAt(t) - Math.abs(sd)), p.x);
      b.translate(p.x, y0, p.z);
      blades.push(b.toNonIndexed());
      if (r() < 0.22) {
        const tip = new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6);
        tip.translate(p.x, y0 + h * 0.9, p.z);
        blades.push(tip.toNonIndexed());
      }
    }
    const reeds = new THREE.Mesh(mergeGeometries(blades), new THREE.MeshLambertMaterial({ color: uFrost.value ? '#a08a62' : '#6b8a4e', emissive: uFrost.value ? '#54442c' : '#2a3d1c' }));
    reeds.material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(uTime * 1.3 + position.z * 0.7 + position.x * 0.3) * 0.06 * max(0.0, position.y);`);
    };
    reeds.material.customProgramCacheKey = () => 'juncos-2';
    ground.add(reeds);
  }

  // ---------- nenúfares con flores de loto luminosas ----------
  {
    const N = Math.round(90 * density);
    const pad = new THREE.CircleGeometry(0.28, 16, 0.38, Math.PI * 2 - 0.38).rotateX(-Math.PI / 2);
    const pads = new THREE.InstancedMesh(pad, new THREE.MeshLambertMaterial({ color: '#3f6b35', emissive: '#112812', side: THREE.DoubleSide }), N);
    const outerLotus = new THREE.ConeGeometry(0.082, 0.085, 8, 1, true).rotateX(Math.PI);
    const innerLotus = new THREE.ConeGeometry(0.052, 0.095, 7, 1, true).rotateX(Math.PI).rotateY(0.4).translate(0, 0.012, 0);
    const lotusCore = new THREE.SphereGeometry(0.022, 6, 4).translate(0, 0.02, 0);
    const flowerGeo = mergeGeometries([outerLotus.toNonIndexed(), innerLotus.toNonIndexed(), lotusCore.toNonIndexed()]);
    const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshLambertMaterial({ color: '#f7b2ce', emissive: '#7a2a48', side: THREE.DoubleSide }), N);
    const data = [];
    const m = new THREE.Object3D();
    let nf = 0;
    for (let i = 0; i < N; i++) {
      const t = r();
      const sd = (r() < 0.5 ? -1 : 1) * (widthAt(t) - 0.35 - r() * 0.7);
      const p = along(t, sd);
      if (nearBridge(p.x, p.z, 1)) { data.push(null); continue; }
      const s = 0.7 + r() * 0.8;
      data.push({ p, s, rot: r() * 6, ph: r() * 6, flower: r() < 0.35 });
    }
    flowers.count = 0;
    animated.push((time) => {
      nf = 0;
      data.forEach((d, i) => {
        if (!d) { m.scale.setScalar(0); m.updateMatrix(); pads.setMatrixAt(i, m.matrix); return; }
        m.position.set(d.p.x, riverLevel(d.p.x) + 0.006 + Math.sin(time * 1.2 + d.ph) * 0.008, d.p.z);
        m.rotation.set(0, d.rot + Math.sin(time * 0.3 + d.ph) * 0.15, 0);
        m.scale.setScalar(d.s);
        m.updateMatrix();
        pads.setMatrixAt(i, m.matrix);
        if (d.flower) {
          m.position.y += 0.06;
          m.updateMatrix();
          flowers.setMatrixAt(nf++, m.matrix);
        }
      });
      flowers.count = nf;
      pads.instanceMatrix.needsUpdate = true;
      flowers.instanceMatrix.needsUpdate = true;
    });
    ground.add(pads, flowers);
  }

  // ---------- pétalos de cempasúchil que lleva la corriente ----------
  {
    const N = Math.round(380 * density);
    const petal = new THREE.CircleGeometry(0.055, 5).rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(petal, new THREE.MeshLambertMaterial({ emissive: '#8a3400', emissiveIntensity: 0.6, side: THREE.DoubleSide }), N);
    const cols = [PALETTE.cempasuchil, PALETTE.naranja, PALETTE.amarillo, '#e04b8a'].map((c) => new THREE.Color(c));
    const data = [];
    for (let i = 0; i < N; i++) {
      data.push({ t: r(), v: (r() - 0.5) * 1.6, sp: 0.0016 + r() * 0.0022, rot: r() * 6, s: 0.6 + r() * 0.9 });
      mesh.setColorAt(i, cols[i % cols.length]);
    }
    mesh.frustumCulled = false;
    ground.add(mesh);
    const m = new THREE.Object3D();
    animated.push((t, dt) => {
      for (let i = 0; i < N; i++) {
        const o = data[i];
        o.t = (o.t + (dt || 0.016) * o.sp * (1.3 - Math.abs(o.v) * 0.5)) % 1;
        const p = along(o.t, o.v * widthAt(o.t) * 0.85);
        m.position.set(p.x, riverLevel(p.x) + 0.01 + Math.sin(t * 2 + i) * 0.006, p.z);
        m.rotation.set(0, o.rot + t * 0.25 * (i % 2 ? 1 : -1), 0);
        m.scale.setScalar(o.s);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- velitas que flotan río abajo ----------
  {
    const N = 22;
    const cupGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.07, 12);
    const cupMat = new THREE.MeshLambertMaterial({ color: '#f2b84b', emissive: '#7a3d00', emissiveIntensity: 0.6 });
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.15, 0.36) });
    const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.0, 0.7, 0.35), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5 });
    const boats = [];
    for (let i = 0; i < N; i++) {
      const b = new THREE.Group();
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6).scale(1, 1.8, 1), flameMat);
      flame.position.y = 0.1;
      const glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(0.9);
      glow.position.y = 0.12;
      b.add(marigoldCluster([[0, 0.02, 0, 0.6]], { r: 0.09, rnd: r }), new THREE.Mesh(cupGeo, cupMat), flame, glow);
      ground.add(b);
      boats.push({ b, t: r(), v: (r() - 0.5) * 1.2, sp: 0.0014 + r() * 0.0016, bob: r() * 6 });
    }
    animated.push((t, dt) => {
      boats.forEach((o, i) => {
        o.t = (o.t + (dt || 0.016) * o.sp) % 1;
        const p = along(o.t, o.v * widthAt(o.t) * 0.8);
        o.b.position.set(p.x, riverLevel(p.x) + 0.015 + Math.sin(t * 1.6 + o.bob) * 0.015, p.z);
        o.b.rotation.y = t * 0.2 + o.bob;
        // Las primeras cuatro velitas encienden el agua a su alrededor.
        if (i < 4) movers[i].set(p.x, 0, p.z, 0.55);
      });
    });
  }

  // ---------- pececitos de luz que nadan bajo el agua ----------
  {
    const N = Math.round(32 * density);
    const body = new THREE.SphereGeometry(0.042, 8, 6).scale(0.65, 0.45, 2.3);
    const tail = new THREE.ConeGeometry(0.038, 0.08, 3).rotateX(Math.PI / 2).scale(0.35, 1, 1).translate(0, 0, -0.11);
    const fishGeo = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()]);
    const fishMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending });
    const fishes = new THREE.InstancedMesh(fishGeo, fishMat, N);
    const fishCols = [new THREE.Color(1.9, 1.35, 0.55), new THREE.Color(0.45, 1.65, 2.1), new THREE.Color(1.8, 0.9, 1.4)];
    const school = [];
    for (let i = 0; i < N; i++) {
      // Más pececitos cerca del puente para que se vean al cruzar.
      const near = i < N * 0.45;
      const t0 = near ? 0.46 + (r() - 0.5) * 0.12 : r();
      school.push({
        t: t0,
        near,
        v: (r() - 0.5) * 1.15,
        sp: (0.0022 + r() * 0.0025) * (r() < 0.25 ? -1 : 1),
        ph: r() * 10,
        s: 0.75 + r() * 0.65,
      });
      fishes.setColorAt(i, fishCols[i % fishCols.length]);
    }
    fishes.frustumCulled = false;
    fishes.renderOrder = 2;
    ground.add(fishes);
    const fm = new THREE.Object3D();
    animated.push((t, dt) => {
      for (let i = 0; i < N; i++) {
        const f = school[i];
        f.t = (f.t + (dt || 0.016) * f.sp + 1) % 1;
        if (f.near && (f.t < 0.38 || f.t > 0.62)) f.sp = -f.sp;
        const sway = Math.sin(t * 1.8 + f.ph) * 0.28;
        const side = (f.v + sway) * widthAt(f.t) * 0.68;
        const p = along(f.t, side);
        const pNext = along((f.t + Math.sign(f.sp) * 0.003 + 1) % 1, side);
        const yaw = Math.atan2(pNext.x - p.x, pNext.z - p.z) + Math.sin(t * 11 + f.ph) * 0.16;
        fm.position.set(p.x, riverLevel(p.x) - 0.013 + Math.sin(t * 2.5 + f.ph) * 0.006, p.z);
        fm.rotation.set(0, yaw, 0);
        fm.scale.setScalar(f.s);
        fm.updateMatrix();
        fishes.setMatrixAt(i, fm.matrix);
      }
      fishes.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- bruma baja ----------
  {
    const mist = new THREE.Group();
    const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.42, 0.38, 0.62), transparent: true, depthWrite: false, opacity: 0.06 });
    for (let i = 0; i < 34; i++) {
      const p = curve.getPoint((i + r() * 0.5) / 34);
      const sp = new THREE.Sprite(mat);
      sp.position.set(p.x, 0.4 + r() * 0.3, p.z + (r() - 0.5) * 2);
      sp.scale.set(8 + r() * 6, 1.4 + r(), 1);
      mist.add(sp);
    }
    ground.add(mist);
    animated.push((t) => { mist.position.x = Math.sin(t * 0.07) * 1.5; });
  }

  // ---------- el Puente del Arcoíris ----------
  const wood = new THREE.MeshLambertMaterial({ map: woodTexture('#7a5236') });
  const { halfW: BW, halfL, arch: ARCH } = BRIDGE;
  const L = halfL * 2;
  {
    const bridge = new THREE.Group();
    bridge.position.set(BRIDGE.x, 0, BRIDGE.z);
    const parts = [];
    // Con kit (nivel Ultra): tablas, vigas, postes, pasamanos y bases salen de Blender con la oclusión horneada.
    if (kit?.bridge_wood && kit?.bridge_stone) {
      bridge.add(
        new THREE.Mesh(kit.bridge_wood, new THREE.MeshLambertMaterial({ color: '#9a6a46', emissive: '#1a0e06', vertexColors: true })),
        new THREE.Mesh(kit.bridge_stone, new THREE.MeshLambertMaterial({ color: '#8a8290', vertexColors: true })),
      );
    } else {
      const n = 22;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const z = (t - 0.5) * L;
        const y = Math.sin(t * Math.PI) * ARCH + 0.1;
        const pg = new THREE.BoxGeometry(BW * 2 + 0.06, 0.07, L / n + 0.02);
        pg.rotateX(-Math.cos(t * Math.PI) * Math.atan(ARCH * Math.PI / L));
        pg.translate(0, y, z);
        parts.push(pg);
      }
      // Vigas debajo y postes.
      for (const s of [-1, 1]) {
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const beam = new THREE.BoxGeometry(0.12, 0.16, L / n + 0.05);
          beam.rotateX(-Math.cos(t * Math.PI) * Math.atan(ARCH * Math.PI / L));
          beam.translate(s * (BW - 0.08), Math.sin(t * Math.PI) * ARCH - 0.02, (t - 0.5) * L);
          parts.push(beam);
        }
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const post = new THREE.BoxGeometry(0.08, 0.75, 0.08);
          post.translate(s * BW, Math.sin(t * Math.PI) * ARCH + 0.48, (t - 0.5) * L);
          parts.push(post);
        }
        const railPts = [];
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          railPts.push(new THREE.Vector3(s * BW, Math.sin(t * Math.PI) * ARCH + 0.86, (t - 0.5) * L));
        }
        bridge.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 30, 0.045, 6, false), wood));
      }
      bridge.add(new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())), wood));
      // Bases de piedra en las dos puntas.
      const stoneMat = new THREE.MeshLambertMaterial({ color: '#8a8290', flatShading: true });
      for (const e of [-1, 1]) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(BW * 2 + 0.6, 0.35, 0.8), stoneMat);
        base.position.set(0, 0.12, e * (halfL - 0.25));
        bridge.add(base);
      }
    }
    // Faroles en las cuatro puntas.
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.05, 0.4) }));
      bulb.position.set(s * BW, 0.98, e * halfL);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
      gl.scale.setScalar(1.2);
      gl.position.copy(bulb.position);
      bridge.add(bulb, gl);
    }
    // Cempasúchil a lo largo de las barandas.
    const fl = [];
    for (const s of [-1, 1]) for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      fl.push([s * BW, Math.sin(t * Math.PI) * ARCH + 0.9 + (r() - 0.5) * 0.06, (t - 0.5) * L, 0.8 + r() * 0.5]);
    }
    bridge.add(marigoldCluster(fl, { r: 0.075, rnd: r }));
    ground.add(bridge);
    // Choques: las barandas (para no caerse al río).
    for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) colliders.circles.push({ x: BRIDGE.x + s * (BW + 0.12), z: BRIDGE.z + (i / 8 - 0.5) * L, r: 0.1, ground: true });
  }

  // ---------- el arcoíris sobre el puente ----------
  // Una cinta plana con los colores fundidos y un destello que la recorre; afuera, un segundo
  // arcoíris más tenue con los colores al revés (como en los arcoíris de verdad), y polvo de luz de
  // colores que cae de los dos. Sólo se ve de frente: de canto se apaga (si no, desde la orilla
  // quedaba una franja de luz vertical en el cielo). Las puntas nacen de la bruma del agua.
  {
    const BAND = `vec3 band(float k){
        vec3 c = mix(vec3(0.55, 0.32, 1.0), vec3(0.28, 0.55, 1.0), smoothstep(0.0, 0.2, k));
        c = mix(c, vec3(0.4, 0.9, 0.5), smoothstep(0.2, 0.4, k));
        c = mix(c, vec3(1.0, 0.92, 0.38), smoothstep(0.4, 0.6, k));
        c = mix(c, vec3(1.0, 0.58, 0.26), smoothstep(0.6, 0.8, k));
        return mix(c, vec3(1.0, 0.36, 0.42), smoothstep(0.8, 1.0, k));
      }`;
    const arc = (R0, R1, rev, amp, spark) => new THREE.Mesh(
      new THREE.RingGeometry(R0, R1, 120, 1, 0, Math.PI),
      new THREE.ShaderMaterial({
        uniforms: { uTime, uDay: DAY_U.uDay },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vP; varying vec3 vW; varying vec3 vN; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uTime; uniform float uDay; varying vec2 vP; varying vec3 vW; varying vec3 vN;
          ${BAND}
          void main(){
            float r = length(vP);
            float k = (r - ${R0.toFixed(2)}) / ${(R1 - R0).toFixed(2)};
            float edge = smoothstep(0.0, 0.14, k) * (1.0 - smoothstep(0.86, 1.0, k));
            vec3 V = normalize(cameraPosition - vW);
            float face = smoothstep(0.25, 0.7, abs(dot(V, vN)));
            float foot = smoothstep(-0.3, 1.8, vW.y);
            float th = atan(vP.y, vP.x);
            float ts = 3.14159 * (1.0 - fract(uTime * 0.07));
            float qa = (th - ts) * r * 1.6;
            float qb = (k - 0.5) * 3.0;
            float sp = ${spark ? 'exp(-qa * qa) * exp(-qb * qb)' : '0.0'};
            float a = edge * (${amp.toFixed(2)} + 0.05 * sin(uTime * 0.6 + k * 3.0 + th * 2.0)) + sp * mix(0.9, 0.16, uDay); // de día, apenas: sobre el cielo claro se volvía un manchón blanco
            gl_FragColor = vec4(band(${rev ? '1.0 - k' : 'k'}) + sp * vec3(0.6) * (1.0 - uDay), a * face * foot);
          }`,
      }),
    );
    const group = new THREE.Group();
    group.position.set(BRIDGE.x, -0.6, BRIDGE.z);
    group.add(arc(5.6, 7.9, false, 0.22, true), arc(9.0, 10.4, true, 0.09, false));
    // Polvo de luz de colores que cae de los arcos (todo en el shader).
    {
      const N = Math.round(110 * density);
      const t = new Float32Array(N);
      const sd = new Float32Array(N);
      for (let i = 0; i < N; i++) { t[i] = r(); sd[i] = r(); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      geo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
      geo.setAttribute('aS', new THREE.BufferAttribute(sd, 1));
      const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms: { uTime },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `uniform float uTime; attribute float aT; attribute float aS; varying vec3 vC; varying float vA;
          ${BAND}
          void main(){
            float outer = step(0.78, aS);
            float k = fract(aS * 7.13);
            float rr = outer > 0.5 ? mix(9.0, 10.4, k) : mix(5.6, 7.9, k);
            float th = 3.14159 * aT;
            float f = fract(uTime * (0.035 + aS * 0.03) + aS * 5.0);
            vec3 p = vec3(cos(th) * rr + sin(uTime * 0.7 + aS * 30.0) * 0.25 * f, sin(th) * rr - f * 3.2, (aS - 0.5) * 0.8);
            vec4 w = modelMatrix * vec4(p, 1.0);
            vec4 mv = viewMatrix * w;
            gl_Position = projectionMatrix * mv;
            vec3 V = normalize(cameraPosition - w.xyz);
            float face = smoothstep(0.25, 0.7, abs(dot(V, normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)))));
            vC = band(outer > 0.5 ? 1.0 - k : k) * 1.4;
            vA = (1.0 - f) * smoothstep(0.0, 0.15, f) * face * smoothstep(-0.3, 1.5, w.y) * (outer > 0.5 ? 0.5 : 1.0);
            gl_PointSize = clamp(40.0 / -mv.z, 1.2, 4.0);
          }`,
        fragmentShader: `varying vec3 vC; varying float vA;
          void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, (1.0 - smoothstep(0.0, 0.5, d)) * vA); }`,
      }));
      dust.frustumCulled = false;
      group.add(dust);
    }
    group.children.forEach((c) => { c.renderOrder = 2; });
    ground.add(group);
  }

  // Cartel del puente (del lado de afuera).
  {
    const sign = twoSided(new THREE.PlaneGeometry(2.2, 0.46), new THREE.MeshBasicMaterial({
      map: labelTexture('Puente del Arcoíris 🌈', { w: 720, h: 150, font: '700 72px Caveat, cursive', bg: 'rgba(74,48,34,0.95)', fg: '#f6e3c4' }),
    }));
    const sx = BRIDGE.x + BW + 1.3;
    const sz = BRIDGE.z + halfL + 0.9;
    sign.position.set(sx, 1.25, sz);
    sign.rotation.y = -0.35;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), wood);
    post.position.set(sx, 0.6, sz);
    ground.add(sign, post);
    colliders.circles.push({ x: sx, z: sz, r: 0.2, ground: true });
  }

  // ---------- el arco de entrada al jardín (del otro lado del puente) ----------
  {
    const gate = new THREE.Group();
    const gz = BRIDGE.z - halfL - 1.4;
    gate.position.set(BRIDGE.x, 0, gz);
    const pillarMat = new THREE.MeshLambertMaterial({ map: paintedWallTexture('#c2186b') });
    const tile = talaveraTexture().clone();
    tile.repeat.set(1, 4);
    tile.needsUpdate = true;
    const tileMat = new THREE.MeshLambertMaterial({ map: tile });
    const PX = 2.5;
    const PH = 3.6;
    // Con kit (nivel Ultra): fuste pintado + zócalo, molduras y capitel de piedra, en una sola malla con dos materiales.
    let kitPillar = null;
    if (kit?.gate_pillar) {
      const paint = pillarMat.map.clone();
      paint.wrapS = paint.wrapT = THREE.RepeatWrapping;
      paint.needsUpdate = true;
      kitPillar = [
        new THREE.MeshLambertMaterial({ map: paint, vertexColors: true }),
        new THREE.MeshLambertMaterial({ color: '#d9c7a3', emissive: '#2a2012', vertexColors: true }),
      ];
    }
    for (const s of [-1, 1]) {
      const pillar = kitPillar ? new THREE.Mesh(kit.gate_pillar, kitPillar) : new THREE.Mesh(new THREE.BoxGeometry(0.6, PH, 0.6), pillarMat);
      pillar.position.set(s * PX, kitPillar ? 0 : PH / 2, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.62), tileMat);
      band.position.set(s * PX, 0.6, 0);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.55, 4).rotateY(Math.PI / 4), new THREE.MeshLambertMaterial({ color: '#b5482a' }));
      cap.position.set(s * PX, PH + 0.27, 0);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), lampGlass());
      lamp.position.set(s * PX, PH - 0.5, 0.42);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb066', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.45 }));
      gl.scale.setScalar(1.7);
      gl.position.copy(lamp.position);
      gate.add(pillar, band, cap, lamp, gl);
      colliders.circles.push({ x: BRIDGE.x + s * PX, z: gz, r: 0.45, ground: true });
    }
    // Arco de cempasúchil bien tupido.
    const fl = [];
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      const a = Math.PI * t;
      for (let k = 0; k < 2; k++) fl.push([-Math.cos(a) * PX + (r() - 0.5) * 0.25, PH + Math.sin(a) * 1.5 + (r() - 0.5) * 0.25, (r() - 0.5) * 0.3, 1 + r() * 0.5]);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 26; i++) fl.push([s * PX + (r() - 0.5) * 0.5, PH * r(), 0.36, 0.8 + r() * 0.4]);
    gate.add(marigoldCluster(fl, { r: 0.1, rnd: r }));
    // Cartel colgado.
    const signOpts = { w: 980, h: 180, font: '400 74px "Young Serif", Georgia, serif', bg: 'rgba(74,48,34,0.96)', fg: '#f6e3c4' };
    const signGeo = new THREE.PlaneGeometry(3.4, 0.62);
    const front = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: labelTexture('Bienvenidos al jardín 🌼', signOpts) }));
    front.position.set(0, PH + 0.1, 0.12);
    const back = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: labelTexture('Volvé cuando quieras 🌈', signOpts) }));
    back.position.set(0, PH + 0.1, 0.08);
    back.rotation.y = Math.PI;
    gate.add(front, back);
    // La cámara pasa por debajo del arco detrás de tu personaje: de cerca el cartel se desvanece (si
    // no, tapaba media pantalla al entrar al jardín).
    const signPos = new THREE.Vector3();
    for (const sm of [front, back]) {
      peek(sm.material, { hang: true });
      sm.material.transparent = true;
      sm.onBeforeRender = (_r, _s, cam) => {
        sm.getWorldPosition(signPos);
        const d = cam.position.distanceTo(signPos);
        sm.material.opacity = Math.min(1, Math.max(0, (d - 4.6) / 2.6));
        sm.material.depthWrite = sm.material.opacity > 0.98;
      };
    }
    // Papel picado entre los pilares.
    const pp = picadoBanner(new THREE.Vector3(-PX, PH - 0.4, 0.2), new THREE.Vector3(PX, PH - 0.4, 0.2), { sag: 0.5, flags: 12, size: 0.36, seed: 31 });
    gate.add(pp);
    animated.push((t) => pp.userData.flutter(t));
    // Veladoras en la base.
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.15, 0.36) });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = s * (PX - 0.7 - i * 0.22);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.16, 10), new THREE.MeshLambertMaterial({ color: ['#d6246e', '#f7951f', '#7b2cbf', '#14b3b0'][i], emissive: '#3a1020', transparent: true, opacity: 0.85 }));
      cup.position.set(x, 0.08, 0.55);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6).scale(1, 1.8, 1), flameMat);
      f.position.set(x, 0.2, 0.55);
      gate.add(cup, f);
    }
    ground.add(gate);
  }

  // ---------- chispitas en el barro mojado de las orillas ----------
  {
    const n = Math.round(420 * density);
    const pos = new Float32Array(n * 3);
    const ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = r();
      const side = r() < 0.5 ? -1 : 1;
      const p = along(t, side * (widthAt(t) + 0.05 + r() * 0.5));
      if (nearBridge(p.x, p.z, 0.4)) { pos[i * 3 + 1] = -50; continue; }
      pos.set([p.x, 0.035, p.z], i * 3);
      ph[i] = r() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uTime, uBio: uniforms.uBio },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aPh; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float tw = 0.5 + 0.5 * sin(uTime * (1.2 + fract(aPh) * 2.0) + aPh);
          vA = tw * tw * tw;
          gl_PointSize = clamp(46.0 / max(-mv.z, 0.5), 1.0, 9.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uBio; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)) * vA * uBio;
          gl_FragColor = vec4(vec3(0.3, 1.4, 2.2) * a, a); }`,
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    ground.add(pts);
  }

  return {
    curve,
    widthAt,
    // Tus pasos y tu mascota (sobre el puente o cerca de la orilla) encienden el agua.
    setMovers(list) {
      for (let i = 0; i < 2; i++) {
        const m = list[i];
        if (m) movers[4 + i].set(m.x, m.wet ? 1 : 0, m.z, m.w ?? 1); // y: si está metido en el agua
        else movers[4 + i].w = 0;
      }
    },
  };
}
