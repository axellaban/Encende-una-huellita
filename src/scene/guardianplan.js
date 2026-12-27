// El Fausto gigante: dónde está, cuánto mide y sus medidas (sin three). La forma está en guardianshape.js, cómo se ve en
// guardian.js y qué se puede hacer a sus pies en ../guardian.js. También lo leen las casas, los pinos, las lomas y las lagunitas
// para dejarle el claro libre, y el trineo para no atravesarlo.
//
// Está sentado del otro lado del río, atrás del salón, y mira el jardín. Queda en el rumbo de la luna: desde la plazoleta, la
// luna le hace de corona.
export const GUARD = { x: -96, z: -172, H: 112, r: 66 };
// Hacia dónde mira: a la plazoleta.
export const GUARD_YAW = Math.atan2(0 - GUARD.x, 21 - GUARD.z);
const S = Math.sin(GUARD_YAW);
const CO = Math.cos(GUARD_YAW);
// De sus medidas (1 = su alto; x a su izquierda, z adelante) al mundo, y al revés.
export const toWorld = (x, z) => [GUARD.x + (x * CO + z * S) * GUARD.H, GUARD.z + (-x * S + z * CO) * GUARD.H];
export const toLocal = (wx, wz) => { const dx = (wx - GUARD.x) / GUARD.H; const dz = (wz - GUARD.z) / GUARD.H; return [dx * CO - dz * S, dx * S + dz * CO]; };
export const nearGuard = (x, z, pad = 0) => (x - GUARD.x) ** 2 + (z - GUARD.z) ** 2 < (GUARD.r + pad) ** 2;

// ---------- el claro ----------
// Todo en metros desde sus pies: x a su izquierda (la derecha de quien lo mira), z hacia el jardín.
export const toGlade = (wx, wz) => { const dx = wx - GUARD.x; const dz = wz - GUARD.z; return [dx * CO - dz * S, dx * S + dz * CO]; };
export const fromGlade = (x, z) => [GUARD.x + x * CO + z * S, GUARD.z - x * S + z * CO];
// Las huellas que dejó al ir desde el jardín a sentarse ahí: [x, z, giro].
export const PRINTS = [[1.5, 132, 0.1], [-7.5, 118, -0.05], [9, 81.5, 0.12], [-5.5, 73.5, -0.02]];
export const PRINT_R = 4.9;
// El camino de pétalos: sale del jardín, cruza el río por el puente y llega a la ofrenda.
export const TRAIL = [[3, 139], [-1.5, 125], [3, 111], [4.6, 103], [4.6, 97], [2.5, 86], [1.5, 76], [0, 64], [0, 40]];
export const ALTAR = { x: 0, z: 33.5 };
export const ARRIVE = { x: 1.2, z: 79 }; // donde aparecés si venís desde el menú
export const GATE_AT = { x: 4.3, z: 63 }; // los postes del portal, a los dos lados del camino
// Dónde se acuesta Luca (del lado por el que llegues): pegado a su mano.
export const LEAN = { x: 6.6, z: 20.1 };
export const NEST = { x: 0, z: 25.4 }; // entre las dos manos, bajo su mirada: ahí te podés acostar
export function trailDist(x, z) {
  let m = 1e9;
  for (let i = 1; i < TRAIL.length; i++) {
    const [ax, az] = TRAIL[i - 1];
    const bx = TRAIL[i][0] - ax;
    const bz = TRAIL[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return m;
}
// Cuánto falta para la huella más cercana (en radios de huella; 1 = el borde).
export const printDist = (x, z) => { let m = 9; for (const [px, pz] of PRINTS) m = Math.min(m, Math.hypot(x - px, z - pz) / PRINT_R); return m; };
// ¿Es parte del homenaje? (ni casas, ni pinos, ni lagunitas)
export function inGuard(wx, wz, pad = 0) {
  if ((wx - GUARD.x) ** 2 + (wz - GUARD.z) ** 2 > (160 + pad) ** 2) return false;
  if (nearGuard(wx, wz, pad)) return true;
  const [x, z] = toGlade(wx, wz);
  if (z < 40 || z > 139 + pad || Math.abs(x) > 22 + pad) return false;
  return trailDist(x, z) < 3 + pad || printDist(x, z) * PRINT_R < PRINT_R + 1 + pad;
}

// Lo que se toca de él: [x, z, radio, hasta qué altura]. Con esto no se lo atraviesa caminando ni volando.
export const BODY_AT = [
  [9.3, 12.5, 4.6, 58], [-9.3, 12.5, 4.6, 58], [9.3, 17, 3.4, 8], [-9.3, 17, 3.4, 8], [10.4, 3, 6, 72], [-10.4, 3, 6, 72],
  [17.7, 3, 4.6, 28], [-17.7, 3, 4.6, 28], [16.5, -9, 8, 36], [-16.5, -9, 8, 36], [16, -20, 9, 38], [-16, -20, 9, 38], [0, -14, 13, 78], [0, -31, 15, 44], [9, -30, 11, 34], [-9, -30, 11, 34],
  [6, -46, 4, 7], [13.5, -50.5, 3.6, 6], [21, -48, 3.4, 6], [27, -42, 3.2, 6], [31.5, -34, 3, 5], [34, -26, 2.8, 5], [35.6, -17, 2.6, 5], [37, -8, 2.4, 5], [38.6, 0, 2.2, 4], [41, 5, 1.8, 4],
];
export const TALL = GUARD.H * 1.03;
export function guardAt(wx, wz, body = 0.3) {
  if (!nearGuard(wx, wz)) return false;
  const [x, z] = toGlade(wx, wz);
  for (const [cx, cz, r] of BODY_AT) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + body) ** 2) return true;
  if (Math.abs(x - ALTAR.x) < 2.75 + body && Math.abs(z - ALTAR.z) < 1.5 + body) return true;
  if (Math.abs(z - GATE_AT.z) < 0.3 + body && Math.abs(Math.abs(x) - GATE_AT.x) < 0.3 + body) return true;
  return false;
}
// Volando: qué ancho tiene a cada altura (medio ancho del cuerpo; arriba, la cabeza con las orejas).
const wide = (y) => (y > TALL ? 0 : y > 88 ? 27 : y > 70 ? 19 : y > 40 ? 23 : 31);
const mid = (y) => (y > 70 ? 9 : y > 40 ? 1 : -9); // cuánto se corre para adelante
export function guardTop(wx, wz, y = Infinity) {
  if (y === Infinity || !nearGuard(wx, wz)) return -Infinity;
  const [x, z] = toGlade(wx, wz);
  // Si venís más alto que él, se lo pasa por arriba; si no, por el costado (guardPush).
  if (y > TALL - 6 && Math.hypot(x, z - 9) < 30) return TALL + 3;
  if (Math.abs(x) < 4 && Math.abs(z - ALTAR.z) < 3) return 8;
  return -Infinity;
}
// Corre de costado a quien viene volando, con tiempo y sin tirones, para darle la vuelta. `p`: dónde estás; `d`: hacia dónde vas.
export function guardPush(p, d, speed, dt) {
  if (p.y > TALL - 4) return 0;
  const [cx, cz] = fromGlade(0, mid(p.y));
  const ax = cx - p.x;
  const az = cz - p.z;
  const away = Math.hypot(ax, az);
  const R = wide(p.y) + 7;
  if (away > R + 60 + speed * 2) return 0;
  const ahead = ax * d.x + az * d.z;
  const side = ax * d.z - az * d.x;
  if (ahead > -4 && ahead < R + 30 + speed * 1.7) {
    const need = R - Math.abs(side);
    if (need > 0) {
      const v = Math.min(26, (need / Math.max(0.3, Math.max(0, ahead - R * 0.7) / Math.max(speed, 6))) * 1.3) * dt;
      const sg = side > 0 ? -1 : 1;
      p.x += sg * d.z * v;
      p.z -= sg * d.x * v;
    }
  }
  // Por las dudas: nunca adentro.
  if (away < R - 3) { const k = Math.min(1, dt * 5) * (R - 3 - away); p.x -= (ax / (away || 1)) * k; p.z -= (az / (away || 1)) * k; }
  return 0;
}
// Si el tramo de A a B le pasa por encima, por dónde darle la vuelta (la curva de regreso del trineo).
export function aroundGuard(ax, az, bx, bz, R = 52) {
  const dx = bx - ax;
  const dz = bz - az;
  const L = dx * dx + dz * dz || 1;
  const t = ((GUARD.x - ax) * dx + (GUARD.z - az) * dz) / L;
  if (t <= 0 || t >= 1) return null;
  const nx = ax + dx * t - GUARD.x;
  const nz = az + dz * t - GUARD.z;
  const d = Math.hypot(nx, nz);
  if (d > R) return null;
  const l = d || 1;
  return d > 0.5 ? [GUARD.x + (nx / l) * (R + 8), GUARD.z + (nz / l) * (R + 8)] : [GUARD.x + S * (R + 8), GUARD.z + CO * (R + 8)];
}
// Dónde crece el pasto del claro: en todos lados menos el camino, la ofrenda y abajo de él.
export function gladeGrow(wx, wz) {
  const [x, z] = toGlade(wx, wz);
  if (Math.hypot(x, z) > GUARD.r - 3 || trailDist(x, z) < 1.5) return 0;
  if (Math.abs(x) < 4.2 && Math.abs(z - ALTAR.z) < 3.4) return 0;
  if (Math.hypot(x - NEST.x, (z - NEST.z) * 0.7) < 2.6) return 0;
  for (const [cx, cz, r] of BODY_AT) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + 0.2) ** 2) return 0;
  // Donde se echan (Luca contra su mano; vos, entre las dos), el pasto está aplastado.
  const flat = Math.min(Math.hypot(Math.abs(x) - LEAN.x, z - LEAN.z), Math.hypot(x - NEST.x, z - NEST.z) - 1);
  return flat < 2.4 ? 0.3 : flat < 4 ? 0.55 : 0.94;
}

// La cabeza: dónde se apoya, cuánto mide (W = ancho del cráneo) y cuánto se inclina. `pivot`: dónde gira el cuello.
const pitch = 0.2;
export const HEAD = {
  W: 0.202,
  c: [0, 0.905, 0.112],
  pitch,
  pivot: [0, 0.775, 0.04],
  collar: { c: [0, 0.715, 0.038], tilt: 0.42 },
};
// Los ojos, en las medidas de la cabeza.
export const EYES = { x: 0.292, y: 0.005, z: 0.452, r: 0.115 };
const s = Math.sin(pitch);
const c = Math.cos(pitch);
// Del cuerpo a las medidas de la cabeza (derecha, 1 = ancho del cráneo) y al revés.
export function headLocal(x, y, z, out = [0, 0, 0]) {
  const Y = (y - HEAD.c[1]) / HEAD.W;
  const Z = (z - HEAD.c[2]) / HEAD.W;
  out[0] = x / HEAD.W;
  out[1] = Y * c + Z * s;
  out[2] = Z * c - Y * s;
  return out;
}
export function headWorld(x, y, z, out = [0, 0, 0]) {
  out[0] = x * HEAD.W;
  out[1] = HEAD.c[1] + (y * c - z * s) * HEAD.W;
  out[2] = HEAD.c[2] + (y * s + z * c) * HEAD.W;
  return out;
}
