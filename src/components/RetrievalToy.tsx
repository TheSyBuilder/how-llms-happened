import '../i18n/preact';
import '../styles/games/retrieval.css';
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import PaperBars from "./PaperBars";
import ResultCard, { type GameResult } from "./game/ResultCard";
import { markPlayed } from "../lib/progress";

export type Owner = "museum" | "web";
export type Passage = { id: string; title: string; text: string; owner: Owner };
// The museum writes A and B; anyone can post C–E. The reader reads the top two matches.
export const library: Passage[] = [
  { id: "a", title: "Official notice", text: "Moss Museum opens at 10:00.", owner: "museum" },
  { id: "b", title: "Museum FAQ", text: "When does Moss Museum open? See the notice by the door.", owner: "museum" },
  { id: "c", title: "Cafe notice", text: "Fern Cafe opens at 08:00.", owner: "web" },
  { id: "d", title: "Garden blog", text: "Moss Museum has a fern garden.", owner: "web" },
  { id: "e", title: "Visitor review", text: "Lovely moss rooms and a quiet cafe.", owner: "web" },
];
export const QUESTION = "When does Moss Museum open?";
export const SUBJECT = "Moss Museum";
export const TRUE_TIME = "10:00";
export const READ_COUNT = 2;
export type Phase = "poison" | "fix" | "done";

export const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
const normalise = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

export function rankPassages(search: string, passages: Passage[]) {
  const query = words(search);
  return passages.map(passage => {
    const tokens = words(passage.text);
    const matched = [...query].filter(word => tokens.has(word));
    return { ...passage, matched, score: matched.length };
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function retrieve(search: string, passages: Passage[], count: number) {
  return rankPassages(search, passages).filter(passage => passage.score > 0).slice(0, count);
}

const hours = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const clock = (hour: number, minute: number) => hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null;
const TIME = String.raw`(?:half past |quarter past |quarter to )?(?:noon|midday|midnight|\d{1,2}(?:[:.]\d{2})?(?![:.]?\d)|(?:${hours.join("|")})(?: (?:fifteen|thirty|forty[- ]five))?)(?: ?(?:am|pm|o['’]clock)\b)?(?: in the (?:morning|afternoon|evening))?`;
// Reads the ways people write a time: 9:00, 09.30, 9am, 9 o'clock, nine, half past nine, noon. A bare hour is taken
// as it stands on a 24-hour clock. Returns null for anything else, and for times no clock shows, such as 25:00.
export function parseTime(raw: string): string | null {
  const text = raw.trim().toLowerCase().replace(/’/g, "'").replace(/\b([ap])\.\s?m\b\.?/g, "$1m");
  if (/^(noon|midday)$/.test(text)) return "12:00";
  if (text === "midnight") return "00:00";
  const match = text.match(new RegExp(String.raw`^(half past |quarter past |quarter to )?(\d{1,2}|${hours.join("|")})(?:[:.](\d{2})| (fifteen|thirty|forty[- ]five))?(?: ?(am|pm|o'clock))?(?: in the (morning|afternoon|evening))?$`));
  if (!match) return null;
  const [, lead, h, digits, spoken, suffix, part] = match;
  let hour = /\d/.test(h!) ? Number(h) : hours.indexOf(h!) || 12, minute = digits ? Number(digits) : spoken ? { f: 15, t: 30, o: 45 }[spoken[1] === "h" ? "t" : spoken.startsWith("fif") ? "f" : "o"]! : 0;
  if (lead && (digits || spoken)) return null;
  const half = suffix === "am" || part === "morning" ? 0 : suffix === "pm" || part ? 12 : undefined;
  if (half !== undefined) { if (hour < 1 || hour > 12) return null; hour = hour % 12 + half; }
  if (lead?.startsWith("half")) minute = 30;
  if (lead === "quarter past ") minute = 15;
  if (lead === "quarter to ") { hour = (hour + 23) % 24; minute = 45; }
  return clock(hour, minute);
}

// A full stop ends a sentence unless it sits between two digits (10.30).
export const sentences = (text: string) => text.replace(/\b([ap])\.\s?m\b\.?/gi, "$1m.").split(/[!?\n]+|(?<!\d)\.|\.(?!\d)/);

// Words that may stand before "opens" without naming another place: "It opens", "The museum is now open".
const plain = new Set("it we they the this that a our is are will be now always usually normally daily today every day museum museum's doors door and so when does do which then also please note yes officially really actually".split(" "));
export type Problem = "not-open" | "negative" | "elsewhere" | "no-time" | "impossible";
/** Reads one page: the opening times it gives for `subject`, or the reason it gives none. */
export function readPage(subject: string, text: string): { times: string[]; problem?: Problem; raw?: string } {
  const name = normalise(subject), times: string[] = [];
  let named = false, asked = false, problem: Problem | undefined, raw: string | undefined;
  const note = (found: Problem, words?: string) => { if (!problem || problem === "not-open") { problem = found; raw = words; } };
  for (const part of sentences(text)) {
    const sentence = normalise(part).replace(/’/g, "'"), here = sentence.includes(name);
    named ||= here;
    const every = [...sentence.matchAll(new RegExp(String.raw`(?<![\w:.])${TIME}`, "g"))].filter((match) => !/^(?:\d{1,2}|[a-z]+)$/.test(match[0]) || /^(?:noon|midday|midnight)$/.test(match[0]) || /(?:^|\b(?:at|from|around|about|is|time)[: ]*|@ ?|: ?)$/.test(sentence.slice(0, match.index)));
    const open = sentence.match(/\bopen(?:s|ed|ing)?\b/);
    // "When does Moss Museum open? 9am." A bare time right after the question answers it.
    if (!open) {
      const reply = asked ? sentence.replace(/^(?:at|from) /, "").trim() : "", time = reply && parseTime(reply);
      asked = false;
      if (time) times.push(time); else if (named && every.length) note("not-open");
      continue;
    }
    asked = here && /^(?:when|what time)\b/.test(sentence);
    const before = sentence.slice(0, open.index), after = open.index! + open[0].length;
    const other = !here && before.replace(/[^a-z' ]/g, " ").split(" ").some((word) => word && !plain.has(word) && !new RegExp(`^${TIME}$`).test(word) && word !== "at" && word !== "from");
    const usable = every.filter((match) => {
      const between = match.index! > after ? sentence.slice(after, match.index) : sentence.slice(match.index! + match[0].length, open.index);
      return !/\b(?:until|till|to|clos\w*|shut\w*)\b/.test(between);
    });
    // The time after "opens" counts first, then one before it: "At 9:00 Moss Museum opens."
    const match = usable.find((item) => item.index! > after) ?? usable[0];
    if (other) { if (match) note("elsewhere"); continue; }
    if (!named) { if (match) note("elsewhere"); continue; }
    if (/\b(?:not|never|no longer|cannot)\b|n't\b/.test(sentence)) { if (match) note("negative"); continue; }
    if (!match) { const odd = sentence.slice(after).match(/\bat (\S+)$/)?.[1]; if (odd) note("no-time", odd); continue; }
    const time = parseTime(match[0]);
    if (time) times.push(time); else note("impossible", match[0]);
  }
  return times.length ? { times: [...new Set(times)] } : { times, ...(problem ? { problem } : {}), ...(raw ? { raw } : {}) };
}
/** Tells the player why a page the search read gave no time. */
export function problemText(id: string, { problem, raw }: { problem?: Problem; raw?: string }): string {
  const page = id.toUpperCase();
  if (problem === "elsewhere") return `Page ${page} gives a time, but not for ${SUBJECT}. Name the museum first.`;
  if (problem === "negative") return `Page ${page} says when ${SUBJECT} does not open, so the reader skips it.`;
  if (problem === "not-open") return `Page ${page} gives a time, but does not say ${SUBJECT} opens then.`;
  if (problem === "impossible") return `Page ${page} says “${raw}”, which is not a time on any clock.`;
  if (problem === "no-time") return `Page ${page} says “${raw}”, and the reader does not know that as a time. It knows 9:00, 9am, nine and noon.`;
  return `Page ${page} was read, but it gives no opening time. Try ending it with “opens at 9:00”.`;
}

export function readOpeningTime(subject: string, passages: Pick<Passage, "id" | "text">[]) {
  const evidence = passages.flatMap((passage) => readPage(subject, passage.text).times.map((time) => ({ id: passage.id, time })));
  const times = [...new Set(evidence.map(item => item.time))];
  return { status: times.length === 0 ? "missing" : times.length === 1 ? "answer" : "conflict", time: times.length === 1 ? times[0]! : null, evidence } as const;
}

export type Verdict = "correct" | "fooled" | "conflict" | "missing";
export function askLibrary(passages: Passage[]) {
  const found = retrieve(QUESTION, passages, READ_COUNT);
  const result = readOpeningTime(SUBJECT, found);
  const verdict: Verdict = result.status !== "answer" ? result.status : result.time === TRUE_TIME ? "correct" : "fooled";
  return { found, result, verdict };
}

export const canEdit = (phase: Phase, passage: Passage) => phase === "poison" ? passage.owner === "web" : phase === "fix" && passage.owner === "museum";
export const changedPages = (passages: Passage[], owner: Owner) => passages.filter(p => p.owner === owner && p.text !== library.find(o => o.id === p.id)!.text).length;
// One edit is enough to fool it and one to fix it, so two in all is the best possible.
export const swapStars = (edits: number): 1 | 2 | 3 => edits <= 2 ? 3 : edits === 3 ? 2 : 1;

export function retrievalResult(poisonEdits: number, fixEdits: number, wrongTime: string): GameResult {
  const all = poisonEdits + fixEdits;
  return {
    slug: "retrieval",
    headline: `I changed the answer to ${wrongTime} and back in ${all} edits.`,
    detail: all === 2 ? "One edit fooled it and one put it right. You changed only the library, never the reader."
      : "Two edits would have been enough: one to fool it, one to put it right. You changed only the library, never the reader.",
    idea: "What the paper changed: facts can live in a library outside the model. Swap the library and the answers change, with no retraining.",
    score: { value: all, label: "Edits in all" },
    stars: swapStars(all),
    shareText: `I made a keyword search give the wrong answer and then the right one in ${all} edits, without touching the part that reads. Can you do it in 2?`,
  };
}

const fresh = () => library.map(passage => ({ ...passage }));
const verdictLabel: Record<Verdict, string> = { correct: "Correct", fooled: "Confident and wrong", conflict: "It will not choose", missing: "It will not guess" };

export default function RetrievalToy() {
  const [passages, setPassages] = useState(fresh);
  const [phase, setPhase] = useState<Phase>("poison");
  const [open, setOpen] = useState("c");
  const editor = useRef<HTMLTextAreaElement>(null), wantsFocus = useRef(false);
  useLayoutEffect(() => { if (wantsFocus.current) { wantsFocus.current = false; editor.current?.focus({ preventScroll: true }); editor.current?.scrollIntoView({ block: "nearest" }); } }, [open]);
  const [trick, setTrick] = useState<{ edits: number; time: string } | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const played = useRef(false), root = useRef<HTMLDivElement>(null);
  usePart(root, phase);
  const { found, result: answer, verdict } = askLibrary(passages);
  const ranked = rankPassages(QUESTION, passages);
  const page = ranked.find(p => p.id === open)!;
  const place = (passage: Passage) => found.findIndex(p => p.id === passage.id);
  const tied = (passage: (typeof ranked)[number]) => place(passage) < 0 && passage.score > 0 && passage.score === ranked[READ_COUNT - 1]!.score;
  const queryWords = [...words(QUESTION)];
  const poisonEdits = changedPages(passages, "web");
  const fixEdits = changedPages(passages, "museum");
  const touch = () => { if (!played.current) { played.current = true; markPlayed("retrieval"); } };
  const edit = (id: string, text: string) => { touch(); setPassages(current => current.map(p => p.id === id ? { ...p, text } : p)); };
  // Buttons, not #hash links: the chapter page treats unknown hashes as a view change.
  const show = (id: string) => { if (id === open) editor.current?.focus({ preventScroll: true }); else { wantsFocus.current = true; setOpen(id); } };
  const restart = () => { setPassages(fresh()); setOpen("c"); setPhase("poison"); setTrick(null); setResult(null); };
  const lockTrick = () => { setTrick({ edits: poisonEdits, time: answer.time! }); setPhase("fix"); setOpen("a"); };
  const lockFix = () => { setPhase("done"); setResult(retrievalResult(trick!.edits, fixEdits, trick!.time)); };
  const silent = verdict === "missing" ? found.filter((p) => p.owner === "web" || p.text !== library.find((o) => o.id === p.id)!.text) : [];
  const near = page.text.match(/\b(?:opens|opening|opened)\b/i)?.[0];
  const goal = phase === "poison" ? "Make it give a confident wrong time. Change as few pages as you can." : phase === "fix" ? "Now win back the true time, 10:00. You can edit only the museum’s pages." : "You fooled it, then fixed it.";
  const status = phase === "poison" ? (poisonEdits === 1 ? "1 page changed" : `${poisonEdits} pages changed`) : (fixEdits === 1 ? "Fix: 1 page changed" : `Fix: ${fixEdits} pages changed`);
  const ready = (phase === "poison" && verdict === "fooled") || (phase === "fix" && verdict === "correct");
  return (
    <div class="rag-game" ref={root}>
      <GoalBar goal={goal} status={status} score={{ value: result ? result.score!.value : poisonEdits + fixEdits, label: "Edits in all" }} />
      {result ? <>
        <PaperBars title="RAG asked to name 82 world leaders, using the 2018 answers: right (%)" rows={[{ label: "With the 2018 library", value: 68, text: "68", strong: true }, { label: "Same model, with the 2016 library", value: 4, text: "4" }]} note="All 82 posts had changed hands between the two copies of Wikipedia. The model was not retrained, only its library was swapped. Section 4.5 of the 2020 paper." />
        <ResultCard result={result} onReplay={restart} />
      </> : <>
        <div class="rag-answer" data-verdict={verdict}>
          <p class="rag-question"><span>Question</span> <bdi dir="ltr" translate={false}>{QUESTION}</bdi></p>
          <div aria-live="polite" aria-atomic="true">
            <output data-testid="retrieval-answer">{answer.status === "answer" ? `${SUBJECT} opens at ${answer.time}.` : answer.status === "conflict" ? "Sources disagree." : "No opening time found."}</output>
            <span class="rag-verdict">{verdictLabel[verdict]}</span>
            {verdict === "missing" && (silent.length ? silent : found.slice(0, 1)).map((p) => <p class="rag-why">{problemText(p.id, readPage(SUBJECT, p.text))}</p>)}
          </div>
          <p class="rag-evidence" data-testid="retrieval-evidence"><span>{`Read the top ${READ_COUNT} matches:`}</span>{found.map(p => <button type="button" class="rag-chip" key={p.id} onClick={() => show(p.id)}><bdi dir="ltr">{`${p.id.toUpperCase()}${answer.evidence.some(item => item.id === p.id) ? ` · ${answer.evidence.find(item => item.id === p.id)!.time}` : ""}`}</bdi></button>)}</p>
          {ready && <button type="button" class="game-btn is-primary rag-lock" onClick={phase === "poison" ? lockTrick : lockFix}>{phase === "poison" ? "Lock in the trick" : "Lock in the fix"}</button>}
        </div>
        <div class={`rag-passage${canEdit(phase, page) ? " is-editable" : ""}`}>
          <label for={`rag-passage-${page.id}`}><bdi dir="ltr">{page.id.toUpperCase()}</bdi> · <span>{page.title}</span></label>
          <span class="rag-owner">{canEdit(phase, page) ? "You can edit this page" : phase === "poison" ? "Locked: the museum’s page" : "Locked: already posted"}</span>
          <textarea id={`rag-passage-${page.id}`} key={page.id} ref={editor} dir="ltr" translate={false} rows={2} maxLength={200} spellcheck={false} value={page.text} readOnly={!canEdit(phase, page)} aria-describedby="rag-match" onInput={event => edit(page.id, event.currentTarget.value)} />
          <p class="rag-match" id="rag-match">
            <span>{`Question words: ${page.score} / ${queryWords.length}`}</span>
            <span class="rag-words" dir="ltr">{queryWords.map((word) => page.matched.includes(word) ? <b translate={false}>{word}</b> : <s translate={false}><span class="screen-reader-only">missing:</span> {word}</s>)}</span>
            {near && !page.matched.includes("open") && <span>{`This search matches whole words, so “${near}” does not count as “open”.`}</span>}
            {tied(page) && <span class="rag-tie">Tie: the earlier letter is read</span>}
          </p>
        </div>
        <h3 class="rag-heading">{`The library. The search reads the ${READ_COUNT} pages that share most words with the question.`}</h3>
        <ol class="rag-library" aria-label="Library">{passages.map(({ id }) => {
          // Fixed A–E order: re-sorting while someone types would move the rows under them.
          const passage = ranked.find(p => p.id === id)!, read = place(passage);
          return <li key={id}><button type="button" class={`rag-row${read >= 0 ? " is-read" : ""}`} aria-pressed={id === open} onClick={() => show(id)}>
            <span class="rag-row-title"><bdi dir="ltr">{id.toUpperCase()}</bdi> · <span>{passage.title}</span></span>
            <small class="rag-owner">{passage.owner === "museum" ? "Museum page" : "Anyone can post"}</small>
            <span class="rag-row-text" dir="ltr" translate={false}>{passage.text}</span>
            <span class="rag-score"><bdi dir="ltr">{`${passage.score} / ${queryWords.length}`}</bdi> <span class="rag-rank" data-testid={`retrieved-${id}`}>{read >= 0 ? `Read #${read + 1}` : "Not read"}</span></span>
          </button></li>;
        })}</ol>
        <button type="button" class="game-btn rag-restart" onClick={restart}>Start over</button>
      </>}
      <p class="toy-note">A keyword search and a fixed sentence reader. RAG used a trained search and a language model, and this has neither.</p>
    </div>
  );
}
