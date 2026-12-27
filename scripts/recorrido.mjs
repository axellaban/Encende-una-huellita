// Recorrido de punta a punta con Playwright (ver AGENTS.md → "Recorrido de punta a punta").
//
// Uso (con el servidor andando: `npm run build && npm start`, y `data/` limpio):
//   NODE_PATH=$(npm root -g) node scripts/recorrido.mjs [url] [dispositivos]
//   dispositivos: celular,se,acostado,compu,demo,sinwebgl (por defecto, todos)
//
// No corras dos recorridos a la vez contra el mismo servidor: se pisan los datos.
// Con swiftshader (sin GPU) todo anda a pocos cuadros por segundo: por eso las esperas son largas.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL0 = process.argv[2] || 'http://localhost:8787';
const ONLY = (process.argv[3] || 'celular,se,acostado,compu,demo,guardado,sinwebgl').split(',');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const CHROME = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
// RECORRIDO_URL='navidad=0': lo mismo pero fuera de temporada (el mundo de afuera en verde).
const EXTRA = process.env.RECORRIDO_URL ? `&${process.env.RECORRIDO_URL}` : '';
const PHOTO = path.join(ROOT, 'public/huellitas/luca-2.jpg');

let fails = 0;
let total = 0;
function check(tag, name, cond, extra = '') {
  total++;
  if (!cond) fails++;
  console.log(`${cond ? '✓' : '✗'} [${tag}] ${name}${extra ? ` (${extra})` : ''}`);
}
const wait = (p, ms) => p.waitForTimeout(ms * SLOW); // en Ultra (swiftshader, <1 fps) todo tarda más
const isOpen = (p, sel) => p.evaluate((s) => !!document.querySelector(s)?.open, sel);
const visible = (p, sel) => p.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el || el.hidden) return false;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0;
}, sel);
const SHOTS = process.env.RECORRIDO_SHOTS;
let shotN = 0;
const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
const toastText = (p) => text(p, '#toast');
// Espera (hasta `ms`) a que el aviso diga algo que coincida: en el emulador lento llegan tarde.
const toastIs = (p, re, ms = 9000) => p.waitForFunction((src) => new RegExp(src, 'i').test(document.querySelector('#toast')?.textContent || ''), re.source, { timeout: ms * SLOW }).then(() => true, () => false);
// Clic "de verdad" (que el elemento esté visible y no tapado); si falla, cuenta como error.
// Con Ultra el emulador por software da menos de un cuadro por segundo: los tiempos de espera se multiplican.
// RECORRIDO_LENTO=2 estira todas las esperas (la compu a pantalla grande, sin placa, dibuja menos de 1 cuadro por segundo).
const SLOW = Number(process.env.RECORRIDO_LENTO) || (ONLY.includes('ultra') ? 5 : ONLY.includes('compu') ? 2 : 1);
async function tap(p, tag, sel, label = sel) {
  try { await p.click(sel, { timeout: 15000 * SLOW }); return true; } catch (e0) {
    // Con el emulador a ~1 cuadro por segundo, Playwright a veces no llega a ver el botón "quieto"
    // (sigue animándose la escena detrás). Si nada lo tapa, se reintenta forzando el clic.
    if (!/intercepts|not visible|outside of the viewport/.test(e0.message)) {
      // A veces el clic llegó igual (el botón cerraba un diálogo y ya no está): eso cuenta como tocado.
      if (!(await p.isVisible(sel).catch(() => false))) return true;
      try { await p.click(sel, { timeout: 5000 * SLOW, force: true }); return true; } catch { /* sigue abajo */ }
    }
    const e = e0;
    check(tag, `tocar ${label}`, false, e.message.split('\n').slice(0, 8).filter((l) => /intercepts|not visible|outside|Timeout/.test(l)).pop() || e.message.split('\n')[0]);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `recorrido-fallo-${++shotN}.png`) });
    return false;
  }
}
async function closeTop(p) {
  await p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); d?.close(); });
  await wait(p, 300);
}
async function hub(p, tag, sel, label) {
  if (!(await tap(p, tag, '#hub-btn', 'menú'))) return false;
  await wait(p, 500);
  return tap(p, tag, `#hub ${sel}`, label);
}

async function enter(p, { welcomed = true } = {}) {
  await p.goto(`${URL0}/?debug${EXTRA}`, { waitUntil: 'load' });
  await p.waitForSelector('#enter:not([disabled])', { timeout: 90000 * SLOW });
  await p.click('#enter', { timeout: 30000 * SLOW });
  await wait(p, 1500);
  // Un toque en el canvas salta la intro.
  await p.mouse.click(Math.round(p.viewportSize().width * 0.7), 200);
  await wait(p, welcomed ? 4000 : 3000);
}

async function context(b, dev, { welcomed = true, demo = false } = {}) {
  const desktop = dev === 'compu' || dev === 'ultra';
  const ctx = await b.newContext(desktop ? { viewport: { width: 1280, height: 800 } } : { ...devices[dev] });
  // 'ultra' es la compu con el nivel Ultra (modelos y superficies horneados en Blender, naturaleza, aire).
  await ctx.addInitScript(([w, q]) => {
    localStorage.setItem('huellita.quality.v3', q);
    if (w) localStorage.setItem('huellita.welcomed', '1');
  }, [welcomed, dev === 'ultra' ? 'ultra' : 'low']);
  if (demo) await ctx.route('**/api/health', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false }) }));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => { errs.push((e.stack || e.message).split('\n').slice(0, 3).join(' ')); if (process.env.RECORRIDO_DEBUG && errs.length < 2) console.log('  ⚠ error de JS:', e.stack); });
  // En el celular las texturas fijas sueltan su lienzo al subirse (scene/release.js): si alguna se vuelve a
  // subir, queda de un color. Cuenta como error.
  p.on('console', (m) => { if (m.text().includes('textura soltada vuelta a subir')) errs.push(m.text()); });
  p.on('dialog', (d) => d.accept());
  return { ctx, p, errs };
}

// Toques con la hora real de cada evento (si no, el emulador lento los toma como "mantener apretado").
async function touchDrag(ctx, p, x, y, dx, dy, holdMs) {
  const cdp = await ctx.newCDPSession(p);
  let t = Date.now() / 1000;
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, timestamp: t });
  await send('touchStart', [{ x, y, id: 1 }]);
  for (let i = 1; i <= 8; i++) { t += 0.03; await send('touchMove', [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8, id: 1 }]); }
  await wait(p, holdMs);
  t += holdMs / 1000;
  await send('touchEnd', []);
}

// ¿Se mueve la hoja con el dedo? Un gesto de verdad: `scrollTop` a mano no nota una caja de adentro que frene el dedo (en los
// Chrome nuevos alcanza con que tenga `overflow` y `overscroll-behavior: contain`, aunque no tenga nada para deslizar).
async function swipes(ctx, p, sel) {
  const vp = p.viewportSize();
  await p.evaluate((s) => { document.querySelector(`${s} .dlg-body`).scrollTop = 0; }, sel);
  await touchDrag(ctx, p, vp.width / 2, vp.height * 0.7, 0, -vp.height * 0.3, 60);
  await wait(p, 500);
  const moved = await p.evaluate((s) => { const q = document.querySelector(`${s} .dlg-body`), y = q.scrollTop; q.scrollTop = 0; return y; }, sel);
  return moved > 30;
}

async function full(b, tag, dev) {
  const { ctx, p, errs } = await context(b, dev, { welcomed: false });
  const touch = dev !== 'compu' && dev !== 'ultra';
  await enter(p, { welcomed: false });
  check(tag, 'entrar y bienvenida', await isOpen(p, '#hello'));
  if (dev === 'ultra') check(tag, 'Ultra activo (cielo horneado como luz)', await p.evaluate(() => !!window.__huellita?.scene?.environment));
  // Carga: los shaders de la escena y de los pases de la imagen se precompilan contra el mismo destino que usa
  // cada cuadro (`precompile` y `precompilePasses` en main.js). El primer cuadro sólo compila lo poco que trae la
  // lista (2 en el celular); si son muchos más, algo quedó afuera o apuntando a otro lado (pasó: 74 de más;
  // después, los 11 de los pases).
  const marks = await p.evaluate(() => Object.fromEntries(performance.getEntriesByType('mark').filter((m) => m.name.startsWith('huellita:')).map((m) => [m.name.slice(9), m.detail?.programs ?? 0])));
  const extra = (marks['primer-cuadro'] ?? 0) - (marks.shaders ?? 0);
  check(tag, 'shaders precompilados (el primer cuadro no recompila)', marks.shaders > 0 && extra <= 8, `al precompilar ${marks.shaders}, en el primer cuadro +${extra}`);
  await wait(p, 1200);
  await tap(p, tag, '#hello-featured', 'Conocer a Luca');
  await wait(p, 6000);
  check(tag, 'visitar a Luca', (await visible(p, '#sheet')) && (await text(p, '#s-name')) === 'Luca');
  // Modo obituario: Luca a pantalla completa, con su nombre, sus visitas y los gestos abajo.
  const visitsOk = await p.waitForFunction(() => /visita/.test(document.querySelector('#obit-visits')?.textContent || ''), null, { timeout: 10000 }).then(() => true, () => false);
  check(tag, 'obituario a pantalla completa (nombre, visitas y gestos)', (await visible(p, '#obit')) && (await text(p, '#obit-name')) === 'Luca' && visitsOk && (await visible(p, '#obit-dock')));

  // Vela (y que no sume dos veces), flor, abrazo, regalito, libro.
  // Relativo a lo que había (si se corren varios dispositivos seguidos, comparten los datos).
  const c0 = Number(await text(p, '#s-candles'));
  await tap(p, tag, '#obit-dock [data-do="candle"]', 'vela');
  await wait(p, 1500);
  const c1 = await text(p, '#s-candles');
  await p.evaluate(() => document.querySelector('#s-candle').click());
  await wait(p, 1500);
  check(tag, 'vela (una sola por día)', Number(c1) === c0 + 1 && (await text(p, '#s-candles')) === c1, `velas ${c0} → ${c1} → ${await text(p, '#s-candles')}`);
  const f0 = Number(await text(p, '#s-flowers'));
  await p.evaluate(() => document.querySelector('#s-flower').click());
  // Espera a que llegue la respuesta (en el emulador lento puede tardar más de un segundo y medio).
  await p.waitForFunction((n) => Number(document.querySelector('#s-flowers')?.textContent) === n, f0 + 1, { timeout: 9000 * SLOW }).catch(() => {});
  check(tag, 'flor', Number(await text(p, '#s-flowers')) === f0 + 1, `flores ${f0} → ${await text(p, '#s-flowers')}`);
  await p.evaluate(() => document.querySelector('#s-hug').click());
  await wait(p, 1500);
  check(tag, 'abrazo', await toastIs(p, /abrazo/));
  await p.evaluate(() => document.querySelector('#s-gift').click());
  await wait(p, 800);
  check(tag, 'regalitos: se abre el catálogo', await isOpen(p, '#gifts'));
  check(tag, 'regalitos: miniaturas en 3D', await p.waitForFunction(() => document.querySelectorAll('#gift-grid img.thumb').length === document.querySelectorAll('#gift-grid button').length, null, { timeout: 15000 * SLOW }).then(() => true, () => false));
  await p.evaluate(() => document.querySelector('#gift-grid button')?.click());
  await wait(p, 2500);
  check(tag, 'regalito dejado', (await toastIs(p, /regalito|ya tiene tu/)) && !(await isOpen(p, '#gifts')), await toastText(p));
  await p.evaluate(() => document.querySelector('#s-shelf .shelf-item')?.click());
  await wait(p, 600);
  check(tag, 'repisa: tocar regalito muestra quién lo dejó', await toastIs(p, /le dej/), await toastText(p));
  // "Libro" en la barra del obituario abre la ficha completa en el libro de visitas.
  await tap(p, tag, '#obit-dock [data-do="book"]', 'libro');
  await wait(p, 1500);
  check(tag, 'obituario → libro abre la ficha completa', (await p.evaluate(() => document.querySelector('#obit').hidden)) && (await visible(p, '#gb-form')));
  await p.fill('#gb-form textarea', 'Qué lindo eras, Luca 🤍');
  await p.evaluate(() => document.querySelector('#gb-form').requestSubmit());
  await wait(p, 1500);
  check(tag, 'libro de visitas', (await p.locator('#gb-list li').count()) >= 1);
  await p.evaluate(() => document.querySelector('#s-share').click());
  await wait(p, 800);
  check(tag, 'compartir', await isOpen(p, '#share'));
  // La tarjeta para historias queda lista (imagen JPEG) y el botón de WhatsApp lleva el link de Luca.
  const shareReady = await p.waitForFunction(() => {
    const img = document.querySelector('#share-img');
    return img && !img.hidden && img.naturalWidth === 1080;
  }, null, { timeout: 20000 }).then(() => true, () => false);
  const wa = await p.evaluate(() => document.querySelector('#share-wa')?.href || '');
  check(tag, 'compartir: imagen lista y WhatsApp', shareReady && /^https:\/\/wa\.me\/\?text=/.test(wa) && decodeURIComponent(wa).includes('/h/luca'), wa.slice(0, 60));
  await closeTop(p);
  await p.evaluate(() => document.querySelector('#s-keep').click());
  await wait(p, 3000);
  await p.evaluate(() => document.querySelector('#keep-qr')?.click());
  await wait(p, 1200);
  check(tag, 'recuerdo (estampita con QR)', (await isOpen(p, '#keepsake')) && (await p.evaluate(() => document.querySelector('#keep-qr')?.getAttribute('aria-pressed') === 'true')));
  await closeTop(p);
  await p.evaluate(() => document.querySelector('#sheet-x').click());
  await wait(p, 900);
  check(tag, 'cerrar la ficha vuelve al obituario', await p.evaluate(() => !document.querySelector('#obit').hidden));
  // Nada tapa el nombre ni las palabras (el cartel de «Agregar a inicio» espera a que vuelvas al jardín).
  check(tag, 'nada tapa el obituario', await p.evaluate(() => ['#obit-name', '#obit-msg'].every((s) => { const r = document.querySelector(s).getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#obit'); })));
  await p.evaluate(() => document.querySelector('#obit-back').click());
  await wait(p, 2500);
  check(tag, '"‹" vuelve al jardín', await p.evaluate(() => document.querySelector('#obit').hidden && !document.body.classList.contains('sheet-open')));
  // Primeros pasos: ya sin nada abierto, el primer renglón enseña a caminar; al terminar no vuelven más.
  const taught = await p.waitForFunction(() => !document.querySelector('#hint').classList.contains('gone') && /camin/i.test(document.querySelector('#hint-text').textContent), null, { timeout: 20000 * SLOW }).then(() => true, () => false);
  check(tag, 'primeros pasos: enseña a caminar', taught, await p.evaluate(() => document.querySelector('#hint-text').textContent));
  await p.evaluate(() => window.__huellita.firstSteps.known());

  // Luca y Fausto, juntos: cada uno tiene su huellita, a un toque de la otra, y duermen la siesta en su mantita, al costado de
  // la entrada (se los acaricia sin despertarlos).
  await p.evaluate(() => window.__huellita.visit('luca'));
  const pal = async (name) => p.waitForFunction((n) => { const b = document.querySelector('#obit-pal'); return !document.querySelector('#obit').hidden && document.querySelector('#obit-name').textContent !== n && b && !b.hidden && b.textContent.includes(n); }, name, { timeout: 15000 * SLOW }).then(() => p.evaluate(() => { document.querySelector('#obit-pal').click(); return true; }), () => false);
  const going = await pal('Fausto') && await p.waitForFunction(() => document.querySelector('#obit-name').textContent === 'Fausto', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  const again = going && await pal('Luca') && await p.waitForFunction(() => document.querySelector('#obit-name').textContent === 'Luca', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  check(tag, 'de Luca a Fausto y de Fausto a Luca con un toque', going && again, `ir ${going}, volver ${again}`);
  await p.evaluate(() => document.querySelector('#obit-back').click());
  await wait(p, 1500);
  await p.evaluate(() => { const H = window.__huellita; H.spirits.startNap(true); H.controls.placePlayer(new H.THREE.Vector3(-4, 0, 8), new H.THREE.Vector3(-5.6, 0, 6.7)); H.controls.snapFollow(); });
  const napBtn = await p.waitForFunction(() => /Acariciar a Luca y Fausto/.test(document.querySelector('#act-lbl').textContent), null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  check(tag, 'Luca y Fausto duermen la siesta juntos', napBtn, await text(p, '#act-lbl'));
  if (napBtn) {
    await p.evaluate(() => document.querySelector('#act-btn').click());
    await wait(p, 1200);
    check(tag, 'se los acaricia sin despertarlos', await p.evaluate(() => { const q = window.__huellita.spirits.pack.filter((a) => a.pal); return q.length === 2 && q.every((a) => a.state === 'siesta' && [a.pos.x, a.pos.y, a.pos.z].every(Number.isFinite)); }));
  }

  // Sumar una mascota con foto y "cómo era".
  await hub(p, tag, '[data-then="add"]', 'Sumar mascota');
  await wait(p, 600);
  check(tag, 'menú → sumar mascota', await isOpen(p, '#add'));
  if (touch) check(tag, 'el formulario se desliza con el dedo', await swipes(ctx, p, '#add'));
  await p.setInputFiles('#photo-input', PHOTO);
  await wait(p, 1500);
  await p.fill('#add-form input[name="name"]', 'Nieve');
  await p.evaluate(() => {
    document.querySelector('#add-form input[name="species"][value="gato"]').click();
    document.querySelector('#add-look input[name="look-vibe"][value="saltarin"]')?.click();
    document.querySelector('#add-look input[name="look-fur"][value="blanco"]')?.click();
    document.querySelector('#add-look input[name="look-pattern"][value="spots"]')?.click();
    document.querySelector('#add-look input[name="look-fur2"][value="negro"]')?.click();
    document.querySelector('#add-look input[name="look-coat"][value="fluffy"]')?.click();
    document.querySelector('#add-look input[name="look-eyes"][value="odd"]')?.click();
  });
  await p.evaluate(() => document.querySelector('#add-form').requestSubmit());
  await wait(p, 8000);
  check(tag, 'sumar mascota con foto', (await visible(p, '#sheet')) && (await text(p, '#s-name')) === 'Nieve', await text(p, '#s-name'));

  // Editar, agradecer velas, cerrar/abrir libro y diario (herramientas de la familia).
  await p.evaluate(() => document.querySelector('[data-tool="edit"]').click());
  await wait(p, 800);
  await p.fill('#edit-form input[name="name"]', 'Nievecita');
  await p.evaluate(() => document.querySelector('#edit-form').requestSubmit());
  await wait(p, 2500);
  check(tag, 'editar', (await text(p, '#s-name')) === 'Nievecita');
  await p.evaluate(() => document.querySelector('#s-thanks-btn')?.click());
  await wait(p, 1500);
  check(tag, 'agradecer las velas', await toastIs(p, /agradecimiento/));
  await p.evaluate(() => document.querySelector('#tool-gb-toggle')?.click());
  const closedOk = await p.waitForFunction(() => !document.querySelector('#gb-closed-msg').hidden && document.querySelector('#gb-form').hidden, null, { timeout: 9000 * SLOW }).then(() => true, () => false);
  await p.evaluate(() => document.querySelector('#tool-gb-toggle')?.click());
  const reopenOk = await p.waitForFunction(() => !document.querySelector('#gb-form').hidden, null, { timeout: 9000 * SLOW }).then(() => true, () => false);
  check(tag, 'cerrar y reabrir libro de visitas', closedOk && reopenOk);
  await p.evaluate(() => document.querySelector('[data-tool="diary"]').click());
  await wait(p, 800);
  await p.fill('#diary-form textarea', 'Dormía al sol todas las tardes.');
  await p.evaluate(() => document.querySelector('#diary-form').requestSubmit());
  await p.waitForFunction(() => document.querySelectorAll('#diary-list li').length > 0, null, { timeout: 10000 * SLOW }).catch(() => {});
  check(tag, 'diario', (await p.locator('#diary-list li').count()) >= 1, await toastText(p));

  // Pasear, caminar, pelota, llamar.
  await p.evaluate(() => document.querySelector('#s-walk').click());
  // El reencuentro: la primera vez aparece a unos metros, te reconoce y viene corriendo (si hay lugar libre).
  const met = await p.waitForFunction(() => { const c = window.__huellita.spirits.companion; return c && (c.state === 'follow' || (c.state === 'reunion' && c.d.phase > 0)); }, null, { timeout: 90000 * SLOW }).then(() => true, () => false);
  check(tag, 'reencuentro con tu mascota', met, await p.evaluate(() => window.__huellita.spirits.companion?.state));
  await wait(p, 3000);
  check(tag, 'pasear', await p.evaluate(() => document.body.classList.contains('walking')) && (await visible(p, '#walk-hud')));
  const pos = () => p.evaluate(() => { const P = window.__huellita.controls.player.pos; return [P.x, P.z]; });
  // A un lugar abierto, mirando al salón (después de la ficha quedaba mirando la pared). Saltar lejos
  // mientras paseás también prueba que el espíritu reaparezca sin romperse (antes daba NaN).
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 36), new H.THREE.Vector3(0, 0, 10)); H.controls.snapFollow(); });
  await wait(p, 3000);
  if (process.env.RECORRIDO_DEBUG) await p.evaluate(() => { window.__stk = []; window.__huellita.controls.onStick((e) => window.__stk.push(e.type)); window.__huellita.controls.onTap(() => window.__stk.push('tap')); document.querySelector('#scene').addEventListener('pointerdown', (e) => window.__stk.push('pd ' + Math.round(e.clientX) + ',' + Math.round(e.clientY))); });
  const a = await pos();
  if (touch) await touchDrag(ctx, p, 80, p.viewportSize().height - 170, 0, -60, 2200);
  else { await p.keyboard.down('w'); await wait(p, 6000); await p.keyboard.up('w'); }
  const b2 = await pos();
  if (process.env.RECORRIDO_DEBUG) console.log('palanca', await p.evaluate(() => { const C = window.__huellita.controls; const el = document.elementFromPoint(80, innerHeight - 170); return { top: el && (el.id || el.className || el.tagName), parent: el?.parentElement?.id || el?.parentElement?.className, stk: window.__stk, mode: C.mode, fly: C.flying, sheet: document.querySelector('#sheet').hidden, cls: document.body.className, dlg: [...document.querySelectorAll('dialog[open]')].map((d) => d.id) }; }));
  check(tag, touch ? 'caminar con la palanca invisible' : 'caminar con el teclado', Math.hypot(b2[0] - a[0], b2[1] - a[1]) > (touch ? 2 : 1), `${Math.hypot(b2[0] - a[0], b2[1] - a[1]).toFixed(1)} m`);
  // De vuelta a un lugar abierto: si se caminó mucho se llega al árbol y el botón ofrece (bien) una de sus fotos.
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 36), new H.THREE.Vector3(0, 0, 10)); H.controls.snapFollow(); });
  const kind = await p.waitForFunction(() => document.querySelector('#act-btn').dataset.kind === 'ball', null, { timeout: 9000 * SLOW }).then(() => 'ball', () => p.evaluate(() => document.querySelector('#act-btn').dataset.kind));
  if (kind === 'ball') {
    await tap(p, tag, '#act-btn', 'botón de acción (pelota)');
    await wait(p, 1500);
    check(tag, 'pelota (botón de acción)', await p.evaluate(() => { const B = window.__huellita.spirits.ball; return !B.held || B.inAir; }));
  } else check(tag, 'botón de acción ofrece la pelota al pasear', false, kind);
  await tap(p, tag, '#walk-call', 'llamar');
  await wait(p, 800);
  check(tag, 'llamar', await toastIs(p, /vení/));
  // Acariciarla: cierra los ojos de gusto, la cámara se arrima a su cara y vuelve sola.
  // Venía de buscar la pelota: sin GPU eso va en cámara lenta, así que se espera sin dibujar.
  await p.evaluate(() => { const r = window.__huellita.renderer; window.__draw = r.render; r.render = () => {}; });
  await p.waitForFunction(() => { const H = window.__huellita; const c = H.spirits.companion; return c && c.pos.distanceTo(H.controls.player.pos) < 2.2 && !H.controls.player.moving && document.querySelector('#act-btn').dataset.kind === 'pet'; }, null, { timeout: 60000 * SLOW }).catch(() => {});
  const petBtn = await p.evaluate(() => { window.__huellita.renderer.render = window.__draw; return document.querySelector('#act-btn').dataset.kind; });
  await tap(p, tag, '#act-btn', 'acariciar');
  const eyes = await p.waitForFunction(() => window.__huellita.spirits.companion?.pet.anim.face === 'mimo' && window.__huellita.controls.mode === 'focus', null, { timeout: 30000 * SLOW }).then(() => true, () => false);
  const back = await p.waitForFunction(() => window.__huellita.controls.mode === 'follow', null, { timeout: 40000 * SLOW }).then(() => true, () => false);
  check(tag, 'acariciar: ojitos cerrados, y la cámara va y vuelve', eyes && back, `botón ${petBtn}, cara ${eyes}, vuelve ${back}`);
  // Las cositas: olfatea, escarba, te la trae y queda guardada en la canasta.
  await p.waitForFunction(() => window.__huellita.spirits.companion?.state === 'follow', null, { timeout: 30000 * SLOW }).catch(() => {});
  // Sin GPU cada cuadro tarda y la escena va en cámara lenta: mientras se espera, no se dibuja (el jardín sigue andando).
  await p.evaluate(() => { const r = window.__huellita.renderer; window.__draw = r.render; r.render = () => {}; window.__huellita.findNow(); });
  // Antes de salir a buscar puede ponerse a jugar o revolcarse, y sin GPU eso va en cámara lenta.
  const gave = await p.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('huellita.cositas') || '{}')).length > 0, null, { timeout: 180000 * SLOW }).then(() => true, () => false);
  check(tag, 'tu mascota te trae una cosita', gave, await p.evaluate(() => { const c = window.__huellita.spirits.companion; return `${c?.state} ${c?.d.phase ?? ''}`; }));
  // Paseo con historia: te invita, la seguís, aparece el cartel, y terminar el paseo la corta sin dejar nada colgado.
  // (Las cinco historias de punta a punta: scripts/historias.mjs.)
  await p.waitForFunction(() => window.__huellita.spirits.companion?.state === 'follow', null, { timeout: 60000 * SLOW }).catch(() => {});
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(6, 0, 24), new H.THREE.Vector3(8, 0, 30)); H.controls.snapFollow(); H.spirits.call(); H.invite(); }); // la llamo: después de traerte algo se queda jugando y sin GPU tarda
  const invited = await p.waitForFunction(() => document.querySelector('#act-btn').dataset.kind === 'story', null, { timeout: 60000 * SLOW }).then(() => true, () => false);
  if (invited) await tap(p, tag, '#act-btn', 'seguir a tu mascota');
  const told = await p.waitForFunction(() => window.__huellita.stories?.on && document.querySelector('#story-line')?.textContent.length > 4 && document.body.classList.contains('story'), null, { timeout: 40000 * SLOW }).then(() => true, () => false);
  const petals = await p.evaluate(() => !!window.__huellita.scene.getObjectByName('pasos-de-luz'));
  check(tag, 'paseo con historia: te invita y empieza', invited && told, invited && told ? '' : await p.evaluate(() => { const H = window.__huellita; const c = H.spirits.companion; const P = H.controls.player; return JSON.stringify({ mascota: c?.state, a: c && +c.pos.distanceTo(P.pos).toFixed(1), quieto: !P.moving, ficha: !document.querySelector('#sheet').hidden, hoja: document.querySelector('dialog[open]')?.id, boton: document.querySelector('#act-btn').dataset.kind, escena: H.moves?.on, adentro: H.indoors?.on, sentado: H.me?.sitting, patina: H.controls.skating, cuerpo: document.body.className, donde: P.pos.toArray().map((v) => +v.toFixed(1)) }); }));
  check(tag, 'pasos de cempasúchil armados', petals);
  await p.evaluate(() => { window.__huellita.renderer.render = window.__draw; });
  await tap(p, tag, '#walk-stop', 'terminar el paseo');
  await wait(p, 1200);
  check(tag, 'terminar el paseo corta la historia', await p.evaluate(() => !window.__huellita.stories?.on && !document.body.classList.contains('story')));
  // Tocar el piso del otro lado de un árbol: se lo rodea (antes quedaba contra el tronco).
  await p.evaluate(() => { const H = window.__huellita; window.__draw = H.renderer.render; H.renderer.render = () => {}; H.controls.placePlayer(new H.THREE.Vector3(13.5, 0, 24), new H.THREE.Vector3(20, 0, 26)); H.controls.snapFollow(); H.controls.walkTo(new H.THREE.Vector3(20, 0, 26)); });
  const around = await p.waitForFunction(() => { const q = window.__huellita.controls.player.pos; return Math.hypot(q.x - 20, q.z - 26) < 0.6; }, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  await p.evaluate(() => { window.__huellita.renderer.render = window.__draw; });
  check(tag, 'caminar rodea los obstáculos', around);
  // Saltar (espacio) y correr (Shift): sube, cae y corre bastante más rápido que caminando. Sin dibujar, para que el tiempo corra parejo.
  await p.evaluate(() => { const H = window.__huellita; window.__draw = H.renderer.render; H.renderer.render = () => {}; H.controls.placePlayer(new H.THREE.Vector3(16, 0, 26), new H.THREE.Vector3(16, 0, 0)); H.controls.snapFollow(); });
  await wait(p, 400);
  await p.keyboard.press(' ');
  const up = await p.waitForFunction(() => window.__huellita.controls.leap.h > 0.25, null, { timeout: 8000 * SLOW, polling: 30 }).then(() => true, () => false);
  const fell = up && await p.waitForFunction(() => window.__huellita.controls.leap.on === false, null, { timeout: 8000 * SLOW }).then(() => true, () => false);
  await p.keyboard.down('Shift');
  await p.keyboard.down('w');
  const ran = await p.waitForFunction(() => window.__huellita.controls.player.speed > 5.5, null, { timeout: 10000 * SLOW, polling: 30 }).then(() => true, () => false);
  await p.keyboard.up('w');
  await p.keyboard.up('Shift');
  check(tag, 'saltar con espacio y correr con Shift', up && fell && ran, `sube ${up}, cae ${fell}, corre ${ran}`);
  // Tocar a tu propio personaje también lo hace saltar (en el celular no hay espacio).
  // (Hasta tres toques: si justo pasa una mascota por delante, el toque es para ella.)
  let tapped = false;
  for (let i = 0; i < 3 && !tapped; i++) {
    await p.waitForFunction(() => window.__huellita.controls.player.speed < 0.1, null, { timeout: 8000 * SLOW }).catch(() => {});
    await p.evaluate(() => window.__huellita.controls.snapFollow());
    await wait(p, 500);
    const spot = await p.evaluate(() => { const H = window.__huellita; const v = H.me.group.position.clone(); v.y += 0.9; H.camera.updateMatrixWorld(); v.project(H.camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; });
    await p.mouse.click(spot.x, spot.y);
    tapped = await p.waitForFunction(() => window.__huellita.controls.leap.on, null, { timeout: 6000 * SLOW, polling: 30 }).then(() => true, () => false);
  }
  check(tag, 'tocar a tu personaje lo hace saltar', tapped);
  await p.waitForFunction(() => !window.__huellita.controls.leap.on, null, { timeout: 8000 * SLOW }).catch(() => {});
  if (await p.evaluate(() => getComputedStyle(document.querySelector('#jump-btn')).display !== 'none')) {
    await p.evaluate(() => document.querySelector('#jump-btn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
    check(tag, 'botón de saltar en el celular', await p.waitForFunction(() => window.__huellita.controls.leap.on, null, { timeout: 8000 * SLOW, polling: 30 }).then(() => true, () => false));
    await p.waitForFunction(() => !window.__huellita.controls.leap.on, null, { timeout: 8000 * SLOW }).catch(() => {});
  }
  // Mariposas: hay enjambres y, si te quedás quieto, una se posa en tu cabeza.
  const landedOn = await p.waitForFunction(() => window.__huellita.butterflies, null, { timeout: 15000 * SLOW }).then(async () => {
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(3, 0, 26), new H.THREE.Vector3(6, 0, 30)); H.controls.snapFollow(); });
    await wait(p, 800);
    await p.evaluate(() => window.__huellita.butterflies.now());
    return p.waitForFunction(() => window.__huellita.butterflies.heroes.some((h) => h.where === 'head' && h.mode === 'sit'), null, { timeout: 40000 * SLOW }).then(() => true, () => false);
  }, () => false);
  check(tag, 'una mariposa se posa en tu cabeza', landedOn);
  // El río tiene hondura: en el medio el personaje queda metido en el agua.
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(18, 0, 41.5), new H.THREE.Vector3(18, 0, 50)); H.controls.snapFollow(); });
  await wait(p, 900);
  const sunk = await p.evaluate(() => window.__huellita.controls.player.pos.y);
  check(tag, 'el río tiene profundidad', sunk < -0.3, `y ${sunk.toFixed(2)}`);
  await p.evaluate(() => { const H = window.__huellita; H.renderer.render = window.__draw; H.controls.placePlayer(new H.THREE.Vector3(3, 0, 26), new H.THREE.Vector3(6, 0, 30)); H.controls.snapFollow(); });
  // Recordatorios: la hoja se abre y dice qué hace falta (o deja activarlos).
  await hub(p, tag, '#remind-item', 'Recordatorios');
  await wait(p, 500);
  check(tag, 'recordatorios', await p.evaluate(() => document.querySelector('#remind').open && document.querySelectorAll('#remind-pets input').length > 0 && (!document.querySelector('#remind-go').hidden || document.querySelector('#remind-msg').textContent.length > 20)));
  await closeTop(p);

  // El menú: ningún emoji del sistema (íconos propios) y la cruz siempre a la vista, aunque se deslice el contenido.
  await tap(p, tag, '#hub-btn', 'menú');
  await wait(p, 600);
  const menu = await p.evaluate(() => {
    const h = document.querySelector('#hub'); const b = h.querySelector('.dlg-body'); b.scrollTop = 1e5;
    const x = h.querySelector('.x').getBoundingClientRect(); const d = h.getBoundingClientRect();
    return { emoji: (h.textContent.match(/\p{Extended_Pictographic}/gu) || []).join(''), icons: h.querySelectorAll('svg.gi').length, x: x.top >= d.top && x.bottom < d.top + 80 && x.right <= innerWidth, wide: b.scrollWidth <= b.clientWidth + 1 };
  });
  check(tag, 'menú con íconos propios y cruz fija', !menu.emoji && menu.icons > 12 && menu.x && menu.wide, JSON.stringify(menu));
  await closeTop(p);
  // Hoy, lista con búsqueda, Prado, gestos.
  await hub(p, tag, '[data-today]', 'Hoy');
  await wait(p, 700);
  check(tag, 'Hoy', await isOpen(p, '#today'));
  await closeTop(p);
  await hub(p, tag, '[data-list="all"]', 'Huellitas');
  await wait(p, 700);
  await p.fill('#list-search', 'Niev');
  await wait(p, 400);
  check(tag, 'lista con búsqueda', (await isOpen(p, '#list')) && (await p.locator('#list-grid > *').count()) === 1);
  await closeTop(p);
  await hub(p, tag, '[data-then="meadow"]', 'Prado');
  await wait(p, 6000);
  check(tag, 'menú → Prado', await p.evaluate(() => { const P = window.__huellita.controls.player.pos; return Math.hypot(P.x - 24, P.z - 20) < 14; }));
  // Vitrinas del salón: frente a un cuadrito con foto, el botón de acción ofrece su nombre y abre su
  // obituario ahí mismo (sin llevarte a su nicho).
  const cell = await p.evaluate(() => {
    const H = window.__huellita;
    const c = H.hall.debugCells().find((k) => k.kind === 'spot' && k.y < 2.4 && Math.hypot(k.nx, k.nz) > 0.5);
    if (!c) return null;
    const n = Math.hypot(c.nx, c.nz);
    H.controls.placePlayer(new H.THREE.Vector3(c.x + (c.nx / n) * 1.6, 0, c.z + (c.nz / n) * 1.6), new H.THREE.Vector3(c.x, 0, c.z));
    H.controls.snapFollow();
    return c;
  });
  const cellName = cell?.id;
  const actOk = cellName && await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'visit', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  if (actOk) await p.evaluate(() => document.querySelector('#act-btn').click());
  const cellSheet = actOk && await p.waitForFunction(() => !document.querySelector('#sheet').hidden && document.querySelector('#s-name').textContent.length > 0, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  // Sigue al lado del cuadrito (no lo mandó a su nicho).
  const near = cell && await p.evaluate((c) => { const P = window.__huellita.controls.player.pos; return Math.hypot(P.x - c.x, P.z - c.z) < 3; }, cell);
  check(tag, 'vitrina: cuadrito → obituario ahí mismo', !!(cellSheet && near), `${cellName} → ${await text(p, '#s-name')}`);
  // Las flechas del obituario pasan a la huellita de al lado.
  const before = await text(p, '#obit-name');
  await p.evaluate(() => document.querySelector('#obit-next').click());
  const moved = await p.waitForFunction((n) => (document.querySelector('#obit-name')?.textContent || n) !== n, before, { timeout: 10000 }).then(() => true, () => false);
  check(tag, 'obituario: flecha a la huellita de al lado', moved, `${before} → ${await text(p, '#obit-name')}`);
  await p.evaluate(() => document.querySelector('#obit-back').click());
  await wait(p, 1500);
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(12, 0, 30), new H.THREE.Vector3(30, 0, 30)); H.controls.snapFollow(); });
  // Con SwiftShader el reloj de la escena avanza más despacio que el reloj real.
  await p.waitForFunction(() => !document.body.classList.contains('moving'), null, { timeout: 20000 });
  if ((await p.evaluate(() => document.querySelector('#act-btn').dataset.kind)) === 'gestures') await tap(p, tag, '#act-btn', 'gestos');
  else await tap(p, tag, '#emote-btn', 'gestos');
  const trayOpen = await p.waitForSelector('#emote-tray', { state: 'visible', timeout: 10000 }).then(() => true, () => false);
  const said = await p.evaluate(() => { document.querySelector('#sayings button')?.click(); return !!document.querySelector('.self-say'); });
  check(tag, 'gestos y frases', trayOpen && said);

  // Navidad (sólo en temporada): sumarle un puñado de nieve al muñeco de todos con el botón de acción.
  if (await p.evaluate(() => !!window.__huellita.xmas?.snowman)) {
    await p.evaluate(() => { const H = window.__huellita; const s = H.xmas.snowman.pos; H.controls.placePlayer(new H.THREE.Vector3(s.x - 1.6, 0, s.z + 1.2), new H.THREE.Vector3(s.x, 0, s.z)); H.controls.snapFollow(); });
    const snowBtn = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'snow', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    if (snowBtn) await p.evaluate(() => document.querySelector('#act-btn').click());
    check(tag, 'Navidad: sumar nieve al muñeco de todos', snowBtn && await toastIs(p, /puñado|nieve/), await toastText(p));
  }

  // Navidad: las fotos de las huellitas en el árbol (abren su obituario ahí mismo) y la Nochebuena de luces.
  if (await p.evaluate(() => !!window.__huellita.xmas?.ornaments)) {
    await p.evaluate(() => { const H = window.__huellita; const c = H.xmas.ornaments.center; H.controls.placePlayer(new H.THREE.Vector3(c.x, 0, c.z + 4.4), c); H.controls.snapFollow(); H.eve(); });
    const eveBtn = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'eve', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    const before = await p.evaluate(() => window.__huellita.lanterns.count);
    if (eveBtn) await p.evaluate(() => document.querySelector('#act-btn').click());
    const lit = eveBtn && await p.waitForFunction((n) => window.__huellita.lanterns.count > n, before, { timeout: 15000 * SLOW }).then(() => true, () => false);
    check(tag, 'Nochebuena: una luz por cada huellita', lit);
    const ornBtn = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'visit', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    const who = await p.evaluate(() => document.querySelector('#act-lbl').textContent);
    if (ornBtn) await p.evaluate(() => document.querySelector('#act-btn').click());
    const opened = ornBtn && await p.waitForFunction(() => document.body.classList.contains('obit') || !document.querySelector('#obit').hidden, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: la foto de una huellita en el árbol abre su obituario', opened, who);
    await p.keyboard.press('Escape');
    await p.evaluate(() => { const b = document.querySelector('#obit-back, #obit-close'); b?.click(); });
    await wait(p, 1200);
  }

  // Navidad: sentarse junto a la fogata, con una taza de chocolate en la mano que se suelta al levantarse.
  if (await p.evaluate(() => !!window.__huellita.xmas?.fire)) {
    await p.evaluate(() => { const H = window.__huellita; const s = H.xmas.fire.seats[0]; H.controls.placePlayer(new H.THREE.Vector3(s.seat.x + 0.4, 0, s.seat.z + 0.4), H.xmas.fire.center); H.controls.snapFollow(); });
    const fireBtn = await p.waitForFunction(() => /fuego/.test(document.querySelector('#act-btn')?.textContent || ''), null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    if (fireBtn) await p.evaluate(() => document.querySelector('#act-btn').click());
    const held = await p.waitForFunction(() => { const H = window.__huellita; return H.me.sitting && !!H.me.mug && !H.moves.on; }, null, { timeout: 20000 * SLOW }).then(() => true, () => false);
    await p.waitForFunction(() => /Levantarse/.test(document.querySelector('#act-btn')?.textContent || ''), null, { timeout: 8000 * SLOW }).catch(() => {});
    await p.evaluate(() => document.querySelector('#act-btn').click());
    const dropped = await p.waitForFunction(() => { const H = window.__huellita; return !H.me.sitting && !H.me.mug && !H.moves.on; }, null, { timeout: 20000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: chocolate junto al fuego (sentarse y levantarse)', fireBtn && held && dropped);
  }

  // El trencito: desde el menú te deja en el andén, viene, te subís, arranca (con una taza en la mano) y te bajás donde querés.
  // Sin dibujar: sin GPU el viaje iría en cámara lenta.
  if (await p.evaluate(() => !!window.__huellita.xmas?.ride)) {
    const home = await p.evaluate(() => { const r = window.__huellita.renderer; window.__draw = r.render; r.render = () => {}; const P = window.__huellita.controls.player.pos; return [P.x, P.z]; });
    const armed = await p.waitForFunction(() => !!window.__huellita.train, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    if (armed) await p.evaluate(() => window.__huellita.goTrain());
    const came = armed && await p.waitForFunction(() => /Subir al tren/.test(document.querySelector('#act-btn')?.textContent || ''), null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    if (came) await p.evaluate(() => document.querySelector('#act-btn').click());
    const rode = came && await p.waitForFunction(() => { const H = window.__huellita; return H.train.riding && H.train.speed > 4 && H.me.sitting && H.controls.mode === 'follow'; }, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    const off = rode && await p.evaluate(() => { document.querySelector('#act-btn').click(); return true; }) && await p.waitForFunction(() => { const H = window.__huellita; return !H.train.riding && !H.train.busy && !H.me.sitting && !H.controls.held && !H.moves.on; }, null, { timeout: 40000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: el trencito (llamarlo, subir, viajar y bajarse)', rode && off, `armado ${armed}, vino ${came}, viaja ${rode}, baja ${off}`);
    await p.evaluate(([x, z]) => { const H = window.__huellita; H.renderer.render = window.__draw; if (H.train?.riding) H.train.drop(); H.controls.placePlayer(new H.THREE.Vector3(x, 0, z), new H.THREE.Vector3(x, 0, z - 5)); H.controls.snapFollow(); }, home);
  }

  // Navidad: la manada de afuera (se queda quieta al acercarte y se deja acariciar) y las pisadas en la nieve.
  // (Fuera de temporada, el pueblito y la manada llegan un ratito después de entrar.)
  await p.waitForFunction(() => window.__huellita.xmas?.village, null, { timeout: 60000 * SLOW }).catch(() => {});
  if (await p.evaluate(() => !!window.__huellita.xmas?.wonders.herd)) {
    const home = await p.evaluate(() => { const P = window.__huellita.controls.player.pos; return [P.x, P.z]; });
    const go = (x, z, tx, tz) => p.evaluate(([x, z, tx, tz]) => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(x, 0, z), new H.THREE.Vector3(tx, 0, tz)); H.controls.snapFollow(); }, [x, z, tx, tz]);
    await go(150, 60, 200, 60);
    // La manada anda por cualquier lado (y a más de 380 m reaparece en otro): se la trae acá para que la prueba sea siempre igual.
    await p.evaluate(() => Object.assign(window.__huellita.xmas.wonders.herd.herd, { x: 160, z: 50, yaw: 0, v: 0, on: true }));
    await wait(p, 600);
    const at = await p.waitForFunction(() => { const H = window.__huellita; return H.xmas.wonders.herd.nearest(H.controls.player.pos, 60); }, null, { timeout: 30000 * SLOW }).then((h) => h.evaluate((q) => ({ x: q.x, z: q.z })), () => null);
    if (at) await go(at.x + 1.3, at.z, at.x, at.z);
    const deer = !!at && await p.waitForFunction(() => document.querySelector('#act-btn').dataset.kind === 'deer', null, { timeout: 20000 * SLOW }).then(() => true, () => false);
    if (deer) await tap(p, tag, '#act-btn', 'acariciar a un reno de la manada');
    check(tag, 'Navidad: la manada espera y se deja acariciar', deer, at ? await p.evaluate(() => { const H = window.__huellita; const n = H.xmas.nearestDeer(H.controls.player.pos, 400); return `a ${n?.d.toFixed(1)} m, ${document.querySelector('#act-btn').dataset.kind}`; }) : 'no apareció');
    await p.evaluate(() => { const H = window.__huellita; const P = H.controls.player.pos; H.controls.walkTo(new H.THREE.Vector3(P.x + 6, 0, P.z)); });
    const boots = await p.waitForFunction(() => { if (!window.__huellita.xmas.ride) return true; let m; window.__huellita.scene.traverse((o) => { if (o.name === 'pisadas') m = o; }); const a = m.geometry.attributes; return [...a.aBorn.array].filter((b, i) => b > -1 && a.aKind.array[i] === 1).length >= 2; }, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: pisadas en la nieve', boots, await p.evaluate(() => { const P = window.__huellita.controls.player.pos; return `${P.x.toFixed(0)}, ${P.z.toFixed(0)}`; }));
    await go(home[0], home[1], home[0], home[1] - 5);
  }
  // Navidad: una bola de nieve (sale, vuela y se deshace) y el frío (se escarcha la pantalla y el fuego lo saca).
  if (await p.evaluate(() => !!window.__huellita.snowballs)) {
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 40), new H.THREE.Vector3(0, 0, 60)); H.controls.snapFollow(); window.__thrown = 0; const o = H.snowballs.throw; H.snowballs.throw = (...a) => { window.__thrown++; return o(...a); }; });
    await p.waitForFunction(() => !document.querySelector('#snow-btn').hidden, null, { timeout: 10000 * SLOW }).catch(() => {});
    await tap(p, tag, '#snow-btn', 'tirar una bola de nieve');
    const flew = await p.waitForFunction(() => window.__thrown > 0 && window.__huellita.snowballs.flying === 0, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: bola de nieve', flew);
    await p.evaluate(() => window.__huellita.cold.set(1));
    const frost = await p.waitForFunction(() => +getComputedStyle(document.querySelector('#frost') || document.body).opacity > 0.4 && document.querySelector('#frost'), null, { timeout: 8000 * SLOW }).then(() => true, () => false);
    await p.evaluate(() => { const H = window.__huellita; const f = H.xmas.fire.center; H.controls.placePlayer(new H.THREE.Vector3(f.x + 2.6, 0, f.z), f); H.controls.snapFollow(); });
    const warm = await p.waitForFunction(() => window.__huellita.cold.k < 0.15, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: el frío escarcha la pantalla y el fuego lo saca', frost && warm, `escarcha ${frost}, fuego ${warm}`);
  }
  // El cielo sigue el reloj: al mediodía es de día y a la medianoche, de noche (Opciones → Cielo del jardín).
  {
    const sky = async (v) => { await p.evaluate((x) => document.querySelector(`#opt-sky [data-sky="${x}"]`).click(), v); return p.waitForFunction((x) => (x === 'day' ? window.__huellita.heaven.day > 0.9 : window.__huellita.heaven.day < 0.1), v, { timeout: 120000 * SLOW }).then(() => true, () => false); };
    const d1 = await sky('day');
    const d2 = await sky('night');
    await p.evaluate(() => document.querySelector('#opt-sky [data-sky="auto"]').click());
    check(tag, 'el jardín amanece y anochece', d1 && d2, `día ${d1}, noche ${d2}`);
  }

  // El homenaje a Fausto: desde el menú te deja en el camino de pétalos, lo ves entero mirando para arriba, le acariciás una
  // mano, te acostás a mirarlo y en la ofrenda se abre su huellita.
  if (await p.evaluate(() => !!window.__huellita.xmas)) {
    await p.evaluate(() => localStorage.setItem('huellita.fausto.visto', '1'));
    await hub(p, tag, '#fausto-item', 'Fausto');
    const there = await p.waitForFunction(() => !!window.__huellita.guardian && window.__huellita.giant.mesh.visible, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    // Si el claro ya se había armado al pasar cerca (termas, casitas), la escena de la primera llegada corre igual: se la espera,
    // porque mientras dura no se ofrece ningún botón.
    if (there) await p.waitForFunction(() => { const H = window.__huellita; return !H.guardian.revealing && !H.moves.on && H.controls.mode === 'follow'; }, null, { timeout: 90000 * SLOW }).catch(() => {});
    // Entra entero en la pantalla: vos abajo y su cabeza arriba.
    const whole = there && await p.waitForFunction(() => {
      const H = window.__huellita;
      const a = H.giant.headAt(new H.THREE.Vector3()).project(H.camera);
      const b = H.controls.player.pos.clone().setY(H.controls.player.pos.y + 1.2).project(H.camera);
      return H.controls.tilt > 0.9 && Math.abs(a.x) < 0.9 && a.y > 0.2 && a.y < 1 && a.z < 1 && Math.abs(b.x) < 0.9 && b.y > -1 && b.y < 0.2;
    }, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    check(tag, 'Fausto gigante: se llega desde el menú y entra entero, mirando para arriba', there && whole, `está ${there}, entero ${whole}`);
    if (there) {
      const act = (re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector('#act-btn')?.textContent || ''), re, { timeout: 25000 * SLOW }).then(() => p.evaluate(() => { document.querySelector('#act-btn').click(); return true; }), () => false);
      const at = (x, z, tx, tz) => p.evaluate((q) => { const H = window.__huellita; const G = (a, b) => H.glade.group.localToWorld(new H.THREE.Vector3(a, 0, b)); H.controls.placePlayer(G(q[0], q[1]), G(q[2], q[3])); H.controls.follow({ duration: 0.1 }); H.controls.snapFollow(); }, [x, z, tx, tz]);
      const free = () => p.waitForFunction(() => !window.__huellita.moves.on, null, { timeout: 25000 * SLOW }).catch(() => {});
      await at(8.4, 20.9, 9, 14);
      const pet = await act('Acariciar a Fausto') && await p.waitForFunction(() => window.__huellita.giant.pet, null, { timeout: 25000 * SLOW }).then(() => true, () => false);
      await free();
      await at(0.5, 25, 0, 0);
      const lay = await act('Acostarse') && await p.waitForFunction(() => window.__huellita.me.resting === 'sky', null, { timeout: 25000 * SLOW }).then(() => true, () => false);
      await p.evaluate(() => window.__huellita.gestures.drop());
      await at(0.4, 37.4, 0, 33);
      await free();
      const opened = await act('Fausto') && await p.waitForFunction(() => !document.querySelector('#obit').hidden && document.querySelector('#obit-name').textContent === 'Fausto', null, { timeout: 20000 * SLOW }).then(() => true, () => false);
      check(tag, 'Fausto gigante: acariciarlo, acostarse a mirarlo y abrir su huellita', pet && lay && opened, `caricia ${pet}, acostarse ${lay}, huellita ${opened}`);
      if (opened) await p.evaluate(() => document.querySelector('#obit-back').click());
      // No se lo atraviesa caminando.
      await wait(p, 800);
      const solid = await p.evaluate(() => { const H = window.__huellita; const q = H.glade.group.localToWorld(new H.THREE.Vector3(9.3, 0, 12.5)); return H.controls.blocked(q.x, q.z, 0.3); });
      check(tag, 'Fausto gigante: no se lo atraviesa', solid);
    }
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 24), new H.THREE.Vector3(0, 0, 0)); H.controls.follow({ duration: 0.1 }); H.controls.snapFollow(); });
    await wait(p, 500);
  }

  // El mercado de Día de Muertos: desde el menú te deja en la entrada, llevás un ramo, lo dejás en la ofrenda y bailan.
  if (await p.evaluate(() => !!window.__huellita.xmas?.wonders)) {
    await hub(p, tag, '#market-item', 'El mercado');
    const there = await p.waitForFunction(() => !!window.__huellita.marketKit, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    check(tag, 'Mercado: se llega desde el menú', there);
    if (there) {
      const act = (re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector('#act-btn')?.textContent || ''), re, { timeout: 20000 * SLOW }).then(() => p.evaluate(() => { document.querySelector('#act-btn').click(); return true; }), () => false);
      const at = (id, d) => p.evaluate(([id, d]) => { const H = window.__huellita; const M = H.marketKit; const f = M.front(id, d); H.controls.placePlayer(f, new H.THREE.Vector3(M.slots[id].x, 0, M.slots[id].z)); H.controls.snapFollow(); }, [id, d]);
      await at('flores', 1.75);
      const took = await act('ramo') && await p.waitForFunction(() => window.__huellita.market.hand === 'ramo' && !!window.__huellita.me.carrying, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
      await at('ofrenda', 1.6);
      const gave = took && await act('ofrenda') && await p.waitForFunction(() => !window.__huellita.market.hand && window.__huellita.marketKit.left.length > 0 && (localStorage.getItem('huellita.mercado') || '').includes('ramo'), null, { timeout: 20000 * SLOW }).then(() => true, () => false);
      check(tag, 'Mercado: llevar un ramo y dejarlo en la ofrenda', took && gave, `en la mano ${took}, en la ofrenda ${gave}`);
      await p.waitForFunction(() => !window.__huellita.market.busy, null, { timeout: 20000 * SLOW }).catch(() => {});
      await p.evaluate(() => { const H = window.__huellita; if (!H.spirits.companion) H.startWalk('luca'); H.controls.placePlayer(new H.THREE.Vector3(29.8, 0, 68.4), new H.THREE.Vector3(32, 0, 71)); H.controls.snapFollow(); });
      // Si recién la sacaste a pasear, primero viene corriendo a encontrarte (`reunion`).
      await p.waitForFunction(() => { const c = window.__huellita.spirits.companion; return c && !c.d.orb && c.fade > 0.6 && !['reunion', 'ride', 'hop', 'led'].includes(c.state); }, null, { timeout: 30000 * SLOW }).catch(() => {});
      const before = await p.evaluate(() => { const H = window.__huellita; return `${H.spirits.companion?.state}, ${document.querySelector('#act-btn')?.textContent.trim()}`; });
      const danced = await act('Bailar') && await p.waitForFunction(() => window.__huellita.spirits.companion?.state === 'dance', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
      check(tag, 'Mercado: bailar con tu mascota', danced, before);
      // Los gestos de cuerpo entero, desde la bandeja: la patita, sentarse en el piso, acostarse a mirar el cielo (y el ángel) y un beso.
      {
        await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(-9, 0, 30), new H.THREE.Vector3(-9, 0, 24)); H.controls.snapFollow(); });
        const petReady = () => p.waitForFunction(() => { const H = window.__huellita; const c = H.spirits.companion; return c && !H.moves.on && !c.d.orb && c.fade > 0.6 && ['follow', 'idle', 'watch', 'rest'].includes(c.state) && c.pos.distanceTo(H.controls.player.pos) < 5; }, null, { timeout: 90000 * SLOW }).then(() => true, () => false);
        const move = async (id, fn) => {
          await petReady();
          await p.evaluate((k) => { const t = document.querySelector('#emote-tray'); if (t.hidden) document.querySelector('#emote-btn').click(); document.querySelector(`#moves [data-move="${k}"]`).click(); }, id);
          return p.waitForFunction(fn, null, { timeout: 45000 * SLOW }).then(() => true, () => false);
        };
        const paw = await move('paw', () => window.__huellita.spirits.companion?.pet.anim.giving);
        const sat = await move('floor', () => { const H = window.__huellita; return H.me.resting === 'floor' && H.spirits.companion?.state === 'led'; });
        const up = await act('Levantarse') && await p.waitForFunction(() => !window.__huellita.gestures.on, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
        const lay = await move('sky', () => { const H = window.__huellita; return H.me.resting === 'sky' && H.spirits.companion?.state === 'led'; });
        await p.evaluate(() => { const H = window.__huellita; H.gestures.do('sky'); H.controls.follow({ duration: 0.2 }); });
        const kiss = await move('kiss', () => window.__huellita.me.busy);
        check(tag, 'Gestos: la patita, sentarse, mirar el cielo y un beso', paw && sat && up && lay && kiss, `patita ${paw}, sentarse ${sat}, levantarse ${up}, cielo ${lay}, beso ${kiss}`);
        await wait(p, 1500);
      }
      // Las aguas termales: se arman al acercarse, te metés y tu mascota se mete al lado.
      const pool = await p.evaluate(() => { const r = window.__huellita.regions(0, 0, 3000).find((x) => x.type === 'termas'); return r && [r.x, r.z]; });
      if (pool) {
        await p.evaluate(([x, z]) => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(x + 60, 0, z), new H.THREE.Vector3(x, 0, z)); H.controls.snapFollow(); }, pool);
        const built = await p.waitForFunction(() => window.__huellita.termas?.root.visible, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
        let soaked = false;
        let together = false;
        if (built) {
          await p.evaluate(() => { const H = window.__huellita; const c = H.termas.at; H.controls.placePlayer(new H.THREE.Vector3(c.x + 22.6, 0, c.z), new H.THREE.Vector3(c.x, 0, c.z)); H.controls.snapFollow(); });
          soaked = await act('Meterse') && await p.waitForFunction(() => window.__huellita.soak.on, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
          together = soaked && await p.waitForFunction(() => { const H = window.__huellita; const c = H.spirits.companion; const s = H.soak.spot; return c && s && Math.hypot(c.pos.x - s.x, c.pos.z - s.z) < 1.5; }, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
          if (soaked) { await act('Salir'); await p.waitForFunction(() => !window.__huellita.soak.on && !window.__huellita.moves.on, null, { timeout: 20000 * SLOW }).catch(() => {}); }
        }
        check(tag, 'Termas: meterse al agua con tu mascota', built && soaked && together, `armadas ${built}, adentro ${soaked}, juntos ${together}`);
      }
    }
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 24), new H.THREE.Vector3(0, 0, 0)); H.controls.snapFollow(); });
    await wait(p, 500);
  }

  // Lejos del jardín: el lago de las constelaciones (se dibuja sola, sale la foto, abre su obituario, te reflejás) y el
  // alebrije (llega, te subís, galopa, salta planeando y te bajás).
  if (await p.evaluate(() => !!window.__huellita.xmas?.wonders)) {
    const at = await p.evaluate(() => { const H = window.__huellita; const r = H.regions(0, 0, 3000).find((q) => q.type === 'espejo');
      H.controls.placePlayer(new H.THREE.Vector3(r.x + 13, 0, r.z), new H.THREE.Vector3(r.x, 0, r.z)); H.controls.snapFollow(); return [r.x, r.z]; });
    const ready = await p.waitForFunction(() => !!window.__huellita.sky?.region, null, { timeout: 40000 * SLOW }).then(() => true, () => false);
    if (ready) await p.evaluate(([x, z]) => { const H = window.__huellita; H.controls.walkTo(new H.THREE.Vector3(x + 1, 0, z)); }, at);
    const drawn = ready && await p.waitForFunction(() => window.__huellita.sky.current?.m && window.__huellita.sky.medalOut, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    check(tag, 'Constelaciones: pisarla la dibuja y sale su foto', drawn, `lago ${ready}`);
    check(tag, 'Constelaciones: te reflejás en el agua', ready && await p.evaluate(() => window.__huellita.mirror.on));
    const vis = drawn && await p.waitForFunction(() => document.querySelector('#act-btn').dataset.kind === 'visit', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    if (vis) await p.evaluate(() => document.querySelector('#act-btn').click());
    const openObit = vis && await p.waitForFunction(() => !document.querySelector('#obit').hidden, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    check(tag, 'Constelaciones: abre su obituario ahí mismo', openObit, String(vis));
    if (openObit) { await p.evaluate(() => document.querySelector('#obit-back').click()); await p.waitForFunction(() => document.querySelector('#obit').hidden, null, { timeout: 15000 * SLOW }).catch(() => {}); }
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(150, 0, 60), new H.THREE.Vector3(190, 0, 70)); H.controls.snapFollow(); });
    await p.waitForFunction(() => !!window.__huellita.mount, null, { timeout: 30000 * SLOW }).catch(() => {});
    const came = await p.evaluate(() => { const M = window.__huellita.mount; if (!M) return false; if (M.state === 'away') M.summon(); return true; })
      && await p.waitForFunction(() => window.__huellita.mount.state === 'wait', null, { timeout: 120000 * SLOW }).then(() => true, () => false);
    if (came) await p.evaluate(() => { const H = window.__huellita; if (!H.spirits.companion) H.startWalk('luca'); H.mount.climb(); });
    const up = came && await p.waitForFunction(() => window.__huellita.mount.ridden && !window.__huellita.moves.on, null, { timeout: 40000 * SLOW }).then(() => true, () => false);
    check(tag, 'Alebrije: tu mascota sube atrás tuyo', up && await p.waitForFunction(() => window.__huellita.spirits.companion?.state === 'ride', null, { timeout: 30000 * SLOW }).then(() => true, () => false));
    let ran = 0;
    let glide = 0;
    if (up) {
      const a0 = await p.evaluate(() => { const q = window.__huellita.controls.player.pos; return [q.x, q.z]; });
      await p.keyboard.down('w');
      // Por distancia y no por tiempo: sin GPU va en cámara lenta.
      await p.waitForFunction(([x, z]) => { const q = window.__huellita.controls.player.pos; return Math.hypot(q.x - x, q.z - z) > 4; }, a0, { timeout: 20000 * SLOW }).catch(() => {});
      await p.evaluate(() => window.__huellita.controls.jump());
      glide = await p.waitForFunction(() => window.__huellita.controls.leap.h > 1.6 && window.__huellita.controls.leap.h, null, { timeout: 12000 * SLOW, polling: 30 }).then((h) => h.jsonValue(), () => 0);
      await p.keyboard.up('w');
      ran = await p.evaluate(([x, z]) => { const q = window.__huellita.controls.player.pos; return Math.hypot(q.x - x, q.z - z); }, a0);
      await p.waitForFunction(() => !window.__huellita.controls.leap.on, null, { timeout: 20000 * SLOW }).catch(() => {});
      await p.evaluate(() => window.__huellita.mount.getOff());
    }
    const off = up && await p.waitForFunction(() => { const H = window.__huellita; return !H.mount.ridden && !H.me.sitting && !H.moves.on && !H.controls.mount; }, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
    check(tag, 'Alebrije: subir, galopar, saltar planeando y bajar', came && up && ran > 3 && glide > 1.6 && off, `llega ${came}, sube ${up}, corre ${ran.toFixed(1)} m, salta ${Number(glide).toFixed(1)} m, baja ${off}`);
    await p.evaluate(() => { const H = window.__huellita; H.mount?.drop(); H.controls.placePlayer(new H.THREE.Vector3(0, 0, 24), new H.THREE.Vector3(0, 0, 0)); H.controls.snapFollow(); });
    await wait(p, 500);
  }

  // Navidad: el pueblito (casas alrededor del jardín), patinar en el lago de hielo y el trineo volador.
  if (await p.evaluate(() => !!window.__huellita.xmas)) {
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(-12, 0, -66), new H.THREE.Vector3(-30, 0, -75)); H.controls.snapFollow(); });
    const houses = await p.waitForFunction(() => window.__huellita.xmas.village?.count > 0, null, { timeout: 15000 * SLOW }).then(() => p.evaluate(() => window.__huellita.xmas.village.count), () => 0);
    check(tag, 'Navidad: el pueblito alrededor del jardín', houses > 0, `${houses} casas`);
  }
  if (await p.evaluate(() => !!window.__huellita.xmas?.village)) {
    // Los renos que pasean doblan las patas al andar (deer.js).
    const deer = await p.evaluate(async () => {
      if (!window.__huellita.xmas.reindeer) return 'verde';
      const d = window.__huellita.xmas.reindeer.find((x) => x.walk);
      if (!d?.rig) return null;
      const seen = new Set();
      for (let i = 0; i < 60 && seen.size < 4; i++) { await new Promise((r) => setTimeout(r, 300)); seen.add(d.rig.legs.map((l) => l.lo.rotation.x.toFixed(3)).join()); }
      return { bones: d.rig.mesh.skeleton.bones.length, poses: seen.size, ok: Number.isFinite(d.rig.g.position.x + d.rig.neck.rotation.x) };
    });
    if (deer !== 'verde') check(tag, 'Navidad: los renos se mueven con huesos', !!deer && deer.bones === 20 && deer.poses > 2 && deer.ok, JSON.stringify(deer));
    // Entrar a una casita, mirar adentro y salir caminando.
    const inside = await p.evaluate(() => { const H = window.__huellita; const h = H.xmas.village.houses.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; if (!h) return false; H.indoors.enter(h); return true; })
      && await p.waitForFunction(() => window.__huellita.indoors.on && !window.__huellita.indoors.busy, null, { timeout: 40000 * SLOW }).then(() => true, () => false);
    if (inside) await p.evaluate(() => document.querySelector('#home-exit').click());
    const outside = inside && await p.waitForFunction(() => !window.__huellita.indoors.on && !window.__huellita.indoors.busy, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: entrar a una casita y salir', inside && outside, `adentro ${inside}, afuera ${outside}`);
  }
  // El resto del año: el mismo mundo, en verde (wilds.js): montañas, lago de agua donde se hace pie y nada de nieve.
  if (await p.evaluate(() => !window.__huellita.xmas?.ride)) {
    const w = await p.evaluate(async () => {
      const H = window.__huellita;
      const lago = H.regions(0, 0, 1500).filter((r) => r.type === 'lago')[0];
      H.controls.placePlayer(new H.THREE.Vector3(lago.x, 0, lago.z), new H.THREE.Vector3(0, 0, 0));
      H.controls.snapFollow();
      await new Promise((r) => setTimeout(r, 2500));
      const m = H.xmas.mountains;
      return { nombre: lago.name, y: +H.controls.player.pos.y.toFixed(2), patina: !!H.controls.skating, montañas: (m.near?.(0, 0, 900) ?? m.count ?? 1) !== 0, mapa: !document.querySelector('#places-item').hidden, trineo: document.querySelector('#call-sleigh').hidden };
    });
    check(tag, 'Verde: el lago es de agua y se hace pie', w.y < -0.2 && !w.patina, JSON.stringify(w));
    check(tag, 'Verde: mapa de viajes, y sin trineo que llamar', w.mapa && w.trineo);
    // Las alas de monarca del jardín: esperan en el círculo de cempasúchil; se vuela, se baja en un claro lejos, desde ahí se
    // vuelve a volar con el botón de arriba y «Volver» trae hasta el círculo. (El vuelo se adelanta a mano.)
    await p.evaluate(() => { const H = window.__huellita; const q = H.xmas.ring.pos; H.controls.placePlayer(new H.THREE.Vector3(q.x, 0, q.z + 0.4), new H.THREE.Vector3(q.x, 0, q.z + 9)); H.controls.snapFollow(); });
    const offered = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'wings', null, { timeout: 40000 * SLOW }).then(() => true, () => false);
    const calm = () => p.waitForFunction(() => !window.__huellita.moves?.on && !window.__huellita.controls.held, null, { timeout: 30000 * SLOW }).catch(() => {});
    const upNow = () => p.waitForFunction(() => window.__huellita.wings?.flying && !window.__huellita.moves?.on, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
    const fly = (btn, far) => p.evaluate(([sel, away]) => {
      const W = window.__huellita.wings;
      const step = (s, inp) => { for (let t = 0; t < s && W.flying; t += 1 / 30) W.update(1 / 30, performance.now() / 1000, inp); };
      step(5, { x: 0, y: 0 });
      for (let i = 0; i < 60 && Math.hypot(W.rig.position.x, W.rig.position.z) < away; i++) step(1, { x: 0, y: 0, boost: true });
      let tries = 0;
      for (; tries < 25 && W.mode === 'fly'; tries++) { document.querySelector(sel).click(); if (W.mode === 'fly') step(2, { x: 0, y: 0 }); }
      let s = 0;
      for (; s < 90 && W.flying; s++) step(1, { x: 0, y: 0 });
      return { modo: W.mode, intentos: tries, segundos: s };
    }, [btn, far]);
    let out1 = null;
    let chip = false;
    let back = null;
    if (offered) {
      await p.evaluate(() => document.querySelector('#act-btn').click());
      if (await upNow()) {
        out1 = await fly('#sh-land', 170);
        await calm();
        chip = await p.waitForFunction(() => !document.querySelector('#call-sleigh').hidden, null, { timeout: 20000 * SLOW }).then(() => true, () => false);
        out1.y = await p.evaluate(() => { const q = window.__huellita.controls.player.pos; return [+Math.hypot(q.x, q.z).toFixed(0), +q.y.toFixed(1)]; });
        if (chip) await p.evaluate(() => document.querySelector('#call-sleigh').click());
        if (chip && await upNow()) {
          back = await fly('#sh-home', 0);
          await calm();
          back.d = await p.evaluate(() => { const H = window.__huellita; return +H.xmas.ring.distance(H.controls.player.pos).toFixed(1); });
        }
      }
    }
    check(tag, 'Verde: volar con alas desde el jardín, bajar lejos y volver', offered && out1?.modo === 'parked' && out1.y[0] > 60 && Math.abs(out1.y[1]) < 1 && chip && back?.modo === 'parked' && back.d < 4, JSON.stringify([offered, out1, chip, back]));
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(0, 0, 30), new H.THREE.Vector3(0, 0, 0)); H.controls.snapFollow(); });
  }
  if (await p.evaluate(() => !!window.__huellita.xmas?.lake)) {
    await p.evaluate(() => { const H = window.__huellita; const l = H.xmas.lake.center; H.controls.placePlayer(new H.THREE.Vector3(l.x, 0, l.z + 4), new H.THREE.Vector3(l.x, 0, l.z - 4)); H.controls.snapFollow(); });
    await p.keyboard.down('w');
    const skating = await p.waitForFunction(() => window.__huellita.controls.skating, null, { timeout: 12000 * SLOW }).then(() => true, () => false);
    await p.keyboard.up('w');
    const spin = skating && await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'skate', null, { timeout: 10000 * SLOW }).then(() => true, () => false);
    if (spin) await p.evaluate(() => document.querySelector('#act-btn').click());
    check(tag, 'Navidad: patinar en el lago y hacer una pirueta', skating && spin);
  }
  if (await p.evaluate(() => !!window.__huellita.xmas?.ride)) {
    await p.evaluate(() => { const H = window.__huellita; const r = H.xmas.ride; const s = r.seatWorld(new H.THREE.Vector3(), 2.0);
      H.controls.placePlayer(new H.THREE.Vector3(s.x, 0, s.z), new H.THREE.Vector3(r.rig.position.x, 0, r.rig.position.z)); H.controls.snapFollow(); });
    const board = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'sleigh', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    if (board) await p.evaluate(() => document.querySelector('#act-btn').click());
    const flying = board && await p.waitForFunction(() => window.__huellita.xmas.ride.mode === 'fly', null, { timeout: 60000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: subir al trineo y despegar', flying, await p.evaluate(() => window.__huellita.xmas.ride.mode));
    // En el celular se maneja con el dedo (la palanca tiene que andar aunque la cámara esté fija: el 21/12 no andaba).
    if (flying && touch) {
      const yaw0 = await p.evaluate(() => window.__huellita.xmas.ride.yaw);
      const vp = p.viewportSize();
      await touchDrag(ctx, p, vp.width * 0.5, vp.height * 0.6, 70, 0, 3000);
      let yaw1 = await p.evaluate(() => window.__huellita.xmas.ride.yaw);
      // (Si justo el emulador se quedó sin dibujar mientras duró el gesto, se prueba una vez más, más largo.)
      if (Math.abs(yaw1 - yaw0) < 0.01) { await touchDrag(ctx, p, vp.width * 0.5, vp.height * 0.6, 70, 0, 9000); yaw1 = await p.evaluate(() => window.__huellita.xmas.ride.yaw); }
      check(tag, 'Navidad: manejar el trineo con el dedo', Math.abs(yaw1 - yaw0) > 0.3, `giro ${(yaw1 - yaw0).toFixed(2)} rad`);
    }
    // Acrobacias: la vuelta al mundo (botón 🔄) y la pirueta (botón 🌀), en cuanto se pueda.
    if (flying) {
      await p.waitForFunction(() => window.__huellita.xmas.ride.canTrick, null, { timeout: 20000 * SLOW }).catch(() => {});
      await p.evaluate(() => document.querySelector('#sh-loop')?.click());
      const looped = await p.evaluate(() => window.__huellita.xmas.ride.mode === 'loop');
      const back = looped && await p.waitForFunction(() => window.__huellita.xmas.ride.canTrick, null, { timeout: 60000 * SLOW }).then(() => true, () => false);
      await p.evaluate(() => document.querySelector('#sh-roll')?.click());
      const rolled = back && await p.evaluate(() => window.__huellita.xmas.ride.tricking);
      check(tag, 'Navidad: vuelta al mundo y pirueta en el trineo', looped && back && rolled, `${await p.evaluate(() => window.__huellita.xmas.ride.tricks)} acrobacias`);
      // Turbo: mientras está apretado, el trineo acelera (en el celular no hay Shift).
      await p.waitForFunction(() => window.__huellita.xmas.ride.canTrick, null, { timeout: 30000 * SLOW }).catch(() => {});
      await p.evaluate(() => document.querySelector('#sh-turbo')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })));
      const fast = await p.waitForFunction(() => window.__huellita.xmas.ride.speed > 20, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
      await p.evaluate(() => document.querySelector('#sh-turbo')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })));
      check(tag, 'Navidad: turbo del trineo', fast, `${await p.evaluate(() => window.__huellita.xmas.ride.speed.toFixed(1))} m/s`);
    }
    {
      // Montañas de verdad (ancladas al mundo, no siguen a la cámara): hay, y donde hay una el terreno sube.
      const mt = await p.evaluate(() => {
        const m = window.__huellita.xmas?.mountains;
        if (!m) return null;
        const it = m.near(0, 0, 600).find((x) => x.kind === 0);
        return { n: m.count, top: it ? Math.round(m.heightAt(it.x, it.z)) : -1, H: it ? Math.round(it.H) : 0, home: m.heightAt(0, 30) < 0 };
      });
      check(tag, 'Navidad: montañas alcanzables', !!mt && mt.n > 20 && mt.top > mt.H * 0.6 && mt.home, JSON.stringify(mt));
    }
    // El mundo infinito: llegar a un lago lejano (cartel con su nombre), aterrizar ahí, caminar y que quede en el mapa.
    if (flying) {
      await p.waitForFunction(() => window.__huellita.xmas.ride.canTrick, null, { timeout: 30000 * SLOW }).catch(() => {});
      const lake = await p.evaluate(() => { const H = window.__huellita; const L = H.regions(0, 0, 3000).find((q) => q.type === 'lago'); const R = H.xmas.ride.rig;
        R.position.set(L.x, 9, L.z - 60); R.rotation.y = 0; return L.name; });
      const found = await p.waitForFunction((n) => (localStorage.getItem('huellita.lugares') || '').includes(n), lake, { timeout: 30000 * SLOW }).then(() => true, () => false);
      check(tag, 'Viaje: descubrir un lugar lejano', found, lake);
      const can = await p.waitForFunction(() => !document.querySelector('#sh-land').hidden, null, { timeout: 30000 * SLOW }).then(() => true, () => false);
      if (can) await p.evaluate(() => document.querySelector('#sh-land').click());
      const down = can && await p.waitForFunction(() => !window.__huellita.sleighing, null, { timeout: 90000 * SLOW }).then(() => true, () => false);
      let far = 0;
      if (down) {
        await p.waitForFunction(() => !window.__huellita.moves.on && !window.__huellita.controls.held, null, { timeout: 30000 * SLOW }).catch(() => {}); // baja del trineo caminando
        await wait(p, 600);
        const a0 = await p.evaluate(() => { const q = window.__huellita.controls.player.pos; return [q.x, q.z]; });
        await p.keyboard.down('w');
        await wait(p, 2200);
        await p.keyboard.up('w');
        far = await p.evaluate(([x, z]) => { const q = window.__huellita.controls.player.pos; return Math.hypot(q.x - x, q.z - z); }, a0);
      }
      check(tag, 'Viaje: bajar lejos y caminar', down && far > 0.6, `${far.toFixed(2)} m`);
      await p.evaluate(() => { document.querySelector('#hub-btn').click(); document.querySelector('#places-item').click(); });
      await wait(p, 500);
      check(tag, 'Viaje: mapa de mis viajes', await p.evaluate((n) => document.querySelector('#places').open && document.querySelector('#places-list').innerText.includes(n), lake));
      await p.evaluate(() => document.querySelector('#places').close());
      // Tu mascota hecha de estrellas aparece al lado y se despide sola.
      const pet = await p.evaluate(() => { const H = window.__huellita; const W = H.xmas.wonders; const R = H.xmas.ride; W.starPet.prepare({ id: 'luca', name: 'Luca', species: 'perro' }); W.starPet.start(R);
        W.starPet.update(0.1, R); const on = W.starPet.on; for (let k = 0; k < 400; k++) W.starPet.update(0.1, R); return on && !W.starPet.on; });
      check(tag, 'Viaje: la mascota de estrellas aparece y se va', pet);
      // Se vuelve a subir donde quedó el trineo.
      if (down) await p.evaluate(() => window.__huellita.boardSleigh());
      const again = down && await p.waitForFunction(() => window.__huellita.xmas.ride.mode === 'fly', null, { timeout: 60000 * SLOW }).then(() => true, () => false);
      check(tag, 'Viaje: volver a subir lejos del jardín', again);
    }
    if (board) {
      // Estrellarse: el trineo se rompe, te apagás un ratito, tu mascota te trae de vuelta y se puede volar de nuevo.
      const crashed = flying && await p.evaluate(() => { const r = window.__huellita.xmas.ride; if (r.mode !== 'fly') return false; r.rig.position.set(-150, 10, 150); r.crashNow('nieve'); return r.mode === 'crash'; });
      const saved = crashed && await p.waitForFunction(() => !window.__huellita.sleighing && window.__huellita.xmas.ride.mode === 'parked' && !document.body.classList.contains('crashed'), null, { timeout: 90000 * SLOW }).then(() => true, () => false);
      check(tag, 'Choque: tu mascota te trae de vuelta', saved, await p.evaluate(() => window.__huellita.xmas.ride.mode));
      if (saved) {
        await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(150, 0, 150), new H.THREE.Vector3(100, 0, 200)); H.controls.snapFollow(); });
        const offer = await p.waitForFunction(() => !document.querySelector('#call-sleigh').hidden, null, { timeout: 15000 * SLOW }).then(() => true, () => false);
        if (offer) await p.evaluate(() => document.querySelector('#call-sleigh').click());
        const near = offer && await p.waitForFunction(() => { const H = window.__huellita; return H.xmas.ride.mode === 'parked' && H.xmas.ride.boardDistance(H.controls.player.pos) < 30; }, null, { timeout: 90000 * SLOW }).then(() => true, () => false);
        check(tag, 'Viaje: llamar al trineo desde lejos', near, await p.evaluate(() => { const H = window.__huellita; return `${H.xmas.ride.mode}, a ${H.xmas.ride.boardDistance(H.controls.player.pos).toFixed(1)} m`; }));
        await p.evaluate(() => window.__huellita.boardSleigh());
        await p.waitForFunction(() => window.__huellita.xmas.ride.mode === 'fly', null, { timeout: 60000 * SLOW }).catch(() => {});
      }
      await p.evaluate(() => document.querySelector('#sh-home')?.click());
      // Son unos 30 s de vuelo: sin GPU y en pantalla grande, a un cuadro por segundo no llega nunca. Mientras tanto no se dibuja.
      await p.evaluate(() => { const r = window.__huellita.renderer; window.__drawHome = r.render; r.render = () => {}; });
      const landed = await p.waitForFunction(() => !window.__huellita.sleighing, null, { timeout: 150000 * SLOW }).then(() => true, () => false);
      await p.evaluate(() => { window.__huellita.renderer.render = window.__drawHome; });
      check(tag, 'Navidad: volver con el trineo y bajarse', landed, await p.evaluate(() => { const H = window.__huellita; return `${H.xmas.ride.mode}, a ${Math.hypot(H.xmas.ride.rig.position.x, H.xmas.ride.rig.position.z).toFixed(0)} m del jardín`; }));
      if (landed) {
        // Al bajarse se tiene que poder caminar (antes podía quedar mirando al trineo o adentro de un reno, trabado).
        await p.waitForFunction(() => !window.__huellita.moves.on && !window.__huellita.controls.held, null, { timeout: 30000 * SLOW }).catch(() => {}); // baja del trineo caminando
        await wait(p, 600);
        const pos0 = await p.evaluate(() => { const q = window.__huellita.controls.player.pos; return [q.x, q.z]; });
        await p.keyboard.down('w');
        await wait(p, 2200);
        await p.keyboard.up('w');
        const walked = await p.evaluate(([x, z]) => { const q = window.__huellita.controls.player.pos; return Math.hypot(q.x - x, q.z - z); }, pos0);
        check(tag, 'Navidad: caminar después de bajarse del trineo', walked > 0.6, `${walked.toFixed(2)} m`);
      }
    }
  }

  // Guía, frasco, farolillo, consuelo, "Así te ven los demás".
  await hub(p, tag, '[data-guide]', 'La sexta etapa');
  await wait(p, 800);
  const g = await isOpen(p, '#guide');
  await p.evaluate(() => document.querySelector('#guide-next')?.click());
  check(tag, 'guía', g);
  await closeTop(p);
  await hub(p, tag, '[data-jar]', 'Frasco');
  await wait(p, 800);
  await p.fill('#jar-form input[name="text"]', 'esperarme en la puerta');
  await p.evaluate(() => document.querySelector('#jar-form').requestSubmit());
  check(tag, 'frasco de gracias', await toastIs(p, /frasco/), await toastText(p));
  await closeTop(p);
  await hub(p, tag, '[data-then="farolillo"]', 'Farolillo');
  await wait(p, 700);
  await p.fill('#farolillo-form textarea', 'Te extraño');
  await p.evaluate(() => document.querySelector('#farolillo-form').requestSubmit());
  await wait(p, 1500);
  check(tag, 'farolillo', await toastIs(p, /farolillo|camino/), await toastText(p));
  await closeTop(p);
  await hub(p, tag, '[data-then="comfort"]', 'Consuelo');
  await wait(p, 700);
  await p.fill('#comfort-form textarea', 'No estás solo.');
  await p.evaluate(() => document.querySelector('#comfort-form').requestSubmit());
  await wait(p, 1500);
  check(tag, 'consuelo', await toastIs(p, /gracias/), await toastText(p));
  await closeTop(p);
  await hub(p, tag, '#me-chip', 'Así te ven los demás');
  await wait(p, 700);
  await p.fill('#me-name-input', 'Valentina');
  await p.evaluate(() => document.querySelector('input[name="me-outfit"][value="2"]')?.click());
  await wait(p, 300);
  check(tag, '"Así te ven los demás": nombre y ropa', (await isOpen(p, '#me-dialog')) && (await text(p, '#me-name')) === 'Valentina' && (await p.evaluate(() => Math.floor(Number(localStorage.getItem('huellita.hue')) / 360) === 2)));
  await closeTop(p);
  await hub(p, tag, '[data-then="photo"]', 'Foto');
  await p.waitForFunction(() => document.querySelector('#photo-dialog')?.open, null, { timeout: 25000 * SLOW }).catch(() => {});
  // La polaroid ya viene preparada como JPEG (blob:) para guardarla o compartirla sin demora.
  await p.waitForFunction(() => document.querySelector('#polaroid-preview')?.naturalWidth > 0, null, { timeout: 15000 * SLOW }).catch(() => {});
  check(tag, 'modo foto (polaroid)', (await isOpen(p, '#photo-dialog')) && (await p.evaluate(() => {
    const img = document.querySelector('#polaroid-preview');
    return /^(blob:|data:image\/jpeg)/.test(img?.getAttribute('src') || '') && img.naturalWidth > 0;
  })));
  await closeTop(p);

  // Pisos: el ascensor (caminás hasta la puerta, entrás, la botonera; al cerrarla salís caminando).
  await hub(p, tag, '[data-then="floors"]', 'Pisos');
  await p.waitForFunction(() => document.querySelector('#floors').open, null, { timeout: 40000 }).catch(() => {});
  check(tag, 'ascensor: entrar y botonera', await isOpen(p, '#floors') && (await p.locator('#floor-list button').count()) === 99);
  // La lista se desliza de verdad (con el dedo o la rueda), se ve el piso donde estás y el botón se toca donde se ve.
  await wait(p, 600);
  const at = (n) => p.evaluate((q) => {
    const r = [...document.querySelectorAll('#floor-list button')].find((x) => x.querySelector('b').textContent === q).getBoundingClientRect();
    const e = document.elementFromPoint(r.left + 30, r.top + r.height / 2);
    return { x: r.left + 30, y: r.top + r.height / 2, seen: e?.closest('#floor-list button')?.querySelector('b').textContent === q };
  }, n);
  const f1 = await at('1');
  const f3a = await at('3');
  // El dedo se apoya donde caiga (en el celular, sobre el botón grande de arriba): igual se tiene que deslizar.
  if (touch) { const g = await p.evaluate(() => { const r = document.querySelector('#floor-top').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await touchDrag(ctx, p, g[0], Math.max(g[1], p.viewportSize().height * 0.5), 0, Math.min(70, p.viewportSize().height * 0.11), 60); }
  else { await p.mouse.move(f1.x, f1.y); await p.mouse.wheel(0, -90); }
  await wait(p, 900);
  for (let i = 0; i < 12 * SLOW && (await at('3')).y <= f3a.y + 25; i++) await wait(p, 500); // (con la máquina cargada, la rueda llega tarde)
  const f3 = await at('3');
  check(tag, 'ascensor: la lista de pisos se desliza', f1.seen && f3.seen && f3.y > f3a.y + 25, JSON.stringify([f1, f3a, f3]));
  if (touch) await p.touchscreen.tap(f3.x, f3.y); else await p.mouse.click(f3.x, f3.y);
  await p.waitForFunction(() => !document.body.classList.contains('riding'), null, { timeout: 60000 }).catch(() => {});
  check(tag, 'ascensor: viajar al piso 3 y salir', (await text(p, '.floor-num')) === '3' && (await p.evaluate(() => !document.body.classList.contains('riding') && window.__huellita.controls.mode === 'follow')));
  await hub(p, tag, '[data-then="floors"]', 'Pisos');
  await p.waitForFunction(() => document.querySelector('#floors').open, null, { timeout: 40000 }).catch(() => {});
  await closeTop(p);
  await p.waitForFunction(() => !document.body.classList.contains('riding'), null, { timeout: 30000 }).catch(() => {});
  check(tag, 'ascensor: cerrar la botonera y salir caminando', await p.evaluate(() => !document.body.classList.contains('riding')));
  await p.evaluate(() => window.__huellita.goFloor(5));
  await wait(p, 2500);
  check(tag, 'ir a otro piso (directo) con 2 ascensores y espíritus', (await text(p, '.floor-num')) === '6' && (await p.evaluate(() => window.__huellita.elevator.lifts.length === 2 && window.__huellita.spirits.pack.length >= 6)));
  // El libro del piso 99: el botón de acción ofrece leerlo, se abre y se pasa de página.
  await p.evaluate(() => { const H = window.__huellita; H.goFloor(98); H.controls.placePlayer(new H.THREE.Vector3(0.3, 0, -3.2), new H.THREE.Vector3(0, 0, -5.8)); H.controls.snapFollow(); });
  const bookAct = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'book', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  if (bookAct) await p.evaluate(() => document.querySelector('#act-btn').click());
  await wait(p, 1200);
  const page1 = await text(p, '#tome-count');
  await p.evaluate(() => document.querySelector('#tome-next').click());
  await wait(p, 1500);
  check(tag, 'piso 99: leer el libro de la sexta etapa', bookAct && (await isOpen(p, '#tome')) && page1.startsWith('1 de') && (await text(p, '#tome-count')).startsWith('2 de'), `${page1} → ${await text(p, '#tome-count')}`);
  await closeTop(p);
  // Las alas de monarca: en la terraza se ofrecen, se vuela, se juntan enjambres y se vuelve al mismo lugar.
  await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(-2, 0, 36), new H.THREE.Vector3(-2, 0, 60)); H.controls.snapFollow(); });
  const wingAct = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'wings', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
  if (wingAct) await p.evaluate(() => document.querySelector('#act-btn').click());
  // Toma carrera antes de levantar vuelo.
  await p.waitForFunction(() => window.__huellita.wings?.flying && !window.__huellita.moves?.on, null, { timeout: 25000 * SLOW }).catch(() => {});
  // (El vuelo se adelanta a mano: con el emulador serían minutos.)
  const wing = await p.evaluate(() => {
    const W = window.__huellita.wings; if (!W?.flying) return null;
    const step = (s, inp) => { for (let t = 0; t < s; t += 1 / 30) W.update(1 / 30, performance.now() / 1000, inp); };
    step(6, { x: 0, y: 0 });
    const r = { mode: W.mode, y: W.altitude, got: W.stars.got, hud: !document.querySelector('#sleigh-hud').hidden };
    const v0 = W.speed; step(1, { x: 0, y: 1 }); r.dive = W.speed > v0;
    document.querySelector('#sh-home').click();
    for (let i = 0; i < 90 && W.flying; i++) step(1, { x: 0, y: 0 });
    r.end = W.mode; r.free = !document.body.classList.contains('sleighing');
    return r;
  });
  await p.waitForFunction(() => !window.__huellita.moves?.on && !window.__huellita.controls.held, null, { timeout: 25000 * SLOW }).catch(() => {});
  check(tag, 'piso 99: volar con las alas de monarca y volver', wingAct && !!wing && wing.mode === 'fly' && wing.y > 6 && wing.hud && wing.dive && wing.end === 'parked' && wing.free, JSON.stringify(wing));
  // Navidad: el trineo del piso 99 (valle infinito). Se ofrece al lado y el valle está nevado.
  if (await p.evaluate(() => !!window.__huellita.xmas?.rideUp)) {
    await p.evaluate(() => { const H = window.__huellita; const r = H.xmas.rideUp; const s = r.seatWorld(new H.THREE.Vector3(), 2.0);
      H.controls.placePlayer(new H.THREE.Vector3(s.x, 0, s.z), new H.THREE.Vector3(r.rig.position.x, 0, r.rig.position.z)); H.controls.snapFollow(); });
    const upAct = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'sleigh', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
    check(tag, 'Navidad: el trineo del piso 99 se ofrece', upAct && await p.evaluate(() => window.__huellita.xmas.rideUp.root.visible));
    // Los pingüinos del piso 99: pasean, y al acercarte el botón ofrece saludarlos (y el saludo los hace aletear).
    const pg0 = await p.evaluate(() => { const H = window.__huellita; const ps = H.xmas.penguins; if (!ps) return null;
      const b = ps.birds[0]; const pos = [b.x, b.z]; H.controls.placePlayer(new H.THREE.Vector3(b.x + 1.6, 0, b.z + 1.2), new H.THREE.Vector3(b.x, 0, b.z)); H.controls.snapFollow(); return pos; });
    if (pg0) {
      const pgAct = await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'penguin', null, { timeout: 15000 * SLOW }).then(() => true, () => false);
      if (pgAct) await p.evaluate(() => document.querySelector('#act-btn').click());
      await wait(p, 600);
      const pg = await p.evaluate(() => { const ps = window.__huellita.xmas.penguins; return { active: ps.active, n: ps.birds.length, greet: ps.states().includes('greet') }; });
      check(tag, 'Navidad: pingüinos del piso 99 (saludar)', pgAct && pg.active && pg.n >= 9 && pg.greet, JSON.stringify(pg));
    }
    // Bajar arriba de una meseta: se camina, el borde frena, el lago helado se patina y se vuelve al salón. (Sin dibujar.)
    const sky = await p.evaluate(async (slow) => {
      const H = window.__huellita; const R = H.xmas.rideUp; const draw = H.renderer.render; H.renderer.render = () => {};
      const until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms * slow) await new Promise((r) => setTimeout(r, 150)); return !!f(); };
      const out = {};
      try {
        H.boardSleigh();
        out.fly = await until(() => R.mode === 'fly', 45000);
        R.rig.position.set(0, 40, 110); R.rig.rotation.y = 0;
        out.offer = await until(() => R.landing && !document.querySelector('#sh-land').hidden, 15000);
        document.querySelector('#sh-land').click();
        out.down = await until(() => R.mode === 'parked' && !H.sleighing && !H.moves.on && !H.controls.held, 60000);
        const q = H.controls.player.pos; const c = H.world.colliders; const it = c.skyAt(q.x, q.z);
        out.high = !!it && q.y > 3; out.edge = !!it && !c.skyOk(it.x + it.r * 1.05, it.z);
        document.querySelector('#return-hall').click();
        out.back = await until(() => Math.hypot(q.x, q.z) < 12 && q.y < 1 && R.mode === 'parked', 20000);
      } finally { H.renderer.render = draw; }
      return out;
    }, SLOW);
    check(tag, 'Piso 99: bajar en una meseta y volver al salón', sky.fly && sky.offer && sky.down && sky.high && sky.edge && sky.back, JSON.stringify(sky));
  } else {
    // El resto del año se baja en las mesetas con las alas. (Sin dibujar.)
    await p.evaluate(() => { const H = window.__huellita; H.controls.placePlayer(new H.THREE.Vector3(-2, 0, 36), new H.THREE.Vector3(-2, 0, 60)); H.controls.snapFollow(); });
    await p.waitForFunction(() => document.querySelector('#act-btn')?.dataset.kind === 'wings', null, { timeout: 20000 * SLOW }).catch(() => {});
    const sky = await p.evaluate(async (slow) => {
      const H = window.__huellita; const W = H.wings; const draw = H.renderer.render; H.renderer.render = () => {};
      const until = async (f, ms) => { const t = performance.now(); while (!f() && performance.now() - t < ms * slow) await new Promise((r) => setTimeout(r, 150)); return !!f(); };
      const out = {};
      try {
        document.querySelector('#act-btn').click();
        out.fly = await until(() => W.flying && !H.moves.on, 45000);
        W.rig.position.set(0, 40, 110);
        out.offer = await until(() => !document.querySelector('#sh-land').hidden, 15000);
        document.querySelector('#sh-land').click();
        out.down = await until(() => W.mode === 'parked' && !H.sleighing && !H.moves.on && !H.controls.held, 60000);
        const q = H.controls.player.pos; const it = H.world.colliders.skyAt(q.x, q.z);
        out.high = !!it && q.y > 3;
        document.querySelector('#return-hall').click();
        out.back = await until(() => Math.hypot(q.x, q.z) < 12 && q.y < 1, 20000);
      } finally { H.renderer.render = draw; }
      return out;
    }, SLOW);
    check(tag, 'Piso 99: bajar en una meseta con las alas y volver al salón', sky.fly && sky.offer && sky.down && sky.high && sky.back, JSON.stringify(sky));
  }
  await p.evaluate(() => window.__huellita.goFloor(0));
  await wait(p, 2500);
  await hub(p, tag, '[data-list="all"]', 'Huellitas');
  await wait(p, 600);
  await p.fill('#list-search', 'Niev');
  await wait(p, 300);
  await p.evaluate(() => document.querySelector('#list-grid > *')?.click());
  await wait(p, 6000);
  await p.evaluate(() => document.querySelector('#s-delete').click());
  await wait(p, 2500);
  check(tag, 'quitar la huellita', await toastIs(p, /quitada/), await toastText(p));
  check(tag, 'sin errores de JavaScript', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

async function demo(b) {
  const tag = 'demo';
  const { ctx, p, errs } = await context(b, 'iPhone 13', { demo: true });
  await enter(p);
  check(tag, 'aviso de modo demo', await p.evaluate(() => /demo/i.test(document.querySelector('#menu-foot').textContent)));
  await hub(p, tag, '[data-featured]', 'Luca');
  await wait(p, 6000);
  await p.evaluate(() => document.querySelector('#s-candle').click());
  await wait(p, 1500);
  check(tag, 'vela en modo demo', (await text(p, '#s-candles')) === '1');
  check(tag, 'sin errores de JavaScript', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close();
}

async function noGL() {
  const tag = 'sin WebGL';
  const b = await chromium.launch({ ...CHROME, args: ['--disable-webgl', '--disable-webgl2'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => localStorage.setItem('huellita.welcomed', '1'));
  const p = await ctx.newPage();
  await p.goto(URL0, { waitUntil: 'load' });
  await wait(p, 3000);
  await p.evaluate(() => document.querySelector('#enter')?.click());
  await wait(p, 2000);
  check(tag, 'aviso sin 3D', await visible(p, '#nogl'));
  await p.evaluate(() => document.querySelector('#nogl [data-list]').click());
  await wait(p, 800);
  await p.evaluate(() => document.querySelector('#list-grid > *')?.click());
  await wait(p, 1500);
  check(tag, 'abrir una ficha por encima', (await visible(p, '#sheet')) && (await text(p, '#s-name')).length > 0);
  await b.close();
}

// La segunda visita sale del dispositivo (src/sw.js), y sin internet la página abre igual y ofrece reintentar.
async function guardado(b) {
  const tag = 'guardado';
  const { ctx, p } = await context(b, 'iPhone 13', {});
  await p.goto(URL0, { waitUntil: 'commit' });
  const ready = () => p.waitForSelector('#enter:not([disabled])', { timeout: 60000 * SLOW });
  await ready();
  await p.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 60000 }).catch(() => {});
  await wait(p, 3000);
  const kept = await p.evaluate(async () => {
    const all = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) all.push(new URL(r.url).pathname);
    return all;
  });
  check(tag, 'el programa queda en el dispositivo', kept.includes('/') && kept.some((f) => /\/index-.*\.js$/.test(f)), String(kept.length));
  check(tag, 'las huellitas no se guardan ahí', !kept.some((f) => f.startsWith('/api/')));
  await p.goto(URL0, { waitUntil: 'commit' });
  await ready();
  const again = await p.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\/assets\//.test(r.name)).reduce((a, r) => a + r.transferSize, 0));
  check(tag, 'la segunda visita no baja el programa', again < 20000, `${again} bytes`);
  await ctx.setOffline(true);
  await p.goto(URL0, { waitUntil: 'commit' }).catch(() => {});
  await p.waitForSelector('#connection-error:not([hidden])', { timeout: 60000 }).catch(() => {});
  check(tag, 'sin internet abre y ofrece reintentar', await visible(p, '#connection-error').catch(() => false));
  await ctx.close();
}

const b = await chromium.launch({ ...CHROME, args: GL });
if (ONLY.includes('celular')) await full(b, 'celular', 'iPhone 13');
if (ONLY.includes('se')) await full(b, 'iPhone SE', 'iPhone SE');
if (ONLY.includes('acostado')) await full(b, 'acostado', 'iPhone 13 landscape');
if (ONLY.includes('compu')) await full(b, 'compu', 'compu');
if (ONLY.includes('ultra')) await full(b, 'ultra', 'ultra'); // no va en la lista de siempre: es lento, se pide a mano
if (ONLY.includes('demo')) await demo(b);
if (ONLY.includes('guardado')) await guardado(b);
await b.close();
if (ONLY.includes('sinwebgl')) await noGL();
console.log(`\n${total - fails}/${total} bien${fails ? ` · ${fails} con problemas` : ''}`);
process.exit(fails ? 1 : 0);
