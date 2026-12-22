// "Cruzaron el puente por la misma época": las huellitas que partieron cerca de la fecha de otra.
// Sin three ni DOM (lo prueba src/bridge.test.js).
const DAY = 86400_000;

// El día que partió, en días desde 1970 (null si no se sabe el día y el año).
export function crossedOn(m) {
  const md = /^(\d\d)-(\d\d)$/.exec(m?.passedDay || '');
  const year = Number(m?.passedYear);
  if (!md || !year) return null;
  return Math.round(Date.UTC(year, Number(md[1]) - 1, Number(md[2])) / DAY);
}

// Las más cercanas en el tiempo, de la más próxima a la más lejana.
export function crossedTogether(m, list, { days = 45, max = 6 } = {}) {
  const day = crossedOn(m);
  if (day === null) return [];
  const out = [];
  for (const o of list) {
    if (o.id === m.id) continue;
    const d = crossedOn(o);
    if (d !== null && Math.abs(d - day) <= days) out.push({ m: o, days: d - day });
  }
  return out.sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || String(a.m.id).localeCompare(String(b.m.id))).slice(0, max);
}

// "el mismo día", "3 días después", "2 semanas antes"…
export function crossedLabel(days) {
  if (!days) return 'el mismo día';
  const n = Math.abs(days);
  const when = days > 0 ? 'después' : 'antes';
  if (n < 7) return `${n} ${n === 1 ? 'día' : 'días'} ${when}`;
  const w = Math.round(n / 7);
  return `${w} ${w === 1 ? 'semana' : 'semanas'} ${when}`;
}
