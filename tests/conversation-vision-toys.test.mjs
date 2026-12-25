import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";
const base = createRequire(import.meta.url);
// Styles and the game kit are browser-only; the logic under test never calls them.
const stub = id => id.endsWith(".css") ? {} : id.includes("/game/") ? { default: () => null } : id.endsWith("/lib/progress") ? { markPlayed() {} } : base(id);
function load(name) {
  const source = readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" } });
  const exports = {};
  new Function("require", "exports", outputText)(stub, exports);
  return exports;
}
const chatApi = load("ConversationToy");
const { chat, finalAnswer, smallestWindow, windowStars, chatResult, recall, messages, reply, windows, ranking, chanceAfter, chatDetail } = chatApi;
const best = ["trip", "pack", "rain", "name", "correction"];
const worst = ["name", "trip", "correction", "pack", "rain"];

test("the latest user correction wins while it is inside the window", () => {
  const turns = chat(worst, "Ada", 10);
  assert.equal(turns.length, 10);
  assert.deepEqual(recall(turns), { name: "Ada", destination: "Oslo" });
  assert.equal(finalAnswer(turns, 10, "Ada").text, "You’re Ada, and we’re going to Oslo.");
  assert.equal(finalAnswer(turns, 10, "Ada").remembered, true);
});

test("a small window forgets early facts, and a forgotten correction leaves the old plan", () => {
  const turns = chat(["name", "trip", "pack", "correction", "rain"], "Ada", 4);
  const final = finalAnswer(turns, 4, "Ada");
  assert.equal(final.remembered, false);
  assert.equal(final.text, "We’re going to Oslo. Sorry, what’s your name?");
  const stale = chat(["name", "trip", "rain", "correction", "pack"], "Ada", 10);
  assert.equal(finalAnswer(stale.slice(0, 6), 6, "Ada").text, "You’re Ada, and we’re going to Kyoto.");
  assert.equal(finalAnswer([], 4, "Ada").text, "Sorry, I don’t know your name or where we’re going.");
});

test("replies are written from the window and never carry the facts forward themselves", () => {
  const forgetful = chat(["trip", "name", "correction", "rain", "pack"], "Ada", 4);
  assert.equal(forgetful.at(-1).text, "Warm layers and a rain jacket.");
  assert.equal(chat(["trip", "name", "pack", "rain", "correction"], "Ada", 4)[5].text, "Light layers and comfy shoes.");
  assert.equal(chat(["trip", "name", "rain", "pack", "correction"], "Ada", 4)[7].text, "Pack for where? I’ve lost track.");
  // Nothing was lost when no place had been named.
  assert.equal(reply("rain", []), "Where is “there”? You haven’t said yet.");
  assert.equal(chat(["pack", "trip"], "Ada", 4)[1].text, "Pack for where? You haven’t said yet.");
  for (const turn of chat(worst, "Ada", 10)) if (turn.role === "Assistant") assert.ok(!/Ada|Oslo|Kyoto/.test(turn.text));
});

test("saying both facts last fits in the smallest window; saying them first needs the whole chat", () => {
  assert.equal(smallestWindow(chat(best, "Ada", 10), "Ada"), 4);
  assert.equal(smallestWindow(chat(worst, "Ada", 10), "Ada"), 10);
  assert.equal(finalAnswer(chat(best, "Ada", 4), 4, "Ada").remembered, true);
  assert.equal(smallestWindow(chat(["trip", "correction", "pack", "rain"], "Ada", 10), "Ada"), null);
});

test("stars reward the smallest window that still remembers; plurals read correctly", () => {
  assert.deepEqual([[4, true], [6, true], [4, false], [6, false]].map(([s, r]) => windowStars(s, r)), [3, 2, 0, 0]);
  assert.equal(messages(1), "1 message");
  assert.equal(messages(4), "4 messages");
  const win = chatResult(4, true, { name: "Ada", destination: "Oslo" });
  assert.equal(win.headline, "It remembered both with a 4-message window.");
  assert.equal(win.stars, 3);
  assert.equal(chatResult(4, false, {}).stars, 0);
});

test("either window can forget, and the result says what slid out", () => {
  assert.deepEqual([...windows], [4, 6]);
  const known = (order, size) => finalAnswer(chat(order, "Ada", size), size, "Ada").known;
  for (const size of windows) assert.match(chatDetail(known(worst, size), size), size === 4 ? /both slid out/ : /^Your name had slid out/);
  assert.match(chatDetail(known(best, 4), 4), /^You said your name and the Oslo change last/);
  assert.match(chatDetail(known(["trip", "correction", "pack", "rain", "name"], 4), 4), /^The Oslo change had slid out/);
  assert.match(chatDetail(known(["trip", "pack", "correction", "rain", "name"], 6), 6), /both still in view/);
});

test("the ranking moves the chances toward whichever reply was picked", () => {
  for (const picked of [0, 1]) {
    assert.ok(chanceAfter(picked, picked) > 50 && chanceAfter(picked, 1 - picked) < 50);
    assert.equal(chanceAfter(picked, 0) + chanceAfter(picked, 1), 100);
  }
  assert.equal(ranking.next.length, ranking.replies.length);
});

const patchModule = {};
new Function("exports", ts.transpileModule(readFileSync(new URL("../src/components/vision-patches.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(patchModule);
const { patches, questions, weights, foundIn, extrasIn, pointsIn, visionDetail, patchStars, NEEDED, GRID } = patchModule;

test("the picture has sixteen patches, and the questions need different ones", () => {
  assert.equal(patches.length, GRID * GRID);
  assert.equal(NEEDED, 6);
  assert.equal(new Set(questions.flatMap(q => q.needs)).size, NEEDED, "no patch serves two questions");
});

test("the computed weights add up to one and favour exactly the patches each question needs", () => {
  for (const question of questions) {
    const w = weights(question), order = w.map((_, i) => i).sort((a, b) => w[b] - w[a]);
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.deepEqual(order.slice(0, question.needs.length).sort((a, b) => a - b), question.needs);
    assert.ok(question.needs.reduce((sum, i) => sum + w[i], 0) > .75, question.words.join(" "));
  }
  const sail = weights(questions[0]);
  assert.ok(sail[10] > sail[9] && sail[10] < sail[4], "the buoy's number draws a little weight");
});

test("only the needed patches count, and stars follow the total", () => {
  assert.equal(foundIn(questions[1], [0, 2, 9]), 2);
  assert.equal(foundIn(questions[0], []), 0);
  assert.deepEqual([0, 2, 3, 4, 5, 6].map(patchStars), [0, 0, 1, 1, 2, 3]);
});

test("an extra patch costs a point, so picking everything earns nothing", () => {
  const all = patches.map((_, i) => i);
  for (const question of questions) {
    assert.equal(pointsIn(question, question.needs), question.needs.length);
    assert.equal(pointsIn(question, [...question.needs, 6]), question.needs.length - 1);
    assert.equal(pointsIn(question, all), 0);
    assert.equal(extrasIn(question, question.needs), 0);
  }
  // Nothing that could count as "what the dog looks at" stands between the dog and the crab.
  assert.deepEqual(patches[13], { shows: "bare sand", clues: { sand: 1 } });
});

test("the result line matches the play", () => {
  assert.match(visionDetail(0, 0), /exactly the patches/);
  assert.match(visionDetail(2, 0), /^You missed 2 of the 6 patches, and picked none/);
  assert.match(visionDetail(0, 1), /^You found all 6 patches, and picked 1 /);
  assert.match(visionDetail(1, 3), /^You missed 1 of the 6 patches, and picked 3 /);
});
