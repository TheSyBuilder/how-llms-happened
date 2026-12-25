import AxeBuilder from "@axe-core/playwright";
import { readFileSync, readdirSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { firstSteps } from "../src/lib/first-steps";
import { childrenOf, parentsOf, stops, type Link } from "../src/lib/lineage";
import { CLOCK_START, games, type Driver, type Input } from "./helpers/games";
import {
  at, chapterMeta, chapterPath, expect, hydrated, localePath, locales, mixedText, noHorizontalOverflow, openChapter, siteBase, SITE_ORIGIN, slugs, test, type Locale,
} from "./helpers/site";

const normalRun = !siteBase;
const href = (path: string) => `${siteBase}${path}`;
const speechChapters = ["zero-counts", "transformer", "open-models"] as const;
const representativeSources: Record<string, { year: number; author: string; multiple: boolean }> = {
  "zero-counts": { year: 1953, author: "I. J. Good", multiple: false },
  transformer: { year: 2017, author: "Vaswani", multiple: true },
  "open-models": { year: 2023, author: "Touvron", multiple: true },
  lstm: { year: 1997, author: "Hochreiter & Schmidhuber", multiple: false },
  reasoning: { year: 2025, author: "DeepSeek-AI", multiple: false },
};
const firstGameControl = (page: Page) => page.locator('#play astro-island :is(button,input,select,textarea,[role="button"]):not(:disabled):not([aria-disabled="true"]):visible').first();
type Catalog = { text: Record<string, string> };
const readCatalog = (locale: "zh" | "ar", name: string) => JSON.parse(readFileSync(new URL(`../src/i18n/${locale}/${name}`, import.meta.url), "utf8")) as Catalog;
const chapterMessages = Object.fromEntries(["zh", "ar"].map((language) => {
  const locale = language as "zh" | "ar";
  const shared = readdirSync(new URL(`../src/i18n/${locale}/`, import.meta.url)).filter((name) => name.startsWith("shared-") && name.endsWith(".json"));
  return [locale, Object.fromEntries(slugs.map((slug) => [slug, Object.assign({}, ...shared.map((name) => readCatalog(locale, name).text), readCatalog(locale, `${slug}.json`).text, readCatalog(locale, "common.json").text)]))];
})) as Record<"zh" | "ar", Record<string, Record<string, string>>>;
const chapterText = (locale: Locale, slug: string, source: string) => locale === "en" ? source : chapterMessages[locale][slug]![source] ?? source;
const speechState = (page: Page) => page.evaluate(() => (window as unknown as { __speech: { calls: { text: string; lang: string }[]; cancels: number } }).__speech);

// From 1024px the brief sits beside the game with "First move" in it; below that it follows the game and "First move" stays above.
const visibleBrief = (page: Page) => page.locator(".chapter-brief:visible");
const visibleHowTo = (page: Page) => page.locator(".chapter-brief-how-to:visible");

async function checkChapterBrief(page: Page, slug: string, locale: Locale) {
  const brief = visibleBrief(page), step = firstSteps[slug]!, wide = page.viewportSize()!.width >= 1024;
  await expect(brief).toBeVisible();
  await expect(brief.locator(".chapter-brief-copy")).toHaveText(chapterText(locale, slug, step.brief!));
  await expect(visibleHowTo(page)).toHaveText(chapterText(locale, slug, step.howTo!));
  await expect(page.locator(".chapter-brief-label:visible")).toContainText(chapterText(locale, slug, "First move"));
  await expect(brief.locator(".chapter-brief-listen")).toHaveText(chapterText(locale, slug, "Listen"));
  const sourceLine = brief.locator(".chapter-brief-source");
  await expect(sourceLine).toBeVisible();
  await expect(sourceLine.locator('bdi[dir="ltr"]')).toHaveCount(2);
  await expect(sourceLine.locator("bdi").nth(0)).toHaveText(/^\d{4}$/);
  await expect(sourceLine.locator("bdi").nth(1)).not.toBeEmpty();
  await expect(sourceLine).toContainText(" · ");
  const source = representativeSources[slug];
  if (source) await expect(sourceLine).toHaveText(`${source.year} · ${source.author}${source.multiple ? ` ${chapterText(locale, slug, "et al.")}` : ""}`);
  expect(await sourceLine.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)), "source stays readable").toBeGreaterThanOrEqual(12);
  const tabs = page.locator(".chapter-nav a");
  await expect(tabs).toHaveText(["Play", "Story", "Math & sources", "Paper ↗"].map((text) => chapterText(locale, slug, text)));
  await expect(tabs.nth(0)).toHaveAttribute("aria-current", "true");
  await expect(firstGameControl(page)).toBeVisible();
  await expect(page.locator(".chapter-hero .first-look, #play .discovery")).toHaveCount(0);
  const why = page.locator("details.why-it-works");
  await expect(why).toBeVisible();
  await expect(why).toHaveJSProperty("open", false);
  await expect(why.locator("summary")).toContainText(chapterText(locale, slug, "Why it works"));
  await expect(why.locator(".wonder-question")).toHaveText(chapterText(locale, slug, step.question));
  await expect(why.locator(".discovery-hint")).toHaveText(chapterText(locale, slug, step.answer));
  // Reading order: every visible block follows the one before it in the DOM.
  const order = wide
    ? [".chapter-nav", ".chapter-hero h1", ".chapter-hook", ".chapter-brief-how-to", ".chapter-brief-source", ".chapter-brief-copy", "#play .goal-bar", "#play .toy-note", ".why-it-works", ".chapter-end"]
    : [".chapter-nav", ".chapter-hero h1", ".chapter-hook", ".chapter-brief-how-to", "#play .goal-bar", "#play .toy-note", ".chapter-brief-source", ".chapter-brief-copy", ".why-it-works", ".chapter-end"];
  expect(await page.evaluate((selectors) => {
    const nodes = selectors.map((selector) => [...document.querySelectorAll(selector)].find((node) => node.checkVisibility())!);
    return selectors.filter((_, i) => !nodes[i] || (i > 0 && !(nodes[i - 1]?.compareDocumentPosition(nodes[i]!)! & Node.DOCUMENT_POSITION_FOLLOWING)));
  }, order), "blocks missing or out of reading order").toEqual([]);
  for (const target of [brief.locator(".chapter-brief-listen"), why.locator("summary"), ...await tabs.all()]) {
    const box = await target.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  if (locale === "ar") {
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(await brief.evaluate((root, howToSelector) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (/[A-Za-z0-9]/.test(node.textContent ?? "") && !node.parentElement?.closest('bdi[dir="ltr"], [dir="ltr"]')) return false;
      }
      const howTo = [...document.querySelectorAll(howToSelector)].find((node) => node.checkVisibility())!;
      const quotedRuns = [...(howTo.textContent ?? "").matchAll(/«[^«»\u0600-\u06ff]*[A-Za-z0-9][^«»\u0600-\u06ff]*»/g)];
      if (quotedRuns.some(([quoted]) => ![...howTo.querySelectorAll('bdi[dir="ltr"]')].some((run) => run.textContent === quoted))) return false;
      return getComputedStyle(root).direction === "rtl";
    }, ".chapter-brief-how-to"), "Arabic Latin names and numbers stay isolated").toBe(true);
  }
  await noHorizontalOverflow(page);
}

// ---------------------------------------------------------------------------------------------
// 1. Smoke: every chapter in every language.
// ---------------------------------------------------------------------------------------------
test.describe("chapter smoke", () => {
  test.skip(!normalRun, "base-path run");
  for (const locale of locales) {
    for (const [index, slug] of slugs.entries()) {
      test(`${locale} ${slug} opens on its game @smoke`, async ({ page, errors }, info) => {
        await openChapter(page, slug, { locale });
        const article = page.locator(".chapter-page");
        await expect(article, "no hash opens the Play view").toHaveAttribute("data-view", "play");
        await expect(page.locator("#play")).toBeVisible();
        await expect(page.locator("#play .goal-bar").first()).toBeVisible();
        await expect(page.locator("#play .goal-bar .goal-text").first()).not.toBeEmpty();
        await expect(page.locator(".chapter-end"), "share box").toBeVisible();
        await checkChapterBrief(page, slug, locale);

        // Dock: chronological, no Previous on the first chapter, and the last Next goes home.
        const dock = page.locator(".game-dock");
        const previous = slugs[index - 1], next = slugs[index + 1];
        if (previous) await expect(dock.locator(".dock-previous")).toHaveAttribute("href", href(`${chapterPath(previous, locale)}#play`));
        else await expect(dock.locator(".dock-previous")).toHaveCount(0);
        await expect(dock.locator(".dock-next")).toHaveAttribute("href", href(next ? `${chapterPath(next, locale)}#play` : localePath(locale)));

        const image = await page.locator('meta[property="og:image"]').getAttribute("content");
        expect(image).toBe(`${SITE_ORIGIN}${siteBase}/og/${slug}.png`);
        await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", image!);
        if (locale === "en") expect((await page.request.get(at(`/og/${slug}.png`))).status()).toBe(200);

        if (info.project.name === "mobile-chromium") await noHorizontalOverflow(page);
        expect(errors).toEqual([]);
      });
    }
  }

  test("the dock walks every chapter in order and ends at home", async ({ page }) => {
    test.slow();
    await openChapter(page, slugs[0]!);
    for (const slug of slugs.slice(1)) {
      await page.locator(".game-dock .dock-next").click();
      await expect(page).toHaveURL(`${chapterPath(slug)}#play`);
    }
    await page.locator(".game-dock .dock-next").click();
    await expect(page).toHaveURL("/");
    await page.goBack();
    await page.locator(".game-dock .dock-previous").click();
    await expect(page).toHaveURL(`${chapterPath(slugs.at(-2)!)}#play`);
  });
});

// ---------------------------------------------------------------------------------------------
// 2. One full play-through per game, ending on the ResultCard, then Play again.
// ---------------------------------------------------------------------------------------------
const playable = Object.keys(games);
test("every chapter has a play-through", () => {
  test.skip(!normalRun, "base-path run");
  expect([...playable].sort()).toEqual([...slugs].sort());
});

// Chromium counts two taps within 400 ms and 20 px of each other as a double tap, and a game ignores the second one when
// its control has only just come up (src/components/game/press.ts). A person takes longer than that to see and press it.
const DOUBLE_TAP = { ms: 500, px: 40 };

function driver(page: Page, input: Input, clock: boolean): Driver {
  let last = { x: -Infinity, y: -Infinity, time: 0 };
  const act = async (target: Locator) => {
    if (input !== "keyboard") {
      await target.scrollIntoViewIfNeeded(); // also waits until the control stands still, so its place is final
      const box = (await target.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
      const rest = last.time + DOUBLE_TAP.ms - Date.now();
      if (rest > 0 && Math.hypot(x - last.x, y - last.y) < DOUBLE_TAP.px) await page.waitForTimeout(rest);
      await (input === "mouse" ? target.click() : target.tap());
      last = { x, y, time: Date.now() };
      return;
    }
    await expect(target).toBeEnabled();
    // Games move focus in a requestAnimationFrame after each step; let that land first so Enter goes where we aim.
    if (!clock) await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await target.focus();
    await expect(target).toBeFocused();
    await page.keyboard.press("Enter");
  };
  const tick = async (ms: number) => { if (clock) await page.clock.runFor(ms); else await page.waitForTimeout(ms); };
  return { page, input, act, tick };
}

for (const input of ["mouse", "keyboard", "touch"] as const) {
  test.describe(`play-through by ${input}`, () => {
    test.skip(!normalRun, "base-path run");
    test.use({ hasTouch: input === "touch" });
    for (const slug of playable.filter((s) => games[s]!.input === input)) {
      const game = games[slug]!;
      test(`${slug} plays to its result and replays`, async ({ page, errors }, info) => {
        test.skip(info.project.name !== "chromium", "desktop only");
        if (game.reducedMotion) await page.emulateMedia({ reducedMotion: "reduce" });
        if (game.clock) await page.clock.install({ time: CLOCK_START });
        if (game.date) await page.clock.setFixedTime(new Date(game.date));
        await openChapter(page, slug, { hash: "#play" });
        if (game.clock) await page.clock.pauseAt(new Date(CLOCK_START.getTime() + 60_000));
        const d = driver(page, input, !!game.clock);
        const status = page.locator("#play .goal-bar .goal-status").first();
        const before = await status.textContent();

        await game.play(d);
        if (game.clock) await d.tick(200);

        const card = page.locator("#play .result-card");
        await expect(card).toBeVisible();
        const headline = card.locator(".result-headline");
        await expect(headline).not.toBeEmpty();
        await expect(headline, "the result takes focus").toBeFocused();
        const share = new URL((await card.getByRole("link", { name: "Share on X" }).getAttribute("href"))!);
        expect(share.origin + share.pathname).toBe("https://x.com/intent/post");
        expect(share.searchParams.get("url")).toContain(`/chapters/${slug}/`);
        const next = slugs[slugs.indexOf(slug) + 1];
        if (next) await expect(card.locator(".result-next:not(.is-answer)")).toHaveAttribute("href", `/chapters/${next}/#play`);
        else await expect(card.locator(".result-next:not(.is-answer)")).toHaveCount(0);
        // Why to go on: the open problem, then the chapter that takes it up as large as Next. When that is Next itself,
        // one later chapter that used the idea may follow in small type.
        await expect(card.locator(".result-leaves p").last()).toHaveText(stops[slugs.indexOf(slug)]!.leaves);
        await expect(page.locator(".chapter-end-leaves"), "the open problem shows once while the card is up").toBeHidden();
        const answer = stops[slugs.indexOf(slug)]!.answer;
        await expect(card.locator(".is-answer")).toHaveCount(answer ? 1 : 0);
        if (answer) await expect(card.locator(".is-answer")).toHaveAttribute("href", `/chapters/${answer}/#play`);
        const others = childrenOf(slug).filter((link) => link.to !== next), branch = others.find((link) => link.kind === "built-on") ?? others[0];
        await expect(card.locator(".result-branch")).toHaveCount(branch && !answer ? 1 : 0);
        if (branch && !answer) await expect(card.locator(".result-branch")).toHaveAttribute("href", `/chapters/${branch.to}/#play`);
        expect(await page.evaluate((s) => JSON.parse(localStorage.getItem("lineage-progress-v1") ?? "{}")[s], slug)).toMatchObject({ completed: true });

        await d.act(card.getByRole("button", { name: "Play again" }));
        await expect(page.locator(".chapter-end-leaves")).toBeVisible();
        if (game.clock) await d.tick(200);
        await expect(card).toHaveCount(0);
        await expect(page.locator("#play .goal-bar").first()).toBeVisible();
        await expect(status).toHaveText(game.replayStatus ?? before ?? "");
        expect(errors).toEqual([]);
      });
    }
  });
}

// A word number from the old sentence can point past the end of a shorter new one.
for (const start of ["after an answer", "from free play"] as const) {
  test(`transformer takes a shorter sentence ${start}`, async ({ page, errors }, info) => {
    test.skip(!normalRun || info.project.name !== "chromium", "desktop only");
    await openChapter(page, "transformer", { hash: "#play" });
    const play = page.locator("#play"), press = (name: string) => play.getByRole("button", { name, exact: true }).click();
    await expect(play.locator(".tf-to").first()).toBeEnabled({ timeout: 10_000 });
    if (start === "after an answer") {
      await play.locator(".tf-to.is-choice:not(:disabled)").first().click();
      await press("Lock it in");
    } else await press("Skip to free play");
    await play.locator(".tf-from", { hasText: "river" }).click();
    await press("Write your own");
    await play.locator("#tf-sentence-input").fill("The happy dog ate bread");
    await press("Use it");
    await expect(play.locator(".tf-from .tf-word")).toHaveText(["the", "happy", "dog", "bread"]);
    await expect(play.locator(".goal-status")).toHaveText("Question 1 / 6");
    await expect(play.locator(".tf-to[aria-pressed='true']")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------
// 3. Home page.
// ---------------------------------------------------------------------------------------------
test.describe("home", () => {
  test.skip(!normalRun, "base-path run");

  test("the GPT-2 hero challenge plays two rounds", async ({ page, errors }) => {
    await page.goto("/");
    await hydrated(page);
    const hero = page.locator(".g2c");
    const status = hero.locator(".goal-status");
    await expect(status).toHaveText(/^Round 1 \/ \d+$/);
    for (const round of [1, 2]) {
      await hero.locator(".g2c-choice").first().click();
      await expect(hero.locator(".g2c-verdict")).toBeVisible();
      await expect(hero.locator(".g2c-choice").first()).toBeDisabled();
      await hero.locator(".g2c-next").click();
      await expect(status).toHaveText(new RegExp(`^Round ${round + 1} / \\d+$`));
    }
    await expect(hero.locator(".g2c-score")).toHaveText(/^You [0-2] · GPT-2 [0-2]$/);
    expect(errors).toEqual([]);
  });

  test("blocked localStorage still renders and plays the home page", async ({ page, errors }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
    });
    await page.goto("/");
    await hydrated(page);
    await page.locator(".g2c .g2c-choice").first().click();
    await expect(page.locator(".g2c .g2c-verdict")).toBeVisible();
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
    expect(errors).toEqual([]);
  });

  test("Cmd/Ctrl+K opens the explorer, filters, and closes with focus returned", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const dialog = page.locator("dialog.experiment-switcher");
    const search = dialog.getByRole("searchbox");
    const rows = dialog.locator("li[data-search]");
    const start = page.locator(".home-actions a.game-btn");
    await start.focus();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(dialog).toBeVisible();
    await expect(search).toBeFocused();
    await expect(rows.locator("visible=true")).toHaveCount(slugs.length);
    await search.fill("bert");
    await expect(rows.locator("visible=true")).toHaveCount(1);
    await expect(rows.locator("visible=true").locator("a.switcher-game")).toHaveAttribute("href", "/chapters/bert/#play");
    await search.fill("zzzz-nothing");
    await expect(rows.locator("visible=true")).toHaveCount(0);
    await expect(dialog.locator(".switcher-empty")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(start).toBeFocused();

    // The header button opens it too, starts unfiltered, and gets focus back.
    const opener = page.locator(".site-header [data-open-explorer]");
    await opener.click();
    await expect(dialog).toBeVisible();
    await expect(search).toHaveValue("");
    await expect(rows.locator("visible=true")).toHaveCount(slugs.length);
    await dialog.locator(".close-switcher").click();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("the theme toggle persists across reloads", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html"), toggle = page.locator("[data-theme-toggle]");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    const lightPaper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(lightPaper);
    // A chapter page reads the same choice.
    await openChapter(page, "bert");
    await expect(html).toHaveAttribute("data-theme", "dark");
    await toggle.click();
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});

// ---------------------------------------------------------------------------------------------
// 4. Chapter views and the language switch.
// ---------------------------------------------------------------------------------------------
test.describe("chapter views", () => {
  test.skip(!normalRun, "base-path run");
  const view = (page: Page) => page.locator(".chapter-page");

  for (const locale of locales) for (const slug of speechChapters) {
    test(`${locale} ${slug} brief reads localized copy and follows chapter views`, async ({ page, errors }, info) => {
      test.skip(info.project.name !== "chromium", "desktop only");
      await openChapter(page, slug, { locale });
      const brief = page.locator(".is-side > .chapter-brief"), listen = brief.locator(".chapter-brief-listen");
      const why = page.locator("details.why-it-works"), step = firstSteps[slug]!;
      const read = async () => {
        const before = await speechState(page);
        await listen.click();
        const state = await speechState(page), spoken = state.calls.at(-1)!;
        expect(state.calls).toHaveLength(before.calls.length + 1);
        expect(spoken.text).toContain(chapterText(locale, slug, step.brief!));
        expect(spoken.text).toContain(chapterText(locale, slug, step.howTo!));
        expect(spoken.lang).toBe(locale === "ar" ? "ar-SA" : locale === "zh" ? "zh-CN" : "en");
        await expect(listen).toHaveText(chapterText(locale, slug, "Stop reading"));
        return state.cancels;
      };
      const cancellations = await read();
      await listen.click();
      expect((await speechState(page)).cancels).toBeGreaterThan(cancellations);
      await expect(listen).toHaveText(chapterText(locale, slug, "Listen"));
      await expect(brief.locator(".chapter-brief-status")).toHaveText(chapterText(locale, slug, "Stopped."));

      const beforePageHide = await read();
      await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      });
      expect((await speechState(page)).cancels).toBeGreaterThan(beforePageHide);
      await expect(listen).toHaveText(chapterText(locale, slug, "Listen"));
      await expect(brief.locator(".chapter-brief-status")).toHaveText(chapterText(locale, slug, "Stopped."));
      await read();
      await listen.click();

      await why.locator("summary").click();
      await expect(why).toHaveAttribute("open", "");
      await expect(why).toContainText(chapterText(locale, slug, step.question));
      await expect(why).toContainText(chapterText(locale, slug, step.answer));
      await why.locator("summary").click();
      for (const [hash, mode] of [["#problem", "story"], ["#deeper", "reference"]] as const) {
        const beforeTab = await read();
        await page.locator(`[data-chapter-view="${mode}"]`).click();
        await expect(view(page)).toHaveAttribute("data-view", mode);
        await expect(brief).toBeHidden();
        await expect(why).toBeHidden();
        expect((await speechState(page)).cancels).toBeGreaterThan(beforeTab);
        // Direct Story and Math links must also omit both Play-only additions.
        await openChapter(page, slug, { locale, hash });
        await expect(view(page)).toHaveAttribute("data-view", mode);
        await expect(brief).toBeHidden();
        await expect(why).toBeHidden();
        await page.locator('[data-chapter-view="play"]').click();
        await expect(view(page)).toHaveAttribute("data-view", "play");
        await expect(brief).toBeVisible();
        await expect(listen).toHaveText(chapterText(locale, slug, "Listen"));
      }
      expect(errors).toEqual([]);
    });
  }

  test("on a phone the next part of a game brings its goal into view and focus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openChapter(page, "gpt-4", { hash: "#play" });
    const play = page.locator("#play"), goal = play.locator(".goal-bar"), question = play.locator(".goal-status");
    await play.getByRole("button", { name: /^Cut it into/ }).click();
    await play.getByRole("button", { name: /^Patch 5:/ }).click();
    await play.getByRole("button", { name: "Check my patches" }).click();
    const next = play.getByRole("button", { name: "Next question" });
    // Bring the button to the top of the screen, so the goal starts out of view above it.
    await next.evaluate((button) => button.scrollIntoView({ block: "start", behavior: "instant" }));
    expect((await goal.boundingBox())!.y).toBeLessThan(0);
    await next.click();
    await expect(question).toHaveText("Question 2 / 3");
    await expect(play.locator(".goal-text")).toBeFocused();
    await expect.poll(async () => (await goal.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await expect.poll(async () => { const box = (await goal.boundingBox())!; return box.y + box.height; }).toBeLessThanOrEqual(844);
  });

  test("a double-click acts once, and quick presses of one button all count", async ({ page }) => {
    const play = page.locator("#play"), status = play.locator(".goal-status");
    const twice = (target: Locator) => target.dblclick({ delay: 60 }); // the clicks land 120 ms apart
    await openChapter(page, "dpo", { hash: "#play" });
    for (const labelled of [1, 2, 3]) {
      await twice(play.locator(".dpo-answer").first());
      await expect(status).toHaveText(`Labelled ${labelled} / 3`);
    }

    // The same button, with the same words, now stands for the next pair.
    await openChapter(page, "human-feedback", { hash: "#play" });
    for (const pair of [0, 1]) await play.locator(".hf-pair").nth(pair).locator(".hf-answer").first().click();
    await play.getByRole("button", { name: "Train a better judge" }).click();
    await twice(play.getByRole("button", { name: "Skip this pair" }));
    await expect(status).toHaveText(/^Pair 2 \/ 8/);

    // The last button gives way to the result card, whose Next link lands under the pointer.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openChapter(page, "speech", { hash: "#play" });
    for (let phrase = 1; phrase <= 6; phrase++) {
      await expect(status).toHaveText(new RegExp(`^Phrase ${phrase} / 6`));
      await twice(play.locator(".speech-board button").first());
      await twice(play.locator(".speech-next"));
    }
    await expect(play.locator(".result-card")).toBeVisible();
    await expect(page).toHaveURL(/\/speech\/#play$/);

    // Only the second click of a run can be ignored: here it would read a word unseen.
    await openChapter(page, "elman", { hash: "#play" });
    await play.locator(".elman-read").hover();
    for (let clickCount = 1; clickCount <= 4; clickCount++) { await page.mouse.down({ clickCount }); await page.mouse.up({ clickCount }); await page.waitForTimeout(150); }
    await expect(play.locator(".elman-words li:not(.is-unread)")).toHaveCount(3);

    // Two buttons that were both there all along: quick clicks on either side of their shared edge are all meant.
    await openChapter(page, "next-letter", { hash: "#play" });
    const [a, b] = await play.locator(".markov-key").evaluateAll((keys) => keys.map((node) => node.getBoundingClientRect().toJSON() as DOMRect));
    for (let clickCount = 1; clickCount <= 4; clickCount++) {
      await page.mouse.move(clickCount % 2 ? a!.right - 5 : b!.left + 5, a!.top + 20);
      await page.mouse.down({ clickCount }); await page.mouse.up({ clickCount });
    }
    await expect(status).toHaveText(/^Press 4 of 30/);

    await openChapter(page, "bert"); // leave, so the next line starts a new game
    await openChapter(page, "next-letter", { hash: "#play" });
    await play.locator(".markov-key").first().hover();
    for (let clickCount = 1; clickCount <= 30; clickCount++) { await page.mouse.down({ clickCount }); await page.mouse.up({ clickCount }); }
    await expect(play.locator(".result-card")).toBeVisible();
  });

  test("the keyboard stays in the game when the pressed button goes away", async ({ page }) => {
    const play = page.locator("#play");
    for (const input of ["keyboard", "mouse"] as const) {
      for (const [slug, name] of [["tools-and-agents", /I need to look it up/], ["gpt-3", /^cat dog/], ["gpt-4", /^Cut it into/], ["chain-of-thought", /^Run both lanes/]] as const) {
        await openChapter(page, slug, { hash: "#play" });
        const pressed = play.getByRole("button", { name }), button = await pressed.elementHandle();
        if (input === "mouse") await pressed.click(); else await pressed.press("Enter");
        await expect.poll(() => button!.evaluate((node: HTMLButtonElement) => !node.isConnected || node.disabled)).toBe(true);
        if (input === "mouse") { await expect(play.locator(":focus-visible"), `${slug}: no ring for the mouse`).toHaveCount(0); continue; }
        await expect(play.locator("astro-island :focus"), slug).toBeInViewport();
      }
    }
  });

  test("a game never pulls the page back from a player who scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    const play = page.locator("#play"), scrolled = () => page.evaluate(() => scrollY);
    // A scrolling key after a mouse click works no control, so the focus is left alone.
    await openChapter(page, "speech", { hash: "#play" });
    await play.getByRole("button", { name: "wreck a nice beach" }).click();
    await page.keyboard.press("PageDown");
    await expect(play.locator(".speech-next")).toBeVisible();
    await page.waitForTimeout(300); // anything that moves the page does so after a paint or two
    expect(await scrolled()).toBeGreaterThan(400);

    // The Train button goes away when training ends. The player pressed it by key, then read on further down.
    await openChapter(page, "clip", { hash: "#play" });
    await play.locator(".clip-cell").first().click();
    for (const name of ["Lock in my marks", "Show the untrained model"]) await play.getByRole("button", { name }).click();
    await play.locator(".clip-pick button").first().click();
    await play.getByRole("button", { name: "Fast" }).click();
    await play.getByRole("button", { name: "Train", exact: true }).press("Enter");
    await page.keyboard.press("PageDown");
    const next = play.getByRole("button", { name: "Next: never seen" });
    await expect(next).toBeFocused({ timeout: 20_000 });
    await page.waitForTimeout(300);
    expect(await scrolled()).toBeGreaterThan(500);
  });

  test("on a phone the brief below the game reads the brief and First move", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openChapter(page, "transformer");
    const listen = visibleBrief(page).locator(".chapter-brief-listen"), step = firstSteps.transformer!;
    await listen.click();
    await expect(listen).toHaveText("Stop reading");
    const spoken = (await speechState(page)).calls.at(-1)!.text;
    expect(spoken).toContain(step.brief!);
    expect(spoken).toContain(step.howTo!);
    await listen.click();
    await expect(visibleBrief(page).locator(".chapter-brief-status")).toHaveText("Stopped.");
  });

  for (const locale of locales) for (const slug of slugs) {
    test(`${locale} ${slug} fits the desktop and phone first view`, async ({ page }, info) => {
      test.skip(info.project.name !== "chromium", "explicit viewport sizes");
      for (const { hash, ...viewport } of [{ width: 1440, height: 900, hash: "" }, { width: 1280, height: 800, hash: "#play" }, { width: 390, height: 844, hash: "#play" }, { width: 320, height: 844, hash: "" }]) {
        await page.setViewportSize(viewport);
        await openChapter(page, slug, { locale, hash });
        expect(await page.evaluate(() => window.scrollY), `opens at the top with "${hash}"`).toBe(0);
        for (const target of [page.locator(".chapter-hero h1"), page.locator(".chapter-hook")]) await expect(target, "title and question on screen").toBeInViewport({ ratio: 1 });
        const wide = viewport.width >= 1024, goalBar = page.locator("#play .goal-bar").first();
        for (const target of wide ? [goalBar, firstGameControl(page)] : [goalBar]) {
          await expect(target).toBeVisible();
          if (viewport.width < 390) continue;
          const box = await target.boundingBox();
          expect(box!.y, "target starts in the viewport").toBeGreaterThanOrEqual(0);
          expect(box!.y + box!.height, `whole goal bar and first control visible without scrolling at ${viewport.width}px`).toBeLessThanOrEqual(viewport.height);
        }
        const positions = await page.evaluate(() => {
          const box = (selector: string) => [...document.querySelectorAll(selector)].find((node) => node.checkVisibility())!.getBoundingClientRect();
          const source = box(".chapter-brief-source"), listen = box(".chapter-brief-listen"), words = box(".chapter-words.is-side"), game = box("#play astro-island > div");
          const rtl = document.documentElement.dir === "rtl";
          const start = (rect: DOMRect) => rtl ? rect.right : rect.left;
          return {
            words: { title: start(box(".chapter-hero h1")), source: start(source), brief: start(box(".chapter-brief")), howTo: start(box(".chapter-play-line, .chapter-brief-instruction")) },
            game: { goal: start(box("#play .goal-bar")), game: start(game), disclosure: start(box(".why-it-works")), end: start(box(".chapter-end")) },
            sourceCenter: source.y + source.height / 2, listenCenter: listen.y + listen.height / 2,
            listenGap: rtl ? source.left - listen.right : listen.left - source.right,
            columnGap: rtl ? words.left - game.right : game.left - words.right,
            gameWidth: game.width,
          };
        });
        expect(Math.abs(positions.sourceCenter - positions.listenCenter), "Listen and source share a vertical center").toBeLessThanOrEqual(2);
        expect(positions.listenGap, "Listen follows the inline source credit").toBeGreaterThanOrEqual(0);
        expect(positions.listenGap, "Listen stays beside the source credit").toBeLessThanOrEqual(20);
        if (viewport.width >= 390) {
          // Beside the game each column has its own edge; on a phone everything shares one.
          const columns = wide ? [positions.words, positions.game] : [{ ...positions.words, ...positions.game }];
          for (const column of columns) {
            const [first, ...rest] = Object.entries(column);
            for (const [label, start] of rest) expect(Math.abs(first![1] - start), `${label} aligns with ${first![0]} at inline start`).toBeLessThanOrEqual(2);
          }
        }
        if (wide) {
          expect(positions.columnGap, "the words sit beside the game").toBeGreaterThanOrEqual(20);
          expect(positions.gameWidth, "the game stays within its cap").toBeLessThanOrEqual(960);
        }
        await noHorizontalOverflow(page);
      }
    });
  }

  test("Arabic keeps Latin names and numbers in order in the closing block and the result card", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "one browser is enough");
    for (const slug of slugs) {
      await page.goto(at(chapterPath(slug, "ar")));
      expect(await mixedText(page, ".chapter-end, .chapter-parents"), slug).toEqual([]);
      // A flex box makes each run its own item and drops the spaces between them, so its text needs one element around it.
      expect(await page.locator("bdi").evaluateAll((runs) => runs.map((run) => run.parentElement!)
        .filter((box) => /flex|grid/.test(getComputedStyle(box).display) && [...box.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()))
        .map((box) => box.textContent)), `${slug}: sentence split inside a flex box`).toEqual([]);
    }
    await openChapter(page, "speech", { locale: "ar", hash: "#play" });
    await games.speech!.play({ page, input: "mouse", act: (target) => target.click(), tick: async () => {} });
    await expect(page.locator("#play .result-next.is-answer")).toBeVisible();
    expect(await mixedText(page, "#play :is(.result-leaves, .result-next, .result-branch)")).toEqual([]);
  });

  for (const [index, slug] of slugs.entries()) {
    test(`${slug} links to the chapters it inherited from and handed on to`, async ({ page }, info) => {
      test.skip(info.project.name !== "chromium", "explicit viewport sizes");
      // Built-on before echo, then the nearest in time.
      const parents = (["built-on", "echo"] as const).flatMap((kind) => parentsOf(slug).filter((link) => link.kind === kind).sort((a, b) => slugs.indexOf(b.from) - slugs.indexOf(a.from)));
      const children = childrenOf(slug);
      const card = (other: string) => { const meta = chapterMeta.find((item) => item.slug === other)!; return { href: href(`${chapterPath(other)}#play`), text: `${meta.year} ${meta.title}` }; };
      const read = (links: Locator) => links.evaluateAll((nodes) => nodes.map((a) => ({ href: a.getAttribute("href"), text: `${a.querySelector("bdi")!.textContent} ${a.querySelector("span")!.textContent}` })));
      for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        await openChapter(page, slug);
        const inherited = page.locator(".chapter-parents:visible"), more = inherited.locator("summary");
        await expect(inherited).toHaveCount(parents.length ? 1 : 0);
        await expect(inherited.locator("a:visible")).toHaveCount(Math.min(parents.length, 2));
        await expect(more).toHaveCount(parents.length > 2 ? 1 : 0);
        if (parents.length > 2) {
          await expect(more).toHaveText(`and ${parents.length - 2} more`);
          await more.focus();
          await page.keyboard.press("Enter");
          await expect(inherited.locator("a:visible")).toHaveCount(parents.length);
        }
        if (parents.length) {
          expect(await read(inherited.locator("a"))).toEqual(parents.map((link) => card(link.from)));
          await expect(inherited.locator("li p")).toHaveText(parents.map((link) => link.gave));
        }
        for (const [kind, label] of [["built-on", "Inherited from"], ["echo", "Echoes"]] as const) {
          // Each kind is named once, before its first link, even when its list runs on inside the disclosure.
          const group = inherited.locator(`[data-kind="${kind}"]`), links = parents.filter((link) => link.kind === kind);
          expect((await read(group.locator("a"))).map((link) => link.href)).toEqual(links.map((link) => card(link.from).href));
          await expect(group.locator(".lineage-kind")).toHaveText(links.length ? [label] : []);
          await expect(group.locator(".lineage-note")).toHaveCount(kind === "echo" && links.length ? 1 : 0);
        }
        for (const hash of ["#play", "#problem"]) {
          await openChapter(page, slug, { hash });
          const end = page.locator(".chapter-end");
          await expect(end).toBeVisible();
          await expect(end.locator(".chapter-end-leaves")).toHaveText(stops[index]!.leaves);
          for (const kind of ["built-on", "echo"] satisfies Link["kind"][]) {
            expect(await read(end.locator(`[data-kind="${kind}"] a`))).toEqual(children.filter((link) => link.kind === kind).map((link) => card(link.to)));
          }
          await expect(end.locator(".chapter-end-today")).toHaveCount(children.length === 0 ? 1 : 0);
        }
      }
    });
  }

  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`links to a game open at its title and history keeps the place at ${viewport.width}px`, async ({ page }, info) => {
      test.skip(info.project.name !== "chromium", "explicit viewport sizes");
      const top = () => page.evaluate(() => Math.round(window.scrollY));
      await page.setViewportSize(viewport);
      await openChapter(page, "bert", { hash: "#play" });
      await page.evaluate(() => window.scrollTo(0, 420));
      const next = page.locator(".game-dock .dock-next");
      // Followed as a link, without the scroll a click makes to reach the dock.
      await next.evaluate((link: HTMLElement) => link.click());
      await expect(page).toHaveURL(`${chapterPath("gpt-2")}#play`);
      await hydrated(page);
      expect(await top()).toBe(0);
      await expect(page.locator(".chapter-hero h1")).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => window.scrollTo(0, 260));
      await page.goBack();
      await expect(page).toHaveURL(`${chapterPath("bert")}#play`);
      await expect.poll(top).toBe(420);
      await page.goForward();
      await expect(page).toHaveURL(`${chapterPath("gpt-2")}#play`);
      await expect.poll(top).toBe(260);
      // The Play tab leads to the same place as the link.
      await page.locator('[data-chapter-view="play"]').evaluate((tab: HTMLElement) => tab.click());
      await expect.poll(top).toBe(0);
    });
  }

  test("the side column sticks, and a long brief shortens behind Read more", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "explicit viewport sizes");
    const side = page.locator(".chapter-words.is-side"), copy = side.locator(".chapter-brief-copy"), more = side.locator(".chapter-brief-more");
    await page.setViewportSize({ width: 1280, height: 800 });
    await openChapter(page, "now");
    await expect(side).not.toHaveClass(/is-tall/);
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(async () => Math.round((await side.boundingBox())!.y)).toBe(16);

    await page.setViewportSize({ width: 1280, height: 660 });
    await openChapter(page, "now");
    const cut = () => copy.evaluate((element) => element.scrollHeight - element.clientHeight > 1);
    await expect(more).toHaveText("Read more");
    expect(await cut()).toBe(true);
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(more).toHaveText("Read less");
    await expect(more).toHaveAttribute("aria-expanded", "true");
    expect(await cut()).toBe(false);
    await page.keyboard.press("Enter");
    await expect(more).toHaveText("Read more");
    expect(await cut()).toBe(true);
  });

  test("#problem opens Story and #deeper opens Math & sources", async ({ page }) => {
    await openChapter(page, "retrieval", { hash: "#problem" });
    await expect(view(page)).toHaveAttribute("data-view", "story");
    await expect(page.locator("#problem")).toBeVisible();
    await expect(page.locator('[data-chapter-view="story"]')).toHaveAttribute("aria-current", "true");

    await openChapter(page, "retrieval", { hash: "#deeper" });
    await expect(view(page)).toHaveAttribute("data-view", "reference");
    await expect(page.locator("#deeper")).toBeVisible();
    await expect(page.locator("#play")).toBeHidden();
    await expect(page.locator('[data-chapter-view="reference"]')).toHaveAttribute("aria-current", "true");

    // The in-page nav switches views without a reload.
    await page.locator('[data-chapter-view="play"]').click();
    await expect(view(page)).toHaveAttribute("data-view", "play");
    await expect(page.locator("#play .goal-bar")).toBeVisible();
    await page.locator('[data-chapter-view="story"]').click();
    await expect(view(page)).toHaveAttribute("data-view", "story");
  });

  test("hashes inside the game do not change the view", async ({ page }) => {
    await openChapter(page, "retrieval");
    await expect(view(page)).toHaveAttribute("data-view", "play");
    // The evidence chips jump to a passage without touching the hash.
    await page.locator(".rag-chip").first().click();
    await expect(page.locator("#rag-passage-b")).toBeFocused();
    await expect(view(page)).toHaveAttribute("data-view", "play");
    await page.evaluate(() => { location.hash = "#rag-passage-a"; });
    await expect(page).toHaveURL(/#rag-passage-a$/);
    await expect(view(page)).toHaveAttribute("data-view", "play");
    await page.evaluate(() => { location.hash = "#no-such-anchor"; });
    await expect(view(page)).toHaveAttribute("data-view", "play");
    await expect(page.locator("#play .goal-bar")).toBeVisible();
    // An unknown hash keeps whichever view is open.
    await page.locator('[data-chapter-view="story"]').click();
    await expect(view(page)).toHaveAttribute("data-view", "story");
    await page.evaluate(() => { location.hash = "#no-such-anchor-either"; });
    await expect(view(page)).toHaveAttribute("data-view", "story");
  });

  test("the language switch keeps the chapter and the hash", async ({ page }) => {
    const language = (code: Locale) => page.locator(`.language-switch a[data-language="${code}"]`).locator("visible=true").first();
    await openChapter(page, "bert");
    await page.locator('[data-chapter-view="story"]').click();
    await expect(page).toHaveURL(/#problem$/);
    await language("zh").click();
    await expect(page).toHaveURL(`${chapterPath("bert", "zh")}#problem`);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(view(page)).toHaveAttribute("data-view", "story");
    await language("ar").click();
    await expect(page).toHaveURL(`${chapterPath("bert", "ar")}#problem`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.locator('[data-chapter-view="reference"]').click();
    await language("en").click();
    await expect(page).toHaveURL(`${chapterPath("bert")}#deeper`);
    await expect(view(page)).toHaveAttribute("data-view", "reference");
  });
});

// ---------------------------------------------------------------------------------------------
// 5. Accessibility: no serious or critical WCAG 2 A/AA violations.
// ---------------------------------------------------------------------------------------------
test.describe("accessibility", () => {
  test.skip(!normalRun, "base-path run");
  const pages: [string, Locale, string][] = [
    ["home", "en", "/"], ["home", "ar", "/ar/"],
    ["next-letter", "en", chapterPath("next-letter")], ["gpt-2", "en", chapterPath("gpt-2")],
    ["bert", "zh", chapterPath("bert", "zh")], ["mixture-of-experts", "zh", chapterPath("mixture-of-experts", "zh")],
    ["retrieval", "ar", chapterPath("retrieval", "ar")], ["now", "ar", chapterPath("now", "ar")],
    ["eliza", "en", chapterPath("eliza")], ["mixture-of-experts", "en", chapterPath("mixture-of-experts")],
  ];
  const serious = async (page: Page, path: string, scheme: "light" | "dark") => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto(path);
    await hydrated(page);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    return violations.filter((v) => v.impact === "serious" || v.impact === "critical")
      .flatMap((v) => v.nodes.map((n) => ({ rule: v.id, target: n.target.join(" "), text: `${v.id} (${v.impact}): ${n.target.join(" ")}` })));
  };
  for (const [name, locale, path] of pages) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${locale} ${name} (${scheme}) has no serious axe violations`, async ({ page }) => {
        expect((await serious(page, path, scheme)).map((v) => v.text)).toEqual([]);
      });
    }
  }
});

// ---------------------------------------------------------------------------------------------
// 6. Base path: run with SITE_BASE set (see playwright.config.ts).
// ---------------------------------------------------------------------------------------------
test.describe("base path", () => {
  test.skip(normalRun, "needs SITE_BASE and a build made with it");
  for (const [name, path] of [["home", "/"], ["word-vectors chapter", chapterPath("word-vectors")], ["zh bert chapter", chapterPath("bert", "zh")]] as const) {
    test(`${name} loads under the base path with no 404s @base`, async ({ page, errors }) => {
      const failed: string[] = [];
      page.on("response", (response) => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
      page.on("requestfailed", (request) => failed.push(`failed ${request.url()}`));
      await page.goto(at(path), { waitUntil: "networkidle" });
      await hydrated(page);
      await expect(page.locator(".goal-bar").first()).toBeVisible();
      const image = await page.locator('meta[property="og:image"]').getAttribute("content");
      expect(image).toMatch(new RegExp(`^${SITE_ORIGIN}${siteBase}/og/`));
      // Every same-site link carries the base path.
      const links = await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
      expect(links.filter((link) => !link.startsWith(`${siteBase}/`))).toEqual([]);
      if (path.includes("word-vectors")) await expect(page.locator("#vector-guess")).toBeEnabled({ timeout: 10_000 });
      if (path !== "/") {
        await page.locator(".game-dock .dock-next").click();
        await expect(page).toHaveURL(new RegExp(`^[^#]*${siteBase}/`));
        await hydrated(page);
      }
      expect(failed).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test("a finished game links on under the base path @base", async ({ page, errors }) => {
    await openChapter(page, "pretraining");
    await games.pretraining!.play(driver(page, "mouse", false));
    await expect(page.locator("#play .result-next")).toHaveAttribute("href", `${siteBase}/chapters/bert/#play`);
    const share = new URL((await page.locator("#play .result-card").getByRole("link", { name: "Share on X" }).getAttribute("href"))!);
    expect(share.searchParams.get("url")).toBe(`${new URL(page.url()).origin}${siteBase}/chapters/pretraining/#play`);
    expect(errors).toEqual([]);
  });
});
