import '../i18n/preact';
import '../styles/games/drop-recurrence.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import GoalBar from './game/GoalBar';
import ResultCard, { type GameResult } from './game/ResultCard';
import { markPlayed } from '../lib/progress';
import { usePart } from './game/usePart';
import { bets as questions, budget, buildPoints, buildWorks, designs, maxLayers, maxPoints, size, spread, unheard, wiresIn, wiresOf, wiringStars, words, type Bet, type Layer, type Wiring } from './recurrence/wiring';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const column = (i: number) => ((i + .5) / size) * 100;
const count = (n: number) => n.toLocaleString('en-US');

/** Sixteen words across, one band of wires per layer. `step` layers (or hops of the chain) have run. */
function Board({ layers, chain, step, active, missing, onPick }: { layers: Layer[]; chain?: boolean; step: number; active?: number; missing?: number[]; onPick?: (distance: number) => void }) {
  const lit = spread(layers);
  const dots = (row: boolean[]) => <div class="wire-row">{row.map((on, i) => <i key={i} class={on ? 'is-lit' : ''} />)}</div>;
  return <div class="wire-board" dir="ltr" aria-hidden="true">
    <div class="wire-row wire-words" lang="en">{words.map((word, i) => <span key={i} class={missing?.includes(i) ? 'is-missing' : ''} translate={false}>{word}</span>)}</div>
    {chain
      ? <><svg class="wire-band is-chain" viewBox="0 0 100 40" preserveAspectRatio="none">{words.slice(1).map((_, i) => <path key={i} class={i < step ? 'carries' : ''} d={`M${column(i)} 40Q${column(i + .5)} 4 ${column(i + 1)} 40`} />)}</svg>{dots(words.map((_, i) => i <= step))}</>
      : <>{dots(words.map((_, i) => i === 0))}
        {layers.map((layer, at) => <div key={at} class={`wire-layer ${active === at ? 'is-active' : ''}`}>
          <svg class="wire-band" viewBox="0 0 100 60" preserveAspectRatio="none" onClick={event => {
            if (!onPick || active !== at) return;
            const box = event.currentTarget.getBoundingClientRect(), from = Math.floor(((event.clientX - box.left) / box.width) * size);
            if (from >= 0 && from < size - 1) onPick(size - 1 - from);
          }}>
            {words.map((_, i) => step > at && lit[at]![i] && <path key={`own${i}`} class="keeps" d={`M${column(i)} 0V60`} />)}
            {layer.flatMap(distance => words.slice(distance).map((_, from) => {
              const to = from + distance, carries = step > at && lit[at]![from];
              return <path key={`${distance}-${from}`} class={carries ? 'carries' : active === at && to === size - 1 ? 'is-pattern' : ''} d={`M${column(from)} 0L${column(to)} 60`} />;
            }))}
          </svg>
          {dots(step > at ? lit[at + 1]! : words.map(() => false))}
        </div>)}</>}
  </div>;
}

/** The numbers behind the last answer, one bar each. */
function Bars({ bars, rows }: Pick<Bet, 'bars' | 'rows'>) {
  const most = Math.max(...rows.map(([, value]) => value));
  return <figure class="wire-bars"><figcaption>{bars}</figcaption>
    <ul>{rows.map(([name, value]) => <li key={name}><span>{name}</span><i aria-hidden="true" style={`--v:${value / most}`} /><b dir="ltr">{count(value)}</b></li>)}</ul></figure>;
}

type Stage = 'build' | 'compare' | 'bet';
export default function RecurrenceToy() {
  const [stage, setStage] = useState<Stage>('build');
  const [layers, setLayers] = useState<Layer[]>([[1]]);
  const [active, setActive] = useState(0);
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [tries, setTries] = useState(0);
  const [helped, setHelped] = useState(false);
  const [view, setView] = useState<'yours' | Wiring>('yours');
  const [bets, setBets] = useState<number[]>([]);
  const [asking, setAsking] = useState(true);
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null), played = useRef(false), heading = useRef<HTMLParagraphElement>(null);
  const touch = () => { if (!played.current) { played.current = true; markPlayed('drop-recurrence'); } };
  const design = view === 'yours' ? undefined : designs.find(item => item.id === view)!;
  const shownLayers = design ? design.layers : layers, chain = view === 'chain', steps = design ? design.steps : layers.length;
  const arrived = !running && step >= steps, works = buildWorks(layers), used = wiresOf(layers), over = used > budget;
  const missing = unheard(layers), built = stage !== 'build' ? (helped ? 0 : buildPoints(layers.length)) : 0;
  const won = bets.filter((bet, i) => bet === questions[i]!.answer).length, points = built + won;

  useEffect(() => {
    if (!running) return undefined;
    if (step >= steps || reduced()) { setStep(steps); setRunning(false); return undefined; }
    const timer = setTimeout(() => setStep(value => value + 1), step === 0 ? 150 : chain ? 130 : 520);
    return () => clearTimeout(timer);
  }, [running, step, steps, chain]);
  usePart(root, stage === 'bet' ? asking ? bets.length : bets.length - 1 : stage);
  useEffect(() => { if (!asking) heading.current?.focus({ preventScroll: true }); }, [asking]);

  const edit = (next: Layer[], at = active) => { touch(); setLayers(next); setActive(Math.max(0, Math.min(at, next.length - 1))); setStep(0); setRunning(false); };
  const toggle = (distance: number) => edit(layers.map((layer, i) => i !== active ? layer : layer.includes(distance) ? layer.filter(item => item !== distance) : [...layer, distance].sort((a, b) => a - b)));
  const play = () => { touch(); setStep(0); setRunning(true); if (stage === 'build' && !works) setTries(n => n + 1); };
  const look = (next: 'yours' | Wiring) => { setView(next); setStep(0); setRunning(true); };
  const go = (next: Stage) => { setRunning(false); setStage(next); };
  const bet = (choice: number) => { setBets(list => [...list, choice]); setAsking(false); };
  const replay = () => { setStage('build'); setLayers([[1]]); setActive(0); setStep(0); setRunning(false); setTries(0); setHelped(false); setView('yours'); setBets([]); setAsking(true); setDone(false); };

  const at = Math.min(bets.length - (asking ? 0 : 1), questions.length - 1), question = questions[at]!, last = bets.length === questions.length, right = bets[at] === question.answer;
  const result: GameResult = {
    slug: 'drop-recurrence',
    headline: `You won ${won} of ${questions.length} bets.`,
    detail: helped
      ? 'You had help with the wiring: 4 layers that double their reach do what takes a chain 15 steps.'
      : `Your wiring needed ${layers.length} steps where a chain needs 15.`,
    idea: 'ConvS2S did that to translation. In training, no word waits for the one before it. It also translated about nine times faster than Google’s recurrent translator, on different hardware, and scored higher.',
    score: { value: points, max: maxPoints, label: 'Points' },
    stars: wiringStars(points),
    shareText: helped ? `I won ${won} of ${questions.length} bets on translating without a queue.` : `I wired 16 words together in ${layers.length} steps, where a chain needs 15. Can you beat that?`,
  };
  const status = done ? 'Finished' : stage === 'build' ? `Wires ${used} / ${budget} · ${layers.length === 1 ? '1 step' : `${layers.length} steps`}` : stage === 'compare' ? 'Three real designs' : `Bet ${Math.min(bets.length + (asking ? 1 : 0), questions.length)} / ${questions.length}`;

  return <div class="wire-game" ref={root}>
    <GoalBar goal="Wire 16 words so the last one hears them all in the fewest steps. Then place four bets." status={status} score={{ value: points, max: maxPoints, label: 'Points' }} />
    {done ? <ResultCard result={result} onReplay={replay} /> : <>
      {stage !== 'bet' && <>
        <p class="wire-say" ref={heading} tabIndex={-1} aria-live="polite">{stage === 'compare'
          ? (view === 'yours' ? 'Your wiring. Now see how the real ones did it.' : view === 'chain' ? 'Each word waits for the one before it: 15 steps.' : view === 'conv' ? 'A convolution reads a few nearby words at a time. Here each layer looks twice as far back: 4 steps.' : 'Every word reads every earlier word at once: 1 step.')
          : over ? used - budget === 1 ? '1 wire over. Take some out.' : `${used - budget} wires over. Take some out.`
          : step === 0 || running ? 'How far back should every word look? All 16 copy the same pattern.'
          : works ? `Every word got through in ${layers.length} steps with ${used} wires.`
          : `“${words[15]}” never heard from ${missing.length} of the 15 words before it.`}</p>
        <Board layers={shownLayers} chain={chain} step={step} {...(stage === 'build' ? { active, onPick: toggle } : {})} {...(stage === 'build' && arrived && step > 0 ? { missing } : {})} />
        <p class="wire-key"><i class="is-lit" /> <span>{`has the signal from “${words[0]}”`}</span></p>
      </>}
      {stage === 'build' && <>
        <div class="wire-tabs" role="group" aria-label="Layer to wire">
          {layers.map((layer, i) => <button type="button" key={i} class="game-btn" aria-pressed={active === i} onClick={() => setActive(i)}>{wiresIn(layer) === 1 ? `Layer ${i + 1}: 1 wire` : `Layer ${i + 1}: ${wiresIn(layer)} wires`}</button>)}
          {layers.length < maxLayers && <button type="button" class="game-btn" onClick={() => edit([...layers, []], layers.length)}>+ Add a layer</button>}
          {layers.length > 1 && <button type="button" class="game-btn" onClick={() => edit(layers.filter((_, i) => i !== active))}>{`Remove layer ${active + 1}`}</button>}
        </div>
        <fieldset class="wire-distances"><legend>{`In layer ${active + 1}, every word reads the word this many places back`}</legend>
          <div>{words.slice(1).map((_, i) => <button type="button" key={i} aria-pressed={layers[active]!.includes(i + 1)} onClick={() => toggle(i + 1)}>{i + 1}</button>)}</div>
        </fieldset>
        <div class="wire-actions">
          <button type="button" class={`game-btn ${works && arrived && step > 0 ? '' : 'is-primary'}`} disabled={over} aria-disabled={running} onClick={() => { if (!running) play(); }}>Play the signal</button>
          {works && arrived && step > 0 && <button type="button" class="game-btn is-primary" onClick={() => { go('compare'); look('chain'); }}>See the real designs</button>}
          {tries >= 3 && !works && <button type="button" class="game-btn" onClick={() => { setHelped(true); edit([[1], [2], [4], [8]], 0); }}>Show me one way</button>}
        </div>
        {works && arrived && step > 0 && layers.length > 2 && !helped && <p class="wire-hint">It can be done in fewer steps. Keep going, or move on.</p>}
      </>}
      {stage === 'compare' && <>
        <div class="wire-tabs" role="group" aria-label="Design to watch">{(['yours', 'chain', 'conv', 'attention'] as const).map(id => {
          const item = designs.find(entry => entry.id === id), s = item?.steps ?? layers.length;
          return <button type="button" key={id} class="game-btn wire-design" aria-pressed={view === id} onClick={() => look(id)}><b>{item?.name ?? 'Yours'}</b> <small>{`${s === 1 ? '1 step' : `${s} steps`} · ${item?.wires ?? used} wires`}</small></button>;
        })}</div>
        <div class="wire-actions"><button type="button" class="game-btn is-primary" onClick={() => go('bet')}>Stretch the sentence</button></div>
      </>}
      {stage === 'bet' && <>
        <p class="wire-say">{question.ask}</p>
        {asking ? <div class="game-choices" role="group" aria-label={question.ask}>{question.options.map((option, i) => <button type="button" key={option} onClick={() => bet(i)}>{option}</button>)}</div> : <>
          <p class="wire-verdict" ref={heading} tabIndex={-1}><span aria-hidden="true">{right ? '✓' : '✗'}</span> <span>{right ? `You said “${question.options[bets[at]!]}”. Right.` : `You said “${question.options[bets[at]!]}”. It is “${question.options[question.answer]}”.`}</span></p>
          <p class="wire-why">{question.why}</p>
          <Bars bars={question.bars} rows={question.rows} />
          <div class="wire-actions"><button type="button" class="game-btn is-primary" onClick={() => { if (last) setDone(true); else setAsking(true); }}>{last ? 'See my score' : 'Next bet'}</button></div>
        </>}
      </>}
      <p class="toy-note">{stage === 'bet' ? 'Steps and multiplications are counted, not measured, with 512 numbers per word. The seconds are from Table 3 of the ConvS2S paper.' : 'The board draws only wires that look back. A network that reads a whole sentence also has wires that look ahead.'}</p>
    </>}
  </div>;
}
