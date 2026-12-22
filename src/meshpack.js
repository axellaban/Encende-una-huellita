// Descompresor de los paquetes de modelos horneados (lo escribe scripts/empaquetar-modelos.mjs).
//
// Un modelo es una malla de triángulos: guardarla "a lo bruto" (posiciones, normales, colores e índices) pesaba
// 1,25 MB comprimida, más de la mitad de la primera carga. Acá cada triángulo se cuenta desde un vecino ya leído
// (casi siempre un solo byte) y cada vértice, como la diferencia con lo que ese vecino hace esperar. Los números
// que quedan son chicos y parecidos, y Brotli los achica muchísimo más. Sin WebAssembly: la CSP no lo permite.
//
// Formato: u32 largo de la cabecera JSON, la cabecera ({ streams: { nombre: largo }, parts: { ... } }) y las tiras de bytes.
const zz = (v) => (v >>> 1) ^ -(v & 1);

export function readPack(buf) {
  const headLen = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headLen)));
  const S = {};
  let at = 4 + headLen;
  for (const [k, len] of Object.entries(head.streams)) {
    S[k] = { b: new Uint8Array(buf, at, len), i: 0 };
    at += len;
  }
  const varint = () => {
    const s = S.far;
    let v = 0;
    let sh = 0;
    let c;
    do { c = s.b[s.i++]; v |= (c & 127) << sh; sh += 7; } while (c & 128);
    return v >>> 0;
  };
  const code = S.code.b;
  let ci = 0;
  const loose = S.loose.b;
  let li = 0;
  const P = [0, 1, 2].map((k) => [S[`p${k}l`].b, S[`p${k}h`].b]);
  const N = [S.n0.b, S.n1.b];
  const C = [S.c0?.b, S.c1?.b, S.c2?.b];
  let vi = 0; // vértices leídos en total (todas las piezas comparten tiras)

  const parts = {};
  for (const [name, e] of Object.entries(head.parts)) {
    const nv = e.v;
    const nt = e.t;
    const q = new Int32Array(nv * 3); // posición cuantizada
    const oct = new Uint8Array(nv * 2);
    const col = new Uint8Array(nv * 3);
    const idx = new (nv > 65535 ? Uint32Array : Uint16Array)(nt * 3);
    const mask = (1 << e.bits) - 1;
    // Las últimas 16 aristas (a, b y el vértice de enfrente) y los últimos 16 vértices.
    const E = new Int32Array(48);
    let en = 0;
    const F = new Int32Array(16);
    let fn = 0;
    let next = 0;
    let last = 0;
    const fresh = (a, b, d) => {
      const v = next++;
      const o = v * 3;
      for (let k = 0; k < 3; k++) {
        const pred = a < 0 ? (v ? q[o - 3 + k] : 0) : q[a * 3 + k] + q[b * 3 + k] - q[d * 3 + k];
        q[o + k] = (pred + zz(P[k][0][vi] | (P[k][1][vi] << 8))) & mask;
      }
      const w = v * 2;
      const from = a < 0 ? v - 1 : a;
      for (let k = 0; k < 2; k++) oct[w + k] = (from < 0 ? 0 : oct[from * 2 + k]) + zz(N[k][vi]);
      if (C[0]) {
        const m = (k) => (a < 0 ? (v ? col[o - 3 + k] : 0) : (col[a * 3 + k] + col[b * 3 + k]) >> 1);
        const g = zz(C[0][vi]);
        col[o + 1] = m(1) + g;
        col[o] = m(0) + g + zz(C[1][vi]);
        col[o + 2] = m(2) + g + zz(C[2][vi]);
      }
      vi++;
      F[fn++ & 15] = v;
      return v;
    };
    const far = () => {
      const v = last - zz(varint());
      F[fn++ & 15] = v;
      return v;
    };
    const edge = (a, b, d) => {
      const o = (en++ & 15) * 3;
      E[o] = a;
      E[o + 1] = b;
      E[o + 2] = d;
    };
    for (let t = 0; t < nt; t++) {
      const c = code[ci++];
      const hi = c >> 4;
      let a;
      let b;
      let d;
      if (hi < 15) {
        const o = ((en - 1 - hi) & 15) * 3;
        a = E[o];
        b = E[o + 1];
        const lo = c & 15;
        d = lo === 0 ? fresh(a, b, E[o + 2]) : lo < 15 ? F[(fn - lo) & 15] : far();
      } else {
        const one = () => {
          const l = loose[li++];
          const v = l === 0 ? fresh(-1) : l < 17 ? F[(fn - l) & 15] : far();
          last = v;
          return v;
        };
        a = one();
        b = one();
        d = one();
        edge(b, a, d);
      }
      last = d;
      edge(d, b, a);
      edge(a, d, b);
      const o = t * 3;
      idx[o] = a;
      idx[o + 1] = b;
      idx[o + 2] = d;
    }
    // A metros y a normales de verdad.
    const pos = new Float32Array(nv * 3);
    const nor = new Int8Array(nv * 3);
    for (let v = 0; v < nv; v++) {
      const o = v * 3;
      for (let k = 0; k < 3; k++) pos[o + k] = e.lo[k] + (q[o + k] / mask) * (e.hi[k] - e.lo[k]);
      let x = oct[v * 2] / 127 - 1;
      let y = oct[v * 2 + 1] / 127 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) {
        const ox = x;
        x = (1 - Math.abs(y)) * (ox < 0 ? -1 : 1);
        y = (1 - Math.abs(ox)) * (y < 0 ? -1 : 1);
      }
      const l = 127 / (Math.hypot(x, y, z) || 1);
      nor[o] = Math.round(x * l);
      nor[o + 1] = Math.round(y * l);
      nor[o + 2] = Math.round(z * l);
    }
    for (let i = 0; i < col.length; i++) col[i] = (col[i] << 1) | (col[i] >> 6);
    parts[name] = { position: pos, normal: nor, color: col, index: idx, extra: e.extra || {}, meta: e };
  }
  return parts;
}
