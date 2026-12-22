import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { createMemoryKv } from './kv/memory.js';
import { createStore } from './store.js';
import { safeHandle } from './core.js';
import { cleanEndpoint, dayNotice } from './push.js';

const EP = 'https://fcm.googleapis.com/fcm/send/abc';
const EP2 = 'https://web.push.apple.com/xyz';

function setup(date = '2027-10-22T13:20:00Z', answer = () => ({ status: 201, ok: true })) {
  const sent = [];
  const clock = { t: Date.parse(date) };
  const kv = createMemoryKv();
  const store = createStore(kv, { push: { now: () => clock.t, send: async (url, init) => { sent.push({ url, init }); return answer(url); } } });
  const call = async (method, path, body) => (await safeHandle({ method, path, ip: '1', header: () => null, json: async () => body || {} }, store));
  return { store, kv, sent, clock, call };
}

test('sólo se aceptan direcciones de los servicios de avisos de los navegadores', () => {
  assert.ok(cleanEndpoint(EP));
  assert.ok(cleanEndpoint(EP2));
  assert.ok(cleanEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x'));
  assert.ok(cleanEndpoint('https://wns2-by3p.notify.windows.com/w/?token=x'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://ejemplo.com/x', 'https://fcm.googleapis.com.malo.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', '', null, 7]) assert.equal(cleanEndpoint(bad), null, String(bad));
});

test('el aviso viaja vacío, firmado, y el texto lo pide el teléfono una sola vez', async () => {
  const { call, sent } = setup();
  const key = (await call('GET', '/api/push')).json.key;
  assert.equal(Buffer.from(key, 'base64url').length, 65);
  assert.equal((await call('GET', '/api/push')).json.key, key);
  assert.deepEqual((await call('POST', '/api/push', { endpoint: EP, pets: ['luca'], sid: 'yo' })).json, { on: true, pets: ['luca'], candles: true });

  assert.deepEqual((await call('GET', '/api/push/daily')).json, { sent: 1 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].init.body, undefined, 'nada de texto hacia terceros');
  const [, t, k] = sent[0].init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, key);
  const [h, b, s] = t.split('.');
  const raw = Buffer.from(key, 'base64url');
  const pub = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${h}.${b}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://fcm.googleapis.com');

  const { list } = (await call('POST', '/api/push/inbox', { endpoint: EP })).json;
  assert.equal(list.length, 1);
  assert.match(list[0].t, /cumple de Luca/);
  assert.match(list[0].b, /15/);
  assert.equal(list[0].u, '/h/luca');
  assert.deepEqual((await call('POST', '/api/push/inbox', { endpoint: EP })).json.list, []);
  // Llamarlo de más el mismo día no repite.
  assert.deepEqual((await call('GET', '/api/push/daily')).json, { sent: 0 });
  assert.equal(sent.length, 1);
});

test('antes de la mañana no se manda nada y los días comunes tampoco', async () => {
  const { call, sent, clock } = setup('2027-10-22T00:05:00Z');
  await call('POST', '/api/push', { endpoint: EP, pets: ['luca'] });
  assert.equal((await call('GET', '/api/push/daily')).json.skipped, 'temprano');
  clock.t = Date.parse('2027-03-03T13:20:00Z');
  assert.deepEqual((await call('GET', '/api/push/daily')).json, { sent: 0 });
  assert.equal(sent.length, 0);
});

test('una vela avisa a quienes siguen la huellita, no a quien la encendió, y como mucho cada 6 horas', async () => {
  const { call, sent } = setup();
  await call('POST', '/api/push', { endpoint: EP, pets: ['luca'], sid: 'familia' });
  await call('POST', '/api/push', { endpoint: EP2, pets: ['luca'], sid: 'otra', candles: false });
  await call('POST', '/api/memorials/luca/candle', { sid: 'familia', visitor: 'Yo' });
  assert.equal(sent.length, 0);
  await call('POST', '/api/memorials/luca/candle', { sid: 'v1', visitor: 'Brisa Suave' });
  assert.deepEqual(sent.map((x) => x.url), [EP]);
  await call('POST', '/api/memorials/luca/candle', { sid: 'v2', visitor: 'Otra Luz' });
  assert.equal(sent.length, 1);
  const { list } = (await call('POST', '/api/push/inbox', { endpoint: EP })).json;
  assert.match(list[0].b, /Brisa Suave/);
});

test('un aparato que ya no existe se olvida, y dejar de avisar borra todo', async () => {
  const { call, kv, sent } = setup('2027-10-25T13:20:00Z', () => ({ status: 410, ok: false }));
  await call('POST', '/api/push', { endpoint: EP, pets: ['luca'] });
  assert.deepEqual((await call('GET', '/api/push/daily')).json, { sent: 0 });
  assert.equal(sent.length, 1);
  assert.equal(Object.keys(await kv.cmd('HGETALL', 'hu:push') || {}).length, 0);
  await call('POST', '/api/push', { endpoint: EP, pets: ['luca'] });
  assert.deepEqual((await call('POST', '/api/push', { endpoint: EP, pets: [] })).json, { on: false, pets: [] });
  assert.equal(Object.keys(await kv.cmd('HGETALL', 'hu:pushm:luca') || {}).length, 0);
  assert.equal((await call('POST', '/api/push', { endpoint: 'https://ejemplo.com/x', pets: ['luca'] })).status, 400);
});

test('si el servicio de avisos falla, la vela se enciende igual', async () => {
  const { call } = setup(undefined, () => { throw new Error('caído'); });
  await call('POST', '/api/push', { endpoint: EP, pets: ['luca'], sid: 'a' });
  const r = await call('POST', '/api/memorials/luca/candle', { sid: 'b' });
  assert.equal(r.status, 200);
  assert.equal(r.json.memorial.candles, 1);
});

test('qué se dice cada día', () => {
  const m = { id: 'x', name: 'Mora', birthday: '03-04', passedDay: '05-06', passedYear: 2026 };
  assert.match(dayNotice(m, '03-04', 2027).t, /cumple de Mora/);
  assert.match(dayNotice(m, '05-06', 2027).b, /un año/);
  assert.equal(dayNotice(m, '05-06', 2026), null);
  assert.match(dayNotice(m, '11-01', 2027).b, /ofrenda de Mora/);
  assert.equal(dayNotice(m, '07-07', 2027), null);
});
