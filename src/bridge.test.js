import test from 'node:test';
import assert from 'node:assert/strict';
import { crossedTogether, crossedLabel, crossedOn } from './bridge.js';

const luca = { id: 'luca', passedDay: '10-25', passedYear: 2026 };

test('junta a las que partieron cerca, de la más próxima a la más lejana', () => {
  const list = [luca,
    { id: 'a', passedDay: '11-20', passedYear: 2026 },
    { id: 'b', passedDay: '10-24', passedYear: 2026 },
    { id: 'c', passedDay: '10-25', passedYear: 2020 },
    { id: 'd', passedDay: '10-25', passedYear: 2026 },
    { id: 'e', passedYear: 2026 }];
  assert.deepEqual(crossedTogether(luca, list).map((x) => [x.m.id, x.days]), [['d', 0], ['b', -1], ['a', 26]]);
});
test('cruza de un año al otro y sin fecha no hay lista', () => {
  assert.equal(crossedTogether({ id: 'x', passedDay: '12-30', passedYear: 2025 }, [{ id: 'y', passedDay: '01-02', passedYear: 2026 }])[0].days, 3);
  assert.deepEqual(crossedTogether({ id: 'x', passedYear: 2026 }, [luca]), []);
  assert.equal(crossedOn({}), null);
});
test('las fechas se dicen en palabras', () => {
  assert.equal(crossedLabel(0), 'el mismo día');
  assert.equal(crossedLabel(-1), '1 día antes');
  assert.equal(crossedLabel(15), '2 semanas después');
});
