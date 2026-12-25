import '../../i18n/preact';
import '../../styles/games/next-letter.css';
import {useLayoutEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {ownsGameKey} from '../game/useGameActive';
import {markPlayed} from '../../lib/progress';
import {COIN_HIGH,COIN_LOW,ROUNDS,contexts,keyPress,letterStars,patternRun,predictNext,readingOf,tallyPairs,type Press} from './letter-game';
type Move={press:Press;guess:Press};
const slug='next-letter';
const flip=():Press=>crypto.getRandomValues(new Uint8Array(1))[0]!&1?'A':'B';
const add=(list:Move[],press:Press):Move[]=>[...list,{press,guess:predictNext(list.map(m=>m.press)).guess}];
const caught=(list:Move[])=>list.filter(m=>m.press===m.guess).length;
const pattern=patternRun.reduce(add,[] as Move[]),patternHits=caught(pattern);
const Tiles=({moves,name}:{moves:Move[];name:string})=><ol class="markov-tiles" dir="ltr" aria-label={name}>
 {Array.from({length:ROUNDS},(_,i)=>{const m=moves[i];return <li key={i} class={m?(m.press===m.guess?'is-caught':'is-escaped'):''} aria-hidden="true">{m?.press??''}</li>;})}
</ol>;
export default function LetterToy(){
 const [{moves,coin},setRun]=useState<{moves:Move[];coin:Move[]}>({moves:[],coin:[]});
 const root=useRef<HTMLDivElement>(null),firstKey=useRef<HTMLButtonElement>(null),played=useRef(false);
 const history=moves.map(m=>m.press),done=moves.length>=ROUNDS,hits=caught(moves),coinHits=caught(coin);
 const press=(p:Press)=>{
  if(!played.current){played.current=true;markPlayed(slug);}
  // The guess is computed from earlier presses only, before this press is recorded. The coin plays its own counter.
  const flipped=flip();
  setRun(run=>run.moves.length>=ROUNDS?run:{moves:add(run.moves,p),coin:add(run.coin,flipped)});
 };
 // A layout effect, so the keys work as soon as the buttons do. A plain effect waits for the next paint and loses presses made before it.
 useLayoutEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   if(e.metaKey||e.ctrlKey||e.altKey||!ownsGameKey(root.current,e))return;
   const target=e.target as HTMLElement|null;
   if(target?.closest('input,textarea,select,[contenteditable]'))return;
   const active=document.activeElement;
   if(active&&active!==document.body&&!root.current?.contains(active))return;
   const p=keyPress(e.key,e.code);if(!p||!root.current?.querySelector('.markov-keys'))return;
   e.preventDefault();press(p);
  };
  window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
 },[]);
 const replay=()=>{setRun({moves:[],coin:[]});requestAnimationFrame(()=>firstKey.current?.focus());};
 const last=moves.at(-1),tally=tallyPairs(history),wasCaught=last&&last.press===last.guess;
 const nextContext=history.length>=2&&!done?history.slice(-2).join(''):'',known=nextContext?tally[nextContext]!:[0,0];
 const reading=readingOf(hits);
 const result:GameResult={slug,
  headline:reading==='read'?`It read you: caught ${hits} of ${ROUNDS} times.`:reading==='chance'?`Caught ${hits} of ${ROUNDS} times. So is a coin.`:`Caught only ${hits} of ${ROUNDS} times.`,
  idea:'It counts what follows each pair. Markov counted a poem this way in 1913 and showed that what comes next depends on what came before.',
  detail:reading==='read'?'Only about 2 fair coins in 100 get caught more than 20 times. Your presses had a pattern, and counting what follows each pair found it.':reading==='chance'?`Most fair coins get caught ${COIN_LOW} to ${COIN_HIGH} times, so it found no pattern in yours. Press A, A, B over and over and it catches you ${patternHits} times in ${ROUNDS}.`:'Only about 2 fair coins in 100 get caught fewer than 10 times. You may have been reading its table and doing the opposite, which is a pattern too.',
  score:{value:hits,max:ROUNDS,label:'Caught'},stars:letterStars(hits),
  shareText:reading==='read'?`I tried to be random. A counter built on a 1913 idea caught me ${hits} times out of ${ROUNDS}, more than chance explains.`:hits===1?`I tried to be random. A counter built on a 1913 idea caught me only once in ${ROUNDS} tries. A coin gets about 15.`:`I tried to be random. A counter built on a 1913 idea caught me ${hits} times out of ${ROUNDS}. A coin gets about 15.`};
 const status=done?`Finished · caught ${hits} of ${ROUNDS}`:last?`Press ${moves.length} of ${ROUNDS} · caught ${hits}`:'Press A or B to start.';
 return <div class="markov-game" ref={root}>
  <GoalBar goal={`Press A or B ${ROUNDS} times. Be as hard to guess as a coin: caught ${COIN_HIGH} times or fewer.`} status={status}/>
  {done?<>
   <figure class="markov-scale" aria-label={`Times caught out of ${ROUNDS}. You: ${hits}. The coin beside you: ${coinHits}. Most fair coins: ${COIN_LOW} to ${COIN_HIGH}.`}>
    <div aria-hidden="true" dir="ltr">
     <p class="markov-mark" style={`--at:${hits/ROUNDS}`}><b>{`You ${hits}`}</b></p>
     <div class="markov-axis"><i/><span>{COIN_LOW}</span><span>{COIN_HIGH}</span></div>
     <p class="markov-mark is-coin" style={`--at:${coinHits/ROUNDS}`}><b>{`Coin ${coinHits}`}</b></p>
    </div>
    <figcaption>{`The band is where about 96 of 100 fair coins land. Past ${COIN_HIGH}, luck stops being a good excuse.`}</figcaption>
   </figure>
   <ResultCard result={result} onReplay={replay}/>
  </>:<div class="markov-board">
   <div class="markov-counts">
    <p class="markov-counts-title">What you did after each pair</p>
    <ul dir="ltr">{contexts.map(c=>{const [a,b]=tally[c]!;return <li key={c} class={c===nextContext?'is-next':''}><span class="markov-pair">{`After ${c}`}</span><span class="markov-split"><span style={`flex-grow:${a+.6}`}>{`A ×${a}`}</span><span style={`flex-grow:${b+.6}`}>{`B ×${b}`}</span></span></li>;})}</ul>
    <p class="markov-next">{nextContext&&known[0]!==known[1]?`Its next guess is sealed, using what followed ${nextContext}.`:history.length?'A tie or no record yet, so it backs off to a shorter clue.':'No clues yet, so it starts with a default guess.'}</p>
   </div>
   <div class="markov-side">
    <div class={`markov-reveal${last?(wasCaught?' is-caught':' is-escaped'):''}`} key={moves.length}>
     {last?<><strong>{wasCaught?'Caught':'Escaped'}</strong><span>{`You pressed ${last.press} · It guessed ${last.guess}`}</span></>:<><strong>Ready</strong><span>Its guess is sealed before every press.</span></>}
    </div>
    <div class="markov-keys" dir="ltr" role="group" aria-label="Your choice">
     <button type="button" ref={firstKey} class="markov-key" onClick={()=>press('A')} aria-keyshortcuts="A ArrowLeft">A</button>
     <button type="button" class="markov-key" onClick={()=>press('B')} aria-keyshortcuts="B ArrowRight">B</button>
    </div>
    <p class="markov-hint">Keys: A or ←, B or →</p>
   </div>
  </div>}
  <div class="markov-runs">
   <p><span>You</span><b>{`${hits} caught`}</b></p><Tiles moves={moves} name={`Your presses: ${moves.length} of ${ROUNDS}`}/>
   <p><span>A real coin, flipped each time you press</span><b>{`${coinHits} caught`}</b></p><Tiles moves={coin} name={`Coin flips: ${coin.length} of ${ROUNDS}`}/>
   {done&&reading!=='read'&&<><p><span>The same counter, reading A, A, B over and over</span><b>{`${patternHits} caught`}</b></p><Tiles moves={pattern} name="Presses with a pattern: A, A, B repeated"/></>}
  </div>
  <p class="toy-note">The counter uses these four tallies, and shorter counts when they tie. Markov made the same kind of count by hand.</p>
 </div>;
}
