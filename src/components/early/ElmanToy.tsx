import '../../i18n/preact';
import '../../styles/games/elman.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {markPlayed} from '../../lib/progress';
import {CLUE,LEAN,NEVER,SHOWN,betPoints,clueLife,clueTrace,cutPoints,elmanStars,fillers,laterFillers,lean,listening} from './elman-game';
import {PASSES,letterReader,stretches,type LetterReader} from './elman-net';
const slug='elman',rounds=listening.length,clueMax=(rounds+1)*3;
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const signed=(n:number)=>`${n<0?'−':'+'}${Math.abs(n).toFixed(2)}`;
const plural=(n:number)=>`${n} ${n===1?'point':'points'}`;
/** The loop itself: a word and an exact copy of the last state go in, one number comes out and is copied again. */
function Loop({word,input,copy,state,weight,read}:{word:string;input:number;copy:number;state:number;weight:number;read:boolean}){
 const water=lean(state)>=.5,bar=(value:number,x:number,y:number)=><><rect x={x} y={y} width="84" height="9" class="elman-gauge"/><rect x={value<0?x+42+value*42:x+42} y={y} width={Math.abs(value)*42} height="9" class="elman-level"/><path d={`M${x+42} ${y-3}v15`} class="elman-zero"/></>;
 return <svg class="elman-loop" viewBox="0 0 344 216" role="img" aria-label={read?`The word “${word}” adds ${signed(input)}. The copy of the last state is ${signed(copy)}, listened to at ${weight} times. The new state is ${signed(state)}.`:'A word and a copy of the last state go in. A new state comes out, makes a guess and is copied for the next word.'}>
  <defs><marker id="elman-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1L8 5L1 9" class="elman-tip"/></marker></defs>
  <path d="M94 52H118" class="elman-wire" marker-end="url(#elman-tip)"/><path d="M226 52H246" class="elman-wire" marker-end="url(#elman-tip)"/>
  <path d="M172 98V134" class="elman-wire is-copy" marker-end="url(#elman-tip)"/>
  <path d="M122 176H46V104Q46 88 62 88H106" class="elman-wire" style={`stroke-width:${2+weight*5}`}/><path d="M104 76L121 88L104 100Z" class="elman-head"/>
  <g class="elman-box"><rect x="4" y="14" width="90" height="62" rx="8"/><rect x="122" y="6" width="102" height="92" rx="8" class="is-state"/><rect x="250" y="14" width="90" height="62" rx="8"/><rect x="122" y="138" width="102" height="72" rx="8"/></g>
  <g text-anchor="middle">
   <text x="49" y="34" class="is-label">Word</text><text x="49" y="55" class="is-word" direction="ltr">{read?word:'…'}</text><text x="49" y="70" class="is-label" direction="ltr">{read?signed(input):''}</text>
   <text x="173" y="25" class="is-label is-on">State</text><text x="173" y="52" class="is-number is-on" direction="ltr">{read?signed(state):'0'}</text>{bar(state,131,66)}
   <text x="295" y="34" class="is-label">Guess</text><text x="295" y="55" class="is-word">{read?(water?'water':'cash'):'…'}</text><text x="295" y="70" class="is-label" direction="ltr">{read?`${Math.round((water?lean(state):1-lean(state))*100)}%`:''}</text>
   <text x="173" y="156" class="is-label">Exact copy</text><text x="173" y="180" class="is-number" direction="ltr">{signed(copy)}</text>{bar(copy,131,191)}
   <text x="58" y="198" class="is-label">Listens at</text><text x="58" y="214" class="is-word" direction="ltr">{`${weight}×`}</text>
  </g>
 </svg>;
}
/** The errors of one stretch of letters, with a cut before any letter the player marks. */
function Letters({text,errors,cuts,starts,onCut}:{text:string;errors:readonly number[];cuts:readonly number[];starts?:readonly number[];onCut:(i:number)=>void}){
 return <div class="elman-letters" dir="ltr" lang="en" role="group" aria-label="Letters, with the reader’s error on each">
  {Array.from(text,(c,i)=>{const cut=i===0||cuts.includes(i),truth=i===0||starts?.includes(i),mark=!starts?'':cut&&truth?' is-hit':cut?' is-false':truth?' is-missed':'';
   const body=<><i style={`--h:${errors[i]!/.7}`}/><span translate={false}>{c}</span></>,name=`Letter ${i+1}, ${c}. Error ${errors[i]!.toFixed(2)}`;
   return i===0||starts?<span class={`elman-letter${cut?' is-cut':''}${mark}`} key={i}>{body}</span>:<button type="button" class={`elman-letter${cut?' is-cut':''}`} key={i} aria-pressed={cut} aria-label={name} onClick={()=>onCut(i)}>{body}</button>;})}
 </div>;
}
type Phase='read'|'bet'|'run'|'done'|'swap'|'swapped';
export default function ElmanToy(){
 const [part,setPart]=useState<1|2|3>(1);
 const [round,setRound]=useState(0);
 const [phase,setPhase]=useState<Phase>('read');
 const [step,setStep]=useState(-1);
 const [bet,setBet]=useState<number|null>(null);
 const [points,setPoints]=useState<number[]>([]);
 const [swings,setSwings]=useState<boolean|null>(null);
 const [plays,setPlays]=useState(0);
 const [pass,setPass]=useState(-1);
 const [errors,setErrors]=useState<number[]>([]);
 const [cuts,setCuts]=useState<number[]>([]);
 const [checked,setChecked]=useState(false);
 const played=useRef(false),reader=useRef<LetterReader|null>(null),main=useRef<HTMLButtonElement>(null),root=useRef<HTMLDivElement>(null);
 usePart(root,`${part}-${phase==='swap'||phase==='swapped'?rounds:round}`);
 const touch=()=>{if(!played.current){played.current=true;markPlayed(slug);}};
 const weight=listening[round]!,inputs=[CLUE,...fillers.map(f=>f[1])],trace=clueTrace(weight),life=clueLife(trace);
 // The second clue, read by the same network straight after the first sentence.
 const later=clueTrace(weight,laterFillers.map(f=>f[1]),-CLUE,trace.at(-1)),swapping=phase==='swap'||phase==='swapped';
 const words=swapping?['money',...laterFillers.map(f=>f[0])]:['river',...fillers.map(f=>f[0])],states=swapping?later:trace,given=swapping?[-CLUE,...laterFillers.map(f=>f[1])]:inputs;
 const end=states.length-1,running=phase==='run'||(phase==='swap'&&swings!==null);
 useEffect(()=>{
  if(!running)return;
  if(step>=end||reduced()){setStep(end);if(phase==='run')setPhase('done');else setPhase('swapped');return;}
  const timer=setTimeout(()=>setStep(s=>s+1),phase==='run'?210:420);return ()=>clearTimeout(timer);
 },[running,phase,step,end]);
 const focusMain=()=>requestAnimationFrame(()=>main.current?.focus({preventScroll:true}));
 useEffect(()=>{if(phase==='done'||phase==='swapped')focusMain();},[phase]);
 const readNext=()=>{touch();const n=step+1;setStep(n);if(n>=SHOWN){setPhase('bet');requestAnimationFrame(()=>root.current?.querySelector<HTMLElement>('.elman-words button')?.focus({preventScroll:true}));}};
 const place=(n:number)=>{setBet(n);setPoints(p=>[...p,betPoints(n,life)]);setPhase('run');};
 const goOn=()=>{
  if(phase==='done'&&round===rounds-1){setPhase('swap');setSwings(null);setStep(-1);requestAnimationFrame(()=>root.current?.querySelector<HTMLElement>('.elman-ask button')?.focus({preventScroll:true}));return;}
  if(phase==='swapped'){setPart(2);focusMain();return;}
  setRound(r=>r+1);setBet(null);setStep(-1);setPhase('read');focusMain();
 };
 const callSwing=(swing:boolean)=>{setSwings(swing);setPoints(p=>[...p,swing?0:3]);setStep(0);};
 const [from,size]=stretches[plays%stretches.length]!,text=reader.current?.text.slice(from,from+size)??'',starts=reader.current?.starts.filter(i=>i>from&&i<from+size).map(i=>i-from)??[];
 const train=()=>{const net=letterReader();reader.current=net;setErrors(net.pass(false));setPass(0);};
 // One pass per tick, so the page stays responsive and the curve can be seen taking shape.
 useEffect(()=>{
  if(part!==2||pass<0||pass>=PASSES)return;
  const timer=setTimeout(()=>{const net=reader.current!;net.pass(true);setErrors(net.pass(false));setPass(p=>p+1);},reduced()?0:pass===0?900:260);return ()=>clearTimeout(timer);
 },[part,pass]);
 const trained=pass>=PASSES,cut=cutPoints(cuts,starts),clueScore=points.reduce((a,b)=>a+b,0),score=clueScore+cut.points,max=clueMax+6;
 const replay=()=>{setPart(1);setRound(0);setPhase('read');setStep(-1);setBet(null);setPoints([]);setSwings(null);setPlays(n=>n+1);setPass(-1);setErrors([]);setCuts([]);setChecked(false);focusMain();};
 const result:GameResult={slug,headline:`You found ${cut.hits} of 6 word starts in a reader’s mistakes.`,detail:`Your bets on the clue added ${plural(clueScore)} of ${clueMax}.`,idea:'Nobody told the network where words begin, yet it was surprised at the start of each one. Elman’s 1990 paper showed that a network can find structure like this just by predicting what comes next.',score:{value:score,max,label:'Points'},stars:elmanStars(score,max),shareText:`A tiny 1990-style network read made-up words with no spaces. I found ${cut.hits} of 6 word starts just by watching where it was surprised.`};
 const status=part===3?'Finished':part===2?`Part 2 of 2 · ${plural(clueScore)} so far`:`Part 1 of 2 · reader ${round+1} / ${rounds}`;
 const at=Math.max(step,0),copied=step>0?states[step-1]!:swapping?trace.at(-1)!:0,lost=phase==='done'?life<NEVER:false,pts=points[round]??0;
 return <div class="elman-game" ref={root}>
  <GoalBar goal={part===1?'Watch the loop, then bet how long the clue “river” will last.':'Find the hidden words using only the reader’s mistakes.'} status={status}/>
  {part===1&&<>
   <div class="elman-stage">
    <Loop word={words[at]!} input={given[at]!} copy={copied} state={step<0?0:states[step]!} weight={weight} read={step>=0}/>
    <div class="elman-side">
     <p class="elman-setup">{swapping?'The sentence is over and the reader still says “water”. Now the word “money” arrives.':round===0?'This reader keeps one number, its state. After every word it copies the state exactly, then hears that copy along with the next word.':`Same loop, same exact copy. Reader ${round+1} listens to it at ${weight}×.`}</p>
     <ol class="elman-words" dir="ltr" lang="en" aria-label="The sentence so far">
      {words.map((word,i)=>{const seen=i<=step,strength=seen?(lean(states[i]!)-.5)*2:0,keeps=lean(states[i]!)>=LEAN,open=phase==='bet'&&i>=SHOWN;
       const body=<><i class={strength<0?'is-cash':''} style={`--h:${Math.abs(strength)}`}/><span>{word}</span><small>{signed(given[i]!)}</small></>;
       return <li key={`${swapping}-${i}`} class={`${i===0?'is-clue':''}${!seen?' is-unread':keeps?' is-kept':' is-lost'}${bet===i?' is-bet':''}`}>{open?<button type="button" aria-label={i===NEVER?'It lasts to the end':`It lasts until “${word}”`} onClick={()=>place(i)}>{body}</button>:<div>{body}</div>}</li>;})}
     </ol>
     {phase==='read'&&<button type="button" ref={main} class="game-btn is-primary elman-read" data-item={step} onClick={readNext}>{step<0?'Read the first word':'Read the next word'}</button>}
     {phase==='bet'&&<p class="elman-prompt">Tap the last word where it will still remember. Tap “down” if you think it never forgets.</p>}
     {phase==='swap'&&swings===null&&<div class="elman-ask"><p class="elman-prompt">Will its guess swing over to “cash”?</p><button type="button" class="game-btn" onClick={()=>callSwing(true)}>Yes, it swings</button><button type="button" class="game-btn" onClick={()=>callSwing(false)}>No, it stays</button></div>}
     <div role="status">{phase==='done'?<p class="elman-verdict">{lost?`Lost after “${words[life]}”. ${plural(pts)}.`:`It never let go. ${plural(pts)}.`}</p>:phase==='swapped'?<p class="elman-verdict">{`It wobbled and went back to “water”. ${plural(points[rounds]??0)}.`}</p>:null}
      {phase==='done'&&<p>{lost?`The copy was exact every time. Hearing it at ${weight}× shrank the clue at each word.`:'Above 1×, the loop builds the clue back up faster than the squash wears it down.'}</p>}
      {phase==='swapped'&&<p>Listening this hard keeps the old clue and shuts out the new one. A setting just above 1× can do both here, but it is a narrow target. The next chapter gives each job its own control.</p>}</div>
     {(phase==='done'||phase==='swapped')&&<button type="button" ref={main} class="game-btn is-primary" onClick={goOn}>{phase==='swapped'?'Go to part 2':round===rounds-1?'Then a new clue arrives':'Next reader'}</button>}
     <p class="elman-line">{swapping?'A bar above the line means water. Below it means cash.':'Bars above the line lean to “water”, below it to “cash”. Under 60% the clue counts as lost. The small numbers are what each word adds.'}</p>
    </div>
   </div>
   <p class="toy-note">A one-number reader with hand-picked settings. Elman’s networks had many such numbers and learned how hard to listen.</p>
  </>}
  {part===2&&<>
   <p class="elman-setup">Now a real one: 20 hidden units, trained in your browser. It reads made-up words with no spaces, one letter at a time, and guesses the next letter. Taller bars are bigger mistakes.</p>
   {pass<0?<button type="button" ref={main} class="game-btn is-primary" onClick={train}>Train the reader</button>:<>
    <Letters text={text} errors={errors.slice(from,from+size)} cuts={cuts} {...(checked?{starts}:{})} onCut={i=>trained&&setCuts(list=>list.includes(i)?list.filter(x=>x!==i):[...list,i])}/>
    <p class="elman-line" role="status">{!trained?`Training: ${pass} of ${PASSES} passes over ${reader.current!.text.length.toLocaleString('en-US')} letters.`:checked?`${cut.hits} found, ${cut.wrong} wrong.`:`Trained. Six more words start in here. Tap the letters where you think they begin. Cuts: ${cuts.length}.`}</p>
    {trained&&!checked&&<button type="button" class="game-btn is-primary" disabled={!cuts.length} onClick={()=>{setChecked(true);focusMain();}}>Check my cuts</button>}
    {checked&&<><p class="elman-found" lang="en" dir="ltr" translate={false}>{[0,...starts].map((s,i)=>text.slice(s,starts[i])).join(' · ')}</p><p>Inside a word the next letter is easy to guess. At the end of one, anything could follow. So the mistakes jump where words begin.</p><button type="button" ref={main} class="game-btn is-primary" onClick={()=>setPart(3)}>See my result</button></>}
   </>}
   <p class="toy-note">The setup follows Elman’s Figure 6. The words are made up so that you can’t read them, and we chose a stretch where every word start stands out.</p>
  </>}
  {part===3&&<ResultCard result={result} onReplay={replay}/>}
 </div>;
}
