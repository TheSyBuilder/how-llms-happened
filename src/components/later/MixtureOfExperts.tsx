import '../../i18n/preact';
import '../../styles/games/mixture-of-experts.css';
import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks';
import {withSiteBase} from '../../i18n/core';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {reducedMotion,usePlayed} from './played';
import {type Batch,type Net,type Pass} from './moe-train';
import {EXPERTS,STEPS,TRIES,biggest,makeData,mark,moeStars,nameFits,names,sideOf,splitOf,startTraining,strengths,wins,type Fit,type Split} from './moe-game';

type Data={train:Batch;test:Batch};
let cache:Promise<Data>|undefined;
function loadLetters(){
 cache??=fetch(withSiteBase('/data/early-vectors.json')).then(r=>{if(!r.ok)throw new Error(String(r.status));return r.json();}).then(json=>makeData(json.words));
 cache.catch(()=>{cache=undefined;});
 return cache;
}
const pct=(v:number)=>`${(v*100).toFixed(1)}%`,whole=(v:number)=>`${Math.round(v*100)}%`;
const letter=(n:number)=>String.fromCharCode(96+n);
const TOTAL=7795,USED=2307,WATCH=900;
// A few held-out words from late in the marking pass, where a full expert has already closed its door.
function samples(data:Batch,count:number,wanted:number){
 const words:number[][]=[];
 for(let i=Math.floor(count*.8);i<count&&words.length<wanted;i++){
  if(data.x[i*3+1]!==0)continue;const at=[i];while(i+1<count&&data.x[(i+1)*3+1]!==0)at.push(++i);
  if(at.length>=4&&at.length<=6&&i+1<count)words.push(at);
 }
 return words;
}
function Parts({active}:{active:number}){
 return <div class="moe-parts"><span class="moe-blocks" aria-hidden="true"><i class="is-shared"/>{Array.from({length:EXPERTS},(_,e)=><i class={e===active?'is-used':''}>{names[e]}</i>)}</span>
  <p><b>{TOTAL.toLocaleString('en-US')}</b> numbers in the model. This letter used <b>{USED.toLocaleString('en-US')}</b>: the shared part and one expert.</p></div>;
}
type Try={strength:number;pass:Pass;won:boolean};
type Step='predict'|'alone'|'alone-shown'|'tune'|'train'|'name'|'named';
export default function MixtureOfExperts(){
 const touch=usePlayed('mixture-of-experts');
 const [data,setData]=useState<Data|null>(null),[failed,setFailed]=useState(false);
 const [seed,setSeed]=useState(1),[step,setStep]=useState<Step>('predict'),[call,setCall]=useState<Split|null>(null);
 const [live,setLive]=useState<Pass|null>(null),[at,setAt]=useState(0),[lone,setLone]=useState(0),[took,setTook]=useState(0);
 const [dial,setDial]=useState(0),[tries,setTries]=useState<Try[]>([]),[focus,setFocus]=useState(0);
 const [fits,setFits]=useState<Fit[]>([]),[named,setNamed]=useState(''),[result,setResult]=useState<GameResult|null>(null);
 const net=useRef<Net|null>(null),frame=useRef(0),panel=useRef<HTMLDivElement>(null),moved=useRef(false),root=useRef<HTMLDivElement>(null);
 const load=()=>{setFailed(false);loadLetters().then(setData,()=>setFailed(true));};
 useEffect(()=>{load();return ()=>cancelAnimationFrame(frame.current);},[]);
 const part=step==='predict'||step==='alone'||step==='alone-shown'?1:step==='tune'||step==='train'?2:3,seen=useRef(part);
 usePart(root,part);
 useLayoutEffect(()=>{if(!moved.current)return;moved.current=false;panel.current?.focus({preventScroll:true});if(seen.current===part)panel.current?.scrollIntoView({block:'nearest'});seen.current=part;},[step]);
 const go=(next:Step)=>{moved.current=true;setStep(next);};
 // Real training, a slice per frame so the page stays responsive. Reduced motion shows four snapshots.
 const train=(strength:number,after:(net:Net)=>void)=>{
  if(!data)return;const job=startTraining(data.train,seed,strength);net.current=job.net;
  const still=reducedMotion();let shown=-1;
  const paint=(done:number)=>{setAt(done);setLive(mark(job.net,data.test,true,WATCH));};
  paint(0);
  const loop=()=>{
   const stop=performance.now()+12;let done=0,n=0;
   do{done=job.step(2);n+=2;}while(!job.done()&&n<10&&performance.now()<stop);
   if(job.done()){setAt(STEPS);after(job.net);return;}
   const part=still?Math.floor(done/250):Math.floor(done/20);if(part!==shown){shown=part;paint(done);}
   frame.current=requestAnimationFrame(loop);
  };
  frame.current=requestAnimationFrame(loop);
 };
 const predict=(guess:Split)=>{
  touch();setCall(guess);go('alone');
  train(0,trained=>{const pass=mark(trained,data!.test);setLive(pass);setTook(biggest(pass));setLone(mark(trained,data!.test,false).right);go('alone-shown');});
 };
 const attempt=()=>{
  touch();const strength=strengths[dial]!;go('train');
  train(strength,trained=>{
   const pass=mark(trained,data!.test),won=wins(pass,lone);setLive(pass);setTries(list=>[...list,{strength,pass,won}]);
   setFocus(pass.counts.indexOf(Math.max(...pass.counts)));go('tune');
  });
 };
 const name=(id:string)=>{touch();setNamed(id);setFits(nameFits(data!.test,live!,focus).sort((a,b)=>b.fit-a.fit));go('named');};
 const last=tries.at(-1),won=!!last?.won,out=tries.length>=TRIES,called=splitOf(took)===call,side=last?sideOf(last.strength):'good',busiest=last?last.pass.counts.indexOf(Math.max(...last.pass.counts)):0;
 const sides=new Set(tries.map(t=>sideOf(t.strength)));
 const finish=()=>{
  const best=tries.reduce((a,b)=>b.pass.right>a.pass.right?b:a);
  setResult({slug:'mixture-of-experts',stars:moeStars(won,tries.length,called),score:{value:tries.length,max:TRIES,label:'Training runs'},
   headline:won?`My ${EXPERTS} experts beat one, using ${whole(USED/TOTAL)} of the model per letter.`:'My eight experts never beat one.',
   detail:won?`${tries.length===1?'You found a push that works on the first run.':`You found a push that works in ${tries.length} runs.`} They guessed ${pct(last!.pass.right)} of next letters, and a lone expert with the same work per letter got ${pct(lone)}. Switch Transformers (2021) showed that a language model can grow this way, with one expert per token, without more work for each token.`:`${sides.size>1?'You tried pushes on both sides of the ones that work.':side==='weak'?'Your pushes were all too weak.':'Your pushes were all too strong.'} A push of 0.1 would have done it. Your best run guessed ${pct(best.pass.right)} of next letters, and a lone expert got ${pct(lone)}. Switch Transformers (2021) needed a push like this too, to keep its experts evenly used.`,
   shareText:won?`I trained a tiny mixture of experts in my browser. ${EXPERTS} experts beat one, and each letter used only ${whole(USED/TOTAL)} of the model.`:'I trained a tiny mixture of experts in my browser, and eight experts never beat one.'});
 };
 const replay=()=>{cancelAnimationFrame(frame.current);setSeed(s=>s%6+1);setStep('predict');setCall(null);setLive(null);setAt(0);setLone(0);setDial(0);setTries([]);setFits([]);setNamed('');setResult(null);};
 const training=step==='alone'||step==='train',naming=step==='name'||step==='named',count=live?.took.length??0;
 const room=Math.ceil(count/EXPERTS*1.25),words=data&&live?samples(data.test,count,4):[];
 const shares=live?live.counts.map(c=>c/count):Array<number>(EXPERTS).fill(0),active=live&&words[0]?live.took[words[0][0]!]!:-1;
 return <div class="later-game moe-game" ref={root}>
  <GoalBar goal="Get eight experts to beat one working alone." status={result?'Done':training?`Training: ${Math.round(at/STEPS*100)}%`:naming?'Name an expert':step==='tune'?`${TRIES-tries.length} training ${TRIES-tries.length===1?'run':'runs'} left`:''} {...(lone?{score:{value:Math.round(lone*1000)/10,label:'To beat (%)'}}:{})}/>
  {result?<ResultCard result={result} onReplay={replay}/>:<>
   <Parts active={naming?focus:active}/>
   <div class={`moe-board is-${step}`}>
    <div class="moe-picture" role="img" aria-label={live?`Share of letters per expert: ${shares.map((s,e)=>`${names[e]} ${whole(s)}`).join(', ')}. Dropped: ${whole(live.dropped)}.`:'A router above eight experts, before training.'}>
     <div class="moe-words" dir="ltr" lang="en" translate={false}>{words.length?words.map(word=><span class="moe-word">{word.map(i=>{const e=live!.took[i]!,kept=live!.kept[i]!;return <span class={`moe-letter${kept?'':' is-dropped'}${naming&&e===focus?' is-focus':''}`}><b>{letter(data!.test.x[i*3+2]!)}</b><small>{names[e]}</small></span>;})}</span>):<span class="moe-word">{[...'router'].map(l=><span class="moe-letter"><b>{l}</b><small>?</small></span>)}</span>}</div>
     <div class="moe-bars" dir="ltr">{shares.map((s,e)=>{const over=Math.max(0,s-room/Math.max(1,count));return <span class={`moe-bar${naming&&e===focus?' is-focus':''}`}><span class="moe-track"><i style={`block-size:${(s-over)*100}%`}/>{over>0&&<i class="is-over" style={`block-size:${over*100}%`}/>}</span><b>{names[e]}</b><small>{live?whole(s):'0%'}</small></span>;})}</div>
     <p class="moe-key"><span>Letters sent to each expert.</span> <span class="moe-key-over">Striped: over the limit, so dropped.</span></p>
    </div>
    <div class="moe-panel" ref={panel} tabIndex={-1}>
     {failed?<><p role="status">The word list did not load.</p><button type="button" class="game-btn" onClick={load}>Try again</button></>:null}
     {step==='predict'&&!failed&&<>
      <p class="moe-ask">Each expert is a small network. A router, another small network, learns to send every letter to one of them. It sees that letter and the two before it, never how busy anyone is. After practice, who gets the work?</p>
      <div class="game-choices moe-choices" role="group" aria-label="Who gets the work">
       {([['even','All eight share it'],['few','A few take most'],['one','One takes nearly all']] as const).map(([id,label])=><button type="button" disabled={!data} onClick={()=>predict(id)}>{label}</button>)}
      </div>
     </>}
     {training&&<><p class="moe-ask">{step==='alone'?'Practising on 29,895 letters. The job: guess the next letter.':`Practising again, with a push of ${strengths[dial]} to share.`}</p><p class="moe-note">Whoever gets a letter learns from it, so the router likes that expert more next time.</p></>}
     {step==='alone-shown'&&live&&<>
      <p class="moe-verdict"><strong>{called?'You called it.':splitOf(took)==='one'?'One took it.':'Not quite.'}</strong> {`Expert ${names[live.counts.indexOf(Math.max(...live.counts))]} gets ${whole(biggest(live))} of the letters. Each expert has room for only ${room} of these ${count.toLocaleString('en-US')}, so ${whole(live.dropped)} are dropped: they skip the expert and get a rough guess.`}</p>
      <p>{`Letters guessed right: ${pct(live.right)}. With no limit, that lone expert would get ${pct(lone)}. That is the score to beat.`}</p>
      <button type="button" class="game-btn is-primary" onClick={()=>go('tune')}>Push them to share</button>
     </>}
     {step==='tune'&&<>
      {last?<p class="moe-verdict"><strong>{won?'Eight beat one.':last.pass.dropped>.03?'Too many dropped.':last.pass.right===lone?'A tie is not a win.':'Not enough.'}</strong> {`${pct(last.pass.right)} right, ${whole(last.pass.dropped)} dropped. The lone expert got ${pct(lone)}.`}{!won&&side!=='good'&&<> <span>{side==='weak'?`A push of ${last.strength} was too weak. Expert ${names[busiest]} still took ${whole(biggest(last.pass))} of the letters, and it has room for ${whole(1.25/EXPERTS)}.`:`A push of ${last.strength} was too strong. The fine mattered more to the router than the letters did, and expert ${names[busiest]} ended up with ${whole(biggest(last.pass))} of them.`}</span></>}</p>
       :<p class="moe-ask">Training can also fine the router for uneven work. How big should the fine be? You need more than {pct(lone)} right, with no more than 3% dropped.</p>}
      {!won&&!out&&<>
       <label class="moe-dial" for="moe-push"><span>Push to share</span> <output for="moe-push">{strengths[dial]}</output></label>
       <input id="moe-push" type="range" dir="ltr" min={0} max={strengths.length-1} step={1} value={dial} aria-valuetext={`Strength ${strengths[dial]}`} onInput={e=>{touch();setDial(+e.currentTarget.value);}}/>
       <p class="moe-note">Each stop is about three times the last.</p>
       <button type="button" class="game-btn is-primary" onClick={attempt}>Train again from scratch</button>
      </>}
      {tries.length>0&&<ol class="moe-tries">{tries.map(t=><li><span>{`Push ${t.strength}`}</span> <span>{`busiest ${whole(biggest(t.pass))}`}</span> <span>{`dropped ${whole(t.pass.dropped)}`}</span> <b>{`${pct(t.pass.right)} right`}</b></li>)}</ol>}
      {won&&<button type="button" class="game-btn is-primary" onClick={()=>go('name')}>What did each one learn?</button>}
      {!won&&out&&<button type="button" class="game-btn is-primary" onClick={finish}>See my result</button>}
     </>}
     {step==='name'&&data&&live&&<>
      <p class="moe-ask">Nobody told an expert what to be good at. Pick one, read its letters, and name its job.</p>
      <div class="moe-pick" role="group" aria-label="Expert">{Array.from({length:EXPERTS},(_,e)=><button type="button" class="game-btn" aria-pressed={focus===e} aria-label={`Expert ${names[e]}`} onClick={()=>{touch();setFocus(e);}}>{names[e]}</button>)}</div>
      <ul class="moe-took" dir="ltr" lang="en" aria-label={`Letters expert ${names[focus]} took, each with the letters before it`}>{Array.from(live.took).flatMap((e,i)=>e===focus?[i]:[]).filter((_,k,list)=>k%Math.max(1,Math.floor(list.length/14))===0).slice(0,14).map(i=><li translate={false}>{[data.test.x[i*3]!,data.test.x[i*3+1]!].filter(Boolean).map(letter).join('')}<b translate={false}>{letter(data.test.x[i*3+2]!)}</b></li>)}</ul>
      <div class="game-choices moe-choices" role="group" aria-label="Name for this expert">{['vowels','consonants','first','after-vowel','after-consonant'].map((id,i)=><button type="button" onClick={()=>name(id)}>{['Vowels','Consonants','First letters of words','Letters after a vowel','Letters after a consonant'][i]}</button>)}</div>
     </>}
     {step==='named'&&fits.length>0&&(()=>{const mine=fits.find(f=>f.id===named)!,best=fits[0]!;return <>
      <p class="moe-verdict"><strong>{`Your name fits ${Math.round(mine.fit*100)} out of 100.`}</strong> {`Of the letters expert ${names[focus]} took, ${whole(mine.right)} match “${mine.name}”. Of all the letters that match, only ${whole(mine.found)} came here.`}</p>
      <p>{best.id===named?best.fit>=.6?'That is a good name, and rare here. Nobody gave the expert that job.':'That is the best of the five, and it still leaks both ways.':`The best of the five was “${best.name}”, at ${Math.round(best.fit*100)}.`}</p>
      <p>Real ones are often hard to name. Mixtral’s authors found no expert for topics such as biology, only hints of grammar. In another model, ST-MoE, a few experts did favour verbs or numbers.</p>
      <button type="button" class="game-btn is-primary" onClick={finish}>See my result</button></>;})()}
    </div>
   </div>
  </>}
  <p class="toy-note">A real router and eight real experts, trained here in your browser on the letters of 5,006 English words. They guess letters, not language: far too small to compare with Switch.</p>
 </div>;
}
