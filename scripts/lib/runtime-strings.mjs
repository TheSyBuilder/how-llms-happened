// Every string a built page's JavaScript could hand to t(), read from the shipped bundles, so the build audit can
// tell when a translation exists but the page does not carry it. Such a string silently shows in English.
import ts from "typescript";

const LIMIT = 48; // samples per template
const SLOT = "7"; // stands in for a value known only at run time

/** What an expression can render as: its literal strings, with SLOT for anything computed. */
function values(node) {
  if (ts.isParenthesizedExpression(node)) return values(node.expression);
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isNumericLiteral(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...values(node.whenTrue), ...values(node.whenFalse)];
  if (ts.isTemplateExpression(node)) return join([[node.head.text], ...node.templateSpans.flatMap((span) => [values(span.expression), [span.literal.text]])]);
  if (ts.isBinaryExpression(node)) {
    const { kind } = node.operatorToken;
    if (kind === ts.SyntaxKind.PlusToken) return join([values(node.left), values(node.right)]);
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken) return ["", ...values(node.right)];
    if (kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken) return [...values(node.left), ...values(node.right)];
  }
  return [SLOT];
}
/** Sorts what `values` reads into the text it is made of and the rest: conditions, and whatever became SLOT. */
function split(node, out = { texts: [], rest: [] }) {
  const kind = node.operatorToken?.kind;
  if (ts.isParenthesizedExpression(node)) split(node.expression, out);
  else if (ts.isStringLiteralLike(node) || isComposed(node)) out.texts.push(node);
  else if (ts.isArrayLiteralExpression(node)) node.elements.forEach((item) => split(item, out));
  else if (ts.isConditionalExpression(node)) {
    out.rest.push(node.condition);
    split(node.whenTrue, out);
    split(node.whenFalse, out);
  } else if (kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    out.rest.push(node.left);
    split(node.right, out);
  } else if (kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken) {
    split(node.left, out);
    split(node.right, out);
  } else out.rest.push(node);
  return out;
}
const isComposed = (node) => ts.isTemplateExpression(node) || (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken);
const join = (parts) => parts.reduce((all, options) => {
  const unique = [...new Set(options)];
  return all.length * unique.length > LIMIT
    ? all.map((text) => text + (unique.length === 1 ? unique[0] : SLOT))
    : all.flatMap((text) => unique.map((option) => text + option));
}, [""]);

const shown = new Set(["children", "aria-label", "aria-valuetext", "title", "placeholder", "alt"]); // what i18n/preact.ts translates

const nameOf = (property) => property.name?.getText().replace(/["'`]/g, "");
/** True for the props of an element marked translate={false}, whose own text and attributes the hook leaves alone. */
const untranslated = (props) => props.properties.some((property) =>
  ts.isPropertyAssignment(property) && nameOf(property) === "translate" && /^(!1|false|["'`]no["'`])$/.test(property.initializer.getText()));

/** A row of src/lib/chapter-meta.ts, ["bert", "BERT", 2018, 10], or an era, {id, label, from, to}. */
const chapterRow = (node) => {
  if (!ts.isArrayLiteralExpression(node) || node.elements.length !== 4) return;
  const [slug, title, year, month] = node.elements;
  if (ts.isStringLiteralLike(slug) && ts.isStringLiteralLike(title) && ts.isNumericLiteral(year) && ts.isNumericLiteral(month)) return { slug: slug.text, title: title.text, year: Number(year.text) };
};
const eraRow = (node) => {
  if (!ts.isObjectLiteralExpression(node) || node.properties.map(nameOf).join() !== "id,label,from,to") return;
  const [, label, , to] = node.properties.map((property) => property.initializer);
  if (ts.isStringLiteralLike(label)) return { label: label.text, to: Number(to.getText()) };
};

/** `strings`: each literal and template in one bundle, and each list of children, which i18n/preact.ts joins first.
    A lone lowercase word counts only where it is certainly displayed, since most are step names or SVG values.
    `pieces`: text only shown inside a longer string, such as "Yes. " in `${won ? "Yes. " : ""}${name} came last.`, with
    those longer strings. It needs its own translation only where it lands in a slot of theirs.
    `chapters` and `eras`: the chapter data every result card carries. A page can show only a few of these. */
export function runtimeStrings(source) {
  const found = new Set(), pieces = [], chapters = [], eras = [];
  const visit = (node, wholes) => {
    const chapter = chapterRow(node), era = eraRow(node);
    if (chapter || era) {
      if (chapter) chapters.push(chapter);
      else eras.push(era);
      return;
    }
    if (ts.isStringLiteralLike(node) || isComposed(node)) {
      const texts = values(node);
      for (const text of texts) {
        if (/^[a-z]+$/.test(text)) continue;
        const around = wholes?.filter((whole) => whole.includes(text)) ?? [];
        if (around.length > 0) pieces.push({ text, wholes: around });
        else found.add(text);
      }
      if (!isComposed(node)) return;
      const parts = { texts: [], rest: [] };
      for (const part of ts.isTemplateExpression(node) ? node.templateSpans.map((span) => span.expression) : [node.left, node.right]) split(part, parts);
      for (const part of parts.texts) visit(part, wholes ?? texts);
      for (const part of parts.rest) visit(part);
      return;
    }
    if (ts.isPropertyAssignment(node) && shown.has(nameOf(node))) {
      const value = node.initializer;
      if (untranslated(node.parent)) {
        for (const part of split(value).rest) visit(part);
        return;
      }
      for (const text of ts.isArrayLiteralExpression(value) ? [...join(value.elements.map(values)), ...value.elements.flatMap(values)] : values(value)) found.add(text);
    }
    ts.forEachChild(node, (child) => visit(child));
  };
  visit(ts.createSourceFile("bundle.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS));
  const hasWords = (text) => /[A-Za-z]{2}/.test(text);
  return { strings: [...found].filter(hasWords), pieces: pieces.filter(({ text }) => hasWords(text)), chapters, eras };
}

/** Runs src/i18n/core.ts, so the audit looks payloads up exactly as the browser does. */
export function loadTranslator(source) {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const api = {};
  new Function("exports", outputText)(api);
  return api.translator;
}

/** Tells whether a catalog translates a string into something else. In the page's own catalogs a template may take
    known words in its slots; from another chapter's catalog it may take only numbers, because there "{0} memory" can
    mean something different. */
export function catalogHas(messages, own) {
  const plain = (text) => text.replace(/\s+/g, " ").trim();
  const entries = Object.entries(messages).filter(([key, value]) => plain(key) !== plain(value));
  const exact = new Set(entries.map(([key]) => plain(key)));
  const templates = [...exact].filter((key) => /\{\d+\}/.test(key))
    .map((key) => new RegExp(`^${key.split(/\{\d+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`));
  const covered = (part) => !/[A-Za-z]{2}/.test(part) || (own && exact.has(part.trim()));
  return (text) => {
    const wanted = plain(text);
    return exact.has(wanted) || templates.some((template) => wanted.match(template)?.slice(1).every(covered));
  };
}

/** Strings an island receives as props. Astro writes them as JSON in an attribute; a later step may render them. */
export function propStrings(html) {
  const found = new Set();
  const walk = (value) => {
    if (typeof value === "string") found.add(value);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  for (const [, props] of html.matchAll(/<astro-island[^>]*\sprops="([^"]*)"/g))
    walk(JSON.parse(props.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")));
  return [...found].filter((text) => /[A-Za-z]{2}/.test(text) && !/^[a-z]+$/.test(text));
}
