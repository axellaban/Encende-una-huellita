// Lo primero que corre en la página (≈1 kB, aparte del programa grande): pone la red a trabajar enseguida.
// Mientras el navegador baja y lee el programa, ya vienen en camino la respuesta del jardín compartido, la lista de
// huellitas y los paquetes de mascotas y de Navidad. Cada pedido queda en window.__boot y lo usa quien lo necesite (src/early.js);
// si algo falla acá, se vuelve a pedir allá como siempre. Lo arma vite.config.js (en desarrollo no existe).
(() => {
  const b = window.__boot = {};
  const get = (key, url, opts) => {
    b[key] = fetch(url, opts);
    b[key].catch(() => {});
  };
  let ls = {};
  try { ls = localStorage; } catch { /* sin almacenamiento */ }
  get('health', '/api/health', { cache: 'no-store' });
  // Con recuerdos del modo demo por recuperar, la lista cambia al entrar: se pide después.
  if (!ls['huellita.local.v2']) {
    get('list', '/api/memorials', { headers: { 'Content-Type': 'application/json' } });
    get('night', '/api/night', { headers: { 'Content-Type': 'application/json' } });
  }
  // La misma cuenta que navidadOn() (scene/navidad.js).
  const d = new Date();
  const q = new URLSearchParams(location.search).get('navidad');
  const s = ls['huellita.navidad'];
  const on = q === '0' || q === '1' ? q === '1' : s === 'on' || s === 'off' ? s === 'on' : d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  get('pets', '__PETS__', { priority: 'low' }); // los cuerpos de perros, gatos y conejos
  if (!on) document.documentElement.classList.add('sin-nieve'); // el dibujo de la entrada, sin Navidad
  if (on) get('kit', '__KIT__', { priority: 'low' });
})();
