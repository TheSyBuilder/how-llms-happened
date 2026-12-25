import '../../i18n/preact';
import '../../styles/games/dpo.css';
import {useEffect,useRef,useState} from 'preact/hooks';
import GoalBar from '../game/GoalBar';
import ResultCard,{type GameResult} from '../game/ResultCard';
import {usePart} from '../game/usePart';
import {reducedMotion,usePlayed} from './played';
import {BETAS,PIRATE,PLAIN,RATERS,STEPS,dataset,dpoStars,favourite,gap,pairs,policy,reference,samples,styles,train,type Dataset} from './dpo-model';

const pct=(v:number)=>`${Math.round(v*100)}%`;
const role=(i:number,d:Dataset|null)=>!d?'':i===d.chosen?'Chosen ✓':i===d.rejected?'Rejected ✗':'No labels';

// What this chapter removes. The struck-out boxes are the ones the human-feedback chapter needed.
function Recipe(){
 return <div class="dpo-recipe">
  <p><span>Human feedback</span> <b>Labels</b><i aria-hidden="true">→</i><b class="is-gone">Judge</b><i aria-hidden="true">⇄</i><b class="is-gone">New answers</b><i aria-hidden="true">→</i><b>Model</b></p>
  <p><span>DPO</span> <b>Labels</b><i aria-hidden="true">→</i><b class="is-live">Model</b><i aria-hidden="true">⇠</i><b class="is-frozen">Frozen copy</b></p>
  <p class="dpo-means">The frozen copy is the model as it was before training, and it never changes. Its pull holds the new model near it. The paper writes that pull as β, so a bigger β means a tighter hold.</p>
 </div>;
}

// Solid bars are the model in training. Dashed outlines are the frozen copy, which never moves.
function Answers({t,data,bet,onBet}:{t:number;data:Dataset|null;bet:number|null;onBet?:(i:number)=>void}){
 const now=policy(t),body=(i:number)=><>
  <span class="dpo-plot" aria-hidden="true"><span class="dpo-live" style={`--v:${now[i]}`}/><span class="dpo-ghost" style={`--v:${reference[i]}`}/><b style={`--v:${Math.max(now[i]!,reference[i]!)}`}>{pct(now[i]!)}</b></span>
  <span class="dpo-style">{styles[i]}</span><small>{role(i,data)}</small></>;
 const say=(i:number)=>`${styles[i]}: the model gives it ${pct(now[i]!)} of the time, the frozen copy ${pct(reference[i]!)}.`;
 return <div class="dpo-answers" role="group" aria-label="How often the model answers in each style">{styles.map((_,i)=>onBet
  ?<button type="button" class={`dpo-bar${data&&i===data.chosen?' is-chosen':''}`} aria-pressed={bet===i} aria-label={`${say(i)} ${role(i,data)}`} onClick={()=>onBet(i)}>{body(i)}</button>
  :<div class={`dpo-bar${data&&i===data.chosen?' is-chosen':''}${bet===i?' is-bet':''}`} role="img" aria-label={`${say(i)} ${role(i,data)}`}>{body(i)}</div>)}</div>;
}

function Trace({name,values,at,max,format}:{name:string;values:number[];at:number;max:number;format:(v:number)=>string}){
 const x=(i:number)=>6+i/STEPS*228,y=(v:number)=>64-v/max*52,line=(end:number)=>'M'+values.slice(0,end+1).map((v,i)=>`${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
 return <figure class="dpo-trace"><figcaption>{name} <b>{format(values[at]!)}</b></figcaption>
  <svg viewBox="0 0 240 70" role="img" aria-label={`${name}: from ${format(values[0]!)} at the start to ${format(values[at]!)} at step ${at}.`}>
   <path d="M6 64H234" class="dpo-axis"/><path d={`M6 ${y(values[0]!)}H234`} class="dpo-start"/><path d={line(at)} class="dpo-line"/><circle cx={x(at)} cy={y(values[at]!)} r="5" class="dpo-dot"/></svg></figure>;
}

type Run={beta:number;path:number[];bet:number;share:number;top:number};
export default function Dpo(){
 const touch=usePlayed('dpo');
 const [picks,setPicks]=useState<number[]>([]);const [sealed,setSealed]=useState(false);
 const [beta,setBeta]=useState(1);const [bet,setBet]=useState<number|null>(null);
 const [runs,setRuns]=useState<Run[]>([]);const [active,setActive]=useState(false);const [step,setStep]=useState(0);const [playing,setPlaying]=useState(false);
 const [result,setResult]=useState<GameResult|null>(null);
 const root=useRef<HTMLDivElement>(null);
 const data=picks.length===pairs.length?dataset(picks):null,run=active?runs.at(-1)!:null,first=runs.length===0||(runs.length===1&&active);
 useEffect(()=>{
  if(!playing)return undefined;
  if(step>=STEPS){setPlaying(false);return undefined;}
  const timer=setTimeout(()=>setStep(step+1),50);return ()=>clearTimeout(timer);
 },[playing,step]);
 usePart(root,sealed?active?runs.length:runs.length+1:0);
 const go=()=>{
  if(!data||bet===null)return;touch();
  const b=first?1:beta,path=train(data,BETAS[b]!),end=path[STEPS]!;
  setRuns([...runs,{beta:b,path,bet,share:policy(end)[data.chosen]!,top:favourite(end)}]);setActive(true);
  if(reducedMotion())setStep(STEPS);else{setStep(0);setPlaying(true);}
 };
 const again=()=>{setBeta(runs.at(-1)!.beta);setBet(null);setActive(false);setStep(0);setPlaying(false);};
 const finish=()=>{
  const last=runs.at(-1)!,share=Math.round(last.share*100);
  setResult({slug:'dpo',stars:dpoStars(last.share,last.bet===last.top),score:{value:share,max:100,label:'Chosen style'},
   headline:share>24?`I raised the answer people chose from 24% to ${share}%.`:`The answer people chose ended at ${share}%, from 24% at the start.`,
   detail:`${last.top===data!.chosen?'Your pull let the model move and stopped it before it overshot.':last.top===2?'Your pull was so strong that the model hardly moved.':'Your pull was so weak that the model ran past the answer people chose.'} The 2023 DPO paper showed that labels can train a model directly, with no separate judge in between.`,
   shareText:`DPO on a toy model: the chosen answer beat the rejected one every time, yet with a weak pull the model gave it only ${Math.round(runs[0]!.share*100)}% of the time. It had moved to an answer nobody labelled.`});
 };
 const replay=()=>{setPicks([]);setSealed(false);setBeta(1);setBet(null);setRuns([]);setActive(false);setStep(0);setPlaying(false);setResult(null);};
 const t=run?run.path[step]!:0,done=!!run&&!playing,end=run?run.path[STEPS]!:0;
 const goal=!data||!sealed?'Label three pairs. They are the only thing the model will learn from.':first?'The pull of the frozen copy is set very low. Bet on the answer the model will end up giving most.':'Set the pull so the model gives the chosen style as often as it can.';
 const status=result?'Done':!sealed?`Labelled ${picks.length} / ${pairs.length}`:`Training run ${runs.length+(active?0:1)}`;
 const item=pairs[picks.length],order=picks.length%2?[PIRATE,PLAIN]:[PLAIN,PIRATE];
 return <div class="later-game dpo-game" ref={root}>
  <GoalBar goal={goal} status={status}/>
  {result?<ResultCard result={result} onReplay={replay}/>:!sealed?<>
   {item?<>
    <p class="dpo-prompt">{item.q}</p>
    <div class="dpo-pair" role="group" aria-label="Which answer is better?">{order.map((style,i)=><button type="button" class="dpo-answer" onClick={()=>{touch();setPicks([...picks,style]);}}><span class="dpo-tag">{i?'Answer B':'Answer A'}</span><span>{style===PLAIN?item.plain:item.pirate}</span></button>)}</div>
   </>:<div class="dpo-sealed"><p><strong>{`${pairs.length*RATERS} labels, collected before training.`}</strong> {`Ten raters saw each pair. Nine agreed with you and one did not. From here the model writes nothing new and nobody is asked again.`}</p>
    <button type="button" class="game-btn is-primary" onClick={()=>setSealed(true)}>Seal the set and train</button></div>}
   <div class="dpo-now"><p>The model before training. It already talks a little like a pirate.</p><Answers t={0} data={null} bet={null}/></div>
  </>:<>
   <Recipe/>
   <div class="dpo-stage">
    <div class="dpo-picture">
     <Answers t={t} data={data} bet={run?run.bet:bet} {...(run?{}:{onBet:(i:number)=>{touch();setBet(i);}})}/>
     <p class="dpo-legend"><span><i class="is-live" aria-hidden="true"/>Model in training</span><span><i class="is-frozen" aria-hidden="true"/>Frozen copy</span></p>
     <p class="dpo-says"><span>Most likely answer</span> {`“${samples[favourite(t)]}”`}</p>
    </div>
    <div class="dpo-controls">
     {first?<p class="dpo-beta"><span>Pull of the frozen copy</span> <b dir="ltr">{`β = ${BETAS[1]}`}</b></p>
      :<div class="dpo-beta"><label for="dpo-beta">Pull of the frozen copy</label><b dir="ltr">{`β = ${BETAS[run?run.beta:beta]}`}</b><input id="dpo-beta" type="range" min={0} max={BETAS.length-1} step={1} value={run?run.beta:beta} disabled={!!run} aria-valuetext={`β = ${BETAS[beta]}`} onInput={e=>{touch();setBeta(+e.currentTarget.value);setBet(null);}}/><small><span>Weak</span><span>Strong</span></small></div>}
     {!run?<><p>{bet===null?'Which style will it use most after training? Pick a bar.':`Your bet: ${styles[bet]}.`}</p><button type="button" class="game-btn is-primary" disabled={bet===null} onClick={go}>Train</button></>
      :<><label class="dpo-step" for="dpo-step">Training step <b>{step}</b></label><input id="dpo-step" type="range" min={0} max={STEPS} step={1} value={step} onInput={e=>{setPlaying(false);setStep(+e.currentTarget.value);}}/>
       <Trace name="Gap, chosen over rejected" values={run.path.map(v=>gap(v,data!.chosen,data!.rejected))} at={step} max={Math.max(3,gap(end,data!.chosen,data!.rejected))} format={v=>v.toFixed(1)}/>
       <Trace name="Chosen style, how often" values={run.path.map(v=>policy(v)[data!.chosen]!)} at={step} max={.6} format={pct}/></>}
    </div>
   </div>
   {done&&<div class="dpo-verdict" aria-live="polite"><p><strong>{run.bet===run.top?'You called it.':`It settled on “${styles[run.top]}”.`}</strong> {run.top===data!.chosen?`The chosen style went from 24% to ${pct(run.share)}. The pull was strong enough to stop the slide and weak enough to let it move.`
     :run.top===2?`The gap grew to only ${gap(end,data!.chosen,data!.rejected).toFixed(1)}. The frozen copy held the model close to where it began.`
     :`The gap kept growing, to ${gap(end,data!.chosen,data!.rejected).toFixed(1)}. But the push away from the rejected style carried the model past the chosen one, which ${run.share<reference[data!.chosen]!?`fell from 24% to ${pct(run.share)}`:`slid back from ${pct(Math.max(...run.path.map(v=>policy(v)[data!.chosen]!)))} to ${pct(run.share)}`}. No rater ever saw this style.`}</p>
    <div class="dpo-actions">{runs.length===1?<button type="button" class="game-btn is-primary" onClick={again}>Set the pull yourself</button>:<><button type="button" class="game-btn is-primary" onClick={finish}>See my result</button>{runs.length<3&&<button type="button" class="game-btn" onClick={again}>One more try</button>}</>}</div></div>}
  </>}
  <p class="toy-note">A model with one trainable number and answers we wrote, trained with the paper’s loss. Real DPO moves billions of weights.</p>
 </div>;
}
