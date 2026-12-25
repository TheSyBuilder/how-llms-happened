// The visitor's one sentence. It is typed in one chapter, read by the next ones, and never leaves the browser.
export const MAX_CHARS = 80;
export const MAX_WORDS = 10;
// Every word here is in public/data/early-vectors.json, so the default works in every chapter.
export const DEFAULT_SENTENCE = 'The hungry cat watched the bird near the river';
export const EXAMPLES = [
  'The king gave the queen her gold ring',
  'The happy child gave the horse some bread',
  'The tired mother read her son another story',
];
export type MySentence = { text: string; mine: boolean };
const key = 'lineage-my-sentence-v1';
// Used when storage is blocked: the sentence then lasts until the page is closed.
let memory: string | undefined;

const wordPattern = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;
export type SentenceWord = { shown: string; key: string };
/** The words of a sentence as typed, each with the lowercase form used to look it up. */
export function sentenceWords(text: string): SentenceWord[] {
  return (text.match(wordPattern) ?? []).map(shown => ({ shown, key: shown.toLowerCase().replace(/’/g, "'") }));
}
/** Plain text on one line: no control or invisible formatting characters, at most MAX_CHARS characters and MAX_WORDS words. */
export function cleanSentence(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const line = raw.replace(/[\s\p{Cc}]+/gu, ' ').replace(/[\p{Cf}\p{Co}\p{Cs}<>]/gu, '').trim();
  const text = [...line].slice(0, MAX_CHARS).join('').trim();
  const extra = [...text.matchAll(wordPattern)][MAX_WORDS];
  const kept = extra ? text.slice(0, extra.index).trim() : text;
  return sentenceWords(kept).length ? kept : '';
}
function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
export function getSentence(): MySentence {
  let stored: string | null | undefined = memory;
  try {
    stored ??= storage()?.getItem(key);
  } catch {}
  const text = cleanSentence(stored);
  return text ? { text, mine: true } : { text: DEFAULT_SENTENCE, mine: false };
}
/** Saves a sentence. `kept` is false when the browser blocks storage, so it lasts only until this page closes. */
export function saveSentence(raw: string): { text: string; kept: boolean } | undefined {
  const text = cleanSentence(raw);
  if (!text) return undefined;
  try {
    const store = storage();
    if (store) {
      store.setItem(key, text);
      memory = undefined;
      return { text, kept: true };
    }
  } catch {}
  memory = text;
  return { text, kept: false };
}
export function forgetSentence(): void {
  memory = undefined;
  try {
    storage()?.removeItem(key);
  } catch {}
}
