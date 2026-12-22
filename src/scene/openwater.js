// El agua del mundo abierto: los ríos y las lagunitas de streams.js, en una sola malla y un solo dibujo. Antes eran discos
// pisándose en una ventana de 160 m: de cerca se notaban los bordes redondos y volando se cortaban de golpe. Ahora cada río
// es una cinta continua con sus orillas, que se ve hasta donde llega la bruma. En Navidad el hielo crece desde las orillas,
// con nieve en el borde, y en el medio corre un canal de agua oscura donde se reflejan la aurora, las estrellas y la luna.
import * as THREE from 'three';
import { DAY_U, DAY_GLSL } from './daylight.js';
import { WATER_GLSL } from './waterfx.js';
import { MIRROR_GLSL, MIRROR_U, wantsMirror } from './mirror.js';
import { riverEdge, riversNear, openPondAt, GARDEN_R } from './streams.js';

const CH = 96; // metros de río por tramo
const ROWS = 33;
const LAT = 9;
const ST = 12; // floats por vértice
const POND_SEG = 18;
const POND_RINGS = 4;
const POND_V = 1 + POND_SEG * POND_RINGS;
const sm = THREE.MathUtils.smoothstep;

const FRAG = /* glsl */ `
  uniform float uTime; uniform float uFrost; uniform vec3 uFog; uniform float uDen; uniform vec3 uMoon;
  varying vec3 vW; varying vec4 vI; varying vec4 vS; varying float vA;
  float wh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }
  float crack(vec2 p, float w){ float a = abs(wn(p) - 0.5) + abs(wn(p * 2.3 + 7.0) - 0.5) * 0.28; return 1.0 - smoothstep(0.0, w, a); }
  // Lo que se refleja: la noche violeta del jardín o, en Navidad, la noche azul con la aurora hacia el norte.
  ${DAY_GLSL}
  ${WATER_GLSL}
  ${MIRROR_GLSL}
  vec3 skyAt(vec3 R){
    float up = max(R.y, 0.03);
    float low = 1.0 - smoothstep(0.12, 0.8, R.y);
    float band = 0.5 + 0.5 * sin(R.x / up * 1.7 + sin(R.x / up * 0.7 + uTime * 0.09) * 1.9 + uTime * 0.11);
    vec3 w = mix(vec3(0.1, 0.12, 0.27), vec3(0.018, 0.03, 0.1), smoothstep(0.0, 0.7, R.y));
    w += mix(vec3(0.04, 0.6, 0.38), vec3(0.3, 0.16, 0.58), smoothstep(0.15, 0.6, R.y)) * band * band * smoothstep(-0.35, 0.65, -R.z) * (0.3 + 0.6 * low);
    vec3 n = mix(vec3(0.24, 0.07, 0.19), vec3(0.02, 0.02, 0.07), smoothstep(0.0, 0.55, R.y));
    vec3 c = mix(n, w, uFrost);
    vec2 st = R.xz / up * 26.0;
    float sh = wh(floor(st));
    c += vec3(0.9, 0.95, 1.2) * step(0.965, sh) * (1.0 - smoothstep(0.06, 0.32, length(fract(st) - 0.5))) * (0.5 + 0.5 * sin(uTime * 2.0 + sh * 90.0)) * (1.0 - low);
    float m = max(dot(R, uMoon), 0.0);
    c = daySky(c, R.y);
    return c + vec3(1.0, 0.95, 0.86) * (pow(m, 380.0) * 2.6 * (1.0 - 0.6 * uDay) + pow(m, 24.0) * 0.2);
  }
  void main(){
    float hw = vI.y;
    float flow = vI.z;
    vec2 P = vW.xz;
    float d = length(vW - cameraPosition);
    float fine = 1.0 - smoothstep(30.0, 150.0, d);
    float big = clamp(hw / 6.0, 0.4, 1.0);
    // La orilla: nunca pareja.
    float e = vI.x + (wn(P * 0.27) - 0.5) * 2.0 * big + (wn(P * 1.15 + 7.0) - 0.5) * 0.5;
    if (e > 3.4 || vA < 0.004) discard;
    vec3 V = normalize(vW - cameraPosition);
    vec2 mo = normalize(uMoon.xz);
    vec2 nb = vS.zw; // hacia afuera del río
    float a;
    vec3 c;
    float n2 = wn(P * 0.21 + 9.0);
    float grain = wn(P * 3.1);

    // ---- el agua que corre
    float sp = flow * (0.7 + 0.5 * smoothstep(0.0, 1.0, -e / hw));
    vec2 adv, hop; float fk;
    wtFlow(4.4, adv, hop, fk);
    bool still = flow < 0.01;
    vec2 q = still ? P + vec2(uTime * 0.12, -uTime * 0.08) : vec2(vS.x - uTime * flow * 0.95, vS.y);
    vec2 qa = still ? q : vec2(vS.x - sp * adv.x * 1.5, vS.y) + hop.x;
    vec2 qb = still ? q : vec2(vS.x - sp * adv.y * 1.5, vS.y) + hop.y + 3.7;
    if (still) fk = 0.0;
    vec2 k1 = vec2(0.42, 0.85), k2 = vec2(1.7, 2.9);
    vec2 gr = mix(wtSlope(qa * k1), wtSlope(qb * k1), fk).xy * 0.4 + mix(wtSlope(qa * k2), wtSlope(qb * k2), fk).xy * 0.16;
    gr *= mix(0.22, 1.0, 1.0 - smoothstep(20.0, 170.0, d));
    // La cinta gira: las olitas van con la corriente (nb es el costado; su perpendicular, el largo).
    vec2 gw = flow < 0.01 ? gr : gr.x * vec2(nb.y, -nb.x) + gr.y * nb;
    vec3 N = normalize(vec3(-gw.x, 1.0, -gw.y));
    vec3 R = reflect(V, N);
    R.y = abs(R.y);
    float fres = 0.05 + 0.95 * pow(clamp(1.0 + dot(V, N), 0.0, 1.0), 4.0);
    float deep = smoothstep(0.0, 1.0, -e / max(hw * 0.7, 1.0));
    // Se ve el fondo cerca de la orilla y se pierde hacia el medio.
    float dep = min(hw * 0.4, 2.4) * (1.0 - exp(min(e, 0.0) * 0.8));
    vec3 body = wtThrough(P, dep, -V, gw, fine);
    vec3 sky = skyAt(R);
    {
      // Lo de enfrente: la otra orilla.
      vec3 Rm = reflect(V, normalize(vec3(-gw.x * 0.5, 1.0, -gw.y * 0.5)));
      Rm.y = abs(Rm.y);
      float right = dot(Rm.xz, nb) * (vS.y < 0.0 ? -1.0 : 1.0);
      float D = still ? hw + 13.0 : (hw - vS.y * sign(right)) / max(abs(right), 0.18) + 13.0;
      sky = wtMirror(vW, Rm, D, sky);
    }
    fres = max(fres, 0.09 + 0.8 * pow(clamp(1.0 + dot(V, N), 0.0, 1.0), 2.6));
    vec3 water = mix(body, sky, clamp(fres * 0.95 + 0.04, 0.0, 1.0));
    // Hilos de la corriente: largos y finitos, se abren y se juntan.
    float a1 = wn(vec2(q.x * 0.22, q.y * 1.5 + wn(q * 0.18) * 2.4));
    float a2 = wn(vec2(q.x * 0.3 - uTime * flow * 0.25, q.y * 2.3 + 11.0));
    float line = pow(1.0 - abs(a1 - a2), 14.0) * step(0.01, flow) * (1.0 - 0.85 * uDay) * 0.6;
    water += mix(vec3(0.06, 0.4, 0.58), vec3(0.13, 0.2, 0.29), uFrost) * line * (0.35 + 0.65 * deep) * mix(0.35, 1.0, fine);
    // Plancton del jardín (fuera de Navidad).
    vec2 gp = q * vec2(1.6, 3.2);
    float gh = wh(floor(gp));
    water += vec3(0.15, 0.9, 1.3) * step(0.965, gh) * (0.5 + 0.5 * sin(uTime * 2.4 + gh * 90.0)) * (1.0 - smoothstep(0.08, 0.32, length(fract(gp) - 0.5))) * (1.0 - uFrost) * (1.0 - uDay) * fine;

    if (uFrost > 0.5) {
      // Témpanos chatos que baja la corriente.
      vec2 fq = vec2(q.x * 0.5, q.y * 0.62);
      float fl = wn(fq) * 0.72 + wn(fq * 2.7 + 5.0) * 0.28;
      float plate = smoothstep(0.665, 0.68, fl) * step(0.01, flow);
      water *= 1.0 - 0.45 * smoothstep(0.62, 0.665, fl) * (1.0 - plate);
      water = mix(water, vec3(0.3, 0.38, 0.56) * (0.75 + 0.4 * grain), plate);
      // El hielo que crece desde las orillas (las lagunitas, enteras).
      float iw = flow < 0.01 ? 99.0 : hw * (0.3 + 0.42 * wn(P * 0.12 + 2.0)) + (wn(P * 0.7) - 0.5) * 1.1;
      float ice = 1.0 - smoothstep(iw - 0.05, iw + 0.05, -e);
      vec3 Ri = reflect(V, normalize(vec3((n2 - 0.5) * 0.05, 1.0, (wn(P * 0.19 - 4.0) - 0.5) * 0.05)));
      float fi = 0.1 + 0.8 * pow(clamp(1.0 + V.y, 0.0, 1.0), 3.0);
      vec3 ic = mix(vec3(0.05, 0.14, 0.24), vec3(0.13, 0.3, 0.4), exp(e * 0.5)) * (0.75 + 0.5 * wn(P * 0.5));
      ic = mix(ic, vec3(0.4, 0.58, 0.72), clamp(crack(P * 0.13, 0.022) * 0.8 + crack(P * 0.6, 0.035) * 0.4 * fine, 0.0, 1.0) * 0.5);
      ic = mix(dayLit(ic), wtMirror(vW, Ri, hw + 13.0, skyAt(Ri)), fi);
      // Nieve soplada sobre el hielo, más cerca de la orilla.
      float dust = smoothstep(0.42, 0.72, wn(P * vec2(0.16, 0.3) + 4.0) * 0.7 + n2 * 0.3 + 0.34 * smoothstep(-hw * 0.5, 0.0, e));
      vec3 snow = dayLit(vec3(0.3, 0.355, 0.6)) * (1.0 + 0.35 * uDay) * (0.82 + 0.22 * n2 + 0.12 * grain * fine);
      ic = mix(ic, snow * 0.92, dust);
      // Borde del hielo: un filo claro y su sombra sobre el agua.
      float lip = 1.0 - smoothstep(0.0, 0.22, abs(-e - iw + 0.12));
      water *= 1.0 - 0.6 * smoothstep(iw + 0.75, iw + 0.05, -e);
      c = mix(water, ic + vec3(0.16, 0.2, 0.24) * lip * step(-e, iw), ice);
      // La barranca de nieve: iluminada si mira a la luna, en sombra si le da la espalda, y su sombra sobre el hielo.
      float lit = dot(-nb, mo);
      c *= 1.0 - 0.5 * smoothstep(-1.5 * big - 0.3, -0.1, e) * smoothstep(0.05, 0.75, -lit);
      vec3 bank = snow * (0.62 + 0.72 * max(lit, 0.0) - 0.26 * max(-lit, 0.0));
      float in_ = smoothstep(-0.32, -0.12, e);
      c = mix(c, bank, in_);
      // Hacia afuera la nieve se redondea y se funde con la del suelo.
      c = mix(c, snow * 1.12, smoothstep(0.15, 0.75, e));
      a = 1.0 - smoothstep(0.35, 2.7, e);
    } else {
      float foam = wtFoam(still ? P : vec2(vS.x - uTime * flow, vS.y), -e, step(0.01, flow));
      if (!still) foam = max(foam, mix(wtStrand(qa * 0.8), wtStrand(qb * 0.8), fk) * (0.3 + 0.25 * deep));
      water = mix(water, wtFoamCol(), foam * 0.75 * mix(0.3, 1.0, fine));
      // Destellos del sol en las olitas.
      vec2 sg = P * 4.0 + gw * 9.0;
      water += vec3(1.5, 1.35, 1.0) * step(0.95, wtH(floor(sg))) * (1.0 - smoothstep(0.05, 0.3, length(fract(sg) - 0.5))) * pow(0.5 + 0.5 * sin(uTime * 2.6 + wtH(floor(sg) + 3.0) * 60.0), 6.0) * uDay * fine;
      // Orilla de arena y piedritas: mojada contra el agua, seca hacia el pasto, deshilachada.
      vec3 lamp = mix(vec3(0.085, 0.075, 0.13), uDayTint * 0.62, uDay);
      vec3 sand = wtBed(P, fine) * lamp * mix(0.42, 1.0, smoothstep(0.1, 0.8, e + (n2 - 0.5) * 0.5));
      c = mix(water, sand, smoothstep(-0.05, 0.04, e));
      a = 1.0 - smoothstep(0.7, 1.7, e + (wn(P * 1.7) - 0.5) * 1.1 + (grain - 0.5) * 0.4);
    }
    float f = 1.0 - exp(-uDen * uDen * d * d);
    gl_FragColor = vec4(mix(c, uFog, clamp(f, 0.0, 1.0)), a * vA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createOpenWater(root, { tier, fog, moon, uTime, uFrost, dry }) {
  const VIEW = tier.grass >= 18000 ? 470 : tier.grass < 10000 ? 300 : 360;
  const PVIEW = Math.min(VIEW, 230);
  const MAXC = Math.ceil((VIEW * 2) / CH + 2) * 5;
  const MAXP = 60;
  const VC = ROWS * LAT;
  const nV = MAXC * VC + MAXP * POND_V;
  const buf = new THREE.InterleavedBuffer(new Float32Array(nV * ST), ST).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0));
  geo.setAttribute('aI', new THREE.InterleavedBufferAttribute(buf, 4, 3)); // orilla, medio ancho, corriente, —
  geo.setAttribute('aS', new THREE.InterleavedBufferAttribute(buf, 4, 7)); // largo, costado, normal de la orilla
  geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(buf, 1, 11));
  // Índices de un tramo y de una lagunita (se repiten corridos).
  const chunkIx = [];
  for (let i = 0; i < ROWS - 1; i++) for (let k = 0; k < LAT - 1; k++) { const a = i * LAT + k; const b = a + LAT; chunkIx.push(a, b, a + 1, a + 1, b, b + 1); }
  const pondIx = [];
  for (let i = 0; i < POND_SEG; i++) {
    const j = (i + 1) % POND_SEG;
    pondIx.push(0, 1 + j, 1 + i);
    for (let r = 0; r < POND_RINGS - 1; r++) { const a = 1 + r * POND_SEG; pondIx.push(a + i, a + j, a + POND_SEG + i, a + j, a + POND_SEG + j, a + POND_SEG + i); }
  }
  const index = new THREE.BufferAttribute(new (nV > 65000 ? Uint32Array : Uint16Array)(MAXC * chunkIx.length + MAXP * pondIx.length), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setIndex(index);
  geo.setDrawRange(0, 0);
  const U = { ...DAY_U, ...MIRROR_U, uTime, uFrost, uFog: { value: fog.color }, uDen: { value: fog.density }, uMoon: { value: moon.clone().normalize() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: 'attribute vec4 aI; attribute vec4 aS; attribute float aA; varying vec3 vW; varying vec4 vI; varying vec4 vS; varying float vA; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vI = aI; vS = aS; vA = aA; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'agua-abierta';
  wantsMirror(mesh);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.userData.noSnow = true;
  root.add(mesh);

  const cache = new Map();
  const EMPTY = new Float32Array(0);
  function chunk(r, i) {
    const key = `${r.id}|${i}`;
    let A = cache.get(key);
    if (A) return A;
    A = new Float32Array(VC * ST);
    let o = 0;
    let any = false;
    for (let j = 0; j < ROWS; j++) {
      const s = (i + j / (ROWS - 1)) * CH;
      const c = r.f(s);
      const df = r.f(s + 0.5) - r.f(s - 0.5);
      const l = Math.hypot(1, df);
      const w = r.w(s);
      // Costado del río (a la derecha de la curva).
      const nx = r.axis === 'z' ? 1 / l : -df / l;
      const nz = r.axis === 'z' ? -df / l : 1 / l;
      const cx = r.axis === 'z' ? c : s;
      const cz = r.axis === 'z' ? s : c;
      // Se apaga al llegar al jardín, a un lago helado y donde empieza el río del jardín.
      let k = sm(Math.hypot(cx, cz), GARDEN_R + 3, GARDEN_R + 7);
      if (r.min) k = sm(Math.abs(s), 67.5, 70.5);
      const reach = w + 4.4;
      const side = [-reach, -w - 1.5, -w, -w * 0.5, 0, w * 0.5, w, w + 1.5, reach];
      for (let q = 0; q < LAT; q++) {
        const lat = side[q];
        const x = cx + nx * lat;
        const z = cz + nz * lat;
        const sg = lat < 0 ? -1 : 1;
        const al = k * (q === 0 || q === LAT - 1 ? 0 : 1) * (dry && dry(x, z) ? 0 : 1);
        if (al > 0) any = true;
        A.set([x, 0.05, z, riverEdge(x, z), w, r.v, 0, s, lat, nx * sg, nz * sg, al], o);
        o += ST;
      }
    }
    if (!any) A = EMPTY;
    if (cache.size > 700) cache.clear();
    cache.set(key, A);
    return A;
  }
  const PA = new Float32Array(POND_V * ST);
  function pond(p) {
    let o = 0;
    const put = (x, z, nx, nz, al) => { PA.set([x, 0.05, z, Math.min(riverEdge(x, z), Math.hypot(x - p.x, z - p.z) - p.r), p.r, 0, 0, x, z, nx, nz, al], o); o += ST; };
    put(p.x, p.z, 0, 1, 1);
    for (const [k, al] of [[p.r * 0.6, 1], [p.r, 1], [p.r + 1.4, 1], [p.r + 3.6, 0]]) {
      for (let i = 0; i < POND_SEG; i++) { const a = (i / POND_SEG) * Math.PI * 2; put(p.x + Math.cos(a) * k, p.z + Math.sin(a) * k, Math.cos(a), Math.sin(a), al); }
    }
    return PA;
  }

  let bx = Infinity;
  let bz = Infinity;
  let todo = false;
  function rebuild(px, pz, budget) {
    let v = 0;
    let n = 0;
    let made = 0;
    let nc = 0;
    todo = false;
    const ix = index.array;
    for (const r of riversNear(px, pz, VIEW)) {
      const s0 = r.axis === 'z' ? pz : px;
      const c0 = r.axis === 'z' ? px : pz;
      for (let i = Math.floor((s0 - VIEW) / CH); i <= Math.floor((s0 + VIEW) / CH) && nc < MAXC; i++) {
        const sc = (i + 0.5) * CH;
        if (Math.hypot(sc - s0, r.f(sc) - c0) > VIEW + 40) continue;
        if (!cache.has(`${r.id}|${i}`)) {
          if (made >= budget) { todo = true; continue; }
          made++;
        }
        const A = chunk(r, i);
        if (!A.length) continue;
        buf.array.set(A, v * ST);
        for (let k = 0; k < chunkIx.length; k++) ix[n++] = chunkIx[k] + v;
        v += VC;
        nc++;
      }
    }
    let np = 0;
    const R = Math.ceil(PVIEW / 32);
    const c0 = Math.floor(px / 32);
    const c1 = Math.floor(pz / 32);
    // De cerca a lejos: si no entran todas, faltan las de más lejos.
    for (let k = 0; k <= R && np < MAXP; k++) {
      for (let a = -k; a <= k && np < MAXP; a++) {
        for (let b = -k; b <= k && np < MAXP; b += Math.abs(a) === k ? 1 : Math.max(1, 2 * k)) {
          const p = openPondAt(c0 + a, c1 + b);
          if (!p || (dry && dry(p.x, p.z))) continue;
          buf.array.set(pond(p), v * ST);
          for (let q = 0; q < pondIx.length; q++) ix[n++] = pondIx[q] + v;
          v += POND_V;
          np++;
        }
      }
    }
    buf.clearUpdateRanges();
    buf.addUpdateRange(0, v * ST);
    buf.needsUpdate = true;
    index.clearUpdateRanges();
    index.addUpdateRange(0, n);
    index.needsUpdate = true;
    geo.setDrawRange(0, n);
  }
  return {
    mesh,
    reset() { cache.clear(); bx = Infinity; },
    update(px, pz, fogNow) {
      if (fogNow) { U.uDen.value = fogNow.density; U.uFog.value = fogNow.color; }
      const first = bx === Infinity;
      const jump = first || Math.hypot(px - bx, pz - bz) > 200;
      if (todo || first || Math.hypot(px - bx, pz - bz) > 36) { bx = px; bz = pz; rebuild(px, pz, jump ? Infinity : 2); }
    },
  };
}
