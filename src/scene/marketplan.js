// Dónde está el mercado de Día de Muertos y qué hay en cada lugar (scene/market.js lo dibuja y ../market.js dice qué se puede
// hacer). Sólo las cuentas, sin three: también las leen las casas, los árboles y el pasto para no plantarse encima.
export const MARKET = { x: 32, z: 71, r: 11.8 };
export const inMarket = (x, z, pad = 0) => (x - MARKET.x) ** 2 + (z - MARKET.z) ** 2 < (MARKET.r + pad) ** 2;

const RAD = Math.PI / 180;
// Un punto a `deg` grados (0 = +z) y `r` metros del centro, y mirando al centro.
export const around = (deg, r) => ({ x: MARKET.x + Math.sin(deg * RAD) * r, z: MARKET.z + Math.cos(deg * RAD) * r, rot: deg * RAD + Math.PI });
export const R_STALL = 8.7;
// La ofrenda queda justo enfrente de la entrada que da al jardín (−139°); la otra entrada (−27°) da a la estación.
export const GATE = -139;
export const GATE2 = -27;
export const SLOTS = [
  { id: 'ofrenda', deg: 41 },
  { id: 'flores', deg: 4 },
  { id: 'dulces', deg: 78 },
  { id: 'pan', deg: 111 },
  { id: 'mesas', deg: 145 },
  { id: 'velas', deg: 180 },
  { id: 'papel', deg: -98 },
  { id: 'juguetes', deg: -61 },
].map((o) => ({ ...o, ...around(o.deg, o.id === 'ofrenda' ? 9.3 : R_STALL) }));
export const POLES = [22, 59, 95, 128, 162, -161, -117, -80, -44, -11];
