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
