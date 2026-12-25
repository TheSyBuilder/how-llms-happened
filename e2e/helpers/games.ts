// One winning (or at least finishing) play-through per chapter game, driven like a player would.
// Each game uses one input style; the spec runs them on desktop Chromium in English.
import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { dayNumber, secretFor } from "../../src/components/early/vector-game";

export type Input = "mouse" | "keyboard" | "touch";
export type Driver = {
  page: Page;
  input: Input;
  /** Presses a control the way this game's player does: click, tap, or focus and Enter. */
  act: (target: Locator) => Promise<void>;
  /** Advances the fake clock (only for games with `clock: true`). */
  tick: (ms: number) => Promise<void>;
};
export type Game = {
  input: Input;
  /** Install page.clock and pause it once the page has hydrated; time moves only through `tick`. */
  clock?: boolean;
  /** Fixed calendar date for date-based puzzles (timers keep running). */
  date?: string;
  reducedMotion?: boolean;
  /** Status after Play again when it deliberately differs from the first load (default: the same as the first load). */
  replayStatus?: RegExp;
  play: (d: Driver) => Promise<void>;
};

export const CLOCK_START = new Date("2026-11-11T09:00:00");
const button = (page: Page, name: string | RegExp) => page.locator("#play").getByRole("button", { name, exact: typeof name === "string" });
const primary = (page: Page, scope: string) => page.locator(`${scope} .game-btn.is-primary`);
async function keyRange(d: Driver, selector: string, steps: number) {
  const slider = d.page.locator(selector);
  await slider.focus();
  for (let i = 0; i < Math.abs(steps); i++) await slider.press(steps > 0 ? "ArrowRight" : "ArrowLeft");
}
async function setRange(page: Page, selector: string, value: number) {
  await page.locator(selector).evaluate((input: HTMLInputElement, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(v));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

export const games: Record<string, Game> = {
  "next-letter": {
    input: "keyboard",
    async play({ page }) {
      await page.locator(".markov-key").first().focus();
      // A fixed, lopsided pattern: the predictor needs 30 presses either way.
      for (let i = 0; i < 30; i++) await page.keyboard.press(i % 3 === 0 ? "ArrowRight" : "a");
    },
  },
  "zero-counts": {
    input: "touch",
    async play({ page, act }) {
      const order = async (drinks: string[]) => {
        for (const drink of drinks) await act(page.locator(".zero-menu button", { hasText: drink }));
        await act(button(page, /Serve/));
      };
      await order(["tea", "coffee", "tea"]);
      await order(["juice", "tea", "tea"]);
      await order(["tea", "juice", "tea"]);
      await order(["water", "coffee", "tea"]);
      await order(["milk", "milk", "juice"]);
      for (const cup of [0, 4, 5]) await act(page.locator(".zero-past button").nth(cup));
      await setRange(page, "#zero-reserve", 10);
      await act(primary(page, ".zero-rescue"));
    },
  },
  eliza: {
    input: "keyboard",
    async play({ page }) {
      const input = page.locator("#eliza-input");
      for (const message of ["I like pizza.", "Pizza and chips.", "Hello", "Hello"]) {
        if (await page.locator(".result-card").count()) break;
        await input.focus();
        await page.keyboard.type(message);
        await page.keyboard.press("Enter");
      }
    },
  },
  speech: {
    input: "keyboard",
    async play({ page, act }) {
      for (const phrase of ["recognize speech", "ice cream", "a nice man", "this guy", "four candles", "sale"]) {
        await act(button(page, phrase));
        await act(page.locator(".speech-next"));
      }
    },
  },
  backpropagation: {
    input: "keyboard",
    reducedMotion: true,
    async play({ page, act }) {
      // By hand: push the answer's bias down until it says no to everything, then change three more weights and stop.
      for (const [name, key, times] of [["answer’s bias", "PageDown", 2], ["light 1 → top unit", "End", 1], ["light 6 → top unit", "Home", 1], ["top unit → answer", "PageDown", 2]] as const) {
        const weight = page.locator(".bp-net").getByRole("slider", { name, exact: true });
        await weight.focus();
        for (let i = 0; i < times; i++) await weight.press(key);
      }
      await act(button(page, "I give up"));
      for (const [connection, way] of [["top unit → answer", "Down"], ["light 4 → top unit", "Down"], ["light 1 → top unit", "Up"]] as const) {
        await act(button(page, connection));
        await act(button(page, way));
        await act(button(page, "Send the error back"));
        await act(button(page, /^(Next mistake|Now let it learn)$/));
      }
      await act(button(page, "Fast"));
      await act(button(page, "Go"));
      // Some random starts really do get stuck; do what a player would and draw new weights.
      const finished = page.locator(".bp-found"), stuck = button(page, "Keep waiting");
      for (let start = 0; start < 12; start++) {
        await expect(finished.or(stuck)).toBeVisible({ timeout: 15_000 });
        if (await finished.isVisible()) break;
        await act(button(page, "New random start"));
        await expect(stuck).toBeHidden();
      }
      await act(button(page, "See my result"));
    },
  },
  elman: {
    input: "keyboard",
    reducedMotion: true,
    async play({ page, act }) {
      for (const last of ["fished", "farms", "down"]) {
        for (let word = 0; word < 3; word++) await act(primary(page, ".elman-side"));
        await act(page.locator(".elman-words button", { hasText: last }));
        await act(primary(page, ".elman-side"));
      }
      await act(button(page, "No, it stays"));
      await act(button(page, "Go to part 2"));
      await act(button(page, "Train the reader"));
      await expect(page.locator(".elman-line")).toContainText("Trained.", { timeout: 15_000 });
      // Cut wherever the reader's error is tall, as a player reading the curve would.
      const letters = page.locator("button.elman-letter");
      for (let i = 0; i < (await letters.count()); i++) {
        const error = Number(/Error ([\d.]+)/.exec((await letters.nth(i).getAttribute("aria-label"))!)![1]);
        if (error > 0.38) await act(letters.nth(i));
      }
      await act(button(page, "Check my cuts"));
      await expect(page.locator(".elman-line")).toContainText("6 found, 0 wrong.");
      await act(button(page, "See my result"));
    },
  },
  lstm: {
    input: "keyboard",
    clock: true,
    async play({ page, act, tick }) {
      for (let vault = 0; vault < 3; vault++) {
        await act(button(page, /Start vault/));
        await tick(50);
        for (let step = 0; step < 200; step++) {
          const state = await page.evaluate(() => {
            const incoming = document.querySelector(".vault-incoming")?.className ?? "";
            const gates = [...document.querySelectorAll<HTMLButtonElement>(".vault-gate")];
            return { incoming, keep: gates[0]!.getAttribute("aria-pressed"), write: gates[1]!.getAttribute("aria-pressed"), bell: !gates[2]!.disabled };
          });
          if (state.bell) { await page.keyboard.press("r"); break; }
          // Write each code in, forget only when a new code replaces the old one.
          const keep = !state.incoming.includes("is-new-code"), write = /is-code|is-new-code/.test(state.incoming);
          if (String(keep) !== state.keep) await page.keyboard.press("k");
          if (String(write) !== state.write) await page.keyboard.press("w");
          await tick(300);
        }
        await tick(50);
        await act(primary(page, ".vault-top"));
        await tick(50);
      }
    },
  },
  "neural-language-model": {
    input: "touch",
    async play({ page, act }) {
      const plan = [["dog", "horse"], ["bike"], ["cat", "dog", "bike"], ["horse", "car"]];
      for (const words of plan) {
        for (const card of await page.locator(".nlm-card:not(.is-taught)").all()) {
          const word = (await card.locator(".nlm-word").textContent())!;
          await act(card.getByRole("button", { name: words.includes(word) ? "Big jump" : "Small shift" }));
        }
        await act(button(page, "Teach it"));
        await act(button(page, /^(Next lesson|Last round)$/));
      }
      await act(button(page, "sat"));
      await act(button(page, "slept"));
      await act(button(page, "Let it learn"));
      await expect(button(page, "See my result")).toBeVisible({ timeout: 10_000 });
      await act(button(page, "See my result"));
    },
  },
  "rnn-language-model": {
    input: "touch",
    async play({ page, act }) {
      for (const words of [["next door"], ["over there", "next door"], ["over there", "by the gate"]]) {
        for (const phrase of words) await act(page.locator(".rnn-tiles button", { hasText: phrase }));
        await act(primary(page, ".rnn-actions"));
        await act(primary(page, ".rnn-actions"));
      }
    },
  },
  "word-vectors": {
    input: "keyboard",
    date: "2026-11-01T12:00:00",
    replayStatus: /^Practice word · 0 guesses$/,
    async play({ page, act }) {
      const field = page.locator("#vector-guess");
      await expect(field).toBeEnabled({ timeout: 10_000 });
      for (const word of ["water", "cats", "music"]) { await field.focus(); await page.keyboard.type(word); await page.keyboard.press("Enter"); }
      await act(button(page, /Hint/));
      await field.focus();
      await page.keyboard.type(secretFor(dayNumber(new Date("2026-11-01T12:00:00"))));
      await page.keyboard.press("Enter");
    },
  },
  graves: {
    input: "mouse",
    replayStatus: /^Line 1 \/ 8$/, // keeps the trained bot and starts a fresh set of lines
    async play({ page, act }) {
      await act(button(page, "Train my bot"));
      // Hot enough for a star. The slider locks once a line has started.
      await setRange(page, "#graves-temperature", 1);
      await act(button(page, "Pick a letter"));
      await expect(button(page, "Pick a letter")).toBeEnabled();
      for (let i = 0; i < 8; i++) {
        const write = button(page, "Write the rest"), finish = button(page, "Finish with my best line");
        // A picked letter can end the line by itself.
        if (await write.count()) { await act(write); const skip = button(page, "Skip to the end"); await expect(skip.or(finish).or(button(page, "Start another line")).first()).toBeVisible(); if (await skip.count()) await skip.click({ timeout: 2_000 }).catch(() => undefined); }
        await expect(page.locator(".graves-odds")).toHaveCount(0);
        if (await finish.count()) { await act(finish); break; }
        await act(button(page, "Start another line"));
      }
      await act(button(page, "Neither, the chance is the same"));
      await act(button(page, "See my result"));
    },
  },
  "sequence-to-sequence": {
    input: "mouse",
    async play({ page, act }) {
      // Pack everything, then leave out what the reader can guess.
      for (const guessable of [[], ["lake", "ducks"], ["morning", "brown", "mail carrier", "letters"]]) {
        await act(button(page, "Pack every word"));
        for (const word of guessable) await act(page.locator(".s2s-sentence").getByRole("button", { name: word, exact: true }));
        await act(button(page, "Read the note"));
        await act(primary(page, ".s2s-actions"));
      }
    },
  },
  attention: {
    input: "touch",
    async play({ page, act }) {
      // The word that takes the biggest share of each look, by position in the English sentence.
      for (const looks of [[3, 6, 5, 4], [5, 7, 6], [12]]) {
        for (const word of looks) {
          await act(page.locator(".att-english button").nth(word));
          await act(primary(page, ".att-actions"));
        }
        await act(primary(page, ".att-actions"));
      }
    },
  },
  tokens: {
    input: "keyboard",
    async play({ page, act }) {
      await expect(page.locator(".tok-loading")).toHaveCount(0, { timeout: 10_000 });
      const type = async (field: Locator, text: string) => { await field.focus(); await page.keyboard.type(text); };
      await type(page.locator("#tok-name-input"), "Ada Lovelace");
      for (const pair of ["e and s", "es and t", "l and o", "lo and w"]) {
        await act(page.locator(".tok-pairs").getByRole("button", { name: pair, exact: true }));
        await act(button(page, "Glue it"));
      }
      await type(page.getByLabel("A long word"), "international");
      for (const word of ["phytohemagglutinin", "strawberry"]) {
        const field = page.getByLabel("A real English word");
        await field.fill("");
        await type(field, word);
        await act(page.locator(".tok-row button"));
      }
      await act(page.locator(".tok-choices button").nth(1));
      await act(page.locator(".tok-choices button").nth(2));
      await act(page.locator(".tok-finish"));
    },
  },
  "drop-recurrence": {
    input: "mouse",
    clock: true,
    async play({ page, act, tick }) {
      const back = (distance: number) => page.locator(".wire-distances").getByRole("button", { name: String(distance), exact: true });
      // Two layers: look back 1 and 2, then 3, 6, 9, 12 and 15. That is 64 of the 66 wires.
      await act(back(2));
      await act(button(page, "+ Add a layer"));
      for (const distance of [3, 6, 9, 12, 15]) await act(back(distance));
      await act(button(page, "Play the signal"));
      await tick(2_000);
      await act(button(page, "See the real designs"));
      await tick(3_000);
      await act(button(page, "Stretch the sentence"));
      for (const winner of [1, 2, 1, 2]) {
        await act(page.locator(".game-choices button").nth(winner));
        await act(primary(page, ".wire-actions"));
      }
    },
  },
  transformer: {
    input: "keyboard",
    async play({ page, act }) {
      await expect(page.locator(".tf-to").first()).toBeEnabled({ timeout: 10_000 });
      for (let i = 0; i < 6; i++) {
        await act(page.locator(".tf-to.is-choice:not(:disabled), .tf-choices button").first());
        await act(button(page, "Lock it in"));
        await act(button(page, i < 5 ? "Next question" : "See your result"));
      }
    },
  },
  pretraining: {
    input: "mouse",
    async play({ page, act }) {
      await act(button(page, "Let the first one read 24 sentences"));
      for (const word of ["splendid", "delightful", "dreadful"]) await act(page.locator(".pt-words button", { hasText: word }));
    },
  },
  bert: {
    input: "touch",
    async play({ page, act }) {
      const left = () => act(button(page, /Reveal a left clue/)), right = () => act(button(page, /Reveal a right clue/));
      const word = (name: string) => act(page.locator(".bt-game .game-choices button", { hasText: name }));
      await left(); await right(); await word("plane"); await act(button(page, "Next round"));
      await right(); await word("socks"); await act(button(page, "Next round"));
      await right(); await word("giraffe"); await act(button(page, "Next round"));
      await left(); await right(); await word("fish"); await act(button(page, "Next round"));
      await right(); await right(); await word("clock"); await act(button(page, "See your result"));
    },
  },
  "gpt-2": {
    input: "touch",
    async play({ page, act }) {
      const next = () => act(primary(page, ".g2-game"));
      await act(button(page, "More story")); await next();
      await act(button(page, "A short summary")); await next();
      // The cue survives losing one of its two example pages, and dies with both.
      await act(button(page, "Remove: Forum post: the kite")); await act(button(page, "Count again without them"));
      await expect(page.locator(".g2-written")).toHaveText("Ana needs a new bike.");
      await act(button(page, "Remove: Forum post: the bike")); await act(button(page, "Count again without them"));
      await expect(page.locator(".g2-written")).not.toHaveText("Ana needs a new bike."); await next();
      await act(button(page, "More story")); await next();
      await act(button(page, "Add: Phrase book")); await act(button(page, "Count again with it")); await next();
      await act(button(page, "Lima")); await next();
    },
  },
  "scaling-laws": {
    input: "keyboard",
    async play(d) {
      const { page, act } = d;
      await act(button(page, "Lock in my guess"));
      await act(button(page, "Predict again with new axes"));
      await act(button(page, "Across: ×10 steps")); await act(button(page, "Up: steps multiply"));
      // The ruler meets every dot at the fit's own value, 2.12.
      await setRange(page, "#sl-guess", 2.12);
      await act(button(page, "Lock in my guess"));
      await act(button(page, /smooth line/));
      await act(button(page, "12%")); await act(button(page, "Give me the controls"));
      await act(button(page, "Whole answer or nothing"));
      await keyRange(d, "#sl-length", 15);
      await act(button(page, "Keep this jump"));
      await act(button(page, "Count each token")); await act(button(page, "Is it always the score?"));
      await act(button(page, /stayed flat/)); await act(button(page, "See my result"));
    },
  },
  retrieval: {
    input: "mouse",
    async play({ page, act }) {
      // Poison: one web page now answers the question word for word, with the wrong time.
      await page.locator("#rag-passage-c").fill("Moss Museum opens at 09:00. When does it open?");
      await expect(page.getByTestId("retrieval-answer")).toHaveText("Moss Museum opens at 09:00.");
      await act(button(page, "Lock in the trick"));
      await expect(page.locator("#rag-passage-a")).toBeVisible();
      // Fix: the official notice outranks the poisoned page.
      await page.locator("#rag-passage-a").fill("When does Moss Museum open? Moss Museum opens at 10:00.");
      await expect(page.getByTestId("retrieval-answer")).toHaveText("Moss Museum opens at 10:00.");
      await act(button(page, "Lock in the fix"));
    },
  },
  "gpt-3": {
    input: "mouse",
    async play({ page, act }) {
      const ask = (words: string) => act(page.locator(".g3-ask button", { hasText: words }));
      const answer = async (words: string) => { await act(button(page, words)); await act(primary(page, ".g3-game")); };
      await ask("cat dog"); await answer("moon sun");
      await ask("cat dog fox"); await answer("blue green red");
      await ask("dog dog cat"); await ask("dog cat dog"); await answer("green blue red");
      await ask("cat fox cat"); await ask("cat fox fox"); await answer("two one three");
      await ask("bee ant cat"); await answer("fig lime pear");
      await act(button(page, "Lock in my guess")); await act(button(page, "See your result"));
    },
  },
  "mixture-of-experts": {
    input: "keyboard",
    reducedMotion: true,
    async play({ page, act }) {
      await act(button(page, "One takes nearly all"));
      await act(button(page, "Push them to share"));
      await setRange(page, "#moe-push", 3);
      await act(button(page, "Train again from scratch"));
      await act(button(page, "What did each one learn?"));
      await act(button(page, "Vowels")); await act(button(page, "See my result"));
    },
  },
  clip: {
    input: "keyboard",
    async play({ page, act }) {
      // Match each picture to its caption by reading both, as a player would.
      const words = async (selector: string, label: boolean) => page.locator(selector).evaluateAll((nodes, named) => nodes.map((n) => named ? n.getAttribute("aria-label")!.replace(/^Picture \d: a /, "") : [...n.children].map((w) => w.textContent).join(" ")), label);
      const captions = await words(".clip-cap", false), pictures = await words(".clip-grid > .clip-pic", true);
      for (const [row, text] of pictures.entries()) await act(page.locator(".clip-cell").nth(row * 5 + captions.indexOf(text)));
      await act(button(page, "Lock in my marks"));
      await expect(page.locator("#play .goal-score")).toContainText("5 / 12");
      await act(button(page, "Show the untrained model"));
      await act(page.locator(".clip-pick button").nth(2));
      await act(button(page, "Fast"));
      await act(button(page, "Train"));
      await expect(button(page, "Next: never seen")).toBeVisible({ timeout: 20_000 });
      await act(button(page, "Next: never seen"));
      for (let i = 0; i < 4; i++) await act(page.locator(".clip-guesses li").nth(i).getByRole("button", { name: "Names it" }));
      await act(button(page, "Test it"));
      await act(button(page, "Now try to fool it"));
      await page.locator(".clip-page").focus();
      await page.keyboard.press("Space");
      await expect(page.locator(".clip-flips")).toHaveText(/^1 of 12 pixels flipped/);
      await act(button(page, "See my score"));
    },
  },
  "human-feedback": {
    input: "touch",
    async play({ page, act, tick }) {
      await act(page.locator(".hf-pair").nth(0).locator(".hf-answer").first());
      await act(page.locator(".hf-pair").nth(1).locator(".hf-answer").first());
      await act(button(page, "Train a better judge"));
      // Label the pairs where style and substance pull apart, plus one about clear wording.
      for (const text of ["", "It doesn’t really.", "Rivers wash salt", "", "Ice is less dense", "", "", "Air molecules scatter"]) {
        if (text) await act(page.locator(".hf-answer", { hasText: text }));
        await act(page.locator(".hf-actions button"));
        await tick(600); // Next and Skip share a place, and two quick taps there are a double tap, which acts once.
      }
      await act(button(page, "Train a model to please a judge"));
      await setRange(page, "#hf-pressure", 3);
      await act(button(page, "Stop here and ask people"));
      await act(button(page, "See my result"));
    },
  },
  "chain-of-thought": {
    input: "touch",
    async play({ page, act }) {
      const cut = (op: string) => act(button(page, `Line break before ${op}`));
      for (const op of ["−5", "−20", "+12"]) await cut(op);
      await setRange(page, "#cot-guess", 88);
      await act(button(page, "Run both lanes 100 times"));
      await act(button(page, "Longer problem, same 4 lines"));
      for (const op of ["−15", "−8", "+14"]) await cut(op);
      await setRange(page, "#cot-guess", 64);
      await act(button(page, "Run both lanes 100 times"));
      await act(button(page, "Try it on real models"));
      await setRange(page, "#cot-low", 5);
      await setRange(page, "#cot-high", 50);
      await act(button(page, "Turn written steps on"));
      await act(page.getByRole("switch", { name: /Written steps/ }));
      await act(button(page, "See my result"));
    },
  },
  "induction-heads": {
    input: "touch",
    async play({ page, act }) {
      // Detective work: test each head, then name the two whose removal changed the answer.
      const heads = page.locator("button.ih-head");
      const culprits: number[] = [];
      for (let i = 0; i < 6; i++) {
        await act(heads.nth(i));
        if ((await page.locator(".ih-actions .ih-line").textContent())!.includes("became")) culprits.push(i);
      }
      expect(culprits).toHaveLength(2);
      const advance = () => act(primary(page, ".ih-verdict"));
      await act(button(page, "Name the two heads"));
      for (const i of culprits) await act(heads.nth(i));
      await act(button(page, "Lock in these two"));
      await advance();
      // "mapsum": one back from the last m, then the a after the first m, then the start marker.
      for (const place of [5, 2, 0]) {
        await act(page.locator("button.ih-tile").nth(place));
        await expect(page.locator(".ih-verdict")).toHaveClass(/is-good/);
        await advance();
      }
      for (let i = 0; i < 4; i++) {
        await expect(page.locator(".ih-verdict")).toHaveCount(0);
        const word = (await page.locator(".ih-game .ih-tile:not(.is-next)").allTextContents()).join("").trim();
        const changes = ["lampol", "sundos", "qatarq", "tsarit"].includes(word);
        await act(button(page, changes ? "It changes" : /^Still/));
        await expect(page.locator(".ih-verdict")).toHaveClass(/is-good/);
        await advance();
      }
      await act(button(page, /finishes the word/));
      await advance();
      await act(button(page, "See my result"));
    },
  },
  chinchilla: {
    input: "mouse",
    async play({ page, act }) {
      for (const size of [9.45, 10.72, 10.86]) {
        await setRange(page, "#chin-size", size);
        await act(primary(page, ".chin-actions"));
        await act(page.locator(".chin-reveal button"));
      }
    },
  },
  "tools-and-agents": {
    input: "mouse",
    async play({ page, act }) {
      const think = (thought: string) => act(page.locator(".agent-next button", { hasText: thought }));
      await think("I need to look it up"); await think("This dinner was in Ginza");
      // Leave out the service charge, get turned away, and react to that.
      await think("so the bill is"); await think("I need today’s rate"); await think("so I divide"); await think("I can answer");
      await expect(page.locator(".agent-seen.is-no").first()).toContainText("10% service");
      await think("10% service goes on top"); await think("so I divide"); await think("I can answer");
    },
  },
  chatgpt: {
    input: "keyboard",
    async play({ page, act }) {
      await act(button(page, /^Temple, noodles, river walk/)); await act(button(page, "Now test its memory"));
      await act(button(page, "4 messages"));
      // Small talk first, so the name and the Oslo change are the last things it reads.
      for (const move of ["Ask what to pack", "Ask about rain", "Plan a trip to Kyoto", "Say your name", "Change it to Oslo"]) await act(button(page, move));
    },
  },
  "open-models": {
    input: "mouse",
    async play({ page, act }) {
      for (const bits of ["4 bits", "1 bit", "8 bits"]) {
        await act(button(page, bits)); await act(button(page, /^Send the/));
        await act(button(page, /^(Next job|Now a real language model)$/));
      }
      await act(button(page, "16 GB")); await act(button(page, /^Qwen3 14B/)); await act(button(page, "See my result"));
    },
  },
  "gpt-4": {
    input: "touch",
    async play({ page, act }) {
      await act(button(page, "Cut it into patches"));
      for (const picks of [[5], [1, 3, 6], [13, 15]]) {
        for (const patch of picks) await act(page.getByRole("button", { name: new RegExp(`^Patch ${patch}:`) }));
        await act(button(page, "Check my patches"));
        await act(button(page, /^(Next question|See your score)$/));
      }
    },
  },
  dpo: {
    input: "touch",
    async play({ page, act }) {
      for (const text of ["Boil it for nine", "Air scatters", "About 20 minutes"]) await act(page.locator(".dpo-answer", { hasText: text }));
      await act(button(page, "Seal the set and train"));
      const bar = (i: number) => act(page.locator("button.dpo-bar").nth(i));
      await bar(0);
      await act(button(page, "Train"));
      await act(button(page, "Set the pull yourself"));
      await setRange(page, "#dpo-beta", 3);
      await bar(1);
      await act(button(page, "Train"));
      await act(button(page, "See my result"));
    },
  },
  features: {
    input: "mouse",
    async play({ page, act }) {
      const place = async (arrows: Record<string, [number, number]>) => {
        const box = (await page.locator(".feat-stage-plane .feat-plane").boundingBox())!, unit = box.width / 3;
        const at = (angle: number, size: number) => [box.x + box.width / 2 + Math.cos((angle * Math.PI) / 180) * size * unit, box.y + box.height / 2 - Math.sin((angle * Math.PI) / 180) * size * unit] as const;
        for (const [name, [angle, size]] of Object.entries(arrows)) {
          const handle = (await page.getByRole("slider", { name, exact: true }).locator(".feat-hit").boundingBox())!;
          await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
          await page.mouse.down();
          await page.mouse.move(...at(angle, size), { steps: 4 });
          await page.mouse.up();
        }
      };
      const trained = { timeout: 60_000 };
      // All five, evenly spread. Soup goes out of the way first so no letter is dropped on another.
      await page.locator(".feat-stage-plane").scrollIntoViewIfNeeded();
      await place({ Soup: [308, 1.1], Jazz: [236, 1.1], Chess: [164, 1.1], Bridges: [20, 1.1], Rain: [92, 1.1] });
      await act(button(page, "Lock it in"));
      await button(page, "Hide the arrows").click(trained);
      // The dots form five spokes: point the probe along the far ends of each.
      const spokes = await page.evaluate(() => {
        const far = [...document.querySelectorAll(".feat-dots circle")].map((c) => [Number(c.getAttribute("cx")), -Number(c.getAttribute("cy"))] as const).filter(([x, y]) => Math.hypot(x, y) > 80);
        const angle = ([x, y]: readonly [number, number]) => (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
        const near = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) <= 6;
        const angles = far.map(angle), picked: number[] = [];
        while (picked.length < 5) {
          const left = angles.filter((a) => !picked.some((p) => Math.abs(((a - p + 540) % 360) - 180) < 30));
          picked.push(left.reduce((best, a) => (left.filter((b) => near(a, b)).length > left.filter((b) => near(best, b)).length ? a : best)));
        }
        return picked;
      });
      for (const angle of spokes) {
        await page.locator(".feat-range input").fill(String(angle));
        await act(button(page, "Pin this direction"));
      }
      await act(button(page, "Can a machine find them?"));
      await button(page, "Turn one up").click(trained);
      // The clamped idea and its two neighbours are reported; the two on the far side are not.
      const reported = await page.evaluate(() => {
        const tips = [...document.querySelectorAll(".feat-plane .feat-arrow circle")].map((c) => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))] as const);
        return tips.map(([x, y]) => x * tips[0]![0] + y * tips[0]![1] > 0);
      });
      for (const [i, on] of reported.entries()) await act(page.locator(".feat-calls").nth(i).getByRole("button", { name: on ? "Reported" : "Silent" }));
      await act(button(page, "Hold it at 10×"));
      await act(button(page, "See your score"));
    },
  },
  reasoning: {
    input: "touch",
    async play({ page, act }) {
      const op = (label: string) => act(page.locator(".rs-ops button", { hasText: label }));
      await op("×3");
      await act(button(page, "Undo")); // a wrong step stays in the tree as a dead branch
      await expect(page.locator(".rs-cross")).toHaveCount(1);
      for (const label of ["+4", "×3", "−2"]) await op(label);
      await act(button(page, "Reward a model"));
      const tries = page.locator(".rs-tries button");
      for (let i = 0; i < 8; i++) if ((await tries.nth(i).textContent())!.startsWith("47")) await act(tries.nth(i));
      await act(button(page, "Train on these rewards"));
      await act(page.locator(".rs-bets button", { hasText: "then check" }));
      await act(button(page, "Hide the answer key"));
      await act(button(page, "The perfect checker"));
      for (const n of ["1", "4", "16", "64"]) await act(button(page, n));
      await act(button(page, "What did a real model do?"));
      await setRange(page, "#rs-64", 85);
      await setRange(page, "#rs-1000", 92);
      await act(button(page, "Lock in both"));
      await act(button(page, "See my result"));
    },
  },
  now: {
    input: "mouse",
    async play({ page, act }) {
      const ask = button(page, "Ask the questions");
      await expect(ask).toBeDisabled();
      await act(button(page, /My train was late again/)); await act(button(page, /That song is stuck/));
      await act(ask); await act(button(page, "Next round"));
      await act(button(page, "Layers share one copy")); await expect(ask).toBeDisabled();
      await act(button(page, /I burnt the toast/)); await act(button(page, /That film was/)); await act(ask); await act(button(page, "Next round"));
      await act(button(page, "4 bits")); await act(ask); await act(button(page, "See the real numbers"));
      await act(button(page, "100,000 tokens")); await act(button(page, "One last guess")); await act(button(page, "ter"));
    },
  },
};
