// Nubes de algodón en el cielo del jardín: cúmulos esculpidos con bolitas de verdad (cada punto guarda hacia dónde mira),
// así el sol las ilumina del lado que corresponde y se doran al atardecer. Es una sola textura que da dos vueltas al horizonte
// y la lee el shader del cielo (world.js) con una consulta: ni un dibujo más.
//
// Se esculpen de a ratitos (2 ms por cuadro) con la persona ya adentro, y aparecen de a poco: no demoran la entrada.
import * as THREE from 'three';

const W = 2048;
const H = 256;
const TOP = 0.52; // hasta qué altura del cielo llega la textura (vP.y)
const RX = W / Math.PI; // píxeles por radián, a lo ancho (la textura cubre media vuelta)
const RY = H / TOP;

// Rojo: cuánta luz le llega de arriba. Verde: para qué costado mira. Azul: espesor. Alfa: densidad.
const blank = new THREE.DataTexture(new Uint8Array([0, 128, 0, 0]), 1, 1);
blank.needsUpdate = true;
export const CLOUD_U = { uClouds: { value: blank }, uCloudK: { value: 0 } };

export const CLOUD_GLSL = /* glsl */ `
  uniform sampler2D uClouds; uniform float uCloudK;
  // Devuelve el color del cielo con las nubes encima. d: dirección; s: la del sol; c: el cielo.
  vec3 paintClouds(vec3 c, vec3 d, vec3 s, float t, float amt, vec3 mid, vec3 low, vec3 hor, float day){
    if (amt < 0.004 || d.y < 0.0 || d.y > ${TOP.toFixed(2)}) return c;
    float az = atan(d.z, d.x + 1e-5);
    // Los bordes se deshilachan con un ruido finito: de cerca no se ve la textura estirada.
    vec3 q = d * 34.0 + vec3(t * 0.012, 0.0, 0.0);
    float w1 = n3(q); float w2 = n3(q * 2.3 + 5.0);
    vec2 uv = vec2(az / 3.14159265 + t * 0.00022, d.y / ${TOP.toFixed(2)}) + (vec2(w1, w2) - 0.5) * vec2(0.0075, 0.022);
    vec4 k = texture2D(uClouds, uv);
    float a = smoothstep(0.1, 0.62, k.a - (w2 * 0.6 + w1 * 0.4) * 0.2 * (1.0 - k.a * 0.6));
    if (a < 0.004) return c;
    vec2 toSun = normalize(vec2(s.x, s.z) + 1e-4);
    vec2 dh = normalize(vec2(d.x, d.z) + 1e-4);
    float side = toSun.y * dh.x - toSun.x * dh.y; // de qué lado queda el sol visto desde acá
    float facing = max(0.0, dot(toSun, dh));
    float lowSun = 1.0 - smoothstep(0.08, 0.6, s.y);
    float lit = k.r * mix(0.95, 0.5, lowSun) + (k.g * 2.0 - 1.0) * side * mix(0.28, 0.75, lowSun) + 0.12 + (w1 - 0.5) * 0.16;
    lit = smoothstep(0.16, 0.92, lit);
    vec3 hot = mix(vec3(1.0, 0.985, 0.95), mix(vec3(1.0, 0.8, 0.56), hor, 0.35), lowSun);
    vec3 cool = mix(mid, low, 0.55) * mix(vec3(0.86, 0.88, 0.95), vec3(0.82, 0.68, 0.82), lowSun);
    vec3 cc = mix(cool, hot, lit);
    // Contra el sol, el borde finito se enciende.
    cc += hot * (1.0 - smoothstep(0.0, 0.55, k.b)) * pow(facing, 5.0) * 0.3;
    cc = mix(mix(mid, low, 0.4) * 1.12, cc, day); // de noche, apenas una sombra más clara que el cielo
    float air = smoothstep(0.02, 0.17, d.y); // cerca del horizonte se funden en el aire
    cc = mix(mix(low, hor, 0.35), cc, 0.35 + 0.65 * air);
    return mix(c, cc, a * amt * (0.25 + 0.75 * air) * (1.0 - smoothstep(${(TOP * 0.82).toFixed(2)}, ${TOP.toFixed(2)}, d.y)));
  }`;

// Un cúmulo: base chata, copete redondo; bolas grandes en el medio y coliflor chiquita en el borde.
function cumulus(r, x, y, w, h) {
  const puffs = [];
  const n = Math.round(16 + w * 90);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * 2 - 1 + (r() - 0.5) * 0.12;
    const dome = Math.pow(Math.max(0, 1 - u * u), 0.62) * (0.72 + 0.28 * Math.sin(u * 5 + x * 9));
    const rad = (0.2 + 0.2 * dome + r() * 0.08) * h;
    puffs.push([x + u * w, y + rad * 0.45 + r() * Math.max(0, dome * h - rad), rad, r() * 0.35 * h]);
  }
  for (let i = 0; i < n * 1.4; i++) {
    const u = r() * 2 - 1;
    const dome = Math.pow(Math.max(0, 1 - u * u), 0.62) * (0.72 + 0.28 * Math.sin(u * 5 + x * 9));
    const rad = (0.07 + r() * 0.1) * h;
    puffs.push([x + u * w * 1.03, y + rad * 0.5 + dome * h * (0.55 + r() * 0.5), rad, 0.3 * h + r() * 0.2 * h]);
  }
  return puffs.map((p) => [...p, y, h]);
}

// La "arcilla": pinta bolitas y junta, en cada punto, luz de arriba, costado, espesor y densidad.
function clay(w, h, kx, ky) {
  const N = w * h;
  const sum = new Float32Array(N); // peso
  const up = new Float32Array(N);
  const side = new Float32Array(N);
  const thick = new Float32Array(N);
  const hole = new Float32Array(N).fill(1); // lo que se ve a través
  return {
    puff([px, py, rad, z, base, tall]) {
      const cx = px * kx;
      const cy = py * ky;
      const rx = rad * kx;
      const ry = rad * ky;
      const y1 = Math.min(h - 1, Math.ceil(cy + ry));
      for (let yy = Math.max(0, Math.floor(cy - ry)); yy <= y1; yy++) {
        const ny = (yy - cy) / ry;
        // La base se corta suave: chata, como las de verdad.
        const cut = Math.min(1, Math.max(0, (yy / ky - base + tall * 0.1) / (tall * 0.22)));
        if (cut <= 0) continue;
        for (let xx = Math.floor(cx - rx); xx <= cx + rx; xx++) {
          const nx = (xx - cx) / rx;
          const d2 = nx * nx + ny * ny;
          if (d2 >= 1) continue;
          const nz = Math.sqrt(1 - d2);
          const o = yy * w + (((xx % w) + w) % w);
          const k = Math.exp(((nz * rad + z) / tall) * 7) * nz;
          const rise = Math.min(1, (yy / ky - base) / tall);
          sum[o] += k;
          up[o] += k * Math.max(0, Math.min(1, 0.3 + ny * 0.5 + rise * 0.32));
          side[o] += k * nx;
          thick[o] = Math.min(1, thick[o] + nz * 0.32);
          hole[o] *= 1 - Math.min(0.96, nz * 1.25) * cut;
        }
      }
    },
    // Copia lo pintado a una textura de `W` de ancho, desde (x0, y0).
    fire(px, W, x0 = 0, y0 = 0) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = y * w + x;
          const d = ((y + y0) * W + x + x0) * 4;
          const k = sum[o] || 1;
          px[d] = (up[o] / k) * 255;
          px[d + 1] = 127.5 + (side[o] / k) * 127;
          px[d + 2] = thick[o] * 255;
          px[d + 3] = (1 - hole[o]) * 255;
        }
      }
    },
  };
}

const asTexture = (px, w, h) => {
  const t = new THREE.DataTexture(px, w, h);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};

// Trabaja de a `slice` ms por cuadro; al terminar, aparecen de a poco.
export function createClouds(r, slice = 2) {
  const puffs = [];
  // Una hilera de lejos, chata y baja; otras más grandes y altas, separadas para que se vea cielo entre ellas.
  for (let i = 0; i < 9; i++) puffs.push(...cumulus(r, (i + r() * 0.6) * (Math.PI / 9), 0.055 + r() * 0.03, 0.09 + r() * 0.09, 0.028 + r() * 0.022));
  for (let i = 0; i < 6; i++) puffs.push(...cumulus(r, (i + 0.2 + r() * 0.45) * (Math.PI / 6), 0.12 + r() * 0.05 + (i % 2) * 0.05, 0.14 + r() * 0.1, 0.075 + r() * 0.045));
  for (let i = 0; i < 3; i++) puffs.push(...cumulus(r, (i + 0.5 + r() * 0.4) * (Math.PI / 3), 0.32 + r() * 0.05, 0.08 + r() * 0.06, 0.032 + r() * 0.02));
  const c = clay(W, H, RX, RY);
  let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < puffs.length && performance.now() - t0 < slice) c.puff(puffs[i++]);
    if (i < puffs.length) return false;
    const px = new Uint8Array(W * H * 4);
    c.fire(px, W);
    const t = asTexture(px, W, H);
    t.wrapS = THREE.RepeatWrapping;
    CLOUD_U.uClouds.value = t;
    return true;
  };
  let ready = false;
  return {
    // Cada cuadro, una vez adentro.
    update(dt) {
      if (!ready) ready = step();
      else if (CLOUD_U.uCloudK.value < 1) CLOUD_U.uCloudK.value = Math.min(1, CLOUD_U.uCloudK.value + dt / 4);
    },
  };
}

// Cuatro cúmulos sueltos en una sola textura (dos por dos), para las nubes que flotan en los pisos altos (heaven.js).
export const LOOSE = { w: 512, h: 256 };
export function looseClouds(r) {
  const { w, h } = LOOSE;
  const px = new Uint8Array(w * 2 * h * 2 * 4);
  for (let v = 0; v < 4; v++) {
    const c = clay(w, h, w / 2, h);
    const tall = 0.52 + r() * 0.12;
    for (const p of cumulus(r, 1, 0.13, 0.62 + r() * 0.1, tall)) c.puff(p);
    c.fire(px, w * 2, (v % 2) * w, (v >> 1) * h);
  }
  return asTexture(px, w * 2, h * 2);
}
