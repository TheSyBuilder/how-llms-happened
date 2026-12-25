import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from './helpers/component-require.mjs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/NeuralLanguageToy.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'preact' } });
const base = createRequire(import.meta.url);
// The game kit, progress store and stylesheet are not needed to test the model and scoring.
const drift = {};
new Function('exports', ts.transpileModule(readFileSync(new URL('../src/components/word-drift.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(drift);
const require = id => id === './word-drift' ? drift : id.endsWith('.css') || id.includes('/game/') || id.endsWith('/progress') ? {} : base(id);
const toy = {};
new Function('require', 'exports', outputText)(require, toy);
const { words, vectors, lessons, freshPredictor, satChance, teach, shiftsAfter, jumpers, scoreCalls, neuralStars, reasonFor, maxScore, jumpThreshold } = toy;

test('every word moves a little and similar words move a lot, with a clear gap between', () => {
  let model = freshPredictor();
  for (const lesson of lessons) {
    const shifts = shiftsAfter(model, lesson);
    for (const word of words) {
      const size = Math.abs(shifts[word]);
      assert.ok(size > 0, `${lesson.word} → ${word}`);
      if (word !== lesson.word) assert.ok(size >= jumpThreshold + 2 || size <= jumpThreshold - 2, `${lesson.word} → ${word}: ${size}`);
    }
    model = teach(model, lesson);
  }
});

test('teaching cat moves dog far and car only through the shared bias', () => {
  const start = freshPredictor();
  for (const word of words) assert.equal(satChance(start, word), .5);
  assert.deepEqual(jumpers(start, lessons[0]), ['dog', 'horse']);
  const after = teach(start, lessons[0]);
  assert.ok(satChance(after, 'dog') > .6);
  assert.ok(satChance(after, 'car') > .5 && satChance(after, 'car') < .53);
  assert.equal(satChance({ ...after, bias: 0 }, 'car'), .5);
  assert.deepEqual(vectors.car.slice(0, 2), [0, 0]);
  assert.deepEqual(start, freshPredictor());
});

test('calls score one point per other word and stars need the last round too', () => {
  const model = freshPredictor();
  assert.equal(scoreCalls(model, lessons[0], { dog: true, horse: true, bike: false, car: false }), 4);
  assert.equal(scoreCalls(model, lessons[0], { dog: true, horse: false, bike: false, car: false }), 3);
  assert.equal(scoreCalls(model, lessons[0], {}), 0);
  assert.equal(maxScore, 16);
  const play = call => { let score = 0, m = freshPredictor(); for (const lesson of lessons) { const jumped = jumpers(m, lesson); score += scoreCalls(m, lesson, Object.fromEntries(words.map(word => [word, call(jumped.includes(word))]))); m = teach(m, lesson); } return score; };
  assert.equal(play(jump => jump), maxScore);
  // The same answer everywhere, and a fair coin on average, stay under the first star.
  for (const same of [true, false]) assert.equal(neuralStars(play(() => same), true), 0);
  assert.equal(neuralStars(8, true), 0);
  assert.deepEqual([[16, true], [16, false], [13, true], [12, false], [11, true]].map(([n, near]) => neuralStars(n, near)), [3, 2, 2, 1, 0]);
});

test('the reason given for a word fits what the word did', () => {
  let model = freshPredictor();
  for (const lesson of lessons) {
    const jumped = jumpers(model, lesson);
    for (const word of words) if (word !== lesson.word) {
      const reason = reasonFor(lesson, word, jumped.includes(word)), overlap = vectors[lesson.word].some((x, i) => x * vectors[word][i] > 0);
      assert.match(reason, jumped.includes(word) ? /^It shares “/ : overlap ? /only a little/ : /no traits/);
    }
    model = teach(model, lesson);
  }
  assert.equal(reasonFor(lessons[1], 'horse', false), 'It shares no traits with car.');
});

test('each drift step follows the measured slope of the loss', () => {
  const { startModel, driftStep, driftText, driftRate, driftDecay, nextChances, nexts } = drift, text = driftText(['sat', 'slept']);
  const loss = model => text.reduce((sum, [word, next]) => sum - Math.log(nextChances(model, word)[nexts.indexOf(next)]), 0) + driftDecay / 2 * [...Object.values(model.places), ...model.weights].flat().reduce((sum, x) => sum + x * x, 0);
  const stepped = driftStep(startModel(), text), at = 1e-5;
  for (const [get, set] of [[m => m.places.dog[0], (m, v) => { m.places.dog[0] = v; }], [m => m.weights[2][1], (m, v) => { m.weights[2][1] = v; }], [m => m.bias[1], (m, v) => { m.bias[1] = v; }]]) {
    const up = startModel(), down = startModel(); set(up, get(up) + at); set(down, get(down) - at);
    const slope = (loss(up) - loss(down)) / (2 * at);
    assert.ok(Math.abs(get(startModel()) - driftRate * slope - get(stepped)) < 1e-6);
  }
});

test('dog lands beside the word whose company it keeps', () => {
  const { drift: run, landing, apart, startModel } = drift, end = company => run(company).at(-1), gap = m => apart(m.places.dog, m.places.cat);
  const { places } = startModel();
  assert.ok(apart(places.dog, places.car) < apart(places.dog, places.cat) / 1.9);
  assert.ok(Math.abs(gap(startModel()) - 1.9) < .01);assert.ok(Math.abs(gap(end(['sat', 'slept'])) - .15) < .01);
  assert.equal(landing(end(['slept', 'sat'])), 'cat');assert.equal(landing(end(['stopped', 'rusted'])), 'car');
  for (const mixed of [['sat', 'stopped'], ['sat', 'rusted'], ['slept', 'stopped'], ['slept', 'rusted']]) assert.equal(landing(end(mixed)), 'between', mixed.join());
});
