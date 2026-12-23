// Las aguas termales: terrazas de piedra clara que suben como una escalera, con agua turquesa que baja de una a otra, humo tibio,
// velitas que flotan, faroles de papel y, alrededor, verde y flores aunque sea invierno (donde corre el agua tibia la nieve
// no llega). La forma sale de termasplan.js: se dibuja lo mismo que se pisa. El agua es lechosa: lo que está abajo no se ve.
import * as THREE from 'three';
import { HAZE, NOISE } from './wonders.js';
import { LEVELS, BASE_R, LIP, edgeOf, surfaceOf } from './termasplan.js';
import { uFeet } from './flora.js';
import { DAY_U } from './daylight.js';
import { rand } from './world.js';
import { builder, WOOD, DARKWOOD, GOLD } from './build.js';
import { glowMaterial } from './village.js';
import { rockGeometry, mossRock } from './undergrowth.js';
import { marigoldGeometry, marigoldMaterial } from './muertos.js';

const LAMPS = 6;

// Las terrazas: una sola malla. `aW`: 1 agua, 0 piedra; `aF`: metros desde el borde; `aG`: metros hasta la pared de arriba.
function terraces(seed, SEG) {
  const pos = [];
  const aux = []; // aW, aF, aG, k
  const idx = [];
  const row = (n) => {
    const b = pos.length / 3;
    return { b, link: (p) => { for (let i = 0; i < n; i++) { const a = p + i; const c = b + i; idx.push(a, c, a + 1, a + 1, c, c + 1); } } };
  };
  for (let k = 0; k < LEVELS; k++) {
    const y0 = k === 0 ? 0 : surfaceOf(k - 1);
    const Y = surfaceOf(k);
    const T = Y + LIP;
    // La piedra, de afuera hacia adentro: el pie, la panza de la pared, el labio y la orilla de adentro.
    const prof = [[0.36, y0 - 0.06], [0.33, y0 + 0.3 * (T - y0)], [0.23, y0 + 0.72 * (T - y0)], [0.1, T - 0.03], [-0.05, T], [-0.17, T - 0.03], [-0.27, Y - 0.05]];
    let last = null;
    for (const [o, y] of prof) {
      const r = row(SEG);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const R = edgeOf(k, i === SEG ? 0 : a, seed) + o;
        pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
        aux.push(0, -o, (y - y0) / (T - y0), k);
      }
      if (last !== null) r.link(last);
      last = r.b;
    }
    last = null;
    const N = k === LEVELS - 1 ? 5 : 4;
    for (let j = 0; j <= N; j++) {
      const r = row(SEG);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const a1 = i === SEG ? 0 : a;
        const R0 = edgeOf(k, a1, seed) - 0.18;
        const R1 = k === LEVELS - 1 ? 0.001 : edgeOf(k + 1, a1, seed) + 0.3;
        const R = R0 + (R1 - R0) * (j / N);
        pos.push(Math.cos(a) * R, Y, Math.sin(a) * R);
        aux.push(1, R0 - R, k === LEVELS - 1 ? 9 : R - R1, k);
      }
      if (last !== null) r.link(last);
      last = r.b;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aX', new THREE.Float32BufferAttribute(aux, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  // La costura del ángulo 0: las dos puntas comparten normal.
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i += SEG + 1) {
    const x = n.getX(i) + n.getX(i + SEG);
    const y = n.getY(i) + n.getY(i + SEG);
    const z = n.getZ(i) + n.getZ(i + SEG);
    const l = Math.hypot(x, y, z) || 1;
    for (const j of [i, i + SEG]) n.setXYZ(j, x / l, y / l, z / l);
  }
  g.computeBoundingSphere();
  return g;
}

const LIGHTS = /* glsl */ `
  uniform vec4 uLamps[${LAMPS}];
  vec3 lampLight(vec3 w){
    float s = 0.0;
    for (int i = 0; i < ${LAMPS}; i++) { vec3 d = w - uLamps[i].xyz; s += exp(-dot(d, d) * 0.055); }
    return vec3(0.95, 0.46, 0.16) * s * mix(0.62, 0.07, uDay);
  }`;

function terraceMaterial(U, uLamps) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uFeet, uLamps },
    vertexShader: /* glsl */ `
      attribute vec4 aX; varying vec4 vX; varying vec3 vP; varying vec3 vW; varying vec3 vN;
      void main(){ vX = aX; vP = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; uniform vec3 uFeet[4];
      varying vec4 vX; varying vec3 vP; varying vec3 vW; varying vec3 vN;
      ${HAZE}${NOISE}${LIGHTS}
      void main(){
        float r = length(vP.xz);
        float a = atan(vP.z, vP.x + 1e-5);
        float arc = (a + 3.14159) * (24.0 - 3.1 * vX.w); // metros a lo largo del borde
        float dCam = distance(vW, cameraPosition);
        float nearK = 1.0 - smoothstep(18.0, 60.0, dCam);
        vec3 V = normalize(cameraPosition - vW);
        // Por dónde rebalsa el agua: unos tramos sí y otros no, los mismos para la pared y para la espuma de abajo.
        float lvl = vX.w + step(0.5, vX.x); // el agua mira la pared que tiene arriba
        float over = smoothstep(0.44, 0.62, wn(vec2(a * (13.0 - lvl * 1.4) + lvl * 7.7, lvl * 3.1)));
        vec3 c;
        if (vX.x < 0.5) {
          vec3 n = normalize(vN);
          // La piedra que fue dejando el agua: chorreaduras, capas y vetas ocres y rosadas.
          float drip = wn(vec2(arc * 2.6, vP.y * 1.1 + vX.w * 5.0));
          float fine = wn(vec2(arc * 9.0, vP.y * 5.0));
          float cape = wn(vec2(arc * 0.5, vP.y * 9.0));
          // Columnitas: cada chorreadura es un bulto redondeado, con sombra entre una y otra.
          float ridge = wn(vec2(arc * 4.6 + sin(vP.y * 5.0 + arc) * 0.12, vP.y * 0.8 + vX.w * 4.0));
          float ridge2 = wn(vec2(arc * 12.0, vP.y * 1.5 - vX.w * 6.0));
          float col = ridge * 0.68 + ridge2 * 0.32;
          float bulge = col * smoothstep(1.02, 0.7, vX.z) * smoothstep(0.0, 0.25, vX.z);
          float h = drip * 0.5 + fine * 0.3 + bulge * 1.1;
          vec3 dx = dFdx(vW); vec3 dy = dFdy(vW);
          vec3 r1 = cross(dy, n); vec3 r2 = cross(n, dx);
          float dt = dot(dx, r1);
          vec3 gr = sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2);
          n = normalize(n - gr * 0.2 / max(abs(dt), 1e-5) * nearK + vec3(0.0, 1e-4, 0.0));
          c = mix(vec3(0.34, 0.315, 0.4), vec3(0.54, 0.53, 0.65), h);
          c = mix(c, vec3(0.47, 0.29, 0.22), smoothstep(0.55, 0.85, wn(vec2(arc * 0.33 + vX.w * 3.0, 2.0))) * 0.6 * (1.0 - vX.z * 0.5));
          c = mix(c, vec3(0.5, 0.36, 0.42), smoothstep(0.6, 0.85, cape) * 0.3);
          c = mix(c, vec3(0.13, 0.27, 0.22), smoothstep(0.35, 0.0, vX.z) * (0.35 + 0.4 * fine)); // algas al pie
          c *= 0.55 + 0.45 * smoothstep(0.0, 0.85, vX.z);
          c *= mix(1.0, 0.66 + 0.62 * smoothstep(0.2, 0.72, col), smoothstep(1.0, 0.72, vX.z)); // la sombra entre columnitas
          float lit = 0.42 + 0.62 * max(dot(n, uMoon), 0.0) + 0.2 * max(n.y, 0.0);
          c *= lit;
          // El agua que cae: hebras que bajan, brillantes.
          float fall = over * smoothstep(0.02, 0.2, vX.z);
          float st = wn(vec2(arc * 8.0, vP.y * 2.2 + uTime * 2.6)) * 0.65 + wn(vec2(arc * 19.0, vP.y * 4.0 + uTime * 4.1)) * 0.35;
          vec3 wet = mix(vec3(0.16, 0.4, 0.52), vec3(0.56, 0.72, 0.86), smoothstep(0.36, 0.74, st));
          c = mix(c, wet, fall * (0.35 + 0.55 * smoothstep(0.3, 0.6, st)));
          c = mix(c, c * 0.72, (1.0 - over) * smoothstep(0.7, 1.0, vX.z) * 0.35); // el labio mojado
        } else {
          float rim = min(vX.y, vX.z * 1.1);
          vec2 q = vW.xz;
          float w1 = wn(q * 1.5 + vec2(uTime * 0.32, uTime * 0.17));
          float w2 = wn(q * 3.7 - vec2(uTime * 0.4, uTime * 0.24));
          vec3 n = normalize(vec3((w1 - 0.5) * 0.22 + (w2 - 0.5) * 0.16, 1.0, (w2 - 0.5) * 0.22 - (w1 - 0.5) * 0.14));
          float deep = smoothstep(0.05, 1.35, rim + (w1 - 0.5) * 0.35);
          c = mix(vec3(0.3, 0.53, 0.66), vec3(0.045, 0.25, 0.4), deep);
          c = mix(c, vec3(0.42, 0.45, 0.5), (1.0 - smoothstep(0.0, 0.3, vX.y)) * 0.55); // la piedra asoma en la orilla
          // Redes de luz en lo playo.
          float net = min(abs(wn(q * 3.9 + vec2(uTime * 0.27, -uTime * 0.17) + w2 * 1.1) - 0.5), abs(wn(q * 5.3 - vec2(uTime * 0.19, uTime * 0.23) + w1 * 1.3 + 7.0) - 0.5) * 1.3);
          c += vec3(0.1, 0.17, 0.19) * (1.0 - smoothstep(0.0, 0.055, net)) * (1.0 - deep * 0.72) * nearK;
          // Espuma donde cae el agua de arriba.
          float foam = over * (1.0 - smoothstep(0.05, 0.75, vX.z)) * smoothstep(0.34, 0.7, wn(q * 6.0 + vec2(0.0, uTime * 0.9)) + 0.25 * (1.0 - smoothstep(0.0, 0.3, vX.z)));
          c = mix(c, vec3(0.62, 0.7, 0.86), foam * 0.8);
          // Anillos: vos y tu mascota moviéndose en el agua.
          for (int i = 0; i < 2; i++) {
            float d = distance(q, uFeet[i].xy);
            c += vec3(0.16, 0.21, 0.24) * uFeet[i].z * smoothstep(0.35, 1.0, sin(d * 8.5 - uTime * 4.6)) * exp(-d * 1.25) * smoothstep(0.12, 0.35, d);
          }
          // El cielo de refilón y el brillo del sol o la luna.
          float f = 1.0 - max(dot(n, V), 0.0);
          f = f * f * f;
          c = mix(c, daySky(vec3(0.11, 0.12, 0.3), 0.35) / mix(vec3(1.0), uDayTint, uDay), f * 0.6);
          vec3 R = reflect(-V, n);
          float sp = max(dot(R, uMoon), 0.0);
          c += vec3(0.5, 0.5, 0.52) * smoothstep(0.975, 0.997, sp) * 0.5;
          // De noche el agua tiene luz propia, muy suave.
          c += vec3(0.0, 0.11, 0.125) * (1.0 - uDay) * (0.4 + 0.6 * (1.0 - deep));
          // Pétalos de cempasúchil que flotan y dan vueltas despacito.
          vec2 pq = q * 1.15 + vec2(sin(uTime * 0.07 + q.y * 0.3), cos(uTime * 0.06 + q.x * 0.3)) * 0.4;
          vec2 pi = floor(pq);
          float ph = wh(pi + 3.7);
          vec2 pf = fract(pq) - 0.5 - (vec2(wh(pi + 9.1), wh(pi + 5.3)) - 0.5) * 0.55;
          float an = ph * 40.0 + uTime * 0.12;
          pf = mat2(cos(an), -sin(an), sin(an), cos(an)) * pf;
          float pet = (1.0 - smoothstep(0.8, 1.0, length(pf * vec2(9.0, 15.0)))) * step(0.8, ph) * nearK * smoothstep(0.1, 0.3, vX.y);
          c = mix(c, mix(vec3(0.6, 0.22, 0.05), vec3(0.62, 0.38, 0.08), ph * 4.0 - 3.2) * (0.8 + 2.0 * pf.y), pet);
        }
        // De noche la piedra queda en penumbra azul y el agua, un poco más clara: la luz sale de ella y de los faroles.
        c *= mix(vX.x < 0.5 ? vec3(0.34, 0.36, 0.5) : vec3(0.42, 0.5, 0.62), vec3(1.0), uDay);
        c = dayLit(c);
        c += lampLight(vW) * (vX.x < 0.5 ? 0.6 : 0.34) * (0.3 + c * 1.6);
        gl_FragColor = vec4(wHaze(min(c, vec3(0.96)), vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// El suelo de alrededor: piedritas mojadas y verde donde llega el calor.
function warmGround(U, uLamps) {
  const g = new THREE.RingGeometry(BASE_R - 2.4, BASE_R + 13, 96, 6).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uLamps },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uMoon; varying vec3 vP; varying vec3 vW;
      ${HAZE}${NOISE}${LIGHTS}
      void main(){
        float e = length(vP.xz) - ${BASE_R.toFixed(1)};
        vec2 q = vW.xz;
        float big = wn(q * 0.32);
        float mid = wn(q * 1.7);
        float fine = wn(q * 8.0);
        float reach = 5.5 + big * 6.5;
        float al = 1.0 - smoothstep(reach - 2.6, reach, e + (mid - 0.5) * 1.6);
        // Piedritas redondas.
        vec2 cp = q * 3.4 + vec2(fine, mid) * 0.25;
        vec2 ci = floor(cp);
        float best = 9.0; float id = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = vec2(float(x), float(y));
          vec2 pt = o + vec2(wh(ci + o + 1.3), wh(ci + o + 7.9)) * 0.8 + 0.1 - fract(cp);
          float d = dot(pt, pt);
          if (d < best) { best = d; id = wh(ci + o + 4.4); }
        }
        vec3 st = mix(vec3(0.16, 0.16, 0.22), vec3(0.4, 0.37, 0.44), id) * (1.0 - smoothstep(0.02, 0.42, best) * 0.75);
        vec3 mo = mix(vec3(0.035, 0.09, 0.05), vec3(0.12, 0.23, 0.13), fine * 0.7 + mid * 0.4);
        // Florcitas en el verde.
        vec2 fi = floor(q * 2.6);
        vec2 ff = fract(q * 2.6) - 0.5 - (vec2(wh(fi + 2.0), wh(fi + 6.0)) - 0.5) * 0.5;
        float fl = (1.0 - smoothstep(0.09, 0.13, length(ff))) * step(0.78, wh(fi + 11.0));
        mo = mix(mo, mix(vec3(0.58, 0.27, 0.06), vec3(0.6, 0.55, 0.72), step(0.9, wh(fi + 11.0))), fl);
        float pebble = 1.0 - smoothstep(0.6, 2.4, e + (mid - 0.5) * 1.8);
        vec3 c = mix(mo, st, pebble);
        al *= mix(max(pebble, 0.0), 1.0, uFrost); // en verano, sólo las piedritas: lo demás ya es pasto
        c *= (0.5 + 0.6 * max(uMoon.y, 0.0)) * mix(0.55, 1.0, uDay);
        c = dayLit(c);
        c += lampLight(vW) * (0.12 + c * 1.6);
        gl_FragColor = vec4(wHaze(c, vW), al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m);
  o.position.y = 0.03;
  o.renderOrder = 1;
  return o;
}

// El humo tibio: nubecitas que nacen del agua, suben y se deshacen. Cerca de la cámara se abren.
function steam(U, seed, N) {
  const r = rand(Math.floor(seed * 1e5) + 11);
  const pos = [];
  const s = [];
  for (let i = 0; i < N; i++) {
    const k = Math.floor(r() * LEVELS);
    const a = r() * Math.PI * 2;
    const R = k === LEVELS - 1 ? r() * 4.5 : edgeOf(k, a, seed) - 0.6 - r() * 1.8;
    pos.push(Math.cos(a) * R, surfaceOf(k), Math.sin(a) * R);
    s.push(r(), 0.7 + r() * 0.8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), BASE_R + 8);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; attribute vec2 aS; varying float vA; varying vec3 vW; varying float vR;
      void main(){
        float t = fract(uTime * (0.045 + aS.x * 0.03) + aS.x * 7.0);
        vec3 p = position;
        p.y += 0.2 + t * (3.2 + aS.y * 3.4);
        p.xz += vec2(0.82, 0.57) * t * t * 2.6 + vec2(sin(uTime * 0.4 + aS.x * 30.0), cos(uTime * 0.33 + aS.x * 50.0)) * 0.5 * t;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vR = aS.x * 6.28 + uTime * 0.05;
        vA = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.35, 1.0, t)) * smoothstep(2.2, 7.5, d);
        gl_PointSize = clamp((1.8 + t * 4.4) * aS.y * uPx * projectionMatrix[1][1] * 0.5 / max(d, 0.5), 1.0, uPx * 0.5);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vW; varying float vR;
      ${HAZE}${NOISE}
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q) * 2.0;
        q = mat2(cos(vR), -sin(vR), sin(vR), cos(vR)) * q;
        float n = wn(q * 5.0 + vR * 3.0) * 0.6 + wn(q * 11.0 - vR) * 0.4;
        float a = (1.0 - smoothstep(0.0, 1.0, r + (n - 0.5) * 0.55)) * vA * mix(0.4, 0.66, uDay);
        if (a < 0.004) discard;
        vec3 c = dayLit(mix(vec3(0.34, 0.4, 0.58), vec3(0.52, 0.56, 0.72), n) * mix(0.62, 1.0, uDay));
        gl_FragColor = vec4(wHaze(min(c, vec3(0.94)), vW), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Points(g, m);
  o.renderOrder = 4;
  return o;
}

// Velitas en flores de papel, a la deriva; y el resplandor de cada una y de los faroles.
function floating(U, uLamps, seed, N) {
  const r = rand(Math.floor(seed * 1e5) + 77);
  const at = Array.from({ length: N }, (_, i) => {
    const k = [0, 0, 1, 0, 2, 1, 3, 6][i % 8];
    const a = r() * Math.PI * 2;
    const R = k === LEVELS - 1 ? 1.2 + r() * 2.4 : (edgeOf(k, a, seed) + edgeOf(k + 1, a, seed)) / 2 + (r() - 0.5) * 0.7;
    return { x: Math.cos(a) * R, y: surfaceOf(k), z: Math.sin(a) * R, s: r() };
  });
  const B = builder();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    B.push(new THREE.SphereGeometry(0.075, 7, 5), i % 2 ? '#ff8fb8' : '#ffd0a8', Math.cos(a) * 0.105, 0.04, Math.sin(a) * 0.105, 0, -a, 0.55, [1, 0.22, 0.62]);
  }
  B.cyl(0.05, 0.045, 0.09, 0, 0.07, 0, '#fff1d6', { n: 10 });
  const geo = B.build();
  const cups = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a1d10' }), N);
  cups.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cups.userData.noSnow = true;
  cups.userData.noAO = true;
  const pos = [];
  const sz = [];
  at.forEach((p) => { pos.push(p.x, p.y + 0.17, p.z); sz.push(0.5, p.s); });
  for (const l of uLamps.value) { pos.push(l.x - uLamps.at.x, l.y, l.z - uLamps.at.z); sz.push(2.1, 0.5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), BASE_R + 6);
  const halo = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; uniform float uDay; attribute vec2 aS; varying float vA; varying float vK;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        vK = step(1.0, aS.x);
        vA = (0.82 + 0.18 * sin(uTime * (6.0 + aS.y * 4.0) + aS.y * 40.0)) * mix(1.0, 0.42, uDay) * smoothstep(0.6, 2.4, d) * exp(-d * 0.006);
        gl_PointSize = clamp(aS.x * uPx * projectionMatrix[1][1] * 0.5 / max(d, 0.5), 2.0, uPx * 0.35);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vK;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r = length(q);
        float fl = (1.0 - vK) * (1.0 - smoothstep(0.35, 1.0, length(q * vec2(6.5, 3.4) + vec2(0.0, 0.35 - q.y * 0.8)))); // la llamita
        float g = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r));
        gl_FragColor = vec4((vec3(1.0, 0.5, 0.17) * g * 0.42 + vec3(1.7, 1.15, 0.5) * fl) * vA, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  halo.renderOrder = 5;
  const M = new THREE.Matrix4();
  const E = new THREE.Euler();
  const Q = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const ONE = new THREE.Vector3(1, 1, 1);
  return {
    cups, halo,
    update(t) {
      at.forEach((p, i) => {
        P.set(p.x + Math.sin(t * 0.13 + p.s * 40) * 0.35, p.y + 0.004 + Math.sin(t * 1.1 + p.s * 30) * 0.012, p.z + Math.cos(t * 0.11 + p.s * 70) * 0.35);
        M.compose(P, Q.setFromEuler(E.set(Math.sin(t * 0.9 + i) * 0.05, t * 0.1 + p.s * 9, Math.cos(t * 0.8 + i) * 0.05)), ONE);
        cups.setMatrixAt(i, M);
        g.attributes.position.setXYZ(i, P.x, P.y + 0.17, P.z);
      });
      cups.instanceMatrix.needsUpdate = true;
      g.attributes.position.needsUpdate = true;
    },
  };
}

// Faroles de papel colgando de un cayado, piedras con musgo y matas de cempasúchil alrededor.
function around(seed, lamps) {
  const B = builder();
  const L = builder();
  for (const { x, z, a } of lamps) {
    const ix = -Math.cos(a);
    const iz = -Math.sin(a); // hacia el agua
    B.cyl(0.075, 0.05, 2.5, x, 1.25, z, WOOD, { n: 9 });
    const pts = Array.from({ length: 9 }, (_, i) => { const k = (i / 8) * Math.PI; return new THREE.Vector3(x + ix * 0.42 * (1 - Math.cos(k)), 2.5 + Math.sin(k) * 0.4, z + iz * 0.42 * (1 - Math.cos(k))); });
    B.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 6), DARKWOOD);
    const lx = x + ix * 0.84;
    const lz = z + iz * 0.84;
    B.cyl(0.006, 0.006, 0.26, lx, 2.38, lz, '#3a2a22', { n: 4 });
    for (const y of [2.26, 1.86]) B.cyl(0.13, 0.13, 0.035, lx, y, lz, DARKWOOD, { n: 12 });
    L.push(new THREE.SphereGeometry(0.21, 14, 9), '#ffb35a', lx, 2.06, lz, 0, 0, 0, [1, 0.95, 1]);
    B.ring(0.212, 0.008, lx, 2.06, lz, GOLD, { ax: 'y', n: 18, k: 4 });
    B.cyl(0.004, 0.014, 0.2, lx, 1.74, lz, '#d8203c', { n: 5 });
  }
  return { wood: B.build(), glow: L.build() };
}

export function createTermas(parent, U0, { tier, colliders, reduced = false }) {
  const low = !tier || tier.grass < 10000;
  const rich = tier?.grass >= 18000;
  const root = new THREE.Group();
  root.name = 'termas';
  root.visible = false;
  parent.add(root);
  const U = { ...U0, ...DAY_U };
  const uLamps = { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()), at: { x: 0, z: 0 } };
  const stone = terraceMaterial(U, uLamps);
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = glowMaterial();
  const solid = [];
  let rs = [];
  let here = null;
  let parts = [];
  let float = null;
  let fog = null;

  function clear() {
    for (const o of parts) { root.remove(o); o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (![stone, wood, glow].includes(o.material) && o.userData.own) o.material.dispose(); }
    parts = [];
    for (const c of solid) c.r = 0;
  }
  const put = (o, own = false) => { o.userData.own = own; o.userData.noSnow = true; root.add(o); parts.push(o); return o; };
  function build(s) {
    clear();
    here = s;
    root.position.set(s.x, 0, s.z);
    uLamps.at = s;
    const r = rand(Math.floor(s.seed * 1e6) + 3);
    const lamps = Array.from({ length: LAMPS }, (_, i) => {
      const a = (i / LAMPS) * Math.PI * 2 + s.seed * 6 + (r() - 0.5) * 0.3;
      const R = edgeOf(0, a, s.seed) + 1.25;
      return { a, x: Math.cos(a) * R, z: Math.sin(a) * R };
    });
    lamps.forEach((l, i) => uLamps.value[i].set(s.x + l.x - Math.cos(l.a) * 0.84, 2.06, s.z + l.z - Math.sin(l.a) * 0.84, 1));
    const T = put(new THREE.Mesh(terraces(s.seed, rich ? 288 : low ? 168 : 216), stone));
    T.name = 'termas-terrazas';
    T.userData.noSun = true;
    const G = put(warmGround(U, uLamps), true);
    G.userData.noAO = G.userData.noSun = true;
    const A = around(s.seed, lamps);
    put(new THREE.Mesh(A.wood, wood)).name = 'termas-faroles';
    put(new THREE.Mesh(A.glow, glow)).userData.noSun = true;
    // Piedras con musgo en grupitos, contra el pie.
    const rocks = [];
    for (let i = 0; i < (low ? 16 : 26); i++) {
      const a = r() * Math.PI * 2;
      const big = r() < 0.3;
      const R = edgeOf(0, a, s.seed) + 0.7 + r() * (big ? 3.6 : 2.2);
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      if (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1.2)) continue;
      rocks.push({ x, z, s: big ? 1.1 + r() * 0.9 : 0.35 + r() * 0.5, ry: r() * 6 });
    }
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const rm = put(new THREE.InstancedMesh(rockGeometry(r, 0.72, low ? 2 : 3), mossRock(), rocks.length));
    rm.userData.noSnow = false;
    rm.name = 'termas-piedras';
    rocks.forEach((k, i) => rm.setMatrixAt(i, M.compose(new THREE.Vector3(k.x, k.s * 0.16, k.z), Q.setFromAxisAngle(Y, k.ry), new THREE.Vector3(k.s, k.s, k.s))));
    // Cempasúchil: la tibieza las hace florecer todo el año.
    const N = low ? 60 : 130;
    const fm = put(new THREE.InstancedMesh(marigoldGeometry(0.13), marigoldMaterial(), N));
    fm.name = 'termas-flores';
    for (let i = 0; i < N; i++) {
      const c = Math.floor(i / 6);
      const q = rand(c * 91 + 7 + Math.floor(s.seed * 999));
      const a = q() * Math.PI * 2 + (r() - 0.5) * 0.07;
      const R = edgeOf(0, a, s.seed) + 1 + q() * 3.4 + (r() - 0.5) * 0.9;
      const k = 0.75 + r() * 0.7;
      fm.setMatrixAt(i, M.compose(new THREE.Vector3(Math.cos(a) * R, 0.09 + r() * 0.1, Math.sin(a) * R), Q.setFromAxisAngle(Y, r() * 6), new THREE.Vector3(k, k, k)));
    }
    fm.computeBoundingSphere();
    fog = put(steam(U, s.seed, reduced ? 18 : low ? 54 : 90), true);
    fog.userData.noAO = fog.userData.noSun = true;
    float = floating(U, uLamps, s.seed, low ? 14 : 24);
    put(float.cups, true).name = 'termas-velitas';
    put(float.halo, true).userData.noAO = true;
    // Choques: los faroles y las piedras grandes.
    const list = [...lamps.map((l) => ({ x: s.x + l.x, z: s.z + l.z, r: 0.12 })), ...rocks.filter((k) => k.s > 0.8).map((k) => ({ x: s.x + k.x, z: s.z + k.z, r: k.s * 0.42 }))];
    while (solid.length < list.length) { const c = { x: 0, z: 0, r: 0, ground: true, low: true }; solid.push(c); colliders.circles.push(c); }
    list.forEach((c, i) => Object.assign(solid[i], c));
    rs = solid.map((c) => c.r);
  }
  return {
    root,
    get at() { return here; },
    // La pileta que está cerca (o null). Se arma una sola por vez.
    set(s) {
      if (s && (!here || here.key !== s.key)) build(s);
      root.visible = !!s;
      solid.forEach((c, i) => { c.r = s ? rs[i] : 0; });
    },
    update(t, h) {
      if (!root.visible) return;
      fog.material.uniforms.uPx.value = h;
      float.halo.material.uniforms.uPx.value = h;
      float.update(t);
    },
  };
}
