import '../i18n/preact';
import '../styles/games/neural-language-model.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { usePart } from './game/usePart';
import GoalBar from './game/GoalBar';
import ResultCard, { type GameResult } from './game/ResultCard';
import { markPlayed } from '../lib/progress';
import { apart, drift, driftRounds, landing, nexts, startModel, type Named, type Next, type Point } from './word-drift';

export type Word = 'cat' | 'dog' | 'horse' | 'bike' | 'car';
export type Vector = [number, number, number];
export type Lesson = { word: Word; next: 'sat' | 'stopped' };
export type Predictor = { weights: Vector; bias: number; steps: number };

export const words: Word[] = ['cat', 'dog', 'horse', 'bike', 'car'];
// Hand-placed vectors standing in for learned ones. We named the three numbers; a trained network's have no names.
export const features = ['furry', 'you ride it', 'has wheels'] as const;
export const vectors: Record<Word, Vector> = { cat: [1, 0, 0], dog: [.9, .1, 0], horse: [.6, .7, 0], bike: [0, .7, .6], car: [0, 0, 1] };
export const lessons: Lesson[] = [{ word: 'cat', next: 'sat' }, { word: 'car', next: 'stopped' }, { word: 'horse', next: 'sat' }, { word: 'bike', next: 'stopped' }];
/** What each lesson shows once the words have moved. */
const takeaways = [
  'Nobody taught dog anything. It moved because its numbers are close to cat’s.',
  'Only bike has wheels like car, so only bike followed it.',
  'Horse is furry and you ride it, so its lesson reached cat, dog and bike.',
  'You ride a bike and it has wheels, so its lesson reached horse and car.',
];
export const learningRate = 1.5;
/** Every word also gets this constant input, so the paper's bias b is learned like any other weight. */
export const sharedInput = .35;
/** A "big jump" changes a word's chance of "sat" by at least this many percentage points. */
export const jumpThreshold = 5;
export const maxScore = lessons.length * (words.length - 1);

export const freshPredictor = (): Predictor => ({ weights: [0, 0, 0], bias: 0, steps: 0 });
export function satChance(model: Predictor, word: Word) {
  const v = vectors[word], w = model.weights;
  return 1 / (1 + Math.exp(-(model.bias + w[0] * v[0] + w[1] * v[1] + w[2] * v[2])));
}
/** One cross-entropy gradient step on the shared predictor for "the <word> <next>". */
export function teach(model: Predictor, lesson: Lesson): Predictor {
  const v = vectors[lesson.word];
  const push = learningRate * (satChance(model, lesson.word) - (lesson.next === 'sat' ? 1 : 0));
  return { weights: v.map((x, i) => model.weights[i]! - push * x) as Vector, bias: model.bias - push * sharedInput * sharedInput, steps: model.steps + 1 };
}
/** Percentage-point change in every word's chance of "sat" caused by one lesson. */
export function shiftsAfter(model: Predictor, lesson: Lesson): Record<Word, number> {
  const after = teach(model, lesson);
  return Object.fromEntries(words.map(word => [word, (satChance(after, word) - satChance(model, word)) * 100])) as Record<Word, number>;
}
export function jumpers(model: Predictor, lesson: Lesson): Word[] {
  const shifts = shiftsAfter(model, lesson);
  return words.filter(word => word !== lesson.word && Math.abs(shifts[word]) >= jumpThreshold);
}
export type Calls = Partial<Record<Word, boolean>>;
/** One point for every other word called correctly. A word without a call scores nothing. */
export function scoreCalls(model: Predictor, lesson: Lesson, calls: Calls) {
  const jumped = jumpers(model, lesson);
  return words.filter(word => word !== lesson.word && calls[word] === jumped.includes(word)).length;
}
/** Calling at random gets about 8 of 16, so stars start at 12: one run in 26 gets there by luck. */
export function neuralStars(score: number, neighbours: boolean): 0 | 1 | 2 | 3 {
  return score >= 15 && neighbours ? 3 : score >= 15 || (score >= 13 && neighbours) ? 2 : score >= 12 ? 1 : 0;
}
/** Why one word moved or did not: the trait it shares most with the word in the lesson, if it shares any. */
export function reasonFor(lesson: Lesson, word: Word, jumped: boolean): string {
  const shared = vectors[lesson.word].map((x, i) => x * vectors[word][i]!), most = Math.max(...shared), trait = features[shared.indexOf(most)]!;
  return jumped ? `It shares “${trait}” with ${lesson.word}.`
    : most > 0 ? `It has only a little “${trait}” in common with ${lesson.word}.`
    : `It shares no traits with ${lesson.word}.`;
}

const percent = (p: number) => `${Math.round(p * 100)}%`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The four numbers every word shares. Bars to the right push towards "sat", bars to the left towards "stopped". */
function Shared({ model, lit }: { model: Predictor; lit?: Vector }) {
  return <div class="nlm-shared"><p>The one predictor every word shares</p>
    <ul>{[...features, 'every word'].map((name, i) => {
      const value = i < 3 ? model.weights[i]! : model.bias, used = !lit || i === 3 || lit[i]! > 0;
      return <li key={name} class={used ? '' : 'is-idle'}><span>{name}</span><span class="nlm-push" style={`--w:${Math.min(Math.abs(value) / 1.4, 1) * 50}%`}><i class={value < 0 ? 'is-minus' : ''} /></span></li>;
    })}</ul>
    <div class="nlm-ends" aria-hidden="true"><span>← stopped</span><span>sat →</span></div></div>;
}
const MX = (x: number) => 170 + x * 78, MY = (y: number) => 112 - y * 56;
function WordMap({ path, at }: { path: Record<Named, Point>[]; at: number }) {
  const now = path[at]!, start = path[0]!;
  return <svg class="nlm-map" viewBox="0 0 340 230" role="img" aria-label={`Word map. Dog is ${apart(now.dog, now.cat).toFixed(1)} from cat and ${apart(now.dog, now.car).toFixed(1)} from car.`}>
    <path d={`M${MX(now.dog[0])} ${MY(now.dog[1])}L${MX(now.cat[0])} ${MY(now.cat[1])}M${MX(now.dog[0])} ${MY(now.dog[1])}L${MX(now.car[0])} ${MY(now.car[1])}`} class="nlm-gap" />
    {(['car', 'cat', 'dog'] as const).map(word => {
      const [x, y] = now[word], trail = path.slice(0, at + 1).map((p, i) => `${i ? 'L' : 'M'}${MX(p[word][0]).toFixed(1)} ${MY(p[word][1]).toFixed(1)}`).join('');
      // Each word has its label on its own side, so they stay readable when two words land together.
      return <g key={word} class={`is-${word}`}><path d={trail} class="nlm-trail" /><circle cx={MX(start[word][0])} cy={MY(start[word][1])} r="4" class="nlm-start" /><circle cx={MX(x)} cy={MY(y)} r="9" class="nlm-dot" /><text x={MX(x) - (word === 'car' ? 15 : 0)} y={MY(y) + (word === 'dog' ? 27 : word === 'car' ? 5 : -15)} text-anchor={word === 'car' ? 'end' : 'middle'} direction="ltr">{word}</text></g>;
    })}
  </svg>;
}

export default function NeuralLanguageToy() {
  const [model, setModel] = useState(freshPredictor);
  const [round, setRound] = useState(0);
  const [calls, setCalls] = useState<Calls>({});
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [part, setPart] = useState<'call' | 'drift' | 'done'>('call');
  const [company, setCompany] = useState<Next[]>([]);
  const [path, setPath] = useState<Record<Named, Point>[]>(() => [startModel().places]);
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<ReturnType<typeof landing> | null>(null);
  const root = useRef<HTMLDivElement>(null), played = useRef(false), main = useRef<HTMLButtonElement>(null);
  usePart(root, part === 'call' ? round : part);
  const touch = () => { if (!played.current) { played.current = true; markPlayed('neural-language-model'); } };
  const lesson = lessons[Math.min(round, lessons.length - 1)]!;
  const shifts = shiftsAfter(model, lesson), jumped = jumpers(model, lesson);
  const shown = revealed ? teach(model, lesson) : model;
  const roundScore = scoreCalls(model, lesson, calls);
  const last = round === lessons.length - 1, open = words.filter(word => word !== lesson.word && calls[word] === undefined).length;

  const reveal = () => { touch(); setScore(s => s + roundScore); setRevealed(true); };
  const next = () => {
    if (last) { setPart('drift'); return; }
    setModel(m => teach(m, lesson)); setRound(r => r + 1); setCalls({}); setRevealed(false);
  };
  const call = (word: Word, jump: boolean) => { touch(); setCalls(now => ({ ...now, [word]: jump })); };

  const training = path.length > 1 && at < path.length - 1, landed = path.length > 1 && !training;
  useEffect(() => {
    if (!training) return;
    if (reduced()) { setAt(path.length - 1); return; }
    const timer = setTimeout(() => setAt(n => Math.min(n + 2, path.length - 1)), 40);
    return () => clearTimeout(timer);
  }, [training, at, path]);
  useEffect(() => { if (landed) main.current?.focus({ preventScroll: true }); }, [landed]);
  const pickNext = (word: Next) => setCompany(list => list.includes(word) ? list.filter(w => w !== word) : [...list, word].slice(-2));
  const train = () => {
    const models = drift(company);
    setPath(models.map(m => m.places)); setAt(0);
    // Only the first try counts. After that the round is there to explore.
    setFirst(was => was ?? landing(models.at(-1)!));
  };
  const reset = () => { setPath([startModel().places]); setAt(0); setCompany([]); };
  const replay = () => { setModel(freshPredictor()); setRound(0); setCalls({}); setRevealed(false); setScore(0); setPart('call'); setFirst(null); reset(); };

  const neighbours = first === 'cat', ended = landing({ ...startModel(), places: path[at]! });
  const result: GameResult = {
    slug: 'neural-language-model',
    headline: neighbours ? `${score} of ${maxScore} calls right, and dog moved in next to cat.` : `${score} of ${maxScore} calls right. Dog missed cat on the first try.`,
    detail: score >= 12
      ? 'You followed the shared traits.'
      : 'The clue was the traits: words that share them move together.',
    idea: 'Bengio’s network worked out its own numbers for each word while it learned to guess the next one, so a lesson about one word reached the words used like it.',
    score: { value: score, max: maxScore, label: 'Calls' },
    stars: neuralStars(score, neighbours),
    shareText: neighbours ? 'I moved “dog” next to “cat” without ever telling the network they are alike. Can you work out how?' : `I called ${score} of ${maxScore} ways a lesson about one word spills over to others. Teach “cat”, and what happens to “dog”?`,
  };

  return <div class="nlm-game" ref={root}>
    <GoalBar goal={part === 'drift' ? 'Give dog two sentences that will move it next to cat.' : 'Guess which words will move when the network learns about one of them.'} status={part === 'done' ? 'Finished' : part === 'drift' ? 'Last round' : `Lesson ${round + 1} / ${lessons.length}`} score={{ value: score, max: maxScore, label: 'Calls' }} />
    {part === 'done' && <ResultCard result={result} onReplay={replay} />}
    {part === 'call' && <>
      <div class="nlm-top">
        <div>
          <div class="nlm-lesson"><p><span>Teach:</span> <strong dir="ltr" lang="en">the {lesson.word} {lesson.next}</strong></p></div>
          <p class="nlm-question">{`How far will this move each word’s chance of “sat”? A big jump is ${jumpThreshold} points or more.`}</p>
        </div>
      </div>
      <div class="nlm-words" role="group" aria-label="Words">
        {words.map(word => {
          const taught = word === lesson.word, jump = calls[word], didJump = jumped.includes(word), right = jump === didJump;
          return <div class={`nlm-card ${taught ? 'is-taught' : revealed ? (right ? 'is-right' : 'is-wrong') : ''}`} key={word} role="group" aria-label={word}>
            <span class="nlm-word" dir="ltr" lang="en">{word}</span>
            <span class="nlm-chance"><span>sat</span> <b dir="ltr">{percent(satChance(shown, word))}</b></span>
            <span class="nlm-features">{features.map((name, i) => <span key={name}><span>{name}</span><i aria-hidden="true" style={`--v:${vectors[word][i]}`} /></span>)}</span>
            {taught ? <span class="nlm-tag">{revealed ? `${signed(shifts[word])} pts` : 'Being taught'}</span> : revealed
              ? <><span class="nlm-tag">{`${signed(shifts[word])} pts`}</span><span class="nlm-why"><span>{right ? (jump ? 'You said big jump. Right.' : 'You said small shift. Right.') : jump ? 'You said big jump, but it barely moved.' : 'You said small shift, but it jumped.'}</span> <span>{reasonFor(lesson, word, didJump)}</span></span></>
              : <span class="nlm-calls">{([[true, 'Big jump'], [false, 'Small shift']] as const).map(([value, label]) => <button type="button" key={label} aria-pressed={jump === value} onClick={() => call(word, value)}>{label}</button>)}</span>}
          </div>;
        })}
      </div>
      <p class="nlm-feedback" aria-live="polite">{revealed ? <><span>{`${roundScore} of ${words.length - 1} calls right.`}</span> <span>{takeaways[round]!}</span></> : open ? <span class="nlm-left">{open === 1 ? 'One word still needs a call.' : `${open} words still need a call.`}</span> : ''}</p>
      <div class="nlm-actions">
        {revealed
          ? <button type="button" class="game-btn is-primary" onClick={next}>{last ? 'Last round' : 'Next lesson'}</button>
          : <button type="button" class="game-btn is-primary" disabled={open > 0} onClick={reveal}>Teach it</button>}
      </div>
      <Shared model={shown} {...(revealed ? { lit: vectors[lesson.word] } : {})} />
      {revealed && round === 0 && <p class="nlm-small">Words with no traits in common still move a little, because every word also uses the last number.</p>}
      <p class="toy-note">A toy: we placed these five vectors by hand and named their numbers. A trained network finds its own, and they come without names.</p>
    </>}
    {part === 'drift' && <>
      <p class="nlm-intro">So far we placed the words. The real network has to find the places itself, and dog has started out near car. Choose what the network will read about dog. Then it learns to guess the next word, and nothing else.</p>
      <div class="nlm-drift">
        <WordMap path={path} at={at} />
        <div class="nlm-reading">
          <p>It reads, over and over:</p>
          <ul lang="en" dir="ltr"><li>the cat sat · the cat slept</li><li>the car stopped · the car rusted</li><li class="is-dog">{company.length ? company.map(n => `the dog ${n}`).join(' · ') : 'the dog …'}</li></ul>
          <div class="nlm-nexts" role="group" aria-label="What the dog did. Pick two.">{nexts.map(n => <button type="button" class="game-btn" key={n} lang="en" dir="ltr" aria-pressed={company.includes(n)} disabled={path.length > 1} onClick={() => pickNext(n)}>{n}</button>)}</div>
          <p class="nlm-feedback" role="status">{training ? `Learning: ${at} of ${driftRounds} steps` : landed ? (ended === 'cat' ? 'Dog moved in next to cat. Nobody said they were alike. They were just used the same way.' : ended === 'car' ? 'Dog settled beside car, because the network saw them do the same things.' : 'Dog got stuck between the two, sharing one habit with each.') : 'Pick two.'}</p>
          <div class="nlm-actions">{landed
            ? <><button type="button" ref={main} class="game-btn is-primary" onClick={() => setPart('done')}>See my result</button><button type="button" class="game-btn" onClick={reset}>Try other sentences</button></>
            : <button type="button" class="game-btn is-primary" disabled={company.length < 2 || training} onClick={train}>Let it learn</button>}</div>
        </div>
      </div>
      <p class="toy-note">Real gradient steps on six sentences, run in your browser. We chose the starting places. The paper used 30 to 100 numbers per word, not two.</p>
    </>}
  </div>;
}
