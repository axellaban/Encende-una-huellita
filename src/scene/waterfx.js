// Lo que comparten todas las aguas (el río del jardín, el estanque y los ríos del mundo abierto): el fondo de arena y
// piedritas que se ve a través, corrido por la refracción; la luz que baila en el fondo; el color que toma el agua con la
// profundidad (turquesa donde se hace pie, hondo en el medio) y la espuma de la orilla.
// Antes van `uTime`, `uFrost` y DAY_GLSL (daylight.js).
export const WATER_GLSL = /* glsl */ `
  float wtH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float wtN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wtH(i), wtH(i + vec2(1.0, 0.0)), f.x), mix(wtH(i + vec2(0.0, 1.0)), wtH(i + vec2(1.0, 1.0)), f.x), f.y); }
  // Arena con piedritas redondas: cada una con su color y su luz de costado.
  vec3 wtBed(vec2 P, float fine){
    float s = wtN(P * 0.9);
    vec3 c = mix(vec3(0.2, 0.15, 0.095), vec3(0.42, 0.33, 0.215), s * 0.6 + wtN(P * 5.3) * 0.4);
    vec2 g = P * 3.5, i0 = floor(g), f = g - i0;
    float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0), to = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 k = i0 + o;
      vec2 r = o + vec2(wtH(k), wtH(k + 17.3)) * 0.78 + 0.11 - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = k; to = r; } else if (d < d2) d2 = d;
    }
    float rim = sqrt(d2) - sqrt(d1);
    float h = wtH(id + 5.1);
    float has = step(h, 0.32 + 0.6 * smoothstep(0.35, 0.7, wtN(P * 0.37 + 4.0)));
    vec3 st = mix(vec3(0.24, 0.235, 0.25), vec3(0.44, 0.38, 0.31), fract(h * 7.7));
    st = mix(st, vec3(0.3, 0.2, 0.17), step(0.8, fract(h * 23.1)));
    st *= 0.62 + 0.75 * smoothstep(-0.35, 0.45, dot(to, vec2(0.55, 0.62)) + 0.12); // la luz le pega de un lado
    return mix(c, mix(c * 0.45, st, smoothstep(0.03, 0.17, rim)), has * fine);
  }
  // Redes de luz que se arman y se desarman.
  float wtCaustic(vec2 p){
    vec2 w = vec2(wtN(p * 0.7 + uTime * 0.21), wtN(p * 0.7 - uTime * 0.17 + 9.0));
    float a = abs(wtN(p * 1.5 + w * 1.5) - wtN(p * 1.7 - w * 1.4 + 5.0));
    return pow(1.0 - clamp(a * 1.6, 0.0, 1.0), 7.0);
  }
  // Lo que se ve a través del agua. V: hacia la cámara; n: la inclinación de la olita; dep: metros de fondo.
  vec3 wtThrough(vec2 P, float dep, vec3 V, vec2 n, float fine){
    vec2 B = P - V.xz / max(V.y, 0.3) * dep * 0.72 - n * (0.25 + dep * 0.9);
    vec3 lamp = mix(mix(vec3(0.075, 0.105, 0.19), vec3(0.11, 0.16, 0.27), uFrost), uDayTint * vec3(0.7, 0.72, 0.8), uDay);
    vec3 bed = wtBed(B, fine) * lamp * (0.62 + wtCaustic(B) * (0.5 + 1.5 * uDay) * exp(-dep * 0.45) * fine);
    vec3 T = exp(-dep * vec3(2.5, 0.78, 0.62));
    vec3 far = mix(mix(vec3(0.003, 0.024, 0.05), vec3(0.008, 0.035, 0.066), uFrost), mix(vec3(0.012, 0.2, 0.25), vec3(0.03, 0.17, 0.27), uFrost) * (0.55 + 0.3 * uDayTint), uDay);
    return bed * T + far * (1.0 - T);
  }
  // Espuma: un hilito que besa la orilla y va y viene, y copos sueltos que arrastra la corriente. e: metros adentro del agua.
  float wtFoam(vec2 q, float e, float run){
    float br = 0.13 + 0.09 * sin(uTime * 0.9 + q.x * 0.8) + (wtN(q * 1.6 + 3.0) - 0.5) * 0.24;
    float line = (1.0 - smoothstep(0.02, 0.09, abs(e - br))) * smoothstep(0.25, 0.6, wtN(q * 2.3 - uTime * 0.15));
    float n = wtN(vec2(q.x * 1.5, q.y * 3.4)) * 0.6 + wtN(vec2(q.x * 3.7, q.y * 7.0) + 5.0) * 0.4;
    float bits = smoothstep(0.62, 0.72, n) * (1.0 - smoothstep(0.1, 1.3, e)) * run;
    return clamp(line * 0.8 + bits, 0.0, 1.0);
  }
  vec3 wtFoamCol(){ return mix(vec3(0.16, 0.24, 0.36), vec3(0.62, 0.68, 0.7) * mix(vec3(1.0), uDayTint * 0.66, 0.6), uDay); }
  // La corriente: el dibujo avanza un ratito y vuelve a empezar, con dos copias a destiempo que se funden (si avanzara para
  // siempre, el medio —más rápido— se iría estirando contra las orillas hasta volverse rayas). Da el avance de cada copia
  // (en segundos), el salto de dibujo de cada una y cuánto pesa la segunda.
  void wtFlow(float per, out vec2 adv, out vec2 hop, out float k){
    float a = uTime / per, b = a + 0.5;
    adv = (vec2(fract(a), fract(b)) - 0.5) * per;
    hop = floor(vec2(a, b)) * vec2(7.31, 5.77);
    k = abs(1.0 - 2.0 * fract(a));
  }
  float wtRip(vec2 p){ return wtN(p) * 0.62 + wtN(p * 2.13 + 3.1) * 0.27 + wtN(p * 4.7 + 8.0) * 0.11; }
  vec3 wtSlope(vec2 p){ float o = wtRip(p); return vec3(vec2(wtRip(p + vec2(0.07, 0.0)) - o, wtRip(p + vec2(0.0, 0.07)) - o) / 0.07, o); }
  // Hebras de espuma que la corriente estira y arrastra.
  float wtStrand(vec2 q){
    float w = wtN(q * vec2(0.55, 1.1) + 11.0);
    float a = abs(wtN(vec2(q.x * 0.6, q.y * 3.1 + w * 1.6)) - 0.5);
    return (1.0 - smoothstep(0.012, 0.075, a)) * smoothstep(0.42, 0.74, wtN(q * vec2(0.9, 1.7) + 31.0));
  }
`;
