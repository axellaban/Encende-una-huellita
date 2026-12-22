// Pedidos que boot.js ya puso en camino. Se usan una sola vez; si no están o fallaron, se hace `ask()`.
export async function early(key, ask) {
  const p = globalThis.__boot?.[key];
  if (p) {
    delete globalThis.__boot[key];
    try {
      const r = await p;
      if (r.ok) return r;
    } catch { /* se pide de nuevo */ }
  }
  return ask();
}
