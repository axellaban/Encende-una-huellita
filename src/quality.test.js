import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTier, savedQuality, saveQuality, createQualityMonitor, createAdaptiveResolution } from './quality.js';

test('una bajada automática vieja no deja a un teléfono en Media o Ahorro', () => {
  const data = new Map();
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  } });
  try {
    for (const t of ['mid', 'low']) {
      data.set('huellita.quality.auto', JSON.stringify({ t, until: Date.now() + 86_400_000 }));
      assert.equal(pickTier(), 'high');
      assert.equal(savedQuality(), 'auto');
      assert.equal(data.has('huellita.quality.auto'), false);
    }
    for (const t of ['high', 'mid', 'low']) {
      saveQuality(t);
      assert.equal(pickTier(), t, 'se respeta la elección explícita');
    }
    saveQuality('auto');
    assert.equal(savedQuality(), 'auto');
    assert.equal(pickTier(), 'high');
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  }
});

const run = (monitor, seconds, fps, options = {}) => {
  for (let i = 0; i < Math.ceil(seconds * fps); i++) monitor.tick(1 / fps, options);
};

test('teléfonos fluidos, carga, intro y resolución aún ajustándose conservan Alta', () => {
  let changes = 0;
  const monitor = createQualityMonitor({ onMedium: () => changes++ });
  run(monitor, 60, 12, { active: false, atMinimum: true });
  run(monitor, 60, 60, { atMinimum: true });
  run(monitor, 60, 30, { atMinimum: true });
  run(monitor, 60, 15, { atMinimum: false });
  assert.equal(changes, 0);
});

test('tirones aislados, recuperar el 3D y volver de otra pestaña no bajan Alta', () => {
  let changes = 0;
  const monitor = createQualityMonitor({ onMedium: () => changes++ });
  for (let i = 0; i < 4; i++) {
    run(monitor, 10, 60, { atMinimum: true });
    run(monitor, 3, 15, { atMinimum: true });
    monitor.reset();
  }
  monitor.tick(8, { active: false, atMinimum: true });
  run(monitor, 5, 15, { atMinimum: true });
  assert.equal(changes, 0);
});

test('sólo el bajo rendimiento sostenido al mínimo pasa a Media y Ahorro se ofrece una vez', () => {
  let medium = 0;
  let offers = 0;
  const monitor = createQualityMonitor({ onMedium: () => medium++, onLowOffer: () => offers++ });
  run(monitor, 13, 15, { atMinimum: true });
  assert.equal(medium, 0, 'primero estabiliza y espera tres ventanas completas');
  run(monitor, 3, 15, { atMinimum: true });
  assert.equal(medium, 1);
  assert.equal(offers, 0);
  run(monitor, 60, 15, { atMinimum: true });
  assert.equal(medium, 1);
  assert.equal(offers, 1);
  monitor.reset();
  run(monitor, 30, 15, { atMinimum: true });
  assert.equal(offers, 1);
});

test('Alta elegida a mano nunca se reemplaza automáticamente', () => {
  let changes = 0;
  const monitor = createQualityMonitor({ automatic: false, onMedium: () => changes++, onLowOffer: () => changes++ });
  run(monitor, 120, 10, { atMinimum: true });
  assert.equal(changes, 0);
});

test('la lentitud extrema sostenida también puede pasar a Media', () => {
  let medium = 0;
  const monitor = createQualityMonitor({ onMedium: () => medium++ });
  run(monitor, 40, 0.5, { atMinimum: true });
  assert.equal(medium, 1, 'los cuadros largos repetidos son rendimiento real');
});

test('el ajuste de resolución usa tiempos reales y aplica sus cambios sólo al empezar el cuadro', () => {
  const old = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  const writes = [];
  const renderer = { setPixelRatio: (r) => writes.push(r) };
  try {
    const adaptive = createAdaptiveResolution(renderer, () => {}, { max: 2, min: 1 });
    for (let i = 0; i < 200; i++) adaptive.tick(0.1, { active: false });
    assert.deepEqual(writes, [2], 'cargar no baja la resolución');
    for (let i = 0; i < 45; i++) adaptive.tick(0.1);
    assert.deepEqual(writes, [2], 'se encola sin borrar el lienzo');
    adaptive.apply();
    assert(writes.at(-1) < 2);
    adaptive.setLimits({ max: 1.75, min: 1 });
    assert(writes.at(-1) > 1.75, 'cambiar a Media también se encola');
    adaptive.apply();
    assert(writes.at(-1) <= 1.75);
  } finally { globalThis.window = old; }
});

test('si la pestaña se cae, la próxima carga baja un escalón y el teléfono lo recuerda unos días', async () => {
  const local = new Map();
  const session = new Map();
  const store = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  const olds = ['localStorage', 'sessionStorage'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store(local) });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: store(session) });
  const { stepDownForSession, bootOk, bootAlive } = await import('./quality.js');
  const day = 86_400_000;
  const t0 = 1_800_000_000_000;
  try {
    assert.equal(pickTier(t0), 'high');
    bootOk(); // se recargó o se cerró normalmente (pagehide)
    assert.equal(pickTier(t0), 'high', 'una recarga normal no baja nada');
    bootOk(); // fue a otra app...
    bootAlive(); // ...y volvió: sigue viva
    // Se cayó (sin pagehide): la próxima carga de esta pestaña, en Media; si se vuelve a caer, Ahorro.
    assert.equal(pickTier(t0), 'mid');
    assert.equal(pickTier(t0), 'low');
    assert.equal(pickTier(t0), 'low', 'nunca baja de Ahorro');
    bootOk();
    assert.equal(pickTier(t0), 'low', 'sigue en Ahorro el resto de la visita');
    // Otra visita (otra pestaña) en ese teléfono: arranca donde no se cayó, durante 7 días.
    session.clear();
    assert.equal(pickTier(t0 + 6 * day), 'low');
    session.clear();
    assert.equal(pickTier(t0 + 8 * day), 'high', 'pasada una semana vuelve a probar en Alta');
    assert.equal(local.has('huellita.quality.crash'), false);
    // Una pérdida gráfica (sin caída de la pestaña) sólo baja esta visita.
    session.clear();
    assert.equal(pickTier(t0), 'high');
    assert.equal(stepDownForSession('high'), 'mid');
    bootOk();
    assert.equal(pickTier(t0), 'mid');
    session.clear();
    assert.equal(pickTier(t0), 'high');
    // La calidad elegida a mano no se toca, ni con caídas.
    session.clear();
    saveQuality('high');
    assert.equal(stepDownForSession('high'), 'high');
    assert.equal(pickTier(t0), 'high');
    assert.equal(pickTier(t0), 'high');
  } finally {
    for (const [k, d] of olds) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  }
});

test('Ultra que no llega a 36 FPS ofrece Alta una sola vez y después se comporta como Alta', () => {
  let offers = 0;
  let mids = 0;
  const monitor = createQualityMonitor({ tier: 'ultra', onUltraOffer: () => offers++, onMedium: () => mids++ });
  run(monitor, 60, 60, { atMinimum: true });
  assert.equal(offers, 0, 'fluido: no ofrece nada');
  run(monitor, 60, 30, { atMinimum: false });
  assert.equal(offers, 0, 'si la resolución aún puede bajar, no ofrece');
  run(monitor, 40, 30, { atMinimum: true });
  assert.equal(offers, 1);
  run(monitor, 40, 30, { atMinimum: true });
  assert.equal(offers, 1, 'una sola vez');
  assert.equal(mids, 0, 'a 30 FPS Alta no baja a Media');
  run(monitor, 40, 15, { atMinimum: true });
  assert.equal(mids, 1);
});
