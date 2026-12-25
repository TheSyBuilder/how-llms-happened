import '../i18n/preact';
import '../styles/games/gpt-3.css';
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import { usePart } from "./game/usePart";
import ResultCard, { type GameResult } from "./game/ResultCard";
import Gpt3Figure from "./Gpt3Figure";
import Guess from "./later/Guess";
import { usePlayed } from "./later/played";

type Words = readonly string[];
export type Example = { input: Words; output: Words };
export type Rule = { id: string; label: string; apply: (words: Words) => Words };
export const pairRules: Rule[] = [
  { id: "keep", label: "Keep the order", apply: ([a, b]) => [a!, b!] },
  { id: "swap", label: "Swap the pair", apply: ([a, b]) => [b!, a!] },
  { id: "first", label: "Repeat the first", apply: ([a]) => [a!, a!] },
  { id: "last", label: "Repeat the last", apply: ([, b]) => [b!, b!] },
];
// Every order of three words.
export const tripleRules: Rule[] = [
  { id: "keep3", label: "Keep the order", apply: ([a, b, c]) => [a!, b!, c!] },
  { id: "reverse", label: "Reverse", apply: ([a, b, c]) => [c!, b!, a!] },
  { id: "rotate", label: "Move the first to the end", apply: ([a, b, c]) => [b!, c!, a!] },
  { id: "rotateBack", label: "Move the last to the front", apply: ([a, b, c]) => [c!, a!, b!] },
  { id: "swapFront", label: "Swap the first two", apply: ([a, b, c]) => [b!, a!, c!] },
  { id: "swapBack", label: "Swap the last two", apply: ([a, b, c]) => [a!, c!, b!] },
];
// Rules that look at the words themselves as well as their places.
export const sortRules: Rule[] = [
  tripleRules[0]!, tripleRules[1]!, tripleRules[2]!,
  { id: "sort", label: "Put in alphabetical order", apply: (words) => [...words].sort() },
  { id: "sortBack", label: "Reverse alphabetical order", apply: (words) => [...words].sort().reverse() },
];
const same = (a: Words, b: Words) => a.length === b.length && a.every((word, i) => word === b[i]);
export function fittingRules(examples: readonly Example[], bank: readonly Rule[] = pairRules) {
  return bank.filter((rule) => examples.every((example) => same(rule.apply(example.input), example.output)));
}

export type Puzzle = { bank: Rule[]; rule: string; offers: Words[]; query: Words };
const list = (...inputs: string[]) => inputs.map((input) => input.split(" "));
export const puzzles: Puzzle[] = [
  { bank: pairRules, rule: "swap", query: ["sun", "moon"], offers: list("cat cat", "cat dog", "dog dog") },
  { bank: tripleRules, rule: "reverse", query: ["red", "green", "blue"], offers: list("cat cat dog", "cat dog cat", "cat dog fox") },
  { bank: tripleRules, rule: "rotate", query: ["red", "green", "blue"], offers: list("dog dog cat", "sun sun moon", "dog cat dog", "sun sun sun") },
  { bank: tripleRules, rule: "swapFront", query: ["one", "two", "three"], offers: list("cat fox cat", "dog cat dog", "fox fox fox", "cat fox fox") },
  { bank: sortRules, rule: "sort", query: ["lime", "fig", "pear"], offers: list("ant bee cat", "cat ant bee", "cat bee ant", "bee ant cat") },
];
export const ruleOf = (puzzle: Puzzle) => puzzle.bank.find((rule) => rule.id === puzzle.rule)!;
export const answerOf = (puzzle: Puzzle) => ruleOf(puzzle).apply(puzzle.query).join(" ");
export const shownAs = (puzzle: Puzzle, picks: readonly number[]): Example[] => picks.map((i) => ({ input: puzzle.offers[i]!, output: ruleOf(puzzle).apply(puzzle.offers[i]!) }));
// The possible answers: what each rule in the list would say, without repeats, in a fixed order that hides the right one.
export const choicesFor = (puzzle: Puzzle) => [...new Set(puzzle.bank.map((rule) => rule.apply(puzzle.query).join(" ")))].sort();
// The fewest of the offered examples that leave one rule standing, found by trying every set.
export function fewest(puzzle: Puzzle) {
  let best = Infinity;
  for (let mask = 0; mask < 1 << puzzle.offers.length; mask++) {
    const picks = puzzle.offers.flatMap((_, i) => mask >> i & 1 ? [i] : []);
    if (fittingRules(shownAs(puzzle, picks), puzzle.bank).length === 1) best = Math.min(best, picks.length);
  }
  return best;
}
// Three points for a settled rule with the fewest examples, one less per extra example. A lucky guess gets one point.
export const pointsFor = (used: number, least: number, settled: boolean, correct: boolean) => !correct ? 0 : settled ? Math.max(1, 3 - (used - least)) : 1;
export const maxPoints = puzzles.length * 3;
export function gpt3Stars(points: number): 0 | 1 | 2 | 3 {
  return points >= 13 ? 3 : points >= 9 ? 2 : points >= 4 ? 1 : 0;
}

/** What the latest example did to the list of rules. */
export function effectOf(puzzle: Puzzle, picks: readonly number[]): string {
  if (!picks.length) return "";
  const left = (list: readonly number[]) => fittingRules(shownAs(puzzle, list), puzzle.bank).length;
  const gone = left(picks.slice(0, -1)) - left(picks), offer = puzzle.offers[picks.at(-1)!]!.join(" ");
  return !gone ? `“${offer}” crossed nothing off. Every rule still left gives the same line for it.`
    : gone === 1 ? `“${offer}” crossed off 1 rule.` : `“${offer}” crossed off ${gone} rules.`;
}
/** Why a wrong answer was wrong: its rule was still open, or the examples had already crossed it off. */
export function whyNot(puzzle: Puzzle, picks: readonly number[], choice: string): string {
  const fits = fittingRules(shownAs(puzzle, picks), puzzle.bank), real = ruleOf(puzzle).label;
  const chosen = puzzle.bank.find((rule) => rule.apply(puzzle.query).join(" ") === choice)!;
  return fits.includes(chosen)
    ? `Not this one. ${fits.length} rules still fitted, “${chosen.label}” among them. The real one was “${real}”, and another example could have told them apart.`
    : `Not this one. That answer comes from “${chosen.label}”, which your examples had crossed off. The rule was “${real}”.`;
}
export type Answer = { choice: string; used: number; settled: boolean; correct: boolean; points: number };
/** One line about how this player did. */
export function gpt3Detail(answers: readonly Answer[]): string {
  const open = answers.filter((a) => !a.settled).length, missed = answers.filter((a) => !a.correct).length;
  const extra = answers.reduce((sum, a, i) => sum + Math.max(0, a.used - fewest(puzzles[i]!)), 0);
  if (open === 1) return "You gave 1 answer while more than one rule still fitted. The right example would have settled it.";
  if (open) return `You gave ${open} answers while more than one rule still fitted. The right examples would have settled them.`;
  if (missed) return "You left one rule standing every time, but did not always choose the answer that rule gives.";
  if (extra === 1) return "You settled every rule, with 1 example more than you needed.";
  if (extra) return `You settled every rule, with ${extra} examples more than you needed.`;
  return "You asked for examples that the wrong rules get wrong, and stopped when one rule was left.";
}
const ACTUAL = 27.3;

export default function Gpt3Toy() {
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [guess, setGuess] = useState(50);
  const [locked, setLocked] = useState(false);
  const [ended, setEnded] = useState(false);
  const played = usePlayed("gpt-3");
  const next = useRef<HTMLButtonElement>(null), root = useRef<HTMLDivElement>(null);
  usePart(root, index);
  const puzzle = puzzles[index], answer = answers[index];
  const examples = puzzle ? shownAs(puzzle, picks) : [], fits = puzzle ? fittingRules(examples, puzzle.bank) : [];
  const points = answers.reduce((sum, a) => sum + a.points, 0);
  useLayoutEffect(() => { if (answer || locked) next.current?.focus({ preventScroll: true }); }, [answer, locked]);

  const show = (i: number) => { if (!answer && !picks.includes(i)) { played(); setPicks([...picks, i]); } };
  const pick = (choice: string) => {
    if (!puzzle || answer) return;
    played();
    const correct = choice === answerOf(puzzle), settled = fits.length === 1;
    setAnswers([...answers, { choice, used: picks.length, settled, correct, points: pointsFor(picks.length, fewest(puzzle), settled, correct) }]);
  };
  const advance = () => { setIndex(index + 1); setPicks([]); };
  const replay = () => { setIndex(0); setPicks([]); setAnswers([]); setGuess(50); setLocked(false); setEnded(false); };

  const sharp = answers.filter((a) => a.points === 3).length;
  const result: GameResult = {
    slug: "gpt-3",
    headline: `I pinned down ${sharp} of 5 rules with the fewest examples.`,
    detail: ended ? gpt3Detail(answers) : "",
    idea: "What the paper changed: GPT-3 took its task from a few examples in the prompt, and none of its learned numbers changed.",
    score: { value: points, max: maxPoints, label: "Points" },
    stars: gpt3Stars(points),
    shareText: `I pinned down ${sharp} of 5 hidden rules with the fewest examples. Which example would you ask for?`,
  };
  const verdict = answer && puzzle && (!answer.correct ? whyNot(puzzle, picks, answer.choice)
    : !answer.settled ? "Right, but it was a guess: more than one rule still fitted. 1 point."
    : answer.points === 3 ? "Right, with the fewest examples possible. 3 points."
    : `${fewest(puzzle) === 1 ? "Right. One well-chosen example would have been enough." : "Right. Two well-chosen examples would have been enough."} ${answer.points === 1 ? "1 point." : "2 points."}`);

  return (
    <div class="gpt3-toy g3-game" ref={root}>
      <GoalBar
        goal={puzzle ? "Find the hidden rule. Ask for as few examples as you can." : ended ? "Five puzzles done, and GPT-3 itself." : "Five puzzles done. Now guess how a smaller GPT-3 did."}
        status={puzzle ? `Puzzle ${index + 1} / 5` : ended ? "Done" : "Last question"}
        score={{ value: points, max: maxPoints, label: "Points" }}
      />
      {!puzzle ? (
        <>
          {!ended && <div class="g3-real">
            <p>GPT-3 was asked to clean up words with junk typed into them: <code dir="ltr">s.u!c/c!e.s s i/o/n</code> → <code dir="ltr">succession</code>. With 100 examples in the prompt, the largest model got 67.2% right. A model about 13 times smaller saw the same number of examples.</p>
            <Guess id="g3-guess" label="How often was the smaller one right?" value={guess} disabled={locked} onInput={setGuess} />
            {!locked && <button type="button" class="game-btn is-primary" onClick={() => setLocked(true)}>Lock in my guess</button>}
          </div>}
          {locked && !ended && <p role="status"><strong>{`${ACTUAL}%. You said ${guess}%.`}</strong> Examples helped every size here and helped the big model far more. Averaged over many tasks, the paper saw the same pattern.</p>}
          {locked && <Gpt3Figure />}
          {locked && !ended && <button type="button" class="game-btn is-primary" ref={next} onClick={() => setEnded(true)}>See your result</button>}
          {ended && <ResultCard result={result} onReplay={replay} />}
        </>
      ) : (
        <>
          <div class="g3-board">
            <div class="g3-prompt" dir="ltr">
              <span class="g3-tag">The prompt: the text the model is given</span>
              <ol aria-label="Examples in this prompt">
                {examples.map((e) => <li><code>{e.input.join(" ")}</code> <span aria-hidden="true">→</span><span class="screen-reader-only"> becomes </span> <code><strong>{e.output.join(" ")}</strong></code></li>)}
              </ol>
              <p class="g3-query"><code>{puzzle.query.join(" ")}</code> <span aria-hidden="true">→</span> <strong>{answer ? answerOf(puzzle) : "?"}</strong></p>
            </div>
            <div class="g3-side">
              <h3 role="status">{answer ? `Rules left: ${fits.length} of ${puzzle.bank.length}` : `Rules that still fit: ${fits.length} of ${puzzle.bank.length}`}</h3>
              <p class="g3-effect" role="status">{effectOf(puzzle, picks)}</p>
              <ul class="g3-rules">{puzzle.bank.map((rule) => {
                const out = !fits.includes(rule);
                return <li class={out ? "is-out" : "is-in"}><span>{rule.label}</span>{out && <span class="screen-reader-only"> ruled out</span>}</li>;
              })}</ul>
            </div>
          </div>
          {!answer && <div class="g3-ask">
            <h3>Which example do you want to see?</h3>
            <div role="group" aria-label="Examples you can ask for" dir="ltr">
              {puzzle.offers.map((offer, i) => <button type="button" class="game-btn" disabled={picks.includes(i)} onClick={() => show(i)}><code>{offer.join(" ")}</code> <span aria-hidden="true">→ ?</span></button>)}
            </div>
          </div>}
          <h3 class="g3-heading">{answer ? verdict : "Your answer for the last line"}</h3>
          {answer && index === 0 && <p class="g3-term">Working out a task from examples in the prompt, as you just did, is called in-context learning.</p>}
          {answer ? <button type="button" class="game-btn is-primary" ref={next} onClick={advance}>{index + 1 < puzzles.length ? "Next puzzle" : "On to GPT-3"}</button>
            : <div class="game-choices g3-choices" role="group" aria-label="Your answer" dir="ltr">
              {choicesFor(puzzle).map((choice) => <button type="button" onClick={() => pick(choice)}>{choice}</button>)}
            </div>}
        </>
      )}
      <p class="toy-note">Crossing rules off a list is our picture of what examples do. Nobody found such a list inside GPT-3.</p>
    </div>
  );
}
