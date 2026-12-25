import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const api = {};
new Function('exports', ts.transpileModule(readFileSync(new URL('../src/components/now-memory.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(api);
const { rounds, noteUnits, store, answer, memoryStars, memoryDetail, published, tokensPerGigabyte, CAPACITY, QUESTIONS } = api;
const all = round => round.messages.map(() => true);
const right = replies => replies.filter(r => r.right).length;

test('the bar holds two full notes, eight shared ones, or sixteen shared ones at 4 bits', () => {
  assert.deepEqual([noteUnits(false, 8), noteUnits(true, 8), noteUnits(true, 4), noteUnits(true, 2)], [8, 2, 1, .5]);
  assert.deepEqual(rounds.map(r => r.messages.length), [4, 10, 16]);
  // Round 2 does not solve itself: sharing helps, and two notes still have to go.
  assert.ok(10 * noteUnits(true, 8) > CAPACITY);
  assert.equal(8 * noteUnits(true, 8), CAPACITY);
  assert.equal(16 * noteUnits(true, 4), CAPACITY);
  assert.ok(16 * noteUnits(true, 8) > CAPACITY);
});

test('keeping everything answers everything at 8 and 4 bits, in every round', () => {
  for (const round of rounds) for (const bits of [8, 4]) assert.equal(right(answer(round, all(round), bits)), round.asks.length);
});

test('at 2 bits near-identical notes round to the same numbers and the wrong one is taken', () => {
  const [, , last] = rounds;
  for (const [a, b] of [[0, 1], [2, 3]]) {
    assert.deepEqual(store(last.messages[a].look, 2), store(last.messages[b].look, 2));
    assert.notDeepEqual(store(last.messages[a].look, 4), store(last.messages[b].look, 4));
  }
  assert.deepEqual(answer(last, all(last), 2).map(r => r.why), ['blurred', 'blurred', 'right', 'right']);
  const looks = last.messages.map(m => store(m.look, 2).join());
  assert.equal(new Set(looks).size, 14, 'only the two pairs collapse');
});

test('a dropped note cannot be found again', () => {
  const kept = all(rounds[0]); kept[1] = false;
  assert.deepEqual(answer(rounds[0], kept, 8).map(r => r.why), ['dropped', 'right']);
  assert.equal(answer(rounds[0], [false, false, false, false], 8)[0].found, null);
});

test('stars follow the answers, and the published sizes convert to tokens per gigabyte', () => {
  assert.equal(QUESTIONS, 8);
  assert.deepEqual([0, 2, 3, 5, 6, 7, 8].map(memoryStars), [0, 0, 1, 1, 2, 2, 3]);
  assert.deepEqual(published.map(p => p.bytes), [389120, 48068, 3514, 890]);
  assert.deepEqual(published.map(p => tokensPerGigabyte(p.bytes)), [2569, 20803, 284575, 1123595]);
});

test('sharing and dropping the two notes that say nothing about the flat wins round 2', () => {
  const round = rounds[1], idle = ['toast', 'film'], kept = round.messages.map(m => !idle.some(word => m.text.includes(word)));
  assert.equal(kept.filter(Boolean).length * noteUnits(true, 8), CAPACITY);
  assert.equal(right(answer(round, kept, 8)), round.asks.length);
  for (const ask of round.asks) assert.ok(kept[ask.note]);
});

test('the result line matches what was lost', () => {
  assert.match(memoryDetail(0, 0), /^You kept every note the questions needed, and/);
  assert.match(memoryDetail(1, 0), /^You dropped 1 note that/);
  assert.match(memoryDetail(3, 0), /^You dropped 3 notes that/);
  assert.match(memoryDetail(0, 2), /2 bits blurred 2 of them/);
  assert.match(memoryDetail(2, 2), /^You dropped 2 .* blurred 2 more/);
});
