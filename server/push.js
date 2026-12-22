// Recordatorios: avisos en el teléfono para quien los pide (el cumple, el día que partió, "alguien le encendió una vela",
// Día de Muertos). Web Push estándar, sin dependencias.
//
// - El aviso viaja VACÍO: al servicio de Google/Apple/Mozilla sólo le llega "despertá a este teléfono". El texto lo pide
//   después el propio teléfono a nuestra API (`inbox`), así ningún nombre pasa por terceros.
// - `hu:push` (HASH): id del aparato → { e: dirección, s: sid, m: [huellitas], c: avisar velas, y: último día avisado }.
// - `hu:pushm:<huellita>` (HASH): qué aparatos la siguen. `hu:pushq:<aparato>` (LIST): textos que esperan.
// - Las claves (VAPID) se crean solas la primera vez y quedan en la base.
import { createHash, createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

const P = 'hu:';
const MAX_PETS = 12;
const QUEUE_TTL = 3 * 86400;
const CANDLE_EVERY = 6 * 3600; // de velas, como mucho un aviso cada 6 horas por huellita
const DAILY_FROM = 12; // hora UTC (9 de la mañana en Argentina): antes no se manda nada
const SITE = 'https://encende-una-huellita.vercel.app';

// Sólo los servicios de avisos de los navegadores: el servidor no le pega a cualquier dirección que le manden.
const SERVICES = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.services\.mozilla\.com|(?:[\w-]+\.)?push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
export function cleanEndpoint(v) {
  if (typeof v !== 'string' || v.length > 700) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.port && !u.username && SERVICES.test(u.hostname) ? u.href : null;
  } catch { return null; }
}
const deviceId = (endpoint) => createHash('sha256').update(endpoint).digest('base64url').slice(0, 24);
const b64 = (v) => Buffer.from(v).toString('base64url');

// El aviso del día para una huellita (o null). `md`: 'MM-DD'.
export function dayNotice(m, md, year) {
  if (m.birthday === md) {
    const n = m.birthYear ? year - m.birthYear : 0;
    return { t: `🎂 Hoy es el cumple de ${m.name}`, b: n > 0 ? `Cumpliría ${n}. Pasá a encenderle una velita.` : 'Pasá a encenderle una velita.', u: `/h/${m.id}`, g: `dia-${m.id}` };
  }
  if (m.passedDay === md) {
    const n = m.passedYear ? year - m.passedYear : 0;
    if (m.passedYear && n < 1) return null;
    return { t: `🤍 Hoy te acompañamos por ${m.name}`, b: n ? `Pasó ${n === 1 ? 'un año' : `${n} años`}. Su lugar está encendido, esperándote.` : 'Es su día. Su lugar está encendido, esperándote.', u: `/h/${m.id}`, g: `dia-${m.id}` };
  }
  if (md === '11-01') return { t: `🌼 Esta noche vuelven de visita`, b: `Hoy y mañana son Día de Muertos. La ofrenda de ${m.name} te espera con el camino de pétalos.`, u: `/h/${m.id}`, g: 'muertos' };
  return null;
}

export function createPush(kv, { send = (url, init) => fetch(url, init), now = () => Date.now() } = {}) {
  let keys = null;
  async function vapid() {
    if (keys) return keys;
    let raw = await kv.cmd('GET', `${P}vapid`);
    if (!raw) {
      const jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
      await kv.cmd('SET', `${P}vapid`, JSON.stringify(jwk), 'NX');
      raw = await kv.cmd('GET', `${P}vapid`); // si dos llegaron juntas, vale la primera
    }
    const jwk = JSON.parse(raw);
    const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
    keys = { pub, key: createPrivateKey({ key: jwk, format: 'jwk' }) };
    return keys;
  }
  async function auth(endpoint) {
    const { pub, key } = await vapid();
    const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const body = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now() / 1000) + 12 * 3600, sub: SITE }));
    const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    return `vapid t=${head}.${body}.${sig}, k=${pub}`;
  }

  async function forget(id, pets = []) {
    await kv.pipeline([['HDEL', `${P}push`, id], ['DEL', `${P}pushq:${id}`], ...pets.map((m) => ['HDEL', `${P}pushm:${m}`, id])]);
  }
  // Deja el texto esperando y despierta al aparato. Si el aparato ya no existe, se lo olvida.
  async function notify(id, dev, notices) {
    await kv.pipeline([...notices.map((n) => ['LPUSH', `${P}pushq:${id}`, JSON.stringify(n)]), ['LTRIM', `${P}pushq:${id}`, '0', '5'], ['EXPIRE', `${P}pushq:${id}`, String(QUEUE_TTL)]]);
    try {
      const r = await send(dev.e, { method: 'POST', headers: { TTL: '86400', Urgency: 'normal', 'Content-Length': '0', Authorization: await auth(dev.e) }, signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (r.status === 404 || r.status === 410) { await forget(id, dev.m); return false; }
      return r.ok;
    } catch { return false; }
  }

  return {
    async publicKey() { return (await vapid()).pub; },
    // Guarda qué quiere saber este aparato. Sin huellitas = dejar de avisar.
    async subscribe({ endpoint, old, pets, candles, sid }) {
      const id = deviceId(endpoint);
      if (old && old !== endpoint) { const o = deviceId(old); const d = await kv.cmd('HGET', `${P}push`, o); await forget(o, d ? JSON.parse(d).m : []); }
      const prev = await kv.cmd('HGET', `${P}push`, id);
      const before = prev ? JSON.parse(prev) : null;
      const list = [...new Set(pets)].slice(0, MAX_PETS);
      if (!list.length) { await forget(id, before?.m || []); return { on: false, pets: [] }; }
      const dev = { e: endpoint, s: sid || null, m: list, c: candles ? 1 : 0, y: before?.y || '' };
      await kv.pipeline([
        ['HSET', `${P}push`, id, JSON.stringify(dev)],
        ...(before?.m || []).filter((m) => !list.includes(m)).map((m) => ['HDEL', `${P}pushm:${m}`, id]),
        ...list.map((m) => ['HSET', `${P}pushm:${m}`, id, '1']),
      ]);
      return { on: true, pets: list, candles: !!candles };
    },
    // Lo que tiene para mostrar este aparato (lo pide el service worker al despertarse). Se entrega una vez.
    async inbox(endpoint) {
      const id = deviceId(endpoint);
      const [rows] = await kv.pipeline([['LRANGE', `${P}pushq:${id}`, '0', '5'], ['DEL', `${P}pushq:${id}`]]);
      return (rows || []).map((r) => JSON.parse(r));
    },
    // Alguien le encendió una vela: se avisa a quienes la siguen (menos a quien la encendió).
    async candle(m, who) {
      const rows = await kv.cmd('HGETALL', `${P}pushm:${m.id}`);
      const ids = Array.isArray(rows) ? rows.filter((_, i) => i % 2 === 0) : Object.keys(rows || {});
      if (!ids.length) return 0;
      const raws = await kv.pipeline(ids.map((id) => ['HGET', `${P}push`, id]));
      const devs = ids.map((id, i) => [id, raws[i] && JSON.parse(raws[i])]).filter(([, d]) => d && d.c && (!d.s || d.s !== who.sid));
      if (!devs.length) return 0;
      if ((await kv.cmd('SET', `${P}pushc:${m.id}`, '1', 'NX', 'EX', String(CANDLE_EVERY))) !== 'OK') return 0;
      const n = { t: `🕯️ Una vela para ${m.name}`, b: `${who.visitor || 'Alguien'} pasó por su lugar y le encendió una luz.`, u: `/h/${m.id}`, g: `vela-${m.id}` };
      const out = await Promise.all(devs.slice(0, 40).map(([id, d]) => notify(id, d, [n])));
      return out.filter(Boolean).length;
    },
    // Una vez por día (cron de Vercel). Se puede llamar de más sin problema: cada aparato recibe lo de hoy una sola vez.
    async daily(getMemorials) {
      const d = new Date(now());
      if (d.getUTCHours() < DAILY_FROM) return { skipped: 'temprano' };
      const day = d.toISOString().slice(0, 10);
      const rows = await kv.cmd('HGETALL', `${P}push`);
      const devs = Array.isArray(rows) ? Object.fromEntries(rows.reduce((a, v, i) => (i % 2 ? (a[a.length - 1].push(v), a) : (a.push([v]), a)), [])) : rows || {};
      const todo = Object.entries(devs).map(([id, v]) => [id, JSON.parse(v)]).filter(([, v]) => v.y !== day);
      if (!todo.length) return { sent: 0 };
      const pets = new Map((await getMemorials()).map((m) => [m.id, m]));
      let sent = 0;
      for (let i = 0; i < todo.length; i += 25) {
        await Promise.all(todo.slice(i, i + 25).map(async ([id, v]) => {
          const all = v.m.map((m) => pets.get(m)).filter(Boolean).map((m) => dayNotice(m, day.slice(5), d.getUTCFullYear())).filter(Boolean);
          const list = all.filter((n, k) => all.findIndex((o) => o.g === n.g) === k); // Día de Muertos: uno solo aunque siga a varias
          if (!list.length) return;
          await kv.cmd('HSET', `${P}push`, id, JSON.stringify({ ...v, y: day }));
          if (await notify(id, v, list)) sent++;
        }));
      }
      return { sent };
    },
  };
}
