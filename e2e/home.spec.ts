import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { childrenOf, links, parentsOf, stops } from "../src/lib/lineage";
import { at, chapterMeta, expect, hydrated, mixedText, noHorizontalOverflow, openChapter, slugs, test } from "./helpers/site";
import { games } from "./helpers/games";

const station = (page: Page, slug: string) => page.locator(`[data-stop="${slug}"]`);
const stationLink = (page: Page, slug: string) => station(page, slug).locator("a");
const card = (page: Page) => page.locator(".map-card");
const slugsOf = (nodes: Locator) => nodes.evaluateAll((list) => list.map((node) => (node as HTMLElement).dataset.stop!));

/** Every chapter reached by following links one way. */
function reach(slug: string, next: (slug: string) => string[], found = new Set<string>()) {
  for (const other of next(slug)) if (!found.has(other)) { found.add(other); reach(other, next, found); }
  return found;
}
const ancestors = (slug: string) => reach(slug, (other) => parentsOf(other).map((link) => link.from));
const descendants = (slug: string) => reach(slug, (other) => childrenOf(other).map((link) => link.to));
const family = (slug: string) => slugs.filter((other) => other === slug || ancestors(slug).has(other) || descendants(slug).has(other));

async function open(page: Page, path = "/") {
  await page.goto(at(path));
  await hydrated(page);
}

test.describe("lineage map", () => {
  test("has one station per chapter, in order, and each is a link", async ({ page }) => {
    await open(page);
    expect(await slugsOf(page.locator("ol.map-stations > li"))).toEqual(slugs);
    expect(await page.locator(".map-stop > a").evaluateAll((list) => list.map((a) => a.getAttribute("href")))).toEqual(slugs.map((slug) => at(`/chapters/${slug}/#play`)));
    await expect(page.locator(".game-card")).toHaveCount(slugs.length);
  });

  test("draws every link at every size, solid or dashed by its kind", async ({ page }) => {
    await open(page);
    for (const drawing of await page.locator(".map-lines").all()) {
      const drawn = await drawing.locator("path").evaluateAll((paths) => paths.map((path) => ({ links: (path as SVGPathElement).dataset.links!.split(" ").filter(Boolean), echo: path.classList.contains("is-echo") })));
      const all = new Set(drawn.flatMap((line) => line.links));
      expect(links.filter((link) => !all.has(`${link.from}>${link.to}`))).toEqual([]);
      const kind = new Map(links.map((link) => [`${link.from}>${link.to}`, link.kind]));
      for (const line of drawn) expect(line.echo, line.links.join(" ")).toBe(!line.links.some((link) => kind.get(link) === "built-on"));
    }
  });

  test("pointing lights a station’s family, a click also fills the panel, and a click elsewhere closes it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await open(page);
    for (const slug of ["gpt-3", "word-vectors", slugs[0]!, slugs.at(-1)!]) {
      await stationLink(page, slug).locator(".map-dot").hover();
      await expect(station(page, slug)).toHaveClass(/is-current/);
      await expect(card(page)).toBeHidden();
      await stationLink(page, slug).locator(".map-dot").click();
      await expect(page).toHaveURL(at("/"));
      expect(await slugsOf(page.locator(".map-stop.is-lit"))).toEqual(family(slug));
      const lit = await page.locator(".map-lines.is-large .is-lit").evaluateAll((paths) => paths.map((path) => (path as SVGPathElement).dataset.links!.split(" ")));
      const before = ancestors(slug).add(slug), after = descendants(slug).add(slug);
      for (const list of lit) expect(list.some((link) => { const [from, to] = link.split(">") as [string, string]; return (before.has(from) && before.has(to)) || (after.has(from) && after.has(to)); }), list.join(" ")).toBe(true);
      const meta = chapterMeta.find((item) => item.slug === slug)!;
      await expect(card(page)).toBeVisible();
      await expect(card(page).locator(".map-card-year")).toHaveText(String(meta.year));
      await expect(card(page).locator(".map-card-title")).toHaveText(meta.title);
      await expect(card(page).locator("li p")).toHaveText([...parentsOf(slug)].sort((a, b) => Number(a.kind === "echo") - Number(b.kind === "echo")).map((link) => link.gave));
      await expect(card(page).locator(".map-detail-leaves")).toContainText(stops[slugs.indexOf(slug)]!.leaves);
      await expect(card(page).getByRole("link", { name: "Play" })).toHaveAttribute("href", new RegExp(`/chapters/${slug}/#play$`));
      await page.locator("#map-title").click();
      await expect(card(page)).toBeHidden();
      await expect(page.locator(".map-stop.is-lit")).toHaveCount(0);
    }
    await stationLink(page, "bert").locator(".map-dot").click();
    await card(page).getByRole("link", { name: "Play" }).click();
    await expect(page).toHaveURL(/\/chapters\/bert\//);
  });

  test("on a desktop the hint and the key are on screen with the map, and the panel never covers its station", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    const top = () => page.locator("#timeline").evaluate((node) => node.scrollIntoView({ behavior: "instant" }));
    await top();
    for (const part of [".map-prompt", ".map-legend", '[data-stop="next-letter"] .map-dot']) await expect(page.locator(part).first()).toBeInViewport({ ratio: 1 });
    for (const slug of slugs) {
      await top();
      await stationLink(page, slug).locator(".map-dot").click();
      const [dot, name, panel] = await Promise.all([".map-dot", ".map-name"].map((part) => stationLink(page, slug).locator(part).boundingBox()).concat(page.locator(".map-panel").boundingBox()));
      expect(dot!.y, slug).toBeGreaterThanOrEqual(0);
      expect(Math.max(dot!.y + dot!.height, name!.y + name!.height), slug).toBeLessThanOrEqual(panel!.y);
      await page.keyboard.press("Escape");
    }
  });

  test("the keyboard walks the stations in time order with a visible ring, and Enter opens one", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.locator("[data-stop] a").first().focus();
    for (const [index, slug] of slugs.entries()) {
      if (index) await page.keyboard.press("Tab");
      await expect(stationLink(page, slug)).toBeFocused();
      await expect(station(page, slug)).toHaveClass(/is-current/);
      const dot = stationLink(page, slug).locator(".map-dot");
      expect(await dot.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
      await expect.poll(async () => {
        const [dotBox, panelBox] = [await dot.boundingBox(), await page.locator(".map-panel").boundingBox()];
        return dotBox!.y >= 0 && dotBox!.y + dotBox!.height <= Math.min(panelBox!.y, 800);
      }, { message: `${slug} is on screen and above the panel` }).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(card(page)).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/chapters/${slugs.at(-1)}/`));
  });

  test("on a phone the map runs down the page; one tap shows a station and the next opens it", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await open(page);
    const tops = await page.locator(".map-dot").evaluateAll((dots) => dots.map((dot) => dot.getBoundingClientRect().top));
    expect(tops.every((top, index) => index === 0 || top > tops[index - 1]!)).toBe(true);
    await stationLink(page, "bert").tap();
    await expect(card(page)).toBeInViewport();
    await expect(card(page).locator(".map-card-title")).toHaveText("BERT");
    expect(await slugsOf(page.locator(".map-stop.is-lit"))).toEqual(family("bert"));
    await card(page).getByRole("button", { name: "Close" }).tap();
    await expect(card(page)).toBeHidden();
    await stationLink(page, "bert").tap();
    await stationLink(page, "bert").tap();
    await expect(page).toHaveURL(/\/chapters\/bert\//);
    await context.close();
  });

  for (const width of [320, 340, 356, 390, 768]) for (const path of ["/", "/ar/", "/zh/"]) test(`the tall map keeps stations on its lines and names beside them at ${width}px on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, path);
    const wrong = await page.evaluate(() => {
      const lines = document.querySelector(".map-lines.is-tall")!.getBoundingClientRect();
      const names = [...document.querySelectorAll(".map-name")].map((node) => node.getBoundingClientRect());
      return [...document.querySelectorAll<HTMLElement>("[data-stop]")].filter((stop, index) => {
        const dot = stop.querySelector(".map-dot")!.getBoundingClientRect(), name = names[index]!, middle = (dot.left + dot.right) / 2;
        const beside = name.left >= lines.right || name.right <= lines.left, clear = index === 0 || name.top >= names[index - 1]!.bottom - 0.5;
        const era = stop.querySelector(".map-era")?.getBoundingClientRect(), between = !era || ((index === 0 || era.top >= names[index - 1]!.bottom + 2) && era.bottom <= name.top);
        return middle < lines.left || middle > lines.right || !beside || !clear || !between;
      }).map((stop) => stop.dataset.stop);
    });
    expect(wrong).toEqual([]);
  });

  test("Arabic keeps Latin names and numbers in order in the map, its card and the short version", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, "/ar/");
    await stationLink(page, "gpt-3").locator(".map-dot").click();
    await expect(card(page).locator(".map-card-title")).toContainText("GPT-3");
    await expect(page.locator("[data-progress-count]")).toContainText(`0 / ${slugs.length}`);
    expect(await mixedText(page, ".map-section, .short-section")).toEqual([]);
  });

  test("without JavaScript the map shows and its stations are links", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(at("/"));
    await expect(page.locator(".map-lines.is-large")).toBeVisible();
    await stationLink(page, "transformer").locator(".map-name").click();
    await expect(page).toHaveURL(/\/chapters\/transformer\//);
    await context.close();
  });

  // Some systems draw the same letters wider, and the map plans for half a pixel more per letter. In the "wider letters"
  // runs every text gets exactly that much over its natural width, less what this system already adds by itself.
  for (const width of [1024, 1280, 1440, 1920]) for (const path of ["/", "/ar/", "/zh/"]) for (const wider of [false, true]) {
    test(`no name touches another name, a station or a thread at ${width}px on ${path}${wider ? " in wider letters" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      await page.evaluate(() => document.fonts.ready);
      if (wider) {
        const heights = () => page.locator(".map-name").evaluateAll((names) => names.map((name) => `${name.closest<HTMLElement>("[data-stop]")!.dataset.stop} ${name.getBoundingClientRect().height}`));
        const before = await heights();
        await page.evaluate(() => {
          const texts = [...document.querySelectorAll<HTMLElement>(".map-name time, .map-name-short, .map-name-full.is-only, .map-plates span")].filter((node) => node.checkVisibility());
          const spacing = texts.map((node) => {
            // The same words on one line, at their own size and 100 times larger, where rounding no longer shows.
            const copy = document.createElement("span"), size = parseFloat(getComputedStyle(node).fontSize), letters = [...node.textContent!].length;
            copy.textContent = node.textContent;
            copy.style.cssText = "all:unset;position:absolute;white-space:nowrap;font-variant-numeric:inherit";
            node.append(copy);
            const [drawn, natural] = [1, 100].map((scale) => { copy.style.fontSize = `${size * scale}px`; return copy.getBoundingClientRect().width / scale; }) as [number, number];
            copy.remove();
            return Math.max(0, 0.5 - (drawn - natural) / letters);
          });
          texts.forEach((node, index) => { node.style.letterSpacing = `${spacing[index]}px`; });
        });
        expect(await heights(), "every name keeps its number of lines").toEqual(before);
      }
      const problems = await page.evaluate(() => {
        type Box = { name: string; owner: string; left: number; right: number; top: number; bottom: number };
        const tight = (node: Element, name: string, owner: string): Box => {
          // The visible words only: the full title beside a short name is there for screen readers.
          const rects = [...node.querySelectorAll("time, .map-name-short, .map-name-full.is-only")].flatMap((part) => { const range = document.createRange(); range.selectNodeContents(part); return [...range.getClientRects()]; });
          return { name, owner, left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
        };
        const shown = (node: Element) => node.checkVisibility();
        const names: Box[] = [
          ...[...document.querySelectorAll(".map-name")].map((node) => { const slug = node.closest<HTMLElement>("[data-stop]")!.dataset.stop!; return tight(node, slug, slug); }),
          ...[...document.querySelectorAll(".map-plates span")].filter(shown).map((node) => { const { left, right, top, bottom } = node.getBoundingClientRect(); return { name: `plate ${node.textContent}`, owner: "", left, right, top, bottom }; }),
        ];
        const dots: Box[] = [...document.querySelectorAll(".map-dot")].map((node) => { const { left, right, top, bottom } = node.getBoundingClientRect(), slug = node.closest<HTMLElement>("[data-stop]")!.dataset.stop!; return { name: `station ${slug}`, owner: slug, left, right, top, bottom }; });
        const touch = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        const found: string[] = [];
        names.forEach((a, index) => {
          for (const b of names.slice(index + 1)) if (touch(a, b)) found.push(`${a.name} × ${b.name}`);
          for (const dot of dots) if (touch(a, dot)) found.push(`${a.name} × ${dot.name}`);
          if (a.left < 0 || a.right > innerWidth) found.push(`${a.name} leaves the page`);
        });
        // Walk along every line and look for a name under it.
        for (const line of [...document.querySelectorAll<SVGPathElement>(".map-lines path")].filter(shown)) {
          const matrix = line.getScreenCTM()!, length = line.getTotalLength(), half = parseFloat(getComputedStyle(line).strokeWidth) / 2;
          for (let along = 0; along <= length; along += 2) {
            const { x, y } = line.getPointAtLength(along).matrixTransform(matrix);
            const name = names.find((box) => x + half > box.left && x - half < box.right && y + half > box.top && y - half < box.bottom);
            if (name) { found.push(`${name.name} × line ${line.dataset.links}`); break; }
          }
        }
        return found;
      });
      expect(problems).toEqual([]);
    });
  }
});

test.describe("home page", () => {
  test("progress marks survive a reload", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-progress-count]")).toContainText(`0 / ${slugs.length}`);
    await openChapter(page, "pretraining");
    await games.pretraining!.play({ page, input: "mouse", act: (target) => target.click(), tick: async () => {} });
    await expect(page.locator("#play .result-card")).toBeVisible();
    await page.goto(at("/"));
    for (let load = 0; load < 2; load++) {
      await expect(page.locator("[data-progress-count]")).toContainText(`1 / ${slugs.length}`);
      await expect(stationLink(page, "pretraining")).toHaveClass(/\bis-done\b/);
      await expect(page.locator('.game-card[data-progress="pretraining"] .done-mark')).toBeVisible();
      await expect(page.locator('.game-card[data-progress="pretraining"] .game-card-stars')).toBeVisible();
      await expect(page.locator(".game-card.is-done")).toHaveCount(1);
      await page.reload();
    }
  });

  test("/#pretraining lands on that chapter", async ({ page }) => {
    await open(page, "/#pretraining");
    const row = page.locator("#pretraining");
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect(row.getByRole("link", { name: /Pretrain, then fine-tune/ })).toBeVisible();
    expect(await row.evaluate((node) => node.matches(":target"))).toBe(true);
  });

  test("the short version is a path of six or seven chapters in time order", async ({ page }) => {
    await open(page);
    await page.locator(".home-short").click();
    await expect(page.locator("#short-title")).toBeInViewport();
    const path = await page.locator(".short-path a").evaluateAll((list) => list.map((a) => (a as HTMLElement).dataset.progress!));
    expect(path.length).toBeGreaterThanOrEqual(6);
    expect(path.length).toBeLessThanOrEqual(7);
    expect(path).toEqual(slugs.filter((slug) => path.includes(slug)));
  });

  for (const width of [320, 390, 768]) for (const path of ["/", "/ar/", "/zh/"]) test(`does not scroll sideways at ${width}px on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, path);
    await noHorizontalOverflow(page);
  });

  for (const colorScheme of ["light", "dark"] as const) for (const width of [390, 1280]) test(`axe finds nothing in ${colorScheme} at ${width}px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

test.describe("GPT-2 challenge", () => {
  test("the clock waits for the first answer, then runs", async ({ page }) => {
    await page.clock.install();
    await open(page);
    const quiz = page.locator(".g2c");
    await quiz.scrollIntoViewIfNeeded();
    await page.clock.runFor(40_000);
    await expect(quiz.locator(".goal-status")).toHaveText("Round 1 / 10");
    await expect(quiz.locator(".g2c-verdict")).toHaveCount(0);
    await expect(quiz.getByRole("timer")).toHaveCount(0);
    await quiz.locator(".g2c-choice").first().click();
    await quiz.locator(".g2c-next").click();
    await expect(quiz.getByRole("timer")).toBeVisible();
    await page.clock.runFor(16_000);
    await expect(quiz.locator(".g2c-verdict")).toHaveText("Time's up.");
    await quiz.locator(".g2c-next").click();
    await quiz.getByRole("button", { name: "No timer" }).click();
    await page.clock.runFor(40_000);
    await expect(quiz.locator(".g2c-verdict")).toHaveCount(0);
  });

  test("finishing it leads to the first chapter, not to the one after GPT-2", async ({ page }) => {
    await open(page);
    const quiz = page.locator(".g2c");
    for (let round = 0; round < 10; round++) {
      await quiz.locator(".g2c-choice").first().click();
      await quiz.locator(".g2c-next").click();
    }
    await expect(quiz.locator(".result-card")).toBeVisible();
    const forward = quiz.locator('a[href*="/chapters/"]:visible');
    await expect(forward).toHaveCount(1);
    await expect(forward).toHaveText(new RegExp(`Start the story.*${chapterMeta[0]!.year}.*${chapterMeta[0]!.title}`));
    await expect(forward).toHaveAttribute("href", new RegExp(`/chapters/${slugs[0]}/#play$`));
  });

  test("the headline leads and the challenge supports it", async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const [title, quiz, headline, question] = await Promise.all([page.locator("#home-title").boundingBox(), page.locator(".g2c").boundingBox(), ...["#home-title", ".g2c-title"].map((selector) => page.locator(selector).evaluate((node) => parseFloat(getComputedStyle(node).fontSize)))]) as [{ y: number; height: number }, { y: number }, number, number];
      expect(quiz.y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(headline).toBeGreaterThanOrEqual(question * 1.8);
    }
  });
});
