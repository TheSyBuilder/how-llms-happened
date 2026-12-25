import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/Gpt3Toy.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" },
});
const compiled = {};
const base = createRequire(import.meta.url);
// The game kit and stylesheets are browser-only; the rule filter does not need them.
new Function("require", "exports", outputText)((id) => /\.css$|\/game\/|\/played$|\/Guess$|\/Gpt3Figure$/.test(id) ? {} : base(id), compiled);
const { pairRules, tripleRules, fittingRules, puzzles, answerOf, choicesFor, fewest, shownAs, pointsFor, maxPoints, gpt3Stars, effectOf, whyNot, gpt3Detail } = compiled;
const ex = (input, output) => ({ input: input.split(" "), output: output.split(" ") });

test("an ambiguous example leaves several rules until a telling one arrives", () => {
  assert.equal(fittingRules([ex("red red", "red red")]).length, 4);
  assert.deepEqual(fittingRules([ex("red blue", "blue red")]).map((r) => r.id), ["swap"]);
  assert.equal(fittingRules([], tripleRules).length, 6);
  assert.deepEqual(fittingRules([ex("a a b", "a b a")], tripleRules).map((r) => r.id), ["rotate", "swapBack"]);
  assert.equal(fittingRules([ex("red blue", "gold gold")], pairRules).length, 0);
});

test("the true rule always survives, and every puzzle can be settled", () => {
  assert.deepEqual(puzzles.map(fewest), [1, 1, 2, 2, 1]);
  for (const puzzle of puzzles) {
    const all = puzzle.offers.map((_, i) => i);
    for (const i of all) assert.ok(fittingRules(shownAs(puzzle, [i]), puzzle.bank).some((rule) => rule.id === puzzle.rule));
    assert.deepEqual(fittingRules(shownAs(puzzle, all), puzzle.bank).map((rule) => rule.id), [puzzle.rule]);
    assert.ok(!puzzle.offers.some((offer) => offer.join() === puzzle.query.join()));
    assert.equal(choicesFor(puzzle).length, puzzle.bank.length, "each rule gives its own answer");
    assert.ok(choicesFor(puzzle).includes(answerOf(puzzle)));
  }
});

test("two examples of the same shape are not enough where two are needed", () => {
  assert.equal(fittingRules(shownAs(puzzles[2], [0, 1]), puzzles[2].bank).length, 2);
  assert.equal(fittingRules(shownAs(puzzles[2], [0, 2]), puzzles[2].bank).length, 1);
});

test("points reward settling the rule early and treat a lucky guess as one point", () => {
  assert.equal(pointsFor(1, 1, true, true), 3);
  assert.equal(pointsFor(3, 1, true, true), 1);
  assert.equal(pointsFor(0, 1, false, true), 1);
  assert.equal(pointsFor(1, 1, true, false), 0);
  assert.equal(maxPoints, 15);
  assert.deepEqual([15, 13, 12, 9, 8, 4, 3].map(gpt3Stars), [3, 3, 2, 2, 1, 1, 0]);
});

test("an example that rules nothing out says so", () => {
  assert.equal(effectOf(puzzles[2], []), "");
  assert.equal(effectOf(puzzles[2], [3]), "“sun sun sun” crossed nothing off. Every rule still left gives the same line for it.");
  assert.equal(effectOf(puzzles[0], [1]), "“cat dog” crossed off 3 rules.");
  for (const puzzle of puzzles) for (const i of puzzle.offers.keys()) assert.doesNotMatch(effectOf(puzzle, [i]), /off 1 rules/);
});

test("a wrong answer says whether its rule was still open", () => {
  for (const puzzle of puzzles) for (const choice of choicesFor(puzzle)) if (choice !== answerOf(puzzle)) {
    assert.match(whyNot(puzzle, [], choice), new RegExp(`${puzzle.bank.length} rules still fitted`));
    assert.match(whyNot(puzzle, [...puzzle.offers.keys()], choice), /your examples had crossed off/);
  }
});

test("the result line matches the play", () => {
  const a = (i, over = {}) => ({ choice: "", used: fewest(puzzles[i]), settled: true, correct: true, points: 3, ...over }), run = (...changes) => puzzles.map((_, i) => a(i, changes[i]));
  assert.match(gpt3Detail(run()), /wrong rules get wrong/);
  assert.match(gpt3Detail(run({ settled: false })), /^You gave 1 answer /);
  assert.match(gpt3Detail(run({ settled: false }, { settled: false })), /^You gave 2 answers /);
  assert.match(gpt3Detail(run({ correct: false })), /one rule standing/);
  assert.match(gpt3Detail(run({ used: 2 })), /1 example more/);
  assert.match(gpt3Detail(run({ used: 3 })), /2 examples more/);
});
