import '../../i18n/preact';
import '../../styles/games/lstm.css';
import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {ownsGameKey,useGameActive} from '../game/useGameActive';
import {markPlayed} from '../../lib/progress';
import {shortcutLetter} from './letter-game';
import {PAPER_HOLD,READ_WINDOW_MS,expectedCode,longestHold,makeStream,vaultFault,vaultLevels,vaultStars,vaultStep,type Beat,type Gates,type Logged} from './vault-game';
const slug='lstm',levels=vaultLevels.length;
type Phase='ready'|'running'|'bell'|'result'|'finished';
const clock=(ms:number)=>`0:${String(Math.max(0,Math.ceil(ms/1000))).padStart(2,'0')}`;
export default function GateToy(){
 const [level,setLevel]=useState(0);
 const [phase,setPhase]=useState<Phase>('ready');
 const [stream,setStream]=useState<Beat[]>([]);
 const [beat,setBeat]=useState(0);
 const [cell,setCell]=useState(0);
 const [gates,setGates]=useState<Gates>({keep:true,write:false});
 const [log,setLog]=useState<Logged[]>([]);
 const [outcomes,setOutcomes]=useState<{ok:boolean;read:number|null;code:number}[]>([]);
 const [retries,setRetries]=useState(0);
 const [now,setNow]=useState(0);
 const gatesRef=useRef(gates),cellRef=useRef(0),startedAt=useRef(0),played=useRef(false),root=useRef<HTMLDivElement>(null),mainButton=useRef<HTMLButtonElement>(null),readButton=useRef<HTMLButtonElement>(null);
 gatesRef.current=gates;cellRef.current=cell;
 const active=useGameActive(root);
 usePart(root,level);
 const spec=vaultLevels[Math.min(level,levels-1)]!;
 const focusMain=()=>requestAnimationFrame(()=>mainButton.current?.focus({preventScroll:true}));
 const start=()=>{
  if(!played.current){played.current=true;markPlayed(slug);}
  setStream(makeStream(spec.pattern));setBeat(0);setCell(0);setGates({keep:true,write:false});setLog([]);
  startedAt.current=Date.now();setNow(Date.now());setPhase('running');
 };
 const finishLevel=(read:number|null)=>{const code=expectedCode(stream);setOutcomes(o=>[...o,{ok:read===code,read,code}]);setPhase('result');focusMain();};
 // A pause moves the current beat's start forward by its length, so the beat resumes with the time it had left.
 useEffect(()=>{
  if(active||(phase!=='running'&&phase!=='bell'))return;
  const pausedAt=Date.now();
  return ()=>{startedAt.current+=Date.now()-pausedAt;setNow(Date.now());};
 },[active,phase]);
 // Each beat commits the gates as they stand when the beat ends.
 useEffect(()=>{
  if(phase!=='running'||!active)return;
  const timer=setTimeout(()=>{
   const b=stream[beat]!,before=cellRef.current,after=vaultStep(before,b,gatesRef.current);
   setCell(after);setLog(l=>[...l,{beat:b,gates:{...gatesRef.current},before,after}]);
   startedAt.current=Date.now();
   if(beat+1>=stream.length){setPhase('bell');requestAnimationFrame(()=>readButton.current?.focus());}else setBeat(beat+1);
  },Math.max(0,spec.beatMs-(Date.now()-startedAt.current)));
  return ()=>clearTimeout(timer);
 },[phase,beat,stream,active]);
 useEffect(()=>{
  if(phase!=='bell'||!active)return;
  const timer=setTimeout(()=>finishLevel(null),Math.max(0,READ_WINDOW_MS-(Date.now()-startedAt.current)));return ()=>clearTimeout(timer);
 },[phase,active]);
 useEffect(()=>{
  if((phase!=='running'&&phase!=='bell')||!active)return;
  const tick=setInterval(()=>setNow(Date.now()),100);return ()=>clearInterval(tick);
 },[phase,active]);
 const toggle=(name:keyof Gates)=>{if(phase==='running')setGates(g=>({...g,[name]:!g[name]}));};
 const read=()=>{if(phase==='bell')finishLevel(cellRef.current);};
 const keys=useRef({toggle,read});keys.current={toggle,read};
 // A layout effect, so the keys work as soon as the buttons do.
 useLayoutEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   if(e.metaKey||e.ctrlKey||e.altKey||!ownsGameKey(root.current,e))return;
   const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable]'))return;
   const active=document.activeElement;if(active&&active!==document.body&&!root.current?.contains(active))return;
   const k=shortcutLetter(e.key,e.code);
   if(k==='k'){e.preventDefault();keys.current.toggle('keep');}
   else if(k==='w'){e.preventDefault();keys.current.toggle('write');}
   else if(k==='r'){e.preventDefault();keys.current.read();}
  };
  window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
 },[]);
 const nextLevel=()=>{if(level+1>=levels)setPhase('finished');else{setLevel(level+1);setLog([]);setCell(0);setPhase('ready');}focusMain();};
 const retry=()=>{setOutcomes(o=>o.slice(0,-1));setRetries(retries+1);start();};
 const replay=()=>{setLevel(0);setOutcomes([]);setRetries(0);setPhase('ready');setLog([]);setCell(0);focusMain();};
 const opened=outcomes.filter(o=>o.ok).length,hold=longestHold(outcomes.map(o=>o.ok));
 const result:GameResult={slug,headline:opened<3?`Opened ${opened} of 3 vaults.`:retries===0?'Opened all 3 vaults.':retries===1?'Opened all 3 vaults, with 1 extra try.':`Opened all 3 vaults, with ${retries} extra tries.`,detail:opened===3?'You let each code in, kept the noise out and cleared the old code for the new one.':'A code lasts only if it gets in, no noise follows it and nothing clears it.',idea:'An LSTM learns to work gates like these by itself. In the 1997 paper one carried a symbol across 1,000 steps.',score:{value:opened,max:3,label:'Vaults'},stars:vaultStars(opened,retries),shareText:`I worked an LSTM's memory gates by hand and opened ${opened} of 3 vaults.`};
 const current=stream[beat],last=log.at(-1),outcome=outcomes[level];
 const left=phase==='running'?(stream.length-beat)*spec.beatMs-(now-startedAt.current):phase==='bell'?READ_WINDOW_MS-(now-startedAt.current):0;
 const fault=phase==='result'?vaultFault(log):undefined,slip=fault&&log[fault.at]!;
 const why=!fault||!slip?'Memory held the right code. Press Read as soon as the bell rings.'
  :fault.kind==='unwritten'?`Write was off when ${slip.beat.value} came, so it never got into memory.`
  :fault.kind==='added'?`Keep was on when ${slip.beat.value} came, so it was added to the ${slip.before} already in memory. That made ${slip.after}. Turn Keep off for that beat to clear the old number.`
  :fault.kind==='noise'?`Write was on when the noise number ${slip.beat.value} came, so it was added to the code. That made ${slip.after}.`
  :'Keep was off after the code went in, so memory forgot it.';
 const more=!!fault&&fault.kind!=='forgot'&&fault.kind!=='unwritten'&&log.slice(fault.at+1).some(l=>l.gates.write);
 const distractors=spec.pattern.split('').filter(c=>c==='.').length,replaces=spec.pattern.includes('N');
 const status=phase==='finished'?'All 3 vaults tried.':`Vault ${level+1} / 3 · ${opened} opened`;
 return <div class="vault-game" ref={root}>
  <GoalBar goal="Hold the code in memory until the bell, then read it out. Three vaults, more noise each time." status={status}/>
  {phase==='finished'?<>
   <figure class="vault-hold">
    <div class="game-meter"><span class="game-meter-label"><span>Your longest hold</span><b>{hold===1?'1 beat':`${hold} beats`}</b></span><span class="game-meter-track">{hold>0&&<span class="game-meter-fill" style={`--value:${hold/PAPER_HOLD}`}/>}</span></div>
    <div class="game-meter"><span class="game-meter-label"><span>The 1997 network</span><b>1,000 steps</b></span><span class="game-meter-track"><span class="game-meter-fill" style="--value:1"/></span></div>
    <figcaption>Both bars use the same scale. In Table 3 of the paper, an LSTM trained on 49,000 sequences carried a symbol across 1,000 steps of distractors.</figcaption>
   </figure>
   <ResultCard result={result} onReplay={replay}/></>:<>
   <p class="vault-brief">{level===0?'Vault 1: two noise numbers first, then the code, then two more. The code lights up when it arrives. A number goes in only if Write is on when its beat ends.':replaces?`Vault ${level+1}: ${distractors} distractors, and the code changes once. The new code replaces the old one.`:`Vault ${level+1}: ${distractors} distractors.`}</p>
   <div class="vault-top">
    {phase==='ready'?<button type="button" ref={mainButton} class="game-btn is-primary" onClick={start}>{`Start vault ${level+1}`}</button>
     :<div role="status"><p class="vault-verdict">{phase==='running'?'Set the gates before each beat ends.':phase==='bell'?'Bell! Read it out.':outcome&&(outcome.ok?`Vault opened: you read ${outcome.code}.`:outcome.read===null?`Too slow. The code was ${outcome.code}.`:`Wrong: you read ${outcome.read}, the code was ${outcome.code}.`)}</p>
      {phase==='result'&&!outcome?.ok&&<p class="vault-why"><span>{why}</span>{more&&<> <span>More noise was added after that.</span></>}</p>}</div>}
    {phase==='result'&&<div class="vault-next">
     {!outcome?.ok&&<button type="button" ref={mainButton} class="game-btn is-primary" onClick={retry}>{`Try vault ${level+1} again`}</button>}
     <button type="button" ref={outcome?.ok?mainButton:null} class={`game-btn${outcome?.ok?' is-primary':''}`} onClick={nextLevel}>{level+1<levels?'Next vault':'See the score'}</button>
    </div>}
   </div>
   <div class="vault-board">
    <div class={`vault-incoming${current&&phase==='running'?` is-${current.kind}`:''}`} key={`${level}-${beat}-${phase}`}>
     <span>{phase==='running'?(current?.kind==='code'?'Code':current?.kind==='new-code'?'New code':'Noise'):phase==='bell'?'Bell!':'Incoming'}</span>
     <strong dir="ltr">{phase==='running'?current?.value:phase==='bell'?'!':'–'}</strong>
    </div>
    <div class="vault-cell">
     <span>Stored in memory</span>
     <strong dir="ltr">{phase==='ready'?'–':cell}</strong>
     {last&&phase!=='ready'&&<span class="vault-math" dir="ltr">{`${last.gates.keep?1:0} × ${last.before} + ${last.gates.write?1:0} × ${last.beat.value} = ${last.after}`}</span>}
    </div>
    {(phase==='running'||phase==='bell')&&<span class={`game-timer${left<1500?' is-low':''}`} role="timer" aria-label={phase==='bell'?'Time left to read':'Time to the bell'}>{clock(left)}</span>}
   </div>
   <div class="vault-gates" role="group" aria-label="Gates">
    <button type="button" class="vault-gate" aria-pressed={gates.keep} disabled={phase!=='running'} onClick={()=>toggle('keep')} aria-keyshortcuts="K"><b>Keep</b><span>{gates.keep?'On: hold memory':'Off: forget'}</span></button>
    <button type="button" class="vault-gate" aria-pressed={gates.write} disabled={phase!=='running'} onClick={()=>toggle('write')} aria-keyshortcuts="W"><b>Write</b><span>{gates.write?'On: add incoming':'Off: ignore incoming'}</span></button>
    <button type="button" ref={readButton} class="vault-gate is-read" disabled={phase!=='bell'} onClick={read} aria-keyshortcuts="R"><b>Read</b><span>Open at the bell</span></button>
   </div>
   <p class="vault-keys">Keys: K keep, W write, R read</p>
   {log.length>0&&<div class="vault-replay">
    {phase==='result'&&<p>The number that came in, your gates, and what memory held after.</p>}
    <ol class="vault-log" dir="ltr" aria-hidden={phase!=='result'}>{log.map((l,i)=><li key={i} class={`is-${l.beat.kind}${phase==='result'&&fault?.at===i?' is-fault':''}`}><b>{l.beat.value}</b><span>{l.gates.keep?'K':'·'}{l.gates.write?'W':'·'}</span>{phase==='result'&&<strong>{l.after}</strong>}</li>)}</ol>
   </div>}
  </>}
  <p class="toy-note">You are the gates here. A real LSTM learns when to open them, and its gates can also be partly open.</p>
 </div>;
}
