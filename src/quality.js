// Alta de entrada; sólo el rendimiento sostenido dentro del jardín permite ajustar esta visita.
// La calidad elegida explícitamente en Opciones se sigue respetando.
const KEY = 'huellita.quality.v3';
const LEGACY_AUTO = 'huellita.quality.auto';

export const TIERS = {
  // Sólo escritorio y a elección (Opciones → Calidad): Alta más lo que hornea Blender (src/ultra/, blender/):
  // superficies con relieve y brillo, cielo ambiente y un pase de color. Nunca se elige solo.
  ultra: { label: 'Ultra', ultra: true, shadowSize: 2048, maxPixelRatio: 2.25, bloom: true, grass: 28000, flowers: 1100, lights: 8, bulbsPerStrand: 22, fireflies: 440 },
  high: { label: 'Alta', maxPixelRatio: 2.25, bloom: true, grass: 18000, flowers: 800, lights: 6, bulbsPerStrand: 18, fireflies: 320 },
  mid: { label: 'Media', maxPixelRatio: 1.75, bloom: true, grass: 11000, flowers: 500, lights: 4, bulbsPerStrand: 14, fireflies: 220 },
  low: { label: 'Ahorro', maxPixelRatio: 1.35, bloom: false, grass: 6000, flowers: 240, lights: 2, bulbsPerStrand: 9, fireflies: 120 },
};

export function isMobile() {
  return matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
}

export function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const isTier = (t) => typeof t === 'string' && Object.hasOwn(TIERS, t);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin storage */ } };

// Si el 3D se cae con el jardín a la vista (el celular se quedó sin memoria gráfica), lo que queda de
// esta visita (esta pestaña) va un escalón más abajo: si no, el iPhone recarga en Alta, se vuelve a
// quedar sin memoria y nunca llega a entrar. Vive en sessionStorage: la próxima visita vuelve a Alta.
const SESSION = 'huellita.quality.session';
// "La pestaña está viva y a la vista": se marca al cargar y al volver a verse, y se borra al ocultarse o
// cerrarse normalmente (pagehide). Si al cargar sigue marcada, la carga anterior murió de golpe: es lo que
// hace el iPhone cuando se queda sin memoria (cierra la pestaña sin avisar y la recarga con "Se volvió a
// cargar la página debido a que ocurrió un problema").
const ALIVE = 'huellita.quality.alive';
// Después de una caída así, ese teléfono arranca un escalón más abajo durante unos días (una caída es
// mucho peor que un poco menos de detalle); pasado ese tiempo vuelve a probar en Alta.
const CRASH = 'huellita.quality.crash';
const CRASH_MS = 7 * 86_400_000;
const RANK = { ultra: -1, high: 0, mid: 1, low: 2 };
const sread = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const swrite = (k, v) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* sin storage */ } };

function rememberedCrash(now) {
  try {
    const c = JSON.parse(read(CRASH) || 'null');
    if (c && isTier(c.t) && now - c.at < CRASH_MS && c.at <= now) return c.t;
  } catch { /* nada */ }
  write(CRASH, null);
  return null;
}

// El nombre de la placa de video, para no arrancar en Ultra con gráficos por software o integrados viejos.
let gpuName;
function gpu() {
  if (gpuName !== undefined) return gpuName;
  gpuName = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpuName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* sin datos */ }
  return gpuName;
}
// Ultra arranca solo en escritorio con equipo decente (se puede elegir otra calidad en Opciones). Sin dato de la
// placa (Safari, Firefox) se confía en memoria y núcleos; por software o Intel HD/UHD, no. Fuera del navegador
// (los tests) siempre da false.
function ultraCapable() {
  if (typeof matchMedia !== 'function' || isMobile()) return false;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  const g = gpu();
  const weak = /swiftshader|llvmpipe|software|basic render|softpipe/i.test(g) || /Intel\(R\)\s+(HD|UHD)/i.test(g);
  return !weak && cores >= 8 && mem >= 8;
}

// Una pérdida gráfica aislada ya no deja al teléfono en Media/Ahorro al volver a entrar.
export function pickTier(now = Date.now()) {
  write(LEGACY_AUTO, null);
  swrite('huellita.quality.booting', null); // la marca vieja ya no se usa
  const chosen = savedQuality();
  if (chosen === 'ultra' && isMobile()) return 'high'; // Ultra es sólo de escritorio (el botón ni se ve en celular)
  if (isTier(chosen)) return chosen;
  const session = sread(SESSION);
  let t = isTier(session) ? session : ultraCapable() ? 'ultra' : 'high';
  const crashed = rememberedCrash(now);
  if (crashed && RANK[crashed] > RANK[t]) t = crashed;
  if (sread(ALIVE)) {
    // La carga anterior de esta pestaña se cayó: esta vez, un escalón más abajo (y lo recuerda este teléfono).
    t = stepDownForSession(t);
    write(CRASH, JSON.stringify({ t, at: now }));
  }
  swrite(ALIVE, '1');
  return t;
}
// La página se ocultó o se cierra normalmente (o la recargamos nosotros): no fue una caída.
export function bootOk() {
  swrite(ALIVE, null);
}
// Vuelve a estar a la vista.
export function bootAlive() {
  swrite(ALIVE, '1');
}
// Un escalón más abajo para el resto de esta visita (nunca toca la calidad elegida a mano ni baja de Ahorro).
export function stepDownForSession(current) {
  if (savedQuality() !== 'auto' || current === 'low') return current;
  const next = current === 'ultra' ? 'high' : current === 'high' ? 'mid' : 'low';
  swrite(SESSION, next);
  return next;
}
export function savedQuality() {
  const chosen = read(KEY);
  return isTier(chosen) ? chosen : 'auto';
}

// La que elige la persona en Opciones: queda guardada y borra cualquier bajada automática.
export function saveQuality(v) {
  write(KEY, isTier(v) ? v : null);
  write(LEGACY_AUTO, null);
  write(CRASH, null);
}

// Ocho segundos de estabilización y tres ventanas consecutivas por debajo de 24 FPS.
// Sólo después de agotar el ajuste de resolución. Ahorro siempre necesita una elección de la persona.
export function createQualityMonitor({ automatic = true, tier = 'high', onMedium, onLowOffer, onUltraOffer } = {}) {
  let activeTier = tier;
  let warmup = 0;
  let elapsed = 0;
  let frames = 0;
  let slow = 0;
  let offered = false;
  const reset = () => { warmup = elapsed = frames = slow = 0; };
  return {
    reset,
    tick(dt, { active = true, atMinimum = false } = {}) {
      if (!automatic) return;
      // Una pausa, pestaña de fondo, menú o bloqueo puntual no mide la capacidad del teléfono.
      if (!active || !Number.isFinite(dt) || dt <= 0) { reset(); return; }
      if (warmup < 8) { warmup += dt; return; }
      elapsed += dt;
      frames++;
      if (elapsed < 2) return;
      const fps = frames / elapsed;
      elapsed = frames = 0;
      // Ultra pide más: si con la resolución al mínimo no llega a 36 FPS, se ofrece Alta (una vez, nunca solo).
      if (activeTier === 'ultra') {
        slow = atMinimum && fps < 36 ? slow + 1 : 0;
        if (slow < 3) return;
        reset();
        activeTier = 'high';
        onUltraOffer?.();
        return;
      }
      slow = atMinimum && fps < 24 ? slow + 1 : 0;
      if (slow < 3) return;
      reset();
      if (activeTier === 'high') {
        activeTier = 'mid';
        onMedium?.();
      } else if (activeTier === 'mid' && !offered) {
        offered = true;
        onLowOffer?.();
      }
    },
  };
}

// Baja la resolución sólo si la escena va muy lenta de forma sostenida y la sube si sobra rendimiento.
// En calidad Alta mantiene un piso alto de resolución para que los carteles y bordes nunca se vean borrosos.
export function createAdaptiveResolution(renderer, onChange, { max, min = 1.25 }) {
  let ratio = Math.min(window.devicePixelRatio || 1, max);
  let ceiling = ratio;
  let frames = 0;
  let acc = 0;
  let calm = 0;
  let slow = 0;
  let pending = null;
  let raisedAt = -1e9;
  let clock = 0;
  renderer.setPixelRatio(ratio);
  const want = (r) => { pending = Math.round(r * 100) / 100; };
  return {
    get ratio() { return pending ?? ratio; },
    get atMinimum() { return ratio <= min + 0.01; },
    setLimits(limits) {
      max = limits.max;
      min = Math.min(limits.min, window.devicePixelRatio || 1, max);
      ceiling = Math.min(ceiling, max);
      want(Math.max(min, Math.min(pending ?? ratio, max)));
      frames = acc = calm = slow = 0;
    },
    tick(dt, { active = true } = {}) {
      if (!active || !Number.isFinite(dt) || dt <= 0) { frames = acc = calm = slow = 0; return; }
      frames++;
      acc += dt;
      clock += dt;
      if (acc < 1.8) return;
      const fps = frames / acc;
      frames = 0;
      acc = 0;
      if (fps < 28 && ratio > min) {
        slow++;
        if (slow >= 2) {
          if (clock - raisedAt < 6) ceiling = Math.max(min, ratio - 0.1);
          want(Math.max(min, ratio - 0.15));
          slow = 0;
          calm = 0;
        }
      } else if (fps > 52) {
        slow = 0;
        calm++;
        const target = Math.min(window.devicePixelRatio || 1, max, ceiling);
        if (calm >= 3 && ratio + 0.05 < target) {
          want(Math.min(target, ratio + 0.15));
          raisedAt = clock;
          calm = 0;
        }
      } else {
        slow = 0;
        calm = 0;
      }
    },
    // Llamar al principio del cuadro, antes de dibujar.
    apply() {
      if (pending === null) return false;
      ratio = pending;
      pending = null;
      renderer.setPixelRatio(ratio);
      onChange(ratio);
      return true;
    },
  };
}
