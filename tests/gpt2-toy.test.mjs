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
  new Function("require", "exports", outputText)((id) => stubs[id] ?? (/\.css$|\/game\/|\/progress$|\/PaperBars$|\/played$/.test(id) ? { starsFor: (v, [a, b, c]) => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0) } : base(id)), compiled);
  return compiled;
}
const counter = load("gpt2-counter.ts");
const { continueText, fewestRemovals, nextWord, pages, prompts, shelf, tokenize } = counter;
const { rounds, MAX_POINTS, cueStars, afterStep, cueDetail } = load("Gpt2Toy.tsx", { "./gpt2-counter": counter });
const without = (...ids) => pages.filter((page) => !ids.includes(page.id));

test("the counter picks the commonest next word after the longest ending it has seen", () => {
  const page = (id, text) => ({ id, title: id, parts: [["plain", text]] });
  const read = [page("a", "red cat sat. red cat sat. blue cat ran.")];
  assert.equal(nextWord(["red", "cat"], read).counts[0].word, "sat");
  assert.equal(nextWord(["blue", "cat"], read).counts[0].word, "ran");
  assert.deepEqual(nextWord(["green", "cat"], read).counts, [{ word: "sat", count: 2 }, { word: "ran", count: 1 }]);
  assert.equal(nextWord(["unseen"], read).context, "");
  assert.equal(nextWord(["unseen"], []), null);
  assert.deepEqual(tokenize("home. TL;DR: Dad"), ["home", ".", "TL;DR:", "Dad"]);
});

test("it always continues, whatever the prompt ends with", () => {
  for (const prompt of [...Object.values(prompts), "", "Zebra?", "In German:"]) assert.ok(continueText(prompt, pages).text.length > 0, prompt);
});

test("a cue has power only while some page shows it at work", () => {
  assert.equal(continueText(prompts.bare, pages).kind, "story");
  assert.equal(continueText(prompts.tldr, pages).kind, "summary");
  assert.equal(continueText(prompts.tldr, without("kite")).kind, "summary");
  assert.equal(continueText(prompts.tldr, without("bike")).kind, "summary");
  assert.notEqual(continueText(prompts.tldr, without("kite", "bike")).kind, "summary");
  assert.equal(fewestRemovals(), 2);
  assert.equal(continueText(prompts.french, pages).kind, "story");
  assert.deepEqual(shelf.map((page) => continueText(prompts.french, [...pages, page]).kind), ["story", "story", "french"]);
  assert.equal(continueText(prompts.question, [...pages, shelf[2]]).text, "Lima.");
});

test("every prediction's right answer is what the counter really does", () => {
  for (const [i, round] of rounds.entries()) {
    if (round.type !== "predict") continue;
    const output = continueText(prompts[round.prompt], i > 4 ? [...pages, shelf[2]] : pages);
    assert.ok(round.right === output.kind || round.right === output.text, round.ask);
    assert.ok(round.choices.some((choice) => choice.id === round.right));
  }
  assert.equal(MAX_POINTS, 8);
  assert.deepEqual([0, 3, 5, 7, 8].map(cueStars), [0, 1, 2, 3, 3]);
});

test("no text says the counter stayed the same, and the slang page is named only while it is still read", () => {
  const remove = rounds.find((round) => round.type === "remove");
  assert.match(afterStep(remove, ["kite", "bike"]), /slang page only talks about it/);
  assert.doesNotMatch(afterStep(remove, ["kite", "bike", "slang"]), /slang/);
  for (const round of rounds) assert.doesNotMatch(`${afterStep(round, [])} ${afterStep(round, ["slang"])}`, /counter (is the same|never changed)/);
});

test("the result line matches the play", () => {
  assert.match(cueDetail(8, 0), /every continuation, then broke one cue/);
  assert.match(cueDetail(6, 1), /^You missed 1 of 4 predictions/);
  assert.match(cueDetail(6, 0), /extra tries, or more pages/);
});
