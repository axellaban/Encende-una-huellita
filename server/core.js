// La API, independiente del servidor: la usan el servidor local (server/index.js) y la función de Vercel (api/handler.js).
// Recibe un pedido simplificado y devuelve { status, json } o { status, bytes, type, cache }.

import { allowed } from './plans.js';
import { cleanLook } from './looks.js';
import { FEATURED_IDS } from './seed.js';
import { cleanEndpoint } from './push.js';

export const MAX_BODY = 3.5 * 1024 * 1024;
const MAX_AUDIO = 600 * 1024;
const MAX_PHOTO = 1.5 * 1024 * 1024;

const ok = (json, status = 200) => ({ status, json });
const fail = (status, error) => ({ status, json: { error } });

export function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// Filtro básico de moderación: rechaza insultos agresivos, agravios y enlaces de spam.
const BAD_WORDS = /\b(put[oa]s?|mierdas?|carajo|pelotud[oa]s?|bolud[oa]s?|imb[eé]cil(?:es)?|est[uú]pid[oa]s?|pendej[oa]s?|forr[oa]s?|concha|vergas?|pijas?|ortos?|maric[oó]n(?:es)?|trolos?|matate|m[aá]tate|suicidate|hdp|hij[oa]s?\s+de\s+puta|porno|viagra|casino)\b/i;
const SPAM_LINK = /(https?:\/\/|www\.[a-z0-9-]+\.[a-z]{2,}|\b(?:bit\.ly|t\.me|tinyurl\.com)\/)/i;

export function checkModeration(...texts) {
  for (const raw of texts) {
    if (typeof raw !== 'string' || !raw) continue;
    const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (BAD_WORDS.test(raw) || BAD_WORDS.test(norm) || SPAM_LINK.test(raw)) {
      return 'Cuidemos que el jardín sea un lugar amable y respetuoso 🤍';
    }
  }
  return null;
}

export function validateMemorial(body) {
  const name = cleanText(body.name, 30);
  if (!name) return { error: 'Contanos su nombre.' };
  const species = ['perro', 'gato', 'otro'].includes(body.species) ? body.species : 'otro';
  const birthday = MMDD.test(body.birthday || '') ? body.birthday : null;
  const passedDay = MMDD.test(body.passedDay || '') ? body.passedDay : null;
  const message = cleanText(body.message, 200);
  const modErr = checkModeration(name, message);
  if (modErr) return { error: modErr };
  const slot = Number.isInteger(body.slot) ? body.slot : undefined;
  return { name, species, birthday, passedDay, message, slot, look: cleanLook(body.look) };
}

export function parseAudioUrl(s) {
  const m = typeof s === 'string' && s.match(/^data:audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)(?:;codecs=[\w.,-]+)?;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  return { bytes: Buffer.from(m[2], 'base64'), type: `audio/${m[1]}` };
}

export function parseDataUrl(s) {
  const m = typeof s === 'string' && s.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const bytes = Buffer.from(m[2], 'base64');
  const sig = {
    jpeg: bytes[0] === 0xff && bytes[1] === 0xd8,
    png: bytes[0] === 0x89 && bytes[1] === 0x50,
    webp: bytes.subarray(8, 12).toString('ascii') === 'WEBP',
  };
  if (!sig[m[1]]) return null;
  return { bytes, type: `image/${m[1]}` };
}

// El espíritu que alguien está paseando (para que los demás lo vean caminar a su lado).
function cleanPet(p) {
  if (!p || typeof p !== 'object') return null;
  const n = cleanText(p.n, 30);
  if (!n) return null;
  const look = cleanLook(p) || {};
  // Las destacadas (Luca, Alf) mandan su id: su aspecto exacto sale del código (seed.js) y no entra en cleanLook.
  const star = FEATURED_IDS.has(p.id) ? { id: p.id } : {};
  return { n, sp: ['perro', 'gato', 'otro'].includes(p.sp) ? p.sp : 'perro', ...star, ...look };
}

const countryOf = (req) => {
  const c = (req.header('x-vercel-ip-country') || '').toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : null;
};

function whoFrom(body, req) {
  return {
    sid: cleanText(body.sid, 40) || null,
    visitor: cleanText(body.visitor, 40) || 'Alguien',
    glowTo: /^[\w-]{3,24}$/.test(body.glowTo || '') ? body.glowTo : null,
    glowToken: typeof body.glowToken === 'string' ? body.glowToken.slice(0, 64) : null,
    country: countryOf(req),
    // Código de quien compartió el link por el que llegó esta persona ("Pasá la luz").
    ref: /^[a-z0-9]{6,12}$/.test(body.ref || '') ? body.ref : null,
  };
}

/**
 * @param {{method:string, path:string, ip:string, header:(n:string)=>string|null, json:()=>Promise<any>}} req
 * @param {ReturnType<import('./store.js').createStore>} store
 */
export async function handleApi(req, store) {
  const { method, path, ip } = req;

  if (path === '/api/health') return ok({ ok: true, storage: store.kind });

  if (path === '/api/import' && method === 'POST') {
    if (await store.limited(`im:${ip}`, 80)) return fail(429, 'Estamos guardando muchos recuerdos. Esperá un minuto y volvé a intentar.');
    return ok(await store.importBatch(await req.json(), ip));
  }

  if (path === '/api/memorials' && method === 'GET') {
    const memorials = await store.list();
    return ok({
      memorials,
      stats: {
        memorials: memorials.length,
        candles: memorials.reduce((a, m) => a + m.candles, 0),
        flowers: memorials.reduce((a, m) => a + m.flowers, 0),
      },
    });
  }

  if (path === '/api/memorials' && method === 'POST') {
    const body = await req.json();
    const input = validateMemorial(body);
    if (input.error) return fail(400, input.error);
    let photo = null;
    if (body.photo) {
      photo = parseDataUrl(body.photo);
      if (!photo) return fail(400, 'La foto tiene un formato no soportado (usá JPG, PNG o WebP).');
      if (photo.bytes.length > MAX_PHOTO) return fail(400, 'La foto es demasiado grande.');
    }
    if (await store.limited(`c:${ip}`, 12)) return fail(429, 'Demasiados intentos. Probá en un minuto.');
    return ok(await store.create(input, photo, cleanText(body.visitor, 40), body.pendingGlow), 201);
  }

  let m = path.match(/^\/api\/photos\/([\w-]{3,24})\/([1-3])$/);
  if (m && (method === 'GET' || method === 'HEAD')) {
    const p = await store.extraPhoto(m[1], m[2]);
    if (!p) return fail(404, 'No encontrada');
    return { status: 200, bytes: p.bytes, type: p.type, cache: 'public, max-age=31536000, s-maxage=31536000, immutable' };
  }
  m = path.match(/^\/api\/voices\/([\w-]{3,24})$/);
  if (m && (method === 'GET' || method === 'HEAD')) {
    const p = await store.voice(m[1]);
    if (!p) return fail(404, 'No encontrada');
    return { status: 200, bytes: p.bytes, type: p.type, cache: 'public, max-age=31536000, s-maxage=31536000, immutable' };
  }

  m = path.match(/^\/api\/og\/([\w-]{3,24})$/);
  if (m && (method === 'GET' || method === 'HEAD')) {
    const p = await store.og(m[1]);
    if (!p) return fail(404, 'No encontrada');
    return { status: 200, bytes: p.bytes, type: p.type, cache: 'public, max-age=31536000, s-maxage=31536000, immutable' };
  }

  m = path.match(/^\/api\/ref\/([a-z0-9]{6,12})$/);
  if (m && method === 'GET') return ok({ n: await store.refCount(m[1]) });

  m = path.match(/^\/api\/photos\/([\w-]{3,24})$/);
  if (m && (method === 'GET' || method === 'HEAD')) {
    const p = await store.photo(m[1]);
    if (!p) return fail(404, 'No encontrada');
    return { status: 200, bytes: p.bytes, type: p.type, cache: 'public, max-age=31536000, s-maxage=31536000, immutable' };
  }

  // ---------- herramientas de dueños (token en X-Edit-Token) ----------
  m = path.match(/^\/api\/memorials\/([\w-]{3,24})\/(edit|photos|voice|diary|gathering|og|del-gb|thanks)$/);
  if (m && method === 'POST') {
    const [, id, what] = m;
    if (await store.limited(`o:${ip}`, 20)) return fail(429, 'Más despacio, por favor 🤍');
    const token = req.header('x-edit-token');
    const body = await req.json();
    const err = (r) => (r === 'not_found' ? fail(404, 'No encontramos esa huellita.') : r === 'forbidden' ? fail(403, 'Sólo la familia de esta huellita puede hacer esto.') : null);
    let r;
    if (what === 'edit') {
      const patch = {};
      if (body.name !== undefined) {
        patch.name = cleanText(body.name, 30);
        if (!patch.name) return fail(400, 'Contanos su nombre.');
      }
      if (body.message !== undefined) patch.message = cleanText(body.message, 200);
      const modErr = checkModeration(patch.name, patch.message);
      if (modErr) return fail(400, modErr);
      if (body.look !== undefined) patch.look = cleanLook(body.look);
      if (body.gbClosed !== undefined) patch.gbClosed = !!body.gbClosed;
      if (body.species !== undefined && ['perro', 'gato', 'otro'].includes(body.species)) patch.species = body.species;
      for (const k of ['birthday', 'passedDay']) if (body[k] !== undefined) patch[k] = MMDD.test(body[k] || '') ? body[k] : null;
      if (body.bg !== undefined) {
        if (!allowed('backgrounds')) return fail(402, 'Este fondo es especial.');
        patch.bg = cleanText(body.bg, 20);
      }
      let photo = null;
      if (body.photo) {
        photo = parseDataUrl(body.photo);
        if (!photo || photo.bytes.length > MAX_PHOTO) return fail(400, 'Esa foto no funcionó. Probá con otra.');
      }
      r = await store.edit(id, token, patch, photo);
    }
    if (what === 'del-gb') {
      const entryId = cleanText(body.entryId, 40);
      if (!entryId) return fail(400, 'Elegí qué firma borrar.');
      r = await store.deleteGuestbook(id, token, entryId);
    }
    if (what === 'thanks') {
      r = await store.thankCandles(id, token);
    }
    if (what === 'og') {
      const img = parseDataUrl(body.image);
      if (!img || img.type !== 'image/jpeg' || img.bytes.length > 500 * 1024) return fail(400, 'Esa imagen no funcionó.');
      r = await store.setOg(id, token, img);
    }
    if (what === 'photos') {
      if (!allowed('extraPhotos')) return fail(402, 'Más fotos es parte del plan familiar.');
      const photo = parseDataUrl(body.photo);
      if (!photo || photo.bytes.length > MAX_PHOTO) return fail(400, 'Esa foto no funcionó. Probá con otra.');
      r = await store.addPhoto(id, token, photo);
      if (r === 'full') return fail(400, 'Ya tiene 4 fotos.');
    }
    if (what === 'voice') {
      if (!allowed('voice')) return fail(402, 'Su voz es parte del plan familiar.');
      let audio = null;
      if (body.audio) {
        audio = parseAudioUrl(body.audio);
        if (!audio) return fail(400, 'Ese sonido no funcionó. Probá con otro.');
        if (audio.bytes.length > MAX_AUDIO) return fail(400, 'El sonido es muy largo. Que sea corto (unos 10 segundos).');
      }
      r = await store.setVoice(id, token, audio);
    }
    if (what === 'diary') {
      if (!allowed('diaryPages')) return fail(402, 'Más páginas es parte del plan familiar.');
      const text = cleanText(body.text, 1200);
      if (text.length < 2) return fail(400, 'Escribí unas palabras.');
      const modErr = checkModeration(text);
      if (modErr) return fail(400, modErr);
      r = await store.addDiary(id, token, { text, prompt: cleanText(body.prompt, 120) || null });
    }
    if (what === 'gathering') {
      if (!allowed('gatherings')) return fail(402, 'Los encuentros son parte del plan familiar.');
      const at = body.at ? Number(body.at) : null;
      if (at && (at < Date.now() - 60_000 || at > Date.now() + 31 * 86400_000)) return fail(400, 'Elegí una hora dentro de los próximos 30 días.');
      r = await store.setGathering(id, token, at);
    }
    return err(r) || ok(r);
  }
  m = path.match(/^\/api\/memorials\/([\w-]{3,24})\/diary\/([\w-]{3,24})\/heart$/);
  if (m && method === 'POST') {
    const body = await req.json();
    return ok(await store.heartDiary(m[1], m[2], cleanText(body.sid, 40)));
  }

  m = path.match(/^\/api\/memorials\/([\w-]{3,24})(?:\/(candle|flower|guestbook|gift|hug|eternal|altar|visit))?$/);
  if (m) {
    const [, id, action] = m;
    if (!action && method === 'GET') {
      const mem = await store.get(id);
      return mem ? ok(mem) : fail(404, 'No encontramos esa huellita.');
    }
    if (!action && method === 'DELETE') {
      const r = await store.remove(id, req.header('x-edit-token'));
      if (r === 'not_found') return fail(404, 'No encontramos esa huellita.');
      if (r === 'forbidden') return fail(403, 'Sólo quien creó esta huellita puede quitarla.');
      return ok({ ok: true });
    }
    if (action && method === 'POST') {
      // Las visitas (abrir obituarios, pasar de uno a otro) tienen su propio límite: no gastan el de los gestos.
      if (await store.limited(action === 'visit' ? `v:${ip}` : `a:${ip}`, action === 'visit' ? 150 : 40)) return fail(429, 'Más despacio, por favor 🤍');
      const body = await req.json();
      const who = whoFrom(body, req);
      let r;
      if (action === 'candle') r = await store.candle(id, who);
      if (action === 'flower') r = await store.flower(id, who);
      if (action === 'visit') r = await store.visit(id, who);
      if (action === 'hug') r = await store.hug(id, who);
      if (action === 'gift') r = await store.gift(id, who, cleanText(body.gift, 40));
      if (action === 'eternal') {
        if (!allowed('eternalLight')) return fail(402, 'La luz eterna es un regalo especial.');
        r = await store.eternal(id, who);
      }
      if (action === 'altar') {
        if (!allowed('altarSpotlight')) return fail(402, 'El lugar en la ofrenda es especial.');
        r = await store.toAltar(id, who);
      }
      if (action === 'guestbook') {
        const text = cleanText(body.text, 280);
        if (!text) return fail(400, 'Escribí unas palabras.');
        const name = cleanText(body.name, 40) || who.visitor;
        const modErr = checkModeration(text, name);
        if (modErr) return fail(400, modErr);
        r = await store.sign(id, { name, text }, who);
      }
      return r ? ok(r, action === 'guestbook' ? 201 : 200) : fail(404, 'No encontramos esa huellita.');
    }
  }

  if (path === '/api/report' && method === 'POST') {
    if (await store.limited(`rep:${ip}`, 15)) return fail(429, 'Más despacio, por favor 🤍');
    const body = await req.json();
    const kind = ['memorial', 'guestbook', 'note'].includes(body.kind) ? body.kind : 'memorial';
    const targetId = cleanText(body.targetId, 40);
    if (!targetId) return fail(400, 'Falta indicar qué querés reportar.');
    return ok(await store.report({
      kind,
      targetId,
      subId: cleanText(body.subId, 40) || null,
      reason: cleanText(body.reason, 160),
      sid: cleanText(body.sid, 40) || null,
    }), 201);
  }

  if (path === '/api/now' && method === 'POST') {
    const body = await req.json();
    const info = {
      name: cleanText(body.visitor, 40),
      x: Number(body.x), z: Number(body.z), ry: Number(body.ry), hue: Number(body.hue),
      say: cleanText(body.say, 40) || null,
      emote: cleanText(body.emote, 8) || null,
      country: countryOf(req),
      pet: cleanPet(body.pet),
      fl: Number(body.fl),
    };
    const since = Number.isInteger(body.since) && body.since >= 0 ? body.since : null;
    return ok(await store.touch(cleanText(body.sid, 40), info, since));
  }

  // ---------- recordatorios (push.js) ----------
  if (path === '/api/push' && method === 'GET') return ok({ key: await store.push.publicKey() });
  if (path === '/api/push' && method === 'POST') {
    const body = await req.json();
    const endpoint = cleanEndpoint(body.endpoint);
    if (!endpoint) return fail(400, 'Este navegador no permite recibir avisos.');
    if (await store.limited(`pu:${ip}`, 20)) return fail(429, 'Más despacio, por favor 🤍');
    const pets = (Array.isArray(body.pets) ? body.pets : []).filter((p) => typeof p === 'string' && /^[\w-]{3,24}$/.test(p));
    return ok(await store.push.subscribe({ endpoint, old: cleanEndpoint(body.old), pets, candles: body.candles !== false, sid: cleanText(body.sid, 40) || null }));
  }
  if (path === '/api/push/inbox' && method === 'POST') {
    const endpoint = cleanEndpoint((await req.json()).endpoint);
    if (!endpoint) return fail(400, 'Falta la dirección del aviso.');
    if (await store.limited(`pi:${ip}`, 60)) return fail(429, 'Más despacio, por favor 🤍');
    return ok({ list: await store.push.inbox(endpoint) });
  }
  if (path === '/api/push/daily' && method === 'GET') return ok(await store.push.daily(() => store.list()));

  if (path === '/api/night' && method === 'GET') return ok(await store.night());

  if (path === '/api/altar' && method === 'GET') return ok({ ids: await store.altar() });

  if (path === '/api/snowman' && method === 'GET') return ok(await store.snowman());
  if (path === '/api/snowman' && method === 'POST') {
    const body = await req.json();
    const sid = cleanText(body.sid, 40);
    if (!sid) return fail(400, 'Falta saber quién suma la nieve.');
    if (await store.limited(`sn:${ip}`, 12)) return fail(429, 'Más despacio, por favor 🤍');
    return ok(await store.snowmanAdd(sid), 201);
  }

  m = path.match(/^\/api\/(jar|comfort)$/);
  if (m && method === 'GET') return ok(await store.board(m[1]));
  if (m && method === 'POST') {
    const body = await req.json();
    const text = cleanText(body.text, m[1] === 'jar' ? 140 : 220);
    if (text.length < 3) return fail(400, m[1] === 'jar' ? 'Escribí por qué das las gracias.' : 'Escribí unas palabras.');
    const visitor = cleanText(body.visitor, 40);
    const modErr = checkModeration(text, visitor);
    if (modErr) return fail(400, modErr);
    if (await store.limited(`j:${ip}`, 4)) return fail(429, 'Más despacio, por favor 🤍');
    return ok(await store.boardAdd(m[1], text, visitor), 201);
  }

  return fail(404, 'Ruta desconocida');
}

// Envuelve handleApi con manejo de errores comunes.
export async function safeHandle(req, store) {
  try {
    return await handleApi(req, store);
  } catch (err) {
    if (err?.status) return fail(err.status, err.message);
    console.error(err);
    return fail(500, 'Algo salió mal. Probá de nuevo.');
  }
}
