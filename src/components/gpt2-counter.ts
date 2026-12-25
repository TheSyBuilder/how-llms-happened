// A next-word counter with back-off, and the small set of pages it learns from. All pages are invented.
export type Kind = "story" | "summary" | "french" | "answer" | "plain";
export type Page = { id: string; title: string; parts: readonly (readonly [Kind, string])[] };
export const pages: Page[] = [
  { id: "kite", title: "Forum post: the kite", parts: [["story", "Sam lost his kite in a tall tree. Dad climbed up and got it back."], ["plain", "TL;DR:"], ["summary", "Dad rescued a kite."]] },
  { id: "dog", title: "Short story: the dog", parts: [["story", "Leo found a lost dog. He brought it home. Then the dog ate and fell asleep by the door. In the morning the dog barked."]] },
  { id: "slang", title: "Internet slang, explained", parts: [["plain", "People put TL;DR: before the short version of a long post."]] },
  { id: "bike", title: "Forum post: the bike", parts: [["story", "Ana left her bike out in the rain. It went rusty and would not move."], ["plain", "TL;DR:"], ["summary", "Ana needs a new bike."]] },
  { id: "quiz", title: "Quiz night", parts: [["plain", "Q: What is the capital of Peru? A:"], ["answer", "Lima."], ["plain", "Nobody knew that one."]] },
];
export const shelf: Page[] = [
  { id: "paris", title: "Holiday diary", parts: [["plain", "We flew to France and ate French toast by a river."]] },
  { id: "translate", title: "What is translation?", parts: [["plain", "To translate is to say something again in a new language, such as French."]] },
  { id: "phrases", title: "Phrase book", parts: [["plain", "The cat eats. In French:"], ["french", "Le chat mange."], ["plain", "The dog sleeps. In French:"], ["french", "Le chien dort."]] },
];

export const LOOK_BACK = 5;
const tokenPattern = /TL;DR:|Q:|A:|[\p{L}\p{N}’]+|[.,?!:]/gu;
export const tokenize = (text: string): string[] => text.match(tokenPattern) ?? [];
const isWord = (token: string) => /[\p{L}\p{N}]/u.test(token);
export const join = (tokens: readonly string[]) => tokens.reduce((text, token) => text + (text && isWord(token) ? " " : "") + token, "");

type Place = { page: string; index: number; token: string; kind: Kind };
export const placesOf = (page: Page): Place[] =>
  page.parts.flatMap(([kind, text]) => tokenize(text).map((token) => ({ kind, token }))).map((item, index) => ({ ...item, page: page.id, index }));

export type Step = { context: string; counts: { word: string; count: number }[]; places: Place[] };
// Finds the longest ending of the text that some page also contains, and counts which word came after it there.
// Ties go to the page read first. With no match at all it falls back to the commonest word, so it always continues.
export function nextWord(text: readonly string[], read: readonly Page[]): Step | null {
  const lines = read.map(placesOf);
  for (let size = Math.min(LOOK_BACK, text.length); size >= 0; size--) {
    const ending = text.slice(text.length - size);
    const after = lines.flatMap((line) => line.filter((place, i) => i >= size && (size > 0 || isWord(place.token)) && ending.every((token, k) => line[i - size + k]!.token === token)));
    if (!after.length) continue;
    const counts = [...new Set(after.map((place) => place.token))].map((word) => ({ word, count: after.filter((place) => place.token === word).length }));
    counts.sort((a, b) => b.count - a.count);
    return { context: join(ending), counts, places: after.filter((place) => place.token === counts[0]!.word) };
  }
  return null;
}

export type Continuation = { text: string; kind: Kind; first: Step | null; used: Set<string> };
export function continueText(prompt: string, read: readonly Page[], longest = 16): Continuation {
  const text = tokenize(prompt), written: string[] = [], used = new Set<string>(), tally = new Map<Kind, number>();
  let first: Step | null = null;
  while (written.length < longest) {
    const step = nextWord([...text, ...written], read);
    if (!step) break;
    first ??= step;
    const word = step.counts[0]!.word, place = step.places[0]!;
    written.push(word);
    used.add(`${place.page}:${place.index}`);
    tally.set(place.kind, (tally.get(place.kind) ?? 0) + 1);
    if (/[.?!]/.test(word)) break;
  }
  const kind = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "plain";
  return { text: join(written), kind, first, used };
}

export const story = "Mira found a lost cat. She brought it home.";
export const prompts = {
  bare: story,
  tldr: `${story} TL;DR:`,
  french: "The cat sleeps. In French:",
  question: "Q: What is the capital of France? A:",
};
// The fewest pages to remove before the TL;DR: cue stops bringing a summary, found by trying every set.
export function fewestRemovals(read: readonly Page[] = pages) {
  let best = read.length;
  for (let mask = 0; mask < 1 << read.length; mask++) {
    const kept = read.filter((_, i) => !(mask >> i & 1));
    if (kept.length && continueText(prompts.tldr, kept).kind !== "summary") best = Math.min(best, read.length - kept.length);
  }
  return best;
}
