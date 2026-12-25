import '../i18n/preact';
import '../styles/games/rnn-language-model.css';
import { useRef, useState } from 'preact/hooks';
import GoalBar from './game/GoalBar';
import ResultCard, { type GameResult } from './game/ResultCard';
import { usePart } from './game/usePart';
import { markPlayed } from '../lib/progress';

type State = [number, number];
/** One dog barks, two dogs bark. The noun is the clue, and every other word is neutral to this reader. */
export type Clue = 'dog' | 'dogs';
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export function readWord(previous: State, word: string): State {
  const cue = word === 'dogs' ? 2 : word === 'dog' ? -2 : 0;
  return [sigmoid(1.6 * (2 * previous[0] - 1) + cue), sigmoid(1.6 * (2 * previous[1] - 1) - cue)];
}
/** Chance of "bark" over "barks"; a fixed window restarts the same reader on the last `window` words. */
export function barkChance(words: string[], window?: number) {
  const visible = window === undefined ? words : words.slice(-window);
  const state = visible.reduce<State>(readWord, [.5, .5]);
  // Two-word softmax: scores are +3d for "bark" and -3d for "barks".
  return sigmoid(6 * (state[0] - state[1]));
}
export const answerFor = (clue: Clue) => clue === 'dogs' ? 'bark' : 'barks';
export type Target = { clue: Clue; window: number; need: number };
export const targets: Target[] = [
  { clue: 'dogs', window: 2, need: .7 },
  { clue: 'dog', window: 4, need: .7 },
  { clue: 'dogs', window: 5, need: .75 },
];
/** Each phrase can go in once, so hitting an exact length takes some fitting. */
export const phrases = ['outside', 'next door', 'over there', 'by the gate', 'with muddy paws', 'that we met yesterday'];
export const maxWords = 10;
/** The window "can't tell" when it sits within five points of a coin flip. */
export const windowUnsure = .55;
export const sentenceOf = (clue: Clue, chosen: readonly string[]) => ['the', clue, ...chosen.flatMap(phrase => phrase.split(' '))];
export function judge(sentence: string[], target: Target) {
  const toward = (p: number) => target.clue === 'dogs' ? p : 1 - p;
  const rnn = toward(barkChance(sentence));
  const window = toward(barkChance(sentence, target.window));
  return { rnn, window, beaten: rnn >= target.need && window < windowUnsure };
}
/** Fewest added words that beat a target: just enough to push the noun past the window's edge. */
export const par = (target: Target) => target.window;
export const parTotal = targets.reduce((sum, target) => sum + par(target), 0);
/** Strokes = words added in each winning sentence plus one for every read that failed. */
export function rnnStars(strokes: number): 0 | 1 | 2 | 3 {
  return strokes <= parTotal ? 3 : strokes <= parTotal + 2 ? 2 : strokes <= parTotal + 6 ? 1 : 0;
}

const percent = (p: number) => `${Math.round(p * 100)}%`;

export default function RnnLanguageToy() {
  const [level, setLevel] = useState(0);
  const [chosen, setChosen] = useState<string[]>([]);
  const [strokes, setStrokes] = useState(0);
  const [verdict, setVerdict] = useState<ReturnType<typeof judge> | null>(null);
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null), played = useRef(false);
  usePart(root, level);
  const touch = () => { if (!played.current) { played.current = true; markPlayed('rnn-language-model'); } };
  const target = targets[level]!;
  const sentence = sentenceOf(target.clue, chosen), added = sentence.length - 2;
  const answer = answerFor(target.clue);
  const solved = verdict?.beaten === true;

  const add = (phrase: string) => { touch(); setChosen(list => [...list, phrase]); setVerdict(null); };
  const remove = (phrase: string) => { setChosen(list => list.filter(p => p !== phrase)); setVerdict(null); };
  const read = () => {
    touch();
    const result = judge(sentence, target);
    setVerdict(result);
    setStrokes(s => s + (result.beaten ? added : 1));
  };
  const next = () => {
    if (level === targets.length - 1) { setDone(true); return; }
    setLevel(l => l + 1); setChosen([]); setVerdict(null);
  };
  const replay = () => { setLevel(0); setChosen([]); setStrokes(0); setVerdict(null); setDone(false); };

  const result: GameResult = {
    slug: 'rnn-language-model',
    headline: strokes <= parTotal ? `You beat the window in ${strokes} words. That’s par.` : `You beat the window in ${strokes} strokes. Par is ${parTotal}.`,
    detail: strokes <= parTotal ? 'You added just enough words to push the noun out of the window.' : 'Fewer words would have done it. The noun only has to be just outside the window.',
    idea: 'Only the reader with a running memory still knew how many dogs there were. Mikolov’s 2010 network carried a memory like this, and together with counting models it made fewer mistakes in speech recognition.',
    score: { value: strokes, label: 'Strokes' },
    stars: rnnStars(strokes),
    shareText: `“The dogs that we met yesterday … bark or barks?” I made a fixed-window reader lose count in ${strokes} strokes. Par is ${parTotal}.`,
  };
  const feedback = !verdict ? '' : verdict.beaten
    ? `Beaten with ${added} words. The window can’t see the noun, so it’s guessing. The running memory says “${answer}” at ${percent(verdict.rnn)}.`
    : verdict.window >= windowUnsure
      ? `The window can still see “${target.clue}”. Add a word or two. +1 stroke.`
      : `Too long. The running memory faded to ${percent(verdict.rnn)}, and it needs ${percent(target.need)}. +1 stroke.`;
  // Consecutive words of one phrase share a button, so the whole phrase comes out at once.
  let index = 2;

  return <div class="rnn-game" ref={root}>
    <GoalBar goal="Hide the noun from the window with as few words as you can. The running memory must still know it." status={done ? 'Finished' : `Target ${level + 1} / ${targets.length} · par ${par(target)}`} score={{ value: strokes, label: 'Strokes' }} />
    {done ? <>
      <figure class="rnn-paper">
        <h3>The same contest in 2010</h3>
        <div class="game-meter"><span class="game-meter-label"><span>Counting model, more than 1.3 billion words</span><b>24.1%</b></span><span class="game-meter-track"><span class="game-meter-fill" style="--value:.241" /></span></div>
        <div class="game-meter"><span class="game-meter-label"><span>One recurrent network, 5.4 million words</span><b>24.2%</b></span><span class="game-meter-track"><span class="game-meter-fill" style="--value:.242" /></span></div>
        <figcaption>Share of words a speech recogniser got wrong on NIST’s 2005 test, from Table 4 of the paper. Lower is better. The network tied with far less text to learn from, though its text was closer to the test.</figcaption>
      </figure>
      <ResultCard result={result} onReplay={replay} />
    </> : <>
      <p class="rnn-target">{`Bark or barks? This window reads only the last ${target.window} words. Make it lose track of the ${target.clue}.`}</p>
      <div class="rnn-sentence" dir="ltr" lang="en" role="group" aria-label="Your sentence">
        {(['the', target.clue] as const).map((word, i) => <span class={`rnn-slot is-locked ${i >= sentence.length - target.window ? 'in-window' : ''} ${i === 1 ? 'is-clue' : ''}`} key={word}>{word}</span>)}
        {chosen.map(phrase => <button type="button" class="rnn-phrase" key={phrase} disabled={solved} aria-label={`Remove ${phrase}`} onClick={() => remove(phrase)}>
          {phrase.split(' ').map(word => { const inside = index++ >= sentence.length - target.window; return <span class={`rnn-slot ${inside ? 'in-window' : ''}`} key={word}>{word}</span>; })}
        </button>)}
        <span class="rnn-next" aria-hidden="true">bark(s)?</span>
      </div>
      <p class="rnn-legend"><span class="rnn-key" aria-hidden="true" />{chosen.length ? `What the window sees. Words added: ${added}. Tap a phrase to take it out.` : 'What the window sees.'}</p>
      <p class="rnn-feedback" aria-live="polite">{feedback}</p>
      {verdict && <div class="rnn-readout" aria-hidden="true">
        <div class={`game-meter ${verdict.window < windowUnsure ? 'is-good' : 'is-bad'}`}><span class="game-meter-label"><span>{`Window of ${target.window} says “${answer}”`}</span><b>{percent(verdict.window)}</b></span><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${verdict.window}`} /></span></div>
        <div class={`game-meter ${verdict.rnn >= target.need ? 'is-good' : 'is-bad'}`}><span class="game-meter-label"><span>{`Running memory says “${answer}”`}</span><b>{percent(verdict.rnn)}</b></span><span class="game-meter-track"><span class="game-meter-fill" style={`--value:${verdict.rnn}`} /></span></div>
      </div>}
      {!solved && <div class="rnn-tiles" role="group" aria-label="Phrases" dir="ltr" lang="en">
        {phrases.map(phrase => <button type="button" class="game-btn" key={phrase} disabled={solved || chosen.includes(phrase) || sentence.length + phrase.split(' ').length > maxWords + 2} onClick={() => add(phrase)}>{phrase}</button>)}
      </div>}
      <div class="rnn-actions">
        {solved
          ? <button type="button" class="game-btn is-primary" onClick={next}>{level === targets.length - 1 ? 'See my score' : 'Next target'}</button>
          : <>
            <button type="button" class="game-btn is-primary" onClick={read}>Read it to both models</button>
            <button type="button" class="game-btn" disabled={!chosen.length} onClick={() => { setChosen([]); setVerdict(null); }}>Clear</button>
          </>}
      </div>
      <p class="toy-note">A toy: two memory units we set by hand, not Mikolov’s trained network. The window is the same reader, started fresh on the last few words.</p>
    </>}
  </div>;
}
