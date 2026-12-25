import { parseHTML } from 'linkedom';
import { isolateLatin, modelNames } from './runs';
import { units } from './units.mjs';
import { translator, clientMessages, basePath, localeFromPath, localePath, normalize, type Messages } from './core';
import { chapterMeta, eras, metaFor, nextChapter } from '../lib/chapter-meta';
import { stops } from '../lib/lineage';
// `static: true` marks a catalog of static page copy (common, story text, first steps): its keys ship to the client
// only when an island rendered them or has them in its source, never as runtime-only fallbacks. Copy that a script on every page can show goes in
// shared-game.json. The build audit fails when a script can show a translated string its page does not carry.
type Catalog = { rich: Messages; text: Messages; static?: boolean };
const files = import.meta.glob<Catalog>('./{ar,zh}/*.json', { eager: true, import: 'default' });
// The result card shows chapter titles and an era label after play. In a chapter these are its own, the next one's title
// and the title of the chapter that takes its problem up (`answer`). Other pages carry all of them.
// `Listen` stays in common.json, but the chapter brief's button returns to it after reading aloud.
function gameKit(slug: string | undefined): string[] {
  const own = slug ? metaFor(slug) : undefined;
  if (!own) return [...chapterMeta.map(meta => meta.title), ...eras.map(era => era.label)];
  const answer = stops.find(stop => stop.slug === slug)?.answer;
  return [own, nextChapter(own.slug), answer ? metaFor(answer) : undefined]
    .flatMap(meta => meta?.title ?? [])
    .concat(eras.find(era => era.id === own.era)!.label);
}
// The source of every module an island can load. A sentence in it may appear only after play, whether or not the static
// page shows the same sentence, as when the Story tab and the game draw one figure. chapter-meta.ts is left out because
// every game loads it for the result card, which shows only what gameKit lists.
const modules = new Map(
  Object.entries(
    import.meta.glob<string>(['../components/**/*.{ts,tsx}', '../lib/**/*.ts', '!../lib/chapter-meta.ts'], { eager: true, query: '?raw', import: 'default' }),
  ).map(([path, source]) => [new URL(path, 'file:///src/i18n/').pathname, source]),
);
/** Looks a key up in the page's islands: in their props and in the modules they import. `has` finds it written out whole.
    `mayShow` is false only when one of its words is nowhere in them, so no way of composing text could produce it. */
function islandCopy(document: Document): { has: (key: string) => boolean; mayShow: (key: string) => boolean } {
  const islands = [...document.querySelectorAll('astro-island[component-url]')];
  // Astro names a built entry after its module: /_astro/BertToy.<hash>.js, or /src/components/BertToy.tsx in dev.
  const names = new Set(islands.map(node => node.getAttribute('component-url')!.split('/').pop()!.split('.')[0]));
  const files = new Set([...modules.keys()].filter(path => names.has(path.match(/([^/]+)\.tsx$/)?.[1])));
  for (const file of files)
    for (const [, target] of modules.get(file)!.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      const path = new URL(target!, `file://${file}`).pathname;
      for (const candidate of [path, `${path}.ts`, `${path}.tsx`]) if (modules.has(candidate)) files.add(candidate);
    }
  const source = normalize(
    [...islands.map(node => node.getAttribute('props') ?? ''), ...[...files].map(file => modules.get(file)!)]
      .join('\n')
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16)))
      .replace(/\\(['"`])/g, '$1'),
  );
  const words = (value: string) => value.match(/[A-Za-z]+/g) ?? [];
  const known = new Set(words(source));
  const has = (key: string) => {
    const parts = key.split(/\{\d+\}/);
    if (!parts.every(part => source.includes(part))) return false;
    // The whole string or JSX text, not a word inside a longer one. A slot is an expression in braces.
    const pattern = parts.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\$?\\{.{1,300}?\\}');
    return new RegExp(`[>"'\`}] ?${pattern} ?[<"'\`{]`).test(source);
  };
  return { has, mayShow: key => words(key).every(word => known.has(word)) };
}
const noTranslate = 'script,style,code,pre,.katex,math,[translate="no"]';
/** Keeps names such as GPT-4 on one line in titles, in links, which mostly show titles, and all over the home page. */
function keepModelNames(document: Document, path: string) {
  const nodes: Text[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      const parent = node.parentElement;
      if (modelNames.test(node.textContent ?? '') && parent?.closest(basePath(path) === '/' ? 'main,a' : 'h1,h2,h3,a') && !parent.closest(`${noTranslate},svg`))
        nodes.push(node as Text);
    } else for (const child of node.childNodes) walk(child);
  };
  walk(document.body);
  for (const node of nodes)
    node.replaceWith(
      ...(node.textContent ?? '').split(modelNames).map((part, i) => {
        if (i % 2 === 0) return document.createTextNode(part);
        const span = document.createElement('span');
        span.className = 'model-name';
        span.textContent = part;
        return span;
      }),
    );
}
export function localizeHTML(html: string, path: string): string {
  const locale = localeFromPath(path);
  if (locale === 'en') {
    if (!modelNames.test(html)) return html;
    const { document } = parseHTML(html);
    keepModelNames(document, path);
    return document.toString();
  }
  const slug = path.match(/\/chapters\/([^/]+)/)?.[1];
  const common = files[`./${locale}/common.json`] ?? { rich: {}, text: {} };
  const chapter = slug ? files[`./${locale}/${slug}.json`] : undefined;
  // The GPT-2 challenge is on the home page and in the GPT-2 chapter; the other chapters do not carry its strings.
  const shared = Object.entries(files)
    .filter(([file]) => file.startsWith(`./${locale}/shared-`) && !(slug && slug !== 'gpt-2' && file.endsWith('/shared-gpt2-challenge.json')))
    .map(([, catalog]) => catalog);
  const rich = Object.assign({}, ...shared.map(c => c.rich), chapter?.rich, common.rich),
    text = Object.assign({}, ...shared.map(c => c.text), chapter?.text, common.text);
  // Track which keys reach the static page and which reach SSR island markup, to size the client catalog.
  const applied = new Set<string>(),
    island = new Set<string>();
  let inIsland = false;
  const lookup = translator(text, key => {
    applied.add(key);
    if (inIsland) island.add(key);
  });
  const translate = (source: string, node?: Element | null) => {
    inIsland = !!node?.closest('astro-island');
    const value = lookup(source);
    inIsland = false;
    return value;
  };
  const { document } = parseHTML(html);
  for (const option of document.querySelectorAll('option:not([value])'))
    option.setAttribute('value', option.textContent ?? '');
  for (const output of document.querySelectorAll('output'))
    if (/^[\d\s.,%/+−–-]+$/.test(output.textContent ?? '')) output.setAttribute('dir', 'ltr');
  const all = units(document);
  for (const { node, key } of all.rich) {
    const value = rich[key];
    if (value !== undefined) node.innerHTML = value;
  }
  // Recollect plain nodes after rich replacements, which are already in the target language.
  for (const element of document.querySelectorAll('*')) {
    if (element.children.length === 0 && !element.closest(noTranslate)) {
      const source = element.textContent ?? '';
      if (text[source.trim()] !== undefined) element.textContent = translate(source, element);
    }
  }
  const plain = units(document);
  for (const { node } of plain.text) node.textContent = translate(node.textContent ?? '', node.parentElement);
  for (const { node, name } of plain.attrs)
    node.setAttribute(name, translate(node.getAttribute(name) ?? '', node));
  for (const node of document.querySelectorAll('a[href]'))
    if (!node.hasAttribute('data-language'))
      node.setAttribute('href', localePath(node.getAttribute('href')!, locale));
  for (const node of document.querySelectorAll('[data-search]'))
    node.setAttribute('data-search', `${node.getAttribute('data-search')} ${node.textContent}`.toLowerCase());
  for (const node of document.querySelectorAll(
    'meta[name="description"],meta[property="og:description"],meta[property="og:title"],meta[property="og:image:alt"]',
  )) {
    const value = node.getAttribute('content') ?? '';
    node.setAttribute(
      'content',
      value.endsWith(' — LLM Lineage') ? translate(value.slice(0, -14)) + ' — LLM Lineage' : translate(value),
    );
  }
  const title = document.querySelector('title');
  if (title) {
    const original = title.textContent ?? '';
    const label = original.replace(/ — LLM Lineage$/, '');
    title.textContent = translate(label) + (original.endsWith(' — LLM Lineage') ? ' — LLM Lineage' : '');
  }
  // Arabic sentences quote English example words; isolate “word” so its quotes stay in reading order
  // (islands do the same through game/bidi.tsx after hydration).
  if (locale === 'ar') {
    // Lookup needs whole strings, so mixed-script layout text is isolated only now that it is translated.
    for (const element of document.querySelectorAll('.chapter-play-line,.chapter-brief,.chapter-end,.map-section,.short-section'))
      isolateLatin(element, noTranslate);
    const quoted = /(“[^“”\u0600-\u06ff]*[A-Za-z][^“”\u0600-\u06ff]*”)/;
    const nodes: Text[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === 3) {
        if (
          quoted.test(node.textContent ?? '') &&
          !node.parentElement?.closest(`${noTranslate},astro-island,head,title,option,textarea,bdi,svg`)
        )
          nodes.push(node as Text);
        return;
      }
      for (const child of node.childNodes) walk(child);
    };
    walk(document.body);
    for (const node of nodes) {
      const parts = (node.textContent ?? '').split(quoted);
      node.replaceWith(
        ...parts.map((part, i) => {
          if (i % 2 === 0) return document.createTextNode(part);
          const bdi = document.createElement('bdi');
          bdi.setAttribute('dir', 'ltr');
          bdi.textContent = part;
          return bdi;
        }),
      );
    }
  }
  keepModelNames(document, path);
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'ar';
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  const play = document.querySelector('#play');
  if (play?.querySelector('astro-island')) {
    const note = document.createElement('p');
    note.className = 'example-language-note';
    note.textContent = translate(
      'Some example words stay in their original language so you can see what the toy is reading.',
    );
    play.querySelector('astro-island')!.before(note);
  }
  const payload = document.createElement('script');
  payload.id = 'locale-messages';
  payload.type = 'application/json';
  const catalogs = [...shared, chapter, common].filter((c): c is Catalog => !!c),
    dynamic = new Set(catalogs.filter(c => !c.static).flatMap(c => Object.keys(c.text)));
  for (const key of catalogs.filter(c => c.static).flatMap(c => Object.keys(c.text)))
    if (!dynamic.has(key)) applied.add(normalize(key));
  const copy = islandCopy(document);
  for (const [source, value] of Object.entries<string>(text)) {
    const key = normalize(source);
    // As in the build audit, a lone lowercase word in the source is most often a step name, not copy.
    if (applied.has(key) && value !== source && !/^[a-z]+$/.test(key) && copy.has(key)) island.add(key);
  }
  // Each game uses a few of the shared controls, and a result card has one era badge, so a chapter leaves out the
  // controls and era labels that its islands cannot show.
  const optional = new Set([...Object.keys(files[`./${locale}/shared-controls.json`]?.text ?? {}), ...eras.map(era => era.label)]);
  const unused = (source: string) =>
    !!slug && optional.has(source) && !(chapter && Object.hasOwn(chapter.text, source)) && !copy.mayShow(normalize(source));
  const always = new Set(
    [
      ...gameKit(slug),
      'Listen',
      ...Object.keys(files[`./${locale}/shared-game.json`]?.text ?? {}).filter(source => !unused(source)),
    ].map(normalize),
  );
  // Short static labels would pass the length rule in clientMessages, so drop the ones no island can show.
  const sent = Object.fromEntries(
    Object.entries<string>(text).filter(([source]) => {
      const key = normalize(source);
      return (dynamic.has(source) && !unused(source)) || island.has(key) || always.has(key);
    }),
  );
  payload.textContent = JSON.stringify(clientMessages(sent, applied, island, always)).replace(
    /</g,
    '\\u003c',
  );
  document.head.appendChild(payload);
  return document.toString();
}
