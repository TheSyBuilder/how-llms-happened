import '../i18n/preact';
import '../styles/games/now.css';
import { useRef, useState } from 'preact/hooks';
import GoalBar from './game/GoalBar';
import { usePart } from './game/usePart';
import ResultCard, { type GameResult } from './game/ResultCard';
import PaperBars from './PaperBars';
import { markPlayed } from '../lib/progress';
import { answer, CAPACITY, memoryDetail, memoryStars, noteUnits, published, QUESTIONS, rounds, store, type Bits, type Reply } from './now-memory';

const allKept = (round: number) => rounds[round]!.messages.map(() => true);
const intro = [
  'It will be asked to book dinner. The bar holds two notes. Drop the rest.',
  'A friend is looking after the flat and will ask about it. A model works through text in layers, one after another, and each layer keeps its own copy of every note.',
  'A longer chat, and sharing is not enough now. Computers store numbers in bits, and fewer bits make a number rougher. Use fewer bits, or drop some notes.',
];
const guesses = ['10,000 tokens', '100,000 tokens', '1.1 million tokens'];
const Look = ({ look, bits }: { look: number[]; bits: Bits }) => <svg class="now-look" viewBox="0 0 64 20" aria-hidden="true">{store(look, bits).map((v, i) => <rect key={i} x={i * 8 + 1} y={19 - (v + 1) * 8.5} width="6" height={(v + 1) * 8.5 + 1} />)}</svg>;

export default function NowToy() {
  const [round, setRound] = useState(0);
  const [kept, setKept] = useState(() => allKept(0));
  const [shared, setShared] = useState(false);
  const [bits, setBits] = useState<Bits>(8);
  const [replies, setReplies] = useState<Reply[] | null>(null);
  const [score, setScore] = useState(0);
  const [guess, setGuess] = useState<string | null>(null);
  const [last, setLast] = useState(false);
  const [piece, setPiece] = useState<string | null>(null);
  const [lost, setLost] = useState({ dropped: 0, blurred: 0 });
  const played = useRef(false), root = useRef<HTMLDivElement>(null);
  const touch = () => { if (!played.current) { played.current = true; markPlayed('now'); } };
  const playing = round < rounds.length, current = rounds[Math.min(round, rounds.length - 1)]!;
  usePart(root, playing ? round : last ? 'last' : 'real');
  const each = noteUnits(shared, bits), count = kept.filter(Boolean).length, used = count * each, fits = used <= CAPACITY, span = Math.max(used, CAPACITY);
  const toggle = (i: number) => { if (replies) return; touch(); setKept(now => now.map((k, j) => j === i ? !k : k)); };
  const ask = () => { const got = answer(current, kept, bits); setReplies(got); setScore(score + got.filter(r => r.right).length);
    setLost({ dropped: lost.dropped + got.filter(r => r.why === 'dropped').length, blurred: lost.blurred + got.filter(r => r.why === 'blurred').length }); };
  const next = () => { const to = round + 1; setRound(to); setReplies(null); setShared(to >= 2); setBits(8); if (to < rounds.length) setKept(allKept(to)); };
  const replay = () => { setRound(0); setKept(allKept(0)); setShared(false); setBits(8); setReplies(null); setScore(0); setGuess(null); setLast(false); setPiece(null); setLost({ dropped: 0, blurred: 0 }); };
  const result: GameResult = {
    slug: 'now', stars: memoryStars(score), score: { value: score, max: QUESTIONS, label: 'Answers' },
    headline: `I fitted the chat in the memory bar and answered ${score} of ${QUESTIONS} questions.`,
    detail: memoryDetail(lost.dropped, lost.blurred),
    idea: 'What changed: in under three years, one gigabyte went from holding about 2,600 tokens to about 1.1 million. Sharing notes and storing them in 4 bits made the last step, about four times. The job is the same as in 1913: read what came before, and guess the next piece.',
    shareText: `I fitted a long chat into a tiny memory and answered ${score} of ${QUESTIONS} questions about it.`,
  };
  const reply = (r: Reply) => r.why === 'right' ? 'Found the right note.' : r.why === 'dropped' ? 'You dropped the note this needed.' : 'At this size, two notes look the same. It took the wrong one.';
  return <div class="now-game" ref={root}>
    <GoalBar goal={playing ? 'Fit the chat in memory, then answer from what is left.' : last ? 'Finish the last word.' : 'Guess how far the real notes have shrunk.'} status={playing ? `Round ${round + 1} / ${rounds.length}` : piece ? 'Done' : last ? 'One last guess' : 'The real numbers'} score={{ value: score, max: QUESTIONS, label: 'Answers' }} />
    {playing && <>
      <p class="now-say">{intro[round]}</p>
      <div class="now-memory">
        <p class="now-count"><span>Memory used</span> <b class={fits ? '' : 'is-over'} dir="ltr">{`${used} / ${CAPACITY}`}</b> <span>{fits ? 'It fits.' : 'Too big.'}</span></p>
        <div class="now-bar" aria-hidden="true"><i class="now-room" style={{ inlineSize: `${CAPACITY / span * 100}%` }} />{kept.map((k, i) => k && <span key={i} class={(kept.slice(0, i).filter(Boolean).length + 1) * each > CAPACITY ? 'is-out' : ''} style={{ inlineSize: `${each / span * 100}%` }}>{shared ? null : <><i /><i /><i /></>}</span>)}</div>
      </div>
      {round === 1 && <div class="now-switch" role="group" aria-label="Copies of each note">{[false, true].map(s => <button type="button" key={String(s)} class="game-btn" aria-pressed={shared === s} disabled={!!replies} onClick={() => { touch(); setShared(s); }}>{s ? 'Layers share one copy' : 'One copy in each layer'}</button>)}</div>}
      {round === 1 && <p class="now-hint now-cost">{shared ? 'One copy now serves all four layers, so no layer can keep notes its own way. A real model has to be trained to work like this.' : 'Four layers, so four copies of every note.'}</p>}
      {round === 2 && <div class="now-switch" role="group" aria-label="Bits for each number">{([8, 4, 2] as Bits[]).map(b => <button type="button" key={b} class="game-btn" aria-pressed={bits === b} disabled={!!replies} onClick={() => { touch(); setBits(b); }}>{`${b} bits`}</button>)}</div>}
      {!replies ? <button type="button" class="game-btn is-primary now-ask" disabled={!fits || count === 0} onClick={() => { touch(); ask(); }}>Ask the questions</button>
        : <div class="now-replies" aria-live="polite"><ul>{replies.map((r, i) => <li key={i} class={r.right ? 'is-right' : 'is-wrong'}><strong>{r.question}</strong><span>{r.found === null ? 'No note left to look at.' : `“${current.messages[r.found]!.text}”`}</span><em>{reply(r)}</em></li>)}</ul>
          <button type="button" class="game-btn is-primary" onClick={next}>{round + 1 < rounds.length ? 'Next round' : 'See the real numbers'}</button></div>}
      <p class="now-hint" id="now-notes">{replies ? 'What the model kept' : 'The chat. The small bars are the numbers the model stores for each message.'}</p>
      <ul class="now-notes" aria-labelledby="now-notes">{current.messages.map((message, i) => <li key={`${round}-${i}`}><button type="button" aria-pressed={kept[i]} aria-disabled={!!replies} onClick={() => toggle(i)}><span>{message.text}</span>{kept[i] ? <Look look={message.look} bits={bits} /> : <small>Dropped</small>}</button></li>)}</ul>
    </>}
    {!playing && !last && <>
      <div class="now-real"><p class="now-say">In November 2023, one gigabyte held DeepSeek-V1’s notes on about 2,600 tokens. How many tokens fit for V4.1-Flash, in September 2026?</p>
        <div class="game-choices" role="group" aria-label="Your guess">{guesses.map((g, i) => <button type="button" key={g} disabled={!!guess} class={guess ? i === 2 ? 'is-right' : g === guess ? 'is-wrong' : '' : ''} onClick={() => setGuess(g)}>{g}</button>)}</div></div>
      {guess && <>
        <p class="now-say">{guess === guesses[2] ? 'Yes. About 1.1 million.' : 'More than that. About 1.1 million.'}</p>
        <PaperBars title="Notes kept for each token read, in bytes" max={published[0]!.bytes} rows={published.map((p, i) => ({ label: `${p.model}, ${p.when}`, value: p.bytes, text: p.bytes.toLocaleString('en-US'), strong: i === 3 }))} note="DeepSeek-V4.1-Flash report, Figure 1(b). This counts the main store of notes, which the report calls the global cache. The latest step came from sharing notes between layers and storing them in 4 bits. On this scale its bar is too thin to see." />
        <button type="button" class="game-btn is-primary now-ask" onClick={() => setLast(true)}>One last guess</button>
      </>}
    </>}
    {last && <>
        <div class="now-last"><p class="now-say">One last guess. This timeline began in 1913. Finish the word.</p>
          <p class="now-word">It began with a guess about the next let<b>{piece ?? '…'}</b></p>
          {!piece ? <div class="game-choices" role="group" aria-label="Next piece">{['tuce', 'ter', 'down'].map(p => <button type="button" key={p} onClick={() => setPiece(p)}>{p}</button>)}</div>
            : <p>{piece === 'ter' ? 'You read what came before and picked the likely next piece. Markov’s counts did that with letters in 1913. This machine does it with tokens, one after another.' : 'It fits the letters, and the sentence makes it unlikely. Weighing that is the whole job. Markov’s counts did it with letters in 1913. This machine does it with tokens.'}</p>}</div>
      {piece && <ResultCard result={result} onReplay={replay} />}
    </>}
    <p class="toy-note">The chat, the bar and the numbers in each note are invented. The rounding and the matching run here. A real model is trained to share its notes; you can’t just switch it on.</p>
  </div>;
}
