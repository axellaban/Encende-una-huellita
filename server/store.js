// Datos de las huellitas sobre una base tipo Redis (Upstash en producción, emulador en local).
//
// Claves (prefijo hu:):
//   ids              ZSET  id -> createdAt
//   m:<id>           HASH  data (JSON), candles, flowers, gb, gifts, glow, tokenHash
//   slots            HASH  slot -> id (HSETNX evita que dos personas tomen el mismo lugar)
//   photo:<id>       STR   JSON { t: mime, d: base64 }
//   gb:<id>          LIST  libro de visitas (JSON, lo más nuevo primero)
//   gf:<id>          LIST  regalitos (JSON)
//   ev / seq         LIST / INT  historial de gestos (la API lee sólo los recientes)
//   pres             HASH  sid -> posición y gesto con hora del último latido
//   d:<acc>:<sid>:<id>:<día>  STR  gesto ya hecho hoy (una vela, una flor, un regalo... por día)
//   night:<día> / nco:<día>   INT / SET  velas y países de la noche
//   jar / jarn       LIST / INT  frasco de gracias
//   rl:<k>:<min>     INT   límite de envíos por minuto
//   im:<origen>:<registro> STR recibos del rescate del modo demo (sin vencimiento)
import { createPush } from './push.js';
import { randomBytes, createHash } from 'node:crypto';
import { FEATURED, FEATURED_IDS, RETIRED } from './seed.js';
import { GLOW, GIFT_SET, SAYINGS, EMOTES } from './glow.js';
import { BACKGROUND_IDS } from './plans.js';
import { createImporter } from './migration.js';

const P = 'hu:';
export const SLOTS_PER_FLOOR = 270;
const MAX_SLOT = SLOTS_PER_FLOOR * 200;
const PRESENCE_MS = 25_000;
const MAX_PRESENT = 150;
const DAY_TTL = 30 * 3600;
export const SNOW_GOAL = 9; // puñados para terminar el muñeco de nieve de todos
export const SNOW_EACH = 3; // puñados por persona por día

const newId = () => randomBytes(6).toString('base64url');
const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);

function fromHash(arr) {
  const o = {};
  for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1];
  return o;
}

// Separa la presencia en los que siguen acá y los que ya se fueron (sin latido hace más de PRESENCE_MS).
function splitPresence(flat, now) {
  const fresh = [];
  const stale = [];
  for (let i = 0; i < flat.length; i += 2) {
    let o = null;
    try { o = JSON.parse(flat[i + 1]); } catch { o = null; }
    if (o && o.at && now - o.at <= PRESENCE_MS) fresh.push([flat[i], o]);
    else stale.push(flat[i]);
  }
  return { fresh, stale };
}

export function createStore(kv, { push: pushOpts } = {}) {
  const push = createPush(kv, pushOpts);
  let later = null; // en Vercel: lo que puede terminar después de responder
  const featuredById = new Map(FEATURED.map((f) => [f.id, f]));
  const retired = new Set(RETIRED.map((r) => r.id));

  function toPublic(h, id) {
    if (!h || !h.data || retired.has(id)) return null;
    const d = JSON.parse(h.data);
    const f = featuredById.get(id);
    return {
      ...d,
      ...(f || {}),
      id,
      photo: f ? f.photo : d.hasPhoto ? `/api/photos/${id}${d.photoV ? `?v=${d.photoV}` : ''}` : null,
      candles: Number(h.candles) || 0,
      flowers: Number(h.flowers) || 0,
      gifts: Number(h.gifts) || 0,
      glow: Number(h.glow) || 0,
      streak: Number(h.streak) || (Number(h.candles) > 0 ? 1 : 0),
      thankedAt: Number(h.thankedAt) || null,
      guestbookCount: Number(h.gb) || 0,
      lastGifts: h.lastGifts ? JSON.parse(h.lastGifts) : [],
      giftCounts: Object.fromEntries(Object.keys(h).filter((k) => k.startsWith('gc:')).map((k) => [k.slice(3), Number(h[k]) || 0])),
      extraPhotos: f?.extraPhotos || Array.from({ length: Number(h.xp) || 0 }, (_, i) => `/api/photos/${id}/${i + 1}`),
      voice: h.voice ? `/api/voices/${id}?v=${h.voice}` : null,
      eternal: h.eternal ? JSON.parse(h.eternal) : null,
      bg: h.bg || 'crema',
      gathering: Number(h.gathering) > Date.now() - 3 * 3600_000 ? Number(h.gathering) : null,
      diaryCount: Number(h.dc) || 0,
      // Visitas: una por visitante por día (total y las de hoy).
      visits: Number(h.visits) || 0,
      visitsToday: h.vday === today() ? Number(h.vt) || 0 : 0,
      ogCard: h.og ? `/api/og/${id}?v=${h.og}` : null,
    };
  }

  let featuredReady = false;
  async function ensureFeatured() {
    if (featuredReady) return;
    const cmds = [];
    for (const f of FEATURED) {
      cmds.push(['HSETNX', `${P}m:${f.id}`, 'data', JSON.stringify({ slot: f.slot, createdAt: 0, featured: true })]);
      cmds.push(['ZADD', `${P}ids`, '0', f.id]);
      if (f.slot >= 0) cmds.push(['HSETNX', `${P}slots`, String(f.slot), f.id]);
    }
    if (cmds.length) await kv.pipeline(cmds);
    // Las que ya no van: fuera de la lista y su lugar, libre (sólo si sigue siendo suyo).
    for (const r of RETIRED) {
      const [, who] = await kv.pipeline([['ZREM', `${P}ids`, r.id], ['HGET', `${P}slots`, String(r.slot)]]);
      if (who === r.id) await kv.cmd('HDEL', `${P}slots`, String(r.slot));
    }
    featuredReady = true;
  }

  async function event(type, m, visitor, extra = {}) {
    const seq = await kv.cmd('INCR', `${P}seq`);
    const ev = { seq, type, memorialId: m.id, petName: m.name, visitor: visitor || 'Alguien', at: Date.now(), c: m.candles, f: m.flowers, ...extra };
    // Los recuerdos no se recortan: limitar la lectura no debe borrar el historial.
    await kv.cmd('LPUSH', `${P}ev`, JSON.stringify(ev));
  }

  const getRaw = async (id) => fromHash(await kv.cmd('HGETALL', `${P}m:${id}`));

  // true la primera vez del día; false si ya lo hizo hoy.
  async function onceToday(action, sid, id) {
    const r = await kv.cmd('SET', `${P}d:${action}:${sid || 'anon'}:${id}:${today()}`, '1', 'NX', 'EX', String(DAY_TTL));
    return r === 'OK';
  }

  // Suma Glow a la mascota de quien hace el gesto (si demuestra que es suya con su token).
  async function grantGlow(targetId, kind, who, bonus = 0) {
    const toId = who.glowTo;
    if (!toId || !who.glowToken) return { gained: 0, to: null };
    const h = toId === targetId ? null : await getRaw(toId);
    const own = toId === targetId;
    const ownerHash = own ? (await getRaw(targetId)).tokenHash : h?.tokenHash;
    if (!ownerHash || ownerHash !== hashToken(who.glowToken)) return { gained: 0, to: null };
    if (own && kind !== 'candle') return { gained: 0, to: null }; // a la propia sólo cuenta la vela del día
    const gained = own ? GLOW.ownCandle : GLOW[kind] + bonus;
    const total = await kv.cmd('HINCRBY', `${P}m:${toId}`, 'glow', String(gained));
    return { gained, total, to: toId };
  }

  async function country(code) {
    return /^[A-Z]{2}$/.test(code || '') ? code : null;
  }

  async function owner(id, token) {
    const h = await getRaw(id);
    if (!h.data) return { error: 'not_found' };
    if (!token || !h.tokenHash || h.tokenHash !== hashToken(token)) return { error: 'forbidden' };
    return { h };
  }

  async function claimSlot(wanted, id) {
    const slots = fromHash(await kv.cmd('HGETALL', `${P}slots`));
    const previous = Object.keys(slots).find((s) => slots[s] === id);
    if (previous !== undefined) return Number(previous);
    if (Number.isInteger(wanted) && wanted >= 0 && wanted < MAX_SLOT) {
      if (await kv.cmd('HSETNX', `${P}slots`, String(wanted), id)) return wanted;
      if (await kv.cmd('HGET', `${P}slots`, String(wanted)) === id) return wanted;
    }
    for (let tries = 0; tries < 6; tries++) {
      const rows = fromHash(await kv.cmd('HGETALL', `${P}slots`));
      const own = Object.keys(rows).find((s) => rows[s] === id);
      if (own !== undefined) return Number(own);
      let slot = 0;
      while (rows[slot]) slot++;
      if (slot >= MAX_SLOT) break;
      if (await kv.cmd('HSETNX', `${P}slots`, String(slot), id)) return slot;
    }
    throw Object.assign(new Error('El muro está muy concurrido. Probá de nuevo.'), { status: 409 });
  }

  const store = {
    kind: kv.kind,
    owner,
    push,
    set later(fn) { later = fn; },
    importBatch: createImporter(kv, { ensureFeatured, claimSlot, getRaw, toPublic, event }),

    async list() {
      await ensureFeatured();
      const ids = await kv.cmd('ZRANGE', `${P}ids`, '0', '-1');
      const rows = await kv.pipeline(ids.map((id) => ['HGETALL', `${P}m:${id}`]));
      return rows.map((r, i) => toPublic(fromHash(r), ids[i])).filter(Boolean);
    },

    async get(id) {
      await ensureFeatured();
      const m = toPublic(await getRaw(id), id);
      if (!m) return null;
      const [gb, gf, dy, dh, cd] = await kv.pipeline([
        ['LRANGE', `${P}gb:${id}`, '0', '99'], ['LRANGE', `${P}gf:${id}`, '0', '29'],
        ['LRANGE', `${P}dy:${id}`, '0', '49'], ['HGETALL', `${P}dh:${id}`],
        ['LRANGE', `${P}cd:${id}`, '0', '29'],
      ]);
      const hearts = fromHash(dh);
      return {
        ...m,
        guestbook: gb.map((x) => JSON.parse(x)),
        giftList: gf.map((x) => JSON.parse(x)),
        candleList: (cd || []).map((x) => JSON.parse(x)),
        diary: dy.map((x) => { const p = JSON.parse(x); return { ...p, hearts: Number(hearts[p.id]) || 0 }; }),
      };
    },

    async create(input, photo, visitor, pendingGlow = 0) {
      const id = newId();
      const token = randomBytes(18).toString('base64url');
      const slot = await claimSlot(input.slot, id);
      const data = {
        slot,
        name: input.name,
        species: input.species,
        message: input.message,
        birthday: input.birthday,
        passedDay: input.passedDay,
        look: input.look || null,
        hue: Math.floor(Math.random() * 360),
        hasPhoto: !!photo,
        createdAt: Date.now(),
      };
      // El Glow que la persona juntó antes de sumar a su mascota la estaba esperando (con tope).
      const glow = Math.max(0, Math.min(60, Number(pendingGlow) || 0));
      const day = today();
      const cmds = [
        ['HSET', `${P}m:${id}`, 'data', JSON.stringify(data), 'candles', '1', 'flowers', '0', 'gb', '0', 'gifts', '0', 'glow', String(glow), 'streak', '1', 'lastCandleDay', day, 'tokenHash', hashToken(token)],
        ['ZADD', `${P}ids`, String(data.createdAt), id],
        ['LPUSH', `${P}cd:${id}`, JSON.stringify({ who: visitor || 'Su familia', country: null, at: data.createdAt })],
      ];
      if (photo) cmds.push(['SET', `${P}photo:${id}`, JSON.stringify({ t: photo.type, d: photo.bytes.toString('base64') })]);
      await kv.pipeline(cmds);
      const memorial = toPublic(await getRaw(id), id);
      await event('created', memorial, visitor);
      return { memorial, editToken: token };
    },

    async remove(id, token) {
      if (FEATURED_IDS.has(id)) return 'forbidden';
      const h = await getRaw(id);
      if (!h.data) return 'not_found';
      if (!h.tokenHash || h.tokenHash !== hashToken(token || '')) return 'forbidden';
      const { slot } = JSON.parse(h.data);
      await kv.pipeline([
        ['DEL', `${P}m:${id}`, `${P}photo:${id}`, `${P}gb:${id}`, `${P}gf:${id}`, `${P}cd:${id}`, `${P}dy:${id}`, `${P}dh:${id}`, `${P}voice:${id}`, `${P}photo:${id}:1`, `${P}photo:${id}:2`, `${P}photo:${id}:3`, `${P}pushm:${id}`],
        ['ZREM', `${P}ids`, id],
        ['HDEL', `${P}slots`, String(slot)],
      ]);
      return 'ok';
    },

    async candle(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (!(await onceToday('c', who.sid, id))) return { memorial: toPublic(h, id), already: true };
      const first = (Number(h.candles) || 0) === 0;
      await kv.cmd('HINCRBY', `${P}m:${id}`, 'candles', '1');
      const glow = await grantGlow(id, 'candle', who, first ? GLOW.firstLight : 0);
      const code = await country(who.country);
      const day = today();
      const yest = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
      const prevDay = h.lastCandleDay || '';
      const curStreak = Number(h.streak) || 0;
      const newStreak = prevDay === day ? Math.max(1, curStreak) : prevDay === yest ? curStreak + 1 : 1;
      const cEntry = { who: who.visitor || 'Alguien', country: code, at: Date.now() };
      const night = [
        ['INCR', `${P}night:${day}`], ['EXPIRE', `${P}night:${day}`, String(DAY_TTL * 2)],
        ['HSET', `${P}m:${id}`, 'streak', String(newStreak), 'lastCandleDay', day],
        ['LPUSH', `${P}cd:${id}`, JSON.stringify(cEntry)],
      ];
      if (code) night.push(['SADD', `${P}nco:${day}`, code], ['EXPIRE', `${P}nco:${day}`, String(DAY_TTL * 2)]);
      await kv.pipeline(night);
      if (who.ref) await kv.cmd('INCR', `${P}ref:${who.ref}`);
      const memorial = toPublic(await getRaw(id), id);
      await event('candle', memorial, who.visitor, code ? { country: code } : {});
      const told = push.candle(memorial, who).catch(() => 0);
      if (later) later(told); else await told;
      return { memorial, glow, firstLight: first };
    },

    // Alguien abrió su obituario: cuenta una visita por persona por día.
    async visit(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (await onceToday('v', who.sid, id)) {
        const day = today();
        if (h.vday === day) await kv.pipeline([['HINCRBY', `${P}m:${id}`, 'visits', '1'], ['HINCRBY', `${P}m:${id}`, 'vt', '1']]);
        else await kv.pipeline([['HINCRBY', `${P}m:${id}`, 'visits', '1'], ['HSET', `${P}m:${id}`, 'vt', '1', 'vday', day]]);
      }
      const m = toPublic(await getRaw(id), id);
      return { visits: m.visits, visitsToday: m.visitsToday };
    },

    async flower(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (!(await onceToday('f', who.sid, id))) return { memorial: toPublic(h, id), already: true };
      await kv.cmd('HINCRBY', `${P}m:${id}`, 'flowers', '1');
      const glow = await grantGlow(id, 'flower', who);
      const memorial = toPublic(await getRaw(id), id);
      await event('flower', memorial, who.visitor);
      return { memorial, glow };
    },

    async gift(id, who, gift) {
      await ensureFeatured();
      if (!GIFT_SET.has(gift)) throw Object.assign(new Error('Ese regalito no existe.'), { status: 400 });
      const h = await getRaw(id);
      if (!h.data) return null;
      if (!(await onceToday('g', who.sid, id))) return { memorial: toPublic(h, id), already: true };
      const entry = { gift, who: who.visitor || 'Alguien', at: Date.now() };
      const last = [gift.split(' ')[0], ...(h.lastGifts ? JSON.parse(h.lastGifts) : [])].slice(0, 5);
      await kv.pipeline([
        ['LPUSH', `${P}gf:${id}`, JSON.stringify(entry)],
        ['HINCRBY', `${P}m:${id}`, 'gifts', '1'],
        // Cuántos de cada regalito (para la repisa: "🦴 ×2").
        ['HINCRBY', `${P}m:${id}`, `gc:${gift.split(' ')[0]}`, '1'],
        ['HSET', `${P}m:${id}`, 'lastGifts', JSON.stringify(last)],
      ]);
      const glow = await grantGlow(id, 'gift', who);
      const memorial = toPublic(await getRaw(id), id);
      await event('gift', memorial, who.visitor, { gift });
      return { memorial, glow };
    },

    async hug(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (!(await onceToday('h', who.sid, id))) return { memorial: toPublic(h, id), already: true };
      const glow = await grantGlow(id, 'hug', who);
      const memorial = toPublic(h, id);
      await event('hug', memorial, who.visitor);
      return { memorial, glow };
    },

    async sign(id, entry, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (JSON.parse(h.data).gbClosed) throw Object.assign(new Error('La familia cerró el libro de visitas de esta huellita.'), { status: 403 });
      const e = { id: newId(), name: entry.name, text: entry.text, at: Date.now() };
      await kv.pipeline([
        ['LPUSH', `${P}gb:${id}`, JSON.stringify(e)],
        ['HINCRBY', `${P}m:${id}`, 'gb', '1'],
      ]);
      const glow = (await onceToday('w', who.sid, id)) ? await grantGlow(id, 'words', who) : { gained: 0, to: null };
      await event('guestbook', toPublic(h, id), entry.name);
      return { entry: e, glow };
    },

    // ---------- dueños: editar, más fotos, voz, diario, encuentro, fondo ----------
    async edit(id, token, patch, photo) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      const data = JSON.parse(o.h.data);
      for (const k of ['name', 'message', 'birthday', 'passedDay', 'species', 'look', 'gbClosed']) if (patch[k] !== undefined) data[k] = patch[k];
      const cmds = [];
      if (photo) {
        data.hasPhoto = true;
        data.photoV = (data.photoV || 0) + 1;
        cmds.push(['SET', `${P}photo:${id}`, JSON.stringify({ t: photo.type, d: photo.bytes.toString('base64') })]);
      }
      cmds.push(['HSET', `${P}m:${id}`, 'data', JSON.stringify(data)]);
      if (patch.bg && BACKGROUND_IDS.has(patch.bg)) cmds.push(['HSET', `${P}m:${id}`, 'bg', patch.bg]);
      await kv.pipeline(cmds);
      return toPublic(await getRaw(id), id);
    },

    async deleteGuestbook(id, token, entryId) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      const rawList = await kv.cmd('LRANGE', `${P}gb:${id}`, '0', '99');
      const target = rawList.find((x) => {
        try { return JSON.parse(x).id === entryId; } catch { return false; }
      });
      if (target) {
        const nextCount = Math.max(0, rawList.filter((x) => x !== target).length);
        await kv.pipeline([
          ['LREM', `${P}gb:${id}`, '1', target],
          ['HSET', `${P}m:${id}`, 'gb', String(nextCount)],
        ]);
      }
      return toPublic(await getRaw(id), id);
    },

    async thankCandles(id, token) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      if (!(await onceToday('th', token.slice(0, 12), id))) return { memorial: toPublic(o.h, id), already: true };
      const now = Date.now();
      await kv.cmd('HSET', `${P}m:${id}`, 'thankedAt', String(now));
      const memorial = toPublic(await getRaw(id), id);
      await event('thanks', memorial, 'La familia');
      return { memorial };
    },

    async report({ kind, targetId, subId, reason, sid }) {
      const entry = { id: newId(), kind: kind || 'memorial', targetId: targetId || '', subId: subId || null, reason: reason || '', sid: sid || null, at: Date.now() };
      await kv.cmd('LPUSH', `${P}rep`, JSON.stringify(entry));
      return { ok: true, id: entry.id };
    },

    // Imagen para la vista previa al compartir (la arma el navegador de la familia).
    async setOg(id, token, img) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      await kv.pipeline([['SET', `${P}og:${id}`, JSON.stringify({ t: img.type, d: img.bytes.toString('base64') })], ['HINCRBY', `${P}m:${id}`, 'og', '1']]);
      return toPublic(await getRaw(id), id);
    },

    async og(id) {
      const raw = await kv.cmd('GET', `${P}og:${id}`);
      if (!raw) return null;
      const { t, d } = JSON.parse(raw);
      return { type: t, bytes: Buffer.from(d, 'base64') };
    },

    // "Pasá la luz": cuántas velas se encendieron gracias a los links que compartió alguien.
    async refCount(code) {
      return Number(await kv.cmd('GET', `${P}ref:${code}`)) || 0;
    },

    async addPhoto(id, token, photo) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      const n = Number(o.h.xp) || 0;
      if (n >= 3) return 'full';
      await kv.pipeline([['SET', `${P}photo:${id}:${n + 1}`, JSON.stringify({ t: photo.type, d: photo.bytes.toString('base64') })], ['HSET', `${P}m:${id}`, 'xp', String(n + 1)]]);
      return toPublic(await getRaw(id), id);
    },

    async extraPhoto(id, n) {
      const raw = await kv.cmd('GET', `${P}photo:${id}:${n}`);
      if (!raw) return null;
      const { t, d } = JSON.parse(raw);
      return { type: t, bytes: Buffer.from(d, 'base64') };
    },

    async setVoice(id, token, audio) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      if (!audio) {
        await kv.pipeline([['DEL', `${P}voice:${id}`], ['HDEL', `${P}m:${id}`, 'voice']]);
      } else {
        await kv.pipeline([['SET', `${P}voice:${id}`, JSON.stringify({ t: audio.type, d: audio.bytes.toString('base64') })], ['HSET', `${P}m:${id}`, 'voice', String(Date.now())]]);
      }
      return toPublic(await getRaw(id), id);
    },

    async voice(id) {
      const raw = await kv.cmd('GET', `${P}voice:${id}`);
      if (!raw) return null;
      const { t, d } = JSON.parse(raw);
      return { type: t, bytes: Buffer.from(d, 'base64') };
    },

    async addDiary(id, token, page) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      const e = { id: newId(), text: page.text, prompt: page.prompt || null, at: Date.now() };
      await kv.pipeline([['LPUSH', `${P}dy:${id}`, JSON.stringify(e)], ['HINCRBY', `${P}m:${id}`, 'dc', '1']]);
      await event('diary', toPublic(o.h, id), 'La familia');
      return e;
    },

    async heartDiary(id, pageId, sid) {
      if (!(await onceToday('dh', sid, `${id}:${pageId}`))) return { already: true };
      const n = await kv.cmd('HINCRBY', `${P}dh:${id}`, pageId, '1');
      return { hearts: n };
    },

    async setGathering(id, token, at) {
      const o = await owner(id, token);
      if (o.error) return o.error;
      if (at) await kv.cmd('HSET', `${P}m:${id}`, 'gathering', String(at));
      else await kv.cmd('HDEL', `${P}m:${id}`, 'gathering');
      return toPublic(await getRaw(id), id);
    },

    // Luz eterna: cualquiera puede encenderla (como un regalo) y queda para siempre.
    async eternal(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (h.eternal) return { memorial: toPublic(h, id), already: true };
      await kv.cmd('HSET', `${P}m:${id}`, 'eternal', JSON.stringify({ by: who.visitor || 'Alguien', at: Date.now() }));
      const memorial = toPublic(await getRaw(id), id);
      await event('eternal', memorial, who.visitor);
      return { memorial };
    },

    // La ofrenda central: las huellitas que alguien puso hoy pasan una por una.
    async toAltar(id, who) {
      await ensureFeatured();
      const h = await getRaw(id);
      if (!h.data) return null;
      if (!(await onceToday('al', who.sid, 'any'))) return { memorial: toPublic(h, id), already: true };
      const k = `${P}altar:${today()}`;
      await kv.pipeline([['ZADD', k, String(Date.now()), id], ['EXPIRE', k, String(DAY_TTL * 2)]]);
      const memorial = toPublic(h, id);
      await event('altar', memorial, who.visitor);
      return { memorial };
    },

    async altar() {
      return kv.cmd('ZRANGE', `${P}altar:${today()}`, '0', '-1');
    },

    // Tableros de notas: frasco de gracias ("jar") y palabras de consuelo ("comfort").
    async boardAdd(name, text, who) {
      const e = { text, who: who || 'Alguien', at: Date.now() };
      const [, n] = await kv.pipeline([['LPUSH', `${P}${name}`, JSON.stringify(e)], ['INCR', `${P}${name}n`]]);
      return { entry: e, count: n };
    },

    async board(name) {
      const [list, n] = await kv.pipeline([['LRANGE', `${P}${name}`, '0', '59'], ['GET', `${P}${name}n`]]);
      return { notes: list.map((x) => JSON.parse(x)), count: Number(n) || 0 };
    },

    async photo(id) {
      const raw = await kv.cmd('GET', `${P}photo:${id}`);
      if (!raw) return null;
      const { t, d } = JSON.parse(raw);
      return { type: t, bytes: Buffer.from(d, 'base64') };
    },

    async events(since) {
      const [list, seq] = await kv.pipeline([['LRANGE', `${P}ev`, '0', '19'], ['GET', `${P}seq`]]);
      return { events: list.map((x) => JSON.parse(x)).filter((e) => e.seq > since).reverse(), seq: Number(seq) || 0 };
    },

    // Latido: guarda dónde está cada visitante y devuelve a los demás para dibujarlos en el jardín.
    // Si viene `since`, también devuelve lo que pasó desde entonces (así hay un solo pedido periódico).
    // Toda la presencia vive en un solo HASH (sid -> JSON con `at`): 3 comandos por latido.
    async touch(sid, info = {}, since = null) {
      const now = Date.now();
      const cmds = [];
      if (sid) {
        const say = SAYINGS.includes(info.say) ? info.say : null;
        const emote = EMOTES.includes(info.emote) ? info.emote : null;
        const pos = {
          name: info.name || 'Alguien',
          x: Number.isFinite(info.x) ? Math.round(info.x * 100) / 100 : 0,
          z: Number.isFinite(info.z) ? Math.round(info.z * 100) / 100 : 24,
          ry: Number.isFinite(info.ry) ? Math.round(info.ry * 100) / 100 : 0,
          hue: Number.isFinite(info.hue) ? ((Math.round(info.hue) % 1440) + 1440) % 1440 : 30,
          say,
          emote,
          gestureAt: say || emote ? now : 0,
          country: info.country || null,
          pet: info.pet || null,
          fl: Number.isInteger(info.fl) && info.fl >= 0 && info.fl < 99 ? info.fl : 0,
          at: now,
        };
        cmds.push(['HSET', `${P}pres`, sid, JSON.stringify(pos)]);
      }
      cmds.push(['HGETALL', `${P}pres`]);
      const withEvents = Number.isInteger(since) && since >= 0;
      if (withEvents) cmds.push(['GET', `${P}seq`]);
      const r = await kv.pipeline(cmds);
      const { fresh, stale } = splitPresence(r[sid ? 1 : 0], now);
      const others = [];
      for (const [k, o] of fresh) {
        if (k === sid || others.length >= 40) continue;
        const { at, ...rest } = o;
        void at;
        others.push({ sid: k.slice(0, 8), ...rest });
      }
      const out = { here: fresh.filter(([k]) => k !== sid).length + (sid ? 1 : 0), others };
      // Limpieza de quienes se fueron y, sólo si hay novedades, los eventos.
      const more = [];
      if (stale.length) more.push(['HDEL', `${P}pres`, ...stale]);
      // Tope de presencia: si alguien inunda con sids inventados, los nuevos no se guardan.
      if (sid && fresh.length > MAX_PRESENT && !fresh.slice(0, MAX_PRESENT).some(([k]) => k === sid)) more.push(['HDEL', `${P}pres`, sid]);
      const seq = withEvents ? Number(r[r.length - 1]) || 0 : 0;
      if (withEvents && seq > since) more.push(['LRANGE', `${P}ev`, '0', '19']);
      const x = more.length ? await kv.pipeline(more) : [];
      if (withEvents) {
        const list = seq > since ? x[x.length - 1] : [];
        out.seq = seq;
        out.events = list.map((e) => JSON.parse(e)).filter((e) => e.seq > since).reverse();
      }
      return out;
    },

    async here() {
      const { fresh } = splitPresence(await kv.cmd('HGETALL', `${P}pres`), Date.now());
      return fresh.length;
    },

    async night() {
      const day = today();
      const [c, n] = await kv.pipeline([['GET', `${P}night:${day}`], ['SCARD', `${P}nco:${day}`]]);
      return { candles: Number(c) || 0, countries: Number(n) || 0 };
    },

    // El muñeco de nieve de todos (modo Navidad): se arma con los puñados de nieve que suma cada visitante en el
    // día (hasta SNOW_EACH por persona); SNOW_GOAL puñados lo terminan. Cada día amanece uno nuevo.
    async snowman() {
      return { n: Number(await kv.cmd('GET', `${P}snow:${today()}`)) || 0, goal: SNOW_GOAL };
    },
    async snowmanAdd(sid) {
      const day = today();
      const mk = `${P}snp:${sid}:${day}`;
      const [mine] = await kv.pipeline([['INCR', mk], ['EXPIRE', mk, String(DAY_TTL)]]);
      if (mine > SNOW_EACH) return { ...(await store.snowman()), mine: SNOW_EACH, already: true };
      const k = `${P}snow:${day}`;
      const [n] = await kv.pipeline([['INCR', k], ['EXPIRE', k, String(DAY_TTL)]]);
      return { n, goal: SNOW_GOAL, mine };
    },

    jarAdd: (text, who) => store.boardAdd('jar', text, who),
    jar: () => store.board('jar'),

    // true si se pasó del límite de `max` envíos por minuto para esa clave.
    async limited(key, max) {
      const k = `${P}rl:${key}:${Math.floor(Date.now() / 60_000)}`;
      const [n] = await kv.pipeline([['INCR', k], ['EXPIRE', k, '70']]);
      return n > max;
    },
  };
  return store;
}
