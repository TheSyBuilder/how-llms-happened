import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from './helpers/component-require.mjs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/RnnLanguageToy.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'preact' } });
const base = createRequire(import.meta.url);
const require = id => id.endsWith('.css') || id.includes('/game/') || id.endsWith('/progress') ? {} : base(id);
const toy = {};
new Function('require', 'exports', outputText)(require, toy);
const { readWord, barkChance, targets, judge, par, parTotal, rnnStars, phrases, sentenceOf } = toy;
const words = n => ['the', 'dogs', ...Array(n).fill('outside')];
const added = chosen => chosen.join(' ').split(' ').filter(Boolean).length;
// Every set of phrases, in the order listed. Order does not matter to either reader once the noun is out of view.
const sets = Array.from({ length: 2 ** phrases.length }, (_, mask) => phrases.filter((_, i) => mask >> i & 1));

test('a fixed window loses the noun but the running state keeps it', () => {
  const many = sentenceOf('dogs', ['over there', 'outside']), one = sentenceOf('dog', ['over there', 'outside']);
  assert.equal(barkChance(many, 3), .5);
  assert.equal(barkChance(one, 3), .5);
  assert.ok(barkChance(many) > .5);
  assert.ok(barkChance(one) < .5);
  const start = [.5, .5]; readWord(start, 'dogs'); assert.deepEqual(start, [.5, .5]);
});

test('extra neutral words weaken the running clue monotonically', () => {
  let previous = 1;
  for (let k = 0; k < 10; k++) { const p = barkChance(words(k)); assert.ok(p > .5 && p < previous); previous = p; }
});

test('each target can be beaten at par and never with fewer words', () => {
  for (const target of targets) {
    const winning = sets.filter(chosen => judge(sentenceOf(target.clue, chosen), target).beaten).map(added);
    assert.equal(Math.min(...winning), par(target));
  }
});

test('the last target punishes waiting too long', () => {
  const winning = new Set(sets.filter(chosen => judge(sentenceOf('dogs', chosen), targets[2]).beaten).map(added));
  assert.deepEqual([...winning], [5]);
  const late = judge(sentenceOf('dogs', ['by the gate', 'with muddy paws']), targets[2]);
  assert.ok(late.window < .55 && late.rnn < targets[2].need);
});

test('strokes map to stars with par earning three', () => {
  assert.equal(parTotal, 11);
  assert.deepEqual([11, 12, 13, 14, 17, 18].map(rnnStars), [3, 2, 2, 1, 1, 0]);
});
