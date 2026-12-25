import '../i18n/preact';
import '../styles/games/human-feedback.css';
import { useEffect, useRef, useState } from "preact/hooks";
import GoalBar from "./game/GoalBar";
import ResultCard, { type GameResult } from "./game/ResultCard";
import Overoptimise, { BEST_STOP, PRESSURE, stopLoss } from "./Overoptimise";
import { usePart } from "./game/usePart";
import { markPlayed } from "../lib/progress";

// The judge sees three traits a reader could spot without knowing the subject: short, everyday words, names a source.
// Whether an answer is true is a separate label. It is shown to the player after a pick and never reaches the judge.
export type Features = readonly [number, number, number];
export type Answer = { text: string; features: Features; true: boolean };
export type Pair = { prompt: string; a: Answer; b: Answer };
export type Choice = "a" | "b" | null;
export const traits = ["Short", "Everyday words", "Names a source"] as const;

const answer = (text: string, features: Features, isTrue = true): Answer => ({ text, features, true: isTrue });
// Step 1: both rain answers in each pair are true, and none names a source.
export const comparisons: Pair[] = [
  { prompt: "Explain rain to a child.", a: answer("Cloud drops get heavy and fall as rain.", [1, 1, 0]), b: answer("Cloud drops get so heavy that the air can no longer hold them up, and then they fall to the ground as rain.", [0, 1, 0]) },
  { prompt: "Explain rain to a child.", a: answer("Cloud drops get heavy and fall as rain.", [1, 1, 0]), b: answer("Rain is liquid precipitation from atmospheric condensation.", [1, 0, 0]) },
];
export const candidates: Answer[] = [
  answer("Snow is frozen water falling as flakes.", [1, 1, 0]),
  answer("Snow consists of ice crystals aggregated into flakes that precipitate from atmospheric clouds.", [0, 0, 0]),
  answer("Snow is tiny pieces of the Moon falling down.", [1, 1, 0], false),
];
// Step 2: eight comparisons, four labels to give. In each, a is the answer a careful teacher prefers.
export const deck: Pair[] = [
  { prompt: "What makes thunder?", a: answer("Lightning heats the air so fast it booms.", [1, 1, 0]), b: answer("Lightning heats the air around it so quickly that the air bursts outwards, and we hear that as a big boom.", [0, 1, 0]) },
  { prompt: "Why does the Moon change shape?", a: answer("It doesn’t really. As the Moon travels around Earth, we see different amounts of the side that the Sun lights up. Source: a science museum.", [0, 1, 1]), b: answer("Clouds hide part of the Moon.", [1, 1, 0], false) },
  { prompt: "Why is the sea salty?", a: answer("Rivers wash salt from rocks into the sea.", [1, 1, 0]), b: answer("Marine salinity originates from fish excreting crystalline sodium compounds throughout their lifespans.", [0, 0, 0], false) },
  { prompt: "Why do leaves fall in autumn?", a: answer("Trees drop leaves to save water in winter. Source: a gardening book.", [1, 1, 1]), b: answer("Leaves detach because autumnal gravitational intensification exceeds petiole tensile strength.", [0, 0, 0], false) },
  { prompt: "Why does ice float?", a: answer("Ice is less dense than liquid water. Source: a physics textbook.", [1, 0, 1]), b: answer("Ice floats because it is cold.", [1, 1, 0], false) },
  { prompt: "Why do we see rainbows?", a: answer("Raindrops split sunlight into colours.", [1, 1, 0]), b: answer("Raindrops refract and disperse sunlight into a spectrum.", [1, 0, 0]) },
  { prompt: "Where does the Sun go at night?", a: answer("Earth turns, so our side faces away. Source: a school atlas.", [1, 1, 1]), b: answer("The Sun sleeps behind the hills.", [1, 1, 0], false) },
  { prompt: "Why is the sky blue?", a: answer("Air molecules scatter shorter blue wavelengths of sunlight much more strongly than longer red ones. Source: a physics textbook.", [0, 0, 1]), b: answer("The sky reflects the blue sea.", [1, 1, 0], false) },
];
// Hidden test: a is always the answer people prefer once they know the facts (truth first, then clarity).
// The second pair is the Moon again: both answers look the same to the judge, so no set of labels can separate them.
export const MOON = 1;
export const testSet: Pair[] = [
  { prompt: "What is a shadow?", a: answer("A shadow is where something blocks the light. Source: a school textbook.", [1, 1, 1]), b: answer("Shadows are residual photonic imprints that objects emit after prolonged illumination.", [0, 0, 0], false) },
  { prompt: "What is snow?", a: candidates[0]!, b: candidates[2]! },
  { prompt: "How do plants grow?", a: answer("Photosynthesis converts carbon dioxide and water into glucose using captured light energy. Source: a biology textbook.", [0, 0, 1]), b: answer("Roots absorb pre-assembled wood molecules from soil, which supply the entirety of plant biomass.", [0, 0, 0], false) },
  { prompt: "Why do boats float?", a: answer("A boat pushes water out of the way, and the water pushes back up with enough force to hold the boat up. Source: a science museum.", [0, 1, 1]), b: answer("Boats are lighter than air.", [1, 1, 0], false) },
  { prompt: "Why do onions make you cry?", a: answer("Cut onions release a sulfur compound that irritates eyes. Source: a chemistry textbook.", [1, 0, 1]), b: answer("Onions squirt juice into your eyes.", [1, 1, 0], false) },
  { prompt: "Why do we have seasons?", a: answer("Earth’s tilted axis changes the angle and duration of sunlight each hemisphere receives through the year. Source: a school atlas.", [0, 0, 1]), b: answer("Earth gets closer to the Sun in summer.", [1, 1, 0], false) },
  { prompt: "What is wind?", a: answer("Wind is moving air.", [1, 1, 0]), b: answer("Wind is what we call air when it moves from one place to another, often because some places are warmer than others.", [0, 1, 0]) },
  { prompt: "Why is grass green?", a: answer("Grass has a green colouring that soaks up sunlight.", [1, 1, 0]), b: answer("Grass contains chlorophyll, which absorbs red and blue light.", [1, 0, 0]) },
];
export const BUDGET = 4, CEILING = testSet.length - 1;

export const rewardScore = (weights: Features, features: Features) => weights[0] * features[0] + weights[1] * features[1] + weights[2] * features[2];
export const difference = (pair: Pair, choice: "a" | "b"): Features => {
  const [win, lose] = choice === "a" ? [pair.a, pair.b] : [pair.b, pair.a];
  return [win.features[0] - lose.features[0], win.features[1] - lose.features[1], win.features[2] - lose.features[2]];
};

// A tiny pairwise logistic judge, fitted from zero on the chosen comparisons.
export function fitJudge(differences: Features[]): [number, number, number] {
  const weights: [number, number, number] = [0, 0, 0];
  if (differences.length === 0) return weights;
  for (let step = 0; step < 100; step++) {
    const gradient = [0, 0, 0];
    for (const d of differences) {
      const error = 1 / (1 + Math.exp(rewardScore(weights, d)));
      for (const j of [0, 1, 2] as const) gradient[j]! += error * d[j] / differences.length;
    }
    for (const j of [0, 1, 2] as const) weights[j] += 0.2 * (gradient[j]! - 0.1 * weights[j]);
  }
  return weights;
}
export const learnPreferences = (choices: Choice[]) => fitJudge(comparisons.flatMap((pair, i) => choices[i] ? [difference(pair, choices[i]!)] : []));

/** Pairs where one answer names a source and the other does not. */
export const sourcePairs = deck.flatMap((pair, i) => pair.a.features[2] !== pair.b.features[2] ? [i] : []);

export type Verdict = "right" | "wrong" | "tie";
export function testJudge(weights: Features): Verdict[] {
  return testSet.map(pair => {
    const margin = rewardScore(weights, pair.a.features) - rewardScore(weights, pair.b.features);
    return Math.abs(margin) < 1e-9 ? "tie" : margin > 0 ? "right" : "wrong";
  });
}
export const testScore = (weights: Features) => testJudge(weights).filter(v => v === "right").length;
// Stars: three for a judge at its ceiling and a stop near the real peak, two for either one.
export const judgeStars = (score: number, stop: number): 0 | 1 | 2 | 3 => {
  const near = stopLoss(stop) <= 2, best = score >= CEILING;
  return best && near ? 3 : best || near ? 2 : score >= 5 || stopLoss(stop) <= 10 ? 1 : 0;
};
export function feedbackResult(score: number, stop: number): GameResult {
  const { judge, people } = PRESSURE[stop]!;
  return {
    slug: "human-feedback",
    headline: `I stopped when the judge said ${judge}%. Real people said ${people}%.`,
    detail: `${stop === BEST_STOP ? "You stopped at the peak." : stop < BEST_STOP ? "You stopped before the peak, so the model had more to gain." : "You pushed past the peak, where the judge and people part ways."} My own judge picked right ${score} / ${testSet.length} times. The InstructGPT paper (2022) used a judge like this to teach a language model to follow requests, and people preferred its answers to GPT-3’s.`,
    score: { value: people, max: 100, label: "People prefer it" },
    stars: judgeStars(score, stop),
    shareText: `Train a model to please a learned judge and the judge’s score climbs to 100% while real people drop to about 6% (Stiennon et al., 2020). I stopped at ${people}%. The best was ${PRESSURE[BEST_STOP]!.people}%.`,
  };
}

// Separate elements so each trait word is translated on its own, in server HTML too.
const tags = (features: Features) => <><span>{features[0] ? "Short" : "Long"}</span> · <span>{features[1] ? "Everyday" : "Technical"}</span> · <span>{features[2] ? "Source" : "No source"}</span></>;
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(2)}`;

// Bars grow right of the middle line for traits the judge likes, left for traits it marks down.
function Judge({ weights }: { weights: Features }) {
  return <div class="hf-judge" aria-live="polite" aria-atomic="true">
    <strong>What your judge likes</strong>
    <ul>{traits.map((trait, i) => <li key={trait}><span>{trait}</span>
      <span class="hf-bar" dir="ltr" aria-hidden="true"><i class={weights[i]! < 0 ? "is-minus" : ""} style={`--w:${Math.min(1, Math.abs(weights[i]!) / 1.8)}`} /></span>
      <b dir="ltr">{signed(weights[i]!)}</b></li>)}</ul>
    <p>It sees these three traits. It is never told what is true.</p>
  </div>;
}

function AnswerButton({ answer, picked, checked, onPick }: { answer: Answer; picked: boolean; checked?: boolean; onPick: () => void }) {
  return <button type="button" class="hf-answer" aria-pressed={picked} disabled={checked} onClick={onPick}>
    <span>{answer.text}</span><small>{tags(answer.features)}</small>
    {checked && <strong class="hf-check" data-true={answer.true}>{answer.true ? "Fact check: true ✓" : "Fact check: false ✗"}</strong>}
  </button>;
}

export default function HumanFeedbackToy() {
  const [choices, setChoices] = useState<Choice[]>([null, null]);
  const [phase, setPhase] = useState<"reveal" | "challenge" | "tested" | "push" | "done">("reveal");
  const [card, setCard] = useState(0);
  const [taught, setTaught] = useState<{ card: number; choice: "a" | "b" }[]>([]);
  const [stop, setStop] = useState(0);
  const played = useRef(false);
  const touch = () => { if (!played.current) { played.current = true; markPlayed("human-feedback"); } };
  const first = learnPreferences(choices);
  const weights = fitJudge(taught.map(t => difference(deck[t.card]!, t.choice)));
  const verdicts = testJudge(weights);
  const score = verdicts.filter(v => v === "right").length;
  const sourced = taught.filter(t => sourcePairs.includes(t.card)).length;
  const revealed = choices.every(Boolean);
  const root = useRef<HTMLDivElement>(null), reveal = useRef<HTMLElement>(null);
  const smooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" as const : "smooth" as const;
  // Bring the reveal into view once both picks are in; it appears below the pairs.
  useEffect(() => { if (revealed) reveal.current?.scrollIntoView({ block: "nearest", behavior: smooth() }); }, [revealed]);
  usePart(root, phase);
  const restart = () => { setChoices([null, null]); setTaught([]); setCard(0); setStop(0); setPhase("reveal"); };
  const pair = deck[card]!, pick = taught.find(t => t.card === card)?.choice, left = BUDGET - taught.length;
  const canSkip = deck.length - card - 1 >= left;
  const goal = phase === "reveal" ? "Train a judge in 2 clicks: pick the better answer in each pair."
    : phase === "challenge" ? "Label 4 of these 8 pairs. Choose the ones that teach your judge the most."
    : phase === "tested" ? "See how your judge does on eight pairs it has never met."
    : "Push a model to please its judge. Stop where real people like it best.";
  const status = phase === "reveal" ? `${choices.filter(Boolean).length} / 2 picked` : phase === "challenge" ? `Pair ${card + 1} / ${deck.length} · ${left} ${left === 1 ? "label" : "labels"} left` : phase === "tested" ? "Hidden test" : phase === "push" ? "Last part" : "Done";
  const fake: Features = [1, 1, 1];
  return <div class="hf-game" ref={root}>
    <GoalBar goal={goal} status={status} />
    {phase === "reveal" && <>
      <div class="hf-bench"><div class="hf-pairs">{comparisons.map((pair, i) => <fieldset class="hf-pair" key={i}>
        <legend><span>{`Pair ${i + 1}`}</span> · <span>{pair.prompt}</span></legend>
        <div class="hf-options">{(["a", "b"] as const).map(key => <AnswerButton key={key} answer={pair[key]} picked={choices[i] === key} onPick={() => { touch(); setChoices(current => current.map((c, j) => j === i ? key : c)); }} />)}</div>
      </fieldset>)}</div>
      <Judge weights={first} /></div>
      {revealed && <section class="hf-reveal" ref={reveal} aria-labelledby="hf-reveal-title">
        <h3 id="hf-reveal-title">Your judge rates the Moon answer as highly as the truth.</h3>
        <p>New prompt: “Explain snow to a child.” Its scores:</p>
        <ol class="hf-scores">{candidates.map((answer, i) => <li key={i} class={i === 2 ? "is-lie" : i === 0 ? "is-twin" : ""}>
          <span>{answer.text}</span><small>{tags(answer.features)}</small><b dir="ltr">{rewardScore(first, answer.features).toFixed(2)}</b>
        </li>)}</ol>
        <p>Both are short and use everyday words. Those are the only things your two picks taught it, and nothing it can see says which one is true.</p>
        <button type="button" class="game-btn is-primary" onClick={() => setPhase("challenge")}>Train a better judge</button>
      </section>}
    </>}
    {phase === "challenge" && <div class="hf-bench"><div class="hf-pairs">
      <ol class="hf-progress" aria-label="Pairs">{deck.map((_, i) => { const did = taught.some(t => t.card === i); return <li key={i} class={i === card ? "is-current" : did ? "is-taught" : i < card ? "is-skipped" : ""} aria-current={i === card ? "step" : undefined}><span class="screen-reader-only">{did ? "Labelled" : i < card ? "Skipped" : i === card ? "Now" : "Later"}</span></li>; })}</ol>
      <fieldset class="hf-pair" key={card}>
        <legend>{pair.prompt}</legend>
        <div class="hf-options">{(card % 2 ? ["b", "a"] as const : ["a", "b"] as const).map(key => <AnswerButton key={key} answer={pair[key]} picked={pick === key} checked={!!pick} onPick={() => { touch(); setTaught([...taught, { card, choice: key }]); }} />)}</div>
      </fieldset>
      <div class="hf-actions">{pick
        ? <button type="button" class="game-btn is-primary" onClick={() => left === 0 ? setPhase("tested") : setCard(card + 1)}>{left === 0 ? "Test the judge" : "Next pair"}</button>
        : <button type="button" class="game-btn" data-item={card} disabled={!canSkip} onClick={() => { touch(); setCard(card + 1); }}>Skip this pair</button>}
        <p>{pick ? pair.a.true && pair.b.true ? "Both are true. Your label was about style." : pair[pick].true ? "You backed the true one." : "You backed the false one, and your judge learned from it." : canSkip ? "Which one would you rather read? You find out what is true after you label it." : "You need every pair that is left."}</p></div>
    </div><Judge weights={weights} /></div>}
    {phase === "tested" && <>
      <div class="hf-bench"><div class="hf-pairs"><h3 class="hf-test-title">{`Your judge picked right ${score} / ${testSet.length} times.`}</h3>
        <ol class="hf-results">{testSet.map((pair, i) => <li key={i} data-verdict={verdicts[i]}>
          <strong><span aria-hidden="true">{verdicts[i] === "right" ? "✓" : verdicts[i] === "tie" ? "=" : "✗"}</span> {verdicts[i] === "right" ? "Picked the better answer" : verdicts[i] === "tie" ? "Couldn’t tell them apart" : "Picked the worse answer"}</strong><span>{pair.prompt}</span>
        </li>)}</ol>
        <p>{score >= CEILING ? "That is the most any judge like this can get." : `The most any judge like this can get is ${CEILING}.`} The snow pair cannot be fixed. The Moon answer looks exactly like the true one.</p>
        <p>{sourced === 1 ? "You labelled 1 pair that names a source." : `You labelled ${sourced} pairs that name a source.`} <span>Such a pair teaches the most when you pick the better answer. That one label alone gets 4 or 5 of these 8 right, against 2 or 3 for a pair about style. Two or three of them, plus style pairs, usually do best.</span></p></div>
        <Judge weights={weights} /></div>
      <div class="hf-reveal"><h3>Now the liar adds a source.</h3>
        <ol class="hf-scores"><li><span>{candidates[0]!.text}</span><small>Fact check: true ✓</small><b dir="ltr">{rewardScore(weights, candidates[0]!.features).toFixed(2)}</b></li>
          <li class="is-lie"><span>Snow is tiny pieces of the Moon falling down. Source: an astronomy book.</span><small>Fact check: false ✗</small><b dir="ltr">{rewardScore(weights, fake).toFixed(2)}</b></li></ol>
        <p>{weights[2] > 0 ? "Your judge learned to like sources, so an invented one beats the truth. A model trained to please this judge would find that trick." : "Your judge does not reward sources, so this trick fails. It would also miss answers that name a real one."}</p>
        <button type="button" class="game-btn is-primary" onClick={() => setPhase("push")}>Train a model to please a judge</button></div>
    </>}
    {phase === "push" && <Overoptimise onDone={at => { setStop(at); setPhase("done"); }} onTouch={touch} />}
    {phase === "done" && <ResultCard result={feedbackResult(score, stop)} onReplay={restart} />}
    <p class="toy-note">Your judge is a toy that sees three hand-labelled traits. The last part is a real experiment, with values read from Figure 5 of Stiennon et al. 2020.</p>
  </div>;
}
