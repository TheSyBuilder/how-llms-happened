import assert from 'node:assert/strict';
import test from 'node:test';
import * as wiring from '../src/components/recurrence/wiring.ts';
const { bets, budget, buildPoints, buildWorks, cost, d, designs, maxPoints, size, spread, unheard, wiresOf, wiringStars } = wiring;

test('doubling the distance reaches all 16 words in four layers, a chain-like layer moves one word', () => {
  assert.deepEqual(unheard([[1], [2], [4], [8]]), []);
  assert.equal(wiresOf([[1], [2], [4], [8]]), 49);
  assert.deepEqual(spread([[1]])[1].map(Number).slice(0, 3), [1, 1, 0]);
  assert.equal(unheard([[1]]).length, 14);
  assert.equal(buildWorks([]), false);
  assert.deepEqual(designs.map(item => [item.steps, item.wires]), [[15, 15], [4, 49], [1, 120]]);
});

test('66 wires allow two layers but not one, and going over the budget does not count', () => {
  assert.equal(wiresOf([[1, 2], [3, 6, 9, 12, 15]]), 64);
  assert.ok(buildWorks([[1, 2], [3, 6, 9, 12, 15]]) && buildWorks([[1, 2, 3], [4, 8, 12]]));
  // One layer reaches everything only by reading all 15 distances.
  const all = Array.from({ length: size - 1 }, (_, i) => i + 1);
  for (const skipped of all) assert.ok(unheard([all.filter(distance => distance !== skipped)]).length);
  assert.ok(wiresOf([all]) > budget);
  assert.equal(buildWorks([all]), false);
  assert.deepEqual([2, 3, 4, 5].map(buildPoints), [3, 2, 1, 1]);
});

test('steps and work follow Table 1 of the Transformer paper with d = 512', () => {
  assert.equal(d, 512);
  assert.deepEqual(cost('chain', 32), { steps: 31, work: 31 * 512 * 512 });
  assert.deepEqual(cost('conv', 32), { steps: 5, work: 5 * 3 * 32 * 512 * 512 });
});

test('every bet has the answer its numbers show, and the reasons quote those numbers', () => {
  const [first, more, work, race] = bets;
  assert.deepEqual(first.rows.map(([, steps]) => steps), [63, 6]);
  assert.deepEqual(more.rows.map(([, steps]) => steps), [127, 7]);
  assert.deepEqual(work.rows.map(([, millions]) => millions), [33, 705]);
  assert.equal(Math.round(cost('conv', 128).work / cost('chain', 128).work), 21);
  assert.equal(Math.round(race.rows[0][1] / race.rows[1][1]), 9);
  for (const bet of bets) assert.ok(bet.options[bet.answer] && bet.why);
});

test('stars need the bets as well as the build', () => {
  assert.equal(maxPoints, 7);
  assert.deepEqual([7, 6, 5, 4, 3, 0].map(wiringStars), [3, 2, 1, 1, 0, 0]);
});
