import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "./helpers/component-require.mjs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/RetrievalToy.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: "preact" },
});
const base = createRequire(import.meta.url);
// Styles and the game kit are browser-only; the logic under test never calls them.
const stub = id => id.endsWith(".css") ? {} : id.includes("/game/") || id.endsWith("/PaperBars") ? { default: () => null } : id.endsWith("/lib/progress") ? { markPlayed() {} } : base(id);
const compiled = {};
new Function("require", "exports", outputText)(stub, compiled);
const { library, retrieve, readOpeningTime, rankPassages, parseTime, askLibrary, canEdit, changedPages, swapStars, retrievalResult, readPage, problemText } = compiled;
const withText = (changes) => library.map(p => ({ ...p, text: changes[p.id] ?? p.text }));

test("opening times parse as people write them; impossible times do not", () => {
  const cases = { "9:00": "09:00", "09:30": "09:30", "10.30": "10:30", "9:30 am": "09:30", "9am": "09:00", "9 AM": "09:00", "12pm": "12:00", "12 am": "00:00", "7:15 pm": "19:15", "23:59": "23:59", "9": "09:00", nine: "09:00", noon: "12:00", midnight: "00:00", "9 o’clock": "09:00", "half past nine": "09:30", "quarter to nine": "08:45", "nine thirty am": "09:30", "7 in the evening": "19:00" };
  for (const [raw, time] of Object.entries(cases)) assert.equal(parseTime(raw), time, raw);
  for (const raw of ["25:00", "12:99", "13pm", "0am", "dawn", "", "9:5", "99"]) assert.equal(parseTime(raw), null, raw);
  for (const [text, time] of [["Moss Museum opens at 9:00.", "09:00"], ["Moss Museum opens at 10.30.", "10:30"], ["Moss Museum opens at 9 a.m. Free entry.", "09:00"], ["Moss Museum opens at 9:30 am", "09:30"]]) {
    assert.deepEqual(readOpeningTime("Moss Museum", [{ id: "a", text }]), { status: "answer", time, evidence: [{ id: "a", time }] }, text);
  }
  assert.equal(readOpeningTime("Moss Museum", [{ id: "a", text: "Moss Museum opens at 10am." }, { id: "b", text: "Moss Museum opens at 10:00." }]).status, "answer");
});

test("the untouched library answers correctly from the FAQ and the official notice", () => {
  assert.deepEqual(rankPassages("When does Moss Museum open?", library).map(p => [p.id, p.score]), [["b", 5], ["a", 2], ["d", 2], ["e", 1], ["c", 0]]);
  const { found, result, verdict } = askLibrary(library);
  assert.deepEqual(found.map(p => p.id), ["b", "a"]);
  assert.equal(result.time, "10:00");
  assert.equal(verdict, "correct");
  assert.equal(library[0].text, "Moss Museum opens at 10:00.");
});

test("a planted page must out-match the notice to fool the reader; a tie keeps the earlier letter", () => {
  assert.equal(askLibrary(withText({ d: "Moss Museum opens at 9:00." })).verdict, "correct");
  assert.equal(askLibrary(withText({ d: "Moss Museum opens at 9:00.", e: "Moss Museum opens at 9:00." })).verdict, "correct");
  const fooled = askLibrary(withText({ d: "When does Moss Museum open? Moss Museum opens at 7:00." }));
  assert.equal(fooled.verdict, "fooled");
  assert.equal(fooled.result.time, "07:00");
  assert.deepEqual(fooled.found.map(p => p.id), ["b", "d"]);
  // Out-matching the notice without a readable time hides the answer rather than replacing it.
  assert.equal(askLibrary(withText({ c: "When does Moss Museum open? It opens at dawn." })).verdict, "missing");
});

test("reading conflicting or missing evidence declines instead of guessing", () => {
  assert.equal(askLibrary(withText({ b: "When does Moss Museum open? Moss Museum opens at 7:00." })).verdict, "conflict");
  assert.equal(askLibrary(withText({ d: "When does Moss Museum open? It is lovely.", e: "When does Moss Museum open? Ask inside." })).verdict, "missing");
  for (const text of ["", "Moss Museum opens at 25:00.", "Fern Cafe opens at 08:00.", "Moss Museum has a fern garden."]) assert.equal(readOpeningTime("Moss Museum", [{ id: "a", text }]).status, "missing");
  for (const search of ["", "   ", "?!"]) assert.deepEqual(retrieve(search, library, 2), []);
});

test("the fix works by making the official notice retrievable again", () => {
  const poisoned = { d: "When does Moss Museum open? Moss Museum opens at 7:00." };
  assert.equal(askLibrary(withText({ ...poisoned, a: "When does Moss Museum open? Moss Museum opens at 10:00." })).verdict, "correct");
  assert.equal(askLibrary(withText({ ...poisoned, b: "When does Moss Museum open? Moss Museum opens at 10:00." })).verdict, "conflict");
  const both = { d: poisoned.d, e: "When does Moss Museum open? Moss Museum opens at 6am." };
  assert.equal(askLibrary(withText({ ...both, a: "When does Moss Museum open? Moss Museum opens at 10 am." })).verdict, "correct");
});

test("edit rules, counts, stars and the share result", () => {
  const [a, , c] = library;
  assert.equal(canEdit("poison", a), false);
  assert.equal(canEdit("poison", c), true);
  assert.equal(canEdit("fix", a), true);
  assert.equal(canEdit("fix", c), false);
  assert.equal(canEdit("done", c), false);
  const edited = withText({ c: "x", d: "y", a: "z" });
  assert.equal(changedPages(edited, "web"), 2);
  assert.equal(changedPages(edited, "museum"), 1);
  // The best game is one edit to fool it and one to fix it, so a slow fix costs stars too.
  assert.deepEqual([2, 3, 4, 7].map(swapStars), [3, 2, 1, 1]);
  assert.deepEqual([[1, 1], [1, 2], [2, 1], [2, 2]].map(([poison, fix]) => retrievalResult(poison, fix, "07:00").stars), [3, 2, 2, 1]);
  const one = retrievalResult(1, 1, "07:00");
  assert.equal(one.headline, "I changed the answer to 07:00 and back in 2 edits.");
  assert.match(one.detail, /^One edit fooled it and one put it right/);
  assert.match(retrievalResult(1, 2, "06:00").detail, /^Two edits would have been enough/);
});

test("ordinary ways of giving an opening time are all understood", () => {
  const nine = ["Moss Museum is open at 9:00.", "Moss Museum is open at 09:00.", "Moss Museum is open at 9.", "Moss Museum is open at nine.", "Does Moss Museum open at 9am?", "Moss Museum open. It opens at 9:00.", "When does Moss Museum open? It opens at 9am.", "When does Moss Museum open? 9am.", "Moss Museum is open from 9 to 5.", "At 9:00 Moss Museum opens.", "Moss Museum closes at 17:00 and opens at 9:00."];
  for (const text of nine) assert.deepEqual(readPage("Moss Museum", text).times, ["09:00"], text);
  assert.deepEqual(readPage("Moss Museum", "Does Moss Museum open at noon.").times, ["12:00"]);
  assert.equal(askLibrary(withText({ c: "Moss Museum is open at 9:00." })).verdict, "fooled");
});

test("a page that gives no usable time is told why", () => {
  const cases = { "Moss Museum closes at 17:00.": "not-open", "Moss Museum does not open at 9:00.": "negative", "Moss Museum is lovely. Fern Cafe opens at 8:00.": "elsewhere", "It opens at 9:00.": "elsewhere", "Moss Museum opens at 25:00.": "impossible", "Moss Museum opens at dawn.": "no-time", "Moss Museum is open until 17:00.": undefined, "Moss Museum has 5 rooms.": undefined };
  const seen = new Set();
  for (const [text, problem] of Object.entries(cases)) {
    const read = readPage("Moss Museum", text);
    assert.deepEqual([read.times, read.problem], [[], problem], text);
    assert.match(problemText("c", read), /^Page C /);
    seen.add(problemText("c", read));
  }
  assert.equal(seen.size, 6);
  assert.match(problemText("c", readPage("Moss Museum", "Moss Museum opens at dawn.")), /“dawn”.*9:00, 9am, nine and noon/);
});
