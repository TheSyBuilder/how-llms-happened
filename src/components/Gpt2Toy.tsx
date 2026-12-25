import '../i18n/preact';
import '../styles/games/gpt-2.css';
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import ResultCard, { type GameResult } from "./game/ResultCard";
import PaperBars from "./PaperBars";
import { starsFor, usePlayed } from "./later/played";
import { continueText, fewestRemovals, join, pages, placesOf, prompts, shelf, type Page } from "./gpt2-counter";

type Choice = { id: string; label: string };
type Round = { prompt: keyof typeof prompts; ask: string } & (
  | { type: "predict"; choices: Choice[]; right: string; after: string }
  | { type: "remove"; after: string; afterBoth: string }
  | { type: "add"; after: string });
const kinds: Choice[] = [
  { id: "story", label: "More story" },
  { id: "summary", label: "A short summary" },
  { id: "french", label: "A French sentence" },
  { id: "answer", label: "An answer" },
];
export const rounds: Round[] = [
  { type: "predict", prompt: "bare", ask: "What will it write next?", choices: kinds, right: "story", after: "It never stops to ask what you want. It found “brought it home.” in a page and carried on the way that page did." },
  { type: "predict", prompt: "tldr", ask: "Now the prompt ends in “TL;DR:”. What comes next?", choices: kinds, right: "summary", after: "In two pages a story, then “TL;DR:”, then a short version sit in a row. So the cue brings a short version. It is the kite page’s, though: this counter sees five words back, so it cannot read Mira’s story. Doing a task it was never trained for is called zero-shot." },
  { type: "remove", prompt: "tldr", ask: "Make “TL;DR:” stop bringing a summary. Remove as few pages as you can.", after: "The prompt is the same. What changed is what the counter has read: no page shows the cue at work any more.", afterBoth: "The prompt is the same. What changed is what the counter has read: no page shows the cue at work any more. The slang page only talks about it." },
  { type: "predict", prompt: "french", ask: "All five pages are back. What will it write after “In French:”?", choices: kinds, right: "story", after: "No page has “In French:”, so the cue means nothing here. The counter fell back on its commonest word and still kept writing." },
  { type: "add", prompt: "french", ask: "Add one page that makes “In French:” work.", after: "An English sentence followed by its French is all it took. The French is wrong: it says the cat is eating. The counter copied the form, not the meaning." },
  { type: "predict", prompt: "question", ask: "A new question, ending in “A:”. What will it write?", choices: [{ id: "Paris.", label: "Paris" }, { id: "Lima.", label: "Lima" }, { id: "story", label: "More story" }], right: "Lima.", after: "“A:” brings something shaped like an answer. Whether it is true depends on what the pages said, and only Peru was in them." },
];
export const MAX_POINTS = rounds.reduce((sum, round) => sum + (round.type === "predict" ? 1 : 2), 0);
/** The line after a finished step. The slang page is mentioned only while the counter still reads it. */
export const afterStep = (round: Round, removed: readonly string[]) => round.type === "remove" && !removed.includes("slang") ? round.afterBoth : round.after;
/** One line about how this player did. */
export const cueDetail = (points: number, missed: number) => points === MAX_POINTS ? "You called every continuation, then broke one cue and built another on the first try."
  : missed ? `You missed ${missed} of 4 predictions. Look for the cue in the pages, and see what follows it there, if anything.`
  : "You called every continuation. Changing the pages took you extra tries, or more pages than it needed.";
export const cueStars = (points: number) => starsFor(points, [3, 5, 7]);

// A page's text with the exact words the counter copied marked.
function PageText({ page, used }: { page: Page; used: Set<string> }) {
  const lit = placesOf(page).map((place) => used.has(`${page.id}:${place.index}`));
  const tokens = placesOf(page).map((place) => place.token);
  const runs: { on: boolean; words: string[] }[] = [];
  tokens.forEach((token, i) => { const last = runs.at(-1); if (last && last.on === lit[i]) last.words.push(token); else runs.push({ on: !!lit[i], words: [token] }); });
  return <p>{runs.map((run, i) => <>{i > 0 && " "}{run.on ? <mark class="g2-lit">{join(run.words)}</mark> : join(run.words)}</>)}</p>;
}

export default function Gpt2Toy() {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [ran, setRan] = useState<string[] | null>(null);
  const [tries, setTries] = useState(0);
  const [done, setDone] = useState(false);
  const [points, setPoints] = useState(0);
  const [missed, setMissed] = useState(0);
  const played = usePlayed("gpt-2");
  const next = useRef<HTMLButtonElement>(null), root = useRef<HTMLDivElement>(null);
  usePart(root, index);
  const round = rounds[index];
  useLayoutEffect(() => { if (done) next.current?.focus({ preventScroll: true }); }, [done]);

  const read = useMemo(() => !round || round.type === "predict" ? [...pages, ...(index > 4 ? [shelf[2]!] : [])]
    : round.type === "remove" ? pages.filter((page) => !(ran ?? []).includes(page.id))
    : [...pages, ...shelf.filter((page) => page.id === ran?.[0])], [index, ran]);
  const output = useMemo(() => continueText(prompts[round?.prompt ?? "bare"], read), [round, read]);
  const shown = !!round && (round.type !== "predict" || done);

  const finish = (won: number) => { setPoints(points + won); setDone(true); };
  const predict = (id: string) => {
    if (done || round?.type !== "predict") return;
    played(); setPicked(id); if (id !== round.right) setMissed(missed + 1); finish(id === round.right ? 1 : 0);
  };
  const run = () => {
    if (done || !round || round.type === "predict" || !removed.length) return;
    played(); setRan(removed);
    const result = continueText(prompts[round.prompt], round.type === "remove" ? pages.filter((page) => !removed.includes(page.id)) : [...pages, ...shelf.filter((page) => page.id === removed[0])]);
    const works = round.type === "remove" ? result.kind !== "summary" : result.kind === "french";
    setTries(tries + 1);
    if (works) finish(tries === 0 && (round.type === "add" || removed.length === fewestRemovals()) ? 2 : 1);
  };
  const choose = (id: string) => {
    if (done || !round || round.type === "predict") return;
    played();
    setRemoved(round.type === "add" ? [id] : removed.includes(id) ? removed.filter((item) => item !== id) : removed.length < pages.length - 1 ? [...removed, id] : removed);
  };
  const go = (to: number) => { setIndex(to); setPicked(""); setRemoved([]); setRan(null); setTries(0); setDone(false); };
  const replay = () => { go(0); setPoints(0); setMissed(0); };

  const result: GameResult = {
    slug: "gpt-2",
    headline: `I knew what a next-word counter would write: ${points} / ${MAX_POINTS}.`,
    detail: cueDetail(points, missed),
    idea: "What the paper changed: GPT-2 was given tasks as plain text to continue. One model, with no extra training for any of them, tried them all.",
    score: { value: points, max: MAX_POINTS, label: "Points" },
    stars: cueStars(points),
    shareText: `I scored ${points} / ${MAX_POINTS} predicting a next-word counter, and made “TL;DR:” stop working by removing pages it had read.`,
  };
  const goal = !round ? "See why a few words can act as a task." : round.ask;
  const top = output.first?.counts.slice(0, 3) ?? [];

  return (
    <div class="gpt2-toy g2-game" ref={root}>
      <GoalBar goal={goal} status={round ? `Step ${index + 1} of ${rounds.length}` : "Done"} score={{ value: points, max: MAX_POINTS, label: "Points" }} />
      {!round ? (
        <>
          <PaperBars title="What the real GPT-2 scored on summaries (overlap with a reference summary)" max={40} rows={[
            { label: "Article, then “TL;DR:”", value: 21.4, strong: true },
            { label: "Three sentences picked at random", value: 21 },
            { label: "Article with no cue", value: 15 },
          ]} note="The score is ROUGE, which counts the words and phrases two summaries share. This is the average of three versions of it, from Table 4 of the 2019 report. The cue helped, and still barely beat random sentences." />
          <p class="g2-facts">English to French went worse. It scored 5 out of 100 on BLEU, which measures overlap with a human translation. Swapping each word using a word list did slightly better. Pages in other languages had been filtered out of its training text. It got 4.1% of factual questions right.</p>
          <ResultCard result={result} onReplay={replay} />
        </>
      ) : (
        <>
          {index === 0 && <p class="g2-intro">The counter has read the five pages below and counted which word follows which. Nobody trained it for any task.</p>}
          <div class={`g2-paper${shown ? " is-shown" : ""}`} dir="ltr">
            <span class="g2-tag">The prompt{shown && ", then the counter"}</span>
            <p>{prompts[round.prompt].replace(/(TL;DR:|In French:|A:)$/, "")}<Cue text={prompts[round.prompt]} /> {shown ? <ins class="g2-written">{output.text}</ins> : <span class="g2-gap" aria-hidden="true">?</span>}</p>
          </div>
          {round.type === "predict" && (
            <div class="game-choices g2-choices" role="group" aria-label="Your prediction">
              {round.choices.map((choice) => <button type="button" disabled={done} aria-pressed={picked === choice.id} class={done ? choice.id === round.right ? "is-right" : choice.id === picked ? "is-wrong" : "" : ""} onClick={() => predict(choice.id)}>{choice.label}{done && choice.id === round.right ? " ✓" : done && choice.id === picked ? " ✗" : ""}</button>)}
            </div>
          )}
          <div class="g2-said" role="status">
            {round.type !== "predict" && !done && ran && <p><strong>{round.type === "remove" ? "Still a summary." : "Still no French."}</strong> {round.type === "remove" ? "Another page still shows a story, “TL;DR:” and a short version in a row." : "That page mentions French. Does it show an English sentence followed by its French?"}</p>}
            {done && <p><strong>{round.type === "predict" ? picked === round.right ? "Right." : "Not this time." : tries === 1 && (round.type === "add" || removed.length === fewestRemovals()) ? round.type === "add" ? "First try." : "First try, with the fewest pages." : round.type === "remove" && removed.length > fewestRemovals() ? `It works, though ${fewestRemovals()} pages would have been enough.` : "That did it."}</strong> {afterStep(round, removed)}</p>}
          </div>
          {done ? <button type="button" class="game-btn is-primary g2-next" ref={next} onClick={() => go(index + 1)}>{index + 1 < rounds.length ? "Next step" : "See how the real GPT-2 did"}</button>
            : round.type !== "predict" && <button type="button" class="game-btn is-primary g2-next" disabled={!removed.length} onClick={run}>{round.type === "remove" ? "Count again without them" : "Count again with it"}</button>}
          {shown && output.first && <p class="g2-count" dir="auto">
            {output.first.context ? <span>{`After “${output.first.context.replace(/^(?:[.?!,] )+/, "")}” the pages have`}</span> : <span>No match for the ending. Commonest words in all pages</span>}
            {top.map((item) => <b dir="ltr">{`${item.word} ×${item.count}`}</b>)}
          </p>}
          <h3 class="g2-heading">{round.type === "add" ? "Pages you can add" : "Every page the counter has read"}</h3>
          {round.type === "add" && <Pages list={shelf} picked={removed} used={shown ? output.used : new Set()} label="Add" picks={!done} onPick={choose} />}
          {round.type === "add" && <h3 class="g2-heading">Pages it has already read</h3>}
          <Pages list={index > 4 ? [...pages, shelf[2]!] : pages} picked={round.type === "remove" ? removed : []} used={shown ? output.used : new Set()} label="Remove" picks={round.type === "remove" && !done} onPick={choose} out />
        </>
      )}
      <p class="toy-note">This is a word counter running in your browser, not GPT-2. It looks at the last five words at most, and we wrote its pages.</p>
    </div>
  );
}

function Cue({ text }: { text: string }) {
  const cue = text.match(/(TL;DR:|In French:|A:)$/)?.[0];
  return cue ? <mark class="g2-cue">{cue}</mark> : null;
}

function Pages({ list, picked, used, label, picks, out = false, onPick }: { list: Page[]; picked: string[]; used: Set<string>; label: "Add" | "Remove"; picks: boolean; out?: boolean; onPick: (id: string) => void }) {
  return <ul class="g2-pages">{list.map((page) => {
    const on = picked.includes(page.id), lit = [...used].some((place) => place.startsWith(`${page.id}:`));
    return <li class={`${on ? out ? "is-out" : "is-in" : ""}${lit ? " is-lit" : ""}`}>
      <div class="g2-page-head"><b>{page.title}</b>{lit && <span class="g2-used">copied</span>}
        {picks && <button type="button" class="game-btn" aria-pressed={on} aria-label={`${label}: ${page.title}`} onClick={() => onPick(page.id)}>{on ? out ? "Removed" : "Added" : label}</button>}
        {!picks && on && <span class="g2-used">{out ? "removed" : "added"}</span>}
      </div>
      <div dir="ltr"><PageText page={page} used={used} /></div>
    </li>;
  })}</ul>;
}
