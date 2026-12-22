// Un camino a pie entre dos puntos esquivando lo que haya (A* en una grilla chica alrededor de los dos). Devuelve los
// puntos por donde doblar, sin el de partida, o null si no se puede llegar. `blocked(x, z)` dice dónde no se pisa.
export function route(from, to, blocked, { cell = 0.8, margin = 9 } = {}) {
  const x0 = Math.min(from.x, to.x) - margin;
  const z0 = Math.min(from.z, to.z) - margin;
  const W = Math.min(110, Math.ceil((Math.abs(from.x - to.x) + margin * 2) / cell));
  const H = Math.min(110, Math.ceil((Math.abs(from.z - to.z) + margin * 2) / cell));
  const at = (i) => ({ x: x0 + ((i % W) + 0.5) * cell, z: z0 + (Math.floor(i / W) + 0.5) * cell });
  const idx = (p) => Math.min(W - 1, Math.max(0, Math.floor((p.x - x0) / cell))) + Math.min(H - 1, Math.max(0, Math.floor((p.z - z0) / cell))) * W;
  const seen = new Int8Array(W * H); // 0 sin mirar, 1 libre, 2 no
  const free = (i) => { if (!seen[i]) { const p = at(i); seen[i] = blocked(p.x, p.z) ? 2 : 1; } return seen[i] === 1; };
  const S = idx(from);
  const G = idx(to);
  seen[S] = 1;
  if (!free(G)) return null;
  const cost = new Float32Array(W * H).fill(Infinity);
  const came = new Int32Array(W * H).fill(-1);
  const closed = new Uint8Array(W * H);
  const far = (i) => Math.hypot((i % W) - (G % W), Math.floor(i / W) - Math.floor(G / W));
  // Cola de prioridad (montículo binario).
  const heap = [[far(S), S]];
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[S] = 0;
  while (heap.length) {
    const i = pop()[1];
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === G) break;
    const x = i % W;
    const z = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dz) || x + dx < 0 || x + dx >= W || z + dz < 0 || z + dz >= H) continue;
      const j = i + dx + dz * W;
      if (closed[j] || !free(j)) continue;
      if (dx && dz && (!free(i + dx) || !free(i + dz * W))) continue; // en diagonal no se corta la esquina
      const c = cost[i] + (dx && dz ? 1.414 : 1);
      if (c < cost[j]) { cost[j] = c; came[j] = i; push([c + far(j), j]); }
    }
  }
  if (!closed[G]) return null;
  const pts = [];
  for (let i = G; i !== S && i >= 0; i = came[i]) pts.push(at(i));
  pts.reverse();
  if (!pts.length) return [{ x: to.x, z: to.z }];
  pts[pts.length - 1] = { x: to.x, z: to.z };
  // Se sacan los puntos de más: mientras se vea el siguiente, se va derecho.
  const sees = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(d / 0.4); for (let k = 1; k < n; k++) if (blocked(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) return false; return true; };
  const out = [];
  let a = { x: from.x, z: from.z };
  for (let i = 0; i < pts.length;) {
    let j = Math.min(pts.length - 1, i + 14);
    while (j > i && !sees(a, pts[j])) j--;
    out.push(pts[j]);
    a = pts[j];
    i = j + 1;
  }
  return out;
}
