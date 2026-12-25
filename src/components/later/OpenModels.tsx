import '../../i18n/preact';
import '../../styles/games/open-models.css';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import type {VectorData} from '../early/parse-vectors';
import {loadVectors} from '../sentence/vectors';
import {usePart} from '../game/usePart';
import {usePlayed} from './played';
import {LIST_CHECKED,biggestFit,bitChoices,fits,grade,histogram,jobQuestions,kilobytes,openModels,openStars,presets,reply,SAMPLE,sampleOf,smallest,squeeze,unit,usableGB,weightGB,type Bits,type JobId,type OpenModel} from './squeeze';

type Version={bars:number[];units:Float32Array};
type Shelf={data:VectorData;versions:Record<Bits,Version>};
let cache:Promise<Shelf>|undefined;
function loadShelf(){
 cache??=loadVectors().then(data=>{
  const versions=Object.fromEntries(bitChoices.map(b=>{const values=squeeze(data.vectors,b);return [b,{bars:histogram(values),units:unit(values,data.dim)}];})) as Record<Bits,Version>;
  return {data,versions};
 });
 cache.catch(()=>{cache=undefined;});
 return cache;
}
const NUMBERS=250300;
const jobs:{id:JobId;name:string;ask:string}[]=[
 {id:'pairs',name:'Finish the pair',ask:'Man is to woman as king is to what? 110 questions like that.'},
 {id:'odd',name:'Spot the odd one out',ask:'Cat, wolf, tiger, fruit: which does not belong? 1,050 questions like that.'},
 {id:'closest',name:'Name the closest word',ask:'Which one word is nearest to coffee? 101 words, and it must be the same word as before.'}
];
const spots=(bits:Bits)=>2**bits;
const round1=(n:number)=>Math.round(n*10)/10;
const gb=(n:number)=>`${round1(n)} GB`;

function Histogram({bits,bars}:{bits:Bits;bars:number[]|undefined}){
 const top=bars?Math.max(...bars):1;
 return <svg class="om-hist" viewBox="0 0 448 168" role="img" aria-label={`How often each value occurs among ${NUMBERS.toLocaleString('en-US')} learned numbers at ${bits}-bit. At most ${spots(bits)} different values.`}>
  {bars?.map((n,i)=>n>0&&<rect class="om-bin" x={i*7+.5} y={140-n/top*128} width={bits===8?6:7} height={Math.max(1.5,n/top*128)}/>)}
  <path class="om-base" d="M0 140H448"/>
  <text x="0" y="162">−64</text><text x="224" y="162" text-anchor="middle">0</text><text x="448" y="162" text-anchor="end">64+</text>
 </svg>;
}
type Test={model:OpenModel;ok:boolean};
type Sent={job:JobId;bits:Bits;best:Bits;marks:Record<Bits,number>;asked:number};
export default function OpenModels(){
 const touch=usePlayed('open-models');
 const [shelf,setShelf]=useState<Shelf|null>(null),[failed,setFailed]=useState(false);
 const [bits,setBits]=useState<Bits>(8),[sent,setSent]=useState<Sent[]>([]),[turn,setTurn]=useState(0),[shown,setShown]=useState(false);
 const [memory,setMemory]=useState<number|null>(null),[tests,setTests]=useState<Test[]>([]),[result,setResult]=useState<GameResult|null>(null);
 const panel=useRef<HTMLDivElement>(null),moved=useRef(false),root=useRef<HTMLDivElement>(null),seen=useRef(0);
 const load=()=>{setFailed(false);loadShelf().then(setShelf,()=>setFailed(true));};
 useEffect(load,[]);
 usePart(root,turn);
 useLayoutEffect(()=>{if(!moved.current)return;moved.current=false;panel.current?.focus({preventScroll:true});if(seen.current===turn)panel.current?.scrollIntoView({block:'nearest'});seen.current=turn;},[turn,shown]);
 const job=jobs[turn],latest=sent[turn],exact=sent.filter(s=>s.bits===s.best).length,laptop=turn>=jobs.length;
 const sample=useMemo(()=>shelf&&job?sampleOf(job.id,jobQuestions(job.id,shelf.data,shelf.versions[8].units)):[],[shelf,turn]);
 const trial=useMemo(()=>shelf&&job?sample.map(q=>{const said=reply(job.id,shelf.data.dim,shelf.versions[bits].units,q.ask);return {...q,said,ok:said===q.right};}):[],[sample,bits]);
 const send=()=>{
  if(!shelf||!job)return;touch();
  const full=shelf.versions[8].units,scores=bitChoices.map(b=>[b,grade(job.id,shelf.data,shelf.versions[b].units,full)] as const);
  const marks=Object.fromEntries(scores.map(([b,s])=>[b,s.right])) as Record<Bits,number>;
  setSent(list=>[...list,{job:job.id,bits,best:smallest(marks),marks,asked:scores[0]![1].asked}]);moved.current=true;setShown(true);
 };
 const next=()=>{moved.current=true;setShown(false);setBits(8);setTurn(turn+1);};
 const last=tests.at(-1),target=memory===null?undefined:biggestFit(memory),found=!!last&&last.model===target;
 const test=(model:OpenModel)=>{if(memory===null||found)return;touch();setTests(list=>[...list,{model,ok:fits(model,4,memory)}]);};
 const finish=()=>setResult({slug:'open-models',stars:openStars(exact,tests.length),score:{value:exact,max:3,label:'Smallest version found'},
  headline:`My ${memory} GB laptop has room for ${target!.name} at 4 bits.`,
  detail:`${exact===3?'You found the smallest version for every job.':exact===0?'You missed the smallest version every time.':`You found the smallest version in ${exact} of 3 jobs.`} You could shrink those numbers, and could run ${target!.name}, only because the weights can be downloaded. LLaMA (2023) showed that a model small enough for one graphics card could beat GPT-3 on most tests, and its makers shared the weights with researchers.`,
  shareText:`I squeezed real word vectors down to 1 bit to see what breaks, then found the biggest open model that fits a ${memory} GB laptop: ${target!.name}.`});
 const replay=()=>{setBits(8);setSent([]);setTurn(0);setShown(false);setMemory(null);setTests([]);setResult(null);};
 const size=kilobytes(NUMBERS,bits),tried=last?weightGB(last.model.params,4):0,usable=memory===null?0:usableGB(memory);
 return <div class="later-game om-game" ref={root}>
  <GoalBar goal={laptop?'Find the biggest open model your laptop can hold.':'Shrink these downloaded weights as far as each job allows.'} status={result?'Done':laptop?memory===null?'Part 2 / 2':`${tests.length} ${tests.length===1?'test':'tests'}`:`Job ${turn+1} / 3`} score={{value:exact,max:3,label:'Smallest found'}}/>
  {result?<ResultCard result={result} onReplay={replay}/>:laptop?<div class="om-laptop" ref={panel} tabIndex={-1}>
   <h3>Will it run on my laptop?</h3>
   <p class="om-note">Real language models lose little at 4 bits and fall apart at 2. Llama 3 8B averaged 68.6% on five common-sense tests at 16 bits, 67.3% at 4 and 36.2% at 2. Blind guessing gets about 35%.</p>
   <div class="game-choices om-presets" role="group" aria-label="Laptop memory">{presets.map(g=><button type="button" aria-pressed={memory===g} onClick={()=>{touch();setMemory(g);setTests([]);}}>{`${g} GB`}</button>)}</div>
   {memory===null?<p class="om-ask">How much memory does your laptop have?</p>:<>
    <p class="om-ask">{`Which is the biggest that fits at 4 bits? ${gb(usable)} of your ${memory} GB is free for it.`}</p>
    <div class="om-memory" role="img" aria-label={last?`${last.model.name} needs ${gb(tried)}. ${gb(usable)} is free.`:`${gb(usable)} is free.`} dir="ltr"><span class={`om-load${last&&!last.ok?' is-over':''}`} style={`inline-size:${Math.min(100,tried/memory*100)}%`}/><span class="om-limit" style={`inset-inline-start:${usable/memory*100}%`}/></div>
    <p class="om-sum" role="status">{last?<><b dir="ltr">{`${last.model.params} billion × 4 bits ÷ 8 = ${gb(tried)}`}</b> {last.ok?found?`${last.model.name} fits, and nothing bigger here does.${fits(last.model,8,memory)?` There is even room at 8 bits: ${gb(weightGB(last.model.params,8))}.`:''}`:`${last.model.name} fits. Something bigger does too.`:`${last.model.name} is too big.`}</>:'Eight bits make a byte, so 4 bits is half a byte for every number.'}</p>
    {found?<button type="button" class="game-btn is-primary" onClick={finish}>See my result</button>
     :<ul class="om-models">{openModels.map(m=>{const seen=tests.find(t=>t.model===m);return <li><button type="button" class={seen?seen.ok?'is-fit':'is-over':''} onClick={()=>test(m)}>
      <span class="om-name" dir="ltr">{m.name}</span><span class="om-size">{m.active?`${m.params} billion, ${m.active} used per token`:`${m.params} billion`}</span>{seen&&<span class="om-flag">{seen.ok?`Fits: ${gb(weightGB(m.params,4))}`:`Too big: ${gb(weightGB(m.params,4))}`}</span>}
     </button></li>;})}</ul>}
   </>}
  </div>:<>{turn===0&&<p class="om-note">Weights are the numbers a model learned. Once they are released, anyone can download them, store each number in fewer bits and run the smaller file.</p>}<div class="om-board">
   <div class="om-picture">
    <div class="om-bits" role="group" aria-label="Bits per number">{bitChoices.map(b=><button type="button" class="game-btn" aria-pressed={bits===b} disabled={!shelf} onClick={()=>{touch();setBits(b);}}>{b===1?'1 bit':`${b} bits`}</button>)}</div>
    <Histogram bits={bits} bars={shelf?.versions[bits].bars}/>
    <p class="om-spots"><b>{spots(bits)}</b> {`values allowed for ${NUMBERS.toLocaleString('en-US')} learned numbers`}</p>
    <div class="om-file"><span class="om-track" aria-hidden="true"><i style={`inline-size:${bits/8*100}%`}/></span><b dir="ltr">{`${Math.round(size)} KB`}</b></div>
    {job&&shelf&&<div class="om-near"><p><b>{job.name}</b> {`${SAMPLE} of the questions, answered at ${bits===1?'1 bit':`${bits} bits`}`}</p>
     <ol dir="ltr" lang="en" translate={false}>{trial.map(q=>{const w=(i:number)=>shelf.data.words[i]!;return <li class={q.ok?'':'is-wrong'}><span>{job.id==='pairs'?`${w(q.ask[0]!)} → ${w(q.ask[1]!)}, ${w(q.ask[2]!)} →`:job.id==='odd'?[...q.ask].map(w).sort().join(' '):`${w(q.ask[0]!)} →`}</span> <b>{w(q.said)}</b><i aria-hidden="true">{q.ok?'✓':'✗'}</i></li>;})}</ol>
     <p class="om-tally" role="status"><b>{`${trial.filter(q=>q.ok).length} of ${SAMPLE} right`}</b></p></div>}
   </div>
   <div class="om-panel" ref={panel} tabIndex={-1}>
    {failed?<><p role="status">The numbers did not load.</p><button type="button" class="game-btn" onClick={load}>Try again</button></>:!shown||!latest?<>
     <h3>{job!.name}</h3><p class="om-ask">{job!.ask}</p>
     <p class="om-note">Pass: 85% as many right as the 8-bit version. Smaller files win. You get one try.</p>
     <button type="button" class="game-btn is-primary" disabled={!shelf} onClick={send}>{bits===1?'Send the 1-bit version':`Send the ${bits}-bit version`}</button>
    </>:<>
     <p class="om-verdict"><strong>{latest.bits===latest.best?'Smallest that works.':latest.bits>latest.best?'It works, but it could be smaller.':'Too far. It fails the job.'}</strong> {latest.best===1?'Even 1 bit does this one.':`This job needs ${latest.best} bits.`}</p>
     <ul class="om-marks">{bitChoices.map(b=>{const share=latest.marks[b]/latest.asked,ok=latest.marks[b]>=.85*latest.marks[8];return <li class={b===latest.bits?'is-mine':''}><span>{b===1?'1 bit':`${b} bits`}</span><span class="om-track" aria-hidden="true"><i style={`inline-size:${share*100}%`}/></span><b>{`${Math.round(share*100)}%`}</b><small>{ok?'passes':'fails'}</small></li>;})}</ul>
     <p class="om-note">{latest.job==='pairs'?'At 4 bits nothing is lost here. At 2, half the answers go.':latest.job==='odd'?'Keeping only plus or minus still tells animals from food.':'The exact order of near-ties is the first thing to go. So 4 bits is not free. It depends on what you ask.'}</p>
     <button type="button" class="game-btn is-primary" onClick={next}>{turn<jobs.length-1?'Next job':'Now a real language model'}</button>
    </>}
   </div>
  </div></>}
  <p class="toy-note">{laptop?`All of these can be downloaded, each on its maker’s terms. Weights only, by size, not quality or speed. Real 4-bit files run a little larger because some numbers stay at higher precision. List checked ${LIST_CHECKED}.`:'Real learned numbers: GloVe word vectors for 5,006 words, not a language model. This site stores them at 8 bits already. Rounding is the plainest kind; better methods lose less.'}</p>
 </div>;
}
