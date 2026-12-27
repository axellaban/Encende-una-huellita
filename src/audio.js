// Sonido generado en el momento con Web Audio: guitarra de cuerdas punteadas en vals (composición
// propia, progresión menor típica de la canción mexicana), un colchón muy suave, grillos y efectos.
// No usa archivos, así que no hay nada que descargar ni licenciar.
let ctx = null;
let music = null;
let nature = null;
let sfx = null;
let chimeTimer = null;
let cricketTimer = null;
let bubbleTimer = null;
let stream = null; // el murmullo del río (sube cuando estás cerca)
let riverK = 0;
let fireGain = null; // el fuego de la fogata
let fireK = 0;
let crackleTimer;
let windGain = null; // el viento del vuelo en trineo
let windBp = null;
let windK = 0;
let musicOn = false;
let soundsOn = true;

const ROOT = 196; // Sol
const semis = (n) => ROOT * 2 ** (n / 12);

function init() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  music = ctx.createGain();
  music.gain.value = 0;
  nature = ctx.createGain();
  nature.gain.value = 0;
  sfx = ctx.createGain();
  sfx.gain.value = 0.9;
  // Reverb simple (eco corto filtrado) para que todo suene a jardín abierto.
  const delay = ctx.createDelay();
  delay.delayTime.value = 0.32;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 1800;
  delay.connect(damp).connect(fb).connect(delay);
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  delay.connect(wet).connect(out);
  for (const g of [music, nature, sfx]) {
    g.connect(out);
    g.connect(delay);
  }

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 850;
  lp.connect(music);
  for (const n of [0, 7, 12, 16, 19]) {
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = semis(n - 12);
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = 0.012;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + Math.random() * 0.08;
      const lg = ctx.createGain();
      lg.gain.value = 0.02;
      lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(lp);
      o.start();
      lfo.start();
    }
  }

  // Brisa: ruido filtrado muy bajito.
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'lowpass';
  bp.frequency.value = 420;
  const ng = ctx.createGain();
  ng.gain.value = 0.05;
  noise.connect(bp).connect(ng).connect(nature);
  noise.start();

  // El río: el mismo ruido con un filtro que se mueve (borbotea), más fuerte cerca del agua.
  const shp = ctx.createBiquadFilter();
  shp.type = 'highpass';
  shp.frequency.value = 240;
  const sbp = ctx.createBiquadFilter();
  sbp.type = 'bandpass';
  sbp.frequency.value = 760;
  sbp.Q.value = 0.55;
  const wob = ctx.createOscillator();
  wob.frequency.value = 0.37;
  const wg = ctx.createGain();
  wg.gain.value = 280;
  wob.connect(wg).connect(sbp.frequency);
  wob.start();
  stream = ctx.createGain();
  stream.gain.value = 0.22 * riverK;
  const water = ctx.createBufferSource();
  water.buffer = buf;
  water.loop = true;
  water.playbackRate.value = 0.83;
  water.connect(shp).connect(sbp).connect(stream).connect(nature);
  water.start();
  scheduleBubble();

  // La fogata (Navidad): un soplo grave del fuego y chasquidos sueltos de la leña, según qué tan cerca estés.
  const flp = ctx.createBiquadFilter();
  flp.type = 'lowpass';
  flp.frequency.value = 420;
  fireGain = ctx.createGain();
  fireGain.gain.value = 0.3 * fireK;
  const roar = ctx.createBufferSource();
  roar.buffer = buf;
  roar.loop = true;
  roar.playbackRate.value = 0.41;
  roar.connect(flp).connect(fireGain).connect(nature);

  // El viento del vuelo en trineo: ruido por un pasabanda que sube de tono con la velocidad (va por los efectos).
  windBp = ctx.createBiquadFilter();
  windBp.type = 'bandpass';
  windBp.frequency.value = 500;
  windBp.Q.value = 0.7;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  const wind = ctx.createBufferSource();
  wind.buffer = buf;
  wind.loop = true;
  wind.playbackRate.value = 0.7;
  wind.connect(windBp).connect(windGain).connect(sfx);
  wind.start();
  roar.start();
  scheduleCrackle();

  scheduleChime();
  scheduleCricket();
}

// Cuerda punteada: triángulo + diente de sierra con filtro que se cierra, como una guitarra de nylon.
function pluck(midi, t, vel = 1) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(Math.min(5200, f * 9), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.4), t + 0.45);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.07 * vel, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  for (const [type, k, det] of [['triangle', 1, 0], ['sawtooth', 0.35, 4]]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = det;
    const og = ctx.createGain();
    og.gain.value = k;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(t + 2.7);
  }
  lp.connect(g).connect(music);
}

// Vals lento: bajo en el 1, acorde en el 2 y el 3. Am – Dm – G – C – F – Dm – E7 – Am.
const CHORDS = [
  [45, [57, 60, 64]], [50, [57, 62, 65]], [43, [55, 59, 62]], [48, [55, 60, 64]],
  [41, [57, 60, 65]], [50, [57, 62, 65]], [40, [56, 59, 62, 64]], [45, [57, 60, 64]],
];
const MELODY = [76, 74, 72, 71, 72, 74, 72, 69, 77, 76, 74, 72, 71, 72, 69, null];
// En el cielo: mayor y luminoso. C – G/B – Am – F – C – F – G – C.
const SKY_CHORDS = [
  [48, [64, 67, 72]], [47, [62, 67, 71]], [45, [64, 69, 72]], [41, [65, 69, 72]],
  [48, [64, 67, 72]], [41, [65, 69, 74]], [43, [62, 67, 71]], [48, [64, 67, 72]],
];
const SKY_MELODY = [79, 81, 79, 76, 77, 76, 74, 72, 84, 83, 81, 79, 77, 79, 76, null];
// Campanita: dos senos con caída larga (para el salón y el cielo).
function bell(midi, t, vel = 1) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.05 * vel, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
  for (const [k, m] of [[1, 1], [0.35, 2.003], [0.12, 3.01]]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * m;
    const og = ctx.createGain();
    og.gain.value = k;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + 3.7);
  }
  g.connect(music);
}
// Navidad: vals de cajita de música en Sol mayor (composición propia), campanitas en la melodía y
// cascabeles suaves en el 2 y el 3. Cada compás: [bajo, acorde, [[nota, tiempo], ...]].
// G – Em – C – D – G – Bm – Am – D7 – C – G/B – Am – D – G – Em – D7 – G.
const G = [59, 62, 67], EM = [59, 64, 67], C = [60, 64, 67], D = [57, 62, 66], BM = [59, 62, 66], AM = [57, 60, 64], D7 = [57, 60, 66];
const WINTER_WALTZ = [
  [43, G, [[83, 0], [81, 1], [79, 2]]], [40, EM, [[76, 0], [79, 2]]], [48, C, [[84, 0], [83, 2]]], [50, D, [[81, 0]]],
  [43, G, [[79, 0], [83, 1], [86, 2]]], [47, BM, [[86, 0], [83, 2]]], [45, AM, [[81, 0], [84, 1], [83, 2]]], [50, D7, [[81, 0], [78, 2]]],
  [48, C, [[79, 0], [76, 2]]], [47, G, [[79, 0], [83, 2]]], [45, AM, [[84, 0], [83, 1], [81, 2]]], [50, D, [[78, 0], [81, 2]]],
  [43, G, [[83, 0], [86, 2]]], [40, EM, [[88, 0], [86, 1], [83, 2]]], [50, D7, [[81, 0], [84, 1], [78, 2]]], [43, G, [[79, 0]]],
];
let noiseBuf = null;
function whiteNoise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
// Cascabeles del vals: un soplo de ruido agudo muy corto.
function shaker(t, vel = 1) {
  const src = ctx.createBufferSource();
  src.buffer = whiteNoise();
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.03 * vel, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  src.connect(hp).connect(g).connect(music);
  src.start(t);
  src.stop(t + 0.2);
}

// 'garden' (vals en menor con guitarra), 'hall' (más lento, con campanitas en la melodía)
// o 'sky' (mayor, campanitas y guitarra suave, más lento).
let mood = 'garden';
export function setMood(m) { if (m === 'market' && mood !== m) bar = 0; mood = m; }
// El mercado: un son alegre en Re mayor, en 6/8 (composición propia): bajo y rasguido de guitarra, marimba en terceras y maracas.
const RE = [62, 66, 69], LA = [61, 64, 67], SOL = [59, 62, 67], SIM = [59, 62, 66], MIM = [59, 64, 67];
const MARKET_SON = [
  [38, 45, RE, [[78, 0], [81, 2], [78, 3], [74, 5]]], [38, 45, RE, [[76, 0], [74, 2], [69, 3]]],
  [45, 40, LA, [[73, 0], [76, 2], [79, 3], [76, 5]]], [45, 40, LA, [[78, 0], [76, 3]]],
  [45, 40, LA, [[76, 0], [79, 2], [81, 3], [79, 5]]], [45, 40, LA, [[78, 0], [76, 2], [73, 3]]],
  [38, 45, RE, [[74, 0], [78, 2], [81, 3], [86, 5]]], [38, 45, RE, [[81, 0]]],
  [43, 38, SOL, [[83, 0], [83, 2], [81, 3], [79, 5]]], [43, 47, SOL, [[78, 0], [79, 2], [83, 3]]],
  [38, 45, RE, [[81, 0], [78, 2], [74, 3], [78, 5]]], [47, 42, SIM, [[81, 0], [78, 3]]],
  [40, 47, MIM, [[79, 0], [78, 2], [76, 3], [74, 5]]], [45, 40, LA, [[73, 0], [76, 2], [81, 3]]],
  [38, 45, RE, [[78, 0], [76, 2], [73, 3], [76, 5]]], [38, 45, RE, [[74, 0]]],
];
// Barra de marimba: un seno con su armónico alto, que se apaga rápido.
function marimba(midi, t, vel = 1) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  for (const [m, k, len] of [[1, 1, 0.55], [3.93, 0.28, 0.12], [9.2, 0.07, 0.05]]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * m;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.085 * vel * k, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(music);
    o.start(t);
    o.stop(t + len + 0.02);
  }
}
// Tercera de abajo dentro de Re mayor: casi siempre 4 semitonos; donde no, se corrige.
const LOWER = { 2: 1, 4: 1, 7: 1, 9: 1, 6: 0, 11: 0, 1: 0 };
let bar = 0;
let nextT = 0;
function scheduleChime() {
  chimeTimer = setTimeout(() => {
    if (musicOn && ctx.state === 'running') {
      const beat = 60 / (mood === 'sky' ? 62 : mood === 'hall' ? 68 : 76);
      const chords = mood === 'sky' ? SKY_CHORDS : CHORDS;
      const melody = mood === 'sky' ? SKY_MELODY : MELODY;
      if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.1;
      while (mood === 'market' && nextT < ctx.currentTime + 1.2) {
        const e = 60 / 84 / 3; // una corchea
        const n = bar % (MARKET_SON.length * 2);
        const [b1, b2, chord, mel] = MARKET_SON[n % MARKET_SON.length];
        pluck(b1, nextT, 0.95);
        pluck(b2, nextT + e * 3, 0.7);
        for (const k of [2, 5]) chord.forEach((c, i) => pluck(c, nextT + e * k + i * 0.012, 0.34));
        for (const [m, k] of mel) {
          marimba(m, nextT + e * k, 0.9);
          marimba(m - 4 + (LOWER[m % 12] ?? 0), nextT + e * k, 0.55);
          if (n >= MARKET_SON.length) marimba(m, nextT + e * k + e * 0.5, 0.4); // en la segunda vuelta, repiquetea
        }
        for (let k = 0; k < 6; k++) shaker(nextT + e * k, k % 3 ? 0.34 : 0.75);
        nextT += e * 6;
        bar++;
      }
      while (winter && mood === 'garden' && nextT < ctx.currentTime + 1.2) {
        const wb = 60 / 84;
        const [bass, chord, mel] = WINTER_WALTZ[bar % WINTER_WALTZ.length];
        pluck(bass, nextT, 0.8);
        chord.forEach((n, i) => bell(n, nextT + wb + i * 0.02, 0.22));
        chord.forEach((n, i) => bell(n, nextT + wb * 2 + i * 0.02, 0.18));
        // La primera vuelta sin melodía (entra de a poco); después, siempre.
        if (bar >= WINTER_WALTZ.length / 2) for (const [n, b] of mel) bell(n, nextT + b * wb + 0.01, 0.75);
        shaker(nextT + wb, 0.7);
        shaker(nextT + wb * 2, 0.5);
        nextT += wb * 3;
        bar++;
      }
      while (nextT < ctx.currentTime + 1.2) {
        const [bass, chord] = chords[bar % chords.length];
        pluck(bass, nextT, mood === 'sky' ? 0.7 : 1);
        const soft = mood === 'garden' ? 1 : 0.7;
        chord.forEach((n, i) => pluck(n, nextT + beat + i * 0.025, 0.55 * soft));
        chord.forEach((n, i) => pluck(n, nextT + beat * 2 + i * 0.025, 0.45 * soft));
        const mel = melody[bar % melody.length];
        if (mood === 'garden') {
          // Una melodía suave cada tanto (cada dos vueltas).
          if (mel && Math.floor(bar / chords.length) % 2 === 1) pluck(mel, nextT + 0.02, 0.6);
        } else if (mel) bell(mel, nextT + 0.02, mood === 'sky' ? 0.9 : 0.6);
        nextT += beat * 3;
        bar++;
      }
    }
    scheduleChime();
  }, 300);
}

// Un paso: tierra/pasto (roce suave), piedra (golpecito), madera (hueco), nube (casi nada) o agua (chapoteo alegre).
export function step(surface = 'grass') {
  if (!ctx || !soundsOn || nature.gain.value < 0.01) return;
  const t = ctx.currentTime;
  if (surface === 'water') {
    const len = 0.14;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 1.5;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = 0.9 + Math.random() * 0.35;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(620, t);
    f.frequency.exponentialRampToValueAtTime(1750, t + 0.11);
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.085, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(f).connect(g).connect(sfx);
    src.start(t);
    for (const [f0, f1, dt2] of [[860 + Math.random() * 180, 1340, 0.01], [1120 + Math.random() * 220, 1680, 0.055]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t + dt2);
      o.frequency.exponentialRampToValueAtTime(f1, t + dt2 + 0.05);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.028, t + dt2);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dt2 + 0.06);
      o.connect(og).connect(sfx);
      o.start(t + dt2);
      o.stop(t + dt2 + 0.065);
    }
    return;
  }
  if (surface === 'snow') {
    // Nieve: un crujido granulado (chasquidos sueltos, apagados).
    const len = 0.16;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin(Math.PI * i / d.length) ** 0.7;
      d[i] = (Math.random() < 0.22 ? Math.random() * 2 - 1 : (Math.random() * 2 - 1) * 0.15) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = 0.8 + Math.random() * 0.35;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500 + Math.random() * 500;
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.075;
    src.connect(f).connect(g).connect(sfx);
    src.start(t);
    return;
  }
  const len = surface === 'grass' ? 0.08 : 0.05;
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = 0.85 + Math.random() * 0.3;
  const f = ctx.createBiquadFilter();
  f.type = surface === 'grass' || surface === 'cloud' ? 'lowpass' : 'bandpass';
  f.frequency.value = { grass: 900, stone: 1900, wood: 520, cloud: 500 }[surface] || 900;
  f.Q.value = surface === 'wood' ? 2.2 : 0.9;
  const g = ctx.createGain();
  g.gain.value = { grass: 0.05, stone: 0.06, wood: 0.09, cloud: 0.02 }[surface] || 0.05;
  src.connect(f).connect(g).connect(sfx);
  src.start(t);
  if (surface === 'wood') {
    // El tablón suena hueco.
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og).connect(sfx);
    o.start(t);
    o.stop(t + 0.11);
  }
}

// Pasos de cempasúchil: una notita de cajita de música por pisada. Va haciendo una melodía (en Sol, como la música del
// jardín) que sube y baja sola; muy bajita, para que acompañe sin cansar.
const WALK_TUNE = [0, 2, 4, 3, 2, 4, 5, 4, 3, 1, 2, 0, 1, 3, 5, 6, 5, 3, 4, 2, 1, 2, 0, 0];
const WALK_NOTES = [392, 440, 493.9, 587.3, 659.3, 784, 880];
let walkN = 0;
let walkAt = 0;
export function petalNote(vol = 1) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  if (t - walkAt > 6) walkN = 0; // paró un rato: la melodía vuelve a empezar
  walkAt = t;
  const f0 = WALK_NOTES[WALK_TUNE[walkN++ % WALK_TUNE.length]] * 2;
  for (const [m, v, d] of [[1, 0.017, 0.9], [2.01, 0.006, 0.45], [3.98, 0.0025, 0.16]]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f0 * m;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + d + 0.02);
  }
}

// Al tocar un espíritu: un "bup" que sube, contento.
export function boop() {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  for (const [f0, dt] of [[520, 0], [780, 0.09]]) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t + dt);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + dt + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(0.06, t + dt + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.16);
    o.connect(g).connect(sfx);
    o.start(t + dt);
    o.stop(t + dt + 0.17);
  }
}

// Ladrido o maullido suave de un espíritu contento.
export function petVoice(kind = 'perro') {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  if (kind === 'gato') {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(510, t);
    o.frequency.exponentialRampToValueAtTime(760, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(460, t + 0.34);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 920;
    f.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.055, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    o.connect(f).connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 0.38);
    return;
  }
  if (kind === 'otro') {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(680, t);
    o.frequency.exponentialRampToValueAtTime(980, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 0.14);
    return;
  }
  // Perro: dos "guau" cortitos y amables.
  for (const [dt, f0, f1] of [[0, 270, 420], [0.13, 310, 480]]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, t + dt);
    o.frequency.exponentialRampToValueAtTime(f1, t + dt + 0.035);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + dt + 0.095);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 650;
    f.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(0.06, t + dt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.105);
    o.connect(f).connect(g).connect(sfx);
    o.start(t + dt);
    o.stop(t + dt + 0.115);
  }
}

// Un pingüino que te saluda: dos o tres graznidos cortos y nasales (un pichón, más agudo y finito).
export function penguinChirp(chick = false) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const n = chick ? 3 : 2 + Math.round(Math.random());
  const base = (chick ? 820 : 430) * (0.92 + Math.random() * 0.16);
  for (let k = 0; k < n; k++) {
    const dt = k * (chick ? 0.11 : 0.17);
    const len = chick ? 0.08 : 0.14;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * (k === n - 1 ? 1.18 : 1), t + dt);
    o.frequency.exponentialRampToValueAtTime(base * (k === n - 1 ? 1.5 : 0.82), t + dt + len);
    // Nasal: un filtro angosto que resuena arriba de la fundamental.
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = base * 2.6;
    f.Q.value = 3.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(chick ? 0.05 : 0.07, t + dt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + len);
    o.connect(f).connect(g).connect(sfx);
    o.start(t + dt);
    o.stop(t + dt + len + 0.02);
  }
}

// Vidrio (el frasco de gracias).
export function clink() {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  for (const f of [2093, 2637, 3136]) {
    const o = ctx.createOscillator();
    o.frequency.value = f * (0.995 + Math.random() * 0.01);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 0.95);
  }
}

// Cascabeles (el collar de un reno, el trineo): golpecitos metálicos brillantes, inarmónicos, uno atrás del otro.
export function jingle(hits = 7, vol = 1) {
  if (!ctx || !soundsOn || vol <= 0.01) return;
  const t0 = ctx.currentTime;
  for (let h = 0; h < hits; h++) {
    const t = t0 + h * (0.055 + Math.random() * 0.05);
    const base = 2600 + Math.random() * 700;
    for (const k of [1, 1.47, 2.09, 2.76]) {
      const o = ctx.createOscillator();
      o.frequency.value = base * k;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.018 * vol / k, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18 + Math.random() * 0.1);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + 0.3);
    }
  }
}

// Campanadas lejanas (Nochebuena): una campana grande y suave, con sus parciales que se apagan de a uno.
export function bells(n = 6, vol = 1) {
  if (!ctx || !soundsOn) return;
  const t0 = ctx.currentTime + 0.05;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 1.75;
    const base = [196, 246.94, 293.66][i % 3];
    for (const [k, amp, dec] of [[0.5, 0.05, 5.5], [1, 0.07, 4.6], [1.19, 0.035, 3.4], [1.5, 0.026, 2.8], [2, 0.034, 2.2], [2.74, 0.014, 1.3], [4.07, 0.008, 0.7]]) {
      const o = ctx.createOscillator();
      o.frequency.value = base * k;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp * vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + dec + 0.1);
    }
  }
}

// El trineo se estrella: golpe sordo, madera que se astilla y cascabeles que ruedan.
let crashBuf = null;
export function crash() {
  if (!ctx || !soundsOn) return;
  const t0 = ctx.currentTime;
  if (!crashBuf) {
    crashBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate);
    const d = crashBuf.getChannelData(0);
    let crack = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate;
      if (Math.random() < 0.0011 * Math.exp(-t * 2.2)) crack = 1;
      crack *= 0.996;
      d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 7) * 0.8 + crack * 0.6 * Math.exp(-t * 1.5));
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = crashBuf;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(5200, t0);
  lp.frequency.exponentialRampToValueAtTime(900, t0 + 1.4);
  const g = ctx.createGain();
  g.gain.value = 0.5;
  src.connect(lp).connect(g).connect(sfx);
  src.start(t0);
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(110, t0);
  o.frequency.exponentialRampToValueAtTime(34, t0 + 0.4);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.5, t0);
  og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
  o.connect(og).connect(sfx);
  o.start(t0);
  o.stop(t0 + 0.6);
  for (const s of [0.25, 0.7, 1.2]) setTimeout(() => jingle(3, 0.4 - s * 0.2), s * 1000);
}
// Un latido (dos golpecitos graves).
export function heart(vol = 1) {
  if (!ctx || !soundsOn) return;
  for (const [d, a] of [[0, 1], [0.26, 0.7]]) {
    const t = ctx.currentTime + d;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(72, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34 * a * vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 0.25);
  }
}

// El reloj cucú: dos notas de flautita de madera (con el soplido del fuelle), `n` veces.
export function cuckoo(n = 2) {
  if (!ctx || !soundsOn) return;
  const t0 = ctx.currentTime + 0.18;
  for (let i = 0; i < n * 2; i++) {
    const t = t0 + Math.floor(i / 2) * 1.05 + (i % 2) * 0.36;
    const f = i % 2 ? 523.25 : 659.25;
    for (const [k, amp] of [[1, 0.085], [2, 0.012], [3, 0.007]]) {
      const o = ctx.createOscillator();
      o.type = k === 1 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * k * 0.985, t);
      o.frequency.linearRampToValueAtTime(f * k, t + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.03);
      g.gain.setValueAtTime(amp, t + 0.17);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + 0.32);
    }
  }
}

// Grillos: ráfagas cortas de un tono agudo.
function cricket() {
  const t0 = ctx.currentTime;
  const f = 4200 + Math.random() * 600;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) pan.pan.value = Math.random() * 2 - 1;
  const chirps = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < chirps; i++) {
    const t = t0 + i * 0.07;
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.012, t + 0.01);
    g.gain.linearRampToValueAtTime(0, t + 0.045);
    o.connect(g);
    if (pan) g.connect(pan); else g.connect(nature);
    o.start(t);
    o.stop(t + 0.05);
  }
  if (pan) pan.connect(nature);
}

// De día cantan pajaritos: dos o cinco notas que suben y bajan, lejos y bajito.
let daylight = 0;
export function setDaylight(k) { daylight = k; }
function birdsong() {
  const t0 = ctx.currentTime;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) { pan.pan.value = Math.random() * 1.8 - 0.9; pan.connect(nature); }
  const base = 2300 + Math.random() * 1500;
  const n = 2 + Math.floor(Math.random() * 4);
  let t = t0;
  for (let i = 0; i < n; i++) {
    const len = 0.07 + Math.random() * 0.11;
    const o = ctx.createOscillator();
    const f = base * (1 + (Math.random() - 0.35) * 0.35);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (Math.random() < 0.6 ? 1.28 : 0.8), t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.011, t + len * 0.3);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(pan || nature);
    o.start(t);
    o.stop(t + len + 0.02);
    t += len + 0.03 + Math.random() * 0.09;
  }
}

// Navidad: en la nieve no hay grillos.
let winter = false;
export function setWinter(on) { winter = on; }

function scheduleCricket() {
  cricketTimer = setTimeout(() => {
    if (soundsOn && nature.gain.value > 0.01) {
      if (daylight > 0.45) { if (Math.random() < (winter ? 0.16 : 0.45)) birdsong(); } else if (!winter) cricket();
    }
    scheduleCricket();
  }, 600 + Math.random() * 2200);
}

// Burbujitas del agua (un "plip" que sube de tono), más seguidas cuanto más cerca.
function bubble() {
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sine';
  const f0 = 320 + Math.random() * 520;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * 2.2, t + 0.07);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.022 * riverK, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g).connect(nature);
  o.start(t);
  o.stop(t + 0.1);
}

function scheduleBubble() {
  bubbleTimer = setTimeout(() => {
    if (soundsOn && riverK > 0.15 && nature.gain.value > 0.01) bubble();
    scheduleBubble();
  }, 140 + Math.random() * (900 - riverK * 650));
}

// Un chasquido de la leña: un golpecito de ruido filtrado, a veces dos o tres seguidos.
function crackle() {
  const t0 = ctx.currentTime;
  const n = Math.random() < 0.3 ? 2 + (Math.random() * 3 | 0) : 1;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * (0.02 + Math.random() * 0.05);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.6 + Math.random() * 1.2;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 3200;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((0.05 + Math.random() * 0.09) * fireK, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025 + Math.random() * 0.04);
    src.connect(bp).connect(g).connect(nature);
    src.start(t);
    src.stop(t + 0.1);
  }
}
function scheduleCrackle() {
  crackleTimer = setTimeout(() => {
    if (soundsOn && fireK > 0.05 && nature.gain.value > 0.01) {
      if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      crackle();
    }
    scheduleCrackle();
  }, 90 + Math.random() * 420);
}
// La respiración del Fausto gigante: aire hondo y tibio. `k`: qué tan cerca; `b`: cuánto aire tiene adentro (0..1).
let giant = null;
let giantB = 0;
export function giantBreath(k, b) {
  if (!ctx || !nature) return;
  if (!giant) {
    if (k < 0.02) return;
    const n = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let l = 0;
    for (let i = 0; i < n; i++) { l = l * 0.96 + (Math.random() * 2 - 1) * 0.1; d[i] = l * Math.min(1, i / 4000, (n - i) / 4000); }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(lp).connect(g).connect(nature);
    src.start();
    giant = { lp, g };
  }
  const v = (b - giantB) * 8; // tomando aire (+) o soltándolo (−)
  giantB = b;
  const t = ctx.currentTime;
  giant.g.gain.setTargetAtTime(k * Math.min(1, Math.abs(v) * 1.6) * (v > 0 ? 0.55 : 0.8), t, 0.22);
  giant.lp.frequency.setTargetAtTime(v > 0 ? 330 : 190, t, 0.3);
}
// La caricia: un ronquido grave, contento, que se va apagando, y una nota que sube.
export function giantPurr() {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  for (const [f, a] of [[55, 0.3], [82.5, 0.16], [110, 0.08]]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.94, t);
    o.frequency.linearRampToValueAtTime(f, t + 1.2);
    o.frequency.linearRampToValueAtTime(f * 0.9, t + 4.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(a, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 5);
  }
}

// 0 = lejos de la fogata, 1 = sentado al lado.
export function setFire(k) {
  fireK = k;
  if (!ctx || !fireGain) return;
  fireGain.gain.setTargetAtTime(0.3 * k, ctx.currentTime, 0.5);
}

// El filo del patín sobre el hielo: un "shhh" agudo que se apaga (más largo y fuerte cuanto más rápido).
let skateBuf = null;
export function skate(k = 1) {
  if (!ctx || !soundsOn || nature.gain.value < 0.01) return;
  if (!skateBuf) {
    skateBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const d = skateBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime;
  const len = 0.22 + 0.25 * Math.min(1, k);
  const src = ctx.createBufferSource();
  src.buffer = skateBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.3;
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(5200 + Math.random() * 900, t);
  hp.frequency.exponentialRampToValueAtTime(3200, t + len);
  hp.Q.value = 1.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05 * (0.5 + 0.5 * Math.min(1, k)), t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(hp).connect(g).connect(sfx);
  src.start(t);
  src.stop(t + len + 0.05);
}

// Bola de nieve: el «fus» al tirarla (`hit` falso) o el «pof» blandito al deshacerse.
export function snowSound(hit = true, vol = 1) {
  if (!ctx || !soundsOn || vol < 0.03) return;
  const t = ctx.currentTime;
  const len = hit ? 0.2 : 0.16;
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const k = i / d.length; d[i] = (Math.random() * 2 - 1) * (hit ? (1 - k) ** 2.6 : Math.sin(Math.PI * k)); }
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = 0.85 + Math.random() * 0.3;
  const f = ctx.createBiquadFilter();
  f.type = hit ? 'lowpass' : 'bandpass';
  f.frequency.setValueAtTime(hit ? 1900 : 1500, t);
  f.frequency.exponentialRampToValueAtTime(hit ? 380 : 2600, t + len);
  const g = ctx.createGain();
  g.gain.value = (hit ? 0.34 : 0.07) * vol;
  src.connect(f).connect(g).connect(sfx);
  src.start(t);
}

// Viento del trineo: 0 = quieto, 1 = a toda velocidad.
export function setFlightWind(k) {
  windK = k;
  if (!ctx || !windGain) return;
  windGain.gain.setTargetAtTime(soundsOn ? 0.16 * k : 0, ctx.currentTime, 0.35);
  windBp.frequency.setTargetAtTime(380 + 900 * k, ctx.currentTime, 0.4);
}

// Un aleteo: una bocanada de aire suave y grave, como una sábana que se sacude.
export function wingFlap(k = 0.6) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = whiteNoise();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(260, t);
  bp.frequency.exponentialRampToValueAtTime(620, t + 0.08);
  bp.frequency.exponentialRampToValueAtTime(190, t + 0.24);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16 * k, t + 0.07);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.245);
  src.connect(bp).connect(g).connect(sfx);
  src.start(t);
}
// Una estrella del vuelo: campanitas que suben (cada estrella, un escalón más arriba en la escala pentatónica).
const PENTA = [0, 2, 4, 7, 9];
export function starChime(n = 0, big = false) {
  if (!ctx || !soundsOn) return;
  const base = PENTA[n % 5] + 12 * Math.floor(n / 5) + 12;
  const notes = big ? [0, 4, 7, 12, 16, 19, 24] : [0, 7, 12];
  notes.forEach((d, i) => {
    const t = ctx.currentTime + i * (big ? 0.09 : 0.06);
    for (const [k, v] of [[1, 0.06], [2.01, 0.018], [3.02, 0.008]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = semis(base + d) * k;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 2.2 : 1.3));
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + 2.3);
    }
  });
}

// 0 = lejos del río, 1 = en la orilla o sobre el puente.
export function setRiver(k) {
  riverK = k;
  if (!ctx || !stream) return;
  stream.gain.setTargetAtTime(0.22 * k, ctx.currentTime, 0.4);
}

function ramp(node, v) {
  node.gain.cancelScheduledValues(ctx.currentTime);
  node.gain.setValueAtTime(node.gain.value, ctx.currentTime);
  node.gain.linearRampToValueAtTime(v, ctx.currentTime + 1.5);
}

export function setMusic(enabled) {
  musicOn = enabled;
  if (enabled) init();
  if (!ctx) return;
  ctx.resume();
  ramp(music, enabled ? 0.9 : 0);
}

export function setSounds(enabled) {
  soundsOn = enabled;
  if (enabled) init();
  if (!ctx) return;
  ctx.resume();
  ramp(nature, enabled ? 1 : 0);
  ramp(sfx, enabled ? 0.9 : 0);
}

export const isMusicOn = () => musicOn;
export const isSoundsOn = () => soundsOn;

// Al encender una vela: un arpegio brillante.
export function sparkle() {
  if (!ctx || !soundsOn) return;
  [0, 4, 7, 12].forEach((n, i) => {
    const t = ctx.currentTime + i * 0.08;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = semis(n + 24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 1.5);
  });
}

// "Ding" del ascensor.
export function ding() {
  if (!ctx || !soundsOn) return;
  [[1318.5, 0], [1046.5, 0.22]].forEach(([f, d]) => {
    const t = ctx.currentTime + d;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(sfx);
    o.start(t);
    o.stop(t + 1.7);
  });
}

// Puertas del ascensor: un susurro que se desliza y, al cerrar, un golpecito suave.
export function liftDoors(closing = false) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const len = 0.85;
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    const k = i / d.length;
    d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * k) * 0.8;
  }
  const src = ctx.createBufferSource();
  src.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.8;
  f.frequency.setValueAtTime(closing ? 900 : 500, t);
  f.frequency.linearRampToValueAtTime(closing ? 500 : 900, t + len);
  const g = ctx.createGain();
  g.gain.value = 0.05;
  src.connect(f).connect(g).connect(sfx);
  src.start(t);
  if (closing) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t + len - 0.05);
    o.frequency.exponentialRampToValueAtTime(70, t + len + 0.12);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.setValueAtTime(0.07, t + len - 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.16);
    o.connect(og).connect(sfx);
    o.start(t);
    o.stop(t + len + 0.2);
  }
}

// El motor del ascensor: un zumbido grave que arranca, se sostiene y se apaga (dura `dur` segundos).
export function liftHum(dur = 3.5) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.035, t + 0.6);
  g.gain.setValueAtTime(0.035, t + Math.max(0.7, dur - 0.7));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 260;
  for (const [f, type] of [[55, 'sawtooth'], [110.6, 'sine']]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f * 0.9, t);
    o.frequency.linearRampToValueAtTime(f, t + 0.8);
    o.connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  lp.connect(g).connect(sfx);
}

// Toque suave para botones.
// Una hoja de papel que se da vuelta: un soplido que sube y un golpecito al apoyarse.
let pageBuf = null;
export function pageTurn() {
  if (!ctx || !soundsOn) return;
  if (!pageBuf) {
    pageBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = pageBuf.getChannelData(0);
    // Papel: ruido con crujiditos sueltos.
    let k = 0;
    for (let i = 0; i < d.length; i++) { if (Math.random() < 0.004) k = 1; k *= 0.992; d[i] = (Math.random() * 2 - 1) * (0.45 + k * 0.55); }
  }
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = pageBuf;
  s.playbackRate.value = 0.92 + Math.random() * 0.16;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(1300, t);
  f.frequency.exponentialRampToValueAtTime(4200, t + 0.22);
  f.frequency.exponentialRampToValueAtTime(1500, t + 0.42);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.075, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.02, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.335);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
  s.connect(f).connect(g).connect(sfx);
  s.start(t);
  s.stop(t + 0.48);
}

export function tick() {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.frequency.value = 880;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.03, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(sfx);
  o.start(t);
  o.stop(t + 0.13);
}

export function pauseAll(paused) {
  if (!ctx) return;
  if (paused) ctx.suspend();
  else if (musicOn || soundsOn) ctx.resume();
}

export function stopAll() {
  clearTimeout(chimeTimer);
  clearTimeout(cricketTimer);
  clearTimeout(bubbleTimer);
  clearTimeout(crackleTimer);
  ctx?.close();
}

// El salto: un «fup» de ropa al despegar; al caer, el golpecito de los dos pies según lo que se pisa.
export function leapSound(k = 1) {
  if (!ctx || !soundsOn) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = whiteNoise();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(420, t);
  bp.frequency.exponentialRampToValueAtTime(1500, t + 0.17);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.055 * k, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  src.connect(bp).connect(g).connect(sfx);
  src.start(t);
  src.stop(t + 0.22);
}
export function landSound(surface = 'grass', k = 1) {
  if (!ctx || !soundsOn) return;
  step(surface);
  setTimeout(() => step(surface), 34);
  if (surface === 'water') { setTimeout(() => step('water'), 80); return; }
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const hard = surface === 'wood' || surface === 'stone';
  o.type = 'sine';
  o.frequency.setValueAtTime(hard ? 150 : 105, t);
  o.frequency.exponentialRampToValueAtTime(hard ? 62 : 44, t + 0.13);
  g.gain.setValueAtTime(Math.min(0.26, (hard ? 0.2 : 0.15) * k) * (surface === 'cloud' ? 0.4 : 1), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
  o.connect(g).connect(sfx);
  o.start(t);
  o.stop(t + 0.18);
}

// ---------- el trencito ----------
function gust(f0, f1, len, vol, q = 0.8, type = 'bandpass') {
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = whiteNoise();
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = type;
  bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, len * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(g).connect(sfx);
  src.start(t);
  src.stop(t + len + 0.02);
}
// Un resoplido de vapor (cuatro por vuelta de rueda): despacio, hondo y largo; rápido, cortito.
export function trainChuff(vol, speed) {
  if (!ctx || !soundsOn || vol < 0.012) return;
  const slow = Math.max(0, 1 - speed / 6);
  gust(620 - slow * 170 + Math.random() * 60, 210, 0.13 + slow * 0.2, 0.16 * vol, 0.7);
}
// Las ruedas en la junta de la vía: tac-tac.
export function trainClack(vol) {
  if (!ctx || !soundsOn || vol < 0.02) return;
  const t0 = ctx.currentTime;
  for (const d of [0, 0.085]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(d ? 172 : 205, t0 + d);
    o.frequency.exponentialRampToValueAtTime(88, t0 + d + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.06 * vol, t0 + d + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.08);
    o.connect(g).connect(sfx);
    o.start(t0 + d);
    o.stop(t0 + d + 0.1);
  }
}
export function trainHiss(vol) {
  if (!ctx || !soundsOn || vol < 0.02) return;
  gust(3200, 1500, 1.5, 0.045 * vol, 0.4);
}
// El silbato: tres tubos de madera a la vez, que suben al empezar y caen al irse. Largo: tuu-tuuuu.
export function trainWhistle(vol = 1, long = true) {
  if (!ctx || !soundsOn || vol < 0.02) return;
  const t0 = ctx.currentTime;
  for (const [at, len] of long ? [[0, 0.34], [0.48, 1.05]] : [[0, 0.5]]) {
    const t = t0 + at;
    for (const [f, a] of [[392, 0.05], [466.2, 0.04], [587.3, 0.034]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.93, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
      o.frequency.setValueAtTime(f, t + len);
      o.frequency.exponentialRampToValueAtTime(f * 0.9, t + len + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a * vol, t + 0.07);
      g.gain.setValueAtTime(a * vol, t + len);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.26);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + len + 0.3);
    }
    setTimeout(() => ctx && gust(1500, 1300, len + 0.2, 0.012 * vol, 1.2), at * 1000);
  }
}
// La campana del andén.
export function stationBell(vol = 1) {
  if (!ctx || !soundsOn) return;
  for (let i = 0; i < 4; i++) {
    const t = ctx.currentTime + i * 0.2;
    for (const [f, a, d] of [[1046, 0.05, 1.1], [2217, 0.02, 0.6], [3130, 0.012, 0.35]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a * vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(sfx);
      o.start(t);
      o.stop(t + d + 0.05);
    }
  }
}
