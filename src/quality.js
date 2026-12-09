// Calidad gráfica según el dispositivo, con ajuste dinámico de resolución según los FPS reales.
const KEY = 'huellita.quality';

export const TIERS = {
  // Sólo escritorio. Suma lo que hornea Blender (src/ultra/): superficies con relieve y brillo, cielo ambiente,
  // oclusión ambiental y un pase de color. `shadows`: la luz del sol proyecta sombras en los pisos del cielo.
  ultra: { label: 'Ultra', ultra: true, shadows: true, shadowSize: 2048, maxPixelRatio: 2, bloom: true, grass: 56000, flowers: 1500, lights: 8, bulbsPerStrand: 22, fireflies: 520 },
  high: { label: 'Alta', shadows: true, shadowSize: 1024, maxPixelRatio: 2, bloom: true, grass: 44000, flowers: 1100, lights: 6, bulbsPerStrand: 18, fireflies: 380 },
  mid: { label: 'Media', maxPixelRatio: 1.75, bloom: true, grass: 21000, flowers: 600, lights: 4, bulbsPerStrand: 14, fireflies: 240 },
  low: { label: 'Ahorro', maxPixelRatio: 1.3, bloom: false, grass: 7500, flowers: 260, lights: 2, bulbsPerStrand: 9, fireflies: 130 },
};

export function isMobile() {
  return matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
}

export function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function savedQuality() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; }
}

export function saveQuality(v) {
  try { localStorage.setItem(KEY, v); } catch { /* sin storage */ }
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
// Mientras nadie haya medido los FPS de Ultra en una placa real, no se elige solo: se prende en Opciones → Calidad.
// Cuando esté probado, poner esto en true y los escritorios potentes arrancan en Ultra (ver PENDIENTES.md).
const AUTO_ULTRA = false;
function ultraCapable() {
  if (!AUTO_ULTRA || isMobile()) return false;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  const g = gpu();
  // Sin dato de la placa (Safari, Firefox) se confía en memoria y núcleos; por software o Intel HD/UHD, no.
  const weak = /swiftshader|llvmpipe|software|basic render|softpipe/i.test(g) || /Intel\(R\)\s+(HD|UHD)/i.test(g);
  return !weak && cores >= 8 && mem >= 8;
}

export function autoTier() {
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  // Por defecto, calidad alta (la resolución adaptativa baja los píxeles si el equipo no da);
  // sólo los equipos muy justos arrancan en media. En escritorio potente, Ultra.
  if (!isMobile()) return ultraCapable() ? 'ultra' : cores <= 2 ? 'mid' : 'high';
  return mem <= 2 || cores <= 2 ? 'mid' : 'high';
}

export function pickTier() {
  const s = savedQuality();
  if (s === 'ultra' && isMobile()) return 'high'; // el celular no puede (no debería ni verse el botón)
  return TIERS[s] ? s : autoTier();
}

// Baja la resolución si la escena va lenta y la sube de a poco si sobra rendimiento.
//
// Ojo: cambiar la resolución cambia el tamaño del lienzo y eso lo BORRA. Si pasa después de dibujar,
// ese cuadro se ve negro (era el parpadeo que veía el dueño en el celular). Por eso tick() sólo decide
// y apply() lo aplica al empezar el cuadro siguiente, antes de dibujar. Y para que no suba y baje en
// ciclo (40 → 60 → 40 cuadros por segundo), si al subir se pone lenta, ése pasa a ser el techo.
export function createAdaptiveResolution(renderer, onChange, { max, min = 0.75 }) {
  let ratio = Math.min(window.devicePixelRatio || 1, max);
  let ceiling = ratio;
  let frames = 0;
  let acc = 0;
  let calm = 0;
  let pending = null;
  let raisedAt = -1e9;
  let clock = 0;
  renderer.setPixelRatio(ratio);
  const want = (r) => { pending = Math.round(r * 100) / 100; };
  return {
    get ratio() { return pending ?? ratio; },
    tick(dt) {
      frames++;
      acc += dt;
      clock += dt;
      if (acc < 1.5) return;
      const fps = frames / acc;
      frames = 0;
      acc = 0;
      if (document.hidden) return;
      if (fps < 42 && ratio > min) {
        // Si recién habíamos subido y ya no da, no volver a intentar más arriba de esto.
        if (clock - raisedAt < 6) ceiling = Math.max(min, ratio - 0.1);
        want(Math.max(min, ratio - (fps < 28 ? 0.3 : 0.15)));
        calm = 0;
      } else if (fps > 58) {
        calm++;
        const target = Math.min(window.devicePixelRatio || 1, max, ceiling);
        if (calm >= 5 && ratio + 0.05 < target) {
          want(Math.min(target, ratio + 0.1));
          raisedAt = clock;
          calm = 0;
        }
      } else calm = 0;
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
