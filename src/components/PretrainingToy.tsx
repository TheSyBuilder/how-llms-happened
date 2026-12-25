import '../i18n/preact';
import '../styles/games/pretraining.css';
import { useMemo, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import ResultCard, { type GameResult } from "./game/ResultCard";
import PaperBars from "./PaperBars";
import { usePlayed } from "./later/played";
import { blank, endings, labelsNeeded, mainAxis, positive, readSentences, rightCount, sentencesFor, teach, verdict, words, type Learner, type Vec } from "./pretraining-net";

const rightAfter = (dots: readonly Vec[], labelled: readonly string[]) => rightCount(teach(dots, labelled));
/** Any three ratings that include the misread word finish the game, so three by luck are common.
 *  Three stars also ask that each one did a job: none wasted, none that set the reader back, and,
 *  when the misread word was spotted first, one for each pile. */
export function pretrainingStars(misled: number, dots: readonly Vec[], labelled: readonly string[]): 0 | 1 | 2 | 3 {
  const n = labelled.length;
  if (n > 3) return n === 4 ? 2 : n <= 6 ? 1 : 0;
  if (n < 3) return 3;
  const setBack = labelled.some((_, i) => rightAfter(dots, labelled.slice(0, i + 1)) < rightAfter(dots, labelled.slice(0, i)));
  const onePile = labelled[0] === words[misled] && positive[labelled[1]!] === positive[labelled[2]!];
  return wastedRatings(dots, labelled) || setBack || onePile ? 2 : 3;
}

const W = 340, H = 110, CX = W / 2, CY = H / 2;
type Placed = { word: string; x: number; y: number; row: number; left: boolean };
// Turns the learner's numbers into map positions. The reading's main spread runs left to right; far dots are drawn closer in.
export function place(dots: readonly Vec[], [cos, sin]: Vec): Placed[] {
  const spots = dots.map(([a, b], i) => {
    const x = a * cos + b * sin, y = b * cos - a * sin, r = Math.hypot(x, y), pull = r ? Math.tanh(0.9 * r) / r : 0;
    return { word: words[i]! as string, x: CX + 68 * x * pull, y: CY - 44 * y * pull, side: x };
  });
  const byX = [...spots].sort((p, q) => p.side - q.side), below = spots.filter((p) => p.side < 0).length;
  const cut = Math.min(5, Math.max(3, below));
  return [byX.slice(0, cut), byX.slice(cut)].flatMap((column, c) => [...column].sort((p, q) => p.y - q.y).map(({ word, x, y }, i) => ({ word, x, y, left: !c, row: CY + (i - (column.length - 1) / 2) * (column.length > 4 ? 21 : 25) })));
}

const marks = { right: "✓", wrong: "✗", unsure: "?" } as const;
function WordMap({ title, id, learner, axis, labelled, note }: { title: string; id: string; learner: Learner; axis: Vec; labelled: string[]; note: string }) {
  const spots = place(learner.dots, axis), right = rightCount(learner), line = learner.line;
  const [cos, sin] = axis, angle = line ? Math.atan2(-(line[1] * cos - line[0] * sin) * 44, (line[0] * cos + line[1] * sin) * 68) * 180 / Math.PI : 0;
  return (
    <section class={`pt-learner${right === words.length ? " is-done" : ""}`} aria-labelledby={id}>
      <h3 id={id}>{title} <span class="pt-count" dir="ltr">{`${right} / 8`}</span></h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={note} direction="ltr">
        <clipPath id={`${id}-frame`}><rect x="92" y="2" width={W - 184} height={H - 4} rx="8" /></clipPath>
        {line && <g clip-path={`url(#${id}-frame)`}><g class="pt-side" transform={`rotate(${angle.toFixed(1)} ${CX} ${CY})`}><rect x={CX} y={CY - 120} width="120" height="240" /><path d={`M${CX} ${CY - 120}V${CY + 120}`} /></g></g>}
        <rect class="pt-frame" x="92" y="2" width={W - 184} height={H - 4} rx="8" />
        {spots.map((spot) => {
          const v = verdict(word(spot), learner.chance[words.indexOf(word(spot))]!);
          return <g key={spot.word} class={`pt-word is-${v}`}>
            <path class="pt-lead" d={`M${spot.left ? 84 : W - 84} ${spot.row}L${spot.x.toFixed(1)} ${spot.y.toFixed(1)}`} />
            <circle style={{ transform: `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)` }} r="5" class={labelled.includes(spot.word) ? "is-labelled" : ""} />
            <text x={spot.left ? 82 : W - 82} y={spot.row + 4.5} text-anchor={spot.left ? "end" : "start"}>{spot.left ? spot.word : ""}{line && <tspan class="pt-mark">{spot.left ? `\u00a0${marks[v]}` : `${marks[v]}\u00a0`}</tspan>}{spot.left ? "" : spot.word}</text>
          </g>;
        })}
      </svg>
    </section>
  );
}
// What the latest rating did to the learner that read first, in words, with the reason.
export function accountOf(misled: number, dots: readonly Vec[], labelled: readonly string[]): string {
  const word = labelled.at(-1);
  if (!word) return "";
  const before = teach(dots, labelled.slice(0, -1)), after = rightCount(teach(dots, labelled)), rating = positive[word] ? "positive" : "negative";
  if (after === words.length) return `“${word}” is ${rating}. The reader now has all 8 right.`;
  if (word === words[misled] && after <= Math.max(1, rightCount(before))) return `“${word}” is ${rating}, but it was read with the other pile’s endings. Its whole pile followed it, so the reader now has ${after} of 8 right.`;
  if (verdict(word, before.chance[words.indexOf(word as (typeof words)[number])]!) === "right") return `The reader already had “${word}” right, so this rating taught it nothing new. It has ${after} of 8 right.`;
  if (labelled.length === 1) return `“${word}” is ${rating}. Words read with the same endings share a pile, so one rating gave the reader ${after} of 8 right.`;
  return `“${word}” is ${rating}. The reader now has ${after} of 8 right.`;
}
/** Ratings spent on words the reader already had right. */
export const wastedRatings = (dots: readonly Vec[], labelled: readonly string[]) => labelled.filter((word, i) => verdict(word, teach(dots, labelled.slice(0, i)).chance[words.indexOf(word as (typeof words)[number])]!) === "right").length;
export function pretrainingDetail(misled: number, dots: readonly Vec[], labelled: readonly string[]): string {
  const odd = words[misled]!, n = labelled.length, wasted = wastedRatings(dots, labelled);
  if (pretrainingStars(misled, dots, labelled) === 3) return `You spotted “${odd}”, the one word read in the wrong company, and the piles did the rest.`;
  if (wasted === 1) return `1 of your ${n} ratings went to a word the reader already had right. “${odd}” was the one read in the wrong company, so it needed its own.`;
  if (wasted) return `${wasted} of your ${n} ratings went to words the reader already had right. “${odd}” was the one read in the wrong company, so it needed its own.`;
  return `“${odd}” was read in the wrong company, so rating it pulled its pile the wrong way until you rated more words.`;
}
const word = (spot: Placed) => spot.word as (typeof words)[number];

export default function PretrainingToy() {
  // The first game misreads "splendid" so server render and hydration agree; replays draw a new one.
  const [misled, setMisled] = useState(4);
  const [read, setRead] = useState(false);
  const [labelled, setLabelled] = useState<string[]>([]);
  const labels = useRef<HTMLHeadingElement>(null), root = useRef<HTMLDivElement>(null);
  usePart(root, read);
  const played = usePlayed("pretraining");
  const dots = useMemo(() => readSentences(misled), [misled]);
  const axis = useMemo(() => mainAxis(dots), [dots]);
  const scratch = useMemo(() => teach(blank, labelled), [labelled]);
  const reader = useMemo(() => teach(read ? dots : blank, labelled), [read, dots, labelled]);
  const finished = labelled.length > 0 && rightCount(reader) === words.length;
  const scratchNeeded = useMemo(() => finished ? labelsNeeded(labelled, blank) : 0, [finished, labelled]);
  const give = (word: string) => { if (!finished && !labelled.includes(word)) { played(); setLabelled([...labelled, word]); } };
  const letRead = () => { played(); setRead(true); requestAnimationFrame(() => labels.current?.focus({ preventScroll: true })); };
  const replay = () => { setMisled((misled + 1 + Math.floor(Math.random() * 7)) % 8); setLabelled([]); setRead(false); };
  const n = labelled.length;
  const result: GameResult = {
    slug: "pretraining",
    headline: n < scratchNeeded ? `I taught it with ${n} ratings. From scratch it needed ${scratchNeeded}.` : `It took me all ${n} ratings, the same as with no reading at all.`,
    detail: finished ? pretrainingDetail(misled, dots, labelled) : "",
    idea: "What the paper changed: read plain books first, which needs no ratings, then adapt the same network to each job with labelled examples.",
    score: { value: n, label: "Ratings" },
    stars: pretrainingStars(misled, dots, labelled),
    shareText: `I taught a learner that had read first to rate films with ${n} ratings. Without reading it needed ${scratchNeeded}.`,
  };
  const status = !read ? "Neither has read anything" : `The reader has ${rightCount(reader)} of 8 right`;
  return (
    <div class={`pretraining-toy pt-game${read && !finished ? " is-rating" : ""}`} ref={root}>
      <GoalBar goal={read ? "Get the reader all 8 ratings right with as few ratings as you can." : "Teach two learners to rate a film from one word."} status={status} score={{ value: n, label: "Ratings" }} />
      {!read && <button type="button" class="game-btn is-primary pt-start" onClick={letRead}>Let the first one read 24 sentences</button>}
      <div class="pt-learners">
        <WordMap title="Read first" id="pt-read" learner={reader} axis={axis} labelled={labelled} note={read ? "A map of eight words in two piles. Words read with the same sentence endings sit together." : "A map of eight words, all bunched in the middle."} />
        <WordMap title="From scratch" id="pt-scratch" learner={scratch} axis={axis} labelled={labelled} note={n ? "A map of eight words. Only the rated words have moved away from the middle." : "A map of eight words, all bunched in the middle."} />
      </div>
      <p class="pt-key">{n ? "Shaded side: rated positive. ✓ at least 80% sure and right · ✗ sure but wrong · ? not sure" : "Each dot is a word. The learner places it with two numbers, and similar words should end up close."}</p>
      {read && !finished && (
        <div class="pt-labels">
          <h3 tabIndex={-1} ref={labels}>Tap a word to give both learners its rating</h3>
          <p>The reader read sentences like “We saw the … film and …”, with no ratings anywhere. One word was read in the wrong company. Adding ratings now is called fine-tuning.</p>
          <p class="pt-account" role="status">{accountOf(misled, dots, labelled)}</p>
          <div class="pt-words" role="group" aria-label="Words to rate" dir="ltr">
            {sentencesFor(misled).map(({ word, ends }) => {
              const given = labelled.includes(word);
              return <button type="button" aria-pressed={given} disabled={given} onClick={() => give(word)}>
                <b>{word}</b>{given && <em>{positive[word] ? "positive" : "negative"}</em>}<small>{ends.map((end) => endings[end]).join(", ")}</small>
              </button>;
            })}
          </div>
        </div>
      )}
      {finished && <>
        <PaperBars title="GPT-1 on real film reviews: accuracy (%)" rows={[{ label: "Read books first", value: 91.3, strong: true }, { label: "Same network, no reading first", value: 84 }]} note="The test is called SST-2: sentences from film reviews, each marked positive or negative. Table 5 of the 2018 paper. Reading first helped. With the whole labelled training set to learn from, the network did well without it too." />
        <ResultCard result={result} onReplay={replay} />
      </>}
      <p class="toy-note">A tiny learner with two numbers per word and sentences we wrote. It really trains in your browser, but it is not GPT-1.</p>
    </div>
  );
}
