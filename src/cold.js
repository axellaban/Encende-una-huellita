// El frío del jardín nevado. Sube despacito cuando andás afuera (más rápido en la ventisca o volando) y se va junto al
// fuego, adentro de una casita, en el salón o con un chocolate. Nunca castiga: no frena, no quita nada. Se ve el vaho,
// la pantalla se escarcha en los bordes, tu personaje tirita… y tu mascota, si está cerca, te da calor.
const RATE = 1 / 260; // de calentito a helado, caminando tranquilo: unos 4 minutos y medio
export const COLD_AT = 0.68; // acá se avisa

export function createCold({ on }) {
  let k = 0;
  let told = false; // ya avisó en esta subida
  let was = 0; // lo más frío que estuvo desde la última vez que entró en calor
  let frost = null;
  let shown = -1;

  // Helechos de hielo que crecen desde los bordes: se dibujan una sola vez, la primera vez que hacen falta.
  function draw() {
    frost = document.createElement('canvas');
    frost.id = 'frost';
    frost.setAttribute('aria-hidden', 'true');
    const W = (frost.width = 540);
    const H = (frost.height = Math.round(540 * Math.min(2.2, Math.max(0.5, innerHeight / innerWidth))));
    const g = frost.getContext('2d');
    let q = 91;
    const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (const [x0, y0, x1, y1] of [[0, 0, 0, H], [W, 0, W, H], [0, 0, W, 0], [0, H, W, H]]) {
      const gr = x0 === x1 ? g.createLinearGradient(x0, 0, x0 ? W - W * 0.16 : W * 0.16, 0) : g.createLinearGradient(0, y0, 0, y0 ? H - H * 0.09 : H * 0.09);
      gr.addColorStop(0, 'rgba(226,240,255,.5)');
      gr.addColorStop(1, 'rgba(226,240,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    g.lineCap = 'round';
    const fern = (x, y, a, len, w) => {
      if (len < 5) return;
      const n = Math.ceil(len / 7);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const nx = x + Math.cos(a) * 7;
        const ny = y + Math.sin(a) * 7;
        g.strokeStyle = `rgba(238,247,255,${0.55 * (1 - t) + 0.08})`;
        g.lineWidth = w * (1 - t * 0.8);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        if (i > 0) for (const s of [-1, 1]) fern(nx, ny, a + s * 0.95, (len * (1 - t)) * (0.2 + R() * 0.16), w * 0.55);
        x = nx;
        y = ny;
        a += (R() - 0.5) * 0.16;
      }
    };
    for (let i = 0; i < 46; i++) {
      const side = i % 4;
      const u = R();
      const corner = Math.abs(u - 0.5) * 2; // más crecidos en las esquinas
      const len = 28 + 95 * corner ** 2 * (0.6 + R() * 0.7);
      if (side < 2) fern(side ? W : 0, u * H, (side ? Math.PI : 0) + (R() - 0.5) * 0.9, len, 2.2);
      else fern(u * W, side === 3 ? H : 0, (side === 3 ? -1 : 1) * (Math.PI / 2) + (R() - 0.5) * 0.9, len, 2.2);
    }
    document.body.append(frost);
  }
  function paint() {
    const a = Math.max(0, (k - 0.42) / 0.58);
    const v = Math.round(a * a * (3 - 2 * a) * 50) / 50;
    if (v === shown) return;
    if (v > 0 && !frost) draw();
    if (frost) { frost.style.opacity = v; frost.hidden = v === 0; }
    shown = v;
  }
  return {
    get k() { return k; },
    // `warm`: '' afuera, o de dónde viene el calor ('fuego', 'chocolate', 'casita', 'salon'). `pet`: tu mascota al lado.
    update(dt, { warm = '', storm = 0, wind = 0, moving = false, pet = false }) {
      if (warm) {
        k = Math.max(0, k - dt * { fuego: 1 / 9, chocolate: 1 / 5, casita: 1 / 7, salon: 1 / 14 }[warm]);
        if (k < 0.08 && was > 0.55) { was = 0; told = false; on('warm', warm); }
      } else {
        const cap = pet ? 0.62 : 1;
        const up = RATE * (1 + storm * 2.4 + wind * 0.8) * (moving ? 0.8 : 1);
        if (k < cap) k = Math.min(cap, k + up * dt);
        else k = Math.max(cap, k - dt / 12); // tu mascota te da calor
        if (k > COLD_AT && !told) { told = true; on('cold'); }
        if (pet && k >= cap - 0.01 && was < 0.6) on('pet');
      }
      was = Math.max(was, k);
      paint();
    },
    // Un mimo o un abrazo también calienta.
    hug(v = 0.22) { k = Math.max(0, k - v); paint(); },
    set(v) { k = v; was = Math.max(was, v); paint(); }, // para probar
  };
}
