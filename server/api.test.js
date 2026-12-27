import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { createApp } from './index.js';
import { parseDataUrl, validateMemorial } from './core.js';
import { createMemoryKv } from './kv/memory.js';
import { createStore } from './store.js';
import { FEATURED, RETIRED } from './seed.js';
import { demoRecords } from '../src/migrate.js';

// JPG de 1x1.
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
// PNG de 1x1.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// Servidor falso con la misma API REST que Upstash, respaldado por el emulador.
function fakeUpstash() {
  const kv = createMemoryKv();
  return createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer secreto') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Unauthorized' }));
      }
      const parsed = JSON.parse(body);
      const out = req.url === '/pipeline'
        ? parsed.map((c) => { try { return { result: kv.exec(c) }; } catch (e) { return { error: e.message }; } })
        : (() => { try { return { result: kv.exec(parsed) }; } catch (e) { return { error: e.message }; } })();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    });
  });
}

const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));

// La misma batería de pruebas corre contra el servidor local y contra la función de Vercel.
const targets = {};
let local, upstash;

before(async () => {
  ({ server: local } = createApp({ kv: createMemoryKv() }));
  const localBase = await listen(local);
  targets.local = (p, init) => fetch(localBase + p, init);

  upstash = fakeUpstash();
  const upBase = await listen(upstash);
  process.env.KV_REST_API_URL = upBase;
  process.env.KV_REST_API_TOKEN = 'secreto';
  const fn = await import('../api/handler.js');
  // Simula el rewrite de vercel.json: /api/:path* -> /api/handler?path=:path*
  targets.vercel = (p, init = {}) => {
    const u = new URL(p, 'https://huellita.test');
    // Simula el rewrite /h/:id -> /api/handler?page=:id
    const page = u.pathname.match(/^\/h\/([\w-]+)$/);
    if (page) {
      const q = new URLSearchParams(u.search);
      q.set('page', page[1]);
      const m = init.method || 'GET';
      return fn[m](new Request(`https://huellita.test/api/handler?${q}`, { method: m }));
    }
    const rewritten = new URL(`https://huellita.test/api/handler?path=${encodeURIComponent(u.pathname.replace(/^\/api\//, ''))}`);
    const method = init.method || 'GET';
    return fn[method](new Request(rewritten, { ...init, method }));
  };
});

after(() => {
  local.close();
  upstash.close();
});

for (const name of ['local', 'vercel']) {
  const call = (p, init) => targets[name](p, init);

  test(`${name}: recordatorios: clave, alta, buzón vacío y baja`, async () => {
    const json = async (p, body) => { const r = await call(p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined); return { status: r.status, body: await r.json() }; };
    const endpoint = `https://fcm.googleapis.com/fcm/send/prueba-${name}`;
    assert.equal(Buffer.from((await json('/api/push')).body.key, 'base64url').length, 65);
    assert.deepEqual((await json('/api/push', { endpoint, pets: ['luca', '<malo>'], candles: false })).body, { on: true, pets: ['luca'], candles: false });
    assert.deepEqual((await json('/api/push/inbox', { endpoint })).body, { list: [] });
    assert.deepEqual((await json('/api/push', { endpoint, pets: [] })).body, { on: false, pets: [] });
    assert.equal((await json('/api/push', { endpoint: 'https://ejemplo.com/robar', pets: ['luca'] })).status, 400);
  });
  const post = (p, body, headers = {}) =>
    call(p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

  test(`[${name}] salud y Luca destacado en el atril`, async () => {
    assert.equal((await (await call('/api/health')).json()).ok, true);
    const j = await (await call('/api/memorials')).json();
    const luca = j.memorials.find((m) => m.id === 'luca');
    assert.ok(luca, 'Luca tiene que estar');
    assert.equal(luca.slot, 82);
    assert.equal(luca.featured, true);
    // Fausto, su compañero: su huellita está al lado y cada una lleva a la otra.
    const fausto = j.memorials.find((m) => m.id === 'fausto');
    assert.ok(fausto?.featured, 'Fausto tiene su huellita');
    assert.equal(fausto.slot, 77);
    assert.deepEqual([luca.pal, fausto.pal], ['fausto', 'luca']);
    assert.deepEqual([fausto.birthYear, fausto.passedYear, fausto.passedDay, fausto.age], [2012, 2026, '12-26', '14 años y medio']);
    assert.equal((await call('/api/memorials/fausto')).status, 200);
    for (const { id } of RETIRED) {
      assert.ok(!j.memorials.some((m) => m.id === id), `${id} no es una huellita`);
      assert.equal((await call(`/api/memorials/${id}`)).status, 404);
    }
    assert.ok(j.memorials.every((m) => !('tokenHash' in m)));
  });

  test(`[${name}] crear, vela, flor, libro, foto y borrar`, async () => {
    let r = await post('/api/memorials', { name: '  Bella ', species: 'gato', photo: PNG, birthday: '05-04', visitor: 'Brisa Suave' });
    assert.equal(r.status, 201);
    const { memorial, editToken } = await r.json();
    assert.equal(memorial.name, 'Bella');
    assert.equal(memorial.slot, 0);
    assert.equal(memorial.candles, 1);
    const photo = await call(memorial.photo);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get('content-type'), 'image/png');

    r = await post(`/api/memorials/${memorial.id}/candle`, { sid: 's1', visitor: 'Brisa' });
    assert.equal((await r.json()).memorial.candles, 2);
    const again = await (await post(`/api/memorials/${memorial.id}/candle`, { sid: 's1' })).json();
    assert.equal(again.already, true);
    assert.equal(again.memorial.candles, 2);

    r = await post(`/api/memorials/${memorial.id}/flower`, {});
    assert.equal((await r.json()).memorial.flowers, 1);

    r = await post(`/api/memorials/${memorial.id}/guestbook`, { name: 'Ana', text: 'Te queremos' });
    assert.equal(r.status, 201);
    const full = await (await call(`/api/memorials/${memorial.id}`)).json();
    assert.equal(full.guestbook[0].text, 'Te queremos');
    assert.equal(full.guestbookCount, 1);

    // Un lugar ya ocupado no se pisa.
    r = await post('/api/memorials', { name: 'Otro', species: 'perro', slot: 0 });
    assert.equal((await r.json()).memorial.slot, 1);

    // Las novedades llegan con el latido (POST /api/now con `since`).
    const act = await (await post('/api/now', { sid: 'actividad', since: 0 })).json();
    assert.deepEqual(act.events.map((e) => e.type).slice(0, 4), ['created', 'candle', 'flower', 'guestbook']);
    const later = await (await post('/api/now', { sid: 'actividad', since: act.seq })).json();
    assert.equal(later.events.length, 0);

    r = await call(`/api/memorials/${memorial.id}`, { method: 'DELETE', headers: { 'X-Edit-Token': 'nope' } });
    assert.equal(r.status, 403);
    r = await call(`/api/memorials/${memorial.id}`, { method: 'DELETE', headers: { 'X-Edit-Token': editToken } });
    assert.equal(r.status, 200);
    assert.equal((await call(`/api/memorials/${memorial.id}`)).status, 404);
    assert.equal((await call('/api/memorials/luca', { method: 'DELETE', headers: { 'X-Edit-Token': 'x' } })).status, 403);
  });

  test(`[${name}] vela y libro para Luca`, async () => {
    const r = await (await post('/api/memorials/luca/candle', { sid: 'z', visitor: 'Nube' })).json();
    assert.equal(r.memorial.name, 'Luca');
    assert.ok(r.memorial.candles >= 1);
  });

  test(`[${name}] presencia: los demás visitantes con su posición y gestos`, async () => {
    await post('/api/now', { sid: 'a', visitor: 'Nube Clara', x: 1.234, z: 5, ry: 0.5, hue: 200, say: 'Estoy con vos' });
    const j = await (await post('/api/now', { sid: 'b', visitor: 'Luz', x: 0, z: 20, emote: '🤍' })).json();
    assert.ok(j.here >= 2);
    const a = j.others.find((o) => o.name === 'Nube Clara');
    assert.equal(a.x, 1.23);
    assert.equal(a.say, 'Estoy con vos');
    assert.ok(!j.others.some((o) => o.name === 'Luz'), 'no me devuelve a mí');
    // Las frases libres no se aceptan: sólo las del catálogo.
    const k = await (await post('/api/now', { sid: 'c', visitor: 'X', say: 'cualquier cosa' })).json();
    assert.equal(k.others.find((o) => o.name === 'Luz').emote, '🤍');
    const again = await (await post('/api/now', { sid: 'b', visitor: 'Luz' })).json();
    assert.equal(again.others.find((o) => o.name === 'X').say, null);
    assert.equal(again.events, undefined, 'sin `since` no trae eventos');
    // La bola de nieve viaja como un gesto; uno que no está en el catálogo, no.
    await post('/api/now', { sid: 'b', visitor: 'Luz', emote: '❄️' });
    assert.equal((await (await post('/api/now', { sid: 'a', visitor: 'X' })).json()).others.find((o) => o.name === 'Luz').emote, '❄️');
    for (const move of ['💃', '🤝', '🧘', '🌠', '💋']) {
      await post('/api/now', { sid: 'b', visitor: 'Luz', emote: move });
      assert.equal((await (await post('/api/now', { sid: 'a', visitor: 'X' })).json()).others.find((o) => o.name === 'Luz').emote, move);
    }
    await post('/api/now', { sid: 'b', visitor: 'Luz', emote: '💣' });
    assert.equal((await (await post('/api/now', { sid: 'a', visitor: 'X' })).json()).others.find((o) => o.name === 'Luz').emote, null);
    // Con `since`, el mismo latido trae las novedades (un solo pedido periódico).
    const withEv = await (await post('/api/now', { sid: 'b', visitor: 'Luz', since: 0 })).json();
    assert.ok(withEv.seq > 0);
    assert.ok(Array.isArray(withEv.events) && withEv.events.length > 0);
    assert.ok(!('at' in withEv.others[0]), 'no expone la hora interna');
  });

  test(`[${name}] cómo era (pelaje, orejas, tamaño, personalidad) y el espíritu que alguien pasea`, async () => {
    const c = await (await post('/api/memorials', { name: 'Toby', species: 'perro', look: { fur: 'dorado', fur2: 'blanco', coat: 'fluffy', pattern: 'raro', ears: 'down', tail: 'curl', eyes: 'odd', size: 'l', vibe: 'saltarin', x: 1 } })).json();
    assert.deepEqual(c.memorial.look, { fur: 'dorado', fur2: 'blanco', coat: 'fluffy', ears: 'down', tail: 'curl', eyes: 'odd', size: 'l', vibe: 'saltarin' });
    const own = { 'X-Edit-Token': c.editToken };
    let r = await (await post(`/api/memorials/${c.memorial.id}/edit`, { look: { fur: 'negro', fur2: 'naranja', pattern: 'spots', coat: 'short', ears: 'up', vibe: 'timido' }, species: 'gato' }, own)).json();
    assert.deepEqual(r.look, { fur: 'negro', fur2: 'naranja', pattern: 'spots', coat: 'short', ears: 'up', vibe: 'timido' });
    assert.equal(r.species, 'gato');
    // Ovejero: lomo oscuro sobre el color de base (así es Luca).
    r = await (await post(`/api/memorials/${c.memorial.id}/edit`, { look: { fur: 'canela', fur2: 'chocolate', pattern: 'sable' } }, own)).json();
    assert.deepEqual(r.look, { fur: 'canela', fur2: 'chocolate', pattern: 'sable' });
    r = await (await post(`/api/memorials/${c.memorial.id}/edit`, { look: 'cualquier cosa' }, own)).json();
    assert.equal(r.look, null);
    // Presencia con mascota paseando.
    await post('/api/now', { sid: 'p1', visitor: 'Con Toby', x: 2, z: 3, pet: { n: 'Toby', sp: 'perro', fur: 'dorado', ears: 'down', size: 'm' } });
    const j = await (await post('/api/now', { sid: 'p2', visitor: 'Otra', pet: { n: '', sp: 'perro' } })).json();
    const p = j.others.find((o) => o.name === 'Con Toby');
    assert.equal(p.fl, 0, 'sin piso: el jardín');
    assert.deepEqual(p.pet, { n: 'Toby', sp: 'perro', fur: 'dorado', ears: 'down', size: 'm' });
    // Quien pasea a una destacada manda su id (los demás la ven tal cual es); un id cualquiera no pasa.
    await post('/api/now', { sid: 'p4', visitor: 'Con Luca', pet: { n: 'Luca', sp: 'perro', id: 'luca', fur: 'canela', smile: true } });
    await post('/api/now', { sid: 'p5', visitor: 'Con otro', pet: { n: 'Otro', sp: 'perro', id: '<x>' } });
    const s = await (await post('/api/now', { sid: 'p2', visitor: 'Otra', pet: { n: '', sp: 'perro' } })).json();
    assert.deepEqual(s.others.find((o) => o.name === 'Con Luca').pet, { n: 'Luca', sp: 'perro', id: 'luca', fur: 'canela' });
    assert.deepEqual(s.others.find((o) => o.name === 'Con otro').pet, { n: 'Otro', sp: 'perro' });
    const k = await (await post('/api/now', { sid: 'p3', visitor: 'X' })).json();
    assert.equal(k.others.find((o) => o.name === 'Otra').pet, null, 'sin nombre no hay espíritu');
  });

  test(`[${name}] visitas: una por persona por día, total y de hoy`, async () => {
    const before = (await (await call('/api/memorials/luca')).json()).visits || 0;
    let r = await (await post('/api/memorials/luca/visit', { sid: `vis-${name}-1`, visitor: 'A' })).json();
    assert.equal(r.visits, before + 1);
    assert.ok(r.visitsToday >= 1);
    r = await (await post('/api/memorials/luca/visit', { sid: `vis-${name}-1`, visitor: 'A' })).json();
    assert.equal(r.visits, before + 1, 'la misma persona no suma dos veces el mismo día');
    r = await (await post('/api/memorials/luca/visit', { sid: `vis-${name}-2`, visitor: 'B' })).json();
    assert.equal(r.visits, before + 2);
    const m = await (await call('/api/memorials/luca')).json();
    assert.equal(m.visits, before + 2);
    assert.ok(m.visitsToday >= 2);
    assert.equal((await post('/api/memorials/nadie-x/visit', { sid: 'z' })).status, 404);
  });

  test(`[${name}] compartir: /h/<id> con vista previa, imagen propia y "Pasá la luz"`, async () => {
    // Luca: su imagen para compartir y su nombre en el título.
    let html = await (await call('/h/luca')).text();
    assert.match(html, /<title>En memoria de Luca · Encendé una huellita<\/title>/);
    assert.match(html, /og:title" content="En memoria de Luca 🕯️"/);
    assert.match(html, /og:image" content="https?:\/\/[^"]+\/huellitas\/luca-og\.jpg(\?v=\d+)?"/);
    assert.match(html, /og:image:width" content="1200"/);
    assert.equal(html.match(/<title>/g).length, 1, 'un solo título');
    assert.equal(html.match(/property="og:image"/g).length, 1, 'una sola imagen');
    assert.ok(html.indexOf('og:image') < 2500, 'las etiquetas van al principio');
    assert.match(html, /og:url" content="https?:\/\/[^"]+\/h\/luca"/);
    // Quién invita aparece en el texto (y escapado).
    html = await (await call('/h/luca?de=' + encodeURIComponent('Ana <b>'))).text();
    assert.match(html, /Ana b encendió una vela por Luca/);
    assert.ok(!/og:description" content="[^"]*</.test(html), 'sin etiquetas inyectadas');
    // Una huellita nueva sube su imagen y la vista previa la usa.
    const c = await (await post('/api/memorials', { name: 'Kira', species: 'perro', photo: PNG })).json();
    const own = { 'X-Edit-Token': c.editToken };
    html = await (await call(`/h/${c.memorial.id}`)).text();
    assert.match(html, new RegExp(`og:image" content="[^"]+/api/photos/${c.memorial.id}`), 'sin imagen propia usa la foto');
    assert.equal((await post(`/api/memorials/${c.memorial.id}/og`, { image: PNG }, own)).status, 400, 'sólo JPG');
    const r = await (await post(`/api/memorials/${c.memorial.id}/og`, { image: JPG }, own)).json();
    assert.match(r.ogCard, /\/api\/og\//);
    assert.equal((await post(`/api/memorials/${c.memorial.id}/og`, { image: JPG }, { 'X-Edit-Token': 'no' })).status, 403);
    const img = await call(`/api/og/${c.memorial.id}`);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    // Los robots que preguntan con HEAD (antes: 405) reciben lo mismo sin el cuerpo.
    const hImg = await call(`/api/og/${c.memorial.id}`, { method: 'HEAD' });
    assert.equal(hImg.status, 200);
    assert.equal(hImg.headers.get('content-type'), 'image/jpeg');
    assert.equal((await call('/h/luca', { method: 'HEAD' })).status, 200);
    assert.equal((await call(`/api/photos/${c.memorial.id}`, { method: 'HEAD' })).status, 200);
    html = await (await call(`/h/${c.memorial.id}`)).text();
    assert.match(html, /og:image" content="[^"]+\/api\/og\//);
    // Pasá la luz: una vela que llega por un link suma a quien lo compartió (una vez por persona y día).
    const code = name === 'local' ? 'abc123loc' : 'abc123ver';
    await post(`/api/memorials/${c.memorial.id}/candle`, { sid: 'r1', visitor: 'X', ref: code });
    await post(`/api/memorials/${c.memorial.id}/candle`, { sid: 'r1', visitor: 'X', ref: code });
    await post(`/api/memorials/${c.memorial.id}/candle`, { sid: 'r2', visitor: 'Y', ref: 'MAL!' });
    assert.equal((await (await call(`/api/ref/${code}`)).json()).n, 1);
  });

  test(`[${name}] Glow, regalitos, abrazos, frasco y noche de velas`, async () => {
    const mine = await (await post('/api/memorials', { name: 'Mía', species: 'perro', pendingGlow: 500 })).json();
    assert.equal(mine.memorial.glow, 60, 'el Glow guardado tiene tope');
    const who = { sid: 'g1', visitor: 'Brisa', glowTo: mine.memorial.id, glowToken: mine.editToken };
    const other = (await (await post('/api/memorials', { name: 'Otra', species: 'gato' })).json()).memorial;

    let r = await (await post(`/api/memorials/${other.id}/candle`, who)).json();
    assert.equal(r.glow.gained, 3);
    assert.equal(r.glow.total, 63);
    r = await (await post(`/api/memorials/${other.id}/flower`, who)).json();
    assert.equal(r.glow.gained, 2);
    assert.equal((await (await post(`/api/memorials/${other.id}/flower`, who)).json()).already, true);
    r = await (await post(`/api/memorials/${other.id}/gift`, { ...who, gift: '🎾 Una pelota' })).json();
    assert.equal(r.memorial.gifts, 1);
    assert.deepEqual(r.memorial.lastGifts, ['🎾']);
    assert.deepEqual(r.memorial.giftCounts, { '🎾': 1 });
    assert.equal((await post(`/api/memorials/${other.id}/gift`, { ...who, sid: 'g2', gift: '💣 Bomba' })).status, 400);
    r = await (await post(`/api/memorials/${other.id}/hug`, who)).json();
    assert.equal(r.glow.gained, 1);
    r = await (await post(`/api/memorials/${other.id}/guestbook`, { ...who, text: 'Hola' })).json();
    assert.equal(r.glow.gained, 4);
    // Token falso: no suma Glow.
    r = await (await post(`/api/memorials/${other.id}/candle`, { ...who, sid: 'g3', glowToken: 'falso' })).json();
    assert.equal(r.glow.gained, 0);
    // La vela de hoy para la propia mascota suma poquito.
    r = await (await post(`/api/memorials/${mine.memorial.id}/candle`, who)).json();
    assert.equal(r.glow.gained, 2);
    const full = await (await call(`/api/memorials/${mine.memorial.id}`)).json();
    assert.equal(full.glow, 63 + 2 + 2 + 1 + 4 + 2);
    const det = await (await call(`/api/memorials/${other.id}`)).json();
    assert.equal(det.giftList[0].gift, '🎾 Una pelota');

    const night = await (await call('/api/night')).json();
    assert.ok(night.candles >= 2);

    assert.equal((await post('/api/jar', { text: 'x' })).status, 400);
    const j = await (await post('/api/jar', { text: 'esperarme siempre en la puerta', visitor: 'Ana' })).json();
    assert.ok(j.count >= 1);
    const jar = await (await call('/api/jar')).json();
    assert.equal(jar.notes[0].text, 'esperarme siempre en la puerta');
  });

  test(`[${name}] muñeco de nieve de todos: 3 puñados por persona por día`, async () => {
    const base = (await (await call('/api/snowman')).json()).n;
    assert.equal((await post('/api/snowman', {})).status, 400);
    let r;
    for (let i = 1; i <= 3; i++) {
      r = await (await post('/api/snowman', { sid: `sn-${name}-a` })).json();
      assert.equal(r.mine, i);
      assert.equal(r.n, base + i);
    }
    r = await (await post('/api/snowman', { sid: `sn-${name}-a` })).json();
    assert.equal(r.already, true, 'la cuarta vez del día no suma');
    assert.equal(r.n, base + 3);
    r = await (await post('/api/snowman', { sid: `sn-${name}-b` })).json();
    assert.equal(r.n, base + 4, 'otra persona sí suma');
    const g = await (await call('/api/snowman')).json();
    assert.equal(g.n, base + 4);
    assert.equal(g.goal, 9);
  });

  test(`[${name}] herramientas de la familia, luz eterna, ofrenda y consuelo`, async () => {
    const { memorial, editToken } = await (await post('/api/memorials', { name: 'Coco', species: 'perro' })).json();
    const id = memorial.id;
    const own = { 'X-Edit-Token': editToken };
    assert.equal((await post(`/api/memorials/${id}/edit`, { message: 'x' }, { 'X-Edit-Token': 'mal' })).status, 403);
    let r = await (await post(`/api/memorials/${id}/edit`, { message: 'Mi compañero', bg: 'talavera', birthday: '02-11', photo: PNG }, own)).json();
    assert.equal(r.message, 'Mi compañero');
    assert.equal(r.bg, 'talavera');
    assert.equal(r.birthday, '02-11');
    assert.match(r.photo, /\?v=1$/);
    r = await (await post(`/api/memorials/${id}/photos`, { photo: PNG }, own)).json();
    assert.equal(r.extraPhotos.length, 1);
    assert.equal((await call(r.extraPhotos[0])).status, 200);
    const WEBM = 'data:audio/webm;codecs=opus;base64,GkXfo0AgQoaBAUL3gQFC8oEEQvOBCEKCQAR3ZWJtQoeBAkKFgQIYU4BnQI0VSalmQCgq17FAAw9CQE2AQAZ3aGFtbXlXQUAGd2hhbW15';
    r = await (await post(`/api/memorials/${id}/voice`, { audio: WEBM }, own)).json();
    assert.match(r.voice, /^\/api\/voices\//);
    const v = await call(r.voice);
    assert.equal(v.status, 200);
    assert.equal(v.headers.get('content-type'), 'audio/webm');
    const page = await (await post(`/api/memorials/${id}/diary`, { text: 'Le encantaba el sol', prompt: '¿Dónde le encantaba dormir?' }, own)).json();
    assert.equal((await (await post(`/api/memorials/${id}/diary/${page.id}/heart`, { sid: 'h1' })).json()).hearts, 1);
    assert.equal((await (await post(`/api/memorials/${id}/diary/${page.id}/heart`, { sid: 'h1' })).json()).already, true);
    const at = Date.now() + 86400_000;
    r = await (await post(`/api/memorials/${id}/gathering`, { at }, own)).json();
    assert.equal(r.gathering, at);
    r = await (await post(`/api/memorials/${id}/eternal`, { visitor: 'Ana' })).json();
    assert.equal(r.memorial.eternal.by, 'Ana');
    assert.equal((await (await post(`/api/memorials/${id}/eternal`, { visitor: 'Otro' })).json()).already, true);
    await post(`/api/memorials/${id}/altar`, { sid: 'al1' });
    assert.ok((await (await call('/api/altar')).json()).ids.includes(id));
    const full = await (await call(`/api/memorials/${id}`)).json();
    assert.equal(full.diary[0].hearts, 1);
    assert.equal(full.diaryCount, 1);
    assert.equal((await post('/api/comfort', { text: 'No estás solo', visitor: 'Luz' })).status, 201);
    assert.equal((await (await call('/api/comfort')).json()).notes[0].text, 'No estás solo');
  });

  test(`[${name}] rescatar el modo demo sin duplicar ni perder el permiso familiar`, async () => {
    const date = new Date().toISOString().slice(0, 10);
    const localId = 'recuerdo1';
    const source = 'a'.repeat(64);
    const sid = `rescate-${name}`;
    const snapshot = {
      memorials: [{ id: localId, name: 'Cira', species: 'gato', slot: 0, photo: PNG, extraPhotos: [PNG], voice: 'data:audio/wav;base64,UklGRg==',
        candles: 7, flowers: 3, gifts: 1, glow: 90, giftCounts: { '🎾': 1 }, lastGifts: ['🎾'], bg: 'talavera', createdAt: 1700000000000 }],
      counters: { luca: { candles: 2, flowers: 1, gifts: 1, giftCounts: { '🎾': 1 } } },
      guestbook: { [localId]: [{ id: 'firma01', name: 'Ana', text: 'Siempre cerca', at: 1700000000000 }], luca: [{ id: 'firma02', name: 'Ana', text: 'Una luz para Luca' }] },
      diary: { [localId]: [{ id: 'pagina01', text: 'Nuestra tarde favorita', prompt: 'Un recuerdo', at: 1700000000000 }] },
      dh: { [`${localId}:pagina01`]: 2 },
      gifts: { [localId]: [{ gift: '🎾 Una pelota', who: 'Ana' }], luca: [{ gift: '🎾 Una pelota', who: 'Ana' }] },
      jar: [{ text: 'Gracias por acompañarme', who: 'Ana' }],
      done: { [`c:${localId}:${date}`]: 1, [`${localId}:pagina01:${date}`]: 1 },
      altar: { [date]: [localId, 'luca'], done: date }, night: { [date]: 1 },
      events: [{ type: 'hug', memorialId: localId, petName: 'Cira', visitor: 'Ana', at: 1700000000000 }],
    };
    const records = demoRecords(snapshot);
    const before = await (await call('/api/memorials/luca')).json();
    const jarBefore = await (await call('/api/jar')).json();
    let mapping;
    for (let i = 0; i < records.length; i += 20) {
      const body = { source, sid, records: records.slice(i, i + 20) };
      const r = await post('/api/import', body);
      assert.equal(r.status, 200);
      const result = await r.json();
      if (result.mapping[localId]) mapping = result.mapping[localId];
      // Una respuesta perdida y dos pestañas que reintentan no duplican registros.
      const retries = await Promise.all([post('/api/import', body), post('/api/import', body)]);
      for (const retry of retries) assert.equal((await retry.json()).imported, 0);
    }
    assert.ok(mapping && mapping.id !== localId);
    assert.notEqual(mapping.editToken, `local-${localId}`);
    const full = await (await call(`/api/memorials/${mapping.id}`)).json();
    assert.equal(full.name, 'Cira'); assert.equal(full.candles, 7); assert.equal(full.flowers, 3);
    assert.equal(full.glow, 90); assert.equal(full.gifts, 1); assert.equal(full.bg, 'talavera');
    assert.equal(full.extraPhotos.length, 1); assert.equal(full.diaryCount, 1); assert.equal(full.guestbookCount, 1);
    assert.equal(full.diary[0].hearts, 2); assert.equal(full.diary[0].at, 1700000000000);
    assert.equal(full.giftList.length, 1); assert.equal(full.giftCounts['🎾'], 1);
    for (const url of [full.photo, full.extraPhotos[0], full.voice]) assert.equal((await call(url)).status, 200);
    const luca = await (await call('/api/memorials/luca')).json();
    assert.equal(luca.candles, before.candles + 2);
    assert.equal(luca.flowers, before.flowers + 1);
    assert.equal((await (await call('/api/jar')).json()).count, jarBefore.count + 1);
    const heartbeat = await (await post('/api/now', { sid, since: 0 })).json();
    const recovered = heartbeat.events.find((e) => e.memorialId === mapping.id && e.type === 'hug' && e.migrated);
    assert.ok(recovered); assert.equal(recovered.c, 7); assert.equal(recovered.f, 3);
    assert.equal((await (await post(`/api/memorials/${mapping.id}/candle`, { sid })).json()).already, true);
    assert.equal((await (await post(`/api/memorials/${mapping.id}/diary/pagina01/heart`, { sid })).json()).already, true);
    assert.equal((await post(`/api/memorials/${mapping.id}/edit`, { message: 'x' }, { 'X-Edit-Token': `local-${localId}` })).status, 403);
    assert.equal((await post(`/api/memorials/${mapping.id}/edit`, { message: 'Recuperada' }, { 'X-Edit-Token': mapping.editToken })).status, 200);
    assert.equal((await post('/api/import', { source, records: [{ kind: 'memorial', key: 'x', localId: 'luca', value: { name: 'No' } }] })).status, 400);
    assert.equal((await post('/api/import', { source: 'corto', records: [] })).status, 400);
  });

  test(`[${name}] moderación, denuncias, libro de visitas, lista de velas y agradecimiento`, async () => {
    // Moderación al crear, firmar y dejar notas.
    assert.equal((await post('/api/memorials', { name: 'Perro', message: 'Visita https://spam.com ahora' })).status, 400);
    assert.equal((await post('/api/memorials', { name: 'Pelotudo', species: 'perro' })).status, 400);
    const { memorial, editToken } = await (await post('/api/memorials', { name: 'Nala', species: 'perro', visitor: 'Clara' })).json();
    const id = memorial.id;
    const own = { 'X-Edit-Token': editToken };
    assert.equal((await post(`/api/memorials/${id}/guestbook`, { name: 'Troll', text: 'Qué mierda todo' })).status, 400);
    assert.equal((await post('/api/jar', { text: 'entrá a www.casino.com', visitor: 'Troll' })).status, 400);

    // Firmar, borrar una firma y cerrar/abrir el libro.
    const signed = await (await post(`/api/memorials/${id}/guestbook`, { name: 'Sol', text: 'Un abrazo enorme' })).json();
    assert.ok(signed.entry.id);
    await post(`/api/memorials/${id}/del-gb`, { entryId: signed.entry.id }, own);
    let full = await (await call(`/api/memorials/${id}`)).json();
    assert.equal(full.guestbook.length, 0);
    assert.equal(full.guestbookCount, 0);
    await post(`/api/memorials/${id}/edit`, { gbClosed: true }, own);
    assert.equal((await post(`/api/memorials/${id}/guestbook`, { name: 'Sol', text: 'Otra firma' })).status, 403);
    await post(`/api/memorials/${id}/edit`, { gbClosed: false }, own);
    assert.equal((await post(`/api/memorials/${id}/guestbook`, { name: 'Sol', text: 'Ahora sí' })).status, 201);

    // Quiénes encendieron una vela, racha y agradecimiento de la familia.
    await post(`/api/memorials/${id}/candle`, { sid: 'v1', visitor: 'Lucía' });
    full = await (await call(`/api/memorials/${id}`)).json();
    assert.ok(full.candleList.some((c) => c.who === 'Lucía'));
    assert.equal(full.streak, 1);
    const th = await (await post(`/api/memorials/${id}/thanks`, {}, own)).json();
    assert.ok(th.memorial.thankedAt > 0);
    const th2 = await (await post(`/api/memorials/${id}/thanks`, {}, own)).json();
    assert.equal(th2.already, true);

    // Denuncia.
    const rep = await post('/api/report', { kind: 'memorial', targetId: id, reason: 'spam', sid: 'v1' });
    assert.equal(rep.status, 201);
  });

  test(`[${name}] errores`, async () => {
    assert.equal((await post('/api/memorials', { name: '' })).status, 400);
    assert.equal((await post('/api/memorials', { name: 'x', photo: 'data:text/html;base64,AAAA' })).status, 400);
    assert.equal((await call('/api/nada')).status, 404);
  });
}

test('validación', () => {
  assert.ok(validateMemorial({}).error);
  assert.equal(validateMemorial({ name: 'x', species: 'dragón' }).species, 'otro');
  assert.equal(validateMemorial({ name: 'x', birthday: '13-40' }).birthday, null);
  assert.equal(parseDataUrl('data:image/png;base64,AAAA'), null);
  assert.ok(parseDataUrl(PNG));
});

test('el servidor local no sirve archivos fuera de dist', async () => {
  const r = await targets.local('/..%2fpackage.json');
  assert.notEqual(r.headers.get('content-type'), 'application/json');
});

test('latido barato: 3 comandos, trae novedades y limpia a quien se fue', async () => {
  const kv = createMemoryKv();
  let n = 0;
  const counted = {
    kind: 'memoria',
    async cmd(...a) { n += 1; return kv.cmd(...a); },
    async pipeline(cmds) { n += cmds.length; return kv.pipeline(cmds); },
  };
  const store = createStore(counted);
  // Alguien que se fue hace rato y otra persona que sigue acá.
  kv.exec(['HSET', 'hu:pres', 'viejo', JSON.stringify({ name: 'Viejo', at: Date.now() - 120_000 })]);
  await store.touch('b', { name: 'Luz' });
  const before = (await kv.cmd('HGETALL', 'hu:pres')).filter((_, i) => i % 2 === 0);
  assert.deepEqual(before.sort(), ['b'], 'se limpió al que se fue');
  // Un latido normal (sin novedades ni limpieza) cuesta 3 comandos.
  const r0 = await store.touch('a', { name: 'Nube' }, 0);
  n = 0;
  const r1 = await store.touch('a', { name: 'Nube', x: 3 }, r0.seq);
  assert.equal(n, 3);
  assert.deepEqual(r1.events, []);
  assert.equal(r1.others[0].name, 'Luz');
  assert.equal(r1.here, 2);
  assert.equal(await store.here(), 2);
  // Una vela de otra persona llega en el próximo latido, con el contador nuevo.
  const r = await store.candle('luca', { sid: 'v1', visitor: 'Luz' });
  const r2 = await store.touch('a', { name: 'Nube' }, r1.seq);
  assert.equal(r2.events.length, 1);
  assert.equal(r2.events[0].type, 'candle');
  assert.equal(r2.events[0].c, r.memorial.candles);
  assert.ok(r2.seq > r1.seq);
});

test('los encabezados de seguridad del servidor local y de Vercel coinciden', async () => {
  const { readFileSync } = await import('node:fs');
  const { CSP } = await import('./index.js');
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const all = v.headers.find((h) => h.source === '/(.*)').headers;
  assert.equal(all.find((h) => h.key === 'Content-Security-Policy').value, CSP);
  const r = await targets.local('/');
  assert.equal(r.headers.get('content-security-policy'), CSP);
});

test('la vista previa de Luca no depende de la base de datos', async () => {
  const { pageMeta, injectMeta } = await import('./page.js');
  const meta = await pageMeta(null, 'luca', { origin: 'https://x.test', de: 'Axel' });
  assert.match(meta.image, /^https:\/\/x\.test\/huellitas\/luca-og\.jpg(\?v=\d+)?$/);
  assert.match(meta.description, /Axel encendió una vela por Luca/);
  assert.match(injectMeta('<head></head>', await pageMeta(null, 'fausto', { origin: 'https://x.test' })), /<title>En memoria de Fausto/);
  for (const f of RETIRED) assert.equal(await pageMeta(null, f.id, { origin: 'https://x.test' }), null, 'no tiene página');
  assert.ok(FEATURED.every((f) => [f.photo, f.og, ...f.extraPhotos].every((s) => existsSync(`public${s.split('?')[0]}`))), 'todas las imágenes de las destacadas existen');
  assert.equal(await pageMeta(null, 'otra', { origin: 'https://x.test' }), null);
  const html = injectMeta('<head><meta charset="UTF-8" /><title>x</title><meta property="og:title" content="y" /></head>', meta);
  assert.match(html, /<title>En memoria de Luca · Encendé una huellita<\/title>/);
  assert.ok(!html.includes('content="y"'), 'saca las etiquetas viejas');
});

test('una huellita retirada del código deja de verse, libera su lugar y conserva sus datos', async () => {
  const kv = createMemoryKv();
  const [gone] = RETIRED;
  // Como quedó la base cuando todavía estaba en el código.
  await kv.pipeline([
    ['HSETNX', `hu:m:${gone.id}`, 'data', JSON.stringify({ slot: gone.slot, createdAt: 0, featured: true })],
    ['ZADD', 'hu:ids', '0', gone.id],
    ['HSETNX', 'hu:slots', String(gone.slot), gone.id],
  ]);
  const store = createStore(kv);
  assert.ok(!(await store.list()).some((m) => m.id === gone.id));
  assert.equal(await store.get(gone.id), null);
  assert.equal(await kv.cmd('HGET', 'hu:slots', String(gone.slot)), null, 'su lugar queda libre');
  assert.ok(await kv.cmd('HGET', `hu:m:${gone.id}`, 'data'), 'no se borra ningún dato');
  // Si otra familia ya eligió ese lugar, no se le toca.
  await kv.cmd('HSETNX', 'hu:slots', String(gone.slot), 'otra');
  await createStore(kv).list();
  assert.equal(await kv.cmd('HGET', 'hu:slots', String(gone.slot)), 'otra');
});
