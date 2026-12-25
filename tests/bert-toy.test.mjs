import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/BertToy.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" },
});
const compiled = {};
const base = createRequire(import.meta.url);
// The game kit and stylesheets are browser-only; the clue logic does not need them.
new Function("require", "exports", outputText)((id) => /\.css$|\/game\/|\/lib\/progress$|\/PaperBars$/.test(id) ? {} : base(id), compiled);
const { rounds, nearestFirst, chances, readers, pointsFor, fewestClues, maxPoints, bertStars, SURE, clueAt, settled, whyNot, bertDetail, deciding } = compiled;

test("chances multiply the clues and always add up to one", () => {
  for (const round of rounds) {
    assert.deepEqual(chances(round, []), [0.25, 0.25, 0.25, 0.25]);
    for (const clue of [...round.left, ...round.right]) assert.equal(clue.odds.length, 4);
    assert.ok(Math.abs(readers(round).bothSides.reduce((a, b) => a + b) - 1) < 1e-9);
  }
  const [metal] = rounds, view = chances(metal, [metal.left[0], metal.right[0]]);
  assert.ok(view[1] > 0.85, "metal and flew over together point to plane");
  assert.ok(Math.max(...chances(metal, [metal.right[0]])) < SURE);
});

test("the reader that stops at the gap is never sure; the one that sees both sides always is, and right", () => {
  assert.equal(rounds.length, 5);
  for (const round of rounds) {
    const at = round.choices.indexOf(round.answer), { stopsAtGap, bothSides } = readers(round);
    assert.ok(Math.max(...stopsAtGap) < SURE, round.answer);
    assert.ok(bothSides[at] >= 0.7 && bothSides[at] === Math.max(...bothSides), round.answer);
  }
  assert.deepEqual(rounds.map(fewestClues), [2, 1, 1, 2, 2]);
  assert.equal(maxPoints, 12);
  assert.equal(nearestFirst(rounds[4], "left")[0].text, "the old");
});

test("fewer clues score more, a wrong guess scores nothing, and three stars need near-perfect reads", () => {
  const clock = rounds[4], all = clueAt(clock, { left: 2, right: 2 });
  assert.deepEqual([[0, 2], [1, 2], [2, 2]].map(([left, right]) => pointsFor(clock, clueAt(clock, { left, right }), true)), [2, 1, 1]);
  assert.equal(pointsFor(rounds[1], clueAt(rounds[1], { left: 0, right: 1 }), true), 3);
  assert.equal(pointsFor(clock, all, false), 0);
  assert.deepEqual([12, 11, 10, 8, 7, 4, 3].map(bertStars), [3, 3, 2, 2, 1, 1, 0]);
});

// Every set of clues a player can have in front of them, for every round.
const states = rounds.flatMap((round) => Array.from({ length: round.left.length + 1 }, (_, left) => Array.from({ length: round.right.length + 1 }, (_, right) => ({ round, clues: clueAt(round, { left, right }) }))).flat()).filter(({ clues }) => clues.length);

test("no run of guesses can pass the maximum, and an early lucky guess earns 1 point", () => {
  assert.equal(rounds.reduce((sum, round) => sum + Math.max(...states.filter((s) => s.round === round).map((s) => pointsFor(round, s.clues, true))), 0), maxPoints);
  // The run from the play review: one clue a round, always guessing right, used to score 15 of 12.
  const lucky = [["left", 0], ["right", 1], ["right", 2], ["right", 3], ["right", 4]].reduce((sum, [side, i]) => sum + pointsFor(rounds[i], clueAt(rounds[i], { left: 0, right: 0, [side]: 1 }), true), 0);
  assert.equal(lucky, 1 + 3 + 3 + 1 + 1);
});

test("when a word passes 60% it is always the right one, so the hint never points at a wrong word", () => {
  for (const { round, clues } of states) if (settled(round, clues)) assert.ok(chances(round, clues)[round.choices.indexOf(round.answer)] >= SURE);
});

test("a wrong guess is told about its own word and a clue that really counts against it", () => {
  for (const { round, clues } of states) for (const [i, choice] of round.choices.entries()) if (choice !== round.answer) {
    const text = whyNot(round, clues, choice), named = [...round.left, ...round.right].filter((clue) => text.includes(clue.text));
    assert.ok(text.startsWith(`You chose “${choice}”`));
    assert.equal(named.length, 1);
    assert.ok(named[0].odds[i] < named[0].odds[round.choices.indexOf(round.answer)] / 2, `${choice}: ${named[0].text}`);
    assert.equal(text.includes("had not revealed"), !clues.includes(named[0]));
  }
  for (const round of rounds) assert.ok(round.right.includes(deciding(round)));
});

test("the result line matches the play", () => {
  const g = (points, settled = true, clues = 1) => ({ choice: "", clues, points, settled });
  assert.match(bertDetail([g(2), g(3), g(3), g(2), g(2)]), /^You stopped as soon/);
  assert.match(bertDetail([g(1), g(3), g(3), g(2), g(2)]), /more clues than you needed/);
  assert.match(bertDetail([g(0, false), g(3), g(3), g(2), g(2)]), /^1 miss came/);
  assert.match(bertDetail([g(0, false), g(0, false), g(3), g(2), g(2)]), /^2 misses came/);
  assert.match(bertDetail([g(1, false), g(3), g(3), g(2), g(2)]), /^1 right guess was lucky/);
  assert.match(bertDetail([g(0), g(3), g(3), g(2), g(2)]), /longest bar/);
});
