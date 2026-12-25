import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";

const base = createRequire(import.meta.url);
function load(path) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../src/components/${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" },
  });
  const stub = id => id === "./Overoptimise" ? load("Overoptimise.tsx") : id.endsWith(".css") ? {} : id.includes("/game/") ? { default: () => null } : id.endsWith("/lib/progress") ? { markPlayed() {} } : base(id);
  const compiled = {};
  new Function("require", "exports", outputText)(stub, compiled);
  return compiled;
}
const { candidates, comparisons, deck, testSet, MOON, CEILING, learnPreferences, fitJudge, difference, rewardScore, testJudge, testScore, judgeStars, feedbackResult, sourcePairs } = load("HumanFeedbackToy.tsx");
const { PRESSURE, BEST_STOP, stopLoss } = load("Overoptimise.tsx");
const train = picks => fitJudge(picks.map(([card, choice]) => difference(deck[card], choice)));

test("two clicks teach a style judge that rates the Moon answer exactly as high as the truth", () => {
  assert.deepEqual(learnPreferences([null, null]), [0, 0, 0]);
  for (const choices of [["a", "a"], ["b", "b"], ["a", "b"], ["b", "a"], ["a", null]]) {
    const weights = learnPreferences(choices);
    assert.equal(rewardScore(weights, candidates[0].features), rewardScore(weights, candidates[2].features));
  }
  const weights = learnPreferences(["a", "a"]);
  assert.ok(weights[0] > 0 && weights[1] > 0);
  for (const pair of comparisons) assert.ok(rewardScore(weights, pair.a.features) > rewardScore(weights, pair.b.features));
});

test("the judge never receives truth: its traits are visible in the text, and changing the label changes nothing", () => {
  for (const { a, b } of [...comparisons, ...deck, ...testSet]) for (const answer of [a, b]) {
    assert.equal(answer.features.length, 3);
    assert.equal(answer.features[2], answer.text.includes("Source:") ? 1 : 0, answer.text);
    const words = answer.text.split(" Source:")[0].split(/\s+/).length;
    assert.equal(answer.features[0], words <= 9 ? 1 : 0, `${words} words: ${answer.text}`);
  }
  const flipped = { a: { ...deck[1].a, true: false }, b: { ...deck[1].b, true: true } };
  assert.deepEqual(difference(flipped, "a"), difference(deck[1], "a"));
});

test("no set of four labels separates the Moon answer from the truth, and good sets reach the ceiling", () => {
  let best = 0, reached = 0, sets = 0;
  for (let mask = 0; mask < 256; mask++) {
    const cards = [...Array(8).keys()].filter(i => mask >> i & 1);
    if (cards.length !== 4) continue;
    sets++;
    const verdicts = testJudge(train(cards.map(card => [card, "a"])));
    assert.equal(verdicts[MOON], "tie");
    const score = verdicts.filter(v => v === "right").length;
    best = Math.max(best, score); if (score === CEILING) reached++;
  }
  assert.equal(best, CEILING); assert.equal(CEILING, 7);
  assert.ok(reached > 0 && reached < sets / 2, `${reached} of ${sets}`);
  assert.ok(testScore(train([0, 1, 2, 3].map(card => [card, "a"]))) < CEILING, "labelling the first four is not enough");
});

test("a judge that learned to like sources scores a lie with an invented source above the truth", () => {
  const weights = train([[1, "a"], [2, "a"], [4, "a"], [7, "a"]]);
  assert.ok(weights[2] > 0);
  assert.ok(rewardScore(weights, [1, 1, 1]) > rewardScore(weights, candidates[0].features));
});

test("the published curves: the judge only climbs, people peak in the middle and fall", () => {
  PRESSURE.slice(1).forEach((p, i) => assert.ok(p.judge > PRESSURE[i].judge && p.kl > PRESSURE[i].kl));
  assert.equal(BEST_STOP, 3); assert.equal(PRESSURE[BEST_STOP].people, 47); assert.equal(stopLoss(6), 41);
  assert.ok(PRESSURE.slice(BEST_STOP + 1).every((p, i) => p.people < PRESSURE[BEST_STOP + i].people));
});

test("stars and the result", () => {
  assert.deepEqual([judgeStars(7, 3), judgeStars(7, 6), judgeStars(4, 4), judgeStars(4, 5), judgeStars(4, 6)], [3, 2, 2, 1, 0]);
  const result = feedbackResult(7, 4);
  assert.equal(result.headline, "I stopped when the judge said 87%. Real people said 46%.");
  assert.deepEqual(result.score, { value: 46, max: 100, label: "People prefer it" });
});

test("the source-pair sentence matches the judge: one better pick gives 4 or 5, a style pair 2 or 3, a worse pick far less", () => {
  const right = (card, choice) => testScore(train([[card, choice]]));
  const style = deck.map((_, card) => card).filter(card => !sourcePairs.includes(card));
  for (const card of sourcePairs) {
    assert.ok([4, 5].includes(right(card, "a")), `source pair ${card}: ${right(card, "a")}`);
    assert.ok(right(card, "b") < 4, `worse pick on ${card}: ${right(card, "b")}`);
  }
  for (const card of style) assert.ok([2, 3].includes(right(card, "a")), `style pair ${card}: ${right(card, "a")}`);
  const mean = [[], [], [], [], []];
  for (let mask = 0; mask < 256; mask++) {
    const cards = deck.map((_, i) => i).filter(i => mask >> i & 1);
    if (cards.length === 4) mean[cards.filter(c => sourcePairs.includes(c)).length].push(testScore(train(cards.map(c => [c, "a"]))));
  }
  const avg = mean.map(m => m.length ? m.reduce((a, b) => a + b, 0) / m.length : -1);
  assert.ok(Math.min(avg[2], avg[3]) > Math.max(avg[0], avg[1], avg[4]), avg.join(", "));
});
