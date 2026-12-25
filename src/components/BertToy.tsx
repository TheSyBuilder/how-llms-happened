import '../i18n/preact';
import '../styles/games/bert.css';
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import ResultCard, { type GameResult } from "./game/ResultCard";
import PaperBars from "./PaperBars";
import { markPlayed } from "../lib/progress";

// Guess the [MASK]: each clue is a chunk of the sentence, revealed nearest the gap first.
// `odds` says how well each choice suits the clue, in the order of `choices`. We set these by hand.
export type Clue = { text: string; odds: readonly number[] };
export type Round = { left: Clue[]; right: Clue[]; answer: string; choices: string[] };
export const rounds: Round[] = [
  { left: [{ text: "The metal", odds: [2, 45, 45, 8] }], right: [{ text: "flew over", odds: [50, 45, 3, 2] }, { text: "the clouds.", odds: [40, 50, 5, 5] }], answer: "plane", choices: ["bird", "plane", "boat", "fish"] },
  { left: [{ text: "I put on my", odds: [27, 25, 24, 24] }], right: [{ text: "because my feet", odds: [2, 94, 2, 2] }, { text: "were cold.", odds: [22, 28, 27, 23] }], answer: "socks", choices: ["hat", "socks", "gloves", "scarf"] },
  { left: [{ text: "At the zoo, the", odds: [27, 24, 24, 25] }], right: [{ text: "stretched its long neck", odds: [2, 88, 6, 4] }, { text: "to reach the leaves.", odds: [2, 58, 1, 39] }], answer: "giraffe", choices: ["lion", "giraffe", "penguin", "elephant"] },
  { left: [{ text: "The hungry", odds: [48, 48, 2, 2] }], right: [{ text: "glided through the water.", odds: [14, 42, 42, 2] }], answer: "fish", choices: ["bird", "fish", "boat", "plane"] },
  { left: [{ text: "Grandpa looked up at", odds: [28, 22, 24, 26] }, { text: "the old", odds: [26, 26, 22, 26] }], right: [{ text: "on the wall,", odds: [25, 26, 24, 25] }, { text: "as it struck midnight.", odds: [97, 1, 1, 1] }], answer: "clock", choices: ["clock", "map", "mirror", "photo"] },
];
// left[] is in sentence order, so the clue nearest the gap is the last one; right[] starts at the gap.
const percent = (chance: number) => `${Math.round(chance * 100)}%`;
export const nearestFirst = (round: Round, side: "left" | "right") => side === "left" ? [...round.left].reverse() : round.right;

// Multiply the odds of every clue read so far, then scale so the four chances add up to 1.
export function chances(round: Round, clues: readonly Clue[]) {
  const raw = round.choices.map((_, i) => clues.reduce((product, clue) => product * clue.odds[i]!, 1));
  const total = raw.reduce((sum, value) => sum + value, 0);
  return raw.map((value) => value / total);
}
// What a reader ends up with after the words before the gap, or after the whole sentence.
export const readers = (round: Round) => ({ stopsAtGap: chances(round, round.left), bothSides: chances(round, [...round.left, ...round.right]) });
export const SURE = 0.6;
export const clueAt = (round: Round, shown: { left: number; right: number }) => [...nearestFirst(round, "left").slice(0, shown.left), ...nearestFirst(round, "right").slice(0, shown.right)];
/** Whether the clues read so far make one word at least 60% likely. */
export const settled = (round: Round, clues: readonly Clue[]) => Math.max(...chances(round, clues)) >= SURE;
// Fewer clues, more points: 3 for one clue, 2 for two, 1 for three or more. A right guess made before the clues
// settled it was luck and earns 1, so nobody can pass the maximum by guessing early. A wrong guess scores 0.
export const pointsFor = (round: Round, clues: readonly Clue[], correct: boolean) => !correct ? 0 : settled(round, clues) ? Math.max(1, 4 - clues.length) : 1;
/** Why the chosen word was wrong: the clue that suits it worst, and whether the player had seen it. */
export function whyNot(round: Round, clues: readonly Clue[], choice: string): string {
  const mine = round.choices.indexOf(choice), right = round.choices.indexOf(round.answer), chance = percent(chances(round, clues)[mine]!);
  const against = [...round.left, ...round.right].sort((a, b) => a.odds[mine]! / a.odds[right]! - b.odds[mine]! / b.odds[right]!)[0]!;
  return clues.includes(against)
    ? `You chose “${choice}”. It does not fit “${against.text}”, which had already cut it to ${chance}.`
    : `You chose “${choice}”, which was at ${chance}. It does not fit “${against.text}”, a clue you had not revealed.`;
}
/** The clue after the gap that did most to settle the answer. */
export const deciding = (round: Round) => [...round.right].sort((a, b) => chances(round, [...round.left, b])[round.choices.indexOf(round.answer)]! - chances(round, [...round.left, a])[round.choices.indexOf(round.answer)]!)[0]!;
// The fewest clues that make the answer at least 60% likely, choosing the side for each reveal.
export function fewestClues(round: Round) {
  let best = Infinity;
  for (let l = 0; l <= round.left.length; l++) for (let r = 0; r <= round.right.length; r++) {
    const shown = clueAt(round, { left: l, right: r });
    if (l + r > 0 && chances(round, shown)[round.choices.indexOf(round.answer)]! >= SURE) best = Math.min(best, l + r);
  }
  return best;
}
export const maxPoints = rounds.reduce((sum, round) => sum + Math.max(1, 4 - fewestClues(round)), 0);
export function bertStars(points: number): 0 | 1 | 2 | 3 {
  return points >= maxPoints - 1 ? 3 : points >= 8 ? 2 : points >= 4 ? 1 : 0;
}

export type Guess = { choice: string; clues: number; points: number; settled: boolean };
/** One line about how this player did. */
export function bertDetail(guesses: readonly Guess[]): string {
  const early = guesses.filter((g) => !g.points && !g.settled).length, missed = guesses.filter((g) => !g.points).length, lucky = guesses.filter((g) => g.points && !g.settled).length;
  if (early === 1) return "1 miss came before any word had passed 60%. One more clue would have helped.";
  if (early) return `${early} misses came before any word had passed 60%. One more clue would have helped.`;
  if (missed) return "You had seen enough clues for every word you missed. The longest bar was the right one.";
  if (lucky === 1) return "1 right guess was lucky: no word had passed 60% yet.";
  if (lucky) return `${lucky} right guesses were lucky: no word had passed 60% yet.`;
  return guesses.reduce((sum, g) => sum + g.points, 0) === maxPoints ? "You stopped as soon as the clues settled each word." : "You got all five, but revealed more clues than you needed.";
}

function Sentence({ round, shown, reveal }: { round: Round; shown: { left: number; right: number }; reveal: boolean }) {
  const left = round.left.map((clue, i) => ({ clue, visible: reveal || round.left.length - i <= shown.left }));
  const right = round.right.map((clue, i) => ({ clue, visible: reveal || i < shown.right }));
  const chunk = ({ clue, visible }: { clue: Clue; visible: boolean }) => visible
    ? <span class="bt-chunk">{clue.text}</span>
    : <span class="bt-chunk is-hidden"><span class="screen-reader-only">hidden clue</span><span aria-hidden="true">{"▒".repeat(Math.min(10, Math.ceil(clue.text.length / 2)))}</span></span>;
  return (
    <p class="bt-sentence" dir="ltr">
      {left.map(chunk)}
      <strong class={reveal ? "bt-mask is-revealed" : "bt-mask"}>{reveal ? round.answer : "[MASK]"}</strong>
      {right.map(chunk)}
    </p>
  );
}

function Bar({ chance }: { chance: number }) {
  return <span class="bt-odds"><span class="bt-track"><span style={`inline-size:${percent(chance)}`} /></span><small dir="ltr">{percent(chance)}</small></span>;
}
function Reader({ title, round, view }: { title: string; round: Round; view: number[] }) {
  return <section><h3>{title}</h3><ul dir="ltr">{round.choices.map((choice, i) => <li class={view[i]! >= SURE ? "is-sure" : ""}><span>{choice}</span><Bar chance={view[i]!} /></li>)}</ul></section>;
}

export default function BertToy() {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState({ left: 0, right: 0 });
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [announce, setAnnounce] = useState("");
  const played = useRef(false), root = useRef<HTMLDivElement>(null);
  usePart(root, index);
  const nextButton = useRef<HTMLButtonElement>(null);
  const round = rounds[index];
  const guess = guesses[index];
  const finished = guesses.length === rounds.length && index >= rounds.length;
  const points = guesses.reduce((sum, g) => sum + g.points, 0);
  const total = shown.left + shown.right;
  useLayoutEffect(() => { if (guess) nextButton.current?.focus({ preventScroll: true }); }, [guess]);

  const touch = () => { if (!played.current) { played.current = true; markPlayed("bert"); } };
  const reveal = (side: "left" | "right") => {
    if (!round || guess) return;
    const clue = nearestFirst(round, side)[shown[side]];
    if (!clue) return;
    touch();
    setShown({ ...shown, [side]: shown[side] + 1 });
    const next = { ...shown, [side]: shown[side] + 1 }, view = chances(round, clueAt(round, next));
    setAnnounce(`Clue: ${clue.text} ${round.choices.map((choice, i) => `${choice} ${percent(view[i]!)}`).join(", ")}.`);
  };
  const pick = (choice: string) => {
    if (!round || guess || total === 0) return;
    touch();
    const correct = choice === round.answer;
    const clues = clueAt(round, shown), earned = pointsFor(round, clues, correct);
    setGuesses([...guesses, { choice, clues: total, points: earned, settled: settled(round, clues) }]);
    setAnnounce("");
  };
  const advance = () => { setIndex(index + 1); setShown({ left: 0, right: 0 }); setAnnounce(""); };
  const replay = () => { setIndex(0); setShown({ left: 0, right: 0 }); setGuesses([]); setAnnounce(""); };

  const correctCount = guesses.filter((g, i) => g.choice === rounds[i]!.answer).length;
  const clueCount = guesses.reduce((sum, g) => sum + g.clues, 0);
  const result: GameResult = {
    slug: "bert",
    headline: correctCount === rounds.length ? `I guessed all 5 [MASK]s from ${clueCount} clues.` : `I guessed ${correctCount} of 5 [MASK]s from ${clueCount} clues.`,
    detail: finished ? bertDetail(guesses) : "",
    idea: "What the paper changed: BERT learned by filling gaps with words from both sides, instead of only guessing the next word.",
    score: { value: points, max: maxPoints, label: "Points" },
    stars: bertStars(points),
    shareText: `I scored ${points}/${maxPoints} at Guess the [MASK], reading both sides of the gap like BERT.`,
  };
  const readerView = round && readers(round);
  const now = round ? chances(round, clueAt(round, shown)) : [];
  const worth = round ? pointsFor(round, clueAt(round, shown), true) : 0, clear = round ? settled(round, clueAt(round, shown)) : false;
  const spent = !!round && total === round.left.length + round.right.length;

  return (
    <div class="bert-toy bt-game" ref={root}>
      <GoalBar
        goal="Guess each hidden word from as few clues as you can."
        status={finished ? "5 rounds played" : `Round ${index + 1} / 5`}
        score={{ value: points, max: maxPoints, label: "Points" }}
      />
      <p class="screen-reader-only" role="status">{announce}</p>
      {finished || !round ? (
        <>
          <PaperBars title="Finding answers in a passage: SQuAD score (F1, 0 to 100)" rows={[{ label: "BERT, reading both sides", value: 87.9, strong: true }, { label: "Same model, reading left to right only", value: 77.8 }]} note="SQuAD asks a model to mark the answer to a question inside a passage. Its F1 score reaches 100 when the marked words are exactly right. From Table 5 of the paper, for the smaller BERT. Both models skipped BERT’s second exercise, guessing whether one sentence follows another." />
          <ResultCard result={result} onReplay={replay} />
        </>
      ) : (
        <>
          <Sentence round={round} shown={shown} reveal={!!guess} />
          <div class="bt-reveal">
            <button type="button" class="game-btn" disabled={!!guess || shown.left >= round.left.length} onClick={() => reveal("left")}><span aria-hidden="true">←</span> Reveal a left clue</button>
            <button type="button" class="game-btn" disabled={!!guess || shown.right >= round.right.length} onClick={() => reveal("right")}>Reveal a right clue <span aria-hidden="true">→</span></button>
          </div>
          <div class="game-choices" role="group" aria-label="Your guess" dir="ltr">
            {round.choices.map((choice, i) => (
              <button type="button" disabled={total === 0 || !!guess}
                class={guess ? (choice === round.answer ? "is-right" : choice === guess.choice ? "is-wrong" : undefined) : undefined}
                aria-pressed={guess ? guess.choice === choice : undefined}
                onClick={() => pick(choice)}>{choice}<Bar chance={now[i]!} /></button>
            ))}
          </div>
          {!guess && <p class="bt-hint">{total === 0 ? "[MASK] marks the hidden word. With no clues yet, every word is equally likely." : !clear ? "No word has passed 60% yet. A right guess now is luck, worth 1 point." : spent ? worth === 1 ? "Guess now for 1 point. No clues are left." : `Guess now for ${worth} points. No clues are left.` : worth === 1 ? "Guess now for 1 point." : `Guess now for ${worth} points. Another clue would cost one.`}</p>}
          {guess && readerView && (
            <div class="bt-summary">
              <div class="bt-verdict" role="status"><p><strong>{!guess.points ? `Not quite. It was “${round.answer}”.` : !guess.settled ? "Right, but it was luck, for 1 point." : guess.points === 1 ? "Right, for 1 point." : `Right, for ${guess.points} points.`}</strong></p>
                {!guess.points && <p>{whyNot(round, clueAt(round, shown), guess.choice)}</p>}
                {!!guess.points && !guess.settled && <p>{`“${guess.choice}” was only at ${percent(now[round.choices.indexOf(guess.choice)]!)} when you chose it.`}</p>}</div>
              <div class="bt-readers">
                <Reader title="Reader that stops at the gap" round={round} view={readerView.stopsAtGap} />
                <Reader title="Reader that sees both sides" round={round} view={readerView.bothSides} />
              </div>
              <p class="bt-why">{`The clue that settled it, “${deciding(round).text}”, comes after the gap. A left-to-right reader, like GPT, has not seen it yet when it reaches the gap. BERT has.`}</p>
              <button type="button" class="game-btn is-primary" ref={nextButton} onClick={advance}>{index + 1 < rounds.length ? "Next round" : "See your result"}</button>
            </div>
          )}
        </>
      )}
      <p class="toy-note">Not BERT. We chose how well each word suits each clue, and the bars multiply those numbers together.</p>
    </div>
  );
}
