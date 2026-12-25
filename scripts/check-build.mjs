#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { catalogHas, loadTranslator, propStrings, runtimeStrings } from "./lib/runtime-strings.mjs";

const distRoot = resolve("dist");
const base = (process.env.SITE_BASE || "").replace(/\/$/, "");

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function routeForFile(path) {
  const relativePath = relative(distRoot, path).replaceAll("\\", "/");
  if (relativePath === "index.html") return "/";
  if (relativePath.endsWith("/index.html")) return `/${relativePath.slice(0, -"index.html".length)}`;
  return `/${relativePath}`;
}

function fileForPathname(pathname) {
  if (base && pathname.startsWith(`${base}/`)) pathname = pathname.slice(base.length);
  const clean = decodeURIComponent(pathname).replace(/^\/+/, "");
  if (clean === "") return join(distRoot, "index.html");
  const direct = join(distRoot, clean);
  if (extname(direct) !== "") return direct;
  return join(direct, "index.html");
}

function collectJavaScript(path, visited = new Set()) {
  const normalized = resolve(path);
  if (visited.has(normalized)) return visited;
  if (!existsSync(normalized)) return visited;
  visited.add(normalized);
  const source = readFileSync(normalized, "utf8");
  for (const match of source.matchAll(/["'](\.\/[^"']+\.js)["']/g)) {
    collectJavaScript(resolve(dirname(normalized), match[1]), visited);
  }
  return visited;
}

if (!existsSync(distRoot)) {
  throw new Error("dist/ does not exist; run Astro before the build audit.");
}

const files = walk(distRoot);
const htmlFiles = files.filter((path) => path.endsWith(".html"));
const failures = [];
const routes = [];
const documentCache = new Map();
function documentAnchors(path) {
  if (!documentCache.has(path)) {
    const html = readFileSync(path, "utf8");
    documentCache.set(path, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])));
  }
  return documentCache.get(path);
}

// A project site is served only under its base, so a root-relative URL without it is a 404 in
// production even though the file exists in dist/.
function missesBase(value) {
  if (!base || !/^\/(?![/\\])/.test(value)) return false;
  const { pathname } = new URL(value, "https://local.invalid");
  return pathname !== base && !pathname.startsWith(`${base}/`);
}

function attributeUrls(html) {
  const markup = html.replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/gi, "$1");
  const attributes = /\s(href|src|srcset|action|formaction|poster|component-url|renderer-url|before-hydration-url)=(?:"([^"]*)"|'([^']*)')/gi;
  return new Set([...markup.matchAll(attributes)].flatMap((match) => {
    const value = match[2] ?? match[3];
    return match[1].toLowerCase() === "srcset" ? value.split(",").map((item) => item.trim().split(/\s+/)[0]) : [value];
  }));
}

// The games fetch these at runtime, so no link check reaches them. Mirrors parseVectors, unpackVocab and decodeWords.
function checkRuntimeData() {
  const check = (name, parse) => {
    const path = join(distRoot, "data", name);
    if (!existsSync(path)) {
      failures.push(`/data/${name} is missing.`);
      return;
    }
    try {
      parse(readFileSync(path));
    } catch (error) {
      failures.push(`/data/${name} does not parse: ${error.message}`);
    }
  };
  let vectors;
  check("early-vectors.json", (bytes) => {
    const json = JSON.parse(bytes.toString("utf8"));
    const validWords = Array.isArray(json.words) && json.words.length > 0 && json.words.every((word) => typeof word === "string");
    if (!validWords || !Number.isInteger(json.dim) || json.dim < 1) throw new Error("expected a word list and a dimension");
    vectors = json;
  });
  check("early-vectors.bin", (bytes) => {
    if (vectors && bytes.byteLength !== vectors.words.length * vectors.dim) throw new Error("size does not match the word list");
  });
  check("tokens-gpt2.bin", (bytes) => {
    if (bytes.byteLength < 8 || bytes.readUInt32LE(0) !== 0x32545047) throw new Error("bad magic number");
    const end = 8 + bytes.readUInt32LE(4);
    if (end > bytes.byteLength) throw new Error("header runs past the end of the file");
    JSON.parse(bytes.subarray(8, end).toString("utf8"));
    const merges = bytes.byteLength - end;
    if (merges === 0 || merges % 4 !== 0) throw new Error("merge table is not a whole number of pairs");
  });
  check("tokens-words.txt", (bytes) => {
    const text = bytes.toString("utf8");
    const split = text.indexOf("\n");
    if (split < 0) throw new Error("missing header line");
    const meta = JSON.parse(text.slice(0, split));
    const body = text.slice(split + 1).trim();
    let count = 0;
    for (let at = 0; at < body.length; count += 1) {
      at += 1;
      while (at < body.length && body.charCodeAt(at) >= 97) at += 1;
    }
    if (count === 0 || count !== meta.count) throw new Error(`header says ${meta.count} words, body has ${count}`);
  });
}

// A page carries only the translations it needs. Each string its scripts can show must be in that payload if any
// catalog of the language translates it; otherwise the reader gets English after a click. Copy the entry into the
// chapter's own catalog to fix a failure.
const translator = loadTranslator(readFileSync(resolve("src/i18n/core.ts"), "utf8"));
// The same English with another meaning elsewhere, so a copy would be wrong. These need their own translation.
const otherMeaning = {
  "sequence-to-sequence": ["On"], // the first word of a sentence to translate; induction-heads has a switch that is on
  dpo: ["Labels"], // the labels themselves; pretraining counts them
  reasoning: ["Both"], // both of two bets; the transformer chapter means half each
  speech: ["Both"], // sound and language together; the transformer chapter means half each
  elman: ["Guess"], // a label on the prediction; the word-vectors chapter has a button that says to guess
  "open-models": ["7 bits"], // precision; zero-counts measures information
  now: ["7 bits"], // precision, as in open-models
  "word-vectors": ["Add"], // arithmetic; the tokens chapter adds an item
};
const stringsOf = new Map();
const catalogs = {};
for (const locale of ["zh", "ar"]) {
  const directory = resolve("src/i18n", locale);
  catalogs[locale] = readdirSync(directory).map((file) => ({ name: file.slice(0, -".json".length), text: JSON.parse(readFileSync(join(directory, file), "utf8")).text }));
}
function stringsIn(key, read) {
  if (!stringsOf.has(key)) stringsOf.set(key, runtimeStrings(read()));
  return stringsOf.get(key);
}
function lostTranslations(route, html, assetPaths, inlineScripts) {
  const [, locale, slug] = route.match(/^\/(zh|ar)\/(?:chapters\/([^/]+)\/)?/) ?? [];
  const payload = html.match(/<script[^>]*id="locale-messages"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!locale || !payload) return [];
  const isOwn = ({ name }) => name === slug || name === "common" || name.startsWith("shared-");
  const merge = (list) => Object.assign({}, ...list.map(({ text }) => text));
  const own = catalogHas(merge(catalogs[locale].filter(isOwn)), true);
  const other = catalogHas(merge(catalogs[locale].filter((catalog) => !isOwn(catalog))), false);
  const translate = translator(JSON.parse(payload)), lost = new Set();
  // Merged as in server.ts. A looser template can catch a string whose own entry is missing and leave English in its slot.
  const byName = (names) => merge(catalogs[locale].filter(({ name }) => names(name)));
  const complete = translator({ ...byName((name) => name.startsWith("shared-")), ...byName((name) => name === slug), ...byName((name) => name === "common") });
  const isLost = (text) => (translate(text) === text ? own(text) || (other(text) && !otherMeaning[slug]?.includes(text)) : translate(text) !== complete(text));
  const candidates = [
    { strings: propStrings(html), pieces: [], chapters: [], eras: [] },
    ...[...assetPaths].map((path) => stringsIn(path, () => readFileSync(path, "utf8"))),
    ...inlineScripts.map((source) => stringsIn(source, () => source)),
  ];
  // A piece is lost when the string around it is translated and still has the English piece in one of its slots.
  const leftIn = (text, whole) => translate(whole) !== whole && translate(whole).includes(text.trim());
  // A chapter's result card shows its own title and era, the next title, and the title of its data-answer chapter.
  const answer = html.match(/\sdata-answer="([^"]+)"/)?.[1];
  for (const { strings, pieces, chapters, eras } of candidates) {
    const at = chapters.findIndex((chapter) => chapter.slug === slug);
    const seen = at < 0 ? chapters : chapters.filter((chapter, i) => i === at || i === at + 1 || chapter.slug === answer);
    const labels = at < 0 ? eras : eras.filter((era) => era === eras.find(({ to }) => chapters[at].year <= to));
    for (const text of [...strings, ...seen.map(({ title }) => title), ...labels.map(({ label }) => label)]) if (isLost(text)) lost.add(text);
    for (const { text, wholes } of pieces) if (isLost(text) && wholes.some((whole) => leftIn(text, whole))) lost.add(text);
  }
  return [...lost];
}

for (const htmlPath of htmlFiles) {
  const html = readFileSync(htmlPath, "utf8");
  const route = routeForFile(htmlPath);
  for (const url of attributeUrls(html)) {
    if (missesBase(url)) failures.push(`${route} has root-relative URL ${url} without the ${base} base.`);
  }
  const redirect = html.match(/http-equiv="refresh"[^>]*content="[^"]*url=([^"]+)"/i);
  if (redirect) {
    if (missesBase(redirect[1])) failures.push(`${route} redirects to ${redirect[1]} without the ${base} base.`);
    const target = fileForPathname(new URL(redirect[1], "https://local.invalid").pathname);
    if (!existsSync(target)) failures.push(`${route} redirects to a missing page.`);
    continue;
  }
  const mainCount = (html.match(/<main\b/g) ?? []).length;
  const headingCount = (html.match(/<h1\b/g) ?? []).length;
  if (mainCount !== 1) failures.push(`${route} has ${mainCount} main landmarks.`);
  if (headingCount !== 1) failures.push(`${route} has ${headingCount} h1 elements.`);

  const scriptSources = [
    ...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g),
    ...html.matchAll(/(?:component-url|renderer-url|before-hydration-url)="([^"]+\.js[^"]*)"/g),
  ].map((match) => match[1]);
  const assetPaths = new Set();
  for (const scriptSource of scriptSources) {
    if (!scriptSource.startsWith("/")) continue;
    const assetPath = fileForPathname(new URL(scriptSource, "https://local.invalid").pathname);
    if (!existsSync(assetPath)) {
      failures.push(`${route} references missing script ${scriptSource}.`);
      continue;
    }
    for (const dependency of collectJavaScript(assetPath)) assetPaths.add(dependency);
  }
  const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .filter((match) => !/\ssrc=/.test(match[0]))
    .map((match) => match[1]);
  const executable = inlineScripts.filter((source) => !source.startsWith("{"));
  for (const text of lostTranslations(route, html, assetPaths, executable)) failures.push(`${route} can show "${text}" untranslated: a catalog has it, but the page payload does not.`);
  const compressedClientBytes = [...assetPaths]
    .reduce((total, assetPath) => total + gzipSync(readFileSync(assetPath)).byteLength, 0)
    + inlineScripts.reduce((total, source) => total + gzipSync(source).byteLength, 0);
  if (compressedClientBytes > 40 * 1024) {
    failures.push(`${route} ships ${compressedClientBytes} compressed client bytes; budget is 40960.`);
  }

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const anchors = new Set(ids);
  if (anchors.size !== ids.length) failures.push(`${route} contains duplicate element IDs.`);
  const compressedHtmlBytes = gzipSync(html).byteLength;
  for (const match of html.matchAll(/\shref="([^"]+)"/g)) {
    const href = match[1];
    if (!href.startsWith("/") && !href.startsWith("#")) continue;
    const url = new URL(href, `https://local.invalid${route}`);
    const targetPath = fileForPathname(url.pathname);
    if (!existsSync(targetPath)) {
      failures.push(`${route} links to missing ${url.pathname}.`);
      continue;
    }
    if (url.hash !== "") {
      const targetAnchors = targetPath === htmlPath ? anchors : documentAnchors(targetPath);
      const id = decodeURIComponent(url.hash.slice(1));
      if (!targetAnchors.has(id)) failures.push(`${route} links to missing anchor ${href}.`);
    }
  }

  routes.push({
    route,
    compressedHtmlBytes,
    compressedClientBytes,
    scriptCount: scriptSources.length + inlineScripts.length,
    clientAssetCount: assetPaths.size,
  });
}

checkRuntimeData();

// Social cards: home plus every live chapter page (one without the "is-coming" marker) needs a
// 1200 × 630 PNG under 300 KB at /og/<slug>.png.
const chapterPages = htmlFiles
  .map((path) => routeForFile(path).match(/^\/chapters\/([^/]+)\/$/)?.[1])
  .filter((slug) => slug !== undefined);
const liveChapterSlugs = chapterPages.filter(
  (slug) => !/<article class="chapter-page[^"]*\bis-coming\b/.test(readFileSync(join(distRoot, "chapters", slug, "index.html"), "utf8")),
);
const ogImages = [];
for (const slug of ["home", ...liveChapterSlugs]) {
  const pngPath = join(distRoot, "og", `${slug}.png`);
  if (!existsSync(pngPath)) {
    failures.push(`/og/${slug}.png is missing.`);
    continue;
  }
  const png = readFileSync(pngPath);
  const isPng = png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const width = isPng ? png.readUInt32BE(16) : 0;
  const height = isPng ? png.readUInt32BE(20) : 0;
  if (width !== 1200 || height !== 630) failures.push(`/og/${slug}.png is ${width}×${height}; expected 1200×630.`);
  if (png.byteLength > 300 * 1024) failures.push(`/og/${slug}.png is ${png.byteLength} bytes; budget is 307200.`);
  ogImages.push({ slug, bytes: png.byteLength });
}

const report = {
  generatedAt: new Date().toISOString(),
  ogImageCount: ogImages.length,
  maxOgImageBytes: Math.max(0, ...ogImages.map((image) => image.bytes)),
  routeCount: routes.length,
  unresolvedReferenceCount: failures.length,
  routes: routes.sort((left, right) => left.route.localeCompare(right.route)),
};

writeFileSync(join(distRoot, "build-report.json"), `${JSON.stringify(report, null, 2)}\n`);

if (failures.length > 0) {
  console.error(`Build audit failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  const maxPayload = Math.max(0, ...routes.map((route) => route.compressedClientBytes));
  console.log(`Build audit passed: ${routes.length} routes, 0 unresolved links or anchors, maximum client payload ${maxPayload} compressed bytes.`);
}
