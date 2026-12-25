import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";

const base = createRequire(import.meta.url);
function load(file, stubs = {}) {
  const source = readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" } });
  const compiled = {};
  new Function("require", "exports", outputText)((id) => stubs[id] ?? (/\.css$|\/game\/|\/played$|\/PaperBars$/.test(id) ? {} : base(id)), compiled);
  return compiled;
}
const net = load("pretraining-net.ts");
const { blank, endings, labelsNeeded, mainAxis, positive, readSentences, rightCount, sentencesFor, teach, words } = net;
const { accountOf, place, pretrainingDetail, pretrainingStars, wastedRatings } = load("PretrainingToy.tsx", { "./pretraining-net": net });
const all = words.map((_, i) => i);

test("no reading sentence names a rating, and words in a group do not all share the same endings", () => {
  for (const ending of endings) assert.doesNotMatch(ending, /positive|negative|good|bad|smile|sigh|great/i);
  const sets = sentencesFor(-1).filter(({ word }) => positive[word]).map(({ ends }) => [...ends].sort().join());
  assert.equal(new Set(sets).size, 4);
  assert.equal(sentencesFor(-1).flatMap(({ ends }) => ends).length, 24);
});

test("reading alone rates nothing; it only moves the dots into two piles", () => {
  for (const misled of all) {
    const dots = readSentences(misled), [cos, sin] = mainAxis(dots), side = dots.map(([x, y]) => Math.sign(x * cos + y * sin));
    assert.equal(rightCount(teach(dots, [])), 0);
    const group = (want) => new Set(all.filter((i) => i !== misled && positive[words[i]] === want).map((i) => side[i]));
    assert.equal(group(1).size, 1); assert.equal(group(0).size, 1);
    const home = [...group(positive[words[misled]])][0];
    assert.equal(side[misled], -home, `${words[misled]} should land in the other pile`);
    assert.ok(Math.max(...blank.map((v) => Math.hypot(...v))) < 0.03);
  }
});

test("whichever word is misread, it plus any one label per pile teaches the reader all eight", () => {
  for (const misled of all) {
    const dots = readSentences(misled), rest = (want) => words.filter((word, i) => i !== misled && positive[word] === want);
    for (const good of rest(1)) for (const bad of rest(0)) for (const order of [[words[misled], good, bad], [bad, good, words[misled]]]) assert.equal(rightCount(teach(dots, order)), 8, order.join());
    for (const good of rest(1)) for (const bad of rest(0)) assert.ok(rightCount(teach(dots, [good, bad])) < 8);
  }
});

test("without reading, a label teaches only its own word, so all eight are needed", () => {
  for (let count = 0; count <= 8; count++) assert.equal(rightCount(teach(blank, words.slice(0, count))), count);
  assert.equal(labelsNeeded(["splendid", "lovely", "awful"], blank), 8);
  assert.equal(labelsNeeded(["splendid", "lovely", "awful"], readSentences(4)), 3);
});

test("every word keeps its own row on the map", () => {
  for (const dots of [blank, readSentences(4), teach(blank, ["lovely", "awful"]).dots, teach(readSentences(1), ["dreadful", "lovely"]).dots]) {
    const spots = place(dots, mainAxis(readSentences(4)));
    assert.equal(new Set(spots.map((spot) => spot.word)).size, 8);
    assert.equal(new Set(spots.map((spot) => `${spot.left}:${spot.row}`)).size, 8);
    for (const spot of spots) assert.ok(spot.x >= 100 && spot.x <= 240 && spot.row > 8 && spot.row < 102);
  }
});

test("beyond three labels, stars reward few of them", () => {
  const dots = readSentences(4);
  assert.deepEqual([4, 5, 6, 7, 8].map((count) => pretrainingStars(4, dots, words.slice(0, count))), [2, 1, 1, 0, 0]);
});

test("spotting the misread word and naming each pile earns three stars, and random tapping rarely does", () => {
  let lucky = 0, games = 0;
  for (const misled of all) {
    const dots = readSentences(misled), odd = words[misled];
    for (const a of words) for (const b of words) for (const c of words) {
      if (new Set([a, b, c]).size < 3) continue;
      const played = rightCount(teach(dots, [a, b])) === 8 ? [a, b] : [a, b, c];
      const stars = rightCount(teach(dots, played)) === 8 ? pretrainingStars(misled, dots, played) : 0;
      games++; if (stars === 3) lucky++;
      if (a === odd) assert.equal(stars, positive[b] === positive[c] ? 2 : 3, played.join());
    }
  }
  assert.ok(lucky / games <= 0.1, `${(100 * lucky / games).toFixed(1)}% of random games earn three stars`);
});

test("every rating gets a visible account that matches the map", () => {
  for (const misled of all) {
    const dots = readSentences(misled), odd = words[misled], other = words.find((word) => word !== odd);
    const first = accountOf(misled, dots, [odd]);
    assert.match(first, new RegExp(`“${odd}” is (positive|negative), but it was read with the other pile’s endings`));
    assert.ok(first.includes(`${rightCount(teach(dots, [odd]))} of 8 right`));
    assert.match(accountOf(misled, dots, [other]), /share a pile, so one rating gave the reader \d of 8 right/);
    const same = words.find((word) => word !== odd && word !== other && positive[word] === positive[other]);
    assert.equal(/taught it nothing new/.test(accountOf(misled, dots, [other, same])), wastedRatings(dots, [other, same]) === 1);
  }
  assert.equal(accountOf(4, readSentences(4), []), "");
});

test("the result never says a pile was rated at once when every word was used", () => {
  const dots = readSentences(4), slow = [...words.filter((word) => word !== "splendid"), "splendid"];
  assert.equal(wastedRatings(dots, slow), 6);
  assert.match(pretrainingDetail(4, dots, slow), /^6 of your 8 ratings went to words the reader already had right/);
  assert.match(pretrainingDetail(4, dots, ["splendid", "lovely", "awful"]), /You spotted/);
  assert.match(pretrainingDetail(4, dots, ["lovely", "awful", "splendid"]), /^1 of your 3 ratings went to a word/);
  assert.match(pretrainingDetail(4, dots, ["lovely", "splendid", "awful"]), /pulled its pile the wrong way until you rated more words/);
  assert.match(pretrainingDetail(4, dots, ["lovely", "awful", "tedious", "splendid"]), /2 of your 4 ratings went to words/);
});
