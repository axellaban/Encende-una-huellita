// Guarda el jardín en el dispositivo: la segunda visita no baja nada del programa y, sin internet, la página abre
// igual y ofrece reintentar. Lo registra main.js cuando ya entraste (no compite con la primera carga).
//
// - /assets/ y /ultra/ (con su huella en el nombre o en ?v=): del dispositivo; si no están, de la red y se guardan.
// - La página: SIEMPRE de la red primero, así un cambio publicado se ve enseguida. La copia guardada se usa sólo sin
//   conexión o si la red tarda más de 5 s. Es la de esta misma versión, con sus archivos: nunca se mezclan dos versiones.
// - La API (huellitas, velas, fotos) no se toca.
//
// vite.config.js reemplaza __FILES__ (todo lo de esta versión), __CORE__ (lo mínimo para abrir) y __ULTRA__.
// Para apagarlo del todo alguna vez: publicar un sw.js que borre los caches y haga registration.unregister().
const CACHE = 'huellita-1';
const FILES = new Set(__FILES__);
const CORE = __CORE__;
const ULTRA = '__ULTRA__';
const SHELL = '/';

const lasting = (url) => url.origin === location.origin && (url.pathname.startsWith('/assets/') || (url.pathname.startsWith('/ultra/') && url.searchParams.has('v')));
const current = (url) => FILES.has(url.pathname) || (url.pathname.startsWith('/ultra/') && url.searchParams.get('v') === ULTRA);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    const page = await fetch(SHELL, { cache: 'no-cache' });
    if (!page.ok) throw new Error('sin página');
    // Si justo se publicó otra versión, esta página pide otros archivos: se deja para la próxima.
    const html = await page.clone().text();
    if (!CORE.every((f) => html.includes(f) || !/index-.*js$/.test(f))) throw new Error('otra versión');
    await c.put(SHELL, page);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Lo de versiones anteriores se borra (el espacio del teléfono es de la persona).
    for (const r of await c.keys()) {
      const u = new URL(r.url);
      if (u.pathname !== SHELL && !current(u)) await c.delete(r);
    }
    for (const k of await caches.keys()) if (k.startsWith('huellita-') && k !== CACHE) await caches.delete(k);
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

// main.js avisa qué usó este dispositivo en la primera visita (la bajó antes de que existiera este guardián).
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.keep)) return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const href of e.data.keep.slice(0, 80)) {
      const u = new URL(href, location.origin);
      if (lasting(u) && current(u) && !(await c.match(u.href))) await c.add(u.href).catch(() => {});
    }
  })());
});

// Recordatorios (server/push.js): el aviso llega vacío y el texto se le pide a nuestra API, así ningún nombre pasa por
// los servicios de Google, Apple o Mozilla. Siempre hay que mostrar algo: si no hay red, un saludo.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let list = [];
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const r = await fetch('/api/push/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      if (r.ok) ({ list } = await r.json());
    } catch { /* sin conexión */ }
    if (!list.length) list = [{ t: 'Encendé una huellita', b: 'Hay una luz nueva en el jardín.', u: '/', g: 'jardin' }];
    await Promise.all(list.map((n) => self.registration.showNotification(n.t, { body: n.b, icon: '/icon-192.png', badge: '/icon-192.png', tag: n.g, lang: 'es', data: { u: n.u } })));
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const to = new URL(e.notification.data?.u || '/', location.origin);
  if (to.origin !== location.origin) return;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (new URL(c.url).origin !== location.origin) continue;
      await c.focus();
      c.postMessage({ open: to.pathname });
      return;
    }
    await self.clients.openWindow(to.href);
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (lasting(url)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(url.href);
      if (hit) return hit;
      const r = await fetch(request);
      if (r.ok && r.status === 200) e.waitUntil(c.put(url.href, r.clone()).catch(() => {}));
      return r;
    })());
    return;
  }
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname.startsWith('/h/'))) {
    e.respondWith((async () => {
      const net = (async () => (await e.preloadResponse) || fetch(request))();
      const saved = () => caches.open(CACHE).then((c) => c.match(SHELL));
      const late = new Promise((r) => { setTimeout(r, 5000); });
      try {
        const first = await Promise.race([net, late]);
        if (first) return first;
        return (await saved()) || net;
      } catch (err) {
        const s = await saved();
        if (s) return s;
        throw err;
      }
    })());
  }
});
